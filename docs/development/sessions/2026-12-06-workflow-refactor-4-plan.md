# 워크플로 문서 리팩터 4단계 — 독립 코드 리뷰 템플릿을 레포 안으로 옮기고 승인자 가독성 기준을 넣는다

- **작성:** 2026-12-06 (독립 설계 리뷰 1차 개정 반영)
- **브랜치:** `feat/workflow-refactor-4`
- **상태:** 구현 완료 (사용자 검증 대기)
- **확정 리뷰어:** `gpt` (`codex exec`, 오류·할당량 소진 시 Gemini 독립 서브에이전트 자동 폴백 — 사용자 선택 반영, `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`templates/code-reviewer.md`](../templates/code-reviewer.md)(새로 만듦) · [`workflow/verification.md`](../workflow/verification.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) — 독립 코드 리뷰 기준과 프롬프트 템플릿을 레포 안에 두고, `verification.md`와 `ops-skill-routing.md`가 같은 템플릿을 가리키게 한다
- **백로그:** `F156`(승인자 가독성 리뷰 기준 3가지)을 닫고, `F121`의 절차 문서 합계 실측과 `F160` 출처 칸을 갱신한다
- **고치는 파일 (구현 phase 기준 5개 + 이 계획 문서, 상태 파일 `.claude/workflow-state.json` 제외):** `docs/development/templates/code-reviewer.md`(새로 만듦) · `docs/development/workflow/verification.md` · `docs/development/spec/ops-skill-routing.md` · `docs/development/backlog-docs.md` · `docs/development/backlog-implement.md` · `docs/development/sessions/2026-12-06-workflow-refactor-4-plan.md`(이 문서). 검증 phase에서 `docs/qa/workflow-refactor-4-review-issues.md`(새로 만듦), `pr-ready` phase에서 `docs/development/backlog-docs.md`(`F156` 행 제거) · `docs/development/backlog-implement-archive.md`(`F156` 아카이브 이동) · 이 계획 문서(상태 `완료`)를 갱신한다.

---

## 1. 목표와 배경

현재 [`verification.md`](../workflow/verification.md)의 필수 게이트 2(코드 리뷰)에는 세 가지 문제가 있다.

1. **플러그인 캐시 의존과 프로젝트 기준 부재:** Claude 경로가 레포 밖 플러그인 캐시(`superpowers:requesting-code-review`의 `code-reviewer.md`)를 가리키고 있어, 영문 범용 체크리스트만 적용된다. 우리 프로젝트에 필요한 Cocos 수명주기·`.meta` 규칙, 한국어 문서 작성 스타일과 참조 규칙, 보안 기본선, 제외 파일(`pnpm-lock.yaml`·생성 에셋) 기준이 템플릿에 없다.
2. **에이전트별 파편화:** `verification.md`는 Codex와 Claude만 언급하고 Antigravity(Gemini 독립 서브에이전트)와 `pnpm wf set-reviewer` 스위칭·자동 폴백이 빠져 있다. 반대로 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)는 GPT(`codex exec`)와 Gemini 실행만 적고 Claude 경로와 공통 체크리스트 문서 포인터가 빠져 있어, 어떤 도구와 리뷰어를 고르느냐에 따라 검토 기준과 출력 형식이 갈린다.
3. **승인자 가독성 누락 (`F156`):** 코드 리뷰가 동작 정확성만 보고 승인자가 코드를 읽어 흐름을 따라갈 수 있는지는 확인하지 않는다. 그 결과 다른 곳에만 정의된 이름을 설명 없이 쓰거나, 흐름의 입구 요약이 빠지거나, 「왜」 대신 사용 시점만 적은 주석이 사용자 검증 단계에서 뒤늦게 발견됐다.

### 성공 기준

- `docs/development/templates/code-reviewer.md`가 레포 안에 존재하며, 특정 에이전트(Claude·Codex·Antigravity)에 묶이지 않은 한국어 프롬프트 템플릿과 검토 기준을 제공한다.
- 새 템플릿에 `F156`의 가독성 기준 세 가지(흐름 입구 요약, 미정의 이름 설명 누락 금지, 「왜」 중심 설명), 보안 기본선 4항목, 게임·도구·문서 영역별 추가 확인, `.meta` 무단 생성 확인과 대량 본문 분석 제외 분리, 정책·설계 의견 분리 출력 형식이 포함된다.
- `verification.md` 게이트 2가 플러그인 캐시(`superpowers:requesting-code-review`) 대신 `../templates/code-reviewer.md`와 `../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백`을 가리키며, 심각도별 조치 기준을 템플릿과 일치시키고 기존 테스트 고정 문구와 배달 절차 문서 글자 수 상한(13,575자)을 지킨다.
- `ops-skill-routing.md`의 GPT(`codex exec`) · Gemini · Claude Code 실행 안내가 중복 체크리스트·제외 목록 열거를 덜어내고 모두 `docs/development/templates/code-reviewer.md`를 단일 기준으로 가리킨다.
- `pnpm wf check-docs`, `pnpm wf check-links`, `pnpm wf verify`(biome·타입·전체 테스트)가 모두 통과한다.

### 백로그 3종 확인 결과

- `docs/development/backlog.md` (게임): 이번 슬라이스와 겹치는 항목 없음.
- `docs/development/backlog-implement.md` (코드): `F160` 출처 칸의 마지막 링크를 3b 계획 §5에서 이 문서 §5로 갱신한다(3a·3b 계획 §5 인수인계 규칙). `F129`·`F159`·`F161`·`F163`은 별도 슬라이스 범위라 열어 둔다.
- `docs/development/backlog-docs.md` (문서):
  - **`F156` (높음) — 이 슬라이스가 닫는 백로그 항목.** 새 리뷰 템플릿과 `verification.md`에 가독성 기준 세 가지를 반영한다. 완료 아카이브(`backlog-implement-archive.md`) 이동은 `pr-ready` phase에서 수행한다.
  - **`F121` (중) — 실측 갱신.** `verification.md` 수정 후 배달 절차 문서 6개의 글자 수 합계를 다시 재어 `F121` 행의 날짜와 합계 숫자를 고쳐 쓴다(3b 당시 13,437자 → 최근 Antigravity·`/cso` 갱신으로 현재 13,471자 → 이번 수정 후 13,458자 예정). 10,000자 감축 자체는 5단계가 맡는다.
  - `F71`·`F75`·`F96`·`F116`·`F117`·`F149`·`F158`·`F162`는 이후 단계 범위라 열어 둔다.

---

## 2. 대안 비교와 핵심 결정

### 2.1 템플릿 작성 방식 — 프로젝트판 신설 채택 (3a §5 열린 결정 확정)

- **기각안 (플러그인 원문 복사):** `superpowers:requesting-code-review`의 `code-reviewer.md`를 그대로 복사하면 `Task tool (general-purpose)` 같은 Claude Code 전용 도구명과 DB 마이그레이션 등 무관한 영문 항목이 남고, `F156`·Cocos·문서 규칙·보안 기본선이 전부 빠진다.
- **채택안 (에이전트 중립 프로젝트판 신설 + `F156` 통합):** 원문의 핵심 구조(계획 대조, 심각도 분류, 근거·`파일:줄` 명시, 강점 선인정, 명확한 병합 판정, 추측 금지)만 계승하고, 우리 프로젝트의 실제 실패 유형과 `F156` 가독성 기준을 반영한 한국어 템플릿을 만든다.

### 2.2 저장 위치 — `docs/development/templates/code-reviewer.md` 채택

- **기각안 A (`docs/development/workflow/code-reviewer.md`):** `docs/development/workflow/` 아래에는 6개 phase 문서와 `README.md`만 허용된다(`pnpm wf check-docs` 및 `ClaudeMdSplit.test.ts`가 잉여 `.md`를 차단한다).
- **기각안 B (`docs/development/spec/ops-code-review.md`):** `spec/` 정본은 머리말(`최초 작성`·`상태`·`이력`)과 정본 안내 문구가 강제되어(`CanonDoc.test.ts`), 리뷰어에게 바로 넘기는 프롬프트 템플릿과 성격이 어긋난다.
- **채택안 (`docs/development/templates/code-reviewer.md`):** 절차 폴더 제약을 피하면서 리뷰어가 경로만 받아 바로 참조할 수 있고, `gbrain` 색인과 `DocLinks.test.ts`의 깨진 링크 검사에도 자동 포함된다. `CLAUDE.md` 문서 구조 트리 반영 및 `docs-references.md` §1·`DocLinks.test.ts` `CANON_SCOPE` 편입은 6단계(`CLAUDE.md` 정리)로 넘겨 문서 전용 슬라이스 범위를 지킨다.

### 2.3 세 문서의 소유권 경계 (`docs-references.md` §3-1 준수)

- **`docs/development/templates/code-reviewer.md`:** 독립 코드 리뷰 프롬프트, 검토 체크리스트 5개 축(`F156` 포함), 제외 대상과 `.meta` 확인 규칙, 심각도 기준, 출력 형식을 소유한다.
- **`docs/development/spec/ops-skill-routing.md`:** 도구별 실행 방법(GPT `codex exec` PowerShell EOF 처리, Gemini `invoke_subagent`, Claude Code 읽기 전용 서브에이전트), `pnpm wf set-reviewer` 스위칭, GPT→Gemini 자동 폴백 규칙만 소유한다. 기존 44·47·50행에 중복돼 있던 검토 항목과 제외 파일 열거는 걷고 템플릿 포인터로 위임한다.
- **`docs/development/workflow/verification.md`:** `verification` phase의 게이트 순서, `BASE`·`HEAD` 커밋 계산 명령, `docs/qa/<feature>-review-issues.md` 기록·재리뷰 보존 규칙, 심각도별 조치 기준을 소유한다.

---

## 3. 변경 파일별 구체 문구

### 3.1 `docs/development/templates/code-reviewer.md` (새로 만듦 — 전문 초안)

`DocLinks.test.ts` 표시 텍스트 규칙(코드 펜스와 인라인 코드 스팬 모두 검사, `F82 ①`)과 `LinkCheck.ts` `blankFences` 중첩 펜스 토글 제약을 피하기 위해, 템플릿 파일 자체에는 코드 펜스를 두지 않고 아래 전문 그대로 작성한다.

```md
# 독립 코드 리뷰 템플릿

구현 대화와 분리된 읽기 전용 리뷰어(GPT `codex exec`, Gemini·Claude 서브에이전트)에 공통으로 넘기는 검토 기준과 출력 형식이다.

- 도구별 호출·리뷰어 스위칭·자동 폴백: [`ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)
- 리뷰 기록과 수정 절차: [`verification.md`](../workflow/verification.md#필수-게이트--코드-리뷰-pass-review)

## 채워 넣을 자리 표시자

- `{DESCRIPTION}` — 이번 변경의 짧은 요약
- `{PLAN_OR_REQUIREMENTS}` — 승인된 계획 문서 경로 또는 요구사항
- `{BASE_SHA}` — 분기점 커밋 (`git merge-base origin/main HEAD`)
- `{HEAD_SHA}` — 검토 대상 커밋 (`git rev-parse HEAD`)

---

## 리뷰 프롬프트 (공통)

당신은 구현 대화와 분리된 읽기 전용 시니어 코드 리뷰어다. **어떠한 파일도 수정하지 않는다.** 실제로 읽은 diff·코드·문서만 근거로 판단하며, 읽지 않은 파일에 대해 추측으로 통과를 말하지 않는다.

### 검토 입력

- **변경 요약:** `{DESCRIPTION}`
- **요구사항 · 계획:** `{PLAN_OR_REQUIREMENTS}`
- **검토 범위:** `{BASE_SHA}..{HEAD_SHA}` — `git diff --stat {BASE_SHA}..{HEAD_SHA}`로 변경 파일 전체를 먼저 확인한 뒤 `git diff {BASE_SHA}..{HEAD_SHA}`를 검토한다.
- **제외 대상과 `.meta` 확인:** `pnpm-lock.yaml`과 생성된 바이너리·이미지·모델 에셋은 diff 분석에서 제외한다. `.meta` 파일은 먼저 `git diff --stat`에서 추가·수정 여부를 확인해 AI 구현 단계에서 `.meta`를 직접 만들거나 고친 정황이 있으면 지적한다(7단계 사용자 테스트 뒤 리워크 재리뷰에서 Cocos 에디터가 만든 정상 `.meta`만 예외). 예외에 해당하는 정상 `.meta`의 대량 본문 분석만 생략한다.

### 검토 기준

1. **요구사항과 계획 정합성:** 승인된 계획과 요구사항이 빠짐없이 구현됐는지, 승인 범위를 벗어난 무관한 변경이나 무단 이탈이 없는지 확인한다. 최초 설계 가정에 대한 반론과 놓친 실패·경계 시나리오를 먼저 찾는다.
2. **코드 품질 · 타입 안전성 · 테스트:** 실제 버그, 경계·실패·재진입·예외 처리 누락, 타입 안전성, 테스트 품질(과도한 모킹이나 단언 약화 없이 실제 동작을 검증하는지)을 확인한다.
3. **승인자 가독성 (코드와 주석의 흐름 이해):** 승인자가 코드를 읽고 전체 흐름을 따라갈 수 있는지 아래 세 가지를 반드시 확인한다.
   - **흐름의 입구 요약:** 새 모듈·파일·핵심 진입 함수에 전체 흐름을 한눈에 파악할 요약이 있는가.
   - **미정의 이름 금지:** 다른 파일이나 문서에만 정의된 이름(키 이름·옵션·계획 절 번호 등)을 설명 없이 그대로 쓰지 않았는가.
   - **「왜」 중심 설명:** 단순 사용 시점이 아니라 왜 그렇게 짰는지와 어긋났을 때의 실패 증상을 적었는가. 비유·지어낸 말, 이번에 건드리지 않은 주석의 훼손, 정본 코드 주석에서의 세션 문서 참조 여부도 함께 본다(`docs/development/spec/code-conventions.md`, `docs/development/spec/docs-writing-style.md`).
4. **보안 기본선:** diff에 API 키·비밀값 노출이 없는지(발견 시 출력에서 값을 가린다), 셸 인젝션·경로 탈출·권한 및 워크플로 게이트 우회가 없는지 확인한다.
5. **변경 영역별 추가 확인 (해당 경로가 바뀐 경우만):**
   - **게임 · Cocos 코드(`game/**`):** 컴포넌트 수명주기, 이벤트·타이머 해제, 풀 재사용, 프레임률 의존성, 씬·프리팹·`.meta`·UUID 정합성(`docs/development/spec/ops-cocos-assets.md`), 그리고 핵심 규약(`logic/`의 `cc` import·표시 문자열 금지, 싱글톤 진입부 1회 조회, 풀링 노드 `this.enabled = false` 금지, `!` 단언 금지 — `docs/development/spec/code-conventions.md`).
   - **도구 · 워크플로 · 훅(`.claude/**`, `.agents/**`, `tools/**`):** Windows/macOS 셸 이식성, 예외·오류 시 안전 실패(fail-closed) 여부, `CSO_PATHS` 해당 변경에 보안 기본선 누락이 없는지 확인한다.
   - **문서(`docs/**`, `CLAUDE.md`, `GEMINI.md`):** 자연스러운 한국어 서술형과 비유·굳은 말투 금지(`docs/development/spec/docs-writing-style.md`), 기계 검사가 잡지 못하는 문서 참조 규칙 5가지 — 소유권 중복, 정본 간 블록인용 형식, 값 의존, 순환 참조, 세션 문서 자기완결성(`docs/development/spec/docs-references.md` §12).

### 심각도 기준과 주의 규칙

- **Critical (즉시 수정 필수):** 실제 버그, 데이터·에셋 참조 손상, 보안 결함, 깨진 기능, AI의 무단 `.meta` 생성·수정.
- **Important (수정 필요):** 요구사항 누락, 설계·아키텍처 결함, 예외 처리·테스트 공백, 승인자 가독성의 중대한 누락.
- **Minor (개선 권고):** 코드 스타일, 문서 문체·표현 다듬기, 작은 개선점.
- **정책 · 설계 의견 (기록 전용):** 게임 정책이나 설계 방향에 대한 의견은 버그와 섞지 않고 별도 절에 적는다(구현자가 임의로 고치지 않고 사용자 판단에 넘긴다).
- 사소한 문제를 Critical로 부풀리지 않는다. 구체적인 근거와 함께 잘된 점(강점)을 먼저 짚고, 모든 이슈에 `파일:줄`, 문제 내용, 왜 중요한지(영향), 수정 방향을 적는다.

### 출력 형식

1. **검토 범위:** `BASE_SHA..HEAD_SHA`, 확인한 파일 목록(또는 개수), 제외 항목 및 `.meta` 확인 결과
2. **강점:** 구체적 파일·줄 근거와 함께 잘 구현된 점
3. **이슈:** `Critical` / `Important` / `Minor`로 구분해 항목마다 `파일:줄` · 문제 · 이유와 영향 · 수정 방향 기재 (이슈가 없으면 "이슈 없음"과 확인 범위 명시)
4. **정책 · 설계 의견 (해당 시):** 기록 전용 의견만 분리 기재
5. **종합 판정:** `병합 가능 여부 (Ready to merge): Yes | No | With fixes` + 기술 근거 1~2문장
```

### 3.2 `docs/development/workflow/verification.md`

기존 테스트(`WfGateAndHookPolish.test.ts`)가 고정한 두 제목과 5단계 소관인 나머지 절은 건드리지 않고, 게이트 2의 44행과 48행만 아래 표대로 고친다.

| 자리 | 지금 | 고친 뒤 |
|---|---|---|
| 44행 | `Codex는 [도구별 리뷰 절차](../spec/ops-skill-routing.md)에 따라 계획과 BASE·HEAD를 새 읽기 전용 세션에 넘긴다. Claude는 \`superpowers:requesting-code-review\`가 제공하는 \`code-reviewer.md\`에 설명·계획·BASE(\`git merge-base origin/main HEAD\`)·HEAD(\`git rev-parse HEAD\`)를 채워 별도 \`general-purpose\` 에이전트에 넘긴다.` | `구현 대화와 분리된 읽기 전용 리뷰어에 [리뷰 템플릿](../templates/code-reviewer.md)의 변경 요약·계획·BASE(\`git merge-base origin/main HEAD\`)·HEAD(\`git rev-parse HEAD\`)를 채워 넘긴다. 도구별 호출·스위칭·자동 폴백은 [스킬 라우팅](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)을 따른다.` |
| 48행 | `- **코드 품질·타입 안전성·실제 버그** — 즉시 고치고 "수정됨"을 표시한다. diff에 API 키·비밀값이 없는지도 본다.` | `- **Critical·Important (버그·타입·보안·요구사항·가독성)** — 즉시 고치고 "수정됨"을 표시한다. Minor는 판단해 고치거나 백로그로 남긴다.` |

실측 글자 수 변화(LF 기준): 44행 `264자 → 231자 (-33자)`, 48행 `72자 → 92자 (+20자)`로 `verification.md`가 **13자 줄어들어** 배달 절차 문서 6개 합계가 `13,471자 → 13,458자`(상한 13,575자 대비 여유 **117자**)가 된다.

### 3.3 `docs/development/spec/ops-skill-routing.md`

기존 테스트(`WfReviewerAndOps.test.ts` 6개 단언, `WfGateAndHookPolish.test.ts` `'요청 시'` 단언)를 모두 유지한 채, 중복 체크리스트·제외 파일 열거를 걷고 GPT·Gemini·Claude 세 경로가 모두 `docs/development/templates/code-reviewer.md`를 가리키게 고친다.

| 자리 | 지금 | 고친 뒤 |
|---|---|---|
| 7행 이력 줄 맨 앞 | `2026-12-06 — \`/cso\` 보안 점검을 ...` | `2026-12-06 — 독립 코드 리뷰 실행 안내(GPT·Gemini·Claude)가 공통 리뷰 템플릿(docs/development/templates/code-reviewer.md)을 따르도록 연결하고 중복 기준을 템플릿으로 모았다. · 2026-12-06 — \`/cso\` 보안 점검을 ...` |
| 44행 (2번 항목 본문) | `2. **GPT(\`codex exec\`) 실행:** 구현을 커밋한 뒤 저장소 루트에서 \`git merge-base origin/main HEAD\`와 \`git rev-parse HEAD\`로 분기점과 리뷰 커밋을 확정한다. 잠금 파일(\`pnpm-lock.yaml\`)·\`.meta\`·생성 에셋은 diff 검토에서 제외한다. 새 읽기 전용 세션은 구현 대화를 이어받지 않으므로 요구사항이나 계획 문서 경로를 요청에 포함한다. Windows PowerShell에서는 비-TTY 표준 입력이 열려 있으면 \`codex exec\`가 입력 대기에서 멈추므로 빈 문자열을 파이프로 넘겨 EOF를 닫는다.` | `2. **GPT(\`codex exec\`) 실행:** 구현을 커밋한 뒤 저장소 루트에서 \`BASE_SHA\`와 \`HEAD_SHA\`를 확정한다(계산 명령은 [\`verification.md\`](../workflow/verification.md#필수-게이트--코드-리뷰-pass-review) 참조). 새 읽기 전용 세션은 구현 대화를 이어받지 않으므로 계획 문서 경로와 [\`code-reviewer.md\`](../templates/code-reviewer.md) 경로를 요청에 포함한다. Windows PowerShell에서는 비-TTY 표준 입력이 열려 있으면 \`codex exec\`가 입력 대기에서 멈추므로 빈 문자열을 파이프로 넘겨 EOF를 닫는다.` |
| 47행 (`codex exec` 프롬프트) | `"" \| codex exec --ephemeral --sandbox read-only -m gpt-6.2-astra -c model_reasoning_effort=high '요구사항: <계획 또는 요구사항>. git diff <BASE_SHA> <HEAD_SHA>로 변경 전체를 검토하라(잠금 파일·.meta·생성 에셋 제외). 요구사항 누락, 버그, 타입 안전성, 보안 기본선(비밀값 노출·셸 인젝션·경로 탈출·권한 우회)을 확인하라. 각 지적에 심각도, 파일과 줄, 근거와 영향을 적고 비밀값은 가려라. 지적이 없으면 그 결과와 확인 범위를 적어라. 파일은 수정하지 마라.'` | `"" \| codex exec --ephemeral --sandbox read-only -m gpt-6.2-astra -c model_reasoning_effort=high '요구사항: <계획 문서 경로 또는 요구사항>. 먼저 docs/development/templates/code-reviewer.md를 읽고 그 검토 기준·제외 대상·출력 형식을 그대로 따라 git diff <BASE_SHA> <HEAD_SHA> 전체를 검토하라. 파일은 수정하지 마라.'` |
| 50행 (3번 항목 본문) | `3. **Gemini(독립 서브에이전트) 실행:** \`invoke_subagent\`로 새 컨텍스트의 읽기 전용 서브에이전트를 띄워 계획 문서와 \`BASE..HEAD\` diff를 검토한다. \`verification\` 단계의 최소 추론 수준(\`high\`)을 유지하며, GPT·Gemini 리뷰 모두 요구사항·버그·타입 안전성과 함께 보안 기본선(비밀값·셸 인젝션·경로 탈출·권한 우회)을 점검한다.` | `3. **Gemini(독립 서브에이전트) 실행:** \`invoke_subagent\`로 새 컨텍스트의 읽기 전용 서브에이전트를 띄워 [\`code-reviewer.md\`](../templates/code-reviewer.md)의 검토 기준·제외 대상·출력 형식대로 계획 문서와 \`BASE..HEAD\` diff를 검토한다. \`verification\` 단계의 최소 추론 수준(\`high\`)을 유지한다.` |
| 50행 다음 (신규 4번 항목 추가, 기존 4·5번은 5·6번으로 번호 조정) | *(없음)* | `4. **Claude Code(독립 서브에이전트) 실행:** 별도 읽기 전용 서브에이전트에 [\`code-reviewer.md\`](../templates/code-reviewer.md)의 변경 요약·계획 문서·\`BASE..HEAD\`를 채워 넘겨 검토한다.` |

### 3.4 백로그 갱신

- **`docs/development/backlog-docs.md` (`F121` 행):** 구현 직후 §6 명령으로 배달 절차 문서 6개의 글자 수 합계를 다시 재어, 기존의 `2026-11-16 실측으로는 파일 내용 합계가 13,437자다(...)` 문장의 날짜와 숫자만 새 실측값(`2026-12-06`, `13,458자`)으로 고쳐 쓴다(문장을 덧붙이지 않는다).
- **`docs/development/backlog-implement.md` (`F160` 행 출처 칸):** 마지막 링크를 `2026-11-12-workflow-refactor-3b-plan.md §5`에서 이 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 남긴다).
- **`pr-ready` phase (`F156` 완료 처리):** `backlog-docs.md`에서 `F156` 행을 빼고 `backlog-implement-archive.md`에 완료 한 줄을 옮긴다. 아카이브 출처는 기존 `이 대화(...)` 대신 `sessions/2026-12-06-workflow-refactor-4-plan.md`로 연결한다(`user-verification.md` §1 및 `pr-ready.md` §1 규칙).

---

## 4. 범위 밖 (받지 않는 것)

- **`verification.md` 나머지 절의 문체·중립화 수정:** 55행의 `superpowers:verification-before-completion` 언급 정리, 「선언한다」 표현 손질, `F121` 10,000자 목표 감축은 5단계 범위다. 4단계는 게이트 2와 템플릿 내장에만 집중한다.
- **`CLAUDE.md` 문서 구조 트리 수정 및 `DocLinks.test.ts` `CANON_SCOPE` 코드 변경:** `CLAUDE.md`는 6·7단계까지 손대지 않는다는 리팩터 순서 원칙을 지킨다(현재 Antigravity 확장 크기도 실측 23,168B로 여유가 832B뿐이다). 문서 전용 슬라이스 범위를 지키기 위해 `templates/`의 `CLAUDE.md` 트리·`docs-references.md` §1·`DocLinks.test.ts` `CANON_SCOPE` 편입은 §5 6단계 조건으로 넘긴다.
- **새 테스트 파일 신설:** 문서 전용 슬라이스라 기존 회귀망(`DocLinks.test.ts`·`ClaudeMdSplit.test.ts`·`DocsReferences.test.ts`·`WfGateAndHookPolish.test.ts`·`WfReviewerAndOps.test.ts`)으로 충분하며, 3a·3b와 같이 `skip-test`·`skip-qa`로 진행한다.
- **`F149`(계획 문서 쉬운 풀이) · `F162`(`wf canon` 템플릿 문구):** 4단계와 독립된 범위이므로 열어 둔다.

---

## 5. 다음 단계에 넘기는 조건

- **모든 단계 (3a · 3b §5 승계):**
  - 남은 리팩터 단계(5~7단계)는 문서만 바꾸더라도 `pnpm wf`로 진행한다(계획 승인 · 통합 검사 · 독립 코드 리뷰 · PR 승인).
  - 리팩터 동안은 `pr-ready.md` §3의 `gbrain` 색인 갱신을 건너뛰고, 마지막 7단계의 `pr-ready`에서만 일괄 갱신한다. 그동안 새 정본과 템플릿은 의미 검색에 잡히지 않으므로 확인은 Grep으로 한다.
  - 각 단계는 구현 phase에서 `backlog-implement.md` `F160` 출처 칸의 마지막 링크(앞 단계 계획 §5)를 자기 계획 문서 §5로 바꾸고, 3a 계획 §2 · §5 링크는 남긴다. 자기 §5에는 아직 유효한 조건을 이어받는다.
  - `workflow/README.md`에는 새 규칙 본문을 더하지 않고 목록과 포인터만 더한다(`gbrain`이 `README.md`를 색인에서 빼기 때문이다, `F85`).
- **5단계 (`workflow-refactor-5`, `5a`/`5b` 분할 권장):**
  - 4단계가 `verification.md` 게이트 2를 먼저 고쳤으므로 5단계는 그 위에서 절차 문서 문체 정리, `F121` 글자 수 감축(10,000자 목표), Claude/Bash 편향 표현 중립화(`verification.md` 55행의 `verification-before-completion` 등), 작은 PR·컨텍스트 35%·리뷰어 선택·스킬 다이어트 15줄 체크리스트·`F149` 반영을 진행한다.
  - `verification.md`의 「선언한다」 표현을 고치더라도 공식 용어 「정본 선언 게이트」는 바꾸지 않는다(`CLAUDE.md` · `user-verification.md` · 루트 `README.md` · `ClaudeMdSplit.test.ts`가 함께 쓴다).
  - 최신 테스트(`WfGateAndHookPolish.test.ts`)가 고정한 문구 — `verification.md`의 두 제목(`## 선택 — 보안 (\`pass cso\`, 요청 시만)`, `## 필수 게이트 — 코드 리뷰 (\`pass review\`)`)과 `workflow/README.md`의 `'요청 시 선택'`을 유지한다.
- **6단계 (`workflow-refactor-6`, 3b §5 조건 전부 승계):**
  - `CLAUDE.md` 문서 구조 트리에 `docs/development/templates/`를 반영할 때, `docs-references.md` §1 정본 위치 표와 `DocLinks.test.ts`의 `CANON_SCOPE`에 `docs/development/templates/`를 함께 편입해 `sessions/`·`decisions/` 링크 금지 기계 검사의 사각지대를 닫는다.
  - `CLAUDE.md` 「행동 규칙」 절 이름과 「즉시 수정하지 말고 언급만」 줄은 유지한다(`code-conventions.md` 주석 표가 가리킨다). `WfGateAndHookPolish.test.ts`가 단언하는 `CLAUDE.md`의 `'둘 다 통과하면'` 부재도 유지한다.
  - `CLAUDE.md` `.meta` 절을 줄이기 전에 `spec/ops-cocos-assets.md`와 대조한다. `CLAUDE.md` 절의 시점 표·원칙 문단의 7·8단계 시점 문장·「테스트·빌드는 `.meta`가 없어도 동작한다」 괄호·게이트 문단은 새 정본에 옮기지 않고, 틀린 문장(「`.gitignore`도 `*.meta` 추적을 강제한다」)은 지운다. 그 밖의 차이는 사실을 확인한 뒤에만 새 정본에 반영하고 확인되지 않은 문장은 버린다.
  - `F161`(`.meta` 쓰기 차단 훅)은 6단계 계획 전에 할지 정하고, 하면 `CLAUDE.md`의 `.meta` 줄을 줄일지 지울지 그때 정한다. `F161`을 정할 때는 6가지(사용자 승인으로 푸는 길, 두 장비 사이 `.meta` 병합 충돌, 거부 메시지의 무엇·왜·고치는 법·정본 경로, Bash로 쓰는 길 `F129`, Cocos가 작업 중 만든 `.meta`, `/cso` 대상)를 함께 본다. `F159`(압축 뒤 절차 재주입)·`F75`(ADR 폐지) 병행 여부도 6단계 전에 정한다.
- **7단계 (`workflow-refactor-7`):**
  - `F71` 관찰 결과를 먼저 적은 뒤 `CLAUDE.md` 명령 표·뼈대를 줄이고, `workflow/README.md` 명령 문단에 더할 명령과 시작 트리거(`F158`)·문서 작업 경로 문장을 정리한다. 마지막 `pr-ready`에서 `gbrain` 색인을 갱신한다.
- **글자 수:** 배달 문서를 고치면 §6 명령으로 다시 재어 `F121` 행의 합계 문장을 고쳐 쓴다.
- **남은 열린 결정 (3a §5 승계 — 4단계 결정 확정으로 1건 해소):**
  - 문체 수정 대상에 `qa-setup.md` · `implementation.md` · `workflow/README.md` 첫 문단을 더할지 (5단계 전)
  - `CLAUDE.md` 요약 문단 처리 · `F75`(ADR 폐지) · `F159` · `F161` 병행 여부 (6단계 전)
  - `F71` 관찰 결과 · 코드 없는 문서 항목 경로(시작 트리거 `F158`) (7단계 전)
  - `STEP_DOC_LIMIT` 상한을 리팩터 후 실측값으로 내릴지 (리팩터 끝)

---

## 6. 진행과 확인

- **순서:**
  1. 사용자 `계획 승인` → `pnpm wf approve-plan` (확정 리뷰어 `gpt`는 `pnpm wf set-reviewer gpt`로 이미 기록 완료).
  2. `qa-setup`에서 `pnpm wf skip-test "문서 전용 슬라이스 — 기존 문서·워크플로 회귀망이 링크·글자수·정합성을 검증한다"`, `pnpm wf skip-qa "game/** 변경 없음 — 독립 코드 리뷰 템플릿 신설 및 절차 문서 갱신"`을 실행한 뒤 `pnpm wf ready-impl`로 진입한다.
  3. `implementation`에서 §3의 5개 파일을 작성·수정한다. `docs/development/templates/code-reviewer.md`와 이 계획 문서를 **함께 `git add`**한다(이 계획 문서 7행이 `../templates/code-reviewer.md`를 가리키고 `F160` 행이 이 계획 문서를 가리키므로, 둘을 함께 스테이징해야 `check-links`가 중간에 실패하지 않는다). 아래 명령으로 절차 문서 합계를 다시 재어 `F121` 행을 갱신한 뒤 `pnpm wf start-verification`으로 통합 검사를 통과시킨다.

     ```
     node -e "const fs=require('fs');let t=0;for(const p of ['planning','qa-setup','implementation','verification','user-verification','pr-ready'])t+=fs.readFileSync('docs/development/workflow/'+p+'.md','utf8').replace(/\r\n/g,'\n').length;console.log(t)"
     ```

  4. `verification`에서 `pnpm wf canon-done docs/development/templates/code-reviewer.md docs/development/workflow/verification.md docs/development/spec/ops-skill-routing.md`를 기록하고 기능 단위로 커밋한다. 확정된 리뷰어로 **새 리뷰 템플릿(`docs/development/templates/code-reviewer.md`) 자체를 실제 적용**해 독립 코드 리뷰를 수행하고 결과를 `docs/qa/workflow-refactor-4-review-issues.md`에 남긴 뒤 `pnpm wf pass review`를 통과시킨다(`/cso`는 요청 시 선택).
  5. `user-verification`에서 문서를 정리하고 Draft PR을 올린다(PR 본문에 §3.2·§3.3·§3.4 계획 문구·구현 문구 대조표와 §3.1 초안 대비 최종본 차이·리뷰 수정 근거를 포함한다).
  6. 사용자 `PR 승인` → `pnpm wf approve-pr` → `pr-ready`에서 이 계획 문서 상태를 `완료`로 바꾸고 `F156`을 `backlog-docs.md`에서 빼 `backlog-implement-archive.md`로 옮겨 push한 뒤 Draft 해제·squash merge·`pnpm wf pr-done`으로 마친다(`gbrain` 색인 갱신은 §5 예외에 따라 7단계까지 건너뛴다).

- **손 확인 목록 (Draft PR 검토용):**
  - `git grep -n "superpowers:requesting-code-review" -- docs/development/workflow/` 출력이 비어 있는지 확인한다.
  - `docs/development/templates/code-reviewer.md`에 `F156` 가독성 기준 세 가지, 보안 기본선 4항목, 게임·도구·문서 추가 확인, `.meta` 무단 생성 확인과 대량 본문 분석 제외 분리, 정책·설계 의견 분리 출력 형식이 모두 들어 있고 `sessions/`·`decisions/` 링크가 없는지 확인한다.
  - `verification.md` 게이트 2와 `ops-skill-routing.md`의 GPT·Gemini·Claude 안내가 모두 `docs/development/templates/code-reviewer.md`를 가리키고, `verification.md`의 두 게이트 제목과 `ops-skill-routing.md`의 기존 테스트 단언 문구가 유지됐는지 확인한다.
  - 배달 절차 문서 6개 합계가 13,575자 이하(예정 13,458자)이며 `F121` 행의 실측 숫자와 일치하는지 확인한다.
  - `backlog-implement.md` `F160` 출처 칸이 3a 계획 §2·§5와 이 계획 문서 §5를 가리키는지 확인한다.
