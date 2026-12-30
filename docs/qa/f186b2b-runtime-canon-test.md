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
| 스케줄러 | `game/assets/scripts/logic/spell/FireSchedulerLogic.ts` | `getRemaining`, `getAllRemaining`(방어 복사본·`forEach` 순회), `setRemaining`, `applyCooldownReductions`, `_deferredReady` D2 프레임 계약 |
| 투사체 공유 상태 | `game/assets/scripts/logic/spell/GrowthStatLogic.ts` | `IProjectileCastState`, `createProjectileCastState`, `resolveSingleHitDamage` 추가 |
| | `game/assets/scripts/components/spell/Projectile.ts` | `init(..., castState?)` 수용, 단일 명중 `resolveSingleHitDamage` + `markCastStatusTarget` 적용, `_despawn` 참조 정리(`F11`)·노후 주석 정비(`F5`) |
| | `game/assets/scripts/components/spell/SpellCaster.ts` | `setMaxSlots(limit)` 공개 위임, 단일 명중 다발 시전(`!explosion && plan.length > 1`) 시 `createProjectileCastState` 1회 생성·공유 |
| 정본 문서 | `docs/planning/magic-system-mage.md` | 피벗 1~4서클 16종·효과 메커니즘 정본 교체 (`§7.6` 앵커 보존, 표준 4요소 머리말, 최하단 `## 기각된 대안`) |
| 테스트 (기존 확장) | `tests/game/spell/MagicLoadoutCore.test.ts` | 8슬롯 확장·경계 클램프·비파괴 축소 회귀 테스트 누적 |
| | `tests/game/ui/SpellIconRow.test.ts` | 7·8슬롯 행 빌드·`computeSpellContainerWidth` 폭 계산 회귀 테스트 누적 |
| | `tests/game/spell/LoadoutRuntime.test.ts` | 잔여 쿨다운 조회·차감·D2 프레임 계약·`resolveSagesEyeReduction` 직결 회귀 테스트 누적 |
| | `tests/game/spell/GrowthStatLogic.test.ts` | 실 `spells.json` 기반 `IProjectileCastState`·후속탄 `15%` 감쇠·적 1회 CC 추첨 회귀 테스트 누적 |

---

## 씬/프리팹 변경 사항

씬(`game/assets/scenes/main.scene`)과 프리팹(`SpellSlot.prefab` 등)은 수정하지 않는다. 기존 `SpellSlotContainer` 직렬화 구성을 기준으로 런타임에 컨테이너 폭과 정렬만 동기화한다.

| 노드 경로 | 컴포넌트 | 현재 `main.scene` 수치 | 런타임 동작 |
|---|---|---|---|
| `Canvas/HUD/SpellSlotContainer` (`__id__: 37`) | `UITransform` | `width: 160`, `height: 210`, `anchor: (0.5, 0.5)` | `6슬롯`은 `160×210` 유지, `7~8슬롯`은 `216×210`으로 동적 조정 |
| `Canvas/HUD/SpellSlotContainer` | `Layout` | `GRID`, `ResizeMode: NONE(0)`, `Constraint: FIXED_ROW(1)`, `ConstraintNum: 2`, `spacingX: 8`, `spacingY: 8`, `Horizontal: LEFT_TO_RIGHT(0)`, `Vertical: TOP_TO_BOTTOM(1)` | 활성 자식 수에 맞춰 `layout.updateLayout()` 즉시 호출 |
| `Canvas/HUD/SpellSlotContainer` | `Widget` | `alignFlags: 36` (`RIGHT \| BOTTOM`), `right: 24`, `bottom: -81`, `alignMode: ON_WINDOW_RESIZE(2)` | `ON_WINDOW_RESIZE`는 초기화 1회 정렬 후 비활성화되므로 폭 변경 직후 `widget.updateAlignment()`를 수동 호출해 오른쪽 여백 `24px` 기준 왼쪽으로 확장(`x: 536 → 508`) |
| `Canvas/HUD/SpellSlotContainer` | 자식 (`SpellSlot.prefab`) | 로드 시 0개 → `HudController`가 생성 | 기존 6개 대신 `MAX_LOADOUT_SLOTS`(8개) 1회 생성, `maxSlots` 초과 슬롯은 `active = false`로 숨김 |

---

## 에디터 연결 체크리스트

신규 `@property` 추가나 필드명 변경이 없으므로 Cocos 에디터에서 새로 연결할 참조는 없다.

- `Canvas/HUD` → `HudController.spellSlotPrefab`: ✅ 기존 프리팹 참조 유지 (`602fa0f7-fa94-4fbd-9517-3f267cb538e9`)
- `Canvas/HUD` → `HudController.spellSlotContainer`: ✅ 기존 노드 참조 유지 (`SpellSlotContainer`, `__id__: 37`)
- `Canvas/Player` → `SpellCaster.bulletPrefab`: ✅ 기존 참조 유지
- `Canvas/Player` → `SpellCaster.bulletParent`: ✅ 기존 참조 유지

---

## 1. 자동 검증

**통과 근거:** 2026-12-30 · 피처 신규 13/13 (4개 소유 파일 52/52) · 전체 2254/2254 통과 (79개 파일, 스킵 0 · `biome` 통과 · `typecheck` full 통과 · `check-links` 498개 문서 0건 · `check-docs` 정합).

- [x] `pnpm exec biome check` — 오류 0건
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과
- [x] `pnpm exec vitest run` — 파일 79개 · 2,254/2,254 통과 (스킵 0)
- [x] `node .claude/workflow.mjs check-links` — 문서 498개 깨진 링크 0건
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합

---

## 수동 테스트 체크리스트

단위 테스트로 확인할 수 없는 Cocos 런타임 레이아웃·정렬·실투사체 명중과 콘솔 상태만 점검한다.

- [ ] **기본 6슬롯 배치 불변:** `main.scene` 플레이 시작 시 우하단 `SpellSlotContainer`가 기존과 동일하게 3열×2행(폭 `160px`, 중심 `x=536`, 오른쪽 여백 `24px`)으로 표시되고 7·8번 슬롯은 보이지 않는다.
- [ ] **7·8슬롯 런타임 확장 및 정렬:** 브라우저 콘솔 또는 테스트 호출로 `SpellCaster.instance.setMaxSlots(7)`과 `setMaxSlots(8)`을 순서대로 실행하고 마법을 채웠을 때, 컨테이너 폭이 `216px`로 넓어지며 오른쪽 여백 `24px`이 유지된 채 왼쪽(`x=508`)으로 확장돼 네 번째 열이 화면 밖으로 잘리지 않는다.
- [ ] **실험실 폰트 주입 시 7·8번 슬롯 정합:** `maxSlots = 8` 상태에서 `VfxLab` 또는 `FontProbe`를 열 때 7·8번 슬롯 라벨이 기본 시스템 폰트로 어긋나지 않고 동일한 실험실 폰트로 표시된다.
- [ ] **슬롯 축소 비파괴 동작:** 8개 마법을 보유한 상태에서 `SpellCaster.instance.setMaxSlots(6)`을 호출해도 보유 마법 배열이 잘리지 않고 `loadout.isFull === true` 상태로 추가 장착만 차단된다.
- [ ] **다발 단일 명중 후속탄 감쇠(`B1`):** `fire_bolt`를 `projectileCount` 시드로 다발화해 단일 보스 또는 체력이 큰 적에게 발사했을 때, 1발째만 100% 피해가 들어가고 같은 시전의 2발째부터는 15% 피해만 들어간다.
- [ ] **다발 상태이상 시전당 1회 추첨:** `spark` 또는 `ice_missile`을 다발화해 적에게 맞혔을 때 동일 시전의 여러 발이 각각 정지/슬로우 확률을 중복 추첨해 과도하게 정지시키지 않으며, `fireball` 폭발형은 기존 시전당 1회 중복 제거와 100% 피해를 유지한다.
- [ ] **풀 반환 후 에러·누수 없음:** 다발 투사체·폭발탄을 장시간 연속 발사한 뒤 화면 밖 이탈 및 명중 풀 반환 과정에서 콘솔 오류나 메모리 참조 잔류 이상이 발생하지 않는다.
