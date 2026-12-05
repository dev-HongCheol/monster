# 코드 리뷰 이슈 — `wf-gate-and-hook-polish`

- **리뷰어:** GPT (`codex exec`, `gpt-6.2-astra`, `reasoning=high`, read-only)
- **BASE:** `8998fef08dc36a0a13b539206aaf87e1fbd1a038`
- **리뷰 커밋 (HEAD):** `6ac648deb326a96f773780c74c50b678806c353a`
- **검토 범위:** 변경 13개 파일 전체(잠금 파일·`.meta`·생성 에셋 제외 대상 없음), 요구사항·버그·타입 안전성·보안 기본선(비밀값·셸 인젝션·경로 탈출·권한 우회)·문서 인용·참조 규칙

---

## 1차 리뷰 (`6ac648d`, 2026-12-06)

결과: **Critical 0건 · Major 6건 · Minor 4건** (반영 9건 수정됨, 1건 미반영 기록)

### Major

| # | 위치 | 근거와 영향 | 조치 |
|---|---|---|---|
| M1 | `.agents/hooks/human-gates-agy.mjs:179` | 작업 디렉터리 검증이 `Cwd`·`cwd`·`WorkingDirectory` 중 첫 번째 키만 확인하고, `payload.cwd` 누락·불일치 시에도 명시적 절대 경로만으로 통과할 수 있음. | **수정됨** — `payload.cwd`가 저장소 루트와 실경로 일치하도록 필수화하고, `args`에 존재하는 모든 경로 키를 순회 검증해 상충 시 거부하도록 수정 + 회귀 테스트 추가. |
| M2 | `.agents/hooks/human-gates-agy.mjs:339` | 무인자 `git push` 허용 시 로컬 `push.default=matching` 설정에서 다른 브랜치 커밋까지 함께 전송될 수 있음. | **수정됨** — `git push origin feat/<feature>` 정확히 4토큰만 허용하고 무인자 `git push`를 거부하도록 축소. `GEMINI.md` 7번과 회귀 테스트 함께 갱신. |
| M3 | `.agents/hooks/human-gates-agy.mjs:325` | `user-verification` `PR 승인` 턴의 `git add`가 Git 추적 상태를 보지 않아 기존 추적 `.meta` 수정도 통과할 수 있음. | **수정됨** — 해당 분기에서만 `git ls-files -- <paths>` 1회 검사(`areAllPathsUntrackedInGit`, 실패 시 fail-closed)를 추가해 미추적 신규 `.meta`만 허용 + 기존 추적 `.meta` 거부 테스트 추가. |
| M4 | `.agents/hooks/human-gates-agy.mjs:293` | 세션 문서 슬러그 경계 정규식만으로 `feature="hook"`이 `2026-12-03-agy-hook-ux-polish-plan.md` 같은 과거 문서와 오매칭됨. | **수정됨** — `YYYY-MM-DD-<feature>(?:-plan|-design)?.md` 패턴으로 좁히고, `WfGateAndHookPolish.test.ts`에 `agy-hook-ux-polish`·`wf-gate-and-hook-polish`·`hook-ux-polish` 거부 단언 추가. |
| M5 | `docs/development/sessions/2026-12-05-wf-gate-and-hook-polish-plan.md:293` | 양 OS 모두 `auto` 모드로 대조군 확인창이 뜨지 않았으므로 분기 1 "확정"이 아니라 대조군 미입증 상태임. | **수정됨** — §7.2를 확인된 사실(H1 배제·공식 스펙·무오류)과 미확인 한계(대조군 미재현)로 분리하고 "잠정 분기 1 유지"로 정정. |
| M6 | `docs/development/spec/ops-skill-routing.md:47` | 50행은 보안 기본선 4항목 점검을 요구하지만, 47행 `codex exec` 복사 프롬프트에는 비밀값 노출만 적혀 있음. | **수정됨** — 47행 프롬프트에 `보안 기본선(비밀값 노출·셸 인젝션·경로 탈출·권한 우회)` 추가. |

### Minor

| # | 위치 | 근거와 영향 | 조치 |
|---|---|---|---|
| m1 | `tests/workflow/WfGateAndHookPolish.test.ts:445` | `BACKLOG.md` 대소문자 변조 테스트가 고정 백로그 목록에서 먼저 탈락해 `hasExactRepoFile` 실경로 대소문자 검사를 검증하지 못함. | **수정됨** — 허용 패턴을 통과하는 `.meta` 파일(`Hero.ts.meta` vs `hero.ts.meta`)로 교체해 실경로 대소문자 일치 검사를 직접 검증. 하드 링크 테스트 파일명도 허용 패턴(`2026-12-05-demo-plan.md`)으로 교정. |
| m2 | `docs/development/workflow/verification.md:5` | "요청 시 `/cso`·코드 리뷰를 다시 한다"에서 '요청 시'가 코드 리뷰에도 걸려 오독 가능. | **수정됨** — "코드 리뷰를 다시 한다(`/cso`는 요청 시 재실행)"으로 분리. |
| m3 | `docs/development/workflow/verification.md:38` | `status`의 정확한 출력 문구(`cso: 선택(요청 시 · …)`)에 값 의존(`docs-references.md` §3-3). | **수정됨** — "`pnpm wf status`에서 보안 점검 대상 변경이 있고 사용자가 요청하면"으로 변경해 출력 문구 값 의존 제거. |
| m4 | `.claude/lib/transition.mjs:424` | 변경 집합 불가 시 첫 줄("모든 검사를 한다")과 아래 `cso: 선택` 행의 표현 차이. | **미반영 (기록)** — 첫 줄은 `change-set.mjs` 공통 폴백 안내이며 바로 다음 줄에서 `cso: 선택(요청 시 · 변경 집합을 구할 수 없음)`을 명시하고 있어 실질 오독 위험이 낮고 기존 `WorkflowDiet.test.ts` 단언과도 일치하므로 유지. |
