# P-2b: 인게임 카드·레벨업 순수 절단 계획

- **날짜:** 2026-12-18
- **브랜치:** `feat/p2b-card-levelup-cut`
- **상태:** 구현 완료 (검증 중)
- **대상 항목:** `P-2b`([`next-up.md`](../next-up.md) §1)
- **정본:** [`spec/code-i18n.md`](../spec/code-i18n.md) — 동적 패밀리 키 도메인에서 `cards.json`을 제거하고 `main.scene` 코드 구동 표에서 `CardSelectPanel`과 `HudController` 레벨 키를 정리 / [`spec/code-conventions.md`](../spec/code-conventions.md) — i18n 예시에서 삭제된 `cards.json`·`CardSelectPanel`·`card.add_magic` 참조를 현행 구조로 교체

---

## 1. 문제와 목표

### 1.1 해결하려는 문제

`P-2a`에서 플레이어 이동·아레나·장애물·한강을 영구 절단했지만, 인게임 코드에는 여전히 구 v0.1 뱀서라이크의 경험치 레벨업과 랜덤 3택 카드 선택 흐름(`DeckLogic`·`ExperienceLogic`·`CardSelectPanel`·`cards.json`·`experience.json`·`GameState.LevelUp`)이 남아 있다. 피벗 마스터 로드맵([`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §1·§4·§5)에서 성장은 인게임 레벨업 카드가 아니라 정산 후 로비 3탭(`SP` 단일 재화)으로 전환되었으므로, 후속 슬라이스(`P-2c` SP 결정 자석 수확·런 타이머, `P-3a` 세이브·성장 코어)가 낡은 카드·레벨업 의존성 없이 진행되도록 이를 깨끗하게 절단해야 한다.

**단일 슬라이스 유지 근거:** 이번 작업은 파일 10개 통삭제(스크립트 3 · JSON 2 · 테스트 5)와 소비처·가드 정리로 구성되며, 실질 추가·수정 코드는 신규 회귀 테스트를 포함해 약 120~180줄이다. `CardSelectPanel`만 먼저 지우고 `GameManager.enterLevelUp`을 남기면 레벨업 발동 시 선택 패널 없이 게임이 `GameState.LevelUp` 상태에 영구 정지하는 중간 상태가 생기므로, `pivot-roadmap.md` §5의 분할 단위인 `P-2b`를 그대로 단일 PR로 완결한다.

### 1.2 성공 기준

1. 인게임 카드·레벨업 전용 스크립트 3개(`DeckLogic.ts`·`ExperienceLogic.ts`·`CardSelectPanel.ts`), 데이터 JSON 2개(`cards.json`·`experience.json`), 단위 테스트 5개를 영구 삭제한 뒤에도 TypeScript 전체 타입 검사, Biome 린트, Vitest 전체 테스트(영구 `I18nKeyGuard` 게이트 포함)가 오류 없이 통과한다.
2. `DeckManager`는 `DeckLogic`과 카드 드로우·적용·패시브를 제거한 채 마법 강화 배율 조회(`EnhancementLogic`)와 DEV·실험실 시드 적용만 제공하는 슬림 싱글톤으로 유지된다.
3. `ExperienceManager`는 `ExperienceLogic`과 레벨업 콜백을 제거한 채 드롭 아이템 풀링(`spawnXpItem`), 기본 픽업 반경 캐시, 런 누적 수집량(`collectedAmount`) 보관만 맡는 슬림 싱글톤으로 유지되어 `P-2c` SP 전환의 직전 토대가 된다.
4. `GameManager`·`HudController`·`PauseMenuLogic`·`GameTypes`에서 `GameState.LevelUp`과 레벨업 일시정지·재개·XP 바 채움·레벨 표기 경로가 완전히 제거된다.
5. `ko.json`·`en.json`에서 고아가 된 12개 키(`hud.level`, `card.add_magic`, 정적 카드 5종 `name`/`desc`)를 제거하고, `I18nKeyGuard`의 `cards.json` 도메인과 `FontProbe.ts`의 삭제된 5개 카드 설명 참조를 정리해 일반 플레이와 실험실(`?lab=font`, `?lab=measure&off=ui`) 모두 생키 노출이나 회귀 없이 동작한다.
6. `user-verification`에서 Cocos 에디터로 `main.scene`의 `CardSelectPanel` 노드 1개를 삭제·저장해 콘솔에 `Missing Script` 경고가 0건이고, 삭제 대상 고아 `.meta` 5건이 모두 정리된다.
7. 바뀐 규칙을 정본 2종([`code-i18n.md`](../spec/code-i18n.md)·[`code-conventions.md`](../spec/code-conventions.md))에 반영하고, `pr-ready` 단계에서 `next-up.md`의 `P-2b` 항목을 정리한다.

### 1.3 범위 밖 (비목표)

- **`EnhancementLogic.ts` · `ICardData` · `ICardEffect` · `IUpgradeEffect` 및 연동 테스트 7개 정리:** [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §4.1 경계 메모대로 `P-3a`에서 `EnhancementLogic`을 `GrowthStatLogic`으로 교체할 때 함께 전환한다. `ko.json`·`en.json`의 `card.spell_upgrade.*`·`card.category_upgrade.*` 4개 키도 `EnhancementLogic.buildUpgradeCards`와 `FontProbe`가 참조하므로 `P-3a`까지 유지한다.
- **SP 결정 자석 비행·80 상한 병합·`runDurationSec` 런 타이머·`XPItemController` 개편:** `P-2c` 슬라이스 범위다. 따라서 `XPItemController.ts`와 `EnemyController.ts`의 `spawnXpItem` 호출부, `Theme.ts`의 `XP_FILL`·`XP_BAR_HEIGHT` 상수는 이번 슬라이스에서 건드리지 않는다.
- **정산 화면 개편(`ResultController`·`ResultStatsLogic`·`GameResult` 필드 삭제):** `P-3d` 슬라이스 범위다. `P-2b`에서는 `GameManager._snapshotResult()`가 `GameResult.level = 1`과 패시브 6종 `0`을 기록해 기존 결과 화면이 깨지지 않도록 호환을 유지한다.
- **구 기획 정본 3종(`magic-system-mage.md`·`enemy-system.md`·`roadmap.md`) 본문 교체 및 백로그 `F79`(`main.scene` 일시정지 패널 `LocalizedLabel` 잔재):** 각각 `P-3a`/`P-3c`/`P-3e` 및 별도 씬 정리 범위이므로 이번 슬라이스 범위 밖이다.

---

## 2. 설계 대안 비교

### 2.1 `DeckManager` · `ExperienceManager` 처리 방식

- **대안 A — 두 매니저 스크립트와 `main.scene` 노드를 함께 삭제:** 지금 당장 컴포넌트 수가 2개 줄어들지만, `SpellCaster`·`EnemyController`·`GameManager`가 모두 두 싱글톤에 의존하고 있고 바로 다음 슬라이스인 `P-2c`(SP 드롭·누적)와 `P-3a`(성장 스탯 제공자)에서 같은 역할의 씬 매니저를 다시 만들어 배선해야 한다.
- **대안 B (채택) — 씬 노드·UUID 보존 슬림 유지 ([`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §4.2):** `DeckManager`는 `EnhancementLogic` 조회·시드 적용·스냅샷만 남기고, `ExperienceManager`는 드롭 풀링과 런 누적 수집량 보관만 남긴다. 이렇게 하면 `main.scene` 편집이 `CardSelectPanel` 1개 노드로 최소화되고 `P-2c`·`P-3a`가 기존 씬 배선을 그대로 이어받을 수 있다.

### 2.2 `HudController`의 `XpBar` · `LevelLabel` 및 `VfxLab` UI 측정 호환

- **대안 A — `main.scene`에서 `XpBar`·`LevelLabel` 노드까지 이번 슬라이스에서 삭제:** `main.scene`에서 삭제 대상 노드가 늘어나고, `VfxLab.ts`의 UI 몫 측정(`?lab=measure&off=ui`)이 `LabRuntime.hudControl.labels.level`을 구동하는 경로에서 라벨 1개가 빠져 기존 측정 조건(`hp`·`wave`·`timer`·`level` 4라벨)과 어긋난다.
- **대안 B — `HudController.onLoad()`에서 `xpBar.node.active = false`와 `levelLabel.node.active = false`를 둘 다 적용:** 일반 플레이에서는 둘 다 숨겨지지만, `VfxLab._setHud(active)`는 HUD 루트 노드의 `active`만 토글하고 자식 `LevelLabel`의 `active`를 켜지 않는다. 결과적으로 `?lab=measure&off=ui` 실행 시 `LevelLabel`이 비활성 상태로 남아 폰트 입힘과 문자열 갱신 측정에서 누락된다.
- **대안 C (채택) — `xpBar`는 노드 비활성 숨김, `levelLabel`은 빈 문자열 유지 + 실험실 구동 시 개방:** `VfxLab`이 참조하지 않는 `xpBar`는 `HudController.onLoad()`에서 `this.xpBar.node.active = false`로 숨겨 불필요한 렌더링과 매 프레임 `barFillStartX` 계산을 제거한다. 반면 `levelLabel`은 노드 `active`를 유지한 채 `onLoad()`에서 `this.levelLabel.string = ''`로 씬 플레이스홀더(`"LevelLabel"`)를 지우고, `update()`에서는 `!LabRuntime.hudDriven && this.levelLabel.string !== ''`일 때만 `''`로 되돌린다. 일반 플레이에서는 화면에 아무 글자도 보이지 않으며 매 프레임 문자열 대입 비용이 0이고, `?lab=measure&off=ui`에서는 `VfxLab`의 폰트 입힘·문자열 바꾸기·복원 흐름이 수정 없이 그대로 동작한다. 이후 `P-2c`에서 `LevelLabel`을 SP 표시 라벨로 자연스럽게 재활용한다.

### 2.3 `FontProbe.ts` `_tallestCard()`의 삭제된 카드 키 처리

- **대안 A — `ko.json`에 정적 카드 5종의 `card.*.desc` 키를 `FontProbe`용으로 남김:** `cards.json`이 없어진 상태에서 `I18nKeyGuard`가 해당 5개 키를 고아로 잡으므로 가드에 예외 규칙을 끼워 넣어야 해 정합 게이트의 신뢰가 떨어진다.
- **대안 B (채택) — `FontProbe._tallestCard()`에서 삭제된 `plain` 5개 참조만 제거:** `_tallestCard()`는 이미 `card.spell_upgrade.desc`와 `card.category_upgrade.desc` 조합 18건(마법 5종 × 옵션 2종 + 분류 4종 × 옵션 2종)을 함께 측정하고 있으며, 이 중 가장 긴 문구(`"아이스 미사일 쿨다운 +1레벨"`, `"라이트닝 볼트 데미지 +1레벨"` 등)가 삭제된 정적 카드 5종보다 길다. `plain` 5개 참조만 빼면 폰트 판정 화면의 카드 상자 줄바꿈·넘침 검사를 그대로 유지하면서 `ko.json`·`en.json`에서 정적 카드 키 10개를 예외 없이 정리할 수 있다.

---

## 3. 상세 변경 명세

### 3.1 영구 절단 (삭제 10개 파일)

> **쉬운 풀이:** 인게임에서 더 이상 쓰지 않는 카드 뽑기·레벨업 계산·카드 선택 UI 스크립트와 그 데이터 파일·자동 테스트를 저장소에서 완전히 지운다.

| 구분 | 삭제 대상 경로 | 비고 |
|---|---|---|
| `logic/` (2) | `game/assets/scripts/logic/DeckLogic.ts`<br>`game/assets/scripts/logic/ExperienceLogic.ts` | 순수 카드 풀·패시브·경험치 레벨업 계산 |
| `ui/` (1) | `game/assets/scripts/ui/CardSelectPanel.ts` | `main.scene`의 `CardSelectPanel` 노드 삭제 동반 |
| `resources/data/` (2) | `game/assets/resources/data/cards.json`<br>`game/assets/resources/data/experience.json` | 정적 카드 5종, 경험치 공식 데이터 |
| `tests/logic/` (5) | `tests/logic/DeckLogic.test.ts`<br>`tests/logic/ExperienceLogic.test.ts`<br>`tests/logic/MagicAddCard.test.ts`<br>`tests/logic/PassiveEffects.test.ts`<br>`tests/logic/XpBarFill.test.ts` | 삭제된 순수 로직·XP 바 채움 시작 x 전용 테스트 |

**`.meta` 파일 처리 및 고아 `.meta` 확인 규칙:** AI는 구현 단계에서 `.meta` 파일을 직접 생성·수정·삭제하지 않는다([`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §1·§5). `user-verification`에서 사용자가 Cocos 에디터를 열어 `main.scene`의 `CardSelectPanel` 노드를 삭제·저장하고 에셋을 갱신하면, 에디터가 대응 고아 `.meta` 5개(`DeckLogic.ts.meta`, `ExperienceLogic.ts.meta`, `CardSelectPanel.ts.meta`, `cards.json.meta`, `experience.json.meta`)를 자동 정리한다. `PR 승인` 뒤 커밋 전에 `pnpm wf check-meta`와 `git ls-files 'game/assets/**/*.meta'`로 위 5개 고아 `.meta`가 0건임을 직접 확인한다.

---

### 3.2 `DataManager.ts` · `DeckManager.ts` · `ExperienceManager.ts` 슬림화

> **쉬운 풀이:** 데이터 매니저에서 카드·경험치 파일 읽기를 빼고, 덱 매니저와 경험치 매니저에서 카드 선택과 레벨업 기능을 덜어 내어 전투 배율 조회와 드롭 아이템 수집이라는 꼭 필요한 역할만 남긴다.

- **`game/assets/scripts/systems/DataManager.ts`**
  - `ICardData`·`IXPData` import, `_cards`·`_xpData` 필드, `cards`·`xpData` getter를 제거한다.
  - `_loadAll()`의 `Promise.all`에서 `this._load<ICardData[]>('data/cards')`와 `this._load<IXPData>('data/experience')`를 제거해 4개 JSON(`player`, `spells`, `enemies`, `spawn-table`)만 병렬 로드한다.
- **`game/assets/scripts/systems/DeckManager.ts`**
  - `ICardData`·`DeckLogic`·`GLOBAL_UPGRADE_CAP` import와 `private _logic = new DeckLogic();` 필드를 제거한다.
  - 패시브 getter 6개(`maxHpBonus`, `moveSpeedBonus`, `pickupRangeBonus`, `maxHpLevel`, `moveSpeedLevel`, `pickupLevel`), `debugEnhancement()`, `drawCards()`, `_isMaxedGlobalCard()`, `applyCard()`를 제거한다.
  - 마법 강화 배율 조회 6종(`damageFactor`, `effectiveCooldown`, `effectiveProjectileCount`, `projectilePenaltyFactor`, `rangeFactor`, `durationFactor`), `resultSpellSnapshots()`, `onLoad()`, `start()`(DEV 시드 로드), `onDestroy()`, `applyDebugSeed()`는 그대로 유지한다.
  - 클래스 JSDoc을 현재 역할(마법 강화 배율 조회와 DEV·실험실 시드 적용 싱글톤)에 맞게 갱신한다.
- **`game/assets/scripts/systems/ExperienceManager.ts`**
  - `ExperienceLogic`·`DeckManager` import와 `_logic`, `_onLevelUp`, `level`, `currentXp`, `requiredXp`, `setOnLevelUp`, `addXp`를 제거한다.
  - `private _collectedAmount = 0;` 필드와 `get collectedAmount(): number` getter, `addCollected(amount: number): void`(비유한·0 이하 입력은 무시하고 유한 양수만 가산)를 둔다.
  - `_absorb` 콜백은 `this.addCollected(xpValue); this._xpPool?.release(node);`로 연결한다.
  - `_pickupRadius` 화살표 함수는 `DeckManager.instance?.pickupRangeBonus` 참조를 제거하고 `() => this._basePickupRadius`를 반환한다.
  - `start()`의 `DataManager.onReady` 콜백에서는 `xpData` 검사를 제거하고 `playerData`만 확인해 `this._basePickupRadius = player.pickupRadius;`를 캐시한다(누락 시 `console.error` 시끄러운 실패 유지).
  - `spawnXpItem(...)` 시그니처와 풀링 동작은 유지해 `EnemyController.ts`의 호출부를 깨뜨리지 않는다.

---

### 3.3 `GameTypes.ts` · `GameManager.ts` · `PauseMenuLogic.ts` · `PauseMenu.test.ts` 레벨업 상태 절단

> **쉬운 풀이:** 게임 상태에서 "레벨업 중" 상태를 없애고, 게임 매니저의 레벨업 일시정지·재개 함수를 제거해 전투가 레벨업 팝업으로 끊기지 않고 매끄럽게 이어지게 만든다.

- **`game/assets/scripts/data/GameTypes.ts`**
  - `GameState` enum에서 `LevelUp` 멤버를 제거한다(`Playing`, `GameOver`, `Victory`, `Paused` 4상태 유지). `GameState.Paused` JSDoc에서 `LevelUp` 언급을 정리한다.
  - 소비처가 사라진 `IXPData` 인터페이스를 제거한다.
  - `IPlayerBaseData.speed` JSDoc의 `P-2b·P-3a` 문구를 `P-3a`로 갱신한다.
  - `IUpgradeEffect`·`ICardEffect`·`ICardData`와 `GameResult`는 각각 `P-3a`(`EnhancementLogic`)와 `P-3d`(`ResultController`) 전까지 호환을 위해 유지한다.
- **`game/assets/scripts/systems/GameManager.ts`**
  - `_onDataReady()`에서 `xp.setOnLevelUp(() => this.enterLevelUp());` 호출을 제거한다(`ExperienceManager.instance` 씬 배선 존재 검사는 드롭 풀 소유자 보호를 위해 유지하고, JSDoc의 레벨업 콜백 언급만 정리한다).
  - `enterLevelUp()`과 `resumeFromLevelUp()`을 제거하고, `enterPause()` JSDoc의 "카드 선택·" 문구를 제거한다.
  - `_snapshotResult()`에서 `GameResult.level = 1;`과 `passiveHpLevel`~`passivePickupBonus` 6개 필드를 `0`으로 기록한다(`P-3d` 정산 개편 전 결과 화면 호환 유지). `ExperienceManager`는 `_onDataReady()` 존재 검사에 쓰이므로 import를 유지한다.
- **`game/assets/scripts/logic/PauseMenuLogic.ts` · `tests/logic/PauseMenu.test.ts`**
  - `PauseMenuLogic.ts` JSDoc에서 삭제된 `LevelUp` 상태 설명을 제거하고 현재 4상태(`Playing`, `Paused`, `GameOver`, `Victory`) 기준으로 정리한다.
  - `PauseMenu.test.ts`에서 `GameState.LevelUp` 테스트 케이스 1건과 주석의 카드 선택 언급을 제거한다.

---

### 3.4 `HudController.ts` · `HudFormatLogic.ts` HUD 레벨업·XP 바 정리

> **쉬운 풀이:** HUD에서 카드 선택 패널 토글과 하단 XP 바 채움 계산을 없애고, 일반 플레이 화면에 옛 XP 바와 레벨 텍스트가 보이지 않게 정리하되 UI 성능 실험실은 그대로 동작하도록 유지한다.

- **`game/assets/scripts/ui/HudController.ts`**
  - `GameState`, `UITransform`, `barFillStartX`, `ExperienceManager` import를 제거한다.
  - `@property(Node) cardSelectPanel` 필드, `_prevState` 필드, `_updateXpInfo()`, `_handleStateChange()` 메서드를 제거한다.
  - `onLoad()`:
    - `cardSelectPanel` 숨김과 `COLORS.XP_FILL` 적용 줄을 제거한다.
    - `if (this.xpBar) this.xpBar.node.active = false;`로 하단 XP 바를 숨긴다.
    - `if (this.levelLabel) this.levelLabel.string = '';`으로 `main.scene`의 기본 플레이스홀더 문자열(`"LevelLabel"`)을 비운다.
  - `update()`: `_updateHp()`, `_updateWaveInfo()`, `_updateSpellRow()`를 호출하고, `if (this.levelLabel && !LabRuntime.hudDriven && this.levelLabel.string !== '') this.levelLabel.string = '';`을 실행해 UI 몫 측정(`?lab=measure&off=ui`) 종료 후에도 일반 플레이에 잔여 레벨 문구가 남지 않게 한다.
  - `@property(Label) levelLabel`과 `_registerLabHandle()`의 `labels.level` 전달은 `VfxLab` UI 몫 측정 호환과 `P-2c` SP 라벨 재활용을 위해 유지한다.
  - 클래스·메서드 JSDoc에서 XP 바·레벨·카드 선택 패널 언급을 현재 동작에 맞게 갱신한다.
- **`game/assets/scripts/logic/HudFormatLogic.ts`**
  - 유일한 소비처와 전용 테스트(`XpBarFill.test.ts`)가 함께 제거되는 `barFillStartX` 함수를 삭제한다.
  - `barRatio` JSDoc에서 `XP 바` 언급을 정리한다.

---

### 3.5 `i18n` 카탈로그 · `I18nKeyGuard` · `FontProbe.ts` 동기화

> **쉬운 풀이:** 삭제된 카드와 레벨 표시의 번역 키 12개를 한국어·영어 사전에서 함께 지우고, 키 정합 검사와 폰트 판정 화면이 더 이상 존재하지 않는 카드 파일을 찾지 않도록 맞춘다.

- **`game/assets/resources/i18n/ko.json` · `game/assets/resources/i18n/en.json`**
  - 아래 12개 키를 양쪽 파일에서 동일하게 제거한다:
    - `hud.level`
    - `card.add_magic`
    - `card.damage_boost.name`, `card.damage_boost.desc`
    - `card.cooldown_reduce.name`, `card.cooldown_reduce.desc`
    - `card.hp_up.name`, `card.hp_up.desc`
    - `card.move_speed_up.name`, `card.move_speed_up.desc`
    - `card.pickup_range_up.name`, `card.pickup_range_up.desc`
  - `card.spell_upgrade.{name,desc}`와 `card.category_upgrade.{name,desc}` 4개 키는 `EnhancementLogic.ts`와 `FontProbe.ts`가 여전히 참조하므로 `P-3a`까지 유지한다.
- **`tests/helpers/I18nKeyGuard.ts` · `tests/logic/I18nKeyGuard.test.ts`**
  - `I18nKeyGuardInput`에서 `cardIds` 필드를 제거하고 `buildFamilyKeys()`에서 `card.<id>.{name,desc}` 조립 루프와 관련 주석을 제거한다.
  - `I18nKeyGuard.test.ts`의 `cleanInput()`에서 `cardIds`와 `card.hp_up.{name,desc}` 항목을 제거하고, 실제 카탈로그 게이트 테스트에서 `cards.json` 읽기와 `cardIds` 전달을 제거한다.
- **`game/assets/scripts/components/FontProbe.ts`**
  - `_tallestCard()`에서 삭제된 정적 카드 5종(`damage_boost`, `cooldown_reduce`, `hp_up`, `move_speed_up`, `pickup_range_up`)의 `card.${k}.desc` 조회 배열(`plain`)을 제거하고, `card.spell_upgrade.desc`·`card.category_upgrade.desc` 조합 후보만 측정하도록 정리한다.

---

### 3.6 정본 및 백로그 동기화

> **쉬운 풀이:** 코드와 테스트에서 카드 파일과 카드 선택 UI가 사라진 만큼, 다국어 정본과 코드 규약 정본의 예시와 표를 현재 구조에 맞게 고치고 마감 시 대기열에서 완료 항목을 정리한다.

1. **`docs/development/spec/code-i18n.md` (`wf canon-done` 등록):**
   - `§7.2` 동적 패밀리 키 목록에서 `` `card.<id>.{name,desc}`(cards.json) ``과 그 아래 인용 블록의 `card.<id>` 전제 문장을 제거한다.
   - `§8.3` 표의 `main.scene` 행에서 `HudController 4 · PauseController 4 · CardSelectPanel(레벨업 카드 이름 · 설명 · 중첩 키 선해석)`을 `HudController 3 · PauseController 4`로 갱신한다.
2. **`docs/development/spec/code-conventions.md` (`wf canon-done` 등록):**
   - `i18n` 절(371~383행)의 코드 예시와 설명에서 삭제된 `card.add_magic`·`CardSelectPanel._resolveDesc`·`cards.json`·`card.<id>.desc`를 현행 코드에 실재하는 `card.spell_upgrade.desc`·`spells.json`·`spell.<id>.name` 예시로 교체한다.
   - 두 정본 모두 절 제목을 바꾸지 않으므로 기존 문서 앵커가 깨지지 않는다.
3. **`docs/development/next-up.md` (`pr-ready` 단계에서 수행):**
   - 사용자 검증과 `PR 승인` 뒤 `pr-ready` 단계에서 `next-up.md` §1 활성 대기열에서 `P-2b` 행을 정리하고 다음 최우선 항목이 `P-2c`가 되도록 갱신한다.

---

## 4. `main.scene` 및 에셋 에디터 정리 절차 (`user-verification`)

Cocos 씬 파일과 `.meta` 파일은 에이전트가 직접 편집하지 않으므로, 구현 커밋과 자동 검증 완료 뒤 `user-verification` 단계에서 사용자가 Cocos Creator 3.8 에디터에서 아래 순서로 처리한다.

1. `feat/p2b-card-levelup-cut` 브랜치 상태에서 Cocos Creator 에디터로 `game/` 프로젝트를 연다. (`CardSelectPanel.ts`가 삭제되어 `UICanvas > CardSelectPanel` 노드에 일시적으로 `Missing Script`가 표시되는 것은 정상이다.)
2. `main.scene`을 열고 Hierarchy에서 **`UICanvas > CardSelectPanel`** 노드(하위 `CardButton_0`~`CardButton_2` 포함)를 삭제한다.
3. `UICanvas > HUD`의 `HudController` 인스펙터에서 `cardSelectPanel` 슬롯이 사라졌고, `hpLabel`·`waveLabel`·`timerLabel`·`levelLabel`·`hpBar`·`xpBar`·`spellSlotPrefab`·`spellSlotContainer` 배선에 오류가 없는지 확인한다.
4. `Canvas > DeckManager`·`Canvas > ExperienceManager` 노드가 `Missing Script` 없이 정상 유지되는지 확인한다.
5. `main.scene`을 저장(`Ctrl+S`)하고 에디터 Assets 패널 갱신 후 콘솔을 비운 뒤 씬을 다시 열거나 프리뷰를 실행해 **`Missing Script` 경고 0건**을 확인한다.
6. 인게임 수동 확인:
   - 일반 게임 실행 시 화면에 하단 노란 XP 바와 `"Lv.1"` / `"LevelLabel"` 문자열이 보이지 않으며, 적 처치 시 드롭 아이템이 정상 생성되고 50px 반경 내 근접 드롭이 흡수돼도 카드 선택 팝업이나 게임 멈춤 없이 전투가 계속 진행되는지 확인한다.
   - ESC 일시정지·재개·재시작·메인 메뉴 이동, 사망 시 결과 화면(`result.scene`) 전환과 재시도, 실험실(`?lab=font`, `?lab=measure&off=ui`, `?lab=compare`)이 콘솔 오류와 생키 노출 없이 동작하는지 확인한다.
7. `PR 승인` 뒤 `approve-pr` 실행 전에 `pnpm wf check-meta`와 `git status` · `git ls-files 'game/assets/**/*.meta'`로 삭제 대상 고아 `.meta` 5개(`DeckLogic.ts.meta`, `ExperienceLogic.ts.meta`, `CardSelectPanel.ts.meta`, `cards.json.meta`, `experience.json.meta`)가 전부 정리되었음을 확인한 뒤 `main.scene` 및 `.meta` 정리분을 커밋·푸시한다.

---

## 5. 테스트 및 검증 전략

### 5.1 `qa-setup` 필수 산출물

- **QA 문서:** `docs/qa/p2b-card-levelup-cut-test.md`를 작성한다(`game/**` 변경이 있으므로 `pnpm wf ready-impl`이 필수로 요구하며, `verification`에서 자동 검증 절 완료 여부를 `DocsHygiene.test.ts`가 검사한다).
- **RED → GREEN 신규 테스트:** `tests/logic/P2bCardLevelupCut.test.ts`에 아래 4묶음의 테스트를 먼저 작성해 구현 전 RED를 확인한 뒤 `pnpm wf ready-impl`을 통과시킨다.
  1. **영구 절단 파일 부재 단언:** `DeckLogic.ts`, `ExperienceLogic.ts`, `CardSelectPanel.ts`, `cards.json`, `experience.json` 5개 자산이 저장소에 없음을 단언한다.
  2. **타입·매니저·HUD 절단 정적 계약(TypeScript AST 검사):**
     - `game/assets/scripts/**/*.ts` 전체에서 `DeckLogic`·`ExperienceLogic`·`CardSelectPanel` import 및 `data/cards`·`data/experience` 문자열 로드, `IXPData` 참조가 0건임을 단언한다.
     - `GameState` enum에 `LevelUp` 멤버가 없고, `GameManager.ts`에 `enterLevelUp`·`resumeFromLevelUp`·`setOnLevelUp`이 없음을 단언한다.
     - `DeckManager.ts`에 `drawCards`·`applyCard`·패시브 getter 6종이 없고, `ExperienceManager.ts`에 `setOnLevelUp`·`level`·`currentXp`·`requiredXp`가 없으며 `collectedAmount`·`addCollected`가 존재함을 단언한다.
     - `HudController.ts`에 `cardSelectPanel`·`_handleStateChange`·`_updateXpInfo`·`barFillStartX` 참조가 없고, `HudFormatLogic.ts`에 `barFillStartX`가 없음을 단언한다.
  3. **i18n·실험실 정합 단언:**
     - `ko.json`·`en.json` 양쪽에 삭제된 12개 키(`hud.level`, `card.add_magic`, 정적 카드 5종 `name`/`desc`)가 없음을 단언한다.
     - `FontProbe.ts`에 삭제된 정적 카드 5종(`damage_boost` 등) `card.*.desc` 참조가 없음을 단언한다.
  4. **유지 동작 회귀 단언:** `PauseMenuLogic.pauseToggleAction`이 `Playing`·`Paused`·`GameOver`·`Victory` 4상태에서 기대 동작을 반환하고, `HudFormatLogic.barRatio`·`formatTimer`·`formatNumber`가 정상 동작함을 확인한다.

### 5.2 기존 테스트 정리 및 전체 회귀

- 삭제(5): `DeckLogic.test.ts`, `ExperienceLogic.test.ts`, `MagicAddCard.test.ts`, `PassiveEffects.test.ts`, `XpBarFill.test.ts`
- 갱신(3): `tests/helpers/I18nKeyGuard.ts`, `tests/logic/I18nKeyGuard.test.ts`, `tests/logic/PauseMenu.test.ts`
- 전체 검증: `pnpm wf verify` (TypeScript 전체 타입 검사 + Biome 린트 + Vitest 전체 테스트 + 문서 링크·정본·백로그 가드 전부 초록 확인)

---

## 6. 위험 요소와 경계 시나리오

| 위험 | 원인·증상 | 대응 |
|---|---|---|
| `I18nKeyGuard` 영구 게이트 RED | `cards.json`·`DeckLogic.ts`·`HudController`의 `hud.level` 제거 시 `ko.json`/`en.json`에 남은 12개 키가 `orphan`으로 검출됨 | 양쪽 카탈로그에서 12개 키를 정확히 제거하고 `I18nKeyGuard`에서 `cards.json` 도메인을 제거 |
| `?lab=font` 생키 노출 회귀 | `FontProbe._tallestCard()`가 삭제된 정적 카드 5종의 `card.${k}.desc`를 동적으로 조회하면 키 원문이 화면에 출력됨 | `FontProbe._tallestCard()`에서 `plain` 5개 조회를 제거하고 유지 중인 `card.spell_upgrade.desc`·`card.category_upgrade.desc` 조합으로 측정 |
| `?lab=measure&off=ui` 4라벨 측정 회귀 | `HudController`가 `levelLabel.node.active = false`로 끄면 `VfxLab._setHud(true)`가 자식 노드를 켜지 못해 측정에서 `level` 라벨이 누락됨 | `levelLabel`은 노드를 끄지 않고 일반 플레이에서 빈 문자열(`''`)로 비워 두고, `LabRuntime.hudDriven`일 때만 `VfxLab` 쓰기를 허용 |
| `main.scene` `Missing Script` 및 고아 `.meta` 5건 잔류 | `CardSelectPanel` 노드 미삭제 시 경고 발생, `wf check-meta`는 누락 `.meta`만 잡아 고아 `.meta`를 놓침 | `user-verification`에서 `CardSelectPanel` 1노드 삭제·저장 후 콘솔 경고 0건 및 `git ls-files`로 고아 `.meta` 5건 0건 직접 대조 |
| `P-3a`/`P-3d` 영역 조기 절단으로 인한 회귀 | `EnhancementLogic`·`ICardData`·`GameResult` 필드를 성급히 지우면 마법 강화 테스트 7개와 `ResultController`가 깨짐 | `EnhancementLogic`·`ICardData`·`GameResult`는 경계선으로 보존하고 `P-3a`·`P-3d`에서 전환 |

---

## 7. 독립 코드 리뷰어 선택

이번 슬라이스는 신규 알고리즘 없이 인게임 카드·레벨업 자산 10개를 삭제하고 소비처·i18n·실험실 호환·정본 2종을 정리하는 중소규모 절단 작업이다. 직전 `P-2a` 4차 재리뷰 중 `codex exec` 사용량 한도에 도달해 `gemini`로 폴백한 이력이 있으므로, 할당량 상황을 고려해 두 선택지를 안내한다.

- **선택지 1 (`gpt`):** `pnpm wf set-reviewer gpt` — 구현과 다른 모델 계열의 시각으로 누락된 참조와 문서 정합성을 점검한다(실행 시 한도 도달·오류 발생 시 `ops-skill-routing.md` 절차에 따라 `gemini`로 자동 폴백).
- **선택지 2 (`gemini`):** `pnpm wf set-reviewer gemini` — `codex exec` 한도 소진 상태라면 처음부터 독립 읽기 전용 서브에이전트(`high` 이상)로 바로 검토한다.
- **확정값:** `gemini` (`pnpm wf set-reviewer gemini`, 직전 `P-2a`의 `codex exec` 한도 도달 이력 반영)
