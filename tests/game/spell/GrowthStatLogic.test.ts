import { describe, expect, it } from 'vitest';
import { SpellPattern } from '../../../game/assets/scripts/data/GameTypes';
import { DEFAULT_STARTING_SPELL_ID } from '../../../game/assets/scripts/logic/shared/SaveLogic';
import { buildSaveSpellCatalog } from '../../../game/assets/scripts/logic/spell/EconomyLogic';
import {
  buildRoundStatSnapshot,
  computeEffectiveSpDrop,
  computeEnemyWeightMultiplier,
  computeSpellRuntimeStats,
  createProjectileCastState,
  markCastStatusTarget,
  multiHitDamageRatio,
  projectilePenaltyFor,
  resolveSingleHitDamage,
  sumActiveItemBonuses,
} from '../../../game/assets/scripts/logic/spell/GrowthStatLogic';
import {
  ALL_SUB_KEYS,
  EXPECTED_ALLOWED_SUBS,
  ITEM_CATALOG,
  MVP_SPELLS,
  makeSave,
  SPELL_CATALOG,
} from './growthTestFixtures';

describe('GrowthStatLogic — 발사체 페널티 · 후속탄 감쇠 · 시전당 상태이상 판정 기록', () => {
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

  it('실제 spells.json(fire_bolt·ice_missile·spark) 시전 공유 상태로 후속탄 15% 감쇠와 1회 상태이상 랜덤 판정을 보장한다', () => {
    for (const id of ['fire_bolt', 'ice_missile', 'spark'] as const) {
      const spell = SPELL_CATALOG[id];
      const baseDamage = spell.damage;
      const castState = createProjectileCastState(spell.multiHitFollowupRatio);

      // 동일 적(spawnId=10): 1발 100%, 2·3발 15%
      expect(resolveSingleHitDamage(baseDamage, 10, castState), `${id} hit0`).toBeCloseTo(
        baseDamage,
        10,
      );
      expect(resolveSingleHitDamage(baseDamage, 10, castState), `${id} hit1`).toBeCloseTo(
        baseDamage * 0.15,
        10,
      );
      expect(resolveSingleHitDamage(baseDamage, 10, castState), `${id} hit2`).toBeCloseTo(
        baseDamage * 0.15,
        10,
      );

      // 다른 적(spawnId=11): 다시 100%
      expect(resolveSingleHitDamage(baseDamage, 11, castState), `${id} other`).toBeCloseTo(
        baseDamage,
        10,
      );

      // 비정수·NaN spawnId 방어
      expect(resolveSingleHitDamage(baseDamage, 1.5, castState)).toBe(0);
      expect(resolveSingleHitDamage(baseDamage, Number.NaN, castState)).toBe(0);

      // castState=null(1발 시전) 경로: 항상 100%
      expect(resolveSingleHitDamage(baseDamage, 10, null)).toBeCloseTo(baseDamage, 10);

      // 새 시전 및 풀 재사용 새 spawnId=12: 다시 100%
      const nextCast = createProjectileCastState(spell.multiHitFollowupRatio);
      expect(resolveSingleHitDamage(baseDamage, 10, nextCast)).toBeCloseTo(baseDamage, 10);
      expect(resolveSingleHitDamage(baseDamage, 12, castState)).toBeCloseTo(baseDamage, 10);
    }

    // 동일 시전 내 1발째 상태이상 랜덤 판정이 실패해도 2·3발째 중복 판정을 막고, 다른 적은 독립 판정한다
    const sparkCast = createProjectileCastState(SPELL_CATALOG.spark.multiHitFollowupRatio);
    let attemptsOn10 = 0;
    let attemptsOn11 = 0;
    const rollOnce = (spawnId: number, rollSucceeded: boolean): boolean => {
      if (!markCastStatusTarget(sparkCast.rolledStatusTargets, spawnId)) return false;
      if (spawnId === 10) attemptsOn10 += 1;
      if (spawnId === 11) attemptsOn11 += 1;
      return rollSucceeded;
    };

    expect(rollOnce(10, false)).toBe(false);
    expect(rollOnce(10, true)).toBe(false);
    expect(rollOnce(10, true)).toBe(false);
    expect(attemptsOn10).toBe(1);

    // 1발째 성공 후 후속탄 중복 갱신도 차단한다
    expect(rollOnce(11, true)).toBe(true);
    expect(rollOnce(11, true)).toBe(false);
    expect(attemptsOn11).toBe(1);
  });
});

describe('GrowthStatLogic — 16종 128조합 · 도감 포함 스냅샷 · SP 반올림 회귀', () => {
  it('실제 spells.json 16종이 카탈로그 검증·시작 마법 불변식·패턴별 필수 반경을 만족한다', () => {
    expect(MVP_SPELLS).toHaveLength(16);
    expect(buildSaveSpellCatalog(MVP_SPELLS).ok).toBe(true);

    const starter = SPELL_CATALOG[DEFAULT_STARTING_SPELL_ID];
    expect(starter).toBeDefined();
    expect(starter.circle).toBe(1);
    expect(starter.memorizeCost).toBe(2);
    expect(starter.unlockSpCost).toBe(0);
    expect(starter.requiredSpellBookId).toBeUndefined();

    for (const spell of MVP_SPELLS) {
      if (
        spell.pattern === SpellPattern.Directional ||
        spell.pattern === SpellPattern.Orbit ||
        spell.pattern === SpellPattern.Pierce
      ) {
        expect(spell.projectileRadius ?? 0, `${spell.id}.projectileRadius`).toBeGreaterThan(0);
      }
      if (spell.pattern === SpellPattern.Nova) {
        expect(spell.effectRadius ?? 0, `${spell.id}.effectRadius`).toBeGreaterThan(0);
      }
    }
    expect(SPELL_CATALOG.flame_ring.orbGap).toBe(-0.1);
  });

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
