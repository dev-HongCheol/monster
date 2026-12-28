# F186b1 성장·경제·스냅샷·보조 4종 순수 코어 계획

- **작성일:** 2026-12-28
- **브랜치:** `feat/f186b1-growth-core`
- **상태:** 계획 확정 대기 (`gstack-plan-eng-review` + Codex 외부 설계 리뷰 통과, D1~D5 확정; `spells.json` 16종·레거시 전환은 `F186b2`로 분할 핸드오프)
- **대상 항목:** `F186b1` ([`next-up.md`](../next-up.md) §1 1순위 `F186`의 기존 `F186b`를 2분할한 1/2 — 전체 `F186a1·F186a2·F186b1·F186b2·F186c·F186d` 6분할 중 3/6, 선행 `F186a2` 완료)
- **정본:** [`planning/mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) · [`planning/mvp-combat-economy.md`](../../planning/mvp-combat-economy.md) — `F186b1`·`F186b2` 분할 경계(`mvp-rewards-save.md` §6)를 동기화하고, `mvp-combat-economy.md` §2·§3·§4의 성장·경제·라운드 스냅샷·보조 4종 안전 가드를 순수 코어 모듈로 구현한다
- **독립 코드 리뷰어:** `gpt` 확정 (`node .claude/workflow.mjs set-reviewer gpt` 기록 완료)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

`F186a1`과 `F186a2`에서 정식 세이브 계약(`SaveDataV1`·`SaveLogic`·`StorageAdapter`)과 방어력 피해 하한(`PlayerDamageLogic.applyDefense`)을 잠갔다. 이제 중앙 고정형 MVP의 성장·경제·라운드 스냅샷을 계산할 순수 코어를 구축해야 한다.

1. **성장·경제·스냅샷 코어 부재:** 현재 코드베이스에는 구 뱀서라이크 카드 드로우용 [`EnhancementLogic.ts`](../../../game/assets/scripts/logic/spell/EnhancementLogic.ts)만 존재한다. 피벗 정본([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md) §2·§3·§4)이 정의한 가변 잔가지(`Lv.0~5`), 본체 5+2 스탯·한계 돌파, 구역별 도감 압축·개별 요괴 강화 SP 비용, 서클 가로 결계 해금, 본체·잔가지·도감·장비·유물을 라운드 시작 시 한 번에 고정하는 스냅샷 계산 모듈이 없다.
2. **발사체 페널티(`B1`)·폭발 면제(`B8`)·다발 후속 감쇠·보조 4종 안전 가드 미구현:** 곱연산 발사체 페널티 `max(0.25, 0.94^bonus)`, `fireball` 페널티 면제, 동일 시전 후속탄(`15%`)·후속 폭발(`20%`) 및 시전당 적 1회 CC 판정(`spawnId: number` 기준), 그리고 보조 4종(`double_cast`·`sages_eye`·`arcane_mark`·`mana_shield`)의 안전 가드를 담는 순수 로직이 없다.
3. **신규 마법 성장 계약 및 엄격 세이브 카탈로그 어댑터 부재:** [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)의 기존 `ISpellData`는 구 5종 마법(`tier`, `allowsProjectileCount`, 3패턴) 기준이다. 기존 `ISpellData`와 테스트 78개를 깨뜨리지 않고 성장용 독립 계약(`IGrowthSpellData`·`SpellSupportConfig` 판별 유니온)과 [`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts)용 엄격 카탈로그 어댑터(`buildSaveSpellCatalog`)를 먼저 잠가야 한다.
4. **`F174b` 누락 `.meta` 동기화 포함:** 이전 `F174b` 개명 시 [`SpCrystal.prefab.meta`](../../../game/assets/prefabs/SpCrystal.prefab.meta)의 `userData.syncNodeName`이 `"XPItem"`으로 남아 있다가 Cocos 에디터에서 `"SpCrystal"`로 자동 동기화된 변경 1건을 사용자 요청에 따라 이번 PR에 함께 포함한다.

### 1.2 분할 배경과 대안 비교 (D1 확정)

원래 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#6-f186a1d-구현-분할-경계와-후속-핸드오프) §6은 `GrowthStatLogic` 신설과 `spells.json` 16종 개편·`EnhancementLogic` 제거·기존 연동 테스트 전환을 `F186b` 단일 슬라이스로 묶었다. 그러나 코드베이스 전수 조사 결과, `EnhancementLogic`과 구 5종 마법(`inferno` 등)을 교체하는 즉시 프로덕션 18~19개 파일과 테스트 15~16개 파일이 연쇄 변경되며 예상 프로덕션 코드가 약 1,100~1,400줄에 달한다. 또한 `EnhancementLogic.ts` 제거 시 `I18nKeyGuard.test.ts`와 `RemovedCardSystemGuard.test.ts` 사이의 `card.*_upgrade.*` 키 계약 상충과 미구현 패턴 발사 차단, 8슬롯 확장(`LoadoutLogic`·`HudController`), `Projectile` 시전별 공유 상태 연결까지 함께 풀어야 한다.

사용자 결정(`D1 = A`)에 따라 직전 `F186a1`/`F186a2`와 동일하게 **`F186b1`(순수 코어·독립 성장 계약)과 `F186b2`(`spells.json` 16종 개편·레거시 `EnhancementLogic` 제거·호출처/테스트 15종 전환)로 2분할**한다.

| 대안 | 구성 | 장점 | 단점 | 채택 |
|---|---|---|---|---|
| **A. `F186b1`(순수 코어·독립 성장 타입) + `F186b2`(데이터 16종·레거시 전환) 2분할** | 이번 PR은 기존 `ISpellData`를 0줄 수정한 채 `GameTypes.ts`에 독립 `IGrowthSpellData`·`SpellSupportConfig`·스냅샷 타입만 추가하고, `GrowthStatLogic.ts`·`GrowthStatLogic.test.ts`·`SpCrystal.prefab.meta`만 담는다. 기존 `EnhancementLogic`·`spells.json`·기존 테스트 78개는 무변경 유지하고 `F186b2`를 `next-up.md §0`에 등록한다 | 핵심 프로덕션 2개(+ `.meta` 1개), 실행 코드 약 360줄(주석 포함 ~490줄)로 작은 PR 기준에 부합하며 기존 코드 회귀 위험이 0건이다. 코어 수식·SP 정수 반올림·보조 4종 가드를 먼저 잠근 뒤 `F186b2` 전환을 안전하게 진행할 수 있다 | PR·리뷰·Cocos `.meta` 확인이 1회 추가되고(`GrowthStatLogic.ts.meta` 1건), `spells.json` 16종 반영과 백로그 `B1`·`B8` 종료는 바로 다음 `F186b2`에서 완료된다 | **채택 (D1)** |
| **B. `F186b` 단일 PR 유지** | 코어 신설 + `spells.json` 16종 + `EnhancementLogic` 삭제 + 런타임/실험실/UI/씬/i18n + 기존 테스트 15종 전환을 한 PR로 처리한다 | 워크플로와 `.meta` 확인이 1회로 끝나고 `B1`·`B8`을 즉시 닫는다 | 프로덕션 18~19개·테스트 15~16개·약 1,100~1,400줄로 권장 상한의 3배를 초과하며 관심사 둘이 섞여 리뷰 누락·컨텍스트 소진 위험이 크다 | 기각 |

### 1.3 성공 기준

1. `GameTypes.ts`는 기존 `ISpellData`를 수정하지 않고, `SpellPattern` 신규 7종과 독립 성장 계약(`IGrowthSpellData`, `SpellSubUpgradeKey`, `SpellRoleTag`, 판별 유니온 `SpellSupportConfig`, `BodyStatKey`, `IItemStatBonuses`, `IRoundCodexSnapshot`, `ISpellRuntimeStats`, `IRoundStatSnapshot`, 보조 4종 입출력 타입)을 추가하며 기존 테스트 78개 회귀가 0건이다.
2. `GrowthStatLogic.ts`가 `cc` 의존 없이 다음 책임을 구현하고, `SaveLogic.ts` 상수 및 `PlayerDamageLogic.applyDefense`를 그대로 재사용한다.
   - SP 비용 7종(`spellSubUpgradeCost` 1~4서클, `bodyStatUpgradeCost` `tierMult` 올맥스 `609,771 SP`, `capacityBreakCost` MVP `Lv.0..7` 고정 누적 `12,669 SP`, `slotBreakCost` `8,000 / 35,000`, `zoneCompressionCost` `0..2` 고정 `600 / 1,800 / 4,500`, `enemyWeightUpgradeCost`, `enemySpDropUpgradeCost`)과 보스 격파 여부를 별도로 검사하는 `canBuyZoneCompression`
   - 메모라이즈 상한(`6 + slotBreakLv`, `25 + capacityBreakLv * 5`, 스키마 `0..20` 수용), 카탈로그 ID 조회 기반 해금 판정(`canUnlockSpell(spellId, save, spellCatalog)` — 서클 가로 결계 + `requiredSpellBookId` 마법책 보유 시 `spCost: 0` 동시 검증), 엄격 전체 실패 계약의 `buildSaveSpellCatalog`(중복 ID·금지 키·비정상 비용·잘못된 잔가지 발견 시 부분 누락 없이 전체 실패)
   - 발사체 페널티(`B1`: `max(0.25, 0.94^bonus)`, `fireball` `B8` 면제, **`flame_pillar` 즉발 폭발과 바닥 장판 틱 모두 적용 — D3 확정**), 동일 시전 후속 타격 비율(`multiHitDamageRatio`: 안전 정수 `hitIndex` 기준 `15%` / `20%` / `0%`), 시전당 적 1회 상태 이상 기록(`markCastStatusTarget(rolledTargets: Set<number>, spawnId: number)`)
   - 본체·잔가지·**도감(`IRoundCodexSnapshot`)**·장비·유물을 라운드 시작 시 한 번에 고정하는 `buildRoundStatSnapshot`(`ACTIVE_GEAR_SLOTS`·`ACTIVE_RELIC_SLOTS` 화이트리스트, `condition === undefined` 전역 효과만 합산, 원본 세이브 변경 시 불변) 및 ES2017 호환 정수 비율 반올림 기반 `computeEffectiveSpDrop`(두억시니 `104`, 이무기 보스 `14,774` 등 부동소수점 1 SP 손실 0건)
   - 보조 4종 안전 가드(`canTriggerEchoSupport`, `resolveSagesEyeReduction`의 정수 퍼센트 예산·남은 쿨다운 내림차순·동률 시 주입 RNG 무작위 선택·중복 ID 금지·빈 후보 내부쿨 미소모 — D2 확정, `selectArcaneMarkTarget`의 화면 내 생존·유한값 필터와 `applyArcaneMarkDamage`, `computeManaShieldDefense` 단일 API + `applyDefense` 조합 및 고정 10s·80% 가동률 캡)
3. `tests/game/spell/GrowthStatLogic.test.ts`가 정본 16종 × 8잔가지 128조합 독립 기대값 테이블(51 허용 / 77 금지), 7개 마법 세부 경계, 본체 올맥스+장비 결합 검산(`HP 530`, `방어 22`, `공격 ×2.26`, `시속 ×1.648`, `SP ×2.10`), SP 반올림 회귀, 보조 교차 레벨·80% 가동률 초과 비정상 입력, 도감 스냅샷 불변성, `SaveLogic` 전체 카탈로그 fixture 왕복 호환을 검증하고 `pnpm wf verify`, `check-links`, `check-docs`가 통과한다.
4. [`SpCrystal.prefab.meta`](../../../game/assets/prefabs/SpCrystal.prefab.meta) 동기화가 함께 커밋되며, Cocos 에디터에서 신규 `GrowthStatLogic.ts.meta` 1건 생성과 `Missing Script 0건`을 확인한다.
5. 정본 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) §6 분할 표를 `F186b1`·`F186b2`로 동기화한다. ([`next-up.md`](../next-up.md) `§0`·`§1`은 기획 단계에서 선행 등록 완료.)

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)):** `§1` 1순위 `F186` 진행중(`F186a1`·`F186a2` 완료), `§0` 연속 후속 최상단에 `F186b2`(`대기`) 등록 완료.
- **보관 백로그 키워드 검색:** [`backlog.md`](../backlog.md)의 `B1`과 `B8`은 본 슬라이스에서 순수 공식(`GrowthStatLogic`)을 구현하고, 실제 `spells.json` 16종 반영 및 구 `EnhancementLogic` 제거가 완료되는 `F186b2`에서 완료 아카이브로 닫는다. `F181`(주석 `§` 정리)·`F154`(`parseLabUrl` 분리)·`D2`(`DataManager` 스키마 검증, `F186d`)는 범위 밖이다.
- **범위 밖 (비목표):**
  - `spells.json` 16종 개편, `ko/en.json`, `EnhancementLogic`(+`.meta`) 삭제, 런타임·실험실·UI·8슬롯·`Projectile`·`FireSchedulerLogic`·`main.scene`·기존 테스트 15종 전환(**연속 후속 `F186b2`**, §6 핸드오프 참조)
  - `docs/planning/magic-system-mage.md` 구 정본 교체(`F186b2`·`F191`)
  - **`F191` 시각·연출 디자인 재검토 메모(사용자 기록):** `flame_pillar`(화염 기둥)의 연출 방향(하늘에서 낙하 vs 바닥에서 상승)과 발사체 수 증가 시 다발 배치 방식(전맵 랜덤 — 단 보스전에서는 플레이어 뒤쪽 제외 — vs 메인 표적 주위 약간 겹침)은 `F191` 마법 구현 및 화면 시인성 검토 단계에서 디자인을 보며 최종 확정한다. (`F186b1`은 순수 수치 코어이므로 연출·좌표와 무관하다.)
  - `CalendarSpawnLogic`·`BossEncounterLogic`·`StatusEffectLogic.canEnemyAct`(`F186c`), `BossRewardLogic`·`ItemInventoryLogic`·`items.json`·`DataManager`·`PivotRoundLoop.integration.test.ts`(`F186d`).

---

## 2. 변경 파일과 의존성 경계

| 파일 | 구분 | 역할 | `cc` 의존 |
|---|---|---|---|
| `game/assets/scripts/data/GameTypes.ts` | 수정 | `SpellPattern` 신규 7종 추가, 기존 `ISpellData` 무변경 유지, 독립 `IGrowthSpellData`·`SpellSupportConfig` 판별 유니온·스냅샷(`IRoundCodexSnapshot` 포함)·보조 입출력 타입 추가 | 없음 |
| `game/assets/scripts/logic/spell/GrowthStatLogic.ts` | 신설 | SP 경제 비용 7종·도감 압축 구매 자격 분리, 메모라이즈 상한·서클 결계 해금·엄격 `buildSaveSpellCatalog`, `B1`/`B8`·후속탄·`markCastStatusTarget`, 도감 포함 라운드 스냅샷·정수 비율 SP 반올림, 보조 4종 안전 가드 | 없음 |
| `game/assets/prefabs/SpCrystal.prefab.meta` | 수정(에디터 생성) | `F174b` 개명 누락분 `userData.syncNodeName` `"XPItem"` → `"SpCrystal"` 동기화 반영(사용자 포함 승인) | — |
| `tests/game/spell/GrowthStatLogic.test.ts` | 신설 | 16종 128조합 독립 기대값, 비용·올맥스·결합 검산, SP 반올림 회귀, 도감 스냅샷 불변성, 보조 4종 교차 레벨·비정상 가동률, `SaveLogic`/`applyDefense` 연동 단위 테스트 | — |
| `docs/planning/mvp-rewards-save.md` | 수정 | §6 구현 분할 표를 `F186b1`·`F186b2` 2분할로 동기화 | — |
| `docs/development/next-up.md` | 수정(기획 완료) | `§0` 연속 후속 최상단에 `F186b2` 등록 및 `§1` `F186` 설명 갱신 | — |

**의존성 방향 (단방향 DAG, Rollup 순환 경고 0건):**
```
game/assets/scripts/data/GameTypes.ts (기존 ISpellData 무변경 + 독립 성장·스냅샷 타입)
   ▲                       ▲                     ▲
   │                       │                     │
SaveLogic.ts         PlayerDamageLogic.ts     EnhancementLogic.ts (F186b1 무변경, F186b2 제거)
(상수·검증 타입 SSOT)  (applyDefense SSOT)
   ▲                       ▲
   └───────────┬───────────┘
               │
       GrowthStatLogic.ts (신설 · 순수 함수 · cc import 0건)
               ▲
       [후속 F186b2] spells.json 16종 · GrowthStatProvider · DebugEnhancementSeed · SpellCaster · Projectile
```

---

## 3. 모듈별 상세 구현 사양

### 3.1 `GameTypes.ts` — 독립 성장 계약(`IGrowthSpellData`)과 보조 4종 판별 유니온

> **쉬운 풀이:** 기존 5종 마법의 타입(`ISpellData`)은 한 줄도 건드리지 않고, 새 16종 마법·가변 잔가지·보조 4종·라운드 시작 스냅샷(도감 포함)의 설계도 타입을 독립적으로 추가해 충돌 없이 다음 전환 단계로 넘어갈 준비를 한다.

- `SpellPattern` 열거형에 7종 추가: `Pierce = 'pierce'`, `MovingOrb = 'moving_orb'`, `Beam = 'beam'`, `TargetedDrop = 'targeted_drop'`, `StormZone = 'storm_zone'`, `Chain = 'chain'`, `SupportPassive = 'support_passive'`.
- 기존 `ISpellData`는 `F186b1`에서 **수정하지 않는다**(완전 비파괴).
- 신규 독립 타입:
  - `SpellSubUpgradeKey`: `'damage' | 'cooldown' | 'range' | 'duration' | 'projectileCount' | 'chainCount' | 'procChance' | 'effectPower'`
  - `SpellRoleTag`: `'melee_defense'`
  - `BodyStatKey`: `'maxHpLv' | 'defenseLv' | 'spGainLv' | 'attackLv' | 'castSpeedLv'`
  - `SpellSupportConfig` (보조 종류별 필수 필드만 분리한 판별 유니온):
    - `{ kind: 'double_cast'; baseProcChance: number; procChancePerLv: number }`
    - `{ kind: 'mana_shield'; fixedCooldownSec: number; maxUptimeRatio: number; baseDurationSec: number; durationPerLvSec: number; baseDefenseBonus: number; defenseBonusPerLv: number }`
    - `{ kind: 'arcane_mark'; baseDamageAmp: number; damageAmpPerLv: number }`
    - `{ kind: 'sages_eye'; baseProcChance: number; procChancePerLv: number; baseInternalCooldownSec: number; internalCooldownDeltaPerLvSec: number; baseCooldownBudgetPct: number; cooldownBudgetPerLvPct: number }`
  - `IGrowthSpellData` (독립 인터페이스 — 보조 패시브에 불필요한 발사체 필드를 강제하지 않음):
    - 필수: `id`, `category`, `circle`, `memorizeCost`, `unlockSpCost`, `pattern`, `subUpgrades: readonly SpellSubUpgradeKey[]`, `damage`, `cooldown`
    - 선택: `requiredSpellBookId?`, `roleTags?`, `projectileSpeed?`, `projectileRadius?`, `projectileCount?`, `spreadAngleDeg?`, `ignoreProjectilePenalty?`, `multiHitFollowupRatio?`, `hitEffect?`, `explosionRadius?`, `onHitStatus?`, `orbitRadius?`, `orbGap?`, `rotationSpeedDeg?`, `rehitCooldownSec?`, `lifetimeSec?`, `pierceCount?`, `maxRangePx?`, `tickIntervalSec?`, `effectRadius?`, `beamWidth?`, `telegraphSec?`, `zoneTickDamage?`, `zoneTickIntervalSec?`, `zoneDurationSec?`, `multiDropJitterPx?`, `chainCount?`, `chainRadius?`, `supportConfig?: SpellSupportConfig`
  - 스냅샷·보조 입출력 타입: `IItemStatBonuses`, `IRoundCodexSnapshot`, `ISpellSupportRuntimeStats`, `ISpellRuntimeStats`, `IRoundStatSnapshot`, `ISagesEyeTarget`, `ISagesEyeReduction`, `ISagesEyeReductionResult`, `IArcaneMarkCandidate`, `BuildSaveSpellCatalogResult`.

### 3.2 `GrowthStatLogic.ts` — 상수 재사용, SP 경제 비용 7종, 도감 압축 구매 자격 분리

> **쉬운 풀이:** 로비 3탭에서 마법 잔가지, 본체 능력치, 용량·슬롯 돌파, 요괴 도감 압축과 강화를 올릴 때 필요한 SP를 계산한다. 가격 계산과 "보스를 깨서 살 수 있는가"의 자격 판정을 분리해 실수로 잠긴 도감 압축을 사는 일을 막는다.

- **상수 단일 진실 공급원(SSOT):** `SaveLogic.ts`에서 `BASE_MEMORIZE_SLOTS`, `BASE_MEMORIZE_CAPACITY`, `CAPACITY_PER_BREAK_LV`, `MAX_BODY_STAT_LV`, `MAX_CAPACITY_BREAK_LV`, `MVP_MAX_CAPACITY_BREAK_LV`, `MAX_SLOT_BREAK_LV`, `MAX_SPELL_SUB_LV`, `MAX_ENEMY_CODEX_LV`, `ACTIVE_GEAR_SLOTS`, `ACTIVE_RELIC_SLOTS`, `MAX_ID_LENGTH`를 직접 import한다.
- **비용 함수 7종 (모두 현재 레벨 `currentLv` 입력, 비정수·비유한·범위 밖·오버플로 시 `null` 반환):**
  1. `spellSubUpgradeCost(circle: number, currentLv: number): number | null` — `circle ∈ {1,2,3,4}`(`60 / 150 / 350 / 750`), `currentLv ∈ [0..4]`일 때 `Math.round(base * 1.8 ** currentLv)`.
  2. `bodyStatUpgradeCost(stat: BodyStatKey, currentLv: number): number | null` — `currentLv ∈ [0..19]`, `tierMult = currentLv >= 10 ? 1.75 : 1.0`, `Math.round(base * rate ** currentLv * tierMult)` (5종 올맥스 합계 `609,771 SP`).
  3. `capacityBreakCost(currentLv: number): number | null` — 외부 `maxLv` 인자 없이 `MVP_MAX_CAPACITY_BREAK_LV (7)`을 직접 사용해 `currentLv ∈ [0..6]`일 때 `Math.round(500 * 1.42 ** currentLv)` (누적 `12,669 SP`).
  4. `slotBreakCost(currentLv: number): number | null` — `0 → 8000`, `1 → 35000`, 그 외 `null`.
  5. `zoneCompressionCost(currentLv: number, customCosts?: readonly number[]): number | null` — `customCosts` 길이와 무관하게 `currentLv ∈ {0, 1, 2}`만 허용(최대 Lv.3 고정), 기본 `[600, 1800, 4500]`, 유한 비음수 정수 검증.
  6. `enemyWeightUpgradeCost(trackIndex: number, currentLv: number): number | null` — `trackIndex`는 안전 비음수 정수(0=`1-1`..9=`1-10`), `currentLv ∈ [0..9]`일 때 `Math.round((80 + trackIndex * 40) * 1.35 ** currentLv)` (`Number.isSafeInteger` 검증).
  7. `enemySpDropUpgradeCost(trackIndex: number, currentLv: number): number | null` — `trackIndex` 안전 비음수 정수, `currentLv ∈ [0..9]`일 때 `Math.round((100 + trackIndex * 50) * 1.40 ** currentLv)` (`Number.isSafeInteger` 검증).
- **도감 압축 구매 자격 판정 (가격 조회와 분리):**
  - `canBuyZoneCompression(zoneId: string, save: Pick<SaveDataV1, 'sp' | 'clearedBossIds' | 'codex'>, zoneBossIds: Readonly<Record<string, string>>, customCosts?: readonly number[])` — 유효하지 않은 `zoneId`·미등록 구역이면 `'invalid_zone'`, `zoneBossIds[zoneId]`의 보스가 `clearedBossIds`에 없으면 `'boss_not_cleared'`, 이미 Lv.3이면 `'already_max'`, SP 부족 시 `'insufficient_sp'`, 통과 시 `{ ok: true, spCost, nextLevel }`을 반환한다.

### 3.3 `GrowthStatLogic.ts` — 메모라이즈 상한, 카탈로그 기반 해금 판정, 엄격 `SaveLogic` 어댑터

> **쉬운 풀이:** 현재 장착 가능한 마법 슬롯·용량 한도를 계산하고, 마법 ID를 정식 카탈로그에서 찾아 서클 결계·마법책·SP 조건을 모두 검사한다. 세이브 검증용 마법 목록을 만들 때는 잘못된 항목을 조용히 넘기지 않고 전체 실패로 막아 정상 세이브가 손상으로 오인되는 사고를 방지한다.

- `memorizeLimits(bodyUpgrades: Pick<IBodyUpgrades, 'capacityBreakLv' | 'slotBreakLv'>)` — `slotBreakLv`는 `0..MAX_SLOT_BREAK_LV (2)`, `capacityBreakLv`는 스키마 상한 `0..MAX_CAPACITY_BREAK_LV (20)`으로 유한 정수 클램프해 `{ maxSlots: 6 + slotLv, maxCapacity: 25 + capLv * 5 }`를 반환한다(기존 미래 세이브 해석은 20까지 수용, 구매는 7 제한).
- `isCircleUnlocked(circle, unlockedSpellIds, spellCatalog)` — `circle === 1`이면 `true`, `circle >= 2` 정수이면 `unlockedSpellIds` 중 `hasOwn(spellCatalog, id) && spellCatalog[id].circle === circle - 1`인 항목이 1개 이상일 때 `true`(금지 키 차단).
- `canUnlockSpell(spellId: string, save: Pick<SaveDataV1, 'sp' | 'unlockedSpellIds' | 'itemInventory'>, spellCatalog: Readonly<Record<string, IGrowthSpellData>>)` — 호출자가 임의 객체를 넘기지 않고 `spellId`로 정식 카탈로그를 자체 속성(`Object.prototype.hasOwnProperty.call`) 조회한다. 미등록·금지 키·비정상 `unlockSpCost`면 `'unknown_spell'`, 이미 보유면 `'already_unlocked'`, 이전 서클 미해금이면 `'prev_circle_locked'`, `requiredSpellBookId` 존재 시 `itemInventory`에서 일치하는 `spell_book` 첫 `uid`를 찾아 `spCost: 0`으로 반환(없으면 `'missing_spell_book'`), 일반 마법은 `save.sp >= spell.unlockSpCost` 검증.
- `buildSaveSpellCatalog(spells: readonly IGrowthSpellData[]): BuildSaveSpellCatalogResult` — `{ ok: true; spells: Record<string, ISaveValidationSpellInfo> }` 또는 `{ ok: false; errorCode: 'duplicate_spell_id' | 'invalid_spell_id' | 'invalid_memorize_cost' | 'invalid_sub_upgrade'; message: string }`.
  - 하나라도 중복 ID, 빈/64자 초과/금지 키(`__proto__`·`constructor`·`prototype`), 비정수·음수 `memorizeCost`, 미허용·중복 잔가지 키가 발견되면 **부분 무시 없이 전체 실패**를 반환한다(정상 세이브의 `invalid_spell_loadout` 오인 차단).

### 3.4 `GrowthStatLogic.ts` — 발사체 페널티(`B1`·`B8`), 후속 타격 감쇠, 시전당 1회 CC 기록

> **쉬운 풀이:** 발사체 수가 늘어날 때 발당 피해를 `0.94^bonus`로 완만하게 줄이고(`fireball`만 예외), 같은 시전에서 한 적에게 여러 발이 몰려 맞을 때 후속 타격 비율을 낮추며 상태 이상 확률 판정은 적(`spawnId`)당 1번만 기록해 무한 정지를 막는다.

- `projectilePenaltyFor(bonus: number, ignoreProjectilePenalty = false): number` — `ignoreProjectilePenalty`가 `true`이면 `1`, 그 외 유한 비음수 정수 `safeBonus`에 대해 `Math.max(0.25, 0.94 ** safeBonus)`. (`NaN`/음수는 `0`으로 정규화.)
- `multiHitDamageRatio(hitIndex: number, spell: Pick<IGrowthSpellData, 'multiHitFollowupRatio'>): number` — `hitIndex`가 유한 안전 정수 `>= 0`이 아니면 `0`, `hitIndex === 0`이면 `1`, `hitIndex >= 1`이면 `spell.multiHitFollowupRatio`가 유한 숫자일 때 `0..1` 클램프(미지정이면 `1`).
- `markCastStatusTarget(rolledTargets: Set<number>, spawnId: number): boolean` — 호출자가 시전 단위로 소유하는 `Set<number>`(`EnemyController.spawnId`와 타입 일치)를 갱신한다. `spawnId`가 유한 정수가 아니거나 이미 등록돼 있으면 `false`, 최초 명중이면 `rolledTargets.add(spawnId)` 후 `true`를 반환한다(첫 판정이 확률 실패로 끝나도 재추첨 차단).

### 3.5 `GrowthStatLogic.ts` — 도감 포함 라운드 시작 스냅샷과 정수 비율 SP 반올림

> **쉬운 풀이:** 라운드를 시작할 때 본체·장비·유물·마법 잔가지·요괴 도감 배율을 한 번에 계산해 독립 사본으로 고정한다. SP 보상은 부동소수점 반올림 오차로 1 SP가 빠지지 않게 정수 비율로 마지막에 한 번만 반올림한다.

- `sumActiveItemBonuses(save, itemCatalog)` — `ACTIVE_GEAR_SLOTS`(`staff`, `armor`)와 `ACTIVE_RELIC_SLOTS`(`0`)만 순회하고, `hasOwn`으로 조회한 `itemCatalog[inst.itemId]?.effects` 중 `effect.condition === undefined`이고 유한 숫자인 전역 효과만 5종 보너스에 합산한다(각 항목 최종 하한 `0` 클램프).
- `computeSpellRuntimeStats(spell, rawSubLevels, globalAttackMult, globalCastSpeedMult)`
  - `spell.subUpgrades` 화이트리스트 키만 읽어 `0..MAX_SPELL_SUB_LV` 유한 정수로 정규화한다.
  - `globalAttackMult`, `globalCastSpeedMult`가 비유한·0 이하면 안전 하한(`0` / `MIN_COOLDOWN_SEC` 방어) 적용.
  - **피해 (D3 확정 — 즉발 폭발·장판 틱 모두 `B1` 적용):**
    - `dmgMult = 1 + dmgLv * 0.18`, `projectilePenalty = projectilePenaltyFor(projLv, spell.ignoreProjectilePenalty)`
    - `effDamage = safeNonNegative(spell.damage) * safeAtk * dmgMult * projectilePenalty`
    - `effZoneTickDamage = safeNonNegative(spell.zoneTickDamage ?? 0) * safeAtk * dmgMult * projectilePenalty`
  - **쿨다운:** `spell.supportConfig?.kind === 'mana_shield'`이면 `fixedCooldownSec`(최소 `0.05s`) 고정. 그 외 `spell.pattern === SpellPattern.SupportPassive`이고 `spell.cooldown <= 0`일 때만 `0` 허용, 공격 마법은 `cooldown <= 0`이라도 `MIN_COOLDOWN_SEC (0.05)` 하한으로 매 프레임 폭주를 막는다.
  - **범위·지속·발사체·연쇄:** `rangeMultiplier = 1 + rangeLv * 0.15`, `durationMultiplier = 1 + durationLv * 0.20`, `effProjectileCount = safeNonNegativeInt(spell.projectileCount ?? 0) + projLv` (단, 발사체 패턴인데 0이면 그대로 0 유지, 과도한 오염 방어를 위해 상한 `MAX_SAFE_PROJECTILES = 64` 클램프), `effChainCount = safeNonNegativeInt(spell.chainCount ?? 0) + chainLv`. 파생 필드는 `effExplosionRadius` · `effEffectRadius` · `effBeamWidth` · `effChainRadius` · `effLifetimeSec` · `effZoneDurationSec` · `effStatusDurationSec`로 분리한다(`frost_field`의 장판 수명과 빙결 지속 충돌 방지).
  - **보조 런타임 파라미터 (`support`):** `SpellSupportConfig.kind` 판별 분기로 계산한다(`double_cast`: `procChance` 0..1 클램프, `mana_shield`: `shieldDurationSec = Math.min(fixedCooldown * maxUptimeRatio, base + perLv * durationLv)`·`shieldDefenseBonus`, `arcane_mark`: `damageAmpBonus`, `sages_eye`: `procChance`·`internalCooldownSec >= 0.05`·`cooldownBudgetPct = base + perLv * effectPowerLv`).
- `buildRoundStatSnapshot(save, spellCatalog, itemCatalog, basePlayerMaxHp)`
  - 본체 5종을 `0..MAX_BODY_STAT_LV`로 정규화해 `effMaxHp`, `baseDefense`, `globalAttackMultiplier`, `globalCastSpeedMultiplier`, `spGainMultiplier`와 SP 정수 계산용 `spGainBodyLv`·`equipRelicSpBonusBps`를 함께 스냅샷에 고정한다.
  - **도감 스냅샷(`codex: IRoundCodexSnapshot`, H1 반영):** `checkpointTrackIndex`, `zoneCompressionLevels`(독립 복사), `enemyWeightMultipliers`(각 적 `1 + lv * 0.25` 독립 맵), `enemySpDropLevels`(각 적 `0..10` 독립 맵), `enemySpDropMultipliers`(각 적 `1 + lv * 0.075` 독립 맵)를 생성해 원본 `save` 변경에 영향을 받지 않게 고정한다.
  - *(출격 진입점의 `pendingBossDrops.length > 0` 차단은 `SaveLogic.canStartNewRound` 책임이며, `buildRoundStatSnapshot`은 전달받은 세이브 상태를 순수 계산한다.)*
- `computeEnemyWeightMultiplier(enemyWeightLv)` / `computeEffectiveSpDrop(baseSpDrop, snapshot, enemyId)`
  - `computeEffectiveSpDrop`은 스냅샷에 고정된 `spGainBodyLv`, `equipRelicSpBonusBps`, `codex.enemySpDropLevels[enemyId] ?? 0`을 사용해 **ES2017 호환 정수 분자/분모(`8,000,000`) 반올림**으로 계산한다:
    - `bodyNum = 20 + spGainBodyLv` (분모 20), `codexNum = 40 + spDropLv * 3` (분모 40), `itemNum = 10000 + equipRelicSpBonusBps` (분모 10000)
    - `baseSpDrop`이 안전 양수 정수이고 `num = baseSpDrop * bodyNum * codexNum * itemNum <= Number.MAX_SAFE_INTEGER - 4_000_000`이면 `Math.floor((num + 4_000_000) / 8_000_000)` 반환(소수점 `baseSpDrop`이나 초대형 값만 부동소수점 폴백). 보스 보상도 `computeEffectiveSpDrop(8000, snapshot, 'dueokshini')`로 동일하게 산출한다.

### 3.6 `GrowthStatLogic.ts` — 보조 4종 안전 가드

> **쉬운 풀이:** 보조 마법끼리 서로를 무한 호출하거나 마나 쉴드가 두 번 겹쳐 무적이 되는 사고를 순수 함수로 차단한다. 현자의 눈은 남은 쿨다운이 가장 긴 공격 마법부터 줄이되, 남은 시간이 똑같을 때만 무작위로 선택한다.

- `canTriggerEchoSupport(spell: Pick<IGrowthSpellData, 'category'>, isEchoCast: boolean): boolean` — `!isEchoCast && spell.category !== SpellCategory.Support`. (`double_cast` 메아리 생성자는 독립 시전 식별자와 `isEchoCast = true`를 전달해야 한다.)
- `resolveSagesEyeReduction(targets: readonly ISagesEyeTarget[], triggerSpellId: string, budgetPct: number, rng: () => number = Math.random): ISagesEyeReductionResult` (D2 확정)
  - `budgetPct`가 유한 양수가 아니거나 `Math.floor(budgetPct) <= 0`이면 즉시 빈 결과(`consumeInternalCooldown: false`) 반환.
  - 유효 후보 필터: `t.spellId !== triggerSpellId`, `t.category !== SpellCategory.Support`, 유한 `t.remainingSec > 0`, **중복 `spellId` 제거(첫 항목 유지)**.
  - 정렬: `remainingSec` 내림차순. `remainingSec`이 동일한 동률 구간만 `rng`로 Fisher-Yates 셔플해 동률 시 무작위 선택(테스트에서는 결정적 `rng` 주입, `rng` 반환값은 `[0, 1)` 클램프).
  - 정수 퍼센트 루프(`remBudget = Math.floor(budgetPct)`): 대상마다 `applyPct = Math.min(100, remBudget)` 적용(`100`이면 `newRemainingSec = 0`, 미만이면 `remainingSec * (100 - applyPct) / 100`), `remBudget -= applyPct`. 잔여 예산은 버리며, 실제 감소가 1건 이상일 때만 `consumeInternalCooldown: true` 반환.
  - *(프레임 계약: `F186b2`/`F191` `SpellCaster` 연결 시 같은 프레임에 초기화된 마법은 다음 프레임 틱부터 발동해 슬롯 위치 편차를 막는다.)*
- `selectArcaneMarkTarget(candidates: readonly IArcaneMarkCandidate[], focusedTargetId: string | null, bossId: string | null): string | null`
  - 단일 패스 선형 탐색(`O(N)`, 임시 배열 0건): `alive === true`, `inView !== false`, 유한 `maxHp > 0`, 유한 `distanceSq >= 0`인 후보만 대상으로 `focusedTargetId` → `bossId` → 최고 `maxHp`(동률 시 최소 `distanceSq` → 입력 순서) 순으로 선택한다.
- `applyArcaneMarkDamage(damage: number, markBonus: number): number` — 유한 양수 `damage`에 `damage * (1 + safeNonNegative(markBonus))`를 1회 곱연산 적용(0 이하·비유한은 `0`). *(단일 적용·사망 직후 재선택은 `F191` 전투 피해 파이프라인 소유.)*
- `computeManaShieldDefense(baseAndOtherDefense: number, shieldActive: boolean, shieldBonus: number): number` — `baseAndOtherDefense`와 `shieldBonus`를 각각 유한 비음수 정규화한 뒤 `shieldActive`가 `true`일 때만 1회 가산한다. 실제 최종 피해는 기존 `PlayerDamageLogic.applyDefense(rawDamage, totalDefense)`와 직접 조합해 중복 API를 두지 않고 최소 피해 `1`을 보장한다. *(보호막이 피격 틱 중간에 만료될 때 피해 제출 vs 틱 확정 시점 기준은 `F191` `GameManager` 연동 시 확정한다.)*

---

## 4. 엔지니어링 리뷰 점검 (Scope · Architecture · Code Quality · Tests · Performance)

### 4.1 Reality Rows (`gstack-plan-reality --phase eng`)

| Row | 판정 | 요약 | 근거 (`file:line`) |
|---|---|---|---|
| `premise-table` | pass | 핵심 전제 전수 코드·정본 직접 대조(`unverified=0`), `tests/` 실제 파일 `78개` 실측 반영 | `SaveLogic.ts:20-122`, `PlayerDamageLogic.ts:69-74`, `GameTypes.ts:68-161,347-462`, `mvp-combat-economy.md:30-191` |
| `already-done` | pass | `origin/main` 최근 커밋에 `GrowthStatLogic` 미존재 확인 (`57ba5d2`는 `F186a1`) | `git log origin/main --since=2026-12-26` |
| `surface-check` | pass | `pnpm wf start`, `node .claude/workflow.mjs set-reviewer`, `gstack-review-read` 실실행 확인 | `.claude/workflow.mjs:615` |
| `binding-decisions` | pass | 활성 결정(`split-slice-hot-continuation`, `lean-step-plans-overall-design`, D1~D5) 반영 | `gstack-skill-start` 출력, D1~D5 응답 |
| `numbers` | pass | 올맥스 `609,771 SP`, 용량 7단계 `12,669 SP`, 결합 스냅샷(`530/22/2.26/1.648/2.10`), SP 반올림(`104`/`14,774`), `tests/` `78개` 실측 `[measured]` | `mvp-combat-economy.md:107-191`, Node·Codex 독립 검산 |
| `deferred-asks` | pass | `F186b2` 이관 항목(16종·레거시·테스트 15종·8슬롯·`Projectile`·미구현 패턴 차단·`B1`/`B8`)과 `F191` 화염 기둥 연출 메모를 §1.4·§6·`next-up.md §0`에 명시 | 본 문서 §1.4 · §6, `next-up.md:6-10` |
| `pr-count` | pass | `F186b` 1PR(34파일·1,100줄+) → 2PR(`F186b1` 3파일 + `F186b2`), 추가 게이트 비용 명시 및 D1 승인 | 본 문서 §1.2 |

### 4.2 데이터 흐름과 프로덕션 실패 모드

```
[SaveDataV1] + [spellCatalog] + [itemCatalog] + [basePlayerMaxHp]
       │
       ├──▶ sumActiveItemBonuses() ──(ACTIVE_GEAR/RELIC 화이트리스트 + condition===undefined)──▶ IItemStatBonuses
       ├──▶ clampInt(bodyUpgrades) ────────────────────────────────────────────────────────────┼──▶ IRoundStatSnapshot
       ├──▶ copyCodexSnapshot()    ──(독립 사본: 가중치·SP 배율·압축 레벨)──────────────────────┤      ├── effMaxHp / baseDefense / multipliers
       └──▶ equippedSpellIds ──▶ computeSpellRuntimeStats() ──(화이트리스트·B1/B8·캡)──────────┘      ├── codex (불변 사본)
                                                                                                      └── spells[id] (런타임 스탯)
```

| 실패 모드 | 위험 | 방어 경로 | 테스트 커버리지 | 사용자 체감 |
|---|---|---|---|---|
| 전투 중 원본 세이브 변경으로 도감 배율·보스 보상 왜곡 (`H1`) | 라운드 시작 스냅샷 원칙 위반 | `IRoundCodexSnapshot` 독립 복사 + `computeEffectiveSpDrop` 스냅샷 조회 | 스냅샷 생성 후 원본 변형 불변성 테스트 | 라운드 일관성 유지 |
| 카탈로그 부분 누락으로 정상 세이브 손상 오인 (`H3`) | `StorageAdapter`가 정상 세이브 초기화 | `buildSaveSpellCatalog` 엄격 전체 실패 반환 | 중복 ID·금지 키·비정상 비용·잔가지 실패 테스트 | 정상 세이브 보호 |
| 부동소수점 오차로 SP 1 손실 (`H8`) | 두억시니 103(정답 104), 보스 14773(정답 14774) | ES2017 정수 분자/분모 `8,000,000` 반올림 | 두억시니·이무기 보스 반올림 회귀 테스트 | 정확한 SP 지급 |
| 비활성 슬롯·조건부 효과·미허용 잔가지·`NaN` 유입 (`M5`) | 스탯 과다 지급 또는 `NaN` 오염 | 화이트리스트 + 유한성 검사 선행 클램프 + 공격 마법 쿨 하한 `0.05s` | 경계·비정상 입력 테이블 테스트 | 안전 차단 |
| `double_cast`/`sages_eye` 무한 루프·중복 후보·빈 후보 내부쿨 소모 (`D2`) | 프레임 정지 또는 4서클 효율 손실 | `canTriggerEchoSupport`, 중복 ID 제거, 빈 후보 `consumeInternalCooldown: false` | 보조 4종 교차 레벨·동률 RNG·빈 후보 테스트 | 정상 동작 |
| `mana_shield` 2중 가산·80% 초과 상시 유지·0 피해 무적 | 플레이어 무적 익스플로잇 | `fixedCooldownSec` + `maxUptimeRatio` 캡 + 단일 불리언 가산 + `applyDefense` | 80% 초과 비정상 데이터·교차 방어 테스트 | 4대 불변식 보장 |

**Critical gaps:** 0건 (`F186b1` 순수 코어 범위 내 모든 실패 모드에 방어 로직 + 단위 테스트 매핑 완료; 런타임 배선 경계 `H5`~`H7`은 `F186b2` P0 핸드오프로 격리 완료).

### 4.3 테스트 커버리지 맵 (`tests/game/spell/GrowthStatLogic.test.ts`)

```
CODE PATHS (GrowthStatLogic.ts — 신규)                       CONTRACT / FLOWS
[+] SP 비용 7종 & 도감 구매 자격                               [+] 로비 강화 경제 계약
  ├── spellSubUpgradeCost()                                     ├── [GAP→NEW] 1~4서클 Lv.0~4 + 만렙/범위외 null
  ├── bodyStatUpgradeCost()                                     ├── [GAP→NEW] tierMult(9→10) + 올맥스 609,771 SP
  ├── capacityBreakCost() / slotBreakCost()                     ├── [GAP→NEW] MVP Lv.7 고정(12,669 SP) + 슬롯 8k/35k
  ├── zoneCompressionCost() / canBuyZoneCompression()           ├── [GAP→NEW] Lv.0..2 하드 제한 + 보스 미격파 차단
  └── enemyWeight/SpDropUpgradeCost()                           └── [GAP→NEW] trackIndex 0..9 + 안전정수/만렙 null
[+] 해금 · 메모라이즈 · 엄격 카탈로그                           [+] 마법 해금 & 세이브 연동
  ├── memorizeLimits()                                          ├── [GAP→NEW] 6..8슬롯 · 25..125용량(스키마 Lv.20 수용)
  ├── isCircleUnlocked() / canUnlockSpell(spellId)              ├── [GAP→NEW] 카탈로그 조회·결계+마법책 동시 검증·SP 0
  └── buildSaveSpellCatalog()                                   └── [GAP→NEW] 중복/금지키 전체 실패 + 전체 fixture SaveLogic 왕복
[+] 전투 수치 & 도감 포함 스냅샷                                [+] 라운드 시작 스냅샷
  ├── projectilePenaltyFor()                                    ├── [GAP→NEW] B1 0.94^n·하한 0.25 + B8 fireball 면제
  ├── multiHitDamageRatio() / markCastStatusTarget()            ├── [GAP→NEW] 안전 정수 hitIndex(15%/20%/0%) + spawnId Set
  ├── sumActiveItemBonuses()                                    ├── [GAP→NEW] 비활성 슬롯·condition·미등록 ID·NaN 무시
  ├── computeSpellRuntimeStats() / buildRoundStatSnapshot()     ├── [GAP→NEW] 16종 128조합(51/77)·7마법 경계·올맥스 결합(530/22/2.26/1.648/2.10)·도감 불변성·flame_pillar 틱 B1 적용
  └── computeEnemyWeightMultiplier() / computeEffectiveSpDrop() └── [GAP→NEW] 두억시니 104·이무기 14,774 정수 반올림 회귀
[+] 보조 4종 안전 가드                                         [+] 런타임 익스플로잇 방지
  ├── canTriggerEchoSupport()                                   ├── [GAP→NEW] isEchoCast=true·Support 분류 차단
  ├── resolveSagesEyeReduction()                                ├── [GAP→NEW] Lv.0~5 교차 레벨·동률 RNG 셔플·중복 ID·빈 후보 내부쿨 미소모
  ├── selectArcaneMarkTarget() / applyArcaneMarkDamage()        ├── [GAP→NEW] inView/유한값 필터·점사→보스→최고HP→최근접 + 1회 곱연산
  └── computeManaShieldDefense() + applyDefense()               └── [GAP→NEW] 고정 10s·비정상 80% 초과 캡·NaN 방어·최소 피해 1

COVERAGE: 0/19 new paths tested (신규 모듈, F186b1 qa-setup에서 전수 작성 예정)
EXISTING REGRESSION: 기존 tests/ 하위 78개 테스트 파일 무변경 100% 보존
```

### 4.4 성능 검토

- `F186b1` 순수 함수 기준: `buildRoundStatSnapshot`은 라운드 시작 시 1회 실행(마법 ≤ 8, 활성 아이템 ≤ 3), `resolveSagesEyeReduction`은 최대 8개 항목 처리, `selectArcaneMarkTarget`은 임시 배열 할당 없는 단일 선형 패스(`O(N)`)로 설계한다.
- 실제 전투 연결 이후의 후보 배열 생성·시전 `Set` 수명/풀 반환·장판 적별 재타격 상태 정리 비용은 `F186b2`·`F191` 런타임 연결 단계에서 실측·관리한다.

---

## 5. 설계 완료 후 PR 크기 재점검 및 워크트리 전략

- **핵심 프로덕션 파일 수:** 2개(`GameTypes.ts`, `GrowthStatLogic.ts`) + 에디터 생성 `.meta` 1개(`SpCrystal.prefab.meta`) = **3개** (기준 5~8개 이내)
- **예상 프로덕션 코드 줄 수:** `GameTypes.ts` 약 +110줄, `GrowthStatLogic.ts` 약 +380줄 → 주석·JSDoc 포함 총 약 **490줄**, 순수 실행 코드 약 **360줄** (기준 300~400줄 이내; 테스트 약 550~650줄 별도)
- **관심사 수:** **1개** (순수 성장·경제·도감 포함 스냅샷·보조 4종 코어)
- **판정:** `D1` 2분할 및 `D5` 단순화(기존 `ISpellData` 무변경, `applyManaShieldDamage` 이중 API 제거, `capacityBreakCost` 인자 제거)로 기준 이내 충족 → **`F186b1` 단일 유지**.
- **워크트리 병렬화:** 순차 구현, 병렬화 대상 없음(단일 핵심 모듈).

---

## 6. 연속 후속 핸드오프 (`F186b2` — `spells.json` 16종 개편 및 레거시 `EnhancementLogic` 전환)

> `F186b1` 병합 직후 다음 세션에서 [`next-up.md`](../next-up.md) `§0` 최우선 항목으로 바로 이어받는다.

- **대상 범위 (P0 필수 전환 조건 포함):**
  1. **데이터 16종 & 타입 승격:** `game/assets/resources/data/spells.json`을 1~4서클 16종으로 개편하고, `GameTypes.ts`의 `ISpellData`를 `IGrowthSpellData` 구조로 승격·통합하며 구 `tier`·`allowsProjectileCount`와 구 `UpgradeOption`/`UpgradeTrack`/`ICardData` 잔존물을 정리한다. `GrowthStatLogic.test.ts`의 16종 128조합 기대값 검사를 실제 `spells.json` 파일에 직결한다.
  2. **미구현 패턴 발사 차단 (P0):** `F191` 전까지 `SpellPatternLogic.buildFirePlan` 및 `SpellCaster`에서 미구현 패턴(`support_passive`·`beam`·`chain`·`storm_zone`·`targeted_drop`·`pierce`·`moving_orb`)이 `default: directionalPlan`으로 떨어져 발사체로 생성되지 않도록 명시적 차단(`[]` 반환·시전 생략·진단 로그)을 넣는다.
  3. **i18n 및 가드 상충 해소:** `ko.json`·`en.json`에 신규 마법 12종 키 추가·`inferno` 제거, 그리고 `EnhancementLogic.ts` 제거 시 발생하는 `card.*_upgrade.*` 고아 키 상충(`I18nKeyGuard.test.ts` vs `RemovedCardSystemGuard.test.ts` L84-106·`FontProbe._tallestCard`)을 함께 정리한다.
  4. **레거시 삭제:** `EnhancementLogic.ts`와 `EnhancementLogic.ts.meta`를 함께 삭제한다(`ops-cocos-assets.md` §1, `ScriptsStructureGuard.test.ts` 고아 `.meta` 가드 준수).
  5. **런타임·8슬롯·시전 상태·실험실·UI 전환:** `GrowthStatProvider.ts`, `DebugEnhancementSeed.ts`, `debug-enhancements.json`, `VfxRecipeLogic.ts`(`inferno`→`flame_ring`, `lightning_bolt`→`spark`), `LabRuntime.ts`, `LabPort.ts`, `VfxLab.ts`, `FontProbe.ts`, `SpellCaster.ts`(이중 배율 적용 방지·`frost_nova` 확정 슬로우 확인·`fire_bolt` 기본 시작 마법), `main.scene`(`startingSpellIds: ["fire_bolt"]`), **`LoadoutLogic.ts`·`HudController.ts`(초기 6슬롯 유지 + 최대 8슬롯 동적 한도 전달)**, **`Projectile.ts`(시전별 공유 명중/CC `spawnId` 상태 전달)**, **`FireSchedulerLogic.ts`(잔여 쿨다운 조회·차감 API)**, `ResultStatsLogic.ts`, `SpellIconRowLogic.ts`, `ResultController.ts`.
  6. **기존 테스트 15종 전환:** `SpellEnhancementFramework`, `ProjectileCount`, `FrostNova`, `Inferno`→`FlameRing`, `MagicExplosion`, `MagicCc`, `MagicSlow`, `DebugEnhancementSeed`, `I18nKeyGuard`, `RemovedCardSystemGuard`, `LabBoundaryAndCaster`, `MagicEffectGate`, `ResultStats`, `SpellIconRow`, `SpellPatternEngine` (+ `MagicLoadoutCore` 6~8슬롯 확장).
  7. **정본·백로그 마감:** `docs/planning/magic-system-mage.md` 해당 부분 갱신 및 `backlog.md`의 `B1`·`B8` 완료 아카이브 이관.
- **분할 주의:** `F186b2`도 영향 파일이 많으므로 착수 시 기획 단계에서 PR 크기 재점검을 거쳐 필요 시 재분할한다.

---

## Implementation Tasks

- [ ] **T1 (P1, human: ~1.5h / CC: ~5min)** — `GameTypes.ts` — `SpellPattern` 7종 및 독립 `IGrowthSpellData`·`SpellSupportConfig`·스냅샷(`IRoundCodexSnapshot` 포함) 타입 추가
  - Surfaced by: Architecture & Outside Voice H1·H4 — 기존 `ISpellData` 무변경 비파괴 확장 및 보조 판별 유니온
  - Files: `game/assets/scripts/data/GameTypes.ts`
  - Verify: `pnpm exec tsc --noEmit`
- [ ] **T2 (P1, human: ~4h / CC: ~15min)** — `GrowthStatLogic.ts` — SP 경제 비용 7종, 도감 압축 자격 분리, 카탈로그 해금·엄격 어댑터, `B1`/`B8`·후속탄·`markCastStatusTarget`, 도감 포함 스냅샷·정수 비율 SP 반올림, 보조 4종 안전 가드 구현
  - Surfaced by: Architecture, Code Quality & Outside Voice H1·H3·H7·H8·M1~M5·D2·D3
  - Files: `game/assets/scripts/logic/spell/GrowthStatLogic.ts`
  - Verify: `pnpm exec vitest run tests/game/spell/GrowthStatLogic.test.ts --reporter=dot`
- [ ] **T3 (P1, human: ~3h / CC: ~10min)** — `GrowthStatLogic.test.ts` — 16종 128조합 독립 기대값, 올맥스·결합 검산, SP 정수 반올림 회귀, 보조 교차 레벨·동률 RNG·80% 가동률 캡, 도감 불변성, `SaveLogic`/`applyDefense` 왕복 테스트 작성
  - Surfaced by: Test review & Outside Voice H1·H2·H3·H8·M1·M5
  - Files: `tests/game/spell/GrowthStatLogic.test.ts`
  - Verify: `pnpm wf verify`
- [ ] **T4 (P2, human: ~20min / CC: ~3min)** — 정본·`.meta` — `mvp-rewards-save.md` §6 2분할 표 동기화 및 `SpCrystal.prefab.meta` 포함·`GrowthStatLogic.ts.meta` 인게임 검증
  - Surfaced by: Scope Challenge D1 & 사용자 요청
  - Files: `docs/planning/mvp-rewards-save.md`, `game/assets/prefabs/SpCrystal.prefab.meta`
  - Verify: `node .claude/workflow.mjs check-links`, `node .claude/workflow.mjs check-docs`, `node .claude/workflow.mjs check-meta`

---

## Decision ledger

### D1: `F186b` 2분할 여부 (`F186b1` 순수 코어 + `F186b2` 데이터·레거시 전환)
- **State:** approved
- **Actual answer:** A) 2분할 진행 (사용자 확정)
- **Accepted scope:** `F186b1` 순수 코어·독립 타입·테스트·`SpCrystal.prefab.meta`·정본 §6 및 `next-up.md §0` 동기화, `F186b2` 핸드오프.

### D2: `sages_eye` 쿨다운 감소 예산 단위 및 동률 순서
- **State:** approved
- **Actual answer:** A) 현재 남은 시간(`remainingSec`) 비율 + 정수 퍼센트 예산(`50 + 34 * lv`) + 남은 쿨다운 내림차순 유지 + 동률 시 무작위 선택(`rng` 주입) + 동일 프레임 초기화 다음 틱 발동 (사용자 확정)
- **Accepted scope:** `resolveSagesEyeReduction`에 정수 퍼센트 예산·중복 ID 제거·동률 구간 `rng` 셔플·빈 후보 내부쿨 미소모 구현. 현행 정본 §3.2 유지.

### D3: `flame_pillar` 바닥 장판 틱 피해의 `B1` 발사체 페널티 적용 여부
- **State:** approved
- **Actual answer:** 2번(A) 즉발 폭발과 바닥 불장판 틱 둘 다 `B1` 페널티 적용, 현행 정본 유지 + 화염 기둥 연출(낙하 vs 상승)·다발 배치(전맵 랜덤 — 보스전 플레이어 뒤 제외 — vs 표적 주위 겹침)는 `F191` 디자인 검토 메모 기록 (사용자 확정)
- **Accepted scope:** `effZoneTickDamage`에 `projectilePenalty` 동일 적용 + `F191` 재검토 메모 본 문서 §1.4 기록.

### D4: 독립 코드 리뷰어 선택
- **State:** approved
- **Actual answer:** A) `gpt` (`codex exec`, `gpt-6.3-astra` high) (사용자 확정)
- **Accepted scope:** `node .claude/workflow.mjs set-reviewer gpt` 기록 완료.

### D5: Codex 외부 설계 리뷰 보완 6건(`H1`~`H8`·`M1`~`M5`·과잉 설계 축소) 반영 여부
- **State:** approved
- **Actual answer:** A) 6건 일괄 반영 (사용자 확정)
- **Accepted scope:** 도감 스냅샷 포함, 독립 `IGrowthSpellData`+보조 판별 유니온(기존 `ISpellData` 무변경), 엄격 `buildSaveSpellCatalog`, ES2017 정수 비율 SP 반올림, 경계/128조합 테스트 보강, `F186b2` 핸드오프 보강.

Approval readiness: PASS (D1, D2, D3, D4, D5 all approved with user answers)

---

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Outside Review | `codex exec` (`gpt-6.3-astra`) | Independent 2nd opinion | 1 | completed | 8 high, 5 medium — all resolved via D2·D3·D5 |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | 0 open issues, 0 critical gaps (D1~D5 resolved) |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | — |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

- **OUTSIDE COVERAGE:** `codex` (`gpt-6.3-astra` high), `plan-review`, `completed`, 8 high / 5 medium findings (all resolved in D2·D3·D5).
- **CROSS-MODEL:** Native Gemini Neon (`xhigh`) + external Codex (`gpt-6.3-astra` high) converged on D1 2-way split, D2 remaining-cooldown integer-percent budget, D3 B1 on zone ticks, and H1–H8 mitigations; user refined D2 tie-break to seeded RNG and recorded F191 flame_pillar visual memo.
- **VERDICT:** ENG + OUTSIDE CLEARED — ready for user plan approval (`기획승인`).

NO UNRESOLVED DECISIONS
