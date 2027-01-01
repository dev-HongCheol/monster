# F186c1 캘린더 스폰 순수 코어 및 1구역 트랙 데이터 계획

- **작성일:** 2027-01-01
- **브랜치:** `feat/f186c1-calendar-spawn-core`
- **상태:** 사용자 검증 대기 (`user-verification`, 리워크 반영 완료)
- **대상 항목:** `F186c1` ([`next-up.md`](../next-up.md) §1 1순위 `F186`의 기존 `F186c`를 2분할한 1/2 — 전체 `F186a1·F186a2·F186b1·F186b2a·F186b2b·F186c1·F186c2·F186d` 중 6/8, 선행 `F186b2b` 완료)
- **정본:** [`planning/mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#5-신규확장-json-5종-스키마-계약과-참조-무결성) · [`planning/mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#5-1구역-트랙-스폰-공식과-이무기-보스전) — `mvp-rewards-save.md` §6 구현 분할 표를 `F186c1`·`F186c2`로 동기화하고 §5 #3의 구역별 `roundDurationSec` 예약 문구를 제거(§7 기각 기록)하며, `mvp-combat-economy.md` §5.1·§5.2의 1구역 10구간 트랙·체크포인트·도감 압축·스폰 공식을 순수 코어 모듈과 `zone-tracks.json`으로 구현한다
- **독립 코드 리뷰어 권장 모델:** 기본 Gemini 독립 서브에이전트 · `Model: "Gemini Neon (XHigh)"` (`SaveLogic` 카탈로그 데이터 계약 및 핵심 스폰·진행 상태 전이 포함, 프로덕션 코드 250줄 이상)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

`F186a1`부터 `F186b2b`까지 세이브·저장소·성장·경제·16종 마법 데이터와 런타임 스냅샷 계약을 완성했다. 이제 중앙 고정형 MVP의 1구역 10구간(`1-1`~`1-10`) 진행과 도감 기반 스폰 규칙을 담당할 순수 코어와 구역 트랙 데이터가 필요하다.

1. **캘린더 스폰 순수 코어 부재:** 현재 적 스폰 결정은 구 웨이브 기반 [`SpawnDirectorLogic.ts`](../../../game/assets/scripts/logic/enemy/SpawnDirectorLogic.ts)만 존재한다. 피벗 정본([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#52-체크포인트-구역별-도감-압축과-스폰-공식) §5.2)이 정의한 5구간 블록 체크포인트, 구역별 슬라이딩 스폰 풀, 도감 폭 압축(`10 → 8 → 7 → 6종`), 이전 블록 가중치 감쇠(`×0.35`), 목표 요괴 최소 출현 확률 보장(`25%` / `1-10` `20%`), 스폰 간격 공식(`1-1` `1.05s`, 이후 `max(0.25, 0.90 - elapsedSec × 0.0012 - cur × 0.03)`), 처치 관문 진행과 보스 조우 트리거를 계산하는 순수 모듈이 없다.
2. **구역 트랙 데이터(`zone-tracks.json`)와 세이브 검증 어댑터 부재:** [`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts)의 `ISaveValidationCatalog`는 `zoneBossIds`, `checkpointTrackIndices`, `isUnlockPairValid`를 요구하지만, 현재는 테스트 대역으로만 주입된다. 실제 `zone-tracks.json`을 검증해 `SaveLogic`에 넘길 엄격 어댑터가 필요하다.
3. **병행 워크트리와의 파일 충돌 회피:** 별도 워크트리에서 `F206b`(임시 플레이스홀더 후속)와 `F207`(적 분리·돌진 제한)이 `EnemyController.ts`, `EnemyVisualRig.ts`, `SpatialGrid.ts`, `Enemy.prefab`, `enemies.json` 인접 영역을 다루고 있다. 기존 `F186c` 범위를 그대로 진행하면 변경 파일 8~10개·코드 500~800줄로 작은 PR 상한을 넘고 `enemies.json`까지 겹칠 위험이 커진다.

### 1.2 설계 방식 및 분할 대안 비교

- **설계 방식 (자율 판단):** 정본 두 문서에 1구역 10구간 표, 공식, 스키마 계약, `SaveLogic` 인터페이스가 이미 잠겨 있고 단일 순수 모듈·단일 JSON에 응집된 소형 슬라이스이므로 외부 설계 스킬을 부르지 않고 내장 설계 점검으로 직행한다.
- **분할 대안 비교:**

| 대안 | 구성 | 장점 | 단점 | 판정 |
|---|---|---|---|---|
| **A. `F186c1`(스폰·트랙 코어) + `F186c2`(보스·CC·`enemies.json`) 2분할** | 이번 PR은 `GameTypes.ts` 트랙 타입, `CalendarSpawnLogic.ts`, `zone-tracks.json`, `CalendarSpawnLogic.test.ts`만 담고, `BossEncounterLogic`·`StatusEffectLogic.canEnemyAct`·`bosses.json`·`enemies.json` 튜닝은 `F186c2`로 넘긴다 | 핵심 프로덕션 3파일·약 345줄로 작은 PR 기준에 맞고, `Enemy*`·`enemies.json`을 전혀 수정하지 않아 병행 워크트리(`F206b`/`F207`)와 충돌이 0건이다 | PR과 Cocos `.meta` 생성이 1회 늘어나고, 보스 인카운터 코어는 직후 슬라이스(`F186c2`)에서 완성한다 | **채택 (사용자 확정)** |
| **B. `F186c` 단일 PR 유지** | 캘린더 스폰 + 보스 인카운터 + `StatusEffectLogic` + JSON 3종(`zone-tracks`, `bosses`, `enemies`)을 한 PR로 묶는다 | 워크플로 1회로 `F186c`를 끝낸다 | 핵심 파일 8~10개·코드 500~800줄 이상으로 상한을 초과하고 관심사 둘(스폰 트랙·보스 전투)이 섞이며 `enemies.json`이 워크트리와 겹칠 수 있다 | 기각 |

### 1.3 성공 기준

1. [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)는 기존 `ISpawnTableEntry`를 수정하지 않고 구역 트랙·스폰 설정·진행 상태·세이브 어댑터 타입을 추가하며 기존 테스트 회귀가 0건이다.
2. `game/assets/scripts/logic/enemy/CalendarSpawnLogic.ts`가 `cc` import 없이 아래 책임을 순수 함수로 구현하고, [`GrowthValidationLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthValidationLogic.ts)의 검증 헬퍼와 `MAX_COMPRESSION_LV`를 재사용한다.
   - 1구역 10구간(`1-1` `dalgyal` ~ `1-10` `dueokshini`) 슬라이딩 스폰 풀, 도감 압축 폭(`10 → 8 → 7 → 6`), 이전 블록 가중치 감쇠(`×0.35`), 개별 요괴 가중치 배율 합산, 목표 요괴 최소 확률 보장(`25%` / 최종 보스 관문 `20%`), 결정적 난수 적 선택
   - `1-1` 초기 스폰 간격(`1.05s`)과 이후 도달 구간·경과 시간 공식(`max(0.25, 0.90 - elapsedSec × 0.0012 - cur × 0.03)`), 동시 적 상한 도달 시 스폰 일시정지 판정
   - 처치 관문 진행(`1-1`~`1-9` 50마리, `1-10` 100마리), 목표 외 요괴 처치 무시, 보스 조우 발동 후 중복 카운트 차단, `1-5` 돌파 시 `1-6` 체크포인트 해금 및 `1-10` 돌파 시 `reachedTrackIndex = 10`·`reachedZone = 2`·`bossTriggered = true` 산출
   - `buildSaveZoneTrackCatalog` 엄격 어댑터가 `zone-tracks.json`을 전수 검증해 불량 항목 1건이라도 있으면 부분 누락 없이 전체 실패를 반환하고, 성공 시 `SaveLogic.ISaveValidationCatalog`의 `zoneBossIds`·`checkpointTrackIndices`·`isUnlockPairValid`에 그대로 연결되는 계약을 출력한다
3. `game/assets/resources/data/zone-tracks.json`이 정본 §5.1·§5.2 수치를 정확히 담고, 모든 `tracks[].enemyId`가 현행 [`enemies.json`](../../../game/assets/resources/data/enemies.json)에 실존한다.
4. `tests/game/enemy/CalendarSpawnLogic.test.ts`가 실 `zone-tracks.json`·`enemies.json` 교차 검증, `SaveLogic` 왕복 검증, 모든 공식·경계·비유한·재진입 시나리오를 검증하며 `pnpm wf verify`, `check-links`, `check-docs`가 통과한다.
5. [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#6-f186a1d-구현-분할-경계와-후속-핸드오프) §6 분할 표를 `F186c1`·`F186c2`로 동기화하고, §5 #3의 선택적 `roundDurationSec` 예약 문구를 제거해 §7 기각 목록에 남긴다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)):** `§0`에 기존 `F207`(워크트리 진행중)과 함께 연속 후속 `F186c2`(`대기`)를 등록했고, `§1` 1순위 `F186` 설명을 `F186c1 → F186c2 → F186d`로 동기화했다.
- **보관 백로그 키워드 검색:**
  - [`backlog-implement.md`](../backlog-implement.md) `F173`(`roundDurationSec` 구역 JSON 이관 검토): **전제 소멸·폐기 확정(2027-01-01 사용자 결정).** 일반 구역 라운드 제한 시간은 모든 구역 동일하게 [`player.json`](../../../game/assets/resources/data/player.json)의 `roundDurationSec`(`600s`) 단일 설정값만 사용하며 구역별·런타임 선택 분기를 두지 않는다(보스전 30초 타이머만 `F186c2`의 `bosses.json`에서 독립 동작). 따라서 `zone-tracks.json`에 `roundDurationSec` 예약 필드를 두지 않고, `pr-ready` 백로그 정리 시 `F173`을 표에서 삭제한다.
  - [`backlog.md`](../backlog.md) `F189`(도감 캘린더·보스전 본편 연결): `EnemySpawner`·`WaveManager`·HUD 배선은 `F189` 범위이므로 이번 슬라이스에서는 `SpawnDirectorLogic.ts`와 `spawn-table.json`을 유지한다.
- **범위 밖 (비목표):**
  - `BossEncounterLogic`, `StatusEffectLogic.canEnemyAct`, `bosses.json`, `enemies.json` 중앙 고정 수치 튜닝(**연속 후속 `F186c2`**, §6 핸드오프 참조)
  - `BossRewardLogic`, `ItemInventoryLogic`, `items.json`, `DataManager` 신규 JSON 로드·교차 무결성 연결, `PivotRoundLoop.integration.test.ts`(`F186d`)
  - `ko.json`·`en.json`의 `zone.1.name` 키 추가: [`I18nKeyGuard.test.ts`](../../../tests/game/shared/I18nKeyGuard.test.ts)가 코드에서 아직 소비하지 않는 키를 고아 키(`orphan`)로 차단하므로, 구역명 번역 키 등록은 로비·HUD에서 `zone.1.name`을 실제 표시하는 `F188`·`F189`에서 함께 추가한다(이번 슬라이스의 `.ts` 파일에는 `nameKey: 'zone.1.name'` 문자열 리터럴을 두지 않는다).
  - [`docs/planning/enemy-system.md`](../../planning/enemy-system.md) 본문 전면 교체(`F186c2`·`F189` 완료 시점)

---

## 2. 변경 파일과 의존성 경계

| 파일 | 구분 | 역할 | `cc` 의존 |
|---|---|---|---|
| `game/assets/scripts/data/GameTypes.ts` | 수정 | 구역 트랙·스폰 설정·진행 상태·세이브 어댑터 인터페이스 8종 추가 (기존 `ISpawnTableEntry` 무변경) | 없음 |
| `game/assets/scripts/logic/enemy/CalendarSpawnLogic.ts` | 신설 | 체크포인트·슬라이딩 스폰 풀·압축·가중치 감쇠·최소 확률 보장·스폰 간격·처치 관문 전이·엄격 세이브 카탈로그 어댑터 | 없음 |
| `game/assets/resources/data/zone-tracks.json` | 신설 | 한국 1구역 10구간 트랙(`dalgyal`~`dueokshini`)·압축 폭/비용·스폰 공식 데이터 | — |
| `tests/game/enemy/CalendarSpawnLogic.test.ts` | 신설 | 실데이터·`enemies.json`·`SaveLogic` 교차 검증 및 공식·경계·비유한 입력 단위 테스트 | 없음 |
| `docs/planning/mvp-rewards-save.md` | 수정 | §6 분할 표를 `F186c1`·`F186c2`로 동기화, §5 #3 구역별 `roundDurationSec` 예약 제거 및 §7 기각 기록 | — |
| `docs/development/next-up.md` | 수정(기획 완료) | `§0`에 `F186c2` 등록 및 `§1` `F186` 진행 범위 갱신 | — |

**의존성 방향 (단방향 DAG, 순환 참조 0건):**

```
game/assets/scripts/data/GameTypes.ts (트랙·스폰·진행·어댑터 타입)
   ▲                              ▲
   │                              │
SaveLogic.ts (MAX_ID_LENGTH)      │
   ▲                              │
GrowthValidationLogic.ts          │
(MAX_COMPRESSION_LV·검증 헬퍼)     │
   ▲                              │
   └──────────────┬───────────────┘
                  │
       CalendarSpawnLogic.ts (신설 · 순수 함수 · cc import 0건)
                  ▲
       [후속 F186d · F189] DataManager · SaveLogic 카탈로그 조립 · EnemySpawner · WaveManager
```

---

## 3. 모듈별 상세 구현 사양

### 3.1 `GameTypes.ts` — 구역 트랙·스폰 설정·진행 상태·어댑터 타입

> **쉬운 풀이:** 1구역 10구간 데이터 파일(`zone-tracks.json`)의 모양과, 라운드 중에 "지금 몇 구간이고 몇 마리 잡았으며 어떤 요괴가 몇 퍼센트 확률로 나오는가"를 주고받는 공용 타입을 추가한다.

1. `IZoneTrackEntry`: `trackIndex: number`, `enemyId: string`, `unlockKills: number`, `baseWeight: number`, `unlocksNextZoneId?: number`.
2. `IZoneSpawnConfig`: `initialIntervalSec`, `baseIntervalSec`, `minIntervalSec`, `elapsedDecayPerSec`, `trackDecayPerIndex`, `prevBlockWeightMultiplier`, `normalTargetMinProb`, `bossGateTargetMinProb`, `maxEnemies`.
3. `IZoneTrackData`: `zoneId: number`, `nameKey: string`, `bossId: string`, `compressionCosts: readonly number[]`(상위 구역 비용 차등을 위해 구역별 유지), `spawnConfig: IZoneSpawnConfig`, `tracks: readonly IZoneTrackEntry[]`. 모든 구역 공통인 `CHECKPOINT_INTERVAL = 5`와 `COMPRESSION_WIDTHS = [10, 8, 7, 6]`은 JSON 중복 저장을 피하기 위해 `CalendarSpawnLogic.ts` 단일 상수로 둔다.
4. `ICalendarSpawnState`: `readonly zoneId: number`, `readonly checkpointTrackIndex: number`, `readonly currentTrackIndex: number`, `readonly currentTrackKills: number`, `readonly reachedTrackIndex: number`, `readonly reachedZone: number`, `readonly bossTriggered: boolean`.
5. `ICalendarWeightEntry`: `readonly trackIndex: number`, `readonly enemyId: string`, `readonly rawWeight: number`, `readonly probability: number`.
6. `ICalendarProgressResult`: `readonly state: ICalendarSpawnState`, `readonly advanced: boolean`, `readonly unlockedCheckpointTrackIndex: number | null`, `readonly unlockedNextZoneId: number | null`, `readonly bossTriggeredNow: boolean`.
7. `ISaveZoneTrackCatalog`: `zoneBossIds: Record<string, string>`, `checkpointTrackIndices: number[]`, `isUnlockPairValid: (trackIndex: number, zone: number) => boolean`.
8. `BuildSaveZoneTrackCatalogResult`: `{ ok: true; catalog: ISaveZoneTrackCatalog }` 또는 `{ ok: false; errorCode: ZoneTrackCatalogErrorCode; message: string }` 판별 유니온.

---

### 3.2 `CalendarSpawnLogic.ts` — 체크포인트·슬라이딩 풀·확률 보정·스폰 간격·처치 관문

> **쉬운 풀이:** 플레이어가 출격한 체크포인트와 도감 압축·가중치 강화 상태를 받아, 이번 프레임에 어떤 요괴를 몇 초 간격으로 스폰할지와 처치 수에 따라 다음 구간·보스전으로 언제 넘어갈지를 엔진 없이 계산한다.

#### (1) 체크포인트 · 유효 압축 폭

- `listZoneCheckpointTrackIndices(zone: IZoneTrackData): number[]`
  - 구역 `tracks` 중 `trackIndex % CHECKPOINT_INTERVAL === 0`인 실존 트랙 인덱스를 오름차순으로 반환한다(1구역은 `[0, 5]`). 2구역 트랙이 아직 없는 `10`(`2-1`)은 실존 출격 체크포인트 목록에 넣지 않는다.
- `resolveEffectivePoolWidth(compressionLevel: number): number`
  - `compressionLevel`을 `clampInt(lv, 0, MAX_COMPRESSION_LV)`로 정규화하고 모듈 상수 `COMPRESSION_WIDTHS`의 해당 인덱스 값(배열이 짧으면 마지막 원소)을 `Math.max(1, Math.floor(width))`로 반환한다. 1구역 기준 `Lv.0 → 10`, `Lv.1 → 8`, `Lv.2 → 7`, `Lv.3 → 6`.

#### (2) 라운드 진행 상태 생성 및 처치 관문 전이

- `createCalendarSpawnState(zone: IZoneTrackData, checkpointTrackIndex: number): ICalendarSpawnState`
  - 요청된 `checkpointTrackIndex`가 구역 내 실존 체크포인트(`listZoneCheckpointTrackIndices(zone)`)에 있으면 그 값을 쓰고, 유효하지 않으면 구역 첫 트랙 인덱스(`zone.tracks[0].trackIndex`)로 안전 폴백한다.
  - 반환 초기 상태: `zoneId = zone.zoneId`, `checkpointTrackIndex = resolved`, `currentTrackIndex = resolved`, `currentTrackKills = 0`, `reachedTrackIndex = resolved`, `reachedZone = zone.zoneId`, `bossTriggered = false`.
- `recordCalendarKill(state: ICalendarSpawnState, zone: IZoneTrackData, killedEnemyId: string, killCount = 1): ICalendarProgressResult`
  - **보스 발동 후 차단:** `state.bossTriggered === true`이면 즉시 무변화(`advanced: false`, `bossTriggeredNow: false`)를 반환해 보스전 중 카운터 누적과 중복 보스 소환을 막는다.
  - **입력 가드:** `killCount`가 1 이상 안전 정수가 아니거나, `killedEnemyId`가 현재 목표 트랙(`state.currentTrackIndex`)의 `enemyId`와 다르면 무변화를 반환한다.
  - **목표 미달:** `nextKills = state.currentTrackKills + killCount < track.unlockKills`이면 `currentTrackKills`만 증가한 새 상태를 반환한다.
  - **일반 구간 돌파 (`localCur < zone.tracks.length - 1`):**
    - 다음 트랙 `nextTrack = zone.tracks[localCur + 1]`로 전진하고 `currentTrackKills = 0`으로 초기화한다(다음 구간은 다른 요괴 종이므로 초과 킬을 이월하지 않는다).
    - `reachedTrackIndex = Math.max(state.reachedTrackIndex, nextTrack.trackIndex)`.
    - `nextTrack.trackIndex % CHECKPOINT_INTERVAL === 0`이면 `unlockedCheckpointTrackIndex = nextTrack.trackIndex`(예: `1-5` 돌파 시 `5`), 아니면 `null`.
  - **최종 보스 관문 돌파 (`localCur === zone.tracks.length - 1`, 1구역 `1-10` 100마리):**
    - `currentTrackIndex`는 마지막 유효 트랙(`9`)을 유지해 스폰 풀 조회 시 인덱스 범위를 넘지 않게 하고, `currentTrackKills = track.unlockKills`로 고정한다.
    - `nextTrackIndex = track.trackIndex + 1`(`10`), `nextZoneId = track.unlocksNextZoneId ?? state.reachedZone`(`2`).
    - `reachedTrackIndex = Math.max(state.reachedTrackIndex, nextTrackIndex)`, `reachedZone = Math.max(state.reachedZone, nextZoneId)`, `bossTriggered = true`, `bossTriggeredNow = true`, `unlockedNextZoneId = track.unlocksNextZoneId ?? null`.
    - `nextTrackIndex % CHECKPOINT_INTERVAL === 0`이면 `unlockedCheckpointTrackIndex = nextTrackIndex`(`10`)를 함께 알린다.

#### (3) 슬라이딩 스폰 풀 가중치 · 최소 확률 보장 · 결정적 선택

- `computeSpawnPoolWeights(zone: IZoneTrackData, state: Pick<ICalendarSpawnState, 'checkpointTrackIndex' | 'currentTrackIndex'>, compressionLevel: number, enemyWeightMultipliers?: Readonly<Record<string, number>>): ICalendarWeightEntry[]`
  - 구역 내 현재 인덱스 `localCur`와 체크포인트 인덱스 `checkpointLocalIdx`를 `[0, zone.tracks.length - 1]` 범위로 안전 해석한다.
  - 슬라이딩 창 `[windowStart .. localCur]` (`windowStart = Math.max(0, localCur - effectiveWidth + 1)`)의 모든 트랙을 순회한다.
  - 원시 가중치 계산:
    - `base = safeNonNegative(track.baseWeight)`
    - `codexMult`: `enemyWeightMultipliers`에서 `isValidId(track.enemyId) && hasOwn(...)`으로 읽되 유한 양수가 아니면 `1` 폴백 (`GrowthStatLogic.IRoundCodexSnapshot.enemyWeightMultipliers`와 직접 호환)
    - `blockMult`: `j < checkpointLocalIdx`이면 `zone.spawnConfig.prevBlockWeightMultiplier`(`0.35`), 아니면 `1`
    - `rawWeight = base * codexMult * blockMult`
  - 최소 확률 보정:
    - 목표 요괴는 항상 창의 마지막 원소(`j === localCur`).
    - 보스 관문 구간(`localCur === zone.tracks.length - 1`)은 `bossGateTargetMinProb`(`0.20`), 그 외 일반 구간은 `normalTargetMinProb`(`0.25`)을 `[0, 1]`로 클램프해 `minProb`으로 쓴다.
    - 창 길이가 1이거나 나머지 항목 가중치 합 `otherTotal <= 0`이면 목표 요괴 확률 `1`, 나머지 `0`.
    - `baseTargetProb = targetRaw / (targetRaw + otherTotal)`이 `>= minProb`이면 보정 없이 `rawWeight / totalRaw`를 그대로 쓴다.
    - `baseTargetProb < minProb`이면 목표 요괴에 `minProb`을 배정하고, 나머지 항목 `i`에는 `(1 - minProb) * (rawWeight[i] / otherTotal)`을 배정해 나머지 간 상대 비율을 유지하고 총합 `1.0`을 보장한다.
- `selectCalendarEnemyId(entries: readonly ICalendarWeightEntry[], roll: number): string`
  - 빈 배열이면 `''`.
  - `safeRoll = Number.isFinite(roll) ? Math.min(Math.max(0, roll), 1) : 0`.
  - `safeRoll >= 1`이거나 루프 끝까지 누적합을 넘지 못한 경우 마지막 양수 확률 항목(없으면 마지막 항목)을 반환해 부동소수점 반올림 경계에서도 빈 문자열이 나오지 않게 한다.

#### (4) 스폰 간격 및 동시 적 상한 판정

- `computeSpawnInterval(zone: IZoneTrackData, currentTrackIndex: number, elapsedSec: number): number`
  - `localCur`를 `[0, zone.tracks.length - 1]`로 정규화하고, `safeElapsed = safeNonNegative(elapsedSec)`.
  - `localCur === 0`(구역 첫 구간, `1-1`)이면 `Math.max(minIntervalSec, initialIntervalSec)` (`1.05s`)를 반환한다.
  - `localCur >= 1`이면 `Math.max(minIntervalSec, baseIntervalSec - safeElapsed * elapsedDecayPerSec - localCur * trackDecayPerIndex)`를 반환한다.
- `shouldPauseSpawn(activeEnemyCount: number, zone: IZoneTrackData): boolean`
  - `activeEnemyCount`가 비유한·음수면 `false`가 아니라 안전하게 `activeEnemyCount >= zone.spawnConfig.maxEnemies`를 판정하되, 비유한(`NaN`·`Infinity`) 입력은 폭주 방지를 위해 `true`(일시정지)로 처리한다.

#### (5) 세이브 검증 카탈로그 어댑터 (`buildSaveZoneTrackCatalog`)

> **쉬운 풀이:** `zone-tracks.json`에 오타나 빠진 숫자가 하나라도 있으면 부분만 살려 정상 세이브를 손상으로 오인하지 않도록 전체를 거부하고, 정상일 때만 `SaveLogic`이 바로 쓸 수 있는 구역 보스 맵·출격 체크포인트 목록·해금 쌍 검증 함수를 만들어 돌려준다.

- `buildSaveZoneTrackCatalog(zones: readonly IZoneTrackData[], validEnemyIds?: readonly string[]): BuildSaveZoneTrackCatalogResult`
  - 검증 규칙(1건이라도 실패 시 전체 `{ ok: false, errorCode, message }`):
    1. `zones`가 비어 있지 않은 배열이며 각 원소가 일반 객체인가
    2. `zoneId`가 1 이상 안전 정수·중복 없음·`zoneId === 1` 필수 포함
    3. `nameKey`·`bossId`가 `isValidId` 통과 및 구역 간 `bossId` 중복 없음
    4. `compressionCosts` 길이 `MAX_COMPRESSION_LV`(`3`) 이상, 모든 원소 0 이상 안전 정수 (공통 `CHECKPOINT_INTERVAL`·`COMPRESSION_WIDTHS`는 JSON 검증 대상에서 제외)
    5. `spawnConfig` 모든 필드가 유효한 양수/비음수/확률(`[0, 1]`)/`minIntervalSec <= initialIntervalSec`·`baseIntervalSec`·`maxEnemies >= 1` 조건 충족
    6. `tracks`가 비어 있지 않고, 구역을 `zoneId` 오름차순으로 이었을 때 전역 `trackIndex`가 `0`부터 빠짐없이 1씩 연속 증가하며, 각 항목의 `enemyId`(`validEnemyIds` 제공 시 교차 포함)·`unlockKills >= 1`·`baseWeight > 0`·선택 `unlocksNextZoneId` 마지막 트랙 전용 및 비-마지막 구역 경계 일치(`unlocksNextZoneId === nextZone.zoneId`)가 유효한가
  - 내부 검증은 4단계 헬퍼(`buildValidEnemySet`, `validateAndCollectZones`, `validateZoneTracksAndCollectRanges`, `createUnlockPairValidator`)로 분리한다.
  - 성공 시 반환하는 `isUnlockPairValid(trackIndex, zone)`:
    - 안전 정수가 아니거나 `trackIndex < 0`·`zone < 1`이면 `false`.
    - 어떤 구역의 `[startTrackIndex .. endTrackIndex]` 안에 `trackIndex`가 있으면 `zone === thatZone.zoneId`.
    - 마지막 구역의 끝 트랙에 `unlocksNextZoneId`가 정의되어 있고 `trackIndex === endTrackIndex + 1`이면 `zone === unlocksNextZoneId`.
    - 그 외(범위 초과 트랙 등)는 모두 `false`.
    - 1구역(`0..9`, 끝 트랙 `unlocksNextZoneId: 2`) 기준: `(0..9, 1) => true`, `(10, 2) => true`, `(10, 1) => false`, `(5, 2) => false`, `(11, 2) => false`.

---

### 3.3 `zone-tracks.json` — 한국 1구역 10구간 데이터

> **쉬운 풀이:** 1구역 달걀귀신(`1-1`)부터 두억시니(`1-10`)까지의 순서·해금 처치 수·기본 가중치와 체크포인트·압축·스폰 간격 수치를 코드 밖에 데이터로 분리한다.

- `zoneId: 1`, `nameKey: "zone.1.name"`, `bossId: "imugi"`, `compressionCosts: [600, 1800, 4500]`
- 공통 규칙 `CHECKPOINT_INTERVAL = 5`, `COMPRESSION_WIDTHS = [10, 8, 7, 6]`은 `CalendarSpawnLogic.ts` 단일 상수로 관리하며 JSON에 두지 않는다.
- `spawnConfig`: `initialIntervalSec: 1.05`, `baseIntervalSec: 0.9`, `minIntervalSec: 0.25`, `elapsedDecayPerSec: 0.0012`, `trackDecayPerIndex: 0.03`, `prevBlockWeightMultiplier: 0.35`, `normalTargetMinProb: 0.25`, `bossGateTargetMinProb: 0.2`, `maxEnemies: 60`
- `tracks`: `0: dalgyal (50, 10)` → `1: cheonyeo (50, 12)` → `2: eodukshini (50, 14)` → `3: geuseundae (50, 16)` → `4: jangsanbeom (50, 18)` → `5: yacha (50, 20)` → `6: bulgasari (50, 22)` → `7: kumiho (50, 24)` → `8: mulgwisin (50, 26)` → `9: dueokshini (100, 28, unlocksNextZoneId: 2)`
- 일반 라운드 제한 시간은 모든 구역 동일하게 `player.json`의 `roundDurationSec`(`600s`) 단일 설정값만 사용하므로 `zone-tracks.json`에 별도 타이머 필드를 두지 않는다.

---

## 4. 테스트 계획 (`tests/game/enemy/CalendarSpawnLogic.test.ts`)

1. **실데이터 및 교차 무결성:**
   - `zone-tracks.json`을 직접 읽어 `buildSaveZoneTrackCatalog(zones, enemies.map(e => e.id))`가 `{ ok: true }`로 통과하고 `zoneBossIds = { '1': 'imugi' }`, `checkpointTrackIndices = [0, 5]`를 산출하는지 검증
   - `zone-tracks.json`의 `compressionCosts`가 `EconomyLogic.DEFAULT_ZONE_COMPRESSION_COSTS`와 일치하는지 검증
   - `isUnlockPairValid`가 `(0, 1)`·`(5, 1)`·`(9, 1)`·`(10, 2)`를 허용하고 `(10, 1)`·`(5, 2)`·`(11, 2)`·`(-1, 1)`·`(0, 0)`·비정수를 거부하는지 검증
   - `SaveLogic.parseSaveData` / `commitRound`에 `buildSaveZoneTrackCatalog` 결과를 실제 주입해 초기 세이브 생성·`1-5` 돌파(`reachedTrackIndex: 5, reachedZone: 1`)·`1-10` 돌파(`reachedTrackIndex: 10, reachedZone: 2`) 왕복 호환 검증
2. **슬라이딩 스폰 풀 · 압축 · 감쇠 · 최소 확률 보장:**
   - 압축 Lv.0~3별 풀 크기(`10, 8, 7, 6`)와 시작/끝 인덱스(`1-10`에서 `0..9`, `2..9`, `3..9`, `4..9`) 검증
   - `1-1` 출격 vs `1-6` 출격 시 이전 블록(`0..4`) `×0.35` 감쇠 적용/미적용 비교
   - 목표 요괴 보정 전 확률이 최소치 미만인 구간(`1-10` 압축 Lv.0 보정 전 `28/190 ≈ 14.74% < 20%`, `1-8` 압축 Lv.0 보정 전 `24/136 ≈ 17.65% < 25%`)에서 정확히 `20%`/`25%` 보장되고 나머지 상대 비율이 보존되며 합이 `1.0`인지 검증
   - 목표 요괴 보정 전 확률이 이미 최소치 이상인 구간(`1-2`, 또는 도감 가중치 Lv.10 강화 시)에서는 최소치로 깎이지 않고 보정 전 비율을 유지하는지 검증
   - `selectCalendarEnemyId` 경계(`roll = 0`, 누적 경계, `roll = 0.999999`, `roll = 1`, `roll = -0.1`, `roll = NaN`) 결정성 검증
3. **스폰 간격 · 상한 · 처치 관문 전이:**
   - `1-1`(`cur = 0`)에서 경과 시간과 무관하게 `1.05s`, `1-2`(`cur = 1, t = 0`)에서 `0.87s`, `1-6` 재출격(`cur = 5, t = 0`)에서 `0.75s`, 고경과 시간에서 `0.25s` 하한 클램프 검증
   - `shouldPauseSpawn`: `59 → false`, `60 → true`, `61 → true`, `NaN → true`
   - `recordCalendarKill`: 비목표 요괴 처치 무시, `1-1`~`1-4` 50킬 진행, `1-5` 50킬 돌파 시 `unlockedCheckpointTrackIndex === 5`, `1-10` 100킬 돌파 시 `reachedTrackIndex === 10`·`reachedZone === 2`·`bossTriggered === true`·`bossTriggeredNow === true`, 발동 후 추가 킬 완전 차단(중복 소환 0건)
4. **엄격 어댑터 실패 케이스:**
   - 빈 배열, `zoneId: 1` 누락, 중복 `zoneId`/`bossId`, 금지 키(`__proto__`), 비연속 `trackIndex`, 미존재 `enemyId`, `compressionCosts` 길이 부족·음수, `minIntervalSec > baseIntervalSec`, 확률 범위 초과(`> 1`) 각각 `{ ok: false }` 반환 검증

---

## 5. 설계 완료 후 PR 크기 재점검

완성된 설계 사양 기준으로 PR 크기를 다시 측정했다.

- **핵심 변경 파일 수:** 프로덕션 코드·데이터 **3개** (`GameTypes.ts`, `CalendarSpawnLogic.ts`, `zone-tracks.json`) + 테스트 **1개** (`CalendarSpawnLogic.test.ts`) + 문서 **2개** (`mvp-rewards-save.md`, `next-up.md`) → 권장 상한(핵심 5~8개) 이내.
- **예상 프로덕션 코드 줄 수:** `GameTypes.ts` 추가 약 80줄 + `CalendarSpawnLogic.ts` 실행 코드 약 250줄(주석 포함 약 330줄) = **약 330줄** (순수 데이터 `zone-tracks.json` 약 85줄, 테스트 약 340줄 별도) → 권장 상한(300~400줄) 이내.
- **관심사 수:** **1개** (캘린더 스폰 순수 코어와 구역 트랙 데이터).
- **판정:** **단일 슬라이스 유지 확정** (`F186c` → `F186c1` / `F186c2` 2분할 기준).
- **Cocos 에디터 `.meta` 확인 필요:** 신규 파일 2개(`CalendarSpawnLogic.ts`, `zone-tracks.json`)가 `game/assets/` 아래 추가되므로 `user-verification`에서 에디터로 신규 `.meta` 2건을 생성해 커밋한다.

---

## 6. 연속 후속 핸드오프 (`F186c2` — 보스 인카운터·CC 행동 가드·보스/적 데이터)

`F186c1` 머지 직후 이어받을 `F186c2` 범위와 계약을 남긴다([`next-up.md`](../next-up.md) `§0` 등록 완료).

- **소유 모듈·데이터:**
  1. `game/assets/scripts/data/GameTypes.ts`: 보스 데이터(`IBossData`, `IBossWeakPointData`, `IBossRightMobSpawnData`, `IBossCcResistanceData`) 및 보스 전투 상태·이벤트 타입 추가
  2. `game/assets/scripts/logic/combat/StatusEffectLogic.ts`: `canEnemyAct(strength: ControlStrength): boolean` 추가 (`Stun`·`Freeze` 모두 `false`, 접촉 피해 차단 `dealsContactDamage`는 `Freeze`만 `false` 유지)
  3. `game/assets/scripts/logic/enemy/BossEncounterLogic.ts` (신설): 30초 보스 타이머, 부위 약점 노출(`3.0s` / `15.0s` 주기)·충전(`4.5s`)·파괴(`1,800` HP → 최대 HP `10%` 고정 파쇄 피해 + `4.0s` 그로기 받는 피해 `×1.5`)·실패 강공격(`max(25, 65 - floor(totalDefense × 0.5))`), 보스 CC 저항(`Stun`/`Freeze` 면역, `Slow` 공격 쿨다운 `+20%`·지속 `50%`), 우측 잡몹 상한 `18`·주기 `2.2s`·SP `0`, 동시 프레임 승패 우선순위(`Victory > Death > Timeout`), 격파 기본 SP 보상 공식(두억시니 SP 도감 레벨 곱연산 연동), `buildSaveBossCatalog` 어댑터(`ISaveValidationBossInfo` 직결)
  4. `game/assets/resources/data/bosses.json` (신설): 1구역 `imugi` 보스 정의 (`mvp-combat-economy.md` §5.3 + `mvp-rewards-save.md` §5 #4)
  5. `game/assets/resources/data/enemies.json` (수치 튜닝): `mvp-combat-economy.md` §5.1 중앙 고정 환경 HP·공격·`spDrop` 수치 반영 (착수 전 `F206b`/`F207` 워크트리 병합 상태 확인 필수)
- **선행 조건:** `F186c1` 완료 (본 슬라이스의 `zone-tracks.json` `bossId: "imugi"`와 `bosses.json`을 교차 검증한다).
