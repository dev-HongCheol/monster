# v0.1 디자인 아카이브 산출물 지도 · 마스터 인덱스 · 백로그 정합화 — 계획

- **작성일:** 2026-12-09
- **브랜치:** feat/v01-design-archive-map
- **상태:** 계획 검토 대기
- **정본:** 없음 — 아카이브 박제 전 산출물 지도(`cloud-storage/README.md` · `tools/README.md`), 디자인 아카이브 마스터 인덱스, 백로그 사실 정정 및 F164 폐기 작업이며 정본 명세를 바꾸지 않는다
- **닫는 백로그:** [`backlog-implement.md`](../backlog-implement.md) **F164** (폐기 결정 반영 → [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관). 그 외 [`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-archive.md`](../backlog-archive.md)의 사실 오류 정정 및 출처 보강
- **독립 코드 리뷰어:** 권장 `gemini` (사용자 확정 후 `pnpm wf set-reviewer` 기록)

---

## 1. 문제와 목표

증분형 마법 파밍 리뉴얼 피벗에 앞서 현재 `main`을 `v0.1-survivors-archive` 태그와 `archive/v1-survivors` 브랜치로 박제할 예정이다. 그러나 워크플로 정착 이전(2026-06~08)과 트랙별 병행 진행(2026-09~11)을 거치면서 산출물 위치와 백로그 기록에 다음 공백이 쌓였다.

1. `cloud-storage/`에서 유일하게 git 추적되는 [`cloud-storage/README.md`](../../../cloud-storage/README.md)에 UI 1층 자료(19파일), 적 로스터 신규 3폴더(70파일), 폰트 판정 결과물(5파일) 총 94파일이 빠져 있고, 트리 표기와 `evidence/` 규칙 설명이 실제 도구 동작과 어긋나 있다.
2. `tools/` 아래 `art/`(5파일) · `ui/`(8파일) · `web/`(1파일) 총 14개 파일에 안내 문서가 없고, [`tools/blender/README.md`](../../../tools/blender/README.md)에 생산 `.vrm` 개수, 삭제된 `retired/` 시제, 미구현된 기존 프레임 덮어쓰기 거부 문구(`output-path`), 그리고 `STACK_ORDER`의 왼쪽 방향 예외 누락이 남아 있다.
3. v0.1 전체 디자인 작업 연대기, 트랙별 정본·세션·QA·에셋·도구·클라우드 저장소 대응, 게임 내부에 남아 있는 실험실 스크립트 12개 구조를 한 번에 복원할 마스터 인덱스가 없다.
4. 백로그 3종에 깨진 오타 링크(`F26`), 삭제됐다고 잘못 적은 실존 파일(`F102`), 잘못된 라이선스 표기(`F109`), 낡은 현황(`F60` · `F141`), 비표준 위키링크(`F61` · `F53`), 미등재 초기 슬라이스, 그리고 사용자 결정으로 폐기 대기 중인 **`F164`**가 남아 있다.

### 성공 기준
- `cloud-storage/`의 모든 실제 디스크 폴더와 파일(94건 추가 포함)이 [`cloud-storage/README.md`](../../../cloud-storage/README.md)에 반영되고, 규칙 설명이 현재 도구 입출력과 일치한다.
- `tools/README.md`만으로 `tools/art/` · `tools/ui/` · `tools/web/` 14파일의 역할·실행법·입출력을 복원할 수 있으며, `tools/blender/`는 [`tools/blender/README.md`](../../../tools/blender/README.md)로 위임된다.
- 신규 마스터 인덱스(`docs/development/sessions/2026-12-09-v01-design-archive-index.md`)만으로 v0.1 디자인의 연대기, 트랙별 산출물 위치, 잔존 실험실 아키텍처, 미착수·잔재 현황을 100% 복원할 수 있다.
- 백로그 3종과 두 아카이브의 사실 오류가 정정되고 `F164`가 [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 폐기로 이관된다.
- `pnpm wf verify`와 `pnpm wf check-links`가 경고·오류 없이 통과한다(`cloud-storage/` 및 `docs/temp/` 미추적 경로는 백틱 코드 표기만 사용, 신규 세션 문서 머리말 `- **정본:**` 규칙 준수).

### 범위 밖 (비목표)
- 정본·기획·루트 `README.md` 실체 싱크는 후속 문서 슬라이스로 분리한다 — **PR 2a**(아트·기획 정본 및 루트 `README.md`, 불가사리 돌진 버스트 피해 미구현 사실 정정 포함)와 **PR 2b**(개발 정본 6종, `game-combat.md`에 "장애물은 이동만 막고 발사체·근접 부채꼴·XP 오브는 통과한다" 규칙 명시 포함).
- `F117`(`docs-glossary.md` 순수 사전 재작성)은 **PR 3(`glossary-pure-rewrite`)**에서 다룬다.
- 기구현 실체 점검에서 확인한 게임 코드·씬 결함(씬 루트 고아 프리팹 정리, 같은 프레임 시체 발사체 가로채기, 유격 적 아레나 클램프, 메뉴 `PlayButton` `LocalizedLabel` 오부착, 결과 화면 중복 렌더·강화 5축 표시)과 제작 도구 결함(`bake_motion.py` 불리언 인자, `_common.py`·`smoke.py` 덮어쓰기 가드 구현, `check-atlas` plist별 검증 등)은 별도 코드·도구 PR로 분리해 이번 문서 전용 PR에 섞지 않는다.
- `F75`(ADR 층 폐지), `F153`(실험실 코드 분리), `F137`(공개 빌드 실험실 제외)은 아카이브 목적 대비 범위와 회귀 위험이 커 미착수 유지하며, 마스터 인덱스에 현황만 명시한다.
- 기존 과거 세션 문서·QA 문서(`docs/development/sessions/` · `docs/qa/` 기존분)는 [`docs-references.md`](../spec/docs-references.md) §9에 따라 수정하지 않는다.

---

## 2. 대안 비교와 PR 분할 근거

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| A. 박제 전 문서 보완 없이 태그만 생성 | 작업량 0 | `cloud-storage/` 94파일과 `tools/` 14파일의 맥락이 사라져 박제 후 복원이 불가능하다 | 기각 |
| B. Tier 1 + Tier 2 + F117을 단일 PR로 묶음 | PR 1회로 종료 | 변경 파일 20개를 넘어 작은 PR 기준(5~8개)을 크게 초과하고, 정본 변경과 비정본 지도가 섞여 리뷰 범위가 흐려진다 | 기각 |
| C. **3개 PR 분할 — 이번 PR 1(`v01-design-archive-map`)에 Tier 1 + F164 폐기 포함** | 비정본 산출물 지도·인덱스·백로그 정정으로 관심사가 하나로 모이고, 핵심 변경 8파일로 작은 PR 기준(5~8개)에 맞는다 | PR 3회 왕복 필요 | **채택** |

---

## 3. 사전 실측 대조 결과

2026-12-09에 실제 디스크와 git 추적 목록을 실측 대조해 핸드오프 초안과의 세부 차이를 확인했다.

1. **`cloud-storage/` 누락 94건 정확 일치 확인:** `art/ui/` 19파일(`drafts-2026-10-13/` 4, `mood/` 4, `screen-probe/` 11), `art/evidence/enemies/` 신규 3폴더 70파일(`2026-10-18-concept-sheets/` 17, `2026-10-27-bg-removal/` 45, `preview-tool/` 8), `fonts/` 판정 결과물 5파일(총 14파일 중 기존 9파일 제외).
2. **`cloud-storage/.tmp.drivedownload/` 파일 수:** 실측 23개(핸드오프 초안 기재 22개). Google Drive 동기화 임시 파일은 수시로 증감하므로 파일 개수를 고정 수치로 박지 않고 `.tmp.driveupload` · `.tmp.drivedownload` 폴더 예시로만 기술한다.
3. **`tools/blender/` 파일 수:** git 추적 파일은 총 25개(실행기·모듈·설정 24개 + `README.md` 1개, `__pycache__` 미추적). 인덱스에서는 혼동을 막기 위해 "25파일(실행기·모듈·설정 24개 + `README.md`)"로 명확히 표기한다.
4. **`game/assets/art/player/layers/` 용량 및 참조 실측:** `.meta` 제외 20파일(5,234,365바이트, 4.99MB). 프리팹 내 `ParticleSystem2D` 참조 0건, 씬·프리팹 내 `UiSans` 참조 0건, `art-source/` 폴더 미생성, `docs/etc/design.md` 존재를 모두 확인했다.
5. **`backlog-archive.md` 초기 미등재 디자인 슬라이스 보강 대상:** 핸드오프 4건(`player-mage-art` PR #66, `player-hitbox` PR #67, `enemy-visuals` S2 PR #26, `enemy-roster` S0) 외에 같은 시기의 **`player-4dir` (PR #68, 2026-07-25)**도 아카이브에 누락되어 있음을 확인했다. `player-mage-art` → `player-hitbox` → `player-4dir` → `F62` 연대기 단절을 막기 위해 `player-4dir` 행도 함께 추가한다.

---

## 4. 구현 계획 (핵심 변경 8파일: 신설 2 + 수정 6)

> **문서 작성 규칙 준수:** 모든 신규·수정 문서에 [`docs-writing-style.md`](../spec/docs-writing-style.md)(자연스러운 한국어 서술형, 영어 조사 결합·비유·굳은 말투 금지)와 [`docs-references.md`](../spec/docs-references.md)(단방향 링크, `cloud-storage/` 및 `docs/temp/` 백틱 코드 표기, 세션 문서 `- **정본:**` 필수)를 적용한다.

### 4-1. [`cloud-storage/README.md`](../../../cloud-storage/README.md) 전면 현행화 (수정)

> **쉬운 풀이:** 드라이브에만 들어 있고 git에는 없는 94개의 디자인·폰트 자료를 목록에 빠짐없이 올리고, 실제 도구 사용 현황과 어긋난 설명을 바로잡아 박제 후에도 드라이브 자료를 그대로 복원할 수 있게 만든다.

- **트리 및 규칙·설명 정정 (6곳):**
  - 트리 ASCII 31행 `└── art/`를 `├── art/`로 고쳐 형제 폴더 `fonts/`와 구조를 맞춘다.
  - 13행 Google Drive 임시 폴더 예시에 `.tmp.driveupload`와 함께 `.tmp.drivedownload`를 병기한다.
  - 22행·65행의 `art-source/` 언급에 "현재 출하된 2D 원본이 없어 폴더 자체가 아직 생성되지 않은 예약 경로"임을 명시한다.
  - `art/` 하위 구조에 `production/` · `evidence/` 외에 UI 1층 조사 자료가 놓인 `art/ui/`가 직속으로 존재함을 반영하고 전용 절(`### art/ui/`)을 추가한다.
  - `art/evidence/` 규칙의 "어떤 도구도 읽지 않는다"는 설명을 현 상태에 맞게 수정한다 — 현재 `evidence/enemies/2026-10-27-bg-removal/isnet-despill/`은 `tools/art/enemy-art.json` · `enemy-board.html` · `preview-tool/cutout.js`가 입력으로 읽고 있고, `preview-tool/`은 `F148` 편입 전 임시 실행 도구 묶음이다.
  - `fonts/` 표와 설명을 2026-11-04 Noto Sans KR 확정 완료 시제로 갱신하고, 판정 캡처 4장과 판정 결과 JSON 1건을 표와 트리에 추가한다.
- **누락 94건 반영:**
  1. `cloud-storage/art/ui/` (3폴더 19파일): `drafts-2026-10-13/`(4파일, 최종본 `docs/development/sessions/` 이관 완료), `mood/`(4파일), `screen-probe/`(11파일).
  2. `cloud-storage/art/evidence/enemies/` 신규 3폴더 (70파일): `2026-10-18-concept-sheets/`(17파일), `2026-10-27-bg-removal/`(하위 8폴더 포함 45파일), `preview-tool/`(8파일).
  3. `cloud-storage/fonts/` 판정 결과물 5파일: `font-probe-ab-fulla-20261103t212356465z.png`, `font-probe-ab-fullb-20261103t212924774z.png`, `font-probe-ab-split-20261103t220438676z.png`, `font-probe-ab-split-20261103t220448908z.png`, `font-verdict-ab-fulla-20261103t212354818z.json`.

### 4-2. `tools/README.md` 신설 및 [`tools/blender/README.md`](../../../tools/blender/README.md) 정정 (신설 1 + 수정 1)

> **쉬운 풀이:** 안내 문서가 없어 파일 이름만 보고는 용도와 실행법을 알기 어렵던 `tools/art/`, `tools/ui/`, `tools/web/` 도구 14개를 한 페이지에 정리하고, Blender 도구 문서에서 실제 코드와 어긋난 설명 네 곳을 바로잡는다.

- **`tools/README.md` 신설:**
  - 최상위 디렉터리 인덱스 표(`tools/art/` 5파일, `tools/blender/` 25파일 — 상세는 [`tools/blender/README.md`](../../../tools/blender/README.md)로 위임, `tools/ui/` 8파일, `tools/web/` 1파일).
  - `tools/art/` (5파일): `PngCodec.ts` · `Postprocess.ts` · `SheetCrop.ts`(CLI 없는 순수 TypeScript 모듈, `tests/logic/SpriteMetrics.test.ts` 및 스크립트 import 용도), `enemy-board.html` · `enemy-art.json`(`py -3 tools/web/serve_nocache.py . 8091` → `http://127.0.0.1:8091/tools/art/enemy-board.html`, `game/assets/resources/data/enemies.json`과 `cloud-storage/art/evidence/enemies/2026-10-27-bg-removal/isnet-despill/` 읽음).
  - `tools/ui/` (8파일): `luma-band.html`, `text-size-board.html`, `cvd-sim.html`, `font-board.html`, `palette-board.html`, `make_font_subset.py`(Python 3.12 + `fonttools` 4.67.0 + `opentype-sanitizer` 9.2.0, 옵션 `--src`/`--out`/`--final`/`--rebuild`/`--weights`/`--name`/`--digits-only`/`--no-bake`, 자체검사 8종, 출력 4곳: `game/assets/resources/fonts/`, `game/build-templates/web-mobile/licenses/`, `tools/ui/font-subset-report.json`, `cloud-storage/fonts/`), `font-subset-report.json`, `embed-1280x720.html`(웹 빌드 폴더 루트 복사 후 `serve_nocache.py`로 `?lab=font` 1280×720 iframe 실행).
  - `tools/web/` (1파일): `serve_nocache.py`(`127.0.0.1` 전용 `Cache-Control: no-store` 로컬 정적 서버, 웹 빌드 및 `enemy-board.html` 서빙).
- **[`tools/blender/README.md`](../../../tools/blender/README.md) 수정 (4곳):**
  - 98행 (`output-path` 실패 코드): 실제 `_common.assert_output_path`와 `smoke.assert_output_path`에는 파일 존재 여부(`os.path.exists`) 검사가 없으므로 "이미 있는 프레임 파일을 덮으려 했다" 문구를 제거하고, 현재 코드가 실제로 막는 조건(디렉터리 생성·쓰기 실패, 출하 아트 하위 경로, `--out` 누락, 렌더 뒤 파일 부재)만 남긴다(기존 파일 덮어쓰기 가드 추가는 후속 도구 안정화 PR에서 구현한다).
  - 142행 (`LayerBake.ts`의 `STACK_ORDER` 설명): `뒷모습만 무기가 상의 아래다`를 실제 코드(`LayerBake.ts`·`PlayerLayerLogic.ts`)와 일치하도록 `뒷모습은 지팡이·방패 모두 상의 아래이고, 왼쪽은 지팡이만 상의 아래다`로 정정한다.
  - 158행: `층 탐침과 물러난 실행기들의 산출물` 표현을 2026-09-23 `retired/` 삭제 상태에 맞게 정정한다(층 탐침 산출물, 2026-09-23 이전 물러난 실행기들이 쓰던 경로 포함).
  - 159행: `생산 .vrm 셋과 VRoid 원본` → `생산 .vrm 넷과 VRoid 원본` (`player_base`, `player_top_a`, `player_top_b`, `player_bare`).

### 4-3. `docs/development/sessions/2026-12-09-v01-design-archive-index.md` 신설 (신설 1)

> **쉬운 풀이:** v0.1 디자인의 시작부터 아카이브 시점까지의 결정 흐름, 트랙별 파일 위치, 게임 안에 남아 있는 실험실 구조를 문서 한 편으로 엮어, 나중에 아카이브를 열었을 때 문맥을 바로 복원할 수 있게 한다.

- **머리말 필수 항목:** `- **정본:**` 줄에 관련 정본 6종([`art-direction.md`](../../design/spec/art-direction.md), [`art-asset-spec.md`](../../design/spec/art-asset-spec.md), [`design-roadmap.md`](../../planning/design-roadmap.md), [`enemy-roster-art.md`](../../planning/enemy-roster-art.md), [`ops-blender-toon.md`](../spec/ops-blender-toon.md), [`ops-licensing.md`](../spec/ops-licensing.md))을 링크 형태로 명시한다.
- **본문 구성 4절:**
  1. **연대기 요약 (2026-06~08 초기·2D 시행착오 → 2026-09~11 3D 전환·트랙 정착):** 초기 시각·UI 골격(`enemy-visuals` S2, `card-layer-fix`, `enemy-roster` S0~S3, `ui-completeness-plan`/`ui-flow-draft`, `hud-layout` P0-1, `death-flow`, `spell-icon-row` P0-2, `pause-menu` P0-3, `result-stats` P0-4, `levelup-card-scope` P0-5), 2D 파이프라인과 철거(F58/F58b, `art-pipeline-cross-machine-split`, PR #66~#68, `collision-shape-audit`, `art-decision-audit`, `paid-art-pipeline`, `player-front-cut-generation`, F62, F68, `ai-matting`, F70), 3D 전환 및 2D 이력 정리(`blender-3d-gate` Round 1·2 G0~G5, `2d-generation-history-removal`), 디자인 로드맵 및 트랙별 게이트(`design-overall-plan`, `ui-layer1`, `magic-effect-gate`, `xp-bar-fill`, `ui-layer2`, `enemy-roster-gate`, `ui-font-probe`)를 실제 세션·QA 링크와 함께 정리한다.
  2. **트랙별 산출물 매핑 표:** 플레이어 3D(에셋 20파일 4.99MB, `PlayerLayerSync.ts` · `PlayerLayerLogic.ts`, `tools/blender/` 25파일, `cloud-storage/` 경로), 적 로스터(`enemy-roster-art.md`, `tools/art/enemy-board.html` · `enemy-art.json`, `cloud-storage/art/evidence/enemies/` 4폴더, `enemies.json` 구 명칭 유지 및 `F148` 미착수), 마법 이펙트(본편 프리팹 3종 `ExplosionVfx` · `NovaVfx` · `OrbVfx`의 `Sprite` placeholder 유지 및 `ParticleSystem2D` 0건, `vfx-lab.json`, QA JSON 3건), UI 1~2층·폰트(확정 목업 2종, 초기 초안 2종, `UiSans-{500,800}.ttf` 본편 씬·프리팹 참조 0건 및 `F146` 미착수, 라이선스 2종, `font-probe.json`, `tools/ui/` 8파일, QA JSON 6건 — 축약 표기 2건 `gate-1920x1080-max-all-20261103t215645.json`, `gate-1920x1080-max-all-20261103t215800.json` 전체명 명시, `cloud-storage/art/ui/` · `cloud-storage/fonts/`).
  3. **게임 내부 잔존 실험실 아키텍처 메모:** `main.scene` 위 URL 쿼리(`?lab=compare`, `?lab=measure`, `?lab=measure&off=ui`, `?lab=font`)로 활성화되는 12개 스크립트(`systems/LabRuntime.ts`, `components/VfxLab.ts`, `components/VfxCompareBoard.ts`, `components/VfxFactory.ts`, `components/LabVfxSink.ts`, `components/StatusVfxOverlay.ts`, `components/FontProbe.ts`, `components/LabFontLoader.ts`, `logic/VfxRecipeLogic.ts`, `logic/UiFontProbeLogic.ts`, `logic/FrameStatsLogic.ts`, `logic/MeasureScheduleLogic.ts`)와 본편 강결합 상태(`F153` · `F137` 미착수)를 명시한다.
  4. **아카이브 시점 미착수·보류·잔재 요약:** 보류 확정(`F75` · `F153` · `F137`), 예약 경로(`art-source/` 미생성), 참조 금지 구 초안(`docs/etc/design.md`), git 미추적 영역(`docs/temp/` · `cloud-storage/`).

### 4-4. 백로그 3종 사실 오류 정정 · 이력 보강 · `F164` 폐기 처리 (수정 4)

> **쉬운 풀이:** 백로그와 아카이브에 남아 있는 잘못된 링크·낡은 설명·누락된 초기 디자인 이력을 바로잡고, 폐기가 결정된 `F164` 항목을 열린 목록에서 완료·폐기 아카이브로 옮긴다.

- **[`docs/development/backlog-archive.md`](../backlog-archive.md):**
  - 26행 `F26`: `sessions/2026-07-05-death-flow-plan.md` → `sessions/2026-07-04-death-flow-plan.md` 오타 정정.
  - 18행 `F62`: 출처에 [`sessions/2026-08-06-player-front-cut-generation.md`](2026-08-06-player-front-cut-generation.md)와 [`../qa/player-final-art-test.md`](../../qa/player-final-art-test.md) 링크 보강.
  - 초기 미등재 디자인 슬라이스 5건 행 추가: `player-4dir` (PR #68, 2026-07-25), `player-hitbox` (PR #67, 2026-07-23), `player-mage-art` (PR #66, 2026-07-22 — [`2026-07-22-art-pipeline-cross-machine-split.md`](2026-07-22-art-pipeline-cross-machine-split.md) 참조 연결 포함), `enemy-roster` S0 (2026-06-26), `enemy-visuals` S2 (PR #26, 2026-06-06).
- **[`docs/development/backlog.md`](../backlog.md):**
  - 66행 `F141`: 상태 `진행중(UI 2층)` → `열림(후보 좁힘 완료 — 가산 이펙트 판정 · F146 대기)`로 정정.
  - 94~96행 `F33` · `F34` · `F37` 및 147행 `J4 P0-5`: 출처에 [`sessions/2026-07-13-levelup-card-scope-decisions.md`](2026-07-13-levelup-card-scope-decisions.md) 링크 보강.
  - 103행 `F60`: "마법 이펙트(4단계)의 파티클 척추는 미검증 계획이다(`ParticleSystem2D` 0건 — D11)" 문구를 2026-10-14 첫 게이트 통과 현황(임시 그림 기반 비교판·성능 실측 통과, 상한 장비 적 200마리 +0.70ms, 본편 프리팹 3종 교체와 실제 그림 생산만 남음)으로 정정.
  - 107행 `F61`: 비표준 위키링크 `[[트랜스모그]]` → 평문 `트랜스모그`.
  - 108행 `F109`: "`tools/blender/**/*.py`의 ISC 예외" → "`tools/blender/**/*.py`의 GPL-3.0-or-later 예외"로 정정.
- **[`docs/development/backlog-implement.md`](../backlog-implement.md):**
  - 38행 `F53`: 비표준 위키링크 `[[F50]]` → 평문 `F50`.
  - 108행 `F102`: "출처 문서(`ai-matting-review-issues.md`)는 2026-09-28에 지웠다" 오기재 정정 → 실존하는 [`../qa/ai-matting-review-issues.md`](../../qa/ai-matting-review-issues.md) 링크로 복구.
  - 128행 **`F164`**: 표에서 제거(폐기).
- **[`docs/development/backlog-implement-archive.md`](../backlog-implement-archive.md):**
  - 상단 아카이브에 **`F164` 폐기** 항목 추가(2026-12-09 사용자 결정 — `pr-ready` 이중 확인 및 `gh pr ready` 내장 확인창은 안전장치로 수용하며 별도 해소 작업을 진행하지 않음).

---

## 5. 검증 계획

- **문서 전용 경로:** `game/**` 및 신규 테스트 코드 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-test`와 `pnpm wf skip-qa`를 적용한다.
- **자동 검증 (`verification`):**
  - `pnpm wf verify` (전체 vitest — `DocLinks.test.ts`, `DocsReferences.test.ts`, `DocsHygiene.test.ts` 포함 — + `biome` + `tsc`)
  - `pnpm wf check-links` (모든 신규·수정 문서의 상대 링크·앵커·미추적 경로 오링크 여부 확인)
  - `pnpm wf canon-skip` (정본 미변경 사유 기록)
- **독립 리뷰 (`pass review`):** 선택된 리뷰어로 `BASE..HEAD` 전체 diff의 사실 정확성, 문체 규칙, 링크 유효성, 백로그 정합성을 검토한다.
- **권장 리뷰어:** 문서 전용 PR(코드·보안 경계 변경 없음, 사실 대조·문체·링크 검토 중심)이므로 **`gemini`** 독립 서브에이전트를 권장한다(원할 경우 `gpt` 선택 가능).
