import { describe, expect, it } from 'vitest';
import {
  type BodyStatKey,
  type IGrowthSpellData,
  type IItemData,
  type SaveDataV1,
  SpellCategory,
  SpellPattern,
  type SpellSubUpgradeKey,
} from '../../../game/assets/scripts/data/GameTypes';
import { applyDefense } from '../../../game/assets/scripts/logic/player/PlayerDamageLogic';
import {
  createInitialSaveData,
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
import {
  buildRoundStatSnapshot,
  computeEffectiveSpDrop,
  computeEnemyWeightMultiplier,
  computeSpellRuntimeStats,
  markCastStatusTarget,
  multiHitDamageRatio,
  projectilePenaltyFor,
  sumActiveItemBonuses,
} from '../../../game/assets/scripts/logic/spell/GrowthStatLogic';
import {
  applyArcaneMarkDamage,
  canTriggerEchoSupport,
  computeManaShieldDefense,
  resolveSagesEyeReduction,
  selectArcaneMarkTarget,
} from '../../../game/assets/scripts/logic/spell/SupportSpellLogic';

const ALL_SUB_KEYS: readonly SpellSubUpgradeKey[] = [
  'damage',
  'cooldown',
  'range',
  'duration',
  'projectileCount',
  'chainCount',
  'procChance',
  'effectPower',
];

const MVP_SPELLS: readonly IGrowthSpellData[] = [
  {
    id: 'fire_bolt',
    category: SpellCategory.Fire,
    circle: 1,
    memorizeCost: 2,
    unlockSpCost: 0,
    pattern: SpellPattern.Directional,
    subUpgrades: ['damage', 'cooldown', 'projectileCount'],
    damage: 32,
    cooldown: 0.5,
    projectileSpeed: 500,
    projectileRadius: 8,
    projectileCount: 1,
    multiHitFollowupRatio: 0.15,
  },
  {
    id: 'ice_missile',
    category: SpellCategory.Ice,
    circle: 1,
    memorizeCost: 2,
    unlockSpCost: 100,
    pattern: SpellPattern.Directional,
    subUpgrades: ['damage', 'cooldown', 'projectileCount', 'duration'],
    damage: 18,
    cooldown: 0.7,
    projectileSpeed: 450,
    projectileRadius: 8,
    projectileCount: 1,
    multiHitFollowupRatio: 0.15,
    onHitStatus: { kind: 'slow', chance: 0.9, durationSec: 2.0 },
  },
  {
    id: 'spark',
    category: SpellCategory.Lightning,
    circle: 1,
    memorizeCost: 2,
    unlockSpCost: 100,
    pattern: SpellPattern.Directional,
    subUpgrades: ['damage', 'cooldown', 'projectileCount', 'duration'],
    damage: 14,
    cooldown: 0.35,
    projectileSpeed: 700,
    projectileRadius: 6,
    projectileCount: 1,
    multiHitFollowupRatio: 0.15,
    onHitStatus: { kind: 'stun', chance: 0.25, durationSec: 0.6 },
  },
  {
    id: 'double_cast',
    category: SpellCategory.Support,
    circle: 1,
    memorizeCost: 2,
    unlockSpCost: 100,
    pattern: SpellPattern.SupportPassive,
    subUpgrades: ['procChance'],
    damage: 0,
    cooldown: 0,
    supportConfig: { kind: 'double_cast', baseProcChance: 0.15, procChancePerLv: 0.02 },
  },
  {
    id: 'flame_ring',
    category: SpellCategory.Fire,
    circle: 2,
    memorizeCost: 4,
    unlockSpCost: 450,
    pattern: SpellPattern.Orbit,
    roleTags: ['melee_defense'],
    subUpgrades: ['damage', 'cooldown', 'projectileCount', 'duration'],
    damage: 28,
    cooldown: 4.0,
    projectileCount: 2,
    orbitRadius: 80,
    rotationSpeedDeg: 180,
    rehitCooldownSec: 0.5,
    lifetimeSec: 3.0,
  },
  {
    id: 'ice_lance',
    category: SpellCategory.Ice,
    circle: 2,
    memorizeCost: 4,
    unlockSpCost: 450,
    pattern: SpellPattern.Pierce,
    subUpgrades: ['damage', 'cooldown', 'projectileCount'],
    damage: 65,
    cooldown: 0.9,
    projectileSpeed: 680,
    projectileCount: 1,
    pierceCount: 3,
    maxRangePx: 520,
    multiHitFollowupRatio: 0.15,
  },
  {
    id: 'ball_lightning',
    category: SpellCategory.Lightning,
    circle: 2,
    memorizeCost: 4,
    unlockSpCost: 450,
    pattern: SpellPattern.MovingOrb,
    subUpgrades: ['damage', 'cooldown', 'range', 'duration'],
    damage: 26,
    cooldown: 2.4,
    projectileSpeed: 140,
    effectRadius: 75,
    tickIntervalSec: 0.4,
    lifetimeSec: 4.0,
  },
  {
    id: 'mana_shield',
    category: SpellCategory.Support,
    circle: 2,
    memorizeCost: 4,
    unlockSpCost: 450,
    pattern: SpellPattern.SupportPassive,
    subUpgrades: ['effectPower', 'duration'],
    damage: 0,
    cooldown: 10.0,
    supportConfig: {
      kind: 'mana_shield',
      fixedCooldownSec: 10.0,
      maxUptimeRatio: 0.8,
      baseDurationSec: 4.0,
      durationPerLvSec: 0.5,
      baseDefenseBonus: 10,
      defenseBonusPerLv: 2,
    },
  },
  {
    id: 'fireball',
    category: SpellCategory.Fire,
    circle: 3,
    memorizeCost: 6,
    unlockSpCost: 1600,
    pattern: SpellPattern.Directional,
    subUpgrades: ['damage', 'cooldown', 'projectileCount', 'range'],
    damage: 115,
    cooldown: 1.3,
    projectileSpeed: 500,
    projectileCount: 1,
    ignoreProjectilePenalty: true,
    hitEffect: 'explosion',
    explosionRadius: 105,
  },
  {
    id: 'frost_nova',
    category: SpellCategory.Ice,
    circle: 3,
    memorizeCost: 6,
    unlockSpCost: 1600,
    pattern: SpellPattern.Nova,
    roleTags: ['melee_defense'],
    subUpgrades: ['damage', 'cooldown', 'range', 'duration'],
    damage: 90,
    cooldown: 1.8,
    effectRadius: 150,
    onHitStatus: { kind: 'slow', chance: 1.0, durationSec: 2.5 },
  },
  {
    id: 'lightning_bolt',
    category: SpellCategory.Lightning,
    circle: 3,
    memorizeCost: 6,
    unlockSpCost: 1600,
    pattern: SpellPattern.Beam,
    subUpgrades: ['damage', 'cooldown', 'range'],
    damage: 140,
    cooldown: 1.4,
    beamWidth: 40,
  },
  {
    id: 'arcane_mark',
    category: SpellCategory.Support,
    circle: 3,
    memorizeCost: 6,
    unlockSpCost: 1600,
    pattern: SpellPattern.SupportPassive,
    subUpgrades: ['effectPower'],
    damage: 0,
    cooldown: 0,
    supportConfig: { kind: 'arcane_mark', baseDamageAmp: 0.1, damageAmpPerLv: 0.01 },
  },
  {
    id: 'flame_pillar',
    category: SpellCategory.Fire,
    circle: 4,
    memorizeCost: 9,
    unlockSpCost: 0,
    requiredSpellBookId: 'book_flame_pillar',
    pattern: SpellPattern.TargetedDrop,
    subUpgrades: ['damage', 'cooldown', 'projectileCount', 'range'],
    damage: 180,
    cooldown: 1.8,
    projectileCount: 1,
    effectRadius: 115,
    telegraphSec: 0.3,
    zoneTickDamage: 35,
    zoneTickIntervalSec: 0.5,
    zoneDurationSec: 2.0,
    multiDropJitterPx: 45,
    multiHitFollowupRatio: 0.2,
  },
  {
    id: 'frost_field',
    category: SpellCategory.Ice,
    circle: 4,
    memorizeCost: 9,
    unlockSpCost: 4500,
    pattern: SpellPattern.StormZone,
    subUpgrades: ['damage', 'cooldown', 'range', 'duration'],
    damage: 130,
    cooldown: 3.4,
    effectRadius: 130,
    zoneTickDamage: 25,
    zoneTickIntervalSec: 0.5,
    zoneDurationSec: 3.0,
    onHitStatus: { kind: 'freeze', chance: 1.0, durationSec: 1.0 },
  },
  {
    id: 'chain_lightning',
    category: SpellCategory.Lightning,
    circle: 4,
    memorizeCost: 9,
    unlockSpCost: 4500,
    pattern: SpellPattern.Chain,
    subUpgrades: ['damage', 'cooldown', 'chainCount', 'range'],
    damage: 95,
    cooldown: 1.1,
    chainCount: 5,
    chainRadius: 220,
  },
  {
    id: 'sages_eye',
    category: SpellCategory.Support,
    circle: 4,
    memorizeCost: 9,
    unlockSpCost: 4500,
    pattern: SpellPattern.SupportPassive,
    subUpgrades: ['procChance', 'effectPower'],
    damage: 0,
    cooldown: 0,
    supportConfig: {
      kind: 'sages_eye',
      baseProcChance: 0.1,
      procChancePerLv: 0.01,
      baseInternalCooldownSec: 2.0,
      internalCooldownDeltaPerLvSec: -0.1,
      baseCooldownBudgetPct: 50,
      cooldownBudgetPerLvPct: 34,
    },
  },
];

const EXPECTED_ALLOWED_SUBS: Record<string, readonly SpellSubUpgradeKey[]> = {
  fire_bolt: ['damage', 'cooldown', 'projectileCount'],
  ice_missile: ['damage', 'cooldown', 'projectileCount', 'duration'],
  spark: ['damage', 'cooldown', 'projectileCount', 'duration'],
  double_cast: ['procChance'],
  flame_ring: ['damage', 'cooldown', 'projectileCount', 'duration'],
  ice_lance: ['damage', 'cooldown', 'projectileCount'],
  ball_lightning: ['damage', 'cooldown', 'range', 'duration'],
  mana_shield: ['effectPower', 'duration'],
  fireball: ['damage', 'cooldown', 'projectileCount', 'range'],
  frost_nova: ['damage', 'cooldown', 'range', 'duration'],
  lightning_bolt: ['damage', 'cooldown', 'range'],
  arcane_mark: ['effectPower'],
  flame_pillar: ['damage', 'cooldown', 'projectileCount', 'range'],
  frost_field: ['damage', 'cooldown', 'range', 'duration'],
  chain_lightning: ['damage', 'cooldown', 'chainCount', 'range'],
  sages_eye: ['procChance', 'effectPower'],
};

const SPELL_CATALOG: Record<string, IGrowthSpellData> = Object.fromEntries(
  MVP_SPELLS.map((s) => [s.id, s]),
);

const ITEM_CATALOG: Record<string, IItemData> = {
  oak_staff: {
    id: 'oak_staff',
    nameKey: 'item.oak_staff.name',
    descKey: 'item.oak_staff.desc',
    itemKind: 'equipment',
    gearSlot: 'staff',
    sellSp: 500,
    effects: [{ stat: 'damageBonus', value: 0.05 }],
  },
  mana_cloth_robe: {
    id: 'mana_cloth_robe',
    nameKey: 'item.mana_cloth_robe.name',
    descKey: 'item.mana_cloth_robe.desc',
    itemKind: 'equipment',
    gearSlot: 'armor',
    sellSp: 500,
    effects: [
      { stat: 'maxHpBonus', value: 30 },
      { stat: 'defenseBonus', value: 2 },
    ],
  },
  inactive_helmet: {
    id: 'inactive_helmet',
    nameKey: 'item.inactive_helmet.name',
    descKey: 'item.inactive_helmet.desc',
    itemKind: 'equipment',
    gearSlot: 'helmet',
    sellSp: 500,
    effects: [{ stat: 'maxHpBonus', value: 999 }],
  },
  yeouiju: {
    id: 'yeouiju',
    nameKey: 'item.yeouiju.name',
    descKey: 'item.yeouiju.desc',
    itemKind: 'relic',
    relicOrigin: 'monster',
    zoneId: 1,
    sellSp: 1000,
    effects: [
      { stat: 'damageBonus', value: 0.08 },
      { stat: 'castSpeedBonus', value: 0.03 },
      { stat: 'spGainBonus', value: 0.05 },
    ],
  },
  gold_crown: {
    id: 'gold_crown',
    nameKey: 'item.gold_crown.name',
    descKey: 'item.gold_crown.desc',
    itemKind: 'relic',
    relicOrigin: 'region',
    zoneId: 1,
    sellSp: 1000,
    effects: [
      { stat: 'spGainBonus', value: 0.1 },
      { stat: 'maxHpBonus', value: 20 },
      { stat: 'damageBonus', value: 0.5, condition: { spellCategory: SpellCategory.Fire } },
    ],
  },
  book_flame_pillar: {
    id: 'book_flame_pillar',
    nameKey: 'item.book_flame_pillar.name',
    descKey: 'item.book_flame_pillar.desc',
    itemKind: 'spell_book',
    sellSp: 1200,
    unlocksSpellId: 'flame_pillar',
  },
};

function makeSave(overrides: Partial<SaveDataV1> = {}): SaveDataV1 {
  const base = createInitialSaveData();
  return { ...base, ...overrides };
}

describe('GrowthStatLogic — SP 경제 비용 7종 및 도감 압축 자격', () => {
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

describe('GrowthStatLogic — 메모라이즈 상한 · 서클 해금 · 엄격 카탈로그 어댑터', () => {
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

describe('GrowthStatLogic — 발사체 페널티(B1/B8) · 후속탄 감쇠 · 시전당 CC 기록', () => {
  it('projectilePenaltyFor는 0.94^bonus와 하한 0.25, fireball 면제를 따른다', () => {
    expect(projectilePenaltyFor(0)).toBe(1);
    expect(projectilePenaltyFor(5)).toBeCloseTo(0.94 ** 5, 10);
    expect(projectilePenaltyFor(30)).toBe(0.25);
    expect(projectilePenaltyFor(5, true)).toBe(1);
    expect(projectilePenaltyFor(-3)).toBe(1);
    expect(projectilePenaltyFor(Number.NaN)).toBe(1);
  });

  it('multiHitDamageRatio는 안전 정수 hitIndex와 후속 비율(15%/20%/0%)을 반환한다', () => {
    expect(multiHitDamageRatio(0, SPELL_CATALOG.fire_bolt)).toBe(1);
    expect(multiHitDamageRatio(1, SPELL_CATALOG.fire_bolt)).toBe(0.15);
    expect(multiHitDamageRatio(2, SPELL_CATALOG.flame_pillar)).toBe(0.2);
    expect(multiHitDamageRatio(-1, SPELL_CATALOG.fire_bolt)).toBe(0);
    expect(multiHitDamageRatio(1.5, SPELL_CATALOG.fire_bolt)).toBe(0);
    expect(multiHitDamageRatio(Number.NaN, SPELL_CATALOG.fire_bolt)).toBe(0);
    expect(multiHitDamageRatio(1, SPELL_CATALOG.fireball)).toBe(1);
  });

  it('markCastStatusTarget은 spawnId당 최초 1회만 true를 반환한다', () => {
    const rolled = new Set<number>();
    expect(markCastStatusTarget(rolled, 101)).toBe(true);
    expect(markCastStatusTarget(rolled, 101)).toBe(false);
    expect(markCastStatusTarget(rolled, 202)).toBe(true);
    expect(markCastStatusTarget(rolled, Number.NaN)).toBe(false);
    expect(markCastStatusTarget(rolled, 1.5)).toBe(false);
  });
});

describe('GrowthStatLogic — 16종 128조합 · 도감 포함 스냅샷 · SP 반올림 회귀', () => {
  it('정본 16종 × 8잔가지 = 128조합(51 허용 / 77 금지) 화이트리스트를 엄격 적용한다', () => {
    let allowedCount = 0;
    let deniedCount = 0;

    for (const spell of MVP_SPELLS) {
      const expectedAllowed = new Set(EXPECTED_ALLOWED_SUBS[spell.id]);
      const base = computeSpellRuntimeStats(spell, {}, 1, 1);

      for (const key of ALL_SUB_KEYS) {
        const next = computeSpellRuntimeStats(spell, { [key]: 5 }, 1, 1);
        if (expectedAllowed.has(key)) {
          allowedCount += 1;
          expect(next, `${spell.id}.${key}`).not.toEqual(base);
        } else {
          deniedCount += 1;
          expect(next, `${spell.id}.${key}`).toEqual(base);
        }
      }
    }

    expect(allowedCount).toBe(51);
    expect(deniedCount).toBe(77);
  });

  it('7개 대표 마법 경계(B1/B8, flame_pillar 틱 B1, frost_field 수명/빙결 분리, chain_lightning, mana_shield 캡)를 검증한다', () => {
    const fb = computeSpellRuntimeStats(SPELL_CATALOG.fireball, { projectileCount: 5 }, 1, 1);
    expect(fb.projectilePenalty).toBe(1);
    expect(fb.effDamage).toBe(115);
    expect(fb.effProjectileCount).toBe(6);

    const fp = computeSpellRuntimeStats(
      SPELL_CATALOG.flame_pillar,
      { projectileCount: 5, damage: 2 },
      1,
      1,
    );
    const pen5 = 0.94 ** 5;
    expect(fp.projectilePenalty).toBeCloseTo(pen5, 10);
    expect(fp.effDamage).toBeCloseTo(180 * 1.36 * pen5, 8);
    expect(fp.effZoneTickDamage).toBeCloseTo(35 * 1.36 * pen5, 8);

    const ff = computeSpellRuntimeStats(SPELL_CATALOG.frost_field, { duration: 5 }, 1, 1);
    expect(ff.effZoneDurationSec).toBeCloseTo(6.0, 8);
    expect(ff.effStatusDurationSec).toBeCloseTo(2.0, 8);

    const cl = computeSpellRuntimeStats(
      SPELL_CATALOG.chain_lightning,
      { chainCount: 5, range: 2 },
      1,
      1,
    );
    expect(cl.projectilePenalty).toBe(1);
    expect(cl.effChainCount).toBe(10);
    expect(cl.effChainRadius).toBeCloseTo(220 * 1.3, 8);

    const ms = computeSpellRuntimeStats(
      SPELL_CATALOG.mana_shield,
      { duration: 5, effectPower: 5 },
      2.0,
      1.648,
    );
    expect(ms.effCooldown).toBe(10.0);
    expect(ms.support).toEqual({
      kind: 'mana_shield',
      fixedCooldownSec: 10.0,
      shieldDurationSec: 6.5,
      shieldDefenseBonus: 20,
    });

    for (const badRatio of [0.8, 0.95, 1.0, 1.5]) {
      const overCapShield = computeSpellRuntimeStats(
        {
          ...SPELL_CATALOG.mana_shield,
          supportConfig: {
            kind: 'mana_shield',
            fixedCooldownSec: 10.0,
            maxUptimeRatio: badRatio,
            baseDurationSec: 9.0,
            durationPerLvSec: 1.0,
            baseDefenseBonus: 10,
            defenseBonusPerLv: 2,
          },
        },
        { duration: 5 },
        1,
        1,
      );
      expect(overCapShield.support?.kind).toBe('mana_shield');
      if (overCapShield.support?.kind === 'mana_shield') {
        expect(overCapShield.support.shieldDurationSec).toBe(8.0);
      }
    }

    const zeroCdAttack = computeSpellRuntimeStats(
      { ...SPELL_CATALOG.fire_bolt, cooldown: 0 },
      {},
      1,
      1,
    );
    expect(zeroCdAttack.effCooldown).toBe(0.05);
  });

  it('sumActiveItemBonuses는 비활성 슬롯·condition부 효과·미등록 ID를 무시한다', () => {
    const save = makeSave();
    save.equippedGear.staff = { uid: 'g1', itemId: 'oak_staff', itemKind: 'equipment' };
    save.equippedGear.helmet = { uid: 'g2', itemId: 'inactive_helmet', itemKind: 'equipment' };
    save.equippedRelics[0] = { uid: 'r1', itemId: 'gold_crown', itemKind: 'relic' };
    save.equippedRelics[1] = { uid: 'r2', itemId: 'yeouiju', itemKind: 'relic' };
    save.equippedGear.armor = { uid: 'g3', itemId: '__proto__', itemKind: 'equipment' };

    expect(sumActiveItemBonuses(save, ITEM_CATALOG)).toEqual({
      damageBonus: 0.05,
      castSpeedBonus: 0,
      spGainBonus: 0.1,
      maxHpBonus: 20,
      defenseBonus: 0,
    });
  });

  it('buildRoundStatSnapshot은 올맥스+장비 결합(530/22/2.26/1.648/2.10)과 도감 불변성을 보장한다', () => {
    const save = makeSave({
      equippedSpellIds: ['fire_bolt'],
      bodyUpgrades: {
        maxHpLv: 20,
        defenseLv: 20,
        spGainLv: 20,
        attackLv: 20,
        castSpeedLv: 20,
        capacityBreakLv: 7,
        slotBreakLv: 2,
      },
      codex: {
        checkpointTrackIndex: 5,
        zoneCompressionLevels: { '1': 2 },
        enemyWeightLv: { dueokshini: 4 },
        enemySpDropLv: { dueokshini: 10 },
      },
    });
    save.equippedGear.staff = { uid: 'g1', itemId: 'oak_staff', itemKind: 'equipment' };
    save.equippedGear.armor = { uid: 'g2', itemId: 'mana_cloth_robe', itemKind: 'equipment' };
    save.equippedRelics[0] = { uid: 'r1', itemId: 'yeouiju', itemKind: 'relic' };

    const snap = buildRoundStatSnapshot(save, SPELL_CATALOG, ITEM_CATALOG, 100);
    expect(snap.effMaxHp).toBe(530);
    expect(snap.baseDefense).toBe(22);
    expect(snap.globalAttackMultiplier).toBeCloseTo(2.26, 10);
    expect(snap.globalCastSpeedMultiplier).toBeCloseTo(1.648, 10);
    expect(snap.spGainMultiplier).toBeCloseTo(2.1, 10);
    expect(snap.codex.enemyWeightMultipliers.dueokshini).toBe(2.0);
    expect(snap.codex.enemySpDropMultipliers.dueokshini).toBeCloseTo(1.75, 10);
    expect(computeEnemyWeightMultiplier(4)).toBe(2.0);

    // 원본 세이브 변경 후에도 스냅샷 도감 배율·SP 보상은 불변이어야 한다.
    save.codex.enemySpDropLv.dueokshini = 0;
    save.codex.zoneCompressionLevels['1'] = 0;
    expect(snap.codex.enemySpDropLevels.dueokshini).toBe(10);
    expect(snap.codex.zoneCompressionLevels['1']).toBe(2);
    expect(computeEffectiveSpDrop(72, snap, 'dueokshini')).toBe(265);
  });

  it('computeEffectiveSpDrop은 부동소수점 반올림 오차(두억시니 104, 이무기 14,774)를 막는다', () => {
    const dueokSave = makeSave({
      bodyUpgrades: {
        maxHpLv: 0,
        defenseLv: 0,
        spGainLv: 5,
        attackLv: 0,
        castSpeedLv: 0,
        capacityBreakLv: 0,
        slotBreakLv: 0,
      },
      codex: {
        checkpointTrackIndex: 0,
        zoneCompressionLevels: {},
        enemyWeightLv: {},
        enemySpDropLv: { dueokshini: 2 },
      },
    });
    const dueokSnap = buildRoundStatSnapshot(dueokSave, SPELL_CATALOG, ITEM_CATALOG, 100);
    expect(computeEffectiveSpDrop(72, dueokSnap, 'dueokshini')).toBe(104);

    const bossSave = makeSave({
      bodyUpgrades: {
        maxHpLv: 0,
        defenseLv: 0,
        spGainLv: 1,
        attackLv: 0,
        castSpeedLv: 0,
        capacityBreakLv: 0,
        slotBreakLv: 0,
      },
      codex: {
        checkpointTrackIndex: 0,
        zoneCompressionLevels: {},
        enemyWeightLv: {},
        enemySpDropLv: { dueokshini: 9 },
      },
    });
    bossSave.equippedRelics[0] = { uid: 'r1', itemId: 'yeouiju', itemKind: 'relic' };
    const bossSnap = buildRoundStatSnapshot(bossSave, SPELL_CATALOG, ITEM_CATALOG, 100);
    expect(computeEffectiveSpDrop(8000, bossSnap, 'dueokshini')).toBe(14774);
  });
});

describe('GrowthStatLogic — 보조 4종 안전 가드', () => {
  it('canTriggerEchoSupport는 메아리 시전과 Support 분류를 차단한다', () => {
    expect(canTriggerEchoSupport(SPELL_CATALOG.fire_bolt, false)).toBe(true);
    expect(canTriggerEchoSupport(SPELL_CATALOG.fire_bolt, true)).toBe(false);
    expect(canTriggerEchoSupport(SPELL_CATALOG.mana_shield, false)).toBe(false);
    expect(canTriggerEchoSupport(SPELL_CATALOG.sages_eye, false)).toBe(false);
  });

  it('resolveSagesEyeReduction은 정수 퍼센트 예산·내림차순·동률 RNG·중복 ID 제거·빈 후보 내부쿨 미소모를 지킨다', () => {
    const empty = resolveSagesEyeReduction(
      [{ spellId: 'fire_bolt', category: SpellCategory.Fire, remainingSec: 1.0 }],
      'fire_bolt',
      152,
    );
    expect(empty).toEqual({ reductions: [], consumeInternalCooldown: false });

    const cascade = resolveSagesEyeReduction(
      [
        { spellId: 'a', category: SpellCategory.Fire, remainingSec: 2.0 },
        { spellId: 'a', category: SpellCategory.Fire, remainingSec: 9.0 },
        { spellId: 'sup', category: SpellCategory.Support, remainingSec: 5.0 },
        { spellId: 'b', category: SpellCategory.Ice, remainingSec: 4.0 },
        { spellId: 'c', category: SpellCategory.Lightning, remainingSec: 1.0 },
      ],
      'trigger',
      220,
    );
    expect(cascade.consumeInternalCooldown).toBe(true);
    expect(cascade.reductions).toEqual([
      { spellId: 'b', appliedPct: 100, previousRemainingSec: 4.0, newRemainingSec: 0 },
      { spellId: 'a', appliedPct: 100, previousRemainingSec: 2.0, newRemainingSec: 0 },
      { spellId: 'c', appliedPct: 20, previousRemainingSec: 1.0, newRemainingSec: 0.8 },
    ]);

    const tied = [
      { spellId: 'x', category: SpellCategory.Fire, remainingSec: 3.0 },
      { spellId: 'y', category: SpellCategory.Ice, remainingSec: 3.0 },
    ];
    const tieA = resolveSagesEyeReduction(tied, 't', 50, () => 0.0);
    const tieB = resolveSagesEyeReduction(tied, 't', 50, () => 0.99);
    expect(tieA.reductions[0].spellId).not.toBe(tieB.reductions[0].spellId);
  });

  it('보조 4종(double_cast·arcane_mark·sages_eye)의 Lv.0~5 교차 레벨 수치를 검증한다', () => {
    const dc0 = computeSpellRuntimeStats(SPELL_CATALOG.double_cast, { procChance: 0 }, 1, 1);
    const dc5 = computeSpellRuntimeStats(SPELL_CATALOG.double_cast, { procChance: 5 }, 1, 1);
    expect(dc0.support).toEqual({ kind: 'double_cast', procChance: 0.15 });
    expect(dc5.support?.kind).toBe('double_cast');
    if (dc5.support?.kind === 'double_cast') {
      expect(dc5.support.procChance).toBeCloseTo(0.25, 10);
    }

    const am0 = computeSpellRuntimeStats(SPELL_CATALOG.arcane_mark, { effectPower: 0 }, 1, 1);
    const am5 = computeSpellRuntimeStats(SPELL_CATALOG.arcane_mark, { effectPower: 5 }, 1, 1);
    expect(am0.support).toEqual({ kind: 'arcane_mark', damageAmpBonus: 0.1 });
    expect(am5.support?.kind).toBe('arcane_mark');
    if (am5.support?.kind === 'arcane_mark') {
      expect(am5.support.damageAmpBonus).toBeCloseTo(0.15, 10);
    }

    const expectedBudgets = [50, 84, 118, 152, 186, 220];
    const expectedInternalCds = [2.0, 1.9, 1.8, 1.7, 1.6, 1.5];
    for (let lv = 0; lv <= 5; lv++) {
      const se = computeSpellRuntimeStats(
        SPELL_CATALOG.sages_eye,
        { procChance: lv, effectPower: lv },
        1,
        1,
      );
      expect(se.support?.kind).toBe('sages_eye');
      if (se.support?.kind === 'sages_eye') {
        expect(se.support.procChance).toBeCloseTo(0.1 + lv * 0.01, 10);
        expect(se.support.internalCooldownSec).toBeCloseTo(expectedInternalCds[lv], 10);
        expect(se.support.cooldownBudgetPct).toBe(expectedBudgets[lv]);
      }
    }

    // 축 뒤바뀜 회귀 방지를 위해 (0, 5), (5, 0) 교차 레벨을 함께 확인한다.
    const msCrossA = computeSpellRuntimeStats(
      SPELL_CATALOG.mana_shield,
      { duration: 0, effectPower: 5 },
      1,
      1,
    );
    const msCrossB = computeSpellRuntimeStats(
      SPELL_CATALOG.mana_shield,
      { duration: 5, effectPower: 0 },
      1,
      1,
    );
    expect(msCrossA.support).toEqual({
      kind: 'mana_shield',
      fixedCooldownSec: 10.0,
      shieldDurationSec: 4.0,
      shieldDefenseBonus: 20,
    });
    expect(msCrossB.support).toEqual({
      kind: 'mana_shield',
      fixedCooldownSec: 10.0,
      shieldDurationSec: 6.5,
      shieldDefenseBonus: 10,
    });

    const seCrossA = computeSpellRuntimeStats(
      SPELL_CATALOG.sages_eye,
      { procChance: 0, effectPower: 5 },
      1,
      1,
    );
    const seCrossB = computeSpellRuntimeStats(
      SPELL_CATALOG.sages_eye,
      { procChance: 5, effectPower: 0 },
      1,
      1,
    );
    expect(seCrossA.support).toEqual({
      kind: 'sages_eye',
      procChance: 0.1,
      internalCooldownSec: 1.5,
      cooldownBudgetPct: 220,
    });
    expect(seCrossB.support?.kind).toBe('sages_eye');
    if (seCrossB.support?.kind === 'sages_eye') {
      expect(seCrossB.support.procChance).toBeCloseTo(0.15, 10);
      expect(seCrossB.support.internalCooldownSec).toBe(2.0);
      expect(seCrossB.support.cooldownBudgetPct).toBe(50);
    }

    // 현자의 눈 내부 쿨다운에 NaN/Infinity가 유입돼도 최소 하한(0.05s) 이상의 유한값을 유지한다.
    for (const [badBase, badDelta] of [
      [Number.NaN, -0.1],
      [2.0, Number.NaN],
      [2.0, Number.POSITIVE_INFINITY],
    ]) {
      const badSe = computeSpellRuntimeStats(
        {
          ...SPELL_CATALOG.sages_eye,
          supportConfig: {
            kind: 'sages_eye',
            baseProcChance: 0.1,
            procChancePerLv: 0.01,
            baseInternalCooldownSec: badBase,
            internalCooldownDeltaPerLvSec: badDelta,
            baseCooldownBudgetPct: 50,
            cooldownBudgetPerLvPct: 34,
          },
        },
        { effectPower: 1 },
        1,
        1,
      );
      expect(badSe.support?.kind).toBe('sages_eye');
      if (badSe.support?.kind === 'sages_eye') {
        expect(Number.isFinite(badSe.support.internalCooldownSec)).toBe(true);
        expect(badSe.support.internalCooldownSec).toBeGreaterThanOrEqual(0.05);
      }
    }
  });

  it('selectArcaneMarkTarget과 applyArcaneMarkDamage는 우선순위·inView/유한값 필터·1회 곱연산을 보장한다', () => {
    const candidates = [
      { id: 'dead', maxHp: 99999, distanceSq: 1, alive: false, inView: true },
      { id: 'offscreen', maxHp: 50000, distanceSq: 1, alive: true, inView: false },
      { id: 'bad_hp', maxHp: Number.NaN, distanceSq: 1, alive: true, inView: true },
      { id: 'boss', maxHp: 18000, distanceSq: 400, alive: true, inView: true },
      { id: 'focus', maxHp: 1800, distanceSq: 300, alive: true, inView: true },
      { id: 'mob_far', maxHp: 1500, distanceSq: 500, alive: true, inView: true },
      { id: 'mob_near', maxHp: 1500, distanceSq: 100, alive: true, inView: true },
    ];
    expect(selectArcaneMarkTarget(candidates, 'focus', 'boss')).toBe('focus');
    expect(selectArcaneMarkTarget(candidates, 'dead', 'boss')).toBe('boss');
    expect(selectArcaneMarkTarget(candidates, null, null)).toBe('boss');
    expect(
      selectArcaneMarkTarget(
        candidates.filter((c) => c.id !== 'boss' && c.id !== 'focus'),
        null,
        null,
      ),
    ).toBe('mob_near');
    expect(applyArcaneMarkDamage(100, 0.15)).toBeCloseTo(115, 10);
    expect(applyArcaneMarkDamage(-5, 0.15)).toBe(0);
  });

  it('computeManaShieldDefense와 applyDefense 조합은 단일 가산·NaN 방어·최소 피해 1을 보장한다', () => {
    expect(computeManaShieldDefense(22, false, 20)).toBe(22);
    expect(computeManaShieldDefense(22, true, 20)).toBe(42);
    expect(computeManaShieldDefense(Number.NaN, true, -5)).toBe(0);
    expect(applyDefense(30, computeManaShieldDefense(22, true, 20))).toBe(1);
    expect(applyDefense(100, computeManaShieldDefense(22, true, 20))).toBe(58);
  });
});
