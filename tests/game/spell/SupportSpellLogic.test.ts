import { describe, expect, it } from 'vitest';
import { SpellCategory } from '../../../game/assets/scripts/data/GameTypes';
import { applyDefense } from '../../../game/assets/scripts/logic/player/PlayerDamageLogic';
import { computeSpellRuntimeStats } from '../../../game/assets/scripts/logic/spell/GrowthStatLogic';
import {
  applyArcaneMarkDamage,
  canTriggerEchoSupport,
  computeManaShieldDefense,
  resolveSagesEyeReduction,
  selectArcaneMarkTarget,
} from '../../../game/assets/scripts/logic/spell/SupportSpellLogic';
import { SPELL_CATALOG } from './growthTestFixtures';

describe('SupportSpellLogic — 보조 4종 안전 가드', () => {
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
