# gbrain 원격 서버 문서화 독립 코드 리뷰 이슈

- **브랜치:** `feat/gbrain-remote-server-docs`
- **리뷰어:** `gpt` (`gpt-6.3-astra`, `model_reasoning_effort=medium`)
- **최신 리뷰 커밋:** `f0616878930b4f0623bfdc3e51da667079c19016..33da1d0370d193763c5923fcf27db1b906bd6e45` (7차)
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
   - **위치:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계) §9.2(인증과 외부 노출 경계) ([`2026-12-25-gbrain-remote-server-docs-plan.md`](../development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md#41-정본-갱신--docsdevelopmentspecops-gbrainmd) §4.1(정본 갱신) 포함)
   - **문제:** 외부 허용 경로를 `/health`, `/.well-known/oauth-authorization-server`, `/mcp` 셋으로만 한정하면 OAuth 메타데이터 조회 뒤 실제 토큰 발급 요청이 프록시에서 막힐 수 있다.
   - **조치:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계) §9.2(인증과 외부 노출 경계)와 계획 문서 [§4.1(정본 갱신)](../development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md#41-정본-갱신--docsdevelopmentspecops-gbrainmd)에 메타데이터가 안내하는 OAuth 인증·토큰 발급 엔드포인트를 외부 허용 경로로 명시하고, [`2026-12-25-gbrain-remote-server-setup.md`](../development/sessions/2026-12-25-gbrain-remote-server-setup.md#33-외부-https-및-동기화-검증) §3.3(외부 HTTPS 및 동기화 검증)에 실제 토큰 발급·`/mcp` 종단 호출은 미검증(후속 `F192` 범위)임을 구분해 기록했다.

2. **[수정됨] I-2. OAuth 자격 증명 보관 정책과 계획 문서 간 충돌**
   - **위치:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계) §9.2(인증과 외부 노출 경계)
   - **문제:** 발급 정보를 서버 권한 제한 파일에만 보관하도록 적어 `F192`의 로컬 클라이언트 설정과 충돌했다.
   - **조치:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계) §9.2(인증과 외부 노출 경계)에서 서버 발급 원본(권한 `600` 제한 파일)과 장비별 로컬 클라이언트 설정(또는 OS 자격 증명 저장소)의 보관 범위를 구분하고 양쪽 모두 저장소 커밋 금지 대상임을 명시했다.

### Minor
1. **[수정됨] M-1. 정본 [§9.1(구성 원칙)](../development/spec/ops-gbrain.md#91-구성-원칙)에서 Docker Compose 구성 파일 위치 누락**
   - **위치:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#91-구성-원칙) §9.1(구성 원칙)
   - **조치:** 1차에서 구성 파일 경로를 추가했으며, 이후 캡슐화 리워크로 비공개 서버 운영 가이드 참조로 위임했다.

2. **[수정됨] M-2. `backlog-implement.md` `F194`의 `ops-gbrain.md` 참조가 일반 텍스트**
   - **위치:** `docs/development/backlog-implement.md` `F194`
   - **조치:** 1차·2차·6차에서는 저영향 스타일 제안으로 보류 유지(`verification.md` Minor 보류 기준 적용)했으나, 마무리 리워크에서 `F194`의 정본 참조를 앵커 링크 + `§번호(항목명)` 병기로 교체해 해소했다.

### 1차 종합 판정
- `With fixes` (Important 2건 및 계획 누락 Minor 1건 수정 완료, 재리뷰 진행)

---

## 2차 재리뷰 (2026-12-25, `564fce1`)

### 검토 결과
- `I-1` (OAuth 외부 허용 경로 및 미검증 범위 구분): **해결**
- `M-1` (Docker Compose 구성 파일 경로): **해결**
- `M-2` (`F194` 정본 텍스트 링크화): **보류 유지 적절**
- 신규 Critical · Minor 이슈 없음.

### Important
1. **[수정됨] I-2 재발견. 정본 [§9(원격 HTTP MCP 서버 운영)](../development/spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) 도입부와 [§9.2(인증과 외부 노출 경계)](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계)의 자격 증명 보관 정책 충돌**
   - **위치:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) §9 도입부(원격 HTTP MCP 서버 운영, `:389`) · [§9.2(인증과 외부 노출 경계)](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계)(`:414`)
   - **문제:** [§9(원격 HTTP MCP 서버 운영)](../development/spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) 도입부가 OAuth 자격 증명을 비공개 로컬 서버 운영 가이드와 서버 권한 제한 파일에서만 관리한다고 서술해, [§9.2(인증과 외부 노출 경계)](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계)에서 허용한 장비별 로컬 클라이언트 설정(또는 OS 자격 증명 저장소)과 충돌하고 비공개 운영 가이드에 자격 증명을 보관해도 되는 것처럼 오독할 여지가 있었다.
   - **조치:** [§9(원격 HTTP MCP 서버 운영)](../development/spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) 도입부에서 운영 식별자(비공개 로컬 서버 운영 가이드)와 OAuth 자격 증명·액세스 토큰(공개 저장소 보관 금지, 상세 보관 기준은 [§9.2(인증과 외부 노출 경계)](../development/spec/ops-gbrain.md#92-인증과-외부-노출-경계)로 일원화)을 분리해 모순을 해소했다.

### 2차 종합 판정
- `With fixes` ([`ops-gbrain.md`](../development/spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) §9 도입부(원격 HTTP MCP 서버 운영) 수정 완료, 3차 재리뷰 진행)

---

## 3차 재리뷰 (2026-12-25, `b9de2d7`)

### 검토 범위
- 전체 변경: `f0616878930b4f0623bfdc3e51da667079c19016..b9de2d78b0aa27a6e6d77de5d6abb70bf33ed43e` (6개 파일)
- 수정 커밋: `564fce13d1e4f7181af1fa54c389bba25bb2cc81..b9de2d78b0aa27a6e6d77de5d6abb70bf33ed43e` (2개 파일)

### 검토 결과
- Critical: 이슈 없음.
- Important: 이슈 없음 (`I-2 재발견` 해결 확인, 기존 `I-1` 유지 확인).
- Minor: 신규 이슈 없음 (`M-1` 해결, `M-2` 보류 유지 적절).
- 보안·백로그·링크·문서 규칙 확인: 비밀값·개인 인프라 식별자 노출 없음, `next-up.md` 5행·1,619바이트 상한 충족 및 단일 위치 원칙 준수, `check-links`·`check-docs`·`git diff --check` 통과.

### 3차 종합 판정
- **병합 가능 여부 (Ready to merge): Yes**

---

## 4차 재리뷰 — 캡슐화 리워크 (2026-12-25, `81a3de7`)

### 검토 범위
- 전체 변경: `f0616878930b4f0623bfdc3e51da667079c19016..81a3de7129caa73220ba6be4cc438fdb2eec99a3` (6개 파일)
- 리워크 커밋: `bd45590..81a3de7129caa73220ba6be4cc438fdb2eec99a3` (4개 파일)

### Critical
- 이슈 없음.

### Important
1. **[수정됨] I-1. 이전 리뷰 기록 내 서버 파일 경로 잔존**
   - **위치:** `docs/qa/gbrain-remote-server-docs-review-issues.md` 1차 `I-2` · `M-1`
   - **조치:** 기존 리뷰 이력과 수정 상태를 유지하면서 실제 서버 파일 경로 두 곳을 일반화 표현(서버 권한 제한 파일, 비공개 서버 운영 가이드 참조)으로 교체했다.
2. **[수정됨] I-2. 정본과 구축 세션에 호스트 CPU 아키텍처 잔존**
   - **위치:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#91-구성-원칙) §9.1(구성 원칙) · [§9.3(자동 색인 동기화와 호스트 운영 주의)](../development/spec/ops-gbrain.md#93-자동-색인-동기화와-호스트-운영-주의), [`2026-12-25-gbrain-remote-server-setup.md`](../development/sessions/2026-12-25-gbrain-remote-server-setup.md#21-컨테이너와-호스트-분리) §2.1(컨테이너와 호스트 분리)
   - **조치:** CPU 아키텍처 표기를 `저전력 호스트` · `저전력 호스트 CPU`로 일반화하고 성능상 이유는 유지했다.

### Minor
1. **[수정됨] M-1. 실행 명령·옵션 일반화 수준 불일치**
   - **위치:** `docs/development/backlog-implement.md` `F193`, [`ops-gbrain.md`](../development/spec/ops-gbrain.md#93-자동-색인-동기화와-호스트-운영-주의) §9.3(자동 색인 동기화와 호스트 운영 주의)
   - **조치:** 원격 변경 조회 명령과 코드 동기화 옵션을 각각 `익명 HTTPS 변경 조회`, `코드 전체 동기화`로 통일했다.

### 정책 · 설계 의견 (기록 전용)
- 리워크 이전 커밋(`bd45590` 등)이 원격 피처 브랜치에 이미 푸시돼 있어, `main`에는 스쿼시 머지로 최종본만 남더라도 기존 피처 브랜치 이력에는 이전 커밋이 남는다. 공개 이력까지 정리할지 여부는 사용자 판단에 넘긴다.

### 4차 종합 판정
- `With fixes` (지적 3건 수정 완료, 5차 재리뷰 진행)

---

## 5차 재리뷰 (2026-12-25, `2c52f90`)

### 검토 결과
- Critical: 이슈 없음.
- Important 1건 **[수정됨] I-1:** 4차 `I-2` 조치 설명에 남아 있던 CPU 아키텍처 원문 표기를 제거했다(`docs/qa/gbrain-remote-server-docs-review-issues.md`).
- Minor 1건 **[수정됨] M-1:** 4차 `M-1` 조치 설명의 변경 전 명령·옵션 표기와 계획 문서 [§4.1(정본 갱신)](../development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md#41-정본-갱신--docsdevelopmentspecops-gbrainmd)의 코드 동기화 옵션 표기를 개념 표현(`익명 HTTPS 변경 조회`, `코드 전체 동기화`)으로 통일했다.
- 기존 1차 `M-2` 보류 유지 적절.

### 5차 종합 판정
- `With fixes` (조치 기록·계획 문서 표기 정리 완료, 6차 재리뷰 진행)

---

## 6차 재리뷰 (2026-12-25, `47ecede`)

### 검토 범위
- 전체 변경: `f0616878930b4f0623bfdc3e51da667079c19016..47ecedee20ebd9c59cfcfdad0b12bb22b0434f32` (6개 파일)
- 수정 커밋: `2c52f9050807a8a7bf0f485585ba7a9480d01314..47ecedee20ebd9c59cfcfdad0b12bb22b0434f32` (2개 파일)

### 검토 결과
- Critical: 이슈 없음.
- Important: 이슈 없음 (5차 `I-1` 해결 확인, 기존 보안·OAuth 수정 유지 확인).
- Minor 1건 **[보류] M-1:** [`ops-gbrain.md`](../development/spec/ops-gbrain.md#33-브레인은-pglite-로컬--다만-모델을-나중에-바꾸기-어렵다) §3.3(브레인은 PGLite 로컬)의 「이 문서 범위 밖」 표현이 신규 [§9(원격 HTTP MCP 서버 운영)](../development/spec/ops-gbrain.md#9-원격-http-mcp-서버-운영)와 맞지 않으나, 실제 운영 동작에 영향이 없는 저영향 참조 개선이라 보류한다(`F192` 로컬 절차 정리 시 함께 정비).
- 기존 1차 `M-2` 보류 유지 적절.
- 보안·백로그·링크·문서 규칙 확인: 비밀값·개인 식별자·내부 포트·서버 경로 노출 없음, `next-up.md` 5행·1,619바이트 상한 충족 및 단일 위치 원칙 준수, `check-links`·`check-docs`·`git diff --check` 통과.

### 정책 · 설계 의견 (기록 전용)
- 4차 리뷰의 피처 브랜치 과거 공개 커밋 이력 정리 여부는 기존과 같이 사용자 판단 사항으로 유지한다(최종 파일에서는 노출 해소 완료).

### 6차 종합 판정
- **병합 가능 여부 (Ready to merge): Yes**

---

## 7차 재리뷰 — 마무리 리워크 (2026-12-25, `33da1d0`)

### 검토 범위
- 전체 변경: `f0616878930b4f0623bfdc3e51da667079c19016..33da1d0370d193763c5923fcf27db1b906bd6e45` (7개 파일, `+390/-2`)
- 마무리 리워크: `295203e..33da1d0370d193763c5923fcf27db1b906bd6e45` (6개 파일, `+49/-48`)
- 제외 대상 및 `.meta` 변경 없음.

### 검토 결과
- Critical: 이슈 없음.
- Important: 이슈 없음 (기존 보안·OAuth 수정 유지 확인).
- Minor 1건 **[보류] M-1:** [`2026-12-25-gbrain-remote-server-docs-plan.md`](../development/sessions/2026-12-25-gbrain-remote-server-docs-plan.md#결정-1-정본-반영-구조-ops-gbrainmd-9-신설-vs-로컬-절차-교체-vs-신규-정본-분리) 결정 1 제목(`:36`)에 단독 절 번호 표기가 1건 남아 있으나, 제목 앵커 안정성 유지를 위해 텍스트를 보존했고 운영·정합성 영향이 없어 보류한다(`verification.md` Minor 보류 기준 적용).
- 공개 저장소 캡슐화·앵커·백로그 확인: 비공개 가이드 보관 위치 명시(`ops-gbrain.md:391`, `2026-12-25-gbrain-remote-server-setup.md:13,58`) 및 호스트명·SSH 별칭·절대 경로·비밀값 노출 없음, 추가된 앵커와 축약 항목명 일치, `F195` 단일 위치(`backlog-docs.md:60`)·`F181` 층 구분 확인, 1차 `M-2` 해소(`backlog-implement.md:116`·이 문서 `:41~43`) 일치, `next-up.md` 5행·1,619바이트 상한 충족.
- `check-links`(442개 문서)·`check-docs`·`git diff --check` 통과.

### 정책 · 설계 의견 (기록 전용)
- 4차 리뷰의 피처 브랜치 과거 공개 커밋 이력 정리 여부는 기존과 같이 사용자 판단 사항으로 유지한다(최종 파일에서는 노출 해소 완료).

### 7차 종합 판정
- **병합 가능 여부 (Ready to merge): Yes**
