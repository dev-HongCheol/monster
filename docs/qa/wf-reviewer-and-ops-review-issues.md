# 코드 리뷰 결과 — `wf-reviewer-and-ops`

- **리뷰 일시:** 2026-12-05
- **브랜치:** `feat/wf-reviewer-and-ops`
- **리뷰 커밋:** `867eb59..6d9d327` (1차 `867eb59..abb0047`, 2차 `abb0047..2cd6820`, 3차 `2cd6820..80227db`, 4차 `80227db..c97013c`, 5차 `c97013c..6d9d327`)
- **리뷰어:** `gpt` (`codex exec --ephemeral --sandbox read-only -m gpt-6.2-astra -c model_reasoning_effort=high`)
- **검토 범위:** 계획서(`2026-12-05-wf-reviewer-and-ops-plan.md`) 및 변경 10개 파일 전체 (잠금 파일·`.meta`·생성 에셋 제외). 비밀값 노출 0건.

## 1차 리뷰 지적 및 조치 (`867eb59..abb0047`)

| 심각도 | 위치 | 내용 | 상태 |
|---|---|---|---|
| **Major** | `.claude/lib/vitest-compact.mjs:151`, `.claude/workflow.mjs:640` | Windows `shell: true` 환경에서 없는 명령이나 `pnpm exec` 미설치 오류가 종료 코드 `1`로 반환되면 `notRun: false`로 분류되어 `ready-impl`이 테스트 미실행을 RED 통과로 오인하고 `check-links`가 깨진 링크로 오보함. | **수정됨** — 비-0 종료 시 `stdout`·`stderr`에 Vitest 실행 신호(`RUN v...`, `Test Files`, `Tests`, `FAIL `, `Failed Tests/Suites`)가 전혀 없으면 `notRun: true`, `exitStatus: null`로 fail-closed 판정하고 단위 테스트 추가 |
| **Major** | `tests/workflow/WfReviewerAndOps.test.ts:518`, `.claude/workflow.mjs:627` | 위험 경로 E2E 2건이 `feature`만 바꾸고 QA 문서(`demo-test.md`)를 그대로 두어 경로 검증 전 `QA 문서 없음`에서 조기 종료되는 거짓 통과 테스트였음. | **수정됨** — `git: true` + `qa_skip_reason` 설정 후 `stderr`의 `허용되지 않는 테스트 경로` 및 `vitest를 실행하지 못해 RED를 확인할 수 없습니다` 문구를 직접 단언 |
| **Minor** | `.claude/lib/vitest-compact.mjs:114` | `WF_QA_DOC` 재실행 안내가 POSIX 형식만 출력해 PowerShell에서 복사 실행 불가. | **수정됨** — PowerShell 형식(`$env:WF_QA_DOC='...'; ...`) 병기 및 단위 테스트 추가 |
| **Minor** | `.claude/lib/vitest-compact.mjs:250` | `stdout`이 비고 `stderr`에만 요약이 있는 경우 40줄 절단 시 `Test Files`·`Tests`·`Duration` 요약이 잘림. | **수정됨** — `stdout` 요약이 비면 `stderr`에서 요약 줄을 분리 보존하도록 보강 및 단위 테스트 추가 |
| **Minor** | `.claude/lib/reviewer.mjs:125` | `applyReviewerAction`이 입력 제네릭 `S`를 그대로 반환한다고 선언하면서 필드를 삭제해 타입 계약이 어긋남. | **수정됨** — `@param {Record<string, unknown>} state`, `@returns {void}`로 정확한 타입 계약 명시 |
| **Minor** | `docs/development/spec/ops-environment.md:18, 96` | 1단계에 Claude Code와 Antigravity 중 택일처럼 적혀 있으나 §3 `agy plugin import claude`는 Claude Code 선설치가 필요함. | **수정됨** — 설치 순서 1번과 §1에 Claude Code 선설치 이유와 `agy` 확인 방법 명시 |
| **Minor** | `docs/development/spec/ops-skill-routing.md:30`, `ops-environment.md:64` | 라우팅 문서의 활성 목록에 `gstack` 런타임 루트가 빠져 설치 문서와 불일치. | **수정됨** — `gstack` 런타임 루트를 활성 경로 유지 목록에 명시 |
| **Minor** | `docs/development/sessions/2026-12-05-wf-reviewer-and-ops-plan.md:6` | 상태 파일은 리뷰어 `gpt`이나 계획 문서에는 `사용자 선택 대기`로 남아 있음. | **수정됨** — 계획서 머리말을 확정 리뷰어 `gpt`(`wf set-reviewer gpt` 기록)로 갱신 |
| **Minor** | `docs/development/spec/ops-gbrain.md:172` | `Lazy` 영어 일반 용어 무설명 사용 및 등록 성공 확인 방법 부재. | **수정됨** — "지연 로드 방식으로 연결된다"로 고치고 `sources_status` 호출 확인 절차 추가 |

## 2차 재리뷰 (`abb0047..2cd6820`)

1차 지적 9건 중 6건 수정 완료 확인. 추가 지적 4건(Major 1 · Minor 3) 발견 및 조치:

| 심각도 | 위치 | 내용 | 상태 |
|---|---|---|---|
| **Major** | `.claude/lib/vitest-compact.mjs:40`, `.claude/workflow.mjs:639` | `RUN v...` 배너만으로 테스트 실행으로 판정해 `No test files found`(exit 1)가 `notRun: false`로 분류되어 `ready-impl` RED 통과 및 `check-links` 오보 가능. | **수정됨** — `VITEST_EXECUTION_SIGNAL_RE`에서 `RUN v...`와 `Duration` 단독을 제거해 실제 테스트/스위트 실패 신호(`Test Files`, `Tests`, `Errors`, `FAIL`, `Failed Tests/Suites`)만 인정하고 단위 테스트 추가 |
| **Minor** | `.claude/lib/vitest-compact.mjs:117` | `WF_QA_DOC` 경로에 작은따옴표(`team's` 등)가 있으면 POSIX·PowerShell 재실행 안내의 따옴표가 깨짐. | **수정됨** — POSIX(`'\''`)와 PowerShell(`''`) 셸 이스케이프 적용 및 단위 테스트 추가 |
| **Minor** | `.claude/lib/vitest-compact.mjs:178` | 미실행 분기가 각 스트림의 첫 줄만 읽어 선두 빈 줄 뒤에 나오는 `Startup Error` 원인을 누락함. | **수정됨** — `firstDiagnosticSnippet`으로 빈 줄·`RUN v...` 배너를 건너뛰고 실제 오류 첫 1~2줄 추출 및 단위 테스트 추가 |
| **Minor** | `docs/development/spec/ops-environment.md:18, 34` | 설치 순서 요약은 `agy`를 필수처럼 적었으나 본문은 Antigravity 공존 장비에만 설치하도록 안내해 불일치. | **수정됨** — 설치 순서 요약 1번을 `Claude Code 설치 (+ Antigravity 공존 시 Antigravity CLI(\`agy\`) 함께 설치)`로 일치시킴 |

## 3차 재리뷰 (`2cd6820..80227db`)

2차 지적 4건 반영 확인. 추가 지적 4건(Major 1 · Minor 3) 발견 및 조치:

| 심각도 | 위치 | 내용 | 상태 |
|---|---|---|---|
| **Major** | `.claude/lib/vitest-compact.mjs:40` | 수집 전 작업 프로세스 오류의 `Test Files  no tests`·`Tests  no tests`·`Errors  1 error`가 실행 신호에 매칭되어 `notRun: false`로 통과 가능. | **수정됨** — `VITEST_EXECUTION_SIGNAL_RE`가 실제 실패 신호(`Test Files  <N> failed`, `Tests  <N> failed`, `FAIL `, `Failed Tests/Suites`)만 인정하도록 좁히고 단위 테스트 추가 |
| **Minor** | `.claude/lib/vitest-compact.mjs:110, 158` | `buildRerunCommand` JSDoc이 `quotePosixEnvValue`에 잘못 붙고 `pick` 매개변수 타입이 빠져 `tsc` 오류 발생. | **수정됨** — `quotePosixEnvValue`·`buildRerunCommand` JSDoc 분리 및 `pick` `@param {string}` 명시, `pnpm typecheck` 통과 확인 |
| **Minor** | `.claude/lib/vitest-compact.mjs:123` | PowerShell 재실행 안내가 곡선형 작은따옴표(`\u2018`·`\u2019` 등)를 이스케이프하지 못함. | **수정됨** — ASCII 1종과 유니코드 4종(총 5종: `'\u2018\u2019\u201a\u201b`) 모두 이중화 이스케이프 적용 및 단위 테스트 추가 |
| **Minor** | `docs/qa/wf-reviewer-and-ops-security-issues.md:20` | `fail-closed로` 표현이 영어 용어+한국어 조사 결합 규칙에 어긋남. | **수정됨** — "테스트 미실행으로 판정해 단계 진행을 차단하며"로 한국어 서술형 교정 |

## 4차 재리뷰 (`80227db..c97013c`)

3차 지적 4건 반영 확인. 추가 지적 2건(Minor 2) 발견 및 조치:

| 심각도 | 위치 | 내용 | 상태 |
|---|---|---|---|
| **Minor** | `.claude/lib/vitest-compact.mjs:40, 207` | 테스트가 모두 통과한 뒤 처리되지 않은 비동기 오류(`Tests  1 passed`, `Errors  1 error`)로 종료되면 `ready-impl` RED 차단은 유지되지만 "테스트를 시작하지 못하고 종료했다"고 출력하고 예외 원문을 누락함. | **수정됨** — 통과·스킵·todo 테스트 요약이 있는 비-0 종료(`VITEST_NON_FAIL_RUN_RE`)는 `notRun: true`·`exitStatus: null`을 유지하면서 "테스트 실패 없이 실행기 오류가 발생했다" 헤더와 `collectDiagnosticLines` 본문·요약을 그대로 보존하고 회귀 테스트 추가 |
| **Minor** | `docs/qa/wf-reviewer-and-ops-review-issues.md:42` | 이스케이프 대상을 "ASCII·유니코드 작은따옴표 4종"으로 잘못 표기(실제 5종: ASCII 1종 + 유니코드 4종). | **수정됨** — 3차 기록 42행을 "ASCII 1종과 유니코드 4종(총 5종)"으로 교정 |

## 5차 재리뷰 (`c97013c..6d9d327`)

4차 지적 2건 반영 및 회귀·타입 오류·비밀값 노출 0건 확인. 표시·압축 정책 관련 Minor 2건은 의도된 설계 범위로 기록 후 유지(추가 수정 없음):

| 심각도 | 위치 | 내용 | 상태 |
|---|---|---|---|
| **Minor** | `.claude/lib/vitest-compact.mjs:294` | `stderr` 앞부분에 경고가 40줄 이상 쌓이면 예외 원문이 생략되고 요약·재실행 안내만 남음. | **기록 후 유지 (압축 정책)** — `VITEST_DETAIL_LINES=40` 선두 압축과 요약·재실행 명령 보존은 계획서의 의도된 상한 정책이며, 대량 로그 출력 시 재실행 안내로 확인하는 것이 표준 동작 |
| **Minor** | `.claude/lib/vitest-compact.mjs:345`, `.claude/workflow.mjs:642` | `ready-impl`이 `exitStatus: null` 차단 시 마지막 줄에 "vitest를 실행하지 못해 RED를 확인할 수 없습니다"를 출력해 바로 위 통과 요약과 표현이 어긋남. | **기록 후 유지 (표시 문구)** — 단계 차단은 정확하고 바로 윗줄에 "테스트 실패 없이 실행기 오류가 발생했다" 원인이 출력되며, 기존 `ready-impl` 차단 문구 계약을 유지함 |
