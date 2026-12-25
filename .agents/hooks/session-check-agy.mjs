#!/usr/bin/env node
// @ts-check
// Antigravity SessionStart 점검 훅.
// 세션 시작 시 필수 gstack 스킬(`gstack-cso`, `gstack-browse`) 존재 여부와 현재 워크플로우
// `phase`를 확인한다.
// 이상이 있으면 Antigravity CLI 호환 `<hook-banner>` `systemMessage`(단일 블록, `metadata` 없음)로
// 경고를 주입하고, 이상이 없으면 빈 출력 + 종료 코드 0으로 조용히 종료한다.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHookBannerSystemMessage, readPhaseState } from './thinking-gate-agy.mjs';

const REQUIRED_GSTACK_SKILLS = ['gstack-cso', 'gstack-browse'];

/** Antigravity 표면별 `~/.gemini/<dir>/skills` 후보(CLI · 2.0 App · IDE). */
const ANTIGRAVITY_PRODUCT_DIRS = ['antigravity-cli', 'antigravity', 'antigravity-ide'];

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
 *   injectSteps: [{ systemMessage: { systemMessage: string } }];
 * }} SessionCheckOutput
 * @typedef {{
 *   homeDir?: string;
 *   readPhaseState?: (root: string) => ReturnType<typeof readPhaseState>;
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
  const readPhase = deps.readPhaseState ?? readPhaseState;
  const skillDeps = { existsSync: deps.existsSync };

  const root = resolveRoot(normalized);
  const phaseState = readPhase(root);

  /** @type {string[]} */
  const warnings = [];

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
