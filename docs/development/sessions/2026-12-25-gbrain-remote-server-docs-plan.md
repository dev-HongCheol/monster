# gbrain 원격 HTTP MCP 서버 운영 정본·세션·백로그 반영 계획

- **작성일:** 2026-12-25
- **브랜치:** `feat/gbrain-remote-server-docs`
- **상태:** 계획 초안
- **리뷰어:** `gpt` (확정 — 문서 전용 소규모 변경, `pnpm wf set-reviewer gpt` 기록 완료)
- **정본:** [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) — 원격 HTTP MCP 서버 운영 기준([§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영)), 비공개 레포 전환(Deploy Key) 체크리스트, [§8(아직 하지 않은 것)](../spec/ops-gbrain.md#8-아직-하지-않은-것) 미도입 목록 현행화를 반영한다

---

## 1. 문제와 배경

전용 소형 리눅스 호스트에 컨테이너(PostgreSQL `pgvector` + Ollama)와 유저 홈 설치(`bun`, `gbrain`), 상시 서비스·5분 자동 동기화 타이머, 외부 HTTPS 리버스 프록시, OAuth 2.1 `read` 전용 인증까지 포함한 원격 HTTP MCP 서버 구축과 외부 검증을 마쳤다.

그러나 이 저장소의 정본인 [`ops-gbrain.md`](../spec/ops-gbrain.md)는 아직 로컬 PGLite 단일 장비 구성만 설명하고 있으며, 원격 서버 구축의 결정 경위·실측치·남은 호스트 조치(Linger 활성화)가 세션 문서로 남아 있지 않다. 또한 바로 이어서 진행할 Windows·Mac 클라이언트 연결 및 훅 잠금 경고 보정(`F192`), 워크트리 지원 검토(`F118`), MVP 이후 비공개 전환과 모니터링 후속 작업(`F193`·`F194`)이 백로그 2계층 체계에 반영되지 않아 다음 세션이 컨텍스트를 아끼며 연속 작업을 이어가기 어렵다.

이 슬라이스는 문서 전용 변경으로 원격 gbrain 운영 정본, 구축 결정 기록, 백로그 2계층(`next-up.md`·`backlog-implement.md`)을 한 번에 정합화한다.

## 2. 성공 기준과 범위 밖

### 성공 기준
1. [`ops-gbrain.md`](../spec/ops-gbrain.md)에 기존 절 번호([§1(무엇이 설치되는가)](../spec/ops-gbrain.md#1-무엇이-설치되는가)·[§3(왜 이 구성인가)](../spec/ops-gbrain.md#3-왜-이-구성인가)·[§4(다른 장비에서 재현하는 절차)](../spec/ops-gbrain.md#4-다른-장비에서-재현하는-절차)·[§5(알려진 함정)](../spec/ops-gbrain.md#5-알려진-함정)·[§6(운영)](../spec/ops-gbrain.md#6-운영)·[§8(아직 하지 않은 것)](../spec/ops-gbrain.md#8-아직-하지-않은-것))와 앵커를 깨뜨리지 않고 신규 [§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영)이 추가되며, [§8(아직 하지 않은 것)](../spec/ops-gbrain.md#8-아직-하지-않은-것)의 「여러 장비가 같은 브레인 공유」 항목이 현재 상태에 맞게 갱신된다.
2. `docs/development/sessions/2026-12-25-gbrain-remote-server-setup.md`에 원격 서버 구축의 결정 경위, 실측치, 외부 검증 결과, 남은 호스트 조치가 자기완결적으로 기록되고 머리말에 `정본:` 링크가 포함된다.
3. 백로그 2계층 단일 위치 원칙을 지켜 [`next-up.md`](../next-up.md#1-지금-추천-작업--활성-대기열-상한-7개) §1(지금 추천 작업)에 `F192`와 `F118`(승격)이 배치되고(총 5행, 원시 UTF-8 2,048바이트 이하), [`backlog-implement.md`](../backlog-implement.md) `F-5`에서 `F118`이 제거되며 `F193`·`F194`가 추가된다(`F164`는 이미 아카이브 완료로 미수정).
4. OAuth 비밀값(`client_secret`, 토큰)과 자격 증명이 어떤 파일에도 커밋되지 않으며, 공개 레포 노출 수준(결정 4)이 사용자 확정안과 일치한다.
5. `pnpm wf check-links`, `pnpm wf check-docs`, `pnpm wf verify`(`BacklogTwoTier.test.ts`·`CanonDoc.test.ts`·`DocLinks.test.ts`·`DocsReferences.test.ts`·`DocsHygiene.test.ts` 포함)와 독립 리뷰가 모두 통과한다.

### 범위 밖 (비목표)
- **Windows·Mac thin-client 실제 연결 및 `.agents/hooks/session-check-agy.mjs` 코드 수정:** 이번 PR에서는 `F192`로 등록만 하고, 실제 연결 테스트와 훅 보정은 별도 슬라이스에서 수행한다.
- **워크트리 `vitest` 지원 구현(`F118`):** `game/temp/tsconfig.cocos.json` 의존 제거 여부 검토와 구현은 `next-up.md`에 승격만 하고 별도 슬라이스로 분리한다.
- **원격 호스트 설정 변경:** 서버 Linger 활성화, 비공개 전환 Deploy Key 발급, 타이머 알림 스크립트 구현은 이번 PR 범위 밖이다.
- **폐기 완료 항목 `F164` 수정:** 이미 2026-12-09에 폐기되어 `backlog-implement-archive.md`로 이관된 상태이므로 건드리지 않는다.

## 3. 대안 비교 및 결정

### 결정 1: 정본 반영 구조 (`ops-gbrain.md` §9 신설 vs 로컬 절차 교체 vs 신규 정본 분리)
- **대안 1 (미구현 — 세션 문서에만 기록):** 현재 운영 기준이 정본에 반영되지 않아 다음 세션이 과거 시점 기록을 현재 명세로 오독하게 된다([`docs-references.md`](../spec/docs-references.md#1-네-층--무엇이-어느-질문에-답하나) §1(네 층) 위반).
- **대안 2 (별도 정본 `ops-gbrain-remote.md` 신설):** gbrain 운영 소유권이 두 정본으로 쪼개져 `spec/README.md`·`CLAUDE.md`·`pr-ready.md`의 단일 진입점이 흐트러지고, 로컬·원격 공통 규칙(검색 라우팅·임베딩 모델 제약·삭제 파일 정리)이 중복된다.
- **대안 3 (기존 로컬 PGLite [§4(다른 장비에서 재현하는 절차)](../spec/ops-gbrain.md#4-다른-장비에서-재현하는-절차)~[§6(운영)](../spec/ops-gbrain.md#6-운영)을 원격 기준으로 전면 교체):** Windows·Mac 클라이언트가 아직 원격 MCP로 전환되지 않았으므로(`F192`), 로컬 PGLite 운영과 `pr-ready.md`가 참조하는 [§6.2(색인을 언제 갱신하는가)](../spec/ops-gbrain.md#62-색인을-언제-갱신하는가)를 지금 지우면 현행 작업 절차가 끊긴다.
- **채택안 (`ops-gbrain.md` 기존 [§1(무엇이 설치되는가)](../spec/ops-gbrain.md#1-무엇이-설치되는가)·[§3(왜 이 구성인가)](../spec/ops-gbrain.md#3-왜-이-구성인가)·[§4(다른 장비에서 재현하는 절차)](../spec/ops-gbrain.md#4-다른-장비에서-재현하는-절차)·[§5(알려진 함정)](../spec/ops-gbrain.md#5-알려진-함정)·[§6(운영)](../spec/ops-gbrain.md#6-운영) 임시 유지 + 신규 [§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) 신설 + [§8(아직 하지 않은 것)](../spec/ops-gbrain.md#8-아직-하지-않은-것) 현행화):** 기존 절 번호를 바꾸거나 과거에 비워 둔 `§2`·`§7`(결번)을 재사용하지 않고([`docs-references.md`](../spec/docs-references.md#5-절-번호--위치는-보장하고-의미는-보장하지-않는다) §5(절 번호) 준수), [§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영)을 신설해 아키텍처·인증·자동 동기화·비공개 전환(Deploy Key) 체크리스트를 정리한다. **최종 목표는 원격 서버 단일화이며**, Windows·Mac 클라이언트 전환과 검증이 끝나는 `F192` 슬라이스에서 로컬 PGLite 관련 섹션([§1(무엇이 설치되는가)](../spec/ops-gbrain.md#1-무엇이-설치되는가)·[§3(왜 이 구성인가)](../spec/ops-gbrain.md#3-왜-이-구성인가)~[§6.2(색인을 언제 갱신하는가)](../spec/ops-gbrain.md#62-색인을-언제-갱신하는가) 로컬 절차), [`pr-ready.md`](../workflow/pr-ready.md#3-gbrain-색인-갱신-설치돼-있을-때) §3(gbrain 색인 갱신) 로컬 동기화, `.claude/lib/gbrain-sync.mjs`를 모두 제거하고 원격 서버 기준만 남긴다.

### 결정 2: 백로그 2계층 배치와 단일 위치 원칙 (`F192`~`F194` 및 `F118`)
- **사전 확인 결과:** `git fetch origin` 기준 로컬 `main`과 `origin/main`은 완전히 동기화(`0 0`)되어 있으며, 네 백로그 파일(`next-up.md`·`backlog.md`·`backlog-implement.md`·`backlog-docs.md`) 전체의 최대 `F` 번호는 `F191`이다. 따라서 신규 발급 번호는 `F192`·`F193`·`F194`로 충돌이 없다.
- **대안 1 (`backlog-implement.md`에 `F192`~`F194`를 모두 넣고 `next-up.md`에도 `F192`·`F118`을 중복 기재):** [`backlog.md`](../backlog.md#사용법--운영-규칙)의 단일 위치 원칙을 어기며, `BacklogTwoTier.test.ts`가 활성 대기열과 보관 백로그 사이의 ID 중복을 즉시 차단한다.
- **대안 2 (`F192`~`F194`를 모두 `backlog-implement.md`에만 두고 `next-up.md`는 건드리지 않음):** 바로 이어서 진행할 `F192`와 `F118`이 다음 세션 시작 시 1차 조회하는 `next-up.md`에 노출되지 않아, 매번 큰 보관 백로그를 뒤져야 한다.
- **채택안 (단일 위치 원칙 준수 분산 배치):**
  - [`next-up.md`](../next-up.md#1-지금-추천-작업--활성-대기열-상한-7개) §1(지금 추천 작업) (3행 → 5행, 7행·2,048B 상한 이내): 바로 이어서 착수할 **`F192`**(신규 — Win/Mac 원격 MCP 연결 + `session-check-agy.mjs` 잠금 경고 보정)와 **`F118`**(`backlog-implement.md`에서 승격 — 워크트리 `vitest` 실행 지원 검토)을 배치한다.
  - [`backlog-implement.md`](../backlog-implement.md) `F-5`: `F118` 행을 제거(승격 이동)하고, MVP 이후·운영 단계의 장기 후속 항목인 **`F193`**(비공개 레포 전환 Deploy Key + `self-hosted` runner 전환 검토)과 **`F194`**(자동 동기화 타이머 실패·삭제 파일 알림 모니터링)를 추가한다.
  - 이렇게 나누면 평상시 세션은 2KB 이하인 `next-up.md`만 읽고도 이어할 작업을 즉시 파악할 수 있고, 장기 항목을 미리 읽어 컨텍스트를 소모하지 않는다.

### 결정 3: 계획 문서와 구축 결정 기록의 파일 분리
- **대안 1 (`*-docs-plan.md` 한 파일에 통합):** 구축 세션의 아키텍처·실측 기록과 이번 문서 PR의 편집·검증 계획이 뒤섞여 백로그 출처 링크로 참조하기 어색하다.
- **채택안 (역할별 2파일 분리):** 이 문서(`2026-12-25-gbrain-remote-server-docs-plan.md`)는 이번 슬라이스의 계획과 검증 기준을 담고(`approve-plan` 게이트 대상), `2026-12-25-gbrain-remote-server-setup.md`는 원격 서버 구축 자체의 결정 경위·실측치·남은 호스트 조치를 자기완결적으로 기록한다(`F192`~`F194`의 출처). 두 파일 모두 머리말에 `정본:` 줄을 갖춘다.

### 결정 4: 공개 레포 보안·신뢰 경계 — 식별자 및 서버 세부 캡슐화 (확정: 안 A + 캡슐화 강화)
`monster` 저장소는 현재 **공개(Public) GitHub 레포**다. OAuth 비밀값(`client_secret`, 토큰)과 인증 파일 내용은 어떤 경우에도 커밋하지 않는 것이 전제이며, 그 외 운영 식별자(외부 도메인, 계정명, SSH 별칭, 로컬 경로)와 **내부 포트·서버 파일 경로·컨테이너/서비스명·실행 명령**은 모두 공개 저장소에서 숨기고 비공개 서버 운영 가이드(`gbrain-server/` 4종)로 캡슐화한다.

- **안 A (채택 — 식별자 일반화 및 내부 세부 캡슐화):** 공개 레포 문서(`ops-gbrain.md`, 세션 기록, 백로그, `next-up.md`)에는 구성 원칙, 루프백 전용 바인딩 원칙, 외부 허용 경로 및 `/admin` 차단 원칙, 모델명·차원(`snowflake-arctic-embed-l-v2` 1024차원), 실측 성능 수치, OAuth `read` 전용 정책, Linger 미설정 사실, 비공개 전환 개념 체크리스트만 남긴다. 포트·내부 경로·컨테이너/서비스명·SSH 명령·프록시/하드웨어 세부는 비공개 서버 운영 가이드를 참조하도록 위임해 공격 표면 노출을 줄이고 문서 중복을 없앤다.
- **안 B (기각 — 도메인 표기 허용, 계정명·비밀값만 제외):** 원격 MCP 엔드포인트 URL만 문서에 그대로 남기고 리눅스 계정명·SSH 별칭·로컬 경로·OAuth 비밀값은 일반화하거나 제외한다.

## 4. 구현 상세

### 4.1 정본 갱신 — [`docs/development/spec/ops-gbrain.md`](../spec/ops-gbrain.md)

> **쉬운 풀이:** 기존 로컬 gbrain 사용법은 그대로 두고, 문서 끝에 원격 HTTP MCP 서버 운영 방법과 나중에 저장소를 비공개로 바꿀 때 따라 할 체크리스트를 새로 붙입니다.

- **머리말 유지:** 표준 4요소(`# 제목`, `> 질문`, `최초 작성`, `상태`)를 그대로 두고 수정 이력·최종 갱신 줄을 넣지 않는다([`docs-references.md`](../spec/docs-references.md#11-기각뒤집힌-안을-남기는-법) §11(기각·뒤집힌 안을 남기는 법)).
- **정본 → 세션 역참조 금지:** `ops-gbrain.md` 본문 어디에도 `sessions/` 링크를 넣지 않는다(`DocLinks.test.ts` 준수).
- **[§8(아직 하지 않은 것)](../spec/ops-gbrain.md#8-아직-하지-않은-것) 현행화:** 「여러 장비가 같은 브레인 공유」 항목을 "원격 HTTP MCP 서버([§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영)) 구축을 완료했으며, Windows·Mac 클라이언트 전환과 로컬 잠금 경고 보정이 남아 있다(백로그 `F192`)."로 갱신한다.
- **[§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) 신설** (빈 번호 `§2`·`§7`(결번)은 재사용하지 않음, 내부 포트·서버 경로·서비스명·실행 명령은 비공개 서버 운영 가이드로 캡슐화):
  - **[§9.1(구성 원칙)](../spec/ops-gbrain.md#91-구성-원칙):** 컨테이너(DB·임베딩 엔진)와 호스트 유저 프로세스 분리, 루프백 전용 바인딩 원칙, 임베딩 모델(`snowflake-arctic-embed-l-v2` 1024차원) 상주 유지, 재정렬기 비활성 원칙만 적고 세부 구성은 비공개 서버 운영 가이드로 위임한다.
  - **[§9.2(인증과 외부 노출 경계)](../spec/ops-gbrain.md#92-인증과-외부-노출-경계):** HTTPS 리버스 프록시 뒤 외부 허용 경로(`/health`, `/.well-known/oauth-authorization-server`, OAuth 인증·토큰 발급 엔드포인트, `/mcp`), `/admin` HTTP 403 차단 및 SSH 터널 접속 원칙, 부트스트랩 토큰 로그 억제 및 인자 원문 로깅 금지, OAuth 2.1 `read` 전용·`monster` 소스 범위 제한과 자격 증명 보관 경계(서버 원본과 장비별 로컬 설정 분리, 저장소 커밋 금지)를 적는다.
  - **[§9.3(자동 색인 동기화와 호스트 운영 주의)](../spec/ops-gbrain.md#93-자동-색인-동기화와-호스트-운영-주의):** 5분 주기 유저 타이머 기반 자동 동기화(중복 방지, 변경 감지 후 fast-forward pull + 문서 증분·코드 전체 동기화, 삭제 파일 감지 로그 및 [§5.7(지운 파일의 페이지 잔류)](../spec/ops-gbrain.md#57-지운-파일의-페이지가-색인에-남는다) 연동 수동 정리), 대량 재색인 시 GPU 역터널 활용, Linger 필수 원칙을 적는다.
  - **[§9.4(비공개 레포 전환 체크리스트)](../spec/ops-gbrain.md#94-비공개-레포-전환deploy-key-체크리스트):** 공개 → 비공개 전환 시 익명 HTTPS 조회가 중단되는 것을 막는 5단계 개념 체크리스트(읽기 전용 Deploy Key 등록, SSH 호스트 별칭 고정, 원격 URL 교체, 수동 1회 및 타이머 로그 검증, `self-hosted` runner 검토)를 적고 상세 명령은 비공개 서버 운영 가이드로 위임한다.

### 4.2 구축 결정 경위 기록 — `docs/development/sessions/2026-12-25-gbrain-remote-server-setup.md` (신규)

> **쉬운 풀이:** 원격 gbrain 서버를 왜 이런 구성으로 올렸는지, 속도 측정 결과는 얼마였는지, 아직 서버에 남은 1회 조치가 무엇인지를 한 문서에 남겨 나중에 맥락을 잃지 않게 합니다(포트·내부 경로·상세 명령은 비공개 서버 운영 가이드로 위임).

- 머리말: 작성일(`2026-12-25`), 성격(`구축 결정·실측 기록`), `정본:` 줄([`spec/ops-gbrain.md`](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영) §9(원격 HTTP MCP 서버 운영)) 필수 기재.
- 본문 구성(결정 4의 캡슐화 기준 일관 적용):
  1. **구축 배경과 목표:** 다중 장비(Windows·Mac) 환경의 PGLite 단일 잠금 문제와 중복 색인 비용을 해소하기 위한 상시 원격 HTTP MCP 서버 구축.
  2. **핵심 아키텍처와 결정 경위:** 컨테이너와 호스트 분리, 임베딩 모델 일관성, 루프백 바인딩 + 리버스 프록시, 로그 노출 방지, `/admin` 외부 차단, OAuth 2.1 최소 권한·보관 경계, GPU 역터널 최초 색인 및 5분 자동 동기화 결정 근거.
  3. **최초 색인 및 실측 결과 (2026-12-25):**
     - 커밋 `f0616878930b` 기준 문서 430페이지 + 코드 231페이지 = 총 661페이지 최초 색인 완료(소요 3분 53초, `EMBED 100%`, `errors=0`).
     - 원격 호스트 로컬 임베딩·검색 실측: 워밍업 3.56초, 짧은 질의 0.82초, 청크(~640자) 5.51초, `search` CLI 부팅 포함 2.57초, 여유 RAM 9Gi.
     - 외부 HTTPS 검증: `/health` HTTP 200 OK, `/.well-known/oauth-authorization-server` 정상, `/admin` HTTP 403 차단, 자동 동기화 1회 수동 테스트 통과, OAuth 토큰 발급·`/mcp` 종단 호출은 `F192` 미검증 범위로 구분.
  4. **미완료 호스트 조치 및 후속 작업:**
     - 호스트 잔여 조치: 서버 계정 Linger 설정이 꺼져 있으므로 사용자가 서버에서 1회 활성화해야 로그아웃·재부팅 뒤에도 서비스와 타이머가 유지된다.
     - 후속 작업: `F192`(Win/Mac thin-client 연결 + `session-check-agy.mjs` 잠금 경고 보정 + 로컬 절차·스크립트 퇴역), `F193`(비공개 전환 Deploy Key + `self-hosted` runner 검토), `F194`(자동 동기화 타이머 실패·삭제 파일 알림 모니터링).

### 4.3 백로그 2계층 갱신 — [`docs/development/next-up.md`](../next-up.md) · [`docs/development/backlog-implement.md`](../backlog-implement.md)

> **쉬운 풀이:** 당장 이어서 할 원격 연결(`F192`)과 워크트리 검토(`F118`)는 짧은 활성 대기열에 올려 다음 세션이 바로 찾을 수 있게 하고, 나중에 할 운영·모니터링 작업(`F193`·`F194`)은 보관 백로그에 넣어 평상시 컨텍스트 부담을 줄입니다.

- **[`docs/development/next-up.md`](../next-up.md#1-지금-추천-작업--활성-대기열-상한-7개) §1(지금 추천 작업) 활성 대기열 (3행 → 5행):**
  - 기존 `F185`·`F186`·`F187` 유지.
  - 순서 `4`에 **`F192`** 신규 등재: 상태 `열림`, 작업 `gbrain 원격 MCP 전환 및 로컬 PGLite 퇴역`, 범위·선행 `Win/Mac 원격 /mcp 연결 검증 + session-check-agy.mjs 보정 + 로컬 세팅·pr-ready 절차 제거`.
  - 순서 `5`에 **`F118`** 승격 등재: 상태 `열림`, 작업 `워크트리 vitest 실행 지원 검토`, 범위·선행 `game/temp/tsconfig.cocos.json 없이 vitest 실행 여부 검토(정본 문서는 각 워크트리 브랜치 관리 권장)`.
  - 원시 UTF-8 크기가 2,048바이트 이하(예상 ~1,300바이트)이고 [§1(지금 추천 작업)](../next-up.md#1-지금-추천-작업--활성-대기열-상한-7개) 행 수가 7행 이하(5행)인지 확인한다.
- **[`docs/development/backlog-implement.md`](../backlog-implement.md) `F-5. 툴체인 · 워크플로우`:**
  - `F118` 행 제거 ([`next-up.md`](../next-up.md#1-지금-추천-작업--활성-대기열-상한-7개) §1(지금 추천 작업) 승격에 따른 단일 위치 원칙 준수).
  - **`F193`** 추가 (`열림`, `낮음`, `🔧 MVP 이후 비공개 레포 전환 시 Deploy Key 및 self-hosted GitHub Actions runner 전환 검토`, 출처 [`sessions/2026-12-25-gbrain-remote-server-setup.md`](2026-12-25-gbrain-remote-server-setup.md#4-미완료-호스트-조치-및-후속-작업) §4(미완료 호스트 조치 및 후속 작업) + [`spec/ops-gbrain.md`](../spec/ops-gbrain.md#94-비공개-레포-전환deploy-key-체크리스트) §9.4(비공개 레포 전환 체크리스트)).
  - **`F194`** 추가 (`열림`, `낮음`, `🔧 원격 서버 자동 동기화 타이머 실패 및 삭제 파일 알림 모니터링`, 출처 [`sessions/2026-12-25-gbrain-remote-server-setup.md`](2026-12-25-gbrain-remote-server-setup.md#4-미완료-호스트-조치-및-후속-작업) §4(미완료 호스트 조치 및 후속 작업) + [`spec/ops-gbrain.md`](../spec/ops-gbrain.md#93-자동-색인-동기화와-호스트-운영-주의) §9.3(자동 색인 동기화와 호스트 운영 주의)).
  - `F164`는 이미 2026-12-09 폐기되어 `backlog-implement-archive.md`에 이관된 상태이므로 수정하지 않는다.

## 5. 위험 요소 및 검증 계획

### 위험 요소와 대응
- **백로그 2계층 ID 중복 위반:** `F118`을 `backlog-implement.md`에서 제거하지 않거나 `F192`를 양쪽에 적으면 `BacklogTwoTier.test.ts`가 실패한다. 단일 위치 원칙을 적용하고 구현 직후 해당 테스트로 검증한다.
- **정본 링크·형식 위반:** `ops-gbrain.md`에서 `sessions/`로 링크를 걸거나 머리말에 수정 이력을 붙이면 `DocLinks.test.ts`·`CanonDoc.test.ts`가 실패한다. 정본에는 세션 링크 없이 현재 운영 명세만 적고, 세션 문서 2개 모두 머리말에 `정본:` 줄을 둔다.
- **절 번호 재사용 오류:** `ops-gbrain.md`의 빈 번호 `§2`·`§7`(결번)을 재사용하면 과거 참조와 충돌할 수 있으므로 반드시 [§9(원격 HTTP MCP 서버 운영)](../spec/ops-gbrain.md#9-원격-http-mcp-서버-운영)을 사용한다.
- **비밀값·개인 인프라 식별자 유출:** OAuth `client_secret`·토큰은 어떤 문서에도 적지 않으며, 도메인·계정명·로컬 경로는 결정 4의 사용자 확정안(기본 안 A 일반화)을 따른다.

### 검증 절차
1. `qa-setup`: `game/**` 및 프로덕션 코드 변경이 없으므로 `pnpm wf skip-test`와 `pnpm wf skip-qa`로 문서 전용 경로를 설정한다.
2. `implementation` 후 `verification`:
   - `pnpm wf check-links`로 모든 파일·앵커 링크 정합성을 확인한다.
   - `pnpm wf check-docs`로 문서 규칙을 점검한다.
   - `pnpm wf verify`로 타입 검사·린트·Vitest(`BacklogTwoTier.test.ts`·`CanonDoc.test.ts`·`DocLinks.test.ts`·`DocsReferences.test.ts`·`DocsHygiene.test.ts` 포함) 전체 통과를 확인한다.
   - `pnpm wf canon-done docs/development/spec/ops-gbrain.md`로 정본 갱신을 기록한다.
   - 독립 리뷰어(`gpt` 또는 사용자 선택 리뷰어)로 문서 스타일·참조 규칙·보안 경계 누락 여부를 리뷰한다.
