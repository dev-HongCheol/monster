# Antigravity 공존 코어 하네스 독립 코드 리뷰

- **검토 범위:** `8822789efb158e4d7c4029306ec036029ba4f6a1..f4b740d84c18ebd653a0732103cf79db090dce4c` (커밋 `2c74083` · `b522cad` · `13a487e` · `f4b740d`)
- **리뷰어:** 독립 읽기 전용 서브에이전트 (Gemini High)
- **최종 판정:** 통과 (`PASS`, 2차 재리뷰 `f4b740d`) · 1차 판정: 수정 필요 (`CHANGES_REQUESTED`, `13a487e`)

## 발견된 이슈 (코드 품질·타입 안전성·실제 버그)

1. **[P0] `session-check-agy.mjs`가 `.gbrain-lock`을 일반 파일로 읽어 실환경 감지가 100% 실패함** — `.agents/hooks/session-check-agy.mjs:114-125`, `tests/workflow/helpers/WfSandbox.ts:633-638`
   - 근거: 실제 `gbrain`은 `~/.gbrain/brain.pglite/.gbrain-lock`을 디렉터리로 만들고 내부 파일 `.gbrain-lock/lock`에 JSON(`{ pid, acquired_at, refreshed_at, command, subcommand }`)을 기록한다. 디렉터리에 `readFileSync`를 직접 호출해 항상 `EISDIR`로 실패하고 있었다.
   - 상태: 수정됨 — `readLockContent`에서 디렉터리 여부를 판정해 `.gbrain-lock/lock`을 읽고 파일 형식도 폴백 지원. `WfSandbox.ts`도 실물 디렉터리 JSON 락을 생성하도록 수정.

2. **[P1] `session-check-agy.mjs`의 무효한 `pid === process.pid` 가드 및 단독 세션 오탐 위험** — `.agents/hooks/session-check-agy.mjs:119-121`
   - 근거: `process.pid`는 단명 훅 노드 프로세스라 `gbrain serve` PID와 절대 같을 수 없다. 실물 `.gbrain-lock/lock` 확인 결과 Antigravity는 세션 시작 직전 `gbrain serve`를 기동하므로, 유예 판단 없이 살아 있는 PID를 무조건 충돌로 판정하면 모든 정상 단독 세션에서 거짓 `[!CAUTION]` 경고가 뜬다.
   - 상태: 수정됨 — `RECENT_ACQUIRE_GRACE_MS(15초)` 유예로 방금 기동된 자기 세션 락 오탐을 차단하고, 충돌 경고에 `PID`·`subcommand`/`command`·`acquired_at`을 함께 표시.

3. **[P1] `human-gates-agy.mjs` 정규식의 Windows 대소문자·따옴표·공백 경로·리다이렉션·백틱 우회** — `.agents/hooks/human-gates-agy.mjs:13-14`
   - 근거: `node .claude/Workflow.mjs approve-pr`, `pnpm wf "approve-pr"`, `node "F:\my work\.claude\workflow.mjs" approve-pr`, `pnpm wf approve-pr>out.txt`, `` `pnpm wf approve-pr` ``가 매칭을 우회한다.
   - 상태: 수정됨 — `/i`, 선택적 따옴표, 따옴표 감싼 공백 포함 경로, 백틱 앞 경계, `<`/`>` 리다이렉션 뒤 경계를 모두 포함하도록 보강.

4. **[P2] `gate-scripts-agy.mjs`의 `extractTargetPath`가 빈 문자열 `Path: ""`에서 폴백 실패(fail-open)** — `.agents/hooks/gate-scripts-agy.mjs:51-52, 136-137`
   - 근거: `??`는 빈 문자열을 건너뛰지 못해 `{ Path: "", TargetFile: "game/..." }` 입력 시 `null`을 반환하고 `allow()`로 통과한다.
   - 상태: 수정됨 — 후보 배열에서 비어 있지 않은 첫 문자열을 반환하도록 수정.

5. **[P2] `gate-scripts-agy.mjs`의 `normalizeRel` 심볼릭 링크·junction 실경로 불일치 우회 가능** — `.agents/hooks/gate-scripts-agy.mjs:23-37, 62-65`
   - 근거: macOS `/var` ↔ `/private/var` 또는 Windows junction으로 `workspacePaths[0]`과 대상 파일 경로 표현이 갈리면 `path.relative`가 `../`를 반환해 잠금을 통과할 수 있다.
   - 상태: 수정됨 — `canonicalizePath`로 존재하는 가장 가까운 상위 디렉터리까지 `fs.realpathSync.native`를 적용해 실경로 공간에서 `path.relative`를 계산.

6. **[P2] `session-check-agy.mjs`의 `gstack` 스킬 디렉터리 `antigravity-cli` 하드코딩** — `.agents/hooks/session-check-agy.mjs:132-137`
   - 근거: 공식 훅 가이드상 Antigravity 2.0(`antigravity/`)·IDE(`antigravity-ide/`)·CLI(`antigravity-cli/`) 경로가 다르므로 타 표면에서 정상 설치된 스킬을 누락으로 오탐한다.
   - 상태: 수정됨 — `transcriptPath`/`artifactDirectoryPath`에서 제품 디렉터리를 우선 유추하고, 미지정 시 세 표면 디렉터리를 모두 탐색.

7. **[P3] 테스트·도우미 방어력 및 stdout 플러시 보강 (4건)**
   - `tests/workflow/helpers/WfSandbox.ts:541-548`: `execCwd` 경계 검사 전 `path.resolve` 적용
   - `tests/workflow/ClaudeMdSplit.test.ts:458-460`: 원시 UTF-8 바이트 보수 측정 의도 주석 보강
   - `tests/workflow/GeminiCoexistenceCore.test.ts`: 비코드 `.agents/hooks/README.txt`, `gate-scripts-agy`/`human-gates-agy` fail-closed/파싱 실패, `session-check-agy` stale lock·최근 기동 락 무경고 케이스 추가
   - `.agents/hooks/*.mjs`: `process.stdout.write` 직후 `process.exit(0)` 대신 동기 `fs.writeSync(1, ...)` 사용
   - 상태: 수정됨 — 4건 모두 반영 및 15개 회귀 테스트 추가 완료.

## 설계 가정 반론 / 후속 참고 사항 (기록만 유지)

- `GEMINI.md`만 잠그고 인라인 대상인 `CLAUDE.md`·`AGENTS.md`는 열려 있는 비대칭성은 현재 워크플로우 정책 범위이므로 후속 검토 항목으로 유지.
- `human-gates-agy.mjs`의 문자열 인자 내부 오탐(`git commit -m "wf start"`, `node -e "... wf start ..."`)은 안전 측 `force_ask` 트레이드오프이며, 실사용 마찰이 크면 후속 슬라이스에서 정밀화 검토.
- `gate-scripts-agy.mjs`의 상대 `import` 실패 시 런타임 fail-closed/fail-open 동작과 `SessionStart` 빈 stdout 동작은 사용자 검증(§4)에서 실증 확인.
- 멀티 워크스페이스 `resolveRoot` 매칭 및 `gstack-browse` 바이너리 존재 검증은 후속 보강 참고 사항으로 유지.

## 재리뷰 (2차, 커밋 `f4b740d`)

- **검토 범위:** `13a487e6246e8a533f7046a4c5df66dae35e4d9a..f4b740d84c18ebd653a0732103cf79db090dce4c` (전체 `8822789..f4b740d`)
- **리뷰어:** 독립 읽기 전용 서브에이전트 (Gemini High)
- **결과:** **통과 (`PASS`)** — 1차 리뷰의 P0(1건)·P1(2건)·P2(3건)·P3(4건)이 모두 코드와 회귀 테스트에 반영되었으며, 신규 P0~P2 결함 없음.
- **비블로킹 참고 사항 (P3 2건):**
  - `human-gates-agy.mjs`: 셸 래퍼 + 서브커맨드 이중 따옴표 중첩(`bash -lc 'pnpm wf "approve-pr"'`) 시 바깥 따옴표가 뒤 경계에 걸리는 특수 케이스.
  - `session-check-agy.mjs`: 손상된 락 파일에 JS `Date` 유효 범위(`±8.64e15`) 밖의 `acquired_at`이 들어올 경우 `toISOString()` `RangeError` 가능성.
