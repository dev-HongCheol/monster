// SP 경제 비용, 도감 압축 구매 자격, 메모라이즈 상한, 서클 해금 및 세이브 카탈로그 어댑터 순수 모듈.
// cc 엔진 의존 없이 동작하며 SaveLogic 상수·검증 경계를 그대로 재사용한다.

import type {
  BodyStatKey,
  BuildSaveSpellCatalogResult,
  CompressionLevel,
  IBodyUpgrades,
  IGrowthSpellData,
  SaveDataV1,
  SpellSubUpgradeKey,
} from '../../data/GameTypes';
import {
  BASE_MEMORIZE_CAPACITY,
  BASE_MEMORIZE_SLOTS,
  CAPACITY_PER_BREAK_LV,
  MAX_BODY_STAT_LV,
  MAX_CAPACITY_BREAK_LV,
  MAX_ENEMY_CODEX_LV,
  MAX_SLOT_BREAK_LV,
  MAX_SPELL_SUB_LV,
  MVP_MAX_CAPACITY_BREAK_LV,
} from '../shared/SaveLogic';
import {
  clampInt,
  getSafeSpell,
  hasOwn,
  isSafeIntInRange,
  isValidId,
  MAX_COMPRESSION_LV,
  safeRoundedCost,
} from './GrowthValidationLogic';

/** 구역별 도감 압축 기본 SP 비용 (Lv.0→1, 1→2, 2→3) */
export const DEFAULT_ZONE_COMPRESSION_COSTS: readonly number[] = [600, 1800, 4500];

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
        message: `유효하지 않은 마법 ID(index: ${i})`,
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
        message: `유효하지 않은 메모라이즈 비용(${spell.id})`,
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
          message: `유효하지 않거나 중복된 잔가지 키(${spell.id}, index: ${j})`,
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
