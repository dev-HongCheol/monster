import type { ISagesEyeReduction } from '../../data/GameTypes';

/**
 * 마법별 자동 발사 쿨다운 타이머 관리 순수 로직 — cc import 없음.
 *
 * - 보유 마법 각각 독립 쿨다운 타이머로 자동 발사
 * - 타깃이 없어 발사하지 못하면(`consume` 미호출) 쿨다운이 소모되지 않아
 *   적 등장 즉시 발사된다 (기존 단일 발사 `_attackTimer` 동작 보존)
 * - 쿨다운 중 외부 차감으로 0이 된 마법은 같은 프레임에 즉시 발동하지 않고 다음 tick부터 발동한다(다음 프레임 발동 유예 계약)
 */
export class FireSchedulerLogic {
  /** 마법 id → 남은 쿨다운(sec). <= 0 이면 발사 준비됨. */
  private _timers = new Map<string, number>();
  /** 이번 프레임에 쿨다운 차감으로 0이 돼 다음 tick까지 발동이 유예된 마법 id 집합. */
  private _deferredReady = new Set<string>();

  /**
   * 활성 마법들의 타이머를 dt만큼 감소시킨다.
   * 직전 프레임에 0으로 차감돼 유예된 마법은 이 진입 시점에 유예가 해제된다.
   * 신규 마법(타이머 없음)은 0으로 초기화 → 즉시 발사 가능.
   * 로드아웃에서 빠진 마법(`activeIds`에 없음)의 타이머는 정리한다.
   * @param dt 경과 시간(sec)
   * @param activeIds 현재 로드아웃 보유 마법 id 목록
   */
  tick(dt: number, activeIds: string[]): void {
    this._deferredReady.clear();
    const active = new Set(activeIds);
    for (const id of activeIds) {
      const t = this._timers.get(id);
      // 신규 마법은 0(즉시 발사 가능), 기존 마법은 dt만큼 감소
      this._timers.set(id, t === undefined ? 0 : t - dt);
    }
    // 로드아웃에서 빠진 마법 타이머 정리 — Cocos 웹 빌드 Babel loose 모드는 `[...iterable]`을
    // 배열 전용 변환으로 낮춰 MapIterator를 깨뜨리므로 Array.from으로 스냅샷을 만든다(F150).
    for (const id of Array.from(this._timers.keys())) {
      if (!active.has(id)) this._timers.delete(id);
    }
  }

  /**
   * 해당 마법이 발사 준비됐는지 여부.
   * @param id 마법 id
   * @returns 유예 상태가 아니고 타이머가 0 이하이면 true. 미등록 마법은 false.
   */
  isReady(id: string): boolean {
    if (this._deferredReady.has(id)) return false;
    const t = this._timers.get(id);
    return t !== undefined && t <= 0;
  }

  /**
   * 발사 후 호출 — 유예를 해제하고 타이머를 쿨다운으로 리셋한다.
   * @param id 마법 id
   * @param cooldown 다음 발사까지 대기 시간(sec)
   */
  consume(id: string, cooldown: number): void {
    this._deferredReady.delete(id);
    this._timers.set(id, cooldown);
  }

  /**
   * 해당 마법의 남은 쿨다운(sec)을 반환한다.
   * 미등록이거나 타이머가 0 이하이면 0을 반환한다.
   * @param id 마법 id
   */
  getRemaining(id: string): number {
    const t = this._timers.get(id);
    return t !== undefined && t > 0 ? t : 0;
  }

  /**
   * 등록된 모든 마법의 남은 쿨다운 스냅샷(방어 복사본)을 반환한다.
   * 외부 변형이 내부 타이머에 영향을 주지 않도록 새 Map을 생성해 0 이상으로 정규화한다.
   */
  getAllRemaining(): Map<string, number> {
    const snapshot = new Map<string, number>();
    // Cocos 웹 빌드 Babel loose 모드에서 Map 이터레이터 스프레드가 깨지므로 forEach를 쓴다(F150).
    this._timers.forEach((t, id) => {
      snapshot.set(id, t > 0 ? t : 0);
    });
    return snapshot;
  }

  /**
   * 등록된 마법의 남은 쿨다운을 직접 설정한다.
   * 쿨다운 중(`prev > 0`)이던 마법이 0이 되면 같은 프레임 발동 순서 의존을 막기 위해 다음 tick까지 유예한다.
   * @param id 마법 id
   * @param sec 목표 잔여 시간(sec). 음수는 0으로 클램프된다.
   * @returns 적용 여부. 미등록 마법이거나 비유한 숫자면 false.
   */
  setRemaining(id: string, sec: number): boolean {
    if (!this._timers.has(id)) return false;
    if (typeof sec !== 'number' || !Number.isFinite(sec)) return false;
    const prev = this._timers.get(id) ?? 0;
    const clamped = Math.max(0, sec);
    this._timers.set(id, clamped);
    if (prev > 0 && clamped === 0) {
      this._deferredReady.add(id);
    } else if (clamped > 0) {
      this._deferredReady.delete(id);
    }
    return true;
  }

  /**
   * 현자의 눈(`SupportSpellLogic.resolveSagesEyeReduction`) 차감 결과를 일괄 적용한다.
   * 쿨다운이 감소하는 방향으로만 적용해 역증가·미등록 주입·NaN 오염을 차단한다.
   * @param reductions 차감 대상 목록 (`spellId`, `newRemainingSec`)
   * @returns 실제로 차감이 적용된 마법 수
   */
  applyCooldownReductions(
    reductions: readonly Pick<ISagesEyeReduction, 'spellId' | 'newRemainingSec'>[],
  ): number {
    let applied = 0;
    for (let i = 0; i < reductions.length; i++) {
      const r = reductions[i];
      const current = this.getRemaining(r.spellId);
      if (current <= 0) continue;
      if (typeof r.newRemainingSec !== 'number' || !Number.isFinite(r.newRemainingSec)) continue;
      const next = Math.min(current, Math.max(0, r.newRemainingSec));
      if (next < current && this.setRemaining(r.spellId, next)) {
        applied += 1;
      }
    }
    return applied;
  }
}
