# 문서·워크플로 테스트 정리 및 `tests/game/shared/` 8파일 범용명 리네임 (F180b)

> `tests/docs/`의 실험실·전체 주석 가드 2개 파일을 단일 스캔 테스트 `CommentPlanGuard.test.ts`로 통합하고, `tests/workflow/TestsFolderRefactor.test.ts`에 남은 일회성·중복 단언과 RED 임시 래퍼를 정리하며, `tests/game/shared/`의 슬라이스 ID·리팩터 기반 파일 8개를 역할 중심 범용명으로 리네임해 `F180`을 완결한다.

- **작성일:** 2026-12-23
- **브랜치:** `feat/f180b-tidy-test-guards-and-names`
- **상태:** 완료 (PR #154)
- **대상 항목:** `F180b` (`F180` 2차 완결 — 문서·워크플로 테스트 정리 및 `tests/game/shared/` 8파일 범용명 리네임)
- **정본:** 없음 — 기존 정본 규칙([`code-conventions.md`](../spec/code-conventions.md#테스트-전략) · [`docs-references.md`](../spec/docs-references.md#9-과거-결정-기록은-고치지-않는다--예외-둘) · [`backlog.md`](../backlog.md#사용법--운영-규칙)) 범위 안에서 테스트 파일 통합·일회성 단언 축소·범용명 리네임과 경로 링크 치환만 수행하며 정본 명세는 바꾸지 않는다
- **코드 리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium` — 사용자 확정, `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 배경과 목표

### 1-1. 문제 정의

선행 슬라이스 `F180a`(PR #153)에서 `tests/game/shared/`의 중복 AST 파싱과 일회성 단언을 정리했지만, 테스트 스위트 전반에는 세 가지 잔여 정리 과제가 남아 있다.

1. **문서 주석 가드의 실험실 14개 파일 이중 스캔과 파일 분리:** `tests/docs/F155aStripLabPlanRefs.test.ts`(132줄)는 `components/lab/`·`logic/lab/` 14개 파일을 `checkBareSection: true`로 검사하고, `tests/docs/F155bStripMainPlanRefs.test.ts`(83줄)는 `game/assets/scripts/` 전체 65개 파일(실험실 14개 포함)을 `checkBareSection: false`로 검사한다. `findCommentViolations`의 엄격 모드(`checkBareSection: true`)가 일반 모드(`false`)의 모든 규칙을 포함하는 진상위집합인데도 파일이 둘로 갈려 있어, 실험실 14개 파일이 매 실행마다 두 번 읽혀 두 번 AST 파싱되고 Vitest 워커가 `typescript` 패키지를 두 번 초기화한다.
2. **`TestsFolderRefactor.test.ts`의 일회성·중복 단언과 RED 임시 래퍼 잔존:** [`TestsFolderRefactor.test.ts`](../../../tests/workflow/TestsFolderRefactor.test.ts)(419줄)에는 이미 다음 테스트(`topDirs.toEqual(['docs', 'game', 'tools', 'workflow'])`)가 완전히 보장하는 구 폴더 부재 단언(`tests/logic/`·`tests/helpers/`), `F172b` 구현 전 RED 실패를 유도하려고 임시로 넣었던 동적 import 래퍼 `loadTestDiscovery()`와 중복 인터페이스 선언, 그리고 [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts)(정적 단일 진실) 및 [`WfCliCostTrim.test.ts`](../../../tests/workflow/WfCliCostTrim.test.ts)(`wf check-links` E2E 10건)와 100% 겹치는 `wf check-links` 샌드박스 E2E(불필요한 `git`·자식 프로세스 1회 기동)가 그대로 남아 있다.
3. **`tests/game/shared/` 8개 파일의 슬라이스 ID·일회성 리팩터 파일명:** `tests/game/shared/` 11개 테스트 파일 중 3개(`I18nFoundation`·`I18nKeyGuard`·`ObjectPooling`)만 역할 기반 범용명이고, 나머지 8개(`F153aLabBoundaryCore`·`F153bLabBoundaryCaster`·`F174aRenameXpDeckSystems`·`F174bRenameXpItemPrefab`·`F180aPruneGameAstTests`·`P2aArenaCut`·`P2bCardLevelupCut`·`ScriptsFolderRefactor`)는 완료된 슬라이스 ID나 일회성 개명·절단 사건명을 파일명으로 달고 있다. 파일명만 보고는 현재 어떤 장기 계약을 지키는지 바로 파악하기 어렵고, `P-3a` 이후 새 작업에서 관련 가드를 찾을 때 과거 슬라이스 번호를 기억해야 한다.

### 1-2. 성공 기준

1. `tests/docs/F155aStripLabPlanRefs.test.ts`와 `tests/docs/F155bStripMainPlanRefs.test.ts`를 단일 파일 `tests/docs/CommentPlanGuard.test.ts`로 통합한다. 기존 단위 테스트 9건과 실물 수량 하한(전체 65개 이상 · 실험실 14개 이상)을 누락 없이 유지하면서, 전체 65개 스크립트를 1회만 읽고 파싱하도록 단일 스캔으로 전환한다.
2. [`TestsFolderRefactor.test.ts`](../../../tests/workflow/TestsFolderRefactor.test.ts)에서 일회성 구 폴더 부재 단언, `loadTestDiscovery()` 동적 import 래퍼와 중복 타입, RED 문구, 중복 `wf check-links` E2E를 제거하고 `.claude/lib/test-discovery.mjs` 정적 import로 정리한다. 살아 있는 4영역 구조·`applicableGates`·`resolveFeatureTest` 단위 9건·`ready-impl` E2E 3건은 단 한 건도 줄이지 않는다.
3. `tests/game/shared/` 8개 파일을 내용 변경 없는 순수 `git mv`(`R100`)로 역할 기반 범용명으로 리네임한다.
4. 통합·리네임으로 경로가 바뀐 파일들을 마크다운 상대 링크로 가리키는 과거 세션 문서 2곳([`2026-12-23-f155b-strip-main-plan-refs-plan.md`](2026-12-23-f155b-strip-main-plan-refs-plan.md) 2곳 · [`2026-12-23-f180a-prune-game-ast-tests-plan.md`](2026-12-23-f180a-prune-game-ast-tests-plan.md) 7곳)의 링크 대상 경로만 [`docs-references.md`](../spec/docs-references.md#9-과거-결정-기록은-고치지-않는다--예외-둘) §9·§10 예외 규칙에 따라 치환해 `wf check-links` 깨짐을 0건으로 유지한다.
5. `pr-ready` 상태 확정 시 [`next-up.md`](../next-up.md) `§0`의 `F180b` 행을 플레이스홀더 행(`| — | — | — | 없음 | — |`)으로 비우고 `docs/development/backlog-implement-archive.md`에 `F180`(`F180a`·`F180b`) 완료 기록을 이관한다.
6. 통합 검증(`pnpm wf verify`: `biome` · `tsc` · 전체 `vitest`)과 `pnpm wf check-links`가 모두 통과하며, `F180` 완료 시점의 전체 `vitest` 실행 시간을 실측해 후속 `F130` 진행 필요성 재판단 근거를 남긴다.

### 1-3. 범위 밖 (비목표)

- **`tests/docs/helpers/CommentPlanGuard.ts` 및 `tests/game/helpers/ScriptAst.ts` 코드·주석:** 두 공용 헬퍼는 동작 변경이 없으며 `tests/**/helpers/**`는 `CSO_PATHS` 대상이므로 건드리지 않는다("건드리지 않은 코드의 주석은 손대지 않는다" 규칙 준수).
- **`tests/game/combat/P2cSpCrystalTimer.test.ts` 및 `tests/workflow/TestsFolderRefactor.test.ts` 파일명 변경:** [`next-up.md`](../next-up.md) `§0` 합의 범위(`F155a/b` 통합 · `TestsFolderRefactor` 정리 · `shared` 8파일 리네임)를 벗어나지 않도록 파일명을 유지한다.
- **기존 문서·주석 백로그 항목:** `tests/docs/DocsReferences.test.ts` 과거-사건 단언 4건(`F94`), `tests/docs/DocLinks.test.ts` `findBrokenLinks` 문자열 검사(`F82` ②), 본편 단독 절 번호(`§`) 정리 및 `bare-section` 전역 확장(`F181`), `workflow.mjs` 테스트 직접 호출(`F130`)은 각자 별도 항목에서 다룬다.
- **게임 프로덕션 코드와 에셋:** `game/**` 아래 스크립트·씬·프리팹·`.meta`·데이터 JSON은 한 줄도 수정하지 않는다.

---

## 2. 실물 조사 근거와 대안 비교

### 2-1. 2026-12-23 현재 코드베이스(`7d5e870`) 실측

- **브랜치 기준 확인:** 로컬 `HEAD`와 `origin/main` 모두 `7d5e870`(PR #153 `F180a` 스쿼시 머지)과 일치한다.
- **`tests/docs/` 이중 스캔 실물 확인:**
  - [`tests/docs/helpers/CommentPlanGuard.ts`](../../../tests/docs/helpers/CommentPlanGuard.ts)의 `findCommentViolations(source, options)`는 공통 4종(`plan-file`·`qa-file`·`session-dir`·`plan-ref`)을 항상 검사하고, `options.checkBareSection === true`일 때만 `bare-section`을 추가로 검사한다. 따라서 실험실 14개 파일에 `{ checkBareSection: true }` 1회만 호출하면 기존 두 파일의 검사를 완전히 포함한다.
  - `listTsFilesUnder(['game/assets/scripts'])`는 OS와 무관하게 POSIX 구분자(`game/assets/scripts/components/lab/...`)로 경로를 생성하므로, 접두사 `game/assets/scripts/components/lab/`·`game/assets/scripts/logic/lab/` 일치 검사로 실험실 파일을 오탐 없이 분별할 수 있다.
- **`TestsFolderRefactor.test.ts` 중복·임시 래퍼 실물 확인:**
  - L101–104(`tests/logic/`·`tests/helpers/` 부재)는 바로 다음 L106–118(`topDirs.toEqual(['docs', 'game', 'tools', 'workflow'])`)이 100% 포함한다.
  - L82–88의 `loadTestDiscovery()` 동적 import 래퍼와 L34–44의 중복 인터페이스 선언은 `F172b` 구현 전 RED 유도용 임시 코드였으며, [`tsconfig.tests.json`](../../../tsconfig.tests.json)이 `"allowJs": true`와 `".claude/lib/**/*.mjs"`를 이미 포함하고 [`test-discovery.mjs`](../../../.claude/lib/test-discovery.mjs)가 `// @ts-check` JSDoc 타입을 제공하므로 정적 import로 안전하게 대체된다(바로 옆 `change-set.mjs`가 같은 방식으로 이미 정적 import 중이다).
  - L407–418(`wf check-links`가 `./lib/link-check.mjs` 직접 호출 + 깨진 링크 차단 E2E)은 [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts) L306–311(정적 단일 진실)과 [`WfCliCostTrim.test.ts`](../../../tests/workflow/WfCliCostTrim.test.ts) L156–256(`wf check-links` E2E 10건)과 100% 중복되며, L414가 파일 내 유일한 `git(...)` 호출처다.
- **리네임·통합 대상 파일의 외부 참조 전수 검색:**
  - `tests/**` 및 `.claude/**` 내부에서 대상 10개 파일(`F155a`·`F155b`·`shared` 8파일)의 파일명을 참조하는 코드: **0건**.
  - `git ls-files docs` 전체 마크다운 파일 중 대상 10개 파일을 마크다운 링크 `](...)`로 가리키는 위치: 정확히 2개 세션 문서 9곳뿐이다.
    - [`2026-12-23-f155b-strip-main-plan-refs-plan.md`](2026-12-23-f155b-strip-main-plan-refs-plan.md): L21, L29 (`F155aStripLabPlanRefs.test.ts` 2곳)
    - [`2026-12-23-f180a-prune-game-ast-tests-plan.md`](2026-12-23-f180a-prune-game-ast-tests-plan.md): L137–143 (`shared` 7파일 7곳; `F180aPruneGameAstTests.test.ts`는 백틱 텍스트만 존재)
  - [`link-check.mjs`](../../../.claude/lib/link-check.mjs)의 `findMismatchedLinkLabels`는 `.md` 표시 텍스트만 검사하므로, 위 9곳의 표시 텍스트(`[당시 파일명]`)는 역사적 기록으로 유지하고 대상 경로(`(...)`)만 새 파일 경로로 치환하면 기록 왜곡 없이 `wf check-links`를 통과한다.

### 2-2. 대안 비교

| 결정 지점 | 안 A (채택) | 안 B (기각) | 채택 근거 |
|---|---|---|---|
| **PR 분할 여부** | `F180b` 단일 PR (문서 통합 + 워크플로 정리 + `shared` 8파일 `R100` 리네임) | `F180b`(문서·워크플로)와 `F180c`(`shared` 8파일 리네임) 2개 PR 분리 | 실질 로직 수정은 2~3개 파일 약 150줄 이내이고 `shared` 8파일은 내용 무변경 `git mv`라 리뷰 부담이 작다. `F180`을 2개 PR(`a`·`b`)로 깔끔히 종결한다 |
| **`shared` 8파일 내부 `describe` 접두사** | **내용 무변경 순수 `git mv`(`R100`)** 유지 | 파일명 변경과 함께 7개 파일 내부 `describe('F153a ...')` 등 문자열도 일괄 편집 | `R100` 순수 이동으로 Git 이력 추적(`git log --follow`)과 "단언·로직 무변경"을 리뷰에서 100% 보증하고 diff를 최소화한다 |
| **`qa-setup` 테스트 게이트 처리** | `skip-qa` + `skip-test` (기존 테스트 통합·정리·리네임 전용 슬라이스 선례 준수) | `F180bTidyTestGuardsAndNames.test.ts` 신규 피처 테스트 추가 | 슬라이스 ID 테스트명을 범용명으로 정리하는 작업에서 또 다른 슬라이스 ID 테스트 파일을 신설하면 목적과 정면으로 모순된다. 신규 프로덕션 로직이 없으므로 `skip-test`가 적합하다 |
| **세션 문서 링크 치환 방식** | 링크 경로 `(...)`만 새 파일로 치환하고 표시 텍스트는 당시 파일명 유지 | 표시 텍스트까지 새 파일명으로 변경 | [`docs-references.md`](../spec/docs-references.md#9-과거-결정-기록은-고치지-않는다--예외-둘) §9의 "경로를 따라가는 치환" 예외에 가장 정확히 맞으며, 당시 세션 문장의 역사적 사실이 왜곡되지 않는다 |

### 2-3. 경계 조건 · 불변식 · 신뢰 경계 점검

- **단일 스캔 누락 방지 (`CommentPlanGuard.test.ts`):** `listTsFilesUnder(['game/assets/scripts'])`가 실험실 14개 파일을 빠뜨릴 경우 `checkBareSection: true`가 한 번도 돌지 않고 조용히 통과할 위험이 있다. 이를 막기 위해 전체 파일 수 `>= 65`와 실험실 파일 수 `>= 14`를 함께 단언한다. 또한 `LAB_PREFIXES`에 말미 `/`를 붙여 `components/lab-extra/` 같은 유사 폴더명 오탐을 차단한다.
- **`tests/` 4영역·도메인 구조 불변식:** `tests/game/shared/`의 8개 파일은 같은 디렉터리 안에서 파일명만 바뀌므로 파일 수(11개), 도메인 대칭, `tests/game/` 비-크로스-import 규칙(`code-conventions.md` 「테스트 전략」)에 영향이 없다.
- **테스트 파일명 중복 방지 (`resolveFeatureTest` `ambiguous` 경계):** 새로 부여하는 9개 파일명(`CommentPlanGuard.test.ts` 및 `shared` 8개)이 `tests/` 전체 4영역의 기존 파일명과 단 하나도 겹치지 않음을 확인했다.
- **보안·신뢰 경계 (`CSO_PATHS`):** `tests/**/helpers/**`·`.claude/**`·`game/**`를 일절 수정하지 않으므로 보안 점검 대상 파일 변경이 없다.

---

## 3. 구현 상세 사양

### 3-1. 문서 주석 가드 단일 스캔 통합 (`tests/docs/CommentPlanGuard.test.ts`)

> **쉬운 풀이:** 실험실용과 전체용으로 나뉘어 실험실 파일 14개를 두 번씩 검사하던 주석 가드 테스트 두 개를 `CommentPlanGuard.test.ts` 한 파일로 합쳐, 모든 게임 스크립트를 한 번만 읽고 검사하게 만든다.

- **파일 교체:** `tests/docs/F155aStripLabPlanRefs.test.ts`와 `tests/docs/F155bStripMainPlanRefs.test.ts`를 삭제하고 `tests/docs/CommentPlanGuard.test.ts`를 신설한다(필요 시 `git mv` + 통합으로 이력 연결).
- **단위 테스트 2개 묶음 (기존 9건 전부 유지):**
  1. `describe('CommentPlanGuard 엄격 규칙 — 실험실 주석 가드(checkBareSection: true)')`: 기존 `F155a` 단위 테스트 6건 전부 보존(`plan-file`·`session-dir`, `plan-ref`, `bare-section` 14케이스, 통과 케이스, 템플릿·정규식 뒤 주석, `CANON_MD_BEFORE_RE`·`hasAdjacentCanonMd`).
  2. `describe('CommentPlanGuard 전역 규칙 — 계획·결정·QA 참조 차단(checkBareSection: false)')`: 기존 `F155b` 단위 테스트 3건 전부 보존(전역 8케이스, 일반 명사·실존 정본·단독 절 번호 통과, `isCanonMdPath`).
- **단일 스캔 실물 회귀 가드 1개 묶음:**
  - 상수:
    - `SCRIPT_DIRS = ['game/assets/scripts'] as const`
    - `LAB_PREFIXES = ['game/assets/scripts/components/lab/', 'game/assets/scripts/logic/lab/'] as const`
  - 판별 함수: `isLabScript(relPath: string): boolean` — `LAB_PREFIXES.some((prefix) => relPath.startsWith(prefix))`
  - 테스트 2건:
    1. `game/assets/scripts 아래 전체 파일이 65개 이상이고 실험실 파일이 14개 이상 존재한다` — `files.length >= 65`, `labFiles.length >= 14` 동시 단언.
    2. `전체 스크립트는 계획·결정·QA 참조가 0건이고 실험실 파일은 단독 절 번호(§) 위반도 0건이다` — `files`를 1회 순회하며 각 파일을 1회만 `fs.readFileSync`하고 `findCommentViolations(content, { checkBareSection: isLabScript(relPath) })`를 1회만 호출해 위반을 누적·보고한다.

### 3-2. 워크플로 테스트 일회성·중복 정리 (`tests/workflow/TestsFolderRefactor.test.ts`)

> **쉬운 풀이:** `tests/` 폴더 구조를 점검하는 테스트에서 이미 다른 단언과 겹치는 옛 폴더 삭제 확인, 구현 전 임시 로딩 래퍼, 다른 파일과 겹치는 중복 링크 검사 E2E를 덜어내어 테스트를 간결하고 빠르게 만든다.

- **정적 import 전환:** `pathToFileURL` import, `TEST_DISCOVERY_MJS` 상수, `DiscoveryResult`·`TestDiscoveryModule` 수동 인터페이스, `loadTestDiscovery()` 함수를 모두 제거하고 아래 정적 import로 교체한다.
  - `import { resolveFeatureTest, toPascal } from '../../.claude/lib/test-discovery.mjs';`
  - `resolveFeatureTest 단위 테스트` 9건에서 불필요한 `async`와 `await loadTestDiscovery()` 호출을 제거한다.
- **일회성·중복 단언 제거:**
  - L101–104 `it('tests/logic/과 최상위 tests/helpers/ 디렉터리가 제거되어 있다')` 제거(바로 아래 `topDirs.toEqual(['docs', 'game', 'tools', 'workflow'])`와 100% 중복).
  - L122 `expect(fs.existsSync(gameDir), 'tests/game/ 디렉터리가 아직 없습니다.').toBe(true);` 제거(위 테스트와 `readdirSync`가 이미 보장).
  - L407–418 `it('wf check-links가 .claude/lib/link-check.mjs를 직접 호출해 깨진 링크를 차단한다')` 제거 및 미사용 `git` import 제거([`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts) L306–311 및 [`WfCliCostTrim.test.ts`](../../../tests/workflow/WfCliCostTrim.test.ts) L156–256과 100% 중복).
- **상단 주석 동기화:** 삭제한 `check-links`·임시 동적 import 설명을 제거하고 현재 책임(`tests/` 4영역 구조 · `applicableGates` 경계 · `.claude/lib/test-discovery.mjs` 단위/E2E)에 맞게 갱신한다.

### 3-3. 게임 공용 테스트 8파일 범용명 리네임 (`tests/game/shared/`)

> **쉬운 풀이:** 완료된 작업 번호나 일회성 리팩터 이름이 붙어 있던 게임 공용 테스트 8개를 현재 지키는 역할이 바로 드러나는 범용 이름으로 바꾼다. 파일 내용은 한 줄도 고치지 않고 이동만 해서 회귀 가드가 그대로 보존되게 한다.

모든 8개 파일은 내용 수정 없는 순수 `git mv`(`R100`)로 리네임한다.

| # | 현재 파일명 (`tests/game/shared/`) | 새 범용명 (`tests/game/shared/`) | 현재 검증 책임 |
|---:|---|---|---|
| 1 | `F153aLabBoundaryCore.test.ts` | `LabBridgeCore.test.ts` | `LabPort` 동결·레지스트리 및 `createLabBridge` 코어·비동기 경합·HUD 핸들 소유권 (7건) |
| 2 | `F153bLabBoundaryCaster.test.ts` | `LabBoundaryAndCaster.test.ts` | `SpellCaster` 실험실 브리지 연동·수명주기(6건) + 실험실 경계 AST 가드 4종(4건) |
| 3 | `F174aRenameXpDeckSystems.test.ts` | `SpAndGrowthManagersGuard.test.ts` | `SpDropManager`·`GrowthStatProvider` `.meta` UUID·`main.scene`·싱글톤·구 심볼 0건 (3건) |
| 4 | `F174bRenameXpItemPrefab.test.ts` | `SpCrystalPrefabGuard.test.ts` | `SpCrystal` `.meta`·프리팹·`main.scene` 직렬화·`@property` 계약·구 심볼 0건 (6건) |
| 5 | `F180aPruneGameAstTests.test.ts` | `ScriptAst.test.ts` | `tests/game/helpers/ScriptAst.ts` 공용 AST 헬퍼 단위 테스트 (6건) |
| 6 | `P2aArenaCut.test.ts` | `IteratorSpreadAndViewBounds.test.ts` | `F150` 이터레이터 펼치기 0건 + 레이어/스케줄러/동적 뷰 경계 순수 회귀·AST 가드 (12건) |
| 7 | `P2bCardLevelupCut.test.ts` | `RemovedCardSystemGuard.test.ts` | 삭제된 카드·레벨업 모듈/데이터/`LevelUp`/i18n/실험실 재유입 차단 + UI 순수 회귀 (6건) |
| 8 | `ScriptsFolderRefactor.test.ts` | `ScriptsStructureGuard.test.ts` | `logic/`·`components/` 도메인 구조, `logic/` `cc` 참조 0건(AST), 고아 `.meta` 0건 (4건) |

### 3-4. 과거 세션 문서 경로 링크 치환 및 백로그·대기열 동기화

> **쉬운 풀이:** 파일 이름이 바뀌면서 깨질 과거 계획 문서의 링크 9곳만 새 파일 경로로 이어 주고, 작업이 끝나면 대기열에서 `F180b`를 비운 뒤 완료 아카이브에 `F180` 전체를 기록한다.

- **세션 문서 링크 경로 치환 (`implementation` 단계, 표시 텍스트 원문 유지):**
  - [`2026-12-23-f155b-strip-main-plan-refs-plan.md`](2026-12-23-f155b-strip-main-plan-refs-plan.md) L21·L29: `(../../../tests/docs/F155aStripLabPlanRefs.test.ts)` → `(../../../tests/docs/CommentPlanGuard.test.ts)`
  - [`2026-12-23-f180a-prune-game-ast-tests-plan.md`](2026-12-23-f180a-prune-game-ast-tests-plan.md) L137–143: 7개 표 행의 `(../../../tests/game/shared/<구 파일명>)` → `(../../../tests/game/shared/<새 범용명>)`
- **대기열·아카이브 갱신:**
  - `implementation` 단계: [`next-up.md`](../next-up.md) `§0`의 `F180b` 상태를 `진행중`으로 갱신한다.
  - `pr-ready` 상태 확정 단계:
    1. [`next-up.md`](../next-up.md) `§0`의 `F180b` 행을 `BacklogTwoTier.test.ts` 규칙에 맞는 빈 플레이스홀더 행(`| — | — | — | 없음 | — |`)으로 비운다.
    2. `docs/development/backlog-implement-archive.md` 최상단에 `F180`(`F180a` PR #153 + `F180b` PR #<번호>) 완료 기록을 이관한다.
    3. 이 계획 문서의 상태를 `완료 (PR #<번호>)`로 갱신한다.

---

## 4. 검증 계획과 단계별 실행 순서

1. **`qa-setup`:**
   - `game/**` 변경이 없고 신규 프로덕션 로직 없이 기존 테스트 통합·정리·리네임만 수행하므로 아래 두 생략 명령을 기록한 뒤 `pnpm wf ready-impl`로 진입한다.
     - `pnpm wf skip-qa "테스트 파일 통합·정리·리네임 및 세션 링크·백로그 동기화 슬라이스(game/** 변경 없음)"`
     - `pnpm wf skip-test "신규 프로덕션 로직 없이 기존 테스트 통합(CommentPlanGuard.test.ts)·정리·범용명 리네임만 수행하며, 통합·개명된 전체 Vitest 스위트와 check-links로 검증"`
2. **`implementation`:**
   - 구현 착수 직전 기준선(`F155a`+`F155b`+`TestsFolderRefactor` 단독 및 전체 `pnpm wf verify` 시간)을 기록한다.
   - `tests/docs/CommentPlanGuard.test.ts` 통합 작성 및 구 2파일 삭제 → 단일 실행(`--reporter=dot`) 통과 확인.
   - [`TestsFolderRefactor.test.ts`](../../../tests/workflow/TestsFolderRefactor.test.ts) 정리 → 단일 실행(`--reporter=dot`) 통과 확인.
   - `tests/game/shared/` 8파일 `git mv` 리네임(내용 무변경) → `git status`/`git diff --find-renames --summary`로 `R100` 8건 확인.
   - 과거 세션 문서 2곳(9링크) 경로 치환 및 [`next-up.md`](../next-up.md) `§0` 상태 `진행중` 갱신 → `node .claude/workflow.mjs check-links` 통과 확인.
   - `pnpm wf start-verification`으로 `biome` · `tsc` · 전체 `vitest` 통과 확인 및 전후 실행 시간 비교 기록.
3. **`verification`:**
   - `pnpm wf canon-skip "기존 정본 규칙 범위 내 테스트 통합·일회성 정리·범용명 리네임 및 세션 링크 치환(정본 명세 변경 없음)"` 기록.
   - 기능 단위로 커밋한 뒤 확정된 독립 코드 리뷰어로 `BASE..HEAD` 전체 diff 검토 → `docs/qa/f180b-tidy-test-guards-and-names-review-issues.md` 기록 → `pnpm wf pass review`.
   - `pnpm wf verify`와 `node .claude/workflow.mjs check-links` 최종 통과 확인.
4. **`user-verification` → `pr-ready`:**
   - Draft PR 생성 후 사용자 확인 및 `PR승인` 대기 → `pr-ready`에서 계획 문서 완료 표시·`next-up.md` `§0` 비우기·`backlog-implement-archive.md` `F180` 이관 커밋 → Draft 해제·스쿼시 머지·`gbrain-sync`·`pr-done`.

---

## 5. 잔여 위험과 롤백 방법

- **잔여 위험 1 — 단일 스캔 통합 시 실험실 엄격 모드 누락:** `CommentPlanGuard.test.ts`에서 실험실 경로 판별(`isLabScript`)이 경로 구분자나 접두사 불일치로 `false`를 반환하면 실험실 14개 파일에 `bare-section` 검사가 적용되지 않은 채 초록불이 뜰 수 있다. → **완화:** `labFiles.length >= 14`를 테스트로 직접 단언해 매칭 실패를 즉시 실패로 드러낸다.
- **잔여 위험 2 — 과거 세션 문서 외 미발견 링크 깨짐:** 마크다운 링크가 다른 추적 문서에 남아 있으면 리네임 후 `check-links`가 실패한다. → **완화:** 사전 전수 검색으로 2개 파일 9곳임을 확인했고, 구현 후 `wf check-links`와 `DocLinks.test.ts`로 전량 재검증한다.
- **롤백 방법:** 게임 프로덕션 코드와 에셋 변경이 없는 테스트·문서 전용 변경이므로, 머지 후 문제가 발견되면 해당 스쿼시 커밋 1건을 `git revert`해 즉시 원복할 수 있다.
