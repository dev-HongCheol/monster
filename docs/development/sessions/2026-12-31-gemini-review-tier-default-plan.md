# 계획 — Gemini 단일 기본 리뷰어 및 중요도별 모델 레벨 자동 선택 (A안)

- **작성일:** 2026-12-31
- **브랜치:** `feat/gemini-review-tier-default`
- **상태:** 사용자 검증 중 (Draft PR 검토 대기)
- **백로그:** 없음 (워크플로 운영 규칙 개선 소형 슬라이스 — `next-up.md` 및 보관 백로그 3종 키워드 검색 확인 완료)
- **정본:** [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`workflow/planning.md`](../workflow/planning.md) — 기본 독립 코드 리뷰어와 보안 감사를 Gemini 단일 및 중요도별 3단 모델 레벨 자동 선택으로 전환

---

## 1. 설계 방식과 문제 정의

- **설계 방식 결정:** 내장 설계 점검 직행(외부 설계 스킬 없음). 요구사항(A안)과 수정 대상 정본 두 파일이 이미 명확하고 `.claude/workflow.mjs` 등 실행 코드를 건드리지 않는 정형 문서 갱신 슬라이스이기 때문이다.
- **문제:** 현재 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)와 [`planning.md`](../workflow/planning.md)는 슬라이스마다 기획 말미에 GPT(`codex exec`)와 Gemini(독립 서브에이전트) 중 하나를 선택해 묻는 흐름을 기본으로 둔다. 또한 Gemini 1차 코드 리뷰 모델이 `"Gemini Neon (High)"` 단일 단계로만 고정돼 있어, 매 슬라이스 불필요한 리뷰어 종류 선택 문답이 발생하고 코어 전투·세이브 계약·보안 경계처럼 위험도가 큰 변경에는 상위 추론 단계(`XHigh`)를 자동으로 쓰지 못한다.
- **성공 기준:**
  1. [`ops-skill-routing.md`](../spec/ops-skill-routing.md)에서 코드 리뷰와 독립 보안 감사의 기본 경로를 **Gemini 단일(독립 서브에이전트)**로 고정하고, AI가 변경 중요도에 따라 `invoke_subagent`의 `Model` 레벨(`"Gemini Neon (XHigh)"` · `"Gemini Neon (High)"` · `"inherit"`)을 자동 선택하는 기준표를 명시한다.
  2. GPT(`codex exec`) 실행 예시, GPT → Gemini 자동 폴백 절차, `pnpm wf set-reviewer` 명령은 삭제하지 않고 사용자가 명시적으로 요청할 때 쓰는 선택 옵션으로 유지한다.
  3. 기존 앵커(`#독립-코드-리뷰어-스위칭과-자동-폴백`, `#독립-보안-감사-호출-요청-시-선택`)를 그대로 유지해 다른 절차 문서와 과거 QA 기록의 링크가 깨지지 않게 한다.
  4. [`planning.md`](../workflow/planning.md) 말미의 리뷰어 안내를 기본 Gemini 모델 레벨 제안으로 갱신하며, 절차 문서 여섯 개의 LF 기준 글자 수 합계가 상한(`14,900자`) 이내를 유지한다.
  5. [`ops-skill-routing.md`](../spec/ops-skill-routing.md) 최하단 `## 기각된 대안`에 뒤집힌 기존 운영 방식(매 슬라이스 `gpt`/`gemini` 선택 기본화 및 1차 리뷰 `High` 단일 고정)을 날짜와 사유로 남긴다.
- **범위 밖 (비목표):**
  - `.claude/workflow.mjs`, `.claude/lib/reviewer.mjs`, 테스트 파일 등 실행 코드와 CLI는 수정하지 않는다(`gpt`/`gemini` 스위칭 기능은 추후 복귀 가능하도록 유지).
  - [`workflow/README.md`](../workflow/README.md), [`workflow/verification.md`](../workflow/verification.md), [`templates/code-reviewer.md`](../templates/code-reviewer.md), [`templates/security-auditor.md`](../templates/security-auditor.md)는 이미 공용 포인터와 중립 표현을 쓰고 있으므로 건드리지 않는다.
  - 로컬 임시 메모(`docs/temp/2026-12-31-gemini-review-tier-default.md`)는 `.gitignore` 대상이므로 커밋하지 않는다.

---

## 2. 대안 비교

| 대안 | 내용 | 장단점과 판정 |
|---|---|---|
| 현행 유지 (미구현) | 기획 말미마다 `gpt`·`gemini` 선택을 묻고 Gemini 1차 리뷰는 `High` 고정 | 변경 비용은 없으나 매 슬라이스 문답이 반복되고, 고위험 코어·보안 변경에 `XHigh`가 자동 배치되지 않는다. **기각.** |
| **A안 (채택)** | 문서 2종만 갱신해 Gemini 단일 + 3단 중요도 자동 선택을 기본화하고, `workflow.mjs`와 `codex exec`·폴백 절차는 선택 옵션으로 유지 | 코드 변경과 회귀 위험 없이 즉시 적용되며, 추후 GPT 리뷰어로 복귀할 때도 기존 CLI와 테스트를 그대로 재사용할 수 있다. **채택.** |
| B안 | `codex exec` 안내와 `set-reviewer` CLI·테스트를 전면 삭제 | 문서는 짧아지지만 CLI·테스트·절차 문서 전반을 크게 수정해야 하고, 향후 GPT 리뷰어 복귀 시 인프라를 다시 만들어야 한다. **기각.** |

---

## 3. 결정 사양 (2026-12-31 기준)

### 3-1. 중요도별 Gemini 모델 레벨 자동 선택 기준

2026-12-31 기준으로 기본 독립 리뷰어는 Gemini 단일로 고정하며, AI가 변경 위험도와 규모를 평가해 아래 3단 표에 따라 `invoke_subagent`의 `Model` 값을 자동 선택한다.

| `invoke_subagent` `Model` | 선택 기준 |
|---|---|
| `"Gemini Neon (XHigh)"` | 코어 전투·상태 머신, 세이브·복구·데이터 계약, 보안 경계, 핵심 변경 5개 이상 또는 250줄 이상, 정본 규칙 대개편 |
| `"Gemini Neon (High)"` | 일반 기능 추가·버그 수정, 소~중형 변경, UI·데이터 조정 |
| `"inherit"` | 문서 전용 슬라이스, 1차 지적 반영 확인용 2차 재리뷰 |

- **경계 판정 규칙:** 변경이 여러 등급의 조건에 동시에 걸리면 더 높은 모델 레벨을 선택한다. 예를 들어 변경 줄 수는 250줄 미만이어도 세이브 데이터 계약이나 보안 경계를 수정하면 `"Gemini Neon (XHigh)"`을 선택한다. 또한 1차 리뷰 지적을 반영하면서 코어 설계나 보안 경계를 크게 다시 작성한 경우에는 단순 확인용 2차 재리뷰로 보지 않고 해당 중요도 등급(`High` 또는 `XHigh`)을 유지한다.
- **`Medium` 대신 `"inherit"`을 쓰는 이유:** Antigravity의 `thinking-gate-agy.mjs`(`PHASE_MIN_EFFORT`)는 `verification` 단계에서 최소 생각 레벨 `high`를 강제한다. `verification` 단계에서 서브에이전트에 `Medium` 모델을 직접 지정하면 최소 레벨 미달로 훅 차단에 걸릴 수 있으므로, 경량 검토가 필요한 문서 전용 슬라이스와 단순 2차 재리뷰에서는 메인 세션의 모델과 최소 추론 수준(`high`)을 그대로 물려받는 `"inherit"`을 지정한다.
- **표시명과 도구 인자 표기 구분:** `workflow/README.md`의 정식 표시명(`Gemini 4 Neon`)과 달리 `invoke_subagent` 도구의 `Model` 열거값은 `"4"`가 없는 `"Gemini Neon (XHigh)"`과 `"Gemini Neon (High)"`이다. 정본에 실제 도구 파라미터 문자열을 그대로 적어 오기입을 막는다.

### 3-2. [`docs/development/spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) 변경 상세

> **쉬운 풀이:** 스킬 라우팅 정본에서 코드 리뷰와 보안 감사의 기본 담당을 Gemini 단일로 바꾸고, 변경 위험도에 따라 세 단계 모델 레벨을 자동으로 고르는 기준표와 주의 사항을 적는다. 기존 GPT(`codex exec`) 사용법과 폴백 절차는 지우지 않고 요청 시 쓰는 선택 항목으로 내려 보관한다.

1. **상단 스킬 매핑 표(보안 점검 행):** 독립 읽기 전용 에이전트 설명을 `기본 Gemini 서브에이전트, 선택 시 \`codex exec\` 또는 Claude 서브에이전트`로 다듬어 기본 경로와 일치시킨다.
2. **`## 사용자 선택지 쉬운 설명 원칙` 괄호 예시:** `코드 리뷰어 선택 등`을 `리뷰 모델 레벨·리뷰어 변경 등`으로 맞춰 본문 규칙과 모순이 없게 한다.
3. **`## 독립 코드 리뷰어 스위칭과 자동 폴백` 절 (제목·앵커 유지):**
   - 과거 QA 문서(`docs/qa/adr-retire-cleanup-review-issues.md`)와 절차 문서(`planning.md`, `verification.md`, `workflow/README.md`)가 `#독립-코드-리뷰어-스위칭과-자동-폴백` 앵커를 참조하므로 절 제목은 그대로 유지한다.
   - 도입부에서 기본 리뷰어는 Gemini(독립 서브에이전트) 단일이며, 사용자가 명시적으로 GPT(`codex exec`)를 요청할 때만 `pnpm wf set-reviewer gpt`로 전환한다는 원칙을 밝힌다.
   - 1번 항목을 **기획 단계 모델 레벨 제안**으로 갱신해, `planning` 말미에 AI가 중요도 기준으로 권장 모델 레벨을 계획 문서에 적고 안내하며 사용자가 변경이나 `gpt` 전환을 원할 때만 조정하도록 적는다.
   - 2번 항목에 위 §3-1의 **중요도별 모델 레벨 자동 선택 기준표**와 경계 판정·`"inherit"` 사용 사유(`verification` 최소 추론 수준 `high` 유지)·도구 인자 표기 주의 문구를 배치한다.
   - 3번 항목 **Gemini(독립 서브에이전트) 실행(기본)**에서 1차 코드 변경 리뷰 시 메인 실행 세션과 다른 상위 모델(`Gemini Neon`)로 교차 검증하고, 판정한 `Model` 인자를 명시해 [`code-reviewer.md`](../templates/code-reviewer.md) 기준대로 검토하도록 정리한다. 메인 세션 모델명은 특정 버전을 박지 않고 `workflow/README.md`가 소유한다는 구조를 존중한다.
   - 4번 항목 **Claude Code(독립 서브에이전트) 실행**은 기존 내용을 유지한다.
   - 5번 항목 **GPT(`codex exec`) 실행 및 자동 폴백(선택 옵션 — 기본 비활성)** 아래에 기존 PowerShell 실행 예시(`-m gpt-6.3-astra`), GPT → Gemini 자동 폴백 배너(`> [!WARNING]`·`# 🔄`)·상태 기록(`pnpm wf set-reviewer gemini --fallback "<사유>"`)·리뷰 문서 기록 절차와 2차 재리뷰 전환 옵션을 그대로 보존한다.
4. **`### 독립 보안 감사 호출 (요청 시 선택)` 절 (제목·앵커 유지):**
   - 1번 **범위 확정**은 유지한다.
   - 2번을 **Gemini · Claude Code(독립 서브에이전트) 실행(기본)**으로 올려, 1차 심층 보안 감사는 보안 경계를 다루므로 `"Gemini Neon (XHigh)"`을 기본으로 지정하고 경미한 범위나 수정 확인용 증분 재점검에서는 `"Gemini Neon (High)"` 또는 `"inherit"`을 허용하도록 갱신한다.
   - 3번을 **GPT(`codex exec`) 실행 및 자동 폴백(선택 옵션)**으로 내려 기존 PowerShell 예시·자동 폴백·`docs/qa/<feature>-security-issues.md` 기록·`pnpm wf pass cso` 규칙을 유지한다.
5. **`## 기각된 대안` 절 (최하단):**
   - 아래 한 줄을 추가한다(정본 → 세션 링크 금지 규칙 준수).
   - `- **매 슬라이스 \`gpt\`·\`gemini\` 리뷰어 선택 기본화 및 Gemini 1차 리뷰 \`High\` 단일 고정** (2026-12-31 반전) — 매 기획마다 리뷰어 종류 문답 비용이 들고 고위험 코어·보안 변경에 \`XHigh\`가 자동 선택되지 않아, Gemini 단일 기본과 중요도별 3단 모델 레벨 자동 선택으로 전환(\`codex exec\`와 \`set-reviewer\`는 선택 옵션으로 유지)`

### 3-3. [`docs/development/workflow/planning.md`](../workflow/planning.md) 변경 상세

> **쉬운 풀이:** 기획 절차 말미에서 매번 `gpt`와 `gemini` 중 무엇을 쓸지 묻던 문장을, 변경 중요도에 따라 기본 Gemini 리뷰어의 권장 모델 레벨을 계획 문서에 적고 안내하는 문장으로 바꾼다.

- 20행 `- **독립 설계 리뷰와 리뷰어 선택:** ...`을 아래 문장으로 교체한다.
  - `- **독립 설계 리뷰와 리뷰 모델 레벨:** 변경이 크면 별도 읽기 전용 리뷰로 설계 가정의 허점과 누락을 점검한다. 말미에 변경 중요도를 평가해 기본 Gemini 리뷰어의 권장 모델 레벨을 계획 문서에 적고 안내한다(사용자 요청 시 \`gpt\` 전환 가능, 기준은 [\`ops-skill-routing.md\`](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)).`
- **절차 문서 글자 수 상한 점검:** 현재 배달 절차 문서 여섯 개의 LF 기준 합계는 `14,795자`이며 상한(`STEP_DOC_LIMIT`, `tests/workflow/ClaudeMdSplit.test.ts`)은 `14,900자`(여유 `105자`)다. 위 교체는 약 `+12자` 내외로 예상되므로 합계가 약 `14,807자`에 머물러 상한을 넘지 않는다.

---

## 4. 검증 계획과 변경 규모 재점검

### 4-1. 검증 경로
- 게임 코드·순수 로직·CLI 코드 변경이 없는 문서 전용 슬라이스이므로 `qa-setup` 단계에서 `skip-test`와 `skip-qa`를 기록해 진행한다.
- `start-verification`과 `pass review` 통합 검사에서 `pnpm wf check-links`(앵커·상대 링크 무결성), `DocsReferences.test.ts`(세션 머리말 `정본:` 줄), `DocLinks.test.ts`(정본 → 세션 링크 금지), `ClaudeMdSplit.test.ts`(절차 문서 6개 글자 수 상한 `14,900자` 이내), 전체 테스트 스위트와 `biome` 검사를 통과하는지 확인한다.
- 정본 기록(`verification` 단계): `pnpm wf canon-done docs/development/spec/ops-skill-routing.md docs/development/workflow/planning.md`.

### 4-2. 설계 완료 후 PR 크기 재점검
- **핵심 변경 파일 수:** 2개 (`docs/development/spec/ops-skill-routing.md`, `docs/development/workflow/planning.md`) — 기준(5~8개) 이내.
- **예상 프로덕션 코드 줄 수:** 0줄 (문서 전용 변경, 실행 코드 및 테스트 변경 없음) — 기준(300~400줄) 이내.
- **관심사 수:** 1개 (Gemini 단일 기본 리뷰어 및 중요도별 3단 모델 레벨 자동 선택 규칙 정립).
- **판정:** **단일 유지** (분할 불필요).

---

## 5. 이 슬라이스의 코드 리뷰어 및 권장 모델 레벨

- **리뷰어:** Gemini 독립 서브에이전트 (기본)
- **권장 모델 레벨:** **`"inherit"`** — 코드·CLI 변경이 없는 문서 전용 소형 슬라이스이며, `verification` 단계의 최소 추론 수준(`high`)을 그대로 상속해 규칙 정합성과 링크·문서 작성 스타일을 검토하기에 적합하다. (사용자가 `gpt` 전환이나 상위 모델 `"Gemini Neon (High)"` 검토를 원하면 변경 가능하다.)
