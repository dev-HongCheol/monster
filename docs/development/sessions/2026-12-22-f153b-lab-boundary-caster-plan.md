# 실험실 코드 분리 완결 — `SpellCaster` 포트 전환과 `LabRuntime` 이동 (`F153b`)

> 게임 본편에 마지막으로 남아 있는 `SpellCaster.ts`의 실험실 직접 참조를 단일 순수 포트(`LabPort`)로 옮기고, `systems/LabRuntime.ts`를 `logic/lab/LabRuntime.ts`로 이동해 본편과 실험실의 코드 경계를 완결한다.

- **작성일:** 2026-12-22
- **브랜치:** `feat/f153b-lab-boundary-caster`
- **상태:** 계획
- **대상 백로그:** `F153b` ([`next-up.md`](../next-up.md) §0 최우선 연속 후속, 선행 [`2026-12-22-f153a-lab-boundary-core-plan.md`](2026-12-22-f153a-lab-boundary-core-plan.md#1-2-분할-기준-f153a-vs-f153b) 완료 — 본 슬라이스로 `F153` 전체 완결)
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md#폴더-구조) — 폴더 구조 목록에서 `LabRuntime`을 `systems/`에서 `logic/lab/`으로 옮기고, 본편 전체가 `LabPort`만 경유하며 실험실 직접 참조가 0건이라는 완결된 경계 규칙을 반영한다
- **코드 리뷰어 (제안):** `gpt` (`codex exec`, `gpt-6.3-astra` — 전투 핵심 컴포넌트 `SpellCaster` 리팩토링과 포트 계약 확장·파일 이동 검증, 사용자 확인 후 `pnpm wf set-reviewer` 기록)

---

## 1. 배경과 목표

### 1-1. 문제 정의

`F153a`에서 순수 포트 `logic/shared/LabPort.ts`와 자가 등록 부트스트랩 `components/lab/LabBootstrap.ts`를 도입해 본편 6개 파일(`DataManager`·`GameManager`·`WaveManager`·`EnemySpawner`·`EnemyController`·`HudController`)의 실험실 직접 참조를 제거했다. 그러나 다음 세 가지 결합이 아직 남아 있다.

1. **`components/spell/SpellCaster.ts`의 실험실 직접 참조 7건:** `VfxRecipeLogic`(`compareSpellIds`·`maxLoadSeed`·`pickedRecipeMap`), `systems/LabRuntime`(`LabRuntime`·모드 판정 함수 5개), `components/lab/` 5개(`FontProbe`·`LabVfxSink`·`StatusVfxOverlay`·`VfxFactory`·`VfxLab`)를 직접 불러오고 실험실 전용 상수 `MEASURE_SPELL_IDS`와 `_setupLabVfx()`를 본편 안에 들고 있다.
2. **`systems/LabRuntime.ts`의 본편 폴더 잔류:** 실험실 런타임 상태와 브리지 팩토리(`createCoreLabBridge`)가 여전히 `systems/`에 있어 `tsconfig.tests.json`의 `logic/` 경계 밖에 머물러 있고, 실험실 모듈이 `logic/lab/`·`components/lab/`·`systems/LabRuntime.ts` 세 곳에 흩어져 있다.
3. **AST 경계 가드의 임시 예외 잔류:** `tests/game/shared/F153aLabBoundaryCore.test.ts`가 `SpellCaster.ts` 1건을 `TEMP_ALLOWED_LAB_IMPORTERS` 예외로 허용하고 있어, `F137`(공개 빌드에서 실험실 제외)에서 `logic/lab/`과 `components/lab/` 두 폴더만 빼더라도 `SpellCaster.ts` 컴파일이 실패한다.

### 1-2. 성공 기준

1. `game/assets/scripts/systems/LabRuntime.ts`와 짝인 `.meta` 파일이 내용 변경 없이 `game/assets/scripts/logic/lab/LabRuntime.ts`·`.meta`로 이동하고(`git mv`), `systems/LabRuntime.ts`는 더 이상 존재하지 않는다.
2. `SpellCaster.ts`에서 실험실 모듈 직접 참조가 0건이 되고, 본편 전체(`logic/lab/`·`components/lab/`을 제외한 모든 `.ts` 파일)에서 실험실 모듈 참조가 **임시 예외 없이 0건**임을 AST 가드가 검증한다.
3. `logic/shared/LabPort.ts`는 외부 모듈 참조 0건 원칙을 그대로 유지하면서 `SpellCaster` 연동 계약(`isVfxOff`·`resolveStartingSpells`·`buildMaxLoadSeed`·`mountCaster`)을 단일 포트 안에 완결한다.
4. `logic/lab/LabRuntime.ts`의 `createCoreLabBridge()`를 `createLabBridge(adapter?)`로 정리하고, 모드 분기·로드아웃·최대 부하 시드·레시피 맵 구성·`liveCounts` 정리를 순수 로직으로 검증하며, Cocos 컴포넌트 부착은 `components/lab/LabBootstrap.ts`의 얇은 어댑터로 분리한다.
5. 기존 실험실 3종(`?lab=measure`, `?lab=compare`, `?lab=font`)과 일반 게임이 씬(`.scene`)·프리팹(`.prefab`) 수정 없이 동일하게 동작하고, 통합 검사(`pnpm wf verify`: Biome·전체 타입체크·전체 Vitest)와 인게임 QA를 모두 통과한다.

### 1-3. 범위 밖 (비목표)

- `F137`(공개 빌드에서 `logic/lab/`·`components/lab/`·`vfx-lab.json`을 실제로 제외하는 빌드 절차·스크립트 구현) — 본 슬라이스는 본편 코드의 정적 참조를 0건으로 만들어 코드 경계를 완결하는 데까지 담당한다.
- `F152`(비교판 게임 시계 정지), `F154`(`parseLabUrl` 분리), `F157`(미수정 실험실 파일의 주석·오류 문구 정리), `F155`(주석 내 계획 참조 일괄 제거), `F174`(`XPItem`·`ExperienceManager`·`DeckManager` 개명).
- 실험실 컴포넌트(`FontProbe`·`LabVfxSink`·`StatusVfxOverlay`·`VfxLab`·`VfxCompareBoard`·`VfxFactory`·`LabFontLoader`)의 런타임 동작 변경 — 이 중 `LabRuntime`을 불러오는 4개 파일은 이동된 import 경로 1줄만 갱신한다.
- 씬(`.scene`), 프리팹(`.prefab`) 수정 및 `.meta` 파일 내용 편집.

---

## 2. 대안 비교와 설계 점검

### 2-1. `SpellCaster` 포트 확장 아키텍처 대안 비교

| 대안 | 구조 | 장단점 | 판정 |
|---|---|---|---|
| **A. 포트 메서드 인자·반환을 전부 `unknown`으로 선언** | `LabPort.ts`에 제네릭 없이 `unknown`만 두고 `SpellCaster.ts`와 `LabBootstrap.ts` 양쪽에서 `as Node`로 단언 | 포트 정의는 짧지만 게임 본편 `SpellCaster.ts`가 `orbPool.acquire()` 결과를 매번 `Node`로 단언해야 해 타입 안전성이 떨어지고 호출부가 지저분해진다 | 미채택 |
| **B. Cocos 전용 2차 포트(`components/shared/LabEnginePort.ts`) 신설** | `LabPort.ts`는 비-cc 코어만 두고 `Node`·`Prefab`을 직접 쓰는 엔진 포트를 별도 파일로 분리 | 엔진 타입을 직접 쓸 수 있으나 포트가 두 파일로 나뉘어 단일 포트 경계 원칙이 깨지고, 신규 스크립트 추가에 따른 Cocos 에디터 `.meta` 생성과 `LabBootstrap` 이중 등록이 필요하다 | 미채택 |
| **C. 단일 순수 포트(`LabPort.ts`) 제네릭·구조 타입 확장 + 순수 브리지(`LabRuntime`) / 엔진 어댑터(`LabBootstrap`) 분리** | `LabPort.ts`는 외부 import 0건을 유지한 채 제네릭 최소 인터페이스(`ILabNodePool<TNode>`·`ILabVfxSink<TNode>`·`ILabCasterHost<TNode, TPrefab>`)와 구조 타입(`ILabSpellRef`·`ILabEnhancementSeed`)을 선언한다. 모드 분기·레시피 선택은 `logic/lab/LabRuntime.ts`의 `createLabBridge(adapter?)`에 두고, `addComponent`와 `instanceof Node`/`Prefab` 검증만 `components/lab/LabBootstrap.ts` 어댑터에 둔다 | 단일 포트와 외부 import 0건 원칙이 모두 유지된다. 본편 `SpellCaster.ts`에 `as` 단언이 0건이며, 신규 `.ts` 파일이 없어 `.meta` 추가가 필요 없다. 모드 분기·오류 차단·비교판 레시피 필터링까지 Node 환경 Vitest로 100% 자동 검증할 수 있다 | **채택** |

### 2-2. Cocos Creator 3.8 엔진 검증 근거

Context7 공식 매뉴얼(`/websites/cocos_creator_manual_en/3.8`, `scripting/component.html`·`scripting/life-cycle-callbacks.html`·`asset/meta.html`·`scripting/modules/spec.html`)을 조회해 아래 사항을 확인했다.

1. **동적 컴포넌트 부착과 `onLoad`/`start` 순서:** 활성화된 플레이어 노드에 `casterNode.addComponent(VfxLab)`를 호출하면 `VfxLab.onLoad()`가 동기 실행되고, `start()`는 다음 프레임 `update` 직전에 실행된다. 따라서 같은 동기 콜백(`DataManager.onReady`) 안에서 `VfxLab` 부착 후 `compareHost`를 채우고 바로 이어 `LabVfxSink`·`StatusVfxOverlay`를 부착·`setup()`하면, `VfxLab.start()`의 `_buildCompare()`가 `compareHost`와 `this.getComponent(LabVfxSink)?.factory`를 기존과 동일한 순서로 읽는다.
2. **`.meta` 보존 이동 규칙:** `systems/LabRuntime.ts.meta`(UUID `6e30cbd7-e52f-421b-b3d3-9406fccde58e`)는 씬(`.scene`)·프리팹(`.prefab`) 전체 검색 결과 참조가 0건인 일반 TypeScript 모듈이다. 그래도 프로젝트 정본([`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1)과 공식 매뉴얼의 UUID 충돌·변경 방지 원칙에 따라 **Cocos Creator 에디터를 닫은 상태**에서 원본과 `.meta`를 `git mv`로 내용 변경 없이 함께 옮긴다. 대상 폴더 `logic/lab/`과 `logic/lab.meta`는 이미 존재하므로 새 폴더 `.meta` 생성은 발생하지 않는다.
3. **모듈 지정자 확장자 금지:** Cocos 3.8 모듈 규격상 TypeScript 상대 import에 `.ts` 확장자를 붙이면 모듈을 찾지 못하므로 이동 후 경로 갱신 시 모두 확장자 없는 상대 경로(`../../logic/lab/LabRuntime`, `./UiFontProbeLogic` 등)를 사용한다.

### 2-3. 데이터 흐름·상태 소유권·경계 조건 점검

1. **초기화 실행 순서 (`DataManager.onReady` → `SpellCaster.start`):**
   - (모듈 로드) `components/lab/LabBootstrap.ts`가 `registerLabBridge(createLabBridge(createCocosLabCasterAdapter()))`를 자동 실행한다.
   - (데이터 로드 완료 직전) `DataManager._loadAll()`이 `getLabBridge().resolveLab(...)`을 호출한다. 이때 `resolveLab`이 URL 상태를 새로 기록하거나 비실험실로 초기화할 때 `LabRuntime.liveCounts = null`도 함께 비워 이전 씬의 파괴된 `VfxFactory` 클로저가 남지 않게 한다(`hudControl`은 `HudController.onLoad`가 먼저 등록하므로 기존대로 보존한다).
   - (`onReady` 콜백) `SpellCaster`가 `const lab = getLabBridge()`를 한 번 받고 아래 순서로 위임한다.
     1. `const ids = lab.resolveStartingSpells(this.startingSpellIds);` → `_loadout`에 등록.
     2. `const seed = lab.buildMaxLoadSeed(ids, (id) => dm.getSpell(id));` → `null`이 아니면 `deck.applyDebugSeed(seed)`.
     3. `const labSink = lab.mountCaster({ casterNode: this.node, bulletParent: this.bulletParent, prefabs: ... });` → 반환값이 있으면 기존 `_orbNodes`를 `_orbVfxPool`로 비운 뒤 `this._labVfx = labSink`에 저장.
2. **모드별 분기 매트릭스 (`createLabBridge(adapter)`):**

| 상태 | `resolveStartingSpells` | `buildMaxLoadSeed` | `mountCaster` 동작 | `mountCaster` 반환 |
|---|---|---|---|---|
| 일반 게임 (`NOOP` 또는 `mode.enabled === false`) | `defaultIds` 그대로 | `null` (`getSpell` 미호출) | 어댑터 호출 없음 | `null` |
| URL·레시피 오류 (`mode.enabled === true && startBlocked === true`) | `defaultIds` 그대로 | `null` (`getSpell` 미호출) | `mountVfxLab` 1회 호출(오류 상자 표시) | `null` |
| 폰트 판정 (`?lab=font`, 정상) | `MEASURE_SPELL_IDS` 5종 | `load === 'max'`일 때만 시드 생성 | `mountFontProbe` 1회 호출 (`VfxSink` 미부착) | `null` |
| 측정 (`?lab=measure`, 정상) | `MEASURE_SPELL_IDS` 5종 | `load === 'max'`일 때만 시드 생성 | `mountVfxLab` + `mountVfxSink(전체 picked, picked.ba ?? null)` + `liveCounts` 등록 | `ILabVfxSink` |
| 비교판 (`?lab=compare&method=M`, 정상) | `compareSpellIds(M ?? 'ga')` | `load === 'max'`일 때만 시드 생성 | `mountVfxLab` + `mountVfxSink({ [M]: picked[M] }, M === 'ba' ? picked.ba ?? null : null)` + `liveCounts` 등록 | `ILabVfxSink` |
| 측정·비교판이나 `bulletParent === null` | 위와 동일 | 위와 동일 | `mountVfxLab`만 호출 (`mountVfxSink` 생략) | `null` |

3. **성능·할당·수명주기 안전성:**
   - 일반 게임에서 `isVfxOff()`는 `NOOP_LAB_BRIDGE`의 `() => false`를 호출해 할당이 0건이며, `buildMaxLoadSeed`도 콜백 `getSpell`을 부르지 않고 즉시 `null`을 반환한다.
   - `LabVfxSink` 인스턴스를 래퍼 없이 `ILabVfxSink<Node>`로 직접 반환하므로 추가 객체 할당이 없고, `orbPool` getter를 매번 읽는 기존 동작(비교판에서 나중에 나 후보를 골랐을 때 풀이 지연 생성되는 경로)이 그대로 유지된다.
   - `SpellCaster.onDestroy()`에서 `this._labVfx = null`로 정리해 씬 파괴 후 싱크 참조가 남지 않게 한다.
   - `LabBootstrap` 어댑터는 `casterNode instanceof Node`, `bulletParent instanceof Node`, `v instanceof Prefab`으로 런타임 타입을 검증해 잘못된 호스트가 들어와도 예외 없이 안전하게 무시한다.

---

## 3. 구현 상세 사양

### 3-1. `game/assets/scripts/logic/shared/LabPort.ts` (수정)

> **쉬운 풀이:** 게임 본편과 실험실 사이의 단일 창구(`LabPort`)에 마법 시전(`SpellCaster`)이 필요한 질문 네 가지("지금 이펙트를 껐나?", "시작 마법 목록을 바꿀까?", "최대 강화 시드를 쓸까?", "실험실 화면·이펙트 도구를 붙일까?")를 더해, 본편 코드가 실험실 파일을 전혀 몰라도 연동되게 만든다.

- 외부 import 0건을 그대로 유지한다.
- 추가 공개 인터페이스 5종:
  - `ILabNodePool<TNode = unknown>`: `{ acquire(): TNode; release(node: TNode): void }`
  - `ILabVfxSink<TNode = unknown>`: `{ readonly orbPool: ILabNodePool<TNode> | null; explosion(x: number, y: number, radius: number): void; nova(x: number, y: number, radius: number): void; projectile(bullet: TNode, speed: number): void }`
  - `ILabSpellRef`: `{ readonly id: string; readonly category: string; readonly allowsProjectileCount?: boolean }`
  - `ILabEnhancementSeed`: `{ individual?: Record<string, Record<string, number>>; category?: Record<string, Record<string, number>>; global?: Record<string, number> }`
  - `ILabCasterHost<TNode = unknown, TPrefab = unknown>`: `{ readonly casterNode: TNode; readonly bulletParent: TNode | null; readonly prefabs: { readonly explosion: TPrefab | null; readonly nova: TPrefab | null; readonly orb: TPrefab | null } }`
- `ILabBridge` 추가 메서드 4종:
  - `isVfxOff(): boolean`
  - `resolveStartingSpells(defaultIds: readonly string[]): readonly string[]`
  - `buildMaxLoadSeed(spellIds: readonly string[], getSpell: (id: string) => ILabSpellRef | null): ILabEnhancementSeed | null`
  - `mountCaster<TNode = unknown, TPrefab = unknown>(host: ILabCasterHost<TNode, TPrefab>): ILabVfxSink<TNode> | null`
- `NOOP_LAB_BRIDGE` 기본값 추가: `isVfxOff: () => false`, `resolveStartingSpells: (defaultIds) => defaultIds`, `buildMaxLoadSeed: () => null`, `mountCaster: () => null`.

### 3-2. `game/assets/scripts/logic/lab/LabRuntime.ts` (`git mv` 이동 및 브리지 완성)

> **쉬운 풀이:** `systems/`에 남아 있던 실험실 런타임 파일을 `logic/lab/`으로 옮겨 실험실 순수 로직을 한 폴더에 모으고, 기존 부분 브리지(`createCoreLabBridge`)를 본편 전체를 처리하는 `createLabBridge()`로 완성한다.

- **이동:** Cocos 에디터를 닫은 상태에서 `git mv`로 `systems/LabRuntime.ts`와 `systems/LabRuntime.ts.meta`를 `logic/lab/`으로 함께 이동한다(`.meta` 내용 무변경).
- **내부 import 갱신:** `./UiFontProbeLogic`, `./VfxRecipeLogic`, `../shared/LabPort`.
- **상수 이관:** `SpellCaster.ts`에 있던 `MEASURE_SPELL_IDS` (`['fireball', 'ice_missile', 'lightning_bolt', 'frost_nova', 'inferno']`)를 `export const MEASURE_SPELL_IDS: readonly string[]`로 이관한다.
- **엔진 어댑터 계약:** `export interface ILabCasterAdapter` 정의:
  - `mountFontProbe(casterNode: unknown): void`
  - `mountVfxLab(host: ILabCasterHost<unknown, unknown>): void`
  - `mountVfxSink<TNode>(host: ILabCasterHost<TNode, unknown>, recipes: Partial<Record<MethodKey, IVfxRecipe>>, statusRecipe: IVfxRecipe | null): { sink: ILabVfxSink<TNode>; liveCounts: () => { emitters: number; particles: number } } | null`
- **팩토리 승격:** `createCoreLabBridge()`를 `createLabBridge(adapter?: ILabCasterAdapter): ILabBridge`로 변경한다.
  - 기존 코어 7개 메서드 유지 + `resolveLab`의 URL 상태 초기화·확정 시 `LabRuntime.liveCounts = null` 추가.
  - 신규 4개 메서드 구현:
    - `isVfxOff`: `() => LabRuntime.vfxOff`
    - `resolveStartingSpells`: `isMeasureMode() || isFontProbeMode()`면 `MEASURE_SPELL_IDS`, `isCompareMode()`면 `compareSpellIds(LabRuntime.mode.method ?? 'ga')`, 그 외 `defaultIds` 반환.
    - `buildMaxLoadSeed`: `!isLabStage() || LabRuntime.mode.load !== 'max'`면 `null`, 아니면 `spellIds`를 `getSpell`로 조회해 비-null 항목만 `maxLoadSeed(owned)`에 전달.
    - `mountCaster`: `adapter`가 없으면 `null`. §2-3 분기 매트릭스대로 `mountFontProbe` 또는 `mountVfxLab` 호출 후, `labVfxEnabled() && host.bulletParent !== null`이면 `pickedRecipeMap`·비교판 필터(`method`)로 `recipes`와 `statusRecipe = recipes.ba ?? null`을 계산해 `adapter.mountVfxSink`를 호출하고, 반환값이 있으면 `LabRuntime.liveCounts = mounted.liveCounts` 연결 뒤 `mounted.sink`를 반환한다.
- **`logic/lab/VfxRecipeLogic.ts` 1줄 일반화:** `maxLoadSeed`의 매개변수 타입을 `readonly { readonly id: string; readonly category: string; readonly allowsProjectileCount?: boolean }[]`로 넓혀 `ISpellData[]`와 `ILabSpellRef[]` 모두 타입 단언 없이 받는다.

### 3-3. `game/assets/scripts/components/lab/LabBootstrap.ts` 및 실험실 4개 파일 (수정)

> **쉬운 풀이:** 실험실 부트스트랩이 Cocos 엔진 컴포넌트(`FontProbe`·`VfxLab`·`LabVfxSink`·`StatusVfxOverlay`)를 붙이는 역할까지 맡아 포트에 등록하고, 나머지 실험실 컴포넌트 4개는 옮겨진 `LabRuntime` 경로만 따라간다.

- **`LabBootstrap.ts`:**
  - `../../logic/lab/LabRuntime`에서 `createLabBridge`, `type ILabCasterAdapter`, `type ILabCasterHost`, `type ILabVfxSink`를 불러온다.
  - `createCocosLabCasterAdapter(): ILabCasterAdapter`를 구현한다.
    - `mountFontProbe`: `casterNode instanceof Node` 확인 후 `casterNode.addComponent(FontProbe)`.
    - `mountVfxLab`: `casterNode instanceof Node` 확인 후 `casterNode.addComponent(VfxLab).compareHost = { prefabs: { explosion, nova, orb }, worldParent: bulletParent?.parent ?? null }` 설정(`instanceof Node`/`Prefab` 가드 적용).
    - `mountVfxSink`: `casterNode instanceof Node && bulletParent instanceof Node` 확인 후 `VfxFactory` 생성, `casterNode.addComponent(LabVfxSink)` 부착 및 `setup(factory, recipes, bulletParent)` 호출, `canvas = bulletParent.parent`가 있으면 `casterNode.addComponent(StatusVfxOverlay).setup(factory, statusRecipe, canvas)` 호출 후 `{ sink, liveCounts: () => factory.liveCounts() }` 반환.
  - `bootstrapLab()`이 `registerLabBridge(createLabBridge(createCocosLabCasterAdapter()))`를 호출한다.
  - 주석에서 `F153b` 미완 제약 문구를 제거하고 현재 동작(실험실 폴더 포함 시 자동 등록, 제외 시 본편이 `NOOP_LAB_BRIDGE`로 동작)에 맞게 갱신한다.
- **실험실 4개 파일 단순 경로 갱신 (각 import 1줄):**
  - `components/lab/FontProbe.ts`, `components/lab/LabVfxSink.ts`, `components/lab/StatusVfxOverlay.ts`, `components/lab/VfxLab.ts`의 `../../systems/LabRuntime` → `../../logic/lab/LabRuntime`.

### 3-4. `game/assets/scripts/components/spell/SpellCaster.ts` (수정)

> **쉬운 풀이:** 마법 시전 컴포넌트에서 실험실 파일 import 7개와 실험실 전용 준비 메서드를 모두 덜어내고, `LabPort` 한 곳에만 로드아웃·시드·이펙트 싱크·이펙트 끔 상태를 묻게 만든다.

- `logic/lab/VfxRecipeLogic`, `systems/LabRuntime`, `components/lab/*`(5개) import 7건을 모두 제거하고 `import { getLabBridge, type ILabNodePool, type ILabVfxSink } from '../../logic/shared/LabPort';`만 둔다.
- `MEASURE_SPELL_IDS` 상수와 `_setupLabVfx()` 메서드를 제거한다.
- `_orbVfxPool` 타입을 `ILabNodePool<Node> | null`로, `_labSink`를 `_labVfx: ILabVfxSink<Node> | null = null`로 변경한다.
- `onDestroy()`에서 `this._labVfx = null`로 참조를 비운다.
- `start()`의 `dm.onReady` 콜백을 `const lab = getLabBridge()` 기반 3단계 호출(`resolveStartingSpells` → `buildMaxLoadSeed` → `mountCaster`)로 교체한다. `mountCaster`가 싱크를 돌려주면 기존 `_orbNodes`를 `_orbVfxPool`에 반납·초기화한 뒤 `this._labVfx`에 저장한다.
- `_spawnExplosionVfx`, `_spawnNovaVfx`, `_reconcileOrbVfx`, `_spawnShot`에서 `LabRuntime.vfxOff`를 `getLabBridge().isVfxOff()`로, `this._labSink`를 `this._labVfx`로 바꾼다. `_orbPool()`은 `this._labVfx ? this._labVfx.orbPool : this._orbVfxPool`을 반환한다.

### 3-5. 테스트 및 정본 갱신

> **쉬운 풀이:** 신규 테스트로 `SpellCaster` 포트 계약과 예외 없는 전체 경계를 검증하고, 기존 테스트의 이동 경로·임시 예외를 정리한 뒤 코드 컨벤션 정본을 현재 구조에 맞춘다.

1. **`tests/game/shared/F153bLabBoundaryCaster.test.ts` (신규 — TDD RED → GREEN):**
   - `NOOP_LAB_BRIDGE` 신규 메서드 4종 계약.
   - `createLabBridge(adapter)`의 `isVfxOff`·`resolveStartingSpells`·`buildMaxLoadSeed`·`mountCaster` 전 분기(일반·오류 차단·폰트·측정·비교판 `ga`/`ba`·`bulletParent=null`·`adapter` 미주입) 및 `resolveLab` 재진입 시 `liveCounts` 초기화.
   - 완결 AST 경계 가드: `systems/LabRuntime.ts` 부재 및 `logic/lab/LabRuntime.ts` 존재, `logic/shared/LabPort.ts` 외부 참조 0건, 모든 비실험실 파일(`logic/lab/`·`components/lab/` 외 전체)의 실험실 직접 참조 **예외 없이 0건**, 본편 7개 파일(`SpellCaster.ts` 포함) 모두 `LabPort` 경유, 전체 스크립트에서 구 경로 `systems/LabRuntime` 참조 0건.
2. **`tests/game/shared/F153aLabBoundaryCore.test.ts` (동기화):**
   - `LabRuntime` import 경로를 `../../../game/assets/scripts/logic/lab/LabRuntime`으로, `createCoreLabBridge`를 `createLabBridge`로 변경한다.
   - `TEMP_ALLOWED_LAB_IMPORTERS` 임시 예외와 `isLabModuleFile`의 `systems/LabRuntime.ts` 분기를 제거한다.
3. **`tests/game/lab/UiFontProbe.test.ts` (1줄 경로 갱신):**
   - `../../../game/assets/scripts/systems/LabRuntime` → `../../../game/assets/scripts/logic/lab/LabRuntime`.
4. **`docs/development/spec/code-conventions.md` (정본 갱신):**
   - 「폴더 구조」 트리에서 `logic/lab/` 설명에 `LabRuntime`을 추가하고 `systems/` 예시에서 `LabRuntime`을 제거한다.
   - 「실험실 경계 규칙」 문단에서 `SpellCaster.ts`·`systems/LabRuntime.ts` 잔여 제약을 제거하고 본편 전체가 `LabPort` 단일 포트만 경유해 직접 참조가 0건이라는 완결 상태를 반영한다.

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:**
   - `docs/qa/f153b-lab-boundary-caster-test.md` 작성(일반 게임 마법 시전·폭발/노바/오브 VFX, `?lab=measure` 켬/끔 블록 및 UI 몫 측정, `?lab=compare&method=ga`·`na`·`ba` 격자·후보 교체, `?lab=font` 판정 화면, `?lab=unknown` 오류 상자, Cocos 에디터 `LabRuntime` 이동 후 UUID·컴파일 이상 없음 검증 시나리오 포함).
   - `tests/game/shared/F153bLabBoundaryCaster.test.ts` 실패하는 테스트(RED) 작성 후 `pnpm wf ready-impl`로 RED 확인.
2. **`implementation`:**
   - **사전 확인:** Cocos Creator 에디터가 닫혀 있는지 확인한 뒤 `git mv`로 `systems/LabRuntime.ts`와 `systems/LabRuntime.ts.meta`를 `logic/lab/`으로 이동한다.
   - §3-1~§3-5 순서대로 코드·테스트·정본(`code-conventions.md`)을 구현하고 `pnpm wf canon-done docs/development/spec/code-conventions.md`를 기록한다.
   - `pnpm wf start-verification`으로 Biome·전체 타입체크(`tsconfig.tests.json` + Cocos `game/tsconfig.json`)·전체 Vitest 통과를 확인한다.
3. **`verification`:**
   - 선택한 독립 코드 리뷰어(제안: `gpt` `codex exec`)로 전체 diff를 검토하고 `docs/qa/f153b-lab-boundary-caster-review-issues.md`에 기록한 뒤 `pass review`를 통과한다.
   - QA 문서 자동 검증 근거 갱신 후 `user-verification` 진입 및 검토용 Draft PR을 생성한다.
4. **`user-verification` · `pr-ready`:**
   - 사용자가 Cocos 에디터를 열어 컴파일·프리뷰로 일반 게임과 실험실 3종·오류 상자를 확인한다(신규 `.ts` 파일 없음, 이동된 `LabRuntime.ts.meta` 유지 확인).
   - `PR승인` 후 `pnpm wf approve-pr`, Draft 해제·스쿼시 머지, `next-up.md` §0 `F153b` 제거 및 `backlog-implement-archive.md` `F153` 완료 기록(또는 머지 직전 상태 확정 커밋), `gbrain-sync`, `pr-done`으로 마무리한다.
