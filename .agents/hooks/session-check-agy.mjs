#!/usr/bin/env node
// @ts-check
// Antigravity SessionStart 점검 훅.
// 세션 시작 시 필수 gstack 스킬(`gstack-cso`, `gstack-browse`) 존재 여부, 현재 워크플로우
// `phase`, `~/.gbrain/brain.pglite/.gbrain-lock/lock`의 타 세션 점유 여부를 확인한다.
// 이상이 있으면 Antigravity CLI 호환 `<hook-banner>` `systemMessage`(단일 블록, `metadata` 없음)로
// 경고를 주입하고, 이상이 없으면 빈 출력 + 종료 코드 0으로 조용히 종료한다.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHookBannerSystemMessage, readPhaseState } from './thinking-gate-agy.mjs';

const REQUIRED_GSTACK_SKILLS = ['gstack-cso', 'gstack-browse'];

/** JavaScript `Date`가 `toISOString()`을 안전하게 생성할 수 있는 최대 epoch ms 절대값. */
const MAX_VALID_DATE_MS = 8.64e15;

/** 잠금 파일 `subcommand`에 허용하는 안전한 식별자 형식(마크다운·프롬프트 주입 차단). */
const SAFE_SUBCOMMAND_RE = /^[a-z0-9_-]{1,24}$/;

/** Antigravity 표면별 `~/.gemini/<dir>/skills` 후보(CLI · 2.0 App · IDE). */
const ANTIGRAVITY_PRODUCT_DIRS = ['antigravity-cli', 'antigravity', 'antigravity-ide'];

/**
 * Antigravity는 새 세션 시작 직전 `gbrain serve` MCP를 먼저 띄우고 직후 `SessionStart`를
 * 실행한다. 이 시간(ms) 이내에 획득된 락은 현재 세션이 방금 기동한 정상 락으로 보고 오탐을 막는다.
 */
const RECENT_ACQUIRE_GRACE_MS = 15_000;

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
 *   pid: number;
 *   acquiredAt: number | null;
 *   command: string | null;
 *   subcommand: string | null;
 * }} GbrainLockInfo
 * @typedef {{
 *   existsSync?: (p: string) => boolean;
 *   statSync?: (p: string) => { isDirectory: () => boolean };
 *   readFileSync?: (p: string, enc: BufferEncoding) => string;
 * }} ReadLockIo
 * @typedef {{
 *   readLockContent?: (homeDir: string) => string | null;
 *   readLockIo?: ReadLockIo;
 *   isProcessAlive?: (pid: number) => boolean;
 *   kill?: (pid: number, signal: 0) => void;
 * }} LockHolderDeps
 * @typedef {{
 *   injectSteps: [{ systemMessage: { systemMessage: string } }];
 * }} SessionCheckOutput
 * @typedef {{
 *   homeDir?: string;
 *   nowMs?: number;
 *   kill?: (pid: number, signal: 0) => void;
 *   isProcessAlive?: (pid: number) => boolean;
 *   readPhaseState?: (root: string) => ReturnType<typeof readPhaseState>;
 *   readLockContent?: (homeDir: string) => string | null;
 *   readLockIo?: ReadLockIo;
 *   existsSync?: (p: string) => boolean;
 * }} SessionCheckDeps
 */

/**
 * Node.js `execArgv`에 실제 코드 평가 옵션이 들어 있는지 판별한다.
 * `-p`·`--print`·`--print=...`는 바로 다음 원소가 `-`로 시작하지 않는 코드 인자일 때만 평가 모드로
 * 인정한다 — `node -p -- <entry>`·`node --print -- <entry>`·`node -p --no-warnings <entry>`는
 * 표현식 없이 `<entry>`를 직접 실행하므로 여기서 `true`를 반환하면 세션 점검이 생략된다.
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
 * `'indeterminate'`를 반환해 호출부가 `[!CAUTION]` 경고 배너를 출력하게 한다.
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
      // 다음 단계 폴백으로 재시도하고, 두 단계 모두 실패하면 경고 경로로 끝낸다.
    }
  }
  return 'indeterminate';
}

/**
 * 실행 모드에 따라 `main()` 실행, 판별 불가 경고 출력, import 무동작 중 하나를 선택한다.
 *
 * @param {ExecutionMode} mode
 * @param {{ runMain: () => Promise<void> | void; onIndeterminate: (reason: string) => unknown }} handlers
 * @returns {Promise<void>}
 */
export async function dispatchExecutionMode(mode, handlers) {
  if (mode === 'direct') {
    await handlers.runMain();
    return;
  }
  if (mode === 'indeterminate') {
    handlers.onIndeterminate(
      '세션 점검 훅 실행 경로를 안전하게 확인할 수 없어 환경 점검을 완료하지 못했습니다.',
    );
  }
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
 * SessionStart 페이로드에서 저장소 루트를 구한다.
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
 * 주어진 PID 프로세스가 현재 살아 있는지 확인한다.
 * `process.kill(pid, 0)`은 시그널을 보내지 않고 존재·권한만 확인한다.
 * `EPERM`은 다른 사용자/권한의 살아 있는 프로세스를 뜻하므로 alive로 판정한다.
 *
 * @param {number} pid
 * @param {(pid: number, signal: 0) => void} [killFn]
 * @returns {boolean}
 */
export function isProcessAlive(pid, killFn = process.kill) {
  try {
    killFn(pid, 0);
    return true;
  } catch (err) {
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    return code === 'EPERM';
  }
}

/**
 * `.gbrain-lock/lock` 파일에서 PID와 메타데이터를 추출한다.
 * 실제 `gbrain`의 JSON 포맷(`{ pid, acquired_at, command, subcommand }`)과 단순 PID 문자열을 모두 지원한다.
 *
 * @param {string} raw
 * @returns {GbrainLockInfo | null}
 */
export function parseLockInfo(raw) {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (/^\d+$/.test(trimmed)) {
    const n = Number.parseInt(trimmed, 10);
    if (Number.isSafeInteger(n) && n > 0) {
      return { pid: n, acquiredAt: null, command: null, subcommand: null };
    }
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed?.pid === 'number' && Number.isSafeInteger(parsed.pid) && parsed.pid > 0) {
      const acquiredAt =
        typeof parsed.acquired_at === 'number' &&
        Number.isFinite(parsed.acquired_at) &&
        Math.abs(parsed.acquired_at) <= MAX_VALID_DATE_MS
          ? parsed.acquired_at
          : null;
      const safeSubcommand =
        typeof parsed.subcommand === 'string' && SAFE_SUBCOMMAND_RE.test(parsed.subcommand)
          ? parsed.subcommand
          : null;
      return {
        pid: parsed.pid,
        acquiredAt,
        command: null,
        subcommand: safeSubcommand,
      };
    }
  } catch {
    // JSON 형식이 아니면 잠금 메타데이터를 해석할 수 없다.
  }
  return null;
}

/**
 * `~/.gbrain/brain.pglite/.gbrain-lock` 내용을 읽는다.
 * 실제 `gbrain`은 atomic `mkdir`로 `.gbrain-lock` 디렉터리를 만들고 내부 `lock` 파일에 기록하며,
 * 하위 호환을 위해 `.gbrain-lock`이 일반 파일인 경우도 함께 지원한다.
 *
 * @param {string} homeDir
 * @param {ReadLockIo} [io]
 * @returns {string | null}
 */
export function readLockContent(homeDir, io = {}) {
  const exists = io.existsSync ?? fs.existsSync;
  const statFn = io.statSync ?? fs.statSync;
  const readFile = io.readFileSync ?? ((p, enc) => fs.readFileSync(p, enc));
  const lockPath = path.join(homeDir, '.gbrain', 'brain.pglite', '.gbrain-lock');
  try {
    if (!exists(lockPath)) return null;
    const stat = statFn(lockPath);
    const filePath = stat.isDirectory() ? path.join(lockPath, 'lock') : lockPath;
    if (!exists(filePath)) return null;
    return readFile(filePath, 'utf8');
  } catch {
    return null;
  }
}

/**
 * `~/.gbrain/brain.pglite/.gbrain-lock`이 다른 살아 있는 세션에 점유 중인지 확인한다.
 *
 * @param {string} homeDir
 * @param {number} [nowMs]
 * @param {LockHolderDeps} [deps]
 * @returns {GbrainLockInfo | null} 타 세션 점유 정보, 충돌이 없으면 `null`
 */
export function findGbrainLockHolder(homeDir, nowMs = Date.now(), deps = {}) {
  const readLock = deps.readLockContent ?? ((h) => readLockContent(h, deps.readLockIo));
  const checkAlive = deps.isProcessAlive ?? ((pid) => isProcessAlive(pid, deps.kill));
  const raw = readLock(homeDir);
  if (raw === null) return null;
  const info = parseLockInfo(raw);
  if (info === null) return null;
  if (!checkAlive(info.pid)) return null;
  if (info.acquiredAt !== null && nowMs - info.acquiredAt < RECENT_ACQUIRE_GRACE_MS) {
    return null;
  }
  return info;
}

/**
 * `SessionStart` 페이로드의 `transcriptPath`·`artifactDirectoryPath`에서 현재 Antigravity
 * 제품 디렉터리(`antigravity-cli` · `antigravity` · `antigravity-ide`)를 유추한다.
 *
 * @param {Record<string, unknown>} payload
 * @returns {string | null}
 */
export function detectProductDir(payload) {
  for (const raw of [payload.transcriptPath, payload.artifactDirectoryPath]) {
    if (typeof raw !== 'string') continue;
    const match = /[/\\]\.gemini[/\\](antigravity(?:-cli|-ide)?)(?:[/\\]|$)/i.exec(raw);
    if (match) return match[1].toLowerCase();
  }
  return null;
}

/**
 * Antigravity 필수 `gstack` 스킬(`SKILL.md`) 중 누락된 목록을 반환한다.
 *
 * @param {string} homeDir
 * @param {Record<string, unknown>} payload
 * @param {{ existsSync?: (p: string) => boolean }} [deps]
 * @returns {{ missing: string[], checkedRootLabel: string }}
 */
export function findMissingGstackSkills(homeDir, payload, deps = {}) {
  const exists = deps.existsSync ?? fs.existsSync;
  const detected = detectProductDir(payload);
  const candidates = detected !== null ? [detected] : ANTIGRAVITY_PRODUCT_DIRS;

  const existing = candidates
    .map((dir) => ({ dir, skillsRoot: path.join(homeDir, '.gemini', dir, 'skills') }))
    .filter(({ skillsRoot }) => exists(skillsRoot));

  const targets =
    existing.length > 0
      ? existing
      : [
          {
            dir: candidates[0],
            skillsRoot: path.join(homeDir, '.gemini', candidates[0], 'skills'),
          },
        ];

  const missing = REQUIRED_GSTACK_SKILLS.filter(
    (skill) => !targets.some(({ skillsRoot }) => exists(path.join(skillsRoot, skill, 'SKILL.md'))),
  );
  const checkedRootLabel = targets.map(({ dir }) => `~/.gemini/${dir}/skills/`).join(', ');
  return { missing, checkedRootLabel };
}

/**
 * `SessionStart` 페이로드를 평가해 경고 배너 출력 객체 또는 무경고(`null`)를 반환한다.
 * `deps`는 테스트 DI 전용이며, 비신뢰 `payload` 내부의 동명 필드는 일절 참조하지 않는다.
 *
 * @param {unknown} payload
 * @param {SessionCheckDeps} [deps]
 * @returns {SessionCheckOutput | null}
 */
export function evaluateSessionCheck(payload, deps = {}) {
  const normalized =
    typeof payload === 'object' && payload !== null && !Array.isArray(payload)
      ? /** @type {Record<string, unknown>} */ (payload)
      : {};
  const homeDir = deps.homeDir ?? os.homedir();
  const nowMs = deps.nowMs ?? Date.now();
  const readPhase = deps.readPhaseState ?? readPhaseState;
  const lockDeps = {
    readLockContent: deps.readLockContent,
    readLockIo: deps.readLockIo,
    isProcessAlive: deps.isProcessAlive,
    kill: deps.kill,
  };
  const skillDeps = { existsSync: deps.existsSync };

  const root = resolveRoot(normalized);
  const phaseState = readPhase(root);

  /** @type {string[]} */
  const warnings = [];

  const lockHolder = findGbrainLockHolder(homeDir, nowMs, lockDeps);
  if (lockHolder !== null) {
    const details = [`PID ${lockHolder.pid}`];
    if (lockHolder.subcommand !== null) {
      details.push(`subcommand=${lockHolder.subcommand}`);
    }
    if (lockHolder.acquiredAt !== null) {
      details.push(`acquired_at=${new Date(lockHolder.acquiredAt).toISOString()}`);
    }
    warnings.push(
      `gbrain 로컬 DB 잠금 충돌 감지: \`~/.gbrain/brain.pglite/.gbrain-lock/lock\`이 다른 프로세스(${details.join(', ')})에 점유 중입니다. 현재 세션에서 gbrain MCP가 누락될 수 있습니다.`,
    );
  }

  const { missing: missingSkills, checkedRootLabel } = findMissingGstackSkills(
    homeDir,
    normalized,
    skillDeps,
  );
  if (missingSkills.length > 0) {
    warnings.push(
      `필수 gstack 스킬 누락: ${missingSkills.map((s) => `\`${s}\``).join(', ')} (${checkedRootLabel} 확인 필요).`,
    );
  }

  if (warnings.length === 0) {
    return null;
  }

  const phaseNote =
    phaseState.kind === 'known'
      ? `현재 워크플로 상태: \`phase=${phaseState.phase}\``
      : phaseState.kind === 'unknown' || phaseState.kind === 'error'
        ? '현재 워크플로 상태: (알 수 없는 phase)'
        : null;

  const bannerMarkdown = [
    '> [!CAUTION]',
    '> # 🚨 Antigravity 세션 환경 점검 경고',
    '>',
    ...warnings.map((w) => `> - ${w}`),
    ...(phaseNote !== null ? ['>', `> - ${phaseNote}`] : []),
  ].join('\n');

  const systemMessage = buildHookBannerSystemMessage(
    [{ severity: 0, markdown: bannerMarkdown }],
    [
      '[session-check-agy] 세션 시작 환경 점검 경고가 감지되었습니다. 첫 응답 최상단에 위 경고 배너를 출력하고 필요 시 사용자에게 확인을 안내하세요.',
    ],
  );

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage,
        },
      },
    ],
  };
}

/**
 * 실행 경로 판별 불가 시 `[!CAUTION]` 배너를 출력하고 종료한다.
 * @param {string} reason
 * @returns {never}
 */
function emitIndeterminateBanner(reason) {
  const bannerMarkdown = [
    '> [!CAUTION]',
    '> # 🚨 Antigravity 세션 환경 점검 경고',
    '>',
    `> - ${reason}`,
  ].join('\n');
  const systemMessage = buildHookBannerSystemMessage(
    [{ severity: 0, markdown: bannerMarkdown }],
    [
      '[session-check-agy] 세션 시작 점검 훅 실행 경로 확인에 실패했습니다. 첫 응답 최상단에 위 경고 배너를 출력하세요.',
    ],
  );
  fs.writeSync(
    1,
    JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage,
          },
        },
      ],
    }),
  );
  process.exit(0);
}

async function main() {
  const raw = await readStdin();
  /** @type {unknown} */
  let payload = {};
  if (raw.trim() !== '') {
    try {
      payload = JSON.parse(raw);
    } catch {
      // SessionStart 입력이 깨졌더라도 점검 자체는 홈 디렉터리 기준으로 계속 진행한다.
    }
  }

  const output = evaluateSessionCheck(payload);
  if (output !== null) {
    fs.writeSync(1, JSON.stringify(output));
  }
  process.exit(0);
}

await dispatchExecutionMode(resolveExecutionMode(), {
  runMain: main,
  onIndeterminate: emitIndeterminateBanner,
});
