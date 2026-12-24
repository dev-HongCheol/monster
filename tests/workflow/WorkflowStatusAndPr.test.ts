/**
 * 워크플로우 다이어트 W3 — `approve-pr` · `status` · `check-meta` 테스트.
 *
 * `WorkflowDiet.test.ts`에서 W3 절(`#15`~`#17`)을 분리해 병렬 실행한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applicableGates } from '../../.claude/lib/change-set.mjs';
import { approvePrDecision, formatGateLines } from '../../.claude/lib/transition.mjs';
import { cleanupSandboxes, git, makeRepo, runWf, type SandboxState } from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** 임시 저장소를 쓰는 절의 시간 제한. */
const SANDBOX = { timeout: 30_000 };

afterAll(cleanupSandboxes);

/** 적용 판정 하나. */
function gate(applies: boolean) {
  return { applies, matches: applies ? ['x'] : [], rule: '' };
}

/** 적용 판정 넷. `meta`·`fullTypecheck`만 정하고 나머지는 해당 없음이다. */
function prGates(meta: boolean, full: boolean) {
  return { meta: gate(meta), fullTypecheck: gate(full), cso: gate(false), qa: gate(false) };
}

/** 임시 저장소 안에 파일 하나를 쓴다. 중간 폴더는 만든다. */
function write(repo: string, rel: string, body = 'x\n'): void {
  const full = path.join(repo, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, body);
}

/** 임시 저장소의 상태 파일 경로. */
function statePath(repo: string): string {
  return path.join(repo, '.claude/workflow-state.json');
}

/** 임시 저장소의 상태 파일을 읽는다. */
function stateOf(repo: string): SandboxState {
  return JSON.parse(fs.readFileSync(statePath(repo), 'utf8'));
}

/** 임시 저장소의 상태 파일에 값을 덮어쓴다(커밋은 하지 않는다). */
function patchState(repo: string, patch: Record<string, unknown>): void {
  fs.writeFileSync(statePath(repo), `${JSON.stringify({ ...stateOf(repo), ...patch }, null, 2)}\n`);
}

/** 절 안에서 저장소 하나를 돌려쓰고 테스트마다 상태 파일만 초기값으로 되돌린다. */
function sharedRepo(make: () => string): () => string {
  let repo = '';
  let initialState = '';
  beforeAll(() => {
    repo = make();
    initialState = fs.readFileSync(statePath(repo), 'utf8');
  });
  beforeEach(() => {
    fs.writeFileSync(statePath(repo), initialState);
  });
  return () => repo;
}

/** 출력의 마지막 줄(빈 줄 제외). */
function lastLine(text: string): string {
  return text.trimEnd().split(/\r?\n/).at(-1) ?? '';
}

describe('W3 — approvePrDecision: PR 승인 판정', () => {
  const noMeta = { error: null, missing: [] as string[] };

  it('타입 검사가 실패하면 적용 판정과 상관없이 막는다', () => {
    const d = approvePrDecision({
      gates: prGates(false, false),
      tsScope: null,
      tsStatus: 2,
      missingMeta: null,
    });
    expect(d.ok).toBe(false);
    expect(d.reasons.join('\n')).toContain('타입체크 실패');
  });

  it('게임 전체 타입 검사가 적용이고 범위가 full이면 통과한다', () => {
    const d = approvePrDecision({
      gates: prGates(true, true),
      tsScope: 'full',
      tsStatus: 0,
      missingMeta: noMeta,
    });
    expect(d).toEqual({ ok: true, reasons: [] });
  });

  it('게임 전체 타입 검사가 적용인데 범위가 logic-only면 막는다', () => {
    const d = approvePrDecision({
      gates: prGates(false, true),
      tsScope: 'logic-only',
      tsStatus: 0,
      missingMeta: null,
    });
    expect(d.ok).toBe(false);
    expect(d.reasons.join('\n')).toContain('logic-only');
  });

  it('게임 전체 타입 검사가 해당 없으면 logic-only여도 통과한다', () => {
    const d = approvePrDecision({
      gates: prGates(false, false),
      tsScope: 'logic-only',
      tsStatus: 0,
      missingMeta: null,
    });
    expect(d.ok).toBe(true);
  });

  it('.meta 검사가 적용이고 누락이 있으면 막고 그 파일을 든다', () => {
    const d = approvePrDecision({
      gates: prGates(true, false),
      tsScope: 'logic-only',
      tsStatus: 0,
      missingMeta: { error: null, missing: ['game/assets/a.png'] },
    });
    expect(d.ok).toBe(false);
    expect(d.reasons.join('\n')).toContain('game/assets/a.png');
  });

  it('.meta 검사가 해당 없으면 검사 결과 없이 통과한다', () => {
    const d = approvePrDecision({
      gates: prGates(false, false),
      tsScope: 'full',
      tsStatus: 0,
      missingMeta: null,
    });
    expect(d.ok).toBe(true);
  });

  it('변경 집합을 구할 수 없으면 두 검사가 모두 적용이라 logic-only를 거부한다', () => {
    const gates = applicableGates({ measurable: false, reason: 'no-origin-main', hint: 'h' });
    const d = approvePrDecision({ gates, tsScope: 'logic-only', tsStatus: 0, missingMeta: noMeta });
    expect(d.ok).toBe(false);
    expect(d.reasons.join('\n')).toContain('logic-only');
  });
});

describe('W3 — formatGateLines: 적용 판정 출력', () => {
  const changeSet = (paths: string[]) => ({
    measurable: true as const,
    base: 'abcdef1234567',
    items: paths.map((p) => ({ status: 'A' as const, path: p })),
  });

  it('검사마다 한 줄 · 갈라진 커밋과 항목 수 · QA 문서 생략 · 다음 /cso', () => {
    const cs = changeSet([
      '.claude/lib/x.mjs',
      '.claude/workflow.mjs',
      'docs/z.md',
      'game/assets/scripts/a.ts',
      'tools/y.py',
    ]);
    const lines = formatGateLines(
      applicableGates(cs),
      cs,
      { feature: 'demo', cso_commit: '2c41977' },
      { usable: true },
    );
    expect(lines).toEqual([
      '적용 판정 — 갈라진 커밋 abcdef1 · 변경 5개',
      '  meta: 적용 (game/assets/scripts/a.ts)',
      '  fullTypecheck: 적용 (game/assets/scripts/a.ts)',
      '  cso: 선택(요청 시 · .claude/lib/x.mjs 외 2개)',
      '  qa: 적용 (game/assets/scripts/a.ts)',
      'QA 문서 생략: 없음',
      '다음 /cso (요청 시): /cso --diff --base 2c41977',
    ]);
  });

  it('해당 없음은 적용 경로를 들고, /cso가 해당 없으면 다음 /cso 줄을 내지 않는다', () => {
    const cs = changeSet(['docs/z.md']);
    const lines = formatGateLines(
      applicableGates(cs),
      cs,
      { feature: 'demo', qa_skip_reason: '문서만' },
      { usable: false, reason: '해당 없음' },
    );
    expect(lines).toEqual([
      '적용 판정 — 갈라진 커밋 abcdef1 · 변경 1개',
      '  meta: 해당 없음 (game/assets/** 변경 없음)',
      '  fullTypecheck: 해당 없음 (FULL_TYPECHECK_PATHS에 해당하는 변경 없음)',
      '  cso: 해당 없음 (CSO_PATHS에 해당하는 변경 없음)',
      '  qa: 해당 없음 (game/** 변경 없음)',
      'QA 문서 생략: 문서만 — 유효(game/** 변경 없음)',
    ]);
  });

  it('생략 사유가 더는 맞지 않으면 그 까닭을 든다', () => {
    const cs = changeSet(['game/settings/a.json']);
    const lines = formatGateLines(
      applicableGates(cs),
      cs,
      { feature: 'demo', qa_skip_reason: '문서만' },
      { usable: false, reason: '해당 없음' },
    );
    expect(lines).toContain(
      'QA 문서 생략: 문서만 — 지금은 유효하지 않다: 생략 사유가 더는 맞지 않는다: ' +
        'game/settings/a.json — QA 문서가 필요하다: docs/qa/demo-test.md',
    );
  });

  it('변경 집합을 구할 수 없으면 원인별 안내를 첫 줄에 들고 모든 검사를 적용으로 적는다', () => {
    const cs = {
      measurable: false as const,
      reason: 'no-origin-main' as const,
      hint: '기준을 구할 수 없어 모든 검사를 한다 — origin/main 참조가 없다. `git fetch origin main`',
    };
    const lines = formatGateLines(
      applicableGates(cs),
      cs,
      { feature: 'demo' },
      { usable: false, reason: '기록 없음' },
    );
    expect(lines).toEqual([
      '기준을 구할 수 없어 모든 검사를 한다 — origin/main 참조가 없다. `git fetch origin main`',
      '  meta: 적용 (변경 집합을 구할 수 없음)',
      '  fullTypecheck: 적용 (변경 집합을 구할 수 없음)',
      '  cso: 선택(요청 시 · 변경 집합을 구할 수 없음)',
      '  qa: 적용 (변경 집합을 구할 수 없음)',
      'QA 문서 생략: 없음',
      '다음 /cso (요청 시): 전체 (기록 없음)',
    ]);
  });
});

describe('W3 — 명령: status · approve-pr · check-meta', SANDBOX, () => {
  const csoRepo = sharedRepo(() => makeRepo({ csoApplicable: true, git: true }));
  const uvRepo = sharedRepo(() => makeRepo({ phase: 'user-verification', git: true }));
  const noGitRepo = sharedRepo(() => makeRepo({ git: false }));
  let origUvHead = '';
  let origUvMain = '';

  beforeAll(() => {
    origUvHead = git(uvRepo(), 'rev-parse', 'HEAD').trim();
    origUvMain = git(uvRepo(), 'rev-parse', 'refs/remotes/origin/main').trim();
  });

  it('옛 형식 상태 파일로 status가 적용 판정 표와 「다음 /cso (요청 시): 전체 (기록 없음)」을 출력하고, approve-pr이 판정을 낸다', () => {
    const repo = csoRepo();
    fs.copyFileSync(
      path.join(HERE, 'fixtures/workflow-state/user-verification-legacy.json'),
      statePath(repo),
    );
    const st = runWf(repo, ['status']);
    expect(st.status, st.stderr).toBe(0);
    expect(st.stdout).toContain('  meta: 해당 없음 (game/assets/** 변경 없음)');
    expect(st.stdout).toContain('  cso: 선택(요청 시 · .claude/wf-sandbox.mjs)');
    expect(st.stdout).toContain('다음 /cso (요청 시): 전체 (기록 없음)');

    const pr = runWf(repo, ['approve-pr']);
    expect(pr.status, pr.stderr).toBe(0);
    expect(stateOf(repo).phase).toBe('pr-ready');
  });

  it('cso_commit이 HEAD의 조상이면 status가 --diff --base 명령을 출력한다', () => {
    const repo = csoRepo();
    const base = git(repo, 'rev-parse', 'HEAD~1').trim();
    patchState(repo, { cso_commit: base });
    expect(runWf(repo, ['status']).stdout).toContain(
      `다음 /cso (요청 시): /cso --diff --base ${base}`,
    );
  });

  it('status의 마지막 줄은 「절차: …」이고, 명령 목록의 verify에 「(phase가 바뀌지 않음)」이 붙는다', () => {
    const repo = noGitRepo();
    patchState(repo, { phase: 'implementation' });
    const r = runWf(repo, ['status']);
    expect(lastLine(r.stdout)).toBe('절차: `pnpm wf steps implementation`');
    expect(r.stdout).toContain('verify (phase가 바뀌지 않음)');
  });

  it('git 저장소가 아니어도 status는 멈추지 않고 원인을 출력한다', () => {
    const r = runWf(noGitRepo(), ['status']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('기준을 구할 수 없어 모든 검사를 한다');
  });

  it('approve-pr은 적용 판정 표를 타입 검사보다 먼저 출력하고 pr-ready로 넘어간다', () => {
    const repo = uvRepo();
    const r = runWf(repo, ['approve-pr']);
    expect(r.status, r.stderr).toBe(0);
    const table = r.stdout.indexOf('  fullTypecheck: 해당 없음');
    const ts = r.stdout.indexOf('▶ 타입체크');
    expect(table).toBeGreaterThanOrEqual(0);
    expect(table).toBeLessThan(ts);
    expect(r.stdout).toContain('.meta 누락 검사 — 해당 없음');
    expect(stateOf(repo).phase).toBe('pr-ready');
  });

  it('approve-pr 거부 출력의 마지막 줄은 「절차: …」다', () => {
    // git 저장소가 아니면 변경 집합을 구할 수 없어 전체 타입 검사가 적용이고 범위는 logic-only다.
    const repo = noGitRepo();
    patchState(repo, { phase: 'user-verification' });
    const r = runWf(repo, ['approve-pr']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('logic-only');
    expect(lastLine(r.stderr)).toBe('절차: `pnpm wf steps user-verification`');
    expect(stateOf(repo).phase).toBe('user-verification');
  });

  it('.meta 검사가 해당 없어 approve-pr이 건너뛰어도 check-meta는 항상 검사한다', () => {
    // main에 이미 .meta 없는 자산이 있을 때 사용자가 일부러 부른 check-meta는 건너뛰지 않는다.
    const repo = uvRepo();
    try {
      write(repo, 'game/assets/a.png');
      git(repo, 'add', '-A');
      git(repo, 'commit', '--quiet', '-m', 'asset');
      git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
      const meta = runWf(repo, ['check-meta']);
      expect(meta.status).toBe(1);
      expect(meta.stderr).toContain('game/assets/a.png');
      expect(runWf(repo, ['approve-pr']).status).toBe(0);
    } finally {
      git(repo, 'reset', '--hard', '--quiet', origUvHead);
      git(repo, 'update-ref', 'refs/remotes/origin/main', origUvMain);
    }
  });

  it('없는 명령을 치면 「알 수 없는 명령」과 명령 목록을 출력한다', () => {
    const r = runWf(noGitRepo(), ['nope']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('알 수 없는 명령: nope');
    expect(r.stderr).toContain('verify (phase가 바뀌지 않음)');
  });
});
