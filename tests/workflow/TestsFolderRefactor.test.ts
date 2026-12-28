/**
 * `tests/` 4영역 세분화, `applicableGates` 경계, 재귀 테스트 탐색(`.claude/lib/test-discovery.mjs`)의
 * 단위·E2E 계약을 검증하는 가드 테스트.
 *
 * 프로세스를 직접 띄우지 않고 `node:fs`·`node:path`와 `./helpers/WfSandbox`만 사용한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { applicableGates } from '../../.claude/lib/change-set.mjs';
import {
  planReadyImplTarget,
  resolveExplicitTest,
  resolveFeatureTest,
  toPascal,
  validateExplicitTestPath,
} from '../../.claude/lib/test-discovery.mjs';
import { cleanupSandboxes, makeRepo, runWf } from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const TESTS_DIR = path.join(ROOT, 'tests');
const WORKFLOW_MJS = path.join(ROOT, '.claude', 'workflow.mjs');

const REQUIRED_GAME_DOMAINS = [
  'combat',
  'enemy',
  'lab',
  'player',
  'shared',
  'spell',
  'ui',
] as const;

const DOMAIN_NAME_RE = /^[a-z][a-z0-9-]*$/;
const RESERVED_DIRS = new Set(['helpers', 'fixtures']);
const SANDBOX = { timeout: 30_000 };

const tempDirs: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => {
  cleanupSandboxes();
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function makeTempTestsRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tests-discovery-'));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
  return dir;
}

function writeFile(root: string, rel: string, content = 'export {};\n'): string {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return full;
}

function readState(repo: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(repo, '.claude', 'workflow-state.json'), 'utf8'));
}

function changeSet(...paths: string[]) {
  return {
    measurable: true as const,
    base: 'abc123',
    items: paths.map((p) => ({ status: 'A' as const, path: p })),
  };
}

// ---------------------------------------------------------------------------
// 1. tests/ 4영역 구조 및 tests/game/ 도메인 가드
// ---------------------------------------------------------------------------

describe('tests/ 4영역 구조 및 tests/game/ 도메인 가드', () => {
  it('tests/ 루트에 .ts 파일이 없고 최상위 영역 폴더가 docs·game·tools·workflow 네 개다', () => {
    const entries = fs.readdirSync(TESTS_DIR, { withFileTypes: true });
    const rootTsFiles = entries
      .filter((e) => e.isFile() && (e.name.endsWith('.ts') || e.name.endsWith('.test.ts')))
      .map((e) => e.name);
    const topDirs = entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();

    expect(rootTsFiles).toEqual([]);
    expect(topDirs).toEqual(['docs', 'game', 'tools', 'workflow']);
  });

  it('tests/game/은 필수 7개 도메인을 포함하고 루트 테스트·중첩 폴더·빈 도메인을 허용하지 않는다', () => {
    const gameDir = path.join(TESTS_DIR, 'game');

    const entries = fs.readdirSync(gameDir, { withFileTypes: true });
    const rootTests = entries
      .filter((e) => e.isFile() && e.name.endsWith('.test.ts'))
      .map((e) => e.name);
    expect(rootTests).toEqual([]);

    const subDirs = entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    for (const domain of REQUIRED_GAME_DOMAINS) {
      expect(subDirs).toContain(domain);
    }

    for (const name of subDirs) {
      expect(name).toMatch(DOMAIN_NAME_RE);
      const subPath = path.join(gameDir, name);
      const children = fs.readdirSync(subPath, { withFileTypes: true });
      const nestedDirs = children.filter((c) => c.isDirectory()).map((c) => c.name);
      expect(nestedDirs, `tests/game/${name}/ 아래 중첩 디렉터리는 허용되지 않는다`).toEqual([]);

      if (!RESERVED_DIRS.has(name)) {
        const testFiles = children.filter((c) => c.isFile() && c.name.endsWith('.test.ts'));
        expect(
          testFiles.length,
          `tests/game/${name}/ 도메인 폴더에 최소 1개의 *.test.ts 파일이 있어야 한다`,
        ).toBeGreaterThan(0);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 2. 판정 모듈 단일 진실 및 applicableGates 경계 회귀
// ---------------------------------------------------------------------------

describe('판정 모듈 단일 진실 및 applicableGates 경계 회귀', () => {
  it('workflow.mjs는 ./lib/test-discovery.mjs를 import한다', () => {
    const src = fs.readFileSync(WORKFLOW_MJS, 'utf8');
    expect(src).toContain('./lib/test-discovery.mjs');
  });

  it('2단계 게임 테스트는 보안 감사(pass cso) 비대상이고 각 영역 helpers/는 대상이다', () => {
    expect(applicableGates(changeSet('tests/game/spell/X.test.ts')).cso.applies).toBe(false);
    expect(applicableGates(changeSet('tests/docs/helpers/DocFs.ts')).cso.applies).toBe(true);
    expect(applicableGates(changeSet('tests/tools/helpers/SpriteMetrics.ts')).cso.applies).toBe(
      true,
    );
    expect(applicableGates(changeSet('tests/game/helpers/I18nKeyGuard.ts')).cso.applies).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 3. resolveFeatureTest 단위 테스트 (정상 · 경계 · 보안)
// ---------------------------------------------------------------------------

describe('resolveFeatureTest 단위 테스트', () => {
  it('toPascal이 kebab-case·snake_case 슬러그를 PascalCase로 변환한다', () => {
    expect(toPascal('tests-folder-refactor')).toBe('TestsFolderRefactor');
    expect(toPascal('demo_feature')).toBe('DemoFeature');
  });

  it('1단계 영역과 2단계 게임 도메인 폴더에서 기능 테스트를 재귀 탐색한다', () => {
    const cases: Array<{ rel: string; slug: string }> = [
      { rel: 'tests/docs/AlphaDoc.test.ts', slug: 'alpha-doc' },
      { rel: 'tests/workflow/BetaFlow.test.ts', slug: 'beta-flow' },
      { rel: 'tests/tools/GammaTool.test.ts', slug: 'gamma-tool' },
      { rel: 'tests/game/spell/DeltaSpell.test.ts', slug: 'delta-spell' },
    ];

    for (const c of cases) {
      const root = makeTempTestsRoot();
      const full = writeFile(root, c.rel);
      const res = resolveFeatureTest(root, c.slug);
      expect(res.kind, c.rel).toBe('found');
      if (res.kind === 'found') {
        expect(res.rel).toBe(c.rel);
        expect(path.resolve(res.path)).toBe(path.resolve(full));
      }
    }
  });

  it('helpers·fixtures·루트 직계 파일·대소문자 불일치는 missing으로 처리한다', () => {
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/IgnoredCase.test.ts');
    writeFile(root, 'tests/workflow/helpers/IgnoredCase.test.ts');
    writeFile(root, 'tests/workflow/fixtures/IgnoredCase.test.ts');
    writeFile(root, 'tests/game/spell/ignoredcase.test.ts');

    const res = resolveFeatureTest(root, 'ignored-case');
    expect(res.kind).toBe('missing');
  });

  it('서로 다른 폴더에 동일 파일명이 있으면 ambiguous와 정렬된 후보 목록을 반환한다', () => {
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/workflow/DupCase.test.ts');
    writeFile(root, 'tests/game/spell/DupCase.test.ts');

    const res = resolveFeatureTest(root, 'dup-case');
    expect(res.kind).toBe('ambiguous');
    if (res.kind === 'ambiguous') {
      expect(res.matches).toEqual([
        'tests/game/spell/DupCase.test.ts',
        'tests/workflow/DupCase.test.ts',
      ]);
    }
  });

  it('경로 순회·셸 메타문자·공백·제어문자 슬러그는 invalid로 조기 차단한다', () => {
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/game/spell/Evil.test.ts');

    for (const badSlug of ['../evil', 'a/b', 'a\\b', 'demo$evil', 'a;b', 'bad slug', 'x\ny']) {
      const res = resolveFeatureTest(root, badSlug);
      expect(res.kind, `slug=${JSON.stringify(badSlug)}`).toBe('invalid');
    }
  });

  it('tests/ 밖을 가리키는 파일 심볼릭 링크는 found로 반환하지 않는다', () => {
    const root = makeTempTestsRoot();
    const outside = writeFile(root, 'outside/LinkTarget.test.ts');
    const linkDir = path.join(root, 'tests', 'game', 'spell');
    fs.mkdirSync(linkDir, { recursive: true });
    const linkPath = path.join(linkDir, 'LinkTarget.test.ts');

    let symlinkCreated = false;
    try {
      fs.symlinkSync(outside, linkPath, 'file');
      symlinkCreated = true;
    } catch {
      // Windows 비관리자 환경처럼 파일 심볼릭 링크 생성 권한이 없으면 생성 여부 확인 후 건너뛴다.
      symlinkCreated = false;
    }

    if (!symlinkCreated) {
      return;
    }

    const res = resolveFeatureTest(root, 'link-target');
    expect(res.kind === 'invalid' || res.kind === 'missing').toBe(true);
  });

  it('tests/ 자체가 외부 디렉터리를 가리키는 심볼릭 링크·정션이면 invalid로 차단한다', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tests-root-link-'));
    tempDirs.push(root);
    const outsideTests = path.join(root, 'outside-tests');
    writeFile(outsideTests, 'game/spell/EscapeCase.test.ts');

    const linkedTests = path.join(root, 'tests');
    let linkCreated = false;
    try {
      fs.symlinkSync(outsideTests, linkedTests, process.platform === 'win32' ? 'junction' : 'dir');
      linkCreated = true;
    } catch {
      linkCreated = false;
    }

    if (!linkCreated) {
      return;
    }

    const res = resolveFeatureTest(root, 'escape-case');
    expect(res.kind).toBe('invalid');
  });

  it('하위 디렉터리나 tests/ 조회가 EACCES로 실패하면 중복 차단을 우회하지 않고 invalid를 반환한다', () => {
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/game/spell/PermCase.test.ts');
    writeFile(root, 'tests/workflow/PermCase.test.ts');

    const realReaddirSync = fs.readdirSync.bind(fs);
    const targetBlockedDir = path.join(root, 'tests', 'workflow');
    const spySub = vi.spyOn(fs, 'readdirSync').mockImplementation(((
      p: fs.PathLike,
      ...rest: unknown[]
    ) => {
      if (path.resolve(String(p)) === path.resolve(targetBlockedDir)) {
        const err = Object.assign(new Error('permission denied'), { code: 'EACCES' });
        throw err;
      }
      return (realReaddirSync as (...args: unknown[]) => unknown)(p, ...rest);
    }) as typeof fs.readdirSync);

    const subRes = resolveFeatureTest(root, 'perm-case');
    expect(subRes.kind).toBe('invalid');
    spySub.mockRestore();

    const testsRoot = path.join(root, 'tests');
    const spyTop = vi.spyOn(fs, 'readdirSync').mockImplementation(((
      p: fs.PathLike,
      ...rest: unknown[]
    ) => {
      if (path.resolve(String(p)) === path.resolve(testsRoot)) {
        const err = Object.assign(new Error('permission denied'), { code: 'EACCES' });
        throw err;
      }
      return (realReaddirSync as (...args: unknown[]) => unknown)(p, ...rest);
    }) as typeof fs.readdirSync);

    const topRes = resolveFeatureTest(root, 'perm-case');
    expect(topRes.kind).toBe('invalid');
    spyTop.mockRestore();
  });

  it('tests/ 디렉터리가 ENOENT로 실제로 없으면 missing을 반환한다', () => {
    const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tests-missing-'));
    tempDirs.push(emptyRoot);

    const res = resolveFeatureTest(emptyRoot, 'missing-case');
    expect(res.kind).toBe('missing');
  });
});

// ---------------------------------------------------------------------------
// 4. 워크플로 CLI 샌드박스 E2E (WfSandbox + fake-pnpm.mjs)
// ---------------------------------------------------------------------------

describe('워크플로 CLI 샌드박스 E2E', SANDBOX, () => {
  it('tests/game/spell/의 RED 테스트를 재귀 탐색해 ready-impl로 implementation에 전이한다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: false,
      qaDoc: true,
    });
    writeFile(repo, 'tests/game/spell/DemoFeature.test.ts', 'export {};\n');

    const res = runWf(repo, ['ready-impl'], {
      WF_SHIM_FAIL: 'vitest-red',
      WF_SHIM_EXPECT_TEST: 'tests/game/spell/DemoFeature.test.ts',
    });
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain('tests/game/spell/DemoFeature.test.ts');
    expect(readState(repo).phase).toBe('implementation');
  });

  it('QA 문서가 필수여도 경로 순회 슬러그는 QA 경로 확인 전에 ready-impl에서 차단한다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: true,
      qaDoc: false,
    });
    const statePath = path.join(repo, '.claude', 'workflow-state.json');
    const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>;
    state.feature = '../../outside-evil';
    state.qa_skip_reason = null;
    fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

    const res = runWf(repo, ['ready-impl']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('허용되지 않는 테스트 경로');
    expect(res.stderr).toContain('vitest를 실행하지 못해 RED를 확인할 수 없습니다');
    expect(res.stderr).not.toContain('QA 문서');
    expect(readState(repo).phase).toBe('qa-setup');
  });

  it('동일 이름 테스트가 두 폴더에 중복 배치되면 ready-impl이 ambiguous 오류로 차단한다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: false,
      qaDoc: true,
    });
    writeFile(repo, 'tests/game/spell/DemoFeature.test.ts', 'export {};\n');
    writeFile(repo, 'tests/workflow/DemoFeature.test.ts', 'export {};\n');

    const res = runWf(repo, ['ready-impl'], { WF_SHIM_FAIL: 'vitest-red' });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('tests/game/spell/DemoFeature.test.ts');
    expect(res.stderr).toContain('tests/workflow/DemoFeature.test.ts');
    expect(readState(repo).phase).toBe('qa-setup');
  });

  it('명시 소유 테스트 경로의 RED 실패로 ready-impl이 implementation에 전이한다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: false,
      qaDoc: true,
      git: false,
    });
    writeFile(repo, 'tests/game/player/SaveData.test.ts');

    const res = runWf(repo, ['ready-impl', 'tests/game/player/SaveData.test.ts'], {
      WF_SHIM_FAIL: 'vitest-red',
      WF_SHIM_EXPECT_TEST: 'tests/game/player/SaveData.test.ts',
    });
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain('ready-impl tests/game/player/SaveData.test.ts');
    expect(readState(repo).phase).toBe('implementation');
  });

  it('명시 소유 테스트가 GREEN이면 ready-impl이 차단된다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: false,
      qaDoc: true,
      git: false,
    });
    writeFile(repo, 'tests/game/player/SaveData.test.ts');

    const res = runWf(repo, ['ready-impl', 'tests/game/player/SaveData.test.ts']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('RED가 아닙니다');
    expect(readState(repo).phase).toBe('qa-setup');
  });

  it('명시 경로가 복수 파일 수집 또는 다른 파일 실패이면 ready-impl이 차단된다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: false,
      qaDoc: true,
      git: false,
    });
    writeFile(repo, 'tests/game/player/SaveData.test.ts');

    const multi = runWf(repo, ['ready-impl', 'tests/game/player/SaveData.test.ts'], {
      WF_SHIM_FAIL: 'vitest-red-multi',
      WF_SHIM_EXPECT_TEST: 'tests/game/player/SaveData.test.ts',
    });
    expect(multi.status).toBe(1);
    expect(multi.stderr).toContain('수집 파일 수가 1개가 아니다: 2개');
    expect(readState(repo).phase).toBe('qa-setup');

    const wrong = runWf(repo, ['ready-impl', 'tests/game/player/SaveData.test.ts'], {
      WF_SHIM_FAIL: 'vitest-red-wrong-file',
      WF_SHIM_EXPECT_TEST: 'tests/game/player/SaveData.test.ts',
    });
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain('tests/workflow/Other.test.ts');
    expect(readState(repo).phase).toBe('qa-setup');
  });

  it('test_skipped=true 상태에서 명시 경로를 넘기면 vitest를 실행하지 않고 차단한다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: true,
      qaDoc: true,
      git: false,
    });
    writeFile(repo, 'tests/game/player/SaveData.test.ts');

    const res = runWf(repo, ['ready-impl', 'tests/game/player/SaveData.test.ts'], {
      WF_SHIM_FAIL: 'vitest-must-not-run',
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('test_skipped=true');
    expect(readState(repo).phase).toBe('qa-setup');
  });

  it('인자 2개 이상을 넘기면 vitest를 실행하지 않고 사용법 오류로 차단한다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: false,
      qaDoc: true,
      git: false,
    });

    const res = runWf(
      repo,
      ['ready-impl', 'tests/game/player/A.test.ts', 'tests/game/player/B.test.ts'],
      { WF_SHIM_FAIL: 'vitest-must-not-run' },
    );
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('사용법: pnpm wf ready-impl');
    expect(readState(repo).phase).toBe('qa-setup');
  });

  it('존재하지 않는 명시 경로는 자동 탐색으로 폴백하지 않고 vitest 없이 차단한다', () => {
    const repo = makeRepo({
      phase: 'qa-setup',
      feature: 'demo-feature',
      testSkipped: false,
      qaDoc: true,
      git: false,
    });
    writeFile(repo, 'tests/workflow/DemoFeature.test.ts');

    const res = runWf(repo, ['ready-impl', 'tests/game/player/Missing.test.ts'], {
      WF_SHIM_FAIL: 'vitest-must-not-run',
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('지정한 테스트 파일 없음: tests/game/player/Missing.test.ts');
    expect(readState(repo).phase).toBe('qa-setup');
  });
});

// ---------------------------------------------------------------------------
// 5. 명시 테스트 경로 순수 단위 검증 & 파일 시스템 보안 경계
// ---------------------------------------------------------------------------

function isCaseInsensitiveFs(dir: string): boolean {
  const lower = path.join(dir, 'case-probe-a');
  const upper = path.join(dir, 'CASE-PROBE-A');
  fs.writeFileSync(lower, 'x');
  try {
    return fs.existsSync(upper);
  } finally {
    fs.rmSync(lower, { force: true });
  }
}

function trySymlink(target: string, linkPath: string, type: 'file' | 'dir' | 'junction'): boolean {
  try {
    fs.symlinkSync(target, linkPath, type);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return false;
    throw err;
  }
}

describe('validateExplicitTestPath — 순수 경로 정책 매트릭스', () => {
  it.each([
    'tests/docs/Check.test.ts',
    'tests/tools/Check.test.ts',
    'tests/workflow/Check.test.ts',
    'tests/workflow/a/b/c/Ok.test.ts',
    'tests/game/player/SaveData.test.ts',
    'tests/game/my-domain-2/Ok.test.ts',
  ])('허용 경로 통과: %s', (target) => {
    expect(validateExplicitTestPath(target).ok).toBe(true);
  });

  it.each([
    ['비허용 영역', 'tests/unknown/A.test.ts'],
    ['게임 도메인 누락', 'tests/game/A.test.ts'],
    ['게임 중첩 폴더', 'tests/game/player/sub/A.test.ts'],
    ['게임 대문자 도메인', 'tests/game/Player/A.test.ts'],
    ['게임 예약 도메인', 'tests/game/helpers/A.test.ts'],
    ['깊이 5 초과', 'tests/workflow/a/b/c/d/TooDeep.test.ts'],
    ['빈 문자열', ''],
    ['비문자열', 123 as unknown as string],
    ['tests 루트 직계 파일', 'tests/RootFile.test.ts'],
    ['Windows 역슬래시', 'tests\\workflow\\A.test.ts'],
    ['드라이브 문자', 'C:/tests/workflow/A.test.ts'],
    ['경로 순회', 'tests/workflow/../game/player/A.test.ts'],
    ['CLI 옵션 --config', '--config'],
    ['CLI 옵션 -c', '-c'],
    ['셸 메타문자', 'tests/workflow/A;rm.test.ts'],
    ['공백 포함', 'tests/workflow/A B.test.ts'],
    ['개행 포함', 'tests/workflow/A\nB.test.ts'],
    ['.test.ts 미종료', 'tests/workflow/A.ts'],
    ['예약 폴더 helpers', 'tests/workflow/helpers/A.test.ts'],
    ['예약 폴더 Helpers', 'tests/workflow/Helpers/A.test.ts'],
    ['예약 폴더 Fixtures', 'tests/workflow/Fixtures/A.test.ts'],
    ['예약 폴더 NODE_MODULES', 'tests/workflow/NODE_MODULES/A.test.ts'],
    ['숨김 디렉터리', 'tests/workflow/.hidden/A.test.ts'],
    ['숨김 파일', 'tests/workflow/.Hidden.test.ts'],
    ['이중 점 파일명', 'tests/workflow/..test.ts'],
  ])('비허용 경로 차단(%s): %s', (_label, target) => {
    expect(validateExplicitTestPath(target).ok).toBe(false);
  });
});

describe('planReadyImplTarget — 순수 인자·상태 판정 매트릭스', () => {
  it.each([
    {
      name: '불량 슬러그는 최우선 차단',
      input: { args: [], feature: '../evil', testSkipped: true },
      expectedKind: 'invalid',
    },
    {
      name: '인자 2개 이상은 usage invalid',
      input: {
        args: ['tests/workflow/A.test.ts', 'tests/workflow/B.test.ts'],
        feature: 'demo',
        testSkipped: false,
      },
      expectedKind: 'invalid',
      expectedUsage: true,
    },
    {
      name: 'testSkipped=true + 명시 경로는 충돌 차단',
      input: { args: ['tests/workflow/A.test.ts'], feature: 'demo', testSkipped: true },
      expectedKind: 'invalid',
    },
    {
      name: 'testSkipped=true + 인자 없음은 skip',
      input: { args: [], feature: 'demo', testSkipped: true },
      expectedKind: 'skip',
    },
    {
      name: 'testSkipped=false + 인자 없음은 auto',
      input: { args: [], feature: 'demo', testSkipped: false },
      expectedKind: 'auto',
    },
    {
      name: 'testSkipped=false + 정상 명시 경로는 explicit',
      input: { args: ['tests/game/player/SaveData.test.ts'], feature: 'demo', testSkipped: false },
      expectedKind: 'explicit',
    },
    {
      name: 'testSkipped=false + 비허용 명시 경로는 invalid',
      input: { args: ['tests/unknown/A.test.ts'], feature: 'demo', testSkipped: false },
      expectedKind: 'invalid',
    },
  ])('$name', ({ input, expectedKind, expectedUsage }) => {
    const plan = planReadyImplTarget(input);
    expect(plan.kind).toBe(expectedKind);
    if (expectedUsage) {
      expect(plan.kind === 'invalid' && plan.usage).toBe(true);
    }
  });
});

describe('resolveExplicitTest·resolveFeatureTest — 파일 시스템 보안 경계', () => {
  it('허용된 명시 경로를 찾고, 부재 경로·중간 폴더·tests/는 missing을 반환한다', () => {
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/game/player/SaveData.test.ts');
    writeFile(root, 'tests/workflow/a/b/c/Deep.test.ts');

    expect(resolveExplicitTest(root, 'tests/game/player/SaveData.test.ts').kind).toBe('found');
    expect(resolveExplicitTest(root, 'tests/workflow/a/b/c/Deep.test.ts').kind).toBe('found');
    expect(resolveExplicitTest(root, 'tests/game/player/Nope.test.ts').kind).toBe('missing');
    expect(resolveExplicitTest(root, 'tests/docs/missing-dir/Nope.test.ts').kind).toBe('missing');

    const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tests-explicit-empty-'));
    tempDirs.push(emptyRoot);
    expect(resolveExplicitTest(emptyRoot, 'tests/workflow/A.test.ts').kind).toBe('missing');
  });

  it('파일명 및 tests/ 루트 대소문자 불일치를 FS 특성에 맞춰 판정한다', () => {
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/game/player/SaveData.test.ts');
    const insensitive = isCaseInsensitiveFs(root);

    const fileRes = resolveExplicitTest(root, 'tests/game/player/savedata.test.ts');
    if (insensitive) {
      expect(fileRes.kind).toBe('invalid');
      if (fileRes.kind === 'invalid') {
        expect(fileRes.reason).toContain('tests/game/player/SaveData.test.ts');
      }
    } else {
      expect(fileRes.kind).toBe('missing');
    }

    if (insensitive) {
      const upperRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tests-upper-'));
      tempDirs.push(upperRoot);
      writeFile(upperRoot, 'Tests/workflow/Ok.test.ts');
      const rootCaseRes = resolveExplicitTest(upperRoot, 'tests/workflow/Ok.test.ts');
      expect(rootCaseRes.kind).toBe('invalid');
      if (rootCaseRes.kind === 'invalid') {
        expect(rootCaseRes.reason).toContain('Tests');
      }
    }
  });

  it('대상 자리가 디렉터리거나 중간 자리가 일반 파일이면 invalid를 반환한다', () => {
    const root = makeTempTestsRoot();
    fs.mkdirSync(path.join(root, 'tests/workflow/AsDir.test.ts'), { recursive: true });
    writeFile(root, 'tests/workflow/as-file');

    expect(resolveExplicitTest(root, 'tests/workflow/AsDir.test.ts').kind).toBe('invalid');
    expect(resolveExplicitTest(root, 'tests/workflow/as-file/Child.test.ts').kind).toBe('invalid');
  });

  it('tests/·중간 디렉터리·대상 파일의 심볼릭 링크·정션과 하드 링크를 차단한다', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'tests-link-outside-'));
    tempDirs.push(outside);
    const outsideFile = writeFile(outside, 'Evil.test.ts');
    const outsideDir = path.join(outside, 'sub');
    fs.mkdirSync(outsideDir, { recursive: true });
    writeFile(outsideDir, 'Inside.test.ts');

    const root1 = fs.mkdtempSync(path.join(os.tmpdir(), 'tests-link-root-'));
    tempDirs.push(root1);
    if (
      trySymlink(
        outside,
        path.join(root1, 'tests'),
        process.platform === 'win32' ? 'junction' : 'dir',
      )
    ) {
      expect(resolveExplicitTest(root1, 'tests/workflow/Evil.test.ts').kind).toBe('invalid');
    }

    const root2 = makeTempTestsRoot();
    fs.mkdirSync(path.join(root2, 'tests/workflow'), { recursive: true });
    if (
      trySymlink(
        outsideDir,
        path.join(root2, 'tests/workflow/linked'),
        process.platform === 'win32' ? 'junction' : 'dir',
      )
    ) {
      expect(resolveExplicitTest(root2, 'tests/workflow/linked/Inside.test.ts').kind).toBe(
        'invalid',
      );
    }

    const linkFile = path.join(root2, 'tests/workflow/SymFile.test.ts');
    if (trySymlink(outsideFile, linkFile, 'file')) {
      expect(resolveExplicitTest(root2, 'tests/workflow/SymFile.test.ts').kind).toBe('invalid');
    }

    const hardLinkPath = path.join(root2, 'tests/workflow/HardLink.test.ts');
    let linked = false;
    try {
      fs.linkSync(outsideFile, hardLinkPath);
      linked = true;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'EPERM' && code !== 'EACCES') throw err;
    }
    if (linked) {
      expect(resolveExplicitTest(root2, 'tests/workflow/HardLink.test.ts').kind).toBe('invalid');
    }
  });

  it('lstatSync·realpathSync.native·openSync 오류를 invalid로 닫고 resolveFeatureTest도 Helpers/ 및 읽기 ACL 오류를 일관되게 처리한다', () => {
    const root = makeTempTestsRoot();
    const target = writeFile(root, 'tests/workflow/PermCase.test.ts');
    writeFile(root, 'tests/workflow/Helpers/Ignored.test.ts');

    // Helpers/ 대소문자 변형은 자동 탐색에서도 무시된다.
    expect(resolveFeatureTest(root, 'ignored').kind).toBe('missing');

    // 정상 열기 시 fd를 반드시 닫는지 확인한다.
    const closeSpy = vi.spyOn(fs, 'closeSync');
    expect(resolveExplicitTest(root, 'tests/workflow/PermCase.test.ts').kind).toBe('found');
    expect(closeSpy).toHaveBeenCalledTimes(1);
    closeSpy.mockRestore();

    const realLstat = fs.lstatSync;
    const lstatSpy = vi.spyOn(fs, 'lstatSync').mockImplementation(((p: fs.PathLike) => {
      if (path.resolve(String(p)) === path.resolve(target)) {
        throw Object.assign(new Error('perm'), { code: 'EACCES' });
      }
      return realLstat(p);
    }) as typeof fs.lstatSync);
    expect(resolveExplicitTest(root, 'tests/workflow/PermCase.test.ts').kind).toBe('invalid');
    lstatSpy.mockRestore();

    const realRealpathNative = fs.realpathSync.native;
    const rpSpy = vi.spyOn(fs.realpathSync, 'native').mockImplementation(((p: fs.PathLike) => {
      if (path.resolve(String(p)) === path.resolve(target)) {
        throw Object.assign(new Error('race'), { code: 'ENOENT' });
      }
      return realRealpathNative(p);
    }) as typeof fs.realpathSync.native);
    expect(resolveExplicitTest(root, 'tests/workflow/PermCase.test.ts').kind).toBe('invalid');
    rpSpy.mockRestore();

    // Windows에서 accessSync(R_OK)는 성공해도 실제 openSync(O_RDONLY)가 EACCES/EPERM으로 실패할 수 있다.
    const realAccess = fs.accessSync;
    const accessSpy = vi.spyOn(fs, 'accessSync').mockImplementation(((
      p: fs.PathLike,
      mode?: number,
    ) => {
      if (path.resolve(String(p)) === path.resolve(target)) return;
      return realAccess(p, mode);
    }) as typeof fs.accessSync);
    const realOpen = fs.openSync;
    const openSpy = vi.spyOn(fs, 'openSync').mockImplementation(((
      p: fs.PathLike,
      flags: fs.OpenMode,
      mode?: fs.Mode | null,
    ) => {
      if (path.resolve(String(p)) === path.resolve(target)) {
        throw Object.assign(new Error('unreadable'), { code: 'EPERM' });
      }
      return realOpen(p, flags, mode ?? undefined);
    }) as typeof fs.openSync);
    expect(resolveExplicitTest(root, 'tests/workflow/PermCase.test.ts').kind).toBe('invalid');
    expect(resolveFeatureTest(root, 'perm-case').kind).toBe('invalid');
    openSpy.mockRestore();
    accessSpy.mockRestore();
  });
});
