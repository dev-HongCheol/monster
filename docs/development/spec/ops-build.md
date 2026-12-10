# 빌드 산출물과 배포 경로

> 이 게임이 **어떤 형태로 만들어져 어디로 나가는지**의 정본. 출시 준비(로드맵 17주차) 전에 알아야 할 제약을 미리 모은다.

- **최초 작성:** 2026-08-01
- **상태:** v1 경로 확인됨 / v2 경로 선택지만 확인됨(결정 없음)
- **이력:** 2026-12-10 ADR 001 흡수 — Cocos Creator 3.8 LTS 선택 근거, `assets/resources/` 동적 로드 배치 원칙, COCOS 4 비이전 영역을 §1.5로 편입했다 · 2026-12-10 v0.1 실체 싱크 — 로드맵 §2 플랫폼 인용(§1 · §5), 포커스 표 셋째 줄 지칭과 F65 완료 현황(§2.1 · §4), 파일 개수 재측정(§3), L1-2 임베드 결정 현황(§7)을 최신화했다 · 2026-08-01 itch.io에는 `web-mobile` 빌드(§2.1), 파일 개수 한도는 현실적 제약이 아니다(§6.2) · 2026-09-27 층별 아틀라스가 들어온 뒤 재측정과 디버그 빌드의 `DEV` 값(§6.4) · 2026-10-14 Windows 명령줄 빌드(끝 코드 36)와 로컬 확인용 캐시 금지 서버(§6) · 2026-11-04 라이선스 고지 파일은 `build-templates/web-mobile/licenses/`에(§6.5)
- **기각:** COCOS 4 / PinK IDE (2026-05-16 — 문서 · 생태계 미성숙)
- **플랫폼 계획의 정본은 여기가 아니다** — [`../../planning/roadmap.md`](../../planning/roadmap.md) §2다. 이 문서는 그 계획을 실행할 때 마주치는 기술적 사실을 모은다.

---

## 1. 플랫폼 계획

로드맵 §2가 정한 플랫폼 계획은 다음과 같다.

> **플랫폼:** v1 = itch.io 웹, v2 = Steam PC. 모바일은 v1 비목표이되 이후 구현을 고려한다 — 지금 내리는 UI 결정(최소 클릭 크기 · 화면 비율 범위 · 포커스 이동)이 나중의 터치를 막지 않게 적는다(사양서 §10).
> — [`roadmap.md`](../../planning/roadmap.md) §2

v1은 브라우저에서 도는 웹 빌드이고, v2는 Steam으로 파는 PC 빌드다. 아래 §2~§4가 v1, §5가 v2다.

## 1.5 엔진 버전과 `assets/resources/` 배치 원칙

- **엔진 선택 (Cocos Creator 3.8 LTS, 현행 3.8.8):** 공식 문서와 에디터·커뮤니티 생태계가 안정된 3.8 LTS를 사용한다. 엔진 라이선스와 상업 이용 조건은 [`ops-licensing.md`](ops-licensing.md) §2가 소유한다.
- **`assets/resources/` 배치 원칙:** `game/assets/resources/`는 `resources.load()`로 런타임에 동적으로 불러오는 에셋(현재 사용하는 JSON 데이터 · 다국어 카탈로그 · 실험실 동적 로드용 폰트 등)만 두는 예약 경로다. 스프라이트 아트는 이 폴더 아래에 두지 않는다(상세 배치 규칙은 [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §9.1 참조). 씬이나 프리팹에서 직접 참조로만 사용하고 `resources.load()`로 직접 열지 않는 에셋은 빌드 시 번들에 자동 포함되므로 여기에 넣지 않는다. 또한 `resources/` 안의 다른 에셋에 의해서만 의존되고 `resources.load()`로 직접 부르지 않는 에셋도 `resources/` 밖에 둔다. 불필요한 에셋을 `resources/`에 넣으면 `config.json` 크기가 커지고, 빌드 시 미사용 에셋 자동 제거와 JSON 자동 병합 최적화가 방해된다. `resources.load()`에 넘기는 경로는 `resources` 기준 상대 경로로 확장자를 빼고 적는다.
- **COCOS 4 비이전 영역:** 3.8 LTS의 객체지향 컴포넌트 구조(`@ccclass` · `@property`)와 Cocos Creator IDE 워크플로는 ECS · PinK IDE 기반인 COCOS 4로 그대로 이전되지 않는다. 반면 `logic/`의 순수 TypeScript 게임 규칙과 씬 계층 설계 개념은 엔진 버전과 무관하게 이전할 수 있다.

## 2. Cocos 웹 빌드는 정적 폴더다

공식 문서가 배포 방법을 한 문장으로 정리한다 — "빌드 폴더의 내용을 웹 서버에 복사한다"([Publish to Web](https://docs.cocos.com/creator/3.8/manual/en/editor/publish/publish-web.html)). 서버에서 도는 코드가 없다는 뜻이고, 그래서 파일을 그대로 어딘가에 올리기만 하면 동작한다. itch.io의 ZIP 업로드 방식이 성립하는 이유가 이것이다(§3).

### 2.1 어떤 웹 플랫폼을 고르나 — `web-mobile`

Cocos는 웹 빌드를 `web-desktop`과 `web-mobile` 둘로 나눈다. **itch.io에는 `web-mobile`을 쓴다.**

`web-desktop` 템플릿은 페이지에 게임 말고 다른 것을 같이 그린다.

```html
<!-- templates/web-desktop/index.ejs -->
<h1 class="header"><%= projectName %></h1>
<div id="GameDiv" style="width: <%= previewWidth %>px; height: <%= previewHeight %>px;">
  ...
</div>
<p class="footer">Created with <a href="https://www.cocos.com/products">Cocos Creator</a></p>
```

프로젝트 이름을 제목으로 띄우고 아래에 Cocos 링크가 달린 푸터를 붙이며, 게임 영역 크기를 픽셀로 고정한다. itch는 이 페이지를 iframe 안에 통째로 넣으므로 그 제목과 푸터가 게임 위아래에 그대로 보이고, 고정 크기라 iframe 크기가 달라져도 따라가지 않는다. `web-mobile`은 이런 장식 없이 화면을 채우도록 만들어져 있어 임베드에 맞는다.

> 이 선택은 포커스 유실 시 입력 초기화(완료된 백로그 F65)와도 얽힌다. `web-desktop`의 푸터 링크(`<a href>`)는 **캔버스 바깥의 포커스 가능한 요소**다. 그걸 클릭하거나 Tab으로 이동하면 창은 포커스를 유지한 채 캔버스만 잃는다 → §4.

## 3. itch.io 업로드 — 자체 서버가 필요 없다

[itch.io HTML5 문서](https://itch.io/docs/creators/html5)가 명시한다.

> All of your game's assets are hosted by us so you don't need to worry about uploading files anywhere else.

즉 **어딘가에 올려 두고 URL을 알려 주는 방식이 아니다.** itch가 파일을 직접 호스팅하고, 프로젝트 페이지에 그 호스팅 경로를 가리키는 iframe을 박는다.

**절차**

1. 게임 페이지의 "Kind of Game"을 **HTML Game**으로 설정한다.
2. **루트에 `index.html`이 있는 ZIP**을 업로드한다. 파일이 하나뿐인 프로젝트라면 `.html`을 압축 없이 올려도 되지만, Cocos 빌드는 항상 여러 파일이므로 ZIP이다.
3. itch가 압축을 풀어 처리하고 나면 페이지에서 바로 플레이된다. 새 버전은 새 ZIP을 올리고 옛것을 지운다.

**ZIP 제한** — 넘기면 업로드가 거부되므로 에셋이 늘기 전에 알고 있어야 한다.

| 항목 | 한도 |
|------|------|
| 압축 해제 후 파일 **개수** | 1,000개 |
| 압축 해제 후 총 용량 | 500MB |
| 단일 파일 용량 | 200MB |
| 파일명 + 경로 길이 | 240자 |

파일명은 대소문자를 구분하고, 에셋은 상대경로로 참조해야 한다.

> 넷 중 먼저 닿을 만한 것은 용량이 아니라 **개수**다. Cocos는 에셋 번들의 `native/` 아래에 이미지·오디오를 파일 하나씩 떨어뜨리기 때문이다. 다만 실측해 보니 첫 빌드 72개, 플레이어 층별 아틀라스 반영 뒤 재측정 92개라 여유가 크고, 아트 파이프라인이 커져도 닿지 않을 전망이다 → §6.2 · §6.4.

**임베드 옵션**

- **Embed in page** — 뷰포트 크기를 지정해 페이지 안에서 바로 돌린다.
- **Click to launch in fullscreen** — "Launch game"을 누르면 전체 화면으로 펼친다. 크기를 지정하지 않아도 되고, 대신 게임이 임의의 크기에 적응해야 한다.
- **Click to Play** — 기본으로 켜져 있다. 페이지를 열자마자 게임이 브라우저를 무겁게 만들지 않도록 플레이어가 한 번 클릭해야 시작한다.
- **Fullscreen Button** — itch가 오른쪽 아래에 전체화면 버튼을 **겹쳐서** 그려 준다.

## 4. 임베드가 만드는 런타임 조건

> **이 절은 itch 전용 문제를 설명하는 게 아니다.** 아래 포커스 문제는 웹으로 도는 모든 환경에서 발생하며, **Cocos 에디터 프리뷰도 포함**한다(프리뷰가 Chromium이라 같은 `pal/input/web`을 쓴다 — 실제로 F65는 배포가 아니라 인게임 검증(`user-verification`)에서 발견됐다). itch 임베드는 **원인이 아니라 재현 경로를 늘리는 쪽**이다. 네이티브 빌드는 구조가 달라 이 메커니즘이 없다(§5.1).

배포 형태가 코드 동작에 영향을 주는 지점이 하나 있다. 게임이 **iframe 안에서 돌고 주변에 다른 요소가 있다**는 것이다.

itch 프로젝트 페이지에는 댓글창·링크·버튼이 있고, itch가 얹는 전체화면 버튼은 게임 화면 위에 겹쳐 있다. 그리고 Cocos가 내보내는 캔버스는 `tabindex`가 붙어 **독립적으로 포커스를 갖는 요소**다.

```html
<!-- 빌드 템플릿이 내보내는 캔버스 -->
<canvas id="GameCanvas" ... tabindex="99"></canvas>
```

그래서 포커스를 잃는 사건이 두 종류로 갈린다.

| 사용자 행동 | 포커스를 잃는 대상 | 발화하는 이벤트 |
|------------|------------------|----------------|
| itch 페이지의 댓글·링크 클릭(iframe 바깥) | iframe의 창 | `window`의 `blur` |
| itch가 겹쳐 그리는 전체화면 버튼 클릭 | iframe의 창 (그 버튼은 **부모 페이지**에 있다) | `window`의 `blur` |
| iframe 안에서 캔버스 여백 클릭 | 캔버스만 | `game.canvas`의 `blur` |
| 다른 앱으로 전환(Alt+Tab·Cmd+Tab) | 창 | `window`의 `blur` |
| 탭 전환·창 최소화 | 창 + 문서 | `window`의 `blur`, `Game.EVENT_HIDE` |

**이 구분이 중요한 이유**는 Cocos의 웹 키보드 입력이 키 이벤트를 캔버스 엘리먼트에만 걸기 때문이다. 캔버스가 포커스를 잃으면 그 뒤의 `keyup`이 캔버스로 오지 않아, 눌린 키를 상태로 들고 있는 코드는 그 키가 계속 눌려 있다고 믿는다. 창 포커스만 보고 있으면 위 표의 셋째 줄(캔버스만 잃는 경우)을 통째로 놓친다.

그래서 `PlayerController.onLoad`가 `window`의 `blur` · `game.canvas`의 `blur` · `Game.EVENT_HIDE` 세 경로를 모두 구독해, 포커스를 잃거나 창이 숨겨질 때 눌린 키 상태를 통째로 비운다(백로그 **F65**, 2026-08-01 완료). 창 포커스만이 아니라 캔버스 포커스도 함께 봐야 위 표의 셋째 줄이 덮인다.

## 5. v2 Steam — 네이티브 빌드가 내장돼 있다

Cocos Creator 3.8.8은 데스크톱 네이티브를 1급 플랫폼으로 지원한다. 설치본의 빌드 템플릿이 그대로 보여 준다.

```
templates/windows/  CMakeLists.txt · main.cpp · game.rc · resource.h   → 네이티브 실행 파일
templates/mac/      CMakeLists.txt · main.mm · Info.plist · Icon.icns  → Xcode 프로젝트
templates/linux/
```

즉 Steam 배포에 웹 빌드를 Electron 같은 것으로 감쌀 필요가 없다. **Windows 네이티브 빌드 → Steamworks SDK 연동 → SteamPipe 업로드**가 표준 경로다.

**아직 결정된 것은 아니다.** 로드맵이 정한 것은 어느 플랫폼에 내는가까지이고, 거기서 배포 형태는 말하지 않는다.

> **플랫폼:** v1 = itch.io 웹, v2 = Steam PC. 모바일은 v1 비목표이되 이후 구현을 고려한다 — 지금 내리는 UI 결정(최소 클릭 크기 · 화면 비율 범위 · 포커스 이동)이 나중의 터치를 막지 않게 적는다(사양서 §10).
> — [`roadmap.md`](../../planning/roadmap.md) §2

네이티브를 택한다는 기록은 어디에도 없다. 지금 확인된 것은 **선택지가 실재한다**는 사실까지다.

### 5.1 네이티브로 가면 웹 전용 코드가 빠진다

엔진은 플랫폼별로 구현을 갈아끼운다. `cc.config.json`의 web 블록은 이렇게 매핑한다.

```json
"pal/system-info": "pal/system-info/web/system-info.ts",
"pal/input": "pal/input/web/index.ts",
```

네이티브 블록은 같은 자리에 `pal/input/native/index.ts`가 들어간다. 그래서 §4에서 설명한 캔버스 기반 입력 경로는 네이티브 빌드에 **존재하지 않고**, `window`나 `game.canvas` 같은 DOM 객체도 없다.

우리 코드가 DOM API를 부를 때 `sys.isBrowser` 가드와 `game.canvas?.`를 거는 이유가 이것이다. v1에서는 항상 참이라 실행되지 않는 방어처럼 보이지만, v2가 네이티브로 가는 순간 그 가드가 실제로 갈라진다.

네이티브 키보드 입력은 엘리먼트가 아니라 전역 콜백으로 들어온다.

```ts
// pal/input/native/keyboard-input.ts
jsb.onKeyDown = this._handleKeyboardDown;
jsb.onKeyUp = this._handleKeyboardUp;
```

포커스를 가진 엘리먼트라는 개념이 없으므로 §4의 메커니즘(캔버스가 포커스를 잃어 `keyup`이 딴 데로 감)은 네이티브에 존재하지 않는다. **다만 "앱 창이 포커스를 잃은 동안 키를 떼면 OS가 그 `keyup`을 앱에 전달하는가"는 별개 문제이고, 그 답은 C++ 창 관리 코드에 있어 아직 확인하지 않았다.** 네이티브 빌드를 실제로 만드는 시점에 확인할 것. `Game.EVENT_HIDE` 구독이 덮으려는 것이 이 불확실성이다.

## 6. 실측 — 첫 웹 빌드 (2026-08-01)

이 프로젝트의 **첫 빌드**다. 명령줄로 돌렸고 37초 걸렸다.

```bash
"/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator" \
  --project "<repo>/game" --build "platform=web-mobile;debug=false"
```

Windows에서는 실행 파일 경로만 다르고 인자는 같다.

```bash
"C:/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe" \
  --project "<repo>\game" --build "platform=web-mobile;debug=false"
```

산출물은 `game/build/web-mobile/`에 떨어진다(`game/build/`는 `.gitignore` 대상이라 커밋되지 않는다). 두 OS 모두 `--build` 값 끝에 `;outputName=<폴더 이름>`을 붙이면 `game/build/<폴더 이름>/`에 떨어진다. 이미 띄워 둔 빌드를 덮지 않고 옆에 새로 만들 때 쓴다(예: `outputName=web-lab2`).

**성공 여부는 끝 코드가 아니라 빌드 폴더로 확인한다.** Windows 명령줄 빌드는 성공해도 끝 코드가 0이 아니라 36이라, 0만 성공으로 보는 스크립트에 넣으면 성공한 빌드를 실패로 읽는다. macOS의 끝 코드는 아직 재지 않았다. 그래서 어느 OS든 빌드 폴더에 새 `index.html`이 생겼는지로 확인한다.

**로컬에서 열어 보려면 웹 서버가 필요하다.** `index.html`을 `file://`로 열면 스크립트를 불러오지 못해 돌지 않는다. 레포 루트에서 아래 명령으로 빌드 폴더를 띄우고 `http://127.0.0.1:8080/`을 연다(마지막 숫자가 포트, 빼면 8080).

```bash
python3 tools/web/serve_nocache.py game/build/web-mobile 8080   # macOS
py -3 tools/web/serve_nocache.py game/build/web-mobile 8080     # Windows
```

Windows에서 `py -3`를 쓰는 이유는 `python` 명령이 Microsoft Store 설치 안내로 연결된 장비가 있어서다. 파이썬 기본 서버(`python3 -m http.server`)를 쓰지 않는 이유는 Chrome이 이전 빌드의 js를 캐시해, 새로 빌드해도 고친 내용이 화면에 나오지 않기 때문이다. 이 서버는 응답마다 캐시 금지를 붙이고, 이 PC(`127.0.0.1`)에서 오는 접속만 받는다.

### 6.1 실제 구조

```
game/build/web-mobile/
├── index.html          2.0 KB   ← itch가 요구하는 진입점
├── index.js            0.8 KB
├── application.js      3.3 KB   부트스트랩
├── style.css           1.2 KB
├── src/                 76 KB   6개 — 시스템 번들·프로젝트 설정
├── cocos-js/           3.0 MB   8개 — 엔진 청크
└── assets/             1.5 MB  54개 — 에셋 번들 3개
    ├── internal/       244 KB   3개
    ├── main/           1.2 MB  39개
    └── resources/       52 KB  12개
```

`assets/` 아래 확장자 분포는 json 36 · png 15 · js 3이다. 번들마다 `config.json`·`index.js`와 함께 직렬화 에셋이 `import/`에, 원본 이미지가 `native/`에 들어간다.

### 6.2 itch.io 한도 대비

| 항목 | 한도 | 실측 | 여유 |
|------|------|------|------|
| 파일 개수 | 1,000 | **72** | 928개 |
| 총 용량 | 500 MB | **4.6 MB** | 495 MB |
| 단일 파일 | 200 MB | **2.4 MB** (`cocos-js`의 엔진 청크) | 충분 |
| 경로 길이 | 240자 | **68자** | 충분 |

**§3에서 걱정한 파일 개수 한도는 실측 결과 현실적 제약이 아니다.** 스프라이트 하나가 대략 원본 png 한 개와 직렬화 json 한 개를 더하므로 남은 928개는 새 스프라이트 수백 장에 해당한다. 아트 파이프라인(**F60** — 적 12종·마법 이펙트·맵)이 그 규모에 닿지 않고, 나중에 스프라이트 아틀라스로 묶으면(백로그 **G1**의 배칭 조각) 오히려 줄어든다. **그래서 이 건으로 백로그 항목을 만들지 않는다** — 조사 전 세운 가정이 실측으로 기각된 경우다.

용량은 **엔진이 게임보다 크다**(엔진 3.0MB vs 에셋 1.5MB). 최종 아트가 들어오면 역전되겠지만, 500MB 한도까지는 아주 멀다.

### 6.3 배포될 캔버스 확인

생성된 `index.html`이 §4에서 설명한 그 캔버스를 그대로 담고 있다.

```html
<canvas id="GameCanvas" oncontextmenu="event.preventDefault()" tabindex="99"></canvas>
```

`tabindex`가 실제 산출물에 있으므로, 캔버스가 창과 별개로 포커스를 잃는 경로(§4)는 템플릿상의 이야기가 아니라 **배포본의 성질**이다.

### 6.4 재측정 — 플레이어 층별 아틀라스가 들어온 뒤 (2026-09-27)

플레이어가 2D 그림 여섯 장에서 층별 아틀라스(몸 · 상의 A · 상의 B · 지팡이 · 방패, 걷기 · 서기 각각)로 바뀐 뒤 같은 조건(`web-mobile`, `debug=false`)으로 다시 쟀다.

| 항목 | 한도 | 첫 빌드 | 재측정 |
|------|------|---------|--------|
| 파일 개수 | 1,000 | 72 | **92** |
| 총 용량 | 500 MB | 4.6 MB | **9.0 MB** |
| 단일 파일 | 200 MB | 2.4 MB | **2.5 MB** (엔진 청크 — 그다음이 아틀라스 PNG 2.46 MB) |
| 경로 길이 | 240자 | 68자 | **68자** |

늘어난 4.4 MB는 거의 다 아틀라스다. §6.2가 「최종 아트가 들어오면 역전되겠다」고 한 것이 플레이어 한 명으로 이미 일어났다 — 에셋이 엔진(3.0 MB)보다 커졌다. 한도까지는 여전히 멀어서 이것으로 백로그 항목을 만들지 않는다. 다만 옷 한 벌이 걷기 · 서기 두 장의 아틀라스를 더하므로, 옷과 동작이 늘 때 커지는 것은 파일 개수가 아니라 **용량**이다.

`debug=true`로 빌드하면 같은 92개에 12.7 MB가 된다. 엔진 청크가 압축되지 않아 5.7 MB가 되기 때문이다. 이 빌드에서도 `cc/env`의 `DEV`는 거짓이라, `DEV`로 감싼 개발용 입력은 디버그 웹 빌드에도 들어가지 않는다 — 에디터 프리뷰에서만 쓸 수 있다.

### 6.5 라이선스 고지 파일 — `build-templates`에 두면 결과물로 복사된다

고지 의무가 있는 자산의 고지문은 `game/build-templates/web-mobile/licenses/` 폴더에 둔다. 웹 빌드는 `game/build-templates/web-mobile/` 아래 파일을 결과물 폴더에 그대로 복사하므로, 이 폴더의 파일이 빌드마다 결과물의 `licenses/`로 나간다(2026-11-04 최종 빌드에서 확인). 결과물 폴더에 손으로 넣으면 다음 빌드가 폴더를 새로 쓰면서 지운다.

지금은 UI 폰트의 `OFL.txt`(OFL 전문) · `NOTICE.txt`(원본과 바꾼 내용) 둘이다. 무엇을 왜 고지하는지는 [`ops-licensing.md`](ops-licensing.md) §2가 든다.

## 7. 열린 질문

- **v2를 네이티브로 갈 것인가.** 선택지는 확인됐고 결정은 없다(§5). 네이티브를 택하면 C++ 툴체인·Steamworks 연동이 따라오고, 웹 빌드를 데스크톱 앱으로 감싸는 길을 택하면 그 반대다. v2 착수 시점에 정한다.
- **임베드 방식(페이지 내 고정 크기 vs 전체화면 실행).** UI 1층 L1-2 결정([`design-roadmap.md`](../../planning/design-roadmap.md) §3.2)에서 방향은 **페이지 내 1280×720 고정 + 전체화면 버튼**으로 잡혔다. 다만 `UICanvas` 정렬을 이 정책에 맞추는 후속 작업(백로그 **F9**)과 실제 itch 임베드에서 720 높이가 안정적으로 확보되는지 확인하는 절차가 남아 있어, 실제 itch 임베드 확인을 마친 뒤 이 항목을 닫는다.
