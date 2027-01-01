# F207 적↔적 부드러운 분리 · 우선순위 가중치 · 불가사리 반복 돌진 및 F17 겹침 가드 계획

- **작성일:** 2027-01-01
- **브랜치:** `feat/f207-enemy-separation`
- **상태:** 기획 중 (설계·독립 설계 리뷰 완료 · 승인 대기)
- **대상 항목:** `F207` (구 `F201b`, 선행 `F201a` 완료 후 연속 후속 · 완료 시 [`backlog.md`](../backlog.md) **`F143`** 및 [`backlog-implement.md`](../backlog-implement.md) **`F17`** 함께 아카이브 마감)
- **정본:** [`spec/game-combat.md`](../spec/game-combat.md#2-이동-충돌-및-외곽-정지--플레이어-중앙-고정-적-원형-유지) — 적↔적 부드러운 분리, 분리 우선순위, 불가사리 외곽 충돌·반동 후퇴 반복 돌진 및 통과 반투명 규칙을 반영 · [`planning/enemy-system.md`](../../planning/enemy-system.md#3-이동-알고리즘-movement--어떻게-움직이나) — 돌진형 이동·군집 분리 동작 현행화 및 선행 슬라이스에서 제거된 바닥 마커 서술 정리

---

## 1. 문제 정의와 설계 결정

### 1.1 배경과 문제

선행 슬라이스([`2026-12-31-f201a-enemy-stop-and-orbit-plan.md`](2026-12-31-f201a-enemy-stop-and-orbit-plan.md))에서 플레이어 피격·외곽 정지를 중심 `(0, 0)` 반지름 `34px` 원형으로 통일하고 접촉 추격(`chase`·`zigzag`) 5종의 외곽 정지를 도입했다. 그러나 세 가지 전투 간섭 문제가 남아 있다.

1. **적끼리 한 점으로 포개지는 겹침([`backlog.md`](../backlog.md) `F143`):** 적 사이에 서로 밀어내는 힘이 없어 같은 방향에서 다가온 적 여러 마리가 플레이어 원 테두리의 한 점에 그대로 겹쳐 선다. 겹친 적은 폭발·범위 마법 한 방에 전부 맞아 광역 마법이 과도하게 강해지고, 반대로 0.5초 피격 틱([`PlayerDamageLogic.ts`](../../../game/assets/scripts/logic/player/PlayerDamageLogic.ts))은 틱당 최댓값 1회만 적용해 플레이어 입장에서는 위협과 시각 밀도가 어긋난다.
2. **원거리(`kite`) 길막과 근접 휘두르기(`melee_sweep`) 헛방 위험:** [`enemies.json`](../../../game/assets/resources/data/enemies.json)의 원거리 3종(`kumiho` `xpDrop: 30`, `mulgwisin` `40`, `imugi` `48`)은 근접 탱크(`dokkaebi`·`dueokshini` `35`)보다 경험치(SP) 드롭값이 높아 단순 무게 비교를 적용하면 원거리 적이 근접 적의 접근 경로를 막는다. 또한 `geuseundae`는 외곽 정지 거리(`58px`)와 휘두르기 사거리(`60px`) 차이가 `2px`뿐이라 공격 준비(붉은 점멸) 도중 옆·뒤 적에게 바깥으로 `3px`만 밀려도 휘두르기가 불발된다.
3. **불가사리(`bulgasari`) 본체 침투 · 1프레임 튐 · 후퇴 끼임 · `F17` 겹침 진동:** `bulgasari`(`collisionRadius = 32`, `stopDist = 64px`)는 현재 `lungeRange = 200px`에서 `180px`(`600 px/s × 0.3s`)를 달려 중심 `20px`(플레이어 원 안쪽 `44px` 침투)에 착지하거나 가까이서 돌진하면 반대편으로 관통한다. 쿨다운 뒤 코앞에서 다시 돌진해 본체와 발밑 마법진을 반복적으로 가리며, `lungeMovement`의 `Chase`·`Cooldown` 분기에 1px 이내 정지 가드가 없어 플레이어와 거의 겹치면 방향이 매 프레임 뒤집히는 진동(`F17`)이 가능하다. 반동 후퇴를 도입할 때도 뒤쪽 2~3열 적에게 가로막히면 1열에 끼어 재돌진 도움닫기를 확보하지 못한다.

### 1.2 사용자 확정 결정과 대안 비교

`gstack-plan-eng-review` 설계 점검, 2027-01-01 사용자 문답, 독립 설계 리뷰(9건 전량 반영)를 거쳐 아래 네 가지 핵심 경계를 확정했다.

| 쟁점 | 확정 채택안 | 기각안과 기각 사유 |
|---|---|---|
| **불가사리(`bulgasari`) 반복 돌진 및 착지 (`F17` 포함)** | **외곽 충돌 정지 + `Cooldown` 반동 후퇴(도움닫기) 반복 돌진 (채택):** `Lunge`와 `Chase` 이동에 `stepOutsidePlayerCircle`을 적용해 플레이어 외곽 경계(`64px`)에서 정확히 멈춰 부딪히게 한다(접촉 피해 정상 발동, 본체 가림·1프레임 튐 0건). 직후 `Cooldown`(1.5초) 동안 플레이어 반대쪽으로 `stepLungeRetreat`로 약 `100px` 물러나 `164px`(`lungeRange 200px` 안쪽)까지 도움닫기 거리를 확보한 뒤, 쿨다운 종료 즉시 다시 윈드업 → 돌진을 약 2.3초 주기로 반복한다. `lungeMovement`에 `lengthSqr < 1` 겹침 가드(`F17`)를 추가한다 | (1) 최초 1회 돌진 후 외곽에 붙어 재돌진 금지(기각): 1초 만에 일반 접촉 추격 적과 다를 바 없어져 돌격수 정체성이 사라진다. (2) 플레이어 관통 후 반대편 외곽 통과(기각): 돌진마다 캐릭터와 발밑 마법진을 덮고 지나가며 반대편 1열과 심하게 겹친다. (3) `Windup` 중 뒤로 당겼다 돌진(기각): `Windup`의 제자리 예고 규약이 깨지고 2열과 매번 충돌한다 |
| **불가사리 후퇴 시 둘러싼 적 처리 및 시각 피드백** | **후퇴 이동 중 적 무리 통과(`isExempt`) + 반투명 알파(`140`, 약 55%) 유체 연출 (채택):** `Cooldown` 동안 `164px` 목표 지점에 도달하기 전 실제로 뒤로 물러나는 동안(`speedFactor > 0`)에는 `Lunge`와 동일하게 분리 계산에서 제외(`isExempt = true`)해 뒤쪽 적 무리를 뚫고 매끄럽게 빠져나가며, 동시에 스프라이트 알파를 반투명(`RETREAT_GHOST_ALPHA = 140`)으로 낮춰 관통 상태임을 시각적으로 전달한다. `164px` 도착·정지/빙결·`Cooldown` 종료·사망·`reset` 시 즉시 불투명(`255`)으로 복원하고 일반 분리에 합류한다 | (1) 후퇴 중 일반 무게(`xpDrop 26`) 분리 참여(기각): 뒤쪽 2~3열에 도깨비 등이 몰려 있으면 1열에 갇혀 도움닫기를 못 한다. (2) 후퇴 중 주변 적 밀어내며 헤치고 이동(`isPinned`, 기각): 2~3열 밀집 시 주변 적 무리가 연쇄 출렁이고, 통과 반투명 쪽이 시각적으로 더 차분하고 명확하다 |
| **공격 준비·가격 중 분리 밀림 처리** | **행동 가능한 `melee_sweep` `Telegraph`/`Fire` 및 `bulgasari` `Windup` 중 위치 고정(`isPinned`), 그 외 정상 분리 (채택):** 행동 가능한 상태에서 공격 준비·가격 중일 때만 밀리지 않고 자리를 지키며 인접한 다른 적만 옆으로 비켜선다. `geuseundae`(여유 `2px`)의 휘두르기 헛방과 `bulgasari`(`Windup` 0.5초 동안 최대 `75px` 옆 밀림)의 돌진 조준 빗나감을 한꺼번에 차단한다. `stun`·`freeze`에 걸리면 행동 불능이므로 일반 정지 적과 동일하게 자리 양보를 허용한다 | 공격 준비 중에도 일반 적과 동일하게 밀림(기각): `geuseundae`가 사거리(`60px`) 밖으로 밀려 헛방 나고 `bulgasari`의 잠긴 돌진 방향(`lockDir`)이 플레이어 원을 빗나간다 |
| **분리 순수 로직 배치 구조 (Two Shapes)** | **형태 1 — `EnemySeparationLogic.ts` 신규 순수 모듈 + [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts) `lateUpdate` 단일 패스 (채택):** 개별 적 이동([`MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts))과 다중 적 군집 분리(`EnemySeparationLogic.ts`)를 파일로 나누고, 모든 `EnemyController.update`가 끝난 뒤 `GameManager.lateUpdate`에서 1회 대칭 패스로 분리를 적용한다 | 형태 2 — `MovementLogic.ts` 통합 + 각 `EnemyController.update` 분산 호출(기각): `MovementLogic.ts`가 약 560줄로 비대해져 두 추상화 층이 뒤섞이고, `update` 분산 실행은 컴포넌트 순서에 따라 비대칭 쏠림과 구 그리드 참조가 생긴다 |

### 1.3 아키텍처 형태 비교 및 8대 레드 플래그 점검

- **인터페이스 깊이 비교:** 형태 1은 쌍 중복 제거(`j > i`), 진영·무게 가중치, 원거리 접선 보정, 감쇠·속도 상한, `clampOutsidePlayerCircle` 재클램프를 `computeSeparationStep` 단일 순수 함수 뒤에 감춘다. 호출부(`GameManager.lateUpdate`)는 `EnemyController.fillSeparationAgent(out)`으로 스냅샷 채우기 → 함수 1회 호출 → 변위가 있는 노드만 `setPosition` 3단계만 알면 된다.
- **8대 레드 플래그 선별 결과:**
  1. **얕은 모듈:** 해당 없음 — `computeSeparationStep` 1개 진입점이 이웃 질의·우선순위·접선 보정·속도 상한·외곽 재클램프를 모두 소유한다.
  2. **정보 누수:** `EnemyController`의 내부 상태(`_lungeState`, `_attackState`, `_control`, `_data`)를 `GameManager`가 엿보지 않도록 `fillSeparationAgent(out)` 단일 메서드가 유효성 판별과 스냅샷 기입을 캡슐화한다.
  3. **시간 분해:** `SpatialGrid` 채우기·쌍 계산·클램프를 호출부로 찢지 않고 `computeSeparationStep` 1회 호출 안에 응집한다.
  4. **패스스루 메서드:** `SpatialGrid.queryRadius`가 `forEachInRadius`에 위임해 반경 스캔 로직 중복을 제거한다.
  5. **소유권 분산:** `GameManager.lateUpdate`가 적 좌표를 변경한 직후 `this._gridFrame = -1`로 전투용 `_enemyGrid` 캐시를 무효화해 두 그리드가 서로 다른 좌표를 보지 않게 한다.
  6. **두 가지 방법 공존:** 외곽 정지 경계 계산은 기존 `MovementLogic.playerStopDistance`·`clampOutsidePlayerCircle`·`stepOutsidePlayerCircle` 단일 출처를 재사용한다.
  7. **내부 구현 노출:** `EnemySeparationLogic`은 테스트와 호출부가 실제로 필요로 하는 순수 규칙(`separationShares`, `adjustKitePushDirection`, `computeSeparationStep`)만 공개한다.
  8. **수동 동기 목록:** 적 스탯(`collisionRadius`, `speed`, `xpDrop`, `movement`, `moveParams`)은 [`enemies.json`](../../../game/assets/resources/data/enemies.json) 한 곳에서 읽고, 분리 질의 반경은 활성 에이전트 중 정규화된 `maxRadius`에서 동적으로 유도한다.

### 1.4 성공 기준

1. [`SpatialGrid.ts`](../../../game/assets/scripts/logic/combat/SpatialGrid.ts)가 정수 셀 키, SoA 버킷 풀(`{ items, xs, ys }`), `forEachInRadius`(거대 반경 직접 순회 폴백 포함), 생성자 `cellSize` 검증(`RangeError`), `insert` 비유한 좌표 가드를 구현해 정상 상태 힙 할당 0건과 참조 해제를 달성하며 기존 [`SpatialGrid.test.ts`](../../../tests/game/combat/SpatialGrid.test.ts) 전체가 100% 통과한다.
2. `game/assets/scripts/logic/enemy/EnemySeparationLogic.ts`가 아래 분리 규약을 cc 비의존 순수 로직으로 구현한다.
   - 최소 유지 거리: 일반 적↔적 `(rA + rB) × 0.85`, 근거리·돌격 ↔ 원거리(`kite`) `(rA + rB) × 1.0`. 비유한·음수 `radius`는 `0`으로 정규화해 전체 분리 마비를 차단한다.
   - 밀림 상한과 감쇠: `SEPARATION_DAMPING = 0.6`, 프레임당 상한 `enemy.speed × 1.5 × dt`. 정지(`stun`)·빙결(`freeze`) 중에도 기본 `speed`를 유지해 겹침 자리 양보를 허용한다.
   - 우선순위: 돌진(`Lunge`) 및 반동 후퇴 이동 중(`isExempt`)은 양쪽 다 밀지 않고 통과, 행동 가능한 `melee_sweep` `Telegraph`/`Fire` 및 `bulgasari` `Windup`(`isPinned`)은 자신 `0`·상대 `1.0`, 근거리·돌격 ↔ 원거리(`kite`)는 원거리 `1.0` 양보 + `rawA = (-ux, -uy)`·`rawB = (+ux, +uy)` 방향별 `adjustKitePushDirection` 보정 후 양쪽 **`+=`** 누적, 동진영끼리는 `xpDrop` 반비례 가중치(`wB / (wA + wB)`).
   - 동일 좌표(`dist <= 1e-4`) 겹침 시 `Math.min(a.id, b.id)`·`Math.max(a.id, b.id)` 기반 배열 순서 불변 황금각 결정적 분리 방향을 사용해 NaN·무한 정체를 막는다.
   - 최종 적용 루프에서 `pLen <= 1e-5` 또는 `move <= 0`이면 `outX[i] = 0; outY[i] = 0`을 명시적으로 기록해 잔차 오염을 차단하고, 이동이 있는 비면제 적에게 `MovementLogic.clampOutsidePlayerCircle`을 적용해 플레이어 원 안쪽 침투를 0건으로 막는다.
3. [`MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts)에 `F17` 겹침 가드(`lungeMovement`의 `lengthSqr < 1` 영벡터 반환 + JSDoc `stepLungeRetreat` 안내)와 `lungeRetreatDistance`·`stepLungeRetreat`가 추가되어, `bulgasari`가 외곽(`64px`) 충돌 정지 → `Cooldown` 동안 `164px`까지 반동 후퇴(오버슈트·떨림 0) → 쿨다운 종료 후 즉시 재돌진을 반복한다.
4. [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts)는 `_moveLunge`를 외곽 정지·반동 후퇴로 갱신하고, 후퇴 이동 중(`_retreatingGhost`) 반투명 알파(`RETREAT_GHOST_ALPHA = 140`) 합성·복원 및 `fillSeparationAgent(out)` 단일 메서드를 제공하며 800줄 경고선 이내를 유지한다.
5. [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts)의 `lateUpdate(dt)`가 모든 `EnemyController.update(dt)` 완료 후(Cocos 3.8 공식 실행 순서 Context7 검증 완료) 재사용 버퍼로 단일 분리 패스를 실행하고, `getLabBridge().isLabStage()` 및 `!Number.isFinite(dt) || !(dt > 0)` 가드, `playerNode?.isValid`·`hurtboxOffsetY` 적용, `_sepCtrls.length = 0` 및 `onDestroy()` 참조 정리, 이동 발생 시 `_gridFrame = -1` 무효화를 수행한다.
6. 정본 2종([`game-combat.md`](../spec/game-combat.md) · [`enemy-system.md`](../../planning/enemy-system.md))이 새 분리·반복 돌진·통과 반투명 규칙과 바닥 마커 제거 현행 상태에 맞게 갱신된다.
7. `pnpm wf verify`(biome · 전체 `typecheck` · 전체 `vitest`), `node .claude/workflow.mjs check-links`, `check-docs`, `check-meta`(사용자 Cocos 에디터 `.meta` 생성 후)가 전부 통과하고, 인게임 수동 QA에서 포위 분산·원거리 양보·불가사리 반복 돌진 및 후퇴 반투명 통과·그슨대 정상 휘두르기·실험실 고정 배치가 확인된다.

### 1.5 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)):** `§0` 최우선 대기 항목 `F207`(구 `F201b`, 선행 `F201a` 완료)을 수행한다. `§1`의 `F186`·`F187`은 범위 밖이다.
- **보관 백로그 키워드 검색 결과:**
  - [`backlog.md`](../backlog.md) **`F143`**(적끼리 겹침·간섭 처리): 본 슬라이스 완료 시 `pr-ready`에서 아카이브로 마감한다.
  - [`backlog-implement.md`](../backlog-implement.md) **`F17`**(돌진 `Chase`·`Cooldown` 겹침 가드): 본 슬라이스에서 `lungeMovement` 가드 + 테스트로 해결하고 `pr-ready`에서 아카이브로 마감한다.
  - [`backlog.md`](../backlog.md) `F203`(`flame_ring` 링 반경 튜닝), `F204`(원거리 확산탄 재설계), `F206`(임시 플레이스홀더), `F136`(동시 적 수 목표), [`backlog-implement.md`](../backlog-implement.md) `F202`(`xpDrop→spDrop` 개명), `F205`(`player.json` 미사용 `speed` 제거), `F23`(`KITE_DEADZONE_BAND` 추출), `G1 S2`(`unregisterEnemy` swap-remove 등)는 이번 슬라이스 범위 밖으로 둔다.
- **타 워크트리 격리 및 비목표:** `SpellCaster.ts`·`spells.json`·`player.json`·`enemies.json`·`main.scene`·`Enemy.prefab`은 수정하지 않는다. 불가사리 별도 돌진 버스트 피해(`attack.type: "lunge"`, `enemy-system.md` §14), 별도 후퇴 전용 스프라이트/이미지 아트 추가(코드 반투명 알파 처리로 구현하며 최종 아트 연출은 `F148` 소관), 0.5초 피격 틱 규칙 변경은 비목표다.

---

## 2. 변경 파일과 프레임 실행 흐름

| 영역 | 파일 | 구분 | 핵심 역할 |
|---|---|---|---|
| **공간 그리드** | [`game/assets/scripts/logic/combat/SpatialGrid.ts`](../../../game/assets/scripts/logic/combat/SpatialGrid.ts) | 수정 | 정수 셀 키, SoA 버킷 풀(할당 0), `forEachInRadius`(대반경 폴백), 생성자/`insert` 가드 |
| **군집 분리 순수 로직** | `game/assets/scripts/logic/enemy/EnemySeparationLogic.ts` | 신규 | `SeparationAgent`, `MutableSeparationAgent`, `separationShares`, `adjustKitePushDirection`, `computeSeparationStep` |
| **돌진 이동 순수 로직** | [`game/assets/scripts/logic/enemy/MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts) | 수정 | `lungeMovement` `F17` 겹침 가드(`lengthSqr < 1`), `lungeRetreatDistance`, `stepLungeRetreat` |
| **적 컴포넌트** | [`game/assets/scripts/components/enemy/EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts) | 수정 | `_moveLunge` 외곽 정지·반동 후퇴, 후퇴 통과 반투명 알파(`RETREAT_GHOST_ALPHA`), `fillSeparationAgent(out)` 단일 메서드 |
| **게임 매니저** | [`game/assets/scripts/systems/GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts) | 수정 | `lateUpdate(dt)` 단일 분리 패스, 재사용 버퍼·참조 해제(`onDestroy`), 실험실·`dt` 가드, `_gridFrame = -1` 무효화 |
| **정본 문서 (2종)** | [`docs/development/spec/game-combat.md`](../spec/game-combat.md) | 수정 | §2 적↔적 분리·우선순위·돌진 반복·통과 반투명 규칙 추가 및 기각된 대안 기록 |
| | [`docs/planning/enemy-system.md`](../../planning/enemy-system.md) | 수정 | §1·§3·§6·§7·§13 돌진 반동 후퇴·군집 분리 반영 및 구 바닥 마커 서술 정리 |
| **테스트 (신규 1 + 수정 2)** | `tests/game/enemy/EnemySeparation.test.ts` | 신규 | 분리 규칙 전수·원거리 양방향 접선·돌진/후퇴 통과·휘두르기/윈드업 고정·CC 양보·200마리 브루트포스 parity |
| | [`tests/game/enemy/EnemyMovement.test.ts`](../../../tests/game/enemy/EnemyMovement.test.ts) | 수정 | `F17` 겹침 가드, `lungeRetreatDistance`·`stepLungeRetreat`, `bulgasari` 다주기 반복 돌진 시뮬레이션 |
| | [`tests/game/combat/SpatialGrid.test.ts`](../../../tests/game/combat/SpatialGrid.test.ts) | 수정 | `forEachInRadius` parity, SoA 버킷 재사용 오염 방지, 생성자/`insert`/대반경/대좌표 가드 |

**신규 파일 / `.meta` 안내:** 프로덕션 신규 파일은 `game/assets/scripts/logic/enemy/EnemySeparationLogic.ts` 1건이다. AI는 `.meta`를 생성하지 않으며, 사용자가 `user-verification` 단계에서 Cocos Creator 에디터를 열어 인게임 검증을 수행할 때 자동 생성된 `EnemySeparationLogic.ts.meta`를 `PR승인` 이후 커밋·푸시한다([`ops-cocos-assets.md`](../spec/ops-cocos-assets.md)).

### 프레임 실행 흐름 (Cocos 3.8 `update` → `lateUpdate`)

```text
[1단계: 모든 컴포넌트 update(dt)]
  ├─ GameManager.update(dt)
  │    ├─ _frameToken++ (전투용 _enemyGrid 지연 재구축 키)
  │    └─ _tickPlayerDamage(dt) · 타이머 감소
  ├─ SpellCaster / Projectile update(dt)
  │    └─ gm.queryEnemiesInRadius / collectTargetsInRadius (직전 lateUpdate 무효화 시 최신 좌표로 재구축)
  └─ 각 EnemyController.update(dt)
       ├─ CC 틱 → applied = appliedStrength(_control)
       ├─ _move(dt, applied)
       │    ├─ chase / zigzag → stepOutsidePlayerCircle (외곽 정지)
       │    ├─ melee_sweep    → Telegraph/Fire 시 정지, 그 외 _holdAtMeleeRange / stepToward
       │    ├─ kite           → kiteDirection (선호 사거리 유지)
       │    └─ lunge          → tickLunge (toHurtbox 기준)
       │         ├─ Chase     → lungeMovement(F17 가드) + stepOutsidePlayerCircle
       │         ├─ Windup    → 정지 + 붉은 점멸 (행동 가능 시 isPinned=true)
       │         ├─ Lunge     → stepOutsidePlayerCircle (외곽 64px 충돌 정지, isExempt=true)
       │         └─ Cooldown  → stepLungeRetreat (164px까지 반동 후퇴; 이동 중 isExempt=true & 반투명 α=140)
       ├─ _tickEnemyAttack(dt, applied)
       ├─ _checkContactDamage(applied) (불가사리 충돌 프레임 즉시 64 < 66 성립)
       └─ _updateTint(applied) (플래시 > 텔레그래프 > CC > 후퇴 반투명 α=140 > 기본 복원)

[2단계: 모든 update 완료 후 GameManager.lateUpdate(dt)]
  ├─ 가드: !_started || state !== Playing || isLabStage() || _enemies.length < 2 || !Number.isFinite(dt) || !(dt > 0)
  ├─ 유효 활성 적마다 enemy.fillSeparationAgent(agent)로 재사용 풀 채움(할당 0), count < 2면 정리 후 return
  ├─ 첫 유효 적의 playerNode?.isValid 좌표 + playerData(hurtboxRadius, hurtboxOffsetY)로 _scratchHurtbox 구성
  ├─ computeSeparationStep(count, agents, hurtbox, dt, _sepGrid, _sepOutX, _sepOutY)
  │    ├─ 1) _sepGrid.clear() → 비면제·유한 좌표 에이전트만 인덱스 삽입 + 정규화 maxRadius 산출
  │    ├─ 2) 비면제 i: forEachInRadius(x, y, r_i + maxRadius) → j > i 쌍만 1회 평가
  │    │      ├─ isExempt(돌진·후퇴 이동 중) → 통과 (0, 0)
  │    │      ├─ isPinned(행동 가능 휘두르기 준비·가격 / 돌진 Windup) → 자신 0, 상대 1.0
  │    │      ├─ 근접↔원거리(kite) → 원거리 1.0 양보 + rawA=(-ux,-uy)/rawB=(+ux,+uy)별 adjustKitePushDirection → 양쪽 +=
  │    │      └─ 동진영 → xpDrop 반비례 가중치 wB/(wA+wB) → 양쪽 +=
  │    └─ 3) 각 적 i: pLen <= 1e-5 또는 move <= 0이면 outX/outY=0 명시 기록; 아니면 damping(0.6)+상한 → clampOutsidePlayerCircle
  ├─ dx !== 0 || dy !== 0 인 적만 node.setPosition(x + dx, y + dy, z)
  ├─ _sepCtrls.length = 0 (프레임 말미 컨트롤러 참조 즉시 해제)
  └─ movedCount > 0 이면 _gridFrame = -1 (다음 프레임 전투 그리드 최신 좌표 동기화)
```

---

## 3. 모듈별 구현 사양

### 3.1 `SpatialGrid.ts` — 할당 없는 반경 순회 · SoA 버킷 풀 · 정수 셀 키

> **쉬운 풀이:** 수백 마리 적이 매 프레임 서로 이웃을 찾을 때 임시 객체와 배열·문자열이 쌓여 프레임이 끊기지 않도록, 공간 격자의 내부 저장 구조를 재사용 풀과 숫자 키로 바꾸고 결과를 콜백으로 바로 넘기는 순회 기능을 덧붙입니다.

- **생성자 가드:** `!Number.isFinite(cellSize) || cellSize <= 0`이면 `RangeError`를 던져 음수·0·`NaN` 셀 크기로 인한 무한 루프나 질의 실패를 차단한다.
- **정수 셀 키 (`_cellKey(cx, cy)`):** `cx`, `cy`가 안전 정수 구간(`[-33554432, 33554431]`, 셀 크기 `128` 기준 ±42억 px) 안이면 `(cx + 0x2000000) * 0x4000000 + (cy + 0x2000000)` 숫자를 반환하고, 극단 좌표만 `${cx},${cy}` 문자열로 폴백한다.
- **SoA 버킷 풀 (`{ items: T[]; xs: number[]; ys: number[] }`):** 엔트리 객체 `{ item, x, y }` 할당을 제거하고 세 병렬 배열 묶음을 버킷 단위로 풀링한다. `clear()` 시 점유됐던 버킷의 `items.length = 0; xs.length = 0; ys.length = 0;`을 실행해 이전 `T` 참조를 즉시 해제한 뒤 `_bucketPool`에 반납한다.
- **`insert(item, x, y)` 가드:** `!Number.isFinite(x) || !Number.isFinite(y)`이면 즉시 반환해 `size` 오염과 유령 버킷을 막는다.
- **`forEachInRadius(x, y, radius, visitor)`:**
  - `this._size === 0 || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius < 0`이면 즉시 반환한다.
  - 예상 스캔 셀 수 `(maxCx - minCx + 1) * (maxCy - minCy + 1) > this._cells.size`이면(예: 거대 반경 `1e9`) 셀 격자 대신 `this._cells.values()`를 직접 순회해 행(hang)을 원천 차단한다.
  - 제곱거리 `dx * dx + dy * dy <= radius * radius`를 통과한 항목마다 `visitor(item)`을 호출한다. JSDoc에 "순회 콜백(`visitor`) 실행 중 `insert`·`clear`를 호출하지 않는다"는 계약을 명시한다.
- **`queryRadius(x, y, radius)`:** 내부적으로 `forEachInRadius`를 호출해 기존 반환 타입과 계약을 100% 유지한다.

### 3.2 `EnemySeparationLogic.ts` — 적↔적 부드러운 분리 순수 로직

> **쉬운 풀이:** 서로 겹친 적들을 밀어내는 규칙 전체를 엔진과 무관한 순수 계산 모듈로 모읍니다. 무거운 탱크는 버티고 가벼운 적은 비켜서며, 원거리 적은 플레이어 안쪽으로 떠밀리지 않고 옆으로 비켜나고, 밀린 뒤에도 어떤 적도 플레이어 몸 안으로 들어가지 못하게 막습니다.

- **상수:**
  - `SEPARATION_MIN_RATIO = 0.85` (동진영 최소 거리 배율)
  - `SEPARATION_KITE_RATIO = 1.0` (근거리·돌격 ↔ 원거리 최소 거리 배율)
  - `SEPARATION_SPEED_MULT = 1.5` (밀림 속도 상한 배율: `speed * 1.5 * dt`)
  - `SEPARATION_DAMPING = 0.6` (1프레임 완화 계수 — 진동 억제)
  - `SEPARATION_KITE_OUTWARD_BIAS = 0.25` (원거리 안쪽 밀림 보정 시 접선 + 약한 바깥쪽 편향)
- **`SeparationAgent` / `MutableSeparationAgent`:**
  - `id: number` (`spawnId`), `x: number`, `y: number`, `radius: number`, `speed: number` (정지·빙결 중에도 기본 `data.speed`), `weight: number` (`xpDrop`), `isKite: boolean`, `isExempt: boolean` (`Lunge` 또는 후퇴 이동 중), `isPinned: boolean` (행동 가능한 `melee_sweep` `Telegraph`/`Fire` 또는 `bulgasari` `Windup`).
- **`separationShares(a, b): [number, number]`:**
  1. `a.isExempt || b.isExempt` → `[0, 0]`
  2. `a.isPinned && b.isPinned` → `[0, 0]`
  3. `a.isPinned` → `[0, 1]`, `b.isPinned` → `[1, 0]`
  4. `a.isKite !== b.isKite` → `a.isKite ? [1, 0] : [0, 1]`
  5. 동진영: `wA = Number.isFinite(a.weight) && a.weight > 0 ? a.weight : 1`, `wB = ...` → `[wB / (wA + wB), wA / (wA + wB)]`
- **`adjustKitePushDirection(rawPushDir, kitePos, circle, kiteId): Vec2`:**
  - 입력 `rawPushDir`는 항상 "원거리 적이 **밀려날 방향** 단위 벡터"다.
  - `outward = normalize(kitePos - circleCenter)` (거리 0이면 `{ x: 1, y: 0 }`).
  - `dot = rawPushDir.x * outward.x + rawPushDir.y * outward.y`. `dot >= 0`이면 `rawPushDir` 그대로 반환.
  - `dot < 0`(플레이어 안쪽 밀림)이면 안쪽 성분을 제거한 접선 `tang = rawPushDir - dot * outward`를 정규화한다. 정면 일직선(`hypot(tang) <= 1e-4`)이면 `(kiteId & 1) === 0 ? 1 : -1` 부호로 결정적 접선 `(-outward.y * sign, outward.x * sign)`을 취한 뒤 `normalize(tang + outward * SEPARATION_KITE_OUTWARD_BIAS)`를 반환한다.
- **`computeSeparationStep(count, agents, circle, dt, grid, outX, outY): number`:**
  - 경계 방어: `n = Math.min(Math.max(0, count), agents.length, outX.length, outY.length)`. `0..n-1`의 `outX`/`outY`를 `0`으로 초기화하고, `n < 2 || !Number.isFinite(dt) || dt <= 0`이면 `0` 반환.
  - `grid.clear()` 후 비면제(`!a.isExempt`)이면서 `Number.isFinite(a.x) && Number.isFinite(a.y)`인 에이전트만 인덱스 `i`로 삽입하고, 정규화 반경 `r = Number.isFinite(a.radius) && a.radius > 0 ? a.radius : 0`의 최댓값 `maxRadius`를 구한다.
  - 각 비면제·유한 좌표 에이전트 `i`에 대해 `queryR = (rA + maxRadius) * SEPARATION_KITE_RATIO`로 `grid.forEachInRadius(a.x, a.y, queryR, (j) => ...)` 실행(`j <= i` 스킵으로 쌍당 1회).
  - 겹침 판정: `ratio = a.isKite !== b.isKite ? SEPARATION_KITE_RATIO : SEPARATION_MIN_RATIO`, `minDist = (rA + rB) * ratio`. `distSq < minDist * minDist`일 때 `overlap = minDist - dist`.
  - 단위 방향 `(ux, uy)` (`a → b`): `dist > 1e-4`이면 `(dx / dist, dy / dist)`. `dist <= 1e-4`이면 배열 순서 불변 황금각 `angle = Math.min(a.id, b.id) * 2.399963 + Math.max(a.id, b.id) * 1.13`, `sign = a.id <= b.id ? 1 : -1`로 `(Math.cos(angle) * sign, Math.sin(angle) * sign)` 생성.
  - **방향별 `+=` 누적 (부호 반전 차단):**
    - `shareA > 0`이면 `a`가 밀려날 방향 `rawA = { x: -ux, y: -uy }` → `a.isKite && !b.isKite`일 때 `adjustKitePushDirection(rawA, a, circle, a.id)` 적용 → `outX[i] += pushA.x * overlap * shareA; outY[i] += pushA.y * overlap * shareA`.
    - `shareB > 0`이면 `b`가 밀려날 방향 `rawB = { x: ux, y: uy }` → `b.isKite && !a.isKite`일 때 `adjustKitePushDirection(rawB, b, circle, b.id)` 적용 → `outX[j] += pushB.x * overlap * shareB; outY[j] += pushB.y * overlap * shareB`.
  - **최종 적용 및 0 초기화 루프:** 각 `i`에 대해 `px = outX[i], py = outY[i], pLen = Math.hypot(px, py)`. `a.isExempt || pLen <= 1e-5`이면 `outX[i] = 0; outY[i] = 0; continue;`. `maxPush = (Number.isFinite(a.speed) && a.speed > 0 ? a.speed : 0) * SEPARATION_SPEED_MULT * dt`, `move = Math.min(pLen * SEPARATION_DAMPING, maxPush)`. `move <= 0`이면 `outX[i] = 0; outY[i] = 0; continue;`. 스케일링된 후보 좌표에 `clampOutsidePlayerCircle(candidate, circle, rA)`를 적용해 최종 변위 `(clamped.x - a.x, clamped.y - a.y)`를 `outX[i]`·`outY[i]`에 기록하고 0이 아니면 `movedCount++`.

### 3.3 `MovementLogic.ts` — 불가사리 반복 돌진 반동 후퇴 및 `F17` 겹침 가드

> **쉬운 풀이:** 불가사리가 플레이어와 거의 겹쳤을 때 방향이 흔들리는 버그(`F17`)를 막고, 외곽에 부딪힌 뒤 쿨다운 동안 뒤로 일정 거리 물러나 다시 도움닫기해 돌진하도록 순수 이동 함수를 추가합니다.

- **`lungeMovement(state, lockedDir, toPlayer)` (`F17` 수정):** `Chase`·`Cooldown` 기본 분기에서 `toPlayer.x * toPlayer.x + toPlayer.y * toPlayer.y < 1`이면 `{ x: 0, y: 0 }`을 반환해 1px 이내 진동을 차단한다. JSDoc에 "기본 분기는 `Chase`/일반 추격용이며, 반동 후퇴 패턴의 `Cooldown`은 `stepLungeRetreat`를 사용한다"고 명시한다.
- **상수:** `LUNGE_RETREAT_OFFSET_PX = 100`, `LUNGE_RETREAT_MARGIN_PX = 30`.
- **`lungeRetreatDistance(stopDist, lungeRange): number`:**
  - 비유한 값이면 `0` 반환. 먼저 `s = Math.max(0, stopDist)`, `r = Math.max(0, lungeRange)`로 음수를 클램프한 뒤, `r <= s`이면 `s`를 반환한다.
  - 일반 경우 `Math.max(s, Math.min(r - LUNGE_RETREAT_MARGIN_PX, s + LUNGE_RETREAT_OFFSET_PX))`를 반환한다(`bulgasari` 실데이터: `stopDist = 64`, `lungeRange = 200` → **`164px`**).
- **`stepLungeRetreat(current, circle, enemyRadius, lungeRange, maxStep, overlapPx?): Vec2`:**
  - 비유한 입력 또는 `maxStep <= 0`이면 `{ x: current.x, y: current.y }` 반환.
  - `retreatDist = lungeRetreatDistance(playerStopDistance(circle.radius, enemyRadius, overlapPx), lungeRange)`.
  - `dx = current.x - circle.centerX`, `dy = current.y - circle.centerY`, `dist = Math.hypot(dx, dy)`.
  - `dist >= retreatDist - STOP_BOUNDARY_EPS`이면 이미 도움닫기 거리에 도달했으므로 `current` 복사본을 그대로 반환한다(오버슈트·미세 진동 0).
  - `dist === 0`이면 결정적 `+x` 방향 `{ x: circle.centerX + Math.min(maxStep, retreatDist), y: circle.centerY }` 반환.
  - 일반 경우 `step = Math.min(maxStep, retreatDist - dist)`만큼 바깥 단위 벡터 `(dx / dist, dy / dist)`로 이동해 정확히 `retreatDist`에 착지한다.

### 3.4 `EnemyController.ts` · `GameManager.ts` — 컴포넌트 배선 및 통과 반투명 연출

> **쉬운 풀이:** 적 컴포넌트는 불가사리 이동을 외곽 정지·반동 후퇴에 연결하고 뒤로 빠지는 동안 반투명하게 표시하며, 게임 매니저가 매 프레임 마지막(`lateUpdate`)에 모든 적의 분리를 한꺼번에 처리합니다.

- **`EnemyController.ts` (~+30줄, 총 ~795줄로 800줄 경고선 이내 유지):**
  - 상수·필드: `RETREAT_GHOST_ALPHA = 140` (약 55% 불투명도), `private _retreatingGhost: boolean = false;`, `private _ghostTinted: boolean = false;` (`reset()`과 `_startDeath()`에서 모두 `false`로 초기화).
  - `_moveLunge(dt, applied)`: `hurtbox = this._hurtboxAt(targetPos)` 기준 `toHurtbox`로 `tickLunge`를 돌린다. 매 틱 시작에 `this._retreatingGhost = false`로 두고 상태별 분기한다.
    - `LungeState.Lunge`: `speedFactor > 0`일 때 `stepOutsidePlayerCircle(myPos, this._lockDir, params.lungeSpeed * speedFactor * dt, hurtbox, this.collisionRadius)`로 이동(`next.x !== myPos.x || next.y !== myPos.y`일 때만 `setPosition`). 외곽 `64px` 충돌 정지(같은 프레임 `_checkContactDamage`가 `64 < 66`으로 접촉 피해 제출).
    - `LungeState.Cooldown`: `speedFactor > 0`일 때 `stepLungeRetreat(myPos, hurtbox, this.collisionRadius, params.lungeRange, this._data.speed * speedFactor * dt)`를 호출해 실제 이동이 발생(`next.x !== myPos.x || next.y !== myPos.y`)하면 `setPosition`과 함께 `this._retreatingGhost = true`를 켠다(목표 거리 `164px` 도달·정지/빙결 시 `false` → 통과·반투명 즉시 해제).
    - `LungeState.Chase`: `speedFactor > 0`일 때 `lungeMovement` + `stepOutsidePlayerCircle` (`next.x !== myPos.x || next.y !== myPos.y`일 때만 `setPosition`).
  - `_applyTintBlend(target, blend)` & `_updateTint(applied)`: 알파 채널에 `this._retreatingGhost ? RETREAT_GHOST_ALPHA : b.a`를 반영하고, `_updateTint`의 CC 분기 아래에 `else if (this._retreatingGhost)` 분기를 두어 기본색 + 반투명(`140`)을 적용한다(복원 래치에 `_ghostTinted` 포함, `_updateFlash` 종료 후에도 같은 프레임 `_updateTint`가 반투명을 유지).
  - `fillSeparationAgent(out: MutableSeparationAgent): boolean` 단일 메서드: `if (!this._data || this._dead || this._despawned || !this.node.activeInHierarchy) return false;`. 현재 위치·`spawnId`·`collisionRadius`·기본 `speed`·`xpDrop`·`isKite`·`isExempt = this._lungeState === LungeState.Lunge || this._retreatingGhost`·`isPinned = (this._isMeleeStriking() || this._lungeState === LungeState.Windup) && moveSpeedFactor(appliedStrength(this._control)) !== 0`를 기입하고 `true` 반환.
- **`GameManager.ts` (~+65줄):**
  - 재사용 필드: `_sepGrid = new SpatialGrid<number>(GRID_CELL_SIZE)`, `_sepAgents: MutableSeparationAgent[] = []`, `_sepCtrls: EnemyController[] = []`, `_sepOutX = new Float64Array(64)`, `_sepOutY = new Float64Array(64)`, `_scratchHurtbox: HurtboxCircle = { centerX: 0, centerY: 0, radius: 0 }`.
  - `lateUpdate(dt: number)`:
    1. 가드: `!this._started || this._state !== GameState.Playing || getLabBridge().isLabStage() || this._enemies.length < 2 || !Number.isFinite(dt) || !(dt > 0)`이면 즉시 반환.
    2. 활성·유효 적마다 `_sepAgents` 풀 슬롯(부족 시에만 확장)에 `enemy.fillSeparationAgent(slot)` 호출 → `true`인 적만 `_sepCtrls[count] = enemy`로 수집하며, 첫 유효 적의 `enemy.playerNode?.isValid`가 참이면 그 좌표를 기록(없으면 `(0, 0)`).
    3. `count < 2`이면 `_sepCtrls.length = 0; return;`. `_sepOutX`/`_sepOutY` 용량이 `count` 미만이면 2배 확장.
    4. `DataManager.instance?.playerData`로 `_scratchHurtbox`(`centerX = px`, `centerY = py + (pd?.hurtboxOffsetY ?? 0)`, `radius = pd?.hurtboxRadius ?? 0`) 구성 후 `computeSeparationStep` 호출.
    5. 변위가 `(0, 0)`이 아닌 적만 `node.setPosition(agent.x + dx, agent.y + dy, z)` 호출.
    6. `_sepCtrls.length = 0`으로 컨트롤러 참조를 즉시 비우고, `movedCount > 0`이면 `this._gridFrame = -1`로 전투용 `_enemyGrid`를 무효화한다(`GameManager.ts:115, 259`의 그리드 재구축 주석도 현행화).
  - `onDestroy()`: 기존 정리 외 `_sepCtrls.length = 0; _sepAgents.length = 0; _sepGrid.clear(); _enemyGrid.clear();` 추가.

---

## 4. 테스트 계획 · 실패 모드 · 성능 분석 (`gstack-plan-eng-review`)

### 4.1 테스트 커버리지 다이어그램 및 계획

```text
CODE PATHS                                              USER FLOWS / SCENARIOS
[+] SpatialGrid.ts                                      [+] 군집 포위 분산 (F143)
  ├── constructor() [cellSize <= 0 / 비유한 RangeError]     ├── [GAP] 다수 접촉 적 360° 원형 포위 분산 (한 점 겹침 0)
  │   └── [GAP]         잘못된 cellSize 예외 가드            ├── [GAP] 탱크(dokkaebi) vs 스워머(dalgyal) 무게 우선순위
  ├── _cellKey() [정수 키 / 대좌표 폴백]                    ├── [GAP] 근접↔원거리(kite) 양방향(a=kite, b=kite) 100% 양보·안쪽 침투 0
  │   ├── [★★★ TESTED] 음수·원점·대좌표(10^6) — T5·T8       ├── [GAP] stun·freeze 적 자리 양보 + 외곽 재클램프
  │   └── [GAP]         정수 경계 밖 극단 좌표(±1e10) 폴백   └── [GAP] 200마리 대량 군집 그리드 vs 브루트포스 동등성
  ├── forEachInRadius() [SoA 풀 / 대반경 직접 순회]         [+] 불가사리 반복 돌진 & 후퇴 통과 (F207 · F17)
  │   └── [GAP]         parity · 대반경(1e9) · 비유한/음수   ├── [GAP] 200px → 외곽 64px 충돌 정지 (관통·튐 0, 접촉 피해 성립)
  └── clear() / insert() [SoA 버킷 풀 / 비유한 무시]         ├── [GAP] Cooldown 1.5s 동안 164px 반동 후퇴 → 즉시 재돌진 반복
      ├── [★★  TESTED] 기본 재구축 — T7                    ├── [GAP] 돌진(Lunge)·후퇴 이동 중(isExempt) 적 무리 통과(도미노 0)
      └── [GAP]         연속 재사용 오염 0 · NaN 좌표 무시   ├── [GAP] Windup(0.5s) 중 위치 고정(isPinned) → 조준 빗나감 0
[+] EnemySeparationLogic.ts [신규]                         └── [GAP] F17: 1px 이내 근접 시 Chase/Cooldown 진동 0
  ├── separationShares()                                [+] 근접 휘두르기 & 실험실 보호
  │   └── [GAP]         isExempt / isPinned / kite / xpDrop ├── [GAP] geuseundae Telegraph/Fire 위치 고정(사거리 60 내 유지)
  ├── adjustKitePushDirection()                         └── [GAP] [수동 QA] 후퇴 반투명(α=140) 복원 & 실험실 고정 배치 불변
  │   └── [GAP]         바깥·접선 유지 / 안쪽→접선+편향 / 일직선
  └── computeSeparationStep()
      ├── [GAP]         a=kite / b=kite 양방향 += 누적(부호 검증)
      ├── [GAP]         pLen<=1e-5·move<=0 0 초기화 · 비유한 radius
      ├── [GAP]         동일 좌표 배열 순서 불변 황금각 분리
      ├── [GAP]         속도 상한(1.5×speed×dt) + 외곽 재클램프
      └── [GAP]         200마리 SpatialGrid parity
[+] MovementLogic.ts
  ├── lungeMovement()
  │   ├── [★★  TESTED] Lunge/Windup/Chase — EnemyMovement:166
  │   └── [GAP]         lengthSqr < 1 영벡터 가드 (F17)
  └── lungeRetreatDistance() / stepLungeRetreat()
      └── [GAP]         실데이터 164px 착지·음수 클램프·오버슈트 0·정중앙 폴백

Legend: ★★★ behavior + edge + error | ★★ happy path | ★ smoke check | [GAP] qa-setup에서 RED 테스트 추가 대상
```

- **단위·통합 테스트 추가 계획 (`qa-setup` RED 작성):**
  1. `tests/game/enemy/EnemySeparation.test.ts` (신규):
     - `separationShares`: `isExempt`(통과), `isPinned`(단독·쌍방), 근접↔`kite`(100% 양보), 동진영 `xpDrop` 가중치(`dalgyal 18` vs `dokkaebi 35`), `weight <= 0` 폴백 검증.
     - `adjustKitePushDirection`: 바깥쪽 통과, 안쪽 밀림→접선+바깥 편향(`dot(result, outward) > 0`), 정면 일직선 `kiteId` 홀짝 분기, 정중앙 퇴화 검증.
     - `computeSeparationStep`: **`a`가 `kite(i < j)`일 때와 `b`가 `kite(i < j)`일 때 양쪽 모두 안쪽 침투 0·바깥/접선 이동 성립 단언**, `pLen <= 1e-5`·`speed = 0` 잔차 0 초기화 단언, `radius = Infinity`/`NaN` 정규화로 타 적 정상 분리 유지, 동일 좌표 배열 순서(`A, B` vs `B, A`) 불변 황금각 분리, 속도 상한 `speed * 1.5 * dt`, `stun`/`freeze` 양보, 분리 직후 `clampOutsidePlayerCircle` 적용으로 침투 `0px` 보장, 200마리 무작위 배치 `SpatialGrid` vs 브루트포스 parity 검증.
     - 실데이터(`player.json` + `enemies.json`) 시뮬레이션: `geuseundae` `isPinned=true` 사거리 `60px` 내 유지, `bulgasari` `Windup` `isPinned=true` 조준 유지 및 `Lunge`/후퇴 `isExempt=true` 통과 단언.
  2. [`tests/game/enemy/EnemyMovement.test.ts`](../../../tests/game/enemy/EnemyMovement.test.ts) (확장):
     - `F17` 회귀 테스트: `lungeMovement(Chase/Cooldown, lock, { x: 0.5, y: 0 })` 등 `lengthSqr < 1` 입력에서 `{ x: 0, y: 0 }` 반환 단언.
     - `lungeRetreatDistance`·`stepLungeRetreat`: `bulgasari` 실데이터(`stopDist=64, lungeRange=200` → `164`), 음수 입력 클램프 순서, 이미 도달 시 제자리 정지, 큰 `dt` 오버슈트 0, `dist=0` `+x` 폴백, 비유한 가드 검증.
     - `bulgasari` 다주기 시뮬레이션(300프레임, 5초): `250px` 출발 → `200px` 윈드업 → `64px` 충돌 정지(접촉 피해 `circleIntersectsCircle === true`, 침투 `0`) → `164px` 반동 후퇴 → **2회 이상 반복 돌진 진입** 단언.
  3. [`tests/game/combat/SpatialGrid.test.ts`](../../../tests/game/combat/SpatialGrid.test.ts) (확장):
     - `forEachInRadius` 200마리 브루트포스 parity, SoA 버킷 풀 연속 `clear()`/`insert()` 오염 0, 생성자 `cellSize <= 0`/`NaN` `RangeError`, `insert` 비유한 좌표 무시, 대반경(`1e9`) 폴백 즉시 완료, 음수·`NaN`·`Infinity` 반경 가드, 정수 키 경계 밖 대좌표(`±1e10`) 폴백 검증.
- **인게임 수동 QA 항목 (`qa-setup` 체크리스트 작성):**
  - Cocos Creator 3.8 에디터 로드 시 `EnemySeparationLogic.ts.meta` 자동 생성 및 콘솔 에러 0건 확인.
  - 다수 근접 적(`dalgyal`·`cheonyeo`·`dokkaebi`)이 플레이어 둘레에 원형으로 고르게 퍼져 포위하고 한 점에 겹치지 않는지 확인.
  - 원거리 적(`kumiho`·`imugi`·`mulgwisin`)이 근접 적에게 길막을 주지 않고 옆으로 비켜서며 플레이어 안쪽으로 떠밀리지 않는지 확인.
  - `bulgasari`가 적 무리를 뚫고 플레이어 외곽(`64px`)에 부딪힌 뒤, **반투명 상태로 뒤쪽 적을 통과해 `164px`까지 물러난 다음 불투명으로 돌아와 쿨다운마다 반복 돌진**하는지, 1프레임 튐·본체 겹침·피격 플래시/CC/사망 알파 잔류가 없는지 확인.
  - `geuseundae` 등 `melee_sweep` 적이 무리 속에서도 공격 준비 중 밀려 헛방 치지 않는지, 정지(`stun`)·빙결(`freeze`)에 걸린 적이 겹침 시 자리를 양보하는지 확인.
  - 이펙트 실험실(`?lab=measure`)에서 적이 분리로 흩어지지 않고 스폰 자리에 고정되는지 확인.

### 4.2 실패 모드 및 성능 분석

| 경로 | 현실적 실패 모드 | 완화 · 커버리지 | 사용자 노출 |
|---|---|---|---|
| **원거리(`kite`) 100% 양보 방향·부호** | `a=kite`일 때 `-=` 누적 부호 반전으로 원거리 적이 플레이어 안쪽으로 끌려 들어옴 | `rawA=(-ux,-uy)`·`rawB=(+ux,+uy)` 분리 후 양쪽 `+=` 누적 + `clampOutsidePlayerCircle` 최후 방어 + 양방향 테스트 | 테스트가 머지 전 차단 |
| **공용 `outX`/`outY` 잔차 오염** | 상쇄되어 `0 < pLen <= 1e-5`가 된 에이전트에 누적 잔차가 남아 불필요한 `setPosition`·무효화 유발 | `pLen <= 1e-5`·`move <= 0` 분기에서 `outX[i]=0; outY[i]=0` 명시 기록 + 버퍼 길이 경계 `Math.min` 방어 + 단위 테스트 | 테스트가 머지 전 차단 |
| **불가사리 후퇴 끼임 · 윈드업 빗나감 · 알파 잔류** | 뒤쪽 2~3열에 갇혀 도움닫기 실패, `Windup` 0.5초 중 밀려 조준 빗나감, 사망/풀 재사용 후 반투명 잔류 | 후퇴 이동 중 `isExempt=true` + `RETREAT_GHOST_ALPHA=140`, `Windup` 중 `isPinned=true`, `reset()`·`_startDeath()`에서 `_retreatingGhost`/`_ghostTinted` 초기화 | 테스트 + 인게임 QA로 차단 |
| **`SpatialGrid` GC 급증 · 거대 반경 행 · 참조 잔류** | 매 프레임 800개 객체/배열 할당, 거대 반경 셀 루프 행, `_sepCtrls` 꼬리 참조 누수 | SoA 버킷 풀(할당 0·`.length=0` 해제) + 정수 키 + `cells.size` 초과 시 직접 순회 폴백 + `lateUpdate` 말미 `_sepCtrls.length=0` 및 `onDestroy()` 정리 | 테스트·리뷰로 차단 |
| **이펙트 실험실 적 흩어짐 · `dt=NaN`** | `lateUpdate` 가드 누락으로 실험실 고정 적이 밀려나거나 `dt=NaN`으로 좌표 오염 | `lateUpdate` 최상단 `isLabStage()` + `!Number.isFinite(dt) || !(dt > 0)` 가드 | 코드·수동 QA로 차단 |
| **치명적 갭 (Critical Gaps)** | **0건** — 독립 설계 리뷰에서 드러난 CRITICAL 2건·IMPORTANT 4건·MINOR 3건 전량 설계에 반영 완료 | — | — |

- **성능 스케일 (적 `N = 200~400`마리 기준, `[estimated]`):**
  - `GRID_CELL_SIZE = 128`, 최대 적 반경 `40`(`dueokshini`) → 분리 최대 질의 반경 `80px` → 적당 조회 셀 수 최대 `2×2 = 4칸`.
  - 쌍 중복 제거(`j > i`), SoA 버킷 풀, 정수 키, `forEachInRadius`, `GameManager` 재사용 `_sepAgents`·`Float64Array` 조합으로 정상 상태 분리 패스의 프레임당 힙 할당을 **0건**으로 달성한다.
- **병렬화 전략:** 순차 구현(단일 전투 이동·분리 축에 강하게 결합된 5개 파일, 독립 병렬 레인 이득 없음).

---

## 5. 설계 완료 후 PR 크기 재점검 및 리뷰어 안내

완성된 설계(독립 설계 리뷰 9건 및 후퇴 반투명 연출 반영 후) 기준으로 변경 규모를 재측정했다.

| 지표 | 측정치 | 권장 기준 | 판정 |
|---|---|---|---|
| **핵심 변경 파일 수** | **7개** (프로덕션 5개 + 정본 2개) | 5~8개 | 기준 이내 |
| **예상 프로덕션 코드 줄 수** | **순증 약 +385줄** (`+420 / -35줄`, 주석 제외 실행 코드 약 ~275줄 `[estimated]`) | 300~400줄 | 기준 이내 |
| **섞인 관심사 수** | **1개** (`F207` 적 군집 포위·분리 및 돌진 간섭 일괄 해소) | 1개 | 기준 이내 |

- **판정:** 모든 지표가 기준 이내이므로 **`f207-enemy-separation` 단일 PR 유지**로 확정한다.
- **권장 독립 코드 리뷰어 모델 레벨 (`ops-skill-routing.md` 기준):** 코어 전투·상태 머신 변경 및 핵심 파일 7개(약 385줄)에 해당하므로 `verification` 1차 코드 리뷰는 기본 **Gemini(`"Gemini Neon (XHigh)"`)**로 실행한다(사용자가 원하면 `gpt` 또는 다른 레벨로 변경 가능).

---

## 6. 구현 작업 요약 (Implementation Tasks)

- [ ] **T1 (`qa-setup`, human: ~3h / CC: ~10min)** — `tests/game/enemy/EnemySeparation.test.ts` 신규 작성 및 [`EnemyMovement.test.ts`](../../../tests/game/enemy/EnemyMovement.test.ts)·[`SpatialGrid.test.ts`](../../../tests/game/combat/SpatialGrid.test.ts)에 RED 테스트 추가, `docs/qa/f207-enemy-separation-test.md` 체크리스트 초안 작성
- [ ] **T2 (`implementation`, human: ~2h / CC: ~10min)** — [`SpatialGrid.ts`](../../../game/assets/scripts/logic/combat/SpatialGrid.ts) 정수 셀 키·SoA 버킷 풀·`forEachInRadius`(대반경 폴백)·생성자/`insert` 가드 구현
- [ ] **T3 (`implementation`, human: ~4h / CC: ~15min)** — `game/assets/scripts/logic/enemy/EnemySeparationLogic.ts` 신규 구현(`separationShares`·`adjustKitePushDirection`·`computeSeparationStep` 양방향 `+=` 누적·0 초기화·정규화 반경·순서 불변 황금각)
- [ ] **T4 (`implementation`, human: ~1.5h / CC: ~10min)** — [`MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts) `F17` 겹침 가드 및 `lungeRetreatDistance`·`stepLungeRetreat` 구현
- [ ] **T5 (`implementation`, human: ~3h / CC: ~15min)** — [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts)(`_moveLunge`·후퇴 반투명 알파·`fillSeparationAgent(out)`, 800줄 이내 유지)와 [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts)(`lateUpdate` 단일 패스·재사용 버퍼·참조 해제·실험실/`dt` 가드·그리드 무효화) 배선
- [ ] **T6 (`implementation`, human: ~1h / CC: ~5min)** — 정본 2종([`game-combat.md`](../spec/game-combat.md)·[`enemy-system.md`](../../planning/enemy-system.md)) 갱신 및 `wf canon-done` 기록
- [ ] **T7 (`verification` ~ `pr-ready`, human: ~2h / CC: ~15min)** — `pnpm wf verify`·`check-links`·`check-docs`·`check-qa`, `Gemini Neon (XHigh)` 독립 코드 리뷰, 사용자 Cocos 에디터 인게임 QA 및 `EnemySeparationLogic.ts.meta` 커밋, `F207`·`F143`·`F17` 아카이브 마감

---

## 7. Reality Rows · 결정 원장 · 독립 설계 리뷰 반영

### Reality Rows (`gstack-plan-reality`)

- `REALITY: premise-table pass 모든 사실 주장 9건(player.json R34/offsetY=0, enemies.json 12종 수치, melee_sweep stopDist<=range, bulgasari 180px 침투, kite xpDrop 역전, StatusEffectLogic SLOW=0.5, Cocos 3.8 lateUpdate 공식 순서, GameManager playerNode 부재, EnemyController._applyTintBlend 알파 구조) 코드·공식 문서 직접 확인 (unverified=0) game/assets/resources/data/player.json:1`
- `REALITY: already-done pass origin/main(8159e9f9) 확인 완료: F201a 외곽 정지·마커 제거와 F206 ID 재번호(F207)만 반영되었고 F207 본체 분리·돌진 반동 후퇴·F17 가드는 미구현 docs/development/next-up.md:10`
- `REALITY: surface-check pass Cocos 3.8 Component.lateUpdate 공식 문서(Context7) 및 pnpm wf verify/check-links/check-docs/check-meta 인터페이스 확인 완료 game/assets/scripts/systems/GameManager.ts:114`
- `REALITY: binding-decisions pass 선행 F201a 확정(hurtboxRadius=34, hurtboxOffsetY=0, SpellCaster 무수정)과 이번 세션 확정 D1~D4 일치 확인 docs/development/spec/game-combat.md:18`
- `REALITY: numbers pass player.json(R=34, offsetY=0)[measured: player.json], bulgasari(r=32, stopDist=64, lungeRange=200, retreatDist=164, speed=100, cooldown=1.5)[measured: enemies.json], geuseundae(r=26, stopDist=58, range=60)[measured: enemies.json], 예상 변경 7파일·+385줄[estimated] game/assets/resources/data/enemies.json:68`
- `REALITY: deferred-asks pass F201a 핸드오프 §6의 모든 요구사항(SpatialGrid 분리·xpDrop 가중치·원거리 양보/접선·돌진 통과·재돌진/착지·F17·clampOutsidePlayerCircle·stun/freeze 양보) 전부 포함, F202~F206·돌진 버스트 피해·별도 후퇴 스프라이트 아트는 비목표 명시 docs/development/sessions/2026-12-31-f201a-enemy-stop-and-orbit-plan.md:332`
- `REALITY: pr-count pass 단일 PR 1건(핵심 7파일, 순증 약 +385줄, 관심사 1개)으로 추가 분할 게이트 비용 없음 docs/development/sessions/2027-01-01-f207-enemy-separation-plan.md:208`

### 결정 원장 (Decision Ledger)

- **D1 (`bulgasari` 반복 돌진 및 착지, `F17`):** State: `approved` · Actual answer: 사용자 선택 A (외곽 충돌 정지 후 `Cooldown` 반동 후퇴 도움닫기로 반복 돌진) · Accepted scope: `MovementLogic` `lungeMovement` `F17` 가드 + `lungeRetreatDistance`/`stepLungeRetreat` + `EnemyController._moveLunge` 외곽 정지·반동 후퇴 배선.
- **D2 (공격 준비·가격 중 분리 밀림):** State: `approved` · Actual answer: 사용자 선택 A (행동 가능한 공격 준비·가격 중 위치 고정, 대기·추격·CC 정지 중 정상 분리) + 독립 설계 리뷰 #6 반영(`bulgasari` `Windup` 0.5초 고정 통일) · Accepted scope: `isPinned = (_isMeleeStriking() || _lungeState === LungeState.Windup) && canAct`.
- **D3 (분리 순수 로직 배치 구조):** State: `approved` · Actual answer: 사용자 선택 A (`EnemySeparationLogic.ts` 신규 순수 모듈 분리) · Accepted scope: 신규 `EnemySeparationLogic.ts` + 인게임 검증 시 Cocos 에디터 `.meta` 생성.
- **D4 (`bulgasari` 후퇴 시 둘러싼 적 처리 및 반투명 연출):** State: `approved` · Actual answer: 사용자 선택 B + 반투명 연출 요청 (후퇴 이동 중 적 무리 통과 `isExempt` + `RETREAT_GHOST_ALPHA = 140` 반투명 알파 합성·복원) · Accepted scope: `_retreatingGhost`/`_ghostTinted` 상태 및 `_applyTintBlend`/`_updateTint` 알파 합성, `isExempt = Lunge || _retreatingGhost`.
- **독립 설계 리뷰 반영 (in-host Gemini `xhigh` 읽기 전용 서브에이전트):** CRITICAL 2건(`adjustKitePushDirection` `+=` 방향 정정, `outX`/`outY` `pLen <= 1e-5`·`move <= 0` 0 초기화), IMPORTANT 4건(`SpatialGrid` SoA 0할당·가드·대반경 폴백, `GameManager` 참조 정리·`dt` NaN·`hurtboxOffsetY`, 비유한 `radius` 정규화, `bulgasari` `Windup` `isPinned` + `lungeMovement` JSDoc), MINOR 3건(`_enemyGrid` 주석, `fillSeparationAgent` 표기 통일, 배열 순서 불변 황금각·음수 클램프 순서·불필요 `setPosition` 생략) 전량 반영 완료.
- **Approval readiness: PASS** (checked IDs: D1, D2, D3, D4 — 모든 항목 사용자 직접 답변 확인 완료).

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Outside Review | in-host Gemini (`xhigh` read-only subagent, `ops-skill-routing.md` policy) | Independent 2nd opinion | 1 | unavailable (external codex skipped per repo default; native in-host completed) | 9 findings (2 CRITICAL, 4 IMPORTANT, 3 MINOR), 9/9 resolved in plan |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | ISSUES OPEN | 9 issues (all resolved in plan), 0 critical gaps |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | — |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

- **OUTSIDE COVERAGE:** `in-host` Gemini (`xhigh` read-only subagent) completed (9 findings, 9/9 resolved in plan); external `codex` provider skipped per repository `ops-skill-routing.md` Gemini-default policy (`outside_status: unavailable`).
- **VERDICT:** ENG REVIEW COMPLETE (9 findings resolved, 0 critical gaps) — ready for user `기획승인`
NO UNRESOLVED DECISIONS
