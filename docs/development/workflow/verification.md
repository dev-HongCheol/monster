# verification — AI 검증

통합 검사(biome·타입·전체 테스트)는 `start-verification`에서 통과했다. 이 단계의 필수 검사는 `pnpm wf pass review`로 기록하는 코드 리뷰다(보안 감사는 요청 시 선택). `pass review`가 통합 검사를 재실행해 통과하면 `user-verification`으로 넘어가며 코드 편집이 잠긴다. 적용 대상은 `pnpm wf status`에서 확인한다.

**중간에 코드를 고쳤으면(리뷰 지적 수정 포함) `pnpm wf invalidate`로 판단 검사 기록을 지우고 리뷰를 다시 한다(보안 감사는 요청 시 재실행).** 고친 코드가 재검토 없이 머지되는 일을 막기 위해서다(biome 형식 수정만 있으면 예외).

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

기능 단위로 순차 커밋한다(husky가 스테이징된 파일에 `biome check --write`를 자동 실행한다). 리뷰·보안 감사 전에 커밋해야 대상 커밋이 고정되고 요청 시 `pass cso` 기준 커밋이 정확해진다. 새 문서를 가리키는 링크는 그 문서를 `git add`해야 링크 검사를 통과한다.

## 선택 — 보안 (`pass cso`, 요청 시만)

`pnpm wf status`에 대상 변경(`CSO_PATHS` — 개발 장비 실행·자동화·의존성)이 있고 사용자가 요청하면 [보안 감사 템플릿](../templates/security-auditor.md)으로 심층 감사를 한다(호출: [스킬 라우팅](../spec/ops-skill-routing.md#독립-보안-감사-호출-요청-시-선택)). 게임 코드는 결제·로그인·외부 연동이 없어 현재 대상 밖이며, 추가 시 `CSO_PATHS`에 더한다. 수정 뒤 재점검은 `status`의 증분 범위만 본다.

이슈는 `docs/qa/<feature>-security-issues.md`에 보존·누적 기록한다. `Critical`·`High`는 수정 후 `pnpm wf invalidate`와 재점검을 거치고, `Medium`은 수정 또는 수용 근거를 기록하며, `Low`는 보류할 수 있다. 완료 뒤 `pnpm wf pass cso`를 실행한다.

## 필수 게이트 — 코드 리뷰 (`pass review`)

구현 대화와 분리된 읽기 전용 리뷰어에 [리뷰 템플릿](../templates/code-reviewer.md)의 변경 요약·계획·BASE(`git merge-base origin/main HEAD`)·HEAD(`git rev-parse HEAD`)를 채워 넘긴다(호출·스위칭·자동 폴백: [스킬 라우팅](../spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백)).

검토한 BASE·HEAD와 이슈별 심각도·위치·근거(이슈가 없으면 확인 범위·결과)를 `docs/qa/<feature>-review-issues.md`에 적는다. 기존 문서가 있으면 덮어쓰지 않고 하단에 "재리뷰 (커밋 SHA 또는 차수)" 절을 추가해 "수정됨" 항목을 유지하며 상단 리뷰 커밋만 최신 SHA로 갱신한다.

- **Critical · 고영향 Important:** 실제 버그·데이터/타입/보안 결함·핵심 요구사항 누락·정본 모순만 즉시 고쳐 "수정됨"을 표시하고 `pnpm wf invalidate` 뒤 재리뷰한다.
- **Minor · 저영향 제안:** 스타일·표현·단순 가독성 제안은 이번 PR에서 고치지 않고(명백한 1줄 오타만 예외) 리뷰 문서에 보류 사유를 적거나 필요 시 백로그에 올린 뒤 통과한다.
- **게임 정책·설계 지적:** 기록만 하고 사용자 요청 시만 수정한다.

`pass review` 전에 **최신 변경본의 실행·검사 증거**를 직접 확인하고, 미검증 항목·잔여 위험·되돌리기(롤백) 방법이 있으면 문서와 보고에 남긴다(실행 증거 없이 완료·통과 보고 금지). 추가 수정이 없으면 `pnpm wf pass review`를 실행한다.

## 마무리

`pass`가 실행한 통합 검사가 형식 차이만으로 실패하면 `pnpm wf verify`로 고쳐 커밋한 뒤 같은 `pass`를 다시 실행한다. 타입·린트·테스트 실패 시 판단 검사 기록이 초기화되므로 수정 후 위 절차를 다시 돈다.

게임 코드를 바꾼 슬라이스는 Cocos로 프로젝트를 한 번 연 장비에서 검증한다. `game/temp/`가 없으면 타입 검사 범위가 `logic-only`가 되어 `approve-pr`이 막히므로 Cocos로 연 뒤 `pnpm wf rework` → `pnpm wf start-verification`으로 다시 돈다.
