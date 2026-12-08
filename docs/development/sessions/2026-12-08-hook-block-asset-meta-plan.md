# F161 — 편집 잠금 훅에서 Cocos 에셋 `.meta` 직접 쓰기를 상시 차단한다

- **작성:** 2026-12-08
- **브랜치:** `feat/hook-block-asset-meta`
- **상태:** 구현 진행 중
- **정본:** [`spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md) — AI의 `game/assets/**/*.meta` 직접 생성·수정을 편집 잠금 훅이 모든 단계에서 상시 차단하는 규칙과 예외·한계(§5, §1 연결)를 추가한다
- **닫는 백로그:** [`backlog-implement.md`](../backlog-implement.md) **F161** (`game/assets/` 아래 `.meta`를 AI가 쓰지 못하게 훅으로 막는다)
- **코드 리뷰어:** `gpt` (`codex exec` — 사용자 선택 확정, `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 문제와 성공 기준

### 문제

Cocos Creator는 `game/assets/` 아래의 모든 파일과 하위 폴더에 같은 이름의 `.meta` 파일을 생성해 UUID와 임포트 설정을 저장한다. 이 프로젝트는 Cocos 에디터가 임포트하면서 만든 `.meta`만 신뢰하며, AI가 `.meta`를 직접 만들거나 고치면 에디터 생성값과 달라져 씬·프리팹 참조가 깨질 수 있다.

현재 [`gate-scripts.mjs`](../../../.claude/hooks/gate-scripts.mjs)는 `.claude/workflow-state.json` 직접 편집과 코드·검사 설정 파일의 단계별 편집만 차단한다. `.meta` 파일은 코드 확장자(`CODE_EXT`)에도 설정 파일(`isCheckConfig`)에도 해당하지 않아, AI가 어느 워크플로 단계에서든 파일 편집 도구로 `game/assets/**/*.meta`를 생성·수정할 수 있는 빈틈이 남아 있다. `pnpm wf approve-pr`의 `listMissingAssetMeta`는 커밋 누락만 감지하므로, AI가 임의로 만든 `.meta`가 커밋되는 사고는 막지 못한다.

### 성공 기준

1. `game/assets/` 아래의 모든 `.meta` 파일(파일 메타 및 하위 디렉터리 메타 포함)에 대한 AI 파일 편집 시도를 모든 워크플로 단계(`planning`·`qa-setup`·`implementation`·`verification`·`user-verification`·`pr-ready`·`done`)와 상태 파일 누락·손상 상황에서도 상시 차단한다.
2. 차단 판정은 단일 진실인 `.claude/hooks/gate-scripts.mjs`에 두어 실제 프로젝트 훅으로 연결된 Claude Code(`Write|Edit|MultiEdit`)·Antigravity(`.agents/hooks/gate-scripts-agy.mjs`) 두 경로가 동일한 규칙과 거부 메시지로 동작하고, 후속 훅 등록 대기 중인 Codex 패치 판정기(`.claude/lib/codex-patch-gate.mjs`)도 같은 판정 함수와 조상 실경로 검사를 공유하게 한다.
3. Windows 대소문자 변형, 경로 구분자(`\`), `..` 상대 경로, 심볼릭 링크·Windows junction 별칭(저장소 밖→안, 저장소 안→밖 양방향)을 통한 우회를 모두 차단한다.
4. `game/assets/` 밖의 `.meta` 파일(`docs/sample.meta`, `game/assets.meta`, `game/assets-backup/a.meta`, 저장소 밖 파일)과 `game/assets/` 안의 비-`.meta` 파일(`ko.json`, `Player.ts`, `sample.meta.json`)에는 오탐 없이 기존 규칙을 유지한다.
5. 거부 메시지에 무엇이 막혔는지, 왜 막혔는지, 어떻게 처리해야 하는지, 정본 경로(`docs/development/spec/ops-cocos-assets.md`)를 모두 담는다.
6. 정본 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md)에 훅 차단 장치·우회 불가 원칙·병합 충돌 대응·셸 우회 한계를 반영한다.

### 범위 밖 (비목표)

- **실제 Codex `apply_patch` 프로젝트 훅 등록:** Codex 프로젝트 훅 연결과 `.codex/` 보호·진입점 검증은 기존 Codex 패치 게이트 계획([`2026-11-30-codex-patch-gate-plan.md`](2026-11-30-codex-patch-gate-plan.md))에서 별도 후속 작업으로 분리돼 있다. 이번 슬라이스에서는 판정기(`.claude/lib/codex-patch-gate.mjs`)의 공통 `.meta` 판정·조상 실경로 검사 정합성까지만 보장하고, 정본 §5에 실제 훅 미연결 사실을 명시한다.
- **셸 명령(`Bash`·`run_command`) 파일 쓰기 차단:** 코드 편집 잠금과 동일한 구조적 경계이며 별도 백로그 항목([`backlog-implement.md`](../backlog-implement.md) **F129**)에서 통합 처리한다. (파일 편집 훅과 Codex 경로의 Windows UNC·`:`·끝 점/공백 모호 경로 및 끊어진 링크·하드 링크는 1차 코드 리뷰 반영으로 파일시스템 조회 전 또는 해석 단계에서 fail-closed로 거절한다.)
- **`CLAUDE.md`·`GEMINI.md`의 `.meta` 안내 문구 축소:** 워크플로 문서 리팩터 6단계가 `CLAUDE.md` 정리와 함께 다룬다(의무 독서 예산 38,000자 제약과 관심사 분리).
- **`ops-cocos-assets.md` 기존 템플릿 안내 줄의 「든다」 문구 정리:** 정본 다섯과 `canon.mjs`를 묶어 다루는 [`backlog-docs.md`](../backlog-docs.md) **F162** 소관이므로 이번에 건드리지 않은 문장은 유지한다.
- **`game/**` 코드·씬·프리팹·에셋 변경:** 본 슬라이스는 훅·테스트·정본 문서만 수정한다.

### 대안 비교

| 결정 지점 | 검토한 대안 | 채택과 이유 |
|---|---|---|
| 차단 판정 위치 | (A) `editablePhasesFor`가 빈 `Set` 반환<br>(B) `editDenialReason`에서 `getPhase()` 호출 전에 상시 차단 | **(B) 채택.** `editablePhasesFor`는 "허용되는 단계가 있는 파일"만 다루는 계약이며, 빈 `Set`을 반환하면 `lockedReason`의 안내 문구가 깨지고 상태 파일 읽기에도 불필요하게 의존한다. `.claude/workflow-state.json` 상시 차단과 같은 자리에서 `getPhase()` 전에 바로 차단하는 편이 일관되고 안전하다. |
| AI 우회 통로(환경변수·승인 플래그) | (A) `ALLOW_META_EDIT=1` 같은 임시 해제 통로 제공<br>(B) 우회 통로 없이 상시 차단 | **(B) 채택.** 정상 워크플로에서 AI가 파일 편집 도구로 `.meta`를 직접 수정해야 하는 경우는 없다. 우회 플래그를 두면 보안 점검에서 잠금 무력화 경로가 되며, 기존 편집 잠금 훅 원칙(W8)과도 어긋난다. |
| 심볼릭 링크·junction 경로 정규화 | (A) Claude 훅의 `norm(p)`는 기존 `path.relative` 유지<br>(B) `gate-scripts.mjs`에 `canonicalizePath`와 논리·실경로 이중 판정(`editDenialReasonForFile`)을 두고 `gate-scripts-agy.mjs`가 공유 | **(B) 채택.** 현재 Claude 훅은 `path.relative`만 써서 macOS `/var`↔`/private/var`나 Windows junction 별칭에서 잠금이 풀릴 수 있고, Antigravity 훅은 실경로만 봐서 저장소 안→밖 링크 경로에서 논리 경로 검사가 빠진다. 두 훅이 단일 함수를 공유하면 중복도 사라지고 Codex의 논리·실경로 이중 검사와 수준이 맞는다. |

---

## 2. 사전 검토 항목 6가지 결정

[`2026-11-12-workflow-refactor-3b-plan.md`](2026-11-12-workflow-refactor-3b-plan.md) §5에서 F161 착수 시 함께 정하기로 한 여섯 가지 쟁점을 아래처럼 확정한다.

1. **사용자 승인으로 푸는 길:** 훅에 AI용 해제 옵션을 두지 않는다. 예외적으로 `.meta` 파일을 직접 손봐야 하면 AI는 작업을 멈추고 사용자에게 알리며, 사용자가 직접 에디터나 텍스트 편집기에서 수정한다.
2. **두 장비 사이 `.meta` 병합 충돌:** 병합 충돌이 난 `.meta`를 AI가 편집 도구로 직접 수정하려 하면 훅이 차단한다. AI가 충돌 마커 사이에서 UUID나 임포트 속성을 임의로 선택하면 참조가 깨질 수 있기 때문이다. 사용자는 `git checkout --ours`·`--theirs`로 기준 버전을 고르거나 직접 수정한 뒤 Cocos 에디터에서 열어 재임포트 정합을 확인한다. `git` 명령은 파일 편집 훅 대상이 아니다.
3. **거부 메시지 구성:** 무엇이 막혔는지(파일 상대 경로), 왜 막혔는지(Cocos 에디터만 생성해야 하며 손으로 쓰면 UUID·임포트 값이 어긋나 씬·프리팹 참조가 깨짐), 어떻게 해야 하는지(구현 중 에셋 파일만 두고 `.meta`는 만들지 않음, 신규 `.meta`는 사용자 검증에서 Cocos 에디터가 생성, 병합 충돌·예외 수정은 멈추고 사용자에게 알림), 정본 경로(`docs/development/spec/ops-cocos-assets.md`)를 모두 포함한다.
4. **Bash·셸로 쓰는 길(F129):** 이 훅은 파일 편집 도구만 감시하므로 셸 명령 리다이렉션이나 스크립트로 쓰는 경로는 막지 못한다. 이는 코드 편집 잠금과 동일한 경계이며 F129에서 통합 해결한다. 이 한계를 정본 §5에 명시한다.
5. **Cocos가 작업 중에 만든 `.meta`:** Cocos 에디터 프로세스는 AI 훅을 거치지 않으므로 작업 중·인게임 테스트 중 `.meta` 생성에 영향이 없다. 7단계 Draft PR 전 정리와 8단계 `PR 승인` 시점의 `git add`·`git commit`도 셸·git 명령이므로 정상 동작한다. Codex `apply_patch`의 `*** Delete File:`은 추적 중인 `.meta`의 임의 삭제를 막는 것이 안전하므로 차단을 유지한다.
6. **`/cso` 대상 여부:** `.claude/hooks/gate-scripts.mjs`와 `.agents/hooks/gate-scripts-agy.mjs`는 모두 `CSO_PATHS`에 해당한다. 현행 정책([`ops-skill-routing.md`](../spec/ops-skill-routing.md))에 따라 `/cso`는 개발 단계 기본 선택(사용자 요청 시 실행)이며, 1차 독립 코드 리뷰에서 경로 정규화·대소문자·심볼릭 링크·fail-closed 보안 기본선을 필수 점검한다.

---

## 3. 구현 설계

최초 설계 기준 핵심 변경은 훅 2개·테스트 1개·정본 1개로 시작했으며, 코드 리뷰 반영을 포함한 최종 변경 파일 목록은 §6에 정리한다. 작은 PR 기준 안에 들어 분할하지 않는다.

### 3.1 `.claude/hooks/gate-scripts.mjs`

> **쉬운 풀이:** 편집 잠금 훅의 중앙 판정 함수에 `game/assets/` 아래 `.meta` 파일 상시 차단 규칙과 링크 별칭까지 잡아내는 경로 정규화를 넣는다. 이제 AI가 어느 단계에서든 `.meta`를 직접 만들거나 고치려고 하면 이유와 정본 경로를 안내하며 즉시 막힌다.

- **`isAssetMetaPath(relPath)` (신규 내부 헬퍼 또는 export):**
  - 입력: `/`로 구분한 저장소 기준 상대 경로 문자열 `relPath`.
  - 동작: `const rel = relPath.toLowerCase(); return rel.startsWith("game/assets/") && rel.endsWith(".meta");`
  - 소문자 비교로 Windows 대소문자 무시 파일 시스템(`GAME/ASSETS/Scripts/Foo.ts.META`)을 처리한다.
  - `game/assets/` 폴더 경계를 요구하므로 `game/assets.meta`(Cocos는 루트 폴더 `.meta`를 만들지 않음)와 `game/assets-backup/a.meta`, 저장소 밖 `../other/game/assets/a.meta`는 일치하지 않는다.
- **`assetMetaDeniedReason(rel)` (신규 export 또는 내부 헬퍼):**
  - 거부 문구:
    ```text
    ⛔ [GATE] <rel> 파일은 직접 만들거나 수정할 수 없습니다. Cocos 에셋의 `.meta`(UUID·임포트 설정)는 Cocos 에디터만 생성해야 하며, AI가 손으로 쓰면 에디터 생성값과 달라져 씬·프리팹 참조가 깨질 수 있습니다. 구현 중에는 에셋 파일만 두고 `.meta`는 만들지 마세요(테스트·타입 검사는 `.meta` 없이 동작합니다). 신규 `.meta`는 사용자 검증 단계에서 Cocos 에디터가 생성하며, 병합 충돌이나 예외 수정이 필요하면 멈추고 사용자에게 알리세요. (정본: docs/development/spec/ops-cocos-assets.md)
    ```
- **`editDenialReason(rel, getPhase)` (기존 export 확장):**
  - `.claude/workflow-state.json` 직접 편집 차단 바로 다음, `editablePhasesFor(rel)` 호출 전에 `if (isAssetMetaPath(rel)) return assetMetaDeniedReason(rel);`을 추가한다.
  - `getPhase()`를 부르기 전에 차단하므로 상태 파일이 없거나 파싱에 실패한 상황에서도 fail-closed로 차단한다.
  - 파일 상단 주석과 `editablePhasesFor` JSDoc에 `.meta` 상시 차단 규칙을 함께 갱신한다.
- **`canonicalizePath(absPath)` · `editDenialReasonForFile(root, targetPath, getPhase)` (신규 export):**
  - `canonicalizePath`: 현재 `.agents/hooks/gate-scripts-agy.mjs`에 있는 구현(존재하는 가장 가까운 상위 디렉터리까지 `fs.realpathSync.native` 해석 후 나머지 경로 조합)을 이 파일로 올린다. Node 내장 `fs`·`path`만 사용하므로 `gate-scripts.mjs`의 무외부-의존성 원칙(`WorkflowDiet.test.ts` W4 제약)을 유지한다.
  - `editDenialReasonForFile`:
    1. `resolvedRoot = path.resolve(root)`, `resolvedTarget = path.resolve(resolvedRoot, targetPath)`.
    2. 논리 상대 경로 `logicalRel = path.relative(resolvedRoot, resolvedTarget).split(path.sep).join("/")`에 대해 `editDenialReason(logicalRel, getPhase)`를 먼저 판정해 차단 사유가 나오면 즉시 반환한다.
    3. 논리 경로가 통과하면 `realRoot = canonicalizePath(resolvedRoot)`, `realTarget = canonicalizePath(resolvedTarget)`로 실경로 상대 경로 `realRel`을 구한다. `realRel !== logicalRel`일 때만 `editDenialReason(realRel, getPhase)`를 한 번 더 호출한다.
  - `main()`은 기존 `editDenialReason(norm(filePath), loadPhase)` 대신 `editDenialReasonForFile(ROOT, filePath, loadPhase)`를 호출하고 미사용 `norm()`은 제거한다.
  - `.claude/hooks/gate-scripts.mjs`는 `tsconfig.tests.json`에서 `.agents/hooks/gate-scripts-agy.mjs`를 통해 `allowJs` 타입 검사를 받으므로 새 export 함수에 정확한 JSDoc(`@param`, `@returns`)을 단다.

### 3.2 `.agents/hooks/gate-scripts-agy.mjs`

> **쉬운 풀이:** Antigravity 편집 잠금 훅이 자체 복사본 대신 `gate-scripts.mjs`의 통합 경로 판정 함수를 바로 호출하도록 정리한다. 이렇게 하면 Claude Code와 Antigravity가 심볼릭 링크 처리와 `.meta` 차단에서 한 치도 어긋나지 않는다.

- `import { editDenialReasonForFile } from '../../.claude/hooks/gate-scripts.mjs';`로 변경한다.
- 중복된 `canonicalizePath`와 `normalizeRel`을 제거하고 `main()`에서 `editDenialReasonForFile(root, targetPath, () => loadPhase(root))`를 호출한다.
- 상단 주석과 `fs`·`path` import 사용 여부를 정리한다(`fs`는 `deny`·`loadPhase`에서, `path`는 `resolveRoot`·`loadPhase`에서 계속 사용한다).
- 허용 시 빈 stdout + 종료 코드 0, 차단 시 `{"decision":"deny","reason":...}` 계약은 그대로 유지한다.

### 3.3 `.claude/lib/codex-patch-gate.mjs`

> **쉬운 풀이:** Codex 패치 검증기는 아직 실제 프로젝트 훅에 연결되기 전이지만, `editDenialReason`을 공유하고 있으므로 이번 2차 리뷰 반영에서 조상 실경로 검사까지 맞춰 두어 루트 별칭과 안→밖 링크 조합을 포함한 `.meta` 추가·수정·삭제·이동이 동일하게 차단된다.

- 2차 코드 리뷰 반영으로 각 패치 대상의 상위 디렉터리 실경로 + 꼬리 검사를 추가한다(`cwd` 기준 해석과 커스텀 `canonicalize` 주입 계약 유지). `tests/workflow/HookBlockAssetMeta.test.ts`에서 `*** Add File:`, `*** Update File:`, `*** Delete File:`, `*** Move to:`(원본·목적지 양쪽) 및 루트 별칭+안→밖 링크 조합이 모든 단계에서 차단됨을 회귀 테스트로 고정한다.

### 3.4 `docs/development/spec/ops-cocos-assets.md`

> **쉬운 풀이:** Cocos 에셋 정본 문서에 "AI가 `.meta`를 직접 못 쓰도록 훅이 막고 있다"는 사실과, 실제 훅이 연결된 경로(Claude Code·Antigravity)와 아직 훅 미연결인 Codex 판정기의 구분, 병합 충돌·Cocos 자동 생성·셸 한계 같은 운영 규칙을 추가한다.

- **이력 줄:** `2026-12-08 — 편집 잠금 훅의 AI .meta 직접 쓰기 상시 차단 규칙과 예외·한계 추가(§5, §1 연결)`을 맨 앞에 추가한다.
- **§1:** 끝에 `AI의 직접 생성·수정은 편집 잠금 훅이 단계와 무관하게 차단한다(§5).`를 추가한다.
- **§5 (`## 5. AI의 직접 쓰기는 무엇이 막나`) 신설:**
  - 차단 장치(`.claude/hooks/gate-scripts.mjs`의 `editDenialReason`·`editDenialReasonForFile`), 현재 실제 프로젝트 훅이 연결된 경로 2종(Claude Code·Antigravity)과 판정기만 준비돼 후속 훅 등록을 기다리는 Codex(`.claude/lib/codex-patch-gate.mjs`)의 구분, 대상 범위(`game/assets/**/*.meta`, 대소문자 무시, 파일·하위 디렉터리 메타 포함, 논리·최종·조상 실경로 및 `..` 순차 해석, 끊어진 링크·하드 링크·조상 조회 오류·Windows 모호 경로 fail-closed 차단)를 명시한다.
  - AI용 우회 통로가 없음을 명시한다.
  - Cocos 에디터 자동 생성 `.meta`와 `git add`·`git commit`·`git checkout`은 훅 대상이 아니므로 정상 동작함을 적는다.
  - 두 장비 간 `.meta` 병합 충돌 시 AI가 편집 도구로 손대지 않고 멈춰 사용자에게 알리며, 사용자가 `git checkout --ours`/`--theirs` 또는 직접 수정 후 Cocos 에디터에서 재임포트 확인하는 절차를 적는다.
  - 파일 편집 도구만 감시하므로 셸 명령을 통한 쓰기는 막지 못한다는 방어 경계를 적는다.

---

## 4. 경계 케이스·보안·신뢰 경계 시나리오

| 분류 | 입력 경로 예시 | 기대 결과 | 확인 방법 |
|---|---|---|---|
| 파일 메타(신규·기존) | `game/assets/scripts/logic/Foo.ts.meta`, `game/assets/art/hero.png.meta`, `game/assets/scenes/main.scene.meta`, `game/assets/resources/data/enemies.json.meta` | 모든 7개 phase에서 차단 | 순수 단위 + Claude·Antigravity·Codex 프로세스 |
| 하위 디렉터리 메타 | `game/assets/art.meta`, `game/assets/art/player.meta`, `game/assets/.meta` | 모든 7개 phase에서 차단 | 순수 단위 + 프로세스 |
| 대소문자·구분자·`..` | `GAME/ASSETS/Scripts/Foo.ts.META`, `Game/Assets/Art.Meta`, `game\assets\scripts\Foo.ts.meta`, `game/assets/scripts/../art.meta` | 차단 | 순수 단위 + 프로세스 |
| 심볼릭 링크·junction (밖→안) | `<alias>/game/assets/scripts/New.ts.meta`, `docs/link-to-assets/New.ts.meta` | Claude·Antigravity·Codex 모두 차단 | 임시 저장소 symlink/junction 테스트 |
| 심볼릭 링크 (안→밖) | `game/assets/link-outside/a.meta` | 논리 경로 검사에서 차단 | 임시 저장소 symlink/junction 테스트 |
| 상태 파일 누락·손상 | `workflow-state.json` 삭제 또는 `{broken` 상태에서 `game/assets/a.ts.meta` 편집 | 상태 파일 오류 대신 `.meta` 차단 사유로 fail-closed 차단 | Claude·Antigravity 프로세스 |
| Codex 이동·혼합 패치 | `docs/note.md` → `game/assets/a.meta` 이동, `game/assets/a.meta` → `docs/a.meta` 이동, 정상 문서 + `.meta` 혼합 패치, `Delete File: game/assets/a.meta` | 패치 전체 차단 | `codexPatchDenialReason` 테스트 |
| 오탐 방지 (`game/assets/` 밖 `.meta`) | `game/assets.meta`, `game/assets-backup/a.png.meta`, `docs/sample.meta`, `tests/workflow/fixtures/sample.meta`, `<repo 밖>/game/assets/a.png.meta` | 통과(기존 규칙 유지) | 순수 단위 + 프로세스 |
| 오탐 방지 (`game/assets/` 안 비-`.meta`) | `game/assets/resources/i18n/ko.json`, `game/assets/resources/sample.meta.json`, `game/assets/scripts/Player.ts`, `game/assets/scripts/meta.ts` | `.meta` 차단 안 걸림(비코드는 허용, `.ts`는 기존 `implementation`/`verification` 허용) | 순수 단위 + 프로세스 |
| 기존 코드 잠금 동치성 | `GeminiCoexistenceCore.test.ts`, `WorkflowDiet.test.ts`, `CodexPatchGate.test.ts` | Claude·Antigravity·Codex 기존 전체 테스트 무회귀 | `pnpm wf verify` |

---

## 5. 테스트 및 수동 확인 계획

### 자동 테스트 (`tests/workflow/HookBlockAssetMeta.test.ts`)

- **RED 작성 전략 (`qa-setup`):** `gate-scripts.mjs`에 이미 존재하는 공개 진입점(`editDenialReason`, `editablePhasesFor`)과 `WfSandbox`의 실제 프로세스 실행기(`runGateHook`, `runAgyGateHook`, `createRepoLinkAlias`) 및 `codexPatchDenialReason`을 호출해 작성한다. 구현 전에는 모듈 불러오기 오류 없이 단언 실패(미구현 동작으로 `null` 반환)로 정확히 RED가 뜬다.
- **검증 항목:**
  1. `editDenialReason`: 파일·디렉터리 `.meta`, 대소문자 변형 차단 및 `getPhase` 미호출 확인; `game/assets.meta`·`game/assets-backup/a.meta`·`docs/a.meta`·`../other/game/assets/a.meta`·`game/assets/resources/sample.meta.json` 등 비대상 경로 통과 확인.
  2. `editablePhasesFor`: `game/assets/a.ts.meta`에 대해 기존 계약(`null`) 유지 확인.
  3. 거부 메시지 4요소: 대상 파일 경로, Cocos 에디터 전용·참조 깨짐 이유, 대응 행동(만들지 않음·병합 충돌 시 사용자 알림), 정본 경로(`docs/development/spec/ops-cocos-assets.md`) 포함 확인.
  4. Claude Code 훅(`runGateHook`) 및 Antigravity 훅(`runAgyGateHook`): 7개 phase(`DELIVERED_PHASES` + `done`) 전체에서 차단 및 두 훅의 거부 사유 문자열 100% 일치 확인; `Write`·`Edit`·`MultiEdit` 및 Antigravity 도구 5종(`write_file`·`edit_file`·`write_to_file`·`replace_file_content`·`multi_replace_file_content`) 차단; 절대 경로·`..` 경로·Windows 구분자·심볼릭 링크/junction(밖→안, 안→밖) 우회 차단; `workflow-state.json` 누락·손상 시 차단; 비대상 `.meta` 및 `ko.json` 허용 시 Claude `null`·Antigravity 빈 stdout 확인.
  5. Codex 패치 게이트(`codexPatchDenialReason`): `Add`·`Update`·`Delete`·`Move to`(원본·목적지)·문서 혼합 패치·Windows 대소문자/CRLF·심볼릭 링크에서 차단 확인.

### QA 문서 생략 및 수동 확인 목록

`game/**` 변경이 없으므로 `qa-setup`에서 `pnpm wf skip-qa "game/** 변경 없음 — 편집 잠금 훅과 정본·워크플로 테스트만 변경"`으로 QA 문서를 생략하고, 아래 수동 확인으로 갈음한다.

- [x] `pnpm wf verify` (biome·타입체크·전체 테스트·링크 검사) 전체 통과 확인 (2026-12-09 — biome 통과, typecheck full 통과, vitest 파일 62개 · 통과 2159 · 실패 0 · 스킵 1)
- [x] 실제 Antigravity 세션에서 `game/assets/scripts/__probe__.ts.meta` 쓰기 시도 시 훅이 거부 메시지와 함께 차단하는지 1회 확인(파일이 생성되지 않았는지 `git status`로 확인) (2026-12-09 — PreToolUse 훅 차단 및 `git status` 미생성 확인)

---

## 6. 변경 파일 요약 및 검증 절차

| 파일 | 변경 종류 | 역할 |
|---|---|---|
| `.claude/hooks/gate-scripts.mjs` | 수정 | `isAssetMetaPath`·`assetMetaDeniedReason`·`assertSafeWindowsPathChain`·`canonicalizePath`·`editDenialReasonForFile` 추가, `editDenialReason`·`loadPhase`·`main` 연동 (1~5차 리뷰 반영: 끊어진 링크·하드 링크·조상 실경로·조회 오류 fail-closed·Windows UNC/모호 경로·UNC 링크 체인 사전 차단·POSIX 링크+`..` 순차 해석·빈 경로 fail-closed·`loadPhase` 체인 검사) |
| `.agents/hooks/gate-scripts-agy.mjs` | 수정 | `editDenialReasonForFile`·`assertSafeWindowsPathChain` 공유, 중복 경로 정규화 제거, 복수 경로 후보 전체 검사·빈 경로 fail-closed·`loadPhase` 체인 검사 반영 |
| `.claude/lib/codex-patch-gate.mjs` | 수정 | 조상 실경로 + 꼬리 검사 추가 (2차 리뷰 반영) |
| `tests/workflow/HookBlockAssetMeta.test.ts` | 신규 | F161 RED→GREEN 회귀 테스트 스위트 |
| `tests/workflow/helpers/WfSandbox.ts` | 수정 | `runGateHook`이 Claude 훅의 `permissionDecision === 'deny'`와 비어 있지 않은 사유를 검증하도록 강화 (1·2차 리뷰 반영) |
| `docs/development/spec/ops-cocos-assets.md` | 수정 | 정본 이력·§1 연결·§5 신설 |
| `docs/development/sessions/2026-12-08-hook-block-asset-meta-plan.md` | 신규 | 이 계획 문서 |
| `docs/development/backlog-implement.md` / `backlog-implement-archive.md` | 수정(`pr-ready`) | 머지 전 F161 완료 아카이브 이동 |

- **정본 선언 (`verification`):** `pnpm wf canon-done docs/development/spec/ops-cocos-assets.md`
- **보안 점검 (`/cso`):** `CSO_PATHS` 해당(`.claude/hooks/**`, `.agents/hooks/**`). 사용자 요청 시 `/gstack-cso` 실행, 기본은 1차 독립 코드 리뷰(`gpt`)의 보안 기본선 확인.
- **리뷰어 제안:** 보안·경로 정규화 신뢰 경계 변경이므로 1차 독립 코드 리뷰어로 **`gpt`(`codex exec`)**를 권장한다.
