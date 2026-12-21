# ADR 층 폐지 마무리 — `docs/decisions/` 삭제 및 참조·주석·가드 정리 (`F75` 2차) — 계획

- **작성일:** 2026-12-14
- **브랜치:** feat/adr-retire-cleanup
- **상태:** 완료
- **정본:** [`spec/docs-references.md`](../spec/docs-references.md) · [`spec/docs-writing-style.md`](../spec/docs-writing-style.md) · [`spec/README.md`](../spec/README.md) · [`design/spec/README.md`](../../design/spec/README.md) — ADR 층 폐지 완료를 반영해 결정 기록 층 정의·안내 문구에서 `docs/decisions/`와 ADR 언급을 제거하고, `docs-references.md` §12 기계 검사 표와 최하단 `## 기각된 대안` 절을 갱신한다
- **백로그:** [`backlog-docs.md`](../backlog-docs.md) **`F75`** (2차 종결 — `docs/decisions/` 삭제, 층 참조·깨지는 링크·코드 주석 정리 후 `pr-ready`에서 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 완료 이관), [`backlog.md`](../backlog.md) **`F66`** 행의 깨지는 ADR 007 링크만 소유 정본으로 경로 치환(`F66` 항목 자체는 열림 유지). 세 백로그([`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md))를 모두 확인한 결과 이번에 함께 닫을 다른 열린 항목은 없다
- **독립 코드 리뷰어:** `gpt` (`codex exec`, 사용자 선택 확정 — `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 문제와 목표

앞선 1차 슬라이스([`2026-12-10-adr-retire-absorb-plan.md`](2026-12-10-adr-retire-absorb-plan.md), PR #128)에서 `docs/decisions/`에 남아 있던 ADR 001~007의 살아 있는 결정과 근거를 각 소유 정본 5종([`ops-build.md`](../spec/ops-build.md) · [`code-conventions.md`](../spec/code-conventions.md) · [`workflow/README.md`](../workflow/README.md) · [`code-i18n.md`](../spec/code-i18n.md) · [`game-combat.md`](../spec/game-combat.md))에 모두 흡수했다. 그러나 실제 폴더 삭제와 저장소 전역 참조 정리가 2차로 분리되어 있어 아래 네 가지가 남아 있다.

1. **`docs/decisions/` 폴더 잔존 (9개 파일):** `001-cocos-version.md` ~ `007-skin-hitbox-independence.md`, `README.md`, `assets/004-feature-dev-workflow-state-machine.svg`가 저장소에 그대로 남아 있어, 이미 정본으로 흡수된 내용이 낡은 스냅샷과 함께 이중으로 존재한다.
2. **지침·인덱스·정본의 "폐지 예정" 문구와 링크 잔존:** [`CLAUDE.md`](../../../CLAUDE.md)(`GEMINI.md`가 인라인 포함), [`README.md`](../../../README.md), [`docs-references.md`](../spec/docs-references.md), [`docs-writing-style.md`](../spec/docs-writing-style.md), [`docs/development/spec/README.md`](../spec/README.md), [`docs/design/spec/README.md`](../../design/spec/README.md), [`workflow-state-cross-machine.md`](../troubleshooting/workflow-state-cross-machine.md), [`backlog.md`](../backlog.md)에 `docs/decisions/`와 ADR 링크가 남아 있다.
3. **과거 세션·QA 문서의 깨질 링크 19개 파일:** `docs/decisions/`를 삭제하면 [`tests/logic/DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts)가 추적 중인 과거 세션 문서 16개(코드 펜스 밖 37건)와 과거 QA 문서 3개(4건)의 `decisions/` 링크가 `missing-file`로 깨진다.
4. **코드·테스트 주석 7개 파일과 구형 회귀 단언:** 게임 스크립트 6개 파일과 [`PlayerHitbox.test.ts`](../../../tests/game/combat/PlayerHitbox.test.ts)에 삭제될 `ADR 002`·`ADR 006` 평문 주석이 남아 있고, [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts)에는 `docs/decisions/` 존재를 전제한 `.html` 부재 단언이 남아 있다.

### 성공 기준
- `docs/decisions/` 폴더의 추적 파일 9개가 `git rm -r`로 완전히 제거되고, [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts)가 `docs/decisions/` 아래 추적 파일 0건을 영구 회귀 단언으로 잠근다.
- [`CLAUDE.md`](../../../CLAUDE.md) · [`README.md`](../../../README.md) · 정본 4종 · [`workflow-state-cross-machine.md`](../troubleshooting/workflow-state-cross-machine.md) · [`backlog.md`](../backlog.md)에서 폐지된 ADR 층 설명과 링크가 제거되거나 소유 정본 링크로 교체된다.
- 과거 세션 문서 16개와 QA 문서 3개의 코드 펜스 밖 `decisions/` 링크가 [`docs-references.md`](../spec/docs-references.md) §9·§10 규칙과 [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts) 표시 텍스트 규칙에 맞게 소유 정본 링크 또는 평문 코드 스팬으로 정리된다.
- 게임 스크립트 6개와 [`PlayerHitbox.test.ts`](../../../tests/game/combat/PlayerHitbox.test.ts)의 `ADR 002` · `ADR 006` 주석이 각 소유 정본 경로·절 표기로 치환되며, 런타임 동작 코드 변경은 0줄이다.
- [`backlog-docs.md`](../backlog-docs.md)의 `F75`가 진행 표시를 거쳐 `pr-ready`에서 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 완료 이관된다.
- `pnpm wf verify`(전체 테스트 · biome · `fullTypecheck` 포함), `pnpm wf check-links`, `pnpm wf check-qa`, `pnpm wf check-docs`, `pnpm wf check-meta`가 모두 오류 없이 통과한다.

### 범위 밖 (비목표)
- **코드 펜스 안의 과거 인용·발췌 원문 수정:** [`2026-08-15-canon-quote-guard-plan.md`](2026-08-15-canon-quote-guard-plan.md) L23과 [`2026-12-09-workflow-refactor-6-plan.md`](2026-12-09-workflow-refactor-6-plan.md) L148은 코드 펜스 안의 과거 원문 발췌이며 링크 검사 대상이 아니므로 수정하지 않는다.
- **`CSO_PATHS` 안의 설명 주석 2곳 수정:** `.claude/lib/canon.mjs` L72와 `tests/helpers/LinkCheck.ts` L230~231은 기능·테스트 동작에 영향이 없는 예시 주석이고 `CSO_PATHS`에 속하므로 건드리지 않는다.
- **백로그 열린 항목의 비링크 평문 출처 수정:** [`backlog-implement.md`](../backlog-implement.md)의 `C1`(L22) · `F10`(L104)과 [`backlog-docs.md`](../backlog-docs.md) 머리말(L24)은 링크가 없는 역사적 출처 표기이므로 무관 항목을 불필요하게 편집하지 않는다.
- **`F116` 3차(정본 본문 이력 서사 걷기) 및 `F165` 실행:** 사용자 결정에 따라 `F75` 종결까지만 진행하고, 이후 현재 버전 백업 브랜치 분기 및 새 게임 전환으로 넘어간다.

---

## 2. 대안 비교와 설계 결정

### 2.1 게임 스크립트 6개 파일의 `ADR 002`·`ADR 006` 평문 주석 치환 포함 여부

| 대안 | 변경 내용 | 장단점 | 판정 |
|---|---|---|---|
| **A. 이번 슬라이스에 포함하고 주석 전용 QA 문서를 작성해 `F75`를 100% 종결** | `game/assets/scripts/**` 6개 파일의 주석 9줄만 소유 정본으로 치환 + [`docs/qa/adr-retire-cleanup-test.md`](../../qa/adr-retire-cleanup-test.md) 작성 | `backlog-docs.md`의 `F75` 요구사항(코드 주석 치환 포함)을 잔여 항목 0건으로 완전히 닫는다. 로컬에 `game/temp/tsconfig.cocos.json`이 있어 `fullTypecheck`가 자동 통과하고, 런타임 코드 변경이 없어 에디터 조립 비용이 없다 | **채택** |
| B. 문서·테스트만 정리(`skip-qa`)하고 코드 주석 6개는 보류·분리 | `game/**`를 건드리지 않아 QA 문서 작성을 피한다 | `docs/decisions/`가 사라진 뒤에도 게임 코드 6곳에 없는 `ADR 002`·`ADR 006` 표기가 남아 `F75` 완료 조건이 불완전해진다 | 기각 |

### 2.2 과거 세션·QA 문서의 `decisions/` 링크 처리 방식

[`docs-references.md`](../spec/docs-references.md) §9·§10은 정본이 삭제·통합돼 가리킬 파일이 사라졌을 때 그 규칙을 이어받은 정본으로 링크를 다시 거는 경로 치환을 과거 기록 불수정 원칙의 명시적 예외로 허용한다. 이때 [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts) L323이 「링크 표시 텍스트가 `.md`로 끝나면 가리키는 파일명과 같아야 한다」고 검사하므로, 문맥을 둘로 나눠 처리한다.

| 대안 | 처리 방식 | 장단점 | 판정 |
|---|---|---|---|
| **A. 소유 정본 지목 링크는 정본으로 재지정, 삭제된 파일 자체 지칭은 평문 코드 스팬으로 전환** | ① `[ADR 00x](../../decisions/...)`처럼 규칙 위치를 가리키는 링크는 소유 정본 상대 경로로 재지정한다(표시 텍스트가 `.md` 파일명이면 새 정본 파일명으로 맞춘다). ② `2026-12-10-adr-retire-absorb-plan.md` L16~20과 `docs/decisions/README.md` 3건처럼 삭제된 ADR 파일 자체를 지칭하는 문맥은 링크만 벗겨 평문 코드 스팬(`` `001-cocos-version.md` `` · `` `docs/decisions/README.md` ``)으로 보존한다 | `DocLinks.test.ts`의 깨진 링크 0건과 파일명 일치 단언을 모두 만족하면서도, "ADR 001 파일 내용이 정본에 없었다"는 과거 문맥이 왜곡되지 않는다 | **채택** |
| B. 모든 `decisions/` 링크를 일괄적으로 소유 정본 링크로 치환 | `2026-12-10-adr-retire-absorb-plan.md` L16~20까지 정본 파일명으로 치환한다 | "ADR 001(`ops-build.md`)의 내용이 `ops-build.md`에 없다"처럼 문장 의미가 모순된다 | 기각 |
| C. `DocLinks.test.ts`에 `decisions/` 링크 예외 목록을 추가 | 과거 세션·QA 문서의 깨진 링크를 검사에서 면제한다 | 검사기에 영구 예외가 생겨 링크 회귀망의 신뢰도가 떨어지고, 독자가 클릭할 때마다 404를 만나게 된다 | 기각 |

### 2.3 테스트 전략 — 영구 회귀망 확장 대 신규 슬라이스 테스트 파일

| 대안 | 방식 | 장단점 | 판정 |
|---|---|---|---|
| **A. 기존 영구 회귀망 [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts)를 직접 확장하고 `wf skip-test` 기록** | 기존 `.html` 부재 단언(L375~385)을 `docs/decisions/` 아래 추적 파일 0건 단언으로 승격해 `qa-setup`에서 RED를 먼저 확인한다 | `F88`·`F94`에서 정리한 일회성 과거-사건 테스트 파일 누적을 막고, 직전 `canon-history-strip-b` 슬라이스와 같은 패턴으로 영구 가드를 유지한다 | **채택** |
| B. `tests/docs/AdrRetireCleanup.test.ts` 신규 생성 | 슬라이스 전용 테스트 파일을 새로 만든다 | 폐지 완료 이후에도 일회성 슬라이스 이름 테스트 파일이 영구히 남아 [`DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts)와 검사 역할이 분산된다 | 기각 |

---

## 3. 사전 실측 결과 (2026-12-14 저장소 전수 대조)

- **브랜치 기준:** 로컬 `main`과 `origin/main`이 `cc682f7`로 일치한다.
- **`GEMINI.md` 구조:** [`GEMINI.md`](../../../GEMINI.md)는 1행에서 `@[Project Guidelines](CLAUDE.md)`로 `CLAUDE.md`를 인라인 포함하므로 `CLAUDE.md`만 수정하면 `GEMINI.md`에도 자동 반영되며, 크기 감소로 의무 독서 예산(38,000자)과 `GEMINI.md` 확장 상한(24,000B) 모두 여유가 늘어난다.
- **테스트 보호 문자열 확인:** [`DocsReferences.test.ts`](../../../tests/docs/DocsReferences.test.ts) L195~201이 검사하는 `docs-references.md` 절 제목 5개(`## 2. 참조 방향`, `## 4. 순환 참조를 만들지 않는다`, `## 5. 절 번호`, `## 9. 과거 결정 기록은 고치지 않는다`, `## 11. 기각·뒤집힌 안을 남기는 법`)와 `CLAUDE.md` Knowledge Base 표의 `| 문서끼리 어떻게 참조하나 |` 행은 그대로 유지한다.
- **로컬 전체 타입 검사 준비:** `game/temp/tsconfig.cocos.json`이 존재하므로 `game/**` 주석 변경 시 활성화되는 `fullTypecheck`와 `check-meta`가 이 장비에서 정상 실행된다.
- **소유 정본 매핑 기준 (1차 `adr-retire-absorb` 실물 절 제목 확인):**

| 구 ADR 파일 | 소유 정본 및 대응 절 |
|---|---|
| `001-cocos-version.md` | [`docs/development/spec/ops-build.md`](../spec/ops-build.md) §1.5 |
| `002-scripts-logic-pattern.md` | [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md#폴더-구조) (`## 폴더 구조`) |
| `003-testing-strategy.md` | [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md#테스트-전략) (`## 테스트 전략`) |
| `004-workflow-state-machine.md` | [`docs/development/workflow/README.md`](../workflow/README.md#설계-원칙과-경계) (`## 설계 원칙과 경계`) |
| `005-i18n-approach.md` | [`docs/development/spec/code-i18n.md`](../spec/code-i18n.md#0-방식-선택--자체-경량-t) §0 |
| `006-collision-hitbox.md` | [`docs/development/spec/game-combat.md`](../spec/game-combat.md#1-형태--플레이어는-사각형-적-진영은-원) §1 |
| `007-skin-hitbox-independence.md` | [`docs/development/spec/game-combat.md`](../spec/game-combat.md#3-판정-수치는-데이터의-고정값이다--스킨과-무관하다) §3 |

---

## 4. 구현 계획

### 4-1. 지침·루트 문서·정본 4종·트러블슈팅 정리 (8파일)

> **쉬운 풀이:** 저장소 안내 문서와 정본에서 "ADR 층을 없앨 예정이다"라는 문구와 옛 `docs/decisions/` 링크를 모두 지우고, 앞으로는 세션 문서와 정본만 쓰도록 현재 기준으로 정리한다.

- **[`CLAUDE.md`](../../../CLAUDE.md):**
  - L19 트리에서 `├── decisions/              # Architecture Decision Records (ADR, 폐지 예정 — F75)` 줄 삭제.
  - L68 Knowledge Base 표에서 `docs/decisions/` 제거(`docs/development/sessions/`만 유지).
  - L70 안내문을 현재 기준으로 갱신: `- **결정은 세션 문서와 정본에 나눠 적는다(ADR 층 폐지).** 결정 경위(「왜」)는 세션 문서에, 현재 명세(「지금」)는 정본의 해당 절에, 반전·기각된 대안은 정본 최하단에 적는다.`
- **[`README.md`](../../../README.md):**
  - L179 `│   └── decisions/ ...` 줄 삭제 및 바로 위 L178 트리 기호를 `└── development/`로 정리.
  - L259~266 `- **핵심 아키텍처 결정 기록 (ADR):**` 및 하위 ADR 001~007 링크 블록 삭제.
- **[`docs/development/spec/docs-references.md`](../spec/docs-references.md):**
  - §1 표(L20): `· docs/decisions/(폐지 예정 — F75)` 제거.
  - §2(L30): `정본은 세션 문서나 ADR을` → `정본은 세션 문서를`.
  - §7(L121): `**대상은 세션 문서이고 ADR은 아니다.** ...` 폐지 예정 설명 문단 삭제.
  - §9(L131): `세션 문서와 ADR은` → `세션 문서는`, `새 ADR은 쓰지 않는다 — ` 제거(반전 기록 규칙 본문 유지).
  - §12 표(L188): `DocLinks.test.ts` 설명을 `정본 층 다섯 곳의 sessions/·폐지된 decisions/ 링크 및 docs/decisions/ 추적 파일 부재`로 동기화.
  - 최하단 `## 기각된 대안`에 `- **독립 ADR 층 (docs/decisions/) 유지** (2026-09-28 폐지 결정, 2026-12-14 제거) — 결정 경위는 세션 문서가, 현재 명세는 정본이 이미 담당해 이중 관리와 노후화를 유발` 추가.
- **[`docs/development/spec/docs-writing-style.md`](../spec/docs-writing-style.md):**
  - L3·L10의 `세션 기록·ADR 등` → `세션 기록 등`.
- **[`docs/development/spec/README.md`](../spec/README.md):**
  - L5의 `(../sessions/·../../decisions/)` → `(../sessions/)`.
- **[`docs/design/spec/README.md`](../../design/spec/README.md):**
  - L5의 `(../../development/sessions/·../../decisions/)` → `(../../development/sessions/)`.
  - L31의 `` `docs/decisions/`가 아니라 여기 둔다. `` → `` 결정 기록 폴더(`../../development/sessions/`)가 아니라 여기 둔다. ``
- **[`docs/development/troubleshooting/workflow-state-cross-machine.md`](../troubleshooting/workflow-state-cross-machine.md):**
  - L5의 ADR 004 링크를 `[워크플로 절차 및 설계 원칙](../workflow/README.md#설계-원칙과-경계)`로 교체.
- **[`docs/development/backlog.md`](../backlog.md):**
  - L106(`F66`)의 `[ADR 007](../decisions/007-skin-hitbox-independence.md)`를 ``[`spec/game-combat.md`](spec/game-combat.md#3-판정-수치는-데이터의-고정값이다--스킨과-무관하다) §3(구 ADR 007)``으로 교체.

### 4-2. 과거 세션 16개 · QA 3개 문서의 `decisions/` 링크 치환 (19파일)

> **쉬운 풀이:** `docs/decisions/` 폴더를 지웠을 때 옛 세션·QA 문서의 링크가 404로 깨지지 않도록, 규칙 위치를 가리키던 링크는 그 규칙을 이어받은 정본 문서로 연결하고 사라진 파일명 자체를 부르던 곳은 평문 표기로 바꾼다.

- **소유 정본으로 링크 타깃 재지정 (표시 텍스트 유지, 10개 세션 + 1개 QA):**
  - [`2026-05-16-cocos-setup-plan.md`](2026-05-16-cocos-setup-plan.md) L66 (ADR 001 → `../spec/ops-build.md#15-엔진-버전과-assetsresources-배치-원칙`)
  - [`2026-05-24-xp-system-design.md`](2026-05-24-xp-system-design.md) L6 (ADR 002 · 003 → `../spec/code-conventions.md#폴더-구조`, `../spec/code-conventions.md#테스트-전략`)
  - [`2026-06-02-spell-pattern-engine-plan.md`](2026-06-02-spell-pattern-engine-plan.md) L10~11 (ADR 002 · 003 → `../spec/code-conventions.md#폴더-구조`, `../spec/code-conventions.md#테스트-전략`)
  - [`2026-06-03-spell-enhancement-framework-plan.md`](2026-06-03-spell-enhancement-framework-plan.md) L11~12 (ADR 002 → `../spec/code-conventions.md#폴더-구조`, ADR 005 → `../spec/code-i18n.md#0-방식-선택--자체-경량-t`)
  - [`2026-06-11-i18n-key-guard-plan.md`](2026-06-11-i18n-key-guard-plan.md) L6 (ADR 005 → `../spec/code-i18n.md#0-방식-선택--자체-경량-t`)
  - [`2026-06-16-magic-explosion-plan.md`](2026-06-16-magic-explosion-plan.md) L10 (ADR 002 → `../spec/code-conventions.md#폴더-구조`)
  - [`2026-06-17-card-layer-fix-plan.md`](2026-06-17-card-layer-fix-plan.md) L10 (ADR 001 → `../spec/ops-build.md#15-엔진-버전과-assetsresources-배치-원칙`)
  - [`2026-07-22-player-mage-art-plan.md`](2026-07-22-player-mage-art-plan.md) L16 (ADR 006 → `../spec/game-combat.md#1-형태--플레이어는-사각형-적-진영은-원`)
  - [`2026-08-04-art-decision-audit.md`](2026-08-04-art-decision-audit.md) L6 (ADR 006 · 007 → `../spec/game-combat.md#1-형태--플레이어는-사각형-적-진영은-원`, `../spec/game-combat.md#3-판정-수치는-데이터의-고정값이다--스킨과-무관하다`)
  - [`2026-08-06-player-front-cut-generation.md`](2026-08-06-player-front-cut-generation.md) L203 · L230 (ADR 007 → `../spec/game-combat.md#3-판정-수치는-데이터의-고정값이다--스킨과-무관하다`)
  - [`docs/qa/player-final-art-test.md`](../../qa/player-final-art-test.md) L17 · L96 (ADR 007 → `../development/spec/game-combat.md#3-판정-수치는-데이터의-고정값이다--스킨과-무관하다`)
- **표시 텍스트가 `.md` 파일명인 정본 지목 링크 (표시 파일명도 함께 교체, 3개 세션 + 2개 QA):**
  - [`2026-07-23-player-hitbox-plan.md`](2026-07-23-player-hitbox-plan.md) L6(`../spec/game-combat.md` §1) · L30(`../spec/game-combat.md` §2)
  - [`2026-07-24-player-4dir-plan.md`](2026-07-24-player-4dir-plan.md) L6 (`../spec/game-combat.md`)
  - [`2026-08-03-collision-shape-audit.md`](2026-08-03-collision-shape-audit.md) L237(표시 파일명 교체) + L4·L7·L8·L22·L131·L198·L219·L221(타깃만 `../spec/game-combat.md` 해당 절로 교체)
  - [`docs/qa/player-4dir-test.md`](../../qa/player-4dir-test.md) L4 (`../development/spec/game-combat.md`)
  - [`docs/qa/player-hitbox-test.md`](../../qa/player-hitbox-test.md) L4 (`../development/spec/game-combat.md`)
- **삭제된 ADR 파일명 자체를 지칭하는 링크 (평문 코드 스팬 전환, 3개 세션):**
  - [`2026-09-16-workflow-diet-brief.md`](2026-09-16-workflow-diet-brief.md) L98 (`` `docs/decisions/README.md` ``)
  - [`2026-12-09-v01-design-archive-index.md`](2026-12-09-v01-design-archive-index.md) L119 (`` `docs/decisions/README.md` ``)
  - [`2026-12-10-adr-retire-absorb-plan.md`](2026-12-10-adr-retire-absorb-plan.md) L16~20(001~007 7건) · L55(`docs/decisions/README.md` 1건)

### 4-3. 코드 · 테스트 평문 주석 치환 (7파일, 동작 변경 0줄)

> **쉬운 풀이:** 게임 코드와 테스트 주석에 남아 있던 `ADR 002` · `ADR 006` 표기를 실제 규칙이 있는 정본 문서 경로와 절 번호로 바꿔, 주석만 읽고도 바로 정본을 찾을 수 있게 한다.

- `ADR 006` → `docs/development/spec/game-combat.md §1`:
  - [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts) L104 · L828
  - [`EnemyProjectile.ts`](../../../game/assets/scripts/components/enemy/EnemyProjectile.ts) L29 · L108
  - [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts) L23 · L25
  - [`HitboxLogic.ts`](../../../game/assets/scripts/logic/combat/HitboxLogic.ts) L1
  - [`PlayerHitbox.test.ts`](../../../tests/game/combat/PlayerHitbox.test.ts) L5
- `ADR 002` → `docs/development/spec/code-conventions.md 폴더 구조`:
  - [`HudFormatLogic.ts`](../../../game/assets/scripts/logic/ui/HudFormatLogic.ts) L2
  - [`ResultStatsLogic.ts`](../../../game/assets/scripts/logic/ui/ResultStatsLogic.ts) L6

### 4-4. `docs/decisions/` 삭제 및 회귀 테스트 강화

> **쉬운 풀이:** `docs/decisions/` 폴더 9개 파일을 완전히 삭제하고, 앞으로 누군가 폐지된 `docs/decisions/` 폴더에 파일을 다시 만들면 자동 테스트가 즉시 실패하도록 잠근다.

- **`git rm -r docs/decisions`** 실행(9개 파일: `001`~`007`, `README.md`, `assets/004-feature-dev-workflow-state-machine.svg`). `DocLinks.test.ts`가 `git ls-files` 추적 목록을 읽으므로 작업 트리 삭제가 아니라 반드시 `git rm`으로 인덱스에서 제거한다.
- **[`tests/logic/DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts):**
  - L143~151 상대 경로 단위 테스트의 가상 경로 예시(`../decisions/001.md`)를 현행 폴더 구조 예시(`../planning/roadmap.md` → `docs/development/planning/roadmap.md`)로 교체한다.
  - L367 정본 → `(?:sessions|decisions)\/` 링크 차단은 폐지 경로 재유입 방어선으로 유지한다.
  - L375~385 `docs/decisions/ 아래에 .html이 없다` 단언을 `폐지된 docs/decisions/ 아래에 추적 파일이 없다 (F75)`로 승격한다(`[...tracked].filter((p) => p.startsWith('docs/decisions/'))`가 `[]`임을 단언 — 파일 확장자 무관하게 모든 유입과 목업 오배치를 함께 차단).

### 4-5. 백로그 갱신 ([`backlog-docs.md`](../backlog-docs.md) · [`backlog-implement-archive.md`](../backlog-implement-archive.md))

> **쉬운 풀이:** 문서 백로그에서 `F75`가 마지막 마무리 단계임을 표시하고, 사용자 승인 뒤 `pr-ready`에서 아카이브로 완료 이관한다.

- **`implementation` 단계:** [`backlog-docs.md`](../backlog-docs.md)의 `F75` 행 상태를 `진행중(adr-retire-cleanup — 2차 폴더 삭제·참조 정리)`로 갱신하고 출처에 이 계획 문서 링크를 추가한다.
- **`pr-ready` 단계:** 이 계획 문서의 상태를 `완료`로 바꾸고, [`backlog-docs.md`](../backlog-docs.md)에서 `F75` 행을 제거해 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 하단에 완료 1줄로 이관한다.

---

## 5. 검증 계획

- **워크플로 경로 (`qa-setup`):**
  - 신규 슬라이스 테스트 파일을 만들지 않고 [`tests/logic/DocLinks.test.ts`](../../../tests/docs/DocLinks.test.ts)의 `docs/decisions/` 추적 파일 0건 단언을 먼저 추가해 RED를 확인한 뒤, `pnpm wf skip-test "신규 슬라이스 테스트 파일 대신 영구 회귀망 tests/logic/DocLinks.test.ts를 직접 확장해 docs/decisions/ 부재 RED 확인"`을 기록한다.
  - `game/assets/scripts/**` 주석 6개 파일이 변경되므로 `skip-qa`를 쓰지 않고 `docs/qa/adr-retire-cleanup-test.md`를 작성한다(주석 전용 변경으로 씬/프리팹·에디터 연결 변경 없음 명시 + `## 4. 자동 검증` 절 포함).
- **정본 등록 (`verification`):** 수정한 정본 4종을 모두 `pnpm wf canon-done`으로 등록한다.
  - `docs/development/spec/docs-references.md`
  - `docs/development/spec/docs-writing-style.md`
  - `docs/development/spec/README.md`
  - `docs/design/spec/README.md`
- **자동 검증 (`verification`):**
  - 신규 계획 문서와 QA 문서를 `git add`하고 `docs/decisions/`를 `git rm -r`로 스테이징한 상태에서 `pnpm wf start-verification` · `pnpm wf check-links` · `pnpm wf check-qa` · `pnpm wf check-docs` · `pnpm wf check-meta`를 실행한다.
  - `pnpm wf verify`에서 전체 vitest(`DocLinks.test.ts` · `DocsReferences.test.ts` · `CanonDoc.test.ts` · `ClaudeMdSplit.test.ts` · `DocsHygiene.test.ts` · `tests/docs/EolPolicy.test.ts` 포함), `biome`, `fullTypecheck` 모두 통과를 확인한다.
- **독립 코드 리뷰어 (`pass review`):**
  - 사용자 확정 리뷰어인 **`gpt`**(`codex exec`)로 30여 개 파일의 참조·링크 치환과 삭제 누락 여부·정본 규칙 준수를 독립 검토한다(`pnpm wf set-reviewer gpt` 기록 완료).
