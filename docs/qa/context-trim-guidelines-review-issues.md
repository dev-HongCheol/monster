# 독립 코드 리뷰 이슈 — `context-trim-guidelines`

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **검토 범위:** `5e22a4b19229d6a4bca15494b0201482fc6dd26e..b0500f052dbf4fdd9a0e86a262f33a73438dba4b` (최신 재리뷰 전 갱신 예정)
- **계획 문서:** [`2026-12-21-context-trim-guidelines-plan.md`](../development/sessions/2026-12-21-context-trim-guidelines-plan.md)
- **`.meta` 확인:** 변경 없음 (원본 에셋 및 `.meta` 미포함, `CSO_PATHS` 비대상)

## 1차 리뷰 (`5e22a4b..b0500f0`)

- **종합 판정:** `With fixes`

### Critical — 없음

### Important — 1건

- **I-1 (수정됨).** `tests/workflow/ContextTrimGuidelines.test.ts:56-66, 82-84, 112-126` — 개별 키워드 존재만 검사해 `Explore` 대상 오변환, 위임 4단계 중 비용 비교 삭제, 동기화 실패 처리 항목 삭제, 삭제 페이지 정리 항목 축소 시에도 테스트가 통과함.
  - **조치:** `extractNumberedItems` 헬퍼를 추가해 위임 4단계(1~4번) 각각의 핵심 조건, `Explore → invoke_subagent("research")` 대응 쌍, `pr-ready.md` §3 각 단계의 실패 처리·삭제 페이지 확인 및 정리·`sync_brain` 우회 금지·재연결 폴백·`sources_status` 검증을 항목 단위로 단언하도록 보강함.

### Minor — 1건

- **M-1 (수정됨).** `docs/development/spec/ops-skill-routing.md:89`, `docs/development/workflow/pr-ready.md:9` — 머리말과 최신 묶음만 읽어 삽입 위치와 중복 여부를 함께 확인하도록 적혀 있어, 이전 묶음에 이미 이관된 항목의 중복을 놓칠 수 있음.
  - **조치:** 삽입 위치는 머리말과 기존 첫 항목 또는 최신 묶음에서 부분 읽기로 확인하고, 중복 여부는 아카이브 전체에서 대상 ID의 실제 항목 시작 부분만 키워드 검색으로 확인하도록 두 문서를 함께 구분·명시하고 테스트에도 반영함.
