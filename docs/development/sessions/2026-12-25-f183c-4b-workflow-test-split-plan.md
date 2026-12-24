# 잔여 800줄 초과 훅·백로그 테스트 관심사 분할 (`F183c-4b`)

- **작성일:** 2026-12-25
- **상태:** 완료 (PR #164, 2026-12-25)
- **브랜치:** `feat/f183c-4b-workflow-test-split`
- **백로그:** `F183c-4b` (`F183c-4` 2분할 2차 — 완료 시 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관 및 [`next-up.md`](../next-up.md) `§0` 연속 후속 행 비움; 참고로 `F164`는 2026-12-09 이미 폐기 이관 완료되어 이번 변경 대상에서 제외)
- **정본:** 없음 — 기존 워크플로 테스트 파일 3건([`GeminiCoexistenceCore.test.ts`](../../../tests/workflow/GeminiCoexistenceCore.test.ts) · [`HookBlockAssetMeta.test.ts`](../../../tests/workflow/HookBlockAssetMeta.test.ts) · [`BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts))의 관심사별 분할과 `session-check-agy.mjs` 35줄 합류 전용이며 워크플로·코드 규칙 명세 변경 없음
- **독립 코드 리뷰어:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`, 2026-12-25 사용자 확정)

---

## 1. 문제 · 실측 기준선 · 성공 기준 · 비목표

### 1.1 배경과 실측 기준선 (2026-12-25, `main` `ce139d0`, Windows)

선행 슬라이스 `F183c-4a`(PR #163)에서 가장 큰 워크플로 테스트 파일인 [`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts)(2,508줄)를 5개 파일(모두 650줄 · UTF-8 28,000 B 이하)로 분할했다. 이제 코드 컨벤션 정본([`spec/code-conventions.md`](../spec/code-conventions.md))의 파일 크기 경고선(800줄 또는 UTF-8 40,960 B)을 넘는 워크플로 테스트 파일은 아래 3개(합계 3,148줄 / 127,711 B)만 남아 있다.

| 파일 | 줄 수 | UTF-8 크기 | 테스트 건수 | 정적 `expect` | 주요 문제 |
|---|---:|---:|---:|---:|---|
| [`tests/workflow/GeminiCoexistenceCore.test.ts`](../../../tests/workflow/GeminiCoexistenceCore.test.ts) | 1,240줄 | 49,674 B | 59건 | 169건 | 서로 다른 훅 3개(`gate-scripts-agy` · `human-gates-agy` · `session-check-agy`)와 `CSO_PATHS`가 한 파일에 뭉쳐 있으며, 직접 실행 가드·링크 실행·`WfSandbox` 경계(330줄)와 세션 점검(411줄)이 파일의 60%를 차지한다. |
| [`tests/workflow/HookBlockAssetMeta.test.ts`](../../../tests/workflow/HookBlockAssetMeta.test.ts) | 1,050줄 | 45,696 B | 57건 | 116건 | 가운데 `Claude Code · Antigravity 훅` 절만으로 764줄이며, 기본 도구·경로·링크 우회와 심층 보안·OS 경로 체인·`GateDenyError` 예외 경계(531줄)가 한 블록에 혼재한다. |
| [`tests/workflow/BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts) | 858줄 | 32,341 B | 12건 | 77건 | 상단 456줄이 GFM 마크다운 파서 구현부이고, 단위 테스트 중 `§1` 행 수 검증 1건이 193줄 대형 블록에 몰려 있으며, 하단에 `human-gates-agy.mjs` 실 `git` 훅 테스트(62줄, 6건)가 붙어 있다. |
| **합계 (3개 파일)** | **3,148줄** | **127,711 B** | **128건** | **362건** | **3개 동시 실행 시간: 3.09초 (`tests` 6.59초, `ce139d0`)** |

추가로 `F183c-4a`에서 후속 검토 항목으로 넘긴 `session-check-agy.mjs` CLI 배너·정화 테스트(1건, 35줄, 정적 `expect` 11건)가 [`AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts) L298–336에 남아 있어, `session-check-agy.mjs` 검증이 두 파일로 흩어진 상태다.

### 1.2 성공 기준

1. **프로덕션·정본 무접촉:** `.agents/**`, `.claude/**`, `game/**`, `tests/**/fixtures/**`, `docs/**/spec/**`, `docs/development/workflow/**`를 단 한 줄도 수정하지 않는다(`META_PATHS` · `FULL_TYPECHECK_PATHS` · `QA_PATHS` 해당 0건).
2. **잔여 800줄 초과 파일 0건 달성 및 여유 확보:** 분할·합류 대상 9개 코드 파일(테스트 8개 + 순수 파서 도우미 1개) 모두가 **650줄 이하 및 UTF-8 28,000 B 이하**(경고선 800줄 / 40,960 B 대비 150줄·12 KB 이상 여유)를 만족하며, 완료 시 `tests/workflow/` 전체에 800줄 또는 40,960 B 초과 파일이 0개가 된다.
3. **기존 테스트 계약 100% 무손실 보존:** 5개 관련 테스트 파일의 기존 **267건**(`GeminiCoexistenceCore` 59 + `HookBlockAssetMeta` 57 + `BacklogTwoTier` 12 + `AgyHookUxPolish` 116 + `AgyHumanGatePolicy` 23)에 담긴 모든 입력 조합·경계값·오류 문구·프로세스 스모크 단언을 단 한 건도 삭제하거나 완화하지 않고 이관·합류한다. `BacklogTwoTier.test.ts`의 193줄 대형 `it` 1건을 의미별 4건으로 분해해 총 테스트 건수는 **270건(+3건)**이 된다.
4. **도메인 소유권 통일:** `AgyHookUxPolish.test.ts`의 `session-check-agy.mjs` 35줄을 신설 `AgySessionCheck.test.ts`로 합류해 `session-check-agy.mjs` 소유 파일을 단일화하고, `BacklogTwoTier.test.ts`의 `next-up.md pr-ready` 6건을 [`AgyHumanGatePolicy.test.ts`](../../../tests/workflow/AgyHumanGatePolicy.test.ts)로 합류해 `human-gates-agy.mjs` 정책 테스트를 모은다.
5. **보안·정리·링크 가드 준수:** 임시 저장소를 생성하는 모든 테스트 파일에 `afterEach(cleanupSandboxes)`를 등록하고(`afterAll`에서 격리 강화), `helpers/` 밖 테스트 파일은 `node:child_process`·`node:worker_threads`를 직접 import하지 않는다(`WorkflowDiet.test.ts` W1 가드 통과). 신설 도우미 `tests/workflow/helpers/BacklogTwoTierParser.ts`는 I/O·프로세스 호출이 전혀 없는 순수 문자열 파서로 작성하며, `CSO_PATHS`(`tests/**/helpers/**`) 매칭에 따라 `verification` 단계에서 `/gstack-cso` 보안 점검을 정식 통과한다. 기존 3개 원본 파일명(`GeminiCoexistenceCore.test.ts` · `HookBlockAssetMeta.test.ts` · `BacklogTwoTier.test.ts`)을 유지해 과거 QA·세션 문서 링크가 깨지지 않는다.
6. **전체 회귀 통과 및 백로그 정리:** `pnpm wf verify`(Biome · 타입체크 · 전체 Vitest), `pnpm wf check-links`, `/gstack-cso` 보안 점검, 독립 코드 리뷰가 모두 통과하고, [`next-up.md`](../next-up.md) `§0`과 [`backlog-implement-archive.md`](../backlog-implement-archive.md)가 `F183c-4b` 완료 기준으로 갱신된다.

### 1.3 비목표 (범위 밖)

- `.agents/hooks/*.mjs` 및 `.claude/hooks/*.mjs` 프로덕션 훅 수정은 수행하지 않는다(구형 `isDirectExecution()` 3단 가드 통일은 보관 백로그 `F184` 소관이다).
- `tests/workflow/helpers/WfSandbox*.ts` 기존 도우미 모듈은 수정하지 않는다.
- 이미 800줄 미만인 다른 워크플로 테스트 파일(`TestsFolderRefactor.test.ts` 777줄 · `WfGateAndHookPolish.test.ts` 760줄 등)은 건드리지 않는다.
- 보관 백로그 `F164`는 2026-12-09 이미 폐기 이관(`backlog-implement-archive.md`)과 `backlog-implement.md` 제거가 끝났으므로 다시 수정하지 않는다.

---

## 2. 대안 비교

### 2.1 `GeminiCoexistenceCore.test.ts`(1,240줄) 분할 단위

| 대안 | 구성 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (2분할: `session-check`만 분리)** | `GeminiCoexistenceCore`(약 793줄) + `AgySessionCheck`(약 490줄) | 유지 파일이 약 793줄로 800줄 경고선과 여유가 7줄뿐이라 테스트 1건만 추가돼도 경고선을 다시 넘는다. | 기각 |
| **안 B (3분할 + `human-gates`/`CSO_PATHS`를 타 파일에 분산)** | `GeminiCoexistenceCore`(`gate-scripts` 전체 약 650줄) + `AgySessionCheck`(약 490줄) + `AgyHumanGatePolicy`(약 654줄) + `WorkflowDiet`(약 499줄) | `AgyHumanGatePolicy`와 `WorkflowDiet`까지 추가 수정되어 변경 영향이 넓어지고, `GeminiCoexistenceCore`와 `AgyHumanGatePolicy` 둘 다 650줄 상한에 딱 붙는다. | 기각 |
| **안 C (3분할: 핵심 코어 유지 + 런타임·세션 2개 신설)** | `GeminiCoexistenceCore`(약 465줄: `gate-scripts` 핵심 + `human-gates` + `CSO_PATHS`) + `AgyGateRuntime`(약 370줄: `gate-scripts` 직접 실행 가드·링크 실행·`WfSandbox` 경계) + `AgySessionCheck`(약 490줄: `session-check` 전수 + `AgyHookUxPolish` 35줄 합류) | 3개 파일 모두 370~490줄 / 14~20 KB로 여유가 충분하고, `AgyGateRuntime`이 선행 `AgyThinkingGateRuntime`과 정확히 대칭 구조를 이룬다. 원본 파일이 공존 코어 3축 정체성을 그대로 유지한다. | **채택** |

### 2.2 `AgyHookUxPolish.test.ts`의 `session-check-agy.mjs` 35줄 합류 여부

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (현행 유지)** | 35줄을 `AgyHookUxPolish.test.ts`에 그대로 둠 | `session-check-agy.mjs` 테스트가 `AgySessionCheck.test.ts`와 `AgyHookUxPolish.test.ts` 두 곳에 흩어져 모듈 단일 소유권 원칙에 어긋난다. | 기각 |
| **안 B (`AgySessionCheck.test.ts`로 합류)** | 35줄(1건)을 `AgySessionCheck.test.ts`로 옮기고 `AgyHookUxPolish.test.ts`에서 전용 유틸(`PreInvocationOutput` · `parsePreInvocation` · `writeStateRaw` · `runAgySessionCheckHook`)을 정리 | `session-check-agy.mjs` 소유 파일이 `AgySessionCheck.test.ts` 1곳으로 통일되고, `AgyHookUxPolish.test.ts`도 `shell-parser`와 실물 정합성만 남아 약 325줄로 명료해진다. | **채택** |

### 2.3 `BacklogTwoTier.test.ts`(858줄) 파서 분리 및 `CSO_PATHS` 경계

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (`helpers/` 무접촉, `human-gates` 62줄만 분리)** | `BacklogTwoTier.test.ts`에서 §3만 `AgyHumanGatePolicy.test.ts`로 이관 | `CSO_PATHS` 0건은 유지되지만 `BacklogTwoTier.test.ts`가 약 775줄(800줄 대비 여유 25줄)에 머무르고, 193줄 대형 `it`를 의미 분해하면 다시 800줄을 초과한다. 상단 456줄 파서와 테스트의 혼재도 해소되지 않는다. | 기각 |
| **안 B (`tests/workflow/` 직계에 비-테스트 파서 모듈 배치)** | `tests/workflow/BacklogTwoTierParser.ts` 신설 | `code-conventions.md`의 "영역 전용 판정을 담는 테스트 도우미는 각 영역 아래 `helpers/`에만 둔다"는 규칙에 위반되며 `CSO_PATHS` 우회 소지가 있어 금지한다. | 기각 |
| **안 C (`tests/workflow/helpers/BacklogTwoTierParser.ts` 추출 + `/cso` 정식 수행)** | 순수 GFM 파서·중복 검출 함수 12종(약 445줄, I/O·프로세스 0회)을 `tests/workflow/helpers/BacklogTwoTierParser.ts`로 분리하고, `BacklogTwoTier.test.ts`(약 360줄)에 단위·실물 가드만 남기며, §3 6건을 `AgyHumanGatePolicy.test.ts`로 합류 | 정본 규칙에 정확히 부합하고 3개 파일 모두 360~595줄로 충분한 여유를 확보하며 193줄 대형 `it`를 4건으로 분해할 수 있다. `CSO_PATHS` 1건 매칭은 `verification`에서 `/gstack-cso` 보안 점검을 정식 통과해 닫는다. | **채택** |

### 2.4 `HookBlockAssetMeta.test.ts`(1,050줄) 분할 단위

| 대안 | 구성 | 예상 최대 파일 크기 | 판정 |
|---|---|---|---|
| **안 A (3분할: 순수+훅 기본 / 보안 심층 / Codex 단독)** | `HookBlockAssetMeta`(약 375줄) + `HookBlockAssetMetaSecurity`(약 595줄) + `HookBlockAssetMetaCodex`(약 140줄) | Codex 절이 109줄뿐이라 140줄짜리 소형 파일을 별도로 늘릴 실익이 적고 변경 파일 수만 증가한다. | 기각 |
| **안 B (2분할: 정책·3경로 동치 vs 보안·경로 체인·예외 경계)** | `HookBlockAssetMeta`(약 485줄 / 약 20.5 KB: 순수 판정 + Claude·Antigravity 핵심·도구·경로·링크 우회·비대상 허용 + Codex) + `HookBlockAssetMetaSecurity`(약 595줄 / 약 26.5 KB: 끊어진 링크/하드 링크 · UNC/ADS · `EACCES` · 링크 뒤 `..` · 빈/배열/복수 키 · `assertSafeWindowsPathChain` · `GateDenyError`) | 두 파일 모두 600줄·27 KB 이하로 여유가 넉넉하고, 정상·동치 계약과 심층 fail-closed 보안 경계로 관심사가 뚜렷하게 갈린다. | **채택** |

---

## 3. 상세 분할 설계

분할·합류 후 9개 코드 파일의 전체 매핑과 규모 예측은 아래와 같다.

| # | 파일 경로 | 상태 | 이관·합류 원본 구간 | 건수 (전 → 후) | 정적 `expect` | 예상 줄 수 | 예상 크기 | 자식 프로세스 기동 |
|---|---|---|---|---:|---:|---:|---:|---|
| 1 | `tests/workflow/GeminiCoexistenceCore.test.ts` | 유지·축소 | `gate-core` · `human-gates` · `CSO_PATHS` | 59 → **46건** | 58건 | ~465줄 | ~19.5 KB | 21회 (`gate` 17 + `human` 4) |
| 2 | `tests/workflow/AgyGateRuntime.test.ts` | 신설 | `GeminiCoexistenceCore` `gate-runtime` | → **5건** | 54건 | ~370줄 | ~14.5 KB | 7회 (`linked` 6 + 경계 검증) |
| 3 | `tests/workflow/AgySessionCheck.test.ts` | 신설 | `GeminiCoexistenceCore` `session-check` + `AgyHookUxPolish` §3 | → **9건** | 68건 | ~490줄 | ~19.5 KB | 7회 (`session` 3 + `linked` 4) |
| 4 | `tests/workflow/AgyHookUxPolish.test.ts` | 수정·축소 | §3 35줄 이관 제외 나머지 유지 | 116 → **115건** | 31건 | ~325줄 | ~14.0 KB | 1회 (셸 프로브 1) |
| 5 | `tests/workflow/HookBlockAssetMeta.test.ts` | 유지·축소 | `editDenialReason` · `hooks-core` · `hooks-allow` · `codex` | 57 → **50건** | 43건 | ~485줄 | ~20.5 KB | 16회 (`Claude` 8 + `Agy` 8) |
| 6 | `tests/workflow/HookBlockAssetMetaSecurity.test.ts` | 신설 | `HookBlockAssetMeta` `hooks-security` 7건 | → **7건** | 83건* | ~595줄 | ~26.5 KB | 12회 (`Claude` 6 + `Agy` 6) |
| 7 | `tests/workflow/helpers/BacklogTwoTierParser.ts` | 신설 | `BacklogTwoTier` 상단 순수 파서 12종 | — | 0건 | ~445줄 | ~16.8 KB | 0회 (순수 문자열 파서) |
| 8 | `tests/workflow/BacklogTwoTier.test.ts` | 유지·축소 | `parser-unit`(대형 `it` 4분해) · `real-doc-guard` | 12 → **9건** | 65건 | ~360줄 | ~14.5 KB | 0회 (순수 단위 + 실물 읽기) |
| 9 | `tests/workflow/AgyHumanGatePolicy.test.ts` | 수정·합류 | 기존 23건 + `BacklogTwoTier` §3 `human-gates` 6건 | 23 → **29건** | 기존 + 12건 | ~595줄 | ~24.5 KB | 14회 (기존 5 + 이관 9) |
| **합계** | **테스트 8 · 도우미 1** | **수정 5 · 신설 4** | **전수 이관 (무손실)** | **267 → 270건** | **본문 100% 일치** | **~4,130줄** | **~170.3 KB** | **동일 (병렬 분산)** |

> `*` `HookBlockAssetMetaSecurity.test.ts`의 정적 `expect` 83건은 본문 단언 73건과 소형 헬퍼 `expectMetaDenialMessage` 내부 10건의 합이다. 원본에서는 이 헬퍼 1곳이 10건으로 집계되었으나 두 파일에 각각 소형 헬퍼로 배치되어 정적 총합이 +10건 늘며, 실제 실행 단언 수는 100% 동일하다.

### 3.1 파일 1 — [`tests/workflow/GeminiCoexistenceCore.test.ts`](../../../tests/workflow/GeminiCoexistenceCore.test.ts) (유지 · 축소)

> **쉬운 풀이:** 기존 `GeminiCoexistenceCore.test.ts`에서 `gate-scripts-agy`의 실행 가드·링크 런타임 절과 `session-check-agy` 절을 떼어 내고, 편집 잠금 핵심 계약·사람 게이트·`CSO_PATHS` 3축만 남겨 약 465줄로 줄인다.

- **유지 구간 (46건, 정적 `expect` 58건):**
  - `describe('gate-scripts-agy.mjs — 단계별 편집 잠금')` 전반 (원본 L77–351, 10건): 6개 phase × 11경로 66쌍 단위 매트릭스, 6개 phase 전수 대표 7쌍 2훅 동치 스모크, `.agents/` 하위 `cwd` 및 `CLAUDE_PROJECT_DIR` 미설정 해석, 별칭·빈 `Path` 폴백·`workspacePaths[0]` 우선순위·페이로드 동명 DI 필드 무시·상태 파일 손상/누락 단위 검증, `stdin` 파싱 실패 스모크, 5개 도구(`write_file` · `edit_file` · `write_to_file` · `replace_file_content` · `multi_replace_file_content`) `it.each`.
  - `describe('human-gates-agy.mjs — 워크플로우 사람 게이트')` (원본 L686–807, 32건): 미승인 사람 게이트 17종 `deny`, 미승인 + 레벨 미달 동시 성립 시 1순위 사유 우선, 출발 phase·승인·레벨 충족 4종 `auto_approve`, 일반 명령 9종 통과, 대표 프로세스 E2E 스모크 4회.
  - `describe('CSO_PATHS — Antigravity 설정·훅 경로')` (원본 L1224–1240, 4건): `.agents/` 4개 경로의 `/cso` 대상 판정.
- **정리·격리 보강:** `afterAll(cleanupSandboxes)` → `afterEach(cleanupSandboxes)`로 전환해 테스트마다 임시 폴더를 즉시 정리한다. `session-check-agy` 및 실행 모드 전용 import·`extractUserMarkdowns`를 제거하고, 파일 상단 주석에 분할된 2개 파일(`AgyGateRuntime.test.ts` · `AgySessionCheck.test.ts`) 지도를 명시한다.

### 3.2 파일 2 — `tests/workflow/AgyGateRuntime.test.ts` (신설)

> **쉬운 풀이:** `gate-scripts-agy.mjs`의 직접 실행 여부 3단 판별 가드, 링크 경로 직접 실행 및 `-e`/`-p` import 검증, `WfSandbox` 런타임 경계 거부 테스트를 런타임 전용 파일로 독립시킨다.

- **이관 구간 (5건, 정적 `expect` 54건):**
  - `describe('gate-scripts-agy.mjs — 직접 실행 가드 · 링크 런타임 · WfSandbox 경계')` (원본 `GeminiCoexistenceCore.test.ts` L352–680 전수):
    1. 직접 실행 가드 단위: `hasCodeEvaluationArg`(Node.js 실측 eval 7종 · direct 10종), `resolveExecutionMode`(직접/import/2·3단 `realpath` 폴백/양쪽·혼합 오류/`linkEntry` TOCTOU 호출 순서/`hookFile` 실패/`metaUrl` 파싱 실패 `indeterminate`), `dispatchExecutionMode`(`direct`/`imported`/`indeterminate`).
    2. 링크 직접 실행(기본 deny·allow, `-p --`, `--print --`).
    3. `WfSandbox` 런타임 허용 목록 및 샌드박스 경계 이탈 거부 회귀(미등록 `hookName`·`mode`·`directPrefix`·`productDir`, `..` 이탈, 링크 뒤 `..`, 외부 `cwd`, 외부 링크 아래 미생성 `cwd`, 끊어진 링크 아래 미생성 `cwd`).
    4. 링크 경로 `import-eval(-e)` 실행 시 `main()` 미호출 및 `stdin` 보존.
    5. 링크 경로 `import-print(-p)` 실행 시 순서 무관 2줄(센티널 + JSON) 및 `stdin` 보존.
- **소형 유틸 및 정리:** `parseAgyGate`, `afterEach(cleanupSandboxes)`. 외부 `externalDir`는 기존 `try/finally` 정리를 그대로 유지한다.

### 3.3 파일 3 — `tests/workflow/AgySessionCheck.test.ts` (신설)

> **쉬운 풀이:** 두 파일에 나뉘어 있던 `session-check-agy.mjs` 검증(세션 시작 점검 8건 + CLI 배너·비신뢰 정화 1건)을 하나의 전용 파일로 통합해 단일 소유권을 확립한다.

- **이관·합류 구간 (9건, 정적 `expect` 68건):**
  - `describe('session-check-agy.mjs — 세션 시작 점검')` (원본 `GeminiCoexistenceCore.test.ts` L813–1218 전수 8건 + `AgyHookUxPolish.test.ts` L301–335 1건 합류):
    1. `isProcessAlive` 하위 `kill` 오류 분류(정상 · `EPERM` · `ESRCH`).
    2. `readLockContent` 디렉터리형 · 빈 디렉터리 · 파일형 · `EACCES` 예외 안전 반환.
    3. 15초 유예 경계(14,999ms vs 15,000ms) · `subcommand`/`acquired_at` 정화 · `ESRCH` stale lock 무경고 · `antigravity-ide` 스킬 무경고 · `detectProductDir` 충돌/폴백 · `workspacePaths[0]` 우선순위 및 페이로드 동명 필드 무시 · 4종 phase 입력의 3종 배너 출력 차이.
    4. `session-check-agy` 실행 모드 폴백(`EPERM` · `linkEntry` 3종 · `hookFile` 2종) 및 `indeterminate` 경고 디스패치.
    5. 대표 스모크: 정상 환경 빈 stdout 및 복합 경고 단일 `[!CAUTION]` 배너.
    6. (**`AgyHookUxPolish.test.ts` §3 합류**) CLI 배너 주입 및 비신뢰 입력 정화: `metadata` 부재 · `terminationBehavior` 부재 · 변조된 `phase`/`command`/`subcommand` 및 범위 밖 `acquired_at` 정화.
    7. 링크 직접 실행(기본 · `-p --`) 경고 배너 출력.
    8. 링크 경로 `import-eval(-e)` `main()` 미호출 및 `stdin` 보존.
    9. 링크 경로 `import-print(-p)` 순서 무관 2줄 및 `stdin` 보존.
- **소형 유틸 및 정리:** `PreInvocationOutput`, `parsePreInvocation`, `writeStateRaw`, `extractUserMarkdowns`, `seedSkills`, `extractBanner`, `afterEach(cleanupSandboxes)`.

### 3.4 파일 4 — [`tests/workflow/AgyHookUxPolish.test.ts`](../../../tests/workflow/AgyHookUxPolish.test.ts) (수정 · 축소)

> **쉬운 풀이:** `AgyHookUxPolish.test.ts`에서 `session-check-agy.mjs` 35줄과 그 전용 도우미를 `AgySessionCheck.test.ts`로 넘기고, 셸 파서와 실물 정합성 검증만 남겨 약 325줄로 정돈한다.

- **변경 내역 (116 → 115건, 정적 `expect` 42 → 31건):**
  - L298–336 `describe('session-check-agy.mjs — CLI 배너 주입 및 비신뢰 입력 정화')` 제거(`AgySessionCheck.test.ts`로 이관).
  - §3 전용이던 `runAgySessionCheckHook` import 및 `PreInvocationOutput` · `parsePreInvocation` · `writeStateRaw` 제거(`makeRepo` · `cleanupSandboxes`는 §1 실제 셸 프로브에서 계속 사용하므로 유지).
  - 상단 주석의 분할 파일 지도에 `tests/workflow/AgySessionCheck.test.ts` 1줄을 추가하고 유지 범위를 2개 축(셸 파서 · 실물 정합성)으로 갱신한다.

### 3.5 파일 5 — [`tests/workflow/HookBlockAssetMeta.test.ts`](../../../tests/workflow/HookBlockAssetMeta.test.ts) (유지 · 축소)

> **쉬운 풀이:** `HookBlockAssetMeta.test.ts`에는 `.meta` 상시 차단 정책의 핵심 계약(순수 판정, 세 편집 경로의 도구·경로·링크 우회 차단, 비대상 허용, Codex 패치 게이트)만 남겨 약 485줄로 줄인다.

- **유지 구간 (50건, 정적 `expect` 43건):**
  - `describe('editDenialReason — game/assets/**/*.meta 상시 차단')` (원본 L100–147, 19건): 차단 9경로 · 비대상 통과 7경로 · 비-.meta 코드 2경로 · `editablePhasesFor` 계약.
  - `describe('Claude Code · Antigravity 훅 — .meta 상시 차단')` 핵심·허용 (원본 L173–377 + L910–935, 20건): 7개 phase 단위 차단, 대표 2훅 동치 스모크, Claude `Write`/`Edit`/`MultiEdit`, Antigravity 5도구 단위, `write_to_file(TargetFile)` 스모크, 절대/`..`/대소문자/구분자 변형, 심볼릭 링크·junction 우회(밖→안, 안→안, 안→밖, 역방향 `workspacePaths`), 비대상 `.meta`·비코드 허용.
  - `describe('Codex 패치 게이트 — .meta 상시 차단')` (원본 L942–1050, 11건): 7개 phase Add/Update/Delete, `Move to`·혼합 패치, Windows 대소문자·CRLF, 실제 심볼릭 링크·junction 4조합, 비대상 허용.
- **정리·격리 보강:** `afterAll(cleanupSandboxes)` → `afterEach(cleanupSandboxes)`로 전환한다. 보안 심층 전용이던 `GateDenyError` · `loadPhase` · `assertSafeWindowsPathChain` import를 제거하고, 파일 상단 주석에 `tests/workflow/HookBlockAssetMetaSecurity.test.ts` 분할 지도를 명시한다.

### 3.6 파일 6 — `tests/workflow/HookBlockAssetMetaSecurity.test.ts` (신설)

> **쉬운 풀이:** `.meta` 편집 잠금 훅의 심층 fail-closed 보안 경계(끊어진 링크·하드 링크, Windows UNC·ADS·로컬 링크 체인, `EACCES`, POSIX와 Windows의 링크 뒤 `..` 차이, `GateDenyError` 지연 평가와 예외 격리)를 전용 보안 테스트 파일로 독립시킨다.

- **이관 구간 (7건, 정적 `expect` 83건 = 본문 73 + 소형 헬퍼 10):**
  - `describe('Claude Code · Antigravity 훅 — .meta 보안·경로 체인·GateDenyError 경계', SANDBOX)` (원본 `HookBlockAssetMeta.test.ts` L379–908 전수):
    1. 끊어진 심볼릭 링크·junction과 기존 `.meta` 하드 링크 fail-closed 차단(단위 + 대표 2훅 스모크).
    2. 끊어진 파일 심볼릭 링크와 Windows UNC · NTFS ADS · 끝 점/공백 · 드라이브 상대 경로의 파일시스템 조회 없는 즉시 차단(+ Windows 실제 2훅 UNC 스모크).
    3. 조상 디렉터리 `EACCES` fail-closed 차단.
    4. 디렉터리 링크 뒤 `..`의 POSIX 순차 해석 차단 vs Windows Win32 규칙 오탐 방지 및 일반 폴더 `..` 허용.
    5. 공백/빈 경로 · 배열 JSON 차단, 복수 키 최초 차단(정확히 2회 호출), 공백 경로(`" "`) 처리.
    6. Windows 로컬 링크 → UNC 공유(`assertSafeWindowsPathChain` 단독 · `editDenialReasonForFile` 통합 · 중첩 링크 · 볼륨 루트 상대 링크 · 순환 junction 상태 파일 2훅 스모크).
    7. `GateDenyError` 지연 평가 · `loadPhase` 후속 I/O 0회 · 통합 전파 3종 · 일반/위장 `Error` 원본 문구 비노출 · 손상/부재 상태 파일에서 `.meta` 사유 우선.
- **소형 유틸 및 정리:** `CANON_DOC_PATH`, `SANDBOX`, `LINK_TYPE`, `parseAgyGate`, `expectMetaDenialMessage`, `makeGatePayload`, `afterEach(cleanupSandboxes)`.

### 3.7 파일 7 — `tests/workflow/helpers/BacklogTwoTierParser.ts` (신설, `CSO_PATHS`)

> **쉬운 풀이:** `BacklogTwoTier.test.ts` 상단에 456줄로 들어 있던 백로그 2계층 마크다운 파서와 중복 검출 함수를 테스트 도우미 폴더(`helpers/`)의 순수 문자열 모듈로 분리해 파서 구현과 테스트 시나리오를 명확히 나눈다.

- **이관 범위 (원본 `BacklogTwoTier.test.ts` L20–456 전수, 약 445줄 / 약 16.8 KB):**
  - 공개 상수: `NEXT_UP_BYTE_LIMIT` (`2_048`), `ACTIVE_QUEUE_ROW_LIMIT` (`7`), `COLD_BACKLOG_FILES`.
  - 공개 타입: `ParsedNextUp`, `DuplicateIdHit`, `ParsedColdBacklog`.
  - 공개 순수 함수: `checkNextUpByteLimit`, `parseNextUp`, `parseColdBacklog`, `extractColdBacklogIds`, `findDuplicateBacklogIds`.
  - 내부 순수 도우미: `updateFenceState`, `HTML_BLOCK_START_RE`, `isTableBreakLine`, `updateIgnoredBlockState`, `splitTableRow`, `isSeparatorRow`, `isPlaceholderRow`, `normalizeItemId`.
- **보안·순수성 불변식 (`CSO_PATHS` 검증 기준):** `node:fs` · `node:path` · `node:child_process` 등 어떠한 Node 내장 I/O·프로세스 모듈도 import하지 않고, `Buffer.byteLength`와 순수 문자열 처리만 수행한다. 기존 JSDoc과 정규식·로직을 1비트도 변경하지 않고 그대로 이관한다.

### 3.8 파일 8 — [`tests/workflow/BacklogTwoTier.test.ts`](../../../tests/workflow/BacklogTwoTier.test.ts) (유지 · 축소)

> **쉬운 풀이:** `BacklogTwoTier.test.ts`에서 파서 구현과 `human-gates-agy` 훅 테스트를 빼내고, 순수 파서 단위 테스트(193줄 대형 테스트 4분해)와 실물 문서 불변식 가드만 남겨 약 360줄의 초경량 테스트로 만든다.

- **유지·분해 구간 (기존 6건 → 9건, 정적 `expect` 65건, 자식 프로세스 0회):**
  - `describe('백로그 2계층 순수 파서·규칙 단위 테스트')` (기존 3건 → **6건**):
    1. UTF-8 바이트 상한 2,048B 통과 / 2,049B 실패(다바이트 한글 포함).
    2. *(193줄 `it` 분해 1/4)* `§1` 활성 대기열 행 수 기본 경계: 빈 표(0행) · 플레이스홀더(0행) · 7행 통과 · 8행 실패 · ID 누락 8번째 행.
    3. *(193줄 `it` 분해 2/4)* 거짓 초록 방지: 표 누락 · ID 열명 변경 · 헤더/구분선 열 수 불일치 검출.
    4. *(193줄 `it` 분해 3/4)* GFM 표 경계: 바깥쪽 끝 `|` 생략 · 본문 파이프 없는 줄(`1`) 유지 및 ID 누락 검출 · `| # | ID |` 공존 시 `ID` 열 우선 및 중복 검출.
    5. *(193줄 `it` 분해 4/4)* 무시 영역 및 블록 경계: 틸드(`~~~`/`~~~~`) 코드 펜스 · HTML 블록(`<div>`) 표 종료 vs 인라인 HTML(`<span>`) 본문 집계 · HTML 주석 · 4칸 들여쓰기 코드 블록.
    6. 볼드·하이픈 ID 추출, 플레이스홀더 무시, Cold 어휘 표 무시, 짧은 구분선(`:-:`)·이스케이프 파이프(`\|`)·빈 보관 표 파싱, `§0↔§1` 및 `Hot↔Cold` 중복 검출.
  - `describe('백로그 2계층 실물 문서 불변식 가드')` (3건 유지): `next-up.md` 존재·2,048B 이하, `§0`·`§1` 필수 표 구조 및 7행 상한, Hot·Cold 중복 0건.
- **정리:** `helpers/WfSandbox` import · `afterEach(cleanupSandboxes)` · `parseDecision` · `writeRepoFile`를 제거하고, 파일 상단 주석에 파서 도우미(`helpers/BacklogTwoTierParser.ts`) 및 `human-gates-agy` 이관 위치(`AgyHumanGatePolicy.test.ts`)를 명시한다.

### 3.9 파일 9 — [`tests/workflow/AgyHumanGatePolicy.test.ts`](../../../tests/workflow/AgyHumanGatePolicy.test.ts) (수정 · 합류)

> **쉬운 풀이:** `BacklogTwoTier.test.ts` 끝에 따로 붙어 있던 `next-up.md`의 `pr-ready` 자동 승인·보안 경계 테스트 6건을 사람 게이트 전용 파일인 `AgyHumanGatePolicy.test.ts`로 합류시킨다.

- **합류 구간 (기존 23건 → 29건, 정적 `expect` +12건):**
  - `describe('human-gates-agy.mjs — next-up.md pr-ready 자동 승인 및 보안 경계')` (원본 `BacklogTwoTier.test.ts` L801–858 전수 6건):
    1. `pr-ready` + `feat/<feature>` 브랜치에서 `next-up.md` 단독 및 기존 백로그 복합 `git add` `auto_approve`.
    2. 비허용 단계 4종(`planning` · `implementation` · `user-verification` · `user-verification` + `PR승인`) 미승인(빈 stdout) `it.each`.
    3. `pr-ready`라도 미존재 파일 · 대소문자 변형(`Next-Up.md`) · 하드 링크(`nlink > 1`) fail-closed 거부.
- **도우미 재사용:** `AgyHumanGatePolicy.test.ts`가 이미 보유한 `parsePreTool` · `makeRepo` · `runAgyHumanGateHook` · `afterEach(cleanupSandboxes)`를 그대로 재사용하고, 소형 헬퍼 `writeRepoFile`(5줄)만 추가한다.

---

## 4. 격리 · 안전 · 회귀 검증 조건

1. **임시 폴더 정리 일관화:** `makeRepo`를 호출하는 7개 테스트 파일(`GeminiCoexistenceCore` · `AgyGateRuntime` · `AgySessionCheck` · `AgyHookUxPolish` · `HookBlockAssetMeta` · `HookBlockAssetMetaSecurity` · `AgyHumanGatePolicy`) 모두 `afterEach(cleanupSandboxes)`를 등록한다. 기존 `afterAll(cleanupSandboxes)`를 쓰던 `GeminiCoexistenceCore`와 `HookBlockAssetMeta`는 `beforeAll`/`sharedRepo`를 사용하지 않으므로 `afterEach` 전환 시 격리가 강화되고 디스크 누적이 줄어든다.
2. **프로세스 금지 가드 (`WorkflowDiet.test.ts` W1):** 신설·수정되는 8개 테스트 파일과 순수 파서 도우미 `BacklogTwoTierParser.ts` 모두 `node:child_process`와 `node:worker_threads`를 import하지 않으며, 훅 프로세스 실행은 `helpers/WfSandbox`의 기존 공개 API만 사용한다.
3. **보안 점검 (`/gstack-cso`):** `tests/workflow/helpers/BacklogTwoTierParser.ts`가 `CSO_PATHS`(`tests/**/helpers/**`)에 매칭되므로, `verification` 단계에서 `/gstack-cso`로 `main..HEAD` 변경분을 정식 점검해 `docs/qa/f183c-4b-workflow-test-split-security-issues.md`에 기록하고 `pnpm wf pass cso`를 통과한다.
4. **과거 문서 링크 무결성:** 원본 3개 파일명(`GeminiCoexistenceCore.test.ts` · `HookBlockAssetMeta.test.ts` · `BacklogTwoTier.test.ts`)과 `AgyHookUxPolish.test.ts` · `AgyHumanGatePolicy.test.ts`를 모두 유지하므로 기존 QA·세션 문서의 참조가 깨지지 않는다(`pnpm wf check-links` 통과).
5. **단언·규모 기계 대조:** 구현 후 아래 3가지를 기계적으로 대조해 검증 기록에 남긴다.
   - 9개 파일 각각의 물리 줄 수(650줄 이하)와 UTF-8 바이트 크기(28,000 B 이하), `tests/workflow/` 전체 800줄/40,960 B 초과 파일 0건.
   - 8개 테스트 파일의 총 테스트 건수(`267 → 270건`, `+3건`은 `BacklogTwoTier` 대형 `it` 분해분) 및 정적 `expect` 총합 일치(`expectMetaDenialMessage` 헬퍼 10건 중복 배치 외 오차 0건).
   - 8개 테스트 파일 동시 실행 시간과 전체 `pnpm wf verify` 통과 및 벽시계 시간.

---

## 5. 백로그 및 후속 작업

- **[`docs/development/next-up.md`](../next-up.md) `§0` 갱신:** `F183c-4b` 완료로 `F183c` 시리즈(1·2·3·4a·4b)가 모두 마무리되므로, `§0` 연속 후속 표를 빈 플레이스홀더 행(`| — | — | — | 없음 | — |`)으로 정리해 다음 추천 작업이 `§1`의 `P-3a`로 자연스럽게 이어지게 한다(`BacklogTwoTier.test.ts` 불변식 2,048B·7행·중복 0건 충족).
- **[`docs/development/backlog-implement-archive.md`](../backlog-implement-archive.md) 이관 (`pr-ready` 시점):** `F183c-4b` 완료 내역(9개 파일 실측 줄 수·바이트·테스트 건수·CSO·리뷰 결과)을 기록한다.

---

## 6. 실행 단계 및 검증 계획

1. **`qa-setup`:** 신규 프로덕션 로직과 `game/**` 변경이 없는 기존 테스트 분할·합류 전용 슬라이스이므로 `pnpm wf skip-test "<사유>"` · `pnpm wf skip-qa "<사유>"` 후 `pnpm wf ready-impl`로 진입한다.
2. **`implementation`:**
   - §3.1~§3.9 설계대로 신설 4개 파일 작성 및 기존 5개 파일 축소·합류·상단 주석 갱신.
   - [`next-up.md`](../next-up.md) `§0` 갱신은 `implementation` 또는 `pr-ready` 상태 확정 절차에 맞춰 반영한다(단, `BacklogTwoTier.test.ts` 실물 문서 가드 통과를 항상 유지한다).
   - 8개 테스트 파일 대상 `pnpm exec vitest run ... --reporter=dot` 단독 실행 및 9개 파일 줄 수·UTF-8 바이트·`expect` 건수 기계 대조.
   - `pnpm wf start-verification` 진입.
3. **`verification`:**
   - `pnpm wf canon-skip "기존 워크플로 테스트 파일 3건 관심사 분할 및 session-check-agy 35줄 합류 전용으로 정본 명세 변경 없음"` 실행.
   - `pnpm wf verify`(Biome · 타입체크 · 전체 Vitest) 및 `pnpm wf check-links` 통과 확인.
   - 구현 커밋 후 `CSO_PATHS`(`tests/workflow/helpers/BacklogTwoTierParser.ts`) 매칭에 따라 `/gstack-cso` 보안 점검 수행 → `docs/qa/f183c-4b-workflow-test-split-security-issues.md` 작성 → `pnpm wf pass cso`.
   - 확정된 독립 코드 리뷰어에게 `BASE..HEAD` 전체 diff 검토 요청 → `docs/qa/f183c-4b-workflow-test-split-review-issues.md` 작성 → `pnpm wf pass review`.

---

## 7. 독립 코드 리뷰어 제안

변경 범위가 테스트 파일 8개(수정 5 · 신설 3)와 순수 마크다운 파서 도우미 1개(`CSO_PATHS` 매칭)로 총 9개 파일에 걸치므로, 기존 단언·경계값 100% 무손실 보존, `afterEach(cleanupSandboxes)` 격리, 파서 순수성·예외 안전성, 파일 크기 경고선 준수를 독립적으로 교차 검증해야 한다.

- **확정:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`, 2026-12-25 사용자 선택, `pnpm wf set-reviewer gpt` 기록 완료 — 2차 수정 확인 재리뷰 필요 시 `medium` 허용)
- **대안 (미선택):** `gemini` (독립 읽기 전용 서브에이전트 `Gemini Neon (High)`)
