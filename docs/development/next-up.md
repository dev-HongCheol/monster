# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| F176b | 열림 (즉시 착수 가능) | `F176a` (PR #141) | `PR승인` 상태 확정 단일 커밋·푸시 스크립트 통합 (`wf-agy-hook-pr-polish-b`) | 안 B 스크립트 통합, `human-gates-agy.mjs` 화이트리스트/보안 경계, `pr-ready.md`·`GEMINI.md` 7번 규칙 동기화, 필요 시 `planning` 모델 계열 경고·Minor 주석 정리 |
| F172b | 열림 (즉시 착수 가능) | `F172a` (PR #142) | 테스트 폴더 영역별 세분화 (`tests-folder-refactor`, `F127` 흡수) | `tests/docs/`·`tests/game/<도메인>/` 세분화, `tests/helpers/` 정리, `.claude/workflow.mjs` 재귀 탐색·`check-links` 경로 변경(`CSO_PATHS` 대상) |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | P-3a | 열림 | 세이브·성장·도감·보스·유물 순수 코어 | `F172b` 후. `SaveDataV1`·`StorageAdapter`·1구역 데이터·통합 테스트 |
| 2 | P-3-gate | 열림 | Fun Gate 임시 오버레이 실플레이 검증 | `P-3a` 후. 코드 생성 `FunGateOverlay.ts` 1파일로 4개 관찰 신호 판정 |
