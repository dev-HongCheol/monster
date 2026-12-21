# 코드 리뷰 이슈 — `tests-folder-refactor` (`F172b`)

- **리뷰 일시:** 2026-12-21
- **리뷰어:** GPT (`codex exec`, `gpt-6.3-astra`, `reasoning effort: high`, 읽기 전용)
- **계획 문서:** [`2026-12-21-tests-folder-refactor-plan.md`](../development/sessions/2026-12-21-tests-folder-refactor-plan.md)
- **검토 커밋:** `BASE 0d0635ba584c18e825081d9c5e410a9d736c4846` .. `HEAD 06a549f0cfbbbf72cc0b210f1a02614a5ad8ec89` (1차: `0d0635b..0388a88` 85개 파일, 2차: `0388a88..06a549f` 8개 파일)
- **제외 대상 · `.meta` 확인:** `pnpm-lock.yaml` 및 생성된 바이너리·이미지·모델 에셋 변경 없음. `.meta` 변경 0건 및 `game/**` 변경 0건으로 UUID 대조 대상 없음.
- **종합 판정:** `Yes` (2차 재리뷰 기준 — 1차 `With fixes` 지적 6건 전부 해소, 신규 Minor 1건 보류)

## 강점

- **`.claude/lib/test-discovery.mjs:82-93,130-161`** — 슬러그 사전 검증, 파일명 대소문자 비교, 실제 경로 확인, 기존 `validateVitestArgs` 재검증을 깔끔하게 분리했다.
- **`.claude/workflow.mjs:610-632`** — 탐색을 한 번만 수행하고 잘못된 경로·중복·미발견을 구분해 처리한다.
- **`tests/game/shared/P2aArenaCut.test.ts` 외 2개** — `DocFs` 의존을 제거하고 저장소 루트를 직접 계산해 게임 테스트 영역 독립성을 확보했다.
- **`tests/workflow/TestsFolderRefactor.test.ts:118-148,288-303`** — 필수 도메인을 유지하면서 향후 도메인 확장을 허용하고, 중복 시 워크플로 단계가 유지되는지 검증한다.
- **이동 이력 보존** — `1b52f3d`에서 48개 파일이 내용 변경 없이 이동했고, 과거 세션·QA 문서도 링크 대상만 치환해 [`docs-references.md`](../development/spec/docs-references.md) §9 예외를 지켰다.

## 이슈

### Critical — 1건

#### C1. `tests/` 자체가 심볼릭 링크이면 저장소 외부 경로를 정상 후보로 인정한다 (**수정됨**)

- **위치:** `.claude/lib/test-discovery.mjs:100-102,144-151`
- **문제:** `testsDir`의 `realpathSync.native` 결과를 신뢰 경계로 사용한다. `tests/` 자체가 외부 디렉터리를 가리키는 심볼릭 링크나 Windows 정션이면 외부 경로가 검사 기준이 된다.
- **영향:** 외부 테스트 파일이 `found`로 반환되어 RED 실행 대상으로 전달될 수 있다.
- **수정 방향:** 탐색 전에 `lstatSync`로 `tests/` 자체의 링크 여부를 검사하고, 저장소 실제 루트(`realpathSync.native(root)`) 아래의 정상 디렉터리인지 확인한다. 루트 링크·정션 회귀 테스트를 추가한다.
- **조치:** `resolveFeatureTest`에서 `fs.lstatSync(testsDir)`로 링크·정션과 비디렉터리를 차단하고, `realpathSync.native(testsDir)`가 `realpathSync.native(root)` 하위인지 `isInsideDir`로 재검증했다. `TestsFolderRefactor.test.ts`에 `tests/` 정션·디렉터리 링크 차단 테스트를 추가했다.

### Important — 3건

#### I1. 하위 디렉터리 조회 실패를 무시해 중복 차단을 우회할 수 있다 (**수정됨**)

- **위치:** `.claude/lib/test-discovery.mjs:119-123,185-187`
- **문제:** `readdirSync` 예외를 잡은 뒤 해당 폴더만 건너뛴다.
- **영향:** 동일 이름의 테스트가 두 곳에 있어도 한쪽에서 접근 권한 오류가 나면 나머지 하나를 정상 후보로 인정해 `ambiguous` 차단을 우회한다.
- **수정 방향:** 탐색을 완료하지 못하면 오류 경로와 원인을 포함한 `invalid`를 반환해 전이를 차단한다. 최상위 조회에서도 실제 디렉터리 부재(`ENOENT`)와 접근 오류를 구분한다.
- **조치:** `errorCode` 헬퍼로 `ENOENT`와 그 외 오류를 구분하고, `realRoot`·`tests/` 상태 확인·`readdirSync` 실패 및 하위 디렉터리 `readdirSync` 실패 시 오류 경로·코드를 담은 `invalid`를 반환하도록 바꿨다. `TestsFolderRefactor.test.ts`에 `EACCES`·`ENOENT` 회귀 테스트를 추가했다.

#### I2. 슬러그 검증 전에 QA 문서 경로에 접근한다 (**수정됨**)

- **위치:** `.claude/workflow.mjs:408-409,603-610`
- **문제:** `ready-impl`이 `resolveFeatureTest`를 호출하기 전에 `s.feature`로 QA 문서 경로를 조립해 `existsSync`를 실행한다.
- **영향:** QA 문서가 필수인 경우 경로 순회 문자열이 포함된 슬러그로 저장소 외부 파일의 존재 여부를 조회할 수 있다.
- **수정 방향:** 슬러그 검증을 공용 함수로 분리해 `ready-impl`의 QA 경로 계산보다 먼저 실행하고, QA가 필수인 상황의 회귀 테스트를 추가한다.
- **조치:** `.claude/lib/test-discovery.mjs`에서 `validateFeatureSlug`를 분리·export하고 `ready-impl`이 `qaRequired`·`qaDocPath(s)`·`fs.existsSync`보다 먼저 호출해 차단하도록 바꿨다. `TestsFolderRefactor.test.ts`에 QA 필수 상태 경로 순회 차단 E2E를 추가했다.

#### I3. 피벗 로드맵의 테스트 유지·교체 분류가 중복된다 (**수정됨**)

- **위치:** `docs/planning/pivot-roadmap.md:168`
- **문제:** `tests/tools/` 2개를 모두 무변경 유지로 분류하면서 `Blender3dGate`를 교체 대상(14개)에도 포함했다.
- **영향:** 동일 테스트가 두 분류에 중복 집계되고 `tests/game/` 유지 테스트 1개가 집계에서 빠진다.
- **검증 및 수정 방향:** `7553700` 시점 `tests/` 63개(`logic` 47 · `workflow` 15 · `docs` 1) 실측 기준, 유지 38개는 `tests/game/` 19개 + `tests/docs/` 3개(`DocLinks`·`DocsReferences`·`EolPolicy`) + `tests/tools/` 1개(`SpriteMetrics`) + `tests/workflow/` 15개다.
- **조치:** `docs/planning/pivot-roadmap.md` L168 표기를 위 실측 집계로 정정했다.

### Minor — 2건

#### M1. 계획서의 파일 수가 실제 Git 트리와 다르다 (**수정됨**)

- **위치:** `docs/development/sessions/2026-12-21-tests-folder-refactor-plan.md:26,78,112-114,228`
- **문제 및 영향:** 기존 파일 수·테스트 수 표기가 1개씩 적어 검증 결과와 비교할 때 혼선을 준다.
- **실측:** `HEAD` 기준 `tests/` 전체 69개(기존 68 + 신규 1), 테스트 58개(기존 57 + 신규 1), `tests/workflow/` 테스트 17개(기존 16 + 신규 1)다. `README.md`의 58개 표기는 정확하다.
- **조치:** PR 전 계획서의 해당 4곳 수치를 실제 Git 트리 값으로 정정했다.

#### M2. 정상 RED 전이 테스트가 실제 전달된 테스트 경로를 검증하지 않는다 (**수정됨**)

- **위치:** `tests/workflow/TestsFolderRefactor.test.ts:283-285`, `tests/workflow/fixtures/fake-pnpm.mjs:110-115`
- **문제 및 영향:** 가짜 실행기가 전달받은 경로와 관계없이 RED를 출력하므로 잘못된 테스트가 실행돼도 정상 전이 테스트가 통과할 수 있다.
- **수정 방향:** 가짜 실행기가 받은 실제 테스트 경로가 `tests/game/spell/DemoFeature.test.ts`와 일치하는지 단언한다.
- **조치:** `fake-pnpm.mjs`에 선택 검증 환경변수 `WF_SHIM_EXPECT_TEST`를 추가해 전달받은 테스트 경로가 다르면 종료 코드 2로 실패하게 하고, `TestsFolderRefactor.test.ts` 정상 RED 전이 E2E에서 해당 변수와 출력 경로를 함께 단언했다.

## 정책 · 설계 의견

별도 의견 없음.

## 리뷰 시점 확인 결과

- Git 이동 이력 48개 보존: 통과
- 실제 테스트 58개 탐색: 통과
- TypeScript `--noEmit`: 통과
- 도구 10개 Node `--experimental-strip-types` 로딩: 통과 (메인 세션 실행 `ok`)
- 마크다운 385개 링크·앵커 검사: 깨짐 0건
- `git diff --check`: 통과
- 정본 7종 `canon-done`: 기록 완료 (`HEAD 0388a88`)
- `/gstack-cso` 오프라인 정적 점검: 1차 제출 0건(단 GPT 리뷰의 `C1`·`I1`·`I2` 반영 및 차분 재점검 대기 — `docs/qa/tests-folder-refactor-security-issues.md`)
- 전체 Vitest · `pnpm wf verify`: `06a549f` 기준 재실행 통과 (biome 684ms · full typecheck 4,294ms · vitest 파일 58개 2,108 통과 / 0 실패 / 1 스킵 · `check-links` 41/41)

## 재리뷰 (2차, `0388a88..06a549f`)

- **리뷰어:** GPT (`codex exec`, `gpt-6.3-astra`, `reasoning effort: medium`, 읽기 전용)
- **검토 범위:** `0388a88264c01a449a01573f2e8a4963c90d76dd..06a549f0cfbbbf72cc0b210f1a02614a5ad8ec89` (변경 8개 파일, 추가 335줄 · 삭제 20줄, `.meta` 변경 0건)
- **1차 지적 해소 확인:** `C1`·`I1`·`I2`·`I3`·`M1`·`M2` **6건 모두 해소**. 새로운 Critical·Important 회귀 없음.
- **신규 이슈 (Minor 1건 · 보류):**
  - **`M3` (`tests/workflow/TestsFolderRefactor.test.ts:280-290`):** `symlinkSync` 예외를 종류 구분 없이 잡아 반환하므로 권한 제한 이외의 픽스처 생성 오류도 정상 통과로 보일 수 있다. 병합 차단 사유가 아닌 저영향 테스트 개선 제안이므로 [`verification.md`](../development/workflow/verification.md) 기준에 따라 이번 PR에서는 보류한다(추후 해당 테스트 수정 시 권한·미지원 에러 코드만 명시적으로 건너뛰고 나머지는 다시 던지도록 보완).
- **2차 종합 판정:** `Yes` (Ready to merge)
- **잔여 한계·되돌리기:** Windows 비관리자 환경에서는 파일 심볼릭 링크 생성 권한 제약이 있을 수 있고(`tests/` 정션 테스트로 별도 보완), `gstack-cso`는 오프라인 정적 점검(`completeness: partial`)이다. 문제가 있으면 PR 병합 전 `feat/tests-folder-refactor`의 `06a549f` 또는 `0388a88`·`1b52f3d` 커밋을 되돌려 복구한다.
