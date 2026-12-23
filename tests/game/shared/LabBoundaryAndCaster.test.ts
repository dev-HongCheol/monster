import { afterEach, describe, expect, it } from 'vitest';
import {
  createLabBridge,
  type ILabCasterAdapter,
  LabRuntime,
  MEASURE_SPELL_IDS,
} from '../../../game/assets/scripts/logic/lab/LabRuntime';
import {
  type IVfxRecipe,
  pickedRecipeMap,
} from '../../../game/assets/scripts/logic/lab/VfxRecipeLogic';
import {
  getLabBridge,
  type ILabVfxSink,
  NOOP_LAB_BRIDGE,
  resetLabBridge,
} from '../../../game/assets/scripts/logic/shared/LabPort';
import {
  collectModuleSpecifiers,
  getAllScriptSourceFiles,
  getScriptSourceFile,
  resolveModuleSpecifier,
} from '../helpers/ScriptAst';

const LAB_PORT_REL = 'game/assets/scripts/logic/shared/LabPort.ts';

/** F153b 완결 시점에 LabPort를 경유해야 하는 게임 본편 7개 파일. */
const CORE_SEVEN_FILES = [
  'game/assets/scripts/systems/DataManager.ts',
  'game/assets/scripts/systems/EnemySpawner.ts',
  'game/assets/scripts/systems/GameManager.ts',
  'game/assets/scripts/systems/WaveManager.ts',
  'game/assets/scripts/components/enemy/EnemyController.ts',
  'game/assets/scripts/ui/HudController.ts',
  'game/assets/scripts/components/spell/SpellCaster.ts',
] as const;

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
  {
    id: 'ba-test',
    method: 'ba',
    shape: 'glow',
    count: 4,
    life: 0.5,
    size: 0.8,
    color: '#7dd3fc',
    blend: 'add',
    emitShape: 'point',
    picked: true,
    statusKind: 'loop',
    speed: 12,
  },
];

const VALID_FONT_PROBE = {
  fonts: [{ stem: 'UiSans', body: [400, 500], title: 700 }],
};

interface IFakeNode {
  tag: string;
}

function isLabModuleFile(relPath: string): boolean {
  return (
    relPath.startsWith('game/assets/scripts/logic/lab/') ||
    relPath.startsWith('game/assets/scripts/components/lab/')
  );
}

function makeFakeLoader(overrides: { recipes?: IVfxRecipe[]; fontProbe?: unknown } = {}) {
  return async <T>(resourcePath: string): Promise<T> => {
    if (resourcePath === 'data/vfx-lab') return (overrides.recipes ?? VALID_RECIPES) as T;
    return (overrides.fontProbe ?? VALID_FONT_PROBE) as T;
  };
}

function makeRecordingAdapter() {
  const calls: Array<{
    kind: 'font' | 'vfxLab' | 'sink';
    recipes?: Partial<Record<'ga' | 'na' | 'da' | 'ra' | 'ma' | 'ba', IVfxRecipe>>;
    statusRecipe?: IVfxRecipe | null;
  }> = [];
  const fakeSink: ILabVfxSink<IFakeNode> = {
    orbPool: null,
    explosion: () => {},
    nova: () => {},
    projectile: () => {},
  };
  const liveCounts = () => ({ emitters: 3, particles: 24 });

  const adapter: ILabCasterAdapter = {
    mountFontProbe() {
      calls.push({ kind: 'font' });
    },
    mountVfxLab() {
      calls.push({ kind: 'vfxLab' });
    },
    mountVfxSink<TNode>(
      _host: unknown,
      recipes: Partial<Record<'ga' | 'na' | 'da' | 'ra' | 'ma' | 'ba', IVfxRecipe>>,
      statusRecipe: IVfxRecipe | null,
    ) {
      calls.push({ kind: 'sink', recipes, statusRecipe });
      return {
        sink: fakeSink as unknown as ILabVfxSink<TNode>,
        liveCounts,
      };
    },
  };

  return { adapter, calls, fakeSink, liveCounts };
}

function makeSpellLookup(
  spells: Record<string, { id: string; category: string; allowsProjectileCount?: boolean }>,
) {
  let lookups = 0;
  return {
    getSpell: (id: string) => {
      lookups++;
      return spells[id] ?? null;
    },
    getLookups: () => lookups,
  };
}

afterEach(() => {
  LabRuntime.vfxOff = false;
  LabRuntime.liveCounts = null;
  resetLabBridge();
});

describe('F153b LabPort SpellCaster 확장 기본 계약', () => {
  it('NOOP_LAB_BRIDGE는 신규 메서드 4종을 동결 상태로 제공하고 일반 게임 기본값을 돌려준다', () => {
    resetLabBridge();
    const bridge = getLabBridge();
    expect(Object.isFrozen(NOOP_LAB_BRIDGE)).toBe(true);
    expect(typeof bridge.isVfxOff).toBe('function');
    expect(typeof bridge.resolveStartingSpells).toBe('function');
    expect(typeof bridge.buildMaxLoadSeed).toBe('function');
    expect(typeof bridge.mountCaster).toBe('function');

    const defaultIds = ['fireball', 'ice_missile'];
    const lookup = makeSpellLookup({
      fireball: { id: 'fireball', category: 'fire', allowsProjectileCount: true },
    });
    expect(bridge.isVfxOff()).toBe(false);
    expect(bridge.resolveStartingSpells(defaultIds)).toBe(defaultIds);
    expect(bridge.buildMaxLoadSeed(defaultIds, lookup.getSpell)).toBeNull();
    expect(lookup.getLookups()).toBe(0);
    expect(
      bridge.mountCaster({
        casterNode: { tag: 'player' },
        bulletParent: { tag: 'bullets' },
        prefabs: { explosion: null, nova: null, orb: null },
      }),
    ).toBeNull();
  });
});

describe('F153b createLabBridge SpellCaster 연동 및 수명주기', () => {
  it('일반 게임·오류 차단 모드에서는 기본 로드아웃을 유지하고 시드 조회를 건너뛴다', async () => {
    const { adapter, calls } = makeRecordingAdapter();
    const bridge = createLabBridge(adapter);
    const defaultIds = ['fireball'];
    const lookup = makeSpellLookup({
      fireball: { id: 'fireball', category: 'fire', allowsProjectileCount: true },
    });
    const host = {
      casterNode: { tag: 'player' } as IFakeNode,
      bulletParent: { tag: 'bullets' } as IFakeNode,
      prefabs: { explosion: null, nova: null, orb: null },
    };

    // 일반 게임
    await bridge.resolveLab(makeFakeLoader(), '');
    LabRuntime.vfxOff = true;
    expect(bridge.isVfxOff()).toBe(true);
    LabRuntime.vfxOff = false;
    expect(bridge.isVfxOff()).toBe(false);
    expect(bridge.resolveStartingSpells(defaultIds)).toBe(defaultIds);
    expect(bridge.buildMaxLoadSeed(defaultIds, lookup.getSpell)).toBeNull();
    expect(lookup.getLookups()).toBe(0);
    expect(bridge.mountCaster(host)).toBeNull();
    expect(calls).toEqual([]);

    // 오류 차단 URL
    await bridge.resolveLab(makeFakeLoader(), '?lab=unknown');
    expect(bridge.resolveStartingSpells(defaultIds)).toBe(defaultIds);
    expect(bridge.buildMaxLoadSeed(defaultIds, lookup.getSpell)).toBeNull();
    expect(lookup.getLookups()).toBe(0);
    expect(bridge.mountCaster(host)).toBeNull();
    expect(calls).toEqual([{ kind: 'vfxLab' }]);
  });

  it('폰트 판정 모드는 MEASURE_SPELL_IDS 5종을 쓰고 FontProbe만 부착하며 VfxSink를 생략한다', async () => {
    const { adapter, calls } = makeRecordingAdapter();
    const bridge = createLabBridge(adapter);
    const host = {
      casterNode: { tag: 'player' } as IFakeNode,
      bulletParent: { tag: 'bullets' } as IFakeNode,
      prefabs: { explosion: null, nova: null, orb: null },
    };

    await bridge.resolveLab(makeFakeLoader(), '?lab=font');
    expect(bridge.resolveStartingSpells(['fireball'])).toEqual(MEASURE_SPELL_IDS);
    expect(MEASURE_SPELL_IDS).toEqual([
      'fireball',
      'ice_missile',
      'lightning_bolt',
      'frost_nova',
      'inferno',
    ]);
    expect(bridge.mountCaster(host)).toBeNull();
    expect(calls).toEqual([{ kind: 'font' }]);
  });

  it('측정 모드는 load=max 시드를 생성하고 전체 picked 레시피로 VfxSink와 liveCounts를 연결한다', async () => {
    const { adapter, calls, fakeSink, liveCounts } = makeRecordingAdapter();
    const bridge = createLabBridge(adapter);
    const lookup = makeSpellLookup({
      fireball: { id: 'fireball', category: 'fire', allowsProjectileCount: true },
      frost_nova: { id: 'frost_nova', category: 'ice', allowsProjectileCount: false },
    });
    const host = {
      casterNode: { tag: 'player' } as IFakeNode,
      bulletParent: { tag: 'bullets' } as IFakeNode,
      prefabs: { explosion: null, nova: null, orb: null },
    };

    await bridge.resolveLab(makeFakeLoader(), '?lab=measure&load=max');
    expect(bridge.resolveStartingSpells(['fireball'])).toEqual(MEASURE_SPELL_IDS);
    const seed = bridge.buildMaxLoadSeed(['fireball', 'frost_nova', 'missing'], lookup.getSpell);
    expect(seed?.individual?.fireball).toBeDefined();
    expect(seed?.individual?.frost_nova).toBeUndefined();
    expect(seed?.category?.fire).toBeDefined();

    const mounted = bridge.mountCaster(host);
    expect(mounted).toBe(fakeSink);
    expect(LabRuntime.liveCounts).toBe(liveCounts);
    expect(LabRuntime.liveCounts?.()).toEqual({ emitters: 3, particles: 24 });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({ kind: 'vfxLab' });
    expect(calls[1].kind).toBe('sink');
    expect(calls[1].recipes).toEqual(pickedRecipeMap(LabRuntime.mode, VALID_RECIPES));
    expect(calls[1].statusRecipe?.id).toBe('ba-test');

    // 일반 게임으로 재진입하면 이전 씬의 liveCounts가 비워져야 한다.
    await bridge.resolveLab(makeFakeLoader(), '');
    expect(LabRuntime.liveCounts).toBeNull();
  });

  it('비교판 모드는 method별 레시피만 필터링하고 bulletParent=null·adapter 미주입을 안전 처리한다', async () => {
    const { adapter, calls, fakeSink } = makeRecordingAdapter();
    const bridge = createLabBridge(adapter);
    const host = {
      casterNode: { tag: 'player' } as IFakeNode,
      bulletParent: { tag: 'bullets' } as IFakeNode,
      prefabs: { explosion: null, nova: null, orb: null },
    };

    // method=ga: ba 상태 표시는 null
    await bridge.resolveLab(makeFakeLoader(), '?lab=compare&method=ga');
    expect(bridge.resolveStartingSpells(['inferno'])).toEqual(['fireball']);
    expect(bridge.mountCaster(host)).toBe(fakeSink);
    expect(calls[1].kind).toBe('sink');
    expect(Object.keys(calls[1].recipes ?? {})).toEqual(['ga']);
    expect(calls[1].statusRecipe).toBeNull();

    // method=ba: ba 상태 표시가 전달됨
    calls.length = 0;
    await bridge.resolveLab(makeFakeLoader(), '?lab=compare&method=ba');
    expect(bridge.mountCaster(host)).toBe(fakeSink);
    expect(Object.keys(calls[1].recipes ?? {})).toEqual(['ba']);
    expect(calls[1].statusRecipe?.id).toBe('ba-test');

    // bulletParent=null이면 VfxLab만 부착하고 sink는 생략
    calls.length = 0;
    expect(
      bridge.mountCaster({
        casterNode: { tag: 'player' },
        bulletParent: null,
        prefabs: { explosion: null, nova: null, orb: null },
      }),
    ).toBeNull();
    expect(calls).toEqual([{ kind: 'vfxLab' }]);

    // adapter 미주입 브리지는 예외 없이 null 반환
    const coreOnlyBridge = createLabBridge();
    await coreOnlyBridge.resolveLab(makeFakeLoader(), '?lab=measure');
    LabRuntime.liveCounts = null;
    expect(coreOnlyBridge.mountCaster(host)).toBeNull();
    expect(LabRuntime.liveCounts).toBeNull();
  });

  it('resolveLab으로 새 실험실 URL에 재진입할 때도 이전 씬의 liveCounts를 비운다', async () => {
    const bridge = createLabBridge();
    LabRuntime.liveCounts = () => ({ emitters: 9, particles: 99 });

    await bridge.resolveLab(makeFakeLoader(), '?lab=measure');
    expect(LabRuntime.liveCounts).toBeNull();
  });
});

describe('F153b 완결 실험실 경계 AST 가드', () => {
  it('logic/shared/LabPort.ts는 외부 모듈 참조가 0건이다', () => {
    expect(collectModuleSpecifiers(getScriptSourceFile(LAB_PORT_REL))).toEqual([]);
  });

  it('비실험실 파일 전체에서 실험실 모듈 직접 참조가 임시 예외 없이 0건이다', () => {
    const violations: string[] = [];
    for (const { relPath, sourceFile } of getAllScriptSourceFiles()) {
      if (isLabModuleFile(relPath)) continue;
      for (const { line, specifier } of collectModuleSpecifiers(sourceFile)) {
        const target = resolveModuleSpecifier(relPath, specifier);
        if (!target) continue;
        if (
          target.startsWith('game/assets/scripts/logic/lab/') ||
          target === 'game/assets/scripts/logic/lab' ||
          target.startsWith('game/assets/scripts/components/lab/') ||
          target === 'game/assets/scripts/components/lab' ||
          target === 'game/assets/scripts/systems/LabRuntime'
        ) {
          violations.push(`${relPath}:${line}: "${specifier}"`);
        }
      }
    }
    expect(
      violations,
      `비실험실 파일이 실험실 모듈을 직접 참조하고 있다:\n${violations.join('\n')}`,
    ).toEqual([]);
  });

  it('전체 스크립트에서 구 경로 systems/LabRuntime 참조가 0건이다', () => {
    const stale: string[] = [];
    for (const { relPath, sourceFile } of getAllScriptSourceFiles()) {
      for (const { line, specifier } of collectModuleSpecifiers(sourceFile)) {
        const target = resolveModuleSpecifier(relPath, specifier);
        if (target === 'game/assets/scripts/systems/LabRuntime') {
          stale.push(`${relPath}:${line}: "${specifier}"`);
        }
      }
    }
    expect(stale).toEqual([]);
  });

  it('SpellCaster.ts를 포함한 본편 7개 파일이 모두 logic/shared/LabPort를 참조한다', () => {
    const missing: string[] = [];
    for (const rel of CORE_SEVEN_FILES) {
      const usesPort = collectModuleSpecifiers(getScriptSourceFile(rel)).some(
        ({ specifier }) =>
          resolveModuleSpecifier(rel, specifier) === 'game/assets/scripts/logic/shared/LabPort',
      );
      if (!usesPort) missing.push(rel);
    }
    expect(missing).toEqual([]);
  });
});
