# 스킬 라우팅

> 이 상황에 어떤 스킬을 쓰나

- **최초 작성:** 2026-08-12
- **상태:** CONFIRMED

---

스킬 전체 목록은 세션이 열릴 때 자동으로 로드되므로 여기에 다시 적지 않는다. 이 문서에 적는 것은 **이름만으로 용도가 분명하지 않은 것들의 매핑**뿐이다. 아래 표의 스킬은 상시 호출 의무가 아니며, 조건부 선택과 내장 규율 대체 기준은 다음 절을 따른다.

| 하려는 일 | 스킬 |
|---|---|
| 제품 아이디어·브레인스토밍 | `/office-hours` |
| 전략·범위 결정 | `/plan-ceo-review` |
| 아키텍처 설계 | `/plan-eng-review` |
| 디자인 리뷰 | `/design-consultation` 또는 `/plan-design-review` |
| 전체 리뷰 파이프라인 | `/autoplan` |
| 버그·에러 디버깅 | `/investigate` |
| 보안 점검 (OWASP + STRIDE) | [`security-auditor.md`](../templates/security-auditor.md) (요청 시 선택 심층 감사). 코드 리뷰 기본선과 별개로 독립 읽기 전용 에이전트(기본 Gemini 서브에이전트, 선택 시 `codex exec` 또는 Claude 서브에이전트)에 신뢰 경계·공급망·실행 환경 감사를 요청한다. 유효한 `cso_commit`이 있을 때만 `pnpm wf status`의 `git diff <커밋>..HEAD` 범위로 증분 재점검한다 |
| UI 개선 (코드 리뷰가 아니다) | `/design-review` |
| 복잡한 기능 분해 | `superpowers:brainstorming` |
| 병렬 구현 (worktree) | `superpowers:dispatching-parallel-agents` |

## 스킬 다이어트와 조건부 호출

Claude·Antigravity 공존 기준에서는 외부 워크플로·방법론 스킬을 상시로 부르지 않고, 핵심 규율은 절차 문서에 내장한 채 필요할 때만 조건부로 호출한다.

- **조건부 호출 (공통):** `superpowers:systematic-debugging`은 장애나 반복 실패가 발생했을 때만 호출한다. `planning` 단계의 설계 스킬 선택 기준은 아래 [「`planning` 설계 스킬 자율 판단」](#planning-설계-스킬-자율-판단)을 따른다.
- **내장 규율 대체 (공통):** 구현·검증 단계의 `superpowers`(`executing-plans`·`test-driven-development`·`verification-before-completion`)와 단순 작업의 기획 절차는 매번 외부 스킬을 불러오지 않고, 각 절차 문서(`planning.md`·`qa-setup.md`·`implementation.md`·`verification.md`)에 내장된 규율을 직접 따른다.
- **Antigravity 전용 활성 경로와 명칭:** Antigravity에서는 `gstack` 스킬 이름이 `gstack-*` 접두사(`/gstack-browse`, `/gstack-plan-eng-review` 등)로 노출되며, Windows Git Bash 실행과 CLI 도구명 대응은 루트 `GEMINI.md`를 따른다. 상시 활성 경로에는 `gstack-browse`(브라우저 확인)·`gstack` 런타임 루트와 `planning` 설계 스킬 5종(`gstack-plan-eng-review`·`gstack-plan-design-review`·`gstack-design-consultation`·`gstack-office-hours`·`gstack-plan-ceo-review`, 총 7개)을 유지한다. 사용하지 않는 나머지 `gstack` 스킬만 삭제하지 않고 `skills-disabled/`로 분리 보관한다(설치·분리 절차는 [`ops-environment.md`](ops-environment.md) §2).

## planning 설계 스킬 자율 판단

`planning` 단계에서 백로그 확인을 마치면, AI가 작업의 불확실성·변경 범위·아키텍처나 UI 위험도를 평가해 아래 표에서 방식 하나(내장 점검 직행 또는 설계 스킬 1종)를 스스로 결정한다. 선택한 방식과 1~2문장 이유를 먼저 알린 뒤 사용자 확인을 기다리지 않고 바로 진행한다. 매번 확인 게이트를 두면 단순 작업에서도 흐름이 끊기기 때문이다. 사용자가 다른 방식을 지시할 때만 즉시 바꾼다.

| 작업 특성 | 선택 방식 |
|---|---|
| 요구사항·계약·변경 경로가 이미 명확한 소형 슬라이스, 단순 버그 수정, 정형 문서·규칙 갱신, 직전 분할에서 사양이 잠긴 후속 슬라이스 | 내장 설계 점검 직행(스킬 없음) |
| 여러 모듈에 걸친 코어 로직·데이터 계약·상태 머신·저장/복구/실패 경계·워크플로/인프라 도구 변경처럼 엣지 케이스와 아키텍처 허점 점검이 중요한 작업 | `/plan-eng-review` (Antigravity: `gstack-plan-eng-review`) |
| 요구사항이나 모듈 경계가 아직 덩어리 상태여서 대안 탐색과 기능 분해가 먼저 필요한 작업 | `superpowers:brainstorming` |
| 신규 UI 화면·HUD·레이아웃·디자인 시스템 방향을 설계하는 작업 | `/plan-design-review` 또는 `/design-consultation` (Antigravity: `gstack-plan-design-review`·`gstack-design-consultation`) |
| 기능의 필요성·범위 확장/축소·제품 방향 자체가 모호한 큰 기획 작업 | `/office-hours` 또는 `/plan-ceo-review` (Antigravity: `gstack-office-hours`·`gstack-plan-ceo-review`) |
| 제품·디자인·엔지니어링 리뷰를 한꺼번에 거쳐야 하는 대형 이정표 설계(PR 비대화 위험이 크므로 설계 완료 후 PR 분할을 전제) | `/autoplan` (Antigravity: `gstack-autoplan`) |
| 요구사항 모호성이 큰데 짧은 집중 문답으로 쟁점을 좁힐 때(해결할 쟁점과 종료 조건 명시) | `/grill-me` |

- **비활성 스킬 폴백:** 현재 세션의 활성 스킬 목록에 없는 `gstack` 스킬이 적합해 보여도 억지로 우회하지 않는다. 해당 스킬이 비활성 상태라 `planning.md` 내장 점검(또는 활성 대체 스킬 `superpowers:brainstorming`)으로 진행한다고 알린 뒤 이어간다.
- **사용자 전용 `/grill-me` 폴백:** Antigravity에서 `/grill-me`는 사용자 전용 슬래시 명령어라 AI가 직접 호출할 수 없다. 이 경우 해결할 쟁점과 종료 조건을 밝히고 내장 집중 문답을 바로 시작하거나, 사용자가 직접 `/grill-me`를 실행하도록 안내한다.

## 사용자 선택지 쉬운 설명 원칙

`planning` 단계의 모든 의사결정 질문(설계 스킬 내부 질문, 아키텍처 대안, PR 분할안, 리뷰 모델 레벨·리뷰어 변경 등)에 아래 4요소를 적용한다. 전문 용어와 짧은 한 줄 요약만 제시하면 사용자가 선택지 간 차이를 바로 이해하지 못해 재설명 요청이 반복되기 때문이다.

1. **결정 배경(1~2문장):** 전문 용어 없이 이 선택이 게임이나 작업 흐름에서 무엇을 바꾸는지 먼저 적는다.
2. **선택지별 쉬운 풀이:** 각 선택지마다 실제로 하는 일(식별자·전문 용어는 일상어로 풀거나 괄호 설명을 덧붙임), 장점과 단점(시간·복잡도·위험·제약), 어떤 상황에 맞는지 짧은 상황 예시(필요한 경우)를 적는다.
3. **추천안과 근거:** 어떤 선택을 추천하는지와 그 이유를 한 문장으로 밝힌다.
4. **외부 스킬 우선 적용:** `gstack-*`나 `superpowers:*` 스킬이 축약된 선택지 형식을 지시하더라도, 사용자에게 묻는 모든 선택지는 이 원칙을 우선 적용한다.

## 독립 코드 리뷰어 스위칭과 자동 폴백

기본 독립 코드 리뷰어는 **Gemini(독립 서브에이전트)** 단일로 고정하며, AI가 변경 중요도를 평가해 `invoke_subagent`의 `Model` 레벨을 자동 선택한다. 사용자가 명시적으로 GPT(`codex exec`) 리뷰를 요청할 때만 `pnpm wf set-reviewer gpt`로 전환하며, `set-reviewer` CLI와 폴백 경로는 추후 복귀용으로 유지한다(확정값은 `.claude/workflow-state.json` 최상위 선택 필드에 기록한다).

```bash
pnpm wf set-reviewer <gpt|gemini> [--fallback "<사유>"]
pnpm wf set-reviewer --clear
```

### 중요도별 Gemini 모델 레벨 자동 선택 기준

| `invoke_subagent` `Model` | 선택 기준 |
|---|---|
| `"Gemini Neon (XHigh)"` | 코어 전투·상태 머신, 세이브·복구·데이터 계약, 보안 경계, 핵심 변경 5개 이상 또는 250줄 이상, 정본 규칙 대개편 |
| `"Gemini Neon (High)"` | 일반 기능 추가·버그 수정, 소~중형 변경, UI·데이터 조정 |
| `"inherit"` | 문서 전용 슬라이스, 1차 지적 반영 확인용 2차 재리뷰 |

- **경계 판정:** 변경이 여러 등급 조건에 걸치면 더 높은 모델 레벨을 선택한다(예: 250줄 미만이어도 세이브 데이터 계약이나 보안 경계를 바꾸면 `"Gemini Neon (XHigh)"`). 1차 지적을 반영하며 코어 설계나 보안 경계를 크게 다시 작성한 경우에도 단순 확인용 재리뷰로 보지 않고 해당 중요도 등급(`High` 또는 `XHigh`)을 유지한다.
- **`"inherit"`을 쓰는 이유:** Antigravity의 `.agents/hooks/thinking-gate-agy.mjs`가 `verification` 단계에서 `high` 미만의 생각 레벨을 차단하므로, 경량 검토에서도 `Medium`을 직접 지정하지 않고 메인 실행 세션의 모델과 최소 추론 수준(`high`)을 물려받는 `"inherit"`을 지정한다.
- **도구 인자 표기 주의:** [`workflow/README.md`](../workflow/README.md)의 정식 표시명(`Gemini 4 Neon`)과 달리 `invoke_subagent`의 `Model` 열거값은 `"4"`가 없는 `"Gemini Neon (XHigh)"` · `"Gemini Neon (High)"` 문자열을 그대로 사용한다.

### 실행 절차

1. **기획 단계 모델 레벨 제안:** `planning` 말미에 AI가 변경 위험도와 규모를 평가해 위 표에서 권장 Gemini 모델 레벨을 정해 계획 문서에 적고 안내한다. 기본값이 Gemini이므로 리뷰어 종류(`gpt`·`gemini`)를 매번 묻지 않으며, 사용자가 다른 모델 레벨이나 `gpt` 전환을 원할 때만 조정한다(`gpt` 선택 시 `pnpm wf set-reviewer gpt`로 기록하고, 기본 Gemini도 명시 기록이 필요하면 `pnpm wf set-reviewer gemini`를 남긴다).
2. **Gemini(독립 서브에이전트) 실행 (기본):** 구현을 커밋한 뒤 저장소 루트에서 `BASE_SHA`와 `HEAD_SHA`를 확정한다(계산 명령은 [`verification.md`](../workflow/verification.md#필수-게이트--코드-리뷰-pass-review) 참조). `invoke_subagent`로 새 컨텍스트의 읽기 전용 서브에이전트를 띄워 [`code-reviewer.md`](../templates/code-reviewer.md)의 검토 기준·제외 대상·출력 형식대로 변경 요약·계획 문서·`BASE..HEAD` diff를 검토한다. `Model` 인자에는 위 표에서 판정한 값을 명시 지정해, 1차 코드 변경 리뷰에서는 메인 실행 세션과 다른 상위 모델(`Gemini Neon`)로 교차 검증하고 문서 전용 슬라이스와 단순 확인용 2차 재리뷰에서만 `"inherit"`을 허용한다.
3. **Claude Code(독립 서브에이전트) 실행:** 별도 읽기 전용 서브에이전트에 [`code-reviewer.md`](../templates/code-reviewer.md)의 변경 요약·계획 문서·`BASE..HEAD`를 채워 넘겨 검토한다.
4. **GPT(`codex exec`) 실행 (선택 옵션 — 기본 비활성):** 사용자가 명시적으로 `gpt` 리뷰를 요청(`pnpm wf set-reviewer gpt`)한 경우에만 실행한다. 새 읽기 전용 세션은 구현 대화를 이어받지 않으므로 계획 문서 경로와 [`code-reviewer.md`](../templates/code-reviewer.md) 경로를 요청에 포함한다. Windows PowerShell에서는 비-TTY 표준 입력이 열려 있으면 `codex exec`가 입력 대기에서 멈추므로 빈 문자열을 파이프로 넘겨 EOF를 닫는다. 기본 설정은 `-m gpt-6.3-astra -c model_reasoning_effort=high`이며, 소규모 변경·문서 전용 슬라이스·2차 수정 확인 재리뷰에서는 `-c model_reasoning_effort=medium`을 허용한다.

```powershell
"" | codex exec --ephemeral --sandbox read-only -m gpt-6.3-astra -c model_reasoning_effort=high '변경 요약: <짧은 요약>. 요구사항: <계획 문서 경로 또는 요구사항>. 먼저 docs/development/templates/code-reviewer.md를 읽고 그 검토 기준·제외 대상·출력 형식을 그대로 따라 git diff <BASE_SHA> <HEAD_SHA> 전체를 검토하라. 파일은 수정하지 마라.'
```

5. **GPT → Gemini 자동 폴백 (GPT 선택 시):** `codex exec`가 비정상 종료(`exitCode !== 0`)하거나, 할당량·토큰 소진 오류를 내거나, 결론 없이 중간에 잘린 것이 감지되면 아래 형식의 경고 배너를 먼저 출력하고 즉시 Gemini 독립 서브에이전트로 리뷰를 이어간다.
   - 경고 배너: `> [!WARNING]`과 `# 🔄` 제목으로 폴백 사유를 알린다.
   - 상태·문서 기록: `pnpm wf set-reviewer gemini --fallback "<사유>"`를 실행하고, `docs/qa/<feature>-review-issues.md`에도 폴백 사유를 남긴다.
6. **2차 재리뷰 전환 옵션 (GPT 선택 시):** 1차 GPT 리뷰 지적을 수정한 뒤 수정 확인용 2차 재리뷰를 돌릴 때는 토큰 절약을 위해 GPT `medium` 또는 기본 Gemini(`"inherit"`) 전환 옵션을 안내할 수 있다.

구현 세션에서 리뷰가 끝났는지와 대상 커밋을 확인하고 결과를 검증 절차의 리뷰 문서에 옮긴다. 중단되거나 diff를 읽지 못한 리뷰는 다시 실행한다.

### 독립 보안 감사 호출 (요청 시 선택)

상시 코드 리뷰([`code-reviewer.md`](../templates/code-reviewer.md))의 보안 기본선과 달리, 신뢰 경계·OWASP·STRIDE 위협 모델링·공급망 점검이 필요할 때만 사용자가 요청해 실행한다. 감사 기준과 출력 형식은 [`security-auditor.md`](../templates/security-auditor.md)가 소유한다.

1. **범위 확정:** `pnpm wf status`의 「다음 보안 감사 (요청 시)」 줄과 `cso` 대상 변경 파일을 확인한다. 유효한 기준 커밋이 있어 `git diff <cso_commit>..HEAD`가 출력되면 증분 재점검 범위를 그대로 사용하고, `전체 (기록 없음)`이거나 기준 커밋이 무효이면 `BASE_SHA`(`git merge-base origin/main HEAD`)와 `HEAD_SHA`(`git rev-parse HEAD`)로 전체 감사 범위(`BASE_SHA..HEAD_SHA`)를 확정한다. 최초 감사 중 필수 이슈를 수정할 때는 아직 `pass cso`를 실행하지 않았으므로 수정 뒤에도 전체 감사 범위로 재점검한다.
2. **Gemini · Claude Code(독립 서브에이전트) 실행 (기본):** 새 컨텍스트의 읽기 전용 서브에이전트에 [`security-auditor.md`](../templates/security-auditor.md)와 변경 요약·계획 문서·감사 방식·감사 범위·`cso` 대상 파일 요약을 넘긴다. Gemini 심층 보안 감사는 보안 경계를 다루므로 1차 전체 감사에 `Model: "Gemini Neon (XHigh)"`을 기본으로 지정하며, 경미한 범위나 수정 확인용 증분 재점검에서는 `"Gemini Neon (High)"` 또는 `"inherit"`을 허용한다.
3. **GPT(`codex exec`) 실행 (선택 옵션 — 기본 비활성):** 사용자가 명시적으로 `gpt`를 요청한 경우에만 실행한다. 새 읽기 전용 세션은 구현 대화를 이어받지 않으므로 템플릿 경로, 계획 문서 경로, 감사 방식(`전체 감사`·`증분 재점검`), 감사 범위를 요청에 포함한다. Windows PowerShell에서는 빈 문자열을 파이프로 넘겨 비-TTY 입력 대기를 닫는다. 1차 심층 감사는 `high`를 기본으로 두고, 수정 확인용 증분 재점검에서는 `medium`을 허용한다.

```powershell
"" | codex exec --ephemeral --sandbox read-only -m gpt-6.3-astra -c model_reasoning_effort=high '변경 요약: <짧은 요약>. 요구사항: <계획 문서 경로 또는 요구사항>. 감사 방식: <전체 감사|증분 재점검>. 대상 변경: <cso 대상 파일 요약>. 먼저 docs/development/templates/security-auditor.md를 읽고 그 감사 절차·검토 기준·심각도·출력 형식을 그대로 따라 <AUDIT_SCOPE>와 관련 인접 경계 파일을 감사하라. 파일은 수정하지 마라.'
```

4. **자동 폴백과 기록:** GPT 비정상 종료·할당량 소진 시 Gemini 독립 서브에이전트로 전환하는 폴백 원칙은 위 코드 리뷰 절을 따른다. 감사 결과는 리뷰어 종류와 무관하게 `docs/qa/<feature>-security-issues.md`에 기록하고, 필수 수정 항목이 없거나 모두 수정·재점검된 뒤 `pnpm wf pass cso`로 기록한다.

## 테스트 실행 출력 경량화

- 전체 검증은 `pnpm wf verify`를 사용한다(검사별 1줄 요약 출력).
- 단일 테스트 파일만 따로 실행할 때는 `pnpm exec vitest run <파일> --reporter=dot`으로 출력 토큰을 줄인다.
- `pnpm wf ready-impl`은 `--reporter=dot` 기반 요약 실행기(`.claude/lib/vitest-compact.mjs`)를 사용하고, `check-links`·`check-qa`는 vitest 없이 `.claude/lib/` 판정 모듈(`link-check.mjs`·`qa-doc.mjs`)을 직접 실행한다.

## 컨텍스트 절감 — 경량 조회와 조사 서브에이전트

초반 탐색이나 마무리 단계에서 큰 파일 원문을 대화에 통째로 실으면 이후 모든 턴마다 재전송되면서 작업 가능 길이를 줄이고 긴 입력에서 판단 정확도를 떨어뜨린다. 반대로 짧은 조회까지 서브에이전트로 넘기거나 여러 개를 병렬로 실행하면 새 세션마다 시스템 지침과 도구 설명을 다시 읽어야 해 전체 토큰 소모가 오히려 늘어난다. 아래 기준은 메인 대화의 누적 부담과 서브에이전트 실행 비용 사이에서 균형을 맞추기 위한 규칙이다.

### 탐색·후보 조사의 부분 읽기 원칙과 예외

- **적용 범위와 기준:** 탐색과 후보 조사에서는 `200줄` 이상 또는 UTF-8 `15,000 B` 이상인 파일을 통째로 읽지 않고, 키워드 검색이나 `gbrain`으로 위치를 찾은 뒤 필요한 줄 범위만 부분 읽기한다. 검색 결과가 많으면 파일명·줄 번호·일치 건수부터 확인하고 필요한 구간만 확장한다. 검색 결과가 비어 있다는 이유만으로 구현이나 규칙이 없다고 단정하지 않고 [`ops-gbrain.md`](ops-gbrain.md) §6.1의 최신성 확인 기준을 따른다.
- **상위 예외:** `CLAUDE.md`가 작성 전 항상 읽도록 정한 필수 독서 정본, 안전 규칙, 사용자가 요청한 전수 검토, 정확한 판단에 필요한 원문 확인은 크기 기준보다 우선한다.
- **백로그·아카이브 표 규칙:** 보관 백로그와 아카이브 표는 한 행이 길어 줄 수가 적어도 용량이 크므로, 파일 크기와 관계없이 키워드 검색과 줄 범위 부분 읽기를 적용한다.

### 단일 조사 서브에이전트 위임 판정 순서 (0단계·`planning` 조건부)

아래 4단계를 순서대로 적용해 위임 여부를 가른다.

1. 단일 심볼 검색과 짧은 사실 확인은 메인 세션에서 직접 처리한다.
2. 키워드 검색 결과로 읽어야 할 파일과 줄 범위를 먼저 좁힌다.
3. 범위를 좁힌 뒤에도 여러 파일의 전수 대조가 필요하고 대상 파일이 `5개` 이상이거나 읽어야 할 범위가 합계 `30 KB` 이상(초기 운영 기준)이면 **단일** 읽기 전용 조사 서브에이전트 위임을 검토한다. 병렬 다중 위임은 토큰 소모를 크게 늘리므로 지양한다.
4. 예상 요약·교차 검증 비용이 직접 조회보다 크면 메인 세션에서 직접 처리한다.

- **역할·모델·권한 경계:** 서브에이전트에는 사실 수집(파일 경로·줄 번호·문자열·수치 발췌)만 맡기고 설계 판단은 메인 세션이 수행한다. 모델은 현재 단계의 최소 생각 레벨을 충족하는 환경 기본 설정(`inherit` 등)을 따르며, 도구명 대응은 Antigravity `GEMINI.md` 2번 규칙을 따른다. 읽기 전용 샌드박스가 보장되지 않는 환경도 있으므로 모든 조사 요청에 파일 변경·워크플로 전이·쓰기 명령 금지를 명시하고, 읽기 전용 권한이나 단계 제약을 보장할 수 없으면 메인 세션에서 검색·부분 읽기로 직접 처리한다.
- **반환 상한과 교차 확인:** 요약은 가능한 한 짧게 작성하되 최대 `2,000토큰`을 목표로 한다. 결론·파일 경로·줄 번호와 함께 확인한 범위·미확인 파일·불확실한 결론·상충하는 근거를 적는다. 설계 결론을 좌우하는 수치·안전 조건과 실제 편집 대상 구간은 요약이 명확해 보여도 메인 세션이 현재 파일에서 직접 확인한다.

### `pr-ready` 백로그·아카이브 부분 읽기 패턴

상태 확정 시 활성 대기열과 보관 백로그에서 본문 언급과 구분해 실제 항목 행의 위치만 키워드 검색으로 찾는다. 아카이브 파일은 전체 본문을 읽지 않고 머리말과 기존 첫 항목 또는 최신 묶음만 부분 읽기해 삽입 위치를 확인하며, 중복 여부는 아카이브 전체에서 대상 ID의 실제 항목 시작 부분만 키워드 검색으로 확인한 뒤 편집한다.

## 도구 스택과의 관계

세 도구는 역할을 나눠 필요할 때 선택해 쓴다. **gstack**은 제품 워크플로(기획 리뷰·설계 검토·QA·배포)를 보조할 때, **superpowers**는 체계적 디버깅·복잡한 기능 분해·병렬 구현 같은 구현 방법론을 보조할 때 조건부로 호출해 쓴다. **Context7 MCP**는 Cocos Creator 공식 문서를 실시간으로 조회한다.

설치 방법은 [`ops-environment.md`](ops-environment.md) §2~§4에 있다. 설치 후에는 에이전트(Claude Code·Antigravity)를 재시작하거나 새 세션을 연다.

웹 브라우징은 항상 gstack의 `/browse`(Antigravity에서는 `/gstack-browse`)를 쓴다. `mcp__claude-in-chrome__*` 도구는 쓰지 않는다.

## 기각된 대안

- **GPT 코드 리뷰어에 `gpt-6.2-astra` 유지** (2026-12-20 반전) — 동일 단가에서 응답 속도와 코딩 지표가 향상된 `gpt-6.3-astra`로 교체
- **Gemini 1차 코드 리뷰 서브에이전트에 `inherit` 기본값 유지** (2026-12-20 반전) — `Gemini Helium` 메인 세션과 동일 모델로 자체 검증되는 한계 해소
- **조사 서브에이전트 병렬 다중 위임 및 `planning` 단계 경량 모델(`flash`) 강제 지정** (2026-12-22) — 병렬 위임은 시스템 지침 재적재로 총 토큰 소모를 크게 늘리고, `planning` 단계에서 `flash` 지정은 `thinking-gate-agy.mjs` 최소 레벨(`xhigh`) 차단에 걸려 실행할 수 없음
- **매 planning 진입마다 설계 스킬 선택을 묻고 대기하는 게이트 도입** (2026-12-27) — 단순 작업에서도 확인 턴을 늘려 흐름을 끊으므로, AI 자율 결정 후 사유 고지·즉시 진행(이의 시 사용자 개입) 채택
- **`/cso`(`gstack-cso`) 전용 보안 스킬 유지** (2026-12-28 반전) — 업스트림 `gstack` 1.116.0.0(PR #4833)에서 공식 제거되어 독립 읽기 전용 일반 보안 감사 요청으로 대체
- **매 슬라이스 `gpt`·`gemini` 리뷰어 선택 기본화 및 Gemini 1차 리뷰 `High` 단일 고정** (2026-12-31 반전) — 매 기획마다 리뷰어 종류 문답 비용이 들고 고위험 코어·보안 변경에 `XHigh`가 자동 선택되지 않아, Gemini 단일 기본과 중요도별 3단 모델 레벨 자동 선택으로 전환(`codex exec`와 `set-reviewer`는 선택 옵션으로 유지)
