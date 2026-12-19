# p2c-sp-crystal-timer — 독립 코드 리뷰 기록

- **브랜치:** `feat/p2c-sp-crystal-timer`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **계획 문서:** [`../development/sessions/2026-12-18-p2c-sp-crystal-timer-plan.md`](../development/sessions/2026-12-18-p2c-sp-crystal-timer-plan.md)
- **최신 리뷰 커밋:** `f1611b8` (누적 검토 범위 `c7bb28a..f1611b8`)

---

## 1차 리뷰 (`c7bb28a..21c67c2`, 2026-12-19)

### 검토 범위와 `.meta` 확인

- 변경 파일 15개 전체(`SpCrystalLogic.ts`·`XPItemController.ts`·`ExperienceManager.ts`·`GameManager.ts`·`HudController.ts`·`GameTypes.ts`·`player.json`·`ko.json`·`en.json`·테스트 2개·문서 4개)와 연관 씬·프리팹·실험실 코드 교차 확인.
- `git diff --name-status ... -- '*.meta'` 0건. 신규 `SpCrystalLogic.ts.meta` 조기 커밋 없음.

### 강점

- `SpCrystalLogic.ts`가 `cc` 비의존 순수 로직으로 자석 지연·가속·오버슈트 방지, $O(N)$ 단일 순회 병합 대상 선정, 동결 상수 기반 0할당 시각 조회를 깔끔하게 구현했다.
- `XPItemController`·`ExperienceManager`가 기존 프리팹 직렬화 구조를 유지하면서 풀 재사용 초기화, `_mergeCandidates` 버퍼 재사용, `collectRemainingSp()` 멱등 정산과 `onDestroy()` 정리를 지켰다.
- `GameManager`가 `main.scene` `"gameDuration": 900`을 건드리지 않고 `player.json`의 `runDurationSec: 600`을 우선 적용하며 `_runDurationSec` 단일 출처로 생존 시간을 계산한다.
- `HudController._updateSpInfo()`가 `LabRuntime.hudDriven` 가드를 유지하고 문자열 변경 시에만 대입한다.

### 이슈 목록

#### Critical
- 없음.

#### Important
1. **[수정됨] 계획 문서·QA 체크리스트의 실험실 타이머 정지 범위 및 검증 URL 불일치** (`2026-12-18-p2c-sp-crystal-timer-plan.md:27, 194, 204`, `p2c-sp-crystal-timer-test.md:71`)
   - **문제:** `LabRuntime.pausesGameTimer()`는 `?lab=font`에서만 참인데 세 실험실 모드 모두 정지한다고 적혀 있었고, `?lab=measure&off=ui`·`?lab=compare`에 필수 파라미터가 빠져 있었다.
   - **조치:** 타이머 정지 확인 대상을 `?lab=font`로 한정하고, UI 측정은 `?lab=measure&off=ui&font=UiSans&weight=500`, 비교판은 `?lab=compare&method=ga`로 각 검증 목적을 구분해 수정했다.

#### Minor
1. **[수정됨] `XPItemController`의 티어 RGB 추출이 `SpCrystalLogic` 내부 병합 임계값(`1`, `4`)에 암묵 결합** (`XPItemController.ts:12-14`)
   - **조치:** `SpCrystalLogic.ts`에서 `SP_CRYSTAL_VISUALS` 3튜플 상수를 export하고 `XPItemController.ts`가 인덱스 `0·1·2`로 `TIER_COLORS`를 초기화하도록 분리했다.
2. **[수정됨] 정본 `pivot-roadmap.md` 기각된 대안 날짜(`2026-12-19`)와 세션 파일명(`2026-12-18`) 하루 불일치** (`pivot-roadmap.md:261`, `2026-12-18-p2c-sp-crystal-timer-plan.md:159`)
   - **조치:** `docs-references.md` §11 날짜 인덱스 규칙에 맞춰 두 곳 모두 `2026-12-18`로 통일했다.
3. **[수정됨] `SpCrystalLogic.ts` 상단 흐름 요약과 `selectSpMergeTarget` 설계 이유 보강 필요** (`SpCrystalLogic.ts:1-6, 153-162`)
   - **조치:** 파일 상단에 `@file` 태그 없이 3줄 흐름 요약을 두고, `selectSpMergeTarget` JSDoc에 군집 반경 내 최저액 우선을 택한 이유(시각 인과 단절·단일 결정 쏠림 방지)를 보강했다.
4. **[수정됨] `ExperienceManager._removeActive` 주석의 `O(1)`·외래어 조사 표기 및 테스트 제목 소규모 불일치** (`ExperienceManager.ts:180`, `P2cSpCrystalTimer.test.ts:156`, 계획·QA 문서)
   - **조치:** `_removeActive` 주석과 계획·QA 문서를 실제 동작(탐색 후 끝 요소 맞바꿈 제거)에 맞게 수정하고, `P2cSpCrystalTimer.test.ts` 테스트 제목과 주석을 비유한 스폰 좌표 폴백·음수 상한 즉시 병합 동작이 드러나게 다듬었다.

### 정책 · 설계 의견 (기록 전용)

- **비교판(`?lab=compare`)과 10분 런 시간:** 기존 `LabRuntime.pausesGameTimer()` 계약(`font`만 정지, `measure`·`compare`는 타이머 유지)을 유지한 결정은 타당하며, 추후 비교판을 10분 이상 열어 튜닝할 필요가 생기면 별도 정책으로 검토한다.
- **건드리지 않은 기존 주석(범위 밖):** `GameManager.ts:115`와 `LabRuntime.ts:32, 123`의 옛 15분 기준 설명은 이번 슬라이스 수정 대상 밖 코드라 유지했다(`code-conventions.md`).

### 미검증 항목 · 잔여 위험 · 롤백 방법

- **미검증 항목:** Cocos Creator 3.8 에디터에서의 `SpCrystalLogic.ts.meta` 자동 생성, `main.scene`·`XPItem.prefab` 무오류 오픈, 인게임 SP 자석 수확·고액 시각 구분·`10:00` 카운트다운·사망/만료 생존 시간 및 실험실 3종 수동 확인은 `user-verification`에서 사용자가 수행한다.
- **잔여 위험:** `player.json`의 `runDurationSec: 600`이 기존 15분 대비 10분으로 줄어 비교판(`?lab=compare&method=ga`)을 10분 넘게 켜 두면 결과 화면으로 전환될 수 있다.
- **롤백 방법:** 피처 브랜치 스쿼시 머지 전이므로 `main`은 무영향이며, 머지 후 되돌릴 때는 해당 스쿼시 커밋 1건을 `git revert`한다(`main.scene`·프리팹 무변경이라 에셋 충돌 없음).

---

## 재리뷰 (2차, `249a668`)

- **검토 범위:** `21c67c2..249a668` (누적 `c7bb28a..249a668`), 수정 파일 8개 전체 및 `.meta` 변경 0건 재확인.
- **1차 지적 해소 결과:** Important 1건(실험실 타이머 정지 범위·URL 파라미터 일치) 및 Minor 4건(`SP_CRYSTAL_VISUALS` 분리, `pivot-roadmap.md` 반전 날짜 `2026-12-18` 통일, `SpCrystalLogic` 흐름·설계 이유 주석 보강, `_removeActive` 주석 및 테스트 제목 정합) 모두 해소 확인.
- **신규 이슈:** 없음.
- **종합 판정:** `Ready to merge: Yes` (`pnpm wf verify` 최신 커밋 `249a668` 기준 Biome · TypeScript `full` · Vitest 55파일 2,030/2,030 통과, 실패 0, 스킵 1).

---

## 재리뷰 (3차 — 리워크 용어·문구 정비, `d5475ae`)

- **검토 범위:** 리워크 `ad302f3..d5475ae` (12개 파일) 및 누적 `c7bb28a..d5475ae` (16개 파일), `.meta` 커밋 변경 0건 (`SpCrystalLogic.ts.meta` 미커밋 유지 확인).
- **강점:** `player.json` → `GameTypes.ts` → `GameManager.ts` → `P2cSpCrystalTimer.test.ts` 전 경로의 `roundDurationSec` 정합성, `런타임`·`밸런스` 오치환 0건 및 조사 일관성, `비유한`·`나이` 문구의 명확한 정비(`0 이하·NaN·Infinity`, `경과 시간(ageSec)`), 정본 `pivot-roadmap.md` 규칙 준수 확인.
- **이슈 및 조치:**
  1. **[Important · 수정됨]** `docs/qa/p2c-sp-crystal-timer-test.md:38-42, 69-70` — 에디터 연결 체크리스트 표(`⬜`)와 1절 수동 체크박스(`[x]`)의 불일치 및 리워크에서 `roundDurationSec` 키가 변경된 3절 타이머·생존 시간 항목 선체크 문제. 표 38~42행을 `✅ (1차 확인)`으로 일치시키고, 키 변경으로 재확인이 필요한 69~70행은 `[ ]`로 되돌려 재확인 표시를 남겼다.
  2. **[Minor · 수정됨]** `tests/logic/P2bCardLevelupCut.test.ts:247` — 신규 주석의 잔여 `HUD 런 누적 SP`를 `HUD 라운드 누적 SP`로 통일했다.
- **최종 확인 (`016e356`):** 지적 2건 해소 및 신규 이슈 없음 확인. **종합 판정: `Ready to merge: Yes`**.

---

## 재리뷰 (4차 — SP 결정 시각 단일화·축소 통일, `f1611b8`)

- **검토 범위:** 2차 리워크 `7b991ee..f1611b8` (5개 파일: `SpCrystalLogic.ts` · `XPItemController.ts` · `P2cSpCrystalTimer.test.ts` · 계획 문서 · QA 체크리스트) 및 누적 `c7bb28a..f1611b8` (16개 파일), 연관 프리팹 2종(`XPItem.prefab` · `EnemyBullet.prefab`) 및 정본 2종 교차 확인. `.meta` 커밋 변경 0건 (`SpCrystalLogic.ts.meta` 미추적 유지 확인).
- **강점:** `SP_CRYSTAL_VISUAL_SCALE = 0.6`으로 전 티어 크기를 12×12px로 통일하고 `resolveSpCrystalVisual(value)`를 누적 SP 단일 기준(`>= 60` 골드 / `>= 200` 마젠타)으로 정리하며 `XPItemController._mergedCount`와 잔여 문구(`mergedCount`·`1.35`·`1.75`·`병합 횟수`)를 전역에서 0건으로 제거했다. `SpCrystalLogic.ts:138-139` 대기 경계 주석이 프레임률별 이동 거리 차이의 인과를 명확히 설명하고, 단위 테스트가 티어 경계(`0`·`59`·`60`·`199`·`200`)와 동결 상수 재사용·비정상 입력 폴백을 모두 검증하며, QA 체크리스트의 시각 규격 수동 항목이 재확인 대기(`[ ]`)로 동기화됐다.
- **이슈:** Critical · Important · Minor 모두 이슈 없음.
- **종합 판정:** `Ready to merge: Yes` (`pnpm wf start-verification` 기준 Biome · TypeScript `full` · Vitest 55파일 2,030/2,030 통과, 실패 0, 스킵 1).
