# 0단계·`planning`·`pr-ready` 컨텍스트 절감 지침 정리 (`F177` · `F165`)

- **작성일:** 2026-12-21
- **브랜치:** `feat/context-trim-guidelines`
- **상태:** 계획 검토 중
- **대상 항목:** `F177` (0단계·`planning` 컨텍스트 절감 — 경량 조회 원칙 및 횡단 조사 서브에이전트 분리), `F165` (`pr-ready` 컨텍스트 절감 및 부분 읽기 지침 정리)
- **정본:** [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`workflow/planning.md`](../workflow/planning.md) · [`workflow/implementation.md`](../workflow/implementation.md) · [`workflow/pr-ready.md`](../workflow/pr-ready.md) — 탐색·조사 단계의 부분 읽기 기준과 단일 조사 서브에이전트 위임 규칙을 신설하고, `planning`·`implementation`·`pr-ready` 절차 문서에 반영한다
- **독립 코드 리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, 문서·소규모 슬라이스 `medium` 허용) — 사용자 확정 (`node .claude/workflow.mjs set-reviewer gpt` 기록 완료)

---

## 1. 문제와 목표

### 1-1. 문제

워크플로 초반(0단계·`planning`)과 마무리(`pr-ready`)에서 불필요한 파일 전체 읽기가 반복되어 대화 컨텍스트가 빠르게 소모된다. 이 프로젝트는 컨텍스트 사용량이 35%에 닿으면 새 세션으로 전환하는 규칙을 두므로, 초반에 쌓인 원문은 이후 모든 턴마다 재전송되면서 작업 가능 길이를 직접 깎고 긴 입력에서 정확도가 떨어지는 현상(Context Rot)을 앞당긴다.

1. **0단계·`planning`의 대형 파일 전체 읽기와 횡단 조사 누적 (`F177`):** `CLAUDE.md`의 0단계 안내에는 `next-up.md` 우선 조회와 보관 백로그 키워드 검색이 적혀 있지만, 탐색·후보 조사에서 큰 문서나 코드를 통째로 읽지 않게 막는 기준이 없다. 특히 보관 백로그(`backlog-implement.md` 143줄·49,675 B, `backlog-docs.md` 78줄·14,462 B)처럼 표 행이 긴 파일은 줄 수가 200줄 미만이어도 용량이 크다. 또한 `planning`에서 여러 정본·세션·테스트 파일을 가로질러 조사할 때 메인 세션이 원문을 전부 열면 수만 바이트가 대화에 남는다. 반대로 짧은 조회까지 서브에이전트로 넘기거나 병렬로 여러 개 띄우면 새 세션을 시작할 때마다 시스템 지침과 도구 설명을 다시 읽어야 해 총 토큰 소모가 오히려 늘어난다.
2. **`pr-ready`의 `ops-gbrain.md` 반복 열람과 구 수동 절차 잔존 (`F165`):** [`workflow/pr-ready.md`](../workflow/pr-ready.md) §3이 [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) §6.2 링크만 두고 실행 명령을 적지 않아, 머지할 때마다 387줄(26,938 B)짜리 정본을 다시 열게 된다. 더구나 §3 본문에 과거 수동 절차 문구("`gbrain serve`를 내렸다가")가 남아 있어, 잠금 종료와 동기화를 자동 처리하는 현재 일괄 스크립트(`.claude/lib/gbrain-sync.mjs`) 동작과 어긋난다.
3. **`pr-ready` 백로그·아카이브 상태 확정 시 전체 읽기 (`F165`):** [`workflow/pr-ready.md`](../workflow/pr-ready.md) §1에서 보관 백로그의 완료 행을 빼고 아카이브로 한 줄 옮길 때 부분 읽기 지침이 없어, 대형 백로그나 누적된 아카이브 파일 전체를 여는 습관이 생기기 쉽다.
4. **복사된 컨텍스트 35% 안내 문구 불일치:** `CLAUDE.md`는 `/compact`를 지양하고 새 세션으로 전환하라고 적고 있지만, [`workflow/planning.md`](../workflow/planning.md)와 [`workflow/implementation.md`](../workflow/implementation.md)의 나가는 게이트 문구에는 과거 표현(`/compact`나 새 세션)이 그대로 남아 있다.

### 1-2. 성공 기준

- 탐색·후보 조사 단계의 경량 조회·부분 읽기 기준(적용 범위와 필수 독서 예외 포함)과 단일 읽기 전용 조사 서브에이전트 위임 판정 순서·요약 상한·실패 시 처리를 정본 한 곳([`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md))에 단일 진실로 확정한다.
- `CLAUDE.md` 0단계 절과 [`workflow/planning.md`](../workflow/planning.md) 설계 점검 항목은 구체 임계치를 복제하지 않고 원칙 지시와 정본 앵커 링크만 두며(`docs-references.md` §3-1·§3-3 준수), `planning.md`와 [`workflow/implementation.md`](../workflow/implementation.md)의 35% 전환 문구를 `CLAUDE.md`와 일치시킨다.
- `GEMINI.md` 2번 도구명 대응 규칙에 `Explore` 대응을 보강해 Antigravity 전용 도구 대응의 단일 소유권을 유지한다.
- [`workflow/pr-ready.md`](../workflow/pr-ready.md) §1에 백로그·아카이브 부분 읽기 및 중복 방지 지침을 추가하고, §3에 `node .claude/lib/gbrain-sync.mjs` 단독 실행 명령과 평상시 `ops-gbrain.md` §6.2를 열지 않아도 안전하게 마무리할 수 있는 최소 안전 조건(미설치 건너뛰기, 실패 처리, MCP `sync_brain` 우회 금지, 삭제 파일 잔존 정리, 재연결·새 세션 폴백, `last_sync_at`·`last_commit` 판정)을 명시하며 구 수동 종료 문구를 제거한다.
- 기존 문서 크기·예산 상한(`GEMINI.md` 확장 후 24,000 B, 의무 독서 38,000자, 배달 절차 문서 6종 합계 13,575자)을 기존 회귀 테스트(`ClaudeMdSplit.test.ts`)로 모두 통과한다.
- 절(section) 단위 추출과 백틱·공백 정규화를 사용하는 경량 정적 계약 테스트(`tests/workflow/ContextTrimGuidelines.test.ts`)를 추가하고, `pnpm wf verify`와 `pnpm wf check-links`가 통과한다.

### 1-3. 범위 밖 (비목표)

- `docs/development/workflow/user-verification.md`와 `AGENTS.md`는 이번 항목의 직접 수정 대상이 아니며 기존 포인터 구조를 그대로 유지한다(절차 문서 글자 수 예산 보존).
- `F165` 최초 등록 당시 함께 거론된 기존 보관 백로그 요약 행 일괄 축약은 `P-1a` 2계층 백로그(`next-up.md`) 도입으로 `planning` 전체 읽기 부담이 이미 해소되었으므로 이번 범위에서 제외한다.
- Antigravity `thinking-gate-agy.mjs` 훅이 서브에이전트에도 단계 최소 생각 레벨을 적용해 경량 모델(`flash`) 호출을 차단하는 문제는 런타임 훅 변경 영역이므로 이번 문서 슬라이스에서 수정하지 않는다(별도 백로그 검토 대상).
- 장비별 AI 메모리에 남아 있는 기타 절차 규칙 이관(`F158`), `planning` 계획 문서 수정 후 재리뷰 지문 강제(`F163`), 백로그 ID 채번·검색 CLI(`F166`), `wf` 테스트 프로세스 기동 제거(`F130`)는 별도 슬라이스로 유지한다.
- `.claude/lib/gbrain-sync.mjs`나 `.claude/workflow.mjs`의 런타임 코드·훅 로직은 변경하지 않는다.

---

## 2. 설계 검토와 대안 비교 (실측 및 독립 설계 리뷰 반영)

2026-12-22 조사한 공개 엔지니어링 자료, 저장소 실측, 그리고 GPT(`gpt-6.3-astra`, `high`) 독립 설계 리뷰(Critical 0 · Major 7 · Minor 5)를 반영해 대안을 확정했다.

- **공개 연구에서 확인한 방향성:** 다중 에이전트 연구(Anthropic)는 일반 채팅 1× 대비 단일 에이전트 약 4×, 병렬 멀티 서브에이전트 약 15×의 토큰 소모를 보고했고, 긴 컨텍스트 평가(Chroma *Context Rot*, Anthropic 컨텍스트 엔지니어링)는 입력이 길어질수록 정확도가 비선형적으로 떨어지며 짧은 요약 반환(최대 약 1,000~2,000토큰 사례)이 메인 대화 누적 비용을 줄인다는 방향을 보여 준다. 다만 이 수치들은 특정 평가 환경의 결과이므로 저장소 임계치(`5개`·`30 KB`)의 수학적 증명이 아니라 **초기 운영 기준**을 잡는 참고 근거로만 삼는다.
- **Antigravity 훅 실측 결과 (2026-12-22):** `planning` 단계(`PHASE_MIN_EFFORT.planning = 'xhigh'`)에서 `invoke_subagent("research", Model: "flash")`를 직접 호출해 검증한 결과, `Model: "flash"`가 `gemini-4-hydrogen-tiered-high`(`high`)로 해석되고 프로젝트의 `PreInvocation` 훅(`.agents/hooks/thinking-gate-agy.mjs`)이 서브에이전트에도 그대로 적용되어 최소 레벨 미달로 차단되며 무한 재시도 루프에 빠지는 것을 실측했다. 또한 Claude Code 공식 문서상 `Explore`는 기본적으로 부모 모델을 상속하며 Bash·MCP 도구가 포함될 수 있다. 따라서 `planning`에서 경량 모델 강제 지정 대신 **현재 단계 최소 생각 레벨을 충족하는 모델(`inherit`)**을 쓰고, 조사 요청에 쓰기·전이 금지를 명시해야 안전하다.

### 2-1. 경량 조회 임계치와 필수 독서 예외

| 대안 | 장점 | 단점 | 채택 여부 |
|---|---|---|---|
| **안 A:** 「200줄 이상 파일 전문 읽기 금지」만 예외 없이 명시 | 문구가 가장 짧다 | `CLAUDE.md`가 작성 전 항상 읽도록 정한 `code-conventions.md`(417줄·21,252 B)·`docs-references.md`(213줄·19,650 B)와 정면 충돌하고, `backlog-implement.md`(143줄·49,675 B)와 `backlog-docs.md`(78줄·14,462 B) 같은 표 문서가 기준을 빠져나간다 | 기각 |
| **안 B (채택):** 크기 기준(200줄 또는 UTF-8 15,000 B 이상)은 **탐색·후보 조사**에만 적용하고, 필수 독서(`항상 읽는다` 정본)·안전 규칙·사용자 요청 전수 검토·정확한 판단에 필요한 원문 확인을 상위 예외로 둔다. 백로그·아카이브 표는 크기와 무관하게 키워드 검색·부분 읽기를 적용한다 | 기존 필수 독서 규칙과 충돌하지 않으면서 일반 대형 문서와 표 밀도가 높은 백로그·아카이브의 전체 읽기를 모두 막는다 | 적용 범위와 예외를 함께 적어야 한다(정본 1곳에서 관리) | **채택** |

### 2-2. 조사 서브에이전트 위임 판정 순서와 모델 선택

| 대안 | 장점 | 단점 | 채택 여부 |
|---|---|---|---|
| **안 A:** 파일 3개 이상이면 병렬 위임하거나 `planning`에서 `Model: "flash"`를 지정 | 메인 컨텍스트를 빠르게 비울 수 있어 보인다 | 소규모 조사에서는 새 세션 시작 비용이 절약분보다 크고 병렬 위임은 토큰을 여러 배로 늘린다. 특히 `planning`에서 `Model: "flash"` 지정은 `thinking-gate-agy.mjs` 최소 레벨(`xhigh`)에 걸려 무한 재시도 장애를 일으킨다(실측 확인) | 기각 |
| **안 B (채택):** 모순 없는 4단계 판정 순서로 단일화한다 — ① 단일 심볼 검색과 짧은 사실 확인은 직접 처리 → ② 키워드 검색(먼저 파일명·줄 번호·일치 건수 확인)으로 읽을 범위를 축소 → ③ 여전히 여러 파일의 전수 대조가 필요하고 **대상 파일이 5개 이상이거나 읽어야 할 범위가 합계 30 KB 이상**(초기 운영 기준)이면 **단일** 읽기 전용 조사 서브에이전트 위임 검토(병렬 다중 위임 지양) → ④ 예상 요약·교차 검증 비용이 직접 조회보다 크면 직접 처리한다. 모델은 현재 단계 최소 생각 레벨을 충족하는 기본 상속(`inherit`·환경 기본 설정)을 따르며, 조사 요청에 파일 변경·워크플로 전이·쓰기 명령 금지를 명시한다 | `5개·3 KB`나 `2개·80 KB` 같은 조건 모순을 없애고, Antigravity 훅 충돌과 병렬 토큰 폭증을 동시에 피한다 | 상위 모델 상속 시 서브에이전트 호출 단가가 높으므로 실제로 메인 컨텍스트 보호가 필요한 대규모 전수 대조에만 신중히 써야 한다 | **채택** |

### 2-3. 규칙 소유권 배치 (`docs-references.md` §3-1 · §3-3)

| 대안 | 장점 | 단점 | 채택 여부 |
|---|---|---|---|
| **안 A:** `ops-skill-routing.md`, `CLAUDE.md`, `planning.md` 세 곳에 `200줄`·`15,000 B`·`5개`·`30 KB` 숫자를 함께 적음 | 각 문서만 봐도 숫자가 보인다 | `docs-references.md` §3-1 단일 소유권과 §3-3 값 의존 금지에 어긋나며, 기준을 조정할 때 세 문서와 테스트를 동시에 고쳐야 한다 | 기각 |
| **안 B (채택):** 크기 기준·4단계 위임 판정·역할·요약 상한·실패 처리는 [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) 한 곳에서만 소유하고, `CLAUDE.md`와 `planning.md`에는 원칙 지시와 정본 앵커 링크만 둔다. Antigravity 도구명 대응은 `GEMINI.md`가, `pr-ready` 실행 절차는 `pr-ready.md`가, 색인 복구 상세는 `ops-gbrain.md`가 각자 소유한다 | 단일 진실과 값 의존 금지를 지키며 문서 크기 예산 여유도 보존한다 | 세부 임계치를 처음 볼 때 정본 1회 확인이 필요하다 | **채택** |

### 2-4. 검증 방식 (`skip-test` vs 절 단위 정적 계약 테스트)

| 대안 | 장점 | 단점 | 채택 여부 |
|---|---|---|---|
| **안 A:** `skip-test` + `skip-qa`로 기존 회귀망만 실행 | 테스트 파일이 늘지 않는다 | 이후 다른 슬라이스가 `pr-ready.md`의 동기화 명령·우회 금지나 `CLAUDE.md`·`planning.md`의 정본 링크를 실수로 지워도 기계가 검출하지 못한다 | 기각 |
| **안 B (채택):** `skip-qa`만 적용하고 `BacklogTwoTier.test.ts` 방식의 **절(section) 단위 추출 + 백틱·공백 정규화** 정적 계약 테스트(`tests/workflow/ContextTrimGuidelines.test.ts`) 1개를 추가한다 | 프로세스 기동 없이 밀리초 단위로 핵심 계약과 구 문구 제거(백틱 포함 원문 정확 검출)를 보호하면서, 사소한 표현 수정에 쉽게 깨지는 취약한 문자열 결합을 피한다. 크기 예산 보호는 기존 `ClaudeMdSplit.test.ts`가 그대로 담당한다 | 테스트 파일 1개가 추가된다 | **채택** |

### 2-5. 경계·실패·보안·신뢰 경계 시나리오

- **조사 누락·오독 방어:** 서브에이전트 반환 내용에는 **확인한 범위·미확인 파일·불확실한 결론·상충하는 근거**를 포함하게 하고, 설계 결론을 좌우하는 수치·안전 조건과 실제 `edit_file` 편집 대상 구간은 요약이 명확해 보여도 메인 세션이 현재 파일에서 직접 확인한다.
- **검색 0건·긴 행 방어:** 보관 백로그의 개별 행은 2,000 B를 넘기도 하므로(`backlog-docs.md` 58행 2,029 B, `backlog.md` 88행 2,835 B), 검색 결과가 많을 때는 파일명·줄 번호·일치 건수부터 확인한 뒤 필요한 범위만 확장한다. 또한 검색 결과가 없다는 이유만으로 규칙이나 구현이 없다고 단정하지 않고 `ops-gbrain.md` §6.1의 최신성 확인 규칙으로 교차 확인한다.
- **읽기 전용 권한 경계:** Antigravity `research`는 읽기 전용 샌드박스이지만 Claude Code `Explore` 등에는 Bash·MCP 도구가 포함될 수 있으므로, 모든 조사 위임 프롬프트에 파일 변경·워크플로 전이·쓰기 명령 금지를 명시한다. 경량 모델이나 읽기 전용 권한을 보장할 수 없으면 메인 세션에서 검색·부분 읽기로 직접 처리한다.
- **`pr-ready` 색인 갱신 안전 경계:** `.claude/lib/gbrain-sync.mjs`는 3단계 중 하나라도 실패하면 즉시 종료하므로 서버를 이미 종료했더라도 실패 경로에서는 재연결 안내가 출력되지 않을 수 있다. 따라서 `pr-ready.md` §3에는 `node .claude/lib/gbrain-sync.mjs` 단독 실행(미설치 건너뛰기), 실패 시 완료 처리 금지 및 §6.2 복구 확인, MCP `sync_brain` 우회 금지, 삭제 포함 머지 시 잔존 페이지 확인·정리, 서버 중지·연결 끊김 시 `/mcp` 재연결(Antigravity 실패 시 새 세션), MCP `sources_status`로 `last_sync_at`이 방금이고 `last_commit`이 머지 커밋인지 확인하는 절차까지 완결성 있게 담는다.
- **문서 예산·기존 테스트 가드 호환:** 실측 기준 `CLAUDE.md` 의무 독서 예산 34,423/38,000자(여유 3,577자), `GEMINI.md` 확장 크기 14,524/24,000 B(여유 9,476 B), 배달 절차 6종 합계 12,323/13,575자(여유 1,252자)로 충분한 여유가 있다. `ops-skill-routing.md`는 `CLAUDE.md`의 「항상 읽는다」 대상에 넣지 않고 조건부 참조 구조를 유지한다.

---

## 3. 구현 상세 사양

### 3-1. [`docs/development/spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) — 정본 새 절 신설 (`canon-done` 대상)

> **쉬운 풀이:** 탐색·조사 단계에서 큰 문서를 통째로 읽지 않는 기준과, 대규모 전수 대조만 단일 조사 서브에이전트로 분리해 메인 대화를 가볍게 유지하는 규칙을 스킬 라우팅 정본 한 곳에 모아 둔다.

- **위치:** 기존 `## 테스트 실행 출력 경량화` 절 아래, `## 도구 스택과의 관계` 절 위에 `## 컨텍스트 절감 — 경량 조회와 조사 서브에이전트` 절을 신설한다(기존 절 제목과 앵커는 변경하지 않는다).
- **포함 내용 (`docs-writing-style.md`에 따라 비유·영어식 표현 없이 원인과 결과를 자연스러운 한국어 서술형으로 작성):**
  1. **탐색·후보 조사의 부분 읽기 원칙과 예외:**
     - **적용 범위와 기준:** 탐색과 후보 조사에서는 200줄 이상 또는 UTF-8 15,000 B 이상인 파일을 통째로 읽지 않고, 키워드 검색이나 `gbrain`으로 위치를 찾은 뒤 필요한 줄 범위만 부분 읽기한다. 검색 결과가 많으면 파일명·줄 번호·일치 건수부터 확인하고 필요한 구간만 확장한다. 검색 결과가 비어 있다는 이유만으로 구현이나 규칙이 없다고 단정하지 않고 [`ops-gbrain.md`](../spec/ops-gbrain.md) §6.1의 최신성 확인 기준을 따른다.
     - **상위 예외:** `CLAUDE.md`가 작성 전 항상 읽도록 정한 필수 독서 정본, 안전 규칙, 사용자가 요청한 전수 검토, 정확한 판단에 필요한 원문 확인은 크기 기준보다 우선한다.
     - **백로그·아카이브 표 규칙:** 보관 백로그와 아카이브 표는 파일 크기와 관계없이 키워드 검색과 줄 범위 부분 읽기를 적용한다.
  2. **단일 조사 서브에이전트 위임 판정 순서 (0단계·`planning` 조건부):**
     - 조사 에이전트를 새로 실행하면 시스템 지침과 도구 설명을 다시 읽어야 하므로, 짧은 검색은 직접 처리하고 여러 파일의 긴 조사 결과가 메인 대화에 쌓일 때만 조사 과정을 분리한다.
     - **4단계 판정 순서:** ① 단일 심볼 검색과 짧은 사실 확인은 메인에서 직접 처리한다 → ② 검색 결과로 읽을 범위를 먼저 좁힌다 → ③ 그래도 여러 파일의 전수 대조가 필요하고 대상 파일이 5개 이상이거나 읽어야 할 범위가 합계 30 KB 이상(초기 운영 기준)이면 **단일** 읽기 전용 조사 서브에이전트 위임을 검토한다(병렬 다중 위임 지양) → ④ 예상 요약·교차 검증 비용이 직접 조회보다 크면 메인에서 직접 처리한다.
     - **역할·모델·권한 경계:** 서브에이전트에는 사실 수집(경로·줄 번호·문자열·수치 발췌)만 맡기고 설계 판단은 메인 세션이 수행한다. 모델은 현재 단계 최소 생각 레벨을 충족하는 환경 기본 설정(`inherit` 등)을 따르며, 도구명 대응은 Antigravity `GEMINI.md` 2번 규칙을 따른다. 모든 조사 요청에는 파일 변경·워크플로 전이·쓰기 명령 금지를 명시하고, 읽기 전용 권한이나 단계 제약을 보장할 수 없으면 메인에서 검색·부분 읽기로 직접 처리한다.
     - **반환 상한과 교차 확인:** 요약은 가능한 한 짧게 작성하되 최대 2,000토큰을 목표로 하고, 결론·파일 경로·줄 번호와 함께 **확인한 범위·미확인 파일·불확실한 결론·상충하는 근거**를 적는다. 설계 결론을 좌우하는 수치·안전 조건과 실제 편집 대상 구간은 요약이 명확해 보여도 메인 세션이 현재 파일에서 직접 확인한다.
  3. **`pr-ready` 백로그·아카이브 부분 읽기 패턴:** 상태 확정 시 활성 대기열과 보관 백로그에서 실제 항목 행의 위치(본문 언급과 구분)를 키워드 검색으로 찾고, 아카이브 파일은 머리말과 기존 첫 항목 또는 최신 묶음만 부분 읽기해 삽입 위치와 중복 여부를 확인한 뒤 편집한다.
- **최하단 `## 기각된 대안` 추가 (`docs-references.md` §11 형식 준수):**
  - `- **조사 서브에이전트 병렬 다중 위임 및 `planning` 단계 경량 모델(`flash`) 강제 지정** (2026-12-22) — 병렬 위임은 시스템 지침 재적재로 총 토큰 소모를 크게 늘리고, `planning` 단계에서 `flash` 지정은 `thinking-gate-agy.mjs` 최소 레벨(`xhigh`) 차단에 걸려 실행할 수 없음`

### 3-2. `CLAUDE.md` 및 `GEMINI.md` — 0단계 진입 포인터와 Antigravity 도구 대응

> **쉬운 풀이:** 작업을 시작하기 전 0단계 상담 때부터 탐색은 부분 읽기를 우선하고 대규모 전수 대조만 단일 조사 에이전트로 분리하도록 루트 지침에 포인터를 두고, Antigravity 도구명 표에 `Explore` 대응을 보강한다.

- **`CLAUDE.md` (`### 작업 시작과 사람 게이트`):**
  - 기존 `특정 항목 착수 요청` 하위 불릿 바로 아래에 0단계 경량 조회·위임 불릿 1개를 추가한다.
  - **임계치 숫자를 복제하지 않고 원칙 지시와 루트 기준 앵커 링크만 둔다:** 탐색·후보 조사에서는 큰 파일 전체 읽기 대신 검색과 부분 읽기를 우선하고, 여러 파일의 대규모 전수 대조가 필요할 때만 단일 읽기 전용 조사 서브에이전트에 사실 수집을 위임해 요약만 받는다(상세 기준과 예외: `` [`ops-skill-routing.md`](docs/development/spec/ops-skill-routing.md#컨텍스트-절감--경량-조회와-조사-서브에이전트) ``).
  - 기존 단언 문자열(`next-up.md`, `§0`, `기획승인`, `PR승인`, `구현복귀`)은 그대로 유지한다.
- **`GEMINI.md` (2번 규칙, `implementation` 단계에서 편집):**
  - 기존 `subagent_type:"Plan" → invoke_subagent("research")` 뒤에 `, subagent_type:"Explore" → invoke_subagent("research")`를 짧게 병기한다(검증되지 않은 모델 인자 문자열은 넣지 않는다).
  - 기존 단언 문자열과 24,000 B 확장 상한을 유지한다.

### 3-3. [`docs/development/workflow/planning.md`](../workflow/planning.md) · [`docs/development/workflow/implementation.md`](../workflow/implementation.md) — 설계 조사 포인터 및 35% 문구 통일 (`canon-done` 대상)

> **쉬운 풀이:** 기획 단계의 기존 코드·문서 확인에서 부분 읽기와 대규모 전수 대조 분리 원칙을 정본으로 연결하고, `planning`과 `implementation` 두 절차 문서에 남아 있던 오래된 `/compact` 표현을 현재 규칙(`/compact 지양`)으로 통일한다.

- **`planning.md` (`## 요구사항 검토와 작은 PR 분할` → `2.`):**
  - 기존 문장 뒤에 1문장을 덧붙여, 탐색·후보 조사는 부분 읽기를 우선하고 대규모 전수 대조만 단일 읽기 전용 조사 서브에이전트에 위임하도록 안내하며 `` [`ops-skill-routing.md`](../spec/ops-skill-routing.md#컨텍스트-절감--경량-조회와-조사-서브에이전트) `` 링크를 건다(구체 임계치는 복제하지 않는다).
- **`planning.md` (`## 나가는 게이트: approve-plan`) 및 `implementation.md` (`## 나가는 게이트: start-verification`):**
  - 두 문서의 `` 컨텍스트가 35%에 닿으면 새 작업을 멈추고 커밋 뒤 `/compact`나 새 세션으로 전환한다. ``를 `컨텍스트가 35%에 닿으면 새 작업을 멈추고 커밋 뒤 새 세션으로 전환한다(/compact 지양).`으로 통일해 `CLAUDE.md`와 일치시킨다.
- 기존 단언(`next-up.md`, `키워드`, `- **정본:**`, `없음 — <사유>`, `DocsReferences.test.ts`, `기획승인`, `backlog.md`)을 모두 보존한다.

### 3-4. [`docs/development/workflow/pr-ready.md`](../workflow/pr-ready.md) — 부분 읽기 및 `gbrain-sync.mjs` 안전 완결 절차 (`canon-done` 대상)

> **쉬운 풀이:** 머지 마무리 단계에서 백로그와 아카이브를 필요한 부분만 읽고 중복을 확인하게 하며, 27 KB짜리 gbrain 운영 문서를 매번 열지 않고도 안전하게 색인 동기화와 확인을 끝낼 수 있게 한다.

- **`## 1. 상태 표시 확정` 보강:**
  - 기존 문단 안에 1~2문장을 추가해, 보관 백로그는 키워드 검색으로 실제 항목 행만 확인하고 아카이브는 머리말과 기존 첫 항목 또는 최신 묶음만 부분 읽기해 삽입 위치와 중복 여부를 확인하도록 명시하며 `` [`ops-skill-routing.md`](../spec/ops-skill-routing.md#컨텍스트-절감--경량-조회와-조사-서브에이전트) `` 링크를 건다.
  - 기존 단언(`next-up.md`, `§0`)과 `## 2.`의 `` `gh pr ready` ``(번호 생략)를 그대로 유지한다.
- **`## 3. gbrain 색인 갱신 (설치돼 있을 때)` 현행화:**
  - 과거 수동 종료 문구("절차대로 `` `gbrain serve` ``를 내렸다가")를 제거하고 아래 안전 조건을 모두 포함한다:
    1. 머지 직후 `node .claude/lib/gbrain-sync.mjs`를 단독 실행한다(미설치 안내가 나오면 건너뛴다).
    2. 실패하면 갱신 완료로 처리하지 않고 원인을 보고한 뒤 [`../spec/ops-gbrain.md`](../spec/ops-gbrain.md) §6.2의 복구 절차를 확인한다.
    3. MCP `sync_brain`으로 우회하지 않는다.
    4. 파일 삭제가 포함된 머지에서는 동기화 후 남은 페이지를 확인하고 §6.2에 따라 정리한다.
    5. 서버가 중지됐거나 연결이 끊겼으면 `/mcp`로 다시 연결한다(Antigravity에서 재연결에 실패하면 새 세션을 연다).
    6. MCP `sources_status`에서 `last_sync_at`이 방금이고 `last_commit`이 머지 커밋인지 확인한다(명령 실행만으로는 실제 갱신 여부를 알 수 없다).

### 3-5. `tests/workflow/ContextTrimGuidelines.test.ts` (신규)

> **쉬운 풀이:** 새로 정한 경량 조회·위임 포인터와 `pr-ready` 색인 갱신 안전 조건이 이후 수정에서 지워지지 않도록, 절 단위와 백틱 정규화로 정확히 검증하는 가벼운 정적 테스트를 둔다.

- `fs.readFileSync`와 절(section) 추출 헬퍼 + 백틱·공백 정규화 헬퍼로 각 문서의 **해당 절 범위만** 검사한다(프로세스 기동 없음; 크기·글자 수 예산은 기존 `ClaudeMdSplit.test.ts`가 담당):
  1. `ops-skill-routing.md`의 `## 컨텍스트 절감 — 경량 조회와 조사 서브에이전트` 절 안에 크기 기준(`200줄`, `15,000 B`), 필수 독서 예외, 4단계 위임 기준(초기 운영 기준, 단일 위임, 읽기 전용·쓰기 금지, 최대 `2,000토큰` 목표, 직접 확인)이 존재한다.
  2. `CLAUDE.md`의 `### 작업 시작과 사람 게이트` 절 안에 부분 읽기 우선·조사 분리 지시와 루트 기준 유효 링크(`docs/development/spec/ops-skill-routing.md#컨텍스트-절감--경량-조회와-조사-서브에이전트`)가 존재한다.
  3. `GEMINI.md`의 2번 규칙 줄에 `Explore`와 `invoke_subagent("research")` 대응이 존재한다.
  4. `planning.md`의 `## 요구사항 검토와 작은 PR 분할` 절에 정본 링크가 있고, `planning.md`·`implementation.md`의 나가는 게이트 절에 `/compact 지양`이 존재하며 백틱 정규화 기준으로 구 표현(`/compact나 새 세션`)이 없다.
  5. `pr-ready.md`의 `## 1. 상태 표시 확정` 절에 대상 항목 검색·아카이브 부분 읽기 지침이 있고, `## 3. gbrain 색인 갱신` 절에 `node .claude/lib/gbrain-sync.mjs`, `sync_brain` 우회 금지, 삭제 페이지 정리, `/mcp` 재연결·새 세션 폴백, `last_sync_at`·`last_commit` 검증이 존재하며 백틱 정규화 기준으로 구 표현(`gbrain serve를 내렸다가`)이 없다.

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:** `game/**` 변경이 없으므로 `node .claude/workflow.mjs skip-qa "문서·절차 지침 및 정적 계약 테스트 전용 슬라이스(game/** 변경 없음)"`을 기록한다. `tests/workflow/ContextTrimGuidelines.test.ts`를 먼저 작성해 `pnpm wf ready-impl`에서 RED 실패(구 표현 2건 포함)를 확인하고 `implementation`으로 진입한다.
2. **`implementation`:** `ops-skill-routing.md`, `CLAUDE.md`, `GEMINI.md`, `planning.md`, `implementation.md`, `pr-ready.md` 6개 파일을 사양대로 수정한다. 단일 테스트(`pnpm exec vitest run tests/workflow/ContextTrimGuidelines.test.ts --reporter=dot`)와 관련 회귀 테스트(`ClaudeMdSplit`·`BacklogTwoTier`·`AgyHookUxPolish`·`WfCliCostTrim`·`WfReviewerAndOps`·`DocLinks`·`DocsReferences`·`CanonDoc`) GREEN을 확인하고 `node .claude/workflow.mjs check-links`로 앵커·링크(계획서 포함) 이상 없음을 확인한다.
3. **`verification`:** `pnpm wf start-verification`으로 전체 검증(`tsc`·`biome`·전체 `vitest`) 통과를 확인한다. `node .claude/workflow.mjs canon-done docs/development/spec/ops-skill-routing.md docs/development/workflow/planning.md docs/development/workflow/implementation.md docs/development/workflow/pr-ready.md`로 정본 4종을 등록하고, 확정된 독립 코드 리뷰어 `gpt`(`codex exec`, `gpt-6.3-astra`)로 검토를 마친 뒤 `pass review`를 통과시킨다(`CSO_PATHS` 비대상이므로 `/cso` 해당 없음).
4. **`user-verification` · `pr-ready`:** 변경 문서를 정리해 Draft PR을 생성하고, 사용자 `PR승인` 뒤 `backlog-docs.md`에서 `F177`·`F165`를 `backlog-implement-archive.md`로 완료 이관하고 머지한다.

---

## 5. 수동 확인 목록 (QA 생략 대체)

`game/**` 변경이 없어 인게임 QA는 생략한다. 사용자 검증(`user-verification`) 시 Draft PR의 `Files changed`에서 아래 네 가지를 확인한다.

- `ops-skill-routing.md` 새 절의 탐색 부분 읽기 기준(필수 독서 예외 포함)과 4단계 단일 위임 판정 순서·반환 형식이 실제 작업 흐름에 자연스러운지 확인
- `CLAUDE.md` 0단계 문구와 `planning.md` 설계 점검 문구가 임계치 중복 없이 정본을 가리키며, `planning.md`·`implementation.md`의 35% 문구가 `CLAUDE.md`와 일치하는지 확인
- `pr-ready.md` §1 부분 읽기·중복 방지 지침과 §3 `node .claude/lib/gbrain-sync.mjs` 안전 절차(`sync_brain` 금지·실패 처리·삭제 정리·재연결 폴백·최신성 판정)가 `ops-gbrain.md`를 열지 않고도 완결되는지 확인
- `GEMINI.md` 2번 규칙 보강 후 Antigravity 도구 대응이 명확한지 확인
