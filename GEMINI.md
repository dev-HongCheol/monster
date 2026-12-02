@[Project Guidelines](CLAUDE.md)

## Antigravity 환경 보정

1. **Windows `gstack-*` bash 스니펫 실행:** PowerShell 기본 셸에서는 bash 구문이 실패하므로 Git Bash(`& "C:\Program Files\Git\bin\bash.exe" -lc '...'`)로 실행한다.
2. **스킬 문서 도구명 대응:** 스킬 안내에 IDE 기준 도구명이 나오면 CLI 도구로 바꿔 호출한다 — `view_file` → `read_file`, `write_to_file` → `write_file`, `replace_file_content` → `edit_file`, `subagent_type:"Plan"` → `invoke_subagent("research")`.
3. **Context7 Cocos 3.8 조회:** Cocos Creator 3.8 공식 매뉴얼 라이브러리 ID는 `/websites/cocos_creator_manual_en/3.8`이며, `resolve-library-id` → `query-docs` 순으로 조회한다.
4. **`gbrain` MCP 미연결 경고:** 현재 세션에 `gbrain` MCP 도구가 연결되지 않았으면 첫 응답 최상단에 `> [!CAUTION]` 경고 배너를 출력해 사용자가 타 세션 잠금 점유나 연결 누락을 즉시 인지하게 한다.
5. **터미널 샌드박스 라우팅 (헛시도 방지):**
   - **샌드박스 유지(무확인):** `git` 읽기(`status`·`log`·`diff`·`branch --show-current`)와 `node .claude/workflow.mjs` 순수 조회·전이(`status`·`steps`·`check-meta`·`check-qa`·`check-docs`·`approve-plan`·`skip-test`·`skip-qa`·`invalidate`·`rework`·`canon*`·`pr-done`, 미완결 `pass`)는 `pnpm wf` 대신 `node .claude/workflow.mjs`로 샌드박스 안에서 실행한다.
   - **Windows 전용 바로 `BypassSandbox: true`:** `pnpm ...`, `tsc`·`vitest`·`biome`, 검증·git 쓰기 포함 `wf`(`start`·`ready-impl`·`start-verification`·`verify`·마지막 `pass`·`approve-pr`·`check-links`), 로컬 `git` 쓰기(`checkout`·`switch`·`add`·`commit`·`merge`·`stash`), Git Bash(`bash.exe`).
   - **OS 공통 바로 `BypassSandbox: true`:** 원격 `git`(`push`·`pull`·`fetch`), `gh pr ...`, `gstack-cso-launcher[.exe]`, `node .claude/lib/gbrain-sync.mjs`.
