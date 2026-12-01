#!/usr/bin/env node
// @ts-check
// Antigravity PreToolUse 편집 잠금 훅.
// `.claude/hooks/gate-scripts.mjs`의 `editDenialReason`을 직접 공유해 Claude Code와
// 동일한 단계별 편집 잠금 규칙을 적용한다.
//
// 허용 시에는 반드시 빈 stdout + 종료 코드 0으로 종료한다. 빈 JSON(`{}`)은 전면 차단으로
// 동작하고 `{"decision":"allow"}`는 샌드박스 밖 권한 프롬프트까지 우회하는 위험이 있다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { editDenialReason } from '../../.claude/hooks/gate-scripts.mjs';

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
 * 도구 인자에서 비어 있지 않은 첫 번째 대상 파일 경로를 추출한다 (CLI·IDE·App 도구명 호환).
 * 빈 문자열(`Path: ""`)이 앞선 키에 들어와도 다음 키(`TargetFile`, `file_path`)로 폴백해
 * fail-open을 방지한다.
 *
 * @param {Record<string, unknown>} payload
 * @returns {string | null}
 */
function extractTargetPath(payload) {
  const toolCall = payload.toolCall;
  if (typeof toolCall !== 'object' || toolCall === null) return null;
  const args = /** @type {Record<string, unknown>} */ (toolCall).args;
  if (typeof args !== 'object' || args === null) return null;
  const record = /** @type {Record<string, unknown>} */ (args);
  for (const candidate of [record.Path, record.TargetFile, record.file_path]) {
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return candidate;
    }
  }
  return null;
}

/**
 * 존재하는 가장 가까운 상위 디렉터리까지 실경로(`fs.realpathSync.native`)로 정규화한다.
 * macOS `/var` ↔ `/private/var`나 Windows junction으로 워크스페이스와 대상 파일의 경로 표현이
 * 달라져 `path.relative`가 `../`를 내는 잠금 우회를 막기 위해서다.
 *
 * @param {string} absPath
 * @returns {string}
 */
function canonicalizePath(absPath) {
  const resolved = path.resolve(absPath);
  /** @type {string[]} */
  const tail = [];
  let current = resolved;
  while (true) {
    try {
      const real = fs.realpathSync.native(current);
      return tail.length === 0 ? real : path.join(real, ...tail);
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return resolved;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

/**
 * 절대·상대 경로를 저장소 루트 기준 슬래시 구분 상대 경로로 정규화한다.
 *
 * @param {string} root
 * @param {string} targetPath
 * @returns {string}
 */
function normalizeRel(root, targetPath) {
  const realRoot = canonicalizePath(root);
  const realTarget = canonicalizePath(path.resolve(root, targetPath));
  const rel = path.relative(realRoot, realTarget);
  return rel.split(path.sep).join('/');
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
 * 파일이 없거나 파싱에 실패하면 fail-closed로 즉시 차단한다.
 *
 * @param {string} root
 * @returns {string | undefined}
 */
function loadPhase(root) {
  const statePath = path.join(root, '.claude', 'workflow-state.json');
  if (!fs.existsSync(statePath)) {
    deny('⛔ [GATE] workflow-state.json 없음. `workflow.mjs start <feature>`부터 시작하세요.');
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    return typeof parsed?.phase === 'string' ? parsed.phase : undefined;
  } catch {
    deny('⛔ [GATE] workflow-state.json 파싱 실패로 차단합니다.');
  }
}

async function main() {
  const raw = await readStdin();

  /** @type {Record<string, unknown>} */
  let payload;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      deny('⛔ [GATE] hook 입력 형식이 올바르지 않아 차단합니다.');
    }
    payload = /** @type {Record<string, unknown>} */ (parsed);
  } catch {
    // 입력을 읽지 못하면 게이트 판단이 불가능하므로 fail-closed로 차단한다.
    deny('⛔ [GATE] hook 입력 파싱 실패. 게이트 판단 불가로 차단합니다.');
  }

  const targetPath = extractTargetPath(payload);
  if (targetPath === null) allow();

  const root = resolveRoot(payload);
  const reason = editDenialReason(normalizeRel(root, targetPath), () => loadPhase(root));
  if (reason !== null) deny(reason);
  allow();
}

await main();
