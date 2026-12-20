import { _decorator, Camera, Component, screen, view } from 'cc';
import { isOutsideViewBounds } from '../../logic/enemy/SpawnGeometry';

const { ccclass, property } = _decorator;

/** 화면 중앙(0, 0)에 직교 카메라를 고정하고 월드 뷰 크기(viewHalfW·viewHalfH)를 단일 출처로 제공하는 컨트롤러. */
@ccclass('CameraController')
export class CameraController extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: CameraController | null = null;

  /** 고정 직교 투영 높이(px, 뷰 세로 절반). 코드에서 못박아 장비별 재fit(F9 churn)을 막는다. */
  @property orthoHeight: number = 360;

  private _camera: Camera | null = null;
  /** 현재 가시 영역 종횡비(width / height) 캐시 — 리사이즈 이벤트 때만 갱신해 매 프레임 Size 할당을 없앤다. */
  private _aspect: number = 0;

  /**
   * 좌표가 현재 카메라 뷰 바깥 여유 범위를 벗어났는지 판정한다(정상 런타임에서 객체 할당 없음).
   * 캐시된 종횡비와 최신 `orthoHeight`로 숫자 경계만 계산하며, 경계 바깥에서 뷰 안쪽을 향해
   * 진입 중인 발사체는 유지하고 바깥으로 멀어지는 발사체만 회수한다.
   * @param x 대상 x 좌표(px)
   * @param y 대상 y 좌표(px)
   * @param dirX 이동 방향 x 성분
   * @param dirY 이동 방향 y 성분
   * @param margin 화면 밖 여유(px)
   * @param defaultHalf 카메라·화면 크기 모두 비정상일 때 쓰는 기본 절반 한계(px)
   */
  static isOutOfBounds(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    margin: number,
    defaultHalf: number,
  ): boolean {
    const cam = CameraController.instance;
    if (cam) {
      const halfW = cam.viewHalfW;
      const halfH = cam.viewHalfH;
      if (halfW > 0 && halfH > 0) {
        return isOutsideViewBounds(x, y, dirX, dirY, halfW, halfH, 0, 0, margin, defaultHalf);
      }
    }
    const size = view.getVisibleSize();
    return isOutsideViewBounds(
      x,
      y,
      dirX,
      dirY,
      0,
      0,
      size.width,
      size.height,
      margin,
      defaultHalf,
    );
  }

  /** 카메라 뷰 세로 절반(px) — 직교 투영에서 orthoHeight가 곧 뷰 절반이다. */
  get viewHalfH(): number {
    return this.orthoHeight;
  }

  /**
   * 카메라 뷰 가로 절반(px). 리사이즈 이벤트로 캐시한 창 종횡비에서 유도한다(프로젝트 설정이
   * FIXED_HEIGHT라 visibleSize의 종횡비가 실제 창 종횡비와 일치한다). 창 크기를 못 읽거나 결과가
   * 비유한값이면 **0**을 돌려주며, 호출부는 그 프레임을 건너뛴다 — Infinity/NaN 좌표의 적은 죽지도
   * 닿지도 사라지지도 않는다.
   */
  get viewHalfW(): number {
    if (!(this._aspect > 0)) this._refreshAspect();
    const half = this.orthoHeight * this._aspect;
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
    this._refreshAspect();
    // Cocos 3.8의 view.getVisibleSize()는 호출마다 new Size()를 할당하므로 리사이즈 시점에만
    // 종횡비를 갱신한다(활성 발사체 수 × 60fps 할당 제거).
    view.on('canvas-resize', this._refreshAspect, this);
    view.on('design-resolution-changed', this._refreshAspect, this);
    screen.on('window-resize', this._refreshAspect, this);
    screen.on('orientation-change', this._refreshAspect, this);
    screen.on('fullscreen-change', this._refreshAspect, this);
  }

  onDestroy() {
    view.off('canvas-resize', this._refreshAspect, this);
    view.off('design-resolution-changed', this._refreshAspect, this);
    screen.off('window-resize', this._refreshAspect, this);
    screen.off('orientation-change', this._refreshAspect, this);
    screen.off('fullscreen-change', this._refreshAspect, this);
    if (CameraController.instance === this) {
      CameraController.instance = null;
    }
  }

  /** 가시 영역 종횡비 캐시를 갱신한다. onLoad 및 화면/캔버스 리사이즈 이벤트에서 호출된다. */
  private _refreshAspect(): void {
    const size = view.getVisibleSize();
    const aspect = size.height > 0 ? size.width / size.height : 0;
    this._aspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 0;
  }
}
