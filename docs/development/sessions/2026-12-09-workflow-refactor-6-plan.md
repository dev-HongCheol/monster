# 워크플로 문서 리팩터 6단계 — `CLAUDE.md` 절차 밖 중복 제거 및 정본 소유권 정합

- **작성:** 2026-12-09 (독립 설계 리뷰 1차 개정 반영)
- **브랜치:** `feat/workflow-refactor-6`
- **상태:** 계획 검토 중
- **확정 리뷰어:** `gemini` (독립 서브에이전트 — 사용자 선택 반영, `pnpm wf set-reviewer gemini` 기록 완료)
- **정본:** [`ops-gbrain.md`](../spec/ops-gbrain.md) · [`docs-references.md`](../spec/docs-references.md) — `CLAUDE.md`의 `gbrain` 검색 라우팅 상세를 `ops-gbrain.md` §6.1로 옮기고, `docs/development/templates/`를 `docs-references.md` §1과 링크 검사 정본 범위에 편입한다(`CLAUDE.md`는 루트 상시 지시 문서)
- **백로그:** `F96`(후보 가·나·다 및 요약 문단 감축 진척 반영), `F75`(삭제된 `CLAUDE.md` 절 참조 갱신), `F159`(보류 처리), `F160`(출처 칸 인수인계 링크 갱신)
- **고치는 파일 (구현 단계 기준 6개 + 이 계획 문서, 상태 파일 `.claude/workflow-state.json` 제외):** `CLAUDE.md` · `docs/development/spec/ops-gbrain.md` · `docs/development/spec/docs-references.md` · `tests/logic/DocLinks.test.ts` · `docs/development/backlog-docs.md` · `docs/development/backlog-implement.md` · `docs/development/sessions/2026-12-09-workflow-refactor-6-plan.md`(이 문서). 검증 단계에서 `docs/qa/workflow-refactor-6-review-issues.md`(새로 만듦), `pr-ready` 단계에서 이 계획 문서(상태 `완료`)를 갱신한다.

---

## 1. 목표와 배경

[워크플로 문서 리팩터](2026-11-10-workflow-docs-refactor.md)가 5단계(5a·5b)까지 끝나면서 정본과 절차 문서의 중복 정리·중립화가 완료됐고, 직전 슬라이스([`2026-12-08-hook-block-asset-meta-plan.md`](2026-12-08-hook-block-asset-meta-plan.md), `F161`)가 편집 잠금 훅의 `.meta` 상시 차단과 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §5 보강까지 마쳤다. 이제 루트 상시 지시 문서인 `CLAUDE.md`에 남아 있는 **절차 밖 중복과 낡은 문구**를 걷어내고, `GEMINI.md` 24,000바이트 상한(현재 23,168B, 여유 832B)과 의무 독서 예산 38,000자 상한(현재 36,643자, 여유 1,357자)의 여유를 회복할 차례다.

직전 5b([`2026-12-07-workflow-refactor-5b-plan.md`](2026-12-07-workflow-refactor-5b-plan.md) §5)가 6단계로 넘긴 과제는 다섯 가지다.

1. **`CLAUDE.md` 절차 밖 중복 걷기 (`F96` 후보 가·나·다 및 요약 문단):** 역할별 표, 네 곳에 흩어진 ADR 폐지·금지 문구, `Knowledge Base` 표 아래 4불릿과 `지식 추가 기준`의 중복 설명, `gbrain` 검색 라우팅 상세(→ `ops-gbrain.md` §6.1 이관), `.meta` 관리 규칙 상세·시점 표·틀린 `.gitignore` 문장(→ `ops-cocos-assets.md` 포인터)을 걷는다.
2. **전역 운영 규칙 보강 및 공존 기준 동기화:** 훅이 없는 환경(Claude Code 등)과 모든 단계에서도 지켜지도록 `CLAUDE.md` 「행동 규칙」에 **작은 PR 유지**와 **컨텍스트 35% 전환** 두 줄을 영구 반영한다. 도구 스택(196~198행)과 `Workflow` 절 안의 옛 스킬 호출 문구 두 곳(153행·171행)을 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)의 조건부 선택 호출 기준으로 맞춘다(명령 표와 9단계 뼈대 구조 자체는 `F71`·`F96` 원칙대로 7단계까지 유지한다).
3. **`docs/development/templates/` 정본 편입:** 4단계에서 신설한 리뷰 템플릿 폴더를 `CLAUDE.md` 문서 구조 트리, [`docs-references.md`](../spec/docs-references.md) §1 정본 위치 표(및 §12 표), `tests/logic/DocLinks.test.ts`의 `CANON_SCOPE`·`layers`에 동시에 편입해 결정 기록 역링크 금지 기계 검사의 사각지대를 닫는다.
4. **기존 테스트·정본 참조 계약 100% 유지:** `ClaudeMdSplit.test.ts`, `DocsReferences.test.ts`, `AgyHookUxPolish.test.ts`, `WfGateAndHookPolish.test.ts`, `WfReviewerAndOps.test.ts`, `DocLinks.test.ts`와 [`code-conventions.md`](../spec/code-conventions.md) 64행(「행동 규칙」 참조)이 기대하는 모든 고정 문구·절 이름·표 행을 유지한다.
5. **백로그 정합성 유지:** `F96`에 6단계 감축 실측을 기록하고, 사용자 결정에 따라 `F159`를 `보류`로 전환하며, `F160` 출처 칸 인수인계 링크를 이 문서 §5로 잇는다.

### 성공 기준

- `CLAUDE.md`에서 역할별 표, `### 주요 결정 기록 (ADR)` 절, `Knowledge Base` 중복 요약 4불릿·`지식 추가 기준` 중복 문장, `gbrain` 상세 문단, `.meta` 시점 표·게이트 문단·틀린 `.gitignore` 문장이 제거되고, 각 소유 정본(`ops-gbrain.md`, `ops-cocos-assets.md`, `docs/decisions/README.md`)으로 포인터가 연결된다.
- `CLAUDE.md`에 작은 PR 유지·컨텍스트 35% 전환 규칙, `docs/development/templates/` 트리 줄, 공존 기준의 `도구 스택`·`Workflow` 153·171행 문구가 반영된다.
- [`ops-gbrain.md`](../spec/ops-gbrain.md) §6.1에 Grep 대비 선택 기준·`code-def`/`code-refs`·색인 지연 확인(`sources_status`)·CLI 잠금 주의·미설치 폴백 규칙이 이관되고 §8의 라우팅 문장이 동기화된다.
- [`docs-references.md`](../spec/docs-references.md) §1·§12와 `tests/logic/DocLinks.test.ts`의 `CANON_SCOPE`·`layers`에 `docs/development/templates/`가 편입되고, `templates/` 경로가 결정 기록 역링크 금지 대상임을 검증하는 단위 테스트가 통과한다.
- 아래 고정 계약이 모두 유지된다.
  - `CLAUDE.md`: Knowledge Base 표의 `항상 읽는다` 3개 행(`code-conventions.md`·`docs-writing-style.md`·`docs-references.md`), `| 문서끼리 어떻게 참조하나 |` 행의 `spec/docs-references.md`, `### 행동 규칙` 절 이름과 `즉시 수정하지 말고 언급만` 줄, `set-reviewer`, `구현 복귀` 포함; `### 문서 정리 규칙`, `「문서 정리 규칙」`, `버그, 구현 복귀`, `둘 다 통과하면` 부재.
  - `ops-gbrain.md`: `### 4.8`, `agy mcp add gbrain`, `### 5.10`, `[!CAUTION]`, `### 6.2`, `## 1.`·`## 3.`·`## 4.`·`## 5.`·`## 6.`·`## 8.` 유지.
  - `docs-references.md`: 절 제목 다섯(`## 2. 참조 방향`, `## 4. 순환 참조를 만들지 않는다`, `## 5. 절 번호`, `## 9. 과거 결정 기록은 고치지 않는다`, `## 11. 기각·뒤집힌 안을 남기는 법`) 유지.
- `CLAUDE.md` 감축으로 `GEMINI.md` 확장 크기가 24,000바이트 상한 대비 4,000바이트 이상 여유를, 의무 독서 합계가 38,000자 상한 대비 3,500자 이상 여유를 확보한다.
- `pnpm wf check-docs`, `pnpm wf check-links`, `pnpm wf verify`(biome·타입·전체 테스트)가 모두 통과한다.

### 백로그 3종 확인 결과

- `docs/development/backlog.md` (게임): 이번 슬라이스와 겹치는 항목 없음.
- `docs/development/backlog-implement.md` (코드):
  - **`F159` (중 → 보류):** 사용자 결정(2026-12-09)에 따라 상태를 `보류(2026-12-09 — /compact 미사용·작은 PR과 새 세션 전환 우선)`, 우선순위를 `—`로 바꾼다.
  - **`F160` (중) — 출처 링크 갱신:** 출처 칸의 마지막 링크를 `2026-12-07-workflow-refactor-5b-plan.md §5`에서 이 계획 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 유지).
  - `F129`·`F163`·`F164`는 별도 슬라이스 범위라 열어 둔다(`F161`은 직전 슬라이스에서 완료·아카이브됨).
- `docs/development/backlog-docs.md` (문서):
  - **`F96` (중) — 6단계 진척 반영:** 후보 가(`gbrain` 이관)·나(`.meta` 축소)·다(ADR 중복 축소)와 요약 문단 감축이 완료됨을 적고, 구현 직후 실측한 의무 독서 합계·여유·`GEMINI.md` 확장 바이트를 갱신한다(남은 후보 라 — 명령 표·9단계 뼈대 축소는 7단계 소관이므로 `열림` 유지).
  - **`F75` (중) — 낡은 `CLAUDE.md` 절 참조 갱신:** 이번 6단계가 `CLAUDE.md`에서 `주요 결정 기록` 절과 `지식 추가 기준`을 삭제하므로, `F75` 행의 `` `CLAUDE.md`(「주요 결정 기록」 절 · 지식 추가 기준의 ADR 줄) ``을 `` `CLAUDE.md`(트리 `decisions/` 줄 · Knowledge Base 표 아래 ADR 줄) ``로 맞춘다(상태는 `열림` 유지).
  - `F71`·`F116`·`F117`·`F121`·`F158`·`F162`는 별도 슬라이스 또는 7단계 범위라 열어 둔다.

---

## 2. 대안 비교와 핵심 결정

### 2.1 `F75`(ADR 폐지)·`F159`(압축 뒤 절차 재주입 훅) 분리 — 채택 (사용자 확정)

- **기각안 A (`F75` 병행):** 남은 ADR 7개를 정본 5곳에 접고 `docs/decisions/` 삭제·코드 주석/테스트 치환까지 묶으면 15개 이상 파일의 대형 PR이 되어 작은 PR 원칙을 깬다.
- **기각안 B (`F159` 병행):** `/compact`를 쓰는 상황 자체가 작업 크기 선정 실패라는 사용자 판단에 따라, 작은 PR과 컨텍스트 35% 새 세션 전환을 우선하고 `/compact` 재주입 훅은 `보류`로 전환해 7단계 선행 검토에서도 제외한다.
- **채택안 (단일 PR 분리):** 핵심 변경 4개 파일(문서 3 + 테스트 1, 총 7개 파일)로 단일 관심사를 지킨다. `CLAUDE.md`에서는 4곳에 중복된 ADR 문구만 Knowledge Base 1곳으로 축소하고, `docs/decisions/` 트리 줄은 `F75` 실행 전까지 유지한다.

### 2.2 `CLAUDE.md` Knowledge Base 요약 문단(79~92행) — 안 1 채택 (사용자 확정)

- **기각안 A (안 2 — ADR 1줄만 유지):** 가장 가볍지만, `pnpm wf`를 거치지 않는 단순 문서·설계 대화에서 명세 변경을 정본에 반영하라는 상시 환기가 사라진다.
- **기각안 B (안 3 — `지식 추가 기준` 3줄 목록 유지):** 상단 문서 구조 트리·단계 문서(`implementation.md`·`user-verification.md`)와 여전히 중복이 남는다.
- **채택안 (안 1 — 최소 상시 원칙 2줄 유지):** 79~82행 4불릿과 86~92행 `지식 추가 기준`의 중복을 모두 걷고, 표(63~77행) 아래에 **① ADR 폐지·새 ADR 금지 1줄**, **② 규칙·사양 변경 시 정본 갱신 1줄**만 남긴다. 나머지 층별 참조·백로그 운영 상세는 [`docs-references.md`](../spec/docs-references.md)와 [`backlog.md`](../backlog.md) 머리말로 위임한다.

### 2.3 `.meta` 절 축소 수위 및 `Workflow` 153·171행 최소 동기화 — 채택 (사용자 확정)

- **`.meta` 정본 대조 결과 (3b §5 의무 확인):** 현재 `CLAUDE.md` 179~193행의 모든 유효 사실(UUID 참조, 클론 시 깨짐, Cocos 에디터 전용 생성, `approve-pr`·`check-meta` 게이트, `F161` 편집 잠금 훅 상시 차단)이 이미 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1~§5에 완비돼 있어 새 정본에 추가할 내용은 없다. 시점 표·7·8단계 시점 문장·괄호 설명·게이트 문단과 틀린 문장(「그래서 `.gitignore`도 `*.meta` 추적을 강제한다」)은 정본에 옮기지 않고 삭제한다.
- **채택안:** `CLAUDE.md`에서 `.meta` 절을 완전히 지우지 않고 **1~2줄 핵심 원칙(에디터 전용·훅 상시 차단·`approve-pr` 검사) + `ops-cocos-assets.md` 포인터**를 남겨 세션 시작 시 AI가 훅에 부딪히기 전에 원칙을 인지하게 한다. 함께 `Workflow` 절 안의 옛 상시 호출 문구 두 곳(153행·171행)만 조건부 기준으로 최소 동기화하되, 명령 표와 9단계 뼈대 구조는 `F71`·`F96` 원칙대로 7단계까지 그대로 둔다.

### 2.4 테스트 전략 — 기존 영구 회귀망 확장 (`skip-test`)

- `tests/logic/DocLinks.test.ts`는 이번 슬라이스에서 신규 순수 게임·도구 로직을 추가하는 것이 아니라 기존 영구 회귀망의 정본 층 정규식(`CANON_SCOPE`)과 `layers` 배열에 `docs/development/templates/`를 1개 층 더하는 변경이다.
- 1회성 슬라이스 이름 테스트 파일(`WorkflowRefactor6.test.ts`)을 새로 만들지 않고(`F87`·`F89` 원칙), `qa-setup`에서 `skip-test`·`skip-qa`를 기록한 뒤 `implementation`에서 `DocLinks.test.ts`에 `templates/` 편입과 `CANON_SCOPE` 단위 테스트를 직접 추가해 전체 통합 검사(`pnpm wf start-verification`)로 검증한다.

---

## 3. 변경 파일별 구체 문구

### 3.1 `CLAUDE.md`

> **쉬운 풀이:** 매 세션마다 읽는 루트 규칙 문서에서 다른 정본·절차 문서와 겹치는 설명(역할별 표, 반복 ADR 문구, `gbrain` 검색 상세, `.meta` 시점 표·틀린 문장, Knowledge Base 중복 불릿)을 덜어내고 소유 정본 링크만 남긴다. 동시에 작은 PR 분할·컨텍스트 35% 전환 전역 규칙과 리뷰 템플릿 폴더(`templates/`)를 반영해, 문서 길이를 크게 줄이면서도 핵심 규칙이 빠지지 않게 한다.

내부에 코드 펜스가 들어 있는 두 구간(`## 프로젝트 문서 구조` 트리와 `## Workflow` 153·171행)은 중첩 펜스 토글 문제(`LinkCheck.ts` `blankFences`)를 피하기 위해 변경 행 표로 적고, 내부 코드 펜스가 없는 나머지 네 구간은 교체 전문으로 적는다.

#### 가. `## 프로젝트 문서 구조` (1~33행) — 행 단위 변경

| 위치 | 변경 전 | 변경 후 |
|---|---|---|
| 15행 다음 추가 | *(없음)* | `│   ├── templates/          # 공용 리뷰·문서 템플릿 (정본)` |
| 18행 | `├── decisions/              # Architecture Decision Records (ADR, NNN-title.md)` | `├── decisions/              # Architecture Decision Records (ADR, 폐지 예정 — F75)` |
| 20행 | `└── etc/                    # 미정리 초안 문서` | `└── etc/                    # 미정리 초안 문서 (참조 금지)` |
| 23~33행 | 역할별 표(23~27행), `### 주요 결정 기록 (ADR)` 절(29~31행), 세션 비관리 인용(33행) | **삭제** (ADR 폐지·금지는 Knowledge Base 표 아래 1줄로 단일화) |

#### 나. `## Safety Rules` (35~55행) — 교체 전문

```md
## Safety Rules

### 절대 금지 (확인 없이 하지 않음)
- main 브랜치 force push
- **main에 직접 커밋** — 문서 수정 포함 모든 변경은 피처 브랜치에서 커밋 후 PR로 병합
- 5개 이상 파일 동시 수정 시 먼저 계획 공유
- 씬 파일(.scene), 프리팹(.prefab), 아트 에셋 삭제
- API 키, 크레덴셜 커밋
- **v2 유료 아이템의 사양·코드·결과물을 공개 레포에 커밋** — 시작 전 공개 여부 확인(백로그 F109)

### 행동 규칙
- 같은 문제 3번 실패 시 → STOP, 상황 보고 후 대기
- 패키지/플러그인 설치 전 반드시 확인
- 도구·검사 고장 시 우회 말고 멈춰 알린 뒤 확인받는다
- 현재 작업과 무관한 파일 수정 금지
- 발견한 무관 이슈 → 즉시 수정하지 말고 언급만 (슬라이스 밖 항목은 백로그로)
- **작은 PR 유지:** PR 하나에 관심사 하나만 담고, 핵심 변경 파일 5~8개 또는 코드 300~400줄을 넘으면 하위 슬라이스(`a`·`b`)로 분할한다
- **컨텍스트 35% 전환:** 컨텍스트 사용량이 35%에 닿으면 새 작업을 멈추고 커밋 뒤 새 세션으로 전환한다(`/compact` 지양)
- **건드리지 않은 코드의 주석은 손대지 않는다** — 바꾼 코드의 주석(`@param` 포함)은 함께 갱신하고, 지운 코드의 주석은 함께 지운다(`docs/development/spec/code-conventions.md` 「주석 기준」)
- **설명 주석·문서는 독자가 인과를 복원할 수 있게 쓴다** — 원칙과 예시는 `docs/development/spec/docs-writing-style.md`를 따르며, 복사된 설명은 함께 고친다

### 루프 방지
같은 파일을 5번 이상 수정해도 진전 없으면 → STOP하고 방향 재확인 요청
```

#### 다. `## Knowledge Base` (57~92행) — 교체 전문

```md
## Knowledge Base

모든 최신 정보는 아래 표에 있다. `docs/etc/`는 초안 폴더이므로 참조하지 않는다.

**정본은 질문 종류마다 다르다.** 문서끼리나 문서·코드가 어긋나면 **코드가 이긴다**(구현은 코드와 JSDoc이 기준, QA 문서는 시점 기록). 검색 발췌도 최신성을 보장하지 않으므로 현재 코드와 정본으로 확인한다.

| 질문 | 정본 |
|------|------|
| 구현이 무엇을 하나, 왜 그렇게 짰나 | `game/assets/scripts/**/*.ts` + JSDoc (좌표계·불변식은 해당 순수 함수 JSDoc) |
| 이 동작이 맞나 | `tests/logic/*.test.ts` — 실행 가능한 명세 |
| 코드를 어떻게 쓰나 | `docs/development/spec/code-conventions.md` — **코드 작성 전 항상 읽는다** |
| 문서를 어떻게 쓰나 | `docs/development/spec/docs-writing-style.md` — **문서 작성 전 항상 읽는다** |
| 문서끼리 어떻게 참조하나 | `docs/development/spec/docs-references.md` — 층·링크·절 번호·과거 기록·이력. **문서 작성 전 항상 읽는다** |
| 그 밖의 개발 정본 — 용어·판정·빌드·환경·검색 | `docs/development/spec/README.md`가 목록 |
| 지금 단계에서 뭘 하나 | `docs/development/workflow/<phase>.md` — **절차의 정본.** `pnpm wf` 전이가 배달하고 `pnpm wf steps`로 다시 본다 |
| 게임을 어떻게 만드나 | `docs/planning/` — 게임 디자인·컨셉·로드맵 |
| 무엇을 왜 그리나, 몇 px로 뽑나 | `docs/design/spec/README.md`가 목록 — 아트 정본 둘이 방향·규격을 맡는다 |
| 다음에 뭘 하나 | `docs/development/backlog.md`(게임) + `backlog-implement.md`(코드) + `backlog-docs.md`(문서) |
| 그 결정이 어느 슬라이스에서 났나 | `backlog-archive.md`·`backlog-implement-archive.md` — 세션 문서로 가는 실질 인덱스 |
| 이 에러를 어떻게 고치나 | `docs/development/troubleshooting/` |
| 그때 왜 그렇게 정했나 | `docs/development/sessions/`, `docs/decisions/` — **시점 기록이지 현재 명세가 아니다** |

- **ADR 층은 폐지 예정이다(F75) — 새 ADR을 쓰지 않는다.** 결정은 세션 문서에 「왜」를, 정본의 해당 절·이력 줄에 「지금」을 적는다(남은 ADR과 접을 자리: [`docs/decisions/README.md`](docs/decisions/README.md)).
- **규칙·사양을 바꿨으면 해당 정본을 함께 고친다.** 세션·QA에만 남기면 다음 작업에서 시점 기록을 현재 명세로 오독한다(층별 참조·백로그 운영은 `docs-references.md`·`backlog.md` 머리말을 따른다).

**검색 라우팅 (`gbrain` 설치 시):** 단어를 알면 Grep, 개념·증상·과거 이유는 `gbrain` 의미 검색과 `code-def`·`code-refs`를 먼저 쓰되 최종 판단은 현재 코드로 확인한다. 색인 지연 확인(`sources_status`)과 잠금 주의 등 상세 규칙은 [`ops-gbrain.md`](docs/development/spec/ops-gbrain.md) §6.1을 따른다(미설치 시 Grep).
```

#### 라. `## Workflow` (94~173행) — 2곳 최소 동기화 (나머지 94~152·154~170·172~173행 무변경)

| 위치 | 변경 전 | 변경 후 |
|---|---|---|
| 153행 | `1~2 계획       wf start <feature> → 백로그 3종 확인 → /office-hours → /autoplan` | `1~2 계획       wf start <feature> → 백로그 3종 확인 → 설계 점검(필요 시 독립 설계 리뷰)` |
| 171행 | `/office-hours 또는 /plan-ceo-review로 방향을 검토하고, 결과물을 해당 docs/ 하위 폴더에 저장한다. 주요 결정은 세션 문서와 정본 이력 줄에 기록한다(새 ADR은 쓰지 않는다).` | `요구사항과 방향을 검토하고(불확실할 때만 /office-hours·/plan-ceo-review 선택 호출), 결과물을 해당 docs/ 하위 폴더에 저장한다. 주요 결정은 세션 문서와 정본 이력 줄에 기록한다.` |

(실제 `CLAUDE.md` 171행에서는 `/office-hours`·`/plan-ceo-review`·`docs/`에 백틱을 유지한다.)

#### 마. `## Cocos Creator 구현 규칙` 및 `## 도구 스택` (175~198행) — 교체 전문

```md
## Cocos Creator 구현 규칙

Cocos Creator 관련 코드·문서 작성 전 반드시 Context7로 공식 문서를 먼저 조회하고 훈련 데이터로 추측하지 않는다(조회 절차: [`ops-environment.md`](docs/development/spec/ops-environment.md) Context7 절). 확인 대상: Canvas 계층 구조, 컴포넌트 생성, SpriteFrame 경로, 좌표계, 레이어 설정, Layout·Widget 동작.

### 에셋 `.meta` 관리 규칙

**`.meta`는 Cocos 에디터만 생성하며 AI는 직접 만들거나 수정하지 않는다.** 편집 잠금 훅이 모든 단계에서 AI의 `.meta` 직접 쓰기를 차단하고, `pnpm wf approve-pr`(`check-meta`)이 커밋 누락을 검사한다. 배경·이유·예외·병합 충돌 대응은 [`ops-cocos-assets.md`](docs/development/spec/ops-cocos-assets.md)를 따른다.

## 도구 스택

**gstack**(제품 워크플로 보조) · **superpowers**(구현 방법론 보조) · **Context7 MCP**(Cocos 공식 문서 조회) 셋을 쓰며, `gstack`·`superpowers`는 상시 호출이 아니라 필요할 때 조건부로 선택한다. 스킬 매핑과 조건부 호출 기준은 [`ops-skill-routing.md`](docs/development/spec/ops-skill-routing.md)가 정본이다.

웹 브라우징은 항상 gstack의 `/browse`(Antigravity에서는 `/gstack-browse`)를 쓴다. `mcp__claude-in-chrome__*` 도구는 사용 금지.
```

---

### 3.2 `docs/development/spec/ops-gbrain.md`

> **쉬운 풀이:** `CLAUDE.md`에서 덜어낸 `gbrain` 검색 라우팅 규칙(언제 Grep 대신 의미 검색을 쓰는지, 색인이 낡았을 때 `sources_status`로 확인하는 이유, CLI 잠금과 미설치 시 대안)을 `gbrain` 정본의 §6.1로 옮겨 소유권을 한곳에 모으고, §8의 낡은 문장을 현재 상태에 맞춘다.

| 위치 | 변경 전 | 변경 후 |
|---|---|---|
| 7행 이력 앞머리 | `2026-12-05 — §4.8에 Antigravity MCP...` | `2026-12-09 — CLAUDE.md에 있던 검색 라우팅 규칙(Grep 대비 선택 기준·색인 지연 확인·잠금 주의·미설치 폴백)을 §6.1로 옮기고 §8의 라우팅 중복 설명을 맞췄다. · 2026-12-05 — §4.8에 Antigravity MCP...` |
| 288~300행 `### 6.1 검색하는 법` | CLI 명령 예시 3줄과 출력 설명만 있음 | 아래 교체 전문대로 **검색 라우팅 규칙** 문단을 추가하고 기존 CLI 명령 예시를 유지한다 |
| 379행 `## 8. 아직 하지 않은 것` | `라우팅 쪽도 겹친다 — 지금은 CLAUDE.md에 직접 적은 한 문단이 그 역할을 하므로, 붙일 때 한쪽으로 합친다.` | `라우팅 쪽도 겹친다 — 지금은 이 문서 §6.1이 그 역할을 맡고 CLAUDE.md에는 포인터만 두므로, 붙일 때 한쪽으로 합친다.` |

`ops-gbrain.md` §6.1 교체 전문(CLI 명령 블록은 기존 292~297행 그대로 유지하므로 본문 문단만 적는다):

- **검색 라우팅 (Grep 대 `gbrain`):** 찾을 대상의 단어를 이미 아는 검색은 Grep이 빠르고 정확하다. 반대로 정확한 단어를 모르는 검색(개념·증상·"예전에 왜 이렇게 했더라")은 `gbrain` 의미 검색을 먼저 쓴다(그 경우 Grep은 무관한 문서를 주거나 0건을 낸다). 심볼의 정의·참조 위치는 `code-def`·`code-refs`가 파일 경로와 줄 범위를 바로 돌려준다.
- **색인 지연 확인과 잠금 주의:** 색인은 특정 커밋 기준으로 굳어 낡을 수 있으므로 검색 결과는 단서로만 쓰고 최종 판단은 현재 코드로 확인한다. 결과가 비었거나 엉뚱하면 없다고 결론짓기 전에 MCP `sources_status`로 `last_sync_at`·`last_commit`을 확인한다. 낡은 색인은 침묵하지 않고 가장 비슷한 문서를 그럴듯한 점수로 돌려주므로, 지연을 모르면 조용히 틀린 답을 믿게 된다. MCP 서버(`gbrain serve`)가 떠 있는 동안 CLI 직접 호출은 PGLite 잠금에 막히므로(§6.2) 에이전트 세션에서는 MCP 도구를 쓰고, `gbrain` 미설치 환경이면 Grep으로 진행한다.
- 이어서 기존 290~299행의 MCP·셸 호출 안내와 CLI 예시 3줄을 그대로 유지한다(290행의 `Claude Code가`는 공존 기준에 맞춰 `에이전트가`로 중립화).

---

### 3.3 `docs/development/spec/docs-references.md`

> **쉬운 풀이:** 4단계에서 만든 리뷰 템플릿 폴더(`docs/development/templates/`)를 정본 층 공식 목록에 올려, 템플릿 문서도 다른 정본과 똑같이 과거 세션·ADR을 가리키지 않도록 규칙을 맞춘다.

| 위치 | 변경 전 | 변경 후 |
|---|---|---|
| 7행 이력 앞머리 | `2026-08-20 — §1 백로그 층에...` | `2026-12-09 — §1 정본 층 위치 표와 §12 기계 검사 표에 공용 리뷰·문서 템플릿 폴더(docs/development/templates/)를 편입했다 · 2026-08-20 — §1 백로그 층에...` |
| 20행 §1 표 `정본` 행 | `\| **정본** \| 지금 무엇인가 \| 계속 고친다 \| 두 \`spec/\` · \`docs/planning/\` · \`docs/development/workflow/\` · 코드와 JSDoc \|` | `\| **정본** \| 지금 무엇인가 \| 계속 고친다 \| 두 \`spec/\` · \`docs/planning/\` · \`docs/development/workflow/\` · \`docs/development/templates/\` · 코드와 JSDoc \|` |
| 170행 §12 표 `§2` 행 | `\| §2 정본 → 결정 기록 금지 \| 있음 \| \`DocLinks.test.ts\` — 정본 층 네 곳의 \`sessions/\`·\`decisions/\` 링크 \|` | `\| §2 정본 → 결정 기록 금지 \| 있음 \| \`DocLinks.test.ts\` — 정본 층 다섯 곳의 \`sessions/\`·\`decisions/\` 링크 \|` |

---

### 3.4 `tests/logic/DocLinks.test.ts`

> **쉬운 풀이:** 깨진 링크·역링크 검사기가 리뷰 템플릿 폴더(`docs/development/templates/`)도 정본으로 감시하게 범위를 넓혀, 앞으로 템플릿 문서 안에 과거 세션이나 ADR 링크가 실수로 들어가면 테스트가 즉시 잡아내도록 한다.

- **266행 `CANON_SCOPE` 확장:**
  - 변경 전: `const CANON_SCOPE = /^docs\/(?:(?:development|design)\/spec|planning|development\/workflow)\//;`
  - 변경 후: `const CANON_SCOPE = /^docs\/(?:(?:development|design)\/spec|planning|development\/(?:workflow|templates))\//;`
- **324~330행 `layers` 배열 및 주석 갱신:**
  - 324행 주석 `네 층이 다 들어 있는가` → `다섯 층이 다 들어 있는가`
  - `layers` 배열에 `'docs/development/templates/'` 추가
- **단위 테스트 추가 (`describe('CANON_SCOPE — 정본 층 판정', ...)`):**
  - `docs/development/templates/code-reviewer.md`와 기존 정본 4층 경로는 `CANON_SCOPE`에 매칭되고, `docs/development/sessions/...`·`docs/qa/...`·`docs/design/ui-completeness-plan.md`·`CLAUDE.md`는 매칭되지 않음을 검증한다.

---

### 3.5 백로그 갱신

> **쉬운 풀이:** 의무 독서 예산(`F96`)의 6단계 감축 결과를 실제 측정값으로 갱신하고, 삭제되는 `CLAUDE.md` 절 이름을 가리키는 `F75` 행 참조를 현재 위치로 맞추며, `/compact` 미사용 원칙에 따라 `F159`를 보류로 바꾸고 리팩터 인수인계 링크(`F160`)를 이 문서 §5로 잇는다.

- **`docs/development/backlog-docs.md` (`F96`·`F75` 행):**
  - **`F96` 행:** 끝부분 `**2026-11-10 워크플로 문서 리팩터가 마를 접었고, 가~라는 그 리팩터의 6 · 7단계가 처리한다.** 1단계 뒤 합계는 36,300자다.`를 `**2026-11-10 워크플로 문서 리팩터가 마를 접었고, 6단계가 가(gbrain)·나(.meta)·다(ADR 중복)와 요약 문단을 걷어 합계가 <실측>자(여유 <여유>자, GEMINI.md 확장 <바이트>B)로 줄었다.** 남은 라(명령 표·9단계 뼈대)는 F71 관찰 뒤 7단계가 처리한다.`로 갱신한다(구현 직후 §6 측정 명령의 실측 숫자를 넣는다). 출처 칸에 `sessions/2026-12-09-workflow-refactor-6-plan.md` 상대 링크(`` [`sessions/2026-12-09-workflow-refactor-6-plan.md`](sessions/2026-12-09-workflow-refactor-6-plan.md) ``)를 더한다.
  - **`F75` 행:** `` `CLAUDE.md`(「주요 결정 기록」 절 · 지식 추가 기준의 ADR 줄) ``을 `` `CLAUDE.md`(트리 `decisions/` 줄 · Knowledge Base 표 아래 ADR 줄) ``로 갱신한다.
- **`docs/development/backlog-implement.md` (`F159`·`F160` 행):**
  - **`F159` 행:** 상태를 `보류(2026-12-09 — /compact 미사용·작은 PR과 새 세션 전환 우선)`, 우선순위를 `—`로 변경하고 출처 칸에 이 계획 문서 링크를 더한다.
  - **`F160` 행 출처 칸:** 마지막 링크를 `2026-12-07-workflow-refactor-5b-plan.md §5`에서 이 계획 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 유지).

---

## 4. 범위 밖 (받지 않는 것)

- **`CLAUDE.md` 명령 표·9단계 뼈대 축소 및 시작 트리거(`F158`)·문서 작업 경로 재설계:** `F96` 제약(다른 절차 변경과 분리해 `F71` 관찰 뒤 단독 축소)에 따라 7단계(`workflow-refactor-7`) 소관이다.
- **`F75` (ADR 층 폐지) · `F159` (압축 뒤 절차 재주입 훅):** `F75`는 15개 이상 파일 변경이라 별도 슬라이스로 분리하고, `F159`는 사용자 결정으로 보류한다.
- **`GEMINI.md`·`AGENTS.md`·`ops-environment.md`·`ops-cocos-assets.md` 수정:** `GEMINI.md`는 `CLAUDE.md`를 인라인 포함하므로 자동 감축되며 자체 수정이 불필요하다. `AGENTS.md`와 `ops-cocos-assets.md`는 이미 정합하다. `ops-environment.md` 104·247~257행 동기화는 환경 정본 소관이라 별도 후속으로 남긴다.
- **`STEP_DOC_LIMIT` 하향 및 `F121` 목표치 마감:** 5b §5 승계대로 리팩터 끝 또는 다음 도구 슬라이스에서 처리한다.
- **`planning.md`·`implementation.md`·`.agents/hooks/thinking-gate-agy.mjs`의 `/compact` 병기 문구 동기화:** `planning.md:36`·`implementation.md:25`와 `thinking-gate-agy.mjs:823`에는 아직 `/compact` 병기 안내가 남아 있다. 훅·테스트 변경까지 묶으면 단일 PR 범위를 넘기므로 이번 6단계에서는 건드리지 않고 §5 후속으로 넘긴다.
- **`F162`(`wf canon` 템플릿 문구)·`F163`·`F164`:** 별도 슬라이스 범위라 열어 둔다.

---

## 5. 다음 단계에 넘기는 조건

- **모든 단계 (3a·3b·4·5a·5b §5 승계):**
  - 남은 리팩터 단계(7단계)는 문서만 바꾸더라도 `pnpm wf`로 진행한다(계획 승인·통합 검사·독립 코드 리뷰·PR 승인).
  - 리팩터 동안은 `pr-ready.md` §3의 `gbrain` 색인 갱신을 건너뛰고, **마지막 7단계의 `pr-ready`에서 일괄 갱신**한다. 그동안 새·수정 문서는 Grep으로 확인한다.
  - 각 단계는 구현 단계에서 `backlog-implement.md` `F160` 출처 칸의 마지막 링크(앞 단계 계획 §5)를 자기 계획 문서 §5로 바꾸고, 3a 계획 §2·§5 링크는 남긴다.
  - `workflow/README.md`에는 새 규칙 본문을 더하지 않고 목록과 포인터만 더한다(`gbrain`이 `README.md`를 색인에서 빼기 때문이다, `F85`).
- **7단계 (`workflow-refactor-7`):**
  - `F71` 관찰 결과(`wf`로 진행한 슬라이스에서 AI가 배달된 절차를 빠뜨린 일이 있었는지)를 먼저 정리한 뒤, `CLAUDE.md`의 명령 표·9단계 뼈대를 축소해 `F96`을 마무리한다.
  - `workflow/README.md` 명령 문단에 더할 명령이 있는지 확인하고, 시작 트리거(`F158` 일부)와 코드 없는 문서 항목의 작업 경로 문장을 정리한다.
  - **`F159`는 2026-12-09 사용자 결정으로 보류(`/compact` 미사용 원칙)됐으므로 7단계 선행 검토에서 제외한다.**
  - 7단계가 리팩터 마지막 단계이므로 `pr-ready`에서 `node .claude/lib/gbrain-sync.mjs`로 색인을 일괄 갱신하고 `sources_status`를 확인한다.
- **리팩터 끝 후속 항목 (5b §5 승계):**
  - `ClaudeMdSplit.test.ts`의 `STEP_DOC_LIMIT`(13,575자)을 12,000~12,200자선으로 하향 조정하고 `F121` 목표치를 현실화해 닫을지 확정한다(현재 11,916자).
  - `ops-environment.md` 104행·247~257행의 옛 기본 워크플로우 문구를 공존 기준으로 동기화한다.
  - `planning.md:36`·`implementation.md:25`와 `.agents/hooks/thinking-gate-agy.mjs:823`의 `/compact` 병기 안내를 `CLAUDE.md`의 새 세션 전환(`/compact` 지양) 기준과 맞춘다(절차 문서 수정 시 `F121` 글자 수 합계 재측정 포함).
  - `F160`(문서 작업 경로 강제)은 리팩터 완료 뒤 착수한다.
- **남은 열린 결정:**
  - `F71` 관찰 결과 · 코드 없는 문서 항목 경로(시작 트리거 `F158`) (7단계 전)
  - `STEP_DOC_LIMIT` 상한 조정 및 `F121` 마감 시점 (리팩터 끝)

---

## 6. 진행과 확인

- **순서:**
  1. 사용자 `계획 승인` → `pnpm wf approve-plan` (확정 리뷰어 `gemini` 기록 완료). 컨텍스트 관리를 위해 승인 직후 새 세션으로 `qa-setup` 진입을 권장한다.
  2. `qa-setup`에서 `pnpm wf skip-test "신규 순수 로직 없음 — 기존 영구 회귀망(DocLinks.test.ts CANON_SCOPE 확장 및 ClaudeMdSplit·DocsReferences·WfReviewerAndOps 등)으로 검증한다"`, `pnpm wf skip-qa "game/** 변경 없음 — CLAUDE.md 절차 밖 중복 정리 및 정본·링크 검사 범위 정합"`을 실행한 뒤 `pnpm wf ready-impl`로 진입한다.
  3. `implementation`에서 §3의 6개 파일을 고치고 이 계획 문서를 `git add`한 뒤 아래 명령으로 `CLAUDE.md`·`GEMINI.md` 확장 바이트·의무 독서 합계를 실측해 `backlog-docs.md` `F96` 행에 적고 `pnpm wf start-verification`을 실행한다.

     ```
     node -e "const fs=require('fs');const c=fs.readFileSync('CLAUDE.md','utf8');const g=fs.readFileSync('GEMINI.md','utf8');const exp=g.replace(/@\[[^\]]*\]\(([^)]+)\)/g,(_,r)=>fs.readFileSync(r,'utf8'));const re=new RegExp('\\x60(docs/[^\\x60]+\\.md)\\x60');const ts=[];for(const l of c.split('\n')){if(!l.includes('항상 읽는다'))continue;const m=re.exec(l);if(m)ts.push(m[1]);}const tot=c.length+ts.reduce((s,p)=>s+fs.readFileSync(p,'utf8').length,0);console.log({claudeChars:c.length,geminiExpandedBytes:Buffer.byteLength(exp,'utf8'),alwaysReadChars:tot,alwaysReadMargin:38000-tot,geminiMargin:24000-Buffer.byteLength(exp,'utf8')});"
     ```

  4. `verification`에서 `pnpm wf canon-done docs/development/spec/ops-gbrain.md docs/development/spec/docs-references.md`를 기록하고 기능 단위로 커밋한다. 확정된 리뷰어(`gemini`, 독립 서브에이전트)로 [`code-reviewer.md`](../templates/code-reviewer.md) 기준의 독립 코드 리뷰를 수행하고 결과를 `docs/qa/workflow-refactor-6-review-issues.md`에 남긴 뒤 `pnpm wf pass review`를 통과시킨다(`/cso`는 요청 시 선택).
  5. `user-verification`에서 문서를 정리하고 Draft PR을 올린다(PR 본문에 `CLAUDE.md`·`ops-gbrain.md`·`docs-references.md`·`DocLinks.test.ts` 계획·구현 대조표와 감축 전후 크기 표를 포함한다).
  6. 사용자 `PR 승인` → `pnpm wf approve-pr` → `pr-ready`에서 이 계획 문서 상태를 `완료`로 바꾸고 푸시한 뒤 Draft 해제·스쿼시 머지·`pnpm wf pr-done`으로 마친다(`gbrain` 색인 갱신은 §5 예외에 따라 7단계까지 건너뛴다).

- **손 확인 목록 (Draft PR 검토용):**
  - `CLAUDE.md`에 역할별 표, `### 주요 결정 기록 (ADR)` 절, 중복 ADR 금지 문구(1곳 초과), `Knowledge Base` 중복 요약 4불릿·`지식 추가 기준`, `gbrain` 상세 문단, `.meta` 시점 표·게이트 문단·틀린 `.gitignore` 문장이 모두 제거됐는지 확인한다.
  - `CLAUDE.md`에 작은 PR 유지·컨텍스트 35% 전환 규칙, `docs/development/templates/` 트리 줄, 공존 기준의 `도구 스택`·`Workflow` 153·171행, 그리고 모든 테스트 고정 문구(`항상 읽는다` 3행·`docs-references.md` 표 행·`### 행동 규칙`·`즉시 수정하지 말고 언급만`·`set-reviewer`·`구현 복귀`)가 유지됐는지 확인한다.
  - `ops-gbrain.md` §6.1에 검색 라우팅 규칙 전부가 누락 없이 옮겨졌고 §8 문장이 동기화됐는지 확인한다.
  - `docs-references.md` §1·§12와 `tests/logic/DocLinks.test.ts`의 `CANON_SCOPE`·`layers`에 `docs/development/templates/`가 편입됐는지 확인한다.
  - `backlog-docs.md` `F96` 실측 숫자가 실제 측정값과 일치하고 `F75` 행이 삭제된 `CLAUDE.md` 절 이름을 가리키지 않는지, `backlog-implement.md` `F159`가 `보류`로, `F160` 출처 칸이 이 계획 문서 §5를 가리키는지 확인한다.
