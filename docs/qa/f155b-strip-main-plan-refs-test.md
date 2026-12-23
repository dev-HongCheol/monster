# 게임 본편 주석 계획 참조 제거 및 주석 가드 전역 확장 QA (F155b)

- **브랜치:** `feat/f155b-strip-main-plan-refs`
- **기준 커밋(분기점):** `3142df9`
- **작성일:** 2026-12-23
- **관련 계획:** [`2026-12-23-f155b-strip-main-plan-refs-plan.md`](../development/sessions/2026-12-23-f155b-strip-main-plan-refs-plan.md)

---

## Impact Map

이 슬라이스는 게임 본편 8개 파일의 JSDoc·주석 13곳만 정리하고, 주석 회귀 가드를 공용 헬퍼로 추출해 `game/assets/scripts/**/*.ts` 전체(65개 파일)로 확장한다. 비주석 실행 코드와 런타임 동작은 바뀌지 않는다.

| 파일 | 변경 성격 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/components/spell/SpellCaster.ts` | 주석 2곳(`L41`, `L453`) | `플랜 § 4`·`(§7 A-1)` 제거, 비주석 출력 불변 |
| `game/assets/scripts/logic/combat/SpatialGrid.ts` | 주석 1곳(`L1`) | 계획 파일명 괄호 제거, 비주석 출력 불변 |
| `game/assets/scripts/logic/enemy/EnemyVisualLogic.ts` | 주석 1곳(`L4`) | 계획 문서 참조 줄 제거, 비주석 출력 불변 |
| `game/assets/scripts/logic/enemy/SpawnDirectorLogic.ts` | 주석 1곳(`L6`) | `` `docs/planning/enemy-system.md` §8(스폰 구성) `` 교체, 비주석 출력 불변 |
| `game/assets/scripts/logic/shared/ObjectPoolLogic.ts` | 주석 1곳(`L2`) | 계획 파일명 괄호 제거, 비주석 출력 불변 |
| `game/assets/scripts/logic/spell/FireSchedulerLogic.ts` | 주석 1곳(`L4`) | `플랜 § 3 근거:` 제거, 비주석 출력 불변 |
| `game/assets/scripts/logic/spell/OrbitLogic.ts` | 주석 5곳(`L55`, `L56`, `L58`, `L69`, `L108`) | 계획 파일명 및 내부 절 번호 4곳 제거, 비주석 출력 불변 |
| `game/assets/scripts/logic/spell/SpellPatternLogic.ts` | 주석 1곳(`L37`) | 계획 문서 참조 줄 제거, 비주석 출력 불변 |
| `tests/docs/helpers/CommentPlanGuard.ts` | 공용 헬퍼 신설 | AST 주석 추출·정규식·문단 경계·전역 파일 수집 공용화 |
| `tests/docs/F155aStripLabPlanRefs.test.ts` | 기존 가드 통합 | 공용 헬퍼 재사용, 실험실 14개 파일 엄격 검사 유지 및 빈 줄 경계 테스트 추가 |
| `tests/docs/F155bStripMainPlanRefs.test.ts` | 신규 전역 가드 | 본편 포함 65개 파일 이상의 계획·결정·QA 기록 참조 0건 검증 |
| `docs/development/backlog-implement.md` | 백로그 1행 추가 | `F-3` 표에 `F181`(본편 잔여 단독 `§` 정리 및 `bare-section` 전역 확장) 등재 |

---

## 씬/프리팹 변경 사항

변경 없음. `.scene`, `.prefab`, `.meta`, 아트 에셋은 손대지 않는다.

---

## 에디터 연결 체크리스트

변경 없음. `@property` 선언과 인스펙터 바인딩을 바꾸지 않는다.

---

## 자동 검증

**통과 근거 (2026-12-23):** `biome` 통과(588ms) · `typecheck` 통과(full, 3,346ms) · 전체 `vitest` 파일 66개 · 통과 2186/2186(실패 0, 스킵 0, 21,035ms) · 피처 가드 `F155bStripMainPlanRefs.test.ts` 5/5 · `F155aStripLabPlanRefs.test.ts` 8/8 · `ts.createPrinter({ removeComments: true })` 분기점(`3142df9`) 대비 본편 8개 파일 비주석 출력 8/8 동일 확인.

- [x] `F155bStripMainPlanRefs.test.ts` RED 확인(본편 8개 파일 8곳 · 검출 12건) 후 구현 뒤 GREEN 통과 (5/5)
- [x] `F155aStripLabPlanRefs.test.ts` GREEN 통과 — 빈 줄 문단 경계 차단 케이스 포함 (8/8)
- [x] `ts.createPrinter({ removeComments: true })`로 분기점(`3142df9`)과 수정 후 본편 8개 파일의 비주석 출력이 8/8 동일함 확인
- [x] `pnpm wf start-verification` (`biome` · `tsc` · 전체 `vitest` 2186/2186) 통과

---

## 수동 테스트 체크리스트

이 슬라이스는 본편 TypeScript 주석과 문서·테스트만 바꾸므로 인게임 동작 변화가 없다. `ts.createPrinter({ removeComments: true })`로 분기점(`3142df9`)과 수정 후 8개 파일의 비주석 출력이 완전히 동일한 것을 확인해 런타임 불변이 보장되므로 인게임 수동 실행은 생략한다.

- [ ] 인게임 수동 실행 미실행 (주석 전용 변경으로 비주석 출력이 분기점 `3142df9`와 100% 동일함 확인으로 갈음)
