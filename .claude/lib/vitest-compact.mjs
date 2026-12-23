// @ts-check
/**
 * 단건 Vitest 실행(`.claude/workflow.mjs`의 `ready-impl`·`qaDocClean`·`check-links`)의
 * 인자 검증·실행·출력 압축 모듈.
 *
 * 통합 검사(`.claude/lib/verify.mjs`)는 `--reporter=json --outputFile=<tmp>`를 쓰고,
 * 시험용 가짜 `pnpm`(`tests/workflow/fixtures/fake-pnpm.mjs`)은 `--outputFile` 유무로
 * 통합 검사와 단건 검사를 구분한다. 따라서 이 모듈은 `--outputFile`을 쓰지 않고
 * `--reporter=dot`과 파이프 캡처로 출력을 압축한다.
 *
 * 계약: `validateVitestArgs`·`runCompactVitest`에 넘기는 테스트 경로는 반드시
 * **POSIX `/` 구분자를 쓰는 저장소 상대 경로(`tests/<영역>/.../*.test.ts`)**여야 한다.
 * Windows 역슬래시(`\`), 드라이브 문자(`:`), `-`로 시작하는 옵션, 셸 메타문자는 모두 차단한다.
 */

import { spawnSync } from 'node:child_process';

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
const SUMMARY_BLOCK_LINE_RE =
  /^\s*(?:(?:Test Files|Tests|Errors|Duration)\s{2,}.+|Start at\s{2,}.+)$/;
const SINGLE_FAILED_FILE_RE = /^1\s+failed\s+\(1\)$/;
const FAILED_BANNER_RE = /^⎯{3,}\s*Failed\s+(Suites|Tests)\s+(\d+)\s*⎯{3,}$/;
const FAIL_ITEM_END_RE = /^⎯{6,}\[(\d+)\/(\d+)\]⎯+$/;
const FAIL_HEADER_RE = /^ FAIL\s+(\S+)(?:\s+(?:>|\[)|$)/;
const STDERR_LOG_PREFIX_RE = /^stderr \| /;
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
 * `pnpm`에 넘길 인자 배열을 만든다. 항상 `--reporter=dot`을 고정 삽입한다.
 *
 * @param {string[]} extraArgs
 * @returns {string[]}
 */
export function buildVitestArgs(extraArgs) {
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
 * 스트림 끝의 최종 요약 블록에서 `Test Files` 요약 값 1개를 추출한다.
 * 테스트 본문이나 콘솔 로그 중간에 출력된 가짜 `Test Files` 줄을 오인하지 않기 위해 맨 끝 블록만 본다.
 *
 * @param {string[]} lines
 * @returns {string | null}
 */
function trailingTestFilesSummary(lines) {
  let i = lines.length - 1;
  while (i >= 0 && lines[i].trim() === '') i--;
  if (i < 0) return null;

  /** @type {string[]} */
  const matches = [];
  while (i >= 0 && SUMMARY_BLOCK_LINE_RE.test(lines[i])) {
    const s = parseSummaryLine(lines[i]);
    if (s !== null && s.key === 'Test Files') {
      matches.push(s.value);
    }
    i--;
  }
  return matches.length === 1 ? matches[0] : null;
}

/**
 * `startIdx`에서 시작하는 Vitest 실패 보고 구간(`Failed Suites` → `Failed Tests`)이
 * `endIdx`의 `[lastCurrent/total]⎯` 구분선으로 정확히 닫히는지 정방향으로 검증·추출한다.
 * 동일 오류 병합 시 연속 `FAIL` 헤더 전부와 `1 <= lastCurrent <= total`을 허용한다.
 *
 * @param {string[]} stderrLines
 * @param {number} startIdx
 * @param {number} endIdx
 * @param {number} total
 * @param {number} lastCurrent
 * @returns {string[] | null}
 */
function parseReportFrom(stderrLines, startIdx, endIdx, total, lastCurrent) {
  let idx = startIdx;
  let sectionOrder = 0;
  let expectedGroup = 1;
  let bannerSum = 0;
  /** @type {string[]} */
  const failPaths = [];

  while (idx <= endIdx) {
    const bannerMatch = FAILED_BANNER_RE.exec(stderrLines[idx].trim());
    if (!bannerMatch) return null;
    const kindOrder = bannerMatch[1] === 'Suites' ? 1 : 2;
    const sectionCount = Number(bannerMatch[2]);
    if (kindOrder <= sectionOrder || !Number.isInteger(sectionCount) || sectionCount <= 0) {
      return null;
    }
    sectionOrder = kindOrder;
    bannerSum += sectionCount;
    if (bannerSum > total) return null;
    idx++;

    // Vitest는 배너 직후 빈 줄 1개를 둔 뒤 FAIL 헤더를 출력한다.
    let blankCount = 0;
    while (idx <= endIdx && stderrLines[idx].trim() === '') {
      blankCount++;
      idx++;
    }
    if (blankCount !== 1 || idx > endIdx || !FAIL_HEADER_RE.test(stderrLines[idx])) {
      return null;
    }

    let sectionGroups = 0;
    while (idx <= endIdx) {
      let headerCount = 0;
      while (idx <= endIdx) {
        const hm = FAIL_HEADER_RE.exec(stderrLines[idx]);
        if (!hm) break;
        failPaths.push(hm[1].replace(/\\/g, '/'));
        headerCount++;
        idx++;
      }
      if (headerCount === 0) return null;
      sectionGroups++;

      let closed = false;
      while (idx <= endIdx) {
        const endMatch = FAIL_ITEM_END_RE.exec(stderrLines[idx].trim());
        if (endMatch && Number(endMatch[1]) === expectedGroup && Number(endMatch[2]) === total) {
          closed = true;
          expectedGroup++;
          idx++;
          break;
        }
        idx++;
      }
      if (!closed) return null;

      if (expectedGroup > lastCurrent) {
        return idx === endIdx + 1 && sectionGroups > 0 ? failPaths : null;
      }

      while (idx <= endIdx && stderrLines[idx].trim() === '') idx++;
      if (idx > endIdx) return null;
      if (FAILED_BANNER_RE.test(stderrLines[idx].trim())) {
        break;
      }
      if (!FAIL_HEADER_RE.test(stderrLines[idx])) {
        return null;
      }
    }
  }

  return null;
}

/**
 * `stderrLines[idx]` 바로 앞의 연속된 비공백 줄 블록 안에 `stderr | ` 로그 헤더가 있는지 확인한다.
 * 콘솔 로그에 찍힌 가짜 배너를 실제 리포터 배너 후보에서 제외하기 위해서다.
 *
 * @param {string[]} stderrLines
 * @param {number} idx
 * @returns {boolean}
 */
function isDirectlyInsideStderrLog(stderrLines, idx) {
  for (let i = idx - 1; i >= 0; i--) {
    const trimmed = stderrLines[i].trim();
    if (trimmed === '') return false;
    if (STDERR_LOG_PREFIX_RE.test(trimmed)) return true;
  }
  return false;
}

/**
 * `stderr` 끝의 실제 Vitest 실패 보고 구간(`Failed Suites/Tests` 배너와 `[i/N]⎯` 구분선)에서
 * 각 실패 항목의 모든 연속 `FAIL <경로>` 헤더를 정방향으로 추출한다.
 * 진단 본문 내부의 중첩 배너는 바깥 보고 구간의 본문으로 소비하고,
 * 동일 오류가 병합된 `[1/2]⎯` 형식도 빠짐없이 검증한다.
 *
 * @param {string[]} stderrLines
 * @returns {string[] | null}
 */
function extractFinalFailPaths(stderrLines) {
  let endIdx = stderrLines.length - 1;
  while (endIdx >= 0 && stderrLines[endIdx].trim() === '') endIdx--;
  if (endIdx < 0) return null;

  const lastEnd = FAIL_ITEM_END_RE.exec(stderrLines[endIdx].trim());
  if (!lastEnd) return null;
  const lastCurrent = Number(lastEnd[1]);
  const total = Number(lastEnd[2]);
  if (
    !Number.isInteger(lastCurrent) ||
    !Number.isInteger(total) ||
    total <= 0 ||
    lastCurrent < 1 ||
    lastCurrent > total
  ) {
    return null;
  }

  for (let i = 0; i < endIdx; i++) {
    if (!FAILED_BANNER_RE.test(stderrLines[i].trim())) continue;
    if (isDirectlyInsideStderrLog(stderrLines, i)) continue;
    const parsed = parseReportFrom(stderrLines, i, endIdx, total, lastCurrent);
    if (parsed !== null) return parsed;
  }

  return null;
}

/**
 * `expectedTarget` 단일 파일 RED 실행 결과를 검증한다.
 * Vitest `filterFiles`의 소문자 부분 문자열(`includes()`) 매칭으로 인한 복수 파일 수집·타 파일 실패를 차단하되,
 * 테스트 콘솔 로그에 섞인 `FAIL`·`Test Files` 문자열은 오인하지 않도록 최종 요약·실패 보고 구간만 검사한다.
 *
 * @param {string[]} stdoutLines
 * @param {string[]} stderrLines
 * @param {string} expectedTarget
 * @returns {string | null}
 */
function detectTargetMismatch(stdoutLines, stderrLines, expectedTarget) {
  const summaryValue =
    trailingTestFilesSummary(stdoutLines) ?? trailingTestFilesSummary(stderrLines);
  if (summaryValue === null || !SINGLE_FAILED_FILE_RE.test(summaryValue)) {
    const got = summaryValue === null ? '요약 없음' : summaryValue;
    return `단일 대상 파일 RED 확인 실패(Test Files 요약이 "1 failed (1)"이 아니다: ${got})`;
  }

  const failPaths = extractFinalFailPaths(stderrLines);
  if (failPaths === null || failPaths.length === 0) {
    return `단일 대상 파일 RED 확인 실패(FAIL 헤더 경로를 찾을 수 없다 — 기대: ${expectedTarget})`;
  }
  const mismatches = [...new Set(failPaths.filter((p) => p !== expectedTarget))];
  if (mismatches.length > 0) {
    return `단일 대상 파일 RED 확인 실패(기대: ${expectedTarget}, 실제 실패: ${mismatches.join(', ')})`;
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
 *   expectedTarget?: string,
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
  expectedTarget,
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

  if (typeof expectedTarget === 'string' && expectedTarget.length > 0) {
    const mismatch = detectTargetMismatch(stdoutLines, stderrLines, expectedTarget);
    if (mismatch !== null) {
      return {
        exitStatus: null,
        notRun: true,
        stream: 'stderr',
        lines: [
          `✗ ${mismatch}`,
          ...collectDiagnosticLines(stdoutLines, stderrLines, maxLines),
          `  다시 돌려 보기: ${rerun}`,
        ],
      };
    }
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
    expectedTarget,
  });
}
