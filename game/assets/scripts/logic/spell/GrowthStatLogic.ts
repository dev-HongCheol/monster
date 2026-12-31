// 라운드 시작 스냅샷, 마법 런타임 스탯, 발사체 페널티·다발 타격 보정, SP 드랍 정수 반올림 순수 모듈.
// cc 엔진 의존 없이 동작하며 SaveLogic 상수·검증 경계와 GrowthValidationLogic 헬퍼를 재사용한다.

import {
  type CompressionLevel,
  type IItemData,
  type IItemStatBonuses,
  type IRoundCodexSnapshot,
  type IRoundStatSnapshot,
  type ISpellData,
  type ISpellRuntimeStats,
  type ISpellSupportRuntimeStats,
  type SaveDataV1,
  SpellPattern,
  type SpellSubUpgradeKey,
} from '../../data/GameTypes';
import {
  ACTIVE_GEAR_SLOTS,
  ACTIVE_RELIC_SLOTS,
  MAX_BODY_STAT_LV,
  MAX_ENEMY_CODEX_LV,
  MAX_SPELL_SUB_LV,
} from '../shared/SaveLogic';
import {
  clampInt,
  getSafeSpell,
  hasOwn,
  isValidId,
  MAX_COMPRESSION_LV,
  safeNonNegative,
  safeNonNegativeInt,
} from './GrowthValidationLogic';

/** 공격 마법 쿨다운 최소 하한(sec) — 0 이하 쿨다운으로 매 프레임 폭주하는 사고를 차단한다. */
export const MIN_COOLDOWN_SEC = 0.05;
/** 오염된 발사체 수치로 프레임이 멈추지 않도록 제한하는 안전 상한 */
export const MAX_SAFE_PROJECTILES = 64;
/** 발사체 수 1발 증가당 발당 피해에 곱하는 감소 밑수 (다발 군집 이득과 단일 피해 균형) */
export const PROJECTILE_PENALTY_BASE = 0.94;
/** 발사체 수 증가에 따른 곱연산 피해 페널티 최소 하한 */
export const PROJECTILE_PENALTY_FLOOR = 0.25;
/** 마나 쉴드 최대 가동률 절대 상한 (상시 유지 방지) */
export const MANA_SHIELD_MAX_UPTIME_CAP = 0.8;

const SP_EXACT_DENOMINATOR = 8_000_000;
const SP_EXACT_HALF_DENOMINATOR = 4_000_000;

/**
 * 발사체 수 강화에 따른 곱연산 피해 페널티를 반환한다.
 * `fireball`처럼 시전당 적 1회만 폭발 명중하는 마법은 페널티까지 곱하면 단일 피해가 역성장하므로 `ignoreProjectilePenalty`로 면제한다.
 */
export function projectilePenaltyFor(bonus: number, ignoreProjectilePenalty = false): number {
  if (ignoreProjectilePenalty) return 1;
  const safeBonus = safeNonNegativeInt(bonus);
  return Math.max(PROJECTILE_PENALTY_FLOOR, PROJECTILE_PENALTY_BASE ** safeBonus);
}

/**
 * 동일 시전 내 `hitIndex`(0부터 시작)번째 적중의 피해 비율을 반환한다.
 * 비정수·음수 `hitIndex`는 안전하게 0을 반환한다.
 */
export function multiHitDamageRatio(
  hitIndex: number,
  spell: Pick<ISpellData, 'multiHitFollowupRatio'>,
): number {
  if (typeof hitIndex !== 'number' || !Number.isSafeInteger(hitIndex) || hitIndex < 0) {
    return 0;
  }
  if (hitIndex === 0) return 1;
  const ratio = spell.multiHitFollowupRatio;
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return 1;
  if (ratio < 0) return 0;
  if (ratio > 1) return 1;
  return ratio;
}

/** 단일 명중 다발 시전의 발사체들이 공유하는 누적 명중 횟수·상태이상 랜덤 판정 기록. */
export interface IProjectileCastState {
  /** 적 spawnId → 이번 시전 발사체들의 누적 명중 횟수 */
  readonly hitCounts: Map<number, number>;
  /** 이번 시전에서 상태이상 랜덤 판정을 이미 수행한 적 spawnId 집합 */
  readonly rolledStatusTargets: Set<number>;
  /** 동일 적 2발째 이후 피해 배율 (미지정 시 1 = 감쇠 없음) */
  readonly multiHitFollowupRatio?: number;
}

/**
 * 단일 명중 다발 시전용 공유 상태를 새로 생성한다.
 * 같은 시전의 모든 발사체에 이 참조를 넘겨 2발째부터의 후속탄 피해 감쇠와 적당 1회 상태이상 랜덤 판정을 보장한다.
 */
export function createProjectileCastState(multiHitFollowupRatio?: number): IProjectileCastState {
  return {
    hitCounts: new Map<number, number>(),
    rolledStatusTargets: new Set<number>(),
    multiHitFollowupRatio,
  };
}

/**
 * 단일 명중 피해량을 계산하고 시전 공유 상태의 해당 적(`spawnId`) 누적 명중 횟수를 1 증가시킨다.
 * `castState`가 null인 1발 시전 경로에서는 기본 피해를 그대로 반환하고, 비정수 `spawnId`는 0으로 차단한다.
 */
export function resolveSingleHitDamage(
  baseDamage: number,
  spawnId: number,
  castState: IProjectileCastState | null,
): number {
  const safeDamage = safeNonNegative(baseDamage);
  if (safeDamage === 0 || !castState) return safeDamage;
  if (typeof spawnId !== 'number' || !Number.isSafeInteger(spawnId)) return 0;
  const hitIndex = castState.hitCounts.get(spawnId) ?? 0;
  castState.hitCounts.set(spawnId, hitIndex + 1);
  return safeDamage * multiHitDamageRatio(hitIndex, castState);
}

/**
 * 시전당 적(`spawnId`) 1회 상태이상 랜덤 판정을 기록한다.
 * 이미 기록됐거나 유한 정수가 아니면 false를 반환해 중복 판정 폭주를 차단한다.
 */
export function markCastStatusTarget(rolledTargets: Set<number>, spawnId: number): boolean {
  if (typeof spawnId !== 'number' || !Number.isSafeInteger(spawnId)) return false;
  if (rolledTargets.has(spawnId)) return false;
  rolledTargets.add(spawnId);
  return true;
}

/**
 * MVP 활성 장비(`staff`, `armor`)와 유물(`[0]`) 슬롯의 전역 효과(`condition === undefined`)만 합산한다.
 */
export function sumActiveItemBonuses(
  save: Pick<SaveDataV1, 'equippedGear' | 'equippedRelics'>,
  itemCatalog: Readonly<Record<string, IItemData>>,
): IItemStatBonuses {
  const bonuses: IItemStatBonuses = {
    damageBonus: 0,
    castSpeedBonus: 0,
    spGainBonus: 0,
    maxHpBonus: 0,
    defenseBonus: 0,
  };

  const applyItem = (itemId: string): void => {
    if (!isValidId(itemId) || !hasOwn(itemCatalog, itemId)) return;
    const effects = itemCatalog[itemId].effects;
    if (!effects) return;
    for (let i = 0; i < effects.length; i++) {
      const effect = effects[i];
      if (effect.condition !== undefined) continue;
      if (typeof effect.value !== 'number' || !Number.isFinite(effect.value)) continue;
      if (hasOwn(bonuses, effect.stat)) {
        bonuses[effect.stat] += effect.value;
      }
    }
  };

  for (let i = 0; i < ACTIVE_GEAR_SLOTS.length; i++) {
    const slot = ACTIVE_GEAR_SLOTS[i];
    const inst = save.equippedGear[slot];
    if (inst) applyItem(inst.itemId);
  }
  for (let i = 0; i < ACTIVE_RELIC_SLOTS.length; i++) {
    const idx = ACTIVE_RELIC_SLOTS[i];
    const inst = save.equippedRelics[idx];
    if (inst) applyItem(inst.itemId);
  }

  bonuses.damageBonus = Math.max(0, bonuses.damageBonus);
  bonuses.castSpeedBonus = Math.max(0, bonuses.castSpeedBonus);
  bonuses.spGainBonus = Math.max(0, bonuses.spGainBonus);
  bonuses.maxHpBonus = Math.max(0, bonuses.maxHpBonus);
  bonuses.defenseBonus = Math.max(0, bonuses.defenseBonus);
  return bonuses;
}

function getAllowedSubLevel(
  allowed: ReadonlySet<SpellSubUpgradeKey>,
  rawSubLevels: Readonly<Record<string, number>> | undefined,
  key: SpellSubUpgradeKey,
): number {
  if (!allowed.has(key) || !rawSubLevels || !hasOwn(rawSubLevels, key)) return 0;
  return clampInt(rawSubLevels[key], 0, MAX_SPELL_SUB_LV);
}

function computeSupportRuntimeStats(
  spell: ISpellData,
  procChanceLv: number,
  effectPowerLv: number,
  durationLv: number,
): ISpellSupportRuntimeStats | null {
  const cfg = spell.supportConfig;
  if (!cfg) return null;
  if (cfg.kind === 'double_cast') {
    const chance =
      safeNonNegative(cfg.baseProcChance) + safeNonNegative(cfg.procChancePerLv) * procChanceLv;
    return { kind: 'double_cast', procChance: Math.min(1, chance) };
  }
  if (cfg.kind === 'mana_shield') {
    const fixedCd = Math.max(MIN_COOLDOWN_SEC, safeNonNegative(cfg.fixedCooldownSec));
    const maxUptime = Math.max(
      0,
      Math.min(MANA_SHIELD_MAX_UPTIME_CAP, safeNonNegative(cfg.maxUptimeRatio)),
    );
    const rawDuration =
      safeNonNegative(cfg.baseDurationSec) + safeNonNegative(cfg.durationPerLvSec) * durationLv;
    return {
      kind: 'mana_shield',
      fixedCooldownSec: fixedCd,
      shieldDurationSec: Math.min(fixedCd * maxUptime, rawDuration),
      shieldDefenseBonus:
        safeNonNegative(cfg.baseDefenseBonus) +
        safeNonNegative(cfg.defenseBonusPerLv) * effectPowerLv,
    };
  }
  if (cfg.kind === 'arcane_mark') {
    return {
      kind: 'arcane_mark',
      damageAmpBonus:
        safeNonNegative(cfg.baseDamageAmp) + safeNonNegative(cfg.damageAmpPerLv) * effectPowerLv,
    };
  }
  const procChance = Math.min(
    1,
    safeNonNegative(cfg.baseProcChance) + safeNonNegative(cfg.procChancePerLv) * procChanceLv,
  );
  // 음수 감소량은 허용하되 NaN/Infinity가 Math.max를 통과하지 않도록 입력과 결과를 함께 검증한다.
  const baseInternalCd = safeNonNegative(cfg.baseInternalCooldownSec);
  const internalCdDelta = Number.isFinite(cfg.internalCooldownDeltaPerLvSec)
    ? cfg.internalCooldownDeltaPerLvSec
    : 0;
  const rawInternalCd = baseInternalCd + internalCdDelta * effectPowerLv;
  const internalCd = Number.isFinite(rawInternalCd)
    ? Math.max(MIN_COOLDOWN_SEC, rawInternalCd)
    : MIN_COOLDOWN_SEC;
  const budgetPct =
    safeNonNegative(cfg.baseCooldownBudgetPct) +
    safeNonNegative(cfg.cooldownBudgetPerLvPct) * effectPowerLv;
  return {
    kind: 'sages_eye',
    procChance,
    internalCooldownSec: internalCd,
    cooldownBudgetPct: budgetPct,
  };
}

/**
 * 단일 마법의 허용 잔가지 레벨과 전역 배율로 라운드 고정 런타임 스탯을 계산한다.
 * `flame_pillar`는 즉발 폭발과 바닥 장판 틱 모두에 발사체 수 곱연산 페널티를 적용한다.
 */
export function computeSpellRuntimeStats(
  spell: ISpellData,
  rawSubLevels: Readonly<Record<string, number>> | undefined,
  globalAttackMult: number,
  globalCastSpeedMult: number,
): ISpellRuntimeStats {
  const allowed = new Set<SpellSubUpgradeKey>(spell.subUpgrades);
  const dmgLv = getAllowedSubLevel(allowed, rawSubLevels, 'damage');
  const cdLv = getAllowedSubLevel(allowed, rawSubLevels, 'cooldown');
  const rangeLv = getAllowedSubLevel(allowed, rawSubLevels, 'range');
  const durationLv = getAllowedSubLevel(allowed, rawSubLevels, 'duration');
  const projLv = getAllowedSubLevel(allowed, rawSubLevels, 'projectileCount');
  const chainLv = getAllowedSubLevel(allowed, rawSubLevels, 'chainCount');
  const procChanceLv = getAllowedSubLevel(allowed, rawSubLevels, 'procChance');
  const effectPowerLv = getAllowedSubLevel(allowed, rawSubLevels, 'effectPower');

  const safeAtk = safeNonNegative(globalAttackMult);
  const safeCastSpeed =
    typeof globalCastSpeedMult === 'number' &&
    Number.isFinite(globalCastSpeedMult) &&
    globalCastSpeedMult > 0
      ? globalCastSpeedMult
      : 1;
  const dmgMult = 1 + dmgLv * 0.18;
  const projectilePenalty = projectilePenaltyFor(projLv, spell.ignoreProjectilePenalty);
  const rangeMultiplier = 1 + rangeLv * 0.15;
  const durationMultiplier = 1 + durationLv * 0.2;

  const effDamage = safeNonNegative(spell.damage) * safeAtk * dmgMult * projectilePenalty;
  const effZoneTickDamage =
    safeNonNegative(spell.zoneTickDamage ?? 0) * safeAtk * dmgMult * projectilePenalty;

  let effCooldown: number;
  if (spell.supportConfig?.kind === 'mana_shield') {
    effCooldown = Math.max(MIN_COOLDOWN_SEC, safeNonNegative(spell.supportConfig.fixedCooldownSec));
  } else if (
    spell.pattern === SpellPattern.SupportPassive &&
    safeNonNegative(spell.cooldown) === 0
  ) {
    effCooldown = 0;
  } else {
    const baseCd = safeNonNegative(spell.cooldown);
    const cdDivisor = safeCastSpeed * (1 + cdLv * 0.1);
    effCooldown = cdDivisor > 0 ? Math.max(MIN_COOLDOWN_SEC, baseCd / cdDivisor) : MIN_COOLDOWN_SEC;
  }

  const baseProj = safeNonNegativeInt(spell.projectileCount ?? 0);
  const effProjectileCount = baseProj > 0 ? Math.min(MAX_SAFE_PROJECTILES, baseProj + projLv) : 0;
  const effChainCount = safeNonNegativeInt(spell.chainCount ?? 0) + chainLv;

  return {
    id: spell.id,
    category: spell.category,
    circle: spell.circle,
    pattern: spell.pattern,
    roleTags: spell.roleTags ? spell.roleTags.slice() : [],
    effDamage,
    effZoneTickDamage,
    effCooldown,
    projectilePenalty,
    rangeMultiplier,
    durationMultiplier,
    effProjectileCount,
    effChainCount,
    effExplosionRadius: safeNonNegative(spell.explosionRadius ?? 0) * rangeMultiplier,
    effEffectRadius: safeNonNegative(spell.effectRadius ?? 0) * rangeMultiplier,
    effBeamWidth: safeNonNegative(spell.beamWidth ?? 0) * rangeMultiplier,
    effChainRadius: safeNonNegative(spell.chainRadius ?? 0) * rangeMultiplier,
    effLifetimeSec: safeNonNegative(spell.lifetimeSec ?? 0) * durationMultiplier,
    effZoneDurationSec: safeNonNegative(spell.zoneDurationSec ?? 0) * durationMultiplier,
    effStatusDurationSec: safeNonNegative(spell.onHitStatus?.durationSec ?? 0) * durationMultiplier,
    support: computeSupportRuntimeStats(spell, procChanceLv, effectPowerLv, durationLv),
  };
}

/**
 * 요괴 출현 가중치 강화 레벨(0..10)을 배율(1 + lv × 0.25)로 변환한다.
 */
export function computeEnemyWeightMultiplier(enemyWeightLv: number): number {
  const lv = clampInt(enemyWeightLv, 0, MAX_ENEMY_CODEX_LV);
  return 1 + lv * 0.25;
}

function buildCodexSnapshot(codex: SaveDataV1['codex']): IRoundCodexSnapshot {
  const zoneCompressionLevels: Record<string, CompressionLevel> = {};
  const zoneKeys = Object.keys(codex.zoneCompressionLevels);
  for (let i = 0; i < zoneKeys.length; i++) {
    const key = zoneKeys[i];
    if (!isValidId(key)) continue;
    zoneCompressionLevels[key] = clampInt(
      codex.zoneCompressionLevels[key],
      0,
      MAX_COMPRESSION_LV,
    ) as CompressionLevel;
  }

  const enemyWeightMultipliers: Record<string, number> = {};
  const weightKeys = Object.keys(codex.enemyWeightLv);
  for (let i = 0; i < weightKeys.length; i++) {
    const key = weightKeys[i];
    if (!isValidId(key)) continue;
    enemyWeightMultipliers[key] = computeEnemyWeightMultiplier(codex.enemyWeightLv[key]);
  }

  const enemySpDropLevels: Record<string, number> = {};
  const enemySpDropMultipliers: Record<string, number> = {};
  const spKeys = Object.keys(codex.enemySpDropLv);
  for (let i = 0; i < spKeys.length; i++) {
    const key = spKeys[i];
    if (!isValidId(key)) continue;
    const lv = clampInt(codex.enemySpDropLv[key], 0, MAX_ENEMY_CODEX_LV);
    enemySpDropLevels[key] = lv;
    enemySpDropMultipliers[key] = 1 + lv * 0.075;
  }

  return {
    checkpointTrackIndex: safeNonNegativeInt(codex.checkpointTrackIndex),
    zoneCompressionLevels,
    enemyWeightMultipliers,
    enemySpDropLevels,
    enemySpDropMultipliers,
  };
}

/**
 * 본체·장비·유물·마법 잔가지·도감 상태를 라운드 시작 시 1회 독립 스냅샷으로 고정한다.
 */
export function buildRoundStatSnapshot(
  save: SaveDataV1,
  spellCatalog: Readonly<Record<string, ISpellData>>,
  itemCatalog: Readonly<Record<string, IItemData>>,
  basePlayerMaxHp: number,
): IRoundStatSnapshot {
  const maxHpLv = clampInt(save.bodyUpgrades.maxHpLv, 0, MAX_BODY_STAT_LV);
  const defenseLv = clampInt(save.bodyUpgrades.defenseLv, 0, MAX_BODY_STAT_LV);
  const spGainLv = clampInt(save.bodyUpgrades.spGainLv, 0, MAX_BODY_STAT_LV);
  const attackLv = clampInt(save.bodyUpgrades.attackLv, 0, MAX_BODY_STAT_LV);
  const castSpeedLv = clampInt(save.bodyUpgrades.castSpeedLv, 0, MAX_BODY_STAT_LV);

  const itemBonuses = sumActiveItemBonuses(save, itemCatalog);
  const effMaxHp = safeNonNegative(basePlayerMaxHp) + maxHpLv * 20 + itemBonuses.maxHpBonus;
  const baseDefense = defenseLv + itemBonuses.defenseBonus;
  const globalAttackMultiplier = (1 + attackLv * 0.05) * (1 + itemBonuses.damageBonus);
  const globalCastSpeedMultiplier = (1 + castSpeedLv * 0.03) * (1 + itemBonuses.castSpeedBonus);
  const spGainMultiplier = (1 + spGainLv * 0.05) * (1 + itemBonuses.spGainBonus);
  const equipRelicSpBonusBps = Math.round(itemBonuses.spGainBonus * 10000);

  const spells: Record<string, ISpellRuntimeStats> = {};
  for (let i = 0; i < save.equippedSpellIds.length; i++) {
    const spellId = save.equippedSpellIds[i];
    const spell = getSafeSpell(spellCatalog, spellId);
    if (!spell) continue;
    const rawSubs = hasOwn(save.spellSubLevels, spellId) ? save.spellSubLevels[spellId] : undefined;
    spells[spellId] = computeSpellRuntimeStats(
      spell,
      rawSubs,
      globalAttackMultiplier,
      globalCastSpeedMultiplier,
    );
  }

  return {
    effMaxHp,
    baseDefense,
    globalAttackMultiplier,
    globalCastSpeedMultiplier,
    spGainMultiplier,
    spGainBodyLv: spGainLv,
    equipRelicSpBonusBps,
    itemBonuses,
    codex: buildCodexSnapshot(save.codex),
    spells,
  };
}

/**
 * 스냅샷에 고정된 SP 배율과 요괴별 SP 드랍 레벨을 정수 비율 반올림으로 합산해 최종 SP 보상을 구한다.
 * 부동소수점 중간 오차로 .5 경계에서 1 SP가 빠지는 회귀를 방지한다.
 */
export function computeEffectiveSpDrop(
  baseSpDrop: number,
  snapshot: Pick<IRoundStatSnapshot, 'spGainBodyLv' | 'equipRelicSpBonusBps' | 'codex'>,
  enemyId: string,
): number {
  if (typeof baseSpDrop !== 'number' || !Number.isFinite(baseSpDrop) || baseSpDrop <= 0) {
    return 0;
  }
  const bodyLv = clampInt(snapshot.spGainBodyLv, 0, MAX_BODY_STAT_LV);
  const itemBps = safeNonNegativeInt(snapshot.equipRelicSpBonusBps);
  const spDropLvRaw =
    isValidId(enemyId) && hasOwn(snapshot.codex.enemySpDropLevels, enemyId)
      ? snapshot.codex.enemySpDropLevels[enemyId]
      : 0;
  const spDropLv = clampInt(spDropLvRaw, 0, MAX_ENEMY_CODEX_LV);

  if (Number.isSafeInteger(baseSpDrop)) {
    const bodyNum = 20 + bodyLv;
    const codexNum = 40 + spDropLv * 3;
    const itemNum = 10000 + itemBps;
    const num = baseSpDrop * bodyNum * codexNum * itemNum;
    if (Number.isSafeInteger(num) && num <= Number.MAX_SAFE_INTEGER - SP_EXACT_HALF_DENOMINATOR) {
      return Math.floor((num + SP_EXACT_HALF_DENOMINATOR) / SP_EXACT_DENOMINATOR);
    }
  }

  return Math.round(
    baseSpDrop * (1 + bodyLv * 0.05) * (1 + itemBps / 10000) * (1 + spDropLv * 0.075),
  );
}
