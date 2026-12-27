// 브라우저 스토리지(localStorage) 안전 폴백·손상 원본 백업·원본 보호 3가드 상태 머신.
// cc 의존 없이 동작하며, SaveLogic의 직렬화·파싱 계약을 재사용한다.
// 1) D3: quota_exceeded·일시 오류는 후속 save() 재시도로 자동 회복, security_error·unavailable은 세션 고정
// 2) D4: 미백업 손상 원본 보호, 최초 읽기 미확인 시 덮어쓰기 차단, 미영속 메모리 변경 시 load() 메모리 우선
// 3) D5: catalog_not_ready는 손상과 분리해 백업·초기화를 절대 실행하지 않는다
// 4) D6: serializeSaveData/복사 실패 시 메모리·영구 저장본·폴백 상태를 변경하지 않는다

import type { SaveDataV1 } from '../../data/GameTypes';
import {
  cloneSaveData,
  createInitialSaveData,
  type ISaveValidationCatalog,
  type ISaveWarning,
  MAX_IMPORT_BYTES,
  parseSaveData,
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

/** 직렬화 거부 오류 코드 */
export type StorageSerializeErrorCode =
  | 'size_limit_exceeded'
  | 'serialization_error'
  | 'json_depth_exceeded'
  | 'prototype_pollution';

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

/**
 * 스토리지 예외 객체를 보안 차단·용량 부족·일반 오류로 분류한다.
 * null·원시값 예외가 들어와도 추가 예외를 던지지 않는다.
 */
export function classifyStorageError(
  error: unknown,
): Exclude<StorageFallbackReason, 'unavailable'> {
  if (typeof error === 'object' && error !== null) {
    const err = error as { name?: unknown; code?: unknown };
    if (err.name === 'SecurityError' || err.code === 18) {
      return 'security_error';
    }
    if (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.name === 'QUOTA_EXCEEDED_ERR' ||
      err.code === 22 ||
      err.code === 1014
    ) {
      return 'quota_exceeded';
    }
  }
  return 'storage_error';
}

/**
 * 호스트 전역의 `localStorage`를 예외 안전하게 탐색해 최소 래퍼로 감싼다.
 * 크로스-오리진 iframe·사생활 보호 모드에서 getter 접근 자체가 던지는 SecurityError를 포착하며,
 * 메서드 분리 호출 시 Illegal invocation이 나지 않도록 원래 객체 수신자를 유지한다.
 */
export function resolveDefaultStorage(): IResolvedStorage {
  if (typeof globalThis === 'undefined') {
    return { backend: null, fallbackReason: 'unavailable' };
  }

  let rawStorage: unknown;
  try {
    rawStorage = (globalThis as { localStorage?: unknown }).localStorage;
  } catch (err) {
    return { backend: null, fallbackReason: classifyStorageError(err) };
  }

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
}

/**
 * SaveDataV1을 영구 스토리지와 인메모리 폴백 사이에서 안전하게 읽고 쓰는 어댑터.
 * 모든 입출력은 방어 복사로 격리하며, D3·D4·D5·D6 원본 보호 불변식을 강제한다.
 */
export class StorageAdapter {
  private readonly _backend: IStorageBackend | null;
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
      if (resolved.fallbackReason !== null) {
        this._enterPermanentFallback(resolved.fallbackReason);
      }
    } else if (options.backend === null) {
      this._backend = null;
      this._enterPermanentFallback('unavailable');
    } else {
      this._backend = options.backend;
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
   * 세이브를 불러온다. 카탈로그가 미준비 상태면 스토리지 읽기·백업·초기화를 전혀 실행하지 않는다(D5).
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
    if (this._backend === null || this._permanentFallback) {
      if (this._memorySave !== null) {
        return this._okLoadResult('memory_cached', this._memorySave, [], null, false, false);
      }
      const initial = createInitialSaveData();
      this._memorySave = cloneSaveData(initial);
      return this._okLoadResult('memory_fallback', initial, [], null, false, false);
    }

    let raw: unknown;
    try {
      raw = this._backend.getItem(this._storageKey);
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

    this._primaryReadUnverified = false;

    if (raw === null || raw === undefined) {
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

    // D5 이중 방어: 카탈로그 콜백 예외 등으로 parseSaveData가 미준비 오류를 반환하면 손상 처리를 하지 않는다.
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
    // D6: 영구 저장소나 메모리 사본을 건드리기 전에 직렬화 가능 여부와 크기·깊이·오염 키를 먼저 확인한다.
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

    let cloned: SaveDataV1;
    try {
      cloned = cloneSaveData(data);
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

    if (this._backend === null || this._permanentFallback) {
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
        this._backend.setItem(this._corruptBackupKey, this._unbackedCorruptRaw);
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
      this._backend.setItem(this._storageKey, serialized.raw);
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
