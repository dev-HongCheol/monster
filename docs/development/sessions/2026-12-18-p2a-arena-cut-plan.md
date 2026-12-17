# P-2a: 이동·아레나·장애물·한강 절단 및 F150 수정 계획

- **날짜:** 2026-12-18
- **브랜치:** `feat/p2a-arena-cut`
- **상태:** 구현 완료 · 사용자 검증 대기
- **대상 항목:** `P-2a`([`next-up.md`](../next-up.md) §1), `F150`([`backlog-implement.md`](../backlog-implement.md) §F-1)
- **정본:** [`spec/game-combat.md`](../spec/game-combat.md) — 플레이어 중앙 고정 전환에 따라 §2(이동 충돌)·§3(발치 오프셋 및 `collisionRadius` 용도) 갱신 및 기각 대안 기록 / [`spec/code-conventions.md`](../spec/code-conventions.md) — 싱글톤 소비 예시에서 절단된 `MapManager` 제거 / [`art-asset-spec.md`](../../design/spec/art-asset-spec.md)·[`art-direction.md`](../../design/spec/art-direction.md) — 삭제된 이동 충돌·발치 오프셋·건물 충돌·한강 감속 지침 정리

---

## 1. 문제와 목표

### 1.1 해결하려는 문제

프로젝트는 기존 v0.1 뱀서라이크(이동·경계 아레나·건물 및 원형 장애물·한강 감속 지형)에서 중앙 고정형 마법 디펜스 & 증분형 파밍 로그라이트로 피벗했다([`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §1). v0.1 자산은 이미 `backup/v0.1-monster` 브랜치와 `v0.1-backup` 태그에 보존되어 있으므로, 본선 코드베이스에서 더 이상 쓰지 않는 이동·아레나·장애물·한강 모듈을 깨끗하게 영구 절단해야 후속 슬라이스(`P-2b` 카드·레벨업 절단, `P-2c` SP 결정 전환)가 낡은 의존성 없이 진행된다.

동시에 백로그 **F150**을 함께 해결한다. Cocos Creator 웹 빌드 트랜스파일러는 배열 리터럴 펼치기(`[...iterable]`)를 배열 전용 코드로 변환하기 때문에, `Map.prototype.keys()` 같은 이터레이터를 펼치면 문자열 배열이 아니라 이터레이터 객체 자체가 단일 원소로 들어간다. 이 때문에 웹 빌드에서 `PlayerLayerSync.onLoad`가 `PlayerLayerLogic.validateLayers`를 호출할 때 `TypeError: e.split is not a function`으로 멈춘다. 전수 조사 결과 `FireSchedulerLogic.ts:28`에도 동일한 `[...this._timers.keys()]` 패턴이 남아 있어 함께 수정하고 정적 회귀 가드를 둔다.

**단일 슬라이스 유지 근거:** 이번 변경은 삭제 16개와 수정 11개(정본·백로그 별도)로 일반 기준(핵심 5~8개 파일)을 넘지만, `ArenaLogic`·`MapManager`·`ObstacleLogic`·`FacingLogic` 절단과 소비처 정리가 타입·가져오기(`import`) 경계로 하나의 관심사에 묶여 있어 추가 분할 시 불필요한 임시 호환 래퍼가 생긴다. `pivot-roadmap.md` §5에서 이미 `P-2`를 `P-2a`·`P-2b`·`P-2c`로 분할한 단위이며, `F150`은 `P-2a`가 직접 수정하는 `PlayerLayerLogic.ts`와 인접 순수 로직 1줄(`FireSchedulerLogic.ts`)이므로 함께 닫는다.

### 1.2 성공 기준

1. 이동·아레나·장애물·한강 전용 스크립트 9개, 데이터 JSON 1개(`maps/seoul.json`), 단위 테스트 6개를 영구 삭제한 뒤에도 TypeScript 전체 타입 검사, Biome 린트, Vitest 전체 테스트가 오류 없이 통과한다.
2. 플레이어는 화면 중앙`(0, 0)`에 고정되어 정면 대기(`front` / `idle`) 상태로 자동 마법을 시전하고, 게임 카메라는 `(0, 0)` 고정 뷰와 `viewHalfW`·`viewHalfH`를 단일 출처(`CameraController.instance`)로 제공한다.
3. 적은 아레나 벽·장애물 우회 없이 카메라 뷰 사각형 바깥 네 변에서 균등 스폰되어 중앙 플레이어를 향해 이동(추격·지그재그·돌진·유격)하고 공격하며, 발사체는 `CameraController` 기준 화면 밖 여유 범위를 벗어나면 풀로 반환된다.
4. `game/assets/scripts/**/*.ts` 전반에서 `Map`·`Set` 이터레이터 펼치기가 0건이며, 정적 가드 테스트와 동작 테스트가 이를 영구 검증한다.
5. `main.scene`에서 `RegionOverlay`·`Obstacles`(자식 `Box_*`·`Dome_1`·`Dome_2` 포함)·`MapManager` 노드를 제거하고, Assets 패널에서 빈 `resources/data/maps` 폴더를 삭제한 뒤 Cocos 에디터 콘솔에 `Missing Script` 경고가 0건이고 삭제 대상 고아 `.meta` 11건이 모두 정리된다.
6. 변경된 규칙을 반영해 개발 정본 2종([`game-combat.md`](../spec/game-combat.md)·[`code-conventions.md`](../spec/code-conventions.md))과 아트 정본 2종([`art-asset-spec.md`](../../design/spec/art-asset-spec.md)·[`art-direction.md`](../../design/spec/art-direction.md))을 갱신하고, 사용자 검증 뒤 `pr-ready` 단계에서 `F150`·`P-2a`를 완료 아카이브로 이관한다.

### 1.3 범위 밖 (비목표)

- **인게임 카드·레벨업·`cards.json`·`experience.json` 절단:** `P-2b` 슬라이스에서 처리한다. 따라서 `DeckLogic`·`DeckManager`의 `moveSpeedBonus`, `CardSelectPanel`의 `playerData.speed` 로그 출력, `GameResult`의 `passiveMove*` 필드는 이번에 건드리지 않는다.
- **`player.json` 및 `IPlayerBaseData` 필드 제거:** `player.json`의 `collisionRadius`는 이동 충돌 용도는 폐기되지만 `SpellCaster.ts:424`의 궤도(`Orbit`) 마법 링 반경 계산(`OrbitLogic.ringRadius` 파묻힘 방지 바닥값)에서 계속 실사용 중이다. `speed` 역시 `P-2b`·`P-3a` 전까지 유지하며, 이번에는 `PlayerController`가 이동용으로 읽지 않도록만 분리한다.
- **SP 결정 자석 비행·런 타이머·보스전·로비 UI:** `P-2c` 이후 슬라이스 범위다. 따라서 이번 슬라이스 적용 직후에는 플레이어가 `(0, 0)`에 고정돼 있어 `XPItemController`의 기존 `pickupRadius`(50px) 안의 근접 처치 XP만 흡수되는 것이 의도된 과도기 상태다(`P-2c`에서 전역 자석 비행으로 전환).
- **구 기획 정본 3종(`enemy-system.md`·`magic-system-mage.md`·`roadmap.md`) 본문 교체:** [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §5 일정대로 `P-3a`·`P-3c`·`P-3e`에서 교체한다.
- **`VfxLab.ts`·`PlayerHitbox.test.ts` 등 건드리지 않은 코드의 과거 주석 정리:** `code-conventions.md` 주석 기준과 `F155`에 따라 이번 슬라이스에서 수정하지 않는 파일의 주석은 손대지 않는다.

---

## 2. 설계 대안 비교

### 2.1 `CameraController` 처리 방식

- **대안 A — `CameraController` 완전 삭제:** `EnemySpawner`와 `VfxLab`이 `CameraController`의 `orthoHeight`·`viewHalfW`·`viewHalfH`에 직접 의존하므로 여러 컴포넌트를 고쳐야 하고, `main.scene`의 `Camera` 노드에서 컴포넌트를 떼야 하며, 향후 보스·대마법 카메라 쉐이크를 붙일 자리가 사라진다.
- **대안 B (채택) — 고정 중앙 뷰 단일 출처로 슬림 유지 (`D22`):** `ArenaLogic`·`MapManager`·`playerNode` 추적과 `lateUpdate`만 제거하고, `onLoad`에서 `(0, 0)`과 `orthoHeight`를 고정하며 `static instance`로 `viewHalfW`·`viewHalfH`를 제공한다. `EnemySpawner`·`VfxLab`·`Projectile`·`EnemyProjectile`이 모두 같은 월드 뷰 크기를 공유하고 `Camera` 노드 구성도 보존된다.

### 2.2 `Projectile`·`EnemyProjectile` 화면 밖 제거 기준

- **대안 A — `onLoad` 1회 캐시(`view.getVisibleSize()` 기반) 유지:** 풀링 노드는 최초 생성 시 `onLoad`가 한 번만 돌아 창 리사이즈(16:9 → 21:9) 시 옛 한계(740px)에 갇혀 화면 안에서 발사체가 조기 소멸한다. 또한 `VfxLab._buildCompare()`가 `CameraController.orthoHeight`를 크게 확대해도 `view.getVisibleSize()`는 변하지 않아 비교판(및 향후 줌아웃 시)에서 발사체가 실제 카메라 화면 안쪽에서 사라지는 좌표계 불일치가 생긴다.
- **대안 B — `SpellCaster`·`EnemySpawner`에서 매 발사 시 뷰 크기를 인자로 주입:** `init()` 시그니처와 호출부·`FireProjectileFn` 배선을 모두 변경해야 해 불필요하게 영향 범위가 넓어진다.
- **대안 C (초기안 — `init` 시점 1회 캐시 → 리뷰 반영으로 최종안으로 고도화):** 처음에는 발사체가 풀에서 나올 때(`init`) `CameraController.instance`의 `viewHalfW`·`viewHalfH`에 200px을 더해 저장하는 방식을 택했으나, 코드 리뷰 과정에서 세 가지 결함이 드러났다. 첫째, 비행 중 창을 넓히면 발사 시점 한계에 갇혀 화면 안 발사체가 조기 소멸한다. 둘째, 매 프레임 `view.getVisibleSize()`를 호출하면 Cocos 3.8이 매번 `new Size()`를 할당한다. 셋째, 좁은 세로 창에서 경계 바깥의 원거리 적이 중앙 플레이어를 향해 쏜 탄이 첫 프레임에 절대값 비교만으로 즉시 회수된다.
- **최종 채택안 — 리사이즈 이벤트 기반 종횡비 캐시 + 매 프레임 `CameraController.isOutOfBounds` 무할당 판정:** `CameraController`에 `_aspect` 숫자 캐시를 두어 `canvas-resize`·`design-resolution-changed`·`window-resize`·`orientation-change`·`fullscreen-change` 이벤트 때만 갱신하고, 순수 함수 `SpawnGeometry.isOutsideViewBounds`와 정적 메서드 `CameraController.isOutOfBounds(x, y, dirX, dirY, margin, defaultHalf)`를 제공한다. `Projectile`·`EnemyProjectile`은 경계 필드를 캐시하지 않고 매 프레임 `CameraController.isOutOfBounds`를 호출한다. 카메라나 화면 크기가 비정상이면 폴백(`view.getVisibleSize()` 절반 + 200, 그마저 비정상이면 `DEFAULT_OUT_OF_BOUNDS_HALF = 800`)을 사용하며, 경계 바깥에서 뷰 안쪽으로 진입하는 탄은 유지하고 바깥으로 멀어지거나 정지한 탄만 회수한다. 정상 런타임의 매 프레임 객체 할당이 0이면서도 비행 중 창 리사이즈·`VfxLab` 비교판 `orthoHeight` 확대·세로 창 원거리 진입 탄에 모두 안전하게 동작한다.

### 2.3 `SpawnGeometry.maxSpawnDistance` 공식

- **대안 A — `engagementRadius`와 같은 `hypot(hw, hh)`로 축소:** `engagementRadius === maxSpawnDistance`가 되어, 인스펙터의 `recycleDistance`가 하한으로 클램프될 때 모서리에 스폰된 적이나 유격(`kite`)·돌진(`lunge`)으로 잠깐 바깥으로 나간 적이 곧바로 회수되는 루프가 생길 수 있다.
- **대안 B (채택) — 기존 `hypot(2 * viewHalfW + m, 2 * viewHalfH + m)` 유지:** 비퇴화 뷰에서 `engagementRadius < maxSpawnDistance <= clampRecycleDistance` 불변식을 그대로 보존하며, 유격·돌진 적이 스폰 모서리 밖으로 밀려나도 즉시 회수되지 않는 안전 여유를 확보한다.

### 2.4 `main.scene` 장애물 노드 정리 범위

- **대안 A — `Dome_1`·`Dome_2`에서 `CircleObstacle` 컴포넌트만 분리:** `Missing Script`는 없앨 수 있지만 `Obstacles` 아래 회색 플레이스홀더 건물(`Box_N1`~`Box_S4`)과 돔(`Dome_1`·`Dome_2`) 스프라이트가 화면에 남아 적들이 건물 그림을 통과하는 어색한 화면이 된다.
- **대안 B (채택) — `Obstacles` 부모 노드째 삭제:** `RegionOverlay`, `Obstacles`(하위 10개 노드 및 `CircleObstacle` 2건 포함), `MapManager` 세 루트를 에디터에서 삭제해 시각 잔해와 `Missing Script`를 한 번에 제거한다.

---

## 3. 상세 변경 명세

### 3.1 영구 절단 (삭제 16개 파일)

> **쉬운 풀이:** 중앙 고정형 디펜스에서 더 이상 쓰지 않는 이동 입력·발밑 충돌·건물 및 원형 장애물·한강 감속 지형·서울 맵 데이터와 관련 자동 테스트를 저장소에서 완전히 지운다.

| 구분 | 삭제 대상 경로 | 비고 |
|---|---|---|
| `logic/` (6) | `game/assets/scripts/logic/ArenaLogic.ts`<br>`game/assets/scripts/logic/FacingLogic.ts`<br>`game/assets/scripts/logic/FootprintLogic.ts`<br>`game/assets/scripts/logic/MoveInputLogic.ts`<br>`game/assets/scripts/logic/ObstacleLogic.ts`<br>`game/assets/scripts/logic/RegionLogic.ts` | `MovementLogic.ts`는 적 이동과 `Vec2` 타입을 제공하므로 유지 |
| `systems/` (1) | `game/assets/scripts/systems/MapManager.ts` | `main.scene`의 `MapManager` 노드 제거 동반(`backdropSprite`는 이미 `null`) |
| `components/` (2) | `game/assets/scripts/components/CircleObstacle.ts`<br>`game/assets/scripts/components/RegionRenderer.ts` | `main.scene`의 `Obstacles`·`RegionOverlay` 노드 제거 동반 |
| `resources/data/` (1) | `game/assets/resources/data/maps/seoul.json` | 배경 리소스(`resources/maps/`)는 원래 없음 |
| `tests/logic/` (6) | `tests/logic/BuildingCollision.test.ts`<br>`tests/logic/CircleObstacle.test.ts`<br>`tests/logic/HanRiverHazard.test.ts`<br>`tests/logic/InputFocusReset.test.ts`<br>`tests/logic/MapArena.test.ts`<br>`tests/logic/Player4dir.test.ts` | 삭제된 순수 로직 6종의 전용 테스트 |

**`.meta` 파일 처리 및 고아 `.meta` 검증 규칙:** AI는 구현 단계에서 `.meta` 파일을 직접 생성·수정·삭제하지 않는다([`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1·§5). `pnpm wf check-meta`(`listMissingAssetMeta`)는 원본이 있는데 `.meta`가 빠진 경우만 검사하며 원본이 삭제된 뒤 남은 고아 `.meta`는 잡지 못한다. 따라서 `user-verification` 단계에서 사용자가 Cocos 에디터를 열어 `main.scene`을 정리·저장하고 Assets 패널에서 빈 폴더 `resources/data/maps`까지 삭제해 에디터가 대응 `.meta` 11개(삭제 스크립트 9개 `.meta` + `seoul.json.meta` + `maps.meta`)를 모두 자동 제거하게 한다. `PR 승인` 뒤 커밋 전에는 `pnpm wf check-meta`와 함께 `git status` 및 `git ls-files 'game/assets/**/*.meta'`로 삭제 대상 11개 고아 `.meta`가 0건임을 직접 확인한다.

---

### 3.2 `PlayerLayerLogic.ts` · `PlayerLayerSync.ts` · `FireSchedulerLogic.ts` (`Facing` 이전 + `F150` 수정)

> **쉬운 풀이:** 삭제되는 `FacingLogic`에 있던 방향 타입을 `PlayerLayerLogic`으로 옮기고, Cocos 웹 빌드에서 오류를 일으키던 `Map` 키 펼치기 문법을 두 파일 모두 `Array.from`으로 고친다.

- **`game/assets/scripts/logic/PlayerLayerLogic.ts`**
  - `import type { Facing } from './FacingLogic';`를 제거하고 파일 상단에 `export type Facing = 'front' | 'back' | 'left' | 'right';`를 직접 정의해 내보낸다.
  - `IAnimInput.moving` JSDoc에서 삭제된 `FacingLogic` 참조를 제거하고 현재 계약(중앙 고정 상태에서는 항상 대기, 아틀라스 재생 로직은 걷기·대기 모두 지원)에 맞게 고친다.
  - **F150 수정 (194행):** `const actions = new Set([...counts.keys()].map((key) => key.split('|')[1]));`를 `const actions = new Set(Array.from(counts.keys(), (key) => key.split('|')[1]));`로 교체한다. `VfxLab.ts:579`와 같은 이유로 Cocos 웹 빌드 Babel loose 모드에서 배열 전용 펼치기 변환이 `MapIterator`를 깨뜨리는 사고를 막는다는 WHY 주석을 단다.
- **`game/assets/scripts/logic/FireSchedulerLogic.ts`**
  - **F150 수정 (28행):** `for (const id of [...this._timers.keys()]) {`를 `for (const id of Array.from(this._timers.keys())) {`로 교체한다. 같은 웹 빌드 이터레이터 펼치기 오류를 원천 차단한다.
  - 참고: `for..of` 자체로 `Map`·`Set`을 순회하는 코드(`OrbitLogic`, `StatusVfxOverlay`, `FontProbe`, `I18n`, `PlayerLayerLogic:210·221`)는 Babel의 `_createForOfIteratorHelperLoose`를 통해 웹 빌드에서 정상 동작함이 확인되었다.
- **`game/assets/scripts/components/PlayerLayerSync.ts`**
  - `import type { Facing } from '../logic/FacingLogic';`를 제거하고 `../logic/PlayerLayerLogic`에서 `type Facing`을 함께 가져온다.
  - 클래스 JSDoc의 `PlayerController.update` 방향 갱신 언급을 현재 구조(`PlayerController`의 읽기 전용 상태 조회)에 맞게 갱신한다.
- **`tests/logic/Blender3dGate.test.ts`**
  - 28행 `import type { Facing } from '../../game/assets/scripts/logic/FacingLogic';`를 제거하고 `PlayerLayerLogic`에서 `type Facing`을 가져오도록 수정한다.

---

### 3.3 `CameraController.ts` · `PlayerController.ts` 중앙 고정 슬림화

> **쉬운 풀이:** 카메라와 플레이어에서 이동·추적·벽 충돌·한강 감속 코드를 모두 덜어 내어, 게임 시작부터 끝까지 화면 중앙`(0, 0)`에 고정된 채 마법 시전과 대기 애니메이션만 깔끔하게 돌아가고 카메라가 뷰 크기의 단일 출처 역할을 하도록 바꾼다.

- **`game/assets/scripts/components/CameraController.ts`**
  - `ArenaLogic`·`MapManager`·`Node` import와 `@property(Node) playerNode` 필드를 제거한다.
  - `static instance: CameraController | null = null;` 싱글톤 필드를 추가한다(`code-conventions.md` 싱글톤 선언 규약 준수).
  - `@property orthoHeight: number = 360`, `viewHalfH`, `viewHalfW` getter는 그대로 유지한다. `viewHalfW`는 리사이즈 이벤트에서만 갱신하는 `_aspect` 숫자 캐시에 `orthoHeight`를 곱해 계산하므로 매 프레임 `view.getVisibleSize()`의 `new Size()` 할당을 없앤다.
  - `static isOutOfBounds(x, y, dirX, dirY, margin, defaultHalf): boolean`을 추가해 캐시된 종횡비와 최신 `orthoHeight`로 숫자 경계 판정(`SpawnGeometry.isOutsideViewBounds`)을 수행한다.
  - `onLoad()`: `this._camera = this.getComponent(Camera);`를 검사해 없으면 `console.error('[CameraController] Camera 컴포넌트 없음 — 비활성화합니다. 씬 배선을 확인하세요.')` + `this.enabled = false; return;`. 유효할 때만 `CameraController.instance = this;`를 등록하고, `this._camera.orthoHeight = this.orthoHeight;`를 적용하며, `this.node.setPosition(0, 0, this.node.position.z);`로 중앙에 고정한다. 이어서 `_refreshAspect()`로 초기 종횡비를 채우고 `view`(`canvas-resize`·`design-resolution-changed`) 및 `screen`(`window-resize`·`orientation-change`·`fullscreen-change`) 이벤트를 구독한다.
  - `onDestroy()`: 위 5개 리사이즈 이벤트 구독을 해제하고 `if (CameraController.instance === this) CameraController.instance = null;`로 정리한다.
  - `lateUpdate()`를 제거한다. (`VfxLab` 비교판은 `ctrl.orthoHeight`와 `this._camera.orthoHeight`를 직접 갱신하므로 `viewHalfH`·`viewHalfW`와 발사체 경계까지 일관되게 연동된다.)
- **`game/assets/scripts/components/PlayerController.ts`**
  - 이동·입력·포커스 유실·발밑 충돌·장애물·물 감속 관련 import와 필드·메서드를 전부 제거한다(`input.on/off`, `window`/`game.canvas` blur, `Game.EVENT_HIDE`, `onDestroy`, `update`, `_moveDir`, `_facing`, `_base`, `_halfHeight`, `_moveInput`, `_onKeyDown`, `_onKeyUp`, `_onFocusLost`, `_moveKeyOf`, `_updateMoveDir`, `_updateFacing`, `_move`).
  - `onLoad()`: `this.node.setPosition(0, 0, this.node.position.z);`로 중앙 앵커를 고정한다.
  - `start()`: 기존 `DataManager.instance` 시끄러운 실패(loud-fail) 검증과 `dm.onReady` 콜백(`this.isValid` 가드 + `playerData` 존재 검증 + `this._dataReady = true`)을 유지한다. 이때 77행·88행의 `console.error` 문구("이동을 비활성화합니다"·"이동이 동작하지 않습니다")를 중앙 고정 데이터 준비 실패 문구("[PlayerController] DataManager 없음 — 비활성화합니다. 씬 배선을 확인하세요." · "[PlayerController] 플레이어 데이터 없음 — 대기 재생이 시작되지 않습니다.")로 갱신한다.
  - `PlayerLayerSync` 호환 getter 3종 유지:
    - `get facing(): Facing { return 'front'; }` (`Facing`은 `../logic/PlayerLayerLogic`에서 import)
    - `get isMoving(): boolean { return false; }`
    - `get isTicking(): boolean { const gm = GameManager.instance; return this._dataReady && gm !== null && gm.state === GameState.Playing; }`
  - 주의: 키보드 이동 입력 리스너가 사라지므로 씬 리로드 시 리스너 누수 경로도 함께 사라진다. ESC 일시정지는 `PauseController`가, DEV 복장 전환(T키)은 `PlayerLayerSync`가 독립 구독하므로 영향이 없다.

---

### 3.4 `SpawnGeometry.ts` · `EnemySpawner.ts` 아레나 클리핑 제거

> **쉬운 풀이:** 아레나 벽이 사라졌으므로 적이 화면 밖 네 변 전체에서 균등하게 태어나도록 스폰 계산을 단순화하고, 퇴화 아레나 경고와 `MapManager` 참조를 제거한다.

- **`game/assets/scripts/logic/SpawnGeometry.ts`**
  - `import type { Arena, Vec2 } from './ArenaLogic';` → `import type { Vec2 } from './MovementLogic';`로 교체한다.
  - `SpawnField`를 아레나 없이 단순화한다:
    ```ts
    export interface SpawnField {
      /** 카메라 위치(중앙 고정 시 원점). */
      cam: Vec2;
      /** 카메라 뷰 가로 절반(px) */
      viewHalfW: number;
      /** 카메라 뷰 세로 절반(px) */
      viewHalfH: number;
      /** 스폰 여유(px, 하한 MIN_SPAWN_MARGIN으로 클램프됨) */
      margin: number;
    }
    ```
  - 아레나 전용 로직(`Segment` 클리핑, `isBounded`, `clipSegments`, `spawnPerimeterLength`, `fallbackSpawnPoint`)을 제거한다.
  - `offViewSpawnPoint(field: SpawnField, roll: number): Vec2`:
    - `cam = normPoint(field.cam)`, `m = normMargin(field.margin)`, `hw = normSize(field.viewHalfW) + m`, `hh = normSize(field.viewHalfH) + m`.
    - 네 변 길이: 좌변 `2 * hh`, 우변 `2 * hh`, 하변 `2 * hw`, 상변 `2 * hw`, 총 둘레 `total = 4 * (hw + hh)` (`m >= 40`이므로 항상 `>= 320 > 0`).
    - `t = normRoll(roll) * total`을 네 변에 순차 매핑해 선분 배열을 만들지 않고 O(1)에 균등 샘플링으로 좌표를 돌려준다.
    - 사후조건: 항상 유한 좌표이며 `|p.x - cam.x| >= hw` 또는 `|p.y - cam.y| >= hh`이고, 비퇴화 뷰(`viewHalfW > 0 || viewHalfH > 0`)에서 `hypot(p.x - cam.x, p.y - cam.y) <= engagementRadius(viewHalfW, viewHalfH, margin) < maxSpawnDistance(viewHalfW, viewHalfH, margin)`을 만족한다(`(0, 0)` 퇴화 뷰에서만 두 파생 거리가 같아지며 이때 호출부 `EnemySpawner`는 스폰을 보류한다).
  - `isOutsideViewBounds(x, y, dirX, dirY, viewHalfW, viewHalfH, fallbackW, fallbackH, margin, defaultHalf): boolean`을 추가한다. 숫자 인자만으로 경계를 계산해 객체 할당이 없으며, 경계 바깥에서 뷰 안쪽을 향해 진입 중인 발사체는 유지하고 바깥으로 멀어지거나 정지한 발사체만 회수한다.
  - `engagementRadius`, `maxSpawnDistance`, `clampRecycleDistance`, `canSpawn`, `classifyByDistance`, `MIN_SPAWN_MARGIN` 시그니처와 수식은 유지하고, 파일 상단 주석 및 `maxSpawnDistance`(104~105행)의 아레나 벽 클램프 설명을 중앙 고정 뷰와 유격·돌진 이탈 여유 기준으로 갱신한다.
- **`game/assets/scripts/systems/EnemySpawner.ts`**
  - `ArenaLogic`·`MapManager`·`spawnPerimeterLength` import, `NO_ARENA` 상수, `_warnedDegenerate` 필드, `_warnIfDegenerate()` 메서드를 제거한다.
  - `_spawnEnemy`에서 `radius`와 `arena` 조회를 제거하고 `field: SpawnField = { cam: { x: camPos.x, y: camPos.y }, viewHalfW, viewHalfH, margin: this.spawnMargin }`로 전달한다.
  - `_spawnEnemy`의 JSDoc(246~256행)과 카메라 1프레임 지연 주석(268~270행)에서 아레나 벽 클램프·카메라 이동 언급을 중앙 고정 카메라 기준으로 갱신한다.
  - 실험 판(`isLabStage()`)의 `live` 중심 좌표는 `playerPos`를 `{ x: playerPos.x, y: playerPos.y }`로 직접 전달한다.
- **`tests/logic/SpawnGeometry.test.ts`**
  - `ArenaLogic` import와 아레나 클리핑·구석 캠핑·소형 퇴화 아레나 테스트를 제거하고, 중앙 고정 뷰 사각형 4변 균등 분포·종횡비 변주(16:9·21:9·세로 창)·경계/비유한 입력 가드·파생 거리 3종 불변식·`classifyByDistance`·`canSpawn` 검증으로 갱신한다.

---

### 3.5 `EnemyController.ts` · `Projectile.ts` · `EnemyProjectile.ts` · `DataManager.ts` · `GameTypes.ts`

> **쉬운 풀이:** 적의 장애물 우회 코드, 발사체의 아레나 경계 검사, 데이터 매니저의 서울 맵 로드를 제거해 남은 게임 컴포넌트가 모두 중앙 고정 구조로 일관되게 동작하게 만든다.

- **`game/assets/scripts/components/EnemyController.ts`**
  - `ObstacleLogic`·`MapManager` import와 `_resolveObstacles()`, `_steerAround()` 메서드를 제거한다.
  - 이동 메서드 4곳(`_moveZigzag`, `_moveKite`, `_moveLunge`, `_followPlayer`)에서 `_steerAround`·`_resolveObstacles` 호출을 제거하고 산출된 방향과 `step`을 `this.node.setPosition(myPos.x + dir.x * step, myPos.y + dir.y * step, myPos.z)`로 바로 적용한다.
  - `_followPlayer`의 `dir.lengthSqr() < 1` 정지 가드, `_moveLunge`의 `LungeState.Lunge` 속도 분기, 근접 휘두르기(`_isMeleeStriking`·`_holdAtMeleeRange`), 제어(CC) 틱과 틴트 로직은 그대로 유지한다.
- **`game/assets/scripts/components/Projectile.ts` · `EnemyProjectile.ts`**
  - `ArenaLogic`(`isOutsideArena`)과 `MapManager` import를 제거하고 `CameraController`를 import한다.
  - 상수 `const OUT_OF_BOUNDS_MARGIN = 200;` 및 기본 한계 `const DEFAULT_OUT_OF_BOUNDS_HALF = 800;`을 둔다.
  - `onLoad()`와 경계 캐시 필드(`_outOfBounds*`)는 두지 않는다.
  - `_checkOutOfBounds()`: 매 프레임 `CameraController.isOutOfBounds(pos.x, pos.y, this._direction.x, this._direction.y, OUT_OF_BOUNDS_MARGIN, DEFAULT_OUT_OF_BOUNDS_HALF)`를 호출해 경계 바깥으로 이탈한 경우에만 `this._despawn()`을 호출한다.
    - 1순위: `CameraController.instance`의 캐시된 종횡비와 최신 `orthoHeight`로 유도한 `viewHalfW + 200`·`viewHalfH + 200`을 사용한다(비행 중 창 리사이즈와 `VfxLab` 비교판 `orthoHeight` 확대가 즉시 반영되며 매 프레임 객체 할당 없음).
    - 2순위(폴백): `CameraController.instance`가 없거나 뷰 크기가 0 이하이면 `view.getVisibleSize()`의 절반 + 200, 그마저 비정상이면 `DEFAULT_OUT_OF_BOUNDS_HALF`(800)를 사용한다.
    - 방향 조건: 좁은 세로 창 등에서 경계 바깥에서 발사되어 뷰 안쪽을 향해 진입 중인 탄은 유지하고 바깥으로 멀어지거나 정지한 탄만 회수한다.
  - 참고: `enemies.json`의 원거리 적 사거리는 최대 520px(`mulgwisin`), 16:9 화면 반폭은 640px·반높이는 360px이며, 기본 한계는 `±840 × ±560`이라 모든 화면 내 교전과 스폰 경계(±740×±460) 바깥까지 충분한 여유를 가진다.
- **`game/assets/scripts/systems/DataManager.ts`**
  - `IMapData` import, `_mapData` 필드, `mapData` getter, `Promise.all`의 `this._load<IMapData>('data/maps/seoul')` 항목을 제거한다.
  - 나머지 6개 JSON(`player`, `spells`, `enemies`, `spawn-table`, `cards`, `experience`) 병렬 로드와 `_resolveLab()` 경로는 그대로 유지한다.
- **`game/assets/scripts/data/GameTypes.ts`**
  - 소비처가 완전히 사라진 `IWaterRegion`과 `IMapData` 인터페이스를 제거한다.
  - `IPlayerBaseData`의 `collisionRadius`·`hurtboxHalfWidth` JSDoc을 현재 실사용에 맞게 갱신한다(`collisionRadius`는 궤도 마법 링 파묻힘 방지 바닥값으로 `SpellCaster`가 소비, `speed`는 이동 절단 뒤 `P-2b`·`P-3a` 전까지 호환 유지).

---

### 3.6 정본·백로그·깨진 앵커 동기화

> **쉬운 풀이:** 코드에서 이동·장애물·맵 매니저를 없앤 만큼 개발 정본과 백로그도 현재 상태에 맞추고, 절 제목 변경으로 깨지는 과거 문서 앵커 2곳은 파일 링크와 절 번호로 이어 시점 기록 문맥을 보존한다.

1. **`docs/development/spec/game-combat.md` (`wf canon-done` 등록):**
   - `§2` 제목을 `## 2. 이동 충돌 — 플레이어 중앙 고정, 적 원형 유지`로 갱신하고, 본문에서 플레이어 이동·발밑 충돌·`MapManager.obstacles`·`resolveMoveAtFootprint`·`steerAroundObstacles` 명세를 현재 중앙 고정 규칙(플레이어 이동 충돌 없음, 적 진영 이동·접촉 판정은 기존 `collisionRadius` 원 유지)으로 교체한다.
   - `§3`에서 삭제된 `PlayerController._halfHeight` 발치 오프셋 문단을 제거하고, 표의 `collisionRadius` 행은 삭제하지 않고 현재 용도(`캐릭터 기준 반지름 — 궤도 마법 링 바닥값`)로 정확히 갱신한다.
   - 최하단 `## 기각된 대안`에 `- **플레이어 이동·발밑 충돌·장애물 우회** (2026-12-18 반전) — 중앙 고정형 마법 디펜스 피벗으로 이동과 아레나 장애물 제거`를 추가한다.
   - `§2` 제목 변경으로 깨지는 과거 앵커 2곳(`docs/development/sessions/2026-07-23-player-hitbox-plan.md:30`, `docs/qa/adr-retire-cleanup-review-issues.md:32`)은 `#2-이동-충돌은-플레이어도-원이다` 앵커 부분만 제거해 파일 경로 링크 + `§2`(`[`../spec/game-combat.md`](../spec/game-combat.md) §2`, `[`game-combat.md`](../development/spec/game-combat.md) §2`)로 정리한다. 이렇게 하면 `adr-retire-cleanup-review-issues.md:32`의 괄호 안 당시 제목 인용과 충돌하지 않으면서 `wf check-links`가 초록을 유지한다([`docs-references.md`](../spec/docs-references.md) §9·§10).
2. **`docs/development/spec/code-conventions.md` (`wf canon-done` 등록):**
   - 233행 싱글톤 소비 예시 표에서 `MapManager`만 제거해 `GameManager`·`SpellCaster`·`PlayerController` 세 개로 정리한다(싱글톤 비소비 컴포넌트인 `CameraController`는 넣지 않는다).
3. **`docs/design/spec/art-asset-spec.md` · `docs/design/spec/art-direction.md` (`wf canon-done` 등록):**
   - `art-asset-spec.md` §3.1·§3.3 및 미결 목록에서 삭제된 발치 이동 충돌 오프셋 설명과 `F64` 행을 제거하고, `collisionRadius` 런타임 판정 용도 정본으로 `game-combat.md` §2~§3을 가리키도록 맞춘다.
   - `art-direction.md` §7·부록 A에서 삭제된 건물 충돌(≤300px)·한강 감속 제작 지침을 제거하고 중앙 고정 전투 규칙(`game-combat.md` §2)에 맞춰 갱신한다.
4. **`docs/development/backlog-implement.md` · `docs/development/backlog-implement-archive.md` · `docs/development/next-up.md` (`pr-ready` 단계에서 수행):**
   - 사용자 검증과 `PR 승인` 뒤 `pr-ready` 단계에서 `F150`을 `backlog-implement.md`에서 `backlog-implement-archive.md`로 이관하고, `next-up.md`의 `P-2a` 항목을 대기열에서 정리한다.

---

## 4. `main.scene` 및 에셋 에디터 정리 절차 (`user-verification`)

Cocos 씬 파일과 `.meta` 파일은 에이전트가 직접 편집하지 않으므로, 구현 커밋과 자동 검증 완료 뒤 `user-verification` 단계에서 사용자가 Cocos Creator 3.8 에디터에서 아래 순서로 처리한다.

1. `feat/p2a-arena-cut` 브랜치 상태에서 Cocos Creator 에디터로 `game/` 프로젝트를 연다. (삭제된 스크립트 3종의 컴포넌트가 붙어 있던 4곳에서 일시적으로 `Missing Script`가 표시되는 것은 정상이다.)
2. `main.scene`을 열고 Hierarchy에서 아래 상위 노드 3개를 삭제한다:
   - `Canvas > RegionOverlay` (`RegionRenderer` 부착 노드)
   - `Canvas > Obstacles` (`Box_N1`~`Box_S4` 및 `CircleObstacle` 부착 `Dome_1`·`Dome_2` 포함 10개 자식 일괄)
   - `MapManager` (루트 노드, `MapManager` 컴포넌트 부착)
3. `Canvas > Camera` 노드의 `CameraController` 인스펙터에 `orthoHeight = 360`이 유지되고 오류가 없는지 확인한다.
4. Assets 패널에서 빈 폴더 `assets/resources/data/maps`를 삭제한다(`maps.meta`까지 에디터가 함께 정리하도록 한다).
5. `main.scene`을 저장(`Ctrl+S`)하고 에디터 Assets 패널 갱신 후 콘솔을 비운 뒤 씬을 다시 열거나 프리뷰를 실행해 **`Missing Script` 경고 0건**을 확인한다.
6. 인게임 수동 확인:
   - 플레이어가 중앙`(0, 0)`에서 정면 대기(`idle`) 애니메이션을 재생하며 WASD/화살표 입력에 움직이지 않는지 확인한다.
   - 적이 화면 밖 네 방향에서 정상 스폰되어 장애물 없이 중앙 플레이어를 향해 이동·공격하고, 자동 마법 발사체가 명중 및 화면 밖 소멸하는지 확인한다(원거리 처치 XP가 50px 밖에서 멈춰 있는 것은 `P-2c` 자석 비행 전 의도된 과도기 동작이다).
   - 대상 커밋으로 Cocos Creator에서 생성한 **웹 빌드(`Build` 산출물)**의 일반 게임 화면을 열어 콘솔에 `TypeError: e.split is not a function` 없이 `PlayerLayerSync`가 정상 초기화되고 캐릭터 층 4개가 겹침 순서대로 표시되는지 확인한다(F150은 웹 빌드 트랜스파일에서만 재현되므로 브라우저 프리뷰 단독 확인은 완료로 인정하지 않는다).
   - 일시정지(ESC)·사망/결과 화면 전환·실험실(`?lab=compare`, `?lab=font`)이 회귀 없이 열리는지 확인한다.
7. `PR 승인` 뒤 `approve-pr` 실행 전에 `pnpm wf check-meta`와 `git status` · `git ls-files 'game/assets/**/*.meta'`로 삭제 대상 고아 `.meta` 11개(스크립트 9 + `seoul.json.meta` + `maps.meta`)가 전부 삭제되었음을 확인한 뒤 `main.scene` 및 `.meta` 정리분을 커밋·푸시한다.

---

## 5. 테스트 및 검증 전략

### 5.1 `qa-setup` 필수 산출물

- **QA 문서:** `docs/qa/p2a-arena-cut-test.md`를 작성한다(`game/**` 변경이 있어 `pnpm wf ready-impl`이 이 파일을 필수로 요구하며, `verification`에서 자동 검증 절 완료 여부를 `DocsHygiene.test.ts`가 검사한다).
- **RED → GREEN 신규 테스트:** `tests/logic/P2aArenaCut.test.ts`에 아래 3묶음의 실패 테스트(RED)를 먼저 작성하고 `pnpm wf ready-impl`을 통과시킨다.
  1. **F150 정적 가드 (`game/assets/scripts/**/*.ts` 전수 AST 검사):**
     - `typescript` AST(`ts.createSourceFile`)로 `game/assets/scripts/` 아래 모든 `.ts` 파일의 `SpreadElement` 피연산자를 검사해 줄바꿈 `.keys()/.values()/.entries()` 호출과 `new Set<...>() / new Map<...>()` 제네릭 생성자 펼치기가 0건임을 단언한다(배열을 반환하는 `Object.keys/values/entries`는 허용, 지역 변수 타입 추론 없이 담긴 비배열 이터레이터는 AST 단일 파일 검사의 한계로 주석에 명시).
     - 초기 구현 전에는 `PlayerLayerLogic.ts:194`와 `FireSchedulerLogic.ts:28` 2건이 잡혀 RED가 확정되며, `Array.from` 교체 후 GREEN이 된다.
  2. **F150 수정 대상 동작 회귀 검증:**
     - `PlayerLayerLogic.validateLayers`: 정상 세트 통과, 층별 누락, 방향별 누락, 누락 방향 채움(`facings` 인자) 모두 기존과 동일하게 동작함을 확인한다.
     - `FireSchedulerLogic.tick`: 로드아웃에서 제거된 마법의 타이머가 정리되고 재추가 시 즉시 발사 가능함을 확인한다.
  3. **P-2a 절단·동적 경계 계약 검증:**
     - `PlayerLayerLogic`이 `Facing` 타입을 직접 내보내고 `stackOrder`가 4방향 모두 유효한 순서를 돌려준다.
     - `SpawnGeometry.offViewSpawnPoint`가 `arena`·`radius`·`player` 필드 없는 새 `SpawnField`로 동작하며, 모든 `roll`에서 뷰 밖 4변 위에 유한 좌표를 반환한다.
     - `SpawnGeometry.isOutsideViewBounds`의 비행 중 창 리사이즈(`360→640`), 폴백, 세로 창(`viewHalfW=162`) 진입 탄 유지·반대편 이탈 회수·정지/바깥 회수 계약을 검증하고, `Projectile.ts`·`EnemyProjectile.ts` 양쪽에 `_outOfBounds*` 캐시 필드가 없고 `update() → _checkOutOfBounds() → CameraController.isOutOfBounds()` 호출 사슬이 유지됨을 AST로 단언한다.

### 5.2 기존 테스트 갱신 및 전체 회귀

- 삭제(6): `BuildingCollision.test.ts`, `CircleObstacle.test.ts`, `HanRiverHazard.test.ts`, `InputFocusReset.test.ts`, `MapArena.test.ts`, `Player4dir.test.ts`
- 갱신(2): `tests/logic/SpawnGeometry.test.ts`, `tests/logic/Blender3dGate.test.ts`
- 전체 검증: `pnpm wf verify` (TypeScript 전체 타입 검사 + Biome 린트 + Vitest 전체 테스트 + 문서 링크·정본·백로그 가드 전부 초록 확인)

---

## 6. 위험 요소와 경계 시나리오

| 위험 | 원인·증상 | 대응 |
|---|---|---|
| `main.scene` `Missing Script` 잔류 | 삭제된 컴포넌트 3종(`MapManager`·`RegionRenderer`·`CircleObstacle`)을 씬에서 빼지 않으면 런타임 경고 발생 | `user-verification` 체크리스트에 3개 상위 노드(`RegionOverlay`·`Obstacles`·`MapManager`) 삭제 및 콘솔 0건 확인 강제 |
| 고아 `.meta` 및 `maps.meta` 잔류 | `pnpm wf check-meta`는 누락만 검사하고 고아 `.meta`를 못 잡으며, 빈 `maps/` 폴더가 남으면 `maps.meta`도 남음 | 에디터에서 빈 `resources/data/maps` 폴더 삭제 후 `PR 승인` 전 `git ls-files 'game/assets/**/*.meta'`로 11개 고아 `.meta` 0건 직접 대조 |
| 창 리사이즈·비교판(`orthoHeight` 확대)·세로 창 진입 탄 조기 소멸 | `view.getVisibleSize()` 1회 캐시나 발사 시점 캐시는 비행 중 리사이즈·확대를 따라가지 못하고, 절대값만 비교하면 세로 창 경계 밖 적 탄이 첫 프레임에 회수됨 | `CameraController`에 리사이즈 이벤트 기반 종횡비 캐시를 두고 `Projectile`·`EnemyProjectile`이 매 프레임 `CameraController.isOutOfBounds`로 진행 방향 포함 무할당 판정 |
| `player.json.collisionRadius` 오삭제로 궤도 마법 회귀 | `SpellCaster.ts:424`가 궤도(`Orbit`) 링 바닥값에 `collisionRadius`를 실사용 중 | `player.json`·`IPlayerBaseData` 필드 유지 및 `game-combat.md` §3에 현재 용도 정확히 기록 |
| `game-combat.md` §2 제목 변경으로 인한 깨진 앵커 | 과거 세션·QA 문서 2곳이 구 앵커 `#2-이동-충돌은-플레이어도-원이다`를 링크함 | 두 문서의 앵커만 제거해 파일 링크 + `§2`로 정리해 시점 기록 문맥 보존과 `pnpm wf check-links` 통과를 동시에 확보 |

---

## 7. 독립 코드 리뷰어 선택

이번 슬라이스는 게임 스크립트 10개 수정, 16개 파일 삭제, 순수 스폰 기하 변경, 웹 빌드 호환성 수정(`F150`), 개발 정본 2종 갱신이 결합된 중대형 절단 작업이다. 구현과 다른 모델의 시각으로 누락된 참조·경계 조건·문서 정합성을 점검하기 위해 **GPT(`codex exec`)**를 1차 독립 코드 리뷰어로 권장한다(할당량 부족 또는 비정상 종료 시 `ops-skill-routing.md` 절차에 따라 `gemini`로 자동 폴백).

- **권장:** `gpt` (`pnpm wf set-reviewer gpt`)
- **대안:** `gemini` (`pnpm wf set-reviewer gemini`)
- **확정값:** `gpt` (2026-12-18 사용자 선택 — 1~3차 리뷰 수행 후 4차 재리뷰 중 `codex exec` 사용량 한도 도달로 `gemini` 독립 서브에이전트 자동 폴백, `Ready to merge: Yes` 확정)
