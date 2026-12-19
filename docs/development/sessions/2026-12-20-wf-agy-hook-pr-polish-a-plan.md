# Antigravity 훅 승인 키워드 통일 · `;;` 질문 예외 · 하향 승인 턴 보완 계획 (`F176a`)

- **작성일:** 2026-12-20
- **브랜치:** `feat/wf-agy-hook-pr-polish-a`
- **백로그:** `F176a` (활성 대기열 `F176` 1차 분할 · 후속 `F176b`는 `wf-agy-hook-pr-polish-b`)
- **상태:** 완료 (`feat/wf-agy-hook-pr-polish-a`, PR #141)
- **코드 리뷰어:** `gpt` (`gpt-6.3-astra`, `high`) — 확정 (`pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`workflow/README.md`](../workflow/README.md) · [`workflow/planning.md`](../workflow/planning.md) · [`workflow/user-verification.md`](../workflow/user-verification.md) · [`spec/ops-environment.md`](../spec/ops-environment.md) — 사람 게이트 승인 키워드 공백 엄격 제거(`기획시작`·`기획승인`·`PR승인`·`리워크`) 및 `;;` 질문 프리픽스 생각 레벨 예외 반영

---

## 1. 문제와 목표

Antigravity 훅 운영 과정에서 세 가지 반복 마찰이 확인되었다.

1. **승인 키워드 표기 불일치와 공백 허용 혼선:** `기획시작`은 붙여 쓰고 `계획 승인`·`PR 승인`·`구현 복귀`는 띄어 쓰는 구조라 입력할 때마다 띄어쓰기를 의식해야 하고, 기획 단계 시작(`기획시작`)과 기획 단계 승인(`계획 승인`)의 어휘도 갈려 있다.
2. **하향 승인 턴 1회 조회 차단 틈:** `planning`(`xhigh`)에서 사용자가 `High`로 전환한 뒤 승인 키워드를 입력하면 첫 호출(`invocationNum === 0`)만 `qa-setup(high)` 기준으로 완화된다. 이때 에이전트가 전이 직전 상태 확인(`wf status` 등)을 한 번만 먼저 호출해도 상태 파일은 아직 `planning`이므로 바로 다음 호출(`invocationNum === 1`)에서 `planning(xhigh)` 기준으로 즉시 중단된다.
3. **낮은 생각 레벨에서의 단순 질문 차단:** 현재 단계의 최소 생각 레벨보다 낮은 모델에서 간단한 상태·코드 질문만 하고 싶어도 `PreInvocation` 훅이 모든 입력을 일괄 중단하므로, 단순 질문 때문에 매번 상위 모델로 전환해야 한다.

### 성공 기준

- 사람 게이트 승인 키워드 4종(보조 1종 포함)을 공백 없는 3~4자 단독 일치(`기획시작`·`기획승인`·`PR승인`·`리워크`·`구현복귀`)로 엄격 통일하고, 공백 포함 입력과 구 키워드(`계획 승인`·`계획승인`)를 모두 거부한다.
- 하향 승인 턴(`planning` → `qa-setup`)에서 1회 사전 조회 유예(`invocationNum === 0`·`1`)를 허용해 상태 확인 후 즉시 전이하는 흐름이 끊기지 않게 하되, `invocationNum >= 2`와 누락(`null`)은 여전히 `planning(xhigh)` 기준으로 차단해 무제한 우회를 막는다.
- `<USER_REQUEST>` 최신 블록 본문이 `;;`로 시작하는 질문 입력은 `PreInvocation` 생각 레벨 차단을 건너뛰되, 생각 레벨 배너 캐시를 오염시키지 않고 컨텍스트 경보(25%·30%·35%)를 유지하며, `PreToolUse` 편집 잠금 훅(`gate-scripts-agy.mjs`)과 전이·사람 게이트 훅(`thinking-gate-agy.mjs`·`human-gates-agy.mjs`)으로 질문 중 파일 수정·단계 전이·게이트 실행을 기계적으로 차단한다.
- 연관 루트 지침(`CLAUDE.md`·`GEMINI.md`·`AGENTS.md`), 정본 문서 4종, 워크플로 회귀 테스트 전체가 새 계약과 일치하며 `pnpm wf verify`와 문서 예산 상한(`GEMINI.md` 24KB · 의무 독서 38,000자 · 절차 문서 13,575자)을 통과한다.

### 범위 밖 (비목표)

- **`F176b`(`wf-agy-hook-pr-polish-b`):** `PR승인` 이후 상태 확정(`git add`·`commit`·`push`) 단일 스크립트 통합(안 B)과 `human-gates-agy.mjs` 화이트리스트 개편, `pr-ready.md` 절차 변경은 관심사 분리와 보안 경계 집중 리뷰를 위해 후속 슬라이스로 분리한다.
- **`.claude/workflow-state.json` 동기화 정책(`F10`):** 이번 범위에서 제외한다.
- **일반 한국어 서술 명사:** `.claude/workflow.mjs`·`.claude/typecheck.mjs`·`docs/development/spec/ops-cocos-assets.md`·`docs/development/spec/ops-environment.md` §3 표처럼 채팅 트리거 키워드가 아니라 일반 명사로 쓰인 "계획 승인"·"PR 승인" 문구는 건드리지 않는다.

---

## 2. 대안 비교와 설계 결정

### 2.1 분할 여부 (`F176a` / `F176b` 분할 채택)

| 대안 | 장점 | 단점 | 채택 여부 |
|---|---|---|---|
| **단일 PR (`F176` 일괄)** | 머지 횟수 1회 | 키워드 치환(15+ 파일)과 `PR승인` 단일 커밋 스크립트(보안 민감 신규 실행 파일·`git` 화이트리스트)가 한 PR에 섞여 파일 상한(5~8개 핵심)과 관심사 분리 원칙을 넘김 | 기각 |
| **`2a` / `2b` 분할 (`F176a` 선행)** | 이번 PR은 채팅 입력 판별·생각 레벨 훅 1개 관심사에 집중하고, 후속 `F176b`는 새 키워드(`PR승인`) 기준 단일 커밋 스크립트 보안 경계만 독립 리뷰 가능 | PR 2회 | **채택** |

### 2.2 하향 승인 턴 `invocationNum` 유예 범위

| 대안 | 동작 | 평가 | 채택 여부 |
|---|---|---|---|
| **A. 기존 유지 (`invNum === 0` 한정)** | 첫 호출 1회만 완화 | 에이전트가 전이 전 상태 조회(`wf status`)를 1회만 먼저 불러도 `invNum === 1`에서 즉시 중단되어 사용자 마찰이 반복됨 | 기각 |
| **B. 1회 사전 조회 유예 (`invNum <= 1`)** | 하향 승인 턴(`planning` + `기획승인`)에서 `invNum === 0`·`1`만 목표 단계(`qa-setup: high`)로 완화하고 `invNum >= 2`·`null`은 `planning(xhigh)`로 복귀 차단 | 상태 확인 1회 → `wf approve-plan` 흐름을 매끄럽게 수용하면서 `High` 모델로 계획 문서를 장시간 편집하는 우회를 상수 1개로 단순하게 차단 | **채택** |
| **C. 트랜스크립트 도구 이력 검사** | 직전 도구가 읽기 전용일 때만 완화 | Antigravity 트랜스크립트 기록 형식과 flush 시점에 강결합되고 무한 조회 우회를 유발해 과설계 | 기각 |
| **D. 턴 전체 완화 (`invNum` 제한 해제)** | 하향 승인 턴 전체 통과 | 계획 문서 누락 실패 후 `High` 모델로 계획 문서 전체를 작성·수정하는 우회가 열려 기존 보안 불변식을 깸 | 기각 |

### 2.3 `;;` 질문 예외의 `ThinkingVerdict` 및 파일 편집 차단 범위

| 결정 항목 | 대안 비교 | 채택 결정 |
|---|---|---|
| **입력 언랩 방식** | 단순 `lastUserInput.trimStart().startsWith(';;')`는 Antigravity의 `<USER_REQUEST>\n;; ...\n</USER_REQUEST>` XML 래퍼에서 항상 실패 | `shell-parser-agy.mjs`의 `extractLatestUserRequest`를 내보내(`export`) 최신 `<USER_REQUEST>` 블록 본문만 추출한 뒤 앞쪽 ASCII 공백·탭·줄바꿈 제거 후 `;;` 시작 여부 판별 |
| **반환 상태(`ThinkingVerdict`)** | `unrestricted` 재사용 시 `handlePreInvocation`이 `cached.phase`·`cached.effort`를 `null`로 초기화해 다음 정상 턴에서 단계 배너가 중복 출력됨 | 전용 상태 `status: 'question_bypass'`(`deferBanner: true`)를 반환해 생각 레벨 배너와 캐시를 건드리지 않고 통과하며, 컨텍스트 경보(25%·30%·35%)만 독립 유지 |
| **질문 턴 파일 편집 보호** | `gate-scripts-agy.mjs`를 그대로 두면 `implementation`·`verification` 단계에서 낮은 모델로 `;;` 질문 중 에이전트가 `edit_file`·`write_file`을 호출할 때 차단되지 않음 | `gate-scripts-agy.mjs`에서 기존 상시·단계 잠금 검사 직후 `isQuestionBypassInput(payload.lastUserInput)`이 참이면 모든 파일 쓰기·편집 도구를 `deny` 차단(`;;` = 읽기 전용 질문 계약) |

---

## 3. 구현 설계

### 3.1 공용 입력 판별 모듈 (`.agents/hooks/shell-parser-agy.mjs`)

> **쉬운 풀이:** 채팅 입력에서 승인 키워드를 읽을 때 띄어쓰기를 완전히 금지하고 `계획 승인`을 `기획승인`으로 바꾸며, `;;`로 시작하는 질문 입력을 안전하게 가려내는 공용 판별 함수를 추가한다.

- **`GATE_RULES` 엄격 갱신:**
  - `start`: `keyword: '기획시작'`, `pattern: /^기획시작$/`
  - `'approve-plan'`: `keyword: '기획승인'`, `pattern: /^기획승인$/`, `denyReason`의 `'계획 승인'` 2곳을 `'기획승인'`으로 교체
  - `'approve-pr'`: `keyword: 'PR승인'`, `pattern: /^pr승인$/i`, `denyReason`의 `'PR 승인'` 2곳을 `'PR승인'`으로 교체
  - `rework`: `keyword: '리워크'`, `pattern: /^(?:리워크|구현복귀)$/`
- **`extractLatestUserRequest(rawInput)` 내보내기(`export`):**
  - 기존 내부 함수를 그대로 `export`해 다중 `<USER_REQUEST>` 블록 중 최신 블록만 선택하고, 닫히지 않은 태그·중첩 태그·교차 태그·바깥 평문 혼입 시 원문 전체를 돌려주는 방어 로직을 승인 판별과 `;;` 질문 판별이 공유한다.
- **`resolveExplicitApproval(lastUserInput)` 길이 상한 축소:**
  - 공백 제거로 5종 키워드가 모두 3~4자(`리워크` 3자, `기획시작`·`기획승인`·`PR승인`·`구현복귀` 4자)가 되므로 `normalized.length < 3 || normalized.length > 4`로 범위를 좁히고 JSDoc을 갱신한다.
- **`isQuestionBypassInput(lastUserInput)` 신규 내보내기(`export`):**
  - 비문자열·빈 문자열이면 `false`.
  - `const latest = extractLatestUserRequest(lastUserInput);`
  - `return latest.replace(/^[ \t\r\n]+/, '').startsWith(';;');`
  - **경계 동작:**
    - 평문 `;; 질문`, `  ;;질문`, XML 래퍼 `<USER_REQUEST>\n;; 질문\n</USER_REQUEST>\n<ADDITIONAL_METADATA>...</ADDITIONAL_METADATA>`, 다중 블록 중 마지막 블록이 `;; 질문`인 경우 `true`.
    - 앞 블록만 `;; 질문`이고 마지막 블록이 일반 요청·공백인 경우, `<ADDITIONAL_METADATA>;; 질문</ADDITIONAL_METADATA>`만 있는 경우, 닫히지 않은/중첩/바깥 평문 혼입 태그, 단일 세미콜론(`; 질문`), 비-ASCII 공백 선행(`\u00A0;; 질문`, `\u3000;; 질문`)은 모두 `false`.

### 3.2 생각 레벨 가드 훅 (`.agents/hooks/thinking-gate-agy.mjs`)

> **쉬운 풀이:** `;;`로 시작하는 질문은 낮은 생각 레벨에서도 대화 시작 차단을 건너뛰게 하고, `planning`에서 `High`로 낮춰 `기획승인`을 입력한 턴에는 상태 조회 1회 후 전이할 수 있도록 최대 2번째 호출(`invocationNum === 1`)까지 유예한다.

- **신규 타입·상수:**
  - `ThinkingQuestionBypass`: `{ status: 'question_bypass'; sourcePhase: string | null; phase: string | null; actual: EffortLevel | null; modelLabel: string; deferBanner: true }`를 `ThinkingVerdict` 유니언에 추가한다.
  - `const MAX_DOWNGRADE_APPROVAL_INVOCATION = 1;` 상수를 둔다.
  - `isQuestionBypassInput`을 `shell-parser-agy.mjs`에서 import한다.
- **`evaluateThinkingGuard(phaseOrState, modelName, opts = {})` 변경:**
  1. **0단계 (`;;` 질문 예외 입구 분기):** `isQuestionBypassInput(opts.lastUserInput)`이 참이면 상태 파일 유무·단계·모델 레벨·`invocationNum`과 무관하게 즉시 `ThinkingQuestionBypass`를 반환한다.
  2. **1단계 (하향 승인 턴 유예):** `isDowngrade`일 때 `invNum === 0` 조건을 `invNum !== null && invNum <= MAX_DOWNGRADE_APPROVAL_INVOCATION`으로 완화한다.
     - `planning` + `High` + `기획승인`: `invNum === 0`·`1`은 `qa-setup(high)` 기준 `match` + `deferBanner: true`로 통과. `wf approve-plan`이 실행돼 `phase`가 `qa-setup`이 되면 그다음 호출은 `GATE_START_PHASES['approve-plan']` 불일치로 일반 분기를 타 `qa-setup [!TIP]`을 출력한다. 반대로 전이 없이 `invNum >= 2`에 도달하거나 `invNum === null`이면 일반 분기(`planning: xhigh`)로 복귀해 즉시 차단한다.
     - `planning` + `Medium` + `기획승인`: `invNum === 0`·`1` 모두 `qa-setup(high)` 기준 미달로 즉시 차단한다.
     - `planning` + `XHigh` + `기획승인`: `invNum === 0`·`1`은 `deferBanner: true`로 보류, 전이 후 `qa-setup [!WARNING]` 출력.
     - 상향 승인(`done`/`missing` → `planning`, `user-verification` → `implementation`)과 동일 레벨 승인(`user-verification` → `pr-ready`)의 `applyTarget` 조건은 기존과 동일하게 유지한다.
- **`handlePreInvocation(payload)` 변경:**
  - `thinkingVerdict.status === 'question_bypass'`는 `deferBanner: true`이므로 2번 생각 레벨 배너 분기의 `else if (!thinkingVerdict.deferBanner)`에 자연스럽게 걸려 배너 출력과 캐시(`cached.phase`·`cached.effort`) 갱신을 모두 건너뛴다.
  - 3번 컨텍스트 사용량 감시(25%·30%·35% 승격, 35% 새 턴 리마인드, `/compact` 하락 커밋)는 `question_bypass` 턴에서도 동일하게 동작한다.
- **`evaluateTransitionGuard` (`PreToolUse`) 유지:**
  - `evaluateThinkingGuard(targetPhase, modelName)`를 `opts` 없이 호출하므로 `;;` 질문 턴이라도 낮은 생각 레벨에서 `wf` 전이 명령(`start`·`approve-plan`·`ready-impl`·`start-verification`·`approve-pr`·`rework`)을 호출하면 기존대로 `deny` 차단한다.

### 3.3 편집 잠금 훅 (`.agents/hooks/gate-scripts-agy.mjs`) 및 사람 게이트 훅 (`.agents/hooks/human-gates-agy.mjs`)

> **쉬운 풀이:** `;;` 질문 턴에 에이전트가 실수로 파일을 고치지 못하도록 편집 도구 호출을 차단하고, 사람 게이트 훅의 안내 문구도 공백 없는 `PR승인`으로 맞춘다.

- **`.agents/hooks/gate-scripts-agy.mjs`:**
  - `shell-parser-agy.mjs`에서 `isQuestionBypassInput`을 import한다.
  - `main()`에서 기존 `editDenialReasonForFile(root, targetPath, getPhase)` 루프 직후, `if (isQuestionBypassInput(payload.lastUserInput))`이면 아래 사유로 `deny`한다.
    - ``⛔ [GATE] `;;` 질문 턴에서는 파일을 생성하거나 수정할 수 없습니다. 파일을 수정하려면 `;;` 없이 현재 단계 권장 생각 레벨에서 요청하세요.``
  - 상시 금지 파일(`.claude/workflow-state.json`, `game/assets/**/*.meta`)이나 비허용 단계 코드 파일은 기존 사유가 먼저 표시되고, `implementation`·`verification` 단계 코드나 `planning`·`done` 문서 등 원래 편집 가능한 파일에 대한 `;;` 질문 중 수정 시도도 전부 `deny`된다. `lastUserInput`이 없는 기존 호출·테스트는 영향이 없다.
- **`.agents/hooks/human-gates-agy.mjs`:**
  - L661 `pr-ready` 외 단계 `gh pr ready`/`merge` 차단 문구의 `'PR 승인'`을 `'PR승인'`으로 교체한다.
  - JSDoc·주석 4곳의 `` `PR 승인` ``을 `` `PR승인` ``으로 함께 갱신한다.

### 3.4 루트 지침 · 정본 문서 · 활성 대기열 동기화

> **쉬운 풀이:** 에이전트와 사용자가 읽는 지침 문서, 워크플로 절차 문서, 다음 작업 대기열을 새 키워드(`기획승인`·`PR승인`·`구현복귀`)와 `;;` 질문 규칙에 맞게 갱신한다.

- **루트 지침 3종:**
  - [`CLAUDE.md`](../../../CLAUDE.md): 사람 게이트 표와 Draft PR 문구의 `계획 승인` → `기획승인`, `PR 승인` → `PR승인`, `구현 복귀` → `구현복귀`.
  - [`GEMINI.md`](../../../GEMINI.md): 7번 규칙을 3~4자 순수 키워드 단독(`기획시작`·`기획승인`·`PR승인`·`리워크`·`구현복귀`)으로 갱신하고, `기획승인` 턴 첫 도구 호출(필요 시 상태 조회 1회까지 유예)과 `;;` 질문 프리픽스 예외(읽기 전용, 파일 편집·전이 차단 유지) 안내를 간결하게 반영한다.
  - [`AGENTS.md`](../../../AGENTS.md): `계획 승인` → `기획승인`, `PR 승인` → `PR승인`.
- **정본 문서 4종 (`wf canon-done` 선언 대상):**
  - [`docs/development/workflow/README.md`](../workflow/README.md): 표·본문 키워드 `기획승인`·`PR승인` 통일 및 `;;` 질문 프리픽스 생각 레벨 예외 설명 1문장 추가.
  - [`docs/development/workflow/planning.md`](../workflow/planning.md): 나가는 게이트 키워드 **`기획승인`**으로 변경.
  - [`docs/development/workflow/user-verification.md`](../workflow/user-verification.md): `PR승인`으로 변경.
  - [`docs/development/spec/ops-environment.md`](../spec/ops-environment.md): 기본 워크플로우 절의 사람 게이트 키워드를 `기획승인`·`PR승인`으로 변경.
- **활성 대기열 ([`docs/development/next-up.md`](../next-up.md)):**
  - `§0 연속 후속`에 후속 분할 슬라이스 `F176b` (`wf-agy-hook-pr-polish-b`) 행을 등록해 선행 완료 대상(`F176a`)과 이어받을 맥락(`PR승인` 상태 확정 단일 커밋·푸시 스크립트 통합 안 B + `human-gates-agy.mjs` 화이트리스트/보안 경계 + `pr-ready.md`·`GEMINI.md` 7번 규칙 동기화)을 명시한다.
  - `§1 추천 작업`의 `F176` 행은 `F176a`로 범위를 맞춘 뒤 `pr-ready`에서 아카이브로 이동한다.

---

## 4. 테스트 및 검증 계획

### 4.1 신규 RED 테스트 (`tests/workflow/WfAgyHookPrPolishA.test.ts` + `WfSandbox.ts`)

- **`tests/workflow/helpers/WfSandbox.ts`:** `AgyGateHookOptions`에 `lastUserInput?: unknown`을 추가하고 `runAgyGateHook`이 전달 시 `payload.lastUserInput`에 포함하도록 보강한다.
- **`tests/workflow/WfAgyHookPrPolishA.test.ts` (신설, `qa-setup` RED 확인 대상):**
  1. **공백 엄격 제거 및 `기획승인` 통일:** `기획시작`·`기획승인`·`PR승인`·`pr승인`·`리워크`·`구현복귀` 단독(평문 및 `<USER_REQUEST>` XML 래퍼) 통과 검증, 공백 포함 변형(`기획 시작`·`기획 승인`·`PR 승인`·`구현 복귀`) 및 구 키워드(`계획 승인`·`계획승인`) 전면 거부 검증, `GATE_RULES`의 `keyword`·`denyReason`·`human-gates-agy.mjs` 조기 머지 차단 사유 검증.
  2. **하향 승인 턴 1회 조회 유예:** `planning` + `High` + `기획승인`에서 `invocationNum === 0`·`1` 모두 통과(`deferBanner: true`, 빈 stdout), `invocationNum === 2` 및 누락(`undefined`)에서 `planning` 기준 `terminate` 차단, `invocationNum === 1` 시점에 `qa-setup`으로 전이된 경우 `invocationNum === 2`에서 `qa-setup [!TIP]` 1회 출력, `planning` + `Medium` + `기획승인`은 `0`·`1` 모두 즉시 차단 검증.
  3. **`;;` 질문 프리픽스 `PreInvocation` 예외 및 캐시 보존:**
     - `isQuestionBypassInput` 단위 테스트(평문·선행 공백·XML 래퍼·다중 `<USER_REQUEST>` 최신 블록 우선·앞 블록만 `;;` 차단·닫히지 않은/중첩/바깥 평문 혼입 태그 차단·단일 `;` 및 비-ASCII 공백 선행 차단).
     - `planning`(`medium`·`auto`·누락)과 `implementation`(`low`·`medium`)에서 `;;` 질문 입력 시 `invocationNum === 0`·`1`·`undefined` 모두 `terminate` 없이 통과, 생각 레벨 배너 생략 및 기존 `v: 2` 캐시(`phase`·`effort`) 보존, 25%·35% 컨텍스트 경보 독립 출력 검증.
     - `;;` 질문 직후 일반 입력(비-`;;`)을 같은 낮은 레벨로 보내면 즉시 차단, 원래 충족 레벨로 복귀하면 캐시 유지 덕분에 배너 중복 미발생 검증.
  4. **`;;` 질문 턴 `PreToolUse` 가드 유지 검증:**
     - `gate-scripts-agy.mjs`: `implementation` 단계 코드 파일(`game/assets/scripts/logic/Foo.ts`)과 `planning`·`done` 단계 문서(`docs/development/sessions/notes.md`)에 대해 `;;` 질문 턴(`lastUserInput` 평문·XML 래퍼)에서 `edit_file`·`write_file` 호출 시 `deny` 차단 검증(기존 `workflow-state.json`·`.meta` 상시 차단 사유 우선 유지 포함).
     - `thinking-gate-agy.mjs --event=PreToolUse` 및 `human-gates-agy.mjs`: `;;` 질문 턴에서 낮은 모델의 `wf ready-impl`·`wf start-verification` 차단 및 4종 사람 게이트(`;; 기획시작` 포함) `deny` 차단 검증, 읽기 명령(`pnpm wf status`) 통과 검증.
  5. **실물 문서 정합성:** `CLAUDE.md`·`GEMINI.md`·`AGENTS.md`·`workflow/README.md`·`workflow/planning.md`·`workflow/user-verification.md`·`spec/ops-environment.md`의 새 키워드 및 `;;` 안내 일치 검증.

### 4.2 기존 테스트 동기화 (`implementation` 단계)

- [`tests/workflow/AgyChatHumanGates.test.ts`](../../../tests/workflow/AgyChatHumanGates.test.ts) — 구 키워드·공백 허용 케이스를 거부 목록으로 이동하고 새 키워드로 갱신.
- [`tests/workflow/AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts) — 구 키워드 교체, `planning + High + 기획승인` `invocationNum === 1` 유예·`2` 차단 계약 갱신, 실물 정합성 단언(`구현복귀`·`GEMINI.md` 문구) 동기화.
- [`tests/workflow/BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts) · [`tests/workflow/GeminiCoexistenceCore.test.ts`](../../../tests/workflow/GeminiCoexistenceCore.test.ts) · [`tests/workflow/WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts) — 구 키워드(`계획 승인`·`PR 승인`)를 `기획승인`·`PR승인`으로 교체.

### 4.3 QA 생략 및 수동 확인 목록 (`skip-qa`)

`game/**` 변경이 없는 훅·문서 슬라이스이므로 `qa-setup`에서 `skip-qa`를 적용하고 아래 항목을 사용자 검증 단계에서 수동 확인한다.

- [ ] `planning` 단계나 `implementation` 단계에서 모델을 `Medium`으로 전환한 뒤 `;; 지금 변경된 파일이 몇 개야?`를 입력하면 차단 없이 답변하고, `;;` 없이 일반 질문을 보내면 즉시 `terminate`로 차단되는지 확인한다.
- [ ] `user-verification` 단계에서 구 키워드 `PR 승인`(공백 포함)을 입력하면 훅이 차단하고, 새 키워드 `PR승인`(공백 없음)을 입력하면 정상 승인되는지 확인한다.
- [ ] 다음 슬라이스(`F176b`) 착수 시 `planning`에서 `High`로 전환 후 `기획승인`을 입력할 때 상태 확인 후 `wf approve-plan`이 중단 없이 통과하는지 확인한다.

### 4.4 보안 점검 (`/cso`) 및 리뷰어 안내

- `.agents/hooks/**` 변경이 포함돼 `CSO_PATHS` 대상에 해당한다(개발 단계 기본 선택 — 요청 시 `/gstack-cso` 실행).
- **코드 리뷰어 (확정):** 보안 경계 훅 4개 파일 변경의 교차 모델 독립 검증을 위해 **`gpt` (`gpt-6.3-astra`, `high`)**로 확정하고 `pnpm wf set-reviewer gpt`에 기록했다.
- **이번 승인 시 키워드 주의:** 이번 슬라이스 코드가 아직 구현되기 전이므로 **`planning` → `qa-setup` 전환 승인 입력은 현행 훅 기준인 `계획 승인`**을 입력해야 한다(구현 후 `user-verification` → `pr-ready`부터 새 키워드 `PR승인` 적용).
