# 코드 리뷰 이슈 — hook-block-asset-meta

- **브랜치:** `feat/hook-block-asset-meta`
- **리뷰어:** `gpt` (1~4차 `codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`) → `gemini` (5~6차 수정 확인 재리뷰 — 사용자 선택에 따른 전환)
- **검토 범위 (최신):** `ddc3492..685b3b6`
- **계획 문서:** [`2026-12-08-hook-block-asset-meta-plan.md`](../development/sessions/2026-12-08-hook-block-asset-meta-plan.md)

---

## 1차 리뷰 (`ddc3492..b645713`)

- **검토 대상:** 변경 파일 5개 전체(`.claude/hooks/gate-scripts.mjs`, `.agents/hooks/gate-scripts-agy.mjs`, `tests/workflow/HookBlockAssetMeta.test.ts`, `docs/development/spec/ops-cocos-assets.md`, `docs/development/sessions/2026-12-08-hook-block-asset-meta-plan.md`). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건).
- **강점:**
  - `.meta` 판정을 단계 조회보다 먼저 수행해 대상·비대상 경로 모두 단계 조회 없이 판정했다(`.claude/hooks/gate-scripts.mjs:124`).
  - Claude Code와 Antigravity가 같은 판정 함수를 호출하고, 7개 단계에서 파일·디렉터리 `.meta` 거부 사유 일치와 Codex 이동·혼합 패치까지 검증했다(`.agents/hooks/gate-scripts-agy.mjs:134`, `tests/workflow/HookBlockAssetMeta.test.ts:141`, `346`).
- **종합 판정:** `No`

### Critical

1. **수정됨 (`c504d78`) — 끊어진 심볼릭 링크·junction을 신규 파일로 취급해 허용함**
   - **위치:** `.claude/hooks/gate-scripts.mjs:150`
   - **문제:** `canonicalizePath`가 `fs.realpathSync.native`의 모든 오류를 잡아 부모로 올라간 뒤 원래 이름을 붙여, 링크 항목은 존재하지만 대상 `.meta`가 아직 없는 끊어진 링크에 대해 허용을 반환하고 링크를 따라 보호 대상 `.meta`를 생성할 수 있었다.
   - **조치:** `canonicalizePath`가 먼저 `fs.lstatSync`로 항목 자체의 부재(`ENOENT`)와 링크 해석 실패를 구분하고, 항목이 존재하는데 `realpathSync.native`가 실패하면 예외를 던져 `editDenialReasonForFile`이 fail-closed로 차단하도록 수정했다. 끊어진 디렉터리 링크(실제 훅 프로세스)와 끊어진 파일 심볼릭 링크(단위 테스트) 회귀 테스트를 추가했다.

2. **수정됨 (`c504d78`) — 기존 `.meta`의 하드 링크를 통한 수정을 감지하지 못함**
   - **위치:** `.claude/hooks/gate-scripts.mjs:151`
   - **문제:** `realpath`는 같은 파일을 가리키는 다른 하드 링크 이름을 찾아 주지 않으므로, 보호 범위 밖 이름의 하드 링크로 접근해 기존 `.meta` 내용을 수정할 수 있었다.
   - **조치:** `canonicalizePath`에서 `fs.statSync(real)`로 `info.isFile() && info.nlink > 1`이면 예외를 던져 두 훅 모두 fail-closed로 차단하게 했다. 실제 `fs.linkSync` 기반 회귀 테스트를 추가했다.

### Important

1. **수정됨 (`c504d78`) — 저장소 루트 별칭과 저장소 안→밖 링크 조합 시 양쪽 검사에서 보호 경로를 놓침**
   - **위치:** `.claude/hooks/gate-scripts.mjs:173`, `tests/workflow/HookBlockAssetMeta.test.ts:241`
   - **문제:** `<alias>/game/assets/link-outside/a.meta`처럼 루트 별칭과 에셋 하위 외부 링크가 함께 있으면, 논리 경로는 저장소 밖(`../repo-link/...`)으로, 최종 실경로도 저장소 밖(`../outside-assets/...`)으로 빠져 양쪽 판정을 모두 통과할 수 있었다.
   - **조치:** `editDenialReasonForFile`에서 논리 경로와 최종 실경로 검사 뒤에 대상 경로의 모든 상위 디렉터리 실경로에 남은 꼬리를 붙여 `realRoot` 기준으로 추가 검사하도록 보강했다. `<alias>/game/assets/link-outside/a.meta`, `docs/link-to-assets/link-outside/a.meta`, 반대 방향(`workspacePaths: [alias]` + `<repo>/game/assets/link-outside/b.meta`) 회귀 테스트를 추가했다.

2. **수정됨 (`c504d78`) — Windows에서 파일 편집 승인 전에 UNC 네트워크 경로를 조회할 수 있음**
   - **위치:** `.claude/hooks/gate-scripts.mjs:179`
   - **문제:** 논리 경로가 허용되면 대상에 `realpathSync.native`를 호출하므로, Windows에서 UNC 경로(`\\host\share`, `//host/share`)가 들어오면 승인 전에 원격 공유 조회가 발생할 수 있었다.
   - **조치:** `isAmbiguousWindowsPath` 검사를 추가해 Windows에서 UNC·콜론(NTFS ADS·드라이브 상대 경로)·끝 점/공백 표기를 파일시스템 조회 전에 거절하도록 수정했다(NUL 문자는 OS 무관 차단). 파일시스템 미조회(`probed === []`) 단위 테스트와 Windows 호스트 실제 훅 프로세스 테스트를 추가하고, 정본(`ops-cocos-assets.md` §5)과 계획서를 동기화했다.

### Minor

1. **수정됨 (`c504d78`) — Claude 프로세스 테스트가 실제 거부 결정값(`permissionDecision: "deny"`)을 검증하지 않음**
   - **위치:** `tests/workflow/HookBlockAssetMeta.test.ts:38`, `tests/workflow/helpers/WfSandbox.ts:469`
   - **문제:** `parseClaudeGate`와 `runGateHook`이 `permissionDecisionReason`만 읽어 `permissionDecision: "deny"` 누락을 놓칠 수 있었다.
   - **조치:** `WfSandbox.runGateHook`이 `permissionDecision !== 'deny'`이면 예외를 던지도록 강화하고, `HookBlockAssetMeta.test.ts`의 `parseClaudeGate`도 결정값과 사유를 함께 반환해 `expect(parsed?.decision).toBe('deny')`를 검증하게 수정했다.

2. **수정됨 (`c504d78`) — 테스트 머리말이 세션 계획서 절 번호를 현재 계약의 근거로 참조함**
   - **위치:** `tests/workflow/HookBlockAssetMeta.test.ts:4`
   - **문제:** 현재 명세는 정본에 있고 세션 문서는 시점 기록이므로 문서 참조 방향(`docs-references.md` §2)과 어긋났다.
   - **조치:** 테스트 파일 머리말을 정본 `docs/development/spec/ops-cocos-assets.md` §5 참조로 변경했다.

---

## 재리뷰 (2차, `ddc3492..c504d78`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **검토 대상:** 변경 파일 6개 전체(`.claude/hooks/gate-scripts.mjs`, `.agents/hooks/gate-scripts-agy.mjs`, `tests/workflow/HookBlockAssetMeta.test.ts`, `tests/workflow/helpers/WfSandbox.ts`, `docs/development/spec/ops-cocos-assets.md`, `docs/development/sessions/2026-12-08-hook-block-asset-meta-plan.md`). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건).
- **강점:**
  - `.meta` 판정이 단계 조회보다 먼저 수행되고 거부 메시지에 대상 파일·UUID/씬 참조 영향·사용자 인계 조건·정본 경로가 모두 포함됐다(`.claude/hooks/gate-scripts.mjs:124`).
  - Claude Code와 Antigravity가 같은 파일 판정 함수를 호출하고, 7개 단계에서 실제 프로세스 `deny` 결정과 사유 일치를 검증했다(`.agents/hooks/gate-scripts-agy.mjs:134`, `tests/workflow/HookBlockAssetMeta.test.ts:148`).
- **종합 판정:** `No`

### Critical

1. **수정됨 (`b52fdf4`) — 정본 §5가 실제 프로젝트 훅 미연결 상태인 Codex를 상시 차단 경로로 서술함**
   - **위치:** `docs/development/spec/ops-cocos-assets.md:38`, `docs/development/sessions/2026-11-30-codex-patch-gate-plan.md:7`
   - **문제:** 저장소에는 `codexPatchDenialReason` 판정 함수만 있고 실제 Codex `apply_patch` 프로젝트 훅 연결은 별도 후속 작업으로 분리돼 있는데, 정본 §5가 세 경로 모두 실제 편집 시도를 차단하는 것처럼 읽히게 서술했다.
   - **조치:** 정본 §5와 계획서에서 실제 프로젝트 훅이 연결돼 차단하는 두 경로(Claude Code·Antigravity)와, 판정 함수를 공유하지만 실제 `apply_patch` 프로젝트 훅 연결은 후속 훅 등록 작업 대기 중인 Codex 판정기를 명확히 구분해 정정했다.

2. **수정됨 (`b52fdf4`) — `codex-patch-gate.mjs`가 조상 실경로 검사를 생략함**
   - **위치:** `.claude/lib/codex-patch-gate.mjs:194`, `tests/workflow/HookBlockAssetMeta.test.ts:498`
   - **문제:** 논리 경로와 최종 실경로만 검사해 루트 별칭과 에셋 하위 외부 링크가 겹치면 중간 저장소 경로의 `.meta` 차단을 놓쳤다.
   - **조치:** `codexPatchDenialReason`에 각 패치 대상의 상위 디렉터리 실경로 + 남은 꼬리 검사를 추가하고, 루트 별칭 + 안→밖 링크 조합과 저장소 안 링크 + 안→밖 링크 다중 조합 회귀 테스트를 추가했다.

### Important

1. **수정됨 (`b52fdf4`) — 조상 경로 조회에서 `ENOENT` 외 권한·I/O 오류를 무시하고 허용할 수 있음**
   - **위치:** `.claude/hooks/gate-scripts.mjs:278`
   - **문제:** 조상 루프의 `catch`가 모든 오류를 `continue`로 넘겨, 존재하는 조상에서 권한·I/O 오류가 나면 보호 경로를 확인하지 못한 채 허용할 수 있었다.
   - **조치:** `lstat(cursor)`가 `ENOENT`를 던질 때만 건너뛰고, `ENOENT` 외 오류와 `realpath(cursor)`의 모든 오류는 `PATH_UNRESOLVED_REASON`으로 fail-closed 차단하게 고쳤다. 조상 조회 `EACCES` 회귀 테스트를 추가했다.

2. **수정됨 (`b52fdf4`) — POSIX에서 디렉터리 심볼릭 링크 뒤 `..`가 이어지는 경로의 순차 해석 검증이 빠짐**
   - **위치:** `.claude/hooks/gate-scripts.mjs:231`, `tests/workflow/HookBlockAssetMeta.test.ts:200`
   - **문제:** `path.resolve`가 파일시스템 조회 전에 `..`를 제거하므로, `docs/link-to-scripts/../art.meta`처럼 OS가 심볼릭 링크를 먼저 따라간 뒤 부모로 올라가는 경로에서 훅과 도구의 대상이 달라질 수 있었다.
   - **조치:** `resolveSequentialTarget`을 추가해 `..` 세그먼트가 있는 경로는 기존 `path.resolve` 해석과 함께 OS 순차 해석(링크 먼저 해석 후 `..` 이동) 결과도 모두 검사하게 했다. POSIX 단위 테스트와 실제 두 훅 프로세스 회귀 테스트(및 일반 폴더 `..` 오탐 방지)를 추가했다.

### Minor

1. **수정됨 (`b52fdf4`) — `WfSandbox.runGateHook`이 사유 없는 `deny`를 `null`(허용)로 반환함**
   - **위치:** `tests/workflow/helpers/WfSandbox.ts:479`
   - **문제:** `permissionDecision === 'deny'`인데 `permissionDecisionReason`이 누락되면 `?? null`을 반환해 허용과 구분되지 않았다.
   - **조치:** `deny` 응답에서 문자열 사유가 누락되거나 비어 있으면 예외를 던지도록 수정했다.

---

## 재리뷰 (3차, `ddc3492..b52fdf4`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **검토 대상:** 변경 파일 7개 전체(`.claude/hooks/gate-scripts.mjs`, `.agents/hooks/gate-scripts-agy.mjs`, `.claude/lib/codex-patch-gate.mjs`, `tests/workflow/HookBlockAssetMeta.test.ts`, `tests/workflow/helpers/WfSandbox.ts`, `docs/development/spec/ops-cocos-assets.md`, `docs/development/sessions/2026-12-08-hook-block-asset-meta-plan.md`). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건).
- **강점:**
  - 루트 별칭과 저장소 안→밖 링크 조합을 실제 디렉터리 링크로 검사했고, Codex 이동 원본·목적지·혼합 패치 전체 거부를 검증했으며, 정본에 연결된 두 훅과 등록 대기 중인 Codex 판정기 상태를 명확히 적었다(`HookBlockAssetMeta.test.ts:294`, `583`, `ops-cocos-assets.md:38`).
- **종합 판정:** `No`

### Critical

1. **수정됨 (`1aed00c`) — 공백 문자로만 된 경로가 공통 판정기를 거치지 않고 허용됨**
   - **위치:** `.claude/hooks/gate-scripts.mjs:412`, `.agents/hooks/gate-scripts-agy.mjs:54`, `131`
   - **문제:** 두 훅이 `trim() === ''`인 경로를 버리고 대상 경로 없음으로 `allow()`를 반환해, POSIX에서 유효한 공백 이름 심볼릭 링크가 실경로 검사를 건너뛸 수 있었다.
   - **조치:** 두 훅 모두 빈 문자열(`""`)과 비문자열·누락 경로는 fail-closed `deny`로 차단하고, 공백 문자로만 된 비어 있지 않은 문자열(`" "`)은 원문 그대로 `editDenialReasonForFile`에 전달하도록 수정했다. 두 훅의 프로세스·POSIX 단위 회귀 테스트를 추가했다.

### Important

1. **수정됨 (`1aed00c`) — Windows에서 `junction/..`가 정상 문서 편집까지 오탐으로 차단함**
   - **위치:** `.claude/hooks/gate-scripts.mjs:238`, `364`, `tests/workflow/HookBlockAssetMeta.test.ts:416`
   - **문제:** Win32 경로 정규화는 `junction/..`를 입력 경로 부모로 먼저 상쇄하므로 Windows에서도 POSIX 순차 해석을 돌리면 실제로 편집하지 않을 에셋 경로를 오탐 차단했다.
   - **조치:** `resolveSequentialTarget`을 `!windows`(POSIX)일 때만 호출하도록 제한하고, Windows·POSIX 회귀 테스트 기대값을 OS별 실제 파일 열기 규칙에 맞게 분리했다.

2. **수정됨 (`1aed00c`) — 로컬 링크가 UNC 공유를 가리킬 때 거부 전 원격 조회가 일어날 수 있음**
   - **위치:** `.claude/hooks/gate-scripts.mjs:183`, `270`, `.claude/lib/codex-patch-gate.mjs:130`
   - **문제:** 전체 대상에 `lstat`·`realpath`를 바로 부르면 중간 링크가 UNC 원격 공유(`\\host\share`, `\\?\UNC\...`)를 가리킬 때 승인 전에 원격 SMB 조회가 발생할 수 있었다.
   - **조치:** `assertSafeWindowsPathChain`을 추가해 Windows에서는 상위 경로부터 세그먼트별로 로컬 `lstat`·`readlink`를 확인해 UNC·모호한 링크 목적지를 원격 조회 전에 차단하도록 하고, `gate-scripts.mjs`와 `codex-patch-gate.mjs` 양쪽에 적용했다. 하위 경로 `lstat`·`realpath` 미호출 회귀 테스트를 추가했다.

### Minor

1. **수정됨 (`1aed00c`) — 정본 §5에서 `..` 순차 해석이 적용되는 도구별 범위가 불분명함**
   - **위치:** `docs/development/spec/ops-cocos-assets.md:38`
   - **문제:** 세 경로가 공유하는 `.meta` 규칙과 도구별 `..` 해석 순서(POSIX/Windows 편집 훅 vs Codex `cwd` 기준 선행 정리)가 한 문장에 섞여 있었다.
   - **조치:** 정본 §5를 공통 경로 판정 규칙과 실행 환경·도구별 `..` 해석 순서로 나눠 명시했다.

---

## 재리뷰 (4차, `ddc3492..1aed00c`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **검토 대상:** 변경 파일 7개 전체. `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건).
- **강점:**
  - `.meta` 판정이 단계 조회보다 먼저 수행되고 상태 파일 누락·손상 시에도 두 훅이 동일한 거부 사유를 반환했다(`.claude/hooks/gate-scripts.mjs:124`, `tests/workflow/HookBlockAssetMeta.test.ts:151`).
  - 링크 뒤 `..` 순차 해석을 POSIX에 한정하고 Windows와 POSIX의 기대값을 정확히 분리 검증했다(`.claude/hooks/gate-scripts.mjs:463`, `tests/workflow/HookBlockAssetMeta.test.ts:417`).
- **종합 판정:** `No`

### Critical

1. **수정됨 (`70def97`) — Antigravity에서 경로 인자가 둘 이상이면 뒤쪽 보호 대상 경로를 검사하지 않을 수 있음**
   - **위치:** `.agents/hooks/gate-scripts-agy.mjs:53`
   - **문제:** `extractTargetPath`가 첫 번째 비어 있지 않은 키만 반환해 `Path`와 `TargetFile`이 동시에 들어오면 뒤쪽 키가 검사되지 않았다.
   - **조치:** `extractTargetPaths`로 변경해 비어 있지 않은 모든 경로 후보(중복 제거)를 추출하고 `main()`에서 모든 후보를 검사해 하나라도 차단되면 거부하도록 수정했다. 복수 키 동시 전달 회귀 테스트를 추가했다.

2. **수정됨 (`70def97`) — Windows 중첩 링크 검사에서 재귀 해석된 최종 경로를 기준 디렉터리로 쓰지 않음**
   - **위치:** `.claude/hooks/gate-scripts.mjs:248`
   - **문제:** `assertSafeWindowsPathChain`이 재귀 호출 반환값을 쓰지 않고 최초 `nextTarget`을 `current`로 두어, 중첩 링크 뒤 상대 목적지(`..`)가 이어질 때 기준 디렉터리가 어긋날 수 있었다.
   - **조치:** `assertSafeWindowsPathChain`이 최종 해석 경로를 반환하고 재귀 호출 결과를 `current`에 대입하도록 수정했다. 3단 중첩 링크 + 상대 UNC 링크 회귀 테스트를 추가했다.

### Important

1. **수정됨 (`70def97`) — `loadPhase`가 상태 파일을 열기 전에 Windows 링크 체인 사전 검사를 수행하지 않음**
   - **위치:** `.claude/hooks/gate-scripts.mjs:524`, `.agents/hooks/gate-scripts-agy.mjs:103`
   - **문제:** 코드·설정 파일 판정 시 `loadPhase`가 `.claude/workflow-state.json`을 바로 열어 `.claude`나 상태 파일이 UNC 링크일 경우 원격 조회가 발생할 수 있었다.
   - **조치:** 두 훅의 `loadPhase` 진입부에서 `assertSafeWindowsPathChain`으로 상태 파일 경로를 먼저 확인하고 실패 시 즉시 차단하도록 추가했다.

### Minor

1. **수정됨 (`70def97`) — 계획서 §3 첫 문장의 변경 파일 수가 §6 목록과 불일치함**
   - **위치:** `docs/development/sessions/2026-12-08-hook-block-asset-meta-plan.md:62`
   - **문제:** §3 첫 문장이 4개 파일로 한정돼 있었으나 §3.3과 §6에는 리뷰 반영으로 추가된 파일이 포함돼 있었다.
   - **조치:** §3 첫 문장을 최초 설계 기준 4개에서 시작해 최종 목록은 §6에 정리한다고 일치시켰다.

---

## 재리뷰 (5차, `ddc3492..70def97`)

- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트 — 사용자 선택에 따른 수정 확인 재리뷰 전환)
- **검토 대상:** 변경 파일 7개 전체. `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건). 직전 4차 지적 4건 모두 정상 반영 확인.
- **종합 판정:** `With fixes`

### Critical

없음.

### Important

1. **수정됨 (`685b3b6`) — `resolveSafeWindowsLinkTarget`의 드라이브 없는 볼륨 루트 상대 링크(`\...`) 드라이브 오해석**
   - **위치:** `.claude/hooks/gate-scripts.mjs:196-198`
   - **문제:** `path.win32.isAbsolute('\\Real\\net-link')`가 `true`를 반환해 `pathApi.resolve(candidate)`가 링크의 드라이브(`D:`) 대신 `process.cwd()`의 드라이브로 해석할 수 있었다.
   - **조치:** `isAbsolute` 분기를 제거하고 `pathApi.resolve(pathApi.dirname(linkPath), candidate)`로 통일해 타 드라이브 절대 경로·동일 드라이브 루트 상대 경로·상대 경로를 모두 링크 드라이브 기준으로 정확히 해석하도록 수정했다. `D:\Work\docs\vol-link` → `\Real\net-link` → UNC 체인 회귀 테스트를 추가했다.

2. **수정됨 (`685b3b6`) — 두 훅 `loadPhase`의 `assertSafeWindowsPathChain` 사전 검사 테스트 공백**
   - **위치:** `.claude/hooks/gate-scripts.mjs:528-533`, `.agents/hooks/gate-scripts-agy.mjs:106-112`, `tests/workflow/HookBlockAssetMeta.test.ts`
   - **문제:** 4차 리뷰 반영으로 추가된 `loadPhase` 사전 체인 검사를 실행·검증하는 회귀 테스트가 없었다.
   - **조치:** Windows 호스트에서 `.claude` 디렉터리에 순환 junction 루프를 구성해 두 훅(`runGateHook`·`runAgyGateHook`) 모두 `existsSync`/`readFileSync` 전에 `workflow-state.json 경로를 안전하게 확인할 수 없어 차단` 사유로 차단하는 프로세스 회귀 테스트를 추가했다.

### Minor

1. **보류 (후속 정리 후보) — `codex-patch-gate.mjs`와 `gate-scripts.mjs`의 Windows 모호 경로·정규화 중복**
   - **위치:** `.claude/lib/codex-patch-gate.mjs:110-150`
   - **조치:** 이번 슬라이스 범위를 최소화하기 위해 기존 `codex-patch-gate.mjs` 내부 구현을 유지하고, 후속 Codex 프로젝트 훅 등록 작업에서 공통화 여부를 함께 검토하도록 Draft PR 검토 포인트에 남긴다.

2. **수정됨 (`685b3b6`) — 계획서 §6 변경 파일 표에 3·4차 리뷰 반영 요약 누락**
   - **위치:** `docs/development/sessions/2026-12-08-hook-block-asset-meta-plan.md:163-164`
   - **조치:** §6 표의 `.claude/hooks/gate-scripts.mjs`·`.agents/hooks/gate-scripts-agy.mjs` 두 행에 최신 반영 요약을 보완했다.

---

## 재리뷰 (6차, `ddc3492..685b3b6`)

- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **검토 대상:** 전체 변경 파일 7개 및 증분 커밋 `70def97..685b3b6`(`.claude/hooks/gate-scripts.mjs`, `tests/workflow/HookBlockAssetMeta.test.ts`, `docs/development/sessions/2026-12-08-hook-block-asset-meta-plan.md`). `pnpm-lock.yaml`·생성 에셋·`.meta` 변경 없음(0건).
- **강점:**
  - `resolveSafeWindowsLinkTarget`이 `pathApi.resolve(pathApi.dirname(linkPath), candidate)`로 통일돼 타 드라이브·볼륨 루트 상대·상대 링크를 모두 링크 드라이브 기준으로 해석하고, `D:\Work\docs\vol-link` → `\Real\net-link` → UNC 체인 회귀 테스트가 추가됐다.
  - Windows `.claude` 순환 junction을 통해 두 훅 `loadPhase`의 사전 체인 검사를 실제 프로세스로 검증했다.
  - 계획서 §6 변경 파일 표가 최종 구현과 일치한다.
- **이슈:**
  - **Critical / Important:** 없음.
  - **Minor 1건 (보류 유지):** `.claude/lib/codex-patch-gate.mjs:110-150`의 Windows 모호 경로·정규화 중복은 후속 Codex 훅 등록 작업에서 공통화 여부를 검토하도록 Draft PR 검토 포인트에 남긴다.
- **미검증 항목 · 잔여 위험 · 되돌리기:**
  - **미검증 항목:** macOS/Linux 실장비에서의 POSIX 심볼릭 링크 프로세스 실행은 Windows 호스트에서 직접 돌릴 수 없어 `path.posix` 기반 단위 테스트로 검증했다.
  - **잔여 위험:** 파일 편집 도구 호출만 감시하므로 셸 명령 리다이렉션·스크립트를 통한 쓰기는 막지 못한다(백로그 F129 범위). Codex는 판정기만 준비돼 있고 실제 `apply_patch` 프로젝트 훅 연결은 후속 작업 대기 중이다.
  - **되돌리기:** 이 PR의 단일 squash 커밋을 `git revert`하면 훅 차단 규칙과 정본 §5가 변경 전 상태로 복원된다.
- **종합 판정:** `Yes` (병합 가능)
