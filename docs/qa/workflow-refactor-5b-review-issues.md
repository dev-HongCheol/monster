# 코드 리뷰 이슈 — workflow-refactor-5b

- **브랜치:** `feat/workflow-refactor-5b`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **검토 범위 (최신):** `53cb57c..e4a0bcf`
- **계획 문서:** [`2026-12-07-workflow-refactor-5b-plan.md`](../development/sessions/2026-12-07-workflow-refactor-5b-plan.md)

---

## 1차 리뷰 (`53cb57c..ca6fbf0`)

- **검토 대상:** 변경 문서 8개 전체 (`docs/development/workflow/verification.md`, `docs/development/workflow/user-verification.md`, `docs/development/workflow/pr-ready.md`, `docs/development/workflow/README.md`, `docs/development/spec/ops-skill-routing.md`, `docs/development/backlog-docs.md`, `docs/development/backlog-implement.md`, `docs/development/sessions/2026-12-07-workflow-refactor-5b-plan.md`). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건).
- **강점:**
  - 배달 절차 문서 6개 합계가 13,039자에서 11,860자(-1,179자)로 줄어 `F121` 실측과 일치했다.
  - `.meta` 커밋 시점과 문서 수정 시 되돌아갈 위치(`### 1. 문서 정리`)가 명확하게 정리됐다.
  - 깨진 링크·앵커 0건, `check-docs` 정합성 통과를 확인했다.
- **종합 판정:** `With fixes`

### Critical

없음.

### Important

1. **수정됨 (`e4a0bcf`) — 최신 변경본 증거 확인 전에 `pass review` 실행 지시가 먼저 나옴**
   - **위치:** `docs/development/workflow/verification.md:47`, `51`
   - **문제:** 필수 코드 리뷰 절 말미(47행)에서 즉시 `pnpm wf pass review`를 실행하라고 하고, 다음 절 `## 마무리`(51행)에 가서야 그 명령 전에 최신 변경본의 실행·검사 증거를 확인하라고 안내했다. 순서대로 실행하면 증거 확인 전에 이미 다음 단계로 넘어가며, 재검증 시 제목만 출력돼 `마무리`에서 선행 조건을 알 수 없다.
   - **조치:** 최신 변경본 실행·검사 증거 확인과 미검증 항목·잔여 위험·되돌리기(롤백) 기록 규율을 `## 필수 게이트 — 코드 리뷰 (\`pass review\`)` 절의 `pnpm wf pass review` 실행 지시 바로 앞으로 옮겼다.

2. **수정됨 (`e4a0bcf`) — 리워크 뒤 `git push`만으로 Draft PR 본문까지 갱신된다고 안내함**
   - **위치:** `docs/development/workflow/user-verification.md:19`
   - **문제:** `git push`는 Draft PR의 `Files changed`(변경 내역)만 갱신하고 PR 설명(본문)은 그대로 남긴다. 리워크에서 구현·검증 결과가 달라졌을 때 이전 본문을 보고 승인할 위험이 있다.
   - **조치:** 기존 Draft PR이 있을 때 푸시로 변경 내역을 갱신하고, 설명·검증 결과가 바뀌었으면 `gh pr edit --body-file <파일>`로 본문을 갱신하도록 두 동작을 구분해 명시했다(`## 사용자가 하는 일`의 문구도 함께 통일).

### Minor

1. **수정됨 (`e4a0bcf`) — `F116` 행에 `workflow/*.md`가 남은 일과 완료 진척에 동시 기재됨**
   - **위치:** `docs/development/backlog-docs.md:50`
   - **문제:** `F116` 행의 ① 남은 일 목록에 `workflow/*.md`가 남아 있는 상태에서 마지막 문장에 5a·5b 전체 정리 완료 진척을 덧붙여 같은 행 안에서 대상이 중복됐다.
   - **조치:** ① 남은 일 목록에서 `workflow/*.md`를 빼고 마지막 진척 문장을 유지했다. 함께 1차 리뷰 반영 후 재실측한 배달 절차 문서 6개 합계(`11,916자`)를 `backlog-docs.md`(`F121`)와 계획 문서에 동기화했다.

---

## 재리뷰 (2차, `53cb57c..e4a0bcf`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **검토 대상:** 변경 문서 8개 전체 (`e4a0bcf`까지 반영된 상태). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건).
- **강점:**
  - 최신 변경본 실행·검사 증거 확인과 미검증 항목·잔여 위험·롤백 기록을 `pnpm wf pass review` 실행 지시 바로 앞으로 이동해 실행 순서가 바로잡혔다(`verification.md:47`).
  - 리워크 시 기존 Draft PR의 `Files changed` 갱신(푸시)과 본문 갱신(`gh pr edit --body-file <파일>`)을 명확히 구분했다(`user-verification.md:19`).
  - `F116` 중복 제거 및 배달 절차 문서 6개 합계 재실측(`13,039자 → 11,916자`)이 `F121`·계획 문서와 일치했다.
- **이슈:**
  - **Critical / Important:** 없음.
  - **Minor 1건 (보류 — Draft PR 검토 포인트에 기록):** `user-verification.md:15`의 「8·9단계 허용 변경은 상태 표시(...)뿐이다」가 문장만 보면 8단계 신규 `.meta` 커밋까지 막는 것처럼 읽힐 수 있으므로 「8·9단계의 문서 변경은 상태 표시로 제한한다」처럼 대상을 명시하면 44행과 더 일관된다. 다만 `### 1. 문서 정리` 절 안의 문장이고 괄호로 문서 상태 표시를 한정하며 44행에 신규 `.meta` 커밋이 별도 명시돼 있어 2차 `Yes` 판정을 유지하고 Draft PR 검토 포인트에 남긴다.
- **종합 판정:** `Yes` (병합 가능)
