# gbrain 원격 서버 문서화 독립 코드 리뷰 이슈

- **브랜치:** `feat/gbrain-remote-server-docs`
- **리뷰어:** `gpt` (`gpt-6.3-astra`, `model_reasoning_effort=medium`)
- **리뷰 커밋 (1차):** `f0616878930b4f0623bfdc3e51da667079c19016..26d7a4208c82c618f6bf540a46f460ddb009a220`
- **계획 문서:** [`2026-12-25-gbrain-remote-server-docs-plan.md`](../development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md)

---

## 1차 리뷰 (2026-12-25, `f061687..26d7a42`)

### 검토 범위
- 변경 파일 5개: `docs/development/spec/ops-gbrain.md`, `docs/development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md`, `docs/development/sessions/2026-12-25-gbrain-remote-server-setup.md`, `docs/development/next-up.md`, `docs/development/backlog-implement.md`
- `.meta` 및 바이너리·잠금 파일 변경 없음.

### 강점
- `ops-gbrain.md` 기존 로컬 절차와 절 번호를 유지한 채 원격 서버 구성과 루프백 바인딩 이유를 명확히 정리했다.
- `2026-12-25-gbrain-remote-server-setup.md`에 최초 색인·성능 실측·외부 검증 결과와 미완료 Linger 조치를 구분해 기록했다.
- `next-up.md`와 `backlog-implement.md`가 단일 위치 원칙과 대기열 용량 상한(1,619B, 5행)을 충족했다.
- 개인 인프라 식별자를 일반화했고 비밀값 노출이 발견되지 않았다.

### Critical
- 이슈 없음.

### Important
1. **[수정됨] I-1. 외부 허용 경로에 OAuth 토큰 발급 경로 누락**
   - **위치:** `docs/development/spec/ops-gbrain.md` §9.2 (`docs/development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md` §4.1 포함)
   - **문제:** 외부 허용 경로를 `/health`, `/.well-known/oauth-authorization-server`, `/mcp` 셋으로만 한정하면 OAuth 메타데이터 조회 뒤 실제 토큰 발급 요청이 프록시에서 막힐 수 있다.
   - **조치:** `ops-gbrain.md` §9.2와 계획 문서 §4.1에 메타데이터가 안내하는 OAuth 인증·토큰 발급 엔드포인트를 외부 허용 경로로 명시하고, `2026-12-25-gbrain-remote-server-setup.md` §3.3에 실제 토큰 발급·`/mcp` 종단 호출은 미검증(후속 `F192` 범위)임을 구분해 기록했다.

2. **[수정됨] I-2. OAuth 자격 증명 보관 정책과 계획 문서 간 충돌**
   - **위치:** `docs/development/spec/ops-gbrain.md` §9.2
   - **문제:** 발급 정보를 서버 `~/.gbrain/oauth-clients.txt`에만 보관하도록 적어 `F192`의 로컬 클라이언트 설정과 충돌했다.
   - **조치:** `ops-gbrain.md` §9.2에서 서버 발급 원본(`~/.gbrain/oauth-clients.txt`, 권한 `600`)과 장비별 로컬 클라이언트 설정(또는 OS 자격 증명 저장소)의 보관 범위를 구분하고 양쪽 모두 저장소 커밋 금지 대상임을 명시했다.

### Minor
1. **[수정됨] M-1. 정본 §9.1에서 Docker Compose 구성 파일 위치 누락**
   - **위치:** `docs/development/spec/ops-gbrain.md` §9.1
   - **조치:** 계획 문서 §4.1에 포함돼 있던 `~/work/gbrain-stack/docker-compose.yml` 경로를 `ops-gbrain.md` §9.1 도입 문장에 추가했다.

2. **[보류] M-2. `backlog-implement.md` `F194`의 `ops-gbrain.md` 참조가 일반 텍스트**
   - **위치:** `docs/development/backlog-implement.md` `F194`
   - **보류 사유:** 바로 위 `F193` 행에 동일 정본 링크가 있고 `F194`는 장기 운영 모니터링 항목이라 동작·정합성에 영향이 없는 저영향 스타일 제안이다(`verification.md` Minor 보류 기준 적용).

### 1차 종합 판정
- `With fixes` (Important 2건 및 계획 누락 Minor 1건 수정 완료, 재리뷰 진행)
