# 10. Cocos Creator 3.8.8 라이프사이클과 경계 (`10-cocos-lifecycle-and-boundaries.md`)

> 문서 연결: 이전 `09-data-and-code-walkthrough.md`(데이터 변신과 스니펫) → 현재 문서(`10-cocos-lifecycle-and-boundaries.md`: Cocos 3.8.8 라이프사이클·경계·함정) → 다음 `11-combat-and-spell-engine.md`(마법·전투 엔진 심화).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 이 프로젝트에서 쓰는 Cocos 3.8.8 라이프사이클 순서

```mermaid
flowchart LR
  OL["onLoad() — 싱글톤 등록 · 필수 @property 검증 · PoolManager 생성"]
  ST["start() — 다른 싱글톤 참조 · DataManager.onReady 등록"]
  UP["update(dt) — 매 프레임 게임 루프 (GameState.Playing 가드)"]
  OD["onDestroy() — 싱글톤 null 해제 · 전역 이벤트 off · 대기 콜백 비우기"]

  OL --> ST --> UP --> OD
```

| 단계 | 이 프로젝트의 실제 사용 규칙 | 대표 예시 |
|---|---|---|
| `onLoad()` | 자기 `static instance = this` 등록, 컴포넌트 캐시(`getComponent`), `PoolManager` 생성, 리사이즈/키보드 리스너 등록 | `DataManager`, `GameManager`, `CameraController`, `EnemySpawner`, `PauseController` |
| `start()` | **다른 컴포넌트의 `onLoad()`가 끝난 뒤** 안전하게 `DataManager.instance` 등을 읽어 `onReady()` 등록 | `GameManager`, `SpellCaster`, `SpDropManager`, `PlayerController`, `GrowthStatProvider` |
| `update(dt)` | `if (gm.state !== GameState.Playing) return;` 또는 하향 주입된 `if (!this._isPlaying?.()) return;` 가드 아래 이동/쿨다운/충돌/UI 갱신 | `GameManager`, `SpellCaster`, `Projectile`, `EnemySpawner`, `WaveManager`·`SpCrystalController`(콜백) |
| `@executionOrder(100)` | UI가 게임 로직 뒤에 실행되어 같은 프레임 최신 HP/SP/타이머를 읽도록 보장 | `HudController` |
| `onDestroy()` | 자기 자신일 때만 `Class.instance = null`, 전역 리스너(`input.off`, `view.off`, `screen.off`) 해제, 콜백 목록 초기화 | `DataManager`, `CameraController`, `PauseController`, `HudController` |

---

## 2. `assets/resources/` · `resources.load()` · 프리팹/풀 규칙

1. **`resources/`는 동적 로드 전용:** `resources.load()`로 경로 지정해 읽는 JSON(`data/*.json`, `i18n/*.json`)과 실험실 동적 폰트(`fonts/*.ttf`)만 둔다. 경로는 `resources` 기준 상대 경로에서 **확장자를 제외**한다(예: `'data/player'`, `'data/debug-enhancements'`).
2. **씬·프리팹 직접 참조 자산은 밖에 둔다:** 씬/프리팹 `@property`로 연결된 스프라이트나 프리팹은 빌드 시 자동 번들링된다. `resources/`에 불필요하게 넣으면 `config.json`이 비대해지고 미사용 자산 제거·JSON 병합 최적화가 방해된다.
3. **프리팹 재사용(`PoolManager`):** `destroy()` 대신 `active = false`로 숨겨 보관하고, `parent`의 자식으로 유지한 채 재사용한다. 재사용 시 위치·플래그(`_despawned`, `_absorbed`, `_ageSec`)를 `init()`에서 매번 전부 덮어써야 한다.

---

## 3. 입력 · 물리/판정 · 렌더링 · UI 경계

| 영역 | 실제 담당 | 통신 방식 / 경계 |
|---|---|---|
| **입력** | `PauseController`(전역 `input.on(KEY_DOWN)`), `MainMenuController`/`ResultController`(버튼 `CLICK`) | 중앙 고정형이라 이동 입력 없음. `PauseController`는 `GameManager.enterPause()/resumePause()`만 호출하고, 다른 시스템은 `GameState.Paused` 가드로 자동 프리즈 |
| **물리 / 판정** | **Cocos 물리 엔진을 쓰지 않는다.** 전부 `scripts/logic/` 순수 수학으로 직접 계산 | `SpatialGrid`(원-원 1차), `circleIntersectsBox`(원-AABB 플레이어 피격), `coneHitsTarget`(적 근접 부채꼴) |
| **렌더링** | `PlayerLayerSync`(3D 구운 층 아틀라스 4자식 Sprite), `EnemyController`(Sprite + 틴트/플래시/Graphics 마커), `CameraController`(`orthoHeight = 360` 고정) | 로직이 직접 노드를 조작하지 않고 좌표/상태만 돌려주면 컴포넌트가 `Sprite`/`node.setPosition`/`setScale`에 반영 |
| **UI** | `HudController`, `PauseController`, `ResultController`, `MainMenuController`, `LocalizedLabel`, `Theme` | 씬 전환 시 매니저가 파괴되므로 `ResultController`는 `GameResult` 전역 스냅샷만 읽고, `HudController`는 `executionOrder(100)`으로 게임 상태를 단방향 조회 |

---

## 4. `.meta` 파일 소유권 규칙 (`docs/development/spec/ops-cocos-assets.md`)

- **절대 규칙:** `game/assets/` 아래의 `.meta` 파일은 **Cocos Creator 에디터만 생성**한다. AI는 `.meta`를 직접 만들거나 수정하지 못하도록 `.claude/hooks/gate-scripts.mjs`와 `.agents/hooks/gate-scripts-agy.mjs`가 모든 단계에서 상시 차단한다.
- **이유:** 씬·프리팹은 파일 경로가 아니라 `.meta`의 **UUID**로 참조하며, 이미지 크기·오프셋·테두리 설정도 에디터 임포트가 채운다.
- **자산 이동/삭제 시:**
  - 이동: 에디터를 종료한 상태에서 원본과 `.meta`를 함께 `git mv`.
  - 삭제: 전체 UUID·압축 UUID 참조가 0건인지 확인 후 원본과 `.meta`를 함께 `git rm`.
- **검증 게이트:** `pnpm wf approve-pr`과 `pnpm wf check-meta`가 추적된 자산의 `.meta` 누락을 검사한다.

---

## 5. 자주 헷갈리는 Cocos 3.8.8 함정

1. **비활성 노드의 `onLoad` 미실행:** 모달 컨트롤러를 모달 자체에 붙이면 이벤트 리스너가 안 붙는다(`PauseController`는 항상 활성 부모 `PauseRoot`에 부착).
2. **`onDestroy()`에서 자식 버튼 `off` 금지:** 씬 파괴(teardown) 중 이미 파괴된 버튼 노드의 `.node`는 `null`이 되어 크래시한다. 전역 `input`/`view`/`screen` 리스너만 수동 해제한다.
3. **`private #field` 금지:** Cocos `@property` 데코레이터와 충돌할 수 있으므로 `_field` 언더스코어 규칙을 사용한다.
4. **Babel loose 모드 `[...map.keys()]` 깨짐:** Cocos 웹 빌드 변환에서 이터러블 스프레드가 배열 전용으로 낮아질 수 있어 `Array.from()`을 쓴다.
5. **`view.getVisibleSize()` 매 프레임 할당:** 호출마다 `new Size()`를 반환하므로 리사이즈 이벤트에서만 종횡비를 캐시한다(`CameraController`).
6. **`game/tsconfig.json`과 `lib`:** Cocos 기본 `tsconfig.cocos.json`은 ES2015 기준이라 `game/tsconfig.json`에 `"lib": ["ES2017", "DOM", "DOM.Iterable"]`을 명시해야 `Object.entries`/`padStart`가 통과한다.
7. **COCOS 4 비이전 영역:** 3.8 LTS의 `@ccclass`/`@property` 컴포넌트 계층은 COCOS 4(ECS · PinK IDE)로 그대로 이전되지 않는다. 반면 `scripts/logic/` 순수 TypeScript는 엔진과 무관하게 재사용 가능하다.
8. **배열 `@property` 타입에 JS 원시 생성자 금지:** `@property({ type: [String] })`처럼 `String`·`Number`·`Boolean`을 넘기면 Cocos Creator 3.8이 내부적으로 내장 타입으로 바꾸며 매번 경고를 출력한다. 대신 `CCString`·`CCFloat`·`CCInteger`·`CCBoolean`을 쓰며(`LocalizedLabel.ts`의 `[CCString]`), `tests/game/shared/ScriptsStructureGuard.test.ts`의 전역 AST 가드가 재발을 차단한다.
