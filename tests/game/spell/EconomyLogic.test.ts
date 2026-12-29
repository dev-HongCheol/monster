import { describe, expect, it } from 'vitest';
import type {
  BodyStatKey,
  IGrowthSpellData,
  SpellSubUpgradeKey,
} from '../../../game/assets/scripts/data/GameTypes';
import {
  type ISaveValidationCatalog,
  parseSaveData,
  serializeSaveData,
} from '../../../game/assets/scripts/logic/shared/SaveLogic';
import {
  bodyStatUpgradeCost,
  buildSaveSpellCatalog,
  canBuyZoneCompression,
  canUnlockSpell,
  capacityBreakCost,
  enemySpDropUpgradeCost,
  enemyWeightUpgradeCost,
  isCircleUnlocked,
  memorizeLimits,
  slotBreakCost,
  spellSubUpgradeCost,
  zoneCompressionCost,
} from '../../../game/assets/scripts/logic/spell/EconomyLogic';
import { MVP_SPELLS, makeSave, SPELL_CATALOG } from './growthTestFixtures';

describe('EconomyLogic — SP 경제 비용 7종 및 도감 압축 자격', () => {
  it.each([
    [1, 0, 60],
    [1, 4, Math.round(60 * 1.8 ** 4)],
    [2, 0, 150],
    [3, 0, 350],
    [4, 0, 750],
    [4, 4, Math.round(750 * 1.8 ** 4)],
  ])('spellSubUpgradeCost(%i, %i) = %i', (circle, lv, expected) => {
    expect(spellSubUpgradeCost(circle, lv)).toBe(expected);
  });

  it('spellSubUpgradeCost는 만렙·범위 밖·비정수를 null로 반환한다', () => {
    expect(spellSubUpgradeCost(1, 5)).toBeNull();
    expect(spellSubUpgradeCost(1, -1)).toBeNull();
    expect(spellSubUpgradeCost(5, 0)).toBeNull();
    expect(spellSubUpgradeCost(0, 0)).toBeNull();
    expect(spellSubUpgradeCost(1, 1.5)).toBeNull();
    expect(spellSubUpgradeCost(1, Number.NaN)).toBeNull();
  });

  it('bodyStatUpgradeCost는 Lv.9→10 tierMult(1.75)를 적용하고 5종 올맥스 합계는 609,771 SP다', () => {
    const stats: BodyStatKey[] = ['maxHpLv', 'defenseLv', 'spGainLv', 'attackLv', 'castSpeedLv'];
    expect(bodyStatUpgradeCost('attackLv', 9)).toBe(Math.round(100 * 1.3 ** 9 * 1.0));
    expect(bodyStatUpgradeCost('attackLv', 10)).toBe(Math.round(100 * 1.3 ** 10 * 1.75));
    expect(bodyStatUpgradeCost('attackLv', 20)).toBeNull();
    expect(bodyStatUpgradeCost('maxHpLv', -1)).toBeNull();

    const perStatTotals: Record<BodyStatKey, number> = {
      maxHpLv: 0,
      defenseLv: 0,
      spGainLv: 0,
      attackLv: 0,
      castSpeedLv: 0,
    };
    let grandTotal = 0;
    for (const stat of stats) {
      for (let lv = 0; lv < 20; lv++) {
        const cost = bodyStatUpgradeCost(stat, lv);
        expect(cost).not.toBeNull();
        perStatTotals[stat] += cost ?? 0;
        grandTotal += cost ?? 0;
      }
    }
    expect(perStatTotals).toEqual({
      maxHpLv: 66875,
      defenseLv: 107083,
      spGainLv: 164365,
      attackLv: 107083,
      castSpeedLv: 164365,
    });
    expect(grandTotal).toBe(609771);
  });

  it('capacityBreakCost는 MVP Lv.0..6 합계 12,669 SP이며 Lv.7 이상을 거부한다', () => {
    let sum = 0;
    for (let lv = 0; lv < 7; lv++) {
      const c = capacityBreakCost(lv);
      expect(c).toBe(Math.round(500 * 1.42 ** lv));
      sum += c ?? 0;
    }
    expect(sum).toBe(12669);
    expect(capacityBreakCost(7)).toBeNull();
    expect(capacityBreakCost(-1)).toBeNull();
  });

  it('slotBreakCost는 0→8000, 1→35000, 그 외 null을 반환한다', () => {
    expect(slotBreakCost(0)).toBe(8000);
    expect(slotBreakCost(1)).toBe(35000);
    expect(slotBreakCost(2)).toBeNull();
    expect(slotBreakCost(-1)).toBeNull();
  });

  it('zoneCompressionCost는 Lv.0..2 고정이며 customCosts가 더 길어도 Lv.3 이상을 차단한다', () => {
    expect(zoneCompressionCost(0)).toBe(600);
    expect(zoneCompressionCost(1)).toBe(1800);
    expect(zoneCompressionCost(2)).toBe(4500);
    expect(zoneCompressionCost(3)).toBeNull();
    expect(zoneCompressionCost(3, [100, 200, 300, 400])).toBeNull();
    expect(zoneCompressionCost(0, [-1, 200, 300])).toBeNull();
    expect(zoneCompressionCost(0, [1.5, 200, 300])).toBeNull();
  });

  it('enemyWeight/SpDropUpgradeCost는 trackIndex 0..9와 안전 정수 경계를 검증한다', () => {
    expect(enemyWeightUpgradeCost(0, 0)).toBe(80);
    expect(enemyWeightUpgradeCost(9, 9)).toBe(Math.round((80 + 9 * 40) * 1.35 ** 9));
    expect(enemyWeightUpgradeCost(0, 10)).toBeNull();
    expect(enemyWeightUpgradeCost(-1, 0)).toBeNull();
    expect(enemyWeightUpgradeCost(Number.MAX_SAFE_INTEGER, 9)).toBeNull();

    expect(enemySpDropUpgradeCost(0, 0)).toBe(100);
    expect(enemySpDropUpgradeCost(9, 9)).toBe(Math.round((100 + 9 * 50) * 1.4 ** 9));
    expect(enemySpDropUpgradeCost(0, 10)).toBeNull();
    expect(enemySpDropUpgradeCost(1.2, 0)).toBeNull();
    expect(enemySpDropUpgradeCost(Number.MAX_SAFE_INTEGER, 9)).toBeNull();
  });

  it('canBuyZoneCompression은 잘못된 구역·보스 매핑 불일치·미격파·만렙·SP 부족을 분리해 검사한다', () => {
    const zoneBossIds: Record<string, string> = { '1': 'imugi', '2': 'future_boss' };
    const cleared = makeSave({ sp: 99999, clearedBossIds: ['imugi'] });

    expect(canBuyZoneCompression('', cleared, zoneBossIds)).toEqual({
      ok: false,
      reason: 'invalid_zone',
    });
    expect(canBuyZoneCompression('__proto__', cleared, zoneBossIds)).toEqual({
      ok: false,
      reason: 'invalid_zone',
    });
    expect(canBuyZoneCompression('99', cleared, zoneBossIds)).toEqual({
      ok: false,
      reason: 'invalid_zone',
    });
    // 1구역 보스(imugi)만 격파한 상태에서 2구역 압축 구매는 차단된다.
    expect(canBuyZoneCompression('2', cleared, zoneBossIds)).toEqual({
      ok: false,
      reason: 'boss_not_cleared',
    });

    const uncleared = makeSave({ sp: 99999, clearedBossIds: [] });
    expect(canBuyZoneCompression('1', uncleared, zoneBossIds)).toEqual({
      ok: false,
      reason: 'boss_not_cleared',
    });

    const maxed = makeSave({
      sp: 99999,
      clearedBossIds: ['imugi'],
      codex: {
        checkpointTrackIndex: 0,
        zoneCompressionLevels: { '1': 3 },
        enemyWeightLv: {},
        enemySpDropLv: {},
      },
    });
    expect(canBuyZoneCompression('1', maxed, zoneBossIds)).toEqual({
      ok: false,
      reason: 'already_max',
    });

    const poor = makeSave({ sp: 599, clearedBossIds: ['imugi'] });
    expect(canBuyZoneCompression('1', poor, zoneBossIds)).toEqual({
      ok: false,
      reason: 'insufficient_sp',
    });

    const okSave = makeSave({ sp: 600, clearedBossIds: ['imugi'] });
    expect(canBuyZoneCompression('1', okSave, zoneBossIds)).toEqual({
      ok: true,
      spCost: 600,
      nextLevel: 1,
    });
  });
});

describe('EconomyLogic — 메모라이즈 상한 · 서클 해금 · 엄격 카탈로그 어댑터', () => {
  it('memorizeLimits는 슬롯 6..8과 용량 스키마 상한(Lv.20 → 125)을 계산한다', () => {
    expect(memorizeLimits({ capacityBreakLv: 0, slotBreakLv: 0 })).toEqual({
      maxSlots: 6,
      maxCapacity: 25,
    });
    expect(memorizeLimits({ capacityBreakLv: 7, slotBreakLv: 2 })).toEqual({
      maxSlots: 8,
      maxCapacity: 60,
    });
    expect(memorizeLimits({ capacityBreakLv: 20, slotBreakLv: 9 })).toEqual({
      maxSlots: 8,
      maxCapacity: 125,
    });
    expect(memorizeLimits({ capacityBreakLv: 99, slotBreakLv: -1 })).toEqual({
      maxSlots: 6,
      maxCapacity: 125,
    });
  });

  it('isCircleUnlocked와 canUnlockSpell은 서클 결계·금지 키·마법책(spCost: 0)을 동시 검증한다', () => {
    expect(isCircleUnlocked(1, [], SPELL_CATALOG)).toBe(true);
    expect(isCircleUnlocked(2, ['fire_bolt'], SPELL_CATALOG)).toBe(true);
    expect(isCircleUnlocked(3, ['fire_bolt'], SPELL_CATALOG)).toBe(false);
    expect(isCircleUnlocked(2, ['__proto__'], SPELL_CATALOG)).toBe(false);

    const noBook = makeSave({
      sp: 99999,
      unlockedSpellIds: ['fire_bolt', 'flame_ring', 'fireball'],
      itemInventory: [],
    });
    expect(canUnlockSpell('flame_pillar', noBook, SPELL_CATALOG)).toEqual({
      ok: false,
      reason: 'missing_spell_book',
    });

    const lockedCircle = makeSave({
      sp: 99999,
      unlockedSpellIds: ['fire_bolt'],
      itemInventory: [{ uid: 'b-1', itemId: 'book_flame_pillar', itemKind: 'spell_book' }],
    });
    expect(canUnlockSpell('flame_pillar', lockedCircle, SPELL_CATALOG)).toEqual({
      ok: false,
      reason: 'prev_circle_locked',
    });

    const canBook = makeSave({
      sp: 0,
      unlockedSpellIds: ['fire_bolt', 'flame_ring', 'fireball'],
      itemInventory: [{ uid: 'b-1', itemId: 'book_flame_pillar', itemKind: 'spell_book' }],
    });
    expect(canUnlockSpell('flame_pillar', canBook, SPELL_CATALOG)).toEqual({
      ok: true,
      spCost: 0,
      consumedBookUid: 'b-1',
    });

    expect(canUnlockSpell('__proto__', canBook, SPELL_CATALOG)).toEqual({
      ok: false,
      reason: 'unknown_spell',
    });
    expect(canUnlockSpell('fire_bolt', canBook, SPELL_CATALOG)).toEqual({
      ok: false,
      reason: 'already_unlocked',
    });
    expect(
      canUnlockSpell(
        'ice_missile',
        makeSave({ sp: 99, unlockedSpellIds: ['fire_bolt'] }),
        SPELL_CATALOG,
      ),
    ).toEqual({
      ok: false,
      reason: 'insufficient_sp',
    });
  });

  it('buildSaveSpellCatalog는 불량 항목 시 전체 실패하고 정상 16종은 SaveLogic 왕복을 통과한다', () => {
    const dup = buildSaveSpellCatalog([MVP_SPELLS[0], MVP_SPELLS[0]]);
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.errorCode).toBe('duplicate_spell_id');

    const badId = buildSaveSpellCatalog([{ ...MVP_SPELLS[0], id: '__proto__' }]);
    expect(badId.ok).toBe(false);
    if (!badId.ok) expect(badId.errorCode).toBe('invalid_spell_id');

    const badCost = buildSaveSpellCatalog([{ ...MVP_SPELLS[0], memorizeCost: -1 }]);
    expect(badCost.ok).toBe(false);
    if (!badCost.ok) expect(badCost.errorCode).toBe('invalid_memorize_cost');

    const badSub = buildSaveSpellCatalog([{ ...MVP_SPELLS[0], subUpgrades: ['damage', 'damage'] }]);
    expect(badSub.ok).toBe(false);
    if (!badSub.ok) expect(badSub.errorCode).toBe('invalid_sub_upgrade');

    // 비객체 항목과 비배열·누락·빈 배열 subUpgrades는 정상 세이브 보호를 위해 전체 실패해야 한다.
    const badEntry = buildSaveSpellCatalog([null as unknown as IGrowthSpellData]);
    expect(badEntry.ok).toBe(false);
    if (!badEntry.ok) expect(badEntry.errorCode).toBe('invalid_spell_id');

    for (const invalidSubs of [{}, [], null, undefined]) {
      const res = buildSaveSpellCatalog([
        { ...MVP_SPELLS[0], subUpgrades: invalidSubs as unknown as SpellSubUpgradeKey[] },
      ]);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.errorCode).toBe('invalid_sub_upgrade');
    }

    // toString이 null인 악성 객체가 유입돼도 오류 메시지 생성에서 예외 없이 실패 결과를 반환해야 한다.
    const hostile = { toString: null };
    const hostileId = buildSaveSpellCatalog([
      { ...MVP_SPELLS[0], id: hostile as unknown as string },
    ]);
    expect(hostileId.ok).toBe(false);
    if (!hostileId.ok) expect(hostileId.errorCode).toBe('invalid_spell_id');

    const hostileCost = buildSaveSpellCatalog([
      { ...MVP_SPELLS[0], memorizeCost: hostile as unknown as number },
    ]);
    expect(hostileCost.ok).toBe(false);
    if (!hostileCost.ok) expect(hostileCost.errorCode).toBe('invalid_memorize_cost');

    const hostileSub = buildSaveSpellCatalog([
      { ...MVP_SPELLS[0], subUpgrades: [hostile as unknown as SpellSubUpgradeKey] },
    ]);
    expect(hostileSub.ok).toBe(false);
    if (!hostileSub.ok) expect(hostileSub.errorCode).toBe('invalid_sub_upgrade');

    const built = buildSaveSpellCatalog(MVP_SPELLS);
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const fullCatalog: ISaveValidationCatalog = {
      spells: built.spells,
      items: {
        oak_staff: { itemKind: 'equipment', gearSlot: 'staff' },
        mana_cloth_robe: { itemKind: 'equipment', gearSlot: 'armor' },
        yeouiju: { itemKind: 'relic' },
        book_flame_pillar: { itemKind: 'spell_book' },
      },
      enemyIds: ['dalgyal', 'dueokshini', 'imugi'],
      bosses: {
        imugi: {
          zoneId: 1,
          minTrackIndex: 10,
          dropRolls: 2,
          dropPoolItemIds: ['oak_staff', 'mana_cloth_robe', 'yeouiju', 'book_flame_pillar'],
        },
      },
      zoneBossIds: { '1': 'imugi' },
      checkpointTrackIndices: [0, 5],
      isUnlockPairValid: (track, zone) => (track >= 10 ? zone === 2 : zone === 1),
    };

    const save = makeSave({
      unlockedSpellIds: MVP_SPELLS.map((s) => s.id),
      equippedSpellIds: ['fire_bolt', 'flame_pillar'],
      spellSubLevels: {
        chain_lightning: { damage: 2, chainCount: 3, range: 1 },
        sages_eye: { procChance: 5, effectPower: 5 },
      },
    });
    const serialized = serializeSaveData(save);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    const parsed = parseSaveData(serialized.raw, fullCatalog);
    expect(parsed.ok).toBe(true);
  });
});
