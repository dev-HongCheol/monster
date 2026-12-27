# F186a1 세이브 계약·검증 코어·방어력 순수 로직 코드 리뷰 기록

- **브랜치:** `feat/f186a1-save-core-defense`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`)
- **리뷰 커밋:** `1af3dc513bee5144471ef89ef5429d0dde3a4a3b..0399b7b56249f661673167e336266e695d3ed9a0`
- **최종 판정 (6차):** `Yes` (`Critical 0 / Important 0 / Minor 1` — `M5` 비차단 보류)

---

## 1차 리뷰 (커밋 `e738056`, `high`)

### Critical — 1건

- **C1 (`SaveLogic.ts:567, 985`) — 수정됨:** 신뢰할 수 없는 JSON 필드를 `String(itemKind)`·`String(checkpointTrackIndex)`로 변환하다 `{ toString: null }`·`{ toString: 1 }`에서 `TypeError`가 전파되는 문제를 제거했다. 필드명과 기대 타입만으로 오류 메시지를 생성하며 회귀 테스트 2건을 추가했다.

### Important — 5건

- **I1 (`SaveLogic.ts:611-627, 1206-1210, 1266-1270`) — 수정됨:** `commitRound` 최종 후보에 `validateSaveObject(nextSave, catalog)` 전체 검증을 적용해 기존 상태의 중복 `uid`와 스탯 상한 초과가 커밋 성공으로 통과되지 않도록 차단하고(중복은 `duplicate_uid`, 그 외는 `invalid_input`), 불필요해진 `collectExistingUids`를 제거했다. 회귀 테스트 2건을 추가했다.
- **I2 (`SaveLogic.ts:260-285`) — 수정됨:** `isCatalogReady`를 강화해 `spells`·`items`·`enemyIds`·`bosses`·`zoneBossIds`·`checkpointTrackIndices`의 비어 있지 않음, 각 항목 구조(`null` 차단), 식별자 길이·금지 키, `dropRolls` 범위(`1..10`), `dropPoolItemIds` 등록 여부를 검증한다. 미준비 카탈로그 회귀 테스트를 추가했다.
- **I3 (`SaveLogic.ts:93-111, 1221-1250`) — 수정됨:** `ISaveValidationBossInfo`에 필수 `dropPoolItemIds: readonly string[]`를 추가하고, `boss_victory`에서 최소 1개 이상·`dropRolls` 일치·해당 보스 드랍 풀 소속 여부를 강제한다. `dropRolls: 0` 거부 및 `leather_helmet` 풀 밖 드랍 거부 회귀 테스트를 추가했다.
- **I4 (`SaveLogic.ts:758-777, 847-855, 998-1006`) — 수정됨:** `spellSubLevels` 마법/잔가지 키, `zoneCompressionLevels` 구역 키, `enemyWeightLv`/`enemySpDropLv` 적 키 및 `isCatalogReady`의 모든 카탈로그 키에 `isValidId`(최대 64자·비공백·금지 키 차단)를 적용했다. 64자 허용·65자 거부 테스트를 추가했다.
- **I5 (`SaveLogic.ts:518-550, 1152-1154`) — 수정됨:** `validateJsonTreeSafety`를 분리해 `safeParseJsonWithoutPollution`과 `serializeSaveData` 양쪽이 동일한 비재귀 깊이(`32`)·금지 키(`__proto__`, `constructor`, `prototype`) 검사를 공유하도록 변경했다. `constructor` 키 직렬화 거부 회귀 테스트를 추가했다.

### Minor — 3건

- **M1 (`SaveLogic.ts:1-12, 1015, 1266`) — 수정됨:** 모듈 최상단에 4단계 처리 흐름 입구 요약을 추가하고, 코드 주석에서 문서 절·결정 번호 참조(`정본 §4.2 #8`, `D6`)를 실패 원인 직접 설명으로 바꿨다.
- **M2 (`SaveLogic.test.ts:264-293, 352-371`) — 수정됨:** `Record` 자리에 `null`, 장착 마법 중복, 슬롯 초과(7개), 미등록 잔가지 마법 테스트와 오류 코드 단언을 추가했다.
- **M3 (`mvp-rewards-save.md:14`, `pivot-roadmap.md:171`) — 부분 수정:** `mvp-rewards-save.md` 머리말의 `F186a~d`를 `F186a1~d`로 통일했다. `pivot-roadmap.md`는 이번 슬라이스 승인 범위 밖 파일이라 수정하지 않고 보류 기록으로 남긴다(후속 `F186a2` 또는 로드맵 정리 시 §6 참조로 통합 권장).

### 정책 · 설계 의견 (기록 전용)

- **단일 `lastCommittedRoundId` 키 범위 (`SaveLogic.ts:313-317, 1179-1181`):** `A → B → A` 순서의 지연 콜백 재정산은 단일 멱등 키 설계 범위이므로 구현 결함으로 분류하지 않는다. 후속 `SaveManager` 연동 시 활성 라운드 식별자 검증 필요 여부를 검토한다.

---

## 2차 재리뷰 (커밋 `6d2a471`, `medium`)

- **2차 판정:** `No` (`Critical 1 / Important 2 / 신규 Minor 0`) — 1차 `C1`, `I3`~`I5`, `M1`~`M3` 해결 확인, 아래 3건 수정 후 3차 재리뷰 진행

### Critical — 1건

- **C2 (`SaveLogic.ts:449-453, 1286-1290, 1343-1355`, I1 잔존) — 수정됨:** `commitRound`가 `cloneSaveData`로 복사·정산하기 전에 `validateSaveObject(currentSave, catalog)`를 먼저 실행하도록 변경했다(`mapValidationFailureToCommit` 공용 매핑). 유물 배열 4칸, 4번째 유물 중복 `uid`, 음수 SP 등 원본 손상을 복사 전에 거부하고 원본 참조를 보존한다. 회귀 테스트를 추가했다.

### Important — 2건

- **I6 (`SaveLogic.ts:329-363`, I2 잔존) — 수정됨:** `isCatalogReady`에서 `boss.zoneId`와 `zoneBossIds`의 양방향 일치, 초기 구역 `'1'` 존재, 초기 해금 쌍 `(0, 1)` 유효성(`try/catch` 포함)을 모두 검증하도록 강화했다. 회귀 테스트 2건을 추가했다.
- **I7 (`SaveLogic.ts:1269-1339`, 신규) — 수정됨:** `ISaveValidationBossInfo`에 필수 `minTrackIndex: number`를 추가하고 `isCatalogReady`에서 비음수 정수를 검증하며, `commitRound`의 `boss_victory`에서 `input.reachedTrackIndex < bossInfo.minTrackIndex`를 `invalid_input`으로 원자적 거부한다. 조기 승리(`reachedTrackIndex: 3, reachedZone: 1`) 거부 회귀 테스트를 추가했다.

---

## 3차 재리뷰 (커밋 `787d696`, `medium`)

- **3차 판정:** `No` (`Critical 1 / Important 3 / 신규 Minor 0`) — 2차 `C2`, `I6`, `I7` 해결 확인, 아래 4건 수정 후 4차 재리뷰 진행

### Critical — 1건

- **C3 (`SaveLogic.ts:373-377, 1149, 1310, 1317`) — 수정됨:** `checkUnlockPair(catalog, trackIndex, zone)` 공용 헬퍼를 도입해 `isCatalogReady`, `validateSaveObject`, `commitRound` 모두에서 예외와 비-`boolean` 반환을 `'error'`로 잡아 `catalog_not_ready`로 구조화 반환하고 원본 참조를 보존한다. 초기 쌍 이후 콜백 예외 회귀 테스트(`importSaveString`·`commitRound`)를 추가했다.

### Important — 3건

- **I8 (`SaveLogic.ts:1108-1115, 1156-1162`, `SaveLogic.test.ts:506-511, 564`) — 수정됨:** `validateSaveObject`에서 저장된 `clearedBossIds` 각 보스에 대해 `highestUnlockedTrackIndex < minTrackIndex`면 `invalid_schema`로 엄격 거부하도록 추가했다. 기존 정상 격파 테스트의 해금 상태도 트랙 `10`·구역 `2`로 맞추고, 조기 격파 기록 거부 회귀 테스트를 추가했다.
- **I9 (`SaveLogic.ts:293-304`) — 수정됨:** `isCatalogReady`에서 기본 시작 마법의 `memorizeCost <= BASE_MEMORIZE_CAPACITY(25)` 조건을 검사하도록 추가했다. 비용 `25` 통과·`26` 거부(`catalog_not_ready`) 경계 테스트를 추가했다.
- **I10 (`SaveLogic.test.ts:607-616`) — 수정됨:** `missingBoss`와 `wrongCount` 테스트에 `reachedTrackIndex: 10`, `reachedZone: 2`를 명시하고 실패 사유(`invalid_input`)와 원본 참조 보존을 단언하도록 수정했다.

---

## 4차 재리뷰 (커밋 `3e68770`, `medium`)

- **4차 판정:** `No` (`Critical 0 / Important 1 / Minor 1`) — 3차 `C3`, `I8`~`I10` 전부 해결 확인, 아래 2건 수정 후 5차 최종 확인 진행

### Important — 1건

- **I11 (`SaveLogic.ts:994-1017`) — 수정됨:** `validateItemSection`에서 `Object.keys(obj.equippedGear)` 길이와 각 키가 `ALL_GEAR_SLOTS` 7개 슬롯과 정확히 일치하는지 검사해 미등록 슬롯(`ring` 등)을 `invalid_schema`로 거부한다. `importSaveString`과 `commitRound`(원본 참조 보존 포함) 회귀 테스트를 추가했다.

### Minor — 1건

- **M4 (`SaveLogic.test.ts:755-790`) — 수정됨:** 최초 승리 멱등성 테스트 직후 `expect(first.save.clearedBossIds).toEqual(['imugi'])` 단언을 추가했다.

---

## 5차 재리뷰 (커밋 `ba99bf6`, `medium`)

- **5차 판정:** `No` (`Critical 0 / Important 1 / Minor 0`) — 4차 `I11`, `M4` 모두 해결 확인, 아래 1건 수정 후 6차 최종 확인 진행

### Important — 1건

- **I12 (`SaveLogic.ts:1071-1079, 1194-1226`) — 수정됨:** `validateSaveObject`에서 `pendingBossDrops`가 비어 있지 않으면 `lastCommittedRoundId` 존재, `clearedBossIds` 비어 있지 않음, 그리고 격파한 보스 중 수량(`<= dropRolls`)과 모든 아이템의 `dropPoolItemIds` 소속을 동시에 만족하는 보스가 최소 1개 존재하는지 검증한다. 정산 ID/격파 기록 부재·드랍 풀 밖 아이템·추첨 횟수 초과 거부 테스트와 정상 일부 폐기 재파싱 성공 테스트를 추가했고, 기존 `withPending` 테스트도 정상 승리 상태로 맞췄다.

---

## 6차 재리뷰 (커밋 `0399b7b`, `medium`)

- **6차 판정:** `Yes` (`Critical 0 / Important 0 / Minor 1`) — `I12` 해결 확인, 전체 변경 범위 신규 Critical·Important 0건, 추가 경계 실행 검증 8/8 통과

### Minor — 1건 (비차단 보류)

- **M5 (`SaveLogic.test.ts:560-597`) — 보류:** `orphanPending`이 정산 ID와 격파 기록을 동시에 누락하고 테스트 카탈로그에 보스가 1종뿐인 테스트 보강 권고. 현 구현은 정산 ID 단독 누락·격파 기록 단독 누락·복수 보스 드랍 풀/수량 교차 모두 정상 거부함을 6차 리뷰에서 직접 실행으로 확인했다. 후속 `F186c`/`F186d` 복수 보스 데이터 도입 시 보강 검토한다.
