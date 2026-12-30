import { describe, expect, it } from 'vitest';
import {
  buildColorCompareCandidates,
  COLOR_CANDIDATES,
  COLOR_CATEGORIES,
  COLOR_CATEGORY_NAMES,
  FLOOR_BANDS,
  formatColorVerdictText,
  getColorComparePage,
  getColorPageCount,
  getFloorBand,
  isColorCategory,
  isFloorBand,
  nextColorCategory,
  nextColorStep,
  nextFloorBand,
  normalizeHexColor,
  parseHexRgb,
} from '../../../game/assets/scripts/logic/lab/VfxColorLabLogic';
import {
  buildCompareUrl,
  COMPARE_DUMMY_COUNT,
  COMPARE_LIVE_HALF,
  COMPARE_RA_DUMMY_COUNT,
  COMPARE_RA_LIVE_HALF,
  COMPARE_RA_SPAWN_CLEAR_RADIUS,
  compareDummyCount,
  compareLiveHalf,
  compareSpawnClearRadius,
  type IVfxRecipe,
  labOffMode,
  MEASURE_SPAWN_CLEAR_RADIUS,
  measureSpawnPoint,
  parseLabUrl,
} from '../../../game/assets/scripts/logic/lab/VfxRecipeLogic';

// ---------------------------------------------------------------------------
// L1-8 색각·대비 검증 도우미 (tools/ui/palette-board.html과 같은 Machado 2009 행렬)
// ---------------------------------------------------------------------------

const MACHADO_MATRICES: readonly (readonly [string, readonly number[][] | null])[] = [
  ['정상', null],
  [
    '1형',
    [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
  ],
  [
    '2형',
    [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
  ],
  [
    '3형',
    [
      [1.255528, -0.076749, -0.178779],
      [-0.078411, 0.930809, 0.147602],
      [0.004733, 0.691367, 0.3039],
    ],
  ],
];

const PANEL_BG: readonly [number, number, number] = [0x16, 0x1d, 0x2e];

function srgbToLinear(c: number): number {
  const n = c / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(v: number): number {
  const clamped = Math.max(0, Math.min(1, v));
  const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * clamped ** (1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

function simulateCvd(
  rgb: readonly [number, number, number],
  matrix: readonly number[][] | null,
): readonly [number, number, number] {
  if (!matrix) return rgb;
  const [r, g, b] = rgb.map(srgbToLinear);
  return [
    linearToSrgb(matrix[0][0] * r + matrix[0][1] * g + matrix[0][2] * b),
    linearToSrgb(matrix[1][0] * r + matrix[1][1] * g + matrix[1][2] * b),
    linearToSrgb(matrix[2][0] * r + matrix[2][1] * g + matrix[2][2] * b),
  ];
}

function toOklab(rgb: readonly [number, number, number]): readonly [number, number, number] {
  const r = srgbToLinear(rgb[0]);
  const g = srgbToLinear(rgb[1]);
  const b = srgbToLinear(rgb[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabDist(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  const la = toOklab(a);
  const lb = toOklab(b);
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

function relativeLuminance(rgb: readonly [number, number, number]): number {
  return (
    0.2126 * srgbToLinear(rgb[0]) + 0.7152 * srgbToLinear(rgb[1]) + 0.0722 * srgbToLinear(rgb[2])
  );
}

function contrastRatio(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// ---------------------------------------------------------------------------
// 테스트용 레시피 픽스처
// ---------------------------------------------------------------------------

function makeRecipe(over: Partial<IVfxRecipe> & Pick<IVfxRecipe, 'id' | 'method'>): IVfxRecipe {
  return {
    shape: 'glow',
    count: 48,
    life: 0.4,
    size: 1,
    color: '#ff6633',
    blend: 'add',
    emitShape: 'point',
    picked: false,
    ...over,
  } as IVfxRecipe;
}

const TEST_RECIPES: IVfxRecipe[] = [
  makeRecipe({ id: 'ga1', method: 'ga', picked: true }),
  makeRecipe({ id: 'na1', method: 'na', picked: true, worldSpace: true, rate: 30, speed: 40 }),
  makeRecipe({
    id: 'da3',
    method: 'da',
    shape: 'ring',
    picked: true,
    fixedThickness: true,
    endSize: 2,
    fade: true,
  }),
  makeRecipe({
    id: 'ra1',
    method: 'ra',
    shape: 'shard',
    blend: 'alpha',
    picked: true,
    tailLength: 20,
    tailRate: 30,
  }),
  makeRecipe({ id: 'ma2', method: 'ma', shape: 'bolt', picked: true, segments: 6 }),
];

// ===========================================================================
// 후보 무결성 및 L1-8 불변조건
// ===========================================================================

describe('VfxColorLabLogic — 후보 세트와 L1-8 검증', () => {
  it('화염·번개는 4종, 얼음은 A안 4종+B안 3종(총 7종)의 중복 없는 유효한 #rrggbb 후보를 가진다', () => {
    expect(COLOR_CATEGORIES).toEqual(['fire', 'ice', 'lightning']);
    expect(COLOR_CATEGORY_NAMES).toEqual({ fire: '화염', ice: '얼음', lightning: '번개' });

    const expectedCounts = { fire: 4, ice: 7, lightning: 4 };
    for (const cat of COLOR_CATEGORIES) {
      const list = COLOR_CANDIDATES[cat];
      expect(list).toHaveLength(expectedCounts[cat]);
      const colors = list.map((c) => c.color);
      expect(new Set(colors).size).toBe(expectedCounts[cat]);
      for (const c of list) {
        expect(c.color).toMatch(/^#[0-9a-f]{6}$/);
        expect(c.id.length).toBeGreaterThan(0);
        expect(c.label.length).toBeGreaterThan(0);
      }
    }
  });

  it('분류별 후보에 UI 2층 후보 가·A안/B안 얼음 후보·현행 코드·기각 기준선이 포함된다', () => {
    expect(COLOR_CANDIDATES.fire.map((c) => c.color)).toEqual([
      '#e34716',
      '#d63318',
      '#ff5a32',
      '#ff6a2a',
    ]);
    expect(COLOR_CANDIDATES.ice.map((c) => c.color)).toEqual([
      '#66bbe3',
      '#81b2d5',
      '#58c0d5',
      '#80b5ff',
      '#d4f1ff',
      '#b8ebff',
      '#a6e4f7',
    ]);
    expect(COLOR_CANDIDATES.lightning.map((c) => c.color)).toEqual([
      '#f4ea68',
      '#eecd32',
      '#ffe63c',
      '#ffe14d',
    ]);
  });

  it('얼음 A안 4종은 화염 후보 가(#e34716)·번개 후보 가(#f4ea68)·support(#5460ba)와 네 시야에서 OKLab 0.22 이상·패널 대비 3.0 이상을 만족한다', () => {
    const fire = COLOR_CANDIDATES.fire[0].color;
    const lightning = COLOR_CANDIDATES.lightning[0].color;
    const support = '#5460ba';
    const iceOptionA = COLOR_CANDIDATES.ice.slice(0, 4);

    for (const ice of iceOptionA) {
      const set = [fire, ice.color, lightning, support].map(parseHexRgb);
      for (const rgb of set) {
        expect(contrastRatio(rgb, PANEL_BG)).toBeGreaterThanOrEqual(3.0);
      }
      for (const [, matrix] of MACHADO_MATRICES) {
        const simmed = set.map((rgb) => simulateCvd(rgb, matrix));
        for (let a = 0; a < simmed.length; a++) {
          for (let b = a + 1; b < simmed.length; b++) {
            expect(oklabDist(simmed[a], simmed[b])).toBeGreaterThanOrEqual(0.22);
          }
        }
      }
    }
  });

  it('화염·번개 후보 1·2와 후보 가 얼음(#66bbe3)·support(#5460ba) 조합이 네 시야에서 OKLab 0.22 이상·패널 대비 3.0 이상을 만족한다', () => {
    const fires = COLOR_CANDIDATES.fire.slice(0, 2);
    const lightnings = COLOR_CANDIDATES.lightning.slice(0, 2);
    const ice = COLOR_CANDIDATES.ice[0].color;
    const support = '#5460ba';

    for (const f of fires) {
      for (const l of lightnings) {
        const set = [f.color, ice, l.color, support].map(parseHexRgb);
        for (const rgb of set) {
          expect(contrastRatio(rgb, PANEL_BG)).toBeGreaterThanOrEqual(3.0);
        }
        for (const [, matrix] of MACHADO_MATRICES) {
          const simmed = set.map((rgb) => simulateCvd(rgb, matrix));
          for (let a = 0; a < simmed.length; a++) {
            for (let b = a + 1; b < simmed.length; b++) {
              expect(oklabDist(simmed[a], simmed[b])).toBeGreaterThanOrEqual(0.22);
            }
          }
        }
      }
    }
  });
});

// ===========================================================================
// 순수 유틸 및 순환 규칙
// ===========================================================================

describe('VfxColorLabLogic — 바닥 띠·색 정규화·순환', () => {
  it('바닥 띠 4단계와 키 순환이 L1-3 순서를 따른다', () => {
    expect(FLOOR_BANDS.map((b) => [b.key, b.color])).toEqual([
      ['navy', '#18223a'],
      ['navyHigh', '#404f6c'],
      ['bandTop', '#505050'],
      ['black', '#000000'],
    ]);
    expect(getFloorBand('navy').color).toBe('#18223a');
    expect(nextFloorBand('navy').key).toBe('navyHigh');
    expect(nextFloorBand('navyHigh').key).toBe('bandTop');
    expect(nextFloorBand('bandTop').key).toBe('black');
    expect(nextFloorBand('black').key).toBe('navy');
  });

  it('색 비교 분류 순환은 null → fire → ice → lightning → null 순서다', () => {
    expect(nextColorCategory(null)).toBe('fire');
    expect(nextColorCategory('fire')).toBe('ice');
    expect(nextColorCategory('ice')).toBe('lightning');
    expect(nextColorCategory('lightning')).toBeNull();
  });

  it('얼음은 4행 유지를 위해 A안/B안 2페이지로 나뉘고 K 키 순환이 페이지를 먼저 넘긴다', () => {
    expect(getColorPageCount('fire')).toBe(1);
    expect(getColorPageCount('ice')).toBe(2);
    expect(getColorPageCount('lightning')).toBe(1);

    expect(nextColorStep(null, 0)).toEqual({ category: 'fire', page: 0 });
    expect(nextColorStep('fire', 0)).toEqual({ category: 'ice', page: 0 });
    expect(nextColorStep('ice', 0)).toEqual({ category: 'ice', page: 1 });
    expect(nextColorStep('ice', 1)).toEqual({ category: 'lightning', page: 0 });
    expect(nextColorStep('lightning', 0)).toEqual({ category: null, page: 0 });

    const base = makeRecipe({ id: 'ra1', method: 'ra', color: '#7fd6ff' });
    const p0 = getColorComparePage(base, 'ice', 0);
    expect(p0.pageLabel).toBe('A안');
    expect(p0.rows.map((r) => r.recipe.color)).toEqual([
      '#66bbe3',
      '#81b2d5',
      '#58c0d5',
      '#80b5ff',
    ]);

    const p1 = getColorComparePage(base, 'ice', 1);
    expect(p1.pageLabel).toBe('B안');
    expect(p1.rows.map((r) => r.recipe.color)).toEqual([
      '#66bbe3',
      '#d4f1ff',
      '#b8ebff',
      '#a6e4f7',
    ]);

    const p1Custom = getColorComparePage(base, 'ice', 1, 'e0f4ff');
    expect(p1Custom.rows).toHaveLength(5);
    expect(p1Custom.rows[4].recipe.color).toBe('#e0f4ff');
  });

  it('타입 가드가 허용 값만 통과시킨다', () => {
    expect(isColorCategory('fire')).toBe(true);
    expect(isColorCategory('ice')).toBe(true);
    expect(isColorCategory('lightning')).toBe(true);
    expect(isColorCategory('support')).toBe(false);
    expect(isFloorBand('navy')).toBe(true);
    expect(isFloorBand('navyHigh')).toBe(true);
    expect(isFloorBand('bandTop')).toBe(true);
    expect(isFloorBand('black')).toBe(true);
    expect(isFloorBand('white')).toBe(false);
  });

  it.each([
    ['#E34716', '#e34716'],
    ['66BBE3', '#66bbe3'],
    ['#000000', '#000000'],
    ['#fff', null],
    ['#12345678', null],
    ['#gggggg', null],
    ['red', null],
    ['', null],
  ])('normalizeHexColor(%s) → %s', (raw, expected) => {
    expect(normalizeHexColor(raw)).toBe(expected);
  });

  it('parseHexRgb가 #rrggbb를 [r, g, b] 튜플로 변환한다', () => {
    expect(parseHexRgb('#e34716')).toEqual([0xe3, 0x47, 0x16]);
    expect(parseHexRgb('#18223a')).toEqual([0x18, 0x22, 0x3a]);
  });
});

// ===========================================================================
// 비교 행 생성 및 판정 텍스트 포매팅
// ===========================================================================

describe('VfxColorLabLogic — buildColorCompareCandidates & formatColorVerdictText', () => {
  it('원본 레시피를 변형하지 않고 분류별 후보 목록(customHex 지정 시 +1종)을 만든다', () => {
    const base = makeRecipe({ id: 'ga1', method: 'ga', color: '#ff6a2a', count: 64 });
    const iceRows = buildColorCompareCandidates(base, 'ice');
    expect(iceRows).toHaveLength(7);
    expect(iceRows.map((row) => row.recipe.color)).toEqual([
      '#66bbe3',
      '#81b2d5',
      '#58c0d5',
      '#80b5ff',
      '#d4f1ff',
      '#b8ebff',
      '#a6e4f7',
    ]);
    expect(iceRows.every((row) => row.recipe.count === 64)).toBe(true);
    expect(iceRows.every((row) => row.recipe !== base)).toBe(true);
    expect(base.color).toBe('#ff6a2a');

    const five = buildColorCompareCandidates(base, 'lightning', 'EECD32');
    expect(five).toHaveLength(5);
    expect(five[4].candidate.id).toBe('custom');
    expect(five[4].recipe.color).toBe('#eecd32');

    const invalidIgnored = buildColorCompareCandidates(base, 'fire', 'bad');
    expect(invalidIgnored).toHaveLength(4);
  });

  it('formatColorVerdictText가 방식·레시피·블렌드·바닥·분류·후보 목록을 포함한다', () => {
    const candidates = COLOR_CANDIDATES.fire;
    const text = formatColorVerdictText({
      method: 'ga',
      recipeId: 'ga1',
      blend: 'add',
      category: 'fire',
      floor: 'navy',
      selected: candidates[1],
      candidates,
    });
    expect(text).toContain('ga');
    expect(text).toContain('ga1');
    expect(text).toContain('add');
    expect(text).toContain('#18223a');
    expect(text).toContain('화염');
    expect(text).toContain('#d63318');
    expect(text).toContain(candidates[0].color);
    expect(text).toContain(candidates[3].color);
  });
});

// ===========================================================================
// VfxRecipeLogic URL 확장 및 하위 호환
// ===========================================================================

describe('VfxRecipeLogic — color · floor · hex URL 확장', () => {
  it('labOffMode 기본값이 colorCategory=null, floor=black, customHex=null이다', () => {
    const off = labOffMode();
    expect(off.colorCategory).toBeNull();
    expect(off.floor).toBe('black');
    expect(off.customHex).toBeNull();
  });

  it('color 지정 시 floor를 생략하면 기본 바닥은 navy이고, color가 없으면 black을 유지한다', () => {
    const withColor = parseLabUrl('?lab=compare&method=ga&color=fire', TEST_RECIPES);
    expect(withColor.errors).toEqual([]);
    expect(withColor.mode.startBlocked).toBe(false);
    expect(withColor.mode.colorCategory).toBe('fire');
    expect(withColor.mode.floor).toBe('navy');
    expect(withColor.mode.customHex).toBeNull();

    const withoutColor = parseLabUrl('?lab=compare&method=ga', TEST_RECIPES);
    expect(withoutColor.errors).toEqual([]);
    expect(withoutColor.mode.colorCategory).toBeNull();
    expect(withoutColor.mode.floor).toBe('black');
  });

  it('유효한 color · floor · hex 조합을 정규화해 해석한다', () => {
    const res = parseLabUrl(
      '?lab=compare&method=na&color=lightning&floor=bandTop&hex=EECD32',
      TEST_RECIPES,
    );
    expect(res.errors).toEqual([]);
    expect(res.mode.colorCategory).toBe('lightning');
    expect(res.mode.floor).toBe('bandTop');
    expect(res.mode.customHex).toBe('#eecd32');
  });

  it.each([
    ['?lab=measure&color=fire', 'measure에서 color 차단'],
    ['?lab=font&color=fire', 'font에서 color 차단'],
    ['?lab=compare&method=ga&color=support', '알 수 없는 color 차단'],
    ['?lab=measure&floor=navy', 'measure에서 floor 차단'],
    ['?lab=font&floor=navy', 'font에서 floor 차단'],
    ['?lab=compare&method=ga&floor=white', '알 수 없는 floor 차단'],
    ['?lab=compare&method=ga&hex=d63318', 'color 없는 hex 차단'],
    ['?lab=compare&method=ga&color=fire&hex=xyz', '잘못된 hex 차단'],
    ['?lab=font&hex=d63318', 'font에서 hex 차단'],
  ])('잘못된 파라미터 조합 차단: %s (%s)', (query) => {
    const res = parseLabUrl(query, TEST_RECIPES);
    expect(res.errors.length).toBeGreaterThan(0);
    expect(res.mode.startBlocked).toBe(true);
  });

  it('buildCompareUrl이 기존 4인자 호환성을 지키고 colorOpts를 선택 직렬화한다', () => {
    const baseUrl = buildCompareUrl('http://localhost:8080/', 'ga', { ga: 'ga1' }, {});
    expect(baseUrl).toContain('lab=compare');
    expect(baseUrl).toContain('method=ga');
    expect(baseUrl).not.toContain('color=');
    expect(baseUrl).not.toContain('floor=');
    expect(baseUrl).not.toContain('hex=');

    const colorUrl = buildCompareUrl(
      'http://localhost:8080/',
      'na',
      { na: 'na1' },
      {},
      { color: 'lightning', floor: 'navyHigh', hex: '#eecd32' },
    );
    const parsed = new URL(colorUrl);
    expect(parsed.searchParams.get('method')).toBe('na');
    expect(parsed.searchParams.get('color')).toBe('lightning');
    expect(parsed.searchParams.get('floor')).toBe('navyHigh');
    expect(parsed.searchParams.get('hex')).toBe('#eecd32');
  });

  it('ra 비교판은 더미 수 3마리·최소 거리 240·절반 폭 340을 쓰고 다른 방식은 기본값을 유지한다', () => {
    expect(COMPARE_RA_LIVE_HALF).toBe(340);
    expect(COMPARE_RA_SPAWN_CLEAR_RADIUS).toBe(240);
    expect(compareLiveHalf('ra')).toBe(COMPARE_RA_LIVE_HALF);
    expect(compareLiveHalf('ga')).toBe(COMPARE_LIVE_HALF);
    expect(compareLiveHalf(null)).toBe(COMPARE_LIVE_HALF);

    expect(compareDummyCount('ra')).toBe(COMPARE_RA_DUMMY_COUNT);
    expect(compareDummyCount('na')).toBe(COMPARE_DUMMY_COUNT);
    expect(compareDummyCount(null)).toBe(COMPARE_DUMMY_COUNT);

    expect(compareSpawnClearRadius('ra')).toBe(COMPARE_RA_SPAWN_CLEAR_RADIUS);
    expect(compareSpawnClearRadius('da')).toBe(MEASURE_SPAWN_CLEAR_RADIUS);

    const ptDefault = measureSpawnPoint(
      { center: { x: 0, y: 0 }, viewHalfW: 420, viewHalfH: 420 },
      0.5,
      0.5,
    );
    expect(Math.hypot(ptDefault.x, ptDefault.y)).toBeCloseTo(MEASURE_SPAWN_CLEAR_RADIUS);

    const ptRa = measureSpawnPoint(
      { center: { x: 0, y: 0 }, viewHalfW: 420, viewHalfH: 420 },
      0.5,
      0.5,
      COMPARE_RA_SPAWN_CLEAR_RADIUS,
    );
    expect(Math.hypot(ptRa.x, ptRa.y)).toBeCloseTo(COMPARE_RA_SPAWN_CLEAR_RADIUS);
  });
});
