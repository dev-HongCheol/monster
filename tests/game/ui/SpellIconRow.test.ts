import { describe, expect, it } from 'vitest';
import { type ISpellData, SpellCategory } from '../../../game/assets/scripts/data/GameTypes';
import { spellCategoryColor } from '../../../game/assets/scripts/logic/spell/SpellVisual';
import {
  buildSpellIconRow,
  categoryInitial,
  computeSpellContainerWidth,
} from '../../../game/assets/scripts/logic/ui/SpellIconRowLogic';

/** 최소 마법 픽스처 — 아이콘 행 로직은 id·category·circle만 읽는다. */
function spell(id: string, category: SpellCategory, circle: number): ISpellData {
  return { id, category, circle } as unknown as ISpellData;
}

/** 픽스처 맵으로 getSpell 콜백을 만든다(미보유 id는 null). */
function lookup(...spells: ISpellData[]): (id: string) => ISpellData | null {
  const map = new Map(spells.map((s) => [s.id, s]));
  return (id: string) => map.get(id) ?? null;
}

describe('categoryInitial — 분류 이니셜', () => {
  it('fire는 "F"다', () => {
    expect(categoryInitial(SpellCategory.Fire)).toBe('F');
  });

  it('ice는 "I"다', () => {
    expect(categoryInitial(SpellCategory.Ice)).toBe('I');
  });

  it('lightning은 "L"이다', () => {
    expect(categoryInitial(SpellCategory.Lightning)).toBe('L');
  });

  it('support는 "S"다', () => {
    expect(categoryInitial(SpellCategory.Support)).toBe('S');
  });
});

describe('buildSpellIconRow — 슬롯 배열 빌드', () => {
  it('보유가 없으면 길이 maxSlots 전부 빈 슬롯(null)이다', () => {
    const row = buildSpellIconRow([], lookup(), 6);
    expect(row).toHaveLength(6);
    expect(row.every((s) => s === null)).toBe(true);
  });

  it('1개 보유면 앞칸을 채우고 나머지는 빈 슬롯이다', () => {
    const fireball = spell('fireball', SpellCategory.Fire, 1);
    const row = buildSpellIconRow(['fireball'], lookup(fireball), 6);
    expect(row).toHaveLength(6);
    expect(row[0]).toEqual({
      id: 'fireball',
      colorRgb: spellCategoryColor(SpellCategory.Fire),
      label: 'F1',
    });
    expect(row.slice(1).every((s) => s === null)).toBe(true);
  });

  it('서클 오름차순으로 정렬한다 (F1 → I3)', () => {
    const fireball = spell('fireball', SpellCategory.Fire, 1);
    const frostNova = spell('frost_nova', SpellCategory.Ice, 3);
    // 입력은 티어 역순으로 넣어도 정렬돼야 한다
    const row = buildSpellIconRow(['frost_nova', 'fireball'], lookup(fireball, frostNova), 6);
    expect(row[0]?.label).toBe('F1');
    expect(row[1]?.label).toBe('I3');
  });

  it('중간 서클을 사이에 끼워 정렬한다 (I1 → F2 → I3)', () => {
    const iceMissile = spell('ice_missile', SpellCategory.Ice, 1);
    const flameRing = spell('flame_ring', SpellCategory.Fire, 2);
    const frostNova = spell('frost_nova', SpellCategory.Ice, 3);
    const row = buildSpellIconRow(
      ['frost_nova', 'flame_ring', 'ice_missile'],
      lookup(iceMissile, flameRing, frostNova),
      6,
    );
    expect(row[0]?.label).toBe('I1');
    expect(row[1]?.label).toBe('F2');
    expect(row[2]?.label).toBe('I3');
  });

  it('같은 티어는 입력(획득) 순서를 보존한다 (안정 정렬)', () => {
    const fireball = spell('fireball', SpellCategory.Fire, 1);
    const iceMissile = spell('ice_missile', SpellCategory.Ice, 1);
    const lightning = spell('lightning_bolt', SpellCategory.Lightning, 1);
    const row = buildSpellIconRow(
      ['lightning_bolt', 'fireball', 'ice_missile'],
      lookup(fireball, iceMissile, lightning),
      6,
    );
    expect(row[0]?.id).toBe('lightning_bolt');
    expect(row[1]?.id).toBe('fireball');
    expect(row[2]?.id).toBe('ice_missile');
  });

  it('getSpell이 null인 id는 슬롯에서 생략한다 (데이터 정합성 가드)', () => {
    const fireball = spell('fireball', SpellCategory.Fire, 1);
    const row = buildSpellIconRow(['ghost', 'fireball'], lookup(fireball), 6);
    expect(row[0]?.id).toBe('fireball');
    expect(row.filter((s) => s !== null)).toHaveLength(1);
  });

  it('보유가 maxSlots를 넘으면 티어순 앞에서 잘라 채운다 (빈칸 없음)', () => {
    const fireball = spell('fireball', SpellCategory.Fire, 1);
    const iceMissile = spell('ice_missile', SpellCategory.Ice, 1);
    const frostNova = spell('frost_nova', SpellCategory.Ice, 3);
    const row = buildSpellIconRow(
      ['frost_nova', 'fireball', 'ice_missile'],
      lookup(fireball, iceMissile, frostNova),
      2,
    );
    expect(row).toHaveLength(2);
    expect(row.every((s) => s !== null)).toBe(true);
    // 티어 3(frost_nova)은 잘려 나간다
    expect(row.some((s) => s?.id === 'frost_nova')).toBe(false);
  });

  it('라벨은 분류 이니셜 + 서클이다 (flame_ring → "F2")', () => {
    const flameRing = spell('flame_ring', SpellCategory.Fire, 2);
    const row = buildSpellIconRow(['flame_ring'], lookup(flameRing), 6);
    expect(row[0]?.label).toBe('F2');
  });

  it('7·8슬롯 정원을 요청하면 길이를 맞추고 서클순으로 채운 뒤 빈 슬롯으로 패딩한다', () => {
    const s1 = spell('fire_bolt', SpellCategory.Fire, 1);
    const s2 = spell('frost_nova', SpellCategory.Ice, 2);
    const s3 = spell('chain_lightning', SpellCategory.Lightning, 3);
    const s4 = spell('sages_eye', SpellCategory.Support, 4);
    const row7 = buildSpellIconRow(
      ['sages_eye', 'chain_lightning', 'frost_nova', 'fire_bolt'],
      lookup(s1, s2, s3, s4),
      7,
    );
    expect(row7).toHaveLength(7);
    expect(row7.slice(0, 4).map((x) => x?.label)).toEqual(['F1', 'I2', 'L3', 'S4']);
    expect(row7.slice(4).every((x) => x === null)).toBe(true);

    const eight = Array.from({ length: 9 }, (_, i) => spell(`sp${i}`, SpellCategory.Fire, 1));
    const row8 = buildSpellIconRow(
      eight.map((s) => s.id),
      lookup(...eight),
      8,
    );
    expect(row8).toHaveLength(8);
    expect(row8.every((x) => x !== null)).toBe(true);
    expect(row8.some((x) => x?.id === 'sp8')).toBe(false);
  });
});

describe('computeSpellContainerWidth — 동적 그리드 폭 계산', () => {
  it('slotSize=48, gap=8, rows=2 기준으로 6슬롯은 160px, 7~8슬롯은 216px이다', () => {
    expect(computeSpellContainerWidth(6, 48, 8)).toBe(160);
    expect(computeSpellContainerWidth(7, 48, 8)).toBe(216);
    expect(computeSpellContainerWidth(8, 48, 8)).toBe(216);
  });

  it('명시적 행 수와 소수점 입력을 처리한다', () => {
    expect(computeSpellContainerWidth(6, 48, 8, 1)).toBe(6 * 48 + 5 * 8);
    expect(computeSpellContainerWidth(7.9, 48, 8, 2.9)).toBe(216);
  });

  it('0·음수·NaN 같은 비정상 입력을 안전하게 방어한다', () => {
    expect(computeSpellContainerWidth(0, 48, 8, 2)).toBe(48);
    expect(computeSpellContainerWidth(-4, 48, 8, 0)).toBe(48);
    expect(computeSpellContainerWidth(Number.NaN, 48, 8, Number.NaN)).toBe(48);
    expect(computeSpellContainerWidth(6, -10, -5, 2)).toBe(0);
    expect(computeSpellContainerWidth(6, Number.NaN, Number.POSITIVE_INFINITY, 2)).toBe(0);
  });
});
