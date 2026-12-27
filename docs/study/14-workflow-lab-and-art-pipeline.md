# 14. 심화 — AI 워크플로 · 실험실 격리 · 아트 파이프라인 (`14-workflow-lab-and-art-pipeline.md`)

> 문서 연결: 이전 `13-save-core-deep-dive.md`(세이브 계약과 보안/원자성 방어) → 현재 문서(`14-workflow-lab-and-art-pipeline.md`: 워크플로·실험실·아트 도구) → 다음 `README.md`(처음 안내로 복귀).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. AI 개발 워크플로 상태 머신 & 테스트 회귀망

이 프로젝트의 품질을 지탱하는 가장 큰 인프라는 `.claude/`와 `tests/`다.

```mermaid
flowchart LR
  P["planning (계획 수립)"] -->|"기획승인"| Q["qa-setup (RED 테스트)"]
  Q -->|"ready-impl"| I["implementation (GREEN 구현)"]
  I -->|"start-verification"| V["verification (타입·린트·리뷰)"]
  V -->|"pass"| U["user-verification (Draft PR · 인게임)"]
  U -->|"PR승인"| PR["pr-ready (Ready · 머지)"]
  PR -->|"pr-done"| D["done"]
  U -.->|"리워크"| I
```

### 1.1 핵심 구성 요소
- **상태 단일 진실:** `.claude/workflow-state.json` — 직접 편집 금지, 반드시 `pnpm wf` / `node .claude/workflow.mjs`로만 변경.
- **편집 잠금 훅:** `.claude/hooks/gate-scripts.mjs` (Claude Code) 및 `.agents/hooks/gate-scripts-agy.mjs` (Antigravity).
  - 코드 파일(`.ts`, `.mjs`, `.py` 등)과 검사 설정(`package.json`, `biome.json`, `tsconfig*.json`, `GEMINI.md` 등)은 `implementation`·`verification`에서만 수정 허용(테스트는 `qa-setup`부터).
  - `game/assets/**/*.meta`와 `.claude/workflow-state.json`은 **모든 단계에서 상시 차단**.
- **공용 라이브러리(`.claude/lib/`):** `canon.mjs`, `change-set.mjs`, `codex-patch-gate.mjs`, `git.mjs`, `link-check.mjs`, `phases.mjs`, `qa-doc.mjs`, `reviewer.mjs`, `status.mjs`, `test-discovery.mjs`, `transition.mjs`, `verify.mjs`, `vitest-compact.mjs`, `workflow-steps.mjs`.
- **사람 게이트 4종:** `기획시작`, `기획승인`, `PR승인`, `리워크`(`구현복귀`).

### 1.2 테스트 4영역 (`tests/`)
| 폴더 | 대상 | 대표 가드 |
|---|---|---|
| `tests/game/` | `scripts/logic/` 순수 게임 로직 및 구조 가드 | `PlayerHitbox`, `PlayerIframe`, `SpatialGrid`, `SpCrystal`, `SpawnDirector`, `ObjectPooling`, `ScriptsStructureGuard`, `RemovedCardSystemGuard`, `I18nKeyGuard`, `LabBoundaryAndCaster` |
| `tests/docs/` | 저장소 마크다운 전량의 무결성 | `DocLinks.test.ts` (`.claude/lib/link-check.mjs` 공유, **git 추적 `.md` 전량** 검사), `DocsReferences.test.ts` (세션 문서 머리말 `정본:` 줄), `EolPolicy.test.ts` (git 인덱스 LF 강제) |
| `tests/tools/` | 아트 후처리·Blender 굽기 도구 | `SpriteMetrics.test.ts` 등 |
| `tests/workflow/` | 워크플로 CLI·훅·게이트 단위 테스트 | 샌드박스(`WfSandbox`) 위에서 단계 전이·메타 차단·경로 우회 검증 |

> **왜 `docs/study/`가 링크 검사를 통과하나:** `DocLinks.test.ts`는 `extractLinks()`로 상대 마크다운 링크(`[표시](경로)`)를 검사한다. `docs/study/`의 모든 문서가 인라인 백틱 경로 텍스트만 쓰기 때문에 추적 파일이 되어도 깨진 링크나 정본→이력 위반으로 잡히지 않는다.

---

## 2. 실험실(`LabPort`) 격리 구조

저장소에서 가장 줄 수가 큰 파일 일부(`VfxRecipeLogic.ts` 1,402줄, `FontProbe.ts` 1,147줄, `VfxLab.ts` 1,034줄, `VfxCompareBoard.ts` 768줄, `UiFontProbeLogic.ts` 647줄)는 게임 본편이 아니라 **이펙트 측정·비교판·폰트 판정 실험실**이다.

- **핵심 경계:** `game/assets/scripts/logic/shared/LabPort.ts`.
  - 본편(`DataManager`, `GameManager`, `EnemySpawner`, `SpellCaster`, `HudController`)은 `ILabBridge` 인터페이스와 `getLabBridge()`만 호출한다.
  - 실험실 모듈이 등록되지 않으면 `NOOP_LAB_BRIDGE`가 반환되어 일반 게임과 완전히 동일하게 동작한다.
- **실험실이 제어하는 지점:**
  - `resolveLab(loadJson, search)`: URL 쿼리(`?lab=measure`, `?lab=font` 등) 해석.
  - `isLabStage()`, `pausesGameTimer()`: 실험 판 중 플레이어 무적 및 10분 제한 시계 정지(판정 화면 증발 방지).
  - `getTargetAlive()`, `pickSpawnPoint()`: 측정용 더미/목표 적 수 유지(`EnemySpawner._fillToTarget`).
  - `resolveStartingSpells()`, `buildMaxLoadSeed()`, `mountCaster()`: 시작 마법·최대 부하 시드·레시피 VFX 싱크 연결.
  - `registerHudControl()`: `HudController` 라벨 제어 핸들 등록(`?lab=measure&off=ui`).
- **경계 주의:** `HudController.levelLabel`은 구 레벨 표시 노드였으나 현재는 **라운드 누적 SP 표시와 `VfxLab` UI 측정 핸들**을 겸하므로, `xpBar`처럼 노드를 통째로 끄면 안 된다.

---

## 3. 아트 · UI · 로컬 서빙 도구 파이프라인 (`tools/`)

| 디렉터리 | 방식 | 역할 및 주요 파일 |
|---|---|---|
| `tools/blender/` | **3D 마스터 → 층별 아틀라스 굽기** | VRoid `.vrm`을 Blender에서 몸·상의·지팡이·방패 층 × 방향 × 동작으로 굽고(`bake.ts`, `bake_motion.py`, `LayerBake.ts`, `Atlas.ts`, `toon.py`) `game/assets/art/player/`에 출력. 런타임 재생은 `PlayerLayerLogic.ts` + `PlayerLayerSync.ts`. 옷 한 벌이 층 하나라 v2 스킨 한계비용이 낮음. |
| `tools/art/` | **2D 후처리 + 비교 보드** | 순수 TS 모듈(`PngCodec.ts`, `Postprocess.ts`, `SheetCrop.ts`)과 적 12종 비교 보드(`enemy-board.html`, `enemy-art.json`). 본편 편입은 `F148`. |
| `tools/ui/` | **UI 1~2층 정적 판정 + 폰트 서브셋** | `luma-band.html`, `text-size-board.html`, `cvd-sim.html`(색각 시뮬), `font-board.html`, `palette-board.html` + `make_font_subset.py`(자체 검사 8종 + SHA-256 검증으로 `UiSans-500.ttf`·`UiSans-800.ttf` 생성). |
| `tools/web/` | **무캐시 로컬 서버** | `serve_nocache.py` (`127.0.0.1` 전용, `enemy-board.html` 등 `fetch` 기반 HTML 열기용). |

> **경계 조건:** `tools/ui/make_font_subset.py`는 실행마다 `cloud-storage/fonts/source/` 원본 폰트와 라이선스 SHA-256을 대조해 어긋나면 즉시 실패한다. 또한 `tools/art/enemy-board.html`은 `fetch`를 쓰므로 `file://`로 열면 동작하지 않고 반드시 `serve_nocache.py`로 열어야 한다.
