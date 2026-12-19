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
function extractTargetPaths(payload) {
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
 * 파일이 없거나 파싱에 실패하면 fail-closed로 즉시 차단한다.
 *
 * @param {string} root
 * @returns {string | undefined}
 */
function loadPhase(root) {
  const statePath = path.join(root, '.claude', 'workflow-state.json');
  try {
    assertSafeWindowsPathChain(statePath);
  } catch {
    deny('⛔ [GATE] workflow-state.json 경로를 안전하게 확인할 수 없어 차단합니다.');
  }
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

  const targetPaths = extractTargetPaths(payload);
  if (targetPaths.length === 0) {
    deny('⛔ [GATE] 편집 대상 파일 경로를 확인할 수 없어 차단합니다.');
  }

  const root = resolveRoot(payload);
  const getPhase = () => loadPhase(root);
  for (const targetPath of targetPaths) {
    const reason = editDenialReasonForFile(root, targetPath, getPhase);
    if (reason !== null) deny(reason);
  }
  if (isQuestionBypassInput(payload.lastUserInput)) {
    deny(
      '⛔ [GATE] `;;` 질문 턴에서는 파일을 생성하거나 수정할 수 없습니다. 파일을 수정하려면 `;;` 없이 현재 단계 권장 생각 레벨에서 요청하세요.',
    );
  }
  allow();
}

await main();
