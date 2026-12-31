import { type ISpellData, SpellCategory } from '../../data/GameTypes';
import { spellCategoryColor } from '../spell/SpellVisual';

/**
 * HUD 마법 아이콘 행의 한 칸 표시 데이터 (채워진 슬롯). 빈 슬롯은 `null`로 표현한다.
 * 색·라벨만 담고 렌더(Sprite 틴트·Label)는 HUD(HudController) 책임.
 */
export interface SpellIconSlot {
  /** 마법 id */
  id: string;
  /** 분류색 [r,g,b] (0~255) — spellCategoryColor 결과 */
  colorRgb: readonly [number, number, number];
  /** 표시 라벨 = 분류 이니셜 + 티어 (예: "F1") */
  label: string;
}

/**
 * 마법 분류의 표시 이니셜 (fire→F / ice→I / lightning→L / support→S).
 * 미매핑 분류는 첫 글자 대문자로 폴백한다.
 * @param category 마법 분류 문자열
 */
export function categoryInitial(category: string): string {
  switch (category) {
    case SpellCategory.Fire:
      return 'F';
    case SpellCategory.Ice:
      return 'I';
    case SpellCategory.Lightning:
      return 'L';
    case SpellCategory.Support:
      return 'S';
    default:
      return category.charAt(0).toUpperCase();
  }
}

/**
 * 보유 마법 id 목록을 HUD 슬롯 배열로 빌드한다 (순수 — cc import 없음).
 * 티어 오름차순(동률은 입력=획득 순서 보존)으로 앞칸부터 채우고, 남는 칸은 빈 슬롯(null)으로 패딩한다.
 * 데이터에 없는 id(getSpell=null)는 정합성 가드로 생략한다.
 * @param ownedIds 보유 마법 id (로드아웃 순서)
 * @param getSpell id→마법 데이터 조회 (미존재는 null)
 * @param maxSlots 표시할 슬롯 정원 (= LoadoutLogic.maxSlots, 6..8)
 * @returns 길이 maxSlots의 슬롯 배열 (채운 칸은 SpellIconSlot, 나머지는 null)
 */
export function buildSpellIconRow(
  ownedIds: string[],
  getSpell: (id: string) => ISpellData | null,
  maxSlots: number,
): (SpellIconSlot | null)[] {
  // 보유 id → 마법 데이터. 데이터에 없는 id는 생략(정합성 가드).
  const spells = ownedIds.map((id) => getSpell(id)).filter((s): s is ISpellData => s !== null);
  // 서클 오름차순 정렬 — 동률은 인덱스로 타이브레이크해 입력(획득) 순서를 보존한다(명시적 안정 정렬).
  const sorted = spells
    .map((s, i) => ({ s, i }))
    .sort((a, b) => a.s.circle - b.s.circle || a.i - b.i)
    .map((e) => e.s);
  // 정원까지 잘라 슬롯 디스크립터로, 나머지는 빈 슬롯(null)으로 패딩.
  const slots: (SpellIconSlot | null)[] = sorted.slice(0, maxSlots).map((s) => ({
    id: s.id,
    colorRgb: spellCategoryColor(s.category),
    label: `${categoryInitial(s.category)}${s.circle}`,
  }));
  while (slots.length < maxSlots) slots.push(null);
  return slots;
}

/**
 * 고정 행 그리드(`Layout.Constraint.FIXED_ROW`) 기준 마법 슬롯 컨테이너의 목표 폭(px)을 계산한다.
 * 6슬롯(3열×2행, 48px·간격 8px)은 160px, 7~8슬롯(4열×2행)은 216px이다.
 * @param maxSlots 활성 슬롯 정원 (1 미만·비유한 입력은 1로 폴백)
 * @param slotSize 슬롯 한 변 크기(px) (0 이하·비유한 입력은 0으로 폴백)
 * @param gap 열 간격(px) (0 이하·비유한 입력은 0으로 폴백)
 * @param rows 고정 행 수 (기본 2, 1 미만·비유한 입력은 1로 폴백)
 * @returns 컨테이너 폭(px)
 */
export function computeSpellContainerWidth(
  maxSlots: number,
  slotSize: number,
  gap: number,
  rows = 2,
): number {
  const safeSlots = Math.max(1, Number.isFinite(maxSlots) ? Math.floor(maxSlots) : 1);
  const safeRows = Math.max(1, Number.isFinite(rows) ? Math.floor(rows) : 1);
  const safeSlotSize = Number.isFinite(slotSize) && slotSize > 0 ? slotSize : 0;
  const safeGap = Number.isFinite(gap) && gap > 0 ? gap : 0;
  const cols = Math.ceil(safeSlots / safeRows);
  return cols * safeSlotSize + Math.max(0, cols - 1) * safeGap;
}
