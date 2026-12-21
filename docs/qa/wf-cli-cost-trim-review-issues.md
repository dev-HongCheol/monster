# 코드 리뷰 이슈 — `wf-cli-cost-trim` (F126)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `reasoning=high`)
- **검토 커밋:** `74027d581f756a44c110f5678f22278b516e2a82..b751e260176f11426f9fc63b7613a0a76d3bb12f`
- **계획 문서:** [`../development/sessions/2026-12-21-wf-cli-cost-trim-plan.md`](../development/sessions/2026-12-21-wf-cli-cost-trim-plan.md)

## 1차 리뷰 (HEAD `b751e26`)

- **종합 판정:** `With fixes` (Critical 0 · Important 3 · Minor 3)

### Critical

- 없음.

### Important

#### I1. 경로 경계 검사가 심볼릭 링크·정션을 통한 외부 파일 접근을 막지 못함 — 수정됨

- **위치:** `.claude/workflow.mjs:425-438`, `460-463`, `988-994`
- **내용:** `path.resolve()`·`path.relative()` 문자열 정규화만 수행해 심볼릭 링크·Windows 정션 경유 외부 접근을 차단하지 못하며, `qaDocFingerprint()`에 경계 검사가 빠져 있다.
- **조치:** `realpathSync` 기반 공용 경계 검사 헬퍼 `resolveWithinDir`를 추가해 `qaDocClean`·`qaDocFingerprint`·`check-links`에 동일 적용하고, 심볼릭 링크/정션 회귀 테스트를 추가한다.

#### I2. `check-links`가 저장소 하위 디렉터리에서 검사 누락을 성공으로 보고 — 수정됨

- **위치:** `.claude/workflow.mjs:58`, `978-986`, `.claude/lib/git.mjs:37-42`
- **내용:** `CLAUDE_PROJECT_DIR` 없이 `tests/` 같은 하위 디렉터리에서 실행하면 `git ls-files -z`가 해당 하위 경로만 반환해 문서 0개 검사·종료 코드 0으로 끝난다.
- **조치:** `listTrackedFiles(root)`에서 `git rev-parse --show-toplevel`로 저장소 최상위를 확인해 전체 추적 목록과 최상위 경로(`root`)를 함께 반환하고, `check-links`가 `listed.root`를 기준으로 읽게 한다. 하위 디렉터리 실행 회귀 테스트를 추가한다.

#### I3. 정본 역참조 차단 테스트가 다른 위반만으로도 통과 가능 — 수정됨

- **위치:** `tests/workflow/WfCliCostTrim.test.ts:183-194`
- **내용:** `[note.md](../sessions/2026-01-01-note.md)`가 역참조와 표시 파일명 불일치를 동시에 유발해, `findCanonToHistoryLinks()`가 빠져도 테스트가 통과할 수 있다.
- **조치:** 표시 텍스트를 `[2026-01-01-note.md]`로 맞추고 오류 제목(`정본→sessions/·decisions/ 역참조`), 대상 경로(`../sessions/2026-01-01-note.md`), 표시 불일치 부재를 함께 단언한다.

### Minor

#### M1. 정상적인 `..` 접두사 파일명을 경로 이탈로 오인 — 수정됨

- **위치:** `.claude/workflow.mjs:429`, `990`
- **내용:** `startsWith("..")`가 루트 내부 정상 파일명 `..notes.md`를 거부한다.
- **조치:** I1 공용 헬퍼에서 `rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel)`로 구분하고 회귀 테스트를 추가한다.

#### M2. F130 승격 과정에서 기존 작업 근거·세부 요구사항 유실 — 수정됨

- **위치:** `docs/development/backlog-implement.md:113`(BASE 삭제 행), `docs/development/next-up.md:16`
- **내용:** 기존 `F130` 본문에만 있던 Windows·macOS 측정, `sharedRepo` 실행 순서, 환경변수 주입 금지 등의 세부 조건이 축약으로 빠졌다.
- **조치:** 계획 문서에 기존 `F130` 상세 원문 보존 절을 추가하고 `next-up.md` `§1` 행에서 링크한다.

#### M3. Vitest 호출처 설명 주석이 변경된 동작과 어긋남 — 일부 수정 / 일부 보류

- **위치:** `.claude/workflow.mjs:297-299`, `.claude/lib/vitest-compact.mjs:3`
- **내용:** 두 주석이 여전히 `check-links`·`qaDocClean`이 vitest 실행기를 사용한다고 설명한다.
- **조치:** `.claude/workflow.mjs`는 I1 수정 시 함께 갱신하고, `.claude/lib/vitest-compact.mjs` 주석은 이번 변경 범위 밖 파일이므로 후속 정리 대상으로 보류한다.
