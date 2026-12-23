# F182 계획 — 테스트 소유권 규율 정본화 및 `ready-impl` 기존 소유 테스트 RED 허용

> 슬라이스마다 새 테스트 파일이 증식하는 구조적 원인을 제거하고, 지속 가능한 테스트 운영 4대 규율을 정본과 워크플로 게이트에 내재화한다.

- **작성일:** 2026-12-23
- **브랜치:** `feat/f182-test-ownership-and-ready-impl`
- **백로그:** F182 (2026-12-23 테스트 전수 감사 후 즉시 착수하는 신규 슬라이스, 완료 시 `backlog-implement-archive.md` 이관) · F183 (후속 배치 1, 활성 대기열 1순위 신규 등재) · F130 (보관 백로그 보류 이관)
- **상태:** 완료 (`feat/f182-test-ownership-and-ready-impl`, PR #155, 2026-12-24)
- **독립 코드 리뷰어:** `gpt` (`codex exec`, 사용자 확정 · `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md#테스트-전략) — 테스트 소유권·단위/E2E 경계·금지 카탈로그·속도 경고선 4대 규율 신설 및 기각 대안 기록 · [`workflow/qa-setup.md`](../workflow/qa-setup.md) — 기존 소유 테스트 누적 기준과 `ready-impl` 명시 경로 RED 안내 반영 · [`workflow/README.md`](../workflow/README.md) — `ready-impl` 명시 경로·단일 파일 RED 검증과 작업트리 신뢰 경계 설명 동기화

---

## 1. 배경 · 문제 · 성공 기준 · 비목표

### 1.1 문제와 2026-12-23 기준선 실측

2026-12-23(`main` `c1d0905`) Windows 실측 결과 전체 테스트(66파일, 2,172건, 총 23.94초, 누적 161.23초) 가운데 `tests/workflow/`(19파일, 1,056건, 11,864줄)가 총 18.81초·누적 118.28초로 전체 누적 시간의 73.4%를 차지했다. 반면 단일 `node .claude/workflow.mjs` 기동은 중앙값 53ms(평균 63ms)에 불과했고, 실제 최장 병목은 훅 프로세스 중복 E2E와 Git이 필요 없는 테스트에서 `makeRepo`의 `git: false` 지정을 누락한 데 있었다.

- `WfAgyHookPrPolishA.test.ts`: 18.1초 / 633줄 (`makeRepo(git: true)` 44회, `node` 기동 130회)
- `WorkflowDiet.test.ts`: 16.5초 / 1,726줄 (`makeRepo(git: true)` 13회, `node` 기동 75회, 통합검사 8회)
- `WfGateAndHookPolish.test.ts`: 13.4초 / 628줄 (`makeRepo(git: true)` 25회, `node` 기동 66회)
- `GeminiCoexistenceCore.test.ts`: 12.2초 / 404줄 (`node` 기동 181회 — 중첩 루프 132회 포함)
- `AgyHookUxPolish.test.ts`: 11.1초 / 1,326줄 (`node` 기동 117회)

이 실측 결과에 따라 `F130`(워크플로우 테스트 직접 호출)은 우선 보류하고, 미래 테스트 증식을 막는 배치 2(`F182`)를 먼저 완료한 뒤 기존 병목을 정리하는 배치 1(`F183`)을 거쳐 `F130` 필요성을 재평가하기로 했다.

현재 구조에서 테스트가 과잉 증식하는 근본 원인은 두 가지다.

1. **게이트의 파일명 단일 결합:** `.claude/workflow.mjs`의 `ready-impl`은 `.claude/lib/test-discovery.mjs`의 `resolveFeatureTest(ROOT, s.feature)`만 호출해 `<PascalFeature>.test.ts` 이름의 파일만 탐색한다. 따라서 기존 모듈 소유 테스트 파일(예: `SaveData.test.ts`, `TestsFolderRefactor.test.ts`)에 새 기능이나 버그 수정의 실패하는 테스트(RED)를 추가하면 `ready-impl`이 `테스트 파일 없음` 오류로 전이를 차단한다. 결과적으로 작업마다 슬라이스 ID나 작업 이력 이름의 새 테스트 파일을 만들게 되어 파일 수가 늘어나고 동일 계약이 여러 파일에 복제된다.
2. **가치·속도·경계 규율의 부재:** [`code-conventions.md`](../spec/code-conventions.md#테스트-전략)에는 Cocos 대 Vitest 경계와 4영역 구조만 적혀 있고, 모듈 소유권 누적 원칙, 순수 함수 단위 테스트와 프로세스 E2E의 경계, 문서 산문 키워드 검색(grep)이나 일회성 마이그레이션 단언 금지, 속도 경고선이 명문화되어 있지 않다.

### 1.2 성공 기준

1. `pnpm wf ready-impl tests/<영역>/.../<소유파일>.test.ts`로 기존 소유 테스트 파일 경로를 지정해 실제 RED 실패를 검증하고 `implementation` 단계로 전이할 수 있다.
2. 인자 없는 기존 호출(`pnpm wf ready-impl`)은 `<PascalFeature>.test.ts` 재귀 탐색 동작을 유지한다(단, 예약 폴더 대소문자 변형 차단과 파일 읽기 권한 사전 검증은 자동 탐색에도 일관되게 강화한다).
3. `ready-impl`의 RED 실행은 Vitest가 정확히 1개 파일만 수집해 실패했고(`Test Files  1 failed (1)`), 모든 `FAIL` 보고 경로가 지정·탐색된 `found.rel`과 대소문자까지 정확히 일치할 때만 RED로 인정한다. 0개 수집, 복수 파일 수집, 다른 파일 실패는 모두 전이를 차단한다.
4. 명시 경로가 비허용 영역(4영역 외), 게임 도메인 구조 위반(`tests/game/<도메인>/<파일>.test.ts` 1단계 및 `/^[a-z][a-z0-9-]*$/` 외), `tests/` 외부 탈출, 경로 순회(`..`), Windows 역슬래시(`\`), CLI 옵션 위장(`--config` 등), 예약·숨김 폴더(`helpers`·`fixtures`·`node_modules` 대소문자 무관, `.` 시작), 깊이 초과(4 초과), `tests/` 루트 포함 전 구간 대소문자 불일치, 중간 디렉터리·대상 파일의 심볼릭 링크·정션·하드 링크(`nlink !== 1`), 읽기 불가(`EACCES`·`EPERM`), 권한 오류, 복수 인자, `test_skipped=true` 상태 충돌에 해당하면 `vitest`를 실행하지 않고 차단한다.
5. 테스트 전략·가치 4대 규율이 [`code-conventions.md`](../spec/code-conventions.md#테스트-전략)에 단일 진실로 반영되고, [`qa-setup.md`](../workflow/qa-setup.md)와 [`workflow/README.md`](../workflow/README.md)는 소유권 지목과 실행 절차·경계만 간결히 반영한다. 6개 절차 문서 글자 수 합계(`STEP_DOC_LIMIT = 13,575자`, 현재 13,024자·여유 551자)와 의무 독서 문서 합계(38,000자, 현재 35,047자·여유 2,953자)를 모두 준수한다.
6. 신규 테스트는 기존 소유 파일(`tests/workflow/TestsFolderRefactor.test.ts` 및 `tests/workflow/WfCliCostTrim.test.ts`)에 누적되어 최종 PR에 슬라이스명 새 테스트 파일이 남지 않고, `pnpm wf start-verification`이 통과한다.
7. 활성 대기열([`next-up.md`](../next-up.md))에 후속 배치 1(`F183`)이 1순위로 등재되고 `F130`은 보관 백로그([`backlog-implement.md`](../backlog-implement.md))로 보류 이관되어 백로그 2계층 불변식(2KB, 7행, Hot↔Cold 중복 0건)을 만족한다.

### 1.3 범위 밖 (비목표)

- **`WfSandbox.makeRepo`의 `git: false` 기본값 변경:** 기준 커밋 `c1d0905` TypeScript AST 집계 기준 `tests/workflow/*.test.ts` 16개 파일에 `makeRepo()` 호출부가 **201회** 있어 이번 PR에 포함하면 변경 파일 수와 줄 수가 작은 PR 기준을 크게 넘는다. 기존 호출부를 대거 정리하는 후속 배치 1(`F183`)에서 함께 처리한다.
- **기존 `tests/workflow/`·`tests/docs/`·`tests/game/` 중복 E2E·산문 grep 정리 및 19→10개 파일 재편:** 후속 배치 1(`F183`)에서 개별 판정해 수행한다. 이번 슬라이스에서는 기존 테스트 파일의 기존 단언을 임의로 삭제하거나 파일명을 바꾸지 않는다.
- **`workflow-state.json` 스키마 변경:** `ready-impl`은 `qa-setup → implementation` 일회성 게이트이므로 상태 파일에 별도 `test_target` 필드를 추가하지 않는다.

---

## 2. 대안 비교

| 대안 | 동작 방식 | 장단점 및 판정 |
|---|---|---|
| **A. `ready-impl [테스트파일경로]` 선택적 단일 위치 인자 + 단일 파일 RED 결과 검증 (채택)** | 인자 없으면 `<PascalFeature>.test.ts` 자동 탐색, 인자 1개를 넘기면 `resolveExplicitTest`로 경로·영역·파일 시스템 경계 검증 뒤 해당 파일 1개의 RED 수집·실패 일치를 확인 | 명령 1회로 완결되고 상태 스키마와 Antigravity 훅을 건드리지 않으며, 어떤 파일에서 RED를 확인했는지 호출 명령에 명시적으로 드러난다. 기존 정상 호출의 하위 호환을 유지하면서 Vitest 필터 부분 일치 허점까지 닫는다. |
| B. `ready-impl <경로1> [경로2 ...]` 복수 파일 허용 (기각) | 여러 테스트 파일 경로를 한 번에 받아 `vitest` 실행 | 2개 파일 중 1개만 실패하고 나머지가 통과해도 종료 코드 1로 RED 통과가 되어 빈틈이 생긴다. 파일마다 개별 실행하면 Windows 기동 비용이 선형 증가한다. 작은 PR에서는 대표 소유 파일 1개로 RED를 세우고 나머지는 `start-verification` 전체 검사로 검증하는 편이 안전하다. |
| C. `git diff` 기반 변경 테스트 파일 자동 감지 (기각) | `qa-setup` 중 수정된 `tests/**/*.test.ts`를 git으로 자동 탐색 | 다른 미커밋 정리 파일이 섞이면 엉뚱한 파일을 잡을 수 있고, `makeRepo({ git: false })`처럼 git 없는 샌드박스 테스트 환경과 충돌한다. |
| D. 별도 명령 `pnpm wf set-test <경로>` 신설 (기각) | 상태 파일에 테스트 경로를 저장한 뒤 `ready-impl` 실행 | 단계 전이를 위해 명령을 두 번 치는 마찰이 생기고 `freshState`·`status`·`rework` 등 상태 표면적이 불필요하게 커진다. |

---

## 3. 상세 구현 사양

### 3.1 테스트 경로·인자 판정 확장 (`.claude/lib/test-discovery.mjs`)

> **쉬운 풀이:** 기능 이름으로 테스트를 자동 탐색하는 기존 기능에 더해, 사용자가 지정한 기존 테스트 파일 경로가 프로젝트 폴더 규칙과 보안 경계를 모두 지키고 실제로 읽을 수 있는지 검사하는 기능을 추가한다.

#### 상수 · 순수 경로 정책 함수 (`validateExplicitTestPath`, `planReadyImplTarget`)

- **허용 영역 닫힌 집합:** `ALLOWED_TEST_AREAS = new Set(['docs', 'game', 'tools', 'workflow'])`.
- **게임 도메인명 패턴:** `GAME_DOMAIN_RE = /^[a-z][a-z0-9-]*$/` (`code-conventions.md` 및 `TestsFolderRefactor.test.ts`와 단일 기준 유지).
- **예약 폴더 대소문자 정규화:** `isReservedDir(name)` 헬퍼를 두어 `SKIP_DIRS.has(name.toLowerCase())`로 판정한다(`helpers`·`fixtures`·`node_modules` 및 `Helpers`·`Fixtures`·`NODE_MODULES` 등 대소문자 변형 차단). `resolveFeatureTest`와 `resolveExplicitTest`가 이 헬퍼를 함께 사용한다.
- **`validateExplicitTestPath(rawTarget)` (순수 함수, 파일 시스템 접근 0회):**
  1. `typeof rawTarget !== 'string'`이거나 `validateVitestArgs([rawTarget])` 실패 시 `{ ok: false, rel: String(rawTarget ?? ''), reason }` 반환(빈 문자열, Windows 역슬래시 `\`, 드라이브 문자 `:`, `-` 시작 옵션, 셸 메타문자·공백·개행, 경로 순회 `..`, `tests/` 직계 파일, `.test.ts` 미종료 차단).
  2. `segments = rawTarget.split('/')`, `area = segments[1]`, `dirs = segments.slice(1, -1)`, `fileName = segments[segments.length - 1]`.
  3. `!ALLOWED_TEST_AREAS.has(area)` → 차단(`tests/` 최상위 영역은 `docs`·`game`·`tools`·`workflow`만 허용).
  4. `area === 'game'`이면 `segments.length !== 4` 또는 `!GAME_DOMAIN_RE.test(segments[2])` 또는 `isReservedDir(segments[2])` → 차단(`tests/game/<도메인>/<파일>.test.ts` 1단계 구조만 허용).
  5. 그 외 영역(`docs`·`tools`·`workflow`)이면 `dirs.length > MAX_SCAN_DEPTH`(4 초과) → 차단.
  6. 모든 중간 디렉터리에 대해 `d.startsWith('.') || isReservedDir(d)` → 차단.
  7. `fileName.startsWith('.')` → 차단(숨김 파일 및 `..test.ts` 형태 차단).
  8. 모두 통과하면 `{ ok: true, rel: rawTarget, dirs, fileName }` 반환.
- **`planReadyImplTarget({ args, feature, testSkipped })` (순수 함수, 파일 시스템 접근 0회):**
  1. `validateFeatureSlug(feature)` 실패 → `{ kind: 'invalid', rel, reason }` (QA 경로 조립 전 차단하는 기존 최우선 순위 유지).
  2. `args.length > 1` → `{ kind: 'invalid', usage: true, reason: '사용법: pnpm wf ready-impl [tests/<영역>/.../<파일>.test.ts] (테스트 파일은 최대 1개만 지정할 수 있습니다)' }`.
  3. `testSkipped && args.length > 0` → `{ kind: 'invalid', reason: 'test_skipped=true 상태에서는 테스트 파일 경로를 지정할 수 없습니다. 생략을 유지하려면 인자 없이 실행하세요.' }`.
  4. `testSkipped && args.length === 0` → `{ kind: 'skip' }`.
  5. `args.length === 0` → `{ kind: 'auto', feature }`.
  6. `args.length === 1` → `validateExplicitTestPath(args[0])` 실패 시 `{ kind: 'invalid', rel, reason }`, 통과 시 `{ kind: 'explicit', rel: args[0] }`.

#### 공통 루트·상대경로 검증 헬퍼 (`verifyTestsDir`, `relativeFromRealRoot`)

- **`relativeFromRealRoot(realRoot, realTarget)`:**
  - `isInsideDir(realRoot, realTarget)`가 참일 때 `prefix = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep`를 기준으로 플랫폼 규칙에 맞춰(`win32`는 소문자 prefix 비교) `realTarget`이 `prefix`로 시작하는지 재확인한 뒤, `realTarget.slice(prefix.length).split(path.sep).join('/')`를 반환한다. 시작하지 않으면 `null`을 반환해 `invalid`로 닫는다.
  - `realRoot` 기준으로 상대 경로를 구하므로 `tests/` 루트 폴더 자체의 실제 대소문자(`Tests/` 등)까지 빠짐없이 복원한다.
- **`verifyTestsDir(root, expectedRel)`:**
  - `realRoot = fs.realpathSync.native(root)`, `testsStat = fs.lstatSync(testsDir)`, `realTestsDir = fs.realpathSync.native(testsDir)`를 차례로 검증한다(`ENOENT`만 `missing`, 그 외 `EACCES`·`EPERM`·`ELOOP`·심볼릭 링크·정션·비디렉터리·루트 외부 탈출은 모두 `invalid`).
  - `relativeFromRealRoot(realRoot, realTestsDir) !== 'tests'`이면 `tests/` 루트 폴더 대소문자 불일치로 `invalid`를 반환한다.
  - 성공 시 `{ ok: true, realRoot, testsDir, realTestsDir }`를 반환하며 `resolveFeatureTest`와 `resolveExplicitTest`가 이를 공유한다.

#### `resolveExplicitTest(root, rawTarget)` 및 파일 시스템 실패 처리 계약

- **1단계:** `validateExplicitTestPath(rawTarget)` 호출. 실패 시 FS 접근 없이 즉시 `invalid` 반환.
- **2단계:** `verifyTestsDir(root, rawTarget)` 호출. 실패 시 그 `resolution` 반환.
- **3단계 (중간 디렉터리 단계별 `lstatSync`):** `cur = testsDir`에서 `dirs`의 각 세그먼트 `seg`마다 `fs.lstatSync(cur)`를 호출한다.
  - `ENOENT` → `missing`.
  - `EACCES`·`EPERM`·`ELOOP`·`ENOTDIR`·기타 오류 → `invalid`.
  - `stat.isSymbolicLink() || !stat.isDirectory()` → `invalid`.
- **4단계 (대상 파일 `lstatSync`·링크·실경로·대소문자·읽기 권한 검증):**
  - `fullPath = path.join(cur, fileName)`에 `fs.lstatSync(fullPath)` 호출: `ENOENT`는 `missing`, 그 외 오류는 `invalid`.
  - `fileStat.isSymbolicLink() || !fileStat.isFile()` → `invalid`.
  - `fileStat.nlink !== 1` → `invalid` (하드 링크된 파일은 `tests/` 외부 파일 우회 경로가 될 수 있으므로 거부).
  - `realCandidate = fs.realpathSync.native(fullPath)` 실패 시(`ENOENT` 포함) → `invalid`.
  - `!isInsideDir(realTestsDir, realCandidate)` → `invalid`.
  - `actualRel = relativeFromRealRoot(realRoot, realCandidate)`: `actualRel === null`이면 `invalid`, `actualRel !== rawTarget`이면 대소문자 불일치로 `{ kind: 'invalid', rel: rawTarget, reason: \`테스트 경로의 대소문자가 실제 파일과 다릅니다(실제: \${actualRel}): \${rawTarget}\` }` 반환.
  - `fs.accessSync(fullPath, fs.constants.R_OK)` 실패(`EACCES`·`EPERM` 등) → `invalid` (읽기 불가 파일이 Vitest의 `FAIL`과 함께 RED로 오인되는 경로를 실행 전 차단).
- **5단계:** `{ kind: 'found', path: fullPath, rel: rawTarget }` 반환.
- **`resolveFeatureTest` 일관성 보강:** `resolveFeatureTest`도 `verifyTestsDir`, `isReservedDir`, 그리고 매칭 파일에 대한 `lstatSync`(`nlink !== 1` 거부) 및 `fs.accessSync(fullPath, fs.constants.R_OK)` 검증을 함께 적용해 두 경로의 보안 계약을 하나로 맞춘다.

| 상황 | 반환 | 비고 |
|---|---|---|
| 최초 경로 조회·중간 디렉터리·대상 파일의 `ENOENT` | `missing` | 파일 부재 |
| `EACCES`·`EPERM`·`ELOOP`·`ENOTDIR`·기타 I/O 오류 | `invalid` | fail-closed |
| `lstatSync` 성공 뒤 `realpathSync.native` 실패 | `invalid` | 경합·비정상 경로 차단 |
| `tests/`·중간 디렉터리·대상 파일의 심볼릭 링크·정션 | `invalid` | 경계 탈출 차단 |
| 대상 파일 하드 링크(`nlink !== 1`) | `invalid` | 단일 파일 경계 강제 |
| 일반 파일이지만 `R_OK` 읽기 권한 없음 | `invalid` | Vitest 실행 전 차단 |
| `tests/` 루트·중간 폴더·파일명 대소문자 불일치 | `invalid` | 실제 경로 안내 |

### 3.2 단일 대상 파일 RED 결과 검증 (`.claude/lib/vitest-compact.mjs`)

> **쉬운 풀이:** Vitest가 위치 인자를 부분 문자열로 매칭해 다른 테스트 파일까지 함께 돌려 버리는 함정을 막기 위해, `ready-impl`이 기대한 파일 딱 하나만 수집돼 실패했는지 실행 결과까지 검사한다.

- **배경:** 설치된 Vitest 3.2.4의 `filterFiles`는 상대 경로를 소문자로 바꾼 뒤 `includes()`로 필터링한다. 예를 들어 `tests/workflow/A.test.ts`를 넘기면 `tests/tools/tests/workflow/A.test.ts`나 `tests/workflow/a.test.ts`도 함께 수집될 수 있으며, 지정 파일은 통과(GREEN)하고 함께 수집된 다른 파일이 실패(RED)해도 종료 코드가 1이 된다.
- **`formatCompactVitest` 및 `runCompactVitest`에 선택적 옵션 `expectedTarget?: string` 추가:**
  - 기존 호출(`expectedTarget` 미지정)은 동작이 전혀 바뀌지 않는다(`--reporter=dot` 및 `fake-pnpm.mjs`의 `--outputFile` 구분 계약 그대로 유지).
  - `expectedTarget`가 지정되고 `status !== 0`이며 기존 `notRun` 검사를 통과한 경우, 아래 두 조건을 추가로 검증한다.
    1. **수집·실패 파일 수 1개 고정:** ANSI 제거 후 `stdout`·`stderr`의 `Test Files` 요약 줄(`parseSummaryLine`)을 찾아 값이 정확히 `/^1\s+failed\s+\(1\)$/`인지 확인한다. 요약 줄이 없거나 `(1)`이 아니면(예: `1 failed | 1 passed (2)`, `2 failed (2)`) `notRun: true`(`exitStatus: null`)로 차단하고 원인 메시지를 출력한다.
    2. **실패 파일 경로 정확 일치:** `stderr`·`stdout`에서 Vitest 실패 헤더 줄(`/^\s*FAIL\s+(\S+)(?:\s+(?:>|\[)|$)/`)의 첫 번째 경로 토큰을 수집해 POSIX `/`로 정규화한다. 추출된 경로가 0건이거나 하나라도 `expectedTarget`과 정확히 일치(`===`, 대소문자 포함)하지 않으면 `notRun: true`(`exitStatus: null`)로 차단하고 불일치 파일명을 안내한다.

### 3.3 `ready-impl` 게이트 확장 (`.claude/workflow.mjs`)

> **쉬운 풀이:** `pnpm wf ready-impl`에 기존 테스트 파일 경로를 하나 덧붙이면 그 파일 딱 하나가 RED인지 확인해 구현 단계를 열고, 인자를 생략하면 기존처럼 기능 이름과 같은 테스트 파일을 찾는다.

- `.claude/lib/test-discovery.mjs`에서 `planReadyImplTarget`, `resolveExplicitTest`, `resolveFeatureTest`, `toPascal`을 임포트한다.
- `runVitest(extraArgs = [], env = {}, opts = {})`가 `expectedTarget` 옵션을 `runCompactVitest`에 전달할 수 있게 3번째 인자를 선택적으로 받는다.
- `commands["ready-impl"](args = [])` 실행 순서:
  1. `const s = load();` 및 `requirePhase(s, "qa-setup");`
  2. `const plan = planReadyImplTarget({ args, feature: s.feature, testSkipped: Boolean(s.test_skipped) });`
     - `plan.kind === "invalid"`:
       - `plan.usage`가 참이면 사용법 오류로 `failWithSteps(plan.reason, "qa-setup")`.
       - 그 외(`feature` 슬러그 불량, `test_skipped` 충돌, 명시 경로 형식/영역 위반)는 `process.stderr.write(\`✗ \${plan.reason}\n\`);` 후 `failWithSteps("vitest를 실행하지 못해 RED를 확인할 수 없습니다. 위 오류를 해결한 뒤 다시 시도하세요.", "qa-setup")`. (이로써 경로 순회 슬러그를 QA 문서 확인보다 먼저 차단하는 기존 계약과 `test_skipped` 충돌 차단을 모두 보장한다.)
  3. QA 문서 필요 여부 확인 (`qaRequired(s, changeContext({ quiet: true }).cs)` 및 `fs.existsSync(qaDocPath(s))`).
  4. `plan.kind !== "skip"`일 때:
     - `const found = plan.kind === "explicit" ? resolveExplicitTest(ROOT, plan.rel) : resolveFeatureTest(ROOT, plan.feature);`
     - `invalid` → `✗ ${found.reason}` 출력 후 `failWithSteps(..., "qa-setup")`.
     - `ambiguous` → 기존 중복 경로 차단 메시지 유지.
     - `missing`:
       - `plan.kind === "explicit"`이면 `지정한 테스트 파일 없음: ${found.expectedRel}`
       - `plan.kind === "auto"`이면 `테스트 파일 없음(스킵도 아님): ${found.expectedRel} (게임 로직은 tests/game/<도메인>/${toPascal(s.feature)}.test.ts, 기존 소유 테스트 파일은 \`pnpm wf ready-impl tests/<영역>/.../<파일>.test.ts\`로 지정)`
     - `console.log(\`\n▶ RED 확인: vitest run \${found.rel}\`);`
     - `const status = runVitest([found.rel], {}, { expectedTarget: found.rel });`
     - `status === null` 또는 `status === 0`이면 기존 메시지로 `qa-setup` 유지 및 차단.
  5. 전이 성공 출력 일관화: 명시 경로일 때 명령 본체 성공 줄에도 경로를 포함해(`const label = plan.kind === "explicit" ? \`ready-impl \${plan.rel}\` : "ready-impl"; console.log(\`✓ \${label} → phase=implementation (코드 편집 허용)\`);`) `deliverAfterDispatch` 출력과 의미를 맞춘다.
- **Antigravity 훅 호환성 검증 완료:** `.agents/hooks/shell-parser-agy.mjs`의 `extractWorkflowSubcommands`는 `wf` 직후 토큰(`ready-impl`)만 추출하므로 위치 인자가 붙어도 `thinking-gate-agy.mjs`의 생각 레벨 검증(`implementation` 최소 `high`)이 정상 동작하며, `human-gates-agy.mjs`의 `auto_approve` 목록 변경은 불필요하다.

### 3.4 정본 · 절차 문서 갱신

> **쉬운 풀이:** 테스트 파일을 새로 만들기보다 기존 소유 파일에 모으는 원칙과 저가치 테스트 금지 기준을 개발 규약 문서 한 곳에 정리하고, 절차 문서에는 새 `ready-impl` 사용법과 규약 링크만 짧게 담는다.

1. **[`docs/development/spec/code-conventions.md`](../spec/code-conventions.md) (`## 테스트 전략` 및 `## 기각된 대안`):**
   - 이 문서가 4대 규율과 구체적 수치의 유일한 소유 정본이다. 의무 독서 문서 합계 예산(38,000자, 현재 35,047자, 여유 2,953자)을 넉넉히 지키도록 추가 분량을 약 1,000~1,400자 이내로 간결히 작성한다.
   - `### 테스트 소유권과 가치 규율` 소절 신설:
     - **모듈·도메인 소유권 원칙:** 테스트 파일명은 슬라이스 ID나 작업 이력이 아니라 검증 대상 프로덕션 모듈·도메인 이름(`SaveData.test.ts`, `EditGate.test.ts` 등)을 쓴다. 기존 모듈의 기능 확장·버그 수정은 새 테스트 파일을 만들지 않고 기존 소유 파일의 표(`it.each`)나 `describe` 블록에 누적한 뒤 `pnpm wf ready-impl <테스트파일경로>`로 RED를 검증한다. 프로덕션에 새 모듈·도메인이 실제로 생길 때만 새 테스트 파일을 만든다.
     - **단위 테스트와 프로세스 E2E의 경계:** 10~50건 규모의 입력 조합·파싱·경계·정책 분기 매트릭스는 순수 함수 단위 테스트(자식 프로세스 기동 0회)로 검증하고, 실제 프로세스 E2E(`runWf`·훅 프로세스)는 CLI·훅 배선과 통과/차단 대표 경로 스모크 2~4건만 유지한다. 같은 분기를 단위 테스트와 E2E 양쪽에 중복 구현하지 않는다.
     - **저가치·과잉 테스트 금지 카탈로그 (신규·수정 테스트부터 적용):** (1) 문서 본문 산문 키워드 검색(grep) 단언 금지 — 문서 자동 테스트는 깨진 링크·앵커, 크기 예산(**단일 진실 1곳**), 파서·도구가 읽는 필수 헤더·표 구조 불변식 셋으로 제한한다. 단, 기존 테스트의 필수 문서 계약 단언은 보호하던 불변식을 대체 없이 삭제하지 않으며 별도 정리 슬라이스(`F183`)에서 개별 판정한다. (2) 과거 리팩터링에서 삭제한 구 파일 부재나 특정 날짜의 절 이전 결과 같은 일회성 마이그레이션 단언 금지. (3) 타 소유 테스트 파일이 이미 단언하는 불변식의 복제 금지.
     - **속도·규모 경고선과 마일스톤 감사:** 전체 `vitest` 실행 시간 15초 이내, 단일 테스트 파일 3초 이내를 경고선으로 두고, 초과 시 프로세스 기동 횟수·불필요한 `git` 저장소 생성·중복 E2E를 우선 점검한다. 주요 마일스톤(예: `P-3` 완료)마다 `/gstack-test-audit`으로 중복·저가치 테스트와 테스트 전용 코드를 점검한다.
   - `## 기각된 대안` 최하단에 1줄 추가:
     - `- **슬라이스별 \`<PascalFeature>.test.ts\` 단독 강제** (2026-12-23 반전) — 후속 변경마다 슬라이스명 테스트 파일이 증식하고 계약이 분산돼, 기존 모듈 소유 테스트 파일의 명시적 RED 지정을 병행`
2. **[`docs/development/workflow/qa-setup.md`](../workflow/qa-setup.md):**
   - 현재 6개 절차 문서 합계는 13,024자이며 `STEP_DOC_LIMIT`(13,575자)까지 551자 여유가 있다.
   - [`docs-references.md`](../spec/docs-references.md) §3-1·§3-3을 지켜 구체적 수치(10~50건, 2~4건, 15초, 3초)를 여기 옮겨 적지 않고 소유 정본([`code-conventions.md`](../spec/code-conventions.md#테스트-전략))을 가리킨다.
   - 상단 산출물 목록(`tests/<영역>/`): 기존 모듈 변경은 해당 소유 파일에 누적하고 새 모듈만 모듈명으로 만든다는 원칙과 `code-conventions.md` 링크 반영.
   - `**RED 품질 규율:**`: 입력 조합은 순수 함수 단위로, 프로세스 E2E는 대표 스모크만 둔다는 원칙을 1구절로 보강.
   - `## 나가는 게이트: ready-impl`: `pnpm wf ready-impl [tests/<영역>/.../<파일>.test.ts]` 문법(기존 소유 파일 지정 시 경로 전달, 생략 시 `<PascalFeature>.test.ts` 탐색)과 지정 파일 단일 RED 확인 반영.
3. **[`docs/development/workflow/README.md`](../workflow/README.md):**
   - `### 기계 강제 대 신뢰 기반 경계`의 `ready-impl` 설명에 명시 테스트 파일 경로 검증(`tests/` 4영역·심볼릭 링크·하드 링크·읽기 권한 차단 및 지정 파일 단일 RED 일치 검증)을 보강하고, 로컬 작업트리 변경 가능성(검사~Vitest 실행 사이 TOCTOU)은 OS 수준 격리 밖의 신뢰 전제임을 1구절로 명시한다.

### 3.5 백로그 · 활성 대기열 동기화

> **쉬운 풀이:** 다음 작업으로 이어질 워크플로 테스트 다이어트(`F183`)를 대기열 1순위에 올리고, 실측 결과 우선순위가 밀린 `F130`은 정확한 원인과 기존 상세 링크를 보존한 채 보관 백로그로 옮긴다.

- `pr-ready`에서는 상태 표시 확정만 허용되므로([`pr-ready.md`](../workflow/pr-ready.md)), 아래 내용 이동은 `implementation` 단계에서 반영한다.
- [`docs/development/next-up.md`](../next-up.md) `§1`:
  - `F130` 행을 제거하고, 1순위에 `F183`(열림, 워크플로 테스트 중복·산문 grep·최장 병목 다이어트 — 배치 1 · `F182` 후속 · `tests/workflow/` 중복 E2E·`git: false`·산문 grep 정리)을 등재한다(`P-3a` 2순위, `P-3-gate` 3순위, 총 3행 / 약 1,285B로 2KB·7행 상한 충족).
- [`docs/development/backlog-implement.md`](../backlog-implement.md) `### F-5. 툴체인 · 워크플로우`:
  - `F130`을 `보류(F183 완료 후 재평가)` 상태(`우선: —`)로 이관한다. 요약에는 "2026-12-23 실측 결과 최장 병목이 `runWf` 기동(중앙값 53ms)이 아니라 훅 프로세스 중복 E2E와 **Git이 필요 없는 테스트에서 `makeRepo`의 `git: false` 지정 누락**임이 드러나 우선 보류하며, `F183` 완료 후 재측정해 필요 여부를 재평가한다"를 적고, 기존 상세 링크([`sessions/2026-12-21-wf-cli-cost-trim-plan.md#5-승격-항목-상세-보존-f130`](2026-12-21-wf-cli-cost-trim-plan.md#5-승격-항목-상세-보존-f130))와 이 계획 문서 링크를 함께 보존한다.
- `pr-ready` 상태 확정 시: 이 계획 문서 상태를 `완료`로 변경하고, [`backlog-implement-archive.md`](../backlog-implement-archive.md) 전체에서 `F182` 중복 부재를 확인한 뒤 상단에 `F182` 완료 1줄을 추가한다.

---

## 4. 테스트 전략 및 부트스트랩 절차

### 4.1 `qa-setup` 부트스트랩 절차 (진정한 동작 실패 RED)

`qa-setup` 시점에는 아직 새 `ready-impl <경로>` 기능이 구현되기 전이다. 존재하지 않는 함수를 named import하면 `qa-setup.md`가 금지하는 모듈 불러오기 오류가 되므로, **구 CLI의 실제 미구현 동작을 재현하는 RED 테스트**로 정식 전이한다.

1. **`qa-setup` 1단계 (`skip-qa` 선행):** `workflow.mjs`는 RED 검사보다 QA 문서 검사를 먼저 수행하므로, 먼저 `pnpm wf skip-qa "워크플로 게이트·테스트 규율 문서 변경 전용(game/** 변경 없음)"`을 실행한다.
2. **`qa-setup` 2단계 (임시 부트스트랩 RED 작성 및 정식 전이):**
   - 임시 파일 `tests/workflow/F182TestOwnershipAndReadyImpl.test.ts`(`toPascal('f182-test-ownership-and-ready-impl') === 'F182TestOwnershipAndReadyImpl'`)를 만든다.
   - `makeRepo({ phase: 'qa-setup', feature: 'demo-feature', testSkipped: false, qaDoc: true, git: false })`에 슬러그(`DemoFeature.test.ts`)가 아닌 기존 소유 테스트 `tests/game/player/SaveData.test.ts`만 배치하고, `runWf(repo, ['ready-impl', 'tests/game/player/SaveData.test.ts'], { WF_SHIM_FAIL: 'vitest-red', WF_SHIM_EXPECT_TEST: 'tests/game/player/SaveData.test.ts' })`가 `status === 0`과 `phase === 'implementation'`을 반환할 것을 단언한다.
   - 구 CLI는 위치 인자를 무시하고 `DemoFeature.test.ts`만 찾으므로 테스트가 **의도한 미구현 동작 차이(단언 실패)**로 RED가 뜬다.
   - 구 `pnpm wf ready-impl`을 실행해 실제 RED 실패를 확인하고 `implementation`에 정식 진입한다.
3. **`implementation` (GREEN → REFACTOR):** 구현을 완료해 임시 부트스트랩 테스트가 GREEN이 되는 것을 확인한 뒤, 리팩터 단계에서 신규 테스트를 기존 소유 파일(`tests/workflow/TestsFolderRefactor.test.ts` 및 `tests/workflow/WfCliCostTrim.test.ts`)로 이관·확장하고 `tests/workflow/F182TestOwnershipAndReadyImpl.test.ts`를 삭제한다.

### 4.2 기존 소유 파일에 누적할 테스트 케이스 (3층 분리)

4대 규율을 스스로 실천해 순수 함수 단위 테스트, 파일 시스템 통합 테스트(프로세스 0회), CLI 샌드박스 E2E 스모크(`git: false`)의 3층으로 분리한다.

1. **순수 함수 단위 테스트 (FS·프로세스 0회):**
   - `tests/workflow/TestsFolderRefactor.test.ts`:
     - `validateExplicitTestPath` `it.each` 매트릭스: 정상 4영역(1단계 `docs`·`tools`·`workflow`, 깊이 4 `tests/workflow/a/b/c/Ok.test.ts`, 게임 2단계 `tests/game/player/SaveData.test.ts`) 통과; 비허용 영역(`tests/unknown/A.test.ts`), 게임 도메인 누락(`tests/game/A.test.ts`), 게임 중첩(`tests/game/player/sub/A.test.ts`), 게임 대문자 도메인(`tests/game/Player/A.test.ts`), 깊이 5(`tests/workflow/a/b/c/d/TooDeep.test.ts`), 빈 문자열·비문자열, `tests/RootFile.test.ts`, Windows 역슬래시, 드라이브 문자, 경로 순회(`..`), CLI 옵션(`--config`·`-c`), 셸 메타문자·공백·개행, `.test.ts` 미종료, 예약 폴더 대소문자 변형(`helpers`·`Helpers`·`Fixtures`·`NODE_MODULES`), 숨김 디렉터리·파일(`.hidden`) 전부 차단.
     - `planReadyImplTarget` `it.each` 매트릭스: 인자 0·1·2+ × `testSkipped` true/false × 정상/불량 `feature` 슬러그 × 정상/불량 명시 경로 조합 전체 검증.
   - `tests/workflow/WfCliCostTrim.test.ts`:
     - `formatCompactVitest({ ..., expectedTarget })` `it.each` 매트릭스: 정확히 1개 파일 실패(`Test Files  1 failed (1)` + ` FAIL  tests/game/player/SaveData.test.ts > ...` 및 스위트 실패 ` FAIL  ... [ ... ]`) 통과; 복수 파일 수집(`Test Files  1 failed | 1 passed (2)`, `2 failed (2)`) 차단; `Test Files` 요약 누락 차단; 다른 파일 실패(`FAIL  tests/workflow/Other.test.ts`) 차단; 대소문자 다른 파일 실패(`FAIL  tests/game/player/savedata.test.ts`) 차단; 부분 경로 충돌 파일 실패(`FAIL  tests/tools/tests/game/player/SaveData.test.ts`) 차단.
2. **파일 시스템 통합 테스트 (`tests/workflow/TestsFolderRefactor.test.ts`, 임시 디렉터리 사용·프로세스 0회):**
   - `resolveExplicitTest` 정상 파일(`docs`·`workflow`·`tools` 깊이 1·깊이 4, `game/<도메인>`), 미존재 파일·중간 디렉터리·`tests/` 부재(`missing`).
   - 대소문자 불일치(`tests/game/player/SaveData.test.ts` vs `savedata.test.ts` 및 `Tests/` 루트 대소문자 변형): 임시 디렉터리의 실제 대소문자 구분 여부를 런타임 탐침(probe)해 대소문자 무시 FS에서는 `invalid`(+ 실제 경로 안내), 대소문자 구분 FS에서는 `missing`을 검증한다.
   - 파일 시스템 보안 경계: 대상 자리가 디렉터리(`invalid`), 중간 자리가 일반 파일(`invalid`), `tests/`·중간 디렉터리·대상 파일의 심볼릭 링크·정션(`invalid` — 생성 권한 부족 `EPERM`/`EACCES`만 명시적으로 건너뛰고 다른 오류는 전파), 하드 링크(`fs.linkSync` 생성 가능 시 `nlink !== 1` `invalid`), `lstatSync`/`realpathSync.native`/`accessSync` 권한 오류(`EACCES`·`EPERM` 스파이로 `invalid` 검증).
   - `resolveFeatureTest`의 `Helpers/` 예약 폴더 대소문자 변형 무시 및 `R_OK` 읽기 권한 오류 `invalid` 회귀 검증.
3. **워크플로 CLI 샌드박스 E2E 스모크 (`tests/workflow/TestsFolderRefactor.test.ts` + `tests/workflow/fixtures/fake-pnpm.mjs`, `qaDoc: true, git: false`):**
   - `fake-pnpm.mjs` 보강: `WF_SHIM_EXPECT_TEST`가 전달된 모든 `.test.ts` 인자가 정확히 `[expected]` 1개인지 검증하도록 강화하고, `WF_SHIM_FAIL=vitest-red-multi`·`vitest-red-wrong-file`·`vitest-must-not-run` 분기를 추가한다.
   - 대표 스모크 6건(각 분기를 독립 케이스로 분리):
     1. 명시 소유 파일(`tests/game/player/SaveData.test.ts`) RED 실패 → `implementation` 전이 성공 및 성공 출력에 경로 포함.
     2. 명시 소유 파일이 통과(GREEN) → 차단(`qa-setup` 유지, "RED가 아닙니다").
     3. 명시 경로가 복수 파일 수집(`vitest-red-multi`) 또는 다른 파일 실패(`vitest-red-wrong-file`) → 차단(`qa-setup` 유지).
     4. `test_skipped=true` 상태에서 명시 경로 전달 → `WF_SHIM_FAIL=vitest-must-not-run`으로 `vitest` 미실행, 충돌 메시지, `qa-setup` 유지 확인.
     5. 인자 2개 이상 전달 → `vitest` 미실행, 사용법 메시지, `qa-setup` 유지 확인.
     6. 존재하지 않는 명시 경로 전달(디스크에 `DemoFeature.test.ts`가 있어도 자동 탐색으로 폴백하지 않음) → `vitest` 미실행, "지정한 테스트 파일 없음", `qa-setup` 유지 확인.

---

## 5. 변경 파일 목록 및 규모 판정

| 구분 | 파일 | 변경 성격 | 비고 |
|---|---|---|---|
| 핵심 코드 | `.claude/lib/test-discovery.mjs` | 수정 | `validateExplicitTestPath`·`planReadyImplTarget`·`verifyTestsDir`·`relativeFromRealRoot`·`resolveExplicitTest` 추가 (`/cso` 대상, 요청 시 선택) |
| 핵심 코드 | `.claude/lib/vitest-compact.mjs` | 수정 | `expectedTarget` 단일 파일 수집·실패 경로 일치 검증 추가 (`/cso` 대상, 요청 시 선택) |
| 핵심 코드 | `.claude/workflow.mjs` | 수정 | `ready-impl` 선택적 단일 인자·`planReadyImplTarget`·`expectedTarget` 연동 (`/cso` 대상, 요청 시 선택) |
| 테스트·픽스처 | `tests/workflow/TestsFolderRefactor.test.ts` | 수정 | 순수 단위·FS 통합·CLI E2E 스모크 누적 (`git: false`) |
| 테스트·픽스처 | `tests/workflow/WfCliCostTrim.test.ts` | 수정 | `formatCompactVitest({ expectedTarget })` 단위 매트릭스 누적 |
| 테스트·픽스처 | `tests/workflow/fixtures/fake-pnpm.mjs` | 수정 | `WF_SHIM_EXPECT_TEST` 단일 인자 엄격화 및 `vitest-red-multi`·`vitest-red-wrong-file`·`vitest-must-not-run` 추가 |
| 정본 문서 | `docs/development/spec/code-conventions.md` | 수정(정본) | `### 테스트 소유권과 가치 규율` 신설, `## 기각된 대안` 1줄 추가 |
| 정본 문서 | `docs/development/workflow/qa-setup.md` | 수정(정본) | 소유 파일 누적 원칙·`ready-impl [경로]` 반영 (`STEP_DOC_LIMIT` 준수) |
| 정본 문서 | `docs/development/workflow/README.md` | 수정(정본) | 기계 강제 경계 `ready-impl` 및 작업트리 신뢰 전제 동기화 |
| 백로그·세션 | `docs/development/next-up.md` | 수정 | `F183` 1순위 신규 등재, `F130` 제거 |
| 백로그·세션 | `docs/development/backlog-implement.md` | 수정 | `F130` `보류(F183 완료 후 재평가)` 이관 |
| 백로그·세션 | `docs/development/sessions/2026-12-23-f182-test-ownership-and-ready-impl-plan.md` | 신규 | 이 계획 문서 |
| 임시 (구현 중 삭제) | `tests/workflow/F182TestOwnershipAndReadyImpl.test.ts` | 생성→삭제 | `qa-setup` 부트스트랩 RED 전용, `implementation` 리팩터 단계에서 삭제 |
| `pr-ready` 상태 확정 | `docs/development/backlog-implement-archive.md` | 수정(`pr-ready`) | `PR승인` 이후 `F182` 완료 1줄 추가 |

핵심 코드 변경 3파일(약 200~280줄) + 테스트·픽스처 3파일 + 정본 3파일로 단일 관심사(테스트 소유권 규율 + `ready-impl` 단일 파일 RED 게이트)에 묶이며 작은 PR 기준을 충족한다.

---

## 6. 검증 · 완료 체크리스트 (`skip-qa` 대체 기록)

`game/**` 변경이 없으므로 QA 문서를 생략하고 아래 순서대로 확인한다.

1. [ ] `qa-setup`: `pnpm wf skip-qa` 선행 → 임시 부트스트랩 RED(`F182TestOwnershipAndReadyImpl.test.ts`) → 구 `pnpm wf ready-impl` RED 확인 및 `implementation` 진입
2. [ ] `implementation` 리팩터: 신규 테스트를 `TestsFolderRefactor.test.ts`·`WfCliCostTrim.test.ts`로 통합 완료하고, `git status`에 임시 부트스트랩 파일이 남아 있지 않음 확인
3. [ ] 실제 설치된 Vitest 3.2.4(`pnpm exec vitest run --reporter=dot`)의 실패 출력 형식이 `vitest-compact.mjs`의 `expectedTarget` 파싱 규칙과 일치함을 1회 실측 확인
4. [ ] 문서 예산 및 백로그 불변식 확인: 6개 절차 문서 합계 `<= 13,575자`, 의무 독서 합계 `<= 38,000자`, `next-up.md` `§1` 1순위 `F183` 1건(`F130` 부재), `backlog-implement.md` `F-5`에 `F130` 보류 행 1건 존재
5. [ ] `pnpm wf start-verification` 통과(`biome` · `tsc` · `vitest` 전체 통과 및 `verification` 진입)
6. [ ] **`verification` 진입 후** 정본 3개(`docs/development/spec/code-conventions.md`, `docs/development/workflow/qa-setup.md`, `docs/development/workflow/README.md`)를 `pnpm wf canon-done`으로 선언하고 `pnpm wf status`로 세 경로 반영 확인 (`start-verification`이 `canon_updated`를 초기화하므로 반드시 진입 후 실행; `invalidate`·리워크 발생 시 재확인)
7. [ ] 독립 코드 리뷰(`gpt`) 수행·지적 반영 후 `pnpm wf pass review` 통과
8. [ ] `pr-ready`: 이 계획 문서 상태를 `완료`로 확정하고 `backlog-implement-archive.md`에서 `F182` 중복 부재 확인 후 완료 1줄 추가

---

## 7. 독립 설계 리뷰 반영 요약 및 코드 리뷰어 선택

- **1차 GPT 독립 설계 리뷰 (`codex exec -m gpt-6.3-astra`, 2026-12-23):** Critical 1건, Important 7건, Minor 5건을 점검했고 전 항목을 위 설계에 반영했다.
  - **C1 (Critical):** Vitest 3.2.4 `filterFiles`의 소문자 `includes()` 매칭으로 인한 복수 파일 수집·타 파일 실패 허점을 `vitest-compact.mjs`의 `expectedTarget` 결과 검증(`Test Files  1 failed (1)` + 모든 `FAIL` 헤더 경로 정확 일치)으로 차단.
  - **I1~I7 (Important):** ① `qa-setup` 부트스트랩을 `skip-qa` 선행 + 구 CLI 미구현 동작 재현 RED로 변경, ② `realRoot` 기준 전체 상대 경로 대소문자 비교 및 예약 폴더 소문자 정규화(자동 탐색 포함), ③ `nlink !== 1`·`R_OK` 읽기 권한 사전 차단·`realpathSync.native` 실패 `invalid`·TOCTOU 신뢰 전제 명시, ④ 명시 경로 4영역 및 `game/<도메인>` 1단계 구조 강제, ⑤ `validateExplicitTestPath`·`planReadyImplTarget` 순수 함수 분리 및 `fake-pnpm.mjs` 단일 인자·미실행·복수/타파일 실패 검증 보강, ⑥ `verification` 진입 후 `canon-done` 순서 체크리스트 명문화, ⑦ `F130` 원인을 `git: false` 지정 누락으로 교정하고 실측 근거·기존 상세 링크 보존.
  - **M1~M5 (Minor) 및 문서 예산:** 테스트 3층 분리, 금지 카탈로그의 신규 적용·기존 단언 개별 판정 경계, `makeRepo()` AST 실측 201회 정정, 성공 출력 일관화, 변경 파일 목록(임시·`pr-ready`·실행기·픽스처 포함) 완비, 의무 독서 예산(38,000자) 및 `qa-setup.md` 값 비의존 원칙 반영.
- **독립 코드 리뷰어 확정:** `.claude/lib/test-discovery.mjs`·`.claude/lib/vitest-compact.mjs`·`.claude/workflow.mjs`의 보안 경계 변경이 포함되므로 **`gpt`**(`codex exec`)로 확정하고 `pnpm wf set-reviewer gpt`를 기록했다.
