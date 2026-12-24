# F183b-2 독립 코드 리뷰 이슈 (`f183b-2-gate-session-di`)

- **리뷰어:** `gpt` (`codex exec`, 1차 `gpt-6.3-astra` / `high`, 2차 `gpt-6.3-astra` / `medium`)
- **검토 범위 (최신):** `c2edc205560a2a1369d0c68a7ac86d793f2da4bb..5ad61f08b7d84e1fcc3049249dc6e02f5853db02` (I5·I6 수정 커밋으로 3차 재리뷰 갱신 예정)
- **제외 항목 및 `.meta` 확인:** `pnpm-lock.yaml`·바이너리/생성 에셋 변경 없음. `git diff --name-status` 기준 `.meta` 변경 없음.

---

## 1차 리뷰 (`31b27a8`, `high`)

### 판정

- **종합 판정:** `With fixes` (Critical 0건 · Important 4건 · Minor 2건 · 정책/설계 의견 1건)

### 강점

- 실행 모드 판별(`gate-scripts-agy.mjs`, `session-check-agy.mjs`)에서 표현식 없는 print 실행과 코드 평가를 구분하고, 두 실경로 조회가 모두 실패하면 `indeterminate`로 처리한다.
- `GateDenyError` 지연 상태 조회, 실패 이후 I/O 중단, `name='GateDenyError'` 위장 오류의 원문 비노출을 단위·통합으로 검증한다.
- 단위 전환 후에도 6개 phase 전수 상태 로딩 스모크와 정상 세션의 빈 stdout 직접 단언을 유지했다.
- `WfSandbox.ts`의 `assertPathWithinSandbox`가 `realpath`의 `ENOENT` 이후 `lstatSync`로 끊어진 링크를 미생성 경로와 구분한다.

### Critical

- 없음.

### Important (전 항목 수정됨)

- **I1 — 수정됨** (`tests/workflow/helpers/WfSandbox.ts`): POSIX에서 `path.resolve` 검증 경로와 실제 자식 프로세스의 작업 디렉터리가 디렉터리 링크 뒤 `..` 조합으로 갈릴 수 있는 문제. `rejectSymlinkBeforeDotDot`으로 링크 뒤 `..` 조합을 즉시 거부하고, `assertPathWithinSandbox`가 링크·`..`가 제거된 검증 경로(`safeRepo`·`safeCwd`)를 반환해 `prepareAgyGateInvocation`·`prepareAgySessionCheckInvocation`·`runLinkedAgyHook`(import 모드)의 모든 `cwd`에 사용하도록 수정했다. `GeminiCoexistenceCore.test.ts`에 원문 구분자(`${linkInside}${path.sep}..${path.sep}repo`) 기반 회귀 단언을 추가했다.
- **I2 — 수정됨** (`tests/workflow/helpers/WfSandbox.ts`): 세션 도우미의 `productDir`에 런타임 허용 목록 제한이 없어 타입 검사 우회 시 가짜 홈 외부에 `SKILL.md`를 쓸 수 있는 문제. `ALLOWED_AGY_PRODUCT_DIRS` 런타임 `Set` 검증과 스킬 디렉터리 생성 전 `assertPathWithinSandbox(fakeHome, skillDir)` 검사를 추가했고, `GeminiCoexistenceCore.test.ts`에 `productDir: '../../escape'` 거부 단언을 추가했다.
- **I3 — 수정됨** (`tests/workflow/GeminiCoexistenceCore.test.ts`): 양쪽 `ENOENT`·`ENOTDIR`·혼합 오류 테스트 목이 `realHook` 조회에서 먼저 예외를 던져 `realEntry` 실패 경로에 도달하지 않았던 문제. 두 훅 모두 `hookFile`은 정상 반환하고 `linkEntry`에서만 예외를 던지는 테스트를 추가해 `native(hookFile) → native(linkEntry) → fallback(hookFile) → fallback(linkEntry)` 호출 순서와 `indeterminate` 반환을 단언했다.
- **I4 — 수정됨** (`tests/workflow/GeminiCoexistenceCore.test.ts`): 미등록 제품 경로가 `detectProductDir()`의 `null` 반환까지만 검증되고, 동명 필드 위조 테스트에서 실제 DI와 페이로드 `readLockContent`가 모두 `null`이었던 문제. `antigravity-ide`에만 스킬을 설치한 상태에서 미등록 제품 입력의 `evaluateSessionCheck` 최종 결과(`null`)를 확인하고, 동명 필드 위조 테스트는 실제 DI에서만 오래된 활성 락(PID 4321) 경고가 발생하는 대조군으로 강화해 최종 배너에 `phase=planning`·`gstack`·`gbrain`·`PID 4321`이 모두 포함됨을 단언했다.

### Minor (수정됨)

- **M1 — 수정됨** (`tests/workflow/GeminiCoexistenceCore.test.ts`): 파일 상단 주석의 대표 동치 스모크 설명을 10쌍에서 7쌍으로 정정하고 직접 실행 가드·링크 실행·import 검증 요약을 반영했다.
- **M2 — 수정됨** (`tests/workflow/HookBlockAssetMeta.test.ts`): 5곳의 `.meta` 2훅 동치 스모크에서 Antigravity `parsed?.reason ?? null`에도 `expectMetaDenialMessage` 독립 단언을 직접 적용했다.

### 정책 · 설계 의견 (기록 전용 · 코드 변경 없음)

- 모듈 로딩 이후 실행 링크가 삭제되는 대신 **다른 정상 대상으로 교체**되는 경쟁 조건에서는 `realpath` 두 경로가 모두 해석되되 서로 달라 `imported`로 판정한다. 현재 승인 계획의 판별 규칙과 일치하므로 코드 변경은 보류하고, 추후 필요 시 별도 판단 항목으로 남긴다.

---

## 2차 재리뷰 (`31b27a8..5ad61f0`, `medium`)

### 판정

- **종합 판정:** `With fixes` (1차 지적 6건 중 I2·I4·M1·M2 해소, I1·I3 부분 해소 → Critical 0건 · Important 2건 · Minor 0건)

### Important (전 항목 수정됨)

- **I5 — 수정됨** (`tests/workflow/helpers/WfSandbox.ts`): `prepareAgyGateInvocation`이 `assertPathWithinSandbox`가 반환한 실경로(`safeRepo`·`execCwd`)를 다시 원래 논리 샌드박스 경로와 재비교해, macOS `/var` 링크나 Windows 짧은 경로처럼 샌드박스 루트의 논리 경로와 실경로가 다른 정상 환경에서도 거부하는 신규 회귀. `rawCwd = opts.cwd ?? repo` 원본 논리 경로를 유지해 최초 검증과 `mkdirSync` 이후 재검증 모두 `assertPathWithinSandbox(sandbox, rawCwd)`로 수행하고, 반환된 실경로(`execCwd`)만 실행에 사용하도록 수정했다. `assertPathWithinSandbox`를 export해 `GeminiCoexistenceCore.test.ts`에 논리 링크 샌드박스(`logicalSb -> realSb`) 생성 전·후 정상 통과 회귀 단언을 추가했다.
- **I6 — 수정됨** (`tests/workflow/GeminiCoexistenceCore.test.ts`): 1차 수정 중 `session-check-agy` 단위 테스트가 기존 `hookFile` 양쪽 실패 테스트를 `linkEntry` 실패 테스트로 교체하면서 소실된 문제. 현재 `linkEntry` 실패 3종 테스트는 유지하고, `hookFile` 조회가 `native`·`fallback` 모두에서 실패(`EACCES`·`ENOENT`)할 때 `indeterminate` 반환과 `linkEntry` 미호출(`['native:' + hookFile, 'fallback:' + hookFile]`)을 단언하는 테스트를 복원했다.

### 정책 · 설계 의견

- 신규 의견 없음(1차 의견 동일 유지).
