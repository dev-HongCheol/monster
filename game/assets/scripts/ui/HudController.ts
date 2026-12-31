import {
  _decorator,
  Color,
  Component,
  instantiate,
  Label,
  Layout,
  Node,
  Prefab,
  ProgressBar,
  Sprite,
  UITransform,
  Widget,
} from 'cc';
import { SpellCaster } from '../components/spell/SpellCaster';
import { getLabBridge } from '../logic/shared/LabPort';
import { MAX_LOADOUT_SLOTS, MAX_SLOTS } from '../logic/spell/LoadoutLogic';
import { barRatio, formatNumber, formatTimer } from '../logic/ui/HudFormatLogic';
import {
  buildSpellIconRow,
  computeSpellContainerWidth,
  type SpellIconSlot,
} from '../logic/ui/SpellIconRowLogic';
import { DataManager } from '../systems/DataManager';
import { GameManager } from '../systems/GameManager';
import { I18n } from '../systems/I18n';
import { SpDropManager } from '../systems/SpDropManager';
import { WaveManager } from '../systems/WaveManager';
import { COLORS, SIZES } from './Theme';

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
  /** 마법 슬롯 한 칸 프리팹 (분류색 Sprite + 티어 Label). MAX_LOADOUT_SLOTS개 복제한다. */
  @property(Prefab) spellSlotPrefab: Prefab | null = null;
  /** 슬롯들이 붙는 부모 노드 (고정 행 그리드 Layout 권장). */
  @property(Node) spellSlotContainer: Node | null = null;

  /** 인스턴스화한 슬롯 노드들 (길이 MAX_LOADOUT_SLOTS). */
  private _spellSlots: Node[] = [];
  /** 마지막으로 그린 보유 마법 서명(maxSlots|id join) — 바뀔 때만 슬롯을 재빌드한다. */
  private _spellRowKey: string | null = null;
  /** 마지막으로 컨테이너 폭·정렬을 맞춘 활성 슬롯 정원 (씬 기본값 6). */
  private _lastMaxSlots: number = MAX_SLOTS;
  /** 실험실 포트에 등록한 HUD 제어 핸들 해제 함수. 자신의 핸들일 때만 해제한다. */
  private _unregisterLabHud: (() => void) | null = null;

  // 필수 프로퍼티 검증 → 구 XP 바 숨김 및 레벨 플레이스홀더 초기화 → HP 바 색 적용 → 실험실 제어 핸들 등록
  onLoad() {
    if (!this.hpLabel || !this.hpBar) {
      console.error('[HudController] required properties not assigned');
      this.enabled = false;
      return;
    }
    if (this.xpBar) this.xpBar.node.active = false;
    // levelLabel 노드는 VfxLab UI 몫 측정(`?lab=measure&off=ui`)과 라운드 누적 SP 표시를 겸하므로 활성 유지하고,
    // SpDropManager 준비 전 씬 플레이스홀더("LevelLabel")가 노출되지 않도록 빈 문자열로 초기화한다.
    if (this.levelLabel) this.levelLabel.string = '';

    // 바 채움 색을 테마 단일 출처에서 적용 — 에디터의 흰 스프라이트를 코드가 틴트한다.
    if (this.hpBar?.barSprite) this.hpBar.barSprite.color = COLORS.HP_FILL;

    this._initSpellSlots();
    this._registerLabHandle();
  }

  onDestroy() {
    this._unregisterLabHud?.();
    this._unregisterLabHud = null;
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
   * HUD 노드를 켜고 끄는 함수와 HUD 라벨을 실험실 포트(`LabPort`)에 등록한다. HUD 노드를 끄면 이 컴포넌트의
   * `update`도 멈춰 스스로 다시 켤 수 없으므로, UI 몫 측정 · 폰트 판정 화면은 이 함수로 바깥에서 켜고 끈다.
   */
  private _registerLabHandle(): void {
    const slotLabels = this._spellSlots
      .map((n) => n.getComponentInChildren(Label))
      .filter((l): l is Label => l !== null);
    this._unregisterLabHud = getLabBridge().registerHudControl({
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
    });
  }

  /** HP 레이블과 HP 바를 현재 값으로 갱신한다. 실험실(`VfxLab`)이 라벨 글자를 쓰는 동안은 바만 갱신한다. */
  private _updateHp(): void {
    if (!this.hpLabel) return;
    const gm = GameManager.instance;
    if (!gm) return;
    if (!getLabBridge().isHudDriven()) {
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
    if (getLabBridge().isHudDriven()) return;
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
    if (getLabBridge().isHudDriven() || !this.levelLabel) return;
    const spDrop = SpDropManager.instance;
    if (!spDrop) return;
    const next = this._t('hud.sp', { amount: formatNumber(spDrop.collectedAmount) });
    if (this.levelLabel.string !== next) this.levelLabel.string = next;
  }

  /**
   * 슬롯 프리팹을 MAX_LOADOUT_SLOTS(8)개 인스턴스화해 컨테이너에 붙인다(로드 1회).
   * 기본 6슬롯 초과분(6..7번)은 초기 비활성화해 두고, 런타임 정원이 확장될 때 노출한다.
   */
  private _initSpellSlots(): void {
    if (!this.spellSlotPrefab || !this.spellSlotContainer) return;
    for (let i = 0; i < MAX_LOADOUT_SLOTS; i++) {
      const node = instantiate(this.spellSlotPrefab);
      // 7·8번 슬롯은 한계 돌파 전 숨겨 둬 기본 6슬롯 레이아웃(3열×2행)을 유지한다.
      if (i >= MAX_SLOTS) node.active = false;
      this.spellSlotContainer.addChild(node);
      this._spellSlots.push(node);
    }
  }

  /**
   * 활성 슬롯 정원이나 보유 마법이 바뀌었을 때만 아이콘 행을 재빌드한다.
   * 정원이 달라지면 컨테이너 폭과 Widget/Layout 정렬을 함께 갱신해 오른쪽 잘림을 막는다.
   */
  private _updateSpellRow(): void {
    if (this._spellSlots.length === 0) return;
    const caster = SpellCaster.instance;
    const dm = DataManager.instance;
    if (!caster || !dm?.isReady) return;
    const maxSlots = Math.min(this._spellSlots.length, caster.loadout.maxSlots);
    const ownedIds = caster.loadout.spells;
    const key = `${maxSlots}|${ownedIds.join(',')}`;
    if (key === this._spellRowKey) return; // 정원·보유 마법 미변경 → 재빌드 생략
    this._spellRowKey = key;
    const row = buildSpellIconRow(ownedIds, (id) => dm.getSpell(id), maxSlots);
    for (let i = 0; i < this._spellSlots.length; i++) {
      const node = this._spellSlots[i];
      const active = i < maxSlots;
      node.active = active;
      if (active) this._applySlot(node, row[i]);
    }
    if (maxSlots !== this._lastMaxSlots) {
      this._lastMaxSlots = maxSlots;
      this._syncSpellContainerLayout(maxSlots);
    }
  }

  /**
   * 활성 슬롯 정원에 맞춰 컨테이너 폭을 갱신하고 우하단 Widget 정렬과 그리드 Layout을 즉시 반영한다.
   * 씬의 Widget은 `ON_WINDOW_RESIZE`라 런타임 폭 변경 후 자동 재정렬되지 않으므로 `updateAlignment()`를 수동 호출한다.
   */
  private _syncSpellContainerLayout(maxSlots: number): void {
    const container = this.spellSlotContainer;
    if (!container) return;
    const uiTransform = container.getComponent(UITransform);
    const layout = container.getComponent(Layout);
    const rows =
      layout && layout.constraint === Layout.Constraint.FIXED_ROW && layout.constraintNum > 0
        ? layout.constraintNum
        : 2;
    const gap = layout ? layout.spacingX : SIZES.GAP;
    const width = computeSpellContainerWidth(maxSlots, SIZES.SKILL_SLOT, gap, rows);
    if (uiTransform) uiTransform.setContentSize(width, uiTransform.height);
    container.getComponent(Widget)?.updateAlignment();
    layout?.updateLayout();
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
