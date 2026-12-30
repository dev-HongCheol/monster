# QA: 분류색 3종 Cocos 가산 이펙트 비교판 확장 및 최종 판정 (`f141-category-color-lab`)

> - **브랜치:** `feat/f141-category-color-lab`
> - **계획:** [2026-12-29-f141-category-color-lab-plan.md](../development/sessions/2026-12-29-f141-category-color-lab-plan.md)
> - **요약:** 실제 Cocos Creator 3.8.8 WebGL 가산·알파 블렌딩과 L1-3 밤 바닥 띠(`#18223a` · `#404f6c` · `#505050`) 위에서 화염·얼음·번개 분류색 후보 4~5종을 동시에 나란히 비교할 수 있도록 기존 `?lab=compare` 실험실을 확장한다. **파라미터가 없는 본편 게임과 기존 `?lab=compare` 레시피 비교·`?lab=measure`·`?lab=font` 동작은 그대로 유지되어야 한다.** 확정된 분류색 3종의 본편 코드(`SpellVisual.ts` · `Theme.ts`) 반영은 후속 `F146`이 맡는다.

---

## 1. Impact Map (회귀 기준)

| 변경 파일 | 확인 범위 |
|---|---|
| `game/assets/scripts/logic/lab/VfxColorLabLogic.ts` | **신규.** 분류별 색 후보 4종, 밤 바닥 띠 4단계, hex 정규화·RGB 변환, 비교 행 복제, 판정 문구 포매팅. `cc` import 없음. |
| `game/assets/scripts/logic/lab/VfxRecipeLogic.ts` | `ILabMode`에 `colorCategory` · `floor` · `customHex` 추가, `parseLabUrl` 검증 규칙, `FONT_LAB_FORBIDDEN` 확장, `buildCompareUrl` 선택 5번째 인자 추가. 회귀 기준: `color` 없는 기존 URL과 `CLASS_COLORS`·`nextClassColor`·`classColorName` 동작 불변. |
| `game/assets/scripts/components/lab/VfxCompareBoard.ts` | 색 후보 비교 모드(`_colorCategory !== null`), 왼쪽 절반 밤 바닥 띠 스프라이트(`_floorSprites`), `cycleFloorBand()`·`cycleColorCategory()`, `_rebuildBoard()` 정리, 행 제목 색 표시. 회귀 기준: `color` 미지정 시 기존 레시피 비교판과 「현재」 행 유지. |
| `game/assets/scripts/components/lab/VfxLab.ts` | `COMPARE_KEYS` 안내 문구, `KeyK`(색 비교 전환)·`KeyB`(바닥 띠 전환), 색 비교 모드에서 `KeyC` 무시, HUD 모드·바닥 줄 표시, `_panelText()`의 `C` 키 반영 및 색 비교 판정 문구·다음 URL 출력. |
| `game/assets/scripts/components/lab/LabVfxSink.ts` | `projectile()`에서 재사용 `Color` 버퍼로 실전 `ra` 발사체 스프라이트에 `r.color` 틴트 적용. 회귀 기준: 실험실이 꺼진 보통 게임의 발사체 색(`SpellCaster._spawnShot`) 무영향. |
| `tests/game/lab/VfxColorLab.test.ts` | **신규.** 색 후보 무결성, L1-8 색각·대비 불변조건, 바닥 띠·분류 순환, hex 정규화, 판정 텍스트, `parseLabUrl`·`buildCompareUrl` 확장 검증. |

> **씬 · 프리팹 · 아트 PNG는 고치지 않는다.** 실험실 노드는 기존과 동일하게 코드가 실행 중에만 만든다.

---

## 2. 씬/프리팹 변경 사항

씬(`.scene`) 파일과 프리팹(`.prefab`) 파일은 바뀌지 않는다. 색 비교 모드에서도 기존 비교판 계층(`Canvas/VfxCompare`)을 그대로 쓰며, `_drawGuides()`가 각 칸의 왼쪽 절반에 밤 바닥 띠 스프라이트 노드를 런타임에 추가한다.

```
Canvas
└── VfxCompare                      ← 기존 비교판 루트 (VfxLab이 런타임 부착)
    ├── Back
    │   ├── FloorBand(칸별 왼쪽 절반) ← 신규 런타임 스프라이트. floor=black이면 active=false
    │   └── BrightPatch(칸별 오른쪽)  ← 기존 밝은 조각 (#c8c8c8)
    ├── Fx                          ← 이펙트 방출기·스프라이트 (K 전환 시 destroyAllChildren)
    └── Front                       ← 격자 안내선·라벨
```

- **레이어:** 기존 비교판과 동일하게 부모 `Canvas`의 레이어 `DEFAULT`를 따른다.
- **메모리 정리:** `K` 키로 모드를 바꿀 때 `_rebuildBoard()`가 기존 `copies`를 모두 `dispose()`하고 `_back`·`_fx`·`_front`에 `destroyAllChildren()`을 호출한다.
- **`B` 키 바닥 전환:** 스프라이트의 `color`와 `active`만 바꾸므로 재생 중인 파티클과 실전 전투가 끊기지 않는다.

---

## 3. 에디터 연결 체크리스트

새 `@property`와 씬·프리팹 변경은 없다. 다만 신규 TypeScript 파일 1개의 `.meta`를 Cocos 에디터·빌드로 생성해야 한다.

| 대상 | 확인 항목 | 상태 |
|---|---|---|
| `game/assets/scripts/logic/lab/VfxColorLabLogic.ts.meta` | 사용자 인게임 검증 시 Cocos Creator 3.8.8로 워크트리 `game/`을 열거나 빌드해 자동 생성 (`PR승인` 후 `approve-pr` 전 커밋·푸시) | ❌ 미생성(사용자 검증 단계) |
| `SpellCaster`(Player) 기존 연결 | `bulletParent` · `explosionVfxPrefab` · `novaVfxPrefab` · `orbVfxPrefab` · `startingSpellIds` 변경 없음 | ✅ 기존 연결 |

---

## 4. 자동 테스트로 검증 (`tests/game/lab/VfxColorLab.test.ts`)

**통과 근거:** 2026-12-30, 피처 30/30 (`VfxColorLab.test.ts`), 전체 스위트 2323/2323(스킵 0) — `biome` 통과, `typecheck`(`full`) 통과.

| 묶음 | 확인하는 것 |
|---|---|
| 후보 세트·L1-8 | 화염·얼음·번개 각 4후보 유효성·중복 없음, UI 2층 후보 가·현행 코드·기각 기준선 포함, 후보 1·2의 실사용 3개 얼음×support 조합(`#66bbe3`+`#5460ba`, `#2ebff7`+`#146db7`, `#2ebff7`+`#5460ba`)이 정상·1·2·3형 시야에서 OKLab 거리 `≥ 0.22` 및 패널 `#161d2e` 대비 `≥ 3.0`(교차 `#66bbe3`+`#146db7`은 3형 `0.2086`으로 제외) |
| 바닥 띠·순환·정규화 | `FLOOR_BANDS` 4단계(`#18223a`·`#404f6c`·`#505050`·`#000000`), `nextFloorBand`·`nextColorCategory` 순환, 타입 가드, `normalizeHexColor`, `parseHexRgb` |
| 비교 행·판정 텍스트 | `buildColorCompareCandidates` 원본 불변성 및 4행/`customHex` 5행 생성, `formatColorVerdictText` 필수 필드 출력 |
| URL 확장·하위 호환 | `labOffMode` 기본값, `color` 지정 시 기본 바닥 `'navy'`·미지정 시 `'black'`, 유효한 `color`·`floor`·`hex` 해석, 잘못된 모드(`measure`·`font`)·값·`color` 없는 `hex` 오류 차단, `buildCompareUrl` 4인자 호환·5인자 직렬화 |

---

## 5. 수동 테스트 체크리스트

### 5.1 빌드 준비 (워크트리 `game/`)

- [ ] Cocos Creator 3.8.8로 이 워크트리의 `game/`에서 `web-mobile` 빌드를 생성하고 `VfxColorLabLogic.ts.meta`가 생성되었는지 확인한다.
- [ ] `python3 tools/web/serve_nocache.py game/build/web-mobile 8080`으로 로컬 서버를 띄운다.

### 5.2 가산 이펙트 판정 (필수)

각 주소를 Chrome에서 열고 `B` 키로 바닥 띠(`#18223a` 밤 중앙값 네이비 → `#404f6c` 밤 상한 네이비 → `#505050` 띠 상한 회색 → `#000000` 순검정)를 바꿔 가며, 오른쪽 절반 밝은 조각(`#c8c8c8`)과 함께 1×·4×·10× 겹침을 판정한다.

- [ ] 화염 (`ga` 터짐): `http://localhost:8080/?lab=compare&method=ga&color=fire`
- [ ] 화염 (`na` 계속 뿜기): `http://localhost:8080/?lab=compare&method=na&color=fire`
- [ ] 얼음 (`ga` 터짐): `http://localhost:8080/?lab=compare&method=ga&color=ice`
- [ ] 얼음 (`ra` 발사체): `http://localhost:8080/?lab=compare&method=ra&color=ice`
- [ ] 얼음 (`da` 고리): `http://localhost:8080/?lab=compare&method=da&color=ice`
- [ ] 번개 (`na` 계속 뿜기): `http://localhost:8080/?lab=compare&method=na&color=lightning`
- [ ] 번개 (`ma` 번개 선): `http://localhost:8080/?lab=compare&method=ma&color=lightning`
- [ ] 번개 (`ga` 터짐): `http://localhost:8080/?lab=compare&method=ga&color=lightning`
- [ ] 필요 시 사용자 지정 색 비교: `?lab=compare&method=na&color=lightning&hex=<6자리>`로 5번째 행에 후보가 추가되는지 확인한다.

### 5.3 조작·연동·출력 확인

- [ ] `B` 키로 바닥 띠 4단계를 전환할 때 파티클이 끊기지 않고 왼쪽 절반 바닥 색만 즉시 바뀐다(`black`일 때는 순검정).
- [ ] `K` 키로 레시피 비교 ↔ 화염 ↔ 얼음 ↔ 번개 모드를 전환할 때 이전 이펙트 노드가 남지 않고 카메라 `orthoHeight`가 새 행 수에 맞춰 조정된다.
- [ ] 색 비교 모드에서 `C` 키를 눌러도 후보 행의 색이 덮어써지지 않는다.
- [ ] `Tab`/`Shift+Tab`으로 행을 옮기면 가운데 실전 전투 이펙트(특히 `ra` 얼음 발사체 몸체)도 선택한 후보 색으로 즉시 바뀐다.
- [ ] `J` 키 출력 상자에 현재 선택된 후보 이름·hex·바닥 띠·후보 목록·다음 비교 URL이 표시된다.
- [ ] `P` 키로 판정 화면 PNG가 정상 저장된다.

### 5.4 회귀 확인

- [ ] 파라미터 없는 `http://localhost:8080/` 접속 시 본편 게임이 정상 실행되며 발사체 색이 기존과 같다.
- [ ] `http://localhost:8080/?lab=compare&method=ga` 접속 시 기존 레시피 비교판과 「현재」 행이 나오고, `C` 키 색 변경 결과가 `J` 키 출력에 반영된다.
- [ ] `http://localhost:8080/?lab=measure&color=fire` 접속 시 오류 상자가 뜨고 실험이 차단된다.

### 5.5 최종 판정 기록

| 분류 | 후보 | 확정 hex | 판정 메모 |
|---|---|---|---|
| 화염 (`fire`) | 후보 가 `#e34716` / 진붉음 `#d63318` 등 판정 대기 | 미확정 | `[ ]` 인게임 판정 대기 |
| 얼음 (`ice`) | 후보 가 `#66bbe3` / 후보 나 `#2ebff7` 등 판정 대기 | 미확정 | `[ ]` 인게임 판정 대기 |
| 번개 (`lightning`) | 후보 가 `#f4ea68` / 완화 `#eecd32` 등 판정 대기 | 미확정 | `[ ]` 인게임 판정 대기 |
