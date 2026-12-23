// SP 결정 자석 수확·활성 상한 고액 병합·시각 티어의 순수 로직.
// cc import 없이 스폰 자격(shouldSpawnSpCrystal) → 자석 비행(stepSpCrystal) →
// 상한 초과 제자리 병합 대상 선정(selectSpMergeTarget) → 고액 시각 규격(resolveSpCrystalVisual) 순으로 계산한다.

/** 활성 SP 결정 동시 상한 — 초과 드롭은 기존 결정에 제자리 병합해 노드·GC 폭증을 막는다. */
export const MAX_ACTIVE_SP_CRYSTALS = 80;

/** 제자리 병합 시 최저액 결정을 우선 탐색할 군집 반경 (px). */
export const SP_MERGE_CLUSTER_RADIUS = 96;

/** SP 결정 자석 비행 물리 설정. */
export interface ISpMagnetConfig {
  /** 드롭 직후 플레이어로 날아가기 전 제자리에 머무는 지연 시간 (sec). */
  readonly magnetDelaySec: number;
  /** 비행 시작 시 기본 속도 (units/sec). */
  readonly baseSpeed: number;
  /** 비행 경과 시간에 비례하는 가속도 (units/sec²). */
  readonly accel: number;
  /** 비행 최고 속도 상한 (units/sec). */
  readonly maxSpeed: number;
}

/** 기본 SP 결정 자석 비행 설정. */
export const DEFAULT_SP_MAGNET_CONFIG: ISpMagnetConfig = Object.freeze({
  magnetDelaySec: 0.15,
  baseSpeed: 240,
  accel: 900,
  maxSpeed: 900,
});

/** 한 프레임 자석 비행 계산 결과. */
export interface ISpCrystalStepResult {
  readonly x: number;
  readonly y: number;
  readonly ageSec: number;
  readonly absorbed: boolean;
}

/** 병합 대상 선정을 위한 활성 SP 결정 요약 정보. */
export interface ISpCrystalCandidate {
  readonly x: number;
  readonly y: number;
  readonly value: number;
}

/** SP 결정 시각 규격 (전 티어 공통 스케일 + 티어별 RGB 튜플). */
export interface ISpCrystalVisual {
  readonly tier: 0 | 1 | 2;
  readonly scale: number;
  readonly colorRgb: readonly [number, number, number];
}

/** SpCrystal.prefab(20px) 기준 12×12px로 축소 통일해 적 미사일(24px/스프라이트 40×36px)과 겹치지 않게 한다. */
const SP_CRYSTAL_VISUAL_SCALE = 0.6;

const VISUAL_TIER_0: ISpCrystalVisual = Object.freeze({
  tier: 0,
  scale: SP_CRYSTAL_VISUAL_SCALE,
  colorRgb: Object.freeze([96, 220, 255] as const),
});

const VISUAL_TIER_1: ISpCrystalVisual = Object.freeze({
  tier: 1,
  scale: SP_CRYSTAL_VISUAL_SCALE,
  colorRgb: Object.freeze([255, 214, 79] as const),
});

const VISUAL_TIER_2: ISpCrystalVisual = Object.freeze({
  tier: 2,
  scale: SP_CRYSTAL_VISUAL_SCALE,
  colorRgb: Object.freeze([255, 112, 214] as const),
});

/** 티어 0·1·2 시각 규격 고정 목록 — 컴포넌트가 내부 금액 임계값에 결합하지 않고 색 캐시를 만들 수 있게 노출한다. */
export const SP_CRYSTAL_VISUALS: readonly [ISpCrystalVisual, ISpCrystalVisual, ISpCrystalVisual] =
  Object.freeze([VISUAL_TIER_0, VISUAL_TIER_1, VISUAL_TIER_2] as const);

/**
 * 드롭된 SP 수량이 결정을 생성·병합할 유효한 양수인지 판정한다.
 * 0 이하·NaN·Infinity 입력을 조기 차단해 빈 노드 생성과 보스전 일반 요괴 SP 0 드롭을 방어한다.
 * @param value 드롭 SP 수량
 */
export function shouldSpawnSpCrystal(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/**
 * SP 결정의 1프레임 자석 지연·가속 비행과 오버슈트 방지 흡수 판정을 계산한다.
 * @param x 현재 결정 X 좌표
 * @param y 현재 결정 Y 좌표
 * @param targetX 목표 플레이어 X 좌표
 * @param targetY 목표 플레이어 Y 좌표
 * @param ageSec 결정 생성 이후 누적 경과 시간 (sec)
 * @param dt 프레임 경과 시간 (sec)
 * @param absorbRadius 흡수 판정 반경 (units)
 * @param config 자석 비행 물리 설정 (생략 시 DEFAULT_SP_MAGNET_CONFIG)
 */
export function stepSpCrystal(
  x: number,
  y: number,
  targetX: number,
  targetY: number,
  ageSec: number,
  dt: number,
  absorbRadius: number,
  config: ISpMagnetConfig = DEFAULT_SP_MAGNET_CONFIG,
): ISpCrystalStepResult {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(targetX) ||
    !Number.isFinite(targetY) ||
    !Number.isFinite(ageSec) ||
    !Number.isFinite(dt) ||
    dt <= 0
  ) {
    return { x, y, ageSec, absorbed: false };
  }

  const safeAge = ageSec > 0 ? ageSec : 0;
  const nextAge = safeAge + dt;
  const safeRadius = Number.isFinite(absorbRadius) && absorbRadius > 0 ? absorbRadius : 0;
  const dx = targetX - x;
  const dy = targetY - y;
  const dist = Math.hypot(dx, dy);

  // 이미 흡수 반경 안이면 대기 구간과 무관하게 즉시 흡수한다.
  if (dist <= safeRadius) {
    return { x: targetX, y: targetY, ageSec: nextAge, absorbed: true };
  }

  const delay =
    Number.isFinite(config.magnetDelaySec) && config.magnetDelaySec > 0 ? config.magnetDelaySec : 0;
  if (nextAge <= delay) {
    return { x, y, ageSec: nextAge, absorbed: false };
  }

  // 대기 시간이 끝나는 프레임에서 전체 dt를 그대로 이동에 쓰면 남은 대기 시간만큼 더 날아가
  // 30fps와 60fps의 이동 거리가 달라진다. 대기 종료를 넘긴 시간만 잘라 이동에 쓴다.
  const moveDt = safeAge < delay ? nextAge - delay : dt;
  const flySec = nextAge - delay;
  const baseSpeed =
    Number.isFinite(config.baseSpeed) && config.baseSpeed > 0 ? config.baseSpeed : 0;
  const accel = Number.isFinite(config.accel) && config.accel > 0 ? config.accel : 0;
  const maxSpeed =
    Number.isFinite(config.maxSpeed) && config.maxSpeed >= baseSpeed ? config.maxSpeed : baseSpeed;

  const speed = Math.min(maxSpeed, baseSpeed + accel * flySec);
  const step = speed * moveDt;

  // 큰 dt에서 목표를 지나쳐 왕복 진동하는 현상(오버슈트)을 막기 위해 반경 도달 시 즉시 고정한다.
  if (dist - step <= safeRadius) {
    return { x: targetX, y: targetY, ageSec: nextAge, absorbed: true };
  }

  const ratio = step / dist;
  return {
    x: x + dx * ratio,
    y: y + dy * ratio,
    ageSec: nextAge,
    absorbed: false,
  };
}

/**
 * 활성 SP 결정이 상한에 도달했을 때 신규 드롭을 제자리 병합할 대상 인덱스를 고른다.
 * 전체 최저액만 고르면 반대편 화면 결정에 합쳐져 시각 인과가 끊기고, 무조건 최근접만 고르면
 * 한 고액 결정에만 무한히 쏠린다. 이를 막기 위해 군집 반경 내 최저액(동액 시 최근접 → 낮은 인덱스)을
 * 우선하고, 반경 내 후보가 없으면 전체 최근접(동거리 시 최저액 → 낮은 인덱스)을 선택한다.
 * 상한 미만이면 null을 반환한다.
 * @param actives 현재 활성 SP 결정 목록
 * @param spawnX 신규 드롭 X 좌표
 * @param spawnY 신규 드롭 Y 좌표
 * @param maxActive 활성 상한 (기본 MAX_ACTIVE_SP_CRYSTALS)
 * @param clusterRadius 군집 탐색 반경 (기본 SP_MERGE_CLUSTER_RADIUS)
 */
export function selectSpMergeTarget(
  actives: readonly ISpCrystalCandidate[],
  spawnX: number,
  spawnY: number,
  maxActive: number = MAX_ACTIVE_SP_CRYSTALS,
  clusterRadius: number = SP_MERGE_CLUSTER_RADIUS,
): number | null {
  if (actives.length === 0) return null;

  const limit = Number.isFinite(maxActive) ? Math.floor(maxActive) : MAX_ACTIVE_SP_CRYSTALS;
  if (limit > 0 && actives.length < limit) return null;

  const validSpawn = Number.isFinite(spawnX) && Number.isFinite(spawnY);
  if (!validSpawn) {
    let bestIdx = 0;
    let bestVal = Number.POSITIVE_INFINITY;
    for (let i = 0; i < actives.length; i++) {
      const raw = actives[i].value;
      const val = Number.isFinite(raw) ? raw : Number.POSITIVE_INFINITY;
      if (val < bestVal) {
        bestVal = val;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  const radius = Number.isFinite(clusterRadius) && clusterRadius >= 0 ? clusterRadius : 0;
  const radiusSq = radius * radius;

  let clusterIdx = -1;
  let clusterVal = Number.POSITIVE_INFINITY;
  let clusterDistSq = Number.POSITIVE_INFINITY;

  let nearIdx = 0;
  let nearDistSq = Number.POSITIVE_INFINITY;
  let nearVal = Number.POSITIVE_INFINITY;

  for (let i = 0; i < actives.length; i++) {
    const item = actives[i];
    const val = Number.isFinite(item.value) ? item.value : Number.POSITIVE_INFINITY;
    const distSq =
      Number.isFinite(item.x) && Number.isFinite(item.y)
        ? (item.x - spawnX) ** 2 + (item.y - spawnY) ** 2
        : Number.POSITIVE_INFINITY;

    if (distSq <= radiusSq) {
      if (clusterIdx === -1 || val < clusterVal || (val === clusterVal && distSq < clusterDistSq)) {
        clusterIdx = i;
        clusterVal = val;
        clusterDistSq = distSq;
      }
    }

    if (distSq < nearDistSq || (distSq === nearDistSq && val < nearVal)) {
      nearIdx = i;
      nearDistSq = distSq;
      nearVal = val;
    }
  }

  return clusterIdx !== -1 ? clusterIdx : nearIdx;
}

/**
 * SP 결정의 누적 SP 수량에 따라 3단계 시각 규격(공통 스케일 0.6 + 티어별 RGB)을 반환한다.
 * 모듈 상수를 그대로 돌려주어 병합·초기화 시 객체 할당을 일으키지 않는다.
 * @param value 결정에 담긴 총 SP 수량
 */
export function resolveSpCrystalVisual(value: number): ISpCrystalVisual {
  const safeVal = Number.isFinite(value) && value > 0 ? value : 0;

  if (safeVal >= 200) return VISUAL_TIER_2;
  if (safeVal >= 60) return VISUAL_TIER_1;
  return VISUAL_TIER_0;
}
