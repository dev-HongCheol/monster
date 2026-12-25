# gbrain 원격 HTTP MCP 전환 보안 점검 기록 (`gbrain-remote-mcp-cutover`)

- **작성일:** 2026-12-25
- **브랜치:** `feat/gbrain-remote-mcp-cutover`
- **점검 범위:** `617c6070e257f0127be7e6844f5d27fe00edd5b6..49ea3d709a1c5eefb7277cf68d6948fc16eb1fcb`
- **`gstack-cso` 실행 ID:** `1798190811419-c94f50a95f4a2002` (`status: finished`, `completeness: partial`)

## 1. 점검 방법과 스냅샷 제약

`gstack-cso` 정적 감사(`--diff --base 617c6070e257f0127be7e6844f5d27fe00edd5b6`)는 스냅샷 보호 정책에 따라 `.agents/hooks/**`, `.claude/**`, `CLAUDE.md`, `GEMINI.md`를 자동 제외했다(`excluded: host dependencies, metadata, state, or agent configuration`). 이 때문에 도구 보고서의 완료 상태는 `partial`이다.

자동 제외된 훅·지침 파일과 삭제된 스크립트는 아래 수동 정적 보안 검토와 테스트 회귀망으로 교차 확인했고, 이후 GPT 독립 코드 리뷰 결과와 함께 대조한다.

## 2. 점검 결과 요약

**확정 취약점 0건 (Critical 0 · Important 0 · Minor 0).**

- **공격 표면 축소:** 프로세스 종료(`taskkill`/`process.kill`)와 외부 CLI 실행을 포함하던 `.claude/lib/gbrain-sync.mjs`를 삭제했다.
- **자동 승인 화이트리스트 축소:** `.agents/hooks/human-gates-agy.mjs`에서 `gbrain-sync.mjs` 자동 승인 분기를 제거해 화이트리스트를 4종에서 3종으로 줄였다.
- **로컬 잠금·프로세스 조회 제거:** `.agents/hooks/session-check-agy.mjs`에서 로컬 PGLite 잠금 파일 파싱과 `process.kill(pid, 0)` 호출을 제거했고, 기존 `phase` 정화·`gstack` 점검·실행 모드 판별 불가는 그대로 유지했다.
- **테스트 헬퍼 경로 경계:** `tests/workflow/helpers/WfAgyHooks.ts`의 `extraHomeFiles` 옵션은 `assertPathWithinSandbox(fakeHome, path.join(fakeHome, relPath))`를 통과해 `..` 이탈·외부 링크·끊어진 링크를 차단한다.
- **보안 회귀 이관:** `tests/workflow/AgyHumanGatePolicy.test.ts`에서 외부 junction/심볼릭 링크 차단 보안 회귀 테스트를 `.claude/workflow.mjs` 대상으로 이관해 `hasExactRepoScript` 실경로 검증 회귀망을 보존했다.
- **비밀값 및 운영 식별자 노출 점검:** 변경된 문서·테스트·훅 diff에 원격 서버 도메인, 계정명, SSH 별칭, 내부 포트, 서버 경로, OAuth 자격 증명·액세스 토큰이 포함되지 않았다.
