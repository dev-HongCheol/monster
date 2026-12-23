# F174a 구 XP·카드 매니저 명칭 정리 1단계 — 코드 리뷰 이슈

- **브랜치:** `feat/f174a-rename-xp-deck-systems`
- **리뷰어:** `gemini` (`Gemini Neon (High)` 읽기 전용 독립 서브에이전트)
- **리뷰 일시:** 2026-12-23
- **리뷰 범위:** `7620d9a8e809a2e0b85dcdac27f3cef2a6e2a9f9..64fdb40bed2f1f47ada64a235490e01a78d2e345` (커밋 `64fdb40`)
- **종합 판정:** `Yes` (Critical 0 · Important 0 · Minor 2 보류)

---

## 1. 검토 범위와 `.meta` 확인

- **확인한 파일 (19개 전수 검토):**
  - 개명 파일 4개: `game/assets/scripts/systems/SpDropManager.ts`(·`.meta`), `game/assets/scripts/systems/GrowthStatProvider.ts`(·`.meta`)
  - 런타임 호출처 4개: `GameManager.ts`, `SpellCaster.ts`, `EnemyController.ts`, `HudController.ts`
  - 주석 동기화 4개: `XPItemController.ts`, `LabPort.ts`, `DebugEnhancementSeed.ts`, `VfxRecipeLogic.ts`
  - 테스트 3개: `tests/game/shared/F174aRenameXpDeckSystems.test.ts`(신규), `tests/game/shared/P2bCardLevelupCut.test.ts`, `tests/game/spell/DebugEnhancementSeed.test.ts`
  - 문서 4개: `docs/development/sessions/2026-12-23-f174a-rename-xp-deck-systems-plan.md`, `docs/qa/f174a-rename-xp-deck-systems-test.md`, `docs/development/backlog-implement.md`, `docs/development/backlog.md`
- **제외 항목:** `pnpm-lock.yaml`·바이너리·이미지·모델 에셋 변경 없음.
- **`.meta` 및 씬 UUID 대조 결과:**
  - `git diff --name-status -M ... -- '*.meta'`에서 2건 모두 `R100`(내용 무변경 1:1 이동)임을 확인했고, BASE와 HEAD의 `.meta` 최상위 `uuid`가 그대로 유지됐다.
    - `ExperienceManager.ts.meta` → `SpDropManager.ts.meta`: `2e5adce9-0393-4991-803b-00ae3c8e8180` (`main.scene:4820` 압축 UUID `2e5adzpA5NJkYA7AK48joGA` 일치)
    - `DeckManager.ts.meta` → `GrowthStatProvider.ts.meta`: `70074d29-442b-4ea6-8a19-658025f02296` (`main.scene:4489` 압축 UUID `700740pRCtOpooZZYAl8CKW` 일치)
  - UUID 중복 사용 0건, 신규 `.meta` 조기 커밋 0건, AI의 `.meta` 직접 생성·수정 정황 0건, 씬·프리팹 변경 0건이다.

---

## 2. 강점

- 승인된 계획의 19개 파일만 정확히 반영했고, `F174b` 대상(`XPItemController`, `XPItem.prefab`, `@property xpItemPrefab`, `_dropXpItem`, `main.scene` 노드 `_name`)과 건드리지 않은 구 주석(`EnhancementLogic.ts:15`)을 그대로 유지했다.
- `@property` 필드가 0개인 매니저 2종만 먼저 분리해 `.ts`와 `.ts.meta`를 함께 옮겼고, `F174aRenameXpDeckSystems.test.ts`에서 원본 UUID와 `main.scene` 압축 UUID를 동시에 고정 검증했다.
- `SpellCaster.ts`·`SpDropManager.ts`·`GrowthStatProvider.ts`의 싱글톤 `onLoad`/`onDestroy` 대칭 해제, 진입부 1회 호이스트, 비동기 콜백 `this.isValid` 가드, `@param` 주석, 로그 접두사가 빠짐없이 동기화됐다.
- `logic/` 3개 파일은 주석만 갱신해 비-`cc` 순수성과 실험실 경계를 유지했다.
- 계획·QA 문서가 한국어 서술형·인과 설명·정본 참조 규약을 충실히 지켰다.

---

## 3. 이슈 목록

### Critical
이슈 없음 (`game/assets/scripts/**`, `.meta` 2종, `main.scene` 압축 UUID 바인딩, 호출처 4개 파일, 테스트 3개 파일 전수 확인).

### Important
이슈 없음 (요구사항·계획 정합성, 타입 안전성, 수명주기·싱글톤 규약, 보안 기본선, 문서 규약 확인).

### Minor (기본 보류)

1. **`tests/game/shared/F174aRenameXpDeckSystems.test.ts:95-115, 195-213` — AST 검출기 경계 보강 여지 (보류)**
   - **내용:** `findForbiddenReferences`가 `@_decorator.ccclass('ExperienceManager')` 프로퍼티 접근 형태와 `typeof import('./ExperienceManager')`(`ts.ImportTypeNode`)는 검사하지 않고, `collectImportsAndIdentifiers`의 `identifiers`에는 `import` 선언 바인딩 식별자도 포함된다.
   - **보류 사유:** 현재 코드베이스는 모두 `const { ccclass } = _decorator;` 형태를 쓰고 Biome과 TypeScript가 미사용 import를 이미 차단하므로 오작동이나 회귀 누수 위험이 없다. 이번 순수 개명 PR 범위를 벗어나지 않도록 현 상태로 보류하고, 필요 시 추후 테스트 헬퍼 정리 때 함께 보강한다.

2. **`tests/game/shared/F174aRenameXpDeckSystems.test.ts:40-51` — `collectTsFiles` 재귀 단계 정렬 반복 (보류)**
   - **내용:** 재귀 호출마다 `results.sort()`가 반복 실행된다(기존 `P2bCardLevelupCut.test.ts:18-29`와 동일한 패턴).
   - **보류 사유:** 대상 파일 수가 적어 실행 시간 영향이 사실상 없다. 추후 AST 가드 공용 헬퍼를 분리할 때 최상위 1회 정렬로 정리한다.

---

## 4. 정책 · 설계 의견

해당 없음 (`F174a`/`F174b` 2분할은 `@property` 직렬화 영향 경계에 부합한다).

---

## 5. 미검증 항목 · 잔여 위험 · 되돌리기 방법

- **미검증 항목:** Cocos Creator 에디터에서의 `main.scene` 로드(`Missing Script` 0건, 인스펙터 컴포넌트명 `SpDropManager`·`GrowthStatProvider` 확인)와 프리뷰 브라우저에서의 일반 전투·결과 화면·`?lab=measure&load=max` 수동 검증은 다음 `user-verification` 단계에서 사용자가 수행한다.
- **잔여 위험:** 없음 (`.meta` UUID가 100% 보존되고 전체 타입체크·Biome·전체 Vitest 2,166/2,166이 통과했다).
- **되돌리기 방법:** 문제 발견 시 머지 커밋(또는 `64fdb40`)을 `git revert`하면 개명 4건과 호출처·테스트·문서 변경이 원복된다(`.meta` UUID가 변하지 않아 씬 바인딩도 함께 안전하게 유지된다).

---

## 6. 종합 판정

- **병합 가능 여부 (Ready to merge):** `Yes`
- **근거:** `.meta` UUID 보존과 `main.scene` 압축 UUID 바인딩이 정확히 유지되고, 계획된 19개 파일의 개명·호출처·주석·테스트·문서 동기화가 범위 이탈이나 결함 없이 완료됐다. 발견된 Minor 2건은 테스트 가드의 경계 보강 여지에 그치므로 현 상태로 병합 가능하다.
