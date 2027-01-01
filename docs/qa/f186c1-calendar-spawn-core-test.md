# F186c1 캘린더 스폰 순수 코어 및 1구역 트랙 데이터 QA 체크리스트

- **대상 브랜치:** `feat/f186c1-calendar-spawn-core`
- **날짜:** 2027-01-01
- **슬라이스:** `F186c1` (기존 `F186c` 2분할 중 1/2 — 캘린더 스폰 순수 코어 및 `zone-tracks.json`)
- **계획 문서:** [`2027-01-01-f186c1-calendar-spawn-core-plan.md`](../development/sessions/2027-01-01-f186c1-calendar-spawn-core-plan.md)
- **신규 에셋 / `.meta` 생성:** 있음 — 인게임 검증 시 Cocos Creator 3.8 에디터가 아래 신규 스크립트·데이터 JSON의 `.meta` 2건을 자동 생성한다
  - `game/assets/scripts/logic/enemy/CalendarSpawnLogic.ts.meta`
  - `game/assets/resources/data/zone-tracks.json.meta`

---

## Impact Map

파일을 수정했을 때 해당 행의 확인 범위를 다시 점검한다.

| 영역 | 변경 파일 | 확인 범위 |
|---|---|---|
| 공용 데이터 타입 | [`GameTypes.ts`](../../game/assets/scripts/data/GameTypes.ts) | `IZoneTrackEntry`·`IZoneSpawnConfig`·`IZoneTrackData`·`ICalendarSpawnState`·`ICalendarWeightEntry`·`ICalendarProgressResult`·`ISaveZoneTrackCatalog`·`BuildSaveZoneTrackCatalogResult` 추가, 기존 `ISpawnTableEntry` 무변경 |
| 캘린더 스폰 순수 코어 | `game/assets/scripts/logic/enemy/CalendarSpawnLogic.ts` | `cc` import 없음, 체크포인트 목록·압축 폭·슬라이딩 스폰 풀·이전 블록 `×0.35` 감쇠·최소 확률 보장(`25%`/`20%`)·결정적 선택·스폰 간격(`1.05s` 및 감쇠식)·동시 적 상한 정지·처치 관문 전이·엄격 `buildSaveZoneTrackCatalog` 어댑터 |
| 1구역 트랙 데이터 | `game/assets/resources/data/zone-tracks.json` | 1구역 10구간(`dalgyal`~`dueokshini`)·해금 처치 수·가중치·체크포인트 간격(`5`)·압축 폭(`[10, 8, 7, 6]`)·압축 비용(`[600, 1800, 4500]`)·스폰 공식 상수, `roundDurationSec` 미포함 |
| 단위 테스트 | [`CalendarSpawnLogic.test.ts`](../../tests/game/enemy/CalendarSpawnLogic.test.ts) | 실 `zone-tracks.json`·`enemies.json` 교차 검증, `EconomyLogic.DEFAULT_ZONE_COMPRESSION_COSTS` 일치, `SaveLogic` 왕복 검증, 슬라이딩 풀·최소 확률·간격·처치 전이·엄격 어댑터 실패 케이스 검증 |
| 정본 동기화 | [`mvp-rewards-save.md`](../planning/mvp-rewards-save.md) | §6 분할 표 `F186c1`·`F186c2` 반영, §5 #3 구역별 `roundDurationSec` 예약 문구 제거 및 §7 기각 기록 |

---

## 씬/프리팹 변경 사항

없음. 이번 슬라이스는 `main.scene`·`menu.scene`·프리팹을 수정하지 않으며 `EnemySpawner`·`WaveManager`·HUD 연결은 후속 본편 배선(`F189`)에서 다룬다.

---

## 에디터 연결 체크리스트

신규 `@property` 및 씬·프리팹 슬롯 연결은 없다. 단, `game/assets/` 아래 신규 파일 2개가 추가되므로 `user-verification` 단계에서 Cocos Creator 3.8 에디터를 열어 아래 `.meta` 파일 2건이 자동 생성되는지 확인한다.

- [ ] `game/assets/scripts/logic/enemy/CalendarSpawnLogic.ts.meta` 자동 생성 확인
- [ ] `game/assets/resources/data/zone-tracks.json.meta` 자동 생성 확인

---

## 1. 자동 검증

**통과 근거:** 2027-01-01 (리뷰 1차 지적 반영 후) · 피처 15/15 통과 · 전체 스위트 2,363/2,363 통과 (파일 83개, 실패 0, 스킵 0 · `biome` 통과 · `typecheck` full 통과).

- [x] `pnpm exec biome check` — 통과 (`758ms`)
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과 (`4,599ms`)
- [x] `pnpm exec vitest run` — 파일 83개 · 2,363/2,363 통과 (실패 0, 스킵 0, `13,512ms`)
- [x] `node .claude/workflow.mjs check-links` — 깨진 링크 없음 (문서 523개)
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합 (phase 6개 + README.md)

---

## 수동 테스트 체크리스트

순수 코어와 데이터 JSON 슬라이스라 신규 인게임 UI·전투 흐름은 아직 연결되지 않았다. Cocos 에디터 로드 무결성만 확인한다.

- [ ] Cocos Creator 3.8 에디터를 열었을 때 `CalendarSpawnLogic.ts` 컴파일 오류나 콘솔 에러가 없다
- [ ] `zone-tracks.json`이 `resources/data` 아래 정상 JSON 에셋으로 인식된다
- [ ] 기존 플레이 씬(`main.scene`) 실행 시 구 스폰 경로(`spawn-table.json`·`SpawnDirectorLogic`) 회귀가 없다
