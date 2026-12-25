# Project Guidelines

## 프로젝트 문서 구조

모든 프로젝트 문서는 `docs/` 아래에 있다. 새 문서는 반드시 이 구조 안에 저장한다.

```
docs/
├── planning/               # 기획 (게임 디자인, 컨셉, 로드맵)
├── design/                 # 디자인 (아트 디렉션, UI/UX, 에셋 파이프라인)
│   ├── spec/               # 디자인 정본 (art-·ui- 접두사)
│   └── mockups/            # 확정 목업 HTML + 렌더 이미지 (결정 기록 아님)
├── development/            # 개발 (정본·절차·세션 기록)
│   ├── spec/               # 개발 정본 (code-·game-·docs-·ops- 접두사)
│   ├── workflow/           # phase별 절차 문서 (정본 — pnpm wf가 배달)
│   ├── templates/          # 공용 리뷰·문서 템플릿 (정본)
│   ├── sessions/           # 개발 세션/의사결정 기록 (날짜-주제.md)
│   └── troubleshooting/    # 운영/도구 이슈 + 복구 절차 (에러 발생 시 참조)
├── qa/                     # QA (테스트 체크리스트, 버그 리포트)
└── etc/                    # 미정리 초안 문서 (참조 금지)
```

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

## Knowledge Base

모든 최신 정보는 아래 표에 있다. `docs/etc/`는 초안 폴더이므로 참조하지 않는다.

**정본은 질문 종류마다 다르다.** 문서끼리나 문서·코드가 어긋나면 **코드가 이긴다**(구현은 코드와 JSDoc이 기준, QA 문서는 시점 기록). 검색 발췌도 최신성을 보장하지 않으므로 현재 코드와 정본으로 확인한다.

| 질문 | 정본 |
|------|------|
| 구현이 무엇을 하나, 왜 그렇게 짰나 | `game/assets/scripts/**/*.ts` + JSDoc (좌표계·불변식은 해당 순수 함수 JSDoc) |
| 이 동작이 맞나 | `tests/game/**/*.test.ts` — 실행 가능한 명세 |
| 코드를 어떻게 쓰나 | `docs/development/spec/code-conventions.md` — **코드 작성 전 항상 읽는다** |
| 문서를 어떻게 쓰나 | `docs/development/spec/docs-writing-style.md` — **문서 작성 전 항상 읽는다** |
| 문서끼리 어떻게 참조하나 | `docs/development/spec/docs-references.md` — 층·링크·절 번호·과거 기록·기각. **문서 작성 전 항상 읽는다** |
| 그 밖의 개발 정본 — 용어·판정·빌드·환경·검색 | `docs/development/spec/README.md`가 목록 |
| 지금 단계에서 뭘 하나 | `docs/development/workflow/<phase>.md` — **절차의 정본.** `pnpm wf` 전이가 배달하고 `pnpm wf steps`로 다시 본다 |
| 게임을 어떻게 만드나 | `docs/planning/` — 게임 디자인·컨셉·로드맵 |
| 무엇을 왜 그리나, 몇 px로 뽑나 | `docs/design/spec/README.md`가 목록 — 아트 정본 둘이 방향·규격을 맡는다 |
| 다음에 뭘 하나 | `docs/development/next-up.md`(활성 대기열, 우선 조회) · `backlog.md`/`backlog-implement.md`/`backlog-docs.md`(보관 백로그, 키워드 검색) |
| 그 결정이 어느 슬라이스에서 났나 | `backlog-archive.md`·`backlog-implement-archive.md` — 세션 문서로 가는 실질 인덱스 |
| 이 에러를 어떻게 고치나 | `docs/development/troubleshooting/` |
| 그때 왜 그렇게 정했나 | `docs/development/sessions/` — **시점 기록이지 현재 명세가 아니다** |

- **결정은 세션 문서와 정본에 나눠 적는다(ADR 층 폐지).** 결정 경위(「왜」)는 세션 문서에, 현재 명세(「지금」)는 정본의 해당 절에, 반전·기각된 대안은 정본 최하단에 적는다.
- **규칙·사양을 바꿨으면 해당 정본을 함께 고친다.** 세션·QA에만 남기면 다음 작업에서 시점 기록을 현재 명세로 오독한다(층별 참조·백로그 운영은 `docs-references.md`·`backlog.md` 머리말을 따른다).

**검색 라우팅 (`gbrain` MCP 연결 시):** 단어를 알면 Grep, 개념·증상·과거 이유는 `gbrain` 의미 검색과 `code_def`·`code_refs`를 먼저 쓰되 최종 판단은 현재 코드로 확인한다. 세션 시작 최초 1회와 비-`planning`→`planning` 진입 최초 1회 `sources_status(id: "monster")`의 `last_commit`을 `origin/main`(없으면 `main`, 원격 미확인 안내)과 대조하고(이미 `planning`인 세션 중복·후속 채팅 무시), `watermark.embedded_through`가 있으면 `state === "complete"`·`unembedded_pages === 0`도 확인한다(`clone_state` 무시). 정상이면 `ops-gbrain.md`를 열지 않고 통과하며, 불일치·미임베딩·조회 오류 시에만 [`ops-gbrain.md`](docs/development/spec/ops-gbrain.md#61-검색하는-법) §6.1을 열어 대응한다(미연결 시 Grep).

## Workflow

### 워크플로우 상태

상태의 단일 진실은 `.claude/workflow-state.json`의 **`phase`** 하나다. 상태 변경은 **반드시 `pnpm wf <command>` CLI로만** 한다. PreToolUse 훅(`gate-scripts.mjs`)이 상태 파일 직접 편집을 차단하고, 코드 편집은 `implementation`·`verification`에서만 허용한다(테스트는 `qa-setup`부터).

단계 흐름: `planning → qa-setup → implementation → verification → user-verification → pr-ready → done`

- **절차 배달과 조회:** 전이에 성공하면 `docs/development/workflow/<phase>.md`가 자동 출력된다(같은 단계 두 번째부터는 제목만). 다시 보려면 `pnpm wf steps [phase]`, 현재 상태·적용 검사는 `pnpm wf status`, 단계별 흐름·보조 명령 인덱스는 [`docs/development/workflow/README.md`](docs/development/workflow/README.md)를 본다. **`pnpm wf start`는 단계 가드가 없어 상태를 초기화하므로 재출력 수단으로 쓰지 않는다.**

### 작업 시작과 사람 게이트

- **작업 시작 전 상담 → 대상 확정:** 새 작업을 묻거나 요청받으면 바로 `wf start`를 실행하지 않고, 사용자와 **최종 실행 대상 1개(슬러그·범위)**를 확정한 뒤 `기획시작` 입력을 받아 실행한다(대상이 모호하면 임의로 시작하지 않고 먼저 확인한다).
  - **다음 작업 추천 요청**(예: 「다음 작업 체크/추천해줘」, 「다음 슬라이스 추천해줘」): `docs/development/next-up.md`(`§0` 연속 후속 최우선 → `§1` 활성 대기열)와 관련 로드맵을 1차 조회해 진행 가능 여부·선행 작업·단일/분할 여부·추천 순위를 제시한다(보관 백로그 3종은 필요 시 키워드 검색).
  - **특정 항목 착수 요청**(예: 「`<ID>` 진행해줘」, 새 기능·문서 요청): 해당 항목의 선행 작업·영향 범위·단일/분할 여부를 분석해 실행안을 제안한다.
  - **경량 조회와 조사 분리:** 탐색·후보 조사에서는 큰 파일 전체 읽기 대신 검색과 부분 읽기를 우선하고, 여러 파일의 대규모 전수 대조가 필요할 때만 단일 읽기 전용 조사 서브에이전트에 사실 수집을 위임해 요약만 받는다(상세 기준과 예외: [`ops-skill-routing.md`](docs/development/spec/ops-skill-routing.md#컨텍스트-절감--경량-조회와-조사-서브에이전트)).
- **사람 게이트 (사용자 트리거 → AI 실행):** 아래 네 전이는 사용자가 자연어 키워드를 입력하면 AI가 해당 명령을 대신 실행한다. 나머지 명령은 배달된 단계 절차에 따라 AI가 실행한다.

| 사용자 입력 | AI 실행 |
|------------|--------|
| `기획시작` | `pnpm wf start <feature>` |
| `기획승인` | `pnpm wf approve-plan` |
| `PR승인` | `pnpm wf approve-pr` |
| `리워크` (또는 `구현복귀`) | `pnpm wf rework` |

- **Draft PR과 머지:** `user-verification` 진입 시 검토용 Draft PR을 생성한다(GitHub Merge 버튼 비활성화로 실수 머지 차단). Draft 해제(`gh pr ready`)와 스쿼시 머지는 `PR승인` 뒤 `pr-ready`에서만 진행한다.

### 문서·설계 작업

`main`에 PR로 병합하는 모든 문서·설계 변경(정본·절차·기획·백로그 구조 등)도 코드 작업과 동일하게 **`pnpm wf` 경로**(신규 테스트·`game/**` 변경이 없으면 `qa-setup`에서 `skip-test`·`skip-qa`)로 진행한다. PR 전 단순 브레인스토밍·사전 조사·초안 논의만 `wf` 밖에서 진행하며, 불확실할 때만 `/office-hours`·`/plan-ceo-review`를 선택 호출한다. 주요 결정과 경위는 세션 문서에, 바뀐 명세는 정본에 기록한다.

## Cocos Creator 구현 규칙

Cocos Creator 관련 코드·문서 작성 전 반드시 Context7로 공식 문서를 먼저 조회하고 훈련 데이터로 추측하지 않는다(조회 절차: [`ops-environment.md`](docs/development/spec/ops-environment.md) Context7 절). 확인 대상: Canvas 계층 구조, 컴포넌트 생성, SpriteFrame 경로, 좌표계, 레이어 설정, Layout·Widget 동작.

### 에셋 `.meta` 관리 규칙

**`.meta`는 Cocos 에디터만 생성하며 AI는 직접 만들거나 수정하지 않는다.** 편집 잠금 훅이 모든 단계에서 AI의 `.meta` 직접 쓰기를 차단하고, `pnpm wf approve-pr`(`check-meta`)이 커밋 누락을 검사한다. 배경·이유·예외·병합 충돌 대응은 [`ops-cocos-assets.md`](docs/development/spec/ops-cocos-assets.md)를 따른다.

## 도구 스택

**gstack**(제품 워크플로 보조) · **superpowers**(구현 방법론 보조) · **Context7 MCP**(Cocos 공식 문서 조회) 셋을 쓰며, `gstack`·`superpowers`는 상시 호출이 아니라 필요할 때 조건부로 선택한다. 스킬 매핑과 조건부 호출 기준은 [`ops-skill-routing.md`](docs/development/spec/ops-skill-routing.md)가 정본이다.

웹 브라우징은 항상 gstack의 `/browse`(Antigravity에서는 `/gstack-browse`)를 쓴다. `mcp__claude-in-chrome__*` 도구는 사용 금지.
