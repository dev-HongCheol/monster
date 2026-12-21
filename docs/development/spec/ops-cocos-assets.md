# Cocos 에셋과 `.meta`

> Cocos 에셋의 `.meta`는 누가 만들고, 왜 커밋해야 하나

- **최초 작성:** 2026-11-16
- **상태:** CONFIRMED

---

이 문서는 **정본**이다. 내용이 낡으면 새로 만들지 않고 이 문서를 고친다. 변경 이력은
Git 커밋과 PR이 기록하고, 그렇게 정한 경위는 그 슬라이스의 세션 문서에 남긴다.

## 1. `.meta`는 Cocos 에디터만 만든다

`.meta`는 Cocos 에디터만 만들고, AI는 직접 만들지 않는다. 구현하는 동안 새 파일의 `.meta`를 만들지 않는다는 것은 [`../workflow/implementation.md`](../workflow/implementation.md)에, `.meta`가 언제 생기고 언제 커밋되는지는 [`../workflow/user-verification.md`](../workflow/user-verification.md)에 적혀 있다. 아트 파일의 경로 · 파일명 · 원본 자리는 [`../../design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) §9가 맡는다. AI의 직접 생성·수정은 편집 잠금 훅이 단계와 무관하게 차단한다(§5).

### 기존 에셋 이동과 삭제

- **이동:** Cocos Creator 에디터를 종료한 상태에서 원본 파일과 짝인 `.meta` 파일을 내용 변경 없이 함께 옮긴다(`git mv`). 에디터를 연 채 외부에서 옮기면 파일 감시자가 삭제·신규 임포트로 오인해 새 UUID를 발급하고, 씬과 프리팹 참조가 끊길 수 있다. 새 하위 폴더의 폴더 `.meta`는 AI가 만들지 않고 다음 에디터 오픈 시 자동 생성된 파일을 커밋한다.
- **삭제:** 씬·프리팹·다른 에셋에서 대상의 전체 UUID와 압축 UUID 참조가 모두 0건인지 확인한 뒤 원본 파일과 `.meta` 파일을 함께 삭제한다(`git rm`). `.meta`만 남기면 고아 메타가 누적되므로 자동 가드 테스트가 차단한다.

## 2. `.meta`가 하는 일

Cocos는 `game/assets/` 아래의 파일과 폴더마다 같은 이름의 `.meta`를 만든다(`body_idle.png`라면 `body_idle.png.meta`). `.meta`에는 그 자산의 UUID와 설정이 들어 있고, 씬과 프리팹은 다른 자산을 경로가 아니라 이 UUID로 가리킨다.

그래서 `.meta`를 커밋하지 않으면, 다른 장비에서 클론한 뒤 Cocos가 그 자산에 `.meta`를 새로 만들면서 UUID도 새로 매긴다. 씬과 프리팹은 옛 UUID를 가리키고 있으므로 참조가 끊긴다. 공식 매뉴얼도 `.meta`를 버전 관리에 함께 올리라고 한다.

> Each file in `assets` generates a `.meta` file with the same name after importing the project, which is used to store the corresponding asset configuration and index information. The `.meta` file needs to be submitted to the version control system as well, …
>
> — [Cocos Creator 3.8 Manual — Project Structure](https://docs.cocos.com/creator/3.8/manual/en/getting-started/project-structure/) (2026-11-12 확인)

## 3. AI가 손으로 만들지 않는 이유

`.meta`에는 UUID 말고도 에디터가 자산을 읽고 채우는 값이 들어 있다. 이미지라면 크기 · 오프셋 · 테두리 값이다([Cocos Creator 3.8 Manual — meta files](https://docs.cocos.com/creator/3.8/manual/en/asset/meta.html), 2026-11-12 확인). 형식만 맞춰 손으로 만들면 이 값이 에디터가 만들 값과 달라질 수 있다. 그래서 이 프로젝트는 Cocos 에디터가 자산을 임포트하면서 만든 `.meta`만 믿는다.

## 4. 커밋을 빠뜨리면 무엇이 막나

루트와 `game/`의 `.gitignore`는 `.meta`를 무시하지 않을 뿐, 커밋을 강제하지는 않는다. `pnpm wf approve-pr`은 git이 추적하는 자산 파일과 그 폴더 가운데 같은 이름의 `.meta`가 추적되지 않는 것을 찾으면 `pr-ready`로 넘어가지 못하게 한다(PR 승인이 거부된다). 머지 자체를 막는 장치는 아니다. 그 검사를 언제 돌리는지는 `.claude/lib/change-set.mjs`의 `META_PATHS`가, 무엇을 검사하는지는 `.claude/workflow.mjs`의 `listMissingAssetMeta`가 정한다. 같은 검사는 `pnpm wf check-meta`로 언제든 돌릴 수 있다.

## 5. AI의 직접 쓰기는 무엇이 막나

`.claude/hooks/gate-scripts.mjs`의 `editDenialReason`과 `editDenialReasonForFile`이 `game/assets/` 아래의 모든 `.meta` 파일(파일 메타와 하위 디렉터리 메타 포함)에 대한 AI 파일 편집 시도를 모든 워크플로 단계에서 상시 차단한다. 현재 실제 프로젝트 훅에 연결돼 편집 요청을 차단하는 경로는 Claude Code(`Write`·`Edit`·`MultiEdit`)와 Antigravity(`.agents/hooks/gate-scripts-agy.mjs`) 둘이다. Codex용 패치 판정기(`.claude/lib/codex-patch-gate.mjs`)도 같은 `.meta` 판정 함수와 조상 실경로 검사를 공유하지만, 실제 Codex `apply_patch` 프로젝트 훅 연결은 아직 되어 있지 않아 후속 훅 등록 작업이 완료된 뒤 실제 편집 요청에 적용된다.

공통 경로 판정은 대소문자를 구분하지 않고 논리 경로·최종 실경로·중간 조상 디렉터리 실경로를 함께 검사하므로 Windows 대소문자 변형이나 심볼릭 링크·junction 별칭(루트 별칭과 안→밖 링크 조합 포함)을 통한 우회도 막는다. 대상 경로가 비어 있거나 누락된 요청, 끊어진 심볼릭 링크·하드 링크·조상 조회 오류, Windows 모호 경로(UNC 공유 경로·콜론·끝 점/공백)와 UNC 원격 공유를 가리키는 로컬 링크 목적지처럼 실제 대상을 확정할 수 없는 경우와 상태 파일(`.claude/workflow-state.json`)이 없거나 손상된 상황에서도 안전하게 차단한다. `..` 세그먼트의 해석 순서는 실행 환경과 도구의 실제 파일 열기 규칙을 따른다. Claude Code·Antigravity 편집 훅은 POSIX에서 `path.resolve` 해석과 OS 순차 해석(심볼릭 링크를 먼저 따라간 뒤 `..`로 이동)을 모두 검사하고 Windows에서는 Win32 규칙대로 `..`를 먼저 정리해 검사하며, Codex 패치 판정기는 패치 도구의 동작에 맞춰 `cwd` 기준으로 `..`를 먼저 정리한 뒤 조상·최종 실경로를 검사한다.

이 훅에는 환경변수나 임시 승인 플래그 같은 AI용 우회 통로를 두지 않는다. 정상 워크플로에서는 AI가 파일 편집 도구로 `.meta`를 직접 수정할 일이 없기 때문이다. 예외적으로 `.meta` 파일을 직접 손봐야 하는 상황이 생기면 AI는 작업을 멈추고 사용자에게 알리며, 사용자가 직접 에디터나 텍스트 편집기에서 수정한다.

Cocos 에디터 프로세스가 작업 중이나 인게임 테스트 중에 `.meta`를 자동 생성하는 동작은 AI 파일 편집 훅을 거치지 않으므로 영향을 받지 않는다. `git add`·`git commit`·`git checkout` 같은 버전 관리 명령도 파일 편집 도구가 아니므로 정상 동작한다.

두 장비 사이에서 `.meta` 병합 충돌이 발생했을 때도 AI가 파일 편집 도구로 직접 수정하려 하면 훅이 차단한다. AI가 충돌 마커 사이에서 UUID나 임포트 속성을 임의로 선택하면 씬과 프리팹 참조가 깨질 수 있기 때문이다. 이때 AI는 멈추고 사용자에게 알리며, 사용자는 `git checkout --ours` 또는 `--theirs`로 기준 버전을 고르거나 직접 수정한 뒤 Cocos 에디터에서 프로젝트를 열어 재임포트 정합을 확인한다.

이 차단은 AI의 파일 편집 도구 호출만 감시하는 경계에서 동작하므로, 셸 명령의 리다이렉션이나 스크립트로 파일을 쓰는 경로까지는 막지 못한다. 이는 코드 편집 잠금 훅과 동일한 방어 경계다.
