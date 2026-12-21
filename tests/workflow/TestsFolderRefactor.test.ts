/**
 * F172b — `tests/` 4영역 세분화, 재귀 테스트 탐색(`.claude/lib/test-discovery.mjs`),
 * `check-links` 경로 동기화를 검증하는 가드 및 E2E 테스트.
 *
 * 프로세스를 직접 띄우지 않고 `node:fs`·`node:path`와 `./helpers/WfSandbox`만 사용한다.
 * `implementation` 전에는 `.claude/lib/test-discovery.mjs`가 아직 없으므로 정적 import 대신
 * 동적 import를 사용해 모듈 로드 에러가 아닌 의도된 단언 실패(RED)로 떨어지게 한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { applicableGates } from '../../.claude/lib/change-set.mjs';
import { cleanupSandboxes, git, makeRepo, runWf } from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const TESTS_DIR = path.join(ROOT, 'tests');
const WORKFLOW_MJS = path.join(ROOT, '.claude', 'workflow.mjs');
const TEST_DISCOVERY_MJS = path.join(ROOT, '.claude', 'lib', 'test-discovery.mjs');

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

type DiscoveryResult =
  | { kind: 'found'; path: string; rel: string }
  | { kind: 'missing'; expectedRel: string }
  | { kind: 'ambiguous'; matches: string[] }
  | { kind: 'invalid'; rel: string; reason: string };

interface TestDiscoveryModule {
  toPascal: (slug: string) => string;
  resolveFeatureTest: (root: string, feature: string) => DiscoveryResult;
}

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

async function loadTestDiscovery(): Promise<TestDiscoveryModule> {
  expect(
    fs.existsSync(TEST_DISCOVERY_MJS),
    '.claude/lib/test-discovery.mjs 모듈이 아직 구현되지 않았습니다.',
  ).toBe(true);
  return (await import(pathToFileURL(TEST_DISCOVERY_MJS).href)) as TestDiscoveryModule;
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
  it('tests/logic/과 최상위 tests/helpers/ 디렉터리가 제거되어 있다', () => {
    expect(fs.existsSync(path.join(TESTS_DIR, 'logic'))).toBe(false);
    expect(fs.existsSync(path.join(TESTS_DIR, 'helpers'))).toBe(false);
  });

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
    expect(fs.existsSync(gameDir), 'tests/game/ 디렉터리가 아직 없습니다.').toBe(true);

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

  it('2단계 게임 테스트는 /cso 비대상이고 각 영역 helpers/는 /cso 대상이다', () => {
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
  it('toPascal이 kebab-case·snake_case 슬러그를 PascalCase로 변환한다', async () => {
    const { toPascal } = await loadTestDiscovery();
    expect(toPascal('tests-folder-refactor')).toBe('TestsFolderRefactor');
    expect(toPascal('demo_feature')).toBe('DemoFeature');
  });

  it('1단계 영역과 2단계 게임 도메인 폴더에서 기능 테스트를 재귀 탐색한다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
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

  it('helpers·fixtures·루트 직계 파일·대소문자 불일치는 missing으로 처리한다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/IgnoredCase.test.ts');
    writeFile(root, 'tests/workflow/helpers/IgnoredCase.test.ts');
    writeFile(root, 'tests/workflow/fixtures/IgnoredCase.test.ts');
    writeFile(root, 'tests/game/spell/ignoredcase.test.ts');

    const res = resolveFeatureTest(root, 'ignored-case');
    expect(res.kind).toBe('missing');
  });

  it('서로 다른 폴더에 동일 파일명이 있으면 ambiguous와 정렬된 후보 목록을 반환한다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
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

  it('경로 순회·셸 메타문자·공백·제어문자 슬러그는 invalid로 조기 차단한다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
    const root = makeTempTestsRoot();
    writeFile(root, 'tests/game/spell/Evil.test.ts');

    for (const badSlug of ['../evil', 'a/b', 'a\\b', 'demo$evil', 'a;b', 'bad slug', 'x\ny']) {
      const res = resolveFeatureTest(root, badSlug);
      expect(res.kind, `slug=${JSON.stringify(badSlug)}`).toBe('invalid');
    }
  });

  it('tests/ 밖을 가리키는 파일 심볼릭 링크는 found로 반환하지 않는다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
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

  it('tests/ 자체가 외부 디렉터리를 가리키는 심볼릭 링크·정션이면 invalid로 차단한다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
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

  it('하위 디렉터리나 tests/ 조회가 EACCES로 실패하면 중복 차단을 우회하지 않고 invalid를 반환한다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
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

  it('tests/ 디렉터리가 ENOENT로 실제로 없으면 missing을 반환한다', async () => {
    const { resolveFeatureTest } = await loadTestDiscovery();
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

  it('wf check-links가 .claude/lib/link-check.mjs를 직접 호출해 깨진 링크를 차단한다', () => {
    const src = fs.readFileSync(WORKFLOW_MJS, 'utf8');
    expect(src).toContain('from "./lib/link-check.mjs"');
    expect(src).not.toContain('runVitest(["tests/docs/DocLinks.test.ts"])');

    const repo = makeRepo({ phase: 'verification' });
    writeFile(repo, 'docs/broken.md', '# Broken\n\n[없음](./nope.md)\n');
    git(repo, 'add', 'docs/broken.md');
    const res = runWf(repo, ['check-links']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('docs/broken.md:3');
  });
});
