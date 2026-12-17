# p2a-arena-cut — 테스트 체크리스트

- **브랜치:** `feat/p2a-arena-cut`
- **정본:** [`../development/spec/game-combat.md`](../development/spec/game-combat.md), [`../development/spec/code-conventions.md`](../development/spec/code-conventions.md)
- **계획:** [`../development/sessions/2026-12-18-p2a-arena-cut-plan.md`](../development/sessions/2026-12-18-p2a-arena-cut-plan.md)
- **범위:** 중앙 고정형 디펜스 피벗에 따라 이동·아레나·장애물·한강 모듈 16개 파일을 영구 절단하고, `CameraController`를 고정 중앙 뷰 단일 출처로 정리하며, `F150`(Cocos 웹 빌드 이터레이터 펼치기 오류)을 함께 수정한다.

## Impact Map

| 변경 파일 | 확인 범위 (회귀 기준) |
|---|---|
| 영구 삭제 16개 파일 (`ArenaLogic`·`FacingLogic`·`FootprintLogic`·`MoveInputLogic`·`ObstacleLogic`·`RegionLogic`·`MapManager`·`CircleObstacle`·`RegionRenderer`·`seoul.json`·관련 단위 테스트 6개) | 삭제 후 전체 타입 검사·린트·테스트 통과 및 잔여 import 0건 |
| `logic/PlayerLayerLogic.ts` · `logic/FireSchedulerLogic.ts` | `Facing` 타입 직접 내보내기, `Array.from` 교체(`F150`), `validateLayers`·`tick` 동작 회귀 없음, 전체 스크립트 이터레이터 펼치기 0건 |
| `components/PlayerLayerSync.ts` | `PlayerLayerLogic`에서 `Facing` 참조, 4개 층 겹침 순서 및 정면 대기 재생 유지 |
| `components/CameraController.ts` | `static instance` 제공, `(0, 0)` 및 `orthoHeight = 360` 고정, `viewHalfW`·`viewHalfH` 단일 출처 및 `isOutOfBounds` 매 프레임 경계 판정 |
| `components/PlayerController.ts` | `(0, 0)` 고정, 이동 입력 제거, `facing='front'`·`isMoving=false`·`isTicking` 계약 유지, 데이터 준비 오류 로그 유지 |
| `logic/SpawnGeometry.ts` · `systems/EnemySpawner.ts` | 아레나 클리핑 제거 후 카메라 뷰 밖 4변 균등 스폰, `isOutsideViewBounds` 동적 경계 판정, 파생 거리(`engagementRadius`·`maxSpawnDistance`·`clampRecycleDistance`) 불변식 유지 |
| `components/EnemyController.ts` | 장애물 우회 제거 후 추격·지그재그·돌진·유격·근접 휘두르기·제어 효과(CC) 정상 동작 |
| `components/Projectile.ts` · `components/EnemyProjectile.ts` | 매 프레임 `CameraController.isOutOfBounds`로 최신 카메라 뷰 절반 + 200px 기준 화면 밖 풀 반환(비행 중 창 리사이즈·비교판 확대 대응) |
| `systems/DataManager.ts` · `data/GameTypes.ts` | `seoul.json` 로드 및 `IMapData`·`IWaterRegion` 제거, 나머지 6개 JSON 로드 정상 |
| `tests/logic/P2aArenaCut.test.ts` · `SpawnGeometry.test.ts` · `Blender3dGate.test.ts` | F150 AST 정적 가드·동작 회귀·중앙 고정 스폰 기하·리사이즈 경계 판정 자동 검증 |
| 정본·구 앵커 (`game-combat.md`·`code-conventions.md`·`art-asset-spec.md`·`art-direction.md`·구 앵커 2곳) | 현재 명세 일치 및 `pnpm wf check-links` 통과 (`F150`·`P-2a` 완료 아카이브 이동은 `pr-ready`에서 수행) |
| **무변경(회귀 확인)** | `SpellCaster` 궤도 마법 링 반경(`player.json.collisionRadius`), `PauseController`(ESC), `PlayerLayerSync`(DEV T키), `VfxLab`(`?lab=compare`·`?lab=font`), `XPItemController`(50px 근접 흡수 과도기 상태) |

## 씬/프리팹 변경 사항

구현 커밋 완료 뒤 `user-verification` 단계에서 사용자가 Cocos Creator 3.8 에디터로 `game/assets/scenes/main.scene`과 빈 에셋 폴더를 정리한다.

| 대상 | 경로 (Hierarchy / Assets) | 작업 | 비고 |
|---|---|---|---|
| 노드 삭제 | `Canvas > RegionOverlay` | 삭제 | 삭제된 `RegionRenderer` 컴포넌트 제거 |
| 노드 삭제 | `Canvas > Obstacles` | 부모 노드째 삭제 | 하위 `Box_N1`~`Box_S4`와 `CircleObstacle` 부착 `Dome_1`·`Dome_2`(총 10개 자식) 일괄 제거 |
| 노드 삭제 | `main > MapManager` (루트 노드) | 삭제 | 삭제된 `MapManager` 컴포넌트 제거 |
| 노드 유지 확인 | `Canvas > Camera` | 인스펙터 확인 | `CameraController`의 `orthoHeight = 360` 유지, 제거된 `playerNode` 슬롯으로 인한 경고 없음 확인 |
| 폴더 삭제 | `Assets > resources > data > maps` | 빈 폴더 삭제 | `seoul.json` 삭제 후 남은 빈 폴더와 `maps.meta` 함께 정리 |

## 에디터 연결 체크리스트

| 순서 | 항목 | 확인 기준 | 상태 |
|---|---|---|---|
| 1 | `Canvas > RegionOverlay` 노드 삭제 | Hierarchy에 `RegionOverlay` 없음 | ⬜ |
| 2 | `Canvas > Obstacles` 노드 삭제 | Hierarchy에 `Obstacles` 및 `Box_*`·`Dome_*` 없음 | ⬜ |
| 3 | 루트 `MapManager` 노드 삭제 | Hierarchy 루트에 `MapManager` 없음 | ⬜ |
| 4 | `Canvas > Camera`의 `CameraController` 확인 | `orthoHeight = 360` 유지, Missing Script 없음 | ⬜ |
| 5 | `assets/resources/data/maps` 빈 폴더 삭제 | Assets 패널에서 폴더 제거 및 `maps.meta` 삭제 | ⬜ |
| 6 | `main.scene` 저장 후 재오픈/프리뷰 콘솔 확인 | `Missing Script` 경고 0건 | ⬜ |

## 자동 테스트로 검증

**통과 근거(2026-12-18, 3차 수정본):** 피처 `P2aArenaCut` 11/11(갱신 3파일 290/290), `pnpm wf verify` 통합 검사 통과(`biome` · `typecheck` full · `vitest` 전체 58파일 2042/2042, 스킵 1).

- [x] `P2aArenaCut.test.ts` — `game/assets/scripts/**/*.ts` 전수 이터레이터 펼치기 0건 정적 가드(`F150`), `PlayerLayerLogic.validateLayers`·`FireSchedulerLogic.tick` 동작 회귀, `Facing` 직접 내보내기 및 `SpawnGeometry.offViewSpawnPoint` 아레나 없는 새 계약 검증.
- [x] `SpawnGeometry.test.ts` — 중앙 고정 뷰 사각형 4변 균등 분포, 종횡비 변주(16:9·21:9·세로 창), 경계·비유한 입력 가드, 파생 거리 3종 불변식, `classifyByDistance`·`canSpawn` 검증.
- [x] `Blender3dGate.test.ts` — `PlayerLayerLogic`의 `Facing` 타입 참조 갱신 후 게이트 통과.
- [x] `pnpm wf verify` — TypeScript 전체 타입 검사, Biome 린트, Vitest 전체 테스트, `check-links`·정본·백로그 가드 통과.

## 수동 테스트 체크리스트

### 1. 에디터 씬 및 고아 `.meta` 정리

- [ ] `feat/p2a-arena-cut` 브랜치에서 Cocos Creator 3.8 에디터로 `game/` 프로젝트를 연다.
- [ ] `main.scene`에서 `Canvas > RegionOverlay`, `Canvas > Obstacles`, 루트 `MapManager` 노드 3개를 삭제한다.
- [ ] `Canvas > Camera`의 `CameraController`에 `orthoHeight = 360`이 유지되고 오류가 없는지 확인한다.
- [ ] Assets 패널에서 빈 폴더 `assets/resources/data/maps`를 삭제한다.
- [ ] `main.scene`을 저장(`Ctrl+S`)하고 콘솔을 비운 뒤 씬을 다시 열거나 프리뷰를 실행해 `Missing Script` 경고가 0건인지 확인한다.
- [ ] `PR 승인` 뒤 `approve-pr` 실행 전에 삭제 대상 고아 `.meta` 11개(삭제 스크립트 9개 `.meta` + `seoul.json.meta` + `maps.meta`)가 모두 제거되었는지 `git status`와 `git ls-files 'game/assets/**/*.meta'`로 확인한다.

### 2. 인게임 동작 확인

- [ ] 게임 시작 시 플레이어가 화면 중앙`(0, 0)`에 고정되어 정면 대기(`idle`) 애니메이션을 재생하며, WASD 및 화살표 키를 눌러도 이동하지 않는다.
- [ ] 적이 화면 밖 네 방향에서 정상 스폰되어 장애물 없이 중앙 플레이어를 향해 이동·공격하고, 자동 마법 발사체가 적에게 명중하거나 화면 밖 여유 범위에서 정상 소멸한다. (50px 바깥 원거리 처치 XP가 그 자리에 멈춰 있는 것은 `P-2c` 자석 비행 도입 전 의도된 과도기 동작이다.)
- [ ] 대상 커밋으로 Cocos Creator에서 생성한 **웹 빌드(`Build` 산출물)**의 일반 게임 화면을 열고, 브라우저 콘솔에 `TypeError: e.split is not a function` 오류가 0건이며 `PlayerLayerSync`가 정상 초기화되어 캐릭터 층 4개(`body`·`top`·`staff`·`shield`)가 올바른 순서로 표시되는지 확인한다. (F150은 웹 빌드 트랜스파일에서만 재현되므로 브라우저 프리뷰 단독 확인은 완료로 인정하지 않는다.)
- [ ] 일시정지(ESC)·사망 및 결과 화면 전환·실험실(`?lab=compare`, `?lab=font`)이 회귀 없이 열린다.
