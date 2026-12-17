// 적 스폰 지점을 카메라 뷰 사각형 "밖"에서 뽑는 순수 로직 — cc import 없이 평면 좌표만 다룬다.
//
// 플레이어와 카메라는 중앙(0, 0)에 고정되어 있고 아레나 벽이 없으므로, 카메라 뷰 사각형 바깥으로
// 여유(margin)만큼 넓힌 직사각형 네 변의 총 둘레에 roll을 직접 매핑해 기각 없이·편향 없이
// 균등 샘플링한다.

import type { Vec2 } from './MovementLogic';

/**
 * 스폰 여유(margin)의 하한(px). "화면 밖"은 여유가 아니라 계약이므로 하한을 강제한다 —
 * 적 최대 충돌 반경(두억시니 40)보다 작으면 적 몸통 절반이 화면 안에서 태어난다.
 */
export const MIN_SPAWN_MARGIN = 40;

/** 스폰 지점을 정하는 데 필요한 카메라 뷰와 여유. */
export interface SpawnField {
  /** 카메라 위치(중앙 고정 시 원점). */
  cam: Vec2;
  /** 카메라 뷰 가로 절반(px) */
  viewHalfW: number;
  /** 카메라 뷰 세로 절반(px) */
  viewHalfH: number;
  /** 스폰 여유(px, 하한 MIN_SPAWN_MARGIN으로 클램프됨) */
  margin: number;
}

/** 매 프레임 스윕이 적 하나를 분류한 결과. */
export type EnemyProximity = 'engaged' | 'inbound' | 'recycle';

/** 뷰 절반 크기를 정규화한다 — 비유한값·음수는 0으로(호출부가 그 프레임 스폰을 보류한다). */
function normSize(v: number): number {
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/**
 * 좌표를 정규화한다 — 비유한 성분은 0으로.
 * NaN 좌표가 새어 나가면 그 적은 재활용 거리 비교도 교전 판정도 전부 false가 돼(모든 NaN 비교가
 * false), 죽지도 닿지도 사라지지도 않으면서 이동 중 상한 슬롯을 영구 점유한다.
 */
function normPoint(p: Vec2): Vec2 {
  return {
    x: Number.isFinite(p.x) ? p.x : 0,
    y: Number.isFinite(p.y) ? p.y : 0,
  };
}

/** 여유를 정규화한다 — 하한(MIN_SPAWN_MARGIN) 미만·비유한값은 하한으로 올린다. */
function normMargin(margin: number): number {
  return Number.isFinite(margin) && margin > MIN_SPAWN_MARGIN ? margin : MIN_SPAWN_MARGIN;
}

/** roll을 [0,1]로 정규화한다 — 비유한값은 0. */
function normRoll(roll: number): number {
  if (!Number.isFinite(roll)) return 0;
  return Math.min(1, Math.max(0, roll));
}

/**
 * 중앙 고정 카메라 기준 스폰 사각형의 모서리 거리(px).
 * 갓 스폰된 적이 모두 교전 반경 안에 들어가도록 유도해 웨이브 압박 상한(maxEnemies)과 맞춘다.
 * @param viewHalfW 카메라 뷰 가로 절반(px)
 * @param viewHalfH 카메라 뷰 세로 절반(px)
 * @param margin 스폰 여유(px, 하한 클램프됨)
 */
export function engagementRadius(viewHalfW: number, viewHalfH: number, margin: number): number {
  const m = normMargin(margin);
  return Math.hypot(normSize(viewHalfW) + m, normSize(viewHalfH) + m);
}

/**
 * 재활용 거리의 안전 하한이 되는 최대 스폰 거리(px).
 * 중앙 고정 뷰에서 유격(`kite`)·돌진(`lunge`) 적이 모서리 스폰 지점 바깥으로 잠깐 밀려나도
 * 즉시 회수되지 않도록 `engagementRadius`보다 넉넉한 대각선(`2 * viewHalf + margin`)을 유지한다.
 * @param viewHalfW 카메라 뷰 가로 절반(px)
 * @param viewHalfH 카메라 뷰 세로 절반(px)
 * @param margin 스폰 여유(px, 하한 클램프됨)
 */
export function maxSpawnDistance(viewHalfW: number, viewHalfH: number, margin: number): number {
  const m = normMargin(margin);
  return Math.hypot(2 * normSize(viewHalfW) + m, 2 * normSize(viewHalfH) + m);
}

/**
 * 재활용 거리를 최대 스폰 거리 위로 클램프한다 — 안 그러면 스폰하자마자 회수되는 루프가 돈다.
 * @param requested 인스펙터에서 준 재활용 거리(px)
 * @param viewHalfW 카메라 뷰 가로 절반(px)
 * @param viewHalfH 카메라 뷰 세로 절반(px)
 * @param margin 스폰 여유(px)
 */
export function clampRecycleDistance(
  requested: number,
  viewHalfW: number,
  viewHalfH: number,
  margin: number,
): number {
  const floor = maxSpawnDistance(viewHalfW, viewHalfH, margin);
  return Number.isFinite(requested) && requested > floor ? requested : floor;
}

/**
 * 스폰 게이트 — 압박 상한(교전 중인 적)과 성능 상한(이동 중인 적)을 모두 만족해야 스폰한다.
 *
 * @param engaged 교전 반경 안에 있는 적 수
 * @param inbound 교전 반경 밖에서 접근 중인 적 수
 * @param maxEngaged 교전 중인 적 상한 (웨이브 스케일링 적용된 maxEnemies)
 * @param maxInbound 이동 중인 적 상한
 * @returns 두 상한 모두 여유가 있으면 true. 비정상 상한(NaN·음수)은 폭주 대신 보류(false).
 */
export function canSpawn(
  engaged: number,
  inbound: number,
  maxEngaged: number,
  maxInbound: number,
): boolean {
  return engaged < maxEngaged && inbound < maxInbound;
}

/**
 * 매 프레임 스윕이 적 하나를 분류한다 — 회수 대상인가, 교전 중인가, 접근 중인가.
 *
 * 거리가 비유한값(NaN·무한대)이면 **회수**한다. 순진하게 비교하면 NaN은 모든 비교가 false라
 * "회수도 안 되고 교전도 아닌" inbound로 빠져 상한 슬롯을 영원히 점유한다 — 죽지도 닿지도
 * 사라지지도 않는 유령 적이 된다. 명시적으로 회수로 몰아 스스로 청소되게 한다.
 *
 * @param distSq 플레이어까지의 제곱 거리 (sqrt를 아끼려고 제곱으로 받는다)
 * @param engageSq 교전 반경의 제곱
 * @param recycleSq 재활용 거리의 제곱
 */
export function classifyByDistance(
  distSq: number,
  engageSq: number,
  recycleSq: number,
): EnemyProximity {
  if (!Number.isFinite(distSq)) return 'recycle';
  if (distSq > recycleSq) return 'recycle';
  return distSq <= engageSq ? 'engaged' : 'inbound';
}

/**
 * 카메라 뷰 사각형 바깥 네 변 위에서 스폰 지점을 균등 추출한다.
 *
 * 네 변 길이의 총합(`4 * (hw + hh)`)에 `roll`을 순차 매핑해 선분 배열을 만들지 않고 O(1)에 계산한다.
 * `m >= MIN_SPAWN_MARGIN(40)`이므로 둘레는 항상 양수이며, 반환점은 항상 유한 좌표이고
 * 카메라에서 `|p.x - cam.x| >= viewHalfW + m` 또는 `|p.y - cam.y| >= viewHalfH + m`를 만족한다.
 *
 * @param field 카메라 위치·뷰 절반·스폰 여유
 * @param roll [0,1] 난수 (테스트 결정성을 위해 주입 — 호출부가 Math.random()을 넘긴다)
 */
export function offViewSpawnPoint(field: SpawnField, roll: number): Vec2 {
  const cam = normPoint(field.cam);
  const m = normMargin(field.margin);
  const hw = normSize(field.viewHalfW) + m;
  const hh = normSize(field.viewHalfH) + m;

  const vLen = 2 * hh;
  const hLen = 2 * hw;
  const total = 2 * (vLen + hLen);
  let t = normRoll(roll) * total;

  // 좌변
  if (t <= vLen) return { x: cam.x - hw, y: cam.y - hh + t };
  t -= vLen;
  // 우변
  if (t <= vLen) return { x: cam.x + hw, y: cam.y - hh + t };
  t -= vLen;
  // 하변
  if (t <= hLen) return { x: cam.x - hw + t, y: cam.y - hh };
  t -= hLen;
  // 상변 (roll=1의 부동소수 오차로 hLen을 미세하게 넘지 않게 클램프)
  return { x: cam.x - hw + Math.min(t, hLen), y: cam.y + hh };
}

/**
 * 좌표가 현재 카메라 뷰 바깥 여유 범위를 벗어났는지 판정한다(객체 할당 없음).
 *
 * 발사 시점 캐시 대신 매 프레임 최신 카메라 뷰 크기를 받아 판정하므로, 비행 중 창을 넓히거나
 * `VfxLab` 비교판에서 `orthoHeight`가 커져도 화면 안 발사체가 옛 한계에 갇혀 조기 소멸하지 않는다.
 * 또한 좁은 세로 창 등에서 경계 바깥에서 발사되어 뷰 안쪽을 향해 들어오는 진입 탄은 유지하고,
 * 경계 바깥으로 멀어지거나 경계에 평행·정지한 탄만 회수한다.
 *
 * @param x 대상 x 좌표(px)
 * @param y 대상 y 좌표(px)
 * @param dirX 이동 방향 x 성분 (양수면 +x 진행, 0이면 경계 밖 즉시 회수)
 * @param dirY 이동 방향 y 성분 (양수면 +y 진행, 0이면 경계 밖 즉시 회수)
 * @param viewHalfW 카메라 뷰 가로 절반(px, 0 이하·비유한이면 폴백)
 * @param viewHalfH 카메라 뷰 세로 절반(px, 0 이하·비유한이면 폴백)
 * @param fallbackW 카메라 부재 시 폴백 화면 전체 너비(px)
 * @param fallbackH 카메라 부재 시 폴백 화면 전체 높이(px)
 * @param margin 화면 밖 여유(px)
 * @param defaultHalf 카메라·화면 크기 모두 비정상일 때 쓰는 기본 절반 한계(px)
 */
export function isOutsideViewBounds(
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  viewHalfW: number,
  viewHalfH: number,
  fallbackW: number,
  fallbackH: number,
  margin: number,
  defaultHalf: number,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  let limitW = defaultHalf;
  let limitH = defaultHalf;
  if (Number.isFinite(viewHalfW) && Number.isFinite(viewHalfH) && viewHalfW > 0 && viewHalfH > 0) {
    limitW = viewHalfW + margin;
    limitH = viewHalfH + margin;
  } else if (
    Number.isFinite(fallbackW) &&
    Number.isFinite(fallbackH) &&
    fallbackW > 0 &&
    fallbackH > 0
  ) {
    limitW = fallbackW / 2 + margin;
    limitH = fallbackH / 2 + margin;
  }
  const dx = Number.isFinite(dirX) ? dirX : 0;
  const dy = Number.isFinite(dirY) ? dirY : 0;
  const outX = (x > limitW && dx >= 0) || (x < -limitW && dx <= 0);
  const outY = (y > limitH && dy >= 0) || (y < -limitH && dy <= 0);
  return outX || outY;
}
