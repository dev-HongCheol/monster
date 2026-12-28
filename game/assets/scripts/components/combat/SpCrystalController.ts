import { _decorator, Color, Component, Node, Sprite } from 'cc';
import {
  resolveSpCrystalVisual,
  SP_CRYSTAL_VISUALS,
  shouldSpawnSpCrystal,
  stepSpCrystal,
} from '../../logic/combat/SpCrystalLogic';

const { ccclass, property } = _decorator;

/** 고액 티어별 Color 캐시 — 병합·재사용 시 매 프레임 Color 객체 할당을 없앤다. */
const TIER_COLORS: readonly [Color, Color, Color] = [
  new Color(
    SP_CRYSTAL_VISUALS[0].colorRgb[0],
    SP_CRYSTAL_VISUALS[0].colorRgb[1],
    SP_CRYSTAL_VISUALS[0].colorRgb[2],
    255,
  ),
  new Color(
    SP_CRYSTAL_VISUALS[1].colorRgb[0],
    SP_CRYSTAL_VISUALS[1].colorRgb[1],
    SP_CRYSTAL_VISUALS[1].colorRgb[2],
    255,
  ),
  new Color(
    SP_CRYSTAL_VISUALS[2].colorRgb[0],
    SP_CRYSTAL_VISUALS[2].colorRgb[1],
    SP_CRYSTAL_VISUALS[2].colorRgb[2],
    255,
  ),
];

/** 적 사망 시 드롭되는 SP 결정. 짧은 대기 후 중앙 플레이어로 가속 비행해 흡수된다. */
@ccclass('SpCrystalController')
export class SpCrystalController extends Component {
  /** 추적 대상 플레이어 노드 (스폰 시 코드로 설정) */
  @property(Node) playerNode: Node | null = null;
  /** 이 결정이 주는 SP 수량 */
  @property spValue: number = 10;
  /** 자동 흡수 반경 (units) — getter 미주입 시 폴백. 실사용 반경은 init의 getPickupRadius. */
  @property pickupRadius: number = 50;

  /**
   * 흡수 시 호출할 콜백 (init에서 주입). SP 가산·활성 목록 제거·풀 반환은 소유자(SpDropManager)가
   * 책임진다 — SpCrystalController가 SpDropManager를 직접 참조하지 않도록 역주입해
   * 순환 import를 끊는다. null이면 destroy로 폴백.
   */
  private _onAbsorb: ((spValue: number, node: Node, ctrl: SpCrystalController) => void) | null =
    null;
  /**
   * 현재 흡수 반경을 돌려주는 getter (init에서 주입). null이면 `@property pickupRadius`로 폴백.
   */
  private _getPickupRadius: (() => number) | null = null;
  /**
   * 현재 게임이 Playing 상태인지 돌려주는 콜백 (init에서 주입). GameManager 직접 참조로 생기는
   * 3-노드 순환 import를 끊는다.
   */
  private _isPlaying: (() => boolean) | null = null;
  private _sprite: Sprite | null = null;
  /** 스폰 이후 경과 시간 (sec) — 자석 지연·가속 계산에 사용한다. */
  private _ageSec: number = 0;
  /** 이미 흡수 처리됐는지 — 이중 흡수 방어(멱등). */
  private _absorbed: boolean = false;

  /** 이미 흡수 또는 라운드 종료 정산 처리된 결정인지 여부. */
  get isAbsorbed(): boolean {
    return this._absorbed;
  }

  onLoad() {
    this._sprite = this.getComponent(Sprite);
  }

  onDestroy() {
    this._isPlaying = null;
    this._getPickupRadius = null;
    this._onAbsorb = null;
  }

  /**
   * SP 결정을 초기화한다. 풀에서 꺼낸 직후(또는 instantiate 직후) 반드시 호출한다.
   * 재사용 노드의 상태(추적 대상·SP 수량·스폰 후 경과 시간·시각 스케일/색)를 매번 새로 설정한다.
   * @param playerNode 자석 추적 및 흡수 판정 대상 플레이어 노드
   * @param spValue 흡수 시 가산할 SP 수량
   * @param getPickupRadius 현재 흡수 반경을 돌려주는 getter
   * @param onAbsorb 흡수 시 호출할 콜백 (SP 수량·노드·컴포넌트 전달)
   * @param isPlaying 현재 게임이 Playing 상태인지 반환하는 콜백
   */
  init(
    playerNode: Node,
    spValue: number,
    getPickupRadius: () => number,
    onAbsorb: (spValue: number, node: Node, ctrl: SpCrystalController) => void,
    isPlaying: () => boolean,
  ): void {
    this.playerNode = playerNode;
    this.spValue = spValue;
    this._getPickupRadius = getPickupRadius;
    this._onAbsorb = onAbsorb;
    this._isPlaying = isPlaying;
    this._ageSec = 0;
    this._absorbed = false;
    this._applyVisual();
  }

  /**
   * 활성 상한 초과 시 신규 드롭 SP를 이 결정에 제자리 합산하고 고액 시각 단계를 갱신한다.
   * @param amount 합산할 SP 수량 (유한 양수만 반영)
   * @returns 병합에 성공하면 true, 이미 흡수됐거나 비정상 수량이면 false
   */
  mergeSp(amount: number): boolean {
    if (this._absorbed || !shouldSpawnSpCrystal(amount)) return false;
    this.spValue += amount;
    this._applyVisual();
    return true;
  }

  /**
   * 라운드 종료 정산 시 공중에 남은 미흡수 SP를 멱등하게 1회 회수하고 흡수 완료로 잠근다.
   * @returns 회수한 SP 수량 (이미 흡수됐거나 비정상 수량이면 0)
   */
  consumeUnabsorbed(): number {
    if (this._absorbed) return 0;
    this._absorbed = true;
    return shouldSpawnSpCrystal(this.spValue) ? this.spValue : 0;
  }

  // Playing 상태에서만 자석 비행 이동 → 흡수 반경 도달 시 콜백으로 SP 가산 및 풀 반환
  update(dt: number) {
    // 일시정지(Paused) 등 비-Playing 상태에서는 비행·흡수를 멈춘다.
    if (!this._isPlaying?.()) return;
    if (this._absorbed || !this.playerNode || !this.playerNode.isValid) return;

    const radius = this._getPickupRadius ? this._getPickupRadius() : this.pickupRadius;
    const pos = this.node.position;
    const targetPos = this.playerNode.position;
    const next = stepSpCrystal(pos.x, pos.y, targetPos.x, targetPos.y, this._ageSec, dt, radius);
    this._ageSec = next.ageSec;
    this.node.setPosition(next.x, next.y, pos.z);

    if (next.absorbed) {
      this._absorbed = true;
      if (this._onAbsorb) this._onAbsorb(this.spValue, this.node, this);
      else this.node.destroy();
    }
  }

  /** 현재 누적 SP 수량에 맞춰 노드 스케일과 스프라이트 색을 갱신한다. */
  private _applyVisual(): void {
    const visual = resolveSpCrystalVisual(this.spValue);
    this.node.setScale(visual.scale, visual.scale, 1);
    if (!this._sprite) this._sprite = this.getComponent(Sprite);
    if (this._sprite) this._sprite.color = TIER_COLORS[visual.tier];
  }
}
