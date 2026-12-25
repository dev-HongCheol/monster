# f193-gbrain-webhook-sync 코드 리뷰 이슈

- **리뷰어:** `gpt` (`codex exec --ephemeral --sandbox read-only -m gpt-6.3-astra -c model_reasoning_effort=medium`)
- **리뷰 범위:** `b7dbd53e8bbdf8a9f18337682fcc6370b10461eb..66d490c412c207072d7a78ff5d62efe8d3b08fd0` (5개 파일, +160 / -13)
- **최신 판정:** 2차 `Yes` (Critical 0 · Important 0 · Minor 1 잔여 보류) — `I-1` 해소, `M-1` 정본 해소

## 1차 리뷰 (`3790478`)

### 검토 결과 요약

- `git diff --check`, `pnpm wf check-links`(문서 448개), `pnpm wf check-docs`, 공개 저장소 민감 정보 비노출 모두 통과했다.
- 제외 대상·`.meta`·실행 코드·CSO 대상 경로 변경은 없다.

### 이슈

- **[Important / 수정됨] I-1 — 리버스 프록시 전달 대상과 Webhook 수신 주체 모순**
  - 위치: `docs/development/spec/ops-gbrain.md:122-125,132`, `docs/development/workflow/pr-ready.md:24`
  - 문제: `ops-gbrain.md` §9.2 도입부는 외부 요청을 내부 HTTP MCP 서버로만 전달한다고 적혀 있으나, 추가된 §9.2·§9.3은 별도 루프백 Webhook 리스너가 요청을 받는 구조였다. `pr-ready.md` §3도 HTTP MCP 서버가 Webhook을 직접 받는다고 서술했다.
  - 수정: `ops-gbrain.md` §9.2 도입부에서 HTTPS 리버스 프록시가 요청 경로에 따라 내부 HTTP MCP 서버와 루프백 전용 Webhook 리스너로 각각 전달한다고 명시했고, `pr-ready.md` §3에서도 수신 주체를 Webhook 리스너로 정정했다.
- **[Minor / 수정됨] M-1 — 연속 머지 시 `last_commit` 성공 판정 기준 보완**
  - 위치: `docs/development/spec/ops-gbrain.md:90` (함께 언급된 계획 문서는 보류·기록 유지)
  - 문제: `last_commit`과 해당 머지 커밋의 일치 여부만 확인하면 연속 머지 요청이 재실행 큐에서 합쳐져 더 최신 커밋까지 반영됐을 때 미완료로 오인할 수 있다.
  - 수정: `ops-gbrain.md` §6.2 1번 항목을 "머지 커밋이거나 이를 포함하는 후속 `main` 커밋인지 확인"으로 보완했다(동일한 `I-1` 수정 커밋에서 함께 반영).

## 2차 재리뷰 (`66d490c`)

- **검토 범위:** `3790478..66d490c` (3개 파일, +26 / -3) 및 전체 `b7dbd53..66d490c` (5개 파일, +160 / -13)
- **검사:** `git diff --check` 통과, `pnpm wf check-links` 통과(문서 449개), `pnpm wf check-docs` 통과, 민감 정보 노출 없음
- **기존 이슈 판정:**
  - `I-1` (Important): **해소** — `ops-gbrain.md` §9.2·§9.3 및 `pr-ready.md` §3의 프록시 경로별 전달 대상과 Webhook 수신·검증 주체가 일치한다.
  - `M-1` (Minor): **정본 해소** — `ops-gbrain.md` §6.2 1번에서 후속 `main` 커밋까지 인정하도록 보완됐다. 계획 문서(`2026-12-26-f193-gbrain-webhook-sync-plan.md:39,121`)의 기존 표현은 보류로 관리한다(병합 차단 사유 아님).
- **신규 이슈:** Critical 0 · Important 0
- **종합 판정:** `Ready to merge: Yes`
- **미검증 · 롤백:** 원격 호스트 실제 push 자동 동기화는 PR 머지 후 `sources_status`로 확인 예정이며, 되돌리기는 원격 호스트에서 Webhook 유저 서비스 비활성화 및 리버스 프록시 경로 제거 후 이 PR을 revert한다.
