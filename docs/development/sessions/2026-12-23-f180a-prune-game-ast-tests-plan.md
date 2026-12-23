# 게임 정적 AST 가드 테스트 공용 파서 통합 및 일회성 단언 축소 (F180a)

> `tests/game/shared/` 아래 정적·리팩터 가드 7개 파일에 복제된 TypeScript AST 파싱·검출 로직을 공용 헬퍼 `tests/game/helpers/ScriptAst.ts`로 통합하고, `P-3a` 개편 시 불필요하게 깨지는 일회성 단언과 중복 가드를 덜어낸다. 아울러 폐기 확정된 `F166`(`pnpm wf id`)을 백로그에서 삭제하고 `next-up.md` `§0` 표 구조를 복구해 연속 후속 `F180b`를 등재한다.

- **작성일:** 2026-12-23
- **브랜치:** `feat/f180a-prune-game-ast-tests`
- **상태:** 완료 (PR #153)
- **대상 항목:** `F180a` (`F180` 1차 — `tests/game/shared/`) · 함께 반영: `F166` 폐기 확정
- **정본:** 없음 — 기존 정본 규칙([`code-conventions.md`](../spec/code-conventions.md#테스트-전략) · [`backlog.md`](../backlog.md#사용법--운영-규칙)) 범위 안에서 게임 정적 테스트 공용 AST 헬퍼를 추출·정리하고 폐기 확정된 `F166`을 백로그에서 제거하는 정리 슬라이스이며 정본 명세는 바꾸지 않는다
- **코드 리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `high` — 사용자 확정, `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 배경과 목표

### 1-1. 문제 정의

`tests/game/shared/`에는 슬라이스마다 추가된 정적·리팩터 가드 테스트 7개 파일(총 2,293줄, 64개 테스트)이 모여 있다. 이 테스트들은 장기 회귀를 막는 중요한 안전망을 담고 있지만, 파일마다 AST 파싱과 검사 함수를 복사해 쌓아 올린 탓에 네 가지 유지보수 문제가 누적되었다.

1. **중복 AST 파싱과 검출 규칙 불일치:** 7개 파일 모두 `collectTsFiles`와 `ts.createSourceFile`을 각자 복제해 캐시 없이 반복 파싱한다. 구현이 흩어지면서 같은 목적의 검출기인데도 동작이 벌어졌다. `ImportTypeNode`(`typeof import(...)`)는 `F153a`·`F153b`만 검사하고 `ScriptsFolderRefactor`·`F174a`·`F174b`·`P2b`는 놓친다. `F174b`의 `inspectClass`는 `get`/`set` 접근자를 누락했고, `F174a`·`F174b`의 경로 매칭은 `.ts`만 처리해 `.js`/`.mjs`/`.cjs` 확장자 참조를 놓친다. `P2b`는 정적 `ImportDeclaration`만 검사해 re-export·동적 `import()`·`require()`를 잡지 못한다.
2. **파일 간 중복 가드와 분산된 헬퍼 단위 테스트:** `F153a`의 AST 가드 3건(`LabPort.ts` 외부 참조 0건 · 비실험실 직접 참조 0건 · 본편 6개 파일 `LabPort` 참조)은 `F153b`의 AST 가드 3건과 100% 동일하거나 진부분집합이다. 또한 AST 검출기 자체를 시험하는 단위 테스트가 3개 파일(`F153a` · `F174a` · `ScriptsFolderRefactor`)에 흩어져 있다.
3. **`P-3a` 개편을 가로막는 일회성·멤버 스냅샷 단언:** 이미 완료된 파일 삭제·이동 확인(구 파일 부재 4곳), 타입체커가 이미 보장하는 호출처 import 중복(`F174a`), `GameManager`·`GrowthStatProvider`·`SpDropManager`·`HudController`·`HudFormatLogic`의 개별 멤버명 목록 스냅샷(`P2b`·`F174a`)은 `P-3a` 세이브·성장 개편 때 정상적인 API 변경에도 거짓 실패를 유발한다. `GameTypes.ts`의 `GameState` enum 완전 일치 스냅샷(`toEqual`)도 신규 상태 추가 시 즉시 깨진다.
4. **대기 중인 백로그 정리와 `next-up.md` `§0` 불변식 복구:** 사용자 결정으로 폐기 확정된 `F166`(`pnpm wf id`)이 `main` 직접 커밋 금지 규칙 때문에 [`backlog-docs.md`](../backlog-docs.md)에 남아 있다. 또한 직전 `F155b` 완료 커밋(`53b1d85`)이 [`next-up.md`](../next-up.md) `§0`의 표를 `현재 없음.` 평문으로 바꾸면서 [`BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts)의 `hasSection0Table` 불변식이 깨진 상태다.

### 1-2. 성공 기준

1. 공용 헬퍼 `tests/game/helpers/ScriptAst.ts`를 신설해 `game/assets/scripts/**/*.ts` 목록 수집·`ts.SourceFile` 1회 파싱 캐시·모듈 지정자 5종 수집(`import`·`re-export`·`ImportTypeNode`·동적 `import()`·`require()`)·경로 해소·금지 심볼 검출·클래스 검사(`get`/`set` 접근자 포함)·식별자/문자열 수집을 단일 정본으로 통합한다.
2. 공용 헬퍼 단위 테스트 `tests/game/shared/F180aPruneGameAstTests.test.ts`를 신설해 기존 3곳(`F153a`·`F174a`·`ScriptsFolderRefactor`)에 흩어져 있던 AST 검출기 자체 테스트를 1회화하고, 통합 시 보강된 엣지 케이스(`ImportTypeNode`·`_decorator.ccclass`·`.js` 확장자·`/index` 정규화·`get`/`set` 접근자·캐시 참조 동일성·반환 배열 불변성)를 검증한다.
3. `tests/game/shared/` 7개 파일의 장기 회귀 가드(`.meta` UUID · 프리팹/씬 직렬화 · 실험실 경계 4종 · `logic/` `cc` 순수성 · 고아 `.meta` 0건 · 구 심볼/모듈/데이터 재유입 0건 · `F150` 이터레이터 펼치기 금지 · 동적 뷰 경계 호출 사슬 · 순수 로직 단위 회귀)는 단 한 건도 누락 없이 유지하면서, `F153a` 중복 AST 블록과 7개 파일의 중복 헬퍼·일회성 단언·취약한 멤버명 스냅샷을 제거한다.
4. [`backlog-docs.md`](../backlog-docs.md)에서 폐기 확정된 `F166` 행을 아카이브에 옮기지 않고 삭제하며 해당 절 소개 문구의 백로그 ID 도구 언급을 보정한다.
5. [`next-up.md`](../next-up.md) `§0`의 정식 5열 표 구조를 복구해 연속 후속 `F180b`를 등재하고, [`backlog-implement.md`](../backlog-implement.md)의 `F180` 상태를 `진행중 (F180a)`로 갱신한다(2,048바이트 상한과 단일 위치 원칙 유지).
6. 통합 검증(`pnpm wf verify`: `biome` · `tsc` · 전체 `vitest`)과 `pnpm wf check-links`가 모두 통과하며, `F155b` 기준선과 대비한 실행 시간 변화를 기록한다.

### 1-3. 범위 밖 (비목표)

- **`F180b` (연속 후속으로 분리):** `tests/docs/F155aStripLabPlanRefs.test.ts`·`F155bStripMainPlanRefs.test.ts`의 실험실 14개 파일 이중 스캔 통합과 `tests/workflow/TestsFolderRefactor.test.ts`의 과거 `tests/logic/`·최상위 `tests/helpers/` 제거 완료 단언 정리는 이번 PR에 섞지 않고 [`next-up.md`](../next-up.md) `§0`의 `F180b`로 넘긴다.
- **기존 문서 백로그 항목:** `tests/docs/DocsReferences.test.ts`의 과거-사건 단언 4건(`F94`)과 `tests/docs/DocLinks.test.ts`의 `findBrokenLinks` 문자열 검사(`F82` ②)는 각자 기존 백로그 항목에서 처리한다.
- **`F130` (`workflow.mjs` 직접 호출):** 이번 `F180a` 완료 후 전체 `vitest` 실행 시간을 재측정해 `F130` 진행 필요성을 다시 판단한다.
- **게임 프로덕션 코드와 에셋:** `game/**` 아래 스크립트·씬·프리팹·`.meta`·데이터 JSON은 한 줄도 수정하지 않는다.

---

## 2. 실물 조사 근거와 대안 비교

### 2-1. 2026-12-23 현재 코드베이스(`53b1d85`) 전수 실측

- **AST 파싱 사용처 전수 확인:** `tests/game/` 전체에서 `typescript` 또는 `ts.createSourceFile`을 쓰는 파일은 이번 대상 7개뿐이다(추가 파일 없음). `tests/game/helpers/`에는 현재 `I18nKeyGuard.ts` 1개만 존재한다.
- **7개 파일 AST 구현 불일치 요약:**

| 항목 | 현재 상태 (7개 파일) | `ScriptAst.ts` 통합 방향 |
|---|---|---|
| 파일 수집·파싱 | 7개 파일에 `collectTsFiles`·`ts.createSourceFile` 7벌 복제, 캐시 0곳 | `getScriptSourceFile`·`getAllScriptSourceFiles` 모듈 캐시 1벌 |
| `ImportTypeNode` | `F153a`·`F153b`만 검사, 나머지 5개 미검사 | `collectModuleSpecifiers` 5종 통합(전 파일 적용) |
| `P2b` 구 모듈 검사 | 정적 `ImportDeclaration` + `includes`만 검사 | `collectModuleSpecifiers` + `matchesForbiddenSpecifier`로 5종 상향 |
| `findForbiddenReferences` | `.ts`만 제거(`.js`/`.mjs`/`.cjs` 미처리), `ImportTypeNode`·`_decorator.ccclass` 미검사 | `collectModuleSpecifiers` 재사용 + `.ts`/`.js` 계열 정규화 + `_decorator.ccclass` 지원 |
| `inspectClass` | `F174b`만 `get`/`set` 접근자 누락, `F174a`만 `found` 없음 | `found`·`exported`·`members`·`staticMembers`·`ccclassArg` + 접근자 포함 통합 |
| `F153a` ↔ `F153b` 중복 | `LabPort` 외부 0건·비실험실 0건 100% 동일, 본편 6개 ⊂ 7개 | `F153b` 단일 소유, `F153a`는 순수 동작 계약 7개만 유지(`typescript` import 제거) |
| `F174a` ↔ `P2b` 중복 | `GrowthStatProvider` 8멤버 100% 중복, `SpDropManager` 3멤버 ⊂ 5멤버 | 양쪽 모두 취약한 메서드명 스냅샷 제거, `F174a`는 `@ccclass`·`static instance`·`_xpPool` 구 심볼 유지 |

- **강화된 규칙의 사전 오탐 확인 (`game/assets/scripts/**/*.ts` 65개 전수 검색):**
  - `_xpPool` 코드 참조: 0건 (`F174a` 전역 금지 심볼에 안전하게 편입 가능).
  - `logic/` 내 `import('cc')` 타입 노드: 0건 (`ImportTypeNode` 확장에 오탐 없음).
  - `DeckLogic`·`ExperienceLogic`·`CardSelectPanel` 코드 참조: 0건 (`EnhancementLogic.ts` 주석 2줄만 존재하며 AST 파싱은 주석을 무시).
- **실측 실행 시간 기준선 (2026-12-23, `53b1d85`):**
  - `F155b` 전체 통합 검사 기준선: 전체 약 25초 (`biome` ~0.5초 · `typecheck full` ~3.3초 · `vitest` 66파일 / 2,186건 ~21.0~21.3초).
  - 이번 대상 7개 파일 단독 실행 실측: 실제 경과 시간(wall-clock) **1.34초** (`collect` **3.25초** · `tests` **2.57초** · `prepare` 1.09초, 64건 통과). 파일별로는 `F153b` 470ms · `P2b` 411ms · `F174a` 398ms · `F174b` 391ms · `F153a` 304ms · `ScriptsFolderRefactor` 298ms · `P2a` 296ms다.
  - 이 실측은 전체 `vitest` 21초 중 7개 AST 테스트의 경과 시간 몫이 1.34초(약 6%)임을 보여 준다. 따라서 이번 슬라이스의 주효과는 파일 내부 중복 파싱·`F153a` `typescript` 로드 제거뿐 아니라 **검출 규칙 드리프트 해소와 `P-3a` 유지보수 비용 절감**에 있다.
- **사전 발견 부수 사실 2건:**
  1. `CSO_PATHS`: `.claude/lib/change-set.mjs:66`에 `'tests/**/helpers/**'`가 포함되어 있으므로 `tests/game/helpers/ScriptAst.ts` 신설 시 `pnpm wf status`에 `cso: 선택(요청 시)`로 표시된다(`/cso`는 개발 단계 기본 선택 — 사용자 요청 시 실행).
  2. `next-up.md` `§0` 불변식 깨짐: `53b1d85` 커밋에서 `§0` 표가 `현재 없음.`으로 대체되어 [`BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts)의 `expect(parsed.hasSection0Table).toBe(true)`가 실패할 수 있는 상태다. 이번 슬라이스에서 `F180b`를 정식 5열 표로 등록하며 함께 복구한다.

### 2-2. 대안 비교

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (채택):** `ScriptAst.ts` + `F180aPruneGameAstTests.test.ts` 신설, 기존 7개 파일 위치 유지(`F153a` AST 블록 완전 제거, 나머지 6개 공용화·일회성 축소) | 공용 AST 캐시·검출기를 `tests/game/helpers/ScriptAst.ts`로 단일화하고 각 테스트 파일은 자기 도메인·슬라이스 책임을 유지한 채 공용 함수를 호출한다 | 파일별 도메인 추적성이 그대로 남고, 변경 diff가 중복 제거와 치환 위주라 GPT 코드 리뷰에서 장기 가드 누락 여부를 1:1로 대조하기 쉽다. `F153a`에서 `typescript` 로드를 완전히 없애고 파일 내부 중복 파싱을 1회로 줄인다 | **채택** |
| **안 B:** 6개 파일의 전역 스크립트 스캔 단언만 새 파일 `GameScriptGuards.test.ts` 1개로 물리 합병 | Vitest 기본 파일 격리(`isolate: true`) 때문에 파일 간 모듈 캐시가 공유되지 않는 점을 해소하려고 모든 전역 AST 스캔을 단일 테스트 파일로 옮긴다 | `typescript` 로드와 65개 파일 파싱이 스위트당 1회로 줄어 CPU를 약 4초 더 아끼지만, 7개 파일 합계 경과 시간이 이미 1.34초에 불과해 체감 단축이 1초 미만이다. 반면 `F174a/b`·`P2a`·`P2b`·`F153b`·`ScriptsFolderRefactor`가 반쪽씩 갈라져 도메인 추적성이 무너지고 대규모 코드 이동으로 리뷰 위험이 커진다 | 기각 |
| **안 C:** `F180a`를 모듈 import 계열(`F153a/b`·`P2a`·`ScriptsFolderRefactor`)과 심볼 AST 계열(`F174a/b`·`P2b`) 2개 PR로 재분할 | 핵심 파일 수를 4~5개 이내로 더 줄이기 위해 `F180a-1`·`F180a-2`로 나눈다 | 개별 PR 크기는 줄지만 `F180` 전체가 3개 PR(`a-1`·`a-2`·`b`)로 쪼개져 `ScriptAst.ts` 인터페이스를 두 번 수정하고 워크플로 왕복 비용이 커진다. 신규 로직은 헬퍼+테스트 250~300줄 수준이고 나머지는 중복 삭제라 단일 PR로 감당 가능하다 | 기각 |

### 2-3. 경계 조건 · 불변식 · 신뢰 경계 점검

- **영역 격리 불변식:** [`code-conventions.md`](../spec/code-conventions.md#테스트-전략)에 따라 `tests/game/`은 `tests/docs/`·`tests/tools/`·`tests/workflow/`를 import하지 않는다. `ScriptAst.ts`는 자체적으로 `ROOT`와 `SCRIPTS_ROOT`를 계산한다.
- **캐시 오염·재진입 방지:** `getAllScriptSourceFiles`는 내부 캐시 배열을 `Object.freeze`하거나 얕은 복사본(`readonly ParsedScriptFile[]`)으로 돌려줘, 호출자가 `.sort()`나 `.push()`를 호출해도 다른 테스트의 캐시를 오염시키지 않는다. `getScriptSourceFile`은 입력 경로의 역슬래시와 선행 `./`를 POSIX 상대경로로 정규화한 뒤 캐시 키로 써서 같은 파일을 두 번 파싱하지 않는다.
- **경로 해석 경계 (`resolveModuleSpecifier`):** `fromFile`에 절대경로가 오든 저장소 상대경로가 오든 동일하게 해석한다. `db://assets/...`는 `game/assets/...`로 변환하고, 상대경로(`./`, `../`)는 기준 파일 디렉터리에서 해석한 뒤 `\.(?:[cm]?ts|[cm]?js)$` 확장자와 말미 `/index`를 제거한다. 외부 패키지(`cc`, `cc/env`, `node:fs`)는 `null`을 반환한다.
- **정확 일치·오탐 방지 (`matchesForbiddenSpecifier` · `findForbiddenReferences`):** 경로 세그먼트별로 확장자(`\.(?:[cm]?ts|[cm]?js)$`)만 제거한 이름이 금지 심볼과 완전 일치할 때만 잡아 `MyExperienceManager` 같은 부분 문자열 오탐을 막는다. 주석과 일반 문자열 리터럴은 AST 노드가 아니거나 지정자 위치가 아니므로 무시한다.
- **비-실험실과 전체 스크립트 범위 구분 (`F153b`):** `F153b`의 비실험실 직접 참조 0건은 `logic/lab/`·`components/lab/`을 제외하지만, 구 경로 `systems/LabRuntime` 0건 가드는 **실험실 내부를 포함한 전체 65개 스크립트**를 검사해야 한다. 두 가드의 범위 차이를 유지한다.
- **보안·신뢰 경계:** `ScriptAst.ts`는 `node:fs` 읽기(`readdirSync`, `readFileSync`)와 `typescript` 메모리 내 구문 파싱만 수행하며 자식 프로세스 실행·네트워크·파일 쓰기를 전혀 하지 않는다(`WorkflowDiet.test.ts` 비-프로세스 규칙 준수). `CSO_PATHS`(`tests/**/helpers/**`)에는 해당하므로 사용자 요청 시 `/cso`로 점검할 수 있다.

---

## 3. 구현 상세 사양

### 3-1. 공용 AST 헬퍼 신설 (`tests/game/helpers/ScriptAst.ts`)

> **쉬운 풀이:** 7개 테스트 파일에 제각각 복사돼 있던 게임 스크립트 수집·AST 파싱·임포트/심볼/클래스 검사 함수를 한 파일로 모아 두고, 한 테스트 파일 안에서 같은 스크립트를 여러 번 읽지 않도록 캐시한다.

- **상수 및 파일·캐시 API:**
  - `ROOT: string` — 저장소 루트 절대경로(`fileURLToPath(import.meta.url)` 기준 3단계 상위).
  - `SCRIPTS_ROOT: string` — `path.join(ROOT, 'game', 'assets', 'scripts')`.
  - `toPosixRel(filePath: string): string` — 절대경로 또는 상대경로를 저장소 루트 기준 POSIX 상대경로로 정규화한다.
  - `collectFilesByExt(dir: string, ext: string): string[]` — 지정 디렉터리 아래 `ext`(`.ts`, `.meta` 등) 파일을 재귀 수집하고 코드포인트 순(`a < b ? -1 : a > b ? 1 : 0`)으로 정렬한다.
  - `collectTsFiles(dir?: string): string[]` — 기본값 `SCRIPTS_ROOT`일 때 캐시된 목록의 복사본을 반환하고, 하위 디렉터리를 넘기면 `collectFilesByExt(dir, '.ts')` 결과를 반환한다.
  - `parseTsSource(fileLabel: string, source: string): ts.SourceFile` — `ts.createSourceFile(fileLabel, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)`를 호출한다.
  - `getScriptSourceFile(relOrAbsPath: string): ts.SourceFile` — POSIX 상대경로 키로 `Map<string, ts.SourceFile>` 캐시를 조회하고 없으면 디스크에서 1회 읽어 파싱·저장한다.
  - `interface ParsedScriptFile { absPath: string; relPath: string; sourceFile: ts.SourceFile }`
  - `getAllScriptSourceFiles(subDir?: string): readonly ParsedScriptFile[]` — `SCRIPTS_ROOT` 전체 `.ts` 파일을 최초 1회 캐시한 뒤, `subDir`(예: `'logic'`)가 주어지면 `game/assets/scripts/${subDir}/` 접두사로 필터링한 새 배열을 반환한다.
- **순수 AST 검출·검사 API (전부 `ts.SourceFile` 또는 `ts.Node` 입력):**
  - `type ModuleSpecifierKind = 'import' | 're-export' | 'import-type' | 'dynamic-import' | 'require'`
  - `interface ModuleSpecifierHit { line: number; specifier: string; kind: ModuleSpecifierKind }`
  - `collectModuleSpecifiers(sf: ts.SourceFile): ModuleSpecifierHit[]` — 정적 `ImportDeclaration`, `ExportDeclaration`(모듈 지정자 포함), `ImportTypeNode`, 동적 `import()`, `require()` 5종을 `ts.isStringLiteralLike`로 수집한다(`line`은 1-based).
  - `resolveModuleSpecifier(fromFile: string, specifier: string): string | null` — `db://assets/` 및 `.` 시작 상대경로를 저장소 기준 POSIX 경로로 해석하고 `\.(?:[cm]?ts|[cm]?js)$`와 말미 `/index`를 제거한다. 외부 모듈은 `null`을 반환한다.
  - `matchesForbiddenSpecifier(specifier: string, forbidden: readonly string[]): string | null` — 지정자 전체 또는 `/`·`\` 분할 세그먼트에서 `\.(?:[cm]?ts|[cm]?js)$`를 제거한 이름이 `forbidden`에 정확 일치하면 해당 심볼을 반환한다.
  - `findForbiddenReferences(sf: ts.SourceFile, forbidden: readonly string[]): string[]` — `collectModuleSpecifiers(sf)` 결과에 `matchesForbiddenSpecifier`를 적용해 모듈 참조 5종을 잡고, 추가로 `@ccclass('...')`·`_decorator.ccclass('...')` 문자열 리터럴과 `ts.isIdentifier` 일치 항목을 `${sf.fileName}:${line} [${kind}] ${name}` 형식으로 반환한다.
  - `interface ClassInspection { found: boolean; exported: boolean; members: Set<string>; staticMembers: Set<string>; ccclassArg: string | null }`
  - `inspectClass(sf: ts.SourceFile, className: string): ClassInspection` — 대상 `ClassDeclaration`의 존재 여부, `export` 여부, `@ccclass`/`_decorator.ccclass` 문자열 인자, 프로퍼티·메서드·`get`/`set` 접근자 이름(`members`)과 `static` 멤버(`staticMembers`)를 수집한다.
  - `collectIdentifiers(root: ts.Node): Set<string>` — 하위 AST 전체의 `Identifier.text` 집합을 반환한다.
  - `collectStringLiterals(root: ts.Node): Set<string>` — 하위 AST 전체의 `ts.isStringLiteralLike` 텍스트 집합을 반환한다.

### 3-2. 공용 AST 헬퍼 단위 테스트 (`tests/game/shared/F180aPruneGameAstTests.test.ts`)

> **쉬운 풀이:** 여러 테스트 파일에 흩어져 있던 AST 검출기 자체 확인 코드를 한 파일로 모으고, 이번 통합으로 보강된 `ImportTypeNode`·`_decorator.ccclass`·`.js` 확장자·캐시 동작을 인메모리 샘플과 실물 캐시로 한 번에 검증한다.

- **단위 테스트 항목 (6개):**
  1. `collectModuleSpecifiers`: 정적 `import`, `import type`, `export ... from`, `export * from`, `ImportTypeNode`, 동적 `import()`, `require()`, 무치환 템플릿 리터럴 8종 검출 및 주석·일반 문자열 무시.
  2. `resolveModuleSpecifier`: 상대경로(`./`, `../`), `db://assets/...`, `.ts`/`.mts`/`.cts`/`.js`/`.mjs`/`.cjs` 확장자 제거, `/index` 정규화, 상대·절대 `fromFile` 동일 결과, 외부 패키지(`cc`, `cc/env`, `node:fs`) `null` 반환.
  3. `findForbiddenReferences`: 모듈 참조 5종(`.ts`·`.js`·`db://assets/` 포함) + `@ccclass('...')` + `_decorator.ccclass('...')` + 식별자 검출, 주석·일반 문자열·부분 일치 식별자(`MyExperienceManager`) 무시.
  4. `inspectClass`: 미존재 클래스(`found: false`), `exported`, `@ccclass` / `_decorator.ccclass`, `staticMembers`, 프로퍼티·메서드·`get`/`set` 접근자 수집.
  5. `collectIdentifiers` · `collectStringLiterals`: 식별자·문자열·무치환 템플릿 리터럴 수집 및 주석 무시.
  6. `getScriptSourceFile` · `getAllScriptSourceFiles`: 동일 파일 재조회 시 캐시 동일 참조(`===`) 반환, `subDir: 'logic'` 필터링 정확성, 반환 배열 변경이 캐시에 영향을 주지 않음.

### 3-3. `tests/game/shared/` 7개 파일별 정리 명세

> **쉬운 풀이:** 각 테스트 파일에서 장기 회귀를 막는 단언은 그대로 살리고, 공용 헬퍼를 불러다 쓰도록 바꿔 중복 파싱과 일회성·멤버 스냅샷 단언만 덜어낸다.

| 파일 | 남길 장기 가드 · 동작 회귀 (`ScriptAst` 적용) | 뺄 · 이관할 항목 (일회성 · 중복) |
|---|---|---|
| [`F153aLabBoundaryCore.test.ts`](../../../tests/game/shared/LabBridgeCore.test.ts) | `LabPort` 동결·레지스트리 계약(2개), `createLabBridge` 코어·비동기 경합·핸들 소유권 계약(5개) — 총 **7개** | `F153b`와 완전 중복·부분집합인 AST 가드 3개, 헬퍼 단위 테스트 1개(`F180aPruneGameAstTests.test.ts`로 이관), `fs`/`path`/`url`/`typescript` import 및 중복 헬퍼 함수 7개 전면 제거 |
| [`F153bLabBoundaryCaster.test.ts`](../../../tests/game/shared/LabBoundaryAndCaster.test.ts) | `SpellCaster` 확장·수명주기 계약(6개), `LabPort.ts` 외부 참조 0건, 비실험실 직접 참조 0건(`F153a` 실패 메시지 이관), **전체 스크립트(실험실 포함)** `systems/LabRuntime` 0건, 본편 7개 `LabPort` 참조 — 총 **10개** | 과거 이관 완료 파일 존재/부재 단언 1개(L394), 중복 AST 헬퍼 6개 제거 (`getScriptSourceFile`·`getAllScriptSourceFiles`·`collectModuleSpecifiers`·`resolveModuleSpecifier` 사용) |
| [`F174aRenameXpDeckSystems.test.ts`](../../../tests/game/shared/SpAndGrowthManagersGuard.test.ts) | 개명 `.meta` UUID 보존 및 `main.scene` 압축 UUID 일치, `SpDropManager`·`GrowthStatProvider`의 `export`·`@ccclass`·`static instance` 계약(1개로 통합), 전체 스크립트 구 심볼(`ExperienceManager`·`DeckManager`·`spawnXpItem`·`_xpPool`) 0건 — 총 **3개** | 헬퍼 단위 테스트(`F180aPruneGameAstTests.test.ts`로 이관), 구 매니저 4파일 부재(L235), 호출처 4개 import 중복(L321), `SpDropManager` 5멤버·`GrowthStatProvider` 8멤버 이름 스냅샷, 중복 AST 헬퍼 6개 제거 |
| [`F174bRenameXpItemPrefab.test.ts`](../../../tests/game/shared/SpCrystalPrefabGuard.test.ts) | `.meta` UUID 보존, `SpCrystal.prefab` 이름·`spValue` 키, `Enemy.prefab` `spCrystalPrefab` UUID, `main.scene` 매니저 노드명·`_name` 오버라이드, 전체 스크립트 구 심볼(`XPItemController`·`xpItemPrefab`·`_dropXpItem`·`xpValue`) 0건, `SpCrystalController`·`EnemyController` `@ccclass`·`@property` 직렬화 선언 계약 — 총 **6개** | 구 `XPItem` 파일 4개 부재 단언(L177), 중복 AST 헬퍼 6개 제거 (`getScriptSourceFile`·`getAllScriptSourceFiles`·`findForbiddenReferences`·`inspectClass` 사용) |
| [`P2aArenaCut.test.ts`](../../../tests/game/shared/IteratorSpreadAndViewBounds.test.ts) | `F150` 이터레이터 펼치기 0건 + `findIteratorSpreads` 단위 테스트(2개), `PlayerLayerLogic`·`FireSchedulerLogic`·`SpawnGeometry`·`isOutsideViewBounds` 순수 회귀(9개), `Projectile`·`EnemyProjectile` 동적 뷰 경계 호출 사슬 AST 가드(1개) — 총 **12개 전부 유지** | 자체 `collectTsFiles` 및 `ts.createSourceFile` 직접 호출 제거(`getAllScriptSourceFiles`·`getScriptSourceFile`·`parseTsSource` 사용, `findIteratorSpreads`가 `ts.SourceFile`을 직접 받도록 전환) |
| [`P2bCardLevelupCut.test.ts`](../../../tests/game/shared/RemovedCardSystemGuard.test.ts) | 구 모듈(`DeckLogic`·`ExperienceLogic`·`CardSelectPanel`, `collectModuleSpecifiers`+`matchesForbiddenSpecifier`로 5종 상향)·`data/cards`/`data/experience`·`IXPData` 재유입 0건, `GameTypes.ts` `GameState`에 `LevelUp` 부재(`toEqual` 스냅샷→`not.toContain('LevelUp')` 완화) 및 `IXPData` 부재, `ko.json`/`en.json` 삭제 12키 부재 및 경계 4키 유지, `FontProbe._tallestCard()` 삭제 카드 5종 부재, `PauseMenuLogic`·`HudFormatLogic` 순수 회귀 — 총 **6개** | 삭제 스크립트 3개·JSON 2개 파일 부재(L116), `GameManager`·`GrowthStatProvider`·`SpDropManager`·`HudController`/`HudFormatLogic` 개별 멤버명 스냅샷 4개(L176·L185·L217·L233), 중복 AST 헬퍼 7개 제거 |
| [`ScriptsFolderRefactor.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts) | `logic/`·`components/` 루트 직계 `.ts` 0건, 도메인 하위 폴더 구조 규칙, `logic/` `cc`/`cc/...` 참조 0건(`getAllScriptSourceFiles('logic')` + `collectModuleSpecifiers`로 `ImportTypeNode` 포함 상향), `game/assets/scripts/` 고아 `.meta` 0건(`collectFilesByExt`) — 총 **4개** | 헬퍼 단위 테스트 1개(`F180aPruneGameAstTests.test.ts`로 이관), 자체 `collectMetaFiles`·`collectTsFiles`·`findCcImports` 제거 |

### 3-4. `F166` 폐기 반영 및 백로그·연속 후속(`F180b`) 정리

> **쉬운 풀이:** 사용자 결정으로 폐기한 `F166`을 문서 백로그 표에서 바로 삭제해 결정 기록을 남기고, 직전 커밋에서 표가 빠진 `next-up.md` `§0`을 정식 표로 복구해 다음 조각 `F180b`를 올려 둔다.

- **`F166` (`pnpm wf id`) 폐기 결정 기록 (2026-12-23 사용자 결정):**
  - **폐기 대상:** [`backlog-docs.md`](../backlog-docs.md) `## 문서 검사 도구 — 링크·정본 등재·회귀망` 표의 `F166` (`🔧 pnpm wf id — 백로그 ID 채번·검색·중복 검사 CLI`).
  - **폐기 사유:** 백로그 2계층 구조(`next-up.md` + `BacklogTwoTier.test.ts`)와 `origin/main` 검색 명령만으로 중복 방지가 충분해 별도 CLI 구현·유지 비용 대비 실익이 없어 폐기한다.
  - **처리 방식:** [`backlog.md`](../backlog.md#사용법--운영-규칙)의 전제 소멸·폐기 규칙에 따라 아카이브 파일로 옮기지 않고 [`backlog-docs.md`](../backlog-docs.md) 표에서 행을 바로 삭제한다. 같은 절 소개 문구에서 `"보완과 백로그 ID 검사 도구라"`를 `"보완이라"`로 함께 보정한다. [`pivot-roadmap.md`](../../planning/pivot-roadmap.md)의 `P-1b` 실행 이력과 `## 기각된 대안`의 `F166` 언급은 2026-12-15/18 시점 기록이므로 정본 원문을 유지한다.
- **`next-up.md` `§0` 복구 및 `F180b` 등재 (`implementation` 단계):**
  - [`next-up.md`](../next-up.md) `## 0. 연속 후속`의 `현재 없음.` 평문을 정식 5열 표로 복구하고 아래 1행을 등재한다(`BacklogTwoTier.test.ts`의 `hasSection0Table` 불변식 복구, UTF-8 크기 약 1,000바이트로 2,048바이트 상한 이내):
    - `| F180b | 대기 | F180a 진행 중 | 문서·워크플로 중복·일회성 가드 정리 | F155a/b 실험실 이중 스캔 통합 · TestsFolderRefactor 이관 부재 단언 정리 |`
  - [`backlog-implement.md`](../backlog-implement.md) `F180` 행의 상태를 `진행중 (F180a)`로 갱신한다.
  - 이후 `pr-ready` 상태 확정 시 `F155a` 선례에 따라 [`backlog-implement.md`](../backlog-implement.md)에서 `F180` 행을 제거하고 [`next-up.md`](../next-up.md) `§0`의 `F180b` 상태를 `열림` · 선행 완료를 `F180a (PR #<번호>)`로 갱신한다(완료 아카이브 이관은 `F180b` 완료 시 일괄 수행).

---

## 4. 검증 계획과 단계별 실행 순서

1. **`qa-setup`:**
   - `game/**` 미수정이므로 `pnpm wf skip-qa "테스트 공용 AST 헬퍼 통합·일회성 단언 축소 및 백로그 정리 슬라이스(game/** 변경 없음)"`을 실행한다.
   - `tests/game/shared/F180aPruneGameAstTests.test.ts`를 먼저 작성해 미구현 `ScriptAst.ts`에 대한 의도된 RED 실패를 확인한 뒤 `pnpm wf ready-impl`로 진입한다.
2. **`implementation`:**
   - `tests/game/helpers/ScriptAst.ts` 구현 → `F180aPruneGameAstTests.test.ts` GREEN 확인.
   - `tests/game/shared/` 7개 파일을 §3-3 명세대로 정리하고 개별 실행으로 통과 확인.
   - [`backlog-docs.md`](../backlog-docs.md) (`F166` 삭제 + 절 설명 보정), [`next-up.md`](../next-up.md) (`§0` 표 복구 + `F180b` 등재), [`backlog-implement.md`](../backlog-implement.md) (`F180` 상태 갱신) 반영.
   - `pnpm wf start-verification`으로 전체 통합 검사 통과 확인.
3. **`verification`:**
   - `pnpm wf canon-skip "기존 정본 규칙 범위 내 테스트 공용 AST 헬퍼 통합·일회성 단언 축소 및 F166 백로그 폐기 반영(정본 명세 변경 없음)"` 기록.
   - 기능 단위로 순차 커밋 후 `pnpm wf verify`와 7개 파일(+ `F180aPruneGameAstTests.test.ts`) 단독 실행 시간을 재측정해 기준선(1.34초 / 전체 ~25초)과 비교 기록.
   - 확정된 리뷰어 `gpt`(`codex exec`, `gpt-6.3-astra`, `high`)로 `BASE..HEAD` 전체 diff 독립 코드 리뷰 수행 → `docs/qa/f180a-prune-game-ast-tests-review-issues.md` 기록 → 필요 수정 없으면 `pnpm wf pass review`.
4. **`user-verification` → `pr-ready`:**
   - Draft PR 생성 후 사용자 확인 및 `PR승인` 대기 → `pr-ready`에서 계획 문서 완료 표시·`F180` 제거·`F180b` `열림` 전환 커밋 → Draft 해제·스쿼시 머지·`gbrain-sync`·`pr-done`.

---

## 5. 잔여 위험과 롤백 방법

- **잔여 위험 1 — AST 검출기 미탐(거짓 초록):** 공용 헬퍼의 `collectModuleSpecifiers`·`resolveModuleSpecifier`·`findForbiddenReferences`에서 특정 구문(`import type`, `db://assets/`, `_decorator.ccclass`, `.js`)을 놓치면 7개 테스트 전체가 조용히 무력화된다. → **완화:** `F180aPruneGameAstTests.test.ts`에서 구문별 양성·음성 샘플을 직접 고정하고 GPT `high` 독립 리뷰로 1:1 교차 대조한다.
- **잔여 위험 2 — `P2b` 멤버 스냅샷 삭제에 따른 세밀한 잔존물 놓침:** `GameManager`·`GrowthStatProvider`·`SpDropManager`·`HudController`의 개별 메서드명 부재 검사를 덜어내면 해당 파일에 우연히 옛 메서드명이 다시 생겼을 때 잡지 못한다. → **완화:** 핵심 절단 경계(삭제 모듈 3종 · `data/cards`/`data/experience` · `IXPData` · `GameState.LevelUp` · i18n 삭제 12키 · `FontProbe` 삭제 카드 5종 · `F174a/b` 구 심볼 8종)는 모두 유지한다.
- **롤백 방법:** 게임 프로덕션 코드와 에셋 변경이 없고 테스트·문서 전용 변경이므로, 머지 후 문제가 발견되면 해당 스쿼시 커밋 1건을 `git revert`해 즉시 원복할 수 있다.
