// 적 이동 알고리즘의 순수 로직 (적 시스템 §3). cc import 없이 평면 좌표·시간·수치만 다뤄
// 결정적으로 테스트한다. 가변 상태(돌진 상태·타이머·잠금 방향·지그재그 위상)는 EnemyController가
// 보관하고, 이 모듈은 그 상태를 받아 다음 값을 계산하는 순수 함수만 제공한다.

/** 평면 2D 벡터 (cc.Vec3을 logic 경계 밖으로 넘기지 않기 위한 경량 타입). */
export interface Vec2 {
  x: number;
  y: number;
}

/**
 * 플레이어 오프셋 원형 피격·외곽 정지 경계.
 * 호출부가 이미 오프셋(Cocos `player.y + hurtboxOffsetY`)을 적용한 월드 중심을 넘기므로,
 * 이 모듈은 Cocos 좌표계 부호 규칙이나 플레이어 데이터 스키마에 의존하지 않는다.
 */
export interface HurtboxCircle {
  centerX: number;
  centerY: number;
  radius: number;
}

/**
 * 외곽 정지 시 플레이어 원과 적 원 사이에 의도적으로 남기는 최소 겹침 여유(px).
 * `HitboxLogic.circleIntersectsCircle`은 제곱거리 `< (R + r)²`일 때만 겹침(true)으로 보므로,
 * `stopDist = R + r - overlapPx`에서 멈추면 부동소수점 반올림과 무관하게 접촉 피해가 항상 발동한다.
 */
export const PLAYER_CONTACT_OVERLAP_PX = 2;

/** 경계 교점 착지 직후 부동소수점 1 ULP 잔차로 다음 프레임에 재이동하지 않도록 두는 정지 허용 오차(px). */
const STOP_BOUNDARY_EPS = 1e-4;

/** 돌진(lunge) 상태기계의 상태 (적 시스템 §3 — 추격→윈드업→돌진→쿨다운). */
export enum LungeState {
  /** 평소 추격. 사거리 안에 들면 윈드업으로. */
  Chase,
  /** 돌진 직전 멈칫(텔레그래프). 진입 시 방향을 잠근다. */
  Windup,
  /** 잠근 방향으로 등속 돌진. */
  Lunge,
  /** 돌진 후 재돌진 금지 쿨다운(추격은 함). */
  Cooldown,
}

/** 돌진 이동 파라미터 (enemies.json moveParams의 lunge 필드). */
export interface LungeParams {
  /** 돌진 발동 거리(px) */
  lungeRange: number;
  /** 윈드업(텔레그래프) 시간(sec) */
  lungeWindup: number;
  /** 돌진 중 속도(px/sec, 등속) */
  lungeSpeed: number;
  /** 돌진 지속 시간(sec) */
  lungeDuration: number;
  /** 돌진 후 쿨다운(sec) */
  lungeCooldown: number;
}

/** `tickLunge` 결과 — 다음 상태·잔여 타이머, 그리고 Windup 진입 에지에서만 잠금 방향. */
export interface LungeTickResult {
  state: LungeState;
  timer: number;
  /** Chase→Windup 진입 프레임에만 non-null (그 외엔 생략 → 컨트롤러가 최초값 유지). */
  lockDir?: Vec2;
}

/** 벡터를 단위 벡터로. 길이 0이면 영벡터(NaN 방지). */
function normalize(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

/**
 * 지그재그 진행 방향(단위 벡터)을 계산한다. 플레이어로 향하는 방향에 그 수직(90° CCW) 성분을
 * 사인파로 더해 좌우로 흔든다.
 * @param toPlayer 적→플레이어 벡터
 * @param elapsedSec 지그재그 위상 누적 시간(sec)
 * @param amplitude 좌우 흔들림 세기(전진 대비 수직 가중). 0이면 순수 추격.
 * @param period 1주기 시간(sec). 0 이하면 분모 0(NaN)이라 추격 방향으로 폴백.
 */
export function zigzagDirection(
  toPlayer: Vec2,
  elapsedSec: number,
  amplitude: number,
  period: number,
): Vec2 {
  const fwd = normalize(toPlayer);
  // 플레이어가 적 위에 정확히 겹치면 방향이 없다 — 영벡터를 돌려 컨트롤러가 이동을 건너뛴다.
  if (fwd.x === 0 && fwd.y === 0) return { x: 0, y: 0 };
  // period 0 이하면 sin(2π·t/0)=NaN이 새므로 흔들림 없이 추격한다.
  if (period <= 0) return fwd;
  const phase = Math.sin((2 * Math.PI * elapsedSec) / period);
  // perp = fwd를 90° CCW 회전 (-fy, fx). 좌/우 부호를 여기 한 곳에 고정한다(chirality).
  const offset = amplitude * phase;
  return normalize({ x: fwd.x - fwd.y * offset, y: fwd.y + fwd.x * offset });
}

/**
 * 돌진 상태기계를 한 틱 전진시킨다. `canAct`가 false(정지·빙결)면 FSM 전체를 동결한다 —
 * 타이머도 멈춰, 정지당한 돌진이 거리 0으로 만료돼 텔레그래프가 헛치는 것을 막는다.
 * @param state 현재 상태
 * @param timer 현재 상태의 잔여 타이머(sec)
 * @param toPlayer 적→플레이어 벡터(거리·잠금 방향 산출)
 * @param canAct 행동 가능 여부(정지·빙결이면 false → 전체 동결)
 * @param params 돌진 파라미터
 * @param dt 프레임 경과 시간(sec)
 * @returns 다음 상태·타이머(+Windup 진입 시 잠금 방향)
 */
export function tickLunge(
  state: LungeState,
  timer: number,
  toPlayer: Vec2,
  canAct: boolean,
  params: LungeParams,
  dt: number,
): LungeTickResult {
  if (!canAct) return { state, timer };
  switch (state) {
    case LungeState.Chase: {
      const dist = Math.hypot(toPlayer.x, toPlayer.y);
      // dist>0 가드: 정확히 겹치면(영벡터) 방향을 잠글 수 없어 윈드업을 건너뛴다.
      if (dist > 0 && dist <= params.lungeRange) {
        return {
          state: LungeState.Windup,
          timer: params.lungeWindup,
          lockDir: normalize(toPlayer),
        };
      }
      return { state: LungeState.Chase, timer: 0 };
    }
    case LungeState.Windup: {
      const t = timer - dt;
      // 윈드업이 끝나면 사거리와 무관하게 돌진을 수행한다(텔레그래프 약속 — 커밋).
      if (t <= 0) return { state: LungeState.Lunge, timer: params.lungeDuration };
      return { state: LungeState.Windup, timer: t };
    }
    case LungeState.Lunge: {
      const t = timer - dt;
      if (t <= 0) return { state: LungeState.Cooldown, timer: params.lungeCooldown };
      return { state: LungeState.Lunge, timer: t };
    }
    default: {
      // Cooldown: 사거리 안에 있어도 재돌진하지 않고, 타이머 소진 후에만 Chase로(재돌진 가능).
      const t = timer - dt;
      if (t <= 0) return { state: LungeState.Chase, timer: 0 };
      return { state: LungeState.Cooldown, timer: t };
    }
  }
}

/**
 * 돌진 상태별 이동 방향(단위 벡터)을 돌려준다. 컨트롤러가 여기에 속도·dt를 곱해 이동한다.
 * @param state 현재 돌진 상태
 * @param lockedDir 윈드업에서 잠근 돌진 방향(Lunge에서 사용)
 * @param toPlayer 적→플레이어 벡터(Chase·Cooldown 추격 방향)
 */
export function lungeMovement(state: LungeState, lockedDir: Vec2, toPlayer: Vec2): Vec2 {
  switch (state) {
    case LungeState.Lunge:
      return lockedDir;
    case LungeState.Windup:
      return { x: 0, y: 0 };
    default:
      return normalize(toPlayer);
  }
}

/**
 * 유격(kite) 이동 방향(단위 벡터)을 계산한다 (적 시스템 §3). 적→플레이어 거리로 분기해 선호
 * 사거리를 유지한다 — `preferredRange + band`보다 멀면 접근, `preferredRange − band`보다
 * 가까우면 후퇴, 그 사이 데드존이면 영벡터(정지)를 돌려 경계에서 접근↔후퇴가 매 프레임 뒤집히는
 * 떨림을 막는다(히스테리시스).
 * @param toPlayer 적→플레이어 벡터
 * @param preferredRange 유지하려는 선호 사거리(px). 0 이하면 추격 폴백(항상 접근).
 * @param band 데드존 절반 폭(px). 클수록 무반응 구간이 넓어져 떨림이 줄지만 반응이 둔해진다.
 */
export function kiteDirection(toPlayer: Vec2, preferredRange: number, band: number): Vec2 {
  const dist = Math.hypot(toPlayer.x, toPlayer.y);
  // 겹침(거리 0)이면 방향이 없다 — 영벡터(NaN 방지).
  if (dist === 0) return { x: 0, y: 0 };
  const toward = normalize(toPlayer);
  // preferredRange<=0이면 선호 사거리 개념이 없다 — 항상 접근(추격 폴백).
  if (preferredRange <= 0) return toward;
  if (dist > preferredRange + band) return toward; // 너무 멀다 → 접근
  if (dist < preferredRange - band) return { x: -toward.x, y: -toward.y }; // 너무 가깝다 → 후퇴
  return { x: 0, y: 0 }; // 데드존 → 정지(떨림 0)
}

/**
 * 윈드업 텔레그래프 강도(0→1)를 계산한다 — 윈드업이 진행될수록 1에 가까워지는 램프.
 * @param elapsedSec 윈드업 경과 시간(sec)
 * @param windupSec 윈드업 총 시간(sec). 0 이하면 즉시 1(완전 텔레그래프).
 */
export function windupBlend(elapsedSec: number, windupSec: number): number {
  if (windupSec <= 0) return 1;
  return Math.min(1, Math.max(0, elapsedSec / windupSec));
}

/**
 * `current`에서 `target`을 향해 최대 `maxStep`만큼 이동한 좌표를 반환한다.
 * 남은 거리가 `maxStep` 이하이면 `target` 좌표를 그대로 반환해 오버슈트와 부동소수점 반올림으로 인한
 * 미세 재이동 진동을 차단한다. `maxStep`이 0 이하이거나 좌표·스텝에 비유한 값이 섞이면 `current`를
 * 복사해 돌려준다.
 * @param current 현재 평면 좌표
 * @param target 목표 평면 좌표
 * @param maxStep 이번 프레임 최대 이동 거리 (px)
 */
export function stepToward(current: Vec2, target: Vec2, maxStep: number): Vec2 {
  if (
    !Number.isFinite(maxStep) ||
    maxStep <= 0 ||
    !Number.isFinite(current.x) ||
    !Number.isFinite(current.y) ||
    !Number.isFinite(target.x) ||
    !Number.isFinite(target.y)
  ) {
    return { x: current.x, y: current.y };
  }
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const dist = Math.hypot(dx, dy);
  // 덧셈(current + delta) 대신 target을 그대로 돌려줘야 1 ULP 잔차로 다음 프레임에 재이동하지 않는다.
  if (dist === 0 || maxStep >= dist) {
    return { x: target.x, y: target.y };
  }
  const ratio = maxStep / dist;
  return { x: current.x + dx * ratio, y: current.y + dy * ratio };
}

/**
 * 플레이어 피격 원과 적 충돌 원 사이의 외곽 정지 중심 거리를 반환한다(단일 진실).
 * 인자 중 비유한 값이 있으면 0을 반환하고, 음수 반지름·겹침값은 각각 0으로 클램프한다.
 * @param hurtboxRadius 플레이어 피격 원 반지름(px)
 * @param enemyRadius 적 충돌 원 반지름(px)
 * @param overlapPx 접촉 피해 성립용 최소 침투 여유(px, 기본값 `PLAYER_CONTACT_OVERLAP_PX`)
 */
export function playerStopDistance(
  hurtboxRadius: number,
  enemyRadius: number,
  overlapPx: number = PLAYER_CONTACT_OVERLAP_PX,
): number {
  if (
    !Number.isFinite(hurtboxRadius) ||
    !Number.isFinite(enemyRadius) ||
    !Number.isFinite(overlapPx)
  ) {
    return 0;
  }
  return Math.max(
    0,
    Math.max(0, hurtboxRadius) + Math.max(0, enemyRadius) - Math.max(0, overlapPx),
  );
}

/**
 * 플레이어 외곽 정지 원 안으로 파고든 좌표를 원 테두리 바깥으로 밀어낸다.
 * 후속 적↔적 분리 연산 직후 재클램프에서도 그대로 호출할 공용 순수 함수다.
 * 정중앙(거리 0)에 겹친 경우에는 +x 방향으로 결정적 폴백한다.
 * @param pos 검사할 적 평면 좌표
 * @param circle 플레이어 오프셋 원형 피격 경계
 * @param enemyRadius 적 충돌 원 반지름(px)
 * @param overlapPx 접촉 피해 성립용 최소 침투 여유(px)
 */
export function clampOutsidePlayerCircle(
  pos: Vec2,
  circle: HurtboxCircle,
  enemyRadius: number,
  overlapPx: number = PLAYER_CONTACT_OVERLAP_PX,
): Vec2 {
  if (
    !Number.isFinite(pos.x) ||
    !Number.isFinite(pos.y) ||
    !Number.isFinite(circle.centerX) ||
    !Number.isFinite(circle.centerY) ||
    !Number.isFinite(circle.radius) ||
    !Number.isFinite(enemyRadius) ||
    !Number.isFinite(overlapPx)
  ) {
    return { x: pos.x, y: pos.y };
  }
  const stopDist = playerStopDistance(circle.radius, enemyRadius, overlapPx);
  const dx = pos.x - circle.centerX;
  const dy = pos.y - circle.centerY;
  const dist = Math.hypot(dx, dy);
  if (stopDist === 0 || dist >= stopDist) {
    return { x: pos.x, y: pos.y };
  }
  if (dist === 0) {
    return { x: circle.centerX + stopDist, y: circle.centerY };
  }
  return {
    x: circle.centerX + (dx / dist) * stopDist,
    y: circle.centerY + (dy / dist) * stopDist,
  };
}

/**
 * `current`에서 `dir` 방향으로 최대 `maxStep`만큼 전진하되, 플레이어 오프셋 원의 외곽 정지
 * 경계(`stopDist`)에 닿으면 최초 진입 교점에서 즉시 정지시킨다.
 * 이미 경계 위/안(`curDist <= stopDist + STOP_BOUNDARY_EPS`)이면 제자리를 반환해 도착 후
 * 원 둘레 미끄러짐·미세 진동·불필요한 `setPosition`을 차단하며, 프레임 드롭으로 `maxStep`이 커도
 * 선분 대 원(Ray-Circle) 해석 교차로 반대편 관통(tunneling)을 막는다.
 * @param current 현재 적 평면 좌표
 * @param dir 희망 이동 방향(비정규화 허용, 영벡터면 정지)
 * @param maxStep 이번 프레임 최대 이동 거리(px)
 * @param circle 플레이어 오프셋 원형 피격 경계
 * @param enemyRadius 적 충돌 원 반지름(px)
 * @param overlapPx 접촉 피해 성립용 최소 침투 여유(px)
 */
export function stepOutsidePlayerCircle(
  current: Vec2,
  dir: Vec2,
  maxStep: number,
  circle: HurtboxCircle,
  enemyRadius: number,
  overlapPx: number = PLAYER_CONTACT_OVERLAP_PX,
): Vec2 {
  if (
    !Number.isFinite(current.x) ||
    !Number.isFinite(current.y) ||
    !Number.isFinite(dir.x) ||
    !Number.isFinite(dir.y) ||
    !Number.isFinite(maxStep) ||
    !Number.isFinite(circle.centerX) ||
    !Number.isFinite(circle.centerY) ||
    !Number.isFinite(circle.radius) ||
    !Number.isFinite(enemyRadius) ||
    !Number.isFinite(overlapPx) ||
    maxStep <= 0
  ) {
    return { x: current.x, y: current.y };
  }
  const dirLen = Math.hypot(dir.x, dir.y);
  if (dirLen === 0) {
    return { x: current.x, y: current.y };
  }
  const stopDist = playerStopDistance(circle.radius, enemyRadius, overlapPx);
  const fx = current.x - circle.centerX;
  const fy = current.y - circle.centerY;
  const curDist = Math.hypot(fx, fy);
  if (curDist <= stopDist + STOP_BOUNDARY_EPS) {
    return { x: current.x, y: current.y };
  }

  const dx = (dir.x / dirLen) * maxStep;
  const dy = (dir.y / dirLen) * maxStep;
  const candidate: Vec2 = { x: current.x + dx, y: current.y + dy };
  const halfB = fx * dx + fy * dy;
  // 원에서 멀어지거나 접선 바깥으로 향하는 이동은 경계를 새로 진입하지 않는다.
  if (halfB >= 0) {
    return candidate;
  }

  const a = dx * dx + dy * dy;
  if (stopDist === 0) {
    const tClosest = Math.min(1, Math.max(0, -halfB / a));
    const cx = fx + dx * tClosest;
    const cy = fy + dy * tClosest;
    if (Math.hypot(cx, cy) <= STOP_BOUNDARY_EPS) {
      return { x: circle.centerX, y: circle.centerY };
    }
    return candidate;
  }

  const c = fx * fx + fy * fy - stopDist * stopDist;
  const halfDisc = halfB * halfB - a * c;
  if (halfDisc < 0) {
    return candidate;
  }
  const tHit = (-halfB - Math.sqrt(halfDisc)) / a;
  if (tHit <= 1) {
    return { x: current.x + dx * tHit, y: current.y + dy * tHit };
  }
  return candidate;
}
