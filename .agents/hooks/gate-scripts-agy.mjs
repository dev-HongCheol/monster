#!/usr/bin/env node
// @ts-check
// Antigravity PreToolUse 편집 잠금 훅.
// `.claude/hooks/gate-scripts.mjs`의 `editDenialReasonForFile`을 직접 공유해 Claude Code와
// 동일한 단계별 편집 잠금 및 Cocos `.meta` 상시 차단 규칙을 적용한다.
//
// 허용 시에는 반드시 빈 stdout + 종료 코드 0으로 종료한다. 빈 JSON(`{}`)은 전면 차단으로
// 동작하고 `{"decision":"allow"}`는 샌드박스 밖 권한 프롬프트까지 우회하는 위험이 있다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertSafeWindowsPathChain,
  editDenialReasonForFile,
} from '../../.claude/hooks/gate-scripts.mjs';
import { isQuestionBypassInput } from './shell-parser-agy.mjs';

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
 * @typedef {{ decision: 'deny'; reason: string }} GateDecision
 * @typedef {{
 *   assertSafePathChain?: (absPath: string) => unknown;
 *   existsSync?: (p: string) => boolean;
 *   readFileSync?: (p: string, enc: BufferEncoding) => string;
 * }} LoadPhaseIo
 * @typedef {{
 *   loadPhase?: (root: string) => string | undefined;
 *   editDenialReasonForFile?: typeof editDenialReasonForFile;
 * }} GateScriptsDeps
 */

/** 의도된 게이트 차단 사유를 `evaluateGateScripts`의 오류 경계까지 손실 없이 전달한다. */
export class GateDenyError extends Error {
  /** @param {string} reason */
  constructor(reason) {
    super(reason);
    this.name = 'GateDenyError';
  }
}

/**
 * Node.js `execArgv`에 실제 코드 평가 옵션이 들어 있는지 판별한다.
 * `-p`·`--print`·`--print=...`는 바로 다음 원소가 `-`로 시작하지 않는 코드 인자일 때만 평가 모드로
 * 인정한다 — `node -p -- <entry>`·`node --print -- <entry>`·`node -p --no-warnings <entry>`는
 * 표현식 없이 `<entry>`를 직접 실행하므로 여기서 `true`를 반환하면 편집 잠금이 무음 허용된다.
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
 * 현재 모듈이 CLI 엔트리로 직접 실행 중인지 판별한다.
 * 명시적 비직접 실행 근거(`argv[1]` 부재/`'-'`·코드 평가 `execArgv`)가 없는데 `realpath`
 * 2단(`realpathNative`)과 3단(`realpath`) 비교가 모두 실패하면 오류 종류와 무관하게
 * `'indeterminate'`를 반환해 호출부가 fail-closed로 차단하게 한다.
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
      // 다음 단계 폴백으로 재시도하고, 두 단계 모두 실패하면 fail-closed로 끝낸다.
    }
  }
  return 'indeterminate';
}

/**
 * 실행 모드에 따라 `main()` 실행, 판별 불가 차단, import 무동작 중 하나를 선택한다.
 *
 * @param {ExecutionMode} mode
 * @param {{ runMain: () => Promise<void> | void; onDeny: (reason: string) => unknown }} handlers
 * @returns {Promise<void>}
 */
export async function dispatchExecutionMode(mode, handlers) {
  if (mode === 'direct') {
    await handlers.runMain();
    return;
  }
  if (mode === 'indeterminate') {
    handlers.onDeny('⛔ [GATE] 훅 실행 경로를 안전하게 확인할 수 없어 차단합니다.');
  }
}

/**
 * Antigravity PreToolUse 페이로드에서 저장소 루트를 구한다.
 * 훅 프로세스의 작업 디렉터리는 `.agents/`이므로 `workspacePaths[0]`과 `cwd`를 우선 사용하고,
 * 둘 다 없을 때만 이 스크립트 위치(`.agents/hooks/`)에서 두 단계 위로 폴백한다.
 *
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
 * 도구 인자에서 비어 있지 않은 모든 대상 파일 경로 후보를 추출한다 (CLI·IDE·App 도구명 호환).
 * 빈 문자열(`Path: ""`)은 건너뛰되, 공백만으로 된 문자열이나 복수 키(`Path`+`TargetFile`)가
 * 함께 전달된 경우 앞선 키만 보고 뒤쪽 보호 대상 경로를 놓치지 않도록 중복을 제거한 모든 후보를 반환한다.
 *
 * @param {Record<string, unknown>} payload
 * @returns {string[]}
 */
export function extractTargetPaths(payload) {
  const toolCall = payload.toolCall;
  if (typeof toolCall !== 'object' || toolCall === null) return [];
  const args = /** @type {Record<string, unknown>} */ (toolCall).args;
  if (typeof args !== 'object' || args === null) return [];
  const record = /** @type {Record<string, unknown>} */ (args);
  /** @type {string[]} */
  const paths = [];
  for (const candidate of [record.Path, record.TargetFile, record.file_path]) {
    if (typeof candidate === 'string' && candidate !== '' && !paths.includes(candidate)) {
      paths.push(candidate);
    }
  }
  return paths;
}

/**
 * 허용 통과 — stdout에 아무것도 쓰지 않고 종료한다.
 * @returns {never}
 */
function allow() {
  process.exit(0);
}

/**
 * 편집 차단 결정을 stdout에 동기 출력하고 종료한다.
 * @param {string} reason
 * @returns {never}
 */
function deny(reason) {
  fs.writeSync(1, JSON.stringify({ decision: 'deny', reason }));
  process.exit(0);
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
 * 저장소의 `.claude/workflow-state.json`에서 현재 `phase`를 읽는다.
 * 경로 체인 오류·파일 부재·파싱 실패 시 후속 파일시스템 조회 없이 `GateDenyError`를 던진다.
 *
 * @param {string} root
 * @param {LoadPhaseIo} [io]
 * @returns {string | undefined}
 */
export function loadPhase(root, io = {}) {
  const statePath = path.join(root, '.claude', 'workflow-state.json');
  const checkChain = io.assertSafePathChain ?? assertSafeWindowsPathChain;
  const exists = io.existsSync ?? fs.existsSync;
  const readFile = io.readFileSync ?? ((p, enc) => fs.readFileSync(p, enc));
  try {
    checkChain(statePath);
  } catch {
    throw new GateDenyError(
      '⛔ [GATE] workflow-state.json 경로를 안전하게 확인할 수 없어 차단합니다.',
    );
  }
  if (!exists(statePath)) {
    throw new GateDenyError(
      '⛔ [GATE] workflow-state.json 없음. `workflow.mjs start <feature>`부터 시작하세요.',
    );
  }
  try {
    const parsed = JSON.parse(readFile(statePath, 'utf8'));
    return typeof parsed?.phase === 'string' ? parsed.phase : undefined;
  } catch {
    throw new GateDenyError('⛔ [GATE] workflow-state.json 파싱 실패로 차단합니다.');
  }
}

/**
 * Antigravity `PreToolUse` 페이로드를 평가해 차단 결정(`{ decision: 'deny', reason }`) 또는 허용(`null`)을 반환한다.
 * `deps`는 테스트 DI 전용이며, 비신뢰 `payload` 내부의 동명 필드는 일절 참조하지 않는다.
 *
 * @param {unknown} payload
 * @param {GateScriptsDeps} [deps]
 * @returns {GateDecision | null}
 */
export function evaluateGateScripts(payload, deps = {}) {
  try {
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      return { decision: 'deny', reason: '⛔ [GATE] hook 입력 형식이 올바르지 않아 차단합니다.' };
    }
    const record = /** @type {Record<string, unknown>} */ (payload);
    const targetPaths = extractTargetPaths(record);
    if (targetPaths.length === 0) {
      return {
        decision: 'deny',
        reason: '⛔ [GATE] 편집 대상 파일 경로를 확인할 수 없어 차단합니다.',
      };
    }

    const readPhase = deps.loadPhase ?? loadPhase;
    const checkEdit = deps.editDenialReasonForFile ?? editDenialReasonForFile;
    const root = resolveRoot(record);
    const getPhase = () => readPhase(root);
    for (const targetPath of targetPaths) {
      const reason = checkEdit(root, targetPath, getPhase);
      if (reason !== null) return { decision: 'deny', reason };
    }
    if (isQuestionBypassInput(record.lastUserInput)) {
      return {
        decision: 'deny',
        reason:
          '⛔ [GATE] `;;` 질문 턴에서는 파일을 생성하거나 수정할 수 없습니다. 파일을 수정하려면 `;;` 없이 현재 단계 권장 생각 레벨에서 요청하세요.',
      };
    }
    return null;
  } catch (err) {
    if (err instanceof GateDenyError) {
      return { decision: 'deny', reason: err.message };
    }
    return {
      decision: 'deny',
      reason: '⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.',
    };
  }
}

async function main() {
  try {
    const raw = await readStdin();

    /** @type {unknown} */
    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      // 입력을 읽지 못하면 게이트 판단이 불가능하므로 fail-closed로 차단한다.
      deny('⛔ [GATE] hook 입력 파싱 실패. 게이트 판단 불가로 차단합니다.');
    }

    const decision = evaluateGateScripts(payload);
    if (decision !== null) deny(decision.reason);
    allow();
  } catch {
    deny('⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.');
  }
}

await dispatchExecutionMode(resolveExecutionMode(), { runMain: main, onDeny: deny });
