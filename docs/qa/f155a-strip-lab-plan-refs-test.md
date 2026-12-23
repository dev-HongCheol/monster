# F155a 실험실 코드 주석 내 계획 문서 참조 제거 및 정본 절 항목명 통일 QA

- **브랜치:** `feat/f155a-strip-lab-plan-refs`
- **작성일:** 2026-12-23
- **계획 문서:** [`2026-12-23-f155a-strip-lab-plan-refs-plan.md`](../development/sessions/2026-12-23-f155a-strip-lab-plan-refs-plan.md)
- **목적:** 실험실 코드 10개 파일 주석에서 과거 계획 문서 참조 19곳을 걷어 내고 기존 정본 절 참조 4곳에 항목명을 병기해 총 23곳을 `문서명 §번호(항목명)` 형식으로 통일하며, 주석 외 실행 코드 변경이 0줄인지와 회귀 가드 테스트가 재유입을 차단하는지 확인한다.

---

## Impact Map — 변경 파일별 확인 범위

| 변경 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/components/lab/FontProbe.ts` | 주석 수정 | L83 · L100 · L136 — `art-asset-spec.md` §8.5 · §10.1 항목명 병기(3곳) |
| `game/assets/scripts/components/lab/LabVfxSink.ts` | 주석 수정 | L33–34 — 계획 참조와 옛 이름 `IVfxSink` 제거, 현재 `ILabVfxSink` · `LabBootstrap` 경로 반영(1곳) |
| `game/assets/scripts/components/lab/StatusVfxOverlay.ts` | 주석 수정 | L22 — 계획 참조 제거(1곳) |
| `game/assets/scripts/components/lab/VfxCompareBoard.ts` | 주석 수정 | L117 · L123 — 계획 참조 제거 및 `compareColumns` · `compareThirdStep` 설명 보충(2곳) |
| `game/assets/scripts/components/lab/VfxFactory.ts` | 주석 수정 | L78 · L80 · L82 — 계획 참조 및 무소속 절 번호(`§3 d2` · `§10 2-나`) 제거, `art-asset-spec.md` §7.2 · §8.4 포인터 병기(3곳) |
| `game/assets/scripts/components/lab/VfxLab.ts` | 주석 수정 | L128 · L143 — 계획 참조 제거, `attributionOrder` · `LabBootstrap` 부착 경로 반영(2곳) |
| `game/assets/scripts/logic/lab/FrameStatsLogic.ts` | 주석 수정 | L58 · L161 · L191 — 계획 참조 제거, `design-roadmap.md` §4.1 · `art-asset-spec.md` §8.5 항목명 병기(3곳) |
| `game/assets/scripts/logic/lab/MeasureScheduleLogic.ts` | 주석 수정 | L64 — 계획 참조 제거 및 `BLOCK_ORDER` 시간표 요약 반영(1곳) |
| `game/assets/scripts/logic/lab/NodeFactoryPool.ts` | 주석 수정 | L14 — 계획 참조 제거(1곳) |
| `game/assets/scripts/logic/lab/VfxRecipeLogic.ts` | 주석 수정 | L7 · L449 · L452 · L456 · L647 · L712 — 계획 참조 제거, `art-direction.md` §3.1 포인터 및 `spells.json` 기반 계산 근거 반영(6곳) |
| `tests/docs/F155aStripLabPlanRefs.test.ts` | 신규 | TypeScript 파서(`ts.createSourceFile` + 주석 범위 API) 기반 주석 추출·4종 금지 규칙 단위 테스트 및 실험실 14개 파일 회귀 가드 |

---

## 씬/프리팹 변경 사항

이번 슬라이스는 주석 정리와 `tests/docs/` 회귀 가드 추가만 포함하며 씬(`.scene`), 프리팹(`.prefab`), 에셋 `.meta` 파일을 추가하거나 수정하지 않는다.

---

## 에디터 연결 체크리스트

추가하거나 변경하는 `@property`, 컴포넌트, 신규 `.ts` 게임 스크립트는 없다.

---

## 자동 검증 체크리스트

> 통과 근거: 2026-12-23 `pnpm wf start-verification` 통과 — `biome` 통과(1개 파일 포맷 정리, 618ms), `typecheck` full 통과(3,392ms), `vitest` 전체 스위트 65개 파일 2,181/2,181 통과(실패 0 · 스킵 0, 22,478ms, 피처 `F155aStripLabPlanRefs.test.ts` 포함 4개 파일 261/261 별도 확인). 주석 제거 출력(`ts.createPrinter({ removeComments: true })`) 기준 수정 10개 파일 모두 `HEAD`와 동일함 확인(`ok=10 bad=0`).

- [x] `tests/docs/F155aStripLabPlanRefs.test.ts` 통과 (4종 규칙 단위 테스트 및 실험실 14개 파일 위반 0건)
- [x] 관련 기존 테스트 통과 (`MagicEffectGate.test.ts` · `UiFontProbe.test.ts` · `F153bLabBoundaryCaster.test.ts`)
- [x] 수정한 실험실 10개 파일의 비주석 TypeScript 토큰 스트림이 수정 전과 완전히 동일함 확인 (`ts.createPrinter({ removeComments: true })` 기준 `ok=10 bad=0`)
- [x] 통합 검사 통과 (`pnpm wf start-verification` — Biome · 타입체크 · 전체 Vitest)

---

## 수동 테스트 체크리스트

주석 외 실행 코드와 문자열 리터럴이 전혀 바뀌지 않았으므로 인게임 별도 조작 확인은 불필요하나, 아래 항목으로 최종 점검한다.

- [ ] 실험실 10개 파일의 `git diff`에 주석 외 코드·문자열 리터럴 변경이 없는지 확인한다.
- [ ] `VfxFactory.ts` · `VfxLab.ts`의 웹 빌드 관측 날짜 메모와 `VfxRecipeLogic.ts`의 `LAB_REF` · `FONT_LAB_REF`, `VfxLab.ts`의 오류 상자 `ref` 문자열이 그대로 유지되었는지 확인한다.
