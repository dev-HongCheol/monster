# 워크플로 운영 정책 갱신 계획 (리뷰 기준 · 단계별 모델 · 독립 리뷰어 · 후속 대기열)

- **날짜:** 2026-12-20
- **브랜치:** `feat/wf-policy-model-review`
- **상태:** 구현 중
- **대상 항목:** `wf-policy-model-review` (리뷰 지적 즉시 수정 기준 조정, 단계별 모델·생각 레벨 4구간 운영안 반영, 독립 코드 리뷰어 모델 갱신, 후속 슬라이스 `F176` 활성 대기열 등재)
- **정본:** [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`workflow/README.md`](../workflow/README.md) · [`workflow/verification.md`](../workflow/verification.md) · [`templates/code-reviewer.md`](../templates/code-reviewer.md) — 독립 코드 리뷰어 모델(`gpt-6.3-astra`·`Gemini Neon (High)`), Antigravity 단계별 권장 모델·생각 레벨 4구간 전환 운영안, 리뷰 지적 즉시 수정 기준과 `Important` 판정 경계를 갱신한다
- **독립 코드 리뷰어:** `gemini` (확정 — 코드·씬·에셋 변경이 없는 문서 전용 소형 슬라이스)

---

## 1. 문제와 목표

### 1.1 해결하려는 문제

현재 워크플로 정본·절차·템플릿 문서에는 최근 운영 경험과 신규 모델 환경을 반영하지 못한 세 가지 간극이 있다.

첫째, 리뷰 지적 수정 기준이 지나치게 넓어 소형 PR에서도 불필요한 재리뷰 왕복이 생긴다. 현재 [`verification.md`](../workflow/verification.md)는 가독성 지적을 포함한 `Important` 전반을 즉시 수정 대상으로 묶고 있고, [`code-reviewer.md`](../templates/code-reviewer.md)도 승인자 가독성 누락과 실제 결함 사이의 경계가 느슨하다. 그 결과 실제 오작동과 무관한 문체·표현·단순 가독성 제안이 `Important`로 올라오면 구현자가 문서를 고치고 `invalidate` 뒤 재리뷰를 한 번 더 돌려야 하므로 슬라이스당 토큰과 시간이 불필요하게 늘어난다.

둘째, [`workflow/README.md`](../workflow/README.md)에는 Antigravity 단계별 최소 생각 레벨(`xhigh`/`high`/`medium`)만 적혀 있고 어느 구간에서 어느 모델을 써야 하는지 기준이 없다. 최근 출시된 Gemini Helium(단가 절감·속도 개선)과 Gemini 4 Neon을 사람 개입 게이트 4구간에 맞춰 구분해 쓰지 않으면, 단순 실행이나 정형 마무리 단계에서도 고비용 모델이 그대로 사용되거나 반대로 설계 구간에서 추론력이 부족한 모델이 선택될 위험이 있다.

셋째, [`ops-skill-routing.md`](../spec/ops-skill-routing.md)의 독립 코드 리뷰어 설정이 구세대 모델(`gpt-6.2-astra`)에 머물러 있고, Gemini 독립 서브에이전트의 모델 오버라이드 규칙이 비어 있다. 메인 실행 세션을 Gemini Helium으로 낮춰 운영할 때 Gemini 독립 서브에이전트가 기본값인 `inherit`로 돌면 구현 세션과 같은 모델이 자기 코드를 검토하게 되어 상위 모델 교차 검증 효과가 사라진다.

아울러 이번 운영 정책 갱신 직후 이어서 진행할 Antigravity 훅·승인 키워드·`pr-ready` 커밋 통합 슬라이스(`wf-agy-hook-pr-polish`)가 아직 공식 활성 대기열([`next-up.md`](../next-up.md))에 등록되지 않아 다음 세션이 인계 메모 없이 바로 작업을 집을 수 없다.

**단일 슬라이스 유지 근거:** 이번 슬라이스는 계획 문서 1건, 워크플로 정본·절차·템플릿 4건([`verification.md`](../workflow/verification.md)·[`code-reviewer.md`](../templates/code-reviewer.md)·[`workflow/README.md`](../workflow/README.md)·[`ops-skill-routing.md`](../spec/ops-skill-routing.md)), 활성 대기열 1건([`next-up.md`](../next-up.md)) 총 6개 문서만 다루는 문서 전용 소형 슬라이스다. 모두 워크플로 운영 정책 정비와 다음 작업 인계라는 단일 관심사에 해당하고 실행 코드·훅·씬·에셋 변경이 없으므로 분할 없이 단일 PR로 완결한다.

### 1.2 성공 기준

1. [`verification.md`](../workflow/verification.md)와 [`code-reviewer.md`](../templates/code-reviewer.md)가 상호 모순 없이 `Critical` 및 고영향 `Important`(실제 버그·데이터/타입/보안 결함·핵심 요구사항 누락·정본 모순·계약 위반·오작동 위험)만 즉시 수정·재리뷰 대상으로 한정하고, `Minor` 및 저영향 스타일·표현·단순 가독성 제안은 명백한 1줄 오타를 제외하면 보류 기록 또는 백로그 등재 후 통과하도록 정리된다.
2. [`workflow/README.md`](../workflow/README.md)의 `## 계획에서 머지까지` 표와 하단 4구간 전환 안내가 단계별 권장 모델과 최소 생각 레벨을 함께 제시하며, 런타임 훅 `.agents/hooks/thinking-gate-agy.mjs`의 `PHASE_MIN_EFFORT` 정합성 테스트([`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts))를 깨뜨리지 않는다.
3. [`ops-skill-routing.md`](../spec/ops-skill-routing.md)의 독립 코드 리뷰어 절이 GPT `gpt-6.3-astra`(`high` 기본, 소규모·문서·2차 재리뷰 `medium` 허용)와 Gemini 1차 코드 리뷰 `Model: "Gemini Neon (High)"` 명시 규칙(문서·2차 재리뷰 `inherit` 허용)을 반영한다.
4. [`next-up.md`](../next-up.md) `§1` 활성 대기열 최상단에 후속 슬라이스 `wf-agy-hook-pr-polish`가 `origin/main` 기준 검증된 신규 백로그 ID **`F176`**으로 등재되며, 2,048바이트 상한·7행 상한·전체 백로그 ID 중복 0건 불변식을 지킨다.
5. [`docs-writing-style.md`](../spec/docs-writing-style.md)와 [`docs-references.md`](../spec/docs-references.md)(정본 머리말 4요소, 본문 이력 서사·시점 벤치마크 스냅샷 배제, 정본 → 세션 링크 금지)를 위반하지 않으며 `pnpm wf verify`와 `pnpm wf check-links`가 모두 통과한다.

### 1.3 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)) 확인:** `§0` 연속 후속 슬롯은 비어 있고, `§1` 활성 대기열에는 1순위 `F172`(스크립트·테스트 폴더 구조 세분화 리팩토링), 2순위 `P-3a`(세이브·성장·도감·보스·유물 순수 코어), 3순위 `P-3-gate`(Fun Gate 임시 오버레이 실플레이 검증) 3개 행이 있다(현재 1,355B / 상한 2,048B). `wf-agy-hook-pr-polish`는 바로 다음으로 착수할 확정 슬라이스이므로 [`backlog.md`](../backlog.md) 2계층 분류 기준의 "바로 다음 슬라이스 후보"에 따라 `next-up.md` `§1` 1순위로 등재하고 기존 3개 행의 순번을 2~4로 내린다.
- **보관 백로그 3종 키워드 검색 결과:** `backlog.md`·`backlog-implement.md`·`backlog-docs.md`에서 리뷰어·`code-reviewer`·`codex`·`생각 레벨`·`thinking`·`ops-skill-routing`·`verification.md`·`모델`로 검색한 결과 이번 변경으로 닫거나 충돌하는 기존 항목은 없다.
- **신규 ID 채번 검증:** `git fetch origin` 뒤 `origin/main`(`c126c8b`) 기준으로 `next-up.md`와 보관 백로그 3종 전체의 ID 중복이 0건이며, 아카이브 두 파일까지 포함한 최고 `F` 번호가 `F175`(`backlog.md`의 SP 자석 결정 연출 재검토)임을 확인했다. 따라서 신규 항목은 **`F176`**으로 채번하고 단일 위치 원칙에 따라 `next-up.md`에만 둔다.
- **범위 밖 (비목표):**
  - Antigravity 훅 코드·테스트 변경(`.agents/hooks/shell-parser-agy.mjs`의 승인 키워드 공백 엄격 제거 및 `기획승인` 통일, `.agents/hooks/thinking-gate-agy.mjs`의 `;;` 질문 프리픽스 예외, `pr-ready` 커밋·푸시 단일 스크립트 통합) → 후속 슬라이스 `F176`(`wf-agy-hook-pr-polish`)에서 처리한다.
  - `.claude/workflow-state.json` 동기화 정책(`F10`) → 이번 범위에서 제외한다.
  - `PHASE_MIN_EFFORT` 런타임 강제 수치 변경 및 `Orchestrator (Neon)`·`Gemini 4 Carbon` 훅 호환 확장 → 이번 범위 밖이다.
  - `CLAUDE.md`·`GEMINI.md`·`AGENTS.md` 본문 수정 → 이번 슬라이스 변경 대상 문구가 이 파일들에 중복되어 있지 않음을 전수 검색으로 확인했다.

---

## 2. 설계 대안 비교 및 결정 기록

### 2.1 반영 범위 대안 비교

- **대안 A — 정책 문서만 갱신하고 훅 개선(`wf-agy-hook-pr-polish`)까지 한 PR에 합치기:** 문서 정책 정비와 훅 코드·파서·단위 테스트 변경은 관심사가 다르고 변경 파일이 10개를 넘어 작은 PR 원칙(핵심 변경 5~8개 파일)을 위반한다. 훅 코드 변경에 `/cso` 대상 경로(`CSO_PATHS`)가 섞여 단순 문서 정책 반영이 지연된다.
- **대안 B — 모델 운영안·리뷰어만 갱신하고 리뷰 수정 기준은 보류:** 리뷰 기준과 모델·리뷰어 운영안은 모두 "불필요한 토큰·왕복을 줄이면서 결함 검출 품질은 유지한다"는 같은 운영 결정의 양면이다. 한쪽만 반영하면 워크플로 문서를 두 번 열어야 한다.
- **대안 C (채택) — 문서 전용 운영 정책 4파일 + `next-up.md` `F176` 등재를 단일 소형 PR로 완결하고, 훅·스크립트 코드는 `F176` 후속 슬라이스로 분리:** 문서 전용 경로(`skip-test`·`skip-qa`)로 빠르고 안전하게 운영 정책을 확정하고, 다음 세션이 `next-up.md`만 보고 곧바로 `F176`으로 이어갈 수 있게 한다.

### 2.2 2026-12-20 확정 운영 결정과 근거 (세션 결정 보존)

정본 문서에는 현재 유효한 운영 기준만 적고 시점 벤치마크 스냅샷이나 조사 경위는 남기지 않으므로([`docs-references.md`](../spec/docs-references.md) §6·§11), 당시 의사결정의 수치와 검증 근거를 이 절에 보존한다.

1. **단계별 모델·생각 레벨 4구간 운영안 (2026-12-20 벤치마크·비용 기준):**
   - 모든 단계마다 수동 전환하는 부담을 없애기 위해 사람이 개입하는 4구간 게이트(`기획시작` 전, `계획 승인` 전, `user-verification` 진입 후, `리워크` 시)에서만 모델을 전환한다.
   - `Gemini Helium`은 `Gemini 4 Neon` 대비 입력/출력 API 단가가 절반($1.50/$7.50 대 $3.00/$15.00, 100만 토큰 기준)이면서 응답 속도가 약 2배 빠르다. Artificial Analysis v5.1 기준 `Gemini 4 Neon (XHigh)` 59~61점, `Gemini Helium (XHigh)` 55점(Terminal-Bench 4.1 60.0~61.6%), `Gemini Helium (High)` 50점(태스크당 약 $2.28), `Gemini Helium (Medium)` 40점(`high` 대비 -10 급락), `Gemini Helium (Low)` 25점이다.
   - 이에 따라 설계 오류가 리워크 비용을 크게 키우는 `planning`은 **`Gemini 4 Neon (XHigh)`**을 유지한다.
   - 핵심 실행 구간(`qa-setup` → `implementation` → `verification`)은 계획 문서 복잡도에 따라 단순·명확한 소형 PR은 **`Gemini Helium (High)`**을 기본으로 쓰고, 복잡한 코어 로직이나 다중 파일 리팩토링에서는 **`Gemini Helium (XHigh)`**을 선택한다.
   - `Helium (Medium)`은 추론 점수가 크게 내려가므로 코드·테스트·리뷰에는 쓰지 않고 정형 절차·문서 정리·Git/PR 마무리 구간(`user-verification` → `pr-ready` → `done`)에만 사용한다.
   - 버그 복귀(`rework`)는 **`Gemini Helium (High)`**을 기본으로 하되, 심층 결함이나 아키텍처 수정이 필요하면 **`Gemini Helium (XHigh)`** 또는 **`Gemini 4 Neon (High)`**으로 올린다.
   - 기존 런타임 훅 `.agents/hooks/thinking-gate-agy.mjs`의 `PHASE_MIN_EFFORT`(`planning=xhigh`, `qa-setup~verification=high`, `user-verification~pr-ready=medium`, `done=medium 권장`)는 위 4구간 운영안과 그대로 일치해 코드 수정이 필요 없다.
2. **독립 코드 리뷰어 갱신 및 실증 확인 (2026-12-20):**
   - **GPT (`codex exec`):** 2026-12-11 출시된 `gpt-6.3-astra`는 `gpt-6.2-astra`와 단가가 동일($8/$0.40/$40)하면서 응답 속도가 약 25% 빨라지고 코딩 지표(AA 64.0, Terminal-Bench 4.1 67.3%, FrontierCode-AA 2.0 48.4%)가 향상되었다. 따라서 기본 모델을 **`gpt-6.3-astra`**(`model_reasoning_effort=high`)로 올리고, 소규모·문서 전용 슬라이스·2차 수정 확인 재리뷰에서는 `model_reasoning_effort=medium`을 허용한다.
   - **Gemini (독립 서브에이전트):** 메인 세션이 `Gemini Helium`으로 실행되더라도 1차 독립 코드 리뷰는 상위 모델로 교차 검증하도록 `invoke_subagent` 호출 시 **`Model: "Gemini Neon (High)"`**을 명시한다(문서 전용 슬라이스·2차 수정 확인 재리뷰는 `inherit` 유지 허용).
   - **실증 근거:** 2026-12-20 `Gemini Neon (High)` 부모 세션에서 `research` 서브에이전트에 `Model: "Gemini Neon (High)"`와 `Model: "Gemini Helium (High)"`을 지정해 호출한 결과, `transcript.jsonl`에서 실제 API 호출 모델이 각각 `gemini-4-neon-high`와 `gemini-helium-high`로 전환되고 `PreInvocation` 생각 레벨 훅(`-high`)을 정상 통과함을 확인했다.
3. **리뷰 지적 즉시 수정 기준 조정 (2026-12-20):**
   - `Critical`과 **고영향 `Important`**(실제 버그, 데이터·타입·보안 결함, 핵심 요구사항 누락, 정본 모순, 계약 위반·오작동 위험)만 즉시 수정하고 `invalidate` 뒤 재리뷰한다.
   - `Minor` 및 저영향 스타일·표현·단순 가독성 제안은 이번 PR에서 수정하지 않고(명백한 1줄 오타만 예외) 리뷰 문서에 보류 기록 또는 필요 시 백로그 등재 후 통과한다.
   - 표현·가독성 지적의 세부 경계는 이후 실제 슬라이스를 진행하며 체감을 다시 확인하기로 했으며, 이 임시 관찰 메모는 세션 문서에만 남기고 정본에는 현재 확정 규칙만 적는다.
4. **후속 슬라이스 `F176` (`wf-agy-hook-pr-polish`) 인계 범위 보존:**
   - ① 승인 키워드 공백 엄격 제거 및 `기획승인` 통일(`기획시작`, `기획승인`, `PR승인`, `리워크`/`구현복귀`, 하향 승인 턴 직후 `invNum === 1` 틈 보완 검토), ② `;;` 질문 프리픽스 입력 시 `PreInvocation` 생각 레벨 차단 예외(`PreToolUse` 편집·전이 가드는 유지), ③ `pr-ready`에서 상태 확정 후 `git add`·`git commit`·`git push`를 단일 스크립트 1회로 통합(`gh pr ready`·`gh pr merge` 안전장치는 기존 `F164` 폐기 결정대로 유지). 기획 시 변경 파일이 8개를 넘거나 관심사가 크면 `2a`(훅 키워드 + `;;`)와 `2b`(`PR승인` 단일 스크립트)로 분할을 검토한다.

---

## 3. 상세 변경 명세

### 3.1 [`verification.md`](../workflow/verification.md) — 리뷰 지적 즉시 수정 기준 조정

> **쉬운 풀이:** 코드 리뷰에서 나온 지적 가운데 실제 버그나 계약 위반처럼 영향이 큰 문제만 이번 PR에서 바로 고쳐 재리뷰하고, 사소한 문체·스타일 제안은 보류 기록이나 백로그로 넘기고 통과하도록 검증 절차를 정리한다.

- **수정 위치:** ``## 필수 게이트 — 코드 리뷰 (`pass review`)`` 절의 심각도별 처리 불릿 2개(44~45줄).
- **변경 내용:**
  - 기존 `Critical·Important (버그·타입·보안·요구사항·가독성)` 통합 불릿을 두 불릿으로 나눈다.
  - **`Critical · 고영향 Important`:** 실제 버그·데이터/타입/보안 결함·핵심 요구사항 누락·정본 모순만 즉시 고쳐 "수정됨"을 표시하고 `pnpm wf invalidate` 뒤 재리뷰한다.
  - **`Minor · 저영향 제안`:** 스타일·표현·단순 가독성 제안은 이번 PR에서 고치지 않고(명백한 1줄 오타만 예외) 리뷰 문서에 보류 사유를 적거나 필요 시 백로그에 올린 뒤 통과한다.
  - **`게임 정책·설계 지적`:** 기존 문구("기록만 하고 사용자 요청 시만 수정한다")를 유지한다.
- **불변조건 및 제약 확인:**
  - [`ClaudeMdSplit.test.ts`](../../../tests/workflow/ClaudeMdSplit.test.ts)의 절차 문서 6개 글자 수 합계는 현재 12,197자 / 상한 13,575자(여유 1,378자)다. 이번 추가 분량은 약 90~110자로 상한 안에 여유 있게 들어간다.
  - [`WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts)가 검사하는 ``## 선택 — 보안 (`pass cso`, 요청 시만)``과 ``## 필수 게이트 — 코드 리뷰 (`pass review`)`` 제목을 변경하지 않는다.

### 3.2 [`code-reviewer.md`](../templates/code-reviewer.md) — `Important` 상향 기준 명확화

> **쉬운 풀이:** 독립 코드 리뷰어가 심각도를 매길 때 단순 스타일이나 표현 다듬기를 `Important`로 올려 불필요한 재리뷰를 일으키지 않도록, `Important` 기준을 실제 결함·계약 위반·오작동 위험으로 못 박는다.

- **수정 위치:** `### 심각도 기준과 주의 규칙` 절(44~48줄).
- **변경 내용:**
  - **`Important (수정 필요)`:** 실제 결함·계약 위반·오작동 위험(핵심 요구사항 누락, 데이터·타입·보안 결함, 정본 모순, 실제 오작동을 유발하는 설계·예외 처리·테스트 공백, 코드 흐름을 오해하게 만드는 중대한 진입 설명 누락)으로 상향 기준을 명확히 제한한다.
  - **`Minor (개선 권고 · 기본 보류)`:** 코드 스타일, 문서 문체·표현 다듬기, 단순 가독성 개선, 오작동 위험이 없는 작은 제안은 `Important`로 올리지 않고 `Minor`로 분류한다. 구현자는 명백한 1줄 오타를 제외하면 이번 PR에서 수정하지 않고 보류 기록 또는 백로그로 넘긴다.
  - **주의 문장 보강:** "사소한 스타일·표현 제안을 `Critical`이나 `Important`로 부풀리지 않는다."로 개정해 `Important` 과잉 상향을 막는다.
- **소유권 정합성:** [`code-reviewer.md`](../templates/code-reviewer.md)는 리뷰어의 **심각도 판정 기준**을, [`verification.md`](../workflow/verification.md)는 구현자의 **수정·보류·재리뷰 절차**를 각각 소유하도록 역할을 분리해 중복 서술을 최소화한다.

### 3.3 [`workflow/README.md`](../workflow/README.md) — 단계별 권장 모델 · 생각 레벨 운영안 반영

> **쉬운 풀이:** 워크플로 안내 표에 각 단계에서 어떤 모델과 생각 레벨을 쓰는지 추가하고, 사람이 개입하는 4개 전환 지점에서 모델을 어떻게 바꾸는지 정리한다.

- **수정 위치:** `## 계획에서 머지까지` 절의 표(7~15줄)와 바로 아래 4구간 전환 안내 문단(17줄).
- **변경 내용:**
  - 표에 **`권장 모델 (Antigravity)`** 열을 `최소 생각 레벨 (Antigravity)` 열 옆에 추가한다.
    - `planning`: `Gemini 4 Neon (XHigh)` | `xhigh` (최소)
    - `qa-setup`: `Gemini Helium (High)` 기본 (복잡한 코어·다중 파일 리팩토링 시 `XHigh`) | `high` (최소)
    - `implementation`: `Gemini Helium (High)` 기본 (복잡한 코어·다중 파일 리팩토링 시 `XHigh`) | `high` (최소)
    - `verification`: `Gemini Helium (High)` 기본 (`implementation`과 동일 유지) | `high` (최소)
    - `user-verification`: `Gemini Helium (Medium)` | `medium` (최소)
    - `pr-ready`: `Gemini Helium (Medium)` | `medium` (최소)
    - `done`: `Gemini Helium (Medium)` | `medium` (권장, 비차단)
  - 하단 문단에서 `.agents/hooks/thinking-gate-agy.mjs`의 `PHASE_MIN_EFFORT` 소유권 설명을 유지하고, 4구간 전환 흐름을 모델명과 복잡도 선택 기준, `rework` 기본 `Gemini Helium (High)`(심층 결함 시 `Gemini Helium (XHigh)` 또는 `Gemini 4 Neon (High)`)까지 포함해 자연스러운 한국어 서술형으로 갱신한다.
- **불변조건 및 테스트 단언 확인:**
  - [`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts)는 `workflow/README.md`에서 `최소 생각 레벨`, `PHASE_MIN_EFFORT`, 그리고 각 phase 행의 `| \`<phase>\` ... <effort> |` 패턴을 검사한다. 열을 분리해 기존 `최소 생각 레벨 (Antigravity)` 열과 `effort` 표기를 그대로 유지하므로 테스트가 안전하게 통과한다.
  - [`WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts)의 `요청 시 선택` 문구와 [`WfReviewerAndOps.test.ts`](../../../tests/workflow/WfReviewerAndOps.test.ts)의 `set-reviewer` 문구를 그대로 유지한다.
  - 정본 본문에 벤치마크 점수나 출시일 같은 시점 스냅샷 숫자를 넣지 않는다([`docs-references.md`](../spec/docs-references.md) §11).

### 3.4 [`ops-skill-routing.md`](../spec/ops-skill-routing.md) — 독립 코드 리뷰어 모델 갱신

> **쉬운 풀이:** 독립 코드 리뷰에 쓰는 GPT 모델을 `gpt-6.3-astra`로 올리고 경량·재리뷰 시 `medium` 옵션을 허용하며, Gemini 독립 서브에이전트는 1차 코드 리뷰 때 `Gemini Neon (High)`을 명시해 상위 모델 교차 검증이 되게 바꾼다.

- **수정 위치:** `## 독립 코드 리뷰어 스위칭과 자동 폴백` 절의 2·3·6번 항목(43~54줄) 및 최하단 `## 기각된 대안` 절 신설.
- **변경 내용:**
  - **2번 항목 (`GPT(codex exec) 실행`):** PowerShell 명령 예시의 `-m gpt-6.2-astra`를 **`-m gpt-6.3-astra`**로 갱신한다(`-c model_reasoning_effort=high` 기본 유지). 소규모 변경·문서 전용 슬라이스·2차 수정 확인 재리뷰에서는 `-c model_reasoning_effort=medium` 사용을 허용한다는 기준을 함께 적는다.
  - **3번 항목 (`Gemini(독립 서브에이전트) 실행`):** 1차 코드 리뷰 시 구현 세션과 다른 상위 모델로 교차 검증하도록 `invoke_subagent` 호출에 **`Model: "Gemini Neon (High)"`**을 명시 지정하는 규칙을 추가한다. 문서 전용 슬라이스와 2차 수정 확인 재리뷰에서는 `inherit` 유지를 허용하며, 기존 `verification` 단계 최소 추론 수준(`high`) 유지 규칙을 그대로 둔다.
  - **6번 항목 (`2차 재리뷰 전환 옵션`):** 1차 GPT 리뷰 지적 수정 후 2차 재리뷰 시 GPT `medium` 또는 Gemini(`inherit`) 전환 옵션을 안내할 수 있게 2·3번 항목과 정합화한다.
  - **최하단 `## 기각된 대안`:** 정본 → 세션 링크 없이 아래 두 줄을 추가한다.
    - `GPT 코드 리뷰어에 gpt-6.2-astra 유지` (2026-12-20 반전) — 동일 단가에서 속도와 코딩 지표가 향상된 `gpt-6.3-astra`로 교체
    - `Gemini 1차 코드 리뷰 서브에이전트에 inherit 기본값 유지` (2026-12-20 반전) — `Gemini Helium` 메인 세션과 동일 모델로 자체 검증되는 한계 해소
- **불변조건 및 테스트 단언 확인:**
  - [`WfReviewerAndOps.test.ts`](../../../tests/workflow/WfReviewerAndOps.test.ts)가 검사하는 `set-reviewer`, `"" | codex exec`, `[!WARNING]`, `# 🔄`, `--reporter=dot`, `systematic-debugging`과 [`WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts)의 `요청 시`를 모두 보존한다.
  - [`CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)가 검사하는 정본 머리말 4요소(`# 제목`, `> 답하는 질문`, `- **최초 작성:**`, `- **상태:**`)와 `## 변경 이력` 부재를 유지한다.

### 3.5 [`next-up.md`](../next-up.md) — 후속 슬라이스 `F176` 활성 대기열 최상단 등재

> **쉬운 풀이:** 다음 세션에서 별도 메모 없이 바로 이어서 착수할 수 있도록 2번 슬라이스(`wf-agy-hook-pr-polish`)를 활성 대기열 1순위에 `F176` 번호로 올린다.

- **수정 위치:** `## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)` 표(12~18줄).
- **변경 내용:**
  - 표 1순위에 신규 항목 `F176`을 추가하고 기존 `F172`·`P-3a`·`P-3-gate`의 순서를 2·3·4로 조정한다.
  - 추가 행:
    ```markdown
    | 1 | F176 | 열림 | Antigravity 훅 승인 키워드·`;;` 질문 예외·`PR승인` 단일 커밋 통합 (`wf-agy-hook-pr-polish`) | 즉시 착수 가능. 키워드 공백 엄격 제거·`기획승인` 통일, `;;` 생각 레벨 예외, `pr-ready` 커밋·푸시 단일 스크립트 통합(규모 초과 시 `2a`/`2b` 분할 검토) |
    ```
- **불변조건 확인 ([`BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts)):**
  - 원시 UTF-8 크기 예상 약 1,620B / 상한 2,048B(여유 약 420B).
  - `§1` 행 수 4행 / 상한 7행.
  - Cold 백로그 3종과 ID 중복 0건(`F176` 신규 채번, `next-up.md` 단일 위치).

---

## 4. 검증 계획

- **워크플로 생략 판정 (`qa-setup`):**
  - `skip-test`: 실행 코드·훅·테스트 로직 변경이 없는 문서 전용 슬라이스이며, 기존 문서·워크플로 회귀망(`ClaudeMdSplit`·`AgyHookUxPolish`·`WfReviewerAndOps`·`WfGateAndHookPolish`·`BacklogTwoTier`·`DocLinks`·`CanonDoc`·`DocsReferences`·`DocsHygiene`)이 모든 계약을 검증한다.
  - `skip-qa`: `game/**` 변경이 없는 문서 전용 슬라이스이며 수동 확인 항목은 아래 체크리스트에 기록한다.
- **정본 갱신 기록 (`verification`):**
  `node .claude/workflow.mjs canon-done docs/development/spec/ops-skill-routing.md docs/development/workflow/README.md docs/development/workflow/verification.md docs/development/templates/code-reviewer.md`
- **자동 검증 (`verification`):**
  - `pnpm wf verify` (biome·타입·전체 테스트 및 링크 검사 일괄 통과)
  - `pnpm wf check-links` 및 `node .claude/workflow.mjs check-docs` 통과
- **수동 확인 항목 (리뷰 및 검증 체크리스트):**
  - [x] `verification.md`와 `code-reviewer.md` 사이에 `Critical`·고영향 `Important`·`Minor`(명백한 1줄 오타 예외 포함) 기준 모순이 없는가
  - [x] `verification.md` 수정 후 절차 문서 6개 글자 수 합계가 `STEP_DOC_LIMIT`(13,575자) 이내인가 (실측 12,331자 / 13,575자)
  - [x] `workflow/README.md` 표에 단계별 권장 모델과 최소 생각 레벨이 모두 반영되고 `AgyHookUxPolish.test.ts` 정규식 단언을 통과하는가
  - [x] `ops-skill-routing.md`에 `gpt-6.3-astra`(`high`/`medium` 기준)와 Gemini 1차 리뷰 `Model: "Gemini Neon (High)"`(`inherit` 예외 포함)가 반영되고 기존 테스트 단언과 머리말 4요소를 유지하는가
  - [x] `next-up.md` `§1` 1순위에 `F176`이 등재되고 2,048B 상한·7행 상한·ID 중복 0건을 만족하는가 (실측 1,693B / 2,048B, 4행 / 7행)
  - [x] 수정한 정본·절차·템플릿 4종에 정본 → `sessions/` 링크, `docs/temp/` 링크, 본문 이력 서사, 시점 벤치마크 스냅샷 숫자가 없는가
