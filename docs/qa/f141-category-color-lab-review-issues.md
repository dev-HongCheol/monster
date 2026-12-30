# 코드 리뷰 이슈: `f141-category-color-lab`

> - **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트 `Gemini Neon (High)`)
> - **1차 검토 범위:** `e0144ce037496460cf0cf922d9fd8204d48fa4d6..828c5f5da12ebd1f25c36eda590e975cbcbaf1e6` (13개 파일, `.meta` 변경 0건)
> - **최종 검토 범위:** `e0144ce037496460cf0cf922d9fd8204d48fa4d6..dd08d70` (2차 증분 `828c5f5..49aeb3c`, 3차 리워크 증분 `10e611e..dd08d70`)
> - **최종 판정:** `Yes` (1차 `With fixes` → I1·I2 수정 완료 · 2차·3차 재리뷰 Critical/Important 신규 이슈 0건)

---

## 1차 리뷰 결과 (`e0144ce..828c5f5`)

### 강점
- `VfxColorLabLogic.ts`가 `cc` 의존 없는 순수 모듈로 분리되었고, `VfxRecipeLogic.ts`와 `import type`으로만 연결돼 런타임 순환 import가 없다.
- `VfxCompareBoard._rebuildBoard()`가 `K` 키 전환 시 기존 복사본을 `dispose()`하고 자식 노드를 `destroyAllChildren()`으로 정리해 누수를 막으며, `B` 키 바닥 전환은 재사용 `Color` 버퍼와 `active`만 바꿔 파티클 재생을 끊지 않는다.
- `LabVfxSink.projectile()`이 재사용 `_projTint` 버퍼로 `ra` 발사체 틴트를 갱신하고, 실험실이 꺼진 보통 게임 경로는 영향받지 않는다.
- `f61721d`로 분리 반영한 macOS 심볼릭 링크 패치(`.claude/lib/vitest-compact.mjs`, `tests/workflow/helpers/WfAgyHooks.ts`)가 대소문자 정규화 우회·외부 링크 우회를 차단하면서 `/var`→`/private/var` 루트 별칭만 허용한다.

### Critical
- 이슈 없음.

### Important

| ID | 위치 | 문제 | 처리 |
|---|---|---|---|
| I1 | `docs/development/sessions/2026-12-29-f141-category-color-lab-plan.md:66, 161`, `docs/qa/f141-category-color-lab-test.md:61`, `tests/game/lab/VfxColorLab.test.ts:206-231` | 계획서·QA가 "모든 조합 통과"로 적혀 있었으나 교차 조합 `#66bbe3`+`#146db7`은 3형 색각에서 OKLab `0.2086`(< `0.22`)이며, 실사용 조합 `#2ebff7`+`#5460ba`가 테스트에서 빠져 있었다. | **수정됨** — `VfxColorLab.test.ts`에 `#2ebff7`+`#5460ba`를 추가(3개 실사용 조합 단언)하고, 계획서 §2·§5.1과 QA §4에 제외 조합(`0.2086`)과 실측 수치를 정확히 반영함. |
| I2 | `game/assets/scripts/logic/lab/VfxRecipeLogic.ts:856-934, 1387-1402` | `parseLabUrl` 정본 JSDoc에 신규 `color`·`floor`·`hex` 파라미터·기본값·예시가 누락되었고, `buildCompareUrl` JSDoc에 `@param colorOpts`가 빠졌다. | **수정됨** — `parseLabUrl` JSDoc과 `buildCompareUrl` `@param colorOpts`를 현재 구현에 맞춰 갱신함. |

### Minor (보류 — 이번 PR 범위 유지)

| ID | 위치 | 내용 | 보류 사유 |
|---|---|---|---|
| M1 | `game/assets/scripts/components/lab/VfxLab.ts:1013-1017` | `[다음 분류 URL]`에 이전 분류용 `hex`가 그대로 전달됨 | 기능 오류는 아니며, 필요 시 인게임 판정 중 또는 후속 정리에서 조정한다. |
| M2 | `game/assets/scripts/components/lab/VfxCompareBoard.ts:126-139, 220-241, 385-391` | 클래스·`setup()`·`cycleSelectedColor()` JSDoc에 색 비교 모드·왼쪽 바닥 띠 설명 보강 여지 | 현재 인라인·메서드 JSDoc과 QA 문서로 동작이 확인 가능해 보류한다. |
| M3 | `game/assets/scripts/logic/lab/VfxColorLabLogic.ts:6, 51`, `VfxRecipeLogic.ts:1126` | `L1-3` 표식에 출처 문서(`design-roadmap.md`) 병기 권고 | 가독성 제안이라 보류한다. |
| M4 | `tests/game/lab/VfxColorLab.test.ts:346-375` | `color=fire&floor=black`, `color` 없는 `floor=navy` 경계 케이스 추가 권고 | 구현 분기 자체는 검증되어 있어 보류한다. |
| M5 | `tests/workflow/helpers/WfAgyHooks.ts:378` | `isPathSameOrInside`의 `!rel.startsWith('..')`를 `WfSandboxCore.ts` 표기와 통일 권고 | fail-closed 방향이라 우회 위험이 없고 `f186b2a` 원본과 일치하도록 유지한다. |

### 정책 · 설계 의견 (기록 전용)
1. `?lab=compare&method=ba` 상태에서 `K` 키를 누르면 `ba1` 기준 색 비교 행이 생성되며 `J` 키 다음 방식 URL은 `ga`로 안전하게 순환한다. 정책 변경 여부는 사용자 판단 사항이다.
2. `f61721d` 패치 파일 2개가 `CSO_PATHS`에 포함되어 있으나, `pnpm wf status` 기준 `cso`는 **선택(요청 시)**이다. 사용자가 별도 보안 감사를 요청하면 진행할 수 있다.

---

## 2차 재리뷰 (`828c5f5..49aeb3c`)

- **리뷰어:** `gemini` (동일 독립 읽기 전용 서브에이전트 `Gemini Neon (High)`)
- **I1 (해소됨):** `VfxColorLab.test.ts`에 `#2ebff7`+`#5460ba` 단언과 제외 조합 주석이 추가되었고, 계획서 §2·§5.1과 QA §4의 서술이 실측 수치와 일치한다.
- **I2 (해소됨):** `VfxRecipeLogic.ts`의 `parseLabUrl` 정본 JSDoc에 `color`·`floor`·`hex` 사양과 예시가 반영되었고, `buildCompareUrl` `@param colorOpts`가 추가되었다.
- **신규 이슈:** 없음 (`.meta` 변경 0건, 회귀 없음).
- **종합 판정:** `Ready to merge: Yes`

---

## 3차 재리뷰 (`10e611e..dd08d70`, 리워크)

- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **검토 범위:** 증분 `10e611e..dd08d70` (전체 분기점 `e0144ce..dd08d70`, 커밋된 `.meta` 변경 0건, `VfxColorLabLogic.ts.meta`는 untracked 미커밋 상태 유지)
- **강점:** 얼음 7종 4행 2페이지 분할(`ICE_PAGE_IDS`·`nextColorStep`·`getColorComparePage`)로 카메라 줌아웃 방지(`halfHeight=704.25`), `_rebuildBoard()` 정리 및 `VfxColorLabLogic.ts` 순수성 유지, `ra` 전용 중앙 영역 격리(`liveHalf=340`, `clearRadius=240`, 더미 `3`마리), L1-8 조합 단언 및 주석·JSDoc 동시 갱신.
- **Critical / Important:** 없음.
- **Minor (보류 — 코드 변경 없음):**
  - M6: `docs/qa/f141-category-color-lab-test.md:63`, `tests/game/lab/VfxColorLab.test.ts:198` — 얼음 후보에서 현행(`#5abeff`)·기각(`#7fd6ff`) 제외 후 설명 불일치 → QA 문서는 즉시 보정, 테스트 제목은 보류.
  - M7: `docs/qa/f141-category-color-lab-test.md:5, 94` 및 5.1~5.4절 — 얼음 1/2·2/2 페이지 설명 및 체크 상태 정합성 → QA 문서에서 즉시 보정.
  - M8: `VfxLab.ts:1008-1025`, `VfxColorLabLogic.ts:302-319` — `J` 키 출력(`formatColorVerdictText`)에 페이지 라벨·`size` 미포함 → 선택 개선으로 보류.
  - M9: `tests/game/lab/VfxColorLab.test.ts:496` — `COMPARE_RA_DUMMY_COUNT` 리터럴 `3` 단언 미포함 → 저영향 제안으로 보류.
- **정책 · 설계 의견 (기록 전용):**
  - 후속 `F146`·`F191`에서 잠정 색(얼음·번개) 변경 시 최종 4색 조합에 대한 L1-8 재검증 필요.
  - `colorCategory !== null`이면서 `rep`이 없는 비정상 데이터 경로에서 `_colorPageCount`·`_colorPageLabel` 잔류 가능(실발생 가능성 낮음).
  - 기존 800줄 초과 파일(`VfxCompareBoard.ts`·`VfxLab.ts`·`VfxRecipeLogic.ts`)은 소급 분할 대상 외.
- **종합 판정:** `Ready to merge: Yes`
