# GPT↔Gemini 리뷰어 스위칭 CLI, Vitest 출력 경량화 및 운영 정본 갱신

- **날짜:** 2026-12-05
- **브랜치:** `feat/wf-reviewer-and-ops`
- **상태:** 계획 초안 — 독립 설계 리뷰 1차 반영 · 과잉 방어 단순화 (승인 대기)
- **권장 리뷰어:** `gpt` (`codex exec`, 오류·할당량 소진 시 Gemini 독립 서브에이전트 자동 폴백 — 사용자 선택 대기)
- **정본:** [`spec/ops-environment.md`](../spec/ops-environment.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) — Antigravity 설치·Context7 3.8 ID·스킬 다이어트·리뷰어 스위칭 및 자동 폴백·Vitest 경량 실행 규칙·gbrain 다중 세션 잠금 대응을 반영한다. CLI 런타임 규칙은 `.claude/lib/reviewer.mjs`·`.claude/lib/vitest-compact.mjs`·`.claude/workflow.mjs`와 그 JSDoc이 소유한다.

---

## 1. 목표와 배경

Claude Code와 Antigravity(Gemini) 공존 로드맵의 **Phase 1c** 슬라이스다. Phase 1a(공존 코어 하네스, `5f90e0b`), 선행 보강 두 건(`27b39ea` 채팅 키워드 승인 전환·`91308eb` 샌드박스 라우팅과 `gbrain-sync.mjs`), Phase 1b(생각 레벨·컨텍스트 감시 훅, `8460754`), 후속 보강 한 건(`867eb59` 한정 자동 승인·CLI 배너·승인 턴 판정)까지 완료된 상태에서 남은 세 가지 운영 공백을 닫는다.

1. **리뷰어 선택·폴백 상태의 비정형 관리:** 1달 테스트용 GPT(Codex) ↔ Gemini 독립 리뷰 스위칭 결과가 대화나 인수인계 메모에만 남아 있다. 그래서 세션이 바뀌거나 GPT 할당량 소진으로 Gemini로 폴백할 때 현재 슬라이스의 확정 리뷰어와 전환 사유를 `wf status`로 바로 확인할 수 없다.
2. **단건 Vitest 호출의 출력 토큰 낭비:** 통합 검사(`.claude/lib/verify.mjs`)는 결과를 1줄 요약으로 압축하지만, `.claude/workflow.mjs`의 `runVitest()` 3곳(`ready-impl`, `qaDocClean`, `check-links`)은 `stdio: "inherit"`로 vitest 전체 출력을 그대로 흘려보낸다. 또한 `ready-impl`은 `status === 0`만 거부하므로 실행기 오류(`ENOENT` 등)를 RED 통과로 오인할 구멍이 있다.
3. **운영 정본 3종의 Antigravity 미반영:** `ops-environment.md`·`ops-skill-routing.md`·`ops-gbrain.md`가 Claude Code·Codex 기준으로만 적혀 있다(`ops-gbrain.md` §6.2의 `gbrain-sync.mjs`는 `91308eb`에서 이미 반영됨). 새 장비 세팅, Context7 3.8 고정 ID, 스킬 다이어트, PowerShell `codex exec` 표준 입력 주의사항, `gbrain` 다중 세션 잠금 누락 대응이 정본에 빠져 있다.

### 성공 기준
- `pnpm wf set-reviewer <gpt|gemini> [--fallback "<사유>"]` 및 `--clear`로 `.claude/workflow-state.json` 최상위 선택 필드를 안전하게 기록·삭제하고, `wf status`와 `start-verification`에서 현재 리뷰어와 폴백 사유를 한 줄로 확인할 수 있다.
- `runVitest()` 3곳(`ready-impl`, `qaDocClean`, `check-links`)이 `--reporter=dot` 기반으로 통과 시 1줄 요약, 실패 시 노이즈를 걷은 핵심 오류 최대 40줄과 요약 줄을 출력하며, 실행기 미실행이나 위험 인자 전달 시 `ready-impl`이 RED로 오인하지 않고 차단한다.
- 운영 정본 3종과 `CLAUDE.md`·`GEMINI.md`가 Antigravity 공존 기준과 일치하고, 모든 문서 예산(`GEMINI.md` 확장 ≤ 24,000B, 의무 독서 예산 ≤ 38,000자, 절차 문서 합계 ≤ 13,575자)과 링크·기존 테스트를 통과한다.

### 이번 슬라이스 범위 밖 (비목표)
- **절차 문서 6종(`docs/development/workflow/*.md`) 수정:** 현재 합계가 13,490자(상한 13,575자, 여유 85자)이며, 절차 정문화와 스킬 다이어트 15줄 체크리스트 분산 내장은 로드맵 **Phase 2 (4·5단계)**에서 일괄 처리한다.
- **`F126` (`check-links`·`check-qa`의 vitest 기동 자체 제거):** `LinkCheck.ts`·`QaDoc.ts`를 `.claude/lib/`로 이관하는 작업이라 PR 범위가 커진다. 이번 슬라이스는 출력 경량화만 수행하고 `F126`은 열어 둔다.
- **`F125`·`F128` (`workflow.mjs` 전체의 biome·tsc 편입):** 기존 `workflow.mjs`는 얇은 배선만 수정하고, 새 순수 로직은 `.claude/lib/*.mjs`(`// @ts-check`)로 분리해 정적 검사를 받는다.
- **`F116` (정본 전체의 과거 이력 서사 소급 제거):** 이번 슬라이스에서 새로 추가·수정하는 절과 이력 줄에만 현행 문서 작성 규칙을 적용한다(`docs-references.md` §13).
- **`session-check-agy.mjs` `gbrain` 잠금 15초 오탐 제거:** 로드맵 완료 후 후속 과제로 분리해 둔다.
- **`tests/workflow/fixtures/fake-pnpm.mjs`·`tests/workflow/helpers/WfSandbox.ts` 변경:** 기존 `--outputFile` 기반 통합 검사/단건 검사 구분 계약과 `WF_*` 환경변수 허용 목록 계약을 유지하기 위해 건드리지 않는다.

### 백로그 3종 확인 결과
- `docs/development/backlog.md` (게임): 관련 항목이 없다.
- `docs/development/backlog-implement.md` (코드): `F125`·`F126`·`F128`·`F130`·`F163`을 확인했고 모두 범위 밖으로 열어 둔다(`F126`은 출력 토큰 비용만 부분 완화한다).
- `docs/development/backlog-docs.md` (문서): `F85`·`F86`·`F116`·`F121`을 확인했고 모두 범위 밖으로 열어 둔다.
- **이 슬라이스가 닫는 백로그 항목:** 없음(Antigravity 공존 로드맵 Phase 1c 슬라이스).

---

## 2. 대안 비교와 핵심 결정

1. **리뷰어 상태 필드 위치 — `verification` 바깥 최상위 선택 필드 채택**
   - `freshState()`에는 키를 두지 않고, `set-reviewer` 호출 시에만 `reviewer`와 `reviewer_fallback_reason`을 기록한다(`cso_commit`·`qa_skip_reason`과 동일한 방식이다).
   - 이유: `verification` 안에 넣으면 참·거짓 판정(`Object.values(verification).every(Boolean)`)과 충돌하고, `freshState()`에 넣으면 기존 상태 구조를 기대하는 테스트나 Claude 전용 흐름에 불필요한 키가 생긴다. 1달 테스트 뒤 해지할 때도 원복 비용이 없다.
2. **`runVitest()` 경량화 방식 — `--reporter=dot` + 파이프 캡처 채택 (JSON `--outputFile` 기각)**
   - 기각 이유: `tests/workflow/fixtures/fake-pnpm.mjs`와 `WfSandbox.test.ts`는 `--outputFile` 유무로 통합 검사(`verify.mjs`)와 단건 `runVitest()`(`qaDocClean`)를 구분한다. `qaDocClean`이 `--outputFile`을 넘기면 `WF_SHIM_FAIL=vitest` 테스트가 통합 검사가 아닌 QA 판정에서 먼저 실패한다.
   - 채택: `runVitest()`는 `--outputFile` 없이 `--reporter=dot`으로 실행하고 `stdout`·`stderr`를 캡처해 순수 포맷터(`.claude/lib/vitest-compact.mjs`)로 압축한다. 호출부 3곳의 시그니처도 그대로 유지해 `DocLinks.test.ts`의 소스 정규식 가드(`"check-links"() ... runVitest(["tests/logic/DocLinks.test.ts"])`)를 보존한다.
3. **`status` 출력 위치 — `formatGateLines` 무변경, `formatReviewerLine` 별도 1줄 출력**
   - `WorkflowDiet.test.ts`가 `formatGateLines`의 반환 배열을 직접 검증하므로 `formatGateLines`는 건드리지 않는다. 대신 `workflow.mjs`의 `status()`(`code editable:` 다음 줄)와 `start-verification`(`printGateLines` 다음 줄)에서 `formatReviewerLine(s)`를 출력한다. `status`의 마지막 줄 계약(`절차: \`pnpm wf steps <phase>\``)도 그대로 유지된다.

---

## 3. 만드는 것과 바꿀 파일 (총 9개 — 신설 3, 수정 6)

### 3.1 `.claude/lib/reviewer.mjs` (신설, `// @ts-check`)
> **쉬운 풀이:** 이번 작업의 코드를 GPT가 볼지 Gemini가 볼지, 그리고 GPT 오류로 Gemini로 바꿨다면 왜 바꿨는지를 안전하게 읽고 쓰고 한 줄로 보여 주는 도우미다.

- **상수:** `VALID_REVIEWERS = ['gpt', 'gemini']`(소문자 정확 일치만 허용), `SET_REVIEWER_PHASES = new Set(['planning', 'qa-setup', 'implementation', 'verification'])`(`user-verification`·`pr-ready`·`done`에서는 리뷰가 끝났거나 슬라이스가 종료되어 차단), `MAX_FALLBACK_REASON_LENGTH = 200`을 정의한다.
- **제어문자 판별·정제:** 기본 개행·C0 제어문자(`0x00~0x1f`, `0x7f`)만 `charCodeAt`으로 판별해 출력 줄바꿈 주입을 막고 `biome`의 `noControlCharactersInRegex` 경고를 피한다(상태 파일은 로컬 `workflow.mjs`만 쓰므로 C1·`\u2028`/`\u2029`까지는 두지 않는다).
- **`parseSetReviewerArgs(args)`:** 로드맵 원안의 단일 형식만 받아 `{ kind: 'clear' }` 또는 `{ kind: 'set', reviewer, fallbackReason }`을 반환한다.
  - `['--clear']`: 여분 인자가 없으면 `{ kind: 'clear' }`.
  - `[reviewer]`: `fallbackReason: null`.
  - `[reviewer, '--fallback', reason]`: 따옴표로 감싼 단일 사유 인자만 받는다. 앞뒤 공백을 제거한 사유가 비어 있거나, 기본 제어문자를 포함하거나, 200자를 넘으면 오류를 낸다.
  - 그 밖의 인자 개수·순서 오류·미지원 리뷰어·알 수 없는 옵션은 `사용법: set-reviewer <gpt|gemini> [--fallback "<사유>"] | set-reviewer --clear`와 함께 오류를 낸다.
- **`applyReviewerAction(state, action)`:** `clear`일 때 `reviewer`와 `reviewer_fallback_reason`을 모두 삭제한다. `set`일 때는 `state.reviewer`를 기록하고, `fallbackReason !== null`이면 `state.reviewer_fallback_reason`을 기록하며, `null`이면 기존 `reviewer_fallback_reason`을 삭제해 재지정 뒤 낡은 폴백 사유가 남지 않게 한다.
- **`formatReviewerLine(state)`:** 상태 파일의 리뷰어 정보를 한 줄로 돌려준다.
  - `reviewer`가 `undefined`·`null`이면 `리뷰어: 미지정`을 반환한다.
  - `reviewer`가 `'gpt'`·`'gemini'`가 아니면 원시 문자열을 출력하지 않고 `리뷰어: 미지정 (알 수 없는 값)`을 반환한다.
  - `reviewer_fallback_reason`이 문자열이면 기본 제어문자를 공백으로 치환한 뒤 앞뒤 공백을 제거하고, 비어 있지 않을 때만 `리뷰어: gemini (폴백: <사유>)` 형태로 반환한다(문자열이 아니거나 비어 있으면 폴백 표시 생략).

### 3.2 `.claude/lib/vitest-compact.mjs` (신설, `// @ts-check`)
> **쉬운 풀이:** `ready-impl`·`check-qa`·`check-links`가 테스트를 실행할 때 길게 쏟아지는 vitest 로그에서 통과하면 1줄만, 실패하면 진짜 오류 줄과 요약만 짧게 추려 보여 주고, 허용되지 않은 경로·옵션·셸 문자가 섞이면 실행 전에 막는 도우미다.

- **계약 명시(JSDoc):** `runCompactVitest`·`validateVitestArgs`는 내부 호출부 3곳 전용으로 **POSIX `/` 구분자를 쓰는 저장소 상대 테스트 파일 경로(`tests/.../*.test.ts`)만** 받는다. Windows 역슬래시(`\`), 드라이브 문자(`:`), `-`로 시작하는 플래그는 허용하지 않는다.
- **상수:** `VITEST_DETAIL_LINES = 40`(`verify.mjs`의 `DETAIL_LINES`와 동일), 테스트 경로 패턴 `SAFE_TEST_PATH_RE = /^tests\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.test\.ts$/`를 정의한다.
- **`validateVitestArgs(extraArgs)`:** 비어 있지 않은 배열의 모든 인자가 `SAFE_TEST_PATH_RE`를 만족하고 `/`로 나눈 세그먼트에 `..`·`.`·빈 문자열이 없는지 검증한다. 이 단일 규칙으로 셸 메타문자(`& | ; < > ( ) ^ % ! $ \` " ' \ : = @ 공백 제어문자`), 레포 밖 경로 순회(`../`), 임의 옵션(`--config`, `--setupFiles`, `--globalSetup` 등)을 모두 차단한다.
- **`buildVitestArgs(extraArgs)`:** 항상 `['exec', 'vitest', 'run', '--reporter=dot', ...extraArgs]`를 반환한다.
- **`stripAnsi(text)`:** ANSI CSI·OSC 이스케이프 시퀀스를 제거하고 `\r\n`·`\r`을 `\n`으로 정규화한다.
- **`formatCompactVitest({ status, stdout, stderr, error, extraArgs, env, maxLines = 40 })`:**
  - **재실행 명령(`rerun`):** `pnpm exec vitest run <extraArgs> --reporter=dot`을 만든다. `env?.WF_QA_DOC`이 주어지면 `WF_QA_DOC=<rel>`(PowerShell: `$env:WF_QA_DOC='<rel>'; ...`) 안내를 함께 붙여 `describe.runIf(WF_QA_DOC)`가 건너뛰어져 거짓 통과하는 실수를 막는다.
  - **실행기 미실행(`notRun: true`, `exitStatus: null`, `stream: 'stderr'`):**
    - `error?.code === 'ENOENT'` 또는 `!error && stdout.trim() === '' && (status === 9009 || status === 127)`이면 `실행기 \`vitest\`를 실행할 수 없다(\`pnpm\` 경로 확인)`을 출력한다.
    - `error?.code === 'ENOBUFS'`이면 `pnpm` 경로 안내와 분리해 `출력이 너무 커서 잘렸다 — \`<rerun>\`으로 직접 확인한다`를 출력한다.
    - 그 밖의 `error`나 `status === null`(시그널 종료)은 해당 오류 메시지 또는 비정상 중단 안내를 출력한다.
  - **통과(`status === 0`, `stream: 'stdout'`):** `stdout`에서 엄격 앵커(`/^\s*(?:Test Files|Tests|Duration)\s{2,}\S/` 또는 `/^\s*Duration\s+\d/`)에 맞는 요약 줄만 뽑아 `  vitest: 통과 · ...` 1줄을 반환한다. 요약 줄이 없으면(`fake-pnpm` 등 빈 출력) 빈 배열을 반환한다.
  - **실패(`status !== 0`, `stream: 'stderr'`):** Vitest 3.x `--reporter=dot`은 `FAIL`·단언 실패 본문을 `stderr`로, `RUN`·진행 점·요약 표를 `stdout`으로 보낸다. 따라서 **`stderr` 본문을 먼저 두고 `stdout`의 잔여 비노이즈 줄을 뒤에 붙인다.**
    - **노이즈 필터(`isNoiseLine`) 오탐 방지:** `stderr`에서는 빈 줄과 유니코드 장식선(`/^[⎯─━═]{6,}$/`, ASCII `-` 제외)만 제거해 diff의 `- x`, `- s`, `---`, `- ---`, `------`를 단 한 줄도 지우지 않는다. `stdout`에서는 이에 더해 `RUN v...` 배너, `Start at` 줄, 순수 dot 진행 줄(`[.·×✓✔]`를 1개 이상 포함한 `/^[.·×✓✔x-]+$/` 또는 `/^[.·×✓✔\s]+$/`)만 제거한다.
    - **요약 줄 분리 보존:** `stdout`(없으면 `stderr` 끝부분)에서 엄격 앵커(`/^\s*(?:Test Files|Tests|Errors|Duration)\s{2,}\S/`)로 요약 줄을 따로 떼어 둔다. 본문이 `Math.max(1, maxLines - tailSummary.length)`를 넘으면 앞쪽 본문 + `…N줄 생략` + `tailSummary` + `  다시 돌려 보기: <rerun>` 순으로 출력한다.
- **`runCompactVitest({ root, extraArgs, env, spawn, maxLines })`:** `validateVitestArgs`에 실패하면 `spawn`을 호출하지 않고 `notRun: true`, `exitStatus: null` 결과를 반환한다. 통과하면 `{ ...process.env, ...env, NO_COLOR: '1', FORCE_COLOR: '0' }`, `encoding: 'utf8'`, `shell: true`, `maxBuffer: 64 * 1024 * 1024`로 실행해 `formatCompactVitest` 결과를 돌려준다(`spawn` 인자 주입으로 단위 테스트 가능).

### 3.3 `.claude/workflow.mjs` (수정 — 최소 배선)
> **쉬운 풀이:** 위 두 도우미를 `pnpm wf` 명령에 연결하고, `approve-plan`이나 `invalidate`가 골라 둔 리뷰어를 실수로 지우지 않게 유지하며, 실행기 오류가 테스트 실패(RED)나 깨진 링크로 잘못 보고되지 않게 막는다.

- `set-reviewer` 명령을 추가한다. 상태를 읽은 뒤 `SET_REVIEWER_PHASES` 포함 여부를 검사하고, `parseSetReviewerArgs(args)`와 `applyReviewerAction(s, action)`을 적용해 저장한 다음 결과 1줄을 출력한다.
- `resetVerification(state)`는 `reviewer`와 `reviewer_fallback_reason`을 건드리지 않는다. 따라서 `planning`에서 지정한 리뷰어가 `approve-plan`·`start-verification`·`invalidate`·`rework`를 거쳐도 유지되고, `wf start`나 `set-reviewer --clear`에서만 제거된다.
- `status()`는 `code editable:` 다음 줄에, `start-verification`은 `printGateLines(s, cs, gates)` 다음 줄에 `formatReviewerLine(s)`를 출력한다.
- `runVitest(extraArgs = [], env = {})`는 `runCompactVitest`를 호출해 반환된 줄을 해당 스트림(`stdout` 또는 `stderr`)에 출력하고 `exitStatus`(`number | null`)를 반환한다.
  - `check-links`는 `runVitest(["tests/logic/DocLinks.test.ts"])` 호출 형태를 그대로 유지해 `DocLinks.test.ts` 정규식 가드를 보존한다. 반환값이 `null`이면 `vitest를 실행하지 못해 링크 검사를 수행할 수 없습니다.`로 실패하고, 그 외 비-0이면 기존 깨진 링크 안내를 출력한다.
  - `qaDocClean`은 반환값이 `!== 0`이면 `false`를 반환해 `null` 포함 모든 실패를 차단한다.
  - `ready-impl`은 반환값이 `null`이면 실행 실패(또는 잘못된 테스트 경로)로 차단하고, `0`이면 RED가 아님으로 차단하며, 그 외 0이 아닌 정수 종료 코드에서만 RED 통과로 처리한다.

### 3.4 운영 정본 3종 및 루트 규칙 파일 (수정 — 5개)
> **쉬운 풀이:** 새 장비에서 Antigravity를 설치하고, 리뷰어를 전환·폴백하고, `gbrain` 잠금 충돌이나 `vitest` 긴 출력을 다루는 기준을 공식 문서에 한 번에 맞춘다.

| 파일 | 수정 내용 | 제약 확인 |
|---|---|---|
| `docs/development/spec/ops-environment.md` | 머리말 이력 줄을 갱신한다. 설치 순서 요약에 Antigravity 경로를 병기한다. §2에 `./setup --host agy --no-browser`, Windows `gstack-browse`의 `node_modules` 정션 1회 연결(`New-Item -ItemType Junction`), 미사용 스킬 `skills-disabled/` 분리 보관을 추가한다. §3에 `agy plugin import claude`를 추가한다. §4에 Context7 `/websites/cocos_creator_manual_en/3.8` ID와 Antigravity Streamable HTTP 설정(`https://mcp.context7.com/mcp`, `agy mcp add context7 https://mcp.context7.com/mcp`, `~/.gemini/config/mcp_config.json`)을 추가한다. §5에 `GEMINI.md`·`.geminiignore`·`.agents/` 안내를 추가한다. | 기존 §1~§6 절 번호를 보존한다. `sessions/`·`docs/temp/` 링크를 넣지 않는다. |
| `docs/development/spec/ops-skill-routing.md` | 머리말 이력 줄을 갱신한다. Antigravity 스킬 다이어트·조건부 호출 기준(`gstack-cso`·`gstack-browse`, `superpowers:systematic-debugging`, `/grill-me` 종료 조건)을 추가한다. 독립 코드 리뷰어 스위칭(`pnpm wf set-reviewer`), Windows PowerShell `"" \| codex exec` 표준 입력 EOF 주의(잠금 파일 `pnpm-lock.yaml`·`.meta`·생성 에셋 제외), Gemini 독립 서브에이전트(`invoke_subagent`), **GPT → Gemini 자동 폴백(`> [!WARNING]` + `# 🔄` 배너 + `wf set-reviewer gemini --fallback` + 리뷰 문서 기록)**, 2차 재리뷰 전환 옵션을 추가한다. Vitest 출력 경량화(`pnpm wf verify`, 단일 파일 `--reporter=dot`) 규칙을 추가한다. | `ops-environment.md` §2·§3 포인터만 두고 설치 절차를 중복 복사하지 않는다. |
| `docs/development/spec/ops-gbrain.md` | 머리말 이력 줄을 갱신한다. §4.8을 신설해 `agy mcp add gbrain bun <홈>/gbrain/src/cli.ts serve`(실물 `agy mcp add --help` 확인 완료: `<name> <commandOrUrl> [args...]`)를 적는다. `## 5.` 제목에서 `(전부 2026-07-25에 겪음)`을 덜어내(`## 5. 알려진 함정`, 외부 앵커 참조 0건 확인) 신규 항목과의 날짜 불일치를 없애고, §5.10을 신설해 다중 세션 PGLite 잠금 시 후발 세션 무음 누락과 Antigravity `[!CAUTION]` 경고 배너 정책, PID 종료 뒤 호스트별 재기동 차이(일부 MCP 호스트는 동기화 중 즉시 재기동하기도 하지만 Antigravity `agy` 세션은 자동 재기동되지 않아 §6.2와 모순되지 않게 구분 서술)를 적는다. §6.2 재연결 안내를 Claude Code·Antigravity 공용(`/mcp` 재연결, 불가 시 새 세션 시작 후 `sources_status` 확인)으로 보강한다. (`gbrain-sync.mjs` 일괄 절차는 기존 내용을 유지한다.) | 기존 §1·§3·§4·§5·§6·§8 절 번호를 보존한다(§2·§7 빈 번호 유지). |
| `GEMINI.md` | 5번 샌드박스 라우팅의 순수 조회·전이 목록에 `set-reviewer`를 추가한다. 8번 항목으로 전체 검사 `pnpm wf verify`와 단일 파일 `pnpm exec vitest run <파일> --reporter=dot` 1줄 규칙을 추가한다. | 확장 바이트 실측 `22,650B → 예상 ~23,050~23,130B` (`CLAUDE.md` 한글 UTF-8 3B 추가분 포함, 상한 `24,000B`, 여유 ~870~950B). |
| `CLAUDE.md` | 워크플로 명령 표에 `pnpm wf set-reviewer <gpt\|gemini> [--fallback "<사유>"]` (`--clear`) 1행을 추가한다. | 의무 독서 예산 실측 `36,539자 → 예상 ~36,640자` (상한 `38,000자`, 여유 ~1,360자). |

### 3.5 `tests/workflow/WfReviewerAndOps.test.ts` (신설)
> **쉬운 풀이:** 새로 만든 리뷰어 명령, Vitest 요약·보안 필터, 운영 문서 정합성이 깨지지 않도록 자동 검사한다.

- **파일명 규칙:** `workflow.mjs`의 `testFilePath`가 슬러그 `wf-reviewer-and-ops`에 대해 찾는 `tests/workflow/WfReviewerAndOps.test.ts`로 생성한다(`node:child_process` 직접 import 금지 — `WorkflowDiet` W1 준수).
- **단위 테스트 (`reviewer.mjs`):**
  - `parseSetReviewerArgs`: `gpt`·`gemini`, `--fallback "<사유>"`, `--clear`, 그리고 오류 케이스(인자 누락, 미지원 값·대문자 `GPT`, `--fallback` 빈 값·공백·개행/C0 제어문자·200자 초과·여분 인자, 순서 오류, `--clear` 여분 인자)를 검증한다.
  - `applyReviewerAction`: 최초 설정, 폴백 포함 설정, 폴백 없는 재설정 시 `reviewer_fallback_reason` 삭제, `--clear` 시 두 키 모두 삭제를 검증한다.
  - `formatReviewerLine`: 미설정, `gpt`, `gemini (폴백: ...)`, 비문자열·빈 문자열 폴백 무시, 기본 제어문자 치환, 손상된 `reviewer` 값의 원시 출력 차단을 검증한다.
- **단위 테스트 (`vitest-compact.mjs`):**
  - `validateVitestArgs`·`buildVitestArgs`: 정상 POSIX 경로(`tests/.../*.test.ts`) 통과 및 `--reporter=dot` 고정 삽입, 빈 배열·경로 순회(`../`)·Windows 역슬래시(`\`)·드라이브 문자(`:`)·`tests/` 외부 경로·플래그(`--config=...`, `--reporter=...`, `--setupFiles=...`)·셸 메타문자(`;`, `&`, `|`, `$`, `` ` ``, `%`, `^`, `!`, `"`, `'`, 공백, `\n`) 차단 및 `spawn` 미호출을 검증한다.
  - `formatCompactVitest`·`runCompactVitest`(가짜 `spawn` 주입): 통과 시 1줄 요약(`stdout`), 빈 `stdout`(`fake-pnpm`) 시 무출력, ANSI 제거, `stderr` 우선 결합 순서, `stderr` diff 줄(`- x`, `- s`, `---`, `- ---`, `------`) 및 깨진 링크(`파일:줄 → 대상`) 보존, `stdout` 배너·dot·`Start at` 제거, 40줄 초과 시 `…N줄 생략` + 하단 `Test Files`/`Tests`/`Duration` 요약 보존, `WF_QA_DOC` 재실행 안내 포함, `ENOENT`·`9009`·`127`·`ENOBUFS`(분리 메시지)·시그널 `null`의 `notRun: true`·`exitStatus: null`을 검증한다.
- **샌드박스 E2E (`WfSandbox` `makeRepo`·`runWf`, 헬퍼 무변경):**
  - 기본 상태에 `reviewer` 키가 없는지 확인한다.
  - `planning`~`verification`에서 `set-reviewer` 정상 기록, `status` 한 줄 표시, `--clear` 제거, 비허용 phase(`user-verification`·`pr-ready`·`done`) 거부를 검증한다.
  - `approve-plan`·`start-verification`·`invalidate`·`rework` 이후 `reviewer`·`reviewer_fallback_reason` 유지와 `start-verification` 출력의 `리뷰어:` 줄을 검증한다.
  - `status` 마지막 줄 계약(`절차: \`pnpm wf steps <phase>\``) 유지와 `check-links`·`check-qa` 정상 실행을 검증한다.
  - `makeRepo` 뒤 `workflow-state.json`의 `feature`를 직접 패치(`demo$evil`처럼 Windows 파일명 허용 문자이면서 셸 메타문자를 포함한 이름과 해당 테스트 파일 생성, 및 `../evil` 경로 순회)해 `ready-impl`이 RED 통과로 오인하지 않고 차단하는지 검증한다(`ENOENT` 등 실행기 미존재는 `runWf`의 `WF_*` 환경변수 제한 때문에 위 단위 테스트에서 검증한다).
- **실물 문서 정합성 테스트:**
  - `ops-environment.md`: `/websites/cocos_creator_manual_en/3.8`, `https://mcp.context7.com/mcp`, `setup --host agy`, `skills-disabled/`, `agy plugin import claude` 포함을 확인한다.
  - `ops-skill-routing.md`: `set-reviewer`, `"" | codex exec`, 자동 폴백 배너(`[!WARNING]`·`# 🔄`), `--reporter=dot`, `systematic-debugging` 포함을 확인한다.
  - `ops-gbrain.md`: `§4.8`(`agy mcp add gbrain`), `§5.10`(다중 세션 잠금 무음 누락), `§6.2` Antigravity 재연결 안내 포함과 기존 절 번호(`## 1.`, `## 3.`, `## 4.`, `## 5.`, `## 6.`, `## 8.`) 보존을 확인한다.
  - `GEMINI.md`의 `set-reviewer`·`--reporter=dot` 포함 및 확장 후 24,000B 이하, `CLAUDE.md` 명령 표의 `set-reviewer` 포함을 확인한다.

---

## 4. 독립 설계 리뷰 반영 기록 (1차, 2026-12-05)

- **리뷰어:** 읽기 전용 독립 서브에이전트(`research`, 새 컨텍스트) — Critical 0, Major 5, Minor 6.
- **반영 요약:**
  - **Major 1:** `WfSandbox.ts`의 `WF_*` 환경변수 제한을 반영해 `ENOENT`·`notRun` 검증은 `runCompactVitest` 가짜 `spawn` 단위 테스트에 두고, `ready-impl` E2E는 `workflow-state.json` 직접 패치(`demo$evil`, `../evil`)로 조정했다.
  - **Major 2:** `SAFE_VITEST_ARG_RE` 단일 정규식을 `SAFE_TEST_PATH_RE`(`tests/.../*.test.ts` 경로 전용, `..`·`\`·`:`·`-` 시작 옵션 전면 차단)로 강화했다.
  - **Major 3:** Vitest 3.x `--reporter=dot`의 스트림 분리(`stderr` 본문, `stdout` 진행·요약)에 맞춰 실패 시 `stderr` 우선 결합 규칙을 명시했다.
  - **Major 4:** `isNoiseLine`에서 diff 줄(`- x`, `- s`, `---`, `- ---`, `------`) 오탐 가능성을 제거하고 요약 줄 앵커를 2칸 이상 패딩으로 엄격화했다.
  - **Major 5:** `ops-gbrain.md` §5.10과 §6.2의 재기동 서술을 호스트별로 구분하고 `## 5.` 제목의 날짜 불일치를 정리했으며, `agy mcp add --help` 실물 출력으로 `<name> <commandOrUrl> [args...]` 문법을 확인했다.
  - **Minor 반영:** `ENOBUFS` 메시지 분리, `check-links`의 `null` 오류 문구 분리, `qaDocClean` 재실행 안내에 `WF_QA_DOC` 포함, `GEMINI.md` 확장 바이트 추정치·커밋 연대기·URL 실값·한국어 문체를 보정했다.
  - **의도적 단순화 (사용자 선택, 과잉 방어 3건 제외):** ① `--fallback=<사유>` 이중 문법과 다단어 `--` 토큰 분기를 빼고 로드맵 원안 `--fallback "<사유>"` 단일 형식으로 고정했다. ② `runVitest`는 내부 3곳에서만 테스트 경로를 넘기므로 다중 리포터 플래그 허용을 빼고 `SAFE_TEST_PATH_RE` + `--reporter=dot` 고정으로 축소했다. ③ 로컬 상태 파일 특성상 C1(`0x80~0x9f`)·`\u2028`/`\u2029` 제어문자와 `formatReviewerLine`의 200자 절단은 제외하고 개행·C0 제어문자만 차단한다.

---

## 5. 검증 및 위험 요소

- **적용 게이트:** `meta` 없음, `fullTypecheck` 없음, **`cso` 적용**(`.claude/workflow.mjs`, `.claude/lib/reviewer.mjs`, `.claude/lib/vitest-compact.mjs`), `qa` 생략(`game/**` 변경 없음 → `wf skip-qa`), **`canon-done` 3건**(`ops-environment.md`, `ops-skill-routing.md`, `ops-gbrain.md`).
- **주의할 기존 제약:**
  - `tsconfig.tests.json` 대상이 ES2020이므로 `Object.hasOwn`을 쓰지 않는다(Biome 자동 치환 회피).
  - `DocLinks.test.ts` 정규식 가드(`"check-links"() ... runVitest(["tests/logic/DocLinks.test.ts"])`)와 정본 → 결정 기록 링크 금지(`sessions/`·`docs/temp/` 링크 0건)를 반드시 지킨다.
  - `tests/workflow/WfReviewerAndOps.test.ts`는 `ready-impl` RED 게이트를 통과하도록 `qa-setup`에서 먼저 작성해 의도한 미구현 원인으로 실패함을 확인한다.
- **미검증·수동 확인 잔여:**
  - macOS 장비 및 실제 Windows 대화형 `agy` TUI의 `/mcp` 재연결 동작은 이번 슬라이스의 자동 테스트 범위 밖이다(`ops-gbrain.md` §6.2에는 `/mcp` 재연결, 불가 시 새 세션 시작 두 경로를 함께 안내한다).
- **롤백 방법:** 1달 테스트 뒤 리뷰어 스위칭이 불필요해지면 `.claude/lib/reviewer.mjs`와 `workflow.mjs`의 `set-reviewer` 배선·출력 3곳만 제거하면 된다. 최상위 선택 필드라 기존 상태 파일 호환성이 깨지지 않는다.

---

## 6. 실행 순서 (승인 후)

1. **`qa-setup` (`High` 권장):** `node .claude/workflow.mjs skip-qa "game/** 변경 없음 — 워크플로우 CLI·Vitest 출력 경량화 및 운영 정본 갱신 슬라이스"` → `tests/workflow/WfReviewerAndOps.test.ts` 작성 → `pnpm wf ready-impl` (RED 확인).
2. **`implementation` (`High`):** `.claude/lib/reviewer.mjs` → `.claude/lib/vitest-compact.mjs` → `.claude/workflow.mjs` → 운영 정본 3종 + `GEMINI.md` + `CLAUDE.md` → `pnpm wf start-verification` (biome · typecheck · 전체 vitest 통과).
3. **`verification` (`High`):** `node .claude/workflow.mjs canon-done docs/development/spec/ops-environment.md docs/development/spec/ops-skill-routing.md docs/development/spec/ops-gbrain.md` → 기능 단위 커밋 → `/gstack-cso` 보안 점검(`pass cso`) → 확정 리뷰어(`gpt` 또는 `gemini`) 독립 코드 리뷰(`pass review`, 통합 검사 후 `user-verification` 자동 진입).
4. **`user-verification` → `pr-ready` (`Medium`):** 문서 정리 → Draft PR 생성 → 사용자 검토·`PR 승인` → Draft 해제·squash merge → `wf pr-done` → `gbrain-sync.mjs`.
