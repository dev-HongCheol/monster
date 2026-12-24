/**
 * 워크플로우 다이어트 W2 — 통합 검사(`verify.mjs`) 단위 및 E2E 테스트.
 *
 * `WorkflowDiet.test.ts`에서 W2 통합 검사 절(`#8`·`#14`)을 분리해 병렬 실행한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { failureKind } from '../../.claude/lib/transition.mjs';
import {
  formatVerifyReport,
  makeRunners,
  runVerify,
  writeModeFor,
} from '../../.claude/lib/verify.mjs';
import {
  cleanupSandboxes,
  makeRepo,
  type RepoOptions,
  runWf,
  type SandboxState,
} from './helpers/WfSandbox';

/** 임시 저장소를 쓰는 절의 시간 제한. */
const SANDBOX = { timeout: 30_000 };

afterAll(cleanupSandboxes);

/** 실행기가 받는 `spawnSync` 결과 가운데 통합 검사 코드가 읽는 부분. */
interface SpawnResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error & { code?: string };
}

/**
 * vitest JSON 리포터 결과 파일. 덮어쓸 값만 받고 나머지는 「파일 두 개 전부 통과」로 채운다.
 * 파일 수는 `testResults`의 길이다 — `numTotalTestSuites`는 describe까지 센다.
 */
function vitestJson(over: Record<string, unknown> = {}): Record<string, unknown> {
  const passed = (name: string) => ({ name, status: 'passed', message: '', assertionResults: [] });
  return {
    numTotalTestSuites: 5,
    numPassedTestSuites: 5,
    numFailedTestSuites: 0,
    numPendingTestSuites: 0,
    numTotalTests: 6,
    numPassedTests: 5,
    numFailedTests: 0,
    numPendingTests: 1,
    numTodoTests: 0,
    success: true,
    testResults: [passed('tests/game/shared/A.test.ts'), passed('tests/game/shared/B.test.ts')],
    ...over,
  };
}

/** 가짜 `spawnSync`가 도구마다 돌려줄 답. vitest의 `file`은 결과 파일 내용(`null`이면 쓰지 않는다). */
interface SpawnAnswers {
  biomeCheck?: Partial<SpawnResult>;
  biomeLint?: Partial<SpawnResult>;
  tsc?: Partial<SpawnResult>;
  vitest?: Partial<SpawnResult> & { file?: unknown };
}

/**
 * `spawnSync` 자리에 넣는 가짜. 실행한 명령줄을 `calls`에 적고 도구별 답을 돌려준다.
 * vitest는 `--outputFile="<경로>"` 인자를 읽어 그 자리에 결과 파일을 쓴다.
 */
function fakeSpawn(answers: SpawnAnswers = {}, calls: string[] = []) {
  return (_cmd: string, args: string[]): SpawnResult => {
    const joined = args.join(' ');
    calls.push(joined);
    const ok = { status: 0, stdout: '', stderr: '' };
    if (joined.includes('biome check')) return { ...ok, ...answers.biomeCheck };
    if (joined.includes('biome lint')) return { ...ok, ...answers.biomeLint };
    if (joined.includes('tsc')) return { ...ok, ...answers.tsc };
    const { file = vitestJson(), ...rest } = answers.vitest ?? {};
    const arg = args.find((a) => a.startsWith('--outputFile='));
    if (arg && file !== null) {
      const out = arg.slice('--outputFile='.length).replace(/^"|"$/g, '');
      fs.writeFileSync(out, typeof file === 'string' ? file : JSON.stringify(file));
    }
    return { ...ok, ...rest };
  };
}

/** 검사 하나의 결과 상태(verify.mjs의 CheckStatus). */
type Status = 'pass' | 'fail' | 'format-only' | 'not-run';

/** 실행기 하나가 돌려주는 모양. 상태만 정한다. */
function runnerResult(status: Status) {
  return { status, summary: '', details: '', rerun: '' };
}

describe('W2 — runVerify: 통합 검사', () => {
  // fakeSpawn 단위 테스트는 game/temp/tsconfig.cocos.json이 없는 빈 폴더 하나만 공유하면 된다.
  let unitRoot = '';

  beforeAll(() => {
    unitRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-verify-unit-'));
  });

  afterAll(() => {
    fs.rmSync(unitRoot, { recursive: true, force: true });
  });

  /** 가짜 `spawnSync`로 만든 실행기로 통합 검사를 돌린다. */
  function verifyWith(answers: SpawnAnswers, write = true) {
    return runVerify(makeRunners({ root: unitRoot, spawn: fakeSpawn(answers) }), { write });
  }

  it('biome → 타입 검사 → vitest 순서로 셋을 다 돌린다 — 앞이 실패해도 멈추지 않는다', () => {
    const order: string[] = [];
    const runner = (name: string, status: Status) => () => {
      order.push(name);
      return runnerResult(status);
    };
    const r = runVerify({
      biome: runner('biome', 'fail'),
      typecheck: runner('typecheck', 'pass'),
      vitest: runner('vitest', 'pass'),
    });
    expect(order).toEqual(['biome', 'typecheck', 'vitest']);
    expect(r.ok).toBe(false);
    for (const k of ['biome', 'typecheck', 'vitest'] as const) {
      expect(typeof r.results[k].durationMs, k).toBe('number');
    }
  });

  it('write 값을 biome 실행기에 넘긴다', () => {
    const seen: boolean[] = [];
    const runners = {
      biome: (o: { write: boolean }) => {
        seen.push(o.write);
        return runnerResult('pass');
      },
      typecheck: () => runnerResult('pass'),
      vitest: () => runnerResult('pass'),
    };
    runVerify(runners, { write: false });
    runVerify(runners);
    expect(seen).toEqual([false, true]);
  });

  it('--no-write와 user-verification phase에서는 파일을 고치지 않는다', () => {
    expect(writeModeFor('implementation', [])).toBe(true);
    expect(writeModeFor('verification', [])).toBe(true);
    expect(writeModeFor('verification', ['--no-write'])).toBe(false);
    expect(writeModeFor('user-verification', [])).toBe(false);
  });

  it('전부 통과하면 검사마다 한 줄에 시간을 적고, vitest 줄에 개수 다섯 가지를 적는다', () => {
    const r = verifyWith({ biomeCheck: { stdout: 'Checked 3 files in 2ms. Fixed 2 files.\n' } });
    expect(r.ok).toBe(true);
    const out = formatVerifyReport(r).join('\n');
    expect(out).toMatch(/^biome: 통과 · 2개 파일을 고쳤다 \([\d,]+ms\)$/m);
    expect(out).toMatch(/^typecheck: 통과 · 범위 logic-only \([\d,]+ms\)$/m);
    expect(out).toMatch(
      /^vitest: 통과 · 파일 2개 · 통과 5 · 실패 0 · 파일 실패 0 · 스킵 1 \([\d,]+ms\)$/m,
    );
    expect(out).toMatch(/^합계 [\d,]+ms$/m);
    expect(out).not.toContain('다시 돌려 보기');
  });

  it('실패한 검사에만 상세 내용을 40줄까지 붙이고 다시 돌려 볼 명령을 적는다', () => {
    const long = Array.from({ length: 45 }, (_, i) => `error TS2322: 줄 ${i + 1}`).join('\n');
    const r = verifyWith({ tsc: { status: 2, stdout: long } });
    expect(r.ok).toBe(false);
    const out = formatVerifyReport(r).join('\n');
    expect(out).toMatch(/^typecheck: 실패/m);
    expect(out).toContain('줄 40');
    expect(out).not.toContain('줄 41');
    expect(out).toContain('…5줄 생략');
    expect(out).toContain('다시 돌려 보기: pnpm typecheck');
    expect(out).not.toContain('다시 돌려 보기: pnpm check');
  });

  it('pnpm을 찾지 못하면(ENOENT) 실행하지 못한 것으로 적는다', () => {
    const error = Object.assign(new Error('spawn pnpm ENOENT'), { code: 'ENOENT' });
    const r = verifyWith({ tsc: { status: null, error } });
    expect(r.results.typecheck.status).toBe('not-run');
    expect(formatVerifyReport(r).join('\n')).toContain('실행기 `typecheck`을 실행할 수 없다');
  });

  it.each([
    9009, 127,
  ])('셸이 %i로 끝나고 stdout이 비면 실행하지 못한 것이다 — stderr 첫 줄을 적는다', (code) => {
    const r = verifyWith({
      biomeCheck: { status: code, stderr: "'pnpm' is not recognized\n둘째 줄" },
    });
    expect(r.results.biome.status).toBe('not-run');
    const out = formatVerifyReport(r).join('\n');
    expect(out).toContain('`pnpm` 경로 확인');
    expect(out).toContain("'pnpm' is not recognized");
    expect(out).not.toContain('둘째 줄');
  });

  it('출력이 넘치면(ENOBUFS) 직접 돌려 보라고 적고 실패로 센다', () => {
    const error = Object.assign(new Error('spawnSync ENOBUFS'), { code: 'ENOBUFS' });
    const r = verifyWith({ tsc: { status: null, error } });
    expect(r.results.typecheck.status).toBe('fail');
    expect(formatVerifyReport(r).join('\n')).toContain(
      '출력이 너무 커서 잘렸다 — `pnpm typecheck`으로 직접 보라',
    );
  });

  it.each([
    ['결과 파일 없이 끝났다', null],
    ['결과 파일이 JSON이 아니다', '{깨진'],
  ])('vitest가 %s → 결과 없이 끝난 것으로 적는다', (_name, file) => {
    const r = verifyWith({ vitest: { file } });
    expect(r.results.vitest.status).toBe('not-run');
    expect(formatVerifyReport(r).join('\n')).toContain(
      '테스트 실행기가 결과 없이 끝났다 — `pnpm exec vitest run`으로 다시 돌려 보라',
    );
  });

  it('테스트 파일을 불러오다 죽으면(파일 실패 1 · 테스트 실패 0) 실패이고 그 메시지를 붙인다', () => {
    const file = vitestJson({
      numFailedTestSuites: 1,
      numFailedTests: 0,
      success: false,
      testResults: [
        {
          name: 'tests/game/shared/A.test.ts',
          status: 'failed',
          message: '불러오기 오류',
          assertionResults: [],
        },
      ],
    });
    const r = verifyWith({ vitest: { status: 1, file } });
    expect(r.results.vitest.status).toBe('fail');
    const out = formatVerifyReport(r).join('\n');
    expect(out).toMatch(/^vitest: 실패 · .*실패 0 · 파일 실패 1/m);
    expect(out).toContain('불러오기 오류');
    expect(out).toContain('다시 돌려 보기: pnpm exec vitest run tests/game/shared/A.test.ts');
  });

  it('종료 코드가 0이어도 결과 파일의 success가 거짓이면 실패다', () => {
    const r = verifyWith({ vitest: { status: 0, file: vitestJson({ success: false }) } });
    expect(r.results.vitest.status).toBe('fail');
  });

  it('vitest 실패에 tsconfig.cocos.json이 보이면 해결 방법 두 가지를 적는다', () => {
    const r = verifyWith({
      vitest: {
        status: 1,
        file: vitestJson({
          success: false,
          numFailedTestSuites: 1,
          testResults: [
            {
              name: 'tests/game/shared/B.test.ts',
              status: 'failed',
              message: 'Cannot find tsconfig.cocos.json',
              assertionResults: [],
            },
          ],
        }),
      },
    });
    const out = formatVerifyReport(r).join('\n');
    expect(out).toContain('Cocos Creator로 한 번 연다');
    expect(out).toContain('game/temp/tsconfig.cocos.json');
  });

  it('write: false에서 biome check가 실패하고 lint가 통과하면 형식 차이만 있는 것이다', () => {
    const r = verifyWith({ biomeCheck: { status: 1 }, biomeLint: { status: 0 } }, false);
    expect(r.results.biome.status).toBe('format-only');
    expect(failureKind(r)).toBe('format-only');
  });

  it('write: false에서 biome check와 lint가 모두 실패하면 린트 실패다', () => {
    const r = verifyWith({ biomeCheck: { status: 1 }, biomeLint: { status: 1 } }, false);
    expect(r.results.biome.status).toBe('fail');
    expect(failureKind(r)).toBe('real');
  });

  it('write: true면 biome check --write를 한 번만 돌린다 — 남은 실패는 린트 위반이다', () => {
    const calls: string[] = [];
    const spawn = fakeSpawn({ biomeCheck: { status: 1 } }, calls);
    const r = runVerify(makeRunners({ root: unitRoot, spawn }));
    expect(r.results.biome.status).toBe('fail');
    expect(calls.filter((c) => c.includes('biome'))).toEqual([
      'exec biome check --reporter=summary --write .',
    ]);
  });

  it('임시 폴더 경로에 따옴표가 있으면 명령줄을 만들지 않고 실패한다', () => {
    const r = runVerify(makeRunners({ root: unitRoot, spawn: fakeSpawn(), tmpRoot: 'C:\\a"b' }));
    expect(r.results.vitest.status).toBe('not-run');
    expect(formatVerifyReport(r).join('\n')).toContain(
      '임시 폴더 경로에 셸이 푸는 글자(따옴표 · $ · 백틱 · %)가 들어 있어 명령줄을 만들 수 없다: C:\\a"b',
    );
  });

  it('임시 폴더 경로에 $나 %가 있어도 명령줄을 만들지 않는다 — 셸이 큰따옴표 안에서도 푼다', () => {
    for (const tmpRoot of ['/tmp/$x', 'C:\\%TEMP%']) {
      const r = runVerify(makeRunners({ root: unitRoot, spawn: fakeSpawn(), tmpRoot }));
      expect(r.results.vitest.status, tmpRoot).toBe('not-run');
    }
  });
});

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

/** 판단 검사 두 개와 정본 기록이 다 찬 verification 저장소. */
function readyRepo(opts: RepoOptions = {}): string {
  const repo = makeRepo({ phase: 'verification', ...opts });
  patchState(repo, READY);
  return repo;
}

// 통합 검사까지 실제로 돌리는 테스트. Windows에서 한 건에 1~1.5초가 걸려 여섯 개 이하로 둔다(W2 §8).
describe('W2 — E2E: 통합 검사를 실제로 돌린다', SANDBOX, () => {
  const implRepo = sharedRepo(() =>
    makeRepo({ phase: 'implementation', csoApplicable: true, git: true }),
  );

  it('start-verification 성공 — verification으로 넘어가고 기록용 값 셋을 적고, 전체 /cso를 안내한다', () => {
    const repo = implRepo();
    const r = runWf(repo, ['start-verification']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/^vitest: 통과 · 파일 1개/m);
    expect(r.stdout).toContain('기록 없음');
    const s = stateOf(repo);
    expect(s.phase).toBe('verification');
    expect(s.verification).toMatchObject({ ts_check_clean: true, lint_clean: true });
    expect(s.ts_check_scope).toBe('logic-only');
  });

  it('start-verification 실패 — 넘어가지 않고 절차 문서를 찾아갈 한 줄로 끝낸다', () => {
    const repo = implRepo();
    const r = runWf(repo, ['start-verification'], { WF_SHIM_FAIL: 'vitest' });
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^vitest: 실패/m);
    expect(r.stderr).toContain('절차: `pnpm wf steps implementation`');
    expect(stateOf(repo).phase).toBe('implementation');
    expect(stateOf(repo).ts_check_scope).toBe('logic-only');
  });

  it('verify는 세 phase에서 돌고 phase와 판단 검사 기록을 건드리지 않는다', () => {
    const repo = makeRepo({ git: false });
    for (const phase of ['implementation', 'verification', 'user-verification']) {
      patchState(repo, { ...READY, phase, qa_doc_fingerprint: 'q' });
      const before = stateOf(repo);
      const r = runWf(repo, ['verify']);
      expect(r.status, `${phase}: ${r.stderr}`).toBe(0);
      const after = stateOf(repo);
      expect(after.phase).toBe(phase);
      expect(after.verification.cso_done).toBe(before.verification.cso_done);
      expect(after.verification.code_review_clean).toBe(before.verification.code_review_clean);
      expect(after.canon_skip_reason).toBe(before.canon_skip_reason);
      expect(after.canon_updated).toEqual(before.canon_updated);
      expect(after.qa_doc_fingerprint).toBe('q');
    }
  });

  it('pass review의 통합 검사가 실제로 실패하면 넘어가지 않고 판단 검사 결과를 지운다', () => {
    const repo = readyRepo({ git: false });
    const r = runWf(repo, ['pass', 'review'], { WF_SHIM_FAIL: 'vitest' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('판단 검사 결과를 지웠다');
    const s = stateOf(repo);
    expect(s.phase).toBe('verification');
    expect(s.verification).toMatchObject({ cso_done: false, code_review_clean: false });
    expect(s.canon_skip_reason).toBeNull();
    expect(s.qa_doc_fingerprint).toMatch(/^[0-9a-f]{16}$/);
  });

  it('pass review가 형식 차이만으로 실패하면 통과 표시를 남긴다', () => {
    const repo = readyRepo({ git: false });
    const r = runWf(repo, ['pass', 'review'], { WF_SHIM_FAIL: 'biome-format' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('형식 차이');
    const s = stateOf(repo);
    expect(s.phase).toBe('verification');
    expect(s.verification).toMatchObject({ cso_done: true, code_review_clean: true });
    expect(s.canon_skip_reason).toBe('바꾼 명세 없음');
  });

  it('skip-qa 뒤 game/** 변경이 생기면 QA 문서 없이는 pass review가 넘어가지 않는다', () => {
    const repo = readyRepo({ qaDoc: false, gameChange: true, git: true });
    patchState(repo, { qa_skip_reason: '문서만' });
    const r = runWf(repo, ['pass', 'review']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      '생략 사유가 더는 맞지 않는다: game/assets/scripts/x.ts — QA 문서가 필요하다: docs/qa/demo-test.md',
    );
    expect(stateOf(repo).phase).toBe('verification');
  });
});
