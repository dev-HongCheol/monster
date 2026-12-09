# v0.1 디자인 아카이브 마스터 인덱스

- **작성일:** 2026-12-09
- **브랜치:** feat/v01-design-archive-map
- **정본:** [`art-direction.md`](../../design/spec/art-direction.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`design-roadmap.md`](../../planning/design-roadmap.md) · [`enemy-roster-art.md`](../../planning/enemy-roster-art.md) · [`ops-blender-toon.md`](../spec/ops-blender-toon.md) · [`ops-licensing.md`](../spec/ops-licensing.md)

---

이 문서는 `v0.1-survivors-archive` 태그와 `archive/v1-survivors` 브랜치 박제 시점(2026-12-09)을 기준으로, v0.1 디자인 작업의 연대기, 트랙별 산출물 위치, 게임 코드 안에 남아 있는 실험실 구조, 미착수 · 보류 · 잔재 현황을 한곳에 모아 복원할 수 있게 만든 마스터 인덱스다. 각 영역의 현재 규칙은 위 머리말의 정본 여섯 편에 있고, 이 문서는 아카이브 시점의 지도와 상태 스냅샷을 보존한다.

---

## 1. v0.1 디자인 연대기 요약 (2026-06 ~ 2026-11)

### 1-1. 초기 시각 · UI 골격 (2026-06 ~ 2026-07 중순)

플레이어 · 적 · HUD의 초기 임시 시각(placeholder) 골격과 P0 UI 5종을 세웠다.

| 시기 | 슬라이스 · 주제 | 핵심 결정과 결과 | 세션 · QA · 목업 |
|---|---|---|---|
| 2026-06-06 | `enemy-visuals` S2 (PR #26) | 적 종류별 `tint` · `threatScale` · 피격 플래시 · 사망 연출 1차 골격을 넣었다 | [`2026-06-05-enemy-visuals-plan.md`](2026-06-05-enemy-visuals-plan.md) · [`enemy-visuals-test.md`](../../qa/enemy-visuals-test.md) |
| 2026-06-17 | `card-layer-fix` (PR #35) | 게임 Canvas와 UI Canvas를 두 카메라(`DEFAULT` / `UI_2D`)로 분리해 UI 항상-위 렌더를 확정하고 카드 라벨 잘림(`F8`)을 닫았다 | [`2026-06-17-card-layer-fix-plan.md`](2026-06-17-card-layer-fix-plan.md) · [`card-layer-fix-test.md`](../../qa/card-layer-fix-test.md) |
| 2026-06-25 ~ 07-01 | `enemy-roster` S0~S3 | v1 적 12종 로스터 데이터와 이동 · 원거리 · 다중 발사 · 근접 휘두르기 패턴을 구축했다 | [`2026-06-25-enemy-roster-plan.md`](2026-06-25-enemy-roster-plan.md) · [`enemy-roster-test.md`](../../qa/enemy-roster-test.md) · [`2026-06-26-enemy-movement-plan.md`](2026-06-26-enemy-movement-plan.md) · [`2026-06-27-enemy-projectile-plan.md`](2026-06-27-enemy-projectile-plan.md) · [`2026-06-29-enemy-multishot-plan.md`](2026-06-29-enemy-multishot-plan.md) · [`2026-07-01-enemy-melee-sweep-plan.md`](2026-07-01-enemy-melee-sweep-plan.md) |
| 2026-07-02 | UI 완성도 계획 · 화면 흐름 초안 | HUD · 일시정지 · 결과 · 레벨업 카드를 P0~P2로 분해했다 | [`ui-completeness-plan.md`](../../design/ui-completeness-plan.md) · [`ui-flow-draft.md`](../../design/ui-flow-draft.md) |
| 2026-07-02 ~ 07-03 | `hud-layout` (P0-1) | 확정 목업을 기준으로 HP/XP 바 · 타이머 · 웨이브 HUD 레이아웃과 테마 토대를 넣었다 | [`2026-07-02-hud-layout-plan.md`](2026-07-02-hud-layout-plan.md) · [`hud-layout-test.md`](../../qa/hud-layout-test.md) · [`hud-layout.html`](../../design/mockups/hud-layout.html) |
| 2026-07-04 ~ 07-05 | `death-flow` (`F26`) | 사망 시 HP 바가 0으로 비는 장면과 `DeathSequence` 페이드 연출을 추가했다 | [`2026-07-04-death-flow-plan.md`](2026-07-04-death-flow-plan.md) · [`death-flow-test.md`](../../qa/death-flow-test.md) |
| 2026-07-05 | `spell-icon-row` (P0-2, PR #52) | HUD 우하단에 3×2 보유 마법 아이콘 행을 추가했다 | [`2026-07-05-spell-icon-row-plan.md`](2026-07-05-spell-icon-row-plan.md) · [`spell-icon-row-test.md`](../../qa/spell-icon-row-test.md) |
| 2026-07-06 | `pause-menu` (P0-3, PR #53) | ESC 일시정지 메뉴와 `GameState.Paused` 소프트 정지를 도입했다 | [`2026-07-06-pause-menu-plan.md`](2026-07-06-pause-menu-plan.md) · [`pause-menu-test.md`](../../qa/pause-menu-test.md) |
| 2026-07-06 ~ 07-11 | `result-stats` (P0-4, PR #54) | 결과 화면의 생존 · 레벨 · 킬 · 마법 강화 · 패시브 통계 표시를 구현했다 | [`2026-07-06-result-stats-plan.md`](2026-07-06-result-stats-plan.md) · [`result-stats-test.md`](../../qa/result-stats-test.md) · [`result-stats.html`](../../design/mockups/result-stats.html) |
| 2026-07-13 | `levelup-card-scope` (P0-5) | 스킵 불필요를 확정하고 리롤(`F37`) · 카드 등급(`F34`)을 v2로, 카드 시각 폴리시(`F33`)를 디자인 단계로 분리해 P0을 닫았다 | [`2026-07-13-levelup-card-scope-decisions.md`](2026-07-13-levelup-card-scope-decisions.md) |

### 1-2. 2D 생성 파이프라인 시도와 철거 (2026-07 하순 ~ 2026-08 하순)

로컬 SDXL LoRA에서 유료 2D 이미지 생성(`gpt-image-2/edit`)과 TypeScript 후처리까지 검증했으나, 이후 3D 전환 과정에서 2D 생성 경로를 철거했다.

| 시기 | 슬라이스 · 주제 | 핵심 결정과 결과 | 세션 · QA |
|---|---|---|---|
| 2026-07-21 | `F58` / `F58b` (PR #64) | 6화풍 비교 끝에 애니 셀 화풍과 주인공(젊은 여성 불 마법사)을 확정하고, 로컬 SDXL 스타일 LoRA(`f58_anime_style.safetensors`)를 학습했다 | [`2026-07-21-art-pipeline-style-lock.md`](2026-07-21-art-pipeline-style-lock.md) · [`2026-07-21-art-pipeline-lora.md`](2026-07-21-art-pipeline-lora.md) |
| 2026-07-22 | `art-pipeline-cross-machine-split` | 생성 장비(Windows GPU)와 구현 장비 간 작업 분리 절차를 정리했다 | [`2026-07-22-art-pipeline-cross-machine-split.md`](2026-07-22-art-pipeline-cross-machine-split.md) |
| 2026-07-22 ~ 07-25 | `player-mage-art` (PR #66) · `player-hitbox` (PR #67) · `player-4dir` (PR #68) | 플레이어 마법사 2D 브릿지 아트, 피격 사각형 분리, 4방향 전환(`FacingLogic`)과 발밑 충돌 기준(`FootprintLogic`)을 차례로 구현했다 | [`2026-07-22-player-mage-art-plan.md`](2026-07-22-player-mage-art-plan.md) · [`player-mage-art-test.md`](../../qa/player-mage-art-test.md) · [`2026-07-23-player-hitbox-plan.md`](2026-07-23-player-hitbox-plan.md) · [`player-hitbox-test.md`](../../qa/player-hitbox-test.md) · [`2026-07-24-player-4dir-plan.md`](2026-07-24-player-4dir-plan.md) · [`player-4dir-test.md`](../../qa/player-4dir-test.md) |
| 2026-08-03 | `collision-shape-audit` | 판정 13종의 형태 · 대표점을 전수 감사해 적=원 · 플레이어=사각형 불변식과 스킨 독립성 원칙을 정리했다 | [`2026-08-03-collision-shape-audit.md`](2026-08-03-collision-shape-audit.md) |
| 2026-08-04 | `art-decision-audit` · `paid-art-pipeline` | 로컬 SDXL의 다방향 일관성 한계를 확인하고 유료 2D 생성 서비스로 전환하는 계획을 세웠다 | [`2026-08-04-art-decision-audit.md`](2026-08-04-art-decision-audit.md) · [`2026-08-04-paid-art-pipeline-plan.md`](2026-08-04-paid-art-pipeline-plan.md) |
| 2026-08-06 ~ 08-08 | `player-front-cut-generation` · `F62` (PR #74) | 정면 채택 컷과 4방향 후처리 정렬로 2D 플레이어 최종 아트를 한 차례 마감했다(후속 3D 전환으로 대체) | [`2026-08-06-player-front-cut-generation.md`](2026-08-06-player-front-cut-generation.md) · [`2026-08-07-art-cutout-pipeline-review.md`](2026-08-07-art-cutout-pipeline-review.md) · [`2026-08-07-player-4dir-postprocess.md`](2026-08-07-player-4dir-postprocess.md) · [`player-final-art-test.md`](../../qa/player-final-art-test.md) |
| 2026-08-20 | `F68` 라이선스 감사 · `ai-matting` (PR #89) | 생성 서비스 · `rembg` · 엔진 상업 이용 조건을 [`ops-licensing.md`](../spec/ops-licensing.md) 정본으로 세우고, 2D 후처리(`PngCodec` · `Postprocess` · `SheetCrop`)를 레포 TypeScript로 옮겼다 | [`2026-08-20-license-audit-plan.md`](2026-08-20-license-audit-plan.md) · [`2026-08-20-ai-matting-plan.md`](2026-08-20-ai-matting-plan.md) · [`ai-matting-test.md`](../../qa/ai-matting-test.md) · [`ai-matting-review-issues.md`](../../qa/ai-matting-review-issues.md) |
| 2026-08-23 | `F70` 로컬 생성 환경 철거 | ComfyUI · SDXL 로컬 환경(`F:\ai`, 약 22GB)을 대피본 분리 후 철거했다 | [`2026-08-23-local-ai-teardown.md`](2026-08-23-local-ai-teardown.md) |

### 1-3. 3D 전환 및 2D 이력 정리 (2026-09)

플레이어 아트를 VRoid 3D 마스터 + Blender 층별 굽기 + Cocos 아틀라스 재생으로 전환하고, 2D 플레이어 원본을 `cloud-storage/`로 옮겼다.

| 시기 | 슬라이스 · 주제 | 핵심 결정과 결과 | 세션 · QA |
|---|---|---|---|
| 2026-09-11 ~ 09-14 | `blender-3d-gate` Round 1 | Blender EEVEE 환경 스모크(0a), 3D 대 2D 비교(0b · 0c · 1), Cocos 테스트 씬 재생(2)을 통과해 3D 경로 타당성을 입증했다 | [`2026-09-11-blender-3d-gate-plan.md`](2026-09-11-blender-3d-gate-plan.md) · [`2026-09-11-blender-3d-gate-round1-pipeline.md`](2026-09-11-blender-3d-gate-round1-pipeline.md) · [`2026-09-11-blender-3d-gate-round1-review.md`](2026-09-11-blender-3d-gate-round1-review.md) |
| 2026-09-15 ~ 09-30 | `blender-3d-gate` Round 2 G0~G5 (PR #92) | G0 라이선스 · G1 VRoid 캐릭터 · G2 툰 셰이더와 고도 15° · G3 걷기 8장 10fps 좌우 75° · G4 층별 굽기와 아틀라스 패킹 · G5 Cocos `PlayerLayerSync` 배선까지 완료해 플레이어 3D 아트를 출하했다(`F105` · `F106` · `F101` 완료, `F67` 소멸) | [`2026-09-15-blender-3d-gate-round2-g0-license.md`](2026-09-15-blender-3d-gate-round2-g0-license.md) · [`2026-09-15-blender-3d-gate-round2-g1-character.md`](2026-09-15-blender-3d-gate-round2-g1-character.md) · [`2026-09-15-blender-3d-gate-round2-g2-toon.md`](2026-09-15-blender-3d-gate-round2-g2-toon.md) · [`2026-09-15-blender-3d-gate-round2-g2-toon-ghost-brief.md`](2026-09-15-blender-3d-gate-round2-g2-toon-ghost-brief.md) · [`2026-09-17-blender-3d-gate-round2-g2-review.md`](2026-09-17-blender-3d-gate-round2-g2-review.md) · [`2026-09-15-blender-3d-gate-round2-g3-motion.md`](2026-09-15-blender-3d-gate-round2-g3-motion.md) · [`2026-09-15-blender-3d-gate-round2-g4-bake.md`](2026-09-15-blender-3d-gate-round2-g4-bake.md) · [`2026-09-19-blender-3d-gate-round2-g4-review.md`](2026-09-19-blender-3d-gate-round2-g4-review.md) · [`2026-09-15-blender-3d-gate-round2-g5-game.md`](2026-09-15-blender-3d-gate-round2-g5-game.md) · [`2026-09-15-blender-3d-gate-round2-review.md`](2026-09-15-blender-3d-gate-round2-review.md) · [`blender-3d-gate-test.md`](../../qa/blender-3d-gate-test.md) |
| 2026-09-28 | `2d-generation-history-removal` | 2D 자동 생성 도구(`FalMatting.ts` · `judge.ts`)와 구 설정 문서를 제거하고 2D 생성 원본을 `cloud-storage/`로 격리했다(`F59` 소멸) | [`2026-09-28-2d-generation-history-removal.md`](2026-09-28-2d-generation-history-removal.md) |

### 1-4. 디자인 로드맵 및 트랙별 게이트 (2026-10 ~ 2026-11)

남은 디자인 작업을 5개 독립 트랙(UI 줄기 · 마법 이펙트 · 사운드 · 적 로스터 · 맵 아트)으로 분리하고 트랙별 1차 게이트를 진행했다.

| 시기 | 슬라이스 · 주제 | 핵심 결정과 결과 | 세션 · QA |
|---|---|---|---|
| 2026-10-11 ~ 10-12 | `design-overall-plan` | 5개 디자인 트랙 구조와 교차 검증 방식(1차 초안 → 2차 검토)을 확정하고 [`design-roadmap.md`](../../planning/design-roadmap.md)에 반영했다 | [`2026-10-11-design-overall-plan.md`](2026-10-11-design-overall-plan.md) · [`2026-10-12-design-overall-plan-gpt-review.md`](2026-10-12-design-overall-plan-gpt-review.md) |
| 2026-10-12 ~ 10-13 | `ui-layer1` | UI 1층(L1-1~L1-8: 무드 · 화면 맞춤 16:10~21:9 · 배경 휘도 띠 · 최소 글자 · 다국어 확장 · 포커스 이동 · 색각 검증)을 확정했다 | [`2026-10-12-ui-layer1-plan.md`](2026-10-12-ui-layer1-plan.md) · [`2026-10-13-ui-layer1-gpt-review.md`](2026-10-13-ui-layer1-gpt-review.md) |
| 2026-10-12 ~ 10-14 | `magic-effect-gate` (PR #98) | 임시 그림 기반 실험실(`?lab=compare` · `?lab=measure`)로 표현 방식과 성능(적 200마리 +0.70ms)을 통과했다(`F134` · `F135` 닫힘, 상태 색 층 `F140` · 분류색 재선정 `F141` 파생) | [`2026-10-12-magic-effect-gate-plan.md`](2026-10-12-magic-effect-gate-plan.md) · [`magic-effect-gate-test.md`](../../qa/magic-effect-gate-test.md) |
| 2026-10-14 | `xp-bar-fill` (PR #99, `F142`) | Widget 확장 뒤 경험치 바 채움 시작 x가 어긋나던 버그를 `HudController`에서 수정했다 | [`2026-10-14-xp-bar-fill-plan.md`](2026-10-14-xp-bar-fill-plan.md) · [`xp-bar-fill-test.md`](../../qa/xp-bar-fill-test.md) |
| 2026-10-16 ~ 10-29 | `ui-layer2` | 의미색 28행, 분류색 4종 후보 가(화염 · 얼음 · 번개 · support), 폰트 후보 좁힘(Pretendard · Noto Sans KR)을 정리했다 | [`2026-10-16-ui-layer2-plan.md`](2026-10-16-ui-layer2-plan.md) · [`2026-10-16-ui-layer2-gpt-review.md`](2026-10-16-ui-layer2-gpt-review.md) |
| 2026-10-16 ~ 11-01 | `enemy-roster-gate` (PR #101, `F108`) | 5개 자리를 교체한 새 12종 컨셉 시트, 변별 게이트 4종(처녀귀신 · 재차의 · 불가사리 · 출목축비), 배경 제거 도구(`rembg` `isnet-anime` + 초록 탈색)를 확정했다 | [`2026-10-16-enemy-roster-plan.md`](2026-10-16-enemy-roster-plan.md) · [`2026-10-30-enemy-roster-gate.md`](2026-10-30-enemy-roster-gate.md) · [`2026-10-30-enemy-roster-gpt-review.md`](2026-10-30-enemy-roster-gpt-review.md) |
| 2026-11-01 ~ 11-05 | `ui-font-probe` (PR #102, `F145`) | Cocos 실제 렌더(`?lab=font` · `?lab=measure&off=ui`)에서 Noto Sans KR(본문 500 · 제목 800 · 16px · 비율 1.25 · 줄 높이 1.5, 874KB, UI 몫 +0.30ms)을 최종 확정하고 서브셋 TTF와 라이선스 고지를 커밋했다 | [`2026-11-01-ui-font-probe-plan.md`](2026-11-01-ui-font-probe-plan.md) · [`ui-font-probe-test.md`](../../qa/ui-font-probe-test.md) |

---

## 2. 트랙별 산출물 매핑

| 트랙 | 정본 · 기획 | 게임 출하 에셋 · 데이터 · 코드 | 제작 · 판정 도구 | QA 기록 · 측정 JSON | 클라우드 저장소(미추적) | 아카이브 시점 상태 |
|---|---|---|---|---|---|---|
| **플레이어 3D** | [`art-direction.md`](../../design/spec/art-direction.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`ops-blender-toon.md`](../spec/ops-blender-toon.md) | `game/assets/art/player/layers/` (`.meta` 제외 20파일, 5,234,365바이트 / 4.99MB — 층별 PNG + plist 10쌍) · `components/PlayerLayerSync.ts` · `logic/PlayerLayerLogic.ts` | `tools/blender/` 25파일(실행기 · 모듈 · 설정 24개 + [`README.md`](../../../tools/blender/README.md)) | [`blender-3d-gate-test.md`](../../qa/blender-3d-gate-test.md) · [`blender-3d-gate-review-issues.md`](../../qa/blender-3d-gate-review-issues.md) | `cloud-storage/art/production/player/2026-09-16-player-3d/` (5파일) · `cloud-storage/art/evidence/player/` (4폴더) | **v1 출하 완료.** 5층 × 4방향 아틀라스가 본편에서 동작한다. 발밑 마법진(`F115`)은 미구현이다 |
| **적 로스터** | [`enemy-roster-art.md`](../../planning/enemy-roster-art.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §6.3 · §6.5 · §11 · §12 | `game/assets/resources/data/enemies.json` (구 12종 명칭 · `tint` 유지) | [`tools/art/enemy-board.html`](../../../tools/art/enemy-board.html) · [`tools/art/enemy-art.json`](../../../tools/art/enemy-art.json) · [`tools/art/PngCodec.ts`](../../../tools/art/PngCodec.ts) · [`Postprocess.ts`](../../../tools/art/Postprocess.ts) · [`SheetCrop.ts`](../../../tools/art/SheetCrop.ts) | [`enemy-roster-test.md`](../../qa/enemy-roster-test.md) · [`2026-10-30-enemy-roster-gate.md`](2026-10-30-enemy-roster-gate.md) | `cloud-storage/art/evidence/enemies/` 4폴더(`2026-09-17-ghost-samples/` 5 · `2026-10-18-concept-sheets/` 17 · `2026-10-27-bg-removal/` 45 · `preview-tool/` 8) | **변별 게이트 통과, 본편 미반영.** `F148`(데이터 · 움직임 · 후처리 코드 반영)과 나머지 8종 생산은 미착수다 |
| **마법 이펙트** | [`design-roadmap.md`](../../planning/design-roadmap.md) §4 · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) | 본편 프리팹 3종(`ExplosionVfx` · `NovaVfx` · `OrbVfx`)은 임시 `Sprite`(placeholder) 유지(프리팹 내 `ParticleSystem2D` 0건) · 실험실 레시피 `game/assets/resources/data/vfx-lab.json` | 인게임 실험실(`?lab=compare` · `?lab=measure`) | [`magic-effect-gate-test.md`](../../qa/magic-effect-gate-test.md) · `docs/qa/magic-effect-gate-results/` JSON 3건(`gate-1920x1080-base-ga,na,da,ra-20261014t081706.json`, `gate-1920x1080-max-ga,na,da,ra-20261014t075113.json`, `gate-960x540-max-ga,na,da,ra-20261014t081320.json`) | 없음 | **첫 게이트(성능 · 임시 그림 표현) 통과, 본편 미반영.** 실제 그림 생산 · 본편 프리팹 교체 · 상태 색 층(`F140`) · 가산 위 분류색 최종 판정(`F141`)이 남아 있다 |
| **UI 1~2층 · 폰트** | [`design-roadmap.md`](../../planning/design-roadmap.md) §3 · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §8.5 · §10.1 · [`ops-licensing.md`](../spec/ops-licensing.md) | 확정 목업 2종([`hud-layout.html`](../../design/mockups/hud-layout.html) + `hud-layout.html.png`, [`result-stats.html`](../../design/mockups/result-stats.html)) · 초기 초안 2종([`ui-completeness-plan.md`](../../design/ui-completeness-plan.md), [`ui-flow-draft.md`](../../design/ui-flow-draft.md)) · 폰트 `game/assets/resources/fonts/UiSans-500.ttf` · `UiSans-800.ttf` (합계 873,620바이트, **본편 씬 · 프리팹 참조 0건**) · 라이선스 `game/build-templates/web-mobile/licenses/OFL.txt` · `NOTICE.txt` · 실험실 데이터 `game/assets/resources/data/font-probe.json` | `tools/ui/` 8파일([`tools/README.md`](../../../tools/README.md)) · `tools/web/serve_nocache.py` | [`ui-font-probe-test.md`](../../qa/ui-font-probe-test.md) · `docs/qa/ui-font-probe-results/` JSON 6건(`font-abort-20261103t220617.json`, `font-verdict-ab-split-20261103t215825410z.json`, `font-verdict-ab-split-20261103t220459288z.json`, `gate-1920x1080-max-all-20261103t215457.json`, `gate-1920x1080-max-all-20261103t215645.json`, `gate-1920x1080-max-all-20261103t215800.json`) | `cloud-storage/art/ui/` (3폴더 19파일) · `cloud-storage/fonts/` (원본 7 + 판정 기록 7 = 14파일) | **1층 · 2층 폰트 판정 완료, 본편 씬 미연결.** `F146`(의미색 토큰 · 분류색 · 폰트 씬 반영), `F147`(서브셋 글자 완전성 게이트), `F132`(가짜 언어 탐침), `F133`(키보드 포커스)은 미착수다 |

---

## 3. 게임 내부 잔존 실험실 아키텍처 메모

아카이브 시점의 본편 `main.scene`은 URL 쿼리 파라미터로 마법 이펙트 실험실과 UI 폰트 판정 화면을 직접 활성화한다.

- **진입 쿼리 4종:**
  - `?lab=compare` — 마법 이펙트 방식별 비교판(`VfxCompareBoard`)
  - `?lab=measure` — 적 200마리 이상 부하 조건의 이펙트 프레임 시간 실측(`VfxLab` · `MeasureScheduleLogic`)
  - `?lab=measure&off=ui` — UI를 끈 대조군으로 UI 프레임 시간 몫을 분리 측정
  - `?lab=font` — 실제 Cocos Label로 폰트 후보 · 크기 · 줄 높이 · 대체 글꼴을 판정(`FontProbe` · `LabFontLoader`)

- **잔존 스크립트 12개 (`game/assets/scripts/`):**

| 분류 | 파일 경로 | 역할 |
|---|---|---|
| 시스템 (1) | `systems/LabRuntime.ts` | URL 쿼리 기반 실험실 활성 상태 · 일시정지/타이머 정책 · 활성 카운터 전역 중계 |
| 컴포넌트 (7) | `components/VfxLab.ts` | 이펙트 측정 · 실험실 런타임 오케스트레이션 |
| | `components/VfxCompareBoard.ts` | 이펙트 방식별 비교판 렌더링과 조작 UI |
| | `components/VfxFactory.ts` | 실험실용 절차 텍스처 · 이펙트 노드 생성 |
| | `components/LabVfxSink.ts` | 전투 시전 이벤트를 실험실 이펙트 출력으로 연결 |
| | `components/StatusVfxOverlay.ts` | 적 위 상태 이상 시각 오버레이 실험 컴포넌트 |
| | `components/FontProbe.ts` | `?lab=font` 판정 화면, P(캡처) · K(판정 JSON 저장) 처리 |
| | `components/LabFontLoader.ts` | `resources/fonts/`의 후보 · 최종 TTF 동적 로드 |
| 순수 로직 (4) | `logic/VfxRecipeLogic.ts` | 실험실 URL 파싱(`parseLabUrl`) 및 이펙트 레시피 검증 |
| | `logic/UiFontProbeLogic.ts` | 폰트 판정 URL 파싱 · 단계 크기 계산 · 결과 페이로드 구성 |
| | `logic/FrameStatsLogic.ts` | 프레임 시간 중앙값 · 상위 5% · 건너뜀 비율 통계 계산 |
| | `logic/MeasureScheduleLogic.ts` | 측정 단계(워밍업 · 켬/끔 블록) 스케줄링 |

- **본편 강결합 상태:** 위 12개 파일이 별도 디렉터리로 분리되지 않고 게임 스크립트 폴더에 섞여 있으며, `SpellCaster.ts` · `DataManager.ts` · `HudController.ts` · `GameManager.ts` 등 본편 스크립트가 실험실 모듈을 직접 불러와 호출한다. 실험실 코드를 별도 폴더로 떼는 `F153`과 공개 빌드에서 `vfx-lab.json` 및 실험실 코드를 제외하는 `F137`은 아카이브 시점에 모두 미착수 상태다.

---

## 4. 아카이브 시점 미착수 · 보류 · 잔재 요약

### 보류 확정 항목 (아카이브 목적 대비 범위 · 회귀 위험으로 미착수 유지)

- **`F75` (ADR 층 폐지):** 기존 ADR 001~008을 정본에 접는 작업은 아카이브 박제 목적에 비해 영향 범위가 커 미착수로 유지한다([`docs/decisions/README.md`](../../decisions/README.md)).
- **`F153` (실험실 코드 분리) · `F137` (공개 빌드 실험실 제외):** 본편 핵심 스크립트(`SpellCaster` · `DataManager` · `HudController` 등)의 다수 분기를 건드려 회귀 위험이 크므로 v0.1 아카이브에는 현 상태 그대로 보존한다([`backlog-implement.md`](../backlog-implement.md)).

### 디자인 트랙별 미착수 후속 항목

- **UI 줄기:** `F146`(의미색 28행 · 분류색 4종 · `UiSans` 폰트 본편 반영), `F147`(서브셋 글자 완전성 게이트), `F132`(가짜 언어 카탈로그 · 대표 요소 탐침), `F133`(4개 화면 키보드 포커스 이동).
- **적 로스터:** `F148`(교체 5종 데이터 · 움직임 · 초록 탈색 후처리 코드 편입) 및 나머지 8종 생산.
- **마법 이펙트:** `F140`(적 위 상태 색 층), `F141`(실제 가산 이펙트 위 최종 분류색 판정), 본편 프리팹 3종 교체 및 실제 그림 생산.
- **플레이어 · 맵 · 사운드:** `F115`(발밑 마법진 노드), `F41`(서울 맵 최종 아트), `J6`(사운드 BGM · SFX).

### 예약 경로 · 참조 금지 구 초안 · git 미추적 영역

- **예약 경로 `art-source/`:** 출하된 2D 최종 원본을 두기로 예약한 git 추적 경로이나, 아카이브 시점에 출하된 2D 원본이 없어 폴더 자체는 아직 생성되지 않았다([`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §9.1.1).
- **참조 금지 구 초안 `docs/etc/design.md`:** 초기 미정리 초안 문서로 현재 명세가 아니며 참조하지 않는다.
- **git 미추적 영역 `docs/temp/`:** 스크립트로 다시 만들 수 있는 임시 산출물(Blender 굽기 중간 결과, 미리보기 HTML 등)을 두는 로컬 전용 폴더다.
- **git 미추적 영역 `cloud-storage/`:** Google Drive 데스크톱으로 동기화되는 대용량 원본 · 시험 근거 보관소다. 저장소에는 [`cloud-storage/README.md`](../../../cloud-storage/README.md) 하나만 추적되며, 실제 파일은 Google Drive(「컴퓨터」 > 「내 컴퓨터」 > `cloud-storage`)에서 복원한다.
