# F174b 구 XP 프리팹·컴포넌트·씬 명칭 정리 2단계 — `SpCrystal` 개명 QA

- **브랜치:** `feat/f174b-rename-xp-item-prefab`
- **작성일:** 2026-12-23
- **계획 문서:** [`2026-12-23-f174b-rename-xp-item-prefab-plan.md`](../development/sessions/2026-12-23-f174b-rename-xp-item-prefab-plan.md)
- **목적:** `XPItemController`·`XPItem.prefab`과 직렬화 `@property` 2곳(`xpValue`·`xpItemPrefab`), 그리고 `main.scene`의 구 노드 표시명(`DeckManager`·`ExperienceManager`·`XPItem`)을 `.meta` UUID 보존 상태로 일괄 개명한 뒤, Cocos 에디터 바인딩과 인게임 SP 결정 드롭·자석 비행·흡수·병합 흐름이 기존과 동일하게 동작하는지 확인한다.

---

## Impact Map — 변경 파일별 확인 범위

| 변경 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/components/combat/SpCrystalController.ts` (`.meta` 동반) | 이동·수정 | `XPItemController.ts`(+ `.meta`)에서 `git mv` 개명, UUID `8784f461-f208-43d7-ae7c-35761d17d112` 무변경, `@ccclass('SpCrystalController')`·클래스명·`spValue`·콜백 타입·내부 참조 5곳 동기화 |
| `game/assets/prefabs/SpCrystal.prefab` (`.meta` 동반) | 이동·수정 | `XPItem.prefab`(+ `.meta`)에서 `git mv` 개명, UUID `cd4dfe64-c868-4db0-a325-b717cd0fecb1` 무변경, `cc.Prefab._name`·루트 `cc.Node._name`·컴포넌트 `spValue` 키 동기화 |
| `game/assets/scripts/systems/SpDropManager.ts` | 수정 | `SpCrystalController` import 및 풀·활성 목록·콜백 타입 교체, `_fillMergeCandidates`의 `ctrl.spValue` 교체, JSDoc 갱신 |
| `game/assets/scripts/components/enemy/EnemyController.ts` | 수정 | `@property(Prefab) spCrystalPrefab` 개명, `_startDeath()`의 `_dropSpCrystal()` 호출과 주석 갱신(`this._data.xpDrop`은 데이터 호환을 위해 유지) |
| `game/assets/scripts/logic/combat/SpCrystalLogic.ts` | 주석 | `XPItem.prefab(20px)` 주석을 `SpCrystal.prefab(20px)`로 갱신 |
| `game/assets/prefabs/Enemy.prefab` | 수정 | `EnemyController` 컴포넌트(`d76cfWqLxFJmLZuNm2oVJRU`)의 직렬화 키 `xpItemPrefab`을 `spCrystalPrefab`으로 변경하고 UUID 바인딩 유지 |
| `game/assets/scenes/main.scene` | 수정 | `GrowthStatProvider`·`SpDropManager` 노드 `_name` 2곳과 `SpCrystal` 프리팹 인스턴스 `_name` 오버라이드 1곳 갱신 |
| `docs/development/spec/code-conventions.md` | 정본 | 풀링 노드 호이스트 예시 목록의 `XPItemController` 표기를 `SpCrystalController`로 갱신 |
| `tests/game/shared/F174bRenameXpItemPrefab.test.ts` | 신규 | 파일 전환·`.meta` UUID 보존·프리팹/씬 직렬화 키와 표시명·전체 스크립트 구 심볼 0건 AST 가드 |

---

## 씬/프리팹 변경 사항

신규 노드 추가나 레이아웃 수치 변경은 없으며, 기존 직렬화 키와 표시명만 새 명칭으로 맞춘다.

| 파일 | 대상 | 변경 전 | 변경 후 | 유지하는 값 |
|---|---|---|---|---|
| `game/assets/prefabs/SpCrystal.prefab` | `cc.Prefab` (`[0]`) | `"_name": "XPItem"` | `"_name": "SpCrystal"` | `optimizationPolicy: 0`, `persistent: false` |
| `game/assets/prefabs/SpCrystal.prefab` | 루트 `cc.Node` (`[1]`) | `"_name": "XPItem"` | `"_name": "SpCrystal"` | Content Size `20×20`, Anchor `(0.5, 0.5)`, `fileId: "8b9dj2f+hF3YvM/P2iW+Jk"` |
| `game/assets/prefabs/SpCrystal.prefab` | 컴포넌트 `8784fRh8ghD1658NXYdF9ES` (`[6]`) | `"xpValue": 10` | `"spValue": 10` | `pickupRadius: 50`, `playerNode: null`, `_spriteFrame` UUID |
| `game/assets/prefabs/Enemy.prefab` | 컴포넌트 `d76cfWqLxFJmLZuNm2oVJRU` (`[20]`) | `"xpItemPrefab"` | `"spCrystalPrefab"` | `__uuid__: "cd4dfe64-c868-4db0-a325-b717cd0fecb1"`, `__expectedType__: "cc.Prefab"` |
| `game/assets/scenes/main.scene` | `cc.Node` (`__id__: 117`, 컴포넌트 `700740pRCtOpooZZYAl8CKW`) | `"_name": "DeckManager"` | `"_name": "GrowthStatProvider"` | Position `(-640, -360, 0)`, 부모 `__id__: 88` |
| `game/assets/scenes/main.scene` | `cc.Node` (`__id__: 126`, 컴포넌트 `2e5adzpA5NJkYA7AK48joGA`) | `"_name": "ExperienceManager"` | `"_name": "SpDropManager"` | Position `(0, 0, 0)`, `cc.UITransform` `100×100`, 부모 `__id__: 88` |
| `game/assets/scenes/main.scene` | `CCPropertyOverrideInfo` (`__id__: 162`, 프리팹 `__uuid__: cd4dfe64-c868-4db0-a325-b717cd0fecb1`) | `"value": "XPItem"` | `"value": "SpCrystal"` | `propertyPath: ["_name"]`, `targetInfo.localID: ["8b9dj2f+hF3YvM/P2iW+Jk"]` |

`SpCrystal.prefab.meta`의 `userData.syncNodeName`은 규칙에 따라 AI가 직접 수정하지 않는다. 사용자가 Cocos Creator 에디터에서 `SpCrystal.prefab`을 열어 확인한 뒤 저장할 때 에디터가 갱신하면 `PR승인` 이후 함께 커밋한다.

---

## 에디터 연결 체크리스트

- [ ] `game/assets/scripts/components/combat/SpCrystalController.ts.meta` — UUID `8784f461-f208-43d7-ae7c-35761d17d112`가 그대로 유지되고 `XPItemController.ts`·`.meta` 잔여 파일이 없다
- [ ] `game/assets/prefabs/SpCrystal.prefab.meta` — UUID `cd4dfe64-c868-4db0-a325-b717cd0fecb1`가 그대로 유지되고 `XPItem.prefab`·`.meta` 잔여 파일이 없다
- [ ] `Enemy.prefab` 인스펙터 `EnemyController.spCrystalPrefab` ↔ `game/assets/prefabs/SpCrystal.prefab` (`__uuid__: cd4dfe64-c868-4db0-a325-b717cd0fecb1`) 자동 연결 확인
- [ ] `SpCrystal.prefab` 인스펙터 `SpCrystalController` — `spValue: 10`, `pickupRadius: 50`, `playerNode: null` 표시 확인

---

## 자동 검증 체크리스트

> 통과 근거: 2026-12-23 `pnpm wf start-verification` 통과 — `biome` 통과(764ms), `typecheck` full 통과(4,255ms), `vitest` 피처 7/7 · 전체 스위트 64개 파일 2,173/2,173 통과(실패 0 · 파일 실패 0 · 스킵 0, 23,176ms).

- [x] `tests/game/shared/F174bRenameXpItemPrefab.test.ts` 통과 (파일 전환·UUID 보존·프리팹/씬 직렬화 정합성·전체 스크립트 구 심볼 0건 AST 가드)
- [x] 통합 검사 통과 (`start-verification` — Biome·전체 타입체크·전체 Vitest)

---

## 수동 테스트 체크리스트

Cocos Creator 에디터를 열어 스크립트 컴파일 오류가 없는지 확인한 뒤, `main.scene`·프리팹 인스펙터와 프리뷰 브라우저에서 아래 항목을 확인한다.

- [ ] **에디터 콘솔 확인:** `SpCrystal.prefab`·`Enemy.prefab`·`main.scene`을 열었을 때 `Missing Script`·`Missing Prefab`·참조 누락 경고가 0건이다.
- [ ] **`main.scene` 계층 표시명 확인:** 씬 계층에서 `GrowthStatProvider`, `SpDropManager`, `SpCrystal` 노드 이름이 새 명칭으로 표시된다.
- [ ] **`SpCrystal.prefab` 확인 및 저장:** 루트 노드 이름이 `SpCrystal`이고 `SpCrystalController` 컴포넌트에 `spValue: 10`, `pickupRadius: 50`이 표시되는지 확인한다. 필요 시 저장해 에디터가 `SpCrystal.prefab.meta`의 `syncNodeName`을 갱신하는지 확인한다.
- [ ] **`Enemy.prefab` 연결 확인:** `EnemyController`의 `spCrystalPrefab` 슬롯에 `SpCrystal` 프리팹이 별도 수동 재연결 없이 연결되어 있다.
- [ ] **인게임 SP 결정 흐름 확인:** 적 처치 → SP 결정 드롭 → 플레이어 접근 시 자석 비행 및 흡수 → 80개 상한 병합 → HUD 누적 SP 가산이 기존과 동일하게 동작한다.
- [ ] **불필요한 씬 변경 여부 확인:** 에디터 확인 후 `git status`와 `git diff game/assets/scenes/main.scene`에 의도하지 않은 부동소수점 변경이 남아 있지 않다.
