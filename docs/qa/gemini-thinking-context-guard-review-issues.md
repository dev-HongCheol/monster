# Antigravity 단계별 생각 레벨 가드 및 컨텍스트 감시 훅 — 코드 리뷰 결과

- **날짜:** 2026-12-03
- **브랜치:** `feat/gemini-thinking-context-guard`
- **기준 커밋(BASE):** `91308eb1599fc74116d0d896fd1baf0afb4dc5ff`
- **최종 리뷰 커밋(HEAD):** `08968d13663b204dcbbe8e8f9ba4aa284a8db2bf`
- **리뷰어:** Gemini 독립 서브에이전트 (`research`, `high` 생각 레벨)

---

## 1차 리뷰 (`91308eb..d94505e`)

| # | 심각도 | 위치 | 근거 및 영향 | 상태 |
|---|---|---|---|---|
| R-1 | High | `.agents/hooks/thinking-gate-agy.mjs` L680-699, `.agents/hooks.json` | `PreToolUse` stdin 파싱 실패·배열 JSON·`hookEventName` 누락 시 `PreInvocation` 스키마를 출력하는 계약 불일치. `--event=PreToolUse` / `--event=PreInvocation` CLI 인자 고정, `Array.isArray` 거부, `PreToolUse` 파싱 실패 시 `force_ask` 반환으로 수정(`08968d1`). | 수정됨 |
| R-2 | High | `.agents/hooks/thinking-gate-agy.mjs` L526 | `PreToolUse` 페이로드의 `modelName` 전달 여부 확인 필요. Phase 0 실증 기록(`05-hook-rules-check.md` §2.2)에서 `PreToolUse` 공통 필드에 `modelName`이 포함됨을 확인했고, 수동 확인 목록 #1에서 실전 재확인한다. | 확인됨 |
| R-3 | Medium | `.agents/hooks/thinking-gate-agy.mjs` (`evaluateTransitionGuard`) | 복수 전이 명령 체이닝 시 첫 차단 항목만 반환해 2회 차단이 발생할 수 있음. `EFFORT_RANK` 기준 가장 높은 최소 레벨 차단 항목을 선택하도록 수정(`08968d1`). | 수정됨 |
| R-4 | Medium | `.agents/hooks/thinking-gate-agy.mjs` (`handlePreInvocation`) | `35%`에서 `/compact`로 `25~34%`로 줄었을 때 `contextBand` 캐시가 내려가지 않아 재상승 경보가 누락될 수 있음. `band < cached.contextBand` 하향 동기화로 수정(`08968d1`). | 수정됨 |
| R-5 | Medium | `.agents/hooks/thinking-gate-agy.mjs` (`handlePreInvocation`) | `done`/상태 파일 부재(`unrestricted`) 진입 시 직전 `phase`/`effort` 캐시가 남아 재진입 배너가 생략됨. `unrestricted` 시 두 필드를 `null`로 초기화하도록 수정(`08968d1`). | 수정됨 |
| R-6 | Medium | `.agents/hooks/thinking-gate-agy.mjs` (`isDirectExecution`) | `-e`/`-p` 가드 누락 및 Windows 경로 비교 불일치. `human-gates-agy.mjs`와 동일한 구현으로 통일(`08968d1`). | 수정됨 |
| R-7 | Medium | `.agents/hooks/thinking-gate-agy.mjs` (`readTailChunk`·`extractLatestTranscriptTokens`) | `stat`↔`open` TOCTOU, 단일 `readSync` 부분 읽기, 개행 직후 `lines[0]` 불필요 폐기. `openSync`+`fstatSync`·반복 `readSync`·1바이트 앞 `\n` 확인으로 수정(`08968d1`). | 수정됨 |
| R-8 | Medium | `tests/workflow/GeminiThinkingContextGuard.test.ts`, `WfSandbox.ts` | 상태 파일 없음·모델 변경 재출력·`rawStdin`·`execCwd`·복수 체이닝·부분 압축·Claude 200K·UTF-8 경계 등 테스트 공백. 회귀 테스트 10종 추가(`08968d1`). | 수정됨 |
| R-9 | Low | `.agents/hooks/thinking-gate-agy.mjs` (`parseModelEffort`) | `max` 접미사 오탐 및 향후 날짜/태그 접미사 확장성. 현재 `agy models` 실측 20종과 로드맵 표 기준에 부합하므로 유지하고, 향후 모델 카탈로그 확장 시 재점검한다. | 기록됨 |
| R-10 | Low | `.agents/hooks/thinking-gate-agy.mjs` (`writeCache`) | 공유 임시 폴더 권한 및 비원자적 쓰기. `mode: 0o700` + `mode: 0o600` 임시 파일 `renameSync`로 수정(`08968d1`). | 수정됨 |
| R-11 | Low | `tests/workflow/helpers/WfSandbox.ts` | Windows 대소문자 혼합 `TMP`/`TEMP`/`TMPDIR` 키 덮어쓰기 불일치. `envWithIsolatedTmp`로 기존 키 제거 후 통일(`08968d1`). | 수정됨 |
| R-12 | Low | `.agents/hooks/human-gates-agy.mjs`, `thinking-gate-agy.mjs` | 상단 파이프라인 주석·`systemTexts` 주석 정합성 및 사람 게이트 재승인 안내 보강(`08968d1`). | 수정됨 |

---

## 2차 재리뷰 (`d94505e..08968d1`)

- **판정:** **통과 (LGTM — 신규 Critical / High / Medium 결함 없음)**
- **확인 범위:** R-1~R-8, R-10~R-12 수정 사항 전체와 보강된 회귀 테스트 10종, `// @ts-check` 타입 안전성, 비밀값 비노출 및 `.agents/hooks.json` 등록 정합성 확인 완료.
- **비차단 메모:** `parseModelEffort`의 향후 모델 태그 확장성(R-9)과 깨진 `PreInvocation` stdin 테스트의 레포 상태 의존(현재 계약 단언에는 무영향)은 후속 변경 시 참고한다.
