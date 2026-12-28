# `gstack-cso` 퇴역 및 일반 보안 감사 안내 통일 계획 (`gstack-cso-retire`)

- **작성일:** 2026-12-28
- **브랜치:** `feat/gstack-cso-retire`
- **상태:** 사용자 검증 중 (`user-verification`, Draft PR 검토 대기)
- **백로그:** 없음 (전역 `gstack` 1.116.0.0 업그레이드에 따른 도구 정합성 유지보수. `next-up.md` 및 보관 백로그 3종 확인 완료 — 보관 백로그의 기존 `/cso` 언급은 제외)
- **코드 리뷰어:** `gpt` (확정 — `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`spec/ops-environment.md`](../spec/ops-environment.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`workflow/verification.md`](../workflow/verification.md) · [`workflow/README.md`](../workflow/README.md) — `gstack-cso`(`/cso`) 의존성을 제거하고 일반 보안 감사 요청 기준으로 통일한다

---

## 1. 배경과 문제

전역 `gstack`을 `1.116.0.0`(`09b19ebe`)과 `bun 1.5.0`, `auto_upgrade: false` 기준으로 갱신하면서, 업스트림 PR #4833에서 `/cso` 스킬(`gstack-cso`)과 네이티브 실행기(`gstack-cso-launcher.exe`, `gstack-cso-core.exe`)가 공식 제거되었다. Antigravity(`agy`) 활성 스킬도 런타임 루트(`gstack`)와 `gstack-browse`, `planning` 설계 스킬 5종(`gstack-design-consultation`·`gstack-office-hours`·`gstack-plan-ceo-review`·`gstack-plan-design-review`·`gstack-plan-eng-review`) 총 7개로 재정렬했다.

그러나 저장소 안의 훅·워크플로 CLI·규칙·정본 문서는 여전히 `gstack-cso`와 `/cso --diff --base`를 전제한다. 그 결과 세 가지 문제가 발생한다.

1. 매 세션 시작마다 `.agents/hooks/session-check-agy.mjs`가 `gstack-cso` 누락을 `[!CAUTION]` 경고 배너로 잘못 보고한다.
2. `pnpm wf status`, `invalidate`, `pass` 전이 안내가 더 이상 존재하지 않는 `/cso`와 `/cso --diff --base <커밋>` 명령을 출력한다.
3. 정본·규칙·절차 문서가 존재하지 않는 `/cso`·`gstack-cso`·`gstack-cso-launcher[.exe]`를 안내해 다음 세션의 에이전트가 잘못된 명령을 시도할 위험이 생긴다.

## 2. 설계 방식 결정 (자율 판단)

- **선택 방식:** `planning.md` 내장 설계 점검 직행(별도 설계 스킬 미호출).
- **사유:** `pass cso` 게이트와 상태 스키마를 유지한 채 업스트림 제거 스킬의 참조와 안내 문구만 일반 보안 감사 기준으로 치환하는 명확한 단일 관심사 슬라이스이며, 아키텍처·상태 머신·UI 불확실성이 없다.

## 3. 성공 기준과 비목표

### 성공 기준

1. `.agents/hooks/session-check-agy.mjs`가 `gstack-browse`만 필수 스킬로 검사해 `gstack-cso`가 없는 정상 환경에서 무경고(빈 출력, 종료 코드 0)를 반환한다.
2. `pass cso` 명령어, 상태 파일 스키마(`verification.cso_done`, `cso_commit`), `CSO_PATHS`, `DEFAULT_CSO_REQUIRED = false`, `csoBaseUsable`의 동작 계약을 유지하면서 모든 CLI 출력과 상수에서 `/cso` 의존성을 제거하고 `git diff <커밋>..HEAD` / 브랜치 전체 변경 기준의 일반 보안 감사 안내로 통일한다.
3. 정본·규칙·절차·복구 문서 6종에서 `gstack-cso`·`/cso`·`gstack-cso-launcher[.exe]` 의존성을 제거하고 독립 읽기 전용 에이전트 기반의 일반 보안 감사(OWASP·STRIDE·신뢰 경계)로 통일한다.
4. `pnpm wf verify`(biome, typecheck, 전체 vitest, `check-links`, `check-docs`, `check-qa`)와 절차 문서 글자 수 예산(`STEP_DOC_LIMIT = 14,900`자), `GEMINI.md` 바이트 예산, 정본 규칙 검사가 모두 통과한다.

### 범위 밖 (비목표)

- `pass cso` 하위 명령명, 상태 키(`cso_done`, `cso_commit`), `CSO_PATHS` 상수명과 포함 경로 목록, `DEFAULT_CSO_REQUIRED` 기본값(`false`), `csoGuideLine`·`csoCommand`·`csoBaseUsable` 함수명 변경. 기존 상태 파일·레거시 픽스처(`tests/workflow/fixtures/workflow-state/user-verification-legacy.json`)·향후 배포 직전 필수 모드 전환 호환성을 그대로 유지한다.
- 보관 백로그(`docs/development/backlog*.md`)와 과거 시점 기록(`docs/development/sessions/`, `docs/qa/`, 아카이브, `docs/development/spec/code-conventions.md`의 2026-12-20 기각 대안 기록, `tests/workflow/CanonDoc.test.ts`의 과거 발견 경위 주석).
- 이번 변경에서 동작이나 단언이 바뀌지 않는 보조 테스트 파일의 단순 주석(`tests/workflow/helpers/WfSandboxCore.ts`, `tests/workflow/WorkflowDiet.test.ts`, `tests/workflow/WfSandbox.test.ts`, `tests/workflow/WorkflowVerify.test.ts`). 건드리지 않은 코드의 주석은 손대지 않는다.

## 4. 대안 비교

| 쟁점 | 채택안 | 비교한 대안 | 채택 사유 |
|---|---|---|---|
| `CSO_DIFF_COMMAND` 상수 처리 | `CSO_DIFF_COMMAND`를 제거하고 `formatCsoDiffRange(csoCommit)`(`git diff <커밋>..HEAD`)로 교체 | `CSO_DIFF_COMMAND` 이름을 남긴 채 값만 `'git diff'`로 변경 | 테스트나 외부 모듈이 `CSO_DIFF_COMMAND`를 직접 import하지 않으며, 범위 표현은 뒤에 `..HEAD`가 붙으므로 함수가 단일 진실로 더 안전하고 정확하다 |
| CLI 안내 대상 표현 | 증분 시 `git diff <커밋>..HEAD`, 전체 시 `브랜치 전체 변경` | 특정 도구 명령(`codex exec ...`)을 CLI 출력에 고정 | 보안 감사는 세션 환경에 따라 독립 서브에이전트나 `codex exec` 등 일반 보안 감사 요청으로 수행하므로, CLI는 도구에 종속되지 않는 git 범위만 제시한다 |
| `pass cso` 게이트와 상태 키 | 유지 (`cso_done`, `cso_commit`, `CSO_PATHS`, `DEFAULT_CSO_REQUIRED`) | `security` 등으로 전면 개명 | 레거시 상태 파일·다수의 워크플로 테스트·후속 배포 전환 절차의 파괴적 변경 없이 `/cso` 스킬 의존성만 안전하게 걷어낼 수 있다 |

## 5. 상세 구현 사양

### 5.1 Antigravity 세션 점검 훅과 테스트 도우미

> **쉬운 풀이:** 세션 시작 시 `gstack-cso`가 없어도 거짓 경고 배너가 뜨지 않게 필수 스킬 목록에서 `gstack-cso`를 빼고 `gstack-browse`만 확인하도록 바꾼다.

- **`.agents/hooks/session-check-agy.mjs`**
  - `REQUIRED_GSTACK_SKILLS`를 `['gstack-browse']`로 변경한다.
  - 파일 상단 주석(4행)의 필수 스킬 설명을 `gstack-browse` 기준으로 갱신한다.
  - 경로 탐지(`detectProductDir`), 비신뢰 페이로드 DI 무시, `phase` 문자열 정화, `indeterminate` 경고 배너 로직은 변경하지 않는다.
- **`tests/workflow/helpers/WfAgyHooks.ts`**
  - `AgySessionCheckOptions.gstackPresent` JSDoc과 가짜 홈 스킬 배치 루프(287행)를 `['gstack-browse']`로 변경한다.
- **`tests/workflow/AgySessionCheck.test.ts`**
  - `seedSkills`를 `['gstack-browse']`로 변경한다.
  - 퇴역 회귀 단언을 추가한다: 가짜 홈에 `gstack-cso` 없이 `gstack-browse`만 있을 때 `evaluateSessionCheck`와 CLI 실행 모두 무경고(빈 출력)를 반환하고, `gstack-browse`만 누락되면 경고가 뜨며 경고 문구에 `gstack-cso`가 포함되지 않음을 검증한다.

### 5.2 워크플로 CLI·상수·전이 문구

> **쉬운 풀이:** `pnpm wf status`·`invalidate`·`pass` 안내에서 없어진 `/cso --diff --base` 명령을 빼고, 실제로 감사할 변경 범위(`git diff <커밋>..HEAD` 또는 브랜치 전체 변경)를 안내하게 바꾼다.

- **`.claude/lib/change-set.mjs`**
  - `CSO_DIFF_COMMAND` 상수를 제거하고 `export function formatCsoDiffRange(csoCommit)`를 추가해 `` `git diff ${csoCommit}..HEAD` `` 문자열을 단일 진실로 반환한다.
  - 바꾼 상수·함수 주변 및 파일 머리·`CSO_PATHS` 정책·`csoBaseUsable` JSDoc의 `/cso` 표현을 `보안 감사`(`pass cso`) 기준으로 갱신한다. `CSO_PATHS` 배열 원소와 `csoBaseUsable` 판정 로직은 변경하지 않는다.
- **`.claude/lib/transition.mjs`**
  - `CSO_DIFF_COMMAND` import를 `formatCsoDiffRange`로 교체한다.
  - `csoCommand(usable, csoCommit)`: `usable.usable`이면 `formatCsoDiffRange(csoCommit)`(`git diff <커밋>..HEAD`), 아니면 `'브랜치 전체 변경'`을 반환한다.
  - `csoGuideLine(gates, usable, csoCommit, csoRequired = DEFAULT_CSO_REQUIRED)`:
    - 비대상(`!gates.cso.applies`): `` '보안 감사 해당 없음 — `CSO_PATHS`에 해당하는 변경이 없다' ``
    - 필수(`csoRequired === true`) + 증분 가능: `` `보안 감사는 바뀐 부분만 다시 본다: \`${formatCsoDiffRange(csoCommit)}\`` ``
    - 필수(`csoRequired === true`) + 전체: `` `보안 감사는 처음부터 전체를 본다(기준 커밋: ${usable.reason}): 브랜치 전체 변경` ``
    - 선택(`csoRequired === false`) + 증분 가능: `` `보안 감사 선택(요청 시) — 바뀐 부분만 다시 본다: \`${formatCsoDiffRange(csoCommit)}\`` ``
    - 선택(`csoRequired === false`) + 전체: `` `보안 감사 선택(요청 시) — 처음부터 전체를 본다(기준 커밋: ${usable.reason}): 브랜치 전체 변경` ``
  - `decideTransition`:
    - `judgement` 블로커(`csoRequired && gates.cso.applies && !v.cso_done`): `` `보안 감사가 남았다 — ${input.csoCommand} 점검 뒤 \`pnpm wf pass cso\`` ``
    - `verify` 실제 실패(`kind === 'real'`)의 `csoStep`:
      - 필수: `` `대상이면 보안 감사(${input.csoCommand}) → 리뷰 → \`pass review\`` ``
      - 선택: `` `(요청 시 보안 감사: ${input.csoCommand} → )리뷰 → \`pass review\`` ``
      - 두 문구 모두 `보안 감사` 표기가 중복되지 않고(정확히 1회) 증분 범위를 보존한다.
  - `formatGateLines`:
    - `prefix = csoRequired ? '다음 보안 감사' : '다음 보안 감사 (요청 시)'`
    - 증분 가능: `` `${prefix}: ${formatCsoDiffRange(state.cso_commit)}` ``
    - 전체: `` `${prefix}: 전체 (${csoUsable.reason})` ``
    - `  cso: 선택(요청 시 · ...)` / `  cso: 적용 (...)` / `  cso: 해당 없음 (...)` 게이트 행 형식은 유지한다.
  - 바꾼 함수의 JSDoc(`/cso` 언급)을 `보안 감사` 기준으로 갱신한다.
- **`.claude/workflow.mjs`**
  - `pass cso` 비대상 출력(872행): `` "보안 감사 해당 없음(`CSO_PATHS`에 해당하는 변경 없음 — `pnpm wf status`로 확인) — 기준 커밋만 기록한다" ``
  - `invalidate` 출력(983행): `"✓ invalidate: 판단 검사 결과(보안 감사·리뷰)와 정본 갱신 기록을 지웠다"`
  - 바꾼 명령·보조 함수 주변 주석(146, 148, 547, 552, 761, 846, 861, 869, 976행)의 `/cso` 표기를 `보안 감사` 기준으로 갱신한다.

### 5.3 워크플로 연동 테스트 5종 동기화

> **쉬운 풀이:** 바뀐 안내 문구와 범위 문자열(`git diff <커밋>..HEAD`, `다음 보안 감사 (요청 시)`)에 맞춰 기존 워크플로 회귀 테스트의 기대값과 제목을 맞춘다.

- **`tests/workflow/WfGateAndHookPolish.test.ts`**: `csoCommand` 입력(`git diff abc1234..HEAD`), `csoGuideLine`·`formatGateLines` 기대값, `decideTransition` 실제 실패(`real`) 문구의 `보안 감사` 단일 표기(`match(/보안 감사/g)?.length === 1`) 및 증분 범위 보존 단언, 파일 상단·`describe` 문구를 갱신한다.
- **`tests/workflow/WorkflowStatusAndPr.test.ts`**: `formatGateLines`와 `status` E2E 기대값을 `다음 보안 감사 (요청 시): git diff ...HEAD` 및 `다음 보안 감사 (요청 시): 전체 (기록 없음)`으로 갱신한다.
- **`tests/workflow/WorkflowTransition.test.ts`**: `csoCommand` 입력, `csoGuideLine` 기대값, `invalidate` 증분(`git diff ${base}..HEAD`)과 전체(`not.toContain('git diff')`) 단언, 관련 `it` 제목·주석을 갱신한다.
- **`tests/workflow/GeminiCoexistenceCore.test.ts`**: 460행 테스트 설명을 `%s 변경을 보안 감사(pass cso) 대상으로 판정한다`로 갱신한다.
- **`tests/workflow/TestsFolderRefactor.test.ts`**: 145행 테스트 설명을 `2단계 게임 테스트는 보안 감사(pass cso) 비대상이고 각 영역 helpers/는 대상이다`로 갱신한다.

### 5.4 정본·규칙·절차·복구 문서 6종 동기화

> **쉬운 풀이:** 프로젝트 규칙과 가이드 문서에서 없어진 `/cso`·`gstack-cso`·`gstack-cso-launcher` 안내를 빼고, 독립 읽기 전용 에이전트 기반의 일반 보안 감사 절차로 통일한다.

- **`GEMINI.md`**
  - 5번 규칙(터미널 샌드박스 라우팅) OS 공통 `BypassSandbox: true` 목록에서 `, \`gstack-cso-launcher[.exe]\``를 제거한다. 확장 바이트 크기가 감소하므로 `GEMINI_MD_BYTE_LIMIT`를 여유 있게 통과한다.
- **`docs/development/spec/ops-environment.md`**
  - §2 도입부(40행): `(기획 리뷰, QA, 보안, 배포 등)` → `(기획 리뷰, QA, 배포 등)`.
  - §2 `Antigravity(Gemini) 호스트 설치 및 스킬 다이어트`(45~66행):
    - `스킬 다이어트(권장)`에서 `gstack-cso`를 제거하고 활성 유지 스킬을 `gstack-browse`·`gstack` 루트와 `planning` 설계 스킬 5종(`gstack-plan-eng-review`·`gstack-plan-design-review`·`gstack-design-consultation`·`gstack-office-hours`·`gstack-plan-ceo-review`, 총 7개) 기준으로 정리한다.
    - 수동 업데이트 고정 시 자동 업데이트 비활성화 명령(`./bin/gstack-config set auto_upgrade false`)을 한 줄 덧붙이고, Windows `gstack-browse` 정션 연결은 구버전 또는 `node_modules` 누락으로 실패할 때만 1회 실행(기존 수동 정션이 있으면 업데이트 전 정션 링크만 해제)하도록 완화한다(사용자 A안 확정).
  - `gstack 주요 커맨드 > 구현 · 리뷰` 표(248행): `| \`/cso\` | OWASP + STRIDE 보안 감사 |` 행을 삭제한다.
  - `기본 워크플로우`(280행): `불확실한 기획 · 보안 변경 · 반복 버그` → `불확실한 기획 · UI/설계 검토 · 반복 버그`.
- **`docs/development/spec/ops-skill-routing.md`**
  - 상단 매핑 표(20행): `보안 점검 (OWASP + STRIDE)` 행을 `/cso`·`security-review` 대신 일반 보안 감사 요청(개발 단계 기본 선택 — 사용자 요청 시 독립 읽기 전용 서브에이전트 또는 `codex exec`에 OWASP·STRIDE·신뢰 경계 보안 감사 요청, 수정 후에는 `pnpm wf status`의 `git diff <커밋>..HEAD` 범위만 재점검)으로 교체한다.
  - `스킬 다이어트와 조건부 호출`(31행): `/gstack-cso`와 `gstack-cso(보안 점검, 요청 시 선택)·`를 제거하고 활성 7개 스킬 기준으로 갱신한다.
  - `독립 코드 리뷰어 스위칭과 자동 폴백` 하단 보안 점검 문단(84행): `/cso`·`/gstack-cso` 대신 같은 worktree의 독립 읽기 전용 서브에이전트나 `codex exec`에 `pnpm wf status` 범위와 보안 감사 요청을 넘기고 `pass cso`로 기록하도록 수정한다.
  - `도구 스택과의 관계`(120행): `(기획 리뷰·설계 검토·QA·보안·배포)` → `(기획 리뷰·설계 검토·QA·배포)`.
  - 최하단 `## 기각된 대안`에 링크 없이 한 줄을 추가한다:
    `- **\`/cso\`(\`gstack-cso\`) 전용 보안 스킬 유지** (2026-12-28 반전) — 업스트림 \`gstack\` 1.116.0.0(PR #4833)에서 공식 제거되어 독립 읽기 전용 일반 보안 감사 요청으로 대체`
- **`docs/development/workflow/verification.md`**
  - 3, 5, 30, 34행의 `/cso` 표기를 일반 보안 감사 요청 기준으로 교체한다.
  - **절차 문서 글자 수 예산 준수:** 현재 배달 대상 6개 절차 문서 합계는 `14,818`자이며 상한은 `14,900`자다(여유 82자). `verification.md` 수정 순증을 +10자 이내(총 `14,830`자 이하)로 유지해 `STEP_DOC_LIMIT` 상향 없이 통과시킨다.
- **`docs/development/workflow/README.md`**
  - 12행 표의 `verification` 행과 48행의 `invalidate` 설명에서 `/cso`를 `보안 감사`로 교체한다.
- **`docs/development/troubleshooting/wf-tool-recovery.md`**
  - 18행의 대체 도구 금지 예시(`gstack이 고장 나서 /cso 대신 security-review를 쓰는 것`)를 현재 정본과 모순되지 않는 예시(`예: 브라우저 점검 도구인 gstack-browse가 고장 나서 확인 없이 다른 수단으로 대신하는 것`)로 교체한다.

## 6. 보안·신뢰 경계와 엣지 케이스 점검

- **신뢰 경계 유지:** `.agents/hooks/**`, `.claude/lib/**`, `.claude/workflow.mjs`, `tests/workflow/helpers/**`를 수정하므로 이번 슬라이스 자체가 `CSO_PATHS` 대상이다. `CSO_PATHS` 목록, `session-check-agy.mjs`의 DI 격리·`phase` 정화·경로 판별, `decideTransition`의 전이 게이트는 일절 약화시키지 않는다.
- **명령 문자열 안전성:** `formatCsoDiffRange(csoCommit)`는 `csoBaseUsable`이 `git merge-base --is-ancestor`로 검증한 커밋 해시를 터미널 안내 문자열로만 조합하며, 셸 명령으로 직접 실행하지 않는다.
- **재진입·하위 호환:** 기존 `.claude/workflow-state.json`이나 레거시 픽스처(`cso_commit` 누락 상태)에서 `status`·`invalidate`·`pass cso`·`approve-pr`이 모두 예외 없이 동작하며, `csoRequired: true`로 전환 시 필수 게이트 안내와 차단도 그대로 작동한다.

## 7. 테스트와 검증 전략

- **`qa-setup` 단계:**
  - `game/**` 변경이 없으므로 `pnpm wf skip-qa "워크플로 훅·CLI·정본 문서 변경만 포함하며 game/** 변경 없음"`으로 QA 문서를 생략한다.
  - 기존 소유 테스트 파일인 `tests/workflow/AgySessionCheck.test.ts`에 `gstack-cso` 부재 시 무경고·`gstack-browse` 단독 누락 경고(RED) 테스트를 먼저 추가하고 `pnpm wf ready-impl tests/workflow/AgySessionCheck.test.ts`로 단일 RED 실패를 확인해 `implementation`으로 진입한다.
- **자동 검증 (`implementation` · `verification`):**
  - 수정한 테스트 7종 개별 실행(`--reporter=dot`) 및 `ClaudeMdSplit.test.ts`·`CanonDoc.test.ts`·`DocsReferences.test.ts` 확인.
  - `pnpm wf start-verification` 및 `pnpm wf verify`로 biome, typecheck, 전체 vitest, `check-links`, `check-docs` 일괄 통과 확인.
  - 잔여 참조 확인: 제외 범위(`sessions/`, `qa/`, `backlog*.md`, `etc/`, 과거 기록 2곳, 미변경 주석) 밖에서 `gstack-cso`·`/cso`·`CSO_DIFF_COMMAND`·`gstack-cso-launcher`가 0건임을 `git grep`으로 재검증한다.
- **수동 확인 체크리스트 (`skip-qa` 대체 기록):**
  - [ ] 새 Antigravity 세션 시작 시 `gstack-cso` 누락 `[!CAUTION]` 배너가 더 이상 뜨지 않는다(CLI 확인 완료: `'{}' | node .agents/hooks/session-check-agy.mjs` 빈 출력·종료 코드 0).
  - [x] `pnpm wf status` 출력에서 `cso: 선택(요청 시 · ...)`과 `다음 보안 감사 (요청 시): 전체 (기록 없음)`이 정상 표시된다.
  - [x] 정본 갱신 기록: `pnpm wf canon-done docs/development/spec/ops-environment.md docs/development/spec/ops-skill-routing.md docs/development/workflow/verification.md docs/development/workflow/README.md` 실행.

## 8. 예상 변경 규모와 PR 크기 재점검

| 항목 | 측정치 | 기준 | 판정 |
|---|---|---|---|
| 핵심 프로덕션 코드 파일 | **4개** (`.agents/hooks/session-check-agy.mjs`, `.claude/lib/change-set.mjs`, `.claude/lib/transition.mjs`, `.claude/workflow.mjs`) | 5~8개 이하 | 이내 |
| 예상 프로덕션 코드 변경량 | **약 60줄** (순증 ±10줄 이내) | 300~400줄 이하 | 이내 |
| 부수 파일 (테스트·문서) | 테스트 7개 + 정본·규칙·절차·복구 문서 6개 (총 17개 파일) | 단일 관심사 동반 동기화 | 허용 |
| 관심사 수 | **1개** (`gstack-cso` 퇴역에 따른 `/cso` 의존성·안내 통일) | 1개 | 이내 |

- **최종 판정:** 핵심 코드 파일 4개·약 60줄·단일 관심사 1개로 **단일 슬라이스 `gstack-cso-retire` 유지**가 적합하다. 코드 출력과 정본 문서가 1:1로 맞물려 있어 한 PR에서 함께 병합해야 중간 불일치가 생기지 않는다.
