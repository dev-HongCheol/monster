# Antigravity 공존 코어 하네스 정적 보안 점검

- **검토 범위:** `.agents/hooks.json`, `.agents/hooks/gate-scripts-agy.mjs`, `.agents/hooks/human-gates-agy.mjs`, `.agents/hooks/session-check-agy.mjs`, `.claude/hooks/gate-scripts.mjs`, `.claude/lib/change-set.mjs`, `GEMINI.md`, `.geminiignore`, `tsconfig.tests.json`, `tests/workflow/helpers/WfSandbox.ts`
- **기준 커밋:** `8822789efb158e4d7c4029306ec036029ba4f6a1`
- **최종 구현 커밋:** `13a487e6246e8a533f7046a4c5df66dae35e4d9a`
- **gstack-cso 실행 ID:** `1796106625086-0c42b773ad624c91`

## 발견된 문제

No supported findings in the assessed scope. (탐지된 취약점 0건)

## 최종 결과

오프라인 `gstack-cso` 정적 점검(`--diff --base 8822789efb158e4d7c4029306ec036029ba4f6a1 --offline`)으로 커밋 `2c74083` · `b522cad` · `13a487e`의 전체 diff를 OWASP Top 10:2025, ASVS v5.0.0, STRIDE, Agentic/Hook 보안 관점에서 검토했다.

- `gate-scripts-agy.mjs`: 입력 JSON 파싱 실패 및 상태 파일 누락·손상 시 fail-closed(`deny`), 허용 시 빈 stdout(`""`)으로 권한 프롬프트 우회 방지, `.claude/hooks/gate-scripts.mjs`와 상호 잠금 확인.
- `human-gates-agy.mjs`: 사람 승인 4종 명령에 `force_ask` 강제, 파싱 실패 시 `force_ask` 폴백, 일반 명령(`start-verification` 포함) 빈 stdout 통과, 정규식 치명적 백트래킹 없음 확인.
- `session-check-agy.mjs`: 외부 셸 호출 없음, 홈 경로·파일명 하드코딩으로 경로 탈출 불가, `.gbrain-lock` PID는 양의 안전 정수만 허용해 `process.kill(pid, 0)` 오남용 차단.
- `WfSandbox.ts`: 고정 훅 스크립트만 `shell: false`로 실행하며 임시 폴더 생성을 샌드박스 경계 내부로 제한.
- 비밀값·자격증명·외부 네트워크 호출·의존성 변경 없음.

Windows 호스트에 Docker가 설치되지 않아 컨테이너 기반 스캐너(`gitleaks`, `osv`, `semgrep`, `zizmor`, `trivy`, `schemathesis`)와 바이너리 파일은 미실행 상태이므로 `gstack-cso` 보고서는 `partial`로 기록됐다.

## 차분 재점검 (`13a487e..f4b740d`)

- **기준 커밋:** `13a487e6246e8a533f7046a4c5df66dae35e4d9a`
- **최종 구현 커밋:** `f4b740d84c18ebd653a0732103cf79db090dce4c`
- **gstack-cso 실행 ID:** `1796108205780-5d999618bfc676d2`
- **결과:** No supported findings in the assessed scope. (신규 취약점 0건, `partial` — 호스트 Docker 미설치 동일)
- **검토 내용:** `gate-scripts-agy.mjs` 빈 `Path` 폴백 및 심볼릭 링크 실경로 정규화(`canonicalizePath`), `human-gates-agy.mjs` 우회 보강 정규식, `session-check-agy.mjs` 디렉터리 락(`.gbrain-lock/lock`) 및 제품 폴더 화이트리스트(`antigravity-cli|antigravity|antigravity-ide`), `WfSandbox.ts` `path.resolve` 경계 검사에서 신규 취약점·비밀값 노출 없음 확인.
