# 워크플로 절차 문서

단계마다 절차 문서가 하나씩 대응한다. `pnpm wf` 전이에 성공하면 새 단계의 문서가 터미널에 출력되므로 평소에 이 폴더를 열어 둘 필요가 없다. 다시 보려면 `pnpm wf steps`(현재 단계)나 `pnpm wf steps <phase>`를 실행한다. **`pnpm wf start`를 재출력 수단으로 쓰지 않는다** — `start`는 단계 가드가 없어 언제 실행해도 상태를 초기화하므로 진행 중인 슬라이스가 날아간다.

## 계획에서 머지까지

| 단계 (`phase`) | 문서 | 하는 일 | 권장 모델 (Antigravity) | 최소 생각 레벨 (Antigravity) | 나가는 게이트 |
|---|---|---|---|---|---|
| `planning` | `planning.md` | 백로그 확인, 요구사항 정리, 계획 문서 작성 | `Gemini 4 Neon (XHigh)` | `xhigh` (최소) | `approve-plan` (사용자 `기획승인`) |
| `qa-setup` | `qa-setup.md` | QA 문서 + 실패하는 테스트 | `Gemini Helium (High)` 기본 (복잡한 코어·다중 파일 리팩토링 시 `XHigh`) | `high` (최소) | `ready-impl` |
| `implementation` | `implementation.md` | 구현 (GREEN → REFACTOR) | `Gemini Helium (High)` 기본 (복잡한 코어·다중 파일 리팩토링 시 `XHigh`) | `high` (최소) | `start-verification` |
| `verification` | `verification.md` | (`/cso`는 요청 시 선택) · 커밋 · 코드 리뷰 | `Gemini Helium (High)` 기본 (`implementation`과 동일 유지) | `high` (최소) | `pass review` (`pass cso` 선택) |
| `user-verification` | `user-verification.md` | Draft PR, 사용자 에디터·인게임 테스트 | `Gemini Helium (Medium)` | `medium` (최소) | `approve-pr` (사용자 `PR승인`) 또는 `rework` |
| `pr-ready` | `pr-ready.md` | 상태 표시 확정, Draft 해제, 스쿼시 머지 | `Gemini Helium (Medium)` | `medium` (최소) | `pr-done` |
| `done` | — | 절차 없음 | `Gemini Helium (Medium)` | `medium` (권장, 비차단) | — |

Antigravity 생각 레벨의 런타임 강제 수치는 `.agents/hooks/thinking-gate-agy.mjs`의 `PHASE_MIN_EFFORT`가 소유한다. 사람 개입 지점에 맞춰 4구간으로 모델과 생각 레벨을 전환한다 — `done`(`Gemini Helium (Medium)` 권장) → 설계 품질 확보를 위해 `Gemini 4 Neon (XHigh)` 전환 후 `기획시작`(`planning`) → 계획 문서 복잡도에 따라 단순·명확한 소형 PR은 `Gemini Helium (High)`, 복잡한 코어·다중 파일 리팩토링은 `Gemini Helium (XHigh)` 전환 후 `기획승인`(`qa-setup`~`verification`) → 정형 마무리 절차를 위해 `user-verification` 진입 후 `Gemini Helium (Medium)` 전환(`PR승인`·`pr-ready`·`done`). 버그 복귀(`리워크`) 시에는 `Gemini Helium (High)`을 기본으로 전환하고, 심층 결함이나 아키텍처 수정이 필요하면 `Gemini Helium (XHigh)` 또는 `Gemini 4 Neon (High)`을 선택한다. 최신 `<USER_REQUEST>` 본문이 `;;`로 시작하는 질문은 낮은 생각 레벨에서 `PreInvocation` 차단을 건너뛰되 배너·캐시를 건드리지 않고, 파일 편집과 전이 명령은 계속 차단된다.

어느 검사를 언제 적용하는지는 `pnpm wf status`가 보여 주고, 규칙은 `.claude/lib/change-set.mjs` 상수 위 주석에 적혀 있다.

단독 실행 검사·보조 명령(단계 전환 없이 조회·검사하거나 설정하는 명령):

- `pnpm wf status` — 현재 단계·편집 가능 여부·적용 검사·절차 문서 경로를 확인한다.
- `pnpm wf verify` — 단계를 바꾸지 않고 통합 검사(biome·타입·전체 테스트)만 다시 실행한다(구현~사용자 검증).
- `pnpm wf set-reviewer <gpt|gemini> [--fallback "<사유>"]` — 독립 코드 리뷰어와 폴백 사유를 기록한다(기획~검증, `--clear`로 해제, 규칙은 [`../spec/ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)).
- `pnpm wf check-links` — 마크다운 링크와 앵커를 검사한다(통합 검사에도 포함된다).
- `pnpm wf check-meta` — `game/assets/` 추적 에셋의 `.meta` 누락(미추적)을 검사한다(규칙은 [`../spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md)).
- `pnpm wf check-qa` — QA 문서의 미확정(잠정) 표시와 자동 검증 절을 검사한다.
- `pnpm wf check-docs` — 절차 문서 누락과 잉여를 검사한다.
- `pnpm typecheck` — 타입 검사만 따로 실행한다.

지원하는 전체 `wf` 명령 목록은 인자 없이 `node .claude/workflow.mjs`를 실행해 확인한다.

## 새 문서를 넣는 법

파일명이 곧 단계(`phase`) 이름이며, 허용 목록은 `.claude/lib/phases.mjs`의 `PHASES` 배열에 정의돼 있다. 단계를 추가하면 같은 이름의 `.md`를 여기 만든다. `pnpm wf check-docs`가 누락과 잉여를 검사하며, 배달되지 않는 `.md`(단계 이름도 `README.md`도 아닌 파일)도 잉여로 잡는다 — 읽히지 않은 채 낡는 문서를 막기 위해서다.

**게이트 이름을 `##` 제목에 드러낸다.** 같은 단계에 두 번째로 배달될 때는 제목 줄만 출력되므로, 제목이 곧 "다시 돌아야 할 게이트 목록" 구실을 해야 한다.

단계를 바꿀 때마다 출력되는 문서 여섯 개(`README.md` 제외)의 글자 수 합계에는 상한이 있고 `tests/workflow/ClaudeMdSplit.test.ts`가 검사한다. 이 문서들은 전이할 때마다 AI가 읽는 양이므로, 늘어나면 모든 슬라이스의 비용이 함께 는다. 문장을 더해야 하면 같은 변경에서 줄일 문장을 먼저 찾고, 그래도 넘으면 그 슬라이스의 계획 문서에 이유를 적고 상한을 올린다.

## 설계 원칙과 경계

### 왜 단일 `phase` · CLI 단일 작성자 · 편집 잠금 훅인가

여러 참/거짓(boolean) 플래그를 AI가 JSON 파일에 직접 쓰는 구조에서는 네 가지 문제가 생긴다. 사용자 검증에서 버그가 나왔을 때 구현으로 돌아갈 전이가 비어 있고, 검증 중 코드를 고쳐도 검사별 초기화 범위가 어긋나며, AI가 상태 파일을 직접 고쳐 게이트를 우회할 수 있고, 새 기능을 시작할 때 이전 기능의 잠금 상태가 그대로 새어 들어온다.

이를 막기 위해 상태의 단일 진실을 `.claude/workflow-state.json`의 `phase` 하나로, 상태 기록 주체를 `.claude/workflow.mjs` CLI 하나로 모았다. `rework`가 사용자 검증에서 구현으로 돌아가는 복귀 경로를 열고, `invalidate`가 검증 중 코드 변경 시 판단 검사(`/cso` · 리뷰) 통과 표시와 정본 갱신 기록을 초기화하며 QA 문서 지문을 새로 찍는다(마지막 통합 검사 기록값과 `cso_commit`은 유지).

| 파일 | 역할 |
|---|---|
| `.claude/workflow.mjs` | 상태 단일 작성자 CLI 및 단계별 게이트 검증 |
| `.claude/hooks/gate-scripts.mjs` | 상태 파일 · `game/assets/**/*.meta` 상시 차단 및 단계별 코드 · 테스트 · 검사 설정 파일 편집 잠금 (Antigravity 래퍼 `.agents/hooks/gate-scripts-agy.mjs`가 같은 판정 로직을 공유하며, 상세 범위와 한계는 [`../spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §5 참조) |
| `.claude/workflow-state.json` | `phase` 단일 진실 상태 파일 (CLI로만 기록) |
| `.claude/settings.json` · `.agents/hooks.json` | 위 훅 등록 설정 |

### 기계 강제 대 신뢰 기반 경계

이 구조는 우발적 · 위조성 상태 조작을 막는 수준까지 기계로 강제하며, 모든 판단을 물리적으로 잠그지는 않는다.

- **기계가 차단하는 것:** Claude Code와 Antigravity의 편집 도구에서는 모든 단계에서 `workflow-state.json`과 `game/assets/**/*.meta`의 직접 편집을 차단하고(도구별 상세와 한계는 [`../spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §5 참조), 비허용 단계의 코드 · 테스트 · 검사 설정 파일 편집을 차단한다. CLI 게이트는 `approve-plan`의 계획 문서 존재 확인, `ready-impl`의 QA 문서 확인(유효한 `skip-qa` 없을 때) 및 테스트 파일 · RED 확인(`skip-test` 없을 때 — 명시 경로 지정 시 `tests/` 4영역 · 게임 도메인 구조 위반, 심볼릭 링크 · 하드 링크 · 읽을 수 없는 파일을 차단하고 지정 파일 단일 RED 일치만 인정하며, 테스트 통과와 실행기 오류를 모두 차단), `start-verification`의 통합 검사(biome · 타입 · 전체 테스트) GREEN 확인, `pass review`의 QA 문서 확정 · 지문 확인(유효한 `skip-qa` 없을 때) 및 정본 기록 확인과 통합 검사 재실행(타입 · 린트 · 테스트가 실제로 실패했을 때만 판단 검사 · 정본 기록을 자동 초기화하며, 형식 차이만 있거나 실행 환경 문제로 검사를 마치지 못한 경우에는 두 기록을 유지한다)을 수행한다. 또한 `approve-pr`은 타입 검사를 매번 실행하고, `game/assets/**`가 바뀌면 `.meta` 누락도 검증한다.
- **신뢰(규율)에 남는 것:** 사람 게이트(`기획시작` · `기획승인` · `PR승인` · `리워크`)는 사용자가 키워드를 입력한 뒤 AI가 CLI를 실행하는 방식이다(Antigravity는 훅과 승인창이 보조한다). 또한 RED 검증은 테스트 파일의 문법 · 임포트 오류와 의도한 실패 단언을 구분하지 못하므로 단언의 질은 규율에 의존하며, 검사~Vitest 실행 사이의 로컬 작업트리 변경 가능성(TOCTOU)은 OS 수준 격리 밖의 신뢰 전제다. 독립 코드 리뷰의 깊이와 실제 수행 여부 · 비-`wf`/머지 하네스 강제(백로그 `F160`), 검증 통과 뒤 코드 수정 시 `invalidate` 누락(`F120`), 셸 명령을 통한 편집 우회 차단(`F129`)도 별도 보강 대상이다.
