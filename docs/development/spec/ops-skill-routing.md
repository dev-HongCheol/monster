# 스킬 라우팅

> 이 상황에 어떤 스킬을 쓰나

- **최초 작성:** 2026-08-12
- **상태:** CONFIRMED
- **이력:** 2026-11-30 — Codex의 독립 코드 리뷰와 보안 점검 경로를 추가했다. · 2026-08-12 — 신설(`CLAUDE.md` 「Skill routing」 절에서 이전)

---

스킬 전체 목록은 세션이 열릴 때 자동으로 로드되므로 여기에 다시 적지 않는다. 이 문서가 드는 것은 **이름만으로 용도가 분명하지 않은 것들의 매핑**뿐이다.

| 하려는 일 | 스킬 |
|---|---|
| 제품 아이디어·브레인스토밍 | `/office-hours` |
| 전략·스코프 결정 | `/plan-ceo-review` |
| 아키텍처 설계 | `/plan-eng-review` |
| 디자인 리뷰 | `/design-consultation` 또는 `/plan-design-review` |
| 전체 리뷰 파이프라인 | `/autoplan` |
| 버그·에러 디버깅 | `/investigate` |
| 보안 점검 (OWASP + STRIDE) | `/cso`. 코드를 고친 뒤에는 `/cso --diff --base <커밋>`으로 그 커밋 이후 바뀐 부분만 본다(기준 커밋은 `pnpm wf status`가 보여 준다). gstack이 고장 났으면 멈추고 사용자에게 알린다. 확인을 받은 뒤에만 Claude Code의 `security-review`로 대신한다. 브랜치에서 아직 main에 들어가지 않은 변경을 본다 |
| UI 개선 (코드 리뷰가 아니다) | `/design-review` |
| 복잡한 기능 분해 | `superpowers:brainstorming` |
| 병렬 구현 (worktree) | `superpowers:dispatching-parallel-agents` |

## Codex에서 독립 코드 리뷰를 요청하는 방법

구현을 커밋한 뒤 저장소 루트에서 `git merge-base origin/main HEAD`와 `git rev-parse HEAD`로 분기점과 리뷰 커밋을 확정한다. 아래 명령의 꺾쇠 부분을 실제 SHA와 계획 문서 경로로 바꾼다. 계획 문서가 없는 문서 작업이면 요구사항을 직접 적는다. 새 읽기 전용 세션은 구현 대화를 이어받지 않으므로 리뷰에 필요한 요구사항을 요청에 포함한다.

```sh
codex exec --ephemeral --sandbox read-only -m gpt-6.2-astra -c model_reasoning_effort=high "요구사항: <계획 또는 요구사항>. git diff <BASE_SHA> <HEAD_SHA>로 변경 전체를 검토하라. 요구사항 누락, 버그, 타입 안전성, 비밀값 노출을 확인하라. 각 지적에 심각도, 파일과 줄, 근거와 영향을 적고 비밀값은 가려라. 지적이 없으면 그 결과와 확인 범위를 적어라. 파일은 수정하지 마라."
```

구현 세션에서 리뷰가 끝났는지와 대상 커밋을 확인하고 결과를 검증 절차의 리뷰 문서에 옮긴다. 중단되거나 diff를 읽지 못한 리뷰는 다시 실행한다.

보안 점검이 적용되면 같은 worktree에서 `/cso`가 동작하는 세션에 `pnpm wf status`가 표시한 범위를 넘긴다. 결과를 확인한 뒤에만 `pass cso`를 기록한다. 실행할 수 없으면 점검을 대기 상태로 두고 위 표의 대체 절차를 따른다.

## 도구 스택과의 관계

세 도구가 서로 다른 구간을 든다. **gstack**은 제품 워크플로(기획 리뷰·설계 검토·QA·보안·배포)라 기획부터 배포까지 전 구간에서 쓰고, **superpowers**는 구현 방법론(TDD·작은 태스크·subagent 병렬 개발)이라 코드를 쓰기 시작하는 시점에 켠다. **Context7 MCP**는 Cocos Creator 공식 문서를 실시간으로 조회한다.

설치 방법은 [`ops-environment.md`](ops-environment.md) § 3에 있다. 설치 후에는 Claude Code를 재시작해야 한다.

웹 브라우징은 항상 gstack의 `/browse`를 쓴다. `mcp__claude-in-chrome__*` 도구는 쓰지 않는다.
