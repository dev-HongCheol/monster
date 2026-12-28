import { _decorator, Component, type Node, type Prefab, type Vec3 } from 'cc';
import { SpCrystalController } from '../components/combat/SpCrystalController';
import { PoolManager } from '../components/shared/PoolManager';
import {
  MAX_ACTIVE_SP_CRYSTALS,
  selectSpMergeTarget,
  shouldSpawnSpCrystal,
} from '../logic/combat/SpCrystalLogic';
import { DataManager } from './DataManager';

const { ccclass } = _decorator;

/** SP 결정 풀링, 활성 80개 상한 고액 병합, 기본 흡수 반경 캐시, 라운드 누적 SP를 관리하는 싱글톤 */
@ccclass('SpDropManager')
export class SpDropManager extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: SpDropManager | null = null;

  /** 이번 라운드 동안 흡수·회수한 SP 누적 수집량 */
  private _collectedAmount = 0;
  /**
   * SP 결정 재사용 풀. 첫 드롭 시 lazy 생성한다. 씬마다 재생성되는 이 매니저가 소유하므로
   * 씬 리로드(재시작) 시 풀이 노드 트리와 함께 폐기돼 stale 노드 참조가 남지 않는다.
   */
  private _crystalPool: PoolManager | null = null;
  /** 현재 화면에 활성화된 SP 결정 목록 — 상한 80개 병합과 라운드 종료 일괄 회수에 사용한다. */
  private readonly _activeCrystals: SpCrystalController[] = [];
  /** 병합 대상 탐색용 재사용 후보 버퍼 — 상한 초과 드롭마다 임시 객체 배열 할당을 막는다. */
  private readonly _mergeCandidates: { x: number; y: number; value: number }[] = [];
  /** 흡수 콜백 — 매 스폰마다 closure를 새로 만들지 않도록 1회 바인딩해 재사용. */
  private readonly _absorb = (spValue: number, node: Node, ctrl: SpCrystalController): void => {
    this._removeActive(ctrl);
    this.addCollected(spValue);
    this._crystalPool?.release(node);
  };
  /**
   * 데이터 로드 시점에 잡아 두는 기본 흡수 반경(player.json). 아래 `_pickupRadius`가 화살표 함수
   * 필드라 조기 return을 쓸 수 없어, 거기서 싱글톤을 역참조하면 없을 때 `?? 0`밖에 선택지가 없고
   * 그건 흡수 반경 0 — **SP 결정을 영영 못 줍는** 조용한 파괴다. 그래서 값을 미리 캐시해
   * 그 함수가 싱글톤을 아예 안 보게 만든다. SP 결정은 데이터 준비 이후에만 생기므로 순서가 보장된다.
   */
  private _basePickupRadius = 0;
  /**
   * 현재 흡수 반경 getter — 매 스폰마다 새 closure를 만들지 않도록 1회 바인딩해 재사용한다.
   */
  private readonly _pickupRadius = (): number => this._basePickupRadius;
  /** 게임 진행 여부 콜백 (부팅 시 GameManager가 주입) — SP 결정의 GameManager 역참조를 끊는다. */
  private _isPlaying: (() => boolean) | null = null;
  /** 진행 여부 확인 래퍼 — 매 스폰마다 새 closure를 만들지 않도록 1회 바인딩해 재사용한다. */
  private readonly _checkPlaying = (): boolean => this._isPlaying?.() ?? false;

  /** 이번 라운드 동안 흡수·회수한 SP 누적 수집량 */
  get collectedAmount(): number {
    return this._collectedAmount;
  }

  /** 현재 활성 추적 중인 SP 결정 수 */
  get activeCrystalCount(): number {
    return this._activeCrystals.length;
  }

  onLoad() {
    SpDropManager.instance = this;
  }

  start() {
    const dm = DataManager.instance;
    if (!dm) {
      // 다른 소비처와 달리 enabled=false를 하지 않는다 — 이 매니저는 update()가 없어 끌 것이 없고,
      // instance는 살아 있어야 소비처(SP 결정 스폰)가 정상 경로를 탄다.
      console.error(
        '[SpDropManager] DataManager 없음 — 드롭 픽업 반경이 초기화되지 않습니다. 씬 배선을 확인하세요.',
      );
      return;
    }
    // 콜백은 씬을 넘어 살아남을 수 있으므로(로딩 중 재시작) 발화 시점에 자신이 유효한지 확인하고,
    // 클로저 안에서는 내로잉이 살아남지 않으므로 싱글톤을 다시 받는다.
    dm.onReady(() => {
      if (!this.isValid) return;
      const player = DataManager.instance?.playerData;
      if (!player) {
        console.error(
          '[SpDropManager] 플레이어 데이터 없음 — 드롭 픽업 반경을 초기화할 수 없습니다.',
        );
        return;
      }
      this._basePickupRadius = player.pickupRadius;
    });
  }

  onDestroy() {
    this._isPlaying = null;
    this._activeCrystals.length = 0;
    this._mergeCandidates.length = 0;
    this._crystalPool = null;
    if (SpDropManager.instance === this) {
      SpDropManager.instance = null;
    }
  }

  /**
   * SP 결정 비행 가드에 사용할 게임 진행 여부 콜백을 등록한다.
   * @param isPlaying 현재 게임이 Playing 상태인지 반환하는 콜백
   */
  setIsPlaying(isPlaying: () => boolean): void {
    this._isPlaying = isPlaying;
  }

  /**
   * 흡수·회수한 SP 수량을 라운드 누적 수집량에 더한다.
   * @param amount 수집량 (유한한 양수만 반영, 0 이하·NaN·Infinity는 무시)
   */
  addCollected(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this._collectedAmount += amount;
  }

  /**
   * SP 결정을 풀에서 꺼내 지정 위치에 스폰하거나, 활성 상한(80개) 도달 시 기존 결정에 제자리 병합한다.
   * 풀은 첫 호출 때 주어진 prefab/parent로 lazy 생성되며, 이후 호출의 prefab/parent는
   * 무시된다(모든 SP 결정은 동일한 프리팹·Canvas를 쓴다). 흡수 시 SP 가산·풀 반환은 이 매니저가
   * `_absorb`로 처리하므로 SpCrystalController는 매니저를 참조하지 않는다(순환 import 차단).
   * @param prefab SP 결정 프리팹 (SpCrystal.prefab — EnemyController의 @property를 전달)
   * @param parent 노드를 부착할 부모 (적이 속한 Canvas)
   * @param pos 스폰 위치 (적 사망 위치)
   * @param value 이 결정이 주는 SP 수량 (0 이하면 스폰 생략)
   * @param playerNode 자석 비행 및 흡수 판정 대상 플레이어 노드
   */
  spawnSpCrystal(
    prefab: Prefab,
    parent: Node,
    pos: Readonly<Vec3>,
    value: number,
    playerNode: Node,
  ): void {
    if (!shouldSpawnSpCrystal(value)) return;

    this._pruneActiveCrystals();
    if (this._activeCrystals.length >= MAX_ACTIVE_SP_CRYSTALS) {
      this._fillMergeCandidates();
      const targetIdx = selectSpMergeTarget(
        this._mergeCandidates,
        pos.x,
        pos.y,
        MAX_ACTIVE_SP_CRYSTALS,
      );
      if (targetIdx !== null && this._activeCrystals[targetIdx]?.mergeSp(value)) {
        return;
      }
    }

    if (!this._crystalPool) this._crystalPool = new PoolManager(prefab, parent);
    const node = this._crystalPool.acquire();
    node.setPosition(pos);
    const ctrl = node.getComponent(SpCrystalController);
    if (!ctrl) {
      this._crystalPool.release(node);
      return;
    }
    ctrl.init(playerNode, value, this._pickupRadius, this._absorb, this._checkPlaying);
    this._activeCrystals.push(ctrl);
  }

  /**
   * 라운드 종료 정산 직전 공중에 남은 모든 미흡수 SP 결정을 일괄 회수해 누적치에 합산한다.
   * 씬 전환 직전에만 호출하므로 죽음 연출 중 화면이 흔들리지 않으며, 결정별 멱등 잠금으로 이중 흡수를 막는다.
   * @returns 이번에 추가 회수한 총 SP 수량
   */
  collectRemainingSp(): number {
    let recovered = 0;
    for (let i = 0; i < this._activeCrystals.length; i++) {
      const ctrl = this._activeCrystals[i];
      if (!ctrl.isValid || !ctrl.node.activeInHierarchy) continue;
      recovered += ctrl.consumeUnabsorbed();
    }
    this._activeCrystals.length = 0;
    this._mergeCandidates.length = 0;
    this.addCollected(recovered);
    return recovered;
  }

  /** 파괴·비활성화·이미 흡수된 낡은 결정 항목을 활성 목록에서 정리한다. */
  private _pruneActiveCrystals(): void {
    for (let i = this._activeCrystals.length - 1; i >= 0; i--) {
      const ctrl = this._activeCrystals[i];
      if (ctrl.isValid && ctrl.node.activeInHierarchy && !ctrl.isAbsorbed) continue;
      const last = this._activeCrystals.length - 1;
      if (i !== last) this._activeCrystals[i] = this._activeCrystals[last];
      this._activeCrystals.pop();
    }
  }

  /** 활성 결정 1개를 찾아 끝 요소와 맞바꿔 목록에서 뺀다(뒤쪽 요소 이동 회피). */
  private _removeActive(ctrl: SpCrystalController): void {
    const idx = this._activeCrystals.indexOf(ctrl);
    if (idx === -1) return;
    const last = this._activeCrystals.length - 1;
    if (idx !== last) this._activeCrystals[idx] = this._activeCrystals[last];
    this._activeCrystals.pop();
  }

  /** 재사용 버퍼에 현재 활성 결정의 위치와 SP 수량을 채운다. */
  private _fillMergeCandidates(): void {
    const count = this._activeCrystals.length;
    for (let i = 0; i < count; i++) {
      const ctrl = this._activeCrystals[i];
      const pos = ctrl.node.position;
      const slot = this._mergeCandidates[i];
      if (slot) {
        slot.x = pos.x;
        slot.y = pos.y;
        slot.value = ctrl.spValue;
      } else {
        this._mergeCandidates.push({ x: pos.x, y: pos.y, value: ctrl.spValue });
      }
    }
    this._mergeCandidates.length = count;
  }
}
