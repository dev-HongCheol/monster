# 06. 실행 환경 · 설정 · 명령어 가이드 (`06-commands-and-env.md`)

> 문서 연결: 이전 `05-module-guide.md`(호출 트리와 독해 지도) → 현재 문서(`06-commands-and-env.md`: 실행 환경·명령어·주의사항) → 다음 `07-next-step-bridge.md`(다음 작업 연결 지점).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 실행 환경과 도구 버전

| 항목 | 버전 / 기준 | 용도 |
|---|---|---|
| **Cocos Creator** | `3.8.8` (3.8 LTS) | 게임 에디터, 씬/프리팹 편집, `.meta` 생성, 웹/PC 빌드 |
| **TypeScript** | `5.8.2` | 정적 타입 검사 |
| **Node.js** | `v20.0.0+` 권장 | 테스트, 워크플로 CLI, `tools/**/*.ts` 실행 |
| **pnpm** | `10.15.1` (`packageManager` 고정) | 패키지 관리 및 스크립트 실행 |
| **Vitest** | `^3.2.3` | 단위 테스트 실행 (`environment: 'node'`) |
| **Biome** | `^2.4.15` | 린트·포맷팅 |
| **Husky + lint-staged** | `^9.1.7` / `^17.0.5` | 커밋 시 스테이징 파일 `biome check --write` |
| **Python 3.12** | `py` | `tools/ui/make_font_subset.py`, `tools/web/serve_nocache.py`, Blender 보조 |
| **Blender / VRoid Studio** | `docs/development/spec/ops-environment.md` 참조 | 플레이어 3D 마스터 층별 아틀라스 굽기 |

> **환경변수 파일 참고:** 저장소 루트에 `.env` 파일이 존재할 수 있다. 이 학습 문서는 보안 원칙상 **환경변수 값과 키를 일절 기록하지 않는다.**

---

## 2. 핵심 설정 파일 역할

### 2.1 `package.json`
```json
{
  "scripts": {
    "wf": "node .claude/workflow.mjs",
    "typecheck": "node .claude/typecheck.mjs",
    "test": "vitest",
    "test:run": "vitest run",
    "prepare": "husky",
    "format": "biome format --write .",
    "lint": "biome lint .",
    "check": "biome check ."
  },
  "packageManager": "pnpm@10.15.1",
  "lint-staged": {
    "*.{ts,tsx,js,jsx,mjs,cjs,json}": "biome check --write --no-errors-on-unmatched"
  }
}
```

### 2.2 `vitest.config.ts`
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
```
- Cocos DOM 없이 Node 환경에서 `tests/game/`, `tests/docs/`, `tests/tools/`, `tests/workflow/` 전부를 실행한다.

### 2.3 `biome.json`
```json
{
  "files": {
    "includes": ["**", "!**/.claude/hooks", "!**/.claude/*.mjs", "!**/.claude/*.json"]
  },
  "formatter": {
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100
  },
  "javascript": {
    "formatter": {
      "quoteStyle": "single",
      "trailingCommas": "all",
      "semicolons": "always"
    }
  }
}
```
- `.claude/hooks`, `.claude/*.mjs`, `.claude/*.json`은 Biome 대상에서 제외된다.

### 2.4 타입체크 설정 이원화 (`tsconfig.tests.json` vs `game/tsconfig.json`)

| 파일 | 검사 대상 | 프레시 클론 동작 | 중요한 옵션 |
|---|---|---|---|
| `tsconfig.tests.json` | `tests/**`, `.claude/lib/**/*.mjs`, `.claude/typecheck.mjs`, `.agents/hooks/**/*.mjs`, `tools/**/*.ts`, `logic/**`, `data/**` | **항상 동작** (`game/temp/` 불필요) | `strict: true`, `noEmit: true`, `allowJs: true`, `allowImportingTsExtensions: true`, `types: ["node"]` |
| `game/tsconfig.json` | `game/assets/scripts/**` 전체 (`**/*.test.ts` 제외) | Cocos가 만든 `game/temp/tsconfig.cocos.json` 필요 | `extends: ./temp/tsconfig.cocos.json`, `lib: ["ES2017", "DOM", "DOM.Iterable"]`, `skipLibCheck: true` |

### 2.5 `game/package.json`
```json
{
  "name": "game",
  "uuid": "98f03703-ab4c-4887-b279-7d2524121f37",
  "creator": {
    "version": "3.8.8"
  }
}
```

---

## 3. 자주 쓰는 명령어

### 3.1 설치·실행·테스트·정적 검사
```powershell
# 의존성 설치
pnpm install

# 전체 테스트 1회 실행
pnpm test:run

# 단일 테스트 파일 실행 (경량 출력)
pnpm exec vitest run tests/game/player/PlayerIframe.test.ts --reporter=dot

# 타입 체크 (cc 비의존 + 가능 시 전체)
pnpm typecheck

# 린트 / 포맷 검사
pnpm check
pnpm format

# Cocos 에디터 실행
# Cocos Dashboard → Add → 저장소 안의 game/ 폴더 선택 → 3.8.8로 열기
# menu.scene 또는 main.scene 실행 후 상단 Play 버튼
```

### 3.2 워크플로 CLI (`pnpm wf` = `node .claude/workflow.mjs`)
```powershell
# 현재 단계·적용 검사 확인
node .claude/workflow.mjs status

# 현재 또는 특정 단계 절차 보기
node .claude/workflow.mjs steps
node .claude/workflow.mjs steps implementation

# 정본/링크/메타/QA 검사
node .claude/workflow.mjs check-links
node .claude/workflow.mjs check-docs
node .claude/workflow.mjs check-meta
node .claude/workflow.mjs check-qa

# 통합 검증 (1줄 요약 — typecheck + lint + test)
pnpm wf verify
```

### 3.3 로컬 무캐시 웹 서버 (아트 보드 확인 등)
```powershell
# Windows
py -3 tools/web/serve_nocache.py . 8091
# 예: http://127.0.0.1:8091/tools/art/enemy-board.html
```

---

## 4. Windows PowerShell & 배포 주의사항

1. **PowerShell 5.1 문법:** 명령어 연결 시 `&&` 대신 `;`를 사용하고, POSIX 명령(`rm -rf`, `grep`, `head`) 대신 PowerShell cmdlet을 쓴다.
2. **줄 끝(EOL) 정책:** `.gitattributes`가 `* text=auto eol=lf`를 강제하며, `tests/docs/EolPolicy.test.ts`가 git 인덱스에 CRLF가 섞이지 않았는지 검사한다.
3. **워크트리와 `game/temp/tsconfig.cocos.json`:** 새 git 워크트리에는 gitignore된 `game/temp/`가 없어 `game/tsconfig.json` 기반 전체 타입체크가 실패할 수 있다(백로그 `F118` 참고).
4. **itch.io 웹 빌드 규칙 (`docs/development/spec/ops-build.md`):**
   - `web-desktop`이 아니라 **`web-mobile`** 플랫폼으로 빌드한다(`web-desktop`은 제목/푸터/고정 크기를 추가해 iframe 임베드와 포커스 관리에 불리).
   - ZIP 한도: 파일 수 `1,000`개, 압축 해제 용량 `500MB`, 단일 파일 `200MB`, 경로 길이 `240`자.
5. **에셋 `.meta` 주의:** `game/assets/` 아래 `.meta`는 AI가 만들거나 고치지 않고 Cocos 에디터에서만 생성한다.
