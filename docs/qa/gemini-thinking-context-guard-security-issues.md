# Antigravity 단계별 생각 레벨 가드 및 컨텍스트 감시 훅 — 보안 점검 결과

- **날짜:** 2026-12-03
- **브랜치:** `feat/gemini-thinking-context-guard`
- **기준 커밋(BASE):** `91308eb1599fc74116d0d896fd1baf0afb4dc5ff`
- **최종 점검 커밋(HEAD):** `08968d13663b204dcbbe8e8f9ba4aa284a8db2bf`
- **도구:** `gstack-cso-launcher.exe --diff --base 91308eb... --offline` (1차 `d94505e` run `1796224431563-c50de1f30e9ecbf1`, 2차 `08968d1` run `1796225177242-9ef0214cafe4dbad`) + 스냅샷 제외 파일 수동 OWASP·STRIDE 정적 감사

---

## 1. 점검 범위 및 스냅샷 제외 고지

`gstack-cso` diff 스냅샷은 정책상 `.agents/hooks.json`, `.agents/hooks/thinking-gate-agy.mjs`, `.agents/hooks/human-gates-agy.mjs`를 에이전트 설정·훅 제외 목록으로 자동 분류했다. 따라서 도구로 캡처된 커밋 diff 이력·테스트·계획 문서(`tests/workflow/helpers/WfSandbox.ts`, `tests/workflow/GeminiThinkingContextGuard.test.ts`, `docs/development/sessions/2026-12-02-gemini-thinking-context-guard-plan.md`) 점검과 별도로, 제외된 `.agents/hooks/**` 3개 파일에 대해 OWASP·STRIDE 기준 수동 정적 감사를 보완 수행했다.

## 2. 발견 사항 및 조치

| # | 심각도 | 위치 | 내용 및 조치 | 상태 |
|---|---|---|---|---|
| S-1 | High | `.agents/hooks/thinking-gate-agy.mjs`, `.agents/hooks.json` | 1차 커밋(`d94505e`)에서 단일 훅 스크립트가 `payload.hookEventName`에만 의존해, `PreToolUse` stdin JSON 파싱 실패 또는 배열 JSON 입력 시 `PreInvocation` 스키마를 출력할 수 있었다. `.agents/hooks.json`에 `--event=PreToolUse` / `--event=PreInvocation` CLI 인자를 명시하고, `Array.isArray(parsed)`를 거부하며, `PreToolUse` 파싱 실패 시 `force_ask`로 fail-closed 응답하도록 수정했다(`08968d1`). | 수정됨 |
| S-2 | Medium | `.agents/hooks/thinking-gate-agy.mjs` (`extractLatestTranscriptTokens`) | `fs.statSync`와 `fs.openSync`를 분리 호출하던 TOCTOU 구간과 단일 `readSync` 부분 읽기 가능성을 `openSync` 후 `fstatSync(fd)`와 반복 `readSync` 루프로 제거했다(`08968d1`). | 수정됨 |
| S-3 | Low | `.agents/hooks/thinking-gate-agy.mjs` (`writeCache`) | 공유 임시 디렉터리(`os.tmpdir()`)에 기본 권한으로 직접 덮어쓰던 캐시 저장을 `mode: 0o700` 디렉터리 생성 + `mode: 0o600` 임시 파일 후 `renameSync` 원자적 치환(실패 시 임시 파일 삭제)으로 강화했다(`08968d1`). | 수정됨 |

## 3. 이상 없음 확인 항목 (OWASP · STRIDE)

- **비밀값 및 PII 비노출:** diff 전체에 API 키·토큰·개인 경로 하드코딩이 없으며, `thinking-gate-agy.mjs`는 트랜스크립트 본문이나 셸 명령줄 인자를 stdout·캐시에 출력하지 않는다.
- **경로 순회 차단:** `conversationId`는 SHA-256 24-hex 고정 파일명으로 해시해 `os.tmpdir()/monster-agy-thinking-guard/` 외부 쓰기를 원천 차단했고, `../../outside-escape` 회귀 테스트로 검증했다.
- **명령 인젝션 및 특수 파일 방어:** `thinking-gate-agy.mjs`는 외부 프로세스나 셸을 전혀 실행하지 않으며, `fstatSync(fd).isFile()`로 FIFO·디바이스·디렉터리 읽기를 차단하고 읽기 크기를 최대 1 MiB로 제한해 메모리 DoS를 방지한다.
- **권한 우회 방지 (`PreToolUse`):** 통과 시 반드시 빈 stdout + 종료 코드 0으로 종료하며 `{"decision":"allow"}`를 사용하지 않는다.

## 4. 최종 판정

**통과** — `08968d1` 기준 미해결 보안 이슈 0건.
