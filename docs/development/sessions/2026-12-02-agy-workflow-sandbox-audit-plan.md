# Antigravity 워크플로우 샌드박스 라우팅 및 gbrain 일괄 요약 동기화

- **날짜:** 2026-12-02
- **브랜치:** `feat/agy-workflow-sandbox-audit`
- **상태:** 계획 중
- **정본:** [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) — gbrain 색인 갱신 절차를 단일 스크립트(`.claude/lib/gbrain-sync.mjs`) 1회 요약 실행으로 통합한다. Antigravity 워크플로우 명령의 샌드박스 라우팅 규칙은 루트 `GEMINI.md` 「Antigravity 환경 보정」에 반영한다.

---

## 1. 목표와 배경

PR #111 머지 과정에서 두 가지 운영 마찰과 토큰 낭비가 실측되었다.

1. **확정 실패 명령의 샌드박스 헛시도 반복:** Windows 터미널 샌드박스에서 100% 실패하는 명령(`pnpm`, `tsc`, `vitest`, `biome`, Git Bash, 로컬 `git` 쓰기, 원격 `git`, `gh`, `gstack-cso`, `gbrain`)을 매번 샌드박스에서 먼저 시도해 오류 로그(예: `approve-pr` 1회당 11.7KB)와 재시도 왕복 턴을 낭비했다.
2. **머지 직후 `gbrain` 갱신의 5~6회 확인창·재잠금·9KB 출력 누적:** 상태 조회 → `Stop-Process` → 문서 동기화 → 자동 재기동 재잠금 시 재종료 → 코드 동기화 → 상태 확인까지 최대 7번 왕복하며 진행률 55줄·경고 19줄(약 9.2KB ≈ 3,000토큰)이 컨텍스트에 누적되었고, PID가 매번 달라 `Always allow`도 걸리지 않았다.

이번 슬라이스는 **최소 파일(4개)**로 두 문제를 동시에 해결한다.

### 이번 슬라이스에 포함되는 것 (4개 파일 — 신설 2, 수정 2)
1. **`.claude/lib/gbrain-sync.mjs` (신설):** 단일 파일 CLI 겸 모듈(`// @ts-check`). `biome.json`과 `tsconfig.tests.json`(`.claude/lib/**/*.mjs`)의 검사 대상에 자동 포함된다. `gbrain serve` 안전 종료 → 문서 `--full` → 코드 `--full`(재잠금 자동 재시도) → `sources status` 확인을 1회 호출로 수행하고, 성공 시 진행률·경고를 걸러 **핵심 5줄(~350B)만 요약 출력**한다.
2. **`tests/workflow/AgyWorkflowSandboxAudit.test.ts` (신설):** `gbrain-sync.mjs` 단위 테스트(PID 검증·교차 확인·우아한 종료·재잠금 재시도·5줄 요약·fail-closed)와 실물 `GEMINI.md` 정합 테스트.
3. **`GEMINI.md` (수정):** 「Antigravity 환경 보정」에 5번 항목(실측 기반 워크플로우 샌드박스 라우팅 + `node .claude/lib/gbrain-sync.mjs` 안내, ~550B 추가)을 반영해 24,000B 상한(`ClaudeMdSplit.test.ts`) 여유를 유지한다(현재 20,406B → 예상 ~21,000B).
4. **`docs/development/spec/ops-gbrain.md` (수정):** 이력 줄과 §6.2에 `node .claude/lib/gbrain-sync.mjs` 1회 실행 절차를 반영한다(기존 수동 절차는 원리·폴백 설명으로 유지).

### 이번 슬라이스 범위 밖
- **Phase 1b (`feat/gemini-thinking-context-guard`):** 단계별 최소 생각 레벨(`planning`은 `xhigh` 등) 및 컨텍스트 감시 훅. 이 슬라이스 직후 진행한다.
- **Phase 1c (`feat/wf-reviewer-and-ops`):** 리뷰어 스위칭 CLI 및 운영 정본(`ops-environment.md`·`ops-skill-routing.md`) 일괄 갱신.
- **이 슬라이스가 닫는 백로그 항목:** 없음. `F85`·`F86`은 별도 과제로 열어 둔다.

---

## 2. Windows 샌드박스 실측 근거 (2026-12-02)

`feat/agy-workflow-sandbox-audit` 브랜치에서 9단계 워크플로우 전체 명령을 Windows 샌드박스(`BypassSandbox: false`)로 직접 실행해 아래 결과를 확정했다.

| 명령 | 종료 코드 | 실측 결과 | 근본 원인 |
|---|---|---|---|
| `git status --short` (읽기) | `0` | 통과 | 워크스페이스 읽기 허용 |
| `node .claude/workflow.mjs status` · `check-meta` · `check-docs` | `0` | 통과 | 순수 Node + git 읽기만 사용 |
| `pnpm wf status` | `1` | `EPERM: realpath 'node_modules'`, `.npmrc` 읽기 거부 | Windows 샌드박스가 홈 `.npmrc` 및 pnpm junction `realpath` 차단 |
| `node node_modules/typescript/bin/tsc ...` | `2` | `TS7006` 대량 발생 (`vitest` 타입 미인식) | `pnpm`을 안 거쳐도 `node_modules/.pnpm` 심볼릭 링크 해석 실패 |
| `node node_modules/vitest/vitest.mjs run ...` | `1` | `tryFsResolve` 실패 (`1 error`) | 동일 (`node_modules/.pnpm` 경로 해석 실패) |
| `.\node_modules\@biomejs\biome\bin\biome --version` | `1` | `Access is denied` | `node_modules` 내 네이티브 바이너리 실행 차단 |
| `node .claude/workflow.mjs check-links` | `1` | 내부 `vitest` 실행 실패 | 내부에서 `pnpm exec vitest run` 호출 |
| `node .claude/workflow.mjs start <feature>` · `git add` · `git commit` | `1` | `Unable to create '.git/index.lock': Permission denied` | Windows 샌드박스의 `.git/` 쓰기 보호 |
| `& "C:\Program Files\Git\bin\bash.exe" -lc "echo ok"` | `-1073741502` | `NtCreateDirectoryObject(\BaseNamedObjects\msys-2.0...): 0xC0000022` | MSYS2 커널 네임드 오브젝트 생성 차단 |
| `gstack-cso-launcher.exe doctor --repo F:\work\monster` | `0` (기능 실패) | `static-snapshot: missing ("Repository path is missing or unreadable")` | 저장소 밖 private 디렉터리(`~/.gstack`) 및 스냅샷 접근 차단 |
| `git push` · `gh pr ...` | `1` | `getaddrinfo` 실패, `gh/config.yml` 접근 거부 | 네트워크 + 워크스페이스 밖 `AppData` 차단 |
| `bun ~/gbrain/src/cli.ts ...` | `1` | `CouldntReadCurrentDirectory` / 외부 DB·Ollama 차단 | 워크스페이스 밖 경로(`~/gbrain`, `~/.gbrain`) + 로컬 네트워크 차단 |

---

## 3. 설계

### 3.1 쉬운 풀이 (이 슬라이스가 끝나면 달라지는 점)
- **확정 실패 명령의 헛시도가 사라진다:** Windows 샌드박스에서 100% 막히는 명령은 헛시도 없이 바로 `BypassSandbox: true`로 실행하고, 샌드박스에서 통과하는 단순 `wf` 조회·전이 명령은 `pnpm wf` 대신 `node .claude/workflow.mjs`로 실행해 확인창 없이 바로 통과한다.
- **`gbrain` 갱신이 확인창 5번·9KB 로그 → 확인창 1번·5줄 요약으로 바뀐다:** `node .claude/lib/gbrain-sync.mjs` 한 번만 실행하면 잠금 해제·문서/코드 동기화·상태 확인까지 끝나며, 성공 시 진행률 55줄과 경고 19줄을 걸러내고 핵심 5줄(~110토큰)만 출력한다.
- **Windows와 macOS 모두 그대로 동작한다:** `GEMINI.md`에 Windows 전용 예외와 OS 공통 예외를 구분해 적고, `gbrain-sync.mjs`는 Node.js 크로스 플랫폼 스크립트로 작성한다.

### 3.2 `GEMINI.md` 워크플로우 명령 라우팅 기준

- **샌드박스 유지 (무확인, OS 공통):** `git` 읽기(`status`·`log`·`diff`·`branch --show-current`·`ls-files`) 및 `node .claude/workflow.mjs` 순수 조회·전이(`status`·`steps`·`check-meta`·`check-qa`·`check-docs`·`approve-plan`·`skip-test`·`skip-qa`·`invalidate`·`rework`·`canon*`·`pr-done`, 그리고 다른 판단 검사가 남아 통합 검사가 돌지 않는 `pass`)
- **Windows 전용 바로 `BypassSandbox: true`:** `pnpm ...`, `tsc`·`vitest`·`biome`, 검증·git 쓰기 포함 `wf` 명령(`start`·`ready-impl`·`start-verification`·`verify`·마지막 판단 검사를 완결하는 `pass`·`approve-pr`·`check-links`), 로컬 `git` 쓰기(`checkout`·`switch`·`add`·`commit`·`merge`·`stash`), Git Bash(`bash.exe`)
- **OS 공통 바로 `BypassSandbox: true`:** 원격 `git`(`push`·`pull`·`fetch`), `gh pr ...`, `gstack-cso-launcher[.exe]`, `node .claude/lib/gbrain-sync.mjs`

### 3.3 `.claude/lib/gbrain-sync.mjs` 상세 설계

1. **보안·안전성 불변식:**
   - **셸 인젝션 차단:** 모든 `spawnSync` 호출은 `shell: false` 고정 + 인자 배열 전달만 사용한다.
   - **실행기 경로 고정 (`verify.mjs` 철학 준수):** 환경변수로 실행 파일을 교체하는 경로를 두지 않는다. 실 실행 경로는 항상 `path.join(os.homedir(), 'gbrain', 'src', 'cli.ts')`이며, 테스트는 `deps` 함수 인자 주입만 사용한다.
   - **입력 엄격 검증:** `--source <name>`은 `/^[A-Za-z0-9_-]{1,64}$/` 패턴만 허용하고, 알 수 없는 CLI 플래그는 즉시 비0 종료한다(fail-closed).
   - **PID 오종료 방지:**
     - `extractLockPid(output)`은 `gbrain serve` MCP 잠금 문구(`/already open through\s+`?gbrain serve`?\s*\(MCP,\s*PID\s+(\d+)\)/i`)만 매칭한다.
     - `pid`는 `Number.isSafeInteger(pid) && pid > 1 && pid !== process.pid && pid !== process.ppid`를 만족해야 한다.
     - `~/.gbrain/brain.pglite/.gbrain-lock/lock`(또는 `.gbrain-lock` 파일)이 JSON `{ pid, subcommand }`이면 `pid` 일치 및 `subcommand === 'serve'`(존재 시)를 교차 검증한다. 불일치하면 종료를 거부하고 실패 보고한다.
   - **우아한 종료 + 종료 완료 대기:** `SIGTERM` 전송 → 100ms 간격(`Atomics.wait`, CPU 0%) 최대 2,000ms 생존 확인 → 미종료 시 `SIGKILL` 후 최대 1,000ms 확인. `ESRCH`는 정상, `EPERM`은 에러 중단.
   - **유한 재시도·타임아웃:** 단계당 잠금 재시도 최대 2회, `maxBuffer = 64 MiB`, `timeout = 600_000ms`.
   - **직접 실행 판별:** `fs.realpathSync.native`로 정규화한 경로와 `import.meta.url`을 비교해 심볼릭 링크·Windows 경로에서도 정확히 판별한다.
2. **실행 흐름 및 5줄 요약 출력 (`syncGbrain`):**
   - `cli.ts`가 없으면 `"gbrain 미설치 환경 — 색인 갱신을 건너뜁니다"` 출력 후 `exitCode: 0`.
   - `--dry-run`이면 외부 실행 없이 예정 3단계만 출력 후 `exitCode: 0`.
   - 3단계 실행: ① `sync --source <source> --full` → ② `sync --source <source> --strategy code --full` → ③ `sources status`.
   - **성공 시 요약 출력 (~350B):** 진행률·경고 로그를 걸러내고 아래 4~5줄만 출력한다(출력 포맷 변경 시 마지막 2줄 폴백).
     - 중지된 PID 목록(있을 때만)
     - `docs`: imported/skipped/chunks/checkpoint 요약 1줄
     - `code`: imported/skipped/chunks/checkpoint 요약 1줄
     - `status`: 해당 `<source>` 상태 1줄
     - `HEAD`: 현재 짧은 SHA + (중지 이력이 있을 때) `/mcp` 재연결 안내 1줄
   - **실패 시 fail-closed:** 잠금 외 오류(`bun` `ENOENT`, Ollama 미실행 등)나 재시도 초과 시 원본 출력 마지막 30줄을 stderr에 출력하고 비0 종료한다.

---

## 4. 검증 및 리뷰 계획

- **피처 테스트 (`tests/workflow/AgyWorkflowSandboxAudit.test.ts`, RED → GREEN):**
  1. `extractLockPid` — 정상 `gbrain serve (MCP, PID N)` 추출, 멀티라인, `gbrain sync` 등 비-serve 거부, `0`/음수/비숫자 거부
  2. `validateSourceName` · `parseCliArgs` — 정상 통과, 셸 메타문자·`..`·65자 초과·알 수 없는 플래그 거부
  3. `stopGbrainServe` — `SIGTERM` 즉시 종료 시 `SIGKILL` 미호출, 생존 시 `SIGKILL` 폴백, `ESRCH` 정상, `EPERM` 실패, `pid <= 1`/자기/부모 PID 차단, 락 파일 JSON 불일치·비-serve 차단
  4. `summarizeSyncOutput` · `extractSourceStatusLine` — 실제 gbrain 출력(진행률+경고 포함)을 1줄 요약으로 압축, 포맷 변경 시 폴백
  5. `syncGbrain` — 미설치 시 0 스킵, `--dry-run` 시 외부 실행 0회, 정상 3단계 순서 및 `shell: false` 검증, 문서·코드 각 단계 재잠금 자동 해제·재시도 성공 + `/mcp` 안내, 재시도 초과·`ENOENT`·비잠금 오류 fail-closed + 오류 꼬리 출력
  6. 실물 정합 — `GEMINI.md`에 샌드박스 라우팅·`gbrain-sync.mjs` 참조가 있고 확장 크기 24,000B 상한 이내
- **QA 문서 생략:** `game/**` 변경이 없으므로 `qa-setup`에서 `skip-qa` 기록.
- **보안 점검 및 독립 코드 리뷰:** `.claude/lib/gbrain-sync.mjs`가 `CSO_PATHS`에 해당하므로 `verification` 단계에서 `/cso --diff --base <SHA>` 및 독립 읽기 전용 서브에이전트 코드 리뷰를 수행한다.
