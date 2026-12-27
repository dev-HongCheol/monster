import { describe, expect, it } from 'vitest';
import type {
  GearSlot,
  ItemInstance,
  SaveDataV1,
} from '../../../game/assets/scripts/data/GameTypes';
import {
  ACTIVE_GEAR_SLOTS,
  ACTIVE_RELIC_SLOTS,
  ALL_GEAR_SLOTS,
  canCommitRound,
  canStartNewRound,
  cloneSaveData,
  commitRound,
  createInitialSaveData,
  exportSaveString,
  getUtf8ByteLength,
  type ICommitRoundInput,
  type ISaveValidationCatalog,
  importSaveString,
  isActiveGearSlot,
  isActiveRelicSlot,
  MAX_ID_LENGTH,
  MAX_IMPORT_BYTES,
  MAX_ITEM_INVENTORY,
  MAX_JSON_DEPTH,
  MAX_PENDING_BOSS_DROPS,
  parseSaveData,
  SAVE_VERSION,
  safeParseJsonWithoutPollution,
  serializeSaveData,
} from '../../../game/assets/scripts/logic/shared/SaveLogic';

/** 1구역 최소 카탈로그 대역 — F186b~d 실 데이터 도입 전 불변식 검증용. */
function makeCatalog(overrides: Partial<ISaveValidationCatalog> = {}): ISaveValidationCatalog {
  return {
    spells: {
      fire_bolt: {
        memorizeCost: 2,
        allowedSubUpgrades: ['damage', 'cooldown', 'projectileCount'],
      },
      ice_missile: {
        memorizeCost: 2,
        allowedSubUpgrades: ['damage', 'cooldown', 'projectileCount', 'duration'],
      },
      flame_pillar: {
        memorizeCost: 9,
        allowedSubUpgrades: ['damage', 'cooldown', 'projectileCount', 'range'],
      },
      heavy_spell: {
        memorizeCost: 20,
        allowedSubUpgrades: ['damage'],
      },
    },
    items: {
      oak_staff: { itemKind: 'equipment', gearSlot: 'staff' },
      mana_cloth_robe: { itemKind: 'equipment', gearSlot: 'armor' },
      leather_helmet: { itemKind: 'equipment', gearSlot: 'helmet' },
      yeouiju: { itemKind: 'relic' },
      gold_crown: { itemKind: 'relic' },
      book_flame_pillar: { itemKind: 'spell_book' },
    },
    enemyIds: ['dalgyal', 'dueokshini', 'imugi'],
    bosses: {
      imugi: {
        zoneId: 1,
        minTrackIndex: 10,
        dropRolls: 2,
        dropPoolItemIds: [
          'oak_staff',
          'mana_cloth_robe',
          'yeouiju',
          'gold_crown',
          'book_flame_pillar',
        ],
      },
    },
    zoneBossIds: {
      '1': 'imugi',
    },
    checkpointTrackIndices: [0, 5],
    isUnlockPairValid: (trackIndex, zone) => {
      if (trackIndex < 0 || zone < 1) return false;
      if (trackIndex >= 10) return zone === 2;
      return zone === 1;
    },
    ...overrides,
  };
}

function makeItem(uid: string, itemId: string, itemKind: ItemInstance['itemKind']): ItemInstance {
  return { uid, itemId, itemKind };
}

function makeRoundInput(overrides: Partial<ICommitRoundInput> = {}): ICommitRoundInput {
  return {
    roundId: 'round-1',
    endReason: 'timer_expired',
    earnedSp: 120,
    reachedTrackIndex: 3,
    reachedZone: 1,
    ...overrides,
  };
}

describe('초기 생성·복사·활성 슬롯 화이트리스트', () => {
  it('createInitialSaveData는 독립 참조를 가진 v1 초기 상태를 반환한다', () => {
    const a = createInitialSaveData();
    const b = createInitialSaveData();

    expect(a.version).toBe(SAVE_VERSION);
    expect(a.sp).toBe(0);
    expect(a.highestUnlockedZone).toBe(1);
    expect(a.highestUnlockedTrackIndex).toBe(0);
    expect(a.clearedBossIds).toEqual([]);
    expect(a.unlockedSpellIds).toEqual(['fire_bolt']);
    expect(a.equippedSpellIds).toEqual(['fire_bolt']);
    expect(a.spellSubLevels).toEqual({});
    expect(a.itemInventory).toEqual([]);
    expect(a.pendingBossDrops).toEqual([]);
    expect(a.equippedRelics).toEqual([null, null, null]);
    expect(a.lastCommittedRoundId).toBeNull();
    expect(a.codex).toEqual({
      checkpointTrackIndex: 0,
      zoneCompressionLevels: {},
      enemyWeightLv: {},
      enemySpDropLv: {},
    });
    expect(a.bodyUpgrades).toEqual({
      maxHpLv: 0,
      defenseLv: 0,
      spGainLv: 0,
      attackLv: 0,
      castSpeedLv: 0,
      capacityBreakLv: 0,
      slotBreakLv: 0,
    });
    for (const slot of ALL_GEAR_SLOTS) {
      expect(a.equippedGear[slot]).toBeNull();
    }

    a.unlockedSpellIds.push('ice_missile');
    a.equippedGear.staff = makeItem('u1', 'oak_staff', 'equipment');
    expect(b.unlockedSpellIds).toEqual(['fire_bolt']);
    expect(b.equippedGear.staff).toBeNull();
  });

  it('cloneSaveData는 중첩 객체와 배열을 원본과 분리한다', () => {
    const original = createInitialSaveData();
    original.itemInventory.push(makeItem('u1', 'oak_staff', 'equipment'));
    original.spellSubLevels.fire_bolt = { damage: 2 };

    const copy = cloneSaveData(original);
    copy.itemInventory[0].uid = 'mutated';
    copy.spellSubLevels.fire_bolt.damage = 5;

    expect(original.itemInventory[0].uid).toBe('u1');
    expect(original.spellSubLevels.fire_bolt.damage).toBe(2);
  });

  it('MVP 활성 슬롯 화이트리스트 헬퍼가 staff·armor와 유물 0번만 허용한다', () => {
    expect(ACTIVE_GEAR_SLOTS).toEqual(['staff', 'armor']);
    expect(ACTIVE_RELIC_SLOTS).toEqual([0]);
    for (const slot of ALL_GEAR_SLOTS) {
      expect(isActiveGearSlot(slot as GearSlot)).toBe(slot === 'staff' || slot === 'armor');
    }
    expect(isActiveRelicSlot(0)).toBe(true);
    expect(isActiveRelicSlot(1)).toBe(false);
    expect(isActiveRelicSlot(2)).toBe(false);
  });
});

describe('getUtf8ByteLength·safeParseJsonWithoutPollution·serializeSaveData', () => {
  it('한글 멀티바이트 문자열의 UTF-8 바이트 길이를 정확히 계산한다', () => {
    expect(getUtf8ByteLength('abc')).toBe(3);
    expect(getUtf8ByteLength('가나다')).toBe(9);
  });

  it('65536바이트까지는 통과하고 65537바이트는 거부한다 (한글 포함)', () => {
    const prefix = '{"pad":"';
    const suffix = '"}';
    const exactFill = MAX_IMPORT_BYTES - getUtf8ByteLength(prefix) - getUtf8ByteLength(suffix);
    const exact = `${prefix}${'a'.repeat(exactFill)}${suffix}`;
    expect(getUtf8ByteLength(exact)).toBe(MAX_IMPORT_BYTES);
    expect(safeParseJsonWithoutPollution(exact).ok).toBe(true);

    const overAscii = `${prefix}${'a'.repeat(exactFill + 1)}${suffix}`;
    const overAsciiResult = safeParseJsonWithoutPollution(overAscii);
    expect(overAsciiResult.ok).toBe(false);
    if (!overAsciiResult.ok) expect(overAsciiResult.errorCode).toBe('size_limit_exceeded');

    // 문자 수는 65536보다 적지만 UTF-8 바이트가 초과하는 한글 문자열
    const koreanCount = Math.floor((exactFill + 3) / 3);
    const overKorean = `${prefix}${'가'.repeat(koreanCount)}${suffix}`;
    expect(overKorean.length).toBeLessThan(MAX_IMPORT_BYTES);
    expect(getUtf8ByteLength(overKorean)).toBeGreaterThan(MAX_IMPORT_BYTES);
    const overKoreanResult = safeParseJsonWithoutPollution(overKorean);
    expect(overKoreanResult.ok).toBe(false);
    if (!overKoreanResult.ok) expect(overKoreanResult.errorCode).toBe('size_limit_exceeded');
  });

  it('최상위 및 중첩 객체의 __proto__·constructor·prototype 키를 차단한다', () => {
    const payloads = [
      '{"__proto__":{"polluted":true}}',
      '{"nested":{"constructor":{"prototype":{"polluted":true}}}}',
      '{"arr":[{"prototype":{"x":1}}]}',
    ];
    for (const raw of payloads) {
      const res = safeParseJsonWithoutPollution(raw);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.errorCode).toBe('prototype_pollution');
    }
  });

  it('MAX_JSON_DEPTH를 초과하는 중첩 배열·객체를 스택 오버플로 없이 거부한다', () => {
    const deepArray = `${'['.repeat(MAX_JSON_DEPTH + 2)}${']'.repeat(MAX_JSON_DEPTH + 2)}`;
    const res = safeParseJsonWithoutPollution(deepArray);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorCode).toBe('json_depth_exceeded');
  });

  it('serializeSaveData는 크기 초과와 순환 참조 오류를 구분해 반환한다', () => {
    const save = createInitialSaveData();
    const ok = serializeSaveData(save);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.byteLength).toBe(getUtf8ByteLength(ok.raw));

    const tooBig = serializeSaveData(save, 10);
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.errorCode).toBe('size_limit_exceeded');

    const cyclic = createInitialSaveData() as unknown as Record<string, unknown>;
    cyclic.self = cyclic;
    const err = serializeSaveData(cyclic as unknown as SaveDataV1);
    expect(err.ok).toBe(false);
    if (!err.ok) expect(err.errorCode).toBe('serialization_error');

    const polluted = createInitialSaveData();
    Object.defineProperty(polluted.codex.enemyWeightLv, 'constructor', {
      value: 1,
      enumerable: true,
    });
    const pollutedRes = serializeSaveData(polluted);
    expect(pollutedRes.ok).toBe(false);
    if (!pollutedRes.ok) expect(pollutedRes.errorCode).toBe('prototype_pollution');
  });
});

describe('parseSaveData — 카탈로그 필수화 및 원자성 불변식', () => {
  it('정상 직렬화 왕복과 비활성 슬롯 값 보존을 허용한다', () => {
    const catalog = makeCatalog();
    const save = createInitialSaveData();
    save.equippedGear.staff = makeItem('s1', 'oak_staff', 'equipment');
    save.equippedGear.helmet = makeItem('h1', 'leather_helmet', 'equipment');
    save.equippedRelics[1] = makeItem('r1', 'gold_crown', 'relic');

    const serialized = serializeSaveData(save);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;

    const parsed = parseSaveData(serialized.raw, catalog);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.warnings).toEqual([]);
    expect(parsed.save.equippedGear.helmet?.itemId).toBe('leather_helmet');
    expect(parsed.save.equippedRelics[1]?.itemId).toBe('gold_crown');
  });

  it('카탈로그가 준비되지 않거나 항목이 깨졌으면 catalog_not_ready를 반환한다', () => {
    const raw = JSON.stringify(createInitialSaveData());
    const unreadyCases: ISaveValidationCatalog[] = [
      makeCatalog({ spells: {} }),
      makeCatalog({ items: {} }),
      makeCatalog({ enemyIds: [] }),
      makeCatalog({ zoneBossIds: {} }),
      makeCatalog({ checkpointTrackIndices: [5] }),
      makeCatalog({
        items: { oak_staff: null as unknown as ISaveValidationCatalog['items'][string] },
      }),
      makeCatalog({
        bosses: { imugi: null as unknown as ISaveValidationCatalog['bosses'][string] },
      }),
      makeCatalog({
        bosses: {
          imugi: { zoneId: 1, minTrackIndex: 10, dropRolls: 0, dropPoolItemIds: ['oak_staff'] },
        },
      }),
      makeCatalog({
        bosses: {
          imugi: { zoneId: 1, minTrackIndex: 10, dropRolls: 2, dropPoolItemIds: ['oak_staff'] },
        },
        zoneBossIds: { '2': 'imugi' },
      }),
      makeCatalog({
        isUnlockPairValid: (trackIndex, zone) => trackIndex >= 10 && zone === 2,
      }),
      makeCatalog({
        spells: {
          fire_bolt: { memorizeCost: 26, allowedSubUpgrades: ['damage'] },
        },
      }),
    ];
    for (const catalog of unreadyCases) {
      const res = parseSaveData(raw, catalog);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.errorCode).toBe('catalog_not_ready');
    }

    // 시작 마법 비용 25(초기 용량 상한)는 정상 준비 상태로 통과한다.
    const cost25 = makeCatalog({
      spells: {
        fire_bolt: { memorizeCost: 25, allowedSubUpgrades: ['damage'] },
      },
    });
    expect(parseSaveData(raw, cost25).ok).toBe(true);

    // 초기 쌍 이후 호출에서 콜백 예외가 발생해도 catalog_not_ready로 구조화 반환한다.
    const throwingCatalog = makeCatalog({
      isUnlockPairValid: (trackIndex, zone) => {
        if (trackIndex > 10) throw new Error('callback failure');
        if (trackIndex >= 10) return zone === 2;
        return zone === 1;
      },
    });
    const highSave = createInitialSaveData();
    highSave.highestUnlockedTrackIndex = 11;
    highSave.highestUnlockedZone = 2;
    const throwParse = importSaveString(JSON.stringify(highSave), throwingCatalog);
    expect(throwParse.ok).toBe(false);
    if (!throwParse.ok) expect(throwParse.errorCode).toBe('catalog_not_ready');

    const initial = createInitialSaveData();
    const throwCommit = commitRound(
      initial,
      makeRoundInput({ roundId: 'r-throw', reachedTrackIndex: 11, reachedZone: 2 }),
      throwingCatalog,
    );
    expect(throwCommit.committed).toBe(false);
    if (!throwCommit.committed) expect(throwCommit.reason).toBe('catalog_not_ready');
    expect(throwCommit.save).toBe(initial);
  });

  it('toString이 변조된 비정상 필드에도 예외 없이 구조화된 실패를 반환한다', () => {
    const catalog = makeCatalog();

    const badCp = createInitialSaveData() as unknown as {
      codex: { checkpointTrackIndex: unknown };
    };
    badCp.codex.checkpointTrackIndex = { toString: null };
    const cpRes = parseSaveData(JSON.stringify(badCp), catalog);
    expect(cpRes.ok).toBe(false);
    if (!cpRes.ok) expect(cpRes.errorCode).toBe('invalid_checkpoint');

    const badKind = createInitialSaveData();
    badKind.itemInventory.push({
      uid: 'u-bad',
      itemId: 'oak_staff',
      itemKind: { toString: 1 } as unknown as ItemInstance['itemKind'],
    });
    const kindRes = parseSaveData(JSON.stringify(badKind), catalog);
    expect(kindRes.ok).toBe(false);
    if (!kindRes.ok) expect(kindRes.errorCode).toBe('invalid_item');
  });

  it('동적 식별자 키 64자는 허용하고 65자 키는 거부한다', () => {
    const id64 = `k${'a'.repeat(MAX_ID_LENGTH - 1)}`;
    const id65 = `k${'a'.repeat(MAX_ID_LENGTH)}`;

    const cat64 = makeCatalog({ enemyIds: ['dalgyal', 'dueokshini', 'imugi', id64] });
    const save64 = createInitialSaveData();
    save64.codex.enemyWeightLv[id64] = 1;
    expect(parseSaveData(JSON.stringify(save64), cat64).ok).toBe(true);

    const cat65 = makeCatalog({ enemyIds: ['dalgyal', 'dueokshini', 'imugi', id65] });
    const save65 = createInitialSaveData();
    save65.codex.enemyWeightLv[id65] = 1;
    const res65 = parseSaveData(JSON.stringify(save65), cat65);
    expect(res65.ok).toBe(false);
    if (!res65.ok) expect(res65.errorCode).toBe('catalog_not_ready');

    const res65ValidCat = parseSaveData(JSON.stringify(save65), cat64);
    expect(res65ValidCat.ok).toBe(false);
    if (!res65ValidCat.ok) expect(res65ValidCat.errorCode).toBe('invalid_schema');
  });

  it.each([
    ['version 불일치', (s: SaveDataV1) => ((s as unknown as { version: number }).version = 2)],
    ['음수 SP', (s: SaveDataV1) => (s.sp = -1)],
    ['소수 SP', (s: SaveDataV1) => (s.sp = 10.5)],
    ['bodyUpgrades 상한 초과', (s: SaveDataV1) => (s.bodyUpgrades.maxHpLv = 21)],
    ['slotBreakLv 상한 초과', (s: SaveDataV1) => (s.bodyUpgrades.slotBreakLv = 3)],
    [
      'equippedGear 필수 키 누락',
      (s: SaveDataV1) => {
        delete (s.equippedGear as Partial<Record<GearSlot, ItemInstance | null>>).gloves;
      },
    ],
    [
      'Record 자리에 배열',
      (s: SaveDataV1) => {
        (s as unknown as { spellSubLevels: unknown }).spellSubLevels = [];
      },
    ],
    [
      'Record 자리에 null',
      (s: SaveDataV1) => {
        (s as unknown as { spellSubLevels: unknown }).spellSubLevels = null;
      },
    ],
    [
      'MAX_ID_LENGTH 초과 식별자',
      (s: SaveDataV1) => {
        s.lastCommittedRoundId = 'r'.repeat(MAX_ID_LENGTH + 1);
      },
    ],
  ])('기본 스키마 위반을 거부한다: %s', (_label, mutate) => {
    const save = createInitialSaveData();
    mutate(save);
    const res = parseSaveData(JSON.stringify(save), makeCatalog());
    expect(res.ok).toBe(false);
  });

  it('4개 컬렉션 전체에서 중복 uid를 발견하면 duplicate_uid로 거부한다', () => {
    const dupA = createInitialSaveData();
    dupA.equippedGear.staff = makeItem('dup-1', 'oak_staff', 'equipment');
    dupA.itemInventory.push(makeItem('dup-1', 'yeouiju', 'relic'));
    const resA = parseSaveData(JSON.stringify(dupA), makeCatalog());
    expect(resA.ok).toBe(false);
    if (!resA.ok) expect(resA.errorCode).toBe('duplicate_uid');

    const dupB = createInitialSaveData();
    dupB.itemInventory.push(makeItem('dup-2', 'yeouiju', 'relic'));
    dupB.pendingBossDrops.push(makeItem('dup-2', 'gold_crown', 'relic'));
    const resB = parseSaveData(JSON.stringify(dupB), makeCatalog());
    expect(resB.ok).toBe(false);
    if (!resB.ok) expect(resB.errorCode).toBe('duplicate_uid');

    const dupC = createInitialSaveData();
    dupC.pendingBossDrops.push(
      makeItem('dup-3', 'yeouiju', 'relic'),
      makeItem('dup-3', 'yeouiju', 'relic'),
    );
    const resC = parseSaveData(JSON.stringify(dupC), makeCatalog());
    expect(resC.ok).toBe(false);
    if (!resC.ok) expect(resC.errorCode).toBe('duplicate_uid');
  });

  it('인벤토리 20칸·대기열 10칸 초과, 마법책 장착, gearSlot 불일치를 거부한다', () => {
    const catalog = makeCatalog();

    const overInv = createInitialSaveData();
    for (let i = 0; i < MAX_ITEM_INVENTORY + 1; i++) {
      overInv.itemInventory.push(makeItem(`i-${i}`, 'oak_staff', 'equipment'));
    }
    const overInvRes = parseSaveData(JSON.stringify(overInv), catalog);
    expect(overInvRes.ok).toBe(false);
    if (!overInvRes.ok) expect(overInvRes.errorCode).toBe('inventory_overflow');

    const overPending = createInitialSaveData();
    for (let i = 0; i < MAX_PENDING_BOSS_DROPS + 1; i++) {
      overPending.pendingBossDrops.push(makeItem(`p-${i}`, 'yeouiju', 'relic'));
    }
    const overPendingRes = parseSaveData(JSON.stringify(overPending), catalog);
    expect(overPendingRes.ok).toBe(false);
    if (!overPendingRes.ok) expect(overPendingRes.errorCode).toBe('pending_drops_overflow');

    const bookInGear = createInitialSaveData();
    bookInGear.equippedGear.staff = makeItem('b1', 'book_flame_pillar', 'spell_book');
    expect(parseSaveData(JSON.stringify(bookInGear), catalog).ok).toBe(false);

    const bookInRelic = createInitialSaveData();
    bookInRelic.equippedRelics[0] = makeItem('b2', 'book_flame_pillar', 'spell_book');
    expect(parseSaveData(JSON.stringify(bookInRelic), catalog).ok).toBe(false);

    const wrongSlot = createInitialSaveData();
    wrongSlot.equippedGear.staff = makeItem('a1', 'mana_cloth_robe', 'equipment');
    expect(parseSaveData(JSON.stringify(wrongSlot), catalog).ok).toBe(false);
  });

  it('미해금 마법 장착, 용량 초과, 미허용 잔가지 키를 거부한다', () => {
    const catalog = makeCatalog();

    const locked = createInitialSaveData();
    locked.equippedSpellIds.push('ice_missile');
    expect(parseSaveData(JSON.stringify(locked), catalog).ok).toBe(false);

    const overCap = createInitialSaveData();
    overCap.unlockedSpellIds.push('heavy_spell', 'flame_pillar');
    overCap.equippedSpellIds = ['fire_bolt', 'heavy_spell', 'flame_pillar']; // 2+20+9=31 > 25
    expect(parseSaveData(JSON.stringify(overCap), catalog).ok).toBe(false);

    const badSub = createInitialSaveData();
    badSub.spellSubLevels = { fire_bolt: { range: 1 } };
    expect(parseSaveData(JSON.stringify(badSub), catalog).ok).toBe(false);

    const subOutOfRange = createInitialSaveData();
    subOutOfRange.spellSubLevels = { fire_bolt: { damage: 6 } };
    expect(parseSaveData(JSON.stringify(subOutOfRange), catalog).ok).toBe(false);

    const dupEquipped = createInitialSaveData();
    dupEquipped.equippedSpellIds = ['fire_bolt', 'fire_bolt'];
    const dupRes = parseSaveData(JSON.stringify(dupEquipped), catalog);
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) expect(dupRes.errorCode).toBe('invalid_spell_loadout');

    const slotOverflowCatalog = makeCatalog({
      spells: {
        fire_bolt: { memorizeCost: 1, allowedSubUpgrades: ['damage'] },
        s2: { memorizeCost: 1, allowedSubUpgrades: [] },
        s3: { memorizeCost: 1, allowedSubUpgrades: [] },
        s4: { memorizeCost: 1, allowedSubUpgrades: [] },
        s5: { memorizeCost: 1, allowedSubUpgrades: [] },
        s6: { memorizeCost: 1, allowedSubUpgrades: [] },
        s7: { memorizeCost: 1, allowedSubUpgrades: [] },
      },
    });
    const slotOverflow = createInitialSaveData();
    slotOverflow.unlockedSpellIds = ['fire_bolt', 's2', 's3', 's4', 's5', 's6', 's7'];
    slotOverflow.equippedSpellIds = ['fire_bolt', 's2', 's3', 's4', 's5', 's6', 's7'];
    const slotRes = parseSaveData(JSON.stringify(slotOverflow), slotOverflowCatalog);
    expect(slotRes.ok).toBe(false);
    if (!slotRes.ok) expect(slotRes.errorCode).toBe('invalid_spell_loadout');

    const unknownSubSpell = createInitialSaveData();
    unknownSubSpell.spellSubLevels = { unknown_spell: { damage: 1 } };
    const unknownSubRes = parseSaveData(JSON.stringify(unknownSubSpell), catalog);
    expect(unknownSubRes.ok).toBe(false);
    if (!unknownSubRes.ok) expect(unknownSubRes.errorCode).toBe('invalid_spell_loadout');
  });

  it('미격파 구역 압축 레벨만 0으로 강제 보정하고 경고를 남기며, 잘못된 체크포인트는 거부한다', () => {
    const catalog = makeCatalog();

    const unmet = createInitialSaveData();
    unmet.codex.zoneCompressionLevels['1'] = 2;
    const unmetRes = parseSaveData(JSON.stringify(unmet), catalog);
    expect(unmetRes.ok).toBe(true);
    if (unmetRes.ok) {
      expect(unmetRes.save.codex.zoneCompressionLevels['1']).toBe(0);
      expect(unmetRes.warnings).toEqual([{ code: 'unmet_boss_compression_reset', zoneId: '1' }]);
    }

    const met = createInitialSaveData();
    met.highestUnlockedTrackIndex = 10;
    met.highestUnlockedZone = 2;
    met.clearedBossIds = ['imugi'];
    met.codex.zoneCompressionLevels['1'] = 3;
    const metRes = parseSaveData(JSON.stringify(met), catalog);
    expect(metRes.ok).toBe(true);
    if (metRes.ok) expect(metRes.save.codex.zoneCompressionLevels['1']).toBe(3);

    const earlyCleared = createInitialSaveData();
    earlyCleared.clearedBossIds = ['imugi'];
    earlyCleared.codex.zoneCompressionLevels['1'] = 3;
    const earlyClearedRes = parseSaveData(JSON.stringify(earlyCleared), catalog);
    expect(earlyClearedRes.ok).toBe(false);
    if (!earlyClearedRes.ok) expect(earlyClearedRes.errorCode).toBe('invalid_schema');

    // 미확정 보스 보상 정합성: 정산 ID·격파 기록 부재, 풀 밖 아이템, 추첨 횟수 초과 거부 vs 일부 폐기 허용
    const orphanPending = createInitialSaveData();
    orphanPending.pendingBossDrops = [makeItem('op-1', 'yeouiju', 'relic')];
    const orphanRes = importSaveString(JSON.stringify(orphanPending), catalog);
    expect(orphanRes.ok).toBe(false);
    if (!orphanRes.ok) expect(orphanRes.errorCode).toBe('invalid_schema');

    const badPoolPending = createInitialSaveData();
    badPoolPending.highestUnlockedTrackIndex = 10;
    badPoolPending.highestUnlockedZone = 2;
    badPoolPending.clearedBossIds = ['imugi'];
    badPoolPending.lastCommittedRoundId = 'boss-bad-pool';
    badPoolPending.pendingBossDrops = [makeItem('bp-1', 'leather_helmet', 'equipment')];
    const badPoolRes = importSaveString(JSON.stringify(badPoolPending), catalog);
    expect(badPoolRes.ok).toBe(false);
    if (!badPoolRes.ok) expect(badPoolRes.errorCode).toBe('invalid_item');

    const overRollsPending = createInitialSaveData();
    overRollsPending.highestUnlockedTrackIndex = 10;
    overRollsPending.highestUnlockedZone = 2;
    overRollsPending.clearedBossIds = ['imugi'];
    overRollsPending.lastCommittedRoundId = 'boss-over-rolls';
    overRollsPending.pendingBossDrops = [
      makeItem('or-1', 'yeouiju', 'relic'),
      makeItem('or-2', 'gold_crown', 'relic'),
      makeItem('or-3', 'oak_staff', 'equipment'),
    ];
    const overRollsRes = importSaveString(JSON.stringify(overRollsPending), catalog);
    expect(overRollsRes.ok).toBe(false);
    if (!overRollsRes.ok) expect(overRollsRes.errorCode).toBe('invalid_item');

    const partialPending = createInitialSaveData();
    partialPending.highestUnlockedTrackIndex = 10;
    partialPending.highestUnlockedZone = 2;
    partialPending.clearedBossIds = ['imugi'];
    partialPending.lastCommittedRoundId = 'boss-partial';
    partialPending.pendingBossDrops = [makeItem('pp-1', 'yeouiju', 'relic')];
    expect(importSaveString(JSON.stringify(partialPending), catalog).ok).toBe(true);

    const lockedCp = createInitialSaveData();
    lockedCp.highestUnlockedTrackIndex = 4;
    lockedCp.codex.checkpointTrackIndex = 5;
    const lockedCpRes = parseSaveData(JSON.stringify(lockedCp), catalog);
    expect(lockedCpRes.ok).toBe(false);
    if (!lockedCpRes.ok) expect(lockedCpRes.errorCode).toBe('invalid_checkpoint');

    const nonExistentCp = createInitialSaveData();
    nonExistentCp.highestUnlockedTrackIndex = 10;
    nonExistentCp.highestUnlockedZone = 2;
    nonExistentCp.codex.checkpointTrackIndex = 10;
    const nonExistentCpRes = parseSaveData(JSON.stringify(nonExistentCp), catalog);
    expect(nonExistentCpRes.ok).toBe(false);
    if (!nonExistentCpRes.ok) expect(nonExistentCpRes.errorCode).toBe('invalid_checkpoint');
  });
});

describe('commitRound·canCommitRound·canStartNewRound', () => {
  it.each([
    'timer_expired',
    'player_death',
    'boss_timeout',
  ] as const)('비-승리 종료 경로(%s)에서도 SP와 2-1 해금을 기록하고 보스 드랍 입력은 무시한다', (endReason) => {
    const catalog = makeCatalog();
    const save = createInitialSaveData();
    const res = commitRound(
      save,
      makeRoundInput({
        roundId: `round-${endReason}`,
        endReason,
        earnedSp: 500,
        reachedTrackIndex: 10,
        reachedZone: 2,
        defeatedBossId: 'imugi',
        bossDrops: [makeItem('x1', 'yeouiju', 'relic'), makeItem('x2', 'oak_staff', 'equipment')],
      }),
      catalog,
    );

    expect(res.committed).toBe(true);
    expect(res.save.sp).toBe(500);
    expect(res.save.highestUnlockedTrackIndex).toBe(10);
    expect(res.save.highestUnlockedZone).toBe(2);
    expect(res.save.clearedBossIds).toEqual([]);
    expect(res.save.pendingBossDrops).toEqual([]);
    expect(res.save.lastCommittedRoundId).toBe(`round-${endReason}`);
  });

  it('boss_victory는 clearedBossIds 중복 방지 추가와 dropRolls 일치 드랍을 원자적으로 저장한다', () => {
    const catalog = makeCatalog();
    const save = createInitialSaveData();
    save.highestUnlockedTrackIndex = 10;
    save.highestUnlockedZone = 2;
    save.clearedBossIds = ['imugi'];
    const drops = [
      makeItem('d1', 'yeouiju', 'relic'),
      makeItem('d2', 'book_flame_pillar', 'spell_book'),
    ];

    const res = commitRound(
      save,
      makeRoundInput({
        roundId: 'boss-r1',
        endReason: 'boss_victory',
        earnedSp: 8000,
        reachedTrackIndex: 10,
        reachedZone: 2,
        defeatedBossId: 'imugi',
        bossDrops: drops,
      }),
      catalog,
    );

    expect(res.committed).toBe(true);
    expect(res.save.clearedBossIds).toEqual(['imugi']);
    expect(res.save.pendingBossDrops).toEqual(drops);
    expect(canStartNewRound(res.save)).toBe(false);
    expect(save.sp).toBe(0);
  });

  it('boss_victory에서 보스 ID 누락·드랍 개수 불일치·중복 uid는 원자적으로 거부한다', () => {
    const catalog = makeCatalog();
    const save = createInitialSaveData();
    save.itemInventory.push(makeItem('existing', 'oak_staff', 'equipment'));

    const missingBoss = commitRound(
      save,
      makeRoundInput({
        endReason: 'boss_victory',
        reachedTrackIndex: 10,
        reachedZone: 2,
        defeatedBossId: undefined,
        bossDrops: [makeItem('a', 'yeouiju', 'relic'), makeItem('b', 'gold_crown', 'relic')],
      }),
      catalog,
    );
    expect(missingBoss.committed).toBe(false);
    if (!missingBoss.committed) expect(missingBoss.reason).toBe('invalid_input');
    expect(missingBoss.save).toBe(save);

    const wrongCount = commitRound(
      save,
      makeRoundInput({
        endReason: 'boss_victory',
        reachedTrackIndex: 10,
        reachedZone: 2,
        defeatedBossId: 'imugi',
        bossDrops: [makeItem('a', 'yeouiju', 'relic')],
      }),
      catalog,
    );
    expect(wrongCount.committed).toBe(false);
    if (!wrongCount.committed) expect(wrongCount.reason).toBe('invalid_input');
    expect(wrongCount.save).toBe(save);

    const dupDrop = commitRound(
      save,
      makeRoundInput({
        endReason: 'boss_victory',
        reachedTrackIndex: 10,
        reachedZone: 2,
        defeatedBossId: 'imugi',
        bossDrops: [makeItem('existing', 'yeouiju', 'relic'), makeItem('b', 'gold_crown', 'relic')],
      }),
      catalog,
    );
    expect(dupDrop.committed).toBe(false);
    if (!dupDrop.committed) expect(dupDrop.reason).toBe('duplicate_uid');
    expect(dupDrop.save).toBe(save);

    const outOfPoolDrop = commitRound(
      save,
      makeRoundInput({
        endReason: 'boss_victory',
        reachedTrackIndex: 10,
        reachedZone: 2,
        defeatedBossId: 'imugi',
        bossDrops: [
          makeItem('pool-bad', 'leather_helmet', 'equipment'),
          makeItem('pool-ok', 'yeouiju', 'relic'),
        ],
      }),
      catalog,
    );
    expect(outOfPoolDrop.committed).toBe(false);
    if (!outOfPoolDrop.committed) expect(outOfPoolDrop.reason).toBe('invalid_input');

    const earlyVictory = commitRound(
      save,
      makeRoundInput({
        endReason: 'boss_victory',
        reachedTrackIndex: 3,
        reachedZone: 1,
        defeatedBossId: 'imugi',
        bossDrops: [makeItem('ev-1', 'yeouiju', 'relic'), makeItem('ev-2', 'gold_crown', 'relic')],
      }),
      catalog,
    );
    expect(earlyVictory.committed).toBe(false);
    if (!earlyVictory.committed) expect(earlyVictory.reason).toBe('invalid_input');
  });

  it('기존 세이브에 숨은 손상(중복 uid·스탯 초과·유물 4칸·음수 SP)이 있으면 commitRound가 거부한다', () => {
    const catalog = makeCatalog();

    const dupCurrent = createInitialSaveData();
    dupCurrent.equippedGear.staff = makeItem('dup-c', 'oak_staff', 'equipment');
    dupCurrent.itemInventory.push(makeItem('dup-c', 'yeouiju', 'relic'));
    const dupRes = commitRound(dupCurrent, makeRoundInput({ roundId: 'r-dup-cur' }), catalog);
    expect(dupRes.committed).toBe(false);
    if (!dupRes.committed) expect(dupRes.reason).toBe('duplicate_uid');

    const badStat = createInitialSaveData();
    badStat.bodyUpgrades.attackLv = 21;
    const statRes = commitRound(badStat, makeRoundInput({ roundId: 'r-bad-stat' }), catalog);
    expect(statRes.committed).toBe(false);
    if (!statRes.committed) expect(statRes.reason).toBe('invalid_input');

    const extraRelic = createInitialSaveData();
    (extraRelic.equippedRelics as unknown as ItemInstance[]).push(
      makeItem('rel-4', 'yeouiju', 'relic'),
    );
    const relicRes = commitRound(extraRelic, makeRoundInput({ roundId: 'r-extra-relic' }), catalog);
    expect(relicRes.committed).toBe(false);
    if (!relicRes.committed) expect(relicRes.reason).toBe('invalid_input');
    expect(relicRes.save).toBe(extraRelic);

    const negSp = createInitialSaveData();
    negSp.sp = -10;
    const negSpRes = commitRound(negSp, makeRoundInput({ roundId: 'r-neg-sp' }), catalog);
    expect(negSpRes.committed).toBe(false);
    if (!negSpRes.committed) expect(negSpRes.reason).toBe('invalid_input');
    expect(negSpRes.save).toBe(negSp);

    const extraGear = createInitialSaveData();
    (extraGear.equippedGear as unknown as Record<string, ItemInstance | null>).ring = makeItem(
      'ring-1',
      'oak_staff',
      'equipment',
    );
    extraGear.itemInventory.push(makeItem('ring-1', 'oak_staff', 'equipment'));
    const extraGearParse = importSaveString(JSON.stringify(extraGear), catalog);
    expect(extraGearParse.ok).toBe(false);
    if (!extraGearParse.ok) expect(extraGearParse.errorCode).toBe('invalid_schema');

    const extraGearCommit = commitRound(
      extraGear,
      makeRoundInput({ roundId: 'r-extra-gear' }),
      catalog,
    );
    expect(extraGearCommit.committed).toBe(false);
    if (!extraGearCommit.committed) expect(extraGearCommit.reason).toBe('invalid_input');
    expect(extraGearCommit.save).toBe(extraGear);
  });

  it('동일 roundId 재호출은 수령 전·후 및 재파싱 후에도 중복 정산 없이 거부한다', () => {
    const catalog = makeCatalog();
    const initial = createInitialSaveData();
    const input = makeRoundInput({
      roundId: 'idem-1',
      endReason: 'boss_victory',
      earnedSp: 300,
      reachedTrackIndex: 10,
      reachedZone: 2,
      defeatedBossId: 'imugi',
      bossDrops: [makeItem('d1', 'yeouiju', 'relic'), makeItem('d2', 'gold_crown', 'relic')],
    });

    expect(canCommitRound(initial, 'idem-1')).toBe(true);
    const first = commitRound(initial, input, catalog);
    expect(first.committed).toBe(true);
    expect(first.save.clearedBossIds).toEqual(['imugi']);

    // 수령 전 재호출
    expect(canCommitRound(first.save, 'idem-1')).toBe(false);
    const retryBefore = commitRound(first.save, input, catalog);
    expect(retryBefore.committed).toBe(false);
    if (!retryBefore.committed) expect(retryBefore.reason).toBe('already_committed');

    // 수령 완료 + 재파싱 후 재호출
    const claimed = cloneSaveData(first.save);
    claimed.itemInventory.push(...claimed.pendingBossDrops);
    claimed.pendingBossDrops = [];
    const reloaded = parseSaveData(JSON.stringify(claimed), catalog);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    const retryAfter = commitRound(reloaded.save, input, catalog);
    expect(retryAfter.committed).toBe(false);
    if (!retryAfter.committed) expect(retryAfter.reason).toBe('already_committed');
    expect(retryAfter.save.sp).toBe(300);
  });

  it('pendingBossDrops가 남아 있으면 새 라운드 커밋을 거부하고 SP는 MAX_SAFE_INTEGER로 상한 제한한다', () => {
    const catalog = makeCatalog();
    const withPending = createInitialSaveData();
    withPending.highestUnlockedTrackIndex = 10;
    withPending.highestUnlockedZone = 2;
    withPending.clearedBossIds = ['imugi'];
    withPending.lastCommittedRoundId = 'boss-pending-1';
    withPending.pendingBossDrops = [makeItem('p1', 'yeouiju', 'relic')];
    const blocked = commitRound(withPending, makeRoundInput({ roundId: 'r-next' }), catalog);
    expect(blocked.committed).toBe(false);
    if (!blocked.committed) expect(blocked.reason).toBe('pending_drops_unresolved');

    const rich = createInitialSaveData();
    rich.sp = Number.MAX_SAFE_INTEGER - 5;
    const capped = commitRound(rich, makeRoundInput({ roundId: 'r-cap', earnedSp: 100 }), catalog);
    expect(capped.committed).toBe(true);
    expect(capped.save.sp).toBe(Number.MAX_SAFE_INTEGER);
    expect(Number.isSafeInteger(capped.save.sp)).toBe(true);
  });

  it('해금 쌍 모순과 커밋 결과 64KiB 초과는 원자적으로 거부한다', () => {
    const catalog = makeCatalog();
    const badPair = commitRound(
      createInitialSaveData(),
      makeRoundInput({ reachedTrackIndex: 10, reachedZone: 1 }),
      catalog,
    );
    expect(badPair.committed).toBe(false);
    if (!badPair.committed) expect(badPair.reason).toBe('invalid_input');

    // 유효한 60자 이내 적 ID와 enemyWeightLv(값 1)로 64KiB 직전(<= 65536B)까지 채운 뒤 긴 roundId 커밋으로 초과를 유발한다.
    const nearLimit = createInitialSaveData();
    nearLimit.lastCommittedRoundId = 'a';
    const enemyIds: string[] = ['dalgyal', 'dueokshini', 'imugi'];
    let idx = 0;
    while (getUtf8ByteLength(JSON.stringify(nearLimit)) < MAX_IMPORT_BYTES - 90) {
      const id = `e${String(idx).padStart(4, '0')}_${'x'.repeat(54)}`;
      enemyIds.push(id);
      nearLimit.codex.enemyWeightLv[id] = 1;
      idx += 1;
    }
    const remaining = MAX_IMPORT_BYTES - 20 - getUtf8ByteLength(JSON.stringify(nearLimit));
    if (remaining > 12) {
      const padId = `ep_${'z'.repeat(Math.min(55, remaining - 9))}`;
      enemyIds.push(padId);
      nearLimit.codex.enemyWeightLv[padId] = 1;
    }
    expect(getUtf8ByteLength(JSON.stringify(nearLimit))).toBeLessThanOrEqual(MAX_IMPORT_BYTES);
    const over = commitRound(
      nearLimit,
      makeRoundInput({ roundId: 'round-overflow-trigger-very-long-id-to-cross-64kib-boundary' }),
      makeCatalog({ enemyIds }),
    );
    expect(over.committed).toBe(false);
    if (!over.committed) expect(over.reason).toBe('size_limit_exceeded');
  });
});

describe('exportSaveString·importSaveString', () => {
  it('정상 내보내기 후 가져오기 왕복이 일치하고 카탈로그 미준비 시 거부한다', () => {
    const catalog = makeCatalog();
    const save = createInitialSaveData();
    save.sp = 777;
    save.unlockedSpellIds.push('ice_missile');
    save.equippedSpellIds.push('ice_missile');

    const exported = exportSaveString(save, catalog);
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const imported = importSaveString(exported.raw, catalog);
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.save).toEqual(save);

    const unreadyExport = exportSaveString(save, makeCatalog({ spells: {} }));
    expect(unreadyExport.ok).toBe(false);
    if (!unreadyExport.ok) expect(unreadyExport.errorCode).toBe('catalog_not_ready');
  });
});
