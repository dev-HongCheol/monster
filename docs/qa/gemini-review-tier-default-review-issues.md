# Gemini 단일 기본 리뷰어 및 중요도별 모델 레벨 자동 선택 코드 리뷰 이슈

- **대상 브랜치:** `feat/gemini-review-tier-default`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트 `inherit`, 현재 세션 추론 수준 `XHigh` 상속)
- **검토 커밋 범위:** `261b3c7644596d2d07da6703246679f6b94afcc0..f713b24ff2b29e8ded527a6c727a76bc1d770ba1`
- **계획 문서:** [`2026-12-31-gemini-review-tier-default-plan.md`](../development/sessions/2026-12-31-gemini-review-tier-default-plan.md)
- **QA 문서:** 생략 (`game/**` 변경 없는 문서 전용 슬라이스, `skip-qa` 기록)
- **보안 감사 (`pass cso`):** 해당 없음 (`CSO_PATHS` 변경 0건, 상시 보안 기본선만 검토)

---

## 1. 검토 범위

- **변경 파일 3개 (`3 files changed, 132 insertions(+), 13 deletions(-)`):**
  - [`docs/development/sessions/2026-12-31-gemini-review-tier-default-plan.md`](../development/sessions/2026-12-31-gemini-review-tier-default-plan.md) (신규, 104행)
  - [`docs/development/spec/ops-skill-routing.md`](../development/spec/ops-skill-routing.md) (수정, 159행)
  - [`docs/development/workflow/planning.md`](../development/workflow/planning.md) (수정, 48행)
- **교차 확인한 참조 정본 · 코드 · 테스트:** `code-reviewer.md`, `security-auditor.md`, `docs-writing-style.md`, `docs-references.md`, `ops-environment.md`, `workflow/README.md`, `workflow/verification.md`, `workflow/pr-ready.md`, `.agents/hooks/thinking-gate-agy.mjs`, `.agents/hooks.json`, `.claude/lib/reviewer.mjs`, `.claude/workflow.mjs`, `tests/workflow/ClaudeMdSplit.test.ts`
- **제외 항목 및 `.meta` 확인 결과:** `pnpm-lock.yaml`, 바이너리·이미지·모델 에셋 변경 없음, `.meta` 변경 0건.
- **실행 · 검사 증거 (최신 변경 커밋 전·후 직접 확인):**
  - `pnpm wf start-verification`: `biome` 통과(987ms) · `typecheck` 통과(full, 4,202ms) · `vitest` 통과(파일 80개, 2,291/2,291 통과, 13,480ms)
  - `node .claude/workflow.mjs check-links`: 문서 502개 검사, 깨진 링크·앵커 0건
  - 절차 문서 6개 LF 글자 수 합계: `14,802자 / 14,900자` (여유 98자)

---

## 2. 강점

- **런타임 훅 제약과 표시명 구분의 인과 문서화:** `.agents/hooks/thinking-gate-agy.mjs`(`PHASE_MIN_EFFORT.verification = 'high'`) 때문에 `Medium` 대신 `"inherit"`을 쓰는 이유와, `workflow/README.md` 정식 표시명(`Gemini 4 Neon`) 대 `invoke_subagent` `Model` 열거값(`"4"` 생략 문자열)의 차이를 분명하게 적었다.
- **기존 앵커 보존과 절차 문서 글자 수 예산 준수:** `#독립-코드-리뷰어-스위칭과-자동-폴백`과 `#독립-보안-감사-호출-요청-시-선택` 앵커를 유지해 다른 절차 문서와 과거 QA 기록 링크를 모두 보존했고, 배달 절차 문서 6개 합계도 상한(`14,900자`) 이내로 유지했다.
- **문서 참조 규칙(§12 6가지)과 작성 스타일 준수:** `planning.md`가 모델 표를 복제하지 않고 `ops-skill-routing.md`로 소유권을 지목했으며, 반전된 기존 운영 방식은 정본 최하단 `## 기각된 대안`에만 링크 없이 날짜·사유로 기록했다.

---

## 3. 이슈

### Critical
- 이슈 없음.

### Important
- 이슈 없음.

### Minor (보류 기록)

| # | 위치 | 내용 | 처리 |
|---|---|---|---|
| M1 | [`ops-skill-routing.md`](../development/spec/ops-skill-routing.md) (72행) | `"Gemini Neon (XHigh)"` 기준 셀의 `핵심 변경 5개 이상 또는 250줄 이상`에서 `5개`의 단위(`파일`)가 생략돼 있음 | **보류** — 문맥상 파일 수로 읽히며 오작동 위험이 없는 표현 다듬기이므로 이번 PR에서는 수정하지 않고 추후 해당 문서 손질 시 보강 |
| M2 | [`ops-skill-routing.md`](../development/spec/ops-skill-routing.md) (20행·103행) | 상단 매핑 표는 `선택 시 codex exec 또는 Claude 서브에이전트`로 묶은 반면 하단 보안 감사 절차 제목은 `Gemini · Claude Code(독립 서브에이전트) 실행 (기본)`으로 표기해 분류가 미세하게 다름 | **보류** — 호스트별 기본 서브에이전트(Antigravity=Gemini, Claude Code=Claude) 맥락상 실무 혼선은 없으며 오작동 위험이 없으므로 추후 정리 시 일괄 맞춤 |
| M3 | [`ops-skill-routing.md`](../development/spec/ops-skill-routing.md) (61행·82행) | A안에서 `.claude/lib/reviewer.mjs`를 수정하지 않아 `set-reviewer` 미호출 시 `wf status`가 `리뷰어: 미지정`을 출력하는데, 이 출력과 기본 Gemini의 관계를 괄호 설명으로 보충할 여지가 있음 | **보류** — 61행·82행 본문에 기본값이 Gemini임이 이미 명시돼 있어 오작동 위험이 없으며, 추후 `reviewer.mjs` 기본 표시 개선 여부와 함께 정리 |

---

## 4. 정책 · 설계 의견 (기록 전용)

- 실행 코드를 건드리지 않고 문서 2종으로 A안을 먼저 적용해 `set-reviewer`·`codex exec`·자동 폴백 경로를 복귀 가능 상태로 유지한 판단은 회귀 위험이 낮고 적절하다. 향후 Gemini 단일 기본 운영이 장기간 고정되면, 별도 소형 슬라이스에서 `.claude/lib/reviewer.mjs`의 `formatReviewerLine()`이 미지정 시 `리뷰어: gemini (기본)`으로 출력하도록 맞추는 방안을 검토할 수 있다.

---

## 5. 종합 판정

- **병합 가능 여부 (Ready to merge): Yes**
- **근거:** Critical·Important 이슈가 0건이며 승인된 계획의 성공 기준 5개, 기존 앵커 보존, 절차 문서 글자 수 상한(`14,802 / 14,900자`), `workflow/README.md` 및 `thinking-gate-agy.mjs`와의 정합성, 문서 작성·참조 규칙을 모두 충족한다.
- **미검증 항목 및 잔여 위험:** Antigravity 실제 런타임에서 다음 기능 슬라이스 진행 시 AI가 중요도별 모델 레벨 기준표를 적용하는 동작은 운영 관찰 영역이며, 코드 변경이 없어 런타임 회귀 위험은 없다. (`invoke_subagent` `Model` 열거값 `"Gemini Neon (XHigh)"`·`"Gemini Neon (High)"`·`"inherit"`은 메인 세션 도구 선언과 정확히 일치함을 직접 확인했다.)
- **되돌리기(롤백) 방법:** 문제 발생 시 본 슬라이스 커밋(`f713b24f` 및 리뷰 기록 커밋)을 `git revert`하면 즉시 이전 `gpt`/`gemini` 선택 기본 규칙으로 복귀할 수 있다.
