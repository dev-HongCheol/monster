# F186a2 `StorageAdapter` 코드 리뷰 이슈 기록

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `reasoning_effort=high`)
- **검토 범위:** `6bbd98b377f2a6b76d57dd92b3344f3a2eecb3ed..e6dbead972cd211b6942366bed20fe899e7b936d`
- **리뷰 커밋:** `e6dbead972cd211b6942366bed20fe899e7b936d`
- **종합 판정:** `No` (Critical 2 · Important 2 · Minor 2)

---

## 1차 리뷰 (1차 커밋 `e6dbead`)

| ID | 심각도 | 위치 | 요약 | 상태 |
|---|---|---|---|---|
| C1 | Critical | `StorageAdapter.ts:358-386, 438-439` | `save()`가 필수 필드 누락(`sp` 제거 등) 및 `sp: NaN`을 통과시켜 정상 저장본을 손상본으로 덮어씀 | 수정됨 (`hasValidBasicSaveShape` 추가, `invalid_schema` 거부 및 회귀 테스트) |
| C2 | Critical | `StorageAdapter.ts:310, 330-340, 402-414` | `load()`가 `getItem()` 성공 즉시 `_primaryReadUnverified`를 해제해, 이어지는 `catalog_not_ready` 이후 `save()`가 기존 `sp: 500`을 `0`으로 덮어씀 | 수정됨 (인수/복구 확정 시점에만 해제, 회귀 테스트) |
| I1 | Important | `StorageAdapter.ts:165-170, 232-237, 388-400` | 생성자가 `resolveDefaultStorage()` 일시 오류(`quota_exceeded`·`storage_error`)도 영구 폴백으로 고정함 | 수정됨 (`_autoResolveBackend`·`_tryEnsureBackend` 재탐색 + `_primaryReadUnverified` 보호, 회귀 테스트) |
| I2 | Important | `StorageAdapter.ts:137-150, 176-179` | `resolveDefaultStorage()`의 `getItem`/`setItem` 속성 접근과 `classifyStorageError()`의 `err.name`/`err.code` 접근이 `try/catch` 밖이라 추가 예외가 전파됨 | 수정됨 (속성 검사 전체 예외 보호 및 `readErrorProp`, 회귀 테스트) |
| M1 | Minor | `StorageAdapter.test.ts:442-540` | 백업 재시도 성공 직후 기본 키 쓰기만 실패하는 조합 테스트 누락 | 수정됨 (`backupPersistedOnRetry: true`, `persisted: false` 회귀 테스트 추가) |
| M2 | Minor | `docs/planning/mvp-rewards-save.md:154` | `catalog_not_ready` 시 항상 읽기를 생략한다는 표현이 실제 저장본 파싱 중 콜백 예외 경로보다 넓음 | 수정됨 (사전 검사 vs 파싱 중 콜백 오류 구분 기재) |
