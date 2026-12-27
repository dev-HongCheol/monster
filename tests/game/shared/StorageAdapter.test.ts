import { afterEach, describe, expect, it } from 'vitest';
import type { ItemInstance, SaveDataV1 } from '../../../game/assets/scripts/data/GameTypes';
import {
  createInitialSaveData,
  type ISaveValidationCatalog,
  MAX_IMPORT_BYTES,
  MAX_JSON_DEPTH,
} from '../../../game/assets/scripts/logic/shared/SaveLogic';
import {
  classifyStorageError,
  type IStorageBackend,
  resolveDefaultStorage,
  SAVE_CORRUPT_BACKUP_KEY,
  SAVE_STORAGE_KEY,
  StorageAdapter,
} from '../../../game/assets/scripts/logic/shared/StorageAdapter';

function makeCatalog(overrides: Partial<ISaveValidationCatalog> = {}): ISaveValidationCatalog {
  return {
    spells: {
      fire_bolt: {
        memorizeCost: 2,
        allowedSubUpgrades: ['damage', 'cooldown'],
      },
    },
    items: {
      oak_staff: { itemKind: 'equipment', gearSlot: 'staff' },
    },
    enemyIds: ['dalgyal', 'imugi'],
    bosses: {
      imugi: {
        zoneId: 1,
        minTrackIndex: 10,
        dropRolls: 1,
        dropPoolItemIds: ['oak_staff'],
      },
    },
    zoneBossIds: { '1': 'imugi' },
    checkpointTrackIndices: [0, 5],
    isUnlockPairValid: (trackIndex, zone) => {
      if (trackIndex < 0 || zone < 1) return false;
      if (trackIndex >= 10) return zone === 2;
      return zone === 1;
    },
    ...overrides,
  };
}

function makeUnreadyCatalog(): ISaveValidationCatalog {
  return makeCatalog({ spells: {} });
}

function makeSave(sp: number, overrides: Partial<SaveDataV1> = {}): SaveDataV1 {
  return {
    ...createInitialSaveData(),
    sp,
    ...overrides,
  };
}

function makeError(name: string, code?: number): Error & { code?: number } {
  const err = new Error(name) as Error & { code?: number };
  err.name = name;
  if (code !== undefined) err.code = code;
  return err;
}

interface IMemoryBackendState {
  store: Map<string, string>;
  getCalls: string[];
  setCalls: Array<{ key: string; value: string }>;
  onGet?: (key: string, store: Map<string, string>) => string | null;
  onSet?: (key: string, value: string, store: Map<string, string>) => void;
  backend: IStorageBackend;
}

function createMemoryBackend(initial: Record<string, string> = {}): IMemoryBackendState {
  const store = new Map<string, string>(Object.entries(initial));
  const state: IMemoryBackendState = {
    store,
    getCalls: [],
    setCalls: [],
    backend: {
      getItem: (key) => {
        state.getCalls.push(key);
        if (state.onGet) return state.onGet(key, store);
        return store.has(key) ? (store.get(key) ?? null) : null;
      },
      setItem: (key, value) => {
        state.setCalls.push({ key, value });
        if (state.onSet) {
          state.onSet(key, value, store);
          return;
        }
        store.set(key, value);
      },
    },
  };
  return state;
}

function clearCallLogs(mem: IMemoryBackendState): void {
  mem.getCalls.length = 0;
  mem.setCalls.length = 0;
}

const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

afterEach(() => {
  if (originalLocalStorageDescriptor) {
    Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

describe('StorageAdapter 기본 로드·저장·방어 복사·생성자 가드', () => {
  it('빈 저장소 최초 load는 initialized를 반환하고 불필요한 영구 쓰기를 하지 않는다', () => {
    const mem = createMemoryBackend();
    const adapter = new StorageAdapter({ backend: mem.backend });

    const res = adapter.load(makeCatalog());

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe('initialized');
    expect(res.save).toEqual(createInitialSaveData());
    expect(res.warnings).toEqual([]);
    expect(res.isMemoryFallback).toBe(false);
    expect(res.fallbackReason).toBeNull();
    expect(mem.getCalls).toEqual([SAVE_STORAGE_KEY]);
    expect(mem.setCalls).toEqual([]);
  });

  it('save → load 왕복과 반환/입력 객체 방어 복사를 보장한다', () => {
    const mem = createMemoryBackend();
    const adapter = new StorageAdapter({ backend: mem.backend });
    const catalog = makeCatalog();
    const input = makeSave(350);

    const saveRes = adapter.save(input);
    input.sp = 9999;

    expect(saveRes).toEqual({
      ok: true,
      persisted: true,
      isMemoryFallback: false,
      fallbackReason: null,
      blockedReason: null,
      recoveredFromFallback: false,
      backupPersistedOnRetry: false,
    });

    const memCopy = adapter.getMemorySave();
    expect(memCopy?.sp).toBe(350);
    if (memCopy) memCopy.sp = 1111;

    const loaded = adapter.load(catalog);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.status).toBe('loaded');
    expect(loaded.save.sp).toBe(350);
    loaded.save.sp = 2222;
    expect(adapter.getMemorySave()?.sp).toBe(350);
  });

  it('미격파 구역 압축 보정 경고(unmet_boss_compression_reset)는 손상으로 보지 않고 백업을 건드리지 않는다', () => {
    const raw = JSON.stringify(
      makeSave(50, {
        codex: {
          checkpointTrackIndex: 0,
          zoneCompressionLevels: { '1': 2 },
          enemyWeightLv: {},
          enemySpDropLv: {},
        },
      }),
    );
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: raw });
    const adapter = new StorageAdapter({ backend: mem.backend });

    const res = adapter.load(makeCatalog());

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe('loaded');
    expect(res.save.codex.zoneCompressionLevels['1']).toBe(0);
    expect(res.warnings).toEqual([{ code: 'unmet_boss_compression_reset', zoneId: '1' }]);
    expect(mem.store.has(SAVE_CORRUPT_BACKUP_KEY)).toBe(false);
    expect(mem.setCalls).toEqual([]);
  });

  it.each([
    ['동일한 저장 키와 백업 키', { storageKey: 'same', corruptBackupKey: 'same' }],
    ['빈 기본 저장 키', { storageKey: '' }],
    ['빈 백업 키', { corruptBackupKey: '   ' }],
    ['0 바이트 상한', { maxBytes: 0 }],
    ['음수 바이트 상한', { maxBytes: -10 }],
    ['소수 바이트 상한', { maxBytes: 128.5 }],
  ])('잘못된 생성자 옵션(%s)을 거부한다', (_label, options) => {
    expect(() => new StorageAdapter({ backend: null, ...options })).toThrow();
  });
});

describe('classifyStorageError 및 resolveDefaultStorage', () => {
  it.each([
    ['SecurityError name', makeError('SecurityError'), 'security_error'],
    ['SecurityError code 18', makeError('Other', 18), 'security_error'],
    ['QuotaExceededError name', makeError('QuotaExceededError'), 'quota_exceeded'],
    ['Firefox quota name', makeError('NS_ERROR_DOM_QUOTA_REACHED'), 'quota_exceeded'],
    ['Legacy quota name', makeError('QUOTA_EXCEEDED_ERR'), 'quota_exceeded'],
    ['Quota code 22', makeError('Other', 22), 'quota_exceeded'],
    ['Quota code 1014', makeError('Other', 1014), 'quota_exceeded'],
    ['일반 Error', new Error('disk offline'), 'storage_error'],
    ['원시 문자열 예외', 'boom', 'storage_error'],
    ['null 예외', null, 'storage_error'],
  ])('%s를 %s로 분류한다', (_label, err, expected) => {
    expect(classifyStorageError(err)).toBe(expected);
  });

  it('globalThis.localStorage getter가 SecurityError를 던지면 크래시 없이 영구 보안 폴백을 반환한다', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw makeError('SecurityError');
      },
    });

    const resolved = resolveDefaultStorage();
    expect(resolved.backend).toBeNull();
    expect(resolved.fallbackReason).toBe('security_error');

    const adapter = new StorageAdapter();
    expect(adapter.getStatus().isMemoryFallback).toBe(true);
    expect(adapter.getStatus().isPermanentFallback).toBe(true);
    expect(adapter.getStatus().fallbackReason).toBe('security_error');
  });

  it('globalThis.localStorage가 없거나 필수 메서드가 없으면 unavailable로 폴백한다', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: undefined,
    });
    expect(resolveDefaultStorage()).toEqual({ backend: null, fallbackReason: 'unavailable' });

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => null },
    });
    expect(resolveDefaultStorage()).toEqual({ backend: null, fallbackReason: 'unavailable' });
  });

  it('resolveDefaultStorage 래퍼는 원래 localStorage 객체를 this 수신자로 유지해 호출한다', () => {
    const inner = {
      _data: new Map<string, string>(),
      getItem(this: { _data: Map<string, string> }, key: string) {
        return this._data.get(key) ?? null;
      },
      setItem(this: { _data: Map<string, string> }, key: string, value: string) {
        this._data.set(key, value);
      },
    };
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: inner,
    });

    const resolved = resolveDefaultStorage();
    expect(resolved.fallbackReason).toBeNull();
    expect(resolved.backend).not.toBeNull();
    resolved.backend?.setItem('k', 'v');
    expect(resolved.backend?.getItem('k')).toBe('v');
  });

  it('I2: localStorage.getItem 접근자 예외와 예외 객체 name 접근자 예외가 외부로 전파되지 않는다', () => {
    const hostileStorage = {};
    Object.defineProperty(hostileStorage, 'getItem', {
      configurable: true,
      get() {
        throw makeError('SecurityError');
      },
    });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: hostileStorage,
    });

    const adapterFromHostile = new StorageAdapter();
    expect(adapterFromHostile.getStatus().isPermanentFallback).toBe(true);
    expect(adapterFromHostile.getStatus().fallbackReason).toBe('security_error');

    const hostileError = {};
    Object.defineProperty(hostileError, 'name', {
      get() {
        throw new Error('name getter boom');
      },
    });
    expect(classifyStorageError(hostileError)).toBe('storage_error');

    const mem = createMemoryBackend();
    mem.onGet = () => {
      throw hostileError;
    };
    const adapter = new StorageAdapter({ backend: mem.backend });
    const res = adapter.load(makeCatalog());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe('memory_fallback');
    expect(res.fallbackReason).toBe('storage_error');
  });
});

describe('D3 폴백 자동 회복 및 영구 고정 정책', () => {
  it.each([
    ['quota_exceeded', makeError('QuotaExceededError')],
    ['storage_error', new Error('temporary getter failure')],
  ])('I1: 생성 시 localStorage getter가 일시 오류(%s)를 던져도 후속 load 재탐색으로 회복된다', (expectedReason, err) => {
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: JSON.stringify(makeSave(777)) });
    let failGetterOnce = true;
    let getterCalls = 0;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        getterCalls += 1;
        if (failGetterOnce) {
          failGetterOnce = false;
          throw err;
        }
        return mem.backend;
      },
    });

    const adapter = new StorageAdapter();
    expect(adapter.getStatus()).toMatchObject({
      isMemoryFallback: true,
      fallbackReason: expectedReason,
      isPermanentFallback: false,
      isPrimaryReadUnverified: true,
    });

    // 원본 확인 전에는 save()가 영구 기본 키를 덮어쓰지 못한다.
    const blockedSave = adapter.save(makeSave(1));
    expect(blockedSave).toMatchObject({
      ok: true,
      persisted: false,
      blockedReason: 'primary_read_unverified',
    });
    expect(getterCalls).toBe(2);
    expect(mem.setCalls).toEqual([]);

    // 아직 save가 메모리를 수정해 _hasUnsavedMemory=true이므로 별도 인스턴스로 load 회복 경로 검증
    let failAgain = true;
    const recoverMem = createMemoryBackend({ [SAVE_STORAGE_KEY]: JSON.stringify(makeSave(888)) });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        if (failAgain) {
          failAgain = false;
          throw err;
        }
        return recoverMem.backend;
      },
    });
    const recoverAdapter = new StorageAdapter();
    const recoveredLoad = recoverAdapter.load(makeCatalog());
    expect(recoveredLoad.ok).toBe(true);
    if (!recoveredLoad.ok) return;
    expect(recoveredLoad.status).toBe('loaded');
    expect(recoveredLoad.save.sp).toBe(888);
    expect(recoveredLoad.isMemoryFallback).toBe(false);
    expect(recoverAdapter.getStatus().isPrimaryReadUnverified).toBe(false);
  });
  it.each([
    ['quota_exceeded', makeError('QuotaExceededError')],
    ['storage_error', new Error('temporary io failure')],
  ])('%s로 폴백한 뒤 후속 save 성공 시 폴백이 자동 해제된다', (expectedReason, err) => {
    const mem = createMemoryBackend();
    let failOnce = true;
    mem.onSet = (key, value, store) => {
      if (failOnce) {
        failOnce = false;
        throw err;
      }
      store.set(key, value);
    };
    const adapter = new StorageAdapter({ backend: mem.backend });

    const first = adapter.save(makeSave(100));
    expect(first).toMatchObject({
      ok: true,
      persisted: false,
      isMemoryFallback: true,
      fallbackReason: expectedReason,
      blockedReason: null,
      recoveredFromFallback: false,
    });
    expect(adapter.getStatus().isPermanentFallback).toBe(false);

    const second = adapter.save(makeSave(200));
    expect(second).toMatchObject({
      ok: true,
      persisted: true,
      isMemoryFallback: false,
      fallbackReason: null,
      blockedReason: null,
      recoveredFromFallback: true,
    });
    expect(adapter.getStatus().hasUnsavedMemory).toBe(false);
    expect(JSON.parse(mem.store.get(SAVE_STORAGE_KEY) ?? '{}').sp).toBe(200);
  });

  it('security_error는 세션 종료까지 영구 고정되고 이후 백엔드를 다시 호출하지 않는다', () => {
    const mem = createMemoryBackend();
    mem.onSet = () => {
      throw makeError('SecurityError');
    };
    const adapter = new StorageAdapter({ backend: mem.backend });
    const catalog = makeCatalog();

    const first = adapter.save(makeSave(10));
    expect(first).toMatchObject({
      ok: true,
      persisted: false,
      isMemoryFallback: true,
      fallbackReason: 'security_error',
    });
    expect(adapter.getStatus().isPermanentFallback).toBe(true);

    clearCallLogs(mem);
    const second = adapter.save(makeSave(20));
    expect(second).toMatchObject({
      ok: true,
      persisted: false,
      isMemoryFallback: true,
      fallbackReason: 'security_error',
      blockedReason: 'permanent_fallback',
    });
    const loaded = adapter.load(catalog);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.status).toBe('memory_cached');
    expect(loaded.save.sp).toBe(20);
    expect(mem.getCalls).toEqual([]);
    expect(mem.setCalls).toEqual([]);
  });

  it('backend: null(unavailable)은 세션 고정으로 동작한다', () => {
    const adapter = new StorageAdapter({ backend: null });
    const catalog = makeCatalog();

    const initLoad = adapter.load(catalog);
    expect(initLoad.ok).toBe(true);
    if (!initLoad.ok) return;
    expect(initLoad.status).toBe('memory_fallback');
    expect(initLoad.fallbackReason).toBe('unavailable');

    const saved = adapter.save(makeSave(77));
    expect(saved).toMatchObject({
      ok: true,
      persisted: false,
      isMemoryFallback: true,
      fallbackReason: 'unavailable',
      blockedReason: 'permanent_fallback',
    });

    const cachedLoad = adapter.load(catalog);
    expect(cachedLoad.ok).toBe(true);
    if (!cachedLoad.ok) return;
    expect(cachedLoad.status).toBe('memory_cached');
    expect(cachedLoad.save.sp).toBe(77);
  });

  it('quota_exceeded 재시도 중 security_error가 발생하면 즉시 영구 고정된다', () => {
    const mem = createMemoryBackend();
    let step = 0;
    mem.onSet = () => {
      step += 1;
      throw step === 1 ? makeError('QuotaExceededError') : makeError('SecurityError');
    };
    const adapter = new StorageAdapter({ backend: mem.backend });

    expect(adapter.save(makeSave(10))).toMatchObject({
      ok: true,
      fallbackReason: 'quota_exceeded',
    });
    expect(adapter.getStatus().isPermanentFallback).toBe(false);

    expect(adapter.save(makeSave(20))).toMatchObject({
      ok: true,
      fallbackReason: 'security_error',
    });
    expect(adapter.getStatus().isPermanentFallback).toBe(true);

    clearCallLogs(mem);
    expect(adapter.save(makeSave(30))).toMatchObject({
      ok: true,
      blockedReason: 'permanent_fallback',
    });
    expect(mem.setCalls).toEqual([]);
  });
});

describe('D4 원본 보호 3가드 조합', () => {
  it.each([
    ['구문 오류 JSON', '{broken', 'invalid_json'],
    [
      '중복 uid 손상',
      JSON.stringify(
        makeSave(10, {
          equippedGear: {
            ...createInitialSaveData().equippedGear,
            staff: { uid: 'dup-1', itemId: 'oak_staff', itemKind: 'equipment' },
          },
          itemInventory: [{ uid: 'dup-1', itemId: 'oak_staff', itemKind: 'equipment' }],
        }),
      ),
      'duplicate_uid',
    ],
    ['64KiB 초과 문자열', `{"pad":"${'a'.repeat(MAX_IMPORT_BYTES)}"}`, 'size_limit_exceeded'],
    ['__proto__ 오염 키', '{"__proto__":{"polluted":true}}', 'prototype_pollution'],
  ])('D4-1: 손상 원본(%s) 백업·기본 키 초기화가 모두 성공하면 corrupt_reset으로 복구된다', (_label, corruptRaw, expectedCode) => {
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: corruptRaw });
    const adapter = new StorageAdapter({ backend: mem.backend });

    const res = adapter.load(makeCatalog());

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe('corrupt_reset');
    expect(res.corruptErrorCode).toBe(expectedCode);
    expect(res.backupSaved).toBe(true);
    expect(res.primaryResetPersisted).toBe(true);
    expect(res.isMemoryFallback).toBe(false);
    expect(mem.store.get(SAVE_CORRUPT_BACKUP_KEY)).toBe(corruptRaw);
    expect(JSON.parse(mem.store.get(SAVE_STORAGE_KEY) ?? '{}')).toEqual(createInitialSaveData());
    expect(mem.setCalls.map((c) => c.key)).toEqual([SAVE_CORRUPT_BACKUP_KEY, SAVE_STORAGE_KEY]);
  });

  it('D4-1: 백업은 성공했으나 기본 키 초기화만 실패하면 다음 load는 손상본을 재처리하지 않고 save는 기본 키만 재시도한다', () => {
    const corruptRaw = '{bad-json';
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: corruptRaw });
    let failPrimaryOnce = true;
    mem.onSet = (key, value, store) => {
      if (key === SAVE_STORAGE_KEY && failPrimaryOnce) {
        failPrimaryOnce = false;
        throw makeError('QuotaExceededError');
      }
      store.set(key, value);
    };
    const adapter = new StorageAdapter({ backend: mem.backend });
    const catalog = makeCatalog();

    const firstLoad = adapter.load(catalog);
    expect(firstLoad.ok).toBe(true);
    if (!firstLoad.ok) return;
    expect(firstLoad.status).toBe('corrupt_reset');
    expect(firstLoad.backupSaved).toBe(true);
    expect(firstLoad.primaryResetPersisted).toBe(false);
    expect(adapter.getStatus().hasPendingCorruptBackup).toBe(false);
    expect(adapter.getStatus().hasUnsavedMemory).toBe(true);
    expect(mem.store.get(SAVE_CORRUPT_BACKUP_KEY)).toBe(corruptRaw);
    expect(mem.store.get(SAVE_STORAGE_KEY)).toBe(corruptRaw);

    clearCallLogs(mem);
    const secondLoad = adapter.load(catalog);
    expect(secondLoad.ok).toBe(true);
    if (!secondLoad.ok) return;
    expect(secondLoad.status).toBe('memory_cached');
    expect(mem.getCalls).toEqual([]);
    expect(mem.setCalls).toEqual([]);

    const saved = adapter.save(makeSave(42));
    expect(saved).toEqual({
      ok: true,
      persisted: true,
      isMemoryFallback: false,
      fallbackReason: null,
      blockedReason: null,
      recoveredFromFallback: true,
      backupPersistedOnRetry: false,
    });
    expect(mem.setCalls.map((c) => c.key)).toEqual([SAVE_STORAGE_KEY]);
    expect(JSON.parse(mem.store.get(SAVE_STORAGE_KEY) ?? '{}').sp).toBe(42);
  });

  it('D4-1: 손상 원본 백업 실패 시 기본 키 덮어쓰기를 차단하고, 백업 재시도 성공 후에만 기본 키를 기록한다', () => {
    const corruptRaw = '{corrupt-original';
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: corruptRaw });
    let failBackupAttempts = 2;
    mem.onSet = (key, value, store) => {
      if (key === SAVE_CORRUPT_BACKUP_KEY && failBackupAttempts > 0) {
        failBackupAttempts -= 1;
        throw makeError('QuotaExceededError');
      }
      store.set(key, value);
    };
    const adapter = new StorageAdapter({ backend: mem.backend });

    const loadRes = adapter.load(makeCatalog());
    expect(loadRes.ok).toBe(true);
    if (!loadRes.ok) return;
    expect(loadRes.status).toBe('corrupt_reset');
    expect(loadRes.backupSaved).toBe(false);
    expect(loadRes.primaryResetPersisted).toBe(false);
    expect(adapter.getStatus().hasPendingCorruptBackup).toBe(true);
    expect(mem.setCalls.map((c) => c.key)).toEqual([SAVE_CORRUPT_BACKUP_KEY]);
    expect(mem.store.get(SAVE_STORAGE_KEY)).toBe(corruptRaw);

    clearCallLogs(mem);
    const blockedSave = adapter.save(makeSave(15));
    expect(blockedSave).toMatchObject({
      ok: true,
      persisted: false,
      isMemoryFallback: true,
      fallbackReason: 'quota_exceeded',
      blockedReason: 'corrupt_backup_pending',
      backupPersistedOnRetry: false,
    });
    expect(mem.setCalls.map((c) => c.key)).toEqual([SAVE_CORRUPT_BACKUP_KEY]);
    expect(mem.store.get(SAVE_STORAGE_KEY)).toBe(corruptRaw);

    clearCallLogs(mem);
    const recoveredSave = adapter.save(makeSave(30));
    expect(recoveredSave).toEqual({
      ok: true,
      persisted: true,
      isMemoryFallback: false,
      fallbackReason: null,
      blockedReason: null,
      recoveredFromFallback: true,
      backupPersistedOnRetry: true,
    });
    expect(mem.setCalls.map((c) => c.key)).toEqual([SAVE_CORRUPT_BACKUP_KEY, SAVE_STORAGE_KEY]);
    expect(mem.store.get(SAVE_CORRUPT_BACKUP_KEY)).toBe(corruptRaw);
    expect(JSON.parse(mem.store.get(SAVE_STORAGE_KEY) ?? '{}').sp).toBe(30);
    expect(adapter.getStatus().hasPendingCorruptBackup).toBe(false);
  });

  it('M1: 백업 재시도는 성공했으나 기본 키 쓰기가 실패하면 backupPersistedOnRetry를 보고하고 다음 save는 기본 키만 기록한다', () => {
    const corruptRaw = '{corrupt-retry';
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: corruptRaw });
    let failBackupAttempts = 1;
    let failPrimaryAttempts = 1;
    mem.onSet = (key, value, store) => {
      if (key === SAVE_CORRUPT_BACKUP_KEY && failBackupAttempts > 0) {
        failBackupAttempts -= 1;
        throw makeError('QuotaExceededError');
      }
      if (key === SAVE_STORAGE_KEY && failPrimaryAttempts > 0) {
        failPrimaryAttempts -= 1;
        throw makeError('QuotaExceededError');
      }
      store.set(key, value);
    };
    const adapter = new StorageAdapter({ backend: mem.backend });

    const loadRes = adapter.load(makeCatalog());
    expect(loadRes).toMatchObject({ ok: true, backupSaved: false, primaryResetPersisted: false });

    clearCallLogs(mem);
    const partialRetry = adapter.save(makeSave(11));
    expect(partialRetry).toEqual({
      ok: true,
      persisted: false,
      isMemoryFallback: true,
      fallbackReason: 'quota_exceeded',
      blockedReason: null,
      recoveredFromFallback: false,
      backupPersistedOnRetry: true,
    });
    expect(mem.setCalls.map((c) => c.key)).toEqual([SAVE_CORRUPT_BACKUP_KEY, SAVE_STORAGE_KEY]);
    expect(adapter.getStatus().hasPendingCorruptBackup).toBe(false);

    clearCallLogs(mem);
    const finalSave = adapter.save(makeSave(22));
    expect(finalSave).toEqual({
      ok: true,
      persisted: true,
      isMemoryFallback: false,
      fallbackReason: null,
      blockedReason: null,
      recoveredFromFallback: true,
      backupPersistedOnRetry: false,
    });
    expect(mem.setCalls.map((c) => c.key)).toEqual([SAVE_STORAGE_KEY]);
    expect(JSON.parse(mem.store.get(SAVE_STORAGE_KEY) ?? '{}').sp).toBe(22);
  });

  it('D4-2: 최초 getItem 예외 미확인 상태에서는 save의 기본 키 덮어쓰기를 막고, save 전 load 재시도 성공 시 기존 원본을 복구한다', () => {
    const existingRaw = JSON.stringify(makeSave(500));
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: existingRaw });
    let failGetOnce = true;
    mem.onGet = (key, store) => {
      if (failGetOnce) {
        failGetOnce = false;
        throw new Error('temporary read error');
      }
      return store.get(key) ?? null;
    };
    const catalog = makeCatalog();

    // 케이스 A: save 전 load 재시도로 정상 원본 복구
    const recoverAdapter = new StorageAdapter({ backend: mem.backend });
    const failedLoad = recoverAdapter.load(catalog);
    expect(failedLoad.ok).toBe(true);
    if (!failedLoad.ok) return;
    expect(failedLoad.status).toBe('memory_fallback');
    expect(recoverAdapter.getStatus().isPrimaryReadUnverified).toBe(true);
    expect(recoverAdapter.getStatus().hasUnsavedMemory).toBe(false);

    const recoveredLoad = recoverAdapter.load(catalog);
    expect(recoveredLoad.ok).toBe(true);
    if (!recoveredLoad.ok) return;
    expect(recoveredLoad.status).toBe('loaded');
    expect(recoveredLoad.save.sp).toBe(500);
    expect(recoverAdapter.getStatus().isPrimaryReadUnverified).toBe(false);

    // 케이스 B: getItem 예외 지속 시 save가 기존 영구 세이브를 덮어쓰지 않음
    const blockedMem = createMemoryBackend({ [SAVE_STORAGE_KEY]: existingRaw });
    blockedMem.onGet = () => {
      throw new Error('read blocked');
    };
    const blockedAdapter = new StorageAdapter({ backend: blockedMem.backend });
    blockedAdapter.load(catalog);
    clearCallLogs(blockedMem);

    const saveRes = blockedAdapter.save(makeSave(1));
    expect(saveRes).toMatchObject({
      ok: true,
      persisted: false,
      isMemoryFallback: true,
      fallbackReason: 'storage_error',
      blockedReason: 'primary_read_unverified',
    });
    expect(blockedMem.setCalls).toEqual([]);
    expect(JSON.parse(blockedMem.store.get(SAVE_STORAGE_KEY) ?? '{}').sp).toBe(500);
  });

  it('D4-3: 영구 저장 실패로 미영속 메모리 변경이 있으면 load 재호출 시 구본으로 롤백하지 않고 메모리 최신본을 반환한다', () => {
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: JSON.stringify(makeSave(100)) });
    mem.onSet = () => {
      throw makeError('QuotaExceededError');
    };
    const adapter = new StorageAdapter({ backend: mem.backend });
    const catalog = makeCatalog();

    expect(adapter.load(catalog)).toMatchObject({ ok: true, status: 'loaded' });
    expect(adapter.save(makeSave(250))).toMatchObject({ ok: true, persisted: false });
    clearCallLogs(mem);

    const reload = adapter.load(catalog);
    expect(reload.ok).toBe(true);
    if (!reload.ok) return;
    expect(reload.status).toBe('memory_cached');
    expect(reload.save.sp).toBe(250);
    expect(reload.isMemoryFallback).toBe(true);
    expect(mem.getCalls).toEqual([]);
  });
});

describe('D5 catalog_not_ready 비손상 보장 및 D6 직렬화 실패 불변성', () => {
  it.each([
    ['빈 저장소', {}],
    ['정상 저장소', { [SAVE_STORAGE_KEY]: JSON.stringify(makeSave(123)) }],
    ['손상 저장소', { [SAVE_STORAGE_KEY]: '{corrupt' }],
  ])('D5: 미준비 카탈로그로 %s load 시 백업·초기화·읽기·상태 오염 없이 catalog_not_ready를 반환한다', (_label, initial) => {
    const mem = createMemoryBackend(initial);
    const adapter = new StorageAdapter({ backend: mem.backend });

    const res = adapter.load(makeUnreadyCatalog());

    expect(res).toEqual({
      ok: false,
      status: 'catalog_not_ready',
      errorCode: 'catalog_not_ready',
      message: expect.any(String),
      isMemoryFallback: false,
      fallbackReason: null,
    });
    expect(mem.getCalls).toEqual([]);
    expect(mem.setCalls).toEqual([]);
    expect(adapter.getMemorySave()).toBeNull();
    expect(mem.store.has(SAVE_CORRUPT_BACKUP_KEY)).toBe(false);
  });

  it('D5: 카탈로그 콜백이 예외를 던져도 손상 처리·백업·초기화를 실행하지 않는다', () => {
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: JSON.stringify(makeSave(88)) });
    const adapter = new StorageAdapter({ backend: mem.backend });
    const throwingCatalog = makeCatalog({
      isUnlockPairValid: () => {
        throw new Error('catalog crashed');
      },
    });

    const res = adapter.load(throwingCatalog);

    expect(res.ok).toBe(false);
    expect(res.status).toBe('catalog_not_ready');
    expect(mem.setCalls).toEqual([]);
    expect(mem.store.has(SAVE_CORRUPT_BACKUP_KEY)).toBe(false);
  });

  it('C2: 최초 getItem 실패 후 재시도 읽기 성공 뒤 파싱에서 catalog_not_ready가 나도 읽기 보호 상태를 유지한다', () => {
    const existingRaw = JSON.stringify(
      makeSave(500, { highestUnlockedTrackIndex: 5, highestUnlockedZone: 1 }),
    );
    const mem = createMemoryBackend({ [SAVE_STORAGE_KEY]: existingRaw });
    let failGetOnce = true;
    mem.onGet = (key, store) => {
      if (failGetOnce) {
        failGetOnce = false;
        throw new Error('temporary read failure');
      }
      return store.get(key) ?? null;
    };
    const adapter = new StorageAdapter({ backend: mem.backend });

    // 1) 최초 읽기 실패 → _primaryReadUnverified=true, 메모리에 초기본 생성
    const firstLoad = adapter.load(makeCatalog());
    expect(firstLoad.ok).toBe(true);
    if (!firstLoad.ok) return;
    expect(firstLoad.status).toBe('memory_fallback');
    expect(adapter.getStatus().isPrimaryReadUnverified).toBe(true);

    // 2) 재시도 읽기는 성공하지만 트랙 5 검증에서 카탈로그 콜백이 예외 발생
    const partialThrowingCatalog = makeCatalog({
      isUnlockPairValid: (trackIndex, zone) => {
        if (trackIndex === 5) throw new Error('track check crashed');
        return trackIndex >= 0 && zone === 1;
      },
    });
    const secondLoad = adapter.load(partialThrowingCatalog);
    expect(secondLoad.ok).toBe(false);
    expect(secondLoad.status).toBe('catalog_not_ready');
    expect(adapter.getStatus().isPrimaryReadUnverified).toBe(true);

    // 3) 메모리 초기본을 save()해도 기존 정상 저장본(sp: 500)을 덮어쓰지 못한다.
    clearCallLogs(mem);
    const saveRes = adapter.save(makeSave(0));
    expect(saveRes).toMatchObject({
      ok: true,
      persisted: false,
      blockedReason: 'primary_read_unverified',
    });
    expect(mem.setCalls).toEqual([]);
    expect(JSON.parse(mem.store.get(SAVE_STORAGE_KEY) ?? '{}').sp).toBe(500);
  });

  it('C1: 필수 필드 누락·NaN·Infinity·잘못된 구조 세이브 저장을 invalid_schema로 거부하고 기존 상태를 보존한다', () => {
    const mem = createMemoryBackend();
    const adapter = new StorageAdapter({ backend: mem.backend });
    expect(adapter.save(makeSave(321))).toMatchObject({ ok: true, persisted: true });
    clearCallLogs(mem);
    const rawBefore = mem.store.get(SAVE_STORAGE_KEY);

    const missingSp = { ...makeSave(1) } as Record<string, unknown>;
    delete missingSp.sp;
    const missingBodyField = makeSave(1);
    delete (missingBodyField.bodyUpgrades as unknown as Record<string, unknown>).maxHpLv;
    const toJsonMismatch = {
      ...makeSave(1),
      toJSON: () => ({}),
    };

    const invalidCases: Array<[string, unknown]> = [
      ['sp 누락', missingSp],
      ['sp NaN', makeSave(Number.NaN)],
      ['sp Infinity', makeSave(Number.POSITIVE_INFINITY)],
      ['sp 음수', makeSave(-1)],
      ['bodyUpgrades 필드 누락', missingBodyField],
      ['lastCommittedRoundId 비문자열', { ...makeSave(1), lastCommittedRoundId: 123 }],
      [
        'codex.enemyWeightLv NaN',
        makeSave(1, {
          codex: {
            checkpointTrackIndex: 0,
            zoneCompressionLevels: {},
            enemyWeightLv: { dalgyal: Number.NaN },
            enemySpDropLv: {},
          },
        }),
      ],
      ['spellSubLevels 비정수', makeSave(1, { spellSubLevels: { fire_bolt: { damage: 1.5 } } })],
      ['itemInventory 빈 객체', makeSave(1, { itemInventory: [{} as ItemInstance] })],
      [
        '중복 uid',
        makeSave(1, {
          equippedGear: {
            ...createInitialSaveData().equippedGear,
            staff: { uid: 'u1', itemId: 'oak_staff', itemKind: 'equipment' },
          },
          itemInventory: [{ uid: 'u1', itemId: 'oak_staff', itemKind: 'equipment' }],
        }),
      ],
      ['toJSON 불일치 객체', toJsonMismatch],
      [
        '체크포인트 > 해금 트랙 (C3)',
        makeSave(1, {
          highestUnlockedTrackIndex: 0,
          codex: {
            checkpointTrackIndex: 5,
            zoneCompressionLevels: {},
            enemyWeightLv: {},
            enemySpDropLv: {},
          },
        }),
      ],
      ['시작 마법 누락 (C3)', makeSave(1, { unlockedSpellIds: ['ice_missile'] })],
      [
        '미해금 마법 장착 (C3)',
        makeSave(1, { unlockedSpellIds: ['fire_bolt'], equippedSpellIds: ['ice_missile'] }),
      ],
      [
        '장착 마법 슬롯 상한 초과 (C3)',
        makeSave(1, {
          unlockedSpellIds: ['fire_bolt', 's1', 's2', 's3', 's4', 's5', 's6'],
          equippedSpellIds: ['fire_bolt', 's1', 's2', 's3', 's4', 's5', 's6'],
        }),
      ],
      [
        '정산 ID·격파 기록 없는 보스 보상 (C3)',
        makeSave(1, {
          clearedBossIds: [],
          lastCommittedRoundId: null,
          pendingBossDrops: [{ uid: 'drop-1', itemId: 'oak_staff', itemKind: 'equipment' }],
        }),
      ],
    ];

    // I4: 각 실패 케이스 실행 직후 쓰기 0회 및 영구·메모리·폴백 상태 불변을 즉시 검증한다.
    for (const [label, invalidSave] of invalidCases) {
      const res = adapter.save(invalidSave as SaveDataV1);
      expect(res, label).toMatchObject({
        ok: false,
        persisted: false,
        errorCode: 'invalid_schema',
        isMemoryFallback: false,
        fallbackReason: null,
      });
      expect(mem.setCalls, `${label}: setCalls`).toEqual([]);
      expect(mem.store.get(SAVE_STORAGE_KEY), `${label}: stored raw`).toBe(rawBefore);
      expect(adapter.getMemorySave()?.sp, `${label}: memory sp`).toBe(321);
      expect(adapter.getStatus().isMemoryFallback, `${label}: fallback`).toBe(false);
      expect(adapter.getStatus().hasUnsavedMemory, `${label}: unsaved`).toBe(false);
    }
  });

  it('I3: save는 입력 getter를 1회만 읽으며 접근자 예외가 외부로 전파되지 않는다', () => {
    const mem = createMemoryBackend();
    const adapter = new StorageAdapter({ backend: mem.backend });

    // 1차 읽기만 성공하고 2차 읽기에서 예외를 던지는 getter라도 재읽기가 없으므로 정상 저장된다.
    const flakySave = makeSave(1);
    let spReads = 0;
    Object.defineProperty(flakySave, 'sp', {
      enumerable: true,
      get() {
        spReads += 1;
        if (spReads > 1) throw new Error('second read boom');
        return 123;
      },
    });
    expect(adapter.save(flakySave)).toMatchObject({ ok: true, persisted: true });
    expect(spReads).toBe(1);
    expect(JSON.parse(mem.store.get(SAVE_STORAGE_KEY) ?? '{}').sp).toBe(123);

    // 1차 읽기부터 예외를 던지는 getter는 구조화된 실패 결과로 반환하고 기존 저장본을 보존한다.
    clearCallLogs(mem);
    const rawBefore = mem.store.get(SAVE_STORAGE_KEY);
    const throwingSave = makeSave(1);
    Object.defineProperty(throwingSave, 'sp', {
      enumerable: true,
      get() {
        throw new Error('first read boom');
      },
    });
    expect(adapter.save(throwingSave)).toMatchObject({
      ok: false,
      persisted: false,
      errorCode: 'serialization_error',
    });
    expect(mem.setCalls).toEqual([]);
    expect(mem.store.get(SAVE_STORAGE_KEY)).toBe(rawBefore);
    expect(adapter.getMemorySave()?.sp).toBe(123);
    expect(adapter.getStatus().hasUnsavedMemory).toBe(false);
  });

  it('D6: 직렬화 크기 초과·순환 참조·금지 키·깊이 초과 save 실패 시 메모리와 영구 저장본·폴백 상태가 불변이다', () => {
    const initialSave = makeSave(321);
    const mem = createMemoryBackend();
    const adapter = new StorageAdapter({ backend: mem.backend });
    expect(adapter.save(initialSave)).toMatchObject({ ok: true, persisted: true });
    clearCallLogs(mem);
    const rawBefore = mem.store.get(SAVE_STORAGE_KEY);

    // 1) 64KiB 초과
    const oversized = makeSave(999, {
      lastCommittedRoundId: 'r'.repeat(MAX_IMPORT_BYTES),
    });
    const overRes = adapter.save(oversized);
    expect(overRes).toMatchObject({
      ok: false,
      persisted: false,
      errorCode: 'size_limit_exceeded',
      isMemoryFallback: false,
      fallbackReason: null,
    });

    // 2) 순환 참조
    const circular = makeSave(888) as unknown as Record<string, unknown>;
    circular.self = circular;
    expect(adapter.save(circular as unknown as SaveDataV1)).toMatchObject({
      ok: false,
      persisted: false,
      errorCode: 'serialization_error',
    });

    // 3) 금지 키 (__proto__)
    const polluted = makeSave(777);
    const pollutedInventory = JSON.parse('[{"__proto__":{"evil":true}}]') as ItemInstance[];
    polluted.itemInventory = pollutedInventory;
    expect(adapter.save(polluted)).toMatchObject({
      ok: false,
      persisted: false,
      errorCode: 'prototype_pollution',
    });

    // 4) 깊이 32 초과
    let nested: unknown = 'leaf';
    for (let i = 0; i <= MAX_JSON_DEPTH + 2; i++) nested = { n: nested };
    const deepSave = makeSave(666) as unknown as Record<string, unknown>;
    deepSave.extra = nested;
    expect(adapter.save(deepSave as unknown as SaveDataV1)).toMatchObject({
      ok: false,
      persisted: false,
      errorCode: 'json_depth_exceeded',
    });

    expect(mem.setCalls).toEqual([]);
    expect(mem.store.get(SAVE_STORAGE_KEY)).toBe(rawBefore);
    expect(adapter.getMemorySave()?.sp).toBe(321);
    expect(adapter.getStatus().isMemoryFallback).toBe(false);
    expect(adapter.getStatus().hasUnsavedMemory).toBe(false);
  });
});
