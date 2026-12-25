# gbrain 셋업과 색인 운영 — 레포 의미 검색

> 레포를 의미로 검색하려면 무엇을 깔고 색인을 언제 갱신하나

- **최초 작성:** 2026-07-25
- **상태:** CONFIRMED

---

이 레포의 문서와 코드를 의미 기반으로 검색하기 위한 gbrain 설치·색인·연결 절차다. grep이 못 하는 검색, 즉 **찾으려는 대상의 정확한 단어를 모를 때** 답을 찾는 것이 목적이다. 임베딩을 로컬에서 돌리므로 비용이 들지 않고 코드가 외부로 나가지 않는다.

설치 스킬은 gstack에 동봉돼 있으나(`~/.claude/skills/gstack/setup-gbrain`), 이 문서는 그 스킬이 윈도우에서 막히는 지점을 우회한 실제 절차를 설명한다.

---

## 1. 무엇이 설치되는가

세 덩어리이고 서로 역할이 다르다.

| 구성 요소 | 역할 | 위치 | 크기 |
|---|---|---|---|
| gbrain CLI | 색인·검색 엔진, MCP 서버 | `~/gbrain` | 391 MB |
| Ollama + 임베딩 모델 | 텍스트를 벡터로 바꾸는 로컬 모델 | Ollama 기본 경로 | 1.2 GB |
| 브레인 (PGLite) | 벡터와 페이지가 저장되는 로컬 DB | `~/.gbrain` | 128 MB |

합계 약 1.7 GB이고 전부 로컬이다. 외부 서비스 계정도 API 키도 필요 없다.

## 3. 왜 이 구성인가

### 3.1 임베딩은 로컬로 — 비용과 유출을 동시에 없앤다

gbrain은 임베딩 제공자를 16종 지원하고 그중 셋이 로컬이다(Ollama, llama.cpp, LiteLLM 프록시). 유료 제공자는 100만 토큰당 0.02~0.18달러이고, 무엇보다 **색인할 때마다 레포 코드가 그 제공자로 전송된다.** 이 프로젝트는 상업 배포를 염두에 두고 있어 그 전송을 기본값으로 삼을 이유가 없다.

로컬을 골라도 검색 품질에서 잃는 것이 크지 않다. 대표 질의 세 건이 전부 정답 문서를 0.84~0.90으로 최상위에 놓았고, 그중 하나는 grep으로는 아예 도달할 수 없는 질문이었다(2026-07-25 실측). 나중에 품질이 부족하다고 판단되면 유료 모델로 갈아탈 수 있다 — 단 그때 전체 재색인이 필요하다(§3.3).

### 3.2 모델은 `snowflake-arctic-embed2` — 한국어 때문이다

Ollama 레시피의 기본값은 `nomic-embed-text`(768차원)인데 영어 중심이다. 이 레포는 **문서가 대부분 한국어로 작성돼 있어** 영어 전용 임베더를 쓰면 검색 품질이 떨어진다.

`snowflake-arctic-embed2`는 다국어를 겨냥한 모델이고 1024차원이며 1.2 GB로 가볍다. 더 큰 `qwen3-embed-8b`(4096차원)도 후보였으나, 1024차원으로도 정답 문서를 최상위로 집는 것을 확인했고 8B는 맥북 같은 저사양 장비에서 색인이 무거워진다.

### 3.3 브레인은 PGLite 로컬 — 다만 모델을 나중에 바꾸기 어렵다

PGLite는 로컬 파일 하나로 끝나 계정도 네트워크도 필요 없다. 대신 브레인은 **한 장비에 하나**이므로 여러 장비가 같은 색인을 공유하려면 Supabase나 원격 MCP로 가야 한다(이 문서 범위 밖).

주의할 제약이 하나 있다. **임베딩 모델은 브레인당 고정이다.** `gbrain config set embedding_model`은 거부되는데, 차원이 바뀌면 DB 컬럼 폭이 달라지기 때문이다. 바꾸려면 `gbrain reinit-pglite` 또는 `gbrain retrieval-upgrade --to <모델> --reindex`로 **전체를 다시 색인**해야 한다. 그래서 처음 고르는 모델이 사실상 굳는다.

---

## 4. 다른 장비에서 재현하는 절차

아래 명령은 Git Bash 기준이다. `<레포>`는 이 프로젝트를 클론한 절대 경로로 바꿔 읽는다(예: `F:/work/monster`).

### 4.0 전제 조건 확인

```bash
bun --version    # 없으면 설치 필요
git --version
node --version
```

`bun`이 없으면 공식 설치를 권한다(`irm bun.sh/install.ps1|iex`). npm으로 깔아도 동작하지만 §5.1의 함정을 만난다.

### 4.1 gbrain CLI 설치

```bash
~/.claude/skills/gstack/bin/gstack-gbrain-install
```

이 스크립트가 `github.com/garrytan/gbrain`를 `~/gbrain`에 클론하고 `bun install` + `bun link`까지 한다. 윈도우에서는 gbrain의 postinstall 스크립트가 실패하는 것을 알고 `--ignore-scripts`로 우회하는 분기가 들어 있다.

마지막에 `cannot read version from package.json (install may be broken)` 경고가 뜰 수 있는데 **무시해도 된다.** `package.json`에 버전이 멀쩡히 있고 설치 스크립트의 파싱만 어긋난 것이다. 아래로 확인한다.

```bash
bun ~/gbrain/src/cli.ts --version     # gbrain 0.42.66.0
```

### 4.2 Ollama 설치

```powershell
winget install --id Ollama.Ollama --accept-package-agreements --accept-source-agreements --silent
```

설치하면 Ollama가 백그라운드 서비스로 뜨고 `http://localhost:11434`에서 응답한다.

### 4.3 임베딩 모델 받기 + 별칭 만들기

```bash
ollama pull snowflake-arctic-embed2
ollama cp snowflake-arctic-embed2 snowflake-arctic-embed-l-v2
```

두 번째 줄이 반드시 필요하다. gbrain 레시피의 허용 모델 목록에는 `snowflake-arctic-embed-l-v2`로 적혀 있는데 Ollama 라이브러리의 실제 태그는 `snowflake-arctic-embed2`라, 별칭을 만들지 않으면 색인할 때 Ollama가 "그런 모델 없다"고 답한다(§5.3).

차원이 실제로 1024인지, 한국어가 들어가는지 여기서 한 번 확인해 두면 뒤에서 헤매지 않는다.

```powershell
$body = @{ model = "snowflake-arctic-embed-l-v2"; input = "테스트 문장" } | ConvertTo-Json
$r = Invoke-RestMethod -Uri "http://localhost:11434/api/embed" -Method Post -Body $body -ContentType "application/json"
$r.embeddings[0].Count      # 1024가 나와야 한다
```

### 4.4 브레인 초기화

```bash
cd ~/gbrain
bun src/cli.ts init --pglite \
  --embedding-model ollama:snowflake-arctic-embed-l-v2 \
  --embedding-dimensions 1024
```

`--embedding-dimensions`를 반드시 넘긴다. 레시피의 기본 차원은 `nomic-embed-text` 기준 768이라, 생략하면 1024짜리 모델이 768로 잡혀 어긋난다.

초기화가 끝나면 gbrain이 선택 가능한 스킬팩 목록을 보여주며 설치할지 묻는다. **이 용도에는 필요 없으므로 건너뛴다.**

결과 확인:

```bash
cat ~/.gbrain/config.json
```

```json
{
  "engine": "pglite",
  "embedding_model": "ollama:snowflake-arctic-embed-l-v2",
  "embedding_dimensions": 1024
}
```

### 4.5 레포를 소스로 등록

```bash
cd ~/gbrain
bun src/cli.ts sources add monster --path "<레포>" --name "monster repo" --federated
```

**반드시 레포 루트를 지정한다.** `<레포>/docs`처럼 하위 디렉터리를 주면 윈도우에서 경로 포함 판정이 어긋나 색인이 거부된다(§5.2). `--federated`는 이 소스가 기본 검색 대상에 포함된다는 뜻이다.

### 4.6 색인 — 문서와 코드를 따로 돌린다

```bash
cd ~/gbrain
bun src/cli.ts sync --source monster                          # 마크다운
bun src/cli.ts sync --source monster --strategy code --full   # 코드
```

두 번째 줄의 `--full`이 없으면 **아무 일도 일어나지 않는다.** 첫 동기화가 커밋 체크포인트를 남기므로, 코드 동기화가 "변경 없음"으로 판정하고 조용히 끝난다(§5.4).

로컬 임베딩 기준 전체 색인 소요 시간은 문서 1~2분, 코드 1분 안팎이다.

### 4.7 Claude Code에 MCP로 연결

```bash
claude mcp add gbrain --scope local -- bun <홈>/gbrain/src/cli.ts serve
claude mcp list        # gbrain: ... - ✔ Connected
```

`bun`으로 스크립트를 직접 실행하도록 등록하는 이유는 §5.1에 있다. `--scope local`은 이 프로젝트에서만 쓰겠다는 뜻이라 레포에 커밋되지 않고 다른 프로젝트에도 영향이 없다.

**등록 후 Claude Code를 재시작해야 한다.** MCP 서버는 세션이 시작될 때 로드되므로, 재시작 전에는 등록만 되고 도구로는 잡히지 않는다.

### 4.8 Antigravity에 MCP로 연결

Antigravity에서는 아래 명령으로 `~/.gemini/config/mcp_config.json`에 Stdio 서버를 등록한다(`-`로 시작하는 인자가 없으므로 `--` 구분자가 필요 없다).

```bash
agy mcp add gbrain bun <홈>/gbrain/src/cli.ts serve
agy mcp list
```

등록 후 새 Antigravity 세션을 열면 `gbrain` 도구가 지연 로드 방식으로 연결된다. 새 세션에서 `sources_status`를 호출해 `page_count`와 `last_commit`이 반환되면 정상이다.

---

## 5. 알려진 함정

### 5.1 `gbrain` 명령이 실행되지 않는다

`bun link`가 만든 `~/.bun/bin/gbrain.exe`를 실행하면 `bun is not installed in %PATH%`가 뜬다. bun을 **npm으로 설치한 장비**에서 생기는 문제다 — 그 경우 bun 본체가 `AppData/Roaming/npm`에 있는데, 심은 공식 설치 위치인 `~/.bun/bin/bun.exe`를 찾기 때문이다.

우회는 두 가지다. bun을 공식 설치 스크립트로 다시 깔거나, 이 문서처럼 **`bun <경로>/src/cli.ts` 형태로 직접 호출**한다. 후자를 택하면 MCP 등록도 같은 형태로 해야 한다(§4.7).

### 5.2 하위 디렉터리를 소스로 잡으면 색인이 거부된다

`<레포>/docs`를 소스 경로로 주면 이렇게 거부한다.

```
Sync scope F:\work\monster\docs resolves outside git repo F:\work\monster.
Refusing to sync: possible path traversal via --src-subpath.
```

`docs`는 명백히 레포 안인데 밖으로 판정한다. 경로 구분자가 섞이면서(`F:/...`로 입력, 내부는 `F:\...`) 포함 관계 비교가 깨지는 것으로 보인다. 경로 조작 방어 로직이 윈도우에서 오탐하는 것이므로 **레포 루트를 지정해 검사를 아예 타지 않게** 우회한다.

이미 하위 경로로 소스를 만들었다면 겹침 때문에 루트 소스를 추가할 수 없다(`overlapping sources are not allowed`). 먼저 지운다.

```bash
bun src/cli.ts sources remove <id> --dry-run   # 영향 확인
bun src/cli.ts sources remove <id> --yes
```

### 5.3 모델 이름이 gbrain과 Ollama에서 다르다

gbrain 레시피는 `snowflake-arctic-embed-l-v2`, Ollama 라이브러리 태그는 `snowflake-arctic-embed2`다. 별칭을 만들지 않고 초기화하면 색인 단계에서 모델을 못 찾는다. §4.3의 `ollama cp`가 이 간극을 메운다.

### 5.4 `--strategy code`가 조용히 아무것도 안 한다

마크다운 동기화가 커밋 체크포인트를 남긴 뒤에 코드 동기화를 돌리면, 증분 판정이 "git 변경 없음"으로 끝나 코드가 한 줄도 색인되지 않는다. 종료 코드가 0이고 오류도 없어서 성공한 것처럼 보인다. **`--full`을 함께 주어야** 한다.

색인이 실제로 됐는지는 페이지 수로 확인한다.

```bash
bun src/cli.ts sources status     # PAGES 열이 문서 + 코드 합계여야 한다
```

### 5.5 `extract`는 이 레포에서 거의 아무것도 만들지 못한다

`gbrain doctor`가 "un-extracted edges"를 경고하며 `gbrain extract --stale`을 권하지만, 실제로 돌려도 이 레포에서는 링크가 거의 추출되지 않는다(파일시스템 소스 기준 극소수, 엔진 페이지 소스로는 0개).

원인은 링크 문법이다. 추출기는 위키링크(`[[경로]]`)와 슬러그로 해석되는 마크다운 링크를 보는데, 이 레포는 `[표시](../qa/foo.md)` 같은 상대 경로 링크가 주류라 브레인 페이지 슬러그로 해석되지 않는다. **이건 고칠 문제가 아니다** — 지금 링크 형식은 GitHub에서 제대로 렌더되라고 쓰는 것이고, 검색 지표 하나 때문에 전체 문서의 링크를 바꾸는 것은 본말전도다.

그 결과 `gbrain doctor`의 brain score가 낮게 나오지만, 내역을 보면 임베딩 항목(35/35)은 만점이고 **깎이는 항목이 전부 그래프 지표**(링크·타임라인·고아)다. 실제 검색을 떠받치는 부분은 만점이므로 낮은 총점을 문제로 읽지 않는다.

### 5.6 증분 동기화가 모든 파일을 `SYMLINK_NOT_ALLOWED`로 거부한다

첫 색인 뒤 갱신하려고 `sync`를 그냥 돌리면 바뀐 파일 전부가 이렇게 막힌다.

```
Sync blocked: 6 file(s) failed to parse:
  SYMLINK_NOT_ALLOWED: 6
```

심볼릭 링크가 아닌 일반 파일인데도 그렇다. 원인은 `src/commands/sync.ts`의 `isPathSafe`가 경로 구분자를 슬래시로 하드코딩한 것이다.

```js
return real === rootReal || real.startsWith(rootReal + '/');
```

윈도우에서 `realpathSync`는 역슬래시 경로를 돌려주므로, `F:\work\monster\CLAUDE.md`가 `F:\work\monster/`로 시작하는지를 묻게 되어 **항상 거짓**이 된다. 심볼릭 링크로 레포 밖을 가리키는 것을 막으려는 검사인데 윈도우에서는 정상 파일까지 전부 걸러 낸다. §5.2와 같은 계열(POSIX 경로 가정)이다.

**우회는 `--full`이다.** 전체 동기화는 이 per-file 검사를 타지 않는다. `--skip-failed`는 쓰지 않는다 — 거부된 파일을 색인하지 않고 넘어가는 것이라, 갱신하려던 바로 그 문서가 빠진다.

증상이 조용하다는 점도 알아 둘 것. 종료 코드는 0이고, 체크포인트가 안 올라간 채 "banked 0 file(s)"만 남는다.

### 5.7 지운 파일의 페이지가 색인에 남는다

마크다운 문서 전략(`sync --source monster --full`)은 `monster` 소스에서 사라진 파일의 페이지를 자동으로 정리하지만, **코드 전략(`--strategy code --full`)은 삭제된 파일의 페이지를 정리하지 않아** 옛 슬러그가 색인에 계속 남는다. 또한 문서라 하더라도 과거 다른 소스(`default` 등)에 들어갔거나 정리에서 빠진 삭제 초안이 색인에 남을 수 있다.

이게 위험한 이유는 낡은 페이지가 조용히 있는 게 아니라 **최상위로 나오기** 때문이다. 삭제된 페이지가 높은 유사도 점수로 검색 최상위에 남아 이미 폐기된 결론을 현재 지침으로 오독하게 만든다.

코드 · HTML 파일을 지웠거나 삭제한 문서 페이지가 검색 결과에 남아 있으면 페이지도 직접 지운다.

```bash
bun src/cli.ts delete <슬러그>
```

슬러그는 검색 결과에 그대로 찍힌다(`docs/temp/claude_code_knowledge_strategy` 형태). 소프트 삭제라 72시간 안에는 복구할 수 있다.

### 5.8 `README.md`는 색인에 들어가지 않는다

gbrain이 메타파일 다섯을 디렉터리 스캐폴딩으로 보고 의도적으로 배제한다.

```js
// ~/gbrain/src/core/sync.ts:343
export const SYNC_SKIP_FILES = ['schema.md', 'index.md', 'log.md', 'README.md', 'RESOLVER.md'];
```

증분 동기화(`isSyncable`)와 전체 동기화·임포트 walker가 **같은 상수**를 타므로 `--full`로 다시 돌려도 들어오지 않고, 설정으로 끌 수 있는 값도 아니다. gbrain 자신의 레이아웃에서는 README가 폴더 색인일 뿐이라 맞는 판단이지만, **이 레포에서는 README 셋이 정본·절차 인덱스다** — `docs/design/spec/README.md`(아트 정본 목록), `docs/development/spec/README.md`(개발 정본 목록), `docs/development/workflow/README.md`(절차 인덱스).

그래서 "정본이 뭐가 있나"를 의미 검색으로 찾는 경로가 막혀 있다. 개별 정본은 전부 색인되므로 실해는 작지만, 목록을 찾을 때는 Grep이나 직접 열기로 간다. 개명으로 우회하려 해도 `index.md`가 같은 배제 목록에 있어 쓸 수 있는 이름이 좁다. 열린 항목은 백로그 **F85**다.

### 5.9 `clone_state`가 상태에 따라 뒤집힌다

`sources_status`가 돌려주는 `clone_state`는 브랜치 전환 전후 등 색인이 정상인 상태에서도 `healthy`와 `corrupted` 사이를 오갈 수 있다. **이 값이 `corrupted`라고 해서 색인이 깨진 것으로 읽지 않는다** — 색인 건강은 `page_count`·`last_sync_at`·`last_commit`으로 판단한다.

### 5.10 다중 세션 동시 실행 시 PGLite 잠금으로 `gbrain`이 조용히 빠진다

PGLite는 단일 쓰기 잠금 구조이므로 Claude Code와 Antigravity를 동시에 열거나, Antigravity CLI 창을 두 개 이상 띄우면 먼저 잠금을 잡은 한 세션만 `gbrain` MCP를 연결한다. 후발 세션에서는 별도 오류 창 없이 도구 목록에서 `gbrain`만 조용히 빠진다.

Antigravity에서는 백그라운드 프로세스를 강제 종료해 자동 복구하지 않고, 강한 경고 배너(`> [!CAUTION]` + `# 🚨`)로 사용자에게 알리는 정책을 쓴다(`.agents/hooks/session-check-agy.mjs` 및 `GEMINI.md` 4번 규칙). 경고가 뜨면 다른 세션을 닫은 뒤 `/mcp`로 다시 연결하거나 새 세션을 연다.

또한 `gbrain serve` PID를 종료한 뒤의 재기동 동작은 MCP 호스트에 따라 다르다. 일부 호스트는 동기화 도중 서버를 즉시 재기동하기도 하지만(§6.2 `gbrain-sync.mjs`가 이 재잠금을 자동 재시도한다), Antigravity `agy` 세션은 종료된 서버를 자동으로 다시 띄우지 않으므로 색인 갱신 뒤 재연결 절차를 반드시 거친다.

---

## 6. 운영

### 6.1 검색하는 법

- **검색 라우팅 (Grep 대 `gbrain`):** 찾을 대상의 단어를 이미 아는 검색은 Grep이 빠르고 정확하다. 반대로 정확한 단어를 모르는 검색(개념·증상·"예전에 왜 이렇게 했더라")은 `gbrain` 의미 검색을 먼저 쓴다(그 경우 Grep은 무관한 문서를 주거나 0건을 낸다). 심볼의 정의·참조 위치는 `code-def`·`code-refs`가 파일 경로와 줄 범위를 바로 돌려준다.
- **색인 지연 확인과 잠금 주의:** 색인은 특정 커밋 기준으로 굳어 낡을 수 있으므로 검색 결과는 단서로만 쓰고 최종 판단은 현재 코드로 확인한다. 결과가 비었거나 엉뚱하면 없다고 결론짓기 전에 MCP `sources_status`로 `last_sync_at`·`last_commit`을 확인한다. 낡은 색인은 침묵하지 않고 가장 비슷한 문서를 그럴듯한 점수로 돌려주므로, 지연을 모르면 조용히 틀린 답을 믿게 된다. MCP 서버(`gbrain serve`)가 떠 있는 동안 CLI 직접 호출은 PGLite 잠금에 막히므로(§6.2) 에이전트 세션에서는 MCP 도구를 쓰고, `gbrain` 미설치 환경이면 Grep으로 진행한다.

MCP로 연결했다면 에이전트가 도구로 직접 호출한다. 셸에서 직접 쓸 때는 이렇게 한다.

```bash
cd ~/gbrain
bun src/cli.ts search "찾고 싶은 것을 문장으로"     # 의미 검색 (문서 + 코드)
bun src/cli.ts code-def <심볼명>                    # 심볼이 정의된 위치
bun src/cli.ts code-refs <심볼명>                   # 그 심볼을 쓰는 곳
```

`search`는 점수와 함께 문서 슬러그·발췌를, `code-def`/`code-refs`는 파일 경로와 줄 범위를 JSON으로 돌려준다.

### 6.2 색인을 언제 갱신하는가

색인은 특정 커밋 기준으로 굳는다. 지금 어느 커밋인지는 MCP `sources_status`의 `last_commit`이 답한다. **낡은 색인은 없는 것보다 나쁘다** — 이미 고친 코드를 근거로 답하고, 그것도 "모른다"가 아니라 가장 비슷한 것을 그럴듯한 점수로 돌려주며, 삭제된 초안이 최상위에 노출될 수도 있다(§5.7).

**갱신 시점은 슬라이스 머지 직후다.** 이력이 늘어나는 유일한 시점이고, 머지된 것만 들어가므로 폐기될 초안이 색인을 오염시키지 않는다. 그래서 `workflow/pr-ready.md`가 머지 뒤 단계로 이 절차를 배달한다.

슬라이스 **진행 중**에도 당길 수 있다 — 세션이 끊기거나 다른 장비로 넘어가 그 슬라이스의 문서가 컨텍스트에서 사라졌을 때다. 반대로 파일을 저장할 때마다 돌리거나 상시 데몬을 띄우는 것은 권하지 않는다. 슬라이스 중 문서는 계속 갈아엎히므로 확정되지 않은 초안이 색인에 들어간다.

#### 일괄 실행 (권장)

평소 머지 직후 색인 갱신은 Windows·macOS 공용 스크립트 한 번으로 처리한다. 이 스크립트는 `gbrain serve` 잠금 PID를 `.gbrain-lock` 메타데이터와 교차 검증한 뒤 안전하게 종료하고, 문서 `--full` → 코드 `--strategy code --full` → `sources status` 3단계를 연속 실행한다. 문서 동기화 직후 MCP 호스트가 서버를 자동 재기동해 코드 동기화가 다시 잠겨도 자동으로 해제해 재시도하며, 성공 시 진행률·경고 로그를 걸러 핵심 5줄만 요약 출력한다. `gbrain`이 설치되지 않은 장비에서는 오류 없이 건너뛴다. 다만 파일 삭제가 포함된 머지라면 이 스크립트를 돌린 뒤에도 코드 전략이 남긴 삭제 파일 페이지가 있는지 확인하고, 남아 있으면 아래 수동 삭제 한 줄로 지운다(§5.7).

```bash
node .claude/lib/gbrain-sync.mjs
```

`gbrain serve`를 중지한 이력이 있으면 마지막 줄에 재연결 안내가 출력된다. Claude Code와 Antigravity 세션 모두 `/mcp`로 다시 연결하고(Antigravity에서 `/mcp` 재연결이 되지 않으면 새 세션을 연다), `sources_status`로 `last_sync_at`과 `last_commit`을 확인한다.

#### 수동 절차 (원리·폴백)

**먼저 서버를 내린다.** 브레인이 PGLite라 단일 쓰기인데 Claude Code가 띄운 `gbrain serve`가 세션 내내 DB를 잡고 있어서, 별도 CLI 프로세스는 같은 DB를 열지 못한다. **읽기 전용 명령까지 막힌다.**

막힌 명령은 종료 코드 1로 끝나므로 실패 자체는 시끄럽다. 하지만 수동 실행에서는 종료 코드를 자동으로 확인하지 않으며, 잠금 안내가 "MCP 도구를 쓰라"는 선택지처럼 읽히고 갱신이 실패해도 뒤의 단계가 막히지 않아 실패를 놓치기 쉽다.

PID는 여기 적을 수 없다. 세션마다 달라지므로 아무 CLI 명령이나 한 번 쳐서 **잠금 안내가 알려 주는 값**을 쓴다.

```bash
cd ~/gbrain
bun src/cli.ts sources status      # 잠겨 있으면 현재 serve PID를 알려 준다
```

```
GBrain's local database is already open through `gbrain serve` (MCP, PID 19996).
This brain uses PGLite, so a separate CLI process cannot open it at the same time.
```

**그 PID를 OS로 끝낸다.** `gbrain serve`에는 중단 서브커맨드가 없다.

```powershell
Stop-Process -Id <PID> -Force      # PowerShell
```

```bash
taskkill //F //PID <PID>           # Git Bash — 슬래시를 두 번 쓴다
```

**Git Bash에서 슬래시가 하나면 실패한다.** MSYS가 `/F`를 경로로 보고 `F:/`로 바꿔 넘겨서 `잘못된 인수/옵션 - 'F:/'`가 난다. §5.2·§5.6과 같은 POSIX 경로 가정 문제다.

그다음 동기화 두 줄을 돌린다. **윈도우에서는 두 줄 모두 `--full`이 필요하다** — 증분 동기화가 경로 검사 버그로 모든 파일을 거부하기 때문이다(§5.6). `--full`이라도 내용이 안 바뀐 파일은 해시로 걸러지므로 실제 비용은 증분과 비슷하다(변경 파일이 적으면 10초 안팎).

```bash
bun src/cli.ts sync --source monster --full
bun src/cli.ts sync --source monster --strategy code --full
```

**코드 · HTML 파일을 지웠거나 삭제한 페이지가 검색에 남았다면 한 줄이 더 필요하다.** 문서 전략은 `monster` 소스에서 사라진 파일의 페이지를 자동으로 정리하지만 **코드 전략(`--strategy code --full`)은 정리하지 않아서**, 일괄 스크립트(`gbrain-sync.mjs`)나 수동 동기화를 돌린 뒤에도 지운 파일의 페이지가 옛 슬러그로 계속 나온다(§5.7).

```bash
bun src/cli.ts delete <슬러그>     # 예: docs/temp/claude_code_knowledge_strategy
```

**마지막으로 에이전트 세션에서 `/mcp`로 gbrain을 다시 붙인다.** stdio 서버는 호스트가 자식 프로세스로 띄운 것이라 CLI로는 되살릴 수 없다. Antigravity 세션에서 `/mcp` 재연결이 되지 않으면 새 세션을 연다. 이 단계를 빠뜨리면 그 세션에서 의미 검색이 통째로 죽는다.

#### 돌렸다는 것과 됐다는 것은 다르다

재연결한 뒤 MCP `sources_status`로 확인한다. `last_sync_at`이 방금이고 `last_commit`이 머지 커밋이어야 한다. 이 확인이 없으면 잠금이나 오류로 갱신이 실패해도 알아채지 못한 채 낡은 색인을 계속 쓰게 된다.

#### MCP `sync_brain`으로 우회하지 않는다

CLI가 막혔을 때 그 도구로 돌아가고 싶어지는데, 두 가지가 어긋난다. **소스를 지정할 수 없다** — `--source`에 해당하는 인자가 없어 문서가 `monster`가 아니라 `default` 소스로 들어간다. `default`는 `local_path`가 없어 다시는 동기화되지 않으므로 **영구히 낡은 사본**이 검색에 섞이고, 나중에 `monster`를 제대로 돌리면 같은 슬러그가 두 벌이 된다. 잘못 유입된 `default` 소스 페이지는 일괄 정리되지 않아 슬러그마다 수동으로 삭제해야 한다. **코드 전략도 돌릴 수 없다** — `--strategy code`에 해당하는 인자가 없다.

---

## 8. 아직 하지 않은 것

판단이 필요하거나 실익이 낮아 보류한 항목이다.

- **`gbrain dream`(호출 그래프 구축)** — 최대 45분짜리 긴 작업이다. 돌리지 않은 상태에서도 `code-def`·`code-refs`가 동작하는 것을 확인했으므로 필요해질 때 돌린다.
- **`/sync-gbrain` 상시 운용** — 색인 갱신을 자동화하고 gstack이 관리하는 라우팅 블록을 넣어 주는 스킬이다. **이 스킬은 §6.2의 잠금 문제 해결책이 아니다** — 같은 CLI를 부르므로 `gbrain serve`가 떠 있으면 똑같이 막힌다. 도입하려면 서버 중단·재연결 처리를 §6.2 절차(`gbrain-sync.mjs`)와 어떻게 연동할지 먼저 정해야 한다. 라우팅 쪽도 겹친다 — 지금은 이 문서 §6.1이 그 역할을 맡고 `CLAUDE.md`에는 포인터만 두므로, 붙일 때 한쪽으로 합친다.
- **여러 장비가 같은 브레인 공유** — Orange Pi 5 원격 HTTP MCP 서버(§9) 구축을 완료했다. Windows·Mac 클라이언트 전환과 로컬 잠금 경고 보정, 전환 뒤 로컬 PGLite 절차·스크립트 정리가 남아 있다(백로그 `F192`).
- **더 큰 임베딩 모델로 상향** — `qwen3-embed-8b`(4096차원)가 후보다. 검색 품질이 부족하다고 느껴질 때 `retrieval-upgrade --reindex`로 올린다. 전체 색인이 2~3분 안팎이면 끝나므로 재색인 부담은 작다.

---

## 9. 원격 HTTP MCP 서버 운영

로컬 PGLite 브레인은 한 장비에서 한 세션만 잠금을 잡을 수 있고 장비마다 색인을 따로 유지해야 한다(§3.3 · §5.10). 여러 장비(Windows·Mac)와 다중 에이전트 세션이 같은 색인을 잠금 없이 공유하도록 전용 소형 리눅스 호스트(Orange Pi 5, aarch64 Armbian)에 상시 원격 HTTP MCP 서버를 둔다. 실제 도메인·계정명·SSH 접속 별칭은 비공개 로컬 서버 운영 가이드에서 관리한다. OAuth 자격 증명과 액세스 토큰은 공개 저장소에 두지 않으며, 발급 원본과 장비별 자격 증명의 보관 기준은 §9.2를 따른다.

### 9.1 아키텍처와 호스트 구성

컨테이너와 호스트 유저 프로세스를 분리하되, 운영체제 전역 패키지 설치(`sudo` 패키지 0개) 없이 유저 홈 디렉터리와 Docker Compose(`~/work/gbrain-stack/docker-compose.yml`)만으로 구성한다.

| 계층 | 구성 요소 | 바인딩 · 위치 | 주요 설정 |
|---|---|---|---|
| Docker Compose (`gbrain-net`) | `gbrain-db` (`pgvector/pgvector:pg16`) | `127.0.0.1:5433:5432` | `vector` · `pg_trgm` 확장 활성 |
| Docker Compose (`gbrain-net`) | `gbrain-ollama` (`ollama/ollama:latest`) | `127.0.0.1:11434:11434` | `OLLAMA_KEEP_ALIVE=24h`, `snowflake-arctic-embed2` → `snowflake-arctic-embed-l-v2` (1024차원) |
| 호스트 유저 홈 | `bun` · `gbrain` (`~/gbrain`) | `~/.gbrain/config.json` (권한 `600`) | `engine: postgres`, `brain.audience=personal`, `search.reranker.enabled=false` |
| 호스트 `systemd --user` | `gbrain-serve.service` | `127.0.0.1:3131` | HTTP MCP 서버 상시 기동 |
| 호스트 `systemd --user` | `gbrain-sync.timer` → `gbrain-sync.service` | `~/work/gbrain-stack/monster-gbrain-sync.sh` | 5분 주기 자동 색인 동기화 |

- **루프백 전용 바인딩:** PostgreSQL(`5433`), Ollama(`11434`), HTTP MCP 서버(`3131`)는 모두 `127.0.0.1`에만 바인딩한다. 외부 인터페이스로 열면 리버스 프록시와 인증 계층을 우회해 DB나 임베딩 API에 직접 접근할 수 있으므로 반드시 루프백으로 제한한다.
- **임베딩 모델 일관성:** 로컬 구성과 동일하게 `snowflake-arctic-embed2`를 받고 `snowflake-arctic-embed-l-v2`(1024차원) 별칭을 만든다(§3.2 · §5.3). `OLLAMA_KEEP_ALIVE=24h`를 켜 두어 짧은 검색 질의마다 모델이 메모리에서 내려가 워밍업 지연이 반복되는 것을 막는다.
- **재정렬기(reranker) 비활성:** 저전력 ARM CPU에서 검색 지연을 낮게 유지하기 위해 `search.reranker.enabled=false`로 둔다.

### 9.2 인증과 외부 노출 경계

외부 요청은 Cloudflare와 `npmplus` 리버스 프록시를 거쳐 `127.0.0.1:3131`로 전달한다.

- **외부 허용 경로:** 프록시는 관리 화면을 제외한 운영 경로만 전달한다. 구체적으로 상태 확인용 `/health`(HTTP 200 OK), OAuth 2.1 메타데이터 조회용 `/.well-known/oauth-authorization-server`, 메타데이터가 안내하는 OAuth 인증·토큰 발급 엔드포인트, 인증된 MCP 요청용 `/mcp`를 외부에서 허용한다. 프록시 허용 목록에 OAuth 인증·토큰 엔드포인트가 빠지면 외부 클라이언트가 메타데이터만 읽고 액세스 토큰을 발급받지 못한다.
- **관리 화면(`/admin`) 차단:** 프록시에서 `/admin` 경로를 외부 HTTP 403으로 차단한다. 관리 화면이 필요할 때는 SSH 로컬 포트 포워딩(`ssh -L 3131:127.0.0.1:3131 <서버-SSH-별칭>`)을 연 뒤 로컬 브라우저에서 `http://127.0.0.1:3131/admin`으로만 접속한다.
- **서버 실행 플래그:** `gbrain-serve.service`는 `--public-url https://<원격-도메인>`과 `--suppress-bootstrap-token`을 켜서 부트스트랩 토큰이 로그에 노출되지 않게 한다. 요청 인자 원문이 로그에 남지 않도록 `--log-full-params`는 쓰지 않는다.
- **OAuth 2.1 최소 권한과 자격 증명 보관:** 클라이언트는 장비마다 별도로 발급하고(Windows·Mac 각 1개), `read` 전용 권한과 `--federated-read monster` 범위만 부여한다. 발급 원본은 서버 `~/.gbrain/oauth-clients.txt`(권한 `600`)에 보관하고, 각 장비에는 해당 장비용 클라이언트 자격 증명만 로컬 클라이언트 설정(또는 OS 자격 증명 저장소)에 둔다. 서버 원본과 장비별 클라이언트 자격 증명, 액세스 토큰은 어떤 경우에도 저장소에 커밋하지 않는다.

### 9.3 자동 색인 동기화와 호스트 운영 주의

원격 호스트의 `~/work/monster` 클론을 `gbrain-sync.timer`(5분 주기)가 `gbrain-sync.service`로 실행해 자동 동기화한다.

1. **중복 실행 방지:** `monster-gbrain-sync.sh`는 `flock` 잠금으로 이전 동기화가 끝나지 않은 상태에서 다음 5분 주기가 겹쳐 실행되는 것을 막는다.
2. **변경 감지 후 동기화:** `git fetch`로 원격 `main`의 커밋 변화를 확인하고, 새 커밋이 있을 때만 `git pull --ff-only`를 실행한다. 변경이 있으면 문서 증분 동기화 뒤 코드 전체 동기화(`--strategy code --full`)를 순서대로 돌린다.
3. **삭제 파일 감지 로그:** 코드 전략은 삭제된 파일의 페이지를 자동 정리하지 않는다(§5.7). 동기화 스크립트가 커밋 차이에서 삭제된 파일을 감지해 로그에 남기므로, 파일 삭제가 포함된 머지 뒤에는 남은 옛 슬러그가 없는지 확인하고 필요 시 서버에서 `bun src/cli.ts delete <슬러그>`로 지운다. 실패 및 삭제 파일 자동 알림은 백로그 `F194`로 추적한다.
4. **대량 색인 시 GPU 역터널 활용:** 최초 색인이나 임베딩 모델 변경에 따른 전체 재색인은 저전력 ARM CPU에서 오래 걸리므로, GPU 장비의 Ollama를 SSH 역터널(`ssh -R 11435:127.0.0.1:11434 <서버-SSH-별칭>`)로 연결하고 `OLLAMA_BASE_URL=http://127.0.0.1:11435`를 지정해 색인한다.
5. **유저 세션 유지(Linger) 필수:** `systemd --user` 서비스와 타이머는 해당 계정의 Linger 설정이 꺼져 있으면 마지막 SSH 세션이 닫히거나 호스트가 재부팅된 뒤 정지한다. 서버에서 `loginctl show-user <서버-사용자> -p Linger`가 `yes`인지 확인하고, `no`이면 `sudo loginctl enable-linger <서버-사용자>`를 1회 실행한다.

### 9.4 비공개 레포 전환(Deploy Key) 체크리스트

저장소가 공개(Public) 상태인 동안에는 원격 호스트가 익명 HTTPS 클론으로 `git fetch`를 수행한다. MVP 이후 저장소를 비공개(Private)로 전환하면 익명 HTTPS 조회가 즉시 인증 실패로 막혀 색인 갱신이 멈추므로, 전환 직후 아래 순서대로 SSH Deploy Key 방식으로 교체한다.

1. **읽기 전용 Deploy Key 생성 및 등록:** 서버에서 전용 Ed25519 키를 생성해 권한을 `600`으로 잠그고, GitHub 저장소 `Settings → Deploy keys`에 공개 키를 등록한다. 이때 **Allow write access는 체크하지 않는다**(동기화 서버에는 읽기 권한만 필요하다).
2. **SSH 호스트 별칭 고정:** 서버 `~/.ssh/config`에 GitHub 전용 별칭을 두고 `IdentityFile`과 `IdentitiesOnly yes`를 지정해 다른 개인 키가 시도되지 않게 한다. `ssh -T <전용-별칭>`으로 인증 성공을 확인한다.
3. **원격 URL 교체:** 서버 `~/work/monster`에서 `git remote set-url origin`으로 HTTPS 주소를 위 SSH 별칭 주소로 바꾼다.
4. **동기화 및 타이머 검증:** `~/work/gbrain-stack/monster-gbrain-sync.sh`를 수동 1회 실행해 `git fetch`와 동기화가 종료 코드 0으로 끝나는지 확인한 뒤, 다음 5분 주기 실행 기록(`journalctl --user -u gbrain-sync.service`)에서 인증 오류가 없는지 확인한다.
5. **푸시 트리거 전환 검토:** 5분 폴링 지연을 없애야 하면 `self-hosted` GitHub Actions runner 기반 동기화 전환을 검토한다(백로그 `F193`).

## 기각된 대안

- **손수 관리하는 AI 인덱스(`.ai/*.json`)** (2026-07-25) — 문서에서 파생된 사본이라 드리프트를 막을 게이트가 없으면 반드시 낡음
