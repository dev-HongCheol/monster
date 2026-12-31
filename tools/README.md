# tools — 제작 · 판정 · 로컬 서빙 도구 안내

> 저장소 안의 `tools/` 하위 도구들이 무엇을 하고, 어떻게 실행하며, 어떤 입출력을 다루는지 정리한 안내 문서다.

---

## 디렉터리 개요

| 디렉터리 | 파일 수 | 역할 | 상세 안내 |
|---|---|---|---|
| `tools/art/` | 6 | 2D 스프라이트 디코딩 · 후처리 · 시트 크롭 순수 모듈, 적 12종 그림 보드, 플레이어 · 적 포위 형상 비교판 | 아래 [`tools/art/`](#toolsart--2d-후처리-모듈과-비교-보드-6파일) |
| `tools/blender/` | 25 | 플레이어 3D 마스터 층별 굽기 · 아틀라스 패킹 · 슬롯 탐침 도구(실행기 · 모듈 · 설정 24개 + `README.md` 1개) | [`blender/README.md`](blender/README.md) |
| `tools/ui/` | 8 | UI 1~2층 정적 비교판 5종, 폰트 서브셋 생성 · 검사 스크립트, 1280×720 iframe 판정 틀 | 아래 [`tools/ui/`](#toolsui--ui-비교판과-폰트-서브셋-도구-8파일) |
| `tools/web/` | 1 | 캐시를 끈 로컬 정적 HTTP 서버(`127.0.0.1` 전용) | 아래 [`tools/web/`](#toolsweb--로컬-무캐시-정적-서버-1파일) |

`tools/blender/`의 설치 조건, 실행 명령, 실패 코드, 파일별 책임, 산출물 경로는 [`blender/README.md`](blender/README.md)에서 관리한다. 여기서는 중복 적지 않는다.

---

## `tools/art/` — 2D 후처리 모듈과 비교 보드 (6파일)

### 순수 TypeScript 모듈 (3파일)

별도 CLI 진입점이 없는 순수 모듈이다. `tests/tools/SpriteMetrics.test.ts`와 외부 후처리 스크립트(`cloud-storage/art/evidence/enemies/2026-10-27-bg-removal/scripts/`)가 불러와 사용한다.

| 파일 | 역할 | 입출력 |
|---|---|---|
| `PngCodec.ts` | PNG 바이트와 8비트 RGBA 이미지(`IRgbaImage`) 사이의 디코딩 · 인코딩을 한곳에 모은다 | 입력: `Uint8Array` PNG 또는 `IRgbaImage` · 출력: `IRgbaImage` 또는 RGBA(6) PNG `Uint8Array` |
| `Postprocess.ts` | 배경 제거가 끝난 이미지의 잡음 알파를 정리(`normalizeAlpha`)하고 지정 캔버스 · 발 밑선에 정렬(`alignToCanvas`)한다 | 입력: `IRgbaImage` + 옵션 · 출력: 정규화 · 정렬된 `IRgbaImage` |
| `SheetCrop.ts` | 생성 시트에서 배경색 거리를 기준으로 인물별 열 구간을 찾아(`panelColumns`) 개별 패널로 자른다(`cropColumns`) | 입력: `IRgbaImage` + 배경색 · 임계값 · 출력: `IColumnRange[]` 및 분할된 `IRgbaImage[]` |

### 적 12종 그림 보드 (2파일)

| 파일 | 역할 | 입출력 · 실행 |
|---|---|---|
| `enemy-board.html` | 적 12종의 크기 · 움직임 · 타격 · 상태 표시를 한 화면에서 비교하는 보드다. 두 JSON을 2초마다 다시 읽어 변경 사항을 반영한다 | 입력: `game/assets/resources/data/enemies.json`, `tools/art/enemy-art.json`, `cloud-storage/art/evidence/enemies/2026-10-27-bg-removal/isnet-despill/` |
| `enemy-art.json` | 적 12종의 그림 파일 참조, 움직임 매개변수, 기준선 · 부위 회전값을 담은 보드용 데이터다 | `enemy-board.html`이 읽는다. 게임 본편 편입 여부는 백로그 `F148`에서 다룬다 |

`enemy-board.html`은 `fetch`로 JSON과 이미지를 읽으므로 `file://`로 열면 동작하지 않는다. 저장소 루트에서 무캐시 로컬 서버를 띄워 브라우저로 연다.

```bash
# Windows
py -3 tools/web/serve_nocache.py . 8091

# macOS
python3 tools/web/serve_nocache.py . 8091
```

서버를 띄운 뒤 브라우저에서 `http://127.0.0.1:8091/tools/art/enemy-board.html`을 연다.

### 포위 형상 · 판정 여백 비교판 (1파일)

| 파일 | 역할 | 입출력 · 실행 |
|---|---|---|
| `surround-compare.html` | 플레이어 피격 판정 형상(이전 `AABB 14×35` vs 현재 원형 `hurtboxRadius=34`, `hurtboxOffsetY=0`, 시각 자식 `y=+10`), 접촉 추격 5종의 외곽 정지(`stopDist = R + r - 2`), 발밑 마법진(`77px × sin 15°`) 노출, `flame_ring` 궤도 사정권, 실제 플레이어 아틀라스(`body_idle`·`topA_idle`·`staff_idle`·`shield_idle` `front_00`)와의 여백 치수선을 나란히 비교하는 정적 HTML 도구다 | 입력: 브라우저 컨트롤 슬라이더 · 토글 (`160×250` PNG data URL 내장, 별도 서버 불필요) · 출력: 실시간 2패널 캔버스 비교 화면. 브라우저에서 `file://`로 바로 연다 |

`surround-compare.html`에 내장된 캐릭터 스프라이트와 수치 기준(`player.json`, `enemies.json`, `main.scene` 시각 자식 `y`)은 `F201a` 확정 시점의 스냅샷이므로, 관련 데이터가 바뀌면 다시 맞춰 갱신한다.

---

## `tools/ui/` — UI 비교판과 폰트 서브셋 도구 (8파일)

### 브라우저 정적 비교판 (5파일)

설치나 빌드 없이 브라우저에서 바로 열어 판정에 쓰는 단일 HTML 파일이다. `text-size-board.html`과 `font-board.html`은 외부 웹폰트(Google Fonts · CDN)를 불러오므로 인터넷 연결이 필요하다.

| 파일 | 단계 | 역할 | 입출력 |
|---|---|---|---|
| `luma-band.html` | UI 1층 L1-3 | 배경 그림이 지정한 휘도 · 채도 띠 안에 드는지 측정하고 초과 · 미달 영역을 겹쳐 표시한다 | 입력: 브라우저에 올린 로컬 이미지 · 출력: 화면 표와 오버레이 |
| `text-size-board.html` | UI 1층 L1-4 | 문자 체계별 최소 글자 크기를 실제 모니터에서 눈으로 판정하는 비교판이다 | 입력: 브라우저 선택값 · 출력: 화면 비교판 |
| `cvd-sim.html` | UI 1층 L1-8 | Machado 2009 행렬(중증도 1.0)로 1형(적색약) · 2형(녹색약) · 3형(청색약) 색각에서 분류색 · 의미색이 구별되는지 확인한다 | 입력: 색상 목록 텍스트 · 출력: 색각별 비교 견본 |
| `font-board.html` | UI 2층 | 본문 후보 3종과 제목 후보 3종을 한 화면에 띄워 1차 후보를 좁히는 비교판이다 | 입력: 브라우저 선택값 · 출력: 화면 비교판(최종 판정은 Cocos `?lab=font`에서 수행) |
| `palette-board.html` | UI 2층 | 레벨업 카드 자리 표시 장면에 의미색 28행을 입히고 대비와 OKLab 색각 거리를 계산한다 | 입력: 색상 선택값 · 출력: 장면 미리보기와 대비 · 거리 표 |

### 폰트 서브셋 스크립트와 보고서 (2파일)

| 파일 | 역할 | 비고 |
|---|---|---|
| `make_font_subset.py` | 원본 폰트에서 게임용 서브셋 TTF를 만들고 8종 자체 검사를 통과한 결과만 내보낸다 | 아래 실행 환경 · 옵션 · 입출력 참조 |
| `font-subset-report.json` | 2026-11-04에 최종 채택한(UTC 2026-11-03 생성) `UiSans-500.ttf` · `UiSans-800.ttf`(합계 873,620바이트, Noto Sans KR 기반)의 원본 SHA-256 · 도구 버전 · 검사 7 결과를 담은 보고서다 | `make_font_subset.py`가 생성한다 |

#### `make_font_subset.py` 실행 환경과 옵션

판정 결과와 동일한 바이트를 재현하려면 아래 버전 조합을 사용한다.

- Python 3.12 (`py`)
- `fonttools` 4.67.0
- `opentype-sanitizer` 9.2.0

스크립트는 실행할 때마다 `cloud-storage/fonts/source/`의 원본 폰트와 라이선스 파일 SHA-256을 코드 상수와 대조하고, 하나라도 어긋나면 즉시 실패로 종료한다.

```bash
# 블라인드 후보 생성 (UiSansA-* · UiSansB-* 6파일)
py tools/ui/make_font_subset.py --src cloud-storage/fonts/source --out game/assets/resources/fonts

# 판정 직후 최종 이름 생성 (후보 파일과 글리프 표 바이트 일치 검사 포함)
py tools/ui/make_font_subset.py --src cloud-storage/fonts/source --out game/assets/resources/fonts --final A --weights 500,800 --name UiSans

# 후보 파일 없이 원본 키로 최종 파일 재빌드 (글자 목록 변경 시, 검사 7 건너뜀)
py tools/ui/make_font_subset.py --src cloud-storage/fonts/source --out game/assets/resources/fonts --rebuild notosanskr --weights 500,800 --name UiSans
```

- **주요 옵션:** `--src`(필수, 원본 폴더), `--out`(필수, TTF 출력 폴더), `--final A|B`(판정 직후 최종 생성), `--rebuild <원본키>`(후보 파일 없이 재빌드), `--weights`(기본 `500,800`), `--name`(기본 `UiSans`), `--digits-only`(숫자 · 기호 전용 서브셋), `--no-bake`(본문 파일에 고정 폭 숫자를 굽지 않음). 기본 경로를 바꿀 때는 `--map`, `--licenses`, `--candidate-report`, `--final-report`를 지정한다.
- **자체 검사 8종:** (1) 숫자 0~9 고정 폭 및 숫자 · 콜론 간 kern 제거, (2) 이름 표 · 파일명의 OFL 예약 이름 부재, (3) 글자 목록 전체의 `cmap` 포함, (4) 이름 칸 0 · 13 · 14 유지, (5) 고유한 ASCII 파일명, (6) `STAT` · `fvar` · `GSUB`/`GPOS`가 가리키는 이름 칸 무결성, (7) `--final` 시 판정 후보 파일과 글리프 관련 표 바이트 일치, (8) OTS 검증 통과(가변 폰트 인스턴스는 겹친 윤곽 플래그 유지 여부도 확인).
- **출력 경로 4곳:**
  1. `game/assets/resources/fonts/` — 생성된 서브셋 `.ttf` 파일
  2. `game/build-templates/web-mobile/licenses/` — `OFL.txt` · `NOTICE.txt` 고지 파일
  3. `tools/ui/font-subset-report.json` — 최종 서브셋 보고서 JSON
  4. `cloud-storage/fonts/` — 블라인드 대응표(`probe-map.json`) 및 후보 보고서(`candidate-report.json`)

### 1280×720 판정 틀 (1파일)

| 파일 | 역할 | 실행 방법 |
|---|---|---|
| `embed-1280x720.html` | 폰트 판정 화면(`?lab=font`)을 배율 왜곡 없이 정확한 1280×720 CSS 픽셀 iframe 안에 띄우는 틀이다 | 웹 빌드 폴더 루트(`index.html` 옆)에 복사한 뒤 `serve_nocache.py`로 띄워 `http://127.0.0.1:8080/embed-1280x720.html?lab=font`를 연다 |

페이지의 쿼리 파라미터는 iframe 안의 빌드에 그대로 전달된다. 다른 로컬 주소를 띄울 때는 `build=<주소>`를 붙이며, 외부 페이지 삽입을 막기 위해 `http` · `https` 프로토콜의 `localhost` · `127.0.0.1` 주소만 허용한다.

---

## `tools/web/` — 로컬 무캐시 정적 서버 (1파일)

| 파일 | 역할 | 실행 방법 |
|---|---|---|
| `serve_nocache.py` | 모든 응답에 `Cache-Control: no-store` 헤더를 붙이는 `127.0.0.1` 전용 로컬 정적 HTTP 서버다. 브라우저가 이전 웹 빌드의 JS를 캐시해 수정본이 보이지 않는 문제를 막는다 | Windows: `py -3 tools/web/serve_nocache.py <폴더> [포트]` · macOS: `python3 tools/web/serve_nocache.py <폴더> [포트]` (포트 생략 시 8080) |

외부 네트워크 노출을 막기 위해 `127.0.0.1`에만 바인딩한다. Cocos 웹 빌드 확인(`game/build/<빌드 폴더>`)과 `tools/art/enemy-board.html` 서빙(`.`)에 사용한다.
