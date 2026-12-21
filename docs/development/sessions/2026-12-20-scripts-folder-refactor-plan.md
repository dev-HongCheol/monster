# 게임 스크립트 폴더 구조 세분화 리팩토링 계획 (`F172a`)

- **날짜:** 2026-12-20
- **브랜치:** `feat/scripts-folder-refactor`
- **상태:** 완료 (2026-12-21, PR #142)
- **대상 항목:** `F172a` (`F172` 2분할 1차 — `game/assets/scripts/` 도메인별 하위 폴더 세분화, 실험실 1차 폴더 격리, `P-2a` 잔여 고아 `.meta` 9개 정리) · 후속 `F172b`(`tests-folder-refactor`, `F127` 흡수) 분리
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md) · [`spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md) · [`spec/code-i18n.md`](../spec/code-i18n.md) · [`design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`design/spec/art-direction.md`](../../design/spec/art-direction.md) · [`planning/design-roadmap.md`](../../planning/design-roadmap.md) — `game/assets/scripts/` 하위 도메인 세분화 규칙, 기존 `.meta` 무수정 짝 이동 및 동반 삭제 절차, 이동 대상 스크립트 경로 참조를 갱신한다
- **독립 코드 리뷰어:** 미정 (권장: `gpt` — 대규모 파일 이동·Cocos `.meta` 보존·정본 6종 동기화 교차 검증. 사용자 선택 후 `pnpm wf set-reviewer` 기록)

---

## 1. 문제와 목표

### 1.1 해결하려는 문제

현재 `game/assets/scripts/` 아래에는 63개의 TypeScript 파일이 다섯 계층 폴더(`logic/` 30개 · `components/` 17개 · `systems/` 8개 · `ui/` 7개 · `data/` 1개)에 평면 배치되어 있다. 이 구조에서 세 가지 문제가 누적되었다.

첫째, `logic/`(30개)과 `components/`(17개)에 마법·적·전투 공용·플레이어·UI·실험실 파일이 한 폴더에 섞여 있어 필요한 파일을 찾는 비용이 크다. 바로 다음 단계인 `P-3a`부터 세이브·성장·도감·보스·유물 순수 코어 7~10종 이상이 추가되므로, 지금 구조를 정리하지 않으면 `logic/` 한 폴더에 40개 넘는 파일이 쌓인다.

둘째, 실험실 코드(`FrameStatsLogic`, `MeasureScheduleLogic`, `UiFontProbeLogic`, `VfxRecipeLogic`, `FontProbe`, `LabFontLoader`, `LabVfxSink`, `NodeFactoryPool`, `StatusVfxOverlay`, `VfxCompareBoard`, `VfxFactory`, `VfxLab`)가 본편 전투 파일과 같은 폴더에 뒤섞여 있다. `components/`의 경우 전체 17개 파일 가운데 8개가 실험실 관련 파일이라 본편 컴포넌트 파악을 방해한다.

셋째, `P-2a`에서 이동·아레나·장애물·한강 스크립트 9개를 삭제할 때 대응하는 `.ts.meta` 9개(`CircleObstacle.ts.meta`, `RegionRenderer.ts.meta`, `ArenaLogic.ts.meta`, `FacingLogic.ts.meta`, `FootprintLogic.ts.meta`, `MoveInputLogic.ts.meta`, `ObstacleLogic.ts.meta`, `RegionLogic.ts.meta`, `MapManager.ts.meta`)가 삭제되지 않고 Git에 추적된 채 남아 있다. 기존 `.ts` 삭제 시 `.ts.meta`를 함께 정리하는 규칙이 정본에 없고 자동 가드도 없어 같은 누락이 재발할 수 있다.

### 1.2 성공 기준

1. `game/assets/scripts/logic/`(31개)과 `game/assets/scripts/components/`(16개) 루트 직계에 `.ts` 파일이 0건이고, 모든 파일이 도메인별 1단계 하위 폴더에 정리된다.
2. 이동하는 47개 파일의 `.ts.meta`가 내용 변경 없이 짝 이동되어 모든 스크립트 UUID가 100% 유지되고, Cocos Creator 3.8 에디터에서 3개 씬(`main.scene`·`menu.scene`·`result.scene`)과 9개 프리팹을 열었을 때 `Missing Script` 경고가 0건이다.
3. `P-2a` 잔여 고아 `.meta` 9개가 제거되고, 자동 가드 테스트가 루트 직계 `.ts` 유입·`logic/`의 `cc` import·고아 `.meta` 발생을 영구 차단한다.
4. 런타임 게임 동작과 데이터 스키마는 변경하지 않으며(`import` 경로 갱신과 정본·테스트 동기화만 수행), 전체 타입 검사(`game/tsconfig.json` + `tsconfig.tests.json`)·Vitest·Biome·문서 링크 검사가 모두 통과한다.

### 1.3 범위 밖 (비목표) 및 분할 경계

- **`F172b` (`tests-folder-refactor`, `F127` 흡수) 분리:** `tests/` 영역별 세분화(`tests/docs/`, `tests/game/<도메인>/`), `tests/helpers/` 정리, `.claude/workflow.mjs` 재귀 탐색·`check-links` 경로 변경은 `CSO_PATHS`에 해당해 `/cso` 보안 점검 축이 다르다. 본 슬라이스는 `game/assets/scripts/` 구조와 `.meta` 보존에 집중하고, `F172b`는 `pr-ready`에서 [`next-up.md`](../next-up.md) `§0` 연속 후속으로 등록해 바로 이어서 진행한다.
- **`F153` 호출부 결합 해체 제외:** 실험실 파일의 폴더 격리(`logic/lab/`·`components/lab/`)까지만 본 슬라이스에 포함한다. `SpellCaster`·`DataManager`·`HudController`가 실험실 코드를 직접 호출하는 결합 해체(단일 진입점 전환)와 최상위 `scripts/lab/` 승격 여부는 런타임 동작 변경이 크므로 [`backlog-implement.md`](../backlog-implement.md)의 `F153` 잔여 항목으로 유지한다.
- **`F174` 구 XP·카드 명칭 개명 제외:** `XPItem.prefab`·`XPItemController`·`ExperienceManager`·`DeckManager`의 클래스(`@ccclass`)·파일·프리팹 개명은 씬·프리팹 직렬화 수정이 동반되므로 별도 후속으로 유지한다.
- **시점 기록·구 기획 문서 소급 수정 금지:** [`docs-references.md`](../spec/docs-references.md) §9·§13에 따라 과거 세션 문서(`docs/development/sessions/`), 과거 QA 문서(`docs/qa/`), 그리고 `P-3a`/`P-3c`에서 본문을 교체할 예정인 피벗 전환 배너 부착 구 기획 문서(`docs/planning/enemy-system.md`)는 이번 슬라이스에서 수정하지 않는다.

---

## 2. 설계 검토와 대안 비교

### 2.1 폴더 구조 대안 비교

| 대안 | 장점 | 기각 또는 채택 근거 |
|---|---|---|
| **안 A: 미구현 (평면 구조 유지)** | 이동 작업과 에디터 왕복이 없음 | **기각.** `P-3a` 이후 `logic/`에 40개 넘는 파일이 쌓이고 실험실 파일과 본편 파일의 혼재가 악화된다. |
| **안 B: 최상위 기능별(Feature-first) 전면 전환** (`scripts/spell/`, `scripts/enemy/`, `scripts/lab/`) | 한 기능의 로직과 컴포넌트가 같은 폴더에 모임 | **기각.** `tsconfig.tests.json`이 `game/assets/scripts/logic/**/*.ts`와 `data/**/*.ts`로 Cocos 비의존 타입 검사 경계를 잡고 있어, 계층을 해체하면 `tsconfig.tests.json` 수정(`CSO_PATHS` 발동으로 `/cso` 추가)과 파일별 예외 관리가 필요해진다. 또한 [`code-conventions.md`](../spec/code-conventions.md)의 "`logic/`은 `cc` import 없는 순수 TypeScript" 경계가 디렉터리 트리에서 즉시 드러나지 않는다. |
| **안 C: 기존 5계층 유지 + 비대한 `logic/`·`components/` 하위 도메인 세분화 (채택)** | `tsconfig.tests.json` 수정 0줄, `/cso` 비대상, 순수 로직 경계 100% 보존, `logic/`·`components/`·향후 `tests/game/` 도메인 어휘 1:1 통일 | **채택.** 현재 파일이 적은 `data/`(1개)·`systems/`(8개)·`ui/`(7개)는 평면 유지하고, 파일이 밀집된 `logic/`(31개)과 `components/`(16개)만 공통 도메인 어휘로 세분화한다. |

### 2.2 경계 결정 사항

1. **`NodeFactoryPool.ts`의 `logic/lab/` 승격:** `NodeFactoryPool.ts`는 현재 `components/`에 있으나 `cc` import와 `@ccclass`가 모두 없고 `ObjectPoolLogic`만 의존하며 `tests/logic/MagicEffectGate.test.ts`에서 직접 테스트한다. 소비처도 실험실 컴포넌트(`LabVfxSink`·`StatusVfxOverlay`)뿐이다. 이 파일을 `logic/lab/NodeFactoryPool.ts`로 옮기면 `logic/` 31개 전부가 `cc` import 0건 순수 TypeScript가 되고 `tsconfig.tests.json`의 직접 검사 범위에 들어가며, `components/` 16개 전부도 `cc` 의존 노드 컴포넌트·엔진 헬퍼로 100% 정렬된다.
2. **`systems/LabRuntime.ts`의 `systems/` 유지:** `LabRuntime.ts`는 `cc` import가 없으나 모듈 전역 가변 런타임 상태(`mode`·`vfxOff`·`targetAlive`·`hudControl`)를 보관하고 프로덕션 시스템·컴포넌트·UI 10곳에서 싱글톤처럼 참조한다. 순수 로직(`logic/`)이 아니라 전역 런타임 상태이므로 `systems/`에 유지하고 `F153` 디커플링 시점에 재평가한다.
3. **`logic/enemy/SpawnGeometry.ts` 경계 메모:** `components/shared/CameraController.ts`가 `SpawnGeometry.ts`의 `isOutsideViewBounds`를 호출한다. 본 슬라이스는 파일 분할 없는 순수 이동이므로 `SpawnGeometry`를 `MovementLogic`·`SpawnDirectorLogic`과 함께 `logic/enemy/`에 두고, 향후 `P-3c` 보스전 카메라 오프셋 확장 시 필요하면 뷰 경계 유틸을 `logic/combat/`으로 분리하는 것을 검토한다.
4. **`components/combat/XPItemController.ts`와 미래 `P-3a`~`P-3e` 확장 규칙:** `combat/` 도메인은 "전투 공용 기하·충돌 판정·상태이상·드랍 수확"을 수용하며, `components/combat/XPItemController.ts`는 `logic/combat/SpCrystalLogic.ts`와 1:1 대칭을 이룬다(추후 `P-3c` 보스 약점 오브젝트 등 전투 오브젝트 컴포넌트 추가 자리). 아울러 `P-3a`의 세이브·보스·유물·성장·도감처럼 새 도메인이 필요할 때 기존 테스트를 깨지 않고 확장할 수 있도록, 가드 테스트는 고정 화이트리스트 대신 소문자 영숫자 도메인명(`/^[a-z][a-z0-9-]*$/`)과 1단계 깊이 제한을 검증한다.

### 2.3 독립 설계 리뷰 반영 사항

계획 작성 전 읽기 전용 서브에이전트로 저장소 실물과 워크플로 훅·게이트를 교차 점검한 결과, 다음 핵심 보완점을 설계에 반영했다.

- **Critical 해소 — 영구 테스트에서 "모든 `.ts`의 형제 `.ts.meta` 존재" 단언 제외:** [`implementation.md`](../workflow/implementation.md)와 편집 잠금 훅(`gate-scripts.mjs`)은 구현 중 신규 `.ts`의 `.meta` 생성을 금지하며, `.meta` 누락 검사는 `user-verification`에서 에디터가 `.meta`를 생성한 직후 `approve-pr`(`listMissingAssetMeta`)가 단일 진실로 수행한다. 영구 Vitest에 파일 `.ts.meta` 존재 단언을 넣으면 다음 슬라이스(`P-3a`)에서 신규 `.ts` 추가 시 `start-verification`이 실패하고 AI가 `.meta`를 만들 수도 없는 워크플로 데드락이 발생하므로, 영구 테스트에서는 고아 `.meta` 0건만 단언하고 이번 슬라이스의 짝 이동 무결성은 `git diff --summary -M`과 `pnpm wf check-meta`로 확인한다.
- **Important 반영 — 정본 6종 동기화 및 `ops-cocos-assets.md` 이동·삭제 규칙 보강:** [`code-conventions.md`](../spec/code-conventions.md) 외에 현역 정본 4종(`code-i18n.md`, `art-asset-spec.md`, `art-direction.md`, `design-roadmap.md`)에 이동 파일의 옛 경로가 직접 적혀 있음을 확인해 함께 갱신한다. 또한 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md)에 기존 에셋 이동 시 에디터 종료 후 `.meta` 무수정 짝 이동(`git mv`), 삭제 시 참조 0건 확인 후 동반 삭제(`git rm`) 규칙을 명문화한다.
- **Important 반영 — `P2bCardLevelupCut.test.ts` 삭제 파일 부재 가드 강화:** 기존 직계 경로 존재 확인만으로는 하위 폴더로의 재유입을 놓치므로, `collectTsFiles(SCRIPTS_ROOT)`의 파일명(basename) 기준 부재 검사로 보강한다.

---

## 3. 구현 상세 사양

### 3.1 `game/assets/scripts/` 63개 파일 최종 배치표

> **쉬운 풀이:** 63개 게임 스크립트의 기능과 동작은 한 줄도 바꾸지 않고, 파일이 빽빽하게 쌓여 있던 `logic/`과 `components/` 안만 마법·적·전투 공용·플레이어·UI·공용 기반·실험실 하위 폴더로 깔끔하게 정리한다.

#### 평면 유지 계층 (16개 — 위치 무변경, 11개 `import` 경로만 갱신)

| 폴더 | 파일 (총 16개) | `import` 경로 갱신 대상 (11개) |
|---|---|---|
| `data/` (1) | `GameTypes.ts` | `GameTypes.ts` |
| `systems/` (8) | `DataManager.ts`, `DeckManager.ts`, `EnemySpawner.ts`, `ExperienceManager.ts`, `GameManager.ts`, `I18n.ts`, `LabRuntime.ts`, `WaveManager.ts` | `WaveManager.ts` 제외 7개 |
| `ui/` (7) | `DeathSequence.ts`, `HudController.ts`, `LocalizedLabel.ts`, `MainMenuController.ts`, `PauseController.ts`, `ResultController.ts`, `Theme.ts` | `HudController.ts`, `PauseController.ts`, `ResultController.ts` 3개 |

#### `logic/` 하위 7개 도메인 (31개 — 기존 `logic/` 30개 + `components/NodeFactoryPool.ts` 1개, 전원 `cc` import 0건)

| 하위 폴더 | 이동 파일 (총 31개) | 수용 기준 |
|---|---|---|
| `logic/spell/` (8) | `DebugEnhancementSeed.ts`, `EnhancementLogic.ts`, `ExplosionLogic.ts`, `FireSchedulerLogic.ts`, `LoadoutLogic.ts`, `OrbitLogic.ts`, `SpellPatternLogic.ts`, `SpellVisual.ts` | 마법 발사 패턴·로드아웃·스케줄·폭발·오브·강화·분류색 순수 로직 |
| `logic/enemy/` (5) | `EnemyAttackLogic.ts`, `EnemyVisualLogic.ts`, `MovementLogic.ts`, `SpawnDirectorLogic.ts`, `SpawnGeometry.ts` | 적 이동·공격·연출·스폰 디렉터·스폰 기하 순수 로직 |
| `logic/combat/` (5) | `FireGeometry.ts`, `HitboxLogic.ts`, `SpatialGrid.ts`, `SpCrystalLogic.ts`, `StatusEffectLogic.ts` | 마법과 적이 공유하는 탄막 기하·충돌 판정·공간 분할·상태이상·SP 결정 드랍 수확 로직 |
| `logic/player/` (2) | `PlayerDamageLogic.ts`, `PlayerLayerLogic.ts` | 플레이어 피격·무적·방어력 및 층별 스프라이트 애니메이션 순수 로직 |
| `logic/ui/` (4) | `HudFormatLogic.ts`, `PauseMenuLogic.ts`, `ResultStatsLogic.ts`, `SpellIconRowLogic.ts` | HUD·일시정지·결과 화면 포매팅과 상태 전이 순수 로직 |
| `logic/shared/` (2) | `I18nLogic.ts`, `ObjectPoolLogic.ts` | 특정 게임 도메인에 종속되지 않는 다국어·객체 풀 공용 기반 |
| `logic/lab/` (5) | `FrameStatsLogic.ts`, `MeasureScheduleLogic.ts`, `NodeFactoryPool.ts`, `UiFontProbeLogic.ts`, `VfxRecipeLogic.ts` | 이펙트·폰트 실험실 전용 순수 로직 및 비-`cc` 제네릭 팩토리 풀 |

#### `components/` 하위 6개 도메인 (16개 — 기존 `components/` 17개 중 `NodeFactoryPool.ts` 제외, 전원 `cc` 의존)

| 하위 폴더 | 이동 파일 (총 16개) | 수용 기준 |
|---|---|---|
| `components/spell/` (2) | `Projectile.ts`, `SpellCaster.ts` | 마법 시전·플레이어 발사체 컴포넌트 |
| `components/enemy/` (2) | `EnemyController.ts`, `EnemyProjectile.ts` | 적 개체·적 투사체 컴포넌트 |
| `components/combat/` (1) | `XPItemController.ts` | 전투 중 드랍·오브젝트 컴포넌트 (`logic/combat/`과 대칭) |
| `components/player/` (2) | `PlayerController.ts`, `PlayerLayerSync.ts` | 플레이어 앵커·층별 스프라이트 동기화 컴포넌트 |
| `components/shared/` (2) | `CameraController.ts`, `PoolManager.ts` | 전 도메인 공용 카메라·프리팹 풀 컴포넌트/헬퍼 |
| `components/lab/` (7) | `FontProbe.ts`, `LabFontLoader.ts`, `LabVfxSink.ts`, `StatusVfxOverlay.ts`, `VfxCompareBoard.ts`, `VfxFactory.ts`, `VfxLab.ts` | 이펙트·폰트 실험실 전용 컴포넌트 및 엔진 팩토리/로더 |

### 3.2 Cocos `.meta` 보존 이동 · 고아 `.meta` 삭제 · 2단계 커밋 절차

> **쉬운 풀이:** Cocos 에디터를 닫은 상태에서 코드 파일과 짝인 `.meta` 파일을 그대로 함께 옮겨 씬 연결(UUID)을 지키고, 과거 절단 때 남은 빈 `.meta` 9개를 치운 뒤, 이동 커밋과 경로 수정 커밋을 나눠 리뷰하기 쉽게 만든다.

1. **사전 확인:** `implementation` 파일 이동 시작 전에 Cocos Creator 에디터가 종료된 상태임을 확인한다(열린 상태에서 외부 이동 시 Cocos 파일 워처가 삭제·신규 임포트로 오인해 새 UUID를 발급하거나 import 자동 치환이 충돌할 수 있다).
2. **커밋 1 — 순수 이동 및 고아 `.meta` 정리 (파일 내용 변경 0줄):**
   - 13개 신규 하위 폴더(`logic/` 7개 · `components/` 6개)를 생성한다. **이 13개 폴더의 `<폴더>.meta`는 절대 AI가 생성하지 않는다.**
   - 47개 이동 대상 파일의 `.ts`와 `.ts.meta`를 1:1 짝지어 `git mv`로 이동한다(94개 이동, `.ts.meta` 1바이트도 수정하지 않음).
   - 씬·프리팹·에셋 전체에서 전체 UUID와 압축 UUID 앞 5자 모두 참조 0건임을 확인한 `P-2a` 잔여 고아 `.meta` 9개를 `git rm`으로 삭제한다.
     - `game/assets/scripts/components/CircleObstacle.ts.meta`
     - `game/assets/scripts/components/RegionRenderer.ts.meta`
     - `game/assets/scripts/logic/ArenaLogic.ts.meta`
     - `game/assets/scripts/logic/FacingLogic.ts.meta`
     - `game/assets/scripts/logic/FootprintLogic.ts.meta`
     - `game/assets/scripts/logic/MoveInputLogic.ts.meta`
     - `game/assets/scripts/logic/ObstacleLogic.ts.meta`
     - `game/assets/scripts/logic/RegionLogic.ts.meta`
     - `game/assets/scripts/systems/MapManager.ts.meta`
   - 이 시점에 순수 이동·삭제 커밋을 분리 기록해 `git diff --summary -M`에서 94개 rename 100% 보존과 `git log --follow` 추적성을 확보한다.
3. **커밋 2 — `import` 경로 · 테스트 · 정본 동기화:**
   - 게임 스크립트 58개(이동 47개 중 상대 경로가 변하는 파일 + 평면 유지 11개)의 `import` 경로를 새 위치에 맞게 갱신한다.
   - 기존 `tests/logic/*.test.ts` 35개의 `import` 경로와 AST 경로 리터럴 4곳(`P2aArenaCut.test.ts`의 `Projectile.ts`·`EnemyProjectile.ts`, `P2bCardLevelupCut.test.ts`의 `HudFormatLogic.ts`·`FontProbe.ts`)을 갱신하고, `P2bCardLevelupCut.test.ts`의 삭제 스크립트 부재 검사를 `collectTsFiles(SCRIPTS_ROOT)`의 파일명(basename) 기준으로 강화한다.
   - `biome check --write`로 import 정렬과 포맷을 맞춘다.
4. **`user-verification` 및 `PR승인` 턴의 신규 폴더 `.meta` 커밋:**
   - 사용자가 Cocos Creator 3.8 에디터에서 `game/` 프로젝트를 열면 13개 신규 하위 폴더의 `.meta`가 자동 생성된다.
   - `git status`에서 untracked 파일이 정확히 13개 신규 폴더 `.meta`뿐이고 기존 `.ts.meta` 63개에 수정(`M`)이 0건임을 확인한다.
   - 사용자가 `PR승인`을 입력하면 `approve-pr` 실행 전에 13개 신규 폴더 `.meta`를 단독 `git add` → `git commit` → `git push`로 올린다(13개 경로 모두 `human-gates-agy.mjs`의 `ASSET_META_PATH_RE`·미추적 조건·64토큰 상한을 충족한다).

### 3.3 신규 가드 테스트 사양 (`tests/logic/ScriptsFolderRefactor.test.ts`)

> **쉬운 풀이:** 앞으로 새 코드를 추가할 때도 `logic/`·`components/` 루트에 파일이 다시 어지럽게 쌓이거나, 순수 로직에 엔진 코드(`cc`)가 섞이거나, 빈 `.meta` 파일이 남는 일을 자동으로 막는 검사 3종을 추가한다.

`tests/logic/ScriptsFolderRefactor.test.ts`는 `WorkflowDiet.test.ts`의 프로세스 모듈 금지 가드를 지켜 순수 `node:fs`·`node:path`·`typescript`만 사용하며, 아래 3개 불변식을 `qa-setup`에서 RED 테스트로 먼저 작성한다.

1. **도메인 하위 폴더 구조 가드:**
   - `game/assets/scripts/logic/`와 `game/assets/scripts/components/`의 루트 직계에 `.ts` 파일이 0건이다(`.ts` 확장자만 집계해 `user-verification` 이후 에디터가 생성하는 폴더 `.meta`를 오탐하지 않는다).
   - 두 계층 아래 모든 하위 폴더 이름은 `/^[a-z][a-z0-9-]*$/` 규칙을 따르며 비어 있지 않고(최소 1개 이상의 `.ts` 보유), 하위 폴더 안에 중첩 서브디렉터리(2단계 이상 깊이)를 두지 않는다.
   - 현재 확정된 도메인 폴더(`logic/` 7개 · `components/` 6개)가 모두 존재한다.
2. **`logic/` 순수성 가드 (`cc` 모듈 import 차단, AST 기반):**
   - `game/assets/scripts/logic/**/*.ts` 전체를 `typescript` AST로 파싱해 `ImportDeclaration`, `ExportDeclaration`(모듈 지정자가 있는 re-export), 동적 `import(...)`, `require(...)`의 모듈 지정자가 `'cc'`이거나 `'cc/'`로 시작하는 사례가 0건임을 단언한다.
   - 검출기 자체의 회귀 단위 테스트(주석·문자열 리터럴 무시, `import`/`export`/`import()` 차단)를 함께 둔다.
3. **고아 `.meta` 0건 가드:**
   - `game/assets/scripts/` 아래 모든 `*.meta` 파일을 재귀 수집해, 각 경로에서 끝 5자(`.meta`)를 제거한 대상이 디스크에 파일 또는 디렉터리로 존재하는지(`fs.existsSync`) 검사하여 고아 `.meta`가 0건임을 단언한다.
   - *(주의: 신규 `.ts`나 신규 폴더의 `.meta` 누락 여부는 워크플로 데드락을 막기 위해 이 테스트에서 검사하지 않고 `pnpm wf approve-pr`의 `listMissingAssetMeta`에 위임한다.)*

### 3.4 정본 6종 동기화 계획 (`wf canon-done`)

> **쉬운 풀이:** 코드가 새 폴더로 이사한 만큼, 개발·디자인·기획 정본 6개에 적힌 폴더 구조 안내, `.meta` 이동·삭제 규칙, 옛 파일 경로 표기를 모두 현재 위치에 맞게 한 번에 맞춘다.

1. [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md) (`## 폴더 구조`):
   - 기존 5계층 표를 `logic/` 7개 도메인·`components/` 6개 도메인 구조로 갱신하고, `components/` 정의를 "Node에 붙는 컴포넌트 및 `cc` 의존 노드/렌더러 헬퍼"로 현실화한다.
   - 새 도메인 폴더 추가 기준(소문자 영숫자 `/^[a-z][a-z0-9-]*$/`, 깊이 1단계, 계층 간 도메인명 대칭 유지)을 명시한다.
   - 최하단 `## 기각된 대안`에 최상위 기능별(Feature-first) 전면 전환 기각 사유를 한 줄 추가한다.
2. [`docs/development/spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md):
   - 기존 에셋 이동 시 Cocos 에디터 종료 후 `.meta` 내용 무수정 짝 이동(`git mv`), 기존 에셋 삭제 시 씬·프리팹·에셋 참조 0건(압축 UUID 포함) 확인 후 동반 삭제(`git rm`) 규칙을 추가한다.
3. [`docs/development/spec/code-i18n.md`](../spec/code-i18n.md): `logic/I18nLogic.ts` → `logic/shared/I18nLogic.ts` (3곳).
4. [`docs/design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md): `logic/UiFontProbeLogic.ts` → `logic/lab/UiFontProbeLogic.ts` (1곳).
5. [`docs/design/spec/art-direction.md`](../../design/spec/art-direction.md): `logic/SpellVisual.ts` → `logic/spell/SpellVisual.ts` (1곳).
6. [`docs/planning/design-roadmap.md`](../../planning/design-roadmap.md): `logic/SpellVisual.ts` → `logic/spell/SpellVisual.ts`, `logic/I18nLogic.ts` → `logic/shared/I18nLogic.ts` (5곳).

*(참고: `pr-ready` 상태 확정 시 [`next-up.md`](../next-up.md)에서 `F172` 행을 닫고 `F172b`(`tests-folder-refactor`)를 `§0` 연속 후속으로 등재하며 — 2,048B 상한과 중복 ID 0건 준수 — [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 `F172a` 완료를 기록하고 [`backlog-implement.md`](../backlog-implement.md)의 `F153` 요약에 1차 폴더 격리 완료 및 호출부 결합 해체 잔여 상태를 갱신한다.)*

---

## 4. 검증 계획

### 4.1 자동 검증 (`verification`)
- `pnpm wf verify`:
  - `tsc --project game/tsconfig.json --noEmit` (전체 게임 타입 검사 — 모든 63개 TS 상대 import 검증)
  - `tsc --project tsconfig.tests.json --noEmit` (`logic/**/*.ts` 31개 + `data/**/*.ts` + `tests/**/*.ts` 비-Cocos 타입 검사)
  - `vitest run` (신규 `ScriptsFolderRefactor.test.ts` + 갱신 35개 포함 전체 테스트 통과)
  - `biome check` (포맷·린트·import 정렬)
- `pnpm wf check-links`: 정본 6종과 세션·QA 문서 링크·앵커 깨짐 0건 확인.
- `git diff --summary -M <merge-base> HEAD`: 47개 `.ts` + 47개 `.ts.meta` rename 보존 및 고아 `.meta` 9개 삭제 확인.
- `/cso`: `CSO_PATHS` 해당 파일 수정이 없으므로 해당 없음 (`applicableGates` 판정 확인).

### 4.2 수동 인게임·에디터 검증 (`docs/qa/scripts-folder-refactor-test.md`)
`game/**` 변경이 포함되므로 QA 문서를 작성해 아래 항목을 Cocos Creator 3.8 에디터와 브라우저 실행에서 확인한다.
- [ ] 에디터 오픈 직후 `git status`에서 untracked 파일이 13개 신규 하위 폴더 `.meta`뿐이고, 기존 63개 `.ts.meta`의 수정(`M`)이 0건이다(UUID 무변조 확인).
- [ ] Cocos 에디터 콘솔에서 `Missing Script` 및 스크립트 컴파일 경고가 0건이다.
- [ ] `menu.scene` → `main.scene` → 전투·SP 결정 수확·일시정지·사망/종료 → `result.scene` 3씬 전이와 컴포넌트 바인딩이 정상 동작한다.
- [ ] `?lab=compare` URL 진입 시 `components/lab/`·`logic/lab/` 모듈이 오류 없이 비교판을 띄운다.
- [ ] `PR승인` 턴에 13개 신규 폴더 `.meta` 커밋·푸시 후 `pnpm wf approve-pr`(`check-meta` + `full` 타입 검사) 통과 확인.
