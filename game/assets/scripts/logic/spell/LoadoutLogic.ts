import { BASE_MEMORIZE_SLOTS, MAX_SLOT_BREAK_LV } from '../shared/SaveLogic';

/** 기본 로드아웃 슬롯 수 (메모라이즈 기본 정원 — 6슬롯) */
export const MAX_SLOTS = BASE_MEMORIZE_SLOTS;
/** 한계 돌파(`slotBreakLv` 최대 2)까지 포함한 최대 로드아웃 슬롯 수 (8슬롯) */
export const MAX_LOADOUT_SLOTS = BASE_MEMORIZE_SLOTS + MAX_SLOT_BREAK_LV;

/** 슬롯 정원을 [BASE_MEMORIZE_SLOTS, MAX_LOADOUT_SLOTS] 범위 정수로 고정한다. */
function clampSlotLimit(limit: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) {
    return BASE_MEMORIZE_SLOTS;
  }
  const truncated = Math.floor(limit);
  if (truncated < BASE_MEMORIZE_SLOTS) return BASE_MEMORIZE_SLOTS;
  if (truncated > MAX_LOADOUT_SLOTS) return MAX_LOADOUT_SLOTS;
  return truncated;
}

/**
 * 마법 슬롯(로드아웃) 관리 순수 로직 — cc import 없음.
 *
 * - 기본 6슬롯에서 한계 돌파에 따라 최대 8슬롯까지 동적 확장한다.
 * - 분류 중복은 허용하되 동일 마법(같은 id)은 중복 보유할 수 없다.
 */
export class LoadoutLogic {
  private _spells: string[] = [];
  private _maxSlots: number;

  /**
   * 로드아웃을 생성한다.
   * @param maxSlots 초기 활성 슬롯 정원 (6..8 클램프, 비유한 숫자는 6 폴백)
   */
  constructor(maxSlots: number = BASE_MEMORIZE_SLOTS) {
    this._maxSlots = clampSlotLimit(maxSlots);
  }

  /** 현재 활성 슬롯 정원 (6..8) */
  get maxSlots(): number {
    return this._maxSlots;
  }

  /** 현재 보유 마법 수 */
  get count(): number {
    return this._spells.length;
  }

  /** 모든 슬롯이 찼는지 (보유 수가 활성 정원 이상이면 true) */
  get isFull(): boolean {
    return this._spells.length >= this._maxSlots;
  }

  /**
   * 활성 슬롯 정원을 갱신한다.
   * 정원을 현재 보유 수보다 작게 줄여도 기존 보유 마법을 삭제하지 않고 추가 장착만 막는다.
   * @param limit 목표 슬롯 정원 (6..8 클램프, 비유한 숫자는 6 폴백)
   * @returns 실제로 적용된 슬롯 정원
   */
  setMaxSlots(limit: number): number {
    this._maxSlots = clampSlotLimit(limit);
    return this._maxSlots;
  }

  /** 보유 마법 id 목록(복사본 — 외부 변형 차단) */
  get spells(): string[] {
    return [...this._spells];
  }

  /** 해당 마법을 보유 중인지 */
  hasSpell(id: string): boolean {
    return this._spells.includes(id);
  }

  /**
   * 마법을 슬롯에 추가한다.
   * @param id 마법 id
   * @returns 추가 성공 여부. 슬롯이 가득 찼거나 이미 보유 중이면 false.
   */
  addSpell(id: string): boolean {
    if (this.isFull || this.hasSpell(id)) return false;
    this._spells.push(id);
    return true;
  }

  /**
   * 마법을 슬롯에서 제거한다.
   * @param id 마법 id
   * @returns 제거 성공 여부. 보유 중이 아니면 false.
   */
  removeSpell(id: string): boolean {
    const idx = this._spells.indexOf(id);
    if (idx === -1) return false;
    this._spells.splice(idx, 1);
    return true;
  }
}
