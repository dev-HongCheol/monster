# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| — | — | — | — | — |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | F153 | 열림 | 실험실 코드 분리 | [상세](sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md#5-1-f153) · 본편 8파일 결합 제거 |
| 2 | F174 | 열림 | 구 XP·카드 명칭 정리 | `F153` 후 · [상세](sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md#5-2-f174) (`XPItem`·`Experience`·`Deck`) |
| 3 | F155 | 열림 | 주석 내 계획 참조 제거 | `F153`·`F174` 후 · [상세](sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md#5-3-f155) (15파일 23곳) |
| 4 | F130 | 열림 | 워크플로우 테스트 직접 호출 | `F126` 후속 · [상세](sessions/2026-12-21-wf-cli-cost-trim-plan.md#5-승격-항목-상세-보존-f130) |
| 5 | P-3a | 열림 | 세이브·성장·도감·보스·유물 코어 | 1~3번 후 · `SaveDataV1`·1구역 데이터·통합 테스트 |
| 6 | P-3-gate | 열림 | Fun Gate 임시 오버레이 검증 | `P-3a` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
