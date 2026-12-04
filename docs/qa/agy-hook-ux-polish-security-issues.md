# Antigravity 훅 UX 보정 — 보안 점검 결과

- **날짜:** 2026-12-04
- **브랜치:** `feat/agy-hook-ux-polish`
- **기준 커밋(BASE):** `84607544fed4d74201ab77b32c3efb56e2642240`
- **점검 커밋(HEAD):** `9c44162a43285d98df7ab7d7eca56054a304ab06` (1차 `986e992`, 2차 증분 `6ae72da`, 3차 증분 `9c44162`)
- **도구:** `gstack-cso-launcher.exe` (1차 `--diff --base 8460754` run `1796386074180-58664b3463edb516`, 2차 증분 `--diff --base 986e992` run `1796387811719-be3fc9dff3bd991c`, 3차 증분 `--diff --base 6ae72da` run `1796388688683-f9873e856990e32d` — 호스트에 Docker가 없어 컨테이너 스캐너 6종 미실행, `gstack-cso read`·`history`로 변경 파일 전체 정적 OWASP·STRIDE·Agentic 감사 수행)

---

## 1. 점검 범위 및 스냅샷 제외 고지

`gstack-cso` diff 스냅샷은 정책상 `.agents/hooks.json`, `.agents/hooks/shell-parser-agy.mjs`, `.agents/hooks/human-gates-agy.mjs`, `.agents/hooks/thinking-gate-agy.mjs`, `.agents/hooks/session-check-agy.mjs`, `CLAUDE.md`, `GEMINI.md`를 에이전트 설정·실행 구성 제외 목록으로 분류한다. `gstack-cso read`의 정제 원본 리더와 `gstack-cso history`로 `8460754..986e992` 구간의 변경 파일 16개와 연관 훅(`.agents/hooks/gate-scripts-agy.mjs`)을 전수 정적 감사했다.

또한 이 호스트에는 Docker가 설치되어 있지 않아 컨테이너 기반 스캐너(Gitleaks, OSV-Scanner, Semgrep, zizmor, Trivy, Schemathesis)는 실행 전제조건 미충족으로 생략했고, 독립 에이전트 반증 대신 순차적 반증 점검으로 대체했다.

## 2. 발견 사항

평가 범위 내 근거가 성립하는 보안 취약점(Supported Findings)은 **0건**이다.

### 반증 후 취약점에서 제외한 관찰 사항

| # | 위치 | 검토 내용 및 반증 근거 | 처리 |
|---|---|---|---|
| N-1 | `.agents/hooks/human-gates-agy.mjs` (`hasMatchingEffectiveCwd`) | `toolCall.args.Cwd`가 상대 경로(`..`)로 들어오면 훅 프로세스의 작업 디렉터리(`.agents/`) 기준으로 해석돼 `root`와 일치할 이론적 여지가 있다. 다만 Antigravity CLI의 `run_command` 도구에는 `Cwd` 인자가 없고, IDE 변형에서도 절대 경로 계약이며, 허용 명령 3종 모두 상위 디렉터리에 공격자가 악성 파일을 미리 배치해야 실행이 성립해 취약점으로 성립하지 않는다. | 수정됨 (`6ae72da`, `payload.cwd` 기준 해석 및 빈·비문자열 거부) |
| N-2 | `.agents/hooks/shell-parser-agy.mjs` (`extractLatestUserRequest`) | 래퍼 제거 정규식이 여는 태그와 닫는 태그를 역참조로 묶지 않아 교차 태그가 섞인 비정상 문자열을 통과시킬 수 있다. 그러나 `lastUserInput`은 호스트가 사용자 채팅 입력에서 채우는 값이고 호스트 XML 래퍼는 항상 같은 태그 쌍으로 닫히므로 외부 공격자의 경계 침해 경로가 없다. | 수정됨 (`6ae72da`, `\1` 역참조 및 중첩 태그 검사 추가) |

## 3. 이상 없음 확인 항목 (OWASP Top 10:2025 · ASVS 5.0.0 · OWASP LLM/Agentic 2026 · STRIDE)

- **명령 주입 및 셸 파서 불일치 차단 (`ASVS v5.0.0-1.2.5`):** `auto_approve` 전용 파서(`parseSingleDirectCommand`)가 C0·DEL·C1 제어문자, 비-ASCII 공백, 스마트 따옴표, 유니코드 대시, 따옴표 밖 셸 메타문자, 인접 따옴표 결합, 작은따옴표 안의 `"`·`\`, 큰따옴표 안의 `$`·`\`·`` ` ``를 모두 선제 거부하고 기본 심사로 넘긴다. 변경된 훅 스크립트 자체는 `child_process`나 동적 코드 평가를 전혀 호출하지 않는다.
- **권한 경계 및 사람 게이트 강화 (`ASVS v5.0.0-8.2.2` · Agentic Top 10):** 사람 게이트 4종은 마지막 `<USER_REQUEST>` 블록의 3~5글자 순수 키워드 단독 일치만 허용한다. `gh pr merge`는 `pr-ready` 외 단계에서 `deny`, `pr-ready`에서는 항상 `force_ask`로 고정되며, `gh pr ready` 자동 승인은 번호·플래그 없는 3토큰 단독 실행과 `GH_REPO` 미설정, `HEAD === feat/<feature>` 일치를 모두 요구한다.
- **경로 순회 및 실경로 검증 (`ASVS v5.0.0-5.3.2`):** `resolveCachePath`는 `conversationId`의 SHA-256 24자리 해시만 파일명으로 사용하고, `hasExactRepoScript`와 `hasMatchingEffectiveCwd`는 `fs.realpathSync.native`로 실경로를 대조하며, `wf start` 슬러그는 `SLUG_RE`로 제한한다.
- **프롬프트 주입 방어 및 출력 정화 (`OWASP LLM01`):** `<hook-banner>`에 삽입되는 비신뢰 파일 필드(`.gbrain-lock`의 `subcommand`·`pid`·`acquired_at`, `.claude/workflow-state.json`의 `phase`)를 정규식과 허용 집합으로 정화한다.
- **예외 시 안전 실패 및 자원 소진 방어 (`ASVS v5.0.0-16.5.3` · STRIDE DoS):** 입력 파싱 실패나 예기치 않은 예외 시 `PreToolUse`는 `force_ask`, `PreInvocation`은 활성 단계에서 `terminate`로 안전하게 닫힌다. 셸 래퍼 재귀는 깊이 4로 제한하고, 트랜스크립트 tail 읽기는 `fstatSync(fd).isFile()` 확인 후 최대 1 MiB로 제한한다.
- **비밀값 및 공급망:** `8460754..986e992` 변경 파일 16개에 자격증명·API 키·개인 경로 하드코딩이 없으며, 의존성 파일 변경이나 외부 패키지 추가 없이 Node 내장 모듈만 사용한다.

## 4. 2차 증분 점검 (`986e992..6ae72da`)

- **실행:** `gstack-cso-launcher.exe start --diff --base 986e992de8b0f646153794d1e885806c8e45ee41` (run `1796387811719-be3fc9dff3bd991c`, `status=finished`, `findings=0`)
- **검토 내용:** 1차 코드 리뷰 수정 커밋(`6ae72da`, 6개 파일)에 대해 `gstack-cso history` 증분 diff를 전수 감사했다. XML 역참조 교차 태그 차단, `payload.cwd` 기준 상대 `Cwd` 해석, `realpath(root)/expectedRel` 외부 심볼릭 링크·junction 차단, `CLAUDE_PROJECT_DIR` 대조, worktree·비단독 `wf start` `force_ask`, 셸 줄 연속·빈 따옴표 우회 차단, 전이 명령 `deny` 우선, `unknown` phase 정화, `WfSandbox.ts` 테스트 도우미 API 축소 모두 보안 경계를 강화하는 변경이며 신규 취약점이나 비밀값 노출이 없다.

## 5. 3차 증분 점검 (`6ae72da..9c44162`)

- **실행:** `gstack-cso-launcher.exe start --diff --base 6ae72dadcf43aad7c6332bd44925b0fc8ab26666` (run `1796388688683-f9873e856990e32d`, `status=finished`, `findings=0`)
- **검토 내용:** 2차 리뷰 보완 커밋(`9c44162`, 4개 파일)의 증분 diff를 전수 감사했다. POSIX 토큰 내부 줄 연속(`\↵`) 공백 치환 제거, 비표준 단독 `wf start`까지 `force_ask` 통합, 상대 경로 `CLAUDE_PROJECT_DIR`의 저장소 루트 기준 해석, `probeDirectCommandArgvInPlatformShell`의 `sandboxRootOf` 경계 검사 모두 보안 경계를 강화하는 변경이며 신규 취약점이나 비밀값 노출이 없다.

## 6. 최종 판정

**통과** — `9c44162` 기준 미해결 보안 이슈 0건.
