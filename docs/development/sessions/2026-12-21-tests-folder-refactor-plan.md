# 테스트 폴더 영역별 세분화 및 워크플로 경로 동기화 계획 (`F172b`)

- **날짜:** 2026-12-21
- **브랜치:** `feat/tests-folder-refactor`
- **상태:** 완료 (PR #143, 2026-12-21)
- **대상 항목:** `F172b` (`F172` 2분할 2차 — `tests/` 4영역 세분화, 최상위 `tests/logic/`·`tests/helpers/` 제거, `.claude/workflow.mjs` 재귀 탐색·`check-links` 경로 변경) · [`backlog-implement.md`](../backlog-implement.md) `F127` 흡수 완료
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md) · [`spec/code-i18n.md`](../spec/code-i18n.md) · [`workflow/qa-setup.md`](../workflow/qa-setup.md) · [`design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`design/spec/art-direction.md`](../../design/spec/art-direction.md) · [`planning/design-roadmap.md`](../../planning/design-roadmap.md) · [`planning/pivot-roadmap.md`](../../planning/pivot-roadmap.md) — `tests/` 4영역·게임 도메인 하위 폴더 규칙, `qa-setup` 테스트 배치 경로 안내, 이동 대상 테스트·도우미 경로 참조를 갱신한다
- **독립 코드 리뷰어:** `gpt` (`codex exec` — 사용자 확정, `pnpm wf set-reviewer gpt` 기록)

---

## 1. 문제와 목표

### 1.1 해결하려는 문제

직전 슬라이스 `F172a`([`2026-12-20-scripts-folder-refactor-plan.md`](2026-12-20-scripts-folder-refactor-plan.md))에서 `game/assets/scripts/logic/`(31개)과 `components/`(16개)를 도메인별 하위 폴더로 세분화했으나, 테스트 폴더(`tests/`)는 여전히 세 가지 구조적 부채가 남아 있다(`F127`).

첫째, `tests/logic/`(40개)에 게임 순수 로직 테스트(36개)뿐 아니라 문서 검사 테스트 2종(`DocLinks.test.ts`·`DocsReferences.test.ts`)과 아트·3D 굽기 도구 테스트 2종(`Blender3dGate.test.ts`·`SpriteMetrics.test.ts`)이 한 평면 폴더에 뒤섞여 있다. 곧 시작할 `P-3a`부터 세이브·성장·도감·보스·유물·헤드리스 통합 테스트가 대거 추가되므로, 지금 `logic/` 도메인과 대칭을 맞추지 않으면 테스트 탐색 비용이 급격히 커진다.

둘째, 최상위 `tests/helpers/`(8개)에 문서 도우미 4종(`CanonRef`·`DocFs`·`LinkCheck`·`QaDoc`), 아트·블렌더 도구 도우미 3종(`FrameSet`·`GateLine`·`SpriteMetrics`), 게임 i18n 도우미 1종(`I18nKeyGuard`)이 영역 구분 없이 모여 있다. 또한 게임 구조 테스트 3종(`P2aArenaCut`·`P2bCardLevelupCut`·`ScriptsFolderRefactor`)이 단순 `ROOT` 상수 하나 때문에 `node:child_process`를 불러오는 문서 도우미 `DocFs.ts`에 의존하고 있다.

셋째, `.claude/workflow.mjs`의 `testFilePath`는 `tests/<영역>/<Feature>.test.ts` 1단계 깊이만 조회하고, `check-links`는 `tests/logic/DocLinks.test.ts`를 고정 문자열로 실행한다. `tests/game/<도메인>/`처럼 2단계 이하로 세분화하려면 워크플로 CLI의 재귀 탐색과 경로 보안 검증, 그리고 `check-links`·정본·도구 참조의 일괄 동기화가 필수다.

### 1.2 성공 기준

1. `tests/` 최상위 영역이 `game/`·`docs/`·`tools/`·`workflow/` 네 개로 정리되고, 기존 `tests/logic/`과 최상위 `tests/helpers/` 디렉터리가 완전히 제거된다(기존 68개 파일 100% 보존 + 신규 가드 테스트 1개 = 69개).
2. `tests/game/` 아래 36개 게임 테스트가 `F172a`의 `game/assets/scripts/logic/` 7개 도메인(`spell`·`enemy`·`combat`·`player`·`ui`·`shared`·`lab`)에 1:1 대칭으로 배치되고, `tests/game/` 테스트가 타 영역(`tests/docs/`·`tests/tools/`·`tests/workflow/`)에 의존하지 않는다.
3. `.claude/lib/test-discovery.mjs`와 `.claude/workflow.mjs`가 `tests/<영역>/.../<Feature>.test.ts` 재귀 탐색·중복 파일 차단·경로 순회 및 심볼릭 링크 차단을 안전하게 수행하고, `wf check-links`가 `tests/docs/DocLinks.test.ts`를 실행한다.
4. `tools/art/`·`tools/blender/` 10개 TypeScript 모듈이 `.ts` 확장자를 유지한 채 `tests/tools/helpers/`로 정상 해석되고(`node --experimental-strip-types` 실임포트 확인 포함), 전체 자동 검증(`pnpm wf verify` · `pnpm wf check-links` · `/cso`)과 정본 7종 동기화가 모두 통과한다.

### 1.3 범위 밖 (비목표) 및 분할 경계

- **`game/**` 코드 및 주석 무변경 유지:** [`PlayerLayerLogic.ts`](../../../game/assets/scripts/logic/player/PlayerLayerLogic.ts#L6) 주석 1곳에 `tests/logic/Blender3dGate.test.ts` 언급이 남아 있으나, 게임 소스 파일을 수정하면 `META_PATHS`·`FULL_TYPECHECK_PATHS`·`QA_PATHS`가 모두 활성화되어 Cocos 에디터 수동 QA 왕복이 필요하다. `code-conventions.md`의 "건드리지 않은 코드의 주석은 손대지 않는다" 원칙과 `F172b`의 비-게임 리팩터링 경계를 지키기 위해 `game/**`는 일체 수정하지 않는다(후속 `PlayerLayerLogic.ts` 수정 시 함께 갱신). 따라서 `qa-setup`에서 `skip-qa`로 진행한다.
- **코드 변경 없는 도구 파일의 주석 무변경 유지:** `tools/blender/ModelMatch.ts` L23과 `tools/blender/_common.py` L91은 import 변경이 없는 파일이므로 동일 원칙에 따라 이번 슬라이스에서 건드리지 않는다(실제 import를 수정하는 `tools/` 10개 파일 내부 주석은 함께 갱신).
- **`.claude/typecheck.mjs` 출력 문구 무변경 유지:** `typecheck.mjs` L93의 `"✓ tests/logic/data 통과"`는 `tsconfig.tests.json` 검사 대상인 `tests/` + `logic/` + `data/`를 뜻하며 `tests/logic/` 폴더 참조가 아니므로 불필요한 변경을 피한다.
- **`F126`(`check-links`·`check-qa` 비-Vitest화) 및 `F82`(링크 검사기 세부 구멍) 제외:** 판정 로직을 `.claude/lib/`로 이관하거나 링크 검사 규칙을 바꾸는 일은 별도 백로그 항목이며 본 슬라이스는 폴더 구조·탐색·경로 동기화에 집중한다.
- **과거 시점 기록 소급 수정 금지:** [`docs-references.md`](../spec/docs-references.md) §9·§13에 따라 과거 세션 문서(`docs/development/sessions/`), 과거 QA 문서(`docs/qa/`), 아카이브 문서의 옛 경로 문자열은 소급 수정하지 않는다.

---

## 2. 설계 검토와 대안 비교

### 2.1 `tests/` 영역 구조 대안 비교

| 대안 | 장점 | 기각 또는 채택 근거 |
|---|---|---|
| **안 A: 미구현 (`tests/logic/` 평면 + `tests/helpers/` 유지)** | 이동 작업과 `/cso` 점검이 없음 | **기각.** `logic/`과 테스트 간 구조 불일치가 고착되고 `P-3a` 이후 게임·문서·도구 테스트 혼재가 심화된다. |
| **안 B: 3영역 (`game/`·`docs/`·`workflow/`) — 아트·3D 도구 테스트 2종을 `tests/game/`에 흡수** | 최상위 영역이 3개로 단순함 | **기각.** `Blender3dGate.test.ts`와 `SpriteMetrics.test.ts`는 `tools/blender/`·`tools/art/` 제작 파이프라인 명세이며, 도우미 3종(`FrameSet`·`GateLine`·`SpriteMetrics`)을 `tools/` 10개 파일이 직접 불러온다. `tests/game/`에 섞으면 게임 로직과 제작 도구 경계가 다시 흐려진다. |
| **안 C: 4영역 (`game/<도메인>/`·`docs/`·`tools/`·`workflow/`) + 영역별 `helpers/` 분리 (채택)** | `tests/helpers/`·`tests/logic/` 완전 제거, `CSO_PATHS`의 `tests/**/helpers/**`와 `vitest-compact.mjs`의 `SAFE_TEST_PATH_RE`·`tsconfig.tests.json`·`vitest.config.ts` 수정 0줄, 게임 7개 도메인 1:1 대칭 | **채택.** 무엇을 검사하는지에 따라 4개 영역이 명확히 갈리고, 각 영역이 자기 `helpers/`를 소유한다. |

### 2.2 경계 결정 사항

1. **`tests/game/`의 타 영역 교차 의존 제거 (`DocFs.ROOT` 분리):** 기존에 `P2aArenaCut`·`P2bCardLevelupCut`·`ScriptsFolderRefactor` 3개 테스트가 `ROOT` 상수 하나만 쓰려고 `tests/helpers/DocFs.ts`(`node:child_process` 포함)를 불러오고 있었다. 이를 `tests/docs/helpers/DocFs.ts`로 크로스-import하지 않고, 나머지 게임 파일시스템 테스트(`Enemy*`·`I18nKeyGuard`)와 동일하게 각 파일에서 `path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')`로 직접 계산해 영역 격리를 완결한다.
2. **도메인 경계 배치 원칙 (`combat/` vs `spell/` vs `player/` vs `shared/`):**
   - `MagicCc.test.ts`와 `MagicSlow.test.ts`는 주 검증 대상이 `logic/combat/StatusEffectLogic.ts`의 다중 타이머 CC 모델이므로 `tests/game/combat/`에 둔다.
   - `PlayerHitbox.test.ts`는 `logic/combat/HitboxLogic.ts`의 사각형·원 충돌 판정을 검증하므로 `logic/combat/`과 대칭인 `tests/game/combat/`에 둔다.
   - `P2aArenaCut.test.ts`·`P2bCardLevelupCut.test.ts`·`ScriptsFolderRefactor.test.ts`는 `game/assets/scripts/` 전체 구조를 횡단 검증하는 공용 가드이므로 별도 8번째 도메인을 만들지 않고 `tests/game/shared/`에 수용해 `logic/` 7개 도메인과 대칭을 유지한다.
   - 신규 `TestsFolderRefactor.test.ts`는 워크플로 CLI(`testFilePath`·`check-links`)와 전체 `tests/` 구조 규칙을 검증하므로 `tests/workflow/`에 둔다.
3. **판정 코드 단일 진실 (`.claude/lib/test-discovery.mjs` 신설):** `testFilePath` 재귀 탐색 로직을 `.claude/workflow.mjs` 안에 직접 늘리지 않고 `.claude/lib/test-discovery.mjs`로 분리한다. 이렇게 하면 `tsconfig.tests.json`의 `.claude/lib/**/*.mjs`와 `biome.json` 검사에 자동 편입되고(`// @ts-check`), 단위 테스트와 CLI가 같은 함수를 공유해 사본 분기를 막는다(W4·`F78` 패턴).
4. **향후 `P-3a` 확장 호환 규칙:** [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §4.3에 따라 `P-3a`에서 신규 도메인(`save`·`boss`·`relic`·`integration` 등)과 `PivotRoundLoop.integration.test.ts` 같은 복수 점(`.`) 파일명이 추가된다. 따라서 구조 가드 테스트는 `tests/game/` 도메인을 고정 화이트리스트로 막지 않고, 최소 필수 7개 도메인 포함 + 추가 도메인은 `/^[a-z][a-z0-9-]*$/`·1단계 깊이 허용 + `helpers`/`fixtures` 예약 폴더 빈-테스트 예외로 작성한다.

### 2.3 독립 설계 리뷰 반영 사항

계획 작성 전 읽기 전용 서브에이전트로 저장소 실물·보안 경계·기존 테스트·정본을 교차 점검한 결과, 다음 Critical 3건·Important 5건을 설계에 모두 반영했다.

- **Critical 1 해소 — `tests/workflow/DocsHygiene.test.ts` import 및 주석 갱신 포함:** `check-qa`와 `pass`가 실행하는 `QA_JUDGE_TEST`인 `DocsHygiene.test.ts`의 `../helpers/DocFs`·`../helpers/QaDoc` import와 상단 주석을 `../docs/helpers/*`로 갱신 목록에 명시했다.
- **Critical 2 해소 — `fake-pnpm.mjs` 단건 RED 시뮬레이션(`WF_SHIM_FAIL=vitest-red`) 추가:** 현행 `tests/workflow/fixtures/fake-pnpm.mjs`는 `--outputFile` 없는 단건 `vitest` 호출을 항상 `exit(0)`으로 종료해 `ready-impl` 정상 RED 전이 E2E를 검증할 수 없다. `WF_SHIM_FAIL=vitest-red`일 때 `vitest-compact.mjs`가 요구하는 실제 실패 신호(`FAIL  <target>` + `Test Files  1 failed (1)`)와 `exit(1)`을 출력하는 분기를 추가해 `tests/game/<도메인>/<Feature>.test.ts` 재귀 탐색 → `qa-setup → implementation` 전이 E2E까지 검증한다.
- **Critical 3 해소 — `resolveFeatureTest` 보안 경계(`/cso`) 강화 및 `WfReviewerAndOps.test.ts` 완전 호환:**
  - `feature` 슬러그에서 유도한 파일명뿐 아니라 슬러그 원문의 경로 구분자(`/`, `\`)·`..`·셸 메타문자(`$`, `;`, `&`, `|`, `` ` ``, `%`, `^`, `!`, 공백, 개행, `\0`)를 파일 탐색 전에 `invalid`로 조기 차단한다.
  - 디렉터리뿐 아니라 매칭 **파일 자체**도 `entry.isFile()`(심볼릭 링크 차단)과 `fs.realpathSync.native`의 `tests/` 하위 경계 검사로 탈출을 이중 방어한다.
  - 반환 직전 POSIX 상대 경로를 `validateVitestArgs([rel])`로 최종 검증하며, `ready-impl`은 `resolveFeatureTest`를 1회만 호출해 `invalid` 시 기존 보안 단언 문구(`허용되지 않는 테스트 경로` + `vitest를 실행하지 못해 RED를 확인할 수 없습니다`)를 그대로 출력하며 차단한다.
- **Important 1~5 반영:** `P-3a` 확장 호환 가드 규칙, `DocLinks.test.ts` L321 정규식 호환(`runVitest(["tests/docs/DocLinks.test.ts"])` 리터럴 유지), `tools/` 10개 TS 파일 및 `FrameSet.ts`의 `.ts` 확장자 필수 유지와 주석 일관성, `ROOT` 깊이 조정 10개 vs 유지 2개 전수 목록, `canon-done` 정본 7종 및 `README.md` 4개소·백로그 동기화 계획을 사양에 확정했다.

---

## 3. 구현 상세 사양

### 3.1 `tests/` 68개 기존 파일 최종 배치표 (이동 48개 + 유지 20개)

> **쉬운 풀이:** 테스트 파일의 검증 내용과 동작은 그대로 유지한 채, `tests/logic/`과 `tests/helpers/`에 뒤섞여 있던 48개 파일을 게임(7개 도메인)·문서·제작 도구·워크플로 4개 영역과 각 영역의 `helpers/`로 정리해 한눈에 찾고 안전하게 확장할 수 있게 한다.

#### `tests/docs/` (테스트 3개 · 도우미 4개)

| 구분 | 기존 경로 | 새 경로 | 경로·깊이 조정 메모 |
|---|---|---|---|
| 유지 (1) | `tests/docs/EolPolicy.test.ts` | `tests/docs/EolPolicy.test.ts` | `../helpers/DocFs` → `./helpers/DocFs` |
| 이동 (2) | `tests/logic/DocLinks.test.ts` | `tests/docs/DocLinks.test.ts` | `../helpers/*` → `./helpers/*` (`../workflow/helpers/WfSandbox` 유지) |
| 이동 | `tests/logic/DocsReferences.test.ts` | `tests/docs/DocsReferences.test.ts` | `../helpers/*` → `./helpers/*` |
| 도우미 (4) | `tests/helpers/CanonRef.ts`, `DocFs.ts`, `LinkCheck.ts`, `QaDoc.ts` | `tests/docs/helpers/` 동명 4개 | **`DocFs.ts` L20: `ROOT = path.resolve(HERE, '../../..')`로 깊이 조정** (동일 폴더 내 `./LinkCheck`·`./CanonRef` 유지) |

#### `tests/tools/` (신설 — 테스트 2개 · 도우미 3개)

| 구분 | 기존 경로 | 새 경로 | 경로·깊이 조정 메모 |
|---|---|---|---|
| 이동 (2) | `tests/logic/Blender3dGate.test.ts` | `tests/tools/Blender3dGate.test.ts` | `../helpers/*` → `./helpers/*` (`../../game/...`·`../../tools/...` 깊이 2 유지) |
| 이동 | `tests/logic/SpriteMetrics.test.ts` | `tests/tools/SpriteMetrics.test.ts` | `../helpers/SpriteMetrics` → `./helpers/SpriteMetrics` (`ROOT` `../..`·`../../tools/...` 깊이 2 유지) |
| 도우미 (3) | `tests/helpers/FrameSet.ts`, `GateLine.ts`, `SpriteMetrics.ts` | `tests/tools/helpers/` 동명 3개 | **`FrameSet.ts` L19: `../../../tools/art/Postprocess.ts`로 깊이 조정 (`.ts` 확장자 필수 유지)**, `./SpriteMetrics.ts` 유지 |

#### `tests/game/` (신설 — 7개 도메인 테스트 36개 · 도우미 1개)

| 하위 폴더 | 이동 파일 (기존 `tests/logic/` → `tests/game/<도메인>/`) | `ROOT`·import 조정 메모 |
|---|---|---|
| `tests/game/spell/` (10) | `DebugEnhancementSeed.test.ts`, `FrostNova.test.ts`, `Inferno.test.ts`, `LoadoutRuntime.test.ts`, `MagicExplosion.test.ts`, `MagicLoadoutCore.test.ts`, `OrbitLogic.test.ts`, `ProjectileCount.test.ts`, `SpellEnhancementFramework.test.ts`, `SpellPatternEngine.test.ts` | `../../game/...` → `../../../game/...` |
| `tests/game/enemy/` (8) | `EnemyMeleeSweep.test.ts`, `EnemyMovement.test.ts`, `EnemyMultishot.test.ts`, `EnemyProjectile.test.ts`, `EnemyRoster.test.ts`, `EnemyVisuals.test.ts`, `SpawnDirector.test.ts`, `SpawnGeometry.test.ts` | `../../game/...` → `../../../game/...`, **5개 파일(`EnemyMeleeSweep`·`EnemyMovement`·`EnemyMultishot`·`EnemyProjectile`·`EnemyRoster`) `ROOT` `../..` → `../../..`** |
| `tests/game/combat/` (5) | `MagicCc.test.ts`, `MagicSlow.test.ts`, `P2cSpCrystalTimer.test.ts`, `PlayerHitbox.test.ts`, `SpatialGrid.test.ts` | `../../game/...` → `../../../game/...`, **`P2cSpCrystalTimer.test.ts` L15 `ROOT` `../..` → `../../..`** (`fileURLToPath`로 통일) |
| `tests/game/player/` (1) | `PlayerIframe.test.ts` | `../../game/...` → `../../../game/...` |
| `tests/game/ui/` (4) | `HudLayout.test.ts`, `PauseMenu.test.ts`, `ResultStats.test.ts`, `SpellIconRow.test.ts` | `../../game/...` → `../../../game/...` |
| `tests/game/shared/` (6) | `I18nFoundation.test.ts`, `I18nKeyGuard.test.ts`, `ObjectPooling.test.ts`, `P2aArenaCut.test.ts`, `P2bCardLevelupCut.test.ts`, `ScriptsFolderRefactor.test.ts` | `../../game/...` → `../../../game/...`; **`I18nKeyGuard.test.ts` `ROOT` `../..` → `../../..`** (`../helpers/I18nKeyGuard`는 유지); **`P2aArenaCut`·`P2bCardLevelupCut`·`ScriptsFolderRefactor` 3개는 `DocFs` import 제거 후 `ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')` 직접 계산** |
| `tests/game/lab/` (2) | `MagicEffectGate.test.ts`, `UiFontProbe.test.ts` | `../../game/...` → `../../../game/...` (`MagicEffectGate`의 CWD 상대 경로 `game/assets/resources/data/vfx-lab.json` 유지) |
| `tests/game/helpers/` (1) | `tests/helpers/I18nKeyGuard.ts` → `tests/game/helpers/I18nKeyGuard.ts` | 외부 import 없음 (순수 함수) |

#### `tests/workflow/` (유지 19개 + 신규 1개 = 20개)

- 기존 테스트 16개 + `helpers/WfSandbox.ts` + `fixtures/` 2개는 위치 유지.
- `tests/workflow/DocsHygiene.test.ts`: `../helpers/DocFs` → `../docs/helpers/DocFs`, `../helpers/QaDoc` → `../docs/helpers/QaDoc`, L4 주석 동기화.
- `tests/workflow/WorkflowDiet.test.ts`: L319 가상 테스트 경로에 `tests/game/spell/X.test.ts` 반영(2단계 하위 경로 비-CSO 확인), L512 복사본 부재 검사는 기존 경로에 더해 `tests/docs/helpers/`·`tests/workflow/helpers/` 부재까지 보강, L572·735·747·764 가상 리포트 경로 갱신.
- `tests/workflow/fixtures/fake-pnpm.mjs`: `FakeShim.test.ts` 경로를 `tests/game/shared/FakeShim.test.ts`로 맞추고, 단건 RED 시뮬레이션(`WF_SHIM_FAIL=vitest-red`) 분기 추가.
- 신규 `tests/workflow/TestsFolderRefactor.test.ts` 추가(§3.4 참조).

### 3.2 워크플로 재귀 탐색 모듈 (`.claude/lib/test-discovery.mjs`) 및 `.claude/workflow.mjs` 변경

> **쉬운 풀이:** 앞으로 `tests/game/spell/`이나 `tests/game/boss/`처럼 깊은 하위 폴더에 기능 테스트를 두어도 `pnpm wf ready-impl`이 자동으로 찾아 RED 검사를 돌리고, 중복 파일이나 악성 경로·심볼릭 링크는 실행 전에 안전하게 막는다.

#### `.claude/lib/test-discovery.mjs` (신설, `// @ts-check`)

- `toPascal(slug)`: 기존 `.claude/workflow.mjs` L396의 kebab/snake → PascalCase 변환 함수를 이동해 export한다.
- `SAFE_FEATURE_SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/`, `SKIP_DIRS = new Set(['helpers', 'fixtures', 'node_modules'])`, `MAX_SCAN_DEPTH = 4`.
- `resolveFeatureTest(root, feature)`:
  1. **슬러그 사전 검증 (파일 시스템 접근 전):** `feature`가 문자열이 아니거나 `SAFE_FEATURE_SLUG_RE`에 맞지 않으면(경로 구분자 `/`, `\`, `..`, 셸 메타문자 `$`, `;`, `&`, `|`, `` ` ``, `%`, `^`, `!`, 공백, 개행, `\0` 포함) 즉시 `{ kind: 'invalid', rel: expectedRel, reason }`을 반환한다.
  2. **안전한 재귀 탐색:** `testsDir = path.join(root, 'tests')`가 없으면 `{ kind: 'missing', expectedRel }`을 반환한다. `testsDir`의 1단계 직계 하위 디렉터리(`entry.isDirectory()`만, 루트 직계 파일 및 `SKIP_DIRS`·`.` 숨김 폴더 제외)부터 깊이 `MAX_SCAN_DEPTH`까지 이름 코드포인트 순으로 정렬하며 재귀 순회한다.
  3. **파일 매칭과 심볼릭 링크·경계 이중 방어:**
     - `entry.isFile() && entry.name === targetName`으로 대소문자를 엄격 비교하고(Windows `existsSync` 대소문자 무시 회피, 파일 심볼릭 링크 차단),
     - `fs.realpathSync.native`로 실제 경로가 `realTestsDir + path.sep` 하위인지 확인해 링크 탈출을 차단한다.
     - POSIX 상대 경로 `rel`을 조립한 뒤 `validateVitestArgs([rel])`(`.claude/lib/vitest-compact.mjs`)를 재검증하고, 통과하지 못하면 `{ kind: 'invalid', rel, reason }`을 반환한다.
  4. **결과 판정:**
     - 매칭 0건 → `{ kind: 'missing', expectedRel: 'tests/<영역>/' + targetName }`
     - 매칭 1건 → `{ kind: 'found', path: fullPath, rel }`
     - 매칭 2건 이상 → `{ kind: 'ambiguous', matches }` (POSIX 상대 경로 정렬 배열)

#### `.claude/workflow.mjs` 수정

- 상단에서 `import { resolveFeatureTest, toPascal } from "./lib/test-discovery.mjs";`를 불러오고, 기존 인라인 `toPascal`·`testFilePath` 함수를 제거한다.
- `ready-impl`에서 `!s.test_skipped`일 때 `resolveFeatureTest(ROOT, s.feature)`를 **단 1회** 호출한다:
  - `invalid`: `process.stderr.write(\`✗ \${found.reason}\n\`)` 후 `failWithSteps("vitest를 실행하지 못해 RED를 확인할 수 없습니다. 위 오류를 해결한 뒤 다시 시도하세요.", "qa-setup")` — `WfReviewerAndOps.test.ts` L638·648 보안 단언과 100% 호환되면서 `fs.existsSync` 레포 외부 프로빙까지 원천 차단한다.
  - `ambiguous`: 중복된 모든 후보 경로를 나열하며 `failWithSteps(..., "qa-setup")`로 차단한다.
  - `missing`: `테스트 파일 없음(스킵도 아님): ${found.expectedRel} (게임 로직은 tests/game/<도메인>/${name})` 안내로 차단한다.
  - `found`: `runVitest([found.rel])`로 RED 검증을 수행한다.
- `check-links`:
  - L984는 `DocLinks.test.ts` L321 정규식 가드 호환을 위해 반드시 리터럴 `runVitest(["tests/docs/DocLinks.test.ts"])`를 유지한다.
  - L975·976·983 및 L442(`QaDoc.ts`) 주석·출력 로그도 새 경로(`tests/docs/DocLinks.test.ts`, `tests/docs/helpers/LinkCheck.ts`, `tests/docs/helpers/QaDoc.ts`)로 갱신한다.

### 3.3 `tools/` 10개 TypeScript 파일 import 갱신

> **쉬운 풀이:** 아트 후처리와 Blender 3D 굽기 도구가 판정 도우미를 새 `tests/tools/helpers/` 경로에서 `.ts` 확장자를 유지한 채 정상적으로 불러오도록 맞춘다.

아래 10개 파일의 `../../tests/helpers/{FrameSet,GateLine,SpriteMetrics}.ts`를 `../../tests/tools/helpers/{FrameSet,GateLine,SpriteMetrics}.ts`로 갱신한다(`.ts` 확장자 필수 유지 — `node --experimental-strip-types` 직접 실행 요구). 함께 수정되는 파일 내 주석 3곳(`PngCodec.ts` L4, `BlenderRun.ts` L10, `LayerBake.ts` L6)도 새 경로로 동기화한다.

- `tools/art/` (2개): `PngCodec.ts`, `Postprocess.ts`
- `tools/blender/` (8개): `Atlas.ts`, `BakeSpec.ts`, `BlenderRun.ts`, `ComparisonSheet.ts`, `LayerBake.ts`, `bake.ts`, `gate.ts`, `slots.ts`

### 3.4 신규 가드 테스트 사양 (`tests/workflow/TestsFolderRefactor.test.ts`)

> **쉬운 풀이:** 앞으로 테스트나 도우미가 `tests/logic/`·`tests/helpers/` 같은 옛 자리나 루트에 다시 섞이는 것을 자동으로 막고, 워크플로 CLI가 깊은 도메인 폴더 테스트를 안전하게 찾는지 단위·통합 두 층으로 검증한다.

`tests/workflow/TestsFolderRefactor.test.ts`는 프로세스 직접 호출 금지 규칙을 지켜 `node:fs`·`node:path`와 `./helpers/WfSandbox`만 사용하며, `qa-setup`에서 RED 테스트로 먼저 작성한다.

1. **`tests/` 4영역 구조 및 `tests/game/` 도메인 가드:**
   - `tests/logic/`과 최상위 `tests/helpers/` 디렉터리가 존재하지 않는다.
   - `tests/` 루트 직계에 `.test.ts`·`.ts` 파일이 0건이고, 최상위 영역 폴더가 `['docs', 'game', 'tools', 'workflow']`이다.
   - `tests/game/` 루트 직계에 `.test.ts` 파일이 0건이다.
   - `tests/game/` 하위 폴더는 필수 7개 도메인(`combat`·`enemy`·`lab`·`player`·`shared`·`spell`·`ui`)을 모두 포함하고, 모든 하위 폴더 이름은 `/^[a-z][a-z0-9-]*$/` 규칙을 따르며 2단계 이상 중첩 폴더를 두지 않는다. `helpers`·`fixtures`를 제외한 도메인 폴더는 비어 있지 않아야 한다(최소 1개 이상의 `*.test.ts` 보유, `PivotRoundLoop.integration.test.ts` 같은 복수 점 파일명 허용).
2. **판정 모듈 단일 진실 및 `applicableGates` 경계 회귀:**
   - `.claude/workflow.mjs`가 `./lib/test-discovery.mjs`를 import함을 단언한다(사본 회귀 방지).
   - `applicableGates`에서 `tests/game/spell/X.test.ts`는 `/cso` 비대상(`false`)이고, `tests/docs/helpers/DocFs.ts`·`tests/tools/helpers/SpriteMetrics.ts`·`tests/game/helpers/I18nKeyGuard.ts`는 모두 `/cso` 대상(`true`)임을 단언한다.
3. **`resolveFeatureTest` 단위 테스트 (정상·경계·보안):**
   - 1단계 영역(`tests/docs/Foo.test.ts`, `tests/workflow/Foo.test.ts`, `tests/tools/Foo.test.ts`) 및 2단계 도메인(`tests/game/spell/Foo.test.ts`) 탐색 성공(`found`).
   - `helpers/`·`fixtures/`·루트 직계(`tests/Foo.test.ts`)·대소문자 불일치(`foo.test.ts`) 무시(`missing`).
   - 두 영역/도메인에 동일 파일명이 존재하면 `ambiguous` 반환 및 정렬된 후보 경로 제공.
   - 경로 순회(`../evil`), 셸 메타문자(`demo$evil`), 공백/제어문자 슬러그, `tests/` 밖을 가리키는 파일 심볼릭 링크(지원 환경에서 생성 확인)는 `invalid` 또는 `missing`으로 실행 전 차단.
4. **워크플로 CLI 샌드박스 E2E (`WfSandbox` + `fake-pnpm.mjs`):**
   - `tests/game/spell/DemoFeature.test.ts` 배치 후 `WF_SHIM_FAIL=vitest-red`로 `wf ready-impl` 실행 시 재귀 탐색·RED 확인 후 `phase=implementation`으로 정상 전이한다.
   - 두 폴더에 동일 이름 `DemoFeature.test.ts`가 중복 배치되면 `wf ready-impl`이 `ambiguous` 오류로 차단하고 `phase=qa-setup`을 유지한다.
   - `wf check-links`가 `tests/docs/DocLinks.test.ts`를 호출한다.

### 3.5 정본 7종 및 안내 문서 동기화 계획 (`wf canon-done`)

> **쉬운 풀이:** 테스트와 도우미가 새 4영역으로 이동한 만큼, 개발·디자인·기획·절차 정본 7종과 루트·도구 안내 문서의 옛 경로 표기를 모두 현재 위치로 맞춘다.

#### `pnpm wf canon-done` 등재 대상 정본 (7종)

1. [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md) (`## 테스트 전략`): `tests/` 4영역(`game/<도메인>/`·`docs/`·`tools/`·`workflow/`)과 영역별 `helpers/` 운영 기준을 명문화하고, 최하단 `## 기각된 대안`에 3영역(`tools`를 `game`에 흡수) 기각 사유를 한 줄 추가한다.
2. [`docs/development/spec/code-i18n.md`](../spec/code-i18n.md) (§7 L119): `tests/helpers/I18nKeyGuard.ts` → `tests/game/helpers/I18nKeyGuard.ts`, `tests/logic/I18nKeyGuard.test.ts` → `tests/game/shared/I18nKeyGuard.test.ts`.
3. [`docs/development/workflow/qa-setup.md`](../workflow/qa-setup.md) (L6): 테스트 배치 경로를 `tests/<영역>/` (`game/<도메인>` · `workflow` · `docs` · `tools`)로 갱신한다(절차 문서 6개 합계 13,575자 상한 준수 — 현재 여유 1,248자).
4. [`docs/design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) (§3.4·§6.4·§6.5 L165, 175, 321, 325): `tests/helpers/FrameSet.ts` → `tests/tools/helpers/FrameSet.ts`, `tests/helpers/SpriteMetrics.ts` → `tests/tools/helpers/SpriteMetrics.ts`, `tests/logic/Blender3dGate.test.ts` → `tests/tools/Blender3dGate.test.ts`, `tests/logic/SpriteMetrics.test.ts` → `tests/tools/SpriteMetrics.test.ts`.
5. [`docs/design/spec/art-direction.md`](../../design/spec/art-direction.md) (§8 L247): `tests/helpers/SpriteMetrics.ts` → `tests/tools/helpers/SpriteMetrics.ts`.
6. [`docs/planning/design-roadmap.md`](../../planning/design-roadmap.md) (L346): `tests/helpers/SpriteMetrics.ts` → `tests/tools/helpers/SpriteMetrics.ts`.
7. [`docs/planning/pivot-roadmap.md`](../../planning/pivot-roadmap.md) (§4.1 L168 · §4.3 L190): `tests/logic` 표기와 `tests/logic/PivotRoundLoop.integration.test.ts`를 `tests/game/<도메인>/` 구조(`tests/game/shared/PivotRoundLoop.integration.test.ts` 등)에 맞게 갱신한다.

#### 루트·도구 안내 문서 동기화 (5종)

- `CLAUDE.md` (L56): `tests/logic/*.test.ts` → `tests/game/**/*.test.ts` (의무 독서 예산 38,000자 및 `GEMINI.md` 24,000B 상한 유지).
- `README.md` (L49·L110·L143·L194~198): 테스트 아키텍처 다이어그램, TDD 경로 안내, 디렉터리 트리(`tests/game/`·`tests/docs/`·`tests/tools/`·`tests/workflow/`)와 실제 파일 수 갱신.
- `tools/README.md` (L24) · `tools/blender/README.md` (L48, 130, 131, 137, 139, 142, 145): `tests/logic/SpriteMetrics.test.ts`·`tests/logic/Blender3dGate.test.ts`·`tests/helpers/FrameSet.ts`를 새 `tests/tools/` 경로로 갱신.
- `docs/development/backlog-docs.md` (L53) · `docs/development/backlog-implement.md` (L98·L99 `F100`·`F102` 설명): 열려 있는 백로그 설명의 `tests/logic/Docs*.test.ts`·`tests/helpers/` 경로를 현행 경로로 갱신(`F82` ⑤ 과거 완료 기록은 시점 사실이므로 유지).

### 3.6 2단계 커밋 절차

> **쉬운 풀이:** 이동 커밋과 내용 수정 커밋을 둘로 나누어 Git의 파일 이동 이력(`git log --follow`)과 PR diff 가독성을 모두 지킨다.

1. **커밋 1 — 순수 `git mv` 이동 (내용 변경 0줄):**
   - 신규 디렉터리(`tests/docs/helpers/`, `tests/tools/helpers/`, `tests/game/helpers/`, `tests/game/` 7개 도메인)를 만들고 48개 파일(`tests/logic/` 40개 + `tests/helpers/` 8개)을 `git mv`로 이동한다.
   - 빈 `tests/logic/`·`tests/helpers/` 폴더가 남지 않음을 확인한다.
2. **커밋 2 — 인프라·import·테스트·정본 동기화:**
   - `.claude/lib/test-discovery.mjs` 신설, `.claude/workflow.mjs`·`fake-pnpm.mjs`·`tools/` 10개 파일·테스트 import 및 `ROOT` 깊이 조정, 신규 `TestsFolderRefactor.test.ts` 통과(GREEN), 정본 7종 및 안내 문서 동기화를 완료한다.
   - `biome check --write`로 포맷과 import 정렬을 맞춘다.

*(참고: `pr-ready` 상태 확정 시 [`next-up.md`](../next-up.md) `§0`에서 `F172b` 행을 닫고, [`backlog-implement.md`](../backlog-implement.md)에서 흡수 완료된 `F127` 행을 제거하며, [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 `F172b` (`F127` 흡수) 완료 기록을 남긴다.)*

---

## 4. 검증 계획

### 4.1 자동 검증 (`verification`)

- `pnpm wf verify`:
  - `biome check` (포맷·린트·import 정렬, 신설 `.claude/lib/test-discovery.mjs` 포함)
  - `tsc --project tsconfig.tests.json --noEmit` (`tests/**/*.ts` + `.claude/lib/**/*.mjs` + `tools/**/*.ts` + `logic/**/*.ts` + `data/**/*.ts` 정적 타입 검사)
  - `vitest run` (58개 테스트 파일 전체 통과 — 기존 57개 + 신규 `TestsFolderRefactor.test.ts`, `ClaudeMdSplit.test.ts` 문서 예산·`WorkflowDiet.test.ts` 프로세스 금지 가드·`WfReviewerAndOps.test.ts` 보안 회귀 포함)
- `pnpm wf check-links`: 정본 7종과 세션·안내 문서의 마크다운 링크·앵커 깨짐 0건 및 새 `tests/docs/DocLinks.test.ts` 호출 확인.
- `node --experimental-strip-types` 실임포트 확인: `tools/blender/` 및 `tools/art/` 모듈이 실제 Node ESM 스트립 타입 환경에서 `tests/tools/helpers/*.ts`를 오류 없이 로드하는지 실행 검증(`node --experimental-strip-types -e "import './tools/blender/Atlas.ts'; import './tools/art/Postprocess.ts'; console.log('ok')"`).
- `git diff --summary -M <merge-base> HEAD`: 48개 파일의 rename 보존 확인.
- **`/cso` 보안 점검 (필수):** `.claude/workflow.mjs`·`.claude/lib/test-discovery.mjs`·`tests/**/helpers/**`·`tests/workflow/fixtures/fake-pnpm.mjs`·`tools/**`가 `CSO_PATHS`에 해당하므로 `verification` 단계에서 `/gstack-cso` 보안 점검을 수행하고 `pass cso`를 기록한다.
- **독립 코드 리뷰 (`pass review`):** 선택된 리뷰어로 전체 `BASE..HEAD` diff와 정본 7종 동기화를 검토한다.

### 4.2 수동 확인 (`skip-qa`)

- `game/**` 변경이 0건이므로 `qa-setup`에서 `pnpm wf skip-qa "game/** 변경 없음 — tests/·.claude/·tools/·문서 리팩터링"`으로 QA 문서를 생략한다.
- 에디터·인게임 확인은 해당 없으며, PR 검토 시 4영역 구조와 정본·백로그 변경 내역만 확인한다.
