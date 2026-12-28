# 코드 리뷰 이슈 — `gstack-cso-retire`

- **리뷰어:** GPT (`codex exec`, `gpt-6.3-astra`, `reasoning_effort=high`, 읽기 전용)
- **검토일:** 2026-12-28
- **BASE..HEAD:** `1813d42f0fc85be22f805fad4c80b3b310c80855..e03882584a1f99b8a844870f11d2048a8de1b340`
- **판정:** **Ready to merge: Yes** (Critical 0 · Important 0 · Minor 3)

## 1. 검토 범위

- 변경 파일 19개 전체 (`+320 / -114`), 제외 항목(`pnpm-lock.yaml`, 바이너리·이미지·모델 에셋) 및 `.meta` 변경 없음.
- 리뷰어 직접 검증: `git diff --check`, `wf check-links`, `wf check-docs`, `wf check-qa` 통과.
- 절차 문서 합계: `14,803`자 (상한 `14,900`자 이내), `GEMINI.md` 확장 바이트 `15,664`B (상한 이내).
- 사전 통합 검사 증거(`start-verification`): biome 통과(`746ms`), typecheck `full` 통과(`4,640ms`), vitest 78개 파일 `2263/2263` 통과(`14,906ms`).
- 수동 확인 증거: `'{}' | node .agents/hooks/session-check-agy.mjs` 무경고(빈 출력, 종료 코드 0).

## 2. 강점

- **`.agents/hooks/session-check-agy.mjs:15`:** 필수 스킬을 `gstack-browse`로 한정하면서 경로 판별·비신뢰 입력 격리·오류 경고 처리를 유지했다.
- **`.claude/lib/change-set.mjs:123-125`, `.claude/lib/transition.mjs:104-125`:** 증분 감사 범위 문자열을 `formatCsoDiffRange` 단일 함수로 통일하고, 기준 커밋 무효 시 전체 감사 전환 계약을 유지했다.
- **`.claude/lib/transition.mjs:223-228,275-295`:** 필수 감사 차단 조건과 실제 검사 실패 시 판단 기록 초기화 동작을 보존했다.
- **`tests/workflow/AgySessionCheck.test.ts:389-417`:** 순수 함수와 CLI 양쪽에서 정상 환경 무경고 및 필수 스킬 누락 경고를 검증한다.

## 3. 이슈

### Critical

- 이슈 없음.

### Important

- 이슈 없음.

### Minor (이번 PR 보류)

- **M1 — 업스트림 제거 버전 표기 (`docs/development/spec/ops-skill-routing.md:132`, `docs/development/sessions/2026-12-28-gstack-cso-retire-plan.md:14,128`)**
  - 지적: 리뷰어 외부 조회 기준 PR #4833의 실제 제거 버전은 `1.104.0.0`(2026-11-25)이며 프로젝트 업그레이드 버전은 `1.116.0.0`이므로 구분 표기가 정확하다.
  - 처리: **보류** — 동작·게이트에 영향 없는 기록 표현 제안이다. 재검증 및 재리뷰 비용을 피하기 위해 이번 PR에서는 수정하지 않으며, 후속 문서 정리 시 업스트림 실제 제거 버전과 프로젝트 업그레이드 버전을 구분 표기한다.
- **M2 — 매핑 표의 증분 불가 시 전체 범위 안내 보완 (`docs/development/spec/ops-skill-routing.md:20`)**
  - 지적: 상단 매핑 표에는 `git diff <커밋>..HEAD`만 적혀 있고, 84행과 CLI는 기준 커밋 무효 시 브랜치 전체 변경을 함께 안내한다.
  - 처리: **보류** — 같은 문서 84행과 CLI 출력이 전체 범위를 이미 안내하므로 이번 PR에서는 수정하지 않고 후속 문서 정리 대상으로 남긴다.
- **M3 — 활성 스킬 목록 정본 중복 (`docs/development/spec/ops-environment.md:67`, `docs/development/spec/ops-skill-routing.md:31`)**
  - 지적: 활성 스킬 7개 목록과 개수가 두 정본에 나열되어 `docs-references.md` §3-1 소유권 원칙과 어긋날 수 있다.
  - 처리: **보류** — `verification.md` Minor 보류 기준에 따라 이번 PR에서는 수정하지 않고, 향후 활성 스킬 구성 변경 시 `ops-skill-routing.md` 단일 소유로 정리한다.

## 4. 미검증 항목 · 잔여 위험 · 롤백

- **미검증 항목:** 새 Antigravity 세션 재시작 시점의 실제 훅 배너 미출력은 사용자가 새 세션에서 확인한다(동일 스크립트 CLI 실행은 빈 출력·종료 코드 0 확인 완료).
- **잔여 위험:** 없음. `CSO_PATHS`, `pass cso`, 상태 스키마(`cso_done`, `cso_commit`), `DEFAULT_CSO_REQUIRED = false` 계약이 모두 유지됐다.
- **되돌리기(롤백):** 병합 커밋을 `git revert`하면 이전 상태로 즉시 복귀된다(상태 파일 스키마 변경 없음).
