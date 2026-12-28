# F186a2 `StorageAdapter` 코드 리뷰 이슈 기록

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`)
- **검토 범위:** `6bbd98b377f2a6b76d57dd92b3344f3a2eecb3ed..e21df4c6c49961393b97b670a36ed9ddde6d58d5` (6차: `e2c9eff..e21df4c`)
- **리뷰 커밋:** `e21df4c6c49961393b97b670a36ed9ddde6d58d5`
- **종합 판정:** `Yes` (Critical 0 · Important 0 · Minor 1 보류, 기존 M4 보류 유지)

---

## 1차 리뷰 (1차 커밋 `e6dbead`)

| ID | 심각도 | 위치 | 요약 | 상태 |
|---|---|---|---|---|
| C1 | Critical | `StorageAdapter.ts:358-386, 438-439` | `save()`가 필수 필드 누락(`sp` 제거 등) 및 `sp: NaN`을 통과시켜 정상 저장본을 손상본으로 덮어씀 | 수정됨 (`hasValidBasicSaveShape` 추가, `invalid_schema` 거부 및 회귀 테스트) |
| C2 | Critical | `StorageAdapter.ts:310, 330-340, 402-414` | `load()`가 `getItem()` 성공 즉시 `_primaryReadUnverified`를 해제해, 이어지는 `catalog_not_ready` 이후 `save()`가 기존 `sp: 500`을 `0`으로 덮어씀 | 수정됨 (인수/복구 확정 시점에만 해제, 회귀 테스트) |
| I1 | Important | `StorageAdapter.ts:165-170, 232-237, 388-400` | 생성자가 `resolveDefaultStorage()` 일시 오류(`quota_exceeded`·`storage_error`)도 영구 폴백으로 고정함 | 수정됨 (`_autoResolveBackend`·`_tryEnsureBackend` 재탐색 + `_primaryReadUnverified` 보호, 회귀 테스트) |
| I2 | Important | `StorageAdapter.ts:137-150, 176-179` | `resolveDefaultStorage()`의 `getItem`/`setItem` 속성 접근과 `classifyStorageError()`의 `err.name`/`err.code` 접근이 `try/catch` 밖이라 추가 예외가 전파됨 | 수정됨 (속성 검사 전체 예외 보호 및 `readErrorProp`, 회귀 테스트) |
| M1 | Minor | `StorageAdapter.test.ts:442-540` | 백업 재시도 성공 직후 세이브 키 쓰기만 실패하는 조합 테스트 누락 | 수정됨 (`backupPersistedOnRetry: true`, `persisted: false` 회귀 테스트 추가) |
| M2 | Minor | `docs/planning/mvp-rewards-save.md:154` | `catalog_not_ready` 시 항상 읽기를 생략한다는 표현이 실제 저장본 파싱 중 콜백 예외 경로보다 넓음 | 수정됨 (사전 검사 vs 파싱 중 콜백 오류 구분 기재) |

---

## 2차 재리뷰 (`923a44f`, `reasoning_effort=medium`)

1차 지적 중 **C2·I1·I2·M1·M2 5건 해소 확인**, 아래 3건 수정 진행.

| ID | 심각도 | 위치 | 요약 | 상태 |
|---|---|---|---|---|
| C1-R | Critical | `StorageAdapter.ts:181-233, 511, 603` | `hasValidBasicSaveShape()`가 중첩 필드(`spellSubLevels`, `codex` 맵 숫자, 아이템 필수 필드)와 실제 저장될 `serialized.raw` 스냅샷(`toJSON()` 불일치)을 검증하지 않음 | 수정됨 (`JSON.parse(serialized.raw)` 단일 스냅샷 전체 중첩·아이템·전역 `uid` 검증·복사) |
| I3 | Important | `StorageAdapter.ts:181-233, 494, 511` | `hasValidBasicSaveShape(data)`가 예외 보호 없이 입력 객체를 재읽기해 접근자 예외가 외부로 전파됨 | 수정됨 (원본 `data` 재읽기 0회, `spReads === 1` 및 예외 회귀 단언 추가) |
| M3 | Minor | `StorageAdapter.ts:391` | `load()` JSDoc이 사전 검사 실패와 실제 파싱 중 카탈로그 오류를 구분하지 않음 | 수정됨 (사전 검사 읽기 생략 vs 파싱 중 보호 상태 유지 구분) |

---

## 3차 재리뷰 (`792e2ed`, `reasoning_effort=medium`)

2차 지적 중 **I3·M3 완전 해소 및 C1-R 기존 재현 사례 해소 확인**, 아래 2건 수정 진행.

| ID | 심각도 | 위치 | 요약 | 상태 |
|---|---|---|---|---|
| C3 | Critical | `StorageAdapter.ts:225-232, 294-309, 695` | `hasValidBasicSaveShape()`에 카탈로그 비의존 필드 간 불변식(체크포인트 상한, 시작 마법 포함, 장착 마법 해금·슬롯 상한, 미확정 보상 정산 ID·격파 기록) 누락 | 수정됨 (4종 필드 간 불변식 검사 및 회귀 케이스 추가) |
| I4 | Important | `tests/game/shared/StorageAdapter.test.ts:897-946` | `invalidCases` 반복 뒤에 정상 저장 2회와 `clearCallLogs()`가 끼어 상태 불변 단언이 약화됨 | 수정됨 (매 케이스 직후 즉시 상태 불변 단언 + I3 별도 테스트 분리) |

---

## 4차 재리뷰 (`3b98e6d`, `reasoning_effort=medium`)

- **판정:** **`Ready to merge: Yes`** (Critical 0 · Important 0 · Minor 1)
- **해소 확인:** C3·I4 완전 해소, 개별 위반 6건 거부 및 경계값 3건 저장 성공 재현 확인. 신규 회귀 0건.

| ID | 심각도 | 위치 | 요약 | 상태 |
|---|---|---|---|---|
| M4 | Minor | `tests/game/shared/StorageAdapter.test.ts:907, 920-926` | C3 회귀 테스트의 시작 마법 누락·보스 보상 사례가 두 조건을 동시에 위반함 | 보류 (현재 구현은 개별 위반 6건 모두 정상 동작 확인, 후속 `StorageAdapter` 변경 시 분리 검토) |

---

## 5차 재리뷰 (`1369fe5`, `reasoning_effort=medium`)

- **판정:** **`Ready to merge: Yes`** (Critical 0 · Important 0 · Minor 0)
- **확인 범위:** `3b98e6d..1369fe5` (`StorageAdapter.ts` 주석 29줄에서 내부 계획·리뷰 기호 `D3`~`D6`, `D4-1`~`D4-3`, `I1`~`I3`, `C1-R`, `C2`, `C3` 제거, 실행 로직·`.meta` 변경 0건, `git diff --check` 통과).
- **비고:** 신규 회귀 없음. 기존 M4 보류 유지.

---

## 6차 재리뷰 (`e21df4c`, `reasoning_effort=medium`)

- **판정:** **`Ready to merge: Yes`** (Critical 0 · Important 0 · Minor 1)
- **확인 범위:** `e2c9eff..e21df4c` (`IStorageBackend` → `ISyncStorage`, `backend`/`_backend` → `storage`/`_storage`, `_autoResolveBackend` → `_autoResolveStorage`, `_tryEnsureBackend` → `_tryEnsureStorage`, `IMemoryBackendState`/`createMemoryBackend` → `IMemoryStorageState`/`createMemoryStorage` 및 6개 파일 표현 통일, 실행 로직·테스트 단언 변경 0건, `git diff --check` 통과).

| ID | 심각도 | 위치 | 요약 | 상태 |
|---|---|---|---|---|
| M5 | Minor | `docs/qa/f186a2-storage-adapter-review-issues.md:16` | 1차 리뷰 행에 구명칭 `_autoResolveBackend`, `_tryEnsureBackend` 잔존 | 보류 (1차 리뷰 시점 기록 보존, 현행 명칭은 6차 재리뷰 절에 대응 기재) |

- **비고:** 기존 `M4` 보류 유지. (참고: 리뷰 출력 중 `StorageAdapter.test.ts` 274·316·929·947행에 1~3차 리뷰 기호 `I1`~`I4`가 남아 있음이 확인됨 — 별도 리워크 없이 이번 PR은 통과 처리.)
