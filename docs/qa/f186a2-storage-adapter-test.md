# F186a2 웹 스토리지 폴백·손상 세이브 백업 어댑터(`StorageAdapter`) QA

- **브랜치:** `feat/f186a2-storage-adapter`
- **대상 슬라이스:** `F186a2` (웹 스토리지 폴백·손상 세이브 백업 어댑터 `StorageAdapter`)
- **계획 문서:** [`2026-12-28-f186a2-storage-adapter-plan.md`](../development/sessions/2026-12-28-f186a2-storage-adapter-plan.md)
- **정본:** [`mvp-rewards-save.md`](../planning/mvp-rewards-save.md)

---

## Impact Map

이번 슬라이스는 `cc` 엔진 의존이 없는 순수 스토리지 어댑터 모듈 1개와 단위 테스트 1개, 정본 §4.2 #10 동기화만 다루며, `SaveLogic.ts`·`SaveManager.ts`·씬·프리팹에는 아직 배선하지 않는다.

| 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/logic/shared/StorageAdapter.ts` | 신설 | 저장 키 상수, 최소 동기 저장소 인터페이스(`ISyncStorage`), 예외 분류(`classifyStorageError`), 안전 탐색(`resolveDefaultStorage`), 폴백 회복·고정, 데이터 유실 방지 조건 3가지, `catalog_not_ready` 손상 미취급, 직렬화 실패 불변성 |
| `tests/game/shared/StorageAdapter.test.ts` | 신설 | 기본 로드·저장·방어 복사, 생성자 옵션 가드, 예외 분류·탐색기 바인딩, 폴백 회복·고정, 유실 방지 조건 3가지 전 조합, 카탈로그 미준비 차단, 직렬화 실패 불변성 단위 테스트 |
| `docs/planning/mvp-rewards-save.md` | 수정 | §4.2 #10에 폴백 복구/고정 정책, 데이터 유실 방지 조건 3가지, 저장 실패 불변 규칙 동기화 |

## 씬/프리팹 변경 사항

이번 슬라이스에는 씬(`.scene`)이나 프리팹(`.prefab`) 변경이 없다. 신규 스크립트 `StorageAdapter.ts`는 `logic/shared/` 아래의 순수 TypeScript 모듈이라 어떤 노드에도 부착하지 않는다.

## 에디터 연결 체크리스트

신규·수정 `@property` 필드가 없으므로 인스펙터 연결 작업은 해당 없다.

## 1. 자동 검증 결과

통과 근거 (2026-12-28, 용어·식별자 리워크 후 재검증): `pnpm wf start-verification` 기준 Biome 통과(1,007ms), 전체 타입 검사(`full`) 통과(4,632ms), Vitest 전체 스위트 78파일 **2257/2257** 통과(14,882ms, 실패 0 · 스킵 0), 피처 단위 테스트 **47/47** 통과(`StorageAdapter.test.ts` 47/47, 485ms).

- [x] `StorageAdapter.ts` 정식 세이브 키·최소 동기 저장소 인터페이스(`ISyncStorage`)·생성자 옵션 가드·방어 복사·`classifyStorageError`·`resolveDefaultStorage` 안전 탐색(속성·예외 접근자 방어 포함) 통과
- [x] 폴백 정책(`quota_exceeded`·일시 `storage_error` 및 생성 시 일시 탐색 오류 재탐색 회복, `security_error`·`unavailable` 현재 실행 동안 메모리 모드 유지) 통과
- [x] 데이터 유실 방지 조건 3가지(백업되지 않은 손상 세이브 덮어쓰기 차단·재시도 성공 직후 세이브 키 쓰기 실패, 최초 `getItem` 예외 및 `catalog_not_ready` 후 읽기 보호 유지, 저장소에 미반영된 메모리 변경 우선 로드) 통과
- [x] `catalog_not_ready` 손상 미취급 및 백업·초기화·읽기 보호 유지 통과
- [x] 직렬화 크기 초과·순환 참조·금지 키·중첩 깊이 초과·필수 필드 누락 및 비유한 숫자(`invalid_schema`) 시 메모리·저장된 세이브·폴백 상태 불변 통과
- [x] `logic/` 아래 `cc` 엔진 import 0건 및 `game/tsconfig.json`(ES2017+DOM)·`tsconfig.tests.json`(ES2020+node) `full` 타입 검사 통과
- [x] 정본(`docs/planning/mvp-rewards-save.md`) §4.2 #10 동기화 완료

## 수동 테스트 체크리스트

자동 단위 테스트와 타입 검사로 검증할 수 없는 Cocos 에디터 자산 인식 결과만 확인한다.

- [ ] Cocos Creator 에디터로 `game/` 프로젝트를 연 뒤, 신규 스크립트 `game/assets/scripts/logic/shared/StorageAdapter.ts.meta` 파일 1건이 자동 생성되었는지 확인한다.
- [ ] 에디터 스크립트 컴파일 완료 후 콘솔에 TypeScript·임포트 오류와 `Missing Script` 경고가 0건인지 확인한다.
- [ ] 기존 플레이 씬(`main.scene`)을 한 번 열어 기존 동작과 씬 직렬화 참조에 영향이 없는지 확인한다(런타임 배선은 후속 `F188`~`F190` 범위).
