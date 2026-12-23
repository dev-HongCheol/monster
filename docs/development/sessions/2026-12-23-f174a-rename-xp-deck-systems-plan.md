# 구 XP·카드 매니저 명칭 정리 1단계 — `SpDropManager`·`GrowthStatProvider` 개명 (`F174a`)

> 피벗 절단 이후에도 씬 직렬화 보호를 위해 남아 있던 `systems/` 구 매니저 2종(`ExperienceManager`·`DeckManager`)을 확정 명칭(`SpDropManager`·`GrowthStatProvider`)으로 개명하고, `.meta` UUID를 보존한 채 호출처와 회귀 가드를 일괄 동기화한다.

- **작성일:** 2026-12-23
- **브랜치:** `feat/f174a-rename-xp-deck-systems`
- **상태:** 계획 검토 중
- **대상 백로그:** `F174` 전반부([`next-up.md`](../next-up.md) §1 1순위, 상세 [`2026-12-22-pre-p3-backlog-cleanup-plan.md`](2026-12-22-pre-p3-backlog-cleanup-plan.md#5-2-f174)) — 후속 `F174b`에서 `XPItemController`·`XPItem.prefab`·`@property`·씬 노드 개명으로 완결
- **정본:** 없음 — [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §4.1·§4.2에 이미 확정된 목표 명칭(`SpDropManager`·`GrowthStatProvider`)을 코드에 반영하는 순수 개명 리팩터링이며 규칙·사양 명세 변경 없음
- **코드 리뷰어:** 미확정 (`gemini` 권장 — 소규모 순수 개명 리팩터링, `gpt` 선택 가능)

---

## 1. 배경과 목표

### 1-1. 문제 정의

`P-2b`와 `P-2c` 절단을 거치며 `ExperienceManager`는 레벨업 로직을 제거하고 SP 결정 풀링·활성 80개 상한 병합·라운드 누적 SP 소유자로 바뀌었고, `DeckManager`는 카드 드로우를 제거하고 마법 강화 배율 조회·DEV 및 실험실 시드 적용 공급자로 바뀌었다. 당시에는 `main.scene`과 `XPItem.prefab`의 직렬화 참조와 UUID를 보호하기 위해 구 파일명과 클래스명을 임시로 유지했다.

`F153` 실험실 분리가 완료되어 이제 `P-3a`(세이브·`GrowthStatLogic`·도감·보스·유물 순수 코어) 착수를 앞두고 있다. 이 시점에 구 명칭을 정리하지 않으면 새로 추가하는 `GrowthStatLogic`·`SaveDataV1` 연동 코드와 테스트가 구 명칭(`ExperienceManager`·`DeckManager`)과 신 명칭(`SpCrystalLogic`·`GrowthStatLogic`)을 뒤섞어 참조하게 되어 가독성과 유지보수성이 떨어진다.

### 1-2. 분할 기준 (`F174a` vs `F174b`)

`F174` 전체 대상(`ExperienceManager`·`DeckManager`·`XPItemController`·`XPItem.prefab`·`Enemy.prefab`·`main.scene`)을 한 PR에 묶으면 변경 파일이 15개 안팎으로 커지고, `@property` 직렬화 필드명 변경과 프리팹·씬 에디터 재저장이 한꺼번에 얽혀 작은 PR 기준(핵심 5~8개 파일)을 넘는다. 반면 `systems/` 매니저 2종과 `XPItem` 프리팹 축은 직렬화 영향 범위가 뚜렷하게 갈린다.

1. **`F174a` (본 슬라이스 — `f174a-rename-xp-deck-systems`):**
   - `@property` 직렬화 필드가 0개인 `systems/` 매니저 2종(`ExperienceManager` → `SpDropManager`, `DeckManager` → `GrowthStatProvider`)만 `.ts`와 `.ts.meta` 쌍으로 `git mv` 개명한다.
   - 두 매니저의 런타임 호출처 4개 파일(`GameManager`·`SpellCaster`·`EnemyController`·`HudController`)과 주석·테스트·보관 백로그 문구를 동기화한다.
   - UUID가 그대로 보존되므로 `main.scene`이나 프리팹을 수동으로 편집할 필요가 없으며, 핵심 런타임 변경이 6개 파일(개명 2 + 호출처 4) 안에 들어온다.
2. **`F174b` (연속 후속 — `f174b-rename-xp-item-prefab`):**
   - `components/combat/XPItemController.ts`(+ `.meta`) → `SpCrystalController.ts`(+ `.meta`) 개명과 `game/assets/prefabs/XPItem.prefab`(+ `.meta`) → `SpCrystal.prefab`(+ `.meta`) 개명을 함께 수행한다.
   - 프리팹에 직렬화된 `@property` 필드 2곳(`XPItem.prefab`의 `xpValue` → `spValue`, `Enemy.prefab`의 `EnemyController.xpItemPrefab` → `spCrystalPrefab` 및 `_dropXpItem` → `_dropSpCrystal`)을 전환하고 Cocos 에디터에서 프리팹을 재연결·저장한다.
   - `main.scene`의 `XPItem` 프리팹 오버라이드(`_name: "XPItem"`)와 씬 계층 노드 표시명(`ExperienceManager` → `SpDropManager`, `DeckManager` → `GrowthStatProvider`), 그리고 [`code-conventions.md`](../spec/code-conventions.md)의 `XPItemController` 표기를 함께 갱신하고 `F174` 항목을 완료 아카이브로 옮긴다.

### 1-3. 성공 기준

1. `systems/ExperienceManager.ts`(+ `.meta`)와 `systems/DeckManager.ts`(+ `.meta`)가 삭제되고 `systems/SpDropManager.ts`(+ `.meta`)와 `systems/GrowthStatProvider.ts`(+ `.meta`)로 대체된다.
2. `SpDropManager.ts.meta`의 UUID(`2e5adce9-0393-4991-803b-00ae3c8e8180`)와 `GrowthStatProvider.ts.meta`의 UUID(`70074d29-442b-4ea6-8a19-658025f02296`)가 변경 없이 보존되고, `main.scene`의 기존 압축 UUID 바인딩과 일치한다.
3. `game/assets/scripts/**/*.ts` 전체에서 `ExperienceManager`·`DeckManager`·`spawnXpItem`에 대한 TypeScript AST 코드 참조(import·re-export·동적 import·require·식별자·`@ccclass` 문자열 리터럴)가 0건이다.
4. 신규 AST·UUID 가드 테스트(`F174aRenameXpDeckSystems.test.ts`), 갱신된 `P2bCardLevelupCut.test.ts`, 전체 타입체크(`full`), Biome, 전체 Vitest, 링크 검사가 모두 통과한다.
5. Cocos 에디터에서 `main.scene`을 열었을 때 `Missing Script` 경고가 0건이고, 인스펙터에 `SpDropManager`·`GrowthStatProvider`가 정상 표시되며 일반 전투와 실험실 시드 경로가 기존과 동일하게 동작한다.

### 1-4. 범위 밖 (비목표)

- `XPItemController.ts`, `XPItem.prefab`, `XPItemController.@property xpValue`, `EnemyController.@property xpItemPrefab` 및 `_dropXpItem` 메서드명, `main.scene` 노드 표시명(`_name`) 변경은 모두 연속 후속 `F174b` 범위다.
- `enemies.json`의 `xpDrop` 데이터 필드명은 `P-3` 데이터 개편 전까지 현행 유지한다(`D2`).
- `game/assets/scripts/logic/spell/EnhancementLogic.ts` 15줄의 구 주석(`DeckManager.drawCards`)은 이미 삭제된 구 메서드를 가리키므로 `GrowthStatProvider.drawCards`로 기계 치환하면 존재하지 않는 메서드를 가리키는 거짓 주석이 된다. 또한 `EnhancementLogic.ts` 자체가 `P-3a`에서 `GrowthStatLogic.ts`로 교체될 예정이며 이번 슬라이스에서 코드를 건드리지 않으므로 해당 주석은 손대지 않는다([`code-conventions.md`](../spec/code-conventions.md#이번에-건드리지-않은-주석은-손대지-않는다)).
- `VfxRecipeLogic.ts` 712줄에 함께 적힌 `(계획 §7.1)` 참조 제거는 `F155` 범위이므로 이번에는 `DeckManager.applyDebugSeed` 심볼명만 `GrowthStatProvider.applyDebugSeed`로 맞춘다.
- 작업 트리에 남아 있는 `game/assets/scenes/main.scene`의 `_orthoHeight` 1줄 미세 변경(`449.702660...` → `449.553641...`)은 `F174a` 변경과 무관하므로 구현 착수 전 사용자 확인을 거쳐 원복한다.
- 런타임 동작·밸런스·강화 계산식 변경은 하지 않는다.

---

## 2. 대안 비교와 설계 점검

### 2-1. 대안 비교

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **A. `F174` 일괄 개명** | `systems/` 2종 + `XPItemController` + `XPItem.prefab` + `Enemy.prefab` + `main.scene` 한 PR 처리 | 변경 파일 15개 이상, 프리팹 `@property` 재연결·씬 저장이 한꺼번에 얽혀 작은 PR 원칙을 넘고 회귀 원인 분리가 어렵다 | 기각 |
| **B. `F174a`(매니저 2종 `git mv`) + `F174b`(프리팹·`@property`·씬 배선) 2분할** | `@property`가 0개인 `systems/` 매니저 2종만 UUID를 유지한 채 먼저 개명하고, 프리팹·`@property`·씬 노드 개명은 `F174b`로 분리 | 핵심 런타임 6파일로 작고 안전하며, `main.scene` 편집 없이 UUID 바인딩을 그대로 지킬 수 있다 | **채택** |
| **C. 구 명칭 유지 + 별칭 re-export** | 구 파일·클래스명을 남기고 새 이름으로 별칭만 노출 | 구 명칭과 신 명칭이 영구 공존해 혼란이 커지고 `F174` 목적을 달성하지 못한다 | 기각 |

### 2-2. Cocos Creator 3.8 직렬화 및 `.meta` UUID 보존 검증

Context7으로 Cocos Creator 3.8 공식 매뉴얼(`scripting/decorator.html`, `scripting/setup.html`)과 실제 저장소의 `.meta`·`main.scene`·프리팹 파일을 교차 검증해 다음 사실을 확인했다.

1. **씬 바인딩은 압축 UUID 기준이다:** `main.scene`에서 두 매니저 컴포넌트는 클래스명 문자열이 아니라 `.meta` UUID의 압축 문자열을 `"__type__"`으로 저장한다.
   - `DeckManager.ts.meta` (`70074d29-442b-4ea6-8a19-658025f02296`) → `main.scene:4489` `"__type__": "700740pRCtOpooZZYAl8CKW"`, 직렬화 `@property` 0개.
   - `ExperienceManager.ts.meta` (`2e5adce9-0393-4991-803b-00ae3c8e8180`) → `main.scene:4820` `"__type__": "2e5adzpA5NJkYA7AK48joGA"`, 직렬화 `@property` 0개.
   - `menu.scene`, `result.scene`, `game/assets/prefabs/*.prefab`에는 두 매니저 UUID 및 클래스 참조가 0건이다.
2. **파일·`.meta` 동반 `git mv`와 `@ccclass` 개명의 안전성:** [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1 규칙대로 Cocos Creator 에디터를 종료한 상태에서 `.ts`와 `.ts.meta`를 내용 변경 없이 `git mv`로 함께 옮기면 UUID가 그대로 유지된다. 공식 매뉴얼 확인 결과, 코드 안의 클래스명과 `@ccclass('...')` 문자열을 함께 바꾸면 씬 역직렬화 시 UUID로 스크립트를 찾아 새 `@ccclass` 컴포넌트로 복원하며, 인스펙터 표시 이름도 새 `@ccclass` 이름으로 갱신된다.
3. **사전 조건(에디터 종료 필수):** Cocos 에디터가 켜진 상태에서 외부 `git mv`를 실행하면 에디터 파일 감시자가 삭제와 신규 임포트로 오인해 새 UUID를 발급할 수 있고, 그 순간 `main.scene`의 기존 압축 UUID 참조가 끊겨 `Missing Script`가 발생한다. 따라서 `implementation` 단계에서 `git mv`를 실행하기 전에 반드시 Cocos 에디터 종료 여부를 확인한다.

### 2-3. 의존성·수명주기·경계 조건 점검

- **문자열 기반 동적 조회 0건:** `game/assets/scripts/**/*.ts` 전체에서 `getComponent('ExperienceManager')`·`getComponent('DeckManager')`·`find(...)`·`getChildByName(...)`으로 두 매니저 클래스명이나 노드 이름을 조회하는 코드는 0건이다. 따라서 `main.scene`의 노드 `_name`을 `F174b`까지 그대로 두어도 런타임 조회가 깨지지 않는다.
- **싱글톤 수명주기·캐시 패턴 불변:**
  - `SpDropManager`·`GrowthStatProvider` 모두 `static instance: T | null = null`, `onLoad()` 등록, `onDestroy()` 해제 계약을 그대로 유지한다.
  - `SpellCaster`의 캐시 + loud-fail 패턴(`start()`에서 1회 캐시, `update()` 진입부 호이스트 후 헬퍼 인자 전달)과 `GameManager`·`EnemyController`·`HudController`의 진입부 호이스트 패턴을 그대로 유지한다.
  - `GrowthStatProvider.start()`의 `DEV` 비동기 `resources.load` 콜백 `this.isValid` 가드와 `SpDropManager.start()`의 `dm.onReady` 클로저 내 `this.isValid` 및 `DataManager.instance` 재호이스트를 그대로 유지한다.
- **순환 참조 및 계층 경계:**
  - `XPItemController` → `SpDropManager` 역참조 없음(콜백 역주입 구조 유지).
  - `logic/` 아래 파일(`LabPort.ts`, `DebugEnhancementSeed.ts`, `VfxRecipeLogic.ts`)은 주석만 갱신하고 `systems/` import를 추가하지 않으므로 `ScriptsFolderRefactor.test.ts`(비-`cc` 순수성)와 `F153bLabBoundaryCaster.test.ts`(실험실 경계)를 위반하지 않는다.
- **고아 `.meta` 0건:** `.ts`와 `.ts.meta`를 짝으로 `git mv`하므로 `ScriptsFolderRefactor.test.ts`의 고아 `.meta` 가드와 `wf check-meta`를 모두 충족한다.

---

## 3. 구현 상세 사양

### 3-1. `systems/` 매니저 2종과 `.meta` 파일 개명

> **쉬운 풀이:** SP 결정 드랍·누적을 맡는 `ExperienceManager`는 `SpDropManager`로, 마법 강화 배율 공급을 맡는 `DeckManager`는 `GrowthStatProvider`로 파일과 클래스 이름을 현재 역할에 맞게 바꾼다. 에디터를 끈 상태에서 `.meta` 파일을 함께 옮기므로 씬 연결은 끊어지지 않는다.

1. **Cocos 에디터 종료 확인 후 `git mv` 실행 (4파일):**
   - `git mv game/assets/scripts/systems/ExperienceManager.ts game/assets/scripts/systems/SpDropManager.ts`
   - `git mv game/assets/scripts/systems/ExperienceManager.ts.meta game/assets/scripts/systems/SpDropManager.ts.meta`
   - `git mv game/assets/scripts/systems/DeckManager.ts game/assets/scripts/systems/GrowthStatProvider.ts`
   - `git mv game/assets/scripts/systems/DeckManager.ts.meta game/assets/scripts/systems/GrowthStatProvider.ts.meta`
2. **`game/assets/scripts/systems/SpDropManager.ts` 내부 심볼 정리:**
   - `@ccclass('ExperienceManager')` → `@ccclass('SpDropManager')`
   - `export class ExperienceManager` → `export class SpDropManager`
   - `static instance: SpDropManager | null = null;` 및 `onLoad()`·`onDestroy()` 참조 교체
   - `private _xpPool: PoolManager | null = null;` → `private _crystalPool: PoolManager | null = null;` (해당 파일 내 사용처 6곳 일괄 교체)
   - `spawnXpItem(...)` → `spawnSpCrystal(...)` (메서드 시그니처와 본문 동작은 불변)
   - 콘솔 에러 접두사 `[ExperienceManager]` → `[SpDropManager]` (2곳)
   - JSDoc의 `XPItemController`·`XPItem.prefab` 표기는 `F174b` 전까지 실존하는 이름이므로 그대로 유지한다.
3. **`game/assets/scripts/systems/GrowthStatProvider.ts` 내부 심볼 정리:**
   - `@ccclass('DeckManager')` → `@ccclass('GrowthStatProvider')`
   - `export class DeckManager` → `export class GrowthStatProvider`
   - `static instance: GrowthStatProvider | null = null;` 및 `onLoad()`·`onDestroy()` 참조 교체
   - 콘솔 로그 접두사 `[DeckManager]` → `[GrowthStatProvider]` (2곳)
   - 기존 공개 메서드 8개(`resultSpellSnapshots`, `damageFactor`, `effectiveCooldown`, `effectiveProjectileCount`, `projectilePenaltyFactor`, `rangeFactor`, `durationFactor`, `applyDebugSeed`)의 시그니처와 동작은 변경하지 않는다.

### 3-2. 런타임 호출처 4개 파일 갱신

> **쉬운 풀이:** 두 매니저를 불러 쓰던 게임 매니저·마법 시전기·적 개체·HUD 네 파일의 가져오기 경로와 변수·로그 이름을 새 매니저 이름으로 갈아 끼운다. 화면과 전투 동작은 그대로다.

1. **`game/assets/scripts/systems/GameManager.ts`:**
   - `import { GrowthStatProvider } from './GrowthStatProvider';`, `import { SpDropManager } from './SpDropManager';`로 교체한다.
   - `_onDataReady()`에서 `const spDrop = SpDropManager.instance;`로 받고, 부팅 실패 로그 문구를 `'플레이어 데이터/SpDropManager/WaveManager 중 누락'`으로 갱신한다.
   - `_snapshotResult()`에서 `SpDropManager.instance?.collectRemainingSp();`와 `GrowthStatProvider.instance?.resultSpellSnapshots(ownedIds) ?? [];`로 호출한다.
2. **`game/assets/scripts/components/spell/SpellCaster.ts`:**
   - `import { GrowthStatProvider } from '../../systems/GrowthStatProvider';`로 교체한다.
   - 클래스 JSDoc의 `DeckManager.damageFactor/effectiveCooldown`을 `GrowthStatProvider.damageFactor/effectiveCooldown`으로 갱신한다.
   - 필드 `private _deck: DeckManager | null = null;`을 `private _growth: GrowthStatProvider | null = null;`로 바꾼다.
   - `start()`에서 `const growth = GrowthStatProvider.instance;`를 캐시하고 누락 로그를 `'GameManager/DataManager/GrowthStatProvider 중 누락'`으로 갱신하며, `dm.onReady` 콜백 내 `if (seed) growth.applyDebugSeed(seed);`로 호출한다.
   - `update()`에서 `const growth = this._growth;`를 호이스트하고 4개 private 헬퍼(`_buildExplosion`, `_buildStatusEffect`, `_castNova`, `_castOrbit`)의 매개변수와 JSDoc `@param`을 `growth: GrowthStatProvider`로 통일한다.
3. **`game/assets/scripts/components/enemy/EnemyController.ts`:**
   - `import { SpDropManager } from '../../systems/SpDropManager';`로 교체한다.
   - `_dropXpItem()`의 JSDoc을 `현재 위치에 SP 결정을 스폰한다(SpDropManager의 풀에 위임).`으로 갱신하고, 호출부를 `SpDropManager.instance?.spawnSpCrystal(...)`로 바꾼다(`@property(Prefab) xpItemPrefab`과 `_dropXpItem` 메서드명은 `F174b`에서 `Enemy.prefab`과 함께 변경).
4. **`game/assets/scripts/ui/HudController.ts`:**
   - `import { SpDropManager } from '../systems/SpDropManager';`로 교체한다.
   - `onLoad()` 61줄 주석의 `ExperienceManager`를 `SpDropManager`로, `_updateSpInfo()`의 `const xp = ExperienceManager.instance;`를 `const spDrop = SpDropManager.instance;`로 갱신한다.

### 3-3. 주석 심볼명 동기화와 보관 백로그 현행화

> **쉬운 풀이:** 클래스 이름이 사라져 낡아 버린 관련 주석 4곳과 보관 백로그 2건의 매니저 이름을 새 이름으로 맞춰, 다음에 코드를 읽는 사람이 존재하지 않는 옛 클래스를 찾지 않게 한다.

1. **스크립트 주석 심볼명 동기화 (4개 파일, 실행 코드 변경 0줄):**
   - `game/assets/scripts/components/combat/XPItemController.ts` (L46–47): `ExperienceManager` → `SpDropManager`
   - `game/assets/scripts/logic/shared/LabPort.ts` (L51): `DeckManager.applyDebugSeed` → `GrowthStatProvider.applyDebugSeed`
   - `game/assets/scripts/logic/spell/DebugEnhancementSeed.ts` (L7, L18, L28, L98): `DeckManager` → `GrowthStatProvider`
   - `game/assets/scripts/logic/lab/VfxRecipeLogic.ts` (L712): `DeckManager.applyDebugSeed` → `GrowthStatProvider.applyDebugSeed`
2. **보관 백로그 문구 현행화 (2개 파일):**
   - [`docs/development/backlog-implement.md`](../backlog-implement.md) `F45` 행: `ExperienceManager` → `SpDropManager`
   - [`docs/development/backlog.md`](../backlog.md) `F131` 행: `ExperienceManager` → `SpDropManager`, `DeckManager` → `GrowthStatProvider`

### 3-4. 회귀 테스트 갱신 및 신규 가드 테스트

> **쉬운 풀이:** 기존 `P-2b` 회귀 테스트가 새 파일·클래스 이름을 검사하도록 바꾸고, UUID 보존과 구 심볼 0건을 TypeScript AST로 자동 감시하는 신규 테스트를 먼저 실패(RED) 상태로 세운 뒤 구현으로 통과(GREEN)시킨다.

1. **신규 피처 테스트 `tests/game/shared/F174aRenameXpDeckSystems.test.ts` (TDD RED → GREEN):**
   - **파일·`.meta`·UUID 불변 가드:**
     - 구 파일 4개(`ExperienceManager.ts`·`.meta`, `DeckManager.ts`·`.meta`)가 존재하지 않고, 신 파일 4개(`SpDropManager.ts`·`.meta`, `GrowthStatProvider.ts`·`.meta`)가 존재한다.
     - `SpDropManager.ts.meta`의 `uuid`가 `2e5adce9-0393-4991-803b-00ae3c8e8180`, `GrowthStatProvider.ts.meta`의 `uuid`가 `70074d29-442b-4ea6-8a19-658025f02296`으로 변하지 않았고, `main.scene`에 압축 UUID `2e5adzpA5NJkYA7AK48joGA`·`700740pRCtOpooZZYAl8CKW`가 그대로 들어 있다.
   - **신규 매니저 AST 계약 가드:**
     - `SpDropManager.ts`가 `@ccclass('SpDropManager')`, `export class SpDropManager`, `static instance`, `collectedAmount`, `activeCrystalCount`, `addCollected`, `spawnSpCrystal`, `collectRemainingSp`를 정의하고, `spawnXpItem`·`_xpPool`을 포함하지 않는다.
     - `GrowthStatProvider.ts`가 `@ccclass('GrowthStatProvider')`, `export class GrowthStatProvider`, `static instance`와 기존 공개 메서드 8개를 모두 정의한다.
   - **전체 스크립트 구 심볼 0건 AST 가드:**
     - `game/assets/scripts/**/*.ts` 전체를 TypeScript AST로 순회해 `ExperienceManager`·`DeckManager`·`spawnXpItem`에 대한 정적 import, re-export, 동적 import, require, 식별자, `@ccclass(...)` 문자열 리터럴이 0건임을 검증한다.
     - 호출처 4개 파일(`GameManager.ts`, `SpellCaster.ts`, `EnemyController.ts`, `HudController.ts`)이 각각 대응하는 신 매니저(`SpDropManager`·`GrowthStatProvider`)와 `spawnSpCrystal`을 실제로 참조함을 검증한다.
     - AST 검출기 자체의 단위 테스트(주석·일반 문자열 무시, import·식별자·`@ccclass` 리터럴 검출)를 함께 둔다.
2. **기존 테스트 갱신 (2개 파일):**
   - `tests/game/shared/P2bCardLevelupCut.test.ts` (L190–249): `DeckManager` → `GrowthStatProvider`, `ExperienceManager` → `SpDropManager`, `spawnXpItem` → `spawnSpCrystal`로 검사 경로와 심볼명을 갱신한다.
   - `tests/game/spell/DebugEnhancementSeed.test.ts` (L75): 주석의 `DeckManager`를 `GrowthStatProvider`로 갱신한다.

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:**
   - `docs/qa/f174a-rename-xp-deck-systems-test.md`를 작성한다(자동 검증 항목 + Cocos 에디터에서 `main.scene` 열기, `Missing Script` 0건, 인스펙터 컴포넌트명 `SpDropManager`·`GrowthStatProvider` 확인, 일반 전투 SP 수확·결과 화면 마법 통계·실험실 시드 경로 인게임 검증 항목 포함).
   - `tests/game/shared/F174aRenameXpDeckSystems.test.ts`를 먼저 작성해 RED 실패(구 파일 잔존·신 파일 부재·구 심볼 참조 검출)를 확인한 뒤 `pnpm wf ready-impl`로 진입한다.
2. **`implementation`:**
   - 작업 트리의 무관한 `main.scene` 1줄 변경(`_orthoHeight`) 원복과 **Cocos Creator 에디터 종료**를 확인한 뒤 §3-1 `git mv` 4건을 실행한다.
   - §3-1~§3-4 순서로 코드·주석·백로그·기존 테스트를 갱신하고, `F174aRenameXpDeckSystems.test.ts`·`P2bCardLevelupCut.test.ts`·`ScriptsFolderRefactor.test.ts`·`F153bLabBoundaryCaster.test.ts` GREEN을 확인한다.
   - 정본 명세 변경이 없으므로 `pnpm wf canon-skip "pivot-roadmap.md §4.1·§4.2에 이미 확정된 목표 명칭(SpDropManager·GrowthStatProvider)을 코드에 반영하는 순수 개명 리팩터링이며 규칙·사양 명세 변경 없음"`을 기록한다.
3. **`verification`:**
   - `pnpm wf start-verification`으로 전체 타입체크(`full`), Biome, 전체 Vitest, 링크 검사를 통과시킨다.
   - 구현 커밋 후 확정된 독립 코드 리뷰어를 실행해 결과를 `docs/qa/f174a-rename-xp-deck-systems-review-issues.md`에 기록하고, QA 문서 자동 검증 절을 최신 결과로 확정한 뒤 `pnpm wf pass review`를 통과시킨다.
4. **`user-verification` · `pr-ready`:**
   - Draft PR을 생성한다.
   - 사용자가 Cocos 에디터에서 `main.scene`을 열어 `Missing Script` 0건과 인스펙터 컴포넌트명(`SpDropManager`·`GrowthStatProvider`)을 확인하고, 일반 전투와 실험실 프리뷰 동작을 검증한다(씬에 불필요한 부동소수점 변경이 생기지 않았는지도 함께 확인).
   - `PR승인` 후 `pnpm wf approve-pr` → `pr-ready`에서 본 계획 문서 상태를 `완료`로 확정하고, [`next-up.md`](../next-up.md) `§0`에 `F174b` 연속 후속을 등록(`§1`의 `F174` 행 제거 및 순번 조정)한 뒤 Draft 해제·스쿼시 머지·`gbrain-sync`·`pr-done`으로 마감한다.
