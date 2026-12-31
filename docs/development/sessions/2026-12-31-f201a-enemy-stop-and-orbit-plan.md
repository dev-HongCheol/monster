# F201a 플레이어 오프셋 원형 피격 판정 전환 · 적 외곽 정지 경계 · 바닥 마커 제거 계획

- **작성일:** 2026-12-31
- **브랜치:** `feat/f201a-enemy-stop-and-orbit`
- **상태:** 계획 확정 대기 (`기획승인` 전 · 단일 PR 유지 예외 확정)
- **대상 항목:** `F201a` (선행 슬라이스 · [`backlog.md`](../backlog.md) `F143` 1차 분할 승계 · `F66 ③` 오프셋 해소 반영, 후속 `F201b`는 [`next-up.md`](../next-up.md) `§0` 대기)
- **정본:** [`spec/game-combat.md`](../spec/game-combat.md) · [`design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`design/spec/art-direction.md`](../../design/spec/art-direction.md) — 플레이어 피격 판정을 발밑 쪽 오프셋 원형(`hurtboxRadius=34`, `hurtboxOffsetY=-10`)으로 전환하고, 접촉 추격(`chase`·`zigzag`) 적의 원형 외곽 정지 경계 규칙과 바닥 텔레그래프 마커 제거 정책(본체 붉은 점멸 유지)을 반영한다
- **설계 방식:** 직전 `gstack-plan-eng-review` 1회 + HTML 시각 비교(`surround-compare.html`) 기반 원형 전환 방법 1 내장 설계 재점검(피격 판정·적 이동·발사체·프리팹·정본 3종의 경계 계약과 엣지 케이스 전수 대조)
- **독립 코드 리뷰어:** `gemini` 기본 — 코어 전투 피격 판정 전환(사각형 → 오프셋 원형)·적 이동 경계·`Enemy.prefab` 구조 편집·정본 3종 개편이 포함되므로 **`Gemini Neon (XHigh)`** 권장

---

## 1. 문제, 목표 및 확정 범위

### 1.1 해결하려는 문제

1. **접촉 추격 적의 플레이어 중앙 겹침:** 중앙 고정형 마법 디펜스로 전환한 뒤에도 직선 추격(`chase`) 4종(`dalgyal`·`cheonyeo`·`jangsanbeom`·`dokkaebi`)과 지그재그 추격(`zigzag`) 1종(`eodukshini`)은 플레이어 중심 좌표 `(0, 0)`까지 파고든다([`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts#L438-L456), [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts#L728-L742)). 그 결과 다수의 적이 플레이어 본체를 가리고 한 점에 포개져 가독성과 전투 감각을 해친다.
2. **세로 사각형(`AABB`) 외곽 정지의 비대칭 포위망과 발밑 마법진 가림:** 기존 플레이어 피해 사각형(`28×70`, `hurtboxHalfWidth=14`, `hurtboxHalfHeight=35`) 기준으로 외곽 정지를 적용하면, 좌우는 중심에서 바짝 붙고 상하는 멀어져 찌그러진 타원형 포위망이 만들어진다. 또한 정본 발밑 마법진(지름 `77px`, 15° 납작 타원, Cocos 기준 발밑 점 `y = -34.2`, 마법진 하단 `y = -44.2`)을 아래쪽에서 다가온 적이 덮어 가리는 문제가 생긴다.
3. **회피 불가 환경의 바닥 텔레그래프 마커 오버드로우:** 플레이어가 `(0, 0)`에 고정되어 바닥 방향·범위를 보고 피할 수 없는 상태에서, 돌진 경로 마커(`lungeMarker`)와 근접 부채꼴 마커(`meleeConeMarker`)는 시인성만 떨어뜨리고 적 개체마다 불필요한 자식 노드(`LungeMarker` → `Sprite`, `MeleeConeMarker` → `Graphics`) 생성과 렌더링 비용을 유발한다([`Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab#L70-L395)).

### 1.2 사용자 확정 결정과 대안 비교

2026-12-31 `gstack-plan-eng-review` 문답과 HTML 포위 형상 비교 데모(`docs/temp/2026-12-31-enemy-separation-and-orbit/surround-compare.html`) 실물 확인을 거쳐 아래 여섯 가지 경계 결정을 확정했다.

| 쟁점 | 확정 채택안 | 기각안과 기각 사유 |
|---|---|---|
| **플레이어 피격·외곽 정지 형상** | **발밑 쪽 오프셋 원형(방법 1: `hurtboxRadius = 34`, Cocos `hurtboxOffsetY = -10`)으로 피격 판정과 외곽 정지를 전면 통일 (채택):** HTML Canvas에서 아래쪽 `+10px`은 **Cocos Creator 2D 좌표계(`+Y` 위쪽)에서 `hurtboxOffsetY = -10`**이다. 원 중심 `(player.x, player.y - 10)`과 반지름 `34`는 원 상단 `+24`·원 하단 `-44`를 만들어 발밑 마법진 최하단(`-44.2`)과 `0.2px` 차이로 정확히 맞물리며, 360° 균일한 원형 포위망을 형성한다. `player.json` 데이터로 둬 추후 플레이하며 반지름·오프셋을 튜닝할 수 있게 하고, 플레이어 피격 판정(`HitboxLogic`·`EnemyController`·`EnemyProjectile`)과 접촉 추격 외곽 정지(`MovementLogic`)를 모두 이 오프셋 원형으로 통일한다 | (1) 세로 사각형(`AABB`, `14×35`) 유지(기각): 좌우·상하 포위 거리가 크게 벌어지고 발밑 마법진 하단이 가려지며, `AABB ⊕ Disk` 선분 교차 기하가 불필요하게 복잡해진다. (2) 원 중심 `0` · 반지름 `44`(방법 2, 기각): 좌우 여백이 몸 폭 대비 과도하게 넓어진다 |
| **타 워크트리(`F186b2b`) 격리 및 `SpellCaster.ts` 범위** | **`SpellCaster.ts` 무수정 유지 + `player.json`의 `collisionRadius: 20` 보존 (채택):** 타 워크트리(`F186b2b`)가 수정 중인 `SpellCaster.ts`는 이번 슬라이스에서 건드리지 않는다. `SpellCaster`의 궤도 파묻힘 방지 바닥값이 읽는 `player.json`의 `collisionRadius: 20`도 유지한다. `flame_ring` 회전 중심 및 자동 조준 기준을 `(0, -10)`으로 동기화할지 여부는 `F186b2b` 머지 후 [`F203`](../backlog.md#b-밸런싱)에서 함께 다룬다 | `F201a`에서 `SpellCaster.ts` 궤도 중심까지 동시 수정(기각): 타 워크트리 `F186b2b`와 파일 충돌이 발생한다 |
| **바닥 마커 제거 깊이** | **프리팹 자식 노드 + 스크립트 + 실행되지 않는 순수 헬퍼·테스트 일괄 제거 (채택):** [`Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab)의 `LungeMarker`·`MeleeConeMarker` 자식 노드(및 바인딩)를 삭제하고, [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts)의 마커 코드·`Graphics` import와 호출부가 0건이 되는 `MovementLogic.lungeReach`·`vectorToAngle`·`EnemyAttackLogic.meleeConeMarkerArc` 및 전용 테스트를 함께 제거한다. 본체 붉은 점멸(`TELEGRAPH_COLOR`)과 준비 모션은 유지한다 | (1) 스크립트 비활성화만 하고 프리팹 노드 유지(기각): 대량 스폰 시 적 1마리당 쓰지 않는 자식 노드 3개가 계속 생성된다. (2) 마커 호출만 제거하고 헬퍼·테스트 보존(기각): 프로덕션 호출부가 0건인 실행되지 않는 코드(dead code)가 남는다 |
| **외곽 정지 경계 적용 대상** | **접촉 추격(`chase`·`zigzag`) 5종만 적용, `melee_sweep` 3종은 기존 `_holdAtMeleeRange` 유지 · `bulgasari`(`lunge`)는 `F201b`로 이월 (채택):** `geuseundae`(반지름 `26`, `melee.range = 60`)는 오프셋 원형 기준 아래쪽 외곽 정지 위치가 `y = -10 - (34 + 26 - 2) = -68`로, 플레이어 중심 `(0, 0)`에서의 거리 `68px`가 자신의 휘두르기 사거리(`60px`)보다 `8px` 멀어 아래쪽 공격이 영구 불발된다. 또한 `bulgasari`는 거리 `200px`에서 `180px`를 돌진해 중심 `20px` 지점에 착지하므로(`200 - 180 = 20`), 돌진 직후 외곽 클램프를 걸면 `20px → 64px`로 1프레임 순간이동 튐이 생긴다. 따라서 `melee_sweep`은 기존 사거리 정지를 유지하고, `bulgasari`는 `F201b`에서 돌진 재돌진 제한·착지 규칙(`F17` 포함)과 일괄 처리한다 | (1) `geuseundae` 사거리 상향 통일(기각): `enemies.json` 밸런스 수치가 변경된다. (2) `bulgasari` 비돌진 추격만 선반영(기각): 돌진 착지(`20px`) 문제는 어차피 `F201b`에서 다시 설계해야 한다 |
| **어둑시니(`eodukshini`) `zigzag` 유지 여부** | **`zigzag` 유지 + 오프셋 원 외곽 도달 시 정지 (채택):** [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts#L247)의 자동 조준은 발사 순간 위치로 직선 사격하므로, `zigzag`는 직선 단발 투사체를 흘려내는 교란형 잡몹 정체성을 만든다. 접근 중에만 흔들리고 원형 외곽 경계에 닿으면 즉시 정지해 코앞 진동을 막는다 | `zigzag` 제거 후 `chase` 전환(기각): 어둑시니 고유의 이동 개성과 범위·궤도 마법 대응 구도가 사라진다 |
| **백로그 ID 및 `flame_ring`·`F143` 관계** | **`F201a`·`F201b` 진행 + `F143` 분할 승계 표기 + `F202`(`xpDrop→spDrop`)·`F203`(`flame_ring`) 등록 + `F66 ③` 반영 (채택):** [`backlog.md`](../backlog.md#b-밸런싱)의 `F143`에 `F201a`·`F201b` 승계를 명시해 중복 착수를 막고, `flame_ring`은 [`F203`](../backlog.md#b-밸런싱)으로 분리하며, 플레이어 피격 중심 오프셋(`F66 ③`)은 이번 전환으로 해소됨을 반영한다 | `F143`을 `F143a`·`F143b`로 재명명하거나 `F201a`에 `spells.json` 조정을 합침(기각): 이미 생성된 브랜치·핸드오프 ID 체계를 되돌려야 하고 타 워크트리와 격리가 깨진다 |

### 1.3 아키텍처 형태 비교 (Two Shapes) 및 레드 플래그 점검

- **형태 1 (채택 — `HitboxLogic` 원-원 통일 + `MovementLogic` 원형 외곽 정지·클램프 3함수 응집):**
  - `player.json`·`GameTypes.ts`에서 구 `hurtboxHalfWidth`·`hurtboxHalfHeight`를 `hurtboxRadius`(34)·`hurtboxOffsetY`(-10)로 교체한다.
  - `HitboxLogic.ts`에서 `circleIntersectsBox`를 `circleIntersectsCircle`로 교체해 `EnemyController._checkContactDamage`와 `EnemyProjectile._checkPlayerHit`가 같은 오프셋 원 판정을 공유한다.
  - `MovementLogic.ts`에 `HurtboxCircle`, `PLAYER_CONTACT_OVERLAP_PX = 2`, `playerStopDistance`, `clampOutsidePlayerCircle`, `stepOutsidePlayerCircle`을 추가하고, `EnemyController`의 `_followPlayer`와 `_moveZigzag`가 원 중심 `(player.x, player.y + hurtboxOffsetY)`을 향해 `stepOutsidePlayerCircle` 단일 경로를 호출한다.
- **형태 2 (기각 — `hurtboxHalfWidth` 잔존 병행 + 신규 `PlayerBoundaryLogic.ts` 분리):**
  - 구 사각형 필드를 호환용으로 남겨두면 `EnemyProjectile`이나 후속 코드가 옛 사각형을 오용할 위험이 남고, 신규 `.ts` 파일을 신설하면 Cocos `.meta` 생성 왕복이 추가된다. 또한 매 프레임 이동 후 원 외곽으로 투영만 하면 경계에 닿은 적이 원 둘레를 따라 미끄러지거나 불필요한 `setPosition`을 매 프레임 호출한다.
- **인터페이스 깊이 및 레드 플래그 점검 결과:**
  - 오프셋 원형 전환으로 선분 대 팽창 사각형(`AABB ⊕ Disk`, 직사각형 2 + 모서리 원 4) 대신 **선분 대 원(Ray-Circle) 1개 해석 교차**와 **원 대 원(`circleIntersectsCircle`)**으로 기하가 대폭 단순화된다.
  - `HurtboxCircle`은 이미 오프셋이 적용된 월드 중심 `(centerX, centerY)`과 반지름 `radius`만 받아, `MovementLogic`이 Cocos 노드 좌표계나 플레이어 데이터 구조에 결합되지 않는다.
  - `Enemy.prefab` 내부 마커 노드 삭제에 대해 `game/assets/` 전역 검색 결과 `LungeMarker`·`MeleeConeMarker` 및 그 `fileId`를 외부 씬이나 다른 프리팹에서 오버라이드하는 곳이 `0건`임을 확인했다.
  - `hurtboxHalfWidth`·`hurtboxHalfHeight`·`circleIntersectsBox` 전역 검색 결과 `player.json`·`GameTypes.ts`·`HitboxLogic.ts`·`EnemyController.ts`·`EnemyProjectile.ts`·`PlayerHitbox.test.ts` 외 프로덕션·테스트 참조가 `0건`임을 확인했다.

### 1.4 성공 기준

1. [`player.json`](../../../game/assets/resources/data/player.json)과 [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)에서 `hurtboxHalfWidth`·`hurtboxHalfHeight`가 `hurtboxRadius: 34`·`hurtboxOffsetY: -10`으로 교체되고, `collisionRadius: 20`은 `SpellCaster` 궤도 바닥값 호환을 위해 그대로 유지된다.
2. [`HitboxLogic.ts`](../../../game/assets/scripts/logic/combat/HitboxLogic.ts)에서 `circleIntersectsBox`가 `circleIntersectsCircle`로 교체되고, 접함(`거리 === ar + br`) 미겹침(`< (ar + br)²`) 및 음수·비유한 가드 규약을 만족한다.
3. [`MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts)에 `HurtboxCircle`, `PLAYER_CONTACT_OVERLAP_PX`, `playerStopDistance`, `clampOutsidePlayerCircle`, `stepOutsidePlayerCircle`이 추가되고, 사용처가 사라진 `lungeReach`·`vectorToAngle`이 제거된다.
4. [`EnemyAttackLogic.ts`](../../../game/assets/scripts/logic/enemy/EnemyAttackLogic.ts)에서 사용처가 사라진 `MeleeConeArc` 타입과 `meleeConeMarkerArc` 함수가 제거된다.
5. [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts)와 [`EnemyProjectile.ts`](../../../game/assets/scripts/components/enemy/EnemyProjectile.ts)가 플레이어 오프셋 원(`player.y + hurtboxOffsetY`, 반지름 `hurtboxRadius`) 기준으로 접촉 피해·발사체 피격·접촉 추격(`chase`·`zigzag`) 5종 외곽 정지를 수행하며, `EnemyController`의 `lungeMarker`·`meleeConeMarker`·`Graphics` 코드가 완전히 제거되고 본체 붉은 점멸은 유지된다.
6. [`Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab)에서 `LungeMarker`(자식 `Sprite` 포함)와 `MeleeConeMarker` 노드 및 `EnemyController`의 두 마커 바인딩이 제거되고, 루트 `Enemy`와 유지 컴포넌트 3종(`UITransform`·`Sprite`·`EnemyController`)의 기존 `fileId`·UUID가 온전히 보존된다.
7. [`PlayerHitbox.test.ts`](../../../tests/game/combat/PlayerHitbox.test.ts)·[`EnemyMovement.test.ts`](../../../tests/game/enemy/EnemyMovement.test.ts)·[`EnemyMeleeSweep.test.ts`](../../../tests/game/enemy/EnemyMeleeSweep.test.ts)가 원-원 판정·실데이터(`player.json` + `enemies.json` 5종) 16방향 외곽 정지 ↔ 접촉 피해 교차 검증·대형 `dt` 관통 방지·미끄러짐 0·`clampOutsidePlayerCircle`·`Enemy.prefab` 무결성을 검증하고 폐기 헬퍼 테스트를 정리한다.
8. 정본 3종([`game-combat.md`](../spec/game-combat.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`art-direction.md`](../../design/spec/art-direction.md))과 `game-combat.md` §1 제목 변경에 따라 깨지는 기존 앵커 9곳이 갱신된다.
9. `pnpm wf verify`(biome · 전체 `typecheck` · 전체 `vitest`), `node .claude/workflow.mjs check-links`, `check-docs`, `check-meta`가 통과하고, Cocos Creator 3.8 에디터와 브라우저 프리뷰에서 접촉 추격 5종의 원형 외곽 정지·발밑 마법진 노출·접촉/발사체 피해·바닥 마커 부재·본체 점멸이 확인된다.

### 1.5 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)):** `§0`의 `F186b2b`는 다른 워크트리(`F:/work/monster`, `feat/f186b2b-runtime-canon`)에서 진행 중이므로 건드리지 않는다(`F201a` 변경 파일과 프로덕션·정본·테스트 충돌 `0건`). 본 슬라이스 후속 `F201b`를 `§0`에 `대기` 상태로 유지한다.
- **보관 백로그 키워드 검색 결과:**
  - [`backlog.md`](../backlog.md) `F143`(적끼리 겹침·간섭 처리): `F201a`(선행 원형 외곽 정지·마커 제거) · `F201b`(적↔적 분리·가중치·돌진 간섭) 분할 승계로 연결하며, `F201b` 완료 시 함께 마감한다.
  - [`backlog.md`](../backlog.md) `F203`(신규 등록): 원형(방법 1) 전환 후 `SpellCaster` 궤도 중심 `(0, 0)` 기준 위쪽(`+Y`) `dalgyal` 사각지대(`40px > 32px`) 해소, 궤도·조준 중심을 `(0, hurtboxOffsetY)`로 동기화할지 여부, `orbitRadius`·링 반경 상한(`maxOrbitRadius`) 검토를 별도 슬라이스로 처리한다.
  - [`backlog.md`](../backlog.md) `F66`(판정 형태 정합성): ③(피격 중심 오프셋)이 이번 오프셋 원형 전환으로 해소됨을 메모로 보강하고, ①(`threatScale` 유도식)·②(`melee_sweep` 부채꼴 중심점 판정)는 그대로 남긴다.
  - [`backlog-implement.md`](../backlog-implement.md) `F202`(신규 등록): `xpDrop` → `spDrop` 변수명·JSON 필드 리팩토링(별도 진행).
  - [`backlog-implement.md`](../backlog-implement.md) `F17`(돌진 `Chase`·`Cooldown` 겹침 가드): `bulgasari` 이동 규칙 변경은 `F201b`에서 일괄 처리한다.
- **비목표:** `SpellCaster.ts`·`spells.json`·`OrbitLogic.ts` 수정, `SpatialGrid` 기반 적↔적 분리, `bulgasari` 돌진 FSM 변경, `melee_sweep` 사거리·부채꼴 판정 변경, `kite` 원거리 이동 변경, `xpDrop` 개명.

---

## 2. 변경 파일과 의존성 경계

| 영역 | 파일 | 구분 | 핵심 역할 |
|---|---|---|---|
| **플레이어 데이터** | [`game/assets/resources/data/player.json`](../../../game/assets/resources/data/player.json) | 수정 | `hurtboxHalfWidth`·`hurtboxHalfHeight` 삭제 → `hurtboxRadius: 34`·`hurtboxOffsetY: -10` 도입(`collisionRadius: 20` 유지) |
| **타입 정의** | [`game/assets/scripts/data/GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts) | 수정 | `IPlayerBaseData` 피격 필드 `hurtboxRadius`·`hurtboxOffsetY` 교체 및 JSDoc 갱신 |
| **피격 순수 로직** | [`game/assets/scripts/logic/combat/HitboxLogic.ts`](../../../game/assets/scripts/logic/combat/HitboxLogic.ts) | 수정 | `circleIntersectsBox` 삭제 → `circleIntersectsCircle` 교체(접함 미겹침 `< (ar + br)²`, 비유한·음수 가드) |
| **적 이동 순수 로직** | [`game/assets/scripts/logic/enemy/MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts) | 수정 | `HurtboxCircle`·`PLAYER_CONTACT_OVERLAP_PX`·`playerStopDistance`·`clampOutsidePlayerCircle`·`stepOutsidePlayerCircle` 추가, `lungeReach`·`vectorToAngle` 삭제 |
| **적 공격 순수 로직** | [`game/assets/scripts/logic/enemy/EnemyAttackLogic.ts`](../../../game/assets/scripts/logic/enemy/EnemyAttackLogic.ts) | 수정 | `MeleeConeArc`·`meleeConeMarkerArc` 삭제 |
| **적 컴포넌트** | [`game/assets/scripts/components/enemy/EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts) | 수정 | 오프셋 원 캐시·`_followPlayer`/`_moveZigzag` 원형 외곽 정지·`_checkContactDamage` 원-원 판정·바닥 마커 및 `Graphics` 완전 제거 |
| **적 발사체 컴포넌트** | [`game/assets/scripts/components/enemy/EnemyProjectile.ts`](../../../game/assets/scripts/components/enemy/EnemyProjectile.ts) | 수정 | `_checkPlayerHit`을 오프셋 원 `circleIntersectsCircle` 판정으로 통일 |
| **적 프리팹** | [`game/assets/prefabs/Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab) | 수정 | `LungeMarker`(자식 `Sprite` 포함)·`MeleeConeMarker` 노드 및 컴포넌트 바인딩 삭제(23원소 → 9원소 재매핑, UUID·`fileId` 보존) |
| **정본 문서 (3종)** | [`docs/development/spec/game-combat.md`](../spec/game-combat.md) | 수정 | §1~§3 오프셋 원형 전환·외곽 정지·바닥 마커 미사용 반영, `## 기각된 대안` 2줄 추가 |
| | [`docs/design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) | 수정 | §3.1 표(`hurtboxRadius`·`hurtboxOffsetY`)·§3.3 피격 원 오프셋·미결정 표(`F66 ③` 제거)·하단 참고 표 갱신 |
| | [`docs/design/spec/art-direction.md`](../../design/spec/art-direction.md) | 수정 | §3.1·§3.3·§6·§9의 구 AABB·바닥 범위 표시 문구를 오프셋 원형·본체 점멸 정본에 맞게 정합 |
| **앵커 유지보수 (9곳)** | [`docs/development/spec/docs-references.md`](../spec/docs-references.md) 외 과거 세션 6개·QA 2개 | 수정 | `game-combat.md` §1 제목 변경으로 깨지는 구 앵커 `#1-형태--플레이어는-사각형-적-진영은-원` 1줄 치환(`docs-references.md` §5·§9 경로 치환 예외, 본문 주장 무변경) |
| **백로그·대기열 (3종)** | [`docs/development/next-up.md`](../next-up.md), [`docs/development/backlog.md`](../backlog.md), [`docs/development/backlog-implement.md`](../backlog-implement.md) | 수정 | `F201b` 핸드오프 인터페이스 갱신, `F143` 승계·`F202`·`F203`(원형 기준 수치)·`F66 ③` 반영 |
| **테스트 (기존 3파일)** | [`tests/game/combat/PlayerHitbox.test.ts`](../../../tests/game/combat/PlayerHitbox.test.ts) | 수정 | `circleIntersectsCircle` 기하·오프셋·접함 미겹침·음수/비유한 가드 + `player.json` 필드 유효성 검증으로 전환 |
| | [`tests/game/enemy/EnemyMovement.test.ts`](../../../tests/game/enemy/EnemyMovement.test.ts) | 수정 | 원형 외곽 정지·클램프·관통 방지·실데이터 16방향 접촉 판정 교차 검증·`Enemy.prefab` 계약 테스트 추가, `lungeReach`·`vectorToAngle` 테스트 삭제 |
| | [`tests/game/enemy/EnemyMeleeSweep.test.ts`](../../../tests/game/enemy/EnemyMeleeSweep.test.ts) | 수정 | `meleeConeMarkerArc` 테스트 절 삭제(기존 `coneHitsTarget`·데이터 정합 유지) |

**신규 파일 / `.meta` 생성:** 프로덕션 신규 `.ts`·`.prefab`·아트 에셋 `0건` → 신규 `.meta` 생성 필요 없음.

### 프레임 실행 흐름과 데이터 경계

```text
DataManager.playerData (player.json: hurtboxRadius=34, hurtboxOffsetY=-10, collisionRadius=20)
  ├─ EnemyController.reset() → _playerHurtboxRadius, _playerHurtboxOffsetY 캐시
  ├─ EnemyProjectile.init()  → _playerHurtboxRadius, _playerHurtboxOffsetY 캐시
  └─ SpellCaster._castOrbit() → collisionRadius=20 무변경 유지 (F186b2b 무충돌)

EnemyController.update(dt)
  ├─ 1. tickControl(control, dt) → applied
  ├─ 2. _move(dt, applied)
  │    ├─ _isMeleeStriking() || _holdAtMeleeRange() → return (melee_sweep 3종 기존 사거리 유지)
  │    ├─ hurtbox = { centerX: pp.x, centerY: pp.y + _playerHurtboxOffsetY, radius: _playerHurtboxRadius }
  │    ├─ case 'chase'  → dir = (hurtbox.center - myPos)
  │    │                  → MovementLogic.stepOutsidePlayerCircle(myPos, dir, step, hurtbox, collisionRadius)
  │    ├─ case 'zigzag' → dir = zigzagDirection(hurtbox.center - myPos, elapsed, amp, period)
  │    │                  → MovementLogic.stepOutsidePlayerCircle(myPos, dir, step, hurtbox, collisionRadius)
  │    ├─ case 'lunge'  → _moveLunge (F201a 무변경, F201b에서 재돌진·착지 처리)
  │    └─ case 'kite'   → _moveKite  (선호 사거리 유지)
  ├─ 3. _tickEnemyAttack(dt, applied)
  │    └─ _updateAttackTelegraph → _windupActive / _windupBlendVal (본체 점멸만, 마커 호출 없음)
  ├─ 4. _checkContactDamage(applied)
  │    └─ HitboxLogic.circleIntersectsCircle(ep.x, ep.y, collisionRadius, pp.x, pp.y + offsetY, hurtboxRadius)
  │       (stopDist = max(0, R + r - 2)에서 정지하므로 d² = (R + r - 2)² < (R + r)² 항상 true)
  └─ 5. _updateTint(applied) → 사망 > 플래시 > 빨강 점멸(TELEGRAPH_COLOR) > CC > 기본색

EnemyProjectile._checkPlayerHit(gm)
  └─ HitboxLogic.circleIntersectsCircle(pos.x, pos.y, _radius, pp.x, pp.y + offsetY, hurtboxRadius)
```

---

## 3. 모듈별 상세 구현 사양

### 3.1 `player.json` & `GameTypes.ts` — 오프셋 원형 피격 데이터 스키마

> **쉬운 풀이:** 플레이어의 피해 범위를 세로 사각형 가로·세로 대신 발밑 쪽으로 10px 내린 반지름 34px 원으로 바꾸고, 추후 플레이하며 감각에 맞게 조정할 수 있도록 데이터 파일(`player.json`)에 수치로 둔다.

- [`game/assets/resources/data/player.json`](../../../game/assets/resources/data/player.json):
  - `hurtboxHalfWidth`(14)·`hurtboxHalfHeight`(35)를 제거하고 아래 두 필드를 추가한다.
  - `"hurtboxRadius": 34` — 플레이어 피격·외곽 정지 원 반지름(px).
  - `"hurtboxOffsetY": -10` — Cocos Creator 2D 좌표계(`+Y` 위쪽) 기준 플레이어 노드 원점에서의 중심 Y 오프셋(px). 원 중심 `(0, -10)` · 상단 `+24` · 하단 `-44`로 발밑 마법진 하단(`-44.2`)과 맞물려 마법진이 가려지지 않는다.
  - `"collisionRadius": 20`은 `SpellCaster` 궤도 파묻힘 방지 바닥값 호환(`F186b2b` 무충돌)을 위해 유지한다.
- [`game/assets/scripts/data/GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts):
  - `IPlayerBaseData`에서 `hurtboxHalfWidth`·`hurtboxHalfHeight`를 `hurtboxRadius: number`·`hurtboxOffsetY: number`로 교체하고, Cocos 2D `+Y` 위쪽 좌표계 부호 규칙(음수 = 발밑 방향)과 정본 [`game-combat.md`](../spec/game-combat.md) §1·§3을 JSDoc에 명시한다.

### 3.2 `HitboxLogic.ts` — 원 대 원 피격 판정 통일

> **쉬운 풀이:** 적의 몸통이나 적 발사체가 플레이어의 오프셋 피격 원에 닿았는지 단순한 두 원의 거리 비교로 판정한다.

- [`game/assets/scripts/logic/combat/HitboxLogic.ts`](../../../game/assets/scripts/logic/combat/HitboxLogic.ts):
  - 프로덕션 호출부가 사라지는 `circleIntersectsBox`를 제거하고 `circleIntersectsCircle`로 교체한다.
  - 시그니처: `export function circleIntersectsCircle(ax: number, ay: number, ar: number, bx: number, by: number, br: number): boolean`
  - 판정 규칙:
    1. 여섯 인자 중 비유한 값(`!Number.isFinite`)이 있거나 `ar < 0 || br < 0`이면 `false`를 반환한다.
    2. `const sum = ar + br; if (sum <= 0) return false;`
    3. `const dx = ax - bx; const dy = ay - by; return dx * dx + dy * dy < sum * sum;`
  - 기존 경계 규약과 동일하게 **정확히 접한 상태(`거리 === ar + br`)는 겹침이 아니다(`< sum²`)**. 이 규약은 `MovementLogic.PLAYER_CONTACT_OVERLAP_PX = 2`와 맞물려 외곽 정지 시 100% 접촉 피해를 보장한다.

### 3.3 `MovementLogic.ts` — 원형 외곽 정지 경계와 클램프 순수 함수

> **쉬운 풀이:** 달걀귀신·처녀귀신·어둑시니 같은 접촉형 적이 화면 중앙의 플레이어 몸이나 발밑 마법진을 덮지 않고, 플레이어 오프셋 원 바깥 테두리에 360° 균일하게 멈춰 서서 공격하도록 계산한다. 프레임이 크게 끊겨도 플레이어를 뚫고 반대편으로 지나치지 않으며, 한 번 닿으면 원 둘레를 따라 미끄러지거나 떨리지 않는다.

- **상수·타입 정의:**
  - `export const PLAYER_CONTACT_OVERLAP_PX = 2;`
    - `HitboxLogic.circleIntersectsCircle`은 제곱거리 `< (R + r)²`일 때만 겹침(`true`)으로 판정하며 접함(`거리 === R + r`)은 `false`다.
    - 정지 반경을 `stopDist = Math.max(0, R + r - overlapPx)`(기본 `overlapPx = 2`)로 두면, 최소 적 `dalgyal`(`r = 18`, `R = 34`, `stopDist = 50`)에서도 `50² = 2500 < 52² = 2704`로 `204 px²` 여유가 남아 부동소수점 반올림과 무관하게 360° 모든 방향에서 접촉 피해가 100% 발동한다.
  - `const STOP_BOUNDARY_EPS = 1e-4;` — 경계 교점 착지 직후 부동소수점 1 ULP 잔차로 다음 프레임에 재이동하는 현상을 막는 정지 허용 오차(`0.0001px`). `(50.0001)² ≈ 2500.01 < 2704`로 접촉 판정에 영향이 없다.
  - `export interface HurtboxCircle { centerX: number; centerY: number; radius: number; }`
- **`playerStopDistance(hurtboxRadius: number, enemyRadius: number, overlapPx = PLAYER_CONTACT_OVERLAP_PX): number`:**
  - `F201b`와 테스트가 정지 반경 식을 중복하지 않도록 단일 진실로 제공한다.
  - 인자 중 비유한 값이 있으면 `0`을 반환하고, 아니면 `Math.max(0, Math.max(0, hurtboxRadius) + Math.max(0, enemyRadius) - Math.max(0, overlapPx))`을 반환한다.
- **`clampOutsidePlayerCircle(pos: Vec2, circle: HurtboxCircle, enemyRadius: number, overlapPx = PLAYER_CONTACT_OVERLAP_PX): Vec2`:**
  - `F201b` 적↔적 분리 연산 직후 재클램프에서도 그대로 호출할 공용 순수 함수다.
  1. 좌표·원·반지름·여유값 중 비유한 값이 있으면 `{ x: pos.x, y: pos.y }`를 그대로 반환한다.
  2. `stopDist = playerStopDistance(circle.radius, enemyRadius, overlapPx)`.
  3. `dx = pos.x - circle.centerX`, `dy = pos.y - circle.centerY`, `dist = Math.hypot(dx, dy)`.
  4. **이미 경계 위/바깥(`stopDist === 0 || dist >= stopDist`):** `{ x: pos.x, y: pos.y }` 반환.
  5. **정중앙 겹침(`dist === 0`):** `+x` 방향 결정적 폴백 `{ x: circle.centerX + stopDist, y: circle.centerY }` 반환.
  6. **경계 안쪽(`0 < dist < stopDist`):** 원 중심에서 바깥 방향으로 `stopDist` 위치 `{ x: circle.centerX + (dx / dist) * stopDist, y: circle.centerY + (dy / dist) * stopDist }` 반환.
- **`stepOutsidePlayerCircle(current: Vec2, dir: Vec2, maxStep: number, circle: HurtboxCircle, enemyRadius: number, overlapPx = PLAYER_CONTACT_OVERLAP_PX): Vec2`:**
  1. **비유한·영스텝·영방향 가드:** `current`, `dir`, `maxStep`, `circle`, `enemyRadius`, `overlapPx` 중 비유한 값이 있거나 `maxStep <= 0`이거나 `dirLen = Math.hypot(dir.x, dir.y) === 0`이면 `{ x: current.x, y: current.y }` 반환.
  2. **정규화 및 현재 중심 거리 확인:** `ux = dir.x / dirLen`, `uy = dir.y / dirLen`, `dx = ux * maxStep`, `dy = uy * maxStep`, `stopDist = playerStopDistance(circle.radius, enemyRadius, overlapPx)`, `fx = current.x - circle.centerX`, `fy = current.y - circle.centerY`, `curDist = Math.hypot(fx, fy)`.
  3. **이미 경계 안/위이면 즉시 정지:** `curDist <= stopDist + STOP_BOUNDARY_EPS`이면 `{ x: current.x, y: current.y }` 반환. 도착 후 원 둘레 미끄러짐·1 ULP 진동·불필요한 `setPosition`을 원천 차단한다.
  4. **선분 `P(t) = current + t · (dx, dy)` (`t ∈ [0, 1]`) 대 원 `(centerX, centerY, stopDist)` 최초 진입 교점 `tHit` 계산 (O(1) 해석해 — 프레임 드롭 관통 차단):**
     - `a = dx * dx + dy * dy` (`> 0`), `halfB = fx * dx + fy * dy`, `c = fx * fx + fy * fy - stopDist * stopDist` (`> 0`).
     - `halfB >= 0`이면 원에서 멀어지거나 접선 바깥으로 향하므로 후보 `{ x: current.x + dx, y: current.y + dy }` 반환.
     - `stopDist === 0`인 퇴화 경우: 선분 위 원 중심 최근접 매개변수 `tClosest = Math.min(1, Math.max(0, -halfB / a))`에서 중심까지 거리가 `STOP_BOUNDARY_EPS` 이하이면 `{ x: circle.centerX, y: circle.centerY }`에 정지하고, 아니면 후보 좌표 반환.
     - 일반 원(`stopDist > 0`): 판별식 `halfDisc = halfB * halfB - a * c`.
       - `halfDisc < 0`이면 교차 없음 → 후보 좌표 반환.
       - `halfDisc >= 0`이면 최초 진입 시각 `tHit = (-halfB - Math.sqrt(halfDisc)) / a` (`tHit > 0`).
       - `tHit <= 1`이면 경계 진입점 `{ x: current.x + dx * tHit, y: current.y + dy * tHit }` 반환, `tHit > 1`이면 후보 좌표 반환.
- **죽은 헬퍼 제거:** 바닥 마커 제거로 프로덕션 호출부가 0건이 되는 `lungeReach`, `vectorToAngle`을 삭제한다(기존 `stepToward`, `zigzagDirection`, `tickLunge`, `lungeMovement`, `kiteDirection`, `windupBlend`는 그대로 유지).

### 3.4 `EnemyAttackLogic.ts` — 부채꼴 마커 호 헬퍼 제거

> **쉬운 풀이:** 바닥에 빨간 부채꼴 마커를 그리던 계산 함수만 제거하고, 실제 휘두르기 공격 타이밍과 명중 판정은 그대로 둔다.

- `MeleeConeArc` 인터페이스와 `meleeConeMarkerArc` 함수를 삭제한다.
- `AttackState`, `tickAttack`, `coneHitsTarget`, `MIN_ATTACK_COOLDOWN_SEC`는 그대로 유지한다.

### 3.5 `EnemyController.ts` & `EnemyProjectile.ts` — 오프셋 원형 통일 및 마커 제거

> **쉬운 풀이:** 접촉형 적·어둑시니·적 발사체가 모두 플레이어 발밑 쪽 오프셋 원을 기준으로 움직이고 피해를 주도록 통일하고, 바닥 마커 코드와 `Graphics` 그리기 로직을 전부 걷어낸다. 공격 예고 붉은 점멸은 그대로 유지한다.

- **`EnemyController.ts` 오프셋 원형 연결:**
  - 필드 교체: `_playerHurtboxHalfW`·`_playerHurtboxHalfH`를 `_playerHurtboxRadius: number = 0`·`_playerHurtboxOffsetY: number = 0`으로 교체하고, `reset()`에서 `pd?.hurtboxRadius ?? 0`·`pd?.hurtboxOffsetY ?? 0`을 캐시한다.
  - 0할당 스크래치 헬퍼: 인스턴스 필드 `private readonly _scratchHurtbox: HurtboxCircle = { centerX: 0, centerY: 0, radius: 0 };`와 `private _hurtboxAt(pp: Readonly<Vec3>): HurtboxCircle`가 `centerX = pp.x`, `centerY = pp.y + this._playerHurtboxOffsetY`, `radius = this._playerHurtboxRadius`를 채워 반환한다.
  - `_followPlayer(dt, applied)`:
    - `const hurtbox = this._hurtboxAt(targetPos);`
    - 원 중심을 향한 벡터 `{ x: hurtbox.centerX - myPos.x, y: hurtbox.centerY - myPos.y }`로 `stepOutsidePlayerCircle(myPos, dir, step, hurtbox, this.collisionRadius)`를 호출하고, 좌표가 변했을 때만 `setPosition`을 호출한다.
    - *(원 중심을 목표로 추격해야 360° 모든 방향에서 원 법선 방향으로 대칭 진입하며, 좌우에서 온 적이 `y = 0` 쪽으로 비스듬히 쏠리지 않는다.)*
  - `_moveZigzag(dt, applied)`:
    - `const hurtbox = this._hurtboxAt(targetPos);`
    - `zigzagDirection({ x: hurtbox.centerX - myPos.x, y: hurtbox.centerY - myPos.y }, ...)`로 진행 방향 `dir`를 구한 뒤 `stepOutsidePlayerCircle(myPos, dir, step, hurtbox, this.collisionRadius)`를 호출하고, 좌표가 변했을 때만 `setPosition`을 호출한다.
  - `_checkContactDamage(applied)`:
    - `circleIntersectsCircle(ep.x, ep.y, this.collisionRadius, pp.x, pp.y + this._playerHurtboxOffsetY, this._playerHurtboxRadius)`로 교체한다.
  - `_move(dt, applied)`의 `melee_sweep` 분기(`_isMeleeStriking()`, `_holdAtMeleeRange()`)와 `_moveLunge`, `_moveKite`는 그대로 유지한다.
- **`EnemyController.ts` 바닥 마커 완전 제거:**
  - 제거 대상: `Graphics` import(`cc`), `meleeConeMarkerArc` import(`EnemyAttackLogic`), `lungeReach`·`vectorToAngle`·`stepToward` 미사용 import(`MovementLogic`), 상수 `MARKER_BASE_WIDTH`·`MELEE_MARKER_COLOR`, `@property(Node) lungeMarker`·`meleeConeMarker`, `reset()`·`_startDeath()`의 마커 `active = false` 줄, `_updateLungeTelegraph()`의 `lungeMarker` 조작 블록, `_tickEnemyAttack()`의 `if (isMelee) this._updateMeleeMarker(atk);` 호출 및 `_updateMeleeMarker`·`_drawMeleeCone` 메서드 전체.
  - 보존 확인: `_windupActive`·`_windupBlendVal`·`TELEGRAPH_COLOR`·`_updateTint()`는 손대지 않아 돌진·휘두르기·원거리 본체 붉은 점멸이 그대로 동작한다.
- **`EnemyProjectile.ts` 오프셋 원형 통일:**
  - `_playerHurtboxHalfW`·`_playerHurtboxHalfH`를 `_playerHurtboxRadius`·`_playerHurtboxOffsetY`로 교체하고 `init()`에서 `pd?.hurtboxRadius ?? 0`·`pd?.hurtboxOffsetY ?? 0`을 캐시한다.
  - `_checkPlayerHit(gm)`에서 `circleIntersectsCircle(pos.x, pos.y, this._radius, pp.x, pp.y + this._playerHurtboxOffsetY, this._playerHurtboxRadius)`로 교체한다.

### 3.6 `Enemy.prefab` — 마커 자식 노드 및 컴포넌트 바인딩 삭제

> **쉬운 풀이:** 적 프리팹에서 더 이상 쓰지 않는 `LungeMarker`(자식 스프라이트 포함)와 `MeleeConeMarker` 노드를 지워, 적이 많이 나와도 불필요한 빈 노드가 따라붙지 않게 한다.

- [`game/assets/prefabs/Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab)의 기존 23개 JSON 배열 원소(`[0..22]`) 중 마커 관련 14개 원소(`2..15`: `LungeMarker`, 자식 `Sprite`, 그 컴포넌트·`PrefabInfo`, `MeleeConeMarker`, 그 컴포넌트·`PrefabInfo`)를 삭제하고, 남은 9개 원소를 `[0..8]`로 재매핑한다.
  - `0`: `cc.Prefab` (`data: { "__id__": 1 }`)
  - `1`: `cc.Node` (`Enemy`, `_children: []`, `_components: [2, 4, 6]`, `_prefab: { "__id__": 8 }`)
  - `2`: `cc.UITransform` (`node: 1`, `__prefab: 3`, `50×50` 유지) · `3`: `cc.CompPrefabInfo` (`fileId: "707tapdrJM9oDJS/00ZoAW"` 보존)
  - `4`: `cc.Sprite` (`node: 1`, `__prefab: 5`, `_spriteFrame` UUID 보존) · `5`: `cc.CompPrefabInfo` (`fileId: "e4YFsO50JPMbBxRXbB3i8M"` 보존)
  - `6`: `EnemyController` (`__type__: "d76cfWqLxFJmLZuNm2oVJRU"`, `node: 1`, `__prefab: 7`, `lungeMarker`·`meleeConeMarker` 키 삭제, `spCrystalPrefab` UUID 및 수치 보존) · `7`: `cc.CompPrefabInfo` (`fileId: "494xbq7WdNGKT7A/hOAYb1"` 보존)
  - `8`: `cc.PrefabInfo` (`root: 1`, `asset: 0`, `fileId: "ff29HOLPNGS5LQxLU7hivs"` 보존)

### 3.7 정본 3종 갱신 및 구 앵커 치환

> **쉬운 풀이:** 전투 판정 정본과 아트 정본 두 곳을 "플레이어도 발밑 쪽으로 내린 원형 피격 판정을 쓰고, 접촉형 적은 그 원 바깥에서 멈추며, 바닥 예고 마커는 쓰지 않는다"는 현재 사양으로 맞추고, 제목 변경 때문에 깨지는 기존 문서 링크 9곳을 함께 바로잡는다.

- [`docs/development/spec/game-combat.md`](../spec/game-combat.md):
  - `§1` 제목을 `## 1. 형태 — 플레이어와 적 진영 모두 원(플레이어는 발밑 쪽 오프셋)`으로 바꾸고, 플레이어가 발밑 마법진 노출과 360° 균일한 원형 포위망을 위해 발밑 쪽 Y 오프셋을 둔 원(`hurtboxRadius`·`hurtboxOffsetY`)을 사용하며 적 접촉 피해·적 발사체가 이 원과 판정함을 적는다(`melee_sweep` 중심점 부채꼴 `F66` 유지).
  - `§2`에 접촉 추격(`chase`·`zigzag`) 적은 플레이어 오프셋 원 외곽의 최소 침투 경계(`stopDist = max(0, R + r - overlap)`, 구체 수치는 `MovementLogic.ts` 소유)에서 정지하고, `melee_sweep` 적은 기존 사거리에서 대기하며, 바닥 텔레그래프 마커 없이 본체 점멸·준비 모션으로 예고함을 적는다.
  - `§3` 표의 `hurtboxHalfWidth`·`hurtboxHalfHeight` 행을 `피격 원 반지름 · 중심 Y 오프셋 | hurtboxRadius · hurtboxOffsetY | 34 · -10`으로 교체하고 본문의 "피격 사각형"을 "피격 원"으로 맞춘다.
  - `## 기각된 대안` 최하단에 아래 두 줄을 추가한다(링크 없음, `docs-references.md` §11 준수):
    - `- **플레이어 축정렬 사각형(AABB) 피해 판정 유지** (2026-12-31 반전) — 중앙 고정형에서 세로 사각형 외곽 정지가 비대칭 포위망과 발밑 마법진 가림을 유발해 발밑 쪽 오프셋 원형으로 전환`
    - `- **바닥 텔레그래프 마커(lungeMarker · meleeConeMarker) 유지** (2026-12-31 반전) — 중앙 고정형에서 회피 불가로 시인성 저하와 오버드로우만 유발`
- [`docs/design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md):
  - `§3.1` 표를 `hurtboxRadius / hurtboxOffsetY | 34 / -10 | 적 접촉 피해, 적 발사체, 접촉 추격 외곽 정지 | 원(발밑 쪽 오프셋)`으로 갱신하고 본문 "사각형" 표현을 "피격 원"으로 맞춘다.
  - `§3.3`의 "피격 사각형은 컨테이너 중심에 놓인다"를 "피격 원의 중심은 컨테이너 원점에서 `hurtboxOffsetY`만큼 아래로 내린 자리에 놓인다(`player.json` 고정값)"로 갱신한다.
  - 미결정 표의 `피격 사각형 중심 오프셋 도입 여부 (F66 ③)` 행을 제거하고, 하단 참고 표의 `game-combat.md §1` 설명을 원형 전환에 맞게 다듬는다.
- [`docs/design/spec/art-direction.md`](../../design/spec/art-direction.md):
  - `§3.1`·`§3.3`·`§6`·`§9`에 남아 있는 구 "AABB 피해 히트박스"·"단 이동·벽 충돌은 원을 유지한다"·"바닥 범위 표시" 문구를 현재 정본(발밑 쪽 오프셋 원형, 중앙 고정, 본체 점멸·준비 모션 예고)과 모순 없이 정합한다.
- **`game-combat.md` §1 구 앵커 치환 (9파일, `docs-references.md` §5·§9 경로 치환 예외):**
  - [`docs/development/spec/docs-references.md`](../spec/docs-references.md) L86은 새 앵커 `#1-형태--플레이어와-적-진영-모두-원플레이어는-발밑-쪽-오프셋`으로 갱신한다.
  - 과거 세션 6개(`2026-07-22-player-mage-art-plan.md`, `2026-07-23-player-hitbox-plan.md`, `2026-07-24-player-4dir-plan.md`, `2026-08-03-collision-shape-audit.md`, `2026-08-04-art-decision-audit.md`, `2026-12-14-adr-retire-cleanup-plan.md`)와 QA 2개(`player-4dir-test.md`, `player-hitbox-test.md`)는 `b6cb22c9` 선례와 동일하게 깨진 구 앵커 `#1-형태--플레이어는-사각형-적-진영은-원`만 제거해 `game-combat.md` §1 링크로 치환하고 당시 결정 본문은 건드리지 않는다.

---

## 4. 테스트·실패 모드·성능 점검

### 4.1 테스트 커버리지 계획 (Vitest 자동 검증 + 인게임 수동 검증)

```text
CODE PATHS                                                USER FLOWS
[+] HitboxLogic.ts                                        [+] 플레이어 피격 판정 (오프셋 원형)
  └── circleIntersectsCircle()                              ├── [NEW ★★★] 접촉·발사체 원-원 겹침·접함 미겹침·음수/비유한 가드
      └── [NEW ★★★] 겹침·접함(false)·분리·오프셋·비유한        └── [NEW ★★★] player.json hurtboxRadius(34)·hurtboxOffsetY(-10) 정합
[+] MovementLogic.ts                                      [+] 접촉 추격 적 원형 외곽 정지
  ├── playerStopDistance()                                  ├── [NEW ★★★] 실데이터 5종 × 16방향 정지 + 접촉 피해 100% 성립
  ├── clampOutsidePlayerCircle()                            ├── [NEW ★★★] 큰 dt(0.25s) 관통(tunneling) 차단
  │   └── [NEW ★★★] 밖 유지·침투 복원·정중앙(+x)·비유한        └── [NEW ★★★] 정지 후 미끄러짐·진동 0 (120프레임)
  └── stepOutsidePlayerCircle()                           [+] 지그재그(어둑시니) 접근·정지
      ├── [NEW ★★★] 경계 밖 전진·최초 교점 정지                └── [NEW ★★★] 원 중심 기준 흔들림 + 외곽 도달 후 정지
      ├── [NEW ★★★] 이미 경계 위/안 즉시 정지(미끄러짐 0)    [+] 바닥 마커 제거
      └── [NEW ★★★] 비유한·0스텝·퇴화(stopDist=0)·대형 dt     ├── [NEW ★★★] Enemy.prefab 마커 노드·바인딩 부재 + 참조 무결성
                                                            └── [MANUAL] 인게임 마법진 노출·돌진/휘두르기 본체 점멸 확인
```

- **신규·수정 테스트 목록 (기존 소유 파일 3개, 새 테스트 파일 생성 없음):**
  1. [`tests/game/combat/PlayerHitbox.test.ts`](../../../tests/game/combat/PlayerHitbox.test.ts):
     - `circleIntersectsCircle` 단위 테스트: 중심 일치(`true`), 멀리 떨어짐(`false`), 정확히 접함(`거리 === ar + br` → `false`), `1px` 침투(`true`), Cocos 오프셋 중심 `(0, -10)` 기준 상단(`+24`)·하단(`-44`)·좌우(`±34`) 경계 검증, 음수 반지름·`0` 반지름·`NaN`/`Infinity` 가드(`false`).
     - `player.json` 데이터 계약 테스트: `hurtboxRadius > 0`, `Number.isFinite(hurtboxOffsetY)`, `hurtboxOffsetY < 0`(발밑 방향 Cocos 부호), `collisionRadius > 0`, 구 `hurtboxHalfWidth`·`hurtboxHalfHeight` 부재 검증.
  2. [`tests/game/enemy/EnemyMovement.test.ts`](../../../tests/game/enemy/EnemyMovement.test.ts):
     - `lungeReach`·`vectorToAngle` 테스트 2건 삭제(폐기 헬퍼).
     - `playerStopDistance`: 일반·음수·`overlapPx > R + r` 클램프(`0`)·비유한 가드 검증.
     - `clampOutsidePlayerCircle`: 경계 밖 무변경·침투 외곽 복원·정중앙 `+x` 결정적 폴백·비유한 가드 검증.
     - `stepOutsidePlayerCircle` + **`HitboxLogic.circleIntersectsCircle` 교차 불변식 테스트**: 실데이터(`player.json` + `enemies.json` 접촉 추격 5종)를 읽어 16방향(0°~337.5°)에서 `chase` 4종과 `eodukshini`(`zigzag`)를 120프레임 시뮬레이션했을 때 ① 원형 정지 경계(`stopDist`)에 도달하고 ② 도달 이후 좌표가 1픽셀도 미끄러지거나 떨리지 않으며 ③ 최종 정지 좌표에서 `circleIntersectsCircle`이 **전원 `true`**임을 단언한다.
     - 프레임 드롭 관통 방지: `dalgyal`(`r=18`, `stopDist=50`)이 `(60, -10)`에서 `dt = 0.25s`(`maxStep = 70px`)로 왼쪽 이동해도 반대편 `(-10, -10)`으로 관통하지 않고 정확히 `(50, -10)`에 멈춤을 단언한다.
     - 퇴화·경계 케이스: 원에서 멀어지는 방향(`halfB >= 0`), 접선 스침, `stopDist === 0`, `maxStep <= 0`, 비유한 입력 검증.
     - `Enemy.prefab` JSON 무결성 계약 테스트: `LungeMarker`·`MeleeConeMarker` 이름 노드 부재, `EnemyController` 컴포넌트에 `lungeMarker`·`meleeConeMarker` 키 부재, 모든 `__id__` 참조가 `[0..length-1]` 범위 안에 있고 루트 `_components`·`spCrystalPrefab` UUID가 유효함을 단언한다.
  3. [`tests/game/enemy/EnemyMeleeSweep.test.ts`](../../../tests/game/enemy/EnemyMeleeSweep.test.ts):
     - `meleeConeMarkerArc` import 및 전용 `describe` 블록 6건 삭제(기존 `coneHitsTarget` 11건과 `enemies.json` 데이터 정합 3건 유지).
- **인게임 수동 QA 항목 (`qa-setup`에서 체크리스트 작성):**
  - Cocos 에디터에서 `Enemy.prefab`·`main.scene` 로드 시 경고·에러 0건 확인.
  - 브라우저 프리뷰에서 `dalgyal`·`cheonyeo`·`eodukshini` 등 접촉 추격 5종이 플레이어 발밑 쪽 오프셋 원 바깥에 360° 고르게 멈추고, 발밑 마법진 영역이 적에게 가려지지 않으며, 접촉 피해(HP 감소)가 정상 발생하는지 확인.
  - 원거리 적(`kumiho`·`mulgwisin`·`imugi`)의 발사체가 플레이어 오프셋 원에 명중해 정상 피해를 주는지 확인.
  - `bulgasari`(돌진)·`geuseundae`/`yacha`/`dueokshini`(휘두르기)가 바닥 마커 없이 본체 붉은 점멸만으로 예고하고 정상 공격하는지 확인.
  - *(참고: `SpellCaster.ts`와 `flame_ring`은 `F203`으로 분리되었으므로, 이번 검증에서 `(0, 0)` 중심 궤도가 위쪽(`+Y`) 최소 적 `dalgyal`을 놓치는 현상은 `F203`에서 처리할 의도된 미반영 상태다.)*

### 4.2 실패 모드 및 성능 분석

| 경로 | 현실적 실패 모드 | 완화 · 커버리지 | 사용자 노출 |
|---|---|---|---|
| **Cocos Y축 부호 오입력** | HTML Canvas의 `+10`을 그대로 넣어 원이 머리 위로 올라가 발밑 마법진이 전부 가려짐 | `player.json`에 `hurtboxOffsetY: -10` + `PlayerHitbox.test.ts`에서 `hurtboxOffsetY < 0` 및 하단 `-44` 경계 단언 | 테스트가 머지 전 차단 |
| **외곽 정지 ↔ 접촉 판정 경계** | `stopDist`를 `R + r`과 같게 잡으면 `< (R + r)²` 규약 때문에 적이 붙어 서 있는데 피해가 0이 되는 무음 버그 | `PLAYER_CONTACT_OVERLAP_PX = 2` 적용 + 실데이터 5종 × 16방향 `circleIntersectsCircle === true` 자동 테스트 | 테스트가 머지 전 차단 |
| **대형 `dt` 프레임 드롭** | 후보 좌표만 검사하면 빠른 적(`dalgyal`)이 원을 뚫고 반대편으로 관통 | 선분 대 원(Ray-Circle) O(1) 해석적 최초 교점 `tHit` 계산 + `dt = 0.25s` 테스트 | 테스트가 머지 전 차단 |
| **원 둘레 미끄러짐·진동** | 도착 후 매 프레임 투영하거나 추격 목표를 `(0, 0)`으로 두면 적이 원 둘레를 미끄러지거나 위쪽으로 쏠림 | 추격 목표를 원 중심 `(pp.x, pp.y + offsetY)`로 통일 + `curDist <= stopDist + 1e-4` 즉시 정지 + 120프레임 불변 테스트 | 테스트가 머지 전 차단 |
| **`EnemyProjectile` AABB 잔존** | `EnemyController`만 원형으로 바꾸고 발사체를 방치하면 타입 오류 또는 피격 범위 이중화 | `EnemyProjectile._checkPlayerHit`도 동일 `hurtboxRadius`·`hurtboxOffsetY` + `circleIntersectsCircle`로 동시 통일 | 타입체크·테스트가 차단 |
| **`Enemy.prefab` JSON 인덱스 어긋남** | 수동 삭제 시 `__id__` 인덱스가 틀어지면 런타임 `instantiate` 오류나 `spCrystalPrefab` 유실 | 9원소 정확 재매핑 + 프리팹 JSON `__id__`·UUID 계약 테스트 + Cocos 에디터 로드 수동 검증 | 테스트 + 에디터 로드에서 즉시 노출 |

- **성능(적 200~400마리 기준):**
  - `stepOutsidePlayerCircle`은 O(1) 상수 시간(2차 방정식 판별식 1회 = 약 15 스칼라 연산, 구 AABB 6도형 교차 대비 60% 이상 경량), 루프 없음. 경계 도달 후에는 거리 비교 1회 후 즉시 반환하며 `setPosition`도 생략한다.
  - `circleIntersectsCircle` 역시 덧셈·곱셈 몇 번의 O(1) 연산으로 기존 박스 clamp보다 가볍다.
  - `EnemyController`에서 `_scratchHurtbox` 재사용으로 이동 경로 힙 할당을 최소화하고, `Enemy.prefab`에서 적 1마리당 자식 노드 3개와 `Graphics` 컴포넌트 1개가 사라져 200마리 기준 씬트리 노드 **600개**와 마커 오버드로우가 절감된다.
- **병렬화 전략:** 순차 구현(피격 판정·적 이동·프리팹이 단일 전투 축으로 이어져 병렬 분할 이득 없음).

---

## 5. 설계 완료 후 PR 크기 재점검

원형 전환 방법 1을 반영한 완성 설계 기준으로 변경 규모를 재측정했다.

- **핵심 변경 파일 수:** **11개** — 프로덕션 **8개**(`player.json`, `GameTypes.ts`, `HitboxLogic.ts`, `MovementLogic.ts`, `EnemyAttackLogic.ts`, `EnemyController.ts`, `EnemyProjectile.ts`, `Enemy.prefab`) + 정본 **3개**(`game-combat.md`, `art-asset-spec.md`, `art-direction.md`). *(보조 파일: `game-combat.md` §1 제목 변경에 따른 구 앵커 1줄 치환 9개 · 기존 테스트 3개 · 백로그 3개)*
- **예상 프로덕션 코드 줄 수:** **약 +163줄 / -136줄 (순증 약 +27줄)** — `player.json`(+2/-2), `GameTypes.ts`(+4/-4), `HitboxLogic.ts`(+25/-30), `MovementLogic.ts`(+95/-12), `EnemyAttackLogic.ts`(0/-26), `EnemyController.ts`(+25/-52), `EnemyProjectile.ts`(+12/-10). `Enemy.prefab`은 노드 삭제로 약 `-380줄` 순감.
- **관심사 수:** **2개**
  1. **플레이어 오프셋 원형 피격 판정 전환(`R=34, offsetY=-10`) + 접촉 추격 5종 원형 외곽 정지 + 정본 3종** (서로 강하게 결합된 원자적 관심사)
  2. **바닥 텔레그래프 마커(`lungeMarker`·`meleeConeMarker`, `Enemy.prefab` 자식 노드·죽은 헬퍼) 완전 제거** (독립 분리 가능한 삭제 작업)
- **판정 (단일 PR 유지 예외 확정 — 2026-12-31 사용자 선택 A):** 프로덕션 코드 줄 수(순증 `+27줄`)는 300~400줄 기준 이내이나 핵심 변경 파일 11개(기준 5~8개 초과)와 관심사 2개로 분할 기준을 넘어, 단일 유지 예외안과 2분할안(`F201a1`/`F201a2`)을 제시했다. 사용자가 마커 제거의 삭제 위주 성격과 1회 인게임 검증 효율을 고려해 **단일 PR 유지 예외**를 확정했으므로 현재 범위 그대로 `F201a` 단일 PR로 진행한다.

---

## 6. 연속 후속 핸드오프 (`F201b` — 적↔적 부드러운 분리 · 우선순위 · 돌진 재돌진 제한)

`F201a` 머지 직후 [`next-up.md`](../next-up.md) `§0`에서 바로 이어받을 후속 슬라이스 사양이다.

- **대상 항목:** `F201b` (선행 `F201a` 완료 후 착수 · 완료 시 [`backlog.md`](../backlog.md) **`F143`** 및 [`backlog-implement.md`](../backlog-implement.md) **`F17`** 함께 아카이브 마감)
- **범위:**
  1. **`SpatialGrid` 기반 적↔적 부드러운 분리:** 몬스터 중앙 포인트(`node.position`) 기준, 일반 적↔적 최소 거리 `(rA + rB) × 0.85`, 근거리·돌격 ↔ 원거리(`kite`) 최소 거리 `(rA + rB) × 1.0`, 밀림 속도 상한 `enemy.speed × 1.5 × dt`. 정지(`stun`)·빙결(`freeze`) 중에도 스스로 이동만 막고 겹침 자리 양보는 허용한다.
  2. **분리 우선순위 가중치:** 돌진 중(`LungeState.Lunge`)은 분리 연산에서 제외(통과)해 도미노 흔들림을 방지한다. 근거리·돌격은 `xpDrop`을 가중치로 쓰고(`swarmer 18 < standard 20~28 < tank 35`), 원거리(`kite`)는 근거리·돌격과 겹칠 때 100% 양보하되 플레이어 오프셋 원 중심 `(0, hurtboxOffsetY)` 기준 방사형 바깥쪽 또는 접선 방향으로 밀려 플레이어 안으로 떠밀리지 않게 보정한다.
  3. **돌진(`bulgasari`) 재돌진 제한 및 착지 정리:** 플레이어 원형 외곽에 이미 닿은 상태에서는 반대편 관통 재돌진을 막고, 돌진(`200px`에서 `180px` 전진 → 중심 `20px` 착지) 종료 시 원형 외곽 경계(`stopDist = 64px`)로 1프레임 순간이동 튐이 생기지 않도록 돌진 도달·착지 또는 부드러운 복귀 규칙을 확정한다(`F17` 겹침 가드 포함).
  4. **분리 후 원형 외곽 경계 재클램프:** 분리 연산 직후 `F201a`에서 추가한 `MovementLogic.clampOutsidePlayerCircle`을 호출해 밀린 적이 플레이어 오프셋 원 안으로 되돌아가지 않게 막는다. 단, `melee_sweep` 적(`geuseundae`, 아래쪽 원 외곽 `y = -68`로 `(0, 0)` 기준 거리 `68px > melee.range 60px`)은 공격 사거리 밖으로 밀려 불발되지 않도록 예외 또는 사거리 호환 규칙을 `F201b` `planning`에서 함께 확인한다.
- **선행에서 물려받는 인터페이스 (`F201a` 완료 시점 존재):**
  - `MovementLogic.HurtboxCircle`, `PLAYER_CONTACT_OVERLAP_PX`, `playerStopDistance`, `clampOutsidePlayerCircle`
  - `IPlayerBaseData.hurtboxRadius` (`34`), `IPlayerBaseData.hurtboxOffsetY` (`-10`)
- **참고 임시 초안:** `docs/temp/2026-12-31-enemy-separation-and-orbit/design-draft.md` · `handoff.md` (로컬 임시 메모, 커밋 제외).

---

## 7. 구현 작업 요약 (Implementation Tasks)

- [ ] **T1 (`qa-setup`)** — [`PlayerHitbox.test.ts`](../../../tests/game/combat/PlayerHitbox.test.ts)·[`EnemyMovement.test.ts`](../../../tests/game/enemy/EnemyMovement.test.ts)·[`EnemyMeleeSweep.test.ts`](../../../tests/game/enemy/EnemyMeleeSweep.test.ts)에 `circleIntersectsCircle`·`player.json` 오프셋 원 정합·16방향 외곽 정지 ↔ 접촉 피해 교차 검증·관통 방지·`Enemy.prefab` 계약 RED 테스트 추가 및 폐기 헬퍼 테스트 정리, `docs/qa/f201a-enemy-stop-and-orbit-test.md` 초안 작성
- [ ] **T2 (`implementation`)** — [`player.json`](../../../game/assets/resources/data/player.json)·[`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)·[`HitboxLogic.ts`](../../../game/assets/scripts/logic/combat/HitboxLogic.ts)를 오프셋 원형(`hurtboxRadius=34`, `hurtboxOffsetY=-10`, `circleIntersectsCircle`)으로 전환
- [ ] **T3 (`implementation`)** — [`MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts)에 `HurtboxCircle`·`PLAYER_CONTACT_OVERLAP_PX`·`playerStopDistance`·`clampOutsidePlayerCircle`·`stepOutsidePlayerCircle` 구현 및 `lungeReach`·`vectorToAngle` 삭제, [`EnemyAttackLogic.ts`](../../../game/assets/scripts/logic/enemy/EnemyAttackLogic.ts)에서 `MeleeConeArc`·`meleeConeMarkerArc` 삭제
- [ ] **T4 (`implementation`)** — [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts)와 [`EnemyProjectile.ts`](../../../game/assets/scripts/components/enemy/EnemyProjectile.ts)를 오프셋 원형 판정·외곽 정지로 통일하고 `EnemyController`의 바닥 마커·`Graphics` 코드 완전 제거
- [ ] **T5 (`implementation`)** — [`Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab)에서 `LungeMarker`·`MeleeConeMarker` 자식 노드·바인딩 삭제 및 9원소 재매핑
- [ ] **T6 (`implementation`)** — 정본 3종([`game-combat.md`](../spec/game-combat.md)·[`art-asset-spec.md`](../../design/spec/art-asset-spec.md)·[`art-direction.md`](../../design/spec/art-direction.md)) 갱신(`wf canon-done`) 및 `game-combat.md` §1 구 앵커 9곳 치환
- [ ] **T7 (`verification`)** — `pnpm wf verify`·`check-links`·`check-docs`·`check-meta` 통과, `Gemini Neon (XHigh)` 독립 코드 리뷰 및 Cocos 에디터 수동 QA
