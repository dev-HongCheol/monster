import type { SpellSubUpgradeKey } from '../../data/GameTypes';
import { MAX_BODY_STAT_LV, MAX_SPELL_SUB_LV } from '../shared/SaveLogic';

/**
 * 디버그 강화 시드 파일(`data/debug-enhancements.json`)의 원시 형태 — 모든 필드 선택.
 * 로비·세이브 없이 잔가지(Lv.0..5)와 본체(공격/시전속도 Lv.0..20) 레벨을 미리 적용해
 * 마법의 레벨별 동작을 점검하는 DEV·실험실 전용 도구다.
 */
export interface IDebugEnhancementSeed {
  /** 마법 잔가지 레벨: spellId → (잔가지 키 → 레벨 0..5) */
  spellSubLevels?: Record<string, Record<string, number>>;
  /** 본체 전역 공격력 레벨 (0..20) */
  attackLv?: number;
  /** 본체 시전 속도 레벨 (0..20) */
  castSpeedLv?: number;
}

/** 정규화된 마법 잔가지 시드 1건 — 레벨 1..MAX_SPELL_SUB_LV. */
export interface DebugSubLevelOp {
  spellId: string;
  key: SpellSubUpgradeKey;
  level: number;
}

/** 시드 파싱 결과 — 잔가지 목록 + 본체 공격/시전속도 레벨. */
export interface DebugSeedOps {
  subLevels: DebugSubLevelOp[];
  attackLv: number;
  castSpeedLv: number;
}

const SUB_KEY_VALUES = new Set<string>([
  'damage',
  'cooldown',
  'range',
  'duration',
  'projectileCount',
  'chainCount',
  'procChance',
  'effectPower',
]);

const FORBIDDEN_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

/** 안전한 식별자 키인지 확인한다(프로토타입 오염 키 차단). */
function isSafeKey(key: string): boolean {
  return key.length > 0 && !FORBIDDEN_KEYS.has(key);
}

/** 레벨을 0..max 정수로 클램프한다. 비수치는 0. */
function clampLevel(n: unknown, max: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.floor(n)));
}

/** 잔가지 테이블을 정규화된 op 목록으로 펼친다. 금지 키·미지 키·레벨 0 이하는 제외한다. */
function collectSubLevels(
  table: Record<string, Record<string, number>> | undefined,
): DebugSubLevelOp[] {
  const out: DebugSubLevelOp[] = [];
  if (!table || typeof table !== 'object') return out;
  for (const [spellId, subs] of Object.entries(table)) {
    if (!isSafeKey(spellId) || !subs || typeof subs !== 'object') continue;
    for (const [subKey, rawLevel] of Object.entries(subs)) {
      if (!isSafeKey(subKey) || !SUB_KEY_VALUES.has(subKey)) continue;
      const level = clampLevel(rawLevel, MAX_SPELL_SUB_LV);
      if (level <= 0) continue;
      out.push({ spellId, key: subKey as SpellSubUpgradeKey, level });
    }
  }
  return out;
}

/**
 * 디버그 시드 원시 객체를 적용 가능한 op 목록으로 정규화한다 — 순수 함수(cc import 없음).
 * 알 수 없는 잔가지 키·프로토타입 오염 키·비수치 값·범위 밖 레벨을 방어적으로 걸러낸다.
 * 레벨 0은 "시드하지 않음"으로 취급해 op을 만들지 않는다.
 * @param raw 시드 파일 JSON(부분/누락 가능). null/undefined면 빈 ops.
 */
export function parseDebugEnhancementSeed(
  raw: IDebugEnhancementSeed | null | undefined,
): DebugSeedOps {
  if (!raw || typeof raw !== 'object') {
    return { subLevels: [], attackLv: 0, castSpeedLv: 0 };
  }
  return {
    subLevels: collectSubLevels(raw.spellSubLevels),
    attackLv: clampLevel(raw.attackLv, MAX_BODY_STAT_LV),
    castSpeedLv: clampLevel(raw.castSpeedLv, MAX_BODY_STAT_LV),
  };
}
