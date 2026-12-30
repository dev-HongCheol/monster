import { _decorator, Component, JsonAsset, resources } from 'cc';
import { DEV } from 'cc/env';
import type { IRoundStatSnapshot, ISpellData, ISpellRuntimeStats } from '../data/GameTypes';
import {
  type IDebugEnhancementSeed,
  parseDebugEnhancementSeed,
} from '../logic/spell/DebugEnhancementSeed';
import { computeSpellRuntimeStats } from '../logic/spell/GrowthStatLogic';
import { hasOwn } from '../logic/spell/GrowthValidationLogic';
import type { ResultSpellSnapshot } from '../logic/ui/ResultStatsLogic';
import { DataManager } from './DataManager';

/** DEV 강화 시드 파일 경로 (resources 기준, 확장자 제외). 없으면 시드 미적용. */
const DEBUG_SEED_PATH = 'data/debug-enhancements';

const { ccclass } = _decorator;

/** 라운드 출격 스냅샷 및 DEV·실험실 잔가지 시드 기반 런타임 마법 스탯을 공급하는 싱글톤 */
@ccclass('GrowthStatProvider')
export class GrowthStatProvider extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: GrowthStatProvider | null = null;

  private _roundSnapshot: IRoundStatSnapshot | null = null;
  private _spellSubLevels: Record<string, Record<string, number>> = {};
  private _attackLv = 0;
  private _castSpeedLv = 0;
  private _runtimeCache = new WeakMap<ISpellData, ISpellRuntimeStats>();

  /**
   * 라운드 시작 시 계산된 불변 스냅샷을 주입한다. null이면 스냅샷을 해제하고 시드 계산으로 복귀한다.
   * @param snapshot 로비 출격 시 고정된 라운드 통합 스냅샷
   */
  applyRoundSnapshot(snapshot: IRoundStatSnapshot | null): void {
    this._roundSnapshot = snapshot;
    this._runtimeCache = new WeakMap<ISpellData, ISpellRuntimeStats>();
  }

  /**
   * 마법의 최종 런타임 스탯을 반환한다(이중 배율 방지를 위해 완제품 수치만 공급).
   * 라운드 스냅샷에 포함된 마법이면 스냅샷을 우선 반환하고, 아니면 시드 기반으로 계산해 WeakMap에 캐시한다.
   * @param spell 대상 마법 정적 데이터
   */
  getSpellRuntimeStats(spell: ISpellData): ISpellRuntimeStats {
    const snap = this._roundSnapshot;
    if (snap && hasOwn(snap.spells, spell.id)) {
      return snap.spells[spell.id];
    }
    const cached = this._runtimeCache.get(spell);
    if (cached) return cached;

    const subLevels = hasOwn(this._spellSubLevels, spell.id)
      ? this._spellSubLevels[spell.id]
      : undefined;
    const stats = computeSpellRuntimeStats(
      spell,
      subLevels,
      1 + this._attackLv * 0.05,
      1 + this._castSpeedLv * 0.03,
    );
    this._runtimeCache.set(spell, stats);
    return stats;
  }

  /**
   * 임시 결과 화면용 마법 강화 스냅샷을 만든다 — 보유 마법별 서클·본체/잔가지 레벨 + 최종 배율.
   * 데이터가 없는 id(getSpell=null)는 정합 가드로 생략하며, 피해·쿨다운이 0인 보조 마법은 배율 1로 방어한다.
   * @param ownedIds 보유 마법 id (로드아웃 순서)
   */
  resultSpellSnapshots(ownedIds: string[]): ResultSpellSnapshot[] {
    const dm = DataManager.instance;
    if (!dm) {
      console.error(
        '[GrowthStatProvider] DataManager 없음 — 결과 화면 마법 통계를 만들 수 없습니다.',
      );
      return [];
    }
    const snaps: ResultSpellSnapshot[] = [];
    for (const id of ownedIds) {
      const spell = dm.getSpell(id);
      if (spell === null) continue;
      const stats = this.getSpellRuntimeStats(spell);
      const subs = hasOwn(this._spellSubLevels, id) ? this._spellSubLevels[id] : undefined;
      const dmgFactor = spell.damage > 0 ? stats.effDamage / spell.damage : 1;
      const cdFactor =
        spell.cooldown > 0 && stats.effCooldown > 0 ? spell.cooldown / stats.effCooldown : 1;
      snaps.push({
        id,
        category: spell.category,
        circle: spell.circle,
        dmg: {
          g: this._attackLv,
          c: 0,
          i: subs && hasOwn(subs, 'damage') ? subs.damage : 0,
          factor: dmgFactor,
        },
        cd: {
          g: this._castSpeedLv,
          c: 0,
          i: subs && hasOwn(subs, 'cooldown') ? subs.cooldown : 0,
          factor: cdFactor,
        },
      });
    }
    return snaps;
  }

  onLoad() {
    GrowthStatProvider.instance = this;
  }

  // [DEV 전용] 강화 시드 파일이 있으면 로비 세이브 없이 잔가지·본체 레벨을 미리 적용한다.
  start() {
    if (!DEV) return;
    // 비동기 콜백이 씬을 넘어 살아남을 수 있으므로(로딩 중 재시작) isValid를 확인한다.
    resources.load(DEBUG_SEED_PATH, JsonAsset, (err, asset) => {
      if (err || !asset || !this.isValid) return;
      this.applyDebugSeed(asset.json as IDebugEnhancementSeed);
      console.log('[GrowthStatProvider] DEV 강화 시드 적용:', asset.json);
    });
  }

  onDestroy() {
    if (GrowthStatProvider.instance === this) {
      GrowthStatProvider.instance = null;
    }
  }

  /**
   * [DEV 전용] 디버그 시드를 잔가지·본체 레벨에 양수 병합한다.
   * 비동기로 늦게 로드된 0 템플릿(`debug-enhancements.json`)이 먼저 적용된 실험실 시드나
   * 라운드 스냅샷을 덮어쓰지 않도록 유효한 양수 항목이 있을 때만 갱신하고 캐시를 무효화한다.
   * @param raw 시드 파일 JSON (부분/누락 허용)
   */
  applyDebugSeed(raw: IDebugEnhancementSeed | null | undefined): void {
    const ops = parseDebugEnhancementSeed(raw);
    if (ops.subLevels.length === 0 && ops.attackLv === 0 && ops.castSpeedLv === 0) return;

    this._attackLv = Math.max(this._attackLv, ops.attackLv);
    this._castSpeedLv = Math.max(this._castSpeedLv, ops.castSpeedLv);
    for (const op of ops.subLevels) {
      let target = hasOwn(this._spellSubLevels, op.spellId)
        ? this._spellSubLevels[op.spellId]
        : undefined;
      if (!target) {
        target = {};
        this._spellSubLevels[op.spellId] = target;
      }
      const prev = hasOwn(target, op.key) ? target[op.key] : 0;
      target[op.key] = Math.max(prev, op.level);
    }
    this._runtimeCache = new WeakMap<ISpellData, ISpellRuntimeStats>();
  }
}
