# 코드 리뷰 이슈 — `f196-gbrain-index-freshness`

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **리뷰 커밋:** `b49527ffe17c76fc1e2a51ea476cdf608f45226d..b25e14a4d14b94ea686d90a5880289e288f885ee` (5차 재리뷰 완료)
- **계획 문서:** [`2026-12-26-f196-gbrain-index-freshness-plan.md`](../development/sessions/2026-12-26-f196-gbrain-index-freshness-plan.md)

## 1차 리뷰 (`b49527f..56c0721`)

- **판정:** `With fixes` (Critical 0 · Important 2 · Minor 1)
- **검토 범위:** `CLAUDE.md`, `GEMINI.md`, `docs/development/spec/ops-gbrain.md`, `docs/development/workflow/planning.md`, `docs/development/sessions/2026-12-26-f196-gbrain-index-freshness-plan.md` (`.meta` 변경 없음)

### 강점

- `ops-gbrain.md:81-82`에서 세션 시작과 `planning` 최초 진입을 구분하고, 이미 `planning`인 새 세션의 중복 대조와 후속 채팅의 반복 호출을 차단했다.
- `ops-gbrain.md:83-85`에서 로컬 브랜치 미갱신 가능성과 원격 색인 지연을 구분하고, 호출 실패 시 재시도 제한·내부 경로 비노출·기존 사후 확인 절차를 유지했다.
- `CLAUDE.md:72`, `GEMINI.md:8,13`에서 상세 판정 규칙을 운영 정본에 두면서 공통 진입 지침과 경고 배너 심각도를 정합화했다.

### 이슈

- **I-1 (Important, 수정됨) — `docs/development/workflow/planning.md:5`**
  - **문제:** `비-planning 첫 진입 시`로 적어 문장 그대로 읽으면 `planning` 이외의 단계에 처음 진입하는 시점으로 오해할 수 있다.
  - **수정:** `비-planning→planning 첫 진입에 gbrain 연결 시`로 전이 방향을 명시하고 절차 문서 글자 수 예산 내에 맞췄다.
- **I-2 (Important, 수정됨) — `docs/development/spec/ops-gbrain.md:81-83`**
  - **문제:** SHA 일치 상태에서 `state !== "complete"`이면서 `unembedded_pages === 0`인 경우와, 두 커밋이 모두 로컬에 있으나 서로 조상 관계가 아닌(분기된) 경우의 처리 규칙이 빠졌다.
  - **수정:** 임베딩 정상 조건 미충족(`state !== "complete"` 또는 `unembedded_pages !== 0`) 전체를 경고·Grep 병행 대상으로 명시하고, 분기 상태에서는 **방향 판정 불가** 안내 및 일치 확인 전 Grep 병행을 규정했다.
- **M-1 (Minor, 수정됨) — `docs/development/sessions/2026-12-26-f196-gbrain-index-freshness-plan.md:33,96`**
  - **문제:** 계획 문서의 `GEMINI.md` 크기 상한이 `24,576`바이트로 적혀 있으나 실제 테스트 상수(`GEMINI_MD_BYTE_LIMIT`)는 `24,000`바이트다.
  - **수정:** 실제 검사 상한(`24,000`바이트)과 기준 여유값으로 바로잡았다.

## 2차 재리뷰 (`3efab0e`)

- **판정:** `Yes` (Critical 0 · Important 0 · Minor 0)
- **검토 범위:** 전체 `b49527f..3efab0e` (6개 파일, +155/-5), 1차 수정분 `56c0721..3efab0e` (4개 파일, +32/-4), `.meta` 변경 없음
- **기존 지적 확인:** I-1(`planning.md:5` 전이 방향 명시), I-2(`ops-gbrain.md:81-83` 임베딩 미완료·분기 상태 처리), M-1(계획 문서 `24,000`바이트 상한 정합) 모두 해결 확인
- **신규 이슈:** 없음 (요구사항 누락, 정본 모순, 문서 참조 규칙 위반, 민감 정보 노출, 워크플로 게이트 우회 미발견)
- **검증 및 잔여 한계:** `git diff --check`, `check-links`(451개), `check-docs`, 의무 독서 예산(`36,667 / 38,000`자), `GEMINI.md` 확장 크기(`15,338 / 24,000`바이트), 절차 문서 합계(`13,561 / 13,575`자, 여유 `14`자) 통과. 실제 원격 MCP 호출은 본 리뷰(읽기 전용)에서 미수행하며, 되돌리기는 본 PR 스쿼시 커밋 revert로 수행 가능하다.

## 3차 재리뷰 (`497b264` — 리워크: 정상 시 `ops-gbrain.md` 미열람 명시)

- **판정:** `With fixes` (Critical 0 · Important 1 · Minor 0)
- **검토 범위:** 전체 `b49527f..497b264` (6개 파일, +163/-5), 리워크 `28031ef..497b264` (4개 파일, +4/-4), `.meta` 변경 없음
- **강점:** `CLAUDE.md:72`·`GEMINI.md:8,13`·`ops-gbrain.md:80-85`가 정상 경로의 운영 정본 미열람과 기존 I-1·I-2·M-1 수정을 일관되게 유지했다.
- **이슈:**
  - **R-I-1 (Important, 수정됨) — `docs/development/workflow/planning.md:5`**
    - **문제:** `불일치 시만 열람·경고·Grep`으로 적어 `CLAUDE.md`·`GEMINI.md`·`ops-gbrain.md`의 `불일치·미임베딩·조회 오류`보다 조건이 좁았다.
    - **수정:** `불일치·미임베딩·조회 오류 시만 열람·경고·Grep`으로 넓히고 인자 표기를 `sources_status(monster)`로 압축해 절차 문서 글자 수 예산 내에 맞췄다.

## 4차 재리뷰 (`c033739`)

- **판정:** `With fixes` (Critical 0 · Important 1 · Minor 0)
- **검토 범위:** 전체 `b49527f..c033739` (6개 파일, +173/-5), 직전 수정 `497b264..c033739` (2개 파일, +12/-2), `.meta` 변경 없음
- **기존 지적 확인:** I-1·I-2·M-1·R-I-1 모두 해결
- **이슈:**
  - **R-I-2 (Important, 수정됨) — `CLAUDE.md:72`, `docs/development/spec/ops-gbrain.md:80-83`**
    - **문제:** `origin/main`이 없어 로컬 `main`으로 폴백한 채 색인 SHA·임베딩이 정상일 때 정본을 열지 않고 통과하면, 정본에만 적힌 원격 추적 브랜치 미확인 안내가 누락된다.
    - **수정:** `CLAUDE.md:72`의 폴백 문구를 `origin/main`(없으면 `main`, 원격 미확인 안내)으로 보완하고, `ops-gbrain.md:80`에도 정본 미열람 상태에서의 폴백 안내 관계를 맞췄다.

## 5차 재리뷰 (`b25e14a`)

- **판정:** `Yes` (Critical 0 · Important 0 · Minor 0)
- **검토 범위:** 전체 `b49527f..b25e14a` (6개 파일, +183/-5), 직전 수정 `c033739..b25e14a` (3개 파일, +13/-3), `.meta` 변경 없음
- **기존 지적 확인:** I-1·I-2·M-1·R-I-1·R-I-2 모두 해결 확인
- **신규 이슈:** 없음 (요구사항 누락, 정본 모순, 민감 정보 노출, 워크플로 게이트 우회 미발견)
- **검증 및 잔여 한계:** `git diff --check`, `check-links`(451개), `check-docs`, 의무 독서 예산(`36,851 / 38,000`자), `GEMINI.md` 확장 크기(`15,693 / 24,000`바이트), 절차 문서 합계(`13,569 / 13,575`자, 여유 `6`자) 통과. 실제 원격 MCP 호출은 본 리뷰(읽기 전용)에서 미수행하며, 되돌리기는 본 PR 스쿼시 커밋 revert로 수행 가능하다.
