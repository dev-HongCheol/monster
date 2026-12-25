# `P-` 접두사 제거 및 피벗 로드맵·대기열 `F` 번호 체계 통일 계획

- **작성일:** 2026-12-25
- **브랜치:** `feat/remove-p-prefix-roadmap-sync`
- **상태:** 완료 (PR #165, 2026-12-25)
- **리뷰어:** `gpt` (`medium` — 문서 전용 소규모 변경, `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) · [`magic-system-mage.md`](../../planning/magic-system-mage.md) · [`enemy-system.md`](../../planning/enemy-system.md) · [`roadmap.md`](../../planning/roadmap.md) · [`code-conventions.md`](../spec/code-conventions.md) — 피벗 실행 계획과 관련 정본에서 `P-` 접두사를 제거하고 미착수 MVP 작업을 `F185`~`F191` 단일 번호 체계로 통일한다

---

## 1. 문제와 배경

중앙 고정형 마법 디펜스 및 증분형 파밍 피벗의 토대 정비와 구 시스템 절단 단계(기존 `P-1`·`P-2`)가 완료되었고, 이제부터는 본게임 MVP 설계와 구현이 이어진다. 그러나 현행 로드맵([`pivot-roadmap.md`](../../planning/pivot-roadmap.md)), 활성 대기열([`next-up.md`](../next-up.md)), 구 기획 정본 3종의 전환 배너, 보관 백로그 2종, 코드 규약 문서에 피벗 임시 접두사(`P-1`~`P-3`, `P-3a`~`P-3e`, `P-3-gate`)가 50건 남아 있어 기존 백로그의 `F` 번호 체계와 이원화되어 있다.

또한 코어 코드와 1구역 데이터를 구현하기 전에 마법 1~4서클 16종 구성과 잔가지 3갈래, 성장 및 SP 경제 공식, 1구역 트랙과 이무기 보스 상세 사양, 유물(`여의주`) 효과와 보스 드랍 테이블을 먼저 확정하는 **MVP 코어 게임플레이 상세 설계** 슬라이스가 로드맵과 활성 대기열에 빠져 있다.

이 슬라이스에서는 문서 전용 변경으로 현행 정본과 백로그에서 `P-` 접두사를 모두 제거해 `F185`~`F191` 단일 체계로 통일하고, 다음 착수 1순위로 MVP 코어 게임플레이 상세 설계(`F185`)를 배치한다.

## 2. 성공 기준과 범위 밖

### 성공 기준
1. Git으로 추적되는 현행 정본·백로그·규약 문서 8개에서 피벗 작업 ID 용도의 `P-[0-9]...` 표기가 **0건**이 된다(단, [`backlog.md`](../backlog.md)의 `F115` 출처에 적힌 블렌더 문서 리뷰 우선순위 `P-1`은 피벗 접두사가 아니므로 유지한다).
2. 미착수 MVP 작업 7건이 `origin/main` 기준 충돌 없는 `F185`~`F191` 단일 번호로 [`pivot-roadmap.md`](../../planning/pivot-roadmap.md), [`next-up.md`](../next-up.md), [`backlog.md`](../backlog.md)에 일관되게 등재된다.
3. [`next-up.md`](../next-up.md)의 원시 UTF-8 크기가 2,048바이트 이하, `§1` 행 수가 7행 이하, `next-up.md`와 보관 백로그 3종 사이의 ID 중복이 0건으로 유지된다(`BacklogTwoTier.test.ts` 통과).
4. 정본 머리말 형식(`CanonDoc.test.ts`), 링크·앵커 정합성(`wf check-links`·`DocLinks.test.ts`), 문서 참조 규칙(`DocsReferences.test.ts`·`DocsHygiene.test.ts`), 문서 검사(`wf check-docs`)와 전체 검증(`wf verify`)이 모두 통과한다.

### 범위 밖 (비목표)
- **MVP 코어 게임플레이 상세 설계 본문 작성:** 마법 16종·성장 공식·이무기 보스·유물 상세 설계는 이 슬라이스 완료 직후 후속 슬라이스 `F185`(`feat/f185-mvp-core-gameplay-design`)에서 다룬다.
- **코드 주석 2줄 수정:** [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts#L15)의 `P-3a` 주석과 [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts#L355)의 `P-3d` 주석은 `game/**` 변경에 해당해 인게임 QA 절차를 유발하므로 이번 문서 전용 PR에 섞지 않고 바로 다음 코어 구현 슬라이스(`F186`)에서 함께 정리한다.
- **과거 시점 기록·테스트 예시·미추적 폴더 수정:** [`docs-references.md`](../spec/docs-references.md#9-과거-결정-기록은-고치지-않는다--예외-둘) §9와 [`backlog.md`](../backlog.md#사용법--운영-규칙) 영구 ID 규칙에 따라 `docs/development/sessions/`의 기존 기록, `docs/qa/`, `backlog-archive.md`, `backlog-implement-archive.md`, `tests/workflow/BacklogTwoTier.test.ts`의 파서 단위 테스트 예시 문자열, Git 미추적 로컬 메모 폴더 `docs/temp/`는 건드리지 않는다.

## 3. 대안 비교 및 결정

### 결정 1: `P-` 제거 범위와 번호 체계 통일
- **대안 1 (미구현 — `P-` 유지):** 피벗 단계와 일반 `F` 번호가 계속 혼재해 브랜치 이름과 대기열 ID 체계가 이원화된다.
- **대안 2 (브랜치 슬러그에서만 `P-` 제거):** 로드맵과 `next-up.md`에 여전히 `P-3a`~`P-3e`가 남아 문서와 브랜치 이름이 어긋난다.
- **채택안 (현행 문서 전체에서 `P-` 제거 후 `F185`~`F191` 단일 체계 통일):** 토대·절단 완료 단계는 정본에서 현재 상태 서술로 단순화하고, 남은 미착수 MVP 작업을 `F185`~`F191`로 통일해 로드맵·백로그·브랜치 슬러그의 명칭을 하나로 맞춘다.

### 결정 2: `F185`~`F191`의 활성 대기열(`next-up.md`)과 보관 백로그(`backlog.md`) 배치
- **대안 1 (`pivot-roadmap.md`에만 `F188`~`F191` 기재):** [`backlog.md`](../backlog.md#사용법--운영-규칙)의 신규 `F` 번호 발급 검사는 `next-up.md`와 보관 백로그 3종만 조회한다. `F188`~`F191`이 네 파일 어디에도 없으면 추후 다른 슬라이스에서 `F188`을 중복 발급할 위험이 생긴다.
- **대안 2 (`next-up.md` `§1`에 `F185`~`F191` 7행 모두 배치):** 7행 상한을 가득 채워 긴급 버그나 차단 작업이 생길 때마다 기존 행을 강등해야 하고, 원시 UTF-8 2,048바이트 상한 여유가 줄어든다.
- **채택안 (`next-up.md` `§1` 3행 + `backlog.md` 신규 절 4행 분산 배치):** 바로 착수할 직렬 구간 `F185`~`F187` 3행은 [`next-up.md`](../next-up.md) `§1`에 두고, Fun Gate 통과 뒤 착수하는 `F188`~`F191` 4행은 [`backlog.md`](../backlog.md)의 신규 `## M. MVP 실행 (Fun Gate 이후)` 절에 등재한다. 이렇게 하면 단일 위치 원칙과 2,048바이트·7행 상한을 모두 지키면서도 네 백로그 파일의 번호 충돌 검사에서 `F185`~`F191` 전부가 추적된다.

### 결정 3: `F` 번호 확정 및 사전 검증 결과
- 2026-12-25 `git fetch origin` 기준 `main`과 `origin/main`은 완전히 동기화(`0 0`)되어 있다.
- `origin/main` 기준 `next-up.md`·보관 백로그 3종·아카이브 2종 전체의 최대 `F` 번호는 `F184`이며, 열린 표의 ID 중복은 0건임을 확인했다.
- 따라서 `F185`~`F191` 7개 번호는 충돌 없이 할당할 수 있다.

| 구 표기 | 새 ID | 배치 파일 | 작업 요약 | 선행 |
|---|---|---|---|---|
| *(신규)* | `F185` | `next-up.md` `§1` | MVP 코어 게임플레이 상세 설계 (마법 16종·잔가지, 성장/SP 경제 공식, 1구역/이무기 보스, 유물/보상) | — |
| `P-3a` | `F186` | `next-up.md` `§1` | 세이브·성장·도감·보스·유물 코어 구현 (`SaveDataV1`·1구역 데이터·통합 테스트, 구현 시 `F186a`~`F186d` 분할) | `F185` |
| `P-3-gate` | `F187` | `next-up.md` `§1` | Fun Gate 임시 오버레이 검증 (`FunGateOverlay.ts` 1파일로 4신호 판정) | `F186` |
| `P-3b` | `F188` | `backlog.md` `§M` | 정식 로비 3탭 UI (`FunGateOverlay.ts` 삭제, `menu.scene` 마법 서재·본체/유물·도감·세이브 관리) | `F187` |
| `P-3c` | `F189` | `backlog.md` `§M` | 도감 캘린더·보스 조우 전투 시스템 연결 (좌우 카메라 오프셋·우측 잡몹 스폰·약점/그로기·클릭 점사·HUD/ESC 읽기 전용) | `F187` |
| `P-3d` | `F190` | `backlog.md` `§M` | 정산 씬 개편 (`ResultController`·`result.scene` SP·유물·재료·마법책·구역 해금 배지, `F32` 유휴 노드 제거) | `F187` |
| `P-3e` | `F191` | `backlog.md` `§M` | 1~4서클 16종 마법 구현(`spells.json`·`SpellCaster`), 0.05초 VFX 스로틀링, MVP 최종 검증 | `F188`, `F189`, `F190` |

## 4. 구현 계획 (수정 대상 문서 8개)

### 4.1 피벗 마스터 로드맵 정리 — `docs/planning/pivot-roadmap.md`

> **쉬운 풀이:** 피벗 로드맵에서 이미 끝난 토대·절단 작업의 옛 `P-` 이름표를 걷어 내고, 앞으로 진행할 MVP 설계부터 최종 검증까지의 단계를 `F185`~`F191` 번호로 한눈에 따라갈 수 있게 맞춘다.

- **머리말:** 표준 4요소(`#`, `>`, `최초 작성`, `상태`)를 유지하고 `상태` 줄의 `(P-1~P-3)`을 `(F185~F191)`로 교체한다(`CanonDoc.test.ts` 머리말 금지어 미포함 확인).
- **절 번호 보존:** 기존 `## 1.`~`## 7.` 및 `## 기각된 대안` 번호를 유지한다. `## 5. 단계별 실행 로드맵 (P-1 ~ P-3)`은 `## 5. 단계별 실행 로드맵 (MVP)`로 변경하며, 저장소 전체에 `pivot-roadmap.md#` 앵커 참조가 0건임을 사전 확인했다.
- **§3.4:** `P-3c` → `F189`로 교체한다.
- **§4.1 현행 자산 분류 매핑표와 절단 연동 경계 메모:**
  - 완료된 구 `P-2a`·`P-2b`·`P-2c` 표기는 `P-` 없이 현재 기준 상태(예: `이동·아레나 절단 완료`, `카드·레벨업 절단 완료`, `SP 결정 전환 완료`)로 단순화한다.
  - 이미 개명이 끝난 `DeckManager`·`ExperienceManager`·`XPItemController`·`XPItem.prefab` 설명에서도 `P-2b`/`P-2c`를 제거하고 현재 명칭 전환 완료 기준을 자연스럽게 적는다.
  - 미착수 참조는 `P-3a` → `F186`, `P-3b` → `F188`, `P-3c` → `F189`, `P-3d` → `F190`, `P-3a~3d` → `F186~F190`으로 치환한다.
- **§4.2·§4.3:** 에디터 분리 5개 항목의 `P-2a`·`P-2b`를 `이동·아레나 절단`·`카드·레벨업 절단`으로 바꾸고, 테스트 계약·성능 가드의 `P-2c`·`P-3a`·`P-3c`·`P-3e`를 완료 상태 서술 및 `F186`·`F189`·`F191`로 치환한다.
- **§5 단계별 실행 로드맵:**
  - 도입 문단의 `P-1a`~`P-3-gate`·`P-3a`~`P-3d`를 `토대·절단(완료)부터 F187(Fun Gate)` 및 `F186`·`F188`·`F189`·`F190`으로 바꾼다.
  - 실행 표 상단에 완료된 2개 토대 단계(백로그 2계층·로드맵 수립 / 구 시스템 절단·SP 기초)를 `P-` 없이 요약하고, 미착수 MVP 실행 행으로 `F185`~`F191` 7행을 배치한다.
  - 구 기획 정본 3종 본문 교체 시점을 `magic-system-mage.md`(`F186`·`F191`, `F185`는 목표 상세 설계 선행 확정), `enemy-system.md`(`F186`·`F189`, `F185`는 목표 상세 설계 선행 확정), `roadmap.md`(`F191`)로 정리한다.
- **§6.1·§6.2:** `P-3-gate` → `F187`, `P-3b` → `F188`, `P-3e` → `F191`로 교체한다.

### 4.2 구 기획 정본 3종 전환 배너 및 코드 규약 정리

> **쉬운 풀이:** 아직 구 버전 본문이 남아 있는 기획 정본 3종과 코드 규약 문서의 안내 문구도 새 `F` 번호와 `MVP 완료` 표현으로 맞춰 문서 사이 표기가 엇갈리지 않게 한다.

- [`docs/planning/magic-system-mage.md`](../../planning/magic-system-mage.md) 10행: 전환 배너의 `` `P-3a`·`P-3e` ``를 `` `F186`·`F191` ``(`F185` 목표 상세 설계 선행 확정 병기)로 교체한다.
- [`docs/planning/enemy-system.md`](../../planning/enemy-system.md) 10행: 전환 배너의 `` `P-3a`·`P-3c` ``를 `` `F186`·`F189` ``(`F185` 목표 상세 설계 선행 확정 병기)로 교체한다.
- [`docs/planning/roadmap.md`](../../planning/roadmap.md) 10행: 전환 배너의 `` `P-3e` ``를 `` `F191` ``로 교체한다.
- [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md) 381행: `` 주요 마일스톤(`P-3` 완료 등)마다 ``를 `주요 마일스톤(MVP 완료 등)마다`로 교체한다.

### 4.3 활성 대기열과 보관 백로그 동기화

> **쉬운 풀이:** 다음 작업 대기열 맨 위에 MVP 코어 게임플레이 설계(`F185`)를 올리고, 나머지 MVP 실행 항목(`F188`~`F191`)도 보관 백로그에 등록해 번호 중복 없이 순서대로 진행할 수 있게 한다.

- [`docs/development/next-up.md`](../next-up.md):
  - `§0 연속 후속`은 `없음`을 유지한다.
  - `§1 지금 추천 작업`의 기존 `P-3a`·`P-3-gate` 2행을 제거하고 `F185`(MVP 코어 게임플레이 상세 설계) · `F186`(세이브·성장·도감·보스·유물 코어 구현) · `F187`(Fun Gate 임시 오버레이 검증) 3행으로 교체한다.
  - 원시 UTF-8 크기를 약 1,100~1,300바이트 수준으로 유지해 2,048바이트 상한 대비 충분한 여유를 확보한다.
- [`docs/development/backlog.md`](../backlog.md):
  - `F32`의 `` `P-3d` 정산 씬 개편 시 ``를 `` `F190` 정산 씬 개편 시 ``로 교체한다.
  - `F175`의 `` 현재 `P-2c` 구현은 ``을 `현재 SP 결정 구현은`으로 교체한다.
  - `F115` 출처의 `「G6 문서 리뷰」 P-1`은 블렌더 문서 리뷰 우선순위 표기이므로 수정하지 않는다.
  - `## P. 피벗 4단계 확장` 바로 위에 `## M. MVP 실행 (Fun Gate 이후)` 절을 신설하고 `F188`·`F189`·`F190`·`F191` 4행을 `열림` 상태로 등재한다(기존 `## P.` 절 기호는 변경하지 않아 앵커·번호 재사용 문제를 피한다).
- [`docs/development/backlog-implement.md`](../backlog-implement.md):
  - `F173`의 `` `P-3a`·`P-3c`에서 ``를 `` `F186`·`F189`에서 ``로 교체한다.
  - `F181`의 `` `P-3a` 이후 정본 갱신 ``을 `` `F185`·`F186` 이후 정본 갱신 ``으로 교체한다.

## 5. 경계·예외 점검 및 검증 계획

### 경계·오치환 방지 점검
- **오치환 방지:** 정규식 일괄 치환을 blind로 실행하지 않고 파일별 대상 줄을 확인해 편집한다. 특히 `backlog.md`의 `F115` 출처(`P-1`), `sessions/`·`qa/`·`*-archive.md` 과거 기록, `BacklogTwoTier.test.ts` 파서 단위 테스트 예시 문자열은 건드리지 않는다.
- **정본 규칙 점검:** 수정하는 정본 5개([`pivot-roadmap.md`](../../planning/pivot-roadmap.md)·[`magic-system-mage.md`](../../planning/magic-system-mage.md)·[`enemy-system.md`](../../planning/enemy-system.md)·[`roadmap.md`](../../planning/roadmap.md)·[`code-conventions.md`](../spec/code-conventions.md))에 머리말 금지어, `## 변경 이력`, 세션 문서 링크가 유입되지 않았는지 확인한다.
- **백로그 2계층 불변식:** 편집 직후 `next-up.md` 바이트 수(≤ 2,048B), `§1` 행 수(≤ 7행), `next-up.md`와 보관 백로그 3종 사이의 ID 중복 0건을 `BacklogTwoTier.test.ts`로 검증한다.

### 단계별 검증 및 게이트 계획
- **`qa-setup`:** `game/**` 및 신규 프로덕션 로직 변경이 없는 문서 전용 슬라이스이므로 `pnpm wf skip-test`와 `pnpm wf skip-qa`를 적용한다(사유: 문서 8건의 `P-` 접두사 제거 및 `F185`~`F191` 번호 통일 전용 슬라이스 — 신규 프로덕션 로직 및 `game/**` 변경 없음).
- **`implementation` ~ `verification`:**
  - 현행 문서 8개에서 `\bP-[0-9][A-Za-z0-9-]*` 잔존 검사(허용 예외: `backlog.md` `F115`의 `P-1` 1건만 확인).
  - 정본 5개에 대해 `node .claude/workflow.mjs canon-done <경로>` 기록.
  - `pnpm wf verify` (타입체크·린트·`BacklogTwoTier`·`DocLinks`·`DocsReferences`·`CanonDoc`·`DocsHygiene` 등 전체 테스트 통과) 및 `node .claude/workflow.mjs check-links`·`check-docs` 확인.
  - 선택된 독립 코드 리뷰어(`gpt` `medium` 또는 `gemini` `inherit`)로 변경 diff 전체 검토 후 `pass review`.

## 6. 후속 슬라이스 (참고)

- 이 PR이 머지되면 `next-up.md` 1순위 **`F185` (`f185-mvp-core-gameplay-design`)**로 착수해 마법 1~4서클 16종 구성 및 잔가지 3갈래, 본체 5+2 및 SP 경제 공식, 1구역 트랙과 이무기 보스 상세 사양, 유물(`여의주`) 효과와 보스 드랍 테이블을 확정한다.
