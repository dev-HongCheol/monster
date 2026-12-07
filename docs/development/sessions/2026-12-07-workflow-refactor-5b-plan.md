# 워크플로 문서 리팩터 5b — 후반부 절차 문서 4종 및 스킬 라우팅 문체·중립화·감축

- **작성:** 2026-12-07 (독립 설계 리뷰 1차 개정 반영)
- **브랜치:** `feat/workflow-refactor-5b`
- **상태:** 진행 중
- **확정 리뷰어:** `gpt` (`codex exec` — 사용자 선택 반영, `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`workflow/verification.md`](../workflow/verification.md) · [`workflow/user-verification.md`](../workflow/user-verification.md) · [`workflow/pr-ready.md`](../workflow/pr-ready.md) · [`workflow/README.md`](../workflow/README.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) — 후반부 절차 문서 4종의 문체·어순을 다듬고 도구 중립화·검증 완료 증거 규율을 반영하며 글자 수를 줄이고, 스킬 라우팅 정본을 Claude·Antigravity 공존 기준으로 동기화한다
- **백로그:** `F121`(배달 절차 문서 합계 실측 갱신 및 목표치 조정안 제시), `F116`(`workflow/*.md` 전체 정리 완료 진척 기록), `F160`(출처 칸 인수인계 링크 갱신), `F164`(`stash@{0}` `backlog-F164-pending` 1줄 정식 등재 및 스태시 정리)
- **고치는 파일 (구현 단계 기준 7개 + 이 계획 문서, 상태 파일 `.claude/workflow-state.json` 제외):** `docs/development/workflow/verification.md` · `docs/development/workflow/user-verification.md` · `docs/development/workflow/pr-ready.md` · `docs/development/workflow/README.md` · `docs/development/spec/ops-skill-routing.md` · `docs/development/backlog-docs.md` · `docs/development/backlog-implement.md` · `docs/development/sessions/2026-12-07-workflow-refactor-5b-plan.md`(이 문서). 검증 단계에서 `docs/qa/workflow-refactor-5b-review-issues.md`(새로 만듦), `pr-ready` 단계에서 이 계획 문서(상태 `완료`)를 갱신한다.

---

## 1. 목표와 배경

직전 5a([`2026-12-07-workflow-refactor-5-plan.md`](2026-12-07-workflow-refactor-5-plan.md) §5)가 후반부 슬라이스인 이번 `5b`에 넘긴 과제는 다섯 가지다.

1. **후반부 절차 문서 4종 문체·어순 정리:** `docs-writing-style.md` 기준에 어긋나는 굳은 말투(「든다」·「들고」·동사 「선언한다」), 영어 용어의 한국어 조사 결합(`push해야`·`diff에`·`assignee로`·`staged 파일`), `phase`/`플랜`/`세팅` 혼용을 자연스러운 한국어(`단계`·`계획`·`설정`)로 통일한다. 단, 공식 용어 **「정본 선언 게이트」**, `QaDoc.ts` 파서 리터럴 `` `스킵 — <사유>` ``, `workflow/README.md`의 테스트 고정 표 `` `<phase>` `` 열·`PHASE_MIN_EFFORT`·명령 인자 `<phase>`는 그대로 유지한다.
2. **도구 중립화와 검증 규율 내장:** `verification.md` 38·55행의 특정 도구 지칭(`Codex`·`Claude`·`superpowers:verification-before-completion`)을 걷고, 도구 무관한 완료 검증 규율(최신 변경본 실행·검사 증거 확인, 미검증 항목·잔여 위험·되돌리기 방법 기록, 실행 증거 없는 완료 보고 금지)을 직접 내장한다. `ops-skill-routing.md`의 11·16·26~32·69·71·73행도 Claude·Antigravity 공존 전체 기준의 조건부 선택 호출과 `ops-environment.md` §2~§4 절 번호에 맞춰 동기화한다.
3. **인과·규칙 손실 없는 글자 수 감축 (`F121`):** 배달 절차 문서 6개의 현재 합계는 13,039자(상한 13,575자, 여유 536자)다. 이번 5b에서 후반부 3종(현재 7,934자)의 핵심 인과·예외·실패 증상을 하나도 빠뜨리지 않은 채 **6,811자(-1,123자)**로 줄여 전체 6개 합계를 **11,916자**(상한 대비 여유 **1,659자**, 5a 시작 전 13,458자 대비 총 **-1,542자**)로 낮춘다.
4. **지시어 모호성 해소와 정본 위임:** `user-verification.md` 마지막 문단의 모호한 지시어 「위 1번」(바로 앞 `.meta` 커밋 1번으로 오독 가능)을 `` `### 1. 문서 정리` ``로 명시하고 `.meta` 배경 설명은 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) 링크로 연결한다. `pr-ready.md`의 `gbrain` 색인 갱신 절차 경로도 [`ops-gbrain.md`](../spec/ops-gbrain.md) §6.2 상대 링크로 연결한다.
5. **테스트·앵커 고정 계약 100% 보존:** `WfGateAndHookPolish.test.ts`·`DocsReferences.test.ts`·`AgyHookUxPolish.test.ts`·`WfReviewerAndOps.test.ts`·`ClaudeMdSplit.test.ts`·`DocLinks.test.ts`의 모든 고정 문자열과 절 번호·앵커 참조를 유지한다.

### 성공 기준

- `verification.md`·`user-verification.md`·`pr-ready.md`·`workflow/README.md`·`ops-skill-routing.md`에서 굳은 말투(「든다」·「들고」), 본문 서술의 `phase`·`플랜`·`세팅`, 영어 조사 결합 표현, 도구 편향(`Codex`·`Claude`·`superpowers:verification-before-completion` 상시 호출)이 제거된다.
- `verification.md`에 최신 변경본 실행·검사 증거 확인, 미검증 항목·잔여 위험·되돌리기(롤백) 방법 기록, 실행 증거 없는 완료·통과 보고 금지 규율이 반영되고, `QaDoc.ts` 리터럴 `` `스킵 — <사유>` ``와 공식 용어 「정본 선언 게이트」, `BASE`·`HEAD` 계산 명령(`git merge-base origin/main HEAD`, `git rev-parse HEAD`)이 유지된다.
- `ops-skill-routing.md`가 대형 기획 스킬·`superpowers`의 `executing-plans`·`test-driven-development`·`verification-before-completion` 상시 호출 의무 제거를 Claude·Antigravity 공존 공통 기준으로 반영하며, 69행(도구 스택 관계)·71행(`ops-environment.md` §2~§4 및 에이전트 재시작)까지 공존 기준으로 동기화된다.
- 아래 고정 계약이 모두 유지된다.
  - `verification.md`: `## 선택 — 보안 (\`pass cso\`, 요청 시만)`, `## 필수 게이트 — 코드 리뷰 (\`pass review\`)` (앵커 `#필수-게이트--코드-리뷰-pass-review` 포함)
  - `user-verification.md`: `백로그 행은 요약이지 본문이 아니다`, `` `CLAUDE.md`의 「문서 정리 규칙」 `` 부재, `### 1.` 절 번호
  - `pr-ready.md`: `「문서 정리 규칙」` 부재, `` `gh pr ready` `` 포함 및 `` `gh pr ready <PR>` `` 부재, `## 1.`·`## 2.`·`## 3.` 절 번호
  - `workflow/README.md`: `요청 시 선택`, `최소 생각 레벨`, `PHASE_MIN_EFFORT`, `PHASES` 7행의 `` `<phase>` ``·최소 생각 레벨 매칭
  - `ops-skill-routing.md`: `요청 시`, `set-reviewer`, `"" | codex exec`, `[!WARNING]`, `# 🔄`, `--reporter=dot`, `systematic-debugging`, `## 독립 코드 리뷰어 스위칭과 자동 폴백` 앵커
- 배달 절차 문서 6개 합계가 13,039자에서 **11,916자**(-1,123자, 상한 13,575자 대비 여유 1,659자)로 줄어든다.
- `pnpm wf check-docs`, `pnpm wf check-links`, `pnpm wf verify`(biome·타입·전체 테스트)가 모두 통과한다.

### 백로그 3종 확인 결과

- `docs/development/backlog.md` (게임): 이번 슬라이스와 겹치는 항목 없음.
- `docs/development/backlog-implement.md` (코드):
  - **`F160` (중) — 출처 링크 갱신:** 출처 칸의 마지막 링크를 `2026-12-07-workflow-refactor-5-plan.md §5`에서 이 계획 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 유지).
  - **`F164` (`git stash` `backlog-F164-pending`) — 정식 등재 확정:** 사용자 결정에 따라 이번 5b에서 `backlog-implement.md` F-5 표에 `F164` 1줄을 정식 등재하고 `stash@{0}`(`backlog-F164-pending`)을 정리한다(실제 훅·절차 통합 구현은 별도 후속 슬라이스 범위).
  - `F129`·`F159`·`F161`·`F163`은 코드/훅 변경 범위라 열어 둔다.
- `docs/development/backlog-docs.md` (문서):
  - **`F121` (중) — 실측 갱신:** 배달 절차 문서 6개 합계 실측 문장의 숫자를 `11,916자`로 갱신한다(목표치·`STEP_DOC_LIMIT` 조정 여부는 §2.2 참조).
  - **`F116` (중) — 진척 기록:** 남은 일 ①에서 `workflow/*.md`를 빼고 끝에 `5a·5b가 \`workflow/*.md\` 전체 정리를 마쳤다.` 한 줄을 더해 절차 문서 축 정리가 끝났음을 남긴다.
  - `F71`·`F75`·`F96`·`F117`·`F158`·`F162`는 별도 슬라이스 범위라 열어 둔다.

---

## 2. 대안 비교와 핵심 결정

### 2.1 후반부 4종 + `ops-skill-routing.md` 단일 PR 구성

- **기각안 A (`ops-skill-routing.md` 별도 분리):** `verification.md`에서 `superpowers:verification-before-completion`을 제거하면서 `ops-skill-routing.md` 32·69·71행을 낡은 채로 두면, 같은 저장소 안에서 정본끼리 상시 호출 여부가 정면으로 모순된다.
- **기각안 B (`verification.md`와 `user-verification.md`·`pr-ready.md`를 5b/5c로 재분할):** 핵심 변경 대상이 문서 5개이며, `user-verification.md` §1 ↔ `pr-ready.md` §1과 `verification.md` ↔ `ops-skill-routing.md`가 서로 짝을 이루므로 재분할 시 검토 왕복만 늘어난다.
- **채택안 (5b 단일 PR):** 핵심 문서 5개 + 백로그 2개로 작은 PR 기준(5~8개 파일)을 지키며 정본 간 모순 없이 5단계를 완결한다.

### 2.2 `F121` 10,000자 목표와 `STEP_DOC_LIMIT` (13,575자) 처리

- **현황:** 5a·5b 완료 후 배달 절차 문서 6개 합계는 **11,916자**다(전반부 5,105자 + 후반부 6,811자). 2026-10-06에 `F121`이 10,000자 목표를 세웠을 때보다 작은 PR·설계 점검·리뷰어 선택·쉬운 풀이·RED 품질·승인 범위·컨텍스트 35%·최신 실행 증거 규율이 새로 내장됐다. 여기서 1,916자를 더 깎아 10,000자에 맞추려면 에디터 조립 레시피나 `.meta`/실패 증상 인과를 삭제해야 하므로 `docs-writing-style.md`의 인과 복원 원칙에 어긋난다.
- **기각안 A (인과를 줄여 10,000자 강제 달성):** 규칙 이유와 실패 증상이 빠져 다음 슬라이스의 절차 위반 위험이 커진다.
- **기각안 B (이번 문서 전용 PR에서 `ClaudeMdSplit.test.ts` 코드 수정):** 5b는 문서 전용 슬라이스(`skip-test`·`skip-qa`)이므로 테스트 코드를 섞지 않는다.
- **채택안 (5b 실측 기록 + 조정 방향 제안):** 이번 5b는 11,916자 실측만 `F121`에 반영하고, **12,000~12,200자선으로 `STEP_DOC_LIMIT`을 하향 조정하며 `F121`을 닫는 작업**은 7단계 끝(또는 `F130`/`F125` 등 다음 도구 슬라이스)에서 코드 변경과 함께 처리하도록 §5에 넘긴다.

### 2.3 `verification.md`·`pr-ready.md` 절 제목에 게이트 이름 노출

- `workflow/README.md`는 같은 단계가 두 번째로 배달될 때 `##` 제목만 출력되므로 제목에 게이트 이름을 드러내도록 정한다.
- `verification.md`는 기존 테스트·앵커가 고정한 두 제목(`## 선택 — 보안 (\`pass cso\`, 요청 시만)`, `## 필수 게이트 — 코드 리뷰 (\`pass review\`)`)을 유지하고, 외부 앵커 참조가 0건인 앞의 두 절만 `## QA 문서 확정 (\`check-qa\`)`·`## 정본 맞춤 (\`canon-done\` · \`canon\` · \`canon-skip\`)`으로 바꿔 게이트를 제목에서 바로 읽히게 한다.
- `pr-ready.md`는 외부에서 `§1`·`§2`·`§3` 번호로 참조하므로 번호를 모두 유지하되 2절 제목을 `## 2. Draft 해제와 머지 (\`pr-done\`)`로 보강한다.

### 2.4 `QaDoc.ts` 파서 리터럴과 `user-verification.md` 지시어 보정

- `tests/helpers/QaDoc.ts:50`의 `EVIDENCE` 정규식이 `스킵\s*[—-]\s*\S`를 검사하므로 `verification.md`의 `` `스킵 — <사유>` ``는 영어 외래어라도 리터럴 계약으로서 그대로 유지한다.
- `user-verification.md` 말미의 「위 1번으로 되돌려 처리한다」는 직전 번호 목록(`1. 모든 신규 .meta 커밋·푸시`)과 겹쳐 오독 위험이 있으므로 `` `### 1. 문서 정리`로 되돌려 처리한다 ``로 대상을 명시한다.

---

## 3. 변경 파일별 구체 문구

### 3.1 `docs/development/workflow/verification.md` (`3,627자 → 3,215자`, `-412자`)

> **쉬운 풀이:** 검증 단계 안내에서 도구별 편향 표현(`Codex`·`Claude`·`verification-before-completion`)과 반복 문장을 걷고, 최신 실행 증거 확인과 미검증·위험·되돌리기 기록 규율을 직접 넣는다. QA 통과 근거 리터럴(`스킵 — <사유>`)과 보안·리뷰 게이트 제목 계약은 그대로 지킨다.

```md
# verification — AI 검증

통합 검사(biome·타입·전체 테스트)는 `start-verification`에서 통과했다. 이 단계의 필수 검사는 `pnpm wf pass review`로 기록하는 코드 리뷰다(`/cso`는 요청 시 선택). `pass review`가 통합 검사를 재실행해 통과하면 `user-verification`으로 넘어가며 코드 편집이 잠긴다. 적용 대상은 `pnpm wf status`에서 확인한다.

**중간에 코드를 고쳤으면(리뷰 지적 수정 포함) `pnpm wf invalidate`로 판단 검사 기록을 지우고 리뷰를 다시 한다(`/cso`는 요청 시 재실행).** 고친 코드가 재검토 없이 머지되는 일을 막기 위해서다(biome 형식 수정만 있으면 예외).

## QA 문서 확정 (`check-qa`)

유효한 `skip-qa`가 아니면 아래 둘을 마쳐야 `pass review` 전이가 통과한다(`pnpm wf check-qa`로 사전 확인).

1. `docs/qa/<feature>-test.md`의 `## N. 자동 …` 절 항목을 `[x]`로 바꾸고 절 머리에 통과 근거를 적는다(날짜, 피처 N/N, 전체 스위트 M/M — 통합 검사 vitest 줄을 옮기며, 자동 검사가 없으면 `스킵 — <사유>`로 적는다). Draft PR은 다음 단계에서 만드므로 PR 번호는 적지 않는다.
2. 프리팹·씬·에디터 연결을 실제 컴포넌트(`@property`·노드·부모)에 맞춰 확정하고 `(잠정 …)`·`(가칭 …)`를 `(확정)`으로 바꾼다. 문서와 코드가 어긋나면 코드가 기준이다.

## 정본 맞춤 (`canon-done` · `canon` · `canon-skip`)

이번 슬라이스가 현재 명세를 바꿨다면 정본에 반영한다(세션·QA에만 남기면 다음 사람이 시점 기록을 명세로 읽는다). 질문별 정본은 `CLAUDE.md` Knowledge Base 표에 있다.

| 상황 | 명령 |
|---|---|
| 기존 정본 수정 | `pnpm wf canon-done <경로...>` |
| 새 정본 생성 | `pnpm wf canon <분류>-<주제> "<제목>" "<답하는 질문>"` (디자인은 `--design`) |
| 바꾼 명세 없음 | `pnpm wf canon-skip "<사유>"` |

코드 동작만 바뀌었으면 JSDoc이 정본이므로 별도 문서를 만들지 말고 `canon-skip`에 그렇게 적는다. 새 개발 정본의 파일명 규칙은 [`../spec/README.md`](../spec/README.md)에, 디자인 정본 접두사는 [`../../design/spec/README.md`](../../design/spec/README.md)에 있다.

셋 중 하나를 기록하지 않으면 정본 선언 게이트가 전이를 막는다. `invalidate`·`start-verification`이 기록을 지우므로(코드가 바뀌면 명세 판단도 낡는다) 이 단계 진입 뒤에 기록하며, 구현 중 `canon`으로 만든 문서는 `canon-done`으로 다시 기록한다.

## 커밋

기능 단위로 순차 커밋한다(husky가 스테이징된 파일에 `biome check --write`를 자동 실행한다). 리뷰·`/cso` 전에 커밋해야 대상 커밋이 고정되고 요청 시 `pass cso` 기준 커밋이 정확해진다. 새 문서를 가리키는 링크는 그 문서를 `git add`해야 링크 검사를 통과한다.

## 선택 — 보안 (`pass cso`, 요청 시만)

도구별 호출은 [스킬 라우팅](../spec/ops-skill-routing.md)을 따른다. `pnpm wf status`에 대상 변경(`CSO_PATHS` — 개발 장비 실행 코드·자동화·의존성)이 있고 사용자가 요청하면 `/cso`로 OWASP·STRIDE 점검을 한다. 게임 코드는 결제·로그인·외부 연동이 없어 지금은 대상이 아니며, 그런 코드가 들어오면 `CSO_PATHS`에 더한다. 수정 뒤 재점검은 `status`의 「다음 /cso (요청 시)」 명령으로 바뀐 부분만 본다.

이슈는 `docs/qa/<feature>-security-issues.md`에 기록해 즉시 수정하고 "수정됨" 표시 뒤 `pnpm wf invalidate`를 실행한다. 재실행 시 기존 문서를 보존하고 신규 이슈만 추가하며, 모두 "수정됨"이면 `pnpm wf pass cso`를 실행한다.

## 필수 게이트 — 코드 리뷰 (`pass review`)

구현 대화와 분리된 읽기 전용 리뷰어에 [리뷰 템플릿](../templates/code-reviewer.md)의 변경 요약·계획·BASE(`git merge-base origin/main HEAD`)·HEAD(`git rev-parse HEAD`)를 채워 넘긴다(호출·스위칭·자동 폴백: [스킬 라우팅](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)).

검토한 BASE·HEAD와 이슈별 심각도·위치·근거(이슈가 없으면 확인 범위·결과)를 `docs/qa/<feature>-review-issues.md`에 적는다. 기존 문서가 있으면 덮어쓰지 않고 하단에 "재리뷰 (커밋 SHA 또는 차수)" 절을 추가해 "수정됨" 항목을 유지하며 상단 리뷰 커밋만 최신 SHA로 갱신한다.

- **Critical·Important (버그·타입·보안·요구사항·가독성):** 즉시 고치고 "수정됨"을 표시한다. Minor는 판단해 고치거나 백로그에 남긴다.
- **게임 정책·설계 지적:** 기록만 하고 사용자 요청 시만 수정한다.

`pass review` 전에 **최신 변경본의 실행·검사 증거**를 직접 확인하고, 미검증 항목·잔여 위험·되돌리기(롤백) 방법이 있으면 문서와 보고에 남긴다(실행 증거 없이 완료·통과 보고 금지). 추가 수정이 없으면 `pnpm wf pass review`를 실행한다.

## 마무리

`pass`가 실행한 통합 검사가 형식 차이만으로 실패하면 `pnpm wf verify`로 고쳐 커밋한 뒤 같은 `pass`를 다시 실행한다. 타입·린트·테스트 실패 시 판단 검사 기록이 초기화되므로 수정 후 위 절차를 다시 돈다.

게임 코드를 바꾼 슬라이스는 Cocos로 프로젝트를 한 번 연 장비에서 검증한다. `game/temp/`가 없으면 타입 검사 범위가 `logic-only`가 되어 `approve-pr`이 막히므로 Cocos로 연 뒤 `pnpm wf rework` → `pnpm wf start-verification`으로 다시 돈다.
```

### 3.2 `docs/development/workflow/user-verification.md` (`3,108자 → 2,508자`, `-600자`)

> **쉬운 풀이:** Draft PR 생성과 사용자 검증 단계의 중복 문장을 압축하고 영어 조사 결합(`push해야`·`assignee로`)과 모호한 지시어(「위 1번」)를 정리하며, `.meta` 배경 설명은 정본 링크로 연결한다.

```md
# user-verification — Draft PR과 사용자 검증

에디터 설정과 인게임 테스트는 **사용자가 한다.** AI는 문서 정리, Draft PR 생성, `PR 승인` 뒤 마무리를 맡는다.

## 진입하면 순서대로

### 1. 문서 정리 — PR을 올리기 전에 한다

세션·계획 문서를 구현에 맞춰 최신화하고, **이번 슬라이스가 건드린 문서만** 훑는다(전수 점검은 아니다). 정본 내용 보강은 앞 단계 정본 선언 게이트 소관이고, 여기는 자주 읽는 문서(세 백로그·`docs/design/` 정본·`CLAUDE.md`)가 슬라이스마다 부풀어 조회 비용이 느는 것을 막는 자리다. "완료" 상태 변경과 아카이브 이동은 사용자 검증 뒤(`pr-ready`)에 한다(리워크 시 되돌림 방지).

- **백로그 행은 요약이지 본문이 아니다.** 길어진 항목은 상세를 출처 문서로 옮기고 행을 줄인다([`../backlog.md`](../backlog.md) 머리말 기준).
- **출처에 "이 대화"를 남기지 않는다.** 슬라이스 밖 결정과 접은 안도 세션 문서로 적고 행에서 링크한다([`../spec/docs-references.md`](../spec/docs-references.md) §11). 근거 적을 자리가 없으면 행이 부푼다.
- **낡은 참조·참조 규칙 확인:** 아카이브로 옮긴 항목 ID 참조, 닫은 항목의 "진행 중" 표기, 깨진 링크를 고치고 [`../spec/docs-references.md`](../spec/docs-references.md)의 기계 미검출 조항을 손으로 확인한다.

정리 뒤 푸시해야 Draft PR 변경 내역에 반영된다. 머지 직전에 고치면 미검토 변경이 머지되므로, 8·9단계 허용 변경은 상태 표시(계획 "완료", 백로그 상태, 아카이브 1줄 이동)뿐이다. 리워크 재진입 때도 푸시 전에 다시 훑는다.

### 2. 검토용 Draft PR 생성

푸시 후 `gh pr create --draft`로 PR을 만들고(Merge 버튼 비활성화로 실수 머지 방지) 담당자(assignee)에 레포 소유자를 지정한다. 리워크 재진입으로 Draft PR이 이미 있으면 새로 만들지 않고 푸시로 변경 내역을 갱신하며, 설명·검증 결과가 바뀌었으면 `gh pr edit --body-file <파일>`로 본문을 갱신한다.

**신규 `.meta`는 하나도 넣지 않는다.** AI는 `.meta`를 만들지 않으며 작업 중 생긴 것은 푸시 전에 뺀다. 모든 신규 `.meta`는 사용자 테스트에서 Cocos가 만들고 `PR 승인` 시점에 커밋한다([`../spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md)).

### 3. 사용자에게 알린다

"7단계입니다. Draft PR(`<링크>`)의 `Files changed`와 `docs/qa/<feature>-test.md` 체크리스트(QA 생략 시 계획 문서의 손 확인 목록)를 참고해 에디터 설정 및 인게임 테스트를 진행해 주세요."

## PR 본문 작성 규칙 (Draft 생성·갱신·머지 공통)

작성 전에 [`docs-writing-style.md`](../spec/docs-writing-style.md) 「PR 본문은 사람이 한 번 읽고 넘기는 글이다」를 읽고 아래 네 항목을 상세히 적는다.

- **변경 배경과 목적:** 무엇을 왜 바꾸는지 설명한다.
- **파일·로직 단위 변경 설명:** 핵심 파일별 변경·이유와 신규 로직의 입력→처리→출력 흐름을 풀어 써 리뷰어가 코드를 열기 전에 맥락을 잡게 한다.
- **리뷰 중점 포인트:** 집중 검토할 지점, 트레이드오프, 의도적 결정을 적는다.
- **테스트·검증 방법:** 자동 테스트 결과(N/N)와 수동 검증 항목을 적는다.

## 사용자가 하는 일

에디터에서 씬 노드를 구성하고 `@property`를 연결한 뒤(QA 체크리스트 참고) 수동 인게임 테스트를 한다. **버그가 나오면** 사용자가 `리워크`를 입력하고 AI가 `pnpm wf rework`로 구현에 복귀한다(검증 초기화·편집 재개방). **Draft PR은 닫지 않고** 재진입 시 푸시와 본문 수정으로 갱신한다.

## 나가는 게이트: `approve-pr`

사용자가 **`PR 승인`**을 입력하면 순서대로 실행한다.

1. 사용자 테스트 중 Cocos가 만든 **모든 신규 `.meta`**(순수 로직 `.ts`·`resources/*.json` 포함)를 먼저 커밋·푸시한다.
2. `pnpm wf approve-pr`을 실행한다.

에셋 변경 시 미추적 `.meta` 누락이 있으면 차단된다(타 환경 UUID 재생성으로 씬·프리팹 참조 깨짐 방지, [`../spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §2·§4). 누락분을 커밋하고 다시 승인받으며, `pnpm wf check-meta`로 미리 확인할 수 있다. 이 시점에 문서를 더 손봐야 하면 누락이므로 미검토 변경이 생기지 않게 `### 1. 문서 정리`로 되돌려 처리한다.
```

### 3.3 `docs/development/workflow/pr-ready.md` (`1,199자 → 1,088자`, `-111자`)

> **쉬운 풀이:** Draft 해제·머지·gbrain 색인 갱신 절차를 간결한 한국어로 다듬고 `pr-done` 게이트 이름을 제목에 드러내며, 백로그 상태 어휘 정리·커밋 타입 기준·미검토 머지 방지·`sources_status` 확인 인과를 빠짐없이 남긴다.

```md
# pr-ready — Draft 해제와 머지

Draft PR과 문서 정리는 이전 단계에서 끝났다. 여기서는 상태 표시 확정, Draft 해제, 머지 세 가지만 한다.

**이 단계에서 문서에 허용되는 변경은 상태 표시뿐이다.** 내용을 옮기거나 줄이면 미검토 변경이 그대로 머지된다.

## 1. 상태 표시 확정

세션·계획 문서 상태를 "완료"로 바꾸고, 백로그 항목의 상태 어휘를 맞추며 완료 항목은 표에서 빼 아카이브로 한 줄 옮긴다(게임 `backlog-archive.md`, 코드·문서 `backlog-implement-archive.md`). 정리 누락(길어진 백로그 행·낡은 참조·깨진 링크)이 보이면 **여기서 고치지 말고** 이전 단계로 되돌려 처리한다([`user-verification.md`](user-verification.md) §1). 변경 뒤 푸시해 Draft PR을 최신화한다.

## 2. Draft 해제와 머지 (`pr-done`)

`gh pr ready`(현재 브랜치 PR 기준 번호 생략)로 Draft를 해제한다. **스쿼시 머지(squash merge) 전에 최종 커밋 메시지(제목·본문)를 사용자에게 보여 주고 확인받는다.**

커밋 타입은 이렇게 고른다.

- `fix:` — 이미 `main`에 머지된 코드의 회귀 수정
- `feat:` — 피처 브랜치 최초 구현 중 발견해 고친 모든 경우

머지가 끝나면 `pnpm wf pr-done`을 실행한다.

## 3. gbrain 색인 갱신 (설치돼 있을 때)

머지는 이력이 늘어나는 유일한 시점이므로 여기서 갱신한다. 미갱신 시 다음 슬라이스의 의미 검색이 이번 변경을 보지 못하고 "없다" 대신 **엉뚱한 문서를 그럴듯한 점수로** 돌려준다. 절차는 [`../spec/ops-gbrain.md`](../spec/ops-gbrain.md) §6.2를 따르며 미설치 환경이면 건너뛴다.

절차대로 `gbrain serve`를 내렸다가 `/mcp`로 다시 붙인 뒤, MCP `sources_status`로 `last_sync_at`이 방금인지와 `last_commit`이 머지 커밋인지 확인한다(명령 실행만으로는 실제 갱신 여부를 알 수 없다).
```

### 3.4 `docs/development/workflow/README.md` (`2,143자 → 2,137자`, `-6자`, 배달 합계 제외)

> **쉬운 풀이:** 절차 문서 인덱스의 첫 문단과 본문에서 `phase`·구어체 표현을 자연스러운 한국어로 다듬되, 테스트가 검사하는 생각 레벨 표(`PHASE_MIN_EFFORT`·7개 단계 행)와 `요청 시 선택` 문구는 그대로 유지한다.

```md
# 워크플로 절차 문서

단계마다 절차 문서가 하나씩 대응한다. `pnpm wf` 전이에 성공하면 새 단계의 문서가 터미널에 출력되므로 평소에 이 폴더를 열어 둘 필요가 없다. 다시 보려면 `pnpm wf steps`(현재 단계)나 `pnpm wf steps <phase>`를 실행한다. **`pnpm wf start`를 재출력 수단으로 쓰지 않는다** — `start`는 단계 가드가 없어 언제 실행해도 상태를 초기화하므로 진행 중인 슬라이스가 날아간다.

## 계획에서 머지까지

| 단계 (`phase`) | 문서 | 하는 일 | 최소 생각 레벨 (Antigravity) | 나가는 게이트 |
|---|---|---|---|---|
| `planning` | `planning.md` | 백로그 확인, 요구사항 정리, 계획 문서 작성 | `xhigh` (최소) | `approve-plan` (사용자 `계획 승인`) |
| `qa-setup` | `qa-setup.md` | QA 문서 + 실패하는 테스트 | `high` (최소) | `ready-impl` |
| `implementation` | `implementation.md` | 구현 (GREEN → REFACTOR) | `high` (최소) | `start-verification` |
| `verification` | `verification.md` | (`/cso`는 요청 시 선택) · 커밋 · 코드 리뷰 | `high` (최소) | `pass review` (`pass cso` 선택) |
| `user-verification` | `user-verification.md` | Draft PR, 사용자 에디터·인게임 테스트 | `medium` (최소) | `approve-pr` (사용자 `PR 승인`) 또는 `rework` |
| `pr-ready` | `pr-ready.md` | 상태 표시 확정, Draft 해제, 스쿼시 머지 | `medium` (최소) | `pr-done` |
| `done` | — | 절차 없음 | `medium` (권장, 비차단) | — |

Antigravity 생각 레벨의 런타임 강제 수치는 `.agents/hooks/thinking-gate-agy.mjs`의 `PHASE_MIN_EFFORT`가 소유한다. 사람 개입 지점에 맞춰 4구간으로 전환한다 — `done`(`medium` 권장) → `XHigh` 전환 후 `기획시작`(`planning`) → `High` 전환 후 `계획 승인`(`qa-setup`~`verification`) → `user-verification` 진입 후 `Medium` 전환(`PR 승인`·`pr-ready`·`done`, 버그 복귀 시 `High` 전환 후 `리워크`).

어느 검사를 언제 적용하는지는 `pnpm wf status`가 보여 주고, 규칙은 `.claude/lib/change-set.mjs` 상수 위 주석에 적혀 있다.

단독 실행 검사 명령(배달 문서에는 나오지 않는다):

- `pnpm wf check-links` — 마크다운 링크와 앵커를 검사한다(통합 검사에도 포함된다).
- `pnpm typecheck` — 타입 검사만 따로 실행한다.

## 새 문서를 넣는 법

파일명이 곧 단계(`phase`) 이름이며, 허용 목록은 `.claude/lib/phases.mjs`의 `PHASES` 배열에 정의돼 있다. 단계를 추가하면 같은 이름의 `.md`를 여기 만든다. `pnpm wf check-docs`가 누락과 잉여를 검사하며, 배달되지 않는 `.md`(단계 이름도 `README.md`도 아닌 파일)도 잉여로 잡는다 — 읽히지 않은 채 낡는 문서를 막기 위해서다.

**게이트 이름을 `##` 제목에 드러낸다.** 같은 단계에 두 번째로 배달될 때는 제목 줄만 출력되므로, 제목이 곧 "다시 돌아야 할 게이트 목록" 구실을 해야 한다.

단계를 바꿀 때마다 출력되는 문서 여섯 개(`README.md` 제외)의 글자 수 합계에는 상한이 있고 `tests/workflow/ClaudeMdSplit.test.ts`가 검사한다. 이 문서들은 전이할 때마다 AI가 읽는 양이므로, 늘어나면 모든 슬라이스의 비용이 함께 는다. 문장을 더해야 하면 같은 변경에서 줄일 문장을 먼저 찾고, 그래도 넘으면 그 슬라이스의 계획 문서에 이유를 적고 상한을 올린다.
```

### 3.5 `docs/development/spec/ops-skill-routing.md` (7·11·16·26~32·69·71·73행 동기화)

> **쉬운 풀이:** 스킬 라우팅 정본이 여전히 `TDD`·`verification-before-completion` 생략을 Antigravity 전용으로만 적고 `gstack`·`superpowers` 상시 호출과 Claude 단독 재시작을 전제하던 부분을, 5a·5b가 바꾼 Claude·Antigravity 공존 전체 기준으로 맞춘다.

| 위치 | 변경 전 | 변경 후 |
|---|---|---|
| 7행 이력 앞머리 | `2026-12-07 — 독립 코드 리뷰 실행 안내...` | `2026-12-07 — 대형 기획 스킬·executing-plans·TDD·verification-before-completion 상시 호출 의무 제거를 Claude·Antigravity 공존 전체 기준으로 동기화하고 설치 절 번호·굳은 말투를 다듬었다. · 2026-12-07 — 독립 코드 리뷰 실행 안내...` |
| 11행 | `이 문서가 드는 것은 **이름만으로 용도가 분명하지 않은 것들의 매핑**뿐이다.` | `이 문서에 적는 것은 **이름만으로 용도가 분명하지 않은 것들의 매핑**뿐이다. 아래 표의 스킬은 상시 호출 의무가 아니며, 조건부 선택과 내장 규율 대체 기준은 다음 절을 따른다.` |
| 16행 | `\| 전략·스코프 결정 \| \`/plan-ceo-review\` \|` | `\| 전략·범위 결정 \| \`/plan-ceo-review\` \|` |
| 26~32행 | `## Antigravity 스킬 다이어트와 조건부 호출` + Antigravity 접두사 문단(28행) + 상시 활성(30행)·조건부(31행)·Antigravity 전용 내장 규율 대체(32행) | 제목을 `## 스킬 다이어트와 조건부 호출`로 바꾸고 공통 원칙을 앞에, Antigravity 전용 설정을 뒤에 배치한다. 아래 구체 문구대로 교체한다. |
| 69행 | `세 도구가 서로 다른 구간을 든다. **gstack**은 제품 워크플로(...)라 기획부터 배포까지 전 구간에서 쓰고, **superpowers**는 구현 방법론(...)이라 코드를 쓰기 시작하는 시점에 켠다. **Context7 MCP**는 Cocos Creator 공식 문서를 실시간으로 조회한다.` | `세 도구는 역할을 나눠 필요할 때 선택해 쓴다. **gstack**은 제품 워크플로(기획 리뷰·설계 검토·QA·보안·배포)를 보조할 때, **superpowers**는 체계적 디버깅·복잡한 기능 분해·병렬 구현 같은 구현 방법론을 보조할 때 조건부로 호출해 쓴다. **Context7 MCP**는 Cocos Creator 공식 문서를 실시간으로 조회한다.` |
| 71행 | `설치 방법은 [\`ops-environment.md\`](ops-environment.md) § 3에 있다. 설치 후에는 Claude Code를 재시작해야 한다.` | `설치 방법은 [\`ops-environment.md\`](ops-environment.md) §2~§4에 있다. 설치 후에는 에이전트(Claude Code·Antigravity)를 재시작하거나 새 세션을 연다.` |
| 73행 | `웹 브라우징은 항상 gstack의 \`/browse\`를 쓴다. \`mcp__claude-in-chrome__*\` 도구는 쓰지 않는다.` | `웹 브라우징은 항상 gstack의 \`/browse\`(Antigravity에서는 \`/gstack-browse\`)를 쓴다. \`mcp__claude-in-chrome__*\` 도구는 쓰지 않는다.` |

`ops-skill-routing.md` 26~32행 교체 전문:

```md
## 스킬 다이어트와 조건부 호출

Claude·Antigravity 공존 기준에서는 외부 워크플로·방법론 스킬을 상시로 부르지 않고, 핵심 규율은 절차 문서에 내장한 채 필요할 때만 조건부로 호출한다.

- **조건부 호출 (공통):** `superpowers:systematic-debugging`은 장애나 반복 실패가 발생했을 때만 호출한다. `/grill-me`는 요구사항 불확실성이 클 때만 해결할 쟁점과 종료 조건을 명시해 선택 호출한다.
- **내장 규율 대체 (공통):** 대형 기획 스킬(`/office-hours`·`/autoplan`)과 `superpowers`의 `executing-plans`·`test-driven-development`·`verification-before-completion`을 매번 불러오지 않고, 절차 문서(`planning.md`·`qa-setup.md`·`implementation.md`·`verification.md`)에 내장된 설계 점검·RED 실패 원인 확인·승인 범위 준수·최신 변경본 실행 증거 확인을 직접 따른다.
- **Antigravity 전용 활성 경로와 명칭:** Antigravity에서는 `gstack` 스킬 이름이 `gstack-*` 접두사(`/gstack-cso`, `/gstack-browse`)로 노출되며, Windows Git Bash 실행과 CLI 도구명 대응은 루트 `GEMINI.md`를 따른다. 상시 활성 경로에는 `gstack-cso`(보안 점검, 요청 시 선택)·`gstack-browse`(브라우저 확인)와 두 스킬이 공유하는 `gstack` 런타임 루트만 남기고, 나머지 미사용 `gstack` 스킬은 삭제하지 않고 `skills-disabled/`로 분리 보관한다(설치·분리 절차는 [`ops-environment.md`](ops-environment.md) §2).
```

### 3.6 백로그 갱신

> **쉬운 풀이:** 배달 절차 문서의 최종 감축 글자 수(`11,916자`)와 `workflow/*.md` 정리 진척을 문서 백로그에 기록하고, 리팩터 인수인계 링크를 이 계획 문서 §5로 잇는다.

- **`docs/development/backlog-docs.md` (`F121` 행):** `2026-12-07 실측으로는 파일 내용 합계가 13,039자다(...)`의 숫자를 구현 후 실측값(`11,916자`)으로 갱신한다.
- **`docs/development/backlog-docs.md` (`F116` 행):** 남은 일 ①에서 `workflow/*.md`를 빼고 끝에 `5a·5b가 \`workflow/*.md\` 전체 정리를 마쳤다.`를 덧붙여 절차 문서 축의 정리 완료 진척을 남긴다.
- **`docs/development/backlog-implement.md` (`F160` 행 출처 칸 및 `F164` 행 추가):**
  - `F160` 출처 칸의 마지막 링크를 `2026-12-07-workflow-refactor-5-plan.md §5`에서 이 계획 문서 §5로 바꾼다(`2026-11-11-workflow-refactor-3-plan.md §2 · §5`는 유지).
  - F-5 표 맨 아래(`F163` 다음)에 `stash@{0}`(`backlog-F164-pending`)의 `F164` 1줄을 정식 등재하고 구현 단계에서 해당 스태시를 정리(`git stash drop`)한다.

    ```md
    | F164 | 열림 | 중 | 🔧📐 `pr-ready` 머지 이중 확인 해소 및 `gh pr ready` 내장 확인창 확인 | `pr-ready.md` §2의 사전 채팅 커밋 메시지 확인과 `.agents/hooks/human-gates-agy.mjs`의 `gh pr merge` `force_ask`가 겹쳐 같은 커밋 메시지를 두 번 확인하는 문제를 하나로 통합한다(Antigravity에서는 `force_ask` 1회로 묶을지 등 절차·훅 정렬). 함께 `gh pr ready`가 훅 `auto_approve`를 반환함에도 Antigravity 런타임 자체 정책(외부 알림 불가역 액션)으로 확인창이 뜨는 현상의 우회·수용 여부를 정리한다. | [`sessions/2026-12-03-agy-hook-ux-polish-plan.md`](sessions/2026-12-03-agy-hook-ux-polish-plan.md) §1, [`sessions/2026-12-05-wf-gate-and-hook-polish-plan.md`](sessions/2026-12-05-wf-gate-and-hook-polish-plan.md) §3.4, PR #117 |
    ```

---

## 4. 범위 밖 (받지 않는 것)

- **`CLAUDE.md`·`GEMINI.md`·`ops-environment.md`·훅·테스트 코드 변경:** `CLAUDE.md` 정리는 6·7단계 범위이며, `ops-environment.md`(104·247~257행의 옛 기본 워크플로우 문구 정리)와 `ClaudeMdSplit.test.ts`의 `STEP_DOC_LIMIT` 하향은 이번 5b 범위 밖으로 §5에 넘긴다(`skip-test`·`skip-qa`).
- **`F164` 실제 구현 (`pr-ready` 머지 이중 확인 해소 및 `gh pr ready` 확인창 정리):** 훅 코드(`.agents/hooks/human-gates-agy.mjs`) 변경이 수반되므로 이번 5b에서는 백로그 1줄 정식 등재와 스태시 정리만 수행하고 구현은 별도 슬라이스로 둔다.
- **`F162`(`wf canon` 템플릿 문구)·`F163`(`planning` 재리뷰 지문)·`F159`·`F161`·`F75`:** 별도 슬라이스 또는 6단계 전 판단 대상으로 열어 둔다.

---

## 5. 다음 단계에 넘기는 조건

- **모든 단계 (3a·3b·4·5a §5 승계):**
  - 남은 리팩터 단계(6~7단계)는 문서만 바꾸더라도 `pnpm wf`로 진행한다(계획 승인·통합 검사·독립 코드 리뷰·PR 승인).
  - 리팩터 동안은 `pr-ready.md` §3의 `gbrain` 색인 갱신을 건너뛰고, 마지막 7단계의 `pr-ready`에서만 일괄 갱신한다. 그동안 새·수정 문서는 Grep으로 확인한다.
  - 각 단계는 구현 단계에서 `backlog-implement.md` `F160` 출처 칸의 마지막 링크(앞 단계 계획 §5)를 자기 계획 문서 §5로 바꾸고, 3a 계획 §2·§5 링크는 남긴다. 자기 §5에는 아직 유효한 조건을 이어받는다.
  - `workflow/README.md`에는 새 규칙 본문을 더하지 않고 목록과 포인터만 더한다(`gbrain`이 `README.md`를 색인에서 빼기 때문이다, `F85`).
- **6단계 (`workflow-refactor-6`, 5a §5 조건 전부 승계 + 공존 기준 동기화):**
  - `CLAUDE.md`에 작은 PR 분할 규칙과 컨텍스트 35% 전역 유지 규칙을 영구 반영해 `qa-setup`·`verification` 등 훅 없는 환경(Claude Code)에서도 빠지지 않게 한다.
  - `CLAUDE.md`의 도구 스택 설명(196행 `superpowers(구현 방법론, 코드 작성 시점에 활성화)`), 문서/설계 경로(171행), 7단계의 9단계 뼈대(153행 `→ /office-hours → /autoplan`)를 `ops-skill-routing.md`의 조건부 선택 호출 기준으로 함께 맞춘다.
  - `CLAUDE.md` 문서 구조 트리에 `docs/development/templates/`를 반영할 때, `docs-references.md` §1 정본 위치 표와 `DocLinks.test.ts`의 `CANON_SCOPE`에 `docs/development/templates/`를 함께 편입한다.
  - `CLAUDE.md` 「행동 규칙」 절 이름과 「즉시 수정하지 말고 언급만」 줄, `WfGateAndHookPolish.test.ts`의 `'둘 다 통과하면'` 부재를 유지한다.
  - `CLAUDE.md` `.meta` 절을 줄이기 전에 `spec/ops-cocos-assets.md`와 대조한다. 시점 표·원칙 문단의 7·8단계 시점 문장·「테스트·빌드는 `.meta`가 없어도 동작한다」 괄호·게이트 문단은 새 정본에 옮기지 않고, 틀린 문장(「`.gitignore`도 `*.meta` 추적을 강제한다」)은 지운다. 그 밖의 차이는 사실을 확인한 뒤에만 새 정본에 반영하고 확인되지 않은 문장은 버린다.
  - `F161`(`.meta` 쓰기 차단 훅)은 6단계 계획 전에 할지 정하고, 하면 `CLAUDE.md`의 `.meta` 줄을 줄일지 지울지 그때 정한다(`F161` 6가지 검토 항목 승계: 사용자 승인 해제 경로, 장비 간 `.meta` 병합 충돌, 거부 메시지의 무엇·왜·해결법·정본 경로, Bash 우회 `F129`, Cocos 생성 `.meta`, `/cso` 대상). `F159`(압축 뒤 절차 재주입)·`F75`(ADR 폐지) 병행 여부도 6단계 전에 정한다.
- **7단계 (`workflow-refactor-7`):**
  - `F71` 관찰 결과를 먼저 적은 뒤 `CLAUDE.md` 명령 표·뼈대(153행의 옛 `/office-hours`·`/autoplan` 문구 정리 포함)를 줄이고, `workflow/README.md` 명령 문단에 더할 명령과 시작 트리거(`F158`)·문서 작업 경로 문장을 정리한다. 마지막 `pr-ready`에서 `gbrain` 색인을 갱신한다.
- **글자 수·`F121` 및 후속 문서 동기화:**
  - 배달 문서를 고치면 §6 명령으로 다시 재어 `F121` 행의 합계 문장을 고쳐 쓴다.
  - 5a·5b 완료 기준 배달 절차 문서 6개 합계는 **11,916자**다(신규 운영 규칙 5종 내장 후 인과 손실 없는 최소선). 리팩터가 끝난 뒤 `ClaudeMdSplit.test.ts`의 `STEP_DOC_LIMIT`(13,575자)을 12,000~12,200자선으로 하향 조정하고 `F121` 목표치를 현실화해 닫을지 최종 확정한다.
  - `ops-environment.md` 104행("Antigravity에서의 조건부 호출 기준...")과 247~257행(옛 기본 워크플로우 예시 `/office-hours`·`/autoplan`·`executing-plans + test-driven-development`)도 후속 문서 정리 슬라이스에서 공존 기준으로 동기화한다.
- **남은 열린 결정:**
  - `CLAUDE.md` 요약 문단 처리 · `F75`(ADR 폐지) · `F159` · `F161` 병행 여부 (6단계 전)
  - `F71` 관찰 결과 · 코드 없는 문서 항목 경로(시작 트리거 `F158`) (7단계 전)
  - `STEP_DOC_LIMIT` 상한(13,575자 → 12,000~12,200자선) 조정 및 `F121` 마감 시점 (리팩터 끝)

---

## 6. 진행과 확인

- **순서:**
  1. 사용자 `계획 승인` → `pnpm wf approve-plan` (확정 리뷰어 `gpt`는 `pnpm wf set-reviewer gpt`로 이미 기록 완료).
  2. `qa-setup`에서 `pnpm wf skip-test "문서 전용 슬라이스 — 기존 문서·워크플로 회귀망이 링크·글자수·고정 문구·정합성을 검증한다"`, `pnpm wf skip-qa "game/** 변경 없음 — 후반부 절차 문서 4종 및 스킬 라우팅 문체·중립화·감축"`을 실행한 뒤 `pnpm wf ready-impl`로 진입한다.
  3. `implementation`에서 §3의 5개 정본·절차 문서를 고치고 `backlog-docs.md`(`F121`·`F116`)와 `backlog-implement.md`(`F160` 출처 갱신·`F164` 1줄 정식 등재)를 갱신한 뒤 `stash@{0}`(`backlog-F164-pending`)을 정리한다. 이 계획 문서를 `git add`한 뒤 아래 명령으로 배달 절차 문서 6개 합계를 재어 `F121` 숫자와 일치하는지 확인하고 `pnpm wf start-verification`을 실행한다.

     ```
     node -e "const fs=require('fs');let t=0;for(const p of ['planning','qa-setup','implementation','verification','user-verification','pr-ready'])t+=fs.readFileSync('docs/development/workflow/'+p+'.md','utf8').replace(/\r\n/g,'\n').length;console.log(t)"
     ```

  4. `verification`에서 `pnpm wf canon-done docs/development/workflow/verification.md docs/development/workflow/user-verification.md docs/development/workflow/pr-ready.md docs/development/workflow/README.md docs/development/spec/ops-skill-routing.md`를 기록하고 기능 단위로 커밋한다. 확정된 리뷰어로 [`code-reviewer.md`](../templates/code-reviewer.md) 기준의 독립 코드 리뷰를 수행하고 결과를 `docs/qa/workflow-refactor-5b-review-issues.md`에 남긴 뒤 `pnpm wf pass review`를 통과시킨다(`/cso`는 요청 시 선택).
  5. `user-verification`에서 문서를 정리하고 Draft PR을 올린다(PR 본문에 5개 문서의 주요 변경 요약과 계획·구현 일치 대조표를 포함한다).
  6. 사용자 `PR 승인` → `pnpm wf approve-pr` → `pr-ready`에서 이 계획 문서 상태를 `완료`로 바꾸고 푸시한 뒤 Draft 해제·스쿼시 머지·`pnpm wf pr-done`으로 마친다(`gbrain` 색인 갱신은 §5 예외에 따라 7단계까지 건너뛴다).

- **손 확인 목록 (Draft PR 검토용):**
  - `verification.md`·`user-verification.md`·`pr-ready.md`·`workflow/README.md`·`ops-skill-routing.md`에 굳은 말투(「든다」·「들고」), 본문 서술의 `phase`·`플랜`·`세팅`, 영어 조사 결합, 도구 편향(`Codex`·`Claude`·`verification-before-completion` 상시 호출)이 남아 있지 않은지 확인한다.
  - `verification.md`에 최신 변경본 실행·검사 증거 확인, 미검증 항목·잔여 위험·되돌리기(롤백) 기록, 실행 증거 없는 완료 보고 금지, `` `스킵 — <사유>` `` 리터럴, 공식 용어 「정본 선언 게이트」, `BASE`·`HEAD` 계산 명령, 고정 제목 2개(`## 선택 — 보안 (\`pass cso\`, 요청 시만)`, `## 필수 게이트 — 코드 리뷰 (\`pass review\`)`)가 모두 들어 있는지 확인한다.
  - `user-verification.md`에 `백로그 행은 요약이지 본문이 아니다`, `### 1.` 절 번호, `` `### 1. 문서 정리` `` 명시 지시, 리워크 시 `gh pr edit --body-file <파일>` 본문 갱신 구분, `.meta` 시점 규칙과 [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) 링크가 들어 있는지 확인한다.
  - `pr-ready.md`에 `## 1.`·`## 2.`·`## 3.` 절 번호, 백로그 상태 어휘 정리, `` `gh pr ready` `` 번호 생략, 커밋 타입 기준, `gbrain` 미갱신 실패 증상과 `sources_status` 확인 인과가 들어 있는지 확인한다.
  - `workflow/README.md`에 `PHASE_MIN_EFFORT`, `최소 생각 레벨`, 7개 단계 행, `요청 시 선택`이 유지되고 새 규칙 본문이 추가되지 않았는지 확인한다.
  - `ops-skill-routing.md` 11·16·26~32·69·71·73행이 Claude·Antigravity 공존 전체 기준으로 동기화되고 기존 테스트 고정 문구와 `#독립-코드-리뷰어-스위칭과-자동-폴백` 앵커가 유지됐는지 확인한다.
  - 배달 절차 문서 6개 합계가 **11,916자**(상한 13,575자 이하)이며 `F121` 행의 실측 숫자와 일치하는지, `backlog-docs.md` `F116` 행에 `workflow/*.md` 정리 진척이 반영되고 ① 남은 일에서 빠졌는지 확인한다.
  - `backlog-implement.md` `F160` 출처 칸이 3a 계획 §2·§5와 이 계획 문서 §5를 가리키는지, `F164` 1줄이 F-5 표에 정식 등재되고 `backlog-F164-pending` 스태시가 정리됐는지 확인한다.
