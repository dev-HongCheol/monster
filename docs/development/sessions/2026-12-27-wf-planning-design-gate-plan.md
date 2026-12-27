# planning 설계 스킬 자율 판단·쉬운 선택지·승인 전 PR 크기 재점검 계획

- **작성일:** 2026-12-27
- **브랜치:** `feat/wf-planning-design-gate`
- **상태:** 구현 중 (`기획승인` 완료, `STEP_DOC_LIMIT` 실측 반영)
- **대상 항목:** 워크플로 개선 단독 슬라이스 (백로그 신규 등재 없이 `F186a2` 직전 선행 진행 — 완료 후 `F186a2` 기획부터 즉시 적용)
- **정본:** [`workflow/planning.md`](../workflow/planning.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`spec/ops-environment.md`](../spec/ops-environment.md) — `planning` 단계의 설계 스킬 자율 판단과 즉시 진행, 사용자 선택지 쉬운 설명 원칙, 설계 완료 후 PR 크기 재점검 절차를 신설하고 Antigravity 활성 스킬 유지 기준을 일치시킨다
- **독립 코드 리뷰어:** `gpt` 확정 (`node .claude/workflow.mjs set-reviewer gpt` 기록 완료)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

스킬 다이어트 이후 외부 설계 스킬은 상시 호출에서 제외되고 필요할 때만 조건부로 쓰도록 정리되었으나, 실제 `planning` 진행에서 세 가지 운영 마찰이 반복되고 있다.

1. **설계 스킬이 사실상 호출되지 않는다:** [`planning.md`](../workflow/planning.md)에는 불확실할 때 `/grill-me`를 선택 호출한다는 짧은 괄호 메모만 있고, [`ops-skill-routing.md`](../spec/ops-skill-routing.md)에는 상시 호출 배제와 내장 규율 대체가 앞세워져 있다. 이로 인해 사용자가 직접 요청하지 않으면 아키텍처 위험이 큰 슬라이스에서도 AI가 설계 스킬 없이 바로 계획 문서를 작성한다. 또한 `ops-skill-routing.md`와 [`ops-environment.md`](../spec/ops-environment.md) §2는 Antigravity에서 `gstack-cso`·`gstack-browse` 외 `gstack` 스킬을 모두 `skills-disabled/`로 빼는 것을 전제해, 설계 스킬을 자율 호출할 때의 환경 정합 기준이 비어 있다.
2. **의사결정 선택지가 불친절해 재설명 요청이 반복된다:** 설계 스킬 내부 질문이나 `planning` 의사결정에서 기술 용어·코드 식별자·짧은 한 줄 요약 위주로 선택지를 제시하면 사용자가 차이를 바로 이해하기 어렵다. 그 결과 "더 쉽게 설명해 달라"는 재요청 턴이 반복되어 대화 시간과 토큰이 낭비된다.
3. **설계 완료 시점에 불어난 PR 크기를 다시 점검하는 단계가 없다:** 현재 작은 PR 기준(핵심 변경 파일 5~8개 또는 코드 300~400줄)은 `planning` 초반부에만 놓여 있다. 실제로는 설계 스킬(`gstack-plan-eng-review` 등)을 거치며 방어 로직·예외 처리·테스트가 구체화되어 설계가 끝난 시점에 PR 크기가 기준을 크게 넘어가는 일이 잦다(직전 `F186a` → `F186a1`·`F186a2` 분할 사례). 설계 완료 직후에 크기를 다시 재지 않으면 비대한 계획이 그대로 승인되어 구현·리뷰·QA 부담이 커진다.

### 1.2 대안 비교

| 대안 | 구성 | 장점 | 단점 | 채택 |
|---|---|---|---|---|
| **A. AI 자율 결정·사유 고지 후 즉시 진행(이의 시 개입) + `ops-skill-routing.md` 상세 소유 + `planning.md` 핵심 트리거·승인 전 재점검 신설** | `planning` 진입 직후 AI가 작업 특성을 보고 설계 스킬 사용 여부를 스스로 결정해 이유를 짧게 알리고 바로 진행한다. 상세 판정 표와 선택지 쉬운 설명 형식은 `ops-skill-routing.md`에 두고, `planning.md`에는 핵심 트리거와 승인 전 PR 크기 재점검 절을 둔다. | 단순 작업에서 추가 확인 턴이 생기지 않으면서도 복잡한 작업에 설계 스킬이 자동으로 적용된다. 단일 소유권과 절차 문서 글자 수 절감 원칙을 모두 지킨다. | `planning.md`가 소폭 늘어나 `ClaudeMdSplit.test.ts`의 `STEP_DOC_LIMIT`을 최소 폭으로 조정해야 한다. | **채택** |
| **B. 매 `planning` 진입마다 설계 스킬 선택을 묻고 사용자 응답을 기다리는 확인 게이트 추가** | `wf start` 직후 매번 "어떤 설계 스킬을 쓸까요?"를 묻고 사용자가 답한 뒤 설계를 시작한다. | 사용자가 매 슬라이스마다 스킬 선택을 명시적으로 통제한다. | 단순·명확한 슬라이스에서도 매번 확인 턴이 하나 더 생겨 작업 흐름이 끊기고, 사람 게이트를 늘리지 않는 워크플로 원칙과 맞지 않는다. | 기각 |
| **C. 새 규칙 전체를 `planning.md` 본문에 상세히 삽입** | 판정 표와 선택지 설명 4요소까지 모두 `planning.md`에 직접 적는다. | 매 전이 배달 때 추가 파일 열람 없이 모든 규칙이 한 번에 보인다. | `planning.md`가 1,500자 이상 불어나 모든 슬라이스의 전이 토큰 비용을 올리고 `ops-skill-routing.md`와 규칙이 이중화된다. | 기각 |
| **D. 문서 산문 검증 테스트 신규 추가** | 새 규칙 문구가 `planning.md`·`ops-skill-routing.md`에 들어 있는지 정규식으로 검사하는 테스트 파일을 추가한다. | 문구 누락을 기계적으로 감지한다. | `F183c-1`에서 정리한 금지 패턴(문서 산문 grep 테스트)에 정면 위반되며, 문장을 다듬을 때마다 거짓 실패를 유발한다. | 기각 |

### 1.3 성공 기준

1. [`planning.md`](../workflow/planning.md)에 ① 백로그 확인 직후 AI의 설계 스킬 자율 판단·사유 고지·즉시 진행(이의 시 사용자 개입) 절차, ② 의사결정 선택지 쉬운 설명 원칙 포인터, ③ 계획 문서 작성 완료 뒤 `기획승인` 전 PR 크기 재점검 절(기준 초과 시 승인 요청 보류 + 분할안 제시 + 분할 확정 시 핸드오프 절·`next-up.md` `§0`·관련 백로그 직접 동기화)이 명확히 반영된다.
2. [`ops-skill-routing.md`](../spec/ops-skill-routing.md)에 ① `planning` 설계 스킬 자율 판단 기준 표(내장 점검 직행 vs `gstack-plan-eng-review`·`superpowers:brainstorming`·`gstack-plan-design-review`·`gstack-office-hours`·`gstack-plan-ceo-review`·`gstack-autoplan`·`/grill-me`)와 Antigravity 환경 제약 처리(사용자 전용 슬래시 명령어 `/grill-me` 폴백 및 미로드 스킬 대응), ② 사용자 선택지 쉬운 설명 원칙(배경·동작/장단점/예시·추천안·외부 스킬 우선 적용), ③ Antigravity 활성 스킬 경로 현행화가 반영되고 기각된 대안 1건이 최하단에 기록된다.
3. [`ops-environment.md`](../spec/ops-environment.md) §2의 Antigravity 스킬 다이어트 안내가 `ops-skill-routing.md`와 어긋나지 않도록(자주 쓰는 설계 스킬을 활성 경로에 함께 유지할 수 있음) 현행화된다.
4. `planning.md`에서 중복 문구만 자연스럽게 통합하고 억지 압축 없이 새 절차를 명확히 적은 뒤, [`ClaudeMdSplit.test.ts`](../../../tests/workflow/ClaudeMdSplit.test.ts)의 `STEP_DOC_LIMIT`(현재 `13,575자`, 여유 `6자`)을 실측 합계 기준 여유를 두고 상향하며, `pnpm wf verify`(biome·타입·전체 테스트)·`pnpm wf check-links`·`pnpm wf check-docs`가 모두 통과한다.
5. [`docs-writing-style.md`](../spec/docs-writing-style.md)와 [`docs-references.md`](../spec/docs-references.md)의 규칙(표준 머리말 4요소, 본문 이력 서사 금지, 정본→세션 링크 금지, 앵커 정합성, 서술형 문체)을 위반하지 않는다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)) 확인:** `§0` 연속 후속 `F186a2`(`StorageAdapter`)가 P0 대기 상태이나, 사용자 결정으로 이번 워크플로 개선을 먼저 끝낸 뒤 `F186a2` 기획부터 새 규칙을 바로 적용한다.
- **보관 백로그 키워드 검색 확인:** [`backlog-implement.md`](../backlog-implement.md)의 `F119`(다이어트 2단계)·`F160`(문서 경로 하네스 강제)·`F163`(계획 문서 수정 후 재리뷰 강제)와 [`backlog-docs.md`](../backlog-docs.md)의 `F158`(장비별 메모리 규칙 레포 이관)은 이번 슬라이스 범위와 다른 주제이므로 닫지 않는다.
- **범위 밖 (비목표):**
  - `.claude/workflow.mjs` CLI 명령 추가나 훅 코드 수정(설계 스킬 호출과 PR 크기 재점검은 판단 영역이므로 기계 게이트를 신설하지 않는다)
  - `CLAUDE.md`·`GEMINI.md` 변경(`CLAUDE.md`는 이미 `ops-skill-routing.md`를 정본으로 가리키고 있고, `planning.md`가 전이 시 자동 배달되므로 불필요한 상시 토큰 증가를 피한다)
  - `game/**` 코드·에셋 변경 및 문서 산문 grep 테스트 신설
  - 로컬 작업트리에 남아 있는 무관한 `game/assets/prefabs/SpCrystal.prefab.meta` 변경은 이번 PR에 포함하지 않는다(사용자 확인 후 처리).

---

## 2. 변경 파일과 의존성 경계

| 파일 | 구분 | 역할 | `cc` 의존 |
|---|---|---|---|
| `docs/development/workflow/planning.md` | 수정 | 설계 스킬 자율 판단·고지·즉시 진행, 선택지 쉬운 설명 포인터, `기획승인` 전 PR 크기 재점검 절 신설 | — |
| `docs/development/spec/ops-skill-routing.md` | 수정 | `planning` 설계 스킬 자율 판단 기준 표·환경 폴백, 사용자 선택지 쉬운 설명 원칙, Antigravity 활성 스킬 경로 현행화, 기각된 대안 추가 | — |
| `docs/development/spec/ops-environment.md` | 수정 | §2 Antigravity 스킬 다이어트 안내에 설계 스킬 활성 유지 허용 반영 | — |
| `tests/workflow/ClaudeMdSplit.test.ts` | 수정 | 절차 문서 합계 상한(`STEP_DOC_LIMIT`)을 실측 합계 기준 최소 폭으로 조정 | — |
| `docs/development/sessions/2026-12-27-wf-planning-design-gate-plan.md` | 신설 | 이번 슬라이스의 계획·결정 경위·수동 확인 기록 | — |

**규칙 소유권 방향:**
```
docs/development/spec/ops-skill-routing.md  (설계 스킬 판정 표 · 선택지 쉬운 설명 원칙 소유)
        ▲                                      ▲
        │ (앵커 포인터 참조)                     │ (활성 경로 기준 정합)
docs/development/workflow/planning.md       docs/development/spec/ops-environment.md §2
        │
        ▼ (절차 문서 6개 글자 수 합계 검증)
tests/workflow/ClaudeMdSplit.test.ts (STEP_DOC_LIMIT)
```

---

## 3. 문서·모듈별 상세 구현 사양

### 3.1 `docs/development/workflow/planning.md` — 진입 설계 스킬 판정·선택지 원칙·승인 전 크기 재점검

> **쉬운 풀이:** `기획시작` 직후 AI가 설계 스킬을 쓸지 스스로 정해 이유를 알리고 바로 진행하며, 선택지를 물을 때는 쉽게 풀어 설명하고, 계획 문서를 다 쓴 뒤 `기획승인` 전에 PR 크기가 너무 커지지 않았는지 한 번 더 확인한다.

1. **`## 요구사항 검토와 작은 PR 분할` 절 재구성 → `## 설계 방식 결정과 요구사항 검토`:**
   - 기존 앞부분의 `- **작은 PR:**` 한 줄은 하단 신설 절과 중복되므로 기준 수치 언급을 최소화하고, 아래 순서로 구성한다.
   - **설계 스킬 자율 판단:** 백로그 확인 직후 작업의 불확실성·변경 범위·아키텍처/UI 위험도를 기준으로 설계 스킬 사용 여부(내장 점검 직행 vs `gstack-plan-eng-review`·`superpowers:brainstorming`·`gstack-plan-design-review` 등)를 AI가 스스로 결정한다. 선택한 방식과 1~2문장 이유를 먼저 알린 뒤 대기를 두지 않고 즉시 진행하며, 사용자가 다른 방식을 원할 때만 개입해 바꾼다. 상세 판정 기준과 미로드·사용자 전용(`/grill-me`) 폴백은 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)의 해당 절을 가리킨다.
   - **선택지 쉬운 설명:** 설계 스킬 내부 질문을 포함해 사용자에게 선택지를 제시할 때는 각 선택지가 하는 일·장단점·적합 상황·추천 이유를 쉬운 한국어로 풀어 쓴다(세부 형식은 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)의 해당 절을 가리킨다).
   - **설계 점검 1~4 및 독립 설계 리뷰·리뷰어 선택:** 기존 항목 1~4와 리뷰어 선택 규칙을 유지하되, 기존 괄호 안 `/grill-me` 중복 문구를 제거해 글자 수를 아낀다.
2. **`## 계획 문서 작성` 절 보강:**
   - 기존 파일 경로·쉬운 풀이·머리말 `정본:` 줄 규칙을 유지한다.
   - 계획 문서 본문에 설계 결과 기준 예상 변경 규모(핵심 변경 파일 수·예상 코드 줄 수)를 남기도록 연결한다.
3. **`## 설계 완료 후 PR 크기 재점검` 절 신설 (`## 나가는 게이트: approve-plan` 직전):**
   - 2차 요약 배달(`/^#{1,3} /`)에서도 재점검 단계가 누락되지 않도록 독립 `##` 제목으로 둔다.
   - 계획 문서 작성을 마친 뒤 `기획승인`을 요청하기 전에, 초기 예상이 아니라 **완성된 설계의 변경 파일 목록과 구현 사양 기준**으로 ① 핵심 변경 파일 수 ② 예상 프로덕션 코드 줄 수(테스트 별도 참고) ③ 섞인 관심사 수를 다시 잰다. 특히 설계 스킬을 실행했거나 방어 로직·예외 처리가 늘었으면 생략 없이 확인한다.
   - 프로젝트 작은 PR 기준(**관심사 1개 · 핵심 변경 파일 5~8개 · 코드 300~400줄**) 이내면 계획 문서에 측정 결과와 단일 유지 판정을 기록하고 `기획승인`을 요청한다.
   - 기준을 넘거나 관심사가 둘 이상 섞였으면 **`기획승인`을 바로 요청하지 않고**, 초과 수치와 함께 하위 슬라이스(`a`·`b`) 분할안과 단일 유지 예외안을 쉬운 선택지 설명 원칙대로 제시해 사용자 결정을 받은 뒤 계획 문서를 조정한다.
   - **분할 확정 시 이어받기 동기화:** 분할이 결정되면 ① 현재 계획 문서를 1차 슬라이스 범위로 줄이고 남은 조각의 범위·결정·인터페이스를 담은 핸드오프 절을 추가하며, ② [`next-up.md`](../next-up.md) `§0` 연속 후속 최상단에 남은 조각을 `대기` 상태(선행 슬라이스·핵심 맥락·핸드오프 링크)로 직접 등록하고, ③ 원본 항목이 `next-up.md` `§1`이나 보관 백로그(`backlog*.md`)에 있으면 분할 ID·범위를 함께 갱신해 다음 세션·슬라이스가 바로 이어받을 수 있게 한다(단일 위치 원칙은 [`backlog.md`](../backlog.md#사용법--운영-규칙)를 따른다).

### 3.2 `docs/development/spec/ops-skill-routing.md` — 설계 스킬 자율 판단 표와 선택지 쉬운 설명 정본

> **쉬운 풀이:** 어떤 작업에 어떤 설계 스킬을 자동으로 골라야 하는지, 질문할 때 선택지를 얼마나 쉽고 친절하게 설명해야 하는지에 대한 공식 기준표를 정본에 둔다.

1. **`## 스킬 다이어트와 조건부 호출` 절 보강 및 현행화:**
   - **Antigravity 전용 활성 경로와 명칭** 항목을 현행화한다: `gstack-cso`·`gstack-browse`·`gstack` 런타임 루트와 함께 `planning`에서 자주 쓰는 설계 스킬(`gstack-plan-eng-review`·`gstack-plan-design-review` 등)을 활성 경로에 유지할 수 있으며, 사용하지 않는 나머지 스킬만 `skills-disabled/`로 분리 보관한다.
   - 조건부 호출 문구에서 `/grill-me` 단독 예외처럼 보이던 표현을 아래 신설 절(`planning` 설계 스킬 자율 판단)로 통합 정리해 중복과 모순을 없앤다.
2. **`## planning 설계 스킬 자율 판단` 절 신설:**
   - **실행 흐름 (자율 결정 + 즉시 진행 + 이의 시 개입):** `planning` 백로그 확인 직후 AI가 작업 특성을 평가해 아래 표에서 1개 방식(내장 점검 직행 또는 설계 스킬 1종)을 결정하고, 결정과 1~2문장 이유를 먼저 알린 뒤 멈추지 않고 바로 진행한다. 사용자가 다른 방식을 지시할 때만 즉시 전환한다.
   - **작업 유형별 판정 표:**
     - **내장 설계 점검 직행(스킬 없음):** 요구사항·계약·변경 경로가 이미 명확한 소형 슬라이스, 단순 버그 수정, 정형 문서·규칙 갱신, 직전 분할에서 사양이 이미 잠긴 후속 슬라이스
     - **`/plan-eng-review` (Antigravity: `gstack-plan-eng-review`):** 여러 모듈에 걸친 코어 로직·데이터 계약·상태 머신·저장/복구/실패 경계·워크플로/인프라 도구 변경처럼 엣지 케이스와 아키텍처 허점 점검이 중요한 작업
     - **`superpowers:brainstorming`:** 요구사항이나 모듈 경계가 아직 덩어리 상태여서 대안 탐색과 기능 분해가 먼저 필요한 작업
     - **`/plan-design-review` 또는 `/design-consultation` (Antigravity: `gstack-plan-design-review`·`gstack-design-consultation`):** 신규 UI 화면·HUD·레이아웃·디자인 시스템 방향을 설계하는 작업
     - **`/office-hours` 또는 `/plan-ceo-review` (Antigravity: `gstack-office-hours`·`gstack-plan-ceo-review`):** 기능의 필요성·범위 확장/축소·제품 방향 자체가 모호한 큰 기획 작업
     - **`/autoplan` (Antigravity: `gstack-autoplan`):** 제품·디자인·엔지니어링 리뷰를 한꺼번에 거쳐야 하는 대형 이정표 설계(PR 비대화 위험이 크므로 설계 완료 후 PR 분할을 전제)
     - **`/grill-me`:** 요구사항 모호성이 큰데 짧은 집중 문답으로 쟁점을 좁힐 때(해결할 쟁점과 종료 조건 명시)
   - **환경 제약과 폴백:**
     - 현재 세션의 활성 스킬 목록에 없는 `gstack` 스킬이 적합해 보여도 억지로 우회하지 않고, "해당 스킬이 비활성 상태라 `planning.md` 내장 점검(또는 활성 대체 스킬 `superpowers:brainstorming`)으로 진행한다"고 알린 뒤 진행한다.
     - Antigravity에서 `/grill-me`는 사용자 전용 슬래시 명령어라 AI가 직접 호출할 수 없다. 이 경우 AI가 해결할 쟁점과 종료 조건을 밝히고 내장 집중 문답을 바로 시작하거나, 사용자가 직접 `/grill-me`를 실행하도록 안내한다.
3. **`## 사용자 선택지 쉬운 설명 원칙` 절 신설:**
   - **적용 범위:** `planning` 단계의 모든 의사결정 질문(설계 스킬 내부 질문, 아키텍처 대안, PR 분할안, 코드 리뷰어 선택 등).
   - **필수 4요소:**
     1. **결정 배경(1~2문장):** 전문 용어 없이 이 선택이 게임·작업 흐름에서 무엇을 바꾸는지 먼저 말한다.
     2. **선택지별 쉬운 풀이:** 각 선택지마다 **① 실제로 하는 일(식별자·전문 용어는 일상어로 풀거나 괄호 설명 병기) ② 장점과 단점(시간·복잡도·위험·제약) ③ 어떤 상황에 맞는지 짧은 상황 예시(필요 시)**를 적는다.
     3. **추천안과 근거:** 어떤 선택을 추천하는지와 그 이유를 한 문장으로 밝힌다.
     4. **외부 스킬 우선 적용:** `gstack-*`나 `superpowers:*` 스킬이 축약된 선택지 형식을 지시하더라도, 사용자에게 묻는 모든 선택지는 이 원칙을 우선 적용한다.
4. **`## 기각된 대안` 절 보강:**
   - `- **매 planning 진입마다 설계 스킬 선택을 묻고 대기하는 게이트 도입** (2026-12-27) — 단순 작업에서도 확인 턴을 늘려 흐름을 끊으므로, AI 자율 결정 후 사유 고지·즉시 진행(이의 시 사용자 개입) 채택`

### 3.3 `docs/development/spec/ops-environment.md` §2 — Antigravity 스킬 다이어트 안내 정합

> **쉬운 풀이:** 새 장비 설정 문서에서도 `gstack-cso`·`gstack-browse`뿐 아니라 기획 시 자주 쓰는 설계 스킬을 함께 활성 상태로 둘 수 있게 설명을 맞춘다.

- §2 「Antigravity(Gemini) 호스트 설치 및 스킬 다이어트」의 마지막 글머리표를 수정해, `gstack-cso`·`gstack-browse`·`gstack` 루트와 `planning`에서 자주 쓰는 설계 스킬(`gstack-plan-eng-review`·`gstack-plan-design-review` 등)을 활성 경로에 남기고 나머지 미사용 스킬만 `skills-disabled/`로 분리 보관한다고 적으며, 상세 기준은 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)를 가리킨다.

### 3.4 `tests/workflow/ClaudeMdSplit.test.ts` — `STEP_DOC_LIMIT` 현실화 상향

> **쉬운 풀이:** 매 단계 전이 시 읽는 절차 문서 6개의 글자 수 합계 상한이 현재 6자밖에 남지 않아, 억지로 문장을 깎아 트리거가 흐려지는 일을 막기 위해 실측 합계에 맞춰 한계값을 현실적으로 올린다.

- 현재 6개 절차 문서 합계는 `13,569자`이고 상한(`STEP_DOC_LIMIT`)은 `13,575자`로 여유가 `6자`뿐이다. 그러나 실제로는 한 번에 1단계 문서만 배달되며(평균 41줄·2,262자, 최장 `verification.md` 55줄·3,349자), Anthropic Skills·`CLAUDE.md` 가이드(단일 `CLAUDE.md` 200줄 이하, 단일 `SKILL.md` 500줄 이하) 및 지시 준수율 연구 기준에서 매우 가벼운 구간이다.
- 반대로 6자 여유에 맞추려고 `planning.md`를 억지로 압축하면 호출 조건(트리거)과 인과가 흐려져 AI가 설계 스킬을 누락하는(under-triggering) 역효과가 생긴다.
- 따라서 상세 판정 표와 선택지 설명 형식은 `ops-skill-routing.md`로 분리하고 `planning.md`의 중복 문구만 자연스럽게 통합하되, 매 `planning` 진입 시 반드시 따라야 할 핵심 절차는 명확히 작성한 뒤 실측 합계에 최소 여유를 더해 `STEP_DOC_LIMIT`을 **`14_900`**으로 상향했다.
  - **실측 결과 (2026-12-27):** `planning.md` `3,622자` · `qa-setup.md` `2,223자` · `implementation.md` `1,152자` · `verification.md` `3,349자` · `user-verification.md` `2,522자` · `pr-ready.md` `1,950자` → 합계 **`14,818자`** (상한 `14,900자` 대비 여유 `82자`, 기존 `13,575자`에서 `+1,325자`).

---

## 4. 설계 완료 후 PR 크기 재점검 (자체 적용)

이번 슬라이스에도 신설 규칙을 바로 적용해 설계 완료 시점의 변경 규모를 점검한다.

- **예상 핵심 변경 파일:** `4개` (`planning.md` · `ops-skill-routing.md` · `ops-environment.md` · `ClaudeMdSplit.test.ts` 상수 1줄, + 계획 문서 1개 = 총 5개)
- **예상 프로덕션 코드 변경:** `0줄` (`game/**`·`.claude/**` 변경 없음, 테스트 상수 1줄만 조정)
- **관심사 수:** `1개` (`planning` 단계의 설계 스킬 자율 판단·쉬운 선택지·승인 전 크기 재점검 절차 정비)
- **판정:** 기준(핵심 변경 파일 5~8개 · 코드 300~400줄 · 관심사 1개) 이내 → **단일 PR 유지**.

---

## 5. 검증 및 수동 확인 목록 (`skip-qa`·`skip-test` 대상)

이번 슬라이스는 `game/**` 코드·에셋 변경이 없고 신규 순수 로직이 없으며, 문서 산문 grep 테스트는 금지 패턴(`code-conventions.md`)이므로 `qa-setup`에서 `skip-test`와 `skip-qa`를 사용한다.

### 자동 검증

- `pnpm wf verify` — biome, typecheck, 전체 vitest 통과(`ClaudeMdSplit.test.ts`, `DocLinks.test.ts`, `DocsReferences.test.ts`, `CanonDoc.test.ts`, `DocsHygiene.test.ts` 포함)
- `pnpm wf check-links` — 신규 앵커 링크(`planning.md` → `ops-skill-routing.md`, `ops-environment.md` → `ops-skill-routing.md`) 포함 깨진 링크·앵커 0건
- `pnpm wf check-docs` — 절차 문서 누락·잉여 0건

### 수동 확인 (`user-verification` 체크리스트)

- [ ] `node .claude/workflow.mjs steps planning` 출력에서 새 3가지 절차(설계 스킬 자율 판단·선택지 쉬운 설명 포인터·설계 완료 후 PR 크기 재점검)가 순서대로 명확히 읽히는지 확인
- [ ] `planning.md` 2차 요약 배달 대상(`##` 제목 목록)에 `## 설계 방식 결정과 요구사항 검토`와 `## 설계 완료 후 PR 크기 재점검`이 모두 포함되는지 확인
- [ ] [`ops-skill-routing.md`](../spec/ops-skill-routing.md)와 [`ops-environment.md`](../spec/ops-environment.md) §2의 Antigravity 스킬 활성 경로 설명이 서로 모순되지 않는지 확인
- [ ] 수정한 정본 3개에 이력 서사·정본→세션 링크·표준 머리말 4요소 위반이 없는지 확인
- [ ] 로컬 작업트리의 무관한 `game/assets/prefabs/SpCrystal.prefab.meta` 변경이 이번 브랜치 커밋에 섞이지 않았는지 확인
