# 레거시 필드 정리 (`F202` · `F205`) 코드 리뷰 결과

- **리뷰어:** Gemini 독립 서브에이전트 (`Gemini Neon (High)`, 읽기 전용)
- **리뷰 날짜:** 2027-01-01
- **대상 커밋:** `8159e9f9e1d049af8ebdbe155837df5e21df11f5..79708721e8462e17aca702f45f9b456fd3c4b628` (`79708721`)
- **종합 판정:** `병합 가능 여부 (Ready to merge): Yes`

## 1. 검토 범위

- **변경 파일 (10개 전수 확인):**
  - `game/assets/resources/data/enemies.json`
  - `game/assets/resources/data/player.json`
  - `game/assets/scripts/data/GameTypes.ts`
  - `game/assets/scripts/components/enemy/EnemyController.ts`
  - `tests/game/shared/LegacyFieldsGuard.test.ts`
  - `docs/planning/mvp-rewards-save.md`
  - `docs/development/next-up.md`
  - `docs/development/sessions/2027-01-01-refactor-legacy-fields-plan.md`
  - `docs/qa/refactor-legacy-fields-test.md`
  - `.claude/workflow-state.json`
- **교차 확인 파일:** `tests/game/helpers/ScriptAst.ts`, `tools/blender/MotionSpec.ts`, 저장소 전체 `xpDrop` · `playerData` · `.speed` 참조 검색 결과
- **제외 대상:** 없음 (`pnpm-lock.yaml` 및 바이너리·이미지·모델 에셋 변경 없음)
- **`.meta` 확인 결과:** `git diff --name-status 8159e9f9..79708721 -- '*.meta'` 출력 0건으로 추가·수정·삭제 없음

## 2. 강점

- `enemies.json`의 적 12종 전체에서 `xpDrop` 키만 `spDrop`으로 치환하고 기존 수치(20, 18, 35, 26, 22, 26, 30, 48, 40, 35, 28, 26)를 오차 없이 보존했으며, `player.json`에서도 미사용 `speed: 300` 1줄만 제거하고 나머지 6개 필드를 유지했다.
- `GameTypes.ts`에서 삭제한 `IPlayerBaseData.speed`의 주석을 함께 지우고 `IEnemyData.spDrop`의 JSDoc을 갱신했으며, `EnemyController.ts`의 `_dropSpCrystal()` 호출부도 누락 없이 전환했다. `game/assets/scripts/` 전체에 `xpDrop` 및 `IPlayerBaseData.speed` 잔존 참조가 없다.
- `LegacyFieldsGuard.test.ts`가 모킹 없이 실제 JSON 데이터와 기존 `ScriptAst` 헬퍼를 재사용해 JSON 스키마와 AST 레벨에서 레거시 필드 재유입을 차단한다.
- `mvp-rewards-save.md` §5의 과거 전환 서사를 지우고 현재 명세만 남겨 정본 본문 이력 서사 금지(`docs-references.md` §11)를 지켰으며, `next-up.md`의 `F207` 메모도 `spDrop` 기준으로 맞췄다.

## 3. 이슈

### Critical

- 이슈 없음 (변경 파일 10개 전체 diff, 런타임 호출부, 타입 계약, `.meta` 변경 0건, 보안 기본선 확인 완료).

### Important

- 이슈 없음 (승인된 계획 `2027-01-01-refactor-legacy-fields-plan.md`의 6개 성공 기준 및 비목표 경계 전수 대조 완료).

### Minor (보류 및 참고)

1. **`tests/game/shared/LegacyFieldsGuard.test.ts:22-39` — `getInterfaceMembers()` 누적·문자열 리터럴 속성 처리 (보류)**
   - **문제:** `ts.isIdentifier(member.name)`인 멤버만 수집하고 같은 이름의 `interface` 선언이 다시 나오면 `members = new Set<string>()`으로 덮어쓴다.
   - **영향:** 현재 `GameTypes.ts`의 `IEnemyData`·`IPlayerBaseData`는 단일 선언의 식별자 속성만 사용하므로 당장 오작동 위험은 없다.
   - **처리:** 오작동 위험이 없는 저영향 개선 제안이므로 이번 PR에서는 보류한다. 추후 가드를 확장할 때 `members ??= new Set<string>()` 누적과 문자열 리터럴 속성명 허용을 검토한다.
2. **`tools/blender/MotionSpec.ts:442` 외 무관 파일 — 구 필드명 언급 잔존 (범위 밖 참고)**
   - **문제:** `tools/blender/MotionSpec.ts:442` 주석에 `@param speed 게임의 이동 속도(월드 단위/초, player.json의 speed)` 언급이 남아 있으며, `docs/study/01-end-to-end-flow.md`·`02-domain-and-data.md`·`09-data-and-code-walkthrough.md`에도 과거 `xpDrop` 표기가 남아 있다.
   - **영향:** 런타임 코드나 정본 명세에는 영향이 없다.
   - **처리:** 승인된 슬라이스 범위 밖 무관 파일이므로 이번 PR에서 수정하지 않고, 해당 도구·학습 문서 정리 시 함께 갱신하도록 사용자에게 안내한다.

## 4. 정책 · 설계 의견

- 해당 없음.

## 5. 종합 판정과 실행 근거

- **판정:** `병합 가능 여부 (Ready to merge): Yes` — 승인된 계획의 데이터·타입·호출부·정본·테스트 요구사항을 누락 없이 구현했고, 전역 참조 검색과 diff 전수 검토에서 회귀·타입 결함·`.meta` 이상·정본 모순이 발견되지 않았다.
- **최신 실행·검사 증거:** `biome` 통과(738ms), `typecheck` 통과(`full`, 4,133ms), 피처 테스트(`LegacyFieldsGuard.test.ts`) 4/4 통과, 전체 스위트 81개 파일 2,314/2,314 통과(실패 0, 스킵 0), `check-qa`·`check-links` 통과.
- **미검증 항목 · 잔여 위험 · 되돌리기 방법:** 인게임 프리뷰(SP 결정 드랍·수집, 플레이어 피격·라운드 제한 시간 600초) 수동 확인은 `user-verification` 단계에서 사용자가 수행한다. 단일 커밋(`79708721`)으로 묶여 있어 문제 발생 시 `git revert 79708721`로 되돌릴 수 있다.
