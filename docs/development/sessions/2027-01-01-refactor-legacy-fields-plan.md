# 레거시 필드 정리 (`F202` · `F205`) 구현 계획

- **날짜:** 2027-01-01
- **브랜치:** `feat/refactor-legacy-fields`
- **상태:** 계획 작성 완료 (승인 대기)
- **닫는 백로그:** `F202` · `F205` ([`backlog-implement.md`](../backlog-implement.md))
- **정본:** [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#5-신규확장-json-5종-스키마-계약과-참조-무결성) §5 — `enemies.json`의 `xpDrop` → `spDrop` 필드 전환 완료 상태를 스키마 계약에 반영한다.

---

## 1. 백로그 확인과 설계 방식

### 1.1 백로그 확인 결과

- **활성 대기열 ([`next-up.md`](../next-up.md)):** `§0` 연속 후속 `F207`(적↔적 분리·우선순위·돌진 제한)의 핸드오프 메모가 가중치 기준으로 기존 이름 `xpDrop`을 언급하고 있다. 이번 슬라이스에서 필드명을 `spDrop`으로 정리하고 `next-up.md`의 `F207` 메모도 `spDrop`으로 함께 맞춘다. `§1`의 `F186`은 `F186c`에서 `enemies.json`의 수치 튜닝을 예정하고 있어, 필드명 개명을 먼저 끝내 두면 `F186c`의 변경 관심사도 깔끔해진다.
- **보관 백로그 ([`backlog-implement.md`](../backlog-implement.md)):** 아래 두 항목을 이 슬라이스에서 닫는다.
  - **`F202`:** XP 체계가 SP 결정 드랍으로 전환된 뒤에도 `enemies.json`, `GameTypes.ts`, `EnemyController.ts`에 남아 있는 레거시 `xpDrop` 필드명을 `spDrop`으로 일괄 개명한다.
  - **`F205`:** 중앙 고정형 디펜스 전환(`PlayerController` 이동 절단) 뒤에도 런타임 소비처 없이 남아 있는 `player.json`의 `speed: 300`과 `IPlayerBaseData.speed`를 제거한다.

### 1.2 설계 방식 결정

- **선택 방식:** `planning.md` 내장 설계 점검 직행 (별도 설계 스킬 호출 없음)
- **사유:** 두 항목 모두 기존 데이터·타입의 이름 개명과 미사용 필드 삭제로 요구사항과 변경 경로가 이미 확정되어 있고, 게임 동작이나 아키텍처 경계를 새로 설계할 요소가 없기 때문이다.

---

## 2. 문제 정의 · 성공 기준 · 대안 비교

### 2.1 문제와 성공 기준

피벗 이후 경험치(XP) 드랍은 SP 결정 드랍으로, 플레이어 자유 이동은 중앙 고정형으로 바뀌었다. 그러나 적 데이터에는 여전히 `xpDrop`이라는 이름이 남아 있고, 플레이어 기본 데이터에는 더 이상 어느 코드도 읽지 않는 `speed` 필드가 호환용 잔재로 남아 있다. 이 상태를 두면 바로 다음 연속 후속인 `F207`(적 우선순위 가중치)이나 `F186c`(적 데이터 확장)가 옛 필드명을 그대로 이어받아 레거시 명칭이 새 모듈까지 퍼지게 된다.

이번 슬라이스의 성공 기준은 다음과 같다.

1. `game/assets/resources/data/enemies.json`의 적 12종 모두 `"xpDrop"` 키를 `"spDrop"`으로 바꾸고, 기존 수치는 하나도 바꾸지 않는다.
2. `game/assets/scripts/data/GameTypes.ts`의 `IEnemyData.xpDrop`을 `spDrop: number`로 개명하고 JSDoc 주석을 SP 드랍량으로 갱신한다. 같은 파일의 `IPlayerBaseData.speed`와 주석을 삭제한다.
3. `game/assets/resources/data/player.json`에서 미사용 `"speed": 300` 항목을 삭제하고 나머지 6개 필드(`maxHp`, `collisionRadius`, `pickupRadius`, `hurtboxRadius`, `hurtboxOffsetY`, `roundDurationSec`)를 그대로 보존한다.
4. `game/assets/scripts/components/enemy/EnemyController.ts`의 `_dropSpCrystal()`이 `this._data.spDrop`을 전달한다.
5. 회귀 차단 테스트(`tests/game/shared/LegacyFieldsGuard.test.ts`)가 `enemies.json` 전 항목의 유한 비음수 `spDrop` 보유와 `xpDrop` 부재, `player.json`의 `speed` 부재, `game/assets/scripts/**/*.ts` 전체의 `xpDrop` AST 참조 0건과 `IPlayerBaseData` 내 `speed` 속성 부재를 검증한다.
6. 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#5-신규확장-json-5종-스키마-계약과-참조-무결성) §5의 `enemies.json` 설명과 [`next-up.md`](../next-up.md)의 `F207` 메모를 `spDrop` 기준으로 맞춘다.

### 2.2 범위 밖 (비목표)

- 적별 `spDrop` 수치 조정이나 12종 로스터·스탯 재편은 `F186c`의 범위이므로 이번 슬라이스에서 수치를 건드리지 않는다.
- `DataManager`의 런타임 JSON 스키마 검증 도입은 `D2`의 범위다.
- 적 이동 속도(`enemies.json`·`IEnemyData.speed`)와 이펙트 속도(`vfx-lab.json`·`VfxRecipeLogic`의 `speed`)는 실제 사용 중인 필드이므로 건드리지 않는다.
- 과거 세션 문서(`docs/development/sessions/**`)와 QA 시점 기록에 남은 `xpDrop` 언급은 [`docs-references.md`](../spec/docs-references.md#9-과거-결정-기록은-고치지-않는다--예외-둘) §9에 따라 수정하지 않는다.

### 2.3 대안 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. 미구현 (`F186c`까지 보류)** | 당장 PR 하나를 줄인다. | 직후 착수할 `F207`이 `xpDrop`을 새 로직에 끌어다 쓰게 되어 나중에 개명 범위가 넓어진다. | 기각 |
| **B. `xpDrop`·`spDrop` 이중 호환 필드 유지** | 과도기 하위 호환을 챙긴다. | `enemies.json`은 사용자 세이브가 아니라 패키지 번들 정적 데이터라 이중 호환이 불필요하고 오히려 두 필드 중 어느 쪽이 기준인지 혼란이 생긴다. | 기각 |
| **C. 일괄 정리 + AST·JSON 회귀 가드 추가** | 핵심 4개 파일만 고쳐 한 번에 마무리하고, 테스트로 구 필드 재유입을 영구 차단한다. | 없음(참조 지점이 이미 4개 파일로 작다). | **채택** |

---

## 3. 상세 변경 사양

### 3.1 데이터 JSON (`enemies.json` · `player.json`)

> **쉬운 풀이:** 적 데이터 파일에서 옛 이름 `xpDrop`을 `spDrop`으로 바꾸고, 중앙 고정형 캐릭터가 쓰지 않는 이동 속도 값(`speed: 300`)을 플레이어 데이터 파일에서 뺀다. 게임 플레이 수치와 동작은 그대로다.

- **`game/assets/resources/data/enemies.json`**
  - 12개 적 객체의 `"xpDrop"` 키를 모두 `"spDrop"`으로 개명한다.
  - 수치 보존 목록: `cheonyeo: 20`, `dalgyal: 18`, `dokkaebi: 35`, `jangsanbeom: 26`, `eodukshini: 22`, `bulgasari: 26`, `kumiho: 30`, `imugi: 48`, `mulgwisin: 40`, `dueokshini: 35`, `yacha: 28`, `geuseundae: 26`.
- **`game/assets/resources/data/player.json`**
  - `"speed": 300` 줄을 삭제한다.
  - 유지되는 6개 필드: `maxHp`(100), `collisionRadius`(20), `pickupRadius`(50), `hurtboxRadius`(34), `hurtboxOffsetY`(0), `roundDurationSec`(600).

### 3.2 타입 계약과 적 컨트롤러 (`GameTypes.ts` · `EnemyController.ts`)

> **쉬운 풀이:** TypeScript 타입 정의와 적이 죽을 때 SP 결정을 떨어뜨리는 코드가 새 이름 `spDrop`만 보도록 맞추고, 플레이어 기본 스탯 타입에서 쓸모없는 `speed`를 없앤다.

- **`game/assets/scripts/data/GameTypes.ts`**
  - `IPlayerBaseData`에서 `speed: number` 선언과 상단 주석(`이동 속도 (units/sec) — 플레이어 이동 절단 뒤 P-3a 전까지 데이터 호환용 유지`)을 삭제한다.
  - `IEnemyData`에서 `xpDrop: number`를 `spDrop: number`로 개명하고, JSDoc 주석을 `/** 사망 시 드롭하는 SP 량 */`으로 갱신한다.
- **`game/assets/scripts/components/enemy/EnemyController.ts`**
  - `_dropSpCrystal()`(396행)의 `SpDropManager.instance?.spawnSpCrystal(...)` 호출 인자 `this._data.xpDrop`을 `this._data.spDrop`으로 바꾼다.

### 3.3 정본과 활성 대기열 정합화 (`mvp-rewards-save.md` · `next-up.md`)

> **쉬운 풀이:** 기획 정본과 다음 작업 목록에 남아 있던 `xpDrop` 표기를 `spDrop`으로 맞춰, 다음 슬라이스가 이미 바뀐 옛 이름을 보고 헷갈리지 않게 한다.

- **`docs/planning/mvp-rewards-save.md` §5 2번 항목**
  - `기존 xpDrop 필드를 spDrop으로 전환하고 중앙 고정 환경 수치를 반영한다.`를 현재 상태에 맞게 `spDrop` 필드를 사용하며 `F186c`에서 중앙 고정 환경 수치를 반영한다는 서술로 갱신한다.
- **`docs/development/next-up.md` `§0` `F207` 행**
  - 이어받을 핵심 맥락의 `` `xpDrop` 가중치 `` 표기를 `` `spDrop` 가중치 ``로 갱신한다.

---

## 4. 경계 조건 · 수명주기 · 호환성 점검

- **전역 참조 전수 확인:** `game/assets/**`, `tests/**`, `tools/**`, `docs/development/spec/**`, `docs/planning/**` 전체 검색 결과 `xpDrop` 코드·데이터 참조는 `enemies.json`, `GameTypes.ts`, `EnemyController.ts` 세 곳뿐이며, `player.json`의 `speed`를 읽는 코드·테스트·도구는 0건이다.
- **데이터 흐름과 불변조건:** `DataManager`는 `data/player`와 `data/enemies`를 로드할 때 필드명을 하드코딩하지 않는다. `SpDropManager.spawnSpCrystal`은 전달받은 숫자에 대해 `shouldSpawnSpCrystal(amount)`로 0 이하를 거르므로, 12종 모두 기존과 동일한 양수 `spDrop`을 유지하면 드랍·병합·수집 동작이 100% 일치한다.
- **수명주기 · 씬 · 프리팹 · `.meta`:** `@property` 선언, 프리팹, 씬, `.meta` 파일 변경이 없으므로 직렬화 깨짐이나 UUID 변경 위험이 없다. 풀 재사용 경로(`EnemyController.init` → `_dropSpCrystal`)의 상태 소유권도 변하지 않는다.
- **외부 입력 · 저장 · 보안 경계:** 변경 대상은 패키지 내부의 정적 리소스 JSON과 내부 타입 정의뿐이며, 세이브 포맷(`localStorage`)이나 외부 입력 경계는 건드리지 않는다.

---

## 5. 테스트 계획 (`qa-setup` RED → `implementation` GREEN)

신규 가드 테스트 파일 **`tests/game/shared/LegacyFieldsGuard.test.ts`** 1개를 작성한다. `ScriptAst` 헬퍼([`tests/game/helpers/ScriptAst.ts`](../../../tests/game/helpers/ScriptAst.ts))를 재사용해 주석이나 문자열 리터럴 오탐 없이 AST 수준으로 검사한다.

1. **`enemies.json` `spDrop` 계약 및 `xpDrop` 부재:**
   - 모든 항목이 유한한 0 이상 숫자인 `spDrop`을 가진다.
   - 어느 항목에도 `'xpDrop' in enemy`가 참이지 않다.
2. **`player.json` `speed` 부재 및 필수 필드 보존:**
   - `'speed' in player`가 거짓이다.
   - 필수 6개 필드(`maxHp`, `collisionRadius`, `pickupRadius`, `hurtboxRadius`, `hurtboxOffsetY`, `roundDurationSec`)가 유한 숫자로 유지된다.
3. **AST 레거시 참조 0건 가드:**
   - `game/assets/scripts/**/*.ts` 전체에서 `findForbiddenReferences(sourceFile, ['xpDrop'])` 결과가 빈 배열이다.
   - `GameTypes.ts`의 `IEnemyData` 인터페이스 멤버에 `spDrop`이 있고 `xpDrop`이 없으며, `IPlayerBaseData` 인터페이스 멤버에 `speed`가 없다.

기존 테스트(`EnemyRoster.test.ts`, `PlayerHitbox.test.ts`, `P2cSpCrystalTimer.test.ts` 등)와 전체 TypeScript 검사(`tsc --noEmit`)는 회귀 확인으로 함께 통과해야 한다.

---

## 6. PR 크기 재점검 및 리뷰 설정

### 6.1 설계 완료 후 PR 크기 재점검

| 항목 | 측정 결과 | 기준 | 판정 |
|---|---|---|---|
| 핵심 변경 파일 수 | 4개 (`enemies.json`, `player.json`, `GameTypes.ts`, `EnemyController.ts`) | 5~8개 이하 | 기준 이내 |
| 예상 프로덕션 변경 줄 수 | 약 20줄 내외 (JSON 키 치환 12줄 + 필드 삭제 1줄 + 타입·호출부 수정 ~5줄) | 300~400줄 이하 | 기준 이내 |
| 섞인 관심사 수 | 1개 (피벗 후 남은 데이터·타입 레거시 필드 정리) | 1개 | 기준 이내 |
| 부가 파일 (참고) | 테스트 1개(`LegacyFieldsGuard.test.ts`), 문서 정합화 2개(`mvp-rewards-save.md`, `next-up.md`) | — | — |

- **판정:** 모든 기준을 여유 있게 충족하므로 **단일 슬라이스**로 유지한다.

### 6.2 독립 코드 리뷰 권장 모델 레벨

- **권장 리뷰어 · 모델 레벨:** 기본 Gemini 독립 서브에이전트, **`"Gemini Neon (High)"`** (소형 데이터·코드 리팩토링, 코어 상태 머신·세이브·보안 경계 변경 없음). 1차 지적 반영 확인용 2차 재리뷰 시 `"inherit"`을 사용한다.
- 사용자가 다른 모델 레벨이나 GPT(`codex exec`) 전환을 원하면 `pnpm wf set-reviewer gpt`로 변경할 수 있다.
