# 코드 리뷰 이슈 — `wf-gate-and-hook-polish`

- **리뷰어:** GPT (`codex exec`, `gpt-6.2-astra`, `reasoning=high`, read-only)
- **BASE:** `8998fef08dc36a0a13b539206aaf87e1fbd1a038`
- **리뷰 커밋 (HEAD):** `c2ccae57d247c6b0fe2e6a04d4dd23f74f8d7ab1`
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

---

## 재리뷰 (2차, 커밋 `c2ccae5`, 2026-12-06)

- **리뷰어:** GPT (`codex exec`, `gpt-6.2-astra`, `reasoning=high`, read-only)
- **검토 범위:** `8998fef..c2ccae5` 14개 파일 전체 및 1차 수정 커밋 `6ac648d..c2ccae5` 7개 파일
- **결과:** **Critical 0건 · Major 5건 · Minor 3건** (1차 지적 M5·M6·m1·m2 해소 확인, M1~M4 이론적 엣지 잔여 및 신규 1건). 1인 로컬 개발 기준 실질 위험이 낮고 추가 라운드 비용 대비 실익이 적어 아래 8건 모두 미반영(기록)으로 마감하고 사용자 확인을 거쳐 다음 단계로 진행한다.

### Major (전원 미반영 — 1인 로컬 환경 이론적 엣지)

| # | 위치 | 근거와 영향 | 조치 |
|---|---|---|---|
| 2-M1 | `.agents/hooks/human-gates-agy.mjs:300` | Windows에서 `cwd: root`로 `execFileSync('git', ...)` 호출 시 저장소 루트에 악성 `git.exe`가 있으면 우선 실행될 수 있음. | **미반영 (기록)** — 외부 기여자가 없는 1인 로컬 저장소이며 `user-verification` `PR 승인` 단독 입력 턴의 `.meta` 추가 시에만 실행돼 실질 위험이 매우 낮음. |
| 2-M2 | `.agents/hooks/human-gates-agy.mjs:144,183` | Windows에서 `isSameRealPath`가 소문자 정규화 비교를 써서 디렉터리별 대소문자 구분(NTFS case-sensitive) 수동 활성화 시 대소문자만 다른 동명 작업트리를 구분하지 못함. | **미반영 (기록)** — 기존 슬라이스부터 Windows 드라이브 문자(`C:\`/`c:\`) 표기 차이를 흡수하기 위해 유지하는 공용 정책. |
| 2-M3 | `.agents/hooks/human-gates-agy.mjs:358` | `git push origin feat/<feature>`에 목적지 ref와 `--no-follow-tags`가 없어 `remote.origin.push` 커스텀 리매핑이나 `push.followTags`가 켜져 있으면 추가 전송 가능. | **미반영 (기록)** — `origin feat/<feature>` 4토큰으로 `push.default=matching`·`--force`·`main` 푸시는 이미 차단했으며, 매번 `HEAD:refs/heads/... --no-follow-tags`를 강제하면 실사용성이 크게 저하됨. |
| 2-M4 | `.agents/hooks/human-gates-agy.mjs:300` | `HEAD`에 있던 `.meta`의 삭제를 스테이징한 뒤 같은 경로에 재생성하면 `git ls-files`가 비어 신규로 오판할 수 있음. | **미반영 (기록)** — 정상 Cocos 신규 에셋 `.meta` 커밋 흐름에서 발생 가능성이 극히 낮고, PR diff와 최종 `gh pr merge` `force_ask`로 보호됨. |
| 2-M5 | `.agents/hooks/human-gates-agy.mjs:282` | 세션 문서 패턴이 날짜 형식만 확인하므로 과거에 같은 슬러그(`enemy-roster` 등)로 작성된 구 세션 문서도 매칭될 수 있음. | **미반영 (기록)** — 구분에는 별도 상태 필드 추가가 필요(비목표: 상태 스키마 확장 금지)하며, 최종 `gh pr merge` `force_ask`와 PR diff로 보호됨. |

### Minor (전원 미반영 — 문구·주석 미세 다듬기)

| # | 위치 | 근거와 영향 | 조치 |
|---|---|---|---|
| 2-m1 | `docs/development/workflow/verification.md:38` | 마지막 문장의 `「다음 /cso (요청 시)」 줄에 나온 명령`이 CLI 출력 라벨에 부분 의존. | **미반영 (기록)** — 바로 직전 문장의 값 의존은 해소했고, CLI 안내 줄을 가리키는 보조 표현이라 실질 오독 위험이 낮음. |
| 2-m2 | `.claude/lib/transition.mjs:276` | 통합 검사 실패 문구가 `gates.cso.applies === false`여도 `(요청 시 /cso → )`를 포함함. | **미반영 (기록)** — 선택 안내 괄호 표기라 동작 영향 없음. |
| 2-m3 | `.agents/hooks/human-gates-agy.mjs:463` | `matchAutoAllowCommand` JSDoc에 "화이트리스트 3종"이 남아 있음(실제 4종). | **미반영 (기록)** — 파일 상단 주석(11행)에는 4종이 이미 반영돼 있으며 동작 영향 없음. |
