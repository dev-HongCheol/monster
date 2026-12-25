# gbrain 원격 HTTP MCP 전환 코드 리뷰 기록 (`gbrain-remote-mcp-cutover`)

- **작성일:** 2026-12-25
- **브랜치:** `feat/gbrain-remote-mcp-cutover`
- **리뷰어:** `gpt` (`gpt-6.3-astra`)
- **리뷰 커밋:** `617c6070e257f0127be7e6844f5d27fe00edd5b6..49ea3d709a1c5eefb7277cf68d6948fc16eb1fcb` (1차)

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
