// 1~4서클 마법 성장, 본체·도감 SP 경제, 라운드 시작 스냅샷, 보조 4종 안전 가드 순수 모듈.
// cc 엔진 의존 없이 동작하며 SaveLogic 상수·검증 경계와 PlayerDamageLogic.applyDefense를 그대로 재사용한다.

import {
  type BodyStatKey,
  type BuildSaveSpellCatalogResult,
  type CompressionLevel,
  type IArcaneMarkCandidate,
  type IBodyUpgrades,
  type IGrowthSpellData,
  type IItemData,
  type IItemStatBonuses,
  type IRoundCodexSnapshot,
  type IRoundStatSnapshot,
  type ISagesEyeReduction,
  type ISagesEyeReductionResult,
  type ISagesEyeTarget,
  type ISpellRuntimeStats,
  type ISpellSupportRuntimeStats,
  type SaveDataV1,
  SpellCategory,
  SpellPattern,
  type SpellSubUpgradeKey,
} from '../../data/GameTypes';
import {
  ACTIVE_GEAR_SLOTS,
  ACTIVE_RELIC_SLOTS,
  BASE_MEMORIZE_CAPACITY,
  BASE_MEMORIZE_SLOTS,
  CAPACITY_PER_BREAK_LV,
  MAX_BODY_STAT_LV,
  MAX_CAPACITY_BREAK_LV,
  MAX_ENEMY_CODEX_LV,
  MAX_ID_LENGTH,
  MAX_SLOT_BREAK_LV,
  MAX_SPELL_SUB_LV,
  MVP_MAX_CAPACITY_BREAK_LV,
} from '../shared/SaveLogic';

/** 공격 마법 쿨다운 최소 하한(sec) — 0 이하 쿨다운으로 매 프레임 폭주하는 사고를 차단한다. */
export const MIN_COOLDOWN_SEC = 0.05;
/** 오염된 발사체 수치로 프레임이 멈추지 않도록 제한하는 안전 상한 */
export const MAX_SAFE_PROJECTILES = 64;
/** 기본 발사체 수 페널티 밑수(B1) */
export const PROJECTILE_PENALTY_BASE = 0.94;
/** 기본 발사체 수 페널티 하한(B1) */
export const PROJECTILE_PENALTY_FLOOR = 0.25;
/** 마나 쉴드 최대 가동률 절대 상한 (상시 유지 방지) */
export const MANA_SHIELD_MAX_UPTIME_CAP = 0.8;
/** 구역별 도감 압축 기본 SP 비용 (Lv.0→1, 1→2, 2→3) */
export const DEFAULT_ZONE_COMPRESSION_COSTS: readonly number[] = [600, 1800, 4500];

const MAX_COMPRESSION_LV = 3;
const SP_EXACT_DENOMINATOR = 8_000_000;
const SP_EXACT_HALF_DENOMINATOR = 4_000_000;

const CIRCLE_SUB_BASE_COST: Readonly<Record<number, number>> = {
  1: 60,
  2: 150,
  3: 350,
  4: 750,
};

const BODY_STAT_COST_PARAMS: Readonly<Record<BodyStatKey, { base: number; rate: number }>> = {
  maxHpLv: { base: 80, rate: 1.28 },
  defenseLv: { base: 100, rate: 1.3 },
  spGainLv: { base: 120, rate: 1.32 },
  attackLv: { base: 100, rate: 1.3 },
  castSpeedLv: { base: 120, rate: 1.32 },
};

const SLOT_BREAK_COSTS: readonly number[] = [8000, 35000];
const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_SUB_UPGRADE_KEYS: ReadonlySet<string> = new Set<SpellSubUpgradeKey>([
  'damage',
  'cooldown',
  'range',
  'duration',
  'projectileCount',
  'chainCount',
  'procChance',
  'effectPower',
]);

const objectHasOwnProperty = Object.prototype.hasOwnProperty;

function hasOwn(obj: object, key: string): boolean {
  // ES2017·ES2020 lib 호환 — Object.hasOwn(ES2022) 직접 호출을 피한다.
  return objectHasOwnProperty.call(obj, key);
}

function isValidId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ID_LENGTH &&
    value.trim().length > 0 &&
    !FORBIDDEN_KEYS.has(value)
  );
}

function isSafeIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

function clampInt(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  const floored = Math.floor(value);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

function safeNonNegative(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return value;
}

function safeNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function safeRoundedCost(value: number): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  const rounded = Math.round(value);
  return Number.isSafeInteger(rounded) ? rounded : null;
}

function getSafeSpell(
  spellCatalog: Readonly<Record<string, IGrowthSpellData>>,
  spellId: string,
): IGrowthSpellData | null {
  if (!isValidId(spellId) || !hasOwn(spellCatalog, spellId)) return null;
  return spellCatalog[spellId];
}

/** 도감 압축 구매 가능 여부 판정 결과 */
export type ZoneCompressionPurchaseResult =
  | { ok: true; spCost: number; nextLevel: CompressionLevel }
  | {
      ok: false;
      reason:
        | 'invalid_zone'
        | 'boss_not_cleared'
        | 'already_max'
        | 'insufficient_sp'
        | 'invalid_cost';
    };

/** 마법 해금 가능 여부 판정 결과 */
export type SpellUnlockResult =
  | { ok: true; spCost: number; consumedBookUid: string | null }
  | {
      ok: false;
      reason:
        | 'unknown_spell'
        | 'already_unlocked'
        | 'prev_circle_locked'
        | 'missing_spell_book'
        | 'insufficient_sp';
    };

/**
 * 마법 잔가지의 다음 레벨 SP 비용을 계산한다.
 * @param circle 서클 (1..4)
 * @param currentLv 현재 레벨 (0..4)
 */
export function spellSubUpgradeCost(circle: number, currentLv: number): number | null {
  if (!isSafeIntInRange(circle, 1, 4) || !hasOwn(CIRCLE_SUB_BASE_COST, String(circle))) {
    return null;
  }
  if (!isSafeIntInRange(currentLv, 0, MAX_SPELL_SUB_LV - 1)) return null;
  return safeRoundedCost(CIRCLE_SUB_BASE_COST[circle] * 1.8 ** currentLv);
}

/**
 * 본체 5종 스탯의 다음 레벨 SP 비용을 계산한다. Lv.10..19 구간은 후반 가중치 1.75를 곱한다.
 */
export function bodyStatUpgradeCost(stat: BodyStatKey, currentLv: number): number | null {
  if (!hasOwn(BODY_STAT_COST_PARAMS, stat)) return null;
  if (!isSafeIntInRange(currentLv, 0, MAX_BODY_STAT_LV - 1)) return null;
  const params = BODY_STAT_COST_PARAMS[stat];
  const tierMult = currentLv >= 10 ? 1.75 : 1.0;
  return safeRoundedCost(params.base * params.rate ** currentLv * tierMult);
}

/**
 * 메모라이즈 용량 한계 돌파의 다음 레벨 SP 비용을 계산한다. MVP 구매 상한(Lv.7)을 직접 적용한다.
 */
export function capacityBreakCost(currentLv: number): number | null {
  if (!isSafeIntInRange(currentLv, 0, MVP_MAX_CAPACITY_BREAK_LV - 1)) return null;
  return safeRoundedCost(500 * 1.42 ** currentLv);
}

/**
 * 메모라이즈 슬롯 한계 돌파의 다음 레벨 SP 비용을 계산한다(Lv.0→8,000, Lv.1→35,000).
 */
export function slotBreakCost(currentLv: number): number | null {
  if (!isSafeIntInRange(currentLv, 0, MAX_SLOT_BREAK_LV - 1)) return null;
  return SLOT_BREAK_COSTS[currentLv];
}

/**
 * 구역별 도감 압축의 다음 레벨 SP 비용을 계산한다. 사용자 정의 배열 길이와 무관하게 최대 Lv.3을 강제한다.
 */
export function zoneCompressionCost(
  currentLv: number,
  customCosts?: readonly number[],
): number | null {
  if (!isSafeIntInRange(currentLv, 0, MAX_COMPRESSION_LV - 1)) return null;
  const costs = customCosts ?? DEFAULT_ZONE_COMPRESSION_COSTS;
  if (currentLv >= costs.length) return null;
  const raw = costs[currentLv];
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0) return null;
  return raw;
}

/**
 * 개별 요괴 출현 가중치 강화의 다음 레벨 SP 비용을 계산한다.
 * @param trackIndex 구역 내 구간 인덱스 (0 이상 안전 정수)
 * @param currentLv 현재 레벨 (0..9)
 */
export function enemyWeightUpgradeCost(trackIndex: number, currentLv: number): number | null {
  if (
    typeof trackIndex !== 'number' ||
    !Number.isSafeInteger(trackIndex) ||
    trackIndex < 0 ||
    !isSafeIntInRange(currentLv, 0, MAX_ENEMY_CODEX_LV - 1)
  ) {
    return null;
  }
  const base = 80 + trackIndex * 40;
  if (!Number.isSafeInteger(base)) return null;
  return safeRoundedCost(base * 1.35 ** currentLv);
}

/**
 * 개별 요괴 SP 드랍 강화의 다음 레벨 SP 비용을 계산한다.
 * @param trackIndex 구역 내 구간 인덱스 (0 이상 안전 정수)
 * @param currentLv 현재 레벨 (0..9)
 */
export function enemySpDropUpgradeCost(trackIndex: number, currentLv: number): number | null {
  if (
    typeof trackIndex !== 'number' ||
    !Number.isSafeInteger(trackIndex) ||
    trackIndex < 0 ||
    !isSafeIntInRange(currentLv, 0, MAX_ENEMY_CODEX_LV - 1)
  ) {
    return null;
  }
  const base = 100 + trackIndex * 50;
  if (!Number.isSafeInteger(base)) return null;
  return safeRoundedCost(base * 1.4 ** currentLv);
}

/**
 * 구역 보스 매핑·격파 여부·만렙·SP를 모두 분리 검증해 도감 압축 구매 자격을 판정한다.
 * 유효하지 않은 구역 ID나 미등록 구역은 Lv.0으로 폴백하지 않고 `invalid_zone`으로 즉시 거부한다.
 */
export function canBuyZoneCompression(
  zoneId: string,
  save: Pick<SaveDataV1, 'sp' | 'clearedBossIds' | 'codex'>,
  zoneBossIds: Readonly<Record<string, string>>,
  customCosts?: readonly number[],
): ZoneCompressionPurchaseResult {
  if (
    !isValidId(zoneId) ||
    typeof zoneBossIds !== 'object' ||
    zoneBossIds === null ||
    !hasOwn(zoneBossIds, zoneId)
  ) {
    return { ok: false, reason: 'invalid_zone' };
  }
  const bossId = zoneBossIds[zoneId];
  if (!isValidId(bossId)) {
    return { ok: false, reason: 'invalid_zone' };
  }
  if (save.clearedBossIds.indexOf(bossId) === -1) {
    return { ok: false, reason: 'boss_not_cleared' };
  }
  const currentRaw = hasOwn(save.codex.zoneCompressionLevels, zoneId)
    ? save.codex.zoneCompressionLevels[zoneId]
    : 0;
  const currentLv = clampInt(currentRaw, 0, MAX_COMPRESSION_LV);
  if (currentLv >= MAX_COMPRESSION_LV) {
    return { ok: false, reason: 'already_max' };
  }
  const spCost = zoneCompressionCost(currentLv, customCosts);
  if (spCost === null) {
    return { ok: false, reason: 'invalid_cost' };
  }
  if (!Number.isFinite(save.sp) || save.sp < spCost) {
    return { ok: false, reason: 'insufficient_sp' };
  }
  return { ok: true, spCost, nextLevel: (currentLv + 1) as CompressionLevel };
}

/**
 * 현재 돌파 레벨 기준 메모라이즈 슬롯·용량 상한을 반환한다.
 * 기존 미래 세이브 해석을 보존하기 위해 용량은 스키마 상한(Lv.20 → 125)까지 수용한다.
 */
export function memorizeLimits(
  bodyUpgrades: Pick<IBodyUpgrades, 'capacityBreakLv' | 'slotBreakLv'>,
): {
  maxSlots: number;
  maxCapacity: number;
} {
  const slotLv = clampInt(bodyUpgrades.slotBreakLv, 0, MAX_SLOT_BREAK_LV);
  const capLv = clampInt(bodyUpgrades.capacityBreakLv, 0, MAX_CAPACITY_BREAK_LV);
  return {
    maxSlots: BASE_MEMORIZE_SLOTS + slotLv,
    maxCapacity: BASE_MEMORIZE_CAPACITY + capLv * CAPACITY_PER_BREAK_LV,
  };
}

/**
 * 이전 서클 마법을 1종 이상 해금해 대상 서클 가로 결계가 열려 있는지 판정한다.
 */
export function isCircleUnlocked(
  circle: number,
  unlockedSpellIds: readonly string[],
  spellCatalog: Readonly<Record<string, IGrowthSpellData>>,
): boolean {
  if (!isSafeIntInRange(circle, 1, Number.MAX_SAFE_INTEGER)) return false;
  if (circle === 1) return true;
  const requiredCircle = circle - 1;
  for (let i = 0; i < unlockedSpellIds.length; i++) {
    const spell = getSafeSpell(spellCatalog, unlockedSpellIds[i]);
    if (spell && spell.circle === requiredCircle) return true;
  }
  return false;
}

/**
 * 정식 카탈로그에서 마법을 조회해 서클 결계·마법책 보유·SP 조건을 동시에 검증한다.
 */
export function canUnlockSpell(
  spellId: string,
  save: Pick<SaveDataV1, 'sp' | 'unlockedSpellIds' | 'itemInventory'>,
  spellCatalog: Readonly<Record<string, IGrowthSpellData>>,
): SpellUnlockResult {
  const spell = getSafeSpell(spellCatalog, spellId);
  if (!spell || !Number.isSafeInteger(spell.unlockSpCost) || spell.unlockSpCost < 0) {
    return { ok: false, reason: 'unknown_spell' };
  }
  if (save.unlockedSpellIds.indexOf(spell.id) !== -1) {
    return { ok: false, reason: 'already_unlocked' };
  }
  if (!isCircleUnlocked(spell.circle, save.unlockedSpellIds, spellCatalog)) {
    return { ok: false, reason: 'prev_circle_locked' };
  }
  if (spell.requiredSpellBookId !== undefined) {
    if (!isValidId(spell.requiredSpellBookId)) {
      return { ok: false, reason: 'unknown_spell' };
    }
    let bookUid: string | null = null;
    for (let i = 0; i < save.itemInventory.length; i++) {
      const inst = save.itemInventory[i];
      if (inst.itemKind === 'spell_book' && inst.itemId === spell.requiredSpellBookId) {
        bookUid = inst.uid;
        break;
      }
    }
    if (bookUid === null) {
      return { ok: false, reason: 'missing_spell_book' };
    }
    return { ok: true, spCost: 0, consumedBookUid: bookUid };
  }
  if (!Number.isFinite(save.sp) || save.sp < spell.unlockSpCost) {
    return { ok: false, reason: 'insufficient_sp' };
  }
  return { ok: true, spCost: spell.unlockSpCost, consumedBookUid: null };
}

/**
 * 마법 배열을 SaveLogic 검증용 카탈로그로 변환한다.
 * 불량 항목이 1건이라도 있으면 부분 누락으로 정상 세이브를 손상 오인하지 않도록 전체 실패를 반환한다.
 */
export function buildSaveSpellCatalog(
  spells: readonly IGrowthSpellData[],
): BuildSaveSpellCatalogResult {
  if (!Array.isArray(spells)) {
    return {
      ok: false,
      errorCode: 'invalid_spell_id',
      message: '마법 카탈로그 입력이 배열이 아니다.',
    };
  }
  const out: Record<string, { memorizeCost: number; allowedSubUpgrades: readonly string[] }> = {};
  for (let i = 0; i < spells.length; i++) {
    const spell = spells[i];
    if (typeof spell !== 'object' || spell === null || Array.isArray(spell)) {
      return {
        ok: false,
        errorCode: 'invalid_spell_id',
        message: `마법 항목이 객체가 아니다(index: ${i}).`,
      };
    }
    if (!isValidId(spell.id)) {
      return {
        ok: false,
        errorCode: 'invalid_spell_id',
        message: `유효하지 않은 마법 ID: ${String(spell.id)}`,
      };
    }
    if (hasOwn(out, spell.id)) {
      return {
        ok: false,
        errorCode: 'duplicate_spell_id',
        message: `중복 마법 ID: ${spell.id}`,
      };
    }
    if (!Number.isSafeInteger(spell.memorizeCost) || spell.memorizeCost < 0) {
      return {
        ok: false,
        errorCode: 'invalid_memorize_cost',
        message: `유효하지 않은 메모라이즈 비용(${spell.id}): ${String(spell.memorizeCost)}`,
      };
    }
    // 비배열·누락·빈 배열을 그대로 통과시키면 정상 세이브가 손상(invalid_spell_loadout)으로 오인된다.
    if (!Array.isArray(spell.subUpgrades) || spell.subUpgrades.length === 0) {
      return {
        ok: false,
        errorCode: 'invalid_sub_upgrade',
        message: `유효하지 않거나 비어 있는 잔가지 목록(${spell.id})`,
      };
    }
    const seenSubs = new Set<string>();
    const allowedSubUpgrades: string[] = [];
    for (let j = 0; j < spell.subUpgrades.length; j++) {
      const subKey = spell.subUpgrades[j];
      if (!VALID_SUB_UPGRADE_KEYS.has(subKey) || seenSubs.has(subKey)) {
        return {
          ok: false,
          errorCode: 'invalid_sub_upgrade',
          message: `유효하지 않거나 중복된 잔가지 키(${spell.id}): ${String(subKey)}`,
        };
      }
      seenSubs.add(subKey);
      allowedSubUpgrades.push(subKey);
    }
    out[spell.id] = {
      memorizeCost: spell.memorizeCost,
      allowedSubUpgrades,
    };
  }
  return { ok: true, spells: out };
}

/**
 * 발사체 수 강화에 따른 곱연산 피해 페널티(B1)를 반환한다.
 * `fireball`(B8 중복 제거)처럼 `ignoreProjectilePenalty`가 true면 항상 1을 돌려준다.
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
  spell: Pick<IGrowthSpellData, 'multiHitFollowupRatio'>,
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

/**
 * 시전당 적(`spawnId`) 1회 상태이상 추첨을 기록한다.
 * 이미 기록됐거나 유한 정수가 아니면 false를 반환해 재추첨 폭주를 차단한다.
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
  spell: IGrowthSpellData,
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
 * `flame_pillar`는 즉발 폭발과 바닥 장판 틱 모두에 발사체 페널티(B1)를 적용한다.
 */
export function computeSpellRuntimeStats(
  spell: IGrowthSpellData,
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
  spellCatalog: Readonly<Record<string, IGrowthSpellData>>,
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

/**
 * `double_cast`와 `sages_eye`가 해당 시전에서 발동할 수 있는지 검사한다.
 * 메아리 시전(`isEchoCast === true`)과 보조 분류 마법은 무한 연쇄 방지를 위해 제외한다.
 */
export function canTriggerEchoSupport(
  spell: Pick<IGrowthSpellData, 'category'>,
  isEchoCast: boolean,
): boolean {
  return !isEchoCast && spell.category !== SpellCategory.Support;
}

function shuffleTieRange<T>(
  items: T[],
  start: number,
  endExclusive: number,
  rng: () => number,
): void {
  for (let i = endExclusive - 1; i > start; i--) {
    const raw = rng();
    const u =
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.min(Math.max(raw, 0), 0.999999999999)
        : 0;
    const j = start + Math.floor(u * (i - start + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
}

/**
 * 현자의 눈 쿨다운 감소 예산을 남은 쿨다운 내림차순으로 순차 적용한다.
 * 남은 시간이 같은 동률 구간만 `rng`로 무작위 섞고, 감소 대상이 없으면 내부 쿨다운을 소모하지 않는다.
 */
export function resolveSagesEyeReduction(
  targets: readonly ISagesEyeTarget[],
  triggerSpellId: string,
  budgetPct: number,
  rng: () => number = Math.random,
): ISagesEyeReductionResult {
  let remBudget =
    typeof budgetPct === 'number' && Number.isFinite(budgetPct) ? Math.floor(budgetPct) : 0;
  if (remBudget <= 0) {
    return { reductions: [], consumeInternalCooldown: false };
  }

  const seenIds = new Set<string>();
  const eligible: ISagesEyeTarget[] = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (t.spellId === triggerSpellId) continue;
    if (t.category === SpellCategory.Support) continue;
    if (
      typeof t.remainingSec !== 'number' ||
      !Number.isFinite(t.remainingSec) ||
      t.remainingSec <= 0
    ) {
      continue;
    }
    if (seenIds.has(t.spellId)) continue;
    seenIds.add(t.spellId);
    eligible.push(t);
  }

  if (eligible.length === 0) {
    return { reductions: [], consumeInternalCooldown: false };
  }

  eligible.sort((a, b) => b.remainingSec - a.remainingSec);

  let start = 0;
  while (start < eligible.length) {
    let end = start + 1;
    while (end < eligible.length && eligible[end].remainingSec === eligible[start].remainingSec) {
      end += 1;
    }
    if (end - start > 1) {
      shuffleTieRange(eligible, start, end, rng);
    }
    start = end;
  }

  const reductions: ISagesEyeReduction[] = [];
  for (let i = 0; i < eligible.length && remBudget > 0; i++) {
    const target = eligible[i];
    const applyPct = Math.min(100, remBudget);
    const newRemainingSec = applyPct === 100 ? 0 : (target.remainingSec * (100 - applyPct)) / 100;
    reductions.push({
      spellId: target.spellId,
      appliedPct: applyPct,
      previousRemainingSec: target.remainingSec,
      newRemainingSec,
    });
    remBudget -= applyPct;
  }

  return {
    reductions,
    consumeInternalCooldown: reductions.length > 0,
  };
}

/**
 * 마법 표식 대상을 단일 선형 패스로 선택한다.
 * 우선순위는 클릭 점사 대상 → 보스 본체 → 화면 내 최고 maxHp(동률 시 최소 distanceSq)다.
 */
export function selectArcaneMarkTarget(
  candidates: readonly IArcaneMarkCandidate[],
  focusedTargetId: string | null,
  bossId: string | null,
): string | null {
  let hasFocus = false;
  let hasBoss = false;
  let bestId: string | null = null;
  let bestMaxHp = -1;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.alive || c.inView === false) continue;
    if (typeof c.maxHp !== 'number' || !Number.isFinite(c.maxHp) || c.maxHp <= 0) continue;
    if (typeof c.distanceSq !== 'number' || !Number.isFinite(c.distanceSq) || c.distanceSq < 0) {
      continue;
    }

    if (focusedTargetId !== null && c.id === focusedTargetId) {
      hasFocus = true;
      continue;
    }
    if (bossId !== null && c.id === bossId) {
      hasBoss = true;
    }
    if (c.maxHp > bestMaxHp || (c.maxHp === bestMaxHp && c.distanceSq < bestDistSq)) {
      bestId = c.id;
      bestMaxHp = c.maxHp;
      bestDistSq = c.distanceSq;
    }
  }

  if (hasFocus && focusedTargetId !== null) return focusedTargetId;
  if (hasBoss && bossId !== null) return bossId;
  return bestId;
}

/**
 * 마법 표식이 찍힌 대상의 최종 피해에 증폭 배율을 1회 곱연산 적용한다.
 */
export function applyArcaneMarkDamage(damage: number, markBonus: number): number {
  if (typeof damage !== 'number' || !Number.isFinite(damage) || damage <= 0) return 0;
  return damage * (1 + safeNonNegative(markBonus));
}

/**
 * 본체·장비 방어력에 마나 쉴드 방어력을 활성 여부 기준으로 1회만 합산한다.
 * 실제 피해 차감은 `PlayerDamageLogic.applyDefense(rawDamage, totalDefense)`와 조합한다.
 */
export function computeManaShieldDefense(
  baseAndOtherDefense: number,
  shieldActive: boolean,
  shieldBonus: number,
): number {
  const base = safeNonNegative(baseAndOtherDefense);
  if (!shieldActive) return base;
  return base + safeNonNegative(shieldBonus);
}
