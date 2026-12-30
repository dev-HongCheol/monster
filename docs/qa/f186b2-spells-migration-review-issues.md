# F186b2a 독립 코드 리뷰 이슈 (`f186b2-spells-migration`)

- **리뷰 대상 커밋:** `e0144ce037496460cf0cf922d9fd8204d48fa4d6..04d8152e806835a5f99b9dcca6ec62a41d7d8e3b` (`04d8152`, 53개 파일)
- **리뷰어:** `gemini` (`Gemini Neon (High)` 읽기 전용 독립 서브에이전트)
- **폴백 사유:** `codex command not found (exit 127)` — 1차 지정 `gpt`(`codex exec`) 실행 불가로 자동 폴백 (`node .claude/workflow.mjs set-reviewer gemini --fallback "codex command not found (exit 127)"` 기록 완료)
- **계획 문서:** [`2026-12-29-f186b2-spells-migration-plan.md`](../development/sessions/2026-12-29-f186b2-spells-migration-plan.md)
- **종합 판정:** **Yes** (`Critical` 0건 · `Important` 0건 · `Minor` 7건 보류 기록)

---

## 1. 검토 범위 및 `.meta` 확인

- 데이터·i18n·씬(`spells.json`, `debug-enhancements.json`, `ko.json`, `en.json`, `main.scene`), 타입·순수 로직(`GameTypes.ts`, `SpellPatternLogic.ts`, `DebugEnhancementSeed.ts`, 성장 4모듈, UI·실험실 로직, `EnhancementLogic.ts` 삭제), 시스템·컴포넌트·UI(`GrowthStatProvider.ts`, `SpellCaster.ts`, `ResultController.ts`, `VfxLab.ts`, `FontProbe.ts`), 워크플로 패치 4파일(`.claude/lib/vitest-compact.mjs`, `WfAgyHooks.ts`, `AgyThinkingGateRuntime.test.ts`, `WfCliCostTrim.test.ts`), 게임 테스트 18개 파일, 정본·세션·QA 문서를 검토했다.
- `.meta` 변경은 `EnhancementLogic.ts.meta` 삭제 1건뿐이며 원본 스크립트와 1:1 동반 삭제됐다. 전체/압축 UUID(`8c050933-2a9e-4ed3-b1d9-1b19b6b36637` / `8c050kzKp5O07HZGxm2s2Y3`)의 `game/` 내 참조는 0건이다. 신규 `.meta` 생성·조기 커밋·UUID 교체·중복은 없다.

---

## 2. 강점

1. 실제 `spells.json` 16종을 정본 명세와 1:1로 맞추고 `growthTestFixtures.ts`·`GrowthStatLogic.test.ts`에서 직접 로드해 128조합과 필수 반경을 검증한다.
2. `GrowthStatProvider`가 `WeakMap` 캐시로 완제품 `eff*` 수치만 공급해 이중 배율과 매 프레임 할당을 차단했고, 양수 항목이 있을 때만 병합해 비동기 0-템플릿 덮어쓰기를 막았다.
3. `SpellPatternLogic.isImplementedSpellPattern`과 명시 `[]` 반환, `SpellCaster`의 ID당 1회 경고·쿨다운 미소모 처리로 미구현 패턴 7종 누수를 차단했다.
4. `RemovedCardSystemGuard.test.ts`가 구 모듈(`EnhancementLogic`), 구 카드 타입 6종, 삭제된 i18n 16키, `FontProbe._tallestCard` 잔재를 AST로 영구 차단한다.
5. macOS 심볼릭 링크 패치 4파일은 `entryName` 직접 `realpath` 없이 대소문자 보존·외부 링크 차단을 지키고 양방향 회귀 테스트를 포함한다.

---

## 3. 이슈

### Critical · Important

이슈 없음.

### Minor (기본 보류 — 본 PR 미수정)

| # | 위치 | 요약 | 처리 |
|---|---|---|---|
| 1 | `game/assets/scripts/logic/spell/DebugEnhancementSeed.ts:32-41` | `SUB_KEY_VALUES`가 `Set<string>`으로 선언돼 `SpellSubUpgradeKey` 추가 시 컴파일 타임 누락 검출 불가 | 보류 (추후 키 추가 시 `Record<SpellSubUpgradeKey, true>` 전환 검토) |
| 2 | `game/assets/scripts/systems/GrowthStatProvider.ts:70-106` | `_roundSnapshot` 활성 시 임시 결과 화면 배율(`getSpellRuntimeStats`)과 표시 레벨(`_attackLv`·`_spellSubLevels`)이 갈릴 수 있음 | 보류 (현재 `applyRoundSnapshot` 호출처 없음, `F190` 정식 결과 화면 개편 시 교체) |
| 3 | `game/assets/scripts/systems/GrowthStatProvider.ts:116-120` | 기본 0-템플릿 no-op 시에도 DEV 적용 로그 출력 | 보류 (오작동 없음) |
| 4 | `game/assets/scripts/logic/spell/SpellPatternLogic.ts:38-44, 75-78` | `buildFirePlan`의 `default` 폴백과 `SpellCaster`의 `isImplementedSpellPattern` 선행 차단 관계 JSDoc 보강 여지 | 보류 (런타임은 fail-closed로 안전) |
| 5 | `tests/game/spell/GrowthStatLogic.test.ts:66-78` | 실 `spells.json` 검증에 `projectileSpeed > 0` 및 `explosionRadius > 0` 직접 단언 추가 여지 | 보류 |
| 6 | `docs/development/sessions/2026-12-29-f186b2-spells-migration-plan.md:5` | 상단 상태 줄이 `계획 중`으로 남아 있음 | 보류 (`user-verification`/완료 시점 정리 가능) |
| 7 | `game/assets/scripts/components/spell/SpellCaster.ts:36, 305` | 이번에 건드리지 않은 기존 주석에 구 마법명 `inferno` 잔존 | 범위 밖 (`code-conventions.md` 준수, 후속 수정 시 함께 정리) |

---

## 4. 정책 · 설계 의견 (기록 전용)

- 함께 포함된 `.claude/lib/vitest-compact.mjs`·`tests/workflow/helpers/WfAgyHooks.ts`는 `CSO_PATHS`에 해당하며, 보안 감사는 선택형(사용자 요청 시 실행)으로 현재 생략 상태다.

---

## 5. 종합 판정

- **병합 가능 여부 (Ready to merge): Yes**
- `Critical`·`Important` 결함 없이 계획의 성공 기준 7항, `.meta` 정합성, 타입·보안 기본선, macOS 심볼릭 링크 패치 4파일 요구사항을 모두 충족했다.
