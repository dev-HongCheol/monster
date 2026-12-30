// @ts-check
/**
 * 단건 Vitest 실행(`.claude/workflow.mjs`의 `ready-impl`·`qaDocClean`·`check-links`)의
 * 인자 검증·실행·출력 압축 모듈.
 *
 * 통합 검사(`.claude/lib/verify.mjs`)는 `--reporter=json --outputFile=<tmp>`를 쓰고,
 * 이 모듈은 일반 단건 실행(`expectedTarget` 미지정)에서는 `--reporter=dot`만 쓴다.
 * `ready-impl` 단일 파일 RED 검증(`expectedTarget` 지정)에서는 `--reporter=dot`과 함께
 * 임시 `--reporter=json --outputFile="<tmp>/vitest.json"`을 받아, 콘솔 로그·가짜 배너에 영향받지 않고
 * 구조화된 `testResults` 배열(정확히 1건, 경로 대소문자 정확 일치, `status === 'failed'`)로 검증한다.
 * 시험용 가짜 `pnpm`(`tests/workflow/fixtures/fake-pnpm.mjs`)은 `--outputFile` 유무와 `WF_SHIM_FAIL`
 * 값(`vitest` vs `vitest-red*`)으로 통합 검사와 단건 RED 검증을 구분한다.
 *
 * 계약: `validateVitestArgs`·`runCompactVitest`에 넘기는 테스트 경로는 반드시
 * **POSIX `/` 구분자를 쓰는 저장소 상대 경로(`tests/<영역>/.../*.test.ts`)**여야 한다.
 * Windows 역슬래시(`\`), 드라이브 문자(`:`), `-`로 시작하는 옵션, 셸 메타문자는 모두 차단한다.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** 실패 시 출력할 본문+요약 최대 줄 수(`verify.mjs`의 `DETAIL_LINES`와 동일). */
export const VITEST_DETAIL_LINES = 40;

/**
 * 허용하는 테스트 파일 경로 패턴.
 * `tests/` 아래 영역 폴더가 최소 하나 있고 `.test.ts`로 끝나는 POSIX 상대 경로만 통과한다.
 */
export const SAFE_TEST_PATH_RE = /^tests\/(?:[A-Za-z0-9_-]+\/)+[A-Za-z0-9_.-]+\.test\.ts$/;

/** vitest 출력이 커도 잘리지 않도록 64MiB 버퍼를 둔다(`verify.mjs`와 동일). */
const MAX_BUFFER = 64 * 1024 * 1024;

const ESC = String.fromCharCode(0x1b);
const BEL = String.fromCharCode(0x07);
const ANSI_CSI_RE = new RegExp(`${ESC}\\[[0-9;?]*[ -/]*[@-~]`, 'g');
const ANSI_OSC_RE = new RegExp(`${ESC}\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)`, 'g');

const SUMMARY_LINE_RE = /^\s*(Test Files|Tests|Errors|Duration)\s{2,}(.+)$/;
const RUN_BANNER_RE = /^RUN\s+v\d+\.\d+/;
const START_AT_RE = /^Start at\s{2,}/;
const UNICODE_RULE_RE = /^[⎯─━═]{6,}$/;
const VITEST_EXECUTION_SIGNAL_RE =
  /(?:^|\n)\s*(?:(?:Test Files|Tests)\s{2,}\d+\s+failed\b|FAIL\s+|⎯+\s*Failed\s+(?:Tests|Suites)\b)/;
const VITEST_NON_FAIL_RUN_RE =
  /(?:^|\n)\s*(?:Test Files|Tests)\s{2,}\d+\s+(?:passed|skipped|todo)\b/;
const SAFE_UNQUOTED_POSIX_RE = /^[A-Za-z0-9_./-]+$/;
const POWERSHELL_SINGLE_QUOTE_RE = /['\u2018\u2019\u201a\u201b]/g;

/**
 * @typedef {{ status: number | null, stdout?: string | null, stderr?: string | null, error?: Error }} SpawnResult
 * @typedef {(cmd: string, args: string[], opts: { cwd: string, encoding: 'utf8', shell: boolean, maxBuffer: number, env: NodeJS.ProcessEnv }) => SpawnResult} CompactSpawn
 * @typedef {{ exitStatus: number | null, notRun: boolean, stream: 'stdout' | 'stderr', lines: string[] }} CompactVitestResult
 */

const DEFAULT_SPAWN = /** @type {CompactSpawn} */ (/** @type {unknown} */ (spawnSync));

/**
 * ANSI CSI·OSC 이스케이프 시퀀스를 걷어내고 줄바꿈을 LF(`\n`)로 통일한다.
 *
 * @param {string} text
 * @returns {string}
 */
export function stripAnsi(text) {
  return String(text ?? '')
    .replace(ANSI_OSC_RE, '')
    .replace(ANSI_CSI_RE, '')
    .replace(/\r\n?/g, '\n');
}

/**
 * 단건 Vitest 인자가 안전한 POSIX 테스트 파일 경로 목록인지 검증한다.
 * `shell: true` 호출 전에 경로 순회(`..`), Windows `\`, 드라이브 `:`, 임의 플래그(`--config` 등),
 * 셸 메타문자를 한 번에 차단한다.
 *
 * @param {string[]} extraArgs
 * @returns {{ ok: true } | { ok: false, invalidArg: string | null, reason: string }}
 */
export function validateVitestArgs(extraArgs) {
  if (!Array.isArray(extraArgs) || extraArgs.length === 0) {
    return { ok: false, invalidArg: null, reason: '실행할 테스트 파일 경로가 비어 있다.' };
  }
  for (const arg of extraArgs) {
    if (typeof arg !== 'string' || !SAFE_TEST_PATH_RE.test(arg)) {
      return {
        ok: false,
        invalidArg: typeof arg === 'string' ? arg : String(arg),
        reason: `허용되지 않는 테스트 경로다(POSIX 상대 경로 tests/<영역>/.../*.test.ts만 가능): ${String(arg)}`,
      };
    }
    const segments = arg.split('/');
    if (segments.some((s) => s === '' || s === '.' || s === '..')) {
      return {
        ok: false,
        invalidArg: arg,
        reason: `경로 순회 또는 빈 경로 구간은 허용되지 않는다: ${arg}`,
      };
    }
  }
  return { ok: true };
}

/**
 * `pnpm`에 넘길 인자 배열을 만든다. 항상 `--reporter=dot`을 고정 삽입하며,
 * `outputFile`이 주어지면 단일 파일 RED 결과 검증용 JSON 리포터 출력을 추가한다.
 *
 * @param {string[]} extraArgs
 * @param {string | null} [outputFile]
 * @returns {string[]}
 */
export function buildVitestArgs(extraArgs, outputFile = null) {
  if (outputFile) {
    return [
      'exec',
      'vitest',
      'run',
      '--reporter=dot',
      '--reporter=json',
      `--outputFile="${outputFile}"`,
      ...extraArgs,
    ];
  }
  return ['exec', 'vitest', 'run', '--reporter=dot', ...extraArgs];
}

/**
 * POSIX 셸 환경변수 값에 안전하지 않은 문자가 있으면 단일 따옴표로 감싼다.
 *
 * @param {string} value
 * @returns {string}
 */
function quotePosixEnvValue(value) {
  return SAFE_UNQUOTED_POSIX_RE.test(value) ? value : `'${value.replace(/'/g, "'\\''")}'`;
}

/**
 * 실패 시 사용자가 직접 다시 실행할 명령 안내를 만든다.
 * `WF_QA_DOC`이 주어졌으면 함께 표시해 `describe.runIf(WF_QA_DOC)`가 건너뛰어지는 실수를 막는다.
 *
 * @param {string[]} extraArgs
 * @param {Record<string, string | undefined>} [env]
 * @returns {string}
 */
function buildRerunCommand(extraArgs, env) {
  const base = `pnpm exec vitest run ${extraArgs.join(' ')} --reporter=dot`.trim();
  const qaDoc = env?.WF_QA_DOC;
  if (!qaDoc) return base;
  const posixVal = quotePosixEnvValue(qaDoc);
  const psVal = qaDoc.replace(POWERSHELL_SINGLE_QUOTE_RE, '$&$&');
  return `WF_QA_DOC=${posixVal} ${base} (PowerShell: $env:WF_QA_DOC='${psVal}'; ${base})`;
}

/**
 * `stdout`에서 Vitest dot 리포터의 진행 점 전용 줄인지 판별한다.
 * `stderr`에는 호출하지 않아 diff의 `- x`, `---` 같은 본문 줄을 건드리지 않는다.
 *
 * @param {string} trimmed
 * @returns {boolean}
 */
function isStdoutDotLine(trimmed) {
  if (!/[.·×✓✔]/.test(trimmed)) return false;
  return /^[.·×✓✔\s]+$/.test(trimmed) || /^[.·×✓✔x-]+$/.test(trimmed);
}

/**
 * 요약 줄(`Test Files`, `Tests`, `Errors`, `Duration`)을 추출한다.
 *
 * @param {string} line
 * @returns {{ key: string, value: string } | null}
 */
function parseSummaryLine(line) {
  const m = SUMMARY_LINE_RE.exec(line);
  if (!m) return null;
  return { key: m[1], value: m[2].trim() };
}

/**
 * 미실행 오류 스트림에서 빈 줄과 `RUN v...` 배너를 건너뛰고 원인을 보여 주는 첫 1~2줄을 뽑는다.
 *
 * @param {string} stderr
 * @param {string} stdout
 * @returns {string}
 */
function firstDiagnosticSnippet(stderr, stdout) {
  /** @param {string} text */
  const pick = (text) =>
    text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l !== '' && !RUN_BANNER_RE.test(l) && !UNICODE_RULE_RE.test(l))
      .slice(0, 2)
      .join(' / ');
  return (pick(stderr) || pick(stdout)).slice(0, 200);
}

/**
 * 실행기 자체의 실행 실패(`ENOENT`·`ENOBUFS`·셸 미발견·시그널 중단) 및
 * 테스트 단언 실패 없는 비-0 종료(수집 전 크래시·처리되지 않은 비동기 오류)를 판정한다.
 *
 * @param {{ status: number | null, stdout: string, stderr: string, error?: Error }} r
 * @param {string} rerun
 * @returns {{ message: string, includeDiagnostics: boolean } | null}
 */
function detectNotRunReason(r, rerun) {
  const code = /** @type {{ code?: string } | undefined} */ (r.error)?.code;
  const firstErr = firstDiagnosticSnippet(r.stderr, '');
  const noShell = !r.error && r.stdout.trim() === '' && (r.status === 9009 || r.status === 127);

  if (code === 'ENOENT' || noShell) {
    const tail = firstErr ? `: ${firstErr}` : '';
    return {
      message: `실행기 \`vitest\`를 실행할 수 없다(\`pnpm\` 경로 확인)${tail}`,
      includeDiagnostics: false,
    };
  }
  if (code === 'ENOBUFS') {
    return {
      message: `출력이 너무 커서 잘렸다 — \`${rerun}\`으로 직접 확인한다`,
      includeDiagnostics: false,
    };
  }
  if (r.error) {
    return {
      message: `실행기 \`vitest\` 실행 오류: ${r.error.message}`,
      includeDiagnostics: false,
    };
  }
  if (r.status === null) {
    return {
      message: `실행기 \`vitest\`가 종료 코드 없이 중단되었다 — \`${rerun}\`으로 직접 확인한다`,
      includeDiagnostics: false,
    };
  }
  // Windows `shell: true`에서 없는 명령이나 `pnpm exec` 미설치 오류도 종료 코드 `1`로 끝난다.
  // 또한 Vitest가 테스트 파일을 찾지 못하거나 설정 오류·처리되지 않은 비동기 오류로 중단된 경우에도
  // 실패한 테스트 없이 종료 코드 `1`을 반환하므로, 실제 테스트/스위트 실패 신호가 없으면 차단한다.
  if (
    r.status !== 0 &&
    !VITEST_EXECUTION_SIGNAL_RE.test(r.stdout) &&
    !VITEST_EXECUTION_SIGNAL_RE.test(r.stderr)
  ) {
    if (VITEST_NON_FAIL_RUN_RE.test(r.stdout) || VITEST_NON_FAIL_RUN_RE.test(r.stderr)) {
      return {
        message: `테스트 실패 없이 실행기 오류가 발생했다(exit=${r.status})`,
        includeDiagnostics: true,
      };
    }
    const snippet = firstDiagnosticSnippet(r.stderr, r.stdout);
    const tail = snippet ? `: ${snippet}` : '';
    return {
      message: `실행기 \`vitest\`가 테스트를 시작하지 못하고 종료했다(exit=${r.status})${tail}`,
      includeDiagnostics: false,
    };
  }
  return null;
}

/**
 * 실패·비동기 오류 시 `stderr` 본문과 `stdout` 잔여 본문을 합쳐 최대 `maxLines` 줄로 압축하고,
 * 요약 줄(`Test Files`·`Tests`·`Errors`·`Duration`)은 절단 뒤에도 보존한다.
 *
 * @param {string[]} stdoutLines
 * @param {string[]} stderrLines
 * @param {number} maxLines
 * @returns {string[]}
 */
function collectDiagnosticLines(stdoutLines, stderrLines, maxLines) {
  // 실패 시 Vitest 3.x `--reporter=dot`은 FAIL·단언 본문을 stderr로, 요약을 stdout으로 보낸다.
  // 따라서 stderr 본문을 먼저 두고 stdout의 잔여 비노이즈 줄을 뒤에 붙인다.
  // stdout에 요약 줄이 비어 있으면 stderr에서 요약 줄을 분리해 40줄 절단 뒤에도 보존한다.
  /** @type {string[]} */
  const tailSummary = [];
  /** @type {string[]} */
  const stdoutBody = [];
  for (const raw of stdoutLines) {
    const trimmed = raw.trim();
    if (trimmed === '') continue;
    if (parseSummaryLine(raw)) {
      tailSummary.push(raw.trimEnd());
      continue;
    }
    if (
      RUN_BANNER_RE.test(trimmed) ||
      START_AT_RE.test(trimmed) ||
      UNICODE_RULE_RE.test(trimmed) ||
      isStdoutDotLine(trimmed)
    ) {
      continue;
    }
    stdoutBody.push(raw.trimEnd());
  }

  const extractSummaryFromStderr = tailSummary.length === 0;
  /** @type {string[]} */
  const stderrBody = [];
  for (const raw of stderrLines) {
    const trimmed = raw.trim();
    if (trimmed === '' || UNICODE_RULE_RE.test(trimmed)) continue;
    if (extractSummaryFromStderr && parseSummaryLine(raw)) {
      tailSummary.push(raw.trimEnd());
      continue;
    }
    stderrBody.push(raw.trimEnd());
  }

  const body = [...stderrBody, ...stdoutBody];
  const bodyBudget = Math.max(1, maxLines - tailSummary.length);
  /** @type {string[]} */
  const lines = [];
  if (body.length > bodyBudget) {
    lines.push(...body.slice(0, bodyBudget));
    lines.push(`…${body.length - bodyBudget}줄 생략`);
  } else {
    lines.push(...body);
  }
  lines.push(...tailSummary);
  return lines;
}

/**
 * 심볼릭 링크를 해소한 실경로를 반환한다. 존재하지 않는 경로 등은 `null`.
 *
 * @param {string} target
 * @returns {string | null}
 */
function tryRealpath(target) {
  try {
    return fs.realpathSync.native(target);
  } catch {
    return null;
  }
}

/**
 * `root` 기준 `entryName`의 POSIX 상대 경로를 대소문자를 보존해 구한다.
 * 루트 외부 경로이거나 플랫폼 prefix가 맞지 않으면 `null`을 반환한다.
 *
 * @param {string} root
 * @param {string} entryName
 * @returns {string | null}
 */
function toPosixRelativeFromRoot(root, entryName) {
  const normalized = entryName.replace(/\\/g, '/');
  if (!path.isAbsolute(entryName) && !/^[A-Za-z]:\//.test(normalized)) {
    return normalized;
  }
  /**
   * @param {string} base
   * @param {string} target
   * @returns {string | null}
   */
  const matchRelative = (base, target) => {
    const prefix = base.endsWith(path.sep) ? base : base + path.sep;
    const matches =
      process.platform === 'win32'
        ? target.toLowerCase().startsWith(prefix.toLowerCase())
        : target.startsWith(prefix);
    return matches ? target.slice(prefix.length).split(path.sep).join('/') : null;
  };
  const resolvedRoot = path.resolve(root);
  const resolvedEntry = path.resolve(entryName);
  const direct = matchRelative(resolvedRoot, resolvedEntry);
  if (direct !== null) return direct;
  // macOS의 `/var`→`/private/var` 같은 상위 심볼릭 링크로 `root`와 `item.name`의 표기가 갈리는 경우를 맞춘다.
  // `entryName` 자체에 `realpath`를 쓰면 APFS·NTFS에서 파일명 대소문자가 정규화되고 외부 파일 링크가 통과하므로,
  // 먼저 `realRoot`만 대조하고 반대 방향은 상위 디렉터리 별칭이 `realRoot`와 일치할 때만 원본 `entryName` 접미사를 보존한다.
  const realRoot = tryRealpath(resolvedRoot);
  if (!realRoot) return null;
  const againstRealRoot = matchRelative(realRoot, resolvedEntry);
  if (againstRealRoot !== null) return againstRealRoot;
  /** @param {string} p */
  const normCmp = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const realRootCmp = normCmp(realRoot);
  let cursor = path.dirname(resolvedEntry);
  while (true) {
    const realCursor = tryRealpath(cursor);
    if (realCursor && normCmp(realCursor) === realRootCmp) {
      return matchRelative(cursor, resolvedEntry);
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return null;
}

/**
 * Vitest JSON 리포터 결과를 검증해 정확히 `expectedTarget` 1개 파일만 수집·실패했는지 확인한다.
 * 텍스트 스트림(`stdout`·`stderr`)의 가짜 배너·콘솔 로그와 완전히 독립된 구조화 판정이다.
 *
 * @param {{ report: unknown; root: string; expectedTarget: string }} input
 * @returns {string | null}
 */
export function validateJsonRedReport({ report, root, expectedTarget }) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    return `단일 대상 파일 RED 확인 실패(JSON 결과 형식 오류 — 기대: ${expectedTarget})`;
  }
  const rec = /** @type {Record<string, unknown>} */ (report);
  const testResults = rec.testResults;
  if (!Array.isArray(testResults)) {
    return `단일 대상 파일 RED 확인 실패(testResults 배열 누락 — 기대: ${expectedTarget})`;
  }
  if (testResults.length !== 1) {
    return `단일 대상 파일 RED 확인 실패(수집 파일 수가 1개가 아니다: ${testResults.length}개)`;
  }
  const entry = testResults[0];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return `단일 대상 파일 RED 확인 실패(testResults[0] 형식 오류 — 기대: ${expectedTarget})`;
  }
  const item = /** @type {Record<string, unknown>} */ (entry);
  if (typeof item.name !== 'string') {
    return `단일 대상 파일 RED 확인 실패(결과 파일 경로 누락 — 기대: ${expectedTarget})`;
  }
  const actualRel = toPosixRelativeFromRoot(root, item.name);
  if (actualRel !== expectedTarget) {
    return `단일 대상 파일 RED 확인 실패(기대: ${expectedTarget}, 실제: ${actualRel ?? item.name})`;
  }
  if (rec.success !== false || item.status !== 'failed') {
    return `단일 대상 파일 RED 확인 실패(파일 상태가 failed가 아니다: ${String(item.status)})`;
  }
  return null;
}

/**
 * Vitest 실행 결과를 압축된 출력 줄과 종료 상태로 정리한다.
 *
 * @param {{
 *   status: number | null,
 *   stdout?: string | null,
 *   stderr?: string | null,
 *   error?: Error,
 *   extraArgs: string[],
 *   env?: Record<string, string | undefined>,
 *   maxLines?: number,
 * }} input
 * @returns {CompactVitestResult}
 */
export function formatCompactVitest({
  status,
  stdout = '',
  stderr = '',
  error,
  extraArgs,
  env,
  maxLines = VITEST_DETAIL_LINES,
}) {
  const cleanStdout = stripAnsi(stdout ?? '');
  const cleanStderr = stripAnsi(stderr ?? '');
  const rerun = buildRerunCommand(extraArgs, env);
  const stdoutLines = cleanStdout.split('\n');
  const stderrLines = cleanStderr.split('\n');

  const notRun = detectNotRunReason(
    { status, stdout: cleanStdout, stderr: cleanStderr, error },
    rerun,
  );
  if (notRun !== null) {
    const lines = notRun.includeDiagnostics
      ? [
          `✗ ${notRun.message}`,
          ...collectDiagnosticLines(stdoutLines, stderrLines, maxLines),
          `  다시 돌려 보기: ${rerun}`,
        ]
      : [`✗ ${notRun.message}`, `  다시 돌려 보기: ${rerun}`];
    return {
      exitStatus: null,
      notRun: true,
      stream: 'stderr',
      lines,
    };
  }

  if (status === 0) {
    /** @type {string[]} */
    const parts = [];
    for (const raw of stdoutLines) {
      const s = parseSummaryLine(raw);
      if (!s) continue;
      if (s.key === 'Test Files' || s.key === 'Tests') {
        parts.push(`${s.key} ${s.value}`);
      } else if (s.key === 'Duration') {
        const shortDur = s.value.replace(/\s*\([^)]*\)\s*$/, '').trim();
        parts.push(`Duration ${shortDur}`);
      }
    }
    return {
      exitStatus: 0,
      notRun: false,
      stream: 'stdout',
      lines: parts.length > 0 ? [`  vitest: 통과 · ${parts.join(' · ')}`] : [],
    };
  }

  return {
    exitStatus: status,
    notRun: false,
    stream: 'stderr',
    lines: [
      ...collectDiagnosticLines(stdoutLines, stderrLines, maxLines),
      `  다시 돌려 보기: ${rerun}`,
    ],
  };
}

/**
 * 단건 Vitest를 안전하게 실행하고 압축된 결과를 반환한다.
 * 인자 검증에 실패하면 `spawn`을 호출하지 않고 `notRun`을 돌려준다.
 * `expectedTarget`이 주어지면 임시 JSON 결과 파일을 추가로 받아 단일 대상 실패를 구조적으로 검증한다.
 *
 * @param {{
 *   root: string,
 *   extraArgs: string[],
 *   env?: Record<string, string | undefined>,
 *   spawn?: CompactSpawn,
 *   maxLines?: number,
 *   expectedTarget?: string,
 * }} opts
 * @returns {CompactVitestResult}
 */
export function runCompactVitest({
  root,
  extraArgs,
  env = {},
  spawn = DEFAULT_SPAWN,
  maxLines = VITEST_DETAIL_LINES,
  expectedTarget,
}) {
  const check = validateVitestArgs(extraArgs);
  if (!check.ok) {
    return {
      exitStatus: null,
      notRun: true,
      stream: 'stderr',
      lines: [`✗ ${check.reason}`],
    };
  }

  const useJson = typeof expectedTarget === 'string' && expectedTarget.length > 0;
  if (!useJson) {
    const r = spawn('pnpm', buildVitestArgs(extraArgs), {
      cwd: root,
      encoding: 'utf8',
      shell: true,
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, ...env, NO_COLOR: '1', FORCE_COLOR: '0' },
    });
    return formatCompactVitest({
      status: r.status,
      stdout: r.stdout,
      stderr: r.stderr,
      error: r.error,
      extraArgs,
      env,
      maxLines,
    });
  }

  const tmpRoot = os.tmpdir();
  // 명령줄을 셸로 돌리므로(`shell: true`) 큰따옴표 안에서도 셸이 푸는 문자가 있으면 거부한다.
  if (/["$`%]/.test(tmpRoot)) {
    return {
      exitStatus: null,
      notRun: true,
      stream: 'stderr',
      lines: [
        `✗ 임시 폴더 경로에 셸이 푸는 글자(따옴표 · $ · 백틱 · %)가 들어 있어 RED 검증을 실행할 수 없다: ${tmpRoot}`,
      ],
    };
  }

  const dir = fs.mkdtempSync(path.join(tmpRoot, 'wf-red-'));
  const outputFile = path.join(dir, 'vitest.json');
  try {
    const r = spawn('pnpm', buildVitestArgs(extraArgs, outputFile), {
      cwd: root,
      encoding: 'utf8',
      shell: true,
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, ...env, NO_COLOR: '1', FORCE_COLOR: '0' },
    });
    const formatted = formatCompactVitest({
      status: r.status,
      stdout: r.stdout,
      stderr: r.stderr,
      error: r.error,
      extraArgs,
      env,
      maxLines,
    });
    if (formatted.notRun || formatted.exitStatus === 0) {
      return formatted;
    }

    /** @type {unknown} */
    let report;
    try {
      const raw = fs.readFileSync(outputFile, 'utf8');
      report = JSON.parse(raw);
    } catch {
      return {
        exitStatus: null,
        notRun: true,
        stream: 'stderr',
        lines: [
          `✗ 단일 대상 파일 RED 확인 실패(JSON 결과 파일을 읽을 수 없다 — 기대: ${expectedTarget})`,
          ...formatted.lines,
        ],
      };
    }

    const mismatch = validateJsonRedReport({ report, root, expectedTarget });
    if (mismatch !== null) {
      return {
        exitStatus: null,
        notRun: true,
        stream: 'stderr',
        lines: [`✗ ${mismatch}`, ...formatted.lines],
      };
    }
    return formatted;
  } finally {
    // Windows에서는 Defender가 새 파일을 읽는 동안 EBUSY/EPERM이 날 수 있다.
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {}
  }
}
