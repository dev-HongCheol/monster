# F183c-1: 문서 산문 grep·일회성 마이그레이션·중복 크기 단언 전수 판정 및 정리 계획

- **날짜:** 2026-12-24
- **브랜치:** `feat/f183c-prose-grep-and-test-split`
- **백로그:** `F183c` 분할 1차(`F183c-1`, 완료 시 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관) · 확정 연속 후속 `F183c-2`(`WfSandbox.ts` 도우미 분할 및 `M3` `prepareAgyGateInvocation` 회귀 테스트 보강) · `F183c-3`(`WorkflowDiet` W8 중복 E2E 축소·분할, 잔여 병목 최적화, 15초 재측정 및 `F130` 판정) · `F183c-4`(잔여 800줄/40,960 B 초과 훅·백로그 테스트 관심사 분할)
- **정본:** [`spec/code-conventions.md`](../spec/code-conventions.md) — `테스트 소유권과 가치 규율`의 저가치 테스트 금지 카탈로그에서 산문 grep 정리 완료 상태를 반영하고 코드 상수와 문서 표의 1:1 대조 허용을 명시한다
- **독립 코드 리뷰어:** `gpt` (`medium` 권장, 2026-12-24 사용자 선택)
- **상태:** 완료 (PR #160, 2026-12-24)

---

## 1. 문제 · 목표 · 범위

### 1.1 해결하려는 문제

[`code-conventions.md`](../spec/code-conventions.md#테스트-소유권과-가치-규율)는 `F182`에서 저가치·과잉 테스트 금지 카탈로그를 정본화하며 세 가지 금지를 정했다. 첫째, 문서 본문 산문 키워드 검색(grep) 단언을 금지하고 문서 자동 테스트를 깨진 링크·앵커, 크기 예산(단일 진실 1곳), 파서·도구가 읽는 필수 헤더·표 구조 불변식 셋으로 제한한다. 둘째, 과거 리팩터링에서 삭제한 구 파일 부재나 특정 날짜의 절 이전 결과 같은 일회성 마이그레이션 단언을 금지한다. 셋째, 다른 소유 테스트 파일이 이미 단언하는 불변식의 복제를 금지한다.

그러나 `tests/workflow/`(테스트 19개 파일 + 도우미 `WfSandbox.ts` 1개 = `.ts` 20개)와 `tests/docs/`(테스트 4개 파일)를 전수 조사한 결과, 총 12개 테스트 파일에 문서 산문 grep, 일회성 구 표현·구 파일 부재 마이그레이션 단언, 그리고 `ClaudeMdSplit.test.ts`가 이미 단일 진실로 소유하는 `GEMINI.md` 24,000 B 크기 단언의 중복 복제(3곳)가 남아 있다. 이런 테스트는 문서를 다듬거나 어휘를 교정할 때마다 기능 회귀 없이 깨져 문서 유지보수 비용만 키우고, `F183c`의 대형 테스트 분할을 먼저 진행하면 삭제될 산문 grep 블록을 새 파일로 옮겼다가 다시 지우는 이중 작업이 발생한다. 또한 정본 허용 사례로 유지할 `AgyHookUxPolish.test.ts`의 `workflow/README.md` 최소 생각 레벨 표 대조는 열 경계 없이 행 전체에서 정규식을 매칭해, 4번째 열(권장 모델의 `High`/`XHigh`)에 오탐 매칭되는 거짓 초록(false green) 결함이 있다.

아울러 이번 조사에서 `F183c` 전체 범위가 다음 네 가지 서로 다른 관심사에 걸쳐 있음이 확인됐다.

- **문서 산문 grep·일회성 마이그레이션·중복 크기 단언 전수 정리:** 12개 테스트 파일(1개 파일 삭제, 11개 파일 소규모 삭제·정밀 보강) + 정본 1줄 현행화.
- **테스트 도우미 보안 경계 분할 및 `M3` 보강:** `tests/workflow/helpers/WfSandbox.ts`(1,385줄 / 58,759 B, `CSO_PATHS`의 `tests/**/helpers/**` 보안 경계) 분할 + `F183b-2` 보류 `M3`(`prepareAgyGateInvocation` 논리 링크 샌드박스 직접 호출 회귀 테스트).
- **성능 병목 축소·분할 및 `F130` 판정:** 2026-12-24 기준선 실측 결과 전체 `vitest` 66개 파일(2,219개 테스트)의 벽시계 시간은 **18초**(누적 82.62초, `tests/workflow/` 누적 77.83초)로 15초 경고선을 3초 넘겼으며, 단일 최장 파일인 `WorkflowDiet.test.ts`(1,728줄 / 75,982 B, **16.31초**, W8 `runGateHook` 37회 포함 직접 서브프로세스 143회)와 `WfCliCostTrim.test.ts`(9.62초)·`ClaudeMdSplit.test.ts`(9.01초)가 핵심 병목이다.
- **잔여 800줄/40,960 B 초과 대형 테스트 분할:** `AgyHookUxPolish.test.ts`(2,509줄 / 96,274 B), `GeminiCoexistenceCore.test.ts`(1,253줄 / 50,504 B), `HookBlockAssetMeta.test.ts`(1,050줄 / 45,696 B), `BacklogTwoTier.test.ts`(928줄 / 35,266 B), `WfGateAndHookPolish.test.ts`(847줄 / 32,968 B).

이 네 관심사를 한 PR에 묶으면 변경 파일이 25~30개를 넘고 `tests/**/helpers/**` 보안 경계 변경과 대규모 테스트 이동·삭제가 한데 섞여 작은 PR 원칙(핵심 변경 파일 5~8개 또는 코드 변경 300~400줄)과 리뷰 집중도를 크게 해친다.

### 1.2 성공 기준

1. `tests/workflow/` 테스트 19개 파일과 `tests/docs/` 테스트 4개 파일의 실물 문서·구 파일 부재 검사 전수에 대해 유지·축소·삭제 판정과 근거가 이 계획 문서에 기록되고, 핵심 기계 불변식(깨진 링크·앵커, 단일 진실 크기 예산 4종, 파서·표·헤더·코드 정본 대조, 주석 AST·EOL 정책)은 단 한 건도 유실되지 않는다.
2. 산문 grep·일회성 마이그레이션(구 표현 및 구 사본 파일 부재)·중복 `GEMINI.md` 24 KB 단언만 제거·축소되며, 삭제 대상 블록에서만 사용하던 고아 헬퍼(`extractSection`·`readRepoDoc`·`expandGeminiIncludes`), 미사용 상수(`REPO_ROOT`·`ROOT`), 미사용 `import`, 삭제된 테스트를 가리키는 상단 주석이 함께 정리된다.
3. 유지되는 `AgyHookUxPolish.test.ts`의 `workflow/README.md` `PHASE_MIN_EFFORT` 표 대조는 헤더의 `최소 생각 레벨` 열 인덱스(5번째 열) 셀에서만 `effort`를 대조하도록 보강해 4번째 열(`High`/`XHigh`) 오탐 거짓 초록을 해소한다.
4. [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md#테스트-소유권과-가치-규율)의 금지 카탈로그 (1)에서 진행 중 표현(`별도 정리 슬라이스 F183에서 개별 판정`)이 제거되고 코드 상수와 문서 표의 1:1 대조 허용이 반영되며, 의무 독서 예산(38,000자) 이하를 유지한다(현재 36,582자 → 예상 36,549자, 여유 1,451자).
5. [`docs/development/next-up.md`](../next-up.md) `§0. 연속 후속`에 확정된 3개 후속 슬라이스(`F183c-2` `열림`, `F183c-3` `대기`, `F183c-4` `대기`)가 정본 상태 어휘에 맞게 반영되고, `BacklogTwoTier.test.ts`(2,048 B 상한, `§1` 7행 상한, `§0↔§1`·`Hot↔Cold` ID 중복 0건)를 통과한다.
6. `pnpm wf verify`(타입체크·린트·전체 테스트)와 `pnpm wf check-links`가 모두 통과하며, `docs/development/backlog-implement.md`의 `F130`은 `F183c-3` 재측정 전까지 현행 보류 상태를 유지한다(참고: 과거 폐기 예정으로 메모됐던 `F164`는 2026-12-09에 이미 폐기되어 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관 완료됨을 확인했다).

### 1.3 `F183c` 4분할 계획 및 범위 밖(비목표)

> **쉬운 풀이:** 산문 grep과 일회성 마이그레이션 단언을 먼저 덜어 내야 다음 슬라이스에서 800줄 초과 테스트를 분할할 때 쓸모없는 테스트를 옮겼다가 다시 지우는 헛수고가 없다. 보안 경계가 걸린 `WfSandbox.ts`와 성능 병목 재측정(`F130` 판정), 나머지 대형 테스트 분할을 관심사별 독립 PR로 차례로 진행한다.

| 슬라이스 | 범위 | 보안 경계(`/cso`) | 예상 규모 · 비고 |
|---|---|---|---|
| **`F183c-1` (이번 슬라이스)** | 금지 카탈로그 (1)·(2)·(3) 전수 개별 판정 및 정리(테스트 12개 파일: 1삭제 + 11편집, `PHASE_MIN_EFFORT` 표 열 정밀 대조 보강 포함) + `code-conventions.md` 1줄 현행화 + `next-up.md` `§0` 4분할 반영 | 없음 (`game/**`·`.agents/**`·`.claude/**`·`tests/**/helpers/**` 변경 0건) | 신규 로직은 표 열 분할 대조 ~8줄뿐, 순수 삭제·정리 약 -510줄 (단일 관심사) |
| **`F183c-2` (확정 연속 후속 `§0`)** | `tests/workflow/helpers/WfSandbox.ts`(1,385줄 / 58.8 KB) 관심사 분할(코어·CLI 실행기·훅 실행기 분리 + 기존 파사드 re-export 호환) + `F183b-2` 보류 `M3`(`prepareAgyGateInvocation` export 및 논리 링크 샌드박스 직접 호출 회귀 테스트) | 있음 (`tests/**/helpers/**` 대상) | 도우미 분할 + `M3` 회귀 보강 집중 PR |
| **`F183c-3` (확정 연속 후속 `§0`)** | `WorkflowDiet.test.ts`(1,728줄 / 16.31초) W8 `runGateHook` 37회 중복 E2E 단위화 및 도메인별 분할 + 잔여 병목(`WfCliCostTrim` 9.62초 · `ClaudeMdSplit` 9.01초) 최적화 + 동일 환경 3회 중앙값 15초 재측정 및 `F130` 최종 판정 | 없음 (프로덕션 훅 변경 없음) | 15초 경고선 달성 및 `F130` 보류 해제/폐기 판정 PR |
| **`F183c-4` (확정 연속 후속 `§0`)** | 잔여 800줄/40,960 B 초과 훅·백로그 테스트 파일 분할(`AgyHookUxPolish` 2,509줄 · `GeminiCoexistenceCore` 1,253줄 · `HookBlockAssetMeta` 1,050줄 · `BacklogTwoTier` ~858줄 · 필요 시 `WfGateAndHookPolish` ~812줄) | 없음 | 착수 시 규모가 크면 `4a`(Antigravity 훅 2종)·`4b`(메타·백로그·게이트)로 재분할 검토 |

이번 슬라이스(`F183c-1`)에서는 아래 작업을 **수행하지 않는다**.

- `tests/workflow/helpers/WfSandbox.ts` 분할 및 `prepareAgyGateInvocation` `M3` 회귀 테스트 추가 (`F183c-2` 담당).
- `WorkflowDiet.test.ts` W8 중복 E2E 축소, `WfCliCostTrim.test.ts`·`ClaudeMdSplit.test.ts` 실행 시간 최적화, 15초 재측정 및 `F130` 판정 (`F183c-3` 담당).
- 800줄/40,960 B 초과 테스트 파일 분할 및 파일명 변경 (`F183c-3`·`F183c-4` 담당).
- `tests/workflow/` 외부의 800줄 초과 파일 3종(`tests/tools/Blender3dGate.test.ts`, `tests/game/lab/UiFontProbe.test.ts`, `tests/game/lab/MagicEffectGate.test.ts`) — `F183` 워크플로 테스트 정리 범위 밖이다.
- `.agents/hooks/*.mjs`·`.claude/**`·`game/**` 프로덕션 코드 수정.

---

## 2. 대안 비교

### 2.1 `F183c` 분할 방식과 실행 순서 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. `F183c` 전체를 단일 PR로 처리** | `next-up.md` 후속 행을 늘리지 않음 | 변경 파일 25~30개, 코드 이동·삭제 수천 줄에 `tests/**/helpers/**` 보안 경계까지 섞여 리뷰 품질과 회귀 격리가 크게 저하됨 | 기각 |
| **B. 대형 테스트·도우미 분할을 먼저 하고 산문 grep을 나중에 정리** | `WfSandbox`·`M3`를 먼저 닫을 수 있음 | 삭제 예정인 산문 grep 블록을 새 테스트 파일로 옮겼다가 다음 PR에서 다시 지우는 이중 diff가 생기고, 정리 후 800줄 경계(`WfGateAndHookPolish`·`BacklogTwoTier`)가 확정되지 않은 채 분할함 | 기각 |
| **C. 저가치·산문 grep·일회성 마이그레이션 전수 정리(`F183c-1`) → `WfSandbox` 보안 경계 분할·`M3`(`F183c-2`) → 병목 최적화·`F130` 판정(`F183c-3`) → 잔여 대형 테스트 분할(`F183c-4`)** | 불필요한 테스트 이동이 0건이며, 보안 경계(`WfSandbox`), 성능 재측정(`F130`), 구조 분할이 각 PR 단일 관심사로 깨끗하게 분리됨 | `F183c`가 4개 소규모 PR로 나뉘어 PR 순환 횟수가 늘어나지만, 각 PR이 작고 리뷰가 빨라 총 회귀 위험이 가장 낮음 | **채택** |

### 2.2 `AgyHookUxPolish.test.ts`의 `workflow/README.md` 표 검사 처리 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. `workflow/README.md` `it` 블록 통째로 삭제** | 실물 마크다운 파일 읽기가 더 줄어듦 | `PHASE_MIN_EFFORT` 코드 상수를 바꿨을 때 `workflow/README.md`의 최소 생각 레벨 표가 낡아도 기계가 잡지 못함 | 기각 |
| **B. 산문 grep 2줄만 지우고 기존 행 정규식 그대로 유지** | 편집이 2줄로 끝남 | `workflow/README.md` 4번째 열(권장 모델)에 `High`/`XHigh`가 들어 있어 5번째 열(`최소 생각 레벨`)이 틀려도 4번째 열에 오탐 매치되는 거짓 초록이 남음 | 기각 |
| **C. 산문 grep 2줄을 제거하고 헤더의 `최소 생각 레벨` 열 인덱스(5번째 열) 셀에서만 `effort`를 대조하도록 보강** | 코드 상수와 문서 표의 1:1 드리프트를 거짓 초록 없이 정밀하게 검출하고, 문장 표현 수정에는 깨지지 않음 | 마크다운 표 헤더 열 이름(`최소 생각 레벨`)에 대한 최소 결합은 남음 | **채택** |

### 2.3 구 파일 부재 마이그레이션 단언 3곳(`WorkflowDiet`·`DocLinks`·`DocsHygiene`) 처리 비교

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| **A. 3곳을 `F183c-3`로 미루거나 그대로 유지** | 이번 PR 변경 파일이 9개로 유지됨 | `code-conventions.md` L394 금지 카탈로그 (2)("과거 리팩터링에서 삭제한 구 파일 부재")의 위반이 3개 파일에 남은 채 완결 선언이 반쪽이 됨 | 기각 |
| **B. `F183c-1`에서 3곳의 구 사본 `existsSync(...).toBe(false)` 8줄을 함께 제거(프로덕션 `.claude/lib/*.mjs` import 단일 진실 단언은 그대로 유지)** | 금지 카탈로그 (1)·(2)·(3) 전수 정리가 한 번에 완결되며, 추가 편집이 3개 파일 총 10줄 삭제에 불과함 | 변경 파일이 테스트 12개(1삭제 + 11편집)가 되나, 전부 단순 삭제 위주라 리뷰 부담이 매우 작음 | **채택** |

---

## 3. 실물 문서·일회성 마이그레이션 검사 전수 개별 판정 및 상세 변경 설계

### 3.1 유지되는 핵심 기계 불변식 대조표 (유실 방지 검증)

> **쉬운 풀이:** 산문 grep과 구 파일 부재 단언을 지워도 깨진 링크, 크기 상한, 필수 헤더·표 구조, 코드-문서 표 일치, AST 주석·EOL 가드 같은 진짜 안전망은 단일 진실 1곳에서 그대로 돌아간다는 것을 먼저 못 박아 둔다.

아래 불변식은 이번 슬라이스에서 **절대 삭제하지 않고 그대로 유지**한다.

| 불변식 범주 | 단일 소유 테스트 파일 | 검증 대상 · 내용 |
|---|---|---|
| 깨진 링크 · 앵커 · 정본→세션 링크 금지 · 폐지된 `docs/decisions/` 부재 · `link-check.mjs` 직접 import | `tests/docs/DocLinks.test.ts` | 추적 마크다운 전수 링크·앵커·단방향 참조 (`L313` 구 사본 부재 1줄만 제거) |
| 경계 이후 세션 문서 `정본:` 줄 필수 | `tests/docs/DocsReferences.test.ts` (`레포 전체 회귀망`) | `docs/development/sessions/` 머리말 `정본:` 줄 |
| TypeScript 주석·계획서 정합 AST 가드 | `tests/docs/CommentPlanGuard.test.ts` | 코드 주석 AST 및 문서 규칙 기계 판정 |
| Git 인덱스 EOL 정책 및 `.gitattributes` 일치 | `tests/docs/EolPolicy.test.ts` | 추적 파일 줄바꿈 정책 불변식 |
| 정본 인덱스 일치 · 표준 4요소 머리말 · `## 변경 이력` 배제 | `tests/workflow/CanonDoc.test.ts` | `docs/development/spec/` · `docs/design/spec/` · `docs/planning/` |
| QA 문서 자동 검증 절 미체크 0건 · `qa-doc.mjs` 직접 import | `tests/workflow/DocsHygiene.test.ts` | `docs/qa/*-test.md` (`L81` 구 사본 부재 1줄만 제거) |
| 절차 문서 6종 파일 실재 및 `README.md` 존재 | `tests/workflow/ClaudeMdSplit.test.ts` (L95-104) | `docs/development/workflow/` |
| `GEMINI.md` 확장 UTF-8 ≤ 24,000 B (단일 진실) | `tests/workflow/ClaudeMdSplit.test.ts` (L448-472) | `GEMINI.md` + `@[...](CLAUDE.md)` 확장 바이트 |
| 의무 독서 예산 ≤ 38,000자 (단일 진실, `CLAUDE.md` Knowledge Base 표 `항상 읽는다` 정본 등재·실재 포함) | `tests/workflow/ClaudeMdSplit.test.ts` (L477-530) | `CLAUDE.md` + 「항상 읽는다」 정본(`docs-references.md` 포함) 자수 합계 |
| 절차 문서 6종 글자 수 합계 ≤ 13,575자 (단일 진실) | `tests/workflow/ClaudeMdSplit.test.ts` (L544-564) | `docs/development/workflow/<6 phase>.md` |
| `next-up.md` ≤ 2,048 B · `§0`/`§1` 표 구조 · `§1` ≤ 7행 · ID 중복 0건 | `tests/workflow/BacklogTwoTier.test.ts` (L772-810) | `next-up.md` 및 Cold 백로그 3종 |
| `workflow/README.md` 최소 생각 레벨 열 ↔ `PHASE_MIN_EFFORT` 코드 상수 대조 | `tests/workflow/AgyHookUxPolish.test.ts` (L2488-2499 열 정밀 대조 보강) | 코드 상수와 문서 표 5번째 열 1:1 일치 |
| 설정·코드 모듈 실재/순서/단일 import (문서 산문 아님) | `AgyHookUxPolish.test.ts` (L2469-2474 `.agents/hooks.json`), `WfCliCostTrim.test.ts` (L344-348 `.claude/lib/` 3종), `WorkflowDiet.test.ts` (L504-510·L522-544) | 실행 설정·모듈 존재·단일 진실 import |

### 3.2 대상 테스트 12개 파일 개별 판정 및 수정 상세

> **쉬운 풀이:** 12개 테스트 파일에 흩어져 있던 문장 grep, 옛 표현·옛 파일 부재 확인, 중복 `GEMINI.md` 24 KB 검사를 하나씩 판정해 걷어 내고, 지운 테스트에서만 쓰던 보조 함수·`import`·파일 머리말 주석까지 빠짐없이 정리한다.

| # | 대상 파일 | 대상 구간(현재 줄) | 판정 | 삭제·수정 상세 및 동반 정리 |
|---|---|---|---|---|
| 1 | `tests/workflow/ContextTrimGuidelines.test.ts` | 파일 전체 (L1-153, 5개 `it`) | **파일 삭제** | `F177`·`F165` 산문 grep(`200줄`·`15,000 B`·`부분 읽기` 등), 구 문구 부재(`/compact나 새 세션`·`gbrain serve를 내렸다가`), `DocLinks.test.ts`와 중복되는 앵커 검사가 파일 전체를 차지함. 코드·정본 참조 0건 확인(`pr-ready` §3-4에 따라 머지 후 `gbrain` 삭제 페이지 잔존 여부 확인). |
| 2 | `tests/workflow/AgyHookUxPolish.test.ts` | L2476-2486 (`GEMINI`·`CLAUDE` 문구 grep), L2488-2499 (`README` 표 대조), L2501-2508 (`pr-ready.md` 명령 grep) | **삭제 + 열 정밀 대조 보강** | L2476-2486 및 L2501-2508 2개 `it` 삭제. L2488-2499는 산문 `toContain('최소 생각 레벨')`·`toContain('PHASE_MIN_EFFORT')` 2줄을 제거하고, 표 행을 `\|`로 분할해 헤더의 `최소 생각 레벨` 열 인덱스(5번째 열) 셀에서만 `` new RegExp(`\`${effort}\``, 'i') ``를 대조하도록 보강해 4번째 열 오탐 거짓 초록을 해소한다. L2469-2474(`.agents/hooks.json`) 유지. 상단 JSDoc L15 및 섹션 주석 L2465를 남은 2개 항목에 맞게 갱신. |
| 3 | `tests/workflow/AgyWorkflowSandboxAudit.test.ts` | L608-618 (`GEMINI.md` 라우팅 grep + 24 KB 중복) | **`describe` 삭제** | 산문 토큰 grep + `ClaudeMdSplit.test.ts`와 중복되는 `GEMINI.md` 확장 24 KB 단언 제거. 미사용 `import fs from 'node:fs'` 함께 제거(`ROOT`는 L565·L583에서 계속 사용하므로 유지). |
| 4 | `tests/workflow/BacklogTwoTier.test.ts` | L812-864 (문서 7종 산문 grep `it` 1건) | **`it` 삭제** | L772-810(2,048 B·표 구조·7행 상한·ID 중복 0건 3개 `it`)은 그대로 유지. L812-864 삭제와 함께 이 `it` 전용 고아 헬퍼 `extractSection`(L460-474) 제거 및 상단 JSDoc L6-7의 `진입·정본·절차 문서 7종의 2계층 참조 정합성` 문구 제거(예상 줄 수 928줄 → 약 858줄, `F183c-4` 분할 대상 유지). |
| 5 | `tests/workflow/WfAgyHookPrPolishA.test.ts` | L668-713 (`F176a — 실물 문서 정합성`, `describe` L672-713, 2개 `it`) | **`describe` 삭제** | 구 표현(`계획 승인`·`PR 승인`·`구현 복귀`) 부재 및 키워드 문서 grep 제거. 이 `describe` 전용 상수 `REPO_ROOT`(L27), 헬퍼 `readRepoDoc`(L90-92), 섹션 주석(L668-670), 상단 JSDoc L8(`5. 실물 문서 정합성`) 함께 제거(`fs`는 다른 테스트에서 8회 사용하므로 유지). |
| 6 | `tests/workflow/WfCliCostTrim.test.ts` | L350-371 (`ops-skill-routing` 산문 grep + `GEMINI.md` 5번 줄 grep·원시 24 KB 중복, 2개 `it`) | **`it` 2개 삭제** | L344-348(`.claude/lib/` 공용 판정 모듈 3종 존재)은 유지. `describe` 제목을 `실물 정합성 — 공용 판정 모듈 존재`로 갱신하고, 상단 JSDoc L7(`ops-skill-routing.md와 GEMINI.md 5번 규칙...`) 줄 제거. |
| 7 | `tests/workflow/WfGateAndHookPolish.test.ts` | L387-419 (`문서 정합성 — /cso 요청 시 선택 전환`, `describe` L391-419, 1개 `it`) | **`describe` 삭제** | 5개 문서 산문 grep·구 표현 부재(`not.toContain('둘 다 통과하면')`) 제거. 이 `describe` 전용 `REPO_ROOT`(L45), 섹션 주석(L387-389), 상단 JSDoc L11(`CSO 정본·루트 규칙 문서 정합성`) 함께 제거(`fs`는 다른 테스트에서 사용하므로 유지; 예상 줄 수 847줄 → 약 812줄). |
| 8 | `tests/workflow/WfReviewerAndOps.test.ts` | L657-716 (`운영 정본 3종 · GEMINI.md · workflow/README.md 실물 정합성`, `describe` L660-716, 4개 `it`) | **`describe` 삭제** | 문서 본문 토큰·절 번호 grep 및 `ClaudeMdSplit.test.ts`와 중복되는 `GEMINI.md` 확장 24 KB 단언 제거. 이 `describe` 전용 헬퍼 `expandGeminiIncludes`(L61-66), 섹션 주석(L657-659), 상단 JSDoc L7(`4. 운영 정본 3종...`) 함께 제거(`ROOT`·`fs`는 다른 테스트에서 계속 사용하므로 유지). |
| 9 | `tests/docs/DocsReferences.test.ts` | L174-231 (`「문서 정리 규칙」 이전 결과`, 6개 `it`) | **`describe` 삭제** | 2026-08-18 절 이전 일회성 마이그레이션 단언 및 산문 grep 제거. L157-172(`레포 전체 회귀망`: 경계 이후 세션 문서 `정본:` 줄 필수 검사)는 그대로 유지해 `docs-references.md` §12 명세와 일치시키고, L181-189(`CLAUDE.md` Knowledge Base 표의 `spec/docs-references.md` 등재·실재)는 `ClaudeMdSplit.test.ts`의 `alwaysReadDocs()`가 이미 기계 검증한다. L175 전용 미사용 `import fs`, `import path`, `ROOT` import 함께 제거. |
| 10 | `tests/workflow/WorkflowDiet.test.ts` | L512-520 (`테스트용 복사본이 없다 — CanonDoc.ts · WorkflowSteps.ts`, 1개 `it`) | **`it` 삭제** | `tests/helpers/` 구 폴더 및 `tests/{docs,workflow}/helpers/` 구 복사본 부재 6줄은 금지 카탈로그 (2)의 일회성 마이그레이션 단언이다(`tests/` 4영역 구조는 `TestsFolderRefactor.test.ts`가, `.claude/lib/` 단일 진실 import는 바로 위 L504-510이 검증한다). |
| 11 | `tests/docs/DocLinks.test.ts` | L313 (`tests/docs/helpers/LinkCheck.ts` 구 사본 부재 1줄) | **1줄 삭제 + 제목 갱신** | L309-314 `it`의 `.claude/lib/link-check.mjs` 직접 import·호출 단언(L310-312)은 유지하고, L313 구 사본 부재 1줄만 삭제하며 `it` 제목을 `'wf check-links가 .claude/lib/link-check.mjs를 직접 import한다'`로 갱신한다(`fs`는 L310에서 계속 사용). |
| 12 | `tests/workflow/DocsHygiene.test.ts` | L81 (`tests/docs/helpers/QaDoc.ts` 구 사본 부재 1줄) | **1줄 삭제 + 제목 갱신** | L77-82 `it`의 `.claude/lib/qa-doc.mjs` 직접 import·호출 단언(L78-80)은 유지하고, L81 구 사본 부재 1줄만 삭제하며 `it` 제목을 `'workflow.mjs가 .claude/lib/qa-doc.mjs를 직접 import한다'`로 갱신한다(`fs`는 L78에서 계속 사용). |

### 3.3 정본(`code-conventions.md`) 1줄 현행화

> **쉬운 풀이:** 금지 카탈로그에 남아 있던 "나중에 F183에서 판정한다"는 임시 괄호 문구를 걷어 내고, 코드 상수와 문서 표를 1:1로 대조하는 검사는 허용된다는 기준을 분명히 적는다.

- 대상: [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md#테스트-소유권과-가치-규율) (L394)
- 변경 전:
  > (1) 문서 본문 산문 키워드 검색(grep) 단언 금지 — 문서 자동 테스트는 깨진 링크·앵커, 크기 예산(단일 진실 1곳), 파서·도구가 읽는 필수 헤더·표 구조 불변식 셋으로 제한한다(기존 필수 문서 계약 단언은 대체 없이 지우지 않으며 별도 정리 슬라이스 `F183`에서 개별 판정).
- 변경 후:
  > (1) 문서 본문 산문 키워드 검색(grep) 단언 금지 — 문서 자동 테스트는 깨진 링크·앵커, 크기 예산(단일 진실 1곳), 파서·도구가 읽는 필수 헤더·표 구조 불변식(코드 상수와 문서 표의 1:1 대조 포함) 셋으로 제한한다.
- 효과: [`docs-references.md`](../spec/docs-references.md) §11(정본 본문에서 진행 중/시점 이력 서사 배제)에 부합하며, 의무 독서 예산 글자 수도 33자 감소한다(36,582자 → 36,549자, 38,000자 상한 대비 여유 1,451자).
- 정본 갱신 기록 시점: **`verification` 진입 후(`start-verification` 통과 뒤)** `node .claude/workflow.mjs canon-done docs/development/spec/code-conventions.md`로 기록한다(`start-verification`과 `invalidate`가 `canon_updated`를 초기화하므로 반드시 진입 후 실행한다).

### 3.4 활성 대기열(`next-up.md`) 4분할 반영

> **쉬운 풀이:** 이번 슬라이스가 끝나면 다음 세션이 `WfSandbox` 분할(`F183c-2`), 병목 최적화·`F130` 판정(`F183c-3`), 잔여 대형 테스트 분할(`F183c-4`)을 정본 상태 어휘(`열림`·`대기`)에 맞춰 순서대로 집을 수 있게 활성 대기열을 최신화한다.

- `implementation` 단계에서 [`docs/development/next-up.md`](../next-up.md) `§0. 연속 후속`의 기존 `F183c` 1행을 아래 3행으로 교체한다(현재 1,319 B → 실측 예상 **~1,804 B (LF) / ~1,823 B (CRLF)** ≤ 2,048 B, 여유 ~225~244 B, ID 중복 0건 — `BacklogTwoTier.test.ts`로 검증). [`backlog.md`](../backlog.md#상태--우선-어휘-활성-대기열--보관-백로그-공통) 정본 상태 어휘에 따라 직후 착수 가능한 `F183c-2`만 `열림`으로, 선행 완료를 기다리는 `F183c-3`·`F183c-4`는 `대기`로 표기한다.
  - `F183c-2` | `열림` | `F183c-1` | `WfSandbox.ts 도우미 분할 및 M3 회귀 보강` | `tests/workflow/helpers/WfSandbox.ts`(1,385줄) 관심사 분할(파사드 re-export 호환) + `prepareAgyGateInvocation` 논리 링크 샌드박스 직접 호출 회귀(`M3`)
  - `F183c-3` | `대기` | `F183c-2` | `WorkflowDiet·병목 E2E 축소 및 F130 재평가` | `WorkflowDiet` W8 중복 E2E 축소·분할 + `WfCliCostTrim`·`ClaudeMdSplit` 최적화 + 3회 중앙값 15초 재측정 후 `F130` 최종 판정
  - `F183c-4` | `대기` | `F183c-3` | `잔여 800줄 초과 훅·백로그 테스트 분할` | `AgyHookUxPolish`·`GeminiCoexistenceCore`·`HookBlockAssetMeta`·`BacklogTwoTier`·`WfGateAndHookPolish` 관심사 분할(착수 시 필요하면 `4a`·`4b` 재분할)
- `pr-ready` 상태 확정에서는 이 계획 문서의 상태를 `완료`로 바꾸고 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 상단에 `F183c-1` 완료 1줄을 추가한다.

---

## 4. 변경 파일 목록 및 `qa-setup` 전략

| 영역 | 파일 경로 | 변경 유형 | 요약 |
|---|---|---|---|
| 테스트 삭제 | `tests/workflow/ContextTrimGuidelines.test.ts` | 삭제 | F177·F165 문서 산문 grep·구 표현 부재 전용 파일 제거 |
| 테스트 수정 | `tests/workflow/AgyHookUxPolish.test.ts` | 수정 | 산문 grep 2개 `it` + 2줄 제거, `PHASE_MIN_EFFORT` 5번째 열 정밀 대조 보강, `hooks.json` 유지, 주석 갱신 |
| 테스트 수정 | `tests/workflow/AgyWorkflowSandboxAudit.test.ts` | 수정 | `GEMINI.md` 산문 grep·24 KB 중복 `describe` 및 미사용 `fs` 제거 |
| 테스트 수정 | `tests/workflow/BacklogTwoTier.test.ts` | 수정 | 문서 7종 산문 grep `it`·`extractSection`·관련 주석 제거(기계 불변식 3개 `it` 유지) |
| 테스트 수정 | `tests/workflow/WfAgyHookPrPolishA.test.ts` | 수정 | `F176a` 문서 산문 grep `describe`·`REPO_ROOT`·`readRepoDoc`·관련 주석 제거 |
| 테스트 수정 | `tests/workflow/WfCliCostTrim.test.ts` | 수정 | `ops-skill-routing`·`GEMINI.md` 산문 grep 및 24 KB 중복 2개 `it`·관련 주석 제거 |
| 테스트 수정 | `tests/workflow/WfGateAndHookPolish.test.ts` | 수정 | `/cso` 문서 산문 grep `describe`·`REPO_ROOT`·관련 주석 제거 |
| 테스트 수정 | `tests/workflow/WfReviewerAndOps.test.ts` | 수정 | 운영 정본 3종·`GEMINI`·`README` 산문 grep·24 KB 중복 `describe`·`expandGeminiIncludes`·관련 주석 제거 |
| 테스트 수정 | `tests/docs/DocsReferences.test.ts` | 수정 | `「문서 정리 규칙」 이전 결과` 일회성 마이그레이션 `describe`·미사용 import 제거(`레포 전체 회귀망` 유지) |
| 테스트 수정 | `tests/workflow/WorkflowDiet.test.ts` | 수정 | L512-520 구 복사본 부재 `it` 제거(`.claude/lib/` 단일 import 단언 유지) |
| 테스트 수정 | `tests/docs/DocLinks.test.ts` | 수정 | L313 구 사본 부재 1줄 제거 및 제목 갱신(`link-check.mjs` 직접 import 단언 유지) |
| 테스트 수정 | `tests/workflow/DocsHygiene.test.ts` | 수정 | L81 구 사본 부재 1줄 제거 및 제목 갱신(`qa-doc.mjs` 직접 import 단언 유지) |
| 정본 수정 | `docs/development/spec/code-conventions.md` | 수정 | L394 산문 grep 금지 카탈로그 현행화(`verification` 진입 후 `canon-done` 기록) |
| 대기열 수정 | `docs/development/next-up.md` | 수정 | `§0. 연속 후속`에 `F183c-2`(`열림`)·`F183c-3`(`대기`)·`F183c-4`(`대기`) 3행 반영 |
| `pr-ready` | `docs/development/backlog-implement-archive.md` | 수정(`pr-ready`) | `PR승인` 이후 `F183c-1` 완료 1줄 이관 |

- **`qa-setup` 전략 (`skip-test` · `skip-qa`):**
  - `game/**` 변경이 없으므로 `node .claude/workflow.mjs skip-qa "문서 산문 grep·일회성 마이그레이션·중복 크기 단언 정리 및 정본 1줄 현행화 전용(game/** 변경 없음)"`을 적용한다.
  - 프로덕션 동작 추가나 버그 수정이 없는 기존 저가치 테스트 정리 및 정본 1줄 현행화 슬라이스이므로 신규 RED 테스트를 세울 대상이 없다. 루트 `CLAUDE.md` 「문서·설계 작업」(신규 테스트·`game/**` 변경이 없으면 `qa-setup`에서 `skip-test`·`skip-qa`) 및 기존 테스트 정리 전용 PR 선례(`F180b`)에 따라 `node .claude/workflow.mjs skip-test "신규 프로덕션 동작 추가 없는 기존 저가치 테스트 정리 및 정본 1줄 현행화(RED 테스트 대상 없음)"`을 기록하고 `ready-impl`로 진입한다(`testSkipped: true`로 `ready-impl`을 통과해도 `start-verification`과 `verify`에서는 전체 `vitest` 스위트가 예외 없이 실행된다).

---

## 5. 검증 계획 및 수동 확인 체크리스트

### 5.1 자동 검증 (`verification`)

- `pnpm wf start-verification` 진입 후 `node .claude/workflow.mjs canon-done docs/development/spec/code-conventions.md` 실행(초기화 방지를 위해 반드시 진입 후 기록).
- `pnpm wf verify` (타입체크 + Biome 린트 + 전체 `vitest` 65개 파일 통과 확인 — 삭제된 파일 및 미사용 import/헬퍼에 대한 Biome·`tsc` 오류 0건 확인).
- `pnpm wf check-links` (깨진 링크·앵커 0건, 계획 문서 링크 포함).
- 단일 진실 유지 확인: `ClaudeMdSplit.test.ts`(24 KB · 38,000자 · 13,575자), `BacklogTwoTier.test.ts`(2,048 B · `§1` 7행 · ID 중복 0건), `DocLinks.test.ts`, `DocsReferences.test.ts`, `CanonDoc.test.ts`, `DocsHygiene.test.ts`, `CommentPlanGuard.test.ts`, `EolPolicy.test.ts` 전부 통과.

### 5.2 수동 확인 체크리스트 (`skip-qa` 대체)

1. [ ] 12개 테스트 파일의 변경 diff에서 §3.1에 열거된 핵심 기계 불변식 13종 중 단 한 건도 삭제되거나 약화되지 않았는지 대조한다.
2. [ ] `AgyHookUxPolish.test.ts`의 보강된 `PHASE_MIN_EFFORT` 표 대조가 `workflow/README.md`의 5번째 열(`최소 생각 레벨`)만 정확히 읽고 4번째 열(`High`/`XHigh`)에 오탐 매칭되지 않는지 코드로 재확인한다.
3. [ ] [`docs/development/spec/code-conventions.md`](../spec/code-conventions.md) 수정 후 `ClaudeMdSplit.test.ts`의 의무 독서 예산(38,000자)이 통과하고 기존(36,582자)보다 줄었는지 확인한다.
4. [ ] [`docs/development/next-up.md`](../next-up.md)의 UTF-8 바이트 크기가 2,048 B 이하이며 `§0` 상태 어휘(`열림`·`대기`)와 선행 사슬(`F183c-1` → `F183c-2` → `F183c-3` → `F183c-4`)에 누락·중복이 없는지 확인한다.
5. [ ] `verification` 진입 후 `node .claude/workflow.mjs canon-done docs/development/spec/code-conventions.md`가 `.claude/workflow-state.json`에 정상 기록되었는지 `node .claude/workflow.mjs status`로 확인한다.
6. [ ] `pr-ready` 스쿼시 머지 후 `node .claude/lib/gbrain-sync.mjs` 실행 시 삭제된 파일(`tests/workflow/ContextTrimGuidelines.test.ts`)의 잔여 페이지가 `gbrain`에 남지 않았는지 확인하고, 남아 있으면 [`ops-gbrain.md`](../spec/ops-gbrain.md) §6.2 절차로 정리한다.

---

## 6. 2026-12-24 기준선 실측 기록 (`F183c-3` 비교용)

`F183b-3` 머지 직후(`bc1b604`) 전체 `vitest` 1회 JSON 기준선 실측 결과는 아래와 같다(`F183c-3`에서 동일 환경 3회 반복 측정 중앙값과 대조해 15초 경고선 및 `F130`을 최종 판정한다).

- **전체 `vitest`:** 66개 파일, 2,219개 테스트, 실패 0건, 벽시계 **18초**, 파일 누적 합 **82.62초**(`tests/workflow/` 누적 **77.83초** = 전체의 94.2%).
- **단일 3초 초과 파일 (13개, 전부 `tests/workflow/`):** `WorkflowDiet`(16.31초), `WfCliCostTrim`(9.62초), `ClaudeMdSplit`(9.01초), `WfGateAndHookPolish`(5.26초), `WfReviewerAndOps`(4.20초), `WfAgyHookPrPolishA`(4.19초), `BacklogTwoTier`(3.77초), `GeminiCoexistenceCore`(3.62초), `DocsHygiene`(3.52초), `AgyChatHumanGates`(3.47초), `GeminiThinkingContextGuard`(3.34초), `AgyHookUxPolish`(3.21초), `HookBlockAssetMeta`(3.06초).
- **`tests/workflow/` 800줄 또는 40,960 B 초과 파일 (7개):** `AgyHookUxPolish.test.ts`(2,509줄 / 96,274 B), `WorkflowDiet.test.ts`(1,728줄 / 75,982 B), `helpers/WfSandbox.ts`(1,385줄 / 58,759 B), `GeminiCoexistenceCore.test.ts`(1,253줄 / 50,504 B), `HookBlockAssetMeta.test.ts`(1,050줄 / 45,696 B), `BacklogTwoTier.test.ts`(928줄 / 35,266 B), `WfGateAndHookPolish.test.ts`(847줄 / 32,968 B).

---

## 7. 독립 설계 리뷰 반영 이력

- **1차 독립 설계 리뷰 (읽기 전용 `research` 서브에이전트, 2026-12-24):** `Approve with fixes` (Critical 0건 · Important 4건 · Minor 4건). False Delete 0건, 고아 헬퍼·미사용 import 정합성 100%, `code-conventions.md` 의무 독서 예산(-33자), `next-up.md` 2,048 B·중복 0건, `F183c` 4분할 완결성을 확인받았고, 지적된 8건을 전부 반영했다.
  - **I1 (Important):** 금지 카탈로그 (2) 구 파일 부재 단언 3개 파일(`WorkflowDiet.test.ts` L512-520, `DocLinks.test.ts` L313, `DocsHygiene.test.ts` L81)을 §3.2 #10~#12에 편입해 프로덕션 단일 import 단언은 유지하면서 구 사본 `existsSync(...).toBe(false)` 8줄만 함께 정리하도록 반영했다.
  - **I2 (Important):** `start-verification`이 `canon_updated`를 초기화하므로 `canon-done docs/development/spec/code-conventions.md` 실행 시점을 `implementation`에서 `verification` 진입 후로 정정했다(§3.3 · §5.1 · §5.2).
  - **I3 (Important):** 유지하는 `AgyHookUxPolish.test.ts` L2488-2499 `PHASE_MIN_EFFORT` 표 대조가 4번째 열(`High`/`XHigh`)에 오탐 매칭되는 거짓 초록 결함을 지적받아, 헤더의 `최소 생각 레벨` 열 인덱스(5번째 열) 셀에서만 대조하도록 보강 설계를 반영했다(§2.2 · §3.2 #2).
  - **I4 (Important):** `backlog.md` 정본 상태 어휘에 맞춰 `next-up.md` `§0`에서 `F183c-2`만 `열림`, 선행 대기 중인 `F183c-3`·`F183c-4`는 `대기`로 정정했다(§3.4).
  - **M1~M4 (Minor):** 전수 조사 파일 수(`tests/workflow/` 테스트 19개 + `WfSandbox.ts` 1개, `tests/docs/` 테스트 4개) 정정 및 `CommentPlanGuard`·`EolPolicy` 유지 행 추가(M1), `next-up.md` 실측 예상 바이트 `~1,804 B (LF) / ~1,823 B (CRLF)` 반영(M2), §3.2 #3·#5·#7·#8 줄 번호 정확 보정(M3), `DocsReferences.test.ts` L181-189의 `ClaudeMdSplit.alwaysReadDocs` 대체 보호 경로 및 `CLAUDE.md`·`F180b` 기반 `skip-test` 근거 병기(M4).
