# 코드 리뷰 이슈 기록 — `f183a-wf-test-git-default-and-hotspots`

- **리뷰 대상 브랜치:** `feat/f183a-wf-test-git-default-and-hotspots`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, 1차 `high`)
- **최종 리뷰 커밋:** `8f1dffa` (`BASE=09071ac`)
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
