# scripts-folder-refactor — 테스트 체크리스트

- **브랜치:** `feat/scripts-folder-refactor`
- **정본:** [`../development/spec/code-conventions.md`](../development/spec/code-conventions.md), [`../development/spec/ops-cocos-assets.md`](../development/spec/ops-cocos-assets.md), [`../development/spec/code-i18n.md`](../development/spec/code-i18n.md), [`../design/spec/art-asset-spec.md`](../design/spec/art-asset-spec.md), [`../design/spec/art-direction.md`](../design/spec/art-direction.md), [`../planning/design-roadmap.md`](../planning/design-roadmap.md)
- **계획:** [`../development/sessions/2026-12-20-scripts-folder-refactor-plan.md`](../development/sessions/2026-12-20-scripts-folder-refactor-plan.md)
- **범위:** `game/assets/scripts/` 아래 비대한 `logic/`(31개)·`components/`(16개)를 도메인별 1단계 하위 폴더(`logic/` 7개 · `components/` 6개)로 세분화하고, `components/NodeFactoryPool.ts`를 `logic/lab/`으로 승격하며, `P-2a` 잔여 고아 `.meta` 9개를 제거한다. 이동하는 47개 파일의 `.ts.meta`는 1바이트도 수정하지 않고 짝 이동하며, 런타임 동작·데이터 스키마·씬·프리팹은 변경하지 않는다.

## Impact Map

| 변경 대상 | 확인 범위 (회귀 기준) |
|---|---|
| `game/assets/scripts/logic/` (30개 + 승격 1개 → 7개 하위 폴더) | `spell/`(8)·`enemy/`(5)·`combat/`(5)·`player/`(2)·`ui/`(4)·`shared/`(2)·`lab/`(5) 배치, 루트 직계 `.ts` 0건, 전 파일 `cc` import 0건, `.ts.meta` 짝 이동 무수정 |
| `game/assets/scripts/components/` (16개 → 6개 하위 폴더) | `spell/`(2)·`enemy/`(2)·`combat/`(1)·`player/`(2)·`shared/`(2)·`lab/`(7) 배치, 루트 직계 `.ts` 0건, 전 파일 `cc` 의존 유지, `.ts.meta` 짝 이동 무수정 |
| `game/assets/scripts/data/`·`systems/`·`ui/` (평면 유지 16개 중 11개 `import` 갱신) | `GameTypes.ts`, `systems/` 7개(`WaveManager.ts` 제외), `ui/` 3개(`HudController.ts`·`PauseController.ts`·`ResultController.ts`) 상대 경로 정합 |
| `P-2a` 잔여 고아 `.meta` 9개 삭제 | `CircleObstacle`·`RegionRenderer`·`ArenaLogic`·`FacingLogic`·`FootprintLogic`·`MoveInputLogic`·`ObstacleLogic`·`RegionLogic`·`MapManager`의 `.ts.meta` 삭제 전 씬·프리팹·에셋 참조 0건(전체 UUID 및 압축 UUID 앞 5자) 확인 |
| `tests/logic/ScriptsFolderRefactor.test.ts` (신설) | 도메인 하위 폴더 구조, `logic/` AST 순수성(`cc` import 차단), `game/assets/scripts/` 고아 `.meta` 0건 영구 가드 |
| 기존 `tests/logic/*.test.ts` 35개 | `import` 경로 갱신, `P2aArenaCut.test.ts`·`P2bCardLevelupCut.test.ts` AST 대상 경로 리터럴 4곳 갱신, `P2bCardLevelupCut.test.ts` 삭제 스크립트 부재 검사를 `collectTsFiles(SCRIPTS_ROOT)` basename 기준으로 강화 |
| 정본 6종 동기화 | `code-conventions.md`, `ops-cocos-assets.md`, `code-i18n.md`, `art-asset-spec.md`, `art-direction.md`, `design-roadmap.md` 경로·규칙·기각된 대안 반영 |
| **무변경(회귀 확인)** | `main.scene`·`menu.scene`·`result.scene`, `game/assets/prefabs/*.prefab` 9개, `tsconfig.tests.json`, `game/assets/resources/**`, 기존 63개 `.ts.meta` 내용(UUID 100% 보존) |

## 씬/프리팹 변경 사항

이번 슬라이스는 씬 3개(`main.scene`·`menu.scene`·`result.scene`)와 프리팹 9개(`Bullet.prefab`·`Enemy.prefab`·`EnemyBullet.prefab`·`ExplosionVfx.prefab`·`NovaVfx.prefab`·`OrbVfx.prefab`·`SpellRow.prefab`·`SpellSlot.prefab`·`XPItem.prefab`)를 수정하지 않는다. 이동하는 스크립트 47개의 기존 `.ts.meta`를 그대로 짝 이동하므로 모든 스크립트 UUID가 유지된다. `user-verification` 단계에서 사용자가 Cocos Creator 3.8 에디터를 열어 신규 하위 폴더 13개의 `.meta`를 자동 생성한다.

| 대상 | 경로 | 작업 | 비고 |
|---|---|---|---|
| `logic/` 신규 폴더 `.meta` 7개 | `game/assets/scripts/logic/{spell,enemy,combat,player,ui,shared,lab}.meta` | 에디터 자동 생성 | AI 직접 생성 금지(`ops-cocos-assets.md` §1) |
| `components/` 신규 폴더 `.meta` 6개 | `game/assets/scripts/components/{spell,enemy,combat,player,shared,lab}.meta` | 에디터 자동 생성 | AI 직접 생성 금지(`ops-cocos-assets.md` §1) |
| 기존 스크립트 `.ts.meta` 47개 | 이동 대상 `.ts`와 동일 위치 | 무수정 짝 이동(`git mv`) | UUID·임포트 설정 1바이트도 수정 금지 |
| `P-2a` 고아 `.ts.meta` 9개 | `components/` 2개 · `logic/` 6개 · `systems/` 1개 | 동반 삭제(`git rm`) | 참조 0건 확인 완료 대상만 제거 |
| 씬 3개 · 프리팹 9개 | `game/assets/scenes/*.scene` · `game/assets/prefabs/*.prefab` | 무변경 확인 | `Missing Script` 및 경고 0건 유지 |

## 에디터 연결 체크리스트

에디터에서 `game/` 프로젝트를 열었을 때 신규 폴더 `.meta` 13개만 생성되고, 기존 스크립트 UUID 연결이 모든 씬·프리팹에서 유지되는지 확인한다.

| 순서 | 대상 | 확인 항목 | 확인 기준 | 상태 |
|---|---|---|---|---|
| 1 | `game/assets/scripts/logic/{spell,enemy,combat,player,ui,shared,lab}.meta` | 에디터 자동 생성 | 7개 폴더 `.meta`가 untracked로 생성되고 기존 `.ts.meta` 수정(`M`)이 0건 | ❌ |
| 2 | `game/assets/scripts/components/{spell,enemy,combat,player,shared,lab}.meta` | 에디터 자동 생성 | 6개 폴더 `.meta`가 untracked로 생성되고 기존 `.ts.meta` 수정(`M`)이 0건 | ❌ |
| 3 | `game/assets/scenes/menu.scene` | 스크립트 연결 유지 | `MainMenuController` 등 `Missing Script` 0건 | ❌ |
| 4 | `game/assets/scenes/main.scene` | 스크립트 연결 유지 | `GameManager`·`PlayerController`·`SpellCaster`·`EnemySpawner`·`HudController`·`PauseController` 등 `Missing Script` 0건 (`VfxLab`은 런타임 동적 추가 컴포넌트이므로 에디터 씬 목록에 없고 수동 테스트 3절에서 확인) | ❌ |
| 5 | `game/assets/scenes/result.scene` | 스크립트 연결 유지 | `ResultController` 등 `Missing Script` 0건 | ❌ |
| 6 | `game/assets/prefabs/*.prefab` (9개) | 스크립트 연결 유지 | `Bullet`·`Enemy`·`EnemyBullet`·`ExplosionVfx`·`NovaVfx`·`OrbVfx`·`SpellRow`·`SpellSlot`·`XPItem` 모두 `Missing Script` 0건 | ❌ |

## 자동 테스트로 검증

**통과 근거(2026-12-21):** 피처 `ScriptsFolderRefactor` 5/5, 통합 검사 통과(`biome` 통과 · `typecheck` full 통과 · `vitest` 전체 57파일 2090/2090, 실패 0, 스킵 1), 순수 이동 커밋 `085084b..27de731`에서 `R100` 94건 + 고아 `.meta` 삭제 9건 확인(최종 범위 `085084b..cb50366`는 `R100` 68건 + 내용 변경 동반 `R<100` 26건).

- [x] `ScriptsFolderRefactor.test.ts` — `logic/`·`components/` 루트 직계 `.ts` 0건, 도메인 하위 폴더 명명·깊이·필수 집합, `logic/` AST `cc` import 0건, `game/assets/scripts/` 고아 `.meta` 0건 검증.
- [x] `P2aArenaCut.test.ts` · `P2bCardLevelupCut.test.ts` — 이동된 경로의 AST 검사 및 basename 기반 삭제 파일 부재 검사 통과.
- [x] `pnpm wf verify` — `game/tsconfig.json` 및 `tsconfig.tests.json` 타입 검사, Vitest 전체, Biome 린트·포맷 통과.
- [x] `pnpm wf check-links` — 정본 6종·세션·QA 문서 링크 및 앵커 깨짐 0건 확인.
- [x] `git diff --name-status -M 085084b..27de731` — 순수 이동 커밋에서 `.ts` 47개와 `.ts.meta` 47개 `R100` 94건 및 고아 `.meta` 9개 삭제 확인(최종 범위 `085084b..cb50366`는 `import` 갱신 반영으로 `R100` 68건·`R<100` 26건).

## 수동 테스트 체크리스트

### 1. 에디터 오픈 및 `.meta` 무결성 확인

- [ ] Cocos Creator 3.8 에디터를 열어 `feat/scripts-folder-refactor` 브랜치의 `game/` 프로젝트를 임포트한다.
- [ ] 에디터 오픈 직후 `git status`에서 untracked 파일이 정확히 13개 신규 하위 폴더 `.meta`(`logic/` 7개 + `components/` 6개)뿐이고, 기존 63개 `.ts.meta`에 수정(`M`)이 0건인지 확인한다.
- [ ] Cocos 에디터 콘솔에 `Missing Script` 및 스크립트 컴파일 경고가 0건인지 확인한다.

### 2. 3씬 전이 및 기본 전투 인게임 확인

- [ ] `menu.scene`에서 시작 버튼을 눌러 `main.scene`으로 정상 진입한다.
- [ ] 전투 중 마법 자동 발사·적 스폰 및 피격·SP 결정 자석 수확·HUD 갱신·일시정지 토글이 오류 없이 동작한다.
- [ ] 사망 또는 라운드 만료로 `result.scene`에 진입하고 통계·재시작 버튼이 정상 동작한다.

### 3. 실험실(`?lab=compare`) 및 `PR승인` 게이트 확인

- [ ] 브라우저 프리뷰 URL에 `?lab=compare`를 붙여 진입했을 때 `components/lab/`·`logic/lab/` 모듈이 오류 없이 비교판을 띄우며 콘솔 오류가 0건인지 확인한다.
- [ ] `PR승인` 뒤 `approve-pr` 실행 전에 13개 신규 폴더 `.meta`를 커밋·푸시하고 `pnpm wf check-meta`와 `full` 타입 검사 통과를 확인한다.
