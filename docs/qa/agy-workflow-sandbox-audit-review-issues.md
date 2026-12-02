# Antigravity 워크플로우 샌드박스 라우팅 및 gbrain 일괄 동기화 독립 코드 리뷰

- **검토 범위:** `27b39eaf1642e64d6a9d73c8b7d23bc8407d8d6a..e6716b8` (커밋 `51d53ef` · `10d733e` · `ad58091` · `e6716b8`)
- **리뷰어:** 독립 읽기 전용 서브에이전트 (Gemini High)
- **최종 판정:** 통과 (`PASS`, 3차 재리뷰 `e6716b8`) · 1차 `10d733e` 및 2차 `ad58091` 수정 필요 후 전건 해결

## 발견된 이슈 (코드 품질·타입 안전성·실제 버그)

1. **[P1] Windows npm 설치 `bun` 환경에서 `spawnSync('bun', ..., { shell: false })`가 `ENOENT`로 100% 실패** — `.claude/lib/gbrain-sync.mjs` (`runStepWithLockRetry`)
   - 근거: Windows에서 npm으로 설치한 `bun`은 `PATH`에 `bun.cmd`만 두고 실제 바이너리는 `<dir>/node_modules/bun/bin/bun.exe`에 있어 `shell: false`로 `'bun'`을 호출하면 `ENOENT`로 즉시 실패한다.
   - 상태: 수정됨 — `shell: false`를 유지한 채 `PATH`의 `bun.exe`, `bun.cmd` 인접 `node_modules/bun/bin/bun.exe`, `~/.bun/bin/bun.exe` 순으로 실제 실행 파일을 찾는 `resolveBunBin()`을 추가하고, `bun` 실행 `cwd`를 `~/gbrain`으로 고정했으며 단위 테스트를 추가했다.

2. **[P2-1] `extractSourceStatusLine` 정규식 미이스케이프 및 `validateSourceName` 선두 하이픈 허용** — `.claude/lib/gbrain-sync.mjs`
   - 근거: 공개 함수 `extractSourceStatusLine`이 `source`를 이스케이프 없이 `new RegExp`에 넣었고, `SOURCE_NAME_RE`가 선두 `-`를 허용해 `syncGbrain({ source: '--help' })` 직접 호출 시 옵션 주입 여지가 있었다.
   - 상태: 수정됨 — `SOURCE_NAME_RE`를 `/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/`로 강화하고 `extractSourceStatusLine`을 문자열 접두사·공백 경계 비교(미일치 시 `null`)로 교체했다.

3. **[P2-2] `stopGbrainServe` 종료 대기 루프 off-by-one 및 단순 숫자 PID 락 파일 교차 검증 누락** — `.claude/lib/gbrain-sync.mjs`
   - 근거: `SIGTERM`/`SIGKILL` 대기 루프 마지막 `sleep(100)` 이후 `isAlive`를 재확인하지 않아 마지막 틱 종료를 실패로 오판할 수 있었고, 단순 숫자 PID 문자열 락과 손상된 JSON 락이 검증을 우회했다.
   - 상태: 수정됨 — `if (i > 0) sleep(100)` 패턴으로 마지막 틱 체크를 보장하고, 단순 숫자 PID 문자열 비교 및 손상된 JSON 락 거부를 추가했다.

4. **[P2-3] 계획서 §4 테스트 요구사항 일부 누락** — `tests/workflow/AgyWorkflowSandboxAudit.test.ts`
   - 근거: `summarizeSyncOutput`·`extractSourceStatusLine` 포맷 변경 폴백 테스트와 `GEMINI.md` 24,000바이트 상한 단언이 누락되어 있었다.
   - 상태: 수정됨 — 폴백·빈 출력·특수문자·미일치·`resolveBunBin`·단순 PID 락·손상 JSON 락·SIGKILL 마지막 틱 종료·`GEMINI.md` 24,000바이트 상한 테스트를 모두 추가했다.

5. **[P3] 오류 메시지 정확성, OS별 종료 주석, `git` `cwd`, 문서 표현 다듬기** — `.claude/lib/gbrain-sync.mjs`, `docs/development/spec/ops-gbrain.md`
   - 근거: `ETIMEDOUT`에도 `(bun 확인 필요)`가 고정 출력됐고, `err?.code` 방어·Windows `TerminateProcess` 차이 주석·`defaultGetHeadSha` 저장소 `cwd` 지정·`ops-gbrain.md`의 `/mcp` 재연결 표현·`docs-writing-style.md` 조사 표현을 다듬을 필요가 있었다.
   - 상태: 수정됨 — `code === 'ENOENT'`에만 `(bun 확인 필요)`를 붙이고, `err?.code`·저장소 `cwd`·OS별 주석·`ops-gbrain.md` 문구·한국어 표현을 모두 반영했다.

## 재리뷰 (2차, 커밋 `ad58091`)

- **판정:** 수정 필요 (`CHANGES_REQUESTED`) — 1차 지적 5건 모두 해결 확인, 신규 2건 발견.

1. **[P2] `isDirectExecution()`이 `fs.realpathSync.native` `EPERM` 시 예외를 삼켜 무출력 `exit 0`으로 조용히 누락됨(fail-open)** — `.claude/lib/gbrain-sync.mjs`
   - 근거: Windows 샌드박스 등 `realpathSync.native`가 `EPERM`을 내는 제한 환경에서 CLI 실행이 오류 없이 종료 코드 `0`으로 끝나 색인 갱신 성공으로 오인할 위험이 있었다.
   - 상태: 수정됨 — `path.relative` 1차 비교를 먼저 수행하고 `realpathSync.native` → `realpathSync` 순으로 폴백하며 `-e`/`--eval`/`-p`/`--print`·`argv1 === '-'`를 제외하도록 보강하고 단위 테스트를 추가했다.

2. **[P3] `extractSourceStatusLine` 접두사 충돌 경계 테스트 보강** — `tests/workflow/AgyWorkflowSandboxAudit.test.ts`
   - 근거: `monster-2`가 `monster` 앞에 있을 때 공백 경계로 정확히 구분되는지 테스트가 빠져 있었다.
   - 상태: 수정됨 — `monster-2` 행을 테스트 입력에 추가해 오매칭 방지를 단언했다.

## 재리뷰 (3차, 커밋 `e6716b8`)

- **판정:** 통과 (`PASS`) — 2차 지적 2건(`isDirectExecution` EPERM 폴백·`execArgv` 제외 및 `monster-2` 접두사 경계 테스트) 해결 확인, 신규 이슈 없음.
