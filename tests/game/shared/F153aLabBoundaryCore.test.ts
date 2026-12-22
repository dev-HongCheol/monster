import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COMPARE_LIVE_HALF,
  type IVfxRecipe,
  measureSpawnPoint,
} from '../../../game/assets/scripts/logic/lab/VfxRecipeLogic';
import {
  getLabBridge,
  type ILabBridge,
  type ILabHudControl,
  type LabJsonLoader,
  NOOP_LAB_BRIDGE,
  registerLabBridge,
  resetLabBridge,
} from '../../../game/assets/scripts/logic/shared/LabPort';
import { createCoreLabBridge, LabRuntime } from '../../../game/assets/scripts/systems/LabRuntime';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCRIPTS_ROOT = path.join(ROOT, 'game', 'assets', 'scripts');
const LAB_PORT_PATH = path.join(SCRIPTS_ROOT, 'logic', 'shared', 'LabPort.ts');

/** 본편 6개 파일 — F153a에서 실험실 직접 참조를 모두 제거하고 LabPort만 참조해야 한다. */
const CORE_SIX_FILES = [
  'game/assets/scripts/systems/DataManager.ts',
  'game/assets/scripts/systems/EnemySpawner.ts',
  'game/assets/scripts/systems/GameManager.ts',
  'game/assets/scripts/systems/WaveManager.ts',
  'game/assets/scripts/components/enemy/EnemyController.ts',
  'game/assets/scripts/ui/HudController.ts',
] as const;

/** F153b에서 분리할 예정인 임시 예외 파일. */
const TEMP_ALLOWED_LAB_IMPORTERS = new Set(['game/assets/scripts/components/spell/SpellCaster.ts']);

const VALID_RECIPES: IVfxRecipe[] = [
  {
    id: 'ga-test',
    method: 'ga',
    shape: 'glow',
    count: 8,
    life: 0.4,
    size: 1,
    color: '#ff6a2a',
    blend: 'add',
    emitShape: 'point',
    picked: true,
  },
];

const VALID_FONT_PROBE = {
  fonts: [{ stem: 'UiSans', body: [400, 500], title: 700 }],
};

function makeHudHandle(tag: string): ILabHudControl {
  return {
    setActive: () => {},
    labels: { hp: `${tag}-hp`, wave: null, timer: null, level: null, spellSlots: [] },
  };
}

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results.sort();
}

function toPosixRel(filePath: string): string {
  return path.relative(ROOT, filePath).replace(/\\/g, '/');
}

function isLabModuleFile(relPath: string): boolean {
  return (
    relPath.startsWith('game/assets/scripts/logic/lab/') ||
    relPath.startsWith('game/assets/scripts/components/lab/') ||
    relPath === 'game/assets/scripts/systems/LabRuntime.ts'
  );
}

/**
 * TypeScript AST에서 모든 모듈 지정자(정적 import, type import, re-export, 동적 import, require)를 추출한다.
 * 주석과 일반 문자열 리터럴은 구문 노드가 아니므로 무시한다.
 */
function collectModuleSpecifiers(
  source: string,
  fileLabel: string,
): Array<{ line: number; specifier: string }> {
  const sf = ts.createSourceFile(fileLabel, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: Array<{ line: number; specifier: string }> = [];

  function record(node: ts.Node, specifier: string): void {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    found.push({ line: line + 1, specifier });
  }

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      record(node, node.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      record(node, node.moduleSpecifier.text);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      record(node, node.argument.literal.text);
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const firstArg = node.arguments[0];
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequireCall = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if ((isDynamicImport || isRequireCall) && ts.isStringLiteralLike(firstArg)) {
        record(node, firstArg.text);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return found;
}

/** 모듈 지정자(상대 경로 및 Cocos `db://assets/*` 별칭)를 프로젝트 루트 기준 확장자 없는 경로로 해석한다. */
function resolveModuleSpecifier(fromFile: string, specifier: string): string | null {
  let rawPath: string | null = null;
  if (specifier.startsWith('db://assets/')) {
    rawPath = path.join(ROOT, 'game', 'assets', specifier.slice('db://assets/'.length));
  } else if (specifier.startsWith('.')) {
    rawPath = path.resolve(path.dirname(fromFile), specifier);
  }
  if (!rawPath) return null;
  return toPosixRel(rawPath).replace(/\.(?:[cm]?ts|[cm]?js)$/, '');
}

/** 비실험실 파일에서 실험실 모듈(logic/lab, components/lab, systems/LabRuntime) 참조를 찾는다. */
function findLabImports(source: string, filePath: string): string[] {
  const rel = toPosixRel(filePath);
  const violations: string[] = [];
  for (const { line, specifier } of collectModuleSpecifiers(source, rel)) {
    const target = resolveModuleSpecifier(filePath, specifier);
    if (!target) continue;
    if (
      target.startsWith('game/assets/scripts/logic/lab/') ||
      target === 'game/assets/scripts/logic/lab' ||
      target.startsWith('game/assets/scripts/components/lab/') ||
      target === 'game/assets/scripts/components/lab' ||
      target === 'game/assets/scripts/systems/LabRuntime'
    ) {
      violations.push(`${rel}:${line}: "${specifier}"`);
    }
  }
  return violations;
}

afterEach(() => {
  vi.restoreAllMocks();
  LabRuntime.targetAlive = 0;
  LabRuntime.hudControl = null;
  LabRuntime.hudDriven = false;
  resetLabBridge();
});

describe('F153a LabPort 기본값 및 레지스트리 계약', () => {
  it('미등록 상태는 동결된 NOOP_LAB_BRIDGE를 반환하며 일반 게임 기본값을 유지한다', async () => {
    resetLabBridge();

    const bridge = getLabBridge();
    expect(bridge).toBe(NOOP_LAB_BRIDGE);
    expect(Object.isFrozen(NOOP_LAB_BRIDGE)).toBe(true);

    let loadCalls = 0;
    const loadJson: LabJsonLoader = async <T>() => {
      loadCalls++;
      return {} as T;
    };
    await bridge.resolveLab(loadJson, '?lab=measure');
    expect(loadCalls).toBe(0);

    expect(bridge.isLabStage()).toBe(false);
    expect(bridge.pausesGameTimer()).toBe(false);
    expect(bridge.getTargetAlive()).toBe(0);
    expect(
      bridge.pickSpawnPoint(
        { playerPos: { x: 0, y: 0 }, viewHalfW: 640, viewHalfH: 360 },
        0.5,
        0.5,
      ),
    ).toBeNull();
    expect(bridge.isHudDriven()).toBe(false);

    const unregister = bridge.registerHudControl(makeHudHandle('noop'));
    expect(() => {
      unregister();
      unregister();
    }).not.toThrow();
  });

  it('registerLabBridge로 교체한 구현체를 반환하고 resetLabBridge로 기본값에 복귀한다', () => {
    const custom: ILabBridge = {
      ...NOOP_LAB_BRIDGE,
      isLabStage: () => true,
      getTargetAlive: () => 42,
    };

    registerLabBridge(custom);
    expect(getLabBridge()).toBe(custom);
    expect(getLabBridge().isLabStage()).toBe(true);
    expect(getLabBridge().getTargetAlive()).toBe(42);

    resetLabBridge();
    expect(getLabBridge()).toBe(NOOP_LAB_BRIDGE);
    expect(getLabBridge().isLabStage()).toBe(false);
  });
});

describe('F153a createCoreLabBridge 실구현 계약', () => {
  it('resolveLab은 ?lab이 없으면 로더를 부르지 않고 URL 파생 필드만 리셋한다(hudControl 보존)', async () => {
    const bridge = createCoreLabBridge();
    const hud = makeHudHandle('preserved');
    bridge.registerHudControl(hud);

    await bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      return VALID_FONT_PROBE as T;
    }, '?lab=font');
    expect(bridge.isLabStage()).toBe(true);
    expect(bridge.pausesGameTimer()).toBe(true);

    let loadCalls = 0;
    const loader: LabJsonLoader = async <T>() => {
      loadCalls++;
      return {} as T;
    };
    await bridge.resolveLab(loader, '');
    expect(loadCalls).toBe(0);
    expect(bridge.isLabStage()).toBe(false);
    expect(bridge.pausesGameTimer()).toBe(false);
    expect(LabRuntime.mode.enabled).toBe(false);
    expect(LabRuntime.errors).toEqual([]);
    expect(LabRuntime.recipes).toBeNull();
    expect(LabRuntime.fontProbe).toBeNull();
    expect(LabRuntime.recipeHash).toBe('');
    expect(LabRuntime.hudControl).toBe(hud);
  });

  it('resolveLab은 측정 모드·폰트 모드에서 상태를 기록하고 로드 실패를 예외 없이 흡수한다', async () => {
    const bridge = createCoreLabBridge();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      throw new Error('font-probe missing');
    }, '?lab=measure');
    expect(bridge.isLabStage()).toBe(true);
    expect(bridge.pausesGameTimer()).toBe(false);
    expect(LabRuntime.recipes).toEqual(VALID_RECIPES);
    expect(LabRuntime.recipeHash).toMatch(/^[0-9a-f]{8}$/);
    expect(LabRuntime.fontProbe).toBeNull();

    await bridge.resolveLab(async () => {
      throw new Error('vfx-lab missing');
    }, '?lab=measure');
    expect(warnSpy).toHaveBeenCalled();
    expect(bridge.isLabStage()).toBe(false);
    expect(LabRuntime.recipes).toBeNull();
    expect(LabRuntime.recipeHash).toBe('');

    await bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      throw new Error('font-probe missing');
    }, '?lab=font');
    expect(LabRuntime.mode.startBlocked).toBe(true);
    expect(LabRuntime.errors.length).toBeGreaterThan(0);
    expect(bridge.isLabStage()).toBe(false);
  });

  it('pickSpawnPoint는 비활성·오류 시 null, 측정 모드는 뷰 범위, 비교판은 COMPARE_LIVE_HALF를 쓴다', async () => {
    const bridge = createCoreLabBridge();
    const ctx = { playerPos: { x: 100, y: -50 }, viewHalfW: 640, viewHalfH: 360 };

    await bridge.resolveLab(async <T>() => ({}) as T, '');
    expect(bridge.pickSpawnPoint(ctx, 0.9, 0.8)).toBeNull();

    await bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      return VALID_FONT_PROBE as T;
    }, '?lab=measure');
    expect(bridge.pickSpawnPoint(ctx, 0.9, 0.8)).toEqual(
      measureSpawnPoint(
        { center: ctx.playerPos, viewHalfW: ctx.viewHalfW, viewHalfH: ctx.viewHalfH },
        0.9,
        0.8,
      ),
    );

    await bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      return VALID_FONT_PROBE as T;
    }, '?lab=compare&method=ga');
    expect(bridge.pickSpawnPoint(ctx, 0.9, 0.8)).toEqual(
      measureSpawnPoint(
        { center: ctx.playerPos, viewHalfW: COMPARE_LIVE_HALF, viewHalfH: COMPARE_LIVE_HALF },
        0.9,
        0.8,
      ),
    );

    await bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      return VALID_FONT_PROBE as T;
    }, '?lab=unknown');
    expect(LabRuntime.mode.startBlocked).toBe(true);
    expect(bridge.pickSpawnPoint(ctx, 0.9, 0.8)).toBeNull();
  });

  it('resolveLab은 이전 비동기 로드가 늦게 끝나도 새 씬 상태를 덮어쓰지 않는다', async () => {
    const bridge = createCoreLabBridge();

    let resolveStaleRecipes: (v: IVfxRecipe[]) => void = () => {};
    let resolveStaleFontProbe: (v: unknown) => void = () => {};
    const staleLoader: LabJsonLoader = async <T>(p: string) => {
      if (p === 'data/vfx-lab') {
        return (await new Promise<IVfxRecipe[]>((resolve) => {
          resolveStaleRecipes = resolve;
        })) as T;
      }
      return (await new Promise<unknown>((resolve) => {
        resolveStaleFontProbe = resolve;
      })) as T;
    };

    // 시나리오 1: 이전 폰트 모드 로드 대기 중 일반 게임으로 초기화되면 늦은 완료를 무시한다
    const staleFontTask = bridge.resolveLab(staleLoader, '?lab=font');
    await bridge.resolveLab(async <T>() => ({}) as T, '');
    expect(bridge.isLabStage()).toBe(false);
    expect(bridge.pausesGameTimer()).toBe(false);

    resolveStaleRecipes(VALID_RECIPES);
    resolveStaleFontProbe(VALID_FONT_PROBE);
    await staleFontTask;
    expect(bridge.isLabStage()).toBe(false);
    expect(bridge.pausesGameTimer()).toBe(false);
    expect(LabRuntime.recipes).toBeNull();

    // 시나리오 2: 같은 URL의 새 요청이 성공한 뒤 이전 요청의 font-probe가 실패해도 startBlocked를 켜지 않는다
    let notifyFontProbeEntered: () => void = () => {};
    const fontProbeEntered = new Promise<void>((resolve) => {
      notifyFontProbeEntered = resolve;
    });
    let fontProbeEnteredFlag = false;
    let rejectOldFont: (reason: Error) => void = () => {};
    const oldFontTask = bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      return (await new Promise<unknown>((_, reject) => {
        fontProbeEnteredFlag = true;
        rejectOldFont = reject;
        notifyFontProbeEntered();
      })) as T;
    }, '?lab=font');

    // 이전 요청이 data/font-probe 로더에 실제로 진입해 두 번째 await 대기 상태에 놓인 뒤 새 요청을 시작한다
    await fontProbeEntered;
    expect(fontProbeEnteredFlag).toBe(true);

    await bridge.resolveLab(async <T>(p: string) => {
      if (p === 'data/vfx-lab') return VALID_RECIPES as T;
      return VALID_FONT_PROBE as T;
    }, '?lab=font');
    expect(LabRuntime.mode.startBlocked).toBe(false);
    expect(bridge.isLabStage()).toBe(true);

    rejectOldFont(new Error('old font-probe failed'));
    await oldFontTask;
    expect(LabRuntime.mode.startBlocked).toBe(false);
    expect(LabRuntime.errors).toEqual([]);
    expect(bridge.isLabStage()).toBe(true);
  });

  it('getTargetAlive·isHudDriven 위임과 registerHudControl 소유권·중복 해제 멱등성을 지킨다', () => {
    const bridge = createCoreLabBridge();

    LabRuntime.targetAlive = 200;
    LabRuntime.hudDriven = true;
    expect(bridge.getTargetAlive()).toBe(200);
    expect(bridge.isHudDriven()).toBe(true);

    const handleA = makeHudHandle('A');
    const handleB = makeHudHandle('B');
    const handleC = makeHudHandle('C');

    const unregisterA = bridge.registerHudControl(handleA);
    expect(LabRuntime.hudControl).toBe(handleA);

    const unregisterB = bridge.registerHudControl(handleB);
    expect(LabRuntime.hudControl).toBe(handleB);

    // 씬 리로드 중 늦게 호출된 옛 HUD 해제는 새 핸들을 지우지 않는다
    unregisterA();
    expect(LabRuntime.hudControl).toBe(handleB);

    unregisterB();
    expect(LabRuntime.hudControl).toBeNull();

    // 해제 함수 중복 호출 후 새로 등록된 핸들도 보호된다
    const unregisterC = bridge.registerHudControl(handleC);
    unregisterB();
    expect(LabRuntime.hudControl).toBe(handleC);
    unregisterC();
    expect(LabRuntime.hudControl).toBeNull();
  });
});

describe('F153a 실험실 경계 AST 가드', () => {
  it('logic/shared/LabPort.ts는 외부 모듈 참조가 0건이다', () => {
    const source = fs.readFileSync(LAB_PORT_PATH, 'utf8');
    const specs = collectModuleSpecifiers(source, toPosixRel(LAB_PORT_PATH));
    expect(specs).toEqual([]);
  });

  it('비실험실 파일은 SpellCaster.ts 임시 예외 1건을 제외하고 실험실 모듈을 직접 참조하지 않는다', () => {
    const allFiles = collectTsFiles(SCRIPTS_ROOT);
    const violations: string[] = [];

    for (const file of allFiles) {
      const rel = toPosixRel(file);
      if (isLabModuleFile(rel) || TEMP_ALLOWED_LAB_IMPORTERS.has(rel)) continue;
      const source = fs.readFileSync(file, 'utf8');
      violations.push(...findLabImports(source, file));
    }

    expect(
      violations,
      `비실험실 파일이 실험실 모듈을 직접 참조하고 있다:\n${violations.join('\n')}`,
    ).toEqual([]);
  });

  it('본편 6개 파일은 모두 logic/shared/LabPort를 참조한다', () => {
    const missing: string[] = [];
    for (const rel of CORE_SIX_FILES) {
      const abs = path.join(ROOT, rel);
      const source = fs.readFileSync(abs, 'utf8');
      const usesPort = collectModuleSpecifiers(source, rel).some(
        ({ specifier }) =>
          resolveModuleSpecifier(abs, specifier) === 'game/assets/scripts/logic/shared/LabPort',
      );
      if (!usesPort) missing.push(rel);
    }
    expect(missing).toEqual([]);
  });

  it('AST 검출기가 정적·타입·import type 노드·re-export·동적·require·db://assets·.js 참조를 잡고 주석·문자열·무관 경로는 무시한다', () => {
    const virtualFile = path.join(SCRIPTS_ROOT, 'systems', 'SampleSystem.ts');
    const sample = `
      // import { LabRuntime } from './LabRuntime';
      /* export * from '../logic/lab/VfxRecipeLogic'; */
      const note = "import { VfxLab } from '../components/lab/VfxLab'";
      import { LabRuntime } from './LabRuntime';
      import type { IVfxRecipe } from '../logic/lab/VfxRecipeLogic';
      export { VfxLab } from '../components/lab/VfxLab';
      const dyn = () => import('../logic/lab/UiFontProbeLogic');
      const cjs = require('../components/lab/LabBootstrap');
      import { LabRuntime as DbLab } from 'db://assets/scripts/systems/LabRuntime';
      type Mode = typeof import('./LabRuntime').LabRuntime.mode;
      import { LabRuntime as JsLab } from './LabRuntime.js';
      import { getLabBridge } from '../logic/shared/LabPort';
      import { GameManager } from './GameManager';
    `;
    const found = findLabImports(sample, virtualFile);
    expect(found).toHaveLength(8);
    expect(found[0]).toContain('"./LabRuntime"');
    expect(found[1]).toContain('"../logic/lab/VfxRecipeLogic"');
    expect(found[2]).toContain('"../components/lab/VfxLab"');
    expect(found[3]).toContain('"../logic/lab/UiFontProbeLogic"');
    expect(found[4]).toContain('"../components/lab/LabBootstrap"');
    expect(found[5]).toContain('"db://assets/scripts/systems/LabRuntime"');
    expect(found[6]).toContain('"./LabRuntime"');
    expect(found[7]).toContain('"./LabRuntime.js"');
  });
});
