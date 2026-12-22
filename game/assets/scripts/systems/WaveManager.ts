import { _decorator, Component } from 'cc';
import { GameState } from '../data/GameTypes';
import { getLabBridge } from '../logic/shared/LabPort';
import { GameManager } from './GameManager';

const { ccclass, property } = _decorator;

/** 타이머 기반 웨이브 진행을 관리하는 싱글톤 */
@ccclass('WaveManager')
export class WaveManager extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: WaveManager | null = null;

  /** 웨이브당 지속 시간 (sec). 테스트 편의로 60(1분) — 출시 전 밸런싱에서 재검토. */
  @property waveDuration: number = 60;

  private _waveNumber: number = 0;
  private _waveTimer: number = 0;
  private _started: boolean = false;

  get waveNumber() {
    return this._waveNumber;
  }
  get waveTimer() {
    return this._waveTimer;
  }

  onLoad() {
    WaveManager.instance = this;
  }

  onDestroy() {
    if (WaveManager.instance === this) {
      WaveManager.instance = null;
    }
  }

  /** 게임 시작 시 웨이브 번호를 1로 설정하고 타이머를 초기화한다. */
  startWave() {
    this._waveNumber = 1;
    this._waveTimer = this.waveDuration;
    this._started = true;
  }

  // 웨이브 타이머를 감소시키고, 만료되면 웨이브 번호를 올린 뒤 타이머를 리셋한다
  update(dt: number) {
    if (!this._started) return;
    const gm = GameManager.instance;
    if (!gm) return;
    if (gm.state !== GameState.Playing) return;
    // 실험 판은 웨이브를 올리지 않는다 — 웨이브가 오르면 스폰 표의 적 종류가 바뀌어 같은 회차
    // 안에서도 적 비용이 달라지고, 비교판에는 웨이브 사건이 섞여 이펙트를 가린다
    if (getLabBridge().isLabStage()) return;
    this._waveTimer -= dt;
    if (this._waveTimer <= 0) {
      this._waveNumber++;
      this._waveTimer = this.waveDuration;
    }
  }
}
