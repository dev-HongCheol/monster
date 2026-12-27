# F186a1 세이브 계약·검증 코어·방어력 순수 로직 QA

- **브랜치:** `feat/f186a1-save-core-defense`
- **대상 슬라이스:** `F186a1` (세이브 계약 `SaveDataV1` · `SaveLogic` · `PlayerDamageLogic.applyDefense`)
- **계획 문서:** [`2026-12-27-f186a1-save-core-defense-plan.md`](../development/sessions/2026-12-27-f186a1-save-core-defense-plan.md)
- **정본:** [`mvp-rewards-save.md`](../planning/mvp-rewards-save.md) · [`mvp-combat-economy.md`](../planning/mvp-combat-economy.md)

---

## Impact Map

이번 슬라이스는 `cc` 엔진 의존이 없는 순수 타입과 순수 로직만 추가·수정하며, `GameManager.ts`나 씬·프리팹에는 아직 배선하지 않는다.

| 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/data/GameTypes.ts` | 수정 | `SaveDataV1`, `GearSlot`, `ItemKind`, `RelicOrigin`, `ItemStatType`, `IItemEffectCondition`, `IItemEffect`, `IItemData`, `ItemInstance`, `IBodyUpgrades`, `CompressionLevel`, `ICodexSaveState`, `RoundEndReason` 타입 추가와 기존 타입 비회귀 |
| `game/assets/scripts/logic/player/PlayerDamageLogic.ts` | 수정 | `applyDefense(rawDamage, totalDefense)` 양수 피해 최소 하한 `1` 및 비정상 입력 처리, 기존 `accumulateDamage`·`tickDamage`·`contactDamagePerTick` 비회귀 |
| `game/assets/scripts/logic/shared/SaveLogic.ts` | 신설 | 초기 생성·복사, UTF-8 `64KiB` 상한 및 비재귀 깊이·오염 키 차단 파서, `serializeSaveData`, 필수 카탈로그 검증과 `catalog_not_ready` 분리, 불변식 검증, `canCommitRound`·`commitRound` 멱등 정산, 내보내기·가져오기 계약 |
| `tests/game/player/PlayerIframe.test.ts` | 수정 | `applyDefense` 정상 차감·하한 `1`·비정상 수치 경계 단위 테스트 |
| `tests/game/shared/SaveLogic.test.ts` | 신설 | 세이브 초기화·파싱·직렬화·원자성 불변식·멱등 정산·크기 및 깊이 상한 단위 테스트 |
| `docs/planning/mvp-rewards-save.md` | 수정 | §4.2 #1(전역 `uid` 중복 엄격 거부)·§4.2 #10(파서·카탈로그·상한 규칙)·§6(`F186a1`·`F186a2` 분할 표) 정본 동기화 |

## 씬/프리팹 변경 사항

이번 슬라이스에는 씬(`.scene`)이나 프리팹(`.prefab`) 변경이 없다. 신규 스크립트 `SaveLogic.ts`는 `logic/shared/` 아래의 순수 TypeScript 모듈이라 어떤 노드에도 부착하지 않는다.

## 에디터 연결 체크리스트

신규·수정 `@property` 필드가 없으므로 인스펙터 연결 작업은 해당 없다.

## 1. 자동 검증 결과

통과 근거 (2026-12-27): `pnpm wf verify` 기준 Biome 통과(723ms), 전체 타입 검사(`full`) 통과(4,451ms), Vitest 전체 스위트 77파일 **2210/2210** 통과(15,406ms, 실패 0 · 스킵 0), 피처 단위 테스트 **49/49** 통과(`PlayerIframe.test.ts` 14/14, `SaveLogic.test.ts` 35/35), 문서 링크 검사(`check-links`, 문서 459개) 깨진 링크 0건.

- [x] `GameTypes.ts` 세이브·장비·유물·마법책·조건부 효과·라운드 종료 사유 타입 비파괴 추가 및 `full` 타입 검사 통과
- [x] `PlayerDamageLogic.applyDefense` 정상 차감·최소 하한 `1`·비정상 수치 경계(`PlayerIframe.test.ts` 14/14) 통과
- [x] `SaveLogic.ts` 초기 생성·깊은 복사·UTF-8 `64KiB`/깊이 `32`/오염 키 차단 파서·`serializeSaveData` 재파싱 안전성·카탈로그 전체 준비 검증(`catalog_not_ready`)·원자성 불변식·`commitRound` 전체 재검증 멱등 정산·내보내기/가져오기(`SaveLogic.test.ts` 35/35) 통과
- [x] `logic/` 아래 `cc` 엔진 import 0건 및 구조 가드(`ScriptsStructureGuard.test.ts`) 포함 전체 회귀 통과
- [x] 정본(`docs/planning/mvp-rewards-save.md`) §4.2 #1·#10·§6 동기화 및 `check-links` 통과

## 수동 테스트 체크리스트

자동 단위 테스트와 타입 검사로 검증할 수 없는 Cocos 에디터 자산 인식 결과만 확인한다.

- [ ] Cocos Creator 에디터로 `game/` 프로젝트를 연 뒤, 신규 스크립트 `game/assets/scripts/logic/shared/SaveLogic.ts.meta` 파일 1건이 자동 생성되었는지 확인한다.
- [ ] 에디터 스크립트 컴파일 완료 후 콘솔에 TypeScript·임포트 오류와 `Missing Script` 경고가 0건인지 확인한다.
- [ ] 기존 플레이 씬(`main.scene`)을 한 번 열어 기존 동작과 씬 직렬화 참조에 영향이 없는지 확인한다(런타임 배선은 후속 `F187`~`F189` 범위).
