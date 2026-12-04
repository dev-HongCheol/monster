# 워크플로 절차 문서

phase 하나에 문서 하나다. `pnpm wf` 전이가 성공하면 그 순간 새 phase의 문서가 터미널로 배달되므로, 평소에 이 폴더를 열어 둘 필요가 없다. 다시 보려면 `pnpm wf steps`(현재 phase)나 `pnpm wf steps <phase>`를 친다. **`pnpm wf start`를 재출력 수단으로 쓰지 않는다** — `start`는 phase 가드가 없어 언제 쳐도 상태를 초기화하므로 진행 중인 슬라이스가 날아간다.

## 계획에서 머지까지

| phase | 문서 | 하는 일 | 최소 생각 레벨 (Antigravity) | 나가는 게이트 |
|---|---|---|---|---|
| `planning` | `planning.md` | 백로그 확인, 요구사항 정리, 계획 문서 작성 | `xhigh` (최소) | `approve-plan` (사용자 `계획 승인`) |
| `qa-setup` | `qa-setup.md` | QA 문서 + 실패하는 테스트 | `high` (최소) | `ready-impl` |
| `implementation` | `implementation.md` | 구현 (GREEN → REFACTOR) | `high` (최소) | `start-verification` |
| `verification` | `verification.md` | (`/cso`를 해야 할 때만 보안 점검) · 커밋 · 코드 리뷰 | `high` (최소) | `pass cso`·`pass review` |
| `user-verification` | `user-verification.md` | Draft PR, 사용자 에디터·인게임 테스트 | `medium` (최소) | `approve-pr` (사용자 `PR 승인`) 또는 `rework` |
| `pr-ready` | `pr-ready.md` | 상태 표시 확정, Draft 해제, squash merge | `medium` (최소) | `pr-done` |
| `done` | — | 절차 없음 | `medium` (권장, 비차단) | — |

Antigravity 생각 레벨의 런타임 강제 수치 소유자는 `.agents/hooks/thinking-gate-agy.mjs`의 `PHASE_MIN_EFFORT`다. 사람 개입 지점에 맞춰 4구간으로 전환한다 — `done`(`medium` 권장) → `XHigh` 전환 후 `기획시작`(`planning`) → `High` 전환 후 `계획 승인`(`qa-setup`~`verification`) → `user-verification` 진입 후 `Medium` 전환(`PR 승인`·`pr-ready`·`done`, 버그 복귀 시 `High` 전환 후 `리워크`).

어느 검사를 언제 하는지는 `pnpm wf status`가 보여 주고, 규칙은 `.claude/lib/change-set.mjs`의 상수 위 주석에 적혀 있다.

따로 치는 검사 명령(배달 문서에는 나오지 않는다):

- `pnpm wf check-links` — 마크다운 링크와 앵커를 검사한다(통합 검사에도 들어 있다).
- `pnpm typecheck` — 타입 검사만 따로 돌린다.

## 새 문서를 넣는 법

파일명이 곧 phase 이름이고, 그 어휘의 출처는 `.claude/lib/phases.mjs`의 `PHASES` 배열이다. phase를 추가하면 같은 이름의 `.md`를 여기 만든다. `pnpm wf check-docs`가 누락과 잉여를 검사하며, 배달되지 않는 `.md`(phase 이름도 `README.md`도 아닌 것)도 잉여로 잡는다 — 읽히지 않은 채 낡는 문서를 만들지 않기 위해서다.

**게이트 이름을 `##` 제목에 드러낸다.** 같은 phase에 두 번째로 배달될 때는 제목 줄만 나가므로, 제목이 곧 "다시 돌아야 할 게이트 목록" 구실을 해야 한다.

phase를 바꿀 때마다 출력되는 문서 여섯 개(`README.md` 제외)의 글자 수 합계에는 상한이 있고 `tests/workflow/ClaudeMdSplit.test.ts`가 잰다. 이 문서들은 전이할 때마다 AI가 읽는 양이라, 늘어나면 모든 슬라이스의 비용이 함께 는다. 문장을 더해야 하면 같은 변경에서 줄일 문장을 먼저 찾고, 그래도 넘으면 그 슬라이스의 계획 문서에 이유를 적고 상한을 올린다.
