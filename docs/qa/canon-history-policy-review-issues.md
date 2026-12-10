# 코드 리뷰 이슈 — `canon-history-policy`

- **브랜치:** `feat/canon-history-policy`
- **최종 리뷰 커밋:** `481cac2` (1차 — 수정 후 2차 재리뷰 예정)
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **계획 문서:** [`2026-12-10-canon-history-policy-plan.md`](../development/sessions/2026-12-10-canon-history-policy-plan.md)

---

## 1차 리뷰 (`2788013..481cac2`, 2026-12-10)

### 검토 범위
- 대상 커밋: `2788013eff510df51d5db6a8de92e2c3d855623c..481cac272effcdc472c1c76a501999af0e6dac1d` (6개 파일, `+263 / -40`)
- 확인 파일: `.claude/lib/canon.mjs`, `tests/workflow/CanonDoc.test.ts`, `docs/development/spec/docs-references.md`, `CLAUDE.md`, `docs/development/backlog-docs.md`, `docs/development/sessions/2026-12-10-canon-history-policy-plan.md`
- `.meta` 확인: 0건 (추가·수정·삭제 없음)

### 강점
- `docs/development/spec/docs-references.md` §11에 이력 폐지·표준 4요소·본문 이력 서사 4종 금지·최하단 `## 기각된 대안` 배치 규칙을 명문화하고 같은 문서를 첫 모범 문서로 정돈했다.
- `.claude/lib/canon.mjs` 변경이 순수 템플릿 조합에 한정되며 입력 검증·안전 실패·LF 이식성·보안 기본선을 유지한다.
- `CLAUDE.md` 갱신 뒤에도 의무 독서 예산(38,000자)과 `GEMINI.md` 확장 크기(24,000바이트) 여유를 유지했다.

### 이슈

#### Critical
- 이슈 없음

#### Important
1. **수정됨** — `docs/development/templates/code-reviewer.md:40`: `docs-references.md` §12에 기계 불가 6번째 항목(`§11 정본 본문 이력 서사 금지`)을 추가했으나 공용 코드 리뷰 템플릿 체크리스트는 5가지로 남아 있었다. → `code-reviewer.md:40` 목록을 6가지로 갱신하고 `정본 본문 이력 서사 금지`를 추가해 동기화했다.

#### Minor
1. **수정됨** — `docs/development/spec/docs-references.md:193`: §12 표에 미정의 이름이자 진행 예정 스냅샷인 `(2차 정리 뒤 spec/ 전체로 확대)`가 들어 있었다. → 괄호를 제거하고 현재 기계 검사 범위만 적었다.
2. **수정됨** — `docs/development/spec/docs-references.md:162`: §11 항목명 `지운 절의 묘비`가 `docs-writing-style.md`의 비유 금지 규칙과 어긋났다. → `지운 절의 삭제 흔적`으로 고쳤다(계획 문서·백로그도 함께 일치).
3. **수정됨** — `docs/development/sessions/2026-12-10-canon-history-policy-plan.md:18,71-77` 및 `docs/development/backlog-docs.md:48`: 사전 실측 정본 수(19종 vs 20종)와 글자 수 합산(10,012자 + 3,487자 = 13,499자) 및 변경 후 예산 예상에 불일치가 있었다. → `2788013` 실물 기준 수치와 실측 예산으로 정정했다.
4. **수정됨** — `tests/workflow/CanonDoc.test.ts:253,282-295`: `NO_HISTORY_CANON` 화이트리스트 방식이라 수동 신규 정본의 이력 줄·`최종 갱신`·`## 변경 이력` 부재를 1차에서 즉시 막지 못했다. → 미정리 13종만 담는 임시 예외 집합 `LEGACY_HISTORY_CANON`으로 반전해 신규·정리 완료 `spec/` 정본 전체에 즉시 강제하도록 강화했다(`renderCanonDoc`에도 `**최종 갱신:**` 부재 단언 추가).

### 정책 · 설계 의견 (기록 전용)
- `tests/workflow/CanonDoc.test.ts`의 자동 검사 대상(`CANON_DIRS`)은 현재 `docs/development/spec` · `docs/design/spec` 두 폴더이며 `docs/planning/` 5종은 제외돼 있다. 2차 슬라이스(`canon-history-strip`) 계획 시 `docs/planning/` 정본까지 자동 회귀 검사에 편입할지 사용자 판단으로 확정한다(백로그 `F116`에 메모 반영).

### 1차 종합 판정
- **병합 가능 여부:** `With fixes` (Important 1건 · Minor 4건 모두 수정 반영 완료 → 2차 재리뷰 진행)
