# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| F174b | 열림 | F174a (#149) | `XPItem`·프리팹·`@property`·씬 노드 개명 | [상세](sessions/2026-12-23-f174a-rename-xp-deck-systems-plan.md#1-2-분할-기준-f174a-vs-f174b) (`XPItemController`·`XPItem.prefab`·`Enemy.prefab`·`main.scene` 노드 `_name`) |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | F155 | 열림 | 주석 내 계획 참조 제거 | `F174b` 후 · [상세](sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md#5-3-f155) (15파일 23곳) |
| 2 | F130 | 열림 | 워크플로우 테스트 직접 호출 | `F126` 후속 · [상세](sessions/2026-12-21-wf-cli-cost-trim-plan.md#5-승격-항목-상세-보존-f130) |
| 3 | P-3a | 열림 | 세이브·성장·도감·보스·유물 코어 | 1번 후 · `SaveDataV1`·1구역 데이터·통합 테스트 |
| 4 | P-3-gate | 열림 | Fun Gate 임시 오버레이 검증 | `P-3a` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
