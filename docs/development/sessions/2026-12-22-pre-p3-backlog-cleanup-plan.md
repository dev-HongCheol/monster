# P-3 착수 전 백로그 일괄 정비 및 활성 대기열 갱신 계획

> 중앙 고정 피벗(`P-2c`) 이후에도 보관 백로그에 남아 있는 v0.1 전제 문구·경로를 현행화하고, `P-3a` 착수 전에 정리할 코드 구조 항목 3건(`F153`·`F174`·`F155`)을 활성 대기열에 승격한다.

- **작성일:** 2026-12-22
- **브랜치:** `feat/pre-p3-backlog-cleanup`
- **상태:** 계획 검토 중 (`planning`)
- **정본:** 없음 — 활성 대기열(`next-up.md`)과 보관 백로그 3종(`backlog.md`·`backlog-implement.md`·`backlog-docs.md`)만 갱신하며 정본 명세는 변경하지 않는다
- **코드 리뷰어:** 미확정 (`gemini` 권장 — 문서 전용 소규모 슬라이스, `gpt` 선택 가능)

---

## 1. 배경과 목표

### 1-1. 문제 정의

`P-2a`~`P-2c` 절단과 `F172a`·`F172b` 폴더 세분화를 거친 뒤 `P-3a`(세이브·성장·도감·보스·유물 순수 코어) 착수 시점에 도달했다. 그러나 실제 코드베이스와 보관 백로그 3종을 대조한 결과 두 가지 불일치가 남아 있다.

1. **P-3 전 정리 대상의 미노출:** `P-3a`~`P-3e`에서 크게 수정할 게임 핵심 파일(`SpellCaster`·`DataManager`·`HudController`)에 실험실 결합(`F153`)과 구 XP·카드 명칭(`F174`), 주석 속 계획 문서 참조(`F155`)가 남아 있으나, 이 세 항목이 보관 백로그(`backlog-implement.md`)에 묻혀 있어 활성 대기열([`next-up.md`](../next-up.md))의 실행 순서에 반영되어 있지 않다.
2. **보관 백로그 내 v0.1 구버전 전제 잔존:** 플레이어 이동 회피·레벨업·패시브·15분 타이머·`setOnLevelUp`·`currentXp`·`F172a`/`F126` 이전 구 파일 경로 등 이미 사라지거나 바뀐 전제가 보관 백로그 설명에 그대로 남아 있어, 다음 슬라이스 계획을 세울 때 현재 코드와 어긋나는 오독을 일으킨다.

*(확인 사항: 사용자 결정으로 폐기 예정이던 `F164`는 이전 `feat/v01-design-archive-map` 슬라이스에서 이미 폐기되어 [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 기록되었고, 현재 [`backlog-implement.md`](../backlog-implement.md) 본문에 존재하지 않음을 확인했다.)*

### 1-2. 성공 기준

1. [`next-up.md`](../next-up.md) `§1`에 `F153 → F174 → F155 → F130 → P-3a → P-3-gate` 6개 순서가 반영된다.
2. [`next-up.md`](../next-up.md) 원시 UTF-8 크기가 상한 `2,048B` 이하(목표 `~1,800B` 이내, `§0` 1행 추가 여유 확보)이고 `§1`이 7행 이하이며, `§0↔§1` 및 `Hot↔Cold` ID 중복이 0건이다.
3. [`backlog-implement.md`](../backlog-implement.md)에서 승격한 `F153`·`F174`·`F155` 행을 제거하고, 기존 상세 맥락과 이번 실측 결과를 본 계획 문서 §5에 보존해 앵커 링크로 연결한다.
4. [`backlog.md`](../backlog.md)·[`backlog-implement.md`](../backlog-implement.md)·[`backlog-docs.md`](../backlog-docs.md)에서 실물 코드와 어긋난 v0.1 구버전 전제 문구·경로·줄 번호만 정확히 현행화한다.
5. `pnpm wf check-links`, `BacklogTwoTier.test.ts`, `DocsReferences.test.ts`, `EolPolicy.test.ts`를 포함한 전체 통합 검증이 통과한다.

### 1-3. 범위 밖 (비목표)

- 게임 코드(`.ts`)·데이터(`.json`)·씬(`.scene`)·프리팹(`.prefab`)·에셋(`.meta`) 수정은 하지 않는다(`F153`·`F174`·`F155` 실제 코드 정리는 각 후속 슬라이스에서 수행한다).
- `enemies.json`의 `xpDrop` 필드나 `GameManager.ts`·`LabRuntime.ts` 코드 주석 안의 `"15분"` 문자열처럼 실제 코드·데이터에 아직 남아 있는 이름은 코드 수정 없이 백로그에서 임의로 앞서 바꾸지 않는다(`D2`의 `xpDrop: 0` 유지).
- 정본(`docs/development/spec/`·`docs/planning/`) 내용 변경은 하지 않는다.
- 과거 세션·QA 시점 기록 문서는 고치지 않는다([`docs-references.md`](../spec/docs-references.md) §9).

---

## 2. 대안 비교와 설계 점검

### 2-1. 대안 비교

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **A. `next-up.md` 최소 수정** | `F153`·`F174`·`F155` 승격과 `backlog-implement.md` 중복 제거만 수행 | 변경량은 최소이나, 보관 백로그 3종에 남은 v0.1 전제(레벨·패시브·15분·삭제된 함수·구 경로)를 다시 따로 열어 정리해야 함 | 미채택 |
| **B. 대기열 승격 + 백로그 v0.1 문구 현행화 (권장)** | `next-up.md` 6개 순서 반영, `F153`·`F174`·`F155` 승격·상세 보존, 보관 백로그 3종 중 실측 확인된 구버전 전제·경로만 정밀 갱신 | 문서 5개 단일 PR(문서 전용, `game/**` 미변경)로 P-3 착수 전 백로그 기준선을 한 번에 정리 가능 | **채택** |
| **C. 코드 정리(`F153` 등)까지 합산** | 백로그 정비와 실험실 코드 분리·개명 작업을 한 PR에 포함 | 파일 수·관심사가 크게 늘고 씬/`.meta` 인게임 검증이 섞여 작은 PR 원칙 위반 | 미채택 |

### 2-2. 실물 코드 대조 근거

계획 수립 과정에서 실제 저장소 파일과 대조해 확인한 사실은 아래와 같다.

- **`F153` 현황:** `F172a`에서 실험실 파일은 이미 `game/assets/scripts/components/lab/`(7개)·`logic/lab/`(5개)로 분리되었으나 `systems/LabRuntime.ts`는 `systems/`에 남아 있으며, 비실험실 본편 파일 **8개**(`SpellCaster.ts` 28곳, `HudController.ts` 13곳, `DataManager.ts` 11곳, `EnemySpawner.ts` 4곳, `EnemyController.ts`·`SpawnGeometry.ts`·`GameManager.ts`·`WaveManager.ts` 각 1곳)가 실험실 모듈을 직접 참조 중이다.
- **`F155` 현황:** 과거 기록에 있던 `ObstacleLogic.ts`·`MapManager.ts`는 `P-2a`에서 삭제되었고 `EnemyController.ts`에서도 계획 참조가 사라졌다. 현재 `game/assets/scripts/**/*.ts`에서 `plan.md`·`계획 ` 참조는 **15개 파일 23곳**(실험실 9개 파일 17곳 + 게임 본편 6개 파일 6곳)으로 줄었다.
- **`F174` 현황:** `components/combat/XPItemController.ts`, `systems/ExperienceManager.ts`, `systems/DeckManager.ts` 및 `XPItem.prefab`이 구 명칭으로 유지 중이다.
- **기타 구버전 전제 실측:**
  - `F152`: `game/assets/resources/data/player.json`의 `roundDurationSec`은 `600`(10분)이며, `GameManager.ts`의 `pausesGameTimer()` 호출은 `120`줄이다(구 `108`줄·15분).
  - `F45`: `GameManager._onDataReady()`(`GameManager.ts:149-176`)에서 `setOnLevelUp`은 `P-2b`로 삭제되었고 현재는 `playerData`·`ExperienceManager`·`WaveManager` 검증 뒤 `_started`·`startWave()`를 묶어 실행한다.
  - `F25`: `HudController.ts:150`은 구 `currentXp` 대신 `ExperienceManager.instance.collectedAmount`(누적 SP)를 `formatNumber`에 전달한다.
  - `F5`: `Projectile.ts`는 `components/spell/Projectile.ts`로 이동했고, `takeDamage → unregisterEnemy` 주석은 `110`줄에 있다(구 `70`줄).
  - `F146`·`F154`: `F172a` 이후 경로가 각각 `logic/spell/SpellVisual.ts`, `logic/lab/VfxRecipeLogic.ts`로 이동했다.
  - `F82`: `F126` 이후 `LinkCheck.ts`는 `.claude/lib/link-check.mjs`로 이관·삭제되었고 `DocFs.ts`는 `tests/docs/helpers/DocFs.ts`로 이동했다. 다만 `findMismatchedLinkLabels`의 `blankFences`·`EXTERNAL` 미적용(①), `DocLinks.test.ts:312`의 `findBrokenLinks(docs, tracked)` 문자열 단언(②), `EMPHASIS` 상수 잔존(③)은 모두 여전히 유효하다.

### 2-3. 경계 조건과 불변식 확인

- **`next-up.md` 크기·행 수 상한 (`BacklogTwoTier.test.ts`):** 원시 UTF-8 `2,048B` 이하, `§1` 7행 이하, 모든 행 유효 ID 존재, `§0` 플레이스홀더 행 유지. 아래 3-1 초안은 LF 기준 **1,762B**(상한 대비 286B 여유)로 측정했다.
- **단일 위치 원칙:** `F153`·`F174`·`F155`를 `next-up.md §1`에 추가함과 동시에 `backlog-implement.md` 표에서 제거해 `Hot↔Cold` 중복 0건을 유지한다.
- **링크·앵커·줄 끝 정책:** `next-up.md`에서 본 계획 문서 §5를 가리키는 앵커 `#5-1-f153`, `#5-2-f174`, `#5-3-f155`가 `.claude/lib/link-check.mjs`의 `slugifyHeading` 출력과 정확히 일치함을 사전 확인했다. 모든 수정 파일은 LF 줄 끝을 유지한다.
- **`backlog.md` 운영 규칙 불변식:** `BacklogTwoTier.test.ts`가 검사하는 `## 사용법 / 운영 규칙` 절은 건드리지 않는다.

---

## 3. 구현 상세 사양

### 3-1. `docs/development/next-up.md` 갱신

> **쉬운 풀이:** 다음 작업 추천 시 가장 먼저 읽는 활성 대기열 최상단에 P-3 전 정리할 코드 구조 작업 3건(`F153`→`F174`→`F155`)을 올리고, 기존 `F130`·`P-3a`·`P-3-gate`를 뒤로 배치해 실행 순서를 바로 알아볼 수 있게 맞춘다.

- `§0`(연속 후속)은 기존 빈 플레이스홀더 행(`| — | — | — | — | — |`)을 유지한다.
- `§1`(지금 추천 작업)을 아래 6행으로 갱신한다(LF 기준 `1,762B`).

```markdown
| 순서 | ID | 상태 | 작업 | 범위 · 선행 |
|---|---|---|---|---|
| 1 | F153 | 열림 | 실험실 코드 분리 | [상세](sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md#5-1-f153) · 본편 8파일 결합 제거 |
| 2 | F174 | 열림 | 구 XP·카드 명칭 정리 | `F153` 후 · [상세](sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md#5-2-f174) (`XPItem`·`Experience`·`Deck`) |
| 3 | F155 | 열림 | 주석 내 계획 참조 제거 | `F153`·`F174` 후 · [상세](sessions/2026-12-22-pre-p3-backlog-cleanup-plan.md#5-3-f155) (15파일 23곳) |
| 4 | F130 | 열림 | 워크플로우 테스트 직접 호출 | `F126` 후속 · [상세](sessions/2026-12-21-wf-cli-cost-trim-plan.md#5-승격-항목-상세-보존-f130) |
| 5 | P-3a | 열림 | 세이브·성장·도감·보스·유물 코어 | 1~3번 후 · `SaveDataV1`·1구역 데이터·통합 테스트 |
| 6 | P-3-gate | 열림 | Fun Gate 임시 오버레이 검증 | `P-3a` 후 · `FunGateOverlay.ts` 1파일로 4신호 판정 |
```

### 3-2. `docs/development/backlog-implement.md` 승격 제거 및 현행화

> **쉬운 풀이:** 활성 대기열로 올린 세 항목을 보관 표에서 빼 중복을 막고, 코드 백로그에 남은 삭제된 함수명·구 타이머 시간·이동 전 파일 경로를 현재 코드에 맞게 바로잡는다.

- **행 제거 (3건):** `F153`·`F155`·`F174` 행을 `F-3. 정리 · 리팩터` 표에서 제거한다(상세 원문은 §5에 보존).
- **문구·경로 현행화 (7건):**
  1. **`F132`:** HUD 모서리 자릿수 상한 예시(`웨이브 99 · 타이머 999:59 · 레벨 999 · HP 9,999`)를 피벗 현재 구조(구간/웨이브 · 타이머 999:59 · 누적 SP 999,999 · HP 9,999)에 맞게 갱신한다.
  2. **`F146`:** `logic/SpellVisual.ts`를 `logic/spell/SpellVisual.ts`로 갱신한다.
  3. **`F25`:** 현재 호출자 설명에서 삭제된 `currentXp`를 `collectedAmount`(누적 SP)로 갱신한다.
  4. **`F152`:** 제목과 본문의 `"15분"`을 `"라운드 제한 시간(기본 10분, player.json roundDurationSec)"`으로, `systems/GameManager.ts:108`을 `systems/GameManager.ts:120`으로 갱신한다.
  5. **`F5`:** `Projectile.ts:70`을 `components/spell/Projectile.ts:110`으로 갱신한다.
  6. **`F45`:** `_onDataReady()` 설명에서 삭제된 `setOnLevelUp`을 제거하고 현재 묶음(`playerData`·`ExperienceManager`·`WaveManager` 검증 → `_started`·`startWave`)으로 갱신한다.
  7. **`F154`:** `logic/VfxRecipeLogic.ts`를 `logic/lab/VfxRecipeLogic.ts`로 갱신한다.

### 3-3. `docs/development/backlog.md` v0.1 전제 문구 현행화

> **쉬운 풀이:** 게임 백로그에서 이동 회피와 레벨·패시브를 전제로 적힌 옛 표현 3곳을 중앙 고정형 피벗 기준에 맞게 고친다.

- **`F144` (출목축비 공격 각 120°):** `"줄이면 플레이어가 피하기 쉬워지므로 위협도 함께 낮아진다"`의 이동 회피 전제 문구를 중앙 고정 전투 기준(근접 공격 판정 범위가 좁아져 시각과 판정이 일치하고 주변 동시 타격·압박 여지가 달라짐)으로 현행화한다.
- **`E1` (보류 — 사망 파티클·사운드·넉백):** `"넉백은 유격(kiting) 밸런스 변수다"`를 중앙 고정 전투에서 근접 적 접근 지연(생존·사거리 유지) 밸런스 변수임을 드러내도록 현행화한다.
- **`F131` (이월 — 일시정지 패널 런 통계·마법별 데미지):** 삭제된 `레벨`·`패시브` 언급을 제거하고 피벗 현재 구조(진행 시간 · 누적 SP · 처치 종류별 · 메모라이즈 마법과 강화 · 마법별 데미지)에 맞춰 현행화한다.

### 3-4. `docs/development/backlog-docs.md` 구 경로 현행화

> **쉬운 풀이:** 문서 검사기 백로그(`F82`)에 남아 있는 이관 전 헬퍼 경로만 현재 파일 위치로 맞춘다.

- **`F82`:** ⑤ 완료 기록과 설명 속 `tests/helpers/DocFs.ts` → `tests/docs/helpers/DocFs.ts`, `LinkCheck.ts` → `.claude/lib/link-check.mjs`(구 `LinkCheck.ts`에서 이관)로 경로를 현행화한다. 남아 있는 구멍 ①~④ 내용은 그대로 유지한다.

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:** 문서 전용 슬라이스(`game/**` 변경 없음, 신규 로직·테스트 불필요)이므로 `pnpm wf skip-qa "활성 대기열·보관 백로그 문서 전용 슬라이스(game/** 변경 없음)"`과 `pnpm wf skip-test "기존 문서 불변식 가드(BacklogTwoTier·DocLinks·DocsReferences·EolPolicy)로 검증, 신규 테스트 불필요"`를 기록한 뒤 `pnpm wf ready-impl`로 진입한다.
2. **`implementation`:** §3-1~§3-4에 따라 문서 4종(`next-up.md`, `backlog-implement.md`, `backlog.md`, `backlog-docs.md`)을 갱신하고 `pnpm wf canon-skip "정본 명세 변경 없음(백로그·대기열 층만 갱신)"`을 기록한다.
3. **`verification`:** `pnpm wf start-verification`으로 전체 검증(`tsc`·`biome`·전체 `vitest`)과 `node .claude/workflow.mjs check-links` 통과를 확인한다. 선택한 독립 코드 리뷰어를 실행해 결과를 `docs/qa/pre-p3-backlog-cleanup-review-issues.md`에 기록하고 `pass review`를 통과시킨 뒤 Draft PR을 생성한다.
4. **`user-verification` · `pr-ready`:** 사용자 확인 및 `PR승인` 뒤 Draft 해제와 스쿼시 머지, `gbrain-sync`, `pr-done`을 완료한다.

---

## 5. 승격 항목 상세 보존 (F153 · F174 · F155)

[`next-up.md`](../next-up.md) `§1` 1~3순위로 승격하며 [`backlog-implement.md`](../backlog-implement.md)에서 제거한 세 항목의 원문 맥락(출처: `9df784f:docs/development/backlog-implement.md`)과 2026-12-22 실측 현황을 아래에 보존한다.

### 5-1. F153

- **항목:** ♻️ 실험실 코드를 게임 코드에서 떼어 내 게임 코드가 실험실을 모르게 한다 (우선: `중`, 출처: 2026-11-05 `F145` 사용자 검증 중 발견)
- **원문 요약:** 이펙트 실험실과 폰트 판정 화면의 코드(`VfxLab`·`VfxCompareBoard`·`FontProbe`·`LabFontLoader`·`LabRuntime`·`FrameStatsLogic`·`MeasureScheduleLogic` 등)가 게임 코드와 같은 폴더에 있고, 게임 코드가 이 코드를 직접 불러온다. 이대로 두면 실험을 하나 더할 때마다 마법·적·HUD 코드에 실험용 갈림길이 늘어난다. 또 게임 코드가 실험실 코드를 직접 불러오는 한 그 코드는 빌드에 늘 함께 들어가므로, `F137`에서 공개 빌드의 실험실 코드를 빼려 해도 뺄 수 없다. 게임 코드는 실험실이 끼어드는 입구 한 곳만 알게 바꾸며 `F137`과 함께 보는 것이 좋다.
- **2026-12-22 실측 갱신:** `F172a`로 실험실 파일은 이미 `components/lab/`(7개)·`logic/lab/`(5개)로 분리되었고 `systems/LabRuntime.ts`만 `systems/`에 남아 있다. 남은 핵심은 게임 본편 **8개 파일**의 직접 참조 분리다 — `SpellCaster.ts`(28곳), `HudController.ts`(13곳), `DataManager.ts`(11곳), `EnemySpawner.ts`(4곳), `EnemyController.ts`·`SpawnGeometry.ts`·`GameManager.ts`·`WaveManager.ts`(각 1곳). 실험실 정리 항목 `F154`·`F157`과 연계 검토한다.

### 5-2. F174

- **항목:** ♻️ 구 XP·카드 명칭 정리 (`XPItem`·`ExperienceManager`·`DeckManager`) (우선: `낮음`, 출처: [`2026-12-20-pivot-boss-design-sync-plan.md`](2026-12-20-pivot-boss-design-sync-plan.md) · [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) §4.2)
- **원문 요약:** 피벗 절단(`P-2b`·`P-2c`)에서 `main.scene`과 `XPItem.prefab`의 기존 직렬화 참조와 GUID를 보호하기 위해 구 명칭(`XPItem.prefab`·`XPItemController`·`ExperienceManager`·`DeckManager`)을 그대로 유지했다. 역할이 SP 결정 수확과 성장 스탯 공급으로 바뀐 만큼 코드 가독성 저하를 줄이려면 실제 클래스·파일 개명이 필요하므로, 씬·프리팹을 함께 여는 후속 슬라이스에서 `.meta`·UUID와 씬 배선을 포함해 일괄 개명을 검토한다.
- **2026-12-22 실측 및 순서 메모:** `F153` 완료 뒤 진행하면 실험실 쪽 참조까지 이중 수정할 위험이 줄어든다. 현재 대상은 `components/combat/XPItemController.ts`, `systems/ExperienceManager.ts`, `systems/DeckManager.ts`, `XPItem.prefab` 및 `main.scene` 배선이다.

### 5-3. F155

- **항목:** ♻️ 코드 주석이 세션 문서(계획)를 가리키는 곳을 걷는다 (우선: `낮음`, 출처: 2026-11-05 `F145` 리워크)
- **원문 요약:** 코드와 JSDoc은 정본 층이라 결정 기록인 세션 문서를 가리키면 안 된다([`docs-references.md`](../spec/docs-references.md) §2). 이런 주석은 그 계획 문서를 열어야 뜻이 통한다. 참조를 지우고 필요한 이유는 주석에 직접 적고, 근거가 정본에 있으면 정본 절을 가리킨다. `F145`가 넣은 참조는 `F145` 리워크에서 정리했다.
- **2026-12-22 실측 갱신:** `P-2a` 절단으로 `ObstacleLogic.ts`·`MapManager.ts`가 삭제되고 `EnemyController.ts` 참조도 사라져, 현재 `game/assets/scripts/**/*.ts` 내 `plan.md`·`계획 ` 참조는 **15개 파일 23곳**으로 축소됐다.
  - 실험실 9개 파일 17곳: `VfxRecipeLogic.ts`(6), `VfxCompareBoard.ts`(2), `VfxLab.ts`(2), `FrameStatsLogic.ts`(2), `LabVfxSink.ts`(1), `StatusVfxOverlay.ts`(1), `VfxFactory.ts`(1), `MeasureScheduleLogic.ts`(1), `NodeFactoryPool.ts`(1)
  - 게임 본편 6개 파일 6곳: `SpellCaster.ts`(1, 측정 로드아웃), `SpatialGrid.ts`(1), `EnemyVisualLogic.ts`(1), `ObjectPoolLogic.ts`(1), `OrbitLogic.ts`(1), `SpellPatternLogic.ts`(1)
  - `F153`·`F174`를 먼저 진행한 뒤 남은 잔여를 정리하면 수정 중복을 피할 수 있다.
