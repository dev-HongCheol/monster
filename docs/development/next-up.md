# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| F183b-2 | 열림 | F183b-1 | gate-scripts-agy·session-check-agy 가드·DI 분리 | `isDirectExecution` 폴백·fail-closed + `GateDenyError` 지연 평가 + `WfSandbox` 링크 실행 + `HookBlockAssetMeta`·`GeminiCoexistenceCore` 정리 (`high` 권장) |
| F183b-3 | 열림 | F183b-2 | thinking-gate-agy 평가·캐시 분리 및 E2E 정리 | `evaluatePreInvocation` 출력→캐시 순서 보존·`tmpDir` DI + `AgyHookUxPolish` §5 정리 (`high` 권장) |
| F183c | 열림 | F183b-3 | 산문 grep 정리·대형 테스트 분할·F130 재평가 | 산문 grep 개별 판정 + 800줄/40,960 B 초과 테스트·도우미 분할 + 15초 재측정 후 `F130` 판정 |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | P-3a | 열림 | 세이브·성장·도감·보스·유물 코어 | `SaveDataV1`·1구역 데이터·통합 테스트 |
| 2 | P-3-gate | 열림 | Fun Gate 임시 오버레이 검증 | `P-3a` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
