# F186b1 성장·경제·스냅샷·보조 4종 순수 코어 QA

- **브랜치:** `feat/f186b1-growth-core`
- **대상 슬라이스:** `F186b1` (`F186b` 2분할 중 1/2 — 순수 코어·독립 성장 계약)
- **계획 문서:** [`2026-12-28-f186b1-growth-core-plan.md`](../development/sessions/2026-12-28-f186b1-growth-core-plan.md)
- **정본:** [`mvp-combat-economy.md`](../planning/mvp-combat-economy.md) · [`mvp-rewards-save.md`](../planning/mvp-rewards-save.md)

---

## Impact Map

이번 슬라이스는 기존 `ISpellData`와 레거시 `EnhancementLogic`·`spells.json`을 변경하지 않고, `cc` 엔진 의존이 없는 독립 성장 계약(`GameTypes.ts`)과 순수 코어 모듈 4종(`GrowthValidationLogic.ts`·`EconomyLogic.ts`·`SupportSpellLogic.ts`·`GrowthStatLogic.ts`), 단위 테스트 3종과 공용 fixture(`growthTestFixtures.ts`·`EconomyLogic.test.ts`·`GrowthStatLogic.test.ts`·`SupportSpellLogic.test.ts`), 그리고 이전 `F174b` 개명 시 누락된 `SpCrystal.prefab.meta` 동기화 1건만 다룬다.

| 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/data/GameTypes.ts` | 수정 | `SpellPattern` 신규 7종 추가, 기존 `ISpellData` 무변경, 독립 `IGrowthSpellData`·`SpellSupportConfig` 판별 유니온·스냅샷(`IRoundCodexSnapshot` 포함)·보조 입출력 타입 추가 |
| `game/assets/scripts/logic/spell/GrowthValidationLogic.ts` | 신설 | 공통 검증·안전 조회 헬퍼(`MAX_COMPRESSION_LV`, `hasOwn`, `isValidId`, `isSafeIntInRange`, `clampInt`, `safeNonNegative`, `safeNonNegativeInt`, `safeRoundedCost`, `getSafeSpell`) |
| `game/assets/scripts/logic/spell/EconomyLogic.ts` | 신설 | SP 비용 7종, 도감 압축 구매 자격 분리, 메모라이즈 상한, 카탈로그 ID 해금 판정, 엄격 `buildSaveSpellCatalog` |
| `game/assets/scripts/logic/spell/SupportSpellLogic.ts` | 신설 | 보조 4종 안전 가드(`canTriggerEchoSupport`, `resolveSagesEyeReduction`, `selectArcaneMarkTarget`, `applyArcaneMarkDamage`, `computeManaShieldDefense`) |
| `game/assets/scripts/logic/spell/GrowthStatLogic.ts` | 신설(분리) | `B1`/`B8`·후속 타격 감쇠·시전당 1회 CC 기록, 장비 보너스 합산, 도감 포함 라운드 스냅샷, 런타임 스탯, 정수 비율 SP 반올림 |
| `game/assets/prefabs/SpCrystal.prefab.meta` | 수정(에디터 생성) | `userData.syncNodeName` `"XPItem"` → `"SpCrystal"` 동기화 반영(`F174b` 개명 누락분) |
| `tests/game/spell/growthTestFixtures.ts` | 신설(분리) | 공용 fixture(`ALL_SUB_KEYS`, `MVP_SPELLS`, `EXPECTED_ALLOWED_SUBS`, `SPELL_CATALOG`, `ITEM_CATALOG`, `makeSave`) |
| `tests/game/spell/EconomyLogic.test.ts` | 신설(분리) | SP 비용 7종·올맥스(`609,771 SP`), 도감 압축 자격, 메모라이즈 상한, 해금 판정, 엄격 카탈로그 어댑터 및 `SaveLogic` 왕복 검증 (16건) |
| `tests/game/spell/GrowthStatLogic.test.ts` | 신설(분리) | 발사체 페널티(`B1`/`B8`)·후속탄 감쇠·시전당 1회 CC 기록, 16종 × 8잔가지 128조합(51 허용 / 77 금지), 장비 결합 검산(`530/22/2.26/1.648/2.10`), SP 정수 반올림 회귀(`104`/`14,774`), 도감 스냅샷 불변성 (8건) |
| `tests/game/spell/SupportSpellLogic.test.ts` | 신설(분리) | 보조 4종 안전 가드, 교차 레벨·동률 RNG·`NaN` 방어, 마법 표식 우선순위, 마나 쉴드 방어력·`applyDefense` 조합 (5건) |
| `docs/planning/mvp-rewards-save.md` | 수정 | §6 구현 분할 표를 `F186b1`·`F186b2` 2분할로 동기화 |
| `docs/development/next-up.md` | 수정(기획 완료) | `§0` 연속 후속 최상단에 `F186b2` 등록 및 `§1` `F186` 설명 갱신 |

## 씬/프리팹 변경 사항

이번 슬라이스에는 씬(`.scene`)이나 프리팹(`.prefab`) 본문 변경이 없다. 다만 이전 `F174b`에서 이름을 바꿀 때 남아 있던 `game/assets/prefabs/SpCrystal.prefab.meta`의 `userData.syncNodeName` 값만 Cocos 에디터가 `"XPItem"`에서 `"SpCrystal"`로 자동 동기화한 변경 1건을 함께 포함한다. 신규 스크립트 4종(`GrowthValidationLogic.ts`·`EconomyLogic.ts`·`SupportSpellLogic.ts`·`GrowthStatLogic.ts`)은 `logic/spell/` 아래의 순수 TypeScript 모듈이므로 어떤 노드에도 부착하지 않는다.

## 에디터 연결 체크리스트

신규·수정 `@property` 필드가 없으므로 인스펙터 연결 작업은 해당 없다.

## 1. 자동 검증 결과

통과 근거 (2026-12-29, 리워크 2차 테스트 4개 파일 분리 후 재검증): `pnpm wf start-verification` 기준 Biome 통과(775ms), 전체 타입 검사(`full`) 통과(4,670ms), Vitest 전체 스위트 81파일 **2291/2291** 통과(14,750ms, 실패 0 · 스킵 0). GPT 5차 재리뷰(`eb3d002..3af5f1d`) `Yes` (Critical 0 · Important 0 · Minor 0, `describe` 5개 · 테스트 29건 · `expect` 173개 · fixture 6개 모두 보존 · M3 완전 해소).

- [x] `GameTypes.ts` 기존 `ISpellData` 무변경 유지 + `SpellPattern` 신규 7종·독립 `IGrowthSpellData`·`SpellSupportConfig` 판별 유니온·스냅샷(`IRoundCodexSnapshot` 포함)·보조 입출력 타입 추가 통과
- [x] SP 경제 비용 7종(1~4서클 잔가지, 본체 `tierMult` 올맥스 `609,771 SP`, 용량 MVP `Lv.0..6` 누적 `12,669 SP`, 슬롯 `8,000/35,000`, 도감 압축 `Lv.0..2` 하드 제한, 개별 요괴 안전 정수) 및 `canBuyZoneCompression` 자격 분리 통과
- [x] 메모라이즈 상한(`6..8슬롯`, 스키마 `Lv.20 → 125`), 카탈로그 ID 조회 기반 해금 판정(`canUnlockSpell` 서클 결계 + `book_flame_pillar` `spCost: 0`), 엄격 `buildSaveSpellCatalog` 전체 실패 및 16종 `SaveLogic` 왕복 호환 통과
- [x] 발사체 페널티(`B1`: `0.94^bonus`, 하한 `0.25`, `fireball` 면제, `flame_pillar` 즉발/장판 틱 모두 적용), 후속 타격 비율(`multiHitDamageRatio`), 시전당 1회 CC 기록(`markCastStatusTarget`) 통과
- [x] 16종 × 8잔가지 128조합(51 허용 / 77 금지), 7개 대표 마법 경계, 본체 올맥스+장비 결합 검산(`HP 530`, `방어 22`, `공격 ×2.26`, `시속 ×1.648`, `SP ×2.10`), 도감 스냅샷 불변성, SP 정수 반올림 회귀(두억시니 `104`, 이무기 `14,774`) 통과
- [x] 보조 4종 안전 가드(`canTriggerEchoSupport`, `resolveSagesEyeReduction` 정수 예산·동률 RNG·중복 ID 제거·빈 후보 내부쿨 미소모, `selectArcaneMarkTarget`/`applyArcaneMarkDamage`, `computeManaShieldDefense` + `applyDefense` 최소 피해 `1`, 80% 가동률 캡) 통과
- [x] `logic/` 아래 `cc` 엔진 import 0건 및 `game/tsconfig.json`(ES2017+DOM)·`tsconfig.tests.json`(ES2020+node) `full` 타입 검사 통과
- [x] 정본(`docs/planning/mvp-rewards-save.md`) §6 2분할 표 동기화 완료

## 수동 테스트 체크리스트

자동 단위 테스트와 타입 검사로 확인할 수 없는 Cocos 에디터 자산 인식 결과만 확인한다.

- [ ] Cocos Creator 에디터로 `game/` 프로젝트를 연 뒤, 신규 스크립트 4종(`GrowthValidationLogic.ts.meta`, `EconomyLogic.ts.meta`, `SupportSpellLogic.ts.meta`, `GrowthStatLogic.ts.meta`)의 `.meta` 파일이 `game/assets/scripts/logic/spell/` 아래 자동 생성되었는지 확인한다.
- [ ] `game/assets/prefabs/SpCrystal.prefab`을 에디터에서 열어 프리팹 루트 이름이 `SpCrystal`이고 추가 경고가 없는지 확인한다.
- [ ] 에디터 스크립트 컴파일 완료 후 콘솔에 TypeScript·임포트 오류와 `Missing Script` 경고가 0건인지 확인한다.
- [ ] 기존 플레이 씬(`main.scene`)을 한 번 열어 기존 동작과 씬 직렬화 참조에 영향이 없는지 확인한다(16종 데이터·레거시 전환은 후속 `F186b2` 범위).
