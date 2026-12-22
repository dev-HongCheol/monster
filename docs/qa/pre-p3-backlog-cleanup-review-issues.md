# 독립 코드 리뷰 — `pre-p3-backlog-cleanup`

- **리뷰어:** `gemini` (독립 읽기 전용 `research` 서브에이전트, 문서 전용 `inherit`)
- **리뷰 커밋:** `9df784ffdbfc1daa5d6b156fad817f054ece7a0f..a36fc3862fd12b0315bb0f48f2cbc71dd461ed6a`
- **계획 문서:** [`../development/sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md`](../development/sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md)
- **판정:** **Yes (병합 가능)** — Critical·Important 이슈 없음, Minor 4건 보류 기록

---

## 1. 검토 범위

- **변경 파일 (5개, +174 / -17, 문서 전용):**
  - `docs/development/backlog-docs.md`
  - `docs/development/backlog-implement.md`
  - `docs/development/backlog.md`
  - `docs/development/next-up.md`
  - `docs/development/sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md` (신규)
- **제외 항목 및 `.meta` 확인:** `git diff --name-status 9df784f..a36fc38 -- '*.meta'` 결과 변경 0건이며, `game/**`·`pnpm-lock.yaml`·바이너리/에셋 변경도 없다.
- **실측 대조 범위:** `GameManager.ts`, `HudController.ts`, `Projectile.ts`, `ExperienceManager.ts`, `DeckManager.ts`, `SpellCaster.ts`, `DataManager.ts`, `EnemySpawner.ts`, `EnemyController.ts`, `SpawnGeometry.ts`, `WaveManager.ts`, `player.json`, `DocLinks.test.ts`, `.claude/lib/link-check.mjs`, `tests/workflow/BacklogTwoTier.test.ts`, `logic/spell/SpellVisual.ts`, `logic/lab/VfxRecipeLogic.ts`, `logic/ui/ResultStatsLogic.ts`, `components/lab/*`(7개), `logic/lab/*`(5개), `systems/LabRuntime.ts`, `components/combat/XPItemController.ts`, `game/assets/prefabs/XPItem.prefab`, `tests/docs/helpers/DocFs.ts`, `backlog-implement-archive.md`.

## 2. 강점

- **`next-up.md` 예산·구조·단일 위치 원칙 준수:** 원시 UTF-8 크기가 실측 1,762B로 상한(2,048B) 대비 286B 여유가 있으며, `§1` 6행(상한 7행 이하), `§0` 플레이스홀더 유지, 수정 파일 5종 모두 LF 줄 끝, `§0↔§1` 및 `Hot↔Cold` ID 중복 0건이 확인됐다.
- **참조 경로·줄 번호·단언 정확도:**
  - `F152`: `player.json:8`의 `"roundDurationSec": 600`과 `GameManager.ts:120`의 `pausesGameTimer()` 호출이 일치한다.
  - `F45`: `GameManager.ts:149-176` `_onDataReady()`에서 `setOnLevelUp`이 삭제됐고 `playerData`·`ExperienceManager`·`WaveManager` 검증 뒤 `_started`·`startWave()`를 묶어 실행하는 설명이 실제 코드와 일치한다.
  - `F25`: `HudController.ts:150`의 `formatNumber(xp.collectedAmount)` 호출과 일치한다.
  - `F5`: `components/spell/Projectile.ts:110`의 `takeDamage → unregisterEnemy` 주석 위치와 일치한다.
  - `F146`·`F154`: `logic/spell/SpellVisual.ts` 및 `logic/lab/VfxRecipeLogic.ts` 경로가 실제로 존재한다.
  - `F82`: `tests/docs/helpers/DocFs.ts` 실재, `tests/docs/helpers/LinkCheck.ts` 미존재, `.claude/lib/link-check.mjs:3` 순수 규약·`:49` `EMPHASIS` 잔존·`:277` `findMismatchedLinkLabels` 동작, `DocLinks.test.ts:312` 문자열 단언이 사실과 일치한다.
  - `F155`: `game/assets/scripts/**/*.ts` 내 `plan.md`·`계획 ` 참조는 줄 단위 실측으로 15개 파일 23줄(실험실 9파일 17줄 + 본편 6파일 6줄)로 계획 문서 §5-3 분포와 일치한다.
  - `next-up.md` 앵커(`#5-1-f153`, `#5-2-f174`, `#5-3-f155`)가 `.claude/lib/link-check.mjs`의 `slugifyHeading` 출력과 일치한다.
- **범위 절제와 문서 규약 준수:** 정본(`spec/`·`planning/`)과 과거 세션·QA 문서를 건드리지 않았고, `backlog.md`의 `## 사용법 / 운영 규칙` 절을 보존했으며, 신규 계획 문서 머리말에 `- **정본:** 없음 — ...`를 적었다. `F164` 기폐기(`backlog-implement-archive.md:64`)도 정확히 확인했다. `docs-writing-style.md`와 `docs-references.md` §12 위반도 없다.

## 3. 이슈

### Critical
이슈 없음.

### Important
이슈 없음.

### Minor (기본 보류)

1. **`docs/development/backlog.md:96` (`F131`) — 출처 열 구 경로 및 보유 마법 소유처 표현 미세 불일치**
   - **문제:** 출처 열에 `logic/ResultStatsLogic.ts`가 남아 있으나 실제 경로는 `game/assets/scripts/logic/ui/ResultStatsLogic.ts`다. 또한 본문의 `` `DeckManager`의 마법 `` 표현은 실제 `SpellCaster.instance`의 보유 마법 목록(`loadout.spells`, `GameManager.ts:366`)과 `DeckManager`의 강화 스냅샷 조립(`DeckManager.ts:30`) 역할을 단순화한 것이다.
   - **이유와 영향:** 후속 작업자가 구 경로를 찾거나 소유처를 다소 혼동할 수 있다.
   - **처리:** 오작동 위험이 없는 Minor 제안이므로 이번 PR에서는 보류하고 `F131` 착수 시 함께 정비한다.

2. **`docs/development/sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md:54`, `:141` (`F153` 실측 수치) — 본편 8개 파일 참조 건수 집계 기준 혼재**
   - **문제:** 비실험실 본편 8개 파일 목록은 정확하나, 괄호 안 건수의 기준(import·주석 포함/제외 줄 수)이 파일마다 섞여 있다. 리뷰어 실측 줄 수는 `SpellCaster.ts` 38(주석 제외 33), `HudController.ts` 13(7), `DataManager.ts` 16(14), `EnemySpawner.ts` 10(8), `EnemyController.ts` 5(4), `SpawnGeometry.ts` 1(0, 주석만), `GameManager.ts` 4(import 1 + 호출 3), `WaveManager.ts` 2(import 1 + 호출 1)다.
   - **이유와 영향:** 후속 `F153` 계획 시 `GameManager.ts`·`WaveManager.ts` 호출부를 과소 추정하거나 `SpawnGeometry.ts:177`을 코드 결합 파일로 오독할 여지가 있다.
   - **처리:** 기본 보류한다. `F153` 착수 시점에 재측정하고 `SpawnGeometry.ts`는 주석 정리 슬라이스와 분리해 다룬다.

3. **`docs/development/sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md:139-141` (`F153` 원문 요약) — 직접 컴포넌트 부착 맥락 축약**
   - **문제:** 기존 `backlog-implement.md` 행에 있던 `SpellCaster`의 `VfxLab`/`FontProbe` 직접 컴포넌트 부착 설명(`SpellCaster.ts:223`·`:225`)과 `scripts/lab/` 집약 방향이 요약에서 줄어들었다.
   - **이유와 영향:** `F153`을 처음 집는 작업자가 컴포넌트 부착 진입점 분리도 핵심임을 즉시 보기 다소 약하다.
   - **처리:** 기본 보류한다. 원본 설명은 커밋 `9df784f:docs/development/backlog-implement.md`에 보존돼 있으며, `F153` 계획 수립 시 실물 코드 기준으로 재확인한다.

4. **`docs/development/sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md:152` (`F155` 실측 단위 표기)**
   - **문제:** 같은 줄에 `계획 `과 `plan.md`가 함께 있는 경우 정규식 토큰 매치 수는 35회, 해당 줄 수는 23줄이다.
   - **이유와 영향:** 후속 `F155` 작업 시 검색 도구별 카운트 차이로 약간의 착오 여지가 있다.
   - **처리:** 기본 보류한다. 실제 `F155` 작업 시 줄 수(23줄) 기준으로 확인한다.

## 4. 정책 · 설계 의견 (기록 전용)

- `GameManager.ts:119` 주석에 남아 있는 `"15분"` 문자열을 코드 수정 없이 백로그에서만 앞서 바꾸지 않기로 한 계획 문서 §1-3 판단은 적절하다. 후속 `F152`·`F155` 작업에서 코드 주석을 `roundDurationSec`(기본 10분)과 맞추면 자연스럽다.
- `F153` 대상 8파일 중 `SpawnGeometry.ts:177`은 코드 참조가 없는 주석 언급뿐이므로, 실제 `F153` 리팩터링에서는 제외하고 주석 정리 슬라이스(`F155`·`F157`)와 연계해 다루는 편이 깔끔하다.

## 5. 종합 판정

- **병합 가능 여부 (Ready to merge):** **Yes**
- **실행·검사 증거:**
  - `biome`: 통과 (641ms)
  - `typecheck`: 통과 · 범위 `full` (3,391ms)
  - `vitest`: 통과 · 파일 60개 · 2,137/2,137 통과 · 실패 0 · 스킵 0 (23,480ms)
  - `check-links`: 깨진 링크 없음 (문서 392개 검사)
  - `next-up.md`: UTF-8 1,762B (상한 2,048B), LF 유지, `Hot↔Cold` 중복 0건
- **미검증 항목·잔여 위험·되돌리기:** 게임 코드·씬·프리팹·에셋 변경이 없는 문서 전용 슬라이스라 인게임 검증은 해당 없다. 잔여 위험은 위 Minor 4건 수준이며, 되돌리기가 필요하면 PR 머지 커밋을 `git revert`하면 된다.
