# Antigravity 단계별 생각 레벨 가드 및 컨텍스트 감시 훅 구축 (PR 1b)

- **날짜:** 2026-12-02
- **브랜치:** `feat/gemini-thinking-context-guard`
- **상태:** 완료
- **정본:** 없음 — Antigravity `PreInvocation` 훅(`.agents/hooks/thinking-gate-agy.mjs`)을 추가해 워크플로우 단계별 최소 생각 레벨 차단·안내와 컨텍스트 25%·30%·35% 감시를 구현한다. 운영 정본 3종(`ops-environment.md`, `ops-skill-routing.md`, `ops-gbrain.md`) 갱신은 후속 PR 1c(`feat/wf-reviewer-and-ops`)에서 일괄 반영한다.

---

## 1. 목표와 범위

PR 1a(`5f90e0b`)와 선행 슬라이스 2건(`27b39ea`, `91308eb`)으로 Antigravity의 편집 잠금, 채팅 승인 사람 게이트, 세션 환경 점검, 샌드박스 라우팅이 갖춰졌다. 그러나 아직 두 가지 운영 사고를 기계적으로 막는 장치가 없다.

1. `planning`처럼 깊은 추론이 필요한 단계에서 낮은 생각 레벨(`medium`·`low`)이나 추론 수준을 알 수 없는 모델(`auto`·`Orchestrator`)로 그대로 작업을 진행해 설계 품질이 떨어지는 문제
2. 한 세션에 컨텍스트가 누적되어 추론 품질이 떨어지기 시작했는데도 제때 탐색을 멈추거나 새 세션으로 인계하지 못하는 문제

이번 슬라이스(PR 1b)는 Antigravity의 `PreToolUse`(`run_command`)와 `PreInvocation` 라이프사이클 훅을 하나의 스크립트(`.agents/hooks/thinking-gate-agy.mjs`)에 통합해, **다음 단계 전이 명령 실행 직전 검사**와 **매 모델 호출 직전 2차 안전망 및 컨텍스트 감시**를 자동으로 수행한다.

### 이번 슬라이스에 포함되는 것 (5개 파일 — 신설 2, 수정 3)
1. **`.agents/hooks/thinking-gate-agy.mjs` (신설):** `// @ts-check` Node.js ESM 스크립트(`tsconfig.tests.json`과 `biome.json`, `CSO_PATHS`에 자동 포함). `hookEventName`에 따라 `PreToolUse`(전이 명령 직전 목표 단계 최소 레벨 검사)와 `PreInvocation`(현재 단계 2차 안전망, `transcriptPath` 기반 정밀 토큰 측정, `os.tmpdir()` 캐시 기반 중복 배너 억제)을 함께 처리한다.
2. **`.agents/hooks/human-gates-agy.mjs` (수정):** 기존 셸 명령 파서(`extractWorkflowSubcommands`)를 공용 함수로 내보내 `thinking-gate-agy.mjs`가 파서를 중복 구현하지 않고 커밋 메시지 문자열 오탐을 동일하게 방어하게 한다.
3. **`.agents/hooks.json` (수정):** `"thinking-context-guard"` 항목에 `PreToolUse`(`matcher: "run_command"`)와 `PreInvocation`(평면 배열)을 함께 등록한다.
4. **`tests/workflow/helpers/WfSandbox.ts` (수정):** 임시 캐시 디렉터리(`TMP`/`TEMP`/`TMPDIR`)를 격리한 상태로 `thinking-gate-agy.mjs` 프로세스를 `PreInvocation`·`PreToolUse` 양쪽 이벤트로 실행하는 도우미 `runAgyThinkingGateHook`을 추가한다.
5. **`tests/workflow/GeminiThinkingContextGuard.test.ts` (신설):** 순수 파서·판정 함수 단위 테스트와 `PreToolUse`·`PreInvocation` 프로세스 실행 종단 간(E2E) 회귀 테스트를 추가한다.

### 이번 슬라이스 범위 밖
- **PR 1c (`feat/wf-reviewer-and-ops`):** `pnpm wf set-reviewer <gpt|gemini>` CLI 확장, 리뷰 자동 폴백 규칙, `runVitest()` 출력 경량화, 운영 정본 3종 갱신
- **Phase 2 (워크플로우 문서 리팩터링 4~7단계):** `CLAUDE.md`와 절차 문서에 컨텍스트 35% 이하 유지 규칙 영구화
- **이 슬라이스가 닫는 백로그 항목:** 없음. [`backlog.md`](../backlog.md), [`backlog-implement.md`](../backlog-implement.md), [`backlog-docs.md`](../backlog-docs.md) 3종을 확인했으며 이번 훅 구축과 겹쳐 닫을 기존 항목은 없다.

---

## 2. 실측 근거 (2026-12-02)

착수 직후 실제 Antigravity 환경에서 두 가지 핵심 사실을 실측해 설계 가정을 검증했다.

1. **모델 ID와 추론 수준 표기 (`agy models` 실측):**
   - Gemini 계열: `gemini-4-neon-{low,medium,high,xhigh}`, `gemini-4-carbon-{low,medium,high}`, `gemini-4-hydrogen-{low,medium,high,xhigh}`
   - Claude 계열: `claude-opus-5-5-{low,medium,high}`, `claude-sonnet-5-5-{low,medium,high}`
   - 추론 수준 접미사가 없는 모델: `gemini-pro-orchestrator-neon`, `gemini-pro-orchestrator`, `gemini-pro-orchestrator-argon`
   - Phase 0 실측에서 `PreInvocation` 공통 페이로드의 `modelName`은 `gemini-4-neon-xhigh` 같은 첫 번째 열의 모델 ID 문자열로 전달된다.
2. **트랜스크립트 토큰 실측 (`transcript_full.jsonl` 직접 확인):**
   - `transcriptPath`로 전달되는 `transcript_full.jsonl`의 각 `PLANNER_RESPONSE` 항목에는 API가 보고한 정확한 `input_tokens`와 `cache_read_tokens`가 기록된다.
   - 실제 컨텍스트 사용 토큰은 가장 마지막 `PLANNER_RESPONSE`의 `input_tokens + cache_read_tokens`로 계산한다. 이 방식은 단순 파일 바이트 크기 추정과 달리 `/compact` 이후 실제로 줄어든 컨텍스트 사용량을 정확히 추적할 수 있다.
   - 초기 세션 첫 턴은 약 `30,000`토큰, 파일 10여 개 조회 시 약 `113,000`토큰으로 실측되었다. 따라서 Gemini 4 계열의 실제 컨텍스트 윈도우(`1,000,000`토큰)를 분모로 써야 기획 초기 오경보를 피하면서 Antigravity 상태 표시와 일치한다.

---

## 3. 만드는 것과 동작 방식

### 3.1 쉬운 풀이 (이 슬라이스가 끝나면 달라지는 점)
- **다음 단계 명령을 치기 전에 먼저 알려 주고 막아 준다:** `qa-setup`(`Medium`)에서 구현 단계(`wf ready-impl` → `implementation`, 최소 `High`)로 넘어가려 하거나, `done`(`Medium`)에서 `wf start`(`planning`, 최소 `XHigh`)를 치려 하면 명령 실행 직전에 훅이 `deny`로 막는다. 브랜치나 상태가 바뀌기 전에 AI가 먼저 사용자에게 `/model` 변경을 안내하고 대기한다.
- **작업 도중·새 세션 전환 시 2차 안전망이 작동한다:** 이미 진행 중인 단계에서 실수로 레벨을 낮추거나, 컨텍스트 35% 초과로 세션을 끊고 새 세션을 낮은 모델로 열었을 때도 첫 모델 호출 직전에 `PreInvocation`이 `terminate`로 즉시 차단해 잘못된 레벨로 코드가 수정되는 사고를 막는다.
- **비용 낭비와 단계 전환이 한눈에 보인다:** 단계가 바뀌거나 모델을 바꿨을 때 권장 레벨과 같으면 간단한 확인 안내(`[!TIP]`)를, 권장보다 높은 레벨을 쓰고 있으면 낮춰도 된다는 강조 안내(`[!WARNING]`)를 한 번만 보여 준다. 같은 상태에서 매 턴 배너가 반복 출력되지는 않는다.
- **컨텍스트 누적 경고가 제때 뜬다:** 사용량이 25%에 닿으면 불필요한 탐색 중단을, 30%에 닿으면 인계 준비를, 35% 이상에 닿으면 새 작업 중단과 6항목 경량 인계 형식을 눈에 띄는 빨간 배너(`[!CAUTION]`)로 띄워 준다. 모델에게도 짧은 지시문을 함께 넣어 스스로 탐색을 멈추고 인계 요약을 준비하게 한다.

### 3.2 단계별 최소 생각 레벨 및 전이 전 가드 규칙

추론 수준 서열은 `low(0) < medium(1) < high(2) < xhigh(3) < max(4)`다. `.claude/workflow-state.json`이 없거나 `phase`가 `done`이면 생각 레벨 제한을 두지 않고 컨텍스트 감시만 수행한다.

| 단계 (`phase`) | 최소 권장 레벨 | 미달 또는 추론 수준 미확인 | 일치 (`==`) | 초과 (`>`) |
|---|:---:|---|---|---|
| `planning` | **`xhigh`** | `terminate` 차단 (`errorMessage`) | `[!TIP]` 1회 안내 | `[!WARNING]` 1회 안내 후 진행 |
| `qa-setup` | **`medium`** | `terminate` 차단 | `[!TIP]` 1회 안내 | `[!WARNING]` 1회 안내 후 진행 |
| `implementation` | **`high`** | `terminate` 차단 | `[!TIP]` 1회 안내 | `[!WARNING]` 1회 안내 후 진행 |
| `verification` | **`high`** | `terminate` 차단 | `[!TIP]` 1회 안내 | `[!WARNING]` 1회 안내 후 진행 |
| `user-verification` | **`medium`** | `terminate` 차단 | `[!TIP]` 1회 안내 | `[!WARNING]` 1회 안내 후 진행 |
| `pr-ready` | **`medium`** | `terminate` 차단 | `[!TIP]` 1회 안내 | `[!WARNING]` 1회 안내 후 진행 |

- **전이 명령 직전 가드 (`PreToolUse`, `matcher: "run_command"`):**
  - `extractWorkflowSubcommands(commandLine)`으로 실제 실행되는 `wf` 서브커맨드를 추출해 목표 단계와 매핑한다: `start` → `planning`(`xhigh`), `approve-plan` → `qa-setup`(`medium`), `ready-impl` → `implementation`(`high`), `start-verification` → `verification`(`high`), `approve-pr` → `pr-ready`(`medium`), `rework` → `implementation`(`high`). (`pass`는 `verification(high)`에서 `user-verification(medium)`으로 내려가는 하향 전이이므로 별도 차단하지 않는다.)
  - 현재 `modelName`이 목표 단계 최소 레벨보다 낮거나 추론 수준을 파싱할 수 없으면 `{"decision":"deny","reason":"..."}`를 반환해 **상태가 바뀌기 전에** 차단한다. 기준을 충족하거나 비전이 명령(및 `git commit -m "wf start ..."` 같은 문자열 언급)이면 반드시 **빈 stdout + 종료 코드 `0`**으로 통과한다.
- **단계 진행 중 엄격 차단 정책 (`PreInvocation`, fail-closed):** 위 6개 활성 단계에서는 `auto`, `gemini-pro-orchestrator*`, 빈 문자열처럼 추론 수준을 파싱할 수 없는 모델도 `terminate`로 차단한다. *(참고: 제한 단계 안에서 서브에이전트를 호출할 때는 `Model: "inherit"`를 유지해야 메인 세션과 같은 추론 수준을 상속받아 통과한다.)*

### 3.3 컨텍스트 사용량 계산과 경보 구간

- **모델별 윈도우 분모 (`resolveContextWindowTokens`):**
  - `claude` 계열(`claude-opus-5-5-*`, `claude-sonnet-5-5-*` 등): `200,000`토큰 (25% = `50K`, 30% = `60K`, 35% = `70K`)
  - `gemini` 계열 및 기본값: `1,000,000`토큰 (25% = `250K`, 30% = `300K`, 35% = `350K`)
- **2단 측정 (`extractLatestTranscriptTokens`):**
  1. **1순위(API 실측):** `transcriptPath` 파일 끝부분 `256 KiB` 청크만 `fs.openSync`·`fs.readSync`로 읽어 뒤에서부터 최신 `PLANNER_RESPONSE`의 `input_tokens + cache_read_tokens`를 추출한다. 끝 `256 KiB` 안에 응답 항목이 없으면(단일 대형 도구 출력 직후 등) 한 번만 `1 MiB`까지 넓혀 다시 찾는다. 전체 대용량 파일을 메모리에 올리지 않으므로 매 턴 상수 시간으로 끝난다.
  2. **2순위(크기 폴백):** 아직 `PLANNER_RESPONSE`가 없거나 토큰 필드가 누락된 환경에서는 파일 바이트 크기를 `3.5`로 나눈 보수적 추정치로 폴백한다.
- **경보 구간 (`classifyContextBand`)과 출력 대상:**
  - `< 25%` (`band = 0`): 경고 없음. 직전 캐시가 `25` 이상이었다면 `/compact`로 컨텍스트가 줄어든 상태이므로 캐시의 `contextBand`를 `0`으로 내려 재경보가 동작하게 한다.
  - `>= 25%` (`band = 25`): `[!NOTE]` 불필요한 파일 탐색·전체 로그 출력 중단 안내 (사용자 배너 + 모델 지시문 동시 주입).
  - `>= 30%` (`band = 30`): `[!WARNING]` 소단위 마무리 및 다음 세션 인계 준비 알림 (사용자 배너 + 모델 지시문 동시 주입).
  - `>= 35%` (`band = 35`): `[!CAUTION]` `# 🚨` 새 작업 중단·세션 전환 배너 + 6항목 경량 인계 포맷(승인 계획·현재 단계·변경 파일·테스트 증거·남은 불확실성·다음 1작업) 안내. 차단(`terminate`)하지는 않아 모델이 안전한 커밋과 인계 요약을 마무리할 수 있게 한다.

### 3.4 도배 방지 캐시, 출력 계약, 보안 불변식

1. **대화별 캐시 (`os.tmpdir()`):**
   - 저장 경로는 `path.join(os.tmpdir(), 'monster-agy-thinking-guard', '<sha256-24hex>.json')`으로 고정한다. `conversationId`를 SHA-256 해시로 변환하므로 경로 순회(`../` 등)가 원천 차단된다.
   - `{ phase, effort, contextBand }`를 저장해 같은 `{ phase, effort }`에서는 생각 레벨 안내를 1회만 출력한다. 차단(`terminate`)은 캐시로 건너뛰지 않고 매번 차단한다.
   - 컨텍스트 경보는 `band > cachedBand`일 때 1회 출력한다. 이미 `35%` 구간에 머무는 동안에는 같은 턴의 연속 도구 호출(`invocationNum > 1`)에서 도배하지 않고, 새 사용자 턴(`invocationNum === 1`)이 시작될 때만 35% 전환 리마인드를 다시 띄운다.
   - 캐시 읽기·쓰기 오류나 `transcriptPath` 미존재는 예외를 삼키고 안전하게 계속 진행한다.
2. **`PreInvocation` 출력 계약:**
   - **차단:** `{"injectSteps":[{"errorMessage":{"userMessage":"..."}}],"terminationBehavior":"terminate"}`를 `fs.writeSync(1, ...)`로 출력하고 종료 코드 `0`으로 종료한다.
   - **정상 통과(출력할 배너 없음):** 빈 stdout + 종료 코드 `0`으로 종료한다.
   - **안내/경고 통과:** `injectSteps`에 단일 `systemMessage` 항목을 넣어 `metadata.user_markdown`으로 사용자 배너를 표시하고, `terminationBehavior`는 `""`로 둔다. 생각 레벨 안내만 있을 때는 `systemMessage` 텍스트를 `""`로 비워 모델 토큰을 쓰지 않고, 컨텍스트 25%·30%·35% 경고가 포함될 때만 짧은 행동 지시문을 넣는다.
3. **구현 시 핫 리로드 안전 순서:**
   - `.agents/hooks.json`은 저장 즉시 현재 세션의 다음 모델 호출부터 적용된다. 따라서 `.agents/hooks/thinking-gate-agy.mjs` 구현과 테스트 GREEN 통과를 먼저 끝낸 뒤 마지막에 `.agents/hooks.json`에 등록한다.

---

## 4. 검증 및 리뷰 계획

### 4.1 자동 테스트 (RED → GREEN)
- 피처 테스트 파일: **`tests/workflow/GeminiThinkingContextGuard.test.ts`** (`pnpm wf ready-impl`의 슬러그 PascalCase 규칙 일치)
- 검증 항목:
  1. **`parseModelEffort`:** `agy models` 20종 전체(Gemini 4 Neon/Carbon/Hydrogen, Claude Opus/Sonnet 5.5, Orchestrator 3종), 괄호 표시명(`Gemini 4 Neon (XHigh)`), `max` 접미사, `auto`·빈 값·잘못된 타입 처리.
  2. **`resolveContextWindowTokens`:** Gemini 계열 `1,000,000`, Claude 계열 `200,000`, 미식별 모델 기본값 `1,000,000`.
  3. **`evaluateThinkingGuard`:** 6개 활성 phase 전체의 하한 미달(`below_min`), 추론 수준 미확인(`unknown_effort`), 일치(`match`), 초과(`above`) 및 `done`·`null` 무제한 판정.
  4. **`extractLatestTranscriptTokens` · `classifyContextBand`:** 최신 `PLANNER_RESPONSE`의 `input_tokens + cache_read_tokens` 추출, `/compact` 직후 토큰 감소 반영, 256 KiB 꼬리 초과 대형 출력 뒤 1 MiB 확장 스캔, 토큰 없는 파일 크기 폴백, 손상 JSON 라인 내성, 25%·30%·35% 경계값 판정.
  5. **프로세스 E2E (`runAgyThinkingGateHook`):**
     - `PreToolUse`: `wf start`(목표 `planning`: `xhigh`)·`wf ready-impl`/`wf rework`(목표 `implementation`: `high`)·`wf start-verification`(목표 `verification`: `high`)·`wf approve-plan`/`wf approve-pr`(목표 `medium`) 실행 시 `modelName`이 기준 미만 또는 미확인(`Orchestrator`·`auto`)이면 `deny` 차단, 기준 충족·일반 명령·`git commit -m "wf ready-impl"`은 빈 stdout + 종료 코드 `0` 통과
     - `PreInvocation`: `planning`에서 `medium`·`Orchestrator`·`auto` → `terminationBehavior: "terminate"` + `errorMessage` 차단 (캐시에 막히지 않고 반복 호출 시에도 계속 차단)
     - `PreInvocation`: `planning`에서 `xhigh` → 첫 호출 `[!TIP]` + `systemMessage: ""`, 두 번째 동일 호출 빈 stdout(중복 억제)
     - `PreInvocation`: `qa-setup`에서 `xhigh` → 첫 호출 `[!WARNING]` + `systemMessage: ""`, 이후 빈 stdout
     - `phase` 또는 모델 변경 시 배너 1회 재출력
     - `done` 및 상태 파일 없음 → 생각 레벨 제한 없이 빈 stdout 통과 (단 컨텍스트 25%/30%/35%는 정상 경보)
     - 컨텍스트 25% → `[!NOTE]`, 30% → `[!WARNING]`, 35% → `[!CAUTION]` + 6항목 경량 인계 포맷 + 모델 지시문 주입, 같은 턴(`invocationNum: 2`) 중복 억제 vs 새 턴(`invocationNum: 1`) 35% 리마인드, `/compact` 후 25% 미만 복귀 시 캐시 리셋 후 재경보
     - 경로 순회 문자가 섞인 `conversationId`(예: `../../escape`)가 격리된 임시 디렉터리 밖으로 파일을 쓰지 않는지 검증
     - `.agents/hooks.json` 실물에 `"thinking-context-guard"`가 `PreToolUse`(`matcher: "run_command"`)와 `PreInvocation`(평면 배열)로 등록되어 있고 대상 파일이 존재하는지 확인
- **QA 문서 생략:** `game/**` 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-qa`를 기록한다.

### 4.2 보안 점검 및 독립 코드 리뷰
- **보안 점검 (`/gstack-cso`):** `.agents/hooks/thinking-gate-agy.mjs`, `.agents/hooks/human-gates-agy.mjs`, `.agents/hooks.json`이 `CSO_PATHS` 대상이므로 `verification` 게이트 1에서 `/gstack-cso --diff --base <SHA>`를 실행하고 결과를 `docs/qa/gemini-thinking-context-guard-security-issues.md`에 기록한다.
- **독립 코드 리뷰 (게이트 2):** 확정 리뷰어인 **Gemini 독립 서브에이전트(`invoke_subagent`, `high+` 생각 레벨)**가 `git diff origin/main...HEAD`와 본 계획서를 기준으로 요구사항 누락, 버그, 타입 안전성, 비밀값·경로 안전성을 검토한다.

---

## 5. 사용자 검증에서 확인할 것 (수동 확인 목록)

1. 다음 단계 전이 명령(예: `qa-setup`에서 `wf ready-impl` 또는 `done`에서 `wf start`)을 목표 단계 최소 레벨 미만(`Medium`·`Low`·`Orchestrator`) 상태에서 실행하려 할 때 `PreToolUse` 훅이 상태 변경 전에 `deny`로 막고 전환 안내를 돌려주는지 확인한다.
2. 제한 단계 진행 중 `/model`을 권장 레벨 미만이나 `Orchestrator`로 바꿨을 때 `PreInvocation` 훅이 즉시 차단(`terminate`)하고 전환 안내 메시지를 띄우는지 확인한다.
3. 권장 레벨과 일치하는 모델로 전환했을 때 `[!TIP]` 안내가 1회만 뜨고, 다음 턴부터는 배너가 반복되지 않는지 확인한다.
4. 권장보다 높은 모델(예: `user-verification`에서 `XHigh`)을 유지했을 때 `[!WARNING]` 강조 안내가 1회 뜨고 정상 진행되는지 확인한다.
5. `done` 상태에서는 모델 레벨과 무관하게 차단되지 않는지 확인한다.
