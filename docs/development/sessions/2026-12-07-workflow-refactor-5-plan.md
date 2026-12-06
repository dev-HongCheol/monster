# 워크플로 문서 리팩터 5a — 전반부 절차 문서 3종 문체 정리·중립화·신규 운영 규칙 반영

- **작성:** 2026-12-07 (독립 설계 리뷰 1차 개정 반영)
- **브랜치:** `feat/workflow-refactor-5`
- **이름:** 브랜치와 파일명의 `workflow-refactor-5`는 5a를 가리킨다
- **상태:** 계획 검토 중
- **확정 리뷰어:** `gemini` (독립 서브에이전트 — 사용자 선택 반영, `pnpm wf set-reviewer gemini` 기록 완료)
- **정본:** [`workflow/planning.md`](../workflow/planning.md) · [`workflow/qa-setup.md`](../workflow/qa-setup.md) · [`workflow/implementation.md`](../workflow/implementation.md) — 전반부 절차 문서 3종의 문체·어순을 다듬고 도구 중립화·작은 PR 분할·컨텍스트 35% 관리·리뷰어 선택·스킬 다이어트 규율·`F149` 쉬운 풀이 형식을 반영하며 글자 수를 줄인다
- **백로그:** `F149`(계획 문서 구현 절 쉬운 풀이 형식)를 닫고, `F121`의 배달 절차 문서 합계 실측과 `F160` 출처 칸을 갱신한다
- **고치는 파일 (구현 단계 기준 5개 + 이 계획 문서, 상태 파일 `.claude/workflow-state.json` 제외):** `docs/development/workflow/planning.md` · `docs/development/workflow/qa-setup.md` · `docs/development/workflow/implementation.md` · `docs/development/backlog-docs.md` · `docs/development/backlog-implement.md` · `docs/development/sessions/2026-12-07-workflow-refactor-5-plan.md`(이 문서). 검증 단계에서 `docs/qa/workflow-refactor-5-review-issues.md`(새로 만듦), `pr-ready` 단계에서 `docs/development/backlog-docs.md`(`F149` 행 제거) · `docs/development/backlog-implement-archive.md`(`F149` 아카이브 이동) · 이 계획 문서(상태 `완료`)를 갱신한다.

---

## 1. 목표와 배경

직전 4단계([`2026-12-06-workflow-refactor-4-plan.md`](2026-12-06-workflow-refactor-4-plan.md) §5)가 5단계에 넘긴 과제는 네 가지다.

1. **절차 문서 문체·어순 정리:** `docs-writing-style.md` 기준에 어긋나는 굳은 말투(「든다」 등), 영어 용어 혼용(「스킵」·「스코프」·「세팅」·「import한다」), 장황한 반복 설명을 자연스러운 한국어로 정리한다.
2. **도구 중립화와 신규 운영 규칙 반영:** `planning.md`의 대형 기획 스킬(`/office-hours`·`/autoplan`) 호출 의무와 `qa-setup.md`의 `superpowers:executing-plans`/`test-driven-development` 호출 의무를 걷어 Claude·Antigravity 공존 기준에 맞춘다. 대신 작은 PR 분할, 컨텍스트 35% 유지 및 단계 전환 새 세션 권장, `planning` 말미 리뷰어 선택(`pnpm wf set-reviewer`), 스킬 다이어트 핵심 규율(설계 점검·RED 품질·승인 범위 준수·조건부 디버깅), `F149`(구현 절 쉬운 풀이 형식)를 절차 문서에 직접 내장한다.
3. **인과·규칙을 잃지 않는 글자 수 감축 (`F121` 진척):** 현재 배달 절차 문서 6개의 합계는 13,458자(상한 13,575자)다. 이번 5a에서 신규 운영 규칙 5종을 추가하면서도 원문의 핵심 인과·실패 증상·금지 규칙을 하나도 빠뜨리지 않은 채 전반부 3개(현재 5,524자)를 **5,105자(-419자)**로 줄여 전체 합계를 **13,039자**(여유 536자)로 낮춘다. `F121`의 10,000자 목표는 신규 운영 규칙이 더해지기 전(2026-10-06) 기준이므로, 후속 5b가 후반부 3종에서도 규칙·인과 손실 없이 감축한 뒤 최종 합계에 맞춰 목표치와 상한(`STEP_DOC_LIMIT`) 조정 여부를 사용자와 확정한다.
4. **작은 PR 분할 준수 (`5a`/`5b`):** 절차 문서 7개를 한 번에 전면 개편하면 사람이 문장 대조표로 검토할 양이 과도해진다. 4단계 §5 권장과 사용자 결정(2026-12-07)에 따라 전반부 3개(`5a`: `planning`·`qa-setup`·`implementation`)와 후반부 3개 + `README.md`(`5b`: `verification`·`user-verification`·`pr-ready`·`README`)로 분할한다.

### 성공 기준

- `planning.md`·`qa-setup.md`·`implementation.md`에서 굳은 말투(「든다」·「선언한다」·「표시를 남긴다」), 대형 기획 스킬·`superpowers:TDD` 상시 호출 의무, 영어 조사 결합 표현이 제거된다.
- `planning.md`에 작은 PR 분할 기준, 설계 점검 체크리스트, 독립 설계 리뷰, 리뷰어 선택(`pnpm wf set-reviewer`), `F149` 쉬운 풀이 자리와 형식(구현 상세 유지 전제 포함), 컨텍스트 35% 전환 및 `approve-plan` 직후 새 세션 권장이 반영된다.
- `qa-setup.md`에 RED 테스트 품질 규율(의도한 원인 실패·과도한 모의 객체 금지·`--reporter=dot`)이 반영되고 기존 에디터 조립 레시피·미확정 태그·생략 규칙(작성 시 2개 섹션 제외 vs `skip-qa` 생략 구분 및 `game/**` 변경 시 생략 금지)이 손실 없이 유지된다.
- `implementation.md`에 승인 범위 준수·테스트 단언 약화 금지·조건부 `systematic-debugging`·컨텍스트 35% 전환·`start-verification` 직후 새 세션 권장이 반영되고, [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1 계약(구현 중 `.meta` 미생성 + 링크)과 vitest/tsc 경로 기반 모듈 불러오기 사실관계가 유지된다.
- 기존 테스트 고정 문구(`DocsReferences.test.ts`의 `- **정본:**` · `없음 — <사유>` · `DocsReferences.test.ts`)와 `## 나가는 게이트:` 제목 계약이 모두 유지된다.
- 배달 절차 문서 6개 합계가 13,458자에서 **13,039자**(-419자, 상한 13,575자 대비 여유 536자)로 줄어든다.
- `pnpm wf check-docs`, `pnpm wf check-links`, `pnpm wf verify`(biome·타입·전체 테스트)가 모두 통과한다.

### 백로그 3종 확인 결과

- `docs/development/backlog.md` (게임): 이번 슬라이스와 겹치는 항목 없음.
- `docs/development/backlog-implement.md` (코드): `F160` 출처 칸의 마지막 링크를 4단계 계획 §5에서 이 문서 §5로 갱신한다. `main` 워킹트리에 남아 있던 미커밋 `F164` 1줄 추가분은 사용자 결정에 따라 이번 PR에서 제외하고 `git stash`(`backlog-F164-pending`)에 별도 보관했다. `F129`·`F159`·`F161`·`F163`은 별도 슬라이스 범위라 열어 둔다.
- `docs/development/backlog-docs.md` (문서):
  - **`F149` (높음) — 이 슬라이스가 닫는 백로그 항목.** `planning.md` 「계획 문서 작성」 절에 구현 상세를 유지한 채 각 함수·모듈 묶음 제목 바로 아래(상세 앞)에 `> **쉬운 풀이:** ...`를 두는 형식과 자리를 반영한다. 완료 아카이브(`backlog-implement-archive.md`) 이동은 `pr-ready` 단계에서 수행한다.
  - **`F121` (중) — 중간 실측 갱신.** 배달 절차 문서 6개 합계 문장의 날짜와 숫자를 `2026-12-07`, `13,039자`로 고쳐 쓴다.
  - `F116`(정본 이력 서사 제거 — `workflow/*.md` 전체 반영 여부는 `5b` 마감 시 함께 정리) · `F162`(`wf canon` 템플릿 문구) · `F71`·`F75`·`F96`·`F117`·`F158`은 범위 밖이라 열어 둔다.

---

## 2. 대안 비교와 핵심 결정

### 2.1 분할 방식 — 전반부/후반부 2분할 (`5a`/`5b`) 채택

- **기각안 A (단일 PR 전체 통합):** 절차 문서 7개를 한 번에 전면 재작성하면 변경 문장이 수십 개로 커져 사용자 검토 부담이 과도해지고 작은 PR 원칙에 어긋난다.
- **기각안 B (관심사 분할 — 문체 먼저, 신규 규칙·감축 나중):** 같은 문서를 5a와 5b에서 두 번 고치게 되어 검토 피로와 글자 수 재조정 비용이 두 배로 늘어난다.
- **채택안 (전반부 3종 `5a` + 후반부 3종·`README.md` `5b`):** 각 문서를 한 번만 손대면서 PR당 절차 문서를 3~4개로 제한한다.

### 2.2 열린 결정 확정 (3a·4단계 §5 승계)

- **문체 수정 대상에 `qa-setup.md`·`implementation.md`·`workflow/README.md` 첫 문단 포함:** 세 문서 모두 도구 편향·굳은 말투·중복 설명이 있으므로 모두 5단계에 포함한다(`qa-setup.md`·`implementation.md`는 이번 `5a`, `README.md`는 `5b`).

### 2.3 스킬 다이어트 핵심 규율 분산 배치 경계

- `planning.md` (`5a`): 문제·성공 기준·비목표·대안 비교, 기존 코드·공식 문서 확인, 변경 범위·데이터 흐름·소유권·불변조건·경계/실패/재진입/동시성, 게임 코드(수명주기·해제·풀·프레임률/할당·씬/프리팹/`.meta`/UUID·데이터 호환)·보안 경계 점검, 독립 설계 리뷰.
- `qa-setup.md` (`5a`): RED 테스트 품질 규율(요구사항 동작 검증·의도한 원인 실패·과도한 모의 객체/구현 복사 단언 금지·`--reporter=dot`).
- `implementation.md` (`5a`): 승인 범위 준수·테스트 단언 약화/우회 및 무관한 코드 정리 금지·조건부 `superpowers:systematic-debugging`.
- `verification.md` (`5b`로 넘김): 최신 변경본 실행 증거 확인·미검증 항목·잔여 위험·롤백 방법 기록·증거 없는 완료 보고 금지(독립 리뷰 반론 기준은 4단계 `templates/code-reviewer.md`에 이미 반영됨).

### 2.4 컨텍스트 35% 및 새 세션 전환 시점 배치

- 작업 중 컨텍스트 35% 중단·전환 규칙을 `planning.md`와 `implementation.md`의 나가는 게이트 절에 각각 두고, `approve-plan` 직후와 `start-verification` 직후 새 세션 진입을 권장한다.
- 새 세션 전환 뒤 `qa-setup`·`verification` 등 훅이 없는 환경(Claude Code)에서도 전역으로 유지되도록 `CLAUDE.md` 영구 반영(작은 PR 분할 + 컨텍스트 35%)을 §5의 6단계 조건에 함께 넘긴다.

### 2.5 `planning.md`의 `- **정본:**` 예시 표기 — 독립 코드 펜스 유지

- `planning.md` 정본에서는 독자의 가독성과 복사 편의를 위해 `- **정본:**` 예시를 독립 코드 펜스(3백틱) 그대로 유지한다.
- `tests/helpers/LinkCheck.ts`의 `blankFences`는 백틱 개수(3개 vs 4개)를 구분하지 않고 펜스 줄마다 상태를 단순 토글한다. 그래서 이 계획 문서 §3.1에 `planning.md` 전문을 단일 펜스 안에 중첩해 실으면 안쪽 펜스 뒤의 본문과 펜스 안팎이 뒤바뀌어 링크 검사 사각지대와 가짜 앵커 수집이 생긴다. 이를 피하기 위해 계획 문서 §3.1에서는 예시 코드 블록 앞뒤로 코드 펜스를 분리해 싣는다.

---

## 3. 변경 파일별 구체 문구

### 3.1 `docs/development/workflow/planning.md` (`1,717자 → 1,939자`, `+222자`)

> **쉬운 풀이:** 기획 단계에서 AI가 대형 기획 스킬을 매번 켜는 대신, 작은 PR로 쪼개고 핵심 설계 위험만 점검하며, 함수 묶음마다 사람이 읽기 쉬운 설명(`쉬운 풀이`)을 붙이고 리뷰어 선택과 컨텍스트 35% 전환까지 한 번에 챙기도록 안내를 바꾼다.

실제 `planning.md` 파일은 아래 3개 블록을 빈 줄 하나로 이어 붙인 전문이다(가운데 예시 줄은 실제 파일에서도 2칸 들여쓰기한 독립 3백틱 코드 펜스로 감싼다).

```md
# planning — 계획

## 브랜치와 상태 초기화

`pnpm wf start <feature>`가 로컬 `main`에서 `feat/<feature>` 브랜치를 만들고 상태를 초기화한다. 시작 전에 `main`이 `origin/main`과 같은지 확인한다(뒤처지면 최근 머지된 변경·인프라가 빠진 채 분기된다). 계획 문서에는 `브랜치: feat/<feature>`로 확정해 적는다. 이 문서를 다시 볼 때는 `pnpm wf steps planning`을 쓰며 `start`를 다시 실행하지 않는다.

## 백로그 확인 (필수)

`docs/development/backlog.md`(게임)·`backlog-implement.md`(코드)·`backlog-docs.md`(문서)를 모두 열어 관련 항목을 고르고, 닫는 항목을 계획 문서에 ID와 함께 적는다. 아카이브 두 파일은 열지 않는다.

## 요구사항 검토와 작은 PR 분할

- **작은 PR:** PR 하나에 관심사 하나만 담고, 핵심 변경 파일 5~8개 또는 코드 변경 300~400줄을 넘으면 `a`·`b` 하위 슬라이스로 나눈다.
- **설계 점검:** 이번 변경에 걸리는 항목만 확인한다(불확실할 때만 `/grill-me`를 종료 조건과 함께 선택 호출).
  1. 문제·성공 기준·범위 밖(비목표)을 적고, 미구현·재사용·최소 변경을 포함한 대안을 비교한다.
  2. 기존 코드·결정 기록을 확인하고 불확실한 엔진 API는 공식 문서(Cocos는 Context7)로 검증한다.
  3. 변경 파일·의존성, 데이터 흐름·상태 소유권·불변조건, 정상·경계·실패·재진입·동시 실행 시나리오를 검토한다.
  4. 게임 코드는 수명주기·이벤트/타이머 해제·풀 재사용·프레임률/할당·씬/프리팹/`.meta`/UUID·데이터 호환을, 외부 입력·저장·네트워크·자동화는 보안·신뢰 경계를 본다.
- **독립 설계 리뷰와 리뷰어 선택:** 변경이 크면 별도 읽기 전용 리뷰로 설계 가정의 허점과 누락을 점검한다. 말미에 코드 리뷰어(`gpt`·`gemini`)를 제안하고 사용자 선택을 계획 문서와 `pnpm wf set-reviewer`에 기록한다([`ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)).

## 계획 문서 작성

`docs/development/sessions/<YYYY-MM-DD>-<feature>-plan.md`에 저장한다. 파일명에 `wf start`에 쓴 슬러그가 들어가야 아래 게이트가 문서를 찾는다.

- **쉬운 풀이:** 구현 절의 상세 사양(함수 이름·인자·규칙)은 그대로 두되, 각 함수·모듈 묶음 제목 바로 아래(상세 앞)에 `> **쉬운 풀이:** ...` 인용 1~2문장으로 화면·게임·작업 흐름에서 무엇이 달라지는지 쉬운 말로 적는다.
- **머리말 `정본:` 줄 (필수):** 첫 `---` 앞에 현재 명세가 반영되는 정본 링크를 단다.
```

  ```
  - **정본:** [`spec/<파일명>.md`](../spec/<파일명>.md) — 이 슬라이스가 무엇을 바꾸나
  ```

```md
  바꾼 명세가 없으면 `- **정본:** 없음 — <사유>`로 적는다([`docs-references.md`](../spec/docs-references.md) §7). `DocsReferences.test.ts`가 이를 검사하므로 빠뜨리면 세 단계 뒤 `start-verification` 통합 검사에서 막힌다.

## 나가는 게이트: `approve-plan`

컨텍스트가 35%에 닿으면 새 작업을 멈추고 커밋 뒤 `/compact`나 새 세션으로 전환한다.

사용자가 **`계획 승인`**을 입력하면 `pnpm wf approve-plan`을 실행한다. 계획 문서가 없으면 차단되므로 문서를 먼저 쓴 뒤 다시 승인받는다. 승인 직후 새 세션으로 `qa-setup` 진입을 권장한다.
```

### 3.2 `docs/development/workflow/qa-setup.md` (`2,724자 → 2,103자`, `-621자`)

> **쉬운 풀이:** QA·테스트 준비 단계에서 외부 TDD 스킬 호출 의무를 빼고, 대신 실패하는 테스트가 진짜 의도한 이유로 실패하는지 확인하는 품질 기준을 넣으며, 에디터 조립 규칙과 생략 조건을 빠짐없이 지킨 채 중복 설명을 걷어낸다.

```md
# qa-setup — QA 문서와 실패하는 테스트

이 단계의 산출물은 둘이다.

- `docs/qa/<feature>-test.md` — 에디터 설정·인게임 테스트 문서
- `tests/<영역>/<Feature>.test.ts` — 실패하는(RED) 테스트. 영역은 `logic`·`workflow`·`docs` 중 고르고 파일명은 슬러그의 PascalCase로 맞춰야 아래 게이트가 찾는다.

**RED 품질 규율:** 테스트는 요구사항 동작을 검증하고, RED는 미구현 등 의도한 원인으로 실패해야 한다(경로·문법·모듈 불러오기 오류 제외). 과도한 모의 객체(mock)·구현 복사 단언을 피하며 단일 실행은 `--reporter=dot`을 쓴다.

## 테스트 생략 조건

전부 Cocos 의존이라 순수 로직이 없으면 테스트를 생략하고 `pnpm wf skip-test "<사유>"`로 기록한다(AI 단독 판단).

## QA 문서 필수 섹션

| 섹션 | 내용 |
|---|---|
| Impact Map | 변경 파일별 확인 범위 |
| 씬/프리팹 변경 사항 | 추가·수정 노드 (타입·Position·Size·컴포넌트) |
| 에디터 연결 체크리스트 | `@property` ↔ 노드 매핑 (`✅`/`❌`) |
| 수동 테스트 체크리스트 | `[ ]` 항목 (코드 검증 불가 인게임 동작만) |

`game/**` 변경이 없으면 QA 문서를 쓸 때 씬/프리팹·에디터 연결을 빼거나, `pnpm wf skip-qa "<사유>"`로 QA 문서 자체를 생략하고 수동 확인은 계획 문서에 적는다. `game/**`를 건드리면 생략하지 않으며, 나중에 `game/**`를 바꾸면 생략이 무효가 되어 검증 단계 `pass`가 QA 문서를 요구한다.

## 슬라이스마다 새 문서를 만든다

QA 문서는 해당 슬라이스의 시점 기록이므로 다른 슬라이스의 QA 문서는 낡은 항목이 있어도 고치지 않고(완료 기록이 사라진다) 베끼지도 않는다. `main.scene`과 현재 코드를 기준으로 이번 변경과 확인 항목만 적고, 파일명과 상단 브랜치 표기는 이 슬라이스 하나를 가리킨다.

## 에디터 조립 레시피 (프리팹·노드를 새로 만들 때)

이 문서만 보고 에셋을 만들 수 있도록 `docs/qa/walking-skeleton-test.md` 수준으로 적는다(계약 표만으로는 부족하다).

- **계층과 순서:** 계층 트리(부모→자식)와 번호 붙은 제작 순서(`Create → 2D Object → X`, 컴포넌트, Content Size·Anchor·Align·Font Size·Layout 옵션, 프리팹화, `@property` 연결)를 모두 적는다.
- **실제 수치:** Position·Size·Widget 앵커 거리는 씬 좌표계 실제 수치로 적고(HUD는 Widget 모서리 앵커·1280×720 기준) 의존하는 계층 순서도 적는다. 수치를 사용자에게 떠넘기지 않는다.
- **씬 확인과 공식 문서:** 부모·레이어·형제 순서는 다른 슬라이스 계획에서 추정하지 말고 `main.scene`을 읽어 확정한다. Layout·Widget 등 Cocos 동작은 Context7 공식 문서 확인 뒤 적는다(예: GRID 레이아웃은 고정 크기 박스 안에 자식을 채우므로 런타임 추가 노드에 Content Size를 직접 지정해야 에디터에서 보인다).
- **충돌 확인:** 계획·코드·목업(`docs/design/mockups/*.html`)이 어긋나면 사용자에게 확인해 날짜·근거로 남긴다. 코드가 형태를 강제하지 않으면 문서에서 확정한다.

체크리스트는 에디터를 열지 않아도 할 일을 알 만큼 구체적으로 적는다.

## 미확정 값에는 태그를 단다

구현 전 미확정 제목·값은 `(잠정 …)`, 미정 이름은 `(가칭 …)`으로 표시하고, 구현 뒤 실제 컴포넌트에 맞춰 `(확정)`으로 바꾼다. 태그가 남으면 검증 단계의 `pass`가 다음 단계로 넘기지 않는다.

## 나가는 게이트: `ready-impl`

`pnpm wf ready-impl`이 QA 문서(또는 유효한 생략), 테스트 파일(또는 생략 사유), 테스트의 실제 실패(RED)를 확인한다. 테스트가 이미 통과하거나 실행 자체가 실패하면 전이가 막힌다. 게이트를 통과하면 코드 편집이 열린다.
```

### 3.3 `docs/development/workflow/implementation.md` (`1,083자 → 1,063자`, `-20자`)

> **쉬운 풀이:** 구현 단계에서 승인된 파일만 고치고 테스트를 약화·우회하지 않도록 규율을 못 박고, 원인 모를 실패가 반복될 때만 체계적 디버깅 절차를 쓰도록 정리하며, 컨텍스트 35% 전환과 새 세션 진입 권장을 함께 담는다.

```md
# implementation — 구현

코드 편집이 열려 있는 두 단계 중 하나다. RED 테스트를 GREEN으로 만든 뒤 정리한다.

## 코드를 쓰기 전에

[`code-conventions.md`](../spec/code-conventions.md)로 규약·주석 기준을 확인한다. Cocos 코드는 Context7 공식 문서를 먼저 조회한 뒤 작성한다.

## GREEN → REFACTOR

- **승인 범위 준수:** 승인된 계획 범위의 파일만 고친다. 테스트 단언을 약화·우회하거나 무관한 코드를 함께 정리하지 않는다.
- **단계 분리:** 가장 단순한 코드로 통과시킨 뒤(GREEN) 중복·이름·헬퍼를 정리한다(REFACTOR). 정리 중에는 동작을 더하지 않는다.
- **장애 대응:** 원인 모를 실패가 반복되면 `superpowers:systematic-debugging` 절차로 원인부터 규명한다.

## 슬라이스 밖 항목이 보이면

구현·테스트 중 발견한 후속·밸런싱·구조 정리 항목은 지금 고치지 않고 `docs/development/backlog.md`(게임)·`backlog-implement.md`(코드)·`backlog-docs.md`(문서)에 한두 문장 요약과 출처 링크만 남긴다.

## 신규 자산의 `.meta`

새로 만든 `.ts`·`.json`을 포함한 모든 자산의 `.meta`를 직접 만들지 않는다(이유는 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md)). 테스트와 타입 검사는 `.meta` 없이도 동작한다(vitest와 tsc는 UUID가 아니라 파일 경로로 모듈을 불러온다).

## 나가는 게이트: `start-verification`

컨텍스트가 35%에 닿으면 새 작업을 멈추고 커밋 뒤 `/compact`나 새 세션으로 전환한다.

`pnpm wf start-verification`이 통합 검사(biome·타입·전체 테스트)를 실행해 모두 통과할 때만 검증으로 넘어간다. 따로 `pnpm test`를 돌릴 필요는 없으며, 통과 직후 새 세션으로 `verification` 진입을 권장한다.
```

### 3.4 백로그 갱신

> **쉬운 풀이:** 배달 문서 글자 수 실측과 리팩터 인수인계 링크를 최신 상태로 맞추고, 머지 직전(`pr-ready`)에 닫힌 `F149` 항목을 아카이브로 옮긴다.

- **`docs/development/backlog-docs.md` (`F121` 행):** 구현 직후 §6 명령으로 배달 절차 문서 6개의 글자 수 합계를 다시 재어, 기존의 `2026-12-07 실측으로는 파일 내용 합계가 13,458자다(...)` 문장의 숫자를 새 실측값(`13,039자`)으로 고쳐 쓴다(문장을 덧붙이지 않는다).
- **`docs/development/backlog-implement.md` (`F160` 행 출처 칸):** 마지막 링크를 `2026-12-06-workflow-refactor-4-plan.md §5`에서 이 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 남긴다).
- **`pr-ready` 단계 (`F149` 완료 처리):** `backlog-docs.md`에서 `F149` 행을 빼고 `backlog-implement-archive.md`에 완료 한 줄을 옮긴다. 아카이브 출처에는 `sessions/2026-12-07-workflow-refactor-5-plan.md`를 함께 남긴다.

---

## 4. 범위 밖 (받지 않는 것)

- **후반부 절차 문서 4종 (`verification.md`·`user-verification.md`·`pr-ready.md`·`README.md`) 및 `ops-skill-routing.md` 동기화:** 이번 `5a`는 전반부 3종만 수정하며, 후반부 4종 정리와 `ops-skill-routing.md` 32·69행 동기화(공존 전체 기준의 대형 기획 스킬·TDD·verification-before-completion 상시 호출 의무 제거)는 다음 `5b`(`workflow-refactor-5b`)가 맡는다.
- **`CLAUDE.md`·`GEMINI.md`·훅·테스트 코드 변경:** `CLAUDE.md` 정리는 6·7단계 범위이며, 이번 슬라이스는 문서 전용으로 기존 회귀망(`ClaudeMdSplit.test.ts`·`DocsReferences.test.ts`·`DocLinks.test.ts`)으로 검증한다(`skip-test`·`skip-qa`).
- **`F162`(`wf canon` 템플릿 문구) · `F163`(`planning` 재리뷰 지문 강제) · `F164`(`pr-ready` 머지 이중 확인):** 별도 슬라이스 범위이므로 열어 둔다(`F164` 미커밋 추가분은 `git stash` `backlog-F164-pending`에 별도 보관).
- **`STEP_DOC_LIMIT` 상한 하향 및 `F121` 10,000자 목표 조정:** 5b에서 후반부 3종을 감축한 뒤 최종 합계를 보고 결정한다.

---

## 5. 다음 단계에 넘기는 조건

- **모든 단계 (3a·3b·4단계 §5 승계):**
  - 남은 리팩터 단계(`5b`~7단계)는 문서만 바꾸더라도 `pnpm wf`로 진행한다(계획 승인·통합 검사·독립 코드 리뷰·PR 승인).
  - 리팩터 동안은 `pr-ready.md` §3의 `gbrain` 색인 갱신을 건너뛰고, 마지막 7단계의 `pr-ready`에서만 일괄 갱신한다. 그동안 새·수정 문서는 Grep으로 확인한다.
  - 각 단계는 구현 단계에서 `backlog-implement.md` `F160` 출처 칸의 마지막 링크(앞 단계 계획 §5)를 자기 계획 문서 §5로 바꾸고, 3a 계획 §2·§5 링크는 남긴다. 자기 §5에는 아직 유효한 조건을 이어받는다.
  - `workflow/README.md`에는 새 규칙 본문을 더하지 않고 목록과 포인터만 더한다(`gbrain`이 `README.md`를 색인에서 빼기 때문이다, `F85`).
- **`5b` (`workflow-refactor-5b`, 브랜치명 충돌 방지 주의):**
  - `pnpm wf start workflow-refactor-5b`로 시작한다(`workflow-refactor-5`를 재사용하면 `approve-plan`이 이 계획 문서를 잡아 5b 계획 없이 통과한다).
  - 대상: `verification.md`·`user-verification.md`·`pr-ready.md`·`workflow/README.md`(첫 문단 포함) + `docs/development/spec/ops-skill-routing.md`(32·69행 동기화).
  - 할 일: 문체·굳은 말투 정리(「선언한다」 손질 포함, 단 공식 용어 **「정본 선언 게이트」**는 유지), 본문 서술의 `phase`를 `단계`로 통일(단 `workflow/README.md`의 테스트 고정 표 `` `<phase>` `` 열·`PHASE_MIN_EFFORT`와 명령 인자 `<phase>`는 유지), 도구 중립화(`verification.md` 38·55행의 `Codex`/`Claude`/`verification-before-completion` 정리 및 `ops-skill-routing.md` 32·69행을 Claude·Antigravity 공존 전체 기준의 상시 호출 의무 제거와 일치시킴), 스킬 다이어트 체크리스트 14~15(최신 변경본 실행 증거 확인·미검증 항목·잔여 위험·롤백 방법 기록·증거 없는 완료 보고 금지) 반영, `F116`의 `workflow/*.md` 정리 진척 반영.
  - 글자 수(`F121`): `5a` 뒤 6개 합계는 13,039자다. `F121`의 10,000자 목표는 신규 운영 규칙 5종이 더해지기 전(2026-10-06) 기준이므로, 5b는 후반부 3종에서도 **규칙·인과 손실 없이** 최대한 감축한 뒤 최종 합계가 10,000자를 넘으면 `F121` 목표치와 `STEP_DOC_LIMIT` 조정 여부를 사용자와 확정한다.
  - 고정 문구 유지:
    - `verification.md`: `## 선택 — 보안 (\`pass cso\`, 요청 시만)`, `## 필수 게이트 — 코드 리뷰 (\`pass review\`)` (`WfGateAndHookPolish.test.ts` + `ops-skill-routing.md`·`code-reviewer.md` 앵커 `#필수-게이트--코드-리뷰-pass-review`)
    - `user-verification.md`: `백로그 행은 요약이지 본문이 아니다`, `` `CLAUDE.md`의 「문서 정리 규칙」 `` 부재 (`DocsReferences.test.ts`), `### 1.` 절 번호(`pr-ready.md` §1 참조)
    - `pr-ready.md`: `「문서 정리 규칙」` 부재 (`DocsReferences.test.ts`), `` `gh pr ready` `` 포함 및 `` `gh pr ready <PR>` `` 부재 (`AgyHookUxPolish.test.ts`), `## 3.` 절 번호(리팩터 계획 §5 참조)
    - `workflow/README.md`: `요청 시 선택` (`WfGateAndHookPolish.test.ts`), `최소 생각 레벨`·`PHASE_MIN_EFFORT`·각 phase 행의 effort 표기 (`AgyHookUxPolish.test.ts`)
- **6단계 (`workflow-refactor-6`, 4단계 §5 조건 전부 승계 + 전역 규칙 보강):**
  - `CLAUDE.md`에 작은 PR 분할 규칙과 컨텍스트 35% 전역 유지 규칙을 영구 반영해 `qa-setup`·`verification` 등 훅 없는 환경(Claude Code)에서도 빠지지 않게 한다.
  - `CLAUDE.md` 문서 구조 트리에 `docs/development/templates/`를 반영할 때, `docs-references.md` §1 정본 위치 표와 `DocLinks.test.ts`의 `CANON_SCOPE`에 `docs/development/templates/`를 함께 편입한다.
  - `CLAUDE.md` 「행동 규칙」 절 이름과 「즉시 수정하지 말고 언급만」 줄, `WfGateAndHookPolish.test.ts`의 `'둘 다 통과하면'` 부재를 유지한다.
  - `CLAUDE.md` `.meta` 절을 줄이기 전에 `spec/ops-cocos-assets.md`와 대조한다. 시점 표·원칙 문단의 7·8단계 시점 문장·「테스트·빌드는 `.meta`가 없어도 동작한다」 괄호·게이트 문단은 새 정본에 옮기지 않고, 틀린 문장(「`.gitignore`도 `*.meta` 추적을 강제한다」)은 지운다. 그 밖의 차이는 사실을 확인한 뒤에만 새 정본에 반영하고 확인되지 않은 문장은 버린다.
  - `F161`(`.meta` 쓰기 차단 훅)은 6단계 계획 전에 할지 정하고, 하면 `CLAUDE.md`의 `.meta` 줄을 줄일지 지울지 그때 정한다(`F161` 6가지 검토 항목 승계: 사용자 승인 해제 경로, 장비 간 `.meta` 병합 충돌, 거부 메시지의 무엇·왜·해결법·정본 경로, Bash 우회 `F129`, Cocos 생성 `.meta`, `/cso` 대상). `F159`(압축 뒤 절차 재주입)·`F75`(ADR 폐지) 병행 여부도 6단계 전에 정한다.
- **7단계 (`workflow-refactor-7`):**
  - `F71` 관찰 결과를 먼저 적은 뒤 `CLAUDE.md` 명령 표·뼈대를 줄이고, `workflow/README.md` 명령 문단에 더할 명령과 시작 트리거(`F158`)·문서 작업 경로 문장을 정리한다. 마지막 `pr-ready`에서 `gbrain` 색인을 갱신한다.
- **글자 수:** 배달 문서를 고치면 §6 명령으로 다시 재어 `F121` 행의 합계 문장을 고쳐 쓴다.
- **남은 열린 결정 (4단계 §5 승계 — 5a 결정으로 1건 해소):**
  - `CLAUDE.md` 요약 문단 처리 · `F75`(ADR 폐지) · `F159` · `F161` 병행 여부 (6단계 전)
  - `F71` 관찰 결과 · 코드 없는 문서 항목 경로(시작 트리거 `F158`) (7단계 전)
  - `STEP_DOC_LIMIT` 상한과 `F121` 목표치를 리팩터 후 실측값으로 조정할지 (5b~리팩터 끝)
- **별도 보관 항목:** `git stash`의 `backlog-F164-pending`은 본 PR 머지 후 필요 시 복원해 처리한다.

---

## 6. 진행과 확인

- **순서:**
  1. 사용자 `계획 승인` → `pnpm wf approve-plan` (확정 리뷰어 `gemini`는 `pnpm wf set-reviewer gemini`로 이미 기록 완료).
  2. `qa-setup`에서 `pnpm wf skip-test "문서 전용 슬라이스 — 기존 문서·워크플로 회귀망이 링크·글자수·고정 문구·정합성을 검증한다"`, `pnpm wf skip-qa "game/** 변경 없음 — 전반부 절차 문서 3종 문체 정리·중립화·신규 규칙 반영"`을 실행한 뒤 `pnpm wf ready-impl`로 진입한다.
  3. `implementation`에서 §3의 3개 절차 문서를 고치고 `backlog-docs.md`(`F121` 실측)와 `backlog-implement.md`(`F160` 출처)를 갱신한다. 이 계획 문서를 `git add`한 뒤 아래 명령으로 배달 절차 문서 6개 합계를 재어 `F121` 숫자와 일치하는지 확인하고 `pnpm wf start-verification`을 실행한다.

     ```
     node -e "const fs=require('fs');let t=0;for(const p of ['planning','qa-setup','implementation','verification','user-verification','pr-ready'])t+=fs.readFileSync('docs/development/workflow/'+p+'.md','utf8').replace(/\r\n/g,'\n').length;console.log(t)"
     ```

  4. `verification`에서 `pnpm wf canon-done docs/development/workflow/planning.md docs/development/workflow/qa-setup.md docs/development/workflow/implementation.md`를 기록하고 기능 단위로 커밋한다. 확정된 리뷰어(`gemini`, 독립 서브에이전트)로 [`code-reviewer.md`](../templates/code-reviewer.md) 기준의 독립 코드 리뷰를 수행하고 결과를 `docs/qa/workflow-refactor-5-review-issues.md`에 남긴 뒤 `pnpm wf pass review`를 통과시킨다(`/cso`는 요청 시 선택).
  5. `user-verification`에서 문서를 정리하고 Draft PR을 올린다(PR 본문에 3개 절차 문서의 주요 변경 요약과 계획·구현 일치 대조표를 포함한다).
  6. 사용자 `PR 승인` → `pnpm wf approve-pr` → `pr-ready`에서 이 계획 문서 상태를 `완료`로 바꾸고 `F149`를 `backlog-docs.md`에서 빼 `backlog-implement-archive.md`로 옮겨 push한 뒤 Draft 해제·squash merge·`pnpm wf pr-done`으로 마친다(`gbrain` 색인 갱신은 §5 예외에 따라 7단계까지 건너뛴다).

- **손 확인 목록 (Draft PR 검토용):**
  - `planning.md`·`qa-setup.md`·`implementation.md`에 대형 기획 스킬(`/office-hours`·`/autoplan`)·`superpowers:executing-plans`/`test-driven-development` 상시 호출 문구와 굳은 말투(「든다」·「선언한다」·「표시를 남긴다」)가 남아 있지 않은지 확인한다.
  - `planning.md`에 작은 PR 분할, 설계 점검, 리뷰어 선택, `F149` 쉬운 풀이 자리와 형식(구현 상세 유지 전제), 컨텍스트 35% 및 `approve-plan` 직후 새 세션 권장, 독립 코드 펜스 예시, `DocsReferences.test.ts` 고정 문구 세 가지(`- **정본:**`·`없음 — <사유>`·`DocsReferences.test.ts`)가 모두 들어 있는지 확인한다.
  - `qa-setup.md`에 RED 품질 규율과 기존 에디터 조립 레시피·미확정 태그·생략 규칙(작성 시 2개 섹션 제외 vs `skip-qa` 생략 구분 및 `game/**` 변경 시 생략 금지)이 빠짐없이 들어 있는지 확인한다.
  - `implementation.md`에 승인 범위 준수·테스트 약화 금지·조건부 `systematic-debugging`·컨텍스트 35% 전환·`start-verification` 직후 새 세션 권장·[`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) 링크가 들어 있는지 확인한다.
  - 배달 절차 문서 6개 합계가 13,039자(상한 13,575자 이하)이며 `F121` 행의 실측 숫자와 일치하는지 확인한다.
  - `backlog-implement.md` `F160` 출처 칸이 3a 계획 §2·§5와 이 계획 문서 §5를 가리키는지, `F164` 미커밋 변경이 이번 PR diff에 섞이지 않았는지 확인한다.
