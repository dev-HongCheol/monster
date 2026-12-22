# 실험실 코드 분리 1단계 — 코어 포트 도입과 본편 6개 파일 결합 제거 (`F153a`)

> 게임 본편 코드가 실험실 구현을 직접 불러오지 않도록 순수 포트(`LabPort`)를 세우고, `DataManager`·`GameManager`·`WaveManager`·`EnemySpawner`·`EnemyController`·`HudController` 여섯 파일의 실험실 결합을 분리한다.

- **작성일:** 2026-12-22
- **브랜치:** `feat/f153a-lab-boundary-core`
- **상태:** 계획 검토 중
- **대상 백로그:** `F153` 전반부([`next-up.md`](../next-up.md) §1 1순위, 상세 [`2026-12-22-pre-p3-backlog-cleanup-plan.md`](2026-12-22-pre-p3-backlog-cleanup-plan.md#5-1-f153)) — 후속 `F153b`에서 `SpellCaster.ts` 분리 및 `LabRuntime.ts` 이동으로 완결
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md#폴더-구조) — 게임 본편이 `logic/shared/LabPort.ts` 단일 포트만 경유하고 실험실 모듈 직접 참조를 금지하는 경계 규칙을 추가한다
- **코드 리뷰어:** `gpt` (`codex exec` — 본편 핵심 시스템 6개 경계 리팩토링과 엔진 부트스트랩 도입)

---

## 1. 배경과 목표

### 1-1. 문제 정의

`F172a`에서 실험실 파일은 `components/lab/`(7개)과 `logic/lab/`(5개)으로 정리됐지만, `systems/LabRuntime.ts`가 여전히 `systems/`에 남아 있고 게임 본편 7개 파일이 실험실 모듈을 직접 불러온다.

- `systems/DataManager.ts`: `UiFontProbeLogic`, `VfxRecipeLogic`, `LabRuntime` 직접 참조
- `systems/EnemySpawner.ts`: `VfxRecipeLogic`(`COMPARE_LIVE_HALF`·`measureSpawnPoint`), `LabRuntime` 직접 참조
- `systems/GameManager.ts`: `LabRuntime`(`isLabStage`·`pausesGameTimer`) 직접 참조
- `systems/WaveManager.ts`: `LabRuntime`(`isLabStage`) 직접 참조
- `components/enemy/EnemyController.ts`: `LabRuntime`(`isLabStage`) 직접 참조
- `ui/HudController.ts`: `LabRuntime`(`hudControl`·`hudDriven`) 직접 참조
- `components/spell/SpellCaster.ts`: `VfxRecipeLogic`, `LabRuntime`, `components/lab/` 5개 컴포넌트 직접 참조 (`F153b` 대상)

*(참고: 백로그 요약에 포함됐던 `SpawnGeometry.ts`의 1건은 주석 언급일 뿐 실제 코드 참조가 아니다.)*

이 구조에는 두 가지 문제가 있다. 첫째, 새 실험 모드를 추가하거나 실험실 내부 구조를 고칠 때마다 게임 본편의 여러 파일에 분기와 참조가 늘어난다. 둘째, 본편 코드가 실험실 코드를 정적으로 불러오는 한 `F137`(공개 빌드에서 실험실 제외)에서 실험실 폴더를 빌드에서 뺐을 때 본편 컴파일이 깨진다.

### 1-2. 분할 기준 (`F153a` vs `F153b`)

본편 7개 파일과 `LabRuntime` 이전, `SpellCaster`의 VFX 싱크·비교판 호스트 추상화까지 한 번에 바꾸면 핵심 변경 파일이 15개 안팎으로 늘어나 작은 PR 원칙(핵심 5~8개, 300~400줄)을 넘는다. 또한 `SpellCaster`가 아직 `systems/LabRuntime.ts`를 참조하는 동안 `LabRuntime.ts`를 먼저 옮기면 `SpellCaster`와 실험실 컴포넌트 4개까지 이중으로 건드리게 된다.

따라서 `F153`을 두 슬라이스로 나눈다.

1. **`F153a` (본 슬라이스 — `f153a-lab-boundary-core`):**
   - 순수 포트 `logic/shared/LabPort.ts`와 자동 등록 부트스트랩 `components/lab/LabBootstrap.ts`를 도입한다.
   - `systems/LabRuntime.ts`에 포트 구현 팩토리 `createCoreLabBridge()`를 추가한다.
   - `SpellCaster.ts`를 제외한 본편 6개 파일(`DataManager`·`GameManager`·`WaveManager`·`EnemySpawner`·`EnemyController`·`HudController`)의 실험실 직접 참조를 `LabPort` 호출로 전환한다.
   - 포트 동작 단위 테스트와 본편→실험실 직접 참조를 막는 TypeScript AST 가드 테스트(`SpellCaster.ts` 1건만 `F153b` 임시 예외 허용)를 추가한다.
2. **`F153b` (연속 후속 — `f153b-lab-boundary-caster`):**
   - `SpellCaster.ts`의 실험실 로드아웃·시드·컴포넌트 부착·VFX 싱크·`vfxOff` 경로를 `LabPort`와 `LabBootstrap.ts`로 옮긴다.
   - 본편에서 `LabRuntime` 참조가 0건이 되는 시점에 `systems/LabRuntime.ts`와 `.meta`를 `logic/lab/LabRuntime.ts`로 이동하고, 실험실 4개 파일과 테스트의 경로를 갱신한다.
   - AST 가드에서 `SpellCaster.ts` 임시 예외를 제거하고 `code-conventions.md` 폴더 목록에서 `LabRuntime` 위치를 갱신해 `F153`을 완료한다.

### 1-3. 성공 기준

1. 본편 6개 파일(`DataManager`·`GameManager`·`WaveManager`·`EnemySpawner`·`EnemyController`·`HudController`)에서 `logic/lab/*`, `components/lab/*`, `systems/LabRuntime` 참조가 0건이고 오직 `logic/shared/LabPort`만 참조한다.
2. `logic/shared/LabPort.ts` 자체는 외부 모듈(`cc`, `lab/`, `systems/` 포함)을 단 하나도 불러오지 않으며, 미등록 상태에서는 기본 no-op 구현체(`NOOP_LAB_BRIDGE`)로 일반 게임 동작을 100% 유지한다.
3. Cocos Creator 3.8의 일반 스크립트 자동 로드(`prerequisite-imports`)를 통해 `components/lab/LabBootstrap.ts`가 씬 `onLoad` 전에 `registerLabBridge(createCoreLabBridge())`를 실행하므로, 기존 씬(`.scene`)·프리팹(`.prefab`)을 수정하지 않아도 실험실 3종(`?lab=measure`, `?lab=compare`, `?lab=font`)과 일반 게임이 기존과 동일하게 동작한다.
4. `tests/game/shared/F153aLabBoundaryCore.test.ts`가 포트 기본값·브리지 실구현·HUD 핸들 소유권·재진입·AST 경계 가드를 모두 검증하고, 통합 검사(`pnpm wf verify`)가 통과한다.

### 1-4. 범위 밖 (비목표)

- `SpellCaster.ts` 분리 및 `systems/LabRuntime.ts` → `logic/lab/LabRuntime.ts` 이동 (`F153b`에서 수행한다).
- `components/lab/` 기존 7개 파일(`VfxLab`·`FontProbe`·`VfxCompareBoard`·`LabFontLoader`·`LabVfxSink`·`StatusVfxOverlay`·`VfxFactory`) 내부 수정.
- 실험실 런타임 동작 변경 — `F152`(비교판 타이머 정지), `F154`(`parseLabUrl` 분리), `F157`의 미수정 파일 주석·오류 문구(b·c), `F137`(공개 빌드 제외 절차 구현).
- 씬(`.scene`), 프리팹(`.prefab`), 기존 `.meta` 파일 변경. (신규 `.ts` 파일 2개의 `.meta`는 사용자 검증 중 Cocos 에디터가 자동 생성한 뒤 `PR승인` 후 커밋한다.)

---

## 2. 대안 비교와 설계 점검

### 2-1. 아키텍처 대안 비교

| 대안 | 구조 | 장단점 | 판정 |
|---|---|---|---|
| **A. 정적 게이트웨이 (`systems/LabEntry.ts`)** | 본편이 `LabEntry`를 부르고, `LabEntry`가 `VfxLab`·`VfxRecipeLogic`·`LabRuntime`을 정적으로 import | 구현은 단순하나 본편에서 실험실로 가는 전이적 import가 끊기지 않아 `F137`에서 실험실 폴더를 빼려면 `LabEntry`를 빌드마다 교체해야 한다. 또한 `cc`를 import하면 Vitest와 `tsconfig.tests.json` 밖으로 밀린다 | 미채택 |
| **B. 씬 컴포넌트 부트스트랩 (`main.scene`에 `LabBootstrap` 부착)** | `LabPort`는 순수 인터페이스로 두고, `main.scene`에 실험실 부트스트랩 컴포넌트를 추가해 `onLoad`에서 등록 | `main.scene`을 수정해야 하고, 공개 빌드에서 실험실 폴더를 뺄 때 씬에 누락 스크립트(missing script) 경고가 남으며, `DataManager.onLoad`와 컴포넌트 `onLoad` 실행 순서(`executionOrder`) 경합을 별도 관리해야 한다 | 미채택 |
| **C. 순수 포트(`logic/shared/LabPort.ts`) + 모듈 자동 자가 등록(`components/lab/LabBootstrap.ts`)** | 본편은 외부 의존성 0건인 `LabPort`만 참조한다. 실험실 쪽 `LabBootstrap`이 Cocos 3.8의 `prerequisite-imports` 시점에 `registerLabBridge()`를 호출한다 | 본편→실험실 전이적 의존성이 0건이 되어 `F137`에서 `lab/` 폴더를 빼도 본편·씬 수정 없이 `NOOP_LAB_BRIDGE`로 컴파일·동작한다. `LabPort`가 순수 TS라 Vitest·`tsconfig.tests.json` 정식 검증을 받으며, 모든 일반 스크립트가 씬 `onLoad` 전에 로드되므로 실행 순서 경합이 없다 | **채택** |

### 2-2. Cocos Creator 3.8 엔진 검증 근거

Context7 공식 매뉴얼(`/websites/cocos_creator_manual_en/3.8`, `scripting/modules/index.html`)과 현재 프로젝트의 프리뷰 번들 레코드(`game/temp/programming/packer-driver/targets/preview/main-record.json`)를 대조해 아래 사실을 확인했다.

1. **일반 스크립트 자동 실행:** Cocos Creator 3.8은 엔진 모듈 → 플러그인 스크립트 → 일반 스크립트(`cce:/internal/x/prerequisite-imports`) 순으로 프로젝트 안의 모든 일반 스크립트를 씬 `onLoad()`보다 먼저 로드·평가한다. `@ccclass`가 없는 일반 TS 모듈(`LabFontLoader.ts`, `VfxFactory.ts`)도 동일하게 포함된다.
2. **`DEV` 매크로 미사용 이유:** `cc/env`의 `DEV`로 실험실 등록을 막으면 릴리즈(비-디버그) 웹 빌드에서 실제 프레임 시간을 재는 `?lab=measure` 프로파일링까지 함께 막힌다. 따라서 개발·릴리즈 여부가 아니라 실험실 모듈 포함 여부(`LabBootstrap` 존재 시 자동 등록, 제외 시 `NOOP_LAB_BRIDGE`)로 분리한다.
3. **`.meta` 및 UUID 안전성:** 기존 파일을 이동·삭제하지 않고 신규 TS 파일 2개(`logic/shared/LabPort.ts`, `components/lab/LabBootstrap.ts`)만 추가한다. 신규 파일의 `.meta`는 AI가 만들지 않고 사용자 검증 중 Cocos 에디터가 자동 생성한 파일을 커밋한다([`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1).

### 2-3. 데이터 흐름·상태 소유권·경계 조건 점검

1. **초기화 실행 순서:**
   - (모듈 로딩 단계) `prerequisite-imports`가 `components/lab/LabBootstrap.ts`를 평가 → `registerLabBridge(createCoreLabBridge())` 완료.
   - (씬 `onLoad` 동기 단계) `HudController.onLoad()` → `getLabBridge().registerHudControl(handle)`로 `LabRuntime.hudControl` 등록. `DataManager.onLoad()` → 비동기 `_loadAll()` 시작.
   - (비동기 데이터 로드 완료 직전) `DataManager._loadAll()`이 게임 JSON 4종 로드 뒤 `await getLabBridge().resolveLab((p) => this._load(p), search)` 호출 → `LabRuntime.mode`·`errors`·`recipes`·`fontProbe`·`recipeHash` 확정 → `this._isReady = true` 및 `onReady` 콜백 발화.
2. **비실험실 경로 성능·할당 무영향:**
   - 일반 게임(`?lab` 없음)에서 `resolveLab`은 `!hasLabParam(search)`로 즉시 반환해 `vfx-lab`·`font-probe` 리소스 로드를 시도하지 않는다.
   - `EnemySpawner._spawnEnemy`는 `lab.isLabStage()`를 먼저 확인해 일반 게임에서는 스폰 컨텍스트 객체 할당과 추가 난수 호출을 하지 않는다.
3. **씬 리로드·재진입·실패 안전성:**
   - `resolveLab`에 `lab` 파라미터가 없는 `search`가 들어오면 `LabRuntime`의 URL 파생 필드 5개(`mode`·`errors`·`recipes`·`fontProbe`·`recipeHash`)를 꺼진 기본값으로 되돌려 이전 상태 누출을 막는다. 이때 `HudController.onLoad()`가 먼저 등록했을 수 있는 `hudControl`은 건드리지 않는다.
   - `vfx-lab`·`font-probe` 로드가 실패해도 내부 `try/catch`로 흡수해 게임 본편 데이터 로드를 중단시키지 않는다.
   - `registerHudControl(handle)`은 해제 함수(`() => void`)를 반환하며, 해제 시 현재 `LabRuntime.hudControl === handle`일 때만 `null`로 비운다. 씬 리로드 중 새 `HudController`가 먼저 등록된 뒤 옛 `HudController.onDestroy()`가 실행돼도 새 핸들을 덮어 지우지 않으며, 해제 함수를 두 번 불러도 안전하다.
4. **`SpellCaster.ts` 공존 호환성 (`F153a`~`F153b` 사이):**
   - `createCoreLabBridge()`는 기존 `systems/LabRuntime.ts`의 단일 `LabRuntime` 상태를 그대로 읽고 쓴다. 따라서 `F153b` 전까지 `LabRuntime`을 직접 참조하는 `SpellCaster.ts` 및 `components/lab/*` 7개 파일과 상태 불일치가 생기지 않는다.

---

## 3. 구현 상세 사양

### 3-1. `game/assets/scripts/logic/shared/LabPort.ts` (신규)

> **쉬운 풀이:** 게임 본편 코드가 실험실의 존재나 내부 구현을 알지 못해도 필요한 질문("지금 실험 판인가?", "HUD 글자를 양보할까?", "적 스폰 자리를 대신 정할까?")만 던질 수 있는 단일 창구를 만든다. 실험실이 빠져 있으면 창구는 자동으로 일반 게임용 기본값만 돌려준다.

- 외부 import 0건 (`cc`, `logic/lab/*`, `components/lab/*`, `systems/*` 모두 금지).
- 공개 타입:
  - `ILabPoint2D`: `{ x: number; y: number }`
  - `ILabHudControl`: `{ setActive: (active: boolean) => void; labels: { hp: unknown; wave: unknown; timer: unknown; level: unknown; spellSlots: unknown[] } }`
  - `ILabSpawnContext`: `{ playerPos: Readonly<ILabPoint2D>; viewHalfW: number; viewHalfH: number }`
  - `LabJsonLoader`: `<T>(resourcePath: string) => Promise<T>`
  - `ILabBridge`:
    - `resolveLab(loadJson: LabJsonLoader, search: string): Promise<void>`
    - `isLabStage(): boolean`
    - `pausesGameTimer(): boolean`
    - `getTargetAlive(): number`
    - `pickSpawnPoint(ctx: ILabSpawnContext, u: number, v: number): ILabPoint2D | null`
    - `isHudDriven(): boolean`
    - `registerHudControl(handle: ILabHudControl): () => void`
- 공개 값·함수:
  - `NOOP_LAB_BRIDGE: Readonly<ILabBridge>` (`Object.freeze` 적용, `resolveLab` 즉시 완료·불리언 모두 `false`·`getTargetAlive` `0`·`pickSpawnPoint` `null`·`registerHudControl` no-op 해제 함수 반환)
  - `getLabBridge(): ILabBridge`
  - `registerLabBridge(bridge: ILabBridge): void`
  - `resetLabBridge(): void`

*(참고 — `F153b` 확장 예고: `F153b`에서는 이 `ILabBridge`에 `SpellCaster`용 메서드 4종 — 시작 마법 목록 해석, 디버그 강화 시드 해석, `isVfxOff()`, 캐스터 실험실 마운트/싱크 반환 — 을 추가하며 기존 7개 메서드의 시그니처는 깨지 않는다.)*

### 3-2. `game/assets/scripts/systems/LabRuntime.ts` 확장 및 `game/assets/scripts/components/lab/LabBootstrap.ts` (신규)

> **쉬운 풀이:** 기존 실험실 상태(`LabRuntime`)를 새 창구 규격에 맞춰 연결하는 순수 브리지 생성기를 만들고, 게임이 켜질 때 실험실 폴더가 스스로 창구에 등록되도록 얇은 시동 파일 하나를 둔다.

- **`systems/LabRuntime.ts`:**
  - `LabRuntime` 객체와 기존 헬퍼(`isMeasureMode`, `isLabStage`, `isFontProbeMode`, `labVfxEnabled`, `pausesGameTimer`, `isCompareMode`)는 그대로 유지한다.
  - `hudControl` 필드 타입을 `ILabHudControl | null`로 맞춰 포트와 단일 정의를 공유한다.
  - `createCoreLabBridge(): ILabBridge`를 추가한다:
    - `resolveLab(loadJson, search)`: `!hasLabParam(search)`이면 `mode`·`errors`·`recipes`·`fontProbe`·`recipeHash`만 기본값으로 리셋하고 즉시 반환한다. `lab` 파라미터가 있으면 `data/vfx-lab`(실패 시 경고 후 `null`)과 `data/font-probe`(실패 시 빈 파싱 결과)를 읽어 `parseLabUrl` 결과를 `LabRuntime`에 기록한다.
    - `isLabStage` / `pausesGameTimer` / `getTargetAlive` / `isHudDriven`: 기존 함수와 필드를 위임한다.
    - `pickSpawnPoint(ctx, u, v)`: `!isLabStage()`이면 `null`을 반환하고, 참이면 비교판 여부에 따라 `COMPARE_LIVE_HALF` 또는 `(ctx.viewHalfW, ctx.viewHalfH)` 범위로 `measureSpawnPoint` 결과를 반환한다.
    - `registerHudControl(handle)`: `LabRuntime.hudControl = handle`로 저장하고 `LabRuntime.hudControl === handle`일 때만 `null`로 되돌리는 해제 함수를 반환한다.
- **`components/lab/LabBootstrap.ts` (신규):**
  - `bootstrapLab(): void`를 export하고 모듈 최상위에서 1회 호출해 `registerLabBridge(createCoreLabBridge())`를 실행한다.
  - 파일 최상단에 Cocos `prerequisite-imports` 자동 로딩과 `F137` 공개 빌드 제외 시 동작 인과를 설명하는 주석을 적는다.

### 3-3. 본편 6개 파일의 실험실 결합 제거

> **쉬운 풀이:** 데이터 로더·게임 매니저·웨이브 매니저·적 스포너·적 개체·HUD 여섯 파일에서 실험실 전용 모듈 참조를 모두 걷어 내고, 오직 `LabPort` 창구 하나만 부르게 바꾼다. 일반 플레이와 실험 판 모두 겉으로 보이는 동작은 달라지지 않는다.

1. **`systems/DataManager.ts`:**
   - `UiFontProbeLogic`, `VfxRecipeLogic`, `LabRuntime` import 3줄과 `_resolveLab()` 메서드를 제거한다.
   - `getLabBridge`를 `../logic/shared/LabPort`에서 불러와 `_loadAll()` 안에서 `const search = typeof location === 'undefined' ? '' : location.search; await getLabBridge().resolveLab(<T>(p: string) => this._load<T>(p), search);`로 위임한다.
2. **`systems/GameManager.ts`:**
   - `LabRuntime` import를 `../logic/shared/LabPort`의 `getLabBridge`로 교체한다.
   - `update()`의 `pausesGameTimer()` → `getLabBridge().pausesGameTimer()`, `damagePlayer()`·`damagePlayerContact()`의 `isLabStage()` → `getLabBridge().isLabStage()`로 바꾼다.
3. **`systems/WaveManager.ts`:**
   - `LabRuntime` import를 `../logic/shared/LabPort`의 `getLabBridge`로 교체하고, `update()`의 `isLabStage()` → `getLabBridge().isLabStage()`로 바꾼다.
4. **`components/enemy/EnemyController.ts`:**
   - `LabRuntime` import를 `../../logic/shared/LabPort`의 `getLabBridge`로 교체한다.
   - `takeDamage()`·`_move()`·`_fireProjectile()` 3곳의 `isLabStage()`를 `getLabBridge().isLabStage()`로 바꾼다. 바꾼 `takeDamage()` 위 주석의 `실험 판(측정 · 비교판)`은 폰트 판정 화면을 포함한 실제 의미(`실험 판`)로 함께 맞춘다.
5. **`systems/EnemySpawner.ts`:**
   - `VfxRecipeLogic`(`COMPARE_LIVE_HALF`, `measureSpawnPoint`)과 `LabRuntime`(`isCompareMode`, `isLabStage`, `LabRuntime`) import를 모두 제거하고 `../logic/shared/LabPort`의 `getLabBridge`만 불러온다.
   - `update()`에서 `const lab = getLabBridge();`를 한 번 받아 `if (lab.isLabStage()) { this._fillToTarget(gm, wm.waveNumber, viewHalfW, viewHalfH, lab); return; }`으로 호출한다.
   - `_fillToTarget()`은 `lab.getTargetAlive() - gm.enemies.length`를 쓰고, 바꾼 메서드 JSDoc을 포트 기준으로 현행화한다.
   - `_spawnEnemy()`는 `lab.isLabStage()`가 참일 때만 `lab.pickSpawnPoint({ playerPos: { x: playerPos.x, y: playerPos.y }, viewHalfW, viewHalfH }, Math.random(), Math.random()) ?? offViewSpawnPoint(field, Math.random())`를 사용하고, 거짓일 때는 기존 `offViewSpawnPoint(field, Math.random())`를 그대로 실행한다.
6. **`ui/HudController.ts`:**
   - `LabRuntime` import를 `../logic/shared/LabPort`의 `getLabBridge`로 교체한다.
   - `_labHandle` 필드를 `private _unregisterLabHud: (() => void) | null = null;`로 바꾼다.
   - `_registerLabHandle()`은 `this._unregisterLabHud = getLabBridge().registerHudControl({ ... });`로 등록하고, `onDestroy()`에서 `this._unregisterLabHud?.(); this._unregisterLabHud = null;`로 해제한다.
   - `_updateHp()`, `_updateWaveInfo()`, `_updateSpInfo()`의 `LabRuntime.hudDriven`을 `getLabBridge().isHudDriven()`으로 교체한다.

### 3-4. 정본 갱신 (`docs/development/spec/code-conventions.md`)

> **쉬운 풀이:** 앞으로 새 코드를 쓰는 사람과 AI가 실험실 파일을 직접 불러오지 않고 `LabPort` 창구만 쓰도록 개발 정본의 폴더 구조 절에 경계 규칙을 적어 둔다.

- `docs/development/spec/code-conventions.md`의 `폴더 구조` 절에서:
  - `logic/shared/` 설명에 실험실 포트(`LabPort`)를 포함한다.
  - 하위 도메인 운영 기준 아래에 **실험실 경계 규칙** 1문단을 추가한다: 게임 본편 코드는 실험실 모듈(`logic/lab/`·`components/lab/`)을 직접 참조하지 않고 순수 포트 `logic/shared/LabPort.ts`를 통해서만 연동하며, 실험실 구현은 `components/lab/LabBootstrap.ts`가 모듈 로드 시 포트에 자가 등록한다. 이 경계는 AST 가드 테스트가 검사한다. (`systems/` 목록의 `LabRuntime` 표기는 실제 이동이 일어나는 `F153b`에서 갱신한다.)

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:**
   - `docs/qa/f153a-lab-boundary-core-test.md`를 작성한다(자동 테스트 항목 + Cocos 에디터에서 일반 게임 및 `?lab=measure`·`?lab=compare`·`?lab=font` 인게임 확인 항목, 신규 `.meta` 2개 생성 확인 포함).
   - `tests/game/shared/F153aLabBoundaryCore.test.ts`를 먼저 작성해 RED를 확인하고 `pnpm wf ready-impl`로 진입한다.
     - 테스트 1: `LabPort` 기본값(`NOOP_LAB_BRIDGE`) · `registerLabBridge` · `resetLabBridge` 계약
     - 테스트 2: `createCoreLabBridge()` — `resolveLab` URL 유무/오류 흡수/상태 리셋(`hudControl` 보존), `pickSpawnPoint`(미활성 `null`·측정·비교판 `COMPARE_LIVE_HALF`·`startBlocked`), `getTargetAlive`·`isHudDriven`, `registerHudControl` 씬 리로드 겹침 소유권 및 중복 해제 멱등성
     - 테스트 3: TypeScript AST 경계 가드 — `LabPort.ts` 외부 참조 0건 + 비실험실 전체 파일(`SpellCaster.ts` 1건만 `F153b` 임시 예외)에서 `logic/lab/`·`components/lab/`·`LabRuntime` 참조 0건 + 검출기 단위 테스트
2. **`implementation`:**
   - §3-1~§3-3 순서로 구현하고 `F153aLabBoundaryCore.test.ts` 및 기존 실험실 테스트(`MagicEffectGate.test.ts`, `UiFontProbe.test.ts`, `ScriptsFolderRefactor.test.ts`) GREEN을 확인한다.
   - §3-4 정본(`docs/development/spec/code-conventions.md`)을 갱신하고 `pnpm wf canon-done docs/development/spec/code-conventions.md`로 기록한다.
3. **`verification`:**
   - `pnpm wf start-verification`으로 전체 타입체크(`full`)·Biome·전체 Vitest·링크 검사를 통과시킨다.
   - 구현 커밋 후 확정된 독립 코드 리뷰어를 실행해 결과를 `docs/qa/f153a-lab-boundary-core-review-issues.md`에 기록하고, QA 자동 검증 절을 최신 결과로 확정한 뒤 `pnpm wf pass review`를 통과시킨다.
4. **`user-verification` · `pr-ready`:**
   - Draft PR을 생성한다.
   - 사용자가 Cocos 에디터를 열어 신규 파일 2개(`LabPort.ts.meta`, `LabBootstrap.ts.meta`) 생성을 확인하고, 일반 게임과 실험실 3종(`?lab=measure`, `?lab=compare`, `?lab=font`) 인게임 동작을 검증한다.
   - `PR승인` 후 신규 `.meta` 2개를 커밋·푸시하고 `pnpm wf approve-pr` → `pr-ready`에서 계획 문서 상태 완료 확정, `next-up.md` `§0`에 `F153b` 연속 후속 등록(및 `§1` 중복 제거), Draft 해제·스쿼시 머지·`gbrain-sync`·`pr-done`으로 마감한다.
