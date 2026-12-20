import {
  _decorator,
  Color,
  Component,
  instantiate,
  Label,
  Node,
  Prefab,
  ProgressBar,
  Sprite,
} from 'cc';
import { SpellCaster } from '../components/spell/SpellCaster';
import { MAX_SLOTS } from '../logic/spell/LoadoutLogic';
import { barRatio, formatNumber, formatTimer } from '../logic/ui/HudFormatLogic';
import { buildSpellIconRow, type SpellIconSlot } from '../logic/ui/SpellIconRowLogic';
import { DataManager } from '../systems/DataManager';
import { ExperienceManager } from '../systems/ExperienceManager';
import { GameManager } from '../systems/GameManager';
import { I18n } from '../systems/I18n';
import { LabRuntime } from '../systems/LabRuntime';
import { WaveManager } from '../systems/WaveManager';
import { COLORS } from './Theme';

const { ccclass, executionOrder, property } = _decorator;

/**
 * HP 바, 웨이브, 잔여 타이머, 라운드 누적 SP, 보유 마법 아이콘 행을 관리하는 UI 컴포넌트.
 * HUD가 게임 로직 뒤에 돌아 매 프레임 최신 상태(HP 포함)를 읽도록 executionOrder를 뒤로 미룬다
 * (GameManager는 기본 0 — 작을수록 먼저 실행). 게임오버는 별도 result 씬으로 처리한다.
 */
@ccclass('HudController')
@executionOrder(100)
export class HudController extends Component {
  @property(Label) hpLabel: Label | null = null;
  @property(Label) waveLabel: Label | null = null;
  @property(Label) timerLabel: Label | null = null;
  @property(Label) levelLabel: Label | null = null;
  @property(ProgressBar) hpBar: ProgressBar | null = null;
  @property(ProgressBar) xpBar: ProgressBar | null = null;
  /** 마법 슬롯 한 칸 프리팹 (분류색 Sprite + 티어 Label). MAX_SLOTS개 복제한다. */
  @property(Prefab) spellSlotPrefab: Prefab | null = null;
  /** 슬롯들이 붙는 부모 노드 (가로 Layout 권장). */
  @property(Node) spellSlotContainer: Node | null = null;

  /** 인스턴스화한 슬롯 노드들 (길이 MAX_SLOTS). */
  private _spellSlots: Node[] = [];
  /** 마지막으로 그린 보유 마법 서명(id join) — 바뀔 때만 슬롯을 재빌드한다. */
  private _spellRowKey: string | null = null;
  /** 실험실에 넘긴 `LabRuntime.hudControl` 값. 거둘 때 다른 HUD가 넘긴 것을 지우지 않으려고 들고 있는다 */
  private _labHandle: typeof LabRuntime.hudControl = null;

  // 필수 프로퍼티 검증 → 구 XP 바 숨김 및 레벨 플레이스홀더 초기화 → HP 바 색 적용 → 실험실 제어 핸들 등록
  onLoad() {
    if (!this.hpLabel || !this.hpBar) {
      console.error('[HudController] required properties not assigned');
      this.enabled = false;
      return;
    }
    if (this.xpBar) this.xpBar.node.active = false;
    // levelLabel 노드는 VfxLab UI 몫 측정(`?lab=measure&off=ui`)과 라운드 누적 SP 표시를 겸하므로 활성 유지하고,
    // ExperienceManager 준비 전 씬 플레이스홀더("LevelLabel")가 노출되지 않도록 빈 문자열로 초기화한다.
    if (this.levelLabel) this.levelLabel.string = '';

    // 바 채움 색을 테마 단일 출처에서 적용 — 에디터의 흰 스프라이트를 코드가 틴트한다.
    if (this.hpBar?.barSprite) this.hpBar.barSprite.color = COLORS.HP_FILL;

    this._initSpellSlots();
    this._registerLabHandle();
  }

  onDestroy() {
    if (LabRuntime.hudControl === this._labHandle) LabRuntime.hudControl = null;
  }

  // 매 프레임 HP·웨이브·타이머·라운드 누적 SP를 갱신하고, 보유 마법 변경 시 아이콘 행을 재빌드한다
  update() {
    this._updateHp();
    this._updateWaveInfo();
    this._updateSpInfo();
    this._updateSpellRow();
  }

  /** 카탈로그 키를 현재 언어로 해석한다 (로드 전엔 키 폴백). */
  private _t(key: string, params?: Record<string, string | number>): string {
    return I18n.instance ? I18n.instance.t(key, params) : key;
  }

  /**
   * HUD 노드를 켜고 끄는 함수와 HUD 라벨을 `LabRuntime.hudControl`에 넘긴다. HUD 노드를 끄면 이 컴포넌트의
   * `update`도 멈춰 스스로 다시 켤 수 없으므로, UI 몫 측정 · 폰트 판정 화면은 이 함수로 바깥에서 켜고 끈다.
   */
  private _registerLabHandle(): void {
    const slotLabels = this._spellSlots
      .map((n) => n.getComponentInChildren(Label))
      .filter((l): l is Label => l !== null);
    this._labHandle = {
      setActive: (active: boolean) => {
        if (this.isValid) this.node.active = active;
      },
      labels: {
        hp: this.hpLabel,
        wave: this.waveLabel,
        timer: this.timerLabel,
        level: this.levelLabel,
        spellSlots: slotLabels,
      },
    };
    LabRuntime.hudControl = this._labHandle;
  }

  /** HP 레이블과 HP 바를 현재 값으로 갱신한다. 실험실(`VfxLab`)이 라벨 글자를 쓰는 동안은 바만 갱신한다. */
  private _updateHp(): void {
    if (!this.hpLabel) return;
    const gm = GameManager.instance;
    if (!gm) return;
    if (!LabRuntime.hudDriven) {
      this.hpLabel.string = this._t('hud.hp', {
        cur: formatNumber(Math.ceil(gm.playerHp)),
      });
    }
    if (this.hpBar) this.hpBar.progress = barRatio(gm.playerHp, gm.maxPlayerHp);
  }

  /**
   * 웨이브 번호와 전체 게임 잔여 시간을 갱신한다. 실험실(`VfxLab`)이 라벨 글자를 쓰는 동안은 건너뛴다 —
   * 둘이 같은 라벨에 매 프레임 쓰면 늦게 도는 쪽이 이겨 문자열이 바뀌는 횟수가 실행 순서에 달린다.
   */
  private _updateWaveInfo(): void {
    if (LabRuntime.hudDriven) return;
    const wm = WaveManager.instance;
    const gm = GameManager.instance;
    if (wm && this.waveLabel) {
      this.waveLabel.string = this._t('hud.wave', { wave: wm.waveNumber });
    }
    if (gm && this.timerLabel) {
      this.timerLabel.string = this._t('hud.timer', {
        time: formatTimer(gm.gameTimer),
      });
    }
  }

  /**
   * 이번 라운드 누적 SP를 재활용 `levelLabel`에 천단위 콤마로 표시한다. 실험실(`VfxLab`)이 라벨 글자를
   * 쓰는 동안은 쓰기를 양보하고, 일반 플레이에서는 표시 문자열이 바뀔 때만 대입한다.
   */
  private _updateSpInfo(): void {
    if (LabRuntime.hudDriven || !this.levelLabel) return;
    const xp = ExperienceManager.instance;
    if (!xp) return;
    const next = this._t('hud.sp', { amount: formatNumber(xp.collectedAmount) });
    if (this.levelLabel.string !== next) this.levelLabel.string = next;
  }

  /** 슬롯 프리팹을 MAX_SLOTS개 인스턴스화해 컨테이너에 붙인다(로드 1회). MAX_SLOTS만 바꾸면 칸 수가 따라 변한다. */
  private _initSpellSlots(): void {
    if (!this.spellSlotPrefab || !this.spellSlotContainer) return;
    for (let i = 0; i < MAX_SLOTS; i++) {
      const node = instantiate(this.spellSlotPrefab);
      this.spellSlotContainer.addChild(node);
      this._spellSlots.push(node);
    }
  }

  /**
   * 보유 마법이 바뀌었을 때만(id 서명 비교) 아이콘 행을 재빌드한다. 보유·티어는 카드 픽에서만
   * 변하므로 매 프레임 서명만 비교하고, 달라졌을 때 순수 로직으로 슬롯 배열을 만들어 노드에 적용한다.
   */
  private _updateSpellRow(): void {
    if (this._spellSlots.length === 0) return;
    const caster = SpellCaster.instance;
    const dm = DataManager.instance;
    if (!caster || !dm?.isReady) return;
    const ownedIds = caster.loadout.spells;
    const key = ownedIds.join(',');
    if (key === this._spellRowKey) return; // 보유 마법 미변경 → 재빌드 생략
    this._spellRowKey = key;
    const row = buildSpellIconRow(ownedIds, (id) => dm.getSpell(id), MAX_SLOTS);
    for (let i = 0; i < this._spellSlots.length; i++) {
      this._applySlot(this._spellSlots[i], row[i]);
    }
  }

  /** 슬롯 노드 하나에 슬롯 데이터를 적용한다 — 채운 칸은 분류색 + 티어 라벨, 빈 칸은 placeholder 톤 + 빈 라벨. */
  private _applySlot(node: Node, slot: SpellIconSlot | null): void {
    const sprite = node.getComponent(Sprite);
    const label = node.getComponentInChildren(Label);
    if (slot) {
      if (sprite)
        sprite.color = new Color(slot.colorRgb[0], slot.colorRgb[1], slot.colorRgb[2], 255);
      if (label) label.string = slot.label;
    } else {
      if (sprite) sprite.color = COLORS.PLACEHOLDER_BORDER;
      if (label) label.string = '';
    }
  }
}
