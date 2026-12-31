import { beforeEach, describe, expect, it } from 'vitest';
import { SpellCategory } from '../../../game/assets/scripts/data/GameTypes';
import { FireSchedulerLogic } from '../../../game/assets/scripts/logic/spell/FireSchedulerLogic';
import { spellCategoryColor } from '../../../game/assets/scripts/logic/spell/SpellVisual';
import { resolveSagesEyeReduction } from '../../../game/assets/scripts/logic/spell/SupportSpellLogic';

describe('FireSchedulerLogic', () => {
  let scheduler: FireSchedulerLogic;

  beforeEach(() => {
    scheduler = new FireSchedulerLogic();
  });

  it('신규 마법은 첫 tick 후 즉시 발사 가능하다 (isReady=true)', () => {
    scheduler.tick(0.016, ['fireball']);
    expect(scheduler.isReady('fireball')).toBe(true);
  });

  it('미등록 마법은 isReady=false (안전한 기본값)', () => {
    expect(scheduler.isReady('unknown')).toBe(false);
  });

  it('consume 후에는 쿨다운이 끝날 때까지 isReady=false', () => {
    scheduler.tick(0.016, ['fireball']);
    scheduler.consume('fireball', 0.5);
    expect(scheduler.isReady('fireball')).toBe(false);

    // 0.5초가 지나기 전에는 계속 준비 안 됨
    scheduler.tick(0.3, ['fireball']);
    expect(scheduler.isReady('fireball')).toBe(false);
  });

  it('consume 후 쿨다운만큼 tick이 누적되면 다시 발사 가능하다', () => {
    scheduler.tick(0.016, ['fireball']);
    scheduler.consume('fireball', 0.5);

    scheduler.tick(0.3, ['fireball']);
    scheduler.tick(0.3, ['fireball']); // 누적 0.6 >= 0.5
    expect(scheduler.isReady('fireball')).toBe(true);
  });

  it('여러 마법의 타이머는 서로 독립적이다', () => {
    scheduler.tick(0.016, ['fireball', 'lightning_bolt']);
    scheduler.consume('fireball', 0.5);
    // fireball만 소모, lightning_bolt는 그대로 준비 상태
    expect(scheduler.isReady('fireball')).toBe(false);
    expect(scheduler.isReady('lightning_bolt')).toBe(true);
  });

  it('로드아웃에서 빠진 마법은 타이머가 정리되어 재추가 시 즉시 발사 가능하다', () => {
    scheduler.tick(0.016, ['fireball']);
    scheduler.consume('fireball', 0.5);
    expect(scheduler.isReady('fireball')).toBe(false);

    // 로드아웃에서 제거 (activeIds에서 빠짐) → 타이머 정리
    scheduler.tick(0.016, []);
    // 다시 추가 → 신규 취급, 즉시 발사 가능
    scheduler.tick(0.016, ['fireball']);
    expect(scheduler.isReady('fireball')).toBe(true);
  });

  it('타깃이 없어 consume하지 않으면 쿨다운이 소모되지 않고 적 등장 즉시 발사 가능하다', () => {
    // 신규 마법, 여러 프레임 tick만 하고 consume은 안 함 (타깃 없음 가정)
    scheduler.tick(0.3, ['fireball']);
    scheduler.tick(0.3, ['fireball']);
    // consume 호출이 없었으므로 여전히 발사 준비 상태
    expect(scheduler.isReady('fireball')).toBe(true);
  });

  it('getRemaining과 getAllRemaining은 잔여 시간을 정규화해 방어 복사본으로 반환한다', () => {
    expect(scheduler.getRemaining('unknown')).toBe(0);
    scheduler.tick(0.016, ['fire_bolt', 'ice_missile']);
    expect(scheduler.getRemaining('fire_bolt')).toBe(0);

    scheduler.consume('fire_bolt', 1.5);
    scheduler.tick(0.5, ['fire_bolt', 'ice_missile']);
    expect(scheduler.getRemaining('fire_bolt')).toBeCloseTo(1.0, 10);
    // ice_missile은 0 - 0.5 = -0.5지만 외부 조회는 0으로 정규화된다
    expect(scheduler.getRemaining('ice_missile')).toBe(0);

    const snapshot = scheduler.getAllRemaining();
    expect(snapshot.get('fire_bolt')).toBeCloseTo(1.0, 10);
    expect(snapshot.get('ice_missile')).toBe(0);

    // 외부에서 복사본을 변형해도 내부 타이머는 변하지 않는다
    snapshot.set('fire_bolt', 99);
    snapshot.set('ghost', 5);
    expect(scheduler.getRemaining('fire_bolt')).toBeCloseTo(1.0, 10);
    expect(scheduler.getRemaining('ghost')).toBe(0);
  });

  it('setRemaining은 미등록·비유한 입력을 거부하고 음수를 0으로 클램프한다', () => {
    expect(scheduler.setRemaining('unknown', 0.5)).toBe(false);
    scheduler.tick(0.016, ['fire_bolt']);
    scheduler.consume('fire_bolt', 2.0);

    expect(scheduler.setRemaining('fire_bolt', Number.NaN)).toBe(false);
    expect(scheduler.setRemaining('fire_bolt', Number.POSITIVE_INFINITY)).toBe(false);
    expect(scheduler.getRemaining('fire_bolt')).toBeCloseTo(2.0, 10);

    expect(scheduler.setRemaining('fire_bolt', 0.4)).toBe(true);
    expect(scheduler.getRemaining('fire_bolt')).toBeCloseTo(0.4, 10);
    scheduler.tick(0.4, ['fire_bolt']);
    expect(scheduler.isReady('fire_bolt')).toBe(true);

    // 음수 입력은 0으로 클램프된다
    scheduler.consume('fire_bolt', 1.0);
    expect(scheduler.setRemaining('fire_bolt', -3)).toBe(true);
    expect(scheduler.getRemaining('fire_bolt')).toBe(0);
  });

  it('다음 프레임 발동 유예 계약: 쿨다운 중 0으로 차감된 마법은 같은 프레임에 발동하지 않고 다음 tick에 준비된다', () => {
    scheduler.tick(0.016, ['fire_bolt', 'ice_missile']);
    scheduler.consume('fire_bolt', 2.0);
    // ice_missile은 이미 준비 상태(prev <= 0)

    expect(scheduler.setRemaining('fire_bolt', 0)).toBe(true);
    expect(scheduler.getRemaining('fire_bolt')).toBe(0);
    expect(scheduler.isReady('fire_bolt')).toBe(false);

    // 이미 유예 중인 마법에 0을 다시 써도 유예가 유지된다
    expect(scheduler.setRemaining('fire_bolt', 0)).toBe(true);
    expect(scheduler.isReady('fire_bolt')).toBe(false);

    // 원래 준비 상태였던 마법에 0을 써도 준비 상태가 깨지지 않는다
    expect(scheduler.setRemaining('ice_missile', 0)).toBe(true);
    expect(scheduler.isReady('ice_missile')).toBe(true);

    // 다음 tick 진입 시 유예가 해제돼 발사 가능하다
    scheduler.tick(0.016, ['fire_bolt', 'ice_missile']);
    expect(scheduler.isReady('fire_bolt')).toBe(true);

    // 유예 중 consume 호출 시 유예가 해제되고 새 쿨다운으로 덮어써진다
    scheduler.consume('fire_bolt', 1.0);
    expect(scheduler.setRemaining('fire_bolt', 0)).toBe(true);
    expect(scheduler.isReady('fire_bolt')).toBe(false);
    scheduler.consume('fire_bolt', 0.5);
    scheduler.tick(0.1, ['fire_bolt']);
    expect(scheduler.isReady('fire_bolt')).toBe(false);
    expect(scheduler.getRemaining('fire_bolt')).toBeCloseTo(0.4, 10);
  });

  it('applyCooldownReductions는 resolveSagesEyeReduction 결과와 직결돼 예산을 차감하고 역증가·오염을 막는다', () => {
    scheduler.tick(0.016, ['fireball', 'fire_bolt', 'ice_missile', 'sages_eye']);
    scheduler.consume('fireball', 4.0);
    scheduler.consume('fire_bolt', 2.0);
    scheduler.consume('ice_missile', 0);

    const result = resolveSagesEyeReduction(
      [
        {
          spellId: 'fireball',
          category: SpellCategory.Fire,
          remainingSec: scheduler.getRemaining('fireball'),
        },
        {
          spellId: 'fire_bolt',
          category: SpellCategory.Fire,
          remainingSec: scheduler.getRemaining('fire_bolt'),
        },
        {
          spellId: 'ice_missile',
          category: SpellCategory.Ice,
          remainingSec: scheduler.getRemaining('ice_missile'),
        },
      ],
      'sages_eye',
      118,
    );

    expect(result.consumeInternalCooldown).toBe(true);
    const applied = scheduler.applyCooldownReductions([
      ...result.reductions,
      // 오염/무효 항목: 미등록, 이미 0, 역증가 시도, NaN
      { spellId: 'unknown', newRemainingSec: 0 },
      { spellId: 'ice_missile', newRemainingSec: 0 },
      { spellId: 'fire_bolt', newRemainingSec: 99 },
      { spellId: 'fire_bolt', newRemainingSec: Number.NaN },
    ]);

    expect(applied).toBe(2);
    // 1순위 fireball은 100% 차감 → 0초지만 D2로 같은 프레임 발동 유예
    expect(scheduler.getRemaining('fireball')).toBe(0);
    expect(scheduler.isReady('fireball')).toBe(false);
    // 2순위 fire_bolt는 남은 18% 차감 → 2.0 * 0.82 = 1.64초
    expect(scheduler.getRemaining('fire_bolt')).toBeCloseTo(1.64, 10);

    // 다음 tick에서 fireball 준비 완료
    scheduler.tick(0.016, ['fireball', 'fire_bolt', 'ice_missile', 'sages_eye']);
    expect(scheduler.isReady('fireball')).toBe(true);
    expect(scheduler.getRemaining('fire_bolt')).toBeCloseTo(1.624, 10);
  });
});

describe('spellCategoryColor', () => {
  it('화염/얼음/번개는 서로 다른 색을 반환한다', () => {
    const fire = spellCategoryColor(SpellCategory.Fire);
    const ice = spellCategoryColor(SpellCategory.Ice);
    const lightning = spellCategoryColor(SpellCategory.Lightning);
    expect(fire).not.toEqual(ice);
    expect(ice).not.toEqual(lightning);
    expect(fire).not.toEqual(lightning);
  });

  it('미매핑 분류(support 등)는 흰색 기본값을 반환한다', () => {
    expect(spellCategoryColor(SpellCategory.Support)).toEqual([255, 255, 255]);
    expect(spellCategoryColor('unknown')).toEqual([255, 255, 255]);
  });

  it('모든 RGB 성분은 0~255 범위다', () => {
    for (const c of [SpellCategory.Fire, SpellCategory.Ice, SpellCategory.Lightning]) {
      for (const v of spellCategoryColor(c)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(255);
      }
    }
  });
});
