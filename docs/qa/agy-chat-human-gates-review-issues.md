# Antigravity 사람 게이트 채팅 승인 전환 독립 코드 리뷰

- **검토 범위:** `5f90e0b45424a26f139fff987ea37af60cb10c46..cc745f88ac53a9533c1d28a022e527505bb4f421` (커밋 `d4cb975` · `acb4a5b` · `7bbc9d5` · `cc745f8`)
- **리뷰어:** 독립 읽기 전용 서브에이전트 (Gemini High)
- **최종 판정:** 통과 (`PASS`, 2차 재리뷰 `cc745f8`) · 1차 판정: 수정 필요 (`CHANGES_REQUESTED`, `7bbc9d5`)

## 발견된 이슈 (코드 품질·타입 안전성·실제 버그)

1. **[P1-1] 복수 사람 게이트 체이닝 시 첫 번째 커맨드만 검사해 미승인 게이트가 통과함** — `.agents/hooks/human-gates-agy.mjs` (`extractWorkflowGateCommand`, `main`)
   - 근거: `pnpm wf start demo && pnpm wf approve-pr` 실행 시 `기획시작`만으로 첫 커맨드(`start`)만 검증하고 뒤따른 미승인 `approve-pr`이 통과한다.
   - 상태: 수정됨 — `extractWorkflowGateCommands()`로 체이닝된 모든 게이트 커맨드를 수집하고, `main()`에서 전수 승인 여부를 검사하도록 수정 + 회귀 테스트 추가.

2. **[P1-2] `splitShellCommand`에서 단일 `&` 명령 구분자 미분리** — `.agents/hooks/human-gates-agy.mjs` (`splitShellCommand`)
   - 근거: `echo hi & pnpm wf approve-pr`, `cmd /c echo ok & gh pr merge`처럼 단일 `&`로 연결된 명령이 분리되지 않아 우회됐다.
   - 상태: 수정됨 — 리다이렉션 결합(`>&`, `<&`, `&>`)과 세그먼트 선두 PowerShell 호출 연산자(`& "..."`)를 제외한 단일 `&`에서 세그먼트를 분리하도록 수정 + 회귀 테스트 추가.

3. **[P1-3] 괄호 서브셸 `(...)` 및 중괄호 그룹 `{ ...; }` 미처리 우회** — `.agents/hooks/human-gates-agy.mjs` (`splitShellCommand`)
   - 근거: `(pnpm wf approve-pr)`, `(gh pr merge --squash)`, `{ pnpm wf approve-pr; }`가 첫 토큰에 괄호가 붙어 우회됐다.
   - 상태: 수정됨 — 따옴표 밖 `(`, `)`, `{`, `}`를 세그먼트 경계로 분리해 내부 명령이 독립 실행 세그먼트로 추출되게 수정 + 회귀 테스트 추가.

4. **[P1-4] `isExplicitApproval`의 `beforeKeyword` 인덱스 계산 오류로 부정 표현+어미 조합 통과** — `.agents/hooks/human-gates-agy.mjs` (`isExplicitApproval`)
   - 근거: `m[0].length - m[1].length`에 `APPROVAL_SUFFIX` 길이가 포함되어 `아직 기획시작 해줘`, `안 계획 승인합니다`, `없이 리워크 해줘`가 `true`로 통과했다.
   - 상태: 수정됨 — 앞 구분자를 `m[1]`로 별도 캡처해 `clause.slice(0, m.index + m[1].length)`로 정확히 슬라이스하도록 수정 + 회귀 테스트 4건 추가.

5. **[P2-1] `pnpm run <옵션>` · `pnpm exec` · 리다이렉션 대상 토큰 · Windows 래퍼 `"` 이스케이프/`cmd /c<명령>` · `env`/`command` 프리픽스 미처리** — `.agents/hooks/human-gates-agy.mjs`
   - 근거: `pnpm run -s wf approve-pr`, `pnpm exec node .claude/workflow.mjs approve-pr`, `>out.txt pnpm wf approve-pr`, `pnpm wf 2>err.txt approve-pr`, `cmd /cpnpm wf approve-pr`, `env pnpm wf approve-pr`가 검출되지 않았다.
   - 상태: 수정됨 — `run` 뒤 옵션 스킵, `pnpm exec` 내부 명령 수집, `tokenizeSegment`에서 리다이렉션 fd·대상 파일명 스킵, `cmd /c<명령>` 분리 및 `"` 이스케이프, `stripLeadingModifiers` 프리픽스(`env`·`command`·`exec`·`nohup`·`time`) 제거를 모두 반영 + 회귀 테스트 추가.

6. **[P2-2] `isDirectExecution()`의 심볼릭 링크·junction 실경로 미정규화 및 `process.execArgv` 미검사** — `.agents/hooks/human-gates-agy.mjs`
   - 근거: 링크 경로 실행 시 `false`를 반환해 `main()`이 실행되지 않고 fail-open할 위험이 있었다.
   - 상태: 수정됨 — `.claude/hooks/gate-scripts.mjs`와 동일하게 `fs.realpathSync.native` 및 `process.execArgv` 검사를 반영.

7. **[P2-3] 평문 질문 속 `<USER_REQUEST>` 리터럴 포함 시 바깥 질문 문맥(`?`) 소실** — `.agents/hooks/human-gates-agy.mjs` (`extractUserRequestBlocks`)
   - 근거: `<USER_REQUEST>기획시작</USER_REQUEST> 이거 왜 안 걸려?` 입력에서 바깥 텍스트가 버려져 승인으로 오탐됐다.
   - 상태: 수정됨 — 전체 입력이 Antigravity 래퍼 태그로만 구성되었을 때만 `<USER_REQUEST>` 블록을 추출하고, 바깥 평문이 있으면 원문 전체를 검사하도록 수정 + 회귀 테스트 추가.

8. **[P3-1 ~ P3-3] 백틱 앞 구분자, `Array.isArray(parsed)` 차단·최상위 `try/catch`, F156 파이프라인 요약·WHY 주석 보강** — `.agents/hooks/human-gates-agy.mjs`
   - 상태: 수정됨 — 백틱 앞 구분자 추가, `Array.isArray(parsed)` `forceAsk` 처리 및 `main()` 최상위 `try/catch` 안전 폴백, 파일 상단 파싱 파이프라인 요약 및 `MAX_WRAPPER_DEPTH` WHY 주석 추가.

## 설계 가정 반론 / 후속 참고 사항 (기록만 유지)

- 절 끝 키워드 매칭의 메타 대화 평서문 오탐 트레이드오프(`"다음에 입력할 키워드는 기획시작"`)는 편의성과 안전성 사이의 설계 선택이며, 적대적 방어가 아니라 성급한 에이전트 실수 방지(guardrail) 성격으로 운용한다.
- `lastUserInput` 턴 단위 재사용과 슬러그 미검증, `node -e`·변수 확장 등 정적 셸 파싱의 근본 한계는 Draft PR 상태 및 CLI 자체 가드(`F124`)의 다층 방어로 보완한다.

## 재리뷰 (2차, 커밋 `cc745f8`)

- **검토 범위:** 차분 `7bbc9d5..cc745f8` 및 전체 `5f90e0b..cc745f8`
- **리뷰어:** 독립 읽기 전용 서브에이전트 (Gemini High)
- **결과:** **통과 (`PASS`)** — 1차 지적 10건(P1 4건·P2 3건·P3 3건)이 모두 코드와 회귀 테스트에 반영되었음을 Node 실측 및 diff 대조로 확인했으며, 신규 P0~P2 결함과 비밀값 노출 없음.
- **비블로킹 참고 사항 (P3 2건):**
  - `cmd /c"pnpm wf ..."`처럼 `/c` 뒤에 공백 없이 따옴표가 바로 붙은 비표준 `cmd` 문법은 추후 `rest.length === 1` 분기와 통일 가능.
  - `pnpm exec bash -c "pnpm wf ..."`처럼 `pnpm exec` 내부에 다시 셸 래퍼를 중첩한 2단 합성 명령은 현재 1단계 토큰 수집까지만 지원.
