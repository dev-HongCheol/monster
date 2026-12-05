# 워크플로 `/cso` 옵셔널 전환 및 Antigravity 훅 자동 승인 보정

- **날짜:** 2026-12-05 (1차·2차 독립 설계 리뷰 및 2026-12-06 macOS 선행 실측 반영)
- **브랜치:** `feat/wf-gate-and-hook-polish`
- **상태:** 계획 작성 완료 (2차 리뷰 반영 완료 · 승인 대기)
- **권장 리뷰어:** `gpt` (`codex exec`, 오류·할당량 소진 시 Gemini 독립 서브에이전트 자동 폴백 — 승인 시 `wf set-reviewer`로 확정 기록)
- **정본:** [`workflow/verification.md`](../workflow/verification.md) · [`workflow/README.md`](../workflow/README.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) — `/cso` 보안 점검의 기본 선택(사용자 요청 시 실행) 정책과 Antigravity `pr-ready`·훅 자동 승인 기준을 반영한다(양 OS 0단계 실측 결과 분기 1을 유지해 `spec/ops-environment.md`는 수정하지 않았다). 런타임 판정 규칙은 `.claude/lib/transition.mjs` · `.claude/workflow.mjs` · `.agents/hooks/shell-parser-agy.mjs` · `.agents/hooks/human-gates-agy.mjs`와 그 JSDoc이 소유한다.

---

## 1. 목표와 배경

직전 슬라이스(`wf-reviewer-and-ops`, PR #115, `8998fef`) 운영 과정에서 확인된 두 가지 워크플로 마찰을 해소한다.

1. **Antigravity 훅 자동 승인 미작동과 `PR 승인` 이후 중복 확인창:**
   - 이전 슬라이스(`agy-hook-ux-polish`, `867eb59`)에서 `.agents/hooks/human-gates-agy.mjs`가 화이트리스트 3종(`wf` 사람 게이트 4종 · `gh pr ready` · `node .claude/lib/gbrain-sync.mjs`)에 `{"decision":"auto_approve"}`를 반환하도록 구현했다.
   - 그러나 실제 `agy 1.5.25` Windows 환경에서 `BypassSandbox: true`로 실행하자 세 명령 모두 영문 기본 권한 심사기 프롬프트가 떴다(`pnpm wf start wf-reviewer-and-ops`, `pnpm wf start wf-gate-and-hook-polish`, `gh pr ready`, `node .claude/lib/gbrain-sync.mjs`). 반면 `force_ask`를 쓰는 `gh pr merge`만 훅의 한글 안내 사유가 정상 표시됐고, 샌드박스 안(`BypassSandbox: false`)에서 실행한 `node .claude/lib/gbrain-sync.mjs --dry-run`은 파싱 오류 없이 통과했다.
   - `agy 1.5.25` 번들 문서(`builtin/skills/agy-customizations/docs/hooks.md`)에는 `PreToolUse` `decision` 허용값이 `"allow"`·`"deny"`·`"ask"`·`"force_ask"` 4종과 임시 권한 부여 필드 `"permissionOverrides"`만 기재되어 있다. 따라서 실제 원인은 **① `payload.cwd` 누락·`.agents` 경로 전달·불일치로 인한 `hasMatchingEffectiveCwd` 탈락(H1)**, **② `decision`·`permissionOverrides` 응답 스키마 불일치(H2)**, **③ Antigravity 1.5.x 호스트 정책이 `BypassSandbox: true` 명령의 훅 자동 승인을 무시하고 사람 확인을 강제하는 한계(H3)** 중 하나(또는 복합)다.
   - 또한 사용자가 `PR 승인`을 입력한 뒤 실행하는 상태 표시 확정용 `git add` · `git commit -m` · `git push`(및 게임 에셋 변경 시 `user-verification` `PR 승인` 턴의 신규 `.meta` 커밋·푸시)는 현재 화이트리스트에 빠져 있어, `gh pr merge` 커밋 메시지 확인창 외에도 추가 프롬프트가 발생한다.
2. **`/cso` 필수 게이트의 개발 단계 토큰 비효율:**
   - 최근 `docs/qa/*-security-issues.md` 8개 슬라이스 중 실제 보안 이슈가 적발된 것은 2건(`agy-chat-human-gates` 3건, `gemini-thinking-context-guard` 2건)이고 나머지 6건은 0건이었다. 코드 리뷰 지적을 고칠 때마다 `invalidate` 뒤 `/cso --diff`를 2~4회 반복 실행해 토큰 소모가 컸다.
   - 현재 프로젝트는 로컬 1인 개발·미배포 단계이며 매 슬라이스마다 독립 코드 리뷰(GPT 또는 Gemini)가 필수로 동작한다. `/cso`를 삭제하지 않고 **기본 선택(사용자 요청 시 실행·기록 가능)**으로 전환해, 평소에는 `pass review`만으로 전이하되 사용자가 요청하면 언제든 `/cso`와 `pnpm wf pass cso`(및 `cso_commit` 증분 추적)를 쓸 수 있게 한다.

### 성공 기준
- 구현 0단계 격리 실측(0단계-A macOS 대조군·페이로드 실측 → macOS 선구현·핸드오프 → 0단계-B Windows 격리 실측)으로 양 OS의 자동 승인 동작 원인(H1 · H2 · H3-a · H3-b)을 확정해 본 문서 §7에 기록한다.
- **양 OS 모두 H1/H2(단일 호출 자동 승인 입증)인 경우:** `wf` 사람 게이트 4종 · `gh pr ready` · `node .claude/lib/gbrain-sync.mjs`, `pr-ready` 단계 상태 확정용 `git add` · `git commit -m` · `git push`, `user-verification` `PR 승인` 턴의 `.meta` `git add` · `git commit -m` · `git push`가 실측 통과 응답 형식으로 무확인 통과하며, `gh pr merge`는 `force_ask` 1회 확인창을 유지한다. 단, VS Code 통합 터미널처럼 `GIT_ASKPASS` · `GIT_EDITOR`를 기본 주입하는 환경에서는 보안상 `git` 자동 승인이 의도적으로 기본 확인창으로 넘어가며, 무확인 `git` 자동 승인은 단독 터미널(`Terminal.app` · Windows Terminal 등)에서 동작한다.
- **macOS 작동 + Windows 전용 H3-b인 경우:** macOS에서 실효가 입증된 훅 자동 승인 응답과 `git` 화이트리스트를 유지하고(Windows에서는 무해 폴백), `docs/development/spec/ops-environment.md`에 **Windows 전용** 최소 `/permissions` `allow` 규칙만 보강한다.
- **양 OS 모두 H3(호스트 정책상 `BypassSandbox: true` 강제 심사 또는 `permissionOverrides` 프리픽스 지속으로 권한 상승 위험)인 경우:** 권한 경계 우회나 실효 없는 `git` 화이트리스트를 넣지 않고 즉시 사용자에게 실측 결과를 보고한 뒤, `human-gates-agy.mjs`의 미작동 `auto_approve`를 빈 stdout(기본 정책 위임)으로 정리하고 `docs/development/spec/ops-environment.md`에 훅이 이미 보호하는 최소 범위의 공식 `/permissions` `allow` 규칙만 정본화한다.
- `CSO_PATHS` · `applicableGates().cso` · `csoBaseUsable` · `cso_commit` 증분 추적 · `pnpm wf pass cso`는 모두 유지하되, 기본 `DEFAULT_CSO_REQUIRED = false`에서 `decideTransition`은 `cso_done === false`여도 `pass review`를 차단하지 않는다(`csoRequired: true`를 명시하거나 상수를 `true`로 바꾸면 판정·출력 모두 1줄로 필수 모드로 복원된다).
- `wf status` · `start-verification` · `invalidate` 출력에 `cso`가 **선택(요청 시)**임이 명확히 표시되어 다음 세션의 AI가 `/cso`를 자동으로 돌리지 않는다.
- 문서 예산(`STEP_DOC_LIMIT` ≤ 13,575자, `GEMINI.md` 확장 ≤ 24,000B, 의무 독서 예산 ≤ 38,000자)과 링크·린트·타입·전체 테스트를 통과한다.

### 이번 슬라이스 범위 밖 (비목표)
- **`CSO_PATHS` 삭제 또는 `/cso` 스킬 제거:** 배포 직전(itch.io/Steam), 외부 API·결제(v2), 신규 패키지·CI 도입, 사용자 명시 요청 시 바로 실행할 수 있어야 하므로 경로 목록과 증분 기준 커밋 계산은 그대로 둔다.
- **별도 `wf set-cso` / `--require-cso` CLI 명령 신설:** 1인 개발에서 채팅으로 `/cso`를 요청하면 AI가 실행 후 `pnpm wf pass cso`로 기록할 수 있어 상태 필드와 명령을 늘리지 않는다. 배포 단계에서 상시 필수로 되돌릴 때는 `DEFAULT_CSO_REQUIRED` 상수 1줄만 `true`로 바꾼다.
- **`~/.gemini/antigravity-cli/settings.json` 직접 수정:** 시스템 보호 경계 바깥 설정 파일은 에이전트가 수정하지 않는다(H3 확정 시 사용자가 `/permissions`에서 직접 등록할 최소 규칙만 안내한다).
- **`F10` · `F123` · `F124` · `F125` · `F128` · `F159` · `F160` · `F161` · `F163` · `F121`:** 각 항목은 독립 스코프이므로 열어 둔다.

### 백로그 3종 확인 결과
- `docs/development/backlog.md` (게임): 직접 닫는 항목 없음. `F61`(v2 유료 아이템)·`F109`(비공개 전환·외부 기여자)에 향후 `CSO_PATHS` 추가 메모가 있으므로 `CSO_PATHS` 상수와 판정 함수를 보존한다.
- `docs/development/backlog-implement.md` (코드): `F10`·`F123`·`F124`·`F125`·`F128`·`F159`·`F160`·`F161`·`F163`을 확인했고 모두 범위 밖으로 열어 둔다.
- `docs/development/backlog-docs.md` (문서): `F121`(절차 문서 합계 ≤ 13,575자 — 현재 13,490자, 여유 85자)을 확인했고 상한을 엄수한다.
- **이 슬라이스가 닫는 백로그 항목:** 없음.

---

## 2. 대안 비교와 핵심 결정

1. **CSO 옵셔널화 방식 — `DEFAULT_CSO_REQUIRED = false` + 3개 함수 공통 인자 채택**
   - **기각안 A (`CSO_PATHS` 비우기):** 사용자가 `/cso`를 요청했을 때 `pass cso`가 `cso_done = true`를 기록하지 못하고, `status`가 증분 기준 명령(`/cso --diff --base <sha>`)도 안내하지 못하며, `F61`·`F109`·기존 `CSO_PATHS` 테스트와 충돌한다.
   - **기각안 B (`wf require-cso` 명령 + 상태 필드 신설):** 1인 개발에서 채팅으로 `/cso` 실행을 지시하는 흐름에 불필요한 명령과 상태 스키마를 더한다.
   - **채택안:** `CSO_PATHS` · `applicableGates().cso` · `csoBaseUsable` · `pass cso`를 그대로 유지하고, `.claude/lib/transition.mjs`에 `DEFAULT_CSO_REQUIRED = false`를 둔다. `decideTransition` · `csoGuideLine` · `formatGateLines` 세 함수가 모두 `csoRequired = DEFAULT_CSO_REQUIRED`를 참조해 상수 1줄 변경으로 판정과 CLI 안내 문구가 함께 전환되도록 맞춘다.
2. **훅 자동 승인 원인 확정 방식 — 2-머신 격리 실측(macOS 0단계-A → Windows 0단계-B) 후 3-상태 분기 채택**
   - `auto_approve` 실패 원인을 추측해 `"allow"`로 치환하면 `BypassSandbox: true` 정책 한계(H3)나 `payload.cwd` 불일치(H1)일 때 같은 문제가 재발한다.
   - 특히 `permissionOverrides`가 프리픽스 매칭 + 턴/세션 지속으로 동작하면, 훅의 빈 stdout 폴백 경로(`git push --force`, `git add -A` 등)와 결합해 권한 상승을 일으키므로 **단일 호출·정확 일치가 실측 입증되지 않으면 `permissionOverrides`를 채택하지 않고 H3로 분류한다.**
   - macOS 선행 실측에서 `auto_approve` 무확인 통과가 관측된 만큼 이진 분기(H1/H2 vs H3)만 두면 Windows 전용 H3-b일 때 macOS 정상 동작까지 함께 삭제되는 문제가 생긴다. 따라서 **양 OS H1/H2 · macOS 작동+Windows 전용 H3-b · 양 OS H3**의 3-상태로 분기한다.
3. **`PR 승인` 이후 `git` 자동 승인 범위 — 자식 프로세스 없는 경로 화이트리스트 채택 (양 OS H1/H2 또는 macOS 작동+Windows H3-b 시)**
   - `pr-ready` 단계의 상태 표시 확정(`git add` · `git commit -m` · `git push`)과 게임 에셋 슬라이스의 `user-verification` `PR 승인` 턴 신규 `.meta` 커밋·푸시를 대상으로 한다.
   - `human-gates-agy.mjs`는 매 `run_command`마다 동기 실행되는 훅이므로 외부 `git` 자식 프로세스를 띄우지 않고, 순수 `fs` 실경로·하드 링크 검증(`hasExactRepoFile`)과 `GIT_*` 허용 목록으로만 제한한다. **양 OS 모두 H3로 확정될 때만** `git` 화이트리스트와 `shell-parser-agy.mjs`의 `'git'` 추가를 보류한다(`STRICT_UNQUOTED_FORBIDDEN`의 `=` 차단은 H3에서도 `wf start` 비단독 감지용으로 유지한다).

---

## 3. 만드는 것과 바꿀 파일

### 3.0 구현 0단계 — `agy 1.5.25` 2-머신 격리 실측 프로토콜 (커밋 제외)
> **쉬운 풀이:** 훅 코드를 본격적으로 고치기 전에, 실제 `agy 1.5.25`가 훅에 어떤 입력을 넘기고 어떤 응답을 받아야 확인창을 안 띄우는지 직접 측정해 원인을 100% 확정한다. 이 슬라이스는 **macOS에서 구현·macOS 문제 해결을 마친 뒤 `implementation` 상태 그대로 Windows에 넘겨 Windows 0단계 실측·최종 검증·머지를 진행**한다. 그래서 `user-verification` 잠금·코드 리뷰를 두 번 치르지 않는다.

1. **0단계-A — macOS 착수 실측 (`implementation` 진입 직후):**
   - **사전 블로커 확인:** `qa-setup` `ready-impl` 직전에 macOS `pnpm@10.15.1` 사전 캐시(`corepack prepare pnpm@10.15.1 --activate`) 후 `pnpm wf check-links`와 `.husky/pre-commit`(`git commit`)이 통과하는지, 그리고 사전 캐시 뒤에도 macOS Seatbelt 샌드박스(`BypassSandbox: false`)에서 `pnpm` `EPERM`이 재현되는지 확정해 `GEMINI.md` 5번 수정 범위를 결정한다.
   - **대조군 검증:** §7.1의 무확인 통과가 전역 `/permissions` 설정이 아니라 실제 훅 응답 때문임을 확인하기 위해, ① 화이트리스트 밖 무해 명령을 `BypassSandbox: true`로 실행했을 때 실제 확인창이 뜨는지 대조군 1회를 확인한다.
   - **H1 페이로드·환경변수 및 H2 응답 실측:** `human-gates-agy.mjs`에 임시 진단 코드(`os.tmpdir()` 단일 파일에 페이로드 최상위 키, `cwd` 키 존재 여부·타입·값[`root` vs `root/.agents` vs 기타], `workspacePaths`, `toolCall.name`, `toolCall.args` 키 목록[`WorkingDirectory` 등 별도 경로 키 확인], `hasMatchingEffectiveCwd` 결과, 훅 `process.env` 중 비어 있지 않은 `^GIT_`·`SSH_ASKPASS*`·`HUSKY` 키 이름 목록 기록 — 인자 본문·값 제외)를 잠시 넣고, `{"decision":"auto_approve"}`와 `{"decision":"allow"}` 양쪽이 대조군 프롬프트를 생략하는지 확인한다.
   - **원복:** 임시 진단 코드와 `os.tmpdir()` 파일을 즉시 삭제하고 `git diff .agents/hooks/human-gates-agy.mjs`로 원복을 검증한 뒤 §7.1에 기록한다.
   - *주의:* 실측 시점은 `phase === 'implementation'`이므로 기존 `matchAutoAllowCommand`가 `gbrain-sync.mjs`에서 `false`를 반환하는 것이 정상이다(오진 방지).
2. **0단계-B — Windows 합류 실측 (macOS 구현 푸시 후, Windows `git pull` 직후 `implementation` 상태에서 수행):**
   - Windows `agy 1.5.25`에서 동일한 H1 페이로드·`GIT_*` 키 진단을 1회 실행한다.
   - H1 보정을 적용한 상태에서 `BypassSandbox: true` 실행 시 기본 심사기가 실제로 프롬프트를 띄우는 무해 명령(`node .claude/lib/gbrain-sync.mjs --dry-run` 등)에 대해 순차 검증한다.
     1. `{"decision":"auto_approve"}`
     2. `{"decision":"allow"}`
     3. *(1·2 모두 실패 시에만)* `{"decision":"allow","permissionOverrides":["command(<정확한 단일 토큰열>)"]}` — 이 경우 **① 수명(단일 호출 vs 턴 잔여 vs 세션), ② 매칭 방식(정확 일치 vs 프리픽스), ③ 체이닝(`; echo x`) 허용 여부**를 함께 측정한다. *(4번 `auto_approve` + `permissionOverrides` 비공식 조합은 캐시 오염 방지를 위해 생략한다.)*
   - 1·2 모두 실패해 H3로 분류될 때는 `BypassSandbox: false`에서도 같은 응답이 프롬프트를 생략하는지 메모해 스키마 자체 미지원(H3-a)인지 `BypassSandbox: true` 한정 차단(H3-b)인지 구분한다.
   - 임시 진단 코드와 `os.tmpdir()` 파일을 즉시 삭제하고 `git diff .agents/hooks/human-gates-agy.mjs`로 원복을 검증한 뒤 §7.2에 기록한다.
3. **최종 3-상태 분기 확정:**

| 확정 상태 | 훅(`shell-parser-agy.mjs` · `human-gates-agy.mjs`) 처리 | `docs/development/spec/ops-environment.md` 처리 |
|---|---|---|
| **분기 1: 양 OS 모두 H1/H2** (단일 호출·정확 일치 입증) | 양 OS 공통 통과 응답 형식 + `git` 화이트리스트 전체 적용 | 미수정 (`정본:` 줄에서 제외) |
| **분기 2: macOS 작동 + Windows 전용 H3-b** | macOS에서 실효가 입증된 자동 승인 응답 + `git` 화이트리스트 **유지** (Windows는 무해 폴백, 주석에 양 OS 차이 명시) | **Windows 전용** 최소 `/permissions` `allow` 규칙 추가 |
| **분기 3: 양 OS 모두 H3** (macOS 대조군도 실패 + Windows 실패 또는 `permissionOverrides` 프리픽스 지속) | 즉시 사용자 보고. `STRICT_UNQUOTED_FORBIDDEN` `=` 차단은 유지하되 `'git'` 미추가·`git` 화이트리스트 제외·미작동 `auto_approve`를 빈 stdout으로 정리 | 최소 `/permissions` `allow` 규칙 정본화 (광역 `git`·`pnpm wf` 제외) |

### 3.1 `.agents/hooks/shell-parser-agy.mjs` · `.agents/hooks/human-gates-agy.mjs` (수정)
> **쉬운 풀이:** (분기 1·2) 훅의 자동 승인 응답을 `agy 1.5.25` 실측 결과에 맞게 고치고, `PR 승인` 뒤에 나오는 현재 슬라이스 계획·백로그 문서와 `.meta`의 `git add` · `git commit -m` · `git push`만 좁게 허용해 최종 `gh pr merge` 커밋 메시지 확인창 1회만 남긴다. (분기 3) 미작동 `auto_approve`를 정리해 빈 stdout으로 위임하고 `deny`/`force_ask` 안전망과 `zsh` `=` 차단만 남긴다.

#### 모든 분기 공통 보강 (`shell-parser-agy.mjs`)
- `STRICT_UNQUOTED_FORBIDDEN`에 `=`를 추가해 따옴표 없는 `=` 토큰을 차단한다(큰따옴표·작은따옴표 내부의 `=`는 계속 허용한다). macOS의 `run_command`는 `sh`가 아니라 `zsh`로 실행되는데, `zsh`는 기본 `EQUALS` 옵션 때문에 따옴표 없는 `=ls`를 `/bin/ls`로 확장해 `parseSingleDirectCommand` 토큰 결과와 실제 실행 인자가 어긋나기 때문이다(`git commit -m =ls` 등). `parseSingleDirectCommand`는 분기 3(양 OS H3)에서도 `human-gates-agy.mjs` 5번(`wf start` 비단독 감지)에서 계속 쓰이므로 모든 분기에서 유지한다.
- 엄격 파서의 기존 차단 규칙(C0·DEL·C1 제어문자, 개행·탭, 비-ASCII 공백, 스마트 따옴표, 유니코드 대시, 큰따옴표 내부 `$`/`\`/`` ` ``, 작은따옴표 내부 `"`/`\`, 빈 따옴표, 인접 토큰 결합, 체이닝·리다이렉션·래퍼)은 유지한다.

#### 분기 1·2 구현 내용 (양 OS H1/H2 또는 macOS 작동 + Windows 전용 H3-b)
- **`shell-parser-agy.mjs`:**
  - `ALLOWED_DIRECT_EXECUTABLES`에 `'git'`을 추가한다(`new Set(['pnpm', 'node', 'gh', 'git'])`).
- **`human-gates-agy.mjs`:**
  - **`hasMatchingEffectiveCwd(payload, root)` 보정 (0단계 H1 실측 결과에 한해 적용):**
    - `toolCall.args`에 `Cwd`·`cwd`(및 0단계에서 발견된 추가 경로 키, 예: `WorkingDirectory`)가 존재하면 엄격 검증한다(빈 문자열·비문자열·`root` 실경로 불일치 시 `false`).
    - `payload.cwd`가 `null`·비문자열·`''`이면 항상 `false` 거부한다.
    - 0단계 실측에서 `payload.cwd` 키가 아예 생략(`undefined`)되고 `run_command` 기본 cwd가 `workspacePaths[0]`임이 확인된 경우에만 `workspacePaths`가 단일 비공백 문자열이고 `args`에 명시적 `Cwd`가 없을 때 통과시킨다(`baseCwd`는 `null`로 유지해 명시적 상대 `Cwd`는 fail-closed 거부). 만약 `payload.cwd`가 `root/.agents`로 넘어오는 호스트 동작이 실측되면 문자열 비교 대신 **`isSameRealPath(payload.cwd, path.join(root, '.agents'))`**로 실경로 일치 여부를 검사하되, **마찬가지로 `args`에 명시적 경로 키가 없고 `workspacePaths`가 단일 일치할 때만 통과시키며 `baseCwd`는 `null`로 유지한다**(그렇지 않으면 상대 `args.Cwd: ".."`가 `path.resolve(root/.agents, "..") === root`로 오통과하면서 실제 명령은 저장소 상위 디렉터리에서 실행된다).
  - **`buildAutoAllowResponse(tokens)` 단일 헬퍼:** 실측 통과 응답 JSON을 한 곳에서만 생성한다.
  - **공용 실경로 파일 검증 `hasExactRepoFile(root, token)` (기존 `hasExactRepoScript` 통합):**
    - `\`·`:`·`*`·`?`·`[`·`]`·`-` 시작·`.`/`..`/빈 세그먼트를 거부한다(스크립트 전용 호출에만 `./` 선두 1회 허용 옵션 유지).
    - 각 경로 세그먼트의 끝 점·끝 공백(`/[ .]$/`)과 Windows 예약 장치명(`/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i`)을 거부한다.
    - `fs.lstatSync(abs)`로 심볼릭 링크 거부 + 일반 파일(`isFile()`) + **하드 링크 거부(`nlink === 1`)**를 확인한다(Windows NTFS · macOS APFS 공통 동작).
    - `fs.realpathSync.native`로 `path.relative(realRoot, realFile).split(path.sep).join('/') === normalizedToken` **대소문자 정확 일치**를 검증한다(저장소 밖 탈출·대소문자 우회 차단, macOS `/var` → `/private/var` 및 APFS 대소문자 비구분·보존 환경 대응).
  - **`git` 환경변수 가드 `hasUnsafeGitEnv()` (접두사 차단 + 값 제한 허용 목록):**
    - `process.env`의 모든 키를 `k.toUpperCase()`로 정규화해 검사한다(Windows 혼합 대소문자 `Husky=0` · `ssh_askpass=...` 우회 차단).
    - 비어 있지 않은 `^GIT_` 키 중 무해 메타·표시 변수(`GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_AUTHOR_DATE`, `GIT_COMMITTER_NAME`, `GIT_COMMITTER_EMAIL`, `GIT_COMMITTER_DATE`, `GIT_TERMINAL_PROMPT`, `GIT_OPTIONAL_LOCKS` + 0단계 실측으로 확인된 `agy` 기본 무해 변수)만 값 무관 허용하고, **`GIT_PAGER`는 `git`이 `pager.<cmd>=true` 시 `/bin/sh -c`로 직접 실행하므로 정확히 `'cat'`(또는 빈 문자열)일 때만 허용**하며 나머지 `^GIT_` 키는 전면 거부한다.
    - 2026-12-06 macOS 선행 실측(VS Code 통합 터미널 경유 `agy 1.5.25`)에서 `GIT_ASKPASS` · `GIT_EDITOR` · `GIT_PAGER="cat"`이 기본 주입됨을 확인했다. `GIT_ASKPASS` · `GIT_EDITOR`는 임의 프로그램 실행 경로가 될 수 있으므로 허용 목록에 넣지 않고 계속 거부한다. 따라서 VS Code 통합 터미널에서 `agy`를 실행할 때는 `git` 자동 승인이 의도적으로 기본 확인창으로 넘어가며, 무확인 `git` 자동 승인은 `GIT_ASKPASS` · `GIT_EDITOR`가 주입되지 않은 단독 터미널(`Terminal.app` · Windows Terminal 등)에서 동작한다.
    - 추가로 대소문자 무관 `SSH_ASKPASS`, `SSH_ASKPASS_REQUIRE`가 비어 있지 않거나 `HUSKY === '0'`이면 거부한다.
  - **조건부 `git` 자동 승인 `matchPostApprovalGitCommand(tokens, root, state, payload)`:**
    - 공통 조건: `state.kind === 'known'`, `isHeadOnFeatureBranch(root, state.feature)`, `!hasUnsafeGitEnv()`.
    - **구간 A (`pr-ready` 단계):** `state.phase === 'pr-ready'` → `git add` 허용 경로는 상태 표시 확정 문서로만 한정한다.
      - 현재 슬라이스 세션 문서: `/^docs\/development\/sessions\/[A-Za-z0-9][A-Za-z0-9._-]*\.md$/`이면서 `.md`를 뗀 파일명이 경계 정규식 `(?:^|[-_.])${escapeRegExp(state.feature)}(?:[-_.]|$)`에 일치해야 한다(단순 `.includes()`는 `hook`·`wf` 같은 짧은 슬러그에서 과거 세션 문서를 오매칭해 `docs-references.md` §9 과거 문서 불수정 규칙을 깨뜨린다).
      - 고정 백로그 5종: `docs/development/backlog.md`, `docs/development/backlog-implement.md`, `docs/development/backlog-docs.md`, `docs/development/backlog-archive.md`, `docs/development/backlog-implement-archive.md`.
    - **구간 B (`user-verification` + `PR 승인` 단독 입력 턴):** `state.phase === 'user-verification' && resolveExplicitApproval(payload.lastUserInput) === 'approve-pr'` → `git add` 허용 경로는 신규 Cocos 메타 파일로만 한정한다.
      - `/^game\/assets\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.meta$/` (`game/assets/.meta`·`..meta`·`dir./a.meta` 차단).
    - 허용 서브커맨드 3종(두 구간 공통):
      1. `git add <path...>`: `tokens.length >= 3 && tokens.length <= 64`, 모든 경로가 해당 구간 허용 목록 및 `hasExactRepoFile(root, p)`를 통과(플래그·`-A`·`--all`·`-u`·`-f`·`.`·`.claude/workflow-state.json` 전면 차단).
      2. `git commit -m "<msg>"`: `tokens.length === 4 && tokens[2] === '-m'`, `tokens[3].trim() !== ''`, `tokens[3] !== '--'`(PowerShell 5.1 비따옴표 `--` 소비 방지), `tokens[3].length <= 200` (단일 줄 `-m` 1개만 허용; `--no-verify`·`--amend`·`-a` 등 추가 옵션 구조적 차단).
      3. `git push`: `tokens.length === 2` (인자·플래그 0개, 현재 `feat/<feature>` 기본 upstream 푸시만 허용 — `--force`·`-f`·`--delete`·`origin main` 전면 차단).
    - **`gh pr merge` 불변식 유지:** `pr-ready` 단계의 `gh pr merge`는 기존 4번 우선순위 `force_ask`를 유지해 최종 스쿼시 커밋 메시지 확인창 1회를 항상 띄운다.

#### 분기 2·3 추가/대체 내용 (`ops-environment.md` 및 양 OS H3 정리)
- **분기 2 (macOS 작동 + Windows 전용 H3-b):** 위 분기 1·2 훅 구현을 그대로 유지하되, `docs/development/spec/ops-environment.md`에 **Windows 전용** 최소 `/permissions` `allow` 규칙만 보강한다.
- **분기 3 (양 OS 모두 H3):** `shell-parser-agy.mjs`에는 `'git'`을 추가하지 않고 `STRICT_UNQUOTED_FORBIDDEN` `=` 차단만 유지한다. `human-gates-agy.mjs`의 미작동 `auto_approve` 출력 분기를 제거해 빈 stdout(기본 정책 위임)으로 정리하고, 1~5번 우선순위(`deny`·`force_ask`) 안전망은 그대로 유지한다.
- **최소 `/permissions` `allow` 규칙 (분기 2·3 공통 원칙):** `docs/development/spec/ops-environment.md`에 훅이 이미 `deny`/`force_ask`로 보호하는 최소 규칙(`command(pnpm wf start)`, `command(pnpm wf approve-plan)`, `command(pnpm wf approve-pr)`, `command(pnpm wf rework)`, `command(gh pr ready)`, `command(node .claude/lib/gbrain-sync.mjs)`)만 안내한다. **광역 `command(pnpm wf)`와 `command(git add/commit/push)`는 위험 옵션(`git push --force`, `git add -A`, `git commit --no-verify`) 영구 무확인 위험이 있으므로 안내에서 제외한다.** Windows 기준 목록과 macOS 차이를 1줄로 구분해 적는다.

### 3.2 `.claude/lib/transition.mjs` · `.claude/workflow.mjs` (수정)
> **쉬운 풀이:** 평소에는 `/cso`를 안 돌려도 `pass review`로 다음 단계에 넘어가게 하고, 사용자가 원할 때 `/cso`를 요청하면 기존처럼 실행하고 기준 커밋까지 기록할 수 있게 바꾼다. 나중에 배포 단계에서 상시 필수로 되돌릴 때는 상수 한 줄만 바꾸면 판정과 안내 문구가 함께 바뀐다.

- **`.claude/lib/transition.mjs`:**
  - `export const DEFAULT_CSO_REQUIRED = false;` 추가(JSDoc에 개발 단계 온디맨드 이유와 배포 시 `true` 전환 방법 명시).
  - `decideTransition(input)`: 선택 필드 `csoRequired?: boolean`(기본값 `DEFAULT_CSO_REQUIRED`) 추가 → `if (csoRequired && input.gates.cso.applies && !v.cso_done)`일 때만 `judgement` 차단 항목을 추가한다.
  - 통합 검사 실제 실패(`kind === 'real'`) 시 `cso_done: false, code_review_clean: false` 초기화와 `cso_commit` 보존은 유지하고, 안내 문구는 `csoRequired`에 따라:
    - `false`: ``(요청 시 `${input.csoCommand}` → )리뷰 → `pass review` `` (`/cso` 중복 표기 방지, `toContain('/cso --diff --base abc1234')` 유지)
    - `true`: `` `/cso`를 해야 하면 `${input.csoCommand}` → 리뷰 → `pass review` ``
  - `csoGuideLine(gates, usable, csoCommit, csoRequired = DEFAULT_CSO_REQUIRED)`:
    - `!gates.cso.applies`: `` '`/cso` 해당 없음 — `CSO_PATHS`에 해당하는 변경이 없다' `` (유지)
    - `csoRequired === true`: 기존 문구 유지
    - `csoRequired === false`:
      - `usable.usable`: `` `\`/cso\` 선택(요청 시) — 바뀐 부분만 다시 본다: \`${CSO_DIFF_COMMAND} ${csoCommit}\`` ``
      - `!usable.usable`: `` `\`/cso\` 선택(요청 시) — 처음부터 전체를 본다(기준 커밋: ${usable.reason}): \`/cso\`` ``
  - `formatGateLines(gates, changeSet, state, csoUsable, csoRequired = DEFAULT_CSO_REQUIRED)`:
    - `name === 'cso' && !csoRequired`일 때:
      - `!changeSet.measurable` → `  cso: 선택(요청 시 · 변경 집합을 구할 수 없음)`
      - `g.applies` → `  cso: 선택(요청 시 · ${firstAndRest(g.matches)})`
      - `!g.applies` → `  cso: 해당 없음 (CSO_PATHS에 해당하는 변경 없음)` (유지)
    - 하단 `다음 /cso` 줄 (`gates.cso.applies`일 때):
      - `csoRequired === false`: `다음 /cso (요청 시): ${CSO_DIFF_COMMAND} ${state.cso_commit}` / `다음 /cso (요청 시): 전체 (${csoUsable.reason})`
      - `csoRequired === true`: 기존 `다음 /cso: ...` 유지
- **`.claude/workflow.mjs`:**
  - `pass cso` 동작(항상 `cso_commit = head` 기록, `gates.cso.applies`일 때 `cso_done = true` 기록, 아니면 기준 커밋만 기록 안내)과 `invalidate` 동작(`cso_done = false`·`code_review_clean = false`, `cso_commit` 유지)은 그대로 둔다.
  - *참고 엣지:* `pass review`가 `canon`/`qa`에서 막힌 뒤(`code_review_clean: true` 보존) 사용자가 요청해 `pass cso`를 치면, `canon`/`qa`가 채워진 경우 `pass cso`가 전이를 수행하고 미충족이면 exit 1로 끝난다(기존 `csoApplicable: false`와 동일한 의도된 동작).
  - 주석의 "해야 할 때만" 표현을 "선택(사용자 요청 시)"으로 맞춘다.

### 3.3 정본 및 루트 규칙 문서 (수정 — 5~6개)
> **쉬운 풀이:** 절차 문서·스킬 라우팅·루트 규칙에서 `/cso`가 필수가 아니라 요청 시 선택임을 한 번에 맞추고, `PR 승인` 뒤 `git` 단독 실행 규칙(또는 H3 시 최소 `/permissions` 안내)을 반영한다.

| 파일 | 수정 내용 | 예산·제약 |
|---|---|---|
| `docs/development/workflow/verification.md` | 3·5·9("판단 검사를 다 기록해도")·34·38행 동료 문구 일관 정리("둘을 기록하면"·"보안 점검 없이 머지되는"·"`cso: 적용`이면" 수정), 36행 `## 선택 — 보안 (\`pass cso\`, 요청 시만)` · 42행 `## 필수 게이트 — 코드 리뷰 (\`pass review\`)`로 제목 대칭 맞춤 | `STEP_DOC_LIMIT` ≤ 13,575자 (현재 13,490자, 여유 85자 — 문구 축약으로 순증 ≤ 0자 유지, `verification.md#` 앵커 참조 0건 확인) |
| `docs/development/workflow/README.md` | `verification` 행을 `(/cso는 요청 시 선택) · 커밋 · 코드 리뷰` / `pass review` (`pass cso` 선택)로 갱신 (`high` 문자열 유지 — `AgyHookUxPolish.test.ts:1299` 단언 보존) | 배달 문서 6종 합계 비포함 |
| `docs/development/spec/ops-skill-routing.md` | 이력 줄 갱신. 21행 표·30행·58행("보안 점검이 적용되면")을 사용자 요청 시 선택 실행으로 맞추고, 독립 코드 리뷰(GPT·Gemini)의 보안 기본선(비밀값·셸 인젝션·경로 탈출·권한 우회) 확인을 명시 (`set-reviewer`·`--reporter=dot` 보존) | `sessions/` 링크 금지 |
| `CLAUDE.md` | 114행 명령 표("둘 다 통과하면" 수정)와 159행 9단계 뼈대에서 `cso`를 요청 시 선택으로 갱신 | 의무 독서 예산 ≤ 38,000자 (현재 36,639자, 여유 1,361자), `GEMINI.md` 합산 증가 ≤ 1,027B |
| `GEMINI.md` | 5번 항목(`check-qa`를 순수 Node 목록에서 검증 포함 `wf`로 이동, 로컬 `git` 쓰기·`wf start`를 OS 공통 `BypassSandbox: true`로 이동 — macOS `pnpm@10.15.1` 캐시 후에도 Seatbelt `EPERM` 재현 시 `pnpm`·검증 `wf`까지 OS 공통 이동) 및 7번 항목 갱신: (분기 1·2) `PR 승인` 이후 상태 확정·`.meta`의 `git add` · `git commit -m "<1줄>"`(백틱·`—`·`–`·`$`·`\` 미포함, VS Code 터미널은 `GIT_ASKPASS`·`GIT_EDITOR`로 의도적 확인창 폴백) · `git push` 단독 실행 규칙 / (분기 2·3) `ops-environment.md` `/permissions` 포인터 반영 | 확장 크기 ≤ 24,000B (`CLAUDE.md`+@import 포함 현재 22,973B, 여유 1,027B), 기존 단언(`AgyWorkflowSandboxAudit.test.ts:612-614`, `AgyHookUxPolish.test.ts:1286-1305`) 보존 |
| `docs/development/spec/ops-environment.md` | *(분기 2[Windows 전용 H3-b] 또는 분기 3[양 OS H3] 확정 시 수정)* 이력 줄 갱신 + 최소 `/permissions` `allow` 규칙 세트(`command(pnpm wf start/approve-plan/approve-pr/rework)`, `command(gh pr ready)`, `command(node .claude/lib/gbrain-sync.mjs)`)와 훅 `deny`·`force_ask` 우선순위 안내 추가(광역 `git`·`pnpm wf` 제외, 분기 2는 Windows 전용 표기·분기 3은 Windows/macOS 차이 1줄 구분) | 기존 `## 1.`~`## 6.` 절 번호 유지(`WfReviewerAndOps.test.ts` 단언), `sessions/` 링크 금지 |

### 3.4 테스트 및 테스트 도우미 (신설 1, 수정 2~5)
> **쉬운 풀이:** `qa-setup`에서는 실측 없이도 확실한 계약(CSO 옵셔널화와 위험 명령 차단)부터 RED 테스트로 작성하고, `implementation` 0단계 실측이 끝난 직후 확정된 응답 형식과 H1/H3 단언을 이어서 잠근다.

- **`tests/workflow/helpers/WfSandbox.ts` (수정 — 분기 1·2 및 macOS `zsh` 프로브 공통):**
  - `runWf`의 `envFor`는 유지하고, `runAgyHumanGateHook`에서는 `envOverride`를 적용하기 전에 키 대소문자 무시(`k.toUpperCase()`)로 `^GIT_` · `SSH_ASKPASS` · `SSH_ASKPASS_REQUIRE` · `HUSKY` 키를 일괄 제거한다(`envOverride`의 `undefined` 삭제도 대소문자 무시로 처리). `envFor`가 주입하는 `GIT_CONFIG_GLOBAL` · `GIT_CONFIG_NOSYSTEM` · `GIT_CEILING_DIRECTORIES`뿐 아니라 `...process.env`로 상속되는 호스트 터미널의 `GIT_ASKPASS` · `GIT_EDITOR`(2026-12-06 macOS VS Code 통합 터미널 실측 확인)까지 제거하지 않으면, IDE 터미널에서 `vitest`를 실행할 때 긍정 `git` 테스트가 전부 실패하기 때문이다.
  - `AllowedHumanGateEnvKey`에 테스트용 `GIT_*`·`SSH_ASKPASS`·`SSH_ASKPASS_REQUIRE`·`HUSKY` 키(혼합 대소문자 검증 키 포함)를 한정 추가하고, `omitPayloadCwd?: boolean`·`workspacePaths?: string[]` 옵션을 추가한다.
  - `probeDirectCommandArgvInPlatformShell`은 macOS(`process.platform === 'darwin'`)에서 사용자 `~/.zshenv` 영향을 배제한 **`zsh -f -c`**와 `sh -c` 둘 다 실행해 두 셸의 `process.argv`가 다르면 즉시 예외를 던지도록 보강한다.
- **`tests/workflow/WfGateAndHookPolish.test.ts` (신설):**
  - **1단계 (`qa-setup` RED 작성 — 실측 비의존 불변 계약):**
    - `decideTransition`: `gates.cso.applies === true && cso_done === false`일 때 기본(`csoRequired` 생략) 통과, `csoRequired: true` 차단, `real` 실패 문구 `/cso` 중복 없음 검증.
    - `csoGuideLine` · `formatGateLines`: 기본 `선택(요청 시)` 및 `다음 /cso (요청 시):` 출력(변경 집합 불가 분기 포함), `csoRequired: true` 시 기존 `적용` 문구 복원 검증.
    - `WfSandbox` E2E: `csoApplicable: true` 저장소에서 `pass cso` 없이 `pass review`만으로 `user-verification` 전이 성공, `pass cso` 단독 실행 시 `cso_done: true`·`cso_commit` 저장 및 `verification` 유지, `invalidate` 시 `cso_done: false` 초기화 + `cso_commit` 보존 검증.
    - `shell-parser-agy.mjs` & `human-gates-agy.mjs` 불변 거부 경계: 비따옴표 `=` 토큰(`git commit -m =ls`, `pnpm wf start a=b`) `null` 반환, `gh pr merge` `force_ask` 유지, 비허용 `git`(`git add -A`/`.claude/workflow-state.json`, `git commit --no-verify`/`--amend`, `git push --force origin main`, `git -c ...`, `main` 브랜치·타 phase) 빈 stdout 폴백 검증.
    - CSO 문서 정합성(`verification.md`, `workflow/README.md`, `ops-skill-routing.md`, `CLAUDE.md`).
  - **2단계 (`implementation` 0단계-A 실측 직후 추가 — 미니 RED→GREEN):**
    - *(분기 1·2)* 확정 응답 JSON으로 `pr-ready` 허용 문서(현재 슬라이스 세션 문서 + 백로그 5종) `git add`·`git commit -m`·`git push` 및 `user-verification` `PR 승인` 턴 `.meta` `git add`·`git commit -m`·`git push` 통과 검증.
    - *(분기 1·2)* 거부 경계: 타 슬라이스 세션 문서 및 짧은 슬러그(`hook`)의 부분 문자열 오매칭 과거 세션 문서(`2026-12-05-wf-gate-and-hook-polish-plan.md`), `docs/development/sessions/sub/a.md`, `game/assets/.meta`, `..meta`, `dir./a.meta`, 세그먼트 끝 공백(`dir /a.meta`), Windows 예약 장치명(실제 파일 생성 없이 경로 토큰으로 검증해 양 OS 호환), `[a-z]` glob, 심볼릭 링크(`process.platform === 'win32' ? 'junction' : 'dir'` 방식으로 양 OS 권한 오류 방지), 하드 링크(`nlink > 1`), 대소문자 변조 경로(APFS/NTFS 대소문자 비구분 환경), 64토큰 초과, 200자 초과·빈 커밋 메시지·`'--'` 메시지, `GIT_DIR`·`GIT_WORK_TREE`·`GIT_SSH_COMMAND`·`GIT_CONFIG_GLOBAL`·`GIT_ASKPASS`·`GIT_EDITOR`·`GIT_PAGER="sh -c id"`·`SSH_ASKPASS`·`HUSKY=0`·혼합 대소문자(`Husky=0`) 주입 거부, 허용 `GIT_AUTHOR_NAME`·`GIT_PAGER="cat"` 통과, `hasMatchingEffectiveCwd` H1 경계(`payload.cwd === root/.agents` + 상대 `Cwd: ".."` 거부 포함), `probeDirectCommandArgvInPlatformShell`로 한글·공백·하이픈 포함 `git commit -m` 플랫폼 셸(Windows PowerShell 5.1 · macOS `zsh -f`/`sh` · Linux `sh`) argv 일치 1건.
    - *(분기 2·3)* `ops-environment.md` 최소 `/permissions` 안내(광역 `git`·`pnpm wf` 미포함) 정합성 검증, *(분기 3 한정)* 미작동 `auto_approve` 제거(빈 stdout) 검증.
- **`tests/workflow/WorkflowDiet.test.ts` (수정):**
  - `decideTransition` 916행(기본 통과 + `csoRequired: true` 차단), `csoGuideLine` 1005행, `pass review` 1104행(**독립 `makeRepo({ csoApplicable: true })` 사용** — 기존 `sharedRepo(csoRepo)`를 쓰면 직후 1113행 `invalidate` 테스트가 `phase === 'user-verification'` 오염으로 연쇄 실패한다), `formatGateLines`/`status` 1368·1425·1460·1477행의 `cso` 선택 라벨 단언을 갱신한다.
- **`tests/workflow/AgyHookUxPolish.test.ts` · `AgyChatHumanGates.test.ts` · `GeminiCoexistenceCore.test.ts` (수정 — H2/H3 확정 시):**
  - 0단계 실측에서 자동 승인 응답 JSON이 `{"decision":"auto_approve"}`에서 바뀐 경우에만 해당 단언을 확정 응답 형식으로 갱신한다.

---

## 4. 검증 및 위험 요소

- **적용 게이트:** `meta` 없음, `fullTypecheck` 없음, `qa` 생략(`game/**` 변경 없음 → `wf skip-qa`), `canon-done`(고친 정본 3~4건).
- **본 슬라이스의 `/cso` 실행 여부:** 본 슬라이스가 `/cso`를 선택 전환하므로, 머지 전 `/cso` 실행 여부는 사용자 요청에 따른다(`.agents/hooks/` 변경이므로 요청 시 바로 실행 가능하며, 기본은 독립 코드 리뷰에서 보안 항목을 집중 점검한다).
- **주요 위험과 완화:**
  - **위험 1 (사전 스테이징 파일 혼입 및 upstream 전제 — H1/H2 시):** `gate-scripts-agy.mjs`는 코드·체크 설정만 잠그며, 비코드 파일(`*.json` 데이터, 정본 `.md`, `.vscode/settings.json`, `game/assets/**/*.meta`, `.git/*`)과 이전 단계에서 이미 스테이징된 파일은 막지 못한다. 따라서 `git commit -m`·`git push` 자동 승인은 사용자가 미리 스테이징해 둔 파일이 함께 커밋·푸시되는 잔여 위험과 단일 `origin`·기본 upstream 전제를 가진다. 완화: `feat/<feature>` 브랜치로 한정하고(`main` 직접 커밋·푸시 불가), 최종 `gh pr merge` 전 `force_ask` 게이트를 유지한다.
  - **위험 2 (`permissionOverrides` 권한 상승):** 프리픽스 매칭 + 턴/세션 지속이면 훅 빈 stdout 폴백 경로(`git push --force`, `git add -A`)가 무확인 통과할 수 있다. 완화: 0단계 실측에서 수명·매칭 폭·체이닝을 확인해 단일 호출·정확 일치가 아니면 즉시 금지하고 H3로 분류한다.
  - **위험 3 (`STEP_DOC_LIMIT` 13,575자 초과):** 현재 여유가 85자뿐이므로 `verification.md`는 문장을 줄이거나 같은 길이로 유지한다.
  - **위험 4 (ES2020 대상):** `tsconfig.tests.json` 대상이 ES2020이므로 테스트에서 `Object.hasOwn`을 쓰지 않는다.
  - **위험 5 (Windows ↔ macOS `agy` 호스트·셸·샌드박스 동작 편차 및 2-머신 핸드오프):** 한 OS의 실측 결과만으로 확정하면 다른 OS의 `PreToolUse` 페이로드(`cwd`·`GIT_*`), `zsh` 확장 규칙(`=cmd`), 샌드박스 정책(`BypassSandbox: false/true` 및 `pnpm`/Corepack `EPERM`)이 어긋날 수 있다. 특히 2026-12-06 macOS `agy 1.5.25` 선행 실기 점검에서 현행 `{"decision":"auto_approve"}` + `BypassSandbox: true`가 `node .claude/lib/gbrain-sync.mjs --dry-run`을 **무확인 자동 승인**하는 것이 관측돼, Windows와 macOS의 호스트 동작이 실제로 다를 가능성(Windows 전용 H1 또는 H3-b)이 커졌다. 완화: ① macOS에서 `pnpm@10.15.1` 사전 캐시와 0단계-A 대조군·페이로드 실측을 먼저 끝낸 뒤 macOS에서 구현·테스트를 완료하고, ② 코드 리뷰를 두 번 치르지 않도록 `implementation` 상태(`.claude/workflow-state.json` 핸드오프 커밋) 그대로 브랜치를 푸시해 Windows에서 0단계-B 실측과 3-상태 분기를 확정한 뒤 단일 `verification`·머지로 마무리한다.

---

## 5. 독립 설계 리뷰 반영 기록

### 1차 독립 설계 리뷰 (2026-12-05)
- **리뷰어:** 읽기 전용 독립 서브에이전트(`research`, 새 컨텍스트) — Critical 2, Major 6, Minor 6, 단순화 제안 3.
- **반영 요약:**
  - **C1:** `permissionOverrides` 프리픽스+지속 권한 상승 방지(0단계 수명·매칭 폭·체이닝 실측, 미입증 시 금지 후 H3 분류) 및 H3 `/permissions` 안내에서 광역 `git`·`pnpm wf` 제외.
  - **C2:** `tests/workflow/helpers/WfSandbox.ts` 변경 추가(`runAgyHumanGateHook`의 `GIT_CONFIG_GLOBAL` 등 기본 제거, `AllowedHumanGateEnvKey`·`omitPayloadCwd`·`workspacePaths` 확장).
  - **M1:** `hasMatchingEffectiveCwd` tautology 방지 및 `payload.cwd === root/.agents`·`WorkingDirectory` 키 대비를 0단계 실측에 명시, 명시적 상대 `Cwd`는 `baseCwd = null`로 fail-closed 거부.
  - **M2:** `hasUnsafeGitEnv` 11개 블랙리스트를 `GIT_*` prefix + allowlist + `SSH_ASKPASS*`·`HUSKY=0`으로 전환(0단계에서 `agy` 기본 `GIT_*` 키 로깅).
  - **M3:** `hasExactRepoFile`과 `hasExactRepoScript` 통합, `[` `]`·하드 링크(`nlink !== 1`)·끝 점·Windows 예약 장치명·대소문자 정확 일치 검증 추가, 구간 A 현재 슬라이스 세션 문서 한정, 구간 B `git add` 상한 64토큰 상향, `git commit -m` 1줄 제약 명시, 위험 1 완화 근거 정정.
  - **M4:** `qa-setup` RED 테스트(실측 비의존 불변 계약)와 `implementation` 0단계 실측 후 미니 RED→GREEN 순서 분리, H3 확정 시 `git` 화이트리스트 보류·`auto_approve` 빈 stdout 정리로 분기 고정.
  - **M5:** 0단계 실측 시 `phase === 'implementation'` `false` 정상 안내, `BypassSandbox: true` 명시, 4번 비공식 조합 생략(캐시 오염 방지), `git diff` 원복 검증 추가.
  - **M6:** `WorkflowDiet.test.ts:1104` 독립 `makeRepo` 사용(`sharedRepo` 오염 방지), `real` 실패 문구 `/cso` 중복 제거, `csoGuideLine`·`formatGateLines`·`decideTransition` 모두 `DEFAULT_CSO_REQUIRED` 참조로 통일.
  - **Minor 반영:** `GEMINI.md` 현재 크기 `22,973B` 정정, `verification.md` 42행 제목 대칭 및 동료 문구 일관 정리, PowerShell 5.1 argv 일치 테스트 1건 추가, `pass review` 차단 후 `pass cso` 엣지 메모, `자식 프로세스 없는` 한국어 순화.

### 2차 독립 설계 리뷰 (2026-12-06, macOS 실측 보강 후)
- **리뷰어:** 읽기 전용 독립 서브에이전트(`research`, 새 컨텍스트) — Critical 2, Major 3, Minor 4, 단순화 제안 3.
- **반영 요약:**
  - **C1:** macOS 선구현 → `implementation` 핸드오프 → Windows 0단계-B 실측·단일 검증·머지 흐름으로 §3.0·§6 재정렬, macOS 0단계-A에 비화이트리스트 `BypassSandbox: true` 대조군·`allow` 비교 추가, H3 이진 분기를 **3-상태(양 OS H1/H2 · macOS 작동+Windows 전용 H3-b · 양 OS H3)**로 확장해 Windows H3-b 시 macOS 정상 동작 삭제 방지.
  - **C2:** `GIT_PAGER` 임의 값 허용 제거(`'cat'` 또는 빈 문자열만 허용), `SSH_ASKPASS*`·`HUSKY` 대소문자 무시 키 검사, VS Code 통합 터미널 `GIT_ASKPASS`·`GIT_EDITOR` 주입 시 의도적 기본 확인창 폴백 제약을 §1·§3.1·`GEMINI.md`에 일관 명시.
  - **M1:** `payload.cwd === root/.agents` 실측 시에도 명시적 `args.Cwd` 부재 + `workspacePaths` 단일 일치 + `baseCwd = null` 조건을 강제해 상대 `Cwd: ".."` 경로 탈출 차단.
  - **M2:** macOS `pnpm@10.15.1` 사전 캐시·Seatbelt `EPERM` 재현 확인을 `qa-setup` 직전 선행 단계로 끌어올리고, `GEMINI.md` 5번에서 `runVitest`(`pnpm exec`)를 호출하는 `check-qa`를 순수 Node 목록에서 검증 포함 `wf`로 교정.
  - **M3:** 구간 A 세션 문서 파일명 매칭을 `.includes()` 대신 경계 정규식 `(?:^|[-_.])${escapeRegExp(state.feature)}(?:[-_.]|$)`로 좁히고, `GEMINI.md` 7번 `git commit -m` 안내에 금지 문자(백틱·`—`·`–`·`$`·`\`) 병기.
  - **Minor·단순화 반영:** macOS 셸 프로브를 `zsh -f -c` + `sh -c` 일치 비교로 보강(`~/.zshenv` 배제), `WfSandbox.ts` 대소문자 무시 env 정리, `STRICT_UNQUOTED_FORBIDDEN` `=` 차단을 모든 분기 공통 유지, `hasExactRepoFile` 끝 공백(`/[ .]$/`) 및 `git commit -m --` 차단, `verification.md:9` 정리 및 기존 테스트 단언·합산 바이트 예산 명시, 머리말 `정본:` 줄 3-상태 정합.

---

## 6. 실행 순서 (승인 후, macOS 선구현 → Windows 재검증·머지)

1. **사전 1회 (macOS, `qa-setup` 진입 전):** `pnpm@10.15.1` 사전 캐시(`corepack prepare pnpm@10.15.1 --activate`) 후 `pnpm wf check-links`와 macOS Seatbelt `EPERM` 재현 여부를 확인해 `GEMINI.md` 5번 범위를 확정한다.
2. **`qa-setup` (macOS, `High`):** `node .claude/workflow.mjs set-reviewer gpt` → `node .claude/workflow.mjs skip-qa "game/** 변경 없음 — 워크플로 CSO 옵셔널 전환 및 Antigravity 훅 자동 승인 보정"` → `tests/workflow/WfGateAndHookPolish.test.ts` 1단계(실측 비의존 RED 테스트) 작성 → `pnpm wf ready-impl` (RED 확인).
3. **`implementation` 1부 (macOS, `High`):**
   - **0단계-A (macOS):** 비화이트리스트 `BypassSandbox: true` 대조군 + `PreToolUse` 페이로드(`cwd`·`args`·`GIT_*`) + `auto_approve`/`allow` 격리 실측 → 임시 코드 즉시 제거(`git diff` 확인) → §7.1 갱신.
   - **1단계:** 실측 의존 테스트(2단계) 추가(미니 RED) → `.agents/hooks/` 구현 및 `WfSandbox.ts` 갱신.
   - **2단계:** `.claude/lib/transition.mjs` · `.claude/workflow.mjs` 구현.
   - **3단계:** 정본 및 루트 규칙 문서(`verification.md`, `workflow/README.md`, `ops-skill-routing.md`, `CLAUDE.md`, `GEMINI.md`)와 기존 회귀 테스트(`WorkflowDiet.test.ts`, 필요 시 훅 테스트 3종) 갱신.
   - **4단계 (핸드오프):** macOS에서 `pnpm wf verify` 통과를 확인한 뒤 **`implementation` 상태(`.claude/workflow-state.json` 포함) 그대로 커밋·푸시**해 Windows로 인계한다(편집 잠금 및 이중 리뷰 방지).
4. **`implementation` 2부 (Windows, `High`):** `git pull` → **0단계-B (Windows):** Windows `agy 1.5.25` 격리 실측 → §7.2 기록 및 3-상태 분기 확정(Windows 전용 H1/H2 델타 또는 분기 2·3의 `ops-environment.md` 갱신) → `pnpm wf start-verification` (통합 검사 통과).
5. **`verification` (Windows, `High`):** `node .claude/workflow.mjs canon-done ...` → 기능 단위 커밋 → 단일 독립 코드 리뷰(`gpt` 또는 `gemini`, 보안 기본선 포함) → (사용자 요청 시 `/gstack-cso` → `pass cso`) → `pnpm wf pass review`.
6. **`user-verification` → `pr-ready` → `done` (Windows, `Medium`):** Draft PR 생성 → 사용자 검토·`PR 승인` → 상태 확정·Draft 해제·squash merge(`force_ask` 1회) → `wf pr-done` → `gbrain-sync.mjs`.

---

## 7. `agy 1.5.25` 격리 실측 결과

### 7.1 macOS `agy 1.5.25` 선행 점검 (2026-12-06) 및 0단계-A 실측

- **장비·도구 환경:** macOS `27.2.1` (Build `26B131`) / `agy 1.5.25` / Node `v24.7.0` / Git `2.36.1` / 기본 셸 `/bin/zsh` / APFS(대소문자 비구분·보존, `package.json`과 `PACKAGE.JSON` 모두 존재 판정, `/tmp` → `/private/tmp`).
- **현행 훅 실기 점검 (`human-gates-agy.mjs`, 구현 전 `phase=pr-ready`):**
  - `BypassSandbox: true`로 `node .claude/lib/gbrain-sync.mjs --dry-run` 실행 시 **권한 확인창 없이 무확인 자동 승인**됨을 확인했다(현행 코드는 `{"decision":"auto_approve"}` 반환).
  - 채팅 승인 키워드 없이 `node .claude/workflow.mjs approve-plan`을 실행하자 `PreToolUse` `human-gates-agy.mjs`가 `deny`로 즉시 차단했다.
- **런타임 환경변수·셸·샌드박스 실측:**
  - VS Code 통합 터미널 경유 `run_command`에서 비어 있지 않은 대상 키는 `GIT_ASKPASS`, `GIT_EDITOR`, `GIT_PAGER`("cat"), `CLAUDE_CODE_SSE_PORT`였다(→ `WfSandbox.ts` 대소문자 무시 `^GIT_` 일괄 제거, `GIT_PAGER === 'cat'` 한정 허용, VS Code 터미널 의도적 폴백 명시 반영).
  - `zsh -f -c`는 따옴표 없는 `=ls`를 `/bin/ls`로 확장하는 반면 `sh -c`는 `=ls`를 그대로 유지함을 확인했다(→ `STRICT_UNQUOTED_FORBIDDEN` `=` 차단과 macOS `zsh -f` 프로브 보강 반영).
  - macOS Seatbelt 샌드박스(`BypassSandbox: false`)에서 직접 실행한 `./node_modules/.bin/biome check`(228파일) · `./node_modules/.bin/tsc`(`tsconfig.tests.json` · `game/tsconfig.json` `full`) · `./node_modules/.bin/vitest run`(60파일, 2,072 통과 / 1 조건부 스킵)은 모두 무확인 통과했다.
  - 로컬 `git` 쓰기(`node .claude/workflow.mjs start wf-gate-and-hook-polish` 내부 `git switch`)는 macOS Seatbelt 샌드박스에서도 `Unable to create '.../.git/index.lock': Operation not permitted`로 차단됨을 확인했다(→ `GEMINI.md` 5번의 로컬 `git` 쓰기·`wf start`를 OS 공통 `BypassSandbox: true`로 이동).
  - `/opt/homebrew/bin/pnpm`(Homebrew Node 24.7.0 Corepack shim, `pnpm@10.15.1` 미캐시 상태)은 다운로드 확인 프롬프트에서 멈추거나 `check-links`에서 종료 코드 1로 실패했고, `/Users/devHong/Library/pnpm/pnpm`은 `packageManager: pnpm@10.15.1` 관리 버전 디렉터리 생성(`~/Library/pnpm/.tools/pnpm`)과 `~/.npmrc` 읽기에서 Seatbelt `EPERM`으로 차단됐다.
- **0단계-A 실측 결과 (2026-12-06 macOS `implementation` 진입 직후 완료):**
  - `pnpm@10.15.1` Corepack 사전 캐시 후 macOS Seatbelt 샌드박스(`BypassSandbox: false`)에서 `pnpm -v` · `node .claude/workflow.mjs check-links` · `node .claude/workflow.mjs ready-impl`이 모두 종료 코드 0으로 통과했다(`~/.npmrc` `EPERM` 경고 1줄만 출력되며 실행 자체는 정상). 따라서 `GEMINI.md` 5번은 로컬 `git` 쓰기·`wf start`만 OS 공통 `BypassSandbox: true`로 이동하고 `pnpm`·검증 포함 `wf`(`check-qa` 이동 반영)는 Windows 전용을 유지한다.
  - `PreToolUse` 페이로드 실측(`human-gates-agy.mjs` 임시 진단 → 즉시 삭제 및 `git diff` 원복 확인):
    - `topKeys`: `["artifactDirectoryPath","conversationId","cwd","hookEventName","lastUserInput","modelName","rootConversationId","stepIdx","toolCall","transcriptPath","workspacePaths"]`
    - `hasCwd`: `true`, `cwdType`: `"string"`, `cwdShape`: `"matches_root"` (훅 프로세스 `process.cwd()`는 `<root>/.agents`이고 `payload.cwd`는 `<root>`와 일치)
    - `workspaceCount`: `1`, `toolName`: `"run_command"`, `argKeys`: `["CommandLine","WaitMsBeforeAsync","toolSummary"]`
    - `hasMatchingEffectiveCwd`: `true`
    - 훅 `process.env` 비어 있지 않은 대상 키: `["GIT_ASKPASS"]` (VS Code 통합 터미널 상속)
  - **대조군 실측 결과:** 비화이트리스트 `BypassSandbox: true` 명령(`node -e "console.log('control-probe')"`)도 확인창 없이 통과했다. 즉 현재 macOS `agy` 세션은 `BypassSandbox: true` 자체에 확인창이 뜨지 않는 승인 모드이므로, 앞서 관측된 `gbrain-sync.mjs` 무확인 통과는 `{"decision":"auto_approve"}`의 프롬프트 생략 효력을 단독 입증하지 않는다. 따라서 `auto_approve` · `allow` · `permissionOverrides`의 실제 프롬프트 생략 여부와 최종 3-상태 분기는 **기본 확인창이 실제로 뜨는 Windows 0단계-B 격리 실측**으로 확정한다.

### 7.2 Windows `agy 1.5.25` 0단계-B 합류 실측 (2026-12-06 완료)

- **장비·권한 환경:** Windows / `agy` CLI (`auto` 모드 상시 사용) / 글로벌 `/permissions` 허용 목록 13건(`node` · `pnpm wf` · `gh` · `git push` 미포함).
- **`PreToolUse` 페이로드 실측(`human-gates-agy.mjs` 임시 진단 → 즉시 삭제 및 `git diff` 원복·임시 파일 삭제 확인):**
  - `topKeys`: `["artifactDirectoryPath","conversationId","cwd","hookEventName","lastUserInput","modelName","rootConversationId","stepIdx","toolCall","transcriptPath","workspacePaths"]` (macOS와 동일)
  - `hasCwd`: `true`, `cwdType`: `"string"`, `cwdShape`: `"matches_root"` (훅 프로세스 `process.cwd()`는 `<root>\.agents`이고 `payload.cwd`는 `<root>`와 일치)
  - `workspaceCount`: `1`, `toolName`: `"run_command"`, `argKeys`: `["BypassSandbox","CommandLine","WaitMsBeforeAsync","toolSummary"]`
  - `hasMatchingEffectiveCwd`: `true` (**H1 가설 배제 확정**)
  - 훅 `process.env` 비어 있지 않은 대상 키: `["GIT_ASKPASS"]` (VS Code 통합 터미널 상속, macOS와 동일)
- **응답 형식 및 대조군 실측:**
  - `BypassSandbox: true`에서 `probe-control`(빈 stdout) · `probe-auto-approve`(`{"decision":"auto_approve"}`) · `probe-allow`(`{"decision":"allow"}`) 모두 오류 없이 통과했다.
  - 추가 대조군 `node .claude/lib/gbrain-sync.mjs --dry-run` · `pnpm wf check-docs` · `git push --dry-run` · `git push`(0 ahead) 역시 현재 `auto` 모드에서는 모두 확인창 없이 통과했다.
  - Google Antigravity 공식 문서(`antigravity.google/docs/hooks`)에서 `"allow"`는 기본 정책 위임, `"auto_approve"`는 기본 정책 프롬프트 자동 승인으로 정의돼 있음을 확인했다.
- **잠정 분기 결정 (잠정 분기 1 유지 — 대조군 미재현):**
  - 확인된 사실: 양 OS 모두 `payload.cwd`가 저장소 루트와 일치해 H1이 배제됐고, `{"decision":"auto_approve"}`가 런타임 오류 없이 통과하며 공식 문서 스펙과 일치함을 확인했다.
  - 미확인 한계와 진행 기준: macOS·Windows 양쪽 모두 사용자가 상시 `auto` 모드를 유지해 확인창이 뜨는 대조군이 재현되지 않았으므로, 단일 호출 자동 승인 효력 자체는 현 시점 미입증 상태다. 사용자가 상시 `auto` 모드 기준 현재 동작에 문제가 없음을 확인함에 따라 `{"decision":"auto_approve"}`와 `PR 승인` 이후 한정 `git` 화이트리스트를 잠정 유지하고 `docs/development/spec/ops-environment.md`는 수정하지 않는다. 향후 `pr-ready`나 차기 슬라이스 실전에서 확인창이 재발하면 별도 후속으로 H3 분기(`/permissions` 최소 안내)를 적용한다.
