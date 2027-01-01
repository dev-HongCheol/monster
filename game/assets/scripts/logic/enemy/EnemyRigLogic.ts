/**
 * 핵심 적 7종(처녀귀신·두억시니·달걀귀신·도깨비·불가사리·구미호·재차의)의
 * 시각 리그 포즈와 방향을 계산하는 순수 모듈 (cc 비의존).
 *
 * - 입력과 출력 모두 로컬 우향(facing = +1) 기준이며, 위치는 Cocos +Y 위쪽,
 *   회전은 Cocos 반시계 방향(CCW) eulerAngles.z 단위(deg)로 반환한다.
 * - 좌우 반전은 호출부(EnemyVisualRig)가 VisualRoot.scale.x = facing으로 처리하므로
 *   포즈 계산 함수는 방향을 따로 뒤집지 않는다.
 */

import { LungeState } from './MovementLogic';

/** 시각 리그 종류 — 지원 대상 7종 외에는 기존 루트 단색 사각형 경로('none')를 유지한다. */
export type EnemyRigKind =
  | 'none'
  | 'cheonyeo'
  | 'dueokshini'
  | 'dalgyal'
  | 'dokkaebi'
  | 'bulgasari'
  | 'kumiho'
  | 'geuseundae';

/** 매 프레임 VisualRoot·BodySprite·PartPivot에 할당 없이 채워 넣는 포즈 구조체. */
export interface EnemyRigPose {
  /** 몸통 로컬 X 오프셋 (px, 우향 기준). */
  offsetX: number;
  /** 몸통 로컬 Y 오프셋 (px, Cocos +Y 위쪽 기준). */
  offsetY: number;
  /** 몸통 회전 각도 (deg, Cocos CCW). */
  bodyAngleZ: number;
  /** 몸통 가로 스케일 배율. */
  scaleX: number;
  /** 몸통 세로 스케일 배율. */
  scaleY: number;
  /** 2조각 적 앞팔 피벗 회전 각도 (deg, Cocos CCW). */
  partAngleZ: number;
}

/** 좌우 방향 전환 떨림을 막기 위한 데드존 기준값 묶음. */
export const RIG_FACING_DEADZONE = {
  /** 플레이어 상대 X 거리(px) 좌우 반전 데드존. */
  targetDxPx: 1,
  /** 정규화 공격·돌진 잠금 방향 벡터([-1, 1]) 좌우 반전 데드존. */
  lockDirX: 0.02,
} as const;

/** 처녀귀신(1조각) 시각 리그 모션 상수 묶음. */
export const CHEONYEO_RIG = {
  /** 접촉 박치기 들썩임 주기 (sec). */
  bumpPeriodSec: 0.45,
  /** 피격 플래시 시 반동 설정 (흰 소복 위 플래시 가독성 보강용). */
  hitRecoil: {
    /** 뒤로 젖히는 반동 각도 (deg, CW). */
    tiltCw: -10,
    /** 가로 눌림 비율. */
    squashX: 0.06,
    /** 세로 늘어남 비율. */
    stretchY: 0.05,
  },
} as const;

/** 두억시니(2조각 안 A: 2등신 역삼각형 거구 + 팔 하향 얼굴 노출) 시각 리그 모션 상수 묶음. */
export const DUEOK_RIG = {
  /** 근접 스윙 3구간 지속시간 (sec, 총 0.54s). */
  swingDurations: {
    /** 내려찍기 구간 (sec). */
    hit: 0.11,
    /** 타격 정점 유지 구간 (sec). */
    hold: 0.09,
    /** 기본 자세 복귀 구간 (sec). */
    back: 0.34,
  },
  /** 팔 기본 대기 각도 (deg, CW — 얼굴 노출을 위해 하향 배치). */
  armRestCw: 24,
  /** 예고 끝(등 뒤로 들어올림) 팔 각도 (deg, CW). */
  armWindCw: -128,
  /** 내려찍기 정점 팔 각도 (deg, CW). */
  armHitCw: 62,
  /** 걷기 stepTilt 한 걸음 주기 (sec). */
  stepPeriodSec: 0.4,
  /** 걷기 stepTilt 꺾임 전환 시간 (sec). */
  stepTurnSec: 0.09,
  /** 걷기 stepTilt 좌우 기울임 최대 각도 (deg, CW). */
  stepTiltDeg: 1.0,
  /** 피격 플래시 시 회전 없이 적용하는 눌림 비율 (걷기 기울임과 축 분리). */
  hitSquash: {
    /** 피격 시 가로 확장 비율. */
    scaleX: 0.06,
    /** 피격 시 세로 압축 비율. */
    scaleY: 0.06,
  },
} as const;

/** 두억시니 근접 스윙 전체 길이 (sec). */
export const DUEOK_SWING_TOTAL_SEC =
  DUEOK_RIG.swingDurations.hit + DUEOK_RIG.swingDurations.hold + DUEOK_RIG.swingDurations.back;

/** 달걀귀신(1조각) 모션 상수 묶음. */
const DALGYAL_RIG = {
  bumpPeriodSec: 0.42,
  walkTiltDeg: 5.0,
  hitRecoilTiltCw: -9,
  hitSquashX: 0.06,
  hitStretchY: 0.05,
} as const;

/** 도깨비(2조각 접촉 탱크) 모션 상수 묶음. */
const DOKKAEBI_RIG = {
  windSec: 0.34,
  hitSec: 0.11,
  holdSec: 0.09,
  backSec: 0.32,
  cooldownSec: 0.34,
  armRestCw: 26,
  armWindCw: -118,
  armHitCw: 68,
  stepPeriodSec: 0.48,
  stepTurnSec: 0.11,
  stepTiltDeg: 1.5,
  hitSquash: 0.06,
} as const;

const DOKKAEBI_CYCLE_SEC =
  DOKKAEBI_RIG.windSec +
  DOKKAEBI_RIG.hitSec +
  DOKKAEBI_RIG.holdSec +
  DOKKAEBI_RIG.backSec +
  DOKKAEBI_RIG.cooldownSec;

/** 불가사리(1조각 돌진) 모션 상수 묶음. */
const BULGASARI_RIG = {
  stepPeriodSec: 0.36,
  stepTurnSec: 0.08,
  stepTiltDeg: 2.0,
  windupShakeHz: 22,
  windupShakeMaxPx: 2.5,
  hitSquash: 0.05,
} as const;

/** 구미호(1조각 원거리) 모션 상수 묶음. */
const KUMIHO_RIG = {
  fireActionSec: 0.22,
  walkTiltDeg: 3.5,
  hitRecoilTiltCw: -8,
  hitSquashX: 0.05,
  hitStretchY: 0.04,
} as const;

/** 재차의(geuseundae 자리, 2조각 근접) 모션 상수 묶음. */
const GEUSEUNDAE_RIG = {
  hitSec: 0.09,
  holdSec: 0.07,
  backSec: 0.26,
  armRestCw: 4,
  armWindCw: -58,
  armHitCw: 42,
  stepPeriodSec: 0.4,
  stepTurnSec: 0.09,
  stepTiltDeg: 3.5,
  hitSquash: 0.06,
} as const;

const GEUSEUNDAE_SWING_TOTAL_SEC =
  GEUSEUNDAE_RIG.hitSec + GEUSEUNDAE_RIG.holdSec + GEUSEUNDAE_RIG.backSec;

/** 황금비 소수부 — 연속된 spawnId의 모션 위상이 겹치지 않게 고르게 흩는다. */
const GOLDEN_RATIO_CONJUGATE = 0.6180339887498949;

/** 지원 대상 7종 enemyId 매핑 테이블. */
const ENEMY_RIG_KIND_MAP: Readonly<Record<string, EnemyRigKind>> = {
  cheonyeo: 'cheonyeo',
  dueokshini: 'dueokshini',
  dalgyal: 'dalgyal',
  dokkaebi: 'dokkaebi',
  bulgasari: 'bulgasari',
  kumiho: 'kumiho',
  geuseundae: 'geuseundae',
};

/** 값을 [0, 1] 범위로 제한하고 비유한수는 0으로 방어한다. */
function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/** 음수 시각에서도 [0, period) 구간으로 감싼 나머지를 반환한다. */
function positiveMod(value: number, period: number): number {
  const r = value % period;
  return r < 0 ? r + period : r;
}

/** 2조각 stepTilt 걷기 기울임과 턴 구간 쏠림을 계산한다. */
function evalStepTilt(
  time: number,
  periodSec: number,
  turnSec: number,
  tiltDeg: number,
  bumpX: number,
  bumpY: number,
): { sign: 1 | -1; tiltCw: number; offsetX: number; offsetY: number } {
  const nt = Math.max(0, time);
  const cyc = Math.floor(nt / periodSec);
  const inS = nt - cyc * periodSec;
  const sign: 1 | -1 = cyc % 2 === 0 ? 1 : -1;
  const p = clamp01(inS / turnSec);
  const ease = 1 - (1 - p) * (1 - p) * (1 - p);
  const tiltCw = (-sign + 2 * sign * ease) * tiltDeg;
  if (inS < turnSec) {
    const bounce = Math.sin(p * Math.PI);
    return { sign, tiltCw, offsetX: bounce * bumpX, offsetY: bounce * bumpY };
  }
  return { sign, tiltCw, offsetX: 0, offsetY: 0 };
}

/** 모든 필드가 기본값인 새 포즈 객체를 생성한다(초기화·테스트용). */
export function createZeroPose(): EnemyRigPose {
  return {
    offsetX: 0,
    offsetY: 0,
    bodyAngleZ: 0,
    scaleX: 1,
    scaleY: 1,
    partAngleZ: 0,
  };
}

/**
 * enemyId를 시각 리그 종류로 분류한다.
 * @param enemyId enemies.json id
 */
export function rigKindForEnemy(enemyId: string): EnemyRigKind {
  return ENEMY_RIG_KIND_MAP[enemyId] ?? 'none';
}

/**
 * 2조각(몸통+앞팔 피벗) 리그 대상인지 반환한다.
 * @param kind 시각 리그 종류
 */
export function isTwoPartRigKind(kind: EnemyRigKind): boolean {
  return kind === 'dueokshini' || kind === 'dokkaebi' || kind === 'geuseundae';
}

/**
 * 공격·발사 Fire 에지에서 재생할 단발 액션 모션 길이를 반환한다 (비대상이면 0).
 * @param kind 시각 리그 종류
 */
export function rigActionDurationSec(kind: EnemyRigKind): number {
  if (kind === 'dueokshini') return DUEOK_SWING_TOTAL_SEC;
  if (kind === 'geuseundae') return GEUSEUNDAE_SWING_TOTAL_SEC;
  if (kind === 'kumiho') return KUMIHO_RIG.fireActionSec;
  return 0;
}

/**
 * 개체 식별자(spawnId)에서 [0, 1) 구간의 결정적 위상 시드를 계산한다.
 * 여러 적이 같은 프레임에 스폰되거나 동시에 접촉해도 박치기·부유 박자가 겹치지 않게 한다.
 * @param spawnId 적 개체 식별자
 */
export function phaseOffsetFromSpawnId(spawnId: number): number {
  if (!Number.isFinite(spawnId) || spawnId <= 0) return 0;
  const frac = (spawnId * GOLDEN_RATIO_CONJUGATE) % 1;
  return frac < 0 ? frac + 1 : frac;
}

/**
 * X 이동량으로 바라보는 좌우 방향(+1 우향 / -1 좌향)을 갱신한다.
 * 미세 떨림을 막기 위해 데드존 안에서는 이전 방향을 유지한다.
 * @param dx 수평 이동량 또는 목표 상대 X
 * @param prevFacing 이전 방향 (1 | -1)
 * @param deadzone 전환 최소 절댓값 (px, 기본 1)
 */
export function resolveFacing(dx: number, prevFacing: 1 | -1, deadzone: number = 1): 1 | -1 {
  if (!Number.isFinite(dx)) return prevFacing;
  const dz = Number.isFinite(deadzone) ? Math.max(0, deadzone) : 1;
  if (dx > dz) return 1;
  if (dx < -dz) return -1;
  return prevFacing;
}

/**
 * 적 종류와 공격·돌진 잠금 상태에 따라 좌우 시선 방향(+1 우향 / -1 좌향)을 결정한다.
 * 평소에는 프레임률과 무관한 플레이어 상대 X 거리(px)를, 잠금 대상(두억시니·재차의·불가사리·구미호)의
 * 예고·스윙·돌진·발사 중에는 단위 벡터 lockDirX를 전용 데드존(RIG_FACING_DEADZONE.lockDirX)으로 비교한다.
 * @param kind 시각 리그 종류
 * @param toPlayerDx 적→플레이어 수평 거리 (px)
 * @param lockDirX 공격·돌진 잠금 정규화 방향 X ([-1, 1])
 * @param attackLocked 예고·스윙·돌진으로 방향이 잠겨 있는지 여부
 * @param prevFacing 이전 방향 (1 | -1)
 */
export function resolveRigFacing(
  kind: EnemyRigKind,
  toPlayerDx: number,
  lockDirX: number,
  attackLocked: boolean,
  prevFacing: 1 | -1,
): 1 | -1 {
  const isLockable =
    kind === 'dueokshini' || kind === 'geuseundae' || kind === 'bulgasari' || kind === 'kumiho';
  if (isLockable && attackLocked) {
    return resolveFacing(lockDirX, prevFacing, RIG_FACING_DEADZONE.lockDirX);
  }
  return resolveFacing(toPlayerDx, prevFacing, RIG_FACING_DEADZONE.targetDxPx);
}

/**
 * 시계 방향(CW) 각도를 Cocos 2D 반시계 방향(CCW) eulerAngles.z로 변환한다.
 * @param cwDeg 시계 방향 각도 (deg)
 */
export function toCocosAngleZ(cwDeg: number): number {
  if (!Number.isFinite(cwDeg)) return 0;
  const z = -cwDeg;
  return z === 0 ? 0 : z;
}

/**
 * 처녀귀신(1조각) 포즈를 계산해 `out`에 기록한다.
 * 이동 중에는 부유 + 전방 기울임을, 접촉 중에는 판정 좌표와 분리된 짧은 박치기 들썩임을 더한다.
 * @param time 모션 재생 시간 (sec, 개체별 위상 포함)
 * @param inContact 플레이어 외곽 경계 접촉 여부
 * @param flashRatio 피격 플래시 강도 [0, 1]
 * @param out 결과를 덮어쓸 스크래치 포즈 객체
 */
export function evalCheonyeoPose(
  time: number,
  inContact: boolean,
  flashRatio: number,
  out: EnemyRigPose,
): EnemyRigPose {
  const t = Number.isFinite(time) ? time : 0;
  const f = clamp01(flashRatio);

  const hoverY = Math.sin(t * 4.5) * 2.5;
  let tiltCw = inContact ? 3.6 + Math.sin(t * 2.2) * 1.8 : 6;
  let offsetX = 0;
  let scaleX = 1;
  let scaleY = 1;

  if (inContact) {
    // 앞 16% 동안 빠르게 들이받고 뒤 26% 동안 감쇠 복귀해 잡아뜯는 리듬을 만든다.
    const p = positiveMod(t, CHEONYEO_RIG.bumpPeriodSec) / CHEONYEO_RIG.bumpPeriodSec;
    let k = 0;
    if (p < 0.16) {
      k = Math.sin((p / 0.16) * (Math.PI / 2));
    } else if (p < 0.42) {
      const r = 1 - (p - 0.16) / 0.26;
      k = r * r;
    }
    offsetX = k * 5;
    tiltCw += k * 7;
    scaleX += k * 0.07;
    scaleY -= k * 0.05;
  }

  // 흰 소복 위에서는 색 플래시가 약하게 읽힐 수 있어 피격 반동을 함께 준다.
  if (f > 0) {
    tiltCw += CHEONYEO_RIG.hitRecoil.tiltCw * f;
    scaleX -= CHEONYEO_RIG.hitRecoil.squashX * f;
    scaleY += CHEONYEO_RIG.hitRecoil.stretchY * f;
  }

  out.offsetX = offsetX;
  out.offsetY = hoverY;
  out.bodyAngleZ = toCocosAngleZ(tiltCw);
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  out.partAngleZ = 0;
  return out;
}

/**
 * 두억시니(2조각 안 A) 포즈를 계산해 `out`에 기록한다.
 * 우선순위: 근접 스윙(0~0.54s) > 예고(telegraphProgress > 0) > 걷기(stepTilt) > 대기.
 * @param time 모션 재생 시간 (sec, 개체별 위상 포함)
 * @param moving 이번 프레임 이동 여부
 * @param telegraphProgress 근접 공격 예고 진행도 [0, 1]
 * @param swingElapsed 스윙 경과시간 (sec, 비활성이면 음수)
 * @param flashRatio 피격 플래시 강도 [0, 1]
 * @param out 결과를 덮어쓸 스크래치 포즈 객체
 */
export function evalDueokshiniPose(
  time: number,
  moving: boolean,
  telegraphProgress: number,
  swingElapsed: number,
  flashRatio: number,
  out: EnemyRigPose,
): EnemyRigPose {
  const t = Number.isFinite(time) ? time : 0;
  const tele = clamp01(telegraphProgress);
  const f = clamp01(flashRatio);

  let offsetX = 0;
  let offsetY = 0;
  let bodyTiltCw = 0;
  let armCw: number = DUEOK_RIG.armRestCw;
  let scaleX = 1;
  let scaleY = 1;

  const { hit, hold, back } = DUEOK_RIG.swingDurations;
  if (Number.isFinite(swingElapsed) && swingElapsed >= 0 && swingElapsed < DUEOK_SWING_TOTAL_SEC) {
    if (swingElapsed < hit) {
      const p = swingElapsed / hit;
      const e = 1 - (1 - p) * (1 - p);
      offsetY = -3 + 3 * e;
      bodyTiltCw = -11 + 23 * e;
      offsetX = 8 * e;
      armCw = DUEOK_RIG.armWindCw + (DUEOK_RIG.armHitCw - DUEOK_RIG.armWindCw) * e;
    } else if (swingElapsed < hit + hold) {
      offsetY = 0;
      bodyTiltCw = 12;
      offsetX = 8;
      armCw = DUEOK_RIG.armHitCw;
    } else {
      const p = (swingElapsed - hit - hold) / back;
      const e = 1 - (1 - p) * (1 - p);
      offsetY = 0;
      bodyTiltCw = 12 * (1 - e);
      offsetX = 8 * (1 - e);
      armCw = DUEOK_RIG.armHitCw + (DUEOK_RIG.armRestCw - DUEOK_RIG.armHitCw) * e;
    }
  } else if (tele > 0) {
    const e = tele * tele;
    offsetY = -3 * e;
    bodyTiltCw = -11 * e;
    armCw = DUEOK_RIG.armRestCw + (DUEOK_RIG.armWindCw - DUEOK_RIG.armRestCw) * e;
  } else if (moving) {
    const step = evalStepTilt(
      t,
      DUEOK_RIG.stepPeriodSec,
      DUEOK_RIG.stepTurnSec,
      DUEOK_RIG.stepTiltDeg,
      5,
      3,
    );
    bodyTiltCw = step.tiltCw;
    offsetX = step.offsetX;
    offsetY = step.offsetY;
    armCw = DUEOK_RIG.armRestCw - step.sign * 7;
  } else {
    offsetY = Math.sin(t * 2.2) * 1.5;
    bodyTiltCw = Math.sin(t * 1.4) * 1.5;
    armCw = DUEOK_RIG.armRestCw + Math.sin(t * 2.2) * 4;
  }

  // 두억시니는 걷기 기울임(stepTilt)과 회전이 겹치지 않도록 피격 시 눌림만 적용한다.
  if (f > 0) {
    scaleX += DUEOK_RIG.hitSquash.scaleX * f;
    scaleY -= DUEOK_RIG.hitSquash.scaleY * f;
  }

  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.bodyAngleZ = toCocosAngleZ(bodyTiltCw);
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  out.partAngleZ = toCocosAngleZ(armCw);
  return out;
}

/**
 * 달걀귀신(1조각 스워머) 포즈를 계산해 `out`에 기록한다.
 * 우선순위: 접촉 박치기(inContact) > 이동(moving) > 대기.
 * @param time 모션 재생 시간 (sec, 개체별 위상 포함)
 * @param moving 이번 프레임 이동 여부
 * @param inContact 플레이어 외곽 경계 접촉 여부
 * @param flashRatio 피격 플래시 강도 [0, 1]
 * @param out 결과를 덮어쓸 스크래치 포즈 객체
 */
export function evalDalgyalPose(
  time: number,
  moving: boolean,
  inContact: boolean,
  flashRatio: number,
  out: EnemyRigPose,
): EnemyRigPose {
  const t = Number.isFinite(time) ? time : 0;
  const f = clamp01(flashRatio);

  let offsetX = 0;
  let offsetY = 0;
  let tiltCw = 0;
  let scaleX = 1;
  let scaleY = 1;

  if (inContact) {
    const p = positiveMod(t, DALGYAL_RIG.bumpPeriodSec) / DALGYAL_RIG.bumpPeriodSec;
    let k = 0;
    if (p < 0.18) {
      k = Math.sin((p / 0.18) * (Math.PI / 2));
    } else if (p < 0.44) {
      const r = 1 - (p - 0.18) / 0.26;
      k = r * r;
    }
    offsetX = k * 4.5;
    offsetY = Math.abs(Math.sin(t * 9)) * 1.8;
    tiltCw = 3 + k * 8;
    scaleX = 1 + k * 0.08;
    scaleY = 1 - k * 0.06;
  } else if (moving) {
    const s = Math.sin(t * 11);
    const hop = Math.abs(s);
    offsetY = hop * 4.0;
    tiltCw = DALGYAL_RIG.walkTiltDeg + s * (DALGYAL_RIG.walkTiltDeg * 0.65);
    scaleX = 1 - hop * 0.06;
    scaleY = 1 + hop * 0.07;
  } else {
    offsetY = Math.sin(t * 3.0) * 1.0;
    tiltCw = Math.sin(t * 2.0) * 1.5;
  }

  if (f > 0) {
    tiltCw += DALGYAL_RIG.hitRecoilTiltCw * f;
    scaleX -= DALGYAL_RIG.hitSquashX * f;
    scaleY += DALGYAL_RIG.hitStretchY * f;
  }

  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.bodyAngleZ = toCocosAngleZ(tiltCw);
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  out.partAngleZ = 0;
  return out;
}

/**
 * 도깨비(2조각 접촉 탱크) 포즈를 계산해 `out`에 기록한다.
 * 우선순위: 접촉 방망이 내려찍기(inContact) > 이동(moving) > 대기.
 * @param time 모션 재생 시간 (sec, 개체별 위상 포함)
 * @param moving 이번 프레임 이동 여부
 * @param inContact 플레이어 외곽 경계 접촉 여부
 * @param flashRatio 피격 플래시 강도 [0, 1]
 * @param out 결과를 덮어쓸 스크래치 포즈 객체
 */
export function evalDokkaebiPose(
  time: number,
  moving: boolean,
  inContact: boolean,
  flashRatio: number,
  out: EnemyRigPose,
): EnemyRigPose {
  const t = Number.isFinite(time) ? time : 0;
  const f = clamp01(flashRatio);

  let offsetX = 0;
  let offsetY = 0;
  let bodyTiltCw = 0;
  let armCw: number = DOKKAEBI_RIG.armRestCw;
  let scaleX = 1;
  let scaleY = 1;

  if (inContact) {
    const lt = positiveMod(t, DOKKAEBI_CYCLE_SEC);
    const { windSec, hitSec, holdSec, backSec } = DOKKAEBI_RIG;
    if (lt < windSec) {
      const p = lt / windSec;
      const e = p * p;
      offsetY = -2.5 * e;
      bodyTiltCw = -9 * e;
      armCw = DOKKAEBI_RIG.armRestCw + (DOKKAEBI_RIG.armWindCw - DOKKAEBI_RIG.armRestCw) * e;
    } else if (lt < windSec + hitSec) {
      const p = (lt - windSec) / hitSec;
      const e = 1 - (1 - p) * (1 - p);
      offsetY = -2.5 * (1 - e);
      bodyTiltCw = -9 + 19 * e;
      offsetX = 6 * e;
      armCw = DOKKAEBI_RIG.armWindCw + (DOKKAEBI_RIG.armHitCw - DOKKAEBI_RIG.armWindCw) * e;
    } else if (lt < windSec + hitSec + holdSec) {
      bodyTiltCw = 10;
      offsetX = 6;
      armCw = DOKKAEBI_RIG.armHitCw;
    } else if (lt < windSec + hitSec + holdSec + backSec) {
      const p = (lt - windSec - hitSec - holdSec) / backSec;
      const e = 1 - (1 - p) * (1 - p);
      bodyTiltCw = 10 * (1 - e);
      offsetX = 6 * (1 - e);
      armCw = DOKKAEBI_RIG.armHitCw + (DOKKAEBI_RIG.armRestCw - DOKKAEBI_RIG.armHitCw) * e;
    } else {
      armCw = DOKKAEBI_RIG.armRestCw;
    }
  } else if (moving) {
    const step = evalStepTilt(
      t,
      DOKKAEBI_RIG.stepPeriodSec,
      DOKKAEBI_RIG.stepTurnSec,
      DOKKAEBI_RIG.stepTiltDeg,
      3.0,
      2.5,
    );
    bodyTiltCw = step.tiltCw;
    offsetX = step.offsetX;
    offsetY = step.offsetY;
    armCw = DOKKAEBI_RIG.armRestCw - step.sign * 7;
  } else {
    offsetY = Math.sin(t * 2.0) * 1.2;
    bodyTiltCw = Math.sin(t * 1.3) * 1.2;
    armCw = DOKKAEBI_RIG.armRestCw + Math.sin(t * 2.0) * 3.5;
  }

  // 탱크 규격: 걷기 기울임과 회전이 겹치지 않도록 피격 시 눌림만 적용한다.
  if (f > 0) {
    scaleX += DOKKAEBI_RIG.hitSquash * f;
    scaleY -= DOKKAEBI_RIG.hitSquash * f;
  }

  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.bodyAngleZ = toCocosAngleZ(bodyTiltCw);
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  out.partAngleZ = toCocosAngleZ(armCw);
  return out;
}

/**
 * 불가사리(1조각 돌진) 포즈를 계산해 `out`에 기록한다.
 * @param time 모션 재생 시간 (sec, 개체별 위상 포함)
 * @param moving 이번 프레임 이동 여부
 * @param lungeState MovementLogic.LungeState 현재 돌진 상태
 * @param telegraphProgress 윈드업 예고 진행도 [0, 1]
 * @param flashRatio 피격 플래시 강도 [0, 1]
 * @param out 결과를 덮어쓸 스크래치 포즈 객체
 */
export function evalBulgasariPose(
  time: number,
  moving: boolean,
  lungeState: LungeState,
  telegraphProgress: number,
  flashRatio: number,
  out: EnemyRigPose,
): EnemyRigPose {
  const t = Number.isFinite(time) ? time : 0;
  const tele = clamp01(telegraphProgress);
  const f = clamp01(flashRatio);

  let offsetX = 0;
  let offsetY = 0;
  let tiltCw = 0;
  let scaleX = 1;
  let scaleY = 1;

  if (lungeState === LungeState.Windup) {
    offsetX =
      Math.sin(t * BULGASARI_RIG.windupShakeHz * Math.PI * 2) *
      BULGASARI_RIG.windupShakeMaxPx *
      tele;
    tiltCw = -4 * tele;
    scaleX = 1 + 0.06 * tele;
    scaleY = 1 - 0.07 * tele;
  } else if (lungeState === LungeState.Lunge) {
    offsetX = 4;
    tiltCw = 8;
    scaleX = 1.09;
    scaleY = 0.93;
  } else if (lungeState === LungeState.Cooldown) {
    if (moving) {
      offsetY = Math.abs(Math.sin(t * Math.PI * 4)) * 1.5;
      tiltCw = -5;
    }
  } else if (moving) {
    const step = evalStepTilt(
      t,
      BULGASARI_RIG.stepPeriodSec,
      BULGASARI_RIG.stepTurnSec,
      BULGASARI_RIG.stepTiltDeg,
      0,
      2.0,
    );
    tiltCw = step.tiltCw;
    offsetY = step.offsetY;
  } else {
    offsetY = Math.sin(t * 2.2) * 1.0;
  }

  if (f > 0) {
    scaleX += BULGASARI_RIG.hitSquash * f;
    scaleY -= BULGASARI_RIG.hitSquash * f;
  }

  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.bodyAngleZ = toCocosAngleZ(tiltCw);
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  out.partAngleZ = 0;
  return out;
}

/**
 * 구미호(1조각 원거리) 포즈를 계산해 `out`에 기록한다.
 * 우선순위: 발사 반동(0~0.22s) > 예고(telegraphProgress > 0) > 이동 > 대기.
 * @param time 모션 재생 시간 (sec, 개체별 위상 포함)
 * @param moving 이번 프레임 이동 여부
 * @param telegraphProgress 발사 예고 진행도 [0, 1]
 * @param actionElapsed 발사 반동 경과시간 (sec, 비활성이면 음수)
 * @param flashRatio 피격 플래시 강도 [0, 1]
 * @param out 결과를 덮어쓸 스크래치 포즈 객체
 */
export function evalKumihoPose(
  time: number,
  moving: boolean,
  telegraphProgress: number,
  actionElapsed: number,
  flashRatio: number,
  out: EnemyRigPose,
): EnemyRigPose {
  const t = Number.isFinite(time) ? time : 0;
  const tele = clamp01(telegraphProgress);
  const f = clamp01(flashRatio);

  let offsetX = 0;
  let offsetY = 0;
  let tiltCw = 0;
  let scaleX = 1;
  let scaleY = 1;

  if (
    Number.isFinite(actionElapsed) &&
    actionElapsed >= 0 &&
    actionElapsed < KUMIHO_RIG.fireActionSec
  ) {
    const p = actionElapsed / KUMIHO_RIG.fireActionSec;
    const k = 1 - p;
    offsetX = 5 * k;
    tiltCw = 6 * k;
    scaleX = 1 + 0.06 * k;
    scaleY = 1 - 0.05 * k;
  } else if (tele > 0) {
    offsetX = -3 * tele;
    offsetY = -2 * tele;
    tiltCw = -7 * tele;
  } else if (moving) {
    offsetY = Math.abs(Math.sin(t * 7.5)) * 2.5;
    tiltCw = KUMIHO_RIG.walkTiltDeg;
  } else {
    offsetY = Math.sin(t * 2.4) * 1.0;
    tiltCw = Math.sin(t * 1.8) * 1.5;
  }

  if (f > 0) {
    tiltCw += KUMIHO_RIG.hitRecoilTiltCw * f;
    scaleX -= KUMIHO_RIG.hitSquashX * f;
    scaleY += KUMIHO_RIG.hitStretchY * f;
  }

  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.bodyAngleZ = toCocosAngleZ(tiltCw);
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  out.partAngleZ = 0;
  return out;
}

/**
 * 재차의(geuseundae 자리, 2조각 근접 melee_sweep) 포즈를 계산해 `out`에 기록한다.
 * 우선순위: 빠른 스윙(0~0.42s) > 예고(telegraphProgress > 0) > 걷기(stepTilt) > 대기.
 * @param time 모션 재생 시간 (sec, 개체별 위상 포함)
 * @param moving 이번 프레임 이동 여부
 * @param telegraphProgress 근접 공격 예고 진행도 [0, 1]
 * @param swingElapsed 스윙 경과시간 (sec, 비활성이면 음수)
 * @param flashRatio 피격 플래시 강도 [0, 1]
 * @param out 결과를 덮어쓸 스크래치 포즈 객체
 */
export function evalGeuseundaePose(
  time: number,
  moving: boolean,
  telegraphProgress: number,
  swingElapsed: number,
  flashRatio: number,
  out: EnemyRigPose,
): EnemyRigPose {
  const t = Number.isFinite(time) ? time : 0;
  const tele = clamp01(telegraphProgress);
  const f = clamp01(flashRatio);

  let offsetX = 0;
  let offsetY = 0;
  let bodyTiltCw = 0;
  let armCw: number = GEUSEUNDAE_RIG.armRestCw;
  let scaleX = 1;
  let scaleY = 1;

  const { hitSec, holdSec, backSec } = GEUSEUNDAE_RIG;
  if (
    Number.isFinite(swingElapsed) &&
    swingElapsed >= 0 &&
    swingElapsed < GEUSEUNDAE_SWING_TOTAL_SEC
  ) {
    if (swingElapsed < hitSec) {
      const p = swingElapsed / hitSec;
      const e = 1 - (1 - p) * (1 - p);
      offsetY = -2 * (1 - e);
      bodyTiltCw = -6 + 16 * e;
      offsetX = 8 * e;
      armCw = GEUSEUNDAE_RIG.armWindCw + (GEUSEUNDAE_RIG.armHitCw - GEUSEUNDAE_RIG.armWindCw) * e;
    } else if (swingElapsed < hitSec + holdSec) {
      bodyTiltCw = 10;
      offsetX = 8;
      armCw = GEUSEUNDAE_RIG.armHitCw;
    } else {
      const p = (swingElapsed - hitSec - holdSec) / backSec;
      const e = 1 - (1 - p) * (1 - p);
      bodyTiltCw = 10 * (1 - e);
      offsetX = 8 * (1 - e);
      armCw = GEUSEUNDAE_RIG.armHitCw + (GEUSEUNDAE_RIG.armRestCw - GEUSEUNDAE_RIG.armHitCw) * e;
    }
  } else if (tele > 0) {
    const e = tele * tele;
    offsetY = -2 * e;
    bodyTiltCw = -6 * e;
    armCw = GEUSEUNDAE_RIG.armRestCw + (GEUSEUNDAE_RIG.armWindCw - GEUSEUNDAE_RIG.armRestCw) * e;
  } else if (moving) {
    const step = evalStepTilt(
      t,
      GEUSEUNDAE_RIG.stepPeriodSec,
      GEUSEUNDAE_RIG.stepTurnSec,
      GEUSEUNDAE_RIG.stepTiltDeg,
      4.0,
      2.0,
    );
    bodyTiltCw = step.tiltCw;
    offsetX = step.offsetX;
    offsetY = step.offsetY;
    armCw = GEUSEUNDAE_RIG.armRestCw - step.sign * 7;
  } else {
    offsetY = Math.sin(t * 2.1) * 1.0;
    bodyTiltCw = Math.sin(t * 1.5) * 1.4;
    armCw = GEUSEUNDAE_RIG.armRestCw + Math.sin(t * 2.1) * 3.5;
  }

  // 회전 축과 분리된 피격 눌림만 적용한다.
  if (f > 0) {
    scaleX += GEUSEUNDAE_RIG.hitSquash * f;
    scaleY -= GEUSEUNDAE_RIG.hitSquash * f;
  }

  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.bodyAngleZ = toCocosAngleZ(bodyTiltCw);
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  out.partAngleZ = toCocosAngleZ(armCw);
  return out;
}
