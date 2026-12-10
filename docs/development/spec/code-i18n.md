# 다국어(i18n) 시스템 기술 가이드 (Deep Dive)

> 화면 글자를 어떻게 번역하고, 새 글자는 어느 방식으로 만드나

- **최초 작성:** 2026-06-11
- **상태:** CONFIRMED
- **이력:** 2026-12-10 — ADR 005 흡수: 자체 경량 `t()` 방식 채택 근거와 카탈로그 스키마 · 폴백 체인 런타임 계약을 §0으로 편입하고 기각 후보를 머리말에 기록했다 · 2026-12-10 — v0.1 실체 싱크: `I18n` · `LocalizedLabel` 라이프사이클(§1 · §2.1 · §5 · §6), 키 정합 가드의 `CARD_LABEL_OPTIONS` 도메인(§7.2 · §7.3), 씬별 집계(§8.3)를 현행 코드에 맞췄다 · 2026-08-13 — `spec/`으로 이전(`i18n-guide.md` → `code-i18n.md`). 두 방식 중 무엇을 고르는지를 답하는 §8을 신설하고, §1~§6의 문체를 나머지 문서와 맞췄다
- **기각:** Cocos 네이티브 L10N (2026-06-02 — 가상 모듈 · 재시작 유발 · 리뷰 곤란) · 외부 i18n 라이브러리(i18next 등, 2026-06-02 — 어댑터 · 의존성 과다)

---

다국어 처리가 Cocos Creator의 라이프사이클과 어떻게 맞물려 도는지를 적는다.

---

## 0. 방식 선택 — 자체 경량 `t()`

외부 의존성 없는 **자체 경량 `t()` 방식**을 사용한다. 평문 JSON 카탈로그(`game/assets/resources/i18n/<lang>.json`) + 순수 로직(`logic/I18nLogic.ts`) + 싱글톤 매니저(`systems/I18n.ts`) + UI 래퍼(`ui/LocalizedLabel.ts`) 구조다.

- **채택 근거:** 카탈로그가 평문 JSON이라 git diff와 텍스트 리뷰가 가능하고, `logic/I18nLogic.ts`가 `cc`에 의존하지 않아 Vitest로 조회 · 치환 · 폴백을 자동 검증할 수 있다. 또한 게임 재시작 없이 런타임 언어 전환이 가능하며, 에디터 가상 모듈이나 외부 라이브러리 어댑터에 묶이지 않는다.
- **카탈로그 스키마:** 소스 언어(`ko.json`)는 키마다 `{ message, desc?, params? }` 객체를, 대상 언어(`en.json` 등)는 평문 문자열 `{ key: message }`을 사용한다. 런타임 `I18nLogic`은 키마다 객체와 문자열을 모두 처리하며 `desc`(번역 맥락 노트)와 `params`는 런타임에 무시한다.
- **폴백 계약:** 조회 순서는 **활성 언어 → `ko` → 키 자체**다. 대상 언어의 빈 문자열은 미번역으로 보고 `ko`로 내리며, 치환 인자가 빠진 `{param}` 토큰은 지우지 않고 그대로 노출해 개발 중 누락을 드러낸다. 카탈로그 로드 실패나 지연 시에도 `t()`는 키 폴백으로 크래시 없이 동작한다.
- **코드 · 데이터 작성 규율:** `logic/` 표시 문자열 금지, 데이터 파일의 언어 중립 구조, `ko.json`의 `desc` 작성 의무는 [`code-conventions.md`](code-conventions.md) 다국어 절이 소유한다.

---

## 1. 초기화 프로세스 (Systems/Managers)

시스템의 기점인 `I18n.ts`는 `@executionOrder(-1)`이 붙은 싱글톤 매니저로서 데이터 로드와 배포를 총괄한다.

| 라이프사이클 | 동작 내용 | 비고 |
| :--- | :--- | :--- |
| **`onLoad()`** | `I18n.instance`를 할당해 정적 접근을 열고, 즉시 `_loadAll()`로 `ko` · `en` JSON 비동기 로드를 시작한다(`start()` 없음). | `@executionOrder(-1)` 최우선 실행 |
| **로드 완료 콜백** | 로드가 끝나면 `I18nLogic`에 카탈로그를 넣고 `_isReady = true` → `_refreshAll()`(명부 라벨 일괄 갱신) → `_onReadyCallbacks` 순회 실행 순으로 처리한다. | 데이터 준비 완료 |
| **`onDestroy()`** | 대기 중인 `_onReadyCallbacks`와 `_registry`를 비우고 `I18n.instance`를 해제한다. | 씬 전환 시 죽은 노드 참조 방지 |

---

## 2. UI 컴포넌트 라이프사이클 연동 (`LocalizedLabel.ts`)

씬의 각 라벨은 자기 상태에 따라 매니저와 주고받으며 텍스트를 유지한다.

### 2.1. 라이프사이클 상세
1. **`onEnable()` (핵심)**
   - 같은 노드의 `Label` 컴포넌트를 찾아 `_label`에 캐싱한다(없으면 경고를 남기고 반환한다).
   - `I18n.instance?.register(this)`로 매니저 명부에 등록하고 곧바로 `this.refresh()`를 호출한다.
   - `onReady` 콜백 큐에는 따로 등록하지 않는다. 카탈로그가 이미 준비됐으면 즉시 번역 문구가 들어가고, 아직 로드 중이면 일단 키 문자열이 들어간 뒤 로드 완료 시 `I18n._refreshAll()`이 명부를 순회해 일괄 갱신한다.
2. **`onDisable()`**
   - `I18n.instance?.unregister(this)`로 매니저 명부에서 해제한다.
   - 화면에서 사라진 노드를 갱신 대상에서 빼서 헛된 연산과 에러를 막는다(`onLoad()`와 `onDestroy()`는 따로 두지 않는다).

---

## 3. 런타임 언어 전환 (Runtime Language Switch)

게임을 재시작하지 않고 언어를 바꿀 때의 내부 순서다.

1. **API 호출:** `I18n.instance.setLanguage('en')`을 부른다.
2. **사전 교체:** 매니저 내부의 `I18nLogic` 사전을 영어 데이터로 갈아 끼운다.
3. **명부 순회:** 매니저가 `onEnable` 상태로 등록된 모든 `LocalizedLabel`을 훑는다.
4. **동적 갱신:** 각 라벨의 `refresh()`를 불러 `label.string`을 새 언어로 즉시 바꾼다.

---

## 4. 아키텍처 원칙: Logic과 UI의 철저한 분리

- **Pure Logic (`logic/I18nLogic.ts`)**
  - Cocos 엔진(`cc`)을 import하지 않는다.
  - 문자열 매칭, `{param}` 치환, 폴백(ko → 키)만 맡는다.
  - 그래서 vitest가 엔진 없이 빠르게 돌릴 수 있다.
- **Cocos Wrapper (`systems/I18n.ts`)**
  - 리소스 로드, 싱글톤 관리, UI 컴포넌트 명부(Registry) 관리를 맡는다.

---

## 5. 레이스 컨디션 (Race Condition) 방어

씬 로딩은 끝났는데 파일 로딩이 늦어 번역 데이터가 아직 도착하지 않는 경우가 있다. 이 경합은 사용처에 따라 두 경로로 막는다. 정적 씬 라벨(`LocalizedLabel`)은 `onEnable()`에서 명부에 등록한 뒤 즉시 `refresh()`를 실행하고, 카탈로그 로드가 끝나면 `I18n._refreshAll()`이 명부의 모든 라벨을 한 번에 다시 갱신한다. `ResultController`처럼 코드에서 직접 `t()`를 호출하는 컨트롤러는 `I18n.instance?.onReady(cb)`에 재렌더 콜백을 등록해, 카탈로그가 준비되는 즉시 화면 문자열을 다시 채운다.

---

## 6. 요약 다이어그램

```mermaid
sequenceDiagram
    participant JSON as ko.json/en.json
    participant Mgr as I18n Manager
    participant Logic as I18n Logic
    participant UI as LocalizedLabel
    participant Ctrl as 코드 컨트롤러

    Note over Mgr, JSON: [게임 시작 시 onLoad]
    Mgr->>JSON: resources.load (비동기)
    JSON-->>Mgr: 로드 완료
    Mgr->>Logic: setCatalog()로 카탈로그 설정
    Mgr->>Mgr: _isReady = true
    Mgr->>UI: _refreshAll()로 명부 라벨 일괄 갱신
    Mgr->>Ctrl: _onReadyCallbacks 순회 실행

    Note over UI, Mgr: [라벨 노드가 켜질 때 onEnable]
    UI->>Mgr: register(this) 명부 등록
    UI->>Mgr: 즉시 refresh()로 t(key) 요청
    Mgr->>Logic: t(key) 위임
    Logic-->>Mgr: 번역 문자열 반환 (미준비 시 키 폴백)
    Mgr-->>UI: 문자열 반환
    UI->>UI: Label.string 갱신

    Note over Ctrl, Mgr: [코드 구동 화면 초기화]
    Ctrl->>Mgr: I18n.onReady(render) 등록

    Note over Mgr: [언어 변경 시 setLanguage]
    Mgr->>Logic: 활성 사전 교체
    Mgr->>UI: _refreshAll()로 명부 내 모든 UI에 refresh() 실행
    UI->>UI: 화면 즉시 변경
```

---

## 7. 키 정합 가드 (CI)

§1~§6은 카탈로그가 **이미 정합인 상태**에서 번역이 어떻게 흐르는지를 다룬다. 하지만 카탈로그(`ko.json`/`en.json`)와 그 키를 실제로 쓰는 코드·데이터는 서로 다른 파일이라 시간이 지나며 어긋난다 — AI가 여러 세션에 걸쳐 마법·카드를 추가하며 키를 깜빡하거나, ko만 고치고 사용처를 놓치면 화면에 `menu.ply` 같은 **생키 문자열**이 그대로 노출된다. 이를 사람이 매번 눈으로 잡을 수는 없으므로, vitest 영구 게이트로 **CI에서 자동 차단**한다. 순수 로직은 `tests/helpers/I18nKeyGuard.ts`의 `findCatalogIssues`이고, 파일을 읽고 소스를 스캔하는 부분은 `tests/logic/I18nKeyGuard.test.ts`가 맡는다. (이 가드는 게임 런타임에서 한 줄도 돌지 않는 테스트 전용 헬퍼라, `feat/ts-toolchain`에서 `game/assets/scripts/logic/`을 떠나 `tests/helpers/`로 옮겼다.)

### 7.1. 잡는 이슈 4종

`findCatalogIssues`는 "코드·데이터가 기대하는 키 집합(expected)"과 "카탈로그에 실제로 있는 키"를 비교해 다음 네 가지를 산출한다. 이슈가 0건이면 정합이고, 한 건이라도 나오면 테스트가 실패(RED)한다.

| 종류 | 정의 | 증상 |
|------|------|------|
| **missing** | expected에 있으나 ko에 없음 | 플레이어에게 생키 노출 (최우선) |
| **orphan** | ko에 있으나 expected에 없음 | 죽은 키 / 오타 (씬 접두사는 제외) |
| **enOrphan** | en에만 있고 ko에 없음 | en 오타 (ko 폴백도 못 함) |
| **paramMismatch** | 공통 키에서 en이 ko에 없는 `{token}`을 씀 | 치환 누락 |

`paramMismatch`의 메시지·토큰 추출은 런타임 `I18nLogic`과 **같은 규칙**을 쓴다 — 엔트리가 객체면 `.message`, 문자열이면 그대로, 빈 문자열은 미번역으로 보고 미스 처리한다. 토큰 정규식도 `/\{(\w+)\}/g`로 동일하다. 가드가 런타임과 다른 규칙을 쓰면 게이트가 통과해도 실제로는 깨질 수 있어 일부러 맞췄다.

### 7.2. expected는 어디서 오나 — 정적 리터럴 + 동적 패밀리

가드가 "코드·데이터가 기대하는 키"를 알아야 하는데, 출처가 두 가지다.

- **정적 리터럴 키** — `.ts` 소스에 문자열 그대로 박힌 키. 테스트가 `game/assets/scripts/**/*.ts`를 스캔해 번역 함수 호출 인자(`t('hud.hp')`)와 `nameKey`/`descKey` 속성의 리터럴을 모은다. 이렇게 모은 값이 `usedLiterals`로 들어간다.
- **동적 패밀리 키** — 데이터에서 template literal로 조립되는 키. `buildFamilyKeys`가 도메인(데이터·enum)으로부터 전체를 만든다: `spell.<id>.name`(spells.json), `card.<id>.{name,desc}`(cards.json), `category.<cat>`(`SpellCategory`), `upgrade.<opt>`(`CARD_LABEL_OPTIONS` — `damage` · `cooldown` · `projectile_count` · `range` · `duration` 5종).

> **새 동적 패밀리를 도입하면** `buildFamilyKeys`에 도메인 한 줄을 추가해야 가드가 정합을 본다(예: 적 이름 키). `card.<id>`는 카드가 name·desc 키를 **둘 다** 갖는다는 전제라, 이름만 있는 카드가 생기면 desc가 missing으로 잡힌다.

### 7.3. 오탐을 막는 두 가지 장치

소스 스캔과 도메인 한정이 없으면 게이트가 i18n과 무관한 것까지 잡아 신뢰를 잃는다. 그래서 두 가지를 둔다.

- **씬 라벨 접두사 허용 목록** — `menu.`·`result.`·`gameover.` 키는 `.scene`에 박혀 있고 `.ts`에는 없다. 그대로 두면 orphan으로 오탐되므로 `sceneKeyPrefixes`로 시작하는 키는 orphan 검사에서 제외한다.
- **소스 스캔의 어휘 견고화** — 호출 정규식을 영숫자 경계로 앵커해(`/(?<![A-Za-z0-9])_?t\(['"]([^'"]+)/g`) 번역 함수와 `_t` 래퍼만 잡고 `emit`/`assert`/`getComponent` 같은 `t`로 끝나는 식별자는 배제한다. 또 스캔 전에 주석·JSDoc을 제거해(`stripComments`) 주석 속 `t('x')`가 가짜 사용 리터럴이 되는 것을 막는다. `upgrade.<opt>` 도메인은 `EnhancementLogic.ts`의 `CARD_LABEL_OPTIONS`(5종)를 기준으로 삼아 카드 라벨에 쓰는 강화 옵션 키를 빠짐없이 검사한다.

---

## 8. 새 글자를 만들 때 무엇을 고르나

여기까지가 두 장치의 **작동 방식**이라면, 이 절은 **선택**을 정한다. 화면 글자를 새로 만들 때 씬 노드에 `LocalizedLabel`을 붙일지, 컨트롤러에서 `t()`를 부를지의 기준이다.

### 8.1. 먼저 씬을 보고, 그다음 문자열을 본다

**`main.scene`은 전부 코드 구동이다.** 값이 안 섞이는 고정 문자열이라도 `LocalizedLabel`을 붙이지 않는다(2026-07-06 사용자 결정 — 그 씬의 나머지가 이미 코드 구동이라 한 화면 안에서 방식이 갈리지 않게 맞췄다). 아래 표는 **나머지 씬**에 적용한다.

| 그 라벨의 문자열은 | 방식 |
|---|---|
| 씬에 고정돼 있고 언어만 바뀐다 (버튼 이름, 화면 제목) | 씬 노드에 **`LocalizedLabel`** + `key` 프로퍼티 |
| 런타임 값이 섞인다 (수치·진행도·조합) | 컨트롤러에서 **`t(key, params)`** |
| 조건에 따라 다른 키가 된다 (승리/패배, 분류명) | 컨트롤러에서 **`t()`** — 키를 코드가 고른다 |

문자열 축을 가르는 이유는 갱신 주체다. `LocalizedLabel`은 언어가 바뀔 때 매니저가 명부를 돌며 스스로 갱신하므로 컨트롤러가 그 라벨을 몰라도 된다. 반대로 값이 섞이는 라벨은 값이 바뀔 때마다 어차피 컨트롤러가 문자열을 다시 만들어야 하고, 그때 `t()`를 함께 부르는 것이 자연스럽다. 여기에 `LocalizedLabel`을 붙이면 매니저가 넣은 번역문을 컨트롤러가 곧바로 덮어써서, 붙인 컴포넌트가 아무 일도 하지 않는 채로 남는다.

**씬 축이 문자열 축보다 먼저인 이유**는 `main.scene`이 게임 화면이라 대부분의 라벨에 값이 섞이기 때문이다. 그 씬에서 문자열 축만 보면 일시정지 버튼 몇 개만 `LocalizedLabel`이 되어 한 화면이 두 방식으로 갈리는데, 그러면 다음 사람이 어느 쪽을 따를지 매번 다시 판단하게 된다.

### 8.2. 한 라벨에 둘을 겹치지 않는다

**이것이 이 절이 생긴 이유다.** 지금 `main.scene`의 일시정지 패널이 정확히 그 상태다.

| 노드 | 씬의 `LocalizedLabel` 키 | `PauseController`가 넣는 것 |
|---|---|---|
| `PausePanel/Title` | `pause.title` | `_t('pause.title')` |
| `PausePanel/ResumeButton/ResumeButtonLabel` | `pause.resume` | `_t('pause.resume')` |
| `PausePanel/RestartButton/RestartButtonLabel` | `pause.restart` | `_t('pause.restart')` |
| `PausePanel/MenuButton/MenuButtonLabel` | `pause.menu` | `_t('pause.menu')` |

같은 노드의 같은 키를 두 장치가 각각 쓰고 있다. 겹치면 두 가지가 잘못된다. 화면에 무엇이 뜨는지가 **어느 쪽이 나중에 도느냐**에 달리는데 그 순서는 매니저 준비 시점과 패널이 켜지는 시점에 좌우되어 코드만 봐서는 알 수 없고, 키를 고칠 때 한쪽만 고쳐도 나머지 한쪽이 화면을 맞게 채워 주므로 **틀린 것을 알아채지 못한다.**

이 상태는 일시정지 메뉴 슬라이스에서 `LocalizedLabel`을 붙였다가 코드 구동으로 되돌리는 리워크가 났을 때, 컴포넌트만 씬에 남아 생겼다. §8.1이 `main.scene`을 코드 구동으로 못박았으므로 **떼는 쪽은 씬의 `LocalizedLabel` 넷**이고, 씬 편집이라 백로그 **F79**가 든다.

### 8.3. 지금 무엇이 어느 방식인가

| 씬 | `LocalizedLabel` | 코드 `t()` |
|---|---|---|
| `menu.scene` | 2 — 제목, 시작 버튼 | 없음 |
| `result.scene` | 2 — 다시하기·메뉴 버튼 | `ResultController` — 승리/패배 웨이브 헤더, 생존 시간 · 레벨 · 처치 수, 패시브 3종, 동적 `SpellRow`(마법 이름 · 강화 옵션) |
| `main.scene` | 4 — 일시정지 패널 (**잔재**, §8.2) | `HudController` 4 · `PauseController` 4 · `CardSelectPanel`(레벨업 카드 이름 · 설명 · 중첩 키 선해석) |

`result.scene`이 규칙이 뜻하는 모습이다. 값이 안 섞이는 버튼 둘은 `LocalizedLabel`이 맡고, 수치나 조건이 섞이는 헤더 · 통계 · 동적 마법 행 · 패시브는 컨트롤러가 맡는다. 두 장치가 같은 화면에 있어도 **맡는 라벨이 겹치지 않는다.**

> 씬에 무엇이 붙었는지는 클래스 이름으로 셀 수 없다. `.scene`은 컴포넌트를 압축 UUID로 저장하므로 `LocalizedLabel`을 grep하면 0건이 나오고, `.ts.meta`의 원본 UUID 전문으로 찾아도 0건이다. `uuid` 앞 5자(`ab34b`)로 `__type__` 값을 맞춰야 잡힌다.
