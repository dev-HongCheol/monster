import { Color, Node, Sprite, type SpriteFrame, UITransform } from 'cc';
import {
  createZeroPose,
  DUEOK_SWING_TOTAL_SEC,
  type EnemyRigKind,
  type EnemyRigPose,
  evalCheonyeoPose,
  evalDueokshiniPose,
  phaseOffsetFromSpawnId,
  resolveRigFacing,
  rigKindForEnemy,
} from '../../logic/enemy/EnemyRigLogic';

/** 살아 있는 적의 매 프레임 리그 갱신 입력값. */
export interface IEnemyRigFrameInput {
  /** 정지·빙결 시 false — 모션 재생 시간과 방향 전환을 동결한다. */
  canAnimate: boolean;
  /** 이번 프레임 실제 위치가 이동했는지 여부. */
  moved: boolean;
  /** 적→플레이어 수평 거리 (px, 프레임률·속도 독립 좌우 반전용). */
  toPlayerDx: number;
  /** 플레이어 외곽 경계 접촉 여부. */
  inContact: boolean;
  /** 공격 잠금 방향 X 성분 (두억시니 예고·스윙 중 방향 고정용). */
  lockDirX: number;
  /** 근접 공격 예고 진행도 [0, 1]. */
  telegraphProgress: number;
  /** 피격 플래시 강도 [0, 1]. */
  flashRatio: number;
}

/** 처녀귀신(1조각) 스프라이트 표시 규격 묶음. */
const CHEONYEO_VISUAL = {
  /** 표시 정사각형 한 변 (80 논리 단위 × 58/60 → 실루엣 높이 ≈ 58px). */
  spriteSize: 80 * (58 / 60),
} as const;

/** 두억시니(2조각) 스프라이트 표시 규격·피벗 묶음. */
const DUEOK_VISUAL = {
  /** 몸통 표시 정사각형 한 변 (128 논리 단위 × 0.75 → 96px, 실루엣 높이 ≈ 75px). */
  bodySpriteSize: 96,
  /** 팔 표시 정사각형 한 변 (160 논리 단위 × 0.75 → 120px, 몸통과 월드 축척 1:1). */
  armSpriteSize: 120,
  /** 어깨 피벗 로컬 X 오프셋 (-16 × 0.75). */
  pivotOffsetX: -12,
} as const;

/** 개체별 위상 시드를 초 단위로 펼치는 폭 (부유·박치기 0.45s·걷기 0.8s 모두 분산). */
const PHASE_SEED_SPAN_SEC = 1.8;

/**
 * 파일럿 적(처녀귀신·두억시니)의 시각 자식 계층과 모션을 담당하는 비-Component 헬퍼.
 * 루트 Enemy.node의 판정 좌표는 건드리지 않고 VisualRoot 아래 자식에만 반전·기울임·박치기를 적용한다.
 */
export class EnemyVisualRig {
  private readonly _visualRoot: Node;
  private readonly _bodyNode: Node;
  private readonly _bodyTransform: UITransform;
  private readonly _bodySprite: Sprite;
  private readonly _partPivot: Node;
  private readonly _armNode: Node;
  private readonly _armTransform: UITransform;
  private readonly _armSprite: Sprite;
  private readonly _pose: EnemyRigPose = createZeroPose();
  private readonly _scratchColor: Color = new Color(255, 255, 255, 255);

  private _kind: EnemyRigKind = 'none';
  private _time: number = 0;
  private _facing: 1 | -1 = 1;
  private _swingElapsed: number = -1;

  constructor(hostNode: Node) {
    const layer = hostNode.layer;

    this._visualRoot = new Node('VisualRoot');
    this._visualRoot.layer = layer;
    this._visualRoot.active = false;
    hostNode.addChild(this._visualRoot);

    this._bodyNode = new Node('BodySprite');
    this._bodyNode.layer = layer;
    this._bodyTransform = this._bodyNode.addComponent(UITransform);
    this._bodyTransform.setAnchorPoint(0.5, 0.5);
    this._bodySprite = this._bodyNode.addComponent(Sprite);
    // 투명 여백이 잘리면 캔버스 중심 피벗이 어긋나므로 Trim을 끄고 크기를 고정한다.
    this._bodySprite.trim = false;
    this._bodySprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this._visualRoot.addChild(this._bodyNode);

    this._partPivot = new Node('PartPivot');
    this._partPivot.layer = layer;
    this._partPivot.setPosition(DUEOK_VISUAL.pivotOffsetX, 0, 0);
    this._partPivot.active = false;
    this._bodyNode.addChild(this._partPivot);

    this._armNode = new Node('ArmSprite');
    this._armNode.layer = layer;
    this._armTransform = this._armNode.addComponent(UITransform);
    this._armTransform.setAnchorPoint(0.5, 0.5);
    this._armSprite = this._armNode.addComponent(Sprite);
    this._armSprite.trim = false;
    this._armSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this._partPivot.addChild(this._armNode);
  }

  /**
   * 풀 재사용마다 적 종류와 스프라이트 슬롯을 연결하고 모든 리그 상태를 초기화한다.
   * @param enemyId enemies.json id
   * @param spawnId 개체 식별자 (위상 분산 시드)
   * @param cheonyeoIdle 처녀귀신 1조각 SpriteFrame
   * @param dueokshiniBody 두억시니 몸통 SpriteFrame
   * @param dueokshiniArm 두억시니 앞팔+몽둥이 SpriteFrame
   * @returns 파일럿 리그를 활성화했으면 true, 사각형 폴백이면 false
   */
  bind(
    enemyId: string,
    spawnId: number,
    cheonyeoIdle: SpriteFrame | null,
    dueokshiniBody: SpriteFrame | null,
    dueokshiniArm: SpriteFrame | null,
  ): boolean {
    const kind = rigKindForEnemy(enemyId);
    if (kind === 'cheonyeo' && cheonyeoIdle) {
      this._kind = 'cheonyeo';
      this._bodySprite.spriteFrame = cheonyeoIdle;
      this._bodyTransform.setContentSize(CHEONYEO_VISUAL.spriteSize, CHEONYEO_VISUAL.spriteSize);
      this._partPivot.active = false;
      this._armSprite.spriteFrame = null;
      this._resetTransformAndClock(spawnId);
      return true;
    }
    if (kind === 'dueokshini' && dueokshiniBody && dueokshiniArm) {
      this._kind = 'dueokshini';
      this._bodySprite.spriteFrame = dueokshiniBody;
      this._bodyTransform.setContentSize(DUEOK_VISUAL.bodySpriteSize, DUEOK_VISUAL.bodySpriteSize);
      this._partPivot.setPosition(DUEOK_VISUAL.pivotOffsetX, 0, 0);
      this._partPivot.active = true;
      this._armSprite.spriteFrame = dueokshiniArm;
      this._armTransform.setContentSize(DUEOK_VISUAL.armSpriteSize, DUEOK_VISUAL.armSpriteSize);
      this._resetTransformAndClock(spawnId);
      return true;
    }
    this.deactivate();
    return false;
  }

  /** 리그를 비활성화하고 슬롯 참조와 내부 상태를 비운다(풀 재사용 폴백 안전장치). */
  deactivate(): void {
    this._kind = 'none';
    this._time = 0;
    this._facing = 1;
    this._swingElapsed = -1;
    this._visualRoot.active = false;
    this._partPivot.active = false;
    this._bodySprite.spriteFrame = null;
    this._armSprite.spriteFrame = null;
  }

  /** 두억시니 근접 공격 Fire 에지에서 내려찍기 스윙을 시작한다. */
  triggerSwing(): void {
    if (this._kind !== 'dueokshini') return;
    this._swingElapsed = 0;
  }

  /**
   * 살아 있는 적의 매 프레임 모션과 방향을 갱신한다.
   * @param dt 프레임 경과시간 (sec)
   * @param input 이동·접촉·예고·피격 상태
   */
  updateAlive(dt: number, input: IEnemyRigFrameInput): void {
    if (this._kind === 'none') return;

    if (input.canAnimate) {
      this._time += dt;
      if (this._swingElapsed >= 0) {
        this._swingElapsed += dt;
        if (this._swingElapsed >= DUEOK_SWING_TOTAL_SEC) {
          this._swingElapsed = -1;
        }
      }
      const attackLocked = input.telegraphProgress > 0 || this._swingElapsed >= 0;
      this._facing = resolveRigFacing(
        this._kind,
        input.toPlayerDx,
        input.lockDirX,
        attackLocked,
        this._facing,
      );
    }

    if (this._kind === 'cheonyeo') {
      evalCheonyeoPose(this._time, input.inContact, input.flashRatio, this._pose);
    } else {
      evalDueokshiniPose(
        this._time,
        input.moved,
        input.telegraphProgress,
        this._swingElapsed,
        input.flashRatio,
        this._pose,
      );
    }

    this._visualRoot.setScale(this._facing, 1, 1);
    this._bodyNode.setPosition(this._pose.offsetX, this._pose.offsetY, 0);
    this._bodyNode.setRotationFromEuler(0, 0, this._pose.bodyAngleZ);
    this._bodyNode.setScale(this._pose.scaleX, this._pose.scaleY, 1);
    if (this._kind === 'dueokshini') {
      this._partPivot.setRotationFromEuler(0, 0, this._pose.partAngleZ);
    }
  }

  /** 몸통과 활성 팔 조각 모두에 같은 틴트 색·알파를 적용한다. */
  applyColor(color: Readonly<Color>): void {
    if (this._kind === 'none') return;
    this._scratchColor.set(color.r, color.g, color.b, color.a);
    this._bodySprite.color = this._scratchColor;
    if (this._kind === 'dueokshini') {
      this._armSprite.color = this._scratchColor;
    }
  }

  /**
   * 사망 단조 축소 스케일과 페이드 색·알파를 시각 루트와 모든 조각에 적용한다.
   * @param scale deathScale 결과 배율
   * @param color 페이드 알파가 적용된 색
   */
  applyDeath(scale: number, color: Readonly<Color>): void {
    if (this._kind === 'none') return;
    this._visualRoot.setScale(this._facing * scale, scale, 1);
    this.applyColor(color);
  }

  /** 리그 활성화 시 타이머·방향·회전·위치·스케일·색을 깨끗하게 초기화한다. */
  private _resetTransformAndClock(spawnId: number): void {
    this._time = phaseOffsetFromSpawnId(spawnId) * PHASE_SEED_SPAN_SEC;
    this._facing = 1;
    this._swingElapsed = -1;
    this._visualRoot.active = true;
    this._visualRoot.setScale(1, 1, 1);
    this._bodyNode.setPosition(0, 0, 0);
    this._bodyNode.setRotationFromEuler(0, 0, 0);
    this._bodyNode.setScale(1, 1, 1);
    this._partPivot.setRotationFromEuler(0, 0, 0);
    this._scratchColor.set(255, 255, 255, 255);
    this.applyColor(this._scratchColor);
  }
}
