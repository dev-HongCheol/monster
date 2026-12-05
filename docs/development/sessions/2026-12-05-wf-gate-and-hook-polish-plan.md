# 워크플로 `/cso` 옵셔널 전환 및 Antigravity 훅 자동 승인 보정

- **날짜:** 2026-12-05 (1차 독립 설계 리뷰 + macOS 교차 검증 보강 반영)
- **브랜치:** `feat/wf-gate-and-hook-polish`
- **상태:** 계획 작성 완료 (승인 대기)
- **권장 리뷰어:** `gpt` (`codex exec`, 오류·할당량 소진 시 Gemini 독립 서브에이전트 자동 폴백 — 승인 시 `wf set-reviewer`로 확정 기록)
- **정본:** [`workflow/verification.md`](../workflow/verification.md) · [`workflow/README.md`](../workflow/README.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`spec/ops-environment.md`](../spec/ops-environment.md) — `/cso` 보안 점검의 기본 선택(사용자 요청 시 실행) 정책과 Antigravity `pr-ready`·훅 자동 승인(H3 확정 시 `ops-environment.md`에 최소 `/permissions` 안내 추가, H1/H2 확정 시 `ops-environment.md`는 미수정하며 `user-verification` 정리 때 이 줄을 맞춘다) 기준을 반영한다. 런타임 판정 규칙은 `.claude/lib/transition.mjs` · `.claude/workflow.mjs` · `.agents/hooks/shell-parser-agy.mjs` · `.agents/hooks/human-gates-agy.mjs`와 그 JSDoc이 소유한다.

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
- 구현 0단계 격리 실측(Windows `agy 1.5.25`)으로 자동 승인 미작동 원인(H1 · H2 · H3)을 확정하고, H3인 경우 스키마 자체 미지원(H3-a)인지 `BypassSandbox: true` 한정 차단(H3-b)인지 구분해 본 문서 §7에 기록한다.
- **H1/H2(단일 호출 자동 승인 입증)인 경우:** `wf` 사람 게이트 4종 · `gh pr ready` · `node .claude/lib/gbrain-sync.mjs`, `pr-ready` 단계 상태 확정용 `git add` · `git commit -m` · `git push`, `user-verification` `PR 승인` 턴의 `.meta` `git add` · `git commit -m` · `git push`가 실측 통과 응답 형식으로 무확인 통과하며, `gh pr merge`는 `force_ask` 1회 확인창을 유지한다.
- **H3(호스트 정책상 `BypassSandbox: true` 강제 심사 또는 `permissionOverrides` 프리픽스 지속으로 권한 상승 위험)인 경우:** 권한 경계 우회나 Windows에서 실효 없는 `git` 화이트리스트를 넣지 않고 즉시 사용자에게 실측 결과를 보고한 뒤, `human-gates-agy.mjs`의 미작동 `auto_approve`를 빈 stdout(기본 정책 위임)으로 정리하고 `docs/development/spec/ops-environment.md`에 훅이 이미 보호하는 최소 범위의 공식 `/permissions` `allow` 규칙만 정본화한다(macOS 실기에서 H3-b 등 다른 동작이 확인되면 macOS에서 별도 교차 검증 후 후속 업데이트한다).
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
2. **훅 자동 승인 원인 확정 방식 — 구현 0단계 격리 실측 후 H1/H2/H3 분기 채택**
   - `auto_approve` 실패 원인을 추측해 `"allow"`로 치환하면 `BypassSandbox: true` 정책 한계(H3)나 `payload.cwd` 불일치(H1)일 때 같은 문제가 재발한다.
   - 특히 `permissionOverrides`가 프리픽스 매칭 + 턴/세션 지속으로 동작하면, 훅의 빈 stdout 폴백 경로(`git push --force`, `git add -A` 등)와 결합해 권한 상승을 일으키므로 **단일 호출·정확 일치가 실측 입증되지 않으면 `permissionOverrides`를 채택하지 않고 H3로 분류한다.**
3. **`PR 승인` 이후 `git` 자동 승인 범위 — 자식 프로세스 없는 경로 화이트리스트 채택 (H1/H2 확정 시)**
   - `pr-ready` 단계의 상태 표시 확정(`git add` · `git commit -m` · `git push`)과 게임 에셋 슬라이스의 `user-verification` `PR 승인` 턴 신규 `.meta` 커밋·푸시를 대상으로 한다.
   - `human-gates-agy.mjs`는 매 `run_command`마다 동기 실행되는 훅이므로 외부 `git` 자식 프로세스를 띄우지 않고, 순수 `fs` 실경로·하드 링크 검증(`hasExactRepoFile`)과 `GIT_*` 허용 목록(allowlist)으로만 제한한다. **H3 확정 시에는 실효 없는 죽은 코드를 남기지 않기 위해 `git` 화이트리스트와 `shell-parser-agy.mjs`의 `'git'` 추가를 보류한다.**

---

## 3. 만드는 것과 바꿀 파일

### 3.0 구현 0단계 — `agy 1.5.25` 1회 격리 실측 프로토콜 (Windows 기준, 커밋 제외)
> **쉬운 풀이:** 훅 코드를 본격적으로 고치기 전에, 실제 `agy 1.5.25`가 훅에 어떤 입력을 넘기고 어떤 응답을 받아야 확인창을 안 띄우는지, 그리고 `permissionOverrides`가 같은 턴의 다른 위험 명령까지 풀어 버리지는 않는지를 한 번 직접 측정해서 원인을 100% 확정한다. 이 단계는 현재 작업 장비인 Windows에서 수행하며, macOS `agy`의 페이로드·환경변수·샌드박스별 동작 차이는 macOS 실기에서 별도 교차 검증으로 확인한다.

1. **H1 측정 (`PreToolUse` 페이로드 및 런타임 `GIT_*` 환경변수):**
   - `human-gates-agy.mjs`에 임시 진단 코드(`os.tmpdir()` 단일 파일에 페이로드 최상위 키, `cwd` 키 존재 여부·타입·값[`root` vs `root/.agents` vs 기타], `workspacePaths`, `toolCall.name`, `toolCall.args` 키 목록[`WorkingDirectory` 등 별도 경로 키 확인], `hasMatchingEffectiveCwd` 결과, `process.env` 중 비어 있지 않은 `GIT_*`·`SSH_ASKPASS*`·`HUSKY` 키 이름 목록 기록 — 인자 본문·값 제외)를 잠시 넣고 무해 명령 1회를 실행한다.
   - *주의:* 실측 시점은 `phase === 'implementation'`이므로 기존 `matchAutoAllowCommand`가 `gbrain-sync.mjs`에서 `false`를 반환하는 것이 정상이다(오진 방지).
2. **H2 vs H3 측정 (명시적 `BypassSandbox: true` 무해 명령 + 임시 강제 응답 분기):**
   - H1 보정을 임시 적용한 상태에서 `BypassSandbox: true`로 실행할 때 기본 심사기가 실제로 프롬프트를 띄우는 무해 명령(`node .claude/lib/gbrain-sync.mjs --dry-run` 등 — 실제 프롬프트 유발 사전 확인)에 대해 순차 검증한다.
     1. `{"decision":"auto_approve"}`
     2. `{"decision":"allow"}`
     3. *(1·2 모두 실패 시에만)* `{"decision":"allow","permissionOverrides":["command(<정확한 단일 토큰열>)"]}` — 이 경우 **① 수명(단일 호출 vs 턴 잔여 vs 세션), ② 매칭 방식(정확 일치 vs 프리픽스), ③ 체이닝(`; echo x`) 허용 여부**를 함께 측정한다. *(4번 `auto_approve` + `permissionOverrides` 비공식 조합은 캐시 오염 방지를 위해 생략한다.)*
   - *macOS 분기 참고:* 1·2 모두 실패해 H3로 분류될 때는 `BypassSandbox: false`에서도 같은 응답이 프롬프트를 생략하는지 여부(가능한 무해 프롬프트 명령이 있을 때)를 함께 메모해, 스키마 자체 미지원(H3-a)인지 `BypassSandbox: true` 한정 차단(H3-b)인지 구분한다.
3. **정리 및 분기 확정:**
   - 임시 진단 코드와 `os.tmpdir()` 파일을 즉시 삭제하고 `git diff .agents/hooks/human-gates-agy.mjs`로 원복을 검증한다. 실측 결과를 §7에 기록한 뒤 아래 둘 중 하나로 확정한다.
   - **H1/H2 분기:** 1번(`auto_approve`) 또는 2번(`allow`), 또는 **단일 호출·정확 일치**가 입증된 3번(`permissionOverrides`)이 `BypassSandbox: true` 프롬프트를 생략 → §3.1 전체 구현.
   - **H3 분기:** 1·2 모두 실패하고 3번도 실패하거나 프리픽스 지속(권한 상승)으로 확인 → 즉시 사용자에게 실측 결과를 보고하고, **`git` 화이트리스트·`'git'` 실행파일 추가는 제외**한다. `human-gates-agy.mjs`의 미작동 `auto_approve` 분기를 빈 stdout(기본 정책 위임)으로 정리하고, `docs/development/spec/ops-environment.md`에 훅이 이미 `deny`/`force_ask`로 보호하는 최소 `/permissions` 규칙만 정본화한다. macOS 실기에서 H3-b 등 다른 결과가 나오면 macOS에서 별도로 추가 업데이트한다.

### 3.1 `.agents/hooks/shell-parser-agy.mjs` · `.agents/hooks/human-gates-agy.mjs` (수정)
> **쉬운 풀이:** (H1/H2 분기) 훅의 자동 승인 응답을 `agy 1.5.25` 실측 결과에 맞게 고치고, `PR 승인` 뒤에 나오는 현재 슬라이스 계획·백로그 문서와 `.meta`의 `git add` · `git commit -m` · `git push`만 좁게 허용해 최종 `gh pr merge` 커밋 메시지 확인창 1회만 남긴다. (H3 분기) 미작동 `auto_approve`를 정리해 빈 stdout으로 위임하고 `deny`/`force_ask` 안전망만 남긴다.

#### H1/H2 분기 구현 내용
- **`shell-parser-agy.mjs`:**
  - `ALLOWED_DIRECT_EXECUTABLES`에 `'git'`을 추가한다(`new Set(['pnpm', 'node', 'gh', 'git'])`).
  - 엄격 파서의 기존 차단 규칙(C0·DEL·C1 제어문자, 개행·탭, 비-ASCII 공백, 스마트 따옴표, 유니코드 대시, 큰따옴표 내부 `$`/`\`/`` ` ``, 작은따옴표 내부 `"`/`\`, 빈 따옴표, 인접 토큰 결합, 체이닝·리다이렉션·래퍼)은 유지한다.
- **`human-gates-agy.mjs`:**
  - **`hasMatchingEffectiveCwd(payload, root)` 보정 (0단계 H1 실측 결과에 한해 적용):**
    - `toolCall.args`에 `Cwd`·`cwd`(및 0단계에서 발견된 추가 경로 키, 예: `WorkingDirectory`)가 존재하면 엄격 검증한다(빈 문자열·비문자열·`root` 실경로 불일치 시 `false`).
    - `payload.cwd`가 `null`·비문자열·`''`이면 항상 `false` 거부한다.
    - 0단계 실측에서 `payload.cwd` 키가 아예 생략(`undefined`)되고 `run_command` 기본 cwd가 `workspacePaths[0]`임이 확인된 경우에만 `workspacePaths`가 단일 비공백 문자열이고 `args`에 명시적 `Cwd`가 없을 때 통과시킨다(`baseCwd`는 `null`로 유지해 명시적 상대 `Cwd`는 fail-closed 거부). 만약 `payload.cwd`가 `root/.agents`로 넘어오는 호스트 동작이 실측되면 문자열 비교 대신 **`isSameRealPath(payload.cwd, path.join(root, '.agents'))`**로 실경로 일치 여부를 검사해 macOS의 `/var` → `/private/var` 심볼릭 링크 환경에서도 깨지지 않게 한다.
  - **`buildAutoAllowResponse(tokens)` 단일 헬퍼:** 실측 통과 응답 JSON을 한 곳에서만 생성한다.
  - **공용 실경로 파일 검증 `hasExactRepoFile(root, token)` (기존 `hasExactRepoScript` 통합):**
    - `\`·`:`·`*`·`?`·`[`·`]`·`-` 시작·`.`/`..`/빈 세그먼트를 거부한다(스크립트 전용 호출에만 `./` 선두 1회 허용 옵션 유지).
    - 각 경로 세그먼트의 끝 점(`.$`)과 Windows 예약 장치명(`/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i`)을 거부한다.
    - `fs.lstatSync(abs)`로 심볼릭 링크 거부 + 일반 파일(`isFile()`) + **하드 링크 거부(`nlink === 1`)**를 확인한다(Windows NTFS · macOS APFS 공통 동작).
    - `fs.realpathSync.native`로 `path.relative(realRoot, realFile).split(path.sep).join('/') === normalizedToken` **대소문자 정확 일치**를 검증한다(저장소 밖 탈출·대소문자 우회 차단, macOS `/var` → `/private/var` 및 APFS 대소문자 비구분·보존 환경 대응).
  - **`git` 환경변수 가드 `hasUnsafeGitEnv()` (prefix + allowlist):**
    - 비어 있지 않은 `process.env` 키 중 `^GIT_` (대소문자 무시)는 무해 메타·표시 변수(`GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_AUTHOR_DATE`, `GIT_COMMITTER_NAME`, `GIT_COMMITTER_EMAIL`, `GIT_COMMITTER_DATE`, `GIT_PAGER`, `GIT_TERMINAL_PROMPT`, `GIT_OPTIONAL_LOCKS` + 0단계 Windows 실측으로 확인된 `agy` 기본 무해 변수)만 허용하고 나머지를 전면 거부한다. macOS 실기 검증에서 `zsh`·Homebrew·Xcode·macOS `agy`가 기본 주입하는 무해 `GIT_*` 변수가 추가 확인되면 macOS 후속 업데이트에서 이 허용 목록에 보강한다(반면 `GIT_ASKPASS` 등은 macOS IDE 터미널에서도 임의 실행 경로가 될 수 있어 계속 거부한다).
    - 추가로 `SSH_ASKPASS`, `SSH_ASKPASS_REQUIRE`가 비어 있지 않거나 `HUSKY === '0'`이면 거부한다.
  - **조건부 `git` 자동 승인 `matchPostApprovalGitCommand(tokens, root, state, payload)`:**
    - 공통 조건: `state.kind === 'known'`, `isHeadOnFeatureBranch(root, state.feature)`, `!hasUnsafeGitEnv()`.
    - **구간 A (`pr-ready` 단계):** `state.phase === 'pr-ready'` → `git add` 허용 경로는 상태 표시 확정 문서로만 한정한다.
      - 현재 슬라이스 세션 문서: `/^docs\/development\/sessions\/[A-Za-z0-9][A-Za-z0-9._-]*\.md$/`이면서 파일명이 `state.feature`를 포함(`workflow.mjs`의 `planDocPath` 규칙과 일치, `docs-references.md` §9 과거 세션 문서 불수정 준수).
      - 고정 백로그 5종: `docs/development/backlog.md`, `docs/development/backlog-implement.md`, `docs/development/backlog-docs.md`, `docs/development/backlog-archive.md`, `docs/development/backlog-implement-archive.md`.
    - **구간 B (`user-verification` + `PR 승인` 단독 입력 턴):** `state.phase === 'user-verification' && resolveExplicitApproval(payload.lastUserInput) === 'approve-pr'` → `git add` 허용 경로는 신규 Cocos 메타 파일로만 한정한다.
      - `/^game\/assets\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.meta$/` (`game/assets/.meta`·`..meta`·`dir./a.meta` 차단).
    - 허용 서브커맨드 3종(두 구간 공통):
      1. `git add <path...>`: `tokens.length >= 3 && tokens.length <= 64`, 모든 경로가 해당 구간 허용 목록 및 `hasExactRepoFile(root, p)`를 통과(플래그·`-A`·`--all`·`-u`·`-f`·`.`·`.claude/workflow-state.json` 전면 차단).
      2. `git commit -m "<msg>"`: `tokens.length === 4 && tokens[2] === '-m'`, `tokens[3].trim() !== ''`, `tokens[3].length <= 200` (단일 줄 `-m` 1개만 허용; `--no-verify`·`--amend`·`-a` 등 추가 옵션 구조적 차단).
      3. `git push`: `tokens.length === 2` (인자·플래그 0개, 현재 `feat/<feature>` 기본 upstream 푸시만 허용 — `--force`·`-f`·`--delete`·`origin main` 전면 차단).
    - **`gh pr merge` 불변식 유지:** `pr-ready` 단계의 `gh pr merge`는 기존 4번 우선순위 `force_ask`를 유지해 최종 스쿼시 커밋 메시지 확인창 1회를 항상 띄운다.

#### H3 분기 구현 내용 (호스트 정책 제한 확정 시)
- `shell-parser-agy.mjs`는 변경하지 않는다(`'git'` 미추가).
- `human-gates-agy.mjs`의 미작동 `auto_approve` 출력 분기를 제거해 빈 stdout(기본 정책 위임)으로 정리하고, 1~5번 우선순위(`deny`·`force_ask`) 안전망은 그대로 유지한다.
- `docs/development/spec/ops-environment.md`에 훅이 이미 `deny`/`force_ask`로 보호하는 **최소 `/permissions` `allow` 규칙**(`command(pnpm wf start)`, `command(pnpm wf approve-plan)`, `command(pnpm wf approve-pr)`, `command(pnpm wf rework)`, `command(gh pr ready)`, `command(node .claude/lib/gbrain-sync.mjs)`)만 안내한다. **광역 `command(pnpm wf)`와 `command(git add/commit/push)`는 위험 옵션(`git push --force`, `git add -A`, `git commit --no-verify`) 영구 무확인 위험이 있으므로 안내에서 제외한다.** 아울러 이 목록은 Windows 실측 기준이며 macOS에서는 로컬 `pnpm wf`의 샌드박스 통과 여부에 따라 `BypassSandbox: true` 대상(`gh pr ready`·`gbrain-sync.mjs` 등) 중심으로 조정될 수 있음을 1줄로 구분해 적는다.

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
| `docs/development/workflow/verification.md` | 3·5·34·38행 동료 문구 일관 정리("둘을 기록하면"·"보안 점검 없이 머지되는"·"`cso: 적용`이면" 수정), 36행 `## 선택 — 보안 (\`pass cso\`, 요청 시만)` · 42행 `## 필수 게이트 — 코드 리뷰 (\`pass review\`)`로 제목 대칭 맞춤 | `STEP_DOC_LIMIT` ≤ 13,575자 (현재 13,490자, 여유 85자 — 문구 축약으로 동등 이하 유지, `verification.md#` 앵커 참조 0건 확인) |
| `docs/development/workflow/README.md` | `verification` 행을 `(/cso는 요청 시 선택) · 커밋 · 코드 리뷰` / `pass review` (`pass cso` 선택)로 갱신 | 배달 문서 6종 합계 비포함 |
| `docs/development/spec/ops-skill-routing.md` | 이력 줄 갱신. 21행 표·30행·58행("보안 점검이 적용되면")을 사용자 요청 시 선택 실행으로 맞추고, 독립 코드 리뷰(GPT·Gemini)의 보안 기본선(비밀값·셸 인젝션·경로 탈출·권한 우회) 확인을 명시 | `sessions/` 링크 금지 |
| `CLAUDE.md` | 114행 명령 표("둘 다 통과하면" 수정)와 159행 9단계 뼈대에서 `cso`를 요청 시 선택으로 갱신 | 의무 독서 예산 ≤ 38,000자 (현재 36,639자, 여유 1,361자) |
| `GEMINI.md` | 7번 항목 갱신: (H1/H2 시) `PR 승인` 이후 상태 확정·`.meta`의 `git add` · `git commit -m "<1줄>"` · `git push` 단독 실행 규칙과 단일 `-m` 1줄 제약 명시 / (H3 시) 훅 `deny`·`force_ask`와 `ops-environment.md` `/permissions` 포인터 반영 | 확장 크기 ≤ 24,000B (현재 22,973B, 여유 1,027B) |
| `docs/development/spec/ops-environment.md` | *(H3 확정 시에만 수정)* 이력 줄 갱신 + 최소 `/permissions` `allow` 규칙 세트(`command(pnpm wf start/approve-plan/approve-pr/rework)`, `command(gh pr ready)`, `command(node .claude/lib/gbrain-sync.mjs)`)와 훅 `deny`·`force_ask` 우선순위 안내 추가(광역 `git`·`pnpm wf` 제외, Windows 실측 기준과 macOS `BypassSandbox: true` 대상 중심 차이 1줄 구분) | 기존 §1~§6 절 번호 유지, `sessions/` 링크 금지 |

### 3.4 테스트 및 테스트 도우미 (신설 1, 수정 2~5)
> **쉬운 풀이:** `qa-setup`에서는 실측 없이도 확실한 계약(CSO 옵셔널화와 위험 명령 차단)부터 RED 테스트로 작성하고, `implementation` 0단계 실측이 끝난 직후 확정된 응답 형식과 H1/H3 단언을 이어서 잠근다.

- **`tests/workflow/helpers/WfSandbox.ts` (수정 — H1/H2 분기 시):**
  - `runWf`의 `envFor`는 유지하고, `runAgyHumanGateHook`에서만 훅이 쓰지 않는 `GIT_CONFIG_GLOBAL`·`GIT_CONFIG_NOSYSTEM`·`GIT_CEILING_DIRECTORIES`를 기본 제거한다(그렇지 않으면 `envFor`가 무조건 주입하는 `GIT_CONFIG_GLOBAL` 때문에 모든 긍정 `git` 테스트가 실패한다).
  - `AllowedHumanGateEnvKey`에 테스트용 `GIT_*`·`SSH_ASKPASS`·`SSH_ASKPASS_REQUIRE`·`HUSKY` 키를 한정 추가하고, `omitPayloadCwd?: boolean`·`workspacePaths?: string[]` 옵션을 추가한다.
- **`tests/workflow/WfGateAndHookPolish.test.ts` (신설):**
  - **1단계 (`qa-setup` RED 작성 — 실측 비의존 불변 계약):**
    - `decideTransition`: `gates.cso.applies === true && cso_done === false`일 때 기본(`csoRequired` 생략) 통과, `csoRequired: true` 차단, `real` 실패 문구 `/cso` 중복 없음 검증.
    - `csoGuideLine` · `formatGateLines`: 기본 `선택(요청 시)` 및 `다음 /cso (요청 시):` 출력(변경 집합 불가 분기 포함), `csoRequired: true` 시 기존 `적용` 문구 복원 검증.
    - `WfSandbox` E2E: `csoApplicable: true` 저장소에서 `pass cso` 없이 `pass review`만으로 `user-verification` 전이 성공, `pass cso` 단독 실행 시 `cso_done: true`·`cso_commit` 저장 및 `verification` 유지, `invalidate` 시 `cso_done: false` 초기화 + `cso_commit` 보존 검증.
    - `human-gates-agy.mjs` 불변 거부 경계: `gh pr merge` `force_ask` 유지, 비허용 `git`(`git add -A`/`.claude/workflow-state.json`, `git commit --no-verify`/`--amend`, `git push --force origin main`, `git -c ...`, `main` 브랜치·타 phase) 빈 stdout 폴백 검증.
    - CSO 문서 정합성(`verification.md`, `workflow/README.md`, `ops-skill-routing.md`, `CLAUDE.md`).
  - **2단계 (`implementation` 0단계 실측 직후 추가 — 미니 RED→GREEN):**
    - *(H1/H2 시)* 확정 응답 JSON으로 `pr-ready` 허용 문서(현재 슬라이스 세션 문서 + 백로그 5종) `git add`·`git commit -m`·`git push` 및 `user-verification` `PR 승인` 턴 `.meta` `git add`·`git commit -m`·`git push` 통과 검증.
    - *(H1/H2 시)* 거부 경계: 타 슬라이스 세션 문서, `docs/development/sessions/sub/a.md`, `game/assets/.meta`, `..meta`, `dir./a.meta`, Windows 예약 장치명(실제 파일 생성 없이 경로 토큰으로 검증해 양 OS 호환), `[a-z]` glob, 심볼릭 링크(`process.platform === 'win32' ? 'junction' : 'dir'` 방식으로 양 OS 권한 오류 방지), 하드 링크(`nlink > 1`), 대소문자 변조 경로(APFS/NTFS 대소문자 비구분 환경), 64토큰 초과, 200자 초과·빈 커밋 메시지, `GIT_DIR`·`GIT_WORK_TREE`·`GIT_SSH_COMMAND`·`GIT_CONFIG_GLOBAL`·`SSH_ASKPASS`·`HUSKY=0` 주입 거부, 허용 `GIT_AUTHOR_NAME` 통과, `hasMatchingEffectiveCwd` H1 경계, `probeDirectCommandArgvInPlatformShell`로 한글·공백·하이픈 포함 `git commit -m` 플랫폼 셸(Windows PowerShell 5.1 · macOS/POSIX `sh`) argv 일치 1건.
    - *(H3 시)* 미작동 `auto_approve` 제거(빈 stdout) 및 `ops-environment.md` 최소 `/permissions` 안내(광역 `git`·`pnpm wf` 미포함) 정합성 검증.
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
  - **위험 5 (Windows ↔ macOS `agy` 호스트 동작 편차):** Windows 실측 결과만으로 확정하면 macOS의 `PreToolUse` 페이로드(`cwd`·`GIT_*`)나 샌드박스 정책(`BypassSandbox: false/true` 차이)이 어긋나 macOS에서 자동 승인이 불필요하게 폴백되거나 H3-b 경로를 놓칠 수 있다. 완화: 실경로 비교(`isSameRealPath` · `realpathSync.native`)와 양 OS 호환 테스트를 본 슬라이스에 미리 반영하고, macOS 실기에서 자동 테스트·페이로드 실측·샌드박스별 동작을 교차 검증한 뒤 차이가 확인된 항목만 macOS에서 후속 업데이트한다.

---

## 5. 독립 설계 리뷰 반영 기록 (1차, 2026-12-05)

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

---

## 6. 실행 순서 (승인 후)

1. **`qa-setup` (`High`):** `node .claude/workflow.mjs skip-qa "game/** 변경 없음 — 워크플로 CSO 옵셔널 전환 및 Antigravity 훅 자동 승인 보정"` → `tests/workflow/WfGateAndHookPolish.test.ts` 1단계(실측 비의존 RED 테스트) 작성 → `pnpm wf ready-impl` (RED 확인).
2. **`implementation` (`High`):**
   - **0단계:** `agy 1.5.25` `PreToolUse` 페이로드(`cwd`·`GIT_*`) 및 응답 형식 격리 실측 → 임시 코드 즉시 제거(`git diff` 확인) → §7 기록 (H3 확정 시 사용자 보고 후 분기).
   - **1단계:** 실측 의존 테스트(2단계) 추가(미니 RED) → 확정 분기(H1/H2 또는 H3)에 따라 `.agents/hooks/` 구현 및 `WfSandbox.ts` 갱신.
   - **2단계:** `.claude/lib/transition.mjs` · `.claude/workflow.mjs` 구현.
   - **3단계:** 정본 및 루트 규칙 문서(`verification.md`, `workflow/README.md`, `ops-skill-routing.md`, `CLAUDE.md`, `GEMINI.md`, H3 시 `ops-environment.md`)와 기존 회귀 테스트(`WorkflowDiet.test.ts`, 필요 시 훅 테스트 3종) 갱신.
   - **4단계:** `pnpm wf start-verification` (통합 검사 통과).
3. **`verification` (`High`):** `node .claude/workflow.mjs canon-done ...` → 기능 단위 커밋 → 독립 코드 리뷰(`gpt` 또는 `gemini`, 보안 기본선 포함) → (사용자 요청 시 `/gstack-cso` → `pass cso`) → `pnpm wf pass review`.
4. **`user-verification` → `pr-ready` (`Medium`):** Draft PR 생성 → 사용자 검토·`PR 승인` → 상태 확정·Draft 해제·squash merge(`force_ask` 1회) → `wf pr-done` → `gbrain-sync.mjs`.
5. **macOS 실기 교차 검증 및 후속 업데이트 (macOS 장비):** macOS에서 자동 테스트(`pnpm wf verify`)·`PreToolUse` 페이로드 실측·샌드박스 모드별(`BypassSandbox: false/true`) 훅 동작을 교차 검증하고, 차이가 발견된 항목만 macOS에서 후속 업데이트한다.

---

## 7. `agy 1.5.25` 격리 실측 결과

*(구현 0단계 Windows 실측 후 실측값과 확정 원인 H1/H2/H3[H3-a·H3-b 구분]을 기록한다. macOS 실기 교차 검증에서 별도 차이가 확인되면 후속 업데이트 시 반영한다.)*
