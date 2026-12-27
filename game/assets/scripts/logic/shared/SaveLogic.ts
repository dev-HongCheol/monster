// 정식 세이브(SaveDataV1)의 초기화·안전 파싱·불변식 검증·멱등 라운드 정산·안전 직렬화 순수 모듈.
// cc 의존 없이 동작하며, 흐름은 다음 네 단계로 이어진다.
// 1) safeParseJsonWithoutPollution: UTF-8 64KiB 상한, 명시적 스택 깊이(32) 상한, 금지 키 검사
// 2) parseSaveData / importSaveString: 카탈로그 준비 확인(미준비 시 catalog_not_ready) → 불변식 검증
// 3) commitRound: 재진입·대기열 가드 → 4종 경로/보스 드랍 반영 → 전체 재검증 → 직렬화 검증
// 4) serializeSaveData / exportSaveString: 직렬화 크기·금지 키·깊이 검사로 재파싱 가능성 보장

import type {
  CompressionLevel,
  GearSlot,
  IBodyUpgrades,
  ICodexSaveState,
  ItemInstance,
  ItemKind,
  RoundEndReason,
  SaveDataV1,
} from '../../data/GameTypes';

/** 정식 세이브 스키마 버전 */
export const SAVE_VERSION = 1;
/** 기본 해금·장착 시작 마법 ID */
export const DEFAULT_STARTING_SPELL_ID = 'fire_bolt';
/** 기본 메모라이즈 슬롯 수 */
export const BASE_MEMORIZE_SLOTS = 6;
/** 기본 메모라이즈 용량 */
export const BASE_MEMORIZE_CAPACITY = 25;
/** 용량 한계 돌파 레벨당 증가 용량 */
export const CAPACITY_PER_BREAK_LV = 5;
/** 본체 5종 스탯 레벨 상한 */
export const MAX_BODY_STAT_LV = 20;
/** 용량 한계 돌파 스키마 영구 상한 */
export const MAX_CAPACITY_BREAK_LV = 20;
/** MVP 1~4서클 용량 한계 돌파 구매 상한 */
export const MVP_MAX_CAPACITY_BREAK_LV = 7;
/** 슬롯 한계 돌파 상한 */
export const MAX_SLOT_BREAK_LV = 2;
/** 마법 잔가지 강화 레벨 상한 */
export const MAX_SPELL_SUB_LV = 5;
/** 적 도감 강화 레벨 상한 */
export const MAX_ENEMY_CODEX_LV = 10;
/** 통합 인벤토리 보관 상한 (장비·유물·마법책 1개/1권당 1칸) */
export const MAX_ITEM_INVENTORY = 20;
/** 보스 미확정 드랍 대기열 상한 */
export const MAX_PENDING_BOSS_DROPS = 10;
/** 모든 식별자 문자열 최대 길이 */
export const MAX_ID_LENGTH = 64;
/** 세이브 직렬화 및 Import UTF-8 최대 바이트 (64 KiB) */
export const MAX_IMPORT_BYTES = 65536;
/** 악성 중첩 JSON 스택 오버플로 차단 깊이 상한 */
export const MAX_JSON_DEPTH = 32;

/** 전체 장비 슬롯 목록 (스키마 7부위) */
export const ALL_GEAR_SLOTS: readonly GearSlot[] = [
  'staff',
  'shield',
  'helmet',
  'armor',
  'pants',
  'boots',
  'gloves',
];

/** MVP 활성 장비 슬롯 화이트리스트 */
export const ACTIVE_GEAR_SLOTS: readonly GearSlot[] = ['staff', 'armor'];
/** MVP 활성 유물 슬롯 인덱스 화이트리스트 */
export const ACTIVE_RELIC_SLOTS: readonly number[] = [0];

const BODY_UPGRADE_KEYS: readonly (keyof IBodyUpgrades)[] = [
  'maxHpLv',
  'defenseLv',
  'spGainLv',
  'attackLv',
  'castSpeedLv',
  'capacityBreakLv',
  'slotBreakLv',
];

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_ITEM_KINDS: ReadonlySet<string> = new Set(['equipment', 'relic', 'spell_book']);
const VALID_ROUND_END_REASONS: ReadonlySet<string> = new Set([
  'boss_victory',
  'timer_expired',
  'player_death',
  'boss_timeout',
]);

/** 세이브 검증용 마법 카탈로그 항목 (F186b 제공) */
export interface ISaveValidationSpellInfo {
  memorizeCost: number;
  allowedSubUpgrades: readonly string[];
}

/** 세이브 검증용 아이템 카탈로그 항목 (F186d 제공) */
export interface ISaveValidationItemInfo {
  itemKind: ItemKind;
  gearSlot?: GearSlot;
}

/** 세이브 검증용 보스 카탈로그 항목 (F186c 제공) */
export interface ISaveValidationBossInfo {
  zoneId: number;
  /** 해당 보스에 도달·격파할 수 있는 최소 트랙 인덱스 (예: 1구역 이무기는 10) */
  minTrackIndex: number;
  /** 보스 격파 시 필수 드랍 개수 (지정 시 1..MAX_PENDING_BOSS_DROPS 정수, 미지정 시 1개 이상) */
  dropRolls?: number;
  /** 해당 보스가 지급할 수 있는 허용 아이템 ID 목록 (비어 있지 않아야 하며 items에 등록) */
  dropPoolItemIds: readonly string[];
}

/**
 * 세이브 파싱·커밋·내보내기가 필수로 요구하는 검증 카탈로그 인터페이스.
 * F186b~d 실 데이터 준비 전에는 호출부/테스트가 준비된 대역을 주입한다.
 */
export interface ISaveValidationCatalog {
  spells: Readonly<Record<string, ISaveValidationSpellInfo>>;
  items: Readonly<Record<string, ISaveValidationItemInfo>>;
  enemyIds: readonly string[];
  bosses: Readonly<Record<string, ISaveValidationBossInfo>>;
  zoneBossIds: Readonly<Record<string, string>>;
  checkpointTrackIndices: readonly number[];
  isUnlockPairValid: (trackIndex: number, zone: number) => boolean;
}

/** 세이브 검증·직렬화 오류 코드 */
export type SaveErrorCode =
  | 'catalog_not_ready'
  | 'size_limit_exceeded'
  | 'invalid_json'
  | 'json_depth_exceeded'
  | 'prototype_pollution'
  | 'serialization_error'
  | 'invalid_schema'
  | 'duplicate_uid'
  | 'invalid_item'
  | 'inventory_overflow'
  | 'pending_drops_overflow'
  | 'invalid_spell_loadout'
  | 'invalid_checkpoint'
  | 'invalid_unlock_pair';

/** 세이브 파싱 시 비치명 보정 경고 코드 */
export type SaveWarningCode = 'unmet_boss_compression_reset';

/** 세이브 파싱 경고 항목 */
export interface ISaveWarning {
  code: SaveWarningCode;
  zoneId: string;
}

/** 비오염·크기·깊이 검증 JSON 파싱 결과 */
export type SafeJsonParseResult =
  | { ok: true; value: unknown }
  | {
      ok: false;
      errorCode:
        | 'size_limit_exceeded'
        | 'invalid_json'
        | 'json_depth_exceeded'
        | 'prototype_pollution';
      message: string;
    };

/** 세이브 안전 직렬화 결과 */
export type SerializeSaveResult =
  | { ok: true; raw: string; byteLength: number }
  | {
      ok: false;
      errorCode:
        | 'size_limit_exceeded'
        | 'serialization_error'
        | 'json_depth_exceeded'
        | 'prototype_pollution';
      message: string;
      byteLength?: number;
    };

/** 세이브 파싱 및 불변식 검증 결과 */
export type ParseSaveResult =
  | { ok: true; save: SaveDataV1; warnings: ISaveWarning[] }
  | { ok: false; errorCode: SaveErrorCode; message: string };

/** 세이브 내보내기 결과 */
export type ExportSaveResult =
  | { ok: true; raw: string; byteLength: number }
  | { ok: false; errorCode: SaveErrorCode; message: string; byteLength?: number };

/** 라운드 종료 정산 입력 계약 */
export interface ICommitRoundInput {
  roundId: string;
  endReason: RoundEndReason;
  earnedSp: number;
  reachedTrackIndex: number;
  reachedZone: number;
  defeatedBossId?: string | null;
  bossDrops?: readonly ItemInstance[];
}

/** 라운드 커밋 거부 사유 */
export type CommitRoundRejectReason =
  | 'catalog_not_ready'
  | 'already_committed'
  | 'pending_drops_unresolved'
  | 'invalid_input'
  | 'duplicate_uid'
  | 'size_limit_exceeded'
  | 'serialization_error'
  | 'json_depth_exceeded'
  | 'prototype_pollution';

/** 라운드 정산 커밋 결과 */
export type CommitRoundResult =
  | { committed: true; save: SaveDataV1 }
  | { committed: false; reason: CommitRoundRejectReason; save: SaveDataV1; message: string };

const objectHasOwnProperty = Object.prototype.hasOwnProperty;

function hasOwn(obj: object, key: string): boolean {
  // ES2017·ES2020 lib 호환 — Biome가 직접 호출 형태를 Object.hasOwn(ES2022)으로 바꾸지 않게 분리한다.
  return objectHasOwnProperty.call(obj, key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSafeNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isSafeIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isValidId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ID_LENGTH &&
    value.trim().length > 0 &&
    !FORBIDDEN_KEYS.has(value)
  );
}

function failParse(errorCode: SaveErrorCode, message: string): ParseSaveResult {
  return { ok: false, errorCode, message };
}

function failCommit(
  reason: CommitRoundRejectReason,
  save: SaveDataV1,
  message: string,
): CommitRoundResult {
  return { committed: false, reason, save, message };
}

function cloneNumberRecord<T extends number>(src: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const key of Object.keys(src)) out[key] = src[key];
  return out;
}

function createEmptyGear(): Record<GearSlot, ItemInstance | null> {
  return {
    staff: null,
    shield: null,
    helmet: null,
    armor: null,
    pants: null,
    boots: null,
    gloves: null,
  };
}

function cloneItem(item: ItemInstance): ItemInstance {
  return { uid: item.uid, itemId: item.itemId, itemKind: item.itemKind };
}

function checkUnlockPair(
  catalog: ISaveValidationCatalog,
  trackIndex: number,
  zone: number,
): 'valid' | 'invalid' | 'error' {
  try {
    const result = catalog.isUnlockPairValid(trackIndex, zone);
    if (typeof result !== 'boolean') return 'error';
    return result ? 'valid' : 'invalid';
  } catch {
    return 'error';
  }
}

function isCatalogReady(catalog: ISaveValidationCatalog | null | undefined): boolean {
  if (!isPlainObject(catalog)) return false;
  if (
    !isPlainObject(catalog.spells) ||
    !isPlainObject(catalog.items) ||
    !isPlainObject(catalog.bosses) ||
    !isPlainObject(catalog.zoneBossIds) ||
    !Array.isArray(catalog.enemyIds) ||
    !Array.isArray(catalog.checkpointTrackIndices) ||
    typeof catalog.isUnlockPairValid !== 'function'
  ) {
    return false;
  }

  // 마법 카탈로그: 시작 마법 필수 + 모든 키·허용 잔가지 키·비용 구조 검증
  const spellKeys = Object.keys(catalog.spells);
  if (spellKeys.length === 0 || !hasOwn(catalog.spells, DEFAULT_STARTING_SPELL_ID)) return false;
  for (let i = 0; i < spellKeys.length; i++) {
    const spellId = spellKeys[i];
    if (!isValidId(spellId)) return false;
    const info = catalog.spells[spellId];
    if (!isPlainObject(info) || !isSafeNonNegInt(info.memorizeCost)) return false;
    if (!Array.isArray(info.allowedSubUpgrades)) return false;
    for (let j = 0; j < info.allowedSubUpgrades.length; j++) {
      if (!isValidId(info.allowedSubUpgrades[j])) return false;
    }
  }
  if (catalog.spells[DEFAULT_STARTING_SPELL_ID].memorizeCost > BASE_MEMORIZE_CAPACITY) {
    return false;
  }

  // 아이템 카탈로그: 빈 카탈로그·깨진 항목으로 정상 세이브가 손상 오인되지 않게 검증
  const itemKeys = Object.keys(catalog.items);
  if (itemKeys.length === 0) return false;
  for (let i = 0; i < itemKeys.length; i++) {
    const itemId = itemKeys[i];
    if (!isValidId(itemId)) return false;
    const info = catalog.items[itemId];
    if (!isPlainObject(info)) return false;
    if (typeof info.itemKind !== 'string' || !VALID_ITEM_KINDS.has(info.itemKind)) return false;
    if (
      info.itemKind === 'equipment' &&
      (typeof info.gearSlot !== 'string' ||
        ALL_GEAR_SLOTS.indexOf(info.gearSlot as GearSlot) === -1)
    ) {
      return false;
    }
  }

  // 적 ID 목록: 빈 목록·잘못된 식별자 차단
  if (catalog.enemyIds.length === 0) return false;
  for (let i = 0; i < catalog.enemyIds.length; i++) {
    if (!isValidId(catalog.enemyIds[i])) return false;
  }

  // 보스 카탈로그: 구역 번호, 최소 도달 트랙, 드랍 횟수(1..10), 허용 드랍 풀 항목 존재 여부 검증
  const bossKeys = Object.keys(catalog.bosses);
  if (bossKeys.length === 0) return false;
  for (let i = 0; i < bossKeys.length; i++) {
    const bossId = bossKeys[i];
    if (!isValidId(bossId)) return false;
    const boss = catalog.bosses[bossId];
    if (!isPlainObject(boss)) return false;
    if (!isSafeIntInRange(boss.zoneId, 1, Number.MAX_SAFE_INTEGER)) return false;
    if (!isSafeNonNegInt(boss.minTrackIndex)) return false;
    if (
      boss.dropRolls !== undefined &&
      !isSafeIntInRange(boss.dropRolls, 1, MAX_PENDING_BOSS_DROPS)
    ) {
      return false;
    }
    if (!Array.isArray(boss.dropPoolItemIds) || boss.dropPoolItemIds.length === 0) return false;
    for (let j = 0; j < boss.dropPoolItemIds.length; j++) {
      const poolItemId = boss.dropPoolItemIds[j];
      if (!isValidId(poolItemId) || !hasOwn(catalog.items, poolItemId)) return false;
    }
    const zoneKey = String(boss.zoneId);
    if (!hasOwn(catalog.zoneBossIds, zoneKey) || catalog.zoneBossIds[zoneKey] !== bossId) {
      return false;
    }
  }

  // 구역별 보스 매핑(초기 구역 '1' 포함 및 보스 zoneId 역일치) 검증
  const zoneKeys = Object.keys(catalog.zoneBossIds);
  if (zoneKeys.length === 0 || !hasOwn(catalog.zoneBossIds, '1')) return false;
  for (let i = 0; i < zoneKeys.length; i++) {
    const zoneKey = zoneKeys[i];
    if (!isValidId(zoneKey)) return false;
    const bossId = catalog.zoneBossIds[zoneKey];
    if (!isValidId(bossId) || !hasOwn(catalog.bosses, bossId)) return false;
    if (String(catalog.bosses[bossId].zoneId) !== zoneKey) return false;
  }

  for (let i = 0; i < catalog.checkpointTrackIndices.length; i++) {
    if (!isSafeNonNegInt(catalog.checkpointTrackIndices[i])) return false;
  }
  if (catalog.checkpointTrackIndices.indexOf(0) === -1) return false;

  return checkUnlockPair(catalog, 0, 1) === 'valid';
}

/**
 * 장비 슬롯이 MVP 활성 화이트리스트(`staff`, `armor`)에 속하는지 판별한다.
 */
export function isActiveGearSlot(slot: GearSlot): boolean {
  return ACTIVE_GEAR_SLOTS.indexOf(slot) !== -1;
}

/**
 * 유물 슬롯 인덱스가 MVP 활성 화이트리스트(`[0]`)에 속하는지 판별한다.
 */
export function isActiveRelicSlot(slotIndex: number): boolean {
  return ACTIVE_RELIC_SLOTS.indexOf(slotIndex) !== -1;
}

/**
 * 미확정 보스 보상 대기열이 비어 있어 새 라운드를 시작할 수 있는지 반환한다.
 */
export function canStartNewRound(save: SaveDataV1): boolean {
  return save.pendingBossDrops.length === 0;
}

/**
 * 주어진 `roundId`가 아직 커밋되지 않았고 미확정 보상 대기열이 비어 있는지 사전 확인한다.
 * 후속 `SaveManager`는 이 가드를 통과한 뒤에만 보스 드랍 추첨을 호출해 재추첨을 차단한다.
 */
export function canCommitRound(save: SaveDataV1, roundId: string): boolean {
  if (!isValidId(roundId)) return false;
  if (save.lastCommittedRoundId === roundId) return false;
  if (save.pendingBossDrops.length > 0) return false;
  return true;
}

/**
 * 공유 참조가 없는 초기 `SaveDataV1` 객체를 생성한다.
 */
export function createInitialSaveData(): SaveDataV1 {
  return {
    version: SAVE_VERSION,
    sp: 0,
    highestUnlockedZone: 1,
    highestUnlockedTrackIndex: 0,
    clearedBossIds: [],
    unlockedSpellIds: [DEFAULT_STARTING_SPELL_ID],
    spellSubLevels: {},
    equippedSpellIds: [DEFAULT_STARTING_SPELL_ID],
    bodyUpgrades: {
      maxHpLv: 0,
      defenseLv: 0,
      spGainLv: 0,
      attackLv: 0,
      castSpeedLv: 0,
      capacityBreakLv: 0,
      slotBreakLv: 0,
    },
    equippedGear: createEmptyGear(),
    equippedRelics: [null, null, null],
    itemInventory: [],
    pendingBossDrops: [],
    codex: {
      checkpointTrackIndex: 0,
      zoneCompressionLevels: {},
      enemyWeightLv: {},
      enemySpDropLv: {},
    },
    lastCommittedRoundId: null,
  };
}

/**
 * `SaveDataV1`의 모든 중첩 배열·객체·아이템 개체를 독립 복사본으로 복제한다.
 */
export function cloneSaveData(save: SaveDataV1): SaveDataV1 {
  const spellSubLevels: Record<string, Record<string, number>> = {};
  for (const spellId of Object.keys(save.spellSubLevels)) {
    spellSubLevels[spellId] = cloneNumberRecord(save.spellSubLevels[spellId]);
  }

  const equippedGear = createEmptyGear();
  for (const slot of ALL_GEAR_SLOTS) {
    const item = save.equippedGear[slot];
    equippedGear[slot] = item ? cloneItem(item) : null;
  }

  const equippedRelics: [ItemInstance | null, ItemInstance | null, ItemInstance | null] = [
    save.equippedRelics[0] ? cloneItem(save.equippedRelics[0]) : null,
    save.equippedRelics[1] ? cloneItem(save.equippedRelics[1]) : null,
    save.equippedRelics[2] ? cloneItem(save.equippedRelics[2]) : null,
  ];

  const zoneCompressionLevels = cloneNumberRecord<CompressionLevel>(
    save.codex.zoneCompressionLevels,
  );
  const enemyWeightLv = cloneNumberRecord(save.codex.enemyWeightLv);
  const enemySpDropLv = cloneNumberRecord(save.codex.enemySpDropLv);

  return {
    version: save.version,
    sp: save.sp,
    highestUnlockedZone: save.highestUnlockedZone,
    highestUnlockedTrackIndex: save.highestUnlockedTrackIndex,
    clearedBossIds: save.clearedBossIds.slice(),
    unlockedSpellIds: save.unlockedSpellIds.slice(),
    spellSubLevels,
    equippedSpellIds: save.equippedSpellIds.slice(),
    bodyUpgrades: {
      maxHpLv: save.bodyUpgrades.maxHpLv,
      defenseLv: save.bodyUpgrades.defenseLv,
      spGainLv: save.bodyUpgrades.spGainLv,
      attackLv: save.bodyUpgrades.attackLv,
      castSpeedLv: save.bodyUpgrades.castSpeedLv,
      capacityBreakLv: save.bodyUpgrades.capacityBreakLv,
      slotBreakLv: save.bodyUpgrades.slotBreakLv,
    },
    equippedGear,
    equippedRelics,
    itemInventory: save.itemInventory.map(cloneItem),
    pendingBossDrops: save.pendingBossDrops.map(cloneItem),
    codex: {
      checkpointTrackIndex: save.codex.checkpointTrackIndex,
      zoneCompressionLevels,
      enemyWeightLv,
      enemySpDropLv,
    },
    lastCommittedRoundId: save.lastCommittedRoundId,
  };
}

/**
 * ES2017·Node·브라우저 공용 UTF-8 바이트 길이를 계산한다.
 * 멀티바이트 한글과 서로게이트 페어(4바이트 문자)를 정확히 반영한다.
 */
export function getUtf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

function validateJsonTreeSafety(
  root: unknown,
):
  | { ok: true }
  | { ok: false; errorCode: 'json_depth_exceeded' | 'prototype_pollution'; message: string } {
  // 64KiB 중첩 배열/객체로 인한 콜 스택 오버플로를 막기 위해 명시적 스택 반복문으로 순회한다.
  const stack: Array<{ node: unknown; depth: number }> = [{ node: root, depth: 0 }];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    const { node, depth } = current;
    if (typeof node !== 'object' || node === null) continue;

    if (depth > MAX_JSON_DEPTH) {
      return {
        ok: false,
        errorCode: 'json_depth_exceeded',
        message: `JSON 중첩 깊이가 상한(${MAX_JSON_DEPTH})을 초과했다.`,
      };
    }

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const child = node[i];
        if (typeof child === 'object' && child !== null) {
          stack.push({ node: child, depth: depth + 1 });
        }
      }
      continue;
    }

    const propNames = Object.getOwnPropertyNames(node);
    const record = node as Record<string, unknown>;
    for (let i = 0; i < propNames.length; i++) {
      const key = propNames[i];
      if (FORBIDDEN_KEYS.has(key)) {
        return {
          ok: false,
          errorCode: 'prototype_pollution',
          message: `허용되지 않는 키(${key})가 포함되어 있다.`,
        };
      }
      const child = record[key];
      if (typeof child === 'object' && child !== null) {
        stack.push({ node: child, depth: depth + 1 });
      }
    }
  }
  return { ok: true };
}

/**
 * UTF-8 크기 상한, 비재귀 중첩 깊이 상한(`MAX_JSON_DEPTH`), 프로토타입 오염 키를 검사해 JSON을 파싱한다.
 */
export function safeParseJsonWithoutPollution(
  raw: string,
  maxBytes: number = MAX_IMPORT_BYTES,
): SafeJsonParseResult {
  if (typeof raw !== 'string') {
    return { ok: false, errorCode: 'invalid_json', message: 'JSON 입력은 문자열이어야 한다.' };
  }
  if (getUtf8ByteLength(raw) > maxBytes) {
    return {
      ok: false,
      errorCode: 'size_limit_exceeded',
      message: `JSON 크기가 상한(${maxBytes}B)을 초과했다.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, errorCode: 'invalid_json', message: 'JSON 구문이 올바르지 않다.' };
  }

  const safety = validateJsonTreeSafety(parsed);
  if (!safety.ok) return safety;
  return { ok: true, value: parsed };
}

/**
 * `SaveDataV1`을 안전하게 JSON 직렬화하고 UTF-8 바이트 상한과 오염 키·깊이 안전성을 함께 검증한다.
 * 직렬화 성공 결과가 다음 로드에서 파싱 거부되는 자가 손상을 막는다.
 */
export function serializeSaveData(
  save: SaveDataV1,
  maxBytes: number = MAX_IMPORT_BYTES,
): SerializeSaveResult {
  let raw: unknown;
  try {
    raw = JSON.stringify(save);
  } catch {
    return {
      ok: false,
      errorCode: 'serialization_error',
      message: '세이브 직렬화에 실패했다.',
    };
  }
  if (typeof raw !== 'string') {
    return {
      ok: false,
      errorCode: 'serialization_error',
      message: '세이브 직렬화 결과가 문자열이 아니다.',
    };
  }

  const byteLength = getUtf8ByteLength(raw);
  if (byteLength > maxBytes) {
    return {
      ok: false,
      errorCode: 'size_limit_exceeded',
      message: `세이브 크기가 상한(${maxBytes}B)을 초과했다.`,
      byteLength,
    };
  }

  let reparsed: unknown;
  try {
    reparsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      errorCode: 'serialization_error',
      message: '직렬화 결과 재파싱에 실패했다.',
    };
  }
  const safety = validateJsonTreeSafety(reparsed);
  if (!safety.ok) return safety;

  return { ok: true, raw, byteLength };
}

function validateItemInstance(
  value: unknown,
  catalog: ISaveValidationCatalog,
  expectedKind?: ItemKind,
  expectedGearSlot?: GearSlot,
): { ok: true; item: ItemInstance } | { ok: false; message: string } {
  if (!isPlainObject(value)) {
    return { ok: false, message: '아이템 인스턴스가 객체가 아니다.' };
  }
  const { uid, itemId, itemKind } = value;
  if (!isValidId(uid) || !isValidId(itemId)) {
    return { ok: false, message: '아이템 uid 또는 itemId가 유효하지 않다.' };
  }
  if (typeof itemKind !== 'string' || !VALID_ITEM_KINDS.has(itemKind)) {
    return { ok: false, message: '아이템 itemKind가 허용된 문자열 분류가 아니다.' };
  }
  if (expectedKind && itemKind !== expectedKind) {
    return {
      ok: false,
      message: `슬롯 itemKind 불일치(기대: ${expectedKind}, 실제: ${itemKind})`,
    };
  }
  if (!hasOwn(catalog.items, itemId)) {
    return { ok: false, message: `카탈로그에 없는 itemId: ${itemId}` };
  }
  const info = catalog.items[itemId];
  if (info.itemKind !== itemKind) {
    return { ok: false, message: `카탈로그 itemKind 불일치: ${itemId}` };
  }
  if (expectedGearSlot && info.gearSlot !== expectedGearSlot) {
    return {
      ok: false,
      message: `장비 슬롯 불일치(${itemId}: 기대 ${expectedGearSlot})`,
    };
  }
  return {
    ok: true,
    item: { uid, itemId, itemKind: itemKind as ItemKind },
  };
}

function validateUniqueStringList(
  value: unknown,
  allowEmpty: boolean,
): { ok: true; list: string[] } | { ok: false } {
  if (!Array.isArray(value)) return { ok: false };
  if (!allowEmpty && value.length === 0) return { ok: false };
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const entry = value[i];
    if (!isValidId(entry) || seen.has(entry)) return { ok: false };
    seen.add(entry);
    out.push(entry);
  }
  return { ok: true, list: out };
}

function validateBodyUpgrades(
  raw: unknown,
): { ok: true; value: IBodyUpgrades } | { ok: false; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, message: 'bodyUpgrades가 객체가 아니다.' };
  }
  for (let i = 0; i < BODY_UPGRADE_KEYS.length; i++) {
    if (!hasOwn(raw, BODY_UPGRADE_KEYS[i])) {
      return { ok: false, message: `bodyUpgrades 필수 키 누락: ${BODY_UPGRADE_KEYS[i]}` };
    }
  }
  const { maxHpLv, defenseLv, spGainLv, attackLv, castSpeedLv, capacityBreakLv, slotBreakLv } = raw;
  if (
    !isSafeIntInRange(maxHpLv, 0, MAX_BODY_STAT_LV) ||
    !isSafeIntInRange(defenseLv, 0, MAX_BODY_STAT_LV) ||
    !isSafeIntInRange(spGainLv, 0, MAX_BODY_STAT_LV) ||
    !isSafeIntInRange(attackLv, 0, MAX_BODY_STAT_LV) ||
    !isSafeIntInRange(castSpeedLv, 0, MAX_BODY_STAT_LV) ||
    !isSafeIntInRange(capacityBreakLv, 0, MAX_CAPACITY_BREAK_LV) ||
    !isSafeIntInRange(slotBreakLv, 0, MAX_SLOT_BREAK_LV)
  ) {
    return { ok: false, message: 'bodyUpgrades 레벨 범위가 유효하지 않다.' };
  }
  return {
    ok: true,
    value: {
      maxHpLv,
      defenseLv,
      spGainLv,
      attackLv,
      castSpeedLv,
      capacityBreakLv,
      slotBreakLv,
    },
  };
}

function validateSpellSection(
  obj: Record<string, unknown>,
  bodyUpgrades: IBodyUpgrades,
  catalog: ISaveValidationCatalog,
):
  | {
      ok: true;
      unlockedSpellIds: string[];
      equippedSpellIds: string[];
      spellSubLevels: Record<string, Record<string, number>>;
    }
  | { ok: false; errorCode: SaveErrorCode; message: string } {
  const unlockedRes = validateUniqueStringList(obj.unlockedSpellIds, false);
  if (!unlockedRes.ok) {
    return {
      ok: false,
      errorCode: 'invalid_spell_loadout',
      message: 'unlockedSpellIds 형식이 유효하지 않다.',
    };
  }
  const unlockedSet = new Set<string>(unlockedRes.list);
  if (!unlockedSet.has(DEFAULT_STARTING_SPELL_ID)) {
    return {
      ok: false,
      errorCode: 'invalid_spell_loadout',
      message: `기본 시작 마법(${DEFAULT_STARTING_SPELL_ID})이 해금 목록에 없다.`,
    };
  }
  for (let i = 0; i < unlockedRes.list.length; i++) {
    if (!hasOwn(catalog.spells, unlockedRes.list[i])) {
      return {
        ok: false,
        errorCode: 'invalid_spell_loadout',
        message: `카탈로그에 없는 해금 마법: ${unlockedRes.list[i]}`,
      };
    }
  }

  const equippedRes = validateUniqueStringList(obj.equippedSpellIds, true);
  if (!equippedRes.ok) {
    return {
      ok: false,
      errorCode: 'invalid_spell_loadout',
      message: 'equippedSpellIds 형식이 유효하지 않다.',
    };
  }
  const maxSlots = BASE_MEMORIZE_SLOTS + bodyUpgrades.slotBreakLv;
  if (equippedRes.list.length > maxSlots) {
    return {
      ok: false,
      errorCode: 'invalid_spell_loadout',
      message: `장착 마법 수가 슬롯 상한(${maxSlots})을 초과했다.`,
    };
  }
  const maxCapacity = BASE_MEMORIZE_CAPACITY + bodyUpgrades.capacityBreakLv * CAPACITY_PER_BREAK_LV;
  let usedCapacity = 0;
  for (let i = 0; i < equippedRes.list.length; i++) {
    const spellId = equippedRes.list[i];
    if (!unlockedSet.has(spellId)) {
      return {
        ok: false,
        errorCode: 'invalid_spell_loadout',
        message: `미해금 마법 장착 시도: ${spellId}`,
      };
    }
    usedCapacity += catalog.spells[spellId].memorizeCost;
  }
  if (usedCapacity > maxCapacity) {
    return {
      ok: false,
      errorCode: 'invalid_spell_loadout',
      message: `메모라이즈 용량(${usedCapacity})이 상한(${maxCapacity})을 초과했다.`,
    };
  }

  if (!isPlainObject(obj.spellSubLevels)) {
    return {
      ok: false,
      errorCode: 'invalid_schema',
      message: 'spellSubLevels가 객체가 아니다.',
    };
  }
  const spellSubLevels: Record<string, Record<string, number>> = {};
  for (const spellId of Object.keys(obj.spellSubLevels)) {
    if (!isValidId(spellId)) {
      return {
        ok: false,
        errorCode: 'invalid_spell_loadout',
        message: 'spellSubLevels 마법 키가 유효한 식별자가 아니다.',
      };
    }
    if (!hasOwn(catalog.spells, spellId)) {
      return {
        ok: false,
        errorCode: 'invalid_spell_loadout',
        message: `spellSubLevels에 미등록 마법 키: ${spellId}`,
      };
    }
    const rawBranches = obj.spellSubLevels[spellId];
    if (!isPlainObject(rawBranches)) {
      return {
        ok: false,
        errorCode: 'invalid_schema',
        message: `spellSubLevels.${spellId}가 객체가 아니다.`,
      };
    }
    const allowedSet = new Set<string>(catalog.spells[spellId].allowedSubUpgrades);
    const branches: Record<string, number> = {};
    for (const branchKey of Object.keys(rawBranches)) {
      if (!isValidId(branchKey) || !allowedSet.has(branchKey)) {
        return {
          ok: false,
          errorCode: 'invalid_spell_loadout',
          message: `허용되지 않은 잔가지 키: ${spellId}.${branchKey}`,
        };
      }
      const lv = rawBranches[branchKey];
      if (!isSafeIntInRange(lv, 0, MAX_SPELL_SUB_LV)) {
        return {
          ok: false,
          errorCode: 'invalid_spell_loadout',
          message: `잔가지 레벨 범위 초과: ${spellId}.${branchKey}`,
        };
      }
      branches[branchKey] = lv;
    }
    spellSubLevels[spellId] = branches;
  }

  return {
    ok: true,
    unlockedSpellIds: unlockedRes.list,
    equippedSpellIds: equippedRes.list,
    spellSubLevels,
  };
}

function validateItemList(
  rawList: unknown,
  maxLen: number,
  overflowCode: SaveErrorCode,
  label: string,
  catalog: ISaveValidationCatalog,
  registerUid: (uid: string) => boolean,
): { ok: true; items: ItemInstance[] } | { ok: false; errorCode: SaveErrorCode; message: string } {
  if (!Array.isArray(rawList)) {
    return { ok: false, errorCode: 'invalid_schema', message: `${label}가 배열이 아니다.` };
  }
  if (rawList.length > maxLen) {
    return {
      ok: false,
      errorCode: overflowCode,
      message: `${label}가 상한(${maxLen})을 초과했다.`,
    };
  }
  const items: ItemInstance[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const itemRes = validateItemInstance(rawList[i], catalog);
    if (!itemRes.ok) return { ok: false, errorCode: 'invalid_item', message: itemRes.message };
    if (!registerUid(itemRes.item.uid)) {
      return {
        ok: false,
        errorCode: 'duplicate_uid',
        message: `중복 uid 발견: ${itemRes.item.uid}`,
      };
    }
    items.push(itemRes.item);
  }
  return { ok: true, items };
}

function validateEnemyLevelMap(
  rawMap: Record<string, unknown>,
  enemyIdSet: ReadonlySet<string>,
  label: string,
):
  | { ok: true; map: Record<string, number> }
  | { ok: false; errorCode: SaveErrorCode; message: string } {
  const map: Record<string, number> = {};
  for (const enemyId of Object.keys(rawMap)) {
    if (!isValidId(enemyId) || !enemyIdSet.has(enemyId)) {
      return {
        ok: false,
        errorCode: 'invalid_schema',
        message: `알 수 없거나 유효하지 않은 ${label} 키`,
      };
    }
    const lv = rawMap[enemyId];
    if (!isSafeIntInRange(lv, 0, MAX_ENEMY_CODEX_LV)) {
      return {
        ok: false,
        errorCode: 'invalid_schema',
        message: `${label} 레벨 범위 오류: ${enemyId}`,
      };
    }
    map[enemyId] = lv;
  }
  return { ok: true, map };
}

function validateItemSection(
  obj: Record<string, unknown>,
  catalog: ISaveValidationCatalog,
):
  | {
      ok: true;
      equippedGear: Record<GearSlot, ItemInstance | null>;
      equippedRelics: [ItemInstance | null, ItemInstance | null, ItemInstance | null];
      itemInventory: ItemInstance[];
      pendingBossDrops: ItemInstance[];
    }
  | { ok: false; errorCode: SaveErrorCode; message: string } {
  const seenUids = new Set<string>();
  const registerUid = (uid: string): boolean => {
    if (seenUids.has(uid)) return false;
    seenUids.add(uid);
    return true;
  };

  if (!isPlainObject(obj.equippedGear)) {
    return { ok: false, errorCode: 'invalid_schema', message: 'equippedGear가 객체가 아니다.' };
  }
  const gearKeys = Object.keys(obj.equippedGear);
  if (gearKeys.length !== ALL_GEAR_SLOTS.length) {
    return {
      ok: false,
      errorCode: 'invalid_schema',
      message: 'equippedGear는 정의된 7개 슬롯 키만 포함해야 한다.',
    };
  }
  for (let i = 0; i < gearKeys.length; i++) {
    if (ALL_GEAR_SLOTS.indexOf(gearKeys[i] as GearSlot) === -1) {
      return {
        ok: false,
        errorCode: 'invalid_schema',
        message: 'equippedGear에 정의되지 않은 슬롯 키가 포함되어 있다.',
      };
    }
  }
  const equippedGear = createEmptyGear();
  for (let i = 0; i < ALL_GEAR_SLOTS.length; i++) {
    const slot = ALL_GEAR_SLOTS[i];
    if (!hasOwn(obj.equippedGear, slot)) {
      return { ok: false, errorCode: 'invalid_schema', message: `equippedGear 키 누락: ${slot}` };
    }
    const rawSlot = obj.equippedGear[slot];
    if (rawSlot === null) continue;
    const itemRes = validateItemInstance(rawSlot, catalog, 'equipment', slot);
    if (!itemRes.ok) return { ok: false, errorCode: 'invalid_item', message: itemRes.message };
    if (!registerUid(itemRes.item.uid)) {
      return {
        ok: false,
        errorCode: 'duplicate_uid',
        message: `중복 uid 발견: ${itemRes.item.uid}`,
      };
    }
    equippedGear[slot] = itemRes.item;
  }

  if (!Array.isArray(obj.equippedRelics) || obj.equippedRelics.length !== 3) {
    return {
      ok: false,
      errorCode: 'invalid_schema',
      message: 'equippedRelics는 길이 3 배열이어야 한다.',
    };
  }
  const equippedRelics: [ItemInstance | null, ItemInstance | null, ItemInstance | null] = [
    null,
    null,
    null,
  ];
  for (let i = 0; i < 3; i++) {
    const rawRelic = obj.equippedRelics[i];
    if (rawRelic === null) continue;
    const itemRes = validateItemInstance(rawRelic, catalog, 'relic');
    if (!itemRes.ok) return { ok: false, errorCode: 'invalid_item', message: itemRes.message };
    if (!registerUid(itemRes.item.uid)) {
      return {
        ok: false,
        errorCode: 'duplicate_uid',
        message: `중복 uid 발견: ${itemRes.item.uid}`,
      };
    }
    equippedRelics[i] = itemRes.item;
  }

  const invRes = validateItemList(
    obj.itemInventory,
    MAX_ITEM_INVENTORY,
    'inventory_overflow',
    'itemInventory',
    catalog,
    registerUid,
  );
  if (!invRes.ok) return invRes;

  const pendingRes = validateItemList(
    obj.pendingBossDrops,
    MAX_PENDING_BOSS_DROPS,
    'pending_drops_overflow',
    'pendingBossDrops',
    catalog,
    registerUid,
  );
  if (!pendingRes.ok) return pendingRes;

  return {
    ok: true,
    equippedGear,
    equippedRelics,
    itemInventory: invRes.items,
    pendingBossDrops: pendingRes.items,
  };
}

function validateCodexSection(
  rawCodex: unknown,
  highestUnlockedTrackIndex: number,
  clearedBossSet: ReadonlySet<string>,
  catalog: ISaveValidationCatalog,
  warnings: ISaveWarning[],
): { ok: true; codex: ICodexSaveState } | { ok: false; errorCode: SaveErrorCode; message: string } {
  if (!isPlainObject(rawCodex)) {
    return { ok: false, errorCode: 'invalid_schema', message: 'codex가 객체가 아니다.' };
  }
  const { checkpointTrackIndex, zoneCompressionLevels, enemyWeightLv, enemySpDropLv } = rawCodex;
  if (
    !isSafeNonNegInt(checkpointTrackIndex) ||
    checkpointTrackIndex > highestUnlockedTrackIndex ||
    catalog.checkpointTrackIndices.indexOf(checkpointTrackIndex) === -1
  ) {
    return {
      ok: false,
      errorCode: 'invalid_checkpoint',
      message: 'codex.checkpointTrackIndex가 유효하거나 해금된 체크포인트가 아니다.',
    };
  }

  if (
    !isPlainObject(zoneCompressionLevels) ||
    !isPlainObject(enemyWeightLv) ||
    !isPlainObject(enemySpDropLv)
  ) {
    return { ok: false, errorCode: 'invalid_schema', message: 'codex 하위 맵이 객체가 아니다.' };
  }

  const outCompression: Record<string, CompressionLevel> = {};
  for (const zoneId of Object.keys(zoneCompressionLevels)) {
    if (!isValidId(zoneId) || !hasOwn(catalog.zoneBossIds, zoneId)) {
      return {
        ok: false,
        errorCode: 'invalid_schema',
        message: '알 수 없거나 유효하지 않은 구역 압축 키가 포함되어 있다.',
      };
    }
    const rawLv = zoneCompressionLevels[zoneId];
    if (!isSafeIntInRange(rawLv, 0, 3)) {
      return {
        ok: false,
        errorCode: 'invalid_schema',
        message: `구역 압축 레벨 범위 오류: ${zoneId}`,
      };
    }
    const requiredBossId = catalog.zoneBossIds[zoneId];
    // 미격파 구역 압축을 0으로 내리는 보정만 허용해, 보스 선행 조건 우회를 막고 경고로 남긴다.
    if (rawLv > 0 && !clearedBossSet.has(requiredBossId)) {
      outCompression[zoneId] = 0;
      warnings.push({ code: 'unmet_boss_compression_reset', zoneId });
    } else {
      outCompression[zoneId] = rawLv as CompressionLevel;
    }
  }

  const enemyIdSet = new Set<string>(catalog.enemyIds);
  const weightRes = validateEnemyLevelMap(enemyWeightLv, enemyIdSet, '적 가중치');
  if (!weightRes.ok) return weightRes;
  const spDropRes = validateEnemyLevelMap(enemySpDropLv, enemyIdSet, '적 SP 드랍');
  if (!spDropRes.ok) return spDropRes;

  return {
    ok: true,
    codex: {
      checkpointTrackIndex,
      zoneCompressionLevels: outCompression,
      enemyWeightLv: weightRes.map,
      enemySpDropLv: spDropRes.map,
    },
  };
}

function validateSaveObject(value: unknown, catalog: ISaveValidationCatalog): ParseSaveResult {
  if (!isPlainObject(value)) return failParse('invalid_schema', '세이브 루트가 객체가 아니다.');
  if (value.version !== SAVE_VERSION) {
    return failParse('invalid_schema', '세이브 버전이 일치하지 않는다.');
  }
  if (!isSafeNonNegInt(value.sp)) {
    return failParse('invalid_schema', 'sp가 유한 비음수 정수가 아니다.');
  }
  if (
    !isSafeNonNegInt(value.highestUnlockedTrackIndex) ||
    !isSafeIntInRange(value.highestUnlockedZone, 1, Number.MAX_SAFE_INTEGER)
  ) {
    return failParse('invalid_schema', '해금 구역·트랙 인덱스가 유효하지 않다.');
  }
  const unlockPairStatus = checkUnlockPair(
    catalog,
    value.highestUnlockedTrackIndex,
    value.highestUnlockedZone,
  );
  if (unlockPairStatus === 'error') {
    return failParse('catalog_not_ready', '카탈로그 해금 쌍 검증 콜백 실행에 실패했다.');
  }
  if (unlockPairStatus === 'invalid') {
    return failParse(
      'invalid_unlock_pair',
      '해금 트랙과 구역 쌍이 카탈로그 규칙과 일치하지 않는다.',
    );
  }

  const clearedRes = validateUniqueStringList(value.clearedBossIds, true);
  if (!clearedRes.ok) return failParse('invalid_schema', 'clearedBossIds 형식이 유효하지 않다.');
  for (let i = 0; i < clearedRes.list.length; i++) {
    const bossId = clearedRes.list[i];
    if (!hasOwn(catalog.bosses, bossId)) {
      return failParse('invalid_schema', `알 수 없는 보스 ID: ${bossId}`);
    }
    if (value.highestUnlockedTrackIndex < catalog.bosses[bossId].minTrackIndex) {
      return failParse(
        'invalid_schema',
        `격파 기록 보스(${bossId})의 최소 도달 트랙 조건을 만족하지 않는다.`,
      );
    }
  }

  const bodyRes = validateBodyUpgrades(value.bodyUpgrades);
  if (!bodyRes.ok) return failParse('invalid_schema', bodyRes.message);

  const spellRes = validateSpellSection(value, bodyRes.value, catalog);
  if (!spellRes.ok) return spellRes;

  const itemRes = validateItemSection(value, catalog);
  if (!itemRes.ok) return itemRes;

  const warnings: ISaveWarning[] = [];
  const codexRes = validateCodexSection(
    value.codex,
    value.highestUnlockedTrackIndex,
    new Set<string>(clearedRes.list),
    catalog,
    warnings,
  );
  if (!codexRes.ok) return codexRes;

  if (value.lastCommittedRoundId !== null && !isValidId(value.lastCommittedRoundId)) {
    return failParse('invalid_schema', 'lastCommittedRoundId가 유효하지 않다.');
  }

  // 미확정 보스 보상은 보스 승리 정산으로만 생기므로 정산 ID·격파 기록·드랍 풀·수량 상한을 대조한다.
  if (itemRes.pendingBossDrops.length > 0) {
    if (value.lastCommittedRoundId === null || clearedRes.list.length === 0) {
      return failParse(
        'invalid_schema',
        '미확정 보스 보상이 있으나 정산 ID 또는 보스 격파 기록이 없다.',
      );
    }
    let matchedBoss = false;
    for (let i = 0; i < clearedRes.list.length; i++) {
      const boss = catalog.bosses[clearedRes.list[i]];
      if (boss.dropRolls !== undefined && itemRes.pendingBossDrops.length > boss.dropRolls) {
        continue;
      }
      const poolSet = new Set<string>(boss.dropPoolItemIds);
      let allInPool = true;
      for (let j = 0; j < itemRes.pendingBossDrops.length; j++) {
        if (!poolSet.has(itemRes.pendingBossDrops[j].itemId)) {
          allInPool = false;
          break;
        }
      }
      if (allInPool) {
        matchedBoss = true;
        break;
      }
    }
    if (!matchedBoss) {
      return failParse(
        'invalid_item',
        '미확정 보스 보상이 격파한 보스의 드랍 풀 또는 추첨 횟수와 일치하지 않는다.',
      );
    }
  }

  return {
    ok: true,
    warnings,
    save: {
      version: SAVE_VERSION,
      sp: value.sp,
      highestUnlockedZone: value.highestUnlockedZone,
      highestUnlockedTrackIndex: value.highestUnlockedTrackIndex,
      clearedBossIds: clearedRes.list,
      unlockedSpellIds: spellRes.unlockedSpellIds,
      spellSubLevels: spellRes.spellSubLevels,
      equippedSpellIds: spellRes.equippedSpellIds,
      bodyUpgrades: bodyRes.value,
      equippedGear: itemRes.equippedGear,
      equippedRelics: itemRes.equippedRelics,
      itemInventory: itemRes.itemInventory,
      pendingBossDrops: itemRes.pendingBossDrops,
      codex: codexRes.codex,
      lastCommittedRoundId: value.lastCommittedRoundId,
    },
  };
}

/**
 * 저장 문자열을 파싱하고 필수 카탈로그 기준으로 스키마·원자성 불변식을 검증한다.
 * 카탈로그 미준비 상태는 세이브 손상과 분리된 `catalog_not_ready`로 반환한다.
 */
export function parseSaveData(
  raw: string,
  catalog: ISaveValidationCatalog,
  options?: { maxBytes?: number },
): ParseSaveResult {
  if (!isCatalogReady(catalog)) {
    return {
      ok: false,
      errorCode: 'catalog_not_ready',
      message: '세이브 검증 카탈로그가 준비되지 않았다.',
    };
  }
  const maxBytes = options?.maxBytes ?? MAX_IMPORT_BYTES;
  const parsed = safeParseJsonWithoutPollution(raw, maxBytes);
  if (!parsed.ok) return parsed;
  return validateSaveObject(parsed.value, catalog);
}

/**
 * 카탈로그 준비 상태, 무결성, UTF-8 `64KiB` 상한을 검증한 뒤 내보내기 문자열을 반환한다.
 */
export function exportSaveString(
  save: SaveDataV1,
  catalog: ISaveValidationCatalog,
): ExportSaveResult {
  if (!isCatalogReady(catalog)) {
    return {
      ok: false,
      errorCode: 'catalog_not_ready',
      message: '세이브 검증 카탈로그가 준비되지 않았다.',
    };
  }
  const validated = validateSaveObject(save, catalog);
  if (!validated.ok) return validated;
  return serializeSaveData(validated.save, MAX_IMPORT_BYTES);
}

/**
 * 사용자 Import 문자열을 UTF-8 `64KiB` 상한과 전체 불변식 기준으로 검증해 파싱한다.
 */
export function importSaveString(raw: string, catalog: ISaveValidationCatalog): ParseSaveResult {
  return parseSaveData(raw, catalog, { maxBytes: MAX_IMPORT_BYTES });
}

function mapValidationFailureToCommit(
  validated: Extract<ParseSaveResult, { ok: false }>,
  currentSave: SaveDataV1,
): CommitRoundResult {
  if (validated.errorCode === 'duplicate_uid') {
    return failCommit('duplicate_uid', currentSave, validated.message);
  }
  if (validated.errorCode === 'catalog_not_ready') {
    return failCommit('catalog_not_ready', currentSave, validated.message);
  }
  if (validated.errorCode === 'size_limit_exceeded') {
    return failCommit('size_limit_exceeded', currentSave, validated.message);
  }
  return failCommit('invalid_input', currentSave, validated.message);
}

/**
 * 라운드 종료 경로 4종을 단일 계약으로 멱등 정산한다.
 * 실패하거나 이미 커밋된 `roundId`인 경우 원본 `currentSave` 참조를 변경 없이 그대로 반환한다.
 */
export function commitRound(
  currentSave: SaveDataV1,
  input: ICommitRoundInput,
  catalog: ISaveValidationCatalog,
): CommitRoundResult {
  if (!isCatalogReady(catalog)) {
    return failCommit('catalog_not_ready', currentSave, '세이브 검증 카탈로그가 준비되지 않았다.');
  }
  // 복사 과정에서 초과 배열 요소·음수 SP·중복 uid가 조용히 사라지지 않도록 원본 전체를 먼저 검증한다.
  const currentValidated = validateSaveObject(currentSave, catalog);
  if (!currentValidated.ok) return mapValidationFailureToCommit(currentValidated, currentSave);
  const baseSave = currentValidated.save;

  if (!isValidId(input.roundId)) {
    return failCommit('invalid_input', currentSave, 'roundId가 유효하지 않다.');
  }
  if (baseSave.lastCommittedRoundId === input.roundId) {
    return failCommit('already_committed', currentSave, `이미 커밋된 라운드: ${input.roundId}`);
  }
  if (baseSave.pendingBossDrops.length > 0) {
    return failCommit(
      'pending_drops_unresolved',
      currentSave,
      '미확정 보스 보상을 먼저 정리해야 한다.',
    );
  }
  if (
    !VALID_ROUND_END_REASONS.has(input.endReason) ||
    !Number.isFinite(input.earnedSp) ||
    input.earnedSp < 0 ||
    !isSafeNonNegInt(input.reachedTrackIndex) ||
    !isSafeIntInRange(input.reachedZone, 1, Number.MAX_SAFE_INTEGER)
  ) {
    return failCommit('invalid_input', currentSave, '라운드 정산 입력값이 유효하지 않다.');
  }

  const inputPairStatus = checkUnlockPair(catalog, input.reachedTrackIndex, input.reachedZone);
  if (inputPairStatus === 'error') {
    return failCommit('catalog_not_ready', currentSave, '해금 쌍 검증 콜백 실행에 실패했다.');
  }
  if (inputPairStatus === 'invalid') {
    return failCommit('invalid_input', currentSave, '도달 트랙과 구역 쌍이 유효하지 않다.');
  }

  const nextTrackIndex = Math.max(baseSave.highestUnlockedTrackIndex, input.reachedTrackIndex);
  const nextZone = Math.max(baseSave.highestUnlockedZone, input.reachedZone);
  const nextPairStatus = checkUnlockPair(catalog, nextTrackIndex, nextZone);
  if (nextPairStatus === 'error') {
    return failCommit('catalog_not_ready', currentSave, '해금 쌍 검증 콜백 실행에 실패했다.');
  }
  if (nextPairStatus === 'invalid') {
    return failCommit('invalid_input', currentSave, '최종 해금 트랙과 구역 쌍이 유효하지 않다.');
  }

  const nextSave = cloneSaveData(baseSave);
  nextSave.sp = Math.min(Number.MAX_SAFE_INTEGER, baseSave.sp + Math.floor(input.earnedSp));
  nextSave.highestUnlockedTrackIndex = nextTrackIndex;
  nextSave.highestUnlockedZone = nextZone;
  nextSave.lastCommittedRoundId = input.roundId;

  if (input.endReason === 'boss_victory') {
    const bossId = input.defeatedBossId;
    if (!isValidId(bossId) || !hasOwn(catalog.bosses, bossId)) {
      return failCommit(
        'invalid_input',
        currentSave,
        'boss_victory에는 유효한 defeatedBossId가 필요하다.',
      );
    }
    const bossInfo = catalog.bosses[bossId];
    // 해당 보스 등장 트랙에 도달하지 못한 조기 승리 입력을 차단해 보상·압축 우회를 막는다.
    if (input.reachedTrackIndex < bossInfo.minTrackIndex) {
      return failCommit(
        'invalid_input',
        currentSave,
        `보스(${bossId}) 격파 최소 트랙(${bossInfo.minTrackIndex}) 미달`,
      );
    }
    const rawDrops = input.bossDrops;
    if (
      !Array.isArray(rawDrops) ||
      rawDrops.length < 1 ||
      rawDrops.length > MAX_PENDING_BOSS_DROPS
    ) {
      return failCommit(
        'invalid_input',
        currentSave,
        'bossDrops는 1개 이상 대기열 상한 이하의 배열이어야 한다.',
      );
    }
    const expectedRolls = bossInfo.dropRolls;
    if (expectedRolls !== undefined && rawDrops.length !== expectedRolls) {
      return failCommit(
        'invalid_input',
        currentSave,
        `보스 드랍 개수가 dropRolls(${expectedRolls})와 일치하지 않는다.`,
      );
    }

    const dropPoolSet = new Set<string>(bossInfo.dropPoolItemIds);
    const validatedDrops: ItemInstance[] = [];
    for (let i = 0; i < rawDrops.length; i++) {
      const dropRes = validateItemInstance(rawDrops[i], catalog);
      if (!dropRes.ok) return failCommit('invalid_input', currentSave, dropRes.message);
      if (!dropPoolSet.has(dropRes.item.itemId)) {
        return failCommit(
          'invalid_input',
          currentSave,
          `보스 드랍 풀에 없는 아이템: ${dropRes.item.itemId}`,
        );
      }
      validatedDrops.push(dropRes.item);
    }

    if (nextSave.clearedBossIds.indexOf(bossId) === -1) nextSave.clearedBossIds.push(bossId);
    nextSave.pendingBossDrops = validatedDrops;
  }

  // 기존 상태와 새 보스 드랍 결합 결과의 중복 uid 등 최종 무결성을 다시 확인한다.
  const validated = validateSaveObject(nextSave, catalog);
  if (!validated.ok) return mapValidationFailureToCommit(validated, currentSave);

  // 커밋 직전 UTF-8 64KiB 상한과 금지 키·깊이 안전성을 확인해 다음 로드 실패(자가 손상)를 차단한다.
  const serialized = serializeSaveData(validated.save, MAX_IMPORT_BYTES);
  if (!serialized.ok) return failCommit(serialized.errorCode, currentSave, serialized.message);

  return { committed: true, save: validated.save };
}
