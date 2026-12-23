/**
 * F126: 자주 호출하는 `wf` 명령 3종(`status`·`check-links`·`check-qa`) 비용 절감의 실행 가능한 명세.
 *
 * - `wf status`가 상태 파일 raw JSON 대신 핵심 요약 줄을 출력하고 기존 계약 줄을 유지한다.
 * - `wf check-links`가 vitest 없이 `.claude/lib/link-check.mjs`·`git.mjs`를 직접 실행한다.
 * - `wf check-qa`와 `pass review`가 vitest 없이 `.claude/lib/qa-doc.mjs`를 직접 실행한다.
 * - `ops-skill-routing.md`와 `GEMINI.md` 5번 규칙이 변경된 실행 방식을 반영한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { formatCompactVitest } from '../../.claude/lib/vitest-compact.mjs';
import { ROOT } from '../docs/helpers/DocFs';
import { cleanupSandboxes, git, makeRepo, runWf, runWfFromSubdir } from './helpers/WfSandbox';

const STATUS_MOD = path.join(ROOT, '.claude', 'lib', 'status.mjs');
const LINK_CHECK_MOD = path.join(ROOT, '.claude', 'lib', 'link-check.mjs');
const QA_DOC_MOD = path.join(ROOT, '.claude', 'lib', 'qa-doc.mjs');

type FormatStatusSummary = (state: Record<string, unknown>) => string[];

async function loadStatusFormatter(): Promise<FormatStatusSummary> {
  expect(fs.existsSync(STATUS_MOD), '.claude/lib/status.mjs가 아직 없다').toBe(true);
  const mod = (await import(pathToFileURL(STATUS_MOD).href)) as {
    formatStatusSummary: FormatStatusSummary;
  };
  return mod.formatStatusSummary;
}

function writeFile(repo: string, rel: string, content: string): void {
  const full = path.join(repo, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function writeTracked(repo: string, rel: string, content: string): void {
  writeFile(repo, rel, content);
  git(repo, 'add', rel);
}

function readState(repo: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(repo, '.claude/workflow-state.json'), 'utf8'));
}

afterEach(cleanupSandboxes);

describe('formatStatusSummary — 상태 요약 순수 포매터', () => {
  it('정상 상태와 ts_check_scope·정본 갱신(3개 이하)을 요약 줄로 만든다', async () => {
    const formatStatusSummary = await loadStatusFormatter();
    const lines = formatStatusSummary({
      feature: 'wf-cli-cost-trim',
      phase: 'verification',
      ts_check_scope: 'full',
      verification: {
        ts_check_clean: true,
        lint_clean: true,
        code_review_clean: false,
        cso_done: true,
      },
      canon_updated: ['docs/a.md', 'docs/b.md', 'docs/c.md'],
      canon_skip_reason: null,
      test_skipped: false,
      qa_doc_fingerprint: null,
    });
    expect(lines).toEqual([
      'feature: wf-cli-cost-trim | phase: verification',
      'verification: ts=✓(full) · lint=✓ · review=· · cso=✓',
      '정본: 갱신 3개 (docs/a.md, docs/b.md, docs/c.md)',
    ]);
  });

  it('canon_updated가 4개 이상이면 앞 3개만 표시하고 나머지 개수를 붙인다', async () => {
    const formatStatusSummary = await loadStatusFormatter();
    const lines = formatStatusSummary({
      feature: 'demo',
      phase: 'pr-ready',
      verification: {},
      canon_updated: ['docs/1.md', 'docs/2.md', 'docs/3.md', 'docs/4.md', 'docs/5.md'],
    });
    expect(lines[2]).toBe('정본: 갱신 5개 (docs/1.md, docs/2.md, docs/3.md 외 2개)');
  });

  it('정본 생략·테스트 생략(사유 있음/없음)·QA 재검증 지문을 조건부로 출력한다', async () => {
    const formatStatusSummary = await loadStatusFormatter();
    const skipped = formatStatusSummary({
      feature: 'demo',
      phase: 'qa-setup',
      verification: {},
      canon_updated: [],
      canon_skip_reason: '명세 변경 없음',
      test_skipped: true,
      test_skip_reason: '엔진 전용',
      qa_doc_fingerprint: '0123456789abcdef',
    });
    expect(skipped).toContain('정본: 생략 (명세 변경 없음)');
    expect(skipped).toContain('테스트 생략: 엔진 전용');
    expect(skipped).toContain('QA 재검증 기준 지문: 0123456789abcdef');

    const noReason = formatStatusSummary({
      feature: 'demo',
      phase: 'qa-setup',
      verification: {},
      canon_updated: [],
      canon_skip_reason: '   ',
      test_skipped: true,
      test_skip_reason: '',
    });
    expect(noReason).toContain('정본: 미선언');
    expect(noReason).toContain('테스트 생략: (사유 없음)');
  });

  it('레거시 상태 파일(필드 누락·비객체 verification)에서도 예외 없이 요약한다', async () => {
    const formatStatusSummary = await loadStatusFormatter();
    const lines = formatStatusSummary({
      verification: 'invalid-legacy-value',
    });
    expect(lines).toEqual([
      'feature: (없음) | phase: (없음)',
      'verification: ts=· · lint=· · review=· · cso=·',
      '정본: 미선언',
    ]);
  });
});

describe('wf status — raw JSON 제거 및 계약 줄 유지', () => {
  it('raw JSON 블록 없이 요약 줄과 기존 안내 줄을 출력한다', () => {
    const repo = makeRepo({
      feature: 'demo-trim',
      phase: 'pr-ready',
      allChecksClean: true,
      docsDelivered: ['planning', 'qa-setup', 'implementation', 'verification', 'pr-ready'],
      canonUpdated: [
        'docs/development/spec/a.md',
        'docs/development/spec/b.md',
        'docs/development/spec/c.md',
        'docs/development/spec/d.md',
      ],
    });
    const res = runWf(repo, ['status']);
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).not.toContain('"docs_delivered"');
    expect(res.stdout).not.toContain('"verification": {');
    expect(res.stdout.length).toBeLessThan(1500);
    expect(res.stdout).toContain('feature: demo-trim | phase: pr-ready');
    expect(res.stdout).toContain('verification: ts=✓(full) · lint=✓ · review=· · cso=✓');
    expect(res.stdout).toContain('code editable:');
    expect(res.stdout).toContain('리뷰어:');
    expect(res.stdout).toContain('적용 판정');
    expect(res.stdout).toContain('명령:');
    expect(res.stdout.trimEnd().endsWith('절차: `pnpm wf steps pr-ready`')).toBe(true);
  });
});

describe('wf check-links — vitest 없는 직접 실행', () => {
  it('정상 저장소는 직접 실행으로 통과한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    const res = runWf(repo, ['check-links']);
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain('▶ 마크다운 링크·앵커 검사 (직접 실행)');
    expect(res.stdout).toMatch(/✓ 깨진 링크 없음 \(문서 \d+개 검사\)/);
  });

  it('깨진 링크를 종료 코드 1로 차단한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    writeTracked(repo, 'docs/a.md', '# A\n\n[깨진](./missing.md)\n');
    const res = runWf(repo, ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('docs/a.md:3');
    expect(res.stderr).toContain('./missing.md');
  });

  it('표시 텍스트(.md 파일명) 불일치를 종료 코드 1로 차단한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    writeTracked(repo, 'docs/real.md', '# Real\n');
    writeTracked(repo, 'docs/a.md', '# A\n\n[`wrong.md`](./real.md)\n');
    const res = runWf(repo, ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('표시=wrong.md');
    expect(res.stderr).toContain('대상=./real.md');
  });

  it('정본에서 sessions/·decisions/로 나가는 역참조를 독립적으로 종료 코드 1로 차단한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    writeTracked(repo, 'docs/development/sessions/2026-01-01-note.md', '# Note\n');
    writeTracked(
      repo,
      'docs/development/spec/code-demo.md',
      '# Spec\n\n[2026-01-01-note.md](../sessions/2026-01-01-note.md)\n',
    );
    const res = runWf(repo, ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('정본→sessions/·decisions/ 역참조');
    expect(res.stderr).not.toContain('표시 텍스트(.md 파일명) 불일치');
    expect(res.stderr).toContain('docs/development/spec/code-demo.md:3');
    expect(res.stderr).toContain('../sessions/2026-01-01-note.md');
  });

  it('저장소 하위 디렉터리에서 실행해도 최상위 기준으로 전체 문서를 검사한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    writeTracked(repo, 'docs/a.md', '# A\n\n[깨진](./missing.md)\n');
    const res = runWfFromSubdir(repo, 'docs/development/workflow', ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('docs/a.md:3');
  });

  it('루트 내부의 정상 .. 접두사 파일명(..notes.md)은 오탐 차단하지 않는다', () => {
    const repo = makeRepo({ phase: 'verification' });
    writeTracked(repo, '..notes.md', '# Dotdot\n');
    const res = runWf(repo, ['check-links']);
    expect(res.status, res.stderr).toBe(0);
  });

  it('심볼릭 링크·정션으로 저장소 밖을 가리키는 문서 경로를 차단한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-outside-links-'));
    try {
      // POSIX/macOS Git은 심볼릭 링크 경유 하위 경로의 git add를 거부하므로 정상 파일로 먼저 추적한 뒤 교체한다.
      writeTracked(repo, 'docs/escape/escape.md', '# Tracked\n');
      fs.writeFileSync(path.join(outside, 'escape.md'), '# Outside\n');
      const escapeDir = path.join(repo, 'docs', 'escape');
      fs.rmSync(escapeDir, { recursive: true, force: true });
      fs.symlinkSync(outside, escapeDir, process.platform === 'win32' ? 'junction' : 'dir');
      const res = runWf(repo, ['check-links']);
      expect(res.status).toBe(1);
      expect(res.stderr).toContain('저장소 루트 밖 경로는 검사할 수 없습니다');
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it('폐지된 docs/decisions/ 추적 파일을 종료 코드 1로 차단한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    writeTracked(repo, 'docs/decisions/legacy.md', '# Legacy\n');
    const res = runWf(repo, ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('docs/decisions/legacy.md');
  });

  it('비-git 저장소에서는 조용히 통과하지 않고 종료 코드 1로 차단한다', () => {
    const repo = makeRepo({ phase: 'verification', git: false });
    const res = runWf(repo, ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('git ls-files -z');
  });

  it('삭제 후 git rm 미스테이징된 추적 .md 파일(ENOENT)을 종료 코드 1로 차단한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    writeTracked(repo, 'docs/temp.md', '# Temp\n');
    fs.rmSync(path.join(repo, 'docs/temp.md'));
    const res = runWf(repo, ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('docs/temp.md');
  });
});

describe('wf check-qa 및 pass review — vitest 없는 직접 실행', () => {
  it('기본 보강 스텁 QA 문서는 자동 검증 절을 포함하고 통과한다', () => {
    const repo = makeRepo({ phase: 'verification' });
    const doc = fs.readFileSync(path.join(repo, 'docs/qa/demo-test.md'), 'utf8');
    expect(doc).toContain('## 4. 자동 검증');
    const res = runWf(repo, ['check-qa']);
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain('QA 문서 확정됨');
  });

  it('qaProvisional: true QA 문서를 종료 코드 1로 차단한다', () => {
    const repo = makeRepo({ phase: 'verification', qaProvisional: true });
    const res = runWf(repo, ['check-qa']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('미확정(잠정) 표시가 남아 있다');
  });

  it('자동 검증 절 누락·미체크 항목·통과 근거 누락을 각각 차단한다', () => {
    const repoNoAuto = makeRepo({ phase: 'verification' });
    writeFile(repoNoAuto, 'docs/qa/demo-test.md', '# QA\n\n## 프리팹 (확정)\n');
    const r1 = runWf(repoNoAuto, ['check-qa']);
    expect(r1.status).toBe(1);
    expect(r1.stderr).toContain('자동 검증 절이 없다');

    const repoUnchecked = makeRepo({ phase: 'verification' });
    writeFile(
      repoUnchecked,
      'docs/qa/demo-test.md',
      '# QA\n\n## 4. 자동 검증\n- [ ] 미완료\n**통과 근거:** 1/1\n',
    );
    const r2 = runWf(repoUnchecked, ['check-qa']);
    expect(r2.status).toBe(1);
    expect(r2.stderr).toContain('미체크가 1건 남았다');

    const repoNoEvidence = makeRepo({ phase: 'verification' });
    writeFile(repoNoEvidence, 'docs/qa/demo-test.md', '# QA\n\n## 4. 자동 검증\n- [x] 완료\n');
    const r3 = runWf(repoNoEvidence, ['check-qa']);
    expect(r3.status).toBe(1);
    expect(r3.stderr).toContain('통과 근거가 없다');
  });

  it('docs/qa/가 정션·심볼릭 링크로 외부를 가리키면 check-qa가 차단한다', () => {
    const repo = makeRepo({ phase: 'verification', qaDoc: false });
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-outside-qa-'));
    try {
      fs.writeFileSync(
        path.join(outside, 'demo-test.md'),
        '# QA\n\n## 프리팹 (확정)\n\n## 4. 자동 검증\n- [x] 완료\n**통과 근거:** 1/1\n',
      );
      const qaDir = path.join(repo, 'docs', 'qa');
      fs.rmSync(qaDir, { recursive: true, force: true });
      fs.mkdirSync(path.dirname(qaDir), { recursive: true });
      fs.symlinkSync(outside, qaDir, process.platform === 'win32' ? 'junction' : 'dir');
      const res = runWf(repo, ['check-qa']);
      expect(res.status).toBe(1);
      expect(res.stderr).toContain('docs/qa/ 밖을 가리킵니다');
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it('invalidate 이후 QA 문서 지문이 바뀌지 않으면 pass review가 차단한다', () => {
    const repo = makeRepo({
      phase: 'verification',
      gameChange: true,
      allChecksClean: true,
      canonSkipReason: '테스트',
    });
    expect(runWf(repo, ['invalidate']).status).toBe(0);
    // invalidate가 지운 판단 플래그 중 cso와 정본을 다시 채운 뒤, 문서는 건드리지 않고 pass review를 친다.
    const state = readState(repo);
    state.canon_skip_reason = '테스트';
    fs.writeFileSync(
      path.join(repo, '.claude/workflow-state.json'),
      JSON.stringify(state, null, 2),
    );
    const res = runWf(repo, ['pass', 'review']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('재검증 시작 이후 한 번도 바뀌지 않았습니다');
  });
});

describe('실물 정합성 — 공용 모듈·정본·GEMINI.md', () => {
  it('공용 판정 모듈 3종이 .claude/lib/에 존재한다', () => {
    expect(fs.existsSync(STATUS_MOD)).toBe(true);
    expect(fs.existsSync(LINK_CHECK_MOD)).toBe(true);
    expect(fs.existsSync(QA_DOC_MOD)).toBe(true);
  });

  it('ops-skill-routing.md가 check-links·check-qa 직접 실행 방식을 안내한다', () => {
    const doc = fs.readFileSync(
      path.join(ROOT, 'docs/development/spec/ops-skill-routing.md'),
      'utf8',
    );
    expect(doc).toContain('.claude/lib/');
    expect(doc).toMatch(/check-links.*check-qa.*직접 실행/);
  });

  it('GEMINI.md 5번 규칙에서 check-links·check-qa가 샌드박스 유지 목록에 있고 24,000B 이하이다', () => {
    const geminiPath = path.join(ROOT, 'GEMINI.md');
    const raw = fs.readFileSync(geminiPath);
    expect(raw.byteLength).toBeLessThanOrEqual(24000);
    const text = raw.toString('utf8');
    const keepLine = text.split('\n').find((l) => l.includes('샌드박스 유지(무확인)')) ?? '';
    const bypassLine =
      text.split('\n').find((l) => l.includes('Windows 전용 바로 `BypassSandbox: true`')) ?? '';
    expect(keepLine).toContain('check-links');
    expect(keepLine).toContain('check-qa');
    expect(bypassLine).not.toContain('check-links');
    expect(bypassLine).not.toContain('check-qa');
  });
});

describe('formatCompactVitest — expectedTarget 단일 파일 RED 결과 검증', () => {
  const TARGET = 'tests/game/player/SaveData.test.ts';
  const RULE = '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯';
  const failSection = (kind: 'Tests' | 'Suites', items: string[]): string =>
    `\n⎯⎯⎯⎯⎯⎯ Failed ${kind} ${items.length} ⎯⎯⎯⎯⎯⎯⎯\n\n` +
    items.map((body, idx) => `${body}\n\n${RULE}[${idx + 1}/${items.length}]⎯`).join('\n\n') +
    '\n';

  it.each([
    {
      name: '단일 테스트 실패(> 구분자)',
      stdout: '\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n   Duration  120ms\n',
      stderr: failSection('Tests', [
        ` FAIL  ${TARGET} > saves round state\nAssertionError: expected 1 to be 2`,
      ]),
      expectedNotRun: false,
      expectedExit: 1,
    },
    {
      name: '단일 스위트 실패([ 구분자)',
      stdout: '\n Test Files  1 failed (1)\n      Tests  no tests\n   Duration  120ms\n',
      stderr: failSection('Suites', [` FAIL  ${TARGET} [ ${TARGET} ]\nError: suite boom`]),
      expectedNotRun: false,
      expectedExit: 1,
    },
    {
      name: '콘솔 로그·가짜 배너·가짜 Test Files·diff에 타 파일 FAIL이 섞여도 실제 단일 RED 통과',
      stdout:
        `\nstdout | ${TARGET} > saves round state\n` +
        ' Test Files  2 failed (2)\n\n' +
        'x\n\n' +
        ' Test Files  1 failed (1)\n      Tests  1 failed (1)\n   Start at  23:01:16\n   Duration  332ms\n',
      stderr:
        `stderr | ${TARGET} > saves round state\n` +
        'FAIL  tests/workflow/Other.test.ts > fake stderr log\n' +
        '⎯⎯⎯⎯⎯⎯ Failed Tests 9 ⎯⎯⎯⎯⎯⎯⎯\n' +
        'FAIL  tests/workflow/Other2.test.ts > fake banner in stderr log\n\n' +
        failSection('Tests', [
          ` FAIL  ${TARGET} > saves round state\n` +
            'AssertionError: expected "FAIL  tests/workflow/Other3.test.ts > fake" to be "ok"\n' +
            ' ❯ tests/game/player/SaveData.test.ts:7:1\n' +
            '      5| console.error("FAIL  tests/workflow/Other2.test.ts > fake");',
        ]),
      expectedNotRun: false,
      expectedExit: 1,
    },
    {
      name: '스위트 실패와 테스트 실패 혼합 복수 파일 차단',
      stdout: '\n Test Files  2 failed (2)\n      Tests  1 failed (1)\n   Duration  200ms\n',
      stderr:
        '\n⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯\n\n' +
        ' FAIL  tests/workflow/Other.test.ts [ tests/workflow/Other.test.ts ]\nError: boom\n\n' +
        `${RULE}[1/2]⎯\n\n` +
        '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯\n\n' +
        ` FAIL  ${TARGET} > saves round state\nAssertionError\n\n` +
        `${RULE}[2/2]⎯\n`,
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '복수 파일 수집(1 failed | 1 passed (2))',
      stdout: '\n Test Files  1 failed | 1 passed (2)\n      Tests  1 failed | 1 passed (2)\n',
      stderr: failSection('Tests', [` FAIL  ${TARGET} > saves round state`]),
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '복수 파일 실패(2 failed (2))',
      stdout: '\n Test Files  2 failed (2)\n      Tests  2 failed (2)\n',
      stderr: failSection('Tests', [
        ` FAIL  ${TARGET} > a`,
        ' FAIL  tests/workflow/Other.test.ts > b',
      ]),
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: 'Test Files 요약 줄 누락',
      stdout: '\n      Tests  1 failed (1)\n',
      stderr: failSection('Tests', [` FAIL  ${TARGET} > saves round state`]),
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '다른 파일 실패',
      stdout: '\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n',
      stderr: failSection('Tests', [' FAIL  tests/workflow/Other.test.ts > unrelated']),
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '대소문자 다른 파일 실패',
      stdout: '\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n',
      stderr: failSection('Tests', [' FAIL  tests/game/player/savedata.test.ts > case mismatch']),
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '부분 경로 충돌 파일 실패',
      stdout: '\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n',
      stderr: failSection('Tests', [` FAIL  tests/tools/${TARGET} > partial match`]),
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '동일 오류 병합([1/2]⎯, 단일 파일 2개 테스트 연속 FAIL 헤더) 인정',
      stdout: '\n Test Files  1 failed (1)\n      Tests  2 failed (2)\n   Duration  120ms\n',
      stderr:
        '\n⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯\n\n' +
        ` FAIL  ${TARGET} > first\n` +
        ` FAIL  ${TARGET} > second\n` +
        'Error: boom\n\n' +
        `${RULE}[1/2]⎯\n`,
      expectedNotRun: false,
      expectedExit: 1,
    },
    {
      name: '동일 오류 병합([1/2]⎯, 서로 다른 2개 파일 연속 FAIL 헤더) 차단',
      stdout: '\n Test Files  2 failed (2)\n      Tests  2 failed (2)\n   Duration  120ms\n',
      stderr:
        '\n⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯\n\n' +
        ` FAIL  ${TARGET} > first\n` +
        ' FAIL  tests/workflow/Other.test.ts > second\n' +
        'Error: boom\n\n' +
        `${RULE}[1/2]⎯\n`,
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '진단 본문에 가짜 배너(다른 파일 B)가 중첩돼도 실제 바깥 실패(A) 인정',
      stdout: '\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n   Duration  120ms\n',
      stderr: failSection('Tests', [
        ` FAIL  ${TARGET} > actual failure\n` +
          'AssertionError: nested report\n' +
          '⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯\n\n' +
          ' FAIL  tests/workflow/Other.test.ts > fake nested\n' +
          'Error: fake',
      ]),
      expectedNotRun: false,
      expectedExit: 1,
    },
    {
      name: '진단 본문에 가짜 배너(대상 파일 A)가 중첩돼도 실제 바깥 실패(B) 차단',
      stdout: '\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n   Duration  120ms\n',
      stderr: failSection('Tests', [
        ' FAIL  tests/workflow/Other.test.ts > actual wrong failure\n' +
          'AssertionError: nested report\n' +
          '⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯\n\n' +
          ` FAIL  ${TARGET} > fake nested\n` +
          'Error: fake',
      ]),
      expectedNotRun: true,
      expectedExit: null,
    },
    {
      name: '실패 배너·종료 구분선 없는 미검증 FAIL 출력 차단',
      stdout: '\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n',
      stderr: `FAIL  ${TARGET} > raw unframed log\n`,
      expectedNotRun: true,
      expectedExit: null,
    },
  ])('$name', ({ stdout, stderr, expectedNotRun, expectedExit }) => {
    const res = formatCompactVitest({
      status: 1,
      stdout,
      stderr,
      extraArgs: [TARGET],
      expectedTarget: TARGET,
    });
    expect(res.notRun).toBe(expectedNotRun);
    expect(res.exitStatus).toBe(expectedExit);
  });
});
