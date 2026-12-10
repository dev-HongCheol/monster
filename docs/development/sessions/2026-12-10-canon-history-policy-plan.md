# 정본 이력 폐지 및 기각 하단 배치 정책 확정 (`F116` 1차 · `F162` 1차) — 계획

- **작성일:** 2026-12-10
- **브랜치:** feat/canon-history-policy
- **상태:** 진행 중 (계획 승인 완료)
- **정본:** [`spec/docs-references.md`](../spec/docs-references.md) · [`templates/code-reviewer.md`](../templates/code-reviewer.md) — 정본 머리말의 `이력:` 누적과 하단 `변경 이력` 절을 폐지하고, 본문 이력 서사 4종 금지와 문서 최하단 `## 기각된 대안` 배치 규칙을 §11에 명문화하며, §12 리뷰 위임 항목을 공용 리뷰 템플릿에 동기화한다
- **백로그:** [`backlog-docs.md`](../backlog-docs.md) **`F116`** (1차 정책·템플릿·지침 확정 — 전 정본 헤더 정리 2차 `canon-history-strip`과 미정리 7종 본문 서사 정리 3차 `canon-history-prose`로 이어서 종결), **`F162`** (1차 `.claude/lib/canon.mjs` 템플릿 및 `docs-references.md` 반영 — 나머지 정본 4종 1줄 치환과 완료 이관은 2차에서 종결). [`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md) 3종을 모두 조회한 결과 이번에 함께 닫을 다른 열린 항목은 없다
- **독립 코드 리뷰어:** `gemini` (권장 1순위, 계획 승인과 함께 `pnpm wf set-reviewer gemini` 기록 완료)

---

## 1. 문제와 목표

현재 저장소의 정본 문서는 문서 상단 머리말의 `- **이력:**` 한 줄에 개정 내역을 계속 덧붙이거나([`art-asset-spec.md`](../../design/spec/art-asset-spec.md) 등), 문서 하단에 별도 `## 변경 이력` 절을 유지하고 있다([`enemy-system.md`](../../planning/enemy-system.md) · [`magic-system-mage.md`](../../planning/magic-system-mage.md)). 또한 `pnpm wf canon` 생성기([`.claude/lib/canon.mjs`](../../../.claude/lib/canon.mjs))와 테스트([`CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts))가 모든 신규·기존 정본 머리말에 `- **이력:**` 줄을 강제하고 있으며, 템플릿 안내 문장에는 문서 작성 스타일([`docs-writing-style.md`](../spec/docs-writing-style.md))이 피하라고 정한 굳은 말투(「세션 문서가 든다」)가 그대로 박혀 있다(`F162`).

2026-12-10 저장소 실측과 문서 관리 기준 검토에서 이 구조가 세 가지 문제를 일으키는 점이 확인됐다.

1. **상단 토큰 소모와 무한 팽창:** 이력을 보유한 정본 19종(전체 정본 20종 가운데 사전 `docs-glossary.md` 제외 — `spec/` 14종 + `planning/` 5종, 기준 커밋 `2788013`)의 `- **이력:**`과 `## 변경 이력` 분량이 이미 **13,499자**(각 항목 끝 개행 제거 기준)에 이르렀고, 단일 문서의 10~12%를 차지하는 사례가 생겼다([`ops-skill-routing.md`](../spec/ops-skill-routing.md) 11.8%, [`game-combat.md`](../spec/game-combat.md) 10.9%, [`enemy-system.md`](../../planning/enemy-system.md) 10.4%). 정본을 고칠 때마다 줄이 계속 늘어나는 구조라 시간이 지날수록 비용이 커진다.
2. **상단 컨텍스트 오염:** 언어 모델은 문서의 맨 앞부분에 높은 비중을 두고 읽는다(상단 집중 편향). 정본의 가장 앞자리에 수백~천오백 자 분량의 과거 수정 일지가 놓이면, 현재 명세를 읽기 전에 이미 폐기된 용어(예: `art-asset-spec.md` 7행의 `2D 스켈레탈` · `Spine 규격` · `ParticleSystem2D`)를 먼저 읽어 오독과 검색 청크 오염을 유발한다.
3. **Git · 세션 문서와의 중복 및 규칙 부재:** 언제 무엇이 바뀌었는지는 `git log`와 스쿼시 PR 커밋이 자동으로 추적하고, 왜 바꿨는지는 `sessions/` 문서와 완료 아카이브가 기록한다. 그럼에도 정본에 수동 이력을 남기도록 강제돼 있어 수정할 때마다 불필요한 이중 편집이 발생하며, 정작 본문 속 정정 서사·지운 절의 흔적·불필요한 날짜 도장을 막는 명문화된 규칙은 [`docs-references.md`](../spec/docs-references.md) §11에 아직 빠져 있다.

반면 **`- **기각:**` 목록은 수정 일지가 아니라 「이미 기각·반전된 대안을 다시 제안하지 않게 막는 부정 제약」**이다. 에이전트는 평소 정본을 읽을 때 `git log`를 열어 보지 않으므로 기각 목록은 정본 안에 유지하되, 상단 오염을 없애기 위해 **문서 최하단 `## 기각된 대안` 절**로 내린다(2026-12-10 사용자 A안 확정).

### 성공 기준
- [`docs-references.md`](../spec/docs-references.md) §11에 **정본 이력 완전 폐지(Git · PR · 세션 위임), 머리말 표준 4요소(`# 제목` · `> 질문` · `최초 작성` · `상태`), 본문 이력 서사 4종 금지, 최하단 `## 기각된 대안` 배치 규칙**이 명문화되고, 같은 문서의 머리말 이력·본문 이력 서사·`F162` 문장이 새 규칙의 모범 형태로 정리된다.
- [`.claude/lib/canon.mjs`](../../../.claude/lib/canon.mjs)의 `renderCanonDoc`가 `- **이력:**` 줄 없이 표준 4요소 머리말과 자연스러운 한국어 안내 문장(`F162` 반영)을 생성한다.
- [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)가 새 `renderCanonDoc` 출력(이력·최종 갱신 줄 없음, 「문서가 든다」 없음)을 검증하고, 미정리 13종만 임시 예외(`LEGACY_HISTORY_CANON`)로 두어 정리된 정본(`docs-glossary.md` · `docs-references.md`)과 앞으로 추가되는 모든 신규 `spec/` 정본의 이력·최종 갱신 줄 및 `## 변경 이력` 부재를 즉시 강제한다.
- [`docs/development/templates/code-reviewer.md`](../templates/code-reviewer.md)의 문서 참조 리뷰 체크리스트에 `정본 본문 이력 서사 금지`를 추가해 `docs-references.md` §12와 6개 항목을 동기화한다.
- [`CLAUDE.md`](../../../CLAUDE.md)의 정본 이력 줄 지침 3곳이 새 정책과 일치하게 갱신된다(`GEMINI.md`는 `@[Project Guidelines](CLAUDE.md)` 인라인 포함이라 별도 수정 불필요).
- [`backlog-docs.md`](../backlog-docs.md)에 `F116`의 정책 전환(A안) 및 3슬라이스 분할 상태와 `F162` 1차 반영 상태가 반영된다.
- `DocsReferences.test.ts` 절 제목 단언(`## 11. 기각·뒤집힌 안을 남기는 법`), `ClaudeMdSplit.test.ts` 의무 독서 예산(38,000자 이하) 및 `GEMINI.md` 크기 상한(24,000바이트 이하), `pnpm wf verify`, `pnpm wf check-links`가 모두 오류 없이 통과한다.

### 범위 밖 (비목표)
- **나머지 기존 정본 18종의 헤더 `- **이력:**` 삭제 · `- **기각:**` 최하단 이동 · `F162` 4종 치환 · `CanonDoc.test.ts` 전면 잠금:** 2차 슬라이스 `canon-history-strip`으로 분리한다(필요 시 `spec/` 13종과 `planning/` 5종을 2a · 2b로 분할). 1차에서는 규칙·템플릿·지침 확정과 그 모범 적용(`docs-references.md`)에만 집중한다.
- **미정리 정본 7종의 본문 속 이력 서사 걷기:** [`enemy-system.md`](../../planning/enemy-system.md) · [`magic-system-mage.md`](../../planning/magic-system-mage.md) · [`ops-gbrain.md`](../spec/ops-gbrain.md) · [`docs-writing-style.md`](../spec/docs-writing-style.md) · [`code-conventions.md`](../spec/code-conventions.md) · [`code-i18n.md`](../spec/code-i18n.md) · [`ops-environment.md`](../spec/ops-environment.md)의 본문 정리는 3차 슬라이스 `canon-history-prose`에서 일괄 수행해 `F116`을 종결한다.
- **`docs/decisions/` 삭제 및 ADR 층 참조 제거 (`F75` 2차 `adr-retire-cleanup`):** [`docs-references.md`](../spec/docs-references.md) §1 · §2 · §7 · §12와 [`CLAUDE.md`](../../../CLAUDE.md)의 ADR 층 존재 표기는 `F75` 2차 범위이므로 건드리지 않는다(단, §9와 `CLAUDE.md` L70에서 「정본 이력 줄」이라고 적은 구절만 새 정책에 맞춰 고친다).
- **`game/**` 코드 및 씬·에셋 수정:** 변경 대상이 없으므로 인게임 테스트·QA 문서는 생략한다.
- **과거 세션 문서 · 기존 QA 문서 수정:** [`docs-references.md`](../spec/docs-references.md) §9에 따라 과거 시점 기록은 고치지 않는다.

---

## 2. 대안 비교와 범위 선정

### 2.1 정본 내 이력·기각 관리 정책

| 대안 | 머리말(상단) | 변경 이력(`- **이력:**` · `## 변경 이력`) | 기각·반전 목록 | 판정 |
|---|---|---|---|---|
| **A. 이력 완전 폐지 + 기각 최하단 배치** | 표준 4요소(`# 제목` · `> 질문` · `최초 작성` · `상태`)만 유지 | **완전 폐지** (Git 커밋 · PR · `sessions/`에 위임) | 문서 최하단 `## 기각된 대안` 절에 이름 · 날짜 · 짧은 사유만 유지 | **채택** (2026-12-10 사용자 확정) |
| B. 이력만 완전 폐지 + 기각 상단 유지 | 표준 4요소 + `- **기각:**` | 완전 폐지 | 머리말 상단에 유지 | 기각 (`art-direction` · `art-asset-spec` 등은 기각만 260~480자라 상단 오염이 남음) |
| C. 최근 2~3건만 남기는 롤링 윈도우 | 현행 유지 | 수동으로 오래된 항목 주기 삭제 | 머리말 상단에 유지 | 기각 (Git과 중복된 로그를 매번 수동 가지치기하는 관리 비용이 그대로 남음) |

### 2.2 머리말 `- **최종 갱신:**` 날짜 포함 여부

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| A. `- **최종 갱신:** YYYY-MM-DD` 1줄 추가 | 문서만 열어도 최근 갱신 시점이 보인다 | 문서를 고칠 때마다 사람이 수동으로 고쳐야 하며, 한 번만 빼먹어도 낡은 거짓 정보가 된다 | 기각 |
| **B. 두지 않음 (표준 4요소만 유지)** | 수동 관리 비용이 0이며, 실제 최종 수정일은 `git log -1 --format=%cs <파일>`이 항상 정확히 보장한다 | 파일 텍스트만 봐서는 마지막 수정일이 안 보인다 | **채택** |

### 2.3 3슬라이스 분할과 `CanonDoc.test.ts` 과도기 전략

1차에서 `.claude/lib/canon.mjs`의 `renderCanonDoc`가 `- **이력:**` 줄을 빼도록 바꾸면, 1차 머지 직후부터 2차 완료 전까지 `pnpm wf canon`으로 만든 새 정본에는 이력 줄이 없다. 이때 `CanonDoc.test.ts`에 `else { expect(head).toContain('**이력:**'); }`가 그대로 남아 있으면 새 정본을 만드는 즉시 테스트가 실패하는 모순이 생긴다.

| 대안 | 동작 | 장단점 | 판정 |
|---|---|---|---|
| A. 1차에서 `spec/` 정본 14개를 모두 한꺼번에 수정하고 전면 금지 단언 적용 | 과도기 없이 단번에 전환 | 핵심 수정 파일이 18개를 넘어 작은 PR 기준(5~8개)을 크게 초과하고, 정책 검토와 대량 파일 편집이 섞인다 | 기각 |
| **B. 1차에서 미정리 13종만 임시 예외(`LEGACY_HISTORY_CANON`)로 두고 신규·정리 완료 정본의 이력 부재를 즉시 강제 → 2차에서 예외 제거** | 1차는 핵심 6파일로 유지하면서 `wf canon` 및 수동 신규 정본의 이력 배제를 즉시 강제하고, `docs-glossary.md` · `docs-references.md` 회귀를 막는다 | 2차 완료 전까지 미정리 13개 파일에 이력이 남아 있는 상태를 임시 허용한다 | **채택** |

---

## 3. 사전 실측 결과 (2026-12-10 저장소 확인)

1. **정본 19종(전체 20종 중 사전 제외, 기준 커밋 `2788013`) 이력·기각 분량 실측 (UTF-8 글자 수, 각 항목 끝 개행 제거 기준):**
   - `docs/development/spec/` (12종 보유, `docs-glossary.md` 제외): `- **이력:**` 합계 **5,514자**, `- **기각:**` 합계 **487자** (비중 최대: `ops-skill-routing.md` 11.8%, `game-combat.md` 10.9%)
   - `docs/design/spec/` (2종): `- **이력:**` 합계 **2,530자** (`art-asset-spec.md` 1,570자, `art-direction.md` 960자), `- **기각:**` 합계 **633자**
   - `docs/planning/` (5종): `- **이력:**` 합계 **1,968자**(3종), `## 변경 이력` 합계 **3,487자**(2종: `enemy-system.md` 2,461자, `magic-system-mage.md` 1,026자), `- **기각:**` 합계 **810자**
   - **이력 총합:** `- **이력:**` **10,012자** + `## 변경 이력` **3,487자** = **13,499자** (1차에서 `docs-references.md` 490자 제거, 나머지 13,009자는 2차에서 회수 대상)
2. **예산 실측 (변경 전 기준선 및 변경 후 확인):**
   - `CLAUDE.md` 의무 독서 예산(`ClaudeMdSplit.test.ts` 상한 `38,000자`): 변경 전 **32,993자**(여유 5,007자). §11 규칙 명문화 신설로 `docs-references.md`가 소폭 늘어 변경 후 약 **33,600자대**(여유 4,300자 이상)로 상한 이내를 여유 있게 유지한다.
   - `GEMINI.md` 인라인 확장 크기(상한 `24,000바이트`): 변경 전 **14,296바이트** → 변경 후 약 **14,350바이트**(여유 9,600바이트 이상).
3. **기계 테스트 단언 대조:**
   - `tests/logic/DocsReferences.test.ts` L187: `CLAUDE.md`의 `| 문서끼리 어떻게 참조하나 |` 행에 `spec/docs-references.md` 포함 단언 → 유지.
   - `tests/logic/DocsReferences.test.ts` L195~201: `docs-references.md`의 5개 절 제목(`## 2. 참조 방향`, `## 4. 순환 참조를 만들지 않는다`, `## 5. 절 번호`, `## 9. 과거 결정 기록은 고치지 않는다`, `## 11. 기각·뒤집힌 안을 남기는 법`) 단언 → **절 제목 그대로 유지**.
   - `tests/workflow/ClaudeMdSplit.test.ts` L673~679: `wf canon` E2E가 `# 판정 규칙`, `> 무엇이 무엇에 맞나`, `- **상태:** CONFIRMED`만 확인하며 `- **이력:**`은 단언하지 않음 → 호환.
   - `tests/workflow/CanonDoc.test.ts` L115, L251, L291~295: 유일하게 `- **이력:**`을 단언하는 파일 → 이번 슬라이스에서 새 정책에 맞춰 갱신.
   - `GEMINI.md`: 첫 줄 `@[Project Guidelines](CLAUDE.md)`로 `CLAUDE.md`를 인라인 포함하며 자체 본문에 이력 줄 언급 없음 → 수정 불필요.

---

## 4. 구현 상세 (파일별 변경 사양)

### 4.1 [`docs/development/spec/docs-references.md`](../spec/docs-references.md)

> **쉬운 풀이:** 정본 문서에서 수정 이력을 빼고 기각된 대안만 문서 맨 아래에 남기는 새 규칙을 공식 정본에 못 박으며, 이 문서 자체를 새 규칙의 첫 모범 사례로 깔끔하게 고친다.

1. **머리말 (L5~13):**
   - L7 `- **이력:** ...`(490자) 행을 삭제한다.
   - L11~12의 안내 문구를 `F162` 해소와 새 정책에 맞춰 고친다:
     `이 문서는 **정본**이다. 내용이 낡으면 새로 만들지 않고 이 문서를 고친다. 변경 이력은 Git 커밋과 PR이 기록하고, 그렇게 정한 경위는 그 슬라이스의 세션 문서에 남긴다.`
2. **§2 (L35, L37):**
   - L35의 특정 사건 날짜·파일 일화(`2026-08-08에 실제로 났다. art-direction.md 머리말이...`)를 걷고, 현재형 인과(정본 머리말이 과거 확정 기록을 현재 근거로 가리키면 독자가 뒤집힌 명세를 현재로 오독한다)로 정리한다.
   - L37의 시점 스냅샷 숫자(`세션 문서가 이미 70개를 넘었고,`)를 일반 진술(`세션 문서는 슬라이스마다 계속 쌓이므로,`)로 고친다.
3. **§9 (L132, L139):**
   - L132에서 `정본 이력 줄에 무엇을 반전시켰는지와 해당 슬라이스의 날짜를 적으며`를 `정본 최하단의 「기각된 대안」 절(§11)에 반전된 안의 이름·날짜·짧은 사유를 적으며`로 고친다.
   - L139의 `확정은 정본이 든다.`를 `현재 확정된 내용은 정본에 적는다.`로 자연스럽게 다듬는다.
4. **§11 (`## 11. 기각·뒤집힌 안을 남기는 법` — 절 제목 유지, 본문 전면 정비):**
   - **정본의 현재성·머리말 표준 4요소·이력 폐지:** 정본은 현재 명세만 담으며, 머리말 `- **이력:**` 줄과 하단 `## 변경 이력` 절을 두지 않는다(언제 무엇이 바뀌었는지는 Git 커밋·PR이 추적하고, 왜 바꿨는지는 세션 문서가 기록한다). 정본 머리말의 표준 4요소는 `# 제목` · `> 답하는 질문` · `- **최초 작성:** YYYY-MM-DD` · `- **상태:** ...`이며, 수동 `최종 갱신` 날짜도 두지 않는다.
   - **본문 이력 서사 4종 금지 명문화:** 정본 본문에 ① 장황한 기각안 사유, ② 정정 서사(「원래 이렇게 적혀 있었는데 틀렸다」), ③ 지운 절의 삭제 흔적(「예전에 있던 X 절을 Y로 옮겼다」), ④ 불필요한 날짜 도장과 시점 스냅샷을 쓰지 않는다. 단, **약관 확인일·성능 실측일처럼 판정의 유효 기간을 뜻하는 날짜**만 본문에 남긴다.
   - **기각·반전된 안의 위치와 형식:** 같은 안이 다시 제안되는 것을 막는 부정 제약이므로 정본에 남기되, 상단 집중 편향에 의한 컨텍스트 오염을 피하기 위해 **문서 최하단 `## 기각된 대안` 절**에 둔다. 형식은 링크 없이 `- **<안 이름>** (YYYY-MM-DD[ 반전]) — <짧은 사유>`로 쓰며, 백로그와 결정 기록에서는 링크로 남긴다.
   - 기존 L162의 정정 서사 블록(`> **2026-08-18에 정본 쪽 처방을 바꿨다.** ...`)을 제거한다.
5. **§12 (L164~182):**
   - L176의 과거 사건 서사(`형태 검사기가 있었으나 낡은 인용을 못 잡아 2026-08-19에 걷었다`)를 현재형 이유(`인용과 일반 따옴표·예시가 형태상 같아 기계로 가를 수 없다`)로 고친다.
   - 기계 검사 표에 §11 항목 2행을 추가해 자동 검증과 리뷰 경계를 분명히 한다:
     - `§11 정본 머리말 형식·이력 배제` | `있음` | `CanonDoc.test.ts` — `wf canon` 템플릿과 신규·정리 완료 `spec/` 정본의 머리말·`## 변경 이력` 부재
     - `§11 정본 본문 이력 서사 금지` | `불가` | 서사·유효 기간 날짜 여부는 문맥을 읽어야 갈린다
   - L181의 개수 표현(`「불가」 다섯은` → `「불가」 항목은`)을 행 추가에 맞춰 고친다.
6. **§13 (L183~191):**
   - L187의 과거 조사·폐기 서사(`2026-08-18에 세어 보니... F88을 폐기했다`)를 현재형 원칙(`규칙이 생길 때마다 과거 수백 곳을 소급 수정하는 구조는 수렴하지 않으므로, 기존 문서는 이번에 고치는 경우에만 함께 맞춘다.`)으로 축약한다.
7. **최하단 `## 기각된 대안` 절 신설 (새 §11의 첫 모범 예시):**
   - 이 문서에서 정리하며 걷어낸 네 가지 기각·반전 결정(정본 안 기각 항목 세션 링크, §3-2 인용 형태 기계 검사기, 규칙 도입 시 기존 문서 일괄 소급 F88, 정본 머리말 `- **이력:**` 누적 및 하단 `## 변경 이력` 절 반전)을 새 형식으로 간결히 4줄 기록한다.

### 4.2 [`.claude/lib/canon.mjs`](../../../.claude/lib/canon.mjs) (`renderCanonDoc`)

> **쉬운 풀이:** `pnpm wf canon` 명령으로 새 정본 문서를 만들 때, 앞으로는 `- **이력:**` 줄이 찍히지 않고 자연스러운 한국어 안내 문장이 들어가도록 템플릿을 바꾼다.

- `renderCanonDoc` JSDoc(L69~79)을 새 머리말 4요소와 `docs-references.md` §11 근거에 맞춰 갱신한다.
- 반환 본문에서 `- **이력:** ${o.date} — 신설` 줄을 제거한다.
- 안내 문구(L92~93)를 아래로 교체해 `F162`의 템플릿 원인을 제거한다:
  ```js
  '이 문서는 **정본**이다. 내용이 낡으면 새로 만들지 않고 이 문서를 고친다. 변경 이력은',
  'Git 커밋과 PR이 기록하고, 그렇게 정한 경위는 그 슬라이스의 세션 문서에 남긴다.',
  ```

### 4.3 [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)

> **쉬운 풀이:** 새 정본 생성기가 이력 줄과 어색한 말투를 넣지 않는지 테스트로 고정하고, 앞으로 새로 만드는 정본에 이력 줄이 없어도 테스트가 깨지지 않도록 검사를 새 정책에 맞춘다.

1. `describe('renderCanonDoc', ...)` (L99~127):
   - L112 테스트 설명과 단언 갱신: `- **최초 작성:** 2026-08-12`와 `- **상태:** CONFIRMED` 존재를 확인하고, `expect(doc).not.toContain('**이력:**')` · `expect(doc).not.toContain('**최종 갱신:**')`으로 이력·최종 갱신 줄 부재를 단언한다.
   - L118 안내 문구 테스트에 `expect(doc).not.toContain('문서가 든다')`와 `expect(doc).toContain('세션 문서에 남긴다')`를 추가해 `F162` 재발을 막는다.
2. 디스크 실물 검사 (L247~297):
   - `NO_HISTORY_CANON`을 미정리 기존 13종만 담는 임시 예외 집합 `LEGACY_HISTORY_CANON`으로 반전한다(실재 검증 단언 유지).
   - `LEGACY_HISTORY_CANON` 밖의 모든 `spec/` 정본(`docs-glossary.md` · `docs-references.md` + 이후 자동·수동 추가되는 모든 신규 정본)에 대해 `expect(head).not.toContain('**이력:**')`, `expect(head).not.toContain('**최종 갱신:**')`, `expect(body).not.toMatch(/^#{2,6}\s+변경 이력(?:\s|$)/m)`를 즉시 강제하고, 이 정규식 자체의 한글 경계 동작을 단위 테스트로 고정한다.

### 4.4 [`CLAUDE.md`](../../../CLAUDE.md) · [`docs/development/templates/code-reviewer.md`](../templates/code-reviewer.md)

> **쉬운 풀이:** Claude와 Antigravity가 세션마다 읽는 공통 지침의 옛 이력 안내 3곳을 새 정책에 맞추고, 독립 코드 리뷰 템플릿에도 새로 추가한 「정본 본문 이력 서사 금지」 항목을 반영한다.

- `CLAUDE.md`:
  1. L60 Knowledge Base 표: `층·링크·절 번호·과거 기록·이력` → `층·링크·절 번호·과거 기록·기각` (`spec/docs-references.md` 경로와 `**문서 작성 전 항상 읽는다**` 문구 유지).
  2. L70 ADR 안내 불릿: `정본의 해당 절·이력 줄에 「지금」을 적는다` → `정본의 해당 절에 「지금」을, 반전·기각된 대안은 정본 최하단에 적는다`.
  3. L103 문서·설계 작업: `주요 결정은 세션 문서와 정본 이력 줄에 기록한다.` → `주요 결정과 경위는 세션 문서에, 바뀐 명세는 정본에 기록한다.`
- `docs/development/templates/code-reviewer.md`:
  - L40의 문서 참조 리뷰 체크리스트를 `5가지`에서 `6가지`로 갱신하고 `정본 본문 이력 서사 금지`를 추가해 `docs-references.md` §12와 동기화한다.

### 4.5 [`docs/development/backlog-docs.md`](../backlog-docs.md)

> **쉬운 풀이:** 문서 백로그에서 `F116`의 방향 전환(이력 통일 → 이력 폐지·기각 하단 배치)과 3슬라이스 분할 계획을 최신 상태로 적고, `F162`의 1차 진행 상태를 표시한다.

- `F116`: 상태를 `진행중(canon-history-policy — 1차 정책·템플릿 확정)`으로 바꾸고, 2026-12-10 사용자 결정(A안)으로 방향이 전환된 사실과 3단계 분할(1차 정책·템플릿 → 2차 전 정본 헤더 이력 제거·기각 최하단 이동·전면 테스트 잠금 → 3차 미정리 7종 본문 서사 정리)을 요약에 간결히 반영하며 이 계획 문서를 출처에 추가한다.
- `F162`: 상태를 `진행중(canon-history-policy — 템플릿·docs-references 1차 반영)`으로 바꾸고, 나머지 정본 4종 치환과 완료 이관을 2차 `canon-history-strip`에서 마감함을 적는다.

---

## 5. 검증 계획 및 수동 확인 항목

### 5.1 테스트 · QA 전략 (`qa-setup`)
- **RED → GREEN 검증:** `qa-setup` 단계에서 기존 정본 테스트 파일인 [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)에 새 정책 단언(`renderCanonDoc` 이력 줄 부재, `세션 문서에 남긴다` 포함 · `문서가 든다` 부재, `docs-references.md` 머리말 이력 줄 부재)을 먼저 작성하고, `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot`을 실행해 구 템플릿·구 `docs-references.md` 때문에 의도대로 실패(RED)함을 확인한다.
- **신규 슬라이스 전용 테스트 파일 생략 (`skip-test`):** `CanonDoc.test.ts`가 이미 `renderCanonDoc`와 정본 머리말의 유일한 테스트 파일이므로, 중복되는 슬라이스 전용 파일(`CanonHistoryPolicy.test.ts`)을 신설하지 않고 `skip-test` 사유를 기록한 뒤 `ready-impl`로 진입한다.
- **QA 문서 생략 (`skip-qa`):** `game/**` 변경이 없는 정책·도구·문서 슬라이스이므로 `pnpm wf skip-qa`로 QA 문서를 생략하고 수동 확인 항목을 아래 §5.3에 기록한다.

### 5.2 자동 검증 (`implementation` · `verification`)
- `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot` (단일 GREEN 확인)
- `pnpm wf verify` (전체 테스트 · `DocsReferences.test.ts` · `ClaudeMdSplit.test.ts` 예산/24KB 상한 · 타입체크 · biome 린트)
- `pnpm wf check-links` (마크다운 링크·앵커 전수 검사)
- `pnpm wf canon-done docs/development/spec/docs-references.md` (정본 갱신 기록)

### 5.3 수동 확인 항목 (QA 문서 생략 대체)
- [ ] [`docs-references.md`](../spec/docs-references.md) 머리말이 4요소(`#` · `>` · `최초 작성` · `상태`)만 가지며 `- **이력:**` 줄이 없는가
- [ ] [`docs-references.md`](../spec/docs-references.md) §11이 이력 폐지·본문 이력 서사 4종 금지·최하단 `## 기각된 대안` 형식을 명확히 설명하고, 문서 최하단에 `## 기각된 대안` 절이 모범 형식으로 배치돼 있는가
- [ ] [`docs-references.md`](../spec/docs-references.md)에 결정 기록(`sessions/` · `decisions/`)으로 나가는 링크가 없는가
- [ ] [`.claude/lib/canon.mjs`](../../../.claude/lib/canon.mjs) `renderCanonDoc` 출력에 `- **이력:**`과 「문서가 든다」가 없고 자연스러운 한국어 안내 문장이 들어 있는가
- [ ] [`CLAUDE.md`](../../../CLAUDE.md) 3곳의 변경 뒤에도 의무 독서 예산(38,000자)과 `GEMINI.md` 확장 크기(24,000바이트)가 여유 있게 통과하는가

---

## 6. 위험 요소 및 경계 시나리오

| 위험 · 경계 시나리오 | 실패 증상 | 방지 장치 |
|---|---|---|
| `docs-references.md` §11 제목 변경 | `DocsReferences.test.ts` L200이 `'## 11. 기각·뒤집힌 안을 남기는 법'` 문자열을 단언해 즉시 실패한다 | 절 제목은 한 글자도 바꾸지 않고 본문만 개정한다 |
| `CLAUDE.md` L60 문구 변형으로 `alwaysReadDocs` 파서 누락 | `ClaudeMdSplit.test.ts` 의무 독서 대상 3건 미만 단언 실패 또는 `DocsReferences.test.ts` L187 실패 | `| 문서끼리 어떻게 참조하나 |` 접두사, `docs/development/spec/docs-references.md`, `**문서 작성 전 항상 읽는다**`를 그대로 유지한다 |
| 1차 이후~2차 완료 전 새 정본(`wf canon`) 생성 | `CanonDoc.test.ts`가 `**이력:**`을 강제하면 방금 생성한 정본이 실패한다 | 1차에서 `else { expect(head).toContain('**이력:**'); }` 강제를 즉시 제거한다 |
| `F75` 2차(`adr-retire-cleanup`)와의 문서 충돌 | 1차에서 ADR 층 서술까지 건드리면 2차 범위와 겹쳐 중복·누락이 난다 | `docs-references.md` §1 · §2 · §7 · §12의 ADR 층 표기는 건드리지 않고, §9·`CLAUDE.md` L70의 「이력 줄」 구절만 고친다 |
| `docs-references.md` 내 예시가 가짜 링크로 오탐됨 | `wf check-links`가 `missing-file`로 실패한다 | §11 예시에는 마크다운 링크를 넣지 않으며 `pnpm wf check-links`로 전수 확인한다 |

---

## 7. 독립 코드 리뷰어 선택 제안

이번 슬라이스는 정책 정본(`docs-references.md`), 생성기 코드(`.claude/lib/canon.mjs`), 테스트(`CanonDoc.test.ts`), 공통 지침(`CLAUDE.md`) 5개 파일에 걸친 중·소형 변경이며, 직전 슬라이스(`adr-retire-absorb`)에서 Codex(GPT) 할당량 소진이 발생한 이력이 있습니다.

- **권장 1순위: `gemini`** (독립 읽기 전용 서브에이전트 — 할당량 중단 위험 없이 즉시 실행 가능)
- **대안: `gpt`** (`codex exec` — 할당량 회복 여부를 시험하며 실패 시 자동 `gemini` 폴백)

계획을 검토해 주시고, **독립 코드 리뷰어(`gemini` 또는 `gpt`)**를 알려 주신 뒤 진행을 확정하실 때 **`계획 승인`**을 입력해 주세요.
