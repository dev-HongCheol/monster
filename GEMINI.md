@[Project Guidelines](CLAUDE.md)

## Antigravity 환경 보정

1. **Windows `gstack-*` bash 스니펫 실행:** PowerShell 기본 셸에서는 bash 구문이 실패하므로 Git Bash(`& "C:\Program Files\Git\bin\bash.exe" -lc '...'`)로 실행한다.
2. **스킬 문서 도구명 대응:** 스킬 안내에 IDE 기준 도구명이 나오면 CLI 도구로 바꿔 호출한다 — `view_file` → `read_file`, `write_to_file` → `write_file`, `replace_file_content` → `edit_file`, `subagent_type:"Plan"` → `invoke_subagent("research")`.
3. **Context7 Cocos 3.8 조회:** Cocos Creator 3.8 공식 매뉴얼 라이브러리 ID는 `/websites/cocos_creator_manual_en/3.8`이며, `resolve-library-id` → `query-docs` 순으로 조회한다.
4. **`gbrain` MCP 미연결 경고:** 현재 세션에 `gbrain` MCP 도구가 연결되지 않았으면 첫 응답 최상단에 `> [!CAUTION]` 경고 배너를 출력해 사용자가 타 세션 잠금 점유나 연결 누락을 즉시 인지하게 한다.
