/**
 * Phase 1c (`feat/wf-reviewer-and-ops`) 회귀 테스트.
 *
 * 1. `.claude/lib/reviewer.mjs` 순수 단위 테스트 (인자 파싱·상태 반영·한 줄 포맷·제어문자 차단)
 * 2. `.claude/lib/vitest-compact.mjs` 순수 단위 테스트 (경로 화이트리스트·스트림 결합·노이즈 필터·40줄 절단·notRun)
 * 3. `.claude/workflow.mjs` 샌드박스 E2E (`set-reviewer`, `status`, `start-verification`, `ready-impl`, `check-links`, `check-qa`)
 * 4. 운영 정본 3종(`ops-environment.md`·`ops-skill-routing.md`·`ops-gbrain.md`) 및 `GEMINI.md`·`workflow/README.md` 실물 정합성
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyReviewerAction,
  formatReviewerLine,
  MAX_FALLBACK_REASON_LENGTH,
  parseSetReviewerArgs,
  SET_REVIEWER_PHASES,
  VALID_REVIEWERS,
} from '../../.claude/lib/reviewer.mjs';
import {
  buildVitestArgs,
  formatCompactVitest,
  runCompactVitest,
  stripAnsi,
  VITEST_DETAIL_LINES,
  validateVitestArgs,
} from '../../.claude/lib/vitest-compact.mjs';
import { cleanupSandboxes, makeRepo, runWf, type SandboxState } from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

afterEach(cleanupSandboxes);

function statePath(repo: string): string {
  return path.join(repo, '.claude', 'workflow-state.json');
}

function stateOf(repo: string): SandboxState {
  return JSON.parse(fs.readFileSync(statePath(repo), 'utf8'));
}

function patchState(repo: string, patch: Record<string, unknown>): void {
  const cur = stateOf(repo);
  fs.writeFileSync(statePath(repo), `${JSON.stringify({ ...cur, ...patch }, null, 2)}\n`);
}

function writeFileRel(repo: string, rel: string, content = ''): void {
  const full = path.join(repo, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function lastLine(text: string): string {
  const lines = text.trimEnd().split(/\r?\n/);
  return lines[lines.length - 1] ?? '';
}

function expandGeminiIncludes(markdown: string, baseDir: string): string {
  return markdown.replace(/@\[[^\]]*\]\(([^)]+)\)/g, (_match, rel: string) => {
    const target = path.resolve(baseDir, rel);
    return fs.readFileSync(target, 'utf8');
  });
}

// ---------------------------------------------------------------------------
// 1. reviewer.mjs 단위 테스트
// ---------------------------------------------------------------------------

describe('reviewer.mjs — parseSetReviewerArgs', () => {
  it('허용 리뷰어 목록과 허용 단계 집합이 계획과 일치한다', () => {
    expect([...VALID_REVIEWERS]).toEqual(['gpt', 'gemini']);
    expect([...SET_REVIEWER_PHASES]).toEqual([
      'planning',
      'qa-setup',
      'implementation',
      'verification',
    ]);
    expect(MAX_FALLBACK_REASON_LENGTH).toBe(200);
  });

  it('gpt·gemini 단독 지정과 --fallback 단일 인자, --clear를 파싱한다', () => {
    expect(parseSetReviewerArgs(['gpt'])).toEqual({
      ok: true,
      action: { kind: 'set', reviewer: 'gpt', fallbackReason: null },
    });
    expect(parseSetReviewerArgs(['gemini'])).toEqual({
      ok: true,
      action: { kind: 'set', reviewer: 'gemini', fallbackReason: null },
    });
    expect(parseSetReviewerArgs(['gemini', '--fallback', '  할당량 소진  '])).toEqual({
      ok: true,
      action: { kind: 'set', reviewer: 'gemini', fallbackReason: '할당량 소진' },
    });
    expect(parseSetReviewerArgs(['--clear'])).toEqual({
      ok: true,
      action: { kind: 'clear' },
    });
  });

  it('인자 누락·미지원 리뷰어·대문자·여분 인자·순서 오류를 거부한다', () => {
    const badCases: string[][] = [
      [],
      ['claude'],
      ['GPT'],
      ['Gemini'],
      ['--clear', 'extra'],
      ['gpt', 'extra'],
      ['gpt', '--fallback'],
      ['gpt', '--fallback', '할당량', '소진'],
      ['--fallback', '할당량 소진', 'gemini'],
      ['gemini', '--fallback=할당량 소진'],
      ['gemini', '--unknown', 'x'],
    ];
    for (const args of badCases) {
      const r = parseSetReviewerArgs(args);
      expect(r.ok, `args=${JSON.stringify(args)}`).toBe(false);
    }
  });

  it('--fallback 사유의 공백·개행·C0 제어문자·200자 초과를 거부한다', () => {
    expect(parseSetReviewerArgs(['gemini', '--fallback', '']).ok).toBe(false);
    expect(parseSetReviewerArgs(['gemini', '--fallback', '   \t  ']).ok).toBe(false);
    expect(parseSetReviewerArgs(['gemini', '--fallback', '줄바꿈\n주입']).ok).toBe(false);
    expect(parseSetReviewerArgs(['gemini', '--fallback', '캐리지\r리턴']).ok).toBe(false);
    expect(parseSetReviewerArgs(['gemini', '--fallback', '널\x00문자']).ok).toBe(false);
    expect(parseSetReviewerArgs(['gemini', '--fallback', '삭제\x7f문자']).ok).toBe(false);
    expect(
      parseSetReviewerArgs(['gemini', '--fallback', '가'.repeat(MAX_FALLBACK_REASON_LENGTH + 1)])
        .ok,
    ).toBe(false);
    expect(
      parseSetReviewerArgs(['gemini', '--fallback', '가'.repeat(MAX_FALLBACK_REASON_LENGTH)]).ok,
    ).toBe(true);
  });
});

describe('reviewer.mjs — applyReviewerAction & formatReviewerLine', () => {
  it('최초 설정·폴백 포함 설정·폴백 없는 재설정(사유 삭제)·clear를 처리한다', () => {
    const s: Record<string, unknown> = { feature: 'demo', phase: 'planning' };

    applyReviewerAction(s, { kind: 'set', reviewer: 'gpt', fallbackReason: null });
    expect(s.reviewer).toBe('gpt');
    expect('reviewer_fallback_reason' in s).toBe(false);

    applyReviewerAction(s, { kind: 'set', reviewer: 'gemini', fallbackReason: '할당량 소진' });
    expect(s.reviewer).toBe('gemini');
    expect(s.reviewer_fallback_reason).toBe('할당량 소진');

    applyReviewerAction(s, { kind: 'set', reviewer: 'gpt', fallbackReason: null });
    expect(s.reviewer).toBe('gpt');
    expect('reviewer_fallback_reason' in s).toBe(false);

    applyReviewerAction(s, { kind: 'clear' });
    expect('reviewer' in s).toBe(false);
    expect('reviewer_fallback_reason' in s).toBe(false);
  });

  it('상태 값에 따라 안전한 한 줄을 반환하고 손상 값·제어문자를 방어한다', () => {
    expect(formatReviewerLine({})).toBe('리뷰어: 미지정');
    expect(formatReviewerLine({ reviewer: null })).toBe('리뷰어: 미지정');
    expect(formatReviewerLine({ reviewer: 'gpt' })).toBe('리뷰어: gpt');
    expect(
      formatReviewerLine({ reviewer: 'gemini', reviewer_fallback_reason: '할당량 소진' }),
    ).toBe('리뷰어: gemini (폴백: 할당량 소진)');
    expect(formatReviewerLine({ reviewer: 'gemini', reviewer_fallback_reason: 123 })).toBe(
      '리뷰어: gemini',
    );
    expect(formatReviewerLine({ reviewer: 'gemini', reviewer_fallback_reason: '   ' })).toBe(
      '리뷰어: gemini',
    );
    expect(
      formatReviewerLine({ reviewer: 'gemini', reviewer_fallback_reason: '오류\n다음줄\r\t끝' }),
    ).toBe('리뷰어: gemini (폴백: 오류 다음줄 끝)');
    expect(formatReviewerLine({ reviewer: 'claude\n[injected]' })).toBe(
      '리뷰어: 미지정 (알 수 없는 값)',
    );
  });
});

// ---------------------------------------------------------------------------
// 2. vitest-compact.mjs 단위 테스트
// ---------------------------------------------------------------------------

describe('vitest-compact.mjs — 경로 검증 및 인자 구성', () => {
  it('정상 POSIX 테스트 경로를 통과시키고 --reporter=dot을 고정 삽입한다', () => {
    const valid = [
      ['tests/logic/DocLinks.test.ts'],
      ['tests/workflow/DocsHygiene.test.ts'],
      ['tests/workflow/sub/My_Feature-1.test.ts'],
    ];
    for (const args of valid) {
      expect(validateVitestArgs(args), JSON.stringify(args)).toEqual({ ok: true });
    }
    expect(buildVitestArgs(['tests/logic/DocLinks.test.ts'])).toEqual([
      'exec',
      'vitest',
      'run',
      '--reporter=dot',
      'tests/logic/DocLinks.test.ts',
    ]);
  });

  it('빈 배열·경로 순회·Windows 역슬래시·외부 경로·임의 옵션·셸 메타문자를 차단한다', () => {
    const invalidCases: string[][] = [
      [],
      ['tests/../evil.test.ts'],
      ['../evil.test.ts'],
      ['tests/./DocLinks.test.ts'],
      ['tests//DocLinks.test.ts'],
      ['tests\\logic\\DocLinks.test.ts'],
      ['C:/work/tests/logic/DocLinks.test.ts'],
      ['game/assets/Foo.test.ts'],
      ['tests/logic/NotATest.ts'],
      ['--config=evil.ts', 'tests/logic/DocLinks.test.ts'],
      ['--reporter=json', 'tests/logic/DocLinks.test.ts'],
      ['--setupFiles=evil.js', 'tests/logic/DocLinks.test.ts'],
      ['tests/logic/Demo$evil.test.ts'],
      ['tests/logic/Demo;calc.test.ts'],
      ['tests/logic/Demo&calc.test.ts'],
      ['tests/logic/Demo|calc.test.ts'],
      ['tests/logic/Demo`id`.test.ts'],
      ['tests/logic/Demo%TEMP%.test.ts'],
      ['tests/logic/Demo^x.test.ts'],
      ['tests/logic/Demo!x.test.ts'],
      ['tests/logic/Demo space.test.ts'],
      ['tests/logic/Demo\n.test.ts'],
    ];
    for (const args of invalidCases) {
      expect(validateVitestArgs(args).ok, `args=${JSON.stringify(args)}`).toBe(false);
    }
  });

  it('유효하지 않은 인자면 spawn을 호출하지 않고 notRun으로 차단한다', () => {
    let called = false;
    const res = runCompactVitest({
      root: ROOT,
      extraArgs: ['--config=evil.ts'],
      spawn: () => {
        called = true;
        return { status: 0, stdout: '', stderr: '' };
      },
    });
    expect(called).toBe(false);
    expect(res.notRun).toBe(true);
    expect(res.exitStatus).toBeNull();
    expect(res.stream).toBe('stderr');
  });
});

describe('vitest-compact.mjs — 출력 압축 및 스트림 결합', () => {
  it('ANSI CSI/OSC 시퀀스를 제거하고 개행을 정규화한다', () => {
    const cleaned = stripAnsi('\x1b[32mPASS\x1b[39m\r\n\x1b]0;title\x07line2\rline3');
    expect(cleaned).toBe('PASS\nline2\nline3');
  });

  it('통과 시 요약 줄을 1줄로 압축하고, 빈 stdout은 출력하지 않는다', () => {
    const passed = formatCompactVitest({
      status: 0,
      stdout: [
        '',
        ' \x1b[7m RUN \x1b[27m v3.2.4 F:/work/monster',
        '',
        '······',
        '',
        ' Test Files  1 passed (1)',
        '      Tests  42 passed (42)',
        '   Start at  04:30:00',
        '   Duration  1.23s (transform 100ms, setup 0ms, collect 200ms)',
      ].join('\n'),
      stderr: '',
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(passed.exitStatus).toBe(0);
    expect(passed.notRun).toBe(false);
    expect(passed.stream).toBe('stdout');
    expect(passed.lines).toEqual([
      '  vitest: 통과 · Test Files 1 passed (1) · Tests 42 passed (42) · Duration 1.23s',
    ]);

    const empty = formatCompactVitest({
      status: 0,
      stdout: '',
      stderr: '',
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(empty.lines).toEqual([]);
  });

  it('실패 시 stderr 본문을 우선 배치하고 diff 줄(- x, ---, - ---, ------)과 깨진 링크를 보존한다', () => {
    const failed = formatCompactVitest({
      status: 1,
      stdout: [
        ' RUN  v3.2.4 F:/work/monster',
        '··×··',
        ' Test Files  1 failed (1)',
        '      Tests  1 failed | 4 passed (5)',
        '   Start at  04:30:01',
        '   Duration  0.95s',
      ].join('\n'),
      stderr: [
        '⎯⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯⎯',
        ' FAIL  tests/logic/DocLinks.test.ts > 깨진 링크 없음',
        'AssertionError: expected ...',
        '- x',
        '- s',
        '---',
        '- ---',
        '------',
        'docs/a.md:10 → b.md (missing-file)',
        '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯',
      ].join('\n'),
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });

    expect(failed.exitStatus).toBe(1);
    expect(failed.notRun).toBe(false);
    expect(failed.stream).toBe('stderr');
    const joined = failed.lines.join('\n');
    expect(joined).toContain('FAIL  tests/logic/DocLinks.test.ts');
    expect(joined).toContain('- x');
    expect(joined).toContain('- s');
    expect(joined).toContain('\n---\n');
    expect(joined).toContain('- ---');
    expect(joined).toContain('------');
    expect(joined).toContain('docs/a.md:10 → b.md (missing-file)');
    expect(joined).not.toContain('RUN  v3.2.4');
    expect(joined).not.toContain('··×··');
    expect(joined).not.toContain('Start at');
    expect(joined).toContain('Test Files  1 failed (1)');
    expect(joined).toContain(
      '다시 돌려 보기: pnpm exec vitest run tests/logic/DocLinks.test.ts --reporter=dot',
    );
  });

  it('실패 출력이 상한(40줄)을 넘으면 생략 안내와 하단 요약 줄을 함께 보존한다', () => {
    const manyErrors = Array.from(
      { length: VITEST_DETAIL_LINES + 15 },
      (_, i) => `err-line-${i + 1}`,
    );
    const res = formatCompactVitest({
      status: 1,
      stdout: [' Test Files  1 failed (1)', '      Tests  2 failed (2)', '   Duration  2.10s'].join(
        '\n',
      ),
      stderr: manyErrors.join('\n'),
      extraArgs: ['tests/workflow/DocsHygiene.test.ts'],
      env: { WF_QA_DOC: 'docs/qa/demo-test.md' },
    });

    const text = res.lines.join('\n');
    expect(text).toContain('err-line-1');
    expect(text).toContain('줄 생략');
    expect(text).toContain('Test Files  1 failed (1)');
    expect(text).toContain('Tests  2 failed (2)');
    expect(text).toContain('WF_QA_DOC=docs/qa/demo-test.md');
    expect(text).toContain("$env:WF_QA_DOC='docs/qa/demo-test.md'");
  });

  it('stdout이 비고 stderr에만 요약이 있어도 40줄 절단 뒤 요약을 보존한다', () => {
    const manyErrors = Array.from({ length: VITEST_DETAIL_LINES + 5 }, (_, i) => `err-${i + 1}`);
    const res = formatCompactVitest({
      status: 1,
      stdout: '',
      stderr: [
        ...manyErrors,
        ' Test Files  1 failed (1)',
        '      Tests  1 failed (1)',
        '   Duration  1.50s',
      ].join('\n'),
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(res.notRun).toBe(false);
    expect(res.exitStatus).toBe(1);
    const text = res.lines.join('\n');
    expect(text).toContain('줄 생략');
    expect(text).toContain('Test Files  1 failed (1)');
    expect(text).toContain('Tests  1 failed (1)');
    expect(text).toContain('Duration  1.50s');
  });

  it('Windows shell:true에서 exit=1로 끝난 미실행 오류(Vitest 실행 신호 없음)를 notRun으로 판정한다', () => {
    const missingCmd = formatCompactVitest({
      status: 1,
      stdout: '',
      stderr:
        "'pnpm'은(는) 내부 또는 외부 명령, 실행할 수 있는 프로그램, 또는 배치 파일이 아닙니다.",
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(missingCmd.notRun).toBe(true);
    expect(missingCmd.exitStatus).toBeNull();
    expect(missingCmd.lines.join('\n')).toContain('테스트를 시작하지 못하고 종료했다');

    const pnpmExecFail = formatCompactVitest({
      status: 1,
      stdout: '',
      stderr: 'ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL  Command "vitest" not found',
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(pnpmExecFail.notRun).toBe(true);
    expect(pnpmExecFail.exitStatus).toBeNull();

    const noTestFiles = formatCompactVitest({
      status: 1,
      stdout: '\n RUN  v3.2.4 F:/work/monster\n\nNo test files found, exiting with code 1\n',
      stderr: '',
      extraArgs: ['tests/logic/Missing.test.ts'],
    });
    expect(noTestFiles.notRun).toBe(true);
    expect(noTestFiles.exitStatus).toBeNull();
    expect(noTestFiles.lines.join('\n')).toContain('No test files found');

    const startupError = formatCompactVitest({
      status: 1,
      stdout: '',
      stderr: '\n\nStartup Error\nError: Cannot find config module\n',
      extraArgs: ['tests/logic/DocLinks.test.ts'],
      env: { WF_QA_DOC: "docs/qa/team's-test.md" },
    });
    expect(startupError.notRun).toBe(true);
    expect(startupError.exitStatus).toBeNull();
    const startupText = startupError.lines.join('\n');
    expect(startupText).toContain('Startup Error');
    expect(startupText).toContain('Cannot find config module');
    expect(startupText).toContain("WF_QA_DOC='docs/qa/team'\\''s-test.md'");
    expect(startupText).toContain("$env:WF_QA_DOC='docs/qa/team''s-test.md'");

    const workerCrashBeforeCollect = formatCompactVitest({
      status: 1,
      stdout: ' Test Files  no tests\n      Tests  no tests\n     Errors  1 error\n',
      stderr: '',
      extraArgs: ['tests/logic/DocLinks.test.ts'],
      env: { WF_QA_DOC: 'docs/qa/team\u2019s-test.md' },
    });
    expect(workerCrashBeforeCollect.notRun).toBe(true);
    expect(workerCrashBeforeCollect.exitStatus).toBeNull();
    expect(workerCrashBeforeCollect.lines.join('\n')).toContain(
      "$env:WF_QA_DOC='docs/qa/team\u2019\u2019s-test.md'",
    );

    const unhandledAfterPass = formatCompactVitest({
      status: 1,
      stdout: [
        ' RUN  v3.2.4 F:/work/monster',
        ' .',
        ' Test Files  1 passed (1)',
        '      Tests  1 passed (1)',
        '     Errors  1 error',
      ].join('\n'),
      stderr: [
        '⎯⎯⎯⎯⎯⎯ Unhandled Errors ⎯⎯⎯⎯⎯⎯',
        'Vitest caught 1 unhandled error during the test run.',
        'This might cause false positive tests.',
        '⎯⎯⎯⎯⎯⎯ Unhandled Rejection ⎯⎯⎯⎯⎯',
        'Error: async boom',
        '    at tests/logic/DocLinks.test.ts:12:9',
      ].join('\n'),
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(unhandledAfterPass.notRun).toBe(true);
    expect(unhandledAfterPass.exitStatus).toBeNull();
    const unhandledText = unhandledAfterPass.lines.join('\n');
    expect(unhandledText).toContain('테스트 실패 없이 실행기 오류가 발생했다(exit=1)');
    expect(unhandledText).not.toContain('테스트를 시작하지 못하고');
    expect(unhandledText).toContain('Error: async boom');
    expect(unhandledText).toContain('Errors  1 error');
    expect(unhandledText).toContain('다시 돌려 보기:');
  });

  it('ENOENT·9009·127·ENOBUFS·시그널 종료를 notRun(exitStatus=null)으로 구분한다', () => {
    const enoent = formatCompactVitest({
      status: null,
      stdout: '',
      stderr: '',
      error: Object.assign(new Error('spawn pnpm ENOENT'), { code: 'ENOENT' }),
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(enoent.notRun).toBe(true);
    expect(enoent.exitStatus).toBeNull();
    expect(enoent.lines.join('\n')).toContain('pnpm');

    for (const shellCode of [9009, 127]) {
      const noShell = formatCompactVitest({
        status: shellCode,
        stdout: '',
        stderr: 'pnpm not found',
        extraArgs: ['tests/logic/DocLinks.test.ts'],
      });
      expect(noShell.notRun).toBe(true);
      expect(noShell.exitStatus).toBeNull();
      expect(noShell.lines.join('\n')).toContain('pnpm');
    }

    const enobufs = formatCompactVitest({
      status: null,
      stdout: '',
      stderr: '',
      error: Object.assign(new Error('stdout maxBuffer length exceeded'), { code: 'ENOBUFS' }),
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(enobufs.notRun).toBe(true);
    expect(enobufs.exitStatus).toBeNull();
    expect(enobufs.lines.join('\n')).toContain('출력이 너무 커서 잘렸다');
    expect(enobufs.lines.join('\n')).not.toContain('pnpm` 경로 확인');

    const signaled = formatCompactVitest({
      status: null,
      stdout: '',
      stderr: '',
      extraArgs: ['tests/logic/DocLinks.test.ts'],
    });
    expect(signaled.notRun).toBe(true);
    expect(signaled.exitStatus).toBeNull();
  });

  it('runCompactVitest는 가짜 spawn에 --reporter=dot과 NO_COLOR=1을 넘긴다', () => {
    let seenArgs: string[] = [];
    let seenEnv: Record<string, string | undefined> = {};
    const res = runCompactVitest({
      root: ROOT,
      extraArgs: ['tests/workflow/DocsHygiene.test.ts'],
      env: { WF_QA_DOC: 'docs/qa/demo-test.md' },
      spawn: (_cmd, args, opts) => {
        seenArgs = args;
        seenEnv = opts.env ?? {};
        return {
          status: 0,
          stdout: ' Test Files  1 passed (1)\n      Tests  3 passed (3)\n   Duration  0.40s\n',
          stderr: '',
        };
      },
    });
    expect(seenArgs).toEqual([
      'exec',
      'vitest',
      'run',
      '--reporter=dot',
      'tests/workflow/DocsHygiene.test.ts',
    ]);
    expect(seenEnv.NO_COLOR).toBe('1');
    expect(seenEnv.FORCE_COLOR).toBe('0');
    expect(seenEnv.WF_QA_DOC).toBe('docs/qa/demo-test.md');
    expect(res.exitStatus).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 3. workflow.mjs 샌드박스 E2E
// ---------------------------------------------------------------------------

describe('workflow.mjs — set-reviewer · status · runVitest E2E', () => {
  it('기본 상태에는 reviewer 키가 없고, planning~verification에서 설정·조회·clear된다', () => {
    const repo = makeRepo({ phase: 'planning', planDoc: true, git: false });
    expect('reviewer' in stateOf(repo)).toBe(false);

    const st0 = runWf(repo, ['status']);
    expect(st0.status, st0.stderr).toBe(0);
    expect(st0.stdout).toContain('리뷰어: 미지정');
    expect(lastLine(st0.stdout)).toBe('절차: `pnpm wf steps planning`');

    const setGpt = runWf(repo, ['set-reviewer', 'gpt']);
    expect(setGpt.status, setGpt.stderr).toBe(0);
    expect(stateOf(repo).reviewer).toBe('gpt');
    expect('reviewer_fallback_reason' in stateOf(repo)).toBe(false);
    expect(runWf(repo, ['status']).stdout).toContain('리뷰어: gpt');

    const setFb = runWf(repo, ['set-reviewer', 'gemini', '--fallback', '할당량 소진']);
    expect(setFb.status, setFb.stderr).toBe(0);
    expect(stateOf(repo).reviewer).toBe('gemini');
    expect(stateOf(repo).reviewer_fallback_reason).toBe('할당량 소진');
    expect(runWf(repo, ['status']).stdout).toContain('리뷰어: gemini (폴백: 할당량 소진)');

    const cleared = runWf(repo, ['set-reviewer', '--clear']);
    expect(cleared.status, cleared.stderr).toBe(0);
    expect('reviewer' in stateOf(repo)).toBe(false);
    expect('reviewer_fallback_reason' in stateOf(repo)).toBe(false);
    expect(runWf(repo, ['status']).stdout).toContain('리뷰어: 미지정');
  });

  it('user-verification·pr-ready·done에서는 set-reviewer를 거부한다', () => {
    for (const phase of ['user-verification', 'pr-ready', 'done']) {
      const repo = makeRepo({ phase, git: false });
      const r = runWf(repo, ['set-reviewer', 'gpt']);
      expect(r.status, `phase=${phase}`).toBe(1);
    }
  });

  it('approve-plan · start-verification · invalidate · rework를 거쳐도 reviewer가 유지된다', () => {
    const repo = makeRepo({ phase: 'planning', planDoc: true, testSkipped: true, git: true });
    expect(runWf(repo, ['set-reviewer', 'gemini', '--fallback', '토큰 소진']).status).toBe(0);

    expect(runWf(repo, ['approve-plan']).status).toBe(0);
    expect(stateOf(repo).reviewer).toBe('gemini');
    expect(stateOf(repo).reviewer_fallback_reason).toBe('토큰 소진');

    expect(runWf(repo, ['ready-impl']).status).toBe(0);

    const sv = runWf(repo, ['start-verification']);
    expect(sv.status, sv.stderr).toBe(0);
    expect(sv.stdout).toContain('리뷰어: gemini (폴백: 토큰 소진)');
    expect(stateOf(repo).reviewer).toBe('gemini');
    expect(stateOf(repo).reviewer_fallback_reason).toBe('토큰 소진');

    expect(runWf(repo, ['invalidate']).status).toBe(0);
    expect(stateOf(repo).reviewer).toBe('gemini');
    expect(stateOf(repo).reviewer_fallback_reason).toBe('토큰 소진');

    patchState(repo, { phase: 'user-verification' });
    expect(runWf(repo, ['rework']).status).toBe(0);
    expect(stateOf(repo).reviewer).toBe('gemini');
    expect(stateOf(repo).reviewer_fallback_reason).toBe('토큰 소진');
  });

  it('check-links와 check-qa가 기본 샌드박스 저장소에서 정상 동작한다', () => {
    const repo = makeRepo({ phase: 'verification', git: true });
    const cl = runWf(repo, ['check-links']);
    expect(cl.status, cl.stderr).toBe(0);
    expect(cl.stdout).toContain('깨진 링크 없음');

    const cq = runWf(repo, ['check-qa']);
    expect(cq.status, cq.stderr).toBe(0);
    expect(cq.stdout).toContain('QA 문서 확정됨');
  });

  it('ready-impl은 셸 메타문자나 경로 순회가 섞인 feature 슬러그를 RED 통과로 오인하지 않고 차단한다', () => {
    const repoMeta = makeRepo({ phase: 'qa-setup', testSkipped: false });
    patchState(repoMeta, {
      feature: 'demo$evil',
      test_skipped: false,
      qa_skip_reason: 'non-game test',
    });
    writeFileRel(repoMeta, 'tests/logic/Demo$evil.test.ts', 'export {};\n');
    const rMeta = runWf(repoMeta, ['ready-impl']);
    expect(rMeta.status).toBe(1);
    expect(rMeta.stderr).toContain('허용되지 않는 테스트 경로');
    expect(rMeta.stderr).toContain('vitest를 실행하지 못해 RED를 확인할 수 없습니다');
    expect(stateOf(repoMeta).phase).toBe('qa-setup');

    const repoTrav = makeRepo({ phase: 'qa-setup', testSkipped: false });
    patchState(repoTrav, {
      feature: '../evil',
      test_skipped: false,
      qa_skip_reason: 'non-game test',
    });
    writeFileRel(repoTrav, 'tests/evil.test.ts', 'export {};\n');
    const rTrav = runWf(repoTrav, ['ready-impl']);
    expect(rTrav.status).toBe(1);
    expect(rTrav.stderr).toContain('허용되지 않는 테스트 경로');
    expect(rTrav.stderr).toContain('vitest를 실행하지 못해 RED를 확인할 수 없습니다');
    expect(stateOf(repoTrav).phase).toBe('qa-setup');
  });
});

// ---------------------------------------------------------------------------
// 4. 운영 정본 3종 · GEMINI.md · workflow/README.md 실물 정합성
// ---------------------------------------------------------------------------

describe('운영 정본 3종 · GEMINI.md · workflow/README.md 실물 정합성', () => {
  it('ops-environment.md가 Antigravity 설치·Context7 3.8 ID·gstack 다이어트를 반영한다', () => {
    const doc = fs.readFileSync(
      path.join(ROOT, 'docs', 'development', 'spec', 'ops-environment.md'),
      'utf8',
    );
    expect(doc).toContain('/websites/cocos_creator_manual_en/3.8');
    expect(doc).toContain('https://mcp.context7.com/mcp');
    expect(doc).toContain('setup --host agy');
    expect(doc).toContain('skills-disabled/');
    expect(doc).toContain('agy plugin import claude');
    for (const heading of ['## 1.', '## 2.', '## 3.', '## 4.', '## 5.', '## 6.']) {
      expect(doc).toContain(heading);
    }
  });

  it('ops-skill-routing.md가 리뷰어 스위칭·자동 폴백·스킬 다이어트·Vitest 경량 규칙을 반영한다', () => {
    const doc = fs.readFileSync(
      path.join(ROOT, 'docs', 'development', 'spec', 'ops-skill-routing.md'),
      'utf8',
    );
    expect(doc).toContain('set-reviewer');
    expect(doc).toContain('"" | codex exec');
    expect(doc).toContain('[!WARNING]');
    expect(doc).toContain('# 🔄');
    expect(doc).toContain('--reporter=dot');
    expect(doc).toContain('systematic-debugging');
  });

  it('ops-gbrain.md가 Antigravity MCP 등록·다중 세션 잠금 누락·재연결 안내를 반영하고 절 번호를 보존한다', () => {
    const doc = fs.readFileSync(
      path.join(ROOT, 'docs', 'development', 'spec', 'ops-gbrain.md'),
      'utf8',
    );
    expect(doc).toContain('### 4.8');
    expect(doc).toContain('agy mcp add gbrain');
    expect(doc).toContain('### 5.10');
    expect(doc).toContain('[!CAUTION]');
    expect(doc).toContain('### 6.2');
    for (const heading of ['## 1.', '## 3.', '## 4.', '## 5.', '## 6.', '## 8.']) {
      expect(doc).toContain(heading);
    }
  });

  it('GEMINI.md와 workflow/README.md가 set-reviewer·--reporter=dot을 반영하고 GEMINI.md가 24,000B 상한 이내다', () => {
    const gemini = fs.readFileSync(path.join(ROOT, 'GEMINI.md'), 'utf8');
    const wfReadme = fs.readFileSync(
      path.join(ROOT, 'docs', 'development', 'workflow', 'README.md'),
      'utf8',
    );
    expect(gemini).toContain('set-reviewer');
    expect(gemini).toContain('--reporter=dot');
    expect(wfReadme).toContain('set-reviewer');
    const expanded = expandGeminiIncludes(gemini, ROOT);
    expect(Buffer.byteLength(expanded, 'utf8')).toBeLessThanOrEqual(24_000);
  });
});
