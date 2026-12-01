# Antigravity 사람 게이트 채팅 키워드 승인 전환 (PR 1b 선행 소형 슬라이스)

- **날짜:** 2026-12-01
- **브랜치:** `feat/agy-chat-human-gates`
- **상태:** 계획 중
- **정본:** 없음 — Antigravity 사람 게이트 훅(`.agents/hooks/human-gates-agy.mjs`)의 승인 방식을 `force_ask` 터미널 확인창에서 채팅 키워드 검증(`lastUserInput`)으로 바꾸고, `CLAUDE.md`·`AGENTS.md`에 `기획시작` 진입 절차를 더한다. 운영 정본 3종(`ops-environment.md`, `ops-skill-routing.md`, `ops-gbrain.md`) 갱신은 예정된 PR 1c에서 반영한다.

---

## 1. 목표와 범위

PR 1a(`5f90e0b`)에서 도입한 `.agents/hooks/human-gates-agy.mjs`는 `wf start`·`approve-plan`·`approve-pr`·`rework` 실행 시마다 `force_ask`를 반환해 터미널 권한 확인창(`Requesting permission for: ...`)을 강제로 띄웠다. 실제 사용에서 두 가지 마찰이 확인되었다.

1. 새 작업을 물어보거나 요청했을 때 AI가 먼저 작업 가능 여부와 분할 여부를 분석·추천하고 사용자에게 **`기획시작`** 입력을 안내하지 않은 채 곧바로 `wf start`를 호출해 터미널 확인창만 떴다.
2. 사용자가 채팅으로 이미 명시적 승인 키워드(`기획시작` · `계획 승인` · `PR 승인` · `리워크`)를 입력했는데도, 같은 명령에 대해 `force_ask` 터미널 확인창이 중복으로 떴다.

이번 슬라이스는 **하네스 안전성과 사용성을 동시에 지키기 위해** 4종 사람 게이트 전체를 **채팅 키워드 기계 검증**으로 통일한다.

### 이번 슬라이스에 포함되는 것
- `.agents/hooks/human-gates-agy.mjs`:
  1. `PreToolUse` stdin의 `lastUserInput`을 검사해 **승인 키워드가 없는 무단 호출은 `deny`로 차단**하고, **일치하는 승인 키워드가 있으면 `빈 stdout + exit 0`으로 확인창 없이 통과**시킨다.
  2. `gh pr ready`와 `gh pr merge` 호출 시 현재 `.claude/workflow-state.json`의 `phase`를 읽어 **`phase !== "pr-ready"`이면 `deny`로 차단**한다. 사용자가 플랫폼의 `Always allow`를 켜 두어도 `PR 승인` 전 실수 머지가 원천 차단된다.
- `CLAUDE.md` 및 `AGENTS.md`: 사람 게이트 표에 **`기획시작` → `pnpm wf start <feature>`**를 추가하고, 새 작업 요청 시 **분석·추천 → 최종 대상 1개 선택·확정(재제안 포함) → `기획시작` 입력 후 실행** 흐름을 명시한다.
- `tests/workflow/AgyChatHumanGates.test.ts` 신설, `tests/workflow/helpers/WfSandbox.ts` 및 `tests/workflow/GeminiCoexistenceCore.test.ts` 갱신.

### 이번 슬라이스 범위 밖
- **Phase 1b (`feat/gemini-thinking-context-guard`):** 단계별 생각 레벨 및 컨텍스트 25%·30%·35% 감시 훅(`PreInvocation`). 이 슬라이스 머지 직후 진행한다.
- **Phase 1c (`feat/wf-reviewer-and-ops`):** 리뷰어 스위칭 CLI 및 운영 정본 3종 갱신.
- **이 슬라이스가 닫는 백로그 항목:** 없음. `F124`(`workflow.mjs`의 진행 중 phase 덮어쓰기 방지)는 CLI 자체 가드 과제이고, `F158`(장비별 AI 메모리 규칙 레포 이전)은 나머지 메모리 항목이 남아 있으므로 리팩터 7단계까지 열어 둔다.

---

## 2. 만드는 것과 동작 방식

### 2.1 쉬운 풀이 (이 슬라이스가 끝나면 달라지는 점)
- **시작 전 상담 → 대상 확정 → `기획시작` 흐름이 자리 잡는다:** 사용자가 *"다음 작업 체크해줘"*, *"백로그 XX 어때?"*, *"XX 해줘"*라고 말하면 AI는 브랜치를 바로 만들지 않고 진행 가능 여부, 선행 작업, 크기별 단일/분할 여부를 분석해 추천안을 제시한다. 후보가 여럿이거나 다른 작업으로 바꾸고 싶으면 사용자가 원하는 안을 고르거나 다시 제안해 **최종 실행 대상 1개(슬러그·범위)를 확정**하고, 그 대상을 기준으로 **`기획시작`**을 입력해야 브랜치 생성이 실행된다. 선택이 확정되지 않은 모호한 상태에서는 임의로 시작하지 않고 대상을 먼저 확인한다.
- **채팅 승인이 곧 실행 허가가 된다:** 사용자가 채팅에 `기획시작`, `계획 승인`, `PR 승인`, `리워크`를 입력하면 `human-gates-agy.mjs`가 직전 사용자 입력에서 해당 키워드를 확인하고 `force_ask` 확인창 없이 바로 통과시킨다.
- **무단 호출과 조기 머지를 훅이 원천 차단한다:** 승인 키워드 없이 네 명령 중 하나를 호출하거나, `pr-ready` 단계가 아닌 상태에서 `gh pr ready` · `gh pr merge`를 호출하면 훅이 `deny`로 막고 사유를 돌려준다.
- **커밋 메시지 자기잠금을 막는다:** `git commit -m "pnpm wf start 개선"`이나 `git commit -m "gh pr merge 차단"`처럼 커밋 설명에 명령 이름이 적힌 경우를 실제 명령 실행과 구분해 정상 통과시킨다.

### 2.2 사람 게이트 4종 ↔ 채팅 승인 키워드 매핑

| `wf` 서브커맨드 | 공식 키워드 | 허용 변형 | 미입력 시 훅 동작 (`deny`) |
|---|---|---|---|
| `start` | **`기획시작`** | `기획시작`, `기획 시작` | 작업 분석·추천 후 `기획시작` 입력을 먼저 안내하라고 차단 |
| `approve-plan` | **`계획 승인`** | `계획 승인`, `계획승인` | 계획 요약 후 `계획 승인` 입력을 먼저 받으라고 차단 |
| `approve-pr` | **`PR 승인`** | `PR 승인`, `PR승인` (대소문자 무관) | 검증 완료 요약 후 `PR 승인` 입력을 먼저 받으라고 차단 |
| `rework` | **`리워크`** | `리워크`, `버그, 구현 복귀`, `구현 복귀` | 사용자에게 `리워크` 입력을 먼저 받으라고 차단 |

### 2.3 `.agents/hooks/human-gates-agy.mjs` 세부 설계

1. **실행 명령 정밀 추출 — `extractWorkflowGateCommand(commandLine)` (순수 함수 export):**
   - 기존 정규식을 `deny`로 그대로 쓰면 `git commit -m "wf start 개선"` 같은 커밋 명령까지 차단해 작업자가 갇힌다.
   - 셸 명령 문자열을 따옴표 밖 구분자(`;`, `&&`, `||`, `|`, `\n`) 기준 세그먼트로 나누고, 서브셸(`` `...` ``, `$(...)`)과 셸 래퍼(`bash`, `sh`, `pwsh`, `powershell`, `cmd`)의 `-c`/`-lc`/`/c` 인자를 재귀적으로 검사한다.
   - 각 세그먼트의 첫 실행 명령이 `pnpm`/`npm`/`yarn`/`bun`의 `wf`, `node`의 `workflow.mjs`, 또는 직접 실행 `workflow.mjs`일 때만 뒤따르는 서브커맨드(`start`·`approve-plan`·`approve-pr`·`rework`)를 반환한다.
   - `start-verification`처럼 하이픈이 이어지는 일반 명령과 `git commit -m "..."` 같은 비실행 문자열 인자는 `null`을 반환해 통과시킨다.
2. **사용자 승인 키워드 판별 — `isExplicitApproval(lastUserInput, gateCommand)` (순수 함수 export):**
   - `lastUserInput`에 `<USER_REQUEST>...</USER_REQUEST>` 태그가 있으면 그 내부 텍스트만 추출해 `<ADDITIONAL_METADATA>`·`<USER_SETTINGS_CHANGE>`로 인한 오탐을 막는다. 태그가 없으면 원문을 그대로 사용한다.
   - **오탐 방어:** 추출한 사용자 요청에 물음표(`?`, `？`)가 포함되어 있거나, 키워드 뒤에 조사(`이`·`가`·`은`·`는`·`을`·`를`·`에`·`의`·`로`·`도`·`만`·`이란`·`이라고`·`라는`·`없이`·`안`·`말고`·`못`·`전`·`후`)가 이어지는 설명·불만·질문 문장(예: *"기획시작 을 입력하라는 안내가 먼저 나와야하는데"*, *"기획시작이 안 나와"*, *"계획 승인 전에 다시 보자"*)은 승인으로 인정하지 않는다.
   - **허용 형태:** 각 줄 또는 문장/구두점 절에서 해당 명령의 키워드가 단독으로 쓰였거나, 절 끝에 위치하거나, 짧은 수행 어미(`해줘`·`해주세요`·`하자`·`합시다`·`합니다`·`할게`·`할게요`·`진행`·`부탁`)만 뒤따를 때 승인으로 인정한다.
   - **교차 게이트 차단:** 예를 들어 `기획시작`을 입력한 턴에서 AI가 `wf approve-pr`을 호출하면 `gateCommand`와 키워드가 다르므로 차단한다.
3. **조기 Draft 해제·머지 차단 — `extractPrPublishCommand(commandLine)` (순수 함수 export):**
   - 위 세그먼트·셸 래퍼 파서를 그대로 재사용해 실행 명령이 `gh` (`gh.exe` 포함)이고 서브커맨드가 `pr ready` 또는 `pr merge`인지 검출한다(`gh pr create --draft`, `gh pr view`, `git commit -m "gh pr merge"` 등은 `null`로 통과).
   - 검출되면 저장소 루트(`payload.workspacePaths[0] || payload.cwd || fallback`)의 `.claude/workflow-state.json`에서 현재 `phase`를 읽는다. 상태 파일이 없거나 파싱에 실패하거나 `phase !== "pr-ready"`이면 `{"decision":"deny","reason":"..."}`로 차단한다. `phase === "pr-ready"`일 때만 빈 stdout + 종료 코드 `0`으로 통과한다.
4. **반환 계약 및 Windows 샌드박스 고려:**
   - **승인 키워드 일치 / `pr-ready` 상태의 `gh pr ready|merge`:** 반드시 **빈 stdout + 종료 코드 `0`**으로 종료한다. Phase 0 실증에서 확인한 대로 `{"decision":"allow"}`는 샌드박스 밖 임의 명령 승인까지 우회할 위험이 있으므로 쓰지 않는다.
   - *(참고 — Windows `.git/index.lock` · 네트워크 실측)* `approve-plan`·`approve-pr`·`rework`는 `.git` 쓰기·네트워크가 없어 샌드박스 안에서 확인창 없이 즉시 실행된다. `wf start`와 `gh pr ready`/`gh pr merge`는 `BypassSandbox: true`가 필요하지만, 사용자가 플랫폼 기본 승인창에서 명령별로 1회 "Always allow"를 지정하면 이후 확인창 없이 실행되며, 앞단에서 이 훅이 무단 호출(`기획시작` 미입력)과 조기 머지(`phase !== "pr-ready"`)를 `deny`로 원천 차단한다.
   - **승인 키워드 미일치 또는 조기 머지:** `{"decision":"deny","reason":"..."}`를 동기 출력(`fs.writeSync(1, ...)`)하고 종료 코드 `0`으로 종료한다.
   - **stdin JSON 파싱 실패 등 비정상 입력:** 복구 경로를 막지 않도록 안전 폴백으로 `force_ask`를 유지한다.
   - 직접 실행 가드(`isDirectExecution`)를 두어 테스트에서 순수 함수를 직접 import할 때 `main()`이 실행되지 않게 한다.

### 2.4 규칙 문서 변경 (2개)
1. **`CLAUDE.md`:**
   - 워크플로우 명령 표의 `pnpm wf start <feature>` 주체를 `사용자 트리거(기획시작)→AI`로 고친다.
   - 사람 게이트 표에 **`기획시작` | `pnpm wf start <feature>`** 행을 추가하고, 새 작업 요청 시 바로 `wf start`를 실행하지 않고 진행 가능 여부·선행 작업·크기별 단일/분할 여부를 분석·추천한 뒤 **사용자 선택·재제안을 거쳐 최종 대상 1개(슬러그·범위)를 확정하고 `기획시작`을 입력받아 실행**한다는 규칙을 적는다(대상이 모호하면 임의로 시작하지 않고 먼저 확정한다).
   - 현재 여유: 의무 독서 예산 **1,727자 여유**, `GEMINI.md` 24 KB 한도 **4,188바이트 여유**이므로 수정 후에도 두 예산 한도를 넉넉히 지킨다.
2. **`AGENTS.md`:**
   - 사람 트리거 목록에 `기획시작` → `pnpm wf start <feature>`를 추가해 `CLAUDE.md`와 어긋나지 않게 맞춘다.

---

## 3. 검증 및 리뷰 계획

### 3.1 자동 테스트 (RED → GREEN)
- 피처 테스트 파일: **`tests/workflow/AgyChatHumanGates.test.ts`**
  1. `extractWorkflowGateCommand`: 4종 명령(pnpm/npm/node/대소문자/공백 경로/따옴표/체이닝/리다이렉션/서브셸/셸 래퍼 `bash -lc 'pnpm wf "approve-pr"'`) 검출 및 일반 명령(`start-verification`·`status`)·커밋 메시지(`git commit -m "pnpm wf start 개선"`) 비검출 검증.
  2. `isExplicitApproval`: 4종 공식 키워드·띄어쓰기 변형·짧은 어미·`<USER_REQUEST>` 래퍼 통과 vs 미입력·조사 결합(`기획시작이`, `기획시작 을`)·의문문(`?`)·부정/조건(`없이`, `전에`, `하지 마`)·타 게이트 키워드 교차 사용 차단 검증.
  3. `extractPrPublishCommand`: `gh pr ready` · `gh pr merge`(체이닝·셸 래퍼·플래그 포함) 검출 및 `gh pr create --draft` · `gh pr view` · `git commit -m "gh pr merge"` 비검출 검증.
  4. 프로세스 E2E(`runAgyHumanGateHook`): 미승인 4종 호출 → `deny` + 안내 사유, 승인 키워드 포함 4종 호출 → 빈 stdout(`""`) + 종료 코드 `0`, 교차 키워드 호출 → `deny`, `phase !== "pr-ready"`에서 `gh pr ready`/`gh pr merge` → `deny`, `phase === "pr-ready"`에서 `gh pr ready`/`gh pr merge` → 빈 stdout, 커밋 메시지 내 명령어 문자열 → 빈 stdout, stdin 파싱 실패 → `force_ask`.
- 기존 테스트 갱신:
  - `tests/workflow/helpers/WfSandbox.ts`: `runAgyHumanGateHook`에 `lastUserInput` 전달 옵션 추가.
  - `tests/workflow/GeminiCoexistenceCore.test.ts`: §4의 `human-gates-agy.mjs` 단언을 새 채팅 승인 계약에 맞게 갱신.
  - `tests/workflow/ClaudeMdSplit.test.ts`: 기존 의무 독서 예산(`<= 38,000`자)과 `GEMINI.md` 24 KB(`<= 24,000`바이트) 단언이 그대로 통과하는지 통합 검사로 확인.
- QA 문서 생략: `game/**` 변경이 없으므로 `qa-setup`에서 `pnpm wf skip-qa "game/** 변경 없는 Antigravity 사람 게이트 훅·규칙 슬라이스"`를 기록한다.

### 3.2 보안 점검 및 독립 코드 리뷰
- **보안 점검 (`/gstack-cso`):** `.agents/hooks/human-gates-agy.mjs`가 `CSO_PATHS`에 해당하므로 `verification` 게이트 1에서 `/gstack-cso --diff --base <SHA>`를 실행하고 결과를 `docs/qa/agy-chat-human-gates-security-issues.md`에 남긴다.
- **독립 코드 리뷰 (게이트 2):**
  - **권장 리뷰어:** **Gemini 독립 서브에이전트(`invoke_subagent`, `high`+ 생각 레벨)** — 변경 범위가 소형(핵심 파일 4~5개, diff ~250줄 이하)이므로 빠르고 비용 효율적인 Gemini 독립 서브에이전트를 권장한다. *(계획 승인 시 GPT/Codex 리뷰를 원하시면 변경 가능합니다.)*

---

## 4. 사용자 검증에서 확인할 것 (수동 확인 목록)

1. 이 PR의 `approve-pr` 단계에서 사용자가 채팅으로 **`PR 승인`**을 입력했을 때 `human-gates-agy.mjs`의 `force_ask` 확인창 없이 `wf approve-pr`이 통과하는지 확인한다.
2. 새 작업 요청(예: *"다음 작업 체크해줘"*)을 보냈을 때 AI가 먼저 분석·추천과 `기획시작` 안내를 출력하고, `기획시작` 없이 `wf start`를 호출하려 하면 훅이 `deny`로 차단하는지 확인한다.
3. 사용자가 **`기획시작`**을 입력한 뒤 다음 슬라이스(Phase 1b)를 시작할 때 `human-gates-agy.mjs`의 `force_ask`가 뜨지 않는지 확인한다.
