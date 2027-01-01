# F186c1 독립 코드 리뷰 기록

- **슬라이스:** `F186c1` (캘린더 스폰 순수 코어 및 1구역 트랙 데이터)
- **계획 문서:** [`2027-01-01-f186c1-calendar-spawn-core-plan.md`](../development/sessions/2027-01-01-f186c1-calendar-spawn-core-plan.md)
- **1차 리뷰어:** Gemini 독립 서브에이전트 (`Gemini Neon (XHigh)`)
- **리뷰 커밋:** `976ab6e7e2ba62329fe998536d64de7aa911f804..af628bf80fb05a8c5c799f3c4e160686a381caba` (1차 `542620f6` · 2차 재리뷰 `1a6d5e4a` · 3차 재리뷰 `af628bf8`)

---

## 1차 리뷰 (`976ab6e7..542620f6`)

### 1. 검토 범위

- 변경 파일 9개 전체: `GameTypes.ts`, `CalendarSpawnLogic.ts`, `zone-tracks.json`, `CalendarSpawnLogic.test.ts`, `mvp-rewards-save.md`, `next-up.md`, 계획 문서, QA 문서, `.claude/workflow-state.json`
- 교차 대조: `mvp-combat-economy.md` §5.1·§5.2, `code-conventions.md`, `docs-writing-style.md`, `docs-references.md`, `SaveLogic.ts`, `GrowthValidationLogic.ts`, `EconomyLogic.ts`, `GrowthStatLogic.ts`, `enemies.json`, `player.json`
- `.meta` 확인: `git diff --name-status 976ab6e7..542620f6 -- '*.meta'` 비어 있음 (신규 `.meta` 조기 커밋·AI 무단 생성 없음)

### 2. 강점

- `zone-tracks.json`의 1구역 10구간, 해금 킬(`50`/`100`), 가중치(`10..28`), 압축 폭·비용, 스폰 공식 상수가 정본 §5.1·§5.2, `EconomyLogic`, `enemies.json`과 정확히 일치한다.
- `CalendarSpawnLogic.ts`가 `cc` import·`!` 단언 없이 `GrowthValidationLogic` 헬퍼를 재사용하고 ES2017/ES2020 호환성과 프로토타입 오염 차단을 지킨다.
- `computeSpawnPoolWeights`·`selectCalendarEnemyId`·`recordCalendarKill`의 분모 `0`, 부동소수점 반올림 경계, 보스 발동 후 중복 차단이 견고하다.
- `CalendarSpawnLogic.test.ts`가 실데이터(`zone-tracks.json`·`enemies.json`·`EconomyLogic`·`SaveLogic`)를 직접 왕복 검증한다.
- `mvp-rewards-save.md`는 `player.json` 값 의존 없이 소유 파일만 가리키고 기각 사유를 §7에 분리했다.

### 3. 이슈

#### Critical

- 이슈 없음

#### Important

1. **[수정됨] `game/assets/scripts/logic/enemy/CalendarSpawnLogic.ts:367-385`, `467-532` — `unlocksNextZoneId`의 구역 경계 검증 누락 및 `recordCalendarKill`↔`isUnlockPairValid` 계약 불일치**
   - **문제:** (1) 중간 트랙에 `unlocksNextZoneId`가 들어가도 통과함. (2) 다중 구역 입력 시 비-마지막 구역의 마지막 트랙 `unlocksNextZoneId`가 다음 구역 `zoneId`와 일치하는지 검사하지 않음. (3) 마지막 구역의 마지막 트랙에서 `unlocksNextZoneId`가 생략된 경우 `recordCalendarKill`이 산출한 `(endTrackIndex + 1, lastZoneId)`를 `isUnlockPairValid`가 거부함.
   - **조치:** `validateTrackEntry`에 `isLastTrack`을 추가해 중간 트랙의 `unlocksNextZoneId`를 거부하고, 비-마지막 구역의 마지막 트랙이 `nextZone.zoneId`를 가리키도록 검증하며, 마지막 구역의 `isUnlockPairValid`가 `lastRange.unlocksNextZoneId ?? lastRange.zoneId`를 허용하도록 일치시켰다. 다중 구역 정상·불일치, 중간 트랙 거부, 마지막 구역 생략 왕복 테스트를 `CalendarSpawnLogic.test.ts`에 추가했다.

#### Minor

1. **[보류] `CalendarSpawnLogic.ts:467-486` — 같은 구역 내 중복 `enemyId` 미검증**
   - 보류 사유: 현행 1구역 `zone-tracks.json`은 10종 모두 고유해 오작동이 없으며, 다중 구역 데이터 추가 시점(`F186d` 이후)에 검토한다.
2. **[보류] `CalendarSpawnLogic.ts:218-278` — 극단 가중치 오버플로(`Infinity` → `NaN`) 및 역전 `checkpointTrackIndex` 방어**
   - 보류 사유: 정상 경로(`GrowthStatLogic` 최대 `×3.5`, `createCalendarSpawnState`)에서 발생하지 않으며, 슬라이스 범위를 넘어선다.
3. **[보류] `CalendarSpawnLogic.ts:299-302`, `330-333` — 비검증 직접 입력에 대한 `selectCalendarEnemyId`·`shouldPauseSpawn` 방어 보강**
   - 보류 사유: `computeSpawnPoolWeights`·검증된 `zone-tracks.json` 경로에서는 발생하지 않는 방어 보강 제안이라 보류한다.
4. **[보류] `CalendarSpawnLogic.test.ts:200-390` — 구현된 경계 가드(초과 킬 비이월, 비정상 `killCount`, 단일 풀, `otherTotal === 0`, 음수 `elapsedSec`)의 회귀 테스트 보강**
   - 보류 사유: 현재 구현은 정상 동작하며 필수 계약 수정 외 추가 테스트 보강은 보류한다.
5. **[부분 수정 / 보류] `mvp-rewards-save.md:127, 129`, `GameTypes.ts:586`, `CalendarSpawnLogic.ts:183-199` — 분할 라벨 동기화 및 주석 가독성**
   - `mvp-rewards-save.md` §5 #2·#4의 구 라벨 `F186c` → `F186c2` 2줄은 정본 오표기라 함께 수정했고, 나머지 주석 가독성 제안은 보류한다.

### 4. 정책 · 설계 의견 (기록 전용)

- 다중 구역 체크포인트 기준: 현재 전역 `trackIndex % checkpointInterval === 0` 기준이므로, 추후 2구역 이후에서 구간 수가 간격의 배수가 아닌 구역을 도입할 때 구역 길이를 간격의 배수로 고정할지 구역 내 로컬 인덱스 기준으로 전환할지 정책 확인이 필요하다.

### 5. 1차 종합 판정

- `With fixes` (Important 1건 수정 후 재리뷰 진행)

---

## 재리뷰 (`1a6d5e4a`)

- **리뷰어:** Gemini 독립 서브에이전트 (`inherit`, 읽기 전용)
- **검토 범위:** `542620f66263fb0d453aa22d16ebe032b857c444..1a6d5e4a9e8c7c5912f4acf44aac8ac5eed9e500` (변경 파일 6개 전체 확인)
- **`.meta` 확인:** `976ab6e7..1a6d5e4a` 전체 범위에서 `.meta` 변경 없음 (정상)
- **해소 확인:**
  - 중간 트랙 `unlocksNextZoneId` 거부(`CalendarSpawnLogic.ts:374-394`, `484-489`) 확인
  - 비-마지막 구역 `unlocksNextZoneId === nextZone.zoneId` 필수 검증(`CalendarSpawnLogic.ts:474`, `504-511`) 확인
  - 마지막 구역 `unlocksNextZoneId` 생략 시 `recordCalendarKill`↔`isUnlockPairValid` 계약 일치(`CalendarSpawnLogic.ts:183-196`, `539-542`) 확인
  - 신규 단위 테스트 2건(`CalendarSpawnLogic.test.ts:466-527`)이 위 3계약을 직접 검증함
  - `mvp-rewards-save.md` §5 #2·#4 분할 라벨 `F186c` → `F186c2` 동기화(잔여 0건) 및 QA 문서 수치(`15/15`, `2,363/2,363`) 정합 확인
- **이슈:** Critical 없음 · Important 없음 · Minor 없음 (1차 보류 Minor 5건 유지)
- **최종 판정:** `병합 가능 여부 (Ready to merge): Yes`

---

## 3차 재리뷰 (`af628bf8`)

- **리뷰어:** Gemini 독립 서브에이전트 (`Gemini Neon (XHigh)`, 읽기 전용)
- **검토 범위:** 리워크 증분 `07d8f649..af628bf80fb05a8c5c799f3c4e160686a381caba` (8개 파일 전체 diff) 및 전체 누적 범위 `976ab6e7e2ba62329fe998536d64de7aa911f804..af628bf80fb05a8c5c799f3c4e160686a381caba` 교차 대조
- **`.meta` 확인:** `976ab6e7..af628bf8` 전체 범위에서 `.meta` 변경 없음 (신규 `.meta` 조기 커밋·AI 무단 생성 없음)
- **확인 결과:**
  - `CHECKPOINT_INTERVAL = 5`, `COMPRESSION_WIDTHS = [10, 8, 7, 6]` 단일 상수 분리 및 `GameTypes.ts`·`zone-tracks.json` 중복 필드 제거 확인 (`compressionCosts` 구역별 유지)
  - `resolveEffectivePoolWidth(compressionLevel)` 단순화 및 상수·JSON 필드 부재 단언 확인
  - `buildSaveZoneTrackCatalog` 4단계 헬퍼(`buildValidEnemySet`, `validateAndCollectZones`, `validateZoneTracksAndCollectRanges`, `createUnlockPairValidator`) 분할 및 기존 오류 코드 9종·`unlocksNextZoneId` 경계 계약 보존 확인
  - `CalendarSpawnLogic.ts` 공개 상수·함수·내부 타입·내부 헬퍼 전체 JSDoc 완비, `cc` import·`!` 단언·표시 문자열·세션 참조 0건 확인
  - `mvp-rewards-save.md` §5 #3·§7, `mvp-combat-economy.md` §4.1·§5.2, QA 문서 수치 정합 확인
- **이슈:** Critical 없음 · Important 없음
  - **Minor 1 [보류]:** `tests/game/enemy/CalendarSpawnLogic.test.ts:286` 인라인 주석의 구 용어 1줄 잔여(`자연 12/22` → `보정 전 12/22`) — 동작·계약 무영향이라 보류한다.
  - **Minor 2 [보류]:** `docs/planning/mvp-rewards-save.md:159` §6 분할 표 `F186c1` 행의 타 정본 수치 괄호 병기 — `F187` 수치 확정 또는 `F186` 마감 정리 시 함께 덜어낸다.
  - **Minor 3 [절차 안내]:** `docs/development/sessions/2027-01-01-f186c1-calendar-spawn-core-plan.md`의 리워크 이전 표현 — `user-verification` 진입 후 최종 푸시 전 동기화 필요 여부를 확인한다.
- **정책 · 설계 의견 (기록 전용):** 1차에서 기록된 다중 구역 체크포인트 기준(전역 `trackIndex % CHECKPOINT_INTERVAL === 0` vs 구역 내 로컬 인덱스)은 `CHECKPOINT_INTERVAL = 5`가 공통 상수로 확정됨에 따라 2구역 이상 확장 시점에 트랙 길이 5의 배수 고정 여부와 함께 결정한다.
- **최종 판정:** `병합 가능 여부 (Ready to merge): Yes`
