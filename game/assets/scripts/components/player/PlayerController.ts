import { _decorator, Component } from 'cc';
import { GameState } from '../../data/GameTypes';
import type { Facing } from '../../logic/player/PlayerLayerLogic';
import { DataManager } from '../../systems/DataManager';
import { GameManager } from '../../systems/GameManager';

const { ccclass } = _decorator;

/** 화면 중앙(0, 0)에 플레이어를 고정하고 데이터 준비 및 재생 진행 상태를 제공하는 컴포넌트. 자동 발사는 SpellCaster가 담당한다. */
@ccclass('PlayerController')
export class PlayerController extends Component {
  // 그림은 이 컴포넌트가 그리지 않는다. 방향 · 이동 · 진행 여부를 getter로 내주고, 같은 노드의
  // `PlayerLayerSync`가 층별 아틀라스의 프레임을 자식 Sprite 넷에 붙인다(G5 §2).

  private _dataReady = false;

  onLoad() {
    this.node.setPosition(0, 0, this.node.position.z);
  }

  start() {
    const dm = DataManager.instance;
    if (!dm) {
      console.error('[PlayerController] DataManager 없음 — 비활성화합니다. 씬 배선을 확인하세요.');
      this.enabled = false;
      return;
    }
    // 콜백은 씬을 넘어 살아남을 수 있으므로(로딩 중 재시작) 발화 시점에 자신이 유효한지 확인한다.
    dm.onReady(() => {
      if (!this.isValid) return;
      if (!DataManager.instance?.playerData) {
        console.error('[PlayerController] 플레이어 데이터 없음 — 대기 재생이 시작되지 않습니다.');
        return;
      }
      this._dataReady = true;
    });
  }

  /** 바라보는 방향 — 중앙 고정형 디펜스에서는 항상 정면(`front`)이다. */
  get facing(): Facing {
    return 'front';
  }

  /** 이동 여부 — 중앙 고정형 디펜스에서는 이동하지 않으므로 항상 거짓이다. */
  get isMoving(): boolean {
    return false;
  }

  /** 재생 시계를 돌려도 되는가 — 데이터 준비 완료 + Playing 상태일 때만 참이다. */
  get isTicking(): boolean {
    const gm = GameManager.instance;
    return this._dataReady && gm !== null && gm.state === GameState.Playing;
  }
}
