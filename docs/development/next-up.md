# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| **P-1b** | 진행중(pivot-roadmap-cleanup) | `P-1a` | 피벗 로드맵 등재 · 구 백로그 정리 | `docs/planning/pivot-roadmap.md` 신설, 구 기획 정본 3종 전환 배너, 뱀서 전용 백로그 정리 |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | P-2a | 열림 | 이동·아레나·장애물·한강 절단 + F150 수정 | `P-1b` 후. `CameraController` 고정 뷰 유지, `main.scene` 4노드 분리 |
| 2 | P-2b | 열림 | 인게임 카드·레벨업 순수 절단 | `P-2a` 후. `DeckManager`·`ExperienceManager` 슬림 유지, `CardSelectPanel` 분리 |
| 3 | P-2c | 열림 | SP 자석 결정·고액 병합·런 타이머 기초 | `P-2b` 후. `SpCrystalLogic`(상한 80), `runDurationSec` 타이머 연결 |
| 4 | P-3a | 열림 | 세이브·성장·도감·보스·유물 순수 코어 | `P-2c` 후. `SaveDataV1`·`StorageAdapter`·1구역 데이터·통합 테스트 |
| 5 | P-3-gate | 열림 | Fun Gate 임시 오버레이 실플레이 검증 | `P-3a` 후. 코드 생성 `FunGateOverlay.ts` 1파일로 4개 관찰 신호 판정 |
