#!/usr/bin/env node
// @ts-check
// Antigravity PreToolUse 사람 게이트 & 조기 머지 차단 훅 (`matcher: "run_command"`).
//
// 1. 워크플로우 사람 게이트 4종(`start`, `approve-plan`, `approve-pr`, `rework`):
//    `lastUserInput`에 해당 채팅 승인 키워드(`기획시작`, `계획 승인`, `PR 승인`, `리워크`)가
//    명시적으로 있으면 빈 stdout + 종료 코드 0으로 확인창 없이 통과시키고, 없으면 `deny`로
//    차단해 먼저 사용자 승인을 받게 한다.
// 2. 조기 Draft 해제·머지(`gh pr ready`, `gh pr merge`):
//    저장소의 `.claude/workflow-state.json`에서 `phase === "pr-ready"`일 때만 통과시키고,
//    그 외 단계에서는 `deny`로 차단해 `Always allow` 설정 시에도 실수 머지를 막는다.
// 3. 일반 명령 및 커밋 메시지 내 문자열 언급은 빈 stdout + 종료 코드 0으로 통과한다.
//
// 파싱 파이프라인 흐름:
//   splitShellCommand(구분자·서브셸 분리) → tokenizeSegment(따옴표·리다이렉션 처리)
//   → stripLeadingModifiers(&·환경변수·env/command/exec 제거) → collectExecutableCommands(래퍼·pnpm exec 재귀 수집)
//   → extractWorkflowSubcommands → extractWorkflowGateCommands / extractPrPublishCommand

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @typedef {'start' | 'approve-plan' | 'approve-pr' | 'rework'} GateCommand */
/** @typedef {'pr ready' | 'pr merge'} PrPublishCommand */

/** @type {ReadonlySet<string>} */
const GATE_COMMANDS = new Set(['start', 'approve-plan', 'approve-pr', 'rework']);

/** @type {ReadonlySet<string>} */
const PACKAGE_MANAGERS = new Set(['pnpm', 'npm', 'yarn', 'bun']);

/** POSIX 셸 래퍼(단일 인자 문자열이 명령 본문, 뒤 토큰은 `$0`/`$1` 위치 인자). */
const POSIX_SHELL_WRAPPERS = new Set(['bash', 'sh', 'zsh', 'dash']);

/** Windows 셸 래퍼(`/c`·`-Command` 뒤 나머지 전체 토큰이 명령 본문으로 결합됨). */
const WINDOWS_SHELL_WRAPPERS = new Set(['pwsh', 'powershell', 'cmd']);

/** @type {ReadonlySet<string>} */
const SHELL_WRAPPERS = new Set([...POSIX_SHELL_WRAPPERS, ...WINDOWS_SHELL_WRAPPERS]);

/** 실행 대상 명령 앞에 끼워 넣을 수 있는 POSIX 명령 실행 프리픽스. */
const COMMAND_PREFIXES = new Set(['env', 'command', 'exec', 'nohup', 'time']);

/** 중첩 셸 래퍼 재귀 한도 — 악의적이거나 비정상적으로 중첩된 래퍼의 무한 재귀를 막는다. */
const MAX_WRAPPER_DEPTH = 4;

/** @type {Readonly<Record<GateCommand, { keyword: string; denyReason: string; patterns: readonly RegExp[] }>>} */
const GATE_RULES = {
  start: {
    keyword: '기획시작',
    denyReason:
      "사용자 채팅 승인('기획시작') 없이 wf start를 실행할 수 없습니다. 먼저 진행 가능 여부·선행 작업·크기별 분할 여부를 분석·추천하고 최종 대상 1개를 확정한 뒤 사용자에게 '기획시작' 입력을 안내하세요.",
    patterns: [/기획\s*시작/],
  },
  'approve-plan': {
    keyword: '계획 승인',
    denyReason:
      "사용자 채팅 승인('계획 승인') 없이 wf approve-plan을 실행할 수 없습니다. 계획 문서를 요약하고 사용자에게 '계획 승인' 입력을 먼저 받으세요.",
    patterns: [/계획\s*승인/],
  },
  'approve-pr': {
    keyword: 'PR 승인',
    denyReason:
      "사용자 채팅 승인('PR 승인') 없이 wf approve-pr을 실행할 수 없습니다. 사용자 검증 완료 후 'PR 승인' 입력을 먼저 받으세요.",
    patterns: [/pr\s*승인/i],
  },
  rework: {
    keyword: '리워크',
    denyReason:
      "사용자 채팅 지시('리워크') 없이 wf rework를 실행할 수 없습니다. 사용자에게 '리워크' 입력을 먼저 받으세요.",
    patterns: [/리워크/, /구현\s*복귀/],
  },
};

/** 키워드 뒤에 올 수 있는 짧은 승인·수행 어미. 조사 결합이나 일반 서술은 허용하지 않는다. */
const APPROVAL_SUFFIX =
  '(?:\\s*(?:해\\s*줘|해\\s*주세요|하자|합시다|합니다|할게|할게요|부탁해|부탁합니다|부탁|진행해\\s*줘|진행하자|진행))?';

/** 키워드 바로 앞에 오면 승인이 아니라 부정·보류 의도로 보는 토큰. */
const NEGATIVE_PREFIX = /(?:^|[\s,(["'`])(?:안|아니|아직|말고|못|없이)\s*$/;

/**
 * 명령 문자열에서 따옴표 밖 구분자(`;`, `&&`, `||`, `|`, `&`, 개행, `(`, `)`, `{`, `}`) 기준으로
 * 세그먼트를 분리하고, 백틱(`` `...` ``) 및 `$(...)` 서브셸 내부 문자열을 함께 추출한다.
 *
 * @param {string} commandLine
 * @returns {{ segments: string[]; subshells: string[] }}
 */
function splitShellCommand(commandLine) {
  /** @type {string[]} */
  const segments = [];
  /** @type {string[]} */
  const subshells = [];
  let current = '';
  /** @type {'' | "'" | '"'} */
  let quote = '';

  const flush = () => {
    if (current.trim() !== '') segments.push(current.trim());
    current = '';
  };

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const prev = i > 0 ? commandLine[i - 1] : '';
    const next = commandLine[i + 1] ?? '';

    if (quote === "'") {
      current += ch;
      if (ch === "'") quote = '';
      continue;
    }

    if (quote === '"') {
      if (ch === '\\' && (next === '"' || next === '\\' || next === '`' || next === '$')) {
        current += ch + next;
        i++;
        continue;
      }
      if (ch === '`') {
        const end = findClosingBacktick(commandLine, i + 1);
        if (end !== -1) {
          subshells.push(commandLine.slice(i + 1, end));
          current += commandLine.slice(i, end + 1);
          i = end;
          continue;
        }
      }
      if (ch === '$' && next === '(') {
        const end = findClosingParen(commandLine, i + 2);
        if (end !== -1) {
          subshells.push(commandLine.slice(i + 2, end));
          current += commandLine.slice(i, end + 1);
          i = end;
          continue;
        }
      }
      current += ch;
      if (ch === '"') quote = '';
      continue;
    }

    // 따옴표 밖 영역
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '`') {
      const end = findClosingBacktick(commandLine, i + 1);
      if (end !== -1) {
        subshells.push(commandLine.slice(i + 1, end));
        i = end;
        continue;
      }
    }
    if (ch === '$' && next === '(') {
      const end = findClosingParen(commandLine, i + 2);
      if (end !== -1) {
        subshells.push(commandLine.slice(i + 2, end));
        i = end;
        continue;
      }
    }
    if (
      ch === ';' ||
      ch === '\n' ||
      ch === '\r' ||
      ch === '(' ||
      ch === ')' ||
      ch === '{' ||
      ch === '}'
    ) {
      flush();
      continue;
    }
    if ((ch === '&' && next === '&') || (ch === '|' && next === '|')) {
      flush();
      i++;
      continue;
    }
    if (ch === '|') {
      flush();
      continue;
    }
    if (ch === '&') {
      // 리다이렉션 결합(`2>&1`, `<&0`, `&>out`)과 세그먼트 선두 PowerShell 호출 연산자(`& "..."`)는 유지한다.
      const isRedir = prev === '>' || prev === '<' || next === '>';
      if (!isRedir && current.trim() !== '') {
        flush();
        continue;
      }
    }
    current += ch;
  }

  flush();
  return { segments, subshells };
}

/**
 * 닫는 백틱 인덱스를 찾는다.
 * @param {string} str
 * @param {number} start
 * @returns {number}
 */
function findClosingBacktick(str, start) {
  for (let i = start; i < str.length; i++) {
    if (str[i] === '\\' && str[i + 1] === '`') {
      i++;
      continue;
    }
    if (str[i] === '`') return i;
  }
  return -1;
}

/**
 * `$(`에 대응하는 닫는 `)` 인덱스를 중첩 괄호를 고려해 찾는다.
 * @param {string} str
 * @param {number} start
 * @returns {number}
 */
function findClosingParen(str, start) {
  let depth = 1;
  /** @type {'' | "'" | '"'} */
  let quote = '';
  for (let i = start; i < str.length; i++) {
    const ch = str[i];
    if (quote === "'") {
      if (ch === "'") quote = '';
      continue;
    }
    if (quote === '"') {
      if (ch === '\\' && (str[i + 1] === '"' || str[i + 1] === '\\')) {
        i++;
        continue;
      }
      if (ch === '"') quote = '';
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * 단일 명령 세그먼트를 토큰 배열로 분해한다.
 * 리다이렉션(`>`, `<`, `>>`, `2>err.txt`, `>out.txt`)의 파일 디스크립터와 대상 파일명은
 * 실행 명령 인자가 아니므로 토큰 목록에서 제외해 `>out.txt pnpm wf ...` 같은 우회를 막는다.
 *
 * @param {string} segment
 * @returns {string[]}
 */
function tokenizeSegment(segment) {
  /** @type {string[]} */
  const tokens = [];
  let current = '';
  let hasToken = false;
  let skipNextToken = false;
  /** @type {'' | "'" | '"'} */
  let quote = '';

  const pushCurrent = () => {
    if (!hasToken) return;
    if (skipNextToken) {
      skipNextToken = false;
    } else {
      tokens.push(current);
    }
    current = '';
    hasToken = false;
  };

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const next = segment[i + 1] ?? '';

    if (quote === "'") {
      if (ch === "'") quote = '';
      else current += ch;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\' && (next === '"' || next === '\\')) {
        current += next;
        i++;
        continue;
      }
      if (ch === '"') quote = '';
      else current += ch;
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      hasToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      pushCurrent();
      continue;
    }
    if (ch === '>' || ch === '<' || (ch === '&' && next === '>')) {
      // `2>err.txt`처럼 리다이렉션 바로 앞에 붙은 숫자 파일 디스크립터는 버린다.
      if (hasToken && /^\d+$/.test(current)) {
        current = '';
        hasToken = false;
      } else {
        pushCurrent();
      }
      // `>>`, `>&`, `<&`, `&>` 같은 2글자 리다이렉션 연산자를 함께 소비한다.
      if (
        (ch === '>' && (next === '>' || next === '&')) ||
        (ch === '<' && (next === '<' || next === '&')) ||
        (ch === '&' && next === '>')
      ) {
        i++;
      }
      skipNextToken = true;
      continue;
    }
    current += ch;
    hasToken = true;
  }

  pushCurrent();
  return tokens;
}

/**
 * 실행 파일 경로에서 소문자 기본 명령 이름을 추출한다(`.exe`/`.cmd`/`.bat`/`.ps1` 제거).
 * @param {string} token
 * @returns {string}
 */
function baseCommandName(token) {
  const parts = token.split(/[\\/]/);
  const last = parts[parts.length - 1] ?? '';
  return last.replace(/\.(?:exe|cmd|bat|ps1)$/i, '').toLowerCase();
}

/**
 * 토큰이 `workflow.mjs` 스크립트 경로인지 판별한다.
 * @param {string | undefined} token
 * @returns {boolean}
 */
function isWorkflowScript(token) {
  if (typeof token !== 'string' || token === '') return false;
  return /(?:^|[\\/])workflow\.mjs$/i.test(token);
}

/**
 * 세그먼트 선두의 PowerShell 호출 연산자(`&`), 환경변수 대입(`KEY=VAL`),
 * 그리고 `env`/`command`/`exec`/`nohup`/`time` 명령 프리픽스를 제거한다.
 *
 * @param {string[]} tokens
 * @returns {string[]}
 */
function stripLeadingModifiers(tokens) {
  let idx = 0;
  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (tok === '&' || /^[A-Za-z_][A-Za-z0-9_]*=/.test(tok)) {
      idx++;
      continue;
    }
    const base = baseCommandName(tok);
    if (COMMAND_PREFIXES.has(base)) {
      idx++;
      // `env -i`, `command -p`, `env -u VAR` 같은 프리픽스 옵션을 함께 건너뛴다.
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        const flag = tokens[idx];
        idx += base === 'env' && (flag === '-u' || flag === '--unset') ? 2 : 1;
      }
      continue;
    }
    break;
  }
  return tokens.slice(idx);
}

/**
 * 셸 래퍼(`bash -lc ...`, `pwsh -Command ...`, `cmd /c ...`, `cmd /cpnpm ...`) 토큰에서
 * 내부 명령 문자열을 복원한다.
 *
 * @param {string} exe
 * @param {string[]} tokens
 * @returns {string | null}
 */
function extractWrappedShellCommand(exe, tokens) {
  for (let i = 1; i < tokens.length; i++) {
    const raw = tokens[i];
    const lower = raw.toLowerCase();

    // `cmd /cpnpm wf ...`처럼 Windows cmd.exe는 `/c`·`/k` 뒤 공백 없이 명령을 바로 붙일 수 있다.
    if (exe === 'cmd' && (lower.startsWith('/c') || lower.startsWith('/k')) && raw.length > 2) {
      const rest = [raw.slice(2), ...tokens.slice(i + 1)];
      return rest.map((t) => (/[\s"]/.test(t) ? `"${t.replace(/"/g, '\\"')}"` : t)).join(' ');
    }

    const isCommandFlag =
      lower === '-c' ||
      lower === '-lc' ||
      lower === '-cl' ||
      lower === '-command' ||
      lower === '/c' ||
      lower === '/k' ||
      /^-[a-z]*c$/i.test(lower);
    if (!isCommandFlag) continue;

    const rest = tokens.slice(i + 1);
    if (rest.length === 0) return null;
    if (POSIX_SHELL_WRAPPERS.has(exe) || rest.length === 1) {
      return rest[0];
    }
    if (WINDOWS_SHELL_WRAPPERS.has(exe)) {
      return rest.map((t) => (/[\s"]/.test(t) ? `"${t.replace(/"/g, '\\"')}"` : t)).join(' ');
    }
    return rest[0];
  }
  return null;
}

/** 값 토큰을 하나 소비하는 패키지 매니저 옵션(`-C <dir>`, `--dir <dir>` 등). */
const PM_VALUE_FLAGS = new Set(['-c', '--dir', '--prefix', '-f', '--filter', '--config', '--cwd']);

/** 값 토큰을 하나 소비하는 `gh` CLI 옵션(`-R <repo>`, `--repo <repo>` 등). */
const GH_VALUE_FLAGS = new Set(['-r', '--repo', '--hostname']);

/**
 * 명령 문자열에서 실제로 실행되는 모든 토큰 시퀀스를 재귀 수집한다
 * (셸 래퍼·서브셸·`pnpm exec` 경유 실행 포함).
 *
 * @param {string} commandLine
 * @param {number} [depth]
 * @returns {string[][]}
 */
function collectExecutableCommands(commandLine, depth = 0) {
  if (depth > MAX_WRAPPER_DEPTH || commandLine.trim() === '') return [];
  const { segments, subshells } = splitShellCommand(commandLine);
  /** @type {string[][]} */
  const collected = [];

  for (const seg of segments) {
    const tokens = stripLeadingModifiers(tokenizeSegment(seg));
    if (tokens.length === 0) continue;
    collected.push(tokens);

    const exe = baseCommandName(tokens[0]);
    if (SHELL_WRAPPERS.has(exe)) {
      const wrapped = extractWrappedShellCommand(exe, tokens);
      if (wrapped !== null) {
        collected.push(...collectExecutableCommands(wrapped, depth + 1));
      }
    }

    // `pnpm exec node .claude/workflow.mjs ...`처럼 패키지 매니저 `exec`가 감싼 실행 명령도 함께 수집한다.
    if (PACKAGE_MANAGERS.has(exe)) {
      let idx = 1;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        idx += PM_VALUE_FLAGS.has(tokens[idx].toLowerCase()) ? 2 : 1;
      }
      if (tokens[idx]?.toLowerCase() === 'exec') {
        idx++;
        while (idx < tokens.length && tokens[idx].startsWith('-')) idx++;
        const inner = stripLeadingModifiers(tokens.slice(idx));
        if (inner.length > 0) collected.push(inner);
      }
    }
  }

  for (const sub of subshells) {
    collected.push(...collectExecutableCommands(sub, depth + 1));
  }

  return collected;
}

/**
 * 셸 명령에서 실제 실행되는 모든 `wf` 서브커맨드(`start`·`ready-impl`·`status` 등)를
 * 소문자로 정규화해 등장 순서대로 중복 없이 추출한다.
 * 커밋 메시지 문자열이나 일반 인자 안의 언급은 제외하며, 체이닝·서브셸·셸 래퍼 안의 명령도 수집한다.
 *
 * @param {string} commandLine
 * @returns {string[]}
 */
export function extractWorkflowSubcommands(commandLine) {
  const commands = collectExecutableCommands(commandLine);
  /** @type {string[]} */
  const found = [];

  /** @param {string | undefined} sub */
  const addSub = (sub) => {
    const normalized = sub?.toLowerCase();
    if (normalized && !found.includes(normalized)) {
      found.push(normalized);
    }
  };

  for (const tokens of commands) {
    const exe = baseCommandName(tokens[0]);

    if (PACKAGE_MANAGERS.has(exe)) {
      let idx = 1;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        idx += PM_VALUE_FLAGS.has(tokens[idx].toLowerCase()) ? 2 : 1;
      }
      if (tokens[idx]?.toLowerCase() === 'run') {
        idx++;
        // `pnpm run -s wf ...`, `npm run --silent wf ...`처럼 `run` 뒤 옵션도 건너뛴다.
        while (idx < tokens.length && tokens[idx].startsWith('-')) {
          idx += PM_VALUE_FLAGS.has(tokens[idx].toLowerCase()) ? 2 : 1;
        }
      }
      if (tokens[idx]?.toLowerCase() === 'wf') {
        idx++;
        if (tokens[idx] === '--') idx++;
        addSub(tokens[idx]);
      }
      continue;
    }

    if (exe === 'node') {
      // `-r <mod>`, `--import <mod>` 등 어떤 값-인자 플래그가 끼더라도 실제 스크립트 위치부터 검사한다.
      for (let idx = 1; idx < tokens.length; idx++) {
        if (!isWorkflowScript(tokens[idx])) continue;
        let subIdx = idx + 1;
        if (tokens[subIdx] === '--') subIdx++;
        addSub(tokens[subIdx]);
      }
      continue;
    }

    if (isWorkflowScript(tokens[0])) {
      let idx = 1;
      if (tokens[idx] === '--') idx++;
      addSub(tokens[idx]);
    }
  }

  return found;
}

/**
 * 셸 명령에서 실제 실행되는 모든 워크플로우 사람 게이트 커맨드(`start`·`approve-plan`·`approve-pr`·`rework`)를
 * 등장 순서대로 중복 없이 추출한다.
 * 복수 게이트가 체이닝된 경우(`pnpm wf start demo && pnpm wf approve-pr`) 뒤따른 미승인 커맨드까지 빠짐없이
 * 검사하기 위해 단일 값이 아닌 목록을 반환한다.
 *
 * @param {string} commandLine
 * @returns {GateCommand[]}
 */
export function extractWorkflowGateCommands(commandLine) {
  return /** @type {GateCommand[]} */ (
    extractWorkflowSubcommands(commandLine).filter((sub) => GATE_COMMANDS.has(sub))
  );
}

/**
 * 셸 명령에서 첫 번째 워크플로우 사람 게이트 커맨드를 추출한다.
 * 단일 명령 단위 테스트 호환을 위한 래퍼다.
 *
 * @param {string} commandLine
 * @returns {GateCommand | null}
 */
export function extractWorkflowGateCommand(commandLine) {
  return extractWorkflowGateCommands(commandLine)[0] ?? null;
}

/**
 * 셸 명령에서 실제 실행되는 조기 Draft 해제·머지 명령(`gh pr ready` · `gh pr merge`)을 추출한다.
 * `gh -R owner/repo pr merge`처럼 글로벌/서브커맨드 옵션이 사이에 끼는 우회도 검출하며,
 * `gh pr create --draft`, `gh pr view`, 커밋 메시지 문자열 등은 `null`을 반환한다.
 *
 * @param {string} commandLine
 * @returns {PrPublishCommand | null}
 */
export function extractPrPublishCommand(commandLine) {
  const commands = collectExecutableCommands(commandLine);

  for (const tokens of commands) {
    if (baseCommandName(tokens[0]) !== 'gh') continue;
    let idx = 1;
    while (idx < tokens.length && tokens[idx].startsWith('-')) {
      const lower = tokens[idx].toLowerCase();
      idx += GH_VALUE_FLAGS.has(lower) ? 2 : 1;
    }
    if (tokens[idx]?.toLowerCase() !== 'pr') continue;
    idx++;
    while (idx < tokens.length && tokens[idx].startsWith('-')) {
      const lower = tokens[idx].toLowerCase();
      idx += GH_VALUE_FLAGS.has(lower) ? 2 : 1;
    }
    const action = tokens[idx]?.toLowerCase();
    if (action === 'ready') return 'pr ready';
    if (action === 'merge') return 'pr merge';
  }

  return null;
}

/**
 * `lastUserInput`이 Antigravity XML 래퍼(`<USER_REQUEST>`·`<ADDITIONAL_METADATA>`·`<USER_SETTINGS_CHANGE>`)로만
 * 구성된 입력일 때만 `<USER_REQUEST>` 블록 본문을 추출한다.
 * 평문 질문 속에 `<USER_REQUEST>기획시작</USER_REQUEST> 이거 왜 안 걸려?`처럼 리터럴이 섞인 경우
 * 바깥 질문 문맥(`?`)이 소실되지 않도록 원문 전체를 반환한다.
 *
 * @param {string} rawInput
 * @returns {string[]}
 */
function extractUserRequestBlocks(rawInput) {
  const withoutEnvelopeTags = rawInput.replace(
    /<(?:USER_REQUEST|ADDITIONAL_METADATA|USER_SETTINGS_CHANGE)>[\s\S]*?<\/(?:USER_REQUEST|ADDITIONAL_METADATA|USER_SETTINGS_CHANGE)>/gi,
    '',
  );
  if (withoutEnvelopeTags.trim() !== '') {
    return [rawInput];
  }

  const regex = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/gi;
  /** @type {string[]} */
  const blocks = [];
  let match = regex.exec(rawInput);
  while (match !== null) {
    blocks.push(match[1]);
    match = regex.exec(rawInput);
  }
  return blocks.length > 0 ? blocks : [rawInput];
}

/**
 * 직전 사용자 입력(`lastUserInput`)이 지정된 사람 게이트 커맨드에 대한 명시적 채팅 승인인지 판별한다.
 * 질문(`?`), 조사 결합(`기획시작이`, `기획시작 을`), 부정·보류 표현(`없이`, `전에`, `하지 마`, `아직 ... 해줘`),
 * 타 게이트 키워드 교차 입력은 승인으로 인정하지 않는다.
 *
 * @param {unknown} lastUserInput
 * @param {GateCommand} gateCommand
 * @returns {boolean}
 */
export function isExplicitApproval(lastUserInput, gateCommand) {
  if (typeof lastUserInput !== 'string' || lastUserInput.trim() === '') return false;
  const rule = GATE_RULES[gateCommand];
  if (!rule) return false;

  const blocks = extractUserRequestBlocks(lastUserInput);

  for (const block of blocks) {
    // 줄·문장 단위로 나누되 물음표(`?`, `？`)가 포함된 문장은 질문으로 보고 제외한다.
    const sentences = block.split(/[\r\n]+|(?<=[.!~?？])\s+/);
    for (const sentence of sentences) {
      if (/[?？]/.test(sentence)) continue;

      // 문장을 쉼표·중점 기준으로 절 분리해 독립 승인 표현을 검사한다.
      const clauses = sentence.split(/[,，·]/);
      for (const rawClause of clauses) {
        const clause = rawClause
          .trim()
          .replace(/^["'`([{<\s]+/, '')
          .replace(/["'`)\]}>.!~\s]+$/, '');
        if (clause === '') continue;

        for (const basePattern of rule.patterns) {
          // 앞 구분자를 m[1]로 별도 캡처해야 뒤 APPROVAL_SUFFIX 길이가 beforeKeyword 계산에 섞이지 않는다.
          const endMatch = new RegExp(
            `((?:^|[\\s"'\\(\\[` + '`' + `]))(${basePattern.source})${APPROVAL_SUFFIX}$`,
            basePattern.flags,
          );
          const m = endMatch.exec(clause);
          if (!m) continue;

          // 키워드 직전 문맥에 부정·보류 표현이 붙으면 차단한다.
          const beforeKeyword = clause.slice(0, m.index + m[1].length);
          if (NEGATIVE_PREFIX.test(beforeKeyword)) continue;
          return true;
        }
      }
    }
  }

  return false;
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
 * 저장소의 `.claude/workflow-state.json`에서 현재 `phase`를 읽는다.
 * 파일이 없거나 파싱에 실패하면 `null`을 반환한다.
 *
 * @param {string} root
 * @returns {string | null}
 */
function readCurrentPhase(root) {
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
 * 차단 결정을 stdout에 동기 출력하고 종료한다.
 * @param {string} reason
 * @returns {never}
 */
function deny(reason) {
  fs.writeSync(1, JSON.stringify({ decision: 'deny', reason }));
  process.exit(0);
}

/**
 * 비정상 입력 시 사람 확인창을 강제하는 안전 폴백을 출력하고 종료한다.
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

async function main() {
  try {
    const raw = await readStdin();

    /** @type {Record<string, unknown>} */
    let payload;
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        forceAsk('훅 입력 형식을 확인할 수 없어 사람 확인을 요청합니다.');
      }
      payload = /** @type {Record<string, unknown>} */ (parsed);
    } catch {
      forceAsk('훅 입력 파싱에 실패해 사람 확인을 요청합니다.');
    }

    const commandLine = extractCommandLine(payload);
    if (commandLine === '') process.exit(0);

    // 1. 워크플로우 사람 게이트 4종 — 체이닝된 모든 게이트 커맨드를 직전 채팅 승인으로 검증
    const gateCommands = extractWorkflowGateCommands(commandLine);
    for (const gateCmd of gateCommands) {
      if (!isExplicitApproval(payload.lastUserInput, gateCmd)) {
        deny(GATE_RULES[gateCmd].denyReason);
      }
    }

    // 2. 조기 Draft 해제·머지 차단 — pr-ready 단계에서만 허용
    const prPublishCmd = extractPrPublishCommand(commandLine);
    if (prPublishCmd !== null) {
      const phase = readCurrentPhase(resolveRoot(payload));
      if (phase !== 'pr-ready') {
        deny(
          `현재 phase="${phase ?? '없음'}" — \`gh ${prPublishCmd}\`는 사용자 'PR 승인' 후 phase="pr-ready"에서만 실행할 수 있습니다.`,
        );
      }
    }

    // 승인 통과 및 일반 명령은 반드시 빈 stdout + 종료 코드 0으로 종료해 기본 권한 흐름을 유지한다.
    process.exit(0);
  } catch {
    forceAsk('훅 처리 중 예기치 않은 오류가 발생해 사람 확인을 요청합니다.');
  }
}

if (isDirectExecution()) {
  await main();
}
