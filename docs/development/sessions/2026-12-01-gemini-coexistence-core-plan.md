# Antigravity(Gemini) 공존 코어 하네스 구축 (PR 1a)

- **날짜:** 2026-12-01
- **브랜치:** `feat/gemini-coexistence-core`
- **상태:** 사용자 검증 대기
- **정본:** 없음 — 기존 Claude Code 워크플로우와 동일한 단계별 편집 잠금·사람 게이트·세션 경고를 Antigravity(Gemini)에 연결하는 코어 어댑터와 회귀 테스트를 추가한다. 운영 정본 문서(`ops-environment.md`, `ops-skill-routing.md`, `ops-gbrain.md`) 갱신은 후속 PR 1c에서 반영한다.

---

## 1. 목표와 범위

이 프로젝트는 기존 Claude Code 워크플로우를 유지한 채 Antigravity(Gemini)가 macOS와 Windows 양쪽 장비에서 동일한 `pnpm wf` 규칙과 안전 장치로 공존하도록 전환하고 있다. 사전 실증에서 Antigravity는 규칙 파일명(`GEMINI.md`), 훅 설정 경로(`.agents/hooks.json`), 훅 입출력 형식(`toolCall.name`, `toolCall.args.Path`, `decision`), 훅 실행 디렉터리(`.agents/`)가 Claude Code와 전부 다르다는 점이 확인되었다.

작은 PR 분할과 컨텍스트 35% 이하 유지 원칙에 따라 공존 구축 전체를 세 개의 PR(`1a` · `1b` · `1c`)로 나누며, 이번 슬라이스(`1a`)는 **코어 공존 하네스** 한 가지 관심사만 다룬다.

### 이번 슬라이스에 포함되는 것
- Antigravity 상시 규칙 진입점(`GEMINI.md`)과 컨텍스트 무시 파일(`.geminiignore`) 추가
- Antigravity 라이프사이클 훅 설정(`.agents/hooks.json`)과 크로스 OS Node.js ESM 훅 3종(`gate-scripts-agy.mjs`, `human-gates-agy.mjs`, `session-check-agy.mjs`) 추가
- 기존 Claude 편집 잠금 훅(`.claude/hooks/gate-scripts.mjs`)에 Antigravity 설정·규칙 파일 상호 잠금 추가
- 보안 점검 대상 경로(`.claude/lib/change-set.mjs`의 `CSO_PATHS`)에 `.agents/` 설정·훅 경로 추가
- `tsconfig.tests.json`에 `.agents/hooks/**/*.mjs` 타입 검사 포함 및 회귀 테스트(`tests/workflow/GeminiCoexistenceCore.test.ts`, `ClaudeMdSplit.test.ts`, `WfSandbox.ts`) 추가

### 이번 슬라이스 범위 밖 (후속 분할)
- **PR 1b (`feat/gemini-thinking-context-guard`):** 단계별 최소 생각 레벨 차단·강조 안내 및 컨텍스트 25%·30%·35% 감시 훅(`PreInvocation`)
- **PR 1c (`feat/wf-reviewer-and-ops`):** `pnpm wf set-reviewer <gpt|gemini>` CLI 확장, GPT→Gemini 자동 폴백 규칙, `runVitest()` 출력 경량화, 운영 정본 3종 갱신
- **이 슬라이스가 닫는 백로그 항목:** 없음. 셸 명령 파일 편집 우회 차단(`F129`), 머지 우회 차단(`F160`), `game/assets/**/*.meta` 쓰기 차단(`F161`)은 각각 예정된 후속 슬라이스에서 다룬다.

---

## 2. 만드는 것과 동작 방식

### 2.1 쉬운 풀이 (이 슬라이스가 끝나면 달라지는 점)
- **규칙 단일 원본 유지:** Antigravity에서 세션을 열면 `GEMINI.md`가 `CLAUDE.md` 전문을 그대로 불러와 읽는다. 두 파일을 따로 관리하다가 한쪽 규칙이 낡는 문제가 생기지 않는다.
- **편집 잠금 동치성:** `planning`이나 `user-verification`처럼 코드 수정이 금지된 단계에서는 Antigravity에서도 게임 코드, 테스트, 훅, 워크플로우 상태 파일 수정이 Claude Code와 똑같이 차단된다.
- **강화된 사람 게이트:** `pnpm wf start`, `approve-plan`, `approve-pr`, `rework` 네 명령은 Antigravity가 자동 승인을 기억하고 있더라도 매번 사람 확인창을 강제로 띄운다. 설정이 git에 커밋되므로 macOS와 Windows에 자동으로 같이 적용된다.
- **`gbrain` 잠금 누락 경고:** 다른 세션이 `gbrain` 로컬 DB를 잡고 있어 현재 세션에 `gbrain`이 빠질 위험이 있거나 필수 스킬이 없을 때, 복잡한 자동 복구를 시도하지 않고 채팅 상단에 눈에 띄는 빨간 경고 배너를 띄워 사용자가 바로 확인하게 한다.

### 2.2 신규 파일 (6개)

| 파일 경로 | 역할 및 구현 규칙 |
|---|---|
| `GEMINI.md` | `@[Project Guidelines](CLAUDE.md)`로 기존 규칙 전문을 인라인 포함하고, 하단에 Antigravity 환경 보정 4항목만 최소 분량으로 붙인다. (1) Windows에서 `gstack-*` bash 스니펫은 Git Bash(`& "C:\Program Files\Git\bin\bash.exe" -lc '...'`)로 실행한다. (2) 스킬 문서의 IDE 도구명은 CLI 도구명(`view_file→read_file`, `write_to_file→write_file`, `replace_file_content→edit_file`, `subagent_type:"Plan"→invoke_subagent("research")`)으로 대응한다. (3) Context7 Cocos 3.8 매뉴얼 ID는 `/websites/cocos_creator_manual_en/3.8`, 도구는 `resolve-library-id` → `query-docs`를 쓴다. (4) 현재 세션에 `gbrain` MCP가 연결되지 않았으면 첫 응답 최상단에 빨간 `[!CAUTION]` 경고 배너를 출력한다. `@[...]` 확장 후 총 크기는 Antigravity 상한인 `24,000`바이트 미만으로 유지한다. |
| `.geminiignore` | `.claudeignore`의 24줄을 그대로 복제해 `node_modules/`, Cocos 생성 캐시·빌드, `.git/`을 컨텍스트 색인에서 제외한다. |
| `.agents/hooks.json` | 모든 훅 명령을 `node ./hooks/<이름>.mjs`로 통일한다(`.sh` 파일은 Windows `cmd /c`에서 실행되지 않으므로 쓰지 않는다). `gate-scripts`(`PreToolUse`), `human-gates`(`PreToolUse`), `session-check`(`SessionStart`) 세 항목을 등록한다. |
| `.agents/hooks/gate-scripts-agy.mjs` | `// @ts-check` Node ESM 스크립트다. `.claude/hooks/gate-scripts.mjs`가 내보내는 `editDenialReason(rel, getPhase)`을 직접 가져와 호출하므로 두 에이전트의 단계별 잠금 규칙이 어긋나지 않는다. Antigravity 훅 프로세스의 작업 디렉터리는 `.agents/`이므로, 저장소 루트는 stdin의 `workspacePaths[0] || cwd`에서 읽고 없을 때만 `import.meta.dirname` 기준으로 폴백한다. `matcher`는 CLI·IDE·App 도구명을 모두 포괄하는 `write_file\|edit_file\|write_to_file\|replace_file_content\|multi_replace_file_content`로 두고, 대상 경로는 `args?.Path ?? args?.TargetFile ?? args?.file_path` 순으로 읽는다. **허용(통과) 시에는 반드시 아무것도 출력하지 않고 종료 코드 0으로 종료한다.** 빈 JSON 객체(`{}`)는 전면 차단으로 동작하고 `{"decision":"allow"}`는 샌드박스 밖 권한 프롬프트까지 우회하는 위험이 사전 실증에서 확인되었기 때문이다. 차단 시에는 `{"decision":"deny","reason":"..."}`를 출력한다. |
| `.agents/hooks/human-gates-agy.mjs` | `// @ts-check` Node ESM 스크립트다. `matcher`는 `run_command`다. `toolCall.args.CommandLine`이 `wf` 뒤의 `start`, `approve-plan`, `approve-pr`, `rework` 중 하나에 매칭되면 `{"decision":"force_ask","reason":"사람 승인이 필요한 워크플로우 명령입니다."}`를 출력한다. 매칭되지 않는 일반 명령은 반드시 빈 stdout과 종료 코드 0으로 종료해 기본 권한 흐름을 건드리지 않는다. |
| `.agents/hooks/session-check-agy.mjs` | `// @ts-check` Node ESM 스크립트다. `SessionStart`에서 `os.homedir()` 기준으로 Antigravity 3개 표면(`antigravity-cli` · `antigravity` · `antigravity-ide`)의 필수 `gstack` 스킬(`gstack-cso`, `gstack-browse`) 존재 여부, 현재 `.claude/workflow-state.json`의 `phase`, `~/.gbrain/brain.pglite/.gbrain-lock/lock` 디렉터리 락의 타 세션 점유 여부(방금 기동된 자기 세션 오탐 방지를 위한 15초 유예 적용)를 확인한다. 경고가 필요할 때 `injectSteps[].systemMessage.metadata.user_markdown`에 빨간 `> [!CAUTION]` + `# 🚨` 경고 배너를 인라인으로 띄운다. 이상이 없으면 빈 출력으로 조용히 종료한다. |

### 2.3 기존 파일 최소 보강 (5개)
1. **`.claude/hooks/gate-scripts.mjs` (`isCheckConfig`):** 기존 `.claude/settings.json` · `.claude/settings.local.json` 목록에 `.agents/hooks.json`, `.agents/hooks/**`, `GEMINI.md`를 더한다. `gate-scripts-agy.mjs`가 이 파일의 `editDenialReason`을 공유하므로 Claude Code와 Antigravity 양쪽에서 서로의 훅과 규칙 파일이 동시에 보호된다.
2. **`.claude/lib/change-set.mjs` (`CSO_PATHS`):** `.agents/hooks.json`, `.agents/hooks/**`, `.agents/plugins/**`, `.agents/skills/**`를 더해 Antigravity 훅·설정이 바뀔 때도 보안 점검 대상에 포함되게 한다.
3. **`tsconfig.tests.json`:** `include` 배열에 `.agents/hooks/**/*.mjs`를 추가해 새 훅 스크립트 3종이 `pnpm typecheck`의 정적 검사를 받게 한다. (새 훅과 `.agents/hooks.json`은 처음부터 프로젝트 Biome 포맷에 맞춰 작성하므로 `biome.json` 예외는 추가하지 않는다.)
4. **`tests/workflow/helpers/WfSandbox.ts`:** Antigravity `PreToolUse` · `SessionStart` stdin 페이로드를 주입해 훅을 실행하고 stdout·종료 코드를 돌려주는 도우미(`runAgyGateHook`, `runAgyHumanGateHook`, `runAgySessionCheckHook`)를 추가한다.
5. **`tests/workflow/ClaudeMdSplit.test.ts`:** `GEMINI.md`가 `@[...](...)` 링크를 확장했을 때 UTF-8 바이트 길이가 `24,000`바이트 이하인지 검사하는 단언을 추가한다. `GEMINI.md`가 24 KB를 넘으면 하단 규칙이 오류 없이 잘려 나가므로 테스트로 영구 방어한다.

---

## 3. 검증 및 리뷰 계획

### 3.1 자동 테스트 (RED → GREEN)
- 피처 테스트 파일: **`tests/workflow/GeminiCoexistenceCore.test.ts`** (`pnpm wf ready-impl`이 슬러그의 PascalCase 파일명을 확인한다).
- RED 단계에서 아래 항목이 실패하는 테스트를 먼저 작성하고 `ready-impl` 통과 뒤 구현한다.
  1. `gate-scripts-agy.mjs`가 6개 phase(`planning`, `qa-setup`, `implementation`, `verification`, `user-verification`, `pr-ready`)에서 게임 코드, 테스트 코드, `.agents/hooks.json`, `.agents/hooks/*.mjs`, `GEMINI.md`, `.claude/workflow-state.json`(대소문자 변형 포함)을 `.claude/hooks/gate-scripts.mjs`와 100% 동일하게 허용·차단하는지 검증한다.
  2. 허용되는 호출에서 stdout이 완전히 비어 있고(`""`) 종료 코드가 `0`인지 단언한다(`{}` 또는 `allow` 회귀 방지).
  3. 훅 프로세스를 `.agents/` 하위 디렉터리에서 실행하고 `CLAUDE_PROJECT_DIR`을 비웠을 때도 `workspacePaths[0]`과 Windows·macOS 절대 경로를 저장소 기준으로 정확히 해석하는지 검증한다.
  4. `human-gates-agy.mjs`가 `wf start`, `wf approve-plan`, `wf approve-pr`, `wf rework` 4종(앞뒤 공백·`pnpm wf`·`node .claude/workflow.mjs` 변형 포함)에 `force_ask`를 반환하고, `wf status`·`wf verify`·`git status` 같은 일반 명령에는 빈 stdout과 종료 코드 `0`을 반환하는지 검증한다.
  5. `session-check-agy.mjs`가 정상 환경에서는 경고 배너를 띄우지 않고, `gbrain` 잠금 충돌이나 `gstack` 누락 조건을 주입했을 때 `metadata.user_markdown`에 `[!CAUTION]` 배너를 반환하는지 검증한다.
  6. `CSO_PATHS`가 `.agents/hooks.json`과 `.agents/hooks/gate-scripts-agy.mjs` 변경을 보안 점검 대상으로 판정하는지 검증한다.
- QA 문서 생략: `game/**` 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-qa "game/** 변경 없는 Antigravity 공존 훅·규칙 하네스 슬라이스"`를 기록하고, 수동 확인은 §4의 목록으로 진행한다.

### 3.2 보안 점검 및 독립 코드 리뷰
- **보안 점검 (`/gstack-cso`):** `.claude/hooks/gate-scripts.mjs`, `.claude/lib/change-set.mjs`, `.agents/hooks/**`가 `CSO_PATHS` 대상이므로 `verification` 게이트 1에서 `/gstack-cso --diff --base <SHA>`를 실행하고 결과를 `docs/qa/gemini-coexistence-core-security-issues.md`에 남긴다.
- **독립 코드 리뷰 (게이트 2):**
  - **확정 리뷰어:** **Gemini 독립 서브에이전트(`invoke_subagent`, `verification` 단계 최소 `high` 생각 레벨 적용)** — 구현 컨텍스트와 분리된 별도 서브에이전트에서 `git diff origin/main...HEAD`와 본 계획서를 기준으로 요구사항 누락, 버그, 타입 안전성, 비밀값 노출, 최초 설계 가정에 대한 반론을 검토한다.

---

## 4. 사용자 검증에서 확인할 것 (수동 확인 목록)

1. 새 Antigravity 세션에서 `GEMINI.md`의 `@[Project Guidelines](CLAUDE.md)`가 24 KB 한도 안에서 절단 없이 로드되는지 확인한다.
2. `planning` 또는 `user-verification` 단계에서 Antigravity가 코드·훅·상태 파일 편집을 시도할 때 `gate-scripts-agy.mjs`가 즉시 차단하고, 문서 편집은 권한 프롬프트 우회 없이 정상 통과하는지 확인한다.
3. Antigravity에서 `pnpm wf start` · `approve-plan` · `approve-pr` · `rework` 실행 시 `human-gates-agy.mjs`가 `force_ask`로 사람 확인창을 강제하는지 확인한다.
4. 다른 세션이 `gbrain`을 점유한 상태에서 새 Antigravity 세션을 열었을 때 빨간 `[!CAUTION]` 경고 배너가 눈에 띄게 표시되는지 확인한다.
5. 기존 Claude Code 세션에서 `pnpm test:run` · `pnpm typecheck` · 편집 잠금이 이전과 동일하게 동작하는지 확인한다.
