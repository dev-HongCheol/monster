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
//    - 현재 `.claude/workflow-state.json`의 `phase` 기준으로 최소 생각 레벨 2차 안전망을 적용한다.
//      미달·미확인은 `terminationBehavior: "terminate"`로 즉시 차단하고, 일치(`==`)는 `[!TIP]`,
//      초과(`>`)는 `[!WARNING]`을 대화별 캐시(`os.tmpdir()`)로 1회만 출력한다.
//    - `transcriptPath` 끝부분 청크에서 최신 `PLANNER_RESPONSE`의 `input_tokens + cache_read_tokens`를
//      실측(없으면 파일 크기 `/ 3.5` 폴백)해 25%·30%·35% 구간 경고를 사용자 배너와 짧은 모델 지시문으로
//      함께 주입한다.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractWorkflowSubcommands } from './human-gates-agy.mjs';

/** @typedef {'low' | 'medium' | 'high' | 'xhigh' | 'max'} EffortLevel */
/** @typedef {0 | 25 | 30 | 35} ContextBand */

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
 * 워크플로우 활성 단계별 최소 권장 생각 레벨.
 * `done`이나 상태 파일 부재 시에는 제한을 두지 않는다.
 *
 * @type {Readonly<Record<string, EffortLevel>>}
 */
const PHASE_MIN_EFFORT = {
  planning: 'xhigh',
  'qa-setup': 'medium',
  implementation: 'high',
  verification: 'high',
  'user-verification': 'medium',
  'pr-ready': 'medium',
};

/**
 * `PreToolUse`에서 실행 직전에 검사할 `wf` 전이 명령 → 목표 단계 매핑.
 * `pass`는 `verification(high)` → `user-verification(medium)` 하향 전이라 차단 대상에서 제외한다.
 *
 * @type {Readonly<Record<string, string>>}
 */
const TRANSITION_TARGET_PHASE = {
  start: 'planning',
  'approve-plan': 'qa-setup',
  'ready-impl': 'implementation',
  'start-verification': 'verification',
  'approve-pr': 'pr-ready',
  rework: 'implementation',
};

const DEFAULT_TAIL_BYTES = 256 * 1024;
const EXPANDED_TAIL_BYTES = 1024 * 1024;
const FALLBACK_BYTES_PER_TOKEN = 3.5;
const CACHE_DIR_NAME = 'monster-agy-thinking-guard';

/**
 * @typedef {{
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
 *   status: 'block';
 *   reason: 'unknown_effort' | 'below_min';
 *   phase: string;
 *   required: EffortLevel;
 *   actual: EffortLevel | null;
 *   modelLabel: string;
 * }} ThinkingBlock
 * @typedef {{
 *   status: 'match' | 'above';
 *   phase: string;
 *   required: EffortLevel;
 *   actual: EffortLevel;
 * }} ThinkingPass
 * @typedef {ThinkingUnrestricted | ThinkingBlock | ThinkingPass} ThinkingVerdict
 */

/**
 * 현재 워크플로우 `phase`와 `modelName`으로 생각 레벨 가드 판정을 수행한다.
 * 활성 6개 단계에서 추론 수준을 파싱할 수 없는 모델은 fail-closed로 차단한다.
 *
 * @param {string | null} phase
 * @param {unknown} modelName
 * @returns {ThinkingVerdict}
 */
export function evaluateThinkingGuard(phase, modelName) {
  if (typeof phase !== 'string' || !(phase in PHASE_MIN_EFFORT)) {
    return { status: 'unrestricted' };
  }
  const required = PHASE_MIN_EFFORT[phase];
  const actual = parseModelEffort(modelName);
  const modelLabel =
    typeof modelName === 'string' && modelName.trim() !== '' ? modelName.trim() : '(미확인)';

  if (actual === null) {
    return {
      status: 'block',
      reason: 'unknown_effort',
      phase,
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
      phase,
      required,
      actual,
      modelLabel,
    };
  }
  return {
    status: diff === 0 ? 'match' : 'above',
    phase,
    required,
    actual,
  };
}

const HUMAN_GATE_SUBCOMMANDS = new Set(['start', 'approve-plan', 'approve-pr', 'rework']);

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
 * stdin 전체를 UTF-8 문자열로 읽는다.
 * @returns {Promise<string>}
 */
function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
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
 * 저장소의 `.claude/workflow-state.json`에서 현재 `phase`를 읽는다.
 * @param {string} root
 * @returns {string | null}
 */
function readPhase(root) {
  const statePath = path.join(root, '.claude', 'workflow-state.json');
  if (!fs.existsSync(statePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    return typeof parsed?.phase === 'string' ? parsed.phase : null;
  } catch {
    return null;
  }
}

/**
 * `conversationId`를 SHA-256 해시 기반 파일 경로로 변환해 경로 순회를 원천 차단한다.
 *
 * @param {unknown} conversationId
 * @returns {string | null}
 */
function resolveCachePath(conversationId) {
  if (typeof conversationId !== 'string' || conversationId.trim() === '') return null;
  const hash = crypto.createHash('sha256').update(conversationId).digest('hex').slice(0, 24);
  return path.join(os.tmpdir(), CACHE_DIR_NAME, `${hash}.json`);
}

/**
 * 대화별 캐시를 읽는다. 없거나 손상되면 초기 상태를 반환한다.
 *
 * @param {string | null} cachePath
 * @returns {GuardCache}
 */
function readCache(cachePath) {
  /** @type {GuardCache} */
  const empty = { phase: null, effort: null, contextBand: 0 };
  if (cachePath === null) return empty;
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    const effort =
      typeof parsed?.effort === 'string' &&
      EFFORT_ORDER.includes(/** @type {EffortLevel} */ (parsed.effort))
        ? /** @type {EffortLevel} */ (parsed.effort)
        : null;
    const band =
      parsed?.contextBand === 25 || parsed?.contextBand === 30 || parsed?.contextBand === 35
        ? /** @type {ContextBand} */ (parsed.contextBand)
        : 0;
    return {
      phase: typeof parsed?.phase === 'string' ? parsed.phase : null,
      effort,
      contextBand: band,
    };
  } catch {
    return empty;
  }
}

/**
 * 대화별 캐시를 `0o700` 디렉터리와 임시 파일 원자적 치환(`renameSync`)으로 안전하게 기록한다.
 * 동시 호출 시 부분 쓰기로 캐시가 깨지는 현상을 막고, 파일시스템 오류가 나더라도 훅 실행은 유지한다.
 *
 * @param {string | null} cachePath
 * @param {GuardCache} state
 */
function writeCache(cachePath, state) {
  if (cachePath === null) return;
  const dir = path.dirname(cachePath);
  const tmpPath = `${cachePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(tmpPath, JSON.stringify(state), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, cachePath);
  } catch {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // 임시 파일 정리 실패는 무시한다.
    }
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
 * 컨텍스트 구간별 사용자 배너와 모델 행동 지시문을 생성한다.
 *
 * @param {25 | 30 | 35} band
 * @param {number} usedTokens
 * @param {number} windowTokens
 * @returns {{ markdown: string; systemText: string }}
 */
function buildContextAlert(band, usedTokens, windowTokens) {
  const pct = ((usedTokens / windowTokens) * 100).toFixed(1);
  const usageLabel = `${pct}% (${formatK(usedTokens)} / ${formatK(windowTokens)})`;

  if (band === 35) {
    return {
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
      markdown: [
        '> [!WARNING]',
        `> **컨텍스트 사용량 ${usageLabel} — 인계 준비 단계:** 현재 소단위 작업을 마무리하고 다음 세션 인계를 준비하세요.`,
      ].join('\n'),
      systemText: `[thinking-gate] 컨텍스트 사용량이 ${usageLabel}(30% 이상)입니다. 현재 소단위를 마무리하고 다음 세션 인계를 준비하세요.`,
    };
  }

  return {
    markdown: [
      '> [!NOTE]',
      `> **컨텍스트 사용량 ${usageLabel}:** 불필요한 파일 탐색·전체 로그 출력을 중단하고 현재 작업 범위에 집중하세요.`,
    ].join('\n'),
    systemText: `[thinking-gate] 컨텍스트 사용량이 ${usageLabel}(25% 이상)입니다. 불필요한 파일 탐색과 전체 로그 출력을 중단하고 현재 작업 범위에 집중하세요.`,
  };
}

/**
 * `PreToolUse`(`run_command`) 이벤트를 처리한다.
 *
 * @param {Record<string, unknown>} payload
 * @returns {never}
 */
function handlePreToolUse(payload) {
  const toolCall = payload.toolCall;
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

  const blocked = evaluateTransitionGuard(commandLine, payload.modelName);
  if (blocked !== null) {
    const actualText = blocked.actual ?? '추론 수준 미확인';
    const reApproveHint = HUMAN_GATE_SUBCOMMANDS.has(blocked.subcommand)
      ? ' (전환 후 해당 승인 키워드를 다시 입력해 주세요.)'
      : '';
    const reason =
      `다음 단계(${blocked.targetPhase})는 최소 생각 레벨 '${blocked.required}' 이상이 필요합니다 ` +
      `(현재 모델: ${blocked.modelLabel}, 판정: ${actualText}). ` +
      `상태를 바꾸기 전에 사용자에게 /model에서 '${blocked.required}' 이상 모델로 전환하도록 안내하세요.${reApproveHint}`;
    fs.writeSync(1, JSON.stringify({ decision: 'deny', reason }));
    process.exit(0);
  }

  // 통과 시에는 반드시 빈 stdout + 종료 코드 0으로 종료한다.
  process.exit(0);
}

/**
 * `PreInvocation` 이벤트를 처리한다.
 *
 * @param {Record<string, unknown>} payload
 * @returns {never}
 */
function handlePreInvocation(payload) {
  const root = resolveRoot(payload);
  const phase = readPhase(root);
  const thinkingVerdict = evaluateThinkingGuard(phase, payload.modelName);

  // 1. 하한 미달 또는 추론 수준 미확인 → 캐시 생략 없이 매번 즉시 차단
  if (thinkingVerdict.status === 'block') {
    const actualText = thinkingVerdict.actual ?? '추론 수준 미확인';
    const userMessage =
      `⛔ [thinking-gate] ${thinkingVerdict.phase} 단계 최소 생각 레벨 미달 — ` +
      `현재: ${thinkingVerdict.modelLabel} (${actualText}), 최소 필요: ${thinkingVerdict.required}. ` +
      `\`/model\`에서 ${thinkingVerdict.required} 이상 모델로 전환한 뒤 다시 진행하세요.`;
    fs.writeSync(
      1,
      JSON.stringify({
        injectSteps: [{ errorMessage: { userMessage } }],
        terminationBehavior: 'terminate',
      }),
    );
    process.exit(0);
  }

  const cachePath = resolveCachePath(payload.conversationId);
  const cached = readCache(cachePath);
  /** @type {GuardCache} */
  const nextCache = { ...cached };
  let cacheDirty = false;

  /** @type {string[]} */
  const userMarkdownBlocks = [];
  /** @type {string[]} */
  const systemTexts = [];

  // 2. 생각 레벨 안내 항목은 systemTexts에 추가하지 않는다(컨텍스트 경고가 없을 때 모델 토큰 소모 0).
  if (thinkingVerdict.status === 'unrestricted') {
    if (cached.phase !== null || cached.effort !== null) {
      nextCache.phase = null;
      nextCache.effort = null;
      cacheDirty = true;
    }
  } else if (thinkingVerdict.status === 'match' || thinkingVerdict.status === 'above') {
    const changed =
      cached.phase !== thinkingVerdict.phase || cached.effort !== thinkingVerdict.actual;
    if (changed) {
      if (thinkingVerdict.status === 'match') {
        userMarkdownBlocks.push(
          [
            '> [!TIP]',
            `> **생각 레벨 확인 (\`${thinkingVerdict.phase}\`):** 현재 \`${thinkingVerdict.actual}\` (권장 최소 \`${thinkingVerdict.required}\` 일치) — 단계 작업을 진행합니다.`,
          ].join('\n'),
        );
      } else {
        userMarkdownBlocks.push(
          [
            '> [!WARNING]',
            `> **상위 생각 레벨 사용 중 (\`${thinkingVerdict.phase}\`):** 현재 \`${thinkingVerdict.actual}\` (권장 최소 \`${thinkingVerdict.required}\` 초과). 비용 절약을 위해 필요 시 \`/model\`에서 \`${thinkingVerdict.required}\`로 낮출 수 있습니다.`,
          ].join('\n'),
        );
      }
      nextCache.phase = thinkingVerdict.phase;
      nextCache.effort = thinkingVerdict.actual;
      cacheDirty = true;
    }
  }

  // 3. 컨텍스트 사용량 감시 (25% · 30% · 35%)
  const tokenInfo = extractLatestTranscriptTokens(payload.transcriptPath);
  if (tokenInfo !== null) {
    const windowTokens = resolveContextWindowTokens(payload.modelName);
    const ratio = tokenInfo.usedTokens / windowTokens;
    const band = classifyContextBand(ratio);
    const invocationNum =
      typeof payload.invocationNum === 'number' && Number.isFinite(payload.invocationNum)
        ? payload.invocationNum
        : null;

    if (band < cached.contextBand) {
      // `/compact` 등으로 컨텍스트 구간이 내려오면 캐시도 함께 내려 재상승 시 경보를 놓치지 않는다.
      nextCache.contextBand = band;
      cacheDirty = true;
    } else if (band !== 0) {
      const escalated = band > cached.contextBand;
      const newTurnRemind = band === 35 && cached.contextBand === 35 && invocationNum === 1;
      if (escalated || newTurnRemind) {
        const alert = buildContextAlert(band, tokenInfo.usedTokens, windowTokens);
        userMarkdownBlocks.push(alert.markdown);
        systemTexts.push(alert.systemText);
        if (nextCache.contextBand !== band) {
          nextCache.contextBand = band;
          cacheDirty = true;
        }
      }
    }
  }

  if (cacheDirty) {
    writeCache(cachePath, nextCache);
  }

  if (userMarkdownBlocks.length === 0) {
    process.exit(0);
  }

  fs.writeSync(
    1,
    JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: systemTexts.join('\n'),
            metadata: {
              user_markdown: userMarkdownBlocks.join('\n\n'),
            },
          },
        },
      ],
      terminationBehavior: '',
    }),
  );
  process.exit(0);
}

/**
 * CLI 인자(`--event=PreToolUse` / `--event=PreInvocation`)에서 이벤트 종류를 읽는다.
 * stdin JSON 파싱이 실패하더라도 호출된 이벤트 계약에 맞는 응답을 돌려주기 위해서다.
 *
 * @param {readonly string[]} argv
 * @returns {'PreToolUse' | 'PreInvocation' | null}
 */
function resolveCliEvent(argv) {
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
 * 스크립트가 직접 실행된 경우인지 판별한다.
 * `-e`/`-p` 평가 실행과 테스트 import 시에는 `main()`을 실행하지 않는다.
 *
 * @returns {boolean}
 */
function isDirectExecution() {
  const entryFile = process.argv[1];
  if (!entryFile || entryFile === '-') return false;

  const codeInArguments = process.execArgv.some((argument) =>
    /^(?:--(?:eval|print)(?:=|$)|-[ep]+$)/.test(argument),
  );
  if (codeInArguments) return false;

  const hookFile = fileURLToPath(import.meta.url);
  if (path.relative(hookFile, entryFile) === '') return true;

  try {
    return (
      path.relative(fs.realpathSync.native(hookFile), fs.realpathSync.native(entryFile)) === ''
    );
  } catch {
    return false;
  }
}

async function main() {
  const cliEvent = resolveCliEvent(process.argv);
  const raw = await readStdin();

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

  const effectiveEvent =
    cliEvent ?? (payload?.hookEventName === 'PreToolUse' ? 'PreToolUse' : 'PreInvocation');

  if (effectiveEvent === 'PreToolUse') {
    if (payload === null) {
      fs.writeSync(
        1,
        JSON.stringify({
          decision: 'force_ask',
          reason: 'thinking-gate-agy: PreToolUse 입력 파싱에 실패해 사람 확인을 요청합니다.',
        }),
      );
      process.exit(0);
    }
    handlePreToolUse(payload);
  }

  // PreInvocation에서 stdin이 비었거나 깨졌더라도 활성 phase라면 fail-closed로 차단한다.
  handlePreInvocation(payload ?? {});
}

if (isDirectExecution()) {
  await main();
}
