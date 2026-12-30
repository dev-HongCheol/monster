import { describe, expect, it } from 'vitest';
import { SpellPattern } from '../../../game/assets/scripts/data/GameTypes';
import { computeSpellRuntimeStats } from '../../../game/assets/scripts/logic/spell/GrowthStatLogic';
import { OrbitLogic } from '../../../game/assets/scripts/logic/spell/OrbitLogic';
import { buildFirePlan } from '../../../game/assets/scripts/logic/spell/SpellPatternLogic';
import { SPELL_CATALOG } from './growthTestFixtures';

const AIM = { aimX: 0, aimY: 1 } as const;

describe('플레임 링 — Orbit 패턴 및 실데이터 스탯', () => {
  const flameRing = SPELL_CATALOG.flame_ring;

  it('orbit 패턴 → 발사체 0발 (count와 무관)', () => {
    expect(flameRing.pattern).toBe(SpellPattern.Orbit);
    expect(buildFirePlan(flameRing, { ...AIM, count: 2 })).toHaveLength(0);
    expect(buildFirePlan(flameRing, { ...AIM, count: 10 })).toHaveLength(0);
  });

  it('spells.json 기준 반경 14 · orbGap -0.1 · 기본 2오브 · 수명 3.0s를 가진다', () => {
    expect(flameRing.circle).toBe(2);
    expect(flameRing.projectileRadius).toBe(14);
    expect(flameRing.orbGap).toBe(-0.1);
    expect(flameRing.projectileCount).toBe(2);
    expect(flameRing.lifetimeSec).toBe(3.0);
  });

  it('projectileCount·duration 잔가지가 OrbitLogic 궤도 스냅샷과 링 반경 계산에 연동된다', () => {
    const stats = computeSpellRuntimeStats(flameRing, { projectileCount: 3, duration: 2 }, 1, 1);
    expect(stats.effProjectileCount).toBe(5);
    expect(stats.effLifetimeSec).toBeCloseTo(3.0 * 1.4, 8);
    expect(stats.projectilePenalty).toBeCloseTo(0.94 ** 3, 10);

    const orbit = new OrbitLogic();
    const orbSize = (flameRing.projectileRadius ?? 14) * stats.rangeMultiplier;
    orbit.spawn(flameRing.id, {
      count: stats.effProjectileCount,
      orbSize,
      damage: stats.effDamage,
      lifetime: stats.effLifetimeSec,
      rotationSpeedDeg: flameRing.rotationSpeedDeg ?? 0,
    });
    const ring = orbit.ringRadius(
      stats.effProjectileCount,
      orbSize,
      16,
      flameRing.orbitRadius ?? 0,
      flameRing.orbGap,
    );
    expect(Number.isFinite(ring)).toBe(true);
    expect(ring).toBeGreaterThanOrEqual(flameRing.orbitRadius ?? 0);
    const positions = orbit.orbPositions(flameRing.id, stats.effProjectileCount, ring, 0, 0);
    expect(positions).toHaveLength(5);
  });
});
