# adr-retire-cleanup — 테스트 체크리스트

- **브랜치:** feat/adr-retire-cleanup
- **계획 문서:** [`../development/sessions/2026-12-14-adr-retire-cleanup-plan.md`](../development/sessions/2026-12-14-adr-retire-cleanup-plan.md)
- **범위:** 폐지된 `docs/decisions/` 폴더 9개 파일을 제거하고, 지침·정본·과거 세션·QA 문서의 참조와 링크, 그리고 게임 스크립트 6개·테스트 1개의 평문 `ADR 002`·`ADR 006` 주석을 소유 정본 표기로 치환한다. 런타임 동작 코드 변경은 0줄이다.

## 1. Impact Map

| 변경 파일 | 확인 범위 (회귀 기준) |
|---|---|
| `docs/decisions/**` (9개 파일 삭제) | `git rm -r`로 인덱스에서 완전 제거, `DocLinks.test.ts`의 추적 파일 0건 단언 통과 |
| `CLAUDE.md` · `README.md` · 정본 4종 · 트러블슈팅 1종 · `backlog.md` · `backlog-docs.md` | ADR 폐지 예정 문구 및 깨질 링크 제거, 의무 독서·링크·정본 회귀 테스트 통과 |
| 과거 세션 16개 · QA 3개 문서 | 코드 펜스 밖 `decisions/` 링크를 소유 정본 링크 또는 평문 코드 스팬으로 치환, `missing-file` · `missing-anchor` · 표시 파일명 일치 0건 위반 |
| `game/assets/scripts/components/EnemyController.ts` · `EnemyProjectile.ts` | 평문 `ADR 006` 주석만 `docs/development/spec/game-combat.md §1`로 치환, 런타임 동작 무변경 |
| `game/assets/scripts/data/GameTypes.ts` · `logic/HitboxLogic.ts` | 평문 `ADR 006` 주석만 `docs/development/spec/game-combat.md §1`로 치환, 런타임 동작 무변경 |
| `game/assets/scripts/logic/HudFormatLogic.ts` · `ResultStatsLogic.ts` | 평문 `ADR 002` 주석만 `docs/development/spec/code-conventions.md 폴더 구조`로 치환, 런타임 동작 무변경 |
| `tests/logic/DocLinks.test.ts` · `tests/logic/PlayerHitbox.test.ts` | `docs/decisions/` 추적 파일 0건 영구 가드 추가 및 `ADR 006` 주석 치환 |

## 2. 씬/프리팹 변경 사항

**없음** — `game/assets/scripts/**` 6개 파일은 주석 문구만 치환하며, 씬·프리팹·컴포넌트·`@property`·에셋 변경이 전혀 없다.

## 3. 에디터 연결 체크리스트

**없음** — 에디터 조립이나 `@property` 연결 항목이 없다(사용자 에디터 작업 0건).

## 4. 자동 검증

> **통과 근거 (2026-12-14, 1차 리뷰 수정 반영 재검증):** `pnpm wf verify` 기준 피처 회귀 테스트 `tests/logic/DocLinks.test.ts` 40/40 통과 + 전체 스위트 62파일 2178/2178 통과(스킵 1) + `biome` 통과 + `typecheck`(범위 `full`) 통과 + `check-links` · `check-docs` · `check-meta` 통과.

- [x] `tests/logic/DocLinks.test.ts` — 폐지된 `docs/decisions/` 아래 추적 파일 0건 단언, 깨진 링크·앵커 0건, 표시 파일명 일치, 정본 → `sessions/`·`decisions/` 링크 0건 통과
- [x] `tests/logic/DocsReferences.test.ts` · `tests/workflow/CanonDoc.test.ts` · `tests/workflow/ClaudeMdSplit.test.ts` · `tests/workflow/DocsHygiene.test.ts` · `tests/logic/EolPolicy.test.ts` 포함 전체 vitest 스위트 통과
- [x] `biome` 형식·린트 검사 통과
- [x] `fullTypecheck`(`game/temp/tsconfig.cocos.json` 기반 게임 전체 타입 검사) 통과
- [x] `pnpm wf check-links` · `pnpm wf check-qa` · `pnpm wf check-docs` · `pnpm wf check-meta` 통과

## 5. 수동 테스트 체크리스트

- [ ] PR 변경 목록에서 `game/assets/scripts/**` 6개 파일에 주석 외 런타임 코드 변경이 0줄인지 확인한다.
- [ ] `docs/decisions/` 폴더가 저장소에서 완전히 제거되었고, `CLAUDE.md`·`README.md`·정본 4종의 ADR 관련 설명이 현재 구조(세션 문서 + 정본)와 일치하는지 확인한다.
