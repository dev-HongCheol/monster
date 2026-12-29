// 보조 마법 4종(double_cast·sages_eye·arcane_mark·mana_shield)의 안전 가드 순수 모듈.
// cc 엔진 의존 없이 동작하며 메아리 무한 연쇄 차단·예산 분배·표식 우선순위·방어력 합산을 담당한다.

import {
  type IArcaneMarkCandidate,
  type IGrowthSpellData,
  type ISagesEyeReduction,
  type ISagesEyeReductionResult,
  type ISagesEyeTarget,
  SpellCategory,
} from '../../data/GameTypes';
import { safeNonNegative } from './GrowthValidationLogic';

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
