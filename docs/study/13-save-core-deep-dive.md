# 13. 심화 — 세이브 계약(`SaveDataV1`) · 원자성 불변식 · `SaveLogic` (`13-save-core-deep-dive.md`)

> 문서 연결: 이전 `12-enemy-spawn-and-sp-economy.md`(적 AI·스폰·SP 경제) → 현재 문서(`13-save-core-deep-dive.md`: 세이브 계약과 보안/원자성 방어) → 다음 `14-workflow-lab-and-art-pipeline.md`(AI 워크플로·실험실·아트 파이프라인).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치; **미머지 구현 미리보기 참조:** `feat/f186a1-save-core-defense@e1c9efb`)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

> **중요:** `main`(`1af3dc5`)에는 `docs/planning/mvp-rewards-save.md` **정본 명세**만 들어 있고, 실제 `SaveLogic.ts` 코드는 아직 **미머지 브랜치(`feat/f186a1-save-core-defense@e1c9efb`)**에 있다. 이 문서는 두 상태를 엄격히 구분한다.

---

## 1. 로컬 세이브 전체 흐름 (네트워크 동기화 없음)

이 게임은 싱글플레이 · itch.io 웹 배포(v1) 기반이라 **네트워크 동기화가 없다.** 모든 영속 상태는 브라우저 `localStorage` 단일 키(`monster_save_v1`)에 저장한다.

```mermaid
flowchart TD
  RAW["localStorage / Export-Import 문자열"] --> PARSE["1) safeParseJsonWithoutPollution (UTF-8 64KiB · 깊이 32 · 금지 키)"]
  PARSE --> CAT["2) parseSaveData / importSaveString (카탈로그 준비 확인 → 불변식 검증)"]
  CAT -->|"손상"| BAK["monster_save_v1_corrupt_backup 보존 + 초기화 (F186a2)"]
  CAT -->|"정상"| MEM["SaveDataV1 인메모리 상태"]
  MEM --> COMMIT["3) commitRound (재진입·대기열 가드 → 4경로 정산 → 재검증)"]
  COMMIT --> SER["4) serializeSaveData / exportSaveString (크기·깊이·금지 키 재검사)"]
  SER --> STORE["StorageAdapter (SecurityError / QuotaExceededError 폴백, F186a2)"]
```

---

## 2. `SaveDataV1` 핵심 제약과 상수 (`main` 정본 + `f186a1` 코드 기준)

| 영역 | 상수 / 값 | 왜 이렇게 제한하나 |
|---|---|---|
| 스키마 버전 · 키 | `SAVE_VERSION = 1`, `monster_save_v1`, 백업 `monster_save_v1_corrupt_backup` | 손상 원본을 덮어쓰지 않고 복구·디버깅 단서로 보존 |
| 기본 시작 상태 | `DEFAULT_STARTING_SPELL_ID = 'fire_bolt'`, 슬롯 `6`, 용량 `25` | 4서클 마법 2개 조합 시점에 용량 돌파 동기 부여 |
| 강화 상한 | 본체 5종 `20`, 용량 돌파 스키마 `20`(MVP 구매 캡 `7`), 슬롯 돌파 `2`, 잔가지 `5`, 도감 `10` | 추후 5~9서클 확장 시 마이그레이션 없이 상한만 해제 |
| 장비·유물 슬롯 | 스키마 7부위(`staff`·`shield`·`helmet`·`armor`·`pants`·`boots`·`gloves`) + 유물 3칸 / MVP 활성 `staff`·`armor`·`[0]` | 미래 슬롯을 선반영해 마이그레이션 회피, 미활성 슬롯 장착은 차단 |
| 통합 인벤토리 | `MAX_ITEM_INVENTORY = 20` (`equipment`·`relic`·`spell_book` 1개/1권당 1칸) | 마법책 별도 맵 없이 `ItemInstance` 단일 배열로 관리해 중복/경합 버그 감소 |
| 보스 보상 대기열 | `MAX_PENDING_BOSS_DROPS = 10` | 자동 미획득 없이 보상 화면 정리 강제, 새로고침 복원 보장 |
| 보안 상한 | `MAX_ID_LENGTH = 64`, `MAX_IMPORT_BYTES = 65536` (UTF-8 `64 KiB`), `MAX_JSON_DEPTH = 32` | 악성 Import 문자열로 인한 메모리/스택 오버플로 차단 |
| 프로토타입 오염 차단 | `FORBIDDEN_KEYS`: `__proto__`, `constructor`, `prototype` | JSON 키 조작으로 JS 객체 프로토타입 오염 방지 |

---

## 3. 정본이 요구하는 4대 안전 불변식 요약 (`docs/planning/mvp-rewards-save.md` §4.2)

1. **원자성 & 전역 `uid` 유일성:** `equippedGear`, `equippedRelics`, `itemInventory`, `pendingBossDrops` 네 곳 전체에서 `ItemInstance.uid`는 단 하나도 중복될 수 없다.
2. **타입·슬롯 정합:** `spell_book`은 장착 슬롯에 들어갈 수 없고, 장비는 등록된 `gearSlot`과 일치해야 한다.
3. **2단계 보상 대기열 & 중복 정산 차단:**
   - `pendingBossDrops.length > 0`이면 다음 라운드 출격(`canStartNewRound`)과 새 정산을 막는다.
   - `lastCommittedRoundId`로 같은 `roundId`가 두 번 정산되는 일을 막는다(`canCommitRound`).
4. **4종 종료 경로 통일 정산 (`RoundEndReason`):**
   - `'boss_victory'`, `'timer_expired'`, `'player_death'`, `'boss_timeout'` 모두 누적 SP `100%`와 이미 돌파한 구간·구역 해금을 커밋한다.
   - **`'boss_victory'`에서만** 보스 드랍(`dropRolls` 필수 개수 검증)과 `clearedBossIds`를 추가 기록한다.

---

## 4. 미머지 구현 미리보기 (`feat/f186a1-save-core-defense@e1c9efb`, `SaveLogic.ts` 1,478줄)

`F186a1`이 `main`에 머지되면 `game/assets/scripts/logic/shared/SaveLogic.ts`가 아래 인터페이스를 제공한다.

### 4.1 필수 카탈로그 주입 (`ISaveValidationCatalog`)
`F186b~d`의 실제 JSON(`spells.json`, `items.json`, `zone-tracks.json`, `bosses.json`)이 아직 없으므로, 순수 모듈이 파일을 직접 읽지 않고 **호출부에서 카탈로그를 주입**받는다.
```ts
export interface ISaveValidationCatalog {
  spells: Readonly<Record<string, ISaveValidationSpellInfo>>;
  items: Readonly<Record<string, ISaveValidationItemInfo>>;
  enemyIds: readonly string[];
  bosses: Readonly<Record<string, ISaveValidationBossInfo>>;
  zoneBossIds: Readonly<Record<string, string>>;
  checkpointTrackIndices: readonly number[];
}
```
- 카탈로그가 준비되지 않은 상태에서는 세이브를 손상으로 오판하지 않고 `catalog_not_ready` 에러를 별도 반환한다.

### 4.2 주요 공개 함수 목록
- 헬퍼/가드: `isActiveGearSlot`, `isActiveRelicSlot`, `canStartNewRound`, `canCommitRound`
- 생성/복사: `createInitialSaveData`, `cloneSaveData`
- 파싱/직렬화: `getUtf8ByteLength`, `safeParseJsonWithoutPollution`, `serializeSaveData`, `parseSaveData`
- Export/Import: `exportSaveString`, `importSaveString`
- 멱등 라운드 정산: `commitRound`

---

## 5. 아직 남아 있는 후속 구현 (`F186a2` `StorageAdapter`)

`SaveLogic.ts`는 상태 없는 순수 함수 묶음이다. 실제 브라우저 I/O와 예외 상태 머신은 연속 후속 **`F186a2`(`StorageAdapter.ts`)**가 담당한다.
- `localStorage` 접근 시 `SecurityError`(사생활 보호·itch.io iframe 차단) → 인메모리 폴백 고정.
- `QuotaExceededError`(용량 초과) → 폴백·회복 처리.
- 손상 JSON 발견 시 원본을 `monster_save_v1_corrupt_backup`에 보존하고 초기화하되, **원본 보호 3플래그**로 백업 덮어쓰기 사고 차단.
- 로비·정산 화면 상단의 저장 불가/복구 경고 배너 연동(`F188`·`F190`).
