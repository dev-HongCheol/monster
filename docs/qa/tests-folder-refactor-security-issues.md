# 보안 점검 결과 — `tests-folder-refactor` (`F172b`)

- **점검 일시:** 2026-12-21
- **브랜치:** `feat/tests-folder-refactor`
- **점검 범위:** `0d0635b..0388a88` (`.claude/lib/test-discovery.mjs`, `.claude/workflow.mjs`, `tests/workflow/fixtures/fake-pnpm.mjs`, `tests/workflow/TestsFolderRefactor.test.ts`, `tools/` 10개 파일 import 및 관련 문서·테스트)
- **도구:** `gstack-cso` (`runId: 1797820554715-2d9f4c8c55e20335`, 오프라인 정적 점검)
- **상태 / 완전성:** `finished` / `partial` (오프라인 정적 모드라 Docker 기반 스캐너 `gitleaks`·`osv`·`semgrep`·`zizmor`·`trivy`·`schemathesis`는 실행하지 않았고, `.claude/` 하위 파일은 도구의 실행 스냅샷 제외 대상이라 `read`·`history`로 정적 확인했다)
- **1차 도구 제출 결과:** **지원된 이슈 0건** (Critical 0 · High 0 · Medium 0 · Low 0)

## 점검 요약

- **명령 주입 및 경로 검증 (OWASP A01·A05 / ASVS v5.0.0-1.2.5·5.3.2):** `.claude/lib/test-discovery.mjs`는 파일 시스템 접근 전에 `SAFE_FEATURE_SLUG_RE`로 `feature` 슬러그 원문을 검사하고, 탐색 시 `Dirent.isFile()`·`Dirent.isDirectory()`로 파일·디렉터리 심볼릭 링크를 건너뛴 뒤 `realpathSync.native`로 `tests/` 하위 경계를 재확인한다. 반환 직전 POSIX 상대 경로를 `validateVitestArgs`에 통과시켜 `shell: true` 실행 경로의 안전성을 확인하고, `.claude/workflow.mjs`의 `check-links`는 고정 리터럴 `["tests/docs/DocLinks.test.ts"]`만 넘긴다.
- **테스트 픽스처 및 도구 모듈:** `tests/workflow/fixtures/fake-pnpm.mjs`의 `WF_SHIM_FAIL=vitest-red` 분기는 인자 문자열을 출력만 하며 외부 실행이나 코드 평가를 하지 않는다. `tools/art/`·`tools/blender/` 10개 파일은 import 경로와 상단 주석 3곳만 변경됐다.
- **비밀값 및 개인정보 노출:** `inspect`가 보고한 redaction 후보(`SpatialGrid.test.ts`, `MagicEffectGate.test.ts`, `UiFontProbe.test.ts`, `tools/README.md`)는 모두 이번 diff가 건드리지 않은 기존 행이며 신규 자격 증명이나 개인정보는 추가되지 않았다.
- **공급망·CI/CD·훅:** `package.json`, `pnpm-lock.yaml`, `.github/**`, `.agents/hooks/**`, 스킬 정의 변경 없음.

## 교차 확인 후속 과제 (GPT 독립 코드 리뷰 지적)

같은 범위의 독립 코드 리뷰(`docs/qa/tests-folder-refactor-review-issues.md`)에서 `gstack-cso` 1차 제출이 놓친 경로 경계·실패 처리 결함 3건(`C1`·`I1`·`I2`)이 확인됐다.

- **`C1` (`tests/` 자체 심볼릭 링크·정션):** `realpathSync.native(testsDir)` 결과를 신뢰 경계로 삼아 `tests/` 자체가 외부 디렉터리를 가리키면 외부 파일이 `found`로 반환된다.
- **`I1` (`readdirSync` 예외 무시):** 하위 폴더 조회 실패(`EACCES` 등)를 건너뛰면 동일 이름 테스트의 중복(`ambiguous`) 차단을 우회한다.
- **`I2` (QA 경로 사전 접근):** `ready-impl`이 `resolveFeatureTest` 호출 전에 `s.feature`로 QA 문서 경로를 조립해 `existsSync`를 실행한다.

세 건 모두 코드·테스트에 반영해 `수정됨` 상태로 커밋한 뒤 `pnpm wf invalidate`와 차분 보안 재점검(`/cso --diff --base 0388a88`)으로 닫는다.

## 차분 재점검 (`0388a88..06a549f`)

- **도구:** `gstack-cso --diff --base 0388a88264c01a449a01573f2e8a4963c90d76dd --offline` (`runId: 1797821086425-8bb8441483ab90d7`, 오프라인 정적 점검)
- **상태 / 완전성:** `finished` / `partial` (오프라인 정적 모드라 Docker 스캐너 미실행, `.claude/` 파일은 스냅샷 제외 대상이라 `history`로 정적 확인)
- **대상:** `.claude/lib/test-discovery.mjs`, `.claude/workflow.mjs`, `tests/workflow/TestsFolderRefactor.test.ts`, `tests/workflow/fixtures/fake-pnpm.mjs`, `docs/planning/pivot-roadmap.md`, 계획·QA 문서
- **결과:** **지원된 이슈 0건** — `C1`(`tests/` 자체 링크·정션 및 저장소 실제 루트 경계 검증), `I1`(`ENOENT` 외 조회 오류 시 `invalid` 반환), `I2`(`validateFeatureSlug`의 `qaDocPath` 이전 호출) 해소를 확인했다. `fake-pnpm.mjs`의 `WF_SHIM_EXPECT_TEST`는 단순 문자열 비교 후 종료 코드 2로 실패하며 새 명령 실행이나 비밀값 노출은 없다.
