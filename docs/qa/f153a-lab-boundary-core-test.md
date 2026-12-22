# F153a 실험실 코드 분리 1단계 — 코어 포트 및 본편 6개 파일 QA

- **브랜치:** `feat/f153a-lab-boundary-core`
- **작성일:** 2026-12-22
- **계획 문서:** [`2026-12-22-f153a-lab-boundary-core-plan.md`](../development/sessions/2026-12-22-f153a-lab-boundary-core-plan.md)
- **목적:** 게임 본편 6개 파일의 실험실 직접 참조를 순수 포트(`LabPort`) 호출로 전환한 뒤, 일반 게임과 실험실 3종이 기존과 동일하게 동작하는지 확인한다.

---

## Impact Map — 변경 파일별 확인 범위

| 변경 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/logic/shared/LabPort.ts` | 신규 | 외부 모듈 참조 0건, 기본 no-op 구현체(`NOOP_LAB_BRIDGE`), 등록·초기화 API |
| `game/assets/scripts/components/lab/LabBootstrap.ts` | 신규 | Cocos `prerequisite-imports` 자동 로딩 시 `registerLabBridge(createCoreLabBridge())` 1회 실행 |
| `game/assets/scripts/systems/LabRuntime.ts` | 수정 | `hudControl` 타입을 포트(`ILabHudControl`)로 공유, `createCoreLabBridge()` 팩토리 추가 |
| `game/assets/scripts/systems/DataManager.ts` | 수정 | `resolveLab` 위임, 일반 게임 시 `vfx-lab`·`font-probe` 미로드, 실험실 URL 진입 시 상태 확정 |
| `game/assets/scripts/systems/GameManager.ts` | 수정 | `isLabStage()`·`pausesGameTimer()` 포트 호출, 실험 판 플레이어 무적 및 폰트 판정 타이머 정지 |
| `game/assets/scripts/systems/WaveManager.ts` | 수정 | `isLabStage()` 포트 호출, 실험 판 웨이브 번호 고정 |
| `game/assets/scripts/systems/EnemySpawner.ts` | 수정 | `isLabStage()`·`getTargetAlive()`·`pickSpawnPoint()` 포트 호출, 일반 게임 무할당 유지 및 비교판·측정 스폰 위치 유지 |
| `game/assets/scripts/components/enemy/EnemyController.ts` | 수정 | `isLabStage()` 포트 호출, 실험 판 피해 0·이동 정지·발사체 미발사 유지 |
| `game/assets/scripts/ui/HudController.ts` | 수정 | `registerHudControl()` 등록·해제 소유권 보호, `isHudDriven()` 양보 유지 |
| `docs/development/spec/code-conventions.md` | 수정 | `폴더 구조` 절에 `LabPort` 설명과 실험실 경계 규칙 추가 |

---

## 씬/프리팹 변경 사항

이번 슬라이스는 기존 씬(`.scene`)과 프리팹(`.prefab`)을 추가하거나 수정하지 않는다. `components/lab/LabBootstrap.ts`는 Cocos Creator 3.8의 일반 스크립트 자동 로드(`prerequisite-imports`)로 평가되므로 `main.scene`에 노드를 붙이지 않는다.

---

## 에디터 연결 체크리스트

추가하거나 변경하는 `@property` 연결은 없다. 대신 신규 TypeScript 파일 2개의 `.meta` 파일을 Cocos 에디터가 자동 생성해야 한다.

- [ ] `game/assets/scripts/logic/shared/LabPort.ts.meta` — 에디터가 자동 생성됨 확인 (`PR승인` 후 커밋 대상)
- [ ] `game/assets/scripts/components/lab/LabBootstrap.ts.meta` — 에디터가 자동 생성됨 확인 (`PR승인` 후 커밋 대상)

---

## 자동 검증 체크리스트

> 통과 근거: 2026-12-22 3차 리뷰 반영 후 `pnpm wf verify` 통과(커밋 `e6fd208`, `I-1-R` 진입 동기화 및 변이 검증 완료) — `biome` 통과, `typecheck` full 통과, `vitest` 피처 11/11 · 전체 스위트 61개 파일 2,148/2,148 통과(실패 0 · 스킵 0).

- [x] `tests/game/shared/F153aLabBoundaryCore.test.ts` 통과 (`LabPort` 기본값·`createCoreLabBridge` 실구현·HUD 핸들 소유권·비동기 재진입 세대 번호·AST 경계 가드)
- [x] 기존 실험실 관련 회귀 테스트 통과 (`MagicEffectGate.test.ts`, `UiFontProbe.test.ts`, `ScriptsFolderRefactor.test.ts`)
- [x] 통합 검사 통과 (`pnpm wf verify` — 전체 타입체크·Biome·전체 Vitest)

---

## 수동 테스트 체크리스트

Cocos Creator 에디터로 프로젝트를 열어 신규 `.meta` 파일 2개가 생성된 것을 확인한 뒤, 프리뷰 브라우저에서 아래 항목을 확인한다.

- [ ] **에디터 콘솔 확인:** 프로젝트 로드 및 `main.scene` 실행 시 `LabBootstrap` 또는 `LabPort` 관련 오류·누락 스크립트 경고가 없다.
- [ ] **일반 게임(파라미터 없음):** 적이 화면 밖에서 정상 스폰되어 플레이어를 추적하고, 플레이어 피격·적 처치·웨이브 타이머·HUD(HP·웨이브·시간·SP·마법 슬롯)가 기존과 동일하게 동작한다.
- [ ] **이펙트 측정 모드(`?lab=measure`):** 적들이 화면 안에 흩어져 제자리에 서고 피해를 받아도 죽지 않으며, 플레이어는 피해를 받지 않고 웨이브 번호가 고정된다. 측정 시작 후 이펙트 켬·끔 전환이 정상 작동한다.
- [ ] **UI 몫 측정 모드(`?lab=measure&off=ui&font=<stem>&weight=<굵기>`):** `font-probe.json`에 등록된 폰트·굵기로 열었을 때 측정 중 HUD 라벨 글자 갱신이 실험실 쪽으로 양보되고(`isHudDriven`), HUD 노드 켜기·끄기가 정상 작동한다.
- [ ] **이펙트 비교판(`?lab=compare&method=ga`):** 더미 적이 플레이어 둘레 가운데 자리(`COMPARE_LIVE_HALF`) 안에만 서서 오른쪽 격자를 가리지 않고, 후보 격자가 정상 렌더링된다.
- [ ] **폰트 판정 화면(`?lab=font`):** 후보 폰트 열과 배경 적 200마리가 정상 렌더링되고, 게임 타이머가 흐르지 않으며 플레이어와 적이 죽지 않는다.
- [ ] **씬 재진입 확인:** 일반 게임에서 게임오버 또는 메뉴 복귀 후 다시 `main.scene`으로 진입했을 때 콘솔 오류가 없고 HUD·적 스폰이 정상 복구된다.
