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
| 보안 점검 (OWASP + STRIDE) | `/cso` (개발 단계 기본 선택 — 사용자 요청 시 실행). 코드를 고친 뒤에는 `/cso --diff --base <커밋>`으로 그 커밋 이후 바뀐 부분만 본다(기준 커밋은 `pnpm wf status`가 보여 준다). gstack이 고장 났으면 멈추고 사용자에게 알린다. 확인을 받은 뒤에만 Claude Code의 `security-review`로 대신한다. 브랜치에서 아직 main에 들어가지 않은 변경을 본다 |
| UI 개선 (코드 리뷰가 아니다) | `/design-review` |
| 복잡한 기능 분해 | `superpowers:brainstorming` |
| 병렬 구현 (worktree) | `superpowers:dispatching-parallel-agents` |

## 스킬 다이어트와 조건부 호출

Claude·Antigravity 공존 기준에서는 외부 워크플로·방법론 스킬을 상시로 부르지 않고, 핵심 규율은 절차 문서에 내장한 채 필요할 때만 조건부로 호출한다.

- **조건부 호출 (공통):** `superpowers:systematic-debugging`은 장애나 반복 실패가 발생했을 때만 호출한다. `/grill-me`는 요구사항 불확실성이 클 때만 해결할 쟁점과 종료 조건을 명시해 선택 호출한다.
- **내장 규율 대체 (공통):** 대형 기획 스킬(`/office-hours`·`/autoplan`)과 `superpowers`의 `executing-plans`·`test-driven-development`·`verification-before-completion`을 매번 불러오지 않고, 절차 문서(`planning.md`·`qa-setup.md`·`implementation.md`·`verification.md`)에 내장된 설계 점검·RED 실패 원인 확인·승인 범위 준수·최신 변경본 실행 증거 확인을 직접 따른다.
- **Antigravity 전용 활성 경로와 명칭:** Antigravity에서는 `gstack` 스킬 이름이 `gstack-*` 접두사(`/gstack-cso`, `/gstack-browse`)로 노출되며, Windows Git Bash 실행과 CLI 도구명 대응은 루트 `GEMINI.md`를 따른다. 상시 활성 경로에는 `gstack-cso`(보안 점검, 요청 시 선택)·`gstack-browse`(브라우저 확인)와 두 스킬이 공유하는 `gstack` 런타임 루트만 남기고, 나머지 미사용 `gstack` 스킬은 삭제하지 않고 `skills-disabled/`로 분리 보관한다(설치·분리 절차는 [`ops-environment.md`](ops-environment.md) §2).

## 독립 코드 리뷰어 스위칭과 자동 폴백

슬라이스마다 독립 코드 리뷰어로 **GPT(`codex exec`)** 또는 **Gemini(독립 서브에이전트)**를 선택할 수 있으며, 확정값은 `pnpm wf set-reviewer`로 `.claude/workflow-state.json` 최상위 선택 필드에 기록한다.

```bash
pnpm wf set-reviewer <gpt|gemini> [--fallback "<사유>"]
pnpm wf set-reviewer --clear
```

1. **기획 단계 선택:** `planning` 말미에 변경 규모와 위험도를 바탕으로 권장 리뷰어(`gpt` 또는 `gemini`)를 안내하고, 사용자 선택을 계획 문서와 `pnpm wf set-reviewer`에 기록한다.
2. **GPT(`codex exec`) 실행:** 구현을 커밋한 뒤 저장소 루트에서 `BASE_SHA`와 `HEAD_SHA`를 확정한다(계산 명령은 [`verification.md`](../workflow/verification.md#필수-게이트--코드-리뷰-pass-review) 참조). 새 읽기 전용 세션은 구현 대화를 이어받지 않으므로 계획 문서 경로와 [`code-reviewer.md`](../templates/code-reviewer.md) 경로를 요청에 포함한다. Windows PowerShell에서는 비-TTY 표준 입력이 열려 있으면 `codex exec`가 입력 대기에서 멈추므로 빈 문자열을 파이프로 넘겨 EOF를 닫는다. 기본 설정은 `-m gpt-6.3-astra -c model_reasoning_effort=high`이며, 소규모 변경·문서 전용 슬라이스·2차 수정 확인 재리뷰에서는 `-c model_reasoning_effort=medium`을 허용한다.

```powershell
"" | codex exec --ephemeral --sandbox read-only -m gpt-6.3-astra -c model_reasoning_effort=high '변경 요약: <짧은 요약>. 요구사항: <계획 문서 경로 또는 요구사항>. 먼저 docs/development/templates/code-reviewer.md를 읽고 그 검토 기준·제외 대상·출력 형식을 그대로 따라 git diff <BASE_SHA> <HEAD_SHA> 전체를 검토하라. 파일은 수정하지 마라.'
```

3. **Gemini(독립 서브에이전트) 실행:** `invoke_subagent`로 새 컨텍스트의 읽기 전용 서브에이전트를 띄워 [`code-reviewer.md`](../templates/code-reviewer.md)의 검토 기준·제외 대상·출력 형식대로 변경 요약·계획 문서·`BASE..HEAD` diff를 검토한다. 1차 코드 리뷰는 메인 실행 세션(`Gemini Helium`)과 다른 상위 모델로 교차 검증하도록 `invoke_subagent` 호출 시 `Model: "Gemini Neon (High)"`을 명시 지정한다. 문서 전용 슬라이스와 2차 수정 확인 재리뷰에서는 `inherit` 유지를 허용하며, `verification` 단계의 최소 추론 수준(`high`)을 유지한다.
4. **Claude Code(독립 서브에이전트) 실행:** 별도 읽기 전용 서브에이전트에 [`code-reviewer.md`](../templates/code-reviewer.md)의 변경 요약·계획 문서·`BASE..HEAD`를 채워 넘겨 검토한다.
5. **GPT → Gemini 자동 폴백:** `codex exec`가 비정상 종료(`exitCode !== 0`)하거나, 할당량·토큰 소진 오류를 내거나, 결론 없이 중간에 잘린 것이 감지되면 아래 형식의 경고 배너를 먼저 출력하고 즉시 Gemini 독립 서브에이전트로 리뷰를 이어간다.
   - 경고 배너: `> [!WARNING]`과 `# 🔄` 제목으로 폴백 사유를 알린다.
   - 상태·문서 기록: `pnpm wf set-reviewer gemini --fallback "<사유>"`를 실행하고, `docs/qa/<feature>-review-issues.md`에도 폴백 사유를 남긴다.
6. **2차 재리뷰 전환 옵션:** 1차 GPT 리뷰 지적을 수정한 뒤 수정 확인용 2차 재리뷰를 돌릴 때는 토큰 절약을 위해 GPT `medium` 또는 Gemini(`inherit`) 전환 옵션을 안내할 수 있다.

구현 세션에서 리뷰가 끝났는지와 대상 커밋을 확인하고 결과를 검증 절차의 리뷰 문서에 옮긴다. 중단되거나 diff를 읽지 못한 리뷰는 다시 실행한다.

사용자가 보안 점검을 요청하면 같은 worktree에서 `/cso`(Antigravity에서는 `/gstack-cso`)가 동작하는 세션에 `pnpm wf status`가 표시한 범위를 넘긴다. 결과를 확인한 뒤 `pass cso`로 기록한다. 실행할 수 없으면 점검을 대기 상태로 두고 위 표의 대체 절차를 따른다.

## 테스트 실행 출력 경량화

- 전체 검증은 `pnpm wf verify`를 사용한다(검사별 1줄 요약 출력).
- 단일 테스트 파일만 따로 실행할 때는 `pnpm exec vitest run <파일> --reporter=dot`으로 출력 토큰을 줄인다.
- `pnpm wf ready-impl`은 `--reporter=dot` 기반 요약 실행기(`.claude/lib/vitest-compact.mjs`)를 사용하고, `check-links`·`check-qa`는 vitest 없이 `.claude/lib/` 판정 모듈(`link-check.mjs`·`qa-doc.mjs`)을 직접 실행한다.

## 도구 스택과의 관계

세 도구는 역할을 나눠 필요할 때 선택해 쓴다. **gstack**은 제품 워크플로(기획 리뷰·설계 검토·QA·보안·배포)를 보조할 때, **superpowers**는 체계적 디버깅·복잡한 기능 분해·병렬 구현 같은 구현 방법론을 보조할 때 조건부로 호출해 쓴다. **Context7 MCP**는 Cocos Creator 공식 문서를 실시간으로 조회한다.

설치 방법은 [`ops-environment.md`](ops-environment.md) §2~§4에 있다. 설치 후에는 에이전트(Claude Code·Antigravity)를 재시작하거나 새 세션을 연다.

웹 브라우징은 항상 gstack의 `/browse`(Antigravity에서는 `/gstack-browse`)를 쓴다. `mcp__claude-in-chrome__*` 도구는 쓰지 않는다.

## 기각된 대안

- **GPT 코드 리뷰어에 `gpt-6.2-astra` 유지** (2026-12-20 반전) — 동일 단가에서 응답 속도와 코딩 지표가 향상된 `gpt-6.3-astra`로 교체
- **Gemini 1차 코드 리뷰 서브에이전트에 `inherit` 기본값 유지** (2026-12-20 반전) — `Gemini Helium` 메인 세션과 동일 모델로 자체 검증되는 한계 해소
