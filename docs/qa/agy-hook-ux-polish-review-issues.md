# Antigravity 훅 UX 보정 — 코드 리뷰 결과

- **날짜:** 2026-12-04
- **브랜치:** `feat/agy-hook-ux-polish`
- **기준 커밋(BASE):** `84607544fed4d74201ab77b32c3efb56e2642240`
- **최신 리뷰 커밋(HEAD):** `9c44162a43285d98df7ab7d7eca56054a304ab06`
- **리뷰어:** 1차 Codex CLI (`gpt-6.2-astra`, `high`) · 2~3차 Gemini 독립 읽기 전용 서브에이전트 (`research`, `high` — 2차 Codex 재리뷰 중 계정 사용량 한도 도달로 사용자 확인 후 대체)

---

## 1차 리뷰 (`8460754..986e992`)

- **판정:** 수정 필요 (Critical 0건, High 6건, Medium 8건, Low 3건)
- **확인 범위:** 설계 개정 5차 계획서와 변경 16개 파일 전체 대조, `pnpm typecheck` (`full`) 통과, 읽기 전용 환경 Vitest 311건(신규 110 + 기존 훅·문서 상한 163 + 문서 링크·앵커 38) 통과, `git diff --check` 통과, 비밀값·자격증명 노출 없음 확인.

| # | 심각도 | 위치 | 근거 및 영향 | 상태 |
|---|---|---|---|---|
| R-1 | High | `.agents/hooks/shell-parser-agy.mjs` L704 | `extractLatestUserRequest`의 봉투 제거 정규식이 여는 태그와 닫는 태그를 일치시키지 않아 교차 태그가 섞인 비정상 입력도 승인으로 통과할 수 있다. `PreInvocation` 레벨 완화와 `PreToolUse` 사람 게이트 양쪽에 영향을 준다. | 수정됨 (`6ae72da`) |
| R-2 | High | `.agents/hooks/human-gates-agy.mjs` L117 | `hasMatchingEffectiveCwd`가 상대 경로 `Cwd`를 훅 프로세스의 작업 디렉터리(`.agents/`) 기준으로 `realpathSync.native`에 넘겨 `.`을 불일치로, `..`을 일치로 오판한다. 또한 명시적 `Cwd`가 빈 문자열·비문자열일 때 실패 대신 `payload.cwd`로 대체한다. | 수정됨 (`6ae72da`) |
| R-3 | High | `.agents/hooks/human-gates-agy.mjs` L141 | `hasExactRepoScript`가 `path.resolve(root, token)`과 `path.join(root, expectedRel)`을 비교해 사실상 자기 자신과 실경로를 대조한다. 파일이나 `.claude/` 디렉터리가 저장소 밖 심볼릭 링크·junction이어도 통과한다. | 수정됨 (`6ae72da`) |
| R-4 | High | `.agents/hooks/human-gates-agy.mjs` L157 | `localFeatureBranchExists`가 linked worktree(`.git` 파일)와 `packed-refs` 읽기 오류를 모두 `false`로 반환한다. `done` 또는 상태 파일 부재에서 기존 `feat/<slug>` 브랜치에 대한 `wf start`가 `auto_approve`돼 워크플로 상태가 초기화될 수 있다. | 수정됨 (`6ae72da`, worktree·오류 시 `force_ask` 폴백 단순화) |
| R-5 | High | `.agents/hooks/human-gates-agy.mjs` L450 | `.claude/workflow.mjs`는 상속된 `CLAUDE_PROJECT_DIR`를 `process.cwd()`보다 우선하므로, 해당 환경변수가 다른 체크아웃을 가리키면 훅이 검사한 저장소와 다른 저장소의 상태를 변경하면서 `auto_approve`될 수 있다. | 수정됨 (`6ae72da` · `9c44162`) |
| R-6 | High | `.agents/hooks/shell-parser-agy.mjs` L232 | 넓은 파서(`splitShellCommand`)가 셸 줄 연속(`\↵`, PowerShell `` `↵ ``)을 처리하기 전에 개행에서 세그먼트를 끊어, 여러 줄에 걸친 `gh pr merge`나 `wf` 명령의 `deny`·`force_ask`를 놓칠 수 있다. | 수정됨 (`6ae72da` · `9c44162`) |
| R-7 | Medium | `.agents/hooks/human-gates-agy.mjs` L411 | 생각 레벨 미달·미확인 `deny` 우선 검사가 사람 게이트 4종(`gateCommands`)에만 적용돼 `ready-impl`·`start-verification`이 `gh pr merge`와 체이닝되면 사람 게이트 훅 단독으로 `force_ask`가 먼저 반환된다. | 수정됨 (`6ae72da`) |
| R-8 | Medium | `.agents/hooks/human-gates-agy.mjs` L433 | `wf start`의 기존 브랜치 `force_ask` 검사가 `strictTokens !== null` 단독 명령에만 걸려, 체이닝·래퍼로 실행된 `wf start <existing>`이 `force_ask` 대신 기본 정책(빈 stdout)으로 빠진다. | 수정됨 (`6ae72da` · `9c44162`, 비표준·비단독 `wf start` `force_ask` 통합) |
| R-9 | Medium | `.agents/hooks/thinking-gate-agy.mjs` L335 | `invocationNum` 누락 시 상향 승인(`done + XHigh + 기획시작`)이 통과하면서 `deferBanner: false`를 반환해, 아직 전이하지 않은 `planning` 배너를 먼저 출력하고 캐시에 기록한다. | 수정됨 (`6ae72da`) |
| R-10 | Medium | `.agents/hooks/thinking-gate-agy.mjs` L722 | `v: 2` 캐시의 일부 필드가 손상되어도 세 필드를 함께 초기화하지 않고 `needsResetCommit: false`를 반환해, 손상 캐시 복구와 무출력 커밋이 누락된다. | 수정됨 (`6ae72da`) |
| R-11 | Medium | `.agents/hooks/thinking-gate-agy.mjs` L782, `GEMINI.md` L13 | `<hook-banner>` 시스템 메시지 지시("생략·수정 없이 출력", "반복하지 마세요")가 `GEMINI.md` 6번 규칙(연속 도구 호출 시 최신 단계 배너만 출력, 새 턴 35% 재알림)과 문구상 충돌한다. | 수정됨 (`6ae72da`) |
| R-12 | Medium | `.agents/hooks/shell-parser-agy.mjs` L659 | 빈 따옴표 인자(`""`, `''`)를 파서가 빈 문자열 토큰으로 보존하지만, Windows PowerShell 5.1은 네이티브 프로세스에 빈 인자를 탈락시켜 `argv` 불일치 및 넓은 파서의 서브커맨드 위치 오판(`gh '' pr '' merge`)을 유발한다. | 수정됨 (`6ae72da`) |
| R-13 | Medium | `.agents/hooks/human-gates-agy.mjs` L404 | `pr-ready` 외 단계의 PR 차단 사유(`reason`)에 미등록 `phase` 문자열 원문이 그대로 노출된다(`session-check-agy.mjs`는 `(알 수 없는 phase)`로 정화). | 수정됨 (`6ae72da`) |
| R-14 | Medium | `tests/workflow/helpers/WfSandbox.ts` L655, L865 | 테스트 도우미 `runPlatformShellCommand`가 임의의 호스트 셸 명령 문자열을 받고, `runAgyHumanGateHook`의 `envOverride`가 환경변수 키를 제한하지 않아 보안 리뷰 제외 전제(`WorkflowDiet.test.ts` W1)에 비해 API 표면이 넓다. | 수정됨 (`6ae72da` · `9c44162`) |
| R-15 | Low | `tests/workflow/AgyHookUxPolish.test.ts` L83, L95 | 변수 경로 동적 import와 수기 타입 단언(`unknown`, `Record<string, unknown>`)을 사용해 훅 export 계약 변경이 테스트 호출부 타입 검사에서 잡히지 않을 수 있다. | 수정됨 (`6ae72da`) |
| R-16 | Low | `tests/workflow/AgyHookUxPolish.test.ts` L368, L954, L1152 | 4종 승인 목표 테스트가 `modelName: 'auto'`만 검사하고 모델 누락(`undefined`)을 빠뜨렸으며, `readPhaseState`의 7개 `known` 단계 전체와 `GEMINI.md`의 "첫 도구 호출" 문구 검증이 불완전하다. | 수정됨 (`6ae72da`) |
| R-17 | Low | `docs/development/workflow/README.md` L9 | 코드 소유 런타임 수치(`PHASE_MIN_EFFORT`)를 README 표와 전환 설명에 함께 기재해 `docs-references.md` §3-1·§3-3과 긴장이 있다. 개정 5차 승인 설계 사항이며 `AgyHookUxPolish.test.ts`가 표와 코드 정본의 일치를 기계 단언으로 검증한다. | 정책 확인 (현행 유지) |

---

## 2차 재리뷰 (`986e992..6ae72da`)

- **판정:** 수정 필요 (Critical 0건, High 0건, Medium 2건, Low 2건)
- **확인 범위:** `986e992..6ae72da` 6개 파일 직접 열독, R-1~R-17 대조, `git diff --check`, `biome check`, Node 실측 재현 검증.

| # | 심각도 | 위치 | 근거 및 영향 | 상태 |
|---|---|---|---|---|
| F-1 | Medium | `.agents/hooks/human-gates-agy.mjs` L469-497 | `strictTokens !== null`이지만 `matchDirectWorkflowGate`가 `null`인 비표준 단독 `wf start`(`pnpm run wf start`, `pnpm -C . wf start`, `pnpm wf start -- <slug>` 등)가 `force_ask`와 브랜치 검사를 건너뛰고 빈 stdout으로 빠진다. | 수정됨 (`9c44162`) |
| F-2 | Medium | `.agents/hooks/shell-parser-agy.mjs` L214-222 | 줄 연속 시 공백(`' '`)을 삽입해 POSIX 토큰 내부 줄 연속(`gh pr mer\\\nge`, `pnpm wf app\\\nrove-pr`)이 두 토큰으로 쪼개져 미탐된다. | 수정됨 (`9c44162`) |
| F-3 | Low | `.agents/hooks/human-gates-agy.mjs` L281-284 | 상대 경로 `CLAUDE_PROJECT_DIR`을 훅 프로세스 cwd(`.agents/`) 기준으로 비교해 `CLAUDE_PROJECT_DIR='..'`이 오판될 수 있다. | 수정됨 (`9c44162`) |
| F-4 | Low | `tests/workflow/helpers/WfSandbox.ts` L877-886 | `probeDirectCommandArgvInPlatformShell`이 임시 파일 작성 전 `sandboxRootOf(repo)` 경계 검사를 수행하지 않는다. | 수정됨 (`9c44162`) |

---

## 3차 최종 재리뷰 (`6ae72da..9c44162`)

- **판정:** **통과 (LGTM — 미해결 Critical / High / Medium / Low 결함 0건)**
- **확인 범위:** `6ae72da..9c44162` 4개 파일 직접 열독, F-1~F-4 및 R-1~R-16 해결 확인, `@ts-check` JSDoc 타입 정합성, `git diff --check`, `biome check`, Node 실측 재현, 비밀값 비노출 확인 완료. R-17은 사용자 확정 방침에 따라 현행 표를 유지한다.
