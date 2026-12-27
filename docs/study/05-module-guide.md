# 05. 전체 호출 트리와 핵심 코드 독해 지도 (`05-module-guide.md`)

> 문서 연결: 이전 `04-failure-and-recovery.md`(실패·예외·경계 조건) → 현재 문서(`05-module-guide.md`: 호출 트리·진입점·독해 순서) → 다음 `06-commands-and-env.md`(실행 환경·명령어·주의사항).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. `game/assets/scripts/` 전체 호출 트리

```mermaid
flowchart LR
  subgraph Data["data/"]
    GT["GameTypes.ts"]
  end

  subgraph Logic["logic/ (cc 비의존 순수 로직)"]
    LC["combat/ (FireGeometry, HitboxLogic, SpatialGrid, SpCrystalLogic, StatusEffectLogic)"]
    LE["enemy/ (EnemyAttackLogic, EnemyVisualLogic, MovementLogic, SpawnDirectorLogic, SpawnGeometry)"]
    LP["player/ (PlayerDamageLogic, PlayerLayerLogic)"]
    LS["spell/ (DebugEnhancementSeed, EnhancementLogic, ExplosionLogic, FireSchedulerLogic, LoadoutLogic, OrbitLogic, SpellPatternLogic, SpellVisual)"]
    LU["ui/ (HudFormatLogic, PauseMenuLogic, ResultStatsLogic, SpellIconRowLogic)"]
    LSH["shared/ (I18nLogic, LabPort, ObjectPoolLogic)"]
    LL["lab/ (FrameStatsLogic, LabRuntime, MeasureScheduleLogic, NodeFactoryPool, UiFontProbeLogic, VfxRecipeLogic)"]
  end

  subgraph Sys["systems/"]
    DM["DataManager"]
    GM["GameManager"]
    WM["WaveManager"]
    ES["EnemySpawner"]
    SPM["SpDropManager"]
    GSP["GrowthStatProvider"]
    I18N["I18n"]
  end

  subgraph Comp["components/"]
    PC["player/PlayerController"]
    PLS["player/PlayerLayerSync"]
    SC["spell/SpellCaster"]
    PR["spell/Projectile"]
    EC["enemy/EnemyController"]
    EP["enemy/EnemyProjectile"]
    SP["combat/SpCrystalController"]
    CAM["shared/CameraController"]
    POOL["shared/PoolManager"]
    LAB["lab/ (VfxLab, VfxCompareBoard, VfxFactory, LabBootstrap, LabVfxSink, LabFontLoader, FontProbe, StatusVfxOverlay)"]
  end

  subgraph UI["ui/"]
    MM["MainMenuController"]
    HUD["HudController"]
    PAUSE["PauseController"]
    RES["ResultController"]
    DS["DeathSequence"]
    LLB["LocalizedLabel"]
    TH["Theme"]
  end

  MM --> GM
  GM --> DM & WM & SPM & GSP & DS & LP & LC & LSH
  ES --> GM & WM & DM & CAM & POOL & EC & EP & LE & LSH
  SC --> GM & DM & GSP & POOL & PR & LS & LC & LSH
  PR --> GM & CAM & LC & LS
  EC --> GM & DM & SPM & LE & LC & LSH
  SPM --> DM & POOL & SP & LC
  SP --> GM & LC
  PC --> DM & GM & LP
  PLS --> PC & LP
  HUD --> GM & WM & DM & SPM & SC & I18N & LU & TH & LSH
  PAUSE --> GM & I18N & LU
  RES --> I18N & LU
  POOL --> LSH
  LAB -.->|"registerLabBridge"| LSH
```

> 참고: `logic/shared/SaveLogic.ts`는 `main`(`1af3dc5`)에는 없고 미머지 브랜치 `feat/f186a1-save-core-defense@e1c9efb`에 존재한다.

---

## 2. 핵심 진입점 심볼 표

| 궁금한 질문 | 먼저 열 파일 | 핵심 심볼 |
|---|---|---|
| 게임 상태·HP·타이머·공간 그리드는 어디 있나 | `game/assets/scripts/systems/GameManager.ts` | `onLoad`, `_onDataReady`, `update`, `queryEnemiesInRadius`, `collectTargetsInRadius`, `damagePlayer`, `damagePlayerContact`, `_snapshotResult`, `enterPause`, `resumePause` |
| JSON 데이터는 누가 어떻게 읽나 | `game/assets/scripts/systems/DataManager.ts` | `_loadAll`, `onReady`, `getSpell`, `getEnemy` |
| 플레이어는 왜 안 움직이나 | `game/assets/scripts/components/player/PlayerController.ts` | `onLoad`, `facing`, `isMoving`, `isTicking` |
| 마법 자동 시전과 쿨다운은 어디서 도나 | `game/assets/scripts/components/spell/SpellCaster.ts` | `update`, `_buildExplosion`, `_buildStatusEffect`, `_advanceOrbits` |
| 발사체 이동·충돌·폭발은 어디서 처리하나 | `game/assets/scripts/components/spell/Projectile.ts` | `init`, `update`, `_checkEnemyHit`, `_despawn` |
| 적 스폰 위치·상한·재활용은 어디서 결정하나 | `game/assets/scripts/systems/EnemySpawner.ts` | `update`, `_sweepEnemies`, `_fireEnemyProjectile` |
| 적 AI·피격·사망·SP 드랍은 어디 있나 | `game/assets/scripts/components/enemy/EnemyController.ts` | `takeDamage`, `_startDeath`, `spawnId`, `FireProjectileFn` |
| SP 결정 병합과 라운드 누적은 어디 있나 | `game/assets/scripts/systems/SpDropManager.ts` | `spawnSpCrystal`, `collectRemainingSp`, `_absorb`, `_pruneActiveCrystals` |
| SP 결정 자석 물리 공식은 어디 있나 | `game/assets/scripts/logic/combat/SpCrystalLogic.ts` | `MAX_ACTIVE_SP_CRYSTALS`, `shouldSpawnSpCrystal`, `stepSpCrystal`, `selectSpMergeTarget`, `resolveSpCrystalVisual` |
| 플레이어 피격 무적 창·방어력 공식은 어디 있나 | `game/assets/scripts/logic/player/PlayerDamageLogic.ts` | `accumulateDamage`, `tickDamage`, `contactDamagePerTick` *(+ `f186a1`: `applyDefense`)* |
| 공용 타입·enum은 어디 있나 | `game/assets/scripts/data/GameTypes.ts` | `GameState`, `SpellCategory`, `SpellPattern`, `UpgradeOption`, `IPlayerBaseData`, `ISpellData`, `IEnemyData` |
| 실험실(VFX/폰트)은 본편과 어떻게 연결되나 | `game/assets/scripts/logic/shared/LabPort.ts` | `ILabBridge`, `NOOP_LAB_BRIDGE`, `getLabBridge`, `registerLabBridge` |
| HUD·일시정지·결과 화면은 어디 있나 | `game/assets/scripts/ui/` | `HudController`, `PauseController`, `ResultController`, `MainMenuController`, `DeathSequence` |

---

## 3. 추천 파일 읽기 순서 (코드 독해 로드맵)

### 1단계 — 뼈대 잡기 (작은 파일, ~20분)
1. `game/assets/scripts/data/GameTypes.ts` (타입과 enum 전체 감각)
2. `game/assets/scripts/systems/DataManager.ts` (130줄 — 데이터 로딩 시작)
3. `game/assets/scripts/systems/WaveManager.ts` (60줄 — 가장 단순한 시스템)
4. `game/assets/scripts/components/player/PlayerController.ts` (54줄 — 중앙 고정 전환 결과)
5. `game/assets/scripts/components/shared/PoolManager.ts` (72줄 — 풀 패턴 이해)

### 2단계 — 핵심 루프 (전투·피해·SP, ~40분)
6. `game/assets/scripts/systems/GameManager.ts` (385줄 — 중심 허브)
7. `game/assets/scripts/logic/combat/SpatialGrid.ts` + `HitboxLogic.ts` + `StatusEffectLogic.ts`
8. `game/assets/scripts/logic/player/PlayerDamageLogic.ts` (74줄)
9. `game/assets/scripts/logic/spell/LoadoutLogic.ts` + `FireSchedulerLogic.ts` + `SpellPatternLogic.ts`
10. `game/assets/scripts/components/spell/SpellCaster.ts` + `Projectile.ts`

### 3단계 — 적 · 스폰 · 경제 · UI (~40분)
11. `game/assets/scripts/logic/enemy/SpawnDirectorLogic.ts` + `SpawnGeometry.ts` + `MovementLogic.ts` + `EnemyAttackLogic.ts`
12. `game/assets/scripts/systems/EnemySpawner.ts` + `components/enemy/EnemyController.ts`
13. `game/assets/scripts/logic/combat/SpCrystalLogic.ts` + `systems/SpDropManager.ts` + `components/combat/SpCrystalController.ts`
14. `game/assets/scripts/ui/HudController.ts` + `PauseController.ts` + `ResultController.ts`

### 4단계 — 실험실 · 특수 영역 (필요할 때만)
- `game/assets/scripts/logic/shared/LabPort.ts` → `components/lab/` · `logic/lab/`
- `game/assets/scripts/logic/player/PlayerLayerLogic.ts` → `components/player/PlayerLayerSync.ts`
- `game/assets/scripts/systems/GrowthStatProvider.ts` → `logic/spell/EnhancementLogic.ts`
- `tests/game/` 아래 대응 테스트 파일을 함께 열면 각 모듈의 **실행 가능한 명세**를 바로 확인할 수 있다.

---

## 4. 코드 작성 스타일 핵심 요약 (`docs/development/spec/code-conventions.md`)

- **파일·클래스명:** `PascalCase.ts`, 파일 하나에 클래스 하나, 최상단 `@file` 블록 금지.
- **private 필드:** `#hp` 대신 `_hp` 언더스코어 prefix 사용(`@property` 데코레이터 충돌 방지).
- **컴포넌트 멤버 순서:** `@property` → `private` 필드 → 라이프사이클 → `public` 메서드 → `private` 메서드.
- **주석:** `WHAT`이 아니라 `WHY`(인과·불변식)만 적고, 이번에 건드리지 않은 코드의 주석은 손대지 않는다.
- **파일 크기 경고선:** 800줄 또는 UTF-8 `40 KiB` 초과 시 분할을 검토한다(차단 게이트는 아님).
