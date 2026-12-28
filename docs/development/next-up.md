# 다음 작업 대기열 (Hot)

> **목적:** 세션 시작과 다음 작업 추천 시 가장 먼저 읽는 활성 대기열(상한 2KB). 저우선·보류·이월 항목은 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)에서 키워드로만 검색한다.
> **운영·로드맵 정본:** 백로그 운영은 [`backlog.md`](backlog.md#사용법--운영-규칙), 피벗 마스터 로드맵은 [`pivot-roadmap.md`](../planning/pivot-roadmap.md)를 따른다.

## 0. 연속 후속 — 진행 중 분할 슬라이스 (최우선 P0)

| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |
|---|---|---|---|---|
| F186b2 | 대기 | F186b1 (진행중) | `spells.json` 16종 개편 · `EnhancementLogic` 제거 · 전환 | [`2026-12-28-f186b1-growth-core-plan.md`](sessions/2026-12-28-f186b1-growth-core-plan.md#6-연속-후속-핸드오프-f186b2--spellsjson-16종-개편-및-레거시-enhancementlogic-전환) §6: 16종 데이터·`ISpellData` 승격·`i18n`/`RemovedCardSystemGuard` 상충 해소·미구현 패턴 차단·8슬롯·`Projectile`·테스트 15종·`B1`/`B8` 마감 |

## 1. 지금 추천 작업 — 활성 대기열 (상한 7개)

| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | F186 | 진행중 | 세이브·성장·도감·보스·유물 코어 | `F185a`·`F185b`·`F186a1`·`F186a2` 완료 · `F186b1`(진행중) → `F186b2` → `F186c` → `F186d` 순수 코어·데이터·통합 테스트 |
| 2 | F187 | 열림 | Fun Gate 임시 오버레이 검증 | `F186` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
| 3 | F118 | 열림 | 워크트리 `vitest` 실행 지원 검토 | `game/temp/tsconfig.cocos.json` 없이 `vitest` 실행 여부 검토(정본 문서는 각 워크트리 브랜치 관리 권장) |
