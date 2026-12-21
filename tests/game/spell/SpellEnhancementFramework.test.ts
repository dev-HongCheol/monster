import { describe, expect, it } from 'vitest';
import {
  type ISpellData,
  SpellCategory,
  SpellPattern,
  UpgradeOption,
  UpgradeTrack,
} from '../../../game/assets/scripts/data/GameTypes';
import {
  CATEGORY_CURVE,
  EnhancementLogic,
  GLOBAL_UPGRADE_CAP,
  INDIVIDUAL_CURVE,
  MIN_COOLDOWN_SEC,
  UPGRADE_CAP,
} from '../../../game/assets/scripts/logic/spell/EnhancementLogic';

const makeSpell = (id: string, category = SpellCategory.Fire): ISpellData => ({
  id,
  category,
  tier: 1,
  damage: 10,
  projectileSpeed: 400,
  projectileRadius: 8,
  cooldown: 0.5,
  projectileCount: 1,
  pattern: SpellPattern.Directional,
});

const fireball = makeSpell('fireball', SpellCategory.Fire);
const iceMissile = makeSpell('ice_missile', SpellCategory.Ice);

describe('EnhancementLogic — 레벨 상태', () => {
  it('초기 레벨은 0이고 배율은 1.0이다', () => {
    const e = new EnhancementLogic();
    expect(e.getLevel(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage)).toBe(0);
    expect(e.factor(fireball, UpgradeOption.Damage)).toBe(1);
  });

  it('raise는 레벨을 +1 하고 true를 반환한다', () => {
    const e = new EnhancementLogic();
    expect(e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage)).toBe(true);
    expect(e.getLevel(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage)).toBe(1);
  });

  it('cap(4) 도달 후 raise는 false를 반환하고 레벨이 4를 넘지 않는다', () => {
    const e = new EnhancementLogic();
    for (let i = 0; i < UPGRADE_CAP; i++) {
      expect(e.raise(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage)).toBe(true);
    }
    expect(e.raise(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage)).toBe(false);
    expect(e.getLevel(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage)).toBe(
      UPGRADE_CAP,
    );
  });
});

describe('EnhancementLogic — 전역 강화 레벨 상한(B2)', () => {
  it('초기 전역 레벨은 0이다', () => {
    const e = new EnhancementLogic();
    expect(e.getGlobalLevel(UpgradeOption.Damage)).toBe(0);
  });

  it('addGlobal 1회당 전역 레벨이 +1 오른다', () => {
    const e = new EnhancementLogic();
    e.addGlobal(UpgradeOption.Damage, 0.05);
    e.addGlobal(UpgradeOption.Damage, 0.05);
    expect(e.getGlobalLevel(UpgradeOption.Damage)).toBe(2);
  });

  it('데미지·쿨다운 전역 레벨은 옵션별로 독립이다', () => {
    const e = new EnhancementLogic();
    e.addGlobal(UpgradeOption.Damage, 0.05);
    expect(e.getGlobalLevel(UpgradeOption.Damage)).toBe(1);
    expect(e.getGlobalLevel(UpgradeOption.Cooldown)).toBe(0);
  });

  it('전역 레벨은 GLOBAL_UPGRADE_CAP에서 고정되고 보너스도 더 안 쌓인다', () => {
    const e = new EnhancementLogic();
    for (let i = 0; i < GLOBAL_UPGRADE_CAP; i++) e.addGlobal(UpgradeOption.Damage, 0.05);
    const cappedFactor = e.damageFactor(fireball);
    // 상한 초과 시도 — 레벨·보너스 모두 불변이어야 한다
    e.addGlobal(UpgradeOption.Damage, 0.05);
    e.addGlobal(UpgradeOption.Damage, 0.05);
    expect(e.getGlobalLevel(UpgradeOption.Damage)).toBe(GLOBAL_UPGRADE_CAP);
    expect(e.damageFactor(fireball)).toBeCloseTo(cappedFactor);
  });
});

describe('EnhancementLogic — 배율 합산(§7.3 곱셈)', () => {
  it('factor = 개별 곡선 × 분류 곡선 × (1 + 전역 보너스)', () => {
    const e = new EnhancementLogic();
    e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage); // 개별 lv1
    expect(e.factor(fireball, UpgradeOption.Damage)).toBeCloseTo(INDIVIDUAL_CURVE[1]);

    e.raise(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage); // 분류 lv1
    expect(e.factor(fireball, UpgradeOption.Damage)).toBeCloseTo(
      INDIVIDUAL_CURVE[1] * CATEGORY_CURVE[1],
    );

    e.addGlobal(UpgradeOption.Damage, 0.05); // 전역 +5%
    expect(e.factor(fireball, UpgradeOption.Damage)).toBeCloseTo(
      INDIVIDUAL_CURVE[1] * CATEGORY_CURVE[1] * 1.05,
    );
  });

  it('강화 위계: 개별 > 분류 > 전역 (레벨1 1회 강화 기준 §7.3)', () => {
    const indiv = new EnhancementLogic();
    indiv.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage);
    const cat = new EnhancementLogic();
    cat.raise(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage);
    const glob = new EnhancementLogic();
    glob.addGlobal(UpgradeOption.Damage, 0.05);

    const fIndiv = indiv.damageFactor(fireball);
    const fCat = cat.damageFactor(fireball);
    const fGlobal = glob.damageFactor(fireball);
    expect(fIndiv).toBeGreaterThan(fCat);
    expect(fCat).toBeGreaterThan(fGlobal);
    expect(fGlobal).toBeGreaterThan(1);
  });

  it('전역 강화는 모든 마법에 공통 적용된다', () => {
    const e = new EnhancementLogic();
    e.addGlobal(UpgradeOption.Damage, 0.05);
    expect(e.damageFactor(fireball)).toBeCloseTo(1.05);
    expect(e.damageFactor(iceMissile)).toBeCloseTo(1.05);
  });

  it('damageFactor/cooldownFactor 편의 접근이 옵션별 factor와 일치한다', () => {
    const e = new EnhancementLogic();
    e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Cooldown);
    expect(e.cooldownFactor(fireball)).toBeCloseTo(e.factor(fireball, UpgradeOption.Cooldown));
    expect(e.cooldownFactor(fireball)).toBeCloseTo(INDIVIDUAL_CURVE[1]);
    expect(e.damageFactor(fireball)).toBe(1); // 데미지는 강화 안 했으므로 1
  });

  it('개별·분류 트랙은 독립이고, 옵션 간에도 독립이다', () => {
    const e = new EnhancementLogic();
    e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage);
    // 분류 트랙 미강화 → 분류 레벨 0
    expect(e.getLevel(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage)).toBe(0);
    // 쿨다운 옵션 미강화 → 쿨다운 배율 1
    expect(e.cooldownFactor(fireball)).toBe(1);
    // 다른 마법(ice_missile)은 영향 없음
    expect(e.damageFactor(iceMissile)).toBe(1);
  });
});

describe('EnhancementLogic.effectiveCooldown — 쿨다운 나눗셈 방향 + 하한', () => {
  it('강화 없으면 기본 쿨다운 그대로', () => {
    const e = new EnhancementLogic();
    expect(e.effectiveCooldown(fireball, 0.5)).toBeCloseTo(0.5);
  });

  it('쿨다운 강화는 기본을 배율로 나눈다 (배율↑ = 간격↓)', () => {
    const e = new EnhancementLogic();
    e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Cooldown); // 배율 INDIVIDUAL_CURVE[1]
    const cd = e.effectiveCooldown(fireball, 0.5);
    expect(cd).toBeCloseTo(0.5 / INDIVIDUAL_CURVE[1]);
    expect(cd).toBeLessThan(0.5); // 반드시 짧아진다(방향 고정 — `*`로 뒤집히면 실패)
  });

  it('아무리 강화해도 MIN_COOLDOWN_SEC 아래로 내려가지 않는다', () => {
    const e = new EnhancementLogic();
    for (let i = 0; i < UPGRADE_CAP; i++) {
      e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Cooldown);
      e.raise(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Cooldown);
    }
    expect(e.effectiveCooldown(fireball, 0.05)).toBe(MIN_COOLDOWN_SEC);
  });

  it('전역 보너스 ≤ -1이어도 factor가 0/음수로 떨어지지 않는다(방어)', () => {
    const e = new EnhancementLogic();
    e.addGlobal(UpgradeOption.Damage, -2); // (1 + -2) = -1 → 클램프
    expect(e.damageFactor(fireball)).toBeGreaterThan(0);
    e.addGlobal(UpgradeOption.Cooldown, -5);
    const cd = e.effectiveCooldown(fireball, 0.5);
    expect(Number.isFinite(cd)).toBe(true);
    expect(cd).toBeGreaterThan(0);
  });
});

describe('EnhancementLogic.debugSnapshot — 디버그 로그용 수치 스냅샷', () => {
  it('마법별 레벨·배율·최종값·DPS와 전역 보너스를 산출한다 (3-tier 반영)', () => {
    const e = new EnhancementLogic();
    e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage); // 개별 데미지 lv2
    e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage);
    e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Cooldown); // 개별 쿨다운 lv1
    e.raise(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage); // 분류 데미지 lv1
    e.addGlobal(UpgradeOption.Damage, 0.05); // 전역 데미지 +5%

    const snap = e.debugSnapshot([fireball, iceMissile]);
    expect(snap.globalDamageBonus).toBeCloseTo(0.05);
    expect(snap.globalCooldownBonus).toBe(0);

    const fb = snap.rows.find((r) => r.id === 'fireball');
    expect(fb).toBeDefined();
    if (!fb) return;
    expect(fb.indivDmgLevel).toBe(2);
    expect(fb.catDmgLevel).toBe(1);
    expect(fb.indivCdLevel).toBe(1);
    const dmgFactor = INDIVIDUAL_CURVE[2] * CATEGORY_CURVE[1] * 1.05;
    expect(fb.damageFactor).toBeCloseTo(dmgFactor);
    expect(fb.effDamage).toBeCloseTo(fireball.damage * dmgFactor);
    expect(fb.cooldownFactor).toBeCloseTo(INDIVIDUAL_CURVE[1]);
    expect(fb.effCooldown).toBeCloseTo(fireball.cooldown / INDIVIDUAL_CURVE[1]);
    expect(fb.dps).toBeCloseTo(fb.effDamage / fb.effCooldown);

    // 다른 마법(ice)은 개별·분류 미강화 → 전역 데미지만 반영
    const ice = snap.rows.find((r) => r.id === 'ice_missile');
    expect(ice?.damageFactor).toBeCloseTo(1.05);
    expect(ice?.cooldownFactor).toBe(1);
  });

  it('rows 순서는 입력 마법 순서를 따른다', () => {
    const e = new EnhancementLogic();
    const snap = e.debugSnapshot([iceMissile, fireball]);
    expect(snap.rows.map((r) => r.id)).toEqual(['ice_missile', 'fireball']);
  });
});

describe('EnhancementLogic.buildUpgradeCards — 카드 동적 생성', () => {
  it('보유 마법 × {damage,cooldown,projectile_count} 개별 카드 + fire/ice/lightning × 3옵션 분류 카드를 만든다', () => {
    const e = new EnhancementLogic();
    const cards = e.buildUpgradeCards([fireball, iceMissile]);
    // 개별 2마법 × 3옵션 = 6, 분류 3개 × 3옵션 = 9 (projectile_count 추가, fixture는 allowsProjectileCount 미지정=허용)
    const individual = cards.filter((c) => c.effect.upgrade?.track === UpgradeTrack.Individual);
    const category = cards.filter((c) => c.effect.upgrade?.track === UpgradeTrack.Category);
    expect(individual).toHaveLength(6);
    expect(category).toHaveLength(9);
    expect(cards.every((c) => c.type === 'upgrade')).toBe(true);
  });

  it('개별 카드의 effect/id 규칙', () => {
    const e = new EnhancementLogic();
    const cards = e.buildUpgradeCards([fireball]);
    const dmg = cards.find((c) => c.id === 'upg_fireball_damage');
    expect(dmg).toBeDefined();
    expect(dmg?.effect.upgrade).toEqual({
      track: UpgradeTrack.Individual,
      option: UpgradeOption.Damage,
      target: 'fireball',
    });
  });

  it('레벨4(maxed) 옵션은 카드 풀에서 제외된다', () => {
    const e = new EnhancementLogic();
    for (let i = 0; i < UPGRADE_CAP; i++) {
      e.raise(UpgradeTrack.Individual, 'fireball', UpgradeOption.Damage);
      e.raise(UpgradeTrack.Category, SpellCategory.Fire, UpgradeOption.Damage);
    }
    const ids = e.buildUpgradeCards([fireball]).map((c) => c.id);
    expect(ids).not.toContain('upg_fireball_damage');
    expect(ids).not.toContain('cupg_fire_damage');
    // 같은 마법/분류의 다른 옵션(cooldown)은 남는다
    expect(ids).toContain('upg_fireball_cooldown');
    expect(ids).toContain('cupg_fire_cooldown');
  });

  it('support 마법·보조 분류는 일반 옵션 카드에서 제외된다(§7.5)', () => {
    const e = new EnhancementLogic();
    const support = makeSpell('double_cast', SpellCategory.Support);
    const cards = e.buildUpgradeCards([fireball, support]);
    const ids = cards.map((c) => c.id);
    // support 마법 개별 카드 없음
    expect(ids.some((id) => id.includes('double_cast'))).toBe(false);
    // support 분류 카드 없음
    expect(ids.some((id) => id.startsWith('cupg_support'))).toBe(false);
  });

  it('upgrade 카드는 한글 표시 문자열 없이 키/params만 산출한다(i18n)', () => {
    const e = new EnhancementLogic();
    const cards = e.buildUpgradeCards([fireball]);
    const dmg = cards.find((c) => c.id === 'upg_fireball_damage');
    expect(dmg?.nameKey).toBe('card.spell_upgrade.name');
    expect(dmg?.descKey).toBe('card.spell_upgrade.desc');
    expect(dmg?.descParams).toEqual({ spell: 'spell.fireball.name', option: 'upgrade.damage' });

    const cat = cards.find((c) => c.id === 'cupg_fire_damage');
    expect(cat?.descParams).toEqual({ category: 'category.fire', option: 'upgrade.damage' });

    expect(JSON.stringify(cards)).not.toContain('강화');
  });
});
