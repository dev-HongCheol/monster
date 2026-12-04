# 코드 리뷰 결과 — `wf-reviewer-and-ops`

- **리뷰 일시:** 2026-12-05
- **브랜치:** `feat/wf-reviewer-and-ops`
- **리뷰 커밋:** `867eb59..abb0047` (1차)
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
