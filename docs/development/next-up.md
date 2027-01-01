# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작·다음 작업 추천 시 우선 읽는 활성 대기열(상한 2KB). 저우선·보류·이월은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 검색.
> **운영·정본:** [`backlog.md`](backlog.md#사용법--운영-규칙) · [`pivot-roadmap.md`](../planning/pivot-roadmap.md)

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| F207 | 대기 | F201a (완료) | 적↔적 분리·우선순위·돌진 제한 (구 F201b) | [`2026-12-31-f201a-enemy-stop-and-orbit-plan.md`](sessions/2026-12-31-f201a-enemy-stop-and-orbit-plan.md#6-연속-후속-핸드오프-f201b--적적-부드러운-분리--우선순위--돌진-재돌진-제한) §6: `SpatialGrid` 분리·`spDrop` 가중치/원거리 양보·돌진 통과/재돌진 제한·`clampOutsidePlayerCircle`(원형 R34·offsetY=0)·`F143`/`F17` 마감 |
| F186c2 | 대기 | F186c1 (진행중) | 보스 인카운터·CC 행동 가드·`bosses.json`·`enemies.json` 튜닝 | [`2027-01-01-f186c1-calendar-spawn-core-plan.md`](sessions/2027-01-01-f186c1-calendar-spawn-core-plan.md#6-연속-후속-핸드오프-f186c2--보스-인카운터cc-행동-가드보스적-데이터) §6: `BossEncounterLogic`·`StatusEffectLogic.canEnemyAct`·`bosses.json`·`enemies.json` 중앙 고정 수치 반영·`buildSaveBossCatalog` |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | F186 | 진행중 | 세이브·성장·도감·보스·유물 코어 | `F185a`·`F185b`·`F186a1`·`F186a2`·`F186b1`·`F186b2a`·`F186b2b` 완료 · `F186c1`(진행중) → `F186c2` → `F186d` 순수 코어·데이터·통합 테스트 |
| 2 | F187 | 열림 | Fun Gate 임시 오버레이 검증 | `F186` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
