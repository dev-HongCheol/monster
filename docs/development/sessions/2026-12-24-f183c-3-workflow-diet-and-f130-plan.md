# `WorkflowDiet`·병목 E2E 축소·분할 및 `F130` 재평가 (`F183c-3`)

- **작성일:** 2026-12-24
- **상태:** 완료 (PR #162, 2026-12-24)
- **브랜치:** `feat/f183c-3-workflow-diet-and-f130`
- **백로그:** `F183c-3` (완료 시 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관, [`next-up.md`](../next-up.md) `§0`의 `F183c-4`를 `열림`으로 전환) · `F130` (실측 3회 중앙값 기준 최종 판정 후 [`backlog-implement.md`](../backlog-implement.md) 갱신 또는 아카이브 폐기 이관)
- **정본:** 없음 — 기존 워크플로 테스트의 병목 최적화·관심사 분할과 실측 기반 `F130` 재평가 전용이며 워크플로·코드 규칙 명세 변경 없음
- **독립 코드 리뷰어:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=medium`, 2026-12-24 사용자 확정)

---

## 1. 문제 · 실측 기준선 · 성공 기준 · 비목표

### 1.1 배경과 3회 중앙값 실측 기준선 (2026-12-24, `main` `09f30b3`, Windows)

`F183a`(기본값 `git: false` 전환), `F183b-1~3`(Antigravity 훅 의존성 주입 분리), `F183c-1`(산문 grep·일회성 마이그레이션 단언 정리), `F183c-2`(`WfSandbox.ts` 도우미 분할)를 거치면서 전체 테스트 벽시계 시간은 초기 30.07초에서 크게 줄었다. 그러나 변경 전 기준 커밋 `09f30b3`에서 §3.5의 유효 측정 기준으로 연속 3회 실측한 결과, 전체 `vitest` 벽시계 중앙값은 여전히 코드 컨벤션 정본([`spec/code-conventions.md`](../spec/code-conventions.md#테스트-소유권과-가치-규율))의 15초 경고선을 넘기고 있다.

- **변경 전 기준선 3회 실측 (`09f30b3`, 65개 파일 · 2,203건 · 실패 0건 · `success=true`):**
  - 1회차: 벽시계 17.66초 / 누적 합 77.13초 (`tests/workflow/` 72.53초)
  - 2회차: 벽시계 18.16초 / 누적 합 84.30초 (`tests/workflow/` 79.53초)
  - 3회차: 벽시계 18.23초 / 누적 합 82.32초 (`tests/workflow/` 77.58초)
  - **기준선 3회 중앙값:** 벽시계 **18.16초**, 파일 누적 합 **82.32초** (`tests/workflow/` **77.58초** = 전체 누적의 94.3%), 단일 파일 3초 초과 **12개** (전부 `tests/workflow/`).
- **파일별 3회 중앙값 상위 4개(전부 이번 슬라이스 대상):**
  1. [`tests/workflow/WorkflowDiet.test.ts`](../../../tests/workflow/WorkflowDiet.test.ts): **16.27초** `[15.67, 16.27, 16.27]` (169건, 1,718줄 / UTF-8 75,204 B) — W1(변경 집합)·W2(통합 검사·전이)·W3(상태/PR)·W8(편집 잠금 훅) 네 관심사가 한 파일에 직렬로 묶여 전체 실행 시간을 결정하는 병목이 되고 있다. 특히 W8에서 이미 순수·의존성 주입(DI) 함수(`editDenialReasonForFile`)를 내보내는 [`.claude/hooks/gate-scripts.mjs`](../../../.claude/hooks/gate-scripts.mjs)를 실제 자식 프로세스로 **37회** 기동하고, W1·W2에서 불필요한 `makeRepo({ git: true })` 3회와 `verifyWith`(매개변수화 포함 13회) + 직접 호출 3회(L786·L796·L805) 합계 `makeRepo({ git: false })` 16회가 중복된다.
  2. [`tests/workflow/WfCliCostTrim.test.ts`](../../../tests/workflow/WfCliCostTrim.test.ts): **9.47초** `[8.87, 9.91, 9.47]` (32건, 479줄 / UTF-8 19,619 B) — `wf check-links` 10개 테스트가 매번 별도의 `makeRepo({ git: true })`를 **9회** 새로 생성하고, `pass review` 지문 미변경 차단 테스트(L323, 1.61초)가 지문 비교에 필요하지 않은 `git: true, gameChange: true` 저장소를 생성한다.
  3. [`tests/workflow/ClaudeMdSplit.test.ts`](../../../tests/workflow/ClaudeMdSplit.test.ts): **9.00초** `[8.09, 9.00, 9.12]` (59건, 909줄 / UTF-8 42,916 B) — 절차 문서 배달·크기 예산과 정본 선언 게이트(4.79초)가 한 파일에 묶여 파일 크기 경고선(800줄 / 40,960 B)을 초과하고, 동일한 `approve-plan` 성공(3회)·`omitDoc` 누락(2회)·`pass review` 미선언 차단(2회)과 독립 실패 케이스마다 새 샌드박스를 생성해 `runWf` 50회 · `makeSandbox` 43회가 누적된다.
  4. [`tests/workflow/WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts): **5.12초** `[4.89, 5.55, 5.12]` (33건, 810줄 / UTF-8 31,355 B) — L245–291(47줄, `/cso` 선택 전환 E2E 2건)이 `WorkflowDiet.test.ts` W2 `#12`(L1080–1117)와 핵심 시나리오가 겹친 채 별도 `git: true` 저장소 2개를 추가로 생성하고 있다.
  - (참고: 5~12위는 `GeminiThinkingContextGuard` 4.11초, `WfReviewerAndOps` 3.73초, `WfAgyHookPrPolishA` 3.69초, `BacklogTwoTier` 3.67초, `GeminiCoexistenceCore` 3.28초, `AgyChatHumanGates` 3.20초, `DocsHygiene` 3.19초, `AgyHookUxPolish` 3.04초다.)

이 상위 병목을 프로덕션 코드 변경 없이 정리·분할한 뒤 변경 전과 동일한 조건으로 3회 반복 측정 중앙값을 대조해야, 보류 중인 `F130`([`backlog-implement.md`](../backlog-implement.md) · [`2026-12-21-wf-cli-cost-trim-plan.md#5-승격-항목-상세-보존-f130`](2026-12-21-wf-cli-cost-trim-plan.md#5-승격-항목-상세-보존-f130))의 폐기·유지·보류 해제 여부를 객관적 근거로 확정할 수 있다.

### 1.2 성공 기준

1. **보안 경계 및 프로덕션 코드 무접촉:** `.claude/**`, `.agents/**`, `game/**`, `tests/**/helpers/**`, `tests/**/fixtures/**`를 1줄도 수정하지 않는다(`CSO_PATHS` 해당 0건).
2. **`WorkflowDiet.test.ts` 관심사 5분할 및 최적화:** 기존 `WorkflowDiet.test.ts`(1,718줄 / 75.2 KB / 중앙값 16.27초)를 W1+W4(`WorkflowDiet.test.ts` 유지) · W2 통합 검사(`WorkflowVerify.test.ts`) · W2 전이(`WorkflowTransition.test.ts`) · W3 상태/PR(`WorkflowStatusAndPr.test.ts`) · W8 편집 잠금 훅(`EditGateHook.test.ts`) 5개 도메인 파일로 분할한다. 5개 파일 모두 **550줄 / 25,000 B 이하**를 만족하고, W8의 `runGateHook` 프로세스 기동은 37회 → **7회**(차단·안내, `done` 차단, `qa-setup` 테스트 통과, `qa-setup` 게임 코드 차단, `implementation` 코드 통과, 상태 파일 상시 차단, `GATE_HOOK_IMPORT_ONLY=1` 직접 실행 차단)로 축소하며, 나머지 36회 정책 판정은 `editDenialReasonForFile` 단위 테스트로 100% 보존한다.
3. **`WfCliCostTrim.test.ts` 최적화:** 32건 테스트 계약과 `qaProvisional: true` 도우미 계약을 모두 유지하면서 `afterEach(cleanupSandboxes)`를 `afterAll(cleanupSandboxes)`로 전환하고, `wf check-links`의 `makeRepo({ git: true })`를 9회 → **2회**(공유 저장소 1회 + 정션 탈출 격리 1회)로, `wf check-qa`의 `makeRepo`를 6회 → **3회**(원본 복원 공유 1회 + `qaProvisional: true` 1회 + 정션 탈출 1회)로 줄이며, `pass review` 지문 미변경 차단 테스트(L323)의 불필요한 `git: true, gameChange: true`를 제거한다.
4. **`ClaudeMdSplit.test.ts` 최적화 및 2분할:** 절차 문서 정합·배달 및 크기 예산 3종(`GEMINI.md` 24 KB, 의무 독서 38,000자, 절차 문서 13,575자)은 `ClaudeMdSplit.test.ts`에 유지해 정본 [`workflow/README.md`](../workflow/README.md) 참조를 보존한다(예상 ~640줄 / ~30 KB). `#10 정본 선언 게이트`는 `CanonGate.test.ts`(예상 ~195줄 / ~9 KB)로 분리하고, 두 파일 모두 `afterAll(cleanupSandboxes)` 전환과 테스트별 복원을 적용한다. `misc-foo` 미등록 접두사 거부 계약은 삭제하지 않고 유지한다.
5. **`WfGateAndHookPolish.test.ts` 중복 E2E 검증 책임 통합:** L245–291의 고유 조건(`qaDoc: false` + 유효 `qa_skip_reason` 조합의 `pass review` 단독 전이, 실제 `pass cso` 직후 `invalidate` 연속 실행)을 `WorkflowTransition.test.ts` `#12`에 빠짐없이 이관·보강한 뒤 중복 47줄과 미사용 `runWf` import를 제거해 `WfGateAndHookPolish.test.ts`를 **800줄 이하(~763줄)**로 해소한다.
6. **15초 경고선 3회 중앙값 재측정 및 `F130` 최종 판정:** 구현 완료 후 기준선(`09f30b3`)과 동일한 유효 측정 조건으로 전체 `vitest` 연속 **3회**를 실행해 벽시계 중앙값·누적 합·파일별 중앙값 순위·원인 분해를 기록하고, §3.5의 결정 트리에 따라 `F130` 최종 판정을 확정한다.
7. **전체 회귀 통과:** `pnpm wf verify`(Biome · 타입체크 · 전체 Vitest)와 `WorkflowDiet.test.ts` W1 프로세스 금지 가드, `TestsFolderRefactor.test.ts` 4영역 가드가 모두 통과한다.

### 1.3 비목표 (범위 밖)

- [`.claude/workflow.mjs`](../../../.claude/workflow.mjs)의 함수 내보내기(`deliverAfterDispatch` 분리, `process.exit` 제거 등)나 `.claude/lib/*.mjs` 프로덕션 리팩터링은 수행하지 않는다. 이는 §3.5 재측정 결과에 따라 `F130` 보류 해제 여부가 결정된 뒤 별도 보안 경계 PR에서 다룰 영역이다.
- `.claude/hooks/gate-scripts.mjs` 및 `.agents/hooks/*.mjs` 프로덕션 훅 수정은 수행하지 않는다(`F184` 담당).
- `tests/workflow/helpers/` 아래 기존 파일 수정이나 새 도우미 파일 추가는 수행하지 않는다(`CSO_PATHS` 무접촉 유지).
- 잔여 800줄 초과 4개 테스트 파일(`AgyHookUxPolish.test.ts` 2,493줄 · `GeminiCoexistenceCore.test.ts` 1,236줄 · `HookBlockAssetMeta.test.ts` 1,043줄 · `BacklogTwoTier.test.ts` 855줄) 분할은 연속 후속 `F183c-4`에서 다룬다.

---

## 2. 대안 비교

### 2.1 최적화 접근 방식 비교 (`F130` 선행 vs 테스트 최적화 후 재측정)

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (`F130` 즉시 착수)** | `.claude/workflow.mjs`의 `process.exit`를 결과값으로 바꾸고 `deliverAfterDispatch`와 명령 핸들러를 직접 호출로 전환 | 프로덕션 CLI(1,256줄) 전면 개조와 보안 경계(`/cso`) 검토가 동반되며, 실제 병목인 직렬 대파일(`WorkflowDiet` 16.27초)·중복 `git: true`·중복 `runGateHook`을 먼저 정리하기 전이라 과잉 투자 위험이 크다. | 기각 |
| **안 B (프로덕션 무변경 최적화·분할 후 3회 중앙값으로 `F130` 판정)** | 이미 export된 `editDenialReasonForFile`로 W8 단위화 + 상위 4개 병목의 공유 저장소·중복 E2E 정리 + 도메인별 병렬 분할 후 15초 재측정 | 프로덕션·헬퍼·정본 변경 0건으로 회귀 위험이 매우 낮고, 병렬 분산과 중복 제거만으로 15초 경고선 달성이 유력하며, 미달 시에도 파일별 중앙값과 호출 횟수 분해로 `F130` 실익을 객관적으로 입증할 수 있다. | **채택** |

### 2.2 `WorkflowDiet.test.ts` 분할 단위 비교

| 대안 | 구성 | 예상 최대 파일 크기 · 실행 시간 | 판정 |
|---|---|---|---|
| **안 A (3분할)** | W1+W4+W3(`WorkflowDiet`), W2(`WorkflowVerifyAndTransition`), W8(`EditGateHook`) | W2 단독 ~730줄 / **~5.3초** — 단일 파일 3초 경고선 초과, W1+W4+W3도 ~710줄 / ~3.6초로 경계 초과 | 기각 |
| **안 B (4분할)** | W1+W4(`WorkflowDiet`), W2-verify(`WorkflowVerify`), W2-transition+W3(`WorkflowTransition`), W8(`EditGateHook`) | W2-transition+W3 ~650줄 / **~4.8초** — 단일 파일 3초 경고선 초과 | 기각 |
| **안 C (5분할, 채택)** | `WorkflowDiet`(W1+W4), `WorkflowVerify`(W2 통합 검사), `WorkflowTransition`(W2 전이·명령·레거시), `WorkflowStatusAndPr`(W3 상태/PR), `EditGateHook`(W8 편집 잠금 훅) | 모든 파일 **220~480줄 / 10~21 KB**, 예상 실행 시간 **0.5~3.0초** — 크기·속도 경고선을 모두 만족하고 `.claude/lib/{change-set,verify,transition}`·`gate-scripts` 모듈 소유권과 1:1 대칭을 이루며, 기존 코드 주석의 `WorkflowDiet.test.ts` 참조(W1·W4)가 100% 사실로 유지된다. | **채택** |

### 2.3 `ClaudeMdSplit.test.ts` 분할 · `WfGateAndHookPolish.test.ts` 통합 · PR 규모 근거

- **`ClaudeMdSplit.test.ts` (909줄 / 42.9 KB):** 정본 [`docs/development/workflow/README.md`](../workflow/README.md) 40번째 줄이 절차 문서 글자 수 상한 검사 소유 파일로 `tests/workflow/ClaudeMdSplit.test.ts`를 지목하고 있다. 따라서 `#1`~`#9`(절차 문서 정합·배달 + 크기 예산 3종, ~640줄)는 `ClaudeMdSplit.test.ts`에 유지해 정본 문서를 건드리지 않고, 성격이 독립된 `#10 정본 선언 게이트`(205줄 / 4.79초)만 `tests/workflow/CanonGate.test.ts`로 분리한다.
- **`WfGateAndHookPolish.test.ts` L245–291 (47줄):** 두 고유 조건(`qaDoc: false` + 유효 `qa_skip_reason` 조합과 `pass cso → invalidate` 연속 실행)을 `WorkflowTransition.test.ts` `#12`로 빠짐없이 이관해 검증 책임을 통합하고 중복 47줄과 미사용 `runWf` import를 제거한다. 그 결과 `WfGateAndHookPolish.test.ts`가 810줄 → **~763줄**로 800줄 경고선 아래로 내려가 `F183c-4` 분할 대상이 5개에서 4개로 줄어들고 전체 실행 시간도 ~1.7초 추가 단축된다.
- **작은 PR 원칙 예외 근거:** 테스트 파일 총 10개(수정 5개: `WorkflowDiet` · `WfCliCostTrim` · `ClaudeMdSplit` · `WfGateAndHookPolish` · `CanonDoc` 주석 1줄, 신설 5개: `WorkflowVerify` · `WorkflowTransition` · `WorkflowStatusAndPr` · `EditGateHook` · `CanonGate`)가 변경되어 일반 기준(핵심 변경 5~8개)을 소폭 넘지만, ① 프로덕션·헬퍼·정본 변경이 **0건**이고, ② 신설 5개 파일은 기존 코드의 관심사별 이동이 대부분이며, ③ 실제 로직 수정(W8 단위화, 공유 저장소·복원 훅 전환, 중복 E2E 정리)은 약 **200줄** 수준이다. `F183c-1`(테스트 12개 파일, 단일 관심사) 선례와 동일하게 상위 병목 최적화와 `F130` 실측 판정을 하나의 완결된 PR로 묶는다.

---

## 3. 상세 최적화 및 분할 설계

### 3.1 `WorkflowDiet.test.ts` 5개 도메인 분할 및 최적화 (W1·W2·W3·W4·W8)

> **쉬운 풀이:** 1,718줄짜리 거대한 `WorkflowDiet.test.ts`를 변경 집합·통합 검사·상태 전이·PR/상태 출력·편집 잠금 훅 다섯 파일로 쪼개 Vitest가 동시에 돌리게 한다. 동시에 편집 잠금 훅을 37번씩 프로세스로 띄우던 부분을 직접 함수 호출과 핵심 배선 스모크 7건으로 재편하고, 공유 저장소의 Git·임시 파일 복원을 명시해 순서에 흔들리지 않으면서 실행 시간을 대폭 낮춘다.

`tests/workflow/helpers/`를 건드리지 않아 `CSO_PATHS` 무접촉을 유지하므로, 각 파일에서 필요한 소형 헬퍼(`SANDBOX`, `statePath`, `stateOf`, `patchState`, `sharedRepo` 등 10~25줄)는 해당 파일 내부에 둔다. 모든 분할 파일의 임시 폴더 정리는 **`afterAll(cleanupSandboxes)`**로 통일한다.

#### 파일 1: [`tests/workflow/WorkflowDiet.test.ts`](../../../tests/workflow/WorkflowDiet.test.ts) (유지 — W1 변경 집합·적용 판정·가드 + W4 단일 진실, ~475줄 / ~20.5 KB)
- **유지 블록:** `#1 collectChangeSet` · `#2 변경 집합 불가 시 전체 적용` · `#3 applicableGates` · `#4 폴더 경계` · `#5 csoBaseUsable` · `#6 파일 내용 가드` · `#7 W4 판정 코드 단일 위치`.
- **기존 주석 정합성 보존:** `.claude/lib/change-set.mjs`(L40, L95), `.claude/lib/phases.mjs`(L10), `WfSandboxCore.ts`(L532), `WfCliRunner.ts`(L174)가 가리키는 W1·W4 가드가 이 파일에 그대로 남는다. 파일 상단 JSDoc만 W1·W4 소유 및 W2·W3·W8 분할 파일 안내로 갱신한다.
- **최적화 (`git: true` 1회 / -0.67초 절감 및 격리 보강):** `#1 collectChangeSet`을 `describe.sequential`로 명시하고, 첫 번째 빈 변경 집합 테스트 바로 다음에 기존 `#1` L222(상태 파일·untracked `.meta` 제외)와 `#3` L363(`추적하지 않는 .meta만` 적용 판정 4종 `false`)을 통합 실행한다. 단, `try/finally` 안에서 `fs.rmSync(path.join(repo(), 'game/assets/art/a.png.meta'), { force: true })`로 임시 `.meta`를 반드시 삭제하고 상태 파일은 `beforeEach`가 복원하므로, 다른 `docs/` 변경이 섞이기 전 순수 "추적하지 않는 `.meta`만" 조건을 문자 그대로 보존하면서 후속 테스트로의 잔존을 막는다.

#### 파일 2: `tests/workflow/WorkflowVerify.test.ts` (신설 — W2 통합 검사 `verify.mjs` 단위 + E2E, ~330줄 / ~15 KB)
- **이관 블록:** `#8 W2 — runVerify: 통합 검사` (19건) · `#14 W2 — E2E: 통합 검사를 실제로 돌린다` (6건).
- **최적화 1 (`makeRepo` 16회 → 0회):** `#8`의 `verifyWith` 호출 13회(매개변수화 포함)와 직접 `makeRepo({ git: false })` 호출 3회(L786 · L796 · L805) 합계 16회는 모두 `fakeSpawn`을 주입하며 `game/temp/tsconfig.cocos.json`이 없는 빈 폴더(`logic-only`)에서만 동작한다. 이를 `beforeAll`에서 만든 빈 임시 폴더 1개(`fs.mkdtempSync(path.join(os.tmpdir(), 'wf-verify-unit-'))`, `afterAll`에서 `fs.rmSync(..., { recursive: true, force: true })`)로 대체한다.
- **최적화 2 (`#14 verify` 3-phase 루프 `makeRepo` 3회 → 1회):** `implementation` · `verification` · `user-verification` 세 단계를 순회하는 `verify` E2E 테스트에서 `readyRepo({ phase, git: false })`를 3번 새로 만드는 대신, `makeRepo({ git: false })` 1개를 만들고 반복마다 `patchState(repo, { ...READY, phase, qa_doc_fingerprint: 'q' })`로 상태만 전환해 3단계 E2E 계약과 상태 비변경 검증을 100% 유지한다.

#### 파일 3: `tests/workflow/WorkflowTransition.test.ts` (신설 — W2 전이 판정 `transition.mjs` 단위 + 명령·레거시 E2E, ~375줄 / ~16.5 KB)
- **이관 블록:** `#9 decideTransition` (13건) · `#10 qaRequired` (4건) · `#11 csoGuideLine` (1건) · `#12 명령: pass · invalidate · skip-qa · verify` (10건) · `#13 옛 형식 상태 파일` (4건).
- **최적화 1 (`#12` `csoRepo` 재사용 및 `WfGateAndHookPolish` 고유 계약 100% 이관):**
  - `csoRepo`를 `makeRepo({ csoApplicable: true, qaDoc: false, git: true })`로 생성한다(`csoRepo`의 다른 테스트 3건인 `pass cso`, `invalidate`, 리베이스 `invalidate`는 QA 문서를 읽지 않는다).
  - L1110(`pass review` 단독 전이)이 별도 `makeRepo({ csoApplicable: true, git: true })`를 생성하던 것을 `csoRepo()`로 교체하고, `patchState(repo, { qa_skip_reason: '도구 변경만', canon_skip_reason: '없음' })`을 설정해 **`qaDoc: false` + 유효 `qa_skip_reason` + `csoApplicable: true` + `pass review` 단독 전이** 계약을 검증하며 `phase === 'user-verification'`, `code_review_clean === true`, `cso_done === false`를 모두 단언한다(기본 `qaDoc` 존재 상태의 `pass review` 전이는 `ClaudeMdSplit` L184 · `CanonGate` L714/L729가 별도 검증한다).
  - L1080(`pass cso` 단독 실행)에서 `phase === 'verification'`, `cso_done === true`, `cso_commit === head`(길이 ≥ 7)를 검증한 직후 **같은 저장소에서 실제 `invalidate`를 연속 실행**해 `cso_done === false` · `cso_commit === head` 보존 계약을 검증한다. 기존 L1091의 `HEAD~1` `base` 주입 `--diff --base` 및 `ts_check_scope` 유지 검증도 그대로 둔다.
- **최적화 2 (`#12` `qaSetupRepo` 재사용 — `git: true` 1회 / ~0.5초 절감):** L1071(`/cso` 해당 없을 때 `pass cso`)이 별도 `makeRepo({ git: true })`를 생성하던 것을 기존 비-CSO 공유 저장소 `qaSetupRepo()`로 교체하고 `patchState(repo, { phase: 'verification' })` 후 실행한다.
- **파괴적 Git 테스트 복원 (순서 의존 제거):** `csoRepo`의 리베이스 테스트(L1119)와 `qaSetupRepo`의 `origin/main` 삭제 테스트(L1153)는 `beforeAll`에서 기록해 둔 초기 `HEAD`와 `refs/remotes/origin/main` SHA를 `try/finally`에서 복원(`git(repo, 'reset', '--hard', '--quiet', origHead)` · `git(repo, 'update-ref', 'refs/remotes/origin/main', origMain)`)한다. `ALLOWED_GIT`에 `reset`과 `update-ref`가 이미 포함되어 있어 헬퍼 수정 없이 순서 의존을 완전히 없앤다.
- **최적화 3 (`#13` 옛 형식 상태 파일 `makeRepo` 4회 → 2회):** `qaDoc: false`가 필요한 두 테스트(`ready-impl`, `pass`)를 1개 `git: false` 공유 저장소(`beforeEach` 상태 복원 + `patchState`)로, `qaDoc`이 있는 두 테스트(`status` 레거시 파일 복사, `invalidate`)를 1개 `git: false` 공유 저장소(`beforeEach` 상태 복원)로 정리한다.

#### 파일 4: `tests/workflow/WorkflowStatusAndPr.test.ts` (신설 — W3 `approve-pr` · `status` · `check-meta`, ~275줄 / ~12.5 KB)
- **이관 블록:** `#15 approvePrDecision` (7건) · `#16 formatGateLines` (4건) · `#17 명령: status · approve-pr · check-meta` (8건).
- **최적화 및 복원 (`#17` `git: false` 4회 → 1회):** `git: false` 4개 테스트(`status` 마지막 줄, 비-git `status`, 비-git `approve-pr` 거부, 알 수 없는 명령)는 단일 공유 저장소 `noGitRepo`(`beforeEach` 상태 복원 + `patchState`)를 사용한다. `uvRepo`의 `check-meta` 테스트(L1533, 자산 커밋 및 `origin/main` 이동)도 `try/finally`로 초기 `HEAD`·`origin/main`을 복원해 순서 의존을 없앤다.

#### 파일 5: `tests/workflow/EditGateHook.test.ts` (신설 — W8 편집 잠금 훅 `.claude/hooks/gate-scripts.mjs`, ~230줄 / ~10 KB)
- **이관 블록:** `#18 editablePhasesFor` (38건) · `#19 편집 잠금 훅` (단위화 + CLI 배선 스모크 7건 분리) · `#20 status 편집 가능 표시` (3건).
- **최적화 1 (W8 `#19` 단위화 — `runGateHook` 37회 → 7회, -30 프로세스):**
  - `beforeAll`에서 빈 임시 디렉터리 1개(`fs.mkdtempSync(path.join(os.tmpdir(), 'wf-edit-gate-'))`, `afterAll` 정리)를 `unitRoot`로 만들고, 이미 `.claude/hooks/gate-scripts.mjs`가 export 중인 `editDenialReasonForFile(unitRoot, targetPath, () => phase)`를 직접 호출해 기존 36회 정책 판정 전수를 단위 매트릭스로 검증한다(`planning`/`user-verification`/`pr-ready`/`done` × 4종 = 16건, `qa-setup` × 4종 = 4건, `implementation`/`verification` × 4종 = 8건, 비코드·`os.tmpdir()` 외부 2건, 대소문자 변형 3건, 절대 경로 1건, 상태 파일 `implementation` 상시 차단 1건, 차단 안내 문구 1건).
  - 실제 Node 프로세스 스모크(`runGateHook`)는 `gate-scripts.mjs`의 실제 `loadPhase()` 상태 읽기 · stdin 입력 전달 · JSON `permissionDecision: 'deny'` 프로토콜 · `isDirectExecution()` 진입 가드를 검증하는 **7건**을 유지한다(`repoAt` 7개 → 4개: `user-verification` · `done` · `qa-setup` · `implementation`):
    1. 잠긴 phase(`user-verification`) 코드 차단 + 안내 문구(`user-verification`, `사용자에게 알리`) 확인
    2. `done` phase 코드 차단 확인 (`done` 상태 파일 해석 배선)
    3. `qa-setup` 테스트 파일(`tests/workflow/Demo.test.ts`) 통과(`null`) 확인 (`TEST_EDITABLE_PHASES` 허용 배선)
    4. `qa-setup` 게임 코드(`game/assets/scripts/Player.ts`) 차단 확인 (`TEST_EDITABLE_PHASES` 대 `EDITABLE_PHASES` 경계 배선)
    5. `implementation` 게임 코드 통과(`null`) 확인 (`EDITABLE_PHASES` 허용 배선)
    6. `implementation` 상태 파일(`.claude/workflow-state.json`) 상시 차단 확인
    7. `GATE_HOOK_IMPORT_ONLY=1` 환경변수가 켜져 있어도 직접 실행 시 차단 확인 (`try/finally` 정리)
- **최적화 2 (`#20 status` 편집 가능 표시 `makeRepo` 3회 → 1회):** `git: false` 저장소 1개에 `patchState`로 `implementation` · `qa-setup` · `user-verification` 세 phase를 전환하며 `runWf(repo, ['status'])` 출력을 확인한다.

### 3.2 `WfCliCostTrim.test.ts` 공유 저장소 전환 및 불필요 `git: true` 제거

> **쉬운 풀이:** `wf check-links` 테스트들이 매번 새 임시 git 저장소를 9번씩 만들던 구조를 공유 저장소 1개로 합치고, 각 테스트가 만든 개별 파일만 지운 뒤 `git reset --hard`로 기준 추적 문서를 복원한다. 또 임시 폴더 삭제 시점을 `afterEach`에서 `afterAll`로 옮겨 공유 저장소가 첫 테스트 뒤에 사라지지 않게 한다.

대상 파일: [`tests/workflow/WfCliCostTrim.test.ts`](../../../tests/workflow/WfCliCostTrim.test.ts) (479줄 유지, 32건 계약 100% 보존)

1. **정리 훅 전환 (필수):** 파일 상단 L47의 `afterEach(cleanupSandboxes)`를 **`afterAll(cleanupSandboxes)`**로 전환해 `beforeAll` 공유 저장소가 파일 종료 전까지 유지되게 한다.
2. **`#3 wf check-links` (`makeRepo({ git: true })` 9회 → 2회, 예상 -3.5~4.0초):**
   - `beforeAll`에서 공유 git 저장소 1개(`sharedLinksRepo = makeRepo({ phase: 'verification', git: true })`)를 만든다.
   - `writeTracked` 대신 공유 저장소 전용 래퍼 `stageTempFile(rel, content)`가 생성한 파일 경로를 `createdFiles` 배열에 기록한다.
   - `afterEach`에서 ① 먼저 `git(sharedLinksRepo, 'reset', '--hard', '--quiet', 'HEAD')`를 실행해 인덱스 및 스테이징된 임시 파일을 되돌리고 기본 추적 문서(`docs/development/sessions/2026-01-01-demo-plan.md` 포함)를 원복하며, ② `git add` 이전 실패로 남을 수 있는 `createdFiles`의 **개별 파일만** `fs.rmSync(..., { force: true })`로 정리하고, 테스트 전용 신규 빈 디렉터리(`docs/decisions` · `docs/development/spec`)만 비어 있을 때 제거한다(**기준 파일이 있는 `docs/development/sessions` 디렉터리 자체는 절대 삭제하지 않는다**). ③ 정리 직후 `fs.existsSync(path.join(sharedLinksRepo, 'docs/development/sessions/2026-01-01-demo-plan.md'))`를 단언해 기준 추적 파일 복원을 보장한다.
   - `sharedLinksRepo`를 사용하는 8개 테스트: 정상 통과, 깨진 링크 차단, 표시 텍스트 불일치 차단, 정본→세션 역참조 독립 차단(`표시 텍스트` 미포함 확인), 하위 디렉터리(`runWfFromSubdir`) 실행 차단, `..notes.md` 오탐 없음, 폐지된 `docs/decisions/` 차단, 삭제 후 미스테이징 `ENOENT` 차단.
   - **정션 안전 격리:** 심볼릭 링크·정션 탈출 테스트(L216–232)는 Windows 정션에 `git reset --hard`를 적용하지 않도록 별도 `makeRepo({ phase: 'verification', git: true })` 1개로 격리 유지한다. 비-git 차단 테스트(L242–247)는 기존대로 `makeRepo({ phase: 'verification', git: false })`를 유지한다.
3. **`#4 wf check-qa 및 pass review` (`git: true` 1회 제거 + `makeRepo` 6회 → 3회, 예상 -1.5초):**
   - **L323 (`invalidate` 뒤 QA 지문 미변경 차단, 현재 1.61초):** `workflow.mjs`의 `pass`와 `invalidate`는 먼저 `changeContext()`를 호출하지만, 이 테스트는 `qa_skip_reason`을 설정하지 않으므로 `transition.mjs`의 `qaRequired()`가 변경 집합 결과와 무관하게 `no-skip`으로 `required: true`를 반환하고, 이후 `qaDocClean()`의 지문 비교는 디스크의 QA 문서 해시만 사용한다. `git: true, gameChange: true` 조건에서 `pass review`가 QA 문서를 요구하는 계약은 `WorkflowVerify.test.ts` `#14`(L1274)가 별도로 유지하고 있으므로, L323은 지문 비교 계약 전용으로 `git: true, gameChange: true`를 제거해 `git: false`로 전환한다.
   - **L260–298 (`check-qa` 정상 + 위반 3종 공유, `qaProvisional` 독립 보존):**
     - `beforeAll`에서 `sharedQaRepo = makeRepo({ phase: 'verification' })` 1개를 만들고 원본 `docs/qa/demo-test.md` 내용을 메모리에 보관한 뒤, **`beforeEach`에서 원본 QA 문서를 복원**해 기본 보강 스텁 통과 · 자동 검증 절 누락 · 미체크 항목 · 통과 근거 누락 4개 테스트의 순서 의존성을 완전히 제거한다.
     - `qaProvisional: true` 테스트(L270)는 `makeRepo({ phase: 'verification', qaProvisional: true })` 도우미 스텁 생성 계약 자체를 검증하므로 별도 `makeRepo` 1개로 그대로 유지한다.
     - `docs/qa/` 정션 탈출 테스트(L300–318)도 별도 `makeRepo({ phase: 'verification', qaDoc: false })`로 안전 격리한다.

### 3.3 `ClaudeMdSplit.test.ts` 최적화 및 `CanonGate.test.ts` 분리

> **쉬운 풀이:** 909줄로 크기 경고선을 넘긴 `ClaudeMdSplit.test.ts`에서 정본 선언 게이트 테스트(4.79초)를 `CanonGate.test.ts`로 떼어 내 병렬로 돌린다. 두 파일 모두 임시 폴더 정리를 `afterAll`로 바꾸고 테스트별 상태·문서 복원을 넣어 순서에 기대지 않으면서 중복 CLI 기동과 임시 폴더 생성을 줄인다.

#### 파일 1: [`tests/workflow/ClaudeMdSplit.test.ts`](../../../tests/workflow/ClaudeMdSplit.test.ts) (유지 — `#1`~`#9` 절차 문서 정합·배달·크기 예산 3종, ~645줄 / ~30.5 KB)
- **정리 훅 전환 (필수):** L110의 `afterEach(cleanupSandboxes)`를 **`afterAll(cleanupSandboxes)`**로 전환한다.
- **단일 진실 예산·정본 참조 보존:** `#7 GEMINI.md 24 KB 상한`, `#8 의무 독서 예산 38,000자`, `#9 절차 문서 글자 수 상한 13,575자`는 원형 그대로 유지한다([`docs/development/workflow/README.md`](../workflow/README.md) 40번째 줄의 소유 파일 참조 유지).
- **최적화 1 (`#3 배달 — 전이 시점`, `runWf` 3회 → 1회):** `approve-plan` 성공을 완전히 동일 조건으로 3번 반복 실행하는 L131(본문 배달) · L143(경로/상태줄 순서) · L157(`docs_delivered` 기록)을 하위 `describe('approve-plan 성공 배달')`로 묶고 `beforeAll`에서 `makeSandbox({ phase: 'planning' })` + `runWf(box, ['approve-plan'])`를 1회만 실행해 3개 `it`이 결과를 공유한다.
- **최적화 2 (`#4 배달 — 반복 배달 차등`, `makeSandbox` 4회 → 3회):** `invalidate` 첫 배달(L243)과 두 번째 제목만 배달(L251)을 같은 `verification` 샌드박스 1개에서 연속 2회 실행으로 검증해(`docsDelivered: []` → 1회차 전문 + `docs_delivered` 기록 → 2회차 제목만) `makeSandbox` 1회를 줄인다.
- **최적화 3 (`#5 배달 — 읽기 전용 재출력`, `makeSandbox` 4회 → 1회):** `beforeAll` 기본 샌드박스 1개에서 `beforeEach` 상태 초기화 + 테스트별 상태 JSON 덮어쓰기로 `steps` · `steps pr-ready` · `status` · `status done` 4건을 순서 비의존으로 실행한다.
- **최적화 4 (`#6 배달 — 누락 처리`, `makeSandbox` 10회 → 7회, `runWf` 10회 → 9회):**
  - L328과 L340이 동일한 `makeSandbox({ phase: 'planning', omitDoc: 'qa-setup' })` + `approve-plan`을 중복 실행하므로, L328에 `expect(stderr).toContain('디렉터리는 있으나 이 파일만 없음')`을 통합하고 L340은 `omitDir: true`의 `절차 문서 디렉터리 자체가 없음` 구분을 검증한다.
  - 정상 `check-docs`(L384), 커맨드 목록 `runWf([])`(L401), 상태 파일 삭제 뒤 `steps verification`(L374)은 기본 샌드박스 1개를 공유하되, `beforeAll`에서 원본 상태 JSON을 메모리에 보관하고 **`beforeEach`에서 상태 파일 존재·내용을 복원**해 어떤 순서로 실행해도 통과하게 한다.

#### 파일 2: `tests/workflow/CanonGate.test.ts` (신설 — `#10 정본 선언 게이트`, ~200줄 / ~9 KB)
- `ClaudeMdSplit.test.ts`의 `SPEC_README`와 `#10 정본 선언 게이트`(L705–909)를 이전하고, `afterAll(cleanupSandboxes)`를 등록한다. [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts) L5 주석(`ClaudeMdSplit.test.ts` → `CanonGate.test.ts`)도 함께 갱신한다.
- **최적화 및 순서 비의존 복원 (`makeSandbox` 15회 → 6회[공유 3 + 독립 3], `runWf` 22회 → 21회):**
  1. **L706 + L714 통합 (`runWf` -1, `makeSandbox` -1):** L714의 첫 번째 `runWf(['pass', 'review'])` 호출이 L706과 완전히 동일한 조건이므로, 첫 호출 결과에서 `status === 1` · `stderr.toContain('정본 갱신 여부가 선언되지 않았습니다')` · `phase === 'verification'` · `code_review_clean === true`를 모두 단언한 뒤 `canon-skip` → `pass review` 전이를 이어서 검증한다.
  2. **L766(`misc-foo` 미등록 접두사 거부) 계약 유지:** 미등록 접두사(`misc-foo`)와 `--design` 교차 접두사(`code-x --design`, `art-x`)는 서로 다른 CLI 입력 계약이므로 L766을 삭제하지 않고 그대로 유지하되, 아래 공유 `implementation` 실패 샌드박스에서 실행한다.
  3. **공유 샌드박스 3개 + 독립 샌드박스 3개 (총 6개, 순서 의존 0건):**
     - **공유 1 (`verification` 실패 3건):** `canon-done` 없는 파일 · `canon-skip` 빈 사유 · `canon-done` 레포 밖 3종(`beforeEach`에서 초기 상태 JSON 복원).
     - **공유 2 (`implementation` `canon` 실패 5건):** `misc-foo` 미등록 접두사 거부 · 인덱스 없을 때 미생성 거부 · `--design` 교차 접두사 거부 · 질문 줄바꿈 거부 · 기존 문서 덮어쓰기 거부. **`beforeEach`에서 상태 JSON을 복원하고 `docs/development/spec`과 `docs/design/spec`을 정리**한 뒤, 각 테스트가 필요한 경우에만 `README.md`·기존 문서를 생성해 순서 의존을 완전히 제거한다.
     - **공유 3 (`canon` 성공 3건):** 개발 정본 생성·등재(`game-combat`), 디자인 정본 생성·등재(`ui-flow --design`), 재실행 멱등성(`code-x`). **`beforeEach`에서 상태 JSON을 복원하고 `docs/development/spec`·`docs/design/spec`을 깨끗이 초기화**한 뒤 각 테스트가 자신의 `README.md`를 세팅한다.
     - **독립 3개:** `pass review` 미선언 차단→`canon-skip`→전이(L706+L714 통합), `canon-done`→`pass review` 전이(L729), `invalidate` 정본 선언 초기화(L752).

### 3.4 `WfGateAndHookPolish.test.ts` 중복 E2E 제거 및 검증 책임 통합

> **쉬운 풀이:** `WorkflowTransition.test.ts`와 겹치는 `/cso` 선택 전환 E2E 47줄을 빼내되, `qaDoc: false` 생략 조합과 `pass cso → invalidate` 연속 실행 계약은 `WorkflowTransition.test.ts`에 그대로 옮겨 담아 검증 공백 없이 `WfGateAndHookPolish.test.ts`를 800줄 이하로 낮춘다.

- 대상 파일: [`tests/workflow/WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts) (현재 **810줄 / 31,355 B**) L245–291 (`workflow.mjs E2E — /cso 선택 전환 동작` `describe`, 2개 `it`).
- 이관 확인표 (계약 유실 0건):
  - L251–265 (`csoApplicable: true` + `qaDoc: false` + 유효 `qa_skip_reason`에서 `pass review` 단독 전이 → `phase='user-verification'`, `code_review_clean=true`, `cso_done=false`) → `WorkflowTransition.test.ts` `#12` `csoRepo`(L1110)로 100% 이관.
  - L267–290 (`pass cso` 단독 → `phase='verification'`, `cso_done=true`, `cso_commit` 길이 ≥ 7, 직후 `invalidate` 연속 실행 → `cso_done=false`, `cso_commit` 보존) → `WorkflowTransition.test.ts` `#12` `csoRepo`(L1080)로 100% 이관.
- 동반 정리:
  - L7–8 상단 JSDoc의 `workflow.mjs E2E` 불릿 제거.
  - L38의 미사용 `runWf` import 제거 (`stateOf`·`makeRepo`는 L312–798에서 계속 사용하므로 유지).
- 결과: `WfGateAndHookPolish.test.ts` **810줄 → ~763줄**(800줄 경고선 해소), `next-up.md` `§0`의 `F183c-4` 설명에서도 `WfGateAndHookPolish`를 제외한다.

### 3.5 3회 중앙값 재측정 절차 및 `F130` 최종 판정 결정 트리

> **쉬운 풀이:** 최적화와 분할을 마친 뒤 변경 전 기준선과 똑같은 조건으로 전체 테스트를 세 번 연속 재어 벽시계와 파일별 중앙값을 구한다. 15초 이하가 나오면 대규모 CLI 개조(`F130`)를 폐기하되 3초를 넘는 개별 파일은 따로 기록하고, 15초를 넘으면 실제 병목 원인을 호출 횟수까지 분해해 보류 해제·연기·유지를 결정한다.

1. **유효 측정 3회 채택 기준 (변경 전 기준선과 동일 조건):**
   - 동일 터미널·워크스페이스·Vitest 기본 워커 설정·비캐시 실행(`pnpm exec vitest run --reporter=json --outputFile=<scratch 경로>`)으로 연속 실행한다.
   - 각 회차가 ① 종료 코드 `0`, ② JSON `success === true`, ③ `numFailedTests === 0`, ④ 예상 전체 테스트 수(계약 유실 대조 결과와 일치)를 모두 만족할 때만 유효 회차로 채택한다.
   - 유효 3회 JSON에서 벽시계(`Stopwatch`) · 전체 누적 합 · `tests/workflow/` 누적 합의 **3회 중앙값**을 구하고, 전체 파일별 소요 시간을 모두 수집해 **각 파일의 3회 중앙값**을 계산한 뒤 내림차순 정렬해 상위 5개 파일 및 3.0초 초과 파일 목록을 확정한다.
2. **병목 원인 분해 기준 (파일 순위만으로 단정 금지):**
   - 3.0초를 초과하는 잔여 파일 또는 15.0초 초과 시의 상위 5개 파일에 대해, 파일 실행 시간만으로 `runWf` 병목을 단정하지 않고 해당 파일의 ① `runWf` 호출 횟수, ② `makeRepo({ git: true })` 및 직접 `git()` 횟수, ③ 훅 프로세스(`runGateHook` · `runAgy*Hook`) 횟수를 함께 집계해 실제 지배 원인을 입증한다.
3. **사전 확정 결정 트리:**

| 3회 중앙값 결과 | 원인 분해 결과 | `F130` 최종 판정 및 후속 처리 (`pr-ready` 상태 확정) |
|---|---|---|
| **벽시계 ≤ 15.0초** | 15초 경고선 달성 | **`F130` 폐기 확정.** [`backlog-implement.md`](../backlog-implement.md)에서 `F130` 행을 제거하고 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 상단에 변경 전/후 3회 실측값·중앙값과 함께 폐기 기록을 남긴다. 단, 단일 파일 중앙값이 **3.0초를 초과하는 잔여 파일**이 있으면 목록·원인 분해·후속 조치(`F183c-4` 분할 대상 여부 등)를 이 계획 문서에 함께 기록한다. |
| **벽시계 > 15.0초** | 상위 병목의 지배 원인이 `workflow.mjs` CLI(`runWf`) 프로세스 기동으로 수치 입증됨 (`git: true`·훅 기동 비중 제외) | **`F130` 보류 해제 → `열림` (우선 `중` 또는 `낮음`).** `backlog-implement.md`의 `F130` 상태를 3회 실측·원인 분해와 함께 갱신하고, `P-3a` 대비 착수 순서는 `user-verification`에서 사용자 확인을 받는다. |
| **벽시계 > 15.0초** | 최장 병목이 `F183c-4` 미분할 대형 파일(`AgyHookUxPolish` · `BacklogTwoTier` · `GeminiCoexistenceCore` · `HookBlockAssetMeta`)로 입증됨 | `backlog-implement.md`의 `F130` 보류 조건을 `보류(F183c-4 분할 완료 후 최종 판정)`으로 현행화하고 3회 실측·원인 분해를 이 계획 문서에 남긴다. |
| **벽시계 > 15.0초** | 상위 파일이 CLI·훅·Git·기타로 **혼합**되거나 단일 지배 원인이 불명확함 | **`F130` 보류 유지(기본 분기).** `backlog-implement.md` 보류 행에 3회 실측과 파일별 원인 분해를 남기고, `user-verification`에서 사용자와 추가 최적화 방향을 결정한다. |

---

## 4. 변경 파일 목록 및 단계별 작업 흐름

| 단계 | 파일 | 작업 | 예상 규모 |
|---|---|---|---|
| `planning` | `docs/development/sessions/2026-12-24-f183c-3-workflow-diet-and-f130-plan.md` | 신규 — 이 계획 문서 | 신규 |
| `implementation` | `tests/workflow/WorkflowDiet.test.ts` | 수정 — W1+W4만 유지, W1 untracked `.meta` 통합(`try/finally` 정리), 상단 JSDoc 갱신 | ~475줄 / ~20.5 KB (1,718줄에서 축소) |
| `implementation` | `tests/workflow/WorkflowVerify.test.ts` | 신규 — W2 통합 검사 단위(`makeRepo` 16→0) + E2E(`verify` repo 3→1) | ~330줄 / ~15 KB |
| `implementation` | `tests/workflow/WorkflowTransition.test.ts` | 신규 — W2 전이 단위 + 명령(`csoRepo`/`qaSetupRepo` 재사용·`WfGateAndHookPolish` 고유 계약 이관·파괴적 Git 복원) + 레거시 | ~375줄 / ~16.5 KB |
| `implementation` | `tests/workflow/WorkflowStatusAndPr.test.ts` | 신규 — W3 `approve-pr` · `status` · `check-meta`(`git: false` 4→1 · `uvRepo` 복원) | ~275줄 / ~12.5 KB |
| `implementation` | `tests/workflow/EditGateHook.test.ts` | 신규 — W8 `editablePhasesFor` + `editDenialReasonForFile` 단위 36회 + `runGateHook` 스모크 7회 + `status` | ~230줄 / ~10 KB |
| `implementation` | `tests/workflow/WfCliCostTrim.test.ts` | 수정 — `afterAll` 전환, `check-links` `git: true` 9→2(개별 파일 정리 + 기준 파일 복원 단언), `check-qa` repo 6→3(원본 복원 + `qaProvisional` 독립), L323 `git: false` | ~485줄 / ~20 KB |
| `implementation` | `tests/workflow/ClaudeMdSplit.test.ts` | 수정 — `afterAll` 전환, `#1`~`#9` 유지, 중복 `approve-plan`/`omitDoc`·읽기 전용 공유·상태 파일 복원 | ~645줄 / ~30.5 KB (909줄에서 축소) |
| `implementation` | `tests/workflow/CanonGate.test.ts` | 신규 — `#10 정본 선언 게이트` 분리(`afterAll`, `misc-foo` 유지, 공유 3 + 독립 3 = 6개 샌드박스, 테스트별 복원) | ~200줄 / ~9 KB |
| `implementation` | `tests/workflow/CanonDoc.test.ts` | 수정 — L5 주석(`ClaudeMdSplit.test.ts` → `CanonGate.test.ts`) 1줄 갱신 | 1줄 |
| `implementation` | `tests/workflow/WfGateAndHookPolish.test.ts` | 수정 — L245–291 중복 `/cso` 선택 전환 E2E 47줄·JSDoc 2줄·미사용 `runWf` import 제거 | ~763줄 / ~29.5 KB (810줄에서 축소) |
| `pr-ready` | `docs/development/next-up.md` | 수정(`pr-ready`) — `F183c-3` 제거, `F183c-4` `대기` → `열림` 전환 및 `WfGateAndHookPolish` 제외 반영 | 상태 확정 |
| `pr-ready` | `docs/development/backlog-implement.md` | 수정(`pr-ready`) — `F130` 판정 결과 반영(폐기 시 행 삭제, 보류 해제/유지 시 상태·수치 갱신) | 상태 확정 |
| `pr-ready` | `docs/development/backlog-implement-archive.md` | 수정(`pr-ready`) — `F183c-3` 완료 1줄 이관 (+ `F130` 폐기 확정 시 폐기 1줄 이관) | 상태 확정 |

### `qa-setup` 생략 및 진입 절차

이 슬라이스는 신규 프로덕션 로직이나 `game/**` 변경 없이 기존 테스트 파일의 중복 E2E 축소·의존성 주입 단위화·관심사 분할과 실측 판정만 수행한다(`F183c-1`과 동일한 리팩터링 전용 경로).

1. `node .claude/workflow.mjs skip-qa "워크플로 테스트 병목 최적화·분할 및 F130 재평가 전용(game/** 변경 없음)"`
2. `node .claude/workflow.mjs skip-test "신규 프로덕션 로직 없음 — 기존 워크플로 테스트의 중복 E2E 축소·DI 단위화·관심사 분할 전용"`
3. `pnpm wf ready-impl`로 `implementation`에 진입한다.

---

## 5. 수동 확인 체크리스트 (`skip-qa` 대체)

`game/**` 변경이 없으므로 QA 문서 대신 검증 단계에서 아래 항목을 확인한다.

1. [x] 파일 크기 2단 기준 실측 확인:
   - `WorkflowDiet` 5분할 파일(`WorkflowDiet.test.ts`, `WorkflowVerify.test.ts`, `WorkflowTransition.test.ts`, `WorkflowStatusAndPr.test.ts`, `EditGateHook.test.ts`)이 모두 **550줄 이하 및 UTF-8 25,000 B 이하**인지 확인한다. (최종 실측: 485L/20,567B · 437L/18,024B · 460L/19,091B · 335L/13,204B · 240L/8,687B)
   - 나머지 수정·신설 파일(`WfCliCostTrim.test.ts`, `ClaudeMdSplit.test.ts`, `CanonGate.test.ts`, `CanonDoc.test.ts`, `WfGateAndHookPolish.test.ts`)이 모두 **800줄 이하 및 UTF-8 40,960 B 이하**인지 확인한다. (최종 실측: 514L/20,733B · 707L/32,066B · 268L/11,014B · 549L/22,641B · 762L/29,332B)
2. [x] `git diff --name-only origin/main` 기준 `.claude/**` · `.agents/**` · `game/**` · `tests/**/helpers/**` · `tests/**/fixtures/**` 변경이 **0건**(`CSO_PATHS` 해당 없음)인지 확인한다. (자동 제외 상태 파일 `.claude/workflow-state.json` 외 전부 `tests/workflow/*.test.ts` 및 계획·리뷰 문서)
3. [x] 공유 저장소 정리·복원 검증: `WfCliCostTrim` · `ClaudeMdSplit` · `CanonGate` · `WorkflowDiet` 5분할 파일 전부 `afterAll(cleanupSandboxes)`를 사용하며, `sharedLinksRepo` 정리 후 기준 추적 문서(`2026-01-01-demo-plan.md`)가 보존되고 파괴적 Git·파일 변경 테스트가 `try/finally` 또는 `beforeEach`/`afterEach` 복원으로 순서 비의존 동작하는지 확인한다. (1차 리뷰 I1·I2 반영: `ClaudeMdSplit` 반복 배달 단일 `it` 통합, `WorkflowDiet` W1 `#1` `afterEach` Git 작업 트리·인덱스·미추적 파일 복원 및 `--sequence.shuffle` 7/7 통과)
4. [x] 테스트 계약 유실 대조: `WorkflowDiet` 5분할 합계 · `WfCliCostTrim`(32건, `qaProvisional: true` 포함) · `ClaudeMdSplit`+`CanonGate`(`misc-foo` 포함) · `WfGateAndHookPolish`(`qaDoc: false` + `qa_skip_reason` 및 `pass cso → invalidate` 연속 실행 이관)의 기존 단언이 누락 없이 통과하고, `EditGateHook.test.ts`의 프로세스 스모크 7건(`done` 차단 · `qa-setup` 게임 코드 차단 · `GATE_HOOK_IMPORT_ONLY=1` 포함)이 모두 통과하는지 확인한다. (기준선 2,203건 → 1차 2,205건 → I1 통합 후 **2,204건**, 정확히 `+1건` 일치)
5. [x] 변경 후 전체 `vitest` 연속 **3회** 유효 JSON 실측을 수행해 변경 전 3회 중앙값(`18.16초` / 누적 `82.32초`)과 대조하고, 파일별 중앙값 상위 5개 · 3.0초 초과 잔여 파일 · 병목 원인 분해를 이 계획 문서에 기록한 뒤 §3.5 결정 트리에 따라 `F130` 최종 판정을 확정한다. (§7 기록 완료 — **최종 벽시계 중앙값 13.46초 ≤ 15.0초 → `F130` 폐기 확정**)
6. [ ] `pnpm wf start-verification` 전체 통과(`biome` · `tsc` · 전체 `vitest` · `WorkflowDiet` W1 가드 · `TestsFolderRefactor` 4영역 가드) 후 `node .claude/workflow.mjs canon-skip "기존 워크플로 테스트 병목 최적화·분할 및 F130 재평가 전용으로 정본 명세 변경 없음"`을 기록한다.
7. [ ] `pr-ready` 스쿼시 머지 후 `node .claude/lib/gbrain-sync.mjs` 실행 및 `sources_status`로 신규 5개 테스트 파일 색인 반영을 확인한다.

---

## 6. 설계 리뷰 및 독립 코드 리뷰어

- **1차 독립 설계 리뷰 완료 (`gpt-6.3-astra`, `medium`, 2026-12-24, 판정: Critical 2건 · Important 7건 · Minor 5건 — 전 14건 반영 완료):**
  - **C1 (Critical):** `WfCliCostTrim` `sharedLinksRepo` 정리 시 기준 추적 파일(`2026-01-01-demo-plan.md`)이 들어 있는 `docs/development/sessions` 디렉터리를 삭제하던 결함을, `git reset --hard HEAD` 우선 실행 + 생성한 개별 파일만 삭제 + 기준 추적 파일 실재 단언으로 바로잡았다(§3.2 · §5).
  - **C2 (Critical):** `WfCliCostTrim.test.ts:47` · `ClaudeMdSplit.test.ts:110`의 `afterEach(cleanupSandboxes)`가 `beforeAll` 공유 저장소를 첫 테스트 직후 삭제하는 결함을, 공유 저장소를 쓰는 전 파일(`WfCliCostTrim` · `ClaudeMdSplit` · `CanonGate` · `WorkflowDiet` 5분할)의 `afterAll(cleanupSandboxes)` 전환 명시로 해소했다(§1.2 · §3.1~3.3 · §5).
  - **I1~I7 (Important):** ① `WfGateAndHookPolish` 고유 계약 2건(`qaDoc: false` + 유효 `qa_skip_reason` 조합, 실제 `pass cso → invalidate` 연속 실행)을 `WorkflowTransition.test.ts` `#12`에 100% 이관(I1), ② `sharedRepo` 파괴적 Git 테스트(리베이스 · `origin/main` 삭제 · `uvRepo` 자산 커밋)에 `try/finally` 기준 SHA 복원 및 `WorkflowDiet` `#1` `describe.sequential` + `.meta` `try/finally` 정리 추가(I2), ③ `WfCliCostTrim` L323 `git: false` 전환의 `changeContext()` 선행 호출 사실과 `WorkflowVerify` L1274의 `gameChange` 계약 보존 근거 정정(I3), ④ `EditGateHook` 프로세스 스모크에 `qa-setup` 게임 코드 차단 · `done` 차단 2건 추가해 7건으로 보강(I4), ⑤ `WfCliCostTrim` `#4` 원본 QA 복원 및 `qaProvisional: true` 독립 보존 · `ClaudeMdSplit`/`CanonGate` 테스트별 상태·폴더 복원으로 순서 의존 제거(I5), ⑥ `CanonGate`의 `misc-foo` 미등록 접두사 CLI 거부 계약 유지(I6), ⑦ 기준 커밋(`09f30b3`) 3회 실측 중앙값(18.16초) 확보 + 유효 3회 채택 조건 + 파일별 중앙값 정렬 + 호출 횟수 원인 분해 + 3초 초과 잔여 파일 기록 + 혼합/원인 불명 기본 분기 추가(I7).
  - **M1~M5 (Minor):** `CanonGate` 샌드박스 6개 정정(M1), `verifyWith` 13회 + 직접 생성 3회(L786·L796·L805) 정정(M2), `WfGateAndHookPolish` 810줄 → ~763줄 정정(M3), 체크리스트 2단 크기 기준 및 `CanonDoc.test.ts` 포함(M4), 문서 스타일 용어 정리 및 작은 PR 근거 보강(M5).
- **독립 코드 리뷰어 권장:** **`gpt`** (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=medium`) — 프로덕션·보안 경계 변경이 없는 순수 테스트 분할·최적화 슬라이스이므로 `medium` 추론으로 계약 유실·공유 저장소 격리·실측 판정 타당성을 교차 검증한다(`gemini` `Gemini Neon (High)` 1차 교차 검증 선택도 가능).

---

## 7. 변경 후 3회 중앙값 실측 및 `F130` 최종 판정 (2026-12-24)

### 7.1 변경 전/후 3회 연속 유효 JSON 실측 대조 (1차 리뷰 I1·I2 반영 후 최신 재실측 기준)

| 지표 | 변경 전 기준선 (`09f30b3`, 65개 파일 · 2,203건) | 1차 실측 (`bd1ae38`, 70개 파일 · 2,205건) | 최종 재실측 (I1·I2 반영, 70개 파일 · 2,204건) | 기준선 대비 최종 변화 |
|---|---|---|---|---|
| 벽시계 1·2·3회 (`Stopwatch`) | `17.66` / `18.16` / `18.23초` | `14.91` / `14.99` / `13.45초` | `14.90` / `13.46` / `13.42초` | 3회 전부 ≤ 15.0초 |
| **벽시계 3회 중앙값** | **18.16초** | **14.91초** | **13.46초** | **-4.70초 (-25.9%)** |
| 파일 누적 합 3회 중앙값 (`tests/workflow/`) | 82.32초 (77.58초) | 96.60초 (90.77초) | 85.32초 (79.28초) `[85.32 / 85.72 / 84.27]` | +3.00초 (+3.6%) |
| 최장 단일 파일 중앙값 | `WorkflowDiet.test.ts` **16.27초** | `WorkflowTransition.test.ts` **8.75초** | `WorkflowTransition.test.ts` **7.40초** | **-8.87초 (-54.5%)** |
| 3.0초 초과 단일 파일 수 | 12개 (전부 `tests/workflow/`) | 16개 (전부 `tests/workflow/`) | 16개 (전부 `tests/workflow/`) | 직렬 대파일 분할로 병렬 분산 |

> 참고: 파일 누적 합이 중앙값 기준 82.32초 → 85.32초로 소폭 증가한 원인은 워커별 CPU/디스크 대기를 직접 프로파일링하지 않았으므로 확정 단정할 수 없으며, 병렬 워커 동시 실행에 따른 경합 및 공유 저장소 정리 훅(`git reset --hard` 등) 추가 비용의 영향으로 추정한다. 반면 전체 벽시계는 최장 직렬 병목이 16.27초 → 7.40초로 크게 줄며 18.16초 → **13.46초**로 단축되었다(유효 3회 모두 `exit=0`, `success=true`, `numFailedTests=0`).

### 7.2 이번 슬라이스 대상 10개 파일 3회 중앙값 (최종 재실측)

| 파일 | 최종 중앙값 `[1회, 2회, 3회]` | 변경 전 참고 |
|---|---|---|
| `tests/workflow/WorkflowDiet.test.ts` | **4.10초** `[5.51, 4.10, 4.02]` | 16.27초 (5분할 축소 · I2 `reset --hard` 반영) |
| `tests/workflow/WorkflowVerify.test.ts` | **5.30초** `[5.30, 5.47, 5.29]` | (신규 분리) |
| `tests/workflow/WorkflowTransition.test.ts` | **7.40초** `[7.40, 7.47, 7.33]` | (신규 분리) |
| `tests/workflow/WorkflowStatusAndPr.test.ts` | **4.36초** `[4.32, 4.69, 4.36]` | (신규 분리) |
| `tests/workflow/EditGateHook.test.ts` | **1.12초** `[1.16, 1.12, 1.07]` | (신규 분리, W8 단위화) |
| `tests/workflow/WfCliCostTrim.test.ts` | **5.86초** `[5.57, 5.93, 5.86]` | 9.47초 (**-3.61초**) |
| `tests/workflow/ClaudeMdSplit.test.ts` | **3.72초** `[3.72, 4.24, 3.61]` | 9.00초 (2분할 축소) |
| `tests/workflow/CanonGate.test.ts` | **3.84초** `[3.51, 3.84, 3.88]` | (신규 분리) |
| `tests/workflow/CanonDoc.test.ts` | **0.02초** `[0.02, 0.02, 0.04]` | 주석 1줄 갱신 |
| `tests/workflow/WfGateAndHookPolish.test.ts` | **3.10초** `[3.37, 2.84, 3.10]` | 5.12초 (**-2.02초**) |

### 7.3 3.0초 초과 잔여 파일(16개) — 정적 호출 지점 및 반복·훅 구조 분해

> 주의: 아래 표의 숫자는 소스 정규식 기반 **정적 호출 지점 수**이며, 반복문(`for`) · `it.each` · `afterEach` 훅 · 헬퍼 래퍼가 포함된 **실제 런타임 실행 횟수**와 다르다. 시간 비중 프로파일링을 수행하지 않았으므로 「주요 비용 요인(추정)」은 관찰 근거에 따른 추정으로 구분한다.

| 순위 | 파일 | 최종 중앙값 `[1, 2, 3]` | 정적 호출 지점 (`runWf` / `git:true` / `git()` / 훅) | 반복 구조 (`it.each` / `for` / `afterEach`) · 주요 비용 요인(추정) |
|---|---|---|---|---|
| 1 | `WorkflowTransition.test.ts` | 7.40초 `[7.40, 7.47, 7.33]` | `17 / 3 / 13 / 0` | `2 / 1 / 0` — `pass ts/lint` 2회 반복 포함 `runWf` 최소 18회 + `git` 혼합 (추정) |
| 2 | `WfCliCostTrim.test.ts` | 5.86초 `[5.57, 5.93, 5.86]` | `19 / 3 / 2 / 0` | `1 / 1 / 1` — `runWf` 다수 + `afterEach` `git reset --hard` 반복(10회) + 파일별 `git add` (추정) |
| 3 | `WorkflowVerify.test.ts` | 5.30초 `[5.30, 5.47, 5.29]` | `6 / 2 / 0 / 0` | `2 / 3 / 0` — `verify` 3-phase 루프 포함 런타임 `runWf` 8회 및 가짜 통합 검사 E2E (추정) |
| 4 | `WorkflowStatusAndPr.test.ts` | 4.36초 `[4.32, 4.69, 4.36]` | `10 / 2 / 8 / 0` | `0 / 0 / 0` — `runWf` + `git` 혼합 (추정) |
| 5 | `WfReviewerAndOps.test.ts` | 4.31초 `[4.31, 4.33, 4.22]` | `18 / 2 / 0 / 0` | `0 / 5 / 1` — `runWf` 다수 (추정) |
| 6 | `AgyHookUxPolish.test.ts` | 4.29초 `[4.54, 3.49, 4.29]` | `0 / 1 / 0 / 12` | `5 / 23 / 1` — `it.each`/`for` 반복에 따른 훅 기동 다수 (`F183c-4` 분할 대상, 추정) |
| 7 | `WorkflowDiet.test.ts` | 4.10초 `[5.51, 4.10, 4.02]` | `0 / 3 / 17 / 0` | `2 / 6 / 1` — `git:true` 3회 + `afterEach` `git reset --hard` 반복(7회) (추정) |
| 8 | `DocsHygiene.test.ts` | 3.85초 `[4.20, 3.85, 3.66]` | `2 / 4 / 3 / 0` | `0 / 0 / 1` — `git:true` 4회 + 실물 문서 검사 (추정) |
| 9 | `BacklogTwoTier.test.ts` | 3.84초 `[3.77, 4.03, 3.84]` | `0 / 5 / 0 / 6` | `1 / 9 / 1` — `:820–825` `it.each`로 실제 Git 저장소 생성·훅 기동이 정적 건수보다 증가 (`F183c-4` 분할 대상, 추정) |
| 10 | `CanonGate.test.ts` | 3.84초 `[3.51, 3.84, 3.88]` | `21 / 0 / 0 / 0` | `0 / 2 / 0` — `runWf` 21회 (추정) |
| 11 | `WfAgyHookPrPolishA.test.ts` | 3.80초 `[3.47, 3.80, 4.53]` | `0 / 1 / 0 / 26` | `0 / 13 / 1` — 훅 기동 다수 (추정) |
| 12 | `ClaudeMdSplit.test.ts` | 3.72초 `[3.72, 4.24, 3.61]` | `25 / 0 / 0 / 0` | `0 / 2 / 0` — `runWf` 25회 (추정) |
| 13 | `GeminiCoexistenceCore.test.ts` | 3.65초 `[3.45, 3.65, 3.69]` | `0 / 0 / 0 / 16` | `5 / 13 / 0` — `it.each`/`for` 반복 포함 훅 기동 다수 (`F183c-4` 분할 대상, 추정) |
| 14 | `AgyChatHumanGates.test.ts` | 3.57초 `[3.57, 4.05, 3.57]` | `0 / 1 / 0 / 13` | `10 / 0 / 1` — `it.each` 반복 포함 훅 기동 다수 (추정) |
| 15 | `GeminiThinkingContextGuard.test.ts` | 3.50초 `[3.37, 4.51, 3.50]` | `0 / 0 / 0 / 28` | `2 / 6 / 0` — `:358,374–376,497` 반복 포함 런타임 훅 기동 최소 35회 (추정) |
| 16 | `WfGateAndHookPolish.test.ts` | 3.10초 `[3.37, 2.84, 3.10]` | `0 / 3 / 2 / 8` | `2 / 6 / 0` — `git:true` + 훅 혼합 (추정) |

### 7.4 `F130` 최종 판정

- **판정:** §3.5 결정 트리의 첫 번째 분기(**최종 벽시계 3회 중앙값 13.46초 ≤ 15.0초**, 15초 경고선 대비 여유 **1.54초**)에 따라 **`F130` 폐기 확정**.
- **근거:** 프로덕션 CLI(`.claude/workflow.mjs`)의 대규모 리팩터링(`process.exit` 제거 · `deliverAfterDispatch` 분리 · 보안 경계 `/cso` 재검토) 없이 테스트 병목 분할과 공유 저장소 정리만으로 1차(`14.91초`)·최종(`13.46초`) 모두 연속 3회 전부 15초 경고선을 하회했다.
- **후속 상태 확정(`pr-ready`):**
  - [`backlog-implement.md`](../backlog-implement.md): `F130` 행 제거
  - [`backlog-implement-archive.md`](../backlog-implement-archive.md): `F183c-3` 완료 1줄 및 `F130` 폐기 1줄(변경 전/후 3회 중앙값 포함) 이관
  - [`next-up.md`](../next-up.md): `F183c-3` 제거, `F183c-4` `열림` 전환 및 `WfGateAndHookPolish` 제외 반영
