# F186b2a 마법 16종 데이터 개편 및 레거시 `EnhancementLogic` 전환 계획

- **작성일:** 2026-12-29
- **브랜치:** `feat/f186b2-spells-migration`
- **상태:** 완료 (2026-12-30, 사용자 결정 D1·D2·D3 확정)
- **대상 항목:** `F186b2a` ([`next-up.md`](../next-up.md) §0 최우선 연속 후속 `F186b2`를 2분할한 1/2 — 전체 `F186a1·F186a2·F186b1·F186b2a·F186b2b·F186c·F186d` 7분할 중 4/7, 선행 `F186b1` 완료)
- **정본:** [`planning/mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) — §5 `spells.json` 16종 스키마 계약을 실제 데이터·`ISpellData`·런타임에 반영하고 §6 분할 표를 `F186b2a`·`F186b2b`로 동기화한다. ([`planning/magic-system-mage.md`](../../planning/magic-system-mage.md) 본문 교체와 `B1`·`B8` 백로그 마감은 연속 후속 `F186b2b`에서 수행한다.)
- **독립 코드 리뷰어:** `gpt` 확정 (`node .claude/workflow.mjs set-reviewer gpt` 기록 완료)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

`F186b1`에서 1~4서클 16종 마법과 가변 잔가지·스냅샷·보조 4종 안전 가드를 계산하는 순수 코어(`GrowthStatLogic`·`EconomyLogic`·`SupportSpellLogic`·`GrowthValidationLogic`)를 완성했다. 그러나 실제 게임 데이터와 런타임은 여전히 구 뱀서라이크 5종 마법과 구 3트랙 카드 강화 시스템에 묶여 있다.

1. **데이터·타입 이원화:** [`spells.json`](../../../game/assets/resources/data/spells.json)은 구 5종(`fireball` 1티어·`ice_missile`·`lightning_bolt` 1티어 투사체·`frost_nova` 3티어·`inferno` 2티어)만 담고 있고, [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)는 구 `ISpellData`(등급 `tier`·`allowsProjectileCount`)와 신 `IGrowthSpellData`(서클 `circle`·`subUpgrades`·`supportConfig`)가 이원화돼 있다.
2. **구 `EnhancementLogic`과 이중 배율 위험:** [`GrowthStatProvider.ts`](../../../game/assets/scripts/systems/GrowthStatProvider.ts)가 여전히 구 `EnhancementLogic`을 감싸 배율(`damageFactor`·`projectilePenaltyFactor`)을 따로 공급하고, [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts)가 이를 기본 수치에 다시 곱한다. 새 `GrowthStatLogic.computeSpellRuntimeStats`는 이미 전역·잔가지·페널티가 반영된 최종값(`effDamage`·`effCooldown` 등)을 산출하므로, 호출 경계를 완제품 소비로 바꾸지 않으면 이중 배율 적용과 `damage === 0` 보조 마법 나눗셈 오류가 발생한다.
3. **미구현 패턴 7종 발사 누수 및 신규 마법 필드 불일치:** [`SpellPatternLogic.ts`](../../../game/assets/scripts/logic/spell/SpellPatternLogic.ts)의 `default` 분기가 미구현 패턴 7종(`pierce`·`moving_orb`·`beam`·`targeted_drop`·`storm_zone`·`chain`·`support_passive`)을 `directionalPlan`으로 흘려보내 `projectileSpeed: undefined` 탄환을 발사하거나 `cooldown: 0` 보조 마법으로 매 프레임 루프를 돌릴 위험이 있다. 또한 `frost_nova`는 신규 스키마에서 `effectRadius: 150`과 확정 슬로우(`100%, 2.5s`)를 쓰는데 현 `SpellCaster._castNova`와 [`VfxLab.ts`](../../../game/assets/scripts/components/lab/VfxLab.ts)는 구 `explosionRadius`만 읽어 발동이 멈추고 슬로우도 적용되지 않는다. `F186b1` 픽스처에서 빠져 있던 `fireball`·`flame_ring`·`ice_lance`의 `projectileRadius`도 보완하지 않으면 `flame_ring` 오브 크기 계산에서 `NaN`이 발생한다.
4. **구 카드 잔재 및 가드 상충:** `EnhancementLogic.ts`를 제거하면 [`ko.json`](../../../game/assets/resources/i18n/ko.json)·[`en.json`](../../../game/assets/resources/i18n/en.json)의 `card.spell_upgrade.name`·`card.category_upgrade.name`이 사용처를 잃어 [`I18nKeyGuard.test.ts`](../../../tests/game/shared/I18nKeyGuard.test.ts)가 고아 키로 실패하고, 반대로 삭제하면 [`RemovedCardSystemGuard.test.ts`](../../../tests/game/shared/RemovedCardSystemGuard.test.ts)("P-3a 전까지 4키 유지")가 실패하는 상충이 발생한다.

### 1.2 분할 및 정리 범위 대안 비교 (D1·D2 확정)

코드 전수 조사 결과, `spells.json` 16종 개편·`ISpellData` 통합·`EnhancementLogic` 삭제·i18n/가드/실험실 전환은 TypeScript 컴파일과 영구 CI 가드 테스트로 묶인 원자 집합이다. 이를 억지로 쪼개면 임시 이중 어댑터를 만들었다 바로 지워야 한다. 반면 8슬롯 동적 확장(`LoadoutLogic`·`HudController`), `FireSchedulerLogic` 잔여 쿨다운 조회·차감, `Projectile` 단일 명중 시전별 공유 상태(`B1` 후속탄 15%·시전당 적 1회 CC), 구 정본 [`magic-system-mage.md`](../../planning/magic-system-mage.md) 본문 교체와 백로그 `B1`·`B8` 마감은 완전히 독립된 관심사로 분리할 수 있다.

| 결정 | 채택안 | 기각안과 기각 사유 |
|---|---|---|
| **D1. PR 분할** | **`F186b2a` + `F186b2b` 2분할 (채택):** 이번 PR(`F186b2a`)은 16종 데이터·`ISpellData` 통합·`EnhancementLogic` 제거·미구현 패턴 차단·런타임/실험실/i18n/테스트 전환에 집중한다. 신규 전투 메커니즘 3종과 정본 교체·백로그 마감은 바로 다음 `F186b2b`로 분리한다 | `F186b2` 단일 PR 유지(기각): 프로덕션 22~24개·테스트 17개·480줄 정본 교체가 한 PR에 섞여 리뷰 누락과 컨텍스트 35% 초과 위험이 큼 |
| **D2. 구 카드 잔재 정리** | **구 카드 타입·키·가드 완전 정리 (채택):** `SpellTier`·`UpgradeOption`·`UpgradeTrack`·`IUpgradeEffect`·`ICardEffect`·`ICardData` 6종과 `card.*_upgrade.*` 4키·미사용 `upgrade.{projectile_count,range,duration}` 3키를 제거하고, 임시 결과 화면(`ResultStatsLogic`·`ResultController`)과 `FontProbe`·`RemovedCardSystemGuard`를 새 계약으로 마감한다 | 최소 호환 유지(기각): `card.*.desc`와 `UpgradeOption`이 반쪽짜리로 남아 후속 `F188`·`F190`에 정리 부채가 이어짐 |

### 1.3 성공 기준

1. [`spells.json`](../../../game/assets/resources/data/spells.json)이 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2 정본 기준 1~4서클 16종을 모두 담고, `fireball`(`projectileRadius: 8`)·`flame_ring`(`projectileRadius: 14`, `orbGap: -0.1`)·`ice_lance`(`projectileRadius: 8`)의 누락 반경이 명시돼 `buildSaveSpellCatalog(spells)`가 `ok: true`를 반환한다.
2. [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)에서 `IGrowthSpellData`를 `ISpellData`로 단일 통합하고 구 카드 전용 타입 6종(`SpellTier`·`UpgradeOption`·`UpgradeTrack`·`IUpgradeEffect`·`ICardEffect`·`ICardData`)을 제거한다.
3. `game/assets/scripts/logic/spell/EnhancementLogic.ts`와 `EnhancementLogic.ts.meta`(씬·프리팹 전체/압축 UUID 참조 0건 확인 완료)를 `git rm`으로 동반 삭제한다.
4. [`SpellPatternLogic.ts`](../../../game/assets/scripts/logic/spell/SpellPatternLogic.ts)의 `isImplementedSpellPattern`과 `buildFirePlan`이 미구현 패턴 7종(`pierce`·`moving_orb`·`beam`·`targeted_drop`·`storm_zone`·`chain`·`support_passive`)을 명시적으로 차단(`[]` 반환)하고, [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts)는 미구현 패턴 시전을 생략하면서 쿨다운을 소모하지 않고 마법 ID당 1회만 경고 로그를 남긴다.
5. [`GrowthStatProvider.ts`](../../../game/assets/scripts/systems/GrowthStatProvider.ts)가 `GrowthStatLogic.computeSpellRuntimeStats` 기반 `getSpellRuntimeStats`와 `applyRoundSnapshot`을 제공하고, `applyDebugSeed`가 0값 시드 비동기 로드 시 기존 적용 시드를 덮어쓰지 않는 병합 규칙을 지킨다. [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts)는 완제품 `eff*` 값만 소비해 이중 배율을 차단하고, `frost_nova` 반경(`effEffectRadius`)과 확정 슬로우(`100%, 2.5s`)·`flame_ring` 오브 크기 폴백·시작 마법 `['fire_bolt']`(`main.scene` 포함)을 정상 동작시킨다.
6. [`ko.json`](../../../game/assets/resources/i18n/ko.json)·[`en.json`](../../../game/assets/resources/i18n/en.json)이 16종 `spell.<id>.name`과 `upgrade.{damage,cooldown}`으로 정합하고 구 카드 키 4종과 미사용 옵션 키 3종이 제거되며, [`I18nKeyGuard.test.ts`](../../../tests/game/shared/I18nKeyGuard.test.ts)·[`RemovedCardSystemGuard.test.ts`](../../../tests/game/shared/RemovedCardSystemGuard.test.ts)·`ScriptsStructureGuard`·`SpAndGrowthManagersGuard`·`GrowthStatLogic.test.ts`(실제 `spells.json` 16종 128조합 직결)를 포함한 전체 테스트와 `pnpm wf verify`, `check-links`, `check-docs`가 통과한다.
7. 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#6-f186a1d-구현-분할-경계와-후속-핸드오프) §6 분할 표를 `F186b2a`·`F186b2b`로 동기화한다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)):** `§0` 최우선 항목 `F186b2`를 `F186b2a`(진행중)와 `F186b2b`(대기, 핸드오프 링크 등록)로 분리 동기화했다.
- **보관 백로그 키워드 검색:** [`backlog.md`](../backlog.md)의 `B1`(곱연산 발사체 페널티·후속탄 `15%/20%`)과 `B8`(`fireball` 폭발 중복 제거 및 페널티 면제)은 본 슬라이스에서 `spells.json`·`GrowthStatProvider`·`SpellCaster` 배선을 완료하고, `Projectile` 단일 명중 후속탄 `15%` 및 시전당 적 1회 CC 실연결까지 끝나는 연속 후속 `F186b2b`에서 완료 아카이브로 닫는다. `D2`(`DataManager` 스키마 검증, `F186d`)·`F181`(본편 단독 `§` 정리)·`F173`(`roundDurationSec` 이관, `F186c`)·`F191`(미구현 패턴 7종 전투 구현)은 범위 밖이다.
- **범위 밖 (비목표):**
  - 8슬롯 동적 확장(`LoadoutLogic`·`HudController`), `FireSchedulerLogic` 잔여 쿨다운 조회·차감, `Projectile` 단일 명중 시전별 공유 상태(`multiHitDamageRatio`·`markCastStatusTarget`), [`magic-system-mage.md`](../../planning/magic-system-mage.md) 본문 교체 및 백로그 `B1`·`B8` 종료(**연속 후속 `F186b2b`**, §6 핸드오프 참조)
  - 미구현 패턴 7종의 실제 전투·VFX·투사체 구현(`F191`)
  - `result.scene` 정식 정산 개편(`F190`) — 본 슬라이스는 임시 결과 화면(`ResultStatsLogic`·`ResultController`)이 `UpgradeOption` 없이 정상 동작하도록 최소 전환만 수행한다.

---

## 2. 변경 파일과 의존성 경계

| 영역 | 파일 | 구분 | 핵심 역할 |
|---|---|---|---|
| **데이터·i18n** | `game/assets/resources/data/spells.json` | 수정 | 1~4서클 16종 전면 개편(`projectileRadius`·`orbGap` 명시 포함) |
| | `game/assets/resources/data/debug-enhancements.json` | 수정 | 신규 잔가지(`spellSubLevels`·`attackLv`·`castSpeedLv`) 0 템플릿 전환 |
| | `game/assets/resources/i18n/ko.json` · `en.json` | 수정 | 16종 `spell.<id>.name` 정합(`inferno` 제거 + 12종 추가), `card.*_upgrade.*` 4키·미사용 `upgrade.*` 3키 제거 |
| **타입·코어 로직** | `game/assets/scripts/data/GameTypes.ts` | 수정 | `ISpellData` 단일 통합(`IGrowthSpellData` 흡수), 구 카드 타입 6종 제거, `GameResult.spells[].circle` 전환 |
| | `game/assets/scripts/logic/spell/EnhancementLogic.ts` (+ `.meta`) | **삭제** | `git rm` 동반 삭제(씬·프리팹 UUID 참조 0건 검증 완료) |
| | `GrowthStatLogic.ts` · `EconomyLogic.ts` · `SupportSpellLogic.ts` · `GrowthValidationLogic.ts` | 수정 | `IGrowthSpellData` → `ISpellData` 1줄 타입명 치환(로직 변경 0줄) |
| | `game/assets/scripts/logic/spell/SpellPatternLogic.ts` | 수정 | `isImplementedSpellPattern` 추가, 미구현 패턴 7종 명시 차단(`[]`), 선택 필드 안전 기본값(`?? 0`) |
| | `game/assets/scripts/logic/spell/DebugEnhancementSeed.ts` | 수정 | 구 3트랙 시드 → `spellSubLevels`·`attackLv`·`castSpeedLv` 순수 파서 전환(`SaveLogic` 상수 재사용) |
| **시스템·컴포넌트** | `game/assets/scripts/systems/GrowthStatProvider.ts` | 수정 | `EnhancementLogic` 제거, `getSpellRuntimeStats`(`WeakMap` 캐시)·`applyRoundSnapshot`·병합형 `applyDebugSeed`·`resultSpellSnapshots` 전환 |
| | `game/assets/scripts/components/spell/SpellCaster.ts` | 수정 | 완제품 `eff*` 소비(이중 배율 차단), 미구현 패턴 차단·1회 경고, `frost_nova` 반경+슬로우, `flame_ring` 오브 크기 폴백, `startingSpellIds = ['fire_bolt']` |
| | `game/assets/scenes/main.scene` | 수정 | `SpellCaster.startingSpellIds` `"fireball"` → `"fire_bolt"` (`:4122-4123` 1건) |
| **UI·실험실** | `SpellIconRowLogic.ts` · `ResultStatsLogic.ts` · `ResultController.ts` | 수정 | `tier` → `circle`, `UpgradeOption` → `'damage' | 'cooldown'` 전환 |
| | `LabPort.ts` · `LabRuntime.ts` · `VfxRecipeLogic.ts` · `VfxLab.ts` · `FontProbe.ts` | 수정 | `subUpgrades` 기반 `maxLoadSeed`, `inferno`→`flame_ring`·`lightning_bolt`→`spark`, `frost_nova.effectRadius`, `FontProbe._tallestCard` 구 카드 키 제거 |
| **정본·문서** | `docs/planning/mvp-rewards-save.md` | 수정 | §6 분할 표 `F186b2a`·`F186b2b` 동기화 |
| **테스트** | 기존 15종(삭제 2 · 개명/전환 13) + `growthTestFixtures.ts`·`GrowthStatLogic.test.ts`·`EconomyLogic.test.ts` | 수정/삭제 | 실 `spells.json` 16종 128조합 직결, 구 카드/가드·실험실·패턴·결과 화면 테스트 정합 |

**신규 `.ts` 파일 수:** **0건** (신규 `.meta` 생성 필요 없음, 기존 `EnhancementLogic.ts.meta`만 `git rm` 삭제).

**의존성 방향 (단방향 DAG, Rollup 순환 경고 0건 유지):**
```
LabPort.ts (외부 import 0건 불변 유지)
GameTypes.ts (ISpellData 단일 계약, 구 카드 타입 0건)
   ▲                       ▲                       ▲
SaveLogic.ts        SpellPatternLogic.ts    GrowthStatLogic.ts / EconomyLogic.ts / SupportSpellLogic.ts
   ▲                       ▲                       ▲
DebugEnhancementSeed.ts    │              GrowthStatProvider.ts (WeakMap 캐시 · 스냅샷/시드 공급)
                           └───────────┬───────────┘
                                 SpellCaster.ts (eff* 완제품 소비 · 미구현 패턴 차단)
```

---

## 3. 모듈별 상세 구현 사양

### 3.1 `spells.json` 16종 · `GameTypes.ts` 단일 통합 · `EnhancementLogic` 제거

> **쉬운 풀이:** 구 5종 마법 목록을 1~4서클 16종 마법으로 전면 교체하고, 두 개로 나뉘어 있던 마법 데이터 설계도를 하나로 합치며 더 이상 쓰지 않는 구 카드 강화 계산기와 타입을 완전히 걷어낸다.

- **`game/assets/resources/data/spells.json`:** [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#22-14서클-16종-마법-명세표) §2.2 16종과 [`growthTestFixtures.ts`](../../../tests/game/spell/growthTestFixtures.ts) 기준 스키마를 반영하되, 실제 충돌·오브 렌더링에 필수인 반경 필드를 누락 없이 기입한다.
  - `fireball`: `"projectileRadius": 8` 추가 (기존 `spells.json` 기준값 보존, 미기입 시 충돌 반경 `0` 방지)
  - `flame_ring`: `"projectileRadius": 14`, `"orbGap": -0.1` 추가 (구 `inferno` 궤도 크기·겹침 간격 계승, 미기입 시 `NaN` 방지)
  - `ice_lance`: `"projectileRadius": 8` 추가 (`F191` 관통 투사체 구현 시 일관된 충돌 반경 보장)
  - `fire_bolt`는 `unlockSpCost: 0`, `requiredSpellBookId` 없음, `memorizeCost: 2`, `circle: 1`로 세이브 시작 마법 불변식(`mvp-rewards-save.md` §5.2)을 충족한다.
- **`GameTypes.ts`:**
  - 기존 구 `ISpellData`(L112-176)를 제거하고 기존 `IGrowthSpellData`(L527-568)를 유일한 `ISpellData`로 승격한다. (`GrowthStatLogic.ts`·`EconomyLogic.ts`·`SupportSpellLogic.ts`·`GrowthValidationLogic.ts`의 import와 시그니처도 `ISpellData`로 치환한다.)
  - 구 카드 전용 타입 6종(`SpellTier`, `UpgradeOption`, `UpgradeTrack`, `IUpgradeEffect`, `ICardEffect`, `ICardData`)을 제거한다.
  - `GameResult.spells` 항목의 `tier: number`를 `circle: number`로 전환한다.
- **`EnhancementLogic.ts` (+ `.meta`) 삭제:**
  - 씬·프리팹 전체에서 전체 UUID(`8c050933-2a9e-4ed3-b1d9-1b19b6b36637`)와 압축 UUID(`8c050kzKp5O07HZGxm2s2Y3`) 참조가 0건임을 확인했다. 구현 단계에서 `git rm game/assets/scripts/logic/spell/EnhancementLogic.ts game/assets/scripts/logic/spell/EnhancementLogic.ts.meta`로 짝을 함께 삭제한다(`ScriptsStructureGuard` 고아 `.meta` 0건 규칙 준수).

### 3.2 `SpellPatternLogic.ts` — 미구현 패턴 7종 명시 차단

> **쉬운 풀이:** 아직 전투 동작을 만들지 않은 신규 7개 패턴(보조 패시브·관통·광선·장판·연쇄 등)이 옛 직선 발사 코드로 잘못 빠져 빈 총알을 쏘는 사고를 원천 차단한다.

- `export function isImplementedSpellPattern(pattern: SpellPattern): boolean`을 추가해 현재 구현된 패턴 3종(`SpellPattern.Directional`, `SpellPattern.Nova`, `SpellPattern.Orbit`)만 `true`를 반환하도록 단일 진실 함수를 둔다.
- `buildFirePlan(spell: ISpellData, ctx: FireContext): ShotSpec[]`:
  - `SpellPattern.Directional` → `directionalPlan(spell, ctx)` (단, `projectileSpeed`/`projectileRadius`는 `?? 0`으로 안전 정규화)
  - `SpellPattern.Nova`, `SpellPattern.Orbit` → `[]`
  - **신규 미구현 7종 명시 차단:** `SpellPattern.Pierce`, `SpellPattern.MovingOrb`, `SpellPattern.Beam`, `SpellPattern.TargetedDrop`, `SpellPattern.StormZone`, `SpellPattern.Chain`, `SpellPattern.SupportPassive` → 모두 명시적으로 `return []`
  - `default` → 기존 데이터 누락(`undefined`/미지 문자열) 폴백 계약은 `directionalPlan`을 유지하되 `speed`/`radius`가 유한 양수일 때만 발사하거나 `?? 0`으로 크래시 없이 처리한다(`SpellPatternEngine.test.ts` 폴백 검증 유지).

### 3.3 `DebugEnhancementSeed.ts` · `GrowthStatProvider.ts` — 신규 잔가지 시드와 완제품 런타임 스탯 공급

> **쉬운 풀이:** 개발자·실험실이 마법 강화 상태를 미리 넣어 테스트할 때도 새 잔가지(Lv.0~5)·본체(공격/시전속도 Lv.0~20) 방식을 쓰게 바꾸고, `GrowthStatProvider`가 이미 모든 배율이 계산된 최종 스탯을 캐시해 `SpellCaster`에 전달한다.

- **`DebugEnhancementSeed.ts` & `debug-enhancements.json`:**
  - 구 `individual`/`category`/`global`과 `UpgradeOption`/`UpgradeTrack`/`UPGRADE_CAP` 의존을 제거하고 `SaveLogic.ts`의 `MAX_SPELL_SUB_LV (5)`·`MAX_BODY_STAT_LV (20)`를 재사용한다.
  - 신규 시드 인터페이스 `IDebugEnhancementSeed`:
    - `spellSubLevels?: Record<string, Record<string, number>>` (허용 키 8종 `SpellSubUpgradeKey`, 금지 키 `__proto__`/`constructor`/`prototype` 차단, 정수 `0..5` 클램프, `0`은 미시드로 제외)
    - `attackLv?: number` (정수 `0..20` 클램프, `0`은 미시드)
    - `castSpeedLv?: number` (정수 `0..20` 클램프, `0`은 미시드)
  - `parseDebugEnhancementSeed(raw)`는 `{ subLevels: DebugSubLevelOp[]; attackLv: number; castSpeedLv: number }`를 반환한다.
  - `debug-enhancements.json`은 16종 중 대표/전체 마법의 허용 잔가지와 `attackLv: 0`, `castSpeedLv: 0`을 담은 0 템플릿으로 갱신한다.
- **`GrowthStatProvider.ts`** (클래스명·`@ccclass('GrowthStatProvider')`·`static instance`·`.meta` UUID 불변 유지):
  - 내부 상태: `_roundSnapshot: IRoundStatSnapshot | null`, `_spellSubLevels: Record<string, Record<string, number>>`, `_attackLv = 0`, `_castSpeedLv = 0`, `_runtimeCache = new WeakMap<ISpellData, ISpellRuntimeStats>()`.
  - `applyRoundSnapshot(snapshot: IRoundStatSnapshot | null): void`: `F188`/`F189` 로비 출격 스냅샷 주입용 진입점. `_roundSnapshot` 갱신 및 캐시 초기화.
  - `applyDebugSeed(raw: IDebugEnhancementSeed | null | undefined): void`:
    - **비동기 로드 덮어쓰기 방지:** `start()`에서 DEV용 0-템플릿 `debug-enhancements.json`이 비동기로 늦게 로드되더라도, 먼저 적용된 실험실 `maxLoadSeed`나 라운드 스냅샷을 지우지 않도록 유효한 양수 항목(`ops.subLevels.length > 0 || ops.attackLv > 0 || ops.castSpeedLv > 0`)이 있을 때만 병합(`Math.max`)하고 캐시를 무효화한다.
  - `getSpellRuntimeStats(spell: ISpellData): ISpellRuntimeStats`:
    - `_roundSnapshot`에 `hasOwn(_roundSnapshot.spells, spell.id)`가 있으면 스냅샷 값을 반환한다.
    - 아니면 `_runtimeCache`에서 조회하고, 미스 시 `computeSpellRuntimeStats(spell, this._spellSubLevels[spell.id], 1 + this._attackLv * 0.05, 1 + this._castSpeedLv * 0.03)`를 계산해 캐싱 후 반환한다(매 프레임 객체 할당 0건).
  - `resultSpellSnapshots(ownedIds: string[]): ResultSpellSnapshot[]`:
    - `getSpellRuntimeStats(spell)`로 계산한 `effDamage`/`effCooldown`과 `_attackLv`/`_castSpeedLv`/잔가지 `damage`·`cooldown` 레벨로 임시 결과 화면 스냅샷을 생성한다(`damage === 0` 또는 `cooldown === 0` 보조 마법은 배율 `1`로 안전 방어).

### 3.4 `SpellCaster.ts` & `main.scene` — 이중 배율 차단, `frost_nova`/`flame_ring`/`fire_bolt` 보정

> **쉬운 풀이:** 마법 시전기가 계산된 최종 수치만 그대로 쓰게 바꿔 피해가 두 번 곱해지는 사고를 막고, 3서클 프로스트 노바가 새 반경(150)으로 터지며 슬로우를 걸고 시작 마법이 파이어 볼트로 발사되게 맞춘다.

- **시작 마법 통일:** `SpellCaster.ts` 기본값 `startingSpellIds = ['fire_bolt']`와 `game/assets/scenes/main.scene:4122-4123`의 `"startingSpellIds": ["fire_bolt"]`를 함께 변경한다(`SaveLogic.DEFAULT_STARTING_SPELL_ID`와 일치).
- **미구현 패턴 차단:** `update()` 루프에서 `isImplementedSpellPattern(spell.pattern)`이 `false`이면 조준·쿨다운 소모 없이 즉시 `continue`하고, 인스턴스 내부 `_warnedUnsupportedSpells: Set<string>`으로 마법 ID당 1회만 `console.warn`을 출력한다(`onDestroy`에서 `clear`).
- **완제품 `ISpellRuntimeStats` 직접 소비 (이중 배율 차단):**
  - `Nova`(`_castNova`): `radius = stats.effEffectRadius > 0 ? stats.effEffectRadius : stats.effExplosionRadius` (`<= 0`이면 중단), 피해 `stats.effDamage`, 적중 대상마다 `takeDamage(damage)` 후 `spell.onHitStatus`가 있고 대상이 유효·활성이며 `shouldApplyControl(Math.random(), s.chance)`를 통과하면 `applyControl(STATUS_KIND_STRENGTH[s.kind], stats.effStatusDurationSec)`를 적용한다(`frost_nova` 확정 슬로우 `100%, 2.5s` 반영).
  - `Orbit`(`_castOrbit`): `count = stats.effProjectileCount` (`<= 0`이면 중단), `orbSize = (spell.projectileRadius ?? ORB_VFX_BASE_RADIUS) * stats.rangeMultiplier`, `damage = stats.effDamage`, `lifetime = stats.effLifetimeSec`.
  - `Directional`: `plan = buildFirePlan(spell, { aimX: aim.x, aimY: aim.y, count: stats.effProjectileCount })`, `plan.length === 0`이면 중단, 이후 `this._scheduler.consume(id, stats.effCooldown)` 실행. `_buildExplosion(spell, stats)`는 `stats.effExplosionRadius`를, `_buildStatusEffect(spell, stats)`는 `stats.effStatusDurationSec`를 쓰고, `_spawnShot`은 `shot.damage * damageMult` 대신 `stats.effDamage`를 직접 `projectile.init`에 전달한다.
- **VFX 기준 반경 상수 유지:** `EXPLOSION_VFX_BASE_RADIUS = 70`·`NOVA_VFX_BASE_RADIUS = 120`·`ORB_VFX_BASE_RADIUS = 14`는 프리팹 원본 아트 기준이므로 유지해, `fireball`(105)과 `frost_nova`(150)의 커진 판정 반경에 맞춰 VFX 스케일이 자동으로 비례 확대되게 한다.

### 3.5 UI(`SpellIconRowLogic`·`ResultStatsLogic`·`ResultController`) · 실험실 · i18n · 가드 테스트

> **쉬운 풀이:** HUD 아이콘·임시 결과 화면·VFX/폰트 실험실·다국어 파일과 자동 가드 테스트가 모두 새 16종 마법과 서클 체계에 맞도록 정리하고, 삭제된 카드 시스템의 흔적을 완전히 지운다.

- **`SpellIconRowLogic.ts`:** `s.tier` → `s.circle` 전환(서클 오름차순 정렬 및 `"F1"`..`"S4"` 라벨 유지).
- **`ResultStatsLogic.ts` & `ResultController.ts`:** `UpgradeOption` import를 제거하고 `ResultUpgradeOption = 'damage' | 'cooldown'` 문자열 유니온으로 전환하며 `ResultSpellSnapshot.tier`를 `circle`로 바꾼다. `ResultController._upgradeLine`은 `'upgrade.damage'`/`'upgrade.cooldown'`을 유지한다.
- **실험실 5파일:**
  - `LabPort.ts`(외부 import 0건 유지): `ILabSpellRef.allowsProjectileCount` → `readonly subUpgrades: readonly string[]`, `ILabEnhancementSeed` → `{ spellSubLevels?: Record<string, Record<string, number>>; attackLv?: number; castSpeedLv?: number }`.
  - `VfxRecipeLogic.ts`: `EnhancementLogic`·`UpgradeOption` import 제거, `SaveLogic.MAX_SPELL_SUB_LV` import, `COMPARE_SPELLS`의 `na: ['flame_ring']`·`ba: ['ice_missile', 'spark']` 갱신, `maxLoadSeed`가 `subUpgrades.includes('projectileCount')`인 마법에 `{ projectileCount: MAX_SPELL_SUB_LV }` 시드를 생성하도록 전환.
  - `LabRuntime.ts`: `MEASURE_SPELL_IDS = ['fireball', 'ice_missile', 'spark', 'frost_nova', 'flame_ring']` (구현된 5종 대표로 기존 5개 부하 조건 유지).
  - `VfxLab.ts:824-828`: `frost_nova`의 `effectRadius ?? explosionRadius ?? 120`, `flame_ring`의 `orbitRadius ?? 80`·`rotationSpeedDeg ?? 180` 참조.
  - `FontProbe.ts:619-634`: `_tallestCard()`가 삭제된 `card.*_upgrade.desc` 키와 `inferno`를 참조하지 않고, 16종 마법 이름(`spell.<id>.name`)·4분류(`category.*`)·`upgrade.{damage,cooldown}`으로 인라인 측정 문자열(`${spell} ${option} +1레벨`, `${category} 마법 ${option} +1레벨`)을 조합한다.
- **i18n (`ko.json`·`en.json`) & 2종 가드 테스트:**
  - `spell.<id>.name` 16종 완성(`inferno` 제거 + 신규 12종 추가: `fire_bolt` 파이어 볼트/Fire Bolt, `spark` 스파크/Spark, `double_cast` 더블 캐스팅/Double Cast, `flame_ring` 플레임 링/Flame Ring, `ice_lance` 아이스 랜스/Ice Lance, `ball_lightning` 볼 라이트닝/Ball Lightning, `mana_shield` 마나 쉴드/Mana Shield, `arcane_mark` 마법 표식/Arcane Mark, `flame_pillar` 화염 기둥/Flame Pillar, `frost_field` 서리 지대/Frost Field, `chain_lightning` 체인 라이트닝/Chain Lightning, `sages_eye` 현자의 눈/Sage's Eye).
  - `card.spell_upgrade.{name,desc}`, `card.category_upgrade.{name,desc}` 4키와 미사용 `upgrade.{projectile_count,range,duration}` 3키를 `ko.json`·`en.json`에서 삭제한다.
  - `I18nKeyGuard.test.ts`: `CARD_LABEL_OPTIONS` import 제거, 현재 실제 렌더 중인 `options: ['damage', 'cooldown']` 지정.
  - `RemovedCardSystemGuard.test.ts`: `card.*_upgrade.*` 4키를 `REMOVED_KEYS` 16종에 편입, `forbiddenModules`에 `'EnhancementLogic'` 추가, 구 카드 타입 6종(`SpellTier`·`UpgradeOption`·`UpgradeTrack`·`IUpgradeEffect`·`ICardEffect`·`ICardData`) 0건 AST 검증 추가, `FontProbe._tallestCard`가 `card.*_upgrade.desc`와 `inferno`를 참조하지 않음을 검증.

---

## 4. 엔지니어링 리뷰 점검 (`gstack-plan-eng-review`)

### 4.1 데이터 흐름과 프로덕션 실패 모드

| 실패 모드 | 위험 | 방어 경로 | 테스트 커버리지 |
|---|---|---|---|
| `flame_ring`/`fireball` `projectileRadius` 누락 | `orbSize = NaN` 또는 발사체 반경 `0` | `spells.json` 명시값 + `SpellCaster` `?? ORB_VFX_BASE_RADIUS`·`SpellPatternLogic` `?? 0` | 실 `spells.json` sanity 테스트 + `SpellPatternEngine`·`GrowthStatLogic` 테스트 |
| `frost_nova` `effectRadius` 미조회·슬로우 누락 | 3서클 노바 미발동·CC 증발 | `_castNova` `effEffectRadius \|\| effExplosionRadius` + `shouldApplyControl`/`applyControl` | `FrostNova.test.ts` + 실 `spells.json` 필드 검증 |
| 미구현 7종 패턴 `default` 폴백 누수 | 보조 패시브 매 프레임 NaN 탄환·콘솔 도배 | `isImplementedSpellPattern` + `buildFirePlan` 7종 명시 `[]` + `SpellCaster` 1회 경고·쿨다운 미소모 | `SpellPatternEngine.test.ts` 7종 전수 `[]` 검증 |
| `GrowthStatProvider` 이중 배율 / 0값 시드 레이스 | 피해 2중 곱셈, `damage=0` 나눗셈 `NaN`, 0-템플릿이 `maxLoadSeed` 덮어씀 | `SpellCaster` 완제품 `eff*` 소비, `applyDebugSeed` 양수 병합, `resultSpellSnapshots` 0분모 방어 | `DebugEnhancementSeed.test.ts` · `GrowthStatLogic.test.ts` · `ResultStats.test.ts` |
| 구 카드 키·타입·고아 `.meta` 불일치 | `I18nKeyGuard`·`RemovedCardSystemGuard`·`ScriptsStructureGuard` 실패 | D2 일괄 정리 + `EnhancementLogic.ts`/`.meta` `git rm` 동반 삭제 | 3종 가드 테스트 영구 CI 게이트 |

### 4.2 테스트 전환 맵 (총 18개 파일)

- **삭제 (2개 — 구 `EnhancementLogic` 전용 테스트, `GrowthStatLogic.test.ts`가 대체):**
  - `tests/game/spell/SpellEnhancementFramework.test.ts`
  - `tests/game/spell/ProjectileCount.test.ts`
- **신규/직결 검증 강화 (`GrowthStatLogic.test.ts` · `growthTestFixtures.ts` · `EconomyLogic.test.ts`):**
  - `growthTestFixtures.ts`의 `MVP_SPELLS` 대신 실제 `game/assets/resources/data/spells.json`을 직접 로드해 16종 × 8잔가지 = 128조합(51 허용 / 77 금지), `buildSaveSpellCatalog(spells).ok === true`, `fire_bolt` 시작 마법 불변식, `directional`/`orbit`/`pierce` `projectileRadius > 0`, `nova` `effectRadius > 0`을 실데이터로 단언한다.
- **전환 (13개):**
  - `DebugEnhancementSeed.test.ts`: 신규 `spellSubLevels`·`attackLv`·`castSpeedLv`·금지 키·0값 미시드·상한 클램프(`5`/`20`) 테스트로 전면 전환
  - `SpellPatternEngine.test.ts`: `ISpellData` 통합 픽스처 갱신 + `isImplementedSpellPattern` 및 미구현 7종(`pierce`·`moving_orb`·`beam`·`targeted_drop`·`storm_zone`·`chain`·`support_passive`) `[]` 차단 검증 추가
  - `FrostNova.test.ts`: 구 `EnhancementLogic` 카드 테스트 제거 → `GrowthStatLogic.computeSpellRuntimeStats` 기반 `frost_nova`(실 `spells.json` `effectRadius: 150`, 확정 슬로우 `100%/2.5s`, `range`/`duration` 잔가지) 검증으로 전환
  - `Inferno.test.ts` → `FlameRing.test.ts`(개명 또는 내용 전환): 구 `EnhancementLogic` 카드 테스트 제거 → 실 `spells.json` `flame_ring`(`orbit`, `projectileRadius: 14`, `orbGap: -0.1`, `projectileCount`/`duration` 잔가지 + `OrbitLogic` 연동) 검증으로 전환
  - `MagicExplosion.test.ts` · `MagicCc.test.ts` · `MagicSlow.test.ts`: 전반 순수 로직(`selectExplosionHits`·`StatusEffectLogic`) 테스트는 100% 보존하고, 후반 구 `EnhancementLogic` 카드 테스트만 `GrowthStatLogic.computeSpellRuntimeStats`의 `fireball`(`B8` 면제+`range`)·`spark`(`duration`)·`ice_missile`/`frost_nova`(`duration`) 검증으로 교체
  - `SpellIconRow.test.ts`: `circle` 기반 `"F1"`..`"S4"` 정렬·라벨 전환
  - `ResultStats.test.ts`: `circle` 및 `'damage' | 'cooldown'` 문자열 옵션 전환
  - `I18nKeyGuard.test.ts` · `RemovedCardSystemGuard.test.ts`: D2 일괄 정리 계약 반영
  - `MagicEffectGate.test.ts` · `LabBoundaryAndCaster.test.ts`: `MEASURE_SPELL_IDS`·`COMPARE_SPELLS`(`flame_ring`·`spark`)·`subUpgrades` 기반 `maxLoadSeed` 전환

---

## 5. 설계 완료 후 PR 크기 재점검

- **변경 파일 수:** 프로덕션 수정 19개 + 삭제 1개(+ `.meta` 1개) + 씬 1개 + 정본 1개 (단, 4개 파일 `GrowthStatLogic`·`EconomyLogic`·`SupportSpellLogic`·`GrowthValidationLogic`은 `IGrowthSpellData` → `ISpellData` 단순 타입명 치환이고, `EnhancementLogic.ts` 413줄이 삭제된다).
- **예상 프로덕션 코드 증감:** 신규/수정 약 +360줄, 삭제 약 -540줄 → **순증감 약 -180줄** (코드 순감소, 신규 `.ts`/`.meta` 0건). 테스트 파일 18개(2개 삭제, 16개 수정)는 별도 집계.
- **관심사 수:** **1개** (`spells.json` 16종 개편 및 `ISpellData`·`EnhancementLogic` 레거시 컷오버).
- **판정:** `D1` 2분할을 통해 독립 가능한 신규 런타임 기능 3종과 480줄 정본 교체를 `F186b2b`로 분리했다. 남은 `F186b2a`는 컴파일·CI 가드 결합으로 더 쪼갤 경우 임시 어댑터만 늘어나는 최소 원자 집합이므로 **단일 유지(예외 승인 완료, D1)**한다.

---

## 6. 연속 후속 핸드오프 (`F186b2b` — 8슬롯·투사체 공유 상태·쿨다운 차감·정본 교체)

> `F186b2a` 병합 직후 다음 세션에서 [`next-up.md`](../next-up.md) `§0` 최우선 항목으로 바로 이어받는다.

- **대상 범위 (프로덕션 5파일 · 약 180줄 + 테스트 4파일 + 정본 1건 + 백로그 마감):**
  1. **8슬롯 동적 확장:** `LoadoutLogic.ts`(생성자 또는 `setMaxSlots(limit)`으로 `BASE_MEMORIZE_SLOTS(6)..8` 동적 한도 지원, 기본값 `6` 유지)와 `HudController.ts`(최대 8슬롯 프리팹 생성·활성 한도 표시 토글 및 `_spellRowKey`에 `maxSlots` 포함; `main.scene` `SpellSlotContainer` 2×4 물리 여유 확인 완료) + `MagicLoadoutCore.test.ts` 확장.
  2. **`FireSchedulerLogic` 잔여 쿨다운 조회·차감 API:** `getRemaining(id)`, `getAllRemaining()`, `setRemaining(id, sec)`(또는 `applyCooldownReductions`)를 추가해 `SupportSpellLogic.resolveSagesEyeReduction`과 연동할 수 있게 준비한다. 같은 프레임에 `0`으로 초기화된 마법은 다음 프레임 틱부터 발동하는 D2 프레임 계약을 유지한다 + `LoadoutRuntime.test.ts` 확장.
  3. **`Projectile` 단일 명중 시전별 공유 상태 (`B1` 15% 후속탄 · 시전당 적 1회 CC):** `ProjectileCastState` (`hitCounts: Map<number, number>`, `rolledStatusTargets: Set<number>`, `multiHitFollowupRatio?: number`)를 `SpellCaster`가 시전당 1회 생성해 해당 시전의 모든 발사체에 공유 전달한다. `Projectile._checkEnemyHit`·`_applyStatus`가 `enemy.spawnId`와 `GrowthStatLogic.multiHitDamageRatio`·`markCastStatusTarget`을 호출해, 같은 시전에서 동일 적에게 2발째부터 `15%` 피해(`fire_bolt`·`ice_missile`·`spark`·`ice_lance`)와 시전당 적 1회 상태이상 추첨을 실런타임에 적용한다 + 단위 테스트 추가.
  4. **정본 교체 및 백로그 마감:** [`docs/planning/magic-system-mage.md`](../../planning/magic-system-mage.md)의 구 v0.1 뱀서라이크 본문을 피벗 1~4서클 16종·효과 메커니즘 정본으로 교체(`mvp-combat-economy.md`와의 소유권 중복 없이 효과 메커니즘 중심으로 정리)하고, [`backlog.md`](../backlog.md)의 `B1`·`B8`을 `backlog-archive.md`로 완료 이관한다.

---

## Decision Ledger

### D1: `F186b2` 2분할 여부 (`F186b2a` 데이터·레거시 교체 + `F186b2b` 런타임 3종·정본 교체)
- **State:** approved
- **Actual answer:** A) `F186b2a` + `F186b2b` 2분할 (사용자 확정)
- **Accepted scope:** `F186b2a`는 16종 데이터·`ISpellData` 통합·`EnhancementLogic` 제거·미구현 패턴 차단·런타임/실험실/i18n/가드/테스트 전환과 `mvp-rewards-save.md` §6 동기화를 담당하고, `F186b2b`는 8슬롯·투사체 공유 상태·쿨차감·`magic-system-mage.md` 교체·`B1`/`B8` 마감을 맡는다.

### D2: 구 카드 시스템 잔재(`card.*_upgrade.*` · `UpgradeOption` · `ICardData`) 정리 범위
- **State:** approved
- **Actual answer:** A) 구 카드 타입 6종·i18n 키 4종(+ 미사용 옵션 키 3종)·`ResultStats`/`FontProbe`/`RemovedCardSystemGuard` 완전 정리 (사용자 확정)
- **Accepted scope:** 구 카드 전용 타입·키 0건 달성, 임시 결과 화면은 `'damage' | 'cooldown'` 및 `circle`로 전환.

### D3: 독립 코드 리뷰어 선택
- **State:** approved
- **Actual answer:** A) `gpt` (`codex exec`, `gpt-6.3-astra` high) (사용자 확정)
- **Accepted scope:** `node .claude/workflow.mjs set-reviewer gpt` 기록 완료.

---

## Implementation Tasks

- [x] **T1 (P1)** — 데이터·타입·레거시 제거: `spells.json` 16종 개편(`projectileRadius`/`orbGap` 포함), `GameTypes.ts` `ISpellData` 통합 및 구 카드 타입 6종 제거, 성장 4모듈 타입명 치환, `EnhancementLogic.ts`+`.meta` `git rm` 동반 삭제
  - Verify: `pnpm exec tsc --noEmit`
- [x] **T2 (P1)** — 패턴·시드·런타임 전환: `SpellPatternLogic.ts`(`isImplementedSpellPattern`·7종 차단), `DebugEnhancementSeed.ts`·`debug-enhancements.json`, `GrowthStatProvider.ts`(`WeakMap` 캐시·병합 시드·스냅샷), `SpellCaster.ts`(완제품 `eff*`·1회 경고·`frost_nova` 반경+슬로우·`flame_ring` 폴백·`fire_bolt`), `main.scene` 시작 마법 전환
  - Verify: `pnpm exec tsc --noEmit`
- [x] **T3 (P1)** — UI·실험실·i18n 정리: `SpellIconRowLogic.ts`·`ResultStatsLogic.ts`·`ResultController.ts`·`LabPort.ts`·`LabRuntime.ts`·`VfxRecipeLogic.ts`·`VfxLab.ts`·`FontProbe.ts`·`ko.json`·`en.json`
  - Verify: `pnpm exec vitest run tests/game/shared/I18nKeyGuard.test.ts tests/game/shared/RemovedCardSystemGuard.test.ts --reporter=dot`
- [x] **T4 (P1)** — 테스트 18종 전환 및 정본 §6 동기화: 구 테스트 2개 삭제, 실 `spells.json` 16종 128조합 직결, 나머지 13개 테스트 전환, `mvp-rewards-save.md` §6 `F186b2a`/`F186b2b` 동기화 및 `start-verification`(biome · full typecheck · vitest 79/79 2,241/2,241) · `check-links` · `check-docs` · `check-meta` 통과 (사용자 제공 macOS `/var -> /private/var` 심볼릭 링크 워크플로 패치 4파일 포함)
