# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작·다음 작업 추천 시 우선 읽는 활성 대기열(상한 2KB). 저우선·보류·이월은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 검색.
> **운영·정본:** [`backlog.md`](backlog.md#사용법--운영-규칙) · [`pivot-roadmap.md`](../planning/pivot-roadmap.md)

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| — | — | — | 없음 | — |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | F198 | 열림 | 🐛 적 추격 오버슈트 떨림 수정 | `EnemyController._followPlayer` `step` 클램프(`dalgyal` 등 빠른 `chase` 적 중심 진동) |
| 2 | F199 | 열림 | 🐛 결과 화면 영역 불일치 수정 | `result.scene` `view` 4방향 `Widget` 누락·좌우 여백/폭 고정 정렬 |
| 3 | F186 | 진행중 | 세이브·성장·도감·보스·유물 코어 | `F185a`·`F185b`·`F186a1`·`F186a2`·`F186b1`·`F186b2a`·`F186b2b` 완료 · `F186c` → `F186d` 순수 코어·데이터·통합 테스트 |
| 4 | F187 | 열림 | Fun Gate 임시 오버레이 검증 | `F186` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
| 5 | F118 | 열림 | 워크트리 `vitest` 실행 지원 검토 | `game/temp/tsconfig.cocos.json` 없이 `vitest` 실행 여부 검토(정본 문서는 각 워크트리 브랜치 관리 권장) |
