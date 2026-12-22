# F153a 실험실 코드 분리 1단계 — 코드 리뷰 이슈

- **브랜치:** `feat/f153a-lab-boundary-core`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`)
- **1차 검토 범위:** `89a977ba331b805c5ef37d9572b5ba9a9e5ef1c7..f1b1929f72d09e1aa991e22284873a14fa01fd3c`
- **최신 리뷰 커밋:** `488bc83059ebf53b31b8337c6a8bfc6845fc5201`

---

## 1차 리뷰 (커밋 `f1b1929f`)

### 검토 요약

- 변경 파일 13개 전체 검토 완료 (917줄 추가, 83줄 삭제).
- `.meta` 변경 0건, UUID 교체·중복·조기 커밋 없음, `cso` 대상 변경 없음, 보안 기본선 위반 없음.
- **강점:** `LabPort.ts`의 외부 의존성 제거, `EnemySpawner` 일반 게임 경로 무할당·무난수 보존, `HudController` 핸들 소유권 보호, 기존 `LabRuntime` 상태 공유가 깔끔하게 구현됐다.
- **종합 판정:** `With fixes` (Critical 0건, Important 3건, Minor 1건).

### 이슈 목록

#### Critical

이슈 없음.

#### Important

1. **I-1 (`수정됨`) — 이전 비동기 로드가 새 씬의 실험실 상태를 덮어쓴다**
   - **위치:** `game/assets/scripts/systems/LabRuntime.ts`, `game/assets/scripts/systems/DataManager.ts`
   - **문제:** `resolveLab`이 비동기 로드 완료 뒤 최신 요청 여부를 확인하지 않고 공유 상태를 덮어쓰며, `DataManager.onDestroy()`도 이미 시작된 로드의 상태 기록을 막지 못했다.
   - **조치:** `LabRuntime.ts`에 `_resolveGeneration` 요청 세대 번호를 도입해 일반 게임 초기화를 포함한 모든 `resolveLab` 호출에서 갱신하고, 각 `await` 직후 세대가 다르면 즉시 반환하도록 수정했다. `DataManager._loadAll()`에서도 `Promise.all` 완료 직후와 `resolveLab` 완료 직후에 `this.isValid`를 확인해 파괴된 옛 컴포넌트가 새 씬 상태를 건드리지 못하게 막았다. `F153aLabBoundaryCore.test.ts`에 완료 순서 역전 회귀 테스트 2개 시나리오를 추가했다.

2. **I-2 (`수정됨`) — AST 경계 검사가 유효한 실험실 직접 참조를 놓친다**
   - **위치:** `tests/game/shared/F153aLabBoundaryCore.test.ts`
   - **문제:** `collectModuleSpecifiers`가 `ImportTypeNode`를 수집하지 않았고, 경로 해석기가 `db://assets/*` 별칭과 `.js`/`.ts` 등 확장자가 붙은 지정자를 처리하지 못했다.
   - **조치:** `ts.isImportTypeNode`를 수집기에 추가하고, `resolveModuleSpecifier`가 `db://assets/` 경로 별칭과 확장자(`.ts`/`.mts`/`.cts`/`.js`/`.mjs`/`.cjs`)를 정규화하도록 고쳤다. 검출기 단위 테스트에 누락됐던 세 가지 사례를 모두 추가했다.

3. **I-3 (`수정됨`) — 개발 정본과 주석이 현재 지원하지 않는 공개 빌드 동작을 보장한다**
   - **위치:** `docs/development/spec/code-conventions.md`, `game/assets/scripts/components/lab/LabBootstrap.ts`
   - **문제:** `SpellCaster.ts`의 직접 참조와 `systems/LabRuntime.ts` 위치가 아직 남아 있어 두 실험실 폴더를 빌드에서 빼면 컴파일이 실패하는데도, 정본과 부트스트랩 주석이 폴더 제외 시 컴파일·동작을 보장하는 것처럼 설명하고 있었다.
   - **조치:** 정본과 주석 모두 현재 보장 범위를 본편 6개 파일의 포트 전환과 미등록 시 `NOOP_LAB_BRIDGE` 기본 동작으로 한정하고, `SpellCaster.ts`와 `systems/LabRuntime.ts` 분리가 끝나기 전까지는 실험실 폴더 전체를 빌드에서 뺄 수 없다는 제약을 명시했다.

#### Minor

1. **M-1 (`보류`) — 자동 등록 진입점(`LabBootstrap.ts`)의 회귀 테스트 부재**
   - **위치:** `game/assets/scripts/components/lab/LabBootstrap.ts`, `tests/game/shared/F153aLabBoundaryCore.test.ts`
   - **사유:** 모듈 최상위 자동 등록 동작은 수동 인게임 QA에서 실험실 3종 진입으로 직접 확인하며, 본 슬라이스 범위에서 과도한 테스트 모듈 격리 비용을 들이지 않기 위해 보류한다.

---

## 2차 재리뷰 (커밋 `14eb2925`)

- **검토 범위:** `f1b1929f72d09e1aa991e22284873a14fa01fd3c..14eb29254f8267d3ae7f22bc8c5fc7080b58f9f4`
- **기존 이슈 판정:** I-2 해소, I-3 해소, I-1 런타임 해소(회귀 테스트 공백 발견), M-1 보류 유지.
- **종합 판정:** `With fixes` (Critical 0건, Important 1건, 신규 Minor 0건).

### 이슈 목록

1. **I-1-R (`수정됨`) — 이전 `font-probe` 실패 회귀 테스트가 두 번째 세대 검사를 밟지 않음**
   - **위치:** `tests/game/shared/F153aLabBoundaryCore.test.ts`
   - **문제:** `oldFontTask`를 시작한 직후 새 `resolveLab`을 호출해 첫 번째 `await` 복귀 시점에 이미 반환되므로 `rejectOldFont`가 실제 거부 함수로 교체되지 않았다.
   - **조치:** 이전 요청이 `data/font-probe` 로더에 진입해 거부 함수를 등록했다는 신호(`fontProbeEntered`)를 기다린 뒤 새 요청을 시작하도록 수정했다. `LabRuntime.ts` 187행의 두 번째 세대 검사를 일시 제거한 변이 검증에서 `expect(LabRuntime.mode.startBlocked).toBe(false)`가 실제로 실패(`true !== false`)함을 확인한 뒤 원복하고 테스트 11/11 통과를 확인했다.

---

## 3차 최종 확인 리뷰 (커밋 `488bc830`)

- **검토 범위:** `14eb29254f8267d3ae7f22bc8c5fc7080b58f9f4..488bc83059ebf53b31b8337c6a8bfc6845fc5201`
- **결과:** I-1-R 해소 확인. Critical 0건, Important 0건.
- **Minor:** M-1 보류 유지, M-2(상단 최신 리뷰 커밋 SHA 갱신)는 본 커밋에서 즉시 반영.
- **종합 판정:** `Yes` (병합 가능 — 사용자 인게임 검증 및 신규 `.meta` 2개 확인 진행).
