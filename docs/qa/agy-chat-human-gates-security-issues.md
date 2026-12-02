# Antigravity 사람 게이트 채팅 승인 전환 정적 보안 점검

- **검토 범위:** `.agents/hooks/human-gates-agy.mjs`, `CLAUDE.md`, `AGENTS.md`, `tests/workflow/helpers/WfSandbox.ts`, `tests/workflow/AgyChatHumanGates.test.ts`, `tests/workflow/GeminiCoexistenceCore.test.ts`
- **기준 커밋:** `5f90e0b45424a26f139fff987ea37af60cb10c46`
- **1차 점검 커밋:** `acb4a5b768e9e031f1303ab19d6c953b403fc9f1`
- **1차 gstack-cso 실행 ID:** `1796116097679-f142bcc6998e45da`

## 발견된 문제

1. **[Medium] `gh` 글로벌/서브커맨드 옵션 삽입으로 조기 머지 차단 우회 가능** — `.agents/hooks/human-gates-agy.mjs` (`extractPrPublishCommand`)
   - 근거: `tokens[1] === 'pr'`·`tokens[2]` 고정 인덱스로만 검사해 `gh -R owner/repo pr merge`·`gh --repo owner/repo pr ready`·`gh pr -R owner/repo merge`가 차단을 우회했다.
   - 상태: 수정됨 — `-R`·`--repo`·`--hostname` 등 옵션과 값 토큰을 건너뛴 뒤 `pr`과 `ready`/`merge`를 검사하도록 보강하고 회귀 테스트를 추가했다.

2. **[Medium] `pnpm`/`node` 값-인자 플래그 삽입으로 사람 게이트 우회 가능** — `.agents/hooks/human-gates-agy.mjs` (`extractWorkflowGateCommand`)
   - 근거: `tokens[idx].startsWith('-')`만으로 옵션을 건너뛰어 `pnpm -C . wf start demo`, `pnpm --dir <경로> run wf approve-pr`, `node -r <모듈> .claude/workflow.mjs approve-pr`처럼 값 토큰이 붙은 플래그가 끼면 게이트 검출이 누락됐다.
   - 상태: 수정됨 — 패키지 매니저 값-인자 플래그(`-C`, `--dir`, `--prefix`, `-F`, `--filter`, `--config`, `--cwd`)의 값 토큰을 함께 건너뛰고, `node`는 스크립트 토큰 위치를 직접 찾아 뒤 서브커맨드를 검사하도록 보강했다.

3. **[Medium] Windows 셸 래퍼(`cmd /c`, `pwsh -Command`) 비따옴표 다중 토큰 전달 우회 가능** — `.agents/hooks/human-gates-agy.mjs` (`extractWrappedShellCommand`)
   - 근거: `tokens[i + 1]` 단일 토큰만 추출해 `cmd /c pnpm wf approve-pr`·`powershell -Command gh pr merge`처럼 따옴표 없이 전달된 명령이 첫 토큰(`pnpm`·`gh`)만 남아 우회했다.
   - 상태: 수정됨 — POSIX 래퍼(`bash`·`sh`·`zsh`·`dash`)는 단일 명령 문자열(`rest[0]`)만 추출해 위치 인자 오탐을 막고, Windows 래퍼(`cmd`·`pwsh`·`powershell`)는 플래그 뒤 나머지 토큰 전체를 복원해 재귀 검사하도록 보강했다.

## 잔여 점검 항목 (1차)

- 외부 프로세스 실행(`exec`/`spawn`)·네트워크 호출·비밀값·자격증명 노출·의존성 변경 없음.
- 승인 통과 시 반드시 빈 stdout + 종료 코드 `0` 유지(`{"decision":"allow"}` 미사용).
- 정규식 백트래킹(ReDoS) 및 무한 재귀(`depth > 4` 컷) 없음 확인.
- 호스트 Docker 미설치로 컨테이너 기반 스캐너 미실행(`partial`).

## 차분 재점검 (`acb4a5b..7bbc9d5`)

- **기준 커밋:** `acb4a5b768e9e031f1303ab19d6c953b403fc9f1`
- **최종 구현 커밋:** `7bbc9d5f09c01315afd5a4dd3a75195e682b3ddb`
- **2차 gstack-cso 실행 ID:** `1796116476580-c090cc5e02881473`
- **결과:** No supported findings in the assessed scope. (신규 취약점 0건, `partial` — 호스트 Docker 미설치 동일)
- **검토 내용:** 1차에서 보고된 3건(`gh` 옵션 삽입 우회, `pnpm`/`node` 값-인자 플래그 우회, Windows 셸 래퍼 비따옴표 다중 토큰 우회)의 수정 코드와 회귀 테스트 10건 추가분에서 신규 취약점·비밀값 노출 없음 확인.

## 차분 재점검 (`7bbc9d5..cc745f8`)

- **기준 커밋:** `7bbc9d5f09c01315afd5a4dd3a75195e682b3ddb`
- **최종 구현 커밋:** `cc745f88ac53a9533c1d28a022e527505bb4f421`
- **3차 gstack-cso 실행 ID:** `1796117202529-a2ffa7694e1cae1c`
- **결과:** No supported findings in the assessed scope. (신규 취약점 0건, `partial` — 호스트 Docker 미설치 동일)
- **검토 내용:** 1차 독립 코드 리뷰 지적 10건(복수 게이트 전수 검증, 단일 `&`·`(...)`·`{ ...; }` 분리, `beforeKeyword` 인덱스 보정, 리다이렉션·`pnpm exec`·`env`/`command` 프리픽스·`cmd /c<명령>`, `isDirectExecution` 실경로 정규화, `<USER_REQUEST>` 래퍼 검증, `Array.isArray`·최상위 `try/catch`) 수정분과 회귀 테스트 28건 추가분에서 신규 취약점·비밀값 노출 없음 확인.
