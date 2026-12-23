# F182 독립 코드 리뷰 기록

- **대상 브랜치:** `feat/f182-test-ownership-and-ready-impl`
- **리뷰어:** `gpt` (`codex exec -m gpt-6.3-astra -c model_reasoning_effort=high`)
- **최신 리뷰 커밋:** `c1d0905122e23d151a9b66dad3c4dba9384f1f35..25096fe`

## 1차 리뷰 (`c1d0905..4aab64a`)

### 종합 판정

- `병합 가능 여부 (Ready to merge): With fixes` — 명시 경로 검증과 단일 파일 RED 판정의 기본 구조는 적절하나, Windows 읽기 권한 사전 검증(I1)과 Vitest 출력 오인(I2) 두 건을 수정한 뒤 재검토가 필요하다.

### Critical

없음.

### Important

- **I1 (수정됨) — Windows에서 읽기 불가능한 파일이 RED 검증에 진입할 수 있음**
  - 위치: `.claude/lib/test-discovery.mjs:463-477`, `tests/workflow/TestsFolderRefactor.test.ts:748-760`
  - 원인: `fs.accessSync(fullPath, fs.constants.R_OK)`는 Windows libuv 구현상 파일 속성만 조회하고 읽기 ACL을 검사하지 않는다.
  - 수정: 공통 `verifyTestFile`에서 실제 읽기 모드로 파일을 열고(`fs.openSync` + `O_RDONLY`, 지원 플랫폼은 `O_NOFOLLOW` 병용) `finally`에서 반드시 `fs.closeSync(fd)`한다. `accessSync`는 성공하지만 `openSync`가 `EACCES`·`EPERM`으로 실패하는 회귀 테스트를 명시 경로·자동 탐색 양쪽에 추가한다.
- **I2 (수정됨) — 테스트가 출력한 로그를 Vitest 실패 헤더·요약으로 오인해 정상 RED를 차단함**
  - 위치: `.claude/lib/vitest-compact.mjs:317-345`, `tests/workflow/WfCliCostTrim.test.ts:372-443`
  - 원인: `stdout`·`stderr` 전체에서 `Test Files`와 `FAIL`을 수집해 테스트 콘솔 로그(`stderr | ...`, `stdout | ...`)에 포함된 타 파일 `FAIL` 문자열도 실패 헤더로 집계한다.
  - 수정: Vitest 3.2.4 `DotReporter`의 실제 실패 배너 구간(`⎯+ Failed (Tests|Suites) \d+ ⎯+` 이후)과 `stdout` 끝의 최종 요약 블록만 식별해 검사한다. 콘솔 로그·진단 본문에 다른 `FAIL`·`Test Files` 문자열이 섞인 정상 RED 회귀 테스트를 추가하고 실제 복수 파일 수집 차단은 유지한다.

### Minor

- **M1 (보류 — 후속 정리 시 검토):** `tests/workflow/TestsFolderRefactor.test.ts:439-492`, `tests/workflow/fixtures/fake-pnpm.mjs:114-118` — `vitest-must-not-run`의 호출 횟수 0 직접 단언 부재.
- **M2 (수정됨):** `.claude/lib/test-discovery.mjs:2-15` — 머리말 진입 설명에 `planReadyImplTarget` 및 공통 파일 검증 경로 요약을 추가함.
- **M3 (수정됨):** `docs/development/workflow/README.md:61` — "허용 영역·도메인 구조·링크·읽기 권한을 차단"으로 읽히는 모호한 표현을 "허용 영역·도메인 구조 위반, 링크된 파일, 읽을 수 없는 파일을 차단"으로 명확화함.

### 정책 · 설계 의견 (기록 전용)

- `docs/development/spec/code-conventions.md:378`은 프로세스 E2E를 대표 2~4건으로 제한하지만, 승인 계획 232행은 이번 변경에 6건을 요구하고 실제로 `runWf`를 7회 추가했다. 후속 `F183`에서 이 규율의 적용 단위와 예외 기준을 정리할 것.

## 2차 재리뷰 (`4aab64a..1a28586`)

- **리뷰어:** `gpt` (`codex exec -m gpt-6.3-astra -c model_reasoning_effort=medium`)
- **종합 판정:** `With fixes` — 1차 I1·M2·M3 **해소**, I2 **부분 해소** (신규 회귀 I3·잔여 I4 확인).

### Important

- **I3 (수정됨) — 동일 오류가 병합된 정상 RED를 차단함 (`[1/2]⎯` 및 연속 `FAIL` 헤더)**
  - 위치: `.claude/lib/vitest-compact.mjs`
  - 원인: 마지막 구분선의 분자(`current`)와 분모(`failedTotal`)가 항상 같다고 가정했고, 병합된 그룹 내 연속 `FAIL` 헤더 중 첫 줄만 읽었다.
  - 수정: `1 <= lastCurrent <= total`과 `sum(bannerCounts) <= total`을 허용하고, 각 실패 그룹의 연속 `FAIL` 헤더 전부를 수집·검증하도록 정방향 파서로 교체함.
- **I4 (수정됨 — A안 전환으로 원천 제거) — 진단 본문의 중첩 실패 배너를 실제 보고 구간으로 오인함**
  - 위치: `.claude/lib/vitest-compact.mjs`
  - 원인: 텍스트 스트림(`stderr`)의 정규식 파싱으로는 진단 본문·콘솔 로그가 배너와 종료 구분선을 복제한 경우를 완전히 구분할 수 없었다.
  - 수정: 사용자 결정(A안)으로 `expectedTarget` 단일 파일 RED 검증을 구조화된 JSON 리포터(`--reporter=json --outputFile="<tmp>/vitest.json"`) 기반으로 전환해 텍스트 파싱 의존성을 제거함.

## 3차 재리뷰 (`1a28586..c514700`)

- **리뷰어:** `gpt` (`codex exec -m gpt-6.3-astra -c model_reasoning_effort=medium`)
- **종합 판정:** `With fixes` — I3 **해소**, I4 잔여·I5(텍스트 파싱 모호성 우회) 확인.
- **사용자 결정(2026-12-23):** 텍스트 파싱 보수 대신 **A안(구조화된 JSON 리포터 기반 검증)**으로 전환해 I2·I4·I5를 원천 제거.
- **해소 내역:**
  - `I4 잔여`·`I5` (**해소 — 구조적 제거**): `.claude/lib/vitest-compact.mjs`에서 `parseReportFrom` 등 텍스트 배너 파서를 전면 삭제하고 `validateJsonRedReport`로 `testResults.length === 1`, `root` 기준 대소문자 보존 상대 경로 일치, `success === false && status === 'failed'`만 검사하도록 교체함.
  - `M4` (**해소**): `WfCliCostTrim.test.ts`에서 `testResults` 2건·단일 실패 여부와 무관하게 `length !== 1`과 경로·상태 검증을 독립 테스트로 분리함.

## 4차 재리뷰 (`c514700..25096fe`)

- **리뷰어:** `gpt` (`codex exec -m gpt-6.3-astra -c model_reasoning_effort=medium`)
- **종합 판정:** `병합 가능 여부 (Ready to merge): Yes` — I4 잔여·I5·M4 **모두 해소**, 신규 Critical·Important **없음**.

### Minor (기본 보류)

- **M5 (보류):** `tests/workflow/WfCliCostTrim.test.ts:439-442` — `success: true && status: 'passed'` 동시 사례 외에 `true/failed`·`false/passed` 단독 조합 테스트 추가 권장.
- **M6 (보류):** `.claude/lib/vitest-compact.mjs:377-378` — `success: true, status: 'failed'` 입력에서 모순 문구가 나오지 않도록 `success`·`status` 오류 메시지 분리 권장.
