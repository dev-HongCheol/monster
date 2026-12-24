/**
 * 워크플로우 다이어트 W2 — 전이 판정(`transition.mjs`), 명령 및 레거시 상태 테스트.
 *
 * `WorkflowDiet.test.ts`에서 W2 전이·명령·레거시 절(`#9`~`#13`)을 분리하고,
 * `WfGateAndHookPolish.test.ts`의 `/cso` 선택 전환 E2E 고유 계약을 `#12`에 통합했다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { csoGuideLine, decideTransition, qaRequired } from '../../.claude/lib/transition.mjs';
import { cleanupSandboxes, git, makeRepo, runWf, type SandboxState } from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** 임시 저장소를 쓰는 절의 시간 제한. */
const SANDBOX = { timeout: 30_000 };

afterAll(cleanupSandboxes);

/** 검사 하나의 결과 상태(verify.mjs의 CheckStatus). */
type Status = 'pass' | 'fail' | 'format-only' | 'not-run';

/** 통합 검사 결과 모양. 실행기마다 상태만 정한다. */
function vr(biome: Status, typecheck: Status = 'pass', vitest: Status = 'pass') {
  const one = (status: Status) => ({ status, summary: '', details: '', rerun: '', durationMs: 1 });
  return {
    ok: biome === 'pass' && typecheck === 'pass' && vitest === 'pass',
    results: {
      biome: one(biome),
      typecheck: { ...one(typecheck), scope: typecheck === 'pass' ? 'full' : null },
      vitest: one(vitest),
    },
  };
}

/** 적용 판정 하나. */
function gate(applies: boolean) {
  return { applies, matches: applies ? ['x'] : [], rule: '' };
}

/** 판정 입력. 기본값은 「판단 검사 · 정본 기록이 다 찼고, `/cso` 해당, QA 문서 필요」다. */
function input(over: Record<string, unknown> = {}, verification: Record<string, boolean> = {}) {
  return {
    state: {
      phase: 'verification',
      verification: {
        cso_done: true,
        ts_check_clean: false,
        lint_clean: false,
        code_review_clean: true,
        ...verification,
      },
      canon_updated: [],
      canon_skip_reason: '없음',
      cso_commit: 'abc1234',
    },
    gates: { meta: gate(false), fullTypecheck: gate(false), cso: gate(true), qa: gate(false) },
    qa: { required: true, cause: 'no-skip' as const, matches: [] as string[], hint: '' },
    qaDocRel: 'docs/qa/demo-test.md',
    canonDeclared: true,
    csoCommand: '/cso --diff --base abc1234',
    qaFingerprint: 'f'.repeat(16),
    ...over,
  };
}

/** 막힌 단계 이름만 뽑는다. */
function stages(d: { blockers: Array<{ stage: string }> }): string[] {
  return d.blockers.map((b) => b.stage);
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

/** 판단 검사 두 개와 정본 기록이 다 찬 verification 상태. */
const READY: Record<string, unknown> = {
  ts_check_scope: 'full',
  canon_skip_reason: '바꾼 명세 없음',
  verification: {
    cso_done: true,
    ts_check_clean: true,
    lint_clean: true,
    code_review_clean: true,
  },
};

describe('W2 — decideTransition: 전이 판정', () => {
  it('모두 통과하면 user-verification으로 넘어가고 기록용 값 셋을 적는다', () => {
    const d = decideTransition(input({ qaClean: true, verifyResult: vr('pass') }));
    expect(d.transition).toBe(true);
    expect(d.blockers).toEqual([]);
    expect(d.patch).toEqual({
      phase: 'user-verification',
      ts_check_scope: 'full',
      verification: { ts_check_clean: true, lint_clean: true },
    });
  });

  it.each([
    ['타입', vr('pass', 'fail')],
    ['린트', vr('fail')],
    ['테스트', vr('pass', 'pass', 'fail')],
  ])('통합 검사가 %s로 실패하면 판단 검사 결과와 정본 기록을 지우고 QA 해시값을 적는다', (_n, result) => {
    const d = decideTransition(input({ qaClean: true, verifyResult: result }));
    expect(d.transition).toBe(false);
    expect(d.patch.verification).toMatchObject({ cso_done: false, code_review_clean: false });
    expect(d.patch.canon_updated).toEqual([]);
    expect(d.patch.canon_skip_reason).toBeNull();
    expect(d.patch.qa_doc_fingerprint).toBe('f'.repeat(16));
    expect(d.patch).not.toHaveProperty('cso_commit');
    expect(d.patch).toHaveProperty('ts_check_scope');
    expect(d.blockers[0].message).toContain('통합 검사 실패 — 판단 검사 결과를 지웠다');
    expect(d.blockers[0].message).toContain('/cso --diff --base abc1234');
  });

  it.each([
    ['형식 차이만', vr('format-only'), '형식 차이'],
    ['실행기를 실행하지 못함', vr('pass', 'not-run'), '실행 환경'],
    ['결과 없이 끝남', vr('pass', 'pass', 'not-run'), '실행 환경'],
  ])('%s이면 넘어가지 않되 통과 표시는 그대로다', (_n, result, word) => {
    const d = decideTransition(input({ qaClean: true, verifyResult: result }));
    expect(d.transition).toBe(false);
    expect(d.patch.verification).not.toHaveProperty('cso_done');
    expect(d.patch.verification).not.toHaveProperty('code_review_clean');
    expect(d.patch).not.toHaveProperty('canon_updated');
    expect(d.blockers[0].message).toContain(word);
  });

  it('/cso가 해당 없으면 cso_done이 거짓이어도 통과한다', () => {
    const base = input({ qaClean: true, verifyResult: vr('pass') }, { cso_done: false });
    const d = decideTransition({ ...base, gates: { ...base.gates, cso: gate(false) } });
    expect(d.transition).toBe(true);
  });

  it('기본(csoRequired 생략)에서는 cso_done이 거짓이어도 통과하고, csoRequired: true일 때만 막는다', () => {
    const allowed = decideTransition(
      input({ qaClean: true, verifyResult: vr('pass') }, { cso_done: false }),
    );
    expect(allowed.transition).toBe(true);

    const blocked = decideTransition({
      ...input({}, { cso_done: false }),
      csoRequired: true,
    });
    expect(blocked.transition).toBe(false);
    expect(blocked.needsQa).toBe(false);
    expect(blocked.needsVerify).toBe(false);
    expect(stages(blocked)).toEqual(['judgement']);
  });

  it('판단 검사가 다 찼고 QA 문서가 필요하면 needsQa다', () => {
    const d = decideTransition(input());
    expect(d.needsQa).toBe(true);
    expect(d.needsVerify).toBe(false);
  });

  it('QA 문서가 필요 없으면 QA 판정 없이 통합 검사로 간다', () => {
    const d = decideTransition(
      input({ qa: { required: false, cause: 'skip-valid', matches: [], hint: '' } }),
    );
    expect(d.needsQa).toBe(false);
    expect(d.needsVerify).toBe(true);
  });

  it('QA 문서가 없으면 막히고 통합 검사를 돌리지 않는다 — 사유가 있으면 사유가 맞지 않는다고 적는다', () => {
    const plain = decideTransition(input({ qaClean: 'missing' }));
    expect(plain.needsVerify).toBe(false);
    expect(plain.blockers[0].message).toBe('QA 문서가 없다: docs/qa/demo-test.md');

    const stale = decideTransition(
      input({
        qaClean: 'missing',
        qa: { required: true, cause: 'game-change', matches: ['game/a.ts'], hint: '' },
      }),
    );
    expect(stale.blockers[0].message).toBe(
      '생략 사유가 더는 맞지 않는다: game/a.ts — QA 문서가 필요하다: docs/qa/demo-test.md',
    );
  });

  it('QA 문서가 확정되지 않았거나 정본 갱신 기록이 없으면 막히고 통합 검사를 돌리지 않는다', () => {
    const qa = decideTransition(input({ qaClean: false }));
    expect(stages(qa)).toEqual(['qa']);
    expect(qa.needsVerify).toBe(false);

    const canon = decideTransition(input({ qaClean: true, canonDeclared: false }));
    expect(stages(canon)).toEqual(['canon']);
    expect(canon.needsVerify).toBe(false);
  });
});

describe('W2 — qaRequired: QA 문서가 필요한가', () => {
  const measurable = (paths: string[]) => ({
    measurable: true as const,
    base: 'abc',
    items: paths.map((p) => ({ status: 'A' as const, path: p })),
  });

  it('사유가 없으면 필요하다', () => {
    expect(qaRequired({}, measurable([])).required).toBe(true);
  });

  it('사유가 있고 game/** 변경이 없으면 생략해도 된다', () => {
    expect(qaRequired({ qa_skip_reason: '문서만' }, measurable(['docs/a.md'])).required).toBe(
      false,
    );
  });

  it('사유가 있어도 game/** 변경이 있으면 필요하다 — 해당한 파일을 든다', () => {
    const q = qaRequired({ qa_skip_reason: '문서만' }, measurable(['game/assets/a.png']));
    expect(q).toMatchObject({
      required: true,
      cause: 'game-change',
      matches: ['game/assets/a.png'],
    });
  });

  it('사유가 있어도 변경 집합을 구할 수 없으면 필요하다 — 원인별 안내를 든다', () => {
    const q = qaRequired(
      { qa_skip_reason: '문서만' },
      {
        measurable: false,
        reason: 'no-origin-main',
        hint: '기준을 구할 수 없어 모든 검사를 한다 — git fetch origin main',
      },
    );
    expect(q).toMatchObject({ required: true, cause: 'unmeasurable' });
    expect(q.hint).toContain('git fetch origin main');
  });
});

describe('W2 — csoGuideLine: 다음 /cso 안내', () => {
  it('해당 없음 · 바뀐 부분만 · 처음부터 전체를 구분한다', () => {
    expect(csoGuideLine({ cso: gate(false) }, { usable: true }, 'abc')).toContain('해당 없음');
    expect(csoGuideLine({ cso: gate(true) }, { usable: true }, 'abc')).toBe(
      '`/cso` 선택(요청 시) — 바뀐 부분만 다시 본다: `/cso --diff --base abc`',
    );
    expect(csoGuideLine({ cso: gate(true) }, { usable: true }, 'abc', true)).toBe(
      '`/cso`는 바뀐 부분만 다시 본다: `/cso --diff --base abc`',
    );
    const full = csoGuideLine({ cso: gate(true) }, { usable: false, reason: '기록 없음' }, null);
    expect(full).toContain('기록 없음');
    expect(full).not.toContain('--diff');
  });
});

describe('W2 — 명령: pass · invalidate · skip-qa · verify', SANDBOX, () => {
  // csoRepo는 qaDoc: false로 생성해 pass review 단독 전이의 qa_skip_reason 생략 조합도 검증한다.
  const csoRepo = sharedRepo(() => makeRepo({ csoApplicable: true, qaDoc: false, git: true }));
  const qaSetupRepo = sharedRepo(() => makeRepo({ phase: 'qa-setup', git: true }));
  let origCsoHead = '';
  let origQaMain = '';

  beforeAll(() => {
    origCsoHead = git(csoRepo(), 'rev-parse', 'HEAD').trim();
    origQaMain = git(qaSetupRepo(), 'rev-parse', 'refs/remotes/origin/main').trim();
  });

  it('pass ts · pass lint는 안내와 함께 실패한다', () => {
    const repo = makeRepo({ git: false });
    for (const check of ['ts', 'lint']) {
      const r = runWf(repo, ['pass', check]);
      expect(r.status, check).toBe(1);
      expect(r.stderr).toContain('타입·린트 결과는 통합 검사가 기록한다');
      expect(r.stderr).toContain('pnpm wf verify');
    }
  });

  it('/cso가 해당 없을 때 pass cso는 기준 커밋만 적고 cso_done은 거짓으로 둔다', () => {
    const repo = qaSetupRepo();
    patchState(repo, { phase: 'verification' });
    const r = runWf(repo, ['pass', 'cso']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('기준 커밋만 기록한다');
    const s = stateOf(repo);
    expect(s.cso_commit).toBe(git(repo, 'rev-parse', 'HEAD').trim());
    expect(s.verification.cso_done).toBe(false);
  });

  it('/cso를 해야 할 때 pass cso는 cso_done·cso_commit을 기록하고 직후 invalidate에서 cso_commit을 보존한다', () => {
    const repo = csoRepo();
    const r = runWf(repo, ['pass', 'cso']);
    expect(r.status, r.stderr).toBe(0);
    const head = git(repo, 'rev-parse', 'HEAD').trim();
    expect(r.stdout).toContain(`(HEAD ${git(repo, 'rev-parse', '--short', 'HEAD').trim()})`);
    const s = stateOf(repo);
    expect(s.phase).toBe('verification');
    expect(s.verification.cso_done).toBe(true);
    expect(s.cso_commit).toBe(head);
    expect((s.cso_commit as string).length).toBeGreaterThanOrEqual(7);

    // 실제 pass cso 직후 invalidate 연속 실행(WfGateAndHookPolish 고유 계약 이관).
    const inv = runWf(repo, ['invalidate']);
    expect(inv.status, inv.stderr).toBe(0);
    const afterInv = stateOf(repo);
    expect(afterInv.verification.cso_done).toBe(false);
    expect(afterInv.cso_commit).toBe(s.cso_commit);
  });

  it('invalidate는 /cso 통과 표시를 지우고 cso_commit과 기록용 값 셋은 남긴다', () => {
    const repo = csoRepo();
    const base = git(repo, 'rev-parse', 'HEAD~1').trim();
    patchState(repo, { ...READY, cso_commit: base });
    const r = runWf(repo, ['invalidate']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(`/cso --diff --base ${base}`);
    const s = stateOf(repo);
    expect(s.verification).toMatchObject({
      cso_done: false,
      code_review_clean: false,
      ts_check_clean: true,
      lint_clean: true,
    });
    expect(s.ts_check_scope).toBe('full');
    expect(s.cso_commit).toBe(base);
  });

  it('cso 대상 변경이 있어도 기본 선택 모드에서는 qaDoc 없이 유효 qa_skip_reason과 pass review만으로 전이한다', () => {
    // WfGateAndHookPolish의 qaDoc: false + qa_skip_reason 고유 조합 계약 통합.
    const repo = csoRepo();
    patchState(repo, { qa_skip_reason: '도구 변경만', canon_skip_reason: '없음' });
    const r = runWf(repo, ['pass', 'review']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('▶ 통합 검사');
    const s = stateOf(repo);
    expect(s.phase).toBe('user-verification');
    expect(s.verification.code_review_clean).toBe(true);
    expect(s.verification.cso_done).toBe(false);
  });

  it('cso_commit이 HEAD의 조상이 아니면(리베이스 뒤) invalidate가 전체 /cso를 안내한다', () => {
    const repo = csoRepo();
    try {
      git(repo, 'commit', '--quiet', '--allow-empty', '-m', 'c4');
      const gone = git(repo, 'rev-parse', 'HEAD').trim();
      git(repo, 'reset', '--hard', '--quiet', 'HEAD~1');
      git(repo, 'commit', '--quiet', '--allow-empty', '-m', 'c4 다시');
      patchState(repo, { ...READY, cso_commit: gone });
      const r = runWf(repo, ['invalidate']);
      expect(r.stdout).toContain('지금 HEAD의 조상이 아님');
      expect(r.stdout).not.toContain('--diff');
    } finally {
      git(repo, 'reset', '--hard', '--quiet', origCsoHead);
    }
  });

  it('skip-qa는 game/** 변경이 있으면 받지 않는다', () => {
    const repo = makeRepo({ phase: 'implementation', gameChange: true, git: true });
    const r = runWf(repo, ['skip-qa', '문서만 바뀐다']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('QA 문서가 필요하다: game/assets/scripts/x.ts');
    expect(r.stderr).toContain('절차: `pnpm wf steps implementation`');
    expect(stateOf(repo)).not.toHaveProperty('qa_skip_reason');
  });

  it('skip-qa는 사유를 적고, --clear 뒤 status는 「QA 문서 생략: 없음」을 출력한다', () => {
    const repo = qaSetupRepo();
    const set = runWf(repo, ['skip-qa', '문서만 바뀐다']);
    expect(set.status, set.stderr).toBe(0);
    expect(set.stdout).toContain('생략은 `game/**` 변경이 없는 동안만 유효하다');
    expect(stateOf(repo).qa_skip_reason).toBe('문서만 바뀐다');

    expect(runWf(repo, ['skip-qa', '--clear']).status).toBe(0);
    expect(stateOf(repo)).not.toHaveProperty('qa_skip_reason');
    expect(runWf(repo, ['status']).stdout).toContain('QA 문서 생략: 없음');
  });

  it('origin/main이 없으면 skip-qa가 변경 집합을 구할 수 없다는 안내와 함께 받지 않는다', () => {
    const repo = qaSetupRepo();
    try {
      git(repo, 'update-ref', '-d', 'refs/remotes/origin/main');
      const r = runWf(repo, ['skip-qa', '문서만 바뀐다']);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(
        '변경 집합을 구할 수 없어 QA 문서가 필요하다: docs/qa/demo-test.md',
      );
      expect(r.stderr).toContain('git fetch origin main');
    } finally {
      git(repo, 'update-ref', 'refs/remotes/origin/main', origQaMain);
    }
  });

  it('verify는 planning에서 거부한다', () => {
    const r = runWf(makeRepo({ phase: 'planning', git: false }), ['verify']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('코드를 검사하는 phase가 아니다');
  });
});

describe('W2 — 옛 형식 상태 파일(새 값이 없다)', SANDBOX, () => {
  const noQaRepo = sharedRepo(() =>
    makeRepo({ phase: 'qa-setup', testSkipped: true, qaDoc: false, git: false }),
  );
  const withQaRepo = sharedRepo(() => makeRepo({ phase: 'verification', git: false }));

  it('ready-impl은 QA 문서를 요구한다', () => {
    const r = runWf(noQaRepo(), ['ready-impl']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('QA 문서가 없다: docs/qa/demo-test.md');
    expect(r.stderr).toContain('절차: `pnpm wf steps qa-setup`');
  });

  it('pass는 QA 문서를 요구하고 통합 검사를 돌리지 않는다', () => {
    const repo = noQaRepo();
    patchState(repo, { ...READY, phase: 'verification' });
    const r = runWf(repo, ['pass', 'review']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('QA 문서가 없다: docs/qa/demo-test.md');
    expect(r.stdout).not.toContain('▶ 통합 검사');
  });

  it('status는 「QA 문서 생략: 없음」을 출력하고 멈추지 않는다', () => {
    const repo = withQaRepo();
    fs.copyFileSync(
      path.join(HERE, 'fixtures/workflow-state/user-verification-legacy.json'),
      statePath(repo),
    );
    const r = runWf(repo, ['status']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('QA 문서 생략: 없음');
  });

  it('invalidate는 전체 /cso를 안내한다', () => {
    const repo = withQaRepo();
    patchState(repo, READY);
    const r = runWf(repo, ['invalidate']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('기록 없음');
    expect(r.stdout).not.toContain('--diff');
  });
});
