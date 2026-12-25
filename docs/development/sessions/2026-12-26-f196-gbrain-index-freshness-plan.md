# gbrain 최신 색인 대조 규칙 추가 계획 (`F196`)

- **작성일:** 2026-12-26
- **브랜치:** `feat/f196-gbrain-index-freshness`
- **상태:** 완료 (`feat/f196-gbrain-index-freshness` PR #170, 2026-12-26)
- **리뷰어:** `gpt` (확정 — 정본 소유권·문서 참조·크기 예산·경계 시나리오 교차 검증, `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) · [`workflow/planning.md`](../workflow/planning.md) — 세션 시작 최초 1회와 `planning` 진입 최초 1회 gbrain 최신 색인 대조 규칙, 중복·후속 턴 생략 조건, 불일치·오류·로컬 지연 시 처리 기준을 반영한다

---

## 1. 문제와 배경

`F193`에서 `main` 푸시(PR 머지) 시 GitHub `push` Webhook이 원격 호스트의 동기화 스크립트를 자동 실행하도록 전환했다. 그러나 Webhook은 요청을 수락(`202 Accepted`)하자마자 비동기로 동기화를 처리하므로, 머지 직후 동기화가 진행 중이거나 네트워크 오류·인증 만료로 지연된 상태를 클라이언트가 즉시 알아차리지 못한다(`F194` 실패 알림 모니터링은 아직 열림 상태다).

현재 [`ops-gbrain.md`](../spec/ops-gbrain.md#61-검색하는-법) §6.1(검색하는 법)과 [`CLAUDE.md`](../../../CLAUDE.md)의 검색 라우팅 규칙은 "검색 결과가 비었거나 엉뚱하면 `sources_status`로 `last_sync_at`·`last_commit`을 확인한다"는 **사후 확인**만 규정한다. 낡은 색인은 오류를 내지 않고 그럴듯한 점수로 오래된 문서를 돌려주므로, 결과가 엉뚱하다고 의심할 계기가 없으면 에이전트가 낡은 색인에 근거해 계획을 세우거나 답변을 내놓을 위험이 남는다. 반대로 매 턴 `sources_status`를 호출하면 도구 호출과 컨텍스트 토큰이 불필요하게 늘어난다.

따라서 사전 확인과 비용 절감의 균형을 맞추기 위해 **세션 시작 최초 1회**와 **비-`planning`에서 `planning`으로 처음 진입할 때 최초 1회**에만 최신 색인 여부를 대조하고, **이미 `planning`인 새 세션의 중복 대조와 `planning` 후속 채팅은 무시**하는 규칙을 문서 정본과 지침에 도입한다.

**분기 및 백로그 확인 결과:** 분기 시점에 로컬 `main`과 `origin/main`은 모두 `b49527ffe17c76fc1e2a51ea476cdf608f45226d`(`F193` 머지 커밋)으로 일치하며, 원격 `sources_status(id: "monster")`도 동일 커밋과 임베딩 완료(`embedded_through.state: "complete"`, `unembedded_pages: 0`) 상태임을 확인했다. [`next-up.md`](../next-up.md)의 `§0`(연속 후속)는 비어 있고 `§1`(활성 대기열 `F185`·`F186`·`F187`·`F118`)은 게임 코어와 워크트리 테스트 항목이라 이번 슬라이스와 겹치지 않는다. 보관 백로그의 최신 번호가 `F195`([`backlog-docs.md`](../backlog-docs.md))이므로 이번 작업에 신규 ID **`F196`**을 부여하고, 완료 시 `pr-ready` 단계에서 [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 이관 기록을 남긴다.

## 2. 성공 기준과 범위 밖

### 성공 기준

1. **정본 규칙 단일 소유 ([`ops-gbrain.md`](../spec/ops-gbrain.md#61-검색하는-법) §6.1):**
   - 최신 색인 대조의 기준(`sources_status(id: "monster")`의 `last_commit` 및 `watermark.embedded_through` ↔ 로컬 `origin/main`, 부재 시 `main`), 실행 시점(세션 시작 최초 1회 + 비-`planning`에서 `planning` 진입 최초 1회), 생략 조건(이미 `planning`인 새 세션의 중복 호출 방지 · `planning` 후속 채팅 무시), 불일치 방향 판별(원격 색인 지연 대 로컬 `origin/main` 미갱신), 호출 실패·미연결·`clone_state` 무시·내부 경로 비노출 경계를 명확히 규정한다.
   - 기존 앵커(`#61-검색하는-법`)와 표준 머리말 4요소를 유지한다([`docs-references.md`](../spec/docs-references.md#11-기각뒤집힌-안을-남기는-법) §11).
2. **공통 지침과 절차 문서 포인터 정합 ([`CLAUDE.md`](../../../CLAUDE.md) · [`GEMINI.md`](../../../GEMINI.md) · [`planning.md`](../workflow/planning.md#브랜치와-상태-초기화)):**
   - [`docs-references.md`](../spec/docs-references.md#3-1-소유권-지목이-기본이다) §3-1(소유권 지목)에 따라 상세 규칙을 여러 문서에 복제하지 않고, `CLAUDE.md`·`GEMINI.md`·`planning.md`에는 실행 트리거와 `ops-gbrain.md` §6.1 포인터만 간결하게 둔다.
   - `CLAUDE.md`의 `**검색 라우팅` 머리 표기를 유지해 [`ClaudeMdSplit.test.ts`](../../../tests/workflow/ClaudeMdSplit.test.ts) 단위 테스트와 호환된다.
   - `GEMINI.md` 4번·6번 규칙에서 미연결(`[!CAUTION]`)과 색인 지연·호출 오류(`[!WARNING]`) 배너 계층이 일관되게 연결된다.
3. **문서 예산·참조·보안 경계 검증 통과:**
   - 의무 독서 예산(`38,000`자 이하, 현재 여유 `1,456`자), `GEMINI.md` 확장 크기(`24,000`바이트 이하, 현재 여유 `9,109`바이트), 배달 절차 문서 6종 합계(`13,575`자 이하, 현재 여유 `209`자)를 모두 기존 상한 변경 없이 통과한다.
   - `pnpm wf check-links`, `pnpm wf check-docs`, `pnpm wf verify`, 독립 코드 리뷰가 모두 통과한다.
   - 원격 호스트 내부 경로(`local_path`), 계정명, 도메인, 포트, 토큰 등 비공개 정보가 변경 파일에 단 한 줄도 포함되지 않는다.

### 범위 밖 (비목표)

- **Antigravity 훅 코드(`.agents/hooks/*.mjs`) 리마인더 연동 및 훅 테스트 수정:** 사용자 확정(방식 1)에 따라 이번 슬라이스는 문서 규칙 전용으로 한정한다. 추후 지침 기반 누락이 반복되면 별도 슬라이스로 훅 `[hook-action]` 연동을 검토한다.
- **원격 서버 동기화 실패·삭제 파일 자동 알림(`F194`):** 서버 측 알림 인프라 작업은 별도 백로그 항목으로 유지한다.
- **세션 시작 시 강제 `git fetch` 실행:** 오프라인 환경과 샌드박스 제한(`BypassSandbox` 확인창 유발) 때문에 세션 시작마다 원격 네트워크 조회를 강제하지 않는다.
- **과거 세션 문서 수정:** `docs/development/sessions/`의 이전 기록은 시점 기록이므로 수정하지 않는다.

## 3. 대안 비교 및 결정

### 결정 1: 도입 방식 — 문서 규칙 전용 대 Antigravity 훅 연동

| 대안 | 장점 | 문제점 | 결론 |
|---|---|---|---|
| **대안 1 (채택): 문서 규칙 전용 (`ops-gbrain.md` · `CLAUDE.md` · `GEMINI.md` · `planning.md`)** | Claude Code와 Antigravity 모두 동일한 지침을 따른다. 코드·훅 변경 없이 4파일로 작고 명확하게 끝나며, `skip-test`·`skip-qa`로 검증 비용이 낮다. | 훅 리마인더 없이 지침 규율에 의존한다. | **채택 (사용자 방식 1 확정)** |
| **대안 2 (미채택): 문서 규칙 + Antigravity 훅(`[hook-action]` · 캐시) 연동** | 세션 시작과 `planning` 최초 진입 리마인더를 대화 캐시로 기계 보완한다. | Node.js 훅이 원격 MCP `sources_status`를 직접 호출할 수 없어 지시 주입만 가능하고, Claude Code에는 미적용되며 변경 파일과 테스트 범위가 7~9개로 커진다. | 미채택 (필요 시 후속 검토) |
| **대안 3 (기각): 매 턴 자동 대조 또는 현행 사후 확인 유지** | 매 턴 대조는 최신성이 높고, 현행 유지는 변경이 없다. | 매 턴 대조는 `planning` 후속 채팅까지 도구 호출과 토큰을 낭비하고, 현행 유지는 낡은 색인을 사전에 거르지 못한다. | 기각 |

### 결정 2: 대조 횟수 경계와 불일치 판별 기준

- **4가지 실행 시나리오(중복·반복 방지):**
  1. **이미 `planning` 상태로 새 세션 시작:** 세션 시작 최초 **1회만** 대조하고 `planning` 진입 대조를 중복 실행하지 않는다. 이후 `planning` 후속 채팅은 무시한다.
  2. **비-`planning`(`done` 등) 상태로 새 세션 시작 후 같은 세션에서 `planning` 진입:** 세션 시작 최초 **1회** + `planning` 진입 최초 **1회** 대조한다(세션 시작과 `wf start` 사이에 `main`이 갱신됐거나 원격 동기화가 진행됐을 수 있기 때문이다). 이후 `planning` 후속 채팅은 무시한다.
  3. **비-`planning` 상태로 새 세션 시작 후 `planning` 진입 없이 작업:** 세션 시작 최초 **1회만** 대조하고 후속 채팅은 무시한다.
  4. **기존 예외 유지:** 검색 결과가 비었거나 엉뚱할 때의 사후 지연 확인(`ops-gbrain.md` §6.1)과 머지 직후 확인([`ops-gbrain.md`](../spec/ops-gbrain.md#62-색인을-언제-갱신하는가) §6.2 · [`pr-ready.md`](../workflow/pr-ready.md#3-gbrain-색인-확인-원격-동기화) §3)은 별도 필요 시 수동으로 수행한다.
- **불일치 방향 판별(오판 방지):**
  - 비교 기준은 로컬 `git rev-parse --verify origin/main`(읽기 전용, 샌드박스 내 실행 가능; `;;` 질문 턴에서도 허용)이며, 원격 추적 브랜치가 없으면 로컬 `main`으로 폴백하되 원격 확인 불가 사실을 함께 남긴다.
  - 정상 조건은 `last_commit === 기준 SHA`이면서, `watermark.embedded_through`가 응답에 포함된 경우 `state === "complete"` 및 `unembedded_pages === 0`인 상태다. 일치하면 별도 배너 없이 조용히 통과한다.
  - `last_commit`이 기준 SHA와 다를 때는 로컬 읽기 전용 `git` 조회(`cat-file -e <last_commit>^{commit}` · `merge-base --is-ancestor`)로 방향을 구분한다. `last_commit`이 로컬에 존재하고 기준 SHA의 조상이면 **원격 색인 지연**으로 안내하고, `last_commit`이 로컬에 없거나 기준 SHA보다 앞서 있으면 **로컬 `origin/main`·`main` 미갱신 가능성**으로 안내해 원격 색인 장애로 오판하지 않는다. 어느 쪽이든 일치가 확인되기 전까지 Grep 폴백을 병행한다.
  - `clone_state` 값은 [`ops-gbrain.md`](../spec/ops-gbrain.md#59-clone_state가-상태에-따라-뒤집힌다) §5.9(상태 뒤집힘)에 따라 판정에 사용하지 않는다.
  - `sources_status` 응답의 `local_path` 등 원격 호스트 내부 경로는 배너·문서·커밋에 노출하지 않는다([`ops-gbrain.md`](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) §9).

## 4. 구현 상세

### 4.1 운영 정본 `docs/development/spec/ops-gbrain.md` §6.1 갱신

> **쉬운 풀이:** gbrain 색인이 최신 `main`과 맞는지 언제, 무엇을, 어떻게 대조하고 어긋났을 때 어떻게 대응하는지 정본 문서 한 곳에 표준 규칙으로 정리합니다.

- **위치와 앵커 유지:** 기존 `### 6.1 검색하는 법` 제목과 `#61-검색하는-법` 앵커를 그대로 유지한다.
- **추가할 규칙 구조 (단일 소유 정본):**
  - 기존 `검색 라우팅` 항목은 유지하고, `색인 지연 확인` 항목을 **사전 최신 색인 대조(최초 1회 경계)**와 **사후 지연 확인**이 매끄럽게 이어지도록 재정리한다.
  - **대조 대상과 정상 기준:** `sources_status(id: "monster")`의 `last_commit`(40자리 SHA)을 로컬 `git rev-parse --verify origin/main`(없으면 `main`)과 비교하고, `watermark.embedded_through`가 있으면 `state === "complete"`·`unembedded_pages === 0`도 함께 확인한다(`clone_state`는 §5.9에 따라 판정 제외). 정상이면 별도 경고 없이 조용히 통과한다.
  - **실행 시점과 생략 경계:**
    1. `gbrain` MCP 연결 세션 시작 시 최초 **1회** 대조한다.
    2. 비-`planning` 상태에서 시작한 같은 세션이 `pnpm wf start`로 `planning`에 처음 진입할 때 최초 **1회** 대조한다.
    3. 이미 `phase: planning`으로 시작한 새 세션은 세션 시작 1회로 통합해 중복 대조하지 않으며, `planning` 단계의 후속 채팅(및 다른 단계의 후속 채팅)에서는 다시 대조하지 않고 무시한다.
  - **불일치·오류·미연결 처리:**
    - 원격 색인이 기준 `main`보다 뒤처졌거나 미임베딩 페이지가 남아 있으면 경고(`> [!WARNING]` 배너 또는 1줄 경고 안내)로 커밋 차이 또는 미임베딩 건수를 알리고, 최신 반영 확인 전까지 Grep 폴백을 병행한다(머지 직후 Webhook 동기화 대기 또는 장애 복구 절차는 §6.2 참조).
    - `last_commit`이 로컬에 없거나 로컬 기준보다 앞서 있으면 원격 색인 장애로 단정하지 않고 로컬 `main`/`origin/main` 최신화 필요를 안내하며, 일치 전까지 Grep을 병행한다.
    - `origin/main`이 없어 로컬 `main`으로 폴백한 경우 원격 추적 브랜치 미확인 사실을 짧게 남긴다.
    - `sources_status` 호출이 실패하거나 시간 초과되면 재시도 루프 없이 1회 경고 후 Grep으로 진행하고, MCP 자체가 미연결이면 대조를 생략한다(Antigravity는 `GEMINI.md` 4번 `[!CAUTION]` 배너 출력, [§9.5(클라이언트 연결과 검증)](../spec/ops-gbrain.md#95-클라이언트claude-code--antigravity-연결과-검증) 참조).
    - 응답의 `local_path` 등 호스트 내부 경로는 배너나 문서에 출력하지 않는다.

### 4.2 공통 지침 `CLAUDE.md` · `GEMINI.md` 포인터 정비

> **쉬운 풀이:** Claude Code와 Antigravity가 세션 시작 시 바로 규칙을 인지하고 경고 배너를 일관되게 띄울 수 있도록 짧은 트리거와 정본 링크를 추가합니다.

1. **[`CLAUDE.md`](../../../CLAUDE.md) (검색 라우팅 문단 보강):**
   - `**검색 라우팅 (`gbrain` MCP 연결 시):**` 문구 앞머리를 유지한 채, 세션 시작 최초 1회와 비-`planning`에서 `planning` 진입 최초 1회 대조 및 이미 `planning`인 세션 중복·후속 채팅 무시 요약을 1문장으로 추가하고 상세는 `ops-gbrain.md` §6.1을 가리킨다(예상 증가량 약 130~160자, 의무 독서 예산 여유 `1,456`자 내).
2. **[`GEMINI.md`](../../../GEMINI.md) (4번·6번 규칙 정합):**
   - 4번 규칙 제목을 `**gbrain MCP 미연결·색인 지연 경고:**`로 확장한다. 기존 미연결 `[!CAUTION]` 규칙을 유지하고, 연결된 세션의 최신 색인 대조(`CLAUDE.md`·`ops-gbrain.md` §6.1)에서 커밋 불일치·미임베딩·조회 오류가 감지되면 `> [!WARNING]` 배너를 출력하며 6번 규칙의 심각도순 병합을 따른다는 1문장을 추가한다(예상 증가량 약 160~220바이트, 24,000바이트 확장 상한 여유 `9,109`바이트 내).
   - 6번 규칙 괄호 안의 `4번 규칙 gbrain 미연결`을 `4번 규칙 gbrain 경고`로 맞춰 미연결(`[!CAUTION]`)과 색인 지연(`[!WARNING]`) 배너가 모두 병합 대상임을 분명히 한다.

### 4.3 워크플로 절차 `docs/development/workflow/planning.md` 및 `pr-ready` 아카이브

> **쉬운 풀이:** `planning` 단계에 진입했을 때 배달되는 절차 문서에도 1회 색인 대조 트리거를 짧게 넣고, 머지 직전에 완료 기록을 아카이브에 남깁니다.

1. **[`docs/development/workflow/planning.md`](../workflow/planning.md#브랜치와-상태-초기화) (`## 브랜치와 상태 초기화` 절):**
   - 기존 `main`과 `origin/main` 일치 확인 문장 바로 뒤에 1문장을 추가한다(예상 증가량 약 130~160자, 배달 절차 문서 6종 합계 여유 `209`자 내로 `STEP_DOC_LIMIT` 유지).
   - 핵심 내용: 비-`planning`에서 `planning`으로 처음 진입한 세션이면 `gbrain` MCP 연결 시 `sources_status(id: "monster")`를 `origin/main`과 1회 대조하고(이미 `planning`인 세션의 중복 대조와 `planning` 후속 채팅 무시), 불일치 시 경고 후 Grep을 병행한다([`ops-gbrain.md`](../spec/ops-gbrain.md#61-검색하는-법) §6.1).
2. **[`docs/development/backlog-implement-archive.md`](../backlog-implement-archive.md) (`pr-ready` 단계):**
   - [`pr-ready.md`](../workflow/pr-ready.md#1-상태-표시-확정) §1(상태 표시 확정)에 따라 머지 직전에 이 계획 문서 상태를 `완료`로 바꾸고 `F196` 완료 이력 1줄을 아카이브 최상단 최신 묶음으로 기록한다.

## 5. 검증 계획

- **테스트·QA 생략 사유:** `game/**` 및 실행 코드·훅 스크립트 변경이 없는 문서 규칙 정합화 슬라이스이므로 `qa-setup` 단계에서 `skip-test`·`skip-qa`를 적용한다.
- **정적·문서·예산 자동 검사:**
  - `pnpm wf check-links` — 내부·외부 마크다운 링크 및 앵커 깨짐 0건 확인.
  - `pnpm wf check-docs` — 워크플로 절차 문서 누락·잉여 0건 확인.
  - `pnpm wf verify` — `ClaudeMdSplit.test.ts`(의무 독서 38,000자 · `GEMINI.md` 24KB · 절차 문서 6종 13,575자 · `**검색 라우팅` 단위 테스트), `DocLinks.test.ts`, `DocsReferences.test.ts`, `CanonDoc.test.ts`, 린트 포함 전체 테스트 통과 확인.
- **민감 정보 비노출 대조:** 변경 파일 전체에서 원격 호스트 내부 경로(`local_path`), 계정명, 도메인, 포트, 토큰이 0건임을 직접 확인한다.
- **독립 코드 리뷰:** 사용자 확정 리뷰어(추천 `gpt`, [`ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백) 참조)로 정본 소유권·[`docs-writing-style.md`](../spec/docs-writing-style.md)·[`docs-references.md`](../spec/docs-references.md)·경계 시나리오 누락 여부를 점검한다.
