#!/usr/bin/env node
// @ts-check
// Antigravity SessionStart 점검 훅.
// 세션 시작 시 필수 gstack 스킬(`gstack-cso`, `gstack-browse`) 존재 여부, 현재 워크플로우
// `phase`, `~/.gbrain/brain.pglite/.gbrain-lock`의 다른 프로세스 점유 여부를 확인한다.
// 이상이 있으면 `injectSteps[].systemMessage.metadata.user_markdown`으로 빨간 경고 배너를 띄우고,
// 이상이 없으면 빈 출력 + 종료 코드 0으로 조용히 종료한다.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REQUIRED_GSTACK_SKILLS = ['gstack-cso', 'gstack-browse'];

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
 * 현재 `.claude/workflow-state.json`의 `phase`를 읽는다. 없거나 손상되면 `null`을 반환한다.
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
 * `.gbrain-lock` 파일 내용에서 PID 정수를 추출한다 (단순 숫자 문자열과 JSON `{ pid }` 모두 지원).
 * @param {string} raw
 * @returns {number | null}
 */
function parseLockPid(raw) {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (/^\d+$/.test(trimmed)) {
    const n = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed?.pid === 'number' && Number.isSafeInteger(parsed.pid) && parsed.pid > 0) {
      return parsed.pid;
    }
  } catch {
    // JSON 형식이 아니면 PID를 해석할 수 없다.
  }
  return null;
}

/**
 * `~/.gbrain/brain.pglite/.gbrain-lock`이 다른 살아 있는 프로세스에 점유 중인지 확인한다.
 * @param {string} homeDir
 * @returns {number | null} 점유 중인 타 프로세스 PID, 충돌이 없으면 `null`
 */
function findGbrainLockHolder(homeDir) {
  const lockPath = path.join(homeDir, '.gbrain', 'brain.pglite', '.gbrain-lock');
  if (!fs.existsSync(lockPath)) return null;
  try {
    const raw = fs.readFileSync(lockPath, 'utf8');
    const pid = parseLockPid(raw);
    if (pid === null || pid === process.pid) return null;
    return isProcessAlive(pid) ? pid : null;
  } catch {
    return null;
  }
}

/**
 * Antigravity 필수 `gstack` 스킬(`SKILL.md`) 중 누락된 목록을 반환한다.
 * @param {string} homeDir
 * @returns {string[]}
 */
function findMissingGstackSkills(homeDir) {
  const skillsRoot = path.join(homeDir, '.gemini', 'antigravity-cli', 'skills');
  return REQUIRED_GSTACK_SKILLS.filter(
    (skill) => !fs.existsSync(path.join(skillsRoot, skill, 'SKILL.md')),
  );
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
  const phase = readPhase(root);

  /** @type {string[]} */
  const warnings = [];

  const lockHolderPid = findGbrainLockHolder(homeDir);
  if (lockHolderPid !== null) {
    warnings.push(
      `gbrain 로컬 DB 잠금 충돌 감지: \`~/.gbrain/brain.pglite/.gbrain-lock\`이 다른 프로세스(PID ${lockHolderPid})에 점유 중입니다. 현재 세션에서 gbrain MCP가 누락될 수 있습니다.`,
    );
  }

  const missingSkills = findMissingGstackSkills(homeDir);
  if (missingSkills.length > 0) {
    warnings.push(
      `필수 gstack 스킬 누락: ${missingSkills.map((s) => `\`${s}\``).join(', ')} (\`~/.gemini/antigravity-cli/skills/\` 확인 필요).`,
    );
  }

  if (warnings.length === 0) {
    process.exit(0);
  }

  const phaseNote = phase !== null ? `현재 워크플로 상태: \`phase=${phase}\`` : null;
  const userMarkdown = [
    '> [!CAUTION]',
    '> # 🚨 Antigravity 세션 환경 점검 경고',
    '>',
    ...warnings.map((w) => `> - ${w}`),
    ...(phaseNote !== null ? ['>', `> - ${phaseNote}`] : []),
  ].join('\n');

  const systemSummary = [
    '[session-check-agy] 세션 시작 환경 점검 경고:',
    ...warnings.map((w) => `- ${w}`),
    ...(phaseNote !== null ? [`- ${phaseNote}`] : []),
  ].join('\n');

  process.stdout.write(
    JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: systemSummary,
            metadata: {
              user_markdown: userMarkdown,
            },
          },
        },
      ],
    }),
  );
  process.exit(0);
}

await main();
