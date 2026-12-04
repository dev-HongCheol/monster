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
 * @typedef {{
 *   pid: number;
 *   acquiredAt: number | null;
 *   command: string | null;
 *   subcommand: string | null;
 * }} GbrainLockInfo
 */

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
 * @returns {boolean}
 */
function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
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
function parseLockInfo(raw) {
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
 * @returns {string | null}
 */
function readLockContent(homeDir) {
  const lockPath = path.join(homeDir, '.gbrain', 'brain.pglite', '.gbrain-lock');
  if (!fs.existsSync(lockPath)) return null;
  try {
    const stat = fs.statSync(lockPath);
    const filePath = stat.isDirectory() ? path.join(lockPath, 'lock') : lockPath;
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

/**
 * `~/.gbrain/brain.pglite/.gbrain-lock`이 다른 살아 있는 세션에 점유 중인지 확인한다.
 *
 * @param {string} homeDir
 * @param {number} [nowMs]
 * @returns {GbrainLockInfo | null} 타 세션 점유 정보, 충돌이 없으면 `null`
 */
function findGbrainLockHolder(homeDir, nowMs = Date.now()) {
  const raw = readLockContent(homeDir);
  if (raw === null) return null;
  const info = parseLockInfo(raw);
  if (info === null) return null;
  if (!isProcessAlive(info.pid)) return null;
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
function detectProductDir(payload) {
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
 * @returns {{ missing: string[], checkedRootLabel: string }}
 */
function findMissingGstackSkills(homeDir, payload) {
  const detected = detectProductDir(payload);
  const candidates = detected !== null ? [detected] : ANTIGRAVITY_PRODUCT_DIRS;

  const existing = candidates
    .map((dir) => ({ dir, skillsRoot: path.join(homeDir, '.gemini', dir, 'skills') }))
    .filter(({ skillsRoot }) => fs.existsSync(skillsRoot));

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
    (skill) =>
      !targets.some(({ skillsRoot }) => fs.existsSync(path.join(skillsRoot, skill, 'SKILL.md'))),
  );
  const checkedRootLabel = targets.map(({ dir }) => `~/.gemini/${dir}/skills/`).join(', ');
  return { missing, checkedRootLabel };
}

async function main() {
  const raw = await readStdin();
  /** @type {Record<string, unknown>} */
  let payload = {};
  if (raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        payload = /** @type {Record<string, unknown>} */ (parsed);
      }
    } catch {
      // SessionStart 입력이 깨졌더라도 점검 자체는 홈 디렉터리 기준으로 계속 진행한다.
    }
  }

  const root = resolveRoot(payload);
  const homeDir = os.homedir();
  const phaseState = readPhaseState(root);

  /** @type {string[]} */
  const warnings = [];

  const lockHolder = findGbrainLockHolder(homeDir);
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

  const { missing: missingSkills, checkedRootLabel } = findMissingGstackSkills(homeDir, payload);
  if (missingSkills.length > 0) {
    warnings.push(
      `필수 gstack 스킬 누락: ${missingSkills.map((s) => `\`${s}\``).join(', ')} (${checkedRootLabel} 확인 필요).`,
    );
  }

  if (warnings.length === 0) {
    process.exit(0);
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

await main();
