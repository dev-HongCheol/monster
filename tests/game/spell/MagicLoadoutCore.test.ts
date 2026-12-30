import { beforeEach, describe, expect, it } from 'vitest';
import {
  LoadoutLogic,
  MAX_LOADOUT_SLOTS,
  MAX_SLOTS,
} from '../../../game/assets/scripts/logic/spell/LoadoutLogic';

describe('LoadoutLogic', () => {
  let loadout: LoadoutLogic;

  beforeEach(() => {
    loadout = new LoadoutLogic();
  });

  it('초기 로드아웃은 비어 있다 (count=0, isFull=false)', () => {
    expect(loadout.count).toBe(0);
    expect(loadout.isFull).toBe(false);
    expect(loadout.spells).toEqual([]);
  });

  it('addSpell은 추가 성공 시 true를 반환하고 보유 상태가 된다', () => {
    expect(loadout.addSpell('fireball')).toBe(true);
    expect(loadout.count).toBe(1);
    expect(loadout.hasSpell('fireball')).toBe(true);
  });

  it('분류가 같은 서로 다른 마법을 동시에 보유할 수 있다', () => {
    expect(loadout.addSpell('fireball')).toBe(true);
    expect(loadout.addSpell('meteor')).toBe(true);
    expect(loadout.count).toBe(2);
    expect(loadout.hasSpell('fireball')).toBe(true);
    expect(loadout.hasSpell('meteor')).toBe(true);
  });

  it('이미 보유한 마법을 다시 추가하면 false, count 불변', () => {
    loadout.addSpell('fireball');
    expect(loadout.addSpell('fireball')).toBe(false);
    expect(loadout.count).toBe(1);
  });

  it('6슬롯이 가득 차면 isFull=true, 7번째 추가는 false', () => {
    for (let i = 0; i < MAX_SLOTS; i++) {
      expect(loadout.addSpell(`spell${i}`)).toBe(true);
    }
    expect(loadout.isFull).toBe(true);
    expect(loadout.addSpell('overflow')).toBe(false);
    expect(loadout.count).toBe(MAX_SLOTS);
    expect(loadout.hasSpell('overflow')).toBe(false);
  });

  it('removeSpell: 보유 중이면 제거 후 true, 미보유면 false', () => {
    loadout.addSpell('fireball');
    expect(loadout.removeSpell('fireball')).toBe(true);
    expect(loadout.hasSpell('fireball')).toBe(false);
    expect(loadout.count).toBe(0);
    expect(loadout.removeSpell('fireball')).toBe(false);
  });

  it('removeSpell으로 빈 슬롯이 생기면 다시 추가할 수 있다', () => {
    for (let i = 0; i < MAX_SLOTS; i++) loadout.addSpell(`spell${i}`);
    loadout.removeSpell('spell0');
    expect(loadout.isFull).toBe(false);
    expect(loadout.addSpell('newspell')).toBe(true);
  });

  it('spells getter는 복사본을 반환하여 외부 변형이 내부에 영향을 주지 않는다', () => {
    loadout.addSpell('fireball');
    const snapshot = loadout.spells;
    snapshot.push('hacked');
    expect(loadout.count).toBe(1);
    expect(loadout.hasSpell('hacked')).toBe(false);
  });

  it('기본 정원은 6이고 최대 확장 정원 상수 MAX_LOADOUT_SLOTS는 8이다', () => {
    expect(MAX_SLOTS).toBe(6);
    expect(MAX_LOADOUT_SLOTS).toBe(8);
    expect(loadout.maxSlots).toBe(6);
  });

  it('생성자와 setMaxSlots로 7·8슬롯까지 확장하고 상한 초과 추가를 차단한다', () => {
    const seven = new LoadoutLogic(7);
    expect(seven.maxSlots).toBe(7);
    for (let i = 0; i < 7; i++) expect(seven.addSpell(`s${i}`)).toBe(true);
    expect(seven.isFull).toBe(true);
    expect(seven.addSpell('s7')).toBe(false);

    expect(seven.setMaxSlots(8)).toBe(8);
    expect(seven.maxSlots).toBe(8);
    expect(seven.isFull).toBe(false);
    expect(seven.addSpell('s7')).toBe(true);
    expect(seven.isFull).toBe(true);
    expect(seven.addSpell('s8')).toBe(false);
  });

  it('슬롯 상한은 6..8 범위로 클램프하고 비유한 숫자는 6으로 폴백한다', () => {
    expect(new LoadoutLogic(0).maxSlots).toBe(6);
    expect(new LoadoutLogic(-3).maxSlots).toBe(6);
    expect(new LoadoutLogic(5).maxSlots).toBe(6);
    expect(new LoadoutLogic(9).maxSlots).toBe(8);
    expect(new LoadoutLogic(99).maxSlots).toBe(8);
    expect(new LoadoutLogic(Number.NaN).maxSlots).toBe(6);
    expect(new LoadoutLogic(Number.POSITIVE_INFINITY).maxSlots).toBe(6);
    expect(new LoadoutLogic(7.9).maxSlots).toBe(7);

    expect(loadout.setMaxSlots(0)).toBe(6);
    expect(loadout.setMaxSlots(99)).toBe(8);
    expect(loadout.setMaxSlots(Number.NaN)).toBe(6);
    expect(loadout.setMaxSlots(7.9)).toBe(7);
  });

  it('8개 보유 상태에서 setMaxSlots(6)으로 축소해도 기존 보유 마법을 보존하고 추가 장착만 막는다', () => {
    loadout.setMaxSlots(8);
    for (let i = 0; i < 8; i++) expect(loadout.addSpell(`s${i}`)).toBe(true);

    expect(loadout.setMaxSlots(6)).toBe(6);
    expect(loadout.count).toBe(8);
    expect(loadout.isFull).toBe(true);
    expect(loadout.addSpell('overflow')).toBe(false);

    // 2개 제거해 6개면 여전히 가득 찬 상태
    loadout.removeSpell('s0');
    loadout.removeSpell('s1');
    expect(loadout.count).toBe(6);
    expect(loadout.isFull).toBe(true);
    expect(loadout.addSpell('blocked')).toBe(false);

    // 1개 더 제거해 5개가 되면 다시 추가 가능
    loadout.removeSpell('s2');
    expect(loadout.isFull).toBe(false);
    expect(loadout.addSpell('allowed')).toBe(true);
  });
});
