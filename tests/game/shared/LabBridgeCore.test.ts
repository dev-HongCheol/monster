import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLabBridge, LabRuntime } from '../../../game/assets/scripts/logic/lab/LabRuntime';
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

describe('F153a createLabBridge 코어 구현 계약', () => {
  it('resolveLab은 ?lab이 없으면 로더를 부르지 않고 URL 파생 필드만 리셋한다(hudControl 보존)', async () => {
    const bridge = createLabBridge();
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
    const bridge = createLabBridge();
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
    const bridge = createLabBridge();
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
    const bridge = createLabBridge();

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
    const bridge = createLabBridge();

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
