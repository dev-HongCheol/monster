# 12. 심화 — 적 AI · 스폰 디렉터 · SP 결정 경제 (`12-enemy-spawn-and-sp-economy.md`)

> 문서 연결: 이전 `11-combat-and-spell-engine.md`(마법·전투 엔진 심화) → 현재 문서(`12-enemy-spawn-and-sp-economy.md`: 적 AI·스폰·SP 경제 심화) → 다음 `13-save-core-deep-dive.md`(세이브 계약·불변식·`SaveLogic` 심화).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 적 · 스폰 · SP 드랍 흐름도

```mermaid
flowchart TD
  WM["WaveManager (waveNumber)"] --> ES["EnemySpawner.update()"]
  SD["SpawnDirectorLogic (가중 테이블)"] --> ES
  SG["SpawnGeometry (offViewSpawnPoint · classifyByDistance)"] --> ES
  ES -->|"acquire"| EC["EnemyController (movement · attack · visual · CC)"]
  EC -->|"Fire 에지 콜백"| EP["EnemyProjectile (풀 소유: EnemySpawner)"]
  EC -->|"HP <= 0 → _startDeath()"| GM["GameManager.registerKill()"]
  EC -->|"spawnSpCrystal()"| SPM["SpDropManager (활성 80개 상한)"]
  SPM -->|"80개 미만"| SP["SpCrystalController (지연 0.15s · 가속 비행)"]
  SPM -->|"80개 이상"| MERGE["selectSpMergeTarget() → mergeSp()"]
  SP -->|"_absorb 콜백"| SPM
```

---

## 2. 적 AI (`EnemyController.ts` + `logic/enemy/`)

### 2.1 이동 패밀리 (`MovementLogic.ts`)
- `chase`: 플레이어 `(0, 0)`을 향해 직진 추격.
- `zigzag`: `zigzagDirection()`으로 추격 방향에 수직 사인파 진동(`zigzagAmplitude`, `zigzagPeriod`).
- `lunge`: `LungeState` 상태 머신(`tickLunge`, `lungeMovement`, `windupBlend`, `lungeReach`). 사거리 진입 시 윈드업(`TELEGRAPH_COLOR` 빨강 + `lungeMarker` 바닥 경로) 후 고정 방향으로 고속 돌진.
- `kite`: `kiteDirection(toPlayer, preferredRange, KITE_DEADZONE_BAND = 40)`. 선호 사거리 `±40px` 데드존 안에서는 멈춰 떨림을 억제한다.

### 2.2 공격 패밀리 (`EnemyAttackLogic.ts` + `FireGeometry.ts`)
- `AttackState`: `Cooldown → Telegraph → Fire` 주기(`MIN_ATTACK_COOLDOWN_SEC = 0.1`).
- **원거리 발사:** `projectile_single`(구미호), `projectile_fan`(이무기, `fanDirections`), `projectile_spread`(물귀신, `radialDirections`). 실제 노드 생성은 `EnemySpawner`가 주입한 `FireProjectileFn` 콜백이 담당(영속 풀 단일 소유).
- **근접 부채꼴:** `melee_sweep` (`coneHitsTarget`, `meleeConeMarkerArc`). 반투명 빨강 부채꼴 마커(`MELEE_MARKER_COLOR`) 표시 후 타격. *(현재 플레이어 중심점 기준 판정 — 백로그 `F66`.)*

### 2.3 시각 피드백 (`EnemyVisualLogic.ts`)
- `hitFlashBlend`: 피격 시 흰색(`FLASH_COLOR`) 틴트 점멸(`0.12s`).
- `deathScale`, `deathAlpha`, `isDeathDone`: 사망 시 팝(`1.3x`) + 페이드(`0.25s`) 연출 후 풀 반환.
- CC 틴트: `CC_TINT_BLEND = 0.6` 비율로 적용 강도 색상을 `_baseTint`에 섞는다.
- **개체 식별자(`spawnId`):** 풀에서 재사용될 때마다 전역 카운터(`nextSpawnId()`)로 새 ID를 발급해 폭발 시전 `hitSet` 중복 제거에 안전하게 쓴다.

---

## 3. 스폰 디렉터 & 스폰 지오메트리 (`EnemySpawner.ts`)

| 모듈 / 심볼 | 역할 | 핵심 경계 조건 |
|---|---|---|
| `SpawnDirectorLogic` | `spawn-table.json`을 `fromWave` 오름차순 정렬하고 현재 웨이브 이하 마지막 구간에서 가중치 비례 추첨 | 빈 테이블/가중치 합 `0` 이하 시 생성자에서 1회 경고 후 안전 폴백. `roll` 인자 주입으로 결정적 테스트 가능. |
| `SpawnGeometry.offViewSpawnPoint` | 카메라 뷰 사각 둘레 바깥 `spawnMargin`(`100px`, 최소 `MIN_SPAWN_MARGIN = 40`)에 스폰 좌표 생성 | `viewHalfW`가 `NaN`/`0`/음수면 `EnemySpawner`가 프레임 건너뜀(`!(viewHalfW > 0)`). |
| `SpawnGeometry.classifyByDistance` | 적을 `'engaged'`(교전 중) / `'inbound'`(접근 중) / `'recycle'`(회수 대상) 3구간으로 분류 | `maxEnemies`는 교전 중 상한, `maxInbound = 25`는 접근 중 파이프라인 무제한 증식 방지 상한. |
| `SpawnGeometry.clampRecycleDistance` | 회수 거리(`2200px`)가 최대 스폰 거리보다 작아져 스폰 직후 회수되는 무한 루프 차단 | 하한 클램프 적용. |
| `EnemySpawner._fillToTarget` | 실험실 측정 모드(`lab.isLabStage()`)에서 한 프레임에 `MEASURE_FILL_PER_FRAME = 10`마리씩 목표 수 채움 | 한 프레임 수백 마리 복제로 측정 화면이 얼어붙는 것을 방지. |

---

## 4. SP 결정 경제와 80개 상한 고액 병합 (`SpCrystalLogic.ts` + `SpDropManager.ts`)

### 4.1 자석 비행 물리 상수
```ts
export const MAX_ACTIVE_SP_CRYSTALS = 80;
export const SP_MERGE_CLUSTER_RADIUS = 96;

export const DEFAULT_SP_MAGNET_CONFIG: ISpMagnetConfig = Object.freeze({
  magnetDelaySec: 0.15,
  baseSpeed: 240,
  accel: 900,
  maxSpeed: 900,
});
```
- **시각 규격:** `SpCrystal.prefab`(20px)을 `SP_CRYSTAL_VISUAL_SCALE = 0.6`(12×12px)로 축소 통일해 적 발사체(24px)와 겹쳐 보이지 않게 하고, 금액 티어 0/1/2에 따라 RGB 색상만 바꾼다(캐시된 `TIER_COLORS` 사용으로 매 프레임 `Color` 할당 없음).
- **오버슈트·프레임률 독립:** `dist <= safeRadius`면 대기 시간 무관 즉시 흡수. 대기 종료 프레임에서는 `moveDt = safeAge < delay ? nextAge - delay : dt`로 초과분만 이동해 30fps와 60fps의 이동 거리를 맞춘다.

### 4.2 활성 80개 상한 제자리 병합 흐름
1. `shouldSpawnSpCrystal(value)`: 유한 양수만 통과(`0`, 음수, `NaN`, `Infinity` 조기 차단 — 보스전 일반 요괴 SP `0` 드랍 방어).
2. `_pruneActiveCrystals()`: 파괴·비활성·이미 흡수된 참조를 끝 요소 swap-pop으로 정리.
3. `_activeCrystals.length >= 80`이면 `_mergeCandidates` **재사용 버퍼**를 채워 `selectSpMergeTarget()` 호출.
4. 선정된 결정의 `mergeSp(value)`가 성공하면 새 노드 생성 없이 SP 합산 + 티어 색 갱신 후 종료.
5. **라운드 종료 정산 회수:** `GameManager._snapshotResult()`가 `SpDropManager.instance?.collectRemainingSp()`를 호출해 공중에 남은 결정을 `consumeUnabsorbed()`로 멱등 1회 회수한다.

---

## 5. 피벗 목표(`mvp-combat-economy.md`)와의 차이

- **현행:** 웨이브 타이머(`WaveManager`, 60초) + `spawn-table.json` 가중 테이블 + `enemies.json`의 `imugi`가 일반 탱커로 등장.
- **목표(`F186c`·`F189`):** 단일 라운드 처치 관문 기반 `1-1`~`1-10` 요괴 구간 + 슬라이딩 윈도우 도감(보스 최초 격파 후 압축 구매 개방) + `X-10` 100마리 처치 시 30초 보스전(좌우 구도, 우측 잡몹 스폰·SP 드랍 `0`, 약점 파괴·그로기·클릭 점사).
