# F183b-1 (`human-gates-agy` DI 분리 및 테스트 정리) — 코드 리뷰 결과

- **날짜:** 2026-12-24
- **브랜치:** `feat/f183b-agy-hook-di-and-e2e`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `model_reasoning_effort=high`, 토큰 97,545)
- **기준 커밋(BASE):** `56b05d406d852ef43b4da6e5e2081e038f2fc01a`
- **리뷰 커밋(HEAD):** `00a76dbcd7ce0334b2b6ea19dfac736de7538c19` (1차 `fe1adcb` → 2차 `00a76db`)
- **요구사항:** [`2026-12-24-f183b-agy-hook-di-and-e2e-plan.md`](../development/sessions/2026-12-24-f183b-agy-hook-di-and-e2e-plan.md)
- **종합 판정:** `Yes` (2차 재리뷰 통과 — 1차 `With fixes`의 I1 수정 확인, M1·M2 보류 확인)

---

## 1. 검토 범위

변경 파일 7개 전체(추가 1,175줄 · 삭제 455줄)를 검토했다.

- `.agents/hooks/human-gates-agy.mjs`
- `.claude/workflow-state.json`
- `docs/development/next-up.md`
- `docs/development/sessions/2026-12-24-f183b-agy-hook-di-and-e2e-plan.md`
- `tests/workflow/AgyHookUxPolish.test.ts`
- `tests/workflow/GeminiCoexistenceCore.test.ts`
- `tests/workflow/WfGateAndHookPolish.test.ts`

제외 대상인 `pnpm-lock.yaml`과 생성 에셋은 변경되지 않았고, `.meta` 변경도 0건이다.

| 리뷰어 독립 검증 | 결과 |
|---|---|
| `pnpm wf status` · `steps` | 해당 기능의 `verification` 단계 확인 |
| `node --check` | 통과 |
| `tsc -p tsconfig.tests.json --noEmit` | 통과 |
| `pnpm wf check-links` | 문서 420개 통과 |
| `git diff --check` | 통과 |
| 읽기 전용 CLI·DI 동작 검사 | 14건 통과 |

전체 Vitest는 임시 파일 생성이 필요해 읽기 전용 리뷰에서는 재실행하지 않았다.

## 2. 강점

- **CLI 신뢰 경계 유지:** `.agents/hooks/human-gates-agy.mjs:691-705, 836-856`에서 의존성을 한 번 확정하고, 실제 CLI는 `evaluateHumanGate(payload)`만 호출한다. stdin의 `deps`나 `env`가 신뢰된 의존성으로 전달되지 않는다.
- **중첩 검사와 실패 처리 계약 보존:** `.agents/hooks/human-gates-agy.mjs:363-376, 390-412, 544-585, 789-833`에서 브랜치·실경로·환경변수 검사가 일관되게 연결된다. Git 조회 실패와 예상하지 못한 내부 예외도 구분한다.
- **미승인 명령 테스트의 기존 결함 해소:** `tests/workflow/GeminiCoexistenceCore.test.ts:308-350`에서 17건에 `xhigh`를 지정하고 사람 게이트 고유 사유를 검증한다. 생각 레벨 미달이 동시에 발생하는 경우의 우선순위도 확인한다.
- **경계값 검증 강화:** `tests/workflow/WfGateAndHookPolish.test.ts:590-624, 690-743`에서 잘못된 `.meta` 경로 검사를 파일 존재 여부와 분리하고, 64토큰·200자 허용 대조군을 추가했다.
- **실제 실행 검증 유지:** `tests/workflow/WfGateAndHookPolish.test.ts:426-499`에서 실제 Git 추적 여부와 `GIT_ASKPASS` 거부를 검증한다. 대상 구간의 훅 프로세스 17회 및 실제 Git 저장소 생성 4회 구성도 계획과 일치한다.

## 3. 이슈

### Critical

이슈 없음. 변경된 프로덕션 코드에서 현재 실행되는 승인 우회, 판정 순서 변경, 비밀값 노출 또는 에셋 참조 손상을 발견하지 못했다.

### Important

#### I1. 상대 `CLAUDE_PROJECT_DIR`의 기준 디렉터리 회귀를 검출하지 못한다

- **위치:** `tests/workflow/AgyHookUxPolish.test.ts:656-674, 850-863`
- **상태:** 수정됨 (`CLAUDE_PROJECT_DIR: '.'` 허용 대조군 및 `process.cwd() !== repo` 전제 단언 추가)
- **문제:** 기존 테스트는 훅 프로세스를 `.agents/`에서 실행하면서 `CLAUDE_PROJECT_DIR: '..'`를 전달했다. 변경 후에는 Vitest 프로세스에서 직접 평가하므로 이 실행 위치 조건이 사라졌고, 남겨 둔 `.agents/` CLI 스모크도 `CLAUDE_PROJECT_DIR`를 제거하므로 해당 조건을 검증하지 못한다.
- **이유와 영향:** 프로덕션 구현(`path.resolve(root, projectDir)`) 자체는 올바르지만, `path.resolve(projectDir)`로 잘못 바뀌는 회귀가 생겨도 현재 단위 테스트(`..` 거부)만으로는 검출되지 않는다. 별도 작업 디렉터리에서 상대 경로 `.`를 지정할 때 정상 구현은 `auto_approve`, 회귀 구현은 `null`이 된다.
- **수정 방향:** 기존 `..` 거부 검증을 유지하면서, `CLAUDE_PROJECT_DIR: '.'`가 `auto_approve`되는 단위 테스트를 추가한다(훅 프로세스 17회 목표 유지).

### Minor

#### M1. 경로 검증 함수의 타입 술어가 실제 반환 의미보다 강하다

- **위치:** `.agents/hooks/human-gates-agy.mjs:231-250`
- **상태:** 보류 (Minor — 런타임 오류 없음)
- **문제:** `@returns {token is string}`은 문자열 여부와 경로 유효성을 동시에 검사하는 함수의 반환 계약으로 부정확하며, 실제로는 잘못된 문자열도 `false`를 반환한다.
- **이유와 영향:** 호출자가 `string | undefined` 값을 검사할 때 실패 분기에서 문자열 가능성이 제거될 수 있으나, 현재 호출부는 즉시 반환하므로 확인된 런타임 오류는 없다.
- **보류 사유:** 오작동 위험이 없는 Minor 제안이며, 프로덕션 훅 파일을 수정하면 추가 보안 재점검 범위가 늘어나므로 이번 PR에서는 보류한다. 후속 `F183b-2` 또는 리팩터링에서 `@returns {boolean}`으로 정리할 수 있다.

#### M2. 성능 개선 수치의 측정 조건이 서로 다르다

- **위치:** `docs/development/sessions/2026-12-24-f183b-agy-hook-di-and-e2e-plan.md:243-264`
- **상태:** 보류 (Minor — 측정 기록 표현 정정 권고)
- **문제:** 변경 전 파일별 3회 중앙값과 변경 후 개별 1회 측정값을 비교해 70.1% 절감으로 기록했고, 파일별 실행 시간 합계를 CPU 사용 시간으로 표현했다.
- **이유와 영향:** 기존 `F183a` 기록 대비 전체 중앙값은 `tests/workflow` 17.06초 → 19.64초, 전체 Vitest 19.79초 → 23.32초로 나타난다. 환경 부하·병렬 처리 차이로 회귀를 단정할 수는 없으나 동일 조건 비교가 필요하다.
- **보류 사유:** 코드 동작에 영향 없는 문서 표현·기록 정정 사항이라 Minor로 보류한다. 추후 `F183c` 15초 재측정에서 동일 조건으로 일괄 비교한다.

## 4. 정책 · 설계 의견

해당 없음.

## 5. 재리뷰 (2차, `00a76db`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `model_reasoning_effort=medium`, 토큰 29,526)
- **검토 범위:** `fe1adcb12cb7192be0e38405744653db00c8b429..00a76db` (변경 파일 3개, 추가 137줄)
  - `tests/workflow/AgyHookUxPolish.test.ts`
  - `docs/qa/f183b-agy-hook-di-and-e2e-review-issues.md`
  - `docs/qa/f183b-agy-hook-di-and-e2e-security-issues.md`
- **독립 검증:** `git diff --check`, `pnpm wf check-links`(문서 422개) 통과.
- **강점 및 확인 결과:**
  - `tests/workflow/AgyHookUxPolish.test.ts:656-686`에서 기존 절대 경로·상대 `..` 거부 검증을 유지한 채 상대 `.` 허용 대조군과 실행 위치 전제 단언을 추가해 `path.resolve(projectDir)` 회귀 검출력이 복원된 것을 확인했다.
  - `.agents/hooks/human-gates-agy.mjs:550-559, 693-704` 대조 결과 환경변수만 주입하고 실제 실경로 비교를 유지했으며 추가 훅 프로세스 실행도 없다.
  - M1·M2의 보류 사유와 보안 점검 한계(스냅샷 제외 범위·외부 스캐너 미실행)가 QA 문서에 명확히 기록되어 있다.
- **이슈:** Critical 0건 · Important 0건(기존 I1 수정 확인) · Minor 신규 0건(기존 M1·M2 보류 확인).
- **종합 판정:** **`Ready to merge: Yes`** — 추가 수정 필요 사항 없음.
