# F180b 코드 리뷰 이슈 기록

- **브랜치:** `feat/f180b-tidy-test-guards-and-names`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium` — 읽기 전용 독립 리뷰)
- **검토 범위:** `7d5e870d65a3ef1f88e58be52f4f228f38f50800..7b62502770e5da5c7afd282d26f1a34c18b56cab` (15개 파일, +263 / -172)
- **요구사항:** [`docs/development/sessions/2026-12-23-f180b-tidy-test-guards-and-names-plan.md`](../development/sessions/2026-12-23-f180b-tidy-test-guards-and-names-plan.md)
- **제외 대상:** `pnpm-lock.yaml` 및 생성 바이너리·이미지·모델 변경 없음
- **`.meta` 확인:** 변경 0건 (원본 게임 에셋 변경 없음)
- **종합 판정:** `Ready to merge: Yes`

---

## 1. 강점

- **단일 스캔과 검사 범위 보존:** `tests/docs/CommentPlanGuard.test.ts:24-31, 167-184`에서 실험실 경로를 접두사로 구분하고 `game/assets/scripts/**/*.ts`를 파일당 1회만 읽어 판정한다. 기존 단위 테스트 9건을 유지했으며, 실물 추적 파일도 전체 65개·실험실 14개로 확인되었다.
- **정적 import 전환:** `tests/workflow/TestsFolderRefactor.test.ts:13-15, 153-309`에서 `F172b` RED 유도용 임시 동적 import 래퍼와 수동 타입 선언을 제거하고 `.claude/lib/test-discovery.mjs` 정적 import로 정리했다. 탐색 단위 테스트 9건과 `ready-impl` E2E 3건은 누락 없이 유지되었다.
- **리네임 무결성:** `tests/game/shared/` 8개 파일 모두 Git 유사도 100%(`R100`)로 내용 변경이 없으며 계획의 파일명 대응표와 정확히 일치한다.
- **과거 기록 보존:** `F155b` 계획 문서(21·29행)와 `F180a` 계획 문서(137–143행)에서 링크 대상 경로 9곳만 치환하고 표시 텍스트는 당시 파일명을 유지해 `docs-references.md` §9 예외 규칙을 지켰다.

---

## 2. 이슈

### Critical

이슈 없음.

### Important

이슈 없음.

### Minor

| ID | 위치 | 문제 및 영향 | 처리 |
|---|---|---|---|
| **M1** | `tests/workflow/TestsFolderRefactor.test.ts:407-418` (BASE 기준 삭제 구간), `tests/docs/DocLinks.test.ts:309-314`, `tests/workflow/WfCliCostTrim.test.ts:156-175` | 삭제한 `check-links` 단언 중 `not.toContain('runVitest(["tests/docs/DocLinks.test.ts"])')`는 남은 테스트가 직접 검증하지 않는다. 향후 직접 링크 검사를 유지하면서 Vitest 호출을 재도입해도 기존 검사가 통과할 수 있으나 현재 실행 동작에는 영향이 없다. | **보류** — 코드 변경이 불필요한 저영향 개선 권고. 후속 `F130`(워크플로 테스트 직접 호출) 등 관련 정리 시 `WfCliCostTrim.test.ts`에 Vitest 미호출 검증 보강을 검토한다. |

---

## 3. 실행·검사 증거 및 잔여 위험

- **대상 테스트 단독 비교:**
  - 구현 전(`7d5e870`): 3파일 · 31건 · `2.03s` (`collect 975ms`, `tests 2.00s`, `prepare 443ms`)
  - 구현 후(`7b62502`): 2파일 · 27건 · `1.67s` (`collect 565ms`, `tests 1.41s`, `prepare 313ms`)
- **통합 검사 (`pnpm wf start-verification`):**
  - 구현 전 기준선: `biome 721ms` · `typecheck full 4,254ms` · `vitest` 67파일 / 2,176건 통과 `25,396ms` (합계 `30,371ms`)
  - 구현 후: `biome 714ms` · `typecheck full 4,274ms` · `vitest` 66파일 / 2,172건 통과 `23,651ms` (합계 `28,639ms`)
- **링크·서식 검사:** `node .claude/workflow.mjs check-links` 통과(문서 413개, 리뷰 시점 문서 414개 깨진 링크 0건), `git diff --check` 통과.
- **미검증 항목·잔여 위험:** `game/**` 변경이 없어 인게임 수동 확인 대상은 없다. `M1`은 보류 기록으로 남긴다.
- **롤백 방법:** 게임 코드·에셋 변경이 없는 테스트·문서 전용 변경이므로 문제 발견 시 머지된 스쿼시 커밋 1건을 `git revert`해 원복할 수 있다.

---

## 4. 종합 판정

**병합 가능 여부 (Ready to merge): Yes**

계획의 핵심 요구사항을 모두 충족하며 기능 회귀, 보안 결함, 에셋 참조 손상은 발견되지 않았다. `Minor` 1건(`M1`)은 향후 실행 비용 회귀 방지를 위한 개선 권고로 병합을 차단하지 않는다.
