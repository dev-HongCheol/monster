# F180a 독립 코드 리뷰 이슈 (`f180a-prune-game-ast-tests`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `high`)
- **최신 검토 커밋:** `dc80b4eb28feb50f247e1e97718b57aeaf5de7dd`
- **1차 검토 범위:** `53b1d857feb656d4c9d40b8502f800026a984f18..1a0bebd9b6ce0a64354e87fd981ace9386418a3f`
- **계획 문서:** [`2026-12-23-f180a-prune-game-ast-tests-plan.md`](../development/sessions/2026-12-23-f180a-prune-game-ast-tests-plan.md)
- **`.meta` 확인:** 변경 없음
- **1차 판정:** `With fixes` (Critical 0 · Important 1 · Minor 3)

## 1. 강점

- `tests/game/helpers/ScriptAst.ts:109-141` — 개별 파일 조회와 전체 스캔이 같은 파싱 캐시를 사용하며, 반환 배열을 복사해 호출자 변조가 캐시에 번지지 않는다.
- `tests/game/helpers/ScriptAst.ts:149-184` — 모듈 참조 5종 검출을 통합해 기존 일부 검사에서 누락되던 `ImportTypeNode`까지 포괄했다.
- `tests/game/shared/F153bLabBoundaryCaster.test.ts:318-367` — 비실험실 직접 참조 검사와 실험실 내부까지 포함하는 구 경로 검사의 범위를 정확히 구분했고, `F153a`에서 제거한 본편 6개 파일도 7개 파일 검사에 포함된다.
- `tests/game/shared/F174aRenameXpDeckSystems.test.ts:24-66` — UUID와 싱글톤 계약을 유지하면서 `_xpPool` 검사를 전체 스크립트로 확대했다.
- `docs/development/next-up.md:8-10` — `§0` 표를 복구하고 `F180b`를 대기 상태로 등록했으며 파일 크기(1,410B)가 상한을 준수한다. `F166` 폐기와 `F180` 상태 갱신도 계획에 부합한다.

## 2. 이슈 및 처리

### Critical

이슈 없음.

### Important

- **I1 (수정됨) — 직렬화 선언 계약이 멤버 이름 검사만으로 통과함**
  - **위치:** `tests/game/shared/F174bRenameXpItemPrefab.test.ts:130-142`, `tests/game/helpers/ScriptAst.ts:313-326`
  - **문제:** `inspectClass`가 프로퍼티·메서드·접근자를 동일한 `members` 집합에 넣고, `F174b`는 `spValue`와 `spCrystalPrefab`의 이름만 확인해 `@property` 유무를 검사하지 않으며 `EnemyController`의 `ccclassArg` 단언도 빠져 있다.
  - **수정:** `ClassInspection`에 `propertyDecorators: Map<string, string | null>`를 추가해 프로퍼티 선언의 `@property` / `@_decorator.property` 및 인자 텍스트만 수집하도록 분리하고, `F174b`에서 `spValue`의 `@property`, `spCrystalPrefab`의 `@property(Prefab)`, `EnemyController`의 `ccclassArg === 'EnemyController'`를 직접 단언했다. `F180aPruneGameAstTests.test.ts`에 데코레이터 누락 필드와 접근자 음성 테스트를 추가했다.

### Minor

- **M1 (수정됨) — POSIX 환경에서 역슬래시와 선행 상대경로 결합 시 캐시 키 불일치**
  - **위치:** `tests/game/helpers/ScriptAst.ts:58-60`, `tests/game/shared/F180aPruneGameAstTests.test.ts:190-199`
  - **수정:** `toPosixRel`에서 `path.isAbsolute`·`path.resolve` 전에 역슬래시를 `/`로 정규화하고 `.\game\...` 입력의 캐시 참조 동일성 테스트를 추가했다.
- **M2 (보류) — `GameState.LevelUp` 부재 검사가 문자열 enum 이름을 놓침**
  - **위치:** `tests/game/shared/P2bCardLevelupCut.test.ts:55-68`
  - **보류 사유:** 프로젝트 enum 명명 관례상 식별자 이름만 사용하며 오작동 위험이 낮아 이번 수정 범위(`ScriptAst.ts`·`F174b`·`F180aPruneGameAstTests`) 밖으로 보류한다.
- **M3 (수정됨) — `collectModuleSpecifiers` JSDoc의 일반 문자열 리터럴 무시 사유 오기**
  - **위치:** `tests/game/helpers/ScriptAst.ts:146`
  - **수정:** "주석은 AST 노드가 아니며, 일반 문자열 리터럴은 모듈 지정자 위치가 아니므로 무시한다."로 인과 설명을 정정했다.

## 재리뷰 (`dc80b4e`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **검토 범위:** `1a0bebd9b6ce0a64354e87fd981ace9386418a3f..dc80b4eb28feb50f247e1e97718b57aeaf5de7dd` (4파일, +119 / -11)
- **`.meta` 확인:** 변경 없음
- **기존 이슈 판정:**
  - **I1:** 해소 — `ScriptAst.ts`의 `propertyDecorators` 분리 수집, `F174b`의 `spValue`·`spCrystalPrefab`(`Prefab`)·`EnemyController` `ccclassArg` 직접 단언, 일반 필드·접근자 음성 테스트 확인 완료.
  - **M1:** 해소 — `toPosixRel` 경로 해석 전 역슬래시 정규화 및 `.\game\...` 캐시 동일성 테스트 확인 완료.
  - **M3:** 해소 — `collectModuleSpecifiers` JSDoc 사유 정정 확인 완료.
  - **M2:** 1차 보류 상태 유지 (이번 변경으로 악화되지 않음).
- **신규 이슈:** 없음 (Critical 0 · Important 0 · Minor 0)
- **종합 판정:** `Ready to merge: Yes` — 모든 필수 지적이 해소되었고 신규 회귀가 없다.
