# QA: 분류색 3종 Cocos 가산 이펙트 비교판 확장 및 최종 판정 (`f141-category-color-lab`)

> - **브랜치:** `feat/f141-category-color-lab`
> - **계획:** [2026-12-29-f141-category-color-lab-plan.md](../development/sessions/2026-12-29-f141-category-color-lab-plan.md)
> - **요약:** 실제 Cocos Creator 3.8.8 WebGL 가산·알파 블렌딩과 L1-3 밤 바닥 띠(`#18223a` · `#404f6c` · `#505050`) 위에서 화염·번개 4종 및 얼음 7종(A안 4종·B안 3종, 4행 2페이지 분할) 분류색 후보를 나란히 비교할 수 있도록 기존 `?lab=compare` 실험실을 확장한다. **파라미터가 없는 본편 게임과 기존 `?lab=compare` 레시피 비교·`?lab=measure`·`?lab=font` 동작은 그대로 유지되어야 한다.** 확정된 분류색 3종의 본편 코드(`SpellVisual.ts` · `Theme.ts`) 반영은 후속 `F146`이 맡는다.

---

## 1. Impact Map (회귀 기준)

| 변경 파일 | 확인 범위 |
|---|---|
| `game/assets/scripts/logic/lab/VfxColorLabLogic.ts` | **신규.** 분류별 색 후보(화염·번개 4종, 얼음 7종: A안 4종+B안 3종), 4행 페이지 분할(`getColorPageCount`·`getColorComparePage`·`nextColorStep`), 밤 바닥 띠 4단계, hex 정규화·RGB 변환, 비교 행 복제, 판정 문구 포매팅. `cc` import 없음. |
| `game/assets/scripts/logic/lab/VfxRecipeLogic.ts` | `ILabMode`에 `colorCategory` · `floor` · `customHex` 추가, `parseLabUrl` 검증 규칙, `FONT_LAB_FORBIDDEN` 확장, `buildCompareUrl` 선택 5번째 인자, `ra` 비교판 전용 `compareLiveHalf`·`compareDummyCount`·`compareSpawnClearRadius` 및 `measureSpawnPoint` 선택 인자 `clearRadius` 추가. 회귀 기준: `color` 없는 기존 URL과 `ra` 외 방식·측정 모드·`CLASS_COLORS` 동작 불변. |
| `game/assets/scripts/logic/lab/LabRuntime.ts` | `pickSpawnPoint`에서 비교판일 때 방식별 절반 폭(`compareLiveHalf`)·최소 비움 반지름(`compareSpawnClearRadius`) 전달. 회귀 기준: 측정 모드 및 `ra` 외 방식 스폰 거리 불변. |
| `game/assets/scripts/components/lab/VfxCompareBoard.ts` | 색 후보 비교 모드(`_colorCategory !== null`), 얼음 A안/B안 4행 페이지 전환(`_colorPage` · `K` 순환), 왼쪽 절반 밤 바닥 띠 스프라이트(`_floorSprites`), `cycleFloorBand()`·`cycleColorCategory()`, `ra` 격자 `leftReserve` 연동, `_rebuildBoard()` 정리, 행 제목 색 표시. 회귀 기준: `color` 미지정 시 기존 레시피 비교판과 「현재」 행 유지. |
| `game/assets/scripts/components/lab/VfxLab.ts` | `COMPARE_KEYS` 안내 문구, `KeyK`(색 비교·페이지 전환)·`KeyB`(바닥 띠 전환), 색 비교 모드에서 `KeyC` 무시, 방식별 더미 적 수(`compareDummyCount`), HUD 모드(페이지)·바닥·`size` 표시, `_panelText()`의 `C` 키 반영 및 색 비교 판정 문구·다음 URL 출력. |
| `game/assets/scripts/components/lab/LabVfxSink.ts` | `projectile()`에서 재사용 `Color` 버퍼로 실전 `ra` 발사체 스프라이트에 `r.color` 틴트 적용. 회귀 기준: 실험실이 꺼진 보통 게임의 발사체 색(`SpellCaster._spawnShot`) 무영향. |
| `game/assets/resources/data/vfx-lab.json` | 번개 대표 레시피(`ma2`) `size`를 `0.6` → `1.581`로 상향(사용자 인게임 확인 값). |
| `tests/game/lab/VfxColorLab.test.ts` | **신규.** 색 후보 무결성, 얼음 A안 4종 및 화염·번개 조합 L1-8 색각·대비 불변조건, 얼음 4행 페이지 분할·`nextColorStep`, `ra` 비교판 전용 거리·더미 수·`measureSpawnPoint` 경계, 바닥 띠·분류 순환, hex 정규화, 판정 텍스트, `parseLabUrl`·`buildCompareUrl` 확장 검증. |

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
| `game/assets/scripts/logic/lab/VfxColorLabLogic.ts.meta` | Cocos Creator 3.8.8 빌드로 생성 확인됨 (`PR승인` 후 `approve-pr` 전 커밋·푸시 대기) | ⏳ 생성 확인(`PR승인` 시 커밋) |
| `SpellCaster`(Player) 기존 연결 | `bulletParent` · `explosionVfxPrefab` · `novaVfxPrefab` · `orbVfxPrefab` · `startingSpellIds` 변경 없음 | ✅ 기존 연결 |

---

## 4. 자동 테스트로 검증 (`tests/game/lab/VfxColorLab.test.ts`)

**통과 근거:** 2026-12-30, 피처 33/33 (`VfxColorLab.test.ts`), `tests/game/lab` 275/275, 전체 스위트 2326/2326(스킵 0) — `biome` 통과, `typecheck`(`full`) 통과.

| 묶음 | 확인하는 것 |
|---|---|
| 후보 세트·L1-8 | `[x]` 화염·번개 각 4후보(후보 가·대안·현행 코드·기각 기준선), 얼음 7후보(후보 가 포함 A안 4종·B안 3종) 유효성·중복 없음, 얼음 A안 4종과 화염(`#e34716`)·번개(`#f4ea68`)·support(`#5460ba`) 조합 및 화염·번개 후보 1·2+후보 가 얼음(`#66bbe3`)+support(`#5460ba`) 조합이 정상·1·2·3형 시야에서 OKLab 거리 `≥ 0.22` 및 패널 `#161d2e` 대비 `≥ 3.0` |
| 바닥 띠·순환·정규화 | `[x]` `FLOOR_BANDS` 4단계(`#18223a`·`#404f6c`·`#505050`·`#000000`), `nextFloorBand`·`nextColorCategory`·`nextColorStep` 순환, 얼음 4행 페이지 분할(`getColorPageCount`·`getColorComparePage`), 타입 가드, `normalizeHexColor`, `parseHexRgb` |
| 비교 행·판정 텍스트 | `[x]` `buildColorCompareCandidates` 원본 불변성 및 분류별 후보/`customHex` +1행 생성, `formatColorVerdictText` 필수 필드 출력 |
| URL 확장·`ra` 전용 조정·하위 호환 | `[x]` `labOffMode` 기본값, `color` 지정 시 기본 바닥 `'navy'`·미지정 시 `'black'`, 유효한 `color`·`floor`·`hex` 해석, 잘못된 모드(`measure`·`font`)·값·`color` 없는 `hex` 오류 차단, `buildCompareUrl` 4인자 호환·5인자 직렬화, `ra` 비교판 전용 `compareLiveHalf`(340)·`compareDummyCount`(3)·`compareSpawnClearRadius`(240) 및 `measureSpawnPoint(..., clearRadius)` |

---

## 5. 수동 테스트 체크리스트

### 5.1 빌드 준비 (워크트리 `game/`)

- [x] Cocos Creator 3.8.8로 이 워크트리의 `game/`에서 `web-mobile` 빌드를 생성하고 `VfxColorLabLogic.ts.meta`가 생성되었는지 확인한다.
- [x] `py -3 tools/web/serve_nocache.py game/build/web-mobile 8080`으로 로컬 서버를 띄운다.

### 5.2 가산 이펙트 판정 (필수)

각 주소를 Chrome에서 열고 `B` 키로 바닥 띠(`#18223a` 밤 중앙값 네이비 → `#404f6c` 밤 상한 네이비 → `#505050` 띠 상한 회색 → `#000000` 순검정)를 바꿔 가며, 오른쪽 절반 밝은 조각(`#c8c8c8`)과 함께 1×·4×·10× 겹침을 판정한다.

- [x] 화염 (`ga` 터짐): `http://localhost:8080/?lab=compare&method=ga&color=fire`
- [x] 화염 (`na` 계속 뿜기): `http://localhost:8080/?lab=compare&method=na&color=fire`
- [x] 얼음 (`ga` 터짐): `http://localhost:8080/?lab=compare&method=ga&color=ice`
- [x] 얼음 (`ra` 발사체): `http://localhost:8080/?lab=compare&method=ra&color=ice` *(단색 임시 도형 한계 확인 → `F60` 4단계 · `F191` 이관)*
- [x] 얼음 (`da` 고리): `http://localhost:8080/?lab=compare&method=da&color=ice` *(노바 임팩트 보강 → `F60` 4단계 · `F191` 이관)*
- [x] 번개 (`na` 계속 뿜기): `http://localhost:8080/?lab=compare&method=na&color=lightning` *(현재 번개 `na` 계획 없음)*
- [x] 번개 (`ma` 번개 선): `http://localhost:8080/?lab=compare&method=ma&color=lightning` *(`ma2 size: 1.581` 반영)*
- [x] 번개 (`ga` 터짐): `http://localhost:8080/?lab=compare&method=ga&color=lightning`
- [x] 필요 시 사용자 지정 색 비교: `?lab=compare&method=na&color=lightning&hex=<6자리>`로 5번째 행에 후보가 추가되는지 확인한다.

### 5.3 조작·연동·출력 확인

- [x] `B` 키로 바닥 띠 4단계를 전환할 때 파티클이 끊기지 않고 왼쪽 절반 바닥 색만 즉시 바뀐다(`black`일 때는 순검정).
- [x] `K` 키로 `레시피 비교 → 화염 → 얼음 1/2(A안) → 얼음 2/2(B안) → 번개 → 레시피 비교` 전환 시 이전 이펙트 노드가 남지 않고 카메라 `orthoHeight`가 행 수(최대 4행)에 맞춰 조정된다.
- [x] 색 비교 모드에서 `C` 키를 눌러도 후보 행의 색이 덮어써지지 않는다.
- [x] `Tab`/`Shift+Tab`으로 행을 옮기면 가운데 실전 전투 이펙트(특히 `ra` 얼음 발사체 몸체)도 선택한 후보 색으로 즉시 바뀐다.
- [x] `J` 키 출력 상자에 현재 선택된 후보 이름·hex·바닥 띠·후보 목록·다음 비교 URL이 표시된다.
- [x] `P` 키로 판정 화면 PNG가 정상 저장된다.

### 5.4 회귀 확인

- [ ] 파라미터 없는 `http://localhost:8080/` 접속 시 본편 게임이 정상 실행되며 발사체 색이 기존과 같다. *(최종 사용자 검증 대기)*
- [x] `http://localhost:8080/?lab=compare&method=ga` 접속 시 기존 레시피 비교판과 「현재」 행이 나오고, `C` 키 색 변경 결과가 `J` 키 출력에 반영된다.
- [x] `http://localhost:8080/?lab=measure&color=fire` 접속 시 오류 상자가 뜨고 실험이 차단된다.

### 5.5 최종 판정 기록

| 분류 | 후보 | 확정/잠정 hex | 판정 메모 |
|---|---|---|---|
| 화염 (`fire`) | 후보 가 `#e34716` | **확정 `#e34716`** | `[x]` 가산 겹침 육안 차이 미미, UI 2층 L1-8 기준 통과 후보 가로 확정 |
| 얼음 (`ice`) | A안 4종 / B안 3종 (2페이지) | **잠정 `#66bbe3`** | `[x]` 단색 임시 `shard`로 얼음 느낌·형태 판정 한계 확인 — `F60` 4단계 · `F191` 발사체 재디자인 및 `da` 노바 임팩트 보강과 함께 최종 색 확정 |
| 번개 (`lightning`) | 후보 가 `#f4ea68` / 지금 코드 `#ffe63c` | **잠정 `#f4ea68`** | `[x]` 육안 차이 미미, 실험실 `ma2` `size: 1.581` 반영 완료 — `F60` 4단계 · `F191` 실제 번개 이펙트 제작 시 최종 색 재검토 |
