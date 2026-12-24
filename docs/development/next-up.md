# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| F183c-2 | 열림 | F183c-1 | WfSandbox.ts 도우미 분할 및 M3 회귀 보강 | `tests/workflow/helpers/WfSandbox.ts`(1,385줄) 관심사 분할(파사드 re-export 호환) + `prepareAgyGateInvocation` 논리 링크 샌드박스 직접 호출 회귀(`M3`) |
| F183c-3 | 대기 | F183c-2 | WorkflowDiet·병목 E2E 축소 및 F130 재평가 | `WorkflowDiet` W8 중복 E2E 축소·분할 + `WfCliCostTrim`·`ClaudeMdSplit` 최적화 + 3회 중앙값 15초 재측정 후 `F130` 최종 판정 |
| F183c-4 | 대기 | F183c-3 | 잔여 800줄 초과 훅·백로그 테스트 분할 | `AgyHookUxPolish`·`GeminiCoexistenceCore`·`HookBlockAssetMeta`·`BacklogTwoTier`·`WfGateAndHookPolish` 관심사 분할(착수 시 필요하면 `4a`·`4b` 재분할) |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | P-3a | 열림 | 세이브·성장·도감·보스·유물 코어 | `SaveDataV1`·1구역 데이터·통합 테스트 |
| 2 | P-3-gate | 열림 | Fun Gate 임시 오버레이 검증 | `P-3a` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
