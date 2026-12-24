# F183b-2 — `gate-scripts-agy`·`session-check-agy` 직접 실행 가드·DI 분리 및 편집 잠금·세션 테스트 정리 계획

- **작성일:** 2026-12-24
- **브랜치:** `feat/f183b-2-gate-session-di`
- **백로그:** `F183b-2` (완료 시 `next-up.md` `§0`에서 제거하고 `backlog-implement-archive.md`로 이관) · 확정 연속 후속 `F183b-3`(`thinking-gate-agy` 평가·캐시 분리 및 `AgyHookUxPolish` §5 정리) · `F183c`(산문 grep 정리·대형 테스트·도우미 분할·15초 재측정·`F130` 판정)
- **상태:** 계획 완료 (1·2차 GPT 설계 리뷰 전 항목 반영 · `기획승인` 대기)
- **독립 코드 리뷰어:** `gpt` 권장 (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`, 사용자 확정 대기)
- **정본:** 없음 — 기존 `gate-scripts-agy.mjs`와 `session-check-agy.mjs`의 정상 페이로드 및 기존 테스트 CLI 계약(표준 입력 파싱·편집 차단 사유·빈 표준 출력 허용·`<hook-banner>` 출력 형식·종료 코드)을 보존하면서 직접 실행 가드와 테스트용 의존성 주입(DI) 진입점을 분리하는 내부 리팩터링이므로 정본 명세 변경 없음 (단, 비정상 배열 JSON `[]` 입력은 기존과 동일하게 `deny`로 차단하되 사유를 경로 누락에서 입력 형식 오류로 명확화한다)

---

## 1. 문제 정의 · 성공 기준 · 범위

### 1.1 문제와 기준선 실측 (`c2edc20`, 2026-12-24)

`F183b-1`에서 `human-gates-agy.mjs`를 DI로 분리해 관련 3개 테스트 파일의 CPU 합산 시간을 28.06초에서 8.38초로 줄였지만, 전체 `vitest` 벽시계 중앙값(23.32초)과 단일 파일 3초 경고선을 여전히 넘는 병목이 남아 있다. 그 핵심 원인이 `.agents/hooks/gate-scripts-agy.mjs`와 `.agents/hooks/session-check-agy.mjs`다. 두 훅 모두 파일 최하단에 직접 실행 가드 없이 `await main()`이 놓여 있고 평가 로직과 표준 입출력·`process.exit(0)`이 결합되어 있어, 테스트에서 함수를 직접 불러올 수 없다. 그 결과 변경 대상 절에서 Windows 기준 총 **130회**(POSIX 120회), 두 파일 전체(기존 유지분 `GeminiCoexistenceCore` §4 4회 포함)로는 Windows **134회**(POSIX 124회) Node 자식 프로세스를 반복 기동한다.

기준 커밋 `c2edc20`(Windows, 3회 반복 측정 중앙값)에서 대상 2개 테스트 파일의 실측 시간과 현재 훅 프로세스 기동 구성은 아래와 같다. 직전 `F183b-1` 완료 시점의 동일 코드 전체 실측 중앙값은 `tests/workflow` 19.64초(`tests 109.77s`), 전체 `vitest`(66개 파일) 23.32초(`tests 128.12s`)다.

| 범위 | 2파일 병렬 실측 중앙값 | 현행 Windows | 현행 POSIX | 세부 구성 및 정정 근거 |
|---|---:|---:|---:|---|
| `HookBlockAssetMeta.test.ts` (§4) | **3.24초** (3초 경고선 초과) | **92회** | **82회** | Claude `runGateHook` 41(POSIX 36) + Agy `runAgyGateHook` 48(POSIX 43) + `runLinkedGateHook` 3 |
| `GeminiCoexistenceCore.test.ts` (§1~3) | **1.82초** (파일 전체) | **32회** | **32회** | 2훅 동치 10쌍 20 + `.agents/` cwd 2 + alias 1 + 빈 `Path` 1 + `rawStdin`·상태 오류 3 + 5개 도구 5 (선행 `F183b-1` M2의 24회 표기는 빈 `Path` 1·상태 오류 2·5개 도구 5 총 8회가 빠진 오기였으므로 실제 32회로 정정) |
| `GeminiCoexistenceCore.test.ts` (§5) | 위 포함 | **6회** | **6회** | `session-check-agy` 6회 (정상 스모크가 `extractUserMarkdowns` 우회 검증만 하고 `stdout === ''`를 직접 단언하지 않음) |
| **변경 대상 절 합계** | — | **130회** | **120회** | `F183b-2` 전환 대상 구간 |
| `GeminiCoexistenceCore.test.ts` (§4 유지분) | 위 포함 | **4회** | **4회** | `F183b-1` 완료 구간(변경 없음) |
| **두 파일 전체 합계** | **5.08초** (벽시계 **3.68초**) | **134회** | **124회** | — |

아울러 `F183b-1` 1차 GPT 설계 리뷰에서 인계된 조건(C1 · I5 · M1~M3)과 이번 슬라이스 1차 GPT 설계 리뷰에서 추가로 드러난 두 가지 fail-open 경로를 반드시 함께 닫아야 한다.

1. 기존 `.claude/hooks/gate-scripts.mjs`의 `isDirectExecution`을 그대로 복사하면 `realpathSync.native` `EPERM` 시 `false`를 반환해 편집 잠금이 무음 허용(fail-open)된다.
2. Node.js v22에서 `node -p -- <entry>` · `node --print -- <entry>` · `node --print=1 -- <entry>` · `node -p --no-warnings <entry>`는 표현식을 평가하지 않고 `<entry>` 파일을 직접 실행한다. 단순히 `execArgv`에 `-p`나 `--print`가 있다는 이유만으로 `'imported'`로 판정하면 직접 실행 시 무음 허용(fail-open)된다.
3. 링크로 직접 실행한 직후(모듈 로딩과 가드 평가 사이) 원래 링크가 삭제되면 `resolvedEntry`의 `realpath`가 `ENOENT`로 실패한다. `ENOENT`·`ENOTDIR`를 `'imported'`로 확정하면 이 경쟁 조건(TOCTOU)에서 편집 잠금이 무음 허용(fail-open)된다.

### 1.2 성공 기준

1. **직접 실행 가드 3단 폴백 및 fail-closed 보장 (C1 · C2):**
   - `gate-scripts-agy.mjs`와 `session-check-agy.mjs` 모두 `resolveExecutionMode(metaUrl, deps)`를 구현한다.
   - `hasCodeEvaluationArg(execArgv)`는 `-e` · `--eval` · `--eval=...` · `-pe`를 코드 평가 모드로 인정하되, `-p` · `--print` · `--print=...`는 **바로 다음 `execArgv` 원소가 존재하고 `-`로 시작하지 않을 때만** 코드 평가 모드로 인정한다(`--`를 만나면 옵션 스캔 중단).
   - 명시적 비직접 실행 근거(`!entryFile || entryFile === '-'` 또는 `hasCodeEvaluationArg`)가 없는 경우 `path.relative` → `realpathSync.native` → `realpathSync` 3단으로 비교한다. 2단과 3단 `realpath` 비교가 모두 실패하면 오류 종류(`EPERM` · `EACCES` · `ENOENT` · `ENOTDIR` · 혼합 오류 · `hookFile` 해석 실패)와 무관하게 모두 `'indeterminate'`를 반환한다.
   - `gate-scripts-agy.mjs`는 `'indeterminate'`에서 무음 허용하지 않고 즉시 `deny(...)`로 차단하며, `session-check-agy.mjs`는 `[!CAUTION]` 경고 배너를 출력한다.
   - `WfSandbox.ts`의 `runLinkedAgyHook`으로 두 훅의 링크 직접 실행(`direct`), 표현식 없는 print 직접 실행(`node -p -- <entry>` · `node --print -- <entry>`), 링크 `import`(`-e`, `-p`)를 실제 자식 프로세스로 검증한다.
2. **`gate-scripts-agy.mjs` DI 분리 및 `GateDenyError` 지연 평가 완비 (I5 · I6):**
   - `evaluateGateScripts(payload, deps)`가 기존 `main()`의 경로 추출·루트 해석·`editDenialReasonForFile` 반복 검사·`;;` 질문 턴 차단 우선순위를 보존한다.
   - 상태 파일 로딩은 `GateDenyError`를 던지는 지연 평가(`loadPhase(root, io)`)로 유지한다. `.meta` · `.claude/workflow-state.json` · 일반 문서에서 `loadPhase` 0회 호출, 잠긴 코드에서 1회 호출, `assertSafePathChain` 실패 시 후속 `existsSync`·`readFileSync` 0회, 파일 부재 시 `readFileSync` 0회, 실제 `loadPhase` → `editDenialReasonForFile` → `evaluateGateScripts` 통합 전파를 모두 단언한다.
   - 복수 경로(`Path`+`TargetFile`+`file_path`)에서 판정기 호출 순서와 정확한 호출 횟수 2회(최초 차단 시 즉시 중단)를 단언한다.
   - 일반 `Error` 및 `name: 'GateDenyError'`로 위장한 일반 `Error` 모두 원본 문구를 노출하지 않고 고정 안전 사유(`'⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.'`)를 반환함을 검증한다.
3. **`session-check-agy.mjs` 하위 DI 분리 · 비신뢰 경계 · 정상 스모크 강화 (I4 · I7 · M3):**
   - `isProcessAlive(pid, killFn)`에 하위 `kill`을 주입해 성공·`EPERM`(alive)·`ESRCH`(dead) 분류를 직접 검증한다.
   - `readLockContent(homeDir, io)`를 export해 실제 임시 홈에서 디렉터리형 락(`.gbrain-lock/lock`), 파일형 락(`.gbrain-lock`), 빈 디렉터리 락, I/O 예외 안전 반환을 자식 프로세스 없이 검증한다.
   - 페이로드 동명 필드(`deps` · `homeDir` · `nowMs` · `loadPhase` · `isProcessAlive` 등) 무시, `workspacePaths[0]` vs `cwd` 우선순위, `transcriptPath` vs `artifactDirectoryPath` 충돌·미등록 제품 경로, 4종 phase 상태(`known` · `unknown` · `error` · `missing`) 배너 차이, 정상 `subcommand=serve` 보존 대조군을 단위 검증한다.
   - `GeminiCoexistenceCore.test.ts` §5 정상 환경 실 CLI 스모크에서는 `expect(res.stdout).toBe('')`를 직접 단언한다.
4. **프로세스 기동 축소 및 커버리지 보존 (I5 · M1~M2):**
   - `HookBlockAssetMeta.test.ts` §4: **Windows 92회 → 26회(-66회, -71.7%)**, **POSIX 82회 → 22회(-60회, -73.2%)**, 모든 `.meta` 차단 검증에서 `expectMetaDenialMessage`를 독립 단언한다.
   - `GeminiCoexistenceCore.test.ts` §1~3: **32회 → 23회(-9회, C1 링크·print·import 신규 6회 포함)** — 6개 `DELIVERED_PHASES` 전수가 실제 `loadPhase`를 호출하는 6쌍 + 상태 파일 상시 차단 1쌍(총 7쌍 14회) + `.agents/` cwd 2회 + `rawStdin` 1회 + C1 링크·print·import 6회.
   - `GeminiCoexistenceCore.test.ts` §5: **6회 → 6회** — 정상 `stdout === ''` 1회 + 복합 경고 1회 + C1 링크·print·import 4회.
   - 변경 대상 절 합계: **Windows 130회 → 55회(-75회, -57.7%)**, **POSIX 120회 → 51회(-69회, -57.5%)** (두 파일 전체 합계: Windows 134회 → 59회, POSIX 124회 → 55회).
5. **전체 검사 및 실측 기록:** `tsconfig.tests.json`(`gate-scripts-agy.mjs` · `session-check-agy.mjs` `@ts-check` 포함, `as any`·억제 주석 없음) · `biome` · 전체 `vitest`(66개 파일) · `DocsReferences.test.ts`가 통과하며, 구현 전후 동일 환경 3회 반복 측정 중앙값을 이 문서 §7에 기록한다.

### 1.3 범위 밖 (비목표)

- `.agents/hooks/thinking-gate-agy.mjs` 및 `tests/workflow/AgyHookUxPolish.test.ts` §5~6 수정 (`thinking-gate-agy.mjs`와 §5는 `F183b-3` 담당, §6의 `session-check-agy` 악성 입력 정화 실프로세스 스모크 1회는 그대로 유지).
- `.agents/hooks/human-gates-agy.mjs` · `.claude/hooks/gate-scripts.mjs` · `tests/workflow/WfAgyHookPrPolishA.test.ts` 수정 (`F183b-1` 완료 또는 기존 계약 유지).
- `tests/workflow/AgyWorkflowSandboxAudit.test.ts` L492의 PID 상수(9268·19148) 수정(해당 테스트는 `spawn`·`kill`·`readLock`을 모두 DI 목으로 주입하므로 실제 OS 프로세스와 충돌하지 않는다).
- `WfSandbox.ts`(현재 1,034줄) 및 `HookBlockAssetMeta.test.ts`(현재 823줄)의 파일 분할(`F183c` 담당).
- 현행 `resolveRoot()`가 페이로드의 `workspacePaths[0]`·`cwd`를 저장소 루트로 신뢰하는 구조 변경(기존 Antigravity 훅 계약 유지, 다만 이번 DI 변경에서 해당 신뢰 범위를 확대하지 않음을 명시한다).

---

## 2. 대안 비교 및 핵심 설계 결정

### 2.1 직접 실행 판별(`resolveExecutionMode`) 배치 및 반환형 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. `gate-scripts-agy.mjs`·`session-check-agy.mjs` 각각에 3상태(`'direct' \| 'imported' \| 'indeterminate'`) 반환 `resolveExecutionMode`와 `dispatchExecutionMode` 독립 배치** | 핵심 변경 파일 5개 엄수, 두 훅 진입점 간 교차 import로 인한 부작용(예: `session-check-agy` 실행 중 `gate-scripts-agy` 최상위 가드가 `EPERM`으로 `deny`·`exit(0)`을 일으키는 사고) 원천 차단, `'indeterminate'` 분기까지 단위 테스트로 직접 검증 가능 | 약 45줄의 실행 모드 판별 로직이 두 훅에 중복됨 | **채택** |
| **B. 별도 공용 모듈(`.agents/hooks/execution-mode-agy.mjs`) 신설** | 45줄 중복 제거 | `CSO_PATHS` 대상 프로덕션 파일이 1개 늘어나 핵심 파일 6개가 되고, 기존 `human-gates-agy.mjs`·`thinking-gate-agy.mjs`까지 연동 범위를 넓힐지 경계가 흐려짐 | 기각 |
| **C. `session-check-agy.mjs`가 `gate-scripts-agy.mjs`에서 `resolveExecutionMode`를 import** | 파일 수 유지 및 중복 제거 | `session-check-agy` 실행 시 `gate-scripts-agy` 모듈 최상위 코드가 평가되므로 `EPERM` 시 `session-check-agy` 대신 편집 잠금 `deny`가 출력되는 교차 오염 위험 발생 | 기각 |
| **D. 기존 `boolean` 반환 `isDirectExecution()` 복사(`catch { return false }`) 또는 `ENOENT`→`'imported'` 폴백** | 구현이 단순함 | `realpathSync.native` `EPERM`, 표현식 없는 `node -p -- <entry>`, 링크 삭제 경쟁 조건(`ENOENT`)에서 `gate-scripts-agy`가 빈 stdout + 종료 코드 0(무음 허용, fail-open)으로 끝나는 치명적 보안 결함(C1 · C2) 발생 | 기각 |

### 2.2 보안·신뢰 경계 및 DI 불변식 6가지

1. **Node.js `execArgv` 실측 기반 `hasCodeEvaluationArg` 판정 (C1):**
   - Windows Node.js v22.17.0에서 `spawnSync`로 실측한 결과는 아래와 같다.
     - `node -e "code" <file>` · `node --eval "code" <file>` · `node --eval=code <file>` · `node -pe "code" <file>`: 반드시 코드 인자가 수반되며(없으면 Node 자체가 `requires an argument`로 종료) 코드 평가 모드로 실행된다.
     - `node -p "code" <file>` · `node --print "code" <file>` · `node --print=1 "code" <file>`: `execArgv`에서 `-p`/`--print`/`--print=...` 바로 다음 원소가 `-`로 시작하지 않는 코드 문자열일 때만 코드 평가 모드로 실행된다.
     - `node -p -- <file>` · `node --print -- <file>` · `node --print=1 -- <file>` · `node -p --no-warnings <file>` · `node -p --title foo <file>`: `execArgv`에서 `-p`/`--print`/`--print=...` 뒤에 원소가 없거나 `-`로 시작하는 옵션(`--no-warnings` · `--title`)이 오며, Node는 `<file>`을 **직접 실행**한다. 또한 Node 옵션 파서는 `--title -e`처럼 `-`로 시작하는 토큰을 값-수용 옵션의 인자로 거부하므로 `execArgv` 안의 `-e`/`--eval`/`-pe`는 앞선 옵션 값으로 위장될 수 없다.
   - 따라서 `hasCodeEvaluationArg(execArgv)`는 `execArgv`를 순회하며 `--`를 만나면 중단하고, `-e` · `--eval` · `--eval=...` · `/^-[ep]*e[ep]*$/`는 즉시 `true`를 반환하며, `-p` · `--print` · `--print=...`는 `execArgv[i + 1]`이 존재하고 `!next.startsWith('-')`일 때만 `true`를 반환한다.
2. **3단 실행 모드 판별과 `realpath` 실패의 전면 fail-closed (C2):**
   - 0단(명시적 비직접 실행): `!entryFile || entryFile === '-'` 또는 `hasCodeEvaluationArg(execArgv)`이면 `'imported'`를 반환한다.
   - 1단(논리 경로 비교): `pathApi.relative(resolvedHook, resolvedEntry) === ''`이면 파일시스템 조회 없이 `'direct'`를 반환한다.
   - 2단(`realpathNative`) → 3단(`realpath` 폴백): 각 단계에서 `resolvedHook`과 `resolvedEntry`의 실경로를 **모두 성공적으로 해석한 경우에만** `pathApi.relative(realHook, realEntry) === '' ? 'direct' : 'imported'`로 확정한다.
   - 최종 폴백: `metaUrl` 파싱(`fileURLToPath`) 실패나 2·3단 `realpath`의 모든 실패(`EPERM` · `EACCES` · `ENOENT` · `ENOTDIR` · `ELOOP` · 혼합 오류 · `hookFile` 해석 실패)는 예외 없이 **`'indeterminate'`**를 반환한다. 정상 모듈 import(예: Vitest 워커, 다른 `.mjs` 스크립트)는 실존하는 `argv[1]`을 가지므로 2단에서 안전하게 `'imported'`로 확정된다.
   - `gate-scripts-agy.mjs`는 `'indeterminate'`에서 즉시 `deny('⛔ [GATE] 훅 실행 경로를 안전하게 확인할 수 없어 차단합니다.')`를 출력하고 종료한다. `session-check-agy.mjs`는 `'indeterminate'`에서 `[!CAUTION]` 경고 배너를 출력하고 종료한다.
3. **프로덕션 `main()`의 신뢰 경계 고정 및 비신뢰 페이로드 격리 (I7):**
   - 두 훅의 `main()`은 `readStdin()`으로 받은 `payload`에서 `deps` · `loadPhase` · `homeDir` · `nowMs` · `isProcessAlive` 등 어떤 의존성 키도 읽지 않고 `evaluateGateScripts(payload)` 또는 `evaluateSessionCheck(payload)`만 호출한다.
   - 현행 `resolveRoot()`는 `workspacePaths[0]` → `cwd` → `scriptDir/../..` 순으로 저장소 루트를 결정하며, 이번 DI 리팩터링에서는 이 신뢰 범위를 확대하지 않는다.
   - 비정상 배열 JSON(`[]`) 입력은 `gate-scripts-agy.mjs`에서 `Array.isArray(parsed)`로 형식 오류 `deny` 차단하고, `session-check-agy.mjs`에서는 `{}`로 정규화한다.
4. **지연 평가(`GateDenyError`)와 일반 내부 예외 분리 (I5 · I6):**
   - `gate-scripts-agy.mjs`의 `loadPhase(root, io)`는 `assertSafePathChain` → `existsSync` → `readFileSync`+`JSON.parse` 순으로 검사하며 실패 시 즉시 `throw new GateDenyError(reason)`을 던져 후속 파일시스템 조회가 0회임을 보장한다.
   - `.claude/hooks/gate-scripts.mjs`의 `editDenialReasonForFile`은 `checkCandidate` 내부의 `getPhase()` 호출을 `try/catch`로 감싸지 않으므로 `GateDenyError`가 손실 없이 `evaluateGateScripts`로 전파된다.
   - `evaluateGateScripts`의 `catch (err)`는 오직 `err instanceof GateDenyError`일 때만 `err.message`를 그대로 반환하며, 일반 `Error`와 `name: 'GateDenyError'` 위장 객체는 모두 고정 안전 사유(`'⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.'`)를 반환한다.
5. **링크 실행 헬퍼의 런타임 보안 경계 및 샌드박스 소속 검증 (I1 · R-I2 · R-M1):**
   - `WfSandbox.ts`의 `runLinkedAgyHook`은 `hookName`을 `LINKED_AGY_HOOK_PATHS`의 `Object.hasOwn`으로, `directPrefix`를 `DIRECT_PREFIX_ARGS`의 `Object.hasOwn`으로, `mode`를 `ALLOWED_LINKED_AGY_MODES` `Set`으로 런타임 검증한다.
   - `assertPathWithinSandbox(sandbox, candidatePath)` 헬퍼를 추가해 `repo`와 `cwd`(이미 존재하는 디렉터리 포함) 모두 논리 경로(`path.relative`)와 존재하는 가장 가까운 조상/자신의 실경로(`fs.realpathSync.native`)가 `realpathSync.native(sandbox)` 내부에 속하는지 확인해 `..` 및 링크 이탈을 차단한다. 조상 탐색 중 `ENOENT`가 아닌 오류(권한·링크 해석·끊어진 링크 등)는 경로 부재로 간주하지 않고 즉시 예외로 거부한다.
   - 임시 샌드박스 안에 저장소 루트(`ROOT`)를 가리키는 디렉터리 링크(Windows `junction` / POSIX `dir` symlink)를 만들어 `<alias>/.agents/hooks/<hook>.mjs`를 엔트리로 실행하므로, 상대 import 그래프를 보존하면서 `process.argv[1]`(링크)과 `import.meta.url`(실경로)이 실제로 달라지는 2단 `realpathSync.native` 경로를 통과한다. 모든 `spawnSync`에 `timeout: 15_000`과 `if (r.error) throw r.error`를 적용한다.
6. **링크 import의 결정적 stdout 계약 · stdin 미소비 증명 · 가짜 홈 격리 (I2 · I3 · R-I1):**
   - `'import-eval'`(`-e`)과 `'import-print'`(`-p`) 모드 모두 샌드박스 내부에 격리된 빈 가짜 홈(`HOME` · `USERPROFILE`)을 주입해 가드 부재 RED 시점에도 실제 장비의 `~/.gemini`·`~/.gbrain`에 접근하지 못하게 막는다.
   - 두 모드 모두 식별 가능한 JSON 문자열 `sentinelStdin`을 표준 입력으로 넘기고, 스니펫이 모듈을 `import`한 **직후** `fs.readFileSync(0, 'utf8')`로 표준 입력을 다시 읽어 `{ exports, stdin }` JSON을 출력한다. 훅이 `import` 중에 표준 입력을 소비하거나 `process.exit(0)`하면 즉시 실패한다.
   - `'import-print'` 모드는 CJS 쉼표 표현식 `(import(...).then(...), 'AGY_PRINT_IMPORT_OK')`을 사용해 Node `-p`의 자동 출력값을 결정적 고정 문자열 `'AGY_PRINT_IMPORT_OK'`로 만든다(실측 확인: `Promise { ... }` 미발생, 정확히 2줄 출력). 테스트는 `status === 0`, `stderr === ''`, 정확히 2줄이며 그중 **정확히 1줄이 `'AGY_PRINT_IMPORT_OK'`이고 나머지 1줄이 `{ exports, stdin }` JSON**임과 `parsed.stdin === sentinelStdin`을 단언한다(두 줄의 상대적 순서는 Node 버전·비동기 스케줄링 의존성을 피하기 위해 계약에서 제외한다).

---

## 3. 상세 구현 설계

### 3.1 `.agents/hooks/gate-scripts-agy.mjs` — 실행 모드 가드·`GateDenyError`·`evaluateGateScripts` 분리

> **쉬운 풀이:** Antigravity 편집 잠금 훅이 직접 CLI로 실행될 때만 표준 입력을 읽고, 표현식 없는 `-p --` 실행이나 권한 오류·링크 소실로 실행 경로를 확인하지 못해도 편집 잠금이 뚫리지 않게 안전하게 차단한다. 동시에 테스트에서는 프로세스를 매번 띄우지 않고 판정 함수만 직접 호출해 지연 상태 조회와 오류 분리를 정밀하게 검증할 수 있게 한다.

대상 파일: [`.agents/hooks/gate-scripts-agy.mjs`](../../../.agents/hooks/gate-scripts-agy.mjs) (현재 160줄 → 약 275줄, `CSO_PATHS` 대상)

- **JSDoc 타입 정의 추가 (`// @ts-check` + `tsconfig.tests.json` `strict: true` 통과):**
  - `ExecutionMode`: `'direct' | 'imported' | 'indeterminate'`
  - `ExecutionModeDeps`: `{ argv?: readonly string[]; execArgv?: readonly string[]; pathApi?: typeof path; hookFile?: string; realpathNative?: (p: string) => string; realpath?: (p: string) => string }`
  - `GateDecision`: `{ decision: 'deny'; reason: string }`
  - `LoadPhaseIo`: `{ assertSafePathChain?: (absPath: string) => unknown; existsSync?: (p: string) => boolean; readFileSync?: (p: string, enc: BufferEncoding) => string }`
  - `GateScriptsDeps`: `{ loadPhase?: (root: string) => string | undefined; editDenialReasonForFile?: typeof editDenialReasonForFile }`
- **신규 export 7종:**
  1. `export class GateDenyError extends Error`: 의도된 게이트 차단 사유 전달 전용 오류 클래스(`this.name = 'GateDenyError'`).
  2. `export function hasCodeEvaluationArg(execArgv)`: §2.2 1항의 Node.js 실측 기반 코드 평가 옵션 판별 함수.
  3. `export function resolveExecutionMode(metaUrl = import.meta.url, deps = {})`: §2.2 2항의 3단 실행 모드 판별(2·3단 모두 실패 시 오류 종류 무관하게 `'indeterminate'`).
  4. `export async function dispatchExecutionMode(mode, handlers)`: `'direct'` → `await handlers.runMain()`, `'indeterminate'` → `handlers.onDeny('⛔ [GATE] 훅 실행 경로를 안전하게 확인할 수 없어 차단합니다.')`, `'imported'` → 무동작.
  5. `export function loadPhase(root, io = {})`: `assertSafePathChain` → `existsSync` → `readFileSync`+`JSON.parse` 순으로 실행하며 실패 시 즉시 `throw new GateDenyError(...)`로 후속 I/O를 차단한다.
     - 경로 체인 실패: `'⛔ [GATE] workflow-state.json 경로를 안전하게 확인할 수 없어 차단합니다.'`
     - 파일 부재: `'⛔ [GATE] workflow-state.json 없음. \`workflow.mjs start <feature>\`부터 시작하세요.'`
     - JSON 파싱 실패: `'⛔ [GATE] workflow-state.json 파싱 실패로 차단합니다.'`
  6. `export function extractTargetPaths(payload)`: 기존 함수를 export.
  7. `export function evaluateGateScripts(payload, deps = {})`:
     - `payload`가 비객체·`null`·배열이면 `{ decision: 'deny', reason: '⛔ [GATE] hook 입력 형식이 올바르지 않아 차단합니다.' }`.
     - `targetPaths`가 비어 있으면 `{ decision: 'deny', reason: '⛔ [GATE] 편집 대상 파일 경로를 확인할 수 없어 차단합니다.' }`.
     - 진입부에서 `readPhase = deps.loadPhase ?? loadPhase`, `checkEdit = deps.editDenialReasonForFile ?? editDenialReasonForFile`를 1회 확정한다. `payload`의 동명 필드는 일절 참조하지 않는다.
     - `root = resolveRoot(payload)`, `getPhase = () => readPhase(root)` 지연 콜백으로 `targetPaths`를 순서대로 검사해 첫 `reason !== null`에서 즉시 반환한다.
     - 모든 경로 통과 후 `isQuestionBypassInput(payload.lastUserInput)`이면 기존 `;;` 질문 턴 차단 사유를 반환하고, 아니면 `null`을 반환한다.
     - 전체 본문을 `try { ... } catch (err)`로 감싸 `err instanceof GateDenyError`이면 `{ decision: 'deny', reason: err.message }`, 그 외 모든 예외(`name: 'GateDenyError'` 위장 일반 `Error` 포함)는 `{ decision: 'deny', reason: '⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.' }`를 반환한다.
- **`main()` 및 진입부:**
  - `main()`은 `try { ... } catch { deny('⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.'); }`로 감싸고, `readStdin()` → `JSON.parse(raw)`(파싱 실패 시 기존 `'⛔ [GATE] hook 입력 파싱 실패. 게이트 판단 불가로 차단합니다.'`로 `deny`) → `evaluateGateScripts(payload)`(`deps` 미전달) → 결과 non-null이면 `deny(decision.reason)`, `null`이면 `allow()`.
  - 최하단: `await dispatchExecutionMode(resolveExecutionMode(), { runMain: main, onDeny: deny });`

### 3.2 `.agents/hooks/session-check-agy.mjs` — 실행 모드 가드 및 하위 DI 분리

> **쉬운 풀이:** 세션 시작 점검 훅도 직접 실행할 때만 표준 입력을 읽고 배너를 출력하도록 동일한 3단 가드를 붙이고, 프로세스 생존 확인(`kill`)·락 파일 읽기(`stat`/`readFile`)·스킬 확인·배너 조립을 하위 단계까지 DI로 분리해 실제 분기 전부를 자식 프로세스 없이 결정적으로 검증할 수 있게 한다.

대상 파일: [`.agents/hooks/session-check-agy.mjs`](../../../.agents/hooks/session-check-agy.mjs) (현재 311줄 → 약 430줄, `CSO_PATHS` 대상)

- **JSDoc 타입 정의 추가:**
  - `ExecutionMode`, `ExecutionModeDeps`: `gate-scripts-agy.mjs`와 동일한 3단 실행 모드 판별 계약.
  - `ReadLockIo`: `{ existsSync?: (p: string) => boolean; statSync?: (p: string) => { isDirectory: () => boolean }; readFileSync?: (p: string, enc: BufferEncoding) => string }`
  - `SessionCheckOutput`: `{ injectSteps: [{ systemMessage: { systemMessage: string } }] }`
  - `SessionCheckDeps`:
    - `homeDir?: string`
    - `nowMs?: number`
    - `kill?: (pid: number, signal: 0) => void`
    - `isProcessAlive?: (pid: number) => boolean`
    - `readPhaseState?: (root: string) => ReturnType<typeof readPhaseState>`
    - `readLockContent?: (homeDir: string) => string | null`
    - `readLockIo?: ReadLockIo`
    - `existsSync?: (p: string) => boolean`
- **신규 export 10종:**
  1. `export function hasCodeEvaluationArg(execArgv)` · `export function resolveExecutionMode(metaUrl = import.meta.url, deps = {})` · `export async function dispatchExecutionMode(mode, handlers)`: `gate-scripts-agy.mjs`와 동일한 3단 판별 계약(`'indeterminate'` 시 `onIndeterminate('세션 점검 훅 실행 경로를 안전하게 확인할 수 없어 환경 점검을 완료하지 못했습니다.')` 호출).
  2. `export function isProcessAlive(pid, killFn = process.kill)`: `killFn(pid, 0)` 호출 성공 시 `true`, 예외 코드 `'EPERM'` 시 `true`, 그 외(`'ESRCH'` 등) `false` 반환 (I4).
  3. `export function readLockContent(homeDir, io = {})`: `.gbrain-lock` 디렉터리형(`/lock`)과 파일형 하위 호환 및 I/O 예외 안전 `null` 반환을 `io` 주입 또는 실제 임시 홈에서 검증 가능 (I4).
  4. `export function parseLockInfo(raw)` · `export function detectProductDir(payload)`: 기존 순수 함수 export.
  5. `export function findGbrainLockHolder(homeDir, nowMs = Date.now(), deps = {})`: 진입부에서 `readLock = deps.readLockContent ?? ((h) => readLockContent(h, deps.readLockIo))`, `checkAlive = deps.isProcessAlive ?? ((pid) => isProcessAlive(pid, deps.kill))`를 확정해 전달한다.
  6. `export function findMissingGstackSkills(homeDir, payload, deps = {})`: `deps.existsSync ?? fs.existsSync`를 사용한다.
  7. `export function evaluateSessionCheck(payload, deps = {})`:
     - `payload`가 비객체·`null`·배열이면 `{}`로 정규화하며, `payload`의 동명 필드(`deps`·`homeDir`·`nowMs`·`isProcessAlive` 등)는 일절 읽지 않는다.
     - 진입부에서 `homeDir`, `nowMs`, `readPhase`, `lockDeps`, `skillDeps`를 1회 확정해 하위 호출에 일관 전달한다.
     - 경고 0건이면 `null`, 1건 이상이면 기존과 동일한 `{ injectSteps: [{ systemMessage: { systemMessage } }] }`를 반환한다.
- **`main()` 및 진입부:**
  - `main()`은 `readStdin()` → 비어 있지 않은 원문 `JSON.parse`(실패 시 `{}`) → `evaluateSessionCheck(payload)`(`deps` 미전달) → non-null이면 `fs.writeSync(1, JSON.stringify(output))` → `process.exit(0)`.
  - `emitIndeterminateBanner(reason)`: `[!CAUTION]` 배너로 `buildHookBannerSystemMessage`를 감싸 `fs.writeSync(1, ...)` 후 `process.exit(0)`.
  - 최하단: `await dispatchExecutionMode(resolveExecutionMode(), { runMain: main, onIndeterminate: emitIndeterminateBanner });`

### 3.3 `tests/workflow/helpers/WfSandbox.ts` — 샌드박스 경계 강화 및 `runLinkedAgyHook` 추가

> **쉬운 풀이:** Antigravity 훅 두 개가 디렉터리 링크를 통해 직접 실행되거나 표현식 없는 `-p --`로 실행될 때는 정상 동작하고, `-e`나 `-p`로 모듈을 불러올 때는 표준 입력을 건드리지 않고 export만 내놓는지를 격리된 가짜 홈과 런타임 경로 경계 안에서 검증하는 도우미를 추가한다.

대상 파일: [`tests/workflow/helpers/WfSandbox.ts`](../../../tests/workflow/helpers/WfSandbox.ts) (현재 1,034줄 → 약 1,120줄, `CSO_PATHS` 대상)

- **보안 경계 헬퍼 (`assertPathWithinSandbox`):**
  - `sandboxRootOf(dir)` 결과를 바탕으로 `candidatePath`의 논리 경로(`path.relative`)와 존재하는 가장 가까운 조상/자신의 실경로(`fs.realpathSync.native`)가 모두 `realpathSync.native(sandbox)` 내부에 속하는지 검사한다. `..` 또는 링크를 통한 외부 경로 이탈이거나, 조상 탐색 중 `ENOENT` 외 오류(권한·링크 해석·끊어진 링크 등)로 실경로를 확정할 수 없으면 즉시 예외를 던진다.
  - 공용화할 `prepareAgyGateInvocation`에서 `opts.cwd`가 **이미 존재하는 경우에도** `assertPathWithinSandbox`를 반드시 통과시켜 기존 경계 공백을 닫는다.
- **신규 타입 및 런타임 허용 목록:**
  - `export type LinkedAgyHookName = 'gate-scripts-agy' | 'session-check-agy';`
  - `export type LinkedAgyHookMode = 'direct' | 'import-eval' | 'import-print';`
  - `export type LinkedAgyDirectPrefix = 'short-print-dashdash' | 'long-print-dashdash';`
  - 런타임 고정 맵/집합:
    - `LINKED_AGY_HOOK_PATHS: Record<LinkedAgyHookName, readonly [string, string, string]>` (고정 경로 세그먼트, `Object.hasOwn` 검증)
    - `ALLOWED_LINKED_AGY_MODES: ReadonlySet<string>`
    - `DIRECT_PREFIX_ARGS: Record<LinkedAgyDirectPrefix, readonly string[]>` (`['-p', '--']`, `['--print', '--']`, `Object.hasOwn` 검증)
- **`runLinkedAgyHook(repo, hookName, mode, opts = {})`:**
  1. `repo`의 샌드박스 소속을 `assertPathWithinSandbox`로 확인하고 `hookName` · `mode` · `opts.directPrefix`를 런타임 허용 목록으로 검증한다.
  2. `sandbox` 안에 `ROOT`를 가리키는 디렉터리 링크(`win32` `'junction'` / POSIX `'dir'`)를 만들고 고정 경로 맵으로 `<alias>/.agents/hooks/<hookName>.mjs`를 구성한다.
  3. `'direct'` 모드: `prepareAgyGateInvocation` 또는 `prepareAgySessionCheckInvocation`으로 입력·환경을 구성하고 `[...(prefixArgs), entry]`를 `spawnSync(..., { timeout: 15_000 })`로 실행한다(`if (r.error) throw r.error`).
  4. `'import-eval'` (`-e`) · `'import-print'` (`-p`) 모드:
     - 샌드박스 내부에 빈 가짜 홈 디렉터리(`fakeHome`)를 생성해 `HOME: fakeHome, USERPROFILE: fakeHome`을 주입한다(I3).
     - `opts.stdinInput ?? JSON.stringify({ sentinel: 'import-stdin-intact', hook: hookName })`를 표준 입력으로 전달한다.
     - `'import-eval'`: `['--input-type=module', '-e', snippet, entry]` — `await import(...)` 직후 `fs.readFileSync(0, 'utf8')`를 읽어 `{ exports, stdin }` JSON 한 줄 출력.
     - `'import-print'`: `['-p', expr, entry]` — 쉼표 표현식 `(import(...).then(...), 'AGY_PRINT_IMPORT_OK')`로 순서 무관하게 정확히 2줄(`'AGY_PRINT_IMPORT_OK'` 1줄 + `{ exports, stdin }` JSON 1줄) 출력(I2 · R-I1).
     - `timeout: 15_000` 및 `if (r.error) throw r.error` 적용.

### 3.4 대상 테스트 2개 파일 전환 및 C1 · C2 · I4~I7 · M1~M3 검증 보강

> **쉬운 풀이:** 두 테스트 파일에서 130번 띄우던 자식 프로세스를 방금 분리한 평가 함수 직접 호출로 옮겨 속도를 크게 줄이면서도, 6개 단계 전수 상태 로딩 스모크, 링크·`-p --` 직접 실행, stdin 미소비 import, 지연 평가·후속 I/O 0회, 비신뢰 페이로드 무시까지 보안 회귀망을 오히려 더 촘촘하게 만든다.

#### 1) `tests/workflow/HookBlockAssetMeta.test.ts` (§4: Windows 92회 → 26회, POSIX 82회 → 22회)

- **§1~3 (L89~140) · §5 Codex 패치 게이트 (L715~823):** 변경 없음.
- **§4 단위 전환 (`evaluateGateScripts` · `editDenialReasonForFile` · `GateDenyError` · `loadPhase`, 전수 `expectMetaDenialMessage` 독립 단언):**
  - **7개 `ALL_PHASES` × 2경로(14쌍):** `evaluateGateScripts` + `loadPhase` 스파이로 14쌍 전수 `expectMetaDenialMessage` 독립 단언 및 `loadPhase` **0회 호출** 검증. 대표 2쌍(`implementation` 파일 `.meta` + `planning` 디렉터리 `.meta`) 실 CLI 2훅 동치 스모크(4회) 유지.
  - **Claude `Write`/`Edit`/`MultiEdit` 3종 `runLinkedGateHook`:** 3회 유지.
  - **Antigravity 5개 도구명/키:** 5종 전수 `evaluateGateScripts` 검증(`expectMetaDenialMessage` 독립 단언) + 대표 1건(`write_to_file` / `TargetFile`) 실 CLI 스모크(1회) 유지.
  - **절대 경로·`..`·대소문자·플랫폼 구분자(Win 5 / POSIX 4):** 전수 `editDenialReasonForFile` + `evaluateGateScripts` 검증 + 대표 1쌍(`game/assets/scripts/../art.meta`) 실 CLI 2훅 스모크(2회) 유지.
  - **심볼릭 링크·junction 우회(5케이스 + 역방향 1케이스):** 실제 `createRepoLinkAlias`·`fs.symlinkSync` 임시 폴더에서 `editDenialReasonForFile` + `evaluateGateScripts` 모킹 없이 전수 검증 + 대표 1쌍(루트 별칭 + 안→밖 조합) 실 CLI 2훅 스모크(2회) 유지.
  - **끊어진 링크 + 기존 `.meta` 하드 링크(2케이스):** 실제 임시 폴더 `editDenialReasonForFile` + `evaluateGateScripts` 전수 검증 + 대표 1쌍(하드 링크) 실 CLI 2훅 스모크(2회) 유지.
  - **끊어진 파일 링크 + Windows UNC/모호 경로:** 기존 순수 단위 유지 + Windows 호스트 UNC 실 CLI 2훅 스모크 1쌍(Win 2회 / POSIX 0회) 유지.
  - **디렉터리 링크 뒤 `..`:** 실제 임시 폴더에서 Windows(상쇄 허용 + 링크 안쪽 차단 + 일반 `..` 허용)·POSIX(순차 차단 + 일반 `..` 허용)를 `editDenialReasonForFile` + `evaluateGateScripts`로 전수 검증 + 대표 1쌍(`viaLinkParent`) 실 CLI 2훅 스모크(2회) 유지.
  - **공백/빈 경로 + 복수 키 최초 차단(I6):**
    - 빈 경로, 공백 `' '`, 배열 JSON `[]` 형식 오류 차단, 복수 키(`Path: 'docs/note.md'`, `TargetFile: 'game/assets/scripts/Foo.ts.meta'`, `file_path: '.claude/workflow-state.json'`)를 `evaluateGateScripts`로 검증.
    - 복수 키 테스트는 `editDenialReasonForFile` 스파이로 **호출 경로 순서 `['docs/note.md', 'game/assets/scripts/Foo.ts.meta']` 및 정확한 호출 횟수 2회**(세 번째 `.claude/workflow-state.json` 미호출)를 단언한다(I6-1).
    - 빈 경로 실 CLI 2훅 스모크 1쌍(2회) 유지.
  - **Windows 로컬 링크→UNC + 순환 junction `loadPhase`:** 순환 junction `loadPhase` 실제 임시 폴더 `evaluateGateScripts` 검증 + Windows 실 CLI 2훅 스모크 1쌍(Win 2회 / POSIX 0회) 유지.
  - **`GateDenyError` 지연 평가 · 후속 I/O 0회 · 통합 전파 · 내부 예외 분리(I5 · I6):**
    - `.claude/workflow-state.json` · `.meta` · 일반 문서(`docs/note.md`)에서 `loadPhase` 스파이 0회 호출, 잠긴 코드(`game/assets/scripts/Player.ts`)에서 1회 호출 단언.
    - `loadPhase(root, io)` 단위: `assertSafePathChain` 실패 시 `existsSync` **0회** · `readFileSync` **0회**, `existsSync: () => false` 시 `readFileSync` **0회** 단언(I6-2).
    - 실제 `loadPhase(root, io)` → 실제 `editDenialReasonForFile` → `evaluateGateScripts` 통합 단위 테스트로 상태 파일 경로 체인 오류·누락·손상 3종이 `GateDenyError`를 통해 정확한 차단 사유로 반환됨을 검증(I6-3).
    - 일반 `Error('internal-db-secret')` 및 `Object.assign(new Error('forged-secret'), { name: 'GateDenyError' })` 위장 객체 모두 원본 문구를 노출하지 않고 고정 안전 사유를 반환함을 검증(I6-5).
    - 손상 상태 파일에서 `.meta` 사유가 우선함을 실 CLI 2훅 스모크 1쌍(2회) 유지.
  - **비대상 `.meta`·비코드 6개 경로 허용:** 6개 경로 전수 `editDenialReasonForFile` + `evaluateGateScripts`(`null`) 검증 + 대표 1쌍(`game/assets.meta`) 실 CLI 2훅 스모크(Claude `runGateHook` `null` 반환, Agy `status === 0` 및 `stdout === ''` 직접 단언, R-M3) 유지.

#### 2) `tests/workflow/GeminiCoexistenceCore.test.ts` (§1~3: 32회 → 23회, §5: 6회 → 6회)

- **§4 (`human-gates-agy.mjs`, 4회) · §6 (`CSO_PATHS`):** 변경 없음.
- **§1~3 `gate-scripts-agy.mjs` (32회 → 23회):**
  - **6개 phase × 11경로 66쌍 단위 매트릭스:** 기존 `editDenialReasonForFile` 66쌍에 `evaluateGateScripts` 66쌍 검증을 추가한다.
  - **대표 2훅 동치 스모크 (20회 → 14회, 7쌍 — I5 반영):**
    - 6개 `DELIVERED_PHASES` 전수 실제 `loadPhase` 호출 6쌍: `planning`(코드 차단), `qa-setup`(테스트 허용), `implementation`(`.agents/hooks.json` 허용), `verification`(`GEMINI.md` 허용), `user-verification`(테스트 차단), `pr-ready`(코드 차단).
    - 상태 파일 상시 차단 2훅 동치 1쌍: `implementation`(`.claude/workflow-state.json` 차단).
  - **`.agents/` 하위 cwd + `CLAUDE_PROJECT_DIR` 미설정 (2회 유지):** 차단 1회 + 일반 문서 허용 빈 stdout 1회 실 CLI 검증.
  - **심볼릭 링크 별칭 · 빈 `Path` 폴백 · 상태 파일 누락/손상 · 5개 도구명/키 · 비신뢰 경계 (9회 → 0회, 단위 전환 + I6-4 · I7 보강):**
    - alias · 빈 `Path` 폴백 · 5개 도구명/키 모두 단순 `decision === 'deny'`가 아니라 **대상 경로 문자열과 `phase="planning"` 고유 사유**를 단언(I6-4).
    - `workspacePaths[0]` vs `cwd` 우선순위(서로 다른 phase 저장소 2개 대조)와 `workspacePaths` 비어 있을 때 `cwd` 폴백 검증(I7).
    - 페이로드 동명 필드(`deps`, `loadPhase`, `editDenialReasonForFile`) 무시 검증(I7).
    - `rawStdin: '{invalid-json'` 파싱 실패 fail-closed는 실 CLI 스모크 **1회** 유지.
  - **C1 · C2 직접 실행 가드 단위 및 링크·print 실프로세스 검증 (신규 6회):**
    - 단위(`hasCodeEvaluationArg` · `resolveExecutionMode` · `dispatchExecutionMode`):
      - `hasCodeEvaluationArg`: `-e`/`--eval`/`--eval=`/`-pe` → `true`, `-p "expr"`/`--print "expr"`/`--print=1 "expr"` → `true`, `-p`/`--print`/`--print=1` 단독(뒤 없음) 또는 뒤에 `--no-warnings`·`--title`·`--` → `false`, `--` 이후 `-e` → `false`.
      - `resolveExecutionMode`: `path.relative` 일치(`'direct'`), `realpathNative` 일치(`'direct'`) 및 불일치(`'imported'`), `realpathNative` `EPERM` 시 `realpath` 폴백 성공(`'direct'` / `'imported'`), 양쪽 `EPERM` · 양쪽 `ENOENT` · `ENOTDIR` · 혼합 오류(`native` `ENOENT` + `fallback` `EPERM`) · `hookFile` 자체 `realpath` 실패 · `metaUrl` 파싱 실패 → 모두 `'indeterminate'`(C2), `argv[1]` 부재/`'-'` 및 코드 평가 `execArgv` → `'imported'`.
      - `dispatchExecutionMode`: `'direct'` → `runMain` 1회, `'imported'` → 0회, `'indeterminate'` → `onDeny` 1회(`⛔ [GATE]`)·`runMain` 0회.
    - 실프로세스(`runLinkedAgyHook('gate-scripts-agy', ...)`, **6회**):
      1. `'direct'` 차단 1회(`planning` + 코드, `phase="planning"` 사유 단언)
      2. `'direct'` 허용 1회(`planning` + 문서, `stdout === ''`)
      3. `'direct'` + `directPrefix: 'short-print-dashdash'` (`node -p -- <entry>`) 차단 1회(실제 차단 사유 단언, C1)
      4. `'direct'` + `directPrefix: 'long-print-dashdash'` (`node --print -- <entry>`) 차단 1회(실제 차단 사유 단언, C1)
      5. `'import-eval'` (`-e`) 1회: `status === 0`, `stderr === ''`, 단일 JSON 출력, `exports` 함수 확인 + `stdin === sentinelStdin`(I3)
      6. `'import-print'` (`-p`) 1회: `status === 0`, `stderr === ''`, 순서 무관 정확히 2줄(`'AGY_PRINT_IMPORT_OK'` 1줄 + `{ exports, stdin }` JSON 1줄), `exports` 함수 확인 + `stdin === sentinelStdin`(I2 · I3 · R-I1)
  - **`WfSandbox` 런타임 허용 목록 및 샌드박스 경계 거부 회귀 검증 (R-I2, 추가 자식 프로세스 0회):**
    - 미등록 `hookName` · `mode` · `directPrefix` 전달 시 실행 전 예외.
    - `..`로 샌드박스를 이탈하는 `repo` · `cwd` 전달 시 실행 전 예외.
    - 이미 존재하는 외부 `cwd` 전달 시 실행 전 예외.
    - 외부를 가리키는 링크 아래 미생성 `cwd` 전달 시 디렉터리 생성 전 예외(외부 디렉터리 미생성 확인 포함).
    - 실경로를 확정할 수 없는 조상(끊어진 링크 아래 미생성 `cwd`) 전달 시 안전하게 예외.
    - 정상 샌드박스 내부 경로(`repo`, `path.join(repo, '.agents')`)는 통과.
- **§5 `session-check-agy.mjs` (6회 → 6회):**
  - **단위 매트릭스 (`evaluateSessionCheck` · `isProcessAlive` · `readLockContent` · `parseLockInfo` · `detectProductDir` · `findGbrainLockHolder` · `findMissingGstackSkills` · `resolveExecutionMode` · `dispatchExecutionMode` — I4 · I7 · R-I4 · R-M2 반영):**
    - `isProcessAlive(pid, killFn)`: 정상 `true`, `EPERM` `true`, `ESRCH` `false` 직접 검증(I4).
    - `readLockContent(homeDir, io)` + 실제 임시 홈: 디렉터리형 `.gbrain-lock/lock`, 파일형 `.gbrain-lock`, 빈 `.gbrain-lock` 디렉터리, `statSync`/`readFileSync` `EACCES` 예외 → 안전 `null` 반환 검증(I4).
    - 기존 통합 시나리오 2종 `evaluateSessionCheck` 단위 보존(R-I4): ① 종료된 프로세스(`kill`이 `ESRCH` 예외)의 오래된 락(`acquired_at` 120초 전)이 최종 `null`(무경고)로 이어짐, ② `antigravity-ide`에 필수 스킬이 설치된 실제 임시 홈 + `transcriptPath`가 `antigravity-ide`를 가리킬 때 최종 `null`(무경고) 반환.
    - 15초 유예 경계(14,999ms 무경고 vs 15,000ms 경고), 정상 `subcommand=serve` 출력 보존 vs 비허용 `'bad;inject'` 제거, 범위 밖 `acquired_at` 정화(I7).
    - `detectProductDir`: `transcriptPath` vs `artifactDirectoryPath` 충돌 시 `transcriptPath` 우선, 미등록 제품 경로(`~/.gemini/other/...`) `null` 반환 후 3종 제품 폴더 폴백(I7).
    - `workspacePaths[0]` vs `cwd` 우선순위 및 페이로드 동명 필드(`deps`·`homeDir`·`nowMs`·`isProcessAlive`·`readPhaseState`·`readLockContent`·`existsSync`) 무시 검증(I7).
    - 4종 phase 입력(`known` · `unknown` · `error` · `missing`)에 대한 3종 배너 출력 차이 검증(R-M2: `known` → ``현재 워크플로 상태: `phase=<name>` ``, `unknown`·`error` → `현재 워크플로 상태: (알 수 없는 phase)`, `missing` → 상태 줄 미포함).
    - `resolveExecutionMode` + `dispatchExecutionMode`의 `EPERM` 폴백·`ENOENT`/`ENOTDIR`/혼합 오류 `'indeterminate'` → `onIndeterminate` 1회 호출 검증(C1 · C2).
  - **대표 실프로세스 스모크 (`runAgySessionCheckHook` 2회 + `runLinkedAgyHook` 4회 = 6회):**
    1. 정상 환경(`gstackPresent: true, gbrainLockPid: null`): `status === 0`과 **`expect(res.stdout).toBe('')` 직접 단언(M3)**.
    2. 복합 경고(`gstackPresent: false, gbrainLockPid: 'self', gbrainLockAcquiredAtMs: Date.now() - 60_000`): `<hook-banner>` · `[!CAUTION]` · `gbrain` · `subcommand=serve` · `gstack` · `metadata === undefined` 검증.
    3. `runLinkedAgyHook(repo, 'session-check-agy', 'direct', { session: { gstackPresent: false, gbrainLockPid: null } })`: 링크 직접 실행 경고 배선 검증.
    4. `runLinkedAgyHook(repo, 'session-check-agy', 'direct', { directPrefix: 'short-print-dashdash', session: { gstackPresent: false, gbrainLockPid: null } })`: `node -p -- <entry>` 직접 실행 경고 배선 검증(C1).
    5. `runLinkedAgyHook(repo, 'session-check-agy', 'import-eval')` · `'import-print'`: `-e` · `-p` 링크 import 시 `status === 0`, `stderr === ''`, export 함수 확인 + `stdin === sentinelStdin` 보존 + 순서 무관 2줄(`'AGY_PRINT_IMPORT_OK'` 1줄 + JSON 1줄) 계약 검증(I2 · I3 · R-I1).

### 3.5 `qa-setup` RED 전략 (무방비 `await main()` 워커 종료 함정 회피 및 I3 강화)

현행 `gate-scripts-agy.mjs`와 `session-check-agy.mjs`는 직접 실행 가드 없이 최상위 `await main()`을 실행한다. 따라서 `qa-setup`에서 테스트 파일이 두 훅을 정적/동적으로 직접 `import`하면 Vitest 워커가 `main()`의 `process.exit(0)`에 의해 즉시 종료되거나 stdin 대기에 걸린다.

이를 피하면서 동작 계약과 stdin 미소비까지 검증하는 선명한 RED를 얻기 위해 아래 2단계로 진행한다.

1. **`qa-setup` 단계 (`tests/**` 편집 허용):**
   - [`tests/workflow/helpers/WfSandbox.ts`](../../../tests/workflow/helpers/WfSandbox.ts)에 `assertPathWithinSandbox`와 `runLinkedAgyHook`(가짜 홈 격리·`sentinelStdin` 전달·`timeout: 15_000`·`r.error` 전파 포함)을 구현한다.
   - [`tests/workflow/GeminiCoexistenceCore.test.ts`](../../../tests/workflow/GeminiCoexistenceCore.test.ts)에 두 훅의 링크 `import-eval` · `import-print` 동작 계약 테스트(4건)를 추가한다. 테스트는 `res.status === 0`, `res.stderr === ''`, 예상 출력 줄 수와 `parsed.exports`·`parsed.stdin === sentinelStdin`을 단언한다.
   - **독립 Vitest RED 선확인 후 `ready-impl` 실행 (R-I3):** `workflow.mjs`의 `ready-impl`은 대상 테스트 실패를 감지하는 즉시 `phase="implementation"`으로 전이하므로, 먼저 `pnpm exec vitest run tests/workflow/GeminiCoexistenceCore.test.ts --reporter=dot`을 독립 실행해 4개 링크 import 테스트가 타임아웃·문법 오류가 아니라 현행 두 훅의 가드 부재(`main()` 즉시 실행 → 차단 JSON 또는 빈 출력)로 인한 의도된 계약 불일치 RED임을 직접 확인한다. 그 직후 `pnpm wf ready-impl tests/workflow/GeminiCoexistenceCore.test.ts`를 실행해 `implementation`으로 전이한다.
2. **`implementation` 단계:**
   - 두 훅에 `resolveExecutionMode` 가드와 DI export를 구현한 직후, 두 테스트 파일에 정적 named import를 추가하고 단위 매트릭스·스모크 전환을 완료한다. `as any`나 타입 억제 주석 없이 `tsc -p tsconfig.tests.json --noEmit` 통과를 보장한다.

---

## 4. 변경 파일 목록 및 규모 점검 (M4 분할 재검토 포함)

| 구분 | 파일 경로 | 변경 유형 | 변경 내용 요약 | 예상 변경량 |
|---|---|---|---|---:|
| 프로덕션 훅 (1) | `.agents/hooks/gate-scripts-agy.mjs` | 수정 | `GateDenyError` · `hasCodeEvaluationArg` · `resolveExecutionMode` · `dispatchExecutionMode` · `loadPhase` · `extractTargetPaths` · `evaluateGateScripts` (`CSO_PATHS`) | ~115줄 |
| 프로덕션 훅 (2) | `.agents/hooks/session-check-agy.mjs` | 수정 | `hasCodeEvaluationArg` · `resolveExecutionMode` · `dispatchExecutionMode` · `isProcessAlive` · `readLockContent` · `parseLockInfo` · `detectProductDir` · `findGbrainLockHolder` · `findMissingGstackSkills` · `evaluateSessionCheck` (`CSO_PATHS`) | ~120줄 |
| 테스트 도우미 | `tests/workflow/helpers/WfSandbox.ts` | 수정 | `assertPathWithinSandbox` · `prepareAgyGateInvocation` · `prepareAgySessionCheckInvocation` · `runLinkedAgyHook` (`CSO_PATHS`) | ~85줄 |
| 테스트 (1) | `tests/workflow/HookBlockAssetMeta.test.ts` | 수정 | §4 프로세스 Win 92→26 / POSIX 82→22, `GateDenyError` 지연 평가·후속 I/O 0회·복수 키 2회 단언·위장 오류 분리·`expectMetaDenialMessage` 독립 단언 | ~100줄 (삭제 ~70줄, 순증 ~30줄) |
| 테스트 (2 · RED 소유) | `tests/workflow/GeminiCoexistenceCore.test.ts` | 수정 | `qa-setup` RED + §1~3 32→23(66쌍 `evaluateGateScripts` + 7쌍 동치 + C1/C2/I6/I7) + §5 6→6(I4/I7 단위 + `stdout === ''` + C1/C2 링크) | ~130줄 (삭제 ~60줄, 순증 ~70줄) |
| 세션 기록 | `docs/development/sessions/2026-12-24-f183b-2-gate-session-di-plan.md` | 신규 | 이 계획 문서 | — |
| `pr-ready` 상태 확정 | `docs/development/next-up.md` · `docs/development/backlog-implement-archive.md` | 수정(`pr-ready`) | `PR승인` 이후 `§0`에서 `F183b-2` 제거 및 아카이브 완료 1줄 추가 | — |

- **규모 및 추가 분할 재검토 (M4):** 핵심 변경 파일은 **5개**(작은 PR 기준 5~8개 충족), 프로덕션 변경량은 약 **235줄**, 테스트·도우미를 포함한 전체 변경량은 약 550줄(테스트 삭제분을 감안한 순증 약 420줄)이다. 변경 줄수가 테스트 보강분(C1·C2·I4~I7) 때문에 300~400줄 권장선을 소폭 웃돌지만, `gate-scripts-agy`와 `session-check-agy`를 추가 2분할(`F183b-2a`·`F183b-2b`)하면 동일한 `resolveExecutionMode` 계약과 `WfSandbox.ts` · `GeminiCoexistenceCore.test.ts`를 연속 두 PR에서 중복 편집하고 리뷰·검증 파이프라인을 두 번 돌려야 한다. 두 훅이 "직접 실행 가드가 없는 훅 2종에 동일 3단 fail-closed 가드와 링크 헬퍼 도입"이라는 단일 관심사에 응집되어 있으므로, 불필요한 장황함을 줄여 단일 슬라이스(`F183b-2`)로 유지한다.

---

## 5. 검증 체크리스트

`game/**` 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-qa "gate-scripts-agy·session-check-agy 가드·DI 분리 및 워크플로 테스트 정리 전용(game/** 변경 없음)"`으로 QA 문서를 생략하고, 검증 단계에서 아래 항목을 확인한다.

1. [ ] `qa-setup` RED 확인 (R-I3): `WfSandbox.ts`와 `GeminiCoexistenceCore.test.ts`의 4개 링크 import 테스트 추가 후 **먼저 `pnpm exec vitest run tests/workflow/GeminiCoexistenceCore.test.ts --reporter=dot`을 독립 실행**해 타임아웃·문법 오류가 아니라 가드 부재로 인한 `sentinelStdin`/export 계약 불일치 RED임을 직접 확인한 뒤, `pnpm wf ready-impl tests/workflow/GeminiCoexistenceCore.test.ts`로 `implementation`에 전이한다.
2. [ ] C1 · C2 · R-I1 · R-I2 직접 실행 가드·fail-closed·샌드박스 경계 확인:
   - `hasCodeEvaluationArg`가 `-e`/`--eval`/`-pe`와 코드 동반 `-p`/`--print`만 `true`로, 표현식 없는 `-p`/`--print`/`--print=` + 옵션/`--`는 `false`로 판별한다.
   - `resolveExecutionMode`가 `path.relative` → `realpathSync.native` → `realpathSync` 3단 폴백을 수행하고, 양쪽 `EPERM` · 양쪽 `ENOENT` · `ENOTDIR` · 혼합 오류 · `hookFile` 해석 실패에서 모두 `'indeterminate'`를 반환한다.
   - `gate-scripts-agy` `'indeterminate'`는 `deny(...)`, `session-check-agy` `'indeterminate'`는 `[!CAUTION]` 경고 배너를 호출한다.
   - `runLinkedAgyHook`으로 두 훅의 `'direct'`, `-p --`, `--print --`(`gate-scripts-agy`), `'import-eval'`, `'import-print'`(순서 무관 2줄: `'AGY_PRINT_IMPORT_OK'` 1줄 + `{ exports, stdin }` JSON 1줄 + `sentinelStdin` 보존 + 가짜 홈 격리)가 모두 통과한다.
   - `WfSandbox` 런타임 허용 목록(미등록 `hookName`·`mode`·`directPrefix`) 및 `assertPathWithinSandbox` 거부 5종(`..` 이탈 `repo`/`cwd`, 기존 외부 `cwd`, 외부 링크 아래 미생성 `cwd`, 끊어진 링크 조상) + 정상 내부 경로 허용 회귀 테스트가 모두 통과한다.
3. [ ] I5 · I6 `GateDenyError` 지연 평가 및 오류 분리 확인:
   - `.meta` · `.claude/workflow-state.json` · 일반 문서에서 `loadPhase` 0회 호출, 잠긴 코드에서 1회 호출.
   - `loadPhase(root, io)` 경로 체인 실패 시 후속 `existsSync`/`readFileSync` 0회, 파일 부재 시 `readFileSync` 0회.
   - 실제 `loadPhase` → `editDenialReasonForFile` → `evaluateGateScripts` 통합 전파 확인.
   - 복수 키 최초 차단 호출 순서·정확한 2회 단언, alias·빈 `Path`·5개 도구명 고유 사유 단언, `name: 'GateDenyError'` 위장 일반 `Error` 안전 사유 분리 확인.
   - `HookBlockAssetMeta.test.ts` 모든 `.meta` 차단 검증에 `expectMetaDenialMessage` 독립 단언 적용, 비대상 허용 스모크는 Claude `null` · Agy `stdout === ''` 구분 단언(R-M3).
4. [ ] I4 · I7 · R-I4 · M3 · R-M2 `session-check-agy` 및 비신뢰 경계 확인:
   - `isProcessAlive(pid, killFn)` 정상/`EPERM`/`ESRCH` 분류, 실제 임시 홈 디렉터리형/파일형/빈 디렉터리 락 및 I/O 예외 안전 반환 검증.
   - 기존 통합 시나리오 2종(`ESRCH` 종료 프로세스 오래된 락 무경고, `antigravity-ide` 정상 스킬 설치 무경고)을 `evaluateSessionCheck` 단위로 보존 검증.
   - 두 훅 모두 페이로드 동명 필드 무시, `workspacePaths[0]` vs `cwd` 우선순위, `transcriptPath` vs `artifactDirectoryPath` 충돌·미등록 제품 경로, 4종 phase 입력→3종 배너 출력 차이, 정상 `subcommand=serve` 보존 확인.
   - `GeminiCoexistenceCore.test.ts` §5 정상 환경 실 CLI 스모크에서 `expect(res.stdout).toBe('')` 직접 단언 확인.
5. [ ] M1 · M2 · I5 프로세스 수 및 성능 실측: `HookBlockAssetMeta` §4 Win 26회(POSIX 22회), `GeminiCoexistenceCore` §1~3 23회(6개 phase 전수 `loadPhase` 6쌍 + 상태 파일 1쌍 포함) · §5 6회 확인 후, 대상 2개 파일 병렬·`tests/workflow`·전체 `vitest`(66개 파일) 3회 반복 측정 중앙값을 §7에 기록한다.
6. [ ] `pnpm wf start-verification` 통과(`biome` · `tsc`[`tsconfig.tests.json` 포함] · `vitest` 전체 66개 파일 통과 및 `verification` 진입) 및 `pnpm wf status` 적용 판정 확인(`cso: 선택(요청 시 · .agents/hooks/gate-scripts-agy.mjs 외 2건 — .agents/hooks/session-check-agy.mjs, tests/workflow/helpers/WfSandbox.ts 포함)`, `qa: 해당 없음`).
7. [ ] `verification` 진입 후 정본 무변경 사유를 `pnpm wf canon-skip`으로 기록하고 `pnpm wf check-links` 통과를 확인한다.
8. [ ] 독립 코드 리뷰 수행(`gpt` 확정 시 `codex exec`), 결과 문서(`docs/qa/f183b-2-gate-session-di-review-issues.md`) 기록, `pnpm wf pass review` 통과. (보안 점검 `/gstack-cso`는 사용자 요청 시 실행.)

---

## 6. 독립 설계 리뷰(GPT) 반영 내역 및 코드 리뷰어 선택

- **1차 독립 설계 리뷰 완료 (`gpt-6.3-astra`, `high`, 2026-12-24, 판정: 수정 후 재검토 → 전 14건 반영):**
  - **C1 (Critical):** `execArgv`에 `-p`·`--print`가 있으면 무조건 `'imported'`로 판정해 `node -p -- <entry>` · `node --print -- <entry>` 직접 실행이 무음 허용되는 fail-open 결함을 지적받아, Node.js v22.17.0에서 전 조합을 실측한 뒤 `hasCodeEvaluationArg(execArgv)`로 `-p`/`--print`/`--print=` 뒤에 `-`로 시작하지 않는 코드 인자가 실제로 뒤따를 때만 평가 모드로 판정하도록 수정하고 `-p --` · `--print --` 실프로세스 차단 테스트를 추가했다.
  - **C2 (Critical):** `resolvedEntry`의 `ENOENT`·`ENOTDIR`를 `'imported'`로 확정하면 링크 직접 실행 직후 링크 삭제(TOCTOU) 시 편집 잠금이 무음 허용되는 결함을 지적받아, 명시적 비직접 실행 근거 외의 모든 `realpath` 2·3단 실패(오류 종류 무관)를 `'indeterminate'`로 통일하고 단위 테스트에 양쪽 `ENOENT`·`ENOTDIR`·혼합 오류·`hookFile` 실패를 모두 추가했다.
  - **I1 (Important):** `runLinkedAgyHook`의 유니언 타입만으로는 런타임 제한이 없고 `sandboxRootOf`·기존 `cwd` 준비가 `..` 및 링크 이탈을 못 막는 점을 지적받아, 런타임 허용 목록(`LINKED_AGY_HOOK_PATHS` · `ALLOWED_LINKED_AGY_MODES` · `DIRECT_PREFIX_ARGS`)과 정규화·실경로 기반 `assertPathWithinSandbox`를 도입했다.
  - **I2 (Important):** `-p` 동적 import 시 Node가 `Promise { undefined }`를 함께 출력해 stdout 계약이 불안정한 점을 지적받아, 쉼표 표현식 센티널 `'AGY_PRINT_IMPORT_OK'`를 실측 확인하고 정확히 2줄(`'AGY_PRINT_IMPORT_OK'` + JSON) 및 `status === 0`·`stderr === ''` 엄격 단언으로 보강했다.
  - **I3 (Important):** 링크 import RED가 stdin 미소비를 증명하지 못하고 `session-check-agy` 가드 부재 시 실제 홈을 읽을 수 있는 점을 지적받아, 식별 가능한 `sentinelStdin` 미소비 재읽기 검증, 두 import 모드 격리 가짜 홈(`HOME`/`USERPROFILE`), `timeout: 15_000`·`r.error` 처리, RED 원시 실패 사유 직접 확인을 추가했다.
  - **I4 (Important):** `isProcessAlive`·`readLockContent` 상위 목이 실제 `EPERM` 오류 분류와 디렉터리/파일형 락 `statSync` 분기를 건너뛰는 점을 지적받아, `isProcessAlive(pid, killFn)` 하위 `kill` DI와 실제 임시 홈 기반 `readLockContent` 테스트를 추가했다.
  - **I5 (Important):** 대표 6쌍 중 `implementation`(상태 파일)·`pr-ready`(일반 문서)가 `loadPhase`를 호출하지 않아 실 phase 로딩 커버리지가 줄어드는 점을 지적받아, 두 대표 경로를 `.agents/hooks.json`과 `game/assets/scripts/logic/Foo.ts`로 교체하고 상태 파일 상시 차단 2훅 동치 1쌍을 별도 추가했다(총 7쌍 14회).
  - **I6 (Important):** 복수 키 3회 호출 누락, `loadPhase` 후속 I/O 누출, 통합 전파 부재, 고유 사유 미단언, `name: 'GateDenyError'` 위장 일반 오류 5가지 거짓 초록 경로를 지적받아 5대 단언을 §3.4와 §5에 모두 반영했다.
  - **I7 (Important):** 페이로드 동명 필드 무시, `workspacePaths[0]` vs `cwd` 우선순위(및 `resolveRoot` 신뢰 범위 비확대 명시), `transcriptPath` vs `artifactDirectoryPath` 충돌·미등록 제품 경로, 4종 phase 배너 차이, 정상 `subcommand=serve` 보존을 단위 검증에 추가했다.
  - **M1~M5 (Minor):** 대상 절 vs 두 파일 전체 합계 분리(M1), 선행 문서 24회 오기 정정 근거 명시(M2), CSO 대상 `WfSandbox.ts` 포함 명시(M3), 변경량 재산정 및 단일 슬라이스 유지 근거 명시(M4), 배열 JSON 입력의 사유 변경 명시(M5)를 모두 반영했다.
- **2차 독립 설계 재리뷰 완료 (`gpt-6.3-astra`, `medium`, 2026-12-24, 판정: Critical 0건 · 잔여 4건 반영 후 승인 권고 → 전 7건 반영 완료):**
  - **C1 · C2 해소 확인:** 1차 리뷰의 Critical 2건 모두 실제 Node.js v22.17.0 재실측으로 해소 확인.
  - **R-I1 (Important):** `'import-print'` 2줄 출력의 상대적 순서 의존성을 제거해 "순서 무관 정확히 2줄(센티널 `'AGY_PRINT_IMPORT_OK'` 1줄 + `{ exports, stdin }` JSON 1줄)"로 계약 확정.
  - **R-I2 (Important):** `assertPathWithinSandbox` 조상 탐색 중 비-`ENOENT` 오류 거부 명시 및 `WfSandbox` 런타임 허용 목록·경계 거부 6종 회귀 테스트 추가.
  - **R-I3 (Important):** `workflow.mjs`의 `ready-impl`이 RED 감지 즉시 `implementation`으로 전이하므로, 독립 `vitest` RED 사유 확인을 `pnpm wf ready-impl` 실행 앞 단계로 배치.
  - **R-I4 (Important):** 기존 `GeminiCoexistenceCore.test.ts` §5의 종료 프로세스 오래된 락 무경고와 `antigravity-ide` 정상 스킬 설치 무경고 2건을 `evaluateSessionCheck` 통합 단위 테스트로 명시 보존.
  - **R-M1~R-M3 (Minor):** `directPrefix` `Object.hasOwn` 표기 통일(R-M1), 4종 phase 입력→3종 배너 출력 명시(R-M2), 비대상 허용 2훅 스모크 Claude `null` · Agy `stdout === ''` 구분 명시(R-M3) 반영 완료.
- **독립 코드 리뷰어 권장:** **`gpt`** (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`) — `CSO_PATHS` 보안 경계 훅 2개(`.agents/hooks/gate-scripts-agy.mjs` · `session-check-agy.mjs`)와 `WfSandbox.ts`의 직접 실행 가드 fail-closed 경계, `GateDenyError` 지연 평가, 링크 헬퍼 보안·정합성을 교차 모델로 검증한다.

---

## 7. 구현 후 성능 실측 결과 (2026-12-24, Windows)

동일 환경(Windows)에서 구현 직후 3회 반복 측정한 결과의 중앙값이다. 대상 두 파일 모두 단일 파일 3초 경고선 이내로 내려왔다.

| 측정 범위 | 기준선 (`c2edc20`) | 구현 후 3회 측정 | 중앙값 | 증감 |
|---|---|---|---|---|
| `HookBlockAssetMeta.test.ts` (단일 1회) | `tests 3.24s` | `tests 1.10s` (벽시계 `1.54s`) | `tests 1.10s` | **-2.14s (-66.0%)** |
| `GeminiCoexistenceCore.test.ts` (단일 1회) | `tests 1.82s` | `tests 1.63s` (벽시계 `2.08s`) | `tests 1.63s` | **-0.19s (-10.4%)** |
| 대상 2개 파일 병렬 (116개 테스트) | 벽시계 `3.68s` / `tests 5.08s` | `2.09s (2.73s)` · `2.08s (2.80s)` · `2.01s (2.70s)` | 벽시계 `2.08s` / `tests 2.73s` | 벽시계 **-1.60s (-43.5%)** / CPU **-2.35s (-46.3%)** |
| `tests/workflow` (19파일 · 1,101개 테스트) | 벽시계 `19.64s` / `tests 109.77s` | `14.18s (67.84s)` · `13.78s (64.82s)` · `13.78s (64.91s)` | 벽시계 `13.78s` / `tests 64.91s` | 벽시계 **-5.86s (-29.8%)** / CPU **-44.86s (-40.9%)** |
| 전체 `vitest` (66파일 · 2,217개 테스트) | 벽시계 `23.32s` / `tests 128.12s` | `17.39s (81.63s)` · `19.72s (99.07s)` · `18.04s (89.95s)` | 벽시계 `18.04s` / `tests 89.95s` | 벽시계 **-5.28s (-22.6%)** / CPU **-38.17s (-29.8%)** |

- **구현 중 추가 보완 사항:** `WfSandbox.ts`의 `assertPathWithinSandbox`가 `realpathSync.native`에서 `ENOENT`가 반환됐을 때 `lstatSync`를 확인하지 않아 끊어진 심볼릭 링크/junction을 미생성 경로로 오인해 `mkdirSync`까지 진입하는 경계 공백을 신규 R-I2 테스트가 잡아냈다. `ENOENT` 시 `lstatSync`로 실존 항목(끊어진 링크) 여부를 확인해 즉시 거부하도록 수정했다. 또한 `tsconfig.tests.json`의 `lib` 타깃 호환과 Biome `noPrototypeBuiltins` 경고를 동시에 만족시키기 위해 `LINKED_AGY_HOOK_PATHS`·`DIRECT_PREFIX_ARGS`를 `Map`으로 구현했다.
- **참고:** 후속 `F183b-3`(`thinking-gate-agy` 평가·캐시 분리 및 `AgyHookUxPolish` §5 정리)와 `F183c`(산문 grep 정리·대형 테스트·도우미 분할)를 이어가면 전체 `vitest` 15초 경고선 달성을 재평가할 수 있다.
