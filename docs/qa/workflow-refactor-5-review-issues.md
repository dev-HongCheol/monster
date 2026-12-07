# 코드 리뷰 이슈 — workflow-refactor-5

- **브랜치:** `feat/workflow-refactor-5`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **검토 범위 (최신):** `5fd5e30..a01db44`
- **계획 문서:** [`2026-12-07-workflow-refactor-5-plan.md`](../development/sessions/2026-12-07-workflow-refactor-5-plan.md)

---

## 1차 리뷰 (`5fd5e30..a9a4e74`)

- **검토 대상:** 변경 문서 6개 전체 (`docs/development/workflow/planning.md`, `docs/development/workflow/qa-setup.md`, `docs/development/workflow/implementation.md`, `docs/development/backlog-docs.md`, `docs/development/backlog-implement.md`, `docs/development/sessions/2026-12-07-workflow-refactor-5-plan.md`). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(`git diff --name-status 5fd5e30..a9a4e74 -- '*.meta'` 0건).
- **강점:**
  - 절차 문서 3종이 승인된 계획 §3.1~§3.3 문구와 글자 단위로 일치하며, 범위 밖 파일이나 미커밋 `F164`가 섞이지 않았다.
  - 배달 절차 문서 6종 합계 실측(13,028자)이 상한(13,575자) 이내이며 `F121` 기록과 일치하고, `DocsReferences.test.ts` 고정 문구 세 가지와 `## 나가는 게이트:` 제목 계약이 모두 유지됐다.
  - 굳은 말투·영어 용어 혼용·본문 `phase` 표기·대형 기획 스킬 및 `superpowers:TDD` 상시 호출 의무를 제거하면서도 생략 규칙 4갈래·에디터 조립 레시피·`ops-cocos-assets.md` §1 계약 등 핵심 규칙과 실패 증상을 보존했다.
  - 정본→결정 기록 역링크 0건, 깨진 링크 0건, 기계 미검사 참조 규칙 5가지와 보안 기본선을 충족했다.
- **종합 판정:** `Yes` (병합 가능 — Minor 5건은 선택 개선 권고)

### Critical

없음.

### Important

없음.

### Minor

1. **수정됨 (`a01db44`) — `planning.md` 설계 점검 항목의 미정의·과거 대비 표현(「대형 기획 스킬 대신」)**
   - **위치:** `docs/development/workflow/planning.md:14`
   - **문제:** 「대형 기획 스킬」이 무엇인지 이 문서 안에 정의가 없어, 이전 판의 `/office-hours`·`/autoplan`을 걷어낸 맥락을 모르는 독자나 새 세션 AI가 범위를 추측해야 한다.
   - **조치:** 「대형 기획 스킬 대신」을 빼고 현재 규칙만 직접 서술(`이번 변경에 걸리는 항목만 확인한다(불확실할 때만 \`/grill-me\`를 종료 조건과 함께 선택 호출).`)하도록 고쳤다.

2. **수정됨 (`a01db44`) — `qa-setup.md`의 「고치거나 베끼지 않는다(완료 기록이 사라진다)」 괄호 인과 결합**
   - **위치:** `docs/development/workflow/qa-setup.md:27`
   - **문제:** 「고치지 않는다」(완료 기록 소실)와 「베끼지 않는다」(낡은 씬 구조 복사)를 한 묶음으로 두고 뒤에 괄호 이유 하나만 붙여 인과 대상이 모호해질 여지가 있었다.
   - **조치:** `고치지 않고(완료 기록이 사라진다) 베끼지도 않는다.`로 인과 대상을 분리했다.

3. **수정됨 (`a01db44`) — `qa-setup.md` 테스트 파일명 PascalCase 규칙의 실패 증상 축약**
   - **위치:** `docs/development/workflow/qa-setup.md:6`
   - **문제:** 파일명 규칙을 줄이면서 원문에 있던 「그래야 아래 게이트가 찾는다」는 실패 증상이 빠졌다.
   - **조치:** `파일명은 슬러그의 PascalCase로 맞춰야 아래 게이트가 찾는다.`로 실패 증상을 복원했다.

4. **수정됨 (`a01db44`) — 계획 문서 내 신규 운영 규칙 개수 표기 불일치 (`6종` vs `5종`)**
   - **위치:** `docs/development/sessions/2026-12-07-workflow-refactor-5-plan.md:20`, `243`
   - **문제:** 같은 계획 문서 안에서 20행은 `6종`, 243행은 `5종`으로 다르게 적혀 후속 `5b` 인용 시 혼선을 줄 수 있었다.
   - **조치:** 19행에 나열된 5종 항목에 맞춰 20행을 `5종`으로 통일하고, Minor 1~3·5 반영 뒤 재실측한 합계(`13,039자`)를 계획 문서와 `backlog-docs.md`(`F121`)에 동기화했다.

5. **수정됨 (`a01db44`) — `planning.md` 리스트 아이템 뒤 코드 펜스·보충 문단 들여쓰기 단절**
   - **위치:** `docs/development/workflow/planning.md:26-32`
   - **문제:** 26행 불릿 아래의 예시 코드 펜스(28~30행)와 보충 문단(32행)이 0칸 들여쓰기라 마크다운 렌더링 시 리스트가 26행에서 끊겨 보였다.
   - **조치:** 28~32행을 2칸 들여쓰기해 26행 불릿 하위로 묶고, 계획 문서 §3.1에도 동일하게 반영해 `DocsReferences.test.ts`와 링크 검사 통과를 확인했다.

### 정책 · 설계 의견 (기록 전용)

- **`planning.md:36` · `implementation.md:25`의 `/compact` 표기와 중단 시 커밋 범위:** 현재 문구는 `.agents/hooks/thinking-gate-agy.mjs`와 일치하므로 결함은 아니다. 다만 `/compact`는 Claude Code 슬래시 명령이므로 공존 기준에서는 「컨텍스트 압축(`/compact`)이나 새 세션」 형태가 더 중립적이며, 구현 도중 테스트가 깨진 상태에서 35%에 도달했을 때 임시 커밋 허용 여부는 6단계에서 `CLAUDE.md` 전역 규칙으로 올릴 때 함께 정리하는 편이 모호함이 없다(사용자 판단 영역이므로 기록만 남기고 수정하지 않음).

---

## 재리뷰 (2차, `5fd5e30..a01db44`)

- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **검토 대상:** 변경 문서 6개 전체 (`a01db44`까지 반영된 상태). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(`git diff --name-status 5fd5e30..a01db44 -- '*.meta'` 0건).
- **강점:**
  - 1차 리뷰 Minor 5건이 모두 계획 문서와 절차 문서 2종·백로그에 오차 없이 반영됐고, 구 수치(`13,028`·`6종` 등) 잔존이 0건이다.
  - 배달 절차 문서 6종 합계 실측(`13,039자`, 상한 대비 여유 `536자`)이 `F121` 및 계획 문서와 1자 오차 없이 일치한다.
  - `planning.md:28-32`의 2칸 들여쓰기가 `LinkCheck.ts`·`DocsReferences.test.ts` 및 마크다운 리스트 구조와 충돌하지 않으며, 문서 작성·참조 규칙(`docs-references.md` §12)과 보안 기본선을 충족한다.
- **이슈:** 없음 (Critical 0 · Important 0 · Minor 0).
- **정책 · 설계 의견:** 1차 리뷰 기록 외 추가 사항 없음.
- **종합 판정:** `Yes` (병합 가능)
