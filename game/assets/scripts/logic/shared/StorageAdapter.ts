// 브라우저 스토리지(localStorage) 안전 폴백·손상 원본 백업·원본 보호 3가드 상태 머신.
// cc 의존 없이 동작하며, SaveLogic의 직렬화·파싱 계약을 재사용한다.
// 1) D3: quota_exceeded·일시 오류는 후속 save() 재시도로 자동 회복, security_error·unavailable은 세션 고정
// 2) D4: 미백업 손상 원본 보호, 최초 읽기 미확인 시 덮어쓰기 차단, 미영속 메모리 변경 시 load() 메모리 우선
// 3) D5: catalog_not_ready는 손상과 분리해 백업·초기화를 절대 실행하지 않는다
// 4) D6: serializeSaveData/복사 실패 시 메모리·영구 저장본·폴백 상태를 변경하지 않는다

import type { GearSlot, ItemKind, SaveDataV1 } from '../../data/GameTypes';
import {
  ALL_GEAR_SLOTS,
  BASE_MEMORIZE_SLOTS,
  cloneSaveData,
  createInitialSaveData,
  DEFAULT_STARTING_SPELL_ID,
  type ISaveValidationCatalog,
  type ISaveWarning,
  MAX_BODY_STAT_LV,
  MAX_CAPACITY_BREAK_LV,
  MAX_ENEMY_CODEX_LV,
  MAX_ID_LENGTH,
  MAX_IMPORT_BYTES,
  MAX_ITEM_INVENTORY,
  MAX_PENDING_BOSS_DROPS,
  MAX_SLOT_BREAK_LV,
  MAX_SPELL_SUB_LV,
  parseSaveData,
  SAVE_VERSION,
  type SaveErrorCode,
  serializeSaveData,
} from './SaveLogic';

/** 정식 세이브 기본 저장 키 */
export const SAVE_STORAGE_KEY = 'monster_save_v1';
/** 손상 세이브 원본 보존 백업 키 */
export const SAVE_CORRUPT_BACKUP_KEY = 'monster_save_v1_corrupt_backup';

/** 최소 스토리지 백엔드 인터페이스 (removeItem 미포함 — 원본 덮어쓰기/삭제 범위 최소화) */
export interface IStorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** StorageAdapter 생성 옵션 */
export interface IStorageAdapterOptions {
  /** 주입 백엔드 (생략 시 호스트 localStorage 자동 탐색, null 명시 시 인메모리 고정) */
  backend?: IStorageBackend | null;
  /** 기본 저장 키 (기본값 SAVE_STORAGE_KEY) */
  storageKey?: string;
  /** 손상 원본 백업 키 (기본값 SAVE_CORRUPT_BACKUP_KEY) */
  corruptBackupKey?: string;
  /** 세이브 직렬화·파싱 UTF-8 바이트 상한 (기본값 MAX_IMPORT_BYTES) */
  maxBytes?: number;
}

/** 인메모리 폴백 진입 사유 */
export type StorageFallbackReason =
  | 'security_error'
  | 'quota_exceeded'
  | 'storage_error'
  | 'unavailable';

/** save()가 영구 스토리지 기록을 의도적으로 보류한 이유 */
export type StoragePersistBlockReason =
  | 'permanent_fallback'
  | 'primary_read_unverified'
  | 'corrupt_backup_pending';

/** 직렬화·구조 거부 오류 코드 */
export type StorageSerializeErrorCode =
  | 'size_limit_exceeded'
  | 'serialization_error'
  | 'json_depth_exceeded'
  | 'prototype_pollution'
  | 'invalid_schema';

/** UI 경고 배너 등 소비처용 구조화 상태 스냅샷 (표시 문구는 UI가 t()로 해석) */
export interface IStorageAdapterStatus {
  isMemoryFallback: boolean;
  fallbackReason: StorageFallbackReason | null;
  isPermanentFallback: boolean;
  hasPendingCorruptBackup: boolean;
  isPrimaryReadUnverified: boolean;
  hasUnsavedMemory: boolean;
}

/** 기본 스토리지 탐색 결과 */
export interface IResolvedStorage {
  backend: IStorageBackend | null;
  fallbackReason: StorageFallbackReason | null;
}

/** StorageAdapter.load() 반환 결과 */
export type StorageLoadResult =
  | {
      ok: true;
      status: 'loaded' | 'initialized' | 'corrupt_reset' | 'memory_cached' | 'memory_fallback';
      save: SaveDataV1;
      warnings: ISaveWarning[];
      corruptErrorCode: SaveErrorCode | null;
      backupSaved: boolean;
      primaryResetPersisted: boolean;
      isMemoryFallback: boolean;
      fallbackReason: StorageFallbackReason | null;
    }
  | {
      ok: false;
      status: 'catalog_not_ready';
      errorCode: 'catalog_not_ready';
      message: string;
      isMemoryFallback: boolean;
      fallbackReason: StorageFallbackReason | null;
    };

/** StorageAdapter.save() 반환 결과 */
export type StorageSaveResult =
  | {
      ok: true;
      persisted: boolean;
      isMemoryFallback: boolean;
      fallbackReason: StorageFallbackReason | null;
      blockedReason: StoragePersistBlockReason | null;
      recoveredFromFallback: boolean;
      backupPersistedOnRetry: boolean;
    }
  | {
      ok: false;
      persisted: false;
      errorCode: StorageSerializeErrorCode;
      message: string;
      byteLength?: number;
      isMemoryFallback: boolean;
      fallbackReason: StorageFallbackReason | null;
    };

function isValidKey(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidPositiveSafeInt(value: number): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

const BASIC_BODY_UPGRADE_KEYS = [
  'maxHpLv',
  'defenseLv',
  'spGainLv',
  'attackLv',
  'castSpeedLv',
  'capacityBreakLv',
  'slotBreakLv',
] as const;

const VALID_ITEM_KINDS: ReadonlySet<string> = new Set(['equipment', 'relic', 'spell_book']);
const FORBIDDEN_IDS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
const objectHasOwnProperty = Object.prototype.hasOwnProperty;

function hasOwn(obj: object, key: string): boolean {
  return objectHasOwnProperty.call(obj, key);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isSafeIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isValidSaveId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ID_LENGTH &&
    value.trim().length > 0 &&
    !FORBIDDEN_IDS.has(value)
  );
}

function isUniqueValidIdArray(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const seen = new Set<string>();
  for (let i = 0; i < value.length; i++) {
    const entry = value[i];
    if (!isValidSaveId(entry) || seen.has(entry)) return false;
    seen.add(entry);
  }
  return true;
}

function isValidItemSnapshot(
  value: unknown,
  registerUid: (uid: string) => boolean,
  expectedKind?: ItemKind,
): boolean {
  if (!isPlainRecord(value)) return false;
  if (!isValidSaveId(value.uid) || !isValidSaveId(value.itemId)) return false;
  if (typeof value.itemKind !== 'string' || !VALID_ITEM_KINDS.has(value.itemKind)) return false;
  if (expectedKind && value.itemKind !== expectedKind) return false;
  return registerUid(value.uid);
}

function isValidIntRecord(value: unknown, min: number, max: number): boolean {
  if (!isPlainRecord(value)) return false;
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (!isValidSaveId(key) || !isSafeIntInRange(value[key], min, max)) return false;
  }
  return true;
}

/**
 * 카탈로그 없이도 판별 가능한 SaveDataV1 스냅샷의 모든 필수 필드·중첩 수치·아이템·전역 uid 유일성을 검증한다.
 * 실제 저장할 JSON.parse(serialized.raw) 결과를 검사하므로 원본 재읽기 예외(I3)와 toJSON 불일치·중첩 NaN 손상(C1-R)을 함께 막는다.
 */
function hasValidBasicSaveShape(data: unknown): data is SaveDataV1 {
  if (!isPlainRecord(data)) return false;
  if (data.version !== SAVE_VERSION) return false;
  if (!isNonNegSafeInt(data.sp)) return false;
  if (!isNonNegSafeInt(data.highestUnlockedTrackIndex)) return false;
  if (!isNonNegSafeInt(data.highestUnlockedZone) || data.highestUnlockedZone < 1) return false;

  if (!isUniqueValidIdArray(data.clearedBossIds)) return false;
  if (
    !isUniqueValidIdArray(data.unlockedSpellIds) ||
    (data.unlockedSpellIds as string[]).length === 0
  ) {
    return false;
  }
  if (!isUniqueValidIdArray(data.equippedSpellIds)) return false;

  if (!isPlainRecord(data.spellSubLevels)) return false;
  const spellKeys = Object.keys(data.spellSubLevels);
  for (let i = 0; i < spellKeys.length; i++) {
    const spellId = spellKeys[i];
    if (
      !isValidSaveId(spellId) ||
      !isValidIntRecord(data.spellSubLevels[spellId], 0, MAX_SPELL_SUB_LV)
    ) {
      return false;
    }
  }

  if (!isPlainRecord(data.bodyUpgrades)) return false;
  for (let i = 0; i < BASIC_BODY_UPGRADE_KEYS.length; i++) {
    const key = BASIC_BODY_UPGRADE_KEYS[i];
    const max =
      key === 'capacityBreakLv'
        ? MAX_CAPACITY_BREAK_LV
        : key === 'slotBreakLv'
          ? MAX_SLOT_BREAK_LV
          : MAX_BODY_STAT_LV;
    if (!hasOwn(data.bodyUpgrades, key) || !isSafeIntInRange(data.bodyUpgrades[key], 0, max)) {
      return false;
    }
  }

  const seenUids = new Set<string>();
  const registerUid = (uid: string): boolean => {
    if (seenUids.has(uid)) return false;
    seenUids.add(uid);
    return true;
  };

  if (!isPlainRecord(data.equippedGear)) return false;
  const gearKeys = Object.keys(data.equippedGear);
  if (gearKeys.length !== ALL_GEAR_SLOTS.length) return false;
  for (let i = 0; i < gearKeys.length; i++) {
    if (ALL_GEAR_SLOTS.indexOf(gearKeys[i] as GearSlot) === -1) return false;
  }
  for (let i = 0; i < ALL_GEAR_SLOTS.length; i++) {
    const slot = ALL_GEAR_SLOTS[i];
    if (!hasOwn(data.equippedGear, slot)) return false;
    const item = data.equippedGear[slot];
    if (item !== null && !isValidItemSnapshot(item, registerUid, 'equipment')) return false;
  }

  if (!Array.isArray(data.equippedRelics) || data.equippedRelics.length !== 3) return false;
  for (let i = 0; i < 3; i++) {
    const item = data.equippedRelics[i];
    if (item !== null && !isValidItemSnapshot(item, registerUid, 'relic')) return false;
  }

  if (!Array.isArray(data.itemInventory) || data.itemInventory.length > MAX_ITEM_INVENTORY) {
    return false;
  }
  for (let i = 0; i < data.itemInventory.length; i++) {
    if (!isValidItemSnapshot(data.itemInventory[i], registerUid)) return false;
  }

  if (
    !Array.isArray(data.pendingBossDrops) ||
    data.pendingBossDrops.length > MAX_PENDING_BOSS_DROPS
  ) {
    return false;
  }
  for (let i = 0; i < data.pendingBossDrops.length; i++) {
    if (!isValidItemSnapshot(data.pendingBossDrops[i], registerUid)) return false;
  }

  if (!isPlainRecord(data.codex)) return false;
  if (!isNonNegSafeInt(data.codex.checkpointTrackIndex)) return false;
  if (!isValidIntRecord(data.codex.zoneCompressionLevels, 0, 3)) return false;
  if (!isValidIntRecord(data.codex.enemyWeightLv, 0, MAX_ENEMY_CODEX_LV)) return false;
  if (!isValidIntRecord(data.codex.enemySpDropLv, 0, MAX_ENEMY_CODEX_LV)) return false;

  if (data.lastCommittedRoundId !== null && !isValidSaveId(data.lastCommittedRoundId)) {
    return false;
  }

  // C3: 카탈로그 없이도 판별 가능한 필드 간 불변식 (체크포인트·시작/장착 마법·보류 보상 조건)
  if (data.codex.checkpointTrackIndex > data.highestUnlockedTrackIndex) return false;

  const unlockedSpellIds = data.unlockedSpellIds as string[];
  const unlockedSet = new Set<string>(unlockedSpellIds);
  if (!unlockedSet.has(DEFAULT_STARTING_SPELL_ID)) return false;

  const equippedSpellIds = data.equippedSpellIds as string[];
  const slotBreakLv = data.bodyUpgrades.slotBreakLv as number;
  if (equippedSpellIds.length > BASE_MEMORIZE_SLOTS + slotBreakLv) return false;
  for (let i = 0; i < equippedSpellIds.length; i++) {
    if (!unlockedSet.has(equippedSpellIds[i])) return false;
  }

  const clearedBossIds = data.clearedBossIds as string[];
  if (
    data.pendingBossDrops.length > 0 &&
    (data.lastCommittedRoundId === null || clearedBossIds.length === 0)
  ) {
    return false;
  }

  return true;
}

function readErrorProp(error: object, prop: 'name' | 'code'): unknown {
  try {
    return (error as { name?: unknown; code?: unknown })[prop];
  } catch {
    return undefined;
  }
}

/**
 * 스토리지 예외 객체를 보안 차단·용량 부족·일반 오류로 분류한다.
 * null·원시값 예외나 접근자가 예외를 던지는 객체가 들어와도 추가 예외를 전파하지 않는다(I2).
 */
export function classifyStorageError(
  error: unknown,
): Exclude<StorageFallbackReason, 'unavailable'> {
  if (typeof error === 'object' && error !== null) {
    const name = readErrorProp(error, 'name');
    const code = readErrorProp(error, 'code');
    if (name === 'SecurityError' || code === 18) {
      return 'security_error';
    }
    if (
      name === 'QuotaExceededError' ||
      name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      name === 'QUOTA_EXCEEDED_ERR' ||
      code === 22 ||
      code === 1014
    ) {
      return 'quota_exceeded';
    }
  }
  return 'storage_error';
}

/**
 * 호스트 전역의 `localStorage`를 예외 안전하게 탐색해 최소 래퍼로 감싼다.
 * getter 접근뿐 아니라 `getItem`/`setItem` 속성 확인 중 던지는 예외도 포착하며(I2),
 * 메서드 분리 호출 시 Illegal invocation이 나지 않도록 원래 객체 수신자를 유지한다.
 */
export function resolveDefaultStorage(): IResolvedStorage {
  if (typeof globalThis === 'undefined') {
    return { backend: null, fallbackReason: 'unavailable' };
  }

  try {
    const rawStorage: unknown = (globalThis as { localStorage?: unknown }).localStorage;
    if (typeof rawStorage !== 'object' || rawStorage === null) {
      return { backend: null, fallbackReason: 'unavailable' };
    }

    const candidate = rawStorage as { getItem?: unknown; setItem?: unknown };
    if (typeof candidate.getItem !== 'function' || typeof candidate.setItem !== 'function') {
      return { backend: null, fallbackReason: 'unavailable' };
    }

    const storageObj = rawStorage as IStorageBackend;
    return {
      backend: {
        getItem: (key: string): string | null => storageObj.getItem(key),
        setItem: (key: string, value: string): void => {
          storageObj.setItem(key, value);
        },
      },
      fallbackReason: null,
    };
  } catch (err) {
    return { backend: null, fallbackReason: classifyStorageError(err) };
  }
}

/**
 * SaveDataV1을 영구 스토리지와 인메모리 폴백 사이에서 안전하게 읽고 쓰는 어댑터.
 * 모든 입출력은 방어 복사로 격리하며, D3·D4·D5·D6 원본 보호 불변식을 강제한다.
 */
export class StorageAdapter {
  private _backend: IStorageBackend | null;
  /** 기본 탐색이 일시 오류로 실패했을 때 후속 load/save에서 재탐색할지 여부 (I1) */
  private readonly _autoResolveBackend: boolean;
  private readonly _storageKey: string;
  private readonly _corruptBackupKey: string;
  private readonly _maxBytes: number;

  private _memorySave: SaveDataV1 | null = null;
  private _fallbackReason: StorageFallbackReason | null = null;
  private _permanentFallback = false;
  /** 영구 저장소에 아직 보존하지 못한 손상 원본 문자열 (D4-1) */
  private _unbackedCorruptRaw: string | null = null;
  /** 최초 getItem 예외로 영구 원본 존재 여부를 확인하지 못한 상태 (D4-2) */
  private _primaryReadUnverified = false;
  /** 영구 기본 키에 아직 기록되지 않은 최신 메모리 변경 존재 여부 (D4-3) */
  private _hasUnsavedMemory = false;

  constructor(options: IStorageAdapterOptions = {}) {
    const storageKey = options.storageKey ?? SAVE_STORAGE_KEY;
    const corruptBackupKey = options.corruptBackupKey ?? SAVE_CORRUPT_BACKUP_KEY;
    const maxBytes = options.maxBytes ?? MAX_IMPORT_BYTES;

    if (!isValidKey(storageKey) || !isValidKey(corruptBackupKey)) {
      throw new Error('StorageAdapter 저장 키와 백업 키는 비어 있지 않은 문자열이어야 한다.');
    }
    if (storageKey === corruptBackupKey) {
      throw new Error('StorageAdapter 저장 키와 백업 키는 서로 달라야 한다.');
    }
    if (!isValidPositiveSafeInt(maxBytes)) {
      throw new Error('StorageAdapter maxBytes는 유한 양의 정수여야 한다.');
    }

    this._storageKey = storageKey;
    this._corruptBackupKey = corruptBackupKey;
    this._maxBytes = maxBytes;

    if (options.backend === undefined) {
      const resolved = resolveDefaultStorage();
      this._backend = resolved.backend;
      if (resolved.fallbackReason === null) {
        this._autoResolveBackend = false;
      } else if (
        resolved.fallbackReason === 'security_error' ||
        resolved.fallbackReason === 'unavailable'
      ) {
        this._autoResolveBackend = false;
        this._enterPermanentFallback(resolved.fallbackReason);
      } else {
        // I1: 일시 탐색 오류는 세션 고정을 피하되 원본 확인 전 영구 쓰기를 막는다.
        this._autoResolveBackend = true;
        this._fallbackReason = resolved.fallbackReason;
        this._primaryReadUnverified = true;
      }
    } else if (options.backend === null) {
      this._backend = null;
      this._autoResolveBackend = false;
      this._enterPermanentFallback('unavailable');
    } else {
      this._backend = options.backend;
      this._autoResolveBackend = false;
    }
  }

  /** 현재 폴백·원본 보호 가드 상태를 구조화 스냅샷으로 반환한다. */
  getStatus(): IStorageAdapterStatus {
    return {
      isMemoryFallback: this._fallbackReason !== null,
      fallbackReason: this._fallbackReason,
      isPermanentFallback: this._permanentFallback,
      hasPendingCorruptBackup: this._unbackedCorruptRaw !== null,
      isPrimaryReadUnverified: this._primaryReadUnverified,
      hasUnsavedMemory: this._hasUnsavedMemory,
    };
  }

  /** 현재 메모리에 보관 중인 세이브의 독립 복사본을 반환한다. 아직 없으면 null. */
  getMemorySave(): SaveDataV1 | null {
    return this._memorySave ? cloneSaveData(this._memorySave) : null;
  }

  /**
   * 세이브를 불러온다. 카탈로그 사전 준비 검사에 실패하면 스토리지 읽기를 생략하고,
   * 실제 저장본 파싱 중 카탈로그 콜백 오류가 나도 백업·초기화 없이 기존 읽기 보호 상태를 유지한다(D5·C2).
   * 미영속 메모리 변경이 있으면 영구 구본으로 롤백하지 않고 메모리 최신 사본을 반환한다(D4-3).
   */
  load(catalog: ISaveValidationCatalog): StorageLoadResult {
    // D5 사전 차단: 스토리지 접근 전에 카탈로그 준비 상태를 확인해 정상 세이브의 손상 오인을 막는다.
    const catalogProbe = parseSaveData('', catalog, { maxBytes: this._maxBytes });
    if (!catalogProbe.ok && catalogProbe.errorCode === 'catalog_not_ready') {
      return {
        ok: false,
        status: 'catalog_not_ready',
        errorCode: 'catalog_not_ready',
        message: catalogProbe.message,
        isMemoryFallback: this._fallbackReason !== null,
        fallbackReason: this._fallbackReason,
      };
    }

    // D4-3: 영구 저장 실패로 메모리에만 최신 진행도가 남아 있으면 영구 구본을 읽지 않는다.
    if (this._hasUnsavedMemory && this._memorySave !== null) {
      return this._okLoadResult('memory_cached', this._memorySave, [], null, false, false);
    }

    // D3: 영구 폴백(security_error·unavailable) 세션에서는 백엔드를 다시 호출하지 않는다.
    if (this._permanentFallback) {
      if (this._memorySave !== null) {
        return this._okLoadResult('memory_cached', this._memorySave, [], null, false, false);
      }
      const initial = createInitialSaveData();
      this._memorySave = cloneSaveData(initial);
      return this._okLoadResult('memory_fallback', initial, [], null, false, false);
    }

    // I1: 생성 시점 일시 탐색 실패였다면 후속 load()에서 기본 스토리지를 재탐색한다.
    const backend = this._tryEnsureBackend();
    if (!backend) {
      if (this._memorySave === null) {
        this._memorySave = createInitialSaveData();
      }
      return this._okLoadResult('memory_fallback', this._memorySave, [], null, false, false);
    }

    let raw: unknown;
    try {
      raw = backend.getItem(this._storageKey);
    } catch (err) {
      // D4-2: 기존 영구 세이브 존재 여부를 확인하지 못했으므로 후속 save()의 덮어쓰기를 차단한다.
      // 아직 새 저장 전이므로 _hasUnsavedMemory는 false를 유지해 일시 오류 시 재로드를 허용한다.
      this._recordWriteFailure(classifyStorageError(err));
      this._primaryReadUnverified = true;
      if (this._memorySave === null) {
        this._memorySave = createInitialSaveData();
      }
      return this._okLoadResult('memory_fallback', this._memorySave, [], null, false, false);
    }

    if (raw === null || raw === undefined) {
      this._primaryReadUnverified = false;
      this._fallbackReason = null;
      this._hasUnsavedMemory = false;
      const initial = createInitialSaveData();
      this._memorySave = cloneSaveData(initial);
      return this._okLoadResult('initialized', initial, [], null, false, false);
    }

    const rawText = typeof raw === 'string' ? raw : String(raw);
    const parsed =
      typeof raw === 'string'
        ? parseSaveData(raw, catalog, { maxBytes: this._maxBytes })
        : ({
            ok: false,
            errorCode: 'invalid_json',
            message: '저장 값이 문자열이 아니다.',
          } as const);

    // D5·C2 이중 방어: 실제 저장본 검증에서 카탈로그 오류가 나면 읽기 보호 상태를 유지한 채 손상 처리를 생략한다.
    if (!parsed.ok && parsed.errorCode === 'catalog_not_ready') {
      return {
        ok: false,
        status: 'catalog_not_ready',
        errorCode: 'catalog_not_ready',
        message: parsed.message,
        isMemoryFallback: this._fallbackReason !== null,
        fallbackReason: this._fallbackReason,
      };
    }

    this._primaryReadUnverified = false;
    if (parsed.ok) {
      this._fallbackReason = null;
      this._hasUnsavedMemory = false;
      this._memorySave = cloneSaveData(parsed.save);
      return this._okLoadResult('loaded', parsed.save, parsed.warnings, null, false, false);
    }

    return this._handleCorruptRaw(rawText, parsed.errorCode);
  }

  /**
   * 세이브를 저장한다. 직렬화·복사 실패 시 메모리·영구 저장본·폴백 상태를 바꾸지 않는다(D6).
   * D4 보호 가드를 통과한 경우에만 영구 기본 키에 기록하며, 일시 폴백은 성공 시 자동 해제한다(D3).
   */
  save(data: SaveDataV1): StorageSaveResult {
    // D6: 영구 저장소나 메모리 사본을 건드리기 전에 직렬화 안전성·크기·깊이·오염 키를 먼저 확인한다.
    const serialized = serializeSaveData(data, this._maxBytes);
    if (!serialized.ok) {
      const failure: StorageSaveResult = {
        ok: false,
        persisted: false,
        errorCode: serialized.errorCode,
        message: serialized.message,
        isMemoryFallback: this._fallbackReason !== null,
        fallbackReason: this._fallbackReason,
      };
      if (serialized.byteLength !== undefined) {
        failure.byteLength = serialized.byteLength;
      }
      return failure;
    }

    // C1-R·I3: 원본 data를 다시 읽지 않고, 실제 기록할 serialized.raw를 1회 파싱한 고정 스냅샷으로 검증·복사한다.
    let snapshot: unknown;
    try {
      snapshot = JSON.parse(serialized.raw);
    } catch {
      return {
        ok: false,
        persisted: false,
        errorCode: 'serialization_error',
        message: '직렬화된 세이브 스냅샷 해석에 실패했다.',
        isMemoryFallback: this._fallbackReason !== null,
        fallbackReason: this._fallbackReason,
      };
    }

    if (!hasValidBasicSaveShape(snapshot)) {
      return {
        ok: false,
        persisted: false,
        errorCode: 'invalid_schema',
        message: '세이브 필수 필드·중첩 수치 또는 아이템 구조가 유효하지 않다.',
        isMemoryFallback: this._fallbackReason !== null,
        fallbackReason: this._fallbackReason,
      };
    }

    let cloned: SaveDataV1;
    try {
      cloned = cloneSaveData(snapshot);
    } catch {
      return {
        ok: false,
        persisted: false,
        errorCode: 'serialization_error',
        message: '세이브 메모리 복사에 실패했다.',
        isMemoryFallback: this._fallbackReason !== null,
        fallbackReason: this._fallbackReason,
      };
    }

    if (this._permanentFallback) {
      this._memorySave = cloned;
      this._hasUnsavedMemory = true;
      return {
        ok: true,
        persisted: false,
        isMemoryFallback: true,
        fallbackReason: this._fallbackReason,
        blockedReason: 'permanent_fallback',
        recoveredFromFallback: false,
        backupPersistedOnRetry: false,
      };
    }

    // I1: 일시 탐색 실패 상태에서 보안 차단이 드러나면 즉시 영구 고정으로 전환한다.
    const backend = this._tryEnsureBackend();
    if (!backend) {
      this._memorySave = cloned;
      this._hasUnsavedMemory = true;
      return {
        ok: true,
        persisted: false,
        isMemoryFallback: true,
        fallbackReason: this._fallbackReason,
        blockedReason: this._permanentFallback ? 'permanent_fallback' : 'primary_read_unverified',
        recoveredFromFallback: false,
        backupPersistedOnRetry: false,
      };
    }

    if (this._primaryReadUnverified) {
      this._memorySave = cloned;
      this._hasUnsavedMemory = true;
      return {
        ok: true,
        persisted: false,
        isMemoryFallback: true,
        fallbackReason: this._fallbackReason,
        blockedReason: 'primary_read_unverified',
        recoveredFromFallback: false,
        backupPersistedOnRetry: false,
      };
    }

    let backupPersistedOnRetry = false;
    if (this._unbackedCorruptRaw !== null) {
      try {
        backend.setItem(this._corruptBackupKey, this._unbackedCorruptRaw);
        this._unbackedCorruptRaw = null;
        backupPersistedOnRetry = true;
      } catch (err) {
        this._recordWriteFailure(classifyStorageError(err));
        this._memorySave = cloned;
        this._hasUnsavedMemory = true;
        return {
          ok: true,
          persisted: false,
          isMemoryFallback: true,
          fallbackReason: this._fallbackReason,
          blockedReason: 'corrupt_backup_pending',
          recoveredFromFallback: false,
          backupPersistedOnRetry: false,
        };
      }
    }

    try {
      backend.setItem(this._storageKey, serialized.raw);
    } catch (err) {
      this._recordWriteFailure(classifyStorageError(err));
      this._memorySave = cloned;
      this._hasUnsavedMemory = true;
      return {
        ok: true,
        persisted: false,
        isMemoryFallback: true,
        fallbackReason: this._fallbackReason,
        blockedReason: null,
        recoveredFromFallback: false,
        backupPersistedOnRetry,
      };
    }

    const wasFallback = this._fallbackReason !== null;
    this._fallbackReason = null;
    this._memorySave = cloned;
    this._hasUnsavedMemory = false;
    return {
      ok: true,
      persisted: true,
      isMemoryFallback: false,
      fallbackReason: null,
      blockedReason: null,
      recoveredFromFallback: wasFallback,
      backupPersistedOnRetry,
    };
  }

  /** 손상 원본 백업이 영구 저장된 경우에만 기본 키 초기화를 시도한다(D4-1). */
  private _handleCorruptRaw(rawText: string, errorCode: SaveErrorCode): StorageLoadResult {
    const initial = createInitialSaveData();
    const backend = this._backend;
    if (!backend) {
      this._memorySave = cloneSaveData(initial);
      this._hasUnsavedMemory = true;
      return this._okLoadResult('corrupt_reset', initial, [], errorCode, false, false);
    }

    try {
      backend.setItem(this._corruptBackupKey, rawText);
    } catch (err) {
      // 백업 쓰기가 실패하면 원본 보존을 위해 기본 키를 덮어쓰지 않고 _unbackedCorruptRaw에 보관한다.
      this._unbackedCorruptRaw = rawText;
      this._recordWriteFailure(classifyStorageError(err));
      this._memorySave = cloneSaveData(initial);
      this._hasUnsavedMemory = true;
      return this._okLoadResult('corrupt_reset', initial, [], errorCode, false, false);
    }

    this._unbackedCorruptRaw = null;
    const serialized = serializeSaveData(initial, this._maxBytes);
    if (!serialized.ok) {
      this._recordWriteFailure('storage_error');
      this._memorySave = cloneSaveData(initial);
      this._hasUnsavedMemory = true;
      return this._okLoadResult('corrupt_reset', initial, [], errorCode, true, false);
    }

    try {
      backend.setItem(this._storageKey, serialized.raw);
    } catch (err) {
      // 백업은 성공했으나 기본 키 초기화만 실패하면 다음 load()가 손상 원본을 재처리하지 않도록 메모리 우선 상태를 켠다.
      this._recordWriteFailure(classifyStorageError(err));
      this._memorySave = cloneSaveData(initial);
      this._hasUnsavedMemory = true;
      return this._okLoadResult('corrupt_reset', initial, [], errorCode, true, false);
    }

    this._fallbackReason = null;
    this._hasUnsavedMemory = false;
    this._memorySave = cloneSaveData(initial);
    return this._okLoadResult('corrupt_reset', initial, [], errorCode, true, true);
  }

  /** 일시 탐색 실패 상태라면 기본 저장소를 재탐색한다(I1). */
  private _tryEnsureBackend(): IStorageBackend | null {
    if (this._backend !== null) return this._backend;
    if (!this._autoResolveBackend || this._permanentFallback) return null;

    const resolved = resolveDefaultStorage();
    if (resolved.backend !== null) {
      this._backend = resolved.backend;
      return resolved.backend;
    }
    if (resolved.fallbackReason === 'security_error' || resolved.fallbackReason === 'unavailable') {
      this._enterPermanentFallback(resolved.fallbackReason);
    } else if (resolved.fallbackReason !== null) {
      this._fallbackReason = resolved.fallbackReason;
      this._primaryReadUnverified = true;
    }
    return null;
  }

  /** 보안 차단·저장소 부재를 세션 종료까지 고정한다. */
  private _enterPermanentFallback(reason: StorageFallbackReason): void {
    this._fallbackReason = reason;
    this._permanentFallback = true;
  }

  /** 쓰기·읽기 오류를 폴백 상태로 반영하고 security_error는 영구 고정한다. */
  private _recordWriteFailure(reason: Exclude<StorageFallbackReason, 'unavailable'>): void {
    this._fallbackReason = reason;
    if (reason === 'security_error') {
      this._permanentFallback = true;
    }
  }

  /** load() 성공 응답에 방어 복사본과 현재 폴백 상태를 일관되게 채워 반환한다. */
  private _okLoadResult(
    status: 'loaded' | 'initialized' | 'corrupt_reset' | 'memory_cached' | 'memory_fallback',
    save: SaveDataV1,
    warnings: ISaveWarning[],
    corruptErrorCode: SaveErrorCode | null,
    backupSaved: boolean,
    primaryResetPersisted: boolean,
  ): StorageLoadResult {
    return {
      ok: true,
      status,
      save: cloneSaveData(save),
      warnings: warnings.slice(),
      corruptErrorCode,
      backupSaved,
      primaryResetPersisted,
      isMemoryFallback: this._fallbackReason !== null,
      fallbackReason: this._fallbackReason,
    };
  }
}
