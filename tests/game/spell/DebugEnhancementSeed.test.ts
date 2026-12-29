import { describe, expect, it } from 'vitest';
import {
  MAX_BODY_STAT_LV,
  MAX_SPELL_SUB_LV,
} from '../../../game/assets/scripts/logic/shared/SaveLogic';
import { parseDebugEnhancementSeed } from '../../../game/assets/scripts/logic/spell/DebugEnhancementSeed';

describe('parseDebugEnhancementSeed', () => {
  it('null/undefined/빈 객체는 빈 ops를 반환한다', () => {
    expect(parseDebugEnhancementSeed(null)).toEqual({
      subLevels: [],
      attackLv: 0,
      castSpeedLv: 0,
    });
    expect(parseDebugEnhancementSeed(undefined)).toEqual({
      subLevels: [],
      attackLv: 0,
      castSpeedLv: 0,
    });
    expect(parseDebugEnhancementSeed({})).toEqual({
      subLevels: [],
      attackLv: 0,
      castSpeedLv: 0,
    });
  });

  it('잔가지 레벨과 본체 공격/시전속도 레벨을 정규화한다', () => {
    const ops = parseDebugEnhancementSeed({
      spellSubLevels: {
        flame_ring: { damage: 2, projectileCount: 3 },
        frost_nova: { range: 1, duration: 4 },
      },
      attackLv: 5,
      castSpeedLv: 7,
    });
    expect(ops.subLevels).toEqual([
      { spellId: 'flame_ring', key: 'damage', level: 2 },
      { spellId: 'flame_ring', key: 'projectileCount', level: 3 },
      { spellId: 'frost_nova', key: 'range', level: 1 },
      { spellId: 'frost_nova', key: 'duration', level: 4 },
    ]);
    expect(ops.attackLv).toBe(5);
    expect(ops.castSpeedLv).toBe(7);
  });

  it('잔가지(0..5)·본체(0..20) 상한 클램프와 소수 내림을 적용한다', () => {
    const ops = parseDebugEnhancementSeed({
      spellSubLevels: {
        fire_bolt: { damage: 99, cooldown: 2.9, projectileCount: -1, range: 0 },
      },
      attackLv: 99,
      castSpeedLv: -5,
    });
    expect(ops.subLevels).toEqual([
      { spellId: 'fire_bolt', key: 'damage', level: MAX_SPELL_SUB_LV },
      { spellId: 'fire_bolt', key: 'cooldown', level: 2 },
    ]);
    expect(ops.attackLv).toBe(MAX_BODY_STAT_LV);
    expect(ops.castSpeedLv).toBe(0);
  });

  it('알 수 없는 잔가지 키·금지 키·비수치 값을 무시한다', () => {
    const malicious = JSON.parse(
      '{"spellSubLevels":{"__proto__":{"damage":3},"fire_bolt":{"constructor":3,"nonsense":4,"damage":1}},"attackLv":null}',
    );
    const ops = parseDebugEnhancementSeed(malicious);
    expect(ops.subLevels).toEqual([{ spellId: 'fire_bolt', key: 'damage', level: 1 }]);
    expect(ops.attackLv).toBe(0);
    expect(ops.castSpeedLv).toBe(0);
  });
});
