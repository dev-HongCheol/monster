# 코드 리뷰 이슈 기록 — `f183a-wf-test-git-default-and-hotspots`

- **리뷰 대상 브랜치:** `feat/f183a-wf-test-git-default-and-hotspots`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, 1차 `high` · 2차 `medium`)
- **최종 리뷰 커밋:** `0f84972` (`BASE=09071ac`)
- **계획 문서:** [`2026-12-24-f183a-wf-test-git-default-and-hotspots-plan.md`](../development/sessions/2026-12-24-f183a-wf-test-git-default-and-hotspots-plan.md)

---

## 1차 리뷰 (`09071ac..8f1dffa`, 2026-12-24, `gpt-6.3-astra` `high`)

### 1. 검토 범위

- **범위:** `09071acd7a5775546115d1d1806cf4185ca6cd70..8f1dffa8d3750e0355abc56e0be0b1034463e9d0` (변경 파일 16개 전체, 746줄 추가·221줄 삭제)
- **제외 대상:** `pnpm-lock.yaml`, 생성 바이너리·이미지·모델 에셋 변경 없음
- **`.meta` 확인:** 변경 0건, 원본 게임 에셋 변경 없음
- **직접 검증:** TypeScript AST `makeRepo()` 호출부 208곳 전수 대조, 순수 판정 함수 실행(명령 53행·모델/호출 9조합·편집 잠금 66쌍), 임시 폴더 생성 전 예외 7건 실행, `git diff --check` 확인

### 2. 강점

- `tests/workflow/helpers/WfSandbox.ts:288-305`에서 옵션 검사를 `mkdtempSync`보다 앞에 배치해 잘못된 입력 7건에서 임시 폴더 생성 호출 0회를 달성했다.
- 기준 커밋의 `makeRepo()` 208곳을 AST로 대조한 결과, 계획한 기존 10개 파일 60곳과 `WfAgyHookPrPolishA`의 신규 대조군 1곳에 `git: true`가 정확히 반영됐다.
- `tests/workflow/WfGateAndHookPolish.test.ts:305-321`에서 `main` 체크아웃 후 `pr-ready` 상태를 복원하고 상태와 종료 코드를 함께 검증해 브랜치 불일치 조건을 격리했다.
- `WfAgyHookPrPolishA.test.ts`와 `GeminiCoexistenceCore.test.ts`에서 정책 입력 매트릭스(53행·9조합·66쌍)와 실제 프로세스 스모크를 분리해 정확히 보존했다.
- `code-conventions.md`에 파일 크기 경고선과 기각 근거를 반영하고 `next-up.md`(1,486B)에 후속 2슬라이스 순서를 정리했다.

### 3. 이슈 및 조치 결과

#### Critical

- 이슈 없음. 실제 기능 파손, 비밀값 노출, 권한 우회, 에셋 손상은 발견되지 않았다.

#### Important

- **I1 (수정됨):** 일부 보안 경계 테스트가 훅 실행 실패를 정상 거부로 오인함
  - **위치:** `tests/workflow/WfGateAndHookPolish.test.ts:419-428,441-443,483,496-499,514-518,527-531,544-548`
  - **문제 및 영향:** 새 `expectFallback()`이 도입됐으나 기존 추적 `.meta`, 미승인 푸시, 잘못된 문서·에셋 경로, 대소문자 및 링크 거부 테스트 9개 호출 지점에서는 여전히 `stdout`만 검사해 비정상 종료(`status: null`)가 정상 거부로 오인될 수 있었다.
  - **조치:** 9개 호출 지점을 모두 `expectFallback(runAgyHumanGateHook(...), label)`로 전환해 `status === 0`과 빈 stdout을 함께 검증하도록 수정했다.

#### Minor

- **M1 (수정됨):** `WfSandbox.ts:277-283` `makeRepo` JSDoc에 기본값 변경 전 표현("옵션 없이 만든 저장소")이 남아 있음
  - **조치:** 커밋 구조와 빈 변경 집합 설명에 `git: true` 조건을 명시했다.
- **M2 (수정됨):** `WfSandbox.test.ts:94-121`에서 예외와 메시지만 확인하고 `mkdtempSync` 호출 0회 여부는 고정하지 않음
  - **조치:** `vi.spyOn(fs, 'mkdtempSync')`를 추가해 fail-fast 시 임시 폴더 생성 호출이 0회임을 단언하도록 보강했다.
- **M3 (수정됨):** 계획 문서 §7 성능 비교 표에서 기준선(`09071ac`)이 단일 실측값이라는 사실과 비교 한계가 명시되지 않음
  - **조치:** 계획 문서 §7에 기준선이 계획 수립 당시 단일 실측 참고치임을 명시했다.

### 4. 정책 · 설계 의견

- 별도 의견 없음.

### 5. 1차 종합 판정

- **병합 가능 여부 (Ready to merge):** `With fixes` (I1 수정 후 재리뷰 진행)

---

## 2차 재리뷰 (`0f84972`, 2026-12-24, `gpt-6.3-astra` `medium`)

### 1. 검토 범위

- **전체 범위:** `09071acd7a5775546115d1d1806cf4185ca6cd70..0f84972df3e4947c005d9b803a2be637329aa6cf` (변경 파일 17개 전체, 847줄 추가·249줄 삭제)
- **집중 재검토:** `8f1dffa..0f84972` 수정분 5개 파일
- **제외 대상 및 `.meta`:** `pnpm-lock.yaml`·바이너리·에셋·`.meta` 변경 0건
- **직접 검증:** `git diff --check` 통과, 잘못된 옵션 7건 직접 실행 시 `mkdtempSync` 호출 0회 확인

### 2. 1차 지적 해소 확인

| 1차 지적 | 재검토 결과 | 확인 근거 |
|---|---|---|
| I1 | 수정 확인 | `WfGateAndHookPolish.test.ts:55-58,419-555` — 잔여 9곳 모두 `expectFallback`으로 전환해 종료 코드 0과 빈 stdout을 함께 검증 |
| M1 | 수정 확인 | `WfSandbox.ts:277-286` — 커밋 구조와 빈 변경 집합 설명에 `git: true` 조건 명시 |
| M2 | 수정 확인 | `WfSandbox.test.ts:117-130` — 임시 폴더 생성 호출 0회 단언 및 `finally`에서 spy 복원 |
| M3 | 수정 확인 | 계획 문서 §7 — 기준선 단일 실측과 구현 후 3회 중앙값의 비교 한계 명시 |

### 3. 신규 이슈 및 판정

- **Critical / Important / Minor:** 신규 이슈 없음.
- **병합 가능 여부 (Ready to merge):** `Yes` — 1차 지적 4건이 모두 반영됐으며 병합을 막을 추가 결함 없음.
- **미검증·잔여 위험·롤백:** 읽기 전용 리뷰 환경에서는 전체 Vitest를 실행하지 않았으므로 직후 `pnpm wf pass review` 통합 검사에서 최신 커밋 전체(66개 파일)를 실행 검증한다. 성능 절감폭은 기준선 단일 실측과 구현 후 3회 중앙값의 비교 참고치다. 되돌리기가 필요하면 본 PR의 스쿼시 커밋을 `git revert`로 단일 복원할 수 있다.
