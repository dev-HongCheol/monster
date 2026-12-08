# 코드 리뷰 이슈 — workflow-refactor-6

- **브랜치:** `feat/workflow-refactor-6`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트, 추론 수준 `high`)
- **검토 범위 (최신):** `f7535da..45433d1` (`f7535da5bbeba521da651138168405baeb6feb11..45433d19ba42b01d93a6cf2bdefc15e27f322cfc`)
- **계획 문서:** [`2026-12-09-workflow-refactor-6-plan.md`](../development/sessions/2026-12-09-workflow-refactor-6-plan.md)

---

## 1차 리뷰 (`f7535da..45433d1`)

- **검토 대상:** 변경 파일 7개 전체(`CLAUDE.md`, `docs/development/spec/ops-gbrain.md`, `docs/development/spec/docs-references.md`, `tests/logic/DocLinks.test.ts`, `docs/development/backlog-docs.md`, `docs/development/backlog-implement.md`, `docs/development/sessions/2026-12-09-workflow-refactor-6-plan.md`). `pnpm-lock.yaml`·바이너리·생성 에셋·`.meta`·`game/**`·`.claude/`·`.agents/` 변경 없음(0건).
- **강점:**
  - `CLAUDE.md`에서 제거한 4개 중복 영역(역할별 표, `### 주요 결정 기록 (ADR)`, `Knowledge Base` 중복 불릿·`지식 추가 기준`, `gbrain` 상세, `.meta` 시점 표·게이트 문단·틀린 `.gitignore` 문장)이 계획 §3과 일치하며, 모든 유효 규칙이 각 소유 정본(`ops-gbrain.md`, `ops-cocos-assets.md`, `docs-references.md`, `backlog.md`)에 완비돼 있어 규칙 유실이 없다.
  - `ops-gbrain.md` §6.1로 옮긴 검색 라우팅 설명이 Grep·낡은 색인·PGLite 잠금의 실패 원인을 그대로 보존했고, `CLAUDE.md`의 굳은 말투(「든다」)도 함께 정리했다.
  - `docs/development/templates/`를 `CLAUDE.md`·`docs-references.md` §1·§12·`DocLinks.test.ts`(`CANON_SCOPE`·`layers`·단위 테스트)에 동시 편입해 역링크 검사 사각지대를 닫았고, `templates-extra/a.md` 음성 케이스로 접두사 오탐을 방어했다.
  - 실측 결과 `CLAUDE.md` 8,897자, `GEMINI.md` 확장 17,999B(여유 6,001B, 목표 4,000B 이상), 의무 독서 합계 34,076자(여유 3,924자, 목표 3,500자 이상)로 목표를 초과 달성했고 `backlog-docs.md`(`F96`) 숫자와 일치한다.
  - 문서 참조 규칙 5대 항목(소유권 중복 해소·단방향 포인터·값 의존 없음·순환 참조 없음·세션 계획 자기완결성)과 기존 회귀 테스트 6종의 고정 문구·절 번호가 모두 유지됐다.
- **종합 판정:** `Yes` (병합 가능)

### Critical

없음.

### Important

없음.

### Minor (기록 유지 — 현 슬라이스 미수정)

1. **`docs/development/backlog-docs.md:36` — `F75` 행의 `CLAUDE.md` 대상 표기 보강 여지**
   - **내용:** `CLAUDE.md` Knowledge Base 표(68행) 셀에도 `docs/decisions/`가 남아 있어 `F75` 행을 `` `CLAUDE.md`(트리 `decisions/` 줄 · Knowledge Base 표·아래 ADR 줄) ``로 적으면 더 완전하다.
   - **판단:** `F75` 실행 시 `CLAUDE.md` 전체에서 `decisions/`를 검색해 제거하는 절차이므로 실해가 작아 현 슬라이스에서는 미수정하고 Draft PR 검토 포인트에 남긴다.

2. **`tests/logic/DocLinks.test.ts:283-294` — 영구 회귀 테스트 예시 경로 중립화 및 경계 케이스 보강 여지**
   - **내용:** `nonCanonPaths`의 세션·QA 예시 경로에 이번 슬라이스 파일명이 들어가 있으며 `docs/decisions/...`·`docs/design/templates/...` 음성 케이스를 더할 수 있다.
   - **판단:** 기능 결함이 없는 스타일·추가 커버리지 제안이므로 현 슬라이스에서는 미수정한다.

3. **`docs/development/spec/ops-gbrain.md:7`, `docs/development/spec/docs-references.md:7` — 이력 줄 백틱 표기 일관성**
   - **내용:** 새로 추가한 `2026-12-09` 이력 줄의 `CLAUDE.md`·`docs/development/templates/`가 백틱 없이 평문으로 적혀 있다.
   - **판단:** 승인된 계획 원안과 일치하는 경미한 표기 취향 차이므로 현 슬라이스에서는 미수정한다.

---

## 실행·검사 증거 및 잔여 위험

- **통합 검사 (`pnpm wf start-verification` 및 `pass review` 재실행):** `biome` 통과, `typecheck(full)` 통과, `vitest` 62개 파일(통과 2,161 · 실패 0 · 스킵 1, `DocLinks`·`DocsReferences`·`ClaudeMdSplit`·`AgyHookUxPolish`·`WfGateAndHookPolish`·`WfReviewerAndOps` 포함) 통과.
- **절차 문서 정합 (`pnpm wf check-docs`):** `phase 6개 + README.md` 정합 통과.
- **예산 실측:** `CLAUDE.md` 8,897자(-2,693자), `GEMINI.md` 확장 17,999B(여유 6,001B), 의무 독서 합계 34,076자(여유 3,924자).
- **미검증 항목:** 없음(게임 런타임 코드·씬·프리팹·에셋 변경 없음).
- **잔여 위험 및 롤백:** 기존 테스트 계약과 링크·예산 회귀망으로 전수 검증돼 위험은 낮다. 문제가 드러나면 이 브랜치의 커밋을 되돌려(`git revert`) 즉시 원복할 수 있다.
