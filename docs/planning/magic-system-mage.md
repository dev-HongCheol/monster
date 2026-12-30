# 마법 시스템 디자인 — 마법사 (Mage)

> 마법사의 1~4서클 16종 아키텍처·메모라이즈 로드아웃·스케줄러와 패턴·효과 메커니즘 레이어는 어떻게 동작하나

- **최초 작성:** 2026-05-30 (효과 메커니즘 통합: 2026-06-15)
- **상태:** CONFIRMED — 피벗 1~4서클(16종) 아키텍처 및 효과 메커니즘 정본

---

이 문서는 중앙 고정형 마법 디펜스 & 증분형 파밍 기준의 마법사 마법 시스템 아키텍처와 효과 메커니즘 레이어를 소유한다. 16종 마법의 개별 수치표·잔가지 곡선·SP 비용 공식·보조 4종 수치는 [`mvp-combat-economy.md`](mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2·[`mvp-combat-economy.md`](mvp-combat-economy.md#3-보조-4종-안전-가드와-상태-이상-계약) §3이 소유하고, `spells.json` 스키마와 메모라이즈 세이브 불변식은 [`mvp-rewards-save.md`](mvp-rewards-save.md#5-신규확장-json-5종-스키마-계약과-참조-무결성) §5가 소유한다. 런타임 수치의 최종 기준은 [`spells.json`](../../game/assets/resources/data/spells.json)과 순수 로직 코드·JSDoc이다.

- **관련 정본:**
  - [`mvp-combat-economy.md`](mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) — 16종 개별 수치·가변 잔가지·보조 4종 계약
  - [`mvp-rewards-save.md`](mvp-rewards-save.md#5-신규확장-json-5종-스키마-계약과-참조-무결성) — `spells.json` 스키마·교차 참조 무결성
  - [`docs-glossary.md`](../development/spec/docs-glossary.md#8-전투--마법-시스템) — 전투·마법 용어 정의
  - [`code-conventions.md`](../development/spec/code-conventions.md) — 순수 로직(`logic/`)과 컴포넌트(`components/`) 경계

## 0. 이 문서의 역할

이 문서는 마법사의 네 분류 정체성, 서클과 메모라이즈 로드아웃 구조, 쿨다운 스케줄러 계약, 그리고 배치 패턴 × 명중 효과 × 상태이상 × 장판의 조합형 메커니즘을 정의한다. 개별 마법은 새 클래스를 늘리지 않고 이 문서의 프리미티브 조합과 `spells.json` 데이터로 구성한다.

---

## 1. 분류 (Category)

마법사는 네 분류의 마법을 사용한다.

| 분류 | 정체성 | 대표 메커니즘 |
|---|---|---|
| **화염 (`fire`)** | 직선 다발·궤도·폭발·지정 낙하 기반 화력 | 단일 다발 / 회전 궤도 / 광역 폭발 / 지속 화염 기둥 |
| **얼음 (`ice`)** | 감속·빙결 군중제어와 관통 | 슬로우 단일·노바 / 직선 관통 / 빙결 장판 |
| **번개 (`lightning`)** | 빠른 단발·정지와 다중 타격 | 고속 단발 정지 / 이동 구체 / 직선 빔 / 연쇄 번개 |
| **보조 (`support`)** | 슬롯을 점유하는 상시 패시브 | 이중 시전 / 피해 방어막 / 피해 증폭 표식 / 쿨다운 차감 |

---

## 2. 서클 (Circle)과 해금 구조

모든 마법은 1~4서클에 배치된다. 서클은 인런 카드 등급이 아니라 마법의 위상, 메모라이즈 비용, 해금 단계를 구분하는 기준이다.

- 기본 시작 마법은 1서클 `fire_bolt` 단독이다.
- 상위 서클과 미보유 마법은 로비에서 해금·메모라이즈해 출격 로드아웃에 편성한다.
- 마법별 메모라이즈 비용·해금 SP·마법책 요구 조건은 [`mvp-combat-economy.md`](mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2와 `spells.json`이 소유한다.

---

## 3. 마법 16종

### 3.1 전체 편성표

| 서클 | 화염 (`fire`) | 얼음 (`ice`) | 번개 (`lightning`) | 보조 (`support`) |
|---|---|---|---|---|
| **1** | `fire_bolt` (파이어 볼트) | `ice_missile` (아이스 미사일) | `spark` (스파크) | `double_cast` (더블 캐스팅) |
| **2** | `flame_ring` (플레임 링) | `ice_lance` (아이스 랜스) | `ball_lightning` (볼 라이트닝) | `mana_shield` (마나 쉴드) |
| **3** | `fireball` (파이어볼) | `frost_nova` (프로스트 노바) | `lightning_bolt` (라이트닝 볼트) | `arcane_mark` (마법 표식) |
| **4** | `flame_pillar` (화염 기둥) | `frost_field` (서리 지대) | `chain_lightning` (체인 라이트닝) | `sages_eye` (현자의 눈) |

### 3.2 화염 분류

- **`fire_bolt` (1서클):** 단일 직선 발사체다. 다발 시전 시 동일 적 후속탄 피해 감쇠 규칙(§7.6)을 따른다.
- **`flame_ring` (2서클):** 플레이어 주위를 회전하는 궤도 오브다. 활성 수명 동안 접촉 타격을 수행한다.
- **`fireball` (3서클):** 단일 직선 발사 후 명중 지점에 폭발 피해를 준다(직격 보너스 없음, §9.3).
- **`flame_pillar` (4서클):** 지정 지점에 낙하해 직격 피해와 지속 화염 장판 틱 피해를 준다.

### 3.3 얼음 분류

- **`ice_missile` (1서클):** 단일 직선 발사체이며 명중 시 확률로 슬로우를 건다.
- **`ice_lance` (2서클):** 직선 경로의 여러 적을 꿰뚫는 관통형 발사체다.
- **`frost_nova` (3서클):** 플레이어 중심 즉발 광역 버스트이며 범위 내 적에게 슬로우를 건다.
- **`frost_field` (4서클):** 지속 서리 지대를 형성해 범위 내 적에게 빙결을 건다.

### 3.4 번개 분류

- **`spark` (1서클):** 고속 단일 직선 발사체이며 명중 시 확률로 정지(이동 불가)를 건다.
- **`ball_lightning` (2서클):** 경로를 따라 이동하며 주변 적을 반복 타격하는 이동 구체다.
- **`lightning_bolt` (3서클):** 조준 방향으로 뻗어 나가는 직선 빔 타격이다.
- **`chain_lightning` (4서클):** 대상에서 인접 적으로 연쇄 이동하며 타격하는 번개다.

### 3.5 보조 분류 — 상시 패시브

보조 4종은 공격 마법과 같은 로드아웃 슬롯과 메모라이즈 용량을 점유하며, 구체 수치와 안전 가드 계약은 [`mvp-combat-economy.md`](mvp-combat-economy.md#3-보조-4종-안전-가드와-상태-이상-계약) §3이 소유한다.

- **`double_cast` (1서클):** 비-보조·비-메아리 시전에서 일정 확률로 같은 마법을 1회 추가 시전한다.
- **`mana_shield` (2서클):** 고정 주기마다 제한된 지속 시간(최대 가동률 80%) 동안 방어력 가산을 제공하는 보호막이다.
- **`arcane_mark` (3서클):** 우선순위 대상 1마리에게 받는 피해 증폭 표식을 부여한다.
- **`sages_eye` (4서클):** 잔여 쿨다운 내림차순으로 비-보조 마법들의 쿨다운을 순차 차감한다. `FireSchedulerLogic`의 잔여 쿨다운 조회·차감 진입점과 다음 프레임 발동 유예 계약(§10.5) 위에서 동작한다.

---

## 4. 슬롯 시스템 (메모라이즈 로드아웃)

- **동적 슬롯 정원:** 기본 6슬롯에서 한계 돌파(`slotBreakLv` 0..2)에 따라 최대 8슬롯까지 확장된다. 단일 출처 상수는 [`SaveLogic.ts`](../../game/assets/scripts/logic/shared/SaveLogic.ts)의 `BASE_MEMORIZE_SLOTS`·`MAX_SLOT_BREAK_LV`이며, [`LoadoutLogic.ts`](../../game/assets/scripts/logic/spell/LoadoutLogic.ts)가 이를 참조해 `MAX_SLOTS`·`MAX_LOADOUT_SLOTS`와 `[6, 8]` 클램프를 제공한다.
- **비파괴 축소:** 정원을 현재 보유 마법 수보다 작게 줄여도 이미 담긴 마법을 삭제하지 않고 `isFull`을 `true`로 전환해 추가 장착만 막는다.
- **분류 중복 허용·동일 마법 중복 불가:** 같은 분류의 마법을 여러 슬롯에 함께 편성할 수 있고 공격·보조 슬롯을 구분하지 않는다. 단 동일 마법 ID는 한 번만 장착한다.
- **HUD 동적 그리드 동기화:** [`HudController.ts`](../../game/assets/scripts/ui/HudController.ts)는 로드 시 `MAX_LOADOUT_SLOTS`개 슬롯을 1회 생성하고 활성 정원 초과 슬롯을 숨긴다. 정원이 바뀌면 [`SpellIconRowLogic.ts`](../../game/assets/scripts/logic/ui/SpellIconRowLogic.ts)의 `computeSpellContainerWidth`로 2줄 고정 그리드 폭을 재계산한 뒤 `Widget.updateAlignment()`와 `Layout.updateLayout()`을 순차 호출해 우하단 여백을 유지한 채 왼쪽으로 확장한다.

---

## 5. 시작 시점과 전투 진입

- 플레이어는 로비에서 편성한 메모라이즈 스냅샷(신규 세이브 기준 `fire_bolt` 단독)을 장착한 채 라운드를 시작한다.
- 전투 중 인런 카드 패널을 통한 마법 추가나 강화는 없으며, 모든 성장은 로비 메타 성장의 라운드 시작 스냅샷으로 고정된다.

---

## 7. 강화 구조와 발사체 밸런스

마법별 허용 잔가지 조합(화이트리스트), 레벨별 곡선, 본체·장비 합산식은 [`mvp-combat-economy.md`](mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2·[`mvp-combat-economy.md`](mvp-combat-economy.md#4-본체-52-스탯-도감-강화와-sp-경제-공식) §4가 소유하고, 계산의 단일 출처는 [`GrowthStatLogic.ts`](../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)다.

### 7.1 완제품 런타임 스탯 소비 원칙

[`SpellCaster.ts`](../../game/assets/scripts/components/spell/SpellCaster.ts)는 `GrowthStatProvider.getSpellRuntimeStats(spell)`가 계산한 완제품 `eff*` 수치만 소비한다. 컴포넌트 계층에서 배율을 다시 곱하지 않아 이중 배율 사고를 구조적으로 막는다.

### 7.6 발사체 수 밸런스 룰 — 발사체당 데미지 페널티

발사체 수 증가는 단일 보스 폭딜을 부풀리는 순수 이득이 아니라 군집 커버리지와 단일 피해 사이의 트레이드오프로 동작한다.

- **곱연산 발사체 페널티:** 발사체 수가 늘어날 때마다 발당 피해에 곱연산 페널티를 적용하고 하한으로 급락을 막는다. 밑수·하한 상수는 [`GrowthStatLogic.ts`](../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)의 `projectilePenaltyFor`가 소유한다.
- **폭발형·연쇄형 면제:** `fireball`처럼 시전당 적 1회만 폭발 명중하는 마법은 페널티까지 곱하면 단일 피해가 역성장하므로 `ignoreProjectilePenalty`로 면제한다. `chain_lightning`도 발사체 수 트랙이 아니라 연쇄 대상 수 트랙을 쓰므로 발사체 페널티를 적용하지 않는다.
- **동일 적 다발 후속탄 감쇠:** 단일 명중 다발(`fire_bolt`·`ice_missile`·`spark`), 관통(`ice_lance`), 그리고 `flame_pillar`의 다발 낙하 후속 폭발은 같은 시전 안에서 같은 적을 반복 타격할 때 2발째부터 후속탄 비율(`multiHitFollowupRatio`)로 피해를 감쇠한다. 단일 명중 다발 시전에서는 [`SpellCaster.ts`](../../game/assets/scripts/components/spell/SpellCaster.ts)가 시전당 1회 `IProjectileCastState`를 생성해 모든 발사체에 공유하고, [`Projectile.ts`](../../game/assets/scripts/components/spell/Projectile.ts)가 `resolveSingleHitDamage`로 누적 명중 횟수를 추적해 후속탄 감쇠를 적용한다.
- **시전당 적 1회 상태이상 랜덤 판정:** 동일 시전의 여러 발사체가 같은 적을 맞힐 때 상태이상을 발사체마다 판정하면 정지·슬로우 실질 확률이 폭주한다. `Projectile._applyStatus`는 공유 상태의 `rolledStatusTargets`에 첫 명중의 실패 결과까지 기록(`markCastStatusTarget`)해 후속 발사체의 중복 판정과 중복 갱신을 차단한다.

---

## 9. 효과 메커니즘 (레이어)

### 9.1 설계 원칙

1. **패턴과 효과의 직교 조합:** 배치 패턴(`pattern`)과 명중·발동 효과(`hitEffect`·`onHitStatus`·지속 장판 필드 `zoneTickDamage`·`zoneTickIntervalSec`·`zoneDurationSec`)는 독립 축이다. 같은 효과 프리미티브를 여러 패턴이 재사용한다.
2. **같은 시전의 겹침은 피해를 무단 증식시키지 않는다:** 폭발·노바·연쇄는 적당 시전 1회 중복 제거(§10.2)로 처리하고, 단일 명중 다발은 후속탄 감쇠와 적 1회 상태이상 랜덤 판정(§7.6)으로 제어한다. 서로 다른 마법끼리는 독립 가산한다.
3. **수치 소유권 분리:** 반경·지속시간·확률·피해량의 실제 값은 `spells.json`과 [`mvp-combat-economy.md`](mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2가 소유한다.

### 9.2 배치 패턴 (`SpellPattern`)

[`SpellPatternLogic.ts`](../../game/assets/scripts/logic/spell/SpellPatternLogic.ts)의 `isImplementedSpellPattern`이 현재 전투 런타임 구현 여부를 명시적으로 판정한다. 미구현 패턴은 빈 계획(`[]`)을 돌려주고 마법 ID당 1회 경고만 출력해 NaN 오브젝트 생성을 막는다.

| 패턴 | 정의 | 대표 마법 | 런타임 상태 |
|---|---|---|---|
| `directional` | 조준 방향으로 발사체 발사(다발 시 부채꼴 분포) | `fire_bolt` · `ice_missile` · `spark` · `fireball` | 구현 완료 |
| `nova` | 플레이어 중심 반경에 즉발 광역 버스트 | `frost_nova` | 구현 완료 |
| `orbit` | 플레이어 주위 회전 링 위에 오브 N개 배치·접촉 타격 | `flame_ring` | 구현 완료 |
| `pierce` | 직선 경로 다수 적 관통 발사체 | `ice_lance` | 미구현 차단 |
| `moving_orb` | 이동 경로 주변 반복 타격 구체 | `ball_lightning` | 미구현 차단 |
| `beam` | 조준 방향 직선 라인 타격 | `lightning_bolt` | 미구현 차단 |
| `targeted_drop` | 지정 지점 낙하 + 지속 장판 | `flame_pillar` | 미구현 차단 |
| `storm_zone` | 지속 상태이상 장판 | `frost_field` | 미구현 차단 |
| `chain` | 인접 적 연쇄 타격 | `chain_lightning` | 미구현 차단 |
| `support_passive` | 상시 보조 패시브 | `double_cast` · `mana_shield` · `arcane_mark` · `sages_eye` | 미구현 차단 |

### 9.3 명중/발동 효과 (즉발)

| 효과 | 정의 | 대표 마법 |
|---|---|---|
| **SingleHit** | 명중한 적 1마리에게 피해 적용 후 소멸. 다발 시전 시 공유 상태로 후속탄 감쇠(§7.6) 적용 | `fire_bolt` · `ice_missile` · `spark` |
| **Explosion** | 명중 지점 반경 내 적에게 시전 단위 중복 제거로 1회 광역 피해 적용(직격 보너스 없음) | `fireball` |
| **Nova** | 플레이어 중심 반경 내 적에게 1회 광역 피해 + 설정 시 상태이상 적용 | `frost_nova` |

`fireball`은 명중 시 단일 피해를 주지 않고 폭발 피해만 준다. 충돌한 적도 폭발 반경 안이므로 피해를 1회만 받으며, 빗나가면 폭발 없이 화면 밖에서 소멸한다.

### 9.4 상태이상 (CC) — 강도별 다중 타이머 모델

적 한 마리는 강도별(슬로우·정지·빙결)로 독립 타이머를 가진다. 모든 타이머가 동시에 줄어들며 매 순간 살아 있는 강도 중 가장 강한 상태만 적용한다. 길고 약한 슬로우가 짧고 강한 정지의 남은 시간을 연장하지 못하도록 타이머를 분리한다.

| 상태 | 강도 | 이동 | 접촉 피해 | 대표 마법 |
|---|---|---|---|---|
| (없음) | 0 | 정상 | 정상 | — |
| **슬로우 (`slow`)** | 1 | 감속 | 정상 | `ice_missile` · `frost_nova` |
| **정지 (`stun`)** | 2 | 완전 정지 | 유지 | `spark` |
| **빙결 (`freeze`)** | 3 | 완전 정지 | 완전 무력화 | `frost_field` |

같은 강도로 재적중하면 해당 강도 타이머를 기존 값과 새 값 중 큰 쪽으로 갱신한다. 순수 계산은 [`StatusEffectLogic.ts`](../../game/assets/scripts/logic/combat/StatusEffectLogic.ts)가 소유한다.

### 9.5 지대 / 지속 장판

지속 장판(`flame_pillar` · `frost_field`)은 수명 동안 일정 주기로 범위 내 적에게 틱 피해 또는 상태이상을 적용한다. 장판의 수명과 부여 상태이상 지속시간은 서로 다른 축으로 분리하며, 동일 시전의 중첩 장판은 적당 틱 1회만 적용한다. 세부 수치와 비중첩 규칙은 [`mvp-combat-economy.md`](mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2.4가 소유한다.

---

## 10. 가로지르는 규칙

### 10.1 조준 규칙

- **발사체형 (`directional`):** 현재 런타임은 활성 적이 있을 때만 사거리 제한 없이 가장 가까운 적을 조준해 발사한다. 적이 없으면 해당 마법의 발사를 보류하고 쿨다운을 소모하지 않아 적이 등장하는 즉시 발사된다.
- **자기중심 (`nova` · `orbit`):** 적 유무와 무관하게 쿨다운마다 발동한다.
- **`facing` 방향:** 캐릭터 시선 방향(`FacingLogic`)은 3D 층 프레임 렌더링용으로 관리한다.

### 10.2 중복 데미지 방지와 시전별 공유 상태 (풀 위생)

시전 단위 식별자는 풀에서 재사용되는 노드 참조가 아니라 `EnemyController.reset()`마다 증가하는 안정 정수 `spawnId`를 사용한다.

- **폭발형 (`Explosion`):** 한 시전의 모든 발사체가 `hitSet: Set<number>`를 공유해 적당 시전 1회 피해를 보장한다.
- **단일 명중 다발형 (`SingleHit`, `plan.length > 1`):** 한 시전의 모든 발사체가 `IProjectileCastState`(`hitCounts` + `rolledStatusTargets`)를 공유한다. 1발 시전과 폭발형은 `castState = null`을 넘겨 불필요한 `Map`·`Set` 할당을 피한다.
- **풀 반환 시 참조 해제:** `Projectile._despawn()`은 반환 직전 `_castState`·`_explosion`·`_status`를 모두 `null`로 비워, 풀에 대기 중인 노드가 이전 시전의 `Map`·`Set`과 콜백 참조를 붙잡아 메모리 수거를 지연시키지 않도록 막는다.

### 10.5 쿨다운 스케줄러와 다음 프레임 발동 유예 계약

[`FireSchedulerLogic.ts`](../../game/assets/scripts/logic/spell/FireSchedulerLogic.ts)는 보유 마법별 독립 쿨다운을 관리하고, 4서클 보조 마법 `sages_eye`가 잔여 쿨다운을 안전하게 조회·차감할 수 있는 진입점을 제공한다.

- **조회·차감 API:** `getRemaining`, `getAllRemaining`(방어 복사본, Babel loose 호환을 위해 `forEach` 순회), `setRemaining`(미등록·비유한 입력 거부, 음수 `0` 클램프), `applyCooldownReductions`(감소 전용, 역증가·미등록·`NaN` 차단).
- **다음 프레임 발동 유예 계약:** 쿨다운 중(`prev > 0`)이던 마법이 외부 차감으로 `0`이 되면 `_deferredReady` 집합에 넣어 **같은 프레임 안에서는 `isReady === false`를 유지**하고, 다음 프레임 `tick` 진입 시 유예를 해제한다. 이 계약으로 `SpellCaster.update`의 로드아웃 순회 순서에 따라 어떤 마법은 즉시 발동하고 어떤 마법은 다음 프레임에 발동하는 비결정적 동작을 차단한다. 원래 준비 상태(`prev <= 0`)였던 마법에 `0`을 써도 준비 상태는 유지되고, 유예 중인 마법에 다시 `0`을 써도 유예는 유지된다.

---

## 12. 조합형 구현 모델

마법은 개별 클래스가 아니라 `pattern` × `hitEffect` × `onHitStatus` × 지속 장판(`zoneTickDamage`·`zoneTickIntervalSec`·`zoneDurationSec`) 프리미티브 조합과 `spells.json` 데이터로 만든다. 새 메커니즘이 생길 때만 순수 로직 모듈과 `SpellCaster` 디스패치 분기를 한 번 추가하고, 기존 프리미티브 조합으로 표현되는 새 마법은 데이터와 i18n 키만 추가한다.

- **패턴 분기·미구현 차단:** [`SpellPatternLogic.ts`](../../game/assets/scripts/logic/spell/SpellPatternLogic.ts)
- **성장·페널티·시전 공유 상태:** [`GrowthStatLogic.ts`](../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)
- **보조 4종 안전 가드:** [`SupportSpellLogic.ts`](../../game/assets/scripts/logic/spell/SupportSpellLogic.ts)
- **스케줄러·다음 프레임 발동 유예 계약:** [`FireSchedulerLogic.ts`](../../game/assets/scripts/logic/spell/FireSchedulerLogic.ts)
- **로드아웃 동적 정원:** [`LoadoutLogic.ts`](../../game/assets/scripts/logic/spell/LoadoutLogic.ts)

---

## 기각된 대안

- **인런 레벨업 카드 덱(4종 카드·빈손 시작·카드 3~4장 추첨)** (2026-12-27 반전) — 중앙 고정형 마법 디펜스 & 증분형 파밍 피벗으로 전환하며 로비 메모라이즈·잔가지 성장 체계 채택
- **구 `EnhancementLogic` 3트랙(개별·분류·전역) 합산 및 선형 발사체 페널티** (2026-12-29 반전) — 단일 `GrowthStatLogic` 완제품 `eff*` 소비, 곱연산 발사체 페널티, `fireball` 페널티 면제 및 후속탄 감쇠 모델 채택
- **단일 슬롯 max/max CC 모델** (2026-06-21 반전) — 약하고 긴 슬로우가 강한 정지의 잔여 시간을 연장하는 결함으로 강도별 독립 다중 타이머 채택
- **파이어볼 직격 보너스·프로스트 노바 빙결·인페르노 Aura+DOT 모델** (2026-06-15·2026-06-24 반전) — 파이어볼 폭발 단일 피해, 얼음 빙결은 `frost_field` 집중, `flame_ring`은 궤도형 회전 오브로 확정
- **쿨다운 `0` 차감 시 같은 프레임 즉시 발동 허용** (2026-12-30) — 로드아웃 순회 순서에 따른 비결정적 발사·연쇄 폭주를 막기 위해 다음 프레임 발동 유예 계약 채택
- **단일 명중 1발 시전에서도 공유 상태(`Map`/`Set`) 무조건 생성** (2026-12-30) — 동일 적 2회 명중이 불가능한 기본 1발 시전의 불필요한 객체 할당을 피하기 위해 `!explosion && plan.length > 1`일 때만 생성
