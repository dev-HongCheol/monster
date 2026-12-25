# gbrain-embedding-001-doc-sync 코드 리뷰 이슈

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **검토 커밋:** `d4bac7e31610da7e2eda9391a03e83fc50672c4e..7e956c4` (`1차 d4bac7e..5acc825`, `2차 5acc825..e0036f1`, `3차 222a555..7e956c4`)
- **제외 항목 및 `.meta` 확인:** `pnpm-lock.yaml`·바이너리·`.meta`·원본 에셋 변경 없음

## 1차 리뷰 (`d4bac7e..5acc825`)

- **종합 판정:** `With fixes` (Critical 0 · Important 1 · Minor 2)

### 강점

- 전체 diff에서 실제 토큰·도메인·계정명·SSH 별칭·내부 포트·서버 절대 경로 노출 0건
- 무료·유료 티어 경계 및 비공개 전환 시 유료 티어 전환 조건 일관성(`ops-gbrain.md` §3.1 · §9.1 · §9.4)
- `docs-references.md` §2·§5·§7·§11 준수(`§5.3` 결번 유지, `정본:` 줄, 정본 → 세션 역참조 없음, 기각된 대안 4건 링크 없이 하단 기록)
- 비공개 서버 운영 가이드 파일명 `02-operations.md` · `03-client-connect.md` 통일

### 이슈

1. **[수정됨] I1. 관리자 권한 차단만 확인하고 쓰기 권한 검증을 통과할 수 있음**
   - **위치:** `docs/development/spec/ops-gbrain.md:159-163`, `docs/development/sessions/2026-12-25-gbrain-embedding-001-doc-sync-plan.md:82,130`
   - **문제:** 정본과 계획 문서 82행에서 관리자(`admin`)와 쓰기(`write`) 차단을 한 항목으로 묶고 관리자 호출(`get_stats`)만 예시로 제시해, 쓰기 권한이 잘못 허용돼도 검증을 통과할 수 있었다.
   - **조치:** `ops-gbrain.md` §9.5와 계획 문서 §4.1 1번에서 관리자(`get_stats`) 차단과 쓰기(운영 데이터를 덮어쓰지 않는 임시 슬러그 `put_page`) 차단을 별도 항목으로 분리하고, 만약 쓰기가 허용되면 토큰을 즉시 폐기하고 임시 페이지를 삭제하는 안전 복구 절차를 명시했다. (Windows 실측에서 `get_stats`·`put_page` 모두 `insufficient_scope` 거부 확인 완료)
2. **[보류] M1. 한국어 검색 실증 결과가 정본에 구체적으로 드러나지 않음**
   - **위치:** `docs/development/spec/ops-gbrain.md:26`
   - **보류 사유:** Minor 개선 권고로 이번 PR 범위에서는 수정하지 않는다(실측 검증은 `search`에서 `임베딩 모델 한국어 검색 품질` 질의가 `docs/development/spec/ops-gbrain`을 최상위로 반환함으로 확인 완료).
3. **[보류] M2. 계획 문서 내 `~합니다`체와 `~한다`체 혼재**
   - **위치:** `docs/development/sessions/2026-12-25-gbrain-embedding-001-doc-sync-plan.md:77,93,116`
   - **보류 사유:** 「쉬운 풀이」 인용구의 문체 제안(Minor)으로 이번 PR에서는 보류한다.

## 2차 재리뷰 (`5acc825..e0036f1`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **종합 판정:** `Yes` (Critical 0 · Important 0 · Minor 0)
- **결과:** I1(관리자 `get_stats` · 쓰기 `put_page` 권한 차단 독립 검증 및 쓰기 성공 시 즉시 토큰 폐기·임시 페이지 삭제 복구 절차) 완전 해소 확인. 신규 이슈·민감 정보 노출·문서 참조 규칙 위반 없음. 1차 M1·M2는 보류 유지.
- **미검증·잔여 위험:** Mac 장비 실기 연결은 별도 진행(비공개 `03-client-connect.md` 체크리스트). Antigravity 현재 열린 세션은 로컬 `stdio` 상태로 남아 있으므로 새 세션(또는 `/mcp` 재연결)에서 원격 `legacy` 전환 확인이 필요하다.
- **되돌리기(롤백):** 원격 서버 토큰은 `gbrain auth revoke monster-win-bearer`로 즉시 폐기 가능하고, 기존 Ollama 컨테이너·볼륨은 중지 상태로 보존 중이며, 공개 문서 변경은 PR 리버트로 되돌릴 수 있다.

## 3차 재리뷰 (`222a555..7e956c4`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **종합 판정:** `Yes` (Critical 0 · Important 0 · Minor 1)
- **결과:** 무료·유료 티어 문구, `/sync-gbrain`, `§9.4` 비공개 레포 전환(Deploy Key) 체크리스트 제거(결번 유지), `F193` 정리, 깨진 `§9.4` 앵커 4건 및 `§3.1` 내부 앵커 정합화 확인. 보안 경계 회귀·신규 민감 정보 노출 없음. `check-links` 통과(447개 문서, 깨진 링크 0건).
- **이슈:**
  1. **[보류] M3. 현재 계획 문서에 리워크 이전 성공 기준과 구현 지시가 남아 있음** (`docs/development/sessions/2026-12-25-gbrain-embedding-001-doc-sync-plan.md:33,71,96-97,101-102,106`) — 리뷰어 기본 보류 권고. 사용자 지시와 정본·백로그 실제 변경은 일치하며, 71행에 리워크 제거 결정이 명시돼 있어 병합 차단 사유가 아니므로 보류한다. 기존 M1·M2도 보류 유지.
