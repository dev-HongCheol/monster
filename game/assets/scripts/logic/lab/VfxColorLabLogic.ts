import type { IVfxRecipe, MethodKey } from './VfxRecipeLogic';

/** 가산 이펙트 색 비교 대상 분류(support는 오라 형태라 슬롯·카드 표식만 다룬다). */
export type ColorCategoryKey = 'fire' | 'ice' | 'lightning';

/** L1-3 밤 바닥 띠 전환 단계. */
export type FloorBandKey = 'navy' | 'navyHigh' | 'bandTop' | 'black';

/** 분류색 비교 행 하나를 설명하는 후보 메타데이터. */
export interface IColorCandidate {
  id: string;
  label: string;
  color: string;
  note: string;
}

/** 비교판 칸 왼쪽 절반에 까는 바닥 띠 색 하나. */
export interface IFloorBand {
  key: FloorBandKey;
  label: string;
  color: string;
}

/** 색 비교 행 하나 — 원본 레시피를 변형하지 않고 복제한 값과 후보 메타데이터를 묶는다. */
export interface IColorCompareRow {
  recipe: IVfxRecipe;
  candidate: IColorCandidate;
}

/** 색 비교 페이지 하나를 반환하는 순수 헬퍼 결과. */
export interface IColorComparePage {
  /** 현재 페이지 index (0-based) */
  page: number;
  /** 전체 페이지 수 (1 이상) */
  pageCount: number;
  /** 페이지 표시 레이블 (예: `A안`, `B안`). 단일 페이지 분류면 `null` */
  pageLabel: string | null;
  /** 이 페이지에 그릴 비교 행 목록 (항상 기본 4행, 유효한 `customHex` 지정 시 +1행) */
  rows: IColorCompareRow[];
}

/** 색 비교 판정 기록 입력. */
export interface IColorVerdictInput {
  method: MethodKey;
  recipeId: string;
  blend: 'add' | 'alpha';
  category: ColorCategoryKey;
  floor: FloorBandKey;
  selected: IColorCandidate;
  candidates: readonly IColorCandidate[];
}

/** 색 비교 대상 분류 순서. */
export const COLOR_CATEGORIES: readonly ColorCategoryKey[] = ['fire', 'ice', 'lightning'];

/** 분류별 한국어 표시 이름. */
export const COLOR_CATEGORY_NAMES: Readonly<Record<ColorCategoryKey, string>> = {
  fire: '화염',
  ice: '얼음',
  lightning: '번개',
};

/** L1-3 밤 바닥 띠 4단계. `B` 키가 이 순서로 순환한다. */
export const FLOOR_BANDS: readonly IFloorBand[] = [
  { key: 'navy', label: '밤 중앙값 네이비', color: '#18223a' },
  { key: 'navyHigh', label: '밤 상한 네이비', color: '#404f6c' },
  { key: 'bandTop', label: '띠 상한 회색', color: '#505050' },
  { key: 'black', label: '순검정', color: '#000000' },
];

/**
 * 분류별 비교 후보(화염·번개 4종, 얼음 7종: A안 L1-8 통과 4종 + B안 이펙트 분리 서리·백청 3종).
 */
export const COLOR_CANDIDATES: Readonly<Record<ColorCategoryKey, readonly IColorCandidate[]>> = {
  fire: [
    {
      id: 'cand-a',
      label: '후보 가',
      color: '#e34716',
      note: 'UI 2층 후보 가',
    },
    {
      id: 'deep-red',
      label: '화염 진붉음',
      color: '#d63318',
      note: '가산 주황 억제 미세 변형',
    },
    {
      id: 'current-code',
      label: '지금 코드',
      color: '#ff5a32',
      note: 'SpellVisual.ts 현행 값',
    },
    {
      id: 'legacy-lab',
      label: '기존 실험실',
      color: '#ff6a2a',
      note: '기각 기준선(너무 주황)',
    },
  ],
  ice: [
    {
      id: 'cand-a',
      label: '후보 가',
      color: '#66bbe3',
      note: 'A안 · UI 2층 후보 가 (L1-8 통과)',
    },
    {
      id: 'a-muted',
      label: 'A안 저채도 회청',
      color: '#81b2d5',
      note: 'A안 · L1-8 통과 · 하늘색 완화',
    },
    {
      id: 'a-teal',
      label: 'A안 청록 빙하',
      color: '#58c0d5',
      note: 'A안 · L1-8 통과 · 청록 편향',
    },
    {
      id: 'a-bright',
      label: 'A안 밝은 빙청',
      color: '#80b5ff',
      note: 'A안 · L1-8 통과 · 고명도',
    },
    {
      id: 'b-frost',
      label: 'B안 서리 백청',
      color: '#d4f1ff',
      note: 'B안 · 이펙트 분리 · 3형 색각 주의',
    },
    {
      id: 'b-ice',
      label: 'B안 빙결 아이스',
      color: '#b8ebff',
      note: 'B안 · 이펙트 분리 · 3형 색각 주의',
    },
    {
      id: 'b-glacier',
      label: 'B안 차가운 빙하',
      color: '#a6e4f7',
      note: 'B안 · 이펙트 분리 · 3형 색각 주의',
    },
  ],
  lightning: [
    {
      id: 'cand-a',
      label: '후보 가',
      color: '#f4ea68',
      note: 'UI 2층 후보 가',
    },
    {
      id: 'dim-yellow',
      label: '번개 완화',
      color: '#eecd32',
      note: '눈부심 완화(휘도 78%)',
    },
    {
      id: 'current-code',
      label: '지금 코드',
      color: '#ffe63c',
      note: 'SpellVisual.ts 현행 값',
    },
    {
      id: 'legacy-lab',
      label: '기존 실험실',
      color: '#ffe14d',
      note: '기각 기준선(겹침 눈부심)',
    },
  ],
};

const HEX_COLOR_RE = /^#?([0-9a-fA-F]{6})$/;

/** 문자열이 색 비교 분류 키인지 확인한다. */
export function isColorCategory(v: string): v is ColorCategoryKey {
  return (COLOR_CATEGORIES as readonly string[]).includes(v);
}

/** 문자열이 바닥 띠 키인지 확인한다. */
export function isFloorBand(v: string): v is FloorBandKey {
  return FLOOR_BANDS.some((b) => b.key === v);
}

/**
 * 6자리 16진수 색 문자열(`rrggbb` 또는 `#rrggbb`)을 소문자 `#rrggbb`로 정규화한다.
 * 형식이 맞지 않으면 `null`을 반환한다.
 */
export function normalizeHexColor(raw: string): string | null {
  const m = HEX_COLOR_RE.exec(raw);
  return m ? `#${m[1].toLowerCase()}` : null;
}

/** `#rrggbb` 색 문자열을 0~255 `[r, g, b]` 튜플로 변환한다. */
export function parseHexRgb(hex: string): readonly [number, number, number] {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return [255, 255, 255];
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

/** 키에 해당하는 바닥 띠 정보를 반환한다. */
export function getFloorBand(key: FloorBandKey): IFloorBand {
  return FLOOR_BANDS.find((b) => b.key === key) ?? FLOOR_BANDS[0];
}

/** `B` 키 순환 순서에 따른 다음 바닥 띠를 반환한다. */
export function nextFloorBand(key: FloorBandKey): IFloorBand {
  const i = FLOOR_BANDS.findIndex((b) => b.key === key);
  return FLOOR_BANDS[(i + 1) % FLOOR_BANDS.length];
}

/** 얼음 비교판 4행 페이지 정의(카메라 줌아웃 방지 — 2페이지에도 `cand-a`를 기준선으로 둔다). */
const ICE_PAGE_IDS: readonly (readonly [string, readonly string[]])[] = [
  ['A안', ['cand-a', 'a-muted', 'a-teal', 'a-bright']],
  ['B안', ['cand-a', 'b-frost', 'b-ice', 'b-glacier']],
];

/** 분류별 색 비교 페이지 수. 얼음은 4행 유지를 위해 A안/B안 2페이지로 나눈다. */
export function getColorPageCount(category: ColorCategoryKey): number {
  return category === 'ice' ? ICE_PAGE_IDS.length : 1;
}

/**
 * `K` 키 순환 순서(`null → fire → ice 1/2 → ice 2/2 → lightning → null`)에 따른 다음 분류·페이지를 반환한다.
 */
export function nextColorStep(
  curCategory: ColorCategoryKey | null,
  curPage: number,
): { category: ColorCategoryKey | null; page: number } {
  if (curCategory === null) return { category: COLOR_CATEGORIES[0], page: 0 };
  const pageCount = getColorPageCount(curCategory);
  if (curPage + 1 < pageCount) return { category: curCategory, page: curPage + 1 };
  const i = COLOR_CATEGORIES.indexOf(curCategory);
  if (i < 0 || i === COLOR_CATEGORIES.length - 1) return { category: null, page: 0 };
  return { category: COLOR_CATEGORIES[i + 1], page: 0 };
}

/**
 * 대표 레시피를 복제해 지정 페이지의 색 비교 행(기본 최대 4행, `customHex` 지정 시 +1행)을 반환한다.
 * 원본 `base` 객체는 변형하지 않는다.
 */
export function getColorComparePage(
  base: IVfxRecipe,
  category: ColorCategoryKey,
  page: number,
  customHex?: string | null,
): IColorComparePage {
  const all = buildColorCompareCandidates(base, category, customHex);
  const pageCount = getColorPageCount(category);
  if (category !== 'ice') {
    return { page: 0, pageCount: 1, pageLabel: null, rows: all };
  }
  const safePage = Math.max(0, Math.min(page, pageCount - 1));
  const [pageLabel, ids] = ICE_PAGE_IDS[safePage];
  const byId = new Map(all.map((r) => [r.candidate.id, r]));
  const rows: IColorCompareRow[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (row) rows.push(row);
  }
  const customRow = byId.get('custom');
  if (customRow) rows.push(customRow);
  return { page: safePage, pageCount, pageLabel, rows };
}

/** `K` 키 순환 순서(`null → fire → ice → lightning → null`)에 따른 다음 분류를 반환한다. */
export function nextColorCategory(cur: ColorCategoryKey | null): ColorCategoryKey | null {
  if (cur === null) return COLOR_CATEGORIES[0];
  const i = COLOR_CATEGORIES.indexOf(cur);
  if (i < 0 || i === COLOR_CATEGORIES.length - 1) return null;
  return COLOR_CATEGORIES[i + 1];
}

/**
 * 대표 레시피를 복제해 분류별 색 후보 목록(유효한 `customHex` 지정 시 `custom` 포함)을 만든다.
 * 원본 `base` 객체는 변형하지 않는다.
 */
export function buildColorCompareCandidates(
  base: IVfxRecipe,
  category: ColorCategoryKey,
  customHex?: string | null,
): IColorCompareRow[] {
  const list: IColorCandidate[] = [...COLOR_CANDIDATES[category]];
  const normCustom = customHex ? normalizeHexColor(customHex) : null;
  if (normCustom) {
    list.push({
      id: 'custom',
      label: '사용자 지정',
      color: normCustom,
      note: 'URL hex 비교 후보',
    });
  }
  return list.map((candidate) => ({
    recipe: { ...base, color: candidate.color },
    candidate,
  }));
}

/** 비교판 `J` 키 출력 상자에 넣을 분류색 판정 기록 문구를 만든다. */
export function formatColorVerdictText(input: IColorVerdictInput): string {
  const band = getFloorBand(input.floor);
  const catName = COLOR_CATEGORY_NAMES[input.category];
  const lines = [
    `[분류색 판정 기록 — ${catName}]`,
    `방식: ${input.method} · 레시피: ${input.recipeId} · 블렌드: ${input.blend}`,
    `바닥 띠: ${band.label} (${band.color})`,
    `선택 후보: ${input.selected.label} (${input.selected.color}) — ${input.selected.note}`,
    '비교 후보 목록:',
    ...input.candidates.map((c) => {
      const mark = c.id === input.selected.id ? '▶' : '·';
      return `  ${mark} ${c.label}: ${c.color} (${c.note})`;
    }),
  ];
  return lines.join('\n');
}
