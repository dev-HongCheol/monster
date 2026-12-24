# F183b-1 — `human-gates-agy.mjs` DI 분리 및 사람 게이트·Git 보안 테스트 정리 계획

- **작성일:** 2026-12-24
- **브랜치:** `feat/f183b-agy-hook-di-and-e2e`
- **백로그:** `F183b` 분할 1차(`F183b-1`, 완료 시 `backlog-implement-archive.md` 이관) · 확정 연속 후속 `F183b-2`(`gate-scripts-agy`·`session-check-agy` 직접 실행 가드·지연 평가·링크·세션 DI) · `F183b-3`(`thinking-gate-agy` 평가·캐시 기록 분리) · `F183c`(산문 grep 정리·대형 테스트·도우미 분할·15초 재측정·`F130` 판정)
- **상태:** 완료 (`feat/f183b-agy-hook-di-and-e2e` PR #157, 2026-12-24)
- **독립 코드 리뷰어:** `gpt` 권장 (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`, 사용자 확정 대기)
- **정본:** 없음 — 기존 `human-gates-agy.mjs`의 CLI 계약(표준 입력 파싱·JSON 출력 형식·종료 코드·0~6단계 차단 및 자동 승인 우선순위)과 테스트 소유권 규칙을 변경하지 않고 테스트용 의존성 주입(DI) 진입점만 분리하는 내부 리팩터링이므로 정본 명세 변경 없음

---

## 1. 문제 정의 · 성공 기준 · 범위

### 1.1 문제와 기준선 실측 (`56b05d4`, 2026-12-24)

`F183a`에서 `WfSandbox.makeRepo` 기본값을 `git: false`로 바꾸고 최장 병목 2종(`WfAgyHookPrPolishA` · `GeminiCoexistenceCore` 편집 잠금 66쌍)을 순수 함수 단위 매트릭스로 전환해 전체 `vitest` 벽시계 시간을 30.07초에서 19.79초로 줄였다. 그러나 전체 15초 경고선과 단일 파일 3초 경고선을 아직 넘고 있으며, 남은 최장 병목 가운데 가장 비중이 큰 항목이 `.agents/hooks/human-gates-agy.mjs`다. 이 훅의 0~6단계 우선순위 판정과 위험 환경변수·작업 폴더·허용 경로 검사가 `main()` 안의 `process.env` · `execFileSync('git')` · `fs.writeSync(1, ...)` · `process.exit(0)`에 결합되어 있어, 테스트 3개 파일이 총 **171회** Node 자식 프로세스를 띄우고 `.git/HEAD` 확인을 위해 **18회** 실제 `git: true` 저장소를 반복 생성한다.

아울러 1차 GPT 설계 리뷰 과정에서 기존 테스트의 거짓 초록 결함 두 가지가 드러났다.

1. `GeminiCoexistenceCore.test.ts` §4의 미승인 사람 게이트 17건은 `modelName` 없이 실행하고 `decision === 'deny'`와 비어 있지 않은 사유만 확인하므로, 미승인 사람 게이트 검사를 지워도 뒤의 생각 레벨 검사(`evaluateTransitionGuard`)가 17건 전부를 차단해 거짓 초록이 된다.
2. `WfGateAndHookPolish.test.ts` §5의 잘못된 `.meta` 경로 7종은 실제 파일을 만들지 않으므로 문자열 경로 정책이 완화되어도 파일 부재로 `hasExactRepoFile`이 `false`를 반환하며 거짓 초록이 된다. 또한 64토큰 상한(65토큰 거부만 존재)과 200자 커밋 메시지 상한(201자 거부만 존재)에 허용 경계 대조군이 빠져 있다.

기준 커밋 `56b05d4`에서 이번 슬라이스(`F183b-1`)가 다루는 3개 테스트 파일의 실측 시간(3회 중앙값)과 `human-gates-agy` 기동 규모는 아래와 같다.

| 대상 테스트 파일 | `F183a` 후 파일 전체 실측 (`workflow` / 전체) | 대상 구간 현재 `human-gates-agy` 기동 | 대상 구간 현재 `makeRepo(git: true)` | 병목·결함 원인 |
|---|---:|---:|---:|---|
| `tests/workflow/AgyHookUxPolish.test.ts` (§4) | 10.71초 / 13.37초 | 77회 | 4회 | `human-gates-agy` 우선순위·Cwd·브랜치·`gbrain-sync` 77회 프로세스 기동 |
| `tests/workflow/WfGateAndHookPolish.test.ts` (§3·§5) | 10.93초 / 13.20초 | 63회 (별도 `runWf` 3회 제외) | 14회 (전체 16회 중 `runWf` 2회 제외) | 환경변수·경로·토큰 검증마다 프로세스 + `.git/HEAD`용 `git init` 반복, 경계 대조군 부재 |
| `tests/workflow/GeminiCoexistenceCore.test.ts` (§4) | 6.42초 / 6.29초 | 31회 | 0회 | 미승인 17건·승인 4건·일반 9건 프로세스 기동, 미승인 17건 `modelName` 누락 거짓 초록 |
| **대상 3개 파일 합계 (`F183b-1`)** | **28.06초 / 32.86초** | **171회** | **18회 (전체 20회)** | `human-gates-agy` 평가 로직과 프로세스 I/O 미분리 |

### 1.2 성공 기준

1. **`human-gates-agy.mjs` DI 분리 및 중첩 전달 경계 완비:** `evaluateHumanGate(payload, deps)` 진입부에서 신뢰된 의존성을 한 번 확정해 0~6단계 모든 하위 검사(`checkLocalFeatureBranch` 2곳 · `isHeadOnFeatureBranch` 2곳 · `hasExactRepoFile` 2곳 · `isSameRealPath` 2곳 · `env` 4곳[`execFileSync('git')` 포함])에 일관 전달한다. 프로덕션 `main()`은 표준 입력 페이로드에서 `deps` · `env`를 받지 않고 `evaluateHumanGate(payload)`를 호출한다.
2. **CLI 동작·보안 불변식 100% 보존:** 실제 `node .agents/hooks/human-gates-agy.mjs` 프로세스 실행 시 표준 입력 파싱 실패(`force_ask`), 0~6단계 차단·확인·자동 승인 우선순위, 허용 위임 시 빈 표준 출력, 종료 코드 0, 실제 `git ls-files` 추적 파일 거부, 위험 환경변수 거부 동작이 기존과 완전히 동일하다.
3. **프로세스·Git 생성 대폭 축소 및 거짓 초록 제거:** 대상 3개 테스트 파일의 `human-gates-agy` 프로세스 기동을 **171회 → 17회(-154회, -90.1%)**로, `makeRepo(git: true)` 호출을 **18회 → 4회(-14회, git 하위 프로세스 ~42회 절감)**로 줄인다. 미승인 17건의 생각 레벨 간섭을 제거해 사람 게이트 고유 사유를 단언하고, 잘못된 `.meta` 문자열 정책 독립 검증, 64토큰(62파일)·200자 커밋 메시지 허용 대조군, 위험 환경변수 실 CLI 거부 스모크, Git 조회 실패(`null` 폴백)와 내부 예외(`force_ask`) 분리 검증을 모두 포함한다.
4. **전체 검사·대기열 정합·실측 기록:** `tsconfig.tests.json`(`.agents/hooks/human-gates-agy.mjs` `@ts-check` 포함) · `biome` · 전체 `vitest` 66개 파일 · `BacklogTwoTier.test.ts`(2,048 B 상한)가 통과하며, 구현 전후 동일 환경 3회 반복 측정 중앙값을 이 문서 §7에 기록한다.

### 1.3 범위 밖 (비목표) 및 `F183b` 3분할 확정

1차 GPT 설계 리뷰(I7) 검토 결과, 훅 4종과 테스트 4개에 링크 실행 검증 도우미(`WfSandbox.ts`)까지 한 PR에 담으면 핵심 변경 파일이 9개, 전체 변경량이 600~900줄을 넘어 작은 PR 기준(핵심 5~8개 파일 또는 코드 변경 300~400줄)을 초과한다. 따라서 `F183b`를 보안 관심사가 독립된 3개 소단위 슬라이스로 분할하고, 이번 슬라이스(`F183b-1`)에서 전체 절감 비중이 가장 큰 `human-gates-agy`부터 닫는다.

| 슬라이스 | 범위 | 핵심 변경 파일 | 후속 인계 필수 조건 (1차 GPT 설계 리뷰 반영) |
|---|---|---|---|
| **`F183b-1` (이번 슬라이스)** | `.agents/hooks/human-gates-agy.mjs` DI 분리 + `WfGateAndHookPolish` (§3·§5) · `AgyHookUxPolish` (§4) · `GeminiCoexistenceCore` (§4) 정리 | **4개** (프로덕션 1 + 테스트 3, ~350~390줄) | `next-up.md` `§0`에 `F183b-2` · `F183b-3` 등록 (`CSO_PATHS` 대상) |
| **`F183b-2` (확정 연속 후속 `§0`)** | `.agents/hooks/gate-scripts-agy.mjs` · `session-check-agy.mjs` 직접 실행 가드·DI 분리 + `WfSandbox.ts` 링크 실행 헬퍼 + `HookBlockAssetMeta` · `GeminiCoexistenceCore` (§1~3·§5) 정리 | **5개** (프로덕션 2 + 도우미 1 + 테스트 2) | **C1:** `isDirectExecution`을 `path.relative` → `realpathSync.native` → `realpathSync` 폴백으로 구현하고 최종 판별 불가 시 편집 잠금이 무음 허용(fail-open)되지 않게 보장, 링크 직접 실행·링크 import·`-e`/`-p`·`EPERM` 검증 포함. **I5:** `GateDenyError` 지연 평가 호출 0회·상태 누락/손상 사유·복수 경로 최초 차단·내부 오류 분리·`expectMetaDenialMessage` 독립 단언 검증. **M1~M3:** `HookBlockAssetMeta` Windows 기준선 92회(Claude 41+Agy 48+Linked 3, POSIX 82회) 정정, `GeminiCoexistenceCore` §1~3 실제 구성(2훅 20 + `.agents/` cwd 2 + alias 1 + rawStdin 1 = 24회) 반영, §5 정상 스모크 `stdout === ''` 직접 단언 |
| **`F183b-3` (확정 연속 후속 `§0`)** | `.agents/hooks/thinking-gate-agy.mjs` 평가·캐시 기록 분리 + `AgyHookUxPolish` (§5) 정리 | **2개** (프로덕션 1 + 테스트 1) | **I1:** `evaluatePreInvocation`은 응답 객체와 보류된 캐시 변경을 분리 반환해 CLI의 `stdout 동기 출력 → dirty 캐시 기록` 순서를 100% 보존하고, `writeCache`의 `crypto.randomBytes(4)`를 `try` 안으로 이동, `tmpDir`는 신뢰된 DI 인자로만 허용(출력 실패 시 캐시 미반영·차단 시 캐시 미접근 검증). **M3:** `GeminiThinkingContextGuard.test.ts`와 중복되는 일반 `PreToolUse` 스모크를 `AgyHookUxPolish` §5에 중복 신설하지 않음 |
| **`F183c` (기존 확정 연속 후속 `§0`)** | 문서 산문 grep 개별 판정, 800줄/40,960 B 초과 대형 **테스트·도우미** 파일 분할, `WorkflowDiet` W8 중복 E2E 축소, 15초 재측정 및 `F130` 판정 | `F183b-3` 후 산정 | **M4:** `thinking-gate-agy.mjs` 프로덕션 파일 분할은 `F183c` 확정 범위에서 제외하고 별도 후속 검토 후보로 분리 |

이번 슬라이스(`F183b-1`)에서는 아래 작업을 **수행하지 않는다**.

- `gate-scripts-agy.mjs` · `session-check-agy.mjs` · `thinking-gate-agy.mjs` · `.claude/hooks/gate-scripts.mjs` · `shell-parser-agy.mjs` · `WfSandbox.ts` 수정 (`F183b-2` · `F183b-3` 담당 또는 불필요).
- `HookBlockAssetMeta.test.ts` · `AgyHookUxPolish.test.ts` (§1~3 · §5~7) · `GeminiCoexistenceCore.test.ts` (§1~3 · §5~6) · `WfGateAndHookPolish.test.ts` (§1~2 · §4) 수정.
- `AgyChatHumanGates.test.ts` · `GeminiThinkingContextGuard.test.ts` · `BacklogTwoTier.test.ts` · `WfAgyHookPrPolishA.test.ts` 수정.

---

## 2. 대안 비교 및 핵심 설계 결정

### 2.1 `human-gates-agy.mjs` 분리 방식 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. `human-gates-agy.mjs` 내부에 순수 검사 함수 + `evaluateHumanGate(payload, deps)` 추가, `main()`은 얇은 CLI 래퍼로 유지** | 파일 수 증가 없음(보안 경계 1개 파일 집중 리뷰), 기존 re-export 6개·`hooks.json` 경로 무변경, `deps` 생략 시 프로덕션 기본 구현이 그대로 실행됨 | 파일 길이가 약 737줄에서 약 820줄로 소폭 늘어 경고선(800줄)에 걸림(응집된 단일 훅 경계 예외 허용, 필요 시 별도 후속에서 검토) | **채택** |
| **B. `human-gates-agy.mjs`를 `human-gates-core.mjs` + `human-gates-cli.mjs`로 분할** | CLI 래퍼와 평가 로직이 물리적으로 분리됨 | 이번 슬라이스에서 보안 경계 파일이 늘어나고 기존 import·문서 참조 검사가 연쇄 변경됨 | 기각 |
| **C. 훅 4종과 테스트 4개를 분할 없이 단일 PR로 진행** | 한 번의 PR로 4개 훅 정리 완료 | 핵심 파일 9개, 전체 변경량 600~900줄로 작은 PR 상한을 크게 넘고, `isDirectExecution` · 캐시 순서 · Git 보안 등 서로 다른 보안 리스크가 한 리뷰에 뒤섞임 | 기각 (1차 GPT 리뷰 I7 수용) |

### 2.2 보안·신뢰 경계 및 DI 불변식 4가지

1. **진입부 단일 의존성 확정 (`resolveDeps`):** `evaluateHumanGate(payload, deps = {})` 진입 시 `env` · `readPhaseState` · `checkLocalFeatureBranch` · `isHeadOnFeatureBranch` · `areAllPathsUntrackedInGit` · `hasExactRepoFile` · `isSameRealPath` · `hasMatchingEffectiveCwd`를 한 번 확정하고, 모든 중첩 검사 호출에 같은 객체를 내려보낸다. `main()`은 `readStdin()`으로 받은 `payload`에서 어떤 의존성 키도 읽지 않고 `evaluateHumanGate(payload)`만 호출한다.
2. **호스트 환경변수 격리 및 실제 Git 조회 환경 전달:** 프로덕션 기본값은 `deps.env ?? process.env`이며, 기본 `areAllPathsUntrackedInGit(root, relPaths, env)`도 `execFileSync('git', ['ls-files', '--', ...relPaths], { cwd: root, env, ... })`에 같은 `env`를 전달해 호스트 환경 상속 불일치를 막는다. 단위 테스트는 항상 명시적 `env` 객체(예: `env: {}` 또는 시험 대상 변수만 포함한 객체)를 전달하고, 실제 프로세스 정상 대조군 스모크에서는 `envOverride: { GH_REPO: undefined, CLAUDE_PROJECT_DIR: undefined }`로 호스트 잔여 변수를 제거한다. 또한 프로덕션 기본 `env`가 실수로 비워지는 회귀를 잡기 위해 위험 환경변수(`GIT_ASKPASS`)에 대한 **실제 CLI 거부 스모크 1건**을 반드시 유지한다.
3. **Git 조회 실패(`false` → `null` 폴백)와 내부 예외(`force_ask`) 구분:** `areAllPathsUntrackedInGit`이 실행 실패·타임아웃·추적 파일 존재로 `false`를 반환하면 `matchPostApprovalGitCommand`가 `false`를 돌려줘 `evaluateHumanGate`가 `null`(빈 stdout 기본 정책 위임)을 반환한다. 반대로 의존성이 예기치 않은 예외를 던지는 내부 오류는 `evaluateHumanGate` 최상위 `try/catch`가 잡아 `{ decision: 'force_ask', reason: '훅 처리 중 예기치 않은 오류가 발생해 사람 확인을 요청합니다.' }`로 안전 폴백한다. 두 계약을 별도 테스트로 구분 검증한다.
4. **문자열 경로 정책과 파일시스템 실존 검사의 독립 분리:** 경로 토큰의 문법·예약 장치명·금지 문자 검증(`isValidRepoPathToken`)과 신규 `.meta` 허용 경로 정책(`isAllowedAssetMetaPath`)을 순수 함수로 분리해 `hasExactRepoFile`과 `matchPostApprovalGitCommand`가 재사용하게 한다. 테스트에서는 문자열 정책 자체를 파일 존재 여부와 무관하게 검증하고, 실 파일시스템 검사(대소문자 변조 · 하드 링크 `nlink > 1` · 심볼릭 링크/junction)는 `git: false` 임시 폴더에서 실제 파일·링크를 생성해 모킹 없이 검증한다.

---

## 3. 상세 구현 설계

### 3.1 `.agents/hooks/human-gates-agy.mjs` — `evaluateHumanGate` 및 보안 검사 순수·DI 진입점 분리

> **쉬운 풀이:** 사람 게이트 훅의 0~6단계 우선순위 판단과 위험 환경변수·작업 폴더·허용 경로 검사를 프로세스 실행 없이 직접 호출할 수 있게 분리한다. 훅이 CLI로 실행될 때는 기존과 똑같이 표준 입력과 호스트 환경·실제 파일시스템·실제 `git ls-files`를 그대로 사용한다.

대상 파일: [`.agents/hooks/human-gates-agy.mjs`](../../../.agents/hooks/human-gates-agy.mjs) (현재 737줄 → 약 820줄, 기존 re-export 6개와 `isDirectExecution` 유지)

- **JSDoc 타입 정의 추가 (`// @ts-check` + `tsconfig.tests.json` `strict: true` 통과):**
  - `HumanGateDecision`: `{ decision: 'deny' | 'force_ask'; reason: string } | { decision: 'auto_approve' }`
  - `RealPathDeps`: `{ realpathSync?: (p: string) => string; platform?: NodeJS.Platform }`
  - `HumanGateDeps`:
    - `env?: NodeJS.ProcessEnv`
    - `readPhaseState?: (root: string) => PhaseState`
    - `checkLocalFeatureBranch?: (root: string, slug: string) => 'absent' | 'exists' | 'uncertain'`
    - `isHeadOnFeatureBranch?: (root: string, feature: string | null) => boolean`
    - `areAllPathsUntrackedInGit?: (root: string, relPaths: readonly string[], env?: NodeJS.ProcessEnv) => boolean`
    - `hasExactRepoFile?: (root: string, token: string | undefined, opts?: { allowLeadingDotSlash?: boolean }) => boolean`
    - `isSameRealPath?: (a: string, b: string) => boolean`
    - `hasMatchingEffectiveCwd?: (payload: Record<string, unknown>, root: string) => boolean`
    - `realpathSync?: (p: string) => string`
    - `platform?: NodeJS.Platform`
- **신규 export 6종:**
  1. `export function isValidRepoPathToken(token, opts = {})`: `hasExactRepoFile` 상단의 순수 경로 토큰 문법 검사(빈 문자열·`-` 시작·`FORBIDDEN_PATH_CHARS_RE`·`.`/`..`·끝 점/공백·`WINDOWS_RESERVED_NAME_RE`)를 추출해 반환. `hasExactRepoFile`은 이 함수를 먼저 호출한 뒤 `lstatSync` · `nlink === 1` · `realpathSync.native` 대소문자 일치를 검사한다.
  2. `export function isAllowedAssetMetaPath(relPath)`: `ASSET_META_PATH_RE.test(relPath) && isValidRepoPathToken(relPath)`를 반환하는 순수 함수. `matchPostApprovalGitCommand`의 `user-verification` `.meta` 경로 판정에 사용한다.
  3. `export function isAllowedPrReadyDocPath(relPath, feature)`: 이미 순수한 기존 함수를 그대로 export.
  4. `export function hasUnsafeGitEnv(env = process.env)`: `process.env` 직접 참조를 매개변수 `env`로 전환한 순수 함수.
  5. `export function hasMatchingEffectiveCwd(payload, root, deps = {})`: 내부 `isSameRealPath(a, b, deps)`에 선택적 `realpathSync` · `platform`을 전달한다(기본 `fs.realpathSync.native` · `process.platform`).
  6. `export function evaluateHumanGate(payload, deps = {})`:
     - 반환 타입: `HumanGateDecision | null` (`null`은 빈 stdout 기본 정책 위임).
     - `payload`가 비객체·`null`·배열이면 `{ decision: 'force_ask', reason: '훅 입력 형식을 확인할 수 없어 사람 확인을 요청합니다.' }` 반환.
     - 진입부에서 `resolvedDeps`를 1회 생성한다. `isSameRealPath`가 주입되지 않았으면 `(a, b) => isSameRealPath(a, b, { realpathSync: deps.realpathSync, platform: deps.platform })`를 구성하고, `hasMatchingEffectiveCwd`가 주입되지 않았으면 같은 `isSameRealPath`를 쓰는 기본 함수를 사용한다.
     - 중첩 전달 경로 5곳을 빠짐없이 `resolvedDeps`로 연결한다:
       - `checkLocalFeatureBranch`: `evaluateHumanGate` 5단계 및 `matchAutoAllowCommand` 1번 분기(사람 게이트 `start`).
       - `isHeadOnFeatureBranch`: `matchPostApprovalGitCommand` 및 `matchAutoAllowCommand` 2a번 분기(`gh pr ready`).
       - `hasExactRepoFile`: `hasExactRepoScript` 및 `matchPostApprovalGitCommand` `git add` 경로 검증.
       - `isSameRealPath`: `hasMatchingEffectiveCwd` 및 `matchAutoAllowCommand` 1번 분기 `CLAUDE_PROJECT_DIR` 실경로 비교.
       - `env`: `hasUnsafeGitEnv(env)`, `env.CLAUDE_PROJECT_DIR`, `env.GH_REPO`, 기본 `areAllPathsUntrackedInGit(root, relPaths, env)`의 `execFileSync` 옵션 `env`.
     - 내부 전체를 `try { ... } catch { return { decision: 'force_ask', reason: '훅 처리 중 예기치 않은 오류가 발생해 사람 확인을 요청합니다.' }; }`로 감싸 `main()`의 기존 fail-closed(`force_ask`) 계약을 평가 함수에서도 동일하게 보장한다.
     - 기존 0~6단계 우선순위를 순서 변경 없이 그대로 실행한다.
- **`main()` 래퍼:** `readStdin()` → `JSON.parse(raw)`(파싱 실패 시 기존 `'훅 입력 파싱에 실패해 사람 확인을 요청합니다.'`로 `forceAsk`) → `evaluateHumanGate(payload)`(외부 `deps` 미전달) → 결과 non-null이면 `fs.writeSync(1, JSON.stringify(result))` → `process.exit(0)`.

### 3.2 대상 테스트 3개 파일 전환 및 거짓 초록 수정

> **쉬운 풀이:** 세 테스트 파일에서 `human-gates-agy` 프로세스를 171번 띄우던 조합 검증을 방금 분리한 `evaluateHumanGate`와 순수 검사 함수 직접 호출로 옮기고, 17건의 대표 프로세스 스모크만 남긴다. 옮기는 과정에서 기존 미승인 17건의 생각 레벨 간섭과 `.meta` 경로·토큰·커밋 메시지 경계의 대조군 누락도 함께 바로잡는다.

#### 1) `tests/workflow/WfGateAndHookPolish.test.ts` (§3·§5: 훅 프로세스 63회 → 8회, `git: true` 14회 → 3회)

- **§1~2 (L86~256) · §4 (L329~357):** 변경 없음(`runWf` 3회, `git: true` 2회 유지).
- **§3 `불변 거부 경계` (12회 → 1회, `git: true` 3회 → 1회):**
  - `pr-ready` `gh pr merge` `force_ask`, 비허용 `git` 9종(같은 `deps`에서 정상 `git push origin feat/demo`가 `auto_approve`임을 대조군으로 단언), `implementation` 단계 `git push`를 `evaluateHumanGate` 단위로 전환한다.
  - `main` 브랜치 불일치(`git: true` + `checkout: 'main'` + `phase: 'pr-ready'` 복원)는 실제 `runAgyHumanGateHook` 스모크 **1회**로 유지한다.
- **§5 `PR승인 이후 한정 git 자동 승인 및 보안 경계` (51회 → 7회, `git: true` 11회 → 2회):**
  - **실 `git` + 실 프로세스 E2E 스모크 (2개 `git: true` 저장소, 총 7회 — 모든 정상 스모크에 `envOverride: { GH_REPO: undefined, CLAUDE_PROJECT_DIR: undefined }` 적용):**
    1. `pr-ready` 실제 저장소(`git: true`, `feature: 'wf-gate-and-hook-polish'`): 현재 슬라이스 세션 문서 + 백로그 5종 `git add` → `auto_approve` (**1회**), `git commit -m` → `auto_approve` (**1회**), `git push origin feat/wf-gate-and-hook-polish` → `auto_approve` (**1회**).
    2. 같은 `pr-ready` 저장소 + `envOverride: { GIT_ASKPASS: '/tmp/askpass.sh', GH_REPO: undefined, CLAUDE_PROJECT_DIR: undefined }`: `git push origin feat/wf-gate-and-hook-polish` → `status === 0` + 빈 stdout (**1회**, I3 위험 환경변수 실 CLI 거부 스모크).
    3. `user-verification` + `PR승인` 실제 `git ls-files` 저장소(`git: true`, `feature: 'demo'`, 기존 추적 `Existing.ts.meta` 수정 + 신규 미추적 `NewLogic.ts.meta` 생성): 신규 미추적 `.meta` `git add` → `auto_approve` (**1회**), 기존 추적 `.meta` 단독 거부 (**1회**), 신규+기존 추적 `.meta` 혼합 거부 (**1회**).
  - **단위 매트릭스 (`evaluateHumanGate` · `hasUnsafeGitEnv` · `hasMatchingEffectiveCwd` · `isAllowedPrReadyDocPath` · `isAllowedAssetMetaPath` · `isValidRepoPathToken`, 모두 `env` 명시):**
    - `user-verification` `PR승인` `git commit -m` · `git push` 허용 및 미승인 `확인 중` 거부.
    - `git ls-files` 실패·타임아웃 계약: `areAllPathsUntrackedInGit: () => false` 시 `null`(빈 stdout 폴백) 반환, `areAllPathsUntrackedInGit` 내부 예외 발생 시 `{ decision: 'force_ask', ... }` 반환을 각각 검증.
    - 짧은 슬러그 오매칭(허용 3종 + 거부 6종): `isAllowedPrReadyDocPath` 순수 검증 + `git: false` 실 파일 생성 `evaluateHumanGate` 검증.
    - 잘못된 `.meta` 경로 7종(I4-①): `isAllowedAssetMetaPath` 순수 검증(정상 `'game/assets/scripts/NewLogic.ts.meta'` 허용 대조군 포함) + `evaluateHumanGate`에서 `hasExactRepoFile: () => true` 주입 상태에서도 거부됨을 독립 검증해 파일 부재 거짓 초록을 차단.
    - 대소문자 변조(정상 `Hero.ts.meta` 대조군 포함) · 하드 링크(`nlink > 1`) · 디렉터리 심볼릭 링크/junction: `git: false` 임시 폴더에서 실제 파일·하드 링크·junction을 만들어 실제 `hasExactRepoFile` 실행을 모킹 없이 검증.
    - 64토큰 상한 및 커밋 메시지 상한(I4-②): `git: false` 임시 폴더에 63개 파일 실 생성 후 **62파일(64토큰) `auto_approve` 대조군**과 **63파일(65토큰) `null` 거부**를 함께 검증, 커밋 메시지 **200자 `auto_approve` 대조군**과 **201자·`'   '`·`'--'` `null` 거부**를 함께 검증.
    - `hasUnsafeGitEnv` 12종 위험 키 거부 + 무해 메타(`GIT_AUTHOR_NAME`, `GIT_PAGER=cat`) 허용 전수 + `evaluateHumanGate` 연동 대조군 2건.
    - `hasMatchingEffectiveCwd` 불일치·누락·충돌 4종 + 정상 대조군 1건.
    - 실제 플랫폼 셸 프로브(L653) 1회 유지.

#### 2) `tests/workflow/AgyHookUxPolish.test.ts` (§4: 훅 프로세스 77회 → 5회, `git: true` 4회 → 1회)

- **§1~3 · §5~7:** 이번 슬라이스에서 수정하지 않음(`§5`는 `F183b-3` 담당).
- **§4 `human-gates-agy.mjs` 단위 매트릭스 (`evaluateHumanGate`, `env` 명시):**
  - 출발 phase·단독 승인·레벨 충족 단독 명령 9종(`pnpm wf` · `node .claude/workflow.mjs` · `node ./.claude/workflow.mjs`), `missing` 상태 `wf start`, `stubClaudeScripts: false` 폴백, 목표 레벨 미달·미확인 7종 전수 보존.
  - `wf start` 비허용 상태 3종(손상·미등록·진행 중), 기존 loose ref(`.git/refs/heads/feat/demo` 실 파일) · `packed-refs` 실 파일 · linked worktree(`.git` 파일) · 진행 중 + 레벨 미달 `deny` 우선 · 비단독 체이닝 4종을 `git: false` 임시 폴더 실 파일로 전수 검증(`checkLocalFeatureBranch` 실 파일시스템 코드 실행).
  - 상대/빈/비문자열 `Cwd`, `CLAUDE_PROJECT_DIR`(절대·상대 `..`), 외부 junction `.claude/lib/gbrain-sync.mjs`, 타 작업트리, 비단독 명령 4종 전수 검증(`hasMatchingEffectiveCwd` · `hasExactRepoScript` 실 파일시스템 코드 실행).
  - `pr-ready` `gh pr ready` 허용/거부 6종(타 브랜치 `.git/HEAD` 실 파일 포함) · `gh pr merge` 3종 · 체이닝 `deny` 우선 2종 · 비-`pr-ready` `deny` · 미등록 phase 원문 정화(`secret-leak` 비노출) 전수 검증.
  - `pr-ready` · `done` `gbrain-sync` 허용 8건 · 거부 10건 · fixture 부재 · `implementation` 단계 전수 검증.
- **§4 대표 프로세스 E2E 스모크 (`runAgyHumanGateHook`, 5회, `git: true` 1회):**
  1. `planning` + `기획승인` + `High` + `commandCwd: '.'` + `execCwd: agentsDir` + `envOverride: { CLAUDE_PROJECT_DIR: undefined }` → `auto_approve` (`.agents/` 작업 디렉터리 배선 검증)
  2. `planning` + `기획승인` + `Medium` → `deny` (목표 레벨 미달 차단 배선)
  3. `pr-ready` + `git: true`(`feature: 'my-ux'`) + `gh pr ready` + `envOverride: { GH_REPO: undefined, CLAUDE_PROJECT_DIR: undefined }` → `auto_approve` (실제 git 저장소 `.git/HEAD` 통과 E2E)
  4. 같은 `git: true` 저장소 + `gh pr merge --squash --subject "feat: 제목"` → `force_ask` (`force_ask` 직렬화 E2E)
  5. 같은 `git: true` 저장소 + `gh pr ready 113` → `status === 0` + 빈 stdout (폴백 E2E)

#### 3) `tests/workflow/GeminiCoexistenceCore.test.ts` (§4: 훅 프로세스 31회 → 4회)

- **§1~3 · §5~6:** 이번 슬라이스에서 수정하지 않음(`§1~3`·`§5`는 `F183b-2` 담당).
- **§4 `human-gates-agy.mjs` 단위 매트릭스 (`evaluateHumanGate`, `env: {}` 명시) 및 I2 거짓 초록 수정:**
  - **미승인 사람 승인 명령 17종:** 모든 케이스에 `modelName: 'gemini-4-neon-xhigh'`를 명시해 생각 레벨 차단을 배제한 상태에서, `decision === 'deny'`와 해당 명령의 사람 게이트 고유 키워드 사유(`GATE_RULES[gateCmd].denyReason` 일치, `'최소 생각 레벨'` 미포함)를 단언한다.
  - **미승인 + 레벨 미달 동시 성립 우선순위 1건:** `modelName: 'gemini-4-neon-medium'` + 미승인 `pnpm wf approve-plan`에서 3순위 생각 레벨 사유가 아니라 1순위 사람 게이트 고유 사유가 반환됨을 단언한다.
  - **올바른 출발 phase + 단독 승인 + 레벨 충족 4종:** `auto_approve` 단언.
  - **일반 명령 9종:** `modelName: 'gemini-4-neon-high'`에서 `null`(빈 stdout 통과) 단언.
- **§4 대표 프로세스 E2E 스모크 (`runAgyHumanGateHook`, 4회):**
  1. 미승인 `pnpm wf approve-pr` + `modelName: 'gemini-4-neon-xhigh'` → `status === 0`, `decision: 'deny'`, `'PR승인'` 사유 포함 (I2 동일 격리 적용)
  2. 승인 `planning` + `기획승인` + `High` + `pnpm wf approve-plan` + `envOverride: { CLAUDE_PROJECT_DIR: undefined }` → `status === 0`, `decision: 'auto_approve'`
  3. 깨진 stdin `'{broken'` → `status === 0`, `decision: 'force_ask'`
  4. 일반 명령 `git status` + `modelName: 'gemini-4-neon-high'` → `status === 0`, 빈 stdout `''`

### 3.3 `qa-setup` RED 전략 및 정적 타입 검사 보강 (I6 대응)

- **RED 대상 파일:** 기존 소유 테스트 파일인 [`tests/workflow/WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts).
- **동작 계약 기반 RED:** `human-gates-agy.mjs`는 이미 `isDirectExecution()` 가드가 있어 모듈 불러오기 오류 없이 로드된다. `qa-setup`에서 네임스페이스 임포트(`import * as humanGatesModule from '../../.agents/hooks/human-gates-agy.mjs'`)를 `Record<string, unknown>`으로 안전 조회해, 단순 함수 존재가 아니라 **구체적인 보안·DI 동작 계약**(위험 환경변수 판별 `hasUnsafeGitEnv`, 잘못된 `.meta` 문자열 차단 `isAllowedAssetMetaPath`, `evaluateHumanGate`의 `env`/`isHeadOnFeatureBranch` 주입 `auto_approve` vs `GIT_ASKPASS` 거부 `null`)을 검증하는 테스트를 추가한다.
- **실패 원인 직접 확인:** `pnpm wf ready-impl tests/workflow/WfGateAndHookPolish.test.ts` 실행 시 모듈 로딩·문법 오류가 아니라 미구현 계약 AssertionError로 실패하는지 출력을 직접 확인한 뒤 `implementation`으로 전이한다.
- **구현 후 정적 타입 정리:** `implementation`에서 `human-gates-agy.mjs`의 6개 함수를 export한 즉시 네임스페이스 임포트와 `Record<string, unknown>` 단언을 제거하고 정적 named import(`import { evaluateHumanGate, hasMatchingEffectiveCwd, hasUnsafeGitEnv, isAllowedAssetMetaPath, isAllowedPrReadyDocPath, isValidRepoPathToken } from '../../.agents/hooks/human-gates-agy.mjs'`)로 전환한다. 반환 객체는 `result?.decision`·`'reason' in result` 등 표준 타입 내로잉으로 접근하며, `as any`나 타입 억제 주석 없이 `tsc -p tsconfig.tests.json --noEmit` 통과를 보장한다.

### 3.4 활성 대기열(`next-up.md`) 3분할 반영

- `implementation` 단계에서 [`docs/development/next-up.md`](../next-up.md) `§0. 연속 후속`의 기존 `F183b` 행을 확정 후속 2행으로 교체하고 `F183c`의 선행을 `F183b-3`으로 갱신한다(`BacklogTwoTier.test.ts` 2,048 B 예산 확인: 현재 1,486 B → 예상 ~1,610 B ≤ 2,048 B, 중복 0건):
  - `F183b-2` | `열림` | `F183b-1` | `gate-scripts-agy·session-check-agy 가드·DI 분리` | `isDirectExecution` 폴백·fail-closed + `GateDenyError` 지연 평가 + `WfSandbox` 링크 실행 + `HookBlockAssetMeta`·`GeminiCoexistenceCore` 정리 (`high` 권장)
  - `F183b-3` | `열림` | `F183b-2` | `thinking-gate-agy 평가·캐시 분리 및 E2E 정리` | `evaluatePreInvocation` 출력→캐시 순서 보존·`tmpDir` DI + `AgyHookUxPolish` §5 정리 (`high` 권장)
- `pr-ready` 상태 확정 시: 이 계획 문서 상태를 `완료`로 변경하고, [`backlog-implement-archive.md`](../backlog-implement-archive.md) 상단에 `F183b-1` 완료 1줄을 추가한다.

---

## 4. 변경 파일 목록 및 규모 점검

| 구분 | 파일 경로 | 변경 유형 | 변경 내용 요약 |
|---|---|---|---|
| 프로덕션 훅 | `.agents/hooks/human-gates-agy.mjs` | 수정 | `isValidRepoPathToken` · `isAllowedAssetMetaPath` · `isAllowedPrReadyDocPath` · `hasUnsafeGitEnv` · `hasMatchingEffectiveCwd` · `evaluateHumanGate` export 및 단일 `resolvedDeps` 전달 (~85줄, `CSO_PATHS`) |
| 테스트 (1 · RED 소유) | `tests/workflow/WfGateAndHookPolish.test.ts` | 수정 | `qa-setup` RED 추가 + §3·§5 `human-gates-agy` 63회 → 8회, `git: true` 14회 → 3회 + 64토큰/200자 대조군·`.meta` 문자열 독립 검증·`GIT_ASKPASS` 실 CLI 스모크·Git 조회 실패/예외 분리 (~140줄) |
| 테스트 (2) | `tests/workflow/AgyHookUxPolish.test.ts` | 수정 | §4 `human-gates-agy` 77회 → 5회, `git: true` 4회 → 1회 (정책·Cwd·브랜치·`gbrain-sync` 단위화 + 대표 스모크 5회) (~110줄) |
| 테스트 (3) | `tests/workflow/GeminiCoexistenceCore.test.ts` | 수정 | §4 `human-gates-agy` 31회 → 4회 + 미승인 17건 `xhigh` 격리·고유 사유 단언·우선순위 1건 추가 (~45줄) |
| 대기열·세션 | `docs/development/next-up.md` | 수정 | `§0`에 `F183b-2` · `F183b-3` 분할 반영 |
| 대기열·세션 | `docs/development/sessions/2026-12-24-f183b-agy-hook-di-and-e2e-plan.md` | 신규 | 이 계획 문서 |
| `pr-ready` 상태 확정 | `docs/development/backlog-implement-archive.md` | 수정(`pr-ready`) | `PR승인` 이후 `F183b-1` 완료 1줄 추가 |

핵심 변경 파일은 **4개(프로덕션 훅 1개 + 테스트 3개)**, 총 실질 코드 변경량은 **약 380줄**로 작은 PR 기준(핵심 5~8개 파일, 300~400줄)을 충족한다.

---

## 5. 검증 체크리스트

`game/**` 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-qa "human-gates-agy DI 분리 및 워크플로 테스트 정리 전용(game/** 변경 없음)"`으로 QA 문서를 생략하고, 아래 항목을 검증 단계에서 확인한다.

1. [ ] `qa-setup` RED 확인: `WfGateAndHookPolish.test.ts`에 `human-gates-agy.mjs` DI 동작 계약 RED 테스트를 추가한 뒤 `pnpm wf ready-impl tests/workflow/WfGateAndHookPolish.test.ts`가 모듈 로딩 오류 없이 의도된 미구현 RED로 `implementation`에 전이한다.
2. [ ] `human-gates-agy.mjs` 중첩 DI 전달 및 신뢰 경계 확인: `checkLocalFeatureBranch` 2곳 · `isHeadOnFeatureBranch` 2곳 · `hasExactRepoFile` 2곳 · `isSameRealPath` 2곳 · `env` 4곳(`execFileSync` 포함)이 모두 진입부 `resolvedDeps`를 경유하며, `main()`은 `payload`에서 `deps`/`env`를 읽지 않는다.
3. [ ] 거짓 초록 방지 및 보안 경계 점검:
   - `GeminiCoexistenceCore.test.ts` §4 미승인 17건 및 대표 CLI 스모크가 모두 `modelName: 'gemini-4-neon-xhigh'`에서 사람 게이트 고유 사유를 단언하고, 미승인+레벨 미달 동시 성립 시 사람 게이트 1순위 사유를 확인한다.
   - `WfGateAndHookPolish.test.ts` §5가 잘못된 `.meta` 7종의 문자열 정책 독립 검증(`hasExactRepoFile: () => true` 포함), 62파일(64토큰)·200자 커밋 메시지 허용 대조군, `areAllPathsUntrackedInGit` `false`(`null` 폴백) vs 예외(`force_ask`) 분리, 위험 환경변수(`GIT_ASKPASS`) 실 CLI 거부 스모크, 실제 `git ls-files` 3종 스모크를 모두 통과한다.
   - 모든 정상 승인 CLI 스모크가 `GH_REPO: undefined` · `CLAUDE_PROJECT_DIR: undefined`로 호스트 환경을 격리한다.
4. [ ] 성능 실측: 변경 후 동일 환경(Windows)에서 `tests/workflow/`와 전체 `vitest`(66개 파일)를 3회 반복 측정해 중앙값을 아래 §7에 기록한다.
5. [ ] 문서·대기열 불변식 확인: `BacklogTwoTier.test.ts`(`next-up.md` ≤ 2,048 B, `§1` ≤ 7행, 중복 0건), `DocsReferences.test.ts`, `pnpm wf check-links` 통과.
6. [ ] `pnpm wf start-verification` 통과(`biome` · `tsc`[`tsconfig.tests.json` 포함, `as any`·억제 주석 없음] · `vitest` 전체 66개 파일 통과 및 `verification` 진입) 및 `pnpm wf status` 적용 판정(`cso: 선택(요청 시 · .agents/hooks/human-gates-agy.mjs)`, `qa: 해당 없음`) 확인.
7. [ ] `verification` 진입 후 정본 무변경 사유를 `pnpm wf canon-skip`으로 기록한다.
8. [ ] 독립 코드 리뷰 수행(`gpt` 확정 시 `codex exec`), 결과 문서(`docs/qa/f183b-agy-hook-di-and-e2e-review-issues.md`) 기록, `pnpm wf pass review` 통과. (보안 점검 `/gstack-cso`는 사용자 요청 시 실행.)

---

## 6. 독립 설계 리뷰(GPT) 반영 내역 및 코드 리뷰어 선택

- **1차 독립 설계 리뷰 완료 (`gpt-6.3-astra`, `high`, 2026-12-24, 판정: 수정 후 승인 권고 → 전 항목 반영):**
  - **C1 (Critical):** `gate-scripts-agy` · `session-check-agy`의 `isDirectExecution` 복사 시 `realpathSync.native` `EPERM` 실패로 편집 잠금이 무음 통과(fail-open)할 수 있는 결함과 `WfSandbox.ts` 링크 실행 검증 공백을 지적받아, 해당 작업을 독립 보안 슬라이스 `F183b-2`로 분리하고 `path.relative` → `realpathSync.native` → `realpathSync` 2단 폴백 + 최종 실패 시 fail-closed + 링크 직접 실행 헬퍼 검증을 필수 조건으로 확정했다.
  - **I1 (Important):** `thinking-gate-agy`에서 `writeCache`를 `stdout` 출력 앞으로 옮기면 출력 실패 시 미출력 배너가 캐시에 기록되는 회귀와 `crypto.randomBytes(4)`가 `try` 바깥에 있는 문제를 지적받아, `F183b-3`에서 응답과 보류된 캐시 변경을 분리해 `stdout 출력 → dirty 캐시 기록` 순서를 보존하고 `crypto.randomBytes(4)`를 `try` 안으로 이동하는 필수 조건으로 확정했다.
  - **I2 (Important):** `GeminiCoexistenceCore.test.ts` §4 미승인 17건이 `modelName` 생략으로 인해 생각 레벨 검사에 17/17 가려지던 기존 거짓 초록 결함을 지적받아, 17건과 대표 CLI 스모크 모두에 `modelName: 'gemini-4-neon-xhigh'`와 사람 게이트 고유 사유 단언을 추가하고 미승인+레벨 미달 1순위 우선순위 케이스를 신설했다.
  - **I3 (Important):** `human-gates-agy`의 중첩 호출 5곳(`checkLocalFeatureBranch` 2 · `isHeadOnFeatureBranch` 2 · `hasExactRepoFile` 2 · `isSameRealPath` 2 · `env` 4[`execFileSync` 포함]) DI 누락 위험, CLI 정상 스모크의 `GH_REPO`/`CLAUDE_PROJECT_DIR` 잔여 오염, 위험 환경변수 실 CLI 스모크 누락을 지적받아 진입부 단일 `resolvedDeps` 전달·정상 스모크 환경 제거·`GIT_ASKPASS` 실 CLI 거부 스모크 1건 보존을 모두 반영했다.
  - **I4 (Important):** 잘못된 `.meta` 7종의 파일 부재 거짓 초록, 64토큰(62파일)·200자 커밋 메시지 허용 대조군 누락, Git 조회 실패(`null` 폴백) vs 내부 예외(`force_ask`) 혼동을 지적받아 `isValidRepoPathToken`·`isAllowedAssetMetaPath` 순수 분리·독립 검증, 허용 경계 대조군 추가, 실패/예외 분리 검증을 반영했다.
  - **I5 (Important):** `GateDenyError` 지연 평가 검증 공백을 지적받아 `F183b-2` 필수 검증 표(`readPhase` 0회 호출 · 상태 누락/손상 사유 · 복수 경로 최초 차단 · 내부 오류 분리 · `expectMetaDenialMessage` 독립 단언)로 명시했다.
  - **I6 (Important):** `qa-setup` RED에서 단순 존재 확인이 아니라 동작 계약을 검증하고, 구현 후 정적 named import 및 표준 타입 내로잉으로 `TS2339` 없이 `tsconfig.tests.json`을 통과하도록 보강했다.
  - **I7 (Important):** 테스트 변경량과 `WfSandbox.ts`까지 포함하면 핵심 9개 파일·600~900줄로 작은 PR 상한을 초과함을 지적받아 `F183b-1`(4파일, ~380줄) · `F183b-2`(5파일) · `F183b-3`(2파일) 3분할을 채택했다.
  - **M1~M4 (Minor):** `HookBlockAssetMeta` Windows 기준선 92회 정정(M1), `GeminiCoexistenceCore` §1~3 실제 24회 구성 반영(M2), `GeminiThinkingContextGuard`와 중복 스모크 방지 및 `session-check-agy` 정상 스모크 `stdout === ''` 직접 단언(M3), `thinking-gate-agy.mjs` 프로덕션 파일 분할을 `F183c` 확정 범위에서 제외(M4)를 모두 반영했다.
- **독립 코드 리뷰어 권장:** **`gpt`** (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`) — 프로덕션 보안 경계 파일(`.agents/hooks/human-gates-agy.mjs`)의 DI 전달 완전성, `git ls-files`·환경변수·실경로 경계, 거짓 초록 해소 정합성을 교차 모델로 검증한다.

---

## 7. 구현 후 성능 실측 결과 (2026-12-24, Windows)

동일 환경(Windows)에서 `tests/workflow`와 전체 `vitest`(66개 파일)를 3회 반복 측정(`--reporter=dot`)하고, 대상 3개 파일은 개별 1회(`default` 리포터) 측정했다.

### 7.1 반복 측정 중앙값

| 범위 | 1회 | 2회 | 3회 | 중앙값 |
|---|---:|---:|---:|---:|
| `tests/workflow` (19 files, 1,093 tests) | 20.00s (`tests 112.13s`) | 19.41s (`tests 108.83s`) | 19.64s (`tests 109.77s`) | **19.64s** (`tests 109.77s`) |
| 전체 `vitest` (66 files, 2,209 tests) | 24.30s (`tests 132.63s`) | 23.17s (`tests 127.91s`) | 23.32s (`tests 128.12s`) | **23.32s** (`tests 128.12s`) |

### 7.2 대상 3개 파일 개별 시간 (`56b05d4` 기준선 대비)

| 대상 테스트 파일 | `F183a` 후 기준선 (`workflow` / 전체) | `F183b-1` 후 실측 | 절감 | 남은 주요 구간 |
|---|---:|---:|---:|---|
| `tests/workflow/WfGateAndHookPolish.test.ts` | 10.93s / 13.20s | **2.95s** | **-7.98s (-73.0%)** | `workflow.mjs` E2E 2건(1.26s) + 실 git 스모크 2건(0.90s) |
| `tests/workflow/AgyHookUxPolish.test.ts` | 10.71s / 13.37s | **3.10s** | **-7.61s (-71.1%)** | §5 `thinking-gate-agy` E2E (`F183b-3` 대상) |
| `tests/workflow/GeminiCoexistenceCore.test.ts` | 6.42s / 6.29s | **2.34s** | **-4.08s (-63.6%)** | §1~3 2훅 동치 스모크 (`F183b-2` 대상) |
| **대상 3개 파일 합계** | **28.06s / 32.86s** | **8.38s** (3파일 병렬 벽시계 **3.66s**) | **-19.68s (-70.1%)** | — |

### 7.3 해석

- `human-gates-agy.mjs` DI 분리로 대상 3개 파일의 CPU 합산 시간은 **28.06s~32.86s → 8.38s(-70.1%)**로 크게 줄었다.
- 전체 `vitest` 벽시계 중앙값(23.32s)이 여전히 15초 경고선을 넘는 이유는 `F183b-1` 밖의 남은 훅 E2E(`HookBlockAssetMeta`·`AgyHookUxPolish §5`·`GeminiCoexistenceCore §1~3`)와 기타 워크플로 테스트의 병렬 임계 경로 때문이다. `F183b-2`(`gate-scripts-agy`·`session-check-agy`)와 `F183b-3`(`thinking-gate-agy`) 완료 후 `F183c`에서 15초 경고선 재측정을 수행한다.
- 대상 3개 파일 `human-gates-agy` 프로세스 기동: `WfGateAndHookPolish` 8회(§3 1회 + §5 7회), `AgyHookUxPolish` 5회(§4), `GeminiCoexistenceCore` 4회(§4) = **총 17회**(기존 171회 대비 -154회, -90.1%).
- 대상 3개 파일 `makeRepo(git: true)` 호출(대상 구간): `WfGateAndHookPolish` 3회(§2 별도 2회 제외), `AgyHookUxPolish` 1회, `GeminiCoexistenceCore` 0회 = **총 4회**(기존 18회 대비 -14회).
