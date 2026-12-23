# F174a 구 XP·카드 매니저 명칭 정리 1단계 — `SpDropManager`·`GrowthStatProvider` 개명 QA

- **브랜치:** `feat/f174a-rename-xp-deck-systems`
- **작성일:** 2026-12-23
- **계획 문서:** [`2026-12-23-f174a-rename-xp-deck-systems-plan.md`](../development/sessions/2026-12-23-f174a-rename-xp-deck-systems-plan.md)
- **목적:** `systems/` 구 매니저 2종(`ExperienceManager`·`DeckManager`)을 `.meta` UUID 보존 상태로 `SpDropManager`·`GrowthStatProvider`로 개명하고 호출처 4개 파일을 동기화한 뒤, 씬 바인딩(`Missing Script` 0건)과 인스펙터 표시명, 일반 전투 및 실험실 시드 경로가 기존과 동일하게 동작하는지 확인한다.

---

## Impact Map — 변경 파일별 확인 범위

| 변경 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/systems/SpDropManager.ts` (`.meta` 동반) | 이동·수정 | `ExperienceManager.ts`(+ `.meta`)에서 `git mv` 개명, `.meta` UUID `2e5adce9-0393-4991-803b-00ae3c8e8180` 무변경, `@ccclass('SpDropManager')`·`static instance`·`_crystalPool`·`spawnSpCrystal`·로그 접두사 동기화 |
| `game/assets/scripts/systems/GrowthStatProvider.ts` (`.meta` 동반) | 이동·수정 | `DeckManager.ts`(+ `.meta`)에서 `git mv` 개명, `.meta` UUID `70074d29-442b-4ea6-8a19-658025f02296` 무변경, `@ccclass('GrowthStatProvider')`·`static instance`·로그 접두사 동기화, 기존 공개 메서드 8개 시그니처·동작 유지 |
| `game/assets/scripts/systems/GameManager.ts` | 수정 | `SpDropManager`·`GrowthStatProvider` import 교체, 부팅 누락 로그 및 `_snapshotResult()`의 `collectRemainingSp`·`resultSpellSnapshots` 호출 동기화 |
| `game/assets/scripts/components/spell/SpellCaster.ts` | 수정 | `GrowthStatProvider` import·JSDoc·`_growth` 캐시 필드·누락 로그·시드 적용·헬퍼 4종 매개변수 타입과 `@param` 동기화 |
| `game/assets/scripts/components/enemy/EnemyController.ts` | 수정 | `SpDropManager` import 및 `spawnSpCrystal` 호출 동기화(`xpItemPrefab`·`_dropXpItem`은 `F174b` 범위) |
| `game/assets/scripts/ui/HudController.ts` | 수정 | `SpDropManager` import, `onLoad()` 주석 및 `_updateSpInfo()` 로컬 변수명 동기화 |
| `game/assets/scripts/components/combat/XPItemController.ts` | 주석 | L46–47 주석의 `ExperienceManager` → `SpDropManager` 동기화(실행 코드 변경 없음) |
| `game/assets/scripts/logic/shared/LabPort.ts` | 주석 | L51 주석의 `DeckManager.applyDebugSeed` → `GrowthStatProvider.applyDebugSeed` 동기화 |
| `game/assets/scripts/logic/spell/DebugEnhancementSeed.ts` | 주석 | L7, L18, L28, L98 주석의 `DeckManager` → `GrowthStatProvider` 동기화 |
| `game/assets/scripts/logic/lab/VfxRecipeLogic.ts` | 주석 | L712 주석의 `DeckManager.applyDebugSeed` → `GrowthStatProvider.applyDebugSeed` 동기화 |
| `docs/development/backlog-implement.md` | 문서 | `F45` 행의 `ExperienceManager` → `SpDropManager` 문구 현행화 |
| `docs/development/backlog.md` | 문서 | `F131` 행의 `ExperienceManager`·`DeckManager` → `SpDropManager`·`GrowthStatProvider` 문구 현행화 |
| `tests/game/shared/F174aRenameXpDeckSystems.test.ts` | 신규 | 구 파일 부재·신 파일 존재·`.meta` UUID 및 `main.scene` 압축 UUID 불변·신 매니저 계약·전체 스크립트 구 심볼 0건·호출처 4파일 참조 AST 가드 및 검출기 단위 테스트 |
| `tests/game/shared/P2bCardLevelupCut.test.ts` | 수정 | `DeckManager`·`ExperienceManager`·`spawnXpItem` 검사 대상 경로와 심볼명을 새 이름으로 동기화 |
| `tests/game/spell/DebugEnhancementSeed.test.ts` | 수정 | L75 주석의 `DeckManager` → `GrowthStatProvider` 동기화 |

---

## 씬/프리팹 변경 사항

이번 슬라이스는 씬(`.scene`)과 프리팹(`.prefab`)을 직접 편집하지 않는다. `main.scene`은 두 매니저 컴포넌트를 클래스명 문자열이 아니라 `.meta` UUID의 압축 문자열(`"__type__": "700740pRCtOpooZZYAl8CKW"`, `"__type__": "2e5adzpA5NJkYA7AK48joGA"`)로 바인딩하며, 두 매니저 모두 직렬화 `@property` 필드가 0개다. Cocos Creator 에디터를 종료한 상태에서 `.ts`와 `.ts.meta`를 함께 `git mv`하므로 UUID가 그대로 유지된다.

`main.scene` 계층 노드 표시명(`ExperienceManager`·`DeckManager`), `XPItem.prefab` 개명, `Enemy.prefab`의 `xpItemPrefab` 재연결은 연속 후속 `F174b` 범위다. 작업 트리에 남아 있던 무관한 `main.scene` `_orthoHeight` 1줄 변경은 구현 착수 전에 원복한다.

---

## 에디터 연결 체크리스트

추가하거나 변경하는 `@property` 연결과 신규 `.ts` 파일은 없다. 개명한 두 매니저의 기존 `.meta` UUID가 보존되고 에디터가 별도 `.meta`를 중복 생성하지 않는지 확인한다.

- [ ] `game/assets/scripts/systems/SpDropManager.ts.meta` — UUID `2e5adce9-0393-4991-803b-00ae3c8e8180`가 그대로 유지되고 `ExperienceManager.ts`·`.meta` 잔여 파일이 없음
- [ ] `game/assets/scripts/systems/GrowthStatProvider.ts.meta` — UUID `70074d29-442b-4ea6-8a19-658025f02296`가 그대로 유지되고 `DeckManager.ts`·`.meta` 잔여 파일이 없음
- [ ] `main.scene` 압축 UUID 바인딩 — `"700740pRCtOpooZZYAl8CKW"`(`GrowthStatProvider`)·`"2e5adzpA5NJkYA7AK48joGA"`(`SpDropManager`)가 변경 없이 유지되고 에디터 인스펙터에서 `Missing Script` 없이 새 컴포넌트명으로 표시됨

---

## 자동 검증 체크리스트

> 통과 근거: 2026-12-23 `pnpm wf start-verification` 통과 — `biome` 통과(2개 파일 자동 정리, 647ms), `typecheck` full 통과(3,633ms), `vitest` 피처 7/7 · 전체 스위트 63개 파일 2,166/2,166 통과(실패 0 · 스킵 0, 22,860ms).

- [x] `tests/game/shared/F174aRenameXpDeckSystems.test.ts` 통과 (파일·UUID 보존, 신 매니저 AST 계약, 구 심볼 0건, 호출처 4파일 참조, AST 검출기 단위 테스트)
- [x] `tests/game/shared/P2bCardLevelupCut.test.ts` 및 `tests/game/spell/DebugEnhancementSeed.test.ts` 통과
- [x] 통합 검사 통과 (`pnpm wf start-verification` — Biome·전체 타입체크·전체 Vitest·링크 검사)

---

## 수동 테스트 체크리스트

Cocos Creator 에디터를 열고 스크립트 컴파일 오류가 없는지 확인한 뒤, `main.scene` 인스펙터와 프리뷰 브라우저에서 아래 항목을 검증한다.

- [ ] **에디터 콘솔 및 인스펙터 확인:** `main.scene`을 열었을 때 `Missing Script` 경고나 UUID 충돌 경고가 0건이고, 기존 `ExperienceManager` 노드에는 `SpDropManager`, 기존 `DeckManager` 노드에는 `GrowthStatProvider` 컴포넌트가 정상 표시된다.
- [ ] **일반 전투 SP 결정 드랍·수확 확인:** 적을 처치했을 때 SP 결정이 정상 스폰되고, 플레이어 접근 시 흡수되어 HUD의 라운드 누적 SP 수치가 증가하며 콘솔에 `[SpDropManager]`·`[GrowthStatProvider]` 누락 오류가 없다.
- [ ] **라운드 종료 정산·결과 화면 확인:** 게임 오버 또는 승리 진입 시 미흡수 SP가 정상 회수(`collectRemainingSp`)되고, 결과 화면의 보유 마법 통계가 정상 표시된다.
- [ ] **실험실 시드 경로 확인(`?lab=measure&load=max`):** 최대 부하 실험실 URL로 열었을 때 강화 시드가 정상 적용(`applyDebugSeed`)되어 마법 다중 발사가 기존과 동일하게 동작한다.
- [ ] **씬 파일 불필요 변경 여부 확인:** 검증 후 `git status`·`git diff game/assets/scenes/main.scene`을 확인해 부동소수점 재저장 등 의도하지 않은 씬 변경이 남지 않았다.
