import { _decorator, Camera, Component, view } from 'cc';
import { isOutsideViewBounds } from '../logic/SpawnGeometry';

const { ccclass, property } = _decorator;

/** 화면 중앙(0, 0)에 직교 카메라를 고정하고 월드 뷰 크기(viewHalfW·viewHalfH)를 단일 출처로 제공하는 컨트롤러. */
@ccclass('CameraController')
export class CameraController extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: CameraController | null = null;

  /** 고정 직교 투영 높이(px, 뷰 세로 절반). 코드에서 못박아 장비별 재fit(F9 churn)을 막는다. */
  @property orthoHeight: number = 360;

  private _camera: Camera | null = null;

  /**
   * 좌표가 현재 카메라 뷰 바깥 여유 범위를 벗어났는지 판정한다(객체 할당 없음).
   * 매 프레임 최신 카메라 뷰 크기를 읽으므로 비행 중 창 리사이즈나 비교판 `orthoHeight` 확대 시에도
   * 발사체가 옛 한계에 갇혀 화면 안에서 조기 소멸하지 않는다.
   * @param x 대상 x 좌표(px)
   * @param y 대상 y 좌표(px)
   * @param margin 화면 밖 여유(px)
   * @param defaultHalf 카메라·화면 크기 모두 비정상일 때 쓰는 기본 절반 한계(px)
   */
  static isOutOfBounds(x: number, y: number, margin: number, defaultHalf: number): boolean {
    const cam = CameraController.instance;
    if (cam) {
      const halfW = cam.viewHalfW;
      const halfH = cam.viewHalfH;
      if (halfW > 0 && halfH > 0) {
        return isOutsideViewBounds(x, y, halfW, halfH, 0, 0, margin, defaultHalf);
      }
    }
    const size = view.getVisibleSize();
    return isOutsideViewBounds(x, y, 0, 0, size.width, size.height, margin, defaultHalf);
  }

  /** 카메라 뷰 세로 절반(px) — 직교 투영에서 orthoHeight가 곧 뷰 절반이다. */
  get viewHalfH(): number {
    return this.orthoHeight;
  }

  /**
   * 카메라 뷰 가로 절반(px). 창 종횡비에서 유도한다(프로젝트 설정이 FIXED_HEIGHT라 visibleSize의
   * 종횡비가 실제 창 종횡비와 일치한다). 창 크기를 못 읽거나 결과가 비유한값이면 **0**을 돌려주며,
   * 호출부는 그 프레임을 건너뛴다 — Infinity/NaN 좌표의 적은 죽지도 닿지도 사라지지도 않는다.
   * 유한성 검사를 결과에 직접 거는 이유는 `NaN <= 0`이 false라 크기 검사만으로는 새기 때문이다.
   */
  get viewHalfW(): number {
    const size = view.getVisibleSize();
    if (!(size.height > 0)) return 0;
    const half = this.orthoHeight * (size.width / size.height);
    return Number.isFinite(half) && half > 0 ? half : 0;
  }

  onLoad() {
    this._camera = this.getComponent(Camera);
    if (!this._camera) {
      console.error(
        '[CameraController] Camera 컴포넌트 없음 — 비활성화합니다. 씬 배선을 확인하세요.',
      );
      this.enabled = false;
      return;
    }
    CameraController.instance = this;
    // orthoHeight를 코드에서 고정 — 에디터/장비별 _orthoHeight 재계산(F9 churn)을 차단한다.
    this._camera.orthoHeight = this.orthoHeight;
    this.node.setPosition(0, 0, this.node.position.z);
  }

  onDestroy() {
    if (CameraController.instance === this) {
      CameraController.instance = null;
    }
  }
}
