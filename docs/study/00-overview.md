# 00. 프로젝트 전체 지도 (`00-overview.md`)

> 문서 연결: 이전 `README.md`(폴더 성격·읽는 순서) → 현재 문서(`00-overview.md`: 전체 지도·구현 현황·건너뛸 폴더) → 다음 `01-end-to-end-flow.md`(전투 1사이클 끝까지 추적).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치; 진행 중 미머지 참조: `feat/f186a1-save-core-defense@e1c9efb`)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 이 프로젝트는 무엇인가

**Monster**는 Cocos Creator `3.8.8` + TypeScript `5.8.2`로 만드는 탑다운 2D 액션 게임이다. 현재 저장소는 **큰 피벗의 과도기**에 있다.

- **구 v0.1 (보존됨):** 이동·아레나·장애물·한강 물 구역·인게임 레벨업 카드 선택이 있는 뱀서라이크(`backup/v0.1-monster` 브랜치 / `v0.1-backup` 태그).
- **현재 피벗 목표 (MVP 진행 중):** **중앙 고정형 마법 디펜스 & 증분형 파밍 로그라이트**.
  - 플레이어는 화면 중앙 `(0, 0)`에 고정되어 자동 시전으로 한국 귀신·요괴를 처치한다.
  - 적 처치 시 **SP 결정**이 떨어지고 자석 비행으로 수확한다.
  - 정산 뒤 로비 3탭(`[마법 서재]` · `[본체 강화]` · `[요괴 도감]`)에서 SP로 성장·빌드·출현 구간을 재설계한다.
  - `X-10` 구간 요괴를 단일 라운드 내 `100`마리 처치하면 좌우 대결 구도의 **30초 보스전**(`imugi`, 이무기)이 열리고, 격파 시 보스 전용 드랍(장비·유물·마법책)을 획득한다.

> **주의 — `README.md`와 실제 코드의 괴리:** 저장소 루트 `README.md`에는 아직 구 v0.1 표현(`DeckManager.ts`, `MapManager.ts`, 한강 물 구역, 건물 충돌, 레벨업 카드 등)이 남아 있다. 실제 코드(`game/assets/scripts/`)에서는 이동·아레나·카드 레벨업이 이미 절단되었으므로, 학습과 개발 판단은 항상 **실제 코드와 최신 피벗 정본(`docs/planning/pivot-roadmap.md`, `mvp-combat-economy.md`, `mvp-rewards-save.md`)**을 기준으로 한다.

---

## 2. 큰 흐름도 (현재 `main` 런타임 + 피벗 목표 구조)

```mermaid
flowchart TD
  subgraph Scenes["Cocos Creator 씬 (game/assets/scenes/)"]
    Menu["menu.scene (MainMenuController)"]
    Main["main.scene (전투 루프)"]
    Result["result.scene (ResultController)"]
  end

  subgraph Systems["시스템 싱글톤 (scripts/systems/)"]
    DM["DataManager (JSON 4종 병렬 로드)"]
    GM["GameManager (상태 · HP · 타이머 · SpatialGrid)"]
    WM["WaveManager (웨이브 타이머)"]
    ES["EnemySpawner (스폰 · 회수 · 풀)"]
    SPM["SpDropManager (SP 결정 풀 · 80개 병합)"]
    GSP["GrowthStatProvider (강화 배율 · DEV 시드)"]
    I18N["I18n (ko/en 카탈로그)"]
  end

  subgraph Comp["컴포넌트 (scripts/components/)"]
    PC["PlayerController (0,0 고정)"]
    PLS["PlayerLayerSync (3D 구운 층 아틀라스)"]
    SC["SpellCaster (자동 시전 · 풀)"]
    PR["Projectile (발사체 · 폭발/CC)"]
    EC["EnemyController (이동 · 공격 · 사망)"]
    SP["SpCrystalController (자석 비행)"]
    CAM["CameraController (orthoHeight=360)"]
  end

  subgraph Pure["순수 로직 (scripts/logic/, cc 비의존)"]
    Logic["combat · enemy · player · spell · ui · shared"]
  end

  subgraph Lab["실험실 (LabPort 경유 격리)"]
    Vfx["VfxLab · VfxCompareBoard · FontProbe"]
  end

  Menu -->|"director.loadScene('main')"| Main
  Main --> DM
  DM -->|"onReady"| GM
  DM -->|"onReady"| PC
  DM -->|"onReady"| SC
  DM -->|"onReady"| SPM
  GM --> WM
  ES --> EC
  SC --> PR
  EC -->|"사망 시"| SPM
  SPM --> SP
  GM -->|"사망 / 타이머 0 → _snapshotResult"| Result
  Result -->|"재시도 / 메뉴"| Menu
  Comp --> Pure
  Systems --> Pure
  Main -.->|"NOOP 또는 URL 파라미터 등록"| Lab
```

---

## 3. 현재 상태 매트릭스: 구현됨 vs 설계 확정(미구현) vs 구 v0.1 절단

| 영역 | 상태 | 실제 위치 / 근거 |
|---|---|---|
| 플레이어 중앙 `(0, 0)` 고정 · 정면 시선 | **구현됨** | `game/assets/scripts/components/player/PlayerController.ts` |
| 3D 층별 아틀라스 재생(몸·상의·지팡이·방패) | **구현됨** | `PlayerLayerSync.ts`, `PlayerLayerLogic.ts`, `tools/blender/` |
| JSON 4종 로드 (`player`, `spells`, `enemies`, `spawn-table`) | **구현됨** | `DataManager.ts`, `game/assets/resources/data/*.json` |
| 현행 마법 5종 (`fireball`, `ice_missile`, `lightning_bolt`, `frost_nova`, `inferno`) | **구현됨** | `spells.json`, `SpellCaster.ts`, `SpellPatternLogic.ts`, `OrbitLogic.ts` |
| 적 12종 AI(추격·지그재그·돌진·유격·발사체·부채꼴) | **구현됨** | `enemies.json`, `EnemyController.ts`, `MovementLogic.ts`, `EnemyAttackLogic.ts` |
| 공간 그리드(`SpatialGrid`) · 노드 풀(`PoolManager`) | **구현됨** | `SpatialGrid.ts`, `ObjectPoolLogic.ts`, `PoolManager.ts` |
| 플레이어 AABB hurtbox · 0.5초 무적 창(틱당 max) | **구현됨** | `HitboxLogic.ts`, `PlayerDamageLogic.ts`, `GameManager.ts` |
| SP 결정 자석 수확 · 활성 80개 상한 고액 병합 · 라운드 끝 일괄 회수 | **구현됨** | `SpCrystalLogic.ts`, `SpCrystalController.ts`, `SpDropManager.ts` |
| 일반 라운드 타이머 (`player.json` `roundDurationSec: 600`) | **구현됨** | `GameManager.ts`, `player.json` |
| 경량 다국어 (`ko.json`, `en.json`) | **구현됨** | `I18n.ts`, `I18nLogic.ts`, `LocalizedLabel.ts` |
| 실험실 포트 (`LabPort`) · VFX/폰트 프로브 | **구현됨** | `LabPort.ts`, `components/lab/`, `logic/lab/` |
| AI 개발 워크플로 상태 머신 · 테스트 4영역 | **구현됨** | `.claude/`, `.agents/`, `tests/{game,docs,tools,workflow}/` |
| `SaveDataV1` 계약 · `SaveLogic.ts` · `applyDefense` | **미머지 구현** | `main`에는 미포함; `feat/f186a1-save-core-defense@e1c9efb`에 존재 |
| `StorageAdapter` (스토리지 예외 폴백·손상 백업) | **미구현** | 후속 `F186a2` (정본: `docs/planning/mvp-rewards-save.md` §4.2) |
| 1~4서클 16종 마법 · 가변 잔가지 · 신규 5패턴 · 보조 4종 | **미구현** | 후속 `F186b`·`F191` (정본: `docs/planning/mvp-combat-economy.md` §2~§3) |
| 캘린더 윈도우 도감 · `zone-tracks.json` · `bosses.json` · 이무기 보스전 | **미구현** | 후속 `F186c`·`F189` |
| `items.json` · 20칸 통합 인벤토리 · 보상 화면 정리 · 로비 3탭 UI | **미구현** | 후속 `F186d`·`F188`·`F190` |
| v0.1 이동 · 아레나 장애물 · 한강 물 구역 · `DeckManager` · 카드 레벨업 | **절단 완료** | `p2a-arena-cut`, `p2b-card-levelup-cut`, `p2c-sp-crystal-timer`, `f174a/b` |

---

## 4. 최상위 디렉터리 지도

| 경로 | 역할 | 읽는 비중 |
|---|---|---|
| `game/assets/scripts/` | 게임 TypeScript 소스 전체 (`data`, `logic`, `systems`, `components`, `ui`) | **최우선** |
| `game/assets/resources/` | 런타임 동적 로드 자산 (`data/*.json`, `i18n/*.json`, 실험실용 `fonts/`) | **최우선** |
| `game/assets/scenes/` | 씬 3개 (`menu.scene`, `main.scene`, `result.scene`) | 참고(에디터 확인) |
| `game/assets/prefabs/` | 프리팹 9개 (`Bullet`, `Enemy`, `EnemyBullet`, VFX 3종, `SpCrystal`, UI 2종) | 참고(에디터 확인) |
| `game/assets/art/player/` | 플레이어 3D 구운 층 아틀라스 PNG | 아트 작업 시 |
| `tests/` | Vitest 단위 테스트 (`game/`, `docs/`, `tools/`, `workflow/`) | **높음**(실행 가능한 명세) |
| `docs/planning/` | 피벗 로드맵·MVP 전투/보상/세이브 정본 | **높음** |
| `docs/design/spec/` | 아트 디렉션·에셋 규격 정본 | 아트/UI 작업 시 |
| `docs/development/spec/` | 코드·판정·i18n·빌드·환경·`.meta`·문서 규약 정본 | **높음** |
| `docs/development/next-up.md` | 활성 작업 대기열(최우선 확인) | **높음** |
| `tools/` | 3D 굽기(`blender/`), 2D 후처리(`art/`), UI 비교판/폰트 서브셋(`ui/`), 무캐시 서버(`web/`) | 도구 작업 시 |
| `.claude/`, `.agents/` | 워크플로 CLI(`workflow.mjs`), 편집 잠금 훅(`gate-scripts.mjs`), 검증 스크립트 | 워크플로 이해 시 |

---

## 5. 지금 안 봐도 되는 폴더 (건너뛰기 목록)

| 경로 | 건너뛰어도 되는 이유 |
|---|---|
| `node_modules/` | 외부 패키지 설치본 |
| `game/library/`, `game/temp/`, `game/profiles/`, `game/build/`, `game/.creator/` | Cocos Creator 자동 생성 캐시 및 빌드 산출물 |
| `cloud-storage/` | 외부 동기화 바이너리 안내용 폴더 (실제 바이너리는 `.gitignore`) |
| `snapshots/` | 빈 스냅샷 폴더 |
| `docs/etc/` | 프로젝트 규칙상 참조가 금지된 미정리 초안 폴더 |
| `docs/temp/` | 임시 핸드오프·감사 브리프·이관 메모 (정본 아님) |
| `docs/qa/` | 각 슬라이스 시점별 테스트·리뷰 기록 (현재 명세는 코드·정본 기준) |
| `docs/development/sessions/` | 시점별 의사결정 기록 (「왜」가 궁금할 때만 개별 검색) |
| `docs/development/backlog*.md` | 보관 백로그 3종 (전체 흐름 파악 시 불필요, `next-up.md` 우선) |
| `tools/blender/__pycache__/`, `tools/ui/__pycache__/` | Python 바이트코드 캐시 |
| `LICENSES/`, `.husky/`, `.vscode/`, `.gstack/` | 라이선스 원문·로컬 에디터/보조 도구 설정 |

---

## 6. 설계 이유와 경계 조건 요약 (4축 미리보기)

- **왜 이렇게 설계했나:** 엔진 비의존 순수 로직(`scripts/logic/`)을 분리해 Cocos 에디터를 켜지 않고도 `vitest`로 규칙을 빠르게 검증한다. 상세 대안 비교는 `03-architecture-and-why.md`.
- **자주 터지는 지점:** 비동기 `resources.load` 완료 뒤 파괴된 씬 컴포넌트에 콜백이 발화하는 문제, `localStorage` 차단·손상, 풀 반환 직후 그리드에 남은 적 후보 재사용 등. 상세는 `04-failure-and-recovery.md`.
