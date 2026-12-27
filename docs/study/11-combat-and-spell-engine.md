# 11. 심화 — 마법 시전 · 패턴 · 강화 · 판정 엔진 (`11-combat-and-spell-engine.md`)

> 문서 연결: 이전 `10-cocos-lifecycle-and-boundaries.md`(Cocos 라이프사이클과 경계) → 현재 문서(`11-combat-and-spell-engine.md`: 마법·전투 엔진 심화) → 다음 `12-enemy-spawn-and-sp-economy.md`(적 AI·스폰·SP 경제 심화).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 현행 마법 엔진 아키텍처 (`main` 기준)

```mermaid
flowchart TD
  SC["SpellCaster.ts (566줄)"]
  LO["LoadoutLogic.ts (MAX_SLOTS=6)"]
  FS["FireSchedulerLogic.ts (마법별 독립 타이머)"]
  SP["SpellPatternLogic.ts (buildFirePlan)"]
  FG["FireGeometry.ts (fanDirections / radialDirections)"]
  OR["OrbitLogic.ts (회전 궤도 · 동적 링 반경)"]
  EX["ExplosionLogic.ts (selectExplosionHits)"]
  EN["EnhancementLogic.ts (3트랙: 개별/분류/전역)"]
  PR["Projectile.ts (이동 · 충돌 · 폭발/CC)"]
  SG["SpatialGrid.ts (cellSize=128, slack=32)"]
  CC["StatusEffectLogic.ts (4원소 ControlTimers)"]

  SC --> LO & FS & SP & OR & EX & PR
  SC -->|"GrowthStatProvider 경유"| EN
  SP --> FG
  PR --> SG & EX & CC
```

---

## 2. 모듈별 핵심 책임과 주요 심볼

| 파일 | 핵심 심볼 | 설계 포인트 |
|---|---|---|
| `logic/spell/LoadoutLogic.ts` | `MAX_SLOTS = 6`, `addSpell`, `removeSpell`, `hasSpell`, `isFull` | 같은 마법 ID 중복 불가, 같은 분류(속성)의 다른 마법은 동시 보유 가능. `spells` getter가 복사본 반환. |
| `logic/spell/FireSchedulerLogic.ts` | `tick(dt, activeIds)`, `isReady(id)`, `consume(id, cooldown)` | 신규 마법은 타이머 `0`으로 초기화(즉시 발사). 타깃이 없어 `consume()`을 안 부르면 쿨다운이 보존되어 적 등장 즉시 발사. |
| `logic/spell/SpellPatternLogic.ts` | `DEFAULT_SPREAD_ANGLE_DEG = 10`, `buildFirePlan(spell, ctx)` | 현행 패턴 3종: `Directional`(부채꼴 `ShotSpec[]`), `Nova`(빈 배열, 컴포넌트 즉발), `Orbit`(빈 배열, `_advanceOrbits`가 프레임 진행). 미지 패턴은 `Directional` 폴백. |
| `logic/spell/OrbitLogic.ts` | `ORB_GAP = 0.15`, `ORB_MARGIN = 10`, `OrbitLogic` | 오브 수·크기에 따라 링 반경이 동적 확장되며, `spells.json`의 `orbGap: -0.1`처럼 음수면 오브 겹침을 허용해 안쪽으로 당김. |
| `logic/spell/ExplosionLogic.ts` | `ExplosionTarget`, `selectExplosionHits(...)` | 폭발·노바·궤도 세 호출부가 정밀 명중 + `hitSet` 중복 제거를 공유. |
| `logic/spell/EnhancementLogic.ts` | `UPGRADE_CAP = 4`, `INDIVIDUAL_CURVE`, `CATEGORY_CURVE`, `MIN_COOLDOWN_SEC = 0.05`, `PROJECTILE_DAMAGE_PENALTY_R = 0.1`, `penaltyFor(bonus)` | 구 카드 시스템용 3트랙(개별/분류/전역) 곡선. 현재 `GrowthStatProvider`가 감싸며 DEV 시드만 주입 가능. |
| `logic/combat/SpatialGrid.ts` | `SpatialGrid<T>`, `ENEMY_QUERY_SLACK = 32`, `enemyQueryRadius(reach, maxEnemyRadius)` | 점유된 셀만 `Map<string, ...>`에 저장해 맵 크기와 무관하게 근방만 조회. |
| `logic/combat/StatusEffectLogic.ts` | `ControlStrength`(None/Slow/Stun/Freeze), `ControlTimers`, `SLOW_SPEED_FACTOR = 0.5`, `applyControl`, `tickControl`, `appliedStrength`, `moveSpeedFactor`, `dealsContactDamage`, `shouldApplyControl` | **강도별 독립 타이머 4원소 튜플.** 슬로우는 감속(0.5배)+접촉 유지, 정지는 이동 0+접촉 유지, 빙결은 이동 0+접촉 차단. |

---

## 3. 현행 `SpellCaster.update()` 실행 흐름 (매 프레임)

1. `_dataReady` 및 `_gm`/`_dm`/`_growth` 참조 확인, `gm.state === GameState.Playing` 가드.
2. `_scheduler.tick(dt, spells)`로 모든 보유 마법의 타이머 감소(빠진 마법 타이머는 `Array.from(keys)`로 안전 정리).
3. `_findNearestEnemy(gm)`으로 가장 가까운 적을 찾고 단위 방향 벡터 `aim` 계산(겹치면 `(0, 1, 0)` 폴백).
4. 보유 마법 순회:
   - `isReady(id)` 아니면 스킵.
   - `Nova` → 적 유무와 무관하게 `consume` 후 `_castNova()`.
   - `Orbit` → 적 유무와 무관하게 `consume` 후 `_castOrbit()`.
   - `Directional` → `aim`이 있을 때만 `consume`, `buildFirePlan`, `damageMult`, `_buildExplosion`, `_buildStatusEffect` 조립 후 `_spawnShot()`.
5. 패턴 루프 밖에서 `_advanceOrbits(dt, dm, gm)`으로 활성 궤도 오브 회전·수명·재타격 쿨다운 진행.

---

## 4. 피벗 목표(`docs/planning/mvp-combat-economy.md`)와의 차이

`F186b`·`F191`에서 이 엔진은 크게 확장된다. 현재 코드와 목표 명세를 섞어 읽지 않도록 분리한다.

| 항목 | 현행 `main` 코드 (`1af3dc5`) | 목표 설계 (`mvp-combat-economy.md`) |
|---|---|---|
| 마법 수 · 서클 | 5종 (티어 1~3) | **1~4서클 16종** (화·얼·번·보 각 4종, 5~9서클 예고) |
| 패턴 원형 | 3종 (`directional`, `nova`, `orbit`) | **8종** (`+ pierce`, `moving_orb`, `beam`, `zone`, `chain`) |
| 강화 구조 | `EnhancementLogic` (3트랙 cap 4, 선형 `B1` 페널티 `0.1`) | **가변 잔가지 키 맵** (`Lv.0~5`, 곱연산 `max(0.25, 0.94^bonus)`, `fireball` 면제) |
| 다발 중복 규칙 | 폭발만 `hitSet` 공유 | 단일/관통 후속탄 `15%`, 상태 이상 시전당 적 1회 판정, `flame_pillar` 후속 폭발 `20%`, 장판 틱 `0.5s` 비중첩 |
| 보조 마법 안전 가드 | 없음 | `double_cast`/`sages_eye`의 **`isEchoCast` 무한 루프 차단**, `sages_eye` 순차 쿨감 예산(`50%→220%`), `arcane_mark` 우선 표적, `mana_shield` 방어력 버프 |
| 조준 | 최근접 적 자동 조준 | 일반 전투 자동 조준 + **보스전 클릭(탭) 점사**(약점 > 보스 > 최근접 적) |

---

## 5. 실패/경계 조건 체크포인트

- **발사체와 폭발의 이중 피해 방지:** `fireball`은 직격 피해를 따로 주지 않고 폭발(`selectExplosionHits` + `hitSet`)만 적용한다.
- **시전당 상태 이상 확률 폭주 예방(목표):** `spark`(정지 25%)를 6발 발사할 때 발마다 추첨하면 실질 확률이 급증해 영구 정지가 되므로, 목표 사양에서는 시전(`castId`)당 적 1회 판정을 요구한다.
- **최대 부하 실험실 시드:** `SpellCaster.start()`는 `getLabBridge().buildMaxLoadSeed(...)`가 시드를 반환하면 `growth.applyDebugSeed(seed)`를 호출한다. 일반 게임에서는 `NOOP_LAB_BRIDGE`가 `null`을 반환해 영향 없다.
