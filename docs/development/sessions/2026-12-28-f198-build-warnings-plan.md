# F198 빌드 경고(Cocos 데코레이터·Rollup 순환 참조) 일괄 해소 및 AST 가드 계획

- **작성일:** 2026-12-28
- **브랜치:** `feat/f198-build-warnings`
- **상태:** 완료 (2026-12-28, 안 B — 요청 3건 + AST 전수 스캔 추가 순환 1건 일괄 해소)
- **대상 항목:** `F198` (신규 빈 ID — Cocos Creator 3.8 빌드·에디터 경고 4건 해소 및 재발 방지 AST 가드)
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md) — 컴포넌트 간 런타임 순환 참조 금지(콜백 등록·하향 주입 원칙), 싱글톤 정적 호이스트 예시 동기화(`WaveManager`·`SpCrystalController` 제외), 배열 `@property` 속성의 Cocos 내장 타입(`CCString` 등) 사용 규칙을 반영한다
- **설계 방식:** 내장 설계 점검 직행 (경고 4건의 원인과 분리 지점이 이미 명확하고, 프로덕션 변경이 기존 컴포넌트 6개 파일·약 60~75줄인 소형 리팩터링 슬라이스)
- **독립 코드 리뷰어:** `gpt` 확정 (`codex exec`, `gpt-6.3-astra`)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

Cocos Creator 3.8 에디터와 Rollup 번들 빌드 과정에서 두 계열의 경고가 발생한다. 경고가 누적되면 새로 유입된 진짜 빌드 오류나 스크립트 초기화 순서 결함을 콘솔에서 식별하기 어려워진다.

1. **`LocalizedLabel` 배열 `@property`의 JS 생성자 경고 (`[Scene]`/`[Assets]`):** [`LocalizedLabel.ts`](../../../game/assets/scripts/ui/LocalizedLabel.ts) 20행이 `@property({ type: [String], ... })`으로 JS 내장 생성자 `String`을 타입 인자로 넘긴다. Cocos Creator 3.8 공식 매뉴얼(`scripting/decorator.html`)에 따르면 `String`·`Number`·`Boolean`을 `@property` 타입으로 넘기면 내부적으로 `CCString`·`CCFloat`·`CCBoolean`으로 대체되며 매번 경고를 출력한다.
2. **Rollup 순환 참조 경고 3종 (동반 고리 포함 총 4개 고리):** `game/assets/scripts/` 전체를 TypeScript AST로 런타임(값) import 기준 전수 검사한 결과 네 개의 순환 고리가 존재한다.
   - [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts) ↔ [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts): `GameManager._snapshotResult()`가 결과 화면 보유 마법 목록을 얻으려고 `SpellCaster.instance?.loadout.spells`를 단 한 곳 직접 읽는다. 이 간선 때문에 `Projectile.ts → GameManager.ts → SpellCaster.ts → Projectile.ts` 3-노드 순환도 함께 발생한다.
   - [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts) ↔ [`WaveManager.ts`](../../../game/assets/scripts/systems/WaveManager.ts): `WaveManager.update()`가 `GameManager.instance.state === GameState.Playing`을 확인하려고 `GameManager`를 역참조한다.
   - [`SpCrystalController.ts`](../../../game/assets/scripts/components/combat/SpCrystalController.ts) → [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts) → [`SpDropManager.ts`](../../../game/assets/scripts/systems/SpDropManager.ts) → `SpCrystalController.ts`: `SpCrystalController`는 `SpDropManager`와의 직접 순환은 콜백으로 끊어 두었으나, `update()`에서 `GameManager.instance.state`를 읽으면서 `GameManager`를 경유하는 3-노드 순환이 남아 있다.

### 1.2 대안 비교

| 대안 | 구성 | 장점 | 단점 | 채택 |
|---|---|---|---|---|
| **A. 요청 3건 + 3-노드 순환 1건까지 일괄 해소 및 전역 AST 가드 추가 (안 B)** | `LocalizedLabel`의 `[CCString]` 전환, `GameManager`의 보유 마법 공급자 등록 API, `GameManager → WaveManager` 및 `GameManager → SpDropManager → SpCrystalController`의 `isPlaying` 콜백 하향 주입으로 전체 스크립트의 런타임 순환 참조를 0건으로 만들고 [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts)에 전역 AST 가드를 건다 | 전체 스크립트에서 Rollup 순환 참조가 완전히 0건이 되어 예외 목록 없는 전역 AST 가드로 재발을 영구 차단할 수 있고, `GameManager`가 최상위 오케스트레이터로서 `WaveManager`·`SpDropManager`에 같은 `isPlaying` 콜백을 내려 주는 일관된 단방향 계층이 완성된다 | `SpDropManager.ts`·`SpCrystalController.ts` 2개 파일이 추가되어 핵심 변경 파일이 4개에서 6개로 늘어난다(단일 PR 적정 상한 5~8개 이내) | **채택** |
| **B. 요청 3건만 먼저 해소하고 3-노드 순환은 백로그로 이월 (안 A)** | `LocalizedLabel`·`GameManager`·`SpellCaster`·`WaveManager` 4개 파일만 수정한다 | 변경 파일 수가 4개로 가장 작다 | `SpCrystalController → GameManager → SpDropManager → SpCrystalController` 순환 경고가 빌드에 남고, 전역 비순환 AST 가드에 예외를 두거나 추후 다시 슬라이스를 열어야 한다 | 기각 |
| **C. `GameManager → SpDropManager` 간선을 끊어 3-노드 순환 해소** | `SpDropManager`가 `GameManager`에 `collectRemainingSp` 콜백을 상향 등록하고 `GameManager`에서 `SpDropManager` import를 제거한다 | `SpCrystalController.init()` 시그니처를 바꾸지 않아도 된다 | `GameManager._onDataReady()`가 부팅 검증("플레이어 데이터·`SpDropManager`·`WaveManager` 중 하나라도 없으면 시작 차단")을 위해 `SpDropManager.instance`를 직접 확인하는 계약을 우회해야 하고, `WaveManager`와 `SpDropManager`의 의존 방향이 반대로 꼬인다 | 기각 |

### 1.3 성공 기준

1. [`LocalizedLabel.ts`](../../../game/assets/scripts/ui/LocalizedLabel.ts) 20행이 `CCString`을 import해 `@property({ type: [CCString], ... })`으로 선언되며, `game/assets/scripts/**/*.ts` 전체에서 데코레이터 타입 인자에 JS 원시 생성자(`String`·`Number`·`Boolean`)를 사용하는 코드가 0건이다.
2. `game/assets/scripts/**/*.ts` 전체에서 런타임(값) 정적 `import`·`export ... from` 기준 순환 참조가 0건이다(`import type`과 타입 전용 named import는 런타임에 삭제되므로 제외).
3. 기존 공개 API와 외부 호출부([`EnemySpawner.ts`](../../../game/assets/scripts/systems/EnemySpawner.ts), [`HudController.ts`](../../../game/assets/scripts/ui/HudController.ts))가 수정 없이 동작하며, 씬·프리팹·`.meta` 파일 변경이 0건이다.
4. [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts)에 추가한 두 AST 가드와 자가 단위 검증 테스트가 구현 전 RED → 구현 후 GREEN으로 전이하고, `pnpm wf verify`(biome·전체 타입 검사·전체 vitest 회귀) 및 `check-links`·`check-docs`가 모두 통과한다.
5. Cocos Creator 3.8 에디터 재로드 및 프리뷰/빌드 수동 검증에서 `LocalizedLabel` 경고와 Rollup 순환 참조 경고가 사라지고, 게임 시작·일시정지·SP 흡수·웨이브 진행·사망/승리 결과 화면 보유 마법 표시가 정상 동작한다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)) 확인:** `§0` 연속 후속 없음, `§1`은 `F186`·`F187`·`F118`이다. 본 슬라이스는 빌드 경고 정리용 신규 빈 ID `F198`로 착수한다.
- **보관 백로그 키워드 검색 확인:** `backlog.md`·`backlog-implement.md`·`backlog-docs.md`에서 영향 모듈과 경고 키워드를 검색한 결과, `F79`(`main.scene` 일시정지 패널의 중복 `LocalizedLabel` 에디터 제거), `F45`(`GameManager.isStarted` 부팅 불변식 노출), `F181`(본편 코드 주석 단독 `§` 정리)은 별건이며 이번 슬라이스에서 닫는 보관 백로그 항목은 없다.
- **범위 밖 (비목표):**
  - 씬(`.scene`)·프리팹(`.prefab`)·`.meta` 파일 수정(워킹트리에 남아 있는 에디터 미커밋 2개 파일인 `SpCrystal.prefab.meta`와 `main.scene`은 건드리지 않으며 커밋에도 포함하지 않는다)
  - `EnemySpawner`·`HudController`·`PauseController` 등 순환이 없는 기존 싱글톤 소비처의 구조 변경
  - `F79`·`F45`·`F181` 등 별도 백로그 항목 처리

---

## 2. 변경 파일과 의존성 경계

| 파일 | 구분 | 역할 | `cc` 의존 |
|---|---|---|---|
| `game/assets/scripts/ui/LocalizedLabel.ts` | 수정 | `CCString` import 추가 및 `params` 속성을 `@property({ type: [CCString], ... })`으로 변경 | 유지 |
| `game/assets/scripts/systems/GameManager.ts` | 수정 | `SpellCaster` import 제거, `registerOwnedSpellsProvider()` 추가, `_isPlaying` 바인딩 콜백을 `WaveManager.startWave()`와 `SpDropManager.setIsPlaying()`에 전달 | 유지 |
| `game/assets/scripts/components/spell/SpellCaster.ts` | 수정 | `start()`에서 `gm.registerOwnedSpellsProvider(() => this._loadout.spells)` 등록, `onDestroy()`에서 반환된 해제 함수 호출 | 유지 |
| `game/assets/scripts/systems/WaveManager.ts` | 수정 | `GameManager`·`GameState` import 제거, `startWave(isPlaying: () => boolean)`으로 변경, `update()`에서 `_isPlaying?.()` 검사, `onDestroy()`에서 참조 정리 | 유지 |
| `game/assets/scripts/systems/SpDropManager.ts` | 수정 | `setIsPlaying(isPlaying: () => boolean)`과 바인딩 래퍼 `_checkPlaying` 추가, `spawnSpCrystal()`에서 `ctrl.init(..., this._checkPlaying)` 전달, `onDestroy()`에서 참조 정리 | 유지 |
| `game/assets/scripts/components/combat/SpCrystalController.ts` | 수정 | `GameManager`·`GameState` import 제거, `init()`에 `isPlaying: () => boolean` 인자 추가, `update()`에서 `_isPlaying?.()` 검사, `onDestroy()`에서 콜백 참조 정리 | 유지 |
| `tests/game/shared/ScriptsStructureGuard.test.ts` | 수정 | 전역 `@property`/`@type` JS 원시 생성자 금지 AST 가드, 전역 런타임 import 순환 참조 0건 AST 가드, 판정 헬퍼 단위 검증 추가 | — |
| `docs/development/spec/code-conventions.md` | 수정 | 정적 호이스트 예시 동기화(`WaveManager`·`SpCrystalController` 제외), 순환 참조 금지 및 콜백 역주입·하향 주입 규칙, 배열 `@property`의 Cocos 내장 타입 규칙 반영 | — |

**변경 후 런타임(값) 의존성 방향 (단방향 비순환 그래프):**

```
GameManager (최상위 오케스트레이터)
 ├──▶ DataManager
 ├──▶ GrowthStatProvider
 ├──▶ DeathSequence
 ├──▶ WaveManager         (startWave(this._isPlaying) 하향 주입 — WaveManager ↛ GameManager)
 └──▶ SpDropManager       (setIsPlaying(this._isPlaying) 하향 주입)
        └──▶ SpCrystalController  (init(..., this._checkPlaying) 하향 주입 — SpCrystalController ↛ GameManager)

SpellCaster ──▶ GameManager (start()에서 registerOwnedSpellsProvider 상향 등록 — GameManager ↛ SpellCaster)
 └──▶ Projectile ──▶ GameManager
```

---

## 3. 상세 구현 사양

### 3.1 `LocalizedLabel.ts` — 배열 `@property` 타입 교정

> **쉬운 풀이:** 에디터가 `LocalizedLabel`의 치환 파라미터 목록을 읽을 때 자바스크립트 기본 `String` 대신 Cocos 전용 `CCString`으로 인식하게 바꿔 `[Scene]`/`[Assets]` 경고를 없앤다.

- 1행 `import`에 `CCString`을 추가한다: `import { _decorator, CCString, Component, Label } from 'cc';`
- 20행 데코레이터를 `@property({ type: [CCString], tooltip: '정적 치환: name=value (한 줄에 하나)' })`으로 변경한다.
- **직렬화 호환성 확인:** 현재 `main.scene`(4곳)·`menu.scene`(2곳)·`result.scene`(2곳)의 `LocalizedLabel.params`는 모두 `"params": []`로 직렬화되어 있으며, Cocos 3.8 엔진 내부에서도 기존 `[String]`을 `[CCString]`과 동일 타입으로 처리하므로 기존 씬 데이터가 깨지지 않는다.

### 3.2 `GameManager.ts` ↔ `SpellCaster.ts` — 보유 마법 스냅샷 콜백 등록 분리

> **쉬운 풀이:** 결과 화면을 만들기 직전에 `GameManager`가 `SpellCaster`를 직접 찾아가는 대신, `SpellCaster`가 게임 시작 시 "현재 보유 마법 목록을 읽어 주는 함수"를 `GameManager`에 등록하고 파괴될 때 스스로 해제하게 바꾼다.

- **`GameManager.ts`:**
  - `import { SpellCaster } from '../components/spell/SpellCaster';`를 제거한다.
  - private 필드를 추가한다:
    - `private _ownedSpellsProvider: (() => readonly string[]) | null = null;`
    - `private readonly _isPlaying = (): boolean => this.isValid && this._state === GameState.Playing;` (매 프레임·매 스폰 클로저 재할당 없이 `WaveManager`와 `SpDropManager`에 공유 전달한다.)
  - public 메서드 `registerOwnedSpellsProvider(provider: () => readonly string[]): () => void`를 추가한다.
    - `this._ownedSpellsProvider = provider;`로 등록하고, 호출 시 `if (this._ownedSpellsProvider === provider) this._ownedSpellsProvider = null;`을 실행하는 해제 함수를 반환한다.
    - 자기 공급자와 일치할 때만 비우므로 새 공급자가 덮어쓴 뒤 이전 해제 함수가 뒤늦게 불려도 새 등록을 지우지 않는다.
  - `onDestroy()`에서 `this._ownedSpellsProvider = null;`로 정리한다.
  - `_snapshotResult()`에서 `const ownedIds = SpellCaster.instance?.loadout.spells ?? [];`를 `const ownedIds = this._ownedSpellsProvider?.() ?? [];`로 바꾼다.
- **`SpellCaster.ts`:**
  - private 필드 `private _unregisterOwnedSpells: (() => void) | null = null;`를 추가한다.
  - `start()`에서 `this._gm = gm;` 직후 기존 등록이 있으면 정리하고 `this._unregisterOwnedSpells = gm.registerOwnedSpellsProvider(() => this._loadout.spells);`를 호출한다.
    - `this._loadout`은 인스턴스 필드 초기화 시점에 생성되므로 `dm.onReady` 완료 전에도 안전하게 빈 배열을 반환하고, 완료 후에는 로드된 보유 마법 목록을 그대로 반환한다.
  - `onDestroy()`에서 `this._unregisterOwnedSpells?.(); this._unregisterOwnedSpells = null;`을 호출한다.
    - 해제 클로저는 `GameManager`의 순수 JS 필드만 비교·정리하고 엔진 API를 부르지 않으므로, 씬 종료 시 `GameManager`가 먼저 파괴된 상태에서도 크래시 없이 안전하다.
  - `SpellCaster.instance`와 `get loadout()`은 유지하므로 `HudController` 등 다른 소비처에 영향이 없다.

### 3.3 `GameManager.ts` ↔ `WaveManager.ts` — `isPlaying` 콜백 하향 주입

> **쉬운 풀이:** `WaveManager`가 매 프레임 `GameManager`를 직접 들여다보며 일시정지 여부를 묻는 대신, 게임 시작 시 전달받은 "지금 진행 중인가" 확인 함수만 호출해 웨이브 타이머를 굴리거나 멈춘다.

- **`WaveManager.ts`:**
  - `import { GameState } from '../data/GameTypes';`와 `import { GameManager } from './GameManager';`를 제거한다.
  - private 필드 `private _isPlaying: (() => boolean) | null = null;`를 추가한다.
  - `startWave(isPlaying: () => boolean): void`로 시그니처를 변경하고 `this._isPlaying = isPlaying;`을 저장한 뒤 기존처럼 `_waveNumber = 1`, `_waveTimer = this.waveDuration`, `_started = true`를 초기화한다.
  - `onDestroy()`에서 `this._isPlaying = null;`을 정리한다.
  - `update(dt: number)`의 `const gm = GameManager.instance; if (!gm) return; if (gm.state !== GameState.Playing) return;`을 `if (!this._isPlaying?.()) return;`으로 대체한다.
  - `WaveManager.instance`, `waveNumber`, `waveTimer` 공개 API는 그대로 유지한다.
- **`GameManager.ts`:**
  - `_onDataReady()`에서 `wave.startWave(this._isPlaying);`을 호출한다.
  - `_isPlaying`이 `this.isValid && this._state === GameState.Playing`을 반환하므로 `GameManager` 파괴·일시정지·사망·승리 시 모두 `false`가 되어 기존 동작과 완전히 같다.

### 3.4 `SpDropManager.ts` · `SpCrystalController.ts` — 3-노드 순환 해소

> **쉬운 풀이:** 적 처치로 떨어진 SP 결정이 일시정지나 게임오버 중에는 비행을 멈추도록, `GameManager`가 `SpDropManager`를 통해 진행 중 여부 함수를 SP 결정에 내려 주어 3단계 순환 고리를 끊는다.

- **`GameManager.ts`:**
  - `_onDataReady()`에서 `spDrop` 존재를 확인한 뒤 `spDrop.setIsPlaying(this._isPlaying);`을 호출한다(`wave.startWave(this._isPlaying)` 바로 앞뒤에 배치해 두 하위 매니저 부팅 배선을 한곳에 모은다).
- **`SpDropManager.ts`:**
  - private 필드 `private _isPlaying: (() => boolean) | null = null;`와 1회 바인딩 래퍼 `private readonly _checkPlaying = (): boolean => this._isPlaying?.() ?? false;`를 추가한다.
    - `_pickupRadius`·`_absorb`와 동일하게 1회 바인딩 필드로 두어 매 SP 결정 스폰마다 새 클로저를 할당하지 않는다.
  - public 메서드 `setIsPlaying(isPlaying: () => boolean): void`를 추가해 `this._isPlaying = isPlaying;`을 저장한다.
  - `spawnSpCrystal()`에서 `ctrl.init(playerNode, value, this._pickupRadius, this._absorb, this._checkPlaying);`으로 전달한다.
  - `onDestroy()`에서 `this._isPlaying = null;`을 정리한다.
- **`SpCrystalController.ts`:**
  - `import { GameState } from '../../data/GameTypes';`와 `import { GameManager } from '../../systems/GameManager';`를 제거한다.
  - private 필드 `private _isPlaying: (() => boolean) | null = null;`를 추가한다.
  - `init(...)`의 다섯 번째 필수 인자로 `isPlaying: () => boolean`을 추가하고 `this._isPlaying = isPlaying;`을 저장한다(호출처는 `SpDropManager.ts` 1곳).
  - `update(dt: number)`의 `const gm = GameManager.instance; if (!gm || gm.state !== GameState.Playing) return;`을 `if (!this._isPlaying?.()) return;`으로 대체한다.
  - `onDestroy()`를 추가해 `this._isPlaying = null; this._getPickupRadius = null; this._onAbsorb = null;`을 정리한다(풀 반환은 비활성화만 하고 파괴하지 않으므로 풀 재사용에 영향이 없다).

### 3.5 `ScriptsStructureGuard.test.ts` — 전역 AST 가드 2종 추가

> **쉬운 풀이:** 앞으로 새 컴포넌트를 추가할 때 JS 기본 `String`/`Number`/`Boolean`을 `@property`에 잘못 넣거나 파일끼리 서로 물고 도는 순환 참조가 다시 생기지 않도록 자동 테스트가 코드 전체를 검사하게 만든다.

- 기존 구조 가드 소유 파일 [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts)에 아래 두 `describe` 블록을 추가한다(`code-conventions.md`의 모듈 소유권 원칙 준수).
  1. **Cocos 데코레이터 JS 원시 생성자 금지 가드 (AST):**
     - `game/assets/scripts/**/*.ts` 전체에서 `@property(...)`, `@_decorator.property(...)`, `@type(...)`, `@_decorator.type(...)`의 타입 인자 위치(직접 인자 또는 옵션 객체의 `type` 프로퍼티 값, 단일 식 또는 배열 리터럴 요소)에 식별자 `String`·`Number`·`Boolean`이 등장하면 `파일:줄`과 함께 실패한다.
     - `tooltip` 문자열 리터럴이나 옵션 객체의 `type` 외 속성(`default`·`min` 등)은 오탐하지 않음을 인라인 AST 샘플 단위 테스트로 함께 검증한다.
  2. **런타임(값) 정적 모듈 순환 참조 0건 가드 (AST):**
     - `game/assets/scripts/**/*.ts` 전체의 정적 `import`와 `export ... from` 중 타입 전용(`import type`, `export type`, 모든 named 항목이 `type`인 구문)을 제외한 런타임 의존 간선만 `resolveModuleSpecifier`로 정규화해 방향 그래프를 만든다.
     - DFS로 단순 순환 고리를 탐지해 0건임을 단언한다(실패 시 `A -> B -> ... -> A` 경로를 출력).
     - `import type`·`import { type A }`는 무시하고, 혼합 `import { type A, b }`·side-effect `import './x'`·`export * from`·2노드/3노드 순환은 정확히 잡아내는지 인라인 AST 샘플 단위 테스트로 함께 검증한다.

### 3.6 정본 문서(`docs/development/spec/code-conventions.md`) 동기화

> **쉬운 풀이:** 코드가 실제로 지키는 규칙과 문서가 어긋나지 않도록 `code-conventions.md`의 싱글톤 표 예시와 컴포넌트 통신·`@property` 작성 기준을 이번 변경에 맞춘다.

- 「싱글톤 소비」 표에서 `GameManager.instance` 정적 호이스트 예시로 적혀 있던 `WaveManager`와 `SpCrystalController`를 제외한다.
- 「컴포넌트 통신」 절에 **컴포넌트·매니저 간 런타임 순환 import 금지** 원칙과 두 가지 표준 분리 패턴(상위 오케스트레이터의 콜백 하향 주입 `startWave(isPlaying)`·`setIsPlaying(isPlaying)`, 하위 컴포넌트의 공급자 상향 등록 + 해제 함수 반환 `registerOwnedSpellsProvider`)을 간결하게 추가한다.
- `@property` 작성 규칙(「null 처리」 또는 「컴포넌트 구조 순서」)에 배열 속성 타입 지정 시 JS 생성자(`String`·`Number`·`Boolean`) 대신 `CCString`·`CCFloat`/`CCInteger`·`CCBoolean`을 쓰는 원칙을 추가한다.

---

## 4. 시나리오 및 수명주기 점검

| 시나리오 | 동작 및 불변식 |
|---|---|
| **정상 게임 시작 및 플레이** | 모든 `onLoad` 완료 → `SpellCaster.start()`가 `gm.registerOwnedSpellsProvider` 등록 → `DataManager.onReady`에서 `GameManager._onDataReady()`가 `spDrop.setIsPlaying(this._isPlaying)`과 `wave.startWave(this._isPlaying)` 호출 → 웨이브 진행·적 처치·SP 결정 비행·흡수 정상 동작 |
| **일시정지 (`Paused`)** | `GameManager._state = GameState.Paused` → `this._isPlaying()`이 `false` 반환 → `WaveManager` 타이머와 공중의 모든 `SpCrystalController` 비행 즉시 정지 → 재개 시 즉시 재동작 |
| **사망 (`GameOver`) / 승리 (`Victory`) → 결과 화면** | `GameManager._state` 변경 즉시 `WaveManager`와 `SpCrystalController` 정지 → `goToResult()`가 `director.loadScene('result')` 직전에 `_snapshotResult()` 실행 → `SpDropManager.instance?.collectRemainingSp()` 회수 후 `this._ownedSpellsProvider?.()`로 보유 마법 목록 스냅샷 정상 복사 |
| **`SpellCaster` 누락 또는 `start()` 실패** | 공급자가 등록되지 않아 `_ownedSpellsProvider === null` → `_snapshotResult()`에서 `[]` 폴백(기존 `SpellCaster.instance?.loadout.spells ?? []`과 동일) |
| **씬 리로드·파괴 순서 역전** | `SpellCaster.onDestroy()`의 해제 클로저는 `GameManager` 순수 JS 필드만 비교·`null` 대입하므로 `GameManager`가 먼저 파괴되어도 크래시 없음. `GameManager` 파괴 직후 다른 컴포넌트가 한 프레임 더 돌아도 `_isPlaying()`의 `this.isValid` 가드가 `false` 반환. `WaveManager`·`SpDropManager`·`SpCrystalController`도 `onDestroy()`에서 콜백 참조 해제 |
| **풀 재사용 (`SpCrystalController`)** | 풀 반환 시 노드 파괴 없이 비활성화되며, 재획득 시 `SpDropManager.spawnSpCrystal()`이 1회 바인딩된 `_checkPlaying`과 함께 `ctrl.init(...)`을 매번 호출하므로 프레임당·스폰당 추가 클로저 할당 0건 |
| **실험실 모드 (`isLabStage()`)** | `WaveManager.update()`의 `getLabBridge().isLabStage()` 가드와 `GameManager`·`SpellCaster`의 `LabPort` 호출 경로 무변경 → `LabBoundaryAndCaster.test.ts` 계약 100% 보존 |

---

## 5. 예상 변경 규모 및 PR 크기 재점검

설계 완료 기준 변경 대상과 규모를 재측정했다.

- **관심사 수:** **1개** (Cocos Creator 3.8 빌드 경고 해소 및 동일 계열 경고 재발 방지 AST 가드)
- **핵심 프로덕션 변경 파일 수:** **6개** (`LocalizedLabel.ts`, `GameManager.ts`, `SpellCaster.ts`, `WaveManager.ts`, `SpDropManager.ts`, `SpCrystalController.ts`) — 소규모 PR 기준(5~8개) 이내
- **예상 프로덕션 코드 변경량:** **약 60~75줄** (추가·수정 합산) — 소규모 PR 기준(300~400줄) 이내
- **참고 (테스트·정본):** 테스트 1개(`ScriptsStructureGuard.test.ts`, 약 140~180줄), 정본 1개(`code-conventions.md`, 약 15~25줄)
- **판정:** 단일 관심사·핵심 파일 6개·코드 약 60~75줄로 모든 기준을 여유 있게 충족하므로 **단일 슬라이스(`f198-build-warnings`) 유지**로 확정한다.

---

## 6. 검증 계획

1. **자동 검증 (TDD RED → GREEN):**
   - `qa-setup`에서 [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts)에 데코레이터 원시 생성자 금지 가드와 런타임 순환 참조 0건 가드를 먼저 추가하고 `pnpm wf ready-impl tests/game/shared/ScriptsStructureGuard.test.ts`로 현재 코드의 위반 5건(`LocalizedLabel` 1건 + 순환 고리 4개)이 RED로 잡히는 것을 확인한다.
   - `implementation`에서 프로덕션 6개 파일을 수정해 GREEN을 확인하고 `docs/development/spec/code-conventions.md`를 갱신한다.
   - `verification`에서 `pnpm wf verify`(biome, 전체 타입 검사 `full`, 전체 vitest 회귀), `check-links`, `check-docs` 및 독립 코드 리뷰(`pass review`)를 통과시킨다.
2. **수동 인게임·에디터 검증 (`docs/qa/f198-build-warnings-test.md`):**
   - Cocos Creator 3.8 에디터에서 프로젝트 재로드 및 프리뷰/빌드 시 `LocalizedLabel` 경고와 `GameManager`/`SpellCaster`/`WaveManager`/`SpDropManager`/`SpCrystalController` 순환 참조 경고가 0건인지 확인한다.
   - 인게임 정상 플레이 → 일시정지/재개(웨이브 타이머·SP 결정 정지/재개) → SP 흡수(인게임 HUD 확인) → 사망 또는 승리 결과 화면(보유 마법 목록·도달 웨이브 표시) → 재시작 후 동일 흐름을 확인한다.
