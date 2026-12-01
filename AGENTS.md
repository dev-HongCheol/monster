# Monster 프로젝트 지침

- 작업 전에 [프로젝트 공통 규칙](CLAUDE.md)의 안전 규칙과 작업에 해당하는 정본을 확인한다. 문서를 작성하기 전에 [문서 작성 스타일](docs/development/spec/docs-writing-style.md)과 [문서 참조 규칙](docs/development/spec/docs-references.md)을 읽는다.
- 저장소 루트에서 `pnpm wf status`로 현재 기능과 단계, 편집 가능 여부, 적용되는 검사를 확인한다. 단계를 전이하기 전에 상태에 표시된 기능이 현재 작업과 일치하는지 확인한다. `pnpm wf steps`로 현재 단계의 절차를 읽는다. 다른 단계를 확인할 때는 `pnpm wf steps <phase>`를 사용한다. 전체 흐름은 [워크플로 절차](docs/development/workflow/README.md)에 있다.
- 기존 워크플로 상태는 `.claude/workflow-state.json`을 공유하며 `pnpm wf` 명령으로 갱신한다. `pnpm wf start <feature>`는 상태를 초기화하므로 절차를 다시 읽을 때는 `steps`를 사용한다.
- 새 작업 요청 시 바로 `wf start`를 실행하지 않고 진행 가능 여부·선행 작업·분할 여부를 분석·추천해 최종 대상 1개를 확정한 뒤, 사용자가 `기획시작`을 지시하면 `pnpm wf start <feature>`를 실행한다. 사용자가 `계획 승인`, `리워크`, `PR 승인`을 지시한 뒤 각각 `pnpm wf approve-plan`, `pnpm wf rework`, `pnpm wf approve-pr`을 실행한다. Draft를 해제하고 PR을 머지하는 작업은 `pr-ready` 단계에서 진행한다.
- Cocos Creator 관련 코드나 문서를 작성하기 전에 Context7에서 공식 Cocos 문서를 확인한다. 사용자가 인게임 검증 중 Cocos 에디터로 새 에셋의 `.meta`를 생성한다. 에이전트는 `.meta`를 직접 생성하지 않는다. 신규 `.meta`는 `PR 승인`을 받은 뒤 `approve-pr` 실행 전에 커밋하고 푸시한다. [Cocos 에셋 규칙](docs/development/spec/ops-cocos-assets.md)
