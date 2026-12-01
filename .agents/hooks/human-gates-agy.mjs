#!/usr/bin/env node
// @ts-check
// Antigravity PreToolUse 사람 게이트 훅 (`matcher: "run_command"`).
// `wf` 또는 `.claude/workflow.mjs`의 사람 승인 전용 4개 명령(`start`, `approve-plan`,
// `approve-pr`, `rework`)에 대해 `force_ask`를 반환해 캐시된 자동 승인을 무시하고
// 매번 사람 확인창을 강제한다. 일반 명령은 빈 stdout + 종료 코드 0으로 통과한다.

import fs from 'node:fs';

/**
 * 사람 승인이 필요한 워크플로우 명령 4종을 검출하는 패턴.
 * - Windows 대소문자 변형(`Workflow.mjs`), 따옴표로 감싼 토큰·공백 포함 경로, 백틱 서브셸,
 *   공백 없는 리다이렉션(`approve-pr>out.txt`)을 모두 포괄한다.
 * - `start-verification`처럼 하이픈으로 이어지는 일반 명령을 오탐하지 않도록 서브커맨드 뒤는
 *   문자열 끝·공백·셸 구분자·리다이렉션으로 한정한다.
 */
const HUMAN_GATE_PATTERN =
  /(?:^|[;&|(\s`])(?:["']?wf["']?|"(?:[^"\r\n]*[\\/])?workflow\.mjs"|'(?:[^'\r\n]*[\\/])?workflow\.mjs'|(?:[^\s"'`]*[\\/])?workflow\.mjs)\s+(?:--\s+)?["']?(start|approve-plan|approve-pr|rework)["']?(?=$|[\s;&|)<>`])/i;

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

async function main() {
  const raw = await readStdin();

  /** @type {Record<string, unknown>} */
  let payload;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      forceAsk('훅 입력 형식을 확인할 수 없어 사람 확인을 요청합니다.');
    }
    payload = /** @type {Record<string, unknown>} */ (parsed);
  } catch {
    forceAsk('훅 입력 파싱에 실패해 사람 확인을 요청합니다.');
  }

  const commandLine = extractCommandLine(payload);
  if (commandLine !== '' && HUMAN_GATE_PATTERN.test(commandLine)) {
    forceAsk('사람 승인이 필요한 워크플로우 명령입니다.');
  }

  // 일반 명령은 반드시 빈 stdout + 종료 코드 0으로 종료해 기본 권한 흐름을 건드리지 않는다.
  process.exit(0);
}

await main();
