# 코드 리뷰 이슈 — `f196-gbrain-index-freshness`

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **리뷰 커밋:** `b49527ffe17c76fc1e2a51ea476cdf608f45226d..56c0721a3d4e45ce83af4dc7782393b6951dddf6` (1차 — 수정 후 재리뷰 예정)
- **계획 문서:** [`2026-12-26-f196-gbrain-index-freshness-plan.md`](../development/sessions/2026-12-26-f196-gbrain-index-freshness-plan.md)

## 1차 리뷰 (`b49527f..56c0721`)

- **판정:** `With fixes` (Critical 0 · Important 2 · Minor 1)
- **검토 범위:** `CLAUDE.md`, `GEMINI.md`, `docs/development/spec/ops-gbrain.md`, `docs/development/workflow/planning.md`, `docs/development/sessions/2026-12-26-f196-gbrain-index-freshness-plan.md` (`.meta` 변경 없음)

### 강점

- `ops-gbrain.md:81-82`에서 세션 시작과 `planning` 최초 진입을 구분하고, 이미 `planning`인 새 세션의 중복 대조와 후속 채팅의 반복 호출을 차단했다.
- `ops-gbrain.md:83-85`에서 로컬 브랜치 미갱신 가능성과 원격 색인 지연을 구분하고, 호출 실패 시 재시도 제한·내부 경로 비노출·기존 사후 확인 절차를 유지했다.
- `CLAUDE.md:72`, `GEMINI.md:8,13`에서 상세 판정 규칙을 운영 정본에 두면서 공통 진입 지침과 경고 배너 심각도를 정합화했다.

### 이슈

- **I-1 (Important, 수정됨) — `docs/development/workflow/planning.md:5`**
  - **문제:** `비-planning 첫 진입 시`로 적어 문장 그대로 읽으면 `planning` 이외의 단계에 처음 진입하는 시점으로 오해할 수 있다.
  - **수정:** `비-planning→planning 첫 진입에 gbrain 연결 시`로 전이 방향을 명시하고 절차 문서 글자 수 예산 내에 맞췄다.
- **I-2 (Important, 수정됨) — `docs/development/spec/ops-gbrain.md:81-83`**
  - **문제:** SHA 일치 상태에서 `state !== "complete"`이면서 `unembedded_pages === 0`인 경우와, 두 커밋이 모두 로컬에 있으나 서로 조상 관계가 아닌(분기된) 경우의 처리 규칙이 빠졌다.
  - **수정:** 임베딩 정상 조건 미충족(`state !== "complete"` 또는 `unembedded_pages !== 0`) 전체를 경고·Grep 병행 대상으로 명시하고, 분기 상태에서는 **방향 판정 불가** 안내 및 일치 확인 전 Grep 병행을 규정했다.
- **M-1 (Minor, 수정됨) — `docs/development/sessions/2026-12-26-f196-gbrain-index-freshness-plan.md:33,96`**
  - **문제:** 계획 문서의 `GEMINI.md` 크기 상한이 `24,576`바이트로 적혀 있으나 실제 테스트 상수(`GEMINI_MD_BYTE_LIMIT`)는 `24,000`바이트다.
  - **수정:** 실제 검사 상한(`24,000`바이트)과 기준 여유값으로 바로잡았다.
