# F186b2b 8슬롯 동적 확장·쿨다운 차감·투사체 공유 상태 및 정본 교체 QA 체크리스트

- **대상 브랜치:** `feat/f186b2b-runtime-canon`
- **슬라이스:** `F186b2b` (8슬롯 동적 확장·쿨다운 조회/차감·단일 명중 시전별 공유 상태·`magic-system-mage.md` 정본 교체)
- **계획 문서:** [`2026-12-30-f186b2b-runtime-canon-plan.md`](../development/sessions/2026-12-30-f186b2b-runtime-canon-plan.md)
- **신규 에셋 / `.meta` 생성:** 없음 (신규 `.ts`/`.meta` 0건, 씬·프리팹 수정 0건)

---

## Impact Map

| 영역 | 변경 파일 | 확인 범위 |
|---|---|---|
| 로드아웃 · HUD | `game/assets/scripts/logic/spell/LoadoutLogic.ts` | `SaveLogic` 상수 연동 `MAX_LOADOUT_SLOTS = 8`, 동적 `maxSlots`(`6..8` 클램프, 기본 `6`), `setMaxSlots(limit)` 비파괴 축소 |
| | `game/assets/scripts/logic/ui/SpellIconRowLogic.ts` | `computeSpellContainerWidth(maxSlots, slotSize, gap, rows?)` 추가 및 JSDoc 갱신 |
| | `game/assets/scripts/ui/HudController.ts` | 8슬롯 1회 생성, 초과 슬롯 비활성화, `_spellRowKey`에 `maxSlots` 포함, 컨테이너 폭(`UITransform`)·`Widget.updateAlignment()`·`Layout.updateLayout()` 동기화 |
| 스케줄러 | `game/assets/scripts/logic/spell/FireSchedulerLogic.ts` | `getRemaining`, `getAllRemaining`(방어 복사본·`forEach` 순회), `setRemaining`, `applyCooldownReductions`, `_deferredReady` 다음 프레임 발동 유예 계약 |
| 투사체 공유 상태 | `game/assets/scripts/logic/spell/GrowthStatLogic.ts` | `IProjectileCastState`, `createProjectileCastState`, `resolveSingleHitDamage` 추가 |
| | `game/assets/scripts/components/spell/Projectile.ts` | `init(..., castState?)` 수용, 단일 명중 `resolveSingleHitDamage` + `markCastStatusTarget` 적용, `_despawn` 참조 정리(`F11`)·노후 주석 정비(`F5`) |
| | `game/assets/scripts/components/spell/SpellCaster.ts` | `setMaxSlots(limit)` 공개 위임, 단일 명중 다발 시전(`!explosion && plan.length > 1`) 시 `createProjectileCastState` 1회 생성·공유 |
| 정본 문서 | `docs/planning/magic-system-mage.md` | 피벗 1~4서클 16종·효과 메커니즘 정본 교체 (`§7.6` 앵커 보존, 표준 4요소 머리말, 최하단 `## 기각된 대안`) |
| 테스트 (기존 확장) | `tests/game/spell/MagicLoadoutCore.test.ts` | 8슬롯 확장·경계 클램프·비파괴 축소 회귀 테스트 누적 |
| | `tests/game/ui/SpellIconRow.test.ts` | 7·8슬롯 행 빌드·`computeSpellContainerWidth` 폭 계산 회귀 테스트 누적 |
| | `tests/game/spell/LoadoutRuntime.test.ts` | 잔여 쿨다운 조회·차감·다음 프레임 발동 유예 계약·`resolveSagesEyeReduction` 직결 회귀 테스트 누적 |
| | `tests/game/spell/GrowthStatLogic.test.ts` | 실 `spells.json` 기반 `IProjectileCastState`·후속탄 `15%` 감쇠·적 1회 상태이상 랜덤 판정 회귀 테스트 누적 |

---

## 씬/프리팹 변경 사항

씬(`game/assets/scenes/main.scene`)과 프리팹(`SpellSlot.prefab` 등)은 수정하지 않는다. 기존 `SpellSlotContainer` 직렬화 구성을 기준으로 런타임에 컨테이너 폭과 정렬만 동기화한다.

| 노드 경로 | 컴포넌트 | 현재 `main.scene` 수치 | 런타임 동작 |
|---|---|---|---|
| `UICanvas/HUD/SpellSlotContainer` (`__id__: 37`) | `UITransform` | `width: 160`, `height: 210`, `anchor: (0.5, 0.5)` | `6슬롯`은 `160×210` 유지, `7~8슬롯`은 `216×210`으로 동적 조정 |
| `UICanvas/HUD/SpellSlotContainer` | `Layout` | `GRID`, `ResizeMode: NONE(0)`, `Constraint: FIXED_ROW(1)`, `ConstraintNum: 2`, `spacingX: 8`, `spacingY: 8`, `Horizontal: LEFT_TO_RIGHT(0)`, `Vertical: TOP_TO_BOTTOM(1)` | 활성 자식 수에 맞춰 `layout.updateLayout()` 즉시 호출 |
| `UICanvas/HUD/SpellSlotContainer` | `Widget` | `alignFlags: 36` (`RIGHT \| BOTTOM`), `right: 24`, `bottom: -81`, `alignMode: ON_WINDOW_RESIZE(2)` | `ON_WINDOW_RESIZE`는 초기화 1회 정렬 후 비활성화되므로 폭 변경 직후 `widget.updateAlignment()`를 수동 호출해 오른쪽 여백 `24px` 기준 왼쪽으로 확장(`x: 536 → 508`) |
| `UICanvas/HUD/SpellSlotContainer` | 자식 (`SpellSlot.prefab`) | 로드 시 0개 → `HudController`가 생성 | 기존 6개 대신 `MAX_LOADOUT_SLOTS`(8개) 1회 생성, `maxSlots` 초과 슬롯은 `active = false`로 숨김 |

---

## 에디터 연결 체크리스트

신규 `@property` 추가나 필드명 변경이 없으므로 Cocos 에디터에서 새로 연결할 참조는 없다.

- `UICanvas/HUD` → `HudController.spellSlotPrefab`: ✅ 기존 프리팹 참조 유지 (`602fa0f7-fa94-4fbd-9517-3f267cb538e9`)
- `UICanvas/HUD` → `HudController.spellSlotContainer`: ✅ 기존 노드 참조 유지 (`SpellSlotContainer`, `__id__: 37`)
- `Canvas/Player` → `SpellCaster.bulletPrefab`: ✅ 기존 참조 유지
- `Canvas/Player` → `SpellCaster.bulletParent`: ✅ 기존 참조 유지

---

## 1. 자동 검증

**통과 근거:** 2026-12-31 (주석·용어 정리 재검증) · 피처 신규 13/13 (4개 소유 파일 52/52) · 전체 2254/2254 통과 (79개 파일, 실패 0, 스킵 0, `start-verification` 19,674ms · `biome` 통과 797ms · `typecheck` full 통과 4,866ms · `check-links` 498개 문서 0건 · `check-docs` 정합).

- [x] `pnpm exec biome check` — 오류 0건
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과
- [x] `pnpm exec vitest run` — 파일 79개 · 2,254/2,254 통과 (스킵 0)
- [x] `node .claude/workflow.mjs check-links` — 문서 498개 깨진 링크 0건
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합

---

## 수동 테스트 체크리스트

단위 테스트로 확인할 수 없는 Cocos 런타임 레이아웃·정렬·실투사체 명중과 콘솔 상태만 점검한다. `main.scene`·`SpellSlot.prefab`·신규 `.meta` 변경은 없으므로 에디터에서 씬을 다시 저장하거나 연결하지 않고 바로 브라우저 미리보기(`Play`)를 실행한다.

### 사전 준비

1. `main.scene` 브라우저 미리보기를 실행하고 전투 화면(`Playing` 상태)에 진입한다.
2. `F12` 개발자 도구의 Console 탭을 연다. 아래 각 항목의 스니펫을 순서대로 그대로 복사해 실행한다.

> `HudController.update()`가 매 프레임 슬롯 정원 변화를 감지해 컨테이너 폭과 `Widget`·`Layout` 정렬을 갱신하므로, 정원 변경 스니펫은 다음 프레임(`requestAnimationFrame`)에서 수치를 읽어 출력한다.

### 1. 기본 6슬롯 배치 확인

플레이 시작 직후 다른 스니펫을 실행하기 전에 기본 3열×2행 배치를 확인한다.

- [x] **기본 6슬롯 배치 불변:** 아래 스니펫 결과가 기대값과 일치하고, 우하단 7·8번 슬롯이 화면에 보이지 않는다.

```js
(() => {
  const scene = cc.director.getScene();
  const caster = scene.getComponentInChildren('SpellCaster');
  const box =
    scene.getComponentInChildren('HudController')?.spellSlotContainer ??
    cc.find('UICanvas/HUD/SpellSlotContainer');
  if (!caster || !box) return { error: '노드 또는 컴포넌트를 찾지 못했습니다.', hasCaster: !!caster, hasBox: !!box };
  const ui = box.getComponent('cc.UITransform');
  const parentUi = box.parent.getComponent('cc.UITransform');
  const widget = box.getComponent('cc.Widget');
  if (!ui || !parentUi) return { error: 'UITransform을 찾지 못했습니다.', hasUi: !!ui, hasParentUi: !!parentUi };
  const rightEdge = box.position.x + ui.width * (1 - ui.anchorX);
  const parentRightEdge = parentUi.width * (1 - parentUi.anchorX);
  return {
    maxSlots: caster.loadout.maxSlots,
    count: caster.loadout.count,
    width: Math.round(ui.width),
    height: Math.round(ui.height),
    x: Math.round(box.position.x),
    widgetRight: widget ? widget.right : null,
    rightMarginPx: Math.round(parentRightEdge - rightEdge),
    activeSlots: box.children.filter((c) => c.active).length,
    totalSlots: box.children.length,
  };
})();
```

- **기대값:** `maxSlots: 6`, `width: 160`, `height: 210`, `x: 536`, `widgetRight: 24`, `rightMarginPx: 24`, `activeSlots: 6`, `totalSlots: 8` (시작 마법 기본 설정 기준 `count: 1`).

### 2. 7·8슬롯 런타임 확장 및 정렬 확인

정원을 7슬롯과 8슬롯으로 순서대로 늘리고 `spells.json`에 존재하는 마법 8종으로 슬롯을 가득 채워, 컨테이너가 오른쪽 여백 `24px`을 유지한 채 왼쪽으로 확장되는지 확인한다.

- [x] **7·8슬롯 런타임 확장 및 정렬:** 아래 스니펫의 7슬롯·8슬롯 출력이 기대값과 일치하고, 네 번째 열이 화면 오른쪽 밖으로 잘리지 않는다.

```js
(() => {
  const scene = cc.director.getScene();
  const caster = scene.getComponentInChildren('SpellCaster');
  const box =
    scene.getComponentInChildren('HudController')?.spellSlotContainer ??
    cc.find('UICanvas/HUD/SpellSlotContainer');
  if (!caster || !box) return { error: '노드 또는 컴포넌트를 찾지 못했습니다.', hasCaster: !!caster, hasBox: !!box };
  const ui = box.getComponent('cc.UITransform');
  const parentUi = box.parent.getComponent('cc.UITransform');
  if (!ui || !parentUi) return { error: 'UITransform을 찾지 못했습니다.', hasUi: !!ui, hasParentUi: !!parentUi };
  const ids = [
    'fire_bolt',
    'ice_missile',
    'spark',
    'flame_ring',
    'fireball',
    'frost_nova',
    'ice_lance',
    'ball_lightning',
  ];
  const snap = (label) => {
    const rightEdge = box.position.x + ui.width * (1 - ui.anchorX);
    const parentRightEdge = parentUi.width * (1 - parentUi.anchorX);
    console.log(label, {
      maxSlots: caster.loadout.maxSlots,
      count: caster.loadout.count,
      width: Math.round(ui.width),
      x: Math.round(box.position.x),
      rightMarginPx: Math.round(parentRightEdge - rightEdge),
      activeSlots: box.children.filter((c) => c.active).length,
    });
  };
  caster.setMaxSlots(7);
  ids.slice(0, 7).forEach((id) => caster.addSpell(id));
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      snap('7슬롯');
      caster.setMaxSlots(8);
      caster.addSpell(ids[7]);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => snap('8슬롯'));
      });
    });
  });
})();
```

- **기대값:**
  - `7슬롯`: `maxSlots: 7`, `count: 7`, `width: 216`, `x: 508`, `rightMarginPx: 24`, `activeSlots: 7`
  - `8슬롯`: `maxSlots: 8`, `count: 8`, `width: 216`, `x: 508`, `rightMarginPx: 24`, `activeSlots: 8`
  - (시작 마법이 위 목록 밖의 다른 마법이면 `count`가 1 클 수 있다.)

- [x] **실험실 폰트 주입 시 7·8번 슬롯 정합:** `maxSlots = 8` 상태에서 `VfxLab` 또는 `FontProbe`를 열 때 7·8번 슬롯 라벨이 기본 시스템 폰트로 어긋나지 않고 동일한 실험실 폰트로 표시된다.

### 3. 6슬롯 비파괴 축소 확인

2번 항목으로 8개 마법을 보유한 상태에서 정원을 다시 6슬롯으로 줄여, 기존 보유 배열을 지우지 않고 추가 장착만 막는지 확인한다.

- [x] **6슬롯 비파괴 축소:** 아래 스니펫 출력에서 `count: 8`, `isFull: true`, `addedExtra: false`가 나오고 화면에는 앞쪽 6개 슬롯만 표시된다.

```js
(() => {
  const scene = cc.director.getScene();
  const caster = scene.getComponentInChildren('SpellCaster');
  const box =
    scene.getComponentInChildren('HudController')?.spellSlotContainer ??
    cc.find('UICanvas/HUD/SpellSlotContainer');
  if (!caster || !box) return { error: '노드 또는 컴포넌트를 찾지 못했습니다.', hasCaster: !!caster, hasBox: !!box };
  const ui = box.getComponent('cc.UITransform');
  if (!ui) return { error: 'UITransform을 찾지 못했습니다.' };
  const applied = caster.setMaxSlots(6);
  const addedExtra = caster.addSpell('double_cast');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      console.log('6슬롯 축소', {
        applied,
        maxSlots: caster.loadout.maxSlots,
        count: caster.loadout.count,
        isFull: caster.loadout.isFull,
        addedExtra,
        width: Math.round(ui.width),
        x: Math.round(box.position.x),
        activeSlots: box.children.filter((c) => c.active).length,
      });
    });
  });
})();
```

- **기대값:** `applied: 6`, `maxSlots: 6`, `count: 8`, `isFull: true`, `addedExtra: false`, `width: 160`, `x: 536`, `activeSlots: 6`.

### 4. 다발화(`projectileCount: 5`)·후속탄 피해 감쇠·시전당 1회 상태이상·풀 반환 확인

`applyDebugSeed`로 단일 명중 3종(`fire_bolt`, `spark`, `ice_missile`)과 폭발형 1종(`fireball`)의 `projectileCount` 잔가지 레벨을 5로 올려 다발 발사를 유도한다. `spells.json` 기본값(`projectileCount: 1`)에 강화 레벨 5가 더해져 4종 모두 시전당 6발이 발사된다.

- [x] **다발화 시드 적용 및 유효 스탯 확인:** 아래 스니펫 실행 시 4종 모두 `effProjectileCount: 6`으로 계산되고, `fireball`만 발사체 페널티가 면제(`projectilePenalty: 1`, `effDamage: 115`)된다.

```js
(() => {
  const scene = cc.director.getScene();
  const caster = scene.getComponentInChildren('SpellCaster');
  const growth = scene.getComponentInChildren('GrowthStatProvider');
  const dm = scene.getComponentInChildren('DataManager');
  const targets = ['fire_bolt', 'spark', 'ice_missile', 'fireball'];
  targets.forEach((id) => caster.addSpell(id));
  growth.applyDebugSeed({
    spellSubLevels: {
      fire_bolt: { projectileCount: 5 },
      spark: { projectileCount: 5 },
      ice_missile: { projectileCount: 5 },
      fireball: { projectileCount: 5 },
    },
  });
  return targets.map((id) => {
    const s = growth.getSpellRuntimeStats(dm.getSpell(id));
    return {
      id,
      effProjectileCount: s.effProjectileCount,
      projectilePenalty: Number(s.projectilePenalty.toFixed(4)),
      effDamage: Number(s.effDamage.toFixed(2)),
      followup15Pct: Number((s.effDamage * 0.15).toFixed(2)),
    };
  });
})();
```

- **기대값** (다른 전역 공격력 강화가 0레벨일 때 기준):
  - `fire_bolt`: `effProjectileCount: 6`, `projectilePenalty: 0.7339`, `effDamage: 23.48`, `followup15Pct: 3.52`
  - `spark`: `effProjectileCount: 6`, `projectilePenalty: 0.7339`, `effDamage: 10.27`, `followup15Pct: 1.54`
  - `ice_missile`: `effProjectileCount: 6`, `projectilePenalty: 0.7339`, `effDamage: 13.21`, `followup15Pct: 1.98`
  - `fireball`: `effProjectileCount: 6`, `projectilePenalty: 1`, `effDamage: 115` (폭발형이므로 `multiHitFollowupRatio` 미적용, 시전당 1회 중복 제거로 100% 피해 유지)

- [x] **후속탄 피해 감쇠 및 시전당 1회 상태이상 랜덤 판정 실측:** (선택) 아래 관찰 스니펫으로 3초 동안 활성 적이 받은 피해·상태이상 호출을 콘솔에 출력해, 같은 시전 다발 명중 시 1발째만 100% 피해이고 2발째부터는 15% 피해인지와 `spark`(정지)·`ice_missile`(슬로우) 상태이상이 동일 시전의 발수만큼 중복 호출되지 않는지 확인한다.

```js
(() => {
  const EnemyCtrl = cc.js?.getClassByName?.('EnemyController');
  if (!EnemyCtrl) return 'EnemyController 클래스를 찾지 못했습니다.';
  const origDmg = EnemyCtrl.prototype.takeDamage;
  const origCC = EnemyCtrl.prototype.applyControl;
  const hits = [];
  const ccs = [];
  EnemyCtrl.prototype.takeDamage = function (dmg, ...rest) {
    if (hits.length < 40) hits.push({ id: this.spawnId, dmg: Number(dmg.toFixed(2)) });
    return origDmg.call(this, dmg, ...rest);
  };
  EnemyCtrl.prototype.applyControl = function (strength, dur, ...rest) {
    if (ccs.length < 20) ccs.push({ id: this.spawnId, strength, dur });
    return origCC.call(this, strength, dur, ...rest);
  };
  setTimeout(() => {
    EnemyCtrl.prototype.takeDamage = origDmg;
    EnemyCtrl.prototype.applyControl = origCC;
    console.log('피해 샘플(최대 40건):', hits);
    console.log('상태이상 샘플(최대 20건):', ccs);
  }, 3000);
  return '3초간 피해·상태이상 계측을 시작했습니다.';
})();
```

- **기대값:**
  - 동일 `id`(적)에 연속 명중한 단일 명중 투사체에서 1발째 피해(`23.48` / `13.21` / `10.27`) 이후 같은 시전의 2발째부터 약 15% 피해(`3.52` / `1.98` / `1.54`)가 기록된다.
  - `spark`·`ice_missile`의 상태이상 호출이 같은 시전 다발 발수(6발)만큼 반복되지 않고 시전당 적 1회 랜덤 판정 결과만 반영된다.
  - `fireball` 폭발 피해는 `115` 전량(100%)으로 기록된다.
  - (새로고침 없이 플레이를 계속해도 3초 뒤 원본 메서드로 자동 복구된다.)

- [x] **풀 반환 후 콘솔 오류 부재:** 다발 투사체·폭발탄을 20~30초 이상 연속 발사해 화면 밖 이탈과 명중 풀 반환이 반복된 뒤에도 브라우저 Console 탭에 빨간색 오류(`Error` / `TypeError` / 미처리 예외)가 0건이다.
