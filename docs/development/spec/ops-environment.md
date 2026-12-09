# 개발 환경 설정 가이드

> 새 장비에 뭘 까나

- **최초 작성:** 2026-05-21
- **상태:** CONFIRMED
- **이력:** 2026-12-10 — v0.1 실체 싱크: §3 · §5의 superpowers 플러그인 ID 불일치를 해소하고, §7 디자인 · 아트 파이프라인 도구 안내를 신설했으며, 하단 폐기 워크플로를 현행 `pnpm wf` 7단계와 조건부 스킬 라우팅 포인터로 교체했다. · 2026-12-05 — Antigravity(Gemini) 공존 설치(gstack `--host agy`·Windows `node_modules` 정션·`skills-disabled/` 다이어트, `agy plugin import claude`, Context7 3.8 고정 ID 및 Streamable HTTP, `.agents/` 프로젝트 설정)를 추가했다. · 2026-11-30 — Codex에서 Context7 연결을 확인하는 방법과 매뉴얼 조회 예시를 갱신했다. · 2026-08-13 — `spec/`으로 이전(`environment-setup.md` → `ops-environment.md`)

---

새 장비에서 이 프로젝트를 시작할 때 필요한 도구를 설치 순서대로 적는다.

---

## 설치 순서 요약

```
1. Claude Code 설치 (+ Antigravity 공존 시 Antigravity CLI(`agy`) 함께 설치)
2. gstack 설치 (Claude: `./setup --team` / Antigravity: `./setup --host agy --no-browser`)
3. superpowers 플러그인 활성화 (Claude 설치 후 Antigravity는 `agy plugin import claude`)
4. Context7 MCP 등록 (Claude: `~/.claude.json` / Antigravity: `~/.gemini/config/mcp_config.json`)
5. 에이전트 재시작
6. (선택) gbrain → 레포 의미 검색. 별도 문서 참고
7. (선택) 디자인 · 아트 파이프라인 도구 → Blender · VRM Add-on · VRoid Studio · rembg · fonttools/ots (§7)
```

---

## 1. Claude Code 및 Antigravity CLI

```bash
npm install -g @anthropic-ai/claude-code
```

Antigravity(Gemini)를 함께 쓰는 장비에서는 공식 배포 경로로 `agy` CLI를 설치한다(`agy --version`으로 확인). `superpowers` 가져오기(§3)가 Claude Code 로컬 플러그인 캐시를 사용하므로 Claude Code를 먼저 설치한다.

---

## 2. gstack

Claude Code의 제품 워크플로우 스킬 모음 (기획 리뷰, QA, 보안, 배포 등).

```bash
mkdir -p ~/.claude/skills
git clone --depth 1 https://github.com/garrytan/gstack.git ~/.claude/skills/gstack
cd ~/.claude/skills/gstack && ./setup --team
```

> `--team` 옵션은 Claude Code 세션 시작 시 gstack을 자동 업데이트하는 훅을 `~/.claude/settings.json`에 등록한다. 단독 작업이라 자동 업데이트가 불필요하면 `./setup`만 실행.
>
> 사전 요구사항: `bun` (`npm i -g bun`), Git Bash 또는 WSL bash. PowerShell에서는 `./setup` 직접 실행이 안 되므로 Git Bash로 실행한다.

설치 확인: Claude Code 재시작 후 `/browse`, `/office-hours` 등 gstack 스킬이 노출되는지 확인.

### Antigravity(Gemini) 호스트 설치 및 스킬 다이어트

Antigravity에서는 같은 `gstack` 클론에서 호스트 전용 설치만 한 번 더 실행한다(Git Bash 기준).

```bash
cd ~/.claude/skills/gstack && ./setup --host agy --no-browser
```

- **Windows `gstack-browse` 정션 연결(1회):** `setup --host agy`가 런타임 루트에 `node_modules`를 연결하지 않아 `gstack-browser-ensure`가 실패할 수 있다. PowerShell에서 디렉터리 정션을 한 번 연결하면 `BROWSER_OK`로 통과한다.
  ```powershell
  New-Item -ItemType Junction -Path "$HOME\.gemini\antigravity-cli\skills\gstack\node_modules" -Target "$HOME\.claude\skills\gstack\node_modules"
  ```
- **스킬 다이어트(권장):** 매 턴 로드되는 스킬 메타데이터 토큰을 줄이려면 `gstack-cso`·`gstack-browse`·`gstack` 루트만 활성 경로(`~/.gemini/antigravity-cli/skills/`)에 남기고, 나머지 미사용 스킬은 삭제 대신 인접 폴더(`~/.gemini/antigravity-cli/skills-disabled/`)로 옮겨 보관한다. 필요할 때 해당 폴더만 원래 위치로 되돌리면 즉시 복원된다.

---

## 3. superpowers

구현 방법론 플러그인 (TDD, 병렬 worktree 개발 등).

### Windows 설치 (확인됨: Windows 11, Git Bash)

공식 마켓플레이스 설치를 기본으로 쓴다. 터미널에서:
```bash
claude plugin install superpowers@claude-plugins-official
```

별도 마켓플레이스(`obra/superpowers-marketplace`)를 직접 추가해 설치할 때는 아래 순서를 따르며, 이 경우 §5 `~/.claude/settings.json`의 `enabledPlugins` 키도 설치한 마켓플레이스 ID(`superpowers@superpowers-marketplace`)와 일치해야 한다.
```bash
claude plugin marketplace add obra/superpowers-marketplace
claude plugin install superpowers@superpowers-marketplace
```

**중요: 설치 후 Claude Code 재시작 필수**

### 설치 확인

Claude Code 재시작 후, 다음 스킬이 사용 가능하면 정상:

| 스킬 | 사용 시점 |
|------|-----------|
| `superpowers:test-driven-development` | 코드 작성 시 TDD (RED-GREEN-REFACTOR) |
| `superpowers:executing-plans` | 계획 승인 후 태스크 단위 실행 |
| `superpowers:brainstorming` | 복잡한 기능 분해 |
| `superpowers:dispatching-parallel-agents` | 여러 worktree 병렬 구현 |
| `superpowers:verification-before-completion` | 브랜치 완료 전 검증 |

위 스킬들은 상시 의무가 아니라 필요한 작업에만 조건부로 호출한다. 호출 기준은 [`ops-skill-routing.md`](ops-skill-routing.md)가 정본이다.

### Antigravity 플러그인 가져오기

Claude Code에 `superpowers`를 먼저 설치한 뒤, Antigravity에서 아래 명령으로 플러그인을 가져온다.

```bash
agy plugin import claude
```

가져오기 직후 `superpowers`의 `SessionStart` 훅에서 `protojson` 경고가 보일 수 있으나 스킬 실행에는 영향이 없다. Antigravity에서의 조건부 호출 기준은 [`ops-skill-routing.md`](ops-skill-routing.md)를 따른다.

---

## 4. Context7 MCP

Cocos Creator 공식 문서를 실시간 조회하는 MCP 서버. **Cocos 관련 작업 시 AI가 훈련 데이터 대신 공식 문서를 참조하게 한다.**

### 설치

`~/.claude.json`의 `mcpServers`에 추가:

```json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

`~/.claude.json`에 `mcpServers` 키가 없으면 새로 추가, 있으면 merge.

### Antigravity 설정 (Streamable HTTP)

Antigravity에서는 원격 Streamable HTTP 엔드포인트(`https://mcp.context7.com/mcp`)를 `~/.gemini/config/mcp_config.json`에 등록한다.

```bash
agy mcp add context7 https://mcp.context7.com/mcp
agy mcp list
```

### 가격

- Free: 월 1,000 API 호출 (개인 프로젝트 수준으로 충분)
- 회원가입 불필요, npx로 바로 실행

### 사용되는 Cocos 문서 소스

| ID | 내용 |
|----|------|
| `/websites/cocos_creator_manual_en/3.8` | Creator 3.8 영문 매뉴얼 고정 ID(Antigravity·Claude 공용). 구 ID(`/websites/cocos_creator_3_8_manual_en`)는 404를 반환하므로 쓰지 않는다 |
| `/websites/cocos_creator_manual_en` | 영문 매뉴얼 전체. 응답의 출처 URL에서 Creator 버전을 확인한다 |
| `/cocos/cocos-engine` | Cocos Engine v3.8.8 소스 |

### 설치 확인

Codex CLI를 쓰는 장비에서는 `codex mcp add context7 -- npx -y @upstash/context7-mcp`로 사용자 계정에 서버를 등록한다. `codex mcp list`에서 활성 상태를 확인한 뒤 새 Codex 세션을 연다. Cocos 작업 전에 Context7이 연결된 세션에서 `resolve-library-id`로 Cocos Creator를 찾고, 반환된 ID로 `query-docs`에 작업 주제를 질의한다. 예를 들어 Canvas 컴포넌트를 물으면 [Creator 3.8 공식 매뉴얼](https://docs.cocos.com/creator/3.8/manual/en/ui-system/components/editor/canvas.html)이 출처로 나오는지 확인한다. 등록 또는 조회에 실패하면 Cocos 작업에 들어가기 전에 연결을 복구한다.

---

## 5. 프로젝트 설정 파일

### ~/.claude/settings.json (글로벌)

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "/Users/<username>/.claude/skills/gstack/bin/gstack-session-update"
          }
        ]
      }
    ]
  },
  "alwaysThinkingEnabled": true,
  "enabledPlugins": {
    "superpowers@claude-plugins-official": true
  }
}
```

`<username>` 부분을 실제 사용자명으로 변경한다. `obra/superpowers-marketplace`에서 직접 설치했다면 `enabledPlugins`의 키도 `superpowers@superpowers-marketplace`로 맞춘다(§3).

### .claude/settings.json 및 Antigravity 프로젝트 설정 (프로젝트, git 관리)

`.claude/settings.json`, `GEMINI.md`, `.geminiignore`, `.agents/hooks.json`, `.agents/hooks/*.mjs`는 이미 레포에 포함되어 있으므로 새 장비에서 별도 복사할 필요가 없다.

### git blame 무시 목록 (새 장비마다 한 번)

```bash
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

`.git-blame-ignore-revs`는 **내용은 안 바꾸고 형식만 바꾼 커밋**을 담는다(현재는 줄 끝 재정규화 하나). 그 커밋들을 건너뛰지 않으면 재정규화된 문서에서 `git blame`이 모든 줄에 대해 그 커밋을 가리켜, "이 줄이 왜 이렇게 됐나"를 되짚는 경로가 끊긴다.

**설정이 필요한 이유는 이 값이 커밋되지 않기 때문이다.** GitHub는 저장소 루트의 그 파일을 자동으로 읽지만 로컬 git은 안 읽으므로, 웹에서는 멀쩡한 blame이 로컬에서만 재정규화 커밋으로 덮인다.

---

## 6. gbrain — 레포 의미 검색 (선택)

문서와 코드를 의미 기반으로 검색한다. 찾으려는 대상의 정확한 단어를 모를 때 `grep`이 못 찾는 것을 찾는 용도이고, 임베딩을 로컬에서 돌리므로 비용도 외부 전송도 없다.

필수는 아니다. 설치하지 않아도 이 프로젝트의 모든 작업이 그대로 굴러간다.

설치·색인·MCP 연결 절차와 윈도우에서 겪는 함정은 [`ops-gbrain.md`](ops-gbrain.md)가 정본이다.

---

## 7. 디자인 · 아트 파이프라인 도구 (선택)

코드 작업만 하는 장비에서는 설치하지 않아도 된다. 3D 플레이어 층별 굽기, 적 이미지 배경 제거, UI 폰트 서브셋 생성을 직접 돌릴 때만 필요한 도구를 설치한다.

| 도구 | 용도 | 설치 · 실행 정본 |
|---|---|---|
| **Blender 4.2~5.2 + VRM Add-on for Blender** | 플레이어 3D 마스터(`.vrm`) 층별 굽기와 아틀라스 패킹 | 버전 범위 · 애드온 고정 · 실행 계약은 [`tools/blender/README.md`](../../../tools/blender/README.md) |
| **VRoid Studio** | 플레이어 3D 마스터(`.vrm`) 제작과 의상 편집 | 이용 조건과 VRM 메타 값은 [`ops-licensing.md`](ops-licensing.md) §2.2 |
| **Python `rembg[cpu,cli]` + `isnet-anime`** | 적 2D 이미지의 로컬 배경 제거(모델 이름 필수 지정) | 사용 절차와 상업 모델 주의는 [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §6.5 · [`ops-licensing.md`](ops-licensing.md) §2 |
| **Python 3.12 + `fonttools` + `opentype-sanitizer`** | UI 서브셋 TTF 생성과 OTS 무결성 검증 | 재현 버전 조합과 `tools/ui/make_font_subset.py` 옵션은 [`tools/README.md`](../../../tools/README.md) |

---

## gstack 주요 커맨드

아래 gstack 커맨드는 상시 파이프라인이 아니라 필요할 때 선택 호출하는 보조 도구다. 단계별 호출 조건은 [`ops-skill-routing.md`](ops-skill-routing.md)를 따른다.

### 기획 · 전략

| 커맨드 | 설명 |
|--------|------|
| `/office-hours` | 제품 아이디어를 핵심 질문으로 파고들기 |
| `/plan-ceo-review` | 전략적 관점에서 범위와 방향 검토 |
| `/plan-eng-review` | 엔지니어링 아키텍처 검토 |
| `/autoplan` | 전체 구현 계획 자동 생성 |

### 구현 · 리뷰

| 커맨드 | 설명 |
|--------|------|
| `/review` | 코드 변경사항 검토 |
| `/cso` | OWASP + STRIDE 보안 감사 |
| `/investigate` | 버그 근본 원인 디버깅 |

### QA · 배포

| 커맨드 | 설명 |
|--------|------|
| `/qa <URL>` | 스테이징 URL에서 브라우저 QA 테스트 |
| `/ship` | PR 생성 및 배포 준비 |
| `/land-and-deploy` | PR 머지 및 배포 |

### 유틸리티

| 커맨드 | 설명 |
|--------|------|
| `/browse <URL>` | 웹 브라우징 및 정보 추출 |
| `/retro` | 엔지니어링 회고 |
| `/gstack-upgrade` | gstack 최신 버전 업그레이드 |

---

## 기본 워크플로우

이 프로젝트의 모든 코드 · 문서 변경은 `pnpm wf` 7단계 상태 머신을 따른다. 단계별 세부 절차와 게이트 조건은 [`../workflow/README.md`](../workflow/README.md)가 정본이며, 상태 변경은 반드시 `pnpm wf <command>` CLI로만 수행한다.

```
planning → qa-setup → implementation → verification → user-verification → pr-ready → done
```

- **단계 확인과 절차 조회:** 현재 상태는 `pnpm wf status`, 단계 절차는 `pnpm wf steps [phase]`로 본다.
- **사람 게이트:** 사용자가 `기획시작` · `계획 승인` · `PR 승인` · `리워크`를 지시하면 에이전트가 해당 전이 명령을 실행한다.
- **문서 · 설계 변경:** `game/**`와 신규 테스트 변경이 없는 PR도 동일한 `pnpm wf` 경로를 타며, `qa-setup`에서 `skip-test` · `skip-qa`를 적용한다.
- **gstack · superpowers 조건부 호출:** 상시 파이프라인 대신 불확실한 기획 · 보안 변경 · 반복 버그 같은 조건이 맞을 때만 호출한다. 매핑과 판단 기준은 [`ops-skill-routing.md`](ops-skill-routing.md)를 따른다.
