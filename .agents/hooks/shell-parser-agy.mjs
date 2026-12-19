// @ts-check
// Antigravity 훅 공용 셸 파서 및 채팅 승인 판별 모듈.
//
// - 차단(`deny`) 및 머지 `force_ask` 경로: 체이닝·서브셸·리다이렉션·래퍼를 재귀 수집하는
//   넓은 파서(`extractWorkflowSubcommands` · `extractWorkflowGateCommands` · `extractPrPublishCommands`).
// - 한정 자동 승인(`auto_approve`) 경로: Windows PowerShell 5.1과 POSIX 셸 간 파서 불일치·
//   명령 주입·제어문자·인접 따옴표 결합을 원천 차단하는 엄격 단일 직접 실행 파서(`parseSingleDirectCommand`).
// - 채팅 승인 판별(`resolveExplicitApproval` · `isExplicitApproval`): 마지막 `<USER_REQUEST>` 블록의
//   공백 없는 3~4자 순수 키워드 단독 완전 일치만 승인으로 인정한다.
// - 질문 예외 판별(`isQuestionBypassInput`): 마지막 `<USER_REQUEST>` 블록 본문이 ASCII 공백·개행 제거 후
//   `;;`로 시작하는지 확인해 낮은 생각 레벨 읽기 전용 질문 예외에 사용한다.

/** @typedef {'start' | 'approve-plan' | 'approve-pr' | 'rework'} GateCommand */
/** @typedef {'pr ready' | 'pr merge'} PrPublishCommand */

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

/** 값 토큰을 하나 소비하는 패키지 매니저 옵션(`-C <dir>`, `--dir <dir>` 등). */
const PM_VALUE_FLAGS = new Set(['-c', '--dir', '--prefix', '-f', '--filter', '--config', '--cwd']);

/** 값 토큰을 하나 소비하는 `gh` CLI 옵션(`-R <repo>`, `--repo <repo>` 등). */
const GH_VALUE_FLAGS = new Set(['-r', '--repo', '--hostname']);

/** `;;` 질문 턴에서 허용하는 읽기 전용 `wf` 서브커맨드 집합. */
const READ_ONLY_WF_SUBCOMMANDS = new Set([
  'status',
  'steps',
  'check-meta',
  'check-qa',
  'check-links',
  'check-docs',
]);

/** `;;` 질문 턴에서 허용하는 순수 조회 전용 `git` 하위 명령(`grep` 제외). */
const READ_ONLY_GIT_SUBCOMMANDS = new Set([
  'status',
  'diff',
  'log',
  'show',
  'rev-parse',
  'merge-base',
  'ls-files',
  'blame',
  'shortlog',
  'describe',
  'cat-file',
  'ls-tree',
  'diff-tree',
  'check-ignore',
]);

/** `git` 조회 명령에서 옵션 종료 구분자(`--`) 앞 금지 옵션 접두사. */
const UNSAFE_GIT_READ_FLAGS = [
  '--output',
  '--ext-diff',
  '--textconv',
  '--open-files-in-pager',
  '--exec',
  '-O',
];

/** `git branch` 조회 전용 불리언 옵션 집합. */
const GIT_BRANCH_READ_BOOL_FLAGS = new Set([
  '--show-current',
  '-l',
  '--list',
  '-a',
  '--all',
  '-r',
  '--remotes',
  '-v',
  '-vv',
  '--verbose',
  '--no-color',
  '--abbrev',
  '--no-abbrev',
  '--no-column',
  '--ignore-case',
  '-i',
]);

/** `git branch` 선택 `=` 결합 전용 옵션(`--color=always`, `--column=dense` — 독립 토큰 소비 금지). */
const GIT_BRANCH_READ_OPT_EQ_FLAGS = new Set(['--color', '--column']);

/** `git branch` 커밋 생략 시 기본값 `HEAD`를 사용하는 조회 옵션 집합. */
const GIT_BRANCH_READ_OPT_COMMIT_FLAGS = new Set([
  '--contains',
  '--no-contains',
  '--merged',
  '--no-merged',
  '--points-at',
]);

/** `git branch` 필수 값 소비 조회 옵션 집합(`=` 결합 또는 다음 토큰 1개). */
const GIT_BRANCH_READ_REQ_VALUE_FLAGS = new Set(['--sort', '--format']);

/** `git tag` 조회 전용 불리언 옵션 집합. */
const GIT_TAG_READ_BOOL_FLAGS = new Set([
  '-l',
  '--list',
  '--no-color',
  '--no-column',
  '--ignore-case',
  '-i',
  '-n',
]);

/** `git tag` 선택 `=` 결합 전용 옵션(`--color=always`, `--column=dense` — 독립 토큰 소비 금지). */
const GIT_TAG_READ_OPT_EQ_FLAGS = new Set(['--color', '--column']);

/** `git tag` 커밋 생략 시 기본값 `HEAD`를 사용하는 조회 옵션 집합. */
const GIT_TAG_READ_OPT_COMMIT_FLAGS = new Set([
  '--contains',
  '--no-contains',
  '--merged',
  '--no-merged',
  '--points-at',
]);

/** `git tag` 필수 값 소비 조회 옵션 집합(`=` 결합 또는 다음 토큰 1개). */
const GIT_TAG_READ_REQ_VALUE_FLAGS = new Set(['--sort', '--format']);

/** `git config`에서 동작 토큰 앞에 허용하는 범위·출력 옵션 집합. */
const GIT_CONFIG_READ_PREFIX_FLAGS = new Set([
  '--local',
  '--global',
  '--system',
  '--worktree',
  '--show-origin',
  '--show-scope',
  '--null',
  '-z',
]);

/** `;;` 질문 턴에서 허용하는 `gh` 조회 하위 명령. */
const READ_ONLY_GH_ACTIONS = Object.freeze({
  pr: new Set(['view', 'list', 'status', 'diff', 'checks']),
  issue: new Set(['view', 'list', 'status']),
  repo: new Set(['view']),
});

/** Antigravity XML 래퍼 태그 힌트(닫는 `>` 누락·미완성 태그 포함). */
const ENVELOPE_TAG_HINT =
  /<\/?(?:USER_REQUEST|ADDITIONAL_METADATA|USER_SETTINGS_CHANGE)(?:[\s>/]|$)/i;

/**
 * 워크플로우 사람 게이트 4종의 유일한 정본 정의.
 * 모든 승인 키워드는 공백 없는 3~4글자 순수 키워드 단독 완전 일치만 허용한다.
 *
 * @type {Readonly<Record<GateCommand, { keyword: string; denyReason: string; pattern: RegExp }>>}
 */
export const GATE_RULES = Object.freeze({
  start: Object.freeze({
    keyword: '기획시작',
    denyReason:
      "사용자 채팅 승인('기획시작') 없이 wf start를 실행할 수 없습니다. 먼저 진행 가능 여부·선행 작업·크기별 분할 여부를 분석·추천하고 최종 대상 1개를 확정한 뒤 사용자에게 '기획시작' 입력을 안내하세요.",
    pattern: /^기획시작$/,
  }),
  'approve-plan': Object.freeze({
    keyword: '기획승인',
    denyReason:
      "사용자 채팅 승인('기획승인') 없이 wf approve-plan을 실행할 수 없습니다. 계획 문서를 요약하고 사용자에게 '기획승인' 입력을 먼저 받으세요.",
    pattern: /^기획승인$/,
  }),
  'approve-pr': Object.freeze({
    keyword: 'PR승인',
    denyReason:
      "사용자 채팅 승인('PR승인') 없이 wf approve-pr을 실행할 수 없습니다. 사용자 검증 완료 후 'PR승인' 입력을 먼저 받으세요.",
    pattern: /^pr승인$/i,
  }),
  rework: Object.freeze({
    keyword: '리워크',
    denyReason:
      "사용자 채팅 지시('리워크') 없이 wf rework를 실행할 수 없습니다. 사용자에게 '리워크' 입력을 먼저 받으세요.",
    pattern: /^(?:리워크|구현복귀)$/,
  }),
});

/**
 * `GATE_RULES` 키에서 도출한 사람 게이트 커맨드 집합(중복 정의 금지).
 * @type {ReadonlySet<string>}
 */
export const GATE_COMMANDS = new Set(Object.keys(GATE_RULES));

/** `parseSingleDirectCommand`가 허용하는 정확한 소문자 직접 실행 파일명. */
const ALLOWED_DIRECT_EXECUTABLES = new Set(['pnpm', 'node', 'gh', 'git']);

/**
 * `parseSingleDirectCommand` 원문 선제 차단 패턴:
 * - C0·DEL·C1 제어문자(`\x00`~`\x1f`, `\x7f`~`\x9f`, 줄바꿈·탭 포함)
 * - 비-ASCII 공백·줄바꿈·제로폭 문자
 * - 유니코드 스마트 따옴표(PowerShell 5.1 문자열 경계 해석)
 * - 유니코드 대시(PowerShell 5.1 옵션 접두사 해석)
 */
const STRICT_FORBIDDEN_RAW =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: C0·DEL·C1 제어문자 전체를 선제 차단해야 한다.
  /[\x00-\x1f\x7f-\x9f\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u3000\uFEFF\u2018-\u201F\u00AB\u00BB\uFF02\uFF07\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/;

/**
 * 따옴표 밖 순수 토큰에서 금지하는 셸 메타문자.
 * `=`는 macOS 기본 실행 셸인 `zsh`의 `EQUALS` 옵션(`=ls` → `/bin/ls` 확장)으로
 * `parseSingleDirectCommand` 토큰과 실제 `argv`가 어긋나는 것을 막기 위해 포함한다.
 */
const STRICT_UNQUOTED_FORBIDDEN = /[;'"|&(){}<>`$\\#@*?[\]~!^%,=]/;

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

    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    // 셸 줄 연속(`\↵` · PowerShell `` `↵ ``)은 개행 분리를 건너뛰어 토큰 내부·경계 줄 연속을 모두 유지한다.
    if (
      (ch === '\\' || ch === '`') &&
      (next === '\n' || (next === '\r' && commandLine[i + 2] === '\n'))
    ) {
      i += next === '\r' ? 2 : 1;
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
      if (current !== '') skipNextToken = false;
    } else if (current !== '') {
      // Windows PowerShell 5.1은 네이티브 실행파일에 빈 따옴표 인자(`""`, `''`)를 탈락시키므로
      // 넓은 파서도 빈 토큰을 건너뛰어 `gh '' pr '' merge` 같은 서브커맨드 위치 우회를 막는다.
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
      if (hasToken && /^\d+$/.test(current)) {
        current = '';
        hasToken = false;
      } else {
        pushCurrent();
      }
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

    if (exe === 'corepack') {
      let idx = 1;
      while (idx < tokens.length && tokens[idx].startsWith('-')) idx++;
      const inner = stripLeadingModifiers(tokens.slice(idx));
      if (inner.length > 0 && PACKAGE_MANAGERS.has(baseCommandName(inner[0]))) {
        collected.push(inner);
      }
    }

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
 *
 * @param {string} commandLine
 * @returns {GateCommand | null}
 */
export function extractWorkflowGateCommand(commandLine) {
  return extractWorkflowGateCommands(commandLine)[0] ?? null;
}

/**
 * 셸 명령에서 실제 실행되는 모든 PR 공개·머지 동작(`pr ready` · `pr merge`)을
 * 등장 순서대로 중복 없이 수집한다.
 * `gh pr ready; gh pr merge`처럼 앞의 `ready`가 뒤의 `merge`를 가려 `force_ask`가 누락되는
 * 사고를 막기 위해 단일 값이 아니라 전체 목록을 반환한다.
 *
 * @param {string} commandLine
 * @returns {PrPublishCommand[]}
 */
export function extractPrPublishCommands(commandLine) {
  const commands = collectExecutableCommands(commandLine);
  /** @type {PrPublishCommand[]} */
  const found = [];

  /** @param {PrPublishCommand} item */
  const add = (item) => {
    if (!found.includes(item)) found.push(item);
  };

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
    if (action === 'ready') add('pr ready');
    else if (action === 'merge') add('pr merge');
  }

  return found;
}

/**
 * 셸 명령에서 첫 번째 PR 공개·머지 동작(`pr ready` · `pr merge`)을 추출한다.
 * 기존 단일값 테스트 호환용 래퍼다.
 *
 * @param {string} commandLine
 * @returns {PrPublishCommand | null}
 */
export function extractPrPublishCommand(commandLine) {
  return extractPrPublishCommands(commandLine)[0] ?? null;
}

/**
 * `auto_approve` 전용 엄격 단일 직접 실행 명령 파서.
 * Windows PowerShell 5.1과 POSIX 셸 간 파서 불일치·명령 주입·제어문자·인접 따옴표 결합·
 * 래퍼·경로 지정 실행파일이 하나라도 감지되면 즉시 `null`을 반환해 기본 심사(빈 stdout)로 폴백한다.
 *
 * @param {unknown} commandLine
 * @returns {string[] | null}
 */
export function parseSingleDirectCommand(commandLine) {
  if (typeof commandLine !== 'string' || commandLine.length === 0) return null;
  if (STRICT_FORBIDDEN_RAW.test(commandLine)) return null;

  /** @type {string[]} */
  const tokens = [];
  const len = commandLine.length;
  let i = 0;

  while (i < len) {
    while (i < len && commandLine[i] === ' ') i++;
    if (i >= len) break;

    const ch = commandLine[i];

    if (ch === "'") {
      // 단일 작은따옴표 전체 토큰 — 내부 `"`(Win32 CommandLineToArgvW 인자 분할)와 `\`를 금지한다.
      i++;
      const start = i;
      while (i < len && commandLine[i] !== "'") {
        if (commandLine[i] === '"' || commandLine[i] === '\\') return null;
        i++;
      }
      if (i >= len) return null; // 닫히지 않은 따옴표
      const value = commandLine.slice(start, i);
      i++; // 닫는 `'` 소비
      if (value.length === 0) return null; // PowerShell 5.1 빈 인자 탈락 불일치 금지
      if (i < len && commandLine[i] !== ' ') return null; // 인접 따옴표·토큰 결합 금지
      tokens.push(value);
      continue;
    }

    if (ch === '"') {
      // 단일 큰따옴표 전체 토큰 — 내부 `$`, `\`, `` ` ``를 금지해 양 플랫폼 치환 차이를 0으로 만든다.
      i++;
      const start = i;
      while (i < len && commandLine[i] !== '"') {
        const inner = commandLine[i];
        if (inner === '$' || inner === '\\' || inner === '`') return null;
        i++;
      }
      if (i >= len) return null; // 닫히지 않은 따옴표
      const value = commandLine.slice(start, i);
      i++; // 닫는 `"` 소비
      if (value.length === 0) return null; // PowerShell 5.1 빈 인자 탈락 불일치 금지
      if (i < len && commandLine[i] !== ' ') return null; // 인접 따옴표·토큰 결합 금지
      tokens.push(value);
      continue;
    }

    // 따옴표 없는 순수 토큰
    const start = i;
    while (i < len && commandLine[i] !== ' ') {
      if (STRICT_UNQUOTED_FORBIDDEN.test(commandLine[i])) return null;
      i++;
    }
    tokens.push(commandLine.slice(start, i));
  }

  if (tokens.length === 0) return null;
  if (!ALLOWED_DIRECT_EXECUTABLES.has(tokens[0])) return null;
  return tokens;
}

/**
 * `lastUserInput`을 순수 평문과 Antigravity XML 래퍼 입력으로 구분해 최신 `<USER_REQUEST>` 본문과
 * 해석 성공 여부(`ok`)를 반환한다.
 * 래퍼 태그 힌트가 존재하는데 닫히지 않았거나 중첩·교차·바깥 평문 혼입이 있거나 `<USER_REQUEST>` 블록이
 * 비어 있으면 `ok: false`와 원문을 반환한다.
 *
 * @param {string} rawInput
 * @returns {{ text: string; ok: boolean }}
 */
function unwrapLatestUserRequest(rawInput) {
  const envelopePattern =
    /<(USER_REQUEST|ADDITIONAL_METADATA|USER_SETTINGS_CHANGE)>([\s\S]*?)<\/\1>/gi;
  const withoutEnvelopeTags = rawInput.replace(envelopePattern, '');
  if (withoutEnvelopeTags.trim() !== '') {
    return { text: rawInput, ok: !ENVELOPE_TAG_HINT.test(rawInput) };
  }

  /** @type {string[]} */
  const blocks = [];
  envelopePattern.lastIndex = 0;
  let match = envelopePattern.exec(rawInput);
  while (match !== null) {
    const tag = match[1].toUpperCase();
    const body = match[2];
    if (ENVELOPE_TAG_HINT.test(body)) {
      return { text: rawInput, ok: false };
    }
    if (tag === 'USER_REQUEST') {
      blocks.push(body);
    }
    match = envelopePattern.exec(rawInput);
  }
  return blocks.length > 0
    ? { text: blocks[blocks.length - 1], ok: true }
    : { text: rawInput, ok: false };
}

/**
 * `lastUserInput`이 Antigravity XML 래퍼(`<USER_REQUEST>`·`<ADDITIONAL_METADATA>`·`<USER_SETTINGS_CHANGE>`)로만
 * 구성된 입력일 때 맨 마지막(가장 최신) `<USER_REQUEST>` 블록 본문을 반환한다.
 * 닫히지 않은 태그·중첩 태그·바깥 평문이 섞여 있으면 원문 전체를 돌려줘 승인 완전 일치에서 거부되게 한다.
 *
 * @param {string} rawInput
 * @returns {string}
 */
export function extractLatestUserRequest(rawInput) {
  return unwrapLatestUserRequest(rawInput).text;
}

/**
 * 직전 사용자 입력(`lastUserInput`)이 사람 게이트 4종 중 어느 승인 키워드와 단독 완전 일치하는지 판별한다.
 * 앞뒤 ASCII 공백·탭·개행만 벗긴 뒤 공백 없는 3~4글자 순수 키워드만 허용하므로,
 * 공백 포함 변형·문장 결합·복수 키워드·부정문·질문·비ASCII 공백은 모두 구조적으로 `null`이 된다.
 *
 * @param {unknown} lastUserInput
 * @returns {GateCommand | null}
 */
export function resolveExplicitApproval(lastUserInput) {
  if (typeof lastUserInput !== 'string' || lastUserInput === '') return null;

  const latest = extractLatestUserRequest(lastUserInput);
  // XML 래퍼 줄바꿈과 앞뒤 ASCII 공백만 제거한다(NBSP·전각·제로폭 문자는 그대로 남겨 거부).
  const normalized = latest.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
  if (normalized.length < 3 || normalized.length > 4) return null;

  for (const [gateCmd, rule] of Object.entries(GATE_RULES)) {
    if (rule.pattern.test(normalized)) {
      return /** @type {GateCommand} */ (gateCmd);
    }
  }
  return null;
}

/**
 * 직전 사용자 입력(`lastUserInput`)의 최신 `<USER_REQUEST>` 블록 본문이
 * 앞쪽 ASCII 공백·탭·개행을 벗긴 뒤 `;;`로 시작하는 질문 예외 입력인지 판별한다.
 *
 * 닫히지 않은·중첩·바깥 평문 혼입 XML 태그는 `unwrapLatestUserRequest`가 `ok: false`를 반환하므로
 * 바깥 평문이 `;;`로 시작해도 거부되며, 비-ASCII 공백 선행과 단일 `;`도 거부한다.
 *
 * @param {unknown} lastUserInput
 * @returns {boolean}
 */
export function isQuestionBypassInput(lastUserInput) {
  if (typeof lastUserInput !== 'string' || lastUserInput === '') return false;
  const unwrapped = unwrapLatestUserRequest(lastUserInput);
  if (!unwrapped.ok) return false;
  return unwrapped.text.replace(/^[ \t\r\n]+/, '').startsWith(';;');
}

/**
 * `git branch` / `git tag`의 조회 전용 인자를 검사한다.
 * - 불리언·선택 `=` 결합 옵션(`--color`, `--column`)은 독립된 다음 토큰을 소비하지 않아
 *   `git branch --color review-demo` 같은 브랜치 생성 우회를 차단한다.
 * - 커밋 생략 가능 옵션(`--contains`, `--merged`, `--points-at` 등)은 인자 생략(기본 `HEAD`)과
 *   명시적 커밋 1개를 모두 허용한다.
 * - 필수 값 옵션(`--sort`, `--format`)은 `=` 결합 또는 다음 토큰 1개를 요구한다.
 * - 비옵션 위치 인자는 `-l`/`--list` 명시 시에만 패턴 인자로 허용한다.
 *
 * @param {string[]} args
 * @param {ReadonlySet<string>} boolFlags
 * @param {ReadonlySet<string>} optEqFlags
 * @param {ReadonlySet<string>} optCommitFlags
 * @param {ReadonlySet<string>} reqValueFlags
 * @returns {boolean}
 */
function isReadOnlyRefListArgs(args, boolFlags, optEqFlags, optCommitFlags, reqValueFlags) {
  const hasListMode = args.some((a) => a === '-l' || a === '--list');
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') {
      return hasListMode;
    }
    if (a.startsWith('-')) {
      const eqIdx = a.indexOf('=');
      const flagName = eqIdx === -1 ? a : a.slice(0, eqIdx);
      if (optEqFlags.has(flagName)) {
        continue;
      }
      if (optCommitFlags.has(flagName)) {
        if (eqIdx === -1 && i + 1 < args.length && !args[i + 1].startsWith('-')) {
          i++;
        }
        continue;
      }
      if (reqValueFlags.has(flagName)) {
        if (eqIdx === -1) {
          i++;
          if (i >= args.length) return false;
        }
        continue;
      }
      if (eqIdx === -1 && boolFlags.has(flagName)) {
        continue;
      }
      return false;
    }
    if (!hasListMode) return false;
  }
  return true;
}

/**
 * `git config`의 조회 전용 문법(`--get`/`get`/`--list`/`list`)을 위치 기반으로 검사한다.
 * `git config set key --get`처럼 쓰기 동작 뒤에 조회 플래그 문자열이 값으로 오는 우회를 차단한다.
 *
 * @param {string[]} args
 * @returns {boolean}
 */
function isReadOnlyGitConfigArgs(args) {
  let idx = 0;
  while (idx < args.length && GIT_CONFIG_READ_PREFIX_FLAGS.has(args[idx])) {
    idx++;
  }
  const op = args[idx];
  if (!op) return false;
  const rest = args.slice(idx + 1);
  if (op === 'list' || op === '--list' || op === '-l') {
    return rest.length === 0;
  }
  if (
    op === 'get' ||
    op === '--get' ||
    op === '--get-all' ||
    op === '--get-regexp' ||
    op === '--get-urlmatch'
  ) {
    return rest.length >= 1 && rest.length <= 2 && rest.every((a) => !a.startsWith('-'));
  }
  return false;
}

/**
 * `;;` 질문 턴에서 허용하는 단일 직접 실행 읽기 전용 `git` 명령인지 판별한다.
 * 전역 옵션은 `--no-optional-locks`·`--no-pager`·`-C <dir>`만 허용해 `-c core.pager=...`를 차단한다.
 *
 * @param {string[]} tokens
 * @returns {boolean}
 */
function isReadOnlyGitCommand(tokens) {
  let idx = 1;
  while (idx < tokens.length && tokens[idx].startsWith('-')) {
    const tok = tokens[idx];
    if (tok === '--version' || tok === '-v') return idx === tokens.length - 1;
    if (tok === '-C') {
      idx += 2;
      if (idx > tokens.length) return false;
      continue;
    }
    if (tok === '--no-pager' || tok === '--no-optional-locks') {
      idx++;
      continue;
    }
    return false;
  }
  const sub = tokens[idx]?.toLowerCase();
  if (!sub) return false;
  const args = tokens.slice(idx + 1);

  if (READ_ONLY_GIT_SUBCOMMANDS.has(sub)) {
    const stopIdx = args.indexOf('--');
    const optionSlice = stopIdx === -1 ? args : args.slice(0, stopIdx);
    return !optionSlice.some((a) =>
      UNSAFE_GIT_READ_FLAGS.some((flag) => a === flag || a.startsWith(`${flag}=`)),
    );
  }
  if (sub === 'branch') {
    return isReadOnlyRefListArgs(
      args,
      GIT_BRANCH_READ_BOOL_FLAGS,
      GIT_BRANCH_READ_OPT_EQ_FLAGS,
      GIT_BRANCH_READ_OPT_COMMIT_FLAGS,
      GIT_BRANCH_READ_REQ_VALUE_FLAGS,
    );
  }
  if (sub === 'tag') {
    return isReadOnlyRefListArgs(
      args,
      GIT_TAG_READ_BOOL_FLAGS,
      GIT_TAG_READ_OPT_EQ_FLAGS,
      GIT_TAG_READ_OPT_COMMIT_FLAGS,
      GIT_TAG_READ_REQ_VALUE_FLAGS,
    );
  }
  if (sub === 'config') {
    return isReadOnlyGitConfigArgs(args);
  }
  return false;
}

/**
 * `;;` 질문 턴에서 허용하는 단일 직접 실행 읽기 전용 `gh` 명령인지 판별한다.
 *
 * @param {string[]} tokens
 * @returns {boolean}
 */
function isReadOnlyGhCommand(tokens) {
  let idx = 1;
  while (idx < tokens.length && tokens[idx].startsWith('-')) {
    const lower = tokens[idx].toLowerCase();
    idx += GH_VALUE_FLAGS.has(lower) ? 2 : 1;
  }
  const group = tokens[idx]?.toLowerCase();
  if (group !== 'pr' && group !== 'issue' && group !== 'repo') return false;
  idx++;
  while (idx < tokens.length && tokens[idx].startsWith('-')) {
    const lower = tokens[idx].toLowerCase();
    idx += GH_VALUE_FLAGS.has(lower) ? 2 : 1;
  }
  const action = tokens[idx]?.toLowerCase();
  return action !== undefined && READ_ONLY_GH_ACTIONS[group].has(action);
}

/**
 * `parseSingleDirectCommand`가 반환한 단일 직접 실행 명령이 `;;` 질문 턴의 고정 읽기 전용
 * 허용 목록(읽기 `wf` 조회 · 안전 `git` 조회 · 읽기 `gh` 조회)에 속하는지 판별한다.
 *
 * @param {string[]} tokens
 * @returns {boolean}
 */
function isStrictReadOnlyQuestionCommand(tokens) {
  const exe = tokens[0];
  if (exe === 'git') return isReadOnlyGitCommand(tokens);
  if (exe === 'gh') return isReadOnlyGhCommand(tokens);

  if (exe === 'pnpm') {
    let idx = 1;
    while (idx < tokens.length && tokens[idx].startsWith('-')) {
      const tok = tokens[idx].toLowerCase();
      if (tok === '--version' || tok === '-v') return idx === tokens.length - 1;
      idx += PM_VALUE_FLAGS.has(tok) ? 2 : 1;
    }
    if (tokens[idx]?.toLowerCase() === 'run') {
      idx++;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        idx += PM_VALUE_FLAGS.has(tokens[idx].toLowerCase()) ? 2 : 1;
      }
    }
    if (tokens[idx]?.toLowerCase() !== 'wf') return false;
    idx++;
    if (tokens[idx] === '--') idx++;
    const sub = tokens[idx]?.toLowerCase();
    return sub === undefined || READ_ONLY_WF_SUBCOMMANDS.has(sub);
  }

  if (exe === 'node') {
    if (tokens.length === 2 && (tokens[1] === '--version' || tokens[1] === '-v')) return true;
    if (!isWorkflowScript(tokens[1])) return false;
    let subIdx = 2;
    if (tokens[subIdx] === '--') subIdx++;
    const sub = tokens[subIdx]?.toLowerCase();
    return sub === undefined || READ_ONLY_WF_SUBCOMMANDS.has(sub);
  }

  return false;
}

/**
 * `;;` 질문 턴에서 실행하려는 `run_command` 명령줄을 엄격 단일 직접 실행 파서(`parseSingleDirectCommand`)와
 * 고정 읽기 전용 허용 목록(`wf` 조회 · 안전 `git` 조회 · `gh` 조회)으로 검증한다.
 * 체이닝·파이프·서브셸(`$(...)`)·리다이렉션(`>`)·래퍼(`bash`/`pwsh`/`corepack`)·비허용 명령은
 * 해석을 시도하지 않고 즉시 `deny` 사유를 반환해 구조적 우회를 차단한다.
 *
 * @param {string} commandLine
 * @returns {string | null}
 */
export function getQuestionBypassCommandDenial(commandLine) {
  if (typeof commandLine !== 'string' || commandLine.trim() === '') return null;

  const tokens = parseSingleDirectCommand(commandLine);
  if (tokens === null) {
    return '⛔ [GATE] `;;` 질문 턴에서는 단일 직접 조회 명령만 허용합니다(체이닝·파이프·서브셸·리다이렉션·래퍼·비허용 실행파일 차단). 상태 변경이나 복합 명령은 `;;` 없이 현재 단계 권장 생각 레벨에서 요청하세요.';
  }

  if (!isStrictReadOnlyQuestionCommand(tokens)) {
    const label = tokens.slice(0, 2).join(' ');
    return `⛔ [GATE] \`;;\` 질문 턴에서는 \`${label}\` 명령을 실행할 수 없습니다. 읽기 전용 조회 외 작업은 \`;;\` 없이 현재 단계 권장 생각 레벨에서 요청하세요.`;
  }

  return null;
}

/**
 * 직전 사용자 입력(`lastUserInput`)이 지정된 사람 게이트 커맨드에 대한 명시적 단독 승인인지 판별한다.
 *
 * @param {unknown} lastUserInput
 * @param {GateCommand} gateCommand
 * @returns {boolean}
 */
export function isExplicitApproval(lastUserInput, gateCommand) {
  return resolveExplicitApproval(lastUserInput) === gateCommand;
}
