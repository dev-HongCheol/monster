# F183c-1 독립 코드 리뷰 기록

- **브랜치:** `feat/f183c-prose-grep-and-test-split`
- **리뷰어:** GPT (`codex exec`, `gpt-6.3-astra`, `medium`)
- **BASE:** `bc1b6042329065d24b50f1f15c97cbf92cb9b366`
- **최신 HEAD:** `bd7238458fc7f4f11dbcc5ce246ab96d33b3e740` (5차 재리뷰 `Yes` 확정)
- **계획:** [`2026-12-24-f183c-prose-grep-and-test-split-plan.md`](../development/sessions/2026-12-24-f183c-prose-grep-and-test-split-plan.md)

## 1차 리뷰 (`bc1b604..179312f`)

- **검토 범위:** 변경 파일 16개(+263 / -538), `.meta` 변경 없음, `pnpm-lock.yaml`·생성 에셋 변경 없음.
- **판정:** `With fixes` (Critical 0 · Important 1 · Minor 2).
- **강점:**
  - `tests/workflow/AgyHookUxPolish.test.ts:2481-2505`: 표 헤더에서 열 인덱스를 찾아 `최소 생각 레벨` 열만 대조하여 권장 모델 열(`High`/`XHigh`) 오탐 거짓 초록을 해소함.
  - `tests/docs/DocLinks.test.ts:309-313`, `tests/workflow/DocsHygiene.test.ts:77-81`: 구 사본 부재 단언만 제거하면서 프로덕션 모듈 직접 import·호출 검증을 유지함.
  - `tests/workflow/ClaudeMdSplit.test.ts:441-472`: 확장 크기 단일 진실 검사가 유지되어 중복 `GEMINI.md` 24 KB 단언을 안전하게 정리함.
  - `docs/development/next-up.md:10-12`: 후속 선행 관계와 상태 어휘가 계획에 부합하며 UTF-8 크기 1,804 B로 상한 이내임.

### 이슈 및 조치

- **I1 (Important, 수정됨):** `tests/docs/DocsReferences.test.ts:181-189`(BASE 삭제분) · `tests/workflow/ClaudeMdSplit.test.ts:424-431, 483-493` — `alwaysReadDocs()`가 `targets.length >= 3`과 각 파일 실재만 검사하여 `docs/development/spec/docs-references.md`가 다른 실재 파일로 대체돼도 통과하는 공백이 확인됨.
  - **조치:** `tests/workflow/ClaudeMdSplit.test.ts`의 `의무 독서 예산 (재성장 차단)` `describe`에 `expect(targets).toContain('docs/development/spec/docs-references.md')` 단언을 명시적으로 추가함. (산문 grep 복원 불필요.)
- **M1 (Minor, 보류):** `tests/workflow/AgyHookUxPolish.test.ts:2494-2496` — 최소 생각 레벨 표에 동일 `phase` 행이 두 번 등장하면 `Map.set()`이 이전 값을 덮어씀.
  - **사유:** 현재 `docs/development/workflow/README.md` 표에 중복 행이 없으며 오작동 위험이 없는 저영향 개선 제안이므로 `F183c-1` 범위 밖으로 보류(필요 시 `F183c-4` 분할 시 함께 보강).
- **M2 (Minor, 수정됨):** `docs/development/sessions/2026-12-24-f183c-prose-grep-and-test-split-plan.md:117` — 표 셀 안의 인라인 코드 파이프 문자(`|`)가 이스케이프되지 않아 마크다운 표 열이 분리될 수 있음.
  - **조치:** 해당 표 셀의 `` `|` ``를 `` `\|` ``로 이스케이프함(명백한 1글자 마크다운 오타).

## 2차 재리뷰 (`179312f..887da84`, 전체 `bc1b604..887da84`)

- **검토 범위:** 재리뷰 3개 파일(+31 / -1), 전체 18개 파일(+293 / -538), `.meta` 변경 없음.
- **판정:** `With fixes` (Critical 0 · Important 1 · 신규 Minor 0 · M1 기존 보류 유지 · M2 수정 완료).
- **강점:** `docs-references.md` 경로 대체 실패 확인, `AgyHookUxPolish.test.ts` 열 대조, M2 파이프 이스케이프, M1 보류 사유 적절, 의무 독서 예산 36,549자 및 `next-up.md` 1,804 B 확인.

### 이슈 및 조치

- **I1 재검토 (Important, 수정됨):** `tests/workflow/ClaudeMdSplit.test.ts:424-431, 495-497` — `alwaysReadDocs()`가 `CLAUDE.md` 전체에서 `항상 읽는다` 줄을 검색해, `## Knowledge Base` 표에서 필수 참조 행을 제거하고 표 밖으로 옮겨도 통과하는 공백이 확인됨.
  - **조치:** `alwaysReadDocs()`의 추출 범위를 `## Knowledge Base` 절의 마크다운 표 행(`^\|`)으로 제한하고 기존 `expect(targets).toContain('docs/development/spec/docs-references.md')` 단언을 유지함(기존 JSDoc 의도와도 일치).

## 3차 재리뷰 (`887da84..a69aba1`, 전체 `bc1b604..a69aba1`)

- **검토 범위:** 수정분 2개 파일(+19 / -2), 전체 18개 파일(+311 / -539), `.meta` 변경 없음.
- **판정:** `With fixes` (Critical 0 · Important 1 · 신규 Minor 0 · M1 기존 보류 유지 · M2 수정 완료).
- **강점:** 다른 절 이동·일반 산문·다른 실재 정본 대체 사례가 모두 차단됨.

### 이슈 및 조치

- **I1 재검토 (Important, 수정됨):** `tests/workflow/ClaudeMdSplit.test.ts:426-435, 501-503` — `line.startsWith('|')`만으로는 같은 절에서 표 종료 후 독립 파이프 행으로 이동하거나 필수 행 직전에 빈 줄을 삽입한 사례를 거짓 통과시킴.
  - **조치:** `alwaysReadDocs()`가 `## Knowledge Base` 절 안에서 표 헤더와 GFM 구분선(`^\|(?:\s*:?-{3,}:?\s*\|)+$`)을 확인한 뒤 연속된 표 본문 행만 순회하고, 빈 줄이나 표가 아닌 줄을 만나면 즉시 `break`하도록 보강함(기존 `expect(targets).toContain('docs/development/spec/docs-references.md')` 단언 유지).

## 4차 재리뷰 (`a69aba1..9559e4d`)

- **검토 범위:** 수정분 2개 파일(+32 / -8), `.meta` 변경 없음.
- **판정:** `With fixes` (Critical 0 · Important 1 · 신규 Minor 0 · M1 기존 보류 유지).
- **강점:** 연속 표 범위 제한으로 3차 재리뷰의 기존 재현 사례(빈 줄·비표 행·표 종료 후 이동·대체)를 모두 차단함.

### 이슈 및 조치

- **I1 재검토 (Important, 수정됨):** `tests/workflow/ClaudeMdSplit.test.ts:433-448` — 헤더·구분선 열 개수를 비교하지 않으며, 본문 행 전체에서 경로·`항상 읽는다`를 검색해 구분선 불일치(`|------|`)와 초과 3번째 열 이동이 거짓 통과함.
  - **조치:** 사용자 결정(안 A)에 따라 이스케이프된 파이프(`\|`)·백슬래시(`\\`)를 구분해 닫힌 GFM 표 행을 분할하는 `splitGfmRow()`를 도입하고, 헤더·구분선 열 개수 일치(`sepCells.every(/^:?-{1,}:?$/)`)와 `정본` 열 인덱스 추출을 적용해 본문 행의 `정본` 열 셀에서만 `항상 읽는다`·경로를 검사하도록 보강함. 열 불일치·초과 열 이동·`\|`·빈 줄·표 종료 후 이동·`\\|` 회귀 테스트를 추가함.

## 5차 재리뷰 (`9559e4d..bd72384`)

- **검토 범위:** 수정분 2개 파일(+119 / -14), `.meta` 변경 없음.
- **판정:** **`Ready to merge: Yes`** (Critical 0 · Important 0 · 신규 Minor 1 보류 · M1 기존 보류 유지).
- **강점:** `splitGfmRow()`와 GFM 열 구조 검증으로 4차 I1의 열 불일치·초과 열 이동 문제가 모두 해소됐고, 회귀 사례 6종이 모두 기대대로 동작함을 확인함.

### 이슈 및 조치

- **M3 (Minor, 보류):** `tests/workflow/ClaudeMdSplit.test.ts:577-578` — 회귀 입력이 `claudeMd.replace('|------|------|', '|------|')`로 현재 구분선 표기에 의존해, 구분선을 `| --- | --- |` 등으로 바꿀 때 치환이 실패할 수 있음.
  - **사유:** 현재 문서에서 정상 동작하며 병합 차단 사유가 없는 테스트 유지보수 개선 제안이므로 보류(후속 `F183c-3`에서 `ClaudeMdSplit` 최적화 시 최소 합성 입력으로 분리 검토).
