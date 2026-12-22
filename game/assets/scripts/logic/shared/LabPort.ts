/** 실험실 포트에서 좌표를 주고받는 순수 2D 점 */
export interface ILabPoint2D {
  x: number;
  y: number;
}

/**
 * HUD 노드를 켜고 끄는 제어 함수와 라벨 묶음.
 * `HudController`가 등록하고 실험실이 UI 몫 측정·폰트 판정 화면에서 사용한다.
 * 라벨은 `cc.Label` 타입을 포트로 들이지 않도록 `unknown`으로 두고 소비처가 단언한다.
 */
export interface ILabHudControl {
  setActive: (active: boolean) => void;
  labels: {
    hp: unknown;
    wave: unknown;
    timer: unknown;
    level: unknown;
    spellSlots: unknown[];
  };
}

/** 실험실 적 스폰 좌표 계산에 필요한 화면 기준 정보 */
export interface ILabSpawnContext {
  playerPos: Readonly<ILabPoint2D>;
  viewHalfW: number;
  viewHalfH: number;
}

/** `DataManager`가 실험실 브리지에 주입하는 JSON 리소스 로더 */
export type LabJsonLoader = <T>(resourcePath: string) => Promise<T>;

/**
 * 게임 본편이 실험실에 질의·위임하는 단일 코어 포트.
 * 본편은 외부 의존성이 없는 이 인터페이스만 참조하고, 실험실 구현은 모듈 로드 시
 * `registerLabBridge`로 스스로를 등록한다. 실험실이 빌드에서 빠지면 `NOOP_LAB_BRIDGE`가
 * 일반 게임 동작을 그대로 유지한다.
 */
export interface ILabBridge {
  /** URL 검색 문자열을 해석해 실험실 상태를 확정한다(비실험실은 즉시 반환하고 상태를 비운다). */
  resolveLab(loadJson: LabJsonLoader, search: string): Promise<void>;
  /** 측정·비교판·폰트 판정 화면 등 실험 판이 활성 상태인지 반환한다. */
  isLabStage(): boolean;
  /** 전체 게임 제한 시간 시계를 멈춰야 하는지 반환한다. */
  pausesGameTimer(): boolean;
  /** 실험 판에서 스포너가 유지해야 할 살아 있는 적 목표 수를 반환한다. */
  getTargetAlive(): number;
  /**
   * 실험 판 적 스폰 좌표를 계산한다.
   * 비활성 상태이거나 오류로 시작이 막혀 있으면 null을 반환해 일반 스폰 경로로 넘긴다.
   */
  pickSpawnPoint(ctx: ILabSpawnContext, u: number, v: number): ILabPoint2D | null;
  /** 실험실이 HUD 라벨 글자 쓰기를 소유하고 있는지 반환한다. */
  isHudDriven(): boolean;
  /** HUD 제어 핸들을 등록하고, 자신의 핸들일 때만 해제하는 함수를 반환한다. */
  registerHudControl(handle: ILabHudControl): () => void;
}

const noopUnregister = (): void => {};

/** 실험실이 등록되지 않았을 때 사용하는 기본 구현체. 모든 동작은 일반 게임 기준으로 무효화된다. */
export const NOOP_LAB_BRIDGE: Readonly<ILabBridge> = Object.freeze({
  resolveLab: async () => {},
  isLabStage: () => false,
  pausesGameTimer: () => false,
  getTargetAlive: () => 0,
  pickSpawnPoint: () => null,
  isHudDriven: () => false,
  registerHudControl: () => noopUnregister,
});

let _activeBridge: ILabBridge = NOOP_LAB_BRIDGE;

/** 현재 활성 실험실 브리지를 반환한다. 미등록 상태면 `NOOP_LAB_BRIDGE`를 돌려준다. */
export function getLabBridge(): ILabBridge {
  return _activeBridge;
}

/** 실험실 구현체를 코어 포트에 등록한다. */
export function registerLabBridge(bridge: ILabBridge): void {
  _activeBridge = bridge;
}

/** 활성 실험실 브리지를 기본 no-op 구현체로 되돌린다(주로 테스트 정리용). */
export function resetLabBridge(): void {
  _activeBridge = NOOP_LAB_BRIDGE;
}
