#!/usr/bin/env node
// @ts-check
// Antigravity 단계별 생각 레벨 조건부 가드 및 컨텍스트 감시 훅 (`PreToolUse` + `PreInvocation`).
//
// 1. PreToolUse (`matcher: "run_command"`):
//    다음 단계로 넘어가는 `wf` 명령(`start`·`approve-plan`·`ready-impl`·`start-verification`·
//    `approve-pr`·`rework`) 실행 직전에 목표 단계의 최소 생각 레벨을 검사한다.
//    미달이거나 추론 수준을 파싱할 수 없는 모델이면 `deny`로 막아 상태 변경 전에 안내하게 하고,
//    기준을 충족하거나 비전이 명령이면 빈 stdout + 종료 코드 0으로 통과한다.
// 2. PreInvocation:
//    - 현재 `.claude/workflow-state.json`의 `PhaseState`와 `lastUserInput`·`invocationNum`으로
//      최소 생각 레벨 2차 안전망과 사람 게이트 4종 승인 턴 목표 단계 판정을 적용한다.
//      미달·미확인은 `terminationBehavior: "terminate"`로 즉시 차단하고,
//      통과 안내는 Antigravity CLI 호환 `<hook-banner>` `systemMessage`(심각도순 정렬, `metadata` 없음)로
//      대화별 `v: 2` 캐시(`os.tmpdir()`)를 거쳐 관측된 변화마다 1회 주입 시도한다.
//    - `transcriptPath` 끝부분 청크에서 최신 `PLANNER_RESPONSE`의 `input_tokens + cache_read_tokens`를
//      실측(없으면 파일 크기 `/ 3.5` 폴백)해 25%·30%·35% 구간 경보를 주입한다.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractWorkflowSubcommands,
  GATE_COMMANDS,
  GATE_RULES,
  getQuestionBypassCommandDenial,
  isQuestionBypassInput,
  resolveExplicitApproval,
} from './shell-parser-agy.mjs';

/** @typedef {'low' | 'medium' | 'high' | 'xhigh' | 'max'} EffortLevel */
/** @typedef {0 | 25 | 30 | 35} ContextBand */
/** @typedef {import('./shell-parser-agy.mjs').GateCommand} GateCommand */
/**
 * @typedef {'planning' | 'qa-setup' | 'implementation' | 'verification' | 'user-verification' | 'pr-ready' | 'done'} KnownPhase
 */
/**
 * @typedef {| { kind: 'missing' }
 *   | { kind: 'known'; phase: KnownPhase; feature: string | null }
 *   | { kind: 'unknown'; phase: string }
 *   | { kind: 'error'; reason: 'read_error' | 'invalid_json' | 'invalid_phase' }} PhaseState
 */

/** @type {readonly EffortLevel[]} */
const EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh', 'max'];

/** @type {Readonly<Record<EffortLevel, number>>} */
const EFFORT_RANK = {
  low: 0,
  medium: 1,
  high: 2,
  xhigh: 3,
  max: 4,
};

/**
 * 워크플로우가 정의한 알려진 7개 단계 집합.
 * `session-check-agy.mjs`의 비신뢰 `phase` 정화와 `readPhaseState`의 분류가 함께 참조한다.
 *
 * @type {ReadonlySet<string>}
 */
export const KNOWN_PHASES = new Set([
  'planning',
  'qa-setup',
  'implementation',
  'verification',
  'user-verification',
  'pr-ready',
  'done',
]);

/**
 * 워크플로우 활성 단계별 최소 권장 생각 레벨(런타임 강제 코드 정본).
 * `done`은 차단 없이 `advisory`(권장 `medium`)로 안내하며, `missing`·`unknown`·`error`는 비차단이다.
 *
 * @type {Readonly<Record<string, EffortLevel>>}
 */
export const PHASE_MIN_EFFORT = Object.freeze({
  planning: 'xhigh',
  'qa-setup': 'high',
  implementation: 'high',
  verification: 'high',
  'user-verification': 'medium',
  'pr-ready': 'medium',
});

/**
 * `PreToolUse`에서 실행 직전에 검사할 `wf` 전이 명령 → 목표 단계 매핑.
 * `pass`는 `verification(high)` → `user-verification(medium)` 하향 전이라 차단 대상에서 제외한다.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const TRANSITION_TARGET_PHASE = Object.freeze({
  start: 'planning',
  'approve-plan': 'qa-setup',
  'ready-impl': 'implementation',
  'start-verification': 'verification',
  'approve-pr': 'pr-ready',
  rework: 'implementation',
});

/**
 * 사람 게이트 4종의 허용 출발 단계 매핑(`null`은 실제 상태 파일 부재 `missing`을 뜻한다).
 * `human-gates-agy.mjs`와 `thinking-gate-agy.mjs`가 이 단일 정본을 공유한다.
 *
 * @type {Readonly<Record<GateCommand, readonly (KnownPhase | null)[]>>}
 */
export const GATE_START_PHASES = Object.freeze({
  start: /** @type {readonly (KnownPhase | null)[]} */ (Object.freeze(['done', null])),
  'approve-plan': /** @type {readonly (KnownPhase | null)[]} */ (Object.freeze(['planning'])),
  'approve-pr': /** @type {readonly (KnownPhase | null)[]} */ (
    Object.freeze(['user-verification'])
  ),
  rework: /** @type {readonly (KnownPhase | null)[]} */ (Object.freeze(['user-verification'])),
});

const MIN_EFFORT_KEYS = new Set(Object.keys(PHASE_MIN_EFFORT));

/**
 * `PHASE_MIN_EFFORT`에 상속 키(`toString`·`constructor` 등)를 제외한 자체 키로 존재하는지 확인한다.
 * @param {string} key
 * @returns {boolean}
 */
function hasMinEffortKey(key) {
  return MIN_EFFORT_KEYS.has(key);
}

const DEFAULT_TAIL_BYTES = 256 * 1024;
const EXPANDED_TAIL_BYTES = 1024 * 1024;
const FALLBACK_BYTES_PER_TOKEN = 3.5;
const CACHE_DIR_NAME = 'monster-agy-thinking-guard';
const CACHE_SCHEMA_VERSION = 2;
/** 하향 승인 턴(`planning` → `qa-setup` 등)에서 상태 조회 1회 후 전이할 수 있게 유예하는 최대 `invocationNum`. */
const MAX_DOWNGRADE_APPROVAL_INVOCATION = 1;
/** `indeterminate` 실행 모드에서 `--event` 유무와 무관하게 최우선 양보할 알려진 타 훅 엔트리 파일명. */
const KNOWN_IMPORTER_HOOK_BASENAMES = new Set(['human-gates-agy.mjs', 'session-check-agy.mjs']);

/**
 * @typedef {'direct' | 'imported' | 'indeterminate'} ExecutionMode
 * @typedef {{
 *   argv?: readonly string[];
 *   execArgv?: readonly string[];
 *   pathApi?: typeof path;
 *   hookFile?: string;
 *   realpathNative?: (p: string) => string;
 *   realpath?: (p: string) => string;
 * }} ExecutionModeDeps
 * @typedef {{
 *   argv?: readonly string[];
 *   hookFile?: string;
 *   platform?: NodeJS.Platform;
 *   runMain: () => Promise<void> | void;
 *   onIndeterminatePreToolUse: (reason: string) => unknown;
 *   onIndeterminatePreInvocation: (userMessage: string) => unknown;
 * }} DispatchExecutionHandlers
 * @typedef {{
 *   readFileSync?: (p: string, enc: BufferEncoding) => string;
 * }} ReadCacheIo
 * @typedef {{
 *   randomBytes?: (size: number) => Buffer;
 *   mkdirSync?: (p: string, opts: { recursive: true; mode: number }) => unknown;
 *   openSync?: (p: string, flags: string, mode: number) => number;
 *   writeFdSync?: (fd: number, data: string) => void;
 *   closeSync?: (fd: number) => void;
 *   renameSync?: (oldPath: string, newPath: string) => void;
 *   unlinkSync?: (p: string) => void;
 * }} WriteCacheIo
 * @typedef {{ decision: 'deny' | 'force_ask'; reason: string }} PreToolDecision
 * @typedef {{ cachePath: string; state: GuardCache }} PendingCacheWrite
 * @typedef {{
 *   injectSteps: [{ errorMessage: { userMessage: string } }];
 *   terminationBehavior: 'terminate';
 * }} PreInvocationBlockOutput
 * @typedef {{
 *   injectSteps: [{ systemMessage: { systemMessage: string } }];
 * }} PreInvocationBannerOutput
 * @typedef {PreInvocationBlockOutput | PreInvocationBannerOutput} PreInvocationOutput
 * @typedef {{
 *   output: PreInvocationOutput | null;
 *   pendingCache: PendingCacheWrite | null;
 * }} PreInvocationEvaluation
 * @typedef {{
 *   tmpDir?: string;
 *   readPhaseState?: (root: string) => PhaseState;
 *   extractLatestTranscriptTokens?: typeof extractLatestTranscriptTokens;
 *   readCache?: (cachePath: string | null) => { cache: GuardCache; needsResetCommit: boolean };
 * }} PreInvocationDeps
 * @typedef {{
 *   writeStdout?: (text: string) => void;
 *   writeCache?: (cachePath: string | null, state: GuardCache) => void;
 * }} CommitPreInvocationIo
 * @typedef {{
 *   v: 2;
 *   phase: string | null;
 *   effort: EffortLevel | null;
 *   contextBand: ContextBand;
 * }} GuardCache
 */

/**
 * 모델 ID(`gemini-4-neon-xhigh`) 또는 표시명(`Gemini 4 Neon (XHigh)`)에서 추론 수준을 추출한다.
 * `auto`·`gemini-pro-orchestrator*`처럼 추론 수준 표기가 없는 값은 `null`을 반환한다.
 *
 * @param {unknown} modelName
 * @returns {EffortLevel | null}
 */
export function parseModelEffort(modelName) {
  if (typeof modelName !== 'string') return null;
  const trimmed = modelName.trim().toLowerCase();
  if (trimmed === '') return null;

  const suffixMatch = /(?:^|[-_.\s/])(low|medium|high|xhigh|max)$/.exec(trimmed);
  if (suffixMatch) {
    return /** @type {EffortLevel} */ (suffixMatch[1]);
  }

  const parenMatch = /\(\s*(low|medium|high|xhigh|max)\s*\)$/.exec(trimmed);
  if (parenMatch) {
    return /** @type {EffortLevel} */ (parenMatch[1]);
  }

  return null;
}

/**
 * 모델 이름에 따른 컨텍스트 윈도우 상한(토큰)을 반환한다.
 * Claude 계열은 200K, Gemini 계열 및 미식별 모델은 1M을 사용한다.
 *
 * @param {unknown} modelName
 * @returns {number}
 */
export function resolveContextWindowTokens(modelName) {
  if (typeof modelName === 'string' && modelName.toLowerCase().includes('claude')) {
    return 200_000;
  }
  return 1_000_000;
}

/**
 * @typedef {{ status: 'unrestricted' }} ThinkingUnrestricted
 * @typedef {{
 *   status: 'question_bypass';
 *   sourcePhase: string | null;
 *   phase: string | null;
 *   actual: EffortLevel | null;
 *   modelLabel: string;
 *   deferBanner: true;
 * }} ThinkingQuestionBypass
 * @typedef {{
 *   status: 'advisory';
 *   sourcePhase: 'done';
 *   phase: 'done';
 *   recommended: 'medium';
 *   actual: EffortLevel | null;
 *   modelLabel: string;
 *   aboveRecommended: boolean;
 *   deferBanner: false;
 * }} ThinkingAdvisory
 * @typedef {{
 *   status: 'block';
 *   reason: 'unknown_effort' | 'below_min';
 *   sourcePhase: string | null;
 *   phase: string;
 *   required: EffortLevel;
 *   actual: EffortLevel | null;
 *   modelLabel: string;
 *   gateCommand?: GateCommand;
 *   targetPhase?: string;
 * }} ThinkingBlock
 * @typedef {{
 *   status: 'match' | 'above';
 *   sourcePhase: string | null;
 *   phase: string;
 *   required: EffortLevel;
 *   actual: EffortLevel;
 *   gateCommand?: GateCommand;
 *   targetPhase?: string;
 *   deferBanner: boolean;
 * }} ThinkingPass
 * @typedef {ThinkingUnrestricted | ThinkingQuestionBypass | ThinkingAdvisory | ThinkingBlock | ThinkingPass} ThinkingVerdict
 */

/**
 * `evaluateThinkingGuard`가 `PhaseState`와 하위 호환 `string | null` 입력을 함께 받도록 정규화한다.
 * 훅 런타임은 반드시 `readPhaseState(root)`의 결과를 그대로 전달해 `missing`과 `error`를 구분한다.
 *
 * @param {PhaseState | string | null | undefined} phaseOrState
 * @returns {PhaseState}
 */
function normalizePhaseInput(phaseOrState) {
  if (typeof phaseOrState === 'object' && phaseOrState !== null && 'kind' in phaseOrState) {
    return /** @type {PhaseState} */ (phaseOrState);
  }
  if (phaseOrState === null || phaseOrState === undefined) {
    return { kind: 'missing' };
  }
  if (typeof phaseOrState === 'string' && phaseOrState !== '') {
    if (KNOWN_PHASES.has(phaseOrState)) {
      return { kind: 'known', phase: /** @type {KnownPhase} */ (phaseOrState), feature: null };
    }
    return { kind: 'unknown', phase: phaseOrState };
  }
  return { kind: 'error', reason: 'invalid_phase' };
}

/**
 * `invocationNum`을 0 이상 정수로 정규화한다. 누락·음수·비정수는 `null`을 반환한다.
 *
 * @param {unknown} raw
 * @returns {number | null}
 */
function normalizeInvocationNum(raw) {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? raw : null;
}

/**
 * 현재 워크플로우 `phaseOrState`와 `modelName`, 승인 턴 맥락(`lastUserInput`·`invocationNum`)으로
 * 생각 레벨 가드 판정을 수행한다.
 *
 * - 최신 `<USER_REQUEST>` 본문이 `;;`로 시작하는 질문 입력이면 배너와 캐시를 건드리지 않는
 *   `question_bypass`(`deferBanner: true`)를 즉시 반환해 낮은 모델에서도 읽기 전용 질문이 통과하게 한다.
 * - 사람 게이트 4종 승인 키워드가 현재 출발 상태(`done`·`missing` 포함)와 일치하면 목표 단계의 최소
 *   생각 레벨을 바로 적용한다. 하향 완화는 1회 사전 조회 유예(`invocationNum <= 1`), 동일 레벨 보류는
 *   첫 호출(`invocationNum === 0`) 1회로 한정하고, 상향·비차단→차단 승인은 `invocationNum === 0 || null`에서
 *   fail-closed로 차단한다.
 * - `done` 비승인 턴은 차단 없는 `advisory`(권장 `medium`), `missing`·`unknown`·`error` 비승인 턴은
 *   `unrestricted`를 반환한다.
 *
 * @param {PhaseState | string | null | undefined} phaseOrState
 * @param {unknown} modelName
 * @param {{ lastUserInput?: unknown; invocationNum?: unknown }} [opts]
 * @returns {ThinkingVerdict}
 */
export function evaluateThinkingGuard(phaseOrState, modelName, opts = {}) {
  const state = normalizePhaseInput(phaseOrState);
  const actual = parseModelEffort(modelName);
  const modelLabel =
    typeof modelName === 'string' && modelName.trim() !== '' ? modelName.trim() : '(미확인)';
  const sourcePhase =
    state.kind === 'known' ? state.phase : state.kind === 'unknown' ? state.phase : null;

  // 0. `;;` 질문 프리픽스 예외 — 배너·캐시를 건드리지 않고 PreInvocation 차단을 건너뛴다.
  if (isQuestionBypassInput(opts.lastUserInput)) {
    return {
      status: 'question_bypass',
      sourcePhase,
      phase: sourcePhase,
      actual,
      modelLabel,
      deferBanner: true,
    };
  }

  const invNum = normalizeInvocationNum(opts.invocationNum);

  // 1. 사람 게이트 4종 승인 턴 목표 단계 판정 (missing · known 출발 상태에서만 허용)
  if (state.kind === 'missing' || state.kind === 'known') {
    const gateCmd = resolveExplicitApproval(opts.lastUserInput);
    const startKey = state.kind === 'known' ? state.phase : null;
    if (gateCmd !== null && GATE_START_PHASES[gateCmd].includes(startKey)) {
      const targetPhase = TRANSITION_TARGET_PHASE[gateCmd];
      const targetRequired = PHASE_MIN_EFFORT[targetPhase];
      const currentRequired =
        state.kind === 'known' && hasMinEffortKey(state.phase)
          ? PHASE_MIN_EFFORT[state.phase]
          : null;

      const isDowngrade =
        currentRequired !== null && EFFORT_RANK[targetRequired] < EFFORT_RANK[currentRequired];
      const isUpgradeOrUnrestricted =
        currentRequired === null || EFFORT_RANK[targetRequired] > EFFORT_RANK[currentRequired];

      // 하향 완화는 1회 사전 조회 유예(0·1), 동일 레벨 보류는 첫 호출(0) 1회 한정, 상향 차단은 누락 시에도 fail-closed
      const applyTarget = isDowngrade
        ? invNum !== null && invNum <= MAX_DOWNGRADE_APPROVAL_INVOCATION
        : isUpgradeOrUnrestricted
          ? invNum === 0 || invNum === null
          : invNum === 0;

      if (applyTarget) {
        if (actual === null) {
          return {
            status: 'block',
            reason: 'unknown_effort',
            sourcePhase,
            phase: targetPhase,
            required: targetRequired,
            actual: null,
            modelLabel,
            gateCommand: gateCmd,
            targetPhase,
          };
        }
        const diff = EFFORT_RANK[actual] - EFFORT_RANK[targetRequired];
        if (diff < 0) {
          return {
            status: 'block',
            reason: 'below_min',
            sourcePhase,
            phase: targetPhase,
            required: targetRequired,
            actual,
            modelLabel,
            gateCommand: gateCmd,
            targetPhase,
          };
        }
        return {
          status: diff === 0 ? 'match' : 'above',
          sourcePhase,
          phase: targetPhase,
          required: targetRequired,
          actual,
          gateCommand: gateCmd,
          targetPhase,
          deferBanner: true,
        };
      }
    }
  }

  // 2. 비승인 턴(또는 invocationNum > 0 복귀) 판정
  if (state.kind === 'known' && state.phase === 'done') {
    return {
      status: 'advisory',
      sourcePhase: 'done',
      phase: 'done',
      recommended: 'medium',
      actual,
      modelLabel,
      aboveRecommended: actual !== null && EFFORT_RANK[actual] > EFFORT_RANK.medium,
      deferBanner: false,
    };
  }

  if (state.kind !== 'known' || !hasMinEffortKey(state.phase)) {
    return { status: 'unrestricted' };
  }

  const required = PHASE_MIN_EFFORT[state.phase];
  if (actual === null) {
    return {
      status: 'block',
      reason: 'unknown_effort',
      sourcePhase: state.phase,
      phase: state.phase,
      required,
      actual: null,
      modelLabel,
    };
  }

  const diff = EFFORT_RANK[actual] - EFFORT_RANK[required];
  if (diff < 0) {
    return {
      status: 'block',
      reason: 'below_min',
      sourcePhase: state.phase,
      phase: state.phase,
      required,
      actual,
      modelLabel,
    };
  }
  return {
    status: diff === 0 ? 'match' : 'above',
    sourcePhase: state.phase,
    phase: state.phase,
    required,
    actual,
    deferBanner: false,
  };
}

/**
 * @typedef {{
 *   status: 'block';
 *   reason: 'unknown_effort' | 'below_min';
 *   subcommand: string;
 *   targetPhase: string;
 *   required: EffortLevel;
 *   actual: EffortLevel | null;
 *   modelLabel: string;
 * }} TransitionBlock
 */

/**
 * `PreToolUse`(`run_command`) 명령줄에서 전이 대상 `wf` 서브커맨드를 검사한다.
 * 복수 전이 명령이 체이닝된 경우(`pnpm wf approve-plan && pnpm wf start demo`) 가장 높은
 * 최소 레벨을 요구하는 차단 항목을 선택해 사용자가 한 번의 모델 전환으로 통과할 수 있게 한다.
 * 모두 충족하거나 비전이 명령이면 `null`을 반환한다.
 *
 * @param {string} commandLine
 * @param {unknown} modelName
 * @returns {TransitionBlock | null}
 */
export function evaluateTransitionGuard(commandLine, modelName) {
  const subs = extractWorkflowSubcommands(commandLine);
  /** @type {TransitionBlock | null} */
  let strictest = null;

  for (const sub of subs) {
    const targetPhase = TRANSITION_TARGET_PHASE[sub];
    if (!targetPhase) continue;
    const verdict = evaluateThinkingGuard(targetPhase, modelName);
    if (verdict.status !== 'block') continue;
    if (strictest === null || EFFORT_RANK[verdict.required] > EFFORT_RANK[strictest.required]) {
      strictest = {
        status: 'block',
        reason: verdict.reason,
        subcommand: sub,
        targetPhase,
        required: verdict.required,
        actual: verdict.actual,
        modelLabel: verdict.modelLabel,
      };
    }
  }
  return strictest;
}

/**
 * 이미 열린 fd에서 파일 끝부분 최대 `maxBytes`만 반복 `readSync`로 읽어 문자열로 반환한다.
 * `startOffset > 0`이면 1바이트 앞의 문자가 `\n`(0x0A)인지 함께 읽어, 정확히 줄 경계에
 * 걸친 첫 줄을 불필요하게 버리지 않으면서 멀티바이트 중간 절단은 안전하게 폐기한다.
 *
 * @param {number} fd
 * @param {number} fileSize
 * @param {number} maxBytes
 * @returns {{ text: string; truncatedHead: boolean }}
 */
function readTailChunk(fd, fileSize, maxBytes) {
  const readSize = Math.min(fileSize, maxBytes);
  const startOffset = Math.max(0, fileSize - readSize);
  const peekPrevByte = startOffset > 0;
  const actualStart = peekPrevByte ? startOffset - 1 : 0;
  const totalToRead = fileSize - actualStart;
  const buf = Buffer.allocUnsafe(totalToRead);

  let totalRead = 0;
  while (totalRead < totalToRead) {
    const n = fs.readSync(fd, buf, totalRead, totalToRead - totalRead, actualStart + totalRead);
    if (n === 0) break;
    totalRead += n;
  }

  if (peekPrevByte) {
    if (totalRead === 0) return { text: '', truncatedHead: true };
    const precededByNewline = buf[0] === 0x0a;
    return {
      text: buf.subarray(1, totalRead).toString('utf8'),
      truncatedHead: !precededByNewline,
    };
  }

  return {
    text: buf.subarray(0, totalRead).toString('utf8'),
    truncatedHead: false,
  };
}

/**
 * JSONL 청크 문자열에서 뒤에서부터 가장 최신 `PLANNER_RESPONSE`의 토큰 합계
 * (`input_tokens + cache_read_tokens`)를 찾는다.
 *
 * @param {string} text
 * @param {boolean} truncatedHead
 * @returns {number | null}
 */
function findLatestPlannerTokensInText(text, truncatedHead) {
  const lines = text.split(/\r?\n/);
  // 파일 중간부터 읽은 경우 첫 줄은 불완전한 조각일 수 있으므로 건너뛴다.
  const startIdx = truncatedHead ? 1 : 0;

  for (let i = lines.length - 1; i >= startIdx; i--) {
    const line = lines[i];
    if (!line || !line.includes('"PLANNER_RESPONSE"')) continue;
    try {
      const parsed = JSON.parse(line);
      if (
        parsed?.type === 'PLANNER_RESPONSE' &&
        typeof parsed.input_tokens === 'number' &&
        Number.isFinite(parsed.input_tokens)
      ) {
        const cacheRead =
          typeof parsed.cache_read_tokens === 'number' && Number.isFinite(parsed.cache_read_tokens)
            ? parsed.cache_read_tokens
            : 0;
        return Math.max(0, Math.round(parsed.input_tokens + cacheRead));
      }
    } catch {
      // 손상되었거나 쓰기 중인 줄은 무시하고 이전 응답으로 계속 스캔한다.
    }
  }
  return null;
}

/**
 * `transcriptPath`에서 현재 대화의 최신 컨텍스트 토큰 사용량을 구한다.
 * 1순위로 최신 `PLANNER_RESPONSE`의 API 실측값(`input_tokens + cache_read_tokens`)을 읽고,
 * 256 KiB 꼬리에 없으면 1 MiB까지 한 번 넓혀 재스캔한다. 그래도 없으면 파일 크기(`/ 3.5`)로 폴백한다.
 *
 * @param {unknown} transcriptPath
 * @param {number} [initialTailBytes]
 * @param {number} [expandedTailBytes]
 * @returns {{ usedTokens: number; source: 'transcript_tokens' | 'file_size_fallback' } | null}
 */
export function extractLatestTranscriptTokens(
  transcriptPath,
  initialTailBytes = DEFAULT_TAIL_BYTES,
  expandedTailBytes = EXPANDED_TAIL_BYTES,
) {
  if (typeof transcriptPath !== 'string' || transcriptPath.trim() === '') return null;
  let fd;
  try {
    fd = fs.openSync(transcriptPath, 'r');
  } catch {
    return null;
  }

  let fileSize = 0;
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return null;
    fileSize = stat.size;
    if (fileSize === 0) {
      return { usedTokens: 0, source: 'transcript_tokens' };
    }

    const first = readTailChunk(fd, fileSize, initialTailBytes);
    const tokens = findLatestPlannerTokensInText(first.text, first.truncatedHead);
    if (tokens !== null) {
      return { usedTokens: tokens, source: 'transcript_tokens' };
    }

    if (fileSize > initialTailBytes && expandedTailBytes > initialTailBytes) {
      const expanded = readTailChunk(fd, fileSize, expandedTailBytes);
      const expandedTokens = findLatestPlannerTokensInText(expanded.text, expanded.truncatedHead);
      if (expandedTokens !== null) {
        return { usedTokens: expandedTokens, source: 'transcript_tokens' };
      }
    }
  } catch {
    // 읽기 오류 시 아래 파일 크기 폴백으로 안전하게 내려간다.
  } finally {
    try {
      fs.closeSync(fd);
    } catch {
      // 이미 닫혔거나 닫기 오류는 무시한다.
    }
  }

  return {
    usedTokens: Math.max(0, Math.round(fileSize / FALLBACK_BYTES_PER_TOKEN)),
    source: 'file_size_fallback',
  };
}

/**
 * 컨텍스트 사용률(`usedTokens / windowTokens`)을 경보 구간(`0 | 25 | 30 | 35`)으로 분류한다.
 *
 * @param {number} ratio
 * @returns {ContextBand}
 */
export function classifyContextBand(ratio) {
  if (!Number.isFinite(ratio) || ratio < 0.25) return 0;
  if (ratio >= 0.35) return 35;
  if (ratio >= 0.3) return 30;
  return 25;
}

/**
 * 입력 스트림 전체를 UTF-8 문자열로 읽는다.
 * 비동기 `error` 이벤트를 거부로 연결해 최상단 `try/catch`가 fail-closed 응답을 내게 한다.
 *
 * @param {NodeJS.ReadableStream & { setEncoding?: (enc: BufferEncoding) => unknown }} [stream]
 * @returns {Promise<string>}
 */
export function readStdin(stream = process.stdin) {
  return new Promise((resolve, reject) => {
    let data = '';
    stream.setEncoding?.('utf8');
    stream.on('data', (chunk) => {
      data += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    });
    stream.on('end', () => resolve(data));
    stream.on('error', reject);
  });
}

/**
 * 훅 페이로드에서 저장소 루트를 구한다.
 * @param {Record<string, unknown>} payload
 * @returns {string}
 */
function resolveRoot(payload) {
  const workspacePaths = payload.workspacePaths;
  if (
    Array.isArray(workspacePaths) &&
    typeof workspacePaths[0] === 'string' &&
    workspacePaths[0] !== ''
  ) {
    return path.resolve(workspacePaths[0]);
  }
  if (typeof payload.cwd === 'string' && payload.cwd !== '') {
    return path.resolve(payload.cwd);
  }
  const scriptDir = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(scriptDir, '..', '..');
}

/**
 * 저장소의 `.claude/workflow-state.json`을 읽어 실제 부재(`missing`), 알려진 7개 단계(`known`),
 * 미등록 문자열(`unknown`), 읽기·파싱 오류(`error`)를 정확히 구분한다.
 * `existsSync` 선조회 TOCTOU를 피하기 위해 `readFileSync`를 직접 시도하고 `ENOENT`만 `missing`으로 본다.
 *
 * @param {string} root
 * @returns {PhaseState}
 */
export function readPhaseState(root) {
  const statePath = path.join(root, '.claude', 'workflow-state.json');
  let raw = '';
  try {
    raw = fs.readFileSync(statePath, 'utf8');
  } catch (err) {
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    if (code === 'ENOENT') return { kind: 'missing' };
    return { kind: 'error', reason: 'read_error' };
  }

  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'error', reason: 'invalid_json' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { kind: 'error', reason: 'invalid_json' };
  }

  const record = /** @type {Record<string, unknown>} */ (parsed);
  if (typeof record.phase !== 'string' || record.phase === '') {
    return { kind: 'error', reason: 'invalid_phase' };
  }

  if (KNOWN_PHASES.has(record.phase)) {
    const feature =
      typeof record.feature === 'string' && record.feature !== '' ? record.feature : null;
    return {
      kind: 'known',
      phase: /** @type {KnownPhase} */ (record.phase),
      feature,
    };
  }

  return { kind: 'unknown', phase: record.phase };
}

/**
 * `conversationId`를 SHA-256 해시 기반 파일 경로로 변환해 경로 순회를 원천 차단한다.
 * `tmpDir`을 생략(`undefined`)할 때만 `os.tmpdir()`을 쓰며, 명시된 `tmpDir`이 비문자열·공백·
 * 상대 경로이면 실제 장비 임시 폴더를 오염시키지 않도록 `null`을 반환한다.
 *
 * @param {unknown} conversationId
 * @param {string} [tmpDir]
 * @returns {string | null}
 */
export function resolveCachePath(conversationId, tmpDir) {
  if (typeof conversationId !== 'string' || conversationId.trim() === '') return null;
  /** @type {string} */
  let baseDir;
  if (tmpDir === undefined) {
    baseDir = os.tmpdir();
  } else {
    if (typeof tmpDir !== 'string' || tmpDir.trim() === '' || !path.isAbsolute(tmpDir)) {
      return null;
    }
    baseDir = tmpDir;
  }
  const hash = crypto.createHash('sha256').update(conversationId).digest('hex').slice(0, 24);
  return path.join(baseDir, CACHE_DIR_NAME, `${hash}.json`);
}

/**
 * 대화별 `v: 2` 캐시를 읽는다.
 * 파일이 존재하지만 손상되었거나 구버전(`v !== 2`)이면 세 필드(`phase`·`effort`·`contextBand`)를
 * 모두 초기화하고 `needsResetCommit: true`를 반환해 무출력 턴에서도 초기화가 커밋되게 한다.
 *
 * @param {string | null} cachePath
 * @param {ReadCacheIo} [io]
 * @returns {{ cache: GuardCache; needsResetCommit: boolean }}
 */
export function readCache(cachePath, io = {}) {
  /** @type {GuardCache} */
  const empty = { v: CACHE_SCHEMA_VERSION, phase: null, effort: null, contextBand: 0 };
  if (cachePath === null) return { cache: empty, needsResetCommit: false };

  const readFile = io.readFileSync ?? ((p, enc) => fs.readFileSync(p, enc));
  let raw = '';
  try {
    raw = readFile(cachePath, 'utf8');
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? /** @type {{ code?: unknown }} */ (err).code
        : undefined;
    return { cache: empty, needsResetCommit: code !== 'ENOENT' };
  }

  try {
    const parsed = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed) ||
      parsed.v !== CACHE_SCHEMA_VERSION
    ) {
      return { cache: empty, needsResetCommit: true };
    }
    const validPhase =
      parsed.phase === null || (typeof parsed.phase === 'string' && parsed.phase !== '');
    const validEffort =
      parsed.effort === null ||
      (typeof parsed.effort === 'string' &&
        EFFORT_ORDER.includes(/** @type {EffortLevel} */ (parsed.effort)));
    const validBand =
      parsed.contextBand === 0 ||
      parsed.contextBand === 25 ||
      parsed.contextBand === 30 ||
      parsed.contextBand === 35;
    if (!validPhase || !validEffort || !validBand) {
      return { cache: empty, needsResetCommit: true };
    }
    return {
      cache: {
        v: CACHE_SCHEMA_VERSION,
        phase: /** @type {string | null} */ (parsed.phase),
        effort: /** @type {EffortLevel | null} */ (parsed.effort),
        contextBand: /** @type {ContextBand} */ (parsed.contextBand),
      },
      needsResetCommit: false,
    };
  } catch {
    return { cache: empty, needsResetCommit: true };
  }
}

/**
 * 열린 파일 디스크립터에 UTF-8 전체 바이트가 기록될 때까지 반복 `writeSync`한다.
 * @param {number} fd
 * @param {string} data
 */
function writeAllFd(fd, data) {
  const buf = Buffer.from(data, 'utf8');
  let offset = 0;
  while (offset < buf.length) {
    const written = fs.writeSync(fd, buf, offset, buf.length - offset);
    if (written <= 0) {
      throw new Error('thinking-gate-agy: 임시 캐시 파일 기록이 0바이트로 중단되었습니다.');
    }
    offset += written;
  }
}

/**
 * 대화별 캐시를 `0o700` 디렉터리와 배타적 임시 파일(`openSync('wx', 0o600)`) 원자적 치환으로 기록한다.
 * `randomBytes`·`mkdirSync`·배타 생성 충돌(`EEXIST`) 실패에서는 `unlinkSync`를 호출하지 않고,
 * 직접 생성에 성공한 임시 파일만 정리한다. 원자적 치환은 단일 쓰기의 부분 기록·손상만 막으며
 * 동시 실행되는 서로 다른 훅 프로세스 간 갱신 유실은 방지하지 않는다(최종 커밋 승리).
 *
 * @param {string | null} cachePath
 * @param {GuardCache} state
 * @param {WriteCacheIo} [io]
 */
export function writeCache(cachePath, state, io = {}) {
  if (cachePath === null) return;
  const getRandomBytes = io.randomBytes ?? ((size) => crypto.randomBytes(size));
  const mkdir = io.mkdirSync ?? ((p, opts) => fs.mkdirSync(p, opts));
  const openFile = io.openSync ?? ((p, flags, mode) => fs.openSync(p, flags, mode));
  const writeFd = io.writeFdSync ?? writeAllFd;
  const closeFile = io.closeSync ?? ((fd) => fs.closeSync(fd));
  const renameFile = io.renameSync ?? ((oldPath, newPath) => fs.renameSync(oldPath, newPath));
  const unlinkFile = io.unlinkSync ?? ((p) => fs.unlinkSync(p));

  const dir = path.dirname(cachePath);
  /** @type {string | null} */
  let createdTmpPath = null;
  try {
    const tmpPath = `${cachePath}.${process.pid}.${getRandomBytes(4).toString('hex')}.tmp`;
    mkdir(dir, { recursive: true, mode: 0o700 });
    const fd = openFile(tmpPath, 'wx', 0o600);
    createdTmpPath = tmpPath;
    try {
      writeFd(fd, JSON.stringify(state));
    } finally {
      closeFile(fd);
    }
    renameFile(tmpPath, cachePath);
  } catch {
    if (createdTmpPath !== null) {
      try {
        unlinkFile(createdTmpPath);
      } catch {
        // 직접 생성한 임시 파일 정리 실패는 훅 실행을 막지 않는다.
      }
    }
  }
}

/**
 * UTF-8 버퍼의 전체 바이트가 표준 출력에 기록될 때까지 반복 `writeSync`한다.
 * 0바이트 이하 반환이나 `EPIPE` 오류가 나면 즉시 예외를 던져 보류된 캐시 커밋을 중단한다.
 *
 * @param {string} text
 * @param {(chunk: Buffer) => number} [writeSyncFn]
 */
export function writeAllStdout(text, writeSyncFn = (chunk) => fs.writeSync(1, chunk)) {
  const buf = Buffer.from(text, 'utf8');
  let offset = 0;
  while (offset < buf.length) {
    const written = writeSyncFn(buf.subarray(offset));
    if (typeof written !== 'number' || !Number.isFinite(written) || written <= 0) {
      throw new Error('thinking-gate-agy: stdout 기록이 0바이트 이하로 중단되었습니다.');
    }
    offset += written;
  }
}

/**
 * 토큰 수를 `123K` 형태로 포맷한다.
 * @param {number} tokens
 * @returns {string}
 */
function formatK(tokens) {
  return `${Math.round(tokens / 1000)}K`;
}

/**
 * Antigravity CLI 호환 `<hook-banner>` + `[hook-action]` `systemMessage` 문자열을 조립한다.
 * 배너 항목은 심각도순(`0: [!CAUTION]` → `1: [!WARNING]` → `2: [!NOTE]` → `3: [!TIP]`)으로
 * 안정 정렬하며, `metadata`와 `terminationBehavior` 키를 사용하지 않는다.
 *
 * @param {readonly { severity: 0 | 1 | 2 | 3; markdown: string }[]} entries
 * @param {readonly string[]} [actionTexts]
 * @returns {string}
 */
export function buildHookBannerSystemMessage(entries, actionTexts = []) {
  const sorted = [...entries].sort((a, b) => a.severity - b.severity);
  const bannerBody = sorted.map((entry) => entry.markdown).join('\n\n');
  const lines = [
    '[hook-banner] 아래 <hook-banner> 블록의 마크다운을 이번 응답(도구 호출이 먼저라면 다음 사용자 대상 텍스트 응답)의 맨 첫 줄에 수정 없이 출력하세요. 한 번 출력한 동일 주입 블록은 반복하지 말고, 연속 도구 호출로 단계 배너가 여럿 밀리면 최신 단계 배너만 출력하되 컨텍스트 경보(25%·30%·35%)와 새 턴 35% 재알림은 생략하지 마세요.',
    '<hook-banner>',
    bannerBody,
    '</hook-banner>',
  ];
  const actions = actionTexts.filter((text) => text.trim() !== '');
  if (actions.length > 0) {
    lines.push('', '[hook-action — 화면에 출력하지 않음]', ...actions);
  }
  return lines.join('\n');
}

/**
 * 컨텍스트 구간별 사용자 배너(심각도 포함)와 모델 행동 지시문을 생성한다.
 *
 * @param {25 | 30 | 35} band
 * @param {number} usedTokens
 * @param {number} windowTokens
 * @returns {{ severity: 0 | 1 | 2; markdown: string; systemText: string }}
 */
function buildContextAlert(band, usedTokens, windowTokens) {
  const pct = ((usedTokens / windowTokens) * 100).toFixed(1);
  const usageLabel = `${pct}% (${formatK(usedTokens)} / ${formatK(windowTokens)})`;

  if (band === 35) {
    return {
      severity: 0,
      markdown: [
        '> [!CAUTION]',
        `> # 🚨 컨텍스트 35% 초과 (${usageLabel}) — 새 작업 중단 · 세션 전환`,
        '>',
        '> 현재 소단위를 안전하게 커밋한 뒤 `/compact` 또는 새 세션으로 전환하세요.',
        '> **6항목 경량 인계 포맷:** ① 승인 계획 ② 현재 단계 ③ 변경 파일 ④ 테스트 증거 ⑤ 남은 불확실성 ⑥ 다음 1작업',
      ].join('\n'),
      systemText: `[thinking-gate] 컨텍스트 사용량이 ${usageLabel}로 35%를 초과했습니다. 새 작업을 시작하지 말고 현재 소단위를 정리·커밋한 뒤 6항목 경량 인계 포맷(승인 계획·현재 단계·변경 파일·테스트 증거·남은 불확실성·다음 1작업)으로 요약을 출력하고 세션 전환을 안내하세요.`,
    };
  }

  if (band === 30) {
    return {
      severity: 1,
      markdown: [
        '> [!WARNING]',
        `> **컨텍스트 사용량 ${usageLabel} — 인계 준비 단계:** 현재 소단위 작업을 마무리하고 다음 세션 인계를 준비하세요.`,
      ].join('\n'),
      systemText: `[thinking-gate] 컨텍스트 사용량이 ${usageLabel}(30% 이상)입니다. 현재 소단위를 마무리하고 다음 세션 인계를 준비하세요.`,
    };
  }

  return {
    severity: 2,
    markdown: [
      '> [!NOTE]',
      `> **컨텍스트 사용량 ${usageLabel}:** 불필요한 파일 탐색·전체 로그 출력을 중단하고 현재 작업 범위에 집중하세요.`,
    ].join('\n'),
    systemText: `[thinking-gate] 컨텍스트 사용량이 ${usageLabel}(25% 이상)입니다. 불필요한 파일 탐색과 전체 로그 출력을 중단하고 현재 작업 범위에 집중하세요.`,
  };
}

/**
 * `PreToolUse` 차단(`TransitionBlock`)을 사용자 안내용 `deny` 사유 문자열로 포맷한다.
 * `human-gates-agy.mjs`에서도 동일한 문구를 재사용해 훅 순서와 무관한 일관 응답을 낸다.
 *
 * @param {TransitionBlock} blocked
 * @returns {string}
 */
export function formatTransitionDenyReason(blocked) {
  const actualText = blocked.actual ?? '추론 수준 미확인';
  const reApproveHint = GATE_COMMANDS.has(blocked.subcommand)
    ? ' (전환 후 해당 승인 키워드를 다시 입력해 주세요.)'
    : '';
  return (
    `다음 단계(${blocked.targetPhase})는 최소 생각 레벨 '${blocked.required}' 이상이 필요합니다 ` +
    `(현재 모델: ${blocked.modelLabel}, 판정: ${actualText}). ` +
    `상태를 바꾸기 전에 사용자에게 /model에서 '${blocked.required}' 이상 모델로 전환하도록 안내하세요.${reApproveHint}`
  );
}

/**
 * `PreInvocation` 차단(`ThinkingBlock`)을 `errorMessage.userMessage` 문자열로 포맷한다.
 * 승인 턴 차단에는 대표 한국어 키워드·목표 단계·`미달`/`추론 수준 미확인` 구분·재입력 안내를 포함한다.
 *
 * @param {ThinkingBlock} verdict
 * @returns {string}
 */
function formatPreInvocationBlockMessage(verdict) {
  const actualText = verdict.actual ?? '추론 수준 미확인';
  const reasonLabel =
    verdict.reason === 'unknown_effort' ? '추론 수준 미확인' : '최소 생각 레벨 미달';

  if (verdict.gateCommand && verdict.targetPhase) {
    const keyword = GATE_RULES[verdict.gateCommand].keyword;
    return (
      `⛔ [thinking-gate] ${keyword}(목표: ${verdict.targetPhase}) ${reasonLabel} — ` +
      `현재: ${verdict.modelLabel} (${actualText}), 최소 필요: ${verdict.required}. ` +
      `\`/model\`에서 ${verdict.required} 이상 모델로 전환한 뒤 \`${keyword}\`를 다시 입력하세요.`
    );
  }

  return (
    `⛔ [thinking-gate] ${verdict.phase} 단계 ${reasonLabel} — ` +
    `현재: ${verdict.modelLabel} (${actualText}), 최소 필요: ${verdict.required}. ` +
    `\`/model\`에서 ${verdict.required} 이상 모델로 전환한 뒤 다시 진행하세요.`
  );
}

/**
 * `PreToolUse`(`run_command`) 페이로드를 평가해 차단/확인 결정 또는 통과(`null`)를 반환한다.
 * 최상위가 비객체·`null`·배열이면 기존과 동일하게 `force_ask`를 반환하고,
 * 유효 객체 내부의 `toolCall.args.CommandLine` 누락·비문자열은 빈 명령으로 간주해 통과(`null`)한다.
 *
 * @param {unknown} payload
 * @returns {PreToolDecision | null}
 */
export function evaluatePreToolUse(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return {
      decision: 'force_ask',
      reason: 'thinking-gate-agy: PreToolUse 입력 파싱에 실패해 사람 확인을 요청합니다.',
    };
  }
  const record = /** @type {Record<string, unknown>} */ (payload);
  const toolCall = record.toolCall;
  const args =
    typeof toolCall === 'object' && toolCall !== null
      ? /** @type {Record<string, unknown>} */ (toolCall).args
      : null;
  const commandLine =
    typeof args === 'object' &&
    args !== null &&
    typeof (/** @type {Record<string, unknown>} */ (args).CommandLine) === 'string'
      ? /** @type {string} */ (/** @type {Record<string, unknown>} */ (args).CommandLine)
      : '';

  if (isQuestionBypassInput(record.lastUserInput)) {
    const questionDenyReason = getQuestionBypassCommandDenial(commandLine);
    if (questionDenyReason !== null) {
      return { decision: 'deny', reason: questionDenyReason };
    }
  }

  const blocked = evaluateTransitionGuard(commandLine, record.modelName);
  if (blocked !== null) {
    return { decision: 'deny', reason: formatTransitionDenyReason(blocked) };
  }

  return null;
}

/**
 * `PreInvocation` 페이로드를 파일 쓰기 없이 평가해 응답(`output`)과 보류된 캐시 변경(`pendingCache`)만 반환한다.
 * `deps`는 테스트 DI 전용이며, 비신뢰 `payload` 내부의 동명 필드는 일절 참조하지 않는다.
 * 보조 기능(`readCache`·`extractLatestTranscriptTokens`)의 예외는 안전 강등하고,
 * 핵심 평가(`readPhaseState`)의 예외는 삼키지 않고 전파한다(`main()` 최상단에서 fail-closed 처리).
 *
 * @param {unknown} payload
 * @param {PreInvocationDeps} [deps]
 * @returns {PreInvocationEvaluation}
 */
export function evaluatePreInvocation(payload, deps = {}) {
  const normalized =
    typeof payload === 'object' && payload !== null && !Array.isArray(payload)
      ? /** @type {Record<string, unknown>} */ (payload)
      : {};
  const tmpDir = deps.tmpDir;
  const readPhase = deps.readPhaseState ?? readPhaseState;
  const extractTokens = deps.extractLatestTranscriptTokens ?? extractLatestTranscriptTokens;
  const loadCache = deps.readCache ?? readCache;

  const root = resolveRoot(normalized);
  const phaseState = readPhase(root);
  const thinkingVerdict = evaluateThinkingGuard(phaseState, normalized.modelName, {
    lastUserInput: normalized.lastUserInput,
    invocationNum: normalized.invocationNum,
  });

  // 1. 하한 미달 또는 추론 수준 미확인 → 캐시 조회·토큰 읽기 없이 매번 즉시 차단
  if (thinkingVerdict.status === 'block') {
    const userMessage = formatPreInvocationBlockMessage(thinkingVerdict);
    return {
      output: {
        injectSteps: [{ errorMessage: { userMessage } }],
        terminationBehavior: 'terminate',
      },
      pendingCache: null,
    };
  }

  const cachePath = resolveCachePath(normalized.conversationId, tmpDir);
  /** @type {GuardCache} */
  const emptyCache = { v: CACHE_SCHEMA_VERSION, phase: null, effort: null, contextBand: 0 };
  /** @type {GuardCache} */
  let cached = emptyCache;
  let needsResetCommit = false;
  try {
    const loaded = loadCache(cachePath);
    cached = loaded.cache;
    needsResetCommit = loaded.needsResetCommit;
  } catch {
    cached = emptyCache;
    needsResetCommit = true;
  }
  /** @type {GuardCache} */
  const nextCache = { ...cached };
  let cacheDirty = needsResetCommit;

  /** @type {{ severity: 0 | 1 | 2 | 3; markdown: string }[]} */
  const bannerEntries = [];
  /** @type {string[]} */
  const actionTexts = [];

  // 2. 생각 레벨 배너 판정 (승인 턴 첫 호출 deferBanner=true에서는 phase/effort 갱신과 배너를 보류)
  if (thinkingVerdict.status === 'unrestricted') {
    if (cached.phase !== null || cached.effort !== null) {
      nextCache.phase = null;
      nextCache.effort = null;
      cacheDirty = true;
    }
  } else if (thinkingVerdict.status === 'advisory') {
    const changed =
      cached.phase !== thinkingVerdict.phase || cached.effort !== thinkingVerdict.actual;
    if (changed) {
      if (thinkingVerdict.aboveRecommended) {
        bannerEntries.push({
          severity: 1,
          markdown: [
            '> [!WARNING]',
            `> **상위 생각 레벨 사용 중 (\`done\`):** 현재 \`${thinkingVerdict.actual}\` (권장 \`${thinkingVerdict.recommended}\` 초과). 비용 절약을 위해 \`/model\`에서 낮출 수 있으며, 다음 \`기획시작\` 시 \`xhigh\`가 필요합니다.`,
          ].join('\n'),
        });
      } else if (thinkingVerdict.actual !== null) {
        bannerEntries.push({
          severity: 3,
          markdown: [
            '> [!TIP]',
            `> **생각 레벨 확인 (\`done\`):** 현재 \`${thinkingVerdict.actual}\` (권장 \`${thinkingVerdict.recommended}\`, 차단 없음) — 다음 \`기획시작\` 시 \`xhigh\`가 필요합니다.`,
          ].join('\n'),
        });
      } else {
        bannerEntries.push({
          severity: 3,
          markdown: [
            '> [!TIP]',
            `> **생각 레벨 확인 (\`done\`):** 현재 \`${thinkingVerdict.modelLabel}\` (추론 수준 미확인, 차단 없음) — 다음 \`기획시작\` 시 \`xhigh\` 이상이 필요합니다.`,
          ].join('\n'),
        });
      }
      nextCache.phase = thinkingVerdict.phase;
      nextCache.effort = thinkingVerdict.actual;
      cacheDirty = true;
    }
  } else if (!thinkingVerdict.deferBanner) {
    const changed =
      cached.phase !== thinkingVerdict.phase || cached.effort !== thinkingVerdict.actual;
    if (changed) {
      if (thinkingVerdict.status === 'match') {
        bannerEntries.push({
          severity: 3,
          markdown: [
            '> [!TIP]',
            `> **생각 레벨 확인 (\`${thinkingVerdict.phase}\`):** 현재 \`${thinkingVerdict.actual}\` (권장 최소 \`${thinkingVerdict.required}\` 일치) — 단계 작업을 진행합니다.`,
          ].join('\n'),
        });
      } else {
        bannerEntries.push({
          severity: 1,
          markdown: [
            '> [!WARNING]',
            `> **상위 생각 레벨 사용 중 (\`${thinkingVerdict.phase}\`):** 현재 \`${thinkingVerdict.actual}\` (권장 최소 \`${thinkingVerdict.required}\` 초과). 비용 절약을 위해 필요 시 \`/model\`에서 \`${thinkingVerdict.required}\`로 낮출 수 있습니다.`,
          ].join('\n'),
        });
      }
      nextCache.phase = thinkingVerdict.phase;
      nextCache.effort = thinkingVerdict.actual;
      cacheDirty = true;
    }
  }

  // 3. 컨텍스트 사용량 감시 (25% · 30% · 35%) — 승인 턴에서도 독립 판정·커밋
  /** @type {{ usedTokens: number; source: 'transcript_tokens' | 'file_size_fallback' } | null} */
  let tokenInfo = null;
  try {
    tokenInfo = extractTokens(normalized.transcriptPath);
  } catch {
    tokenInfo = null;
  }
  if (tokenInfo !== null) {
    const windowTokens = resolveContextWindowTokens(normalized.modelName);
    const ratio = tokenInfo.usedTokens / windowTokens;
    const band = classifyContextBand(ratio);
    const invocationNum = normalizeInvocationNum(normalized.invocationNum);

    if (band < cached.contextBand) {
      // `/compact` 등으로 컨텍스트 구간이 내려오면 무출력 상태에서도 캐시를 커밋해 재상승 경보를 보존한다.
      nextCache.contextBand = band;
      cacheDirty = true;
    } else if (band !== 0) {
      const escalated = band > cached.contextBand;
      const newTurnRemind = band === 35 && cached.contextBand === 35 && invocationNum === 0;
      if (escalated || newTurnRemind) {
        const alert = buildContextAlert(band, tokenInfo.usedTokens, windowTokens);
        bannerEntries.push({ severity: alert.severity, markdown: alert.markdown });
        actionTexts.push(alert.systemText);
        if (nextCache.contextBand !== band) {
          nextCache.contextBand = band;
          cacheDirty = true;
        }
      }
    }
  }

  const pendingCache = cacheDirty && cachePath !== null ? { cachePath, state: nextCache } : null;
  if (bannerEntries.length === 0) {
    return { output: null, pendingCache };
  }

  const systemMessage = buildHookBannerSystemMessage(bannerEntries, actionTexts);
  return {
    output: {
      injectSteps: [
        {
          systemMessage: {
            systemMessage,
          },
        },
      ],
    },
    pendingCache,
  };
}

/**
 * `evaluatePreInvocation` 결과를 UTF-8 전체 바이트 출력 완료 후에만 캐시에 커밋한다.
 * `writeStdout` 실패(`EPIPE`·0바이트 기록)를 `try/catch`로 감싸지 않아 미출력 배너가 캐시에 저장되지 않는다.
 *
 * @param {PreInvocationEvaluation} evaluation
 * @param {CommitPreInvocationIo} [io]
 */
export function commitPreInvocation(evaluation, io = {}) {
  const writeStdout = io.writeStdout ?? ((text) => writeAllStdout(text));
  const persistCache = io.writeCache ?? ((p, state) => writeCache(p, state));

  if (evaluation.output !== null) {
    writeStdout(JSON.stringify(evaluation.output));
  }
  if (evaluation.pendingCache !== null) {
    persistCache(evaluation.pendingCache.cachePath, evaluation.pendingCache.state);
  }
}

/**
 * CLI 인자(`--event=PreToolUse` / `--event=PreInvocation`)에서 이벤트 종류를 읽는다.
 * stdin JSON 파싱이 실패하더라도 호출된 이벤트 계약에 맞는 응답을 돌려주기 위해서다.
 *
 * @param {readonly string[]} argv
 * @returns {'PreToolUse' | 'PreInvocation' | null}
 */
export function resolveCliEvent(argv) {
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--event=PreToolUse') return 'PreToolUse';
    if (arg === '--event=PreInvocation') return 'PreInvocation';
    if (arg === '--event') {
      const next = argv[i + 1];
      if (next === 'PreToolUse' || next === 'PreInvocation') return next;
    }
  }
  return null;
}

/**
 * 신뢰된 CLI 인자(`--event`)를 비신뢰 `payload.hookEventName`보다 우선해 유효 이벤트를 정한다.
 *
 * @param {readonly string[]} argv
 * @param {unknown} payload
 * @returns {'PreToolUse' | 'PreInvocation'}
 */
export function resolveEffectiveEvent(argv, payload) {
  const cliEvent = resolveCliEvent(argv);
  if (cliEvent !== null) return cliEvent;
  if (
    typeof payload === 'object' &&
    payload !== null &&
    !Array.isArray(payload) &&
    /** @type {Record<string, unknown>} */ (payload).hookEventName === 'PreToolUse'
  ) {
    return 'PreToolUse';
  }
  return 'PreInvocation';
}

/**
 * Node.js `execArgv`에 실제 코드 평가 옵션이 들어 있는지 판별한다.
 * `-p`·`--print`·`--print=...`는 바로 다음 원소가 `-`로 시작하지 않는 코드 인자일 때만 평가 모드로
 * 인정한다 — `node -p -- <entry>`·`node --print -- <entry>`·`node -p --no-warnings <entry>`는
 * 표현식 없이 `<entry>`를 직접 실행하므로 여기서 `true`를 반환하면 가드가 무력화된다.
 *
 * @param {readonly string[]} execArgv
 * @returns {boolean}
 */
export function hasCodeEvaluationArg(execArgv) {
  for (let i = 0; i < execArgv.length; i += 1) {
    const arg = execArgv[i];
    if (arg === '--') return false;
    if (arg === '-e' || arg === '--eval' || arg.startsWith('--eval=')) return true;
    if (/^-[ep]*e[ep]*$/.test(arg)) return true;
    if (arg === '-p' || arg === '--print' || arg.startsWith('--print=')) {
      const next = execArgv[i + 1];
      if (typeof next === 'string' && !next.startsWith('-')) return true;
    }
  }
  return false;
}

/**
 * 현재 모듈이 CLI 엔트리로 직접 실행 중인지 3단 폴백(`path.resolve` → `realpathSync.native` →
 * `realpathSync`)으로 판별한다.
 * 명시적 비직접 실행 근거(`argv[1]` 부재/`'-'`·코드 평가 `execArgv`)가 없는데 2·3단 `realpath`
 * 비교가 모두 실패하면 오류 종류와 무관하게 `'indeterminate'`를 반환한다.
 *
 * @param {string} [metaUrl]
 * @param {ExecutionModeDeps} [deps]
 * @returns {ExecutionMode}
 */
export function resolveExecutionMode(metaUrl = import.meta.url, deps = {}) {
  const argv = deps.argv ?? process.argv;
  const execArgv = deps.execArgv ?? process.execArgv;
  const entryFile = argv[1];
  if (!entryFile || entryFile === '-' || hasCodeEvaluationArg(execArgv)) {
    return 'imported';
  }

  const pathApi = deps.pathApi ?? path;
  /** @type {string} */
  let hookFile;
  if (deps.hookFile !== undefined) {
    hookFile = deps.hookFile;
  } else {
    try {
      hookFile = fileURLToPath(metaUrl);
    } catch {
      return 'indeterminate';
    }
  }

  const resolvedHook = pathApi.resolve(hookFile);
  const resolvedEntry = pathApi.resolve(entryFile);
  if (pathApi.relative(resolvedHook, resolvedEntry) === '') {
    return 'direct';
  }

  const realpathNative = deps.realpathNative ?? fs.realpathSync.native;
  const realpathFallback = deps.realpath ?? fs.realpathSync;
  for (const resolveReal of [realpathNative, realpathFallback]) {
    try {
      const realHook = resolveReal(resolvedHook);
      const realEntry = resolveReal(resolvedEntry);
      return pathApi.relative(realHook, realEntry) === '' ? 'direct' : 'imported';
    } catch {
      // 다음 단계 폴백으로 재시도하고, 두 단계 모두 실패하면 indeterminate로 끝낸다.
    }
  }
  return 'indeterminate';
}

/**
 * 실행 모드에 따라 `main()` 실행, 판별 불가 차단(`indeterminate`), import 무동작 중 하나를 선택한다.
 * `'indeterminate'`에서는 ① 알려진 타 훅 엔트리(`human-gates-agy.mjs`·`session-check-agy.mjs`)를
 * `--event` 유무와 무관하게 최우선 양보하고, ② 명시적 `--event` CLI 인자를 차단하며,
 * ③ `--event`가 없을 때 동일 파일명 직접 실행만 차단한다.
 *
 * @param {ExecutionMode} mode
 * @param {DispatchExecutionHandlers} handlers
 * @returns {Promise<void>}
 */
export async function dispatchExecutionMode(mode, handlers) {
  if (mode === 'direct') {
    await handlers.runMain();
    return;
  }
  if (mode !== 'indeterminate') {
    return;
  }

  const argv = handlers.argv ?? process.argv;
  const platform = handlers.platform ?? process.platform;
  const baseOf = (/** @type {string} */ p) => {
    const base = platform === 'win32' ? path.win32.basename(p) : path.posix.basename(p);
    return platform === 'win32' ? base.toLowerCase() : base;
  };
  const entryFile = argv[1] ?? '';
  const entryBase = entryFile !== '' ? baseOf(entryFile) : '';

  // 1. 알려진 타 훅 엔트리 최우선 양보 (--event 혼입 교차 오염 방지)
  if (entryBase !== '' && KNOWN_IMPORTER_HOOK_BASENAMES.has(entryBase)) {
    return;
  }

  // 2. 명시적 CLI 이벤트 차단
  const cliEvent = resolveCliEvent(argv);
  if (cliEvent === 'PreToolUse') {
    handlers.onIndeterminatePreToolUse(
      'thinking-gate-agy: 실행 경로를 안전하게 확인할 수 없어 명령 실행을 차단합니다.',
    );
    return;
  }
  if (cliEvent === 'PreInvocation') {
    handlers.onIndeterminatePreInvocation(
      '⛔ [thinking-gate] 실행 경로(indeterminate)를 안전하게 확인할 수 없어 요청을 차단합니다.',
    );
    return;
  }

  // 3. --event 부재 시 동일 파일명 직접 실행 차단, 미등록 타 엔트리는 양보
  let hookFile = handlers.hookFile;
  if (hookFile === undefined) {
    try {
      hookFile = fileURLToPath(import.meta.url);
    } catch {
      hookFile = '';
    }
  }
  const hookBase = hookFile !== '' ? baseOf(hookFile) : '';
  if (entryBase !== '' && hookBase !== '' && entryBase === hookBase) {
    handlers.onIndeterminatePreInvocation(
      '⛔ [thinking-gate] 실행 경로(indeterminate)를 안전하게 확인할 수 없어 요청을 차단합니다.',
    );
  }
}

/**
 * 훅 1회 실행을 평가(`try/catch`)와 출력(`try/catch` 밖 1회)으로 완전히 분리해 수행한다.
 * `PreToolUse`·`PreInvocation` 모두 일부 바이트 출력 후 쓰기가 실패했을 때 두 번째 JSON을
 * 이어 붙여 stdout을 손상시키지 않고 즉시 예외를 전파한다.
 *
 * @param {{
 *   argv?: readonly string[];
 *   readInput?: () => Promise<string>;
 *   writeStdout?: (text: string) => void;
 *   evaluateTool?: (payload: unknown) => PreToolDecision | null;
 *   evaluateInvocation?: (payload: unknown) => PreInvocationEvaluation;
 *   commitInvocation?: (evaluation: PreInvocationEvaluation, io?: CommitPreInvocationIo) => void;
 * }} [deps]
 * @returns {Promise<void>}
 */
export async function executeHookInvocation(deps = {}) {
  const argv = deps.argv ?? process.argv;
  const readInput = deps.readInput ?? (() => readStdin());
  const writeStdout = deps.writeStdout ?? ((text) => writeAllStdout(text));
  const evaluateTool = deps.evaluateTool ?? evaluatePreToolUse;
  const evaluateInvocation = deps.evaluateInvocation ?? evaluatePreInvocation;
  const commitInvocation = deps.commitInvocation ?? commitPreInvocation;

  let effectiveEvent = resolveCliEvent(argv) ?? 'PreInvocation';
  /** @type {PreToolDecision | null} */
  let pendingToolDecision = null;
  /** @type {PreInvocationEvaluation | null} */
  let pendingEvaluation = null;

  try {
    const raw = await readInput();

    /** @type {Record<string, unknown> | null} */
    let payload = null;
    if (raw.trim() !== '') {
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          payload = /** @type {Record<string, unknown>} */ (parsed);
        }
      } catch {
        payload = null;
      }
    }

    effectiveEvent = resolveEffectiveEvent(argv, payload);

    if (effectiveEvent === 'PreToolUse') {
      pendingToolDecision = evaluateTool(payload);
    } else {
      // PreInvocation에서 stdin이 비었거나 깨졌더라도 활성 phase라면 fail-closed로 차단한다.
      pendingEvaluation = evaluateInvocation(payload ?? {});
    }
  } catch {
    if (effectiveEvent === 'PreToolUse') {
      pendingToolDecision = {
        decision: 'force_ask',
        reason: 'thinking-gate-agy: 내부 오류로 사람 확인을 요청합니다.',
      };
    } else {
      pendingEvaluation = {
        output: {
          injectSteps: [
            {
              errorMessage: {
                userMessage: '⛔ [thinking-gate] 내부 오류로 요청을 안전하게 차단합니다.',
              },
            },
          ],
          terminationBehavior: 'terminate',
        },
        pendingCache: null,
      };
    }
  }

  // 평가와 출력을 분리해 부분 출력 실패 시 catch에서 두 번째 JSON이 이어 붙여지지 않게 한다.
  if (effectiveEvent === 'PreToolUse') {
    if (pendingToolDecision !== null) {
      writeStdout(JSON.stringify(pendingToolDecision));
    }
    return;
  }

  if (pendingEvaluation !== null) {
    commitInvocation(pendingEvaluation, { writeStdout });
  }
}

async function main() {
  await executeHookInvocation();
  process.exit(0);
}

await dispatchExecutionMode(resolveExecutionMode(), {
  runMain: main,
  onIndeterminatePreToolUse: (reason) => {
    writeAllStdout(JSON.stringify({ decision: 'deny', reason }));
    process.exit(0);
  },
  onIndeterminatePreInvocation: (userMessage) => {
    writeAllStdout(
      JSON.stringify({
        injectSteps: [{ errorMessage: { userMessage } }],
        terminationBehavior: 'terminate',
      }),
    );
    process.exit(0);
  },
});
