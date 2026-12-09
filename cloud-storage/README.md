# cloud-storage — 레포가 아니라 클라우드 저장소에 두는 자료

> git에 올리지 않는 자료는 어디에 어떤 구조로 두나

- **클라우드 위치:** Google Drive. 이 장비의 Google Drive 데스크톱이 이 폴더를 통째로 동기화한다. 드라이브 웹에서는 「내 드라이브」가 아니라 **「컴퓨터」 > 「내 컴퓨터」 > `cloud-storage`** 로 보인다. 레포가 공개이므로 공유를 열 때는 「링크가 있는 모든 사용자」가 아니라 **제한 공유**로 둔다

---

이 폴더는 **git이 추적하지 않는다.** `.gitignore`가 내용물을 통째로 막고 이 README 하나만 추적한다. 그래서 클론만 해서는 이 폴더가 비어 있고, 다른 장비에서는 Google Drive에서 받아 **같은 경로에** 풀어야 도구가 입력을 찾는다.

올리는 쪽은 자동이고 받는 쪽은 사람이 한다. 이 장비에서는 Google Drive 데스크톱이 이 폴더를 지켜보다가 바뀐 파일을 곧바로 올리므로, 여기에 파일을 두는 것으로 올리기가 끝난다. 반대로 다른 장비에는 자동으로 내려오지 않는다 — 드라이브 쪽에서 이 폴더는 「내 드라이브」가 아니라 「컴퓨터」 항목에 들어 있어서, 다른 장비가 Google Drive 데스크톱으로 「내 드라이브」를 미러해도 이 폴더는 딸려 오지 않는다. 다른 장비에서는 드라이브 웹에서 이 폴더를 내려받아 같은 경로에 푼다.

동기화는 삭제도 따라간다. **여기서 지운 파일은 드라이브에서도 사라지고**, 되살릴 수 있는 것은 드라이브 휴지통에 남아 있는 동안뿐이다. 동기화 중에 Drive가 `.tmp.driveupload` · `.tmp.drivedownload` 같은 임시 폴더를 만드는데, Drive가 내부적으로 쓰는 폴더이므로 건드리지 않는다.

## 무엇이 여기 오나

**공개 레포에 올릴 수 없거나 main에 둘 이유가 없는데, 장비 사이에 공유는 해야 하는 것**이다. 둘 중 하나에 해당하면 여기다.

- **올릴 수 없는 것.** 레포가 공개라 한 번 푸시한 파일은 누구나 내려받을 수 있고 되돌릴 수도 없다. 생산 캐릭터 원본, 재배포가 금지된 구매 에셋이 그렇다.
- **main에 둘 이유가 없는 것.** main은 검증이 끝난 최종 흐름과 코드만 든다. 무엇을 시험했고 어떻게 판정했는지는 세션 문서가 글과 수치로 들고, 시험에 쓴 그림 · 표본 · 캡처는 다시 보고 싶을 때 여기서 연다.

스크립트로 다시 만들 수 있는 중간 산출물은 여기가 아니라 `docs/temp/`다. 출하한 아트의 최종 원본도 여기가 아니라 git이 추적하는 `art-source/`로 예약돼 있으며, 현재 출하된 2D 원본이 없어 폴더 자체는 아직 생성되지 않았다. 무엇이 그 경로로 가는지는 [`art-asset-spec.md`](../docs/design/spec/art-asset-spec.md) §9.1.1에 적혀 있다.

## 구조

최상위는 **영역**으로 가른다. 지금은 아트와 폰트 둘이다.

```
cloud-storage/
├── README.md                                       이 문서 (유일하게 추적된다)
├── art/                                            아트 — 캐릭터 · 적 · 맵 · UI 그림과 3D 원본
│   ├── production/                                 도구가 지금도 읽는 살아 있는 입력 — 잃으면 다시 만들 수 없다
│   │   └── player/
│   │       └── 2026-09-16-player-3d/               생산 .vrm 넷과 VRoid 원본 (5파일)
│   ├── evidence/                                   판정이 끝난 시험 자료 — 기록 보관용 (적 일부는 F148 전 임시 입력)
│   │   ├── player/
│   │   │   ├── 2026-08-06-2d-generation/           2D 플레이어 생성 원본 열두 장
│   │   │   ├── 2026-09-11-3d-gate/                 1라운드: 시험용 .vrm · 비교 시트 · 모션 팩 · Cocos 테스트 씬
│   │   │   ├── 2026-09-17-3d-gate-round2-g2/       2라운드 G2 판정에 쓴 시트와 흉내
│   │   │   └── 2026-09-20-3d-gate-round2-g3/       2라운드 G3 걷기 · 뛰기 · 대기 후보 프레임과 preview.html
│   │   └── enemies/
│   │       ├── 2026-09-17-ghost-samples/           화풍 비교용 귀신 표본 넷 (5파일)
│   │       ├── 2026-10-18-concept-sheets/          새 12종 컨셉 시트 · 변별 게이트 4종 초록 배경 원본 · 프롬프트 · 검토 기록 (17파일)
│   │       ├── 2026-10-27-bg-removal/              배경 제거 도구 비교 · 측정 결과 · 탈색 스크립트 · 입력 1 · 결과 6폴더 (45파일)
│   │       └── preview-tool/                       적 미리보기 HTML 조립 · 부위 맞춤 임시 스크립트 묶음 (8파일, F148 편입 대기)
│   └── ui/                                         UI 1층 조사 · 화면 탐침 · 초안 보관 (19파일)
│       ├── drafts-2026-10-13/                      UI 1층 계획 · GPT 검토 초안 · 핸드오프 (4파일, 최종본은 sessions/ 이관 완료)
│       ├── mood/                                   UI 무드 후보 비교판 · 프롬프트 · 참고 이미지 (4파일)
│       └── screen-probe/                           해상도 · 비율별 HUD · 일시정지 화면 탐침 캡처 (11파일)
└── fonts/                                          폰트 — 서브셋 도구가 읽는 원본과 판정 기록 (14파일)
    ├── source/                                     도구가 지금도 읽는 원본 — 잃으면 같은 판을 다시 받아야 한다
    │   ├── pretendard-1.3.9/                       Pretendard 1.3.9 배포 zip, 꺼낸 정적 TTF 셋과 LICENSE.txt (5파일)
    │   └── notosanskr-b38c5c9/                     Noto Sans KR 가변 TTF와 OFL.txt(google/fonts 커밋 b38c5c9, 2파일)
    ├── probe-map.json                              판정 화면 후보 A · B와 원본의 대응표
    ├── candidate-report.json                       후보 파일의 크기 · SHA-256 · 예약 이름
    ├── font-probe-ab-fulla-20261103t212356465z.png 후보 A 전체 화면 판정 캡처
    ├── font-probe-ab-fullb-20261103t212924774z.png 후보 B 전체 화면 판정 캡처
    ├── font-probe-ab-split-20261103t220438676z.png 최종 빌드(UiSans 한 열) 느린 4G 시간 초과 순간 캡처 (기본 토큰 ab-split)
    ├── font-probe-ab-split-20261103t220448908z.png 최종 빌드(UiSans 한 열) 느린 4G 시간 초과 10초 뒤 캡처 (기본 토큰 ab-split)
    └── font-verdict-ab-fulla-20261103t212354818z.json 전체 화면 A 판정 단계에서 저장한 결과 JSON
```

### 새 영역을 더할 때

아트가 아닌 것이 생기면 `art/` 옆에 영역 폴더를 새로 만든다. **빈 폴더를 미리 만들어 두지 않고 첫 파일이 생길 때 만든다.** 올 것으로 보이는 것은 이렇다.

| 영역 폴더 | 무엇 | 왜 레포에 못 두나 |
|---|---|---|
| `qa/` | 인게임 캡처, 플레이 영상 | 판정 근거일 뿐이고 크다 |
| `audio/` | 구매한 효과음 · 배경음 팩의 원본 | 재배포 금지 라이선스가 흔하다. 게임에 실리는 최종 파일만 `game/assets/`에 둔다 |
| `builds/` | 시험용 빌드 묶음 | 크고 자주 바뀐다 |

영역 안은 그 영역에 맞게 가른다. 아트는 `production/` · `evidence/`로 가르는 것이 기본이고, UI 1층 조사 자료는 직속 `art/ui/`에 따로 모았다. 다른 영역이 같은 가름을 따를 필요는 없다(캡처는 전부 기록이고 구매 에셋은 전부 입력이다). 영역을 더하면 이 문서의 구조 그림과 아래에 그 영역의 절을 함께 더한다.

## art/ — 아트

폴더 이름은 예약 경로인 `art-source/`(출하된 2D 원본이 없어 아직 미생성)와 같은 규칙(`<카테고리>/<날짜>-<주제>/`)을 따른다. 새 자료를 넣을 때 먼저 `production/`인지 `evidence/`인지를 가른다 — **도구가 지금도 읽는 입력이면 `production/`, 판정이 끝나 기록으로만 남길 자료면 `evidence/`다.** UI 1층의 무드 · 화면 탐침 · 초안 자료는 `art/ui/` 아래에 직속으로 보관한다.

### art/production/ — 살아 있는 입력

| 폴더 | 파일 | 무엇 | 누가 읽나 |
|---|---|---|---|
| `player/2026-09-16-player-3d/` | `player_base.vrm` | 맨살 판(상의를 끈 것). 몸 층을 뽑고, 모든 층을 구울 때 가림 전용 몸으로 쓴다 | `tools/blender/bake.ts` · `slots.ts`가 이 폴더를 기본 자리로 읽어 `bake_motion.py`에 `--vrm`으로 넘긴다(다른 자리에 있으면 `--model-dir`로 준다) |
| | `player_top_a.vrm` · `player_top_b.vrm` | 상의 A(흰 반팔티) · 상의 B(흰 배꼽 나시티)를 입힌 판. 상의 층을 머티리얼로 골라낸다 | 같은 실행기가 상의 층을 구울 때 `--top-vrm`으로 넘긴다 |
| | `player_bare.vrm` | 옷을 전부 끈 판(하의 · 신발까지). 신발을 벗기면 VRoid가 밑창 높이만큼 몸 전체를 내려 내보내므로 v1 굽기에는 쓰지 않고, 맨발이 기준이 되는 v2 몸 층의 입력으로 둔다 | `tools/blender/match.ts`로 맨살 판과 견줄 때만. v1 굽기는 읽지 않는다 |
| | `player_base.vroid` | VRoid Studio 원본. `.vrm` 넷을 다시 내보내거나 옷 · 얼굴을 고칠 때 연다 | 사람 |

이 다섯은 공개 레포에 올리지 않는 파일이다(68MB). **이 폴더를 지우지 않는다** — 동기화가 삭제를 드라이브까지 따라가므로, 여기서 지우면 드라이브의 사본도 함께 사라지고 남는 것은 휴지통뿐이다.

### art/evidence/ — 판정이 끝난 시험 자료

원칙적으로 기록 보관용이지만, 적 로스터 트랙의 두 경로는 아직 도구가 읽거나 실행하는 예외 상태다. `enemies/2026-10-27-bg-removal/isnet-despill/`은 레포 안의 `tools/art/enemy-art.json` · `tools/art/enemy-board.html`과 `enemies/preview-tool/cutout.js`가 입력으로 읽고 있으며, `enemies/preview-tool/`은 적 로스터 코드 슬라이스(백로그 `F148`)에서 `tools/art/`로 옮기기 전까지 임시로 둔 실행 도구 묶음이다.

| 폴더 | 무엇이 들었나 | 어느 판정의 근거였나 |
|---|---|---|
| `player/2026-08-06-2d-generation/` | `2026-08-06/`(4방향 시트 셋 · 정면 채택 컷)과 `base/`(후처리한 맨살 · 삭발 베이스 여덟 장) | 2D 4방향 플레이어 아트(2026-08-06 ~ 07). 지금 게임은 3D 층을 쓴다 |
| `player/2026-09-11-3d-gate/` | `character.vrm`(1라운드 시험용 캐릭터) · `comparison-sheet.png`(3D 대 2D 비교 시트) · `motion/`(Quaternius Universal Animation Library, CC0 — 라이선스 파일 포함) | 1라운드 게이트 0b · 0c · 1 · 2 (2026-09-11 ~ 09-14) |
| `player/2026-09-11-3d-gate/cocos-test-scene/` | Cocos 테스트 씬 폴더 `test-3d-gate/`와 그 폴더의 `.meta`. 씬 · 걷기 클립 · 걷기 프레임 여덟 장과 Cocos가 만든 `.meta`가 그대로 있다 | 1라운드 게이트 2(엔진 안에서 걷기가 재생되나). 되살리려면 두 항목을 `game/assets/` 아래로 복사한다 — `.meta`가 함께 있어 UUID 참조가 유지된다 |
| `player/2026-09-17-3d-gate-round2-g2/` | 층 합성 · 장비 검토 세트 다섯 · 외곽선 비교 · 고도 후보 · 게임 화면 흉내 · 무기 후보 시트. 파일마다 무엇인지는 그 폴더의 README가 적는다 | 2라운드 G2 전부(2026-09-16 ~ 09-17) |
| `player/2026-09-20-3d-gate-round2-g3/` | 걷기 · 뛰기 후보 넷과 대기를 다섯 방향(정면 · 오른쪽 90° · 75° · 60° · 뒤)으로 구운 프레임, 나란히 재생하는 `preview.html`, 실측 JSON. 파일마다 무엇인지는 그 폴더의 README가 적는다 | 2라운드 G3 — 걷기 A · 8장 · 10fps, 좌우 75°, 대기는 프레임(2026-09-20) |
| `enemies/2026-09-17-ghost-samples/` | 사용자가 GPT 웹으로 만든 달걀귀신 · 처녀귀신 · 도깨비 · 두억시니와 `README.md`(5파일). **게임에 실릴 적 아트가 아니라 화풍 비교용이다** | G2 외곽선 굵기 목표(긴 변의 0.55~0.57%) · 고도 · 크기 · 화풍 게이트 |
| `enemies/2026-10-18-concept-sheets/` | 새 12종 컨셉 시트(`gpt.png` · `gpt.md`), 변별 게이트 4종 및 부위 그림 6건(`bulgasari` · `cheonyeo` · `chulmokchukbi` · `chulmokchukbi-parts` · `jaechaui` · `jaechaui-parts`)의 초록 배경 PNG와 프롬프트 MD 12파일, `concept-brief-2.md` · `roster-review.md` · `README.md`(총 17파일) | 적 로스터 재정의(5자리 교체) 및 변별 게이트 기준 그림 제작(2026-10-18 ~ 10-24) |
| `enemies/2026-10-27-bg-removal/` | 비교 화면(`bg-removal-compare.html` · `bg-removal-data.js`), 실측 `metrics.json`, `README.md`와 하위 8폴더 — `src/`(6) · `isnet-anime/`(6) · `isnet-despill/`(6) · `birefnet-general/`(6) · `toonout/`(6) · `green-key/`(6) · `gpt/`(2) · `scripts/`(`despill.ts` · `measure.ts` · `toonout_run.py`, 3) 총 45파일. **`isnet-despill/`은 현재 `tools/art/enemy-art.json` · `enemy-board.html` · `preview-tool/cutout.js`가 입력으로 읽는다** | 배경 제거 도구 비교 · 채택(`rembg` `isnet-anime` + 초록 탈색 `despill.ts`, 2026-10-25 ~ 10-27) |
| `enemies/preview-tool/` | `cutout.js` · `cutout.json` · `build.js` · `check.js` · `compose.js` · `fit.js` · `preview-template.html` · `README.md`(총 8파일). **`F148`에서 `tools/art/`로 옮기기 전 임시 실행 도구 묶음이다** | 적 로스터 변별 게이트 미리보기(`jaechaui-preview.html`) 조립 및 부위 부착 위치 맞춤(2026-10-21 ~ 10-24) |

### art/ui/ — UI 1층 조사 · 화면 탐침 · 초안 (19파일)

UI 줄기 1층(`2026-10-12-ui-layer1-plan.md`)을 확정하는 과정에서 만든 무드 후보, 해상도별 화면 탐침 캡처, 작업 초안 묶음이다. 어떤 도구도 자동으로 읽지 않는다.

| 폴더 | 파일 | 무엇이 들었나 | 비고 |
|---|---|---|---|
| `art/ui/drafts-2026-10-13/` | `2026-10-12-ui-layer1-plan.md` · `2026-10-12-ui-layer1-gpt-bundle.md` · `gpt-review-ui-layer1-2026-10-13.md` · `handoff-2026-10-12.md` (4파일) | UI 1층 계획 초안, GPT 교차 검토 번들과 회신, 세션 인계 메모 | 최종 확정본은 `docs/development/sessions/`로 이관 완료(`2026-10-12-ui-layer1-plan.md` · `2026-10-13-ui-layer1-gpt-review.md`) |
| `art/ui/mood/` | `style-candidates.html` · `na-variants.html` · `prompts.md` · `ref-navy-gold-pause.png` (4파일) | UI 1층 무드 후보 비교판, 나 변형 비교판, 생성 프롬프트, 남색·금색 일시정지 참고 그림 | UI 1층 L1-1 무드 · 스타일 판정 근거 |
| `art/ui/screen-probe/` | `hud-{960x540,960x720,1152x720,1280x720,1680x720,1728x1080,1920x1080,2520x1080}.png` (8장) · `pause-{960x720,1680x720,2520x1080}.png` (3장) — 총 11파일 | 해상도 · 화면 비율별 HUD와 일시정지 패널 실제 캡처 | UI 1층 L1-2 화면 맞춤 정책(16:10~21:9, 최소 높이 720 `fitHeight`) 판정 근거 |

## fonts/ — 폰트

UI 폰트 서브셋 도구(`tools/ui/make_font_subset.py`)가 읽는 원본과, 2026-11-04 Noto Sans KR 최종 확정(`feat/ui-font-probe`, PR #102) 과정에서 남긴 블라인드 판정 기록을 둔다. 원본이 레포에 없는 이유는 둘이다. 하나는 크기다(배포 zip 약 47MB · 가변 TTF 약 10MB). main에는 게임에 실리는 최종 서브셋 파일(`game/assets/resources/fonts/UiSans-{500,800}.ttf`)만 두고, 원본은 같은 판을 다시 받을 수 있다. 다른 하나는 대응표였다. 판정이 끝나기 전까지 어느 열이 어느 폰트인지 가려야 했고, 판정이 끝난 지금도 블라인드 판정 기록과 재빌드 원본을 한곳에 보관한다.

| 파일 | 무엇 | 누가 읽나 |
|---|---|---|
| `source/<원본>/` | 원본 폰트와 라이선스 원문(`pretendard-1.3.9/` 5파일 · `notosanskr-b38c5c9/` 2파일). 받는 주소와 SHA-256은 `tools/ui/make_font_subset.py` 머리 주석에 적혀 있다 | 도구가 실행할 때마다 SHA-256을 대조하고, 어긋나면 멈춘다 |
| `probe-map.json` | 블라인드 판정 당시 후보 A · B와 원본 폰트의 대응표(도구가 최초 실행 시 무작위 배정해 저장) | 도구 · AI(판정 완료 뒤 기록 보관) |
| `candidate-report.json` | 후보 여섯 파일의 크기 · SHA-256 · 예약 이름 · 검사 결과. 원본 폰트를 드러내므로 레포의 `tools/ui/font-subset-report.json`과 따로 두었다 | AI(판정 완료 뒤 기록 보관) |
| `font-probe-ab-fulla-20261103t212356465z.png` · `font-probe-ab-fullb-20261103t212924774z.png` | Cocos 폰트 판정 화면(`?lab=font`)에서 후보 A · B 전체 화면을 각각 찍은 캡처(2장) | 사람(2026-11-03 ~ 04 판정 근거) |
| `font-probe-ab-split-20261103t220438676z.png` · `font-probe-ab-split-20261103t220448908z.png` | 최종 빌드(`UiSans` 한 열) 「느린 4G」 시간 초과 회차에서 시간 초과 순간과 10초 뒤에 각각 찍어 대체 글꼴 잔류 여부를 확인한 캡처(2장, 파일명 토큰은 기본값 `ab-split`) | 사람(2026-11-04 느린 4G 검증 근거) |
| `font-verdict-ab-fulla-20261103t212354818z.json` | 전체 화면 후보 A 판정 단계에서 K 키로 저장한 판정 결과 JSON(최종 빌드 용량 · 느린 4G 확인 및 UI 몫 측정 JSON 6건은 `docs/qa/ui-font-probe-results/`에 보관) | 사람 · AI(판정 기록) |

재배포가 금지된 폰트를 쓰게 되면 그 원본도 이 영역에 둔다. 게임에 실리는 최종 파일만 `game/assets/`에 둔다.

## 문서에서 이 폴더를 가리킬 때

마크다운 링크나 그림 삽입으로 걸지 않고 `` `cloud-storage/art/evidence/...` ``처럼 **코드 표기로 경로만 적는다.** 링크 검사(`pnpm wf check-links`)가 git이 추적하는 파일 목록으로 판정하므로, 추적하지 않는 이 폴더를 링크하면 파일이 눈앞에 있어도 깨진 링크로 잡힌다. 드라이브 웹의 주소는 외부 주소라 검사 대상이 아니어서 링크로 걸어도 된다.
