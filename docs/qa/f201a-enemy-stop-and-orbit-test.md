# F201a 플레이어 오프셋 원형 피격 판정 · 적 외곽 정지 경계 · 바닥 마커 제거 QA 체크리스트

- **대상 브랜치:** `feat/f201a-enemy-stop-and-orbit`
- **슬라이스:** `F201a` (후속 `F201b` 분리 · `F143` 1차 분할 승계 · `F66 ③` 오프셋 해소)
- **계획 문서:** [`2026-12-31-f201a-enemy-stop-and-orbit-plan.md`](../development/sessions/2026-12-31-f201a-enemy-stop-and-orbit-plan.md)
- **신규 에셋 / `.meta` 생성:** 없음

---

## Impact Map

| 영역 | 변경 파일 | 확인 범위 |
|---|---|---|
| 플레이어 데이터 | [`player.json`](../../game/assets/resources/data/player.json) | `hurtboxHalfWidth`·`hurtboxHalfHeight` 삭제, `hurtboxRadius: 34`·`hurtboxOffsetY: 0` 도입(`collisionRadius: 20` 유지 · 리워크로 판정 중심 `(0, 0)` 통일) |
| 메인 씬 | [`main.scene`](../../game/assets/scenes/main.scene) | `Player` 루트는 `(0, 0)` 유지, 시각 자식 노드 4개(`Body`·`Top`·`Staff`·`Shield`) `_lpos.y: 0 → 10`으로 발밑 마법진 노출용 오프셋 분리 |
| 타입 정의 | [`GameTypes.ts`](../../game/assets/scripts/data/GameTypes.ts) | `IPlayerBaseData` 피격 필드 교체 및 Cocos `+Y` 위쪽 부호 규칙 JSDoc 갱신 |
| 피격 순수 로직 | [`HitboxLogic.ts`](../../game/assets/scripts/logic/combat/HitboxLogic.ts) | `circleIntersectsBox` 삭제, `circleIntersectsCircle` 교체(접함 미겹침, 비유한·음수 가드) |
| 적 이동 순수 로직 | [`MovementLogic.ts`](../../game/assets/scripts/logic/enemy/MovementLogic.ts) | `HurtboxCircle`·`PLAYER_CONTACT_OVERLAP_PX`·`playerStopDistance`·`clampOutsidePlayerCircle`·`stepOutsidePlayerCircle` 추가, `lungeReach`·`vectorToAngle` 삭제 |
| 적 공격 순수 로직 | [`EnemyAttackLogic.ts`](../../game/assets/scripts/logic/enemy/EnemyAttackLogic.ts) | `MeleeConeArc`·`meleeConeMarkerArc` 삭제 |
| 적 컴포넌트 | [`EnemyController.ts`](../../game/assets/scripts/components/enemy/EnemyController.ts) | 오프셋 원 캐시, `_followPlayer`·`_moveZigzag` 원형 외곽 정지, `_checkContactDamage` 원-원 판정, 바닥 마커·`Graphics` 완전 제거(본체 붉은 점멸 유지) |
| 적 발사체 컴포넌트 | [`EnemyProjectile.ts`](../../game/assets/scripts/components/enemy/EnemyProjectile.ts) | `_checkPlayerHit` 오프셋 원 `circleIntersectsCircle` 통일 |
| 적 프리팹 | [`Enemy.prefab`](../../game/assets/prefabs/Enemy.prefab) | `LungeMarker`(자식 `Sprite` 포함)·`MeleeConeMarker` 노드와 두 마커 `@property` 바인딩 삭제(23원소 → 9원소 재매핑) |
| 정본 문서 (3종) | [`game-combat.md`](../development/spec/game-combat.md) · [`art-asset-spec.md`](../design/spec/art-asset-spec.md) · [`art-direction.md`](../design/spec/art-direction.md) | 오프셋 원형 피격 판정, 접촉 추격 외곽 정지, 바닥 마커 미사용 반영 및 기각된 대안 기록 |
| 앵커 유지보수 (9곳) | [`docs-references.md`](../development/spec/docs-references.md) 외 세션 6개·QA 2개 | `game-combat.md` §1 제목 변경에 따른 구 앵커 치환 |
| 백로그·대기열 (3종) | [`next-up.md`](../development/next-up.md) · [`backlog.md`](../development/backlog.md) · [`backlog-implement.md`](../development/backlog-implement.md) | `F201b` 핸드오프 인터페이스, `F143` 승계, `F202`·`F203`, `F66 ③` 반영 |
| 테스트 (기존 소유 파일 3개) | [`PlayerHitbox.test.ts`](../../tests/game/combat/PlayerHitbox.test.ts) · [`EnemyMovement.test.ts`](../../tests/game/enemy/EnemyMovement.test.ts) · [`EnemyMeleeSweep.test.ts`](../../tests/game/enemy/EnemyMeleeSweep.test.ts) | 원-원 판정, `player.json` 데이터 계약, 실데이터 5종 × 16방향 외곽 정지 ↔ 접촉 피해 교차 검증, 관통 방지, `Enemy.prefab` 무결성, 폐기 헬퍼 테스트 삭제 |

---

## 씬/프리팹 변경 사항

`main.scene`에서는 `Player` 루트를 `(0, 0)`에 유지한 채 시각 자식 노드 4개(`Body`·`Top`·`Staff`·`Shield`)의 `_lpos.y`만 `0 → 10`으로 올린다(리워크: 판정 중심 `(0, 0)` 단일화 · 마법진 노출 시각 분리). [`Enemy.prefab`](../../game/assets/prefabs/Enemy.prefab)에서 더 이상 사용하지 않는 바닥 텔레그래프 마커 자식 노드 2개와 관련 바인딩만 제거하고, 기존 23개 원소를 9개 원소로 재매핑한다.

| 파일 | 변경 대상 | 변경 내용 |
|---|---|---|
| `game/assets/prefabs/Enemy.prefab` | `Enemy/LungeMarker` (자식 `Sprite` 포함, 구 `__id__: 2..9`) | 삭제 |
| `game/assets/prefabs/Enemy.prefab` | `Enemy/MeleeConeMarker` (구 `__id__: 10..15`) | 삭제 |
| `game/assets/prefabs/Enemy.prefab` | `Enemy` 루트 노드 (`__id__: 1`) | `_children: []`, `_components: [2, 4, 6]`, `_prefab: 8`로 재매핑 |
| `game/assets/prefabs/Enemy.prefab` | `cc.UITransform` (`__id__: 2` · `CompPrefabInfo __id__: 3`) | `fileId: "707tapdrJM9oDJS/00ZoAW"` 및 `50×50` 크기 유지 |
| `game/assets/prefabs/Enemy.prefab` | `cc.Sprite` (`__id__: 4` · `CompPrefabInfo __id__: 5`) | `fileId: "e4YFsO50JPMbBxRXbB3i8M"` 및 `_spriteFrame` UUID 유지 |
| `game/assets/prefabs/Enemy.prefab` | `EnemyController` (`__id__: 6` · `CompPrefabInfo __id__: 7`) | `lungeMarker`·`meleeConeMarker` 키 삭제, `fileId: "494xbq7WdNGKT7A/hOAYb1"` 및 `spCrystalPrefab` UUID(`cd4dfe64-c868-4db0-a325-b717cd0fecb1`)와 기존 수치 유지 |
| `game/assets/prefabs/Enemy.prefab` | `cc.PrefabInfo` (`__id__: 8`) | `root: 1`, `asset: 0`, `fileId: "ff29HOLPNGS5LQxLU7hivs"` 유지 |

---

## 에디터 연결 체크리스트

신규 `@property` 추가는 없고, 미사용 마커 바인딩 2개만 제거한다. Cocos Creator 3.8 에디터에서 `Enemy.prefab`과 `main.scene`을 열었을 때 아래 상태가 유지되는지 확인한다.

- `Enemy.prefab` 계층 트리: ✅ 루트 `Enemy` 아래 자식 노드 없음(`LungeMarker`·`MeleeConeMarker` 제거됨)
- `Enemy` → `EnemyController`: ✅ `lungeMarker`·`meleeConeMarker` 인스펙터 필드 제거됨
- `Enemy` → `EnemyController`: ✅ `playerNode`, `enemyId`(`cheonyeo`), `spCrystalPrefab`, `flashDuration`(`0.12`), `deathDuration`(`0.25`), `deathPopScale`(`1.3`) 기존 값·참조 유지
- `Enemy` → `Sprite`: ✅ 기존 `_spriteFrame` 참조 유지 및 누락 경고 없음
- `Enemy` → `UITransform`: ✅ Content Size `50×50` 유지
- `main.scene` → `Player` 루트: (확정) `_lpos (0, 0, 0)` 유지
- `main.scene` → `Player` 자식(`Body`·`Top`·`Staff`·`Shield`): (확정) `_lpos.y = 10` 반영

---

## 1. 자동 검증

**통과 근거:** 2026-12-31 · 피처 `PlayerHitbox.test.ts` · `EnemyMovement.test.ts` · `EnemyMeleeSweep.test.ts` 70/70 · 전체 스위트 2297/2297 통과 (파일 80개, 실패 0, 스킵 0 · `biome` 통과 · `typecheck` full 통과).

- [x] `pnpm exec biome check` — 통과 (`750ms`)
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과 (`4,580ms`)
- [x] `pnpm exec vitest run` — 파일 80개 · 2,297/2,297 통과 (실패 0, 스킵 0, `14,399ms`)
- [x] `node .claude/workflow.mjs check-links` — 깨진 링크 없음 (문서 506개)
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합

---

## 수동 테스트 체크리스트

단위 테스트로 확인할 수 없는 Cocos 에디터 로드 및 인게임 시각·전투 동작만 점검한다.

- [ ] **에디터 로드 무결성:** Cocos Creator 3.8 에디터에서 `Enemy.prefab`과 `main.scene`을 열 때 직렬화 참조 누락이나 콘솔 경고·에러가 0건이다.
- [ ] **접촉 추격 5종 원형 외곽 정지 (중심 `(0, 0)`):** 브라우저 프리뷰에서 `dalgyal`·`cheonyeo`·`jangsanbeom`·`dokkaebi`(`chase`)와 `eodukshini`(`zigzag`)가 플레이어 판정 중심 `(0, 0)` 기준 반지름 `34px` 원 바깥에 360° 고르게 멈춘다.
- [ ] **시각 자식 `y = +10` 확인:** `main.scene`의 `Player` 자식 4개(`Body`·`Top`·`Staff`·`Shield`)가 `y = +10`에 있을 때 화면 중앙 느낌, 발밑 마법진 노출 여지, 마법 발사 출발점(`(0, 0)`)과의 `10px` 차이가 어색하지 않다.
- [ ] **지그재그 정지:** `eodukshini`가 접근 중에는 좌우로 흔들리다가 원형 외곽 경계에 닿으면 코앞에서 진동하거나 원 둘레를 미끄러지지 않고 즉시 정지한다.
- [ ] **접촉 피해 정상 발생:** 외곽에 정지한 접촉 추격 5종에게서 플레이어 HP 감소(접촉 피해)가 정상적으로 발생한다.
- [ ] **적 발사체 피격 판정:** 원거리 적(`kumiho`·`mulgwisin`·`imugi`)의 발사체가 플레이어 원형 피격 판정에 명중해 정상 피해를 준다.
- [ ] **바닥 마커 부재 및 본체 점멸 유지:** `bulgasari`(돌진)와 `geuseundae`·`yacha`·`dueokshini`(휘두르기)가 바닥 마커 없이 본체 붉은 점멸과 준비 모션만으로 공격을 예고하고 정상 공격한다.
- [ ] **`melee_sweep` · `flame_ring` 360° 동일 타점:** `geuseundae`가 위·아래·좌·우 어느 방향에서 다가와도 동일 거리에서 휘두르기를 정상 발동하고, `flame_ring`도 위쪽(`+Y`) 최소 적 `dalgyal`을 사각지대 없이 명중한다.
- [ ] **참고(별도 백로그 분리):** `bulgasari` 돌격 겹침은 `F201b`, 원거리 확산탄(`imugi`·`mulgwisin`) 재설계는 `F204`, `player.json` 미사용 `speed` 제거는 `F205`에서 별도 처리한다.
