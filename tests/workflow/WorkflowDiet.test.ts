/**
 * 워크플로우 다이어트 1단계(`feat/workflow-diet`) W1·W4 테스트.
 *
 * W1(변경 집합과 적용 판정 · 가드)과 W4(판정 코드 단일 위치)만 이 파일에 남긴다.
 * 나머지 묶음은 병렬 실행과 크기 규율을 위해 아래 도메인 파일로 분할했다.
 * - W2 통합 검사(`verify.mjs`): `tests/workflow/WorkflowVerify.test.ts`
 * - W2 전이 판정(`transition.mjs`)·명령·레거시: `tests/workflow/WorkflowTransition.test.ts`
 * - W3 `approve-pr`·`status`·`check-meta`: `tests/workflow/WorkflowStatusAndPr.test.ts`
 * - W8 편집 잠금 훅(`gate-scripts.mjs`): `tests/workflow/EditGateHook.test.ts`
 *
 * 이 파일은 프로세스를 직접 띄우지 않는다. git은 `helpers/WfSandbox.ts`를 거쳐 실행한다 —
 * 테스트 파일을 `/cso` 대상에서 빼는 조건이 그것이다(W1 §3).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applicableGates, collectChangeSet, csoBaseUsable } from '../../.claude/lib/change-set.mjs';
import { EDITABLE_PHASES, TEST_EDITABLE_PHASES } from '../../.claude/lib/phases.mjs';
import { cleanupSandboxes, git, makeRepo } from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

/** 임시 저장소를 쓰는 절의 시간 제한. */
const SANDBOX = { timeout: 30_000 };

type ChangeSet = ReturnType<typeof collectChangeSet>;
type Measured = Extract<ChangeSet, { measurable: true }>;
type Unmeasured = Extract<ChangeSet, { measurable: false }>;

/** 구할 수 있었다고 단언하고 좁힌 타입으로 돌려준다 — `base`·`items`를 읽기 위해서다. */
function measured(cs: ChangeSet): Measured {
  if (!cs.measurable) throw new Error(`변경 집합을 구하지 못했다: ${cs.hint}`);
  return cs;
}

/** 구할 수 없었다고 단언하고 좁힌 타입으로 돌려준다 — `hint`를 읽기 위해서다. */
function unmeasured(cs: ChangeSet): Unmeasured {
  if (cs.measurable) throw new Error('변경 집합을 구할 수 있었다 — 구할 수 없어야 하는 경우다');
  return cs;
}

// 절 안에서 돌려쓰는 저장소(`sharedRepo`)가 절이 끝날 때까지 살아 있어야 해서 파일이 끝날 때 지운다.
afterAll(cleanupSandboxes);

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

/**
 * 절 안의 테스트들이 저장소 하나를 돌려쓴다. 절이 시작할 때 `make`로 한 번 만들고, 테스트마다 상태
 * 파일만 만들었을 때 값으로 되돌린다.
 */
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

/** 손으로 적은 변경 집합. 적용 판정은 상태 글자를 보지 않아 전부 `A`로 둔다. */
function changeSet(...paths: string[]): Measured {
  return { measurable: true, base: 'abc123', items: paths.map((p) => ({ status: 'A', path: p })) };
}

/** `spawnSync`가 돌려주는 모양 가운데 변경 집합 코드가 읽는 부분. */
interface GitResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}

/** git 실행을 흉내 낸다. 실제 git으로 만들기 어려운 출력(`T`·`U` 상태 글자, 실행 실패)용이다. */
function fakeGit(answers: Record<string, Partial<GitResult>>) {
  return (args: string[]): GitResult => {
    const joined = args.join(' ');
    const key = Object.keys(answers).find((k) => joined.includes(k));
    return { status: 0, stdout: '', stderr: '', ...(key ? answers[key] : {}) };
  };
}

/** 갈라진 커밋이 있고 diff 출력만 다른 가짜 git. */
function fakeGitWithDiff(diff: string) {
  return fakeGit({
    '--verify': { stdout: 'abc123\n' },
    'merge-base': { stdout: 'abc123\n' },
    diff: { stdout: diff },
  });
}

/** 폴더 아래의 `.ts` 파일을 전부 모은다. */
function tsFilesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsFilesUnder(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------
// W1 — 변경 집합과 적용 판정
// ---------------------------------------------------------------------------

describe('W1 — collectChangeSet: 변경 집합', SANDBOX, () => {
  const repo = sharedRepo(() => makeRepo({ git: true }));
  const UNTRACKED_FILES = [
    'docs/new.md',
    'docs/moved.md',
    'docs/staged.md',
    'docs/새 문서 초안.md',
    'game/assets/art/a.png.meta',
  ];

  afterEach(() => {
    // 선택 실행·셔플에서도 순서에 흔들리지 않도록 작업 트리·인덱스와 미추적 임시 파일을 복원한다.
    git(repo(), 'reset', '--hard', '--quiet', 'HEAD');
    for (const rel of UNTRACKED_FILES) {
      fs.rmSync(path.join(repo(), rel), { force: true });
    }
  });

  it('기준은 origin/main과 갈라진 커밋이고, 상태 파일만 바뀐 저장소의 변경 집합은 비어 있다', () => {
    const cs = measured(collectChangeSet(repo()));
    expect(cs.base).toBe(git(repo(), 'rev-parse', 'origin/main').trim());
    expect(cs.items).toEqual([]);
  });

  it('상태 파일과 추적하지 않는 *.meta는 변경 집합에서 빠지고 적용 판정 4종도 false다', () => {
    // 상태 파일은 도구가 스스로 쓰는 파일이라 넣으면 모든 슬라이스가 `/cso`를 하게 되고,
    // 추적하지 않는 `.meta`는 Cocos가 만든 것이지 개발자가 바꾼 것이 아니다.
    write(repo(), '.claude/workflow-state.json', '{"phase":"verification"}\n');
    write(repo(), 'game/assets/art/a.png.meta');
    const cs = measured(collectChangeSet(repo()));
    expect(cs.items).toEqual([]);
    const paths = cs.items.map((i: { path: string }) => i.path);
    expect(paths).not.toContain('.claude/workflow-state.json');
    expect(paths).not.toContain('game/assets/art/a.png.meta');
    const gates = applicableGates(cs);
    for (const name of ['meta', 'fullTypecheck', 'cso', 'qa'] as const) {
      expect(gates[name].applies, name).toBe(false);
    }
  });

  it('추적 파일의 수정·새 파일·삭제를 M·A·D로 잡는다', () => {
    write(repo(), 'README.md', 'changed\n');
    write(repo(), 'docs/new.md');
    fs.rmSync(path.join(repo(), 'docs/development/workflow/README.md'));
    const cs = measured(collectChangeSet(repo()));
    expect(cs.items).toEqual(
      expect.arrayContaining([
        { status: 'M', path: 'README.md' },
        { status: 'A', path: 'docs/new.md' },
        { status: 'D', path: 'docs/development/workflow/README.md' },
      ]),
    );
  });

  it('이름을 바꾼 파일은 삭제 하나와 추가 하나로 잡는다', () => {
    // `--no-renames`가 없으면 한 항목이 세 조각(R100·옛 경로·새 경로)으로 나와 그 뒤 항목까지 오독한다.
    fs.renameSync(path.join(repo(), 'README.md'), path.join(repo(), 'docs/moved.md'));
    git(repo(), 'add', '-A');
    const cs = measured(collectChangeSet(repo()));
    expect(cs.items).toEqual(
      expect.arrayContaining([
        { status: 'D', path: 'README.md' },
        { status: 'A', path: 'docs/moved.md' },
      ]),
    );
    expect(cs.items.some((i: { status: string }) => !['A', 'M', 'D'].includes(i.status))).toBe(
      false,
    );
  });

  it('git add만 한 새 파일도 A로 잡는다', () => {
    write(repo(), 'docs/staged.md');
    git(repo(), 'add', 'docs/staged.md');
    expect(measured(collectChangeSet(repo())).items).toContainEqual({
      status: 'A',
      path: 'docs/staged.md',
    });
  });

  it('공백과 한글이 든 파일명을 그대로 돌려준다', () => {
    write(repo(), 'docs/새 문서 초안.md');
    expect(measured(collectChangeSet(repo())).items).toContainEqual({
      status: 'A',
      path: 'docs/새 문서 초안.md',
    });
  });

  it('--name-status의 T(파일 형식 변경)는 M으로 읽는다', () => {
    const cs = measured(collectChangeSet(ROOT, { run: fakeGitWithDiff('T\0tools/x.sh\0') }));
    expect(cs.items).toEqual([{ status: 'M', path: 'tools/x.sh' }]);
  });
});

describe('W1 — 변경 집합을 구할 수 없으면 모든 검사를 한다', SANDBOX, () => {
  /** 네 검사가 전부 「적용」인지. 건너뛰어도 되는지 알 수 없을 때는 건너뛰지 않는다. */
  function expectAllApply(cs: ChangeSet): void {
    const gates = applicableGates(cs);
    for (const name of ['meta', 'fullTypecheck', 'cso', 'qa'] as const) {
      expect(gates[name].applies, name).toBe(true);
    }
  }

  const repo = sharedRepo(() => makeRepo({ git: true }));

  it('origin/main 참조가 없다 → git fetch origin main', () => {
    git(repo(), 'update-ref', '-d', 'refs/remotes/origin/main');
    const cs = unmeasured(collectChangeSet(repo()));
    expect(cs.hint).toContain('git fetch origin main');
    expectAllApply(cs);
  });

  it('origin/main과 공통 조상이 없다 → git fetch --unshallow', () => {
    // 이때 `merge-base`는 종료 코드 1과 빈 출력을 내므로 따로 잡지 않으면 빈 기준으로 diff를 실행한다.
    git(repo(), 'checkout', '--orphan', 'unrelated');
    write(repo(), 'other.txt');
    git(repo(), 'add', '-A');
    git(repo(), 'commit', '--quiet', '-m', 'unrelated');
    const unrelated = git(repo(), 'rev-parse', 'HEAD').trim();
    git(repo(), 'switch', '--quiet', 'feat/demo');
    git(repo(), 'update-ref', 'refs/remotes/origin/main', unrelated);
    const cs = unmeasured(collectChangeSet(repo()));
    expect(cs.hint).toContain('git fetch --unshallow');
    expectAllApply(cs);
  });

  it('git 저장소가 아니다 → 저장소 루트에서 실행(여기는 git 저장소가 아니다)', () => {
    const dir = makeRepo({ git: false });
    const cs = unmeasured(collectChangeSet(dir));
    expect(cs.hint).toContain('여기는 git 저장소가 아니다');
    expectAllApply(cs);
  });

  it('하위 폴더에서 실행했다 → 저장소 루트에서 실행', () => {
    // 이 장비에서 git은 `F:/…`, Node는 `F:\…`를 내므로 경로 비교 대신 `--show-prefix`로 판정한다.
    const cs = unmeasured(collectChangeSet(path.join(repo(), 'docs')));
    expect(cs.hint).toContain('저장소 루트에서 실행');
    expect(cs.hint).not.toContain('여기는 git 저장소가 아니다');
    expectAllApply(cs);
  });

  it('git 출력을 받지 못했다 → stderr 첫 줄 + git status로 확인', () => {
    const run = fakeGit({
      'rev-parse': {
        status: null,
        stderr: 'spawn git ENOENT\n둘째 줄은 안 나온다',
        error: new Error('spawn git ENOENT'),
      },
    });
    const cs = unmeasured(collectChangeSet(ROOT, { run }));
    expect(cs.hint).toContain('spawn git ENOENT');
    expect(cs.hint).not.toContain('둘째 줄');
    expect(cs.hint).toContain('git status');
    expectAllApply(cs);
  });

  it('U 같은 알 수 없는 상태 글자 → 충돌을 풀고 다시', () => {
    const cs = unmeasured(collectChangeSet(ROOT, { run: fakeGitWithDiff('U\0x.txt\0') }));
    expect(cs.hint).toContain('충돌을 풀고 다시');
    expect(cs.hint).toContain('docs/development/troubleshooting/workflow-state-cross-machine.md');
    expectAllApply(cs);
  });
});

describe('W1 — applicableGates: 대표 변경 집합', () => {
  /** 바뀐 파일 하나와 기대 판정. 열 순서는 계획 W1 §4 표와 같다(meta · fullTypecheck · cso · QA). */
  const ROWS: Array<[string, string, boolean, boolean, boolean, boolean]> = [
    ['문서만(docs/**)', 'docs/x.md', false, false, false, false],
    ['도구만(tools/blender/**)', 'tools/blender/bake.py', false, false, true, false],
    ['도구만(.claude/workflow.mjs)', '.claude/workflow.mjs', false, false, true, false],
    ['게임 로직 테스트만(tests/game/**)', 'tests/game/spell/X.test.ts', false, false, false, false],
    [
      '워크플로우 테스트 파일만(tests/workflow/*.test.ts)',
      'tests/workflow/X.test.ts',
      false,
      false,
      false,
      false,
    ],
    [
      '테스트 도우미(tests/workflow/helpers/**)',
      'tests/workflow/helpers/x.ts',
      false,
      false,
      true,
      false,
    ],
    ['그림과 .meta만(game/assets/art/**)', 'game/assets/art/a.png', true, false, false, true],
    [
      '게임 TypeScript(game/assets/scripts/**)',
      'game/assets/scripts/a.ts',
      true,
      true,
      false,
      true,
    ],
    [
      '게임 프로젝트 설정만(game/settings/**)',
      'game/settings/v2/project.json',
      false,
      true,
      false,
      true,
    ],
  ];

  it.each(ROWS)('%s', (_name, changed, meta, fullTypecheck, cso, qa) => {
    const gates = applicableGates(changeSet(changed));
    expect(gates.meta.applies, 'meta').toBe(meta);
    expect(gates.fullTypecheck.applies, 'fullTypecheck').toBe(fullTypecheck);
    expect(gates.cso.applies, 'cso').toBe(cso);
    expect(gates.qa.applies, 'qa').toBe(qa);
  });

  it('적용이면 어느 파일 때문인지(matches)와 어느 경로 규칙인지(rule)를 든다', () => {
    const gates = applicableGates(changeSet('game/assets/scripts/a.ts'));
    expect(gates.meta.matches).toEqual(['game/assets/scripts/a.ts']);
    expect(gates.meta.rule).toBeTruthy();
    expect(gates.cso.matches).toEqual([]);
  });
});

describe('W1 — 적용 경로의 폴더 경계', () => {
  it('toolsmith/x는 tools/**에 해당하지 않는다', () => {
    expect(applicableGates(changeSet('toolsmith/x.txt')).cso.applies).toBe(false);
  });

  it('game/elsewhere/x.ts는 게임 전체 타입 검사에 해당한다 — 폴더가 아니라 확장자로 본다', () => {
    expect(applicableGates(changeSet('game/elsewhere/x.ts')).fullTypecheck.applies).toBe(true);
  });

  it('game/package.json은 루트 package.json 규칙이 아니라 game/package.json 규칙에 해당한다', () => {
    // 글롭은 경로의 처음부터 끝까지 맞춘다. 앞을 고정하지 않으면 하위 폴더 동명 파일까지 잡는다.
    const gates = applicableGates(changeSet('game/package.json'));
    expect(gates.cso.rule).toBe('game/package.json');
    expect(gates.fullTypecheck.rule).toBe('game/package.json');
  });

  it('대소문자만 다른 .Claude/는 같은 폴더로 본다', () => {
    // Windows 파일 시스템은 두 폴더를 구분하지 못해 실제로 만들 수 없으므로 git 출력을 흉내 낸다.
    const cs = collectChangeSet(ROOT, { run: fakeGitWithDiff('A\0.Claude/hooks/x.mjs\0') });
    expect(applicableGates(cs).cso.applies).toBe(true);
  });
});

describe('W1 — csoBaseUsable: cso_commit을 기준으로 쓸 수 있나', SANDBOX, () => {
  const repo = sharedRepo(() => makeRepo({ git: true }));

  it('값이 없으면 「기록 없음」이다', () => {
    expect(csoBaseUsable(null, repo())).toEqual({ usable: false, reason: '기록 없음' });
    expect(csoBaseUsable(undefined, repo())).toEqual({ usable: false, reason: '기록 없음' });
  });

  it('HEAD의 조상이면 쓸 수 있다', () => {
    const base = git(repo(), 'rev-parse', 'HEAD~1').trim();
    expect(csoBaseUsable(base, repo())).toEqual({ usable: true });
  });

  it('저장소에 없는 커밋이면 다른 이유를 단다', () => {
    expect(csoBaseUsable('0'.repeat(40), repo())).toEqual({
      usable: false,
      reason: '지금 저장소에 없는 커밋',
    });
  });

  it('조상이 아닌 커밋이면 그 이유를 단다', () => {
    git(repo(), 'checkout', '--orphan', 'unrelated');
    write(repo(), 'other.txt');
    git(repo(), 'add', '-A');
    git(repo(), 'commit', '--quiet', '-m', 'unrelated');
    const unrelated = git(repo(), 'rev-parse', 'HEAD').trim();
    git(repo(), 'switch', '--quiet', 'feat/demo');
    expect(csoBaseUsable(unrelated, repo())).toEqual({
      usable: false,
      reason: '지금 HEAD의 조상이 아님',
    });
  });
});

describe('W1 — 파일 내용으로 확인하는 것', () => {
  it('저장소 .gitignore에 Claude Code가 만드는 파일이 적혀 있다', () => {
    // biome은 저장소 `.gitignore`만 읽는다(`vcs.useIgnoreFile`).
    const lines = fs
      .readFileSync(path.join(ROOT, '.gitignore'), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim());
    for (const entry of [
      '.claude/settings.local.json',
      '.claude/scheduled_tasks.json',
      '.claude/scheduled_tasks.lock',
      '.claude/worktrees/',
      '.claude/checkpoints/',
      '.claude/mailbox/',
      '.claude/routines/.state/',
      '.claude/agent-registry.json',
      '.claude/agent-memory-local',
      '.claude/first-run',
      '.claude/assistant-daemon-state.json',
    ]) {
      expect(lines, entry).toContain(entry);
    }
  });

  it('게임 코드는 .json을 import하지 않는다', () => {
    // import하기 시작하면 JSON을 바꿔도 타입 검사 결과가 바뀌므로 `FULL_TYPECHECK_PATHS`를 넓힌다.
    const offenders = tsFilesUnder(path.join(ROOT, 'game/assets/scripts')).filter((f) =>
      /from\s+['"][^'"]+\.json['"]|import\(\s*['"][^'"]+\.json['"]/.test(
        fs.readFileSync(f, 'utf8'),
      ),
    );
    expect(offenders).toEqual([]);
  });

  it('helpers/·fixtures/ 밖의 tests/ 파일은 프로세스를 띄우지 않는다', () => {
    // 테스트 파일을 `/cso` 대상에서 빼는 조건이다. 동적 import나 간접 우회는 도우미 API 경계가 맡는다.
    const isHelperOrFixture = (f: string): boolean =>
      path
        .relative(ROOT, f)
        .split(path.sep)
        .some((seg) => seg === 'helpers' || seg === 'fixtures');
    const offenders = tsFilesUnder(path.join(ROOT, 'tests'))
      .filter((f) => !isHelperOrFixture(f))
      .filter((f) =>
        /['"](node:)?(child_process|worker_threads)['"]/.test(fs.readFileSync(f, 'utf8')),
      );
    expect(offenders.map((f) => path.relative(ROOT, f))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// W4 — 두 곳에 복사된 판정 코드를 하나로 합치기
// ---------------------------------------------------------------------------

describe('W4 — 판정 코드는 .claude/lib/ 한 곳에만 있다', () => {
  it('workflow.mjs가 canon.mjs · workflow-steps.mjs · phases.mjs를 import한다', () => {
    const src = fs.readFileSync(path.join(ROOT, '.claude/workflow.mjs'), 'utf8');
    for (const mod of ['./lib/canon.mjs', './lib/workflow-steps.mjs', './lib/phases.mjs']) {
      const escaped = mod.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(src, mod).toMatch(new RegExp(`from ["']${escaped}["']`));
    }
  });

  it.each([
    ['EDITABLE_PHASES', EDITABLE_PHASES],
    ['TEST_EDITABLE_PHASES', TEST_EDITABLE_PHASES],
  ])('훅의 %s 값이 phases.mjs와 같다 — 훅은 import하지 않고 값만 맞춘다', (name, phases) => {
    // PreToolUse 훅이 다른 파일 import에 실패해 종료 코드 2 외로 죽으면 편집을 막지 않는다.
    const hook = fs.readFileSync(path.join(ROOT, '.claude/hooks/gate-scripts.mjs'), 'utf8');
    const m = new RegExp(`\\b${name}\\s*=\\s*new Set\\(\\[([^\\]]*)\\]\\)`).exec(hook);
    expect(m).not.toBeNull();
    const inHook = [...(m as RegExpExecArray)[1].matchAll(/["']([^"']+)["']/g)]
      .map((x) => x[1])
      .sort();
    expect(inHook).toEqual([...phases].sort());
  });

  it('lint-staged 대상에 mjs가 있다', () => {
    // .claude/lib/*.mjs는 biome 검사 대상인데 커밋 훅에서 빠져 있으면 통합 검사에서만 실패한다.
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const patterns = Object.keys(pkg['lint-staged'] ?? {});
    expect(patterns.some((p) => /\bmjs\b/.test(p))).toBe(true);
  });
});
