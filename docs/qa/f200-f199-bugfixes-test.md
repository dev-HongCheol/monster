# F200·F199 버그 일괄 수정 및 F118 폐기 QA 체크리스트

- **대상 브랜치:** `feat/f200-f199-bugfixes`
- **슬라이스:** `F200`(구 `F198`, 적 추격 오버슈트 떨림 수정) · `F199`(결과 화면 `Widget` 영역 불일치 수정) · `F118`(폐기 정리)
- **계획 문서:** [`2026-12-30-f200-f199-bugfixes-plan.md`](../development/sessions/2026-12-30-f200-f199-bugfixes-plan.md)
- **신규 에셋 / `.meta` 생성:** 없음

---

## Impact Map

| 영역 | 변경 파일 | 확인 범위 |
|---|---|---|
| 적 이동 순수 로직 | [`MovementLogic.ts`](../../game/assets/scripts/logic/enemy/MovementLogic.ts) | `stepToward(current, target, maxStep)` 추가 (정상 이동·오버슈트 정확 착지·비유한/0 이하 가드) |
| 적 컴포넌트 | [`EnemyController.ts`](../../game/assets/scripts/components/enemy/EnemyController.ts) | `_followPlayer`가 `stepToward`에 위임하고 미변동 프레임의 `setPosition` 호출을 건너뜀 |
| 결과 화면 씬 | [`result.scene`](../../game/assets/scenes/result.scene) | `StatsScroll` `cc.Widget` 수평 중앙 고정 폭(`720px`) 전환 및 `view`에 4방향 `cc.Widget` 추가(`__id__: 89`) |
| 대기열 문서 | [`next-up.md`](../development/next-up.md) | `F118` 폐기 삭제 및 `F198` → `F200` 재번호·진행 상태 갱신 |
| 테스트 (기존 소유 파일) | [`EnemyMovement.test.ts`](../../tests/game/enemy/EnemyMovement.test.ts) | `stepToward` 단위·경계·`dalgyal`·`jangsanbeom` 다중 프레임 비진동 검증 |
| | [`ResultStats.test.ts`](../../tests/game/ui/ResultStats.test.ts) | `result.scene` `StatsScroll`·`view` `cc.Widget` 레이아웃 계약 회귀 테스트 |

---

## 씬/프리팹 변경 사항

신규 노드와 프리팹 추가·삭제는 없다. [`result.scene`](../../game/assets/scenes/result.scene)의 `Canvas/StatsScroll`과 자식 `view`의 `cc.Widget` 직렬화 설정만 수정한다.

| 파일 | 노드 경로 | 컴포넌트 | 변경 내용 |
|---|---|---|---|
| `game/assets/scenes/result.scene` | `Canvas/StatsScroll` (`__id__: 8`) | `cc.Widget` (`__id__: 44`) | `_alignFlags`: `45` → `21` (`TOP \| BOT \| CENTER`), `_left`: `280` → `0`, `_right`: `280` → `0`, `_originalWidth`: `240` → `720` (`_top: 110`, `_bottom: 90`, `_horizontalCenter: 0`, `_alignMode: 2` 유지) |
| `game/assets/scenes/result.scene` | `Canvas/StatsScroll/view` (`__id__: 19`) | 신규 `cc.Widget` (`__id__: 89`) | `_components` 끝에 `__id__: 89` 추가. `_alignFlags: 45` (`TOP \| BOT \| LEFT \| RIGHT`), `_top/_bottom/_left/_right/_horizontalCenter/_verticalCenter: 0`, `_isAbs*: true`, `_originalWidth: 720`, `_originalHeight: 520`, `_alignMode: 2` (`ON_WINDOW_RESIZE`), `_target: null` |

Position, Content Size(`StatsScroll` `720×520`, `view` `720×520`), `scrollBar`(`__id__: 9`), `StatsContent`(`width: 700`), `WaveLabel`, `RetryButton`, `MenuButton`, `Camera`, 유휴 `SpellRow`(`__id__: 71`)는 변경하지 않는다.

---

## 에디터 연결 체크리스트

신규 `@property` 추가나 필드명 변경은 없다. Cocos Creator 3.8 에디터에서 `result.scene`을 열었을 때 아래 배선이 의도대로 유지·적용되는지 확인한다.

- `Canvas/StatsScroll` → `cc.Widget`: ✅ Align Top `110`, Bottom `90`, Horizontal Center `0` (Left/Right 해제), Align Mode `ON_WINDOW_RESIZE`, UITransform 폭 `720` 유지
- `Canvas/StatsScroll/view` → `cc.Widget`: ✅ 신규 부착, Align Top/Bottom/Left/Right 모두 `0`, Align Mode `ON_WINDOW_RESIZE`, Target 없음(직계 부모 `StatsScroll`)
- `Canvas/StatsScroll` → `cc.ScrollView`: ✅ 기존 `_content`(`StatsContent`)·`_verticalScrollBar`(`scrollBar`) 참조 유지

---

## 1. 자동 검증

**통과 근거:** 2026-12-30 · 피처 `EnemyMovement.test.ts` 36/36 · `ResultStats.test.ts` 18/18 · 전체 2291/2291 통과 (80개 파일, 실패 0, 스킵 0 · `biome` 통과 · `typecheck` full 통과 · `check-links` 498개 문서 0건 · `check-meta` 누락 없음 · `check-docs` 정합).

- [x] `pnpm exec biome check` — 통과 (`745ms`)
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과 (`4,766ms`)
- [x] `pnpm exec vitest run` — 파일 80개 · 2,291/2,291 통과 (실패 0, 스킵 0, `14,906ms`)
- [x] `node .claude/workflow.mjs check-links` — 문서 498개 깨진 링크 0건
- [x] `node .claude/workflow.mjs check-meta` — 에셋 `.meta` 누락 없음
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합

---

## 수동 테스트 체크리스트

코드 단위 테스트로 확인할 수 없는 Cocos 런타임 시각 동작·리사이즈 반응만 점검한다.

- [x] **`F200` 빠른 `chase` 적 중심 떨림 해소:** `main.scene` 플레이 중 `dalgyal`(속도 `280`)이나 `jangsanbeom`(속도 `175`)이 플레이어 `(0, 0)`에 겹쳤을 때 플레이어 중심을 지나치며 좌우·상하로 떨리지 않고 중심 좌표에 멈춰 선다.
- [x] **`F199` 결과 화면 `16:10` 비율(`1152×720`) 정렬:** `result.scene`을 `16:10` 창 비율로 열었을 때 어두운 배경 패널, `view` 마스크, 우측 `scrollBar`, 본문 텍스트(`700px`)가 폭 `720px` 중앙에 한 몸으로 정렬되고 글자나 스크롤바가 서로 겹치거나 패널 밖으로 삐져나가지 않는다.
- [x] **`F199` 결과 화면 `16:9` 비율(`1280×720`) 유지:** 기존 `16:9` 화면과 동일하게 배경·마스크·스크롤바·본문 위치가 어긋나지 않는다.
- [x] **`F199` 결과 화면 `21:9` 비율(`1680×720`) 정렬:** `21:9` 와이드 비율에서도 배경 패널과 `scrollBar`가 양옆으로 벌어지지 않고 폭 `720px` 중앙 본문과 밀착한 채 표시된다.
- [x] **창 리사이즈 및 스크롤 동작:** 결과 화면을 연 채 브라우저 창 비율을 바꾼 뒤에도 마우스 휠·드래그 스크롤이 정상 작동하고 `cc.Widget` 관련 콘솔 경고가 출력되지 않는다.
