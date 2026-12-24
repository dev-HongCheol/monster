# `WfSandbox.ts` 도우미 관심사 분할 및 `M3` 회귀 보강 (`F183c-2`)

- **작성일:** 2026-12-24
- **상태:** 완료 (PR #161, 2026-12-24)
- **브랜치:** `feat/f183c-2-wfsandbox-split`
- **백로그:** `F183c-2` (완료 시 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관, [`next-up.md`](../next-up.md) `§0`의 `F183c-3`을 `열림`으로 전환)
- **정본:** 없음 — 테스트 도우미 내부 관심사 분할(파사드 호환 유지)과 회귀 테스트 보강이며 워크플로·코드 규칙 명세 변경 없음
- **독립 코드 리뷰어:** `gpt` (`high` 권장, 2026-12-24 사용자 선택)

---

## 1. 문제 · 성공 기준 · 비목표

### 1.1 배경과 문제

[`tests/workflow/helpers/WfSandbox.ts`](../../../tests/workflow/helpers/WfSandbox.ts)는 현재 **1,385줄 / UTF-8 58,759 B**로, 코드 컨벤션 정본([`spec/code-conventions.md`](../spec/code-conventions.md#파일--클래스-명명))의 파일 크기 경고선(800줄 또는 40,960 B)과 도구 1회 읽기 상한(46,080 B)을 크게 넘겼다. 이 파일 하나에 임시 저장소 수명주기, 경로 보안 경계, Git 허용 목록 실행기, 워크플로 CLI·가짜 `pnpm`·Claude 편집 잠금 훅 실행기, Antigravity 4종 훅 실행기, 심볼릭 링크 경유 실행기, 호스트 셸 인자 프로브가 전부 섞여 있어 수정·검토 시 매번 파일 전체를 나눠 읽어야 한다. 또한 `tests/**/helpers/**`는 `CSO_PATHS` 보안 경계이므로 파일이 비대할수록 보안 검토 범위도 불필요하게 넓어진다.

함께 남은 과제로 `F183b-2` 3차 코드 리뷰에서 보류된 `M3`([`f183b-2-gate-session-di-review-issues.md`](../../qa/f183b-2-gate-session-di-review-issues.md))가 있다. [`tests/workflow/GeminiCoexistenceCore.test.ts`](../../../tests/workflow/GeminiCoexistenceCore.test.ts)의 논리 링크 샌드박스 회귀 단언(L608-618)은 실제 호출부인 `prepareAgyGateInvocation` 대신 저수준 함수 `assertPathWithinSandbox`만 직접 호출한다. 이 상태에서는 `prepareAgyGateInvocation`이 실경로 반환값을 논리 샌드박스와 재비교하는 `I5` 버그로 되돌아가더라도 테스트가 실패하지 않고 통과(거짓 초록)한다.

### 1.2 성공 기준

1. `tests/workflow/helpers/WfSandbox.ts`를 책임별 내부 모듈 4개(`WfSandboxCore.ts` · `WfCliRunner.ts` · `WfAgyHooks.ts` · `WfAgyLinkedHook.ts`)와 얇은 하위 호환 파사드 `WfSandbox.ts`로 분할해, 5개 파일 모두 **600줄 / 26,000 B 이하**(경고선 800줄 / 40,960 B 대비 25% 이상 여유)를 만족한다.
2. 기존 17개 테스트 파일(`tests/workflow/` 16개 + `tests/docs/DocLinks.test.ts` 1개)의 `./helpers/WfSandbox` 및 `../workflow/helpers/WfSandbox` import 경로를 바꾸지 않고 전부 통과하며, `WfSandbox.ts` 파사드는 명시적 named re-export로 기존 공개 심볼 31개와 신규 `prepareAgyGateInvocation` 1개(총 32개: 타입 12 + 런타임 20)만 노출하고 내부 공유 헬퍼(`ROOT` · `sandboxRootOf` · `envFor` · `envWithIsolatedTmp` · `prepareAgySessionCheckInvocation` · `fastImport` · `sandboxes`)는 노출하지 않는다. 런타임 20개 일치 단언과 함께 타입 12개 전수 컴파일 계약을 `WfSandbox.test.ts`에 둔다.
3. 기존 보안 경계(`ALLOWED_GIT`, `ALLOWED_ENV`, `assertPathWithinSandbox`, `rejectSymlinkBeforeDotDot`, `ALLOWED_HUMAN_GATE_ENV_KEYS`, `ALLOWED_AGY_PRODUCT_DIRS`, `LINKED_AGY_HOOK_PATHS`, `ALLOWED_LINKED_AGY_MODES`, `DIRECT_PREFIX_ARGS`, 플랫폼 셸 메타문자 차단)와 기존 예외 메시지 문자열을 변경 없이 보존한다. 기존에 미강화 상태였던 경로(`runWfFromSubdir` `subdir`, `runFakePnpm` `extraEnv`, `runAgyHumanGateHook` `execCwd`, `probeDirectCommandArgvInPlatformShell`의 문자열 접두사 소속 검사)는 동작 불변 원칙에 따라 그대로 이관하고 이번 슬라이스 범위 밖으로 구분한다.
4. `prepareAgyGateInvocation`을 export하고 [`tests/workflow/WfSandbox.test.ts`](../../../tests/workflow/WfSandbox.test.ts)에 실제 논리 링크 샌드박스(`logicalTmp -> realTmp`, `logicalSandbox` 부모·실경로 부모·불일치 3중 전제 단언 포함)에서 `prepareAgyGateInvocation`과 `prepareAgyThinkingGateInvocation`을 직접 호출하는 `M3` 회귀 테스트(미생성 하위 `cwd` 생성 전·후, `cwd` 생략 기본 경로, 외부 이탈·링크 뒤 `..` 거부, `mkdirSync` 직후 외부 링크 교체 TOCTOU 재검증 포함)를 추가한다.
5. `GeminiCoexistenceCore.test.ts` L608-618의 중복 `assertPathWithinSandbox` 논리 링크 블록과 미사용 import를 제거해 `WfSandbox` 경로 경계 회귀 테스트 소유권을 `WfSandbox.test.ts` 한 곳으로 일원화한다.
6. 전체 `pnpm wf verify`(타입체크 · Biome · 전체 Vitest)와 보안 점검(`/gstack-cso`, `CSO_PATHS` 해당)이 모두 통과한다.

### 1.3 비목표 (범위 밖)

- 기존 17개 테스트 파일(`tests/workflow/` 16개 + `tests/docs/DocLinks.test.ts` 1개)의 `WfSandbox` import 경로를 내부 모듈 경로로 일괄 교체하지 않는다(파사드 호환 유지).
- `prepareAgyGateInvocation` export(및 기본 인자 `opts = {}` 부여) 외의 런타임 동작·허용 목록·예외 메시지 변경은 수행하지 않는다. 기존 미강화 경로(`runWfFromSubdir` `subdir`, `runFakePnpm` `extraEnv`, `runAgyHumanGateHook` `execCwd`, `probeDirectCommandArgvInPlatformShell`의 문자열 접두사 검사)와 Windows UNC 경로(`\\server\share`) 지원 확대는 이번 분할 범위 밖이며, 기존과 동일하게 로컬 `os.tmpdir()` 드라이브 경로만 지원 범위로 유지한다.
- `F183c-3`(`WorkflowDiet` · `WfCliCostTrim` · `ClaudeMdSplit` 성능 최적화 및 `F130` 판정), `F183c-4`(잔여 800줄 초과 테스트 분할), `F184`(`human-gates-agy.mjs` · `gate-scripts.mjs` 3단 실행 모드 가드 통일)은 후속 슬라이스에서 다룬다.

---

## 2. 대안 비교

| 대안 | 구성 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (미분할 / 2분할)** | 미분할(1,385줄) 또는 Core(~660줄) + Agy(~700줄) | 미분할은 경고선(800줄/40 KiB) 초과가 남고, 2분할도 양쪽 파일이 700줄에 근접해 `F184` 등 소규모 확장만으로도 경고선을 다시 넘긴다. | 기각 |
| **안 B (3내부 + 파사드 = 4파일)** | `WfSandboxCore`(~545줄) + `WfCliRunner`(~240줄) + `WfAgyHooks`(~640줄, 링크 훅 포함) + `WfSandbox`(~65줄) | `prepareAgySessionCheckInvocation`을 파일 밖으로 빼지 않아도 되지만, `WfAgyHooks`가 이미 640줄이라 `F184`에서 `human-gates-agy` 링크 실행을 추가하면 670줄 이상으로 커진다. | 기각 |
| **안 C (4내부 + 파사드 = 5파일, 채택)** | `WfSandboxCore`(~545줄) + `WfCliRunner`(~240줄) + `WfAgyHooks`(~505줄) + `WfAgyLinkedHook`(~155줄) + `WfSandbox`(~70줄) | 모든 파일이 600줄 / 26,000 B 이하로 1회 읽기 여유가 충분하고, 각 파일 역할이 한 문장으로 분명하며, `F184` 확장 시 수정 지점이 `WfAgyHooks`와 `WfAgyLinkedHook`으로 깔끔히 갈린다. 변경 파일도 테스트 2개 포함 총 7개로 작은 PR 기준(5~8개) 안쪽이다. | **채택** |

`M3` 논리 링크 샌드박스 재현 방식도 두 가지 대안을 비교했다.

- **테스트 전용 등록 함수/파라미터 추가 (기각):** `prepareAgyGateInvocation`에 임의 샌드박스 인자를 추가하거나 `registerSandboxForTest`를 노출하면 테스트 파일이 임의 경로를 샌드박스로 주입할 수 있어 `CSO_PATHS` 보안 경계가 약화된다.
- **`os.tmpdir()` 일시 스파이 + 실제 `makeRepo()` 생성 (채택):** `WfSandboxCore.ts`는 기존과 동일하게 `import os from 'node:os'`로 `os.tmpdir()`를 호출한다. 테스트에서 독립 임시 폴더(`wf-logical-sb-*`) 안에 `real-tmp`와 이를 가리키는 디렉터리 링크 `logical-tmp`를 만든 뒤, `makeRepo()` 1회 호출 동안만 `vi.spyOn(os, 'tmpdir').mockReturnValue(logicalTmp)`를 적용하고 즉시 복원한다. 그러면 `sandboxes` 배열에 등록되는 실제 샌드박스 경로 자체가 `logical-tmp/wf-sandbox-*`가 되어, 보안 경계를 1바이트도 완화하지 않고 Windows·Linux·macOS 어디서나 `logicalSandbox !== realSandbox` 환경을 실제 파일시스템으로 재현한다.

---

## 3. 상세 분할 설계 및 구현 사양

### 3.1 모듈 의존성 방향 (단방향 DAG, 순환 참조 0건)

> **쉬운 풀이:** 거대한 도우미 파일 하나를 기반·CLI 실행·Antigravity 훅·링크 훅 네 층으로 나누고, 기존 `WfSandbox.ts`는 바깥 창구 역할만 맡아 기존 테스트 17개 파일이 수정 없이 그대로 돌아가게 한다.

```
Layer 0: WfSandboxCore.ts      (Node 내장 모듈만 import — sandboxes 단일 소유)
            ▲            ▲
Layer 1: WfCliRunner.ts  WfAgyHooks.ts
            │            ▲       │
Layer 2:    │   WfAgyLinkedHook.ts (Core + AgyHooks import)
            │            │       │
Layer 3: WfSandbox.ts (명시적 named re-export 전용 파사드 — 32개 공개 심볼)
```

모든 분할 파일은 `tests/workflow/helpers/` 동일 디렉터리에 `PascalCase.ts`로 배치하며, `code-conventions.md`에 따라 파일 최상단 `@file` 블록 주석은 쓰지 않는다.

### 3.2 `tests/workflow/helpers/WfSandboxCore.ts` (신규, ~545줄 / ~23 KB)

> **쉬운 풀이:** 임시 시험 저장소를 만들고 지우는 작업, 경로가 임시 폴더 밖으로 새지 않게 막는 검사, 허용된 `git` 명령만 실행하는 핵심 기반을 한곳에 모은다.

- **단일 상태 소유:** `const sandboxes: string[] = []`를 모듈 비공개로 유지한다. 원소 추가는 `makeRepo`에서만, 삭제는 `cleanupSandboxes`에서만 수행한다.
- **공개 export (`WfSandbox.ts` 파사드 재노출 대상, 10개):**
  - 값·함수(7개): `DELIVERED_PHASES`, `stubDoc`, `assertPathWithinSandbox`, `git`, `makeRepo`, `createRepoLinkAlias`, `cleanupSandboxes`
  - 타입(3개): `SandboxState`, `RepoOptions`, `RunResult`
- **내부 모듈 공유 전용 export (`WfSandbox.ts` 파사드 비노출, 4개):**
  - `ROOT`: `path.resolve(HERE, '../../..')` (모든 `tests/workflow/helpers/*.ts`가 공유하는 저장소 루트)
  - `sandboxRootOf(dir: string): string | null`: 읽기 전용 소속 샌드박스 조회
  - `envFor(dir: string): NodeJS.ProcessEnv`: Git 격리 환경변수 생성
  - `envWithIsolatedTmp(baseEnv: NodeJS.ProcessEnv, tmpDir: string): NodeJS.ProcessEnv`: 대소문자 무관 `TMP`/`TEMP`/`TMPDIR` 제거 후 격리 임시 경로 주입
- **비공개 유지(절대 미노출):** `sandboxes`, `ALLOWED_GIT`, `FAKE_PNPM_SRC`, `AUTHOR`, `STATE_FILE`, `isSameOrInside`, `rejectSymlinkBeforeDotDot`, `installFakePnpm`, `dataBlock`, `commitBlock`, `fastImport`.
- **테스트 스파이 호환 계약:** `import os from 'node:os'` 기본 import를 유지하고 `makeRepo` 안에서 `os.tmpdir()`를 호출한다(구조분해 `import { tmpdir }` 금지 — `vi.spyOn(os, 'tmpdir')` 차단 방지).

### 3.3 `tests/workflow/helpers/WfCliRunner.ts` (신규, ~240줄 / ~10 KB)

> **쉬운 풀이:** `workflow.mjs` CLI, 가짜 `pnpm`, Claude 편집 잠금 훅, 플랫폼 셸 인자 대조 프로브처럼 Antigravity 전용 훅을 제외한 프로세스 실행 도우미를 묶는다.

- **의존:** `WfSandboxCore.ts` (`ROOT`, `type RunResult`, `envFor`, `sandboxRootOf`)
- **공개 export (`WfSandbox.ts` 파사드 재노출 대상, 6개):**
  - `runWf`, `runWfFromSubdir`, `runFakePnpm`, `runGateHook`, `runLinkedGateHook`, `probeDirectCommandArgvInPlatformShell`
- **보안 경계 보존 및 기존 한계 구분:**
  - 보존: `ALLOWED_ENV = /^WF_[A-Z_]+$/` (`runWf`의 `extraEnv` 검증), `probeDirectCommandArgvInPlatformShell`의 `sandboxRootOf(repo)` 검사·`/[;&|<>()$`\\\r\n]/` 메타문자 차단·고정 `echo-argv.cjs` 실행, `runGateHook`의 `permissionDecision === 'deny'` 및 비어 있지 않은 `permissionDecisionReason` 검증, 모든 기존 예외 메시지 문자열.
  - 기존 한계 유지(이번 분할 범위 밖): `runWfFromSubdir`의 `subdir` 미검증, `runFakePnpm`의 `extraEnv` 허용 목록 미적용, `probeDirectCommandArgvInPlatformShell`의 문자열 접두사 소속 검사는 기존 동작 그대로 이관한다.

### 3.4 `tests/workflow/helpers/WfAgyHooks.ts` (신규, ~505줄 / ~21 KB)

> **쉬운 풀이:** Antigravity 훅 4종(편집 잠금·사람 게이트·세션 점검·생각 레벨 감시)의 입력과 격리 환경을 준비하고 실행하는 코드를 모으고, 편집 잠금 준비 함수(`prepareAgyGateInvocation`)를 직접 테스트할 수 있게 내보낸다.

- **의존:** `WfSandboxCore.ts` (`ROOT`, `type RunResult`, `assertPathWithinSandbox`, `envFor`, `envWithIsolatedTmp`, `sandboxRootOf`)
- **공개 export (`WfSandbox.ts` 파사드 재노출 대상, 11개):**
  - 타입(5개): `AgyGateHookOptions`, `AllowedHumanGateEnvKey`, `AgyHumanGateOptions`, `AgySessionCheckOptions`, `AgyThinkingGateOptions`
  - 함수(6개): **`prepareAgyGateInvocation`**(신규 export, `opts: AgyGateHookOptions = {}` 기본값 부여), `runAgyGateHook`, `runAgyHumanGateHook`, `runAgySessionCheckHook`, `prepareAgyThinkingGateInvocation`, `runAgyThinkingGateHook`
- **내부 모듈 공유 전용 export (`WfSandbox.ts` 파사드 비노출, 1개):**
  - `prepareAgySessionCheckInvocation` (`WfAgyLinkedHook.ts`가 `'session-check-agy'` 직접 실행 모드에서 재사용. 내부에서 `sandboxRootOf` · `assertPathWithinSandbox` · `ALLOWED_AGY_PRODUCT_DIRS` 검증을 수행하며 프로세스를 띄우지 않는다.)
- **보안 경계 보존 및 기존 한계 구분:**
  - `prepareAgyGateInvocation`: `sandboxRootOf(repo)` → `assertPathWithinSandbox(sandbox, repo)` → 원본 논리 경로 `rawCwd = opts.cwd ?? repo` 검증 → 미존재 시 `mkdirSync` → `rawCwd` 원본 논리 경로로 재검증 → 검증된 실경로 `execCwd` 반환(`I5` 불변식 보존).
  - `ALLOWED_HUMAN_GATE_ENV_KEYS` 및 `GIT_*`·`SSH_ASKPASS*`·`HUSKY` 대소문자 무관 선제 제거(기존 한계 유지: `runAgyHumanGateHook`의 `opts.execCwd ?? repo`는 기존과 동일하게 `assertPathWithinSandbox` 미적용 상태로 이관).
  - `ALLOWED_AGY_PRODUCT_DIRS` 및 `assertPathWithinSandbox(fakeHome, skillDir)`.
  - `prepareAgyThinkingGateInvocation`의 6종 경로(`repo` · `execCwd` · `transcriptPath` · `tmp-thinking-guard` · `monster-agy-thinking-guard` · `home-thinking-guard`) 검증 및 `envWithIsolatedTmp`.

### 3.5 `tests/workflow/helpers/WfAgyLinkedHook.ts` (신규, ~155줄 / ~7 KB)

> **쉬운 풀이:** 저장소 루트를 심볼릭 링크로 감싸 Antigravity 훅을 직접 실행하거나 모듈로 불러와 실행 모드 가드를 시험하는 전용 도우미를 분리한다.

- **의존:** `WfSandboxCore.ts` (`ROOT`, `type RunResult`, `assertPathWithinSandbox`, `envFor`, `envWithIsolatedTmp`, `sandboxRootOf`), `WfAgyHooks.ts` (`type AgyGateHookOptions`, `type AgySessionCheckOptions`, `type AgyThinkingGateOptions`, `prepareAgyGateInvocation`, `prepareAgySessionCheckInvocation`, `prepareAgyThinkingGateInvocation`)
- **공개 export (`WfSandbox.ts` 파사드 재노출 대상, 5개):**
  - 타입(4개): `LinkedAgyHookName`, `LinkedAgyHookMode`, `LinkedAgyDirectPrefix`, `LinkedAgyHookOptions`
  - 함수(1개): `runLinkedAgyHook`
- **보안 경계 보존:** `LINKED_AGY_HOOK_PATHS`(`Map`), `ALLOWED_LINKED_AGY_MODES`(`Set`), `DIRECT_PREFIX_ARGS`(`Map`), `timeout: 15_000`, 격리된 가짜 홈·임시 폴더 주입.

### 3.6 `tests/workflow/helpers/WfSandbox.ts` (수정, ~70줄 / ~2.5 KB)

> **쉬운 풀이:** 기존 테스트들이 불러 쓰는 공식 진입점을 그대로 유지하면서, 내부 전용 도우미가 밖으로 새지 않게 허용된 32개 항목만 골라 다시 내보낸다.

- **와일드카드(`export *`) 사용 금지:** 내부 공유 헬퍼(`ROOT` · `sandboxRootOf` · `envFor` · `envWithIsolatedTmp` · `prepareAgySessionCheckInvocation`)가 파사드로 유출되는 것을 원천 차단하기 위해 명시적 `export { ... }`와 `export type { ... }`만 작성한다.
- **공개 심볼 32개 전체 목록:**
  - 런타임 값·함수 20개: `DELIVERED_PHASES`, `assertPathWithinSandbox`, `cleanupSandboxes`, `createRepoLinkAlias`, `git`, `makeRepo`, `prepareAgyGateInvocation`, `prepareAgyThinkingGateInvocation`, `probeDirectCommandArgvInPlatformShell`, `runAgyGateHook`, `runAgyHumanGateHook`, `runAgySessionCheckHook`, `runAgyThinkingGateHook`, `runFakePnpm`, `runGateHook`, `runLinkedAgyHook`, `runLinkedGateHook`, `runWf`, `runWfFromSubdir`, `stubDoc`
  - 타입·인터페이스 12개: `SandboxState`, `RepoOptions`, `RunResult`, `AgyGateHookOptions`, `AllowedHumanGateEnvKey`, `AgyHumanGateOptions`, `AgySessionCheckOptions`, `AgyThinkingGateOptions`, `LinkedAgyHookName`, `LinkedAgyHookMode`, `LinkedAgyDirectPrefix`, `LinkedAgyHookOptions`

### 3.7 테스트 보강 및 소유권 일원화 (`M3` 해소)

> **쉬운 풀이:** 파사드가 정확히 약속된 20개 기능만 내보내는지 검증하고, macOS `/var` 링크처럼 논리 경로와 실제 경로가 다른 환경에서 `prepareAgyGateInvocation`과 `prepareAgyThinkingGateInvocation`이 정상 통과하고 외부 이탈은 막는지 직접 시험한다.

#### `tests/workflow/WfSandbox.test.ts` 추가 검증 2종 (자식 프로세스 기동 0회)

1. **파사드 공개 API 경계 계약 테스트(런타임 20개 + 타입 12개):**
   - `import * as WfSandbox from './helpers/WfSandbox'`의 `Object.keys(WfSandbox).sort()`가 위 런타임 공개 심볼 20개 배열과 정확히 일치함을 단언한다.
   - 내부 전용 심볼(`ROOT`, `sandboxRootOf`, `envFor`, `envWithIsolatedTmp`, `prepareAgySessionCheckInvocation`, `fastImport`, `sandboxes`)이 파사드에 포함되지 않았음이 이 정확 일치 단언으로 자동 보장된다.
   - `import type { SandboxState, RepoOptions, RunResult, AgyGateHookOptions, AllowedHumanGateEnvKey, AgyHumanGateOptions, AgySessionCheckOptions, LinkedAgyHookName, LinkedAgyHookMode, LinkedAgyDirectPrefix, LinkedAgyHookOptions, AgyThinkingGateOptions } from './helpers/WfSandbox'` 12개 공개 타입 전체를 빈 계약 객체 타입 어노테이션에 참조해, `tsc -p tsconfig.tests.json`이 미사용 타입 누락까지 컴파일 시점에 자동 검출하도록 고정한다.
2. **논리 링크 샌드박스 `prepareAgyGateInvocation` · `prepareAgyThinkingGateInvocation` 직접 호출 회귀 테스트 (`M3` 해소):**
   - `os.tmpdir()` 직하에 독립 임시 폴더 `realBase`(`wf-logical-sb-*`)를 만들고, 그 안에 `real-tmp` 디렉터리와 이를 가리키는 링크 `logical-tmp`(Windows `junction` / POSIX `dir`)를 생성한다.
   - `makeRepo({ phase: 'planning', git: false })` 1회 호출 동안만 `vi.spyOn(os, 'tmpdir').mockReturnValue(logicalTmp)`를 적용한 뒤 `try/finally`에서 즉시 복원해 다른 테스트나 후속 호출에 영향을 주지 않는다.
   - **3중 전제 단언(거짓 초록 방지):** `logicalSandbox = path.dirname(linkedRepo)`와 `realSandbox = fs.realpathSync.native(logicalSandbox)`에 대해 (a) `expect(path.dirname(logicalSandbox)).toBe(path.resolve(logicalTmp))`로 `os.tmpdir()` 스파이 적용을 확정하고, (b) `expect(path.dirname(realSandbox)).toBe(fs.realpathSync.native(realTmp))`로 실경로 대상을 확정하며, (c) `expect(path.resolve(logicalSandbox)).not.toBe(realSandbox)`로 논리/실경로 불일치를 확인한다.
   - **검증 시나리오:**
     1. **`prepareAgyGateInvocation` 미생성 하위 `cwd` (I5 핵심 회귀 경로):** 존재하지 않는 `path.join(linkedRepo, '.agents', 'nested')`를 넘겨 예외 없이 통과하고, 반환 `cwd`가 `path.join(realSandbox, 'repo', '.agents', 'nested')` 실경로이며 실제로 디렉터리가 생성됐고 `env.CLAUDE_PROJECT_DIR === linkedRepo`임을 확인한다.
     2. **`prepareAgyGateInvocation` 이미 생성된 `cwd` 재호출 및 `cwd` 생략 기본 경로:** 재호출과 `prepareAgyGateInvocation(linkedRepo)`(인자 생략) 모두 실경로를 반환함을 확인한다.
     3. **`prepareAgyGateInvocation` 음수 대조군(보안 경계 유지):** 논리 링크 샌드박스 외부 경로(`path.join(realBase, 'outside')`)는 `/임시 폴더 밖/`, 링크 뒤 `..` 조합(`${logicalTmp}${path.sep}..${path.sep}real-tmp`)은 `/심볼릭 링크 뒤의 \.\. 경로/` 예외로 거부됨을 확인한다.
     4. **`mkdirSync` 직후 외부 링크 교체(TOCTOU) 생성 후 재검증 테스트:** `prepareAgyGateInvocation`과 `prepareAgyThinkingGateInvocation` 각각에 대해 아직 없는 하위 경로(`toctou-gate` · `toctou-thinking`)를 넘기되, `vi.spyOn(fs, 'mkdirSync').mockImplementationOnce(...)`가 실제 디렉터리 생성 대신 `realBase/outside`를 가리키는 링크를 그 자리에 생성하도록 주입한다. 생성 전 검증은 통과하지만 생성 직후 재검증이 `실경로가 임시 폴더 밖` 예외로 즉시 차단함을 단언해, 생성 후 재검증 줄이 삭제되는 회귀까지 탐지한다.
     5. **`prepareAgyThinkingGateInvocation` 논리 링크 샌드박스 동시 검증:** 미생성 `execCwd = path.join(linkedRepo, '.agents-thinking')`로 호출해 `cwd` · `tmpDir` · `env.HOME`이 모두 `realSandbox` 아래 실경로로 해석·생성되고 재호출도 통과함을 확인한다.
     6. **`assertPathWithinSandbox` 논리 링크 계약(기존 `GeminiCoexistenceCore.test.ts` 이관분):** 미생성/생성 후 모두 `realSandbox` 아래 실경로를 반환하고, 반환된 실경로를 다시 논리 샌드박스에 재입력하면 `/임시 폴더 밖/` 예외로 거부됨을 단언한다(JSDoc 재검증 규약 확인).
   - **정리 (`finally`):** `tmpdirSpy.mockRestore()` · `mkdirSpy` 복원 → `cleanupSandboxes()`(등록된 `logical-tmp/wf-sandbox-*` 먼저 정리) → `fs.rmSync(realBase, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })`.

#### `tests/workflow/GeminiCoexistenceCore.test.ts` 중복 정리

- L608-618의 `assertPathWithinSandbox` 논리 링크 블록(11줄)과 L39의 미사용 `assertPathWithinSandbox` import를 제거한다(나머지 `runAgyGateHook` · `runLinkedAgyHook` 경계 거부 단언은 그대로 유지).

---

## 4. 변경 파일 목록 및 단계별 작업 흐름

| 단계 | 파일 | 작업 | 예상 규모 |
|---|---|---|---|
| `qa-setup` | `tests/workflow/WfSandbox.test.ts` | 파사드 20개 런타임 + 12개 타입 경계 · `M3` 논리 링크 샌드박스 · TOCTOU 재검증 RED 테스트 추가 | +150줄 |
| `implementation` | `tests/workflow/helpers/WfSandboxCore.ts` | 신규 — 임시 저장소 · 경로 경계 · Git/FakePnpm 기반 | ~545줄 / ~23 KB |
| `implementation` | `tests/workflow/helpers/WfCliRunner.ts` | 신규 — CLI · 가짜 `pnpm` · Claude 훅 · 셸 프로브 실행기 | ~240줄 / ~10 KB |
| `implementation` | `tests/workflow/helpers/WfAgyHooks.ts` | 신규 — Antigravity 4종 훅 준비(`prepareAgyGateInvocation` export)·실행기 | ~505줄 / ~21 KB |
| `implementation` | `tests/workflow/helpers/WfAgyLinkedHook.ts` | 신규 — 심볼릭 링크 Antigravity 훅 실행·모듈 import 검증기 | ~155줄 / ~7 KB |
| `implementation` | `tests/workflow/helpers/WfSandbox.ts` | 수정 — 명시적 named re-export 파사드로 축소 | ~70줄 / ~2.5 KB |
| `implementation` | `tests/workflow/WfSandbox.test.ts` | 수정 — 임시 선택적 접근을 정식 `prepareAgyGateInvocation` named import로 정리 | 소폭 정리 |
| `implementation` | `tests/workflow/GeminiCoexistenceCore.test.ts` | 수정 — 이관된 `assertPathWithinSandbox` 중복 블록 및 미사용 import 제거 | -12줄 |
| `pr-ready` | `docs/development/next-up.md` | 수정(`pr-ready`) — `F183c-2` 제거 및 `F183c-3` `대기` → `열림` 전환 | 상태 확정 |
| `pr-ready` | `docs/development/backlog-implement-archive.md` | 수정(`pr-ready`) — `F183c-2` 완료 1줄 이관 | 상태 확정 |

### TDD `qa-setup` RED 검증 절차

1. `game/**` 변경이 없으므로 `node .claude/workflow.mjs skip-qa "WfSandbox 테스트 도우미 분할 및 M3 회귀 보강 전용(game/** 변경 없음)"`으로 QA 문서를 생략한다.
2. `tests/workflow/WfSandbox.test.ts`에 `import * as WfSandbox from './helpers/WfSandbox'` 기반 파사드 20개 공개 심볼 계약 테스트와 `M3` 회귀 테스트를 추가한다(아직 존재하지 않는 내부 모듈은 import하지 않고, 미export 상태인 `prepareAgyGateInvocation`을 선택적 타입으로 조회해 `expect(typeof prepareGate).toBe('function')`이 의도한 미구현 사유로 RED 실패하게 한다).
3. `pnpm exec vitest run tests/workflow/WfSandbox.test.ts --reporter=dot`으로 모듈 불러오기 오류 없이 의도한 단언만 RED 실패하는지 먼저 확인한 뒤 `pnpm wf ready-impl tests/workflow/WfSandbox.test.ts`로 `implementation`에 진입한다.

---

## 5. 수동 확인 체크리스트 (`skip-qa` 대체)

`game/**` 변경이 없으므로 QA 문서 대신 아래 항목을 검증 단계에서 확인한다.

1. [ ] 분할된 5개 파일(`WfSandboxCore.ts`, `WfCliRunner.ts`, `WfAgyHooks.ts`, `WfAgyLinkedHook.ts`, `WfSandbox.ts`)이 모두 **600줄 이하 및 UTF-8 26,000 B 이하**(경고선 800줄 / 40,960 B 대비 25% 이상 여유)인지 확인한다.
2. [ ] `WfSandbox.ts`에 `export *`가 없고, 기존 17개 테스트 파일의 `./helpers/WfSandbox` import 경로 변경 없이 전체 `pnpm wf verify`(타입체크 · Biome · 전체 Vitest)가 통과하며, `WfSandbox.test.ts`의 12개 공개 타입 컴파일 계약과 20개 런타임 일치 단언이 모두 통과하는지 확인한다.
3. [ ] `WfSandbox.test.ts`의 `M3` 테스트에서 3중 전제 단언(`logicalTmp` 부모 · `realTmp` 실경로 부모 · 논리/실경로 불일치)과 TOCTOU 생성 후 재검증 단언이 통과하고, 구현 GREEN 뒤 커밋 전 일시 변이 검증(1: `prepareAgyGateInvocation` 재검증을 실경로 `execCwd`로 되돌려 `I5` 회귀 실패 확인, 2: `mkdirSync` 뒤 재검증 줄을 제거해 TOCTOU 회귀 실패 확인, 3: 원복 후 GREEN 확인)으로 거짓 초록이 아님을 입증한다.
4. [ ] `WorkflowDiet.test.ts` W1(`helpers/`·`fixtures/` 밖 프로세스 기동 금지)과 `TestsFolderRefactor.test.ts` 4영역 가드가 모두 통과하는지 확인한다.
5. [ ] `tests/**/helpers/**` 변경으로 `CSO_PATHS` 해당함이 판정되므로, `verification` 단계에서 `/gstack-cso` 보안 점검(사용자 요청 시)과 독립 코드 리뷰를 통과하고 `node .claude/workflow.mjs canon-skip`을 기록한다.
6. [ ] `pr-ready` 스쿼시 머지 후 `node .claude/lib/gbrain-sync.mjs` 실행 및 `sources_status`로 신규 4개 파일 색인 반영을 확인한다.

---

## 6. 설계 리뷰 및 독립 코드 리뷰어

- **1차 독립 설계 리뷰 완료 (`gpt-6.3-astra`, `medium`, 2026-12-24, 판정: Critical 0건 · Important 4건 · Minor 4건 — 전 8건 반영 완료):**
  - **I1 (Important):** `mkdirSync` 이후 재검증 줄 삭제 회귀를 잡기 위해 `prepareAgyGateInvocation` · `prepareAgyThinkingGateInvocation` 양쪽에 `mkdirSync` 1회 스파이로 외부 링크를 교체 주입하는 TOCTOU 생성 후 재검증 단언을 추가했다(§1.2 · §3.7 · §5).
  - **I2 (Important):** 논리 링크 샌드박스 전제 단언을 `path.dirname(logicalSandbox) === path.resolve(logicalTmp)` · `path.dirname(realSandbox) === fs.realpathSync.native(realTmp)` · `path.resolve(logicalSandbox) !== realSandbox` 3중 단언으로 강화했다(§1.2 · §3.7).
  - **I3 (Important):** 보존할 기존 보안 경계와 이번 분할에서 동작 불변으로 그대로 이관하는 기존 미강화 경로(`runWfFromSubdir` `subdir`, `runFakePnpm` `extraEnv`, `runAgyHumanGateHook` `execCwd`, `probeDirectCommandArgvInPlatformShell` 문자열 접두사 검사)를 분리 명시했다(§1.2 · §1.3 · §3.3 · §3.4).
  - **I4 (Important):** `Object.keys(WfSandbox)` 20개 런타임 단언 외에 12개 공개 타입 전체의 컴파일 계약을 `WfSandbox.test.ts`에 추가해 `tsc`가 미사용 타입 누락까지 자동 검출하도록 보강했다(§1.2 · §3.7 · §5).
  - **M1~M4 (Minor):** GREEN 후 `I5` · TOCTOU 일시 변이 검증 절차 추가(M1), Windows UNC 경로 미지원 범위 명시(M2), 목표 크기 600줄/26,000 B 통일 및 `WfSandboxCore.ts` ~545줄 정정(M3), 기존 `WfSandbox` import 소비자 수 17개(`tests/workflow/` 16 + `tests/docs/DocLinks.test.ts` 1) 정정(M4)을 모두 반영했다.
- **독립 코드 리뷰어 권장:** **`gpt`** (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`, 2차 수정 확인 재리뷰 시 `medium` 또는 Gemini 전환 가능) — `CSO_PATHS` 보안 경계 도우미 5개 파일 분할과 `M3` 논리 링크 샌드박스 경계 회귀를 교차 모델로 검증한다.
