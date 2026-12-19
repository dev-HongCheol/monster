# 독립 코드 리뷰 이슈 기록 (`wf-agy-hook-pr-polish-a`)

- **리뷰어:** `gpt` (`gpt-6.3-astra`, `high`, `codex exec`)
- **검토 커밋:** `291cb01c8a019d2ce0d9857ca2cc871df016fd3d..38ef84eda3afdc58128f385353b93c2d42f93c17`
- **요구사항:** [`2026-12-20-wf-agy-hook-pr-polish-a-plan.md`](../development/sessions/2026-12-20-wf-agy-hook-pr-polish-a-plan.md)
- **판정 (1차):** **No** (Critical 2건 · Important 1건 · Minor 2건)

---

## 1차 리뷰 이슈

### Critical

- **[C1] `;;` 질문 턴에서 워크플로 전이와 상태 변경 명령이 통과함** (`.agents/hooks/thinking-gate-agy.mjs`, `.agents/hooks/human-gates-agy.mjs`)
  - `PreToolUse` 두 훅이 `isQuestionBypassInput(payload.lastUserInput)`을 검사하지 않아 `pnpm wf pass review`·`pnpm wf invalidate`·`pnpm wf pr-done` 및 높은 모델의 `ready-impl`·`start-verification`이 빈 stdout으로 통과함.
  - **조치:** **수정됨** — `shell-parser-agy.mjs`에 공용 읽기 전용 판별 `getQuestionBypassCommandDenial`을 추가하고 `thinking-gate-agy.mjs`·`human-gates-agy.mjs`의 `PreToolUse` 선두에서 즉시 `deny` 처리.

- **[C2] `;;` 질문 턴에서도 Draft 해제와 Git 쓰기가 자동 승인됨** (`.agents/hooks/human-gates-agy.mjs`)
  - `pr-ready` 단계에서 `;;` 질문 턴이라도 `gh pr ready`·`git add`·`git push` 등이 `auto_approve`로 통과함.
  - **조치:** **수정됨** — `human-gates-agy.mjs` 선두에서 `getQuestionBypassCommandDenial`로 `deny`하고 `;;` 질문 턴의 모든 `auto_approve` 진입을 차단(`!questionBypass`).

### Important

- **[I1] XML 바깥 평문이 `;;`로 시작하면 잘못된 입력도 질문 예외로 인정됨** (`.agents/hooks/shell-parser-agy.mjs`)
  - `;; 이전 질문 <USER_REQUEST>일반 작업 요청</USER_REQUEST>` 및 `;; 이전 질문 <USER_REQUEST>미완성`이 원문 폴백 후 `true`를 반환함.
  - **조치:** **수정됨** — 내부 헬퍼 `unwrapLatestUserRequest`가 `{ text, ok }`를 반환해 래퍼 태그 힌트(`ENVELOPE_TAG_HINT`)가 존재하나 정상 추출되지 않은 입력을 명시적으로 `false` 처리.

### Minor

- **[M1] 기존 테스트의 머리말과 테스트명이 이전 계약을 설명함** (`tests/workflow/AgyHookUxPolish.test.ts:5, 8, 1293`)
  - **조치:** **수정됨** — 공백 없는 3~4자 및 하향 승인 `0`·`1` 유예 설명으로 동기화.

- **[M2] 계획 §4.1에 명시한 질문 턴 회귀 테스트 일부 누락** (`tests/workflow/WfAgyHookPrPolishA.test.ts`)
  - **조치:** **수정됨** — `done` 문서 편집 차단, `.meta` 차단 사유 우선, `start-verification`, 나머지 사람 게이트 및 C1·C2·I1 재현 케이스 보강.

---

## 2차 재리뷰 (`38ef84e..d1272ac`, `gpt-6.3-astra`, `medium`)

- **판정 (2차):** **No** (I1·M1 해소, C1·C2 부분 해소, 신규 I2·M3)

- **[C1-R] Corepack 경유 워크플로 상태 변경(`corepack pnpm wf invalidate`) 통과** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `collectExecutableCommands`에 `corepack` 래퍼 언랩 추가 및 `;;` 질문 턴 명령 판별을 읽기 전용 허용 목록(allowlist) 기반으로 전환.

- **[C2-R] Git 및 기타 쓰기 명령 차단 누락(`git update-index`, `git branch --set-upstream-to=...`, `gh pr create`, `Set-Content`)** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — 블랙리스트를 폐기하고 읽기 전용 allowlist(`wf` 조회·`git` 조회·`gh` 조회·읽기 셸 cmdlet) + 출력 리다이렉션(`>`) 차단 + `git` 전역 `-c`/`--config-env` 차단으로 전환.

- **[I2] 정상 읽기 전용 `git` 조회 오차단(`git config --get`, `git branch --list feat/*`, `git tag --list v*`, `git log -- .claude/lib/gbrain-sync.mjs`)** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `git` 하위 명령별 조회 모드/패턴 인자 허용 및 파일 경로 인자(`gbrain-sync.mjs`) 오탐 제거.

- **[M3] `;; 기획시작` 혼합 입력 테스트 누락** (`tests/workflow/WfAgyHookPrPolishA.test.ts`)
  - **조치:** **수정됨** — `;; 기획시작` 혼합 입력에서 두 훅 모두 `deny` 검증 추가.

---

## 3차 재리뷰 (`d1272ac..ac1131e`, `gpt-6.3-astra`, `medium`)

- **판정 (3차):** **No** (I2·M3 해소, 자유 형식 셸 allowlist의 중첩·리다이렉션·옵션 한계로 C1-R2·C2-R2·C3·I3 발생)
- **근본 조치 (안 A 채택):** 자유 형식 셸 파싱을 폐기하고 기존 검증된 `parseSingleDirectCommand` 기반 **고정 단일 직접 조회 명령 허용 목록**(`wf` 조회 · 안전 `git` 조회 · `gh` 조회)으로 단순화.

- **[C1-R2] 5단계 중첩 `$(...)` 내 `wf invalidate` 통과** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `parseSingleDirectCommand`가 `$(...)`·래퍼·중첩을 전면 `null`로 거부해 즉시 `deny`.

- **[C2-R2] `echo "$(echo ok > notes.md)"` 리다이렉션 우회** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `parseSingleDirectCommand`가 `echo`·`$(...)`·`>`를 모두 거부해 즉시 `deny`.

- **[C3] `rg --pre`, `git grep -O`, `git config set ... --get` 우회** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `rg`·`git grep` 제외, `git` `--` 앞 금지 옵션(`-O` 포함) 차단, `git config` 위치 기반 문법 검사(`get`/`--get`/`list`/`--list`) 도입.

- **[I3] 정상 `git` 조회 4종 오차단** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `--no-optional-locks`, `branch --contains HEAD`, `tag --points-at HEAD`, `config get <key>` 정확히 허용.

---

## 4차 재리뷰 (`ac1131e..21979ea`, `gpt-6.3-astra`, `medium`)

- **판정 (4차):** **No** (3차 이슈 4건 전부 해소, 신규 C4·I4)

- **[C4] `git branch --color review-demo` / `git tag --color review-demo` 통과** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `--color`·`--column`을 선택 `=` 결합 전용 옵션(`optEqFlags`)으로 분리해 독립된 다음 토큰을 소비하지 않도록 수정(`--color`·`"--color=always"` 허용, `--color review-demo` `deny`).

- **[I4] `git branch --contains` / `git tag --merged` 기본 커밋 생략 오차단** (`shell-parser-agy.mjs`)
  - **조치:** **수정됨** — `--contains`·`--no-contains`·`--merged`·`--no-merged`·`--points-at`을 커밋 생략 가능 조회 옵션(`optCommitFlags`)으로 분리해 생략·명시 모두 허용하고 2번째 위치 인자(`--contains HEAD review-demo`)는 차단.

---

## 5차 최종 재리뷰 (`21979ea..321c20f`, `gpt-6.3-astra`, `medium`)

- **판정 (5차):** **Ready to merge: Yes** (C4·I4 해소, Critical·Important 0건, Minor 1건)
- **Minor (보류):** `.agents/hooks/shell-parser-agy.mjs:101` — `git branch --points-at`은 설치된 Git에서 값 생략 시 종료 코드 129가 발생하므로 주석 보완 권고. 읽기 전용 판정·보안에 영향 없어 이번 PR은 보류하고 후속 슬라이스(`F176b`)에서 필요 시 함께 정리.
