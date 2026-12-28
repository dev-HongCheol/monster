# 03. 핵심 설계 결정과 이유 (`03-architecture-and-why.md`)

> 문서 연결: 이전 `02-domain-and-data.md`(핵심 용어·데이터 구조) → 현재 문서(`03-architecture-and-why.md`: 설계 결정과 대안 비교) → 다음 `04-failure-and-recovery.md`(버그·예외·경계 조건).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 5층 코드 계층 구조 (`game/assets/scripts/`)

```mermaid
flowchart TB
  UI["ui/ (Hud, Result, Pause, MainMenu, DeathSequence, Theme)"]
  COMP["components/ (Player, Enemy, Spell, Projectile, SpCrystal, Camera, Pool, lab/)"]
  SYS["systems/ (GameManager, DataManager, WaveManager, EnemySpawner, SpDropManager, GrowthStatProvider, I18n)"]
  LOGIC["logic/ (cc import 0건 — 순수 TS 규칙·수학·검증)"]
  DATA["data/GameTypes.ts (cc import 0건 — 공용 enum · interface)"]

  UI --> SYS
  UI --> COMP
  UI --> LOGIC
  COMP --> SYS
  COMP --> LOGIC
  SYS --> LOGIC
  LOGIC --> DATA
  COMP --> DATA
  SYS --> DATA
  UI --> DATA
```

**규칙:** `logic/`과 `data/`는 `cc`(Cocos 엔진)를 절대 import하지 않는다. 이 경계가 `tsconfig.tests.json`과 `tests/game/`을 지탱한다.

---

## 2. 주요 아키텍처 결정 (선택한 안 vs 버린 대안 vs 감수하는 비용)

| 결정 영역 | 선택한 안 | 버린 대안 | 왜 선택했고 무엇을 감수하나 |
|---|---|---|---|
| **로직 위치** | `scripts/logic/` 순수 TypeScript 분리 | 컴포넌트(`MonoBehaviour`식) 내부에 규칙·수학 직접 작성 | Cocos 에디터 없이 `vitest`로 ms 단위 검증하고, 프레시 클론에서도 `tsconfig.tests.json`으로 타입체크 가능. **비용:** 얇은 래퍼 컴포넌트가 늘고 좌표·콜백 역주입(`_onAbsorb`, `_onDespawn`)이 필요. |
| **전투 공간 구조** | 중앙 `(0, 0)` 고정형 마법 디펜스 | v0.1 이동 + 아레나 + 장애물 + 한강 물 구역 | 피벗 핵심 루프(빌드 실험·파밍·보스전 점사)에 집중하고 이동·충돌 복잡도를 제거. **비용:** v0.1 `MapManager`/한강/장애물 자산 절단 및 구 문서 괴리 정리 작업 발생. |
| **보스전 구도** | **카메라 오프셋 이동** (좌 플레이어 / 우 보스) | 플레이어 월드 좌표 좌측 이동 | 플레이어 `(0, 0)`을 유지해 노바·인페르노 같은 자기중심 마법의 기준 좌표를 안 건드림. **비용:** 발사체 화면 이탈(`isOutsideViewBounds`)과 우측 스폰·회수 경계에 카메라 오프셋 반영 필요(`F189`). |
| **피격 판정 형태** | 플레이어 **AABB**, 적·보스 **원** | 전원 원 통일 또는 전원 사각형 | 수백 마리 적이 도는 공유 핫패스에 원-사각형 분기가 끼는 걸 차단. **비용:** 플레이어를 때리는 경로에만 `circleIntersectsBox` 적용. |
| **피격 피해 처리** | 고정 틱(`0.5s`) 무적 창 + **틱당 max 1방** | 접촉/발사체마다 즉시 차감 | 부채꼴 8발이나 적 다수 동시 접촉 시 즉사하는 걸 막고, 평균 DPS를 보존(`contactDamagePerTick`). **비용:** `dt > 2T` 스파이크 시 초과 시간 이월로 연속 명중 가능(의도됨). |
| **SP 결정 성능** | 풀링 + **활성 80개 상한 제자리 병합** | 무제한 노드 생성 또는 오래된 결정 삭제 | 대량 처치 시 노드·GC 폭증을 막으면서 총 SP 손실도 `0`으로 유지. **비용:** 병합 후보 버퍼(`_mergeCandidates`)와 티어 색 캐시(`TIER_COLORS`) 유지. |
| **재화·성장 경제** | **SP 단일 재화** (로비 3탭 공용) | 골드/젬/강화석 다중 재화 + 인게임 카드 레벨업 | 성장 판단을 단순화하고 로비 실험을 강화. **비용:** 보스 드랍 중복 판매 단가에 SP 획득 배율을 빼는 등 재화 증폭 루프 차단 규칙 필요. |
| **실험실 격리** | `LabPort.ts` 단일 포트 + `NOOP_LAB_BRIDGE` | `GameManager`·`SpellCaster`가 `VfxLab` 직접 import | 본편이 실험실 구현을 몰라, 실험실을 빌드에서 빼도 일반 게임이 동일하게 동작. **비용:** 포트 인터페이스(`ILabBridge`)와 런타임 등록 절차 유지. |
| **노드 재사용 풀** | 일반 클래스 `PoolManager` + 순수 `ObjectPoolLogic` | 매번 `instantiate`/`destroy` 또는 전역 `cc.Component` 풀 | 소유자(`SpellCaster`, `EnemySpawner`, `SpDropManager`)가 자기 프리팹으로 직접 생성해 새 에디터 배선이 불필요하고, 씬 파괴 시 stale 참조도 함께 소멸. **비용:** `acquire` 직후 모든 상태(`_despawned`, `_absorbed`, 위치 등) 수동 리셋 필수. |
| **공간 분할** | 희소 해시 `SpatialGrid<T>` (`cellSize=128`) | 매 발사체마다 전체 적 배열 O(N) 순회 | 점유된 셀만 `Map`에 보관하고 프레임당 1회 지연 재구축해 적 수와 무관하게 근방만 조회. **비용:** 최대 약 2프레임 낡은 위치를 덮기 위해 `ENEMY_QUERY_SLACK = 32` 추가 + `activeInHierarchy` 재확인 필수. |
| **타입 검사 이원화** | `tsconfig.tests.json`(비-Cocos) + `game/tsconfig.json`(전체) | 단일 `tsconfig.json` | `game/temp/tsconfig.cocos.json`이 gitignore라 프레시 클론에서는 `game/tsconfig.json`이 실패함. 순수 로직·테스트·도구는 항상 검사되게 분리. **비용:** `pnpm wf`가 `fast`/`full` 범위를 나눠 관리. |
| **정산과 `.meta` 소유권** | `.meta`는 Cocos 에디터만 생성, AI 편집 훅 차단 | AI가 UUID/메타 파일 직접 생성 | UUID·임포트 속성 불일치로 씬/프리팹 참조가 끊기는 사고를 원천 차단. **비용:** 사용자 검증 단계에서 에디터로 `.meta` 생성 후 커밋하는 수동 게이트 1회 추가. |

---

## 3. 순환 import를 끊는 콜백 역주입 패턴

이 저장소에서 반복되는 중요한 관용구다. `tests/game/shared/ScriptsStructureGuard.test.ts`의 전역 AST 가드가 런타임(값) 정적 `import`·`export ... from` 순환 참조 0건을 예외 없이 검사한다.

- **하향 주입 (`GameManager` → 하위 계층):** `WaveManager`는 `GameManager`를 import하지 않고 `startWave(isPlaying)`으로 진행 여부 콜백을 받는다. `SpCrystalController`도 `SpDropManager`와 `GameManager`를 모두 import하지 않고, `SpDropManager.setIsPlaying()`을 거쳐 `init()`에서 `_getPickupRadius`, `_onAbsorb`, `_isPlaying` 콜백을 주입받는다(중간 매니저 `SpDropManager`는 1회 바인딩 래퍼 `_checkPlaying`을 재사용한다).
- **상향 등록 + 해제 함수 반환 (`SpellCaster` → `GameManager`):** `GameManager`가 결과 화면 스냅샷을 위해 `SpellCaster`를 직접 import하지 않도록, `SpellCaster.start()`가 `registerOwnedSpellsProvider()`로 공급자 콜백을 등록하고 반환된 해제 함수를 `onDestroy()`에서 호출한다. 해제 함수는 현재 등록된 공급자와 일치할 때만 비워 뒤늦은 해제가 새 등록을 지우지 않는다.
- `EnemyController`는 `EnemySpawner`나 `EnemyProjectile` 풀을 소유하지 않고, `FireProjectileFn` 콜백과 `_onDespawn` 콜백을 주입받는다.
- `Projectile`도 `PoolManager`를 모르고 `_onDespawn` 콜백만 부른다.

**효과:** `game/assets/scripts/` 전체가 단방향 비순환 그래프로 유지돼 Rollup 순환 참조 경고가 발생하지 않고, 풀 소유권이 단일 매니저(영속 단일 소유자)에 모여 이중 반환·stale 참조가 줄어든다.

---

## 4. `cc` 비의존 순수 모듈의 실제 구조 패턴

- **상태 없는 순수 함수:** `HitboxLogic`, `PlayerDamageLogic`, `ExplosionLogic`, `FireGeometry`, `SpellPatternLogic`, `SpCrystalLogic`, `StatusEffectLogic`, `MovementLogic`, `EnemyAttackLogic`, `EnemyVisualLogic`, `SpawnGeometry`.
- **작은 상태 클래스(엔진 비의존):** `SpatialGrid<T>`, `ObjectPoolLogic<T>`, `FireSchedulerLogic`, `LoadoutLogic`, `OrbitLogic`, `EnhancementLogic`, `SpawnDirectorLogic`.
- **결정적 난수 주입:** `SpawnDirectorLogic.selectEnemyId(wave, roll)`, `shouldApplyControl(rand, chance)`, `offViewSpawnPoint(field, roll)`은 내부에서 `Math.random()`을 부르지 않고 난수를 인자로 받는다. 덕분에 테스트가 시드 없이도 100% 재현된다.
