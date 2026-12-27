# F186a2 웹 스토리지 폴백·손상 원본 백업 어댑터(`StorageAdapter`) 계획

- **작성일:** 2026-12-28
- **브랜치:** `feat/f186a2-storage-adapter`
- **상태:** 사용자 검증 대기 (`F186a1` 핸드오프 D3·D4·D5·D6 구현 및 `gpt` 4차 리뷰 통과)
- **대상 항목:** `F186a2` ([`next-up.md`](../next-up.md) §0 연속 후속 1순위, 전체 `F186a1·F186a2·F186b·F186c·F186d` 5분할 중 2/5, 선행 `F186a1` 완료)
- **정본:** [`planning/mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) — §4.2 #10의 `StorageAdapter` 웹 안전 폴백 복구 정책(D3), 손상 원본 백업·미확인 읽기·미영속 메모리 우선 보호 상태 머신(D4), `catalog_not_ready` 백업 차단(D5), `serializeSaveData` 실패 시 상태 불변(D6) 규칙을 현재 명세로 동기화한다
- **설계 방식:** 내장 설계 점검 직행 (직전 `F186a1` 분할에서 `gstack-plan-eng-review`와 Codex 외부 리뷰로 D3~D6 핵심 정책이 이미 확정되었고 변경 범위가 단일 모듈 1개와 테스트 1개인 소형 후속 슬라이스)
- **독립 코드 리뷰어:** `gpt` 확정 (`codex exec`, `gpt-6.3-astra`, 4차 재리뷰 `Ready to merge: Yes`)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

`F186a1`에서 `SaveDataV1` 타입 계약, 비오염 JSON 파서, 원자성 불변식 검증기(`parseSaveData`), 안전 직렬화(`serializeSaveData`), 멱등 라운드 정산(`commitRound`)이 [`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts)에 구현되었다. 그러나 실제 웹 브라우저 저장소(`localStorage`)와 연결되는 경계에는 아직 순수 어댑터가 없어 네 가지 런타임 위험이 남아 있다.

1. **브라우저 저장소 예외로 인한 부팅·정산 크래시:** 크로스-오리진 iframe이나 사생활 보호 모드에서는 `localStorage` 속성을 읽는 시점 자체에서 `SecurityError`가 발생하고, 저장 공간이 부족하면 `setItem`에서 `QuotaExceededError`가 발생한다. 이를 잡지 않으면 게임이 시작 화면에서 멈추거나 라운드 정산이 중단된다.
2. **일시 오류와 영구 차단의 미구분:** 저장 공간 부족(`quota_exceeded`)이나 일시적 스토리지 오류(`storage_error`)는 용량 확보 뒤 회복할 수 있는 반면, 보안 정책 차단(`security_error`)이나 저장소 부재(`unavailable`)는 세션 동안 반복 호출해도 해결되지 않는다. 두 실패를 구분하지 않으면 회복 가능한 세션이 끝까지 저장 불가 상태로 남거나, 회복 불가능한 환경에서 불필요한 예외를 매번 발생시킨다.
3. **손상 복구와 읽기 실패 과정의 원본 세이브 유실 위험:** 손상 문자열을 백업 키(`monster_save_v1_corrupt_backup`)에 저장하지 못한 채 기본 키(`monster_save_v1`)를 초기 세이브로 덮어쓰면, 플레이어의 원본 세이브가 복구 기회 없이 사라진다. 최초 읽기(`getItem`)가 예외로 실패해 영구 저장소에 기존 세이브가 있는지조차 확인하지 못한 상태에서 후속 `save()`가 기본 키를 덮어쓰는 경우에도 기존 진행도가 영구 유실된다. 또한 영구 저장에 실패해 메모리에만 최신 진행도가 남아 있을 때 `load()`를 다시 호출해 영구 저장소 구본을 읽으면 플레이어의 최근 진행도가 되돌아간다.
4. **카탈로그 미준비·직렬화 실패 시의 오처리:** 앱 초기화 중 카탈로그가 준비되기 전에 `load()`가 호출되었을 때 `catalog_not_ready`를 세이브 손상으로 오인하면 정상 세이브가 백업·초기화되는 사고가 난다. `save()`에 `64KiB`를 초과하거나 직렬화할 수 없는 데이터가 들어왔을 때 메모리 사본을 먼저 덮어쓰면 정상 상태까지 망가진다.

### 1.2 대안 비교

| 대안 | 구성 | 장점 | 단점 | 채택 |
|---|---|---|---|---|
| **A. `logic/shared/StorageAdapter.ts` 단일 상태 머신 클래스 + 최소 인터페이스(`IStorageBackend`) 주입** | `SaveLogic.ts`의 `createInitialSaveData`·`cloneSaveData`·`parseSaveData`·`serializeSaveData`를 재사용하고, `getItem`/`setItem`만 요구하는 최소 인터페이스와 안전한 `resolveDefaultStorage()` 탐색기를 둔 단일 클래스로 폴백·원본 보호 3가드를 캡슐화한다 | `cc` 의존이 0건이라 Vitest Node 환경에서 모든 예외·전이·복구 경로를 결정론적으로 검증할 수 있고, `SaveLogic.ts` 수정 없이 기존 폴더와 구조 가드([`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts))를 그대로 유지한다 | 브라우저 실제 iframe 환경의 `SecurityError`는 단위 테스트에서 모의 백엔드·전역 getter 정의로 대리 검증해야 하며, 런타임 씬 배선은 후속 `F188`~`F190`에서 연결한다 | **채택** |
| **B. `SaveLogic.ts`에 스토리지 폴백과 상태 머신을 합쳐 넣기** | `SaveLogic.ts` 하단에 `StorageAdapter` 클래스를 추가한다 | 신규 파일과 신규 `.meta` 파일이 생기지 않는다 | `SaveLogic.ts`가 이미 1,485줄로 경고선(800줄)을 넘어 있는 상태에서 상태 없는 순수 파서와 브라우저 저장소 상태 머신이 섞여 유지보수와 리뷰 정밀도가 크게 떨어진다 | 기각 |
| **C. Cocos `sys.localStorage` 래퍼를 `systems/SaveManager.ts`에 직접 구현** | 엔진 싱글톤 컴포넌트 안에서 바로 `sys.localStorage`를 호출하고 폴백 상태를 관리한다 | 어댑터 계층 하나가 줄어든다 | `cc` 의존으로 인해 Vitest 자동 테스트에서 `SecurityError`·`QuotaExceededError`·백업 실패·미확인 읽기 조합을 검증할 수 없어 회귀망에 구멍이 생긴다 | 기각 |

### 1.3 성공 기준

1. `game/assets/scripts/logic/shared/StorageAdapter.ts`가 `cc` 의존 없이 `game/tsconfig.json`(ES2017+DOM)과 `tsconfig.tests.json`(ES2020+node) 양쪽에서 strict 타입 오류 0건으로 컴파일된다.
2. `resolveDefaultStorage()`가 호스트 `globalThis.localStorage` 접근 자체를 `try/catch`로 보호하고, `SecurityError`·`QuotaExceededError`·일반 오류·저장소 부재를 구분해 크래시 없이 반환한다.
3. 확정 정책 **D3**(폴백 회복과 고정), **D4**(미백업 손상 원본 보호·최초 읽기 미확인 덮어쓰기 차단·미영속 메모리 우선 로드), **D5**(`catalog_not_ready` 손상 미취급 및 백업·초기화 금지), **D6**(`serializeSaveData` 실패 시 메모리와 영구 저장본 불변)가 모든 상태 전이 조합에서 성립한다.
4. `tests/game/shared/StorageAdapter.test.ts` 단위 테스트와 `pnpm wf verify`(전체 타입 검사·린트·전체 회귀), `check-links`, `check-docs`, `ScriptsStructureGuard.test.ts`가 모두 통과하며, `user-verification`에서 Cocos 에디터가 `StorageAdapter.ts.meta` 1건을 생성하고 `Missing Script` 0건을 확인한다.
5. 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#42-원자성-10대-불변식과-storageadapter-웹-안전-폴백) §4.2 #10이 `F186a2`에서 구현된 폴백 복구·원본 보호 규칙과 일치하도록 동기화된다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)) 확인:** `§0` 연속 후속 최우선 1순위 **`F186a2`**(`F186a1` 완료 핸드오프)가 이번 슬라이스 대상이다.
- **보관 백로그 키워드 검색 확인:** `backlog.md`, `backlog-implement.md`, `backlog-docs.md`에서 `StorageAdapter`·`F186`·`localStorage`·`세이브`·`저장소`·`SaveLogic` 키워드를 검색한 결과, `B1`·`B8`은 `F186b`, `F173`은 `F186c`/`F189`, `F181`은 별건 주석 정리로 이번 슬라이스에서 닫는 보관 백로그 항목은 없다.
- **범위 밖 (비목표):**
  - `SaveLogic.ts`의 기존 계약 변경 (`F186a1`에서 이미 잠금 완료)
  - `SaveManager.ts` Cocos 싱글톤 컴포넌트 및 로비·정산 상단 경고 배너 UI 배선 (`F188`·`F190`)
  - `F186b`(성장·`spells.json`), `F186c`(캘린더·보스·적 JSON), `F186d`(보상·인벤토리·`items.json`·통합 테스트)
  - 사용자 명시 강제 덮어쓰기 UI 옵션(추후 로비 Import UI 연결 시 필요하면 하위 호환 옵션으로 검토)

---

## 2. 변경 파일과 의존성 경계

| 파일 | 구분 | 역할 | `cc` 의존 |
|---|---|---|---|
| `game/assets/scripts/logic/shared/StorageAdapter.ts` | 신설 | 저장 키 상수, 최소 스토리지 인터페이스(`IStorageBackend`), 예외 분류기, 안전 기본 스토리지 탐색기, 폴백·손상 원본 백업·3종 보호 가드 상태 머신(`StorageAdapter`) | 없음 |
| `tests/game/shared/StorageAdapter.test.ts` | 신설 | 정상 로드/저장, `resolveDefaultStorage` 예외·부재 분기, D3 폴백 회복/고정, D4 원본 보호 3가드 조합, D5 `catalog_not_ready` 비손상 보장, D6 직렬화 실패 불변성 단위 테스트 | — |
| `docs/planning/mvp-rewards-save.md` | 수정 | §4.2 #10에 D3 폴백 복구/고정 정책과 D4 원본 보호 3가드, D6 저장 실패 불변 규칙 반영 | — |

**의존성 방향:**
```
GameTypes.ts (SaveDataV1)
   ▲
   └── SaveLogic.ts (createInitialSaveData · cloneSaveData · parseSaveData · serializeSaveData · ISaveValidationCatalog)
          ▲
          └── StorageAdapter.ts (IStorageBackend · resolveDefaultStorage · classifyStorageError · StorageAdapter)
```

---

## 3. 상세 구현 사양 (`StorageAdapter.ts`)

### 3.1 상수, 인터페이스 및 결과 타입

> **쉬운 풀이:** 브라우저 저장소와 주고받을 키 이름, 최소한의 읽기·쓰기 약속, 그리고 저장·불러오기 결과를 화면이나 매니저가 오해 없이 판별할 수 있는 구조화된 응답 형식을 정의한다.

- **저장 키 상수:**
  - `SAVE_STORAGE_KEY = 'monster_save_v1'`
  - `SAVE_CORRUPT_BACKUP_KEY = 'monster_save_v1_corrupt_backup'`
- **백엔드 인터페이스 (`IStorageBackend`):**
  - `getItem(key: string): string | null`
  - `setItem(key: string, value: string): void`
  - `removeItem?`은 포함하지 않는다([`2026-12-27-f186a1-save-core-defense-plan.md`](2026-12-27-f186a1-save-core-defense-plan.md#6-연속-후속-f186a2-storageadapter-핸드오프) §6 핸드오프 계약 준수).
- **생성자 옵션 (`IStorageAdapterOptions`):**
  - `backend?: IStorageBackend | null` — 생략 시 `resolveDefaultStorage()`로 호스트 `localStorage`를 탐색하고, `null`을 명시하면 영구 저장소 없음(`unavailable`) 인메모리 모드로 시작한다.
  - `storageKey?: string` (기본 `SAVE_STORAGE_KEY`), `corruptBackupKey?: string` (기본 `SAVE_CORRUPT_BACKUP_KEY`), `maxBytes?: number` (기본 `MAX_IMPORT_BYTES`).
  - 두 저장 키가 빈 문자열이거나 서로 같으면 백업이 기본 키를 덮어쓰는 치명 버그가 되므로 생성자에서 즉시 `Error`를 던져 오용을 차단한다. `maxBytes`가 유한 양의 정수가 아닐 때도 동일하게 차단한다.
- **폴백 사유·차단 사유·상태 스냅샷 타입:**
  - `StorageFallbackReason = 'security_error' | 'quota_exceeded' | 'storage_error' | 'unavailable'`
  - `StoragePersistBlockReason = 'permanent_fallback' | 'primary_read_unverified' | 'corrupt_backup_pending'`
  - `IStorageAdapterStatus`: `isMemoryFallback`, `fallbackReason`, `isPermanentFallback`, `hasPendingCorruptBackup`, `isPrimaryReadUnverified`, `hasUnsavedMemory` — 향후 로비·정산 경고 배너가 표시 문구를 `t()`로 해석할 수 있게 문자열 문구 대신 구조화 코드와 불리언만 제공한다([`code-conventions.md`](../spec/code-conventions.md#다국어i18n) 준수).
- **반환 유니온 타입 (`StorageLoadResult`, `StorageSaveResult`):**
  - `StorageLoadResult`:
    - 성공(`ok: true`): `status` (`'loaded' | 'initialized' | 'corrupt_reset' | 'memory_cached' | 'memory_fallback'`), `save`, `warnings`, `corruptErrorCode`, `backupSaved`, `primaryResetPersisted`, `isMemoryFallback`, `fallbackReason`.
    - 카탈로그 미준비(`ok: false`): `status: 'catalog_not_ready'`, `errorCode: 'catalog_not_ready'`, `message`, `isMemoryFallback`, `fallbackReason`.
  - `StorageSaveResult`:
    - 성공(`ok: true`): `persisted`, `isMemoryFallback`, `fallbackReason`, `blockedReason`, `recoveredFromFallback`, `backupPersistedOnRetry`.
    - 직렬화 거부(`ok: false`): `persisted: false`, `errorCode` (`'size_limit_exceeded' | 'serialization_error' | 'json_depth_exceeded' | 'prototype_pollution'`), `message`, `byteLength?`, `isMemoryFallback`, `fallbackReason`.

### 3.2 예외 분류기(`classifyStorageError`)와 호스트 탐색기(`resolveDefaultStorage`)

> **쉬운 풀이:** 브라우저마다 다르게 던지는 저장 오류를 보안 차단·용량 부족·일시 오류로 정확히 가르고, 사생활 보호 창이나 iframe처럼 `localStorage`를 꺼내는 순간 오류가 나는 환경에서도 게임이 멈추지 않게 막아 준다.

- **`classifyStorageError(error: unknown): Exclude<StorageFallbackReason, 'unavailable'>`:**
  - 예외 객체가 `null`·원시값이어도 절대 추가 예외를 던지지 않도록 안전하게 속성(`name`, `code`)을 검사한다.
  - `name === 'SecurityError'` 또는 `code === 18` → `'security_error'`
  - `name === 'QuotaExceededError'` 또는 `name === 'NS_ERROR_DOM_QUOTA_REACHED'` 또는 `name === 'QUOTA_EXCEEDED_ERR'` 또는 `code === 22` 또는 `code === 1014` → `'quota_exceeded'`
  - 그 외 모든 예외 → `'storage_error'`
- **`resolveDefaultStorage(): { backend: IStorageBackend | null; fallbackReason: StorageFallbackReason | null }`:**
  - `game/tsconfig.json`(ES2017+DOM)과 `tsconfig.tests.json`(ES2020+node) 양쪽 타입 호환을 위해 `window` 전역 타입에 의존하지 않고 `typeof globalThis !== 'undefined'` 가드 뒤 `(globalThis as { localStorage?: unknown }).localStorage`로 접근한다.
  - getter 접근 자체를 `try/catch`로 감싸 사생활 보호 iframe의 `SecurityError`를 포착해 `{ backend: null, fallbackReason: classifyStorageError(err) }`로 반환한다.
  - 반환 객체에 `getItem`·`setItem` 함수가 모두 있는지 확인한 뒤, 메서드 분리 호출 시 브라우저 `Illegal invocation` 오류가 나지 않도록 반드시 원래 객체를 수신자로 호출하는 얇은 래퍼(`getItem: (k) => rawStorage.getItem(k)`, `setItem: (k, v) => rawStorage.setItem(k, v)`)를 반환한다.
  - `globalThis`나 `localStorage`가 없거나 함수 계약이 맞지 않으면 `{ backend: null, fallbackReason: 'unavailable' }`를 반환한다.

### 3.3 `StorageAdapter` 상태 머신 (`load`, `save`, `getStatus`, `getMemorySave`)

> **쉬운 풀이:** 세이브를 불러오고 저장하는 동안 "백업이 아직 안 된 손상 원본이 있는가", "기존 저장본 존재 여부를 아직 확인 못 했는가", "메모리에만 있는 최신 진행도가 있는가" 세 가지 안전 잠금과 폴백 복구 상태를 함께 추적해, 어떤 저장소 장애에서도 플레이어 데이터를 함부로 덮어쓰거나 되돌리지 않는다.

**내부 상태 필드 및 불변식:**
- `_backend: IStorageBackend | null`
- `_memorySave: SaveDataV1 | null` (모든 입출력에서 `cloneSaveData`로 방어 복사해 외부 변조 차단)
- `_fallbackReason: StorageFallbackReason | null` (`isMemoryFallback`은 `this._fallbackReason !== null`과 동치)
- `_permanentFallback: boolean` (`_backend === null`이거나 `security_error` 발생 시 `true`로 영구 고정)
- `_unbackedCorruptRaw: string | null` (D4-1: 손상 원본 백업이 영구 저장되기 전까지 보관)
- `_primaryReadUnverified: boolean` (D4-2: 최초 `getItem` 예외로 영구 원본 존재 미확인 시 `true`)
- `_hasUnsavedMemory: boolean` (D4-3: 영구 기본 키에 미반영된 최신 메모리 변경 존재 시 `true`)
- **상태 불변식:** `_permanentFallback || _primaryReadUnverified || _unbackedCorruptRaw !== null`이 참이면 `_fallbackReason !== null`이 항상 성립한다.

**`load(catalog: ISaveValidationCatalog): StorageLoadResult` 실행 순서:**
1. **D5 카탈로그 사전 준비 확인:** 스토리지에 접근하기 전에 `parseSaveData('', catalog)`로 카탈로그 준비 상태를 먼저 검사한다. `errorCode === 'catalog_not_ready'`이면 스토리지 읽기·백업·초기화와 내부 상태 변경을 전혀 수행하지 않고 즉시 `{ ok: false, status: 'catalog_not_ready', ... }`를 반환한다.
2. **D4-3 미영속 메모리 우선 가드:** `_hasUnsavedMemory && _memorySave !== null`이면 영구 저장소를 다시 읽어 구본으로 롤백하지 않고 `cloneSaveData(_memorySave)`를 `status: 'memory_cached'`로 즉시 반환한다.
3. **영구 폴백 고정 처리 (D3):** `_backend === null || _permanentFallback`이면 영구 저장소를 호출하지 않는다. `_memorySave`가 이미 있으면 `status: 'memory_cached'`로, 없으면 초기 세이브를 생성해 `_memorySave`에 기록하고 `status: 'memory_fallback'`으로 반환한다.
4. **영구 기본 키 읽기:** `_backend.getItem(_storageKey)`를 `try/catch`로 실행한다.
   - 예외 발생 시: `reason = classifyStorageError(err)`, `_fallbackReason = reason`, `if (reason === 'security_error') _permanentFallback = true`, **`_primaryReadUnverified = true`**(D4-2)를 기록한다. `_memorySave`가 없으면 초기 세이브를 채워 `status: 'memory_fallback'`으로 반환한다(`_hasUnsavedMemory`는 `false` 유지 — 아직 새 저장 전이므로 일시 오류라면 후속 `load()`에서 다시 읽기를 시도해 정상 복구 가능).
   - 성공 시: `_primaryReadUnverified = false`.
     - `raw === null || raw === undefined`: 최초 실행으로 판단해 `_fallbackReason = null`, `_hasUnsavedMemory = false`, 초기 세이브를 `_memorySave`에 보관하고 `status: 'initialized'`로 반환한다(불필요한 영구 쓰기 생략).
     - `typeof raw === 'string'`(그 외 비문자열은 `invalid_json` 손상 취급): `parseSaveData(raw, catalog, { maxBytes: _maxBytes })` 호출.
       - **D5 이중 방어:** 카탈로그 콜백 예외 등으로 `errorCode === 'catalog_not_ready'`가 나오면 백업·초기화 없이 `{ ok: false, status: 'catalog_not_ready', ... }`를 반환한다.
       - **정상 파싱(`ok: true`):** `_fallbackReason = null`, `_hasUnsavedMemory = false`, `_memorySave = cloneSaveData(parsed.save)`, `status: 'loaded'`와 `warnings`(예: `unmet_boss_compression_reset`)를 반환한다.
       - **손상 감지(`ok: false`):**
         1. 백업 키에 원본 보존 시도: `_backend.setItem(_corruptBackupKey, raw)`.
         2. **백업 실패 시 (D4-1):** 기본 키 초기화 쓰기를 **절대 실행하지 않는다**. `_unbackedCorruptRaw = raw`, `_fallbackReason = classifyStorageError(err)`, `security_error`면 `_permanentFallback = true`, `_memorySave = createInitialSaveData()`, `_hasUnsavedMemory = true`를 설정하고 `status: 'corrupt_reset'`, `backupSaved: false`, `primaryResetPersisted: false`를 반환한다.
         3. **백업 성공 시 (D4-1):** `_unbackedCorruptRaw = null`로 확정하고 초기 세이브를 `serializeSaveData`로 직렬화한 뒤 `_backend.setItem(_storageKey, initialRaw)`로 기본 키 초기화를 시도한다.
            - 기본 키 초기화 성공: `_fallbackReason = null`, `_hasUnsavedMemory = false`, `_memorySave = initial`, `backupSaved: true`, `primaryResetPersisted: true`.
            - 기본 키 초기화 실패: `_fallbackReason = classifyStorageError(err)`, `security_error`면 `_permanentFallback = true`, `_memorySave = initial`, `_hasUnsavedMemory = true`(다음 `load()`에서 영구 키에 남은 손상 문자열을 재처리하지 않고 진행도를 보존), `backupSaved: true`, `primaryResetPersisted: false`.

**`save(data: SaveDataV1): StorageSaveResult` 실행 순서:**
1. **D6 직렬화 및 방어 복사 사전 검증:** 영구 저장소나 `_memorySave`를 건드리기 전에 `serializeSaveData(data, _maxBytes)`를 먼저 호출하고, 통과한 경우에만 `cloneSaveData(data)`(예외 방어 `try/catch` 포함)로 사본을 만든다. 실패하면 기존 `_memorySave`와 영구 저장본·폴백 상태를 전혀 변경하지 않고 즉시 `{ ok: false, persisted: false, errorCode, ... }`를 반환한다.
2. **D3 영구 폴백 고정 가드:** `_backend === null || _permanentFallback`이면 영구 저장소 쓰기를 재시도하지 않고 `_memorySave = cloned`, `_hasUnsavedMemory = true`만 반영한 뒤 `persisted: false`, `blockedReason: 'permanent_fallback'`을 반환한다.
3. **D4-2 최초 읽기 미확인 가드:** `_primaryReadUnverified === true`이면 영구 기본 키 덮어쓰기를 차단하고 `_memorySave = cloned`, `_hasUnsavedMemory = true`만 반영한 뒤 `persisted: false`, `blockedReason: 'primary_read_unverified'`를 반환한다.
4. **D4-1 미백업 손상 원본 선행 영속화:** `_unbackedCorruptRaw !== null`이면 기본 키에 쓰기 전에 `_backend.setItem(_corruptBackupKey, _unbackedCorruptRaw)`를 먼저 재시도한다.
   - 백업 재시도 실패: 기본 키 쓰기를 차단하고 `_fallbackReason` 갱신(`security_error`면 `_permanentFallback = true`), `_memorySave = cloned`, `_hasUnsavedMemory = true`를 기록한 뒤 `persisted: false`, `blockedReason: 'corrupt_backup_pending'`, `backupPersistedOnRetry: false`를 반환한다.
   - 백업 재시도 성공: `_unbackedCorruptRaw = null`로 해제하고 `backupPersistedOnRetry = true`를 기록한 뒤 5단계로 진행한다.
5. **영구 기본 키 저장 및 D3 자동 회복:** `_backend.setItem(_storageKey, serialized.raw)`를 실행한다.
   - 성공 시: `wasFallback = _fallbackReason !== null`, `_fallbackReason = null`, `_memorySave = cloned`, `_hasUnsavedMemory = false`를 기록하고 `persisted: true`, `isMemoryFallback: false`, `recoveredFromFallback: wasFallback`, `backupPersistedOnRetry`를 반환한다.
   - 실패 시: `reason = classifyStorageError(err)`, `_fallbackReason = reason`, `if (reason === 'security_error') _permanentFallback = true`, `_memorySave = cloned`, `_hasUnsavedMemory = true`를 기록하고 `persisted: false`, `isMemoryFallback: true`, `fallbackReason: reason`, `blockedReason: null`, `recoveredFromFallback: false`, `backupPersistedOnRetry`를 반환한다.

### 3.4 상태 전이 요약 다이어그램

```
[StorageAdapter.load(catalog)]
   │
   ├── 카탈로그 미준비 ──► { ok: false, status: 'catalog_not_ready' }  [D5: 백업·초기화·상태변경 없음]
   ├── _hasUnsavedMemory && _memorySave ──► memory_cached              [D4-3: 영구 구본 롤백 차단]
   ├── _permanentFallback || !_backend ──► memory_cached / memory_fallback [D3: 재호출 차단]
   └── backend.getItem(SAVE_STORAGE_KEY)
         ├── 예외 ──► _primaryReadUnverified = true, memory_fallback   [D4-2]
         ├── null ──► initialized (initial save, 쓰기 생략)
         ├── 정상 파싱 ──► loaded (warnings 포함, 폴백 해제)
         └── 손상 감지 ──► backend.setItem(BACKUP_KEY, raw)
               ├── 백업 실패 ──► _unbackedCorruptRaw = raw, 기본 키 쓰기 차단 [D4-1]
               └── 백업 성공 ──► backend.setItem(PRIMARY_KEY, initialRaw)
                     ├── 성공 ──► corrupt_reset (backupSaved=true, primaryResetPersisted=true)
                     └── 실패 ──► corrupt_reset (backupSaved=true, primaryResetPersisted=false, _hasUnsavedMemory=true)

[StorageAdapter.save(data)]
   │
   ├── serializeSaveData / cloneSaveData 실패 ──► { ok: false }        [D6: 메모리·영구 불변]
   ├── _permanentFallback || !_backend ──► 메모리 저장, permanent_fallback [D3]
   ├── _primaryReadUnverified ──► 메모리 저장, primary_read_unverified  [D4-2]
   ├── _unbackedCorruptRaw !== null ──► 백업 키 선행 재시도             [D4-1]
   │     ├── 백업 실패 ──► 메모리 저장, corrupt_backup_pending (기본 키 차단)
   │     └── 백업 성공 ──► _unbackedCorruptRaw = null ──┐
   └── backend.setItem(PRIMARY_KEY, raw) ◄──────────────┘
         ├── 성공 ──► persisted=true, _fallbackReason=null, _hasUnsavedMemory=false [D3 회복]
         └── 실패 ──► persisted=false, _hasUnsavedMemory=true (security_error면 영구 고정)
```

---

## 4. 테스트 및 검증 계획

### 4.1 단위 테스트 명세 (`tests/game/shared/StorageAdapter.test.ts`, RED → GREEN)

1. **기본 로드·저장·불변성:**
   - 최초 빈 스토리지(`getItem === null`) 로드 시 `status: 'initialized'`와 초기 세이브 반환, 영구 키에 불필요한 선쓰기 없음.
   - `save()` → `load()` 정상 왕복, 반환 객체·입력 객체 사후 변조가 내부 `_memorySave`에 영향을 주지 않음.
   - `unmet_boss_compression_reset` 경고가 있는 세이브는 손상이 아닌 `status: 'loaded'`로 통과하고 백업 키를 건드리지 않음.
   - 잘못된 생성자 옵션(`storageKey === corruptBackupKey`, 빈 키, 비양수 `maxBytes`) 즉시 예외 차단.
2. **예외 분류 및 `resolveDefaultStorage()` 안전 탐색:**
   - `SecurityError`(`name` / `code: 18`), `QuotaExceededError`(`name` / `NS_ERROR_DOM_QUOTA_REACHED` / `QUOTA_EXCEEDED_ERR` / `code: 22` / `code: 1014`), 일반 `Error`·원시값 예외 분류.
   - `globalThis.localStorage` getter가 `SecurityError`를 던질 때 크래시 없이 `fallbackReason: 'security_error'`, `isPermanentFallback: true`로 시작.
   - `globalThis.localStorage`가 없거나 메서드 계약이 깨졌을 때 `fallbackReason: 'unavailable'` 폴백 및 메서드 수신자 바인딩(`this === storage`) 확인.
3. **D3 폴백 복구·고정 정책:**
   - `quota_exceeded` 및 일반 `storage_error`로 `save()` 실패 후 후속 `save()` 성공 시 `isMemoryFallback: false`, `fallbackReason: null`, `recoveredFromFallback: true`로 자동 해제.
   - `security_error` 및 `unavailable`은 세션 종료까지 인메모리 폴백 고정(`save()`·`load()` 재호출 시 백엔드 `getItem`/`setItem` 추가 호출 0회).
   - `quota_exceeded` 상태에서 재시도 도중 `security_error`로 전환되면 즉시 영구 고정.
4. **D4 원본 보호 3가드 조합:**
   - **D4-1 (손상 백업 성공 + 기본 키 초기화 성공):** 손상 JSON·`duplicate_uid`·`64KiB` 초과·`__proto__` 오염 감지 시 `monster_save_v1_corrupt_backup`에 원본 보존, 기본 키 초기화, `backupSaved: true`, `primaryResetPersisted: true`.
   - **D4-1 (백업 성공 + 기본 키 초기화 실패):** `backupSaved: true`, `primaryResetPersisted: false`, `_hasUnsavedMemory: true`; 이어지는 `load()`가 손상본을 재처리하지 않고 메모리 초기본 유지, 후속 `save()` 성공 시 기본 키만 정상 영속화.
   - **D4-1 (백업 쓰기 실패):** 기본 키 덮어쓰기 0회, `backupSaved: false`, `primaryResetPersisted: false`; 후속 `save()`에서 백업 재시도가 계속 실패하면 기본 키 차단 유지(`corrupt_backup_pending`); 백업 재시도 성공 시 백업 키 먼저 기록 후 기본 키 기록(`backupPersistedOnRetry: true`) 및 폴백 해제; 백업만 성공하고 기본 키만 실패하면 다음 `save()`에서는 백업 재시도 없이 기본 키만 재시도.
   - **D4-2 (최초 `getItem` 예외 미확인):** `load()`에서 일시 `storage_error` 발생 후 후속 `save()` 호출 시 영구 기본 키 덮어쓰기 차단(`blockedReason: 'primary_read_unverified'`, `setItem` 호출 0회) 및 메모리 저장만 수행; 반대로 아직 `save()` 전(`_hasUnsavedMemory === false`)에 `load()`를 재호출해 `getItem`이 성공하면 기존 영구 세이브를 정상 복구.
   - **D4-3 (미영속 메모리 우선 로드):** 영구 저장소에 구본(`sp: 100`)이 있고 메모리 폴백으로 `sp: 250`을 저장한 뒤 `load()`를 다시 호출하면 구본으로 롤백하지 않고 `sp: 250`(`status: 'memory_cached'`)을 반환.
5. **D5 `catalog_not_ready` 비손상 보장:**
   - 미준비 카탈로그로 `load()` 호출 시 정상·손상·빈 스토리지 어느 경우에도 `status: 'catalog_not_ready'`를 반환하고, 백업 키 쓰기·기본 키 초기화·폴백 상태 오염이 0건.
   - 카탈로그의 `isUnlockPairValid` 콜백이 런타임 예외를 던져 `parseSaveData`가 `catalog_not_ready`를 반환해도 백업·초기화를 절대 실행하지 않음.
6. **D6 직렬화 실패 시 상태 불변:**
   - `64KiB` 초과 세이브, 순환 참조, `__proto__` 키 포함 객체, 깊이 `32` 초과 객체, 필드 누락 객체로 `save()` 호출 시 `{ ok: false, persisted: false }`를 반환하며 기존 `_memorySave`, 영구 저장소 값, 폴백 상태가 완전히 불변 유지됨.

### 4.2 자동·수동 검증 계획

- **자동 검증:** `pnpm wf verify`(전체 `game/tsconfig.json` 타입 검사 + `tsconfig.tests.json` 검사 + Biome 린트 + Vitest 전체 회귀), `node .claude/workflow.mjs check-links`, `node .claude/workflow.mjs check-docs`, [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts)(`logic/` `cc` import 0건).
- **수동(인게임) 검증 (`user-verification`):** Cocos Creator 에디터에서 프로젝트를 열어 신규 `StorageAdapter.ts`의 `.meta` 파일 1건이 자동 생성되는지, 콘솔에 `Missing Script` 및 컴파일 오류가 0건인지 확인한다.

---

## 5. 예상 변경 규모 및 PR 크기 재점검

완성된 설계의 변경 파일 목록과 구현 사양 기준으로 크기를 재점검했다.

- **핵심 변경 파일 수:** 프로덕션 소스 **1개**(`StorageAdapter.ts`), 테스트 **1개**(`StorageAdapter.test.ts`), 정본 **1개**(`mvp-rewards-save.md` §4.2 #10) — 총 핵심 변경 파일 2~3개(기준 5~8개 이내).
- **예상 프로덕션 코드 줄 수:** 약 **260~330줄**(기준 300~400줄 이내; 테스트 파일은 별도 참고 약 320~420줄).
- **관심사 수:** **1개**(웹 스토리지 안전 폴백·손상 원본 백업·원본 보호 상태 머신).
- **판정:** **기준 이내 — 단일 슬라이스 유지.** 분할 없이 `F186a2` 단일 PR로 진행한다.

---

## 6. 구현 작업 목록

1. **T1 (`qa-setup` RED):** `tests/game/shared/StorageAdapter.test.ts`에 정상·예외 분류·`resolveDefaultStorage`·D3·D4·D5·D6 전 경로 실패 테스트 작성 및 `pnpm wf ready-impl tests/game/shared/StorageAdapter.test.ts` 통과.
2. **T2 (`implementation` GREEN):** `game/assets/scripts/logic/shared/StorageAdapter.ts` 구현 및 단일 테스트·전체 `pnpm wf verify` 통과.
3. **T3 (정본 동기화 및 검증):** `docs/planning/mvp-rewards-save.md` §4.2 #10 동기화, `canon-done` 기록, `verification` 단계에서 독립 코드 리뷰 및 `check-links`·`check-docs` 완료.
4. **T4 (`user-verification` · `pr-ready`):** Cocos 에디터에서 `StorageAdapter.ts.meta` 1건 생성·`Missing Script 0건` 확인, Draft PR 생성, `PR승인` 후 `.meta` 커밋·푸시 및 `next-up.md` 정리·스쿼시 머지.
