import { _decorator, CCString, Color, Component, Node, Prefab, Sprite, Vec3 } from 'cc';
import {
  GameState,
  type ISpellData,
  type ISpellRuntimeStats,
  SpellPattern,
} from '../../data/GameTypes';
import { ControlStrength, shouldApplyControl } from '../../logic/combat/StatusEffectLogic';
import { getLabBridge, type ILabNodePool, type ILabVfxSink } from '../../logic/shared/LabPort';
import { selectExplosionHits } from '../../logic/spell/ExplosionLogic';
import { FireSchedulerLogic } from '../../logic/spell/FireSchedulerLogic';
import {
  createProjectileCastState,
  type IProjectileCastState,
} from '../../logic/spell/GrowthStatLogic';
import { LoadoutLogic } from '../../logic/spell/LoadoutLogic';
import { OrbitLogic } from '../../logic/spell/OrbitLogic';
import {
  buildFirePlan,
  isImplementedSpellPattern,
  type ShotSpec,
} from '../../logic/spell/SpellPatternLogic';
import { spellCategoryColor } from '../../logic/spell/SpellVisual';
import { DataManager } from '../../systems/DataManager';
import { GameManager } from '../../systems/GameManager';
import { GrowthStatProvider } from '../../systems/GrowthStatProvider';
import { PoolManager } from '../shared/PoolManager';
import { Projectile, type ProjectileExplosion, type ProjectileStatus } from './Projectile';

const { ccclass, property } = _decorator;

/** 폭발 VFX 표시 시간 (sec) — 이 시간 뒤 풀로 반환. */
const EXPLOSION_VFX_DURATION = 0.25;
/** 폭발 VFX 기준 반경 — 이 반경에서 스케일 1. 유효 반경에 비례해 VFX를 키운다(범위 강화 시 커짐). */
const EXPLOSION_VFX_BASE_RADIUS = 70;
/** 노바 VFX 표시 시간 (sec) — 이 시간 뒤 풀로 반환. */
const NOVA_VFX_DURATION = 0.25;
/** 노바 VFX 기준 반경 — 이 반경에서 스케일 1. 유효 반경에 비례해 VFX를 키운다(범위 강화 시 커짐). frost_nova 기본 반경과 동일. */
const NOVA_VFX_BASE_RADIUS = 120;
/** 오브 VFX 기준 반경 — 이 반경에서 스케일 1. 유효 오브 크기에 비례해 스케일(범위 강화 시 커짐). inferno 기본 오브 크기와 동일. */
const ORB_VFX_BASE_RADIUS = 14;

/** spells.json `onHitStatus.kind` 문자열 → CC 강도(`ControlStrength`) 매핑. */
const STATUS_KIND_STRENGTH: Record<'stun' | 'slow' | 'freeze', ControlStrength> = {
  stun: ControlStrength.Stun,
  slow: ControlStrength.Slow,
  freeze: ControlStrength.Freeze,
};

/**
 * 로드아웃(보유 마법)을 들고 보유 마법 전부를 각자 쿨다운으로 자동 발사하는 컴포넌트.
 * 발사 기준 위치는 부착된 노드(Player)의 위치다.
 *
 * - LoadoutLogic + FireSchedulerLogic 소유
 * - 매 프레임 스케줄러 tick → 가장 가까운 적을 향해 준비된 마법만 발사
 * - GrowthStatProvider.getSpellRuntimeStats가 계산한 완제품 eff* 수치만 소비(이중 배율 방지)
 */
@ccclass('SpellCaster')
export class SpellCaster extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: SpellCaster | null = null;

  /**
   * 시전에 필요한 매니저 셋 — start()에서 한 번 받아 둔다. 이후 update()가 진입부에서 이 셋을
   * 한 번 확인하고, 헬퍼에는 **인자로 넘긴다**(헬퍼마다 다시 가드하면 "폭발 없는 파이어볼" 같은
   * 조용한 폴백이 생긴다).
   */
  private _gm: GameManager | null = null;
  private _dm: DataManager | null = null;
  private _growth: GrowthStatProvider | null = null;
  /** GameManager에 등록한 보유 마법 목록 공급자 해제 함수. */
  private _unregisterOwnedSpells: (() => void) | null = null;

  /** 발사체 프리팹 (인스펙터에서 연결) */
  @property(Prefab) bulletPrefab: Prefab | null = null;
  /** 발사체가 생성될 부모 노드 (인스펙터에서 연결) */
  @property(Node) bulletParent: Node | null = null;
  /**
   * 시작 시 로드아웃에 채울 마법 id 목록 (spells.json).
   * 씬 인스펙터에 값이 지정돼 있으면 인스펙터가 이 기본값보다 우선하므로 인스펙터에서 바꾼다.
   */
  @property({ type: [CCString] }) startingSpellIds: string[] = ['fire_bolt'];
  /** 폭발 VFX 프리팹 (인스펙터에서 연결 — 폭발형 마법 명중 시 표시). 미연결이면 VFX 생략. */
  @property(Prefab) explosionVfxPrefab: Prefab | null = null;
  /** 노바 VFX 프리팹 (인스펙터에서 연결 — 자기중심 노바 발동 시 표시). 미연결이면 VFX 생략. */
  @property(Prefab) novaVfxPrefab: Prefab | null = null;
  /** 오브 VFX 프리팹 (인스펙터에서 연결 — 궤도 오브 표시). 미연결이면 VFX 생략. */
  @property(Prefab) orbVfxPrefab: Prefab | null = null;

  private readonly _loadout = new LoadoutLogic();
  private readonly _scheduler = new FireSchedulerLogic();
  private _dataReady = false;
  /** 발사체 재사용 풀 (onLoad에서 prefab/parent로 생성). */
  private _bulletPool: PoolManager | null = null;
  /** 폭발 VFX 재사용 풀 (onLoad에서 prefab/parent로 생성). prefab 미연결이면 null(VFX 생략). */
  private _vfxPool: PoolManager | null = null;
  /** 노바 VFX 재사용 풀 (onLoad에서 prefab/parent로 생성). prefab 미연결이면 null(VFX 생략). */
  private _novaVfxPool: PoolManager | null = null;
  /** 오브 VFX 재사용 풀 (onLoad에서 prefab/parent로 생성). prefab 미연결이면 null(VFX 생략). */
  private _orbVfxPool: ILabNodePool<Node> | null = null;
  /**
   * 실험 판(측정·비교판)의 이펙트 싱크. 붙어 있으면 폭발 · 노바 · 오브 · 발사체 그림을 프리팹 대신
   * 포트 구현체가 맡는다. 보통 게임에서는 늘 null이라 기존 프리팹 경로가 그대로 돈다.
   */
  private _labVfx: ILabVfxSink<Node> | null = null;
  /** 궤도 회전·활성 수명·재타격 락아웃 순수 로직. */
  private readonly _orbitLogic = new OrbitLogic();
  /** spellId → 현재 띄운 오브 VFX 노드들. 오브 수에 맞춰 늘리고 줄이며, 수명이 끝나면 전부 반환한다. */
  private readonly _orbNodes = new Map<string, Node[]>();
  /** 미구현 패턴 경고 중복 출력 방지용 마법 id 집합. */
  private readonly _warnedUnsupportedSpells = new Set<string>();
  /** 발사체 반환 콜백 — 매 발사마다 closure를 새로 만들지 않도록 1회 바인딩해 재사용. */
  private readonly _releaseBullet = (node: Node): void => {
    this._bulletPool?.release(node);
  };
  /** 폭발 VFX를 명중 지점에 띄우는 콜백 — 발사체에 1회 바인딩해 재사용. prefab 미연결이면 no-op. */
  private readonly _spawnExplosionVfx = (x: number, y: number, radius: number): void => {
    if (this._labVfx) {
      this._labVfx.explosion(x, y, radius);
      return;
    }
    if (!this._vfxPool || getLabBridge().isVfxOff()) return;
    const vfx = this._vfxPool.acquire();
    vfx.setPosition(x, y, 0);
    const s = radius / EXPLOSION_VFX_BASE_RADIUS;
    vfx.setScale(s, s, 1);
    this.scheduleOnce(() => this._vfxPool?.release(vfx), EXPLOSION_VFX_DURATION);
  };
  /** 노바 VFX를 플레이어 위치에 띄우는 콜백 — 유효 반경에 비례해 스케일. prefab 미연결이면 no-op. */
  private readonly _spawnNovaVfx = (x: number, y: number, radius: number): void => {
    if (this._labVfx) {
      this._labVfx.nova(x, y, radius);
      return;
    }
    if (!this._novaVfxPool || getLabBridge().isVfxOff()) return;
    const vfx = this._novaVfxPool.acquire();
    vfx.setPosition(x, y, 0);
    const s = radius / NOVA_VFX_BASE_RADIUS;
    vfx.setScale(s, s, 1);
    this.scheduleOnce(() => this._novaVfxPool?.release(vfx), NOVA_VFX_DURATION);
  };

  /** 보유 마법 로드아웃 (후속 슬라이스의 카드 시스템 연동용) */
  get loadout(): LoadoutLogic {
    return this._loadout;
  }

  onLoad() {
    SpellCaster.instance = this;
    if (this.bulletPrefab && this.bulletParent) {
      this._bulletPool = new PoolManager(this.bulletPrefab, this.bulletParent);
    } else {
      console.error('[SpellCaster] bulletPrefab or bulletParent not assigned — attack disabled');
    }
    // 폭발 VFX 풀은 선택 — 미연결이면 폭발 피해는 그대로 동작하고 VFX만 생략한다.
    if (this.explosionVfxPrefab && this.bulletParent) {
      this._vfxPool = new PoolManager(this.explosionVfxPrefab, this.bulletParent);
    }
    // 노바 VFX 풀도 선택 — 미연결이면 노바 피해는 그대로 동작하고 VFX만 생략한다.
    if (this.novaVfxPrefab && this.bulletParent) {
      this._novaVfxPool = new PoolManager(this.novaVfxPrefab, this.bulletParent);
    }
    // 오브 VFX 풀도 선택 — 미연결이면 궤도 피해는 그대로 동작하고 VFX만 생략한다.
    if (this.orbVfxPrefab && this.bulletParent) {
      this._orbVfxPool = new PoolManager(this.orbVfxPrefab, this.bulletParent);
    }
  }

  onDestroy() {
    this._unregisterOwnedSpells?.();
    this._unregisterOwnedSpells = null;
    this._labVfx = null;
    this._warnedUnsupportedSpells.clear();
    if (SpellCaster.instance === this) {
      SpellCaster.instance = null;
    }
  }

  /**
   * 마법을 로드아웃에 추가한다 (카드 "마법 추가" 픽). 추가된 마법은 다음 프레임부터 자동 발사된다.
   * @param id 마법 id (spells.json)
   * @returns 추가 성공 여부. 슬롯이 가득 찼거나 이미 보유 중이면 false.
   */
  addSpell(id: string): boolean {
    return this._loadout.addSpell(id);
  }

  /**
   * 활성 로드아웃 슬롯 정원을 갱신한다 (한계 돌파 6..8 클램프).
   * @param limit 목표 슬롯 정원
   * @returns 실제로 적용된 슬롯 정원
   */
  setMaxSlots(limit: number): number {
    return this._loadout.setMaxSlots(limit);
  }

  start() {
    const gm = GameManager.instance;
    const dm = DataManager.instance;
    const growth = GrowthStatProvider.instance;
    if (!gm || !dm || !growth) {
      console.error(
        '[SpellCaster] GameManager/DataManager/GrowthStatProvider 중 누락 — 마법 발사를 비활성화합니다. 씬 배선을 확인하세요.',
      );
      this.enabled = false;
      return;
    }
    this._gm = gm;
    this._dm = dm;
    this._growth = growth;
    this._unregisterOwnedSpells?.();
    this._unregisterOwnedSpells = gm.registerOwnedSpellsProvider(() => this._loadout.spells);
    // 콜백은 씬을 넘어 살아남을 수 있으므로(로딩 중 재시작) 발화 시점에 자신이 유효한지 확인한다.
    dm.onReady(() => {
      if (!this.isValid) return;
      const lab = getLabBridge();
      const ids = lab.resolveStartingSpells(this.startingSpellIds);
      for (const id of ids) this._loadout.addSpell(id);
      const seed = lab.buildMaxLoadSeed(ids, (id) => dm.getSpell(id));
      if (seed) growth.applyDebugSeed(seed);
      const labSink = lab.mountCaster({
        casterNode: this.node,
        bulletParent: this.bulletParent,
        prefabs: {
          explosion: this.explosionVfxPrefab,
          nova: this.novaVfxPrefab,
          orb: this.orbVfxPrefab,
        },
      });
      if (labSink) {
        for (const nodes of this._orbNodes.values()) {
          for (const n of nodes) this._orbVfxPool?.release(n);
        }
        this._orbNodes.clear();
        this._labVfx = labSink;
      }
      this._dataReady = true;
    });
  }

  // 스케줄러 tick → 자기중심(Nova)은 적 무관 발동, 발사체 마법은 최근접 적 조준 시에만 발동
  update(dt: number) {
    if (!this._dataReady) return;
    // 진입부 1회 확인 — 아래 모든 참조가 이 하나로 좁혀진다. 셋 중 누락이 있으면 start()가
    // 이미 시끄럽게 알리고 컴포넌트를 껐으므로 여기선 조용히 빠진다.
    const gm = this._gm;
    const dm = this._dm;
    const growth = this._growth;
    if (!gm || !dm || !growth) return;
    if (gm.state !== GameState.Playing) return;

    const spells = this._loadout.spells;
    this._scheduler.tick(dt, spells);

    // 최근접 적 조준 단위벡터 — 적이 있을 때만 계산(없으면 null). 발사체 마법만 필요하다.
    // 자기중심(Nova)은 조준이 필요 없어(§10.1 self) 적이 없어도 아래에서 발동한다.
    const target = this._findNearestEnemy(gm);
    let aim: Vec3 | null = null;
    if (target) {
      aim = new Vec3();
      Vec3.subtract(aim, target.position, this.node.position);
      // 적이 self와 겹쳐 영벡터면 위쪽 폴백.
      if (aim.lengthSqr() < 1e-8) aim.set(0, 1, 0);
      else aim.normalize();
    }

    for (const id of spells) {
      if (!this._scheduler.isReady(id)) continue;
      const spell = dm.getSpell(id);
      if (!spell) continue;

      if (!isImplementedSpellPattern(spell.pattern)) {
        if (!this._warnedUnsupportedSpells.has(id)) {
          this._warnedUnsupportedSpells.add(id);
          console.warn(
            `[SpellCaster] 미구현 마법 패턴(${spell.pattern}) — '${id}' 시전을 건너뜁니다.`,
          );
        }
        continue;
      }

      const stats = growth.getSpellRuntimeStats(spell);

      if (spell.pattern === SpellPattern.Nova) {
        // 자기중심 즉발 버스트 — 적 유무와 무관하게 쿨다운마다 발동(조준 불필요).
        this._scheduler.consume(id, stats.effCooldown);
        this._castNova(spell, stats, gm);
        continue;
      }

      if (spell.pattern === SpellPattern.Orbit) {
        // 궤도는 적 유무와 무관하게 쿨다운마다 (재)시전 — 회전·타격은 _advanceOrbits가 매 프레임 처리.
        this._scheduler.consume(id, stats.effCooldown);
        this._castOrbit(spell, stats);
        continue;
      }

      // 발사체 마법은 조준이 필요하다 — 적이 없으면 이 마법만 발사 보류(쿨다운도 유지).
      if (!aim) continue;

      const plan = buildFirePlan(spell, {
        aimX: aim.x,
        aimY: aim.y,
        count: stats.effProjectileCount,
      });
      if (plan.length === 0) continue;

      this._scheduler.consume(id, stats.effCooldown);

      // 폭발형이면 이번 시전의 dedup 공유 집합 + 유효 반경을 만들어 모든 발사체가 공유한다.
      const explosion = this._buildExplosion(spell, stats);
      // 명중 시 상태이상(CC)을 거는 마법이면 유효 지속까지 계산한 설정을 만든다.
      const status = this._buildStatusEffect(spell, stats);
      // 단일 명중 다발 시전일 때만 공유 상태를 1회 생성해 2발째부터의 후속탄 피해 감쇠와 적당 1회 상태이상 랜덤 판정을 보장한다.
      const castState =
        !explosion && plan.length > 1
          ? createProjectileCastState(spell.multiHitFollowupRatio)
          : null;
      for (const shot of plan) {
        this._spawnShot(shot, stats.effDamage, spell.category, explosion, status, castState);
      }
    }

    // 활성 궤도(인페르노 등)는 패턴 루프와 무관하게 매 프레임 회전·수명·타격을 진행한다.
    this._advanceOrbits(dt, dm, gm);
  }

  /**
   * 폭발형 마법이면 이번 시전의 폭발 설정을 만든다 (단일 명중 마법이면 null).
   * 시전 단위 dedup 집합은 시전마다 새로 만들어 그 시전의 모든 발사체가 공유한다.
   * @param spell 발사 중인 마법
   * @param stats 계산 완료된 런타임 스탯
   */
  private _buildExplosion(
    spell: ISpellData,
    stats: ISpellRuntimeStats,
  ): ProjectileExplosion | null {
    if (spell.hitEffect !== 'explosion' || stats.effExplosionRadius <= 0) return null;
    return {
      radius: stats.effExplosionRadius,
      hitSet: new Set<number>(),
      onVfx: this._spawnExplosionVfx,
    };
  }

  /**
   * 명중 시 상태이상(CC)을 거는 마법이면 이번 시전의 상태이상 설정을 만든다 (없으면 null).
   * 데이터의 `kind` 문자열을 CC 강도로 매핑하고 완제품 지속시간(`effStatusDurationSec`)을 그대로 담는다.
   * @param spell 발사 중인 마법
   * @param stats 계산 완료된 런타임 스탯
   */
  private _buildStatusEffect(
    spell: ISpellData,
    stats: ISpellRuntimeStats,
  ): ProjectileStatus | null {
    const s = spell.onHitStatus;
    if (!s) return null;
    return {
      strength: STATUS_KIND_STRENGTH[s.kind],
      chance: s.chance,
      durationSec: stats.effStatusDurationSec,
    };
  }

  /**
   * 자기중심 노바를 발동한다. 플레이어 위치를 중심으로 `effEffectRadius`(없으면 `effExplosionRadius`)
   * 안의 적에게 1회 피해를 주고, `onHitStatus`가 있으면 살아 있는 적에게 상태이상을 적용한다.
   * @param spell 발동 중인 노바 마법
   * @param stats 계산 완료된 런타임 스탯
   * @param gm 적 후보 질의 출처 (호출부가 확인해 넘긴다)
   */
  private _castNova(spell: ISpellData, stats: ISpellRuntimeStats, gm: GameManager): void {
    const radius = stats.effEffectRadius > 0 ? stats.effEffectRadius : stats.effExplosionRadius;
    if (radius <= 0) return;
    const damage = stats.effDamage;
    const center = this.node.position;
    const status = spell.onHitStatus;

    // 폭발과 동일: 반경으로 후보를 수집하고, dedup 집합은 1회 버스트라 새로 만든다.
    const { targets, ctrls } = gm.collectTargetsInRadius(center.x, center.y, radius);
    const hits = selectExplosionHits(center.x, center.y, radius, targets, new Set<number>());
    for (const idx of hits) {
      const ctrl = ctrls[idx];
      ctrl.takeDamage(damage);
      if (
        status &&
        ctrl.node?.isValid &&
        ctrl.node.active &&
        shouldApplyControl(Math.random(), status.chance)
      ) {
        ctrl.applyControl(STATUS_KIND_STRENGTH[status.kind], stats.effStatusDurationSec);
      }
    }
    this._spawnNovaVfx(center.x, center.y, radius);
  }

  /**
   * 궤도형 마법을 (재)시전한다. 완제품 런타임 스탯을 시전 시점에 스냅샷해 OrbitLogic에 띄운다.
   * 실제 회전·타격은 _advanceOrbits가 담당하며, 적 유무와 무관하게 발동한다.
   * @param spell 발동 중인 궤도 마법
   * @param stats 계산 완료된 런타임 스탯
   */
  private _castOrbit(spell: ISpellData, stats: ISpellRuntimeStats): void {
    const count = stats.effProjectileCount;
    if (count <= 0) return;
    const orbSize = (spell.projectileRadius ?? ORB_VFX_BASE_RADIUS) * stats.rangeMultiplier;
    const damage = stats.effDamage;
    const lifetime = stats.effLifetimeSec;
    this._orbitLogic.spawn(spell.id, {
      count,
      orbSize,
      damage,
      lifetime,
      rotationSpeedDeg: spell.rotationSpeedDeg ?? 0,
    });
  }

  /**
   * 매 프레임 활성 궤도를 전진시킨다 — 회전·수명을 진행하고(OrbitLogic.advance), 각 오브 위치에서 접촉
   * 타격을 적용하며, 오브 VFX를 플레이어 주위로 배치한다. 만료된 궤도의 VFX는 전부 반환한다.
   * @param dt 프레임 델타 (sec)
   * @param dm 마법·플레이어 데이터 출처 (호출부가 확인해 넘긴다)
   * @param gm 적 후보 질의 출처 (호출부가 확인해 넘긴다)
   */
  private _advanceOrbits(dt: number, dm: DataManager, gm: GameManager): void {
    this._orbitLogic.tickRehit(dt);
    const { active, expired } = this._orbitLogic.advance(dt);
    // 에일리어싱 회피 — node.position 내부 벡터를 저장하지 않고 좌표만 매 프레임 읽는다.
    const center = this.node.position;
    // 데이터 준비 전에는 궤도가 존재할 수 없으므로(_dataReady 게이트) playerData는 여기서 항상 있다.
    const playerRadius = dm.playerData?.collisionRadius ?? 0;
    for (const orbit of active) {
      const spell = dm.getSpell(orbit.spellId);
      const baseRing = spell?.orbitRadius ?? 0;
      const rehitCooldown = spell?.rehitCooldownSec ?? 0;
      // spell?.orbGap이 undefined면 ringRadius의 기본값(ORB_GAP)이 적용된다(데이터 미지정 = 기존 동작).
      const ring = this._orbitLogic.ringRadius(
        orbit.count,
        orbit.orbSize,
        playerRadius,
        baseRing,
        spell?.orbGap,
      );
      const positions = this._orbitLogic.orbPositions(
        orbit.spellId,
        orbit.count,
        ring,
        center.x,
        center.y,
      );
      this._reconcileOrbVfx(orbit.spellId, orbit.count, orbit.orbSize);
      const nodes = this._orbNodes.get(orbit.spellId);
      for (let i = 0; i < positions.length; i++) {
        const pos = positions[i];
        this._applyOrbHit(
          orbit.spellId,
          i,
          pos.x,
          pos.y,
          orbit.orbSize,
          orbit.damage,
          rehitCooldown,
          gm,
        );
        nodes?.[i]?.setPosition(pos.x, pos.y, 0);
      }
    }
    for (const spellId of expired) this._releaseAllOrbVfx(spellId);
  }

  /**
   * 한 오브 위치 반경에 접촉한 적에게 타격을 준다 — (마법, 오브, 적) 짝이 재타격 락아웃에 걸려 있지 않을 때만.
   * 후보 수집은 collectTargetsInRadius(F16 공유), 정밀 판정은 selectExplosionHits를 재사용한다(오브당 새 집합).
   * @param spellId 마법 id (재타격 락아웃 키 — 궤도별 독립)
   * @param orbIndex 오브 인덱스 (재타격 락아웃 키)
   * @param x 오브 중심 x
   * @param y 오브 중심 y
   * @param orbSize 오브 충돌 반경
   * @param damage 타격당 피해
   * @param rehitCooldown 재타격 락아웃 (sec)
   * @param gm 적 후보 질의 출처 (호출부가 확인해 넘긴다)
   */
  private _applyOrbHit(
    spellId: string,
    orbIndex: number,
    x: number,
    y: number,
    orbSize: number,
    damage: number,
    rehitCooldown: number,
    gm: GameManager,
  ): void {
    const { targets, ctrls } = gm.collectTargetsInRadius(x, y, orbSize);
    const hits = selectExplosionHits(x, y, orbSize, targets, new Set<number>());
    for (const idx of hits) {
      const spawnId = targets[idx].id;
      if (this._orbitLogic.canHit(spellId, orbIndex, spawnId)) {
        ctrls[idx].takeDamage(damage);
        this._orbitLogic.registerHit(spellId, orbIndex, spawnId, rehitCooldown);
      }
    }
  }

  /**
   * 오브 VFX 노드 수를 count에 맞춘다 (멱등) — 모자라면 풀에서 더 꺼내고, 남으면 반환한다. 각 노드는 오브
   * 크기에 맞춰 스케일한다. 수명 ≥ 쿨다운으로 활성 중 재시전할 때도 기존 노드를 재사용해 풀 누수를 막는다. 프리팹 미연결이면 no-op.
   * @param spellId 마법 id
   * @param count 목표 오브 수
   * @param orbSize 오브 크기 (스케일 기준)
   */
  private _reconcileOrbVfx(spellId: string, count: number, orbSize: number): void {
    const pool = this._orbPool();
    if (!pool) return;
    // 이펙트 측정의 끔 블록은 오브 그림을 띄우지 않는다(오브 타격은 그대로 돈다)
    if (getLabBridge().isVfxOff()) {
      this._releaseAllOrbVfx(spellId);
      return;
    }
    let nodes = this._orbNodes.get(spellId);
    if (!nodes) {
      nodes = [];
      this._orbNodes.set(spellId, nodes);
    }
    while (nodes.length < count) nodes.push(pool.acquire());
    while (nodes.length > count) {
      const extra = nodes.pop();
      if (extra) pool.release(extra);
    }
    const s = orbSize / ORB_VFX_BASE_RADIUS;
    for (const node of nodes) node.setScale(s, s, 1);
  }

  /** 한 마법의 오브 VFX 노드를 전부 풀로 반환한다 (활성 수명 만료 시). */
  private _releaseAllOrbVfx(spellId: string): void {
    const nodes = this._orbNodes.get(spellId);
    if (!nodes) return;
    const pool = this._orbPool();
    if (pool) {
      for (const node of nodes) pool.release(node);
    }
    this._orbNodes.delete(spellId);
  }

  /**
   * 오브 그림을 꺼낼 풀. 실험 판이면 포트 싱크의 풀을 **매번** 읽는다 — 비교판에서 나 후보가 처음엔
   * 없다가 나중에 골라지면 싱크가 그때 풀을 만들므로, 시작할 때 한 번 복사해 두면 null에 묶인다.
   */
  private _orbPool(): ILabNodePool<Node> | null {
    return this._labVfx ? this._labVfx.orbPool : this._orbVfxPool;
  }

  /**
   * 활성 적 중 가장 가까운 적 노드를 반환한다. 없으면 null.
   * @param gm 활성 적 목록 출처 (호출부가 확인해 넘긴다)
   */
  private _findNearestEnemy(gm: GameManager): Node | null {
    const enemies = gm.enemies;
    if (enemies.length === 0) return null;

    let nearest: Node | null = null;
    let minDist = Infinity;
    const myPos = this.node.position;

    for (const enemy of enemies) {
      if (!enemy?.isValid) continue;
      const dist = Vec3.distance(myPos, enemy.node.position);
      if (dist < minDist) {
        minDist = dist;
        nearest = enemy.node;
      }
    }
    return nearest;
  }

  /**
   * ShotSpec 한 발을 발사체로 생성하고 발사한다.
   * @param shot 발사 사양 (방향 단위벡터·속도·반경)
   * @param damage 최종 1발 피해 (GrowthStatProvider 완제품 effDamage)
   * @param category 마법 분류 (발사체 색 틴트용)
   * @param explosion 명중 시 폭발 설정 — null이면 단일 명중
   * @param status 명중 시 상태이상(CC) 설정 — null이면 없음(단일 명중 경로에서만 적용)
   * @param castState 단일 명중 다발 시전 공유 상태 — 1발·폭발형은 null
   */
  private _spawnShot(
    shot: ShotSpec,
    damage: number,
    category: string,
    explosion: ProjectileExplosion | null,
    status: ProjectileStatus | null,
    castState: IProjectileCastState | null,
  ): void {
    if (!this._bulletPool) return;

    // 풀에서 발사체를 꺼낸다(가용분 재사용 또는 신규 생성). 위치·색·init은 매 acquire마다
    // 새로 적용하므로 재사용 노드에 이전 상태가 잔류하지 않는다.
    const bullet = this._bulletPool.acquire();
    bullet.setPosition(this.node.position);

    // 마법별 전용 스프라이트가 없는 동안 분류 색으로 발사체를 구분한다.
    const sprite = bullet.getComponent(Sprite);
    if (sprite) {
      // 이펙트 측정의 끔 블록은 발사체를 그리지 않는다. 노드는 명중 판정을 실어야 해서 만든다.
      // 보통 게임에서는 isVfxOff가 늘 false라 재사용 노드도 항상 다시 켜진다.
      sprite.enabled = !getLabBridge().isVfxOff();
      const [r, g, b] = spellCategoryColor(category);
      sprite.color = new Color(r, g, b);
    }
    this._labVfx?.projectile(bullet, shot.speed);

    const projectile = bullet.getComponent(Projectile);
    if (!projectile) return;
    projectile.init(
      new Vec3(shot.dirX, shot.dirY, 0),
      shot.speed,
      damage,
      shot.radius,
      this._releaseBullet,
      explosion,
      status,
      castState,
    );
  }
}
