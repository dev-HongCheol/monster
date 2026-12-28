# 01. 실제 시나리오 1건 끝까지 추적 (`01-end-to-end-flow.md`)

> 문서 연결: 이전 `00-overview.md`(전체 지도) → 현재 문서(`01-end-to-end-flow.md`: 전투 1사이클 끝까지 추적) → 다음 `02-domain-and-data.md`(핵심 용어·도메인 규칙·JSON 구조).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 추적할 시나리오

> **시나리오:** 플레이어가 `menu.scene`에서 `PLAY` 버튼을 누른다 → `main.scene` 진입 → `fireball`이 가장 가까운 `cheonyeo`(처녀귀신)를 명중·처치한다 → `SpCrystal`이 떨어져 자석 비행으로 흡수된다 → 제한 시간 만료 또는 플레이어 HP `0`으로 `result.scene`에 도달한다.

---

## 2. 전체 시퀀스 다이어그램

```mermaid
sequenceDiagram
  actor User as 플레이어
  participant Menu as MainMenuController
  participant DM as DataManager
  participant GM as GameManager
  participant WM as WaveManager
  participant ES as EnemySpawner
  participant SC as SpellCaster
  participant P as Projectile
  participant EC as EnemyController
  participant SPM as SpDropManager
  participant SP as SpCrystalController
  participant Res as ResultController

  User->>Menu: PLAY 클릭
  Menu->>DM: director.loadScene('main')
  DM->>DM: onLoad() → _loadAll() (JSON 4종 병렬)
  GM->>DM: start() → onReady(cb)
  SC->>DM: start() → onReady(cb)
  SPM->>DM: start() → onReady(cb)
  DM-->>GM: _onDataReady() (HP·타이머 초기화)
  GM->>SPM: setIsPlaying(isPlaying)
  GM->>WM: startWave(isPlaying) (wave=1, timer=60)
  loop 매 프레임 (GameState.Playing)
    ES->>EC: 적 풀 acquire() → init()
    SC->>SC: _scheduler.tick() → buildFirePlan()
    SC->>P: Bullet 풀 acquire() → init()
    P->>GM: queryEnemiesInRadius()
    P->>EC: takeDamage() (폭발 AoE/단일)
    EC->>GM: registerKill(enemyId) (HP <= 0)
    EC->>SPM: spawnSpCrystal(prefab, parent, pos, xpDrop, playerNode)
    SPM->>SP: SpCrystal 풀 acquire() → init()
    SP->>SP: stepSpCrystal() (지연 0.15s 후 가속 비행)
    SP->>SPM: _absorb(spValue, node, ctrl)
    SPM->>SPM: addCollected(spValue) + 풀 release()
  end
  GM->>SPM: _snapshotResult() → collectRemainingSp()
  GM->>Res: director.loadScene('result')
  Res->>Res: onLoad() → _render()
```

---

## 3. 단계별 호출 순서와 상태/데이터 변화

### 1단계 — 씬 진입과 JSON 병렬 로드
1. `MainMenuController._onPlay()` (`game/assets/scripts/ui/MainMenuController.ts`)
   - `director.loadScene('main')` 호출.
2. `DataManager.onLoad()` (`game/assets/scripts/systems/DataManager.ts`)
   - `DataManager.instance = this` 등록 후 `_loadAll()` 실행.
   - `Promise.all`로 4개 JSON을 병렬 로드: `data/player`, `data/spells`, `data/enemies`, `data/spawn-table`.
   - 상태 변화: `_playerData`, `_spells`, `_enemies`, `_spawnTable` 채워지고 `_isReady = true`.
3. `GameManager.start()`, `SpellCaster.start()`, `SpDropManager.start()`, `PlayerController.start()`
   - 각자 `dm.onReady(() => { if (!this.isValid) return; ... })` 등록.
   - **왜 `isValid`를 다시 확인하나:** 로딩 중 씬을 재시작하면 파괴된 이전 컴포넌트의 콜백이 새 `DataManager` 시점에 발화할 수 있기 때문(`DataManager.onDestroy`도 `_onReadyCallbacks = []`로 비워 이중 방어).

### 2단계 — 라운드 부팅 ("전부 성공하거나 전부 실패")
1. `GameManager._onDataReady()` (`game/assets/scripts/systems/GameManager.ts`)
   - `DataManager.instance?.playerData`, `SpDropManager.instance`, `WaveManager.instance` 세 가지를 모두 먼저 확인한다.
   - 하나라도 없으면 `_started`를 켜지 않은 채 `console.error`로 중단(반쪽 부팅 차단).
   - 상태 변화:
     - `_maxPlayerHp = base.maxHp` (`100`)
     - `_playerHp = base.maxHp` (`100`)
     - `_roundDurationSec = base.roundDurationSec` (`600`, 비정상 시 씬 폴백 `gameDuration`, 최후 기본 `600`)
     - `_gameTimer = 600`
     - `_started = true`
   - `spDrop.setIsPlaying(this._isPlaying)` — SP 결정이 `GameManager`를 역참조하지 않도록 1회 바인딩 콜백을 중계한다.
   - `wave.startWave(this._isPlaying)` → `_waveNumber = 1`, `_waveTimer = 60`, `_started = true`.
2. `SpDropManager.start()` 콜백
   - `_basePickupRadius = player.pickupRadius` (`50`)를 **미리 캐시**한다. (화살표 함수 `_pickupRadius` 안에서 싱글톤이 null이어도 반경 `0`으로 고장 나지 않게 하기 위함.)
3. `SpellCaster.start()` 및 콜백
   - `gm.registerOwnedSpellsProvider(() => this._loadout.spells)`를 등록하고 반환된 해제 함수를 `onDestroy()`에서 호출해, `GameManager`가 `SpellCaster`를 직접 import하지 않고 결과 스냅샷을 읽게 한다.
   - `getLabBridge().resolveStartingSpells(this.startingSpellIds)` 결과를 `_loadout.addSpell(id)`로 채운다.
   - 실험실이 아니면 `_dataReady = true`만 켜고 일반 시전으로 진입.
4. `PlayerController.onLoad()` / `start()`
   - `this.node.setPosition(0, 0, this.node.position.z)`로 중앙 고정.
   - `facing`은 항상 `'front'`, `isMoving`은 항상 `false`.

### 3단계 — 매 프레임 적 스폰과 자동 시전
1. `GameManager.update(dt)`
   - `_frameToken++`를 **가드보다 먼저** 증가시켜 프레임당 1회만 `SpatialGrid`가 재구축되게 한다.
   - `_tickPlayerDamage(dt)`로 0.5초 무적 창(틱당 max) 피해를 1회 반영.
   - `getLabBridge().pausesGameTimer()`가 `false`이면 `_gameTimer -= dt`.
2. `EnemySpawner.update(dt)` (`game/assets/scripts/systems/EnemySpawner.ts`)
   - `viewHalfW > 0`을 검사(`!(viewHalfW > 0)`로 `NaN`까지 차단).
   - `_sweepEnemies()`로 너무 먼 적을 회수하고 `_engaged`/`_inbound` 적 수를 집계.
   - `_director.selectEnemyId(wave, Math.random())` → 1웨이브는 `cheonyeo: 70`, `dalgyal: 30`.
   - `_enemyPool.acquire()` → `offViewSpawnPoint()`으로 화면 밖 좌표 계산 → 적 초기화.
3. `SpellCaster.update(dt)` (`game/assets/scripts/components/spell/SpellCaster.ts`)
   - `_scheduler.tick(dt, spells)`로 보유 마법 쿨다운 감소.
   - `_findNearestEnemy(gm)`으로 가장 가까운 적을 찾고 단위 방향 벡터 `aim` 계산(겹치면 `(0, 1, 0)` 폴백).
   - `spell.pattern` 분기:
     - `SpellPattern.Nova` → 적 유무와 무관하게 `_castNova()`.
     - `SpellPattern.Orbit` → 적 유무와 무관하게 `_castOrbit()`.
     - `SpellPattern.Directional` → `aim`이 있을 때만 발사(`aim === null`이면 `consume`하지 않아 적 등장 즉시 발사).
   - `fireball` 발사 시:
     - `_scheduler.consume('fireball', growth.effectiveCooldown(spell))` (`0.5s`).
     - `buildFirePlan(spell, { aimX, aimY, count })` → `ShotSpec[]` 생성.
     - `damageMult = growth.damageFactor(spell) * growth.projectilePenaltyFactor(spell)`.
     - `_buildExplosion(spell, growth)` → 시전 단위 공유 `hitSet = new Set<number>()` + 유효 폭발 반경 `70 * rangeFactor`.
     - `_spawnShot()` → `_bulletPool.acquire()` → `Projectile.init(dir, 500, damage, 8, releaseFn, explosion, status)`.

### 4단계 — 발사체 이동 · 명중 · 폭발 · 적 사망
1. `Projectile.update(dt)` (`game/assets/scripts/components/spell/Projectile.ts`)
   - `gm.state !== GameState.Playing`이면 즉시 반환(일시정지 중 발사체 프리즈).
   - `_move(dt)` → `pos + dir * speed * dt`.
   - `_checkEnemyHit(gm)`:
     - `gm.queryEnemiesInRadius(pos.x, pos.y, this._radius)`로 공간 그리드 1차 후보 조회.
     - **`if (!enemy?.isValid || !enemy.node.activeInHierarchy) continue;`** 로 프레임 도중 풀에 반환된 적 제거.
     - 정밀 원-원 거리 판정 통과 시, 폭발형이면 `selectExplosionHits()`와 공유 `hitSet`으로 시전당 적 1회 피해.
     - 명중 후 `_despawn()` (이중 반환 방지 `_despawned` 플래그).
2. `EnemyController.takeDamage()` (`game/assets/scripts/components/enemy/EnemyController.ts`)
   - `_hp` 차감, 피격 플래시 시작.
   - `_hp <= 0`이면 `_startDeath()`:
     - `gm.registerKill(enemyId)` 호출(실제 처치에서만 호출 → `despawn`/`onDestroy` 오버카운트 없음).
     - `SpDropManager.instance?.spawnSpCrystal(this.spCrystalPrefab, canvas, pos, this._data.xpDrop, this.playerNode)` 호출 (`cheonyeo`의 `xpDrop`은 `20`).
     - 사망 팝/페이드 연출(`deathDuration: 0.25s`) 후 풀 반환 콜백 호출.

### 5단계 — SP 결정 생성 · 상한 병합 · 자석 비행 · 흡수
1. `SpDropManager.spawnSpCrystal()` (`game/assets/scripts/systems/SpDropManager.ts`)
   - `shouldSpawnSpCrystal(20)` 통과(0 이하·NaN·Infinity 차단).
   - `_pruneActiveCrystals()`로 낡은 참조 정리.
   - `_activeCrystals.length >= 80`(`MAX_ACTIVE_SP_CRYSTALS`)이면:
     - `_mergeCandidates` 재사용 버퍼 채우기 → `selectSpMergeTarget()` → 기존 결정 `mergeSp(20)`으로 제자리 병합 후 반환.
   - 80개 미만이면 `_crystalPool.acquire()` → `ctrl.init(playerNode, 20, this._pickupRadius, this._absorb, this._checkPlaying)` → `_activeCrystals.push(ctrl)`.
2. `SpCrystalController.update(dt)` (`game/assets/scripts/components/combat/SpCrystalController.ts`)
   - `stepSpCrystal(x, y, targetX, targetY, ageSec, dt, radius)`:
     - 이미 `dist <= 50`이면 즉시 흡수(`absorbed: true`).
     - 아니면 `0.15s`(`magnetDelaySec`) 대기 후 `baseSpeed: 240`, `accel: 900`, `maxSpeed: 900`으로 플레이어 중앙을 향해 가속 비행.
   - `next.absorbed === true`이면 `_absorbed = true` 잠금 후 `_onAbsorb(20, node, ctrl)` 호출.
3. `SpDropManager._absorb`
   - `_removeActive(ctrl)`(끝 요소 swap-pop) → `addCollected(20)` → `_crystalPool.release(node)`.

### 6단계 — 라운드 종료 · 스냅샷 · 결과 화면
1. 종료 트리거 2가지(현행 `main` 기준):
   - 타이머 만료: `GameManager.update()`에서 `_gameTimer <= 0` → `GameResult.gameVictory = true`, `_state = GameState.Victory` → `goToResult()`.
   - 사망: `GameManager._applyDamage()`에서 `_playerHp <= 0` → `_state = GameState.GameOver` → `_startDeathSequence()`(`DeathSequence.play(done)` 또는 `0.8s` 폴백) → `goToResult()`.
2. `GameManager._snapshotResult()`
   - `SpDropManager.instance?.collectRemainingSp()` 호출 — 공중에 남은 미흡수 SP 결정을 멱등하게(`consumeUnabsorbed()`) 1회 회수.
   - `GameResult.survivalSec`, `GameResult.kills`(메인 씬의 `DataManager`가 살아 있을 때 적 ID→이름 변환), `GameResult.spells`(`GrowthStatProvider.resultSpellSnapshots`), `GameResult.waveReached` 기록.
   - 현재 과도기 값: `GameResult.level = 1`, 패시브 6개 필드 `0`.
3. `director.loadScene('result')` → `ResultController.onLoad()`
   - `_checkWiring()`으로 필수 `@property` 10개 누락 여부 검사(하나라도 없으면 loud-fail).
   - `_render()`로 승패/웨이브·생존시간·킬 목록·마법 강화 내역을 `I18n`으로 출력하고, 카탈로그가 늦게 오면 `I18n.instance?.onReady(render)`로 재렌더.

---

## 4. 이 흐름에서 꼭 기억할 경계 조건

- **왜 `GameResult` 전역 객체에 스냅샷을 담나:** `director.loadScene('result')`가 `main.scene`의 `DataManager`·`SpDropManager`·`GrowthStatProvider`를 모두 파괴하기 때문이다.
- **왜 `GameManager`의 사망 전이는 `DeathSequence`에 콜백을 넘기나:** `_state = GameOver`가 되면 다른 모든 시스템이 `state !== Playing` 가드로 즉시 멈추므로, 연출 중 빈 HP 바와 정지된 전장을 안전하게 보여 준 뒤 씬을 전환할 수 있다.
- **피벗 이후 달라질 부분(미구현):** `main`의 `GameManager._snapshotResult()`는 아직 `SaveManager.commitRound()`를 부르지 않으며, `F186`~`F190`에서 보스 격파/타임아웃 4경로 통일 정산과 `ResultController` 보상 정리 화면으로 교체될 예정이다.
