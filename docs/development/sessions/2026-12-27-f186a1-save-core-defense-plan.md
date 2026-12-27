# F186a1 세이브 계약·검증 코어·방어력 순수 로직 계획

- **작성일:** 2026-12-27
- **브랜치:** `feat/f186a1-save-core-defense`
- **상태:** 확정 대기 (`gstack-plan-eng-review` + Codex 외부 리뷰 통과, D1·D2·D5·D6 확정; `StorageAdapter`와 D3·D4는 `F186a2`로 분할 핸드오프)
- **대상 항목:** `F186a1` ([`next-up.md`](../next-up.md) §1 1순위 `F186`의 기존 `F186a`를 2분할한 1/2 — 전체 `F186a1·F186a2·F186b·F186c·F186d` 5분할 중 1/5, 선행 `F185a`·`F185b` 완료)
- **정본:** [`planning/mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) · [`planning/mvp-combat-economy.md`](../../planning/mvp-combat-economy.md) — `SaveDataV1` 계약·원자성 불변식·`serializeSaveData`·`commitRound`와 `PlayerDamageLogic.applyDefense` 방어력 하한을 순수 코어 코드로 구현하고, 확정된 정책(D1·D2·D5·D6)과 `F186a1`·`F186a2` 분할 경계를 정본 §4.2·§6에 반영한다
- **독립 코드 리뷰어:** `gpt` 확정 (`node .claude/workflow.mjs set-reviewer gpt` 기록 완료)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

`F185a`와 `F185b`에서 중앙 고정형 MVP의 전투·경제 정본([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md))과 보상·장비·세이브·JSON 정본([`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md))이 확정되었다. 이제 `F186` 순수 코어와 데이터 구현으로 넘어가야 하며, 그 첫 단계인 `F186a1`은 후속 `F186a2`, `F186b~d`, `F188~F190` 3병렬 레인이 공통으로 의존할 **타입 계약, 세이브 원자성 검증, 정산 멱등성, 직렬화 크기 검증, 방어력 계산**을 잠그는 토대 슬라이스다.

1. **공통 세이브·아이템 타입 부재:** 현재 [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)에는 피벗 이전의 전투·카드·적 타입만 있고, `SaveDataV1`, `GearSlot`, `ItemInstance`, `IItemEffect`·`IItemEffectCondition`, `IItemData`, `RoundEndReason` 같은 신규 계약 타입이 없다.
2. **세이브 파싱·원자성·정산 멱등성 코어 부재:** 라운드 종료 경로 4종(보스 격파·타이머 만료·사망·보스 타임아웃)의 통일 정산, `lastCommittedRoundId` 중복 정산 차단, 2단계 보상 대기열(`pendingBossDrops`), 전역 `uid` 유일성, `spell_book` 통합 20칸 인벤토리, `64KiB` 상한과 프로토타입 오염(`__proto__`·`constructor`·`prototype`) 차단을 보장하는 순수 로직이 없다.
3. **방어력 하한 계산 부재:** 현재 [`PlayerDamageLogic.ts`](../../../game/assets/scripts/logic/player/PlayerDamageLogic.ts)에는 피격 무적 창(i-frame)과 틱당 최대 피해 누적 함수만 있고, 방어력 차감 시 음수 피해 회복과 0 피해 무적을 막는 `applyDefense` 함수가 없다.

### 1.2 분할 배경과 대안 비교

원래 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#6-f186a1d-구현-분할-경계와-후속-핸드오프) §6은 `SaveLogic`과 `StorageAdapter`를 `F186a` 단일 슬라이스로 묶었다. 그러나 설계 리뷰(`gstack-plan-eng-review` + Codex 외부 리뷰)를 거치며 D1~D6 방어 로직이 확정되자, 두 모듈을 한 PR에 담을 때 프로덕션 코드가 약 800~1,100줄, 테스트가 약 700~1,000줄로 프로젝트 권장 상한(300~400줄)을 크게 넘기게 되었다. 또한 `SaveLogic`(상태 없는 순수 파서·불변식·정산 함수)과 `StorageAdapter`(브라우저 저장소 예외 폴백과 3종 원본 보호 플래그를 관리하는 상태 머신)는 관심사와 실패 모드가 뚜렷이 갈린다. 리뷰 정밀도를 높이고 작은 PR 규율을 지키기 위해 **`F186a1`(타입·`SaveLogic`·`applyDefense`)과 `F186a2`(`StorageAdapter`)로 2분할**한다.

| 대안 | 구성 | 장점 | 단점 | 채택 |
|---|---|---|---|---|
| **A. `F186a1`(타입·`SaveLogic`·`applyDefense`) + `F186a2`(`StorageAdapter`) 2분할 및 `logic/shared/` 배치 + 필수 카탈로그 주입** | 신규 순수 로직 `SaveLogic.ts`를 기존 `logic/shared/` 폴더에 배치하고, `F186b~d` JSON 데이터는 필수 인터페이스(`ISaveValidationCatalog`)로 주입받으며(미준비 시 `catalog_not_ready`로 손상과 분리), 브라우저 스토리지 폴백·백업 상태 머신(`StorageAdapter.ts`)은 연속 후속 `F186a2`로 분리한다 | 핵심 소스 3개·테스트 2개로 PR 크기와 리뷰 밀도가 크게 줄고, 새 도메인 폴더와 폴더 `.meta` 추가 없이 [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts) 규약을 그대로 지키며, `SaveLogic.serializeSaveData` 계약을 먼저 잠가 `F186a2`가 안전하게 재사용할 수 있다 | `F186a2`를 위한 워크플로 1회와 Cocos `.meta` 확인 1회가 추가되고, `F186a1` 테스트에 최소 카탈로그 대역(fixture)을 정의해야 한다 | **채택** |
| **B. `SaveLogic.ts`와 `StorageAdapter.ts`를 `F186a` 단일 PR로 유지** | 두 모듈과 테스트 3개를 한 PR에 묶어 구현한다 | 워크플로와 `.meta` 확인이 1회로 줄고 정본 §4.2 전체를 한 번에 갱신한다 | 프로덕션 800~1,100줄·테스트 700~1,000줄 규모에 서로 다른 두 고밀도 관심사가 섞여 독립 코드 리뷰 누락과 리워크 위험이 커진다 | 기각 |
| **C. `logic/save/` 도메인 폴더 신설 또는 `items.json` 등 더미 JSON 선행 생성** | 새 도메인 폴더를 만들거나 `F186b~d` JSON 파일을 미리 만들어 직접 참조한다 | 카탈로그 주입 인터페이스가 단순해진다 | 폴더 과분할 및 폴더 `.meta` 추가 관리가 생기고, `F186b~d` 분할 경계를 무너뜨려 이중 작업이 발생한다 | 기각 |

### 1.3 성공 기준

1. `GameTypes.ts`에 `GearSlot`, `ItemKind`, `RelicOrigin`, `ItemStatType`, `IItemEffectCondition`, `IItemEffect`, `IItemData`, `ItemInstance`, `IBodyUpgrades`, `CompressionLevel`, `ICodexSaveState`, `SaveDataV1`, `RoundEndReason`이 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#4-세이브-계약-savedatav1-원자성-불변식과-storageadapter) §4·§5.1과 일치하게 추가되며 기존 타입·코드 회귀가 0건이다.
2. `PlayerDamageLogic.applyDefense(rawDamage, totalDefense)`가 `rawDamage`가 `0` 이하이거나 비유한 숫자일 때 `0`을 반환하고, `totalDefense`가 음수이거나 비유한 숫자일 때 `0`으로 간주하며, 유한 양수 피해에 방어력을 적용하되 최소 `1`을 보장한다([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#42-방어력-하한과-라운드-시작-스냅샷-합산식) §4.2).
3. `SaveLogic.ts`가 Cocos(`cc`) 의존 없이 초기 세이브 생성, 안전 직렬화(`serializeSaveData` — UTF-8 `64KiB` 상한 검증 포함), 안전 JSON 파싱(`64KiB` UTF-8 상한·중첩 깊이 `32` 상한·`__proto__`/`constructor`/`prototype` 키 차단), `F186a1` 소유 불변식 검증(전역 `uid` 유일성·`20`칸 보관 및 `spell_book` 장착 금지·필수 스키마 타입·`clearedBossIds`/`lastCommittedRoundId`·해금 쌍 정합성·필수 카탈로그 검증과 `catalog_not_ready` 분리·ID `64`자 및 대기열 `10`칸 상한), `commitRound` 멱등 정산(4종 종료 경로·`boss_victory`의 `dropRolls` 필수 드랍·`pendingBossDrops` 2단계·`lastCommittedRoundId` 재진입 및 `canCommitRound` 재추첨 차단 가드·커밋 직전 `64KiB` 검증), Export/Import 문자열 계약을 제공한다.
4. 신규·확장 단위 테스트([`PlayerIframe.test.ts`](../../../tests/game/player/PlayerIframe.test.ts)·`SaveLogic.test.ts`)와 `pnpm wf verify`(전체 타입 검사·린트·전체 테스트), `check-links`, `check-docs`가 통과하며, Cocos 에디터에서 신규 `SaveLogic.ts.meta` 1건 생성과 `Missing Script 0건`을 확인한다.
5. 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) §4.2 #1·#10(파서·카탈로그·상한 몫)과 §6(`F186a` → `F186a1`·`F186a2` 분할 표)이 확정 결정과 일치하도록 갱신되며, `F186a2`로 인계할 D3·D4 결정과 인터페이스가 빠짐없이 기록된다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)) 확인:** `§1` 1순위 **`F186`**(`진행중`, `F186a1` 착수) 및 `§0` 연속 후속 **`F186a2`**(`대기` 등재 완료, `F186a1` `pr-ready` 시 `열림`으로 확정 예정).
- **보관 백로그 키워드 검색 확인:** [`backlog.md`](../backlog.md)의 `B1`·`B8`은 `F186b` 대상, `F143`은 적 겹침 분리(무관). [`backlog-implement.md`](../backlog-implement.md)의 `F173`은 `F186c`/`F189`의 `zone-tracks.json` 단계 검토 대상, `F181`은 주석 `§` 정리(별건). 이번 슬라이스에서 닫는 보관 백로그 항목은 없다.
- **범위 밖 (비목표):**
  - `StorageAdapter.ts`와 `StorageAdapter.test.ts` — 브라우저 `localStorage` 안전 접근·`SecurityError`/`QuotaExceededError` 인메모리 폴백·손상 원본 백업(`monster_save_v1_corrupt_backup`)·D3·D4 보호 상태 머신(**연속 후속 `F186a2`**, §6 핸드오프 참조)
  - `GrowthStatLogic`·`spells.json` 16종 개편·기존 연동 테스트 7종 전환(`F186b`)
  - `CalendarSpawnLogic`·`BossEncounterLogic`·`StatusEffectLogic.canEnemyAct`·`enemies.json`/`zone-tracks.json`/`bosses.json`(`F186c`)
  - `BossRewardLogic`·`ItemInventoryLogic`(장착·교체·해제·마법책 소비·`resolvePendingDrops`·판매)·`items.json`·`DataManager` 로드·`PivotRoundLoop.integration.test.ts`(`F186d`)
  - `GameManager.ts`에 `applyDefense` 및 `SaveManager` 런타임 배선(`F187`~`F189`), 로비·정산 UI(`F188`·`F190`)

---

## 2. 변경 파일과 의존성 경계

| 파일 | 구분 | 역할 | `cc` 의존 |
|---|---|---|---|
| `game/assets/scripts/data/GameTypes.ts` | 수정 | 세이브(`SaveDataV1`)·장비/유물/마법책(`ItemInstance`·`IItemData`·`IItemEffect`)·라운드 종료 사유(`RoundEndReason`) 타입 추가 | 없음 |
| `game/assets/scripts/logic/player/PlayerDamageLogic.ts` | 수정 | 방어력 차감 및 양수 피해 최소 하한 `1` 함수 `applyDefense` 추가 | 없음 |
| `game/assets/scripts/logic/shared/SaveLogic.ts` | 신설 | `SaveDataV1` 초기 생성, 키 오염·중첩 깊이·바이트 상한 차단 파서, 안전 직렬화(`serializeSaveData`), 원자성 불변식 검증기, `canCommitRound`·`commitRound` 멱등 정산, Export/Import 헬퍼 | 없음 |
| `tests/game/player/PlayerIframe.test.ts` | 수정 | `applyDefense` 정상·경계·비정상 입력 테스트 추가 | — |
| `tests/game/shared/SaveLogic.test.ts` | 신설 | 세이브 초기화·원자성 불변식·`commitRound` 멱등성·`64KiB`/키 오염/중첩 깊이 차단·`catalog_not_ready` 분리·Export/Import 단위 테스트 | — |
| `docs/planning/mvp-rewards-save.md` | 수정 | §4.2 #1(D1 단일화)·#10(파서/카탈로그/상한 몫)·§6(`F186a1`·`F186a2` 2분할 표) 정본 동기화 | — |

**의존성 방향:**
```
GameTypes.ts (순수 타입)
   ▲
   ├── SaveLogic.ts (순수 함수 · 상수 · 직렬화 · 검증 · commitRound)
   │      ▲
   │      └── [후속 F186a2] StorageAdapter.ts (IStorageBackend · 폴백 · 백업 상태 머신)
   └── PlayerDamageLogic.ts (순수 전투 피해 함수 — 독립)
```

---

## 3. 모듈별 상세 구현 사양

### 3.1 `GameTypes.ts` — 세이브·아이템·조건부 효과 타입 계약

> **쉬운 풀이:** 저장 데이터와 보스 드랍 아이템(장비·유물·마법책)이 어떤 칸과 필드를 가지는지 전체 코드가 공유할 설계도 타입을 추가한다. 기존 전투·적 타입은 건드리지 않아 현재 게임이 그대로 돌아간다.

- [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#41-savedatav1-타입-계약) §4.1과 §5.1의 인터페이스를 그대로 반영한다.
- 추가 타입:
  - `GearSlot`, `ItemKind`, `RelicOrigin`, `ItemStatType`
  - `IItemEffectCondition`, `IItemEffect`, `IItemData`
  - `ItemInstance`, `IBodyUpgrades`, `CompressionLevel`, `ICodexSaveState`, `SaveDataV1`
  - `RoundEndReason = 'boss_victory' | 'timer_expired' | 'player_death' | 'boss_timeout'`
- `game/tsconfig.json`의 `"lib": ["ES2017", "DOM", "DOM.Iterable"]`과 `"strict": true`를 준수한다.

### 3.2 `PlayerDamageLogic.ts` — `applyDefense` 방어력 하한 계산

> **쉬운 풀이:** 플레이어가 공격받을 때 본체·장비·마나 쉴드의 총 방어력만큼 피해를 깎되, 피해가 음수로 바뀌어 체력이 회복되거나 0이 되어 무적이 되지 않도록 최소 1 피해를 남긴다.

```ts
export function applyDefense(rawDamage: number, totalDefense: number): number
```

- `rawDamage`가 유한 숫자가 아니거나 `rawDamage <= 0`이면 `0`을 반환한다.
- `totalDefense`가 유한 숫자가 아니거나 음수이면 `0`으로 취급한다(`safeDefense = Number.isFinite(totalDefense) ? Math.max(0, totalDefense) : 0`).
- 양수 피해(`rawDamage > 0`)에는 `Math.max(1, rawDamage - safeDefense)`를 반환한다.
- 기존 `accumulateDamage`, `tickDamage`, `contactDamagePerTick`의 동작과 시그니처는 변경하지 않는다.

### 3.3 `SaveLogic.ts` — `SaveDataV1` 파싱·직렬화·불변식·`commitRound`·Export/Import

> **쉬운 풀이:** 저장 문자열이 조작되거나 깨졌는지 검사하고, 라운드가 끝났을 때 SP와 해금·보스 보상을 중복 지급 없이 딱 한 번만 안전하게 반영하며, 설정 화면의 세이브 내보내기·가져오기를 검증한다.

1. **공유 상수 및 활성 슬롯 화이트리스트:**
   - `SAVE_VERSION = 1`, `DEFAULT_STARTING_SPELL_ID = 'fire_bolt'`
   - `BASE_MEMORIZE_SLOTS = 6`, `BASE_MEMORIZE_CAPACITY = 25`, `CAPACITY_PER_BREAK_LV = 5`
   - `MAX_BODY_STAT_LV = 20`, `MAX_CAPACITY_BREAK_LV = 20`, `MVP_MAX_CAPACITY_BREAK_LV = 7`, `MAX_SLOT_BREAK_LV = 2`
   - `MAX_SPELL_SUB_LV = 5`, `MAX_ENEMY_CODEX_LV = 10`, `MAX_ITEM_INVENTORY = 20`, `MAX_PENDING_BOSS_DROPS = 10`, `MAX_ID_LENGTH = 64`
   - `ALL_GEAR_SLOTS = ['staff', 'shield', 'helmet', 'armor', 'pants', 'boots', 'gloves'] as const`
   - `ACTIVE_GEAR_SLOTS = ['staff', 'armor'] as const`, `ACTIVE_RELIC_SLOTS = [0] as const`
   - `MAX_IMPORT_BYTES = 65536` (`64 KiB` UTF-8), `MAX_JSON_DEPTH = 32`
   - 헬퍼: `isActiveGearSlot(slot)`, `isActiveRelicSlot(slotIndex)`, `canStartNewRound(save)`, `canCommitRound(save, roundId)`
2. **초기 생성 및 깊은 복사 (`createInitialSaveData`, `cloneSaveData`):**
   - 매 호출마다 공유 참조 없는 새 `SaveDataV1` 객체를 반환한다.
   - 초기값: `version: 1`, `sp: 0`, `highestUnlockedZone: 1`, `highestUnlockedTrackIndex: 0`, `clearedBossIds: []`, `unlockedSpellIds: ['fire_bolt']`, `spellSubLevels: {}`, `equippedSpellIds: ['fire_bolt']`, `bodyUpgrades` 전 항목 `0`, `equippedGear` 7슬롯 `null`, `equippedRelics: [null, null, null]`, `itemInventory: []`, `pendingBossDrops: []`, `codex: { checkpointTrackIndex: 0, zoneCompressionLevels: {}, enemyWeightLv: {}, enemySpDropLv: {} }`, `lastCommittedRoundId: null`.
3. **안전 JSON 파싱 및 안전 직렬화 (`getUtf8ByteLength`, `safeParseJsonWithoutPollution`, `serializeSaveData`):**
   - `getUtf8ByteLength(str)`는 `ES2017`·Node·브라우저 모두에서 동작하는 순수 UTF-8 바이트 길이 계산으로 `maxBytes` 초과를 `JSON.parse` 호출 전에 먼저 차단한다.
   - `safeParseJsonWithoutPollution(raw, maxBytes = MAX_IMPORT_BYTES)`는 `JSON.parse` 직후 객체 트리를 **재귀 대신 명시적 스택 반복문**으로 순회하며 최대 중첩 깊이(`MAX_JSON_DEPTH = 32`)를 강제해 `64KiB` 중첩 배열·객체 입력으로 인한 콜 스택 오버플로 크래시를 원천 차단한다. 각 노드에서 `Object.getOwnPropertyNames(node)`에 `'__proto__'`, `'constructor'`, `'prototype'`이 하나라도 포함되면 즉시 `prototype_pollution` 오류로 거부한다.
   - `serializeSaveData(save, maxBytes = MAX_IMPORT_BYTES)`는 `JSON.stringify` 예외와 UTF-8 바이트 크기(`<= maxBytes`)를 검증해 `{ ok: true, raw, byteLength }` 또는 `{ ok: false, errorCode: 'size_limit_exceeded' | 'serialization_error', byteLength? }`를 반환한다. `exportSaveString`, `commitRound`의 커밋 직전 크기 검증, 그리고 후속 `F186a2`의 `StorageAdapter.save`가 이 함수를 단일 진실 소스로 공유한다.
4. **스키마 및 원자성 불변식 검증 (`parseSaveData(raw, catalog, options?)`, D5 확정):**
   - **카탈로그 필수화 및 `catalog_not_ready` 분리:** 순수 구문 파서(`safeParseJsonWithoutPollution`)만 카탈로그 비의존으로 분리하고, 운영 경로(`parseSaveData`·`importSaveString`·`exportSaveString`·`commitRound`, 후속 `F186a2`의 `StorageAdapter.load`)는 준비된 `ISaveValidationCatalog`를 필수 인자로 받는다. 카탈로그에 기본 시작 마법(`fire_bolt`)·최소 1개 구역·초기 체크포인트 `0`이 준비되지 않았으면 세이브 손상이 아닌 `catalog_not_ready` 오류를 반환한다. `F186a1` 테스트에서는 1구역 최소 카탈로그 대역(fixture)을 주입한다.
   - **기본 타입·필수 필드·범위 검증:** `version === 1`, `sp`는 유한 비음수 정수(`Number.isSafeInteger(v) && v >= 0`), `highestUnlockedZone >= 1` 정수, `highestUnlockedTrackIndex >= 0` 정수, `(highestUnlockedTrackIndex, highestUnlockedZone)` 해금 쌍 정합성 검증, 모든 식별자 문자열(`uid`·`itemId`·`roundId`·`spellId`·`bossId`·`enemyId`)은 비공백이며 최대 `MAX_ID_LENGTH(64)`자 이하(D6 확정), `clearedBossIds`는 중복 없는 비공백 문자열 배열(카탈로그 `bossIds` 검증 포함), `lastCommittedRoundId`는 `null` 또는 비공백 문자열, 모든 `Record` 필드(`equippedGear`·`spellSubLevels`·`zoneCompressionLevels`·`enemyWeightLv`·`enemySpDropLv`)는 배열·`null`이 아닌 일반 객체와 필수 키 존재 검증, `bodyUpgrades` 7필드 각각 허용 정수 범위(`0..20` 또는 `0..2`), `enemyWeightLv`/`enemySpDropLv` 정수 `0..10`, `spellSubLevels` 정수 `0..5`.
   - **카탈로그 조회 계약 (`ISaveValidationCatalog`):** 후속 슬라이스별 제공 책임을 고정한다 — `F186b`(마법 ID·`memorizeCost`·허용 `subUpgrades`), `F186c`(유효 적·보스 ID, 구역별 `bossId`, 실존 출격 체크포인트 `checkpointTrackIndices`, 구역·트랙 해금 규칙, 보스별 `dropRolls`), `F186d`(아이템 ID·`itemKind`·`gearSlot`·보스별 드랍 풀). 체크포인트 목록은 단순 배수 계산이 아니라 `checkpointInterval`과 실존 트랙 교집합으로 산출해 MVP 출격 불가 구간(`10`)이 섞이지 않게 한다.
   - **전역 `uid` 유일성 (D1 확정 — 엄격 손상 거부):** `equippedGear`, `equippedRelics`, `itemInventory`, `pendingBossDrops` 네 컬렉션의 모든 `ItemInstance`가 비어 있지 않은 문자열 `uid`/`itemId`와 유효한 `itemKind`를 가져야 하며, 중복 `uid` 발견 시 `duplicate_uid` 오류로 거부한다(후속 `StorageAdapter.load()`는 원본 백업 후 초기화와 경고 표시, `importSaveString()`은 기존 세이브 보존하며 거부). 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#42-원자성-10대-불변식과-storageadapter-웹-안전-폴백) §4.2 #1을 단일 규칙으로 동기화한다.
   - **슬롯·인벤토리·마법책 경계:**
     - `equippedGear`는 7개 `GearSlot` 키를 모두 포함하며, 비어 있지 않은 슬롯은 `itemKind === 'equipment'`여야 한다(`spell_book`·`relic` 거부; 카탈로그의 `gearSlot` 일치도 검증).
     - `equippedRelics`는 길이 3 배열이며, 비어 있지 않은 칸은 `itemKind === 'relic'`여야 한다.
     - `itemInventory`는 길이 `<= 20`(`MAX_ITEM_INVENTORY`)이어야 하며 `equipment`·`relic`·`spell_book` 모두 1개당 1칸으로 수용한다.
     - `pendingBossDrops`는 길이 `<= MAX_PENDING_BOSS_DROPS(10)` 배열이며 각 항목이 유효한 `ItemInstance`여야 한다(D6 확정).
   - **마법·잔가지·메모라이즈 검증:**
     - `unlockedSpellIds`는 중복 없는 비어 있지 않은 문자열 배열이며 기본 시작 마법 `fire_bolt`가 포함되어야 한다.
     - `equippedSpellIds`는 중복이 없고, 모든 ID가 `unlockedSpellIds`에 속해야 하며, 길이가 `BASE_MEMORIZE_SLOTS + bodyUpgrades.slotBreakLv` 이하이고, 메모라이즈 용량 합이 `BASE_MEMORIZE_CAPACITY + bodyUpgrades.capacityBreakLv * CAPACITY_PER_BREAK_LV` 이하인지 검증한다.
     - `spellSubLevels`는 카탈로그에 등록된 마법 ID와 해당 마법의 허용 `subUpgrades` 키만 허용하며 레벨은 정수 `0..5`다.
   - **도감 압축·체크포인트 검증:**
     - `zoneCompressionLevels` 값은 정수 `0..3`이다. 해당 `zoneId`의 `bossId`가 `clearedBossIds`에 없으면 강제로 `0`으로 보정하고 경고(`unmet_boss_compression_reset`)를 기록한다(정본 §4.2 #8).
     - `codex.checkpointTrackIndex`는 `0 <= checkpointTrackIndex <= highestUnlockedTrackIndex`인 정수여야 하며, 카탈로그의 실존 체크포인트 목록(`checkpointTrackIndices`)에 포함되어야 한다(D2 확정: 구조·권한·실존 위반은 모두 엄격 거부하며, 정본 §4.2 #8의 미격파 구역 압축 `0` 강제만 유일한 보정 예외로 둔다).
   - **Export/Import (`exportSaveString`, `importSaveString`):**
     - `importSaveString(raw, catalog)`는 `maxBytes: MAX_IMPORT_BYTES`(65,536바이트)를 강제 적용해 `parseSaveData`를 호출한다.
     - `exportSaveString(save, catalog)`는 직렬화 전 카탈로그 준비 상태와 무결성, `serializeSaveData`의 `64KiB` 상한을 확인한 뒤 문자열을 반환한다.
5. **라운드 종료 4종 통일 정산 및 멱등 커밋 (`commitRound(currentSave, input, catalog)`):**
   - `input`: `{ roundId: string; endReason: RoundEndReason; earnedSp: number; reachedTrackIndex: number; reachedZone: number; defeatedBossId?: string | null; bossDrops?: readonly ItemInstance[] }`
   - **카탈로그 준비 확인:** 카탈로그가 미준비 상태면 `catalog_not_ready`로 거부해 불완전한 검증 상태로 커밋되지 않게 막는다.
   - **재진입 멱등성 및 재추첨 차단:** `canCommitRound(currentSave, roundId)` 사전 가드를 제공하고, `commitRound` 진입부에서도 `currentSave.lastCommittedRoundId === input.roundId`이면 SP·해금·보스 기록·드랍을 다시 적용하지 않고 `{ committed: false, reason: 'already_committed', save: currentSave }`를 반환한다(거부 경로는 입력을 변조하지 않으므로 불필요한 깊은 복사 없이 현재 참조를 그대로 반환). 후속 `SaveManager`가 `canCommitRound` 통과 후에만 `BossRewardLogic` 추첨을 호출하도록 경계를 잠가 동일 라운드 재추첨 자체를 차단한다.
   - **미확정 보상 보호:** `currentSave.pendingBossDrops.length > 0`이면 새 라운드 커밋을 거부(`{ committed: false, reason: 'pending_drops_unresolved', save: currentSave }`)해 기존 미수령 보상이 덮어씌워지는 사고를 막는다.
   - **입력 검증:** `roundId`가 공백이거나 `MAX_ID_LENGTH(64)`를 넘거나, `earnedSp`·`reachedTrackIndex`·`reachedZone`이 유효하지 않거나, `(reachedTrackIndex, reachedZone)` 쌍이 카탈로그 해금 규칙과 모순되면 커밋을 거부(`invalid_input`)한다.
   - **4종 종료 경로 공통 정산:** `sp`에 `Math.floor(earnedSp)`를 더하되 `Math.min(Number.MAX_SAFE_INTEGER, ...)`로 상한을 제한해 자기 자신이 다음 로드 시 `Number.isSafeInteger` 검증에 걸리는 자가 손상을 막는다. `highestUnlockedTrackIndex = Math.max(prev, reachedTrackIndex)`, `highestUnlockedZone = Math.max(prev, reachedZone)`을 반영하고 최종 해금 쌍 정합성을 재확인한다. 이로써 `1-10` 100마리 돌파 후 사망·시간 만료·보스 타임아웃이 나더라도 `highestUnlockedTrackIndex = 10`, `highestUnlockedZone = 2`가 유지된다.
   - **`boss_victory` 전용 추가 정산:** `defeatedBossId`는 비어 있지 않은 유효한 보스 ID여야 하며 누락·공백·미등록이면 `invalid_input`으로 원자적 거부한다. 정본의 빈손 `0%` 원칙에 따라 `bossDrops`는 해당 보스의 `dropRolls`(카탈로그 미지정 시 최소 1개 이상)와 **정확히 일치하는 개수**를 필수로 받아야 하며, 누락·빈 배열·개수 불일치·`MAX_PENDING_BOSS_DROPS(10)` 초과는 전체 커밋을 원자적으로 거부한다(파싱 시점의 `pendingBossDrops`는 보상 화면 일부 폐기 후일 수 있으므로 0개 이상으로 구분 허용). 유효하면 `clearedBossIds`에 중복 없이 추가하고, `bossDrops`의 모든 `ItemInstance`에 대해 항목 유효성과 기존 4컬렉션·배열 내부 간 전역 `uid` 유일성을 검증한 뒤 `pendingBossDrops`에 원자적으로 기록한다. 비-승리 종료 경로(`timer_expired`·`player_death`·`boss_timeout`)에서는 `defeatedBossId`와 `bossDrops`가 전달되더라도 무시해 보스 격파 전용 드랍 원칙을 강제한다.
   - `lastCommittedRoundId = input.roundId`를 설정한 결과 후보에 대해 **`serializeSaveData`로 UTF-8 크기가 `MAX_IMPORT_BYTES(65536)` 이하인지 커밋 직전 검증**한다(초과 시 `size_limit_exceeded`로 원자적 거부, D6 확정). 모든 검증을 통과한 경우에만 새 `SaveDataV1`을 반환하며 실패 시 원본 상태 불변을 유지한다.

---

## 4. 테스트 및 검증 계획

### 4.1 단위 테스트 명세 (`qa-setup`에서 RED 작성 → `implementation`에서 GREEN)

1. **`tests/game/player/PlayerIframe.test.ts` (확장):**
   - `applyDefense`: 일반 양수 차감(`20 - 5 = 15`), 방어력이 원 피해와 같거나 클 때 최소 하한 `1`(`10 - 10 = 1`, `10 - 50 = 1`), `0`·음수·`NaN`/`Infinity` 원 피해 시 `0`, 음수/`NaN`/`Infinity` 방어력 시 `0`으로 간주, 소수 양수 피해(`0.5`) 하한 `1`.
2. **`tests/game/shared/SaveLogic.test.ts` (신설):**
   - 초기 생성 불변성(연속 호출 독립 참조, 기본 `fire_bolt` 해금·장착, 전 슬롯 `null`).
   - 파싱 성공(정상 직렬화 왕복, 비활성 슬롯 값 존재 시 파싱 보존 및 화이트리스트 헬퍼 `false` 확인).
   - 원자성 불변식 및 경계·실패 케이스:
     - `version !== 1`, 음수/소수/`NaN` SP·레벨, `bodyUpgrades` 상한 초과, `Record` 자리에 배열·`null`·필수 키 누락
     - 전역 `uid` 중복(`equippedGear`↔`itemInventory`, `itemInventory`↔`pendingBossDrops`, 배열 내부 중복) 시 `duplicate_uid` 거부(D1)
     - 20칸 초과 `itemInventory`, `spell_book`을 `equippedGear`·`equippedRelics`에 넣은 경우, 장비 `gearSlot` 불일치
     - 미해금 마법 장착, `equippedSpellIds` 중복·슬롯 수 초과·카탈로그 용량 초과
     - `spellSubLevels` 미등록 마법/미허용 잔가지 키/`0..5` 범위 밖
     - 미격파 구역 `zoneCompressionLevels` `0` 강제 보정 및 격파 구역 `1..3` 허용
     - `codex.checkpointTrackIndex > highestUnlockedTrackIndex` 및 실존하지 않는 체크포인트 차단(D2)
     - 미준비 카탈로그 전달 시 `catalog_not_ready` 반환(D5)
   - `commitRound` 및 `canCommitRound`:
     - 종료 경로 4종(`boss_victory`·`timer_expired`·`player_death`·`boss_timeout`) 모두 SP 100% + `highestUnlockedTrackIndex`·`highestUnlockedZone`(`1-10` 돌파 시 `2` 포함) 커밋
     - 비-승리 경로에서는 `defeatedBossId`·`bossDrops`가 들어와도 무시
     - `boss_victory`에서 `defeatedBossId` 누락·`dropRolls` 개수 불일치·중복 `uid` 드랍 시 원자적 거부(SP·해금 미반영), 정상 시 `clearedBossIds` 중복 방지 추가 및 `pendingBossDrops` 저장
     - `sp` 합산 `Number.MAX_SAFE_INTEGER` 상한 제한 및 `(reachedTrackIndex, reachedZone)` 해금 쌍 모순 거부
     - 동일 `roundId` 재호출 시 `canCommitRound === false` 및 `{ committed: false, reason: 'already_committed' }` 무동작 반환(no-op, 수령 전·수령 후·재파싱 후 모두 중복 지급 0건)
     - `pendingBossDrops.length > 0`일 때 `canStartNewRound === false` 및 `commitRound` 거부
   - `serializeSaveData`, Export/Import 및 크기 상한(D6):
     - `65536`바이트 경계(정확히 65536바이트 통과 대 65537바이트 거부, 멀티바이트 한글 UTF-8 바이트 정확 측정)
     - 최상위·중첩 객체의 `__proto__`·`constructor`·`prototype` 키 오염 차단 및 중첩 깊이 `> 32` 스택 오버플로 차단
     - `MAX_ID_LENGTH(64)` 초과 식별자·`MAX_PENDING_BOSS_DROPS(10)` 초과 대기열 거부
     - `64KiB` 경계 세이브에 `commitRound` 수행 시 결과 크기가 `65536B`를 넘으면 `size_limit_exceeded`로 원자적 거부

### 4.2 자동·수동 검증 계획

- **자동 검증:** `pnpm wf verify`(전체 `game/tsconfig.json` 타입 검사 + Biome 린트 + Vitest 전체 회귀), `node .claude/workflow.mjs check-links`, `node .claude/workflow.mjs check-docs`, [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts)(`logic/` `cc` import 0건).
- **수동(인게임) 검증 (`user-verification`):** Cocos Creator 에디터에서 프로젝트를 열어 신규 `SaveLogic.ts`의 `.meta` 파일 1건이 자동 생성되는지, 콘솔에 `Missing Script` 및 컴파일 오류가 0건인지 확인한다.

---

## 5. 엔지니어링 리뷰 요약 및 `F186a1` 확정 결정

### 5.1 `F186a1` 확정 현황

1. **전역 `uid` 중복 처리 (D1 확정 — A):** 엄격 손상 거부(`duplicate_uid`). `importSaveString()`은 현재 세이브를 보존한 채 거부하며, 후속 `F186a2`의 `StorageAdapter.load()`는 원본 백업 후 초기화와 경고를 수행한다. 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#42-원자성-10대-불변식과-storageadapter-웹-안전-폴백) §4.2 #1 문구를 단일 규칙으로 동기화한다.
2. **카탈로그 불일치 처리 경계 (D2 확정 — A):** 구조·권한·실존 위반(`checkpointTrackIndex`, 미해금 마법, 용량 초과, 미허용 잔가지 키, 아이템 불일치)은 엄격 거부하고, 정본 §4.2 #8의 미격파 구역 압축 `0` 강제만 유일한 보정 예외로 둔다.
3. **카탈로그 필수화 및 `catalog_not_ready` 분리 (D5 확정 — A):** 순수 구문 파서(`safeParseJsonWithoutPollution`)만 카탈로그 비의존으로 분리하고, 운영 `parseSaveData`·`importSaveString`·`exportSaveString`·`commitRound`는 준비된 `ISaveValidationCatalog`를 필수로 받으며 미준비 시 손상과 분리된 `catalog_not_ready`를 반환한다.
4. **ID·대기열 상한 및 커밋 전 `64KiB` 자가 손상 차단 (D6 확정 — A):** `MAX_ID_LENGTH(64)`, `MAX_PENDING_BOSS_DROPS(10)`, `serializeSaveData`를 통한 `commitRound` 직전 UTF-8 `64KiB` 검증을 도입한다.
5. **필수 안전 구현 보강 (정본 §4.2 계약 이행):**
   - `safeParseJsonWithoutPollution`: 재귀 대신 명시적 스택 반복문 + `MAX_JSON_DEPTH = 32` 가드로 `64KiB` 중첩 입력 스택 오버플로 차단.
   - `commitRound`: `sp` 합산 `Number.MAX_SAFE_INTEGER` 상한 제한, `boss_victory`의 비공백 유효 `defeatedBossId` 및 `dropRolls` 개수 일치 필수 검증, `canCommitRound` 사전 가드(중복 추첨 차단), `(reachedTrackIndex, reachedZone)` 해금 쌍 정합성 검증.
6. **독립 코드 리뷰어 선택:** `gpt`(`codex exec`) 확정 및 `node .claude/workflow.mjs set-reviewer gpt` 기록 완료.

### 5.2 데이터·검증 흐름 다이어그램

```
[raw JSON string / SaveDataV1]
        │
        ▼ safeParseJsonWithoutPollution (UTF-8 <= 65536B, 반복 스택 깊이 <= 32, __proto__/constructor/prototype 차단)
        ▼ parseSaveData(raw, catalog)
            ├── 카탈로그 미준비 ──► { ok: false, errorCode: 'catalog_not_ready' }  [D5: 손상 아님]
            ├── 구조·범위·uid 중복·권한·실존 위반 ──► { ok: false, errorCode }    [D1·D2·D6: 엄격 거부]
            └── 통과 (미격파 구역 압축 0 보정만 경고 기록) ──► { ok: true, save, warnings }

[commitRound(currentSave, input, catalog)]
        │
        ├── 카탈로그 미준비 ──► { committed: false, reason: 'catalog_not_ready', save: currentSave }
        ├── lastCommittedRoundId === input.roundId ──► { committed: false, reason: 'already_committed', save: currentSave }
        ├── pendingBossDrops.length > 0 ──► { committed: false, reason: 'pending_drops_unresolved', save: currentSave }
        ├── 입력·해금 쌍·boss_victory(defeatedBossId/dropRolls/uid) 검증 실패 ──► invalid_input / duplicate_uid
        ├── serializeSaveData(nextSave) > 65536B ──► { committed: false, reason: 'size_limit_exceeded', save: currentSave } [D6]
        └── 통과 ──► { committed: true, save: nextSave }
```

### 5.3 테스트 커버리지 맵 (Vitest, `environment: 'node'`)

```
CODE PATHS                                                  USER FLOWS
[+] PlayerDamageLogic.ts                                    [+] Combat Defense
  └── applyDefense(raw, def)                                  ├── [GAP] 정상 피해 감소 및 최소 1 보장
      ├── [GAP] raw <= 0 / NaN / Infinity -> 0                └── [GAP] 방어력 > 원피해 시 무적·회복 차단
      ├── [GAP] def < 0 / NaN / Infinity -> safeDef=0
      └── [GAP] raw > 0 -> max(1, raw - safeDef)            [+] Round Commit & Export/Import
[+] SaveLogic.ts                                              ├── [GAP] 종료 경로 4종 SP+해금 커밋 (2-1 보스 무관 유지)
  ├── createInitialSaveData() / cloneSaveData()               ├── [GAP] 보스 승리 -> clearedBossIds + pendingBossDrops
  │   └── [GAP] 기본값 + 독립 참조                             ├── [GAP] 동일 roundId 재호출(재파싱 포함) 중복 지급 0건
  ├── safeParseJsonWithoutPollution()                         ├── [GAP] pendingBossDrops 잔존 시 재출격 차단
  │   ├── [GAP] UTF-8 65536B 경계 (한글 멀티바이트 포함)        ├── [GAP] 설정 Export/Import 정상 왕복 & 변조 차단
  │   ├── [GAP] 중첩 깊이 > 32 스택 오버플로 차단              └── [GAP] 미준비 카탈로그를 손상과 분리(catalog_not_ready)
  │   └── [GAP] __proto__ / constructor / prototype 차단
  ├── serializeSaveData()
  │   └── [GAP] 65536B 경계 검증 및 직렬화 실패 분리
  ├── parseSaveData(raw, catalog)
  │   ├── [GAP] catalog_not_ready 분리 [D5]
  │   ├── [GAP] version/범위/음수/NaN/비정수/ID 64자/대기열 10칸 거부 [D6]
  │   ├── [GAP] 전역 uid 중복 거부 [D1]
  │   ├── [GAP] 20칸 초과 / spell_book 장착 / gearSlot 불일치 거부
  │   └── [GAP] 카탈로그 불일치 거부 + 미격파 압축 0 보정 [D2]
  ├── canCommitRound() / commitRound(save, input, catalog)
  │   ├── [GAP] lastCommittedRoundId 멱등 무동작 반환
  │   ├── [GAP] pendingBossDrops > 0 거부
  │   ├── [GAP] MAX_SAFE_INTEGER SP 제한 & 해금 쌍·bossDrops 원자 검증
  │   ├── [GAP] 비승리 경로 bossDrops/defeatedBossId 무시
  │   └── [GAP] 커밋 직전 64KiB 초과 원자 거부 [D6]
  └── exportSaveString() / importSaveString()

EXISTING: PlayerIframe.test.ts (accumulateDamage/tickDamage/contactDamagePerTick)
NEW GAPS TO IMPLEMENT IN qa-setup: 20 unit paths across 2 test files
```

### 5.4 성능 및 실패 모드

- **성능 특성:** `applyDefense`는 매 피격 틱 O(1) 원시 숫자 연산으로 힙 할당이 없다. `parseSaveData`·`serializeSaveData`·`commitRound`는 앱 시작·정산·수동 Import 시점에만 호출되며 최대 입력 `64KiB`에 대해 반복 스택 O(N) 1회 순회로 동작한다.
- **실패 모드 점검 (치명 누락 0건):**
  1. `64KiB` 악성 중첩 JSON Import → 명시적 스택 + 깊이 32 상한으로 콜 스택 오버플로 차단.
  2. 정산 직후 재진입·중복 호출 → `canCommitRound` + `lastCommittedRoundId` 무동작 반환 + `pendingBossDrops.length > 0` 출격 차단.
  3. 카탈로그 비동기 로딩 전 호출 → `catalog_not_ready`로 세이브 손상과 분리.
  4. `64KiB` 경계 세이브 커밋 직후 자가 손상 → `serializeSaveData` 커밋 전 검증으로 원자적 차단.

---

## 6. 연속 후속 `F186a2` (`StorageAdapter`) 핸드오프

> [`next-up.md`](../next-up.md) §0 연속 후속 1순위에 `대기`로 등록된 `F186a2`(`feat/f186a2-storage-adapter`, `F186a1` `pr-ready` 시 `열림` 전환)에 아래 확정 결정과 인계 계약을 그대로 넘긴다. 이미 `plan-eng-review`와 Codex 외부 리뷰에서 사용자 확정을 마친 결정(D3·D4 및 D5·D6 어댑터 몫)이므로 `F186a2`에서 재논의하지 않고 바로 반영한다.

- **소유 파일:** `game/assets/scripts/logic/shared/StorageAdapter.ts`(신설), `tests/game/shared/StorageAdapter.test.ts`(신설), `docs/planning/mvp-rewards-save.md` §4.2 #10(스토리지 폴백·원본 보호 규칙 동기화).
- **`F186a1`에서 인계받는 인터페이스:** `SaveLogic.ts`의 `createInitialSaveData`, `parseSaveData`(카탈로그 필수, `catalog_not_ready` 분리), `serializeSaveData`(UTF-8 `64KiB` 상한 검증), `ISaveValidationCatalog`.
- **이미 확정된 `F186a2` 정책:**
  - **저장 키 및 백엔드:** `SAVE_STORAGE_KEY = 'monster_save_v1'`, `SAVE_CORRUPT_BACKUP_KEY = 'monster_save_v1_corrupt_backup'`, `IStorageBackend`는 `getItem`/`setItem`만 포함(`removeItem?` 미포함). `resolveDefaultStorage`는 `globalThis.localStorage` getter 접근 자체를 `try/catch`로 감싸 사생활 보호 iframe의 `SecurityError`를 포착한다.
  - **D3 확정 — 폴백 복구 정책:** `quota_exceeded`와 일시적 `storage_error`로 폴백한 경우 후속 `save()`마다 영구 스토리지 쓰기를 재시도해 성공하면 `isMemoryFallback`과 경고를 자동 해제하고, `security_error`·`unavailable`은 세션 종료까지 인메모리 폴백을 고정한다.
  - **D4 확정 — 저장 원본 보호 및 미영속 메모리 우선 가드:**
    1. 손상 원본 백업(`SAVE_CORRUPT_BACKUP_KEY`) 쓰기가 영구 스토리지에 성공했을 때만 초기 세이브로 기본 키(`SAVE_STORAGE_KEY`)를 초기화한다. 백업 쓰기가 실패하면 `_unbackedCorruptRaw`를 유지해 후속 `save()`에서 백업 영속화가 성공할 때까지 기본 키 덮어쓰기를 차단한다. `load()` 결과는 `backupSaved`와 `primaryResetPersisted`를 분리해 보고한다.
    2. 최초 `getItem` 자체가 예외로 실패해 영구 원본 존재 여부를 확인하지 못한 상태(`_primaryReadUnverified`)에서는 후속 `save()`가 기존 영구 세이브를 초기 세이브로 자동 덮어쓰지 못하게 차단한다.
    3. 아직 영구 스토리지에 기록되지 않은 메모리 변경(`_hasUnsavedMemory`)이 있을 때 `load()`를 다시 호출하면 영구 스토리지 구본으로 롤백하지 않고 메모리 최신 사본을 우선 반환한다.
  - **D5 어댑터 몫:** `StorageAdapter.load(catalog)`에서 `parseSaveData`가 `catalog_not_ready`를 반환하면 세이브 손상으로 취급하지 않으며, 백업이나 초기화를 절대 실행하지 않는다.
  - **D6 어댑터 몫:** `StorageAdapter.save(data)`는 `SaveLogic.serializeSaveData(data)` 실패(`size_limit_exceeded`·`serialization_error`) 시 기존 메모리 사본과 영구 저장본을 모두 변경하지 않고 즉시 실패를 반환한다.

---

## 7. 구현 작업 목록 (`F186a1`)

1. **T1 (`GameTypes.ts`):** `SaveDataV1`·`GearSlot`·`ItemInstance`·`IItemEffect`·`IItemData`·`RoundEndReason` 타입 비파괴 추가 (`pnpm wf verify` 확인)
2. **T2 (`PlayerDamageLogic.ts` + `PlayerIframe.test.ts`):** `applyDefense(rawDamage, totalDefense)` 구현 및 단위 테스트 확장 (`pnpm exec vitest run tests/game/player/PlayerIframe.test.ts --reporter=dot`)
3. **T3 (`SaveLogic.ts` + `SaveLogic.test.ts`):** 초기화·비재귀 오염/깊이/`64KiB` 차단 파서·`serializeSaveData`·필수 카탈로그(`catalog_not_ready` 분리, D5)·불변식(D1·D2·D6)·`canCommitRound`/`commitRound` 멱등 정산(해금 쌍·`dropRolls`·`64KiB` 검증)·Export/Import 구현 및 단위 테스트 (`pnpm exec vitest run tests/game/shared/SaveLogic.test.ts --reporter=dot`)
4. **T4 (`mvp-rewards-save.md` + 마무리):** 정본 §4.2 #1(D1 단일화)·§4.2 #10(파서·카탈로그·ID/대기열/커밋 전 `64KiB` 상한)·§6(`F186a` → `F186a1`·`F186a2` 분할 표) 동기화, `pr-ready` 시 `next-up.md` §0의 `F186a2` 상태를 `열림`으로 확정 (`check-links` · `check-docs`)

---

## 8. 결정 기록 요약 (`F186a1` 확정 D1·D2·D5·D6 및 `F186a2` 이관 D3·D4)

| 결정 ID | 출처 | 확정 내용 | 적용 슬라이스 |
|---|---|---|---|
| **D1** | `plan-eng-review` (F-ARCH-1) | 전역 `uid` 중복 발견 시 `duplicate_uid` 엄격 손상 거부(Fail-Closed), 정본 §4.2 #1 단일화 | `F186a1` (백업 연계는 `F186a2`) |
| **D2** | `plan-eng-review` (F-ARCH-2) | 구조·권한·실존 위반은 엄격 거부하고 정본 §4.2 #8 미격파 구역 압축 `0` 강제만 유일한 보정 예외 | `F186a1` |
| **D3** | `plan-eng-review` (F-ARCH-3) | `quota_exceeded`·일시 오류는 후속 `save()` 재시도 및 자동 회복, `security_error`·`unavailable`은 세션 고정 | **`F186a2` 핸드오프** |
| **D4** | Codex 외부 리뷰 (CDX-P1-4·5) | 미백업 손상 원본 영속화 전 기본 키 쓰기 차단, 최초 읽기 미확인 시 덮어쓰기 금지, 미영속 메모리 변경 시 `load()` 메모리 우선 | **`F186a2` 핸드오프** |
| **D5** | Codex 외부 리뷰 (CDX-P1-7) | 순수 구문 파서 외 운영 경로 `ISaveValidationCatalog` 필수화, 미준비 시 `catalog_not_ready`로 손상과 분리 | `F186a1` + `F186a2` |
| **D6** | Codex 외부 리뷰 (CDX-P1-6) | `MAX_ID_LENGTH(64)`·`MAX_PENDING_BOSS_DROPS(10)` 상한, `serializeSaveData`로 `commitRound` 직전 `64KiB` 검증 및 `save()` 실패 시 상태 불변 | `F186a1` + `F186a2` |

- **검토 현황:** `gstack-plan-eng-review` + Codex 외부 리뷰(`gpt-6.3-astra`, `P0: 0 / P1: 7 / P2: 5` 전부 반영) 완료, 미결 결정 0건.
- **준비 상태:** `F186a1` 분할 반영 완료 — 사용자 `기획승인` 대기.
