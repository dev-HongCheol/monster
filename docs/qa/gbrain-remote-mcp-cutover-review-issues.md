# gbrain 원격 HTTP MCP 전환 코드 리뷰 기록 (`gbrain-remote-mcp-cutover`)

- **작성일:** 2026-12-25
- **브랜치:** `feat/gbrain-remote-mcp-cutover`
- **리뷰어:** `gpt` (`gpt-6.3-astra`)
- **리뷰 커밋:** `617c6070e257f0127be7e6844f5d27fe00edd5b6..b3b3e42` (3차 완료, 1줄 일치 반영)

---

## 1차 리뷰 (`617c6070e257f0127be7e6844f5d27fe00edd5b6..49ea3d709a1c5eefb7277cf68d6948fc16eb1fcb`)

### 검토 결과
- **Critical:** 이슈 없음.
- **Important:** 2건
  1. **[수정됨] I-1. 자동 승인 퇴역 회귀 테스트가 기존 승인 분기의 복구를 검출하지 못함**
     - **위치:** `tests/workflow/AgyHumanGatePolicy.test.ts:473-487`, `tests/workflow/helpers/WfSandboxCore.ts:474-476`
     - **조치:** 공용 헬퍼의 스텁 제거는 유지하고, 해당 테스트에서 `writeRepoFile(repo, '.claude/lib/gbrain-sync.mjs', '// retired\n')`로 실 파일을 직접 생성한 뒤 4개 명령 모두 `null`인지 검증하도록 수정했다.
  2. **[수정됨] I-2. 머지 후 삭제 파일 확인 범위와 동기화 완료 조건이 불충분함**
     - **위치:** `docs/development/workflow/pr-ready.md:26-27`, `docs/development/spec/ops-gbrain.md:40-42,54-58,96-97,141-142`
     - **조치:** 삭제 파일 확인 대상을 문서·코드·HTML 등 모든 파일 삭제 포함 머지로 확대하고, 원격 동기화 완료 확인 뒤 잔류 여부를 점검하는 순서를 명시했다. 또한 문서 동기화가 먼저 체크포인트를 기록하므로 `last_commit` 일치만으로 코드 색인 완료를 단정할 수 없을 때나 완료 확인 전에는 수동 삭제를 보류하고 Grep을 사용하도록 안내했다.
- **Minor:** 3건
  1. **[수정됨] M-1. MCP 도구명(`code_def`·`code_refs`)과 기존 CLI 명칭(`code-def`·`code-refs`) 혼재**
     - **위치:** `docs/development/spec/ops-gbrain.md:85,88,106`
     - **조치:** 원격 MCP 도구 표기인 `code_def`·`code_refs`로 통일했다.
  2. **[수정됨] M-2. 공개 문서의 서버 실행 명령 비공개 원칙과 서술 불일치**
     - **위치:** `docs/development/spec/ops-gbrain.md:42,108,116,123`
     - **조치:** 공개 문서에는 코드 전체 동기화와 모델 교체 시 전체 재색인이 필요하다는 원칙만 남기고 구체적인 실행 명령·옵션은 비공개 서버 운영 가이드로 위임했다.
  3. **[수정됨] M-3. 과거 기록의 앵커 치환 개수 표기 불일치(7곳 → 9곳)**
     - **위치:** `docs/development/sessions/2026-12-25-gbrain-remote-mcp-cutover-plan.md:59,124`
     - **조치:** 계획 문서의 치환 개수를 실제와 동일한 9곳으로 수정했다.

### 1차 종합 판정
- `With fixes` (지적 사항 5건 모두 수정 완료, `invalidate` 후 2차 재리뷰 진행)

---

## 2차 재리뷰 (`49ea3d7..829bb46` / 전체 `617c6070e257f0127be7e6844f5d27fe00edd5b6..829bb46`)

- **리뷰어:** `gpt` (`gpt-6.3-astra`, `medium`)

### 검토 결과
- **Critical:** 이슈 없음.
- **Important:** 이슈 없음 (`I-1`, `I-2` 해소 확인).
- **Minor:** 1건 **[보류] M-2 잔여**
  - **위치:** `docs/development/spec/ops-gbrain.md:38,40,54,116`
  - **내용:** `42`줄에서 제거한 `--strategy code --full` 옵션이 `54`줄과 `38`·`40`줄의 일반 개념 설명에 남아 있어 1차 리뷰 기록의 「실행 명령·옵션 위임」 표현과 완전히 일치하지 않는다.
  - **보류 사유:** 실제 민감정보 노출이나 실행상 결함이 없는 저영향 표기 개선(`--strategy code --full`은 gbrain 공개 저장소의 일반 CLI 옵션)이므로 워크플로 Minor 기본 보류 기준에 따라 이번 PR에서는 추가 수정 없이 기록하고 진행한다.
- `M-1`, `M-3` 해소 확인.
- **미검증 항목 (사용자 실환경 검증 게이트):** 원격 서버 계정 Linger 활성화, Windows·Mac 클라이언트(Claude Code·Antigravity) 원격 `/mcp` OAuth 2.1 연결(`whoami`·`sources_status`·`search`)은 `user-verification` 단계에서 실측 확인한다.

### 2차 종합 판정
- `Yes — 코드 리뷰 기준` (신규 Critical·Important 회귀 없음, 필수 실환경 검증 완료 후 병합 가능)

---

## 3차 재리뷰 (`d4bab71..b3b3e42`, 리워크)

- **리뷰어:** `gpt` (`gpt-6.3-astra`, `medium`)

### 검토 결과
- **Critical:** 이슈 없음.
- **Important:** 이슈 없음 (`ops-environment.md` §6 제목 `(선택)` 제거, 오프라인 폴백 문장 및 앵커 정합성 확인).
- **Minor:** 1건 **[수정됨] M-3-1**
  - **위치:** `docs/development/spec/ops-environment.md:22`
  - **내용:** 설치 순서 요약에 `6. (선택) gbrain`이 남아 수정된 §6 제목과 불일치.
  - **조치:** `(선택)`을 제거하고 `6. gbrain → 레포 의미 검색(원격 HTTP MCP 연결). 별도 문서 참고`로 통일(리뷰 권고 1줄 일치 수정).

### 3차 종합 판정
- `Yes` (리워크 수정 및 앵커 정합성 확인 완료)
