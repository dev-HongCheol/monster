# 워크플로 문서 리팩터 7단계 — `CLAUDE.md` 워크플로 절 축소, 시작 트리거 반영 및 문서 PR 경로 통일

- **작성:** 2026-12-09 (독립 설계 리뷰 1차 개정 반영)
- **브랜치:** `feat/workflow-refactor-7`
- **상태:** 완료
- **확정 리뷰어:** `gemini` (독립 서브에이전트 — 사용자 선택 반영, `pnpm wf set-reviewer gemini` 기록 완료)
- **정본:** [`workflow/README.md`](../workflow/README.md) — `CLAUDE.md` 명령 표를 걷어내는 대신 단독 실행 검사·보조 명령(`status`·`verify`·`set-reviewer`·`check-links`·`check-meta`·`check-qa`·`check-docs`·`pnpm typecheck`) 목록과 소유 정본 포인터를 보강한다(`CLAUDE.md`는 루트 상시 지시 문서)
- **백로그:** `F71`(관찰 완료 및 `pr-ready` 아카이브 이동 예정), `F96`(후보 라 완료 및 `pr-ready` 아카이브 이동 예정), `F158`(시작 트리거 2종 반영 진척 기록), `F160`(문서 PR 기본 `pnpm wf` 경로 통일 및 출처 링크 갱신)
- **고치는 파일 (구현 단계 기준 5개 + 이 계획 문서, 상태 파일 `.claude/workflow-state.json` 제외):** `CLAUDE.md` · `docs/development/workflow/README.md` · `tests/workflow/WfReviewerAndOps.test.ts` · `docs/development/backlog-docs.md` · `docs/development/backlog-implement.md` · `docs/development/sessions/2026-12-09-workflow-refactor-7-plan.md`(이 문서). 검증 단계에서 `docs/qa/workflow-refactor-7-review-issues.md`(새로 만듦), `pr-ready` 단계에서 이 계획 문서(상태 `완료`)와 `docs/development/backlog-docs.md`·`docs/development/backlog-implement.md`·`docs/development/backlog-implement-archive.md`(`F71`·`F96` 아카이브 이동 및 `F160` 우선 해제)를 갱신한다.

---

## 1. 목표와 배경

[워크플로 문서 리팩터](2026-11-10-workflow-docs-refactor.md)가 6단계([`2026-12-09-workflow-refactor-6-plan.md`](2026-12-09-workflow-refactor-6-plan.md))까지 끝나면서 정본·절차 문서·`CLAUDE.md` 절차 밖 중복 정리가 완료됐다. 이제 리팩터의 마지막 7단계에서 **`CLAUDE.md`의 `## Workflow` 절(현재 4,427자, `CLAUDE.md` 전체 8,897자의 49.7%)을 축소하고, 시작 트리거와 문서 PR 경로를 정리해 리팩터 시리즈를 완결**한다.

6단계 §5가 7단계에 넘긴 과제와 사전 조사 결과는 다섯 가지다.

1. **`F71` 관찰 완료 (절차 배달 전환의 준수율 확인):** `feat/workflow-diet`(#95, 2026-10-07) 이후 2026-12-09까지 `pnpm wf` 경로로 진행한 슬라이스는 총 **18건**(완주 17건 + 특수 1건)이다 — 게임·코드·인프라 12건(`magic-effect-gate`·`xp-bar-fill`·`ui-font-probe`·`codex-patch-gate`·`gemini-coexistence-core`·`agy-chat-human-gates`·`agy-workflow-sandbox-audit`·`gemini-thinking-context-guard`·`agy-hook-ux-polish`·`wf-reviewer-and-ops`·`wf-gate-and-hook-polish`·`hook-block-asset-meta`, 이 중 `codex-patch-gate`는 당시 `/cso` 생략 기능 부재로 `verification`에 머무른 특수 건이며 배달 누락은 아니다) + 문서 리팩터 6건(`3a`·`3b`·`4`·`5a`·`5b`·`6`). 이 18건에서 배달된 절차 문서를 놓쳐 단계나 게이트를 건너뛴 사례는 **0건**이었다. 리뷰 누락이 실제 발생한 유일한 사례(`#103`·`#104`)는 배달 실패가 아니라 `wf` 자체를 거치지 않은 비-`wf` 문서 경로 때문이었다(`F160`). 반면 `CLAUDE.md`에 명령 표와 9단계 뼈대가 남아 있어 절차가 바뀔 때마다 이중 동기화 비용만 발생했다. `wf status`가 현재 단계 문서 경로를 이미 출력하고 `workflow/README.md` 표가 나가는 게이트를 안내하므로 `wf status`에 다음 명령 출력 기능은 추가하지 않고 `F71`을 마감한다.
2. **`CLAUDE.md` 워크플로 절 축소 (`F96` 후보 라 완료):** 22개 명령 표, `pnpm typecheck` 줄, `### 기능 개발 — 9단계 뼈대` 코드블록을 제거하고 `docs/development/workflow/README.md` 포인터와 `pnpm wf status`·`pnpm wf steps` 안내로 대체한다. 상태 단일 진실, 7단계 흐름, 편집 허용 단계, 배달·`wf start` 주의, 사람 게이트 4개 표, Draft PR 원칙은 대화가 길어지거나 압축돼도 어느 턴에나 지켜야 하는 최소 규칙이므로 유지한다.
3. **`workflow/README.md` 보조 명령 목록 보강 및 테스트 정렬:** 명령 표의 22개 명령을 절차 문서 6종과 대조한 결과 모든 명령이 이미 절차 문서 또는 `workflow/README.md`에 등장한다. 다만 단계 전반에서 수시로 조회하는 보조·검사 명령(`status`·`verify`·`set-reviewer`·`check-links`·`check-meta`·`check-qa`·`check-docs`·`pnpm typecheck`)과 전체 목록 조회법(`node .claude/workflow.mjs`)을 `workflow/README.md`에 목록·포인터로 보강한다(`F85`에 따라 새 규칙 본문은 넣지 않는다). `tests/workflow/WfReviewerAndOps.test.ts` 709행의 `set-reviewer` 존재 확인 대상도 `CLAUDE.md`에서 `workflow/README.md`로 옮긴다.
4. **시작 트리거 반영 (`F158` 일부) 및 문서 PR 기본 경로 통일:** 사용자 확정 결정에 따라 ① 「다음 작업 체크/추천해줘」·「`<ID>` 진행해줘」 시작 트리거 동작을 `CLAUDE.md`의 「작업 시작 전 상담 → 대상 확정」 안에 통합 명시하고, ② `main`에 PR로 병합하는 모든 문서·설계 변경도 `pnpm wf`(신규 테스트·`game/**` 변경이 없으면 `skip-test`·`skip-qa`) 경로로 통일한다(PR 전 단순 브레인스토밍·사전 조사·초안 논의만 `wf` 밖).
5. **리팩터 최종 마감 (`gbrain` 일괄 색인 갱신 및 백로그 정리):** 리팩터 3a~6단계 동안 보류해 둔 `gbrain` 색인 갱신을 이번 7단계 `pr-ready`에서 일괄 수행한다. `F71`·`F96`은 `implementation`에서 `진행중(workflow-refactor-7)`과 최종 근거·실측을 반영한 뒤 `pr-ready`에서 아카이브로 옮기고, `F158` 진척과 `F160` 인수인계 링크를 갱신한다.

### 성공 기준

- `CLAUDE.md` `## Workflow` 절에서 22개 명령 표, `pnpm typecheck` 줄, `### 기능 개발 — 9단계 뼈대`가 제거되고, 상태 단일 진실·7단계 흐름·배달/조회 안내·시작 트리거 2종이 통합된 작업 시작 상담·사람 게이트 4개 표·Draft PR 원칙·`pnpm wf` 통일 문서 작업 경로가 간결하게 정리된다.
- `docs/development/workflow/README.md`의 단독 실행 검사·보조 명령 목록에 `status`·`verify`·`set-reviewer`·`check-links`·`check-meta`·`check-qa`·`check-docs`·`pnpm typecheck`와 전체 목록 확인(`node .claude/workflow.mjs`) 안내가 목록·포인터 형태로 반영되며, 새 규칙 본문은 추가되지 않는다.
- `tests/workflow/WfReviewerAndOps.test.ts` 704~712행이 `CLAUDE.md` 대신 `docs/development/workflow/README.md`의 `set-reviewer` 반영을 검증하면서 `GEMINI.md`의 `set-reviewer`·`--reporter=dot` 및 24,000B 상한 검증을 그대로 유지한다.
- 아래 고정 계약이 모두 유지된다.
  - `CLAUDE.md`: Knowledge Base 표의 `항상 읽는다` 3개 행, `| 문서끼리 어떻게 참조하나 |` 행의 `spec/docs-references.md`, `### 행동 규칙` 절 이름과 `즉시 수정하지 말고 언급만` 줄, `구현 복귀` 포함; `### 문서 정리 규칙`, `「문서 정리 규칙」`, `버그, 구현 복귀`, `둘 다 통과하면` 부재.
  - `workflow/README.md`: `요청 시 선택`, `최소 생각 레벨`, `PHASE_MIN_EFFORT`, `PHASES` 7행의 단계·최소 생각 레벨 매칭.
  - 배달 절차 문서 6개(`planning`~`pr-ready`): 무변경(합계 11,916자 유지).
- `CLAUDE.md` 축소로 `GEMINI.md` 확장 크기가 15,000바이트 이하(상한 24,000바이트 대비 9,000바이트 이상 여유), 의무 독서 합계가 32,000자 이하(상한 38,000자 대비 6,000자 이상 여유)를 달성한다.
- `pnpm wf check-docs`, `pnpm wf check-links`, `pnpm wf verify`(biome·타입·전체 테스트)가 모두 통과하고, `pr-ready`에서 `node .claude/lib/gbrain-sync.mjs` 색인 갱신과 `sources_status` 확인을 마친다.

### 백로그 3종 확인 결과

- `docs/development/backlog.md` (게임): 이번 슬라이스와 겹치는 항목 없음.
- `docs/development/backlog-docs.md` (문서):
  - **`F71` (`중(2~3 슬라이스 뒤)` → `진행중(workflow-refactor-7)` → `pr-ready`에서 완료·아카이브 이동):** `workflow-diet` 이후 `wf` 18건(완주 17건 + `codex-patch-gate` 특수 1건) 관찰 결과(배달 누락 0건, 비-`wf` 2건만 리뷰 누락, `wf status` 다음 명령 출력 불필요)를 반영하고 `pr-ready`에서 `backlog-implement-archive.md`로 옮긴다.
  - **`F96` (중 → `진행중(workflow-refactor-7)` → `pr-ready`에서 완료·아카이브 이동):** 후보 라(명령 표·9단계 뼈대 축소) 완료 및 최종 실측값을 반영하고 `pr-ready`에서 `backlog-implement-archive.md`로 옮긴다.
  - **`F158` (중, `열림` 유지):** 시작 트리거 둘(다음 작업 추천·특정 ID 착수)을 7단계에서 `CLAUDE.md`에 반영했음을 적고 출처에 이 계획 문서 링크를 더한다(나머지 장비 메모리 항목 정리만 남는다).
  - `F75`·`F116`·`F117`·`F121`·`F162`·`F80`·`F82`·`F83`·`F85`·`F86`·`F94`·`F97`은 별도 슬라이스 범위라 열어 둔다.
- `docs/development/backlog-implement.md` (코드):
  - **`F160` (중, `열림` 유지):** 7단계에서 문서 PR 기본 경로도 `pnpm wf`로 통일해 이제 하네스 강제(`wf` 우회·`gh pr merge` 차단 등)만 남았음을 반영하고 출처 마지막 링크를 이 계획 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 유지).
  - `F159`는 6단계에서 사용자 결정으로 보류됐으므로 7단계 검토에서 제외한다. `F129`·`F163`·`F164`는 별도 슬라이스 범위라 열어 둔다.

---

## 2. 대안 비교와 핵심 결정

### 2.1 코드 없는 문서·설계 작업 경로 — `pnpm wf` 단일 경로 통일 (사용자 확정)

- **기각안 A (이중 경로 유지 — 정본·절차만 `wf`, 일반 기획·리서치는 비-`wf`):** 탐색성 문서는 가볍지만 경계 판단이 AI 재량에 남아 리뷰·링크 검사 누락 위험이 다시 열리고, `F160`에서 경로 둘을 따로 강제해야 한다.
- **기각안 B (현행 유지 후 `F160`으로 이연):** 리팩터 3a~7단계에서 이미 문서 PR에 `pnpm wf`를 적용해 검증을 마쳤는데도 `CLAUDE.md`에 폐기된 비-`wf` 기본 경로가 남는다.
- **채택안 (문서 PR도 기본 `pnpm wf` 통일):** `main`에 PR로 병합하는 모든 문서·설계 변경은 코드 작업과 동일하게 `pnpm wf`(신규 테스트·`game/**` 변경이 없으면 `qa-setup`에서 `skip-test`·`skip-qa`)로 진행한다. PR을 올리기 전 단순 브레인스토밍·사전 조사·초안 논의만 `wf` 밖에서 진행한다.

### 2.2 시작 트리거 (`F158` 일부) 배치 — `CLAUDE.md` 통합 명시 (사용자 확정)

- **기각안 A (`workflow/README.md` 배치 + `CLAUDE.md` 1줄 포인터):** `workflow/README.md`는 세션 시작 시 자동 로드되지 않으므로, 사용자가 새 채팅 첫 마디로 「다음 작업 체크해줘」나 「`<ID>` 진행해줘」라고 요청했을 때 AI가 링크를 열기 전에 규칙을 놓칠 수 있다.
- **채택안 (`CLAUDE.md` 「작업 시작과 사람 게이트」 절에 통합 명시):** 기존 116행 「작업 시작 전 상담 → 대상 확정」 안에 다음 작업 추천 요청과 특정 항목 착수 요청의 두 동작을 구체화해, 새 세션 첫 턴부터 빠짐없이 적용되게 한다.

### 2.3 `WfReviewerAndOps.test.ts` `set-reviewer` 단언 처리 — `workflow/README.md`로 검사 대상 이전 (사용자 확정)

- **기각안 A (`CLAUDE.md` 본문에 `set-reviewer` 잔류):** 테스트 파일은 안 건드리지만, 명령 표를 걷어내기로 한 7단계에서 특정 보조 명령 하나만 `CLAUDE.md`에 억지로 남겨 중복과 비대칭이 생긴다.
- **채택안 (`workflow/README.md` 보조 명령 등재 + 테스트 1줄 이전):** `workflow/README.md`의 단독 실행 검사·보조 명령 목록에 `pnpm wf set-reviewer`와 `ops-skill-routing.md` 포인터를 두고, `tests/workflow/WfReviewerAndOps.test.ts` 709행의 `set-reviewer` 검사 대상을 `CLAUDE.md`에서 `docs/development/workflow/README.md`로 옮긴다.

### 2.4 테스트 전략 — 기존 영구 회귀망 1줄 정렬 (`skip-test`)

- 신규 순수 로직이나 신규 동작이 아니라 `CLAUDE.md` 명령 표를 `workflow/README.md`로 위임함에 따라 기존 회귀망(`WfReviewerAndOps.test.ts:709`)의 검사 경로를 실제 소유 문서로 맞추는 변경이다.
- 6단계와 마찬가지로 1회성 슬라이스 테스트 파일을 새로 만들지 않고(`F87`·`F89` 원칙), `qa-setup`에서 `skip-test`·`skip-qa`를 기록한 뒤 `implementation`에서 `WfReviewerAndOps.test.ts`를 수정해 `pnpm wf start-verification` 전체 통합 검사로 검증한다.

---

## 3. 변경 파일별 구체 문구

### 3.1 `CLAUDE.md` (`## Workflow` 절, 75~155행 교체)

> **쉬운 풀이:** 매 세션 자동 로드되는 `CLAUDE.md`에서 단계 문서·`workflow/README.md`와 겹치는 22개 명령 표와 9단계 뼈대를 덜어내 읽는 양을 크게 줄인다. 대신 어느 턴에든 지켜야 하는 상태 규칙·사람 게이트 4개·Draft PR 원칙은 그대로 남기고, 새 작업 요청 시 상담 동작(다음 작업 추천·특정 ID 착수)과 모든 문서 PR의 `pnpm wf` 통일 경로를 분명히 적는다.

75~155행 전체를 아래 전문으로 교체한다(1~74행과 156~168행은 변경하지 않는다). 7단계 흐름은 계획 문서 안의 중첩 코드 펜스 문제를 피하고 줄 수를 줄이기 위해 한 줄 인라인 코드로 적는다.

```md
## Workflow

### 워크플로우 상태

상태의 단일 진실은 `.claude/workflow-state.json`의 **`phase`** 하나다. 상태 변경은 **반드시 `pnpm wf <command>` CLI로만** 한다. PreToolUse 훅(`gate-scripts.mjs`)이 상태 파일 직접 편집을 차단하고, 코드 편집은 `implementation`·`verification`에서만 허용한다(테스트는 `qa-setup`부터).

단계 흐름: `planning → qa-setup → implementation → verification → user-verification → pr-ready → done`

- **절차 배달과 조회:** 전이에 성공하면 `docs/development/workflow/<phase>.md`가 자동 출력된다(같은 단계 두 번째부터는 제목만). 다시 보려면 `pnpm wf steps [phase]`, 현재 상태·적용 검사는 `pnpm wf status`, 단계별 흐름·보조 명령 인덱스는 [`docs/development/workflow/README.md`](docs/development/workflow/README.md)를 본다. **`pnpm wf start`는 단계 가드가 없어 상태를 초기화하므로 재출력 수단으로 쓰지 않는다.**

### 작업 시작과 사람 게이트

- **작업 시작 전 상담 → 대상 확정:** 새 작업을 묻거나 요청받으면 바로 `wf start`를 실행하지 않고, 사용자와 **최종 실행 대상 1개(슬러그·범위)**를 확정한 뒤 `기획시작` 입력을 받아 실행한다(대상이 모호하면 임의로 시작하지 않고 먼저 확인한다).
  - **다음 작업 추천 요청**(예: 「다음 작업 체크/추천해줘」, 「다음 슬라이스 추천해줘」): 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)과 관련 로드맵을 확인해 진행 가능 여부·선행 작업·단일/분할 여부·추천 순위를 제시한다.
  - **특정 항목 착수 요청**(예: 「`<ID>` 진행해줘」, 새 기능·문서 요청): 해당 항목의 선행 작업·영향 범위·단일/분할 여부를 분석해 실행안을 제안한다.
- **사람 게이트 (사용자 트리거 → AI 실행):** 아래 네 전이는 사용자가 자연어 키워드를 입력하면 AI가 해당 명령을 대신 실행한다. 나머지 명령은 배달된 단계 절차에 따라 AI가 실행한다.

| 사용자 입력 | AI 실행 |
|------------|--------|
| `기획시작` | `pnpm wf start <feature>` |
| `계획 승인` | `pnpm wf approve-plan` |
| `PR 승인` | `pnpm wf approve-pr` |
| `리워크` (또는 `구현 복귀`) | `pnpm wf rework` |

- **Draft PR과 머지:** `user-verification` 진입 시 검토용 Draft PR을 생성한다(GitHub Merge 버튼 비활성화로 실수 머지 차단). Draft 해제(`gh pr ready`)와 스쿼시 머지는 `PR 승인` 뒤 `pr-ready`에서만 진행한다.

### 문서·설계 작업

`main`에 PR로 병합하는 모든 문서·설계 변경(정본·절차·기획·백로그 구조 등)도 코드 작업과 동일하게 **`pnpm wf` 경로**(신규 테스트·`game/**` 변경이 없으면 `qa-setup`에서 `skip-test`·`skip-qa`)로 진행한다. PR 전 단순 브레인스토밍·사전 조사·초안 논의만 `wf` 밖에서 진행하며, 불확실할 때만 `/office-hours`·`/plan-ceo-review`를 선택 호출한다. 주요 결정은 세션 문서와 정본 이력 줄에 기록한다.
```

---

### 3.2 `docs/development/workflow/README.md` (21~24행 교체)

> **쉬운 풀이:** `CLAUDE.md`의 22개 명령 표가 사라진 뒤에도 수시로 쓰는 조회·검사·리뷰어 설정 명령을 한곳에서 찾을 수 있도록, 절차 문서 인덱스의 단독 실행 명령 목록을 보조 명령까지 넓혀 소유 정본 포인터와 함께 정리한다.

1~20행(제목·첫 문단·7단계 표·Antigravity 생각 레벨 문단·`change-set.mjs` 안내)과 26~32행(`## 새 문서를 넣는 법`)은 그대로 유지하고, 21~24행만 아래 전문으로 교체한다(`gbrain` 색인 제외 제약 `F85`에 따라 새 규칙 본문 없이 목록과 포인터만 둔다).

```md
단독 실행 검사·보조 명령(단계 전환 없이 수시로 조회·검사하거나 설정하는 명령):

- `pnpm wf status` — 현재 단계·편집 가능 여부·적용 검사·절차 문서 경로를 확인한다.
- `pnpm wf verify` — 단계를 바꾸지 않고 통합 검사(biome·타입·전체 테스트)만 다시 실행한다.
- `pnpm wf set-reviewer <gpt|gemini> [--fallback "<사유>"]` — 독립 코드 리뷰어와 폴백 사유를 기록한다(`--clear`로 해제, 규칙은 [`../spec/ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)).
- `pnpm wf check-links` — 마크다운 링크와 앵커를 검사한다(통합 검사에도 포함된다).
- `pnpm wf check-meta` — `game/assets/`의 미추적 `.meta` 누락을 검사한다(규칙은 [`../spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md)).
- `pnpm wf check-qa` — QA 문서의 미확정(잠정) 표시와 자동 검증 절을 검사한다.
- `pnpm wf check-docs` — 절차 문서 누락과 잉여를 검사한다.
- `pnpm typecheck` — 타입 검사만 따로 실행한다.

지원하는 전체 `wf` 명령 목록은 인자 없이 `node .claude/workflow.mjs`를 실행해 확인한다.
```

---

### 3.3 `tests/workflow/WfReviewerAndOps.test.ts` (7·660·704~712행 수정)

> **쉬운 풀이:** `CLAUDE.md`에서 명령 표를 빼면서 `set-reviewer` 안내가 `workflow/README.md`로 옮겨졌으므로, 실물 정합성 테스트의 검사 대상 1줄과 관련 주석·테스트 묶음 제목을 `CLAUDE.md`에서 `workflow/README.md`로 맞춘다. `GEMINI.md`의 24,000바이트 상한 검증은 그대로 유지한다.

- **7행 머리말 주석:** `` `GEMINI.md`·`CLAUDE.md` `` → `` `GEMINI.md`·`workflow/README.md` ``
- **660행 `describe` 제목:** `'운영 정본 3종 · GEMINI.md · CLAUDE.md 실물 정합성'` → `'운영 정본 3종 · GEMINI.md · workflow/README.md 실물 정합성'`
- **704행 `it` 설명:**
  - 변경 전: `'GEMINI.md와 CLAUDE.md가 set-reviewer·--reporter=dot을 반영하고 24,000B 상한 이내다'`
  - 변경 후: `'GEMINI.md와 workflow/README.md가 set-reviewer·--reporter=dot을 반영하고 GEMINI.md가 24,000B 상한 이내다'`
- **706·709행 본문:**
  - 변경 전: `const claude = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');` 및 `expect(claude).toContain('set-reviewer');`
  - 변경 후: `const wfReadme = fs.readFileSync(path.join(ROOT, 'docs', 'development', 'workflow', 'README.md'), 'utf8');` 및 `expect(wfReadme).toContain('set-reviewer');`
- `expandGeminiIncludes(gemini, ROOT)` 호출과 `24_000` 상한 단언(710~711행)은 그대로 유지한다.

---

### 3.4 백로그 갱신

> **쉬운 풀이:** `F71` 관찰 결론과 `F96` 최종 실측을 문서 백로그에 기록해 `pr-ready`에서 아카이브로 옮길 준비를 마치고, `F158` 시작 트리거 반영 진척과 `F160`의 문서 PR 경로 통일 사실을 백로그에 동기화한다.

- **`docs/development/backlog-docs.md` (`F71`·`F96`·`F158` 행):**
  - **`F71` 행:** 상태를 `진행중(workflow-refactor-7)`으로 바꾸고, 끝부분에 `2026-12-09 관찰 마감: workflow-diet 이후 wf 18건(완주 17건 + codex-patch-gate 특수 1건)에서 배달 절차 누락 0건(리뷰 누락 2건은 비-wf 문서 경로 원인), wf status 다음 명령 출력은 불필요로 종결.`을 추가하며 출처에 `` [`sessions/2026-12-09-workflow-refactor-7-plan.md`](sessions/2026-12-09-workflow-refactor-7-plan.md) `` 링크를 더한다(`pr-ready`에서 표에서 빼 `backlog-implement-archive.md`로 이동).
  - **`F96` 행:** 상태를 `진행중(workflow-refactor-7)`으로 바꾸고, 마지막 문장 `남은 라(명령 표·9단계 뼈대)는 F71 관찰 뒤 7단계가 처리한다.`를 `7단계가 남은 라(명령 표·9단계 뼈대)를 걷어 합계가 <실측>자(여유 <여유>자, CLAUDE.md <자수>자, GEMINI.md 확장 <바이트>B)로 줄어 목표를 달성했다.`로 갱신하며 출처에 이 계획 문서 상대 링크를 더한다(구현 직후 §6 측정 명령의 실측 숫자를 넣고 `pr-ready`에서 `backlog-implement-archive.md`로 이동).
  - **`F158` 행:** 상태 `열림` 유지, 마지막 문장 `시작하는 말 둘은 워크플로 문서 리팩터 7단계가 다룬다.`를 `시작하는 말 둘(다음 작업 추천·특정 ID 착수)은 7단계가 CLAUDE.md에 반영했고(문서 경로 PR 규칙도 7단계 pnpm wf 통일로 전제가 바뀌었다), 나머지 장비 메모리 항목 정리만 남았다.`로 바꾸고 출처에 이 계획 문서 상대 링크를 더한다.
- **`docs/development/backlog-implement.md` (`F160` 행):**
  - 본문 끝에 `7단계에서 문서 PR 기본 경로도 pnpm wf로 통일했으므로, 이제 비-wf 우회와 gh pr merge 차단 등 하네스 강제만 남았다.`를 덧붙이고, 출처 칸의 마지막 링크를 `2026-12-09-workflow-refactor-6-plan.md §5`에서 이 계획 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 유지). 우선 칸의 `중(리팩터 뒤)`는 7단계 머지 시점(`pr-ready`)에 `중`으로 푼다.

---

## 4. 범위 밖 (받지 않는 것)

- **배달 절차 문서 6종(`planning`~`pr-ready`) 수정:** `F96` 제약에 따라 7단계는 `CLAUDE.md` 워크플로 절 축소에만 집중하고 배달 문서 변경을 섞지 않는다.
- **`STEP_DOC_LIMIT` 하향 및 `F121` 마감:** 현재 11,916자(상한 13,575자)의 상한을 12,000~12,200자선으로 내리는 코드·테스트 변경은 별도 후속 슬라이스로 넘긴다.
- **`ops-environment.md`·`design-roadmap.md`·`docs-writing-style.md`·`/compact` 병기 3곳 동기화:** `ops-environment.md` 88~95행(`superpowers` 사용 시점 표)·247~274행(`## 기본 워크플로우` 전체), `design-roadmap.md` 313행(「문서와 실측만인 트랙은 문서 경로로 간다」 문구), `docs-writing-style.md` 90행(전보체 예시의 `명령 표` 단어), `planning.md:36`·`implementation.md:25`·`.agents/hooks/thinking-gate-agy.mjs:823`의 `/compact` 병기 안내는 단일 PR 범위를 지키기 위해 이번 7단계에서는 건드리지 않고 §5 후속으로 넘긴다.
- **`F160` 하네스 구현 (`wf` 우회·`gh pr merge` 차단) 및 `F158` 잔여 메모리 항목 이관:** 리팩터 완료 뒤 별도 슬라이스로 착수한다.
- **`F75`(ADR 폐지)·`F159`(보류 유지)·`F162`·`F163`·`F164`:** 별도 슬라이스 범위라 열어 둔다.

---

## 5. 리팩터 완료 후 후속 슬라이스에 넘기는 조건

이번 7단계로 [워크플로 문서 리팩터](2026-11-10-workflow-docs-refactor.md) 1~7단계가 모두 끝난다. 리팩터가 남긴 후속 과제는 아래와 같다.

1. **`F160` (문서 경로 강제 및 머지 가드):** 7단계가 `CLAUDE.md`에서 모든 문서 PR의 기본 경로를 `pnpm wf`로 통일했으므로, `F160`은 이중 경로 분리 대신 비-`wf` 우회 차단과 `gh pr merge`·리뷰 실행 증빙 강제에 집중한다. 착수 시 `docs/planning/design-roadmap.md:313`의 옛 「문서 경로로 간다」 문구도 함께 동기화한다.
2. **절차·환경 문서 및 `/compact` 병기 일괄 동기화 (소형 후속 슬라이스 후보):**
   - `ClaudeMdSplit.test.ts`의 `STEP_DOC_LIMIT`(13,575자)을 12,000~12,200자선으로 하향 조정하고 `F121` 목표치를 현실화해 마감한다(현재 배달 문서 6개 합계 11,916자).
   - `docs/development/spec/ops-environment.md` 88~95행(`superpowers` 사용 시점 표)·247~274행(`## 기본 워크플로우` 전체)의 옛 워크플로우 문구를 공존 기준으로 동기화한다.
   - `planning.md:36`·`implementation.md:25`와 `.agents/hooks/thinking-gate-agy.mjs:823`의 `/compact` 병기 안내를 `CLAUDE.md`의 새 세션 전환(`/compact` 지양) 기준과 맞춘다(절차 문서 수정 시 `F121` 합계 재측정 포함).
   - `docs/development/spec/docs-writing-style.md` 90행의 전보체 예시 `명령 표`를 `게이트 표` 등으로 다듬을지 함께 본다.
3. **`F158` 잔여 항목:** 시작 트리거 2종은 7단계에서 완료했으므로, 나머지 장비 메모리 규칙(승인 전 `docs/temp` 보관, QA 문서 검증 단계 확정 등)을 분류·이관하는 별도 슬라이스로 닫는다.
4. **`gbrain` 색인:** 7단계 `pr-ready`에서 리팩터 전체(3a~7단계)의 색인을 일괄 갱신한 뒤, 이후 슬라이스부터는 정상대로 `pr-ready.md` §3 절차를 따른다.

---

## 6. 진행과 확인

- **순서:**
  1. 사용자 `계획 승인` → `pnpm wf approve-plan` (확정 리뷰어 `gemini` 기록 완료). 승인 직후 새 세션으로 `qa-setup` 진입을 권장한다.
  2. `qa-setup`에서 `pnpm wf skip-test "신규 순수 로직 없음 — CLAUDE.md 명령 표 제거에 따른 기존 회귀망(WfReviewerAndOps.test.ts) 검사 대상 1줄 정렬 및 전체 워크플로·링크·예산 회귀망으로 검증한다"`, `pnpm wf skip-qa "game/** 변경 없음 — CLAUDE.md 워크플로 절 축소, workflow/README.md 보조 명령 보강 및 문서 PR 경로 통일"`을 실행한 뒤 `pnpm wf ready-impl`로 진입한다.
  3. `implementation`에서 §3의 5개 파일을 수정하고 이 계획 문서를 `git add`한 뒤 아래 명령으로 `CLAUDE.md`·`GEMINI.md` 확장 바이트·의무 독서 합계를 실측해 `backlog-docs.md` `F96` 행에 적고 `pnpm wf start-verification`을 실행한다.

     ```
     node -e "const fs=require('fs');const c=fs.readFileSync('CLAUDE.md','utf8');const g=fs.readFileSync('GEMINI.md','utf8');const exp=g.replace(/@\[[^\]]*\]\(([^)]+)\)/g,(_,r)=>fs.readFileSync(r,'utf8'));const re=new RegExp('\\x60(docs/[^\\x60]+\\.md)\\x60');const ts=[];for(const l of c.split('\n')){if(!l.includes('항상 읽는다'))continue;const m=re.exec(l);if(m)ts.push(m[1]);}const tot=c.length+ts.reduce((s,p)=>s+fs.readFileSync(p,'utf8').length,0);console.log({claudeChars:c.length,geminiExpandedBytes:Buffer.byteLength(exp,'utf8'),alwaysReadChars:tot,alwaysReadMargin:38000-tot,geminiMargin:24000-Buffer.byteLength(exp,'utf8')});"
     ```

  4. `verification`에서 `pnpm wf canon-done docs/development/workflow/README.md`를 기록하고 기능 단위로 커밋한다. 확정된 리뷰어(`gemini`, 독립 서브에이전트)로 [`code-reviewer.md`](../templates/code-reviewer.md) 기준의 독립 코드 리뷰를 수행하고 결과를 `docs/qa/workflow-refactor-7-review-issues.md`에 남긴 뒤 `pnpm wf pass review`를 통과시킨다(`/cso`는 요청 시 선택).
  5. `user-verification`에서 문서를 정리하고 Draft PR을 올린다(PR 본문에 `CLAUDE.md`·`workflow/README.md`·`WfReviewerAndOps.test.ts` 계획·구현 대조표와 감축 전후 크기 표를 포함한다).
  6. 사용자 `PR 승인` → `pnpm wf approve-pr` → `pr-ready`에서 ① 이 계획 문서 상태를 `완료`로 바꾸고 `backlog-docs.md`의 `F71`·`F96`을 표에서 빼 `backlog-implement-archive.md`로 한 줄씩 옮기며 `backlog-implement.md` `F160` 우선 칸을 `중(리팩터 뒤)`에서 `중`으로 풀어 커밋·푸시한 뒤(`git add`·`git commit`·`git push`는 `;`로 묶지 않고 단독 실행) ② `gh pr ready`(단독 실행) 후 **스쿼시 머지 전 최종 커밋 메시지(제목·본문)를 사용자에게 확인받고** 스쿼시 머지(단독 실행)와 `pnpm wf pr-done`을 실행하며 ③ 타 세션 `gbrain serve` 점유 시 먼저 종료 허용을 확인한 뒤 `node .claude/lib/gbrain-sync.mjs`(단독 실행)로 리팩터 전체(3a~7단계)의 색인을 일괄 갱신하고, `serve` 중지 이력이 있으면 `/mcp` 재연결(Antigravity 불가 시 새 세션) 후 `sources_status`로 `last_sync_at`·`last_commit`(머지 커밋 일치)을 확인한다.

- **손 확인 목록 (Draft PR 검토용):**
  - `CLAUDE.md` `## Workflow` 절에서 22개 명령 표·`pnpm typecheck` 줄·`### 기능 개발 — 9단계 뼈대`가 제거되고, 상태 단일 진실·7단계 흐름·배달/조회 안내·시작 트리거 2종(다음 작업 추천·특정 ID 착수)·사람 게이트 4개 표·Draft PR 원칙·`pnpm wf` 통일 문서 작업 경로가 누락 없이 반영됐는지 확인한다.
  - `CLAUDE.md`의 테스트 고정 문구(`항상 읽는다` 3행·`spec/docs-references.md` 표 행·`### 행동 규칙`·`즉시 수정하지 말고 언급만`·`구현 복귀` 포함, `버그, 구현 복귀`·`둘 다 통과하면`·`### 문서 정리 규칙` 부재)가 유지됐는지 확인한다.
  - `docs/development/workflow/README.md`에 새 규칙 본문 없이 단독 실행 검사·보조 명령 8종과 `node .claude/workflow.mjs` 안내가 추가됐고, 7단계 표(`PHASE_MIN_EFFORT`·`요청 시 선택`)가 보존됐는지 확인한다.
  - `tests/workflow/WfReviewerAndOps.test.ts` 704~712행이 `workflow/README.md`의 `set-reviewer`와 `GEMINI.md` 24,000B 상한을 모두 검증하는지 확인한다.
  - `backlog-docs.md`(`F71`·`F96` 실측·`F158` 진척)와 `backlog-implement.md`(`F160` 경로 통일 및 §5 출처 링크)가 실제 구현·측정값과 일치하는지 확인한다.
