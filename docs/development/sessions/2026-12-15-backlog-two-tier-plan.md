# 백로그 2계층 구조 도입 계획 (`P-1a`)

- **작성일:** 2026-12-15
- **브랜치:** `feat/backlog-two-tier`
- **상태:** 계획 검토 중
- **리뷰어:** `gpt` (확정 — `pnpm wf set-reviewer gpt` 기록 완료, 실패 시 `gemini` 자동 폴백)
- **정본:** [`spec/docs-references.md`](../spec/docs-references.md) · [`workflow/planning.md`](../workflow/planning.md) · [`workflow/implementation.md`](../workflow/implementation.md) · [`workflow/user-verification.md`](../workflow/user-verification.md) · [`workflow/pr-ready.md`](../workflow/pr-ready.md) — 백로그 층에 활성 대기열 `next-up.md`를 추가하고, 단계별 조회·분류·연속 후속 갱신 절차를 2계층 규칙으로 전환한다

---

## 1. 문제와 성공 기준

### 문제
현재 개발 백로그 3종([`backlog.md`](../backlog.md) 51KB, [`backlog-implement.md`](../backlog-implement.md) 58KB, [`backlog-docs.md`](../backlog-docs.md) 19KB)의 합계가 약 128KB에 이른다. 그런데 [`CLAUDE.md`](../../../CLAUDE.md)와 [`planning.md`](../workflow/planning.md)는 "다음 작업 추천"과 "새 슬라이스 `planning` 진입" 때마다 세 파일을 모두 읽도록 요구해, 매 세션 초반 컨텍스트가 과도하게 소모된다.

또한 큰 작업을 `a`·`b` 하위 슬라이스로 나누어 진행할 때 `a`를 머지하고 새 세션을 열면, 남은 조각 `b`를 최우선으로 이어받을 자리가 백로그에 없어 다음 작업 추천이 `b`를 놓치거나 사용자가 맥락을 다시 설명해야 하는 단절이 반복된다.

### 성공 기준
1. [`next-up.md`](../next-up.md)를 신설하고 UTF-8 파일 크기를 **2,048바이트(2KB) 이하**로 유지한다.
2. `next-up.md`는 최상단 `## 0. 연속 후속` 표와 `## 1. 지금 추천 작업` 표(상한 7개)로 구성하며, 초기 `§0`에 직후 슬라이스인 `P-1b`(`pivot-roadmap.md` 등재 및 구 백로그 대정리)를 등재해 `P-1a` 머지 직후 새 세션에서 `P-1b`가 1순위로 이어지게 한다.
3. 진입 문서(`CLAUDE.md`), 문서 참조 정본(`docs-references.md`), 백로그 운영 정본(`backlog.md`), 워크플로 절차 4종(`planning.md`·`implementation.md`·`user-verification.md`·`pr-ready.md`)이 2계층 조회·분류·단일 위치 원칙·`§0` 갱신 규칙으로 일관되게 맞물린다.
4. Antigravity 훅([`human-gates-agy.mjs`](../../../.agents/hooks/human-gates-agy.mjs))의 `PR_READY_BACKLOG_PATHS`에 `docs/development/next-up.md`를 포함해 `P-1b`부터 `pr-ready` 상태 확정 `git add`가 추가 확인창 없이 자동 승인되며, 기존 경로·대소문자·하드 링크·심볼릭 링크 보안 경계가 그대로 유지된다.
5. 신규 회귀 테스트(`tests/workflow/BacklogTwoTier.test.ts`)를 포함한 통합 검사(`pnpm wf verify`)와 문서 크기 예산 테스트(`ClaudeMdSplit.test.ts`, `DocLinks.test.ts`, `DocsReferences.test.ts`)가 모두 통과한다.

### 범위 밖 (비목표)
- **`wf backlog` 신규 CLI 서브커맨드 구현:** 피벗 아키텍처 리뷰(`docs/temp/pivot-incremental-magic/07-office-hours-pivot-design.md` `D1=A`, `R1-17`)에서 마크다운 2계층 규칙과 키워드 검색만으로 충분하고 별도 파서·명령 유지비가 과도하다고 판단해 기각했다.
- **피벗 로드맵 등재 및 구 백로그 대량 정리:** `docs/planning/pivot-roadmap.md` 신설, 구 기획 정본 3종 전환 배너 추가, 뱀서 전용 백로그 일괄 아카이브/폐기는 연속 후속 슬라이스인 `P-1b`에서 처리한다.
- **`F165`의 `pr-ready.md` §3 `gbrain-sync.mjs` 직접 명시:** 이번 관심사(백로그 2계층 전환)와 무관한 색인 절차 개선이므로 이번 슬라이스에서 건드리지 않는다.

### 대안 비교
1. **미구현 (현행 3종 전체 읽기 유지):** 피벗 전 슬라이스(`P-1b`~`P-3e`)마다 128KB 조회 부담과 `a→b` 분할 작업 단절이 반복되므로 기각한다.
2. **`wf backlog` CLI 신규 구축 (`list/find/promote/demote/next-id`):** 표 파서·직렬화·테스트·보안 경계 유지비가 크며, 마크다운 표 편집과 기존 검색 도구(Grep)로 동일한 효과를 얻을 수 있으므로 기각한다.
3. **마크다운 2계층 + `PR_READY_BACKLOG_PATHS` 1줄 확장 (채택):** 최소 변경으로 조회 컨텍스트를 약 98%(~128KB → 2KB 이하) 절감하고 분할 슬라이스 연속성을 확보하며, 다음 슬라이스 `P-1b`부터 `pr-ready` 상태 확정 커밋이 매끄럽게 동작한다.

---

## 2. 백로그 확인 결과

세 백로그([`backlog.md`](../backlog.md)·[`backlog-implement.md`](../backlog-implement.md)·[`backlog-docs.md`](../backlog-docs.md))를 모두 점검한 결과는 아래와 같다.

- **이번 슬라이스가 닫는 기존 백로그 ID:** 없음 (피벗 1단계 작업 `P-1a`).
- **관련 기존 항목 (`F165`, [`backlog-docs.md`](../backlog-docs.md)):** `F165`는 ① `pr-ready.md` §3 `gbrain-sync.mjs` 직접 명시 및 부분 읽기 지침, ② `planning` 진입 시 백로그 3종 전체 읽기 부담 축소의 두 갈래를 담고 있다. 이번 슬라이스가 ②를 근본 해소하지만 ①이 남아 있으므로 `F165`는 닫지 않고 유지한다.
- **기타 항목(`F158`·`F160`·`F163` 등):** 워크플로 하네스·메모리 이관·재리뷰 지문 등 별도 관심사이므로 범위 밖으로 유지한다.

---

## 3. 상세 구현 사양

### 3.1 활성 대기열 신설 — `docs/development/next-up.md`

> **쉬운 풀이:** 매 세션 시작과 "다음 작업 추천" 때 기존 백로그 3종(128KB) 대신 이 얇은 파일 하나(2KB 이하)만 먼저 읽게 만든다. 분할 작업(`a→b`)의 남은 조각은 최상단 `§0`에 두어 새 세션에서도 놓치지 않고 바로 이어받는다.

- **문서 층과 링크 규칙:** `docs/development/` 직하에 위치하므로 [`docs-references.md`](../spec/docs-references.md) §1의 백로그 층(`CANON_SCOPE` 밖)에 속한다. 단, `docs/temp/`는 `.gitignore`로 미추적 대상이므로 `DocLinks.test.ts` 깨진 링크 방지를 위해 마크다운 링크로 걸지 않고 일반 텍스트(인라인 코드)나 추적 문서 링크만 사용한다.
- **크기 예산:** 원시 UTF-8 기준 **2,048바이트 이하**(초기 목표 약 1,400~1,700바이트). 운영 규칙 본문은 [`backlog.md`](../backlog.md#사용법--운영-규칙)가 단독 소유(`docs-references.md` §3-1 소유권 지목)하고, `next-up.md`는 머리말 2줄 포인터와 표 두 개만 담아 2KB 상한을 지킨다.
- **문서 구조:**
  - 머리말: 용도(우선 조회·2KB 상한·Cold 키워드 검색 안내)와 운영 정본 링크([`backlog.md`](../backlog.md#사용법--운영-규칙)).
  - `## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)`: 열 `| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |`. 초기 행으로 **`P-1b`**(`pivot-roadmap.md` 등재 + 구 기획 정본 전환 배너 + 뱀서 전용 백로그 정리)를 등재한다.
  - `## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)`: 열 `| 순서 | ID | 상태 | 작업 | 범위 · 선행 |`. 단일 위치 원칙에 따라 `§0`에 있는 `P-1b`는 중복 등재하지 않고, 후속 피벗 핵심 슬라이스 5개(`P-2a`, `P-2b`, `P-2c`, `P-3a`, `P-3-gate` — `07-office-hours-pivot-design.md` `T3~T7` 기준)를 항목당 1~2줄 이내로 등재한다.

### 3.2 백로그 2계층 운영 정본 — `docs/development/backlog.md`

> **쉬운 풀이:** Hot(`next-up.md`)과 Cold(`backlog*.md`) 사이에 항목이 중복되거나 아무 기준 없이 섞이지 않도록, 분류·승격·강등·중복 금지 규칙의 단일 정본을 `backlog.md` 머리말에 못 박는다.

- [`backlog.md`](../backlog.md) `## 사용법 / 운영 규칙`에 아래 규칙을 반영한다(`backlog-implement.md`와 `backlog-docs.md`는 이미 머리말에서 `backlog.md` 머리말을 정본으로 가리키므로 중복 수정하지 않는다).
  - **2계층 구조:**
    - **활성 대기열(`next-up.md`, 상한 2KB):** `§0` 연속 후속(분할 `a→b` 남은 조각, 최우선 P0)과 `§1` 지금 추천 작업(상한 7개 · 항목당 2줄 이내)만 관리한다. 다음 작업 추천과 `planning` 진입 시 이 파일 1개만 먼저 읽는다.
    - **보관 백로그(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`, Cold):** 저우선·보류·이월·장기 항목을 보관한다. 평상시 전체를 읽지 않고 `planning`에서 영향 모듈·키워드로 검색하거나 사용자 요청 시에만 조회한다.
  - **단일 위치 원칙:** 같은 항목 ID는 `next-up.md` `§0`, `next-up.md` `§1`, Cold 백로그 3종 중 **단 한 곳에만** 둔다. 승격 시 Cold 표에서 제거해 `next-up.md`로 옮기고, `§1`이 7개를 초과하면 최하순위 항목을 Cold 표로 강등한다. 작업이 완료(`pr-ready`)되면 Hot(`next-up.md`)과 Cold 중 현재 들어 있는 표에서 빼고 성격별 아카이브(게임 `backlog-archive.md`, 코드·문서 `backlog-implement-archive.md`)로 한 줄 옮긴다.
  - **신규 작업 분류 기준:**
    1. **연속 후속(`§0`):** 작업을 `a`·`b`로 분할 확정할 때 남은 조각을 `§0` 최상단에 등록하고, 앞 조각의 `pr-ready` 상태 확정 직전에도 선행 완료·맥락이 최신인지 확인한다.
    2. **활성 대기열(`§1`, 상한 7개):** ① 현재 로드맵 다음 1~2단계 차단 조건, ② 현재 플레이·빌드를 깨는 런타임 버그, ③ 바로 다음 슬라이스 후보일 때 사용자에게 배치안을 추천·확인한 뒤 등재한다(7개 초과 시 강등 후보를 함께 제안).
    3. **보관 백로그(Cold):** 그 외 MVP 이후 확장, 저우선 리팩터, 미발현 방어 코드, 보류·이월 항목은 성격별 Cold 파일에 기록한다.
  - **ID 채번 명령 보강:** 기존 `origin/main` 중복 검사 `git show` 대상에 `origin/main:docs/development/next-up.md`를 포함한다.

### 3.3 진입·정본·워크플로 절차 동기화 (6개 파일 소량 수정)

> **쉬운 풀이:** AI와 사람이 어느 문서에서 출발하더라도 "먼저 `next-up.md`를 보고, Cold는 키워드 검색하고, 끝날 때 `§0` 연속 후속을 챙긴다"는 같은 규칙을 보도록 6개 문서의 포인터를 맞춘다.

1. **[`CLAUDE.md`](../../../CLAUDE.md):**
   - Knowledge Base `| 다음에 뭘 하나 |` 행을 `docs/development/next-up.md`(활성 대기열, 우선 조회) · `backlog.md`/`backlog-implement.md`/`backlog-docs.md`(보관 백로그, 키워드 검색)으로 갱신한다.
   - `### 작업 시작과 사람 게이트`의 「다음 작업 추천 요청」을 `next-up.md`(`§0` 연속 후속 최우선 → `§1` 활성 대기열)와 관련 로드맵 1차 조회로 전환한다.
2. **[`docs/development/spec/docs-references.md`](../spec/docs-references.md):**
   - §1 표의 `| **백로그** |` 행 위치 열에 `next-up.md`(Hot)를 추가한다.
3. **[`docs/development/workflow/planning.md`](../workflow/planning.md):**
   - `## 백로그 확인 (필수)`를 `next-up.md` 필수 조회 + Cold 3종 영향 모듈·키워드 검색으로 전환한다(`DocsReferences.test.ts`가 단언하는 `- **정본:**` · `없음 — <사유>` · `DocsReferences.test.ts` 문구는 유지).
4. **[`docs/development/workflow/implementation.md`](../workflow/implementation.md):**
   - `## 슬라이스 밖 항목이 보이면`을 [`backlog.md`](../backlog.md#사용법--운영-규칙) 2계층 분류 규칙에 따라 `next-up.md` 또는 Cold 3종에 기록하도록 갱신한다.
5. **[`docs/development/workflow/user-verification.md`](../workflow/user-verification.md):**
   - `### 1. 문서 정리`의 자주 읽는 문서 예시에 `next-up.md`를 포함한다(`DocsReferences.test.ts`가 단언하는 `백로그 행은 요약이지 본문이 아니다` 문구는 유지).
6. **[`docs/development/workflow/pr-ready.md`](../workflow/pr-ready.md):**
   - `## 1. 상태 표시 확정`에 `next-up.md` 상태 확정과 분할 작업(`a`·`b`) 완료 시 `§0` 연속 후속 최신화 확인을 추가한다.

- **문서 크기 예산 사전 검증 (현재 실측치 기준):**
  - `GEMINI.md` 확장 바이트: `14,173B / 24,000B` (예상 변경 후 ~14,400B, 여유 9KB 이상).
  - `CLAUDE.md` + 「항상 읽는다」 정본 합계: `32,496자 / 38,000자` (예상 변경 후 ~32,600자, 여유 5,000자 이상).
  - 절차 문서 6종 합계: `11,916자 / 13,575자` (예상 변경 후 ~12,250자, 여유 1,300자 이상).

### 3.4 Antigravity `pr-ready` 훅 허용 목록 확장 — `.agents/hooks/human-gates-agy.mjs`

> **쉬운 풀이:** `pr-ready` 단계에서 `next-up.md`의 상태를 확정해 `git add`할 때도 기존 백로그 5종과 마찬가지로 불필요한 수동 확인창 없이 안전하게 통과하도록 고정 허용 목록에 1줄을 더한다.

- [`human-gates-agy.mjs`](../../../.agents/hooks/human-gates-agy.mjs) `PR_READY_BACKLOG_PATHS`(L62~69)에 `'docs/development/next-up.md'`를 추가하고 상단 주석을 `고정 백로그 문서 6종`으로 갱신한다.
- **보안·신뢰 경계 검토:**
  - `PR_READY_BACKLOG_PATHS`는 하드코딩된 저장소 상대 경로 `Set`이며, `matchPostApprovalGitCommand` → `isAllowedPrReadyDocPath` → `hasExactRepoFile` 경로를 통해 ① 현재 단계가 `pr-ready`이고 `HEAD`가 `feat/<feature>` 브랜치일 때만 활성화되며, ② 상위 경로 탈출(`..`), 금지 문자, 대소문자 불일치, 미존재 파일, 심볼릭 링크/정션, 하드 링크(`nlink > 1`), 위험 `GIT_*` 환경변수를 모두 차단(fail-closed)한다.
  - 허용 경로 1개 추가 외에 파서·브랜치·파일 시스템 검증 로직은 변경하지 않으므로 공격 표면이 넓어지지 않는다.
  - `.agents/hooks/**`가 `CSO_PATHS`에 해당하므로 `verification` 단계에서 사용자 요청 시 `/gstack-cso` 보안 점검을 수행한다.

---

## 4. 테스트 및 검증 계획

### 4.1 신규 자동 테스트 — `tests/workflow/BacklogTwoTier.test.ts`

> **쉬운 풀이:** `next-up.md`가 나중에 슬금슬금 커져 2KB를 넘기거나, 7개 상한을 넘거나, 같은 ID가 Hot과 Cold 양쪽에 중복 등록되는 회귀를 테스트가 자동으로 막아 준다. 또한 `pr-ready` 훅의 자동 승인과 보안 거부 경계도 함께 잠근다.

`qa-setup` 단계에서 아래 항목을 검증하는 테스트를 작성해 먼저 RED를 확인한 뒤 구현한다(`tests/workflow/helpers/WfSandbox`를 재사용해 직접 프로세스 생성 금지 규칙을 지킨다).

1. **순수 파서·규칙 단위 테스트 (경계·실패 시나리오):**
   - UTF-8 바이트 상한 판정: 2,048B 통과 / 2,049B 실패.
   - `§1` 활성 대기열 행 수 판정: 0행(빈 표)·7행 통과 / 8행 실패.
   - ID 추출 및 중복 판정: 볼드 표기(`**P-1b**`)·하이픈 ID(`P-3-gate`) 정상 추출, 플레이스홀더(`—`) 무시, `§0↔§1` 중복 및 `Hot↔Cold` 중복 검출.
2. **실물 문서 불변식 가드:**
   - `docs/development/next-up.md` 존재 및 원시 UTF-8 크기 `≤ 2,048`바이트.
   - `## 0.`·`## 1.` 절 존재, `§1` 데이터 행 `≤ 7`개.
   - `next-up.md` 내부(`§0`·`§1`) 및 Cold 백로그 3종 열린 표와의 ID 중복 0건.
   - 진입·정본·절차 문서(`CLAUDE.md`, `docs-references.md`, `backlog.md`, `planning.md`, `implementation.md`, `user-verification.md`, `pr-ready.md`)의 2계층 참조 정합성.
3. **Antigravity 훅 보안·동작 회귀 테스트 (`human-gates-agy.mjs`):**
   - `pr-ready` 단계 + `feat/<feature>` 브랜치에서 `git add docs/development/next-up.md` 단독 및 기존 백로그와의 복합 스테이징 `auto_approve`.
   - 비허용 단계(`planning`, `implementation`, `user-verification`)에서 `git add docs/development/next-up.md` 자동 승인 거부(빈 stdout 폴백).
   - `pr-ready` 단계라도 대소문자 변형(`docs/development/Next-Up.md`), 미존재 파일, 하드 링크(`nlink > 1`)일 때 자동 승인 거부(fail-closed).

### 4.2 QA 문서 생략 및 수동 확인 목록
- `game/**` 변경이 없으므로 `qa-setup`에서 `wf skip-qa`로 QA 문서를 생략한다.
- **수동 확인 항목 (Draft PR 검토 시 확인):**
  - [ ] `docs/development/next-up.md` 크기가 2KB 이하이고, `§0`에 연속 후속 `P-1b`가 최상단에 표시되는지 확인
  - [ ] 새 세션에서 "다음 작업 체크" 기준 경로가 `CLAUDE.md` → `next-up.md`로 명확히 이어지는지 확인
  - [ ] `pnpm wf verify`(biome · 타입 · 전체 테스트 · `DocLinks` · `DocsReferences` · `ClaudeMdSplit` 예산) 전부 통과 확인

---

## 5. 변경 파일 목록 요약

| 구분 | 경로 | 변경 요약 |
|---|---|---|
| 신규 | `docs/development/next-up.md` | 활성 대기열(`§0` 연속 후속 + `§1` 상한 7개, ≤2KB) 신설 |
| 신규 | `tests/workflow/BacklogTwoTier.test.ts` | 2KB·7개 상한·단일 위치·문서 정합·훅 보안 경계 회귀 테스트 |
| 수정 | `docs/development/backlog.md` | 머리말에 Hot/Cold 2계층·단일 위치·분류 규칙·ID 중복 검사 보강 |
| 수정 | `CLAUDE.md` | Knowledge Base 표 및 다음 작업 추천 지침을 `next-up.md` 1차 조회로 전환 |
| 수정 | `docs/development/spec/docs-references.md` | §1 백로그 층 표에 `next-up.md`(Hot) 추가 (정본) |
| 수정 | `docs/development/workflow/planning.md` | `## 백로그 확인`을 `next-up.md` 우선 + Cold 키워드 검색으로 전환 (정본) |
| 수정 | `docs/development/workflow/implementation.md` | 슬라이스 밖 항목 기록 지침을 2계층 분류로 연결 (정본) |
| 수정 | `docs/development/workflow/user-verification.md` | 문서 정리 자주 읽는 문서 목록에 `next-up.md` 포함 (정본) |
| 수정 | `docs/development/workflow/pr-ready.md` | 상태 표시 확정에 `next-up.md` 및 `§0` 연속 후속 확인 추가 (정본) |
| 수정 | `.agents/hooks/human-gates-agy.mjs` | `PR_READY_BACKLOG_PATHS`에 `docs/development/next-up.md` 추가 (1줄 + 주석) |
