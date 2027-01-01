import { Color, Node, Sprite, type SpriteFrame, UITransform } from 'cc';
import {
  createZeroPose,
  type EnemyRigKind,
  type EnemyRigPose,
  evalBulgasariPose,
  evalCheonyeoPose,
  evalDalgyalPose,
  evalDokkaebiPose,
  evalDueokshiniPose,
  evalGeuseundaePose,
  evalKumihoPose,
  phaseOffsetFromSpawnId,
  resolveRigFacing,
  rigActionDurationSec,
  rigKindForEnemy,
} from '../../logic/enemy/EnemyRigLogic';
import { LungeState } from '../../logic/enemy/MovementLogic';
import type { EnemyRigSpriteSet } from './EnemyRigSpriteSet';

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
  /** 공격·돌진 잠금 방향 X 성분 (예고·스윙·돌진·발사 중 방향 고정용). */
  lockDirX: number;
  /** 현재 돌진 상태 (불가사리 전용). */
  lungeState: LungeState;
  /** 근접·원거리·돌진 예고 진행도 [0, 1]. */
  telegraphProgress: number;
  /** 피격 플래시 강도 [0, 1]. */
  flashRatio: number;
}

/** 종별 스프라이트 표시 규격 및 2조각 어깨 피벗(Cocos +Y 위쪽) 묶음. */
interface IRigVisualSpec {
  bodySize: number;
  armSize?: number;
  pivotX?: number;
  pivotY?: number;
}

/**
 * 7종 시각 리그 표시 크기 및 2조각 피벗 상수 테이블.
 * 2조각 어깨 피벗은 Canvas(+Y 아래) → Cocos(+Y 위) 변환식
 * `pivotX = shoulder.x * scaleGame`, `pivotY = -(shoulder.y - centerY) * scaleGame` 결과를 담는다.
 */
const RIG_VISUAL_SPECS: Readonly<Record<Exclude<EnemyRigKind, 'none'>, IRigVisualSpec>> = {
  cheonyeo: { bodySize: 80 * (58 / 60) },
  // 두억시니 안 A: logicalBox 128, armBox 180, scaleGame 0.75, centerY -54, shoulder (-18, -42)
  dueokshini: { bodySize: 96, armSize: 135, pivotX: -13.5, pivotY: -9.0 },
  dalgyal: { bodySize: 80 * (50 / 60) },
  // 도깨비 안 A: logicalBox 128, armBox 148, scaleGame 73/98, centerY -49, shoulder (-16, -40)
  dokkaebi: {
    bodySize: 128 * (73 / 98),
    armSize: 148 * (73 / 98),
    pivotX: -16 * (73 / 98),
    pivotY: -9 * (73 / 98),
  },
  bulgasari: { bodySize: 120 * (66 / 86) },
  kumiho: { bodySize: 120 * (59 / 84) },
  // 재차의: logicalBox 100, armBox 100, scaleGame 0.76, centerY -40, shoulder (0, -43)
  geuseundae: { bodySize: 76, armSize: 76, pivotX: 0, pivotY: 2.28 },
};

/** 개체별 위상 시드를 초 단위로 펼치는 폭 (부유·박치기·걷기 모두 분산). */
const PHASE_SEED_SPAN_SEC = 1.8;

/**
 * 핵심 적 7종의 시각 자식 계층과 모션을 담당하는 비-Component 헬퍼.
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
  private _actionElapsed: number = -1;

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
   * @param extra F206b 신규 5종 SpriteFrame 묶음
   * @returns 시각 리그를 활성화했으면 true, 사각형 폴백이면 false
   */
  bind(
    enemyId: string,
    spawnId: number,
    cheonyeoIdle: SpriteFrame | null,
    dueokshiniBody: SpriteFrame | null,
    dueokshiniArm: SpriteFrame | null,
    extra?: EnemyRigSpriteSet | null,
  ): boolean {
    const kind = rigKindForEnemy(enemyId);
    if (kind === 'none') {
      this.deactivate();
      return false;
    }

    const frames = this._resolveFrames(
      kind,
      cheonyeoIdle,
      dueokshiniBody,
      dueokshiniArm,
      extra ?? null,
    );
    if (!frames) {
      this.deactivate();
      return false;
    }

    const spec = RIG_VISUAL_SPECS[kind];
    this._kind = kind;
    this._bodySprite.spriteFrame = frames.body;
    this._bodyTransform.setContentSize(spec.bodySize, spec.bodySize);

    if (frames.arm && spec.armSize !== undefined) {
      this._partPivot.setPosition(spec.pivotX ?? 0, spec.pivotY ?? 0, 0);
      this._partPivot.active = true;
      this._armSprite.spriteFrame = frames.arm;
      this._armTransform.setContentSize(spec.armSize, spec.armSize);
    } else {
      this._partPivot.setPosition(0, 0, 0);
      this._partPivot.active = false;
      this._armSprite.spriteFrame = null;
    }

    this._resetTransformAndClock(spawnId);
    return true;
  }

  /** 리그를 비활성화하고 슬롯 참조와 내부 상태를 비운다(풀 재사용 폴백 안전장치). */
  deactivate(): void {
    this._kind = 'none';
    this._time = 0;
    this._facing = 1;
    this._actionElapsed = -1;
    this._visualRoot.active = false;
    this._partPivot.active = false;
    this._partPivot.setPosition(0, 0, 0);
    this._bodySprite.spriteFrame = null;
    this._armSprite.spriteFrame = null;
  }

  /** 근접·원거리 공격 Fire 에지에서 단발 액션 모션(스윙·발사 반동)을 시작한다. */
  triggerAction(): void {
    if (rigActionDurationSec(this._kind) <= 0) return;
    this._actionElapsed = 0;
  }

  /**
   * 살아 있는 적의 매 프레임 모션과 방향을 갱신한다.
   * @param dt 프레임 경과시간 (sec)
   * @param input 이동·접촉·예고·돌진·피격 상태
   */
  updateAlive(dt: number, input: IEnemyRigFrameInput): void {
    if (this._kind === 'none') return;

    if (input.canAnimate) {
      this._time += dt;
      const actionDuration = rigActionDurationSec(this._kind);
      if (this._actionElapsed >= 0) {
        this._actionElapsed += dt;
        if (this._actionElapsed >= actionDuration) {
          this._actionElapsed = -1;
        }
      }
      const attackLocked =
        this._kind === 'bulgasari'
          ? input.lungeState === LungeState.Windup || input.lungeState === LungeState.Lunge
          : input.telegraphProgress > 0 || this._actionElapsed >= 0;
      this._facing = resolveRigFacing(
        this._kind,
        input.toPlayerDx,
        input.lockDirX,
        attackLocked,
        this._facing,
      );
    }

    this._evalCurrentPose(input);

    this._visualRoot.setScale(this._facing, 1, 1);
    this._bodyNode.setPosition(this._pose.offsetX, this._pose.offsetY, 0);
    this._bodyNode.setRotationFromEuler(0, 0, this._pose.bodyAngleZ);
    this._bodyNode.setScale(this._pose.scaleX, this._pose.scaleY, 1);
    if (this._partPivot.active) {
      this._partPivot.setRotationFromEuler(0, 0, this._pose.partAngleZ);
    }
  }

  /** 몸통과 활성 팔 조각 모두에 같은 틴트 색·알파를 적용한다. */
  applyColor(color: Readonly<Color>): void {
    if (this._kind === 'none') return;
    this._scratchColor.set(color.r, color.g, color.b, color.a);
    this._bodySprite.color = this._scratchColor;
    if (this._partPivot.active) {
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

  /** 현재 리그 종류에 필요한 몸통·팔 SpriteFrame 쌍을 꺼낸다(하나라도 비면 null). */
  private _resolveFrames(
    kind: Exclude<EnemyRigKind, 'none'>,
    cheonyeoIdle: SpriteFrame | null,
    dueokshiniBody: SpriteFrame | null,
    dueokshiniArm: SpriteFrame | null,
    extra: EnemyRigSpriteSet | null,
  ): { body: SpriteFrame; arm: SpriteFrame | null } | null {
    switch (kind) {
      case 'cheonyeo':
        return cheonyeoIdle ? { body: cheonyeoIdle, arm: null } : null;
      case 'dueokshini':
        return dueokshiniBody && dueokshiniArm
          ? { body: dueokshiniBody, arm: dueokshiniArm }
          : null;
      case 'dalgyal':
        return extra?.dalgyalIdle ? { body: extra.dalgyalIdle, arm: null } : null;
      case 'dokkaebi':
        return extra?.dokkaebiBody && extra?.dokkaebiArm
          ? { body: extra.dokkaebiBody, arm: extra.dokkaebiArm }
          : null;
      case 'bulgasari':
        return extra?.bulgasariIdle ? { body: extra.bulgasariIdle, arm: null } : null;
      case 'kumiho':
        return extra?.kumihoIdle ? { body: extra.kumihoIdle, arm: null } : null;
      case 'geuseundae':
        return extra?.geuseundaeBody && extra?.geuseundaeArm
          ? { body: extra.geuseundaeBody, arm: extra.geuseundaeArm }
          : null;
    }
  }

  /** 현재 리그 종류에 맞는 순수 포즈 계산 함수를 호출해 `_pose` 스크래치를 채운다. */
  private _evalCurrentPose(input: IEnemyRigFrameInput): void {
    switch (this._kind) {
      case 'cheonyeo':
        evalCheonyeoPose(this._time, input.inContact, input.flashRatio, this._pose);
        return;
      case 'dueokshini':
        evalDueokshiniPose(
          this._time,
          input.moved,
          input.telegraphProgress,
          this._actionElapsed,
          input.flashRatio,
          this._pose,
        );
        return;
      case 'dalgyal':
        evalDalgyalPose(this._time, input.moved, input.inContact, input.flashRatio, this._pose);
        return;
      case 'dokkaebi':
        evalDokkaebiPose(this._time, input.moved, input.inContact, input.flashRatio, this._pose);
        return;
      case 'bulgasari':
        evalBulgasariPose(
          this._time,
          input.moved,
          input.lungeState,
          input.telegraphProgress,
          input.flashRatio,
          this._pose,
        );
        return;
      case 'kumiho':
        evalKumihoPose(
          this._time,
          input.moved,
          input.telegraphProgress,
          this._actionElapsed,
          input.flashRatio,
          this._pose,
        );
        return;
      case 'geuseundae':
        evalGeuseundaePose(
          this._time,
          input.moved,
          input.telegraphProgress,
          this._actionElapsed,
          input.flashRatio,
          this._pose,
        );
        return;
      default:
        return;
    }
  }

  /** 리그 활성화 시 타이머·방향·회전·위치·스케일·색을 깨끗하게 초기화한다. */
  private _resetTransformAndClock(spawnId: number): void {
    this._time = phaseOffsetFromSpawnId(spawnId) * PHASE_SEED_SPAN_SEC;
    this._facing = 1;
    this._actionElapsed = -1;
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
