import { describe, expect, it } from 'vitest';
import { SpellPattern } from '../../../game/assets/scripts/data/GameTypes';
import { computeSpellRuntimeStats } from '../../../game/assets/scripts/logic/spell/GrowthStatLogic';
import { buildFirePlan } from '../../../game/assets/scripts/logic/spell/SpellPatternLogic';
import { SPELL_CATALOG } from './growthTestFixtures';

const AIM = { aimX: 0, aimY: 1 } as const;

describe('프로스트 노바 — Nova 패턴 및 실데이터 스탯', () => {
  const frostNova = SPELL_CATALOG.frost_nova;

  it('nova 패턴 → 발사체 0발 (count와 무관)', () => {
    expect(frostNova.pattern).toBe(SpellPattern.Nova);
    expect(buildFirePlan(frostNova, { ...AIM, count: 1 })).toHaveLength(0);
    expect(buildFirePlan(frostNova, { ...AIM, count: 5 })).toHaveLength(0);
  });

  it('spells.json 기준 반경 150 · 확정 슬로우(100%, 2.5s)를 가진다', () => {
    expect(frostNova.circle).toBe(3);
    expect(frostNova.effectRadius).toBe(150);
    expect(frostNova.onHitStatus).toEqual({ kind: 'slow', chance: 1.0, durationSec: 2.5 });
  });

  it('range·duration 잔가지가 반경과 슬로우 지속시간에 반영되고 projectileCount는 무시된다', () => {
    const base = computeSpellRuntimeStats(frostNova, {}, 1, 1);
    const boosted = computeSpellRuntimeStats(
      frostNova,
      { range: 2, duration: 2, projectileCount: 5 },
      1,
      1,
    );
    expect(boosted.effEffectRadius).toBeCloseTo(150 * 1.3, 8);
    expect(boosted.effStatusDurationSec).toBeCloseTo(2.5 * 1.4, 8);
    expect(boosted.effProjectileCount).toBe(base.effProjectileCount);
    expect(boosted.projectilePenalty).toBe(1);
  });
});
