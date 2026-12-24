# F183a 계획 — `WfSandbox.makeRepo` `git: false` 기본값 전환 · 최장 병목 핫스팟 정리 · 파일 크기 경고선 정본화

- **작성일:** 2026-12-24
- **브랜치:** `feat/f183a-wf-test-git-default-and-hotspots`
- **백로그:** F183 분할 1차(`F183a`, 완료 시 `backlog-implement-archive.md` 이관) · 확정 연속 후속 `F183b`(Antigravity 훅 DI 분리 및 훅 E2E 2차 정리) · `F183c`(산문 grep 정리·대형 테스트 파일 분할·`F130` 재평가)
- **상태:** 계획 확정 대기 (GPT 독립 설계 리뷰 완료·반영, 사용자 `기획승인` 대기)
- **독립 코드 리뷰어:** `gpt` (`codex exec`, 사용자 확정 · `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md#파일--클래스-명명) — 소스·테스트 파일 크기 경고선(800줄 또는 UTF-8 40,960 B · 관심사 분할)을 신설하고 기계적 분할·차단 강제안을 기각 대안에 기록

---

## 1. 문제 · 실측 기준선 · 성공 기준 · 범위 밖

### 1.1 문제와 실측 기준선 (2026-12-24, `main` `09071ac`, Windows)

`F182`(PR #155)에서 테스트 소유권·단위/E2E 경계·금지 카탈로그·속도 경고선(전체 15초, 단일 파일 3초) 4대 규율을 정본화하고 `ready-impl`의 명시 소유 테스트 RED 검증을 도입했다. 그러나 기존 워크플로 테스트의 누적 병목은 아직 남아 있어, 기준 커밋 `09071ac`에서 실측한 결과는 경고선을 크게 넘는다.

- **전체 `vitest`:** 66개 파일, 2,232건, 벽시계 **30.07초**(누적 213.96초) — 경고선 15초의 2배다.
- **`tests/workflow/`:** 19개 파일, 1,116건, 벽시계 **22.22초**(누적 146.16초, 전체 누적의 **68.3%**). 19개 중 **15개 파일이 단일 파일 3초 경고선을 초과**한다.
- **최장 병목 상위 6개 파일 실측:**
  1. `WfAgyHookPrPolishA.test.ts`: **21.45초** (51건) — `makeRepo()` 11곳(런타임 44회) 전부 `git: false` 누락으로 git ~132회 실행 + `;;` 질문 턴 53행(고유 명령 51개)에 두 훅 프로세스 106회 기동 + 3×3 중첩 루프 9회.
  2. `WorkflowDiet.test.ts`: **19.58초** (170건, 1,705줄 / 74.0KB) — git 변경 집합·통합 검사 E2E + W8 `runGateHook` 24회 중첩 루프.
  3. `WfGateAndHookPolish.test.ts`: **16.39초** (32건) — `it.each` 9건과 보안 거부 테스트가 매번 새 git 저장소를 생성하고 `human-gates-agy` 프로세스를 73회 기동.
  4. `GeminiCoexistenceCore.test.ts`: **15.42초** (56건) — `git: false`는 이미 100% 적용되어 있으나, 6개 단계 × 11개 경로 × 2개 훅(`runGateHook` + `runAgyGateHook`) 중첩 루프로 프로세스를 **132회(12.0초)** 기동.
  5. `AgyHookUxPolish.test.ts`: **13.88초** (147건, 1,316줄 / 54.1KB) — `human-gates-agy`·`thinking-gate-agy` 프로세스 ~120회 기동.
  6. `WfCliCostTrim.test.ts`: **11.29초** (34건) — `check-links` 9곳은 git이 필요하지만 `check-qa` 6곳도 기본 `git: true`로 불필요한 저장소를 생성.
- **저장소 전체 `makeRepo()` TypeScript AST 전수 집계:** 총 **208곳**(`tests/workflow/` 207곳 + `tests/docs/DocLinks.test.ts:346` 1곳) 가운데 `git: false` 명시가 **118곳**(56.7%), `git: true` 명시가 **0곳**, 옵션 생략(암묵 `git: true`)이 **90곳**이다. 옵션 생략 90곳 중 **60곳**(옵션 전달 래퍼 `WorkflowDiet.test.ts:1059` 제외 직접 호출 59곳 + `readyRepo` 호출부 `WorkflowDiet.test.ts:1282` 1곳)은 실제 git 또는 `.git/HEAD` 선검사가 필요하고, **30곳(런타임 ~63회)**은 실제로 git 저장소가 전혀 필요 없다.
- **파일 크기 분포 (500줄 또는 25KB 이상 전체 소스·테스트 실측):** 800줄 초과 파일은 총 14개(`tests/tools/Blender3dGate.test.ts` 2,764줄, `tests/workflow/WorkflowDiet.test.ts` 1,705줄, `VfxRecipeLogic.ts` 1,402줄, `AgyHookUxPolish.test.ts` 1,316줄, `.claude/workflow.mjs` 1,211줄, `thinking-gate-agy.mjs` 1,206줄, `shell-parser-agy.mjs` 1,160줄, `FontProbe.ts` 1,147줄, `UiFontProbe.test.ts` 1,117줄, `VfxLab.ts` 1,034줄, `WfSandbox.ts` 1,004줄, `MagicEffectGate.test.ts` 977줄, `BacklogTwoTier.test.ts` 921줄, `HookBlockAssetMeta.test.ts` 817줄)다. 실험실(`lab/`)을 제외한 게임 본편 최대 파일은 `EnemyController.ts`(793줄 / 38.3KB)로 800줄·40,960 B 경고선 안쪽에 있다.

### 1.2 성공 기준

1. `tests/workflow/helpers/WfSandbox.ts`의 `makeRepo()` 기본값이 `git: false`로 전환되고, **`fs.mkdtempSync` 호출 이전에** `git: true` 없이 git 전용 옵션(`checkout` · `gameChange: true` · `csoApplicable: true`)이 전달되면 즉시 예외를 던지는 실패-빠름(fail-fast) 가드가 동작한다.
2. 저장소 전체 `makeRepo()` 옵션 생략 90곳(`tests/docs/DocLinks.test.ts:346` 포함) 가운데 실제 git 저장소 또는 `.git/HEAD` 선검사가 필요한 60곳에 정확히 `git: true`를 명시하고, 기존 `WfGateAndHookPolish.test.ts:294`의 `checkout: 'main'` 거짓 초록 결함(체크아웃 후 `phase: 'planning'` 고정 문제)까지 바로잡아 거짓 초록(false green)을 0건으로 만든다.
3. 최장 병목 핫스팟 정리에서 **정책 입력 매트릭스 전수 보존(편집 잠금 66쌍 · 질문 명령 53행 · 질문 모델/호출 9조합)과 실제 프로세스 배선·캐시·동치 대표 스모크 보존**을 분리·달성한다.
   - `WfAgyHookPrPolishA.test.ts`: git 저장소 생성 44회 → **1회**(`C2` 자동 승인 억제 대조군 1개), 프로세스 기동 ~130회 → **~28회**(예상 시간 21.45초 → 약 3~4초).
   - `GeminiCoexistenceCore.test.ts`: 편집 잠금 6 phase × 11 경로 × 2훅 프로세스 기동 132회 → **20회**(6개 phase 전부 최소 1쌍 이상 실실행, 전체 프로세스 181회 → ~69회, 예상 시간 15.42초 → 약 4~5초).
   - `WfGateAndHookPolish.test.ts`: 읽기 전용 `it.each` 9건 단일 `git: true` 저장소 공유 + L270 `git: false`로 git 저장소 생성 25회 → **16회**(예상 시간 16.39초 → 약 13~14초; 잔여 73회 프로세스 기동은 `F183b` DI 분리로 이관).
   - 저장소 전체 기준 약 **git 저장소 68회(git 하위 프로세스 ~204회) + Node 훅 프로세스 ~214회**를 제거하며, 구현 전후 동일 환경 3회 반복 측정 중앙값으로 벽시계·누적 시간 단축을 실측 기록한다(추정치: 워크플로 누적 146.16초 → 약 100~115초, 전체 벽시계 30.07초 → 약 20~24초; 전체 15초 경고선 달성은 `F183b`·`F183c`까지 3단계 누적 목표).
4. [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md#파일--클래스-명명)에 파일 크기 경고선(800줄 또는 UTF-8 40,960 B · 관심사 분할, 기계적 강제·차단 금지)이 반영되고 의무 독서 예산(38,000자) 이하를 유지한다(현재 36,194자, 여유 1,806자).
5. `.agents/hooks/` DI 분리 결론과 확정 3분할의 남은 두 조각(`F183b`·`F183c`)이 이 문서와 [`docs/development/next-up.md`](../next-up.md) **`§0. 연속 후속`**에 반영되며, 백로그 2계층 불변식(2,048B, `§1` 7행, `§0↔§1`·`Hot↔Cold` 중복 0건)을 만족한다.

### 1.3 범위 밖 (비목표) 및 `F183` 3분할 계획

`F183`의 모든 과제(`makeRepo` 기본값 전환 · 훅 DI 분리 · 산문 grep 정리 · 대형 파일 분할 · `F130` 재평가)를 한 PR에 담으면 변경 파일이 20개를 넘고 프로덕션 보안 경계(`.agents/hooks/*.mjs`)와 순수 테스트 정리가 섞여 리뷰 집중도가 떨어진다. 따라서 작은 PR 원칙에 따라 아래와 같이 확정 3분할한다.

| 슬라이스 | 범위 | 보안 경계(`/cso` 경로) | 비고 |
|---|---|---|---|
| **`F183a` (이번 슬라이스)** | `WfSandbox.makeRepo` `git: false` 기본값 + fail-fast 가드 + 전수 이관(`DocLinks.test.ts` 포함) + 기존 `checkout: 'main'` 거짓 초록 수정 + 최장 병목 2종(`WfAgyHookPrPolishA` · `GeminiCoexistenceCore`) 단위 매트릭스화 + `WfGateAndHookPolish` 최소 읽기 전용 공유 + 파일 크기 경고선 정본화 | 프로덕션 훅·게임 코드 변경 없음 (단, `tests/workflow/helpers/WfSandbox.ts`가 `CSO_PATHS`의 `tests/**/helpers/**`에 해당하므로 `wf status`상 `/cso` 선택[요청 시] 대상) | 핵심 실질 변경 5개 파일(~240줄) + 원자적 1줄 `git: true` 명시 8개 파일(~55줄) |
| **`F183b` (확정 연속 후속 `§0`)** | `.agents/hooks/` 4종(`human-gates-agy.mjs` · `gate-scripts-agy.mjs` · `session-check-agy.mjs` · `thinking-gate-agy.mjs`)의 순수 평가·DI 진입점 분리 및 `WfGateAndHookPolish` · `AgyHookUxPolish` · `HookBlockAssetMeta` 프로세스 기동 2차 축소 | 있음 (`.agents/hooks/*.mjs`, `/cso` 선택 대상) | `F183a` 완료 직후 착수 |
| **`F183c` (확정 연속 후속 `§0`)** | 문서 본문 산문 grep 단언 전수 개별 판정, 800줄/40,960 B 초과 대형 테스트·도우미 파일(`WorkflowDiet.test.ts` · `AgyHookUxPolish.test.ts` · `WfSandbox.ts` 등) 관심사 분할, `WorkflowDiet` W8 중복 E2E 축소, 전체 `vitest` 15초 기준선 재측정 및 `F130` 재평가 | 테스트 도우미 분할 포함 시 `tests/**/helpers/**` `/cso` 선택 대상 | `F183b` 완료 후 착수 (규모에 따라 필요 시 재분할) |

> **분할 규모 결정 근거 (GPT 설계 리뷰 검토):** GPT 설계 리뷰는 `F183a`를 `a-1`(git 기본값 전환)과 `a-2`(핫스팟 2종 단위화)로 한 번 더 나눌 수 있고, `WfGateAndHookPolish`의 전면 `sharedRepo` 도입은 절감 대비 격리 복잡도가 크다고 지적했다. 이를 반영해 `WfGateAndHookPolish`의 쓰기·경계 테스트 저장소 공유는 `F183b`로 넘겨 제거하고(순수 읽기 전용 `it.each` 9건만 로컬 공유), 실질 로직 변경을 핵심 5개 파일 약 240줄(전체 ~300줄)로 압축했다. 따라서 `F183a` 단일 PR이 작은 PR 기준(핵심 변경 5~8개 파일, 300~400줄)을 충족하므로 추가 분할 없이 진행한다.

이번 슬라이스에서는 아래 작업을 **수행하지 않는다**.

- `.agents/hooks/*.mjs` 및 `.claude/hooks/*.mjs` 프로덕션 훅 코드 수정 (`F183b` 담당).
- `WfGateAndHookPolish.test.ts` L528~613 쓰기·경계 테스트의 `sharedRepo` 전환 (`F183b` DI 분리 시 일괄 정리).
- `tests/workflow/*.test.ts` 내 기존 문서 본문 산문 grep 단언 삭제나 파일명 변경·파일 분할 (`F183c` 담당).
- 이미 명시되어 있는 `git: false` 118곳의 일괄 삭제 — 새 기본값에서도 완전히 동일하게 동작하므로, 불필요한 대규모 diff를 막기 위해 이번 슬라이스에서 수정하는 파일 외에는 건드리지 않는다.

---

## 2. 대안 비교 및 DI 분리 검토 결론

### 2.1 `makeRepo` 기본값 전환 방식 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. 기본값 `git: true` 유지 + 누락 30곳에 `git: false` 수동 추가** | 변경 파일 수가 더 적음 | 앞으로 새 테스트를 쓸 때마다 `git: false` 누락이 반복 재발해 병목이 다시 자람 | 기각 |
| **B. 기본값 `git: false` 전환 + `mkdtempSync` 전 fail-fast 가드 + 실 git 필요처 60곳만 `git: true` 명시** | 앞으로 모든 신규 테스트가 기본으로 빠르고 안전하며, `checkout`/`gameChange`/`csoApplicable` 누락 실수를 디스크 오염 전에 즉시 차단 | 기존 `git: true` 필요 10개 파일(`DocLinks.test.ts` 포함)에 기계적 1줄 명시(`git: true`)가 필요 | **채택** |
| **C. `git: false` 폴더에 가짜 `.git/HEAD`만 만들어 `human-gates-agy` 통과** | `BacklogTwoTier`·`WfGateAndHookPolish`에서 git init을 완전히 제거 가능 | 실제 git 저장소와 괴리된 가짜 구조가 테스트에 퍼져 `git ls-files`·worktree 회귀를 놓칠 위험 | 기각 |

### 2.2 `.agents/hooks/` DI 분리 검토 결론 (후속 `F183b` 설계 근거)

기준 커밋 `09071ac`에서 훅 5종을 전수 점검한 결과, 각 훅의 현재 분리 상태는 아래와 같다.

| 훅 파일 | 현재 export / `isDirectExecution` | 프로세스가 반복 기동되는 원인 | `F183b` 분리 방향 |
|---|---|---|---|
| `.claude/hooks/gate-scripts.mjs` (567줄) | 10개 export / 가드 있음 | 핵심 판정(`editDenialReasonForFile`)은 이미 DI(`getPhase`, `io`)를 지원함. 테스트가 중복 E2E를 호출할 뿐임 | 훅 수정 불필요 (`F183a`/`F183c`에서 테스트만 정리) |
| `.agents/hooks/gate-scripts-agy.mjs` (160줄) | 0개 export / **가드 없음** | 파일 최하단(L160)에서 무조건 `await main()`이 실행되어 테스트에서 `import` 불가 | `isDirectExecution` 가드 추가 + `evaluateAgyGate(payload, deps)` export |
| `.agents/hooks/human-gates-agy.mjs` (737줄) | 6개(전부 `shell-parser-agy` 단순 re-export) / 가드 있음 | 고유 보안 판정(`hasUnsafeGitEnv`, `hasMatchingEffectiveCwd`, `matchPostApprovalGitCommand`, `matchAutoAllowCommand`, 0~6단계 우선순위)이 `process.env`·`execFileSync('git')`·`process.exit`에 결합 | `evaluateHumanGate(payload, deps)` 및 환경·경로 검증 순수 함수 export (`env`, `fs`, `runGit` 주입) |
| `.agents/hooks/session-check-agy.mjs` (311줄) | 0개 export / **가드 없음** | 무조건 `await main()` 실행(L311) + `process.kill`·`os.homedir()` 직접 호출 | `isDirectExecution` 가드 추가 + `evaluateSessionCheck(payload, deps)` export |
| `.agents/hooks/thinking-gate-agy.mjs` (1,211줄) | 13개 export / 가드 있음 | 핵심 판정은 분리됐으나 `handlePreToolUse`/`handlePreInvocation`과 캐시(`os.tmpdir()`)·`process.exit`가 결합 | 이벤트 평가·캐시 상태 머신 DI 분리 (`tmpDir` 주입) |

이 결과에 따라, **`F183a`에서는 이미 export된 순수 함수(`getQuestionBypassCommandDenial`, `evaluateThinkingGuard`, `editDenialReasonForFile`)로 즉시 정리 가능한 최장 병목부터 제거**하고, 프로덕션 훅 코드에 DI 진입점을 추가하는 작업은 독립된 보안 경계 PR(`F183b`)로 분리한다.

---

## 3. 상세 구현 설계

### 3.1 `WfSandbox.makeRepo` 기본값 `git: false` 전환 및 fail-fast 가드

> **쉬운 풀이:** 임시 테스트 저장소를 만드는 `makeRepo()`가 기본적으로 가벼운 일반 폴더(`git: false`)를 만들도록 바꾼다. 대신 브랜치나 변경 집합 같은 git 전용 옵션을 넣으면서 `git: true`를 빼먹으면 임시 폴더를 만들기도 전에 즉시 오류를 내게 막아, 앞으로 느린 git 저장소가 실수로 늘어나지 않게 한다.

대상 파일: [`tests/workflow/helpers/WfSandbox.ts`](../../../tests/workflow/helpers/WfSandbox.ts), [`tests/workflow/WfSandbox.test.ts`](../../../tests/workflow/WfSandbox.test.ts)

1. **기본값 변경 및 진입부 fail-fast 가드 (`WfSandbox.ts`):**
   - `feature` 형식 검사 및 git 전용 옵션 충돌 검사를 **`fs.mkdtempSync` 호출 이전**에 수행해, 잘못된 옵션으로 예외가 던져질 때 임시 폴더·가짜 `pnpm`·`gitconfig`가 디스크에 남지 않게 한다.
   - `const useGit = opts.git === true;`로 기본값을 `false`로 변경한다.
   - `!useGit`인 상태에서 git 전용 옵션(`opts.checkout !== undefined`, `opts.gameChange === true`, `opts.csoApplicable === true`)이 하나라도 참이면 해당 옵션 이름을 나열해 즉시 `Error`를 던진다(예: `WfSandbox.makeRepo: checkout 옵션은 git: true가 필요하다`).
   - `gameChange: false`나 `csoApplicable: false`는 비-git 모드에서도 정상 허용한다.
   - `RepoOptions.git` JSDoc과 파일 상단·`makeRepo` JSDoc의 기본값 설명을 `기본 false (git 저장소가 필요할 때만 git: true 지정)`으로 갱신한다.
2. **기존 소유 테스트 확장 (`WfSandbox.test.ts` — `qa-setup` RED 대상):**
   - `makeRepo()`(인자 생략)가 `.git` 디렉터리를 만들지 않으면서 `.claude/workflow-state.json`과 절차 문서를 정상 생성함을 단언하는 테스트를 추가한다(현재 구현에서는 `.git`이 생겨 의도된 RED 실패).
   - `git` 생략과 명시적 `git: false` 양쪽에서 `checkout: 'main'`, `gameChange: true`, `csoApplicable: true`를 넘기면 예외가 발생하고 오류 메시지에 `git: true`와 해당 옵션명이 포함됨을 단언하는 테스트를 추가한다(현재 구현에서는 예외 없이 성공해 의도된 RED 실패).
   - `makeRepo({ gameChange: false, csoApplicable: false })`는 예외 없이 비-git 폴더를 정상 생성함을 단언한다.
   - 실제 git 동작을 검증하는 기존 테스트 3곳(L53 `feat/` 브랜치 확인, L59 `origin/main`·`feat/stale` 커밋 구조, L68 `checkout: 'main'`)에만 `git: true`를 명시한다.
   - 나머지 6곳(L30·L46 `ALLOWED_GIT` 즉시 예외, L85·L92·L110·L126 `runFakePnpm` 테스트)은 git을 전혀 사용하지 않으므로 새 기본값 `git: false` 그대로 둔다.

### 3.2 저장소 전체 `git: true` 정밀 명시 및 거짓 초록 방지

> **쉬운 풀이:** `makeRepo()` 기본값이 `git: false`로 바뀌어도 실제 git 저장소가 꼭 필요한 테스트 10개 파일(`tests/docs/DocLinks.test.ts` 포함)만 정확히 `git: true`를 붙인다. 특히 Antigravity 사람 게이트 훅은 `.git/HEAD`를 먼저 검사하므로, 거부 테스트가 "git이 없어서" 잘못 통과(거짓 초록)하는 함정을 모두 차단하고 기존 `checkout: 'main'` 결함도 함께 고친다.

기준 커밋 `09071ac`에서 저장소 전체 옵션 생략 **90곳**을 전수 조사해 **거짓 초록 방지 기준**으로 분류한 결과는 아래와 같다(직접 `git: true` 59곳 + `WorkflowDiet` `readyRepo` 호출부 L1282 1곳 = **60곳**, `git: false` 자동 전환 **30곳**).

#### `git: true` 명시가 필요한 10개 파일 (총 60곳)

| 파일 | `git: true` 명시 대상 줄과 이유 | `git: false` 자동 전환(제외) |
|---|---|---|
| `tests/docs/DocLinks.test.ts` | **1곳** (L346 — `git(repo, 'add', ...)` 및 `findTrackedFiles` 한글 경로 검증) | 0곳 |
| `tests/workflow/WfSandbox.test.ts` | **3곳** (L53, L59, L68 — `git rev-parse`·`checkout: 'main'`) | 6곳 (L30, L46, L85, L92, L110, L126) |
| `tests/workflow/AgyChatHumanGates.test.ts` | **1곳** (L316 — `pr-ready` 실 git `gh pr ready` `auto_approve`) | 0곳 |
| `tests/workflow/AgyHookUxPolish.test.ts` | **4곳** (L499, L511 `feat/*`·`packed-refs`; L673, L694 `gh pr ready` `HEAD`) | 1곳 (L736 `user-verification` `gh pr` 조기 차단 → `deny` 검증, `.git` 미접근) |
| `tests/workflow/BacklogTwoTier.test.ts` | **5곳** (L873, L895×4, L907, L911, L916 — **경계선①:** `matchPostApprovalGitCommand`가 `.git/HEAD`를 단계·경로 검사보다 먼저 호출하므로 `git: false`면 거짓 초록. L908~922 빈 stdout 단언에 `status === 0` 보강) | 0곳 |
| `tests/workflow/DocsHygiene.test.ts` | **4곳** (L185, L194, L208, L237 — 모두 `checkout: 'main'` 사용) | 0곳 |
| `tests/workflow/WfCliCostTrim.test.ts` | **11곳** (L130 `status` `'적용 판정'` 단언, L159~235·L250 `check-links` 9곳 `git ls-files` 필수, L321 `gameChange: true`) | **6곳** (L261, L270, L277, L283, L293, L301 — `check-qa` 전용, git 0회) |
| `tests/workflow/WfGateAndHookPolish.test.ts` | **16곳** (L212, L227 `csoApplicable: true`; L287~L581 14곳 — `.git/HEAD`·`git ls-files` 경계선①. 단, L287 `it.each` 9건은 읽기 전용 `git: true` 저장소 1개 공유로 런타임 8회 절감; L294 기존 `checkout: 'main'` 결함 수정 포함) | 1곳 (L270 `gh pr merge` → 4순위 즉시 `force_ask`) |
| `tests/workflow/WfReviewerAndOps.test.ts` | **2곳** (L591 `start-verification`·`invalidate` 경계선 보존, L617 `check-links` 필수) | **2곳** (L628, L641 — `ready-impl` 불량 슬러그 조기 차단, `qa_skip_reason` 평가 전 차단) |
| `tests/workflow/WorkflowDiet.test.ts` | **13곳** (직접 호출 12곳: L167, L250, L366, L408, L1066, L1068, L1081, L1120, L1142, L1217, L1471, L1473 + `readyRepo` 래퍼(L1059) 호출부 L1282 1곳 `{ qaDoc: false, gameChange: true, git: true }`) | 0곳 (`readyRepo` 나머지 5건은 이미 `git: false`) |

#### `git: true` 명시가 0건인 2개 파일 (자동 `git: false` 전환, 14곳 중 `WfAgyHookPrPolishA` 대표 대조군 1곳만 `git: true` 신설)

- **`TestsFolderRefactor.test.ts` (3곳: L322, L340, L361):** 모두 `ready-impl` E2E이며, L322·L361은 `qaDoc: true`로 QA 문서가 이미 존재하고, L340은 경로 순회 슬러그가 QA 경로 확인 전에 차단되므로 `git: false`에서 거짓 초록 없이 동일하게 동작한다(파일 내 L378~477 6개 테스트도 이미 `git: false` 사용 중).
- **`WfAgyHookPrPolishA.test.ts` (기존 11곳 / 런타임 44회):** 전부 `git: false`로 전환하되, 아래 §3.3의 `C2` 자동 승인 억제 대표 E2E 스모크 1곳만 실제 자동 승인 대조군 검증을 위해 명시적 `git: true` 1개를 사용한다(런타임 git 저장소 생성 44회 → 1회).

### 3.3 최장 병목 핫스팟 정리 (단위 매트릭스화 + 거짓 초록 없는 대표 스모크)

> **쉬운 풀이:** 이미 순수 함수로 빠져 있는 판정 규칙을 50~130번씩 실제 프로세스로 돌려 보던 중첩 루프를 순수 함수 단위 테스트로 옮기고, 실제 훅 프로세스는 "질문 턴 가드가 삭제되면 정말 통과해 버리는 조건"에서 차단 사유까지 확인하는 대표 스모크만 남긴다. `WfGateAndHookPolish`는 기존 `checkout: 'main'` 거짓 초록 결함을 고치고, 파일 쓰기가 전혀 없는 9건짜리 `it.each`만 읽기 전용 저장소 1개를 공유한다.

1. **`tests/workflow/WfAgyHookPrPolishA.test.ts` (git 44회 → 1회, 프로세스 ~130회 → ~28회):**
   - **L300~355 (`;;` 질문 턴 PreInvocation 예외 및 캐시 보존):**
     - **단위 매트릭스 (0ms, 9조합 전수 보존):** `evaluateThinkingGuard('planning', modelName, { lastUserInput: wrapUserRequest(';; 현재 상태가 뭐야?'), invocationNum })`에 대해 `['Gemini Helium (Medium)', 'auto', undefined]` × `[0, 1, undefined]` 9조합 모두가 `status: 'question_bypass'`·`deferBanner: true`·`phase: 'planning'`을 반환함을 검증한다.
     - **대표 캐시 보존 E2E (프로세스 12회 → 6회):** `first`(xhigh 캐시 생성) → 대표 `;;` 스모크 3건(`Gemini Helium (Medium)` + `invNum: 0`, `auto` + `invNum: 1`, `undefined` + `invNum: undefined` — 모델·호출 번호 모든 축 값을 최소 1회 실실행) → 캐시 무변경 확인 → 일반 요청 `terminate` → `xhigh` 복귀 무출력 확인.
   - **L454~589 (`C1` 11건 · `C2` 24건 · `M3` 1건 · `읽기 전용` 17건 = 총 53행 / 고유 명령 51개, 기존 프로세스 106회 → 12회):**
     - **단위 매트릭스 (0ms, 53행 전수 보존):** 이미 `shell-parser-agy.mjs`에서 export된 `getQuestionBypassCommandDenial(cmd)`에 대해:
       - `C1` 명령 11건(`pnpm wf ready-impl`, `corepack pnpm wf invalidate` 등)과 `C2` 명령 24건(`gh pr ready`, `git branch --color review-demo`, `git config set core.test --get`, `echo "$(...)"` 등) 및 `M3`의 `pnpm wf start next-slice`가 모두 `non-null` 질문 턴 차단 사유를 반환함을 검증한다.
       - 읽기 전용 허용 명령 17건(`pnpm wf status`, `git branch --contains HEAD`, `git config --get user.name`, `gh pr view` 등)이 모두 `null`(통과)을 반환함을 검증한다.
     - **거짓 초록 없는 대표 훅 프로세스 E2E 스모크 (6시나리오 × 2훅 = 12회 + 대조군 2회):**
       - `C1` 대표 (`qa-setup` + `pnpm wf ready-impl` + **`Gemini Helium (High)`**, `git: false`): 전이 가드를 통과하는 `High` 모델에서 두 훅 모두 `status === 0`, `decision === 'deny'`, **질문 턴 특유 사유(`;;` 또는 `질문 턴`)**를 반환함을 확인한다(질문 가드가 제거되면 통과하므로 거짓 초록 방지).
       - `C2` 대표 (`pr-ready` + **`git: true` 저장소 1개 + 실재 `docs/development/next-up.md` 파일**): 먼저 일반 입력에서 `gh pr ready`와 `git add docs/development/next-up.md`가 `human-gates-agy`에서 `auto_approve`됨을 대조군으로 확인한 뒤, 같은 저장소에서 `;;` 질문 턴으로 실행하면 `human-gates-agy`·`thinking-gate-agy` 양쪽 모두 `status === 0`, `decision === 'deny'`, **질문 턴 특유 사유**로 자동 승인을 억제함을 확인한다.
       - `M3` 대표 (`done` + `Gemini Neon (XHigh)` + `lastUserInput: wrapUserRequest(';; 기획시작')` + `pnpm wf start next-slice`, `git: false`): `getQuestionBypassCommandDenial`이 받지 않는 혼합 입력 경계를 실제 E2E로 유지하며, 두 훅 모두 `status === 0`, `decision === 'deny'`, **질문 턴 특유 사유**를 확인한다.
       - 읽기 전용 대표 (`qa-setup` + `pnpm wf status`, `git status`, `git: false`): 두 훅 모두 `status === 0` + 빈 stdout을 확인한다.
   - 기존 L593~632 실물 문서 정합성 테스트(산문 grep)는 이번 슬라이스 범위 밖이므로 그대로 보존한다(`F183c`에서 개별 판정).

2. **`tests/workflow/GeminiCoexistenceCore.test.ts` (편집 잠금 프로세스 132회 → 20회):**
   - **단위 매트릭스 (0ms, 66쌍 전수 보존):** `.claude/hooks/gate-scripts.mjs`의 `editDenialReasonForFile(repo, tc.relPath, () => phase)`를 `DELIVERED_PHASES`(6개) × `targetCases`(11개) 전체 66쌍에 대해 검증한다. 기존 `editableIn` 기대표를 그대로 유지하며, 차단 시 상태 파일(`workflow-state.json`)과 일반 코드·테스트·설정 파일의 사유 유형도 함께 확인한다.
   - **6개 phase 전수 포함 대표 2훅 동치 스모크 (10쌍 × 2훅 = 20회, 기존 132회에서 112회 절감):** 6개 `DELIVERED_PHASES` 모두가 실제 상태 파일 로딩·페이로드 경로 추출·Antigravity 원시 빈 stdout(`''`)·Claude 허용(`null`)·차단 시 동일 사유 문자열 일치를 최소 1회 이상 타도록 아래 10쌍을 실실행한다.
     - `planning`: 게임 코드(차단) · 일반 문서(허용)
     - `qa-setup`: 테스트 코드(허용) · 게임 코드(차단)
     - `implementation`: `.agents/hooks.json`(허용) · `.claude/workflow-state.json`(상시 차단)
     - `verification`: `GEMINI.md`(허용)
     - `user-verification`: 테스트 코드(차단)
     - `pr-ready`: 일반 문서(허용) · 게임 코드(차단)
   - 검증 범위 변화 명시: 66쌍 전체의 개별 프로세스 기동은 단위 매트릭스로 대체하되, 실제 상태 파일 파싱·`gate-scripts-agy.mjs` 경로 추출·원시 빈 stdout·양쪽 사유 문자열 일치는 6개 phase 대표 10쌍과 기존 L143~230(`.agents/` 하위 cwd, 빈 `Path` 폴백, 심볼릭 링크/junction, 손상 상태 fail-closed) 테스트가 보장한다.

3. **`tests/workflow/WfGateAndHookPolish.test.ts` (기존 거짓 초록 수정 + 최소 안전 공유):**
   - **기존 `checkout: 'main'` 거짓 초록 수정 (L293~299):** L294(`mainRepo`)에 `git: true`를 명시하고, 체크아웃 후 `main` 커밋 `c2`가 고정해 둔 `phase: 'planning'`을 **`phase: 'pr-ready'`로 복원**한 뒤 `expect(stateOf(mainRepo).phase).toBe('pr-ready')`를 단언한다. 그 상태에서 `git push origin feat/demo`가 `status === 0`과 빈 stdout으로 거부됨을 검증한다(정상 대조군 `feat/demo` + `pr-ready` `auto_approve`는 L366~370에 존재). L297(`implRepo`)도 `git: true`와 `status === 0`을 명시한다.
   - **순수 읽기 전용 `it.each` 9건(L276~291)만 로컬 `beforeAll` 공유:** 해당 `describe` 블록 안에서 파일 쓰기·링크·커밋을 전혀 수행하지 않는 L276~291 9건만 `beforeAll`로 생성한 `pr-ready/demo`(`git: true`) 저장소 1개를 공유하고 `afterAll(cleanupSandboxes)`로 정리한다(런타임 git 저장소 생성 9회 → 1회).
   - **쓰기·경계 테스트 격리 유지:** L212, L227, L294, L297, L342, L374, L424, L463, L482, L497, L511, L529(63개 파일 생성 쓰기 테스트), L541, L548, L581은 모두 개별 `makeRepo({ ..., git: true })`로 격리를 유지한다(`F183b`에서 훅 DI 분리 시 단위 테스트로 전환).
   - **빈 stdout 폴백에 `status === 0` 보강:** L287, L294, L297, L538~544, L565~575, L584~612의 빈 stdout 단언에 `expect(r.status).toBe(0)`을 함께 확인해 훅 크래시로 인한 거짓 초록을 막는다.
   - L270(`gh pr merge` `force_ask`)은 4순위 즉시 판정이므로 `git: false`(새 기본값)로 둔다.

### 3.4 파일 크기 경고선 정본화 (`code-conventions.md`)

> **쉬운 풀이:** 소스나 테스트 파일이 도구로 한 번에 읽기 어려울 만큼(800줄 또는 UTF-8 40,960 B) 커지면, 새 코드를 덧붙이기 전에 역할별로 나눌지 검토하자는 기준을 코드 규약 정본의 공통 절 한 곳에 적는다. 다만 줄 수만 맞추려고 억지로 쪼개거나 빌드로 강제 차단하지 않는다는 예외도 분명히 둔다.

대상 파일: [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md#파일--클래스-명명)

- **단일 소유 절 확정:** 소스 파일과 테스트 파일 모두에 적용되는 공통 규칙이므로 `## 파일 & 클래스 명명` 하단 한 곳에만 소유시키고(`docs-references.md` §3-1), 다른 절에 중복 서술하지 않는다.
- 추가 문구(약 300자):
  - **파일 크기 경고선:** 소스·테스트 파일이 **800줄 또는 UTF-8 40,960 B(40 KiB)**를 넘으면(도구 1회 읽기 상한 근접) 새 기능·테스트를 누적할 때 관심사·책임 단위 분할을 검토한다. 자동 빌드 차단 게이트로 강제하지 않으며, 응집된 데이터 테이블·파서처럼 쪼개면 오히려 가독성과 유지보수가 나빠지는 파일은 예외로 둔다. 기존 초과 파일은 일괄 소급하지 않고 새 변경이 쌓이거나 별도 정리 슬라이스에서 분할한다.
- `## 기각된 대안` 최하단에 1줄 추가:
  - `- **파일 크기 800줄/40,960 B 초과 시 자동 빌드·테스트 차단 강제** (2026-12-24) — 응집된 데이터 테이블·파서의 억지 분할과 무관 슬라이스의 연쇄 수정 부담을 유발하므로 기획·리뷰·마일스톤 감사의 분할 경고선으로 운영`
- **의무 독서 예산 확인:** 현재 합계 36,194자 + 추가 약 400자 = 약 36,594자 ≤ 38,000자(여유 ~1,406자). 절차 문서 합계는 13,148자 / 13,575자로 무변경.

### 3.5 활성 대기열(`next-up.md`) 확정 3분할 반영

> **쉬운 풀이:** `backlog.md` 운영 규칙에 따라 확정된 분할의 남은 두 조각(`F183b`·`F183c`)을 모두 `next-up.md`의 `§0. 연속 후속`에 등록해, 다음 세션이 선행 순서를 잃지 않고 이어서 작업할 수 있게 한다.

대상 파일: [`docs/development/next-up.md`](../next-up.md) (`implementation` 단계에서 수정 — `pr-ready`에서는 상태 표시 확정만 허용되므로)

- `## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)`:
  - `F183b` | `열림` | `F183a` | `Antigravity 훅 DI 분리 및 훅 E2E 2차 정리` | `.agents/hooks/` 4종 순수 평가·DI 분리 + `WfGateAndHookPolish`·`AgyHookUxPolish`·`HookBlockAssetMeta` 프로세스 축소 (`high` 권장)
  - `F183c` | `열림` | `F183b` | `산문 grep 정리·대형 테스트 분할·F130 재평가` | 산문 grep 개별 판정 + 800줄/40,960 B 초과 테스트 관심사 분할 + 15초 재측정 후 `F130` 판정
- `## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)`:
  - 기존 `F183` 행을 제거하고 `P-3a`(1순위) · `P-3-gate`(2순위)만 유지한다(총 2행, 예상 크기 약 1,520B ≤ 2,048B 상한, `§0↔§1` 및 `Hot↔Cold` 중복 0건).
- `backlog-implement.md`의 `F130` 보류 조건(`보류(F183 완료 후 재평가)`)은 `F183c` 최종 완료 시점까지 그대로 유지한다.
- `pr-ready` 상태 확정 시: 이 계획 문서 상태를 `완료`로 변경하고, [`backlog-implement-archive.md`](../backlog-implement-archive.md) 상단에 `F183a`(F183 분할 1차) 완료 1줄을 추가한다.

---

## 4. 변경 파일 목록 및 규모 점검

| 구분 | 파일 경로 | 변경 유형 | 변경 내용 요약 |
|---|---|---|---|
| 핵심 (도우미) | `tests/workflow/helpers/WfSandbox.ts` | 수정 | `makeRepo` 기본값 `git: false` 전환 + `mkdtempSync` 전 fail-fast 가드 + JSDoc 갱신 (~25줄, `CSO_PATHS` 해당) |
| 핵심 (소유 테스트) | `tests/workflow/WfSandbox.test.ts` | 수정 | 기본값·fail-fast RED 테스트 추가 + git 검증 3곳 `git: true` 명시 (~45줄) |
| 핵심 (핫스팟 1) | `tests/workflow/WfAgyHookPrPolishA.test.ts` | 수정 | 53행 `;;` 명령 `getQuestionBypassCommandDenial` 단위화 + 9조합 `evaluateThinkingGuard` 단위화 + 거짓 초록 없는 대표 프로세스 스모크(C2 대조군 `git: true` 1곳 포함) (~120줄) |
| 핵심 (핫스팟 2) | `tests/workflow/GeminiCoexistenceCore.test.ts` | 수정 | 6×11 66쌍 `editDenialReasonForFile` 단위화 + 6 phase 전수 포함 10쌍(20회) 동치 스모크 (~55줄) |
| 핵심 (정본) | `docs/development/spec/code-conventions.md` | 수정 | `#파일--클래스-명명`에 파일 크기 경고선(800줄 / UTF-8 40,960 B) + 기각 대안 1줄 (~10줄) |
| 기계적 `git: true` + 결함 수정 | `tests/workflow/WfGateAndHookPolish.test.ts` | 수정 | `git: true` 명시 + L294 `checkout: 'main'` `pr-ready` 복원 + L276~291 순수 읽기 9건 로컬 공유 + 빈 stdout `status === 0` 보강 (~30줄) |
| 기계적 `git: true` | `tests/docs/DocLinks.test.ts` | 수정 | L346 `git: true` 1줄 |
| 기계적 `git: true` | `tests/workflow/AgyChatHumanGates.test.ts` | 수정 | L316 `git: true` 1줄 |
| 기계적 `git: true` | `tests/workflow/AgyHookUxPolish.test.ts` | 수정 | L499, L511, L673, L694 `git: true` 4줄 |
| 기계적 `git: true` | `tests/workflow/BacklogTwoTier.test.ts` | 수정 | L873, L895, L907, L911, L916 `git: true` 5줄 + L908~922 `status === 0` 보강 (~8줄) |
| 기계적 `git: true` | `tests/workflow/DocsHygiene.test.ts` | 수정 | L185, L194, L208, L237 `git: true` 4줄 |
| 기계적 `git: true` | `tests/workflow/WfCliCostTrim.test.ts` | 수정 | L130, `check-links` 9곳, L321 `git: true` 11줄 (`check-qa` 6곳 자동 `git: false`) |
| 기계적 `git: true` | `tests/workflow/WfReviewerAndOps.test.ts` | 수정 | L591, L617 `git: true` 2줄 (L628, L641 자동 `git: false`) |
| 기계적 `git: true` | `tests/workflow/WorkflowDiet.test.ts` | 수정 | 직접 git 호출 12곳 + L1282 `readyRepo` `git: true` 13줄 |
| 대기열·세션 | `docs/development/next-up.md` | 수정 | `F183` → `§0` `F183b`·`F183c` 분할 반영 |
| 대기열·세션 | `docs/development/sessions/2026-12-24-f183a-wf-test-git-default-and-hotspots-plan.md` | 신규 | 이 계획 문서 |
| `pr-ready` 상태 확정 | `docs/development/backlog-implement-archive.md` | 수정(`pr-ready`) | `PR승인` 이후 `F183a` 완료 1줄 추가 |

---

## 5. 검증 체크리스트

`game/**` 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-qa "워크플로 테스트 도우미·테스트·정본 문서 변경 전용(game/** 변경 없음)"`으로 QA 문서를 생략하고, 아래 항목을 검증 단계에서 확인한다.

1. [x] `qa-setup` RED 확인: `WfSandbox.test.ts`에 기본값 `git: false` 및 `mkdtempSync` 전 fail-fast 테스트를 추가한 뒤 `pnpm wf ready-impl tests/workflow/WfSandbox.test.ts`가 의도된 RED 실패(8건)로 `implementation`에 전이한다.
2. [x] `tests/docs/DocLinks.test.ts` 단독 통과 확인(`pnpm exec vitest run tests/docs/DocLinks.test.ts --reporter=dot`).
3. [x] 거짓 초록 방지 점검:
   - `WfGateAndHookPolish.test.ts:294` `mainRepo`가 실제 `phase === 'pr-ready'` 상태에서 브랜치 불일치로 거부되고, `BacklogTwoTier`·`WfGateAndHookPolish`의 빈 stdout 폴백이 모두 `status === 0`을 함께 확인한다.
   - `WfAgyHookPrPolishA.test.ts` 대표 스모크(`C1` High 모델, `C2` `git: true` 실파일 대조군 vs 차단, `M3` 혼합 입력)가 모두 질문 턴 특유 차단 사유(`;;`, `질문 턴`)를 단언한다.
4. [x] 성능 실측: 변경 후 동일 환경에서 `tests/workflow/`와 전체 `vitest`(66개 파일)를 3회 반복 측정해 중앙값(파일별·누적·벽시계)을 아래 §7에 기록하고, 잔여 훅 기동 병목은 `F183b`·`F183c` 실측 근거로 남긴다.
5. [x] 문서·백로그 불변식 확인: `ClaudeMdSplit.test.ts`(의무 독서 ≤ 38,000자, 절차 문서 ≤ 13,575자), `BacklogTwoTier.test.ts`(`next-up.md` 1,486B ≤ 2,048B, `§1` 2행 ≤ 7행, 중복 0건), `DocsReferences.test.ts`, `CanonDoc.test.ts`, `pnpm wf check-links`(417개 문서 깨진 링크 0건) 통과.
6. [x] `pnpm wf start-verification` 통과(`biome` · `tsc` · `vitest` 전체 66개 파일 2,205건 통과 및 `verification` 진입) 및 `pnpm wf status`의 적용 판정(`cso: 선택(요청 시 · tests/workflow/helpers/WfSandbox.ts)`, `qa: 해당 없음`) 확인.
7. [x] `verification` 진입 후 정본 1개(`docs/development/spec/code-conventions.md`)를 `pnpm wf canon-done`으로 기록하고 `pnpm wf status`에서 반영을 확인한다.
8. [x] 독립 코드 리뷰 수행(1차 `With fixes` I1·M1~M3 수정 후 2차 `Ready to merge: Yes`), 결과 문서(`docs/qa/f183a-wf-test-git-default-and-hotspots-review-issues.md`) 기록, `pnpm wf pass review` 통과.

---

## 6. 독립 설계 리뷰(GPT) 반영 내역 및 코드 리뷰어 선택

- **독립 설계 리뷰 완료 (`gpt-6.3-astra`, `high`, 2026-12-24, 판정: 수정 후 기획승인 권고):**
  - **C1 (Critical):** 저장소 전체 검색에서 누락된 `tests/docs/DocLinks.test.ts:346`(`makeRepo()` + `git add`)을 §1.1·§3.2·§4·§5에 반영하고 전체 호출 집계를 208곳(생략 90곳)으로 정정했다.
  - **I1 (Important):** `WfGateAndHookPolish.test.ts:294`의 기존 `checkout: 'main'` 거짓 초록 결함(`main` 커밋 `c2`의 `phase: 'planning'` 고정)을 체크아웃 후 `phase: 'pr-ready'` 복원·단언으로 수정 범위에 포함했다.
  - **I2 (Important):** `WfAgyHookPrPolishA` 대표 스모크를 거짓 초록 없도록 보강했다(`C1` `High` 모델 사용, `C2` `git: true` + 실파일 대조군 `auto_approve` vs `;;` 차단, `M3` 혼합 입력 E2E 유지, 모든 차단에서 질문 턴 특유 사유 및 `status === 0` 단언).
  - **I3 (Important) + 분할 권고:** `WfGateAndHookPolish`의 쓰기·경계 테스트(63개 파일 생성 64토큰 테스트 포함) `sharedRepo` 전환을 제거해 격리 오염을 원천 차단하고, 순수 읽기 전용 `it.each` 9건만 로컬 공유하며 빈 stdout 폴백에 `status === 0` 단언을 보강했다.
  - **I4 (Important):** 단위 매트릭스 전환 시 "100% 계약 유지" 표현을 "정책 입력 전수 보존 + 프로세스 배선·캐시·동치 대표 스모크 보존"으로 정확히 구분하고, `GeminiCoexistenceCore` 대표 스모크에 6개 `DELIVERED_PHASES` 전체를 포함(10쌍 = 20회)했으며 PreInvocation 캐시 보존 스모크에 `invNum: 0/1/undefined`·`Medium/auto/undefined` 축을 모두 포함했다.
  - **I5 (Important):** 실제 열거된 스모크·git 생성 수를 산술적으로 일치시키고 시간 수치를 추정치로 구분했으며, 구현 전후 3회 반복 측정 중앙값 기록과 `F183b` 이관 기준을 명시했다.
  - **I6 (Important):** `backlog.md` 운영 규칙에 맞춰 확정 3분할의 남은 두 조각 `F183b`·`F183c`를 모두 `next-up.md` `§0. 연속 후속`에 배치하도록 수정했다.
  - **M1~M4 (Minor):** 저장소 전체 AST 집계(208곳 / 생략 90곳 = git 필요 60 + 불필요 30, `;;` 53행/51고유 명령) 정정, `WfSandbox.makeRepo` fail-fast를 `mkdtempSync` 이전으로 앞당기고 `false` 허용·메시지·기본값 검증 명시, 파일 크기 경고선 소유 절을 `code-conventions.md#파일--클래스-명명` 단일 위치로 통일(UTF-8 40,960 B 확정), `WfSandbox.ts`가 `CSO_PATHS`(`tests/**/helpers/**`) 선택 대상임을 명시했다.
- **독립 코드 리뷰어 확정:** **`gpt`** (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`, 사용자 확정 · `pnpm wf set-reviewer gpt` 기록 완료) — `tests/workflow/helpers/WfSandbox.ts` 테스트 보안 경계(`ALLOWED_GIT`, `git: true` fail-fast)와 다수 테스트 파일의 거짓 초록 방지 정합성을 교차 모델로 검증한다.

---

## 7. 구현 후 성능 실측 결과 (3회 반복 중앙값, 2026-12-24 Windows)

구현 완료 후 동일 환경(Windows)에서 `tests/workflow/`(19개 파일, 1,089건)와 전체 `vitest`(66개 파일, 2,205건)를 각각 3회 반복 실행해 중앙값을 집계했다. 기준선(`09071ac`) 수치는 계획 수립 당시 동일 장비에서 측정한 단일 실측값이며(구현 후 3회 반복 중앙값과 비교한 참고 기준선, 시스템 부하에 따른 소폭 편차 가능), 구현 후 수치는 3회 연속 실측의 중앙값이다. 테스트 건수가 기준선(2,232건) 대비 27건 줄어든 것은 개별 `it.each`·`for` 루프 케이스가 순수 함수 단위 매트릭스(`WfAgyHookPrPolishA` 53행·9조합, `GeminiCoexistenceCore` 66쌍)로 합쳐지고 `WfSandbox.test.ts`에 8건이 추가된 결과이며, 정책 검증 항목은 누락 없이 전수 보존됐다.

| 측정 대상 | 기준선 (`09071ac`) | F183a 구현 후 (3회 중앙값) | 절감 |
|---|---|---|---|
| 전체 `vitest` 벽시계 (66개 파일) | 30.07초 | **19.79초** (19.79 / 19.83 / 18.69) | **-10.28초 (-34.2%)** |
| 전체 `vitest` 파일 누적 합 | 213.96초 | **104.81초** (106.84 / 104.81 / 98.03) | **-109.15초 (-51.0%)** |
| `tests/workflow/` 벽시계 (19개 파일) | 22.22초 | **17.06초** (16.99 / 17.06 / 17.51) | **-5.16초 (-23.2%)** |
| `tests/workflow/` 파일 누적 합 | 146.16초 | **92.92초** (88.22 / 92.92 / 96.41) | **-53.24초 (-36.4%)** |
| `WfAgyHookPrPolishA.test.ts` | 21.45초 | **3.34초** (`workflow` 중앙값) | **-18.11초 (-84.4%)** |
| `GeminiCoexistenceCore.test.ts` | 15.42초 | **6.42초** (`workflow`) / **6.29초** (`all`) | **-9.00초 (-58.4%)** |
| `WfGateAndHookPolish.test.ts` | 16.39초 | **10.93초** (`workflow`) / **13.20초** (`all`) | **-5.46초 (-33.3%)** |
| `WfCliCostTrim.test.ts` | 11.29초 | **8.06초** (`workflow`) / **7.94초** (`all`) | **-3.23초 (-28.6%)** |
| `WorkflowDiet.test.ts` | 19.58초 | **15.07초** (`workflow`) / **17.55초** (`all`) | **-4.51초 (-23.0%)** |
| 단일 3초 초과 파일 수 | 15개 | **13개** (`tests/workflow/`) | **-2개** |

### 잔여 병목 (`F183b` · `F183c` 실측 근거)

- **`F183b` 대상 (훅 DI 분리로 프로세스 기동 축소):** `AgyHookUxPolish.test.ts`(10.71초 / 13.37초), `WfGateAndHookPolish.test.ts`(10.93초 / 13.20초), `HookBlockAssetMeta.test.ts`(7.55초 / 7.53초), `GeminiCoexistenceCore.test.ts`(6.42초 / 6.29초 — 4·5절 `human-gates-agy`·`session-check-agy` 잔여 E2E).
- **`F183c` 대상 (중복 E2E 축소·대형 파일 분할·15초 재측정):** `WorkflowDiet.test.ts`(15.07초 / 17.55초), `WfCliCostTrim.test.ts`(8.06초 / 7.94초), `ClaudeMdSplit.test.ts`(7.72초 / 7.63초).
