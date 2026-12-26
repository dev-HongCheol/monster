# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| F185b | 열림 | `F185a` | MVP 보상·장비·세이브·JSON 정본 + 로드맵·백로그 정합화 | 보스 4종 드랍·장비/유물·`SaveDataV1`·JSON 5종·`pivot-roadmap.md`·`backlog.md` 정합화 (참조: 로컬 `feat/f185-mvp-core-design`) |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | F186 | 열림 | 세이브·성장·도감·보스·유물 코어 | `F185b` 후 · `SaveDataV1`·1구역 데이터·통합 테스트 |
| 2 | F187 | 열림 | Fun Gate 임시 오버레이 검증 | `F186` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
| 3 | F118 | 열림 | 워크트리 `vitest` 실행 지원 검토 | `game/temp/tsconfig.cocos.json` 없이 `vitest` 실행 여부 검토(정본 문서는 각 워크트리 브랜치 관리 권장) |
