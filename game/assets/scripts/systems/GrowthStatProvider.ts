import { _decorator, Component, JsonAsset, resources } from 'cc';
import { DEV } from 'cc/env';
import { type ISpellData, UpgradeOption, UpgradeTrack } from '../data/GameTypes';
import {
  type IDebugEnhancementSeed,
  parseDebugEnhancementSeed,
} from '../logic/spell/DebugEnhancementSeed';
import { EnhancementLogic } from '../logic/spell/EnhancementLogic';
import type { ResultSpellSnapshot } from '../logic/ui/ResultStatsLogic';
import { DataManager } from './DataManager';

/** DEV 강화 시드 파일 경로 (resources 기준, 확장자 제외). 없으면 시드 미적용. */
const DEBUG_SEED_PATH = 'data/debug-enhancements';

const { ccclass } = _decorator;

/** 마법 강화 배율 조회와 DEV·실험실 강화 시드 적용을 담당하는 싱글톤 */
@ccclass('GrowthStatProvider')
export class GrowthStatProvider extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: GrowthStatProvider | null = null;

  private _enhancement = new EnhancementLogic();

  /**
   * 결과 화면용 마법 강화 스냅샷을 만든다 — 보유 마법별 데미지·쿨다운의 전역/분류/개별 레벨 + 최종 배율.
   * 데이터가 없는 id(getSpell=null)는 정합 가드로 생략한다. (씬 전환 전 GameManager가 호출.)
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
    const e = this._enhancement;
    const snaps: ResultSpellSnapshot[] = [];
    for (const id of ownedIds) {
      const spell = dm.getSpell(id);
      if (spell === null) continue;
      snaps.push({
        id,
        category: spell.category,
        tier: spell.tier,
        dmg: {
          g: e.getGlobalLevel(UpgradeOption.Damage),
          c: e.getLevel(UpgradeTrack.Category, spell.category, UpgradeOption.Damage),
          i: e.getLevel(UpgradeTrack.Individual, id, UpgradeOption.Damage),
          factor: e.damageFactor(spell),
        },
        cd: {
          g: e.getGlobalLevel(UpgradeOption.Cooldown),
          c: e.getLevel(UpgradeTrack.Category, spell.category, UpgradeOption.Cooldown),
          i: e.getLevel(UpgradeTrack.Individual, id, UpgradeOption.Cooldown),
          factor: e.cooldownFactor(spell),
        },
      });
    }
    return snaps;
  }

  /** 마법의 데미지 배율 (개별×분류×전역 강화 — 기본 데미지에 곱한다). */
  damageFactor(spell: ISpellData): number {
    return this._enhancement.damageFactor(spell);
  }

  /** 강화 반영 후 실제 쿨다운(sec) — 기본 쿨다운에 개별×분류×전역 배율·하한 적용. */
  effectiveCooldown(spell: ISpellData): number {
    return this._enhancement.effectiveCooldown(spell, spell.cooldown);
  }

  /** 강화 반영 후 유효 발사체 수 — 기본 발사체 수 + 개별·분류 발사체 보너스(전역 없음 §7.6). */
  effectiveProjectileCount(spell: ISpellData): number {
    return this._enhancement.effectiveProjectileCount(spell);
  }

  /** 발사체당 데미지 페널티 배율 `×(1−r×증가수)` — 기본 데미지에 damageFactor와 함께 곱한다(§7.6). */
  projectilePenaltyFactor(spell: ISpellData): number {
    return this._enhancement.projectilePenaltyFactor(spell);
  }

  /** 마법의 범위 배율 (개별×분류×전역 강화) — 폭발/AOE 반경 등에 곱한다(§10.3 A3). */
  rangeFactor(spell: ISpellData): number {
    return this._enhancement.factor(spell, UpgradeOption.Range);
  }

  /** 마법의 지속시간 배율 (개별×분류×전역 강화) — CC·DOT 지속에 곱한다(§10.3 A3). */
  durationFactor(spell: ISpellData): number {
    return this._enhancement.factor(spell, UpgradeOption.Duration);
  }

  onLoad() {
    GrowthStatProvider.instance = this;
  }

  // [DEV 전용] 강화 시드 파일이 있으면 카드 픽 없이 강화 레벨을 미리 적용한다(레벨별 밸런스 점검).
  start() {
    if (!DEV) return;
    // 파일이 없으면 err만 받고 조용히 넘어간다(시드 미사용 = 정상). 릴리스는 DEV 게이트로 아예 로드 안 함.
    // 비동기라 씬을 넘어 살아남을 수 있으므로(로딩 중 재시작) 파괴된 인스턴스에 쓰지 않도록 isValid를 본다.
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
   * [DEV 전용] 디버그 시드를 강화 트랙에 적용한다 — 카드 한 장씩 픽한 것과 동일하게 `raise`를 레벨만큼
   * 반복하고 전역 보너스를 누적한다. 파싱·검증은 순수 로직(parseDebugEnhancementSeed)에 위임한다.
   * @param raw 시드 파일 JSON (부분/누락 허용)
   */
  applyDebugSeed(raw: IDebugEnhancementSeed | null | undefined): void {
    const ops = parseDebugEnhancementSeed(raw);
    for (const op of ops.raises) {
      // raise는 cap(4)에서 자동으로 멈추므로 레벨만큼 반복해도 안전하다.
      for (let i = 0; i < op.level; i++) this._enhancement.raise(op.track, op.key, op.option);
    }
    for (const g of ops.globals) this._enhancement.addGlobal(g.option, g.bonus);
  }
}
