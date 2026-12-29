// 성장·경제·보조 마법 순수 모듈이 공유하는 입력 검증·안전 조회 헬퍼.
// cc 엔진 의존 없이 동작하며 SaveLogic의 식별자 상한과 ES2017·ES2020 lib 호환성을 유지한다.

import type { IGrowthSpellData } from '../../data/GameTypes';
import { MAX_ID_LENGTH } from '../shared/SaveLogic';

/** 구역별 도감 압축 최대 레벨 */
export const MAX_COMPRESSION_LV = 3;

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
const objectHasOwnProperty = Object.prototype.hasOwnProperty;

/**
 * 객체가 해당 키를 직접 소유하는지 확인한다.
 * ES2017·ES2020 lib 호환을 위해 Object.hasOwn(ES2022) 직접 호출을 피한다.
 */
export function hasOwn(obj: object, key: string): boolean {
  return objectHasOwnProperty.call(obj, key);
}

/** 프로토타입 오염 키와 공백·길이 위반을 걸러내는 안전 식별자 검사 */
export function isValidId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ID_LENGTH &&
    value.trim().length > 0 &&
    !FORBIDDEN_KEYS.has(value)
  );
}

/** 값이 `[min, max]` 범위의 안전 정수인지 판정한다. */
export function isSafeIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

/** 숫자를 버림 후 `[min, max]`로 클램핑하며 비유한 값은 `min`으로 되돌린다. */
export function clampInt(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  const floored = Math.floor(value);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

/** 유한한 0 이상 숫자만 통과시키고 그 외 값은 0으로 정규화한다. */
export function safeNonNegative(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return value;
}

/** 유한한 0 이상 정수로 내림 정규화하며 그 외 값은 0을 반환한다. */
export function safeNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

/** 반올림한 비용이 안전 비음수 정수일 때만 반환하고 오버플로·비유한 값은 null로 거부한다. */
export function safeRoundedCost(value: number): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  const rounded = Math.round(value);
  return Number.isSafeInteger(rounded) ? rounded : null;
}

/** 카탈로그에서 유효한 직접 소유 키에 해당하는 마법 정의만 안전하게 조회한다. */
export function getSafeSpell(
  spellCatalog: Readonly<Record<string, IGrowthSpellData>>,
  spellId: string,
): IGrowthSpellData | null {
  if (!isValidId(spellId) || !hasOwn(spellCatalog, spellId)) return null;
  return spellCatalog[spellId];
}
