# F198 독립 코드 리뷰 기록

- **브랜치:** `feat/f198-build-warnings`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`)
- **최신 검토 커밋:** `b21945a641a74ee6a8ffc6f5e8ea77d264c57802` (기준 `1bc0620aca8435d2cdf502c74e1c1df870bb31e3`)

---

## 1차 리뷰 (`1bc0620..fd81e83`, `reasoning_effort=high`)

### 검토 범위

- **BASE..HEAD:** `1bc0620aca8435d2cdf502c74e1c1df870bb31e3..fd81e831c76149a0400cc1f2e5c50e93f20c1c48`
- **검토 대상:** 변경 파일 10개 전체(프로덕션 6개, 테스트 1개, 문서 3개), 700줄 추가·20줄 삭제
- **제외 대상:** 워킹트리 미커밋 `SpCrystal.prefab.meta`, `main.scene`, `.claude/workflow-state.json`
- **`.meta` 확인:** 커밋 간 변경 0건, 씬·프리팹 변경 및 신규 에셋 없음
- **보안 확인:** 비밀값 노출, 권한 및 워크플로 게이트 우회 정황 없음, CSO 대상 변경 없음

### 강점

- `GameManager.ts`, `WaveManager.ts`, `SpDropManager.ts`에서 `_isPlaying` / `_checkPlaying` 1회 바인딩 콜백을 공유해 프레임·스폰당 추가 클로저 할당 없이 순환 참조를 해소했다.
- `GameManager.registerOwnedSpellsProvider()`와 `SpellCaster`의 해제 함수가 현재 등록된 공급자와 일치할 때만 비워 뒤늦은 해제가 새 등록을 덮지 않는다.
- `LocalizedLabel.ts`에서 데코레이터 타입만 `[CCString]`으로 교체했고 기존 세 씬의 `params` 8곳은 모두 빈 배열이라 직렬화 호환성이 유지된다.
- `ScriptsStructureGuard.test.ts`가 인라인 판정 검증과 전역 검사를 분리하고, BASE의 원시 생성자 1건·순환 고리 4건 검출 및 HEAD 67개 스크립트 0건을 재확인했다.

### 이슈 및 처리 결과

#### Critical

- 없음.

#### Important

- **I1. 수동 QA의 결과 화면 SP 표시 조건 불일치 — 수정됨**
  - **위치:** `docs/qa/f198-build-warnings-test.md:54`, `docs/development/sessions/2026-12-28-f198-build-warnings-plan.md:205`
  - **문제·영향:** 결과 화면(`ResultController.ts`)과 `GameResult`(`GameTypes.ts`)는 수집 SP를 보관·렌더링하지 않으므로 정상 동작에서도 수동 QA가 실패한다.
  - **처리:** 결과 화면에서는 보유 마법 목록과 도달 웨이브를 확인하고, SP는 인게임 HUD 및 씬 전환 직전 예외 없이 완료되는 `SpDropManager.collectRemainingSp()` 호출 경로로 확인하도록 QA·계획 문서를 수정했다.

#### Minor

- **M1. 웨이브 타이머 관찰 방법 불명확 — 수정됨**
  - **위치:** `docs/qa/f198-build-warnings-test.md:50-53`
  - **문제·영향:** `HudController.ts`의 타이머 라벨은 `gm.gameTimer`를 표시하므로 HUD 시간만 보면 `WaveManager.waveTimer` 정지 회귀를 놓칠 수 있다.
  - **처리:** 디버거에서 `WaveManager.waveTimer`를 확인하거나 웨이브 전환 직전 일시정지·재개로 웨이브 번호 유지/증가를 확인하도록 QA 절차를 보강했다.
- **M2. 모듈 키 충돌 시 순환 참조 누락 가능 — 보류**
  - **위치:** `tests/game/shared/ScriptsStructureGuard.test.ts:182-186,445-459`
  - **보류 사유:** 현재 `game/assets/scripts/` 67개 파일에는 `a.ts`와 `a/index.ts` 동시 존재 충돌이 없다. 기존 동작·이번 경고 해소에 영향이 없는 Minor 방어 제안이므로 이번 슬라이스 범위에서 제외한다.
- **M3. 데코레이터 가드가 `SatisfiesExpression` 및 계산 프로퍼티 `['type']` 누락 — 보류**
  - **위치:** `tests/game/shared/ScriptsStructureGuard.test.ts:31-41,91-98`
  - **보류 사유:** 현재 저장소에 해당 패턴이 없는 Minor 강화 제안이므로 이번 슬라이스 범위에서 제외한다.
- **M4. 계획 문서의 위반 합계 오기 — 수정됨**
  - **위치:** `docs/development/sessions/2026-12-28-f198-build-warnings-plan.md:200`
  - **처리:** 원시 생성자 1건과 순환 고리 4개의 합계를 `위반 4건`에서 `위반 5건`으로 정정했다.

### 종합 판정

- **병합 가능 여부:** `With fixes` (I1 수정 후 2차 재리뷰로 확인)

---

## 재리뷰 (2차, `fd81e83..b21945a`, `reasoning_effort=medium`)

### 검토 범위

- **수정분:** `fd81e831c76149a0400cc1f2e5c50e93f20c1c48..b21945a641a74ee6a8ffc6f5e8ea77d264c57802` (문서 3개, 64줄 추가·7줄 삭제)
- **전체 슬라이스:** `1bc0620aca8435d2cdf502c74e1c1df870bb31e3..b21945a641a74ee6a8ffc6f5e8ea77d264c57802` (변경 파일 11개, 757줄 추가·20줄 삭제)
- **제외 대상:** 워킹트리 미커밋 `SpCrystal.prefab.meta`, `main.scene`, `.claude/workflow-state.json`
- **`.meta`·보안 확인:** 변경 0건, 비밀값 노출 및 게이트 우회 정황 없음, CSO 대상 변경 없음

### 확인 결과

- **I1 (Important) — 수정 확인:** 결과 화면 SP 표시 요구가 삭제되고 `HudController.ts`·`GameManager.ts`·`ResultController.ts` 실제 구현과 일치한다.
- **M1 (Minor) — 수정 확인:** `WaveManager.waveTimer` 디버거 확인 및 웨이브 전환 관찰 방법이 QA 문서에 명시됐다.
- **M4 (Minor) — 수정 확인:** 계획 문서의 RED 위반 합계가 5건(원시 생성자 1건 + 순환 고리 4개)으로 정정됐다.
- **M2·M3 (Minor) — 보류 유지:** 현재 67개 스크립트에 모듈 키 충돌과 대상 구문이 없어 보류 판정이 타당하다.
- **신규 이슈:** Critical 0건, Important 0건, Minor 0건.
- **BASE vs HEAD 재현:** 검사 스크립트 67개, 원시 생성자 위반 1건 → 0건, 런타임 순환 고리 4건 → 0건, 모듈 키 충돌 0건 → 0건.

### 종합 판정

- **병합 가능 여부:** `Yes`
