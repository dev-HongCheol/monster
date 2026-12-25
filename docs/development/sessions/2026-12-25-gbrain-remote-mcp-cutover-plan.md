# gbrain 원격 HTTP MCP 전환 및 로컬 PGLite 퇴역 계획 (F192)

- **작성일:** 2026-12-25
- **브랜치:** `feat/gbrain-remote-mcp-cutover`
- **상태:** 계획 검토 중
- **리뷰어:** `gpt` (확정 — `.agents/hooks/**`·`.claude/lib/**` 보안 민감 경로와 핵심 정본 변경 교차 검증, `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) · [`spec/ops-environment.md`](../spec/ops-environment.md) · [`workflow/pr-ready.md`](../workflow/pr-ready.md) — 원격 HTTP MCP 단일화, 클라이언트 연결 검증 기준, 로컬 PGLite 절차·스크립트 퇴역을 반영한다

---

## 1. 문제와 배경

직전 슬라이스(`feat/gbrain-remote-server-docs`)에서 전용 소형 리눅스 호스트에 원격 HTTP MCP 서버를 구축하고, 운영 원칙과 비공개 레포 전환 체크리스트를 [`ops-gbrain.md`](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) §9(원격 HTTP MCP 서버 운영)에 반영했다.

그러나 현재 저장소와 개발 장비에는 여전히 로컬 PGLite 단일 브레인 기준의 코드·훅·절차가 남아 있다.

1. **클라이언트 미전환:** 2026-12-25 실측 기준 Windows Antigravity 세션의 `gbrain` MCP는 아직 `transport: "stdio"` 로컬 PGLite(`local_path: "F:/work/monster"`)에 연결되어 있으며, 원격 서버 계정의 Linger 활성화와 Windows·Mac 양쪽 클라이언트의 OAuth 2.1 원격 `/mcp` 종단 호출 검증이 남아 있다.
2. **로컬 잠금 경고 및 일괄 동기화 코드 잔류:** `.agents/hooks/session-check-agy.mjs`가 `~/.gbrain/brain.pglite/.gbrain-lock/lock`을 상시 검사하고, `.agents/hooks/human-gates-agy.mjs`가 `.claude/lib/gbrain-sync.mjs` 실행을 자동 승인 화이트리스트로 유지하며, `.claude/lib/gbrain-sync.mjs`(645줄)와 전용 테스트 `tests/workflow/AgyWorkflowSandboxAudit.test.ts`(605줄)가 남아 있다.
3. **정본·워크플로·지침의 이중 서술:** [`ops-gbrain.md`](../spec/ops-gbrain.md) 앞부분에 로컬 CLI·Ollama·PGLite 설치와 수동 동기화 절차가 그대로 남아 있고, [`pr-ready.md`](../workflow/pr-ready.md) §3·`CLAUDE.md`·`GEMINI.md`·[`ops-environment.md`](../spec/ops-environment.md)도 로컬 PGLite 잠금과 `gbrain-sync.mjs` 실행을 전제로 적혀 있다.

이 슬라이스는 백로그 **`F192`**([`next-up.md`](../next-up.md#1-지금-추천-작업--활성-대기열-상한-7개))를 완료하고, 로컬 PGLite 잠금 전제에서 파생되어 전제가 소멸한 백로그 **`F86`**([`backlog-docs.md`](../backlog-docs.md#문서-검색-색인-gbrain))을 함께 폐기하는 단일 슬라이스다.

## 2. 성공 기준과 범위 밖

### 성공 기준
1. **환경 전환 검증 완료 (머지 전 필수 게이트):** 사용자가 원격 서버 계정 Linger 활성화와 Windows·Mac 클라이언트(Claude Code·Antigravity) 원격 `/mcp` OAuth 2.1 연결 검증(`whoami` OAuth 전송·`read` 범위 확인, `sources_status`로 `monster` 원격 색인 상태 확인, `search` 질의 1건 성공)을 완료한다.
2. **로컬 PGLite 훅·스크립트·테스트 퇴역:**
   - `.claude/lib/gbrain-sync.mjs`와 전용 테스트 `tests/workflow/AgyWorkflowSandboxAudit.test.ts`가 삭제된다.
   - `.agents/hooks/session-check-agy.mjs`에서 로컬 PGLite 잠금 검사 로직이 제거되고, 홈에 옛 `~/.gbrain/brain.pglite/.gbrain-lock/lock` 파일이 남아 있어도 오경고를 출력하지 않으며, 필수 `gstack` 스킬·워크플로 `phase` 점검과 보안 정화 계약이 유지된다.
   - `.agents/hooks/human-gates-agy.mjs`에서 `gbrain-sync.mjs` 자동 승인 분기가 제거되어 화이트리스트가 3종(`wf` 사람 게이트 4종 · `gh pr ready` · `PR승인` 후 한정 `git`)으로 축소되고, `node .claude/lib/gbrain-sync.mjs`가 자동 승인되지 않는다.
   - 기존 `gbrain-sync.mjs`로 검증하던 `hasExactRepoScript` 외부 junction/심볼릭 링크 차단 보안 회귀 테스트는 `.claude/workflow.mjs` 대상으로 이관해 보안 커버리지를 보존한다.
3. **정본·워크플로·지침 단일화:**
   - [`ops-gbrain.md`](../spec/ops-gbrain.md)에서 로컬 전용 절(`§1`·`§3.3`·`§4`·`§5.1`·`§5.2`·`§5.6`·`§5.10`)을 결번으로 퇴역하고, 원격 호스트에서도 유효한 설계 근거(`§3.1`·`§3.2`), 알려진 함정(`§5.3`·`§5.4`·`§5.5`·`§5.7`·`§5.8`·`§5.9`), 운영 절차(`§6.1`·`§6.2`), 원격 운영([§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) + 신설 `§9.5` 클라이언트 연결·검증)만 남기며, 최하단 `## 기각된 대안`에 로컬 PGLite 구성을 반전 항목으로 기록한다.
   - [`pr-ready.md`](../workflow/pr-ready.md) §3, `CLAUDE.md`, `GEMINI.md`, [`ops-environment.md`](../spec/ops-environment.md) §6, [`spec/README.md`](../spec/README.md)에서 로컬 PGLite 잠금·`gbrain-sync.mjs` 안내를 제거하고 원격 자동 동기화 기준으로 정합화한다.
   - `ops-gbrain.md`·`pr-ready.md` 절 퇴역·개명으로 깨지는 직전 슬라이스 기록 3개 파일의 앵커만 파일 경로 링크로 치환해 서술 내용을 보존하면서 `DocLinks.test.ts`를 통과한다.
4. **공개 레포 보안 경계 유지:** 원격 서버 도메인, 계정명, SSH 별칭, 내부 포트·경로, OAuth 자격 증명과 액세스 토큰이 어떤 커밋 파일에도 포함되지 않는다.
5. **검증 및 보안 감사 통과:** `pnpm wf check-links`, `pnpm wf check-docs`, `pnpm wf verify`(전체 타입·린트·Vitest), `/cso` 보안 감사(`CSO_PATHS` 해당), 독립 코드 리뷰가 모두 통과한다.

### 범위 밖 (비목표)
- **원격 호스트 서버 측 코드·인프라 변경:** 비공개 레포 전환용 Deploy Key 적용과 `self-hosted` runner 검토(`F193`), 자동 동기화 타이머 실패·삭제 파일 알림 모니터링(`F194`)은 보관 백로그에서 별도 슬라이스로 다룬다.
- **`README.md` 색인 배제 해소(`F85`):** gbrain 본체의 `SYNC_SKIP_FILES` 동작은 원격 서버에서도 동일하며 이번 전환 범위 밖이다.
- **순수 셸 파서 테스트의 예시 문자열 일괄 교체:** `tests/workflow/AgyHookUxPolish.test.ts`, `tests/workflow/WfAgyHookPrPolishA.test.ts`, `tests/workflow/WfGateAndHookPolish.test.ts`는 파일 존재와 무관한 순수 문자열 토큰화·질문 턴 차단 테스트에 임의의 명령 예시로 `node .claude/lib/gbrain-sync.mjs`를 쓰고 있으므로 이번 PR에서 불필요하게 건드리지 않는다.
- **로컬 장비의 `~/.gbrain`·`~/gbrain`·Ollama 수동 제거 자동화:** 각 장비의 로컬 디렉터리 삭제와 Ollama 정리 여부는 원격 연결 검증 완료 후 사용자가 장비별로 직접 수행한다.

## 3. 대안 비교 및 결정

### 결정 1: `session-check-agy.mjs`의 로컬 잠금 검사 처리 (제거 vs 원격 헬스 체크 추가 vs 유지)
- **대안 1 (로컬 잠금 검사 유지):** 원격 MCP로 전환한 뒤에도 옛 `~/.gbrain/brain.pglite/.gbrain-lock`이 남아 있거나 다른 작업으로 로컬 DB를 열면 불필요한 경고가 뜨고, 퇴역한 로컬 PGLite 파싱·프로세스 조회 코드가 계속 남는다.
- **대안 2 (`SessionStart` 훅에서 원격 `/health` 네트워크 점검 추가):** 훅에서 외부 HTTPS 요청을 보내면 오프라인·느린 망·방화벽 환경마다 세션 시작이 지연되거나 타임아웃으로 막히고, 원격 도메인 식별자를 훅 설정으로 관리해야 한다. 또한 `gbrain` MCP 미연결은 이미 `GEMINI.md` 4번 규칙(도구 목록 부재 시 `[!CAUTION]` 배너 출력)이 세션 시작 직후 정확히 감지한다.
- **채택안 (로컬 PGLite 잠금 검사 완전 제거):** `session-check-agy.mjs`는 로컬 파일시스템만 동기적으로 확인하는 필수 `gstack` 스킬·워크플로 `phase` 점검 훅으로 단순화하고, 원격 MCP 연결 누락 감지는 `GEMINI.md` 4번 규칙에 일원화한다.

### 결정 2: `ops-gbrain.md` 절 정리와 깨진 앵커 처리
- **대안 1 (기존 `§1`·`§3.3`·`§4` 제목을 억지로 유지하고 본문만 덮어쓰기):** `§3.3 브레인은 PGLite 로컬`처럼 제목 자체가 폐기된 로컬 아키텍처를 담고 있어 [`docs-references.md`](../spec/docs-references.md#11-기각뒤집힌-안을-남기는-법) §11(정본에 폐기 용어 남기지 않기)과 충돌한다.
- **대안 2 (`§1`·`§4` 결번을 새 원격 절차로 재사용):** [`docs-references.md`](../spec/docs-references.md#5-절-번호--위치는-보장하고-의미는-보장하지-않는다) §5의 「번호를 재사용하지 않는다」 원칙을 위반한다.
- **채택안 (로컬 전용 절 결번 처리 + 유효 절 현행화 + `§9.5` 신설 + 외부 앵커 3파일 치환):**
  - `§1`·`§3.3`·`§4`·`§5.1`·`§5.2`·`§5.6`·`§5.10`은 제거하고 결번으로 비워 둔다(기존 결번 `§2`·`§7`도 유지).
  - 원격에서도 유효한 `§3.1`·`§3.2`, `§5.3`·`§5.4`·`§5.5`·`§5.7`·`§5.8`·`§5.9`, `§6.1`은 원격 기준으로 문장을 다듬어 유지하고, 제목이 중립적인 `§6.2 색인을 언제 갱신하는가`는 원격 5분 자동 동기화 기준으로 내용을 전면 교체한다.
  - 클라이언트 연결·검증 절차는 빈 번호를 재사용하지 않고 [§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) 아래 신규 `§9.5`로 배치한다.
  - 직전 슬라이스 기록 3개 파일(`2026-12-25-gbrain-remote-server-docs-plan.md`, `2026-12-25-gbrain-remote-server-setup.md`, `docs/qa/gbrain-remote-server-docs-review-issues.md`)에서 사라진 앵커를 가리키는 링크 7곳만 서술 변경 없이 파일 경로 링크로 내린다([`docs-references.md`](../spec/docs-references.md#10-깨진-링크와-내용-변경을-구분한다) §10의 삭제·통합 링크 치환 규칙 준수).

### 결정 3: 백로그 `F86` 처리
- **대안 1 (`F86`을 `backlog-docs.md`에 열림으로 유지):** `F86`은 로컬 PGLite 잠금 때문에 `wf`가 체크포인트를 못 읽는다는 전제 아래 수동 `pnpm wf gbrain-synced <sha>` 기록 명령을 도입하는 설계다. 로컬 동기화가 폐기되고 원격 5분 자동 동기화 + 모니터링(`F194`)으로 대체된 뒤 열어 두면 다음 세션이 폐기된 전제를 다시 집을 위험이 있다.
- **채택안 (`F86` 폐기 후 아카이브 이관):** 원격 5분 자동 동기화와 `F194`(동기화 실패·삭제 파일 알림 모니터링)로 전제가 대체됐으므로 `pr-ready` 상태 확정 시 `F192`(완료)와 함께 `F86`(폐기)을 `backlog-implement-archive.md`로 이관한다.

### 결정 4: 환경 전환 검증과 머지 순서
- **대안 1 (코드·문서만 먼저 머지하고 Win/Mac 원격 연결은 추후 확인):** Antigravity CLI나 Claude Code의 원격 OAuth 2.1 연결에서 호환성 문제가 나오면 `main`에 로컬 동기화 스크립트와 복구 문서가 이미 사라진 상태가 된다.
- **채택안 (`feat/gbrain-remote-mcp-cutover` 브랜치에서 코드·문서 정리를 마친 뒤 `user-verification` 게이트에서 Win/Mac 원격 `/mcp` 연결 및 Linger 활성화를 실측 검증하고 `PR승인` 후 머지):** 브랜치가 `main`과 격리되어 있으므로 전환 검증이 통과하기 전까지 `main`의 로컬 폴백이 안전하게 유지되며, 연결 중 제약이 발견되면 머지 전에 `rework`로 정책을 조정할 수 있다.

## 4. 구현 상세

### 4.1 훅·스크립트 퇴역 및 보안 회귀 보존

> **쉬운 풀이:** 로컬 DB 잠금 감시와 수동 동기화 스크립트를 걷어 내어, 새 세션을 열 때 불필요한 로컬 잠금 경고가 뜨지 않고 PR 머지 뒤 로컬 동기화 스크립트를 자동 승인하는 경로도 깔끔히 사라집니다.

1. **`.claude/lib/gbrain-sync.mjs` (삭제):**
   - 로컬 PGLite 잠금 해제(`taskkill`/`process.kill`)와 `bun` 문서·코드 일괄 동기화를 담당하던 645줄 스크립트를 제거한다.
2. **`.agents/hooks/session-check-agy.mjs` (수정):**
   - 제거 대상: `MAX_VALID_DATE_MS`, `SAFE_SUBCOMMAND_RE`, `RECENT_ACQUIRE_GRACE_MS`, `GbrainLockInfo`, `ReadLockIo`, `LockHolderDeps`, `isProcessAlive`, `parseLockInfo`, `readLockContent`, `findGbrainLockHolder`, `evaluateSessionCheck`의 `lockHolder` 분기 및 `SessionCheckDeps`의 락 관련 DI 필드(`nowMs`·`kill`·`isProcessAlive`·`readLockContent`·`readLockIo`).
   - 유지 대상: `hasCodeEvaluationArg`, `resolveExecutionMode`, `dispatchExecutionMode`, `detectProductDir`, `findMissingGstackSkills`, `evaluateSessionCheck`의 필수 `gstack` 스킬 누락 점검과 워크플로 `phase` 표기 및 `indeterminate` 경고 경로, 상단 주석 현행화.
3. **`.agents/hooks/human-gates-agy.mjs` (수정):**
   - `GBRAIN_SYNC_SCRIPT_REL` 상수와 `matchAutoAllowCommand`의 3번 분기(`node .claude/lib/gbrain-sync.mjs [--dry-run] [--source monster]`)를 제거한다.
   - 상단 주석과 JSDoc의 화이트리스트 설명을 4종에서 3종(`wf` 게이트 4종 · `gh pr ready`[번호 생략] · `pr-ready`/승인 턴 `user-verification`의 한정 `git add`/`commit -m`/`push`)으로 갱신한다.
4. **테스트 및 헬퍼 정비:**
   - `tests/workflow/AgyWorkflowSandboxAudit.test.ts` (삭제): `.claude/lib/gbrain-sync.mjs` 전용 테스트 605줄 전체를 삭제한다.
   - `tests/workflow/AgySessionCheck.test.ts` (수정): 삭제된 락 단위 테스트(`isProcessAlive`, `readLockContent`, `findGbrainLockHolder`)를 제거하고, ① 잔여 `~/.gbrain/brain.pglite/.gbrain-lock/lock`(살아 있는 PID 포함)이 있어도 `evaluateSessionCheck`와 CLI 스모크가 무경고(`null`/빈 stdout)를 반환하는 퇴역 회귀 테스트를 추가하며, ② 기존 DI 필드 무시(`deps`·`homeDir`·`readPhaseState`·`existsSync`)·`workspacePaths[0]` 우선순위·4종 `phase` 배너·변조된 `phase` 정화·`resolveExecutionMode`·링크 실행(`direct`·`import-eval`·`import-print`) 계약을 모두 유지한다.
   - `tests/workflow/AgyHumanGatePolicy.test.ts` (수정):
     - 기존 `gbrain-sync.mjs` 외부 junction/심볼릭 링크 차단 보안 테스트(5번)를 **`.claude/workflow.mjs` (`node .claude/workflow.mjs approve-plan` + 외부 junction `.claude` 디렉터리)** 대상으로 이관해 `hasExactRepoScript` 실경로 검증 회귀망을 보존한다.
     - 기존 `gbrain-sync` 자동 승인 테스트를 퇴역 회귀 테스트로 교체해 `pr-ready`·`done` 단계에서도 `node .claude/lib/gbrain-sync.mjs`가 `auto_approve` 되지 않고 `null`을 반환함을 검증한다.
   - `tests/workflow/helpers/WfAgyHooks.ts` (수정): `AgySessionCheckOptions`와 `prepareAgySessionCheckInvocation`에서 `gbrainLockPid`·`gbrainLockAcquiredAtMs`·`gbrainLockRaw` 옵션을 제거하고 JSDoc을 갱신한다.
   - `tests/workflow/helpers/WfSandboxCore.ts` (수정): `stubClaudeScripts`에서 `.claude/lib/gbrain-sync.mjs` 스텁 1줄과 JSDoc 언급을 제거한다.

### 4.2 정본 및 운영 문서 단일화

> **쉬운 풀이:** gbrain 안내 문서를 원격 HTTP MCP 서버 한 가지 기준으로 정리해, 새 장비에서 로컬 DB나 Ollama를 깔지 않고 원격 서버에 바로 연결해 쓰는 방법과 PR 머지 뒤 확인 사항만 남깁니다.

1. **[`docs/development/spec/ops-gbrain.md`](../spec/ops-gbrain.md) (정본 갱신):**
   - 머리말 4요소(`# 제목`, `> 질문`, `최초 작성: 2026-07-25`, `상태: CONFIRMED`) 유지(수정 이력·최종 갱신 줄 금지).
   - 제거(결번 유지): `§1`(무엇이 설치되는가), `§3.3`(PGLite 로컬), `§4`(로컬 재현 절차), `§5.1`·`§5.2`·`§5.6`·`§5.10`(로컬 Windows·PGLite 전용 함정). 기존 결번 `§2`·`§7`도 재사용하지 않는다.
   - 유지·현행화:
     - `§3.1`·`§3.2`: 자체 호스팅 원격 호스트 Ollama + `snowflake-arctic-embed2`(1024차원) 선택 근거로 문구 정비.
     - `§5.3`·`§5.4`·`§5.5`·`§5.7`·`§5.8`·`§5.9`: 원격 서버에서도 유효한 6개 함정 유지(로컬 전용 명령·경로 표현 제거).
     - `§6.1`: 원격 HTTP MCP 검색 라우팅과 `sources_status` 지연 확인 유지(로컬 CLI 직접 호출·PGLite 잠금 문구 제거).
     - `§6.2`: 로컬 `gbrain-sync.mjs`·수동 PID 종료 절차를 전면 제거하고, 원격 5분 자동 동기화·OAuth `read` 전용 제약(`sync_brain` 미사용)·삭제 파일 잔류 확인 절차로 교체.
     - `§8`: 완료된 「여러 장비가 같은 브레인 공유」 항목을 제거하고, `/sync-gbrain` 항목에서 로컬 잠금·`gbrain-sync.mjs` 언급을 걷어 낸다.
     - `§9`: 도입부의 삭제된 절 링크를 정리하고, `§9.1`에 임베딩 모델·차원 브레인당 고정 제약(`§3.3`에서 이관)을 추가하며, **`§9.5 클라이언트(Claude Code · Antigravity) 연결과 검증`**을 신설해 공개 레포 캡슐화 기준 안에서 연결 절차 개요·검증 기준(`whoami`·`sources_status`·`search`)·오프라인 폴백을 명시한다.
   - 최하단 `## 기각된 대안`: `장비별 로컬 PGLite 브레인 + 일괄 동기화 스크립트(.claude/lib/gbrain-sync.mjs) (2026-12-25 반전)` 항목을 추가한다.
2. **[`docs/development/workflow/pr-ready.md`](../workflow/pr-ready.md) (§3 개편):**
   - `## 3. gbrain 색인 확인 (원격 자동 동기화)`로 제목과 본문을 개편한다.
   - 로컬 `node .claude/lib/gbrain-sync.mjs` 실행·실패 복구·`/mcp` 재연결 단계를 제거하고, 원격 5분 타이머 자동 반영 전제 아래 ① 삭제 파일 포함 머지 시 잔류 옛 슬러그 확인([`ops-gbrain.md`](../spec/ops-gbrain.md#57-지운-파일의-페이지가-색인에-남는다) §5.7)과 ② 머지 직후 즉시 최신 검색이 필요할 때 `sources_status` 확인(미반영 시 최대 5분 대기 또는 Grep 사용) 2단계로 간소화한다.
3. **`CLAUDE.md` · `GEMINI.md` · [`ops-environment.md`](../spec/ops-environment.md) · [`spec/README.md`](../spec/README.md) 정합화:**
   - `CLAUDE.md` 72줄: `gbrain` 설치 시·잠금 주의 표현을 `gbrain` MCP 연결 시·색인 지연 확인으로 정비한다.
   - `GEMINI.md`: 4번 규칙에서 타 세션 잠금 점유 사유를 원격 MCP 연결 누락·인증 만료로 바꾸고, 5번·7번 규칙의 `node .claude/lib/gbrain-sync.mjs`와 6번 규칙의 로컬 잠금 경고 병합 문구를 제거한다(`ClaudeMdSplit.test.ts` 24 KB 상한 준수).
   - [`ops-environment.md`](../spec/ops-environment.md) §6과 [`spec/README.md`](../spec/README.md) 표 1줄을 원격 HTTP MCP 기준으로 갱신한다.
4. **깨진 앵커 치환 3파일 (서술 불변):**
   - `docs/development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md`, `docs/development/sessions/2026-12-25-gbrain-remote-server-setup.md`, `docs/qa/gbrain-remote-server-docs-review-issues.md`에서 제거되는 앵커(`ops-gbrain.md#1-...`, `#33-...`, `#4-...`, `pr-ready.md#3-gbrain-색인-갱신-설치돼-있을-때`)만 파일 경로 링크(`../spec/ops-gbrain.md`, `../workflow/pr-ready.md`)로 치환한다.
5. **백로그 상태 확정 (`pr-ready` 단계):**
   - [`next-up.md`](../next-up.md)에서 `F192` 행 제거, [`backlog-docs.md`](../backlog-docs.md)에서 `F86` 행 제거, [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 `F192`(완료)와 `F86`(폐기) 기록.

## 5. 위험 요소 및 검증 계획

### 위험 요소와 대응
- **보안 회귀 (`hasExactRepoScript` · DI 오염):** `gbrain-sync.mjs` 제거와 함께 심볼릭 링크·DI 테스트까지 지우면 훅 보안 회귀망에 구멍이 생긴다. 심볼릭 링크 테스트는 `.claude/workflow.mjs`로 이관하고, DI 오염·변조된 `phase` 정화 테스트는 `gstack` 누락 경로에서 그대로 유지한다.
- **클라이언트 원격 OAuth 2.1 호환성 리스크:** Antigravity CLI 또는 Claude Code에서 원격 HTTP MCP OAuth 2.1 연결 중 예기치 않은 문제가 발생할 수 있다. `user-verification` 체크리스트에 Win/Mac 종단 연결 검증을 필수로 두어, 실측 통과 전에는 `main`에 머지하지 않는다.
- **문서 링크·형식 깨짐:** `ops-gbrain.md` 절 삭제 시 과거 문서 앵커가 깨질 수 있다. 위 3개 파일의 7곳 앵커를 치환한 뒤 `pnpm wf check-links`와 `pnpm wf check-docs`로 레포 전체를 검증한다.
- **민감 식별자 노출:** 원격 전환 검증 과정에서 다룬 도메인·토큰·SSH 별칭이 문서나 테스트에 섞이지 않도록 커밋 전 `git diff`와 `/cso`·독립 리뷰로 이중 확인한다.

### 검증 절차
1. **`qa-setup`:** `game/**` 변경이 없으므로 `pnpm wf skip-qa`로 인게임 QA 문서를 생략한다. `AgySessionCheck.test.ts`와 `AgyHumanGatePolicy.test.ts`에 신규·이관 테스트(잔여 `.gbrain-lock` 무경고, `gbrain-sync` 비승인, `.claude/workflow.mjs` junction 차단)를 먼저 추가해 RED를 확인한 뒤 `pnpm wf ready-impl`로 진입한다.
2. **`implementation` → `verification`:**
   - `pnpm wf check-links` · `pnpm wf check-docs` · `pnpm wf verify` 전체 통과 확인.
   - `pnpm wf canon-done docs/development/spec/ops-gbrain.md`, `pnpm wf canon-done docs/development/spec/ops-environment.md`, `pnpm wf canon-done docs/development/workflow/pr-ready.md` 기록.
   - `CSO_PATHS` 해당(`.agents/hooks/**`, `.claude/lib/**`, `tests/**/helpers/**`)이므로 `/cso`(Antigravity `/gstack-cso`) 보안 감사 수행 및 `pass cso` 기록.
   - 독립 코드 리뷰어(확정된 `gpt` 또는 `gemini`) 리뷰 수행 및 `pass review` 기록.
3. **`user-verification` (사용자 실환경 전환 체크리스트):**
   - 원격 서버 호스트 계정 Linger 활성화 확인(재접속·서비스 생존).
   - Windows(Claude Code · Antigravity) 원격 `/mcp` 연결 및 `whoami`·`sources_status`·`search` 확인.
   - Mac(Claude Code · Antigravity) 원격 `/mcp` 연결 및 `whoami`·`sources_status`·`search` 확인.
   - 검증 완료 후 사용자가 `PR승인`을 입력하면 `pr-ready`로 전이해 상태 확정·Draft 해제·스쿼시 머지를 진행한다.
