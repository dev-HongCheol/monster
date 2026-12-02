# Antigravity 워크플로우 샌드박스 라우팅 및 gbrain 일괄 동기화 정적 보안 점검

- **검토 범위:** `.claude/lib/gbrain-sync.mjs`, `tests/workflow/AgyWorkflowSandboxAudit.test.ts`, `GEMINI.md`, `docs/development/spec/ops-gbrain.md`
- **기준 커밋:** `27b39eaf1642e64d6a9d73c8b7d23bc8407d8d6a`
- **1차 점검 커밋:** `10d733e1eba86e67e68bef2b1574daf3e0607fed`
- **1차 gstack-cso 실행 ID:** `1796210233068-0cc9ff416b8965ad`

## 발견된 문제 (1차)

1. **[Low] `extractSourceStatusLine`의 미이스케이프 정규식 생성 및 `validateSourceName` 선두 하이픈 허용** — `.claude/lib/gbrain-sync.mjs`
   - 근거: 공개 함수 `extractSourceStatusLine(source, output)`이 `new RegExp('^' + source + '\\s+')`로 정규식을 동적 생성해 정규식 메타문자 주입 시 예외나 오매칭 위험이 있었다. 또한 `SOURCE_NAME_RE`가 선두 `-`를 허용해 `syncGbrain({ source: '--help' })` 직접 호출 시 CLI 플래그 주입 가능성이 남았다.
   - 상태: 수정됨 — `SOURCE_NAME_RE`를 `/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/`로 강화하고, `extractSourceStatusLine`에서 `new RegExp`를 제거해 단순 문자열 접두사·공백 경계 비교로 교체했다.

2. **[Low] `verifyLockMetadata`의 단순 숫자 PID 락 파일 및 손상된 JSON 락 fail-open** — `.claude/lib/gbrain-sync.mjs`
   - 근거: `.gbrain-lock`이 JSON이 아닌 단순 숫자 문자열(`"7777"`)이거나 `{`로 시작하는 손상된 JSON일 때 PID 교차 검증을 건너뛰어 오종료 방어에 빈틈이 있었다.
   - 상태: 수정됨 — `/^\d+$/` 단순 PID 문자열도 불일치 시 종료를 거부하고, `{`로 시작하는 손상된 JSON도 안전하게 실패하도록 보강했다.

## 잔여 점검 항목 (1차)

- 모든 외부 프로세스 실행(`bun`, `git`)은 `shell: false` 고정 + 인자 배열 전달로 셸 인젝션 경로 없음.
- 환경변수로 실행 파일을 교체하는 경로 없음(`verify.mjs` 원칙 준수).
- PID 종료 대상은 `gbrain serve (MCP, PID N)` 문구 + `.gbrain-lock` 교차 검증 + `pid > 1 && pid !== selfPid && pid !== parentPid`로 제한.
- 비밀값·자격증명·토큰 노출 및 외부 네트워크 추가 없음.
- 호스트 Docker 미설치로 컨테이너 스캐너 미실행(`partial`), `.claude/lib/gbrain-sync.mjs`·`GEMINI.md`는 gstack-cso 기본 정책상 스냅샷 제외되어 수동 정적 보안 감사로 보완함.

## 차분 재점검 (`10d733e..ad58091` · 2차, `ad58091..e6716b8` · 3차)

- **2차 gstack-cso 실행 ID:** `1796210807090-cfabb9ad7e28eb4f` (`10d733e..ad58091`)
- **3차 gstack-cso 실행 ID:** `1796211259357-1b2fab0525a4e746` (`ad58091..e6716b8`)
- **결과:** 신규 보안 결함 없음 (`PASS`). `resolveBunBin()`이 `.cmd`/`.bat`가 아닌 실제 `bun.exe`/`bun`만 반환하고 `shell: false`를 유지함을 확인했고, `isDirectExecution()`의 `path.relative` 우선 비교와 `execArgv` 필터링으로 Windows 샌드박스 `EPERM` fail-open 위험이 해소되었음을 확인했다.
