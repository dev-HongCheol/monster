# implementation — 구현

코드 편집이 열려 있는 두 단계 중 하나다. RED 테스트를 GREEN으로 만든 뒤 정리한다.

## 코드를 쓰기 전에

[`code-conventions.md`](../spec/code-conventions.md)로 규약·주석 기준을 확인한다. Cocos 코드는 Context7 공식 문서를 먼저 조회한 뒤 작성한다.

## GREEN → REFACTOR

- **승인 범위 준수:** 승인된 계획 범위의 파일만 고친다. 테스트 단언을 약화·우회하거나 무관한 코드를 함께 정리하지 않는다.
- **단계 분리:** 가장 단순한 코드로 통과시킨 뒤(GREEN) 중복·이름·헬퍼를 정리한다(REFACTOR). 정리 중에는 동작을 더하지 않는다.
- **장애 대응:** 원인 모를 실패가 반복되면 `superpowers:systematic-debugging` 절차로 원인부터 규명한다.

## 슬라이스 밖 항목이 보이면

구현·테스트 중 발견한 후속·밸런싱·구조 정리 항목은 지금 고치지 않고 [`backlog.md`](../backlog.md#사용법--운영-규칙)의 2계층 분류 기준에 따라 `docs/development/next-up.md`(활성 대기열) 또는 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`) 중 한 곳에만 한두 문장 요약과 출처 링크를 남긴다.

## 신규 자산의 `.meta`

새로 만든 `.ts`·`.json`을 포함한 모든 자산의 `.meta`를 직접 만들지 않는다(이유는 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md)). 테스트와 타입 검사는 `.meta` 없이도 동작한다(vitest와 tsc는 UUID가 아니라 파일 경로로 모듈을 불러온다).

## 나가는 게이트: `start-verification`

컨텍스트가 35%에 닿으면 새 작업을 멈추고 커밋 뒤 새 세션으로 전환한다(`/compact` 지양).

`pnpm wf start-verification`이 통합 검사(biome·타입·전체 테스트)를 실행해 모두 통과할 때만 검증으로 넘어간다. 따로 `pnpm test`를 돌릴 필요는 없으며, 통과 직후 새 세션으로 `verification` 진입을 권장한다.
