# 코드 리뷰 이슈 — workflow-refactor-4

- **브랜치:** `feat/workflow-refactor-4`
- **리뷰어:** 1~5차 `gpt` (`codex exec`, `gpt-6.2-astra`, `model_reasoning_effort=high`) · 6차 최종 확인 `gemini` (독립 읽기 전용 서브에이전트, 사용자 선택 전환)
- **검토 범위 (최신):** `d5c8b18..3e5834a`
- **계획 문서:** [`2026-12-06-workflow-refactor-4-plan.md`](../development/sessions/2026-12-06-workflow-refactor-4-plan.md)

---

## 1차 리뷰 (`d5c8b18..48f771c`)

- **검토 대상:** 변경 문서 6개 전체 (`docs/development/templates/code-reviewer.md`, `docs/development/workflow/verification.md`, `docs/development/spec/ops-skill-routing.md`, `docs/development/backlog-docs.md`, `docs/development/backlog-implement.md`, `docs/development/sessions/2026-12-06-workflow-refactor-4-plan.md`). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음.
- **강점:**
  - 승인자 가독성 기준(`F156`)을 입구 요약, 다른 곳에 정의된 이름의 설명, 구현 이유와 실패 증상 세 가지로 구체화하고 GPT·Gemini·Claude 실행 안내가 같은 템플릿을 가리키게 정리했다.
  - 배달 절차 문서 6개의 LF 기준 합계가 13,458자로 `F121` 기록과 일치하고 상한 대비 117자 여유를 지켰으며, `F160` 출처 링크도 3a 참조를 보존한 채 4단계 §5로 갱신했다.
- **종합 판정:** `With fixes`

### Critical

없음.

### Important

1. **수정됨 (`1b76223`) — 리워크 재리뷰에서 신규 `.meta` 조기 커밋 예외 문구가 절차와 어긋남**
   - **위치:** `docs/development/templates/code-reviewer.md:26`
   - **문제:** 7단계 사용자 테스트 뒤 리워크 재리뷰에서 Cocos 에디터가 만든 정상 `.meta`를 예외로 두면, `PR 승인` 전 커밋된 `BASE..HEAD` diff에 신규 `.meta`가 조기 커밋된 위반을 놓칠 수 있다(`docs/development/workflow/user-verification.md` 26·51행은 리워크 뒤에도 신규 `.meta`를 Draft PR에서 빼고 `PR 승인` 시점에 커밋하도록 정한다).
   - **조치:** AI의 무단 `.meta` 생성·수정뿐 아니라 Cocos 에디터가 만든 신규 `.meta`가 `PR 승인` 전 리뷰 diff에 조기 커밋된 경우도 지적하도록 문구를 수정했다. 대량 본문 분석 생략은 생성 주체와 커밋 시점이 모두 정상인 기존 `.meta` 수정분으로 한정하고, Critical 기준에도 신규 `.meta` 조기 커밋을 함께 명시했다.

2. **수정됨 (`1b76223`) — 도구·워크플로·훅 추가 검토 경로가 `CSO_PATHS` 일부를 누락**
   - **위치:** `docs/development/templates/code-reviewer.md:37`
   - **문제:** 템플릿이 `.claude/**`, `.agents/**`, `tools/**`만 열거해 실제 `.claude/lib/change-set.mjs`의 `CSO_PATHS`에 포함된 `.husky/**`, `.github/**`, 셸·스크립트 파일 등의 훅·자동화 변경이 셸 이식성과 안전 실패(fail-closed) 추가 검토에서 빠질 수 있다.
   - **조치:** 경로 목록을 직접 열거하는 대신 `pnpm wf status`의 `cso` 대상 경로(`.claude/lib/change-set.mjs`의 `CSO_PATHS`) 및 실행 스크립트·훅 전반을 가리키도록 수정했다.

### Minor

1. **수정됨 (`1b76223`) — GPT·Gemini 실행 안내에 변경 요약 입력이 빠짐**
   - **위치:** `docs/development/spec/ops-skill-routing.md:47`, `docs/development/spec/ops-skill-routing.md:50`
   - **문제:** 공통 템플릿(`code-reviewer.md:23`)과 `verification.md:44`는 변경 요약을 별도 입력으로 요구하지만, `ops-skill-routing.md`의 GPT 명령 예시와 Gemini 안내에는 변경 요약이 빠져 Claude 경로와 입력이 어긋났다.
   - **조치:** GPT `codex exec` 예시 프롬프트에 `변경 요약: <짧은 요약>.`을, Gemini 실행 안내에 `변경 요약·계획 문서·BASE..HEAD diff`를 추가해 세 경로의 입력을 통일했다.

---

## 재리뷰 (2차, `d5c8b18..1b76223`)

- **검토 대상:** 변경 문서 6개 전체 (`1b76223`까지 반영된 상태). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음.
- **강점:** 1차 리뷰 지적 3건이 모두 실제 리뷰 경로에 반영됐고, `git diff --check`·`pnpm wf check-docs`·추적 문서 334개 링크 검사에서 깨진 링크·앵커 0건을 확인했다.
- **종합 판정:** `With fixes`

### Critical

없음.

### Important

1. **수정됨 (`6931bb9`) — `.meta` 판별 명령이 파일 상태(`A`·`M`·`R`·`D`)를 구분하지 못함**
   - **위치:** `docs/development/templates/code-reviewer.md:26`
   - **문제:** `git diff --stat` 출력에서는 신규 파일 추가와 기존 파일의 줄 추가가 모두 `+`로 표시되므로, 신규 `.meta` 조기 커밋(`A`)을 Critical로 판정하고 기존 `.meta` 수정(`M`)만 본문 분석에서 생략하려면 파일 상태를 구분할 수 있는 명령이 필요하다.
   - **조치:** `.meta` 상태 확인 명령을 `git diff --name-status {BASE_SHA}..{HEAD_SHA} -- '*.meta'`로 명시해 추가(`A`)·수정(`M`)·이동(`R`)·삭제(`D`) 상태를 직접 구분하도록 고쳤다.

### Minor

1. **수정됨 (`6931bb9`) — 계획 §6의 「§3.1 전문 일치 확인」이 1차 리뷰 수정과 충돌함**
   - **위치:** `docs/development/sessions/2026-12-06-workflow-refactor-4-plan.md:205`
   - **문제:** 1차 리뷰 반영으로 `code-reviewer.md`가 계획 §3.1 초안에서 일부 개선됐으므로, Draft PR 본문에 「§3.1 전문 일치 확인」을 적으라는 문구와 실제 결과가 충돌한다.
   - **조치:** §3.1 초안은 보존하되 §6 5번을 「§3.1 초안 대비 최종본 차이·리뷰 수정 근거를 포함한다」로 수정했다.

---

## 재리뷰 (3차, `d5c8b18..6931bb9`)

- **검토 대상:** 변경 문서 6개 전체 (`6931bb9`까지 반영된 상태). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음.
- **강점:** 2차 리뷰 지적 2건이 모두 반영됐고, GPT·Gemini·Claude 실행 안내와 검증 절차의 소유권 경계 및 배달 절차 문서 6개 합계(13,458자)가 일치한다.
- **종합 판정:** `With fixes`

### Critical

없음.

### Important

1. **수정됨 (`e734bf9`) — Git이 이동(`R`)으로 추정한 신규 `.meta`가 조기 커밋 검사에서 빠질 수 있음**
   - **위치:** `docs/development/templates/code-reviewer.md:26`
   - **문제:** Git은 서로 다른 에셋의 `.meta`도 본문이 비슷하면 이동(`R`)으로 표시할 수 있어(실제 저장소 커밋 `5c9d741d`에서 신규 `body_idle.png.meta`가 삭제된 `player_4dir_back.png.meta`에서 이동한 `R058`로 표시된 사례가 있다), `A`만 신규 `.meta`로 보면 조기 커밋을 놓칠 수 있다.
   - **조치:** `R`로 표시된 `.meta`는 원본 에셋의 변경 상태와 이전·이후 최상위 `uuid`를 대조해 새 `uuid`가 부여됐으면 신규 `.meta`로 판정하고, `A` 또는 새 `uuid`의 `R`이 `PR 승인` 전 리뷰 diff에 있으면 지적하도록 명시했다.

### Minor

없음.

---

## 재리뷰 (4차, `d5c8b18..e734bf9`)

- **검토 대상:** 변경 문서 6개 전체 (`e734bf9`까지 반영된 상태). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음.
- **강점:** 3차 지적이 반영돼 실제 이력 `5c9d741`의 `R058` 사례를 새 기준으로 식별할 수 있고, 링크 검사 38건·절차 문서 정합·절차 문서 6개 합계(13,458자)가 모두 일치한다.
- **종합 판정:** `With fixes`

### Critical

없음.

### Important

1. **수정됨 (`7951f5b`) — `diff.renames=false` 환경에서 기존 `.meta` 이동(`D`+`A`)을 신규로 오판할 수 있음**
   - **위치:** `docs/development/templates/code-reviewer.md:26`
   - **문제:** `A`를 무조건 신규로 보고 `uuid` 대조를 `R`에만 한정하면, `diff.renames=false` 환경에서 기존 `.meta` 이동(`92a151d`의 `Bullet.prefab.meta` 사례)이 `D`+`A`로 표시될 때 기존 `.meta` 이동을 신규 조기 커밋(Critical)으로 오판할 수 있다.
   - **조치:** Git 상태 문자가 아니라 `{BASE_SHA}` 시점 대비 최상위 `uuid` 일치와 원본 에셋 이동 여부로 신규 `.meta`를 판정하는 단일 규칙(`A`·`R`·`C` 공통)으로 통합했다.

### Minor

없음.

---

## 재리뷰 (5차, `d5c8b18..7951f5b`)

- **검토 대상:** 변경 문서 6개 전체 (`7951f5b`까지 반영된 상태). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음.
- **강점:** 4차 수정으로 정상 이동이 `R`·`D+A` 모두 같은 결론에 도달하며, 세 리뷰어 경로의 입력 통일·가독성 3기준·절차 문서 6개 합계(13,458자)가 일치한다.
- **종합 판정:** `With fixes`

### Critical

없음.

### Important

1. **수정됨 (`3e5834a`) — 원본이 남는 `.meta` 복사(`A`/`C`) 시 UUID 중복·조기 커밋 판정 조건이 누락됨**
   - **위치:** `docs/development/templates/code-reviewer.md:26`
   - **문제:** 기존 에셋과 `.meta`를 유지한 채 복사하면 목적지 `uuid`가 `{BASE_SHA}`에 존재하지만 원본은 이동하지 않아, 기존 조건 분기에서 조기 커밋과 UUID 충돌을 놓칠 수 있다.
   - **조치:** Git 상태 문자 분기를 걷고, `{BASE_SHA}`와 `{HEAD_SHA}` 사이의 최상위 `uuid`·원본 에셋 대조로 서로 다른 에셋 간 `uuid` 중복을 지적하며 기존 에셋의 정상 수정 또는 1:1 이동만 본문 분석 생략 예외로 두도록 단순화했다.

2. **수정됨 (`3e5834a`) — 같은 경로에서 재생성된 `.meta`(`M`)의 최상위 UUID 교체가 검사 대상에서 빠짐**
   - **위치:** `docs/development/templates/code-reviewer.md:26`
   - **문제:** 기존 `.meta`가 같은 경로에서 새 에셋과 함께 재생성되면 Git 상태가 `M`이 되므로, `A`·`R`·`C`만 `uuid`를 대조하면 기존 씬·프리팹 참조가 끊기는 `uuid` 교체를 놓칠 수 있다.
   - **조치:** 모든 변경 상태(`A`·`M`·`R`·`C`·`D`)에서 최상위 `uuid`와 원본 에셋을 대조해 같은 경로에서의 `uuid` 교체도 지적하도록 통합했다.

### Minor

1. **수정됨 (`3e5834a`) — 자리 표시자 설명의 `BASE_SHA`·`HEAD_SHA` 계산 명령이 `verification.md`와 중복됨**
   - **위치:** `docs/development/templates/code-reviewer.md:12-13`
   - **문제:** 계획 §2.3은 `BASE`·`HEAD` 계산 명령의 소유권을 `verification.md`로 정했으나 템플릿에도 `git merge-base`·`git rev-parse` 명령이 중복 기재돼 있었다.
   - **조치:** 템플릿에서 두 명령을 제거하고 [`verification.md`](../development/workflow/verification.md#필수-게이트--코드-리뷰-pass-review) 참조로 위임했다.

---

## 재리뷰 (6차 최종 확인, `d5c8b18..3e5834a`)

- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트, 사용자 선택 전환)
- **검토 대상:** 변경 문서 6개 전체 (`3e5834a`까지 반영된 상태). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(`git diff --name-status ... -- '*.meta'` 0건).
- **강점:**
  - 5차 지적 3건(원본 유지 복사 `uuid` 중복, 같은 경로 재생성 `uuid` 교체, `BASE_SHA`·`HEAD_SHA` 계산 명령 소유권 위임)이 상태 문자에 의존하지 않는 불변식과 단일 소유권 구조로 모두 해소됐다.
  - 문서 작성 스타일(`docs-writing-style.md`)과 기계 검사 불가 문서 참조 규칙 5가지(`docs-references.md` §12), 배달 절차 문서 6개 합계(13,458자), `F160` 출처 링크 인수인계, 기존 테스트 단언 보존을 모두 확인했다.
- **이슈:** 없음 (Critical 0 · Important 0 · Minor 0).
- **종합 판정:** `Yes` (병합 가능)
