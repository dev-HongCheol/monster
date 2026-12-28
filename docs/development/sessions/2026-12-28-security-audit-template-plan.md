# 독립 보안 감사 템플릿 신설 및 역할 경계 정리 계획 (`security-audit-template`)

- **작성일:** 2026-12-28
- **브랜치:** `feat/security-audit-template`
- **상태:** 사용자 검증 중 (`user-verification`, Draft PR 검토 대기)
- **백로그:** 없음 (`gstack-cso` 퇴역 후속 품질 보강 유지보수. `next-up.md` 및 보관 백로그 3종 확인 완료)
- **코드 리뷰어:** `gpt` (확정 — `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`templates/security-auditor.md`](../templates/security-auditor.md) · [`templates/code-reviewer.md`](../templates/code-reviewer.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`workflow/verification.md`](../workflow/verification.md) — 상시 코드 리뷰의 보안 기본선과 선택형 심층 보안 감사의 역할 경계를 분리하고 독립 보안 감사 템플릿과 도구별 호출 기준을 확립한다

---

## 1. 배경과 문제

직전 슬라이스(`gstack-cso-retire`, PR #179)에서 업스트림 `gstack` 1.116.0.0이 제거한 `/cso` 스킬 의존성을 걷어내고, 보안 감사를 독립 읽기 전용 에이전트(GPT `codex exec`, Gemini·Claude 서브에이전트)에 요청하는 방식으로 전환했다. 그러나 현재 문서에는 두 가지 공백이 남아 있다.

1. **상시 보안 기본선과 심층 보안 감사의 경계가 모호하다.** [`code-reviewer.md`](../templates/code-reviewer.md)의 「4. 보안 기본선」은 모든 PR의 코드 리뷰에서 diff의 API 키·비밀값 노출, 셸 인젝션, 경로 탈출, 권한·워크플로 게이트 우회를 상시로 점검한다. 반면 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)와 [`verification.md`](../workflow/verification.md)에는 "OWASP·STRIDE·신뢰 경계 보안 감사를 요청한다"는 한 줄 방향만 적혀 있어, 사용자가 단순히 보안 점검을 요청하면 감사자가 코드 리뷰의 보안 기본선 수준만 한 번 더 반복하고 끝낼 위험이 크다.
2. **감사 기준·증분 점검 규칙·출력 형식을 고정하는 전용 템플릿이 없다.** 코드 리뷰는 `code-reviewer.md`로 검토 범위·제외 대상·심각도·출력 형식을 고정해 세션 간 품질 편차를 막고 있지만, 보안 감사는 대응하는 템플릿이 없다. 그 결과 호출 도구(`codex exec` vs 서브에이전트)나 세션에 따라 공격 시나리오 근거가 빠지거나, diff만 보고 신뢰 경계를 넘나드는 인접 모듈 조합 우회를 놓치거나, 증분 재점검(`git diff <커밋>..HEAD`) 시 기존 방어선 약화 여부를 확인하지 못할 수 있다.

또한 과거 `gstack-cso` 도구는 스냅샷 보호 정책 때문에 이 저장소에서 가장 중요한 `.agents/hooks/**`, `.claude/**`, `CLAUDE.md`, `GEMINI.md`를 자동 제외하는 한계가 있었다. 독립 읽기 전용 에이전트가 전용 템플릿을 따라 직접 감사하면 `CSO_PATHS` 핵심 파일을 빠짐없이 점검하면서 신뢰 경계·공급망·증분 감사 품질까지 일관되게 끌어올릴 수 있다.

## 2. 설계 방식 결정 (자율 판단)

- **선택 방식:** `planning.md` 내장 설계 점검 직행(별도 설계 스킬 미호출).
- **사유:** 기존 `code-reviewer.md`와 짝을 이루는 단일 템플릿 신설 및 정본·절차 문서 3종 연결 작업으로, 런타임 코드·상태 머신·UI 불확실성이 없고 변경 범위가 문서 4개로 명확히 닫혀 있다.

## 3. 성공 기준과 비목표

### 성공 기준

1. `docs/development/templates/security-auditor.md`가 신설되어 `code-reviewer.md`의 상시 보안 기본선과 역할을 명확히 분리하고, 읽기 전용·증거 기반·증분 재점검·비밀값 마스킹 규칙, OWASP·STRIDE·신뢰 경계·`CSO_PATHS` 특화·공급망·조건부 확장(외부 통신/결제/저장 변조·AI 지시문 경계) 검토 기준, 악용 가능성 기반 심각도 체계(`Critical`/`High`/`Medium`/`Low`), `docs/qa/<feature>-security-issues.md`에 바로 기록할 수 있는 출력 형식을 갖춘다.
2. `docs/development/templates/code-reviewer.md`의 「4. 보안 기본선」에 상시 diff 기본선과 선택형 심층 보안 감사(`security-auditor.md`)의 역할 경계를 한 줄로 명시한다(두 문서가 서로 다른 축을 소유하므로 순환 참조가 생기지 않는다).
3. `docs/development/spec/ops-skill-routing.md`에 `security-auditor.md` 링크와 도구별 호출 절차(GPT `codex exec` PowerShell EOF 파이프 예시, Gemini·Claude 독립 서브에이전트 호출 및 자동 폴백 연동)를 구체적으로 정리한다.
4. `docs/development/workflow/verification.md`의 「선택 — 보안 (`pass cso`, 요청 시만)」 절에 `security-auditor.md`와 호출 앵커 링크, 심각도별 처리 기준을 연결하되, 배달 절차 문서 6개의 합계 글자 수를 `STEP_DOC_LIMIT(14,900자)` 이하(현재 `14,803자`, 순증 +40자 이내 목표)로 유지한다.
5. `pnpm wf verify`(biome, typecheck, 전체 vitest — `DocLinks.test.ts`·`DocsReferences.test.ts`·`ClaudeMdSplit.test.ts`·`CanonDoc.test.ts` 포함, `check-links`, `check-docs`)가 모두 통과하고, 정본 규칙(`docs-writing-style.md`·`docs-references.md`)을 위반하지 않는다.

### 범위 밖 (비목표)

- `.claude/**`, `.agents/**`, `game/**` 등 런타임 코드·훅·워크플로 CLI 로직 및 상태 파일 스키마(`cso_done`, `cso_commit`, `DEFAULT_CSO_REQUIRED`) 변경.
- `CSO_PATHS` 배열 원소 추가·수정(정본은 `.claude/lib/change-set.mjs`가 그대로 소유하며, 새 템플릿은 경로 목록을 복사하지 않고 정본 파일 위치만 가리켜 값 의존을 피한다).
- 보관 백로그(`docs/development/backlog*.md`)나 과거 시점 기록(`docs/development/sessions/`, `docs/qa/`, 아카이브) 수정.
- `pnpm wf verify`나 커밋 훅에 자동 정적 보안 스캐너 패키지를 새로 설치하는 작업(별도 백로그 `F123` 소관).

## 4. 대안 비교

| 쟁점 | 채택안 | 비교한 대안 | 채택 사유 |
|---|---|---|---|
| 심층 보안 기준의 위치 | `docs/development/templates/security-auditor.md` 신설 | `code-reviewer.md`의 「4. 보안 기본선」을 확장해 통합 | 상시 코드 리뷰 프롬프트가 비대해지면 매 PR 리뷰의 토큰 소모가 늘고 초점이 흐려진다. 선택 실행하는 심층 감사 템플릿을 분리해야 두 층위의 역할과 비용을 모두 통제할 수 있다 |
| `CSO_PATHS` 기재 방식 | `.claude/lib/change-set.mjs`를 정본으로 가리키고 위협 영역(개발 장비 실행·자동화·훅·의존성)만 서술 | `CSO_PATHS` 글롭 목록을 템플릿에 그대로 복사 | `docs-references.md` §3-3 값 의존 금지 원칙을 지키고, 추후 `CSO_PATHS`가 바뀌어도 템플릿이 조용히 낡지 않게 한다 |
| 심각도 체계 및 처리 기준 | `Critical`·`High` 필수 즉시 수정, `Medium` 수정 또는 수용·후속 근거 기록, `Low` 하드닝 권고(보류 가능) | `Medium`·`Low`까지 전부 무조건 즉시 수정 강제 | 코드 리뷰의 심각도 구분과 일관된 실용성을 갖추고, 직접 악용 경로가 없는 하드닝 제안 때문에 불필요한 `invalidate`·재감사가 반복되는 일을 막는다 |

## 5. 상세 구현 사양

### 5.1 심층 보안 감사 템플릿 신설 (`docs/development/templates/security-auditor.md`)

> **쉬운 풀이:** 코드 리뷰의 기본 보안 확인과 겹치지 않으면서, 예전 `/cso`가 맡던 전체 위협 모델링 감사를 어떤 AI 도구로 돌려도 같은 깊이와 형식으로 받을 수 있는 전용 지시서를 새로 만든다.

`docs/development/templates/code-reviewer.md`와 같은 정본 템플릿 구조를 따르며 아래 6개 절로 구성한다.

1. **머리말과 역할 분리**
   - 구현 대화와 분리된 읽기 전용 보안 감사자(GPT `codex exec`, Gemini·Claude 서브에이전트)에 공통으로 넘기는 심층 보안 감사 기준과 출력 형식임을 밝힌다.
   - `code-reviewer.md`의 상시 「4. 보안 기본선」이 diff 안의 눈에 띄는 결함을 거르는 1차 안전망이라면, 이 템플릿은 신뢰 경계·데이터 흐름·모듈 간 조합 우회·공급망·실행 환경·상태 무결성을 공격자 관점에서 점검하는 2차 심층 감사임을 명시한다.
   - 도구별 호출과 자동 폴백은 [`ops-skill-routing.md`](../spec/ops-skill-routing.md#독립-보안-감사-호출-요청-시-선택), 결과 기록과 `pass cso` 절차는 [`verification.md`](../workflow/verification.md#선택--보안-pass-cso-요청-시만), 적용 대상 경로 목록은 `.claude/lib/change-set.mjs`의 `CSO_PATHS`가 정본임을 가리킨다.
2. **채워 넣을 자리 표시자**
   - `{DESCRIPTION}` — 이번 변경의 짧은 요약
   - `{PLAN_OR_REQUIREMENTS}` — 승인된 계획 문서 경로 또는 요구사항
   - `{AUDIT_MODE}` — `전체 감사` 또는 `증분 재점검`
   - `{AUDIT_SCOPE}` — `pnpm wf status`의 「다음 보안 감사 (요청 시)」 범위(`git diff <cso_commit>..HEAD` 또는 `BASE_SHA..HEAD_SHA`)
   - `{CSO_MATCHES}` — `pnpm wf status`가 표시한 `cso` 대상 변경 파일 요약
3. **감사 프롬프트 — 실행 제약과 감사 방법**
   - **읽기 전용과 무실행 원칙:** 어떠한 파일도 수정하지 않으며, 외부 네트워크 전송·파괴적 명령·비신뢰 스크립트 실행을 하지 않는다.
   - **경계 확장 열람:** diff 줄만 읽고 끝내지 않고, 변경된 코드가 호출하거나 호출되는 인접 모듈·검증 함수·설정 파일의 원문을 함께 열어 모듈 간 조합 우회를 확인한다. `pnpm-lock.yaml`의 무해한 대량 해시 줄과 생성된 바이너리·이미지·모델 에셋 본문 분석은 생략하되, `package.json`·레지스트리 주소·생명주기 스크립트(`preinstall`/`postinstall`)·의존성 출처 변화는 반드시 확인한다.
   - **증분 재점검 규칙:** `{AUDIT_MODE}`가 증분 재점검(`git diff <cso_commit>..HEAD`)일 때는 수정분 자체의 신규 위협뿐 아니라, 수정으로 인해 기존 허용 목록·검증 순서·차단 조건이 약화되지 않았는지 주변 코드와 함께 확인한다.
   - **비밀값 출력 가림:** 실제 API 키·토큰·자격 증명·개인 민감 경로를 발견하면 보고서에 원시 값을 절대 그대로 적지 않고 `<REDACTED>` 형태로 가린 채 파일과 줄 위치만 보고한다.
4. **심층 검토 기준 (5개 축)**
   - **1) 신뢰 경계와 데이터 흐름 (OWASP · STRIDE):** 변경 영역의 진입점(CLI 인자·환경 변수·표준 입력·파일 내용·Git 출력·상태 JSON·외부 입력)과 신뢰 경계를 식별하고, STRIDE 6축(위장·변조·부인·정보 유출·서비스 거부·권한 상승)에 해당하는 공격 경로를 추적한다. 파서와 실행기의 해석 불일치, 검증 시점과 사용 시점의 차이(TOCTOU), 다중 인코딩·제어문자·경로 정규화 불일치 같은 조합 우회를 집중 확인한다.
   - **2) 개발 장비 실행 · 자동화 · 훅 · 워크플로 안전성:** 명령·인자·셸 주입(`spawn`/`exec`/PowerShell/Git Bash 인자 분리, `shell: true` 사용 여부, 따옴표·유니코드 따옴표·개행·메타문자 이스케이프, `-`로 시작하는 Git 플래그 주입), 경로 순회·링크 탈출(`..` 이탈, Windows 드라이브·UNC·대소문자 차이, 심볼릭 링크·정션 실경로 검증), 안전 실패(fail-closed: 오류·파싱 실패·미실행 신호·상태 손상 시 차단으로 떨어지는지, 게이트 우회나 허용 목록 과확장이 없는지), Windows/macOS 이식성 차이로 인한 보호 해제, 정규식 역추적(ReDoS)·자원 소진·터미널/마크다운/JSON 출력 주입(C0 제어문자·개행·표 구분자 `|`)을 확인한다.
   - **3) 의존성 · 공급망 · 설정 · 실행 환경:** `package.json`, `pnpm-lock.yaml`, `.npmrc`, `.github/**`, `.husky/**`, `.vscode/**`, `.mcp.json` 등 변경 시 생명주기 스크립트, 비신뢰 원격 출처, 버전 미고정 외부 도구·액션, 과도한 권한 부여, 환경 변수 유출 경로를 확인한다.
   - **4) 비밀값 · 운영 식별자 · 로그/아티팩트 유출:** 코드·설정·테스트 픽스처·문서·오류 메시지·로그에 API 키·OAuth 토큰·자격 증명·원격 호스트 내부 주소·계정·SSH 별칭·내부 포트·로컬 절대 경로가 노출되지 않는지 확인한다.
   - **5) 조건부 확장 영역 (해당 변경이 포함된 경우만 적용):**
     - **외부 통신 · 인증 · 결제 · 서버 연동 · 저장 파일 변조:** OWASP Top 10 관점의 인증·인가 누락, 클라이언트 변조 신뢰, 저장 데이터 무결성, 민감 정보 평문 저장, 전송 구간 보호.
     - **AI 지시문 · 프롬프트 경계 (`CLAUDE.md`·`GEMINI.md`·훅/스킬/워크플로 지시문 변경 시):** 외부 입력이나 비신뢰 파일 내용이 에이전트 지시문·배너·승인 게이트로 오인되어 명령 실행이나 권한 우회를 유도하는 프롬프트 인젝션 경로.
5. **심각도 기준과 오탐 방지 규칙**
   - 모든 이슈는 코드 근거(`파일:줄`), 진입점, 전제 조건, 실제 악용 시나리오, 영향, 완화 방향을 제시해야 하며, 이론적 우려만으로 심각도를 부풀리지 않는다. 코드 스타일이나 단순 리팩터링 제안은 보안 이슈로 올리지 않는다.
   - **Critical (즉시 차단 · 필수 수정):** 사전 권한 없이 또는 일반 작업 흐름에서 임의 명령 실행, 경로 탈출 쓰기·삭제, 비밀값·자격 증명 유출, 핵심 승인·안전 게이트 완전 우회, 공급망 악성 실행이 가능한 확정 취약점.
   - **High (필수 수정):** 현실적인 전제 조건 아래 권한 상승, 상태·데이터 변조, 안전 실패(fail-closed) 붕괴, OS별 보호 우회, 실질적 DoS 또는 인자·출력·마크다운 주입이 가능한 결함.
   - **Medium (수정 권장 · 수용 시 근거 기록):** 제한적 조건에서만 악용되거나 심층 방어 한 층이 비어 있는 약점, 오류 시 민감 메타데이터·내부 경로 노출, 경계 검증이 호출자 선의에 의존하는 구조.
   - **Low (하드닝 권고 · 보류 가능):** 직접 악용 경로는 없으나 장기적으로 보안 경계를 강화하는 개선 제안.
6. **출력 형식 (`docs/qa/<feature>-security-issues.md` 기록 호환)**
   1. **감사 범위 및 방식:** `{AUDIT_SCOPE}`, `{AUDIT_MODE}`, 확인한 파일 목록(diff 외 추가 열람한 인접 경계 파일 포함), 제외·제한 사항
   2. **신뢰 경계 및 공격 표면 요약:** 변경으로 생기거나 바뀐 진입점·신뢰 경계·적용된 방어선 요약
   3. **발견 이슈:** `Critical` / `High` / `Medium` / `Low` 구분, 항목별 `ID` · `파일:줄` · `위협 분류(OWASP/STRIDE)` · `공격 시나리오와 전제 조건` · `영향` · `수정 방향` (0건이면 "확정 취약점 0건"과 점검한 주요 방어선별 근거 명시)
   4. **잔여 위험 및 미확인 영역 (해당 시):** 정적 검토 한계나 후속 하드닝 권고
   5. **종합 판정:** `보안 판정 (Pass for cso): Pass | Fail | Pass with hardening notes` + 핵심 근거 1~2문장

### 5.2 코드 리뷰 템플릿 역할 경계 명시 (`docs/development/templates/code-reviewer.md`)

> **쉬운 풀이:** 매 PR마다 도는 코드 리뷰가 상시 기본선만 맡고, 깊은 위협 모델링은 별도 보안 감사 템플릿이 맡는다는 경계를 코드 리뷰 템플릿에도 한 줄로 밝혀 둔다.

- 「검토 기준」 4번(보안 기본선) 끝에 아래 한 문장을 추가한다.
  - `"이 항목은 매 PR 상시 diff 기본선이며, 신뢰 경계 추적·OWASP·STRIDE 위협 모델링 같은 심층 보안 감사는 요청 시 별도 [보안 감사 템플릿](security-auditor.md)이 맡는다."`
- 기존 검토 기준·심각도·출력 형식은 변경하지 않는다.

### 5.3 스킬 라우팅 정본 호출 절차 정비 (`docs/development/spec/ops-skill-routing.md`)

> **쉬운 풀이:** 사용자가 보안 감사를 요청했을 때 GPT(`codex exec`)나 Gemini·Claude 독립 서브에이전트에 어떤 명령과 인자로 `security-auditor.md`를 넘겨 실행할지 구체적인 호출 절차를 적는다.

- 상단 매핑 표의 「보안 점검 (OWASP + STRIDE)」 행에서 [`security-auditor.md`](../templates/security-auditor.md) 경로와 역할(요청 시 선택 심층 감사, 수정 후 `git diff <커밋>..HEAD` 증분 재점검)을 연결한다.
- 「독립 코드 리뷰어 스위칭과 자동 폴백」 절 아래에 소절 `### 독립 보안 감사 호출 (요청 시 선택)`을 신설해 기존 84행의 한 문단을 대체한다.
  - 상시 코드 리뷰([`code-reviewer.md`](../templates/code-reviewer.md)) 기본선과 별개 층위임을 밝힌다.
  - **GPT(`codex exec`) 실행 예시:** Windows PowerShell EOF 파이프(`"" | codex exec --ephemeral --sandbox read-only -m gpt-6.3-astra -c model_reasoning_effort=high '...'`)로 `docs/development/templates/security-auditor.md`를 먼저 읽고 `pnpm wf status`가 표시한 범위(`git diff <cso_commit>..HEAD` 또는 `BASE_SHA..HEAD_SHA`)를 감사하는 명령 형식을 제공한다(증분 재점검 시 `medium` 허용).
  - **Gemini / Claude Code(독립 서브에이전트) 실행:** 새 컨텍스트 읽기 전용 서브에이전트에 [`security-auditor.md`](../templates/security-auditor.md)와 변경 요약·계획 문서·감사 범위·`cso` 대상 파일 요약을 넘긴다. Gemini 1차 심층 감사는 교차 검증을 위해 `Model: "Gemini Neon (High)"` 지정을 권장하고, 증분 재점검에서는 `inherit`을 허용한다.
  - GPT 비정상 종료·할당량 소진 시 Gemini 자동 폴백 원칙은 위 코드 리뷰 절을 따른다.
  - 결과를 `docs/qa/<feature>-security-issues.md`에 기록하고, 필수 수정 항목이 없거나 모두 수정·재점검된 뒤 `pnpm wf pass cso`로 기록한다.

### 5.4 검증 절차 문서 연결 및 글자 수 예산 준수 (`docs/development/workflow/verification.md`)

> **쉬운 풀이:** 검증 단계 안내에서 선택 보안 감사를 실행할 때 새 보안 감사 템플릿과 호출 절차를 바로 찾아갈 수 있게 링크를 달고, 심각도별 수정 기준을 맞추되 절차 문서 글자 수 제한을 넘지 않게 간결히 다듬는다.

- 「선택 — 보안 (`pass cso`, 요청 시만)」 절(32~36행)을 수정해 [보안 감사 템플릿](../templates/security-auditor.md)과 [스킬 라우팅](../spec/ops-skill-routing.md#독립-보안-감사-호출-요청-시-선택) 링크를 연결하고, 심각도별 처리(Critical·High 즉시 수정 후 `invalidate` 및 증분 재점검, Medium 수정 또는 수용 근거 기록, Low 보류 가능)를 명시한다.
- **절차 문서 글자 수 예산 확인:** 현재 배달되는 6개 절차 문서 합계는 `14,803`자이며 상한(`STEP_DOC_LIMIT`)은 `14,900`자다(여유 97자). `verification.md`의 순증을 `+40`자 이내(합계 `14,845`자 이하)로 맞춰 `STEP_DOC_LIMIT`을 건드리지 않고 여유 있게 통과시킨다.

## 6. 보안·신뢰 경계와 문서 정합성 점검

- **정본 링크 방향 (`docs-references.md` §2):** 새로 만드는 `security-auditor.md`와 수정하는 정본 3종 모두 `sessions/`나 `qa/` 링크를 넣지 않는다(`DocLinks.test.ts` 검사 대상).
- **순환 참조 부재 (`docs-references.md` §4):** `code-reviewer.md`(상시 diff 기본선)와 `security-auditor.md`(선택 심층 위협 모델링)는 서로 다른 축을 소유하며 역할 경계만 가리킨다. `security-auditor.md`는 검토 기준·출력 형식을, `ops-skill-routing.md`는 도구별 호출·폴백을, `verification.md`는 워크플로 게이트(`invalidate`·`pass cso`)를 각각 단일 소유한다.
- **값 의존 배제 (`docs-references.md` §3-3):** `security-auditor.md`에 `CSO_PATHS` 배열 원소나 `STEP_DOC_LIMIT` 수치를 복사하지 않고 소유 파일만 가리킨다.
- **문서 스타일 (`docs-writing-style.md`):** 자연스러운 한국어 서술형으로 작성하며 비유·굳은 말투·영어 조사 결합을 피한다.

## 7. 테스트와 검증 전략

- **`qa-setup` 단계:**
  - 런타임 코드 변경과 `game/**` 변경이 모두 없는 문서·템플릿 전용 슬라이스이므로 `pnpm wf skip-test "문서·템플릿 전용 변경으로 신규 런타임 코드·동작 변경 없음"`과 `pnpm wf skip-qa "문서·템플릿 전용 변경이며 game/** 변경 없음"`을 실행해 `implementation`으로 진입한다.
- **자동 검증 (`implementation` · `verification`):**
  - 6개 절차 문서 합계 글자 수 실측(`14,900`자 이하 확인).
  - `pnpm exec vitest run tests/docs/DocLinks.test.ts tests/workflow/DocsReferences.test.ts tests/workflow/ClaudeMdSplit.test.ts tests/workflow/CanonDoc.test.ts --reporter=dot` 개별 확인.
  - `pnpm wf start-verification` 및 `pnpm wf verify`(biome, typecheck, 전체 vitest, `check-links`, `check-docs`) 통과 확인.
  - 정본 갱신 기록: `pnpm wf canon-done docs/development/templates/security-auditor.md docs/development/templates/code-reviewer.md docs/development/spec/ops-skill-routing.md docs/development/workflow/verification.md`.
- **코드 리뷰 (`verification`):**
  - 확정된 독립 코드 리뷰어(`gpt` 또는 `gemini`)가 `docs/development/templates/code-reviewer.md`의 문서 검토 항목(한국어 서술형·비유 금지·기계가 못 잡는 참조 규칙 6가지 포함) 기준으로 diff 전체를 검토하고 결과를 `docs/qa/security-audit-template-review-issues.md`에 기록한다.

## 8. 예상 변경 규모와 PR 크기 재점검

| 항목 | 측정치 | 기준 | 판정 |
|---|---|---|---|
| 핵심 변경 파일 | **4개** (`templates/security-auditor.md` 신설, `templates/code-reviewer.md`·`spec/ops-skill-routing.md`·`workflow/verification.md` 수정) | 5~8개 이하 | 이내 |
| 예상 프로덕션 코드 변경량 | **0줄** (문서·템플릿 약 130~160줄 순증) | 300~400줄 이하 | 이내 |
| 부수 파일 (계획·리뷰 기록) | 2개 (`sessions/` 계획 문서, `qa/` 리뷰 기록) | 단일 관심사 동반 기록 | 허용 |
| 관심사 수 | **1개** (독립 심층 보안 감사 템플릿 신설 및 역할 경계·호출 절차 연결) | 1개 | 이내 |

- **최종 판정:** 핵심 변경 파일 4개 · 프로덕션 코드 0줄 · 단일 관심사 1개로 **단일 슬라이스 `security-audit-template` 유지**가 적합하다.
