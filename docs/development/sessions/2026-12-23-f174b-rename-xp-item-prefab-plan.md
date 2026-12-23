# 구 XP 프리팹·컴포넌트·씬 명칭 정리 2단계 — `SpCrystal` 개명 (`F174b`)

> `F174a`에서 `systems/` 매니저 2종을 개명한 데 이어, 남아 있는 `XPItemController`·`XPItem.prefab`과 프리팹 `@property` 2곳, `main.scene`의 구 노드 표시명을 `SpCrystal`·`SpDropManager`·`GrowthStatProvider`로 일괄 전환해 `F174` 구 명칭 정리를 완결한다.

- **작성일:** 2026-12-23
- **브랜치:** `feat/f174b-rename-xp-item-prefab`
- **상태:** 계획 검토 중
- **대상 백로그:** `F174` 후반부([`next-up.md`](../next-up.md) §0 `F174b`, 선행 완료 [`F174a`](2026-12-23-f174a-rename-xp-deck-systems-plan.md#1-2-분할-기준-f174a-vs-f174b) PR #149 — 본 슬라이스 완료 시 `F174` 전체를 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 통합 이관)
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md#싱글톤-소비--진입부에서-한-번-받고-실패는-시끄럽게) — 풀링 노드 호이스트 예시의 `XPItemController` 표기를 `SpCrystalController`로 갱신
- **코드 리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra` — `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 배경과 목표

### 1-1. 문제 정의

`F174a`(PR #149)에서 `@property` 직렬화 필드가 없는 `systems/` 매니저 2종(`ExperienceManager` → `SpDropManager`, `DeckManager` → `GrowthStatProvider`)을 개명했다. 그러나 SP 결정 개체 자체와 에디터 직렬화 축에는 아직 피벗 이전의 구 명칭이 남아 있다.

- 스크립트와 프리팹 에셋: `components/combat/XPItemController.ts`(+ `.meta`), `game/assets/prefabs/XPItem.prefab`(+ `.meta`)
- 프리팹 직렬화 `@property` 2곳: `XPItemController.xpValue`, `EnemyController.xpItemPrefab` (및 호출 메서드 `_dropXpItem`)
- 씬 계층 표시명: `main.scene`의 `DeckManager`·`ExperienceManager` 노드 `_name`과 `XPItem` 프리팹 인스턴스 `_name` 오버라이드
- 정본 표기: [`code-conventions.md`](../spec/code-conventions.md#싱글톤-소비--진입부에서-한-번-받고-실패는-시끄럽게)의 `XPItemController` 예시

이 잔여 구 명칭을 그대로 둔 채 `P-3a`(세이브·성장·도감·보스·유물 코어)와 이후 보스전 잡몹 SP 0 분기 구현에 들어가면, 코드와 인스펙터에서 `SpDropManager`·`SpCrystalLogic`과 `XPItemController`·`xpItemPrefab`·`xpValue`가 뒤섞여 가독성과 배선 확인 효율이 떨어진다.

### 1-2. 단일 슬라이스 범위 근거

`F174` 전체를 `F174a`와 `F174b`로 이미 두 단계로 나눈 후반부이며, 이번 슬라이스의 핵심 변경은 코드 4개 파일(수정량 약 40줄), 프리팹·씬 에셋 3개 파일, 정본 1개 파일, 회귀 가드 테스트 1개 파일이다. `XPItemController`·`XPItem.prefab`·`Enemy.prefab`은 서로 `@property` 키와 UUID로 직결되어 분리하면 중간 상태가 깨지므로 단일 슬라이스로 함께 완결한다.

### 1-3. 성공 기준

1. `XPItemController.ts`(+ `.meta`)와 `XPItem.prefab`(+ `.meta`)가 삭제되고 `SpCrystalController.ts`(+ `.meta`)와 `SpCrystal.prefab`(+ `.meta`)로 대체된다.
2. `.meta` UUID가 변경 없이 보존된다.
   - `SpCrystalController.ts.meta`: `8784f461-f208-43d7-ae7c-35761d17d112` (압축 UUID `8784fRh8ghD1658NXYdF9ES`)
   - `SpCrystal.prefab.meta`: `cd4dfe64-c868-4db0-a325-b717cd0fecb1`
3. `game/assets/scripts/**/*.ts` 전체에서 `XPItemController`·`xpItemPrefab`·`_dropXpItem`·`xpValue`에 대한 TypeScript AST 코드 참조(정적 import·re-export·동적 import·require·식별자·`@ccclass` 문자열 리터럴)가 0건이다.
4. `SpCrystal.prefab`, `Enemy.prefab`, `main.scene`의 직렬화 키와 노드 표시명이 새 명칭(`SpCrystal`, `spValue`, `spCrystalPrefab`, `GrowthStatProvider`, `SpDropManager`)과 UUID 바인딩을 정확히 유지한다.
5. [`code-conventions.md`](../spec/code-conventions.md#싱글톤-소비--진입부에서-한-번-받고-실패는-시끄럽게)의 `XPItemController` 표기가 `SpCrystalController`로 갱신되고 `wf canon-done`에 기록된다.
6. 신규 가드 테스트(`F174bRenameXpItemPrefab.test.ts`), 전체 타입체크(`full`), Biome, 전체 Vitest, 링크 검사(`check-links`), 에셋 메타 검사(`check-meta`)가 모두 통과한다.
7. Cocos Creator 에디터에서 `SpCrystal.prefab`·`Enemy.prefab`·`main.scene`을 열었을 때 `Missing Script`·참조 누락 경고가 0건이고, `Enemy.prefab`의 `EnemyController.spCrystalPrefab`에 `SpCrystal` 프리팹이 연결되어 있으며, 실제 플레이에서 적 처치 → SP 결정 드롭·자석 비행·흡수·80개 상한 병합·HUD 누적 SP 가산이 정상 동작한다.

### 1-4. 범위 밖 (비목표)

- `enemies.json`의 `xpDrop` 데이터 필드명은 `P-3` 데이터 개편 전까지 현행 유지한다(`D2`).
- `HudController.ts`의 `@property(ProgressBar) xpBar`, `main.scene`의 `XpBar` 노드, `Theme.ts`의 `XP_FILL`·`XP_BAR_HEIGHT`는 구 HUD 바 잔여이며 `P-3c` HUD 개편에서 정리한다.
- `main.scene` 루트 직계에 놓여 있는 기존 프리팹 인스턴스들(`Enemy`·`XPItem`·`ExplosionVfx`·`NovaVfx` 등)은 삭제하지 않고 기존 구조를 유지한 채 `XPItem`의 `_name` 오버라이드만 `SpCrystal`로 갱신한다.
- `EnemySpawner.ts:233`, `PauseController.ts:27`, `EnhancementLogic.ts:15`처럼 이번에 코드를 건드리지 않는 파일의 주석은 손대지 않는다([`code-conventions.md`](../spec/code-conventions.md#이번에-건드리지-않은-주석은-손대지-않는다)).
- `README.md`와 [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §4.1·§5의 전환 전후 매핑 표기는 각 문서의 개편 시점에 일괄 갱신한다.
- 작업 트리에 남아 있던 `game/assets/scenes/main.scene` 211줄의 무관한 미세 변경(`_orthoHeight`: `449.70266040688574` → `449.55364134690683`)은 사용자 확인을 거쳐 원복했으며 본 슬라이스의 변경 3곳만 적용한다.
- 자석 비행 수식, 80개 상한 병합 규칙, 밸런스 수치는 변경하지 않는다.

---

## 2. 대안 비교와 설계 점검

### 2-1. 대안 비교

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **A. `@property({ formerlySerializedAs })` 유지** | `spValue`·`spCrystalPrefab`에 구 필드명을 `formerlySerializedAs`로 남겨 기존 프리팹 JSON을 자동 매핑한다 | 코드에 구 명칭 문자열(`xpValue`·`xpItemPrefab`)이 영구히 남아 `F174`의 구 명칭 정리 목적에 어긋나고, 프리팹 JSON 자체에도 구 키가 남는다 | 기각 |
| **B. 에디터 종료 후 `git mv` + 코드·프리팹·씬 JSON 일괄 전환 + 에디터 검증** | 에디터를 끈 상태에서 파일과 `.meta`를 짝으로 `git mv`하고, 코드와 프리팹·씬 JSON의 직렬화 키·`_name`을 정확히 맞춘 뒤 `user-verification`에서 에디터로 열어 바인딩과 인게임 동작을 확인한다 | 코드와 프리팹·씬에 구 명칭이 0건으로 정리되며, `implementation`·`verification` 단계에서부터 자동 가드 테스트로 직렬화 정합성을 즉시 검증할 수 있다. `SpCrystal.prefab.meta`의 `syncNodeName`은 에디터에서 프리팹을 열어 저장할 때 안전하게 갱신한다 | **채택** |
| **C. 코드만 개명 후 `user-verification`에서 수동 재연결·`rework`** | 구현 단계에서는 코드만 바꾸고 프리팹·씬은 깨진 채로 둔 뒤 에디터에서 수동으로 재연결하고 다시 검증으로 되돌아간다 | `verification` 시점에 `Enemy.prefab`의 `spCrystalPrefab` 연결이 끊긴 상태가 되고, 불필요한 `rework` 왕복과 재리뷰 비용이 발생한다 | 기각 |

### 2-2. Cocos Creator 3.8 직렬화 및 `.meta` 검증

Context7으로 Cocos Creator 3.8 공식 매뉴얼(`scripting/reference/attributes.html`, `scripting/decorator.html`, `asset/prefab.html`, `editor/assets`)과 실제 저장소 에셋 파일을 교차 검증해 다음 사실을 확인했다.

1. **프리팹·컴포넌트 참조는 UUID 기준이다:**
   - `XPItemController.ts.meta`의 UUID `8784f461-f208-43d7-ae7c-35761d17d112`는 `XPItem.prefab:139`에서 압축 UUID `"__type__": "8784fRh8ghD1658NXYdF9ES"`로 바인딩되어 있다.
   - `XPItem.prefab.meta`의 UUID `cd4dfe64-c868-4db0-a325-b717cd0fecb1`은 `Enemy.prefab:493`(`EnemyController.xpItemPrefab`)과 `main.scene:5267`(루트 프리팹 인스턴스 `cc.PrefabInfo.asset`) 두 곳에서 `"__uuid__"`로 참조된다.
   - `menu.scene`, `result.scene`, 다른 프리팹 7종에는 위 두 UUID와 `XPItemController`·`xpItemPrefab`·`xpValue` 참조가 0건이다.
2. **`@property` 키와 프리팹 JSON 동기화:**
   - 공식 매뉴얼 확인 결과, `@property` 필드명을 바꿀 때 `formerlySerializedAs`를 두지 않으면 역직렬화 시 이전 키(`xpValue`·`xpItemPrefab`)를 읽지 못하고 기본값으로 초기화된다.
   - 따라서 `SpCrystal.prefab`의 `"xpValue": 10`을 `"spValue": 10`으로, `Enemy.prefab`의 `"xpItemPrefab"`을 `"spCrystalPrefab"`으로 코드와 같은 커밋에서 함께 전환해 에디터 오픈 시점에 참조가 끊어지지 않게 보장한다.
3. **`SpCrystal.prefab.meta`의 `syncNodeName` 처리 경계:**
   - 현재 `XPItem.prefab.meta` 11줄에는 `"userData": { "syncNodeName": "XPItem" }`이 기록되어 있다.
   - [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1·§5 규칙과 편집 잠금 훅(`gate-scripts.mjs`)에 따라 AI는 `.meta` 파일 내용을 직접 수정하지 않고, 에디터 종료 상태에서 `git mv`로 파일명만 옮겨 UUID(`cd4dfe64-c868-4db0-a325-b717cd0fecb1`)를 보존한다.
   - `user-verification`에서 사용자가 Cocos 에디터로 `SpCrystal.prefab`을 열어 확인·저장하면 에디터가 `SpCrystal.prefab.meta`의 `syncNodeName`을 갱신할 수 있으며, 변경이 생기면 `PR승인` 후 커밋한다. 따라서 자동 가드 테스트는 `syncNodeName` 값을 단언하지 않고 `uuid` 보존만 검증한다.
4. **에디터 종료 사전 조건:**
   - Cocos 에디터가 열린 채 외부에서 `git mv`를 실행하면 에디터 파일 감시자가 삭제와 신규 임포트로 오인해 새 UUID를 발급하고, 그 순간 `Enemy.prefab`과 `main.scene`의 UUID 참조가 끊겨 `Missing Script`·`Missing Prefab` 오류가 발생한다. `implementation`에서 `git mv` 실행 전 반드시 Cocos 에디터 종료를 확인한다.

### 2-3. 의존성·수명주기·경계 조건 점검

- **동적 노드 이름 조회 0건:** `game/assets/scripts/**/*.ts` 전체에서 `getChildByName`·`find` 호출을 전수 조사한 결과, 씬 노드 이름으로 탐색하는 대상은 `UICanvas`·`HUD`·`LabTail`·`Name`·`Breakdown`뿐이며 `DeckManager`·`ExperienceManager`·`XPItem`은 0건이다. `main.scene` 노드 `_name` 변경이 런타임 탐색을 깨뜨리지 않는다.
- **순환 참조 차단 구조 유지:** `SpCrystalController`는 `SpDropManager`를 직접 import하지 않고 `init(...)`의 `onAbsorb`·`getPickupRadius` 콜백 역주입 구조를 그대로 유지한다. `SpCrystalLogic.ts`는 주석만 갱신하므로 `logic/` 비-`cc` 순수성 가드(`ScriptsFolderRefactor.test.ts`)를 위반하지 않는다.
- **풀 재사용·이중 흡수·무할당 불변식 유지:** `SpCrystalController`의 `_absorbed` 멱등 잠금, `TIER_COLORS` 정적 캐시, `init()` 상태 초기화, `update()` 진입부 `GameManager.instance` 호이스트(비활성화 금지), `SpDropManager`의 `_mergeCandidates` 버퍼 재사용과 `_absorb` 1회 바인딩은 변경하지 않는다.
- **고아 `.meta` 0건:** `.ts`+`.ts.meta`, `.prefab`+`.prefab.meta`를 짝으로 `git mv`하므로 `ScriptsFolderRefactor.test.ts`와 `wf check-meta`를 모두 통과한다.

---

## 3. 구현 상세 사양

### 3-1. 스크립트·프리팹 4파일 `git mv` 개명

> **쉬운 풀이:** SP 결정 스크립트와 프리팹 파일 이름, 그리고 짝이 되는 `.meta` 파일 이름을 에디터가 꺼진 상태에서 `git mv`로 옮겨 기존 UUID 연결을 끊지 않고 이름만 `SpCrystal`로 바꾼다.

1. Cocos Creator 에디터가 완전히 종료되어 있는지 사용자에게 확인한다.
2. 아래 4개 파일을 내용 변경 없이 `git mv`로 이동한다.
   - `git mv game/assets/scripts/components/combat/XPItemController.ts game/assets/scripts/components/combat/SpCrystalController.ts`
   - `git mv game/assets/scripts/components/combat/XPItemController.ts.meta game/assets/scripts/components/combat/SpCrystalController.ts.meta`
   - `git mv game/assets/prefabs/XPItem.prefab game/assets/prefabs/SpCrystal.prefab`
   - `git mv game/assets/prefabs/XPItem.prefab.meta game/assets/prefabs/SpCrystal.prefab.meta`

### 3-2. 런타임 코드 4개 파일 갱신

> **쉬운 풀이:** SP 결정 컴포넌트 클래스와 `spValue`·`spCrystalPrefab` 속성 이름, 적 사망 시 결정을 떨어뜨리는 메서드 이름을 새 이름으로 맞춘다. 드롭·자석 비행·흡수·병합 동작은 그대로 유지한다.

1. **`game/assets/scripts/components/combat/SpCrystalController.ts`:**
   - `@ccclass('XPItemController')` → `@ccclass('SpCrystalController')`
   - `export class XPItemController` → `export class SpCrystalController`
   - `@property xpValue: number = 10;` → `@property spValue: number = 10;` (주석에서 구 `XPItem.prefab` 호환 사유 문구 제거 → `/** 이 결정이 주는 SP 수량 */`)
   - `_onAbsorb` 필드 타입과 `init` 파라미터 타입의 `ctrl: XPItemController` → `ctrl: SpCrystalController`
   - `init`, `mergeSp`, `consumeUnabsorbed`, `update`, `_applyVisual` 내부의 `this.xpValue` → `this.spValue` (5곳)
   - JSDoc의 `XPItemController` → `SpCrystalController`
2. **`game/assets/scripts/systems/SpDropManager.ts`:**
   - `import { XPItemController } from '../components/combat/XPItemController';` → `import { SpCrystalController } from '../components/combat/SpCrystalController';`
   - `_activeCrystals`, `_absorb`, `spawnSpCrystal` 내 `node.getComponent(...)`, `_removeActive`의 타입·컴포넌트 인자를 `SpCrystalController`로 교체
   - `_fillMergeCandidates`의 `ctrl.xpValue` → `ctrl.spValue` (2곳)
   - `spawnSpCrystal` JSDoc의 `XPItemController` → `SpCrystalController`, `XPItem.prefab` → `SpCrystal.prefab`
3. **`game/assets/scripts/components/enemy/EnemyController.ts`:**
   - `@property(Prefab) xpItemPrefab: Prefab | null = null;` → `@property(Prefab) spCrystalPrefab: Prefab | null = null;` (주석: `/** 사망 시 스폰할 SP 결정 프리팹 (인스펙터에서 연결) */`)
   - `_startDeath()`의 주석(`XP 1회 드롭` → `SP 결정 1회 드롭`)과 호출(`this._dropXpItem()` → `this._dropSpCrystal()`) 갱신
   - `private _dropXpItem(): void` → `private _dropSpCrystal(): void` (본문의 `this.xpItemPrefab` → `this.spCrystalPrefab` 2곳; `this._data.xpDrop`은 데이터 호환을 위해 유지)
4. **`game/assets/scripts/logic/combat/SpCrystalLogic.ts`:**
   - 53줄 주석 `/** XPItem.prefab(20px) 기준 ... */` → `/** SpCrystal.prefab(20px) 기준 ... */`

### 3-3. 프리팹·씬 직렬화 갱신 (3파일)

> **쉬운 풀이:** 프리팹과 씬 파일에 저장된 옛 속성 키와 계층 노드 이름을 코드의 새 이름에 맞게 고쳐, 에디터를 열었을 때 연결이 끊어지지 않고 인스펙터와 씬 계층에 새 이름이 곧바로 보이게 한다.

1. **`game/assets/prefabs/SpCrystal.prefab`:**
   - `[0]` `cc.Prefab`: `"_name": "XPItem"` → `"_name": "SpCrystal"`
   - `[1]` `cc.Node`: `"_name": "XPItem"` → `"_name": "SpCrystal"`
   - `[6]` 컴포넌트(`"__type__": "8784fRh8ghD1658NXYdF9ES"`): `"xpValue": 10` → `"spValue": 10`
   - `fileId`, `_spriteFrame`, `pickupRadius`, `cc.PrefabInfo`는 건드리지 않는다.
2. **`game/assets/prefabs/Enemy.prefab`:**
   - `[20]` 컴포넌트(`"__type__": "d76cfWqLxFJmLZuNm2oVJRU"`): `"xpItemPrefab":` → `"spCrystalPrefab":` (`"__uuid__": "cd4dfe64-c868-4db0-a325-b717cd0fecb1"`, `"__expectedType__": "cc.Prefab"` 그대로 보존)
3. **`game/assets/scenes/main.scene`:**
   - 무관한 미커밋 1줄(`_orthoHeight`) 원복 완료 상태에서 아래 3곳의 표시명만 갱신한다.
     - 4445줄 (`cc.Node`, `GrowthStatProvider` 컴포넌트 보유): `"_name": "DeckManager"` → `"_name": "GrowthStatProvider"`
     - 4751줄 (`cc.Node`, `SpDropManager` 컴포넌트 보유): `"_name": "ExperienceManager"` → `"_name": "SpDropManager"`
     - 5307줄 (`CCPropertyOverrideInfo`, `propertyPath: ["_name"]`, `targetInfo.localID: ["8b9dj2f+hF3YvM/P2iW+Jk"]`): `"value": "XPItem"` → `"value": "SpCrystal"`

### 3-4. 정본 갱신 (1파일)

> **쉬운 풀이:** 코드 규약 정본의 싱글톤 소비 예시 표에 남아 있는 옛 컴포넌트 이름을 `SpCrystalController`로 맞춘다.

- **`docs/development/spec/code-conventions.md`** 234줄: 풀링 노드 호이스트 예시 목록의 `XPItemController` → `SpCrystalController`
- 갱신 후 `node .claude/workflow.mjs canon-done docs/development/spec/code-conventions.md`로 상태 파일에 기록한다.

### 3-5. 회귀 가드 테스트 (`tests/game/shared/F174bRenameXpItemPrefab.test.ts`)

> **쉬운 풀이:** 파일 개명, `.meta` UUID 보존, 프리팹·씬의 새 필드명과 노드명 바인딩, 그리고 옛 심볼 재유입 차단을 자동 테스트로 고정해 이후 작업에서 이름이나 연결이 되돌아가는 사고를 막는다.

`F180` 취지를 반영해 일회성 과잉 단언은 배제하고 장기 회귀 가치가 있는 핵심 계약만 간결하게 검증한다.

1. **파일 전환 및 `.meta` UUID 보존:**
   - 구 4파일(`XPItemController.ts`·`.meta`, `XPItem.prefab`·`.meta`) 부재, 신 4파일(`SpCrystalController.ts`·`.meta`, `SpCrystal.prefab`·`.meta`) 존재
   - `SpCrystalController.ts.meta` UUID(`8784f461-f208-43d7-ae7c-35761d17d112`), `SpCrystal.prefab.meta` UUID(`cd4dfe64-c868-4db0-a325-b717cd0fecb1`) 일치
2. **프리팹·씬 직렬화 정합성:**
   - `SpCrystal.prefab`: `cc.Prefab._name === 'SpCrystal'`, 루트 `cc.Node._name === 'SpCrystal'`, 컴포넌트(`8784fRh8ghD1658NXYdF9ES`)에 `spValue` 존재 및 `xpValue` 부재
   - `Enemy.prefab`: 컴포넌트(`d76cfWqLxFJmLZuNm2oVJRU`)의 `spCrystalPrefab.__uuid__ === 'cd4dfe64-c868-4db0-a325-b717cd0fecb1'`, `__expectedType__ === 'cc.Prefab'` 및 `xpItemPrefab` 부재
   - `main.scene`: `700740pRCtOpooZZYAl8CKW` 보유 노드 `_name === 'GrowthStatProvider'`, `2e5adzpA5NJkYA7AK48joGA` 보유 노드 `_name === 'SpDropManager'`, `cd4dfe64-c868-4db0-a325-b717cd0fecb1` 참조 프리팹 인스턴스의 `_name` 오버라이드 값 `=== 'SpCrystal'`
3. **구 심볼 재유입 차단 (TypeScript AST):**
   - `game/assets/scripts/**/*.ts` 전체에서 `XPItemController`·`xpItemPrefab`·`_dropXpItem`·`xpValue`에 대한 정적 import·re-export·동적 import·require·식별자·`@ccclass` 문자열 리터럴이 0건임을 검증한다.
   - `SpCrystalController.ts`의 `@ccclass('SpCrystalController')`·`spValue` 선언과 `EnemyController.ts`의 `spCrystalPrefab` 선언 존재를 검증한다.

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:**
   - `tests/game/shared/F174bRenameXpItemPrefab.test.ts`를 먼저 작성해 의도한 RED 실패(구 파일 잔존, 프리팹·씬 구 키·노드명, 구 심볼 참조 검출)를 확인한다.
   - `docs/qa/f174b-rename-xp-item-prefab-test.md` 초안을 작성한 뒤 `pnpm wf ready-impl`로 진입한다.
2. **`implementation`:**
   - 사용자에게 Cocos 에디터 종료 여부를 확인한다.
   - §3-1~§3-4를 순서대로 적용하고 `node .claude/workflow.mjs canon-done docs/development/spec/code-conventions.md`를 기록한다.
   - `F174bRenameXpItemPrefab.test.ts` GREEN을 확인한 뒤 `pnpm wf start-verification`으로 진입한다.
3. **`verification`:**
   - `pnpm wf verify`로 Biome·전체 TypeScript(`full`)·전체 Vitest 통과와 `node .claude/workflow.mjs check-links`·`check-meta` 통과를 확인한다.
   - `docs/qa/f174b-rename-xp-item-prefab-test.md` 자동 검증 절을 실제 통과 근거로 확정하고 구현을 커밋한다.
   - 선택한 독립 코드 리뷰어로 `BASE..HEAD` 전체 diff를 검토하고 결과를 `docs/qa/f174b-rename-xp-item-prefab-review-issues.md`에 기록한 뒤 `pnpm wf pass review`로 `user-verification`에 진입한다.
4. **`user-verification` (Draft PR 생성 후 사용자 에디터·인게임 검증):**
   - 사용자가 Cocos Creator 에디터를 열어 다음을 확인한다.
     1. 콘솔에 `Missing Script`·`Missing Prefab` 오류가 0건인지 확인한다.
     2. `main.scene` 계층에서 `GrowthStatProvider`, `SpDropManager`, `SpCrystal` 노드 표시명을 확인한다.
     3. `SpCrystal.prefab`을 열어 루트 이름 `SpCrystal`, `SpCrystalController` 컴포넌트, `spValue: 10`, `pickupRadius: 50`을 확인하고 필요 시 저장한다(에디터가 `SpCrystal.prefab.meta`의 `syncNodeName`을 `"SpCrystal"`로 갱신하면 `PR승인` 뒤 함께 커밋).
     4. `Enemy.prefab`을 열어 `EnemyController`의 `spCrystalPrefab` 슬롯에 `SpCrystal` 프리팹이 자동 연결되어 있는지 확인한다.
     5. 인게임 실행에서 적 처치 → SP 결정 드롭 → 자석 비행 흡수 → 80개 상한 병합 → HUD 누적 SP 가산이 기존과 동일하게 동작하는지 확인한다.
5. **`pr-ready` (`PR승인` 이후):**
   - 에디터에서 갱신된 `SpCrystal.prefab.meta`(발생 시)를 확인·커밋하고, 상태 확정 문서를 갱신한다.
     - [`next-up.md`](../next-up.md): `§0`에서 `F174b` 제거, `§1` 1순위 `F155`의 `F174b 후` 선행 표기 정리
     - [`backlog-implement-archive.md`](../backlog-implement-archive.md): 최상단에 `F174`(`F174a` PR #149 · `F174b` PR 번호) 통합 완료 항목 추가
     - 본 계획 문서 상태를 `완료`로 갱신
   - `pnpm wf approve-pr` → `gh pr ready` → `gh pr merge --squash` → `node .claude/lib/gbrain-sync.mjs` → `node .claude/workflow.mjs pr-done`으로 완결한다.

---

## 5. 독립 코드 리뷰어 확정

변경 규모는 코드 4파일(약 40줄)·프리팹/씬 JSON 3파일·정본 1파일·가드 테스트 1파일로 소규모이지만, Cocos 프리팹·씬 직렬화 키와 UUID 정합성 교차 확인이 중요하다.

- **확정 리뷰어:** **`gpt`** (`codex exec`, `gpt-6.3-astra`, `pnpm wf set-reviewer gpt` 기록 완료 — 사용자 선택). 비정상 종료·할당량 소진 시 [`ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백) 절차에 따라 `gemini` 독립 서브에이전트로 자동 폴백한다.
