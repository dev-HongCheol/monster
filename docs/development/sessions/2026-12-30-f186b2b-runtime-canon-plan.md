# F186b2b 8슬롯 동적 확장·쿨다운 차감·투사체 공유 상태 및 정본 교체 계획

- **작성일:** 2026-12-30
- **브랜치:** `feat/f186b2b-runtime-canon`
- **상태:** 계획 중 (사용자 리뷰어 선택 및 기획승인 대기)
- **대상 항목:** `F186b2b` ([`next-up.md`](../next-up.md) §0 최우선 연속 후속 — `F186b2` 2분할 중 2/2, 전체 `F186` 7분할 중 5/7, 선행 `F186b2a` 완료) · 닫는 백로그: `B1` · `B8` (부수 해소: `F11` · `F5`)
- **정본:** [`magic-system-mage.md`](../../planning/magic-system-mage.md) — 구 v0.1 뱀서라이크 본문을 피벗 1~4서클(16종) 아키텍처와 효과 메커니즘 정본으로 교체한다.
- **독립 코드 리뷰어:** `gemini` 확정 (`node .claude/workflow.mjs set-reviewer gemini` 기록 완료)

---

## 1. 문제, 목표, 대안 비교 및 범위

### 1.1 해결하려는 문제

직전 슬라이스(`F186b2a`)에서 `spells.json` 16종 개편, `ISpellData` 단일 통합, 구 `EnhancementLogic` 제거와 런타임 완제품 `eff*` 소비 전환을 마쳤다. 그러나 전투 런타임과 마법 정본 문서에 피벗 마법 시스템 계약을 마무리하는 네 가지 빈틈이 남아 있다.

1. **고정 6슬롯 제약과 8슬롯 확장 시 HUD 잘림 위험:** [`LoadoutLogic.ts`](../../../game/assets/scripts/logic/spell/LoadoutLogic.ts)는 정원이 `MAX_SLOTS = 6`에 고정돼 있어 로비 한계 돌파(`slotBreakLv` `0..2`, 최대 8슬롯)를 수용할 수 없다. [`HudController.ts`](../../../game/assets/scripts/ui/HudController.ts)도 로드 시 6개만 복제하고 `_spellRowKey`에 정원을 포함하지 않으며, [`main.scene`](../../../game/assets/scenes/main.scene)의 `SpellSlotContainer`는 6슬롯(3열×2행) 폭인 `160px`과 우하단 `Widget(Right=24)`으로 고정돼 있어 7~8슬롯(4열×2행, `216px`)으로 늘릴 때 컨테이너 폭과 정렬을 함께 조정하지 않으면 네 번째 열이 화면 오른쪽 바깥으로 잘린다.
2. **쿨다운 조회·차감 경로 부재와 동일 프레임 발동 순서 의존:** [`FireSchedulerLogic.ts`](../../../game/assets/scripts/logic/spell/FireSchedulerLogic.ts)는 `tick`·`isReady`·`consume`만 제공해 4서클 보조 마법 `sages_eye`(현자의 눈, [`SupportSpellLogic.ts`](../../../game/assets/scripts/logic/spell/SupportSpellLogic.ts) `resolveSagesEyeReduction`)가 잔여 쿨다운을 읽고 차감할 진입점이 없다. 또한 차감 결과 잔여 쿨다운이 `0`이 됐을 때 같은 프레임 안에서 즉시 `isReady === true`가 되면 `SpellCaster.update`의 로드아웃 순회 순서에 따라 어떤 마법은 같은 프레임에 바로 나가고 어떤 마법은 다음 프레임에 나가는 비결정적 동작이 생긴다.
3. **단일 명중 다발 시전 공유 상태 미연결:** `F186b1`에서 [`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)에 `multiHitDamageRatio`와 `markCastStatusTarget`을 구현했지만, [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts)와 [`Projectile.ts`](../../../game/assets/scripts/components/spell/Projectile.ts)는 여전히 각 발사체를 완전히 독립 처리한다. 그 결과 `fire_bolt`·`ice_missile`·`spark`가 다발 강화 후 동일 적에게 여러 발 맞을 때 2발째부터 `15%` 감쇠(`B1`)가 적용되지 않고, `spark`·`ice_missile`은 발사체마다 상태이상을 따로 추첨해 6발 기준 실질 정지 확률이 폭주한다. 아울러 `Projectile._despawn`이 풀 반환 시 `_explosion`과 신규 공유 상태 참조를 비우지 않으면 다음 재사용까지 이전 시전의 `Set`/`Map` 수거가 지연된다(`F11`).
4. **구 v0.1 정본 본문 잔존:** [`magic-system-mage.md`](../../planning/magic-system-mage.md)가 여전히 폐기된 인런 레벨업 카드 4종·구 16종 이름·`EnhancementLogic` 3트랙 합산식을 본문에 담고 있어, 새 코드·데이터와 정본이 서로 어긋난 상태다.

### 1.2 대안 비교

| 결정 지점 | 채택안 | 기각안과 기각 사유 |
|---|---|---|
| **8슬롯 HUD 컨테이너 폭 조정** | **런타임 동적 폭 동기화 (`UITransform` + `Widget.updateAlignment` + `Layout.updateLayout`) (채택):** `HudController`가 8개 슬롯을 1회 생성한 뒤 `maxSlots`에 맞춰 초과 슬롯을 숨기고 컨테이너 폭(`6슬롯=160px`, `7~8슬롯=216px`)과 우하단 정렬을 즉시 맞춘다. `main.scene` 수정 0건, 6슬롯 기본 배치 0px 변화 | `main.scene` 폭을 `216px`로 고정(기각): 6슬롯 기본 상태에서 오른쪽 1열이 빈 여백으로 남아 우하단 정렬이 어긋나고 불필요한 씬 변경이 생김 |
| **시전별 공유 상태 로직 위치** | **기존 `GrowthStatLogic.ts` 확장 (채택):** 이미 `multiHitDamageRatio`·`markCastStatusTarget`이 있는 모듈에 `IProjectileCastState`·`createProjectileCastState`·`resolveSingleHitDamage`를 추가한다. 신규 `.ts`/`.meta` 파일 0건, Vitest 완전 커버 | 별도 신규 모듈 `ProjectileCastStateLogic.ts` 생성(기각): 40줄짜리 헬퍼 때문에 신규 `.meta` 파일 생성(Cocos 에디터 왕복)과 모듈 분산 비용이 생김 |
| **1발 시전 공유 상태 할당** | **`!explosion && plan.length > 1`일 때만 생성 (채택):** 1발 시전에서는 동일 적 2회 명중 자체가 불가능하므로 `castState = null`을 넘겨 기본 시전 핫패스의 `Map`/`Set` 할당을 0건으로 유지한다 | 모든 단일 명중 시전마다 생성(기각): 기본 1발 시전에서도 매 발사마다 불필요한 `Map`+`Set` 객체가 생성됨 |
| **`magic-system-mage.md` 절 구조 교체 방식** | **기존 절 번호 골격 유지 + 폐기 절 번호 비움 + 외부 앵커(`§7.6`) 보존 (채택):** [`docs-references.md`](../spec/docs-references.md#5-절-번호--위치는-보장하고-의미는-보장하지-않는다) §5에 따라 재번호·번호 재사용을 피하고, 과거 세션이 참조하는 `#76-발사체-수-밸런스-룰--발사체당-데미지-페널티`와 코드 주석(`§3`·`§4`·`§9.3`·`§9.4`·`§10.1`·`§10.2`)의 위치를 유지하면서 본문을 피벗 정본으로 전면 교체한다. 16종 개별 수치는 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지)에 소유권을 지목해 값 의존을 차단한다 | §1~§7로 새로 재번호(기각): 과거 세션의 `§7.6` 앵커 링크가 `wf check-links`에서 깨지고, 코드 주석의 절 번호가 전부 엉뚱한 절을 가리키게 됨 |

### 1.3 성공 기준

1. [`LoadoutLogic.ts`](../../../game/assets/scripts/logic/spell/LoadoutLogic.ts)가 `SaveLogic` 상수(`BASE_MEMORIZE_SLOTS = 6`, `MAX_SLOT_BREAK_LV = 2`)를 단일 출처로 삼아 `MAX_LOADOUT_SLOTS = 8`과 동적 `maxSlots`(`6..8` 클램프, 생성자 기본값 `6`, `setMaxSlots(limit)`)를 제공하고, 축소 시 기존 보유 마법을 삭제하지 않으면서 추가 장착을 차단한다.
2. [`HudController.ts`](../../../game/assets/scripts/ui/HudController.ts)가 로드 시 최대 8개 슬롯을 생성하고 활성 한도 초과 슬롯을 비활성화하며, `_spellRowKey`에 `maxSlots`를 포함하고 [`SpellIconRowLogic.ts`](../../../game/assets/scripts/logic/ui/SpellIconRowLogic.ts)의 `computeSpellContainerWidth`로 컨테이너 폭과 `Widget`/`Layout` 정렬을 동기화한다.
3. [`FireSchedulerLogic.ts`](../../../game/assets/scripts/logic/spell/FireSchedulerLogic.ts)가 `getRemaining`, `getAllRemaining`(방어 복사본, `forEach`로 Babel loose 호환 유지), `setRemaining`, `applyCooldownReductions`를 제공하고, 쿨다운 중이던 마법이 차감으로 `0`이 되면 같은 프레임에서는 `isReady === false`를 유지한 뒤 다음 `tick`부터 발동하는 D2 프레임 계약을 지킨다.
4. [`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)·[`Projectile.ts`](../../../game/assets/scripts/components/spell/Projectile.ts)·[`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts)가 단일 명중 다발 시전 시 공유 상태(`IProjectileCastState`)를 시전당 1회 생성·전달해, 동일 적 2발째부터 `15%` 피해 감쇠(`B1`)와 시전당 적 1회 상태이상 추첨을 실런타임에 적용하고, `_despawn`에서 공유 참조를 모두 해제한다(`F11`).
5. [`magic-system-mage.md`](../../planning/magic-system-mage.md)가 피벗 1~4서클(16종) 아키텍처와 효과 메커니즘 정본으로 교체돼 `CanonDoc.test.ts`·`DocLinks.test.ts`·`DocsReferences.test.ts`·`pnpm wf check-links`·`pnpm wf check-docs`와 전체 `pnpm wf verify`가 통과한다.
6. `pr-ready` 단계에서 `next-up.md` `§0`·`§1` 정리와 함께 [`backlog.md`](../backlog.md)의 `B1`·`B8`을 [`backlog-archive.md`](../backlog-archive.md)로, [`backlog-implement.md`](../backlog-implement.md)의 부수 해소 항목 `F11`·`F5`를 `backlog-implement-archive.md`로 마감한다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)):** `§0` 최우선 연속 후속 `F186b2b`가 본 슬라이스의 직접 대상이다.
- **보관 백로그 키워드 검색:**
  - [`backlog.md`](../backlog.md): **`B1`**(곱연산 발사체 페널티·단일/관통 후속탄 `15%`·`flame_pillar` `20%`)과 **`B8`**(`fireball` 시전당 적 1회 중복 제거 + `B1` 면제)이 `F186b` 완료 마감 대상으로 등재돼 있으며, 이번 슬라이스의 `Projectile` 공유 상태 실연결로 코드·정본 반영이 완결된다.
  - [`backlog-implement.md`](../backlog-implement.md): **`F11`**(`Projectile._despawn`에서 `_explosion = null` 해제)과 **`F5`**(`Projectile.ts:110` 노후 주석 정리)가 이번에 직접 수정하는 `Projectile._despawn`·`_checkEnemyHit`와 맞물려 부수 해소된다. `F15`(폭발+CC 동시 보유 마법, 미발현)·`F181`(본편 전역 단독 `§` 정리)·`F173`(`roundDurationSec` 이관, `F186c`)·`F9`(UICamera 정렬)는 범위 밖이다.
- **범위 밖 (비목표):**
  - `sages_eye`·`double_cast`·`mana_shield`·`arcane_mark`의 실제 전투 발동 배선과 미구현 패턴 7종 전투 구현(`F191`) — 이번 슬라이스는 `FireSchedulerLogic` 쿨다운 조회·차감 진입점과 정본 계약까지만 준비한다.
  - `main.scene`·`SpellSlot.prefab` 에셋 수정 및 신규 `.ts`/`.meta` 생성.
  - `CalendarSpawnLogic`·`BossEncounterLogic`·`zone-tracks.json`·`bosses.json`(`F186c`) 및 아이템/인벤토리(`F186d`).

---

## 2. 변경 파일과 의존성 경계

| 영역 | 파일 | 구분 | 핵심 역할 | 예상 순변경 |
|---|---|---|---|---|
| **로드아웃·HUD** | [`LoadoutLogic.ts`](../../../game/assets/scripts/logic/spell/LoadoutLogic.ts) | 수정 | `SaveLogic` 상수 연동 `MAX_LOADOUT_SLOTS = 8`, 동적 `maxSlots`(`6..8` 클램프), `setMaxSlots(limit)` | +35 / -10 |
| | [`SpellIconRowLogic.ts`](../../../game/assets/scripts/logic/ui/SpellIconRowLogic.ts) | 수정 | `computeSpellContainerWidth(maxSlots, slotSize, gap, rows?)` 추가 및 JSDoc 갱신 | +22 / -3 |
| | [`HudController.ts`](../../../game/assets/scripts/ui/HudController.ts) | 수정 | 8슬롯 사전 생성, 활성 한도 토글, `_spellRowKey`에 `maxSlots` 포함, 컨테이너 폭·`Widget`·`Layout` 동기화 | +38 / -12 |
| **스케줄러** | [`FireSchedulerLogic.ts`](../../../game/assets/scripts/logic/spell/FireSchedulerLogic.ts) | 수정 | `getRemaining`, `getAllRemaining`, `setRemaining`, `applyCooldownReductions`, `_deferredReady` D2 프레임 계약 | +65 / -4 |
| **투사체 공유 상태** | [`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts) | 수정 | `IProjectileCastState`, `createProjectileCastState`, `resolveSingleHitDamage` 추가 | +35 / -0 |
| | [`Projectile.ts`](../../../game/assets/scripts/components/spell/Projectile.ts) | 수정 | `init(..., castState?)` 수용, 단일 명중 `resolveSingleHitDamage` + `markCastStatusTarget` 적용, `_despawn` 참조 정리(`F11`)·주석 정비(`F5`) | +28 / -10 |
| | [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts) | 수정 | `setMaxSlots(limit)` 위임, 단일 명중 다발 시전 시 `createProjectileCastState` 1회 생성·공유 | +20 / -4 |
| **정본 문서** | [`magic-system-mage.md`](../../planning/magic-system-mage.md) | 수정 | 피벗 1~4서클 16종·효과 메커니즘 정본으로 전면 교체 (약 240줄, 기존 480줄 대비 약 -240줄 순감소) | 전면 교체 |
| **테스트 (기존 확장)** | [`MagicLoadoutCore.test.ts`](../../../tests/game/spell/MagicLoadoutCore.test.ts) · [`SpellIconRow.test.ts`](../../../tests/game/ui/SpellIconRow.test.ts) · [`LoadoutRuntime.test.ts`](../../../tests/game/spell/LoadoutRuntime.test.ts) · [`GrowthStatLogic.test.ts`](../../../tests/game/spell/GrowthStatLogic.test.ts) | 수정 | 8슬롯·폭 계산·쿨다운 차감(D2)·시전 공유 상태 단위/통합 회귀 테스트 누적 (신규 파일 0건) | 별도 집계 |

**신규 `.ts` / `.meta` 파일 수:** **0건** · **씬/프리팹 변경:** **0건**

**의존성 방향 (단방향 DAG, 런타임 순환 참조 0건):**
```
GameTypes.ts  ◄────────────────────────────  SaveLogic.ts (BASE_MEMORIZE_SLOTS, MAX_SLOT_BREAK_LV)
   ▲                                                ▲
   ├── FireSchedulerLogic.ts (import type)          ├── LoadoutLogic.ts (MAX_LOADOUT_SLOTS, setMaxSlots)
   ├── GrowthStatLogic.ts (IProjectileCastState)    │
   │        ▲                    ▲                  ├── SpellCaster.ts (setMaxSlots, castState 생성)
   │        │                    │                  │        ▲
   │   Projectile.ts ────────────┘                  │        │
   └── SpellIconRowLogic.ts (computeSpellContainerWidth) ◄── HudController.ts
```

---

## 3. 모듈별 상세 구현 사양

### 3.1 8슬롯 동적 확장 — `LoadoutLogic` · `SpellIconRowLogic` · `HudController` · `SpellCaster`

> **쉬운 풀이:** 기본 6칸이던 마법 장착 칸을 한계 돌파에 따라 7칸·8칸까지 늘릴 수 있게 하고, 화면 우하단 마법 아이콘 묶음도 활성 칸 수에 맞춰 오른쪽이 잘리지 않도록 폭을 자동으로 넓혀 보여 준다.

- **[`LoadoutLogic.ts`](../../../game/assets/scripts/logic/spell/LoadoutLogic.ts):**
  - `SaveLogic.ts`에서 `BASE_MEMORIZE_SLOTS`(`6`)와 `MAX_SLOT_BREAK_LV`(`2`)를 import해 단일 출처를 유지한다.
  - 상수:
    - `export const MAX_SLOTS = BASE_MEMORIZE_SLOTS;` (기본 슬롯 정원 `6` — 기존 import 호환 유지)
    - `export const MAX_LOADOUT_SLOTS = BASE_MEMORIZE_SLOTS + MAX_SLOT_BREAK_LV;` (최대 확장 정원 `8`)
  - 내부 클램프 함수 `clampSlotLimit(limit: number): number`: 유한 숫자가 아니면 `BASE_MEMORIZE_SLOTS`(`6`)로 폴백하고, 유한 숫자면 `Math.floor(limit)`을 `[BASE_MEMORIZE_SLOTS, MAX_LOADOUT_SLOTS]`(`6..8`) 범위로 고정한다.
  - `constructor(maxSlots: number = BASE_MEMORIZE_SLOTS)`: `_maxSlots = clampSlotLimit(maxSlots)`.
  - `get maxSlots(): number`: 현재 활성 슬롯 한도 반환.
  - `get isFull(): boolean`: `this._spells.length >= this._maxSlots`.
  - `setMaxSlots(limit: number): number`: `_maxSlots = clampSlotLimit(limit)`으로 갱신하고 적용된 값을 반환한다. 한도가 현재 보유 마법 수보다 작아져도 기존 `_spells` 배열을 임의로 잘라내지 않고, `isFull`을 즉시 `true`로 만들어 추가 장착만 막는다.
- **[`SpellIconRowLogic.ts`](../../../game/assets/scripts/logic/ui/SpellIconRowLogic.ts):**
  - 순수 함수 `computeSpellContainerWidth(maxSlots: number, slotSize: number, gap: number, rows = 2): number` 추가:
    - `safeSlots = Math.max(1, Number.isFinite(maxSlots) ? Math.floor(maxSlots) : 1)`
    - `safeRows = Math.max(1, Number.isFinite(rows) ? Math.floor(rows) : 1)`
    - `safeSlotSize = Number.isFinite(slotSize) && slotSize > 0 ? slotSize : 0`
    - `safeGap = Number.isFinite(gap) && gap > 0 ? gap : 0`
    - `cols = Math.ceil(safeSlots / safeRows)` → `cols * safeSlotSize + Math.max(0, cols - 1) * safeGap` 반환.
    - 검증값(`slotSize = 48`, `gap = 8`, `rows = 2`): 6슬롯 → `160px`, 7~8슬롯 → `216px`.
- **[`HudController.ts`](../../../game/assets/scripts/ui/HudController.ts):**
  - `_initSpellSlots()`: `MAX_LOADOUT_SLOTS`(`8`)개 프리팹을 1회 인스턴스화해 `spellSlotContainer`에 붙이고, `i >= MAX_SLOTS`(`6..7`)는 초기 `node.active = false`로 숨긴다. `_registerLabHandle()`은 8개 전체의 `Label`을 등록해 실험실 폰트 주입 시 7·8번 슬롯 폰트 누락을 막는다.
  - `_lastMaxSlots: number = MAX_SLOTS` 필드를 두고, `_updateSpellRow()`에서 `maxSlots = Math.min(this._spellSlots.length, caster.loadout.maxSlots)`와 `key = `${maxSlots}|${ownedIds.join(',')}` `로 변경 여부를 판정한다.
  - 변경 시 `buildSpellIconRow(ownedIds, (id) => dm.getSpell(id), maxSlots)`를 호출하고, `0..maxSlots - 1`은 `active = true` + `_applySlot`, `maxSlots.._spellSlots.length - 1`은 `active = false`로 전환한다.
  - `maxSlots !== this._lastMaxSlots`이면 `_lastMaxSlots = maxSlots`로 갱신하고 `_syncSpellContainerLayout(maxSlots)`를 호출한다:
    - `UITransform.setContentSize(width, uiTransform.height)`로 2줄 고정 그리드 폭을 갱신한다(`Layout`의 `constraint === Layout.Constraint.FIXED_ROW && constraintNum > 0`이면 `layout.constraintNum`, 아니면 `2`, `spacingX = layout ? layout.spacingX : SIZES.GAP`, `slotSize = SIZES.SKILL_SLOT`).
    - Cocos 3.8 공식 동작에 맞춰 `widget?.updateAlignment()`(우하단 `Right=24` 기준 좌측 확장)와 `layout?.updateLayout()`(활성 자식 즉시 재배치)을 순차 호출한다.
- **[`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts):**
  - `setMaxSlots(limit: number): number` 공개 위임 메서드를 추가해 `this._loadout.setMaxSlots(limit)`을 노출한다(`F188`/`F189` 로비 출격 스냅샷 연동 대비).

### 3.2 잔여 쿨다운 조회·차감과 D2 프레임 계약 — `FireSchedulerLogic`

> **쉬운 풀이:** 4서클 보조 마법 '현자의 눈'이 다른 마법들의 남은 대기 시간을 조회해 깎아 줄 수 있게 하고, 방금 0초가 된 마법이 같은 프레임 안에서 순서에 따라 들쭉날쭉 바로 나가지 않도록 다음 프레임부터 발동하게 고정한다.

- **[`FireSchedulerLogic.ts`](../../../game/assets/scripts/logic/spell/FireSchedulerLogic.ts):**
  - 내부 상태 `private _deferredReady = new Set<string>()` 추가 — 이번 프레임에 쿨다운 차감으로 `0`이 돼 다음 `tick`까지 발동이 유예된 마법 ID 집합이다.
  - `tick(dt: number, activeIds: string[])`: 진입부에서 `this._deferredReady.clear()`를 호출해 이전 프레임에 유예된 마법을 해제한 뒤 기존 `dt` 감산 및 비활성 마법 정리(`Array.from(this._timers.keys())`, F150 Babel loose 호환)를 수행한다.
  - `isReady(id: string): boolean`: `if (this._deferredReady.has(id)) return false;`를 먼저 확인한 뒤 기존 `t !== undefined && t <= 0` 판정을 반환한다.
  - `consume(id: string, cooldown: number): void`: `this._deferredReady.delete(id)` 후 `this._timers.set(id, cooldown)`.
  - `getRemaining(id: string): number`: 타이머가 등록돼 있고 `t > 0`이면 `t`, 미등록이거나 `t <= 0`이면 `0`을 반환한다.
  - `getAllRemaining(): Map<string, number>`: 새 `Map<string, number>`를 만들어 `this._timers.forEach((t, id) => snapshot.set(id, t > 0 ? t : 0))`로 채워 반환한다(외부 변형 차단 및 F150 이터레이터 스프레드 회피).
  - `setRemaining(id: string, sec: number): boolean`:
    - `!this._timers.has(id)`이거나 `typeof sec !== 'number' || !Number.isFinite(sec)`이면 `false` 반환(미등록 유령 타이머 주입 및 `NaN` 오염 차단).
    - `const prev = this._timers.get(id) ?? 0;`
    - `const clamped = Math.max(0, sec);`
    - `this._timers.set(id, clamped);`
    - `if (prev > 0 && clamped === 0) this._deferredReady.add(id);` (D2 프레임 계약: 쿨다운 중이던 마법이 0이 되면 이번 프레임 발동 유예)
    - `else if (clamped > 0) this._deferredReady.delete(id);` (이미 `prev <= 0`이었던 마법은 원래 준비 상태를 보존하고, 이미 유예 중이던 마법의 중복 0 설정은 유예를 유지한다.)
    - `return true;`
  - `applyCooldownReductions(reductions: readonly Pick<ISagesEyeReduction, 'spellId' | 'newRemainingSec'>[]): number`:
    - `SupportSpellLogic.resolveSagesEyeReduction`의 `reductions` 배열을 그대로 받아 순회한다.
    - 등록된 마법이 아니거나 현재 `current = this.getRemaining(r.spellId)`가 `0` 이하거나 `r.newRemainingSec`이 유한 숫자가 아니면 건너뛴다.
    - 감소 전용 보장을 위해 `next = Math.min(current, Math.max(0, r.newRemainingSec))`로 계산해 `this.setRemaining(r.spellId, next)`를 호출하고(감소 적용 시 `applied++`), 총 적용 건수를 반환한다.

### 3.3 단일 명중 시전별 공유 상태와 풀 위생 — `GrowthStatLogic` · `Projectile` · `SpellCaster`

> **쉬운 풀이:** 한 번에 여러 발을 쏘는 파이어 볼트·아이스 미사일·스파크가 같은 적에게 여러 발 꽂힐 때 첫 발만 100% 피해를 주고 두 번째 발부터는 15% 피해만 넣으며, 정지·슬로우 확률 판정도 시전당 적마다 딱 한 번만 굴리도록 실제 투사체에 연결한다.

- **[`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts):**
  - 인터페이스 `IProjectileCastState`:
    ```ts
    export interface IProjectileCastState {
      readonly hitCounts: Map<number, number>;
      readonly rolledStatusTargets: Set<number>;
      readonly multiHitFollowupRatio?: number;
    }
    ```
  - `createProjectileCastState(multiHitFollowupRatio?: number): IProjectileCastState`: 빈 `Map`·`Set`과 후속탄 비율을 담은 시전 공유 상태를 생성한다.
  - `resolveSingleHitDamage(baseDamage: number, spawnId: number, castState: IProjectileCastState | null): number`:
    - `safeDamage = safeNonNegative(baseDamage)`. `safeDamage === 0 || !castState`이면 `safeDamage` 반환.
    - `!Number.isSafeInteger(spawnId)`이면 `0` 반환(`markCastStatusTarget`의 안전 정수 계약과 일관).
    - `hitIndex = castState.hitCounts.get(spawnId) ?? 0`, `castState.hitCounts.set(spawnId, hitIndex + 1)`, `return safeDamage * multiHitDamageRatio(hitIndex, castState)`.
- **[`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts):**
  - `Directional` 발사 루프에서 `explosion`과 `status`를 만든 뒤, `const castState = !explosion && plan.length > 1 ? createProjectileCastState(spell.multiHitFollowupRatio) : null;`을 시전당 1회 생성해 `_spawnShot`으로 전달한다.
  - 1발 시전(`plan.length === 1`)과 폭발형(`fireball`)은 `castState = null`을 넘겨 불필요한 `Map`/`Set` 할당을 피한다.
- **[`Projectile.ts`](../../../game/assets/scripts/components/spell/Projectile.ts):**
  - `private _castState: IProjectileCastState | null = null;` 필드 추가 및 `init(..., castState: IProjectileCastState | null = null)` 선택 인자 추가.
  - `_checkEnemyHit`: 단일 명중 분기(`!this._explosion`)에서 `const damage = resolveSingleHitDamage(this._damage, enemy.spawnId, this._castState);`를 계산해 `enemy.takeDamage(damage)`를 호출한 뒤 `this._applyStatus(enemy)`를 호출한다. (이 과정에서 `_checkEnemyHit` 내부의 노후 `takeDamage → unregisterEnemy` 주석도 현재 연출 후 풀 반환 흐름에 맞게 함께 정비해 `F5`를 해소한다.)
  - `_applyStatus(enemy: EnemyController)`: `this._castState`가 있으면 `if (!markCastStatusTarget(this._castState.rolledStatusTargets, enemy.spawnId)) return;`으로 시전당 적 1회만 추첨하도록 막는다. 1발째 추첨이 실패했더라도 `rolledStatusTargets`에 기록되므로 후속 발사체의 재추첨을 원천 차단한다.
  - `_despawn()`: 풀 반환 직전 `this._castState = null; this._explosion = null; this._status = null;`을 실행해 풀에 대기 중인 노드가 이전 시전의 `Map`·`Set` 참조를 붙잡지 않게 정리한다(`F11` 해소).

### 3.4 정본 교체와 백로그 마감 — `magic-system-mage.md` · `B1` · `B8` · `F11` · `F5`

> **쉬운 풀이:** 옛날 뱀서라이크 카드 강화 시절 내용을 담고 있던 마법 정본 문서를 현재 피벗(1~4서클 16종·메모라이즈·8슬롯·후속탄 감쇠·보조 4종)에 맞게 새로 쓰고, 완료된 밸런스·정리 백로그를 정리한다.

- **[`magic-system-mage.md`](../../planning/magic-system-mage.md) 교체 원칙:**
  - **표준 4요소 머리말 준수 (`CanonDoc.test.ts`):** `# 마법 시스템 디자인 — 마법사 (Mage)`, 답하는 질문 인용구, `- **최초 작성:** 2026-05-30 (효과 메커니즘 통합: 2026-06-15)`, `- **상태:** CONFIRMED — 피벗 1~4서클(16종) 아키텍처 및 효과 메커니즘 정본`만 둔다. 구 피벗 전환 경고 배너와 `## 변경 이력`은 두지 않는다.
  - **소유권 경계와 값 의존 차단 (`docs-references.md` §3):** 16종 마법 개별 수치표·잔가지 곡선·SP 비용 공식·보조 4종 수치는 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2·§3을, `spells.json` 스키마와 메모라이즈 세이브 불변식은 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md#5-신규확장-json-5종-스키마-계약과-참조-무결성) §5를 소유 정본으로 지목한다. 이 문서는 **마법사 4분류 정체성, 서클·메모라이즈 로드아웃 구조, 패턴·효과·상태이상·장판·시전 단위 중복 제어·스케줄러(D2)·조합형 코드 모델**을 단독 소유한다.
  - **절 번호 보존과 외부 앵커 보호 (`docs-references.md` §5):** 기존 절 번호 골격을 유지하고 폐기된 절(`§6` 레벨업 덱, `§7.2~7.5` 구 카드 강화 트랙, `§8` 구 매트릭스, `§14` 구 Open Items)의 번호는 재사용하지 않고 비워 둔다. 과거 세션이 링크하는 `### 7.6 발사체 수 밸런스 룰 — 발사체당 데미지 페널티` 헤딩을 그대로 보존하면서 내용을 현재 `B1`/`B8`/후속탄 규칙과 소유권 포인터로 갱신한다.
  - **정본 → 결정 기록 링크 0건 (`DocLinks.test.ts`) 및 최하단 `## 기각된 대안`:** 구 v0.1 체계 폐기 항목(인런 카드 덱·빈손 시작·`EnhancementLogic` 3트랙·`facing` 발사·선형 페널티)을 세션 링크 없이 날짜와 짧은 사유 1줄씩 최하단 `## 기각된 대안`에 남긴다.
- **백로그 마감 (`pr-ready` 단계 실행):**
  - [`backlog.md`](../backlog.md) → [`backlog-archive.md`](../backlog-archive.md): `B1` · `B8` 완료 이관.
  - [`backlog-implement.md`](../backlog-implement.md) → `backlog-implement-archive.md`: 부수 해소 `F11` · `F5` 완료 이관.
  - [`next-up.md`](../next-up.md): `§0`에서 완료된 `F186b2b` 제거 및 `§1` `F186` 진행 상태(`F186b2b` 완료, 다음 `F186c`) 동기화.

---

## 4. 내장 설계 점검 (수명주기·경계·실패 모드·테스트)

### 4.1 데이터 흐름·경계 조건·실패 모드

| 실패 모드 | 위험 | 방어 경로 | 검증 수단 |
|---|---|---|---|
| 7~8슬롯 확장 시 우하단 HUD 잘림 | 4열 폭(`216px`)이 기존 `160px` 컨테이너 밖으로 넘쳐 오른쪽 끝이 잘림 | `computeSpellContainerWidth`로 폭 재계산 → `UITransform.setContentSize` → `Widget.updateAlignment()` → `Layout.updateLayout()` | `SpellIconRow.test.ts` 폭 공식 + 수동 인게임 확인 |
| 슬롯 상한 오염(`0`·음수·`NaN`·`99`) 또는 축소 시 보유 마법 유실 | 장착 영구 불가 또는 UI 배열 범위 초과·마법 강제 삭제 | `clampSlotLimit`으로 `[6, 8]` 고정, `setMaxSlots`는 `_spells` 비파괴 + `isFull` 즉시 반영 | `MagicLoadoutCore.test.ts` 경계 매트릭스 |
| 쿨다운 `0` 차감 후 같은 프레임 즉시 발동 | `SpellCaster` 배열 순서에 따른 비결정적 발사·연쇄 폭주 | `_deferredReady`로 `prev > 0 && clamped === 0` 시 이번 프레임 `isReady=false` 유지, 다음 `tick` 진입 시 해제 | `LoadoutRuntime.test.ts` D2 프레임 계약 테스트 |
| `applyCooldownReductions`에 큰 값·`NaN`·미등록 ID 전달 | 쿨다운 역증가, 타이머 `NaN` 고착, 유령 마법 등록 | 등록 여부·`current > 0`·`Number.isFinite` 확인 + `Math.min(current, Math.max(0, sec))` | `LoadoutRuntime.test.ts` 오염 방어 테스트 |
| Babel loose 모드 이터레이터 스프레드 깨짐 (`F150`) | 웹 빌드에서 `getAllRemaining` 빈 결과 또는 런타임 오류 | `this._timers.forEach(...)` 사용 (`[...map]` 미사용) | `IteratorSpreadAndViewBounds.test.ts` AST 가드 |
| 다발 시전 후속탄 과다 피해·상태이상 재추첨 폭주·풀 참조 잔류 | `fire_bolt` 단일 폭딜, `spark` 82% 영구 정지, 풀 대기 노드 `Map`/`Set` 유지 | `resolveSingleHitDamage`(`15%` 감쇠), `markCastStatusTarget`(실패 포함 1회 기록), `_despawn` null 정리 | `GrowthStatLogic.test.ts` 실 `spells.json` 시전 시나리오 |
| 정본 교체 시 외부 앵커 파손·머리말 규약 위반·세션 역참조 | `check-links` / `CanonDoc.test.ts` / `DocLinks.test.ts` 실패 | `§7.6` 헤딩 보존, 표준 4요소 머리말, `sessions/` 링크 0건, `mvp-combat-economy.md` 소유권 지목 | `CanonDoc.test.ts` · `DocLinks.test.ts` · `wf check-links` |

### 4.2 테스트 확장 맵 (기존 소유 파일 4종 확장, 신규 테스트 파일 0건)

- **[`tests/game/spell/MagicLoadoutCore.test.ts`](../../../tests/game/spell/MagicLoadoutCore.test.ts):**
  - 기본 생성자(`maxSlots === 6`)와 `new LoadoutLogic(7)` / `new LoadoutLogic(8)` 동작 검증
  - `setMaxSlots(7)` / `setMaxSlots(8)` 확장 후 7·8번째 마법 추가 허용 및 상한 초과 차단
  - 경계 클램프(`0`, `-3`, `5`, `9`, `99`, `NaN`, `Infinity`, `7.9` → `7`) 검증
  - 8개 보유 상태에서 `setMaxSlots(6)` 축소 시 기존 8개 유지 + `isFull === true` + 추가 장착 거부 + 제거로 5개 이하가 될 때 다시 추가 허용 검증
- **[`tests/game/ui/SpellIconRow.test.ts`](../../../tests/game/ui/SpellIconRow.test.ts):**
  - `buildSpellIconRow` 7·8슬롯 정원 패딩·서클 정렬·클램프 검증
  - `computeSpellContainerWidth` 6슬롯(`160`)·7슬롯(`216`)·8슬롯(`216`)·비정상 입력 방어 검증
- **[`tests/game/spell/LoadoutRuntime.test.ts`](../../../tests/game/spell/LoadoutRuntime.test.ts):**
  - `getRemaining` (미등록 `0`, 준비 상태 `0`, 쿨다운 중 잔여 시간 반환) 및 `getAllRemaining` (방어 복사본·음수 타이머 `0` 정규화)
  - `setRemaining` (미등록/`NaN`/`Infinity` 거부, 음수 `0` 클램프, 부분 차감 후 남은 틱으로 준비 완료)
  - **D2 프레임 계약:** 쿨다운 중 마법을 `setRemaining(id, 0)`으로 초기화한 같은 프레임에는 `isReady === false`이고 `getRemaining === 0`이며, 다음 `tick` 호출 뒤에 `isReady === true`가 됨을 검증. 이미 준비된 마법에 `setRemaining(id, 0)`을 호출해도 준비 상태가 유지됨과 중복 `0` 설정 시 유예가 유지됨을 검증
  - `applyCooldownReductions`와 `SupportSpellLogic.resolveSagesEyeReduction` 직결 시나리오 (예산 118%로 1순위 100% 초기화 + 2순위 18% 차감, D2 유예, 쿨다운 역증가 차단, 미등록/`NaN` 무시)
- **[`tests/game/spell/GrowthStatLogic.test.ts`](../../../tests/game/spell/GrowthStatLogic.test.ts):**
  - 실 `spells.json`의 `fire_bolt`·`ice_missile`·`spark`로 `createProjectileCastState` + `resolveSingleHitDamage` + `markCastStatusTarget` 통합 검증
  - 동일 적(`spawnId=10`) 1발 `100%`, 2·3발 `15%`, 다른 적(`spawnId=11`) `100%`, 새 시전 리셋, 풀 재사용 새 `spawnId=12` `100%`, `castState=null` 1발 경로 `100%`, 비정수 `spawnId` `0` 방어
  - 동일 시전 내 1발째 상태이상 추첨 실패 후 2·3발째 재추첨 차단, 1발째 성공 후 2발째 중복 갱신 차단, 다른 적 독립 추첨 허용

---

## 5. 설계 완료 후 PR 크기 재점검

- **핵심 변경 파일 수:** 프로덕션 코드 **7개** (`LoadoutLogic.ts`, `SpellIconRowLogic.ts`, `HudController.ts`, `FireSchedulerLogic.ts`, `GrowthStatLogic.ts`, `Projectile.ts`, `SpellCaster.ts`) + 정본 문서 **1개** (`magic-system-mage.md`) — 총 **8개** (신규 `.ts`/`.meta` 0건, 씬/프리팹 0건).
- **예상 프로덕션 코드 증감:** 약 **+243줄 / -43줄** (순증 약 **+200줄**). 정본 문서는 480줄에서 약 240줄로 오히려 순감소한다. 테스트 파일 4개는 기존 소유 파일 확장으로 별도 집계한다.
- **관심사 수:** **1개** (`F186b2` 분할 2/2 — 피벗 마법 런타임 마무리 및 `magic-system-mage.md` 정본 동기화).
- **판정:** 핵심 변경 파일 5~8개 · 프로덕션 코드 300~400줄 · 관심사 1개 기준 이내이므로 **단일 PR 유지**로 확정한다.

---

## Decision Ledger

### D1: 독립 코드 리뷰어 선택
- **State:** approved
- **Actual answer:** `gemini` (독립 서브에이전트 `Gemini Neon (High)`)
- **Accepted scope:** `node .claude/workflow.mjs set-reviewer gemini` 기록 완료.

---

## Implementation Tasks

- [ ] **T1 (P1)** — 8슬롯 동적 확장: `LoadoutLogic.ts`(`MAX_LOADOUT_SLOTS = 8`·`setMaxSlots`), `SpellIconRowLogic.ts`(`computeSpellContainerWidth`), `HudController.ts`(8슬롯 사전 생성·활성 토글·`_spellRowKey`·컨테이너 폭/정렬 동기화), `SpellCaster.ts`(`setMaxSlots` 위임)
  - Verify: `pnpm exec vitest run tests/game/spell/MagicLoadoutCore.test.ts tests/game/ui/SpellIconRow.test.ts --reporter=dot`
- [ ] **T2 (P1)** — 쿨다운 조회·차감: `FireSchedulerLogic.ts`(`getRemaining`·`getAllRemaining`·`setRemaining`·`applyCooldownReductions`·D2 프레임 계약)
  - Verify: `pnpm exec vitest run tests/game/spell/LoadoutRuntime.test.ts tests/game/shared/IteratorSpreadAndViewBounds.test.ts --reporter=dot`
- [ ] **T3 (P1)** — 단일 명중 시전별 공유 상태: `GrowthStatLogic.ts`(`IProjectileCastState`·`createProjectileCastState`·`resolveSingleHitDamage`), `Projectile.ts`(`init` 공유 상태 연결·후속탄 `15%`·적 1회 CC·`_despawn` 해제 `F11`·주석 정비 `F5`), `SpellCaster.ts`(다발 시전 `castState` 1회 생성·공유)
  - Verify: `pnpm exec vitest run tests/game/spell/GrowthStatLogic.test.ts --reporter=dot`
- [ ] **T4 (P1)** — 정본 교체 및 전체 검증: `docs/planning/magic-system-mage.md` 피벗 정본 교체, `node .claude/workflow.mjs canon-done docs/planning/magic-system-mage.md`, `pnpm wf start-verification`·`check-links`·`check-docs`·`check-meta` 통과 (백로그 `B1`·`B8`·`F11`·`F5`와 `next-up.md`는 `pr-ready`에서 확정)
