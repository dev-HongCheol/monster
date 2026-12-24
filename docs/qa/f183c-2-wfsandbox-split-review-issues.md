# F183c-2 독립 코드 리뷰 기록

- **브랜치:** `feat/f183c-2-wfsandbox-split`
- **리뷰어:** GPT (`codex exec`, `gpt-6.3-astra`, `high`)
- **BASE:** `7a0f2bdb3dbbf8448906f14bed7fedccb26b6c8c`
- **최신 HEAD:** `e562eb96ffc4f67f9e7aa3a470f83639410e914d` (1차 리뷰 `Yes` 확정)
- **계획:** [`2026-12-24-f183c-2-wfsandbox-split-plan.md`](../development/sessions/2026-12-24-f183c-2-wfsandbox-split-plan.md)

## 1차 리뷰 (`7a0f2bd..e562eb9`)

- **검토 범위:** 변경 파일 9개(+1,924 / -1,409), `.meta` 및 원본 에셋 변경 없음, `pnpm-lock.yaml`·생성 에셋 변경 없음.
- **검증 근거:**
  - 독립 리뷰어 확인: `tsc` 타입 검사, 변경 TS 파일 7개 Biome 검사, `git diff --check` 통과.
  - 구현 세션 확인: `pnpm wf start-verification` 통과(`biome` 614ms · `typecheck` `full` 3,406ms · `vitest` 파일 65개 · 2,203 통과 · 0 실패 · 18,101ms) 및 `WfSandbox.test.ts` 일시 변이 검증(`I5` 회귀 3건 실패 · `TOCTOU` 재검증 제거 1건 실패 → 원복 후 GREEN 26/26).
- **판정:** **`Ready to merge: Yes`** (Critical 0 · Important 0 · Minor 3 보류).
- **강점:**
  - `tests/workflow/helpers/WfSandbox.ts:10-49`: 런타임 20개와 타입 12개만 명시적으로 재노출하고 `export *` 및 내부 전용 헬퍼 유출을 차단함. 기존 17개 테스트 파일 import 경로 호환 유지.
  - 분할된 4개 모듈의 허용 목록·경로 검증·환경변수 격리·예외 메시지에 의도하지 않은 변경이 없고, `WfSandboxCore.ts`에서 `sandboxes` 배열을 단일 소유로 유지함.
  - `tests/workflow/WfSandbox.test.ts:288-331,346-382`: 논리 경로·실경로 불일치 3중 전제 단언과 `prepareAgyGateInvocation`·`prepareAgyThinkingGateInvocation` 직접 호출, 생성 직후 외부 링크 교체(TOCTOU) 차단 검증을 구현함.
  - 5개 파일 모두 목표 크기(600줄 / 26,000 B 이하) 달성(`WfSandboxCore.ts` 542줄/23,556 B, `WfCliRunner.ts` 227줄/9,595 B, `WfAgyHooks.ts` 498줄/19,414 B, `WfAgyLinkedHook.ts` 163줄/6,720 B, `WfSandbox.ts` 50줄/1,458 B).

### 이슈 및 조치

- **Critical:** 없음.
- **Important:** 없음.
- **M1 (Minor, 보류):** `tests/workflow/WfSandbox.test.ts:391-400` — 계획 문서 151행과 달리 `tmpDir`·`env.HOME`의 실제 디렉터리 생성 여부 단언이 없고 `cwd`만 존재 여부를 확인함.
  - **사유:** 기존 `runAgyThinkingGateHook` 실행 테스트에서 실제 생성·사용이 검증되고 있으며, 이번 슬라이스의 핵심 목표(`M3` `prepareAgyGateInvocation` 실경로 재검증)와 무관한 저영향 테스트 보강 제안이므로 보류(후속 `F183c-4` 등 테스트 정리 시 함께 보강 가능).
- **M2 (Minor, 보류):** `tests/workflow/WfSandbox.test.ts:270-280,297-300` — `withLogicalSandbox`에서 `realBase` 생성 후 하위 디렉터리·링크 준비가 `try` 블록 밖에 있어 준비 실패 시 임시 폴더가 남을 수 있음.
  - **사유:** 정상 테스트 환경에서 실패 가능성이 낮고 오작동 위험이 없는 저영향 개선 제안이므로 보류.
- **M3 (Minor, 보류):** `tests/workflow/WfSandbox.test.ts:1-10` — 파일 상단 머리말이 기존 두 가지 검증 목적만 설명하고 이번에 추가된 공개 API 계약 및 논리 링크·TOCTOU 회귀 검증을 반영하지 않음.
  - **사유:** 문서 가독성 제안이므로 이번 PR에서 수정하지 않고 보류(다음 `WfSandbox.test.ts` 수정 시 함께 갱신 가능).

## 정책 · 설계 의견

별도 의견 없음. 계획에서 명시적으로 제외한 기존 미강화 경로는 이번 분할 결함에서 제외함.
