# 백로그 2계층 구조 도입 (`P-1a`) 코드 리뷰 이슈

- **브랜치:** `feat/backlog-two-tier`
- **리뷰어:** `gpt` (1~5차 `codex exec`, `gpt-6.2-astra`) → `gemini` (6차~ 수정 확인용 전환, 사용자 승인)
- **검토 범위:** `8cfcb3638d1929bc47d43034022f4e0ec4d7174c..e52b6d1` (변경 파일 12개, `.meta` 변경 없음)

---

## 1차 리뷰 (`1bbe1b1`)

**종합 판정:** With fixes

### Critical

- 없음. 훅 변경(`.agents/hooks/human-gates-agy.mjs`)에서 기존 단계·브랜치·경로 검사를 우회하는 결함은 발견되지 않았다.

### Important

1. **[수정됨] 표 누락 또는 ID 열명 변경 시 회귀 검사가 0행으로 거짓 통과함** — `tests/workflow/BacklogTwoTier.test.ts:149` · `tests/workflow/BacklogTwoTier.test.ts:429`
   - **문제:** `parseNextUp`이 절 제목 존재와 `section1RowCount <= 7`만 단언해, 표가 삭제되거나 `ID` 열 이름이 바뀌어도 `0행`으로 통과했다.
   - **조치:** `ParsedNextUp`에 `hasSection0Table`·`hasSection1Table` 필드를 추가해 필수 `ID`/`#` 열과 구분선(`|---|...`)이 파싱되었는지 실물 테스트에서 단언하고, 표 누락·열명 변경 실패와 정상 빈 표 통과 단위 테스트를 보강했다.

2. **[수정됨] 운영 정본의 ID 중복 검사 명령이 하이픈 포함 피벗 ID를 건너뜀** — `docs/development/backlog.md:28`
   - **문제:** `[A-Z][0-9]+` 패턴이 `F150`은 추출하지만 `P-1b`·`P-3-gate` 같은 하이픈 ID를 0건으로 놓쳤다.
   - **조치:** `grep -oE` 패턴을 `^\| ([0-9]+ \| )?(\*\*|\`)?[A-Z][A-Z0-9-]*[0-9][A-Za-z0-9-]*` 및 `[A-Z][A-Z0-9-]*[0-9][A-Za-z0-9-]*`로 확장해 기존 `F`~`J` 계열과 `P-*` 피벗 ID를 모두 추출하고 `sort | uniq -d`로 대조하도록 수정했다.

3. **[수정됨] `P-1b` 인계 행에 이미 폐기된 `F164`가 잔여 작업으로 적힘** — `docs/development/next-up.md:10`
   - **문제:** `F164`는 이미 `docs/development/backlog-implement-archive.md:23`에 폐기 완료로 기록되어 있는데 `§0` 최우선 인계 행에 다시 포함되어 있었다.
   - **조치:** `P-1b` 행의 맥락에서 `F164` 폐기 항목을 제거하고 남은 작업(`pivot-roadmap.md` 신설, 구 기획 정본 3종 전환 배너, 뱀서 전용 백로그 정리)만 남겼다.

### Minor

1. **[수정됨] `next-up.md` 머리말의 `backlog*.md` 패턴에 아카이브 2종이 포함됨** — `docs/development/next-up.md:3`
   - **조치:** `backlog.md`·`backlog-implement.md`·`backlog-docs.md` 세 파일명을 명시해 `workflow/planning.md`의 검색 제외 범위(아카이브 2종)와 일치시켰다.

---

## 재리뷰 (2차, `c581c02`)

**종합 판정:** With fixes

### Critical

- 없음.

### Important

1. **[수정됨] 바깥쪽 끝 `|`가 생략된 GFM 표 행에서 집계 조기 종료** — `tests/workflow/BacklogTwoTier.test.ts:56` · `tests/workflow/BacklogTwoTier.test.ts:144`
   - **문제:** `splitTableRow`가 양 끝 `|`를 모두 요구해, 첫 데이터 행 끝 `|`가 생략되면 `hasSection1Table=true`를 유지한 채 `section1RowCount=0`으로 거짓 통과했다.
   - **조치:** `splitTableRow`가 바깥쪽 `|` 생략 행도 파싱하도록 고치고, 첫 행 끝 `|` 생략 8행 표가 상한 초과로 검출되는 단위 테스트를 추가했다.

2. **[수정됨] 헤더와 구분선의 열 수가 달라도 필수 표로 인정함** — `tests/workflow/BacklogTwoTier.test.ts:63` · `tests/workflow/BacklogTwoTier.test.ts:167`
   - **문제:** 5열 헤더 아래 `|---|` 1열 구분선이 와도 유효한 표로 통과했다.
   - **조치:** `parseNextUp`과 `extractColdBacklogIds`에서 헤더 열 수와 구분선 열 수 일치(`cells.length === headerColCount`)를 강제하고, 열 수 불일치 실패 단위 테스트를 추가했다.

### Minor

1. **[수정됨] 중복 검사 명령이 설명 표 셀의 접두어(`S1`·`S2`·`S3`)까지 추출함** — `docs/development/backlog.md:28`
   - **조치:** 닫는 볼드·백틱 뒤 ` \|` 경계를 추가해 셀 전체가 ID 형식일 때만 추출하도록 패턴을 좁혔다.

---

## 재리뷰 (3차, `c179271`)

**종합 판정:** With fixes

### Critical

- 없음.

### Important

1. **[수정됨] 파이프 없는 본문 한 줄 뒤의 정상 행까지 표 종료로 탈락함** — `tests/workflow/BacklogTwoTier.test.ts:56`
   - **조치:** 표 본문 내부에서 블록 경계(`isTableBreakLine`)가 아닌 파이프 없는 일반 줄을 1셀 본문 행으로 유지하도록 고치고 회귀 테스트를 추가했다.
2. **[수정됨] 작업이 적힌 행의 ID가 비면 7개 상한을 통과함** — `tests/workflow/BacklogTwoTier.test.ts:187`
   - **조치:** 빈 자리표시자 전용 행(`isPlaceholderRow`)만 제외하고 모든 비-빈 데이터 행을 `section1RowCount`에 집계하며, ID 누락 행을 `missingIdRows`로 기록해 실물 테스트에서 빈 배열을 단언한다.
3. **[수정됨] GFM 짧은 구분선(`:-:`)과 헤더 내 이스케이프 파이프(`\|`)에서 보관 표가 누락됨** — `tests/workflow/BacklogTwoTier.test.ts:58` · `63`
   - **조치:** `splitTableRow`가 `\|`를 열 경계가 아닌 셀 문자로 보존하고 `isSeparatorRow`가 하이픈 1개 이상(`^:?-{1,}:?$`)을 허용하도록 수정했으며, 실물 Cold 백로그 3종 각각 추출 ID 1건 이상을 단언했다.
4. **[수정됨] 운영 문서 중복 검사 명령이 바깥 `|` 생략·무공백 표기를 놓침** — `docs/development/backlog.md:28`
   - **조치:** 선택적 바깥 파이프(`^\|?`)와 셀 주변 임의 공백(`[[:space:]]*`)을 허용하도록 정규식을 확장해 `1 | P-1b | 작업`과 `|1|P-1b|작업|`의 중복을 모두 검출함을 확인했다.

### Minor

- 없음.

---

## 재리뷰 (4차, `c1587cb`)

**종합 판정:** With fixes

### Critical

- 없음.

### Important

1. **[수정됨] 틸드(`~~~`) 코드 펜스 및 펜스 길이 미추적으로 예시 표만 있어도 통과함** — `tests/workflow/BacklogTwoTier.test.ts:163` · `285`
   - **조치:** 백틱·틸드와 펜스 길이를 공통 추적하는 `updateFenceState`를 도입해 두 파서에 적용하고, `~~~`/`~~~~` 펜스 예시 표 거부 회귀 테스트를 추가했다.
2. **[수정됨] 표 바로 뒤 HTML 블록(`<div>note</div>`)이 8번째 작업으로 오탐됨** — `tests/workflow/BacklogTwoTier.test.ts:52`
   - **조치:** `isTableBreakLine`에 HTML 블록 시작 패턴을 추가하고, 정상 7행 뒤 HTML 블록 종료 회귀 테스트를 추가했다.
3. **[수정됨] 운영 문서 중복 검사 명령이 선행 들여쓰기와 행 끝 ID를 놓침** — `docs/development/backlog.md:28`
   - **조치:** 선행 공백(`^[[:space:]]*`)과 ID 뒤 행 끝(`(\||$)`)을 허용해 `  |1|P-1b|작업|`, `  |1|P-1b`, `P-1b | 다른 작업` 조합의 중복 검출을 Git Bash로 확인했다.

### Minor

1. **[수정됨] 빈 보관 백로그 표에서 `ids.length > 0` 단언이 실패함** — `tests/workflow/BacklogTwoTier.test.ts:616`
   - **조치:** `parseColdBacklog`가 `{ tableCount, ids }`를 반환하도록 분리하고, 실물 테스트는 `tableCount > 0`을 단언해 정상 빈 보관 백로그를 허용하도록 개선했다.

---

## 재리뷰 (5차, `2753240`)

**종합 판정:** With fixes

### Critical

- 없음.

### Important

1. **[수정됨] 인라인 HTML(`<span>`)로 시작하는 정상 행에서 집계가 조기 종료됨** — `tests/workflow/BacklogTwoTier.test.ts:94`
   - **조치:** `isTableBreakLine`을 GFM 블록 HTML 태그·주석·선언(`HTML_BLOCK_START_RE`)으로 한정하고 `<span>7</span> | P-7` 8행 회귀 테스트를 추가했다.
2. **[수정됨] 여러 줄 HTML 주석(`<!-- ... -->`) 및 4칸 들여쓰기 코드 블록 안의 표를 실물 표로 오탐함** — `tests/workflow/BacklogTwoTier.test.ts:202`
   - **조치:** 공용 `updateIgnoredBlockState`로 멀티라인 HTML 주석과 4칸·탭 들여쓰기 코드 블록을 제외하고 회귀 테스트를 추가했다.
3. **[수정됨] `| # | ID |` 헤더에서 순번 `#` 열을 ID 열로 오선택함** — `tests/workflow/BacklogTwoTier.test.ts:254`
   - **조치:** 명시적인 `ID` 열을 먼저 찾고 없을 때만 `#`로 폴백하도록 수정하고 회귀 테스트를 추가했다.

### Minor

1. **[수정됨] `~~~~` 펜스 안의 같은 문자 짧은 펜스(`~~~`) 길이 검증 테스트 보강** — `tests/workflow/BacklogTwoTier.test.ts:587`
   - **조치:** `~~~~markdown` 내부의 짧은 펜스를 `~~~`로 교체해 펜스 길이 비교 로직을 직접 검증하도록 보강했다.

---

## 재리뷰 (6차, `63adab2`, Gemini 독립 서브에이전트)

**종합 판정:** With fixes

### Critical

- 없음.

### Important

1. **[수정됨] `next-up.md` `§0`의 상태값 `대기`가 운영 정본(`backlog.md`) 상태 어휘 표에 미정의됨** — `docs/development/next-up.md:10` · `docs/development/backlog.md:35-43`
   - **조치:** `docs/development/backlog.md` 상태 어휘 표 제목을 `(활성 대기열 · 보관 백로그 공통)`으로 갱신하고, `대기` 상태(`§0` 연속 후속이 선행 슬라이스 완료를 기다림)를 추가했다.

### Minor (현행 유지)

1. 표 본문 내부 4칸·탭 들여쓰기 행 조기 종료 (`tests/workflow/BacklogTwoTier.test.ts:117`) — 실물 백로그 표에 해당하지 않는 극단 케이스이며 테스트 파서 추가 복잡도를 피하기 위해 현행 유지.
2. `expectSeparator` 불일치 줄의 즉시 헤더 재평가 생략 (`tests/workflow/BacklogTwoTier.test.ts:302`) — 실물 문서 표 앞에 빈 줄을 두는 관례상 무영향이라 현행 유지.

### 정책 · 설계 의견 (기록 전용)

- 테스트 내부 자체 GFM 파서 유지비: 향후 마크다운 가드가 더 늘어나면 공용 파서 헬퍼 또는 경량 마크다운 파서 라이브러리 도입을 후속 검토할 만하다.

---

## 최종 확인 (`e52b6d1`, Gemini 독립 서브에이전트)

- **종합 판정:** Ready to merge — Yes
- **확인 결과:** `63adab2..e52b6d1` 추가 수정과 `8cfcb36..e52b6d1` 전체 범위(12개 파일, `.meta` 변경 0건)에서 Critical 0건·Important 0건, 변경된 헤딩 앵커 깨짐 없음, 문서 참조 규칙·크기 예산·회귀 테스트·Antigravity 훅 fail-closed 보안 경계 모두 충족 확인.
