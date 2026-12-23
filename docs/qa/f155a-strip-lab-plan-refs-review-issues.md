# F155a 독립 코드 리뷰 결과

- **브랜치:** `feat/f155a-strip-lab-plan-refs`
- **리뷰어:** `gemini` (`Gemini Neon (High)` 독립 읽기 전용 서브에이전트)
- **리뷰 범위:** `a75d1f07891d31b4490489c62a0b01167f86e01c..11cab3859456a19bb8cca971fb0ea2100796a4cd` (단일 커밋 `11cab38`, 13개 파일 변경: `+537 / -33`)
- **종합 판정:** **병합 가능 (Ready to merge: Yes)** — Critical 0건, Important 0건, Minor 3건(보류)

---

## 1. 검토 범위 및 확인 결과

- **변경 파일 13개 전체 및 대조 원문 확인:**
  - 실험실 컴포넌트 6개: `FontProbe.ts`, `LabVfxSink.ts`, `StatusVfxOverlay.ts`, `VfxCompareBoard.ts`, `VfxFactory.ts`, `VfxLab.ts`
  - 실험실 순수 로직 4개: `FrameStatsLogic.ts`, `MeasureScheduleLogic.ts`, `NodeFactoryPool.ts`, `VfxRecipeLogic.ts`
  - 신규 회귀 가드 테스트 1개: `tests/docs/F155aStripLabPlanRefs.test.ts`
  - 문서 2개: `docs/development/sessions/2026-12-23-f155a-strip-lab-plan-refs-plan.md`, `docs/qa/f155a-strip-lab-plan-refs-test.md`
  - 대조 원문: `art-direction.md` §3.1, `art-asset-spec.md` §7.2·§8.4·§8.5·§10.1, `design-roadmap.md` §4.1, `spells.json`, `EnhancementLogic.ts`, `LabPort.ts`, `LabBootstrap.ts`, `LabRuntime.ts`, `SpellCaster.ts`, 나머지 실험실 4개 파일
- **`.meta` 및 제외 대상:** `pnpm-lock.yaml`·바이너리·에셋 변경 없음. `git diff --name-status a75d1f07..11cab385 -- '*.meta'` 결과 `.meta` 변경 0건.
- **비주석 코드 불변 검증:** `ts.createPrinter({ removeComments: true })`로 분기점(`a75d1f07`)과 대상 커밋(`11cab385`)의 실험실 10개 파일을 직접 대조한 결과 10/10 파일 모두 비주석 출력이 완전히 동일함 확인(실행 코드·문자열 리터럴 변경 0건).

---

## 2. 강점

1. **주석 외 코드 변경 0건 및 보존 대상 준수:** 10개 실험실 파일에서 주석 23곳만 교체하고, 범위 밖의 웹 빌드 관측 날짜 메모(`VfxFactory.ts:136`, `VfxLab.ts:581`)와 런타임 문자열 리터럴(`VfxRecipeLogic.ts:141, 144`의 `LAB_REF`·`FONT_LAB_REF`, `VfxLab.ts:458`의 `ref`)을 그대로 보존했다. 실험실 전체 14개 파일 전수 검색에서 누락된 계획 참조·무소속 절 번호가 0건이다.
2. **정본 절 번호·항목명·현재 코드 구조·수치 근거 정합:** 정본 참조 9곳이 실제 정본 제목과 정확히 일치하고, `ILabVfxSink`·`LabBootstrap`·`SpellCaster.mountCaster` 경로, `compareColumns`(`3 · 5 · 8`)·`compareThirdStep`, `SHAPE_ORDER`(64×64px)·`frost`(256px lazy 3장), `BLOCK_ORDER`, `attributionOrder`, `spells.json` 수치 계산 근거가 모두 원문과 일치한다.
3. **파서 AST 기반 주석 추출과 오프셋 보존:** `ts.createScanner` 단독 순회의 템플릿·정규식 리터럴 동기화 이탈 함정을 구현 단계에서 해소하고 `ts.createSourceFile` AST 주석 범위 API로 전환했다. `normalizeCommentPrefix`가 모든 치환에서 문자 길이와 개행 수를 1:1 보존해 줄 번호 보고가 정확하다.

---

## 3. 이슈

### Critical
- **이슈 없음** (13개 변경 파일 및 `.meta`·비주석 AST·정본·코드 전수 대조 확인)

### Important
- **이슈 없음**

### Minor (기본 보류)

1. **`tests/docs/F155aStripLabPlanRefs.test.ts:47–48, 70–73` — `hasAdjacentCanonMd`의 빈 줄(문단 경계) 차단 계약과 정규식 불일치**
   - **문제:** JSDoc(`L71–73`)은 빈 줄(문단 경계)을 건너뛰지 않는다고 설명하지만, `CANON_MD_BEFORE_RE`와 `CHAINED_SECTION_BEFORE_RE` 끝부분이 `\s*$`라 개행 2회 이상을 허용해 `*` 없는 빈 줄이나 공백이 붙은 빈 JSDoc 줄이 사이에 낀 경계에서 `true`를 반환한다.
   - **보류 사유:** 실무 주석에서 `.md` 바로 뒤에 빈 줄을 두고 `§`로 새 문단을 여는 경우는 극히 드물고 당장 오작동 위험이 없는 저영향 개선 사항이므로 이번 PR에서는 수정하지 않는다. 후속 `F155b`에서 주석 가드를 전역 확장할 때 두 정규식 끝을 `[ \t]*(?:\r?\n[ \t]*)?$`로 좁히고 빈 줄 차단 테스트를 함께 보충한다.

2. **`docs/development/sessions/2026-12-23-f155a-strip-lab-plan-refs-plan.md:65, 72–73, 112, 116` — 계획 문서와 실제 구현 간 주석 추출 API·정규식 기술 차이**
   - **문제:** 계획 문서는 `ts.createScanner`와 `[^\n]{0,20}§`를 기술하고 있으나 실제 구현과 QA 문서는 `ts.createSourceFile` AST 주석 범위 API와 `[^\n()]{0,60}§`로 개선되어 있다.
   - **보류 사유:** 구현이 더 안전한 상위 개선이며 기능 결함이 아니다. `pr-ready`에서 계획 문서 상태를 「완료」로 확정할 때 `ts.createScanner` → `ts.createSourceFile` 전환 사유를 한 줄 보충한다.

3. **`docs/qa/f155a-strip-lab-plan-refs-test.md:43` — 자동 검증 근거의 `HEAD` 지칭 모호성**
   - **문제:** 자동 검증 통과 근거에 `수정 10개 파일 모두 HEAD와 동일함 확인`이라고 적혀 있어 커밋 후(`11cab38`)에는 `HEAD`가 수정 후 커밋 자신을 가리키는 것처럼 모호해진다.
   - **보류 사유:** 바로 아래 체크리스트(`L47`)에 `수정 전과 완전히 동일함 확인`으로 올바르게 적혀 있어 오독 위험이 제한적이다. 커밋 및 재리뷰를 유발하지 않기 위해 본 문서에서 수정 전 기준이 분기점(`a75d1f0`)임을 명시해 갈음한다.

---

## 4. 정책 · 설계 의견 (기록 전용 — 후속 `F155b` 검토 사항)

1. `PLAN_REF_RE`의 `(?:계획|플랜|설계\s*doc)\s*\(` 패턴은 본편 코드 주석에 일반 명사와 괄호 보충 설명이 결합된 표현(예: `발사 계획(최대 9발)`)이 등장하면 오탐할 수 있으므로, `F155b` 전역 확장 시 괄호 내부가 날짜·절 번호·문서명일 때로 좁힐지 검토할 만하다.
2. `isCanonMdPath`는 `*-plan.md`와 `sessions/`·`decisions/`·`docs/qa/`를 차단하지만 디렉터리 없는 비-plan 세션 파일명(`2026-10-12-foo.md`)이나 `*-test.md`는 허용하므로, `F155b` 전역 확장 시 날짜 접두 및 `-test.md` 차단 여부를 함께 결정하는 편이 좋다.

---

## 5. 종합 판정

- **병합 가능 여부 (Ready to merge): Yes**
- **근거:** Critical·Important 이슈가 0건이고 실험실 10개 파일의 비주석 실행 코드·문자열 리터럴 변경이 0건이며, 23곳의 주석 정리와 정본 절 번호·항목명·수치·코드 구조 설명이 원문과 완전히 일치한다. 잔여 Minor 3건은 모두 저영향 사항으로 보류 사유와 후속 반영 시점을 기록했다.
- **미검증 항목·잔여 위험·되돌리기 방법:** 인게임 수동 실행은 주석만 수정해 비주석 출력이 분기점(`a75d1f0`)과 100% 동일하므로 미실행했다(QA 문서 참조). 되돌리기가 필요하면 단일 커밋 `11cab38`을 `git revert`하면 즉시 복원된다.
