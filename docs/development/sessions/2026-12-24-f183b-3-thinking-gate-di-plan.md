# F183b-3 — `thinking-gate-agy` 평가·캐시 분리 및 `AgyHookUxPolish` §5 정리 계획

- **작성일:** 2026-12-24
- **브랜치:** `feat/f183b-3-thinking-gate-di`
- **백로그:** `F183b-3` (완료 시 [`next-up.md`](../next-up.md) `§0`에서 제거하고 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관) · 확정 연속 후속 `F183c`(산문 grep 정리·대형 테스트·도우미 분할·`M3` 보강·15초 재측정·`F130` 판정) · 보안 후속 `F184` 등재 예정(`human-gates-agy.mjs`·`.claude/hooks/gate-scripts.mjs` 구형 `isDirectExecution()`의 3단 실행 모드 가드 통일, `pr-ready`에서 [`backlog-implement.md`](../backlog-implement.md)에 등록)
- **상태:** 검증 중 (1차 GPT 설계 리뷰 반영·구현·성능 실측 완료 · 1차 GPT 코드 리뷰 수정 반영 중)
- **독립 코드 리뷰어:** `gpt` 확정 (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`)
- **정본:** 없음 — 기존 `thinking-gate-agy.mjs`의 `PreToolUse`·`PreInvocation` 정상 페이로드 및 CLI 계약(전이 차단 사유·`<hook-banner>`·`[hook-action]`·`v: 2` 캐시·종료 코드)을 보존하면서 평가 로직, 보류된 캐시 기록, `tmpDir` 의존성 주입(DI), 3단 실행 모드 가드를 분리하는 내부 리팩터링이므로 정본 명세 변경 없음

---

## 1. 문제 정의 · 성공 기준 · 범위

### 1.1 문제와 기준선 실측 (`0d2e8f4`, 2026-12-24)

`F183b-1`과 `F183b-2`에서 `human-gates-agy.mjs` · `gate-scripts-agy.mjs` · `session-check-agy.mjs`를 의존성 주입(DI)으로 분리했지만, [`tests/workflow/AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts)가 여전히 단일 파일 3초 경고선을 넘는다. 주된 원인은 [`thinking-gate-agy.mjs`](../../../.agents/hooks/thinking-gate-agy.mjs)의 `handlePreInvocation`과 `handlePreToolUse`가 표준 출력(`fs.writeSync(1, ...)`)·`os.tmpdir()` 캐시 쓰기·`process.exit(0)`과 강하게 결합되어 있어, `AgyHookUxPolish.test.ts` §5가 승인 턴 4종·`done` 안내·구버전 `v: 2` 캐시 초기화·컨텍스트 경보 시나리오를 검증할 때마다 Node 자식 프로세스를 **39회** 반복 기동해야 하기 때문이다.

기준 커밋 `0d2e8f4`(Windows, 3회 반복 측정 중앙값)에서 대상 파일과 인접 E2E 파일의 기준선 실측치는 아래와 같다. `F183b-2` 완료 직후 동일 코드 기준 `tests/workflow` 중앙값은 `13.78s`, 전체 `vitest`(66개 파일) 중앙값은 `18.04s`다.

| 범위 | 기준선 3회 측정 | 중앙값 | 현행 프로세스 기동 | 비고 |
|---|---|---|---|---|
| `AgyHookUxPolish.test.ts` (파일 전체 · 148개 테스트) | `4.13s (tests 3.28s)` · `3.53s (2.95s)` · `3.52s (3.02s)` | 벽시계 **`3.53s`** / `tests 3.02s` | **46회** | §1 셸 프로브 1 + §4 `human-gates` 5 + **§5 `thinking-gate` 39** + §6 `session-check` 1 |
| `GeminiThinkingContextGuard.test.ts` (참고 · 51개 테스트) | `2.20s (1.69s)` · `2.55s (1.77s)` · `2.46s (1.96s)` | 벽시계 `2.46s` / `tests 1.77s` | 35회 | 이미 3초 경고선 미만, 전용 E2E 스위트로 유지 (`F183b-3` 범위 밖) |

아울러 선행 설계 리뷰(`F183b-1` I1), 이번 착수 전 실측, 1차 GPT 설계 리뷰(C1 · I1~I5)에서 반드시 함께 해결해야 할 핵심 안정성·보안 결함이 확인됐다.

1. **출력 완료 → 캐시 커밋 순서 보존 (`F183b-1` I1 · 이번 리뷰 I1):** `evaluatePreInvocation` 내부에서 캐시를 먼저 기록하면 표준 출력이 파이프 끊김(`EPIPE`)이나 부분 기록 오류로 실패했을 때 사용자에게 출력되지 않은 배너가 캐시에 이미 출력된 것으로 기록되어 이후에도 영영 억제된다. 평가는 응답(`output`)과 보류된 캐시 변경(`pendingCache`)만 돌려주고, 호출부가 UTF-8 전체 바이트 출력 완료를 보장한 뒤에만 보류된 캐시를 기록해야 한다.
2. **`writeCache`의 `crypto.randomBytes(4)` 예외 노출과 임시 파일 소유권 (`F183b-1` I1 · 이번 리뷰 I2):** 현행 `writeCache`는 `crypto.randomBytes(4)`를 `try` 바깥에서 호출하고 `writeFileSync`의 기본 덮어쓰기를 쓴다. 난수 생성·`mkdirSync` 실패·배타적 파일 생성 충돌 시 생성하지 않은 경로를 `unlinkSync`하지 않도록 `openSync(tmpPath, 'wx', 0o600)` 배타 생성으로 직접 만든 임시 파일만 소유권을 추적해 정리해야 한다.
3. **구형 `isDirectExecution()`의 fail-open 보안 결함 실측 확인 (C1 · C2):** 현행 `thinking-gate-agy.mjs`는 `F183b-2` 이전의 구형 `isDirectExecution()`을 그대로 쓰고 있다. 실제 Node.js v22.17.0에서 `node -p -- .agents/hooks/thinking-gate-agy.mjs --event=PreToolUse`에 깨진 표준 입력(`'{broken'`)을 넣어 실행한 결과 `status: 0, stdout: ''`로 **무음 허용(fail-open)**이 재현됐다. 또한 `realpathSync.native`가 `EPERM`이나 링크 삭제 `ENOENT`로 실패하면 `catch { return false }`로 빠져 동일하게 무음 허용된다(1단 비교는 `path.resolve`로 명시적 정규화해 `F183b-2`와 일관되게 맞춘다).
4. **타 훅 호출자의 기존 가드 잔여 위험 분리 (이번 리뷰 C1):** `thinking-gate-agy.mjs`는 `human-gates-agy.mjs`와 `session-check-agy.mjs`에서 import된다. 이 중 `session-check-agy.mjs`는 `F183b-2`에서 3단 가드를 갖췄지만 `human-gates-agy.mjs`(및 `.claude/hooks/gate-scripts.mjs`)는 아직 구형 `isDirectExecution()`을 사용한다. 이번 슬라이스는 `thinking-gate-agy.mjs` 자체의 fail-closed와 알려진 타 훅 엔트리에 대한 교차 오염 방지 우선순위를 보장하는 범위로 한정하고, 나머지 2개 훅의 3단 가드 통일은 별도 보안 후속 항목(`F184`)으로 확정 분리한다.

### 1.2 성공 기준

1. **평가·캐시 분리, UTF-8 전체 출력 완료, 임시 파일 소유권 보장 (I1 · I2):**
   - `thinking-gate-agy.mjs`에서 `resolveCachePath(conversationId, tmpDir)` · `readCache(cachePath, io)` · `writeCache(cachePath, state, io)` · `writeAllStdout(text, writeSyncFn)` · `resolveEffectiveEvent(argv, payload)` · `evaluatePreToolUse(payload)` · `evaluatePreInvocation(payload, deps)` · `commitPreInvocation(evaluation, io)` · `resolveCliEvent(argv)`를 분리해 export한다.
   - `evaluatePreInvocation(payload, deps)`는 어떤 파일 쓰기도 하지 않고 `{ output, pendingCache }`만 반환한다(평가 직후·커밋 이전 실제 캐시 파일 불변 보장). `thinkingVerdict.status === 'block'`이면 `readCache`와 `extractLatestTranscriptTokens`를 0회 호출하고 `pendingCache: null`을 반환한다.
   - `writeAllStdout(text, writeSyncFn)`는 UTF-8 버퍼의 전체 바이트가 기록될 때까지 반복 `writeSync`하고, 0바이트 이하 반환이나 `EPIPE` 오류 시 즉시 예외를 던진다.
   - `commitPreInvocation(evaluation, io)`는 `output !== null`일 때 `writeStdout`(기본값 `writeAllStdout`)을 `try/catch`로 감싸지 않고 먼저 실행한 뒤에만 `pendingCache !== null`일 때 `writeCache`를 호출한다. 출력 실패 시 캐시 파일이 미생성 상태이든 기존 캐시가 존재하는 상태이든 원본이 그대로 보존된다.
   - `output === null`이면서 `pendingCache !== null`(무출력 하락 커밋 `35 → 0`, `unrestricted` 리셋, 컨텍스트 경보 없는 구버전 캐시 초기화)이면 `writeStdout` 0회, `writeCache` 1회를 수행한다.
   - `writeCache(cachePath, state, io)`는 `randomBytes(4)`를 `try` 안으로 이동하고 `openSync(tmpPath, 'wx', 0o600)` 배타 생성 성공 직후에만 `createdTmpPath`를 기록한다. `writeFdSync` 실패 시 `finally`에서 `closeSync(fd)`를 마친 뒤 `unlinkSync(createdTmpPath)`로 정리하고, `randomBytes`·`mkdirSync`·`openSync` `EEXIST` 실패에서는 `unlinkSync`를 0회 호출한다. `renameSync` 실패 시 기존 캐시 파일 내용은 그대로 보존된다.
   - `resolveCachePath(conversationId, tmpDir)`는 `tmpDir === undefined`일 때만 `os.tmpdir()`을 사용하고, 명시적으로 전달된 `tmpDir`이 비문자열·공백·상대 경로(`!path.isAbsolute(tmpDir)`)이면 실제 장비 임시 폴더를 오염시키지 않도록 `null`을 반환한다.
2. **비신뢰 페이로드 격리 및 오류 처리 경계 명확화 (I4):**
   - `evaluatePreInvocation(payload, deps)`는 진입부에서 `deps`를 1회 확정하고 `payload` 안의 동명 필드는 일절 참조하지 않는다.
   - 오류 처리 정책을 핵심 평가와 보조 기능으로 명확히 분리한다:
     - **보조 기능 (`readCache` · `extractLatestTranscriptTokens`):** `readCache`는 일반 `Error`가 아닌 값(`null` · 문자열 등)이 던져져도 안전하게 `code`를 검사해 `{ cache: empty, needsResetCommit: true }`로 복구한다. `evaluatePreInvocation`은 주입된 `readCache` 예외 시 빈 캐시+리셋 예약으로, 주입된 `extractLatestTranscriptTokens` 예외 시 `tokenInfo = null`로 안전 강등한다.
     - **핵심 평가 (`readPhaseState`):** 프로덕션 `readPhaseState`는 자체 `try/catch`로 `{ kind: 'error', reason }`을 반환하며, 주입된 `readPhaseState`가 예기치 않게 예외를 던지면 `evaluatePreInvocation`은 삼키지 않고 전파한다. `main()` 최상단 `try/catch`는 `PreToolUse` → `force_ask`, `PreInvocation` → `terminate`로 최종 fail-closed 처리한다.
   - **호환성 유지 결정:** `evaluatePreToolUse(payload)`는 최상위가 비객체·`null`·배열일 때 기존과 동일하게 `force_ask`를 반환하고, 유효 객체 내부의 `toolCall.args.CommandLine` 누락·비문자열은 빈 명령으로 간주해 통과(`null`)하는 기존 `run_command` 훅 계약을 유지한다. `resolveRoot()`는 `workspacePaths[0] → cwd → scriptDir/../..` 기존 폴백 계약을 유지하되 신뢰 범위를 확대하지 않는다.
   - **이벤트 우선순위:** `resolveEffectiveEvent(argv, payload)`는 신뢰된 CLI 인자(`--event=PreToolUse` · `--event=PreInvocation`)를 비신뢰 `payload.hookEventName`보다 항상 우선한다.
3. **3단 실행 모드 가드와 타 훅 교차 오염 방지 우선순위 (C1 · M3):**
   - `thinking-gate-agy.mjs`에 `F183b-2`와 동일한 `hasCodeEvaluationArg(execArgv)`와 3단 폴백 fail-closed `resolveExecutionMode(metaUrl, deps)`를 도입한다.
   - `dispatchExecutionMode(mode, handlers)`는 `argv` · `hookFile` · `platform`을 선택 주입받아 전역 `process.argv` 변경 없이 테스트 가능하며, `'indeterminate'` 시 다음 우선순위로 동작한다.
     1. **알려진 타 훅 엔트리 최우선 양보:** `path.basename(entryFile)`이 `KNOWN_IMPORTER_HOOK_BASENAMES`(`human-gates-agy.mjs` · `session-check-agy.mjs`, Windows 대소문자 무시)에 해당하면 `--event` 인자 유무와 무관하게 무조건 호출자 엔트리로 양보한다.
     2. **명시적 CLI 이벤트 차단:** `resolveCliEvent(argv)`가 `'PreToolUse'`이면 `onIndeterminatePreToolUse`(`deny`), `'PreInvocation'`이면 `onIndeterminatePreInvocation`(`terminate`)를 호출한다.
     3. **동일 파일명 직접 실행 차단:** `--event`가 없을 때 `entryBase`가 `hookBase`(`thinking-gate-agy.mjs`, Windows 대소문자 무시)와 일치하면 `onIndeterminatePreInvocation`(`terminate`)를 호출하고, 그 외 알 수 없는 호출자 엔트리는 양보한다.
   - **보안 보장 범위 명시 (C1):** 이번 슬라이스의 실행 모드 가드 fail-closed 보장은 `thinking-gate-agy.mjs` 자체와 현재 `.agents/hooks.json` 호출 계약에 한정한다. `human-gates-agy.mjs`와 `.claude/hooks/gate-scripts.mjs`의 구형 `isDirectExecution()` 보강은 별도 보안 후속(`F184`)으로 확정해 `pr-ready`에서 `backlog-implement.md`에 등재한다.
4. **`WfSandbox.ts` 실제 쓰기·읽기 경로 검증 및 `AgyHookUxPolish.test.ts` §5 정리 (I3 · I5):**
   - `WfSandbox.ts`의 `prepareAgyThinkingGateInvocation`은 `repo` · `execCwd`뿐 아니라 실제 쓰기 대상인 `tmp-thinking-guard`와 하위 `monster-agy-thinking-guard`, `opts.transcriptPath`, 격리 가짜 홈(`home-thinking-guard`)까지 모두 `assertPathWithinSandbox`로 검증한다(`rawStdin`은 파싱 실패·악성 JSON 시험용으로 의도적으로 열린 별도 신뢰 경계로 구분한다).
   - `AgyHookUxPolish.test.ts` §5의 39회 `thinking-gate-agy` 자식 프로세스 기동을 **7회**로 축소(**-32회, -82.1%**)하고, `PR승인` `invocationNum=1` 거짓 초록 해소·`unrestricted` 및 무컨텍스트 구버전 캐시 무출력 초기화·평가 직후 파일 불변·대표 CLI/링크 스모크의 실제 업무 판정 사유 단언을 모두 반영한다.
   - `AgyHookUxPolish.test.ts` 실행 시간 중앙값을 3초 경고선 미만으로 낮추고, 구현 전후 3회 반복 측정 결과를 이 문서 §7에 기록한다.
5. **전체 검사 통과:** `tsconfig.tests.json`(`thinking-gate-agy.mjs` `@ts-check` 포함, `as any`·억제 주석 없음) · `biome` · 전체 `vitest`(66개 파일) · `DocsReferences.test.ts` · `pnpm wf check-links`가 모두 통과한다.

### 1.3 범위 밖 (비목표)

- `thinking-gate-agy.mjs` 프로덕션 파일 분할(`F183b-1` M4에서 `F183c`에서도 제외 확정).
- `.agents/hooks/human-gates-agy.mjs` 및 `.claude/hooks/gate-scripts.mjs`의 구형 `isDirectExecution()` 교체(별도 보안 후속 `F184`로 확정 분리).
- `tests/workflow/GeminiThinkingContextGuard.test.ts` · `tests/workflow/WfAgyHookPrPolishA.test.ts` 수정 (`GeminiThinkingContextGuard`는 2.46초로 3초 미만이며 전용 E2E 스위트로 유지하고, `AgyHookUxPolish`에서 중복 스모크만 제거한다).
- `tests/workflow/AgyHookUxPolish.test.ts` §1~§4, §6~§7 수정 (§6의 `session-check-agy` 악성 입력 정화 실프로세스 스모크 1회와 §7 산문 grep은 유지, §7 산문 grep 개별 판정과 800줄 초과 파일 분할은 `F183c` 담당).
- 동시 실행되는 서로 다른 훅 프로세스 간 캐시 갱신 유실(lost update) 방지용 파일 락 도입(원자적 치환은 단일 쓰기의 부분 기록·손상만 막으며, 동시 평가 간 최종 커밋 승리 모델을 유지한다).
- 전체 `vitest` 15초 경고선 최종 판정 및 `F130` 보류 해제 여부 결정 (`F183c` 담당).

---

## 2. 대안 비교 및 핵심 설계 결정

### 2.1 `evaluatePreInvocation` 캐시 커밋 방식 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. `evaluatePreInvocation`은 `{ output, pendingCache }`만 반환하고, 별도 `commitPreInvocation(evaluation, io)`가 `writeAllStdout → writeCache` 순서로 커밋** | 평가는 파일 쓰기 없는 순수+읽기 단계로 완전히 격리되고, 부분 기록·`EPIPE` 출력 실패 시 기존·신규 캐시 파일 불변·무출력 하락 커밋·호출 순서를 단위 테스트로 100% 직접 증명 가능 | 호출부가 `evaluatePreInvocation` 뒤 `commitPreInvocation`을 한 번 더 불러야 함 | **채택** |
| **B. `evaluatePreInvocation` 내부에서 `writeCache`를 직접 호출하고 `output`만 반환** | 반환값이 단순함 | `stdout` 출력보다 캐시 쓰기가 먼저 일어나 출력 실패 시 미출력 배너가 캐시에 저장되는 회귀 발생(`F183b-1` I1 지적) | 기각 |
| **C. `evaluatePreInvocation`에 `writeStdout` 콜백까지 주입해 평가와 출력을 한 함수에 묶음** | 호출부가 1줄로 줄어듦 | 평가 직후·커밋 이전 파일 불변과 출력 실패 경계를 독립적으로 검증하기 어렵고, 단일 함수가 계산·I/O·출력 책임을 동시에 떠안음 | 기각 |

### 2.2 `thinking-gate-agy.mjs`의 `'indeterminate'` 교차 오염 방지 설계 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. `resolveExecutionMode`는 3상태 계약을 `F183b-2`와 동일하게 유지하고, `dispatchExecutionMode`가 `'indeterminate'` 시 ① 알려진 타 훅 엔트리(`human-gates-agy.mjs`·`session-check-agy.mjs`) 최우선 양보 → ② `--event` CLI 인자 차단 → ③ 동일 파일명 차단 순으로 분기** | 세 훅의 `resolveExecutionMode` 계약이 완전히 일관되고, 알려진 타 훅에 `--event` 인자가 섞여도 교차 오염이 없으며, 프로덕션 `hooks.json` 호출은 링크 파일명과 무관하게 100% fail-closed | `human-gates-agy.mjs` 자체의 구형 `isDirectExecution()` 잔여 결함은 별도 보안 후속(`F184`)으로 해소해야 함 | **채택** |
| **B. 이번 슬라이스에 `human-gates-agy.mjs`와 `.claude/hooks/gate-scripts.mjs` 가드 교체까지 통합** | 모든 훅의 가드 통일이 한 번에 끝남 | 핵심 변경 파일이 5~6개·변경량 600줄 이상으로 커지고 이미 완료된 `F183b-1` 훅·Claude 훅까지 섞여 단일 관심사·작은 PR 원칙 훼손 | 기각 (`F184` 분리) |
| **C. `--event` 인자를 알려진 타 훅 파일명보다 먼저 검사** | 분기가 3줄 짧음 | 타 훅 엔트리에 우연히 `--event=...` 인자가 있을 때 잘못된 이벤트 스키마를 출력하고 종료할 위험(이번 리뷰 C1 지적) | 기각 |
| **D. 기존 `isDirectExecution()`을 그대로 유지** | 변경량이 줄어듦 | 실측 확인된 `node -p --` 무음 허용(C1)과 `realpathSync.native` `EPERM`/링크 삭제 `ENOENT` 무음 허용(C2) 보안 결함이 프로덕션 훅에 잔존 | 기각 |

### 2.3 보안·신뢰 경계 및 불변식 6가지

1. **UTF-8 전체 바이트 출력 완료 → 보류된 캐시 커밋 불변식 (`F183b-1` I1 · 이번 리뷰 I1):**
   - `writeAllStdout(text, writeSyncFn)`는 `Buffer.from(text, 'utf8')`의 전체 바이트가 기록될 때까지 반복 `writeSync`하며, 0바이트 이하 반환이나 `EPIPE` 예외 시 즉시 오류를 던진다.
   - `commitPreInvocation(evaluation, io)`는 `writeStdout`을 `try/catch`로 감싸지 않고 먼저 완료한 뒤에만 `persistCache`를 호출한다. 출력 실패 시 신규 캐시 미생성은 물론 기존 캐시 파일도 1바이트도 변경되지 않는다.
2. **배타적 임시 파일 소유권과 원자적 치환의 범위 (`F183b-1` I1 · 이번 리뷰 I2):**
   - `writeCache(cachePath, state, io)`는 `openSync(tmpPath, 'wx', 0o600)` 배타 생성이 성공한 직후에만 `createdTmpPath = tmpPath`를 기록하고, `try { writeFdSync(fd, ...); } finally { closeSync(fd); }`로 Windows 파일 핸들 잠금을 해제한 뒤 `renameSync(tmpPath, cachePath)`를 수행한다.
   - `randomBytes` · `mkdirSync` · `openSync` `EEXIST` 실패에서는 `createdTmpPath === null`이므로 `unlinkSync`를 호출하지 않는다. `writeFdSync` 또는 `renameSync` 실패에서만 직접 생성한 `createdTmpPath`를 정리하며, `renameSync` 실패 시 기존 캐시 파일 내용은 그대로 유지된다.
   - 원자적 치환은 단일 파일 쓰기의 부분 기록·손상만 막으며, 동시 실행되는 두 프로세스 간 갱신 유실(lost update) 방지와는 별개다(최종 커밋 승리).
3. **`pendingCache` 타입 불변식과 절대 경로 `tmpDir` 격리 (I3):**
   - `evaluatePreInvocation`은 `cacheDirty && cachePath !== null`일 때만 `pendingCache: { cachePath, state: nextCache }`를 만들고, 그 외에는 `pendingCache: null`을 반환한다.
   - `resolveCachePath(conversationId, tmpDir)`는 `tmpDir === undefined`일 때만 `os.tmpdir()`을 사용하고, 명시적 `tmpDir`이 비문자열·공백·상대 경로(`!path.isAbsolute(tmpDir)`)이면 `null`을 반환한다.
4. **비신뢰 페이로드 격리·예외 정책 분리·이벤트 우선순위 (I4):**
   - `evaluatePreInvocation`은 `payload` 내부의 DI 동명 필드를 무시하고, 차단(`block`) 시 `readCache`와 `extractLatestTranscriptTokens`를 0회 호출한다.
   - `readCache`는 비-`Error` 예외(`null`·문자열 등)에서도 안전하게 `needsResetCommit: true`로 복구하며, `evaluatePreInvocation`은 보조 기능(`readCache`·`extractLatestTranscriptTokens`)의 예외는 안전 강등하고 핵심 평가(`readPhaseState`)의 예외는 전파한다(`main()` 최상단 `try/catch`가 최종 fail-closed 처리).
   - `resolveEffectiveEvent(argv, payload)`는 CLI `--event` 인자를 `payload.hookEventName`보다 항상 우선한다.
5. **실행 모드 3단 폴백과 알려진 타 훅 우선 양보 (C1 · M3):**
   - `hasCodeEvaluationArg`와 `resolveExecutionMode`는 `F183b-2`의 Node.js v22.17.0 실측 계약을 그대로 적용하고 `pathApi.resolve`로 1단 논리 비교를 정규화한다.
   - `dispatchExecutionMode`는 `'indeterminate'` 시 알려진 타 훅 엔트리(`human-gates-agy.mjs` · `session-check-agy.mjs`)를 `--event` 인자보다 우선 양보해 교차 오염을 차단한다.
6. **테스트 샌드박스 전 경로 검증과 `rawStdin` 경계 구분 (I3):**
   - `WfSandbox.ts`의 `prepareAgyThinkingGateInvocation`은 `repo` · `execCwd` · `tmp-thinking-guard` · 하위 `monster-agy-thinking-guard` · `home-thinking-guard` · `opts.transcriptPath` 전부에 `assertPathWithinSandbox`를 적용해 링크·끊어진 링크·`..` 이탈을 실행 전 차단한다.
   - `opts.rawStdin`은 파싱 실패·악성 JSON 시험용으로 의도적으로 열린 별도 테스트 경계로 구분한다.

---

## 3. 상세 구현 설계

### 3.1 `.agents/hooks/thinking-gate-agy.mjs` — 평가·캐시 분리 및 실행 모드 가드 강화

> **쉬운 풀이:** 생각 레벨·컨텍스트 감시 훅의 판단 로직을 표준 출력·캐시 파일 쓰기·프로세스 종료에서 떼어내, UTF-8 전체 배너 출력이 끝난 뒤에만 배타적으로 만든 임시 파일로 캐시를 안전하게 교체하고, `-p --`·링크 실행 경로 우회와 타 훅 교차 오염까지 함께 막는다.

대상 파일: [`.agents/hooks/thinking-gate-agy.mjs`](../../../.agents/hooks/thinking-gate-agy.mjs) (현재 1,211줄 → 약 1,355줄, `CSO_PATHS` 대상)

- **JSDoc 타입 정의 추가 (`// @ts-check` + `tsconfig.tests.json` `strict: true` 통과):**
  - `ExecutionMode`: `'direct' | 'imported' | 'indeterminate'`
  - `ExecutionModeDeps`: `{ argv?: readonly string[]; execArgv?: readonly string[]; pathApi?: typeof path; hookFile?: string; realpathNative?: (p: string) => string; realpath?: (p: string) => string }`
  - `DispatchExecutionHandlers`: `{ argv?: readonly string[]; hookFile?: string; platform?: NodeJS.Platform; runMain: () => Promise<void> | void; onIndeterminatePreToolUse: (reason: string) => unknown; onIndeterminatePreInvocation: (userMessage: string) => unknown }`
  - `ReadCacheIo`: `{ readFileSync?: (p: string, enc: BufferEncoding) => string }`
  - `WriteCacheIo`: `{ randomBytes?: (size: number) => Buffer; mkdirSync?: (p: string, opts: { recursive: true; mode: number }) => unknown; openSync?: (p: string, flags: string, mode: number) => number; writeFdSync?: (fd: number, data: string) => void; closeSync?: (fd: number) => void; renameSync?: (oldPath: string, newPath: string) => void; unlinkSync?: (p: string) => void }`
  - `PreToolDecision`: `{ decision: 'deny' | 'force_ask'; reason: string }`
  - `PendingCacheWrite`: `{ cachePath: string; state: GuardCache }`
  - `PreInvocationBlockOutput`: `{ injectSteps: [{ errorMessage: { userMessage: string } }]; terminationBehavior: 'terminate' }`
  - `PreInvocationBannerOutput`: `{ injectSteps: [{ systemMessage: { systemMessage: string } }] }`
  - `PreInvocationOutput`: `PreInvocationBlockOutput | PreInvocationBannerOutput`
  - `PreInvocationEvaluation`: `{ output: PreInvocationOutput | null; pendingCache: PendingCacheWrite | null }`
  - `PreInvocationDeps`: `{ tmpDir?: string; readPhaseState?: (root: string) => PhaseState; extractLatestTranscriptTokens?: typeof extractLatestTranscriptTokens; readCache?: (cachePath: string | null) => { cache: GuardCache; needsResetCommit: boolean } }`
  - `CommitPreInvocationIo`: `{ writeStdout?: (text: string) => void; writeCache?: (cachePath: string | null, state: GuardCache) => void }`
- **신규·변경 export 12종:**
  1. `export function resolveCachePath(conversationId, tmpDir)`: `conversationId`가 비문자열·공백이면 `null`. `tmpDir === undefined`이면 `os.tmpdir()`, 명시적 `tmpDir`이 비문자열·공백·상대 경로(`!path.isAbsolute(tmpDir)`)이면 `null`. SHA-256 24자리 hex 파일명으로 `path.join(baseDir, CACHE_DIR_NAME, \`${hash}.json\`)` 반환.
  2. `export function readCache(cachePath, io = {})`: `io.readFileSync` 화살표 래퍼 DI 지원, `err`가 `null`·비객체여도 안전한 `code` 판별 후 `ENOENT` 외 모든 오류에 `needsResetCommit: true` 반환.
  3. `export function writeCache(cachePath, state, io = {})`: `cachePath === null` 조기 반환, `randomBytes(4)`를 `try` 안으로 이동, `openSync(tmpPath, 'wx', 0o600)` 배타 생성 직후에만 `createdTmpPath = tmpPath` 기록, `try { writeFdSync(fd, JSON.stringify(state)); } finally { closeSync(fd); }` 후 `renameSync(tmpPath, cachePath)`. 예외 시 `createdTmpPath !== null`일 때만 `unlinkSync(createdTmpPath)`로 정리하고 정리 실패는 삼킨다.
  4. `export function writeAllStdout(text, writeSyncFn = ...)`: UTF-8 버퍼 전체 바이트 기록 완료까지 반복 `writeSync`, 0바이트 이하 반환 시 예외 발생.
  5. `export function resolveCliEvent(argv)`: 기존 함수를 export(`argv[2]`부터 검사).
  6. `export function resolveEffectiveEvent(argv, payload)`: 신뢰된 `resolveCliEvent(argv)` 우선, 없을 때만 `payload?.hookEventName === 'PreToolUse' ? 'PreToolUse' : 'PreInvocation'`.
  7. `export function evaluatePreToolUse(payload)`: 비객체·`null`·배열이면 기존 `force_ask` 반환, 유효 객체 내부의 `toolCall.args.CommandLine` 누락·비문자열은 기존 호환성 계약대로 빈 문자열 처리, `;;` 질문 턴 `deny` 우선 → `evaluateTransitionGuard` `deny` → 통과 `null`.
  8. `export function evaluatePreInvocation(payload, deps = {})`:
     - 비객체·`null`·배열 `payload`는 `{}`로 정규화하고 `payload`의 동명 DI 필드는 무시한다.
     - 진입부에서 `tmpDir` · `readPhase` · `extractTokens` · `loadCache`를 1회 확정한다.
     - `thinkingVerdict.status === 'block'`이면 `loadCache`·`extractTokens` 호출 없이 `{ output: blockOutput, pendingCache: null }`을 즉시 반환한다.
     - 보조 기능 `loadCache` 예외는 `{ cache: empty, needsResetCommit: true }`로, `extractTokens` 예외는 `null`로 안전 강등한다.
     - `pendingCache = cacheDirty && cachePath !== null ? { cachePath, state: nextCache } : null`을 조립해 `{ output, pendingCache }`를 반환한다(파일 쓰기 0회).
  9. `export function commitPreInvocation(evaluation, io = {})`: `output !== null`이면 `writeStdout`(기본값 `writeAllStdout`)을 `try/catch` 없이 먼저 실행하고, 완료 후에만 `pendingCache !== null`일 때 `persistCache(pendingCache.cachePath, pendingCache.state)`를 실행한다.
  10. `export function hasCodeEvaluationArg(execArgv)`: `F183b-2`와 동일한 Node.js v22 실측 기반 코드 평가 옵션 판별.
  11. `export function resolveExecutionMode(metaUrl = import.meta.url, deps = {})`: `F183b-2`와 동일한 3단(`pathApi.resolve`+`relative` → `realpathSync.native` → `realpathSync`) 판별 및 양쪽 실패 시 `'indeterminate'`.
  12. `export async function dispatchExecutionMode(mode, handlers)`: `'direct'` → `await handlers.runMain()`, `'indeterminate'` → §1.2 3항 우선순위(① 알려진 타 훅 엔트리 최우선 양보 → ② `--event` CLI 이벤트 차단 → ③ 동일 파일명 차단), `'imported'` → 무동작.
- **`main()` 및 진입부:**
  - `main()` 최상단을 `try { ... } catch`로 감싸 예기치 않은 내부 오류 시 `effectiveEvent === 'PreToolUse'`면 `force_ask`, 그 외(`PreInvocation`)면 `terminate`를 `writeAllStdout`로 출력하고 종료한다. 단, `commitPreInvocation`의 `writeAllStdout` 자체 실패는 캐시 커밋 전에 중단된다.
  - 최하단: `await dispatchExecutionMode(resolveExecutionMode(), { runMain: main, onIndeterminatePreToolUse, onIndeterminatePreInvocation });` (`writeAllStdout` 사용).

### 3.2 `tests/workflow/helpers/WfSandbox.ts` — 전 경로 경계 검증 및 `runLinkedAgyHook` 확장

> **쉬운 풀이:** 테스트 도우미에서 `thinking-gate-agy` 실행 준비 과정을 분리해 작업 폴더뿐 아니라 실제 캐시·트랜스크립트·가짜 홈 경로까지 링크 이탈 여부를 전부 검사하고, 디렉터리 링크와 `-p --`·`-e`·`-p` 조합으로 `thinking-gate-agy`의 직접 실행·모듈 import 계약을 실프로세스로 검증할 수 있게 확장한다.

대상 파일: [`tests/workflow/helpers/WfSandbox.ts`](../../../tests/workflow/helpers/WfSandbox.ts) (현재 1,318줄 → 약 1,365줄, `CSO_PATHS` 대상)

- **`prepareAgyThinkingGateInvocation(repo, opts = {})` 추출:**
  - `sandboxRootOf(repo)` 및 `assertPathWithinSandbox(sandbox, repo)` 검증.
  - `execCwd`(`opts.execCwd ?? repo`): `assertPathWithinSandbox` 적용(미생성 시 생성 후 재검증).
  - `tmp-thinking-guard`와 하위 `monster-agy-thinking-guard`: `tmp-thinking-guard`에 `assertPathWithinSandbox` 적용(미생성 시 생성 후 재검증) + 하위 `monster-agy-thinking-guard` 경로도 사전 `assertPathWithinSandbox` 검증(외부 링크·끊어진 링크 차단).
  - `home-thinking-guard`: 샌드박스 내 격리 가짜 홈 경로를 생성·검증해 `HOME`/`USERPROFILE`에 주입한다.
  - `opts.transcriptPath !== undefined`: `assertPathWithinSandbox(sandbox, opts.transcriptPath)`로 샌드박스 소속 검증.
  - `opts.rawStdin`: 파싱 실패·악성 JSON 시험용으로 의도적으로 열린 별도 테스트 경계임을 JSDoc에 명시.
  - 기존 `runAgyThinkingGateHook`은 이 도우미를 호출하고 `if (r.error) throw r.error;`를 추가해 기존 시그니처와 반환값(`RunResult & { tmpDir: string }`)을 그대로 보존한다.
- **`runLinkedAgyHook` 확장:**
  - `LinkedAgyHookName`에 `'thinking-gate-agy'` 추가, `LINKED_AGY_HOOK_PATHS` `Map`에 항목 추가, `LinkedAgyHookOptions`에 `thinking?: AgyThinkingGateOptions` 추가.
  - `'direct'` 모드에서 `hookName === 'thinking-gate-agy'`일 때 `prepareAgyThinkingGateInvocation(repo, opts.thinking ?? {})` 호출 후 `[...prefixArgs, entry, ...inv.eventArgs]`로 `spawnSync(..., { timeout: 15_000 })` 실행.
  - `'import-eval'`·`'import-print'` 모드에 격리된 임시 디렉터리(`import-tmp-*`)를 추가 생성해 `envWithIsolatedTmp`로 `TMP`/`TEMP`/`TMPDIR`까지 격리한다.

### 3.3 `tests/workflow/AgyHookUxPolish.test.ts` §5 전환 및 I1~I5 · C1 · C2 검증 보강

> **쉬운 풀이:** `AgyHookUxPolish.test.ts` §5에서 39번 띄우던 자식 프로세스를 평가·커밋 함수 직접 호출로 옮겨 실행 시간을 절반 이하로 줄이면서도, `PR승인` 1호출 거짓 초록 해소·출력 실패 시 기존 캐시 보존·임시 파일 배타 생성·`-p --` 링크 직접 실행의 실제 업무 차단 사유 확인까지 회귀 검증을 더 촘촘하게 만든다.

대상 파일: [`tests/workflow/AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts) (§5: 프로세스 기동 **39회 → 7회**, 파일 전체 **46회 → 14회**)

- **§1~§4, §6~§7:** 변경 없음.
- **§5-1 ~ §5-5 기존 5개 시나리오 단위 전환 (`evaluatePreInvocation` · `commitPreInvocation` · `evaluatePreToolUse` + 샌드박스 내부 격리 `tmpDir` 실제 파일 캐시, 39회 → 0회):**
  - **§5-1 (`qa-setup` 최소 `high` · `approve-plan` 전이 가드):** `qa-setup` `medium` 차단(`pendingCache === null`) → `high` `[!TIP]`(`metadata`·`terminationBehavior` 부재) → `xhigh` `[!WARNING]`, `evaluatePreToolUse`의 `approve-plan` `medium` `deny`·`high` `null`·비객체/배열 `force_ask`·유효 객체 `CommandLine` 누락/비문자열 `null`(호환성 계약)·`;;` 질문 턴 `deny` 우선순위를 검증한다.
  - **§5-2 (`planning + High + 기획승인` 0·1 유예, 2·누락 차단, `qa-setup` 전이 후 `[!TIP]`):** 5단계 전수 단위 전환. `r0`·`r1Grace`의 `output === null`·`pendingCache === null`, 차단 시 `pendingCache === null`, 전이 후 `[!TIP]` + 캐시 기록 단언.
  - **§5-3 (`planning + XHigh + 기획승인` 배너 보류 → `qa-setup` 전이 후 `[!WARNING]`):** 2단계 전수 단위 전환.
  - **§5-4 (`done/missing + 기획시작`, `user-verification + 리워크/PR승인`, 4종 × `auto`/`undefined` 차단 문구 — I5 거짓 초록 해소):**
    - 기존 20건 실프로세스 단언을 전수 단위 전환(`pendingCache === null` 단언 포함)하고 기존 `evaluateThinkingGuard` 단위 검증(7b, 8) 유지.
    - **`PR승인` 거짓 초록 해소 (I5):** `invocationNum=0`은 `output === null`·`pendingCache === null`(보류), `invocationNum=1`은 `user-verification` 복귀 `[!TIP]` 출력(`terminationBehavior` 부재) + `pendingCache.state`가 `{ v: 2, phase: 'user-verification', effort: 'medium', contextBand: 0 }`임을 직접 단언, `invocationNum=2`(`pr-ready` 전이 후)는 `pr-ready` `[!TIP]` + `pendingCache.state.phase === 'pr-ready'` 단언!
  - **§5-5 (구버전 캐시 3필드 초기화, 승인 턴 컨텍스트 경보 독립 출력, 무출력 하락 커밋 `35→0→35`, 심각도순 정렬, `v: 2` 부분 손상 캐시 + I5 추가 3건):**
    - 사전 `probe` 프로세스 없이 샌드박스 내부 `tmpDir`에 구버전 캐시를 직접 기록해 6스텝 + 부분 손상 캐시를 실제 파일 캐시로 검증한다.
    - **평가 직후·커밋 이전 파일 불변 (I5):** `evaluatePreInvocation` 반환 직후 `commitPreInvocation` 전에는 실제 캐시 파일 내용이 전혀 바뀌지 않음을 직접 단언한다.
    - **무컨텍스트 구버전 캐시 무출력 초기화 (I5):** 구버전 캐시(`v` 없음)에서 배너 보류 + 트랜스크립트 부재 호출 시 `output === null`, `pendingCache.state`가 `{ v: 2, phase: null, effort: null, contextBand: 0 }`, 커밋 시 `writeStdout` 0회 + 실제 파일이 `v: 2`로 초기화됨을 단언한다.
    - **`unrestricted` 진입 시 기존 `phase`·`effort` 무출력 초기화 (I5):** `planning`+`xhigh` 캐시가 기록된 뒤 상태 파일을 삭제해 호출하면 `output === null`, `pendingCache.state`가 `{ v: 2, phase: null, effort: null, contextBand: 0 }`이고 커밋 후 실제 파일에 반영됨을 단언한다.
    - `rRemind`(35% 새 턴 재알림)의 `output !== null`·`pendingCache === null`과 `rDrop`(35→0 하락)의 `output === null`·`pendingCache !== null`을 직접 단언한다.
- **§5-6 신규 단위 검증 — UTF-8 출력 완료 · 임시 파일 소유권 · 예외 정책 · 비신뢰 경계 (I1~I4, 프로세스 0회):**
  1. `writeAllStdout`: 한글 멀티바이트 포함 문자열의 분할 쓰기(부분 바이트 반환) 완료 검증 + 0바이트 반환 시 예외 발생 검증(I1).
  2. `commitPreInvocation` 호출 순서 및 실패 보존(I1):
     - 정상: 스파이 호출 순서 `['stdout', 'cache']` 정확 단언.
     - 신규 캐시 `EPIPE`/0바이트 실패: `writeCache` 0회 + 캐시 파일 미생성 + 다음 정상 호출 재출력 단언.
     - **기존 캐시 존재 상태 `EPIPE` 실패:** 기존 `v: 2` 캐시가 있는 상태에서 단계 전환 후 `writeStdout`이 `EPIPE`를 던지면 `writeCache` 0회 + **기존 캐시 파일 원본이 1바이트도 바뀌지 않고 유지**됨을 실제 파일로 검증하고, 다음 정상 호출에서 새 배너 정상 출력 확인.
     - 무출력 커밋(`output === null, pendingCache !== null`): `writeStdout` 0회 + `writeCache` 1회 단언.
  3. `resolveCachePath` 격리(I3): `conversationId` 누락 `null`, `tmpDir` 빈 문자열/공백/상대 경로(`'./rel-tmp'`, `'../escape'`) `null`, 경로 순회 문자열 해시 격리 확인.
  4. `writeCache` 배타 생성·소유권·원본 보존(I2):
     - `cachePath === null` 시 `randomBytes` 0회.
     - `randomBytes` 실패 · `mkdirSync` 실패 · `openSync` `EEXIST` 충돌(기존 임시 파일 존재) 시 예외 비전파 + `unlinkSync` **0회** + 기존 임시 파일 보존.
     - `writeFdSync` 실패 시 `closeSync` 1회 + `unlinkSync(createdTmpPath)` 1회 + 예외 비전파.
     - `renameSync` 실패 시 `unlinkSync(createdTmpPath)` 1회 + **기존 캐시 파일 원본 내용 실제 파일로 보존** 확인.
     - `unlinkSync` 실패(정리 실패) 시 예외 비전파 확인.
  5. `readCache` 및 `evaluatePreInvocation` 오류·비신뢰 경계(I4):
     - `readCache`: 비-`ENOENT`(`EACCES`) 및 비-`Error` 값(`throw null`, `throw 'boom'`)에서도 예외 없이 `needsResetCommit: true` 반환.
     - `evaluatePreInvocation`: 차단(`block`) 시 `readCache`·`extractLatestTranscriptTokens` **0회** 호출; 주입된 `readCache` 예외 시 빈 캐시+리셋 예약 강등; 주입된 `extractLatestTranscriptTokens` 예외 시 `tokenInfo = null` 강등(생각 배너 유지); 주입된 `readPhaseState` 예외는 삼키지 않고 전파.
     - 비신뢰 `payload` 동명 DI 필드 무시, `workspacePaths[0]` vs `cwd` 우선순위, 둘 다 부재 시 `REPO_ROOT` 폴백(`readPhaseState` 스파이로 부작용 없이 확인), `resolveEffectiveEvent`의 CLI 인자 vs `payload.hookEventName` 충돌 시 CLI 우선 확인.
  6. `WfSandbox` 경로 경계 회귀 검증(I3, 프로세스 0회):
     - `runAgyThinkingGateHook`에 외부 `execCwd`, 샌드박스 밖 `transcriptPath`, `tmp-thinking-guard` 또는 하위 `monster-agy-thinking-guard`가 외부 링크/끊어진 링크인 경우 모두 실행 전 예외 발생 확인.
- **§5-7 신규 C1 · C2 실행 모드 가드 단위 및 대표 실프로세스 스모크 (총 7회):**
  - **단위(`resolveCliEvent` · `hasCodeEvaluationArg` · `resolveExecutionMode` · `dispatchExecutionMode`):**
    - `resolveCliEvent`: 실제 Node `argv` 형태(`['node', 'thinking-gate-agy.mjs', '--event=PreToolUse']`, `['node', 'thinking-gate-agy.mjs', '--event', 'PreInvocation']` 등, M2) 전수 검증.
    - `hasCodeEvaluationArg`: `-e`/`--eval`/`--eval=1`/`-pe`/`-p "1"`/`--print "1"`/`--print=1 "1"` → `true`, `-p --`/`--print --`/`--print=1 --`/`-p --no-warnings`/`-- -e` → `false`.
    - `resolveExecutionMode`: `argv[1]` 부재/`'-'`/`hasCodeEvaluationArg` → `'imported'`; 논리 경로 일치(`path.resolve` 정규화) → `'direct'`; 2단 `realpathNative` 일치/불일치; 2단 `EPERM` → 3단 `realpath` 폴백 일치/불일치; 2·3단 모두 실패(`EPERM` · `ENOENT` · `ENOTDIR` · 혼합 · `metaUrl` 오류) → `'indeterminate'`.
    - `dispatchExecutionMode`: `argv` · `hookFile` · `platform` 명시 주입(M3)으로 `'direct'` → `runMain` 1회, `'imported'` → 0회, `'indeterminate'`에서 ① 알려진 타 훅 파일명(`human-gates-agy.mjs` · `session-check-agy.mjs`) + `--event=PreToolUse` 혼합 시에도 최우선 양보(0회, C1), ② `--event=PreToolUse` → `onIndeterminatePreToolUse` 1회, ③ `--event=PreInvocation` → `onIndeterminatePreInvocation` 1회, ④ `--event` 없음 + 동일 파일명(`thinking-gate-agy.mjs`, Windows 대소문자 무시 포함) → `onIndeterminatePreInvocation` 1회, ⑤ `--event` 없음 + 미등록 타 파일명 → 0회 검증.
  - **대표 실프로세스 E2E 스모크 (`runAgyThinkingGateHook` 2회 + `runLinkedAgyHook` 5회 = 7회, I5 전수 엄격 단언):**
    - 7회 모두 `status === 0`, `stderr === ''`를 직접 단언한다.
    1. `runAgyThinkingGateHook` (`.agents/` `execCwd`, `done` + `XHigh` + `기획시작` + 구버전 캐시 + 25% 트랜스크립트) → `<hook-banner>`·`[!NOTE]`·`[hook-action` 출력(`done` 미포함) + 캐시 `v: 2` 3필드 초기화(`{ v: 2, phase: null, effort: null, contextBand: 25 }`) 배선 확인.
    2. `runAgyThinkingGateHook` (`PreToolUse`, `.agents/` `execCwd`, `pnpm wf approve-plan`, `medium`) → `decision === 'deny'` 및 업무 판정 사유(`'qa-setup'`, `'high'`, `'gemini-4-neon-medium'`) 단언.
    3. `runLinkedAgyHook(repo, 'thinking-gate-agy', 'direct', { thinking: { hookEventName: 'PreInvocation', modelName: 'gemini-4-neon-medium' } })` → `terminationBehavior === 'terminate'` 및 실제 업무 판정 사유(`'planning 단계'`, `'최소 생각 레벨 미달'`, `'xhigh'`, 일반 `indeterminate` 문구 미포함) 단언.
    4. `runLinkedAgyHook(repo, 'thinking-gate-agy', 'direct', { directPrefix: 'short-print-dashdash', thinking: { hookEventName: 'PreToolUse', commandLine: 'pnpm wf approve-plan', modelName: 'gemini-4-neon-medium' } })` → `decision === 'deny'` 및 실제 업무 판정 사유(`'qa-setup'`, `'high'`, 일반 `indeterminate` 문구 미포함) 단언(C1).
    5. `runLinkedAgyHook(repo, 'thinking-gate-agy', 'direct', { directPrefix: 'long-print-dashdash', thinking: { hookEventName: 'PreInvocation', modelName: 'gemini-4-neon-medium' } })` → `terminationBehavior === 'terminate'` 및 실제 업무 판정 사유(`'planning 단계'`, `'xhigh'`, 일반 `indeterminate` 문구 미포함) 단언(C1).
    6. `runLinkedAgyHook(repo, 'thinking-gate-agy', 'import-eval')` → `-e` 링크 import 시 주요 export 함수 확인 + `stdin === sentinelStdin`.
    7. `runLinkedAgyHook(repo, 'thinking-gate-agy', 'import-print')` → `-p` 링크 import 시 순서 무관 정확히 2줄(`'AGY_PRINT_IMPORT_OK'` 1줄 + `{ exports, stdin }` JSON 1줄) + `stdin === sentinelStdin`.

### 3.4 `qa-setup` RED 전략 및 정적 타입 정리 (리뷰 RED 3조건 반영)

`thinking-gate-agy.mjs`는 이미 `isDirectExecution()`이 있어 모듈 import 시 워커 종료가 나지 않는다. `vitest-compact.mjs`가 실패 원인의 타당성까지 자동 보증하지 않는 점을 보완하기 위해 아래 3조건을 지킨다.

1. **`qa-setup` 단계 (`tests/**` 편집 허용, 기존 §5 39회 테스트는 유지):**
   - [`tests/workflow/helpers/WfSandbox.ts`](../../../tests/workflow/helpers/WfSandbox.ts)에 `prepareAgyThinkingGateInvocation`(전 경로 `assertPathWithinSandbox` 포함)과 `runLinkedAgyHook` `'thinking-gate-agy'` 지원을 추가한다.
   - [`tests/workflow/AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts)에 기존 §5 테스트를 건드리지 않은 채, 아래 신규 RED 테스트 묶음을 추가한다.
     - **조건 1 (미구현 export 명시 단언 — 모듈 수집 실패와 구분):** 네임스페이스 임포트(`import * as thinkingGateModule`)에서 `evaluatePreInvocation` · `commitPreInvocation` · `evaluatePreToolUse` · `writeCache` · `writeAllStdout` · `resolveExecutionMode` · `dispatchExecutionMode`가 함수로 export됨과 핵심 동작 계약(`EPIPE` 시 캐시 미기록, `randomBytes` 예외 격리)을 명시 단언한다.
     - **조건 2 (기존 직접 실행 대조군 + C1 회귀 독립 확인):** `runLinkedAgyHook(..., 'thinking-gate-agy', 'direct', ...)`의 정상 차단(`deny` / `terminate`)은 통과(대조군)함을 확인하면서, 별도 독립 `it` 블록에서 `directPrefix: 'short-print-dashdash'`(`node -p --`)가 현재 구형 `isDirectExecution()` 때문에 `stdout === ''`로 fail-open되어 실패함을 재현한다.
   - **독립 Vitest RED 선확인 후 `ready-impl` 실행:** `pnpm exec vitest run tests/workflow/AgyHookUxPolish.test.ts --reporter=dot`을 먼저 실행해 기존 148개 + 대조군은 통과하고 신규 RED 테스트만 의도된 미구현 export/C1 fail-open 사유로 실패함을 직접 확인한 뒤, `pnpm wf ready-impl tests/workflow/AgyHookUxPolish.test.ts`로 `implementation`에 전이한다.
2. **`implementation` 단계 (조건 3 — 신규 계약 GREEN 확인 후 기존 §5 교체):**
   - 먼저 `thinking-gate-agy.mjs`를 구현해 신규 RED 테스트가 모두 GREEN이 됨을 확인한다.
   - 그 직후 `AgyHookUxPolish.test.ts`의 네임스페이스 임포트를 정적 named import로 전환하고 기존 §5 39회 테스트를 단위 전환·7회 스모크로 정리한다. `as any`나 타입 억제 주석 없이 `tsc -p tsconfig.tests.json --noEmit` 통과를 보장한다.

---

## 4. 변경 파일 목록 및 규모 점검 (M4 반영)

| 구분 | 파일 경로 | 변경 유형 | 변경 내용 요약 | 예상 변경량 |
|---|---|---|---|---:|
| 프로덕션 훅 | `.agents/hooks/thinking-gate-agy.mjs` | 수정 | `resolveCachePath(id, tmpDir)` · `readCache` · `writeCache`(배타 `openSync('wx')`·난수 `try` 내 이동·`io` DI) · `writeAllStdout` · `resolveEffectiveEvent` · `evaluatePreToolUse` · `evaluatePreInvocation` · `commitPreInvocation` · `resolveCliEvent` · `hasCodeEvaluationArg` · `resolveExecutionMode` · `dispatchExecutionMode` (`CSO_PATHS`) | ~210줄 (기존 치환 ~65줄, 순증 ~145줄) |
| 테스트 도우미 | `tests/workflow/helpers/WfSandbox.ts` | 수정 | `prepareAgyThinkingGateInvocation`(전 경로 `assertPathWithinSandbox` 적용), `runAgyThinkingGateHook` `r.error` 전파, `runLinkedAgyHook` `'thinking-gate-agy'` 및 `fakeTmp` 격리 추가 (`CSO_PATHS`) | ~60줄 (기존 치환 ~20줄, 순증 ~40줄) |
| 테스트 (RED 소유) | `tests/workflow/AgyHookUxPolish.test.ts` | 수정 | `qa-setup` RED + §5 프로세스 기동 39→7회(-82.1%) + I1~I5·C1·C2 단위/링크·`WfSandbox` 경계 회귀 검증 | ~280줄 (기존 교체 ~170줄, 순증 ~110줄) |
| 세션 기록 | `docs/development/sessions/2026-12-24-f183b-3-thinking-gate-di-plan.md` | 신규 | 이 계획 문서 | — |
| `pr-ready` 상태 확정 | `docs/development/next-up.md` · `docs/development/backlog-implement-archive.md` · `docs/development/backlog-implement.md` | 수정(`pr-ready`) | `PR승인` 이후 `§0`에서 `F183b-3` 제거, 아카이브 완료 1줄 추가, `backlog-implement.md`에 보안 후속 `F184` 등재 | — |

- **규모 및 분할 점검 (M4):** 핵심 변경 파일은 **3개**(작은 PR 기준 5~8개 이내), 프로덕션 훅 변경량은 약 210줄(순증 ~145줄), 테스트·도우미를 포함한 총 변경 라인은 약 550줄(기존 E2E 교체분 제외 실질 순증 약 295줄)이다. 총 변경 라인은 보안 경계(I1~I4 · C1 · C2) 및 거짓 초록 해소 테스트 보강 때문에 300~400줄 권장선을 소폭 웃돌지만, 대상 프로덕션 훅이 단일 파일(`thinking-gate-agy.mjs`)이고 테스트 전환과 불가분으로 맞물려 있으므로 추가 분할 없이 단일 슬라이스(`F183b-3`)로 유지한다.

---

## 5. 검증 체크리스트

`game/**` 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-qa "thinking-gate-agy 평가·캐시 분리 및 AgyHookUxPolish §5 정리 전용(game/** 변경 없음)"`으로 QA 문서를 생략하고, 검증 단계에서 아래 항목을 확인한다.

1. [ ] `qa-setup` RED 확인: 기존 §5 테스트를 유지한 채 `WfSandbox.ts`와 `AgyHookUxPolish.test.ts` 신규 RED 테스트(미구현 export 명시 단언 + 정상 직접 실행 대조군 + `-p --` C1 fail-open 독립 테스트)를 추가하고, 먼저 `pnpm exec vitest run tests/workflow/AgyHookUxPolish.test.ts --reporter=dot`으로 의도된 실패 원인을 직접 확인한 뒤 `pnpm wf ready-impl tests/workflow/AgyHookUxPolish.test.ts`로 `implementation`에 전이한다.
2. [ ] I1 · I2 출력 완료 · 임시 파일 소유권 · 캐시 불변 확인:
   - `writeAllStdout` 멀티바이트 분할 쓰기 완료 및 0바이트 반환 예외 확인.
   - `commitPreInvocation`의 `['stdout', 'cache']` 순서, 신규·기존 캐시 모두에서 `EPIPE` 시 `writeCache` 0회 및 원본 보존·재호출 재출력 확인.
   - 평가 직후·커밋 이전 실제 캐시 파일 불변 확인.
   - `writeCache`의 `randomBytes`/`mkdirSync`/`openSync` `EEXIST` 실패 시 `unlinkSync` 0회 및 기존 임시 파일 보존, `writeFdSync` 실패 시 `closeSync` 후 `unlinkSync` 1회, `renameSync` 실패 시 기존 캐시 원본 파일 보존, `unlinkSync` 실패 비전파 확인.
3. [ ] I3 · I4 경로·비신뢰·예외 정책 확인:
   - `resolveCachePath`의 `tmpDir` DI, 빈 문자열·공백·상대 경로 `null` 반환, 경로 순회 해시 격리 확인.
   - `WfSandbox`의 외부 `execCwd` · 외부 `transcriptPath` · 외부 링크/끊어진 링크 `tmp-thinking-guard` 및 하위 캐시 폴더 거부 회귀 테스트 통과.
   - `readCache`의 `EACCES`·비-`Error`(`null`/문자열) 안전 복구, `evaluatePreInvocation` 차단 시 `readCache`·`extractLatestTranscriptTokens` 0회, 보조 기능 예외 강등 vs `readPhaseState` 예외 전파, `payload` 동명 DI 필드 무시, `resolveEffectiveEvent` CLI 우선, `workspacePaths[0]`/`cwd`/`REPO_ROOT` 폴백 확인.
4. [ ] C1 · C2 · I5 실행 모드 가드 및 거짓 초록 해소 확인:
   - `resolveCliEvent`(실제 Node `argv`), `hasCodeEvaluationArg`, `resolveExecutionMode` 3단 폴백, `dispatchExecutionMode`(`argv`/`hookFile`/`platform` 주입, 알려진 타 훅 최우선 양보 포함) 단위 검증 통과.
   - `PR승인` `invocationNum=1` `user-verification` `[!TIP]` + 캐시 변경 단언, `unrestricted` 무출력 초기화, 무컨텍스트 구버전 캐시 무출력 초기화 통과.
   - 대표 CLI 2회 + `runLinkedAgyHook('thinking-gate-agy', ...)` 5회(총 7회) 모두 `status === 0` · `stderr === ''` · 실제 업무 판정 사유(`indeterminate` 문구 미포함) 단언 통과.
5. [ ] 프로세스 축소 및 성능 실측: `AgyHookUxPolish.test.ts` §5 프로세스 기동 39회 → 7회(파일 전체 46회 → 14회) 확인 후, 동일 환경(Windows)에서 `AgyHookUxPolish.test.ts`, `tests/workflow`, 전체 `vitest`(66개 파일) 3회 반복 측정 중앙값을 아래 §7에 기록한다.
6. [ ] `pnpm wf start-verification` 통과(`biome` · `tsc`[`tsconfig.tests.json` 포함, `as any`·억제 주석 없음] · `vitest` 전체 66개 파일 통과 및 `verification` 진입) 및 `pnpm wf status` 적용 판정(`cso: 선택(요청 시 · .agents/hooks/thinking-gate-agy.mjs, tests/workflow/helpers/WfSandbox.ts)`, `qa: 해당 없음`) 확인.
7. [ ] `verification` 진입 후 정본 무변경 사유를 `pnpm wf canon-skip`으로 기록하고 `pnpm wf check-links` 통과를 확인한다.
8. [ ] 독립 코드 리뷰 수행(`gpt` 확정 시 `codex exec`), 결과 문서(`docs/qa/f183b-3-thinking-gate-di-review-issues.md`) 기록, `pnpm wf pass review` 통과. (보안 점검 `/gstack-cso`는 사용자 요청 시 실행.)

---

## 6. 독립 설계 리뷰(GPT) 반영 내역 및 코드 리뷰어 선택

- **1차 독립 설계 리뷰 완료 (`gpt-6.3-astra`, `high`, 2026-12-24, 판정: 수정 후 승인 권고 → 전 10건 및 RED 3조건 반영 완료):**
  - **C1 (Critical):** `thinking-gate-agy`가 `indeterminate`에서 양보하더라도 호출자인 `human-gates-agy.mjs`가 여전히 구형 `isDirectExecution()`을 쓰고 있으며 `--event`를 엔트리 소유권보다 먼저 검사하면 교차 오염 여지가 남음을 지적받아, ① `dispatchExecutionMode`에서 알려진 타 훅 엔트리(`human-gates-agy.mjs` · `session-check-agy.mjs`)를 `--event` 인자보다 최우선 양보하도록 순서를 확정하고, ② 이번 슬라이스의 보안 보장 범위를 `thinking-gate-agy.mjs` 자체와 현재 `.agents/hooks.json` 계약으로 명시 한정하며, ③ `human-gates-agy.mjs`·`.claude/hooks/gate-scripts.mjs`의 3단 가드 통일을 별도 보안 후속(`F184`)으로 확정해 `pr-ready`에서 `backlog-implement.md`에 등재하기로 했다.
  - **I1 (Important):** `fs.writeSync` 부분 기록 미구별과 기존 캐시 존재 시 출력 실패 보존 누락을 지적받아, UTF-8 전체 바이트 기록 완료를 보장하는 `writeAllStdout`을 도입하고 `commitPreInvocation`에서 `EPIPE`·0바이트 실패를 삼키지 않으며 기존 캐시 파일 1바이트 불변 검증을 추가했다.
  - **I2 (Important):** `tmpPath !== null`이 파일 생성 소유권을 증명하지 못하고 `mkdirSync` 실패 뒤 `unlinkSync` 시도 및 `writeFileSync` 비배타 생성 문제가 있음을 지적받아, `openSync(tmpPath, 'wx', 0o600)` 배타 생성 직후에만 `createdTmpPath`를 기록하고 `closeSync` 후 정리하도록 변경하며 `mkdirSync`·`EEXIST`·`renameSync`·`unlinkSync` 실패와 기존 캐시 원본 보존 테스트 및 원자적 치환의 한계(동시 평가 간 갱신 유실 비방지)를 명시했다.
  - **I3 (Important):** `tmp-thinking-guard`·하위 캐시 디렉터리·`transcriptPath`의 샌드박스 링크 검증 누락, 상대 `tmpDir` 허용, `rawStdin`·직접 실행 홈 격리 경계 미구분을 지적받아, `resolveCachePath`의 명시적 `tmpDir`을 절대 경로(`path.isAbsolute`)로 제한하고 `prepareAgyThinkingGateInvocation`이 캐시·하위 캐시·`transcriptPath`·`home-thinking-guard` 전부에 `assertPathWithinSandbox`를 적용하며 거부 회귀 테스트와 `rawStdin` 신뢰 경계 구분을 추가했다.
  - **I4 (Important):** `toolCall.args.CommandLine` 누락/비문자열 호환성 결정, 주입 함수 예외 정책 분리, `readCache` 비-`Error` throw 안전 방어, `workspacePaths`/`cwd` 모두 부재 시 폴백, CLI vs `payload.hookEventName` 충돌 우선순위가 누락됨을 지적받아 모두 §1.2·§2.3·§3.1·§3.3에 확정 반영하고 `resolveEffectiveEvent` 순수 함수를 추가했다.
  - **I5 (Important):** `PR승인` `invocationNum=1` 기존 `terminationBehavior` 부재 단언이 빈 응답에서도 통과하는 거짓 초록임을 지적받아 `user-verification` `[!TIP]` + 캐시 변경 단언으로 교체하고, `unrestricted`·무컨텍스트 구버전 캐시 무출력 초기화, 평가 직후·커밋 이전 파일 불변, 대표 CLI·링크 7회 모두의 `status === 0`·빈 `stderr`·실제 업무 판정 사유 단언을 추가했다.
  - **M1~M4 (Minor) 및 RED 3조건:** `path.relative` 상대 경로 원인 서술 정정(M1), `resolveCliEvent` 실제 Node `argv` 형태 명시(M2), `dispatchExecutionMode`의 `argv`/`hookFile`/`platform` 주입 시그니처 명시(M3), 총 변경량(~550줄)과 실질 순증(~295줄) 구분 명시(M4), `qa-setup` RED 3조건(미구현 export 명시 단언 · 정상 직접 실행 대조군 + C1 독립 테스트 · 신규 GREEN 확인 후 기존 §5 교체)을 모두 반영했다.
- **독립 코드 리뷰어 확정:** **`gpt`** (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`) — `CSO_PATHS` 보안 경계 훅(`.agents/hooks/thinking-gate-agy.mjs`)의 UTF-8 출력→캐시 순서 보존, 배타적 임시 파일 소유권, 3단 실행 모드 가드와 타 훅 교차 오염 방지, `WfSandbox.ts` 전 경로 경계를 교차 모델로 검증한다.

---

## 7. 구현 후 성능 실측 결과

동일 환경(Windows, 2026-12-24) 3회 반복 측정 결과는 아래와 같다.

| 범위 | 기준선 중앙값 (`0d2e8f4`) | 구현 후 3회 측정 | 구현 후 중앙값 | 변화 | 프로세스 기동 (`§5`) |
|---|---|---|---|---|---|
| `AgyHookUxPolish.test.ts` (150개 테스트) | `3.53s` (`tests 3.02s`) | `1.89s (1.42s)` · `1.92s (1.43s)` · `1.91s (1.42s)` | **`1.91s`** (`tests 1.42s`) | **`-1.62s (-45.9%)`** / `tests -1.60s (-53.0%)` | **39회 → 7회 (-82.1%)** |
| `tests/workflow` (19개 파일 · 1,103개 테스트) | `13.78s` | `16.53s (tests 81.53s)` · `16.08s (79.16s)` · `15.78s (77.35s)` | `16.08s` (`tests 79.16s`) | `+2.30s` (전부 통과) | — |
| 전체 `vitest` (66개 파일 · 2,219개 테스트) | `18.04s` | `19.88s (tests 100.46s)` · `19.87s (99.94s)` · `19.67s (98.53s)` | `19.87s` (`tests 99.94s`) | `+1.83s` (전부 통과) | — |

- 대상 파일(`AgyHookUxPolish.test.ts`)은 3초 경고선(`3.53s`)에서 **`1.91s`**로 크게 단축되어 성공 기준을 충족했다.
- `tests/workflow`와 전체 `vitest`의 절대 시간 편차(15초 경고선 판정 및 `F130` 보류 해제 여부)는 확정된 연속 후속 `F183c`에서 재측정해 판정한다.
