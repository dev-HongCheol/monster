import { type ISpellData, SpellPattern } from '../../data/GameTypes';
import { fanDirections } from '../combat/FireGeometry';

/** count>=2일 때 적용하는 기본 총 부채꼴 각도(deg). 마법별 spreadAngleDeg로 덮어쓸 수 있다. */
export const DEFAULT_SPREAD_ANGLE_DEG = 10;

/**
 * 한 발의 발사 사양 — cc 비의존(숫자만).
 * 방향은 단위벡터다(입력 aim이 단위벡터라는 가정 하에 회전으로 생성).
 */
export interface ShotSpec {
  /** 단위 방향 x */
  dirX: number;
  /** 단위 방향 y */
  dirY: number;
  /** 발사체 이동 속도 (units/sec) */
  speed: number;
  /** 1발 데미지(전역 강화는 caster가 곱) */
  damage: number;
  /** 발사체 충돌 반경 */
  radius: number;
}

/** 발사 컨텍스트 — 조준 단위벡터 + 유효 발사체 수 */
export interface FireContext {
  /** 조준 단위 방향 x */
  aimX: number;
  /** 조준 단위 방향 y */
  aimY: number;
  /** 유효 발사체 수(기본 + 강화 보너스). caster가 해석해 전달. <=0이면 1로 클램프 */
  count: number;
}

/**
 * 현재 전투 런타임에 실제 시전·충돌 경로가 구현된 마법 패턴인지 반환한다.
 * 미구현 패턴(관통·이동 구체·광선·낙하·폭풍·연쇄·보조)은 시전과 쿨다운 소모를 막기 위한 단일 기준이다.
 */
export function isImplementedSpellPattern(pattern: SpellPattern): boolean {
  return (
    pattern === SpellPattern.Directional ||
    pattern === SpellPattern.Nova ||
    pattern === SpellPattern.Orbit
  );
}

/**
 * 마법 + 컨텍스트로 이번 발사의 ShotSpec 목록을 만든다 (순수, cc 비의존).
 *
 * - `Directional`: count=1이면 aim 직선 1발, count>=2이면 aim 중심 부채꼴로 균등 분포.
 *   홀수는 중앙 발사체가 정확히 aim, 짝수는 중앙 없이 ± 대칭.
 * - `Nova`/`Orbit`와 미구현 패턴 7종(`Pierce`·`MovingOrb`·`Beam`·`TargetedDrop`·`StormZone`·
 *   `Chain`·`SupportPassive`)은 빈 배열을 반환해 잘못된 직선 탄환 발사를 막는다.
 * - 미지정/미지 pattern은 Directional로 폴백(데이터 누락 시 크래시 방지).
 * - aim은 단위벡터 가정(영벡터 가드는 호출자 SpellCaster 책임).
 *
 * @param spell 마법 데이터 (속도/데미지/반경/패턴/부채꼴 각도 출처)
 * @param ctx 조준 방향 + 유효 발사체 수
 * @returns 생성할 발사체별 ShotSpec 목록
 */
export function buildFirePlan(spell: ISpellData, ctx: FireContext): ShotSpec[] {
  switch (spell.pattern) {
    case SpellPattern.Directional:
      return directionalPlan(spell, ctx);
    case SpellPattern.Nova:
    case SpellPattern.Orbit:
    // 미구현 패턴 7종은 default 폴백(직선 탄환)으로 흘러가지 않도록 명시 차단한다.
    case SpellPattern.Pierce:
    case SpellPattern.MovingOrb:
    case SpellPattern.Beam:
    case SpellPattern.TargetedDrop:
    case SpellPattern.StormZone:
    case SpellPattern.Chain:
    case SpellPattern.SupportPassive:
      return [];
    default:
      // 미지정/미지 패턴은 Directional로 폴백(데이터 누락 시 크래시 방지)
      return directionalPlan(spell, ctx);
  }
}

/** 방향성 부채꼴 발사 계획. */
function directionalPlan(spell: ISpellData, ctx: FireContext): ShotSpec[] {
  const totalDeg = spell.spreadAngleDeg ?? DEFAULT_SPREAD_ANGLE_DEG;
  // 부채꼴 각도 분포·count 클램프(NaN/음수→1)는 FireGeometry.fanDirections로 추출해 마법·적이
  // 공유한다. directionalPlan은 방향마다 마법 속도·데미지·반경을 입혀 ShotSpec으로 조립만 한다.
  return fanDirections(ctx.aimX, ctx.aimY, ctx.count, totalDeg).map(([dirX, dirY]) => ({
    dirX,
    dirY,
    speed: spell.projectileSpeed ?? 0,
    damage: spell.damage,
    radius: spell.projectileRadius ?? 0,
  }));
}
