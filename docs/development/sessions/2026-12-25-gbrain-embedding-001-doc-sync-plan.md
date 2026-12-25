# gbrain 임베딩 전환(`google:gemini-embedding-001`) · 클라이언트 원격 MCP 연결 검증 및 가이드 갱신 계획

- **작성일:** 2026-12-25
- **브랜치:** `feat/gbrain-embedding-001-doc-sync`
- **상태:** 계획 (기획승인 대기)
- **리뷰어:** `gpt` (확정 — 정본·보안 경계 교차 검증, `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) · [`workflow/pr-ready.md`](../workflow/pr-ready.md) — Google Gemini 임베딩 모델(`google:gemini-embedding-001`, 768차원) 전환, 수동 동기화 및 `self-hosted` GitHub Actions runner 전환 예정, 스코프 제한 Bearer 토큰 기반 클라이언트 원격 HTTP MCP 연결·검증 기준을 반영한다

---

## 1. 문제와 배경

직전 두 슬라이스(`feat/gbrain-remote-server-docs`, `feat/gbrain-remote-mcp-cutover`)에서 원격 HTTP MCP 서버를 구축하고 로컬 PGLite 훅·스크립트·절차를 퇴역시켰다. 그러나 그 이후 실제 운영 전환 과정에서 서버 구성과 클라이언트 연결에 세 가지 어긋남이 생겼다.

1. **임베딩 모델 전환 미반영:** 저전력 원격 호스트 CPU의 `ollama:snowflake-arctic-embed-l-v2`(1024차원, 약 39.4 tokens/sec) 병목을 해소하기 위해 외부 API 기반 임베딩으로 전환했다. 중간에 `google:gemini-embedding-2`(768차원)로 마이그레이션을 시도하다 중단한 뒤, 2026-12-25에 `--retarget`으로 `google:gemini-embedding-001`(768차원) 전체 재임베딩(`11,501` 청크 / `666` 페이지, 벡터 인덱스 빌드 및 스모크 체크 통과)을 완료하고 기존 Ollama 컨테이너는 롤백 대비 중지 상태로 보존했다. 그러나 공개 정본 [`ops-gbrain.md`](../spec/ops-gbrain.md)에는 여전히 자체 호스팅 `snowflake-arctic-embed2`(1024차원) 기준이 남아 있다.
2. **동기화 트리거 변경 미반영:** 원격 호스트의 5분 주기 자동 동기화 타이머를 제거하고 당분간 수동 동기화 스크립트 실행으로 운영한 뒤 `self-hosted` GitHub Actions runner 푸시 트리거로 전환하기로 결정했다. 그러나 [`ops-gbrain.md`](../spec/ops-gbrain.md), [`pr-ready.md`](../workflow/pr-ready.md), [`backlog-implement.md`](../backlog-implement.md)(`F193`·`F194`)가 모두 5분 주기 자동 동기화 타이머가 동작 중이라고 적고 있다.
3. **클라이언트 실제 원격 `/mcp` 연결 미전환 및 인증 경로 불일치:** 2026-12-25 실측 결과 Windows 장비의 Antigravity와 Claude Code 모두 여전히 로컬 `stdio` 설정을 사용하고 있어 `whoami`가 `transport: "stdio"`로 응답한다. 또한 gbrain 서버의 OAuth 2.1 `authorization_code` 흐름은 `/authorize` 호출 시 `/admin` 소유자 승인 화면으로 리다이렉트되는데, 이 서버는 외부 `/admin` 경로를 HTTP 403으로 차단하고 있어 브라우저 승인 흐름과 충돌한다. 한편 기존 `client_credentials` 전용 클라이언트는 토큰 유효기간이 1시간(`3600`초)이라 별도 갱신 브리지 없이는 상시 클라이언트 연결에 쓰기 어렵다.

**백로그 확인 결과:** [`next-up.md`](../next-up.md)의 `§0`(연속 후속)는 비어 있고 `§1`(활성 대기열 `F185`·`F186`·`F187`·`F118`)은 게임 코어와 워크트리 테스트 항목이라 이번 슬라이스와 겹치지 않는다. 보관 백로그 [`backlog-implement.md`](../backlog-implement.md)에서는 `F193`(비공개 전환 시 Deploy Key 및 `self-hosted` runner 검토)과 `F194`(동기화 실패·삭제 파일 감지 알림 모니터링)가 "5분 주기 타이머" 전제를 담고 있으므로 설명의 전제만 현재 기준에 맞게 정합화하고 두 항목은 계속 열림 상태로 유지한다(이번 슬라이스에서 닫는 백로그 항목 없음).

## 2. 성공 기준과 범위 밖

### 성공 기준

1. **클라이언트 원격 HTTP MCP 실연결 전환 및 검증 완료 (레포 밖 환경):**
   - 원격 서버에 장비별 최소 권한(`read` 전용, `monster` 소스 한정) 스코프 제한 Bearer 토큰을 발급한다(Windows용·Mac용 각 1개, 서버 권한 제한 파일 보관, 저장소 커밋 금지).
   - Windows 장비의 Antigravity와 Claude Code 설정에서 로컬 `stdio` 항목을 제거하고 Streamable HTTP(`Authorization: Bearer` 헤더) 원격 `/mcp`로 전환한다.
   - 새 세션(또는 도구 재연결)에서 `whoami`(원격 `legacy` 전송, `read` 전용, `monster` 소스 한정 확인) · `sources_status`(원격 `666`페이지 및 최신 커밋 일치 확인) · 한국어 `search` 3단계 검증과 `admin`/`write` 작업 차단 확인을 통과한다.
2. **비공개 서버 운영 가이드 재현성 확보 (레포 밖 서버 문서):**
   - 원격 서버의 비공개 클라이언트 연결 가이드(`03-client-connect.md`)에 실제 검증된 Antigravity(`agy mcp add` 및 `mcp_config.json`)와 Claude Code(`claude mcp add -t http`) 설정 절차, 장비별 스코프 제한 Bearer 토큰 발급·폐기 명령, 로컬 `stdio` 잔존 방지 주의사항을 기록해 Mac에서도 그대로 따라 세팅할 수 있게 한다.
   - 서버 비공개 `README.md`의 후속 항목을 완료 상태로 갱신한다.
3. **공개 레포 정본·절차·백로그 정합화 (커밋 대상 4파일):**
   - [`ops-gbrain.md`](../spec/ops-gbrain.md)에 `google:gemini-embedding-001`(768차원) API 전환 근거, 무료 티어 학습 주의 및 비공개·유료 사양 전 유료 티어 전환 조건, Ollama 중지 보존, 수동 동기화 및 GitHub Actions 전환 예정, 스코프 제한 Bearer 토큰 기반 클라이언트 연결·검증 기준을 반영하고 `## 기각된 대안`에 반전·기각된 4개 항목을 기록한다.
   - [`pr-ready.md`](../workflow/pr-ready.md) §3을 5분 주기 자동 동기화에서 원격 수동 동기화(추후 GitHub Actions 전환 예정) 기준으로 정합화한다.
   - [`backlog-implement.md`](../backlog-implement.md)의 `F193`·`F194` 행에서 5분 주기 타이머 전제를 현재 수동 동기화 및 GitHub Actions 전환 예정 기준으로 갱신한다.
4. **공개 레포 보안 경계 및 검사 통과:**
   - 실제 도메인, 계정명, SSH 별칭, 내부 포트, 서버 파일 경로, 토큰·비밀키가 공개 저장소 커밋 파일에 단 한 줄도 들어가지 않는다.
   - `pnpm wf check-links`, `pnpm wf check-docs`, `pnpm wf verify`(문서 회귀 테스트 포함), 독립 코드 리뷰가 모두 통과한다.

### 범위 밖 (비목표)

- **`self-hosted` GitHub Actions runner 워크플로 실제 구축(`F193`):** 이번 슬라이스는 수동 동기화 전환과 문서·클라이언트 연결 정합화까지 다루며, runner 설치와 푸시 트리거 워크플로 작성은 `F193`으로 남긴다.
- **동기화 실패·삭제 파일 자동 알림 모니터링 구축(`F194`):** 백로그 전제 문구만 현행화하고 구현은 `F194`로 남긴다.
- **Mac 장비 실기 세팅 실행:** Mac 장비는 이 세션에서 직접 조작할 수 없으므로, Mac에서 추가 조사 없이 바로 세팅할 수 있도록 Mac용 토큰 발급·보관과 비공개 `03-client-connect.md` 재현 가이드 작성까지 완료한다.
- **로컬 Windows 장비의 구형 `gbrain` 소스 폴더·로컬 PGLite DB 파일 삭제:** 원격 전환 검증이 끝난 뒤 사용자가 원할 때 직접 정리한다.

## 3. 대안 비교 및 결정

### 결정 1: 원격 HTTP MCP 클라이언트 인증 방식

| 대안 | 장점 | 문제점 | 결론 |
|---|---|---|---|
| **대안 1 (채택): 장비별 스코프 제한 Bearer 토큰 (`gbrain auth create --scopes read --sources monster`) + Streamable HTTP `headers`** | Antigravity(`mcp_config.json` `headers` / `agy mcp add -H`)와 Claude Code(`claude mcp add -t http -H`) 모두 공식 네이티브 지원. 로컬 CLI·브리지 불필요. `/admin` 외부 403 차단 유지. `read` 전용·`monster` 소스 강제 및 장비별 즉시 `revoke` 가능. | 장기 토큰이므로 클라이언트 로컬 설정 파일 권한 관리와 유출 시 즉시 폐기 절차가 필요함. | **채택** |
| **대안 2 (기각): OAuth 2.1 `authorization_code` + PKCE** | 단기 액세스 토큰 자동 갱신 지원. | gbrain `/authorize`가 소유자 승인을 위해 `/admin/?oauth_request=...`로 리다이렉트하는데, 이 서버는 `/admin`을 외부 403으로 차단해 매번 SSH 터널·수동 승인이 필요하거나 보안 경계를 약화해야 함. | 기각 |
| **대안 3 (기각): OAuth 2.1 `client_credentials` + 로컬 stdio 자동 갱신 브리지** | 기존 발급 클라이언트 재사용 가능, 1시간 단기 토큰. | Windows·Mac 각 장비에 별도 런타임과 커스텀 프록시 스크립트를 배포·유지해야 해 "클라이언트 무설치 원격 HTTP MCP" 목표와 어긋남. | 기각 |

- **보안 경계 보강:** 스코프 제한 Bearer 토큰을 발급할 때는 반드시 `--scopes read --sources monster`(기본 `--read-shared off`)를 명시해 쓰기·관리 작업과 타 소스 읽기를 서버 수준에서 차단한다. 기존 OAuth 2.1 `client_credentials` 클라이언트(Windows·Mac 각 1개)는 외부 종단 검증용으로 유지하거나 필요 시 폐기한다.

### 결정 2: `ops-gbrain.md` 절 번호 유지와 외부 앵커 보존

- **대안 1 (모든 변경 절 제목을 전면 개명하고 과거 세션·QA 문서 앵커를 일괄 수정):** [`docs-references.md`](../spec/docs-references.md#9-과거-결정-기록은-고치지-않는다--예외-둘) §9는 과거 결정 기록과 QA 문서를 불필요하게 고치지 않도록 제한한다. 전수 검색 결과 `ops-gbrain.md#93-자동-색인-동기화와-호스트-운영-주의`는 과거 세션·QA 문서와 `pr-ready.md`가 참조하지만, `#31-...`·`#32-...`·`#53-...` 및 `pr-ready.md#3-...`는 외부 문서 참조가 0건이다.
- **채택안 (최소 변경·앵커 0건 파손):**
  - `§3.1`(임베딩 제공자 근거)과 `§3.2`(임베딩 모델 근거)는 동일 주제 슬롯의 현재 명세로 내용과 제목을 갱신하고 문서 내부 링크만 맞춘다.
  - Ollama 전용 함정인 `§5.3`(모델 이름이 gbrain과 Ollama에서 다르다)은 제거하고 결번으로 비워 둔다([`docs-references.md`](../spec/docs-references.md#5-절-번호--위치는-보장하고-의미는-보장하지-않는다) §5 번호 재사용 금지 준수).
  - `§6.2`(색인을 언제 갱신하는가)와 `§9.3`(자동 색인 동기화와 호스트 운영 주의)은 제목을 유지해 과거 세션·QA 문서의 앵커를 단 한 곳도 건드리지 않으면서 본문을 현재 수동 동기화 + 향후 GitHub Actions 자동 동기화 기준으로 갱신한다.
  - `pr-ready.md` `## 3`은 외부 앵커 참조가 없으므로 `## 3. gbrain 색인 확인 (원격 동기화)`로 제목을 정합화한다.

### 결정 3: 무료 티어 데이터 학습 위험과 비공개 전환 게이트 결합

- Google Gemini API 무료 티어를 사용하면 입력 텍스트가 모델 학습·개선에 사용될 수 있다. 현재 공개(Public) 저장소 상태에서는 공개 문서·코드만 색인되지만, MVP 이후 저장소를 비공개(Private)로 전환하거나 v2 유료 아이템 사양을 추가하기 전에는 **반드시 유료 티어로 전환**해야 한다.
- 이 조건을 [`ops-gbrain.md`](../spec/ops-gbrain.md) `§3.1`·`§9.1`·[`§9.4`(비공개 레포 전환 체크리스트)](../spec/ops-gbrain.md#94-비공개-레포-전환deploy-key-체크리스트)에 모두 명시해 Deploy Key 교체와 함께 빠뜨리지 않도록 묶는다.

## 4. 구현 상세

### 4.1 클라이언트 원격 HTTP MCP 전환 및 비공개 서버 가이드 갱신 (레포 밖)

> **쉬운 풀이:** 원격 서버에서 장비별 읽기 전용 접속 토큰을 발급해 Windows의 Antigravity와 Claude Code가 로컬 DB 대신 원격 gbrain 서버에 바로 붙도록 바꾸고, Mac에서도 그대로 따라 설정할 수 있게 서버 비공개 연결 가이드를 업데이트합니다.

1. **원격 서버에서 장비별 스코프 제한 Bearer 토큰 발급:**
   - 서버에서 `gbrain auth create <장비별-토큰명> --scopes read --sources monster` 형식으로 Windows용·Mac용 각 1개의 장비별 읽기 전용 토큰을 발급한다(구체 토큰명·명령은 비공개 서버 운영 가이드에서 관리).
   - 발급 결과는 서버 권한 제한 파일(`600`)에 보관하고, 채팅·로그·저장소에 원문을 출력하거나 커밋하지 않는다.
   - 발급 직후 원격 `/mcp`에서 `whoami`(전송 `legacy`, `read` 전용) · `sources_status` · `search` 정상 응답과 `get_stats`(`admin` 필요)·임시 슬러그 `put_page`(`write` 필요)의 개별 `insufficient_scope` 차단을 확인한다(만약 `put_page`가 거부되지 않으면 즉시 토큰을 폐기하고 생성된 임시 페이지를 삭제한다).
2. **Windows 클라이언트 원격 `/mcp` 전환:**
   - **Antigravity:** 사용자 전역 `mcp_config.json`의 `mcpServers.gbrain`을 기존 로컬 `stdio`(`command`/`args`)에서 Streamable HTTP(`serverUrl` + `headers: { "Authorization": "Bearer <TOKEN>" }`)로 교체한다.
   - **Claude Code:** 프로젝트 로컬 MCP 설정의 `gbrain` 항목을 기존 `stdio`에서 `type: "http"`, `url`, `headers: { "Authorization": "Bearer <TOKEN>" }`으로 교체한다(또는 `claude mcp remove gbrain` 후 `claude mcp add gbrain -t http ... -H ...` 실행).
   - **권한·보안 점검:** 수정 대상 로컬 설정 파일 외의 저장소 파일에는 토큰·도메인이 기록되지 않았는지 확인한다.
3. **서버 비공개 운영 문서 갱신 (원격 서버 비공개 가이드 폴더):**
   - `03-client-connect.md`: 실제 검증된 Antigravity(`agy mcp add` 및 `mcp_config.json` 예시)와 Claude Code(`claude mcp add -t http` 예시) 설정 절차, 장비별 스코프 제한 Bearer 토큰 발급·폐기 명령, 기존 로컬 `stdio` 설정 제거 확인, Mac용 토큰을 적용하는 단계별 체크리스트를 기록한다.
   - `README.md`: 진행 상태의 Windows 클라이언트 연결 검증과 가이드 동기화 완료 내역을 반영한다.

### 4.2 공개 정본 `docs/development/spec/ops-gbrain.md` 갱신

> **쉬운 풀이:** 공개 운영 정본의 임베딩 모델·동기화 주기·클라이언트 인증 기준을 현재 원격 서버 실운용 상태와 일치시켜, 다음 세션이나 새 장비에서 낡은 Ollama·5분 타이머·로컬 stdio 안내를 오독하지 않게 합니다.

- **머리말 유지:** 표준 4요소(`# 제목`, `> 질문`, `최초 작성: 2026-07-25`, `상태: CONFIRMED`)를 유지하고 수정 이력·최종 갱신 줄은 두지 않는다([`docs-references.md`](../spec/docs-references.md#11-기각뒤집힌-안을-남기는-법) §11).
- **도입부:** "자체 호스팅 원격 호스트에서 임베딩을 돌리므로 별도 API 비용이 들지 않고 코드가 외부 상용 임베딩 제공자로 나가지 않는다" 문장을 원격 HTTP MCP 서버 + Google Gemini API 임베딩(`google:gemini-embedding-001`, 768차원) 기준과 무료 티어·비공개 전환 경계 안내로 교체한다.
- **`§3.1`(제목·본문 갱신):** 「임베딩은 Google Gemini API로 — 저전력 호스트 CPU 병목 해소와 티어 경계」로 고치고, 저전력 호스트 CPU 임베딩 병목 때문에 외부 API로 전환한 이유와 무료 티어 데이터 학습 주의·비공개/유료 사양 전환 전 유료 티어 전환 필수 조건을 인과가 드러나게 서술한다.
- **`§3.2`(제목·본문 갱신):** 「모델은 `google:gemini-embedding-001`(768차원) — 다국어 검색 품질과 안정적 일괄 재임베딩」으로 고치고, 768차원 다국어 한국어 검색 실증 결과와 2026-12-25 전체 재임베딩 완료 사실을 요약한다(내부 링크 갱신 포함).
- **`§5.3`(제거·결번 유지):** Ollama 모델 이름 차이 함정을 제거하고 번호를 재사용하지 않는다. `§5.4`의 "원격 자동 동기화 스크립트" 문구는 "원격 동기화 스크립트"로 다듬는다.
- **`§6.2`(내용 갱신, 제목 유지):** 5분 주기 자동 동기화 타이머 설명을 제거하고, 현재는 원격 서버의 수동 동기화 스크립트 실행으로 갱신하며 향후 `self-hosted` GitHub Actions runner 푸시 트리거로 전환 예정(`F193`)임을 명시한다. 머지 직후 확인 절차와 삭제 파일 잔류 점검, `read` 전용 제약(`sync_brain` 미사용)을 새 흐름에 맞게 정비한다.
- **`§8`(현행화):** `/sync-gbrain` 항목의 "원격 5분 자동 동기화" 문구를 수동·GitHub Actions 예정 기준으로 고치고, 임베딩 상향 항목을 `qwen3-embed-8b` 대신 더 높은 차원이나 상위 API 모델 교체 시 전체 재색인 필요 안내로 정비한다.
- **`§9.1`·`§9.2`·`§9.3`·`§9.4`·`§9.5`(원격 운영 현행화):**
  - `§9.1`: 임베딩 모델을 `google:gemini-embedding-001`(768차원) API 기준으로 교체하고, 기존 Ollama 컨테이너·볼륨은 롤백 대비 중지 보존 중임을 명시한다.
  - `§9.2`: 외부 `/admin` 403 차단과 충돌하는 브라우저 OAuth `authorization_code` 대신, 장비별 최소 권한(`read` 전용, `monster` 소스 한정) 스코프 제한 Bearer 토큰을 발급해 Streamable HTTP `Authorization: Bearer` 헤더로 인증하는 기준과 보관·즉시 폐기 경계를 명시한다(OAuth 2.1 `client_credentials` 자동화·검증 병행 허용 포함).
  - `§9.3`(제목 유지): 5분 주기 타이머 제거 사실을 반영하고 수동 동기화 스크립트 실행(파일 잠금·변경 감지·성공 마커·삭제 파일 감지 로그) + 향후 `self-hosted` GitHub Actions runner 전환 예정(`F193`)을 적는다. GPU 역터널 항목은 로컬 Ollama 롤백 시에만 참고하는 선택 절차로 정리한다.
  - `§9.4`: 비공개 레포 전환 체크리스트에 **Gemini API 유료 티어 전환 확인**(학습 데이터 사용 방지) 항목을 첫 단계로 추가하고, 검증 항목의 "다음 주기 타이머 실행 로그"를 수동(또는 GitHub Actions 전환 후) 동기화 실행 로그로 고친다.
  - `§9.5`: 장비별 스코프 제한 Bearer 토큰과 Streamable HTTP `headers` 등록 절차 개요, **기존 로컬 `stdio` 설정 잔존 여부 확인**, 검증 3단계(`whoami`에서 원격 전송 `legacy` 또는 `oauth`와 `read` 전용·`monster` 소스 범위 확인, `sources_status`, `search`)를 반영한다.
- **`## 기각된 대안`(추가):** 아래 4건의 반전·기각 항목을 링크 없이 이름·날짜·짧은 사유로 추가한다.
  - 자체 호스팅 Ollama 임베딩(`snowflake-arctic-embed2`, 1024차원) (2026-12-25 반전)
  - `google:gemini-embedding-2` (768차원) 마이그레이션 (2026-12-25 반전)
  - 원격 호스트 5분 주기 자동 동기화 타이머 (2026-12-25 반전)
  - 브라우저 OAuth 2.1 `authorization_code` + PKCE 클라이언트 인증 (2026-12-25 기각)

### 4.3 워크플로 절차 `pr-ready.md` 및 백로그 `backlog-implement.md` 정합화

> **쉬운 풀이:** PR 머지 직후 안내 문서와 백로그 설명에 남아 있던 "5분 주기 자동 동기화 타이머" 문구를 현재 수동 실행 및 향후 GitHub Actions 전환 예정 기준으로 맞춥니다.

1. **[`docs/development/workflow/pr-ready.md`](../workflow/pr-ready.md) (§3 갱신):**
   - 제목을 `## 3. gbrain 색인 확인 (원격 동기화)`로 변경한다.
   - 5분 주기 타이머 자동 색인·최대 5분 대기 문구를 제거하고, 현재는 원격 서버에서 수동 동기화 스크립트를 실행해 색인을 반영하며(추후 `self-hosted` GitHub Actions runner 전환 예정) 반영 전에는 Grep을 사용하고 삭제 파일 포함 머지 시 동기화 완료 후 옛 슬러그 잔류를 점검하도록 수정한다.
2. **[`docs/development/backlog-implement.md`](../backlog-implement.md) (`F193`·`F194` 정합화):**
   - `F193`: "5분 폴링 지연을 줄일 필요가 있으면"을 "현재 수동 동기화 운영을 자동화하기 위해"로 갱신하고, 비공개 전환 시 Gemini API 유료 티어 전환 확인이 [`ops-gbrain.md`](../spec/ops-gbrain.md#94-비공개-레포-전환deploy-key-체크리스트) §9.4에 포함됨을 연결한다.
   - `F194`: 제목·요약의 "5분 주기 자동 동기화 타이머 실패"를 "원격 서버 동기화(수동 실행 및 향후 GitHub Actions runner) 실패" 기준으로 갱신한다.

## 5. 위험 요소 및 검증 계획

### 위험 요소와 대응

- **민감 식별자·토큰 유출 위험:** 원격 서버 도메인, 계정명, SSH 별칭, 내부 포트, 비공개 가이드 경로, 발급된 Bearer 토큰이 공개 저장소 파일이나 테스트 로그에 섞이면 보안 경계가 깨진다. 커밋 전 `git diff`에서 실제 도메인·토큰 접두사·서버 계정명 문자열 부재를 직접 검색하고 독립 코드 리뷰로 이중 확인한다.
- **토큰 권한 과다 발급 위험:** `gbrain auth create`에 `--scopes`나 `--sources`를 빼먹으면 기본 전체 권한(full access) 토큰이 발급된다. 반드시 `--scopes read --sources monster`를 명시해 발급하고, 원격 `/mcp`에서 `get_stats`(`admin` 필요)와 쓰기 계열 호출이 `insufficient_scope`로 거부되는지 실측 검증한다.
- **기존 로컬 `stdio` 설정 잔존으로 인한 오판:** Antigravity나 Claude Code가 로컬 `stdio`로 붙어 있으면 `sources_status`가 옛 로컬 PGLite(`page_count: 805`)를 반환해 원격 전환이 된 것처럼 착각할 수 있다. 반드시 새 세션에서 `whoami`의 `transport`가 `"stdio"`가 아닌 `"legacy"`(또는 `"oauth"`)이고 `sources_status`가 원격 `666`페이지·최신 커밋인지 대조한다.
- **정본 참조 규칙·링크 깨짐:** `ops-gbrain.md` §3.1·§3.2 제목 변경과 §5.3 결번 처리 시 내부 링크가 어긋날 수 있다. `§6.2`·`§9.3` 제목을 유지해 외부 앵커 파손을 0건으로 막고 `pnpm wf check-links`·`pnpm wf check-docs`·`pnpm wf verify`로 전수 검증한다.

### 검증 절차

1. **`qa-setup`:** `game/**` 및 코드 변경이 없는 문서·운영 검증 슬라이스이므로 `pnpm wf skip-test`와 `pnpm wf skip-qa`로 신규 단위 테스트와 인게임 QA 문서를 생략하고 `pnpm wf ready-impl`로 진입한다.
2. **`implementation` → `verification`:**
   - 레포 밖 환경(서버 토큰 발급 → Windows Antigravity·Claude Code 설정 전환 → 서버 비공개 `03-client-connect.md`·`README.md` 갱신)과 공개 레포 문서 3개(`ops-gbrain.md`, `pr-ready.md`, `backlog-implement.md`) 수정 완료.
   - `pnpm wf canon-done docs/development/spec/ops-gbrain.md`와 `pnpm wf canon-done docs/development/workflow/pr-ready.md` 기록.
   - `pnpm wf check-links`, `pnpm wf check-docs`, `pnpm wf verify`(문서 링크·참조·정본 형식·위생 회귀 테스트 전체) 통과 확인.
   - 확정된 독립 코드 리뷰어(`gpt` 또는 `gemini`) 리뷰 통과 및 `pass review` 기록(`CSO_PATHS` 해당 없음).
3. **`user-verification` (실환경 최종 확인):**
   - 사용자가 Antigravity 새 세션(또는 `/mcp` 재연결)과 Claude Code에서 `whoami`(`transport: "legacy"`, `read`, `monster`) · `sources_status`(`666`페이지) · `search` 3단계 통과를 직접 확인한다.
   - 서버 비공개 `03-client-connect.md`가 Mac 세팅 참고용으로 충분한지 검토한 뒤 **`PR승인`**을 입력하면 `pr-ready`로 전이해 상태 확정·Draft 해제·스쿼시 머지를 진행한다.
