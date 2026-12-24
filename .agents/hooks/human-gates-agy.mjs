#!/usr/bin/env node
// @ts-check
// Antigravity PreToolUse 사람 게이트 · 조기 머지 차단 · 한정 자동 승인 훅 (`matcher: "run_command"`).
//
// 평가 우선순위:
// 0. `;;` 질문 턴의 상태 변경·커밋·푸시·PR 공개·색인 쓰기 명령 → `deny` (자동 승인도 금지)
// 1. 미승인 워크플로우 사람 게이트 4종(`start`·`approve-plan`·`approve-pr`·`rework`) → `deny`
// 2. `pr-ready` 외 단계의 `gh pr ready` · `gh pr merge` → `deny`
// 3. `wf` 목표 생각 레벨 미달·미확인(`evaluateTransitionGuard`) → `deny` (훅 순서 독립)
// 4. `pr-ready` 단계에서 `extractPrPublishCommands`에 `'pr merge'` 포함 → `force_ask` (엔터 확정)
// 5. `wf start` 비허용 출발 상태(`error`·`unknown`·진행 중 `known`) 또는 기존 `feat/<slug>` 존재 → `force_ask`
// 6. 엄격 파서(`parseSingleDirectCommand`)·작업트리 실경로·화이트리스트 4종 통과 → `auto_approve`
//    (wf 게이트 4종 · `gh pr ready`[번호 생략] · `node .claude/lib/gbrain-sync.mjs` ·
//     `pr-ready`/승인 턴 `user-verification`의 한정 `git add`/`commit -m`/`push`)

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractPrPublishCommand,
  extractPrPublishCommands,
  extractWorkflowGateCommand,
  extractWorkflowGateCommands,
  extractWorkflowSubcommands,
  GATE_RULES,
  getQuestionBypassCommandDenial,
  isExplicitApproval,
  isQuestionBypassInput,
  parseSingleDirectCommand,
  resolveExplicitApproval,
} from './shell-parser-agy.mjs';
import {
  evaluateThinkingGuard,
  evaluateTransitionGuard,
  formatTransitionDenyReason,
  GATE_START_PHASES,
  readPhaseState,
  TRANSITION_TARGET_PHASE,
} from './thinking-gate-agy.mjs';

export {
  extractPrPublishCommand,
  extractPrPublishCommands,
  extractWorkflowGateCommand,
  extractWorkflowGateCommands,
  extractWorkflowSubcommands,
  isExplicitApproval,
};

/** @typedef {import('./shell-parser-agy.mjs').GateCommand} GateCommand */
/** @typedef {import('./thinking-gate-agy.mjs').PhaseState} PhaseState */
/** @typedef {{ decision: 'deny' | 'force_ask'; reason: string } | { decision: 'auto_approve' }} HumanGateDecision */
/** @typedef {{ realpathSync?: (p: string) => string; platform?: NodeJS.Platform }} RealPathDeps */
/**
 * @typedef {{
 *   env?: NodeJS.ProcessEnv;
 *   readPhaseState?: (root: string) => PhaseState;
 *   checkLocalFeatureBranch?: (root: string, slug: string) => 'absent' | 'exists' | 'uncertain';
 *   isHeadOnFeatureBranch?: (root: string, feature: string | null) => boolean;
 *   areAllPathsUntrackedInGit?: (root: string, relPaths: readonly string[], env?: NodeJS.ProcessEnv) => boolean;
 *   hasExactRepoFile?: (root: string, token: string | undefined, opts?: { allowLeadingDotSlash?: boolean }) => boolean;
 *   isSameRealPath?: (a: string, b: string) => boolean;
 *   hasMatchingEffectiveCwd?: (payload: Record<string, unknown>, root: string) => boolean;
 *   realpathSync?: (p: string) => string;
 *   platform?: NodeJS.Platform;
 * }} HumanGateDeps
 */
/**
 * @typedef {{
 *   env: NodeJS.ProcessEnv;
 *   readPhaseState: (root: string) => PhaseState;
 *   checkLocalFeatureBranch: (root: string, slug: string) => 'absent' | 'exists' | 'uncertain';
 *   isHeadOnFeatureBranch: (root: string, feature: string | null) => boolean;
 *   areAllPathsUntrackedInGit: (root: string, relPaths: readonly string[], env?: NodeJS.ProcessEnv) => boolean;
 *   hasExactRepoFile: (root: string, token: string | undefined, opts?: { allowLeadingDotSlash?: boolean }) => boolean;
 *   isSameRealPath: (a: string, b: string) => boolean;
 *   hasMatchingEffectiveCwd: (payload: Record<string, unknown>, root: string) => boolean;
 * }} ResolvedHumanGateDeps
 */

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const WORKFLOW_SCRIPT_REL = '.claude/workflow.mjs';
const GBRAIN_SYNC_SCRIPT_REL = '.claude/lib/gbrain-sync.mjs';
const EXPLICIT_CWD_KEYS = ['Cwd', 'cwd', 'WorkingDirectory'];

/** Windows 예약 장치명(확장자 유무·대소문자 무관) — 경로 토큰 검증에서 OS 무관하게 차단한다. */
const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

/** 경로 토큰에서 금지하는 구분자·글롭 문자. */
const FORBIDDEN_PATH_CHARS_RE = /[\\:*?[\]]/;

/** `pr-ready` 단계에서 `git add`를 허용하는 고정 백로그 문서 6종. */
const PR_READY_BACKLOG_PATHS = new Set([
  'docs/development/next-up.md',
  'docs/development/backlog.md',
  'docs/development/backlog-implement.md',
  'docs/development/backlog-docs.md',
  'docs/development/backlog-archive.md',
  'docs/development/backlog-implement-archive.md',
]);

/** `pr-ready` 단계 현재 슬라이스 세션 문서 경로 패턴. */
const SESSION_DOC_PATH_RE = /^docs\/development\/sessions\/([A-Za-z0-9][A-Za-z0-9._-]*)\.md$/;

/** `user-verification` `PR승인` 턴의 신규 Cocos `.meta` 경로 패턴. */
const ASSET_META_PATH_RE =
  /^game\/assets\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.meta$/;

/** `git` 자동 승인 시 값과 무관하게 허용하는 무해 메타·표시 `GIT_*` 키 목록(대문자). */
const SAFE_GIT_ENV_KEYS = new Set([
  'GIT_AUTHOR_NAME',
  'GIT_AUTHOR_EMAIL',
  'GIT_AUTHOR_DATE',
  'GIT_COMMITTER_NAME',
  'GIT_COMMITTER_EMAIL',
  'GIT_COMMITTER_DATE',
  'GIT_TERMINAL_PROMPT',
  'GIT_OPTIONAL_LOCKS',
]);

/**
 * 정규식 메타문자를 이스케이프한다.
 * @param {string} text
 * @returns {string}
 */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 실측 통과 자동 승인 응답 JSON을 단일 위치에서 생성한다.
 * @returns {string}
 */
function buildAutoAllowResponse() {
  return JSON.stringify({ decision: 'auto_approve' });
}

/**
 * Antigravity PreToolUse 페이로드에서 저장소 루트를 구한다.
 * 훅 프로세스의 `cwd`는 `.agents/`이므로 `workspacePaths[0]`과 `cwd`를 우선 사용하고,
 * 둘 다 없을 때만 스크립트 위치(`.agents/hooks/`)에서 두 단계 위로 폴백한다.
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
 * 두 경로가 실경로(`fs.realpathSync.native`) 기준으로 일치하는지 비교한다.
 * Windows에서는 대소문자를 무시해 드라이브 문자·경로 표기 차이를 흡수한다.
 *
 * @param {string} a
 * @param {string} b
 * @param {RealPathDeps} [deps]
 * @returns {boolean}
 */
function isSameRealPath(a, b, deps = {}) {
  const realpathSync = deps.realpathSync ?? fs.realpathSync.native;
  const platform = deps.platform ?? process.platform;
  try {
    const realA = realpathSync(a);
    const realB = realpathSync(b);
    if (platform === 'win32') {
      return realA.toLowerCase() === realB.toLowerCase();
    }
    return realA === realB;
  } catch {
    return false;
  }
}

/**
 * `payload.cwd`와 `toolCall.args`의 모든 명시적 경로 키(`Cwd`·`cwd`·`WorkingDirectory`)가
 * 상태를 읽은 저장소 루트(`root`)와 실경로 기준으로 정확히 일치하는지 검증한다.
 * `payload.cwd`가 비어 있거나 루트와 다르면 즉시 거부하고, `args`에 여러 경로 키가
 * 함께 들어 있는 경우에도 하나라도 비문자열·빈 문자열·루트 불일치면 거부한다.
 *
 * @param {Record<string, unknown>} payload
 * @param {string} root
 * @param {RealPathDeps & { isSameRealPath?: (a: string, b: string) => boolean }} [deps]
 * @returns {boolean}
 */
export function hasMatchingEffectiveCwd(payload, root, deps = {}) {
  const samePath =
    deps.isSameRealPath ??
    ((a, b) => isSameRealPath(a, b, { realpathSync: deps.realpathSync, platform: deps.platform }));
  const baseCwd = typeof payload.cwd === 'string' && payload.cwd !== '' ? payload.cwd : null;
  if (baseCwd === null || !samePath(baseCwd, root)) return false;

  const toolCall = payload.toolCall;
  const args =
    typeof toolCall === 'object' && toolCall !== null
      ? /** @type {Record<string, unknown>} */ (toolCall).args
      : null;
  const argsRec =
    typeof args === 'object' && args !== null
      ? /** @type {Record<string, unknown>} */ (args)
      : null;
  if (argsRec === null) return true;

  const argsKeys = new Set(Object.keys(argsRec));
  for (const key of EXPLICIT_CWD_KEYS) {
    if (!argsKeys.has(key)) continue;
    const explicit = argsRec[key];
    if (typeof explicit !== 'string' || explicit === '') return false;
    const resolvedCwd = path.isAbsolute(explicit) ? explicit : path.resolve(baseCwd, explicit);
    if (!samePath(resolvedCwd, root)) return false;
  }
  return true;
}

/**
 * 경로 토큰의 순수 문법(빈 문자열·옵션 접두사·금지 구분자/글롭·상대 이동·끝 점/공백·Windows 예약 장치명)을 검사한다.
 * 파일시스템 실존 여부와 독립적으로 문자열 정책을 검증할 수 있도록 분리한다.
 *
 * @param {unknown} token
 * @param {{ allowLeadingDotSlash?: boolean }} [opts]
 * @returns {token is string}
 */
export function isValidRepoPathToken(token, opts = {}) {
  if (typeof token !== 'string' || token === '') return false;
  let normalized = token;
  if (opts.allowLeadingDotSlash && normalized.startsWith('./')) {
    normalized = normalized.slice(2);
  }
  if (normalized === '' || normalized.startsWith('-') || FORBIDDEN_PATH_CHARS_RE.test(normalized)) {
    return false;
  }
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (seg === '' || seg === '.' || seg === '..') return false;
    if (/[ .]$/.test(seg)) return false;
    if (WINDOWS_RESERVED_NAME_RE.test(seg)) return false;
  }
  return true;
}

/**
 * 신규 Cocos `.meta` 허용 경로 문자열 정책을 파일시스템 실존 여부와 독립적으로 판별한다.
 *
 * @param {string} relPath
 * @returns {boolean}
 */
export function isAllowedAssetMetaPath(relPath) {
  return ASSET_META_PATH_RE.test(relPath) && isValidRepoPathToken(relPath);
}

/**
 * 경로 토큰이 저장소 루트 안의 실존하는 일반 파일(단일 링크, 심볼릭 링크·하드 링크·대소문자 변조·
 * 예약 장치명·끝 점/공백 거부)을 정확히 가리키는지 검증한다.
 *
 * @param {string} root
 * @param {string | undefined} token
 * @param {{ allowLeadingDotSlash?: boolean }} [opts]
 * @returns {boolean}
 */
function hasExactRepoFile(root, token, opts = {}) {
  if (!isValidRepoPathToken(token, opts)) return false;
  const normalized = opts.allowLeadingDotSlash && token.startsWith('./') ? token.slice(2) : token;

  const abs = path.resolve(root, normalized);
  try {
    const lstat = fs.lstatSync(abs);
    if (lstat.isSymbolicLink() || !lstat.isFile()) return false;
    // 하드 링크(`nlink > 1`)를 통한 저장소 밖/비허용 파일 우회를 차단한다(NTFS·APFS 공통).
    if (lstat.nlink !== 1) return false;
    const realRoot = fs.realpathSync.native(root);
    const realFile = fs.realpathSync.native(abs);
    const rel = path.relative(realRoot, realFile).split(path.sep).join('/');
    return rel === normalized;
  } catch {
    return false;
  }
}

/**
 * `node <script>` 토큰이 원문 상대 경로(`.claude/...` 또는 `./.claude/...`)와
 * 저장소 실경로(`hasExactRepoFile`) 모두에 일치하는지 검증해
 * 저장소 밖을 가리키는 심볼릭 링크·junction·하드 링크 우회를 차단한다.
 *
 * @param {string} root
 * @param {string | undefined} token
 * @param {string} expectedRel
 * @param {ResolvedHumanGateDeps['hasExactRepoFile']} [hasExactRepoFileFn]
 * @returns {boolean}
 */
function hasExactRepoScript(root, token, expectedRel, hasExactRepoFileFn = hasExactRepoFile) {
  if (token !== expectedRel && token !== `./${expectedRel}`) return false;
  return hasExactRepoFileFn(root, token, { allowLeadingDotSlash: true });
}

/**
 * `git` 실행·설정·훅 동작을 변조할 수 있는 환경변수가 설정돼 있는지 검사한다.
 * `^GIT_` 키는 무해 메타·표시 변수 허용 목록과 `GIT_PAGER === 'cat'`만 허용하고 나머지를 전면 거부하며,
 * `SSH_ASKPASS*`·`HUSKY=0`도 대소문자 무관하게 거부해 Windows 혼합 대소문자 우회를 막는다.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {boolean}
 */
export function hasUnsafeGitEnv(env = process.env) {
  for (const [key, value] of Object.entries(env)) {
    if (typeof value !== 'string' || value === '') continue;
    const upper = key.toUpperCase();
    if (upper === 'SSH_ASKPASS' || upper === 'SSH_ASKPASS_REQUIRE') return true;
    if (upper === 'HUSKY' && value === '0') return true;
    if (upper.startsWith('GIT_')) {
      if (upper === 'GIT_PAGER') {
        if (value !== 'cat') return true;
        continue;
      }
      if (!SAFE_GIT_ENV_KEYS.has(upper)) return true;
    }
  }
  return false;
}

/**
 * `pr-ready` 단계에서 `git add`를 허용하는 상태 확정 문서 경로인지 판별한다.
 * 세션 문서는 `YYYY-MM-DD-<feature>(?:-plan|-design)?.md` 형식만 허용해
 * 짧은 슬러그(`hook` 등)가 과거 세션 문서(`2026-12-03-agy-hook-ux-polish-plan.md`)와 오매칭되는 사고를 막는다.
 *
 * @param {string} relPath
 * @param {string | null} feature
 * @returns {boolean}
 */
export function isAllowedPrReadyDocPath(relPath, feature) {
  if (PR_READY_BACKLOG_PATHS.has(relPath)) return true;
  if (feature === null || !SLUG_RE.test(feature)) return false;
  const match = SESSION_DOC_PATH_RE.exec(relPath);
  if (!match) return false;
  const stem = match[1];
  const exactSessionRe = new RegExp(
    `^\\d{4}-\\d{2}-\\d{2}-${escapeRegExp(feature)}(?:-(?:plan|design))?$`,
  );
  return exactSessionRe.test(stem);
}

/**
 * `user-verification` `PR승인` 턴의 `.meta` 추가 경로가 모두 Git 미추적(신규) 파일인지 확인한다.
 * 기존 추적 중인 `.meta`의 UUID 변경이 자동 승인되는 사고를 막기 위해 해당 분기에서만 1회 실행하며,
 * 실행 실패·타임아웃 시 fail-closed(`false`)로 기본 확인창에 위임한다.
 *
 * @param {string} root
 * @param {readonly string[]} relPaths
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {boolean}
 */
function areAllPathsUntrackedInGit(root, relPaths, env = process.env) {
  if (relPaths.length === 0) return false;
  try {
    const tracked = execFileSync('git', ['ls-files', '--', ...relPaths], {
      cwd: root,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    });
    return tracked.trim() === '';
  } catch {
    return false;
  }
}

/**
 * `PR승인` 직후(`user-verification` 승인 턴 신규 `.meta` 또는 `pr-ready` 상태 확정 문서)의
 * 한정된 `git add` · `git commit -m` · `git push origin feat/<feature>` 명령인지 판별한다.
 *
 * @param {readonly string[]} tokens
 * @param {string} root
 * @param {PhaseState} state
 * @param {Record<string, unknown>} payload
 * @param {ResolvedHumanGateDeps} deps
 * @returns {boolean}
 */
function matchPostApprovalGitCommand(tokens, root, state, payload, deps) {
  if (tokens[0] !== 'git') return false;
  if (state.kind !== 'known') return false;
  if (!deps.isHeadOnFeatureBranch(root, state.feature)) return false;
  if (hasUnsafeGitEnv(deps.env)) return false;

  const isPrReady = state.phase === 'pr-ready';
  const isApprovePrTurn =
    state.phase === 'user-verification' &&
    resolveExplicitApproval(payload.lastUserInput) === 'approve-pr';
  if (!isPrReady && !isApprovePrTurn) return false;

  const sub = tokens[1];
  if (sub === 'add') {
    if (tokens.length < 3 || tokens.length > 64) return false;
    const relPaths = tokens.slice(2);
    for (const p of relPaths) {
      const allowedPath = isPrReady
        ? isAllowedPrReadyDocPath(p, state.feature)
        : isAllowedAssetMetaPath(p);
      if (!allowedPath || !deps.hasExactRepoFile(root, p)) return false;
    }
    if (!isPrReady && !deps.areAllPathsUntrackedInGit(root, relPaths, deps.env)) return false;
    return true;
  }

  if (sub === 'commit') {
    if (tokens.length !== 4 || tokens[2] !== '-m') return false;
    const msg = tokens[3];
    if (msg.trim() === '' || msg === '--' || msg.length > 200) return false;
    return true;
  }

  if (sub === 'push') {
    // 무인자 `git push`는 `push.default=matching` 설정 시 타 브랜치까지 전송할 수 있어
    // 원격(`origin`)과 현재 기능 브랜치(`feat/<feature>`)가 명시된 4토큰만 허용한다.
    return tokens.length === 4 && tokens[2] === 'origin' && tokens[3] === `feat/${state.feature}`;
  }

  return false;
}

/**
 * 로컬 git 저장소에 `refs/heads/feat/<slug>` 브랜치가 이미 존재하는지 확인한다.
 * 일반 저장소의 `.git/refs/heads/feat/<slug>`와 `.git/packed-refs`를 검사하며,
 * linked worktree(`.git` 파일)나 `.git`·`packed-refs` 읽기 오류(`ENOENT` 제외)처럼
 * 부재를 단정할 수 없는 경우는 `'uncertain'`을 반환해 fail-closed(`force_ask`)로 처리한다.
 *
 * @param {string} root
 * @param {string} slug
 * @returns {'absent' | 'exists' | 'uncertain'}
 */
function checkLocalFeatureBranch(root, slug) {
  if (!SLUG_RE.test(slug)) return 'uncertain';
  const gitDir = path.join(root, '.git');
  try {
    if (!fs.statSync(gitDir).isDirectory()) return 'uncertain';
  } catch (err) {
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    return code === 'ENOENT' ? 'absent' : 'uncertain';
  }

  const looseRef = path.join(gitDir, 'refs', 'heads', 'feat', slug);
  try {
    fs.statSync(looseRef);
    return 'exists';
  } catch (err) {
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    if (code !== 'ENOENT') return 'uncertain';
  }

  const packedPath = path.join(gitDir, 'packed-refs');
  try {
    const content = fs.readFileSync(packedPath, 'utf8');
    const targetRef = `refs/heads/feat/${slug}`;
    for (const line of content.split(/\r?\n/)) {
      if (line === '' || line.startsWith('#') || line.startsWith('^')) continue;
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 2 && parts[1] === targetRef) return 'exists';
    }
  } catch (err) {
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    if (code !== 'ENOENT') return 'uncertain';
  }
  return 'absent';
}

/**
 * 일반 git 저장소(`.git` 디렉터리 + `.git/HEAD` 일반 파일)의 현재 브랜치가
 * `feat/<feature>`와 정확히 일치하는지 확인한다.
 *
 * @param {string} root
 * @param {string | null} feature
 * @returns {boolean}
 */
function isHeadOnFeatureBranch(root, feature) {
  if (feature === null || !SLUG_RE.test(feature)) return false;
  const gitDir = path.join(root, '.git');
  const headPath = path.join(gitDir, 'HEAD');
  try {
    if (!fs.statSync(gitDir).isDirectory()) return false;
    if (!fs.statSync(headPath).isFile()) return false;
    const head = fs.readFileSync(headPath, 'utf8').trim();
    return head === `ref: refs/heads/feat/${feature}`;
  } catch {
    return false;
  }
}

/**
 * `parseSingleDirectCommand` 결과 토큰에서 단독 `wf <gateCmd> [slug]` 형태를 판별한다.
 *
 * @param {readonly string[]} tokens
 * @param {string} root
 * @param {ResolvedHumanGateDeps['hasExactRepoFile']} [hasExactRepoFileFn]
 * @returns {{ gateCmd: GateCommand; slug: string | null } | null}
 */
function matchDirectWorkflowGate(tokens, root, hasExactRepoFileFn = hasExactRepoFile) {
  let offset = 0;
  if (tokens[0] === 'pnpm' && tokens[1] === 'wf') {
    offset = 2;
  } else if (
    tokens[0] === 'node' &&
    hasExactRepoScript(root, tokens[1], WORKFLOW_SCRIPT_REL, hasExactRepoFileFn)
  ) {
    offset = 2;
  } else {
    return null;
  }

  const sub = tokens[offset];
  if (sub === 'start') {
    if (tokens.length !== offset + 2) return null;
    const slug = tokens[offset + 1];
    if (!SLUG_RE.test(slug)) return null;
    return { gateCmd: 'start', slug };
  }
  if (sub === 'approve-plan' || sub === 'approve-pr' || sub === 'rework') {
    if (tokens.length !== offset + 1) return null;
    return { gateCmd: sub, slug: null };
  }
  return null;
}

/**
 * 엄격 파싱된 단독 직접 실행 명령이 한정 자동 승인 화이트리스트 4종에 해당하는지 판별한다.
 *
 * @param {readonly string[]} tokens
 * @param {string} root
 * @param {PhaseState} state
 * @param {Record<string, unknown>} payload
 * @param {ResolvedHumanGateDeps} deps
 * @returns {boolean}
 */
function matchAutoAllowCommand(tokens, root, state, payload, deps) {
  // 1. 사람 게이트 4종 (`wf`)
  const wfMatch = matchDirectWorkflowGate(tokens, root, deps.hasExactRepoFile);
  if (wfMatch !== null) {
    const { gateCmd, slug } = wfMatch;
    if (resolveExplicitApproval(payload.lastUserInput) !== gateCmd) return false;
    // `.claude/workflow.mjs`는 `CLAUDE_PROJECT_DIR`를 `cwd`보다 우선하므로 다른 체크아웃이면 자동 승인하지 않는다.
    const projectDir = deps.env.CLAUDE_PROJECT_DIR;
    if (typeof projectDir === 'string' && projectDir !== '') {
      const resolvedProjectDir = path.isAbsolute(projectDir)
        ? projectDir
        : path.resolve(root, projectDir);
      if (!deps.isSameRealPath(resolvedProjectDir, root)) {
        return false;
      }
    }
    if (state.kind !== 'missing' && state.kind !== 'known') return false;
    const startKey = state.kind === 'known' ? state.phase : null;
    if (!GATE_START_PHASES[gateCmd].includes(startKey)) return false;
    if (
      gateCmd === 'start' &&
      (slug === null || deps.checkLocalFeatureBranch(root, slug) !== 'absent')
    ) {
      return false;
    }

    const targetPhase = TRANSITION_TARGET_PHASE[gateCmd];
    const verdict = evaluateThinkingGuard(targetPhase, payload.modelName);
    return verdict.status === 'match' || verdict.status === 'above';
  }

  // 2a. PR Draft 해제 (`gh pr ready` — 번호·플래그 0개, 단일 origin 기본 추적 전제)
  if (tokens.length === 3 && tokens[0] === 'gh' && tokens[1] === 'pr' && tokens[2] === 'ready') {
    if (state.kind !== 'known' || state.phase !== 'pr-ready') return false;
    if (deps.env.GH_REPO) return false;
    return deps.isHeadOnFeatureBranch(root, state.feature);
  }

  // 3. gbrain 색인 갱신 (`node .claude/lib/gbrain-sync.mjs [--dry-run] [--source monster]`)
  if (
    tokens[0] === 'node' &&
    hasExactRepoScript(root, tokens[1], GBRAIN_SYNC_SCRIPT_REL, deps.hasExactRepoFile)
  ) {
    if (state.kind !== 'known' || (state.phase !== 'pr-ready' && state.phase !== 'done')) {
      return false;
    }
    let seenDryRun = false;
    let seenSource = false;
    for (let i = 2; i < tokens.length; i++) {
      const arg = tokens[i];
      if (arg === '--dry-run') {
        if (seenDryRun) return false;
        seenDryRun = true;
        continue;
      }
      if (arg === '--source') {
        if (seenSource || i + 1 >= tokens.length) return false;
        if (tokens[i + 1] !== 'monster') return false;
        seenSource = true;
        i++;
        continue;
      }
      return false;
    }
    return true;
  }

  // 4. `PR승인` 이후 한정 `git add`/`commit -m`/`push`
  if (matchPostApprovalGitCommand(tokens, root, state, payload, deps)) {
    return true;
  }

  return false;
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
 * 사람 확인창을 강제하는 결정을 stdout에 동기 출력하고 종료한다.
 * @param {string} reason
 * @returns {never}
 */
function forceAsk(reason) {
  fs.writeSync(1, JSON.stringify({ decision: 'force_ask', reason }));
  process.exit(0);
}

/**
 * `toolCall.args.CommandLine` 문자열을 추출한다.
 * @param {Record<string, unknown>} payload
 * @returns {string}
 */
function extractCommandLine(payload) {
  const toolCall = payload.toolCall;
  if (typeof toolCall !== 'object' || toolCall === null) return '';
  const args = /** @type {Record<string, unknown>} */ (toolCall).args;
  if (typeof args !== 'object' || args === null) return '';
  const cmd = /** @type {Record<string, unknown>} */ (args).CommandLine;
  return typeof cmd === 'string' ? cmd : '';
}

/**
 * 이 스크립트가 직접 실행되었는지 판별한다(`.claude/hooks/gate-scripts.mjs`와 동일 기준).
 * 심볼릭 링크·junction 경로에서 `false`가 되어 훅이 무음 통과(fail-open)하지 않도록 실경로로 정규화하고,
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

/**
 * 신뢰된 의존성 객체를 진입부에서 1회 확정해 모든 중첩 검사 호출이 같은 경계를 보도록 한다.
 * @param {HumanGateDeps} deps
 * @returns {ResolvedHumanGateDeps}
 */
function resolveDeps(deps) {
  const realPathDeps = { realpathSync: deps.realpathSync, platform: deps.platform };
  const samePath = deps.isSameRealPath ?? ((a, b) => isSameRealPath(a, b, realPathDeps));
  return {
    env: deps.env ?? process.env,
    readPhaseState: deps.readPhaseState ?? readPhaseState,
    checkLocalFeatureBranch: deps.checkLocalFeatureBranch ?? checkLocalFeatureBranch,
    isHeadOnFeatureBranch: deps.isHeadOnFeatureBranch ?? isHeadOnFeatureBranch,
    areAllPathsUntrackedInGit: deps.areAllPathsUntrackedInGit ?? areAllPathsUntrackedInGit,
    hasExactRepoFile: deps.hasExactRepoFile ?? hasExactRepoFile,
    isSameRealPath: samePath,
    hasMatchingEffectiveCwd:
      deps.hasMatchingEffectiveCwd ??
      ((p, r) => hasMatchingEffectiveCwd(p, r, { isSameRealPath: samePath })),
  };
}

/**
 * 사람 게이트 0~6단계 우선순위를 평가해 결정을 반환한다.
 * `null`은 빈 stdout(기본 정책 위임)을 의미한다.
 *
 * @param {unknown} payload
 * @param {HumanGateDeps} [deps]
 * @returns {HumanGateDecision | null}
 */
export function evaluateHumanGate(payload, deps = {}) {
  try {
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      return {
        decision: 'force_ask',
        reason: '훅 입력 형식을 확인할 수 없어 사람 확인을 요청합니다.',
      };
    }
    const payloadRec = /** @type {Record<string, unknown>} */ (payload);
    const commandLine = extractCommandLine(payloadRec);
    if (commandLine === '') return null;

    const questionBypass = isQuestionBypassInput(payloadRec.lastUserInput);
    if (questionBypass) {
      const questionDenyReason = getQuestionBypassCommandDenial(commandLine);
      if (questionDenyReason !== null) {
        return { decision: 'deny', reason: questionDenyReason };
      }
    }

    const resolvedDeps = resolveDeps(deps);
    const root = resolveRoot(payloadRec);
    const state = resolvedDeps.readPhaseState(root);

    // 1. 미승인 워크플로우 사람 게이트 4종 → `deny`
    const gateCommands = extractWorkflowGateCommands(commandLine);
    for (const gateCmd of gateCommands) {
      if (resolveExplicitApproval(payloadRec.lastUserInput) !== gateCmd) {
        return { decision: 'deny', reason: GATE_RULES[gateCmd].denyReason };
      }
    }

    // 2. `pr-ready` 외 단계의 PR 공개·머지 → `deny`
    const prCommands = extractPrPublishCommands(commandLine);
    if (prCommands.length > 0 && (state.kind !== 'known' || state.phase !== 'pr-ready')) {
      const phaseLabel =
        state.kind === 'known'
          ? state.phase
          : state.kind === 'unknown'
            ? '(알 수 없는 phase)'
            : '없음';
      return {
        decision: 'deny',
        reason: `현재 phase="${phaseLabel}" — \`gh ${prCommands[0]}\`는 사용자 'PR승인' 후 phase="pr-ready"에서만 실행할 수 있습니다.`,
      };
    }

    // 3. 모든 `wf` 전이 명령의 목표 생각 레벨 미달·미확인 → `deny` (`force_ask`·`auto_approve`보다 우선)
    const transitionBlocked = evaluateTransitionGuard(commandLine, payloadRec.modelName);
    if (transitionBlocked !== null) {
      return { decision: 'deny', reason: formatTransitionDenyReason(transitionBlocked) };
    }

    // 4. `pr-ready` 단계의 `gh pr merge` → 항상 `force_ask` (최종 실행 엔터 확정)
    if (prCommands.includes('pr merge')) {
      return {
        decision: 'force_ask',
        reason: '최종 스쿼시 머지 커밋 메시지(제목·본문)와 PR 대상을 확인한 뒤 실행을 승인하세요.',
      };
    }

    // 5. `wf start` 비허용 출발 상태(`error`/`unknown`/진행 중 `known`), 비단독 호출, 기존 `feat/<slug>` 또는 확인 불가(worktree 포함) → `force_ask`
    const strictTokens = parseSingleDirectCommand(commandLine);
    if (gateCommands.includes('start')) {
      const canAutoStartState =
        state.kind === 'missing' || (state.kind === 'known' && state.phase === 'done');
      if (!canAutoStartState) {
        return {
          decision: 'force_ask',
          reason:
            '현재 워크플로 상태가 완료(`done`) 또는 미생성 상태가 아니므로 `wf start` 덮어쓰기 실행 확인을 요청합니다.',
        };
      }
      const directStart =
        strictTokens !== null
          ? matchDirectWorkflowGate(strictTokens, root, resolvedDeps.hasExactRepoFile)
          : null;
      if (directStart?.gateCmd !== 'start' || directStart.slug === null) {
        return {
          decision: 'force_ask',
          reason:
            '체이닝·래퍼·비표준 옵션이 포함된 `wf start` 명령은 기존 브랜치·상태 보호를 위해 실행 확인을 요청합니다.',
        };
      }
      const branchState = resolvedDeps.checkLocalFeatureBranch(root, directStart.slug);
      if (branchState === 'exists') {
        return {
          decision: 'force_ask',
          reason: `대상 브랜치 \`feat/${directStart.slug}\`가 로컬에 이미 존재하므로 상태 초기화 전 확인을 요청합니다.`,
        };
      }
      if (branchState === 'uncertain') {
        return {
          decision: 'force_ask',
          reason:
            '로컬 git 저장소(worktree 포함)의 기존 브랜치 여부를 확인할 수 없어 `wf start` 실행 확인을 요청합니다.',
        };
      }
    }

    // 6. 엄격 파서 + 작업트리 실경로 + 화이트리스트 4종 통과 → 실측 통과 응답 (`;;` 질문 턴은 자동 승인 금지)
    if (
      !questionBypass &&
      strictTokens !== null &&
      resolvedDeps.hasMatchingEffectiveCwd(payloadRec, root) &&
      matchAutoAllowCommand(strictTokens, root, state, payloadRec, resolvedDeps)
    ) {
      return { decision: 'auto_approve' };
    }

    // 그 외 일반 명령 및 폴백 대상은 빈 stdout + 종료 코드 0으로 기본 정책에 위임한다.
    return null;
  } catch {
    return {
      decision: 'force_ask',
      reason: '훅 처리 중 예기치 않은 오류가 발생해 사람 확인을 요청합니다.',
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
      forceAsk('훅 입력 파싱에 실패해 사람 확인을 요청합니다.');
    }

    // 프로덕션 CLI 진입은 stdin 페이로드에서 deps/env를 읽지 않고 기본 신뢰 경계만 사용한다.
    const decision = evaluateHumanGate(payload);
    if (decision !== null) {
      fs.writeSync(
        1,
        decision.decision === 'auto_approve' ? buildAutoAllowResponse() : JSON.stringify(decision),
      );
    }
    process.exit(0);
  } catch {
    forceAsk('훅 처리 중 예기치 않은 오류가 발생해 사람 확인을 요청합니다.');
  }
}

if (isDirectExecution()) {
  await main();
}
