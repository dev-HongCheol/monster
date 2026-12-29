# F186b2a 마법 16종 데이터 개편 및 레거시 `EnhancementLogic` 전환 QA 체크리스트

- **대상 브랜치:** `feat/f186b2-spells-migration`
- **슬라이스:** `F186b2a` (16종 데이터 개편·`ISpellData` 통합·`EnhancementLogic` 제거·미구현 패턴 차단·런타임/실험실/i18n/가드 전환)
- **계획 문서:** [`2026-12-29-f186b2-spells-migration-plan.md`](../development/sessions/2026-12-29-f186b2-spells-migration-plan.md)
- **신규 에셋 / `.meta` 생성:** 없음 (`EnhancementLogic.ts`와 `EnhancementLogic.ts.meta`만 `git rm`으로 동반 삭제한다.)

---

## Impact Map

| 영역 | 변경 파일 | 확인 범위 |
|---|---|---|
| 데이터 · i18n | `game/assets/resources/data/spells.json` | 1~4서클 16종 전면 개편, `fireball`(`projectileRadius: 8`)·`flame_ring`(`projectileRadius: 14`, `orbGap: -0.1`)·`ice_lance`(`projectileRadius: 8`) 반경 명시 |
| | `game/assets/resources/data/debug-enhancements.json` | `spellSubLevels`·`attackLv`·`castSpeedLv` 0 템플릿 전환 |
| | `game/assets/resources/i18n/ko.json`, `en.json` | 16종 `spell.<id>.name` 정합(`inferno` 제거, 신규 12종 추가), 구 카드 키 4종 및 미사용 옵션 키 3종 제거 |
| 타입 · 코어 로직 | `game/assets/scripts/data/GameTypes.ts` | `ISpellData` 단일 통합(`IGrowthSpellData` 흡수), 구 카드 타입 6종 제거, `GameResult.spells[].circle` 전환 |
| | `game/assets/scripts/logic/spell/EnhancementLogic.ts` (+ `.meta`) | 동반 삭제, 씬·프리팹 UUID 참조 0건 |
| | `GrowthStatLogic.ts`, `EconomyLogic.ts`, `SupportSpellLogic.ts`, `GrowthValidationLogic.ts` | `IGrowthSpellData` → `ISpellData` 타입명 치환 |
| | `game/assets/scripts/logic/spell/SpellPatternLogic.ts` | `isImplementedSpellPattern` 추가, 미구현 패턴 7종 명시 차단(`[]`) |
| | `game/assets/scripts/logic/spell/DebugEnhancementSeed.ts` | 신규 잔가지(`spellSubLevels`)·본체(`attackLv`·`castSpeedLv`) 시드 파서 전환 |
| 시스템 · 컴포넌트 · 씬 | `game/assets/scripts/systems/GrowthStatProvider.ts` | `EnhancementLogic` 제거, `getSpellRuntimeStats`(`WeakMap` 캐시)·`applyRoundSnapshot`·병합형 `applyDebugSeed`·`resultSpellSnapshots` 전환 |
| | `game/assets/scripts/components/spell/SpellCaster.ts` | 완제품 `eff*` 소비(이중 배율 차단), 미구현 패턴 생략·ID당 1회 경고, `frost_nova` `effEffectRadius`+슬로우, `flame_ring` 오브 크기 폴백, `startingSpellIds = ['fire_bolt']` |
| | `game/assets/scenes/main.scene` | `Canvas/Player`의 `SpellCaster.startingSpellIds` 값을 `"fireball"`에서 `"fire_bolt"`로 변경 |
| UI · 실험실 | `SpellIconRowLogic.ts`, `ResultStatsLogic.ts`, `ResultController.ts` | `tier` → `circle`, `UpgradeOption` → `'damage' \| 'cooldown'` 전환 |
| | `LabPort.ts`, `LabRuntime.ts`, `VfxRecipeLogic.ts`, `VfxLab.ts`, `FontProbe.ts` | `subUpgrades` 기반 `maxLoadSeed`, `flame_ring`·`spark` 전환, `frost_nova.effectRadius` 참조, `FontProbe._tallestCard` 구 카드 키 제거 |
| 정본 · 테스트 | `docs/planning/mvp-rewards-save.md` | §6 분할 표를 `F186b2a`·`F186b2b`로 동기화 |
| | `tests/game/**` (18파일) | 구 카드 전용 테스트 2종 삭제, 실 `spells.json` 16종 128조합 직결, 패턴·시드·효과·실험실·가드 테스트 전환 |
| 워크플로 패치 (macOS 심볼릭 링크) | `.claude/lib/vitest-compact.mjs` | `toPosixRelativeFromRoot` 심볼릭 링크 루트 양방향 매칭, 대소문자 보존·외부 링크 차단 |
| | `tests/workflow/helpers/WfAgyHooks.ts`, `AgyThinkingGateRuntime.test.ts`, `WfCliCostTrim.test.ts` | 상대 `transcriptPath` 실경로/논리경로 샌드박스 판정 및 양방향 심볼릭 링크 회귀 테스트 |

---

## 씬/프리팹 변경 사항

신규 노드·프리팹 추가와 삭제는 없다. 기존 씬 직렬화 필드 1건만 수정한다.

| 파일 | 노드 경로 | 컴포넌트 | 변경 필드 | 변경 전 | 변경 후 |
|---|---|---|---|---|---|
| `game/assets/scenes/main.scene` | `Canvas/Player` (`__id__: 92`) | `SpellCaster` | `startingSpellIds` | `["fireball"]` | `["fire_bolt"]` |

Position, Content Size, Anchor, 레이어, 형제 순서는 변경하지 않는다.

---

## 에디터 연결 체크리스트

신규 `@property` 추가나 이름 변경이 없으므로 에디터에서 새로 드래그해 연결할 참조는 없다. 씬 리로드 후 기존 직렬화 값과 참조 유지 여부만 확인한다.

- `Canvas/Player` → `SpellCaster.startingSpellIds`: ✅ `["fire_bolt"]` 반영 (`main.scene` 4122~4123행)
- `Canvas/Player` → `SpellCaster.bulletPrefab`: ✅ 기존 참조 유지 (`b8a29c3a-2f8a-4fec-92b3-a3cbd9bdd729`)
- `Canvas/Player` → `SpellCaster.bulletParent`: ✅ 기존 참조 유지 (`BulletParent`, `__id__: 108`)
- `Canvas/Player` → `SpellCaster.explosionVfxPrefab`: ✅ 기존 참조 유지 (`5ebf16f8-b190-4174-8e35-34ff5c29e6f9`)
- `Canvas/Player` → `SpellCaster.novaVfxPrefab`: ✅ 기존 참조 유지 (`420982bc-fbdd-42c7-9368-9c60b905a5e0`)
- `Canvas/Player` → `SpellCaster.orbVfxPrefab`: ✅ 기존 참조 유지 (`c93daf86-3993-4df3-9585-a3a3f4c09b59`)

---

## 1. 자동 검증

**통과 근거:** 2026-12-29 · 피처 19/19 · 전체 2241/2241 통과 (79개 파일, 스킵 0 · `biome` 통과 · `typecheck` full 통과 · `check-links` 494개 문서 0건 · `check-meta` 누락 없음 · `check-docs` 정합).

- [x] `pnpm exec biome check` — 오류 0건
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과
- [x] `pnpm exec vitest run` — 파일 79개 · 2,241/2,241 통과 (스킵 0)
- [x] `node .claude/workflow.mjs check-links` — 문서 494개 깨진 링크 0건
- [x] `node .claude/workflow.mjs check-meta` — 에셋 `.meta` 누락 없음 (`EnhancementLogic.ts.meta` 동반 삭제)
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합

---

## 수동 테스트 체크리스트

코드 단위 테스트로 확인할 수 없는 Cocos 인게임 동작·시각 스케일·콘솔 로그만 점검한다.

- [ ] **에디터 로드 및 `main.scene` 점검:** Cocos Creator에서 프로젝트를 열었을 때 `EnhancementLogic.ts` 삭제에 따른 Missing Script 경고나 고아 `.meta` 경고가 콘솔에 출력되지 않는다.
- [ ] **시작 마법 `fire_bolt` 발사:** `main.scene` 플레이 시작 시 `Canvas/Player`가 `fireball` 폭발탄이 아니라 1서클 `fire_bolt` 단일 직선 투사체를 발사하고, HUD 마법 아이콘 슬롯에 1서클 화염 라벨(`F1`)로 표시된다.
- [ ] **`frost_nova` 반경 확대 및 확정 슬로우:** `debug-enhancements.json` 또는 테스트 시드로 `frost_nova`를 장착해 시전했을 때, 기존 120 기준보다 커진 150 반경에 맞춰 노바 VFX 스케일이 확대되고 범위 안 적에게 피해와 확정 슬로우(2.5초)가 함께 적용된다.
- [ ] **`flame_ring` 오브 크기·회전:** `flame_ring` 장착 시 오브가 `NaN` 없이 정상 크기(기본 반경 14 기준)로 2개 회전하고, `projectileCount` 시드 적용 시 겹침 간격(`orbGap: -0.1`)에 맞춰 링이 구성된다.
- [ ] **`fireball` 3서클 폭발:** `fireball` 장착 시 3서클 수치(피해 115, 폭발 반경 105)에 맞춰 폭발 VFX가 비례 확대되고 `projectileCount` 잔가지 시드를 넣어도 발사체 피해가 감소하지 않는다(페널티 면제).
- [ ] **미구현 패턴 7종 무음 차단:** `pierce`·`moving_orb`·`beam`·`targeted_drop`·`storm_zone`·`chain`·`support_passive` 마법 중 하나를 시작 마법에 넣어 시전해도 빈 투사체나 NaN 오브젝트가 생성되지 않고, 마법 ID당 경고 로그가 정확히 1회만 출력된다.
- [ ] **실험실 씬(`vfx-lab` · `font-probe`) 동작:** VFX 실험실의 비교·부하 측정(`flame_ring`·`spark` 포함)과 폰트 프로브 최대 높이 측정이 누락 i18n 키(`card.*_upgrade.desc`, `spell.inferno.name`) 오류 없이 렌더링된다.
- [ ] **임시 결과 화면(`result.scene`) 표시:** 라운드 종료 후 결과 화면에서 보유 마법이 서클(`circle`) 기준과 `damage`·`cooldown` 옵션 줄로 오류 없이 표시된다.
