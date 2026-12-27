# F186a2 웹 스토리지 폴백·손상 원본 백업 어댑터(`StorageAdapter`) QA

- **브랜치:** `feat/f186a2-storage-adapter`
- **대상 슬라이스:** `F186a2` (웹 스토리지 폴백·손상 원본 백업 어댑터 `StorageAdapter`)
- **계획 문서:** [`2026-12-28-f186a2-storage-adapter-plan.md`](../development/sessions/2026-12-28-f186a2-storage-adapter-plan.md)
- **정본:** [`mvp-rewards-save.md`](../planning/mvp-rewards-save.md)

---

## Impact Map

이번 슬라이스는 `cc` 엔진 의존이 없는 순수 스토리지 어댑터 모듈 1개와 단위 테스트 1개, 정본 §4.2 #10 동기화만 다루며, `SaveLogic.ts`·`SaveManager.ts`·씬·프리팹에는 아직 배선하지 않는다.

| 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/logic/shared/StorageAdapter.ts` | 신설 | 저장 키 상수, 최소 백엔드 인터페이스(`IStorageBackend`), 예외 분류(`classifyStorageError`), 안전 탐색(`resolveDefaultStorage`), D3 폴백 회복·고정, D4 원본 보호 3가드, D5 `catalog_not_ready` 비손상 보장, D6 직렬화 실패 불변성 |
| `tests/game/shared/StorageAdapter.test.ts` | 신설 | 기본 로드·저장·방어 복사, 생성자 옵션 가드, 예외 분류·탐색기 바인딩, D3 회복·고정, D4 3가드 전 조합, D5 카탈로그 미준비 차단, D6 직렬화 실패 불변성 단위 테스트 |
| `docs/planning/mvp-rewards-save.md` | 수정 | §4.2 #10에 D3 폴백 복구/고정 정책, D4 원본 보호 3가드, D6 저장 실패 불변 규칙 동기화 |

## 씬/프리팹 변경 사항

이번 슬라이스에는 씬(`.scene`)이나 프리팹(`.prefab`) 변경이 없다. 신규 스크립트 `StorageAdapter.ts`는 `logic/shared/` 아래의 순수 TypeScript 모듈이라 어떤 노드에도 부착하지 않는다.

## 에디터 연결 체크리스트

신규·수정 `@property` 필드가 없으므로 인스펙터 연결 작업은 해당 없다.

## 1. 자동 검증 결과

통과 근거 (2026-12-28, 2차 리뷰 수정 후 재검증): `pnpm wf verify` 기준 Biome 통과(722ms, 자동 포맷 2파일), 전체 타입 검사(`full`) 통과(4,612ms), Vitest 전체 스위트 78파일 **2256/2256** 통과(14,753ms, 실패 0 · 스킵 0), 피처 단위 테스트 **46/46** 통과(`StorageAdapter.test.ts` 46/46, C1-R 중첩 수치·아이템·전역 `uid`·`toJSON` 불일치 및 I3 `sp` 1회 읽기·접근자 예외 회귀 단언 포함).

- [x] `StorageAdapter.ts` 기본 저장 키·최소 인터페이스(`IStorageBackend`)·생성자 옵션 가드·방어 복사·`classifyStorageError`·`resolveDefaultStorage` 안전 탐색(속성·예외 접근자 방어 포함, I2) 통과
- [x] D3 폴백 정책(`quota_exceeded`·일시 `storage_error` 및 생성 시 일시 탐색 오류 재탐색 회복 I1, `security_error`·`unavailable` 세션 고정) 통과
- [x] D4 원본 보호 3가드(미백업 손상 원본 덮어쓰기 차단·재시도 성공 직후 기본 키 실패 M1, 최초 `getItem` 예외 및 `catalog_not_ready` 후 읽기 보호 유지 C2, 미영속 메모리 변경 우선 로드) 통과
- [x] D5 `catalog_not_ready` 손상 미취급 및 백업·초기화·읽기 보호 유지 통과
- [x] D6 직렬화 크기 초과·순환 참조·금지 키·중첩 깊이 초과·필수 필드 누락 및 비유한 숫자(`invalid_schema`, C1) 시 메모리·영구 저장본·폴백 상태 불변 통과
- [x] `logic/` 아래 `cc` 엔진 import 0건 및 `game/tsconfig.json`(ES2017+DOM)·`tsconfig.tests.json`(ES2020+node) `full` 타입 검사 통과
- [x] 정본(`docs/planning/mvp-rewards-save.md`) §4.2 #10 동기화 완료 (M2 반영)

## 수동 테스트 체크리스트

자동 단위 테스트와 타입 검사로 검증할 수 없는 Cocos 에디터 자산 인식 결과만 확인한다.

- [ ] Cocos Creator 에디터로 `game/` 프로젝트를 연 뒤, 신규 스크립트 `game/assets/scripts/logic/shared/StorageAdapter.ts.meta` 파일 1건이 자동 생성되었는지 확인한다.
- [ ] 에디터 스크립트 컴파일 완료 후 콘솔에 TypeScript·임포트 오류와 `Missing Script` 경고가 0건인지 확인한다.
- [ ] 기존 플레이 씬(`main.scene`)을 한 번 열어 기존 동작과 씬 직렬화 참조에 영향이 없는지 확인한다(런타임 배선은 후속 `F188`~`F190` 범위).
