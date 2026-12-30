# 분류색 3종 Cocos 가산 이펙트 비교판 확장 및 최종 판정 계획 (`F141`)

- **작성일:** 2026-12-29
- **브랜치:** `feat/f141-category-color-lab`
- **상태:** 계획 검토 대기
- **정본:** [`art-direction.md`](../../design/spec/art-direction.md) §3.1 · §4.2, [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §7.2, [`design-roadmap.md`](../../planning/design-roadmap.md) §3.3 L2-3 · §4.1 · §9 — 사용자 인게임 판정 완료 후 확정된 분류색 3종(화염·얼음·번개)과 가산 이펙트 판정 완료 상태를 반영한다(본편 코드 반영은 후속 `F146`이 맡는다). 실험실 색 비교 규약의 정본은 `game/assets/scripts/logic/lab/VfxColorLabLogic.ts` JSDoc이다.
- **관련 백로그:** [`backlog.md`](../backlog.md) `F141`(이 슬라이스에서 가산 이펙트 최종 판정 완료), [`backlog-implement.md`](../backlog-implement.md) `F146`(확정 색의 본편 `SpellVisual.ts`·`Theme.ts` 반영 후속)

---

## 0. 백로그 확인과 설계 방식 판단

- **활성 대기열([`next-up.md`](../next-up.md)):** `§0`의 `F186b2`(`spells.json` 16종 개편 · `EnhancementLogic` 제거)와 `§1`의 `F186`·`F187`·`F118`은 메인 저장소 코드 트랙이 단독 소유한다. 이 워크트리 슬라이스는 `next-up.md`와 본편 전투·UI 파일(`SpellCaster.ts`, `SpellVisual.ts`, `Theme.ts`, `spells.json`)을 수정하지 않는다.
- **보관 백로그([`backlog.md`](../backlog.md) `F141`):** 2026-10-14 이펙트 비교판에서 임시 색 3종(화염 `#ff6a2a`, 얼음 `#7fd6ff`, 번개 `#ffe14d`)이 어색하다는 판정이 나와 재선정 항목이 열렸다. UI 2층(2026-10-29, `tools/ui/palette-board.html`)에서 색각 0.22와 패널 대비 3:1을 만족하는 후보 가(화염 `#e34716` · 얼음 `#66bbe3` · 번개 `#f4ea68` · support `#5460ba`)로 1차 좁혔으며, 남은 일은 **실제 Cocos 가산 블렌딩 이펙트 위 최종 판정**이다. support는 적에게 날아가지 않고 마법마다 모양과 색이 다른 오라로 보이므로 이펙트 판정은 화염·얼음·번개 세 분류만 다룬다.
- **설계 방식(자율 판단):** **내장 설계 점검 직행(외부 설계 스킬 미호출).** 기존 인게임 실험실(`LabRuntime` · `VfxRecipeLogic` · `VfxCompareBoard` · `VfxLab` · `LabVfxSink`)의 구조와 경계가 이미 검증되어 있고, 본편 게임플레이·씬·프리팹을 건드리지 않은 채 실험실 전용 모듈에만 색 비교와 바닥 전환 기능을 덧붙이는 소형 슬라이스이기 때문이다.

---

## 1. 문제, 성공 기준, 범위 밖과 대안 비교

### 1.1 문제

HTML 2D 원과 CSS `plus-lighter`만으로 분류색 가산 겹침을 판정하면 실제 Cocos Creator 3.8.8 WebGL `ParticleSystem2D`·`Sprite` 가산 블렌딩(`SRC_ALPHA`, `ONE`)의 밝기 누적과 텍스처 감쇠 체감이 어긋난다. 실제 엔진에서 바로 판정하려고 기존 인게임 비교판(`?lab=compare`)을 점검한 결과 네 가지 부족한 점이 드러났다.

1. **옛 기각 색 고정:** `VfxRecipeLogic.ts`의 `CLASS_COLORS`가 2026-10-14에 기각된 임시 색(`#ff6a2a` · `#7fd6ff` · `#ffe14d`)만 순환해 UI 2층 후보와 현행 코드 색을 볼 수 없다.
2. **동시 비교 불가:** 기존 비교판 행은 레시피 후보(`ga1` · `ga2` · `ga3` · `현재`) 단위라서, 같은 대표 레시피(`ga1` · `na1` · `ma2` · `da3` · `ra1`) 위에서 여러 분류색 후보를 한 화면에 세로로 나란히 비교할 수 없다.
3. **밤 바닥 띠 부재:** 칸의 왼쪽 절반이 씬 카메라의 순검정(`#000000`) 그대로라서, 디자인 로드맵 L1-3 밤 바닥 띠(`#18223a` 중앙값 네이비 · `#404f6c` 상한 네이비 · `#505050` 띠 상한 회색) 위에서 가산 이펙트가 어떻게 섞이는지 확인할 수 없다.
4. **출력·실전 발사체 색 누락:** `VfxLab._panelText()`(`J` 키)가 `C` 키로 바꾼 색을 출력에 반영하지 않고, `LabVfxSink.projectile()`이 가운데 실전 `ra` 발사체 스프라이트에 레시피 색(`r.color`)을 덮어쓰지 않아 `spellCategoryColor('ice')`(`#5abeff`)가 남는다.

### 1.2 성공 기준

1. `?lab=compare&method=<ga|na|da|ra|ma>&color=<fire|ice|lightning>` 주소 또는 실행 중 `K` 키 전환으로, 선택한 방식의 대표 레시피 1종 위에 해당 분류의 색 후보 4종(URL `hex=` 지정 시 5종)을 한 화면에 세로로 나란히 띄워 실제 Cocos WebGL 가산·알파 블렌딩으로 비교할 수 있다.
2. 각 칸의 왼쪽 절반 바닥 색을 `B` 키(또는 URL `floor=`)로 L1-3 밤 바닥 띠 4단계(`#18223a` → `#404f6c` → `#505050` → `#000000`) 사이에서 즉시 전환할 수 있고, 오른쪽 절반 밝은 바닥 조각(`#c8c8c8`)과 함께 어두운 바닥·밝은 바닥 가독성을 동시에 본다.
3. `Tab`/`Shift+Tab`으로 색 후보 행을 옮기면 가운데 실전 전투(`LabVfxSink`) 이펙트도 해당 색으로 즉시 바뀌고(`ra` 발사체 몸체 포함), `J` 키로 선택한 후보·hex·바닥·다음 비교 URL을 복사하며, `P` 키로 판정 화면 PNG를 저장한다.
4. 기존 `?lab=compare&method=ga` 레시피 비교, `?lab=measure`, `?lab=font`, 그리고 파라미터가 없는 본편 게임 동작과 기존 테스트 전체가 회귀 없이 유지된다.
5. 사용자가 Cocos 3.8.8 웹 빌드에서 화염·얼음·번개 3종의 최종 색을 판정한 뒤, 그 확정 값을 `art-direction.md` · `art-asset-spec.md` · `design-roadmap.md` · `backlog.md`에 반영한다.

### 1.3 범위 밖 (비목표)

- `game/assets/scripts/logic/spell/SpellVisual.ts` 및 `game/assets/scripts/ui/Theme.ts` 본편 토큰 반영 — 후속 `F146` 소관이다.
- `support` 분류색의 가산 이펙트 판정 — support는 오라 형태라 슬롯·카드 표식 용도로만 쓰며, 2층 `palette-board.html`의 `#5460ba`(후보 가)가 L1-8 기준을 이미 통과한다.
- 씬(`.scene`)·프리팹(`.prefab`)·아트 PNG 텍스처 수정 — 실험실 노드는 기존처럼 모두 런타임 코드로만 생성한다.
- 실제 AI 이펙트 텍스처 제작 및 본편 프리팹 3종(`ExplosionVfx` · `NovaVfx` · `OrbVfx`) 교체 — 마법 이펙트 생산 슬라이스(`F60` 4단계 · `F191`) 소관이다.
- `docs/development/next-up.md` 편집 — 메인 저장소 코드 트랙 단일 소유 규칙을 유지한다.

### 1.4 대안 비교

| 대안 | 내용 | 장점 | 단점 · 기각 사유 |
|---|---|---|---|
| **안 A (기각):** HTML 비교판 유지 | 독립 HTML에 Canvas 2D 가산 원 배치 | 빌드 없이 브라우저로 즉시 열림 | Cocos WebGL `ParticleSystem2D` 감쇠·알갱이 분포·알파 서리 띠와 체감이 달라 신뢰할 수 없음(PR #181 종료 사유) |
| **안 B (기각):** `CLASS_COLORS` 값만 교체 | 기존 `C` 키 순환 배열 3색만 후보 가로 교체 | 수정량 최소 | 후보 가·후보 나·미세 변형·현행 코드·기각 기준선을 동시에 나란히 비교할 수 없고 밤 바닥 띠도 재현되지 않음 |
| **안 C (채택):** 기존 `?lab=compare`에 색 후보 비교 모드 + 밤 바닥 전환 추가 | `VfxColorLabLogic.ts` 신설 + `VfxCompareBoard`·`VfxLab`·`LabVfxSink` 경량 확장 | 실제 Cocos WebGL 엔진에서 4~5후보를 1×·4×·10× 겹침과 밤 바닥 띠 위로 동시 비교 가능, 본편 무영향 | 신규 순수 로직 `.ts` 1개의 `.meta`를 사용자 검증 시 Cocos 에디터·빌드로 생성해 커밋해야 함(기존 `F145`와 동일 절차) |

---

## 2. 색 후보 세트와 수학적 사전 검증 (L1-8)

UI 2층(`tools/ui/palette-board.html`, 2026-10-29)에서 좁힌 후보 가·나와 현행 코드(`SpellVisual.ts`), 2026-10-14 기각 기준선 외에, Cocos 가산 10× 겹침에서 발생할 수 있는 주황 치우침(화염)과 눈부심(번개)을 현장에서 바로 비교할 수 있도록 L1-8 기준을 통과하는 미세 변형 후보 2개(`#d63318`, `#eecd32`)를 포함했다.

| 분류 | 후보 1 (기본) | 후보 2 (대안 · 미세 변형) | 후보 3 (현행 코드) | 후보 4 (기각 기준선) |
|---|---|---|---|---|
| **화염 (`fire`)** | `#e34716` 후보 가(UI 2층) | `#d63318` 화염 진붉음(가산 주황 억제) | `#ff5a32` 지금 코드 | `#ff6a2a` 기존 실험실(너무 주황) |
| **얼음 (`ice`)** | `#66bbe3` 후보 가(UI 2층) | `#2ebff7` 후보 나(선명 시안) | `#5abeff` 지금 코드 | `#7fd6ff` 기존 실험실(너무 밝고 순함) |
| **번개 (`lightning`)** | `#f4ea68` 후보 가(UI 2층) | `#eecd32` 번개 눈부심 완화(휘도 78%) | `#ffe63c` 지금 코드 | `#ffe14d` 기존 실험실(겹침 눈부심) |

2026-12-29 Machado 2009 색각 행렬(정상 · 1형 · 2형 · 3형)과 OKLab 거리·WCAG 패널 대비(`#161d2e` 기준) 계산 결과, 후보 1·2의 실사용 3개 얼음×support 조합(후보 가 짝 `#66bbe3`+`#5460ba` 최소 `0.2383`, 후보 나 짝 `#2ebff7`+`#146db7` 최소 `0.2319`, support 후보 가 고정 교차 `#2ebff7`+`#5460ba` 최소 `0.2356`)은 모두 분류 간 최소 OKLab 거리 `≥ 0.22`와 패널 위 대비 `3.01~13.46`(기준 `≥ 3.0`)을 통과한다. 반면 교차 조합 `#66bbe3`+`#146db7`은 3형 색각에서 `0.2086`으로 기준(`0.22`)에 미달하므로 제외한다. 자동 테스트(`VfxColorLab.test.ts`)에서 통과 조합 3종을 단언으로 고정한다.

---

## 3. 구현 사양

> Cocos Creator 3.8 공식 매뉴얼(`/websites/cocos_creator_manual_en/3.8`)에서 `ParticleSystem2D`(`startColor`·`endColor`), `Sprite.color`, `Camera.clearColor` 동작을 사전 확인했다. `VfxFactory`의 가산 블렌딩 내부 필드 설정(`_srcBlendFactor`·`_dstBlendFactor`)과 `StatusVfxOverlay`의 `Node.destroyAllChildren()` 패턴은 기존 코드베이스에서 이미 검증된 방식을 그대로 따른다.

### 3.1 `game/assets/scripts/logic/lab/VfxColorLabLogic.ts` (신규, 약 150줄, `cc` import 없음)

> **쉬운 풀이:** 분류별 색 후보 목록과 밤 바닥 띠 4단계 색을 한곳에 정의하고, 같은 마법 이펙트 레시피에 색 후보 4~5개를 입힌 비교 행과 `J` 키 판정 기록 문구를 만들어 주는 순수 계산 모듈이다. 기존 `VfxRecipeLogic.ts`가 1,452줄로 커서 새 책임을 분리한다.

- **타입 및 상수:**
  - `ColorCategoryKey = 'fire' | 'ice' | 'lightning'`
  - `FloorBandKey = 'navy' | 'navyHigh' | 'bandTop' | 'black'`
  - `IColorCandidate`: `{ id: string; label: string; color: string; note: string }`
  - `IFloorBand`: `{ key: FloorBandKey; label: string; color: string }`
  - `FLOOR_BANDS`: `navy` (`#18223a` 밤 중앙값 네이비) · `navyHigh` (`#404f6c` 밤 상한 네이비) · `bandTop` (`#505050` 띠 상한 회색) · `black` (`#000000` 순검정)
  - `COLOR_CANDIDATES`: §2 표의 분류별 4후보
  - `COLOR_CATEGORIES`: `['fire', 'ice', 'lightning']`, `COLOR_CATEGORY_NAMES`: `{ fire: '화염', ice: '얼음', lightning: '번개' }`
- **순수 함수:**
  - `isColorCategory(v: string): v is ColorCategoryKey` · `isFloorBand(v: string): v is FloorBandKey`
  - `normalizeHexColor(raw: string): string | null`: 6자리 16진수(`rrggbb` 또는 `#rrggbb`)만 소문자 `#rrggbb`로 정규화하고, 그 외 문자열은 `null`을 반환한다.
  - `parseHexRgb(hex: string): readonly [number, number, number]`: `#rrggbb`를 `[r, g, b]`(0~255)로 변환해 컴포넌트 계층이 객체 할당 없이 `Color`를 갱신하게 한다.
  - `getFloorBand(key: FloorBandKey): IFloorBand` · `nextFloorBand(key: FloorBandKey): IFloorBand`
  - `nextColorCategory(cur: ColorCategoryKey | null): ColorCategoryKey | null`: `null → fire → ice → lightning → null` 순환.
  - `buildColorCompareCandidates(base: IVfxRecipe, category: ColorCategoryKey, customHex?: string | null)`: 대표 레시피 `base`를 변형하지 않고 복제해 후보 4종(유효한 `customHex`가 있으면 `custom` 행 추가, 총 5종)의 `{ recipe, candidate }` 배열을 반환한다.
  - `formatColorVerdictText(...)`: 선택된 방식·레시피·블렌드·바닥 띠·분류·후보 이름·hex와 비교 후보 목록을 사람이 복사해 QA 문서에 바로 붙여 넣을 수 있는 텍스트로 만든다.

### 3.2 `game/assets/scripts/logic/lab/VfxRecipeLogic.ts` (수정, 약 55줄)

> **쉬운 풀이:** 실험실 URL에서 `color`(화염·얼음·번개 색 비교), `floor`(밤 바닥 띠 색), `hex`(사용자 즉석 비교 색) 세 파라미터를 읽고, 잘못된 조합이면 조용히 무시하지 않고 오류 상자로 알려 준다.

- `ILabMode`에 세 필드를 추가하고 `labOffMode()` 기본값은 `colorCategory: null`, `floor: 'black'`, `customHex: null`로 둔다.
- `FONT_LAB_FORBIDDEN`에 `'color'`, `'floor'`, `'hex'`를 추가한다.
- `parseLabUrl` 검증 규칙:
  - `color`는 `mode.kind === 'compare'`에서만 허용하고 `fire | ice | lightning`만 받는다.
  - `floor`는 `mode.kind === 'compare'`에서만 허용하고 `navy | navyHigh | bandTop | black`만 받는다. `floor`를 생략하고 `color`를 지정한 경우 기본 바닥은 L1-3 밤 중앙값인 `'navy'`로 설정하고, `color`가 없으면 기존과 동일하게 `'black'`을 유지한다.
  - `hex`는 `mode.kind === 'compare'`이면서 `color`가 켜진 경우에만 허용하고 `normalizeHexColor`를 통과해야 한다.
- 기존 `CLASS_COLORS` · `nextClassColor` · `classColorName`은 기존 레시피 비교 모드(`?lab=compare&method=ga`)와 `MagicEffectGate.test.ts` 회귀 보존을 위해 변경하지 않는다.
- `buildCompareUrl`에 선택 5번째 인자 `colorOpts?: { color?: ColorCategoryKey | null; floor?: FloorBandKey | null; hex?: string | null }`를 추가해 기존 4인자 호출부와 100% 호환되게 유지한다.

### 3.3 `game/assets/scripts/components/lab/VfxCompareBoard.ts` (수정, 약 80줄)

> **쉬운 풀이:** 비교판이 레시피 비교와 분류색 후보 비교 두 모드를 오갈 수 있게 하고, 각 칸의 왼쪽 절반에 밤 바닥 띠 조각을 깔아 `B` 키로 바닥 밝기를 바꾸며 가산 이펙트를 바로 확인할 수 있게 한다.

- `setup(...)` 마지막에 선택 인자 `colorLab?: { category: ColorCategoryKey | null; floor: FloorBandKey; customHex: string | null }`를 추가한다.
- `_allCandidates`, `_pickedId`, `_initial`, `_aspect`, `_minHalfHeight`, `_colorCategory`, `_floorBand`, `_customHex`, `_floorSprites: Sprite[]`를 보관해, `K` 키 전환 시 `_rebuildBoard()`가 기존 `copies`를 모두 `dispose()`하고 `_back` · `_fx` · `_front`의 자식을 `destroyAllChildren()`으로 정리한 뒤 격자·안내·행을 깨끗하게 재구성한다.
- 색 비교 모드(`_colorCategory !== null`)에서는 현재 방식의 대표 레시피(`pickedId` → `picked === true` → 첫 후보)에 `initial` 튜닝·배율을 적용한 뒤 `buildColorCompareCandidates`로 행을 만들고, 각 행 `IRow`에 `candidate: IColorCandidate | null`을 보관한다. 이 모드에서는 「현재(지금 게임 프리팹)」 행을 붙이지 않는다(현행 코드 색이 이미 3번째 행에 포함된다).
- `_drawGuides()`에서 각 칸의 오른쪽 밝은 조각(`BRIGHT_PATCH`) 외에 왼쪽 절반(`c.x - g.cellW / 4`)에 바닥 띠 스프라이트를 놓고 `_floorSprites`에 모아 둔다. `_floorBand === 'black'`이면 `active = false`로 꺼서 기존 순검정 화면과 동일하게 유지하고, 그 외에는 `parseHexRgb`로 색을 채워 켠다.
- 공개 메서드·게터: `colorCategory`, `floorBand`, `selectedColorCandidate`, `cycleFloorBand()`(스프라이트 색·활성만 갱신해 파티클 재생을 끊지 않음), `cycleColorCategory()`(`_rebuildBoard()` 호출 후 새 모드 반환).
- `labels()`: 색 비교 모드에서는 행 제목을 `${candidate.label} (${candidate.color}) · ${r.id} · ${blend}` 형식으로 표시한다.

### 3.4 `game/assets/scripts/components/lab/VfxLab.ts` (수정, 약 45줄)

> **쉬운 풀이:** `K`(색 비교 모드 전환)·`B`(밤 바닥 전환) 키를 연결하고, 왼쪽 위 안내 줄과 `J` 키 출력 상자에 현재 선택된 분류색 후보·바닥 띠·다음 비교 주소를 보여 준다.

- `COMPARE_KEYS` 안내 문구에 `K 색 비교(화염·얼음·번개) · B 바닥 띠`를 추가한다.
- `_buildCompare()`에서 `board.setup(...)`에 `{ category: mode.colorCategory, floor: mode.floor, customHex: mode.customHex }`를 넘긴다.
- `_handleCompareKey()`:
  - `KeyB`: `board.cycleFloorBand()` 호출 후 HUD 갱신.
  - `KeyK`: `board.cycleColorCategory()` 호출 후 `CameraController`와 `Camera`의 `orthoHeight`를 새 `board.halfHeight`에 맞추고 `_followCamera()` · `_syncLive()` 실행.
  - `KeyC`: 색 비교 모드(`board.colorCategory !== null`)에서는 후보 색을 실수로 덮어쓰지 않도록 무시하고, 레시피 비교 모드에서만 기존 `cycleSelectedColor()`를 실행한다.
- `_renderHud()`: 비교판 모드에 `모드`와 `바닥` 상태 한 줄(예: `모드: 색 비교(화염) · 바닥: 밤 중앙값 네이비 (#18223a)`)을 추가하고, 색 비교 모드에서 `고른 칸` 줄에 선택 후보 이름·hex·메모를 표시한다.
- `_panelText()`:
  - 기존 누락 수정: `effective` 계산에 `board.selectedEffective`를 써서 `C` 키로 바꾼 색도 JSON에 그대로 반영되게 한다.
  - 색 비교 모드에서는 `formatColorVerdictText(...)` 결과와 함께 다음 분류 URL(`fire → ice → lightning`), 다음 방식 URL(`ga → na → da → ra → ma`, `floor`·`hex` 유지)을 출력한다.

### 3.5 `game/assets/scripts/components/lab/LabVfxSink.ts` (수정, 약 8줄)

> **쉬운 풀이:** 비교판 가운데에서 캐릭터가 실제로 쏘는 얼음 발사체(`ra`)도 오른쪽 격자에서 고른 후보 색과 똑같은 색으로 나오도록 발사체 스프라이트 색을 맞춰 준다.

- 모듈 상단 재사용 버퍼 `const _projTint = new Color();`를 두고, `projectile(bullet, speed)`에서 `sprite`가 있을 때 `parseHexRgb(r.color)`로 `_projTint.set(rgb[0], rgb[1], rgb[2], 255)`를 채워 `sprite.color = _projTint`를 대입한다.
- 실험실이 꺼진 보통 게임에서는 `this._labVfx`가 `null`이므로 본편 발사체 색(`SpellCaster._spawnShot`)에는 전혀 영향을 주지 않는다.

---

## 4. 데이터 흐름, 불변조건 및 안전 점검

- **상태 소유권:** URL 초기 해석은 `VfxRecipeLogic.parseLabUrl`이 단일 수행해 `LabRuntime.mode`에 보관하고, 실행 중 대화형 전환 상태(`_colorCategory`, `_floorBand`, `_selected`)는 `VfxCompareBoard`가 단일 소유한다. `VfxLab`은 입력 전달·카메라 동기화·DOM HUD 표시만 맡는다.
- **수명주기 및 메모리 누수 방지:** `K` 키 모드 전환마다 `VfxCompareBoard._rebuildBoard()`가 기존 `ICopy`를 모두 `dispose()`하고 `_back` · `_fx` · `_front`에 `destroyAllChildren()`을 호출하므로 노드·파티클 방출기가 누적되지 않는다. `LabVfxSink.projectile()`은 재사용 `Color` 버퍼를 사용해 발사마다 객체를 할당하지 않는다.
- **신뢰 경계:** URL `hex` 값은 `/^#?[0-9a-fA-F]{6}$/` 정규식으로만 통과시키며, `VfxLab`의 모든 HUD·오류·`J` 상자 출력은 기존처럼 `textContent`와 `textarea.value`만 사용한다(XSS 경로 없음).
- **에셋 `.meta` 주의:** `VfxColorLabLogic.ts` 신규 파일의 `.meta`는 AI가 생성하지 않는다. 사용자 검증 시 이 워크트리에서 Cocos Creator 3.8.8로 빌드하거나 프로젝트를 열면 자동 생성되며, `PR승인` 뒤 `approve-pr` 실행 직전에 커밋·푸시한다.

---

## 5. 테스트 및 인게임 판정 계획

### 5.1 자동 단위 테스트 (`tests/game/lab/VfxColorLab.test.ts`, 신규 약 180줄)

- 분류별 후보 무결성: 화염·얼음·번개 3분류 모두 유효한 `#rrggbb` 4후보를 갖고, 분류 내 중복 hex가 없으며, UI 2층 후보 가·현행 코드·기각 기준선이 모두 포함되는지 검증한다.
- L1-8 수학 불변조건: 후보 1·2의 실사용 3개 얼음×support 조합(후보 가 짝 `#66bbe3`+`#5460ba`, 후보 나 짝 `#2ebff7`+`#146db7`, support 후보 가 고정 교차 `#2ebff7`+`#5460ba`)이 화염·번개 후보 1·2 조합 전체와 정상·1·2·3형 색각 시뮬레이션에서 OKLab 거리 `≥ 0.22`이고 패널 `#161d2e` 대비 `≥ 3.0`임을 검증한다(교차 조합 `#66bbe3`+`#146db7`은 3형 `0.2086`으로 제외).
- 바닥 띠·분류 순환(`nextFloorBand` · `nextColorCategory`), `normalizeHexColor` 정상/비정상 입력, `parseHexRgb`, `buildColorCompareCandidates` 불변성과 `customHex` 5행 생성, `formatColorVerdictText` 출력을 검증한다.
- `parseLabUrl` 및 `buildCompareUrl`: `color`·`floor`·`hex` 정상 해석, `color` 지정 시 기본 바닥 `'navy'`·미지정 시 `'black'` 회귀 보존, 잘못된 모드(`measure`·`font`)·잘못된 값·`color` 없는 `hex` 오류 차단을 검증한다.

### 5.2 인게임 판정 절차 (Cocos Creator 3.8.8 웹 빌드)

1. 워크트리 `game/`에서 Cocos Creator 3.8.8로 `web-mobile` 빌드를 생성하고(`game/temp/tsconfig.cocos.json` 경로가 워크트리 기준으로 갱신되는지도 함께 확인), `python3 tools/web/serve_nocache.py game/build/web-mobile 8080`으로 띄운다.
2. 사용자가 Chrome에서 아래 주소를 열어 실제 Cocos WebGL 가산·알파 블렌딩과 밤 바닥 띠(`B` 키로 `#18223a` → `#404f6c` → `#505050` 순환)를 육안으로 판정한다.
   - **가산 1차 판정 (필수):**
     - 화염: `?lab=compare&method=ga&color=fire`, `?lab=compare&method=na&color=fire`
     - 얼음: `?lab=compare&method=ga&color=ice`, `?lab=compare&method=ra&color=ice`, `?lab=compare&method=da&color=ice`
     - 번개: `?lab=compare&method=na&color=lightning`, `?lab=compare&method=ma&color=lightning`, `?lab=compare&method=ga&color=lightning`
   - 필요 시 `?lab=compare&method=na&color=lightning&hex=<6자리>`로 미세 조정 색을 5번째 행에 얹어 확인한다.
   - 판정 기준: ① 10× 가산 겹침에서 눈부심·색 뭉개짐 없이 원소 정체성이 남는가, ② L1-3 밤 바닥 3종과 밝은 조각 위에서 구분되는가, ③ 화염·얼음·번개 3색이 서로 확실히 갈리는가.
3. 확정된 3종 hex를 `docs/qa/f141-category-color-lab-test.md`와 정본 3종(`art-direction.md` §3.1·§4.2, `art-asset-spec.md` §7.2, `design-roadmap.md` §3.3 L2-3·§4.1·§9) 및 `backlog.md` `F141`에 반영한다. (확정 색이 후보 1·2 밖의 사용자 지정 hex라면 반영 전에 L1-8 OKLab `≥ 0.22` 및 패널 대비 `≥ 3.0` 통과 여부를 재확인한다.)

---

## 6. 설계 완료 후 PR 크기 재점검

완성된 설계의 변경 파일 목록과 사양을 기준으로 크기를 다시 측정했다.

| 항목 | 측정 결과 | 기준 | 판정 |
|---|---|---|---|
| **관심사 수** | **1개** (`F141` 분류색 3종 Cocos WebGL 가산 판정 실험실 및 결과 확정) | 1개 | 적합 |
| **핵심 변경 파일 수** | **5개** (`VfxColorLabLogic.ts` 신규 + `VfxRecipeLogic.ts` · `VfxCompareBoard.ts` · `VfxLab.ts` · `LabVfxSink.ts` 수정; 테스트 1개·문서 별도) | 5~8개 이내 | 적합 |
| **예상 프로덕션 코드 줄 수** | **약 338줄** (`150 + 55 + 80 + 45 + 8`, 테스트 약 180줄 별도) | 300~400줄 이내 | 적합 |

모든 지표가 기준 이내이고 관심사가 하나이므로 **단일 PR 유지**로 판정한다.

---

## 7. 코드 리뷰어 선택 (확정 대기)

- **후보:** `gemini` (권장 — 독립 읽기 전용 서브에이전트 `Gemini Neon (High)`) / `gpt` (`codex exec`)
- **확정 기록:** 사용자 선택을 받아 `pnpm wf set-reviewer <선택값>`으로 상태 파일에 기록하고 이 절을 갱신한다.
