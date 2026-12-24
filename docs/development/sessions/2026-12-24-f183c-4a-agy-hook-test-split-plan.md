# `AgyHookUxPolish.test.ts` 관심사 5분할 (`F183c-4a`)

- **작성일:** 2026-12-24
- **상태:** 완료 (PR #163, 2026-12-24)
- **브랜치:** `feat/f183c-4a-agy-hook-test-split`
- **백로그:** `F183c-4a` (`F183c-4` 2분할 1차 — 완료 시 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관 및 [`next-up.md`](../next-up.md) `§0`의 연속 후속을 `F183c-4b`로 갱신)
- **정본:** 없음 — 기존 워크플로 테스트 파일([`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts))의 관심사별 분할 전용이며 워크플로·코드 규칙 명세 변경 없음
- **독립 코드 리뷰어:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=medium`, 2026-12-24 사용자 확정)

---

## 1. 문제 · 실측 기준선 · 성공 기준 · 비목표

### 1.1 배경과 실측 기준선 (2026-12-24, `main` `bcbe099`, Windows)

선행 슬라이스 `F183c-3`에서 `WorkflowDiet.test.ts` 5분할과 상위 병목 최적화로 전체 Vitest 실행 시간을 15초 경고선 아래(3회 중앙값 13.46초)로 낮췄다. 이제 코드 컨벤션 정본([`spec/code-conventions.md`](../spec/code-conventions.md))이 정한 파일 크기 경고선(800줄 또는 UTF-8 40,960 B)을 넘는 잔여 워크플로 테스트 파일 4개(합계 5,656줄 / 223,874 B)를 정리하는 `F183c-4` 차례다.

4개 파일의 UTF-8 실측 크기는 아래와 같다.

| 파일 | 줄 수 | UTF-8 크기 | 비고 |
|---|---:|---:|---|
| [`tests/workflow/AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts) | 2,508줄 | 96,163 B | **이번 `F183c-4a` 단독 대상** (4개 파일 합계의 44.3%) |
| [`tests/workflow/GeminiCoexistenceCore.test.ts`](../../../tests/workflow/GeminiCoexistenceCore.test.ts) | 1,240줄 | 49,674 B | 후속 `F183c-4b` 대상 |
| [`tests/workflow/HookBlockAssetMeta.test.ts`](../../../tests/workflow/HookBlockAssetMeta.test.ts) | 1,050줄 | 45,696 B | 후속 `F183c-4b` 대상 |
| [`tests/workflow/BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts) | 858줄 | 32,341 B | 후속 `F183c-4b` 대상 |

4개 파일을 한 PR에서 모두 분할하면 변경 파일과 리뷰 범위가 과도하게 커지므로, 2,508줄로 가장 크고 서로 다른 훅 모듈 네 개(`shell-parser-agy.mjs` · `human-gates-agy.mjs` · `thinking-gate-agy.mjs` · `session-check-agy.mjs`)가 한 파일에 뭉쳐 있는 [`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts)를 `F183c-4a` 단독 슬라이스로 먼저 분할한다.

- **대상 파일 기준선 실측 (`bcbe099`, `pnpm exec vitest run tests/workflow/AgyHookUxPolish.test.ts --reporter=dot`):**
  - 규모: **2,508줄 / UTF-8 96,163 B** (도구 1회 읽기 상한 800줄의 3.1배, 40 KiB의 2.3배)
  - 테스트 건수: **148건** (`describe` 7개 — `parseSingleDirectCommand` 72건, 단독 승인 판별 41건, `readPhaseState`·정본 2건, `human-gates` 23건, `thinking-gate` 7건, `session-check` 1건, 실물 정합성 2건)
  - 단독 실행 시간: **2.45초** (`tests` 1.81초, 자식 프로세스 기동 총 14회 + 실 `git: true` 저장소 1회)
  - 내부 병목·가독성 문제: 특히 `thinking-gate-agy.mjs` 절(§5, L925–2428)만으로 **1,508줄 / 55.3 KB**에 달하며, 그중 `it('§5-6: ...')`(500줄)과 `it('§5-7: ...')`(342줄)에 캐시·UTF-8 출력 완료·임시 파일 소유권·예외 정책·`WfSandbox` 경로 경계·`stdin` 오류·3단 실행 모드 가드·실프로세스 스모크 7회가 전부 한 블록에 묶여 있어 실패 시 원인 위치 파악과 유지보수가 어렵다.

### 1.2 성공 기준

1. **프로덕션·도우미·정본 무접촉:** `.agents/**`, `.claude/**`, `game/**`, `tests/**/helpers/**`, `tests/**/fixtures/**`, `docs/**/spec/**`, `docs/development/workflow/**`를 단 한 줄도 수정하지 않는다(`CSO_PATHS` · `FULL_TYPECHECK_PATHS` · `QA_PATHS` 해당 0건).
2. **관심사 5분할 및 파일 크기 여유 확보:** [`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts)(2,508줄 / 96,163 B)를 유지 파일 1개와 도메인 소유권 신설 파일 4개(총 5개)로 분할하며, 5개 파일 모두 **650줄 이하 및 UTF-8 28,000 B 이하**(경고선 800줄 / 40,960 B 대비 150줄·12 KB 이상 여유)를 만족한다.
3. **기존 테스트 계약 100% 무손실 보존:** 기존 148건의 모든 입력 조합·경계값·오류 문구·파일 상태·프로세스 스모크 단언을 단 한 건도 삭제하거나 완화하지 않고 이관한다. 대형 `it` 2개(`§5-6` 500줄 · `§5-7` 342줄)를 의미 단위 `it` 10개로 분해해 총 테스트 건수는 **156건(+8건)**이 된다.
4. **과거 세션 문서 링크 보존:** [`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts) 파일 자체를 유지하고 `workflow/README.md` `PHASE_MIN_EFFORT` 표 대조를 포함한 실물 정합성·파서·세션 체크 절을 남겨, 과거 세션 문서 3건의 마크다운 링크 6곳이 수정 없이 그대로 유효하게 유지된다(`pnpm wf check-links` 통과).
5. **보안·정리 가드 준수:** 5개 파일 모두 `afterEach(cleanupSandboxes)`로 임시 폴더를 정리하고, `node:child_process`·`node:worker_threads`를 직접 import하지 않으며(`WorkflowDiet.test.ts` W1 프로세스 금지 가드 통과), 파일 최상단 `@file` 블록 주석을 두지 않는다.
6. **전체 회귀 통과 및 백로그 갱신:** `pnpm wf verify`(Biome · 타입체크 · 전체 Vitest)와 `pnpm wf check-links`가 통과하고, [`next-up.md`](../next-up.md) `§0`이 후속 `F183c-4b` 범위로 갱신된다.

### 1.3 비목표 (범위 밖)

- `.agents/hooks/*.mjs` 및 `.claude/hooks/*.mjs` 프로덕션 훅 수정은 수행하지 않는다(구형 `isDirectExecution()` 3단 가드 통일은 보관 백로그 `F184` 소관이다).
- `tests/workflow/helpers/` 아래 기존 도우미 수정이나 신규 도우미 파일 추가는 수행하지 않는다(`CSO_PATHS` 무접촉 유지).
- 잔여 800줄 초과 테스트 파일 3개(`GeminiCoexistenceCore.test.ts` 1,240줄 · `HookBlockAssetMeta.test.ts` 1,050줄 · `BacklogTwoTier.test.ts` 858줄) 분할은 연속 후속 `F183c-4b`에서 다룬다.
- 기존 `AgyChatHumanGates.test.ts` · `GeminiThinkingContextGuard.test.ts` · `WfAgyHookPrPolishA.test.ts`의 재편이나 테스트 로직 변경은 수행하지 않는다.

---

## 2. 대안 비교

### 2.1 원본 파일(`AgyHookUxPolish.test.ts`) 유지 여부

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (원본 삭제 후 5개 전면 신설)** | `AgyHookUxPolish.test.ts`를 삭제하고 `AgyShellParser.test.ts` 등 새 파일명으로 전면 교체 | 과거 세션 문서 3개(`2026-12-20-wf-agy-hook-pr-polish-a-plan.md`, `2026-12-20-wf-policy-model-review-plan.md`, `2026-12-24-f183b-3-thinking-gate-di-plan.md`)에 걸린 상대 링크 6곳이 `missing-file`로 깨져 과거 결정 기록을 일괄 치환해야 한다. | 기각 |
| **안 B (원본 유지·축소 + 도메인 파일 4개 신설)** | `AgyHookUxPolish.test.ts`에 `shell-parser` · `session-check` · 실물 정합성(`PHASE_MIN_EFFORT` 표 대조 포함)을 남기고, `human-gates` 1개와 `thinking-gate` 3개를 도메인 파일로 분리 | 과거 세션 문서 링크 6곳이 무수정으로 유지되고, 특히 `2026-12-20-wf-policy-model-review-plan.md`가 지목한 `PHASE_MIN_EFFORT` 정합성 위치도 사실로 남는다. 파일 상단 주석에 분할 파일 지도를 명시해 탐색성도 확보한다(`F183c-3`의 `WorkflowDiet` · `ClaudeMdSplit` 선례와 동일). | **채택** |

### 2.2 `thinking-gate-agy.mjs` 영역(§3 + §5, 1,574줄) 분할 단위

| 대안 | 구성 | 예상 최대 파일 크기 | 판정 |
|---|---|---|---|
| **안 A (2분할)** | 정책·캐시(`§3+§5a+§5b`) vs I/O·런타임(`§5c+§5d`) | 각 ~810~900줄 / ~30~33 KB — 800줄 경고선을 즉시 초과해 분할 목적을 달성하지 못한다. | 기각 |
| **안 B (3분할 — `§5c` 미분리)** | 정책(`§3+§5a` ~605줄) · 캐시+`§5c`(`§5b+§5c` ~760줄) · 런타임(`§5d` ~415줄) | 가운데 파일이 ~760줄로 800줄 경고선과 여유가 40줄뿐이며, 캐시 쓰기 로직과 `WfSandbox`/`readStdin` 프로세스 경계가 한 파일에 혼재한다. | 기각 |
| **안 C (3분할 — `§5c`를 캐시/커밋 경계와 CLI 런타임 경계로 정리)** | `AgyThinkingGatePolicy`(§3+§5a, ~605줄) · `AgyThinkingGateCache`(§5b+§5c 전반, ~625줄) · `AgyThinkingGateRuntime`(§5c 후반+§5d, ~550줄) | 세 파일 모두 550~625줄 / 20~24 KB로 800줄 경고선 대비 175줄 이상 여유가 있고, 정책(순수) · 캐시/원자 커밋(순수) · CLI 진입/실프로세스 스모크로 관심사가 깔끔하게 갈린다. | **채택** |

### 2.3 소형 테스트 유틸(`writeStateRaw` · `cachePathFor` 등) 배치 방식

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (`tests/workflow/helpers/`에 공용 유틸 추가)** | 5개 파일이 쓰는 `parsePreTool` · `writeStateRaw` · `isolatedTmpDir` 등을 `tests/workflow/helpers/`에 신규 모듈로 추출 | `.claude/lib/change-set.mjs`의 `CSO_PATHS`에 `tests/**/helpers/**`가 포함되어 있어 단순 테스트 분할에 보안 점검(`/cso`) 경계가 걸린다. | 기각 |
| **안 B (각 테스트 파일 내부에 필요한 소형 유틸만 유지)** | `tests/workflow/helpers/`를 건드리지 않고 각 파일이 실제 사용하는 2~6개 소형 유틸(25~65줄)만 파일 상단에 배치 | `CSO_PATHS` 해당 0건을 유지하고 각 테스트 파일이 자기완결적으로 읽힌다(`F183c-3`의 5분할 선례와 동일). | **채택** |

---

## 3. 상세 분할 설계

분할 후 5개 파일의 전체 매핑과 규모 예측은 아래와 같다.

| # | 파일 경로 | 상태 | 이관 원본 구간 | 기존 건수 → 분할 후 건수 | 예상 줄 수 | 예상 크기 | 자식 프로세스 기동 |
|---|---|---|---|---:|---:|---:|---|
| 1 | `tests/workflow/AgyHookUxPolish.test.ts` | 유지 | §1 · §2 · §6 · §7 | 116 → **116건** | ~375줄 | ~15.5 KB | 2회 (셸 프로브 1 + `session-check` 1) |
| 2 | `tests/workflow/AgyHumanGatePolicy.test.ts` | 신설 | §4 | 23 → **23건** | ~535줄 | ~21.5 KB | 5회 (`runAgyHumanGateHook` + `git: true` 1) |
| 3 | `tests/workflow/AgyThinkingGatePolicy.test.ts` | 신설 | §3 · §5a | 6 → **6건** | ~605줄 | ~23.5 KB | 0회 (순수 단위) |
| 4 | `tests/workflow/AgyThinkingGateCache.test.ts` | 신설 | §5b · §5c(1~5) | 2 → **5건** | ~625줄 | ~22.5 KB | 0회 (순수 단위) |
| 5 | `tests/workflow/AgyThinkingGateRuntime.test.ts` | 신설 | §5c(이벤트·6~8) · §5d | 1 → **6건** | ~550줄 | ~20.5 KB | 7회 (`thinking-gate` 2 + `linked` 5) |
| **합계** | **5개 파일** | 수정 1 · 신설 4 | §1~§7 전수 | **148 → 156건** | **~2,690줄** | **~103.5 KB** | **14회 (동일, 병렬 분산)** |

### 3.1 파일 1 — [`tests/workflow/AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts) (유지 · 축소)

> **쉬운 풀이:** 기존 `AgyHookUxPolish.test.ts`에서 사람 게이트와 생각 레벨 가드 대용량 묶음을 떼어 내고, 셸 파서·세션 체크 정화·설정/문서 실물 정합성 검증만 남겨 375줄 안팎으로 줄인다.

- **유지 구간 (116건):**
  - §1 `describe('shell-parser-agy.mjs — parseSingleDirectCommand')` (원본 L147–301, 72건): 허용 명령 토큰화, C0·DEL·C1 제어문자 거부, 비-ASCII 공백·유니코드 따옴표·대시·체이닝·래퍼 거부 67종, 실제 플랫폼 셸(`probeDirectCommandArgvInPlatformShell`) argv 일치, 줄 연속·빈 따옴표 우회 검출.
  - §2 `describe('shell-parser-agy.mjs — 공백 없는 3~4자 단독 승인 판별')` (원본 L306–380, 41건): 순수 3~4자 키워드 6종, 비단독/공백/다중 `USER_REQUEST`/비정상 태그 33종 거부, 다중 블록 마지막 승인, 비문자열 입력 `null`.
  - §6 `describe('session-check-agy.mjs — CLI 배너 주입 및 비신뢰 입력 정화')` (원본 L2433–2463, 1건): `metadata` 미포함 `<hook-banner>`·`[!CAUTION]` 출력, 변조된 `phase`·`command`·`subcommand`·범위 밖 `acquired_at` 정화.
  - §7 `describe('실물 정합성 — 설정·문서·코드 정본 일치')` (원본 L2468–2508, 2건): `.agents/hooks.json` 등록 순서(`thinking-context-guard` < `human-gates`), `docs/development/workflow/README.md` 최소 생각 레벨 표와 `PHASE_MIN_EFFORT` 코드 정본 1:1 대조.
- **소형 유틸 및 정리:** `REPO_ROOT`, `PreInvocationOutput`, `parsePreInvocation`, `writeStateRaw`, `afterEach(cleanupSandboxes)`.
- **상단 주석:** 이 파일이 유지하는 3개 관심사와 함께 분할된 4개 도메인 파일 경로를 명시한다.

### 3.2 파일 2 — `tests/workflow/AgyHumanGatePolicy.test.ts` (신설)

> **쉬운 풀이:** Antigravity 사람 게이트 훅(`human-gates-agy.mjs`)의 한정 자동 승인, 병합 확인창 강제, 보안 경계 차단, 대표 프로세스 배선 검증을 전용 파일로 독립시킨다.

- **이관 구간 (23건):**
  - §4 `describe('human-gates-agy.mjs — 한정 auto_approve 및 force_ask/deny 우선순위')` (원본 L451–920, 23건):
    - 출발 `phase`·단독 승인·레벨 충족 `auto_approve` 9종 (`it.each`)
    - 상태 파일 부재(`missing`)에서 `XHigh` + `기획시작` `wf start` `auto_approve` (1건)
    - `node .claude/workflow.mjs` 스크립트 픽스처(fixture) 부재 시 `null` 폴백 (1건)
    - 목표 생각 레벨 미달·미확인 `deny` 7종 (`it.each`)
    - `wf start` 손상·미등록·진행 중·기존 `feat/<slug>`(loose ref · `packed-refs`)·연결된 워크트리(linked worktree)·체이닝 `force_ask` 및 레벨 미달 동시 성립 시 `deny` 우선 (1건)
    - 타 작업트리·상대 `Cwd`(`.` 허용 / `..` 거부)·빈/비문자열 `Cwd`·`CLAUDE_PROJECT_DIR` 불일치/상대 `.` 기준 디렉터리 회귀·외부 정션(junction) 스크립트 차단 (1건)
    - `pr-ready` 단독 `gh pr ready` `auto_approve`, `gh pr merge` `force_ask`, 미승인/비게이트 체이닝 `deny` 우선, 미등록 `phase` 정화 (1건)
    - `pr-ready`·`done` 단독 `gbrain-sync` `auto_approve` 및 비허용 인자·단계·픽스처(fixture) 부재 `null` (1건)
    - 대표 프로세스 E2E 스모크 5회(`.agents/` cwd 배선, 레벨 미달 차단, 실 git `gh pr ready` · `gh pr merge` · 번호 지정 폴백, 1건)
- **소형 유틸 및 정리:** `PreToolDecision`, `parsePreTool`, `writeStateRaw`, `makeHookPayload`, `writeFakeGitHead`, `afterEach(cleanupSandboxes)`.

### 3.3 파일 3 — `tests/workflow/AgyThinkingGatePolicy.test.ts` (신설)

> **쉬운 풀이:** `thinking-gate-agy.mjs`의 상태 파일 판독, 정본 키 일치, 단계별 최소 생각 레벨 차단, 사람 게이트 4종 승인 턴 목표 판정 같은 순수 정책 검증을 한 파일에 모은다.

- **이관 구간 (6건, 자식 프로세스 기동 0회):**
  - §3 `describe('thinking-gate-agy.mjs — readPhaseState 및 게이트 정본 단일화')` (원본 L385–446, 2건): `missing`/`known`(7개)/`unknown`/`error`(3종) 구분, `GATE_RULES`·`GATE_COMMANDS`·`GATE_START_PHASES`·`TRANSITION_TARGET_PHASE`·`PHASE_MIN_EFFORT` 단일 정본 일치.
  - §5a `describe('thinking-gate-agy.mjs — 단계별 가드 및 승인 턴 목표 판정')` (원본 L981–1409, 4건):
    - `qa-setup` 최소 `high` 차단, `[!TIP]`/`[!WARNING]` 배너, `PreToolUse` `approve-plan` 전이 가드·비객체 `force_ask`·`CommandLine` 누락 호환성·`;;` `deny` 우선 (L981–1052)
    - `planning + High + 기획승인`: `invocationNum` `0`·`1` 유예 통과, `2`·누락 차단, `qa-setup` 전이 후 `[!TIP]` + `v: 2` 캐시 저장 (L1054–1134)
    - `planning + XHigh + 기획승인`: 전이 전 배너 보류 → `qa-setup` 전이 후 `[!WARNING]` 주입 (L1136–1162)
    - `done`/`missing + 기획시작`, `user-verification + 리워크`/`PR승인`(step 0·1·2 거짓 초록 해소), 4종 `auto`/누락 차단 문구, `invocationNum` 누락 상향 승인 `deferBanner: true`, `ThinkingPass` 메타데이터·비문자열 비승인 (L1164–1408)
- **소형 유틸 및 정리:** `PreInvocationOutput`, `cachePathFor`, `writeStateRaw`, `isolatedTmpDir`, `makePreInvocationPayload`, `systemMessageOf`, `errorMessageOf`, `runUnitPreInvocation`, `afterEach(cleanupSandboxes)`.

### 3.4 파일 4 — `tests/workflow/AgyThinkingGateCache.test.ts` (신설)

> **쉬운 풀이:** `thinking-gate-agy.mjs`의 `v: 2` 캐시 초기화·하락 커밋, UTF-8 전체 출력 완료, `EPIPE` 시 캐시 원본 보존, 배타적 임시 파일 소유권, 비신뢰 입력 격리 같은 상태·저장 경계 검증을 별도 파일로 분리한다.

- **이관 구간 (기존 2건 → 의미별 5건으로 분해, 자식 프로세스 기동 0회):**
  - `describe('thinking-gate-agy.mjs — v: 2 캐시 라이프사이클 · 출력 커밋 · 예외/비신뢰 경계')`:
    1. 구버전 캐시 초기화·평가 직후 파일 불변·`35%` 심각도순 정렬·새 턴 재알림·`/compact` 하락 커밋·`v: 2` 부분 손상 초기화·무컨텍스트/`unrestricted` 무출력 초기화 (원본 §5b L1410–1585, 1건)
    2. `writeAllStdout` 멀티바이트 분할 쓰기 완료 및 `0`바이트 예외 · `commitPreInvocation` 호출 순서(`stdout` → `cache`) · 신규/기존 캐시 `EPIPE` 원본 보존 · 무출력 커밋 (원본 §5c L1588–1718, 1건)
    3. `resolveCachePath` 빈 값·공백·상대 `tmpDir` 거부 및 `conversationId` 경로 순회 해시 격리 (원본 §5c L1720–1729, 1건)
    4. `writeCache` `null` 경로 조기 반환 · `rng`/`mkdir` 실패 비삭제 · `openSync('wx', 0o600)` 배타 생성 충돌 계약 · 쓰기 실패 `closeSync → unlinkSync` 순서 · `renameSync` 실패 시 기존 캐시 원본 보존 및 `unlinkSync` 예외 비전파 (원본 §5c L1731–1837, 1건)
    5. `readCache` 읽기 예외/`Error`가 아닌 예외 초기화 · 차단 시 캐시/트랜스크립트 조회 생략 · 보조 기능 예외 강등 vs 핵심 `readPhaseState` 예외 전파 · 비신뢰 `payload` 동명 DI 필드 무시 및 `workspacePaths[0] → cwd → REPO_ROOT` 루트 폴백 (원본 §5c L1839–1944, 1건)
- **소형 유틸 및 정리:** `REPO_ROOT`, `PreInvocationOutput`, `cachePathFor`, `writeTranscriptTokens`, `writeStateRaw`, `isolatedTmpDir`, `makePreInvocationPayload`, `systemMessageOf`, `runUnitPreInvocation`, `afterEach(cleanupSandboxes)`.
- **격리 보강:** 원본 `§5-6`에서 1개의 `repo`·`tmpDir`를 공유하던 2~5번 검증을 각 `it`이 독립된 `makeRepo({ git: false })`와 `isolatedTmpDir(repo)`를 생성하도록 바꿔 `afterEach(cleanupSandboxes)`로 테스트마다 완전히 격리한다.

### 3.5 파일 5 — `tests/workflow/AgyThinkingGateRuntime.test.ts` (신설)

> **쉬운 풀이:** `thinking-gate-agy.mjs`의 CLI 이벤트 판별, `stdin`/`stdout` 안전 실패(fail-closed) 배선, 실행 모드 3단 가드, `WfSandbox` 경로 검증, 실제 Node 프로세스 스모크 7회를 런타임 전용 파일로 모은다.

- **이관 구간 (기존 1건 + §5c 후반 → 의미별 6건으로 분해, 자식 프로세스 기동 7회):**
  - `describe('thinking-gate-agy.mjs — CLI 입출력 · 실행 모드 3단 가드 · WfSandbox 경계 · 실프로세스 스모크')`:
    1. `resolveEffectiveEvent` CLI `--event` 우선순위 및 `payload`의 `hookEventName` 폴백 (원본 §5c L1946–1955, 1건)
    2. `WfSandbox` 경로 경계 회귀: `runAgyThinkingGateHook` 외부 `execCwd`/`transcriptPath`, `tmp-thinking-guard` 정션, 끊어진(dangling) 심볼릭 링크 차단 (원본 §5c L1957–1994, 1건)
    3. `readStdin` 정상/오류 이벤트 처리 및 `executeHookInvocation` `PreToolUse` 부분 출력 `EAGAIN` 시 두 번째 JSON 미출력 · `stdin` 오류 시 `PreToolUse`(`force_ask`)/`PreInvocation`(`terminate`) 안전 실패(fail-closed) (원본 §5c L1995–2060, 1건, `async`)
    4. `prepareAgyThinkingGateInvocation` 동일 드라이브 상대 `transcriptPath` + 깊이가 다른 `execCwd`에서 검증 완료 절대 경로 주입 회귀 (원본 §5c L2062–2085, 1건 — `try/finally`로 `process.chdir(prevCwd)` 복원)
    5. `resolveCliEvent` · `hasCodeEvaluationArg` · `resolveExecutionMode`(직접/import/2·3단 `realpath` 폴백/`indeterminate`) · `dispatchExecutionMode`(타 훅 최우선 양보 · 이벤트별 반대 처리기 미호출 · Windows 대소문자 무시) 단위 검증 (원본 §5d L2088–2288, 1건, `async`)
    6. 대표 실프로세스 E2E 스모크 7회: `.agents/` `execCwd` `PreInvocation`(구버전 캐시 + 25% 트랜스크립트) · `.agents/` `execCwd` `PreToolUse` 차단 · 링크 직접 실행(`PreInvocation`, `-p --` `PreToolUse`, `--print --` `PreInvocation`) · `-e`/`-p` 링크 import 2종 (원본 §5d L2290–2427, 1건)
- **소형 유틸 및 정리:** `PreToolDecision`, `PreInvocationOutput`, `parsePreTool`, `parsePreInvocation`, `cachePathFor`, `writeTranscriptTokens`, `afterEach(cleanupSandboxes)`.

---

## 4. 격리 · 안전 · 회귀 검증 조건

1. **임시 폴더 정리 누수 방지:** 5개 파일 모두 `makeRepo`를 호출하므로 최상단에 `afterEach(cleanupSandboxes)`를 빠짐없이 등록한다. `isolatedTmpDir(repo)`는 `path.dirname(repo)` 아래에 생성되어 `cleanupSandboxes()`가 부모 임시 디렉터리 전체를 제거할 때 함께 정리된다.
2. **`process.chdir` 복원 격리:** `AgyThinkingGateRuntime.test.ts`의 `prepareAgyThinkingGateInvocation` 회귀 테스트는 `try/finally`에서 `process.chdir(prevCwd)`를 반드시 복원한다. Vitest는 테스트 파일 단위로 워커 격리를 수행하고 같은 파일 안 `it`은 순차 실행되므로 타 테스트와 작업 디렉터리 경합이 발생하지 않는다.
3. **프로세스 금지 가드(`WorkflowDiet.test.ts` W1):** 신설 4개 파일과 유지 1개 파일 모두 `node:child_process`와 `node:worker_threads`를 import하지 않으며, 프로세스 기동은 기존처럼 `helpers/WfSandbox`의 공개 API(`probeDirectCommandArgvInPlatformShell` · `runAgyHumanGateHook` · `runAgySessionCheckHook` · `runAgyThinkingGateHook` · `runLinkedAgyHook`)만 사용한다.
4. **과거 세션 링크 무결성:** `AgyHookUxPolish.test.ts`를 유지하고 `PHASE_MIN_EFFORT` 표 대조를 포함한 실물 정합성·파서 절을 남기므로 과거 세션 문서 3건의 링크 6곳이 깨지지 않는다.
5. **단언 누락 0건 기계 대조:** 구현 후 기존 `AgyHookUxPolish.test.ts`(148건) 대비 분할 5개 파일의 테스트 건수(116 + 23 + 6 + 5 + 6 = 156건)와 각 파일의 `expect` 호출 총합이 원문과 일치(또는 의도된 분해 외 누락 0건)하는지 확인하고, 5개 파일 각각의 줄 수·UTF-8 바이트 크기·단독 실행 시간을 실측해 기록한다.

---

## 5. 백로그 및 후속 작업 (`F183c-4b`)

- **`next-up.md` `§0` 갱신:** 이번 슬라이스 완료 시 `F183c-4` 행을 `F183c-4b`로 갱신해 잔여 3개 파일(`GeminiCoexistenceCore.test.ts` 1,240줄 · `HookBlockAssetMeta.test.ts` 1,050줄 · `BacklogTwoTier.test.ts` 858줄) 분할이 연속 후속 P0로 바로 이어지게 한다.
- **후속 참고 메모 (`session-check-agy.mjs` 35줄):** 이번 슬라이스에서 `AgyHookUxPolish.test.ts`에 유지한 `session-check-agy.mjs` CLI 배너·정화 테스트(35줄)는 `F183c-4b`에서 `GeminiCoexistenceCore.test.ts`의 `session-check-agy.mjs` 절(411줄)을 독립 파일로 분리할 때 합류 여부를 함께 검토한다.
- **`backlog-implement-archive.md` 이관 (`pr-ready` 시점):** `F183c-4a` 완료 내역(5개 파일 실측 줄 수·바이트·실행 시간·리뷰 결과)을 기록한다.

---

## 6. 실행 단계 및 검증 계획

1. **`qa-setup`:** 신규 프로덕션 로직과 `game/**` 변경이 없는 기존 테스트 분할 전용 슬라이스이므로 `pnpm wf skip-test "<사유>"` · `pnpm wf skip-qa "<사유>"` 후 `pnpm wf ready-impl`로 진입한다.
2. **`implementation`:**
   - §3.1~§3.5 설계대로 4개 신설 파일 작성 및 `AgyHookUxPolish.test.ts` 축소·상단 주석 갱신.
   - `next-up.md` `§0` 후속 `F183c-4b` 반영.
   - 5개 파일 대상 `pnpm exec vitest run ... --reporter=dot` 단독 실행 및 줄 수·바이트 크기 실측.
   - `pnpm wf start-verification` 진입.
3. **`verification`:**
   - `pnpm wf canon-skip "기존 워크플로 테스트 파일(AgyHookUxPolish.test.ts) 관심사 5분할 전용으로 정본 명세 변경 없음"` 실행.
   - `pnpm wf verify`(Biome · 타입체크 · 전체 Vitest) 및 `pnpm wf check-links` 통과 확인.
   - 구현 커밋 후 확정된 독립 코드 리뷰어에게 `BASE..HEAD` 전체 diff 검토 요청 → 이슈 문서(`docs/qa/f183c-4a-agy-hook-test-split-review-issues.md`) 작성 → `pnpm wf pass review` 통과.

---

## 7. 독립 코드 리뷰어 제안

변경 성격이 프로덕션·도우미·정본 무접촉의 테스트 파일 관심사 분할(`CSO_PATHS` 0건)이며, 핵심 검증 포인트는 기존 단언·경계값 100% 보존, `afterEach(cleanupSandboxes)`·`process.chdir` 격리, 파일 크기 경고선 준수 여부다.

- **확정:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=medium`, 2026-12-24 사용자 선택, `pnpm wf set-reviewer gpt` 기록 완료)
- **대안 (미선택):** `gemini` (독립 읽기 전용 서브에이전트 `Gemini Neon (High)`)
