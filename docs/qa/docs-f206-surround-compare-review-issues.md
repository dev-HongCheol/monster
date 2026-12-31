# 독립 코드 리뷰 이슈 — `docs-f206-surround-compare`

- **리뷰 일시:** 2026-12-31
- **브랜치:** `feat/docs-f206-surround-compare`
- **리뷰어:** 기본 Gemini 독립 서브에이전트 (`research`, `Model: "inherit"`, 읽기 전용)
- **검토 커밋 범위:** `6e8b7a6cf3428c17e1c4ab28d185db7757baf19f..1ae3049158f31ef8127cd306aba90a8acbafbe5a`
- **계획 문서:** [`2026-12-31-docs-f206-surround-compare-plan.md`](../development/sessions/2026-12-31-docs-f206-surround-compare-plan.md)
- **종합 판정:** **Ready to merge: Yes** (`Critical` 0건 · `Important` 0건 · `Minor` 5건 보류 · 정책·설계 의견 2건 기록)

---

## 1. 검토 범위와 제외 항목

- **변경 파일 (5개, +2,830 / -4줄):**
  1. [`docs/development/backlog.md`](../development/backlog.md) (+2 / -1)
  2. [`docs/development/next-up.md`](../development/next-up.md) (+1 / -1)
  3. [`docs/development/sessions/2026-12-31-docs-f206-surround-compare-plan.md`](../development/sessions/2026-12-31-docs-f206-surround-compare-plan.md) (+131, 신규)
  4. [`tools/README.md`](../../tools/README.md) (+10 / -2)
  5. `tools/art/surround-compare.html` (+2,686, 신규)
- **교차 대조한 기준 자료:** `code-reviewer.md`, `docs-writing-style.md`, `docs-references.md`, `code-conventions.md`, `ops-skill-routing.md`, `art-asset-spec.md`, 보관 백로그·아카이브 4종, `player.json`, `enemies.json`, `spells.json`, `main.scene`, `MovementLogic.ts`, `tools/blender/camera.json`, `.claude/lib/change-set.mjs`.
- **제외 항목:** `tools/art/surround-compare.html:774-775`의 내장 PNG Base64 data URL 본문 문자열(PNG 매직 헤더 `89 50 4E 47 0D 0A 1A 0A` 및 `160×250` 해상도는 바이트 수준으로 확인함). `pnpm-lock.yaml` 및 바이너리 에셋 변경 없음.
- **`.meta` 확인 결과:** `git diff --name-status -- '*.meta'` 변경 0건(`game/**` 변경 없음).

---

## 2. 강점

1. **선착순 ID 충돌 해소와 3자 문서 동기화:** 먼저 머지된 정본 3종 축소 행(`next-up.md:10`, Draft PR `#189` 대상)을 건드리지 않고 적↔적 분리·돌진 제한 행(`next-up.md:11`)만 `F207`로 재번호해 타 워크트리 충돌 범위를 최소화했다. `backlog.md:73`의 `F143` 승계 표기에 재번호 경위를 병기했고, 활성 대기열과 보관 백로그 3종 전체(107개 ID) 중복 `0`건과 `next-up.md` 용량 `1,969`바이트(`2,048`바이트 상한 이내)를 확인했다.
2. **문서 계층·참조 규칙 준수:** 과거 세션·QA 문서의 `F201b`를 소급 수정하지 않았고, 계획 문서 머리말 `정본: 없음` 줄과 결정·대안의 자기완결성을 갖췄다. `tools/README.md`의 파일 수(`6`)와 절 앵커가 실제 파일과 일치하며, 내장 데이터가 `F201a` 확정 시점 스냅샷임을 밝혀 소유권 중복 오해를 막았다.
3. **실구현 수치 정합성과 오프라인 보안 기본선:** `surround-compare.html`의 플레이어·적 5종·`flame_ring`·접촉 여백(`2px`)·시각 자식 오프셋(`y=+10`) 수치가 실제 게임 데이터와 일치한다. 외부 네트워크·`eval`·스토리지 접근이 없는 완전 오프라인 단일 파일이며, `innerHTML` 2곳(`L2452-2453`)도 내부 시뮬레이션 정수와 고정 리터럴 클래스명만 보간해 XSS 경로가 없다.

---

## 3. 이슈 목록

### Critical
- 이슈 없음.

### Important
- 이슈 없음.

### Minor (모두 보류 — 저영향·프로덕션 및 기본 프리셋 무영향)

| # | 위치 | 문제와 영향 | 처리 |
|---|---|---|---|
| M1 | `tools/art/surround-compare.html:2469-2477` | `syncCircleLabels()`의 `ok` 분기가 실제 `diff - STOP_MARGIN` 대신 `실여백 -2px` 문자열을 고정 출력한다. 기본 프리셋 3종에서는 근사치가 맞으나 반지름 슬라이더를 크게 올리면 실제 여백과 문구가 달라진다. | **보류** — 로컬 비교 도구의 슬라이더 보조 문구 한정이며 프로덕션·기본 프리셋 검증에 영향이 없어 다음 도구 갱신 시 반영한다. |
| M2 | `tools/art/surround-compare.html:1590-1595` | 상단 치수선은 `Math.abs(topGap)`으로 `돌출 3.9`처럼 표시하는 반면 하단 치수선은 `botGap < 0`일 때 `돌출 -6.6`처럼 음수 부호가 붙는다. | **보류** — 단순 표기 일관성 개선으로 다음 도구 갱신 시 `Math.abs(botGap)`으로 통일한다. |
| M3 | `tools/art/surround-compare.html:564-574` | `원 중심 아래(Y)` 툴팁이 Canvas Y-down 부호(`+`가 아래)와 Cocos `player.json` `hurtboxOffsetY` 부호(`-`가 아래) 차이를 명시하지 않아 수동 실험 시 부호 혼동 여지가 있다. | **보류** — 현재 확정값이 `0` 고정이며 다음 도구 갱신 시 툴팁에 반대 부호 안내를 덧붙인다. |
| M4 | `tools/art/surround-compare.html:1249-1252,2266-2269` | 일시정지 상태에서 `flame_ring`을 끄기로 바꾸면 `e.hitFlash`가 초기화되지 않아 재생 전까지 직전 주황색 플래시가 남는다. | **보류** — 일시정지 중 토글 전환에 한정한 시각 잔류로 다음 도구 갱신 시 `e.hitFlash = 0`을 추가한다. |
| M5 | `docs/development/sessions/2026-12-31-docs-f206-surround-compare-plan.md:64,127,130` | 계획 문서 `L64`의 `surround-compare.html` 크기가 `biome` 수정 전 스냅샷(`157,786`바이트)으로 남아 커밋 파일(`157,953`바이트)과 `167`바이트 차이가 나며, 체크리스트 `L127`·`L130`에 굳은 말투(「선언」)가 포함됐다. | **보류** — 계획 작성 시점의 실측치와 짧은 체크리스트 라벨 수준으로 기능·판단에 영향이 없다. |

---

## 4. 정책 · 설계 의견 (기록 전용)

1. **`tools/art/surround-compare.html`의 `innerHTML` 대체 검토:** 현재 `L2452-2453`은 내부 정수만 보간해 안전하지만 `tools/**`가 `CSO_PATHS`에 속하므로, 추후 이 파일을 갱신할 때 `span` 노드 재사용과 `textContent` 갱신으로 전환하면 매 프레임 DOM 재파싱과 정적 보안 점검 오탐 여지를 함께 없앨 수 있다.
2. **`F206` 착수 시 비교판 수명 정책:** `F206`에서 인게임 디버그 판정 원 토글과 임시 플레이스홀더가 구현되면 `surround-compare.html`의 역할이 일부 겹칠 수 있으므로, `F206` 완료 시점에 도구 유지 또는 정리를 함께 결정한다.

---

## 5. 실행 증거 · 잔여 위험 · 롤백 방법

- **자동 검증 증거 (2026-12-31, 커밋 `1ae30491` 대상):**
  - `pnpm wf start-verification`: `biome` 통과(718ms) · `typecheck` 통과(full, 3,705ms) · `vitest` 통과(`80`파일 `2,310`건, 실패 0, 스킵 0, 15,761ms)
  - `node .claude/workflow.mjs check-links`: 깨진 링크 0건(`512`개 문서 검사)
  - `node .claude/workflow.mjs check-docs`: 절차 문서 정합 통과(`phase` 6개 + `README.md`)
  - 활성 대기열 + 보관 백로그 3종 전체 `107`개 항목 중복 ID `0`건, `next-up.md` 용량 `1,969`바이트(`2,048`바이트 이하)
- **미검증 항목:** `tools/art/surround-compare.html`의 브라우저 수동 클릭·렌더 확인은 `user-verification` 단계에서 사용자가 확인한다(`game/**` 변경 없음).
- **잔여 위험:** 병행 중인 Draft PR `#189`(`feat/f201b-ops-art-canon-trim`)가 `pr-ready`에서 `next-up.md` `§0` 1행을 삭제할 때 이 PR의 `§0` 2행 수정과 인접 행 병합 충돌이 1줄 발생할 수 있다. 최종 상태(`§0` 1행 삭제 + `§0` 2행 `F207` 유지)가 명확해 수동 해소가 단순하다.
- **되돌리기(롤백) 방법:** 프로덕션 코드·씬·프리팹·`.meta` 변경이 없으므로, 스쿼시 머지 후 문제가 생기면 단일 머지 커밋을 `git revert <merge-sha>`로 즉시 되돌릴 수 있다.
