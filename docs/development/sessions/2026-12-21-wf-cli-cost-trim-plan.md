# 자주 호출하는 `wf` 명령 3종 비용 절감 및 백로그·대기열 동기화 (F126)

- **작성일:** 2026-12-21
- **브랜치:** `feat/wf-cli-cost-trim`
- **상태:** 완료 (PR #144, 2026-12-21)
- **대상 항목:** `F126` (닫는 항목), 백로그·대기열 동기화 (`F176b` 폐기 이관, `F130` 승격, `F177` 신규 등재)
- **정본:** [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) — `check-links`·`check-qa`가 vitest 없이 `.claude/lib/` 판정 모듈을 직접 실행하도록 테스트 실행 경량화 절을 갱신한다
- **독립 코드 리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`) — 사용자 확정 (`pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 문제와 목표

### 1-1. 문제

검증 단계 밖에서도 자주 실행하는 워크플로 명령 세 가지가 토큰과 실행 시간을 반복 소모한다.

1. **`wf status`의 상태 파일 전체 출력:** `.claude/workflow.mjs`의 `commands.status()`가 `.claude/workflow-state.json` 전체를 `JSON.stringify(s, null, 2)`로 그대로 출력한다. 슬라이스가 진행되어 `canon_updated`·`docs_delivered`·`verification` 필드가 쌓이면 `pr-ready` 시점에 한 번 호출할 때마다 약 4,500자가 출력되어 대화 컨텍스트를 빠르게 소모한다.
2. **`wf check-links`의 매 호출 vitest 기동:** 마크다운 링크 검사를 실행할 때마다 `vitest run tests/docs/DocLinks.test.ts`를 띄워 한 번에 약 1.9초가 걸린다. 문서를 고치면서 검증 단계 밖에서 수시로 실행하는 명령이라 통합 검사(`wf verify`)로 대체되지 않으며, Windows Antigravity 환경에서는 vitest 기동 때문에 샌드박스 우회(`BypassSandbox: true`)까지 필요하다.
3. **`wf check-qa`와 `pass review` 내부 `qaDocClean`의 vitest 기동:** 현재 슬라이스 QA 문서 하나만 판정하면 되는데도 `tests/workflow/DocsHygiene.test.ts` 전체를 vitest로 띄워 한 번에 약 4초가 걸린다. 또한 샌드박스 테스트 환경(`WfSandbox`)의 가짜 `pnpm`이 `--outputFile` 없는 vitest 호출을 무조건 성공으로 통과시키므로, `qaDocClean`의 실제 차단 동작을 샌드박스에서 검증할 수 없는 사각지대가 남아 있다.
4. **백로그·활성 대기열 동기화 누적:** 선행 검토에서 폐기 확정된 `F176b`가 `next-up.md` `§0`에 남아 있고, 후속 우선 작업인 `F130`은 보관 백로그에 머물러 있으며, 0단계·`planning` 컨텍스트 절감 과제(`F177`)는 아직 백로그에 등재되지 않았다.

### 1-2. 성공 기준

- `wf status`가 raw JSON 블록을 출력하지 않고 핵심 상태 요약 줄과 기존 안내 줄(`code editable`, `리뷰어`, `적용 판정`, `QA 문서 생략`, `다음 /cso (요청 시)`, `명령`, 절차 문서 경로, 마지막 줄 ``절차: `pnpm wf steps <phase>` ``)만 출력한다.
- `wf check-links`와 `wf check-qa`(및 `pass review` 내부 `qaDocClean`)가 vitest 프로세스를 띄우지 않고 `.claude/lib/` 순수 판정 모듈을 직접 실행해 동일한 위반을 검출한다.
- 판정 로직의 단일 진실 원칙(F78 W4)을 지켜 `tests/docs/helpers/LinkCheck.ts`와 `tests/docs/helpers/QaDoc.ts` 사본을 제거하고, CLI와 테스트가 `.claude/lib/link-check.mjs`·`.claude/lib/qa-doc.mjs` 한 벌을 함께 import한다.
- `WfSandbox`의 기본 QA 문서 스텁을 실제 `checkSliceQaDoc` 통과 형태로 보강해 기존 워크플로 테스트를 유지하면서, 실제 미확정 표시·자동 검증 절 누락·지문 미갱신 차단 회귀 테스트를 추가한다.
- `docs/development/spec/ops-skill-routing.md`와 `GEMINI.md` 5번 규칙(Windows 샌드박스 라우팅)을 새 동작에 맞게 동기화하고 `GEMINI.md` 24,000바이트 상한 이내를 유지한다.
- `next-up.md`·`backlog-implement.md`·`backlog-implement-archive.md`·`backlog-docs.md` 동기화를 마치고 `BacklogTwoTier.test.ts`와 전체 검증(`pnpm wf verify`)을 통과한다.

### 1-3. 범위 밖 (비목표)

- `workflow.mjs` 전체를 `.claude/lib/`로 분리해 테스트 프로세스 기동을 없애는 작업은 후속 항목 `F130` 범위이므로 이번 슬라이스에서 다루지 않는다.
- `workflow.mjs`에 `// @ts-check`를 붙이거나 `biome.json` 포함 범위를 넓히는 작업은 `F125`·`F128` 범위이므로 건드리지 않는다.
- `.claude/lib/vitest-compact.mjs`의 `env` 이스케이프 유틸과 그 단위 테스트(`WfReviewerAndOps.test.ts`)는 `ready-impl`과 범용 유틸 호환성을 위해 그대로 유지한다.
- `F164`는 이미 `2026-12-09`에 `backlog-implement-archive.md`로 폐기 이관되어 있으므로 중복 처리하지 않는다.
- 이전 `F176b` 사전 검토 중 식별된 `shell-parser-agy.mjs` 결함 3건은 사용자 결정으로 모두 폐기(백로그 미등재) 확정했으며 이번 슬라이스에서 수정하거나 백로그에 올리지 않는다.

---

## 2. 설계 검토와 대안 비교

### 2-1. `wf status` 출력 축소 방식

| 대안 | 장점 | 단점 | 채택 여부 |
|---|---|---|---|
| **안 A (최소 변경):** `workflow.mjs`에서 `JSON.stringify` 줄만 삭제하고 `phase` 한 줄만 추가 | 수정량이 가장 작다 | `feature`·검증 플래그 4종·`ts_check_scope`·정본 선언·테스트 생략 사유를 확인하려면 상태 파일을 따로 열어야 한다 | 기각 |
| **안 B (채택):** `.claude/lib/status.mjs`에 순수 포맷터 `formatStatusSummary(state)`를 신설해 3~5줄 핵심 요약으로 교체 | `pr-ready` 기준 출력을 약 4,500자에서 800자 내외로 줄이면서도 상태 파일의 의사결정 정보를 빠짐없이 유지하고, 프로세스 기동 없이 단위 테스트할 수 있다 | 신규 모듈 1개가 추가된다 | **채택** |
| **안 C:** `--json` 플래그를 추가해 요약과 전체 출력을 병행 | 기계 소비자가 있을 때 유리하다 | 저장소 전체 테스트·훅·스크립트 중 `wf status`의 stdout을 `JSON.parse`하는 호출처가 0건이므로 쓰이지 않는 분기만 늘어난다 | 기각 |

### 2-2. `wf check-links`의 검사 범위

기존 `wf check-links`는 `tests/docs/DocLinks.test.ts`를 통째로 실행해 네 가지 레포 규칙(깨진 파일·앵커 링크, 표시 텍스트 `.md` 파일명 불일치, 정본 5층에서 `sessions/`·`decisions/`로 나가는 역참조 금지, 폐지된 `docs/decisions/` 추적 파일 금지)을 함께 검사했다.

| 대안 | 장점 | 단점 | 채택 여부 |
|---|---|---|---|
| **안 A:** `findBrokenLinks`만 `.claude/lib/link-check.mjs`로 이관하고 나머지 3종은 `DocLinks.test.ts`에만 남김 | 모듈이 단순하다 | 문서 작성 중 `wf check-links`가 정본→세션 역참조나 표시 텍스트 불일치를 놓쳐 `start-verification`에서 뒤늦게 실패한다 | 기각 |
| **안 B (채택):** 깨진 링크·표시 텍스트 불일치·정본→세션 역참조·`docs/decisions/` 폐지 경로 판정 4종을 모두 순수 함수로 `.claude/lib/link-check.mjs`에 두고 `check-links`와 `DocLinks.test.ts`가 공유 (정본 5층 존재 수량 체크만 `DocLinks.test.ts` 레포 회귀망에 유지) | 기존 `wf check-links`가 잡던 4대 위반을 회귀 없이 그대로 유지하면서도, 정본 5층이 모두 없는 샌드박스 저장소에서도 정상 동작한다 | 순수 함수 3개(약 40줄)가 추가로 이관된다 | **채택** |

### 2-3. git 추적 파일 조회의 단일 진실과 비-git 저장소 처리

- `tests/docs/helpers/DocFs.ts`의 `findTrackedFiles`와 `workflow.mjs`의 `check-links`가 각자 `git ls-files -z`를 구현하면 한글 경로 이스케이프 방어(`-z`)나 버퍼 상한(`MAX_BUFFER`)이 갈라질 위험이 있다. 따라서 `.claude/lib/git.mjs`에 `listTrackedFiles(root)`를 한 벌로 두고 `workflow.mjs`와 `DocFs.ts`가 함께 호출한다.
- 기존 `TestsFolderRefactor.test.ts`와 `WfReviewerAndOps.test.ts`는 `makeRepo({ phase: 'verification', git: false })`로 `check-links`를 호출했는데, 당시에는 가짜 `pnpm`이 vitest를 무조건 성공으로 돌려주어 통과했다. 실제 직접 실행에서는 git 저장소가 아닐 때 조용히 성공시키면 검사 누락이 숨겨지므로 `listTrackedFiles(ROOT)` 실패 시 종료 코드 1로 명확히 차단하고, 두 테스트는 `git: true` 샌드박스에서 실제 링크 검사가 동작하도록 갱신한다.

### 2-4. Windows 샌드박스 라우팅 실측 및 `GEMINI.md` 5번 규칙

Windows 샌드박스 안에서 `node`가 `spawnSync('git', ['ls-files', '-z'])`를 실행하면 `status=0`으로 정상 종료함을 사전 실측으로 확인했다. `check-links`와 `check-qa`가 vitest를 더 이상 띄우지 않으면 두 명령 모두 순수 Node와 git 읽기만으로 끝나므로, `GEMINI.md` 5번 규칙에서 `check-links`·`check-qa`를 Windows 전용 `BypassSandbox: true` 목록에서 샌드박스 유지(무확인) 목록으로 옮긴다. 반면 `verification`의 마지막 `pass`는 `qaDocClean` 이후 통합 검사(`tsc`·`biome`·`vitest`)를 실행하므로 기존대로 Windows 전용 `BypassSandbox: true`에 유지한다.

### 2-5. 보안·신뢰 경계 및 경계 시나리오

- **명령 인자 및 경로 경계:** `listTrackedFiles(root)`는 `shell: false` 배열 인자와 `-z` NUL 구분을 사용해 공백·한글·셸 메타문자가 포함된 파일명에서도 명령 주입과 경로 이스케이프 우회를 막는다.
- **저장소 탈출·누락 파일 방어:** `check-links`가 추적 `.md` 파일을 읽을 때 `path.resolve(ROOT, rel)`이 저장소 루트 바깥을 가리키면 즉시 차단한다. 또한 작업 트리에서 삭제되었으나 아직 `git rm`으로 스테이징되지 않은 추적 파일(`ENOENT`)은 무시하지 않고 누락 경로와 스테이징 안내를 출력한 뒤 종료 코드 1로 실패시킨다(무시하면 삭제된 파일로의 링크 검사가 왜곡된다).
- **QA 문서 경로 경계:** `qaDocClean(state)`는 `qaDocPath(state)`가 `docs/qa/` 디렉터리 안쪽에 있는지 확인한 뒤 읽으므로, 비정상 `feature` 값으로 상위 경로 파일을 읽는 위험을 막는다.
- **레거시·비정상 상태 파일 방어:** `formatStatusSummary(state)`는 `verification`·`canon_updated`·`docs_delivered`가 누락되었거나 형식이 다른 옛 상태 파일(`user-verification-legacy.json` 등)에서도 예외 없이 안전하게 요약 줄을 생성한다.

---

## 3. 구현 상세 사양

### 3-1. `.claude/lib/status.mjs` (신규) 및 `.claude/workflow.mjs`의 `status`

> **쉬운 풀이:** `wf status`를 실행할 때 화면을 가득 채우던 긴 JSON 덩어리를 없애고, 현재 기능·단계·검증 통과 여부·정본 선언만 3~5줄로 압축해 보여 주며 기존 안내 줄은 그대로 유지한다.

- **파일:** `.claude/lib/status.mjs` (`// @ts-check` + JSDoc 완비, 순수 함수, 디스크·git 호출 없음)
- **공개 함수:** `formatStatusSummary(state)` → `string[]`
  1. 1줄: `feature: ${feature} | phase: ${phase}` (비어 있으면 `(없음)`)
  2. 2줄: `verification: ts=${mark(v.ts_check_clean)}${scope} · lint=${mark(v.lint_clean)} · review=${mark(v.code_review_clean)} · cso=${mark(v.cso_done)}`
     - `mark(flag)`는 `flag === true ? '✓' : '·'`.
     - `scope`는 `typeof state.ts_check_scope === 'string' && state.ts_check_scope ? \`(${state.ts_check_scope})\` : ''`.
     - `state.verification`이 객체가 아니면 빈 객체로 처리한다.
  3. 3줄 (정본 선언 요약):
     - `Array.isArray(state.canon_updated) && state.canon_updated.length > 0`: 앞 3개까지 쉼표로 나열하고 4개 이상이면 ` 외 ${rest}개`를 붙여 `정본: 갱신 ${len}개 (${preview})` 출력.
     - 그렇지 않고 `typeof state.canon_skip_reason === 'string' && state.canon_skip_reason.trim()`: `정본: 생략 (${reason})` 출력.
     - 둘 다 없으면: `정본: 미선언` 출력.
  4. 조건부 보충 줄 (해당 값이 있을 때만 출력):
     - `state.test_skipped === true`: `테스트 생략: ${state.test_skip_reason || '(사유 없음)'}`
     - `typeof state.qa_doc_fingerprint === 'string' && state.qa_doc_fingerprint`: `QA 재검증 기준 지문: ${state.qa_doc_fingerprint}`
- **`.claude/workflow.mjs` `commands.status()` 변경:**
  - `console.log(JSON.stringify(s, null, 2));`를 `for (const line of formatStatusSummary(s)) console.log(line);`로 교체한다.
  - 이어지는 `code editable: ...`, `formatReviewerLine(s)`, 빈 줄, `printGateLines(s, cs, gates)`, `\n명령: ${commandList()}`, `▶ <phase> 절차: ...`, ``절차: `pnpm wf steps <phase>` `` 출력은 순서와 문구를 그대로 유지한다.

### 3-2. `.claude/lib/git.mjs` 및 `.claude/lib/link-check.mjs` (신규)

> **쉬운 풀이:** 테스트 폴더에만 있던 마크다운 링크 검사 로직과 git 추적 파일 조회를 워크플로 공용 라이브러리로 옮겨, `wf check-links`가 vitest를 켜지 않고 바로 문서를 검사할 수 있게 만든다.

- **`.claude/lib/git.mjs` 추가:**
  - `listTrackedFiles(root)` → `{ ok: true, files: Set<string> } | { ok: false, error: string }`
  - 내부에서 `git(root, ['ls-files', '-z'])`를 호출한다. `r.error`가 있거나 `r.status !== 0`이면 `{ ok: false, error: ... }`를 반환하고, 성공 시 `r.stdout.split('\0').filter(Boolean)`으로 `Set<string>`을 돌려준다.
- **`.claude/lib/link-check.mjs` 신설 (`tests/docs/helpers/LinkCheck.ts` 이관 + 삭제):**
  - 기존 `LinkCheck.ts`의 공개 함수 8종(`normalizeEol`, `blankFences`, `scrubCode`, `extractLinks`, `slugifyHeading`, `collectAnchors`, `resolveTarget`, `findBrokenLinks`)과 JSDoc 타입(`DocFile`, `MarkdownLink`, `BrokenReason`, `BrokenLink`)을 그대로 ESM(`// @ts-check`)으로 이관한다.
  - 레포 문서 회귀 판정 상수·순수 함수 4종을 함께 내보낸다:
    - `CANON_SCOPE`: `/^(?:docs\/(?:design\/spec|development\/spec|planning|development\/workflow|development\/templates)\/)/`
    - `findMismatchedLinkLabels(docs)` → `string[]` (표시 텍스트가 `.md` 파일명인데 링크 대상 파일명과 다른 `파일:줄 표시=... 대상=...` 목록)
    - `findCanonToHistoryLinks(docs)` → `string[]` (`CANON_SCOPE` 문서 안의 `sessions/`·`decisions/` 대상 링크 `파일:줄 → 대상` 목록)
    - `findDeprecatedDecisionFiles(tracked)` → `string[]` (`docs/decisions/` 접두사를 가진 추적 파일 목록)
- **`.claude/workflow.mjs` `commands["check-links"]()` 변경:**
  - `runVitest(["tests/docs/DocLinks.test.ts"])` 호출을 제거하고 다음 순서로 직접 실행한다.
    1. `console.log("\n▶ 마크다운 링크·앵커 검사 (직접 실행)");`
    2. `listTrackedFiles(ROOT)` 호출 — 실패 시 `fail("git ls-files -z 실행에 실패해 링크 검사를 수행할 수 없습니다: ...")`.
    3. 추적된 `.md` 파일마다 `path.resolve(ROOT, rel)`이 `ROOT` 하위인지 확인하고 UTF-8로 읽는다. 읽기 오류(`ENOENT` 등)가 나면 해당 경로와 안내를 포함해 `fail(...)`로 중단한다.
    4. `findBrokenLinks(docs, tracked)`, `findMismatchedLinkLabels(docs)`, `findCanonToHistoryLinks(docs)`, `findDeprecatedDecisionFiles(tracked)` 네 가지를 모두 실행한다.
    5. 위반이 하나라도 있으면 stderr에 항목별 `파일:줄 → 대상` 목록을 출력하고 `fail(...)`로 종료 코드 1을 낸다.
    6. 모두 0건이면 `console.log(\`✓ 깨진 링크 없음 (문서 ${docs.length}개 검사)\`);`를 출력하고 종료 코드 0으로 끝낸다.

### 3-3. `.claude/lib/qa-doc.mjs` (신규) 및 `.claude/workflow.mjs`의 `qaDocClean`

> **쉬운 풀이:** QA 문서 검사 로직도 워크플로 공용 라이브러리로 옮겨, `wf check-qa`와 `pass review`가 vitest 전체를 띄우는 대신 대상 QA 파일 하나만 즉시 읽고 판정하게 만든다.

- **`.claude/lib/qa-doc.mjs` 신설 (`tests/docs/helpers/QaDoc.ts` 이관 + 삭제):**
  - `./link-check.mjs`에서 `normalizeEol`·`scrubCode`를 import한다.
  - 기존 `QaDoc.ts`의 순수 판정 함수 5종(`findAutoSection`, `countUncheckedInAutoSection`, `hasEvidenceLine`, `listProvisionalMarkers`, `checkSliceQaDoc`)과 `AutoSection` 타입을 ESM(`// @ts-check`)으로 이관한다.
  - 테스트 전용 상수(`BLAME_IGNORE_FILE`, `RENORMALIZE_COMMIT`)는 `tests/workflow/DocsHygiene.test.ts`로 옮긴다.
- **`.claude/workflow.mjs` `qaDocClean(state)` 변경:**
  - `QA_JUDGE_TEST` 상수, `tests/workflow/DocsHygiene.test.ts` 파일 존재 검사, `runVitest([QA_JUDGE_TEST], { WF_QA_DOC: rel })` 호출을 모두 제거한다.
  - `qaDocPath(state)`가 `docs/qa/` 디렉터리 안쪽에 있는지 확인(이탈 시 stderr 출력 후 `return false`)하고, 파일이 없으면 기존과 동일하게 `return true`를 반환한다.
  - 파일을 읽어 `checkSliceQaDoc(md)`를 직접 실행한다. 반환 배열이 비어 있지 않으면 stderr에 `✗ ${rel} QA 문서 미확정:`과 위반 줄 목록을 출력하고 `return false`를 반환한다.
  - 기존 `state.qa_doc_fingerprint` 동일 여부 재검증 검사는 그대로 유지한다.

### 3-4. `WfSandbox` 보강 및 기존·신규 테스트 동기화

> **쉬운 풀이:** 이제 샌드박스 테스트에서도 QA 검사와 링크 검사가 가짜 통과 대신 실제로 동작하므로, 샌드박스 기본 QA 문서에 자동 검증 절을 채워 기존 테스트를 살리고 새 동작의 회귀 테스트를 추가한다.

- **`tests/workflow/helpers/WfSandbox.ts`:**
  - 기본 `qaDoc` 스텁(`qaProvisional !== true`)에 `## 4. 자동 검증`, `- [x] 기본 테스트`, `**통과 근거:** 피처 1/1, 전체 1/1`을 포함한다.
  - `qaProvisional: true` 스텁에도 자동 검증 절과 통과 근거를 함께 두어 미확정 표시 1건만 깔끔하게 위반하도록 맞춘다.
  - 더 이상 필요하지 않은 빈 파일 스텁 `c2['tests/workflow/DocsHygiene.test.ts'] = '';`을 제거한다.
- **기존 테스트 import·계약 동기화:**
  - `tests/docs/helpers/DocFs.ts`: `.claude/lib/git.mjs`의 `listTrackedFiles`와 `.claude/lib/link-check.mjs`의 `DocFile` 타입을 사용하도록 정리한다.
  - `tests/docs/helpers/CanonRef.ts`: `./LinkCheck` import를 `../../../.claude/lib/link-check.mjs`로 변경한다.
  - `tests/docs/DocLinks.test.ts`: `.claude/lib/link-check.mjs`에서 판정 함수 4종과 `CANON_SCOPE`를 import해 사용하고, `wf check-links가 이 파일을 가리킨다` 테스트를 `.claude/lib/link-check.mjs` 직접 import + `tests/docs/helpers/LinkCheck.ts` 부재 확인(W4 단일 진실)으로 갱신한다.
  - `tests/workflow/DocsHygiene.test.ts`: `../../.claude/lib/qa-doc.mjs` import로 변경하고 `BLAME_IGNORE_FILE`·`RENORMALIZE_COMMIT` 상수를 파일 내부로 이동한다. 죽은 통로가 된 `describe.runIf(process.env.WF_QA_DOC)` 블록을 제거하고, `workflow.mjs`의 `./lib/qa-doc.mjs` 직접 import 및 `tests/docs/helpers/QaDoc.ts` 부재 확인 가드를 추가한다.
  - `tests/workflow/ClaudeMdSplit.test.ts` (L197–198): QA 게이트가 이제 직접 판정한다는 사실에 맞게 주석을 갱신한다.
  - `tests/workflow/TestsFolderRefactor.test.ts` (L407–415): `check-links`가 `runVitest` 대신 `.claude/lib/link-check.mjs`를 직접 호출하고 `git: true` 샌드박스에서 깨진 링크를 실제로 차단하는 검증으로 갱신한다.
  - `tests/workflow/WfReviewerAndOps.test.ts` (L616–625): `check-links` 테스트 저장소를 `git: true`(기본값)로 맞춰 실제 git 추적 기반 동작을 검증한다.
- **신규 피처 테스트 (`tests/workflow/WfCliCostTrim.test.ts`):**
  1. `formatStatusSummary` 단위 테스트: 정상 상태, `ts_check_scope` 유무, `canon_updated` 3개 이하 vs 4개 이상 축약, `canon_skip_reason`, `test_skipped`, `qa_doc_fingerprint`, 레거시 상태 파일(필드 누락) 처리.
  2. `wf status` E2E 테스트: raw JSON 키(`"docs_delivered"`, `"verification": {`) 부재, 출력 길이 상한(1,500자 미만), 기존 계약 줄(`code editable`, `리뷰어`, `적용 판정`, `명령`, 마지막 줄 ``절차: `pnpm wf steps <phase>` ``) 유지.
  3. `wf check-links` 직접 실행 E2E 테스트: 정상 저장소 통과, 깨진 링크·표시 텍스트 불일치·정본→세션 역참조·`docs/decisions/` 추적 파일 각각 종료 코드 1 차단, 비-git 저장소(`git: false`) 종료 코드 1 차단, 삭제 후 미스테이징 추적 파일(`ENOENT`) 차단.
  4. `wf check-qa` 및 `pass review` 직접 실행 E2E 테스트: 기본 보강 스텁 통과, `qaProvisional: true` 차단, 자동 검증 절 누락·미체크 항목·통과 근거 누락 차단, `invalidate` 후 지문 미변경 시 재검증 차단.
  5. 실물 정합성 테스트: `ops-skill-routing.md` 직접 실행 서술, `GEMINI.md` 5번 규칙(`check-links`·`check-qa` 샌드박스 유지 이동 및 24,000B 상한 유지).

### 3-5. 정본·지침·백로그·대기열 동기화

> **쉬운 풀이:** 바뀐 명령 동작을 운영 정본과 Antigravity 샌드박스 규칙에 맞추고, 합의된 백로그 4건(`F176b` 폐기, `F130` 1순위 승격, `F177` 신규 등재, `shell-parser-agy.mjs` 결함 3건 미등재 확정)을 문서에 반영한다.

- **`docs/development/spec/ops-skill-routing.md` (`canon-done` 대상):**
  - 「테스트 실행 출력 경량화」 절 마지막 불릿을 `ready-impl`만 `vitest-compact.mjs`를 쓰고 `check-links`·`check-qa`는 vitest 없이 `.claude/lib/` 판정 모듈을 직접 실행한다고 갱신한다.
- **`GEMINI.md` 5번 규칙:**
  - `check-links`·`check-qa`를 Windows 전용 `BypassSandbox: true` 목록에서 샌드박스 유지(무확인) 목록으로 이동한다.
- **`docs/development/next-up.md`:**
  - `§0`에서 `F176b` 행을 제거하고 `BacklogTwoTier.test.ts` 플레이스홀더 규칙에 맞는 빈 행(`| — | — | — | — | — |`)으로 비운다.
  - `§1` 1순위에 `F130`을 추가하고 기존 `P-3a`를 2순위, `P-3-gate`를 3순위로 조정한다.
- **`docs/development/backlog-implement.md`:**
  - `F130` 행을 제거한다(`next-up.md` `§1` 승격으로 중복 방지). `F126`은 `pr-ready` 상태 확정 시 완료 아카이브로 이관한다.
- **`docs/development/backlog-implement-archive.md`:**
  - 최상단에 `### 폐기 — PR승인 상태 확정 단일 커밋·푸시 스크립트 통합 (2026-12-21)` 절과 `F176b` 폐기 기록을 추가한다.
- **`docs/development/backlog-docs.md`:**
  - `## 문서 규칙 · 절차 문서` 표에 `F177`(상태: `열림`, 우선: `중`, 항목: `📐 0단계·planning 컨텍스트 절감 — 경량 조회 원칙 및 횡단 조사 서브에이전트 분리`, 요약: (1) 0단계 경량 조회·200줄 이상 파일 전문 읽기 금지, (2) 0단계·`planning` 횡단 조사 `research` 서브에이전트 위임, `F165`와 함께 처리 후보) 행을 추가한다.
- **폐기 결정 기록 (`shell-parser-agy.mjs` 결함 3건):**
  - 이전 `F176b` 검토 중 제기된 `shell-parser-agy.mjs` 결함 3건은 실익·재현 조건 검토 끝에 백로그에 등재하지 않고 폐기하는 것으로 2026-12-21 확정했다.

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:** `game/**` 변경이 없으므로 `pnpm wf skip-qa "워크플로 CLI·테스트·문서 전용 슬라이스(game/** 변경 없음)"`을 기록하고, `tests/workflow/WfCliCostTrim.test.ts`를 먼저 작성해 RED 실패를 확인한 뒤 `pnpm wf ready-impl`로 진입한다.
2. **`implementation`:** `.claude/lib/` 3개 모듈 신설 및 `git.mjs`·`workflow.mjs` 수정 → 구 헬퍼 2종 제거 및 기존 테스트 동기화 → `ops-skill-routing.md`·`GEMINI.md`·백로그 4종 동기화 → `pnpm wf canon-done docs/development/spec/ops-skill-routing.md` 기록 → 피처 테스트와 관련 스위트 GREEN 확인.
3. **`verification`:** `pnpm wf start-verification`으로 전체 검증(`tsc`·`biome`·전체 `vitest`) 통과 확인 → 선택된 독립 코드 리뷰어 실행(`pass review`) → `.claude/workflow.mjs`·`.claude/lib/**` 변경(`CSO_PATHS`)이므로 사용자 보안 점검 요청 여부 확인 → Draft PR 생성.
4. **`user-verification` · `pr-ready`:** 사용자 확인 및 `PR승인` 뒤 `F126`을 `backlog-implement.md`에서 `backlog-implement-archive.md`로 완료 이관하고 머지한다.

---

## 5. 승격 항목 상세 보존 (`F130`)

`next-up.md` `§1` 1순위로 승격하며 `backlog-implement.md`에서 이관한 `F130` 원문(출처: `74027d5:docs/development/backlog-implement.md`):

- **배경:** `feat/workflow-diet` 뒤 통합 검사가 약 7초에서 약 13초로 늘었다. 늘어난 시간은 대부분 테스트가 `node .claude/workflow.mjs`와 편집 잠금 훅을 별도 프로세스로 약 100번 띄우는 데서 나온다(2026-10-11 실측: 전체 테스트 약 10.2초, `WorkflowDiet.test.ts` 9.8초, `ClaudeMdSplit.test.ts` 5.2초). 프로세스를 띄워야 하는 까닭은 `workflow.mjs`가 실패하면 `fail()`에서 `process.exit(1)`로 끝나고, 절차 문서 배달도 이 종료에 기대기 때문이다.
- **작업 순서:** 가. 프로세스 하나를 띄우는 시간을 Windows와 맥에서 잰다. 나. 배달 로직(`deliverAfterDispatch`)을 `.claude/lib/`로 옮긴다 — 이것을 하지 않으면 `ClaudeMdSplit.test.ts`가 가장 느린 파일로 남는다. 다. 실패를 `process.exit` 대신 결과값이나 예외로 돌려주고, 배달 여부를 그 결과로 정한다. 라. 명령 처리 부분을 함수로 내보내고 git·통합 검사·vitest 실행 함수를 함수 인자로 받게 한다(환경변수로 바꾸는 입구는 만들지 않는다). 마. 실제 프로세스를 띄우는 테스트는 몇 개만 남긴다. 바. 시간을 다시 잰다. 실제 git 동작을 확인하는 테스트의 임시 저장소는 그대로 둔다.
- **함께 할 것:** `sharedRepo`가 테스트 실행 순서에 기대므로 그 `describe`에 `{ shuffle: false }`를 준다. `DocsHygiene.test.ts`의 `invalidate` 테스트는 git이 필요 없으니 `makeRepo({ git: false })`로 바꾼다. 이 일을 하고도 느리면 도구 파일이 바뀐 작업에서만 도구 테스트를 돌리는 방법을 검토한다. `F125`(명령 처리 코드를 `.claude/lib/`로)와 겹치므로 함께 본다. (출처: 저장소 밖 외부 검토, 2026-10-11)
