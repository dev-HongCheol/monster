# P-2c: SP 자석 결정·고액 병합·라운드 타이머 기초 계획

- **날짜:** 2026-12-18
- **브랜치:** `feat/p2c-sp-crystal-timer`
- **상태:** 사용자 검증 중 (`user-verification`) — 2026-12-19 리워크로 용어(`런`→`라운드`, `runDurationSec`→`roundDurationSec`) 통일·설명 문구 정비 및 SP 결정 시각 규격 단순화(누적 SP 단일 기준, 전 티어 `scale: 0.6` 통일) 반영
- **대상 항목:** `P-2c`([`next-up.md`](../next-up.md) §1)
- **정본:** [`spec/code-i18n.md`](../spec/code-i18n.md) — `main.scene` 코드 구동 표의 `HudController` 라벨 수를 `hud.sp` 재활용 반영에 맞춰 3에서 4로 갱신 · [`planning/pivot-roadmap.md`](../../planning/pivot-roadmap.md) — 일반 라운드 기본 타이머 기준을 60초에서 최소 10분(600초)으로 갱신하고 용어를 `라운드`(`roundDurationSec`)로 통일하며 기각된 대안에 60초 단축안 기록

---

## 1. 문제와 목표

### 1.1 해결하려는 문제

`P-2a`에서 플레이어를 화면 중앙 `(0, 0)`에 고정하고 `P-2b`에서 인게임 카드·레벨업을 절단했지만, 전투 루프의 핵심 기초 두 가지가 아직 구 v0.1 방식에 머물러 있다.

첫째, 현재 `XPItemController`는 적 사망 자리에 가만히 머물러 있다가 플레이어가 `pickupRadius`(50px) 안으로 다가와야만 흡수된다. 플레이어가 중앙에 고정되어 있으므로 원거리·중거리에서 처치한 적이 떨어뜨린 결정은 플레이어에게 영영 닿지 못해 화면에 끝없이 쌓이고, SP 수집 자체가 성립하지 않는다. 대량 처치가 일어나는 디펜스 전투에서는 활성 결정 노드 수가 제한 없이 늘어나면 웹 WebGL 60fps(16.6ms) 성능과 가비지 컬렉션(GC) 부담이 급격히 커진다.

둘째, `GameManager`는 여전히 구 v0.1의 15분(`gameDuration = 900`) 제한 시간을 사용하며, `main.scene`에도 `"gameDuration": 900`이 직렬화되어 있어 씬을 열지 않고는 라운드 시간을 조절할 수 없다. 피벗 마스터 로드맵([`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §3.1)에서는 일반 라운드 타이머(`roundDurationSec`)를 데이터 상수로 관리하기로 정했고, 이번 계획 검토에서 기존 60초 단축안은 체감상 지나치게 짧아 한 판 플레이 타임을 **최소 10분(`600`초)** 기준으로 전환하기로 확정했다. 따라서 `player.json`에 `"roundDurationSec": 600`을 추가해 씬 편집 없이 데이터로 라운드 시간을 제어할 수 있게 연결한다.

**단일 슬라이스 유지 근거:** 이번 작업은 순수 로직 1개(`SpCrystalLogic.ts`) 신설과 기존 런타임 4개(`XPItemController`·`ExperienceManager`·`GameManager`·`HudController`), 소규모 데이터·i18n 수정, 정본 2건(`code-i18n.md`·`pivot-roadmap.md`) 갱신으로 구성되며 핵심 변경은 약 280줄 이내다. 씬(`.scene`)과 프리팹(`.prefab`) 편집은 0건이며, SP 자석 수확·고액 병합과 라운드 타이머 데이터 연결·HUD SP 표시를 한 슬라이스로 묶어야 인게임 검증에서 적 처치 → 자석 비행·고액 병합 → HUD SP 증가 → `10:00` 카운트다운 및 결과 화면 생존 시간 정합성을 한 번에 확인할 수 있다.

### 1.2 성공 기준

1. 순수 로직 `SpCrystalLogic.ts`가 자석 지연·가속 비행·오버슈트 방지 흡수 판정, 활성 상한 80개 초과 시 최근접·최저액 고액 병합 대상 선정, 고액 티어별 시각 규격을 Cocos 엔진(`cc`) 비의존으로 제공하고 단위 테스트가 정상·경계·비정상 입력을 모두 통과한다.
2. `ExperienceManager`와 `XPItemController`가 기존 클래스명·`@property`·`XPItem.prefab` GUID를 유지한 채(`main.scene`·프리팹 편집 0건) 모든 드롭 SP 결정을 중앙 플레이어로 자석 비행시키며, 활성 결정이 80개에 도달하면 새 노드를 할당하지 않고 기존 결정에 SP를 병합해 전 티어 공통 크기(`scale: 0.6`, 12×12px)를 유지한 채 색으로 고액 결정을 구분한다.
3. `player.json`에 데이터 상수 `roundDurationSec: 600`(10분)이 추가되고, `GameManager`가 별도 타이머 로직 모듈을 신설하지 않고 `main.scene`의 직렬화 값 `900` 대신 `player.json`의 유한 양수 `roundDurationSec`을 우선 적용(미설정·비정상 시 `gameDuration` 폴백)해 타이머 카운트다운과 결과 화면 `survivalSec`을 정확히 계산한다. 폰트 판정 화면(`?lab=font`)에서는 기존과 같이 `pausesGameTimer()`로 타이머가 정지한다.
4. `HudController`가 `P-2b`에서 비워 둔 `levelLabel`에 현재 라운드 누적 SP(`hud.sp`)를 천단위 콤마로 표시하되, `VfxLab` UI 몫 측정(`LabRuntime.hudDriven`) 중에는 쓰기를 양보해 기존 4라벨 측정과 충돌하지 않는다.
5. `ko.json`·`en.json`에 `hud.sp`가 추가되고, `I18nKeyGuard` 영구 게이트와 `P2bCardLevelupCut` 회귀 테스트를 포함한 전체 검증(`pnpm wf verify`)이 오류 없이 통과한다.
6. 정본 2건을 동기화한다 — [`code-i18n.md`](../spec/code-i18n.md) §8.3의 `HudController` 코드 구동 라벨 수를 4로 갱신하고, [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §3.1·§6.1·기각된 대안의 일반 라운드 기본 타이머 기준을 최소 10분(`600`초)으로 갱신하고 용어를 `라운드`(`roundDurationSec`)로 통일한다.

### 1.3 범위 밖 (비목표)

- **세이브·정산 커밋(`SaveDataV1`·`StorageAdapter`·`SaveManager.commitRound`) 및 방어력(`PlayerDamageLogic.applyDefense`):** `P-3a` 범위다. 이번 슬라이스에서는 라운드 누적 SP를 `ExperienceManager`와 HUD에 표시하고, 라운드 종료 시 공중에 남은 미흡수 SP를 회수해 누적치 정합을 지키는 단계까지만 구현한다.
- **보스전 30초 타이머 · 일반 타이머 보스전 일시정지 배선(필요 시 타이머 순수 로직 분리) · 보스 활성 중 잡몹 SP 0 드랍 분기:** `P-3c` 범위다. 이번 슬라이스에서는 `player.json`의 `roundDurationSec`을 `GameManager`에 최소 변경으로 연결하고, `ExperienceManager`에서 `value <= 0` 드롭을 무시해 `P-3c`가 그대로 연결할 수 있는 토대만 마련한다.
- **정산 씬 개편(`ResultController`·`result.scene`) 및 `GameResult` 필드 교체:** `P-3d` 범위다.
- **스크립트·테스트 폴더 세분화 리팩토링(`F172`):** `P-2c` 완료 뒤 별도 슬라이스로 진행한다.
- **보관 백로그 점검 결과:** `backlog.md`·`backlog-implement.md`·`backlog-docs.md`에서 관련 키워드(`SP`·`XP`·`자석`·`병합`·`타이머`·`HudController`·`F164`)를 검색한 결과, 이번 슬라이스로 닫을 별도 보관 백로그 항목은 없다(`F164`는 이미 `backlog-implement-archive.md`에 폐기 기록됨).

---

## 2. 설계 대안 비교

### 2.1 활성 80개 초과 시 병합 방식

- **대안 A — 기존 활성 결정 2개를 1개로 합쳐 1개를 풀로 반환한 뒤 새 결정을 스폰:** 매 초과 드롭마다 풀 `release()`와 `acquire()`, 배열 삭제·추가가 반복되고 이웃 쌍 탐색 비용이 생긴다. 한 프레임에 광역 마법으로 30마리가 동시에 죽으면 불필요한 노드 활성 전환이 30번 연달아 일어난다.
- **대안 B (채택) — 신규 드롭을 기존 활성 결정 1개에 직접 합산(제자리 병합):** 활성 결정이 80개에 도달하면 새 노드를 `acquire()`하지 않고 기존 활성 결정 1개의 `xpValue`에 새 드롭량을 더한 뒤 고액 시각 단계를 올린다. 초과 시 풀 왕복과 노드 생성이 0건이라 활성 노드 수가 80개를 단 한 순간도 넘지 않으며, SP 총량 보존 법칙(`활성 결정 값 합 + 누적 흡수 SP === 총 드롭 SP`)도 단순하게 유지된다.

### 2.2 병합 대상 선정 기준 (최근접 · 최저액 결합)

- **대안 A — 전체 활성 결정 중 무조건 최저액 1개에 병합:** 화면 왼쪽 끝에서 죽은 적의 SP가 화면 오른쪽 끝의 저액 결정에 합쳐져 시각적 인과가 끊어진다.
- **대안 B — 전체 활성 결정 중 무조건 최근접 1개에 병합:** 같은 자리에서 여러 적이 죽을 때 이미 누적액이 큰 고액 결정 1개에만 무한히 쏠리고 바로 옆의 저액 결정은 합쳐지지 않는다.
- **대안 C (채택) — 군집 반경(`96px`) 내 최저액 우선, 없으면 전체 최근접(동거리 시 최저액):** 신규 스폰 위치 반경 `96px` 안에 활성 결정이 있으면 그중 금액이 가장 작은 결정(동액 시 최근접, 동거리 시 낮은 인덱스)에 병합한다. 반경 안에 결정이 없으면 전체 활성 결정 중 가장 가까운 결정(동거리 시 최저액, 동액 시 낮은 인덱스)에 병합한다. 한 번의 선형 순회($O(N)$, $N \le 80$)로 객체 할당 없이 결정적 결과를 낸다.

### 2.3 일반 라운드 타이머(`roundDurationSec`) 적용 방식과 기본 시간 10분(`600`초) 전환

- **기본 시간 결정 (60초 → 최소 10분 / `600`초):** 기존 피벗 로드맵 초안의 60초 기준은 한 판 플레이 타임으로 지나치게 짧다는 판단에 따라, 기본 일반 라운드 시간을 **10분(`600`초)** 으로 확정했다. 정본 [`pivot-roadmap.md`](../../planning/pivot-roadmap.md)의 60초 기준 서술도 함께 10분(`600`초) 기준으로 갱신한다.
- **대안 A — `GameManager`의 `@property gameDuration`만 `main.scene`에서 직접 `600`으로 편집:** 타이머 코드 변경은 0줄이지만, 씬 파일 수정과 수동 에디터 저장이 필요하고 이후 밸런스 조정이나 짧은 만료 테스트 때마다 씬을 열어야 한다.
- **대안 B — 별도 순수 모듈 `RoundTimerLogic.ts` 신설:** 보스전 일시정지 시그니처까지 미리 분리하는 방식이나, 보스 타이머 배선은 `P-3c` 범위여서 지금 시점에 단순 시간 데이터 연결만을 위해 새 스크립트·`.meta`·단위 테스트 파일을 추가하면 비용이 과하다.
- **대안 C (채택) — `player.json`에 `roundDurationSec: 600` 추가 + `GameManager`에서 직접 우선 적용:** `main.scene`에 직렬화된 `"gameDuration": 900`을 건드리지 않고 `@property gameDuration`을 폴백 필드로만 남긴다. `_onDataReady()`에서 `base.roundDurationSec`이 유한 양수면 `_roundDurationSec`으로 채택하고(누락·비정상 시 경고 후 `this.gameDuration` → `600` 폴백), `_snapshotResult()`의 생존 시간도 `this.gameDuration`이 아니라 `_roundDurationSec` 기준으로 계산한다. 이렇게 하면 씬 편집과 신규 타이머 파일 없이 최소 변경으로 10분(`600`초) 라운드 타이머와 JSON 데이터 상수화가 함께 적용되며, `this.gameDuration(900)`을 그대로 써서 10분 라운드 뒤 생존 시간이 `15:00`으로 찍히는 오류도 막는다.

### 2.4 라운드 종료 시 공중 미흡수 SP 결정 처리

- **대안 A — 라운드 종료 시 공중에 떠 있는 결정을 버림:** 종료 직전(예: `09:59.8`)에 처치한 적의 SP 결정이 라운드 종료와 함께 사라져, 마지막 순간 처치 보상이 증발한다.
- **대안 B (채택) — `goToResult()` 직전 미흡수 활성 결정 일괄 회수(`collectRemainingSp`):** `GameManager._snapshotResult()` 진입 시 `ExperienceManager.instance?.collectRemainingSp()`를 호출해 아직 흡수되지 않은 유효 활성 결정의 SP를 `collectedAmount`에 전액 합산하고 결정마다 흡수 완료로 표시한다. `GameOver`의 죽음 연출(0.8초) 동안에는 노드를 숨기지 않고 씬 전환 직전에만 정산하므로 정지 화면이 흔들리지 않으며, 상태가 이미 `GameOver`/`Victory`라 이중 흡수도 일어나지 않는다.

---

## 3. 상세 변경 명세

### 3.1 순수 로직 신설 — `SpCrystalLogic.ts`

> **쉬운 풀이:** SP 결정이 적 사망 위치에서 잠시 뜬 뒤 플레이어에게 점점 빠르게 날아들어 흡수되는 움직임과, 80개를 넘을 때 가까운 작은 결정끼리 고액 결정으로 합쳐지는 규칙을 엔진 없이 테스트할 수 있는 순수 함수로 만든다.

- **`game/assets/scripts/logic/SpCrystalLogic.ts` (신설, `cc` 비의존)**
  - 상수:
    - `MAX_ACTIVE_SP_CRYSTALS = 80`
    - `SP_MERGE_CLUSTER_RADIUS = 96`
    - `DEFAULT_SP_MAGNET_CONFIG`: `{ magnetDelaySec: 0.15, baseSpeed: 240, accel: 900, maxSpeed: 900 }`
  - `shouldSpawnSpCrystal(value: number): boolean`
    - 유한한 양수(`Number.isFinite(value) && value > 0`)일 때만 참을 반환한다. 0 이하·`NaN`·`Infinity` 입력을 조기 차단해 빈 노드 생성을 막고 향후 `P-3c` 보스전 일반 요괴 SP 0 드롭과 맞물리게 한다.
  - `stepSpCrystal(x, y, targetX, targetY, ageSec, dt, absorbRadius, config?): ISpCrystalStepResult`
    - 좌표·생성 후 경과 시간(`ageSec`)·`dt`에 `NaN`·`Infinity` 같은 비정상 값이 들어오거나 `dt <= 0`이면 이동하지 않고 미흡수(`absorbed: false`)를 반환한다.
    - 현재 거리가 `absorbRadius` 이하면 대기 구간(`magnetDelaySec`)과 무관하게 즉시 `absorbed: true`, 좌표 `(targetX, targetY)`를 반환한다.
    - `nextAge <= magnetDelaySec`이면 위치 유지(`absorbed: false`), 대기 구간을 넘기는 프레임에서는 초과 시간(`nextAge - magnetDelaySec`)만 비행 이동에 사용한다.
    - `speed = Math.min(maxSpeed, baseSpeed + accel * flySec)`, `step = speed * moveDt`로 이동하되 `dist - step <= absorbRadius`이면 중앙을 지나쳐 왕복 진동하는 현상(오버슈트)을 막기 위해 즉시 `absorbed: true`, `(targetX, targetY)`로 고정한다.
  - `selectSpMergeTarget(actives, spawnX, spawnY, maxActive = MAX_ACTIVE_SP_CRYSTALS, clusterRadius = SP_MERGE_CLUSTER_RADIUS): number | null`
    - `actives.length === 0`이거나 `actives.length < Math.floor(maxActive)`이면 `null`(신규 스폰 허용)을 반환한다.
    - 상한 도달·초과 시 단일 순회로 반경 `clusterRadius` 내 최저액 후보(동액 → 최근접 → 낮은 인덱스)와 전체 최근접 후보(동거리 → 최저액 → 낮은 인덱스)를 동시에 추적해 군집 내 후보가 있으면 우선 반환하고 없으면 전체 최근접 후보를 반환한다. 스폰 좌표에 `NaN`·`Infinity`가 들어오면 전체 최저액(동액 → 낮은 인덱스)으로 안전 폴백한다.
  - `resolveSpCrystalVisual(value: number): ISpCrystalVisual`
    - 누적 SP 수량(`value`) 단일 기준으로 고액 티어 3단계의 공통 스케일과 RGB 튜플을 모듈 상수에서 재할당 없이 돌려준다. `XPItem.prefab`(20px) 기준 적 미사일(24px/스프라이트 40×36px)과 시각적으로 겹치지 않게 전 티어 크기를 `scale: 0.6`(12×12px)으로 축소 통일하고 색으로만 티어를 구분한다:
      - 티어 0 (일반, `value < 60`): `scale: 0.6`, `colorRgb: [96, 220, 255]` (시안)
      - 티어 1 (중액, `value >= 60`): `scale: 0.6`, `colorRgb: [255, 214, 79]` (골드)
      - 티어 2 (대액, `value >= 200`): `scale: 0.6`, `colorRgb: [255, 112, 214]` (마젠타)

---

### 3.2 `XPItemController.ts` · `ExperienceManager.ts` SP 결정 전환

> **쉬운 풀이:** 기존 XP 아이템 프리팹과 매니저 배선을 그대로 유지한 채, 떨어진 SP 결정이 중앙 플레이어로 날아가 흡수되고 80개가 넘으면 기존 결정이 고액 색(골드·마젠타)으로 바뀌며 합쳐지게 바꾼다.

- **`game/assets/scripts/components/XPItemController.ts`**
  - `@ccclass('XPItemController')`와 기존 `@property`(`playerNode`, `xpValue`, `pickupRadius`) 이름을 유지해 `XPItem.prefab` 직렬화 참조를 깨뜨리지 않는다.
  - 모듈 상수 `TIER_COLORS: readonly [Color, Color, Color]`를 미리 생성해 매 프레임 `Color` 객체 할당을 없앤다.
  - `onLoad()`에서 `this._sprite = this.getComponent(Sprite);`를 1회 캐시한다.
  - `init(playerNode, spValue, getAbsorbRadius, onAbsorb)`에서 `_ageSec = 0`, `_absorbed = false`를 초기화하고 `_applyVisual()`로 전 티어 공통 스케일 `(0.6, 0.6, 1)`과 현재 누적 SP에 맞는 티어 색(일반 결정은 시안)을 적용해 풀 재사용 시 이전 고액 결정의 색이 남는 현상을 막는다. (Cocos 3.8 공식 `node.setScale(s, s, 1)`·`sprite.color = ...` API 사용 — Context7 확인 완료.)
  - `get isAbsorbed(): boolean`과 `mergeSp(amount: number): boolean`을 추가한다. `mergeSp`는 미흡수 상태이고 `shouldSpawnSpCrystal(amount)`가 참일 때만 `this.xpValue += amount`, `this._applyVisual()`을 수행한다.
  - `consumeUnabsorbed(): number`를 추가해 라운드 종료 정산 시 미흡수 결정의 `xpValue`를 멱등하게 1회 회수하고 `_absorbed = true`로 잠근다.
  - `update(dt: number)`는 진입부에서 `GameManager.instance`를 1회 호이스트해 `GameState.Playing`이 아니면 건너뛰고, `stepSpCrystal` 결과로 `this.node.setPosition(next.x, next.y, pos.z)`(3인자 오버로드, `Vec3` 할당 0건)를 갱신한 뒤 `next.absorbed`가 참이면 `_absorbed = true` 후 `_onAbsorb(this.xpValue, this.node, this)`를 호출한다.
- **`game/assets/scripts/systems/ExperienceManager.ts`**
  - `@ccclass('ExperienceManager')`와 공개 계약(`collectedAmount`, `addCollected`, `spawnXpItem`)을 유지해 `main.scene` 배선, `EnemyController`, `P2bCardLevelupCut.test.ts`와 100% 호환한다.
  - `private readonly _activeCrystals: XPItemController[] = [];`와 `get activeCrystalCount(): number`를 추가해 활성 SP 결정 목록을 소유한다.
  - `spawnXpItem(prefab, parent, pos, value, playerNode)`:
    - `shouldSpawnSpCrystal(value)`가 거짓이면 즉시 반환한다.
    - 먼저 유효하지 않거나 비활성·이미 흡수된 낡은 항목을 `_pruneActiveCrystals()`로 정리한다.
    - `_activeCrystals.length >= MAX_ACTIVE_SP_CRYSTALS`이면 `selectSpMergeTarget`으로 병합 대상을 골라 `target.mergeSp(value)`를 호출하고 새 노드 할당 없이 반환한다.
    - 상한 미만이면 풀에서 노드를 꺼내 위치를 설정하고 `ctrl.init(...)` 뒤 `_activeCrystals.push(ctrl)`로 등록한다.
  - `_absorb(spValue, node, ctrl)`는 대상을 찾아 끝 요소와 맞바꿔 제거하는 `_removeActive(ctrl)`로 활성 목록에서 빼고 `addCollected(spValue)`와 `_xpPool?.release(node)`를 실행한다.
  - `collectRemainingSp(): number`를 추가해 라운드 종료 시 `_activeCrystals`의 미흡수 SP를 전액 회수해 `collectedAmount`에 더하고 목록을 비운다.
  - `onDestroy()`에서 `_activeCrystals.length = 0`, `_xpPool = null`을 정리해 씬 리로드 시 낡은 참조를 차단한다.

---

### 3.3 `player.json` · `GameTypes.ts` · `GameManager.ts` 일반 라운드 타이머 데이터 연결

> **쉬운 풀이:** 씬에 15분으로 고정돼 있던 제한 시간 대신 `player.json`의 `roundDurationSec`(기본 600초, 10분)을 읽어 일반 라운드 시계와 생존 시간 통계를 돌린다.

- **`game/assets/resources/data/player.json`**
  - `"roundDurationSec": 600` 필드를 추가한다.
- **`game/assets/scripts/data/GameTypes.ts`**
  - `IPlayerBaseData`에 `roundDurationSec: number`를 추가하고, `pickupRadius`와 `GameResult.survivalSec` JSDoc을 현재 SP 결정·`roundDurationSec` 구조에 맞게 갱신한다.
- **`game/assets/scripts/systems/GameManager.ts`**
  - 모듈 상수 `DEFAULT_ROUND_DURATION_SEC = 600`을 추가한다.
  - `@property gameDuration: number = 900`은 `main.scene` 직렬화 호환 폴백으로 유지하고, 실제 적용 시간 `private _roundDurationSec: number = DEFAULT_ROUND_DURATION_SEC;`와 `get roundDurationSec(): number`를 추가한다.
  - `_onDataReady()`에서 `base.roundDurationSec`이 유한 양수(`Number.isFinite(base.roundDurationSec) && base.roundDurationSec > 0`)이면 `_roundDurationSec`으로 채택하고, 아니면 `warn`으로 데이터 누락을 알린 뒤 유한 양수 `this.gameDuration` → `DEFAULT_ROUND_DURATION_SEC` 순으로 폴백한다. 이어서 `this._gameTimer = this._roundDurationSec;`로 초기화한다.
  - `update(dt)`의 기존 `if (pausesGameTimer()) return;` 가드와 `this._gameTimer -= dt;` 만료 처리 흐름은 그대로 유지한다(실험실 정지 및 `Victory` 전이 보존).
  - `_snapshotResult()` 진입 시 `ExperienceManager.instance?.collectRemainingSp()`를 호출해 공중의 미흡수 SP를 회수하고, `GameResult.survivalSec = Math.max(0, Math.min(this._roundDurationSec, this._roundDurationSec - Math.max(0, this._gameTimer)))`로 생존 시간을 기록한다.

---

### 3.4 `HudController.ts` · `ko.json` · `en.json` · 정본 2건 동기화

> **쉬운 풀이:** `P-2b`에서 비워 둔 화면 왼쪽 아래 라벨 자리에 이번 판에서 모은 SP를 실시간으로 띄우고, 한·영 번역 사전과 다국어 정본·피벗 로드맵 정본을 현재 결정에 맞게 맞춘다.

- **`game/assets/resources/i18n/ko.json` · `game/assets/resources/i18n/en.json`**
  - `ko.json`에 `"hud.sp": { "message": "SP {amount}", "desc": "HUD 이번 라운드 누적 SP 표시. amount는 formatNumber가 산출한 천단위 콤마 숫자 문자열", "params": ["amount"] }` 추가.
  - `en.json`에 `"hud.sp": "SP {amount}"` 추가.
- **`game/assets/scripts/ui/HudController.ts`**
  - `ExperienceManager` import를 복원하고 `_updateSpInfo()`를 추가해 `update()`에서 호출한다.
  - `_updateSpInfo()`는 `if (LabRuntime.hudDriven || !this.levelLabel) return;`으로 `VfxLab` UI 측정 시 쓰기를 양보하고, 일반 플레이에서는 `const next = this._t('hud.sp', { amount: formatNumber(xp.collectedAmount) });`가 현재 `this.levelLabel.string`과 다를 때만 대입한다.
  - `P-2b`의 빈 문자열 강제 정리 분기(`if (this.levelLabel && !LabRuntime.hudDriven && this.levelLabel.string !== '')`)를 `_updateSpInfo()`로 대체한다. `onLoad()`의 `this.levelLabel.string = ''`은 `ExperienceManager` 준비 전 씬 플레이스홀더(`"LevelLabel"`) 노출 방어를 위해 유지한다.
- **`tests/logic/P2bCardLevelupCut.test.ts`**
  - 247행의 `HudController` 금지 import 목록에서 `ExperienceManager`를 제외해(`['barFillStartX', 'GameState']`) `P-2c` SP 라벨 재연결을 반영한다.
- **`docs/development/spec/code-i18n.md` (`wf canon-done` 등록)**
  - `§8.3` 표의 `main.scene` 행에서 `HudController 3 · PauseController 4`를 `HudController 4 · PauseController 4`로 갱신한다.
- **`docs/planning/pivot-roadmap.md` (`wf canon-done` 등록)**
  - `§3.1` 일반 라운드 타이머 설명의 60초 기준을 기본 10분(`600`초) 이상·밸런스에 따라 조정으로 갱신하고, 문서 전반의 `런`(`runDurationSec`) 용어를 `라운드`(`roundDurationSec`)로 통일한다.
  - `§6.1` 2단 실패 분기 예시의 60초 표현을 제한 시간으로 일반화한다.
  - 최하단 `## 기각된 대안`에 `- **일반 라운드 기본 타이머 60초 단축안** (2026-12-18 반전) — 한 판 플레이 타임이 지나치게 짧아 최소 10분(600초) 기준으로 전환` 항목을 추가한다.
- **`docs/development/next-up.md` (`pr-ready` 단계에서 수행)**
  - `PR 승인` 뒤 `pr-ready` 단계에서 `P-2c` 항목을 정리해 다음 대기 항목(`F172`)이 최상단이 되도록 갱신한다.

---

## 4. 테스트 및 검증 전략

### 4.1 `qa-setup` 필수 산출물

- **QA 문서:** `docs/qa/p2c-sp-crystal-timer-test.md` 작성(`game/**` 변경이 있으므로 필수).
- **RED → GREEN 신규 단위 테스트 1종:**
  1. **`tests/logic/P2cSpCrystalTimer.test.ts`:**
     - `shouldSpawnSpCrystal`: 양수 통과, `0`·음수·`NaN`·`Infinity` 차단.
     - `stepSpCrystal`:
       - 대기 구간(`ageSec < magnetDelaySec`) 위치 유지 및 반경 내 즉시 흡수.
       - 대기 경계 초과 프레임에서 초과분 `moveDt`만 이동하는 정밀도 검증.
       - 가속 비행 및 `maxSpeed` 클램프 검증.
       - 큰 `dt`에서 중앙을 지나치지 않는 오버슈트 방지 흡수 검증.
       - `dt <= 0`이거나 좌표·경과 시간(`ageSec`)·`dt`에 `NaN`·`Infinity`가 들어올 때의 안전 가드.
     - `selectSpMergeTarget`:
       - 빈 배열·상한(80개) 미만일 때 `null` 반환(신규 스폰).
       - 정확히 80개·초과 시 군집 반경(`96px`) 내 최저액 우선 선정 및 동액→최근접→낮은 인덱스 결정적 동률 해소.
       - 군집 반경 내 결정이 없을 때 전체 최근접 선정 및 동거리→최저액→낮은 인덱스 동률 해소.
       - 200개 연속 드롭 시뮬레이션에서 활성 결정 수 `<= 80` 불변식과 SP 총량 100% 보존 불변식 검증.
       - 스폰 좌표에 `NaN`·`Infinity`가 들어오거나 음수 상한이 주어질 때의 안전 폴백.
     - `resolveSpCrystalVisual`: 누적 SP 단일 기준 티어 0(60 미만) / 티어 1(60 이상) / 티어 2(200 이상)의 공통 스케일(`0.6`)·티어별 RGB 및 비정상 입력 방어.
     - 데이터·i18n 계약: `player.json`의 유한 양수 `roundDurationSec` 존재(기본 `600`) 및 `ko.json`·`en.json`의 `hud.sp` 엔트리 존재 확인.

### 4.2 수동 인게임 검증 및 `.meta` 처리 (`user-verification`)

- 신규 스크립트 1개(`SpCrystalLogic.ts`)의 `.meta` 파일은 AI가 직접 만들지 않는다([`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1). `user-verification`에서 사용자가 Cocos Creator 3.8 에디터를 열어 `.meta`를 자동 생성한 뒤 아래 항목을 확인한다.
  1. `main.scene`과 `XPItem.prefab`을 수정하지 않은 상태에서 에디터 콘솔 `Missing Script` 경고 0건 확인.
  2. 일반 플레이 실행 시 HUD 타이머가 `10:00`(600초)에서 카운트다운되고, 왼쪽 아래 라벨이 `SP 0`으로 시작해 적 처치 시 결정이 중앙으로 자석 비행하며 흡수될 때마다 SP가 오르는지 확인.
  3. 라운드 종료 및 생존 시간 정합성 확인 — 사망(HP 0)으로 결과 화면(`result.scene`) 전환 시 생존 시간이 `15:00` 기준 오차 없이 실제 경과 시간으로 표시되는지 확인(만료 승리 경로를 즉시 확인하려면 검증 중 `player.json`의 `roundDurationSec`을 임시 단축해 만료·생존 시간 일치 확인 후 `600`으로 복원).
  4. 실험실 호환 확인 — `?lab=font`에서 타이머가 정지(`pausesGameTimer()`)하고 콘솔 오류가 0건이며, `?lab=measure&off=ui&font=UiSans&weight=500`에서 `LabRuntime.hudDriven` 4라벨 측정이 충돌 없이 진행되고, `?lab=compare&method=ga`가 콘솔 오류 0건으로 동작하는지 확인.
- `PR 승인` 뒤 `approve-pr` 실행 전에 신규 `.meta` 1개를 커밋·푸시하고 `pnpm wf check-meta` 통과를 확인한다.

---

## 5. 위험 요소와 대응

| 위험 | 원인·증상 | 대응 |
|---|---|---|
| `main.scene`의 `"gameDuration": 900`이 타이머를 덮어씀 | Cocos 인스펙터 직렬화 값이 스크립트 기본값보다 우선함 | `GameManager._onDataReady()`에서 `player.json`의 유한 양수 `roundDurationSec`(600)을 우선 적용하고 `_snapshotResult()`도 `_roundDurationSec` 기준으로 계산 |
| 폰트 판정 화면 실행 중 결과 화면 전환 | `?lab=font`는 장시간 열어 두고 비교할 수 있음 | `GameManager.update()`의 기존 `if (pausesGameTimer()) return;` 가드를 그대로 유지해 `?lab=font` 타이머 정지 보존 |
| 풀 재사용 SP 결정의 색 오염 | 고액 결정(티어 1·2)이 풀에 반환됐다가 다음 일반 결정으로 재사용될 때 골드·마젠타 색이 남음 | `XPItemController.init()`에서 매번 `_applyVisual()`로 현재 누적 SP에 맞는 공통 스케일(`0.6`)·티어 색(일반은 시안)으로 초기화 |
| `VfxLab` UI 측정과 `HudController` SP 라벨 충돌 | 두 컴포넌트가 동시에 `levelLabel.string`을 덮어쓰면 프레임당 문자열 갱신 횟수가 흔들림 | `_updateSpInfo()` 진입부에서 `if (LabRuntime.hudDriven) return;` 가드 유지 |
| `P2bCardLevelupCut.test.ts` 회귀 실패 | `HudController`가 `ExperienceManager`를 다시 import하면 기존 금지 import 단언이 실패함 | 247행 배열에서 `ExperienceManager`만 제거하고 나머지 절단 단언은 전부 유지 |

---

## 6. 독립 코드 리뷰어 선택

이번 슬라이스는 신규 순수 알고리즘(`SpCrystalLogic` 자석 물리·80 상한 병합)과 `player.json` 라운드 타이머 연결, 기존 씬·프리팹·실험실 호환을 함께 다루는 중소규모 기능 구현이다([`ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)).

- **선택지 1 (`gpt`):** `pnpm wf set-reviewer gpt` — 구현과 다른 모델 계열의 시각으로 병합 경계·타이머 회귀·문서 정합성을 점검한다(할당량 소진·오류 시 `gemini`로 자동 폴백).
- **선택지 2 (`gemini`):** `pnpm wf set-reviewer gemini` — 직전 `P-2a`·`P-2b`와 동일하게 독립 읽기 전용 서브에이전트(`high` 이상)로 바로 검토한다.
- **확정값:** `gemini` (`pnpm wf set-reviewer gemini` 기록 완료).
