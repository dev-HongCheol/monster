# Orange Pi 5 원격 gbrain HTTP MCP 서버 구축 결정 기록

- **작성일:** 2026-12-25
- **성격:** 구축 결정·실측 기록 (시점 기록)
- **정본:** [`spec/ops-gbrain.md`](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) — 원격 HTTP MCP 서버 운영 기준, 인증·노출 경계, 자동 동기화, 비공개 레포 전환(Deploy Key) 체크리스트를 소유한다

---

## 1. 구축 배경과 목표

기존 로컬 PGLite 기반 `gbrain` 구성은 단일 쓰기 잠금 구조라 다중 세션(Claude Code·Antigravity 동시 실행 또는 복수 CLI 창)에서 후발 세션이 `gbrain` 도구를 조용히 잃었고, Windows와 Mac 장비가 각자 색인을 따로 유지해야 했다. 이를 해소하기 위해 상시 가동 중인 Orange Pi 5(aarch64, Armbian)에 범용 원격 HTTP MCP 서버를 구축하고, 외부 HTTPS 경로와 자동 색인 동기화까지 검증을 마쳤다.

공개 저장소 보안 경계 결정에 따라 이 문서에서는 실제 외부 도메인, 서버 리눅스 계정명, SSH 별칭, 개인 PC 로컬 경로를 `<원격-도메인>`·`<서버-사용자>`·`<서버-SSH-별칭>`·「비공개 로컬 서버 운영 가이드」로 일반화해 기록하며, OAuth 비밀값과 토큰은 기록하지 않는다.

---

## 2. 핵심 아키텍처와 결정 경위

### 2.1 컨테이너와 호스트 분리 (sudo 패키지 0개)
- **Docker Compose (`~/work/gbrain-stack/docker-compose.yml`, 전용 네트워크 `gbrain-net`):**
  - `gbrain-db`: `pgvector/pgvector:pg16`, 호스트 `127.0.0.1:5433:5432` 바인딩, `vector 1.0.0`과 `pg_trgm 1.6` 확장 활성.
  - `gbrain-ollama`: `ollama/ollama:latest`, 호스트 `127.0.0.1:11434:11434` 바인딩, `OLLAMA_KEEP_ALIVE=24h` 설정.
  - 임베딩 모델: `snowflake-arctic-embed2`를 받고 gbrain 레시피 호환을 위해 `snowflake-arctic-embed-l-v2`(1024차원) 별칭을 생성했다. 한국어 문서 비중이 높은 저장소 특성과 로컬 기존 색인 기준을 그대로 맞추기 위한 결정이다.
- **호스트 유저 홈 설치:** 운영체제 전역 패키지(`sudo`)를 하나도 설치하지 않고 유저 홈에 `bun 1.5.0`과 `gbrain 0.60.887.0`(`~/gbrain`)을 배치했다.
- **브레인 설정 (`~/.gbrain/config.json`, 권한 `600`):** `engine: postgres`, `brain.audience=personal`, `search.reranker.enabled=false`로 확정했다. PostgreSQL(`pgvector`)을 선택해 다중 연결과 동시 검색을 허용하고, ARM 저전력 호스트에서 질의 응답 속도를 확보하기 위해 재정렬기(reranker)를 껐다.

### 2.2 외부 노출과 OAuth 2.1 보안 경계
- **루프백 바인딩 + 리버스 프록시:** `gbrain-serve.service`를 `127.0.0.1:3131`에만 열고 Cloudflare와 `npmplus`로 외부 HTTPS(`https://<원격-도메인>`)를 연결했다.
- **실행 플래그 강화:** `--public-url https://<원격-도메인>`과 `--suppress-bootstrap-token`을 적용해 로그에 부트스트랩 토큰이 남지 않게 했으며, 검색 질의 원문이 로그에 남는 것을 막기 위해 `--log-full-params`는 사용하지 않았다.
- **`/admin` 외부 차단:** 프록시에서 `/admin`을 외부 HTTP 403으로 차단하고, 관리 접속이 필요할 때만 `ssh -L 3131:127.0.0.1:3131 <서버-SSH-별칭>`으로 로컬 터널을 열어 `http://127.0.0.1:3131/admin`에 접근하는 방식으로 확정했다.
- **클라이언트 최소 권한:** OAuth 2.1 `read` 전용 권한과 `--federated-read monster` 범위만 가진 클라이언트 2개(Windows용·Mac용)를 발급해 서버 `~/.gbrain/oauth-clients.txt`(권한 `600`)에 보관했다.

### 2.3 최초 색인과 5분 자동 동기화
- **GPU 역터널 최초 색인:** Orange Pi 5의 CPU만으로 수백 페이지를 최초 임베딩하면 시간이 길어지므로, Windows 장비의 GPU Ollama를 SSH 역터널(`-R 11435:127.0.0.1:11434`, `OLLAMA_BASE_URL`)로 연결해 공개 HTTPS 클론(`~/work/monster`)의 최초 색인을 실행했다.
- **`systemd --user` 상시 운영 (`~/.config/systemd/user/`):**
  - `gbrain-serve.service`: HTTP MCP 서버 상시 기동(active 확인).
  - `gbrain-sync.timer`(5분 주기) → `gbrain-sync.service` → `~/work/gbrain-stack/monster-gbrain-sync.sh`: `flock` 잠금으로 중복 실행을 막고 `git fetch` 후 변경이 있을 때만 `pull --ff-only`를 실행한다. 이어서 문서 증분 동기화와 코드 전체 동기화(`--strategy code --full`)를 수행하며, 코드 전략이 지운 파일의 페이지를 자동 정리하지 못하는 제약을 보완하기 위해 삭제된 파일을 감지해 로그에 남긴다.

---

## 3. 실측 결과 및 외부 검증 (2026-12-25)

### 3.1 최초 색인 결과
- 대상 커밋: `f0616878930b`
- 색인 규모: 문서 430페이지 + 코드 231페이지 = 총 **661페이지**
- 소요 시간 및 상태: **3분 53초**, `EMBED 100%`, `errors=0`

### 3.2 Orange Pi 5 로컬 임베딩·검색 성능 및 자원
| 측정 항목 | 실측치 | 비고 |
|---|---|---|
| 모델 워밍업 | 3.56초 | `OLLAMA_KEEP_ALIVE=24h`로 반복 회피 |
| 짧은 검색 질의 임베딩 | 0.82초 | 에이전트 검색 호출 체감 구간 |
| 청크(~640자) 임베딩 | 5.51초 | 증분 동기화 1청크 기준 |
| `search` CLI 전체 실행 | 2.57초 | CLI 부팅 시간 포함 |
| 가동 중 여유 메모리 | 9Gi | DB·Ollama·MCP 서버 동시 가동 상태 |

### 3.3 외부 HTTPS 및 동기화 검증
- `https://<원격-도메인>/health` → HTTP 200 OK 확인.
- `https://<원격-도메인>/.well-known/oauth-authorization-server` → 정상 응답(`issuer: https://<원격-도메인>/`) 확인.
- `https://<원격-도메인>/admin` → 외부 접근 HTTP 403 차단 확인.
- 미검증 범위: 실제 클라이언트의 OAuth 토큰 발급과 `https://<원격-도메인>/mcp` 종단 호출은 이 구축 세션에서 수행하지 않았으며, 후속 슬라이스 `F192`에서 Windows·Mac 장비로 검증한다.
- `gbrain-sync.service` → 1회 수동 실행 테스트 통과.
- 별도 비공개 로컬 서버 운영 가이드 4종(`README.md`, `01-setup-steps.md`, `02-operations-and-troubleshooting.md`, `03-client-connect-guide.md`) 최신화 완료.

---

## 4. 미완료 호스트 조치 및 후속 작업

### 미완료 호스트 조치 (사용자 직접 실행 필요)
- 구축 완료 시점 기준 `loginctl show-user <서버-사용자> -p Linger`가 `no` 상태다. 이 상태에서는 마지막 로그인 세션이 종료되거나 서버가 재부팅될 때 `gbrain-serve.service`와 `gbrain-sync.timer`가 유지되지 않으므로, 사용자가 서버에서 `sudo loginctl enable-linger <서버-사용자>`를 1회 실행해야 한다.

### 후속 작업 연결
- **`F192` ([`next-up.md`](../next-up.md)):** Windows·Mac 클라이언트에서 `https://<원격-도메인>/mcp` 실제 연결 검증, `.agents/hooks/session-check-agy.mjs`의 로컬 PGLite 잠금 경고 보정, 전환 완료 후 [`ops-gbrain.md`](../spec/ops-gbrain.md) 로컬 절차·`pr-ready.md` §3·`.claude/lib/gbrain-sync.mjs` 제거.
- **`F193` ([`backlog-implement.md`](../backlog-implement.md)):** MVP 이후 비공개 레포 전환 시 Deploy Key 적용 및 `self-hosted` GitHub Actions runner 전환 검토.
- **`F194` ([`backlog-implement.md`](../backlog-implement.md)):** `gbrain-sync.timer` 실패 및 삭제 파일 감지 로그 알림 모니터링.
