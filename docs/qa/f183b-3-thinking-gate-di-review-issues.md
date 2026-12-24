# F183b-3 독립 코드 리뷰 이슈 (`f183b-3-thinking-gate-di`)

- **리뷰어:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=high`)
- **1차 리뷰 커밋:** `0d2e8f45026100b1b1eeb0751b5a9783537b4f45..f3d310484d3f7407fcb477467ebe5e7e4e9f21a4`
- **최신 리뷰 커밋:** `e00c669`
- **판정 (1차):** `With fixes` · **판정 (2차):** `With fixes` · **판정 (3차):** **`Yes`** (모든 지적 해소 완료)

## 1차 리뷰 이슈 (2026-12-24)

### Critical

- **C1 (수정됨 — 재리뷰 대기):** `PreToolUse` 부분 출력 실패 후 JSON 응답 손상
  - 위치: `.agents/hooks/thinking-gate-agy.mjs` `main()`
  - 원인: `PreToolUse`의 `writeAllStdout()`이 평가용 `try/catch` 내부에 있어, 첫 일부 바이트 출력 후 `EAGAIN` 등 쓰기 오류가 나면 `catch`가 두 번째 `force_ask` JSON을 이어서 출력해 stdout JSON이 손상됨.
  - 수정: `PreToolUse`도 평가(`pendingToolDecision`)와 출력(`writeAllStdout`)을 분리해 `executeHookInvocation()`의 `try/catch` 바깥에서 1회만 출력하도록 변경하고, 부분 기록 후 `EAGAIN` 예외 시 두 번째 JSON 미출력 회귀 테스트를 추가.

### Important

- **I1 (수정됨 — 재리뷰 대기):** 표준 입력 스트림 오류(`error`) 미처리
  - 위치: `.agents/hooks/thinking-gate-agy.mjs` `readStdin()`
  - 원인: `data`·`end`만 구독하고 `error` 이벤트를 `reject`에 연결하지 않아 스트림 오류 시 `Unhandled 'error' event`로 종료 코드 `1`·빈 stdout 종료.
  - 수정: `readStdin(stream = process.stdin)`에 `stream.on('error', reject)`를 추가하고, `PreToolUse`(`force_ask`)·`PreInvocation`(`terminate`) 오류 종료 및 정상 종료 회귀 테스트를 추가.
- **I2 (수정됨 — 재리뷰 대기):** `WfSandbox.ts` 검증 완료 `transcriptPath` 미사용
  - 위치: `tests/workflow/helpers/WfSandbox.ts` `prepareAgyThinkingGateInvocation()`
  - 원인: `assertPathWithinSandbox(sandbox, opts.transcriptPath)` 반환 절대 경로를 버리고 원본 상대 경로를 페이로드에 전달해 자식의 `execCwd` 기준으로 재해석될 수 있음.
  - 수정: 반환된 `safeTranscriptPath`를 페이로드에 주입하고, 상대 경로와 다른 `execCwd` 조합 회귀 테스트를 추가.
- **I3 (수정됨 — 재리뷰 대기):** 배타 생성 충돌 테스트가 실제 `openSync('wx', 0o600)` 계약을 검증하지 않음
  - 위치: `tests/workflow/AgyHookUxPolish.test.ts` `§5-6`
  - 원인: 충돌 시나리오에서 무조건 `EEXIST`를 던지는 모킹을 써서 `'wx'`→`'w'` 퇴행을 잡지 못하고, 쓰기 실패 시 `closeSync`→`unlinkSync` 순서와 대상 경로를 검증하지 않음.
  - 수정: 충돌 시나리오에서 결정적 난수와 실제 `openSync`를 사용하고, 쓰기 실패 시 `['close', 'unlink']` 순서와 삭제 대상 경로를 함께 단언.
- **I4 (수정됨 — 재리뷰 대기):** 실행 모드 가드 누락 분기 및 이벤트별 차단 단언 보강
  - 위치: `tests/workflow/AgyHookUxPolish.test.ts` `§5-7`
  - 원인: 2단 실경로 불일치·3단 폴백 불일치·`ENOTDIR` 조합이 누락됐고, `PreToolUse`/`PreInvocation` 차단 결과를 합산 횟수로만 검증함.
  - 수정: 표 기반 단위 테스트로 실경로 비교·오류 조합을 추가하고, 각 이벤트 호출 직후 해당 처리기와 반대 처리기 호출 횟수를 개별 단언.

### Minor

- **M1 (수정됨 — 재리뷰 대기):** `;;` 질문 턴 차단 우선순위 단언 구체화
  - 위치: `tests/workflow/AgyHookUxPolish.test.ts` `§5-1`
  - 수정: `decision === 'deny'`에 더해 차단 사유가 `;;` 질문 턴 안내를 포함하는지 함께 단언.
- **M2 (수정됨 — 재리뷰 대기):** 계획 문서 머리말 상태와 구현 후 §7 기록 불일치 정리
  - 위치: `docs/development/sessions/2026-12-24-f183b-3-thinking-gate-di-plan.md`
  - 수정: 머리말 상태를 현재 진행 상태(`검증 중 — 1차 GPT 코드 리뷰 수정 반영`)로 갱신.

## 1차 리뷰 강점 · 확인 범위

- 강점: 평가/커밋 분리 및 차단 시 조회 생략, 배타적 임시 파일 소유권 관리, 알려진 타 훅 최우선 양보, `PR승인` 2차 호출 거짓 초록 해소, `AgyHookUxPolish.test.ts` 중앙값 `3.53s → 1.91s` 단축.
- `.meta` 확인: 변경 없음. 제외 대상(`pnpm-lock.yaml`, 바이너리·이미지·모델 에셋) 변경 없음.

## 2차 재리뷰 (`f3d3104..6bacbf3`, 2026-12-24)

- **리뷰어:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=medium`)
- **해소 확인:** C1 · I1 · I3 · I4 · M1 · M2 해소, I2 구현 해소.
- **I2-R1 (수정됨 — 3차 확인 완료):** Windows에서 `process.cwd()`(`F:\`)와 `os.tmpdir()`(`C:\`)의 드라이브가 달라 `path.relative()`가 절대 경로를 반환해 상대 경로 회귀 테스트가 결함을 탐지하지 못함.
  - 수정: `prepareAgyThinkingGateInvocation`을 `export`하고, 동일 드라이브 샌드박스 내 `parent-cwd`로 `process.chdir`해 실제 상대 경로(`!path.isAbsolute`)와 두 기준 경로(`parent-cwd` vs `nested/sub-cwd`)의 불일치를 단언한 뒤 `prepared.input`의 `transcriptPath`가 `fs.realpathSync.native(txAbs)`임을 프로세스 기동 없이 검증(`try/finally`로 `cwd` 복구).
- **M3 (수정됨 — 3차 확인 완료):** §5-6에 실프로세스 호출 1회가 추가돼 §5 기동이 7회→8회로 늘었음.
  - 수정: I2-R1을 `prepareAgyThinkingGateInvocation` 단위 검증으로 전환해 §5 프로세스 기동 횟수를 계획대로 **7회(파일 전체 14회, -82.1%)**로 복원.

## 3차 재리뷰 (`6bacbf3..e00c669`, 2026-12-24)

- **리뷰어:** `gpt` (`codex exec`, `-m gpt-6.3-astra -c model_reasoning_effort=medium`)
- **해소 확인:** `I2-R1` · `M3` 모두 완전 해소. 신규 Critical / Important / Minor 이슈 없음.
- **종합 판정:** `Ready to merge: Yes` — 동일 드라이브 상대 경로 불일치 전제조건과 직렬화된 `transcriptPath` 절대 경로를 직접 단언하며, §5 프로세스 기동 7회(파일 전체 14회)를 확인.
