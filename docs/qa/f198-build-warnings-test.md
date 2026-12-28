# F198 빌드 경고(Cocos 데코레이터·Rollup 순환 참조) 해소 QA 체크리스트

- **작성일:** 2026-12-28
- **브랜치:** `feat/f198-build-warnings`
- **계획 문서:** [`2026-12-28-f198-build-warnings-plan.md`](../development/sessions/2026-12-28-f198-build-warnings-plan.md)

---

## 1. Impact Map

| 변경 파일 | 변경 요지 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/ui/LocalizedLabel.ts` | `CCString` import 추가 및 `params` 데코레이터 타입을 `[String]`에서 `[CCString]`으로 변경 | 에디터 재로드 시 `[Scene]`/`[Assets]` 경고 제거, `main.scene`·`menu.scene`·`result.scene` 정적 라벨 텍스트 표시 정상 여부 |
| `game/assets/scripts/systems/GameManager.ts` | `SpellCaster` import 제거, `registerOwnedSpellsProvider()` 추가, `_isPlaying` 바인딩 콜백을 `WaveManager.startWave()`와 `SpDropManager.setIsPlaying()`에 전달 | 게임 시작·일시정지·사망/승리 결과 화면 보유 마법 목록 스냅샷, Rollup 순환 참조 경고 제거 |
| `game/assets/scripts/components/spell/SpellCaster.ts` | `start()`에서 보유 마법 공급자 등록, `onDestroy()`에서 반환된 해제 함수 호출 | 결과 화면 보유 마법 목록 일치, 씬 재시작·파괴 시 예외 없음 |
| `game/assets/scripts/systems/WaveManager.ts` | `GameManager`·`GameState` import 제거, `startWave(isPlaying)`으로 콜백 하향 주입 | 웨이브 타이머 진행·일시정지 정지·재개·웨이브 증가, 실험 판 정지 동작 유지 |
| `game/assets/scripts/systems/SpDropManager.ts` | `setIsPlaying(isPlaying)` 및 1회 바인딩 래퍼 `_checkPlaying` 추가, `spawnSpCrystal()`에서 전달 | SP 결정 스폰·상한 병합·흡수·라운드 종료 일괄 회수 |
| `game/assets/scripts/components/combat/SpCrystalController.ts` | `GameManager`·`GameState` import 제거, `init()`에 `isPlaying` 인자 추가, `onDestroy()` 콜백 참조 정리 | 일시정지/게임오버 중 SP 결정 정지, 재개 후 흡수 비행, 풀 재사용 정상 동작 |
| `tests/game/shared/ScriptsStructureGuard.test.ts` | 전역 `@property`/`@type` 원시 생성자 금지 AST 가드, 전역 런타임 정적 순환 참조 0건 AST 가드, 판정 헬퍼 단위 검증 추가 | RED → GREEN 전이 확인 |
| `docs/development/spec/code-conventions.md` | 정적 호이스트 예시 동기화, 순환 import 금지 및 콜백 분리 패턴, 배열 `@property` Cocos 내장 타입 규칙 반영 | 문서 링크·정본 형식 검사 |

---

## 2. 씬/프리팹 변경 사항

없음. 씬(`.scene`), 프리팹(`.prefab`), `.meta` 파일은 이 슬라이스에서 생성·수정·삭제하지 않는다.

> 워킹트리에 이미 남아 있던 `game/assets/prefabs/SpCrystal.prefab.meta`와 `game/assets/scenes/main.scene` 미커밋 변경분은 이 슬라이스 범위 밖이므로 건드리지 않고 커밋에도 포함하지 않는다.

---

## 3. 에디터 연결 체크리스트

신규 `@property` 추가나 노드 재연결은 없다. 기존 직렬화 호환성만 확인한다.

- `✅` `LocalizedLabel.params` — `@property({ type: [CCString], ... })`로 타입만 교체되며, 기존 `main.scene`(4곳)·`menu.scene`(2곳)·`result.scene`(2곳)의 `params`는 모두 빈 배열(`[]`)로 직렬화되어 있다.

---

## 4. 수동 테스트 체크리스트

### 에디터 재로드 및 빌드 경고 확인

- [ ] Cocos Creator 3.8 에디터를 열어 스크립트 컴파일·재로드를 마친 뒤 콘솔에 `LocalizedLabel` 관련 `[Scene]`/`[Assets]` 경고가 출력되지 않는다.
- [ ] 프리뷰 또는 번들 빌드 콘솔에 `GameManager`·`SpellCaster`·`WaveManager`·`SpDropManager`·`SpCrystalController` 간 순환 참조(Circular dependency) 경고가 출력되지 않는다.
- [ ] `menu.scene`·`main.scene`·`result.scene`의 현지화 라벨(`LocalizedLabel`)이 모두 번역된 문자열로 표시되고 키 원문으로 깨지지 않는다.

### 인게임 수명주기 및 상태 연동 확인

- [ ] `main.scene` 플레이 시작 직후 웨이브 번호가 1부터 시작하고, 웨이브 전환 주기(기본 60초)에 웨이브 번호가 2로 올라간다(또는 디버거에서 `WaveManager.waveTimer`가 감소함을 확인한다).
- [ ] 적 처치로 떨어진 SP 결정이 짧은 대기 후 플레이어에게 가속 비행해 흡수되며, 인게임 상단 SP 수치가 증가한다.
- [ ] ESC로 일시정지(`Paused`)하면 공중에 떠 있는 SP 결정이 그 자리에 정지하고, 웨이브 전환 직전 일시정지 상태를 유지해도 웨이브가 넘어가지 않는다(또는 디버거에서 `WaveManager.waveTimer`가 멈춤을 확인한다).
- [ ] 일시정지를 해제(`Playing`)하면 멈췄던 SP 결정 비행과 웨이브 진행(디버거의 `WaveManager.waveTimer` 감소 또는 웨이브 전환)이 이어서 동작한다.
- [ ] 사망(`GameOver`) 또는 승리(`Victory`)로 결과 화면(`result.scene`)에 진입했을 때 보유 마법 목록과 도달 웨이브가 정상적으로 표시된다(현재 결과 화면과 `GameResult`는 SP를 렌더링·보관하지 않으므로 SP 수집은 인게임 HUD와 씬 전환 직전 예외 없이 완료되는 `SpDropManager.collectRemainingSp()` 호출 경로로 확인한다).
- [ ] 결과 화면에서 재시작해 `main.scene`을 다시 로드해도 콘솔 오류 없이 웨이브·SP 흡수·일시정지·결과 화면 스냅샷이 동일하게 동작한다.

---

## 5. 자동 검증 결과

통과 근거 (2026-12-28): 피처 구조 가드 9/9 (`tests/game/shared/ScriptsStructureGuard.test.ts`), 전체 스위트 78개 파일 2262/2262 (`pnpm wf start-verification`), `biome` 통과(761ms), `typecheck` full 통과(4,613ms).

- [x] `ScriptsStructureGuard.test.ts` 전역 `@property`/`@type` 원시 생성자(`String`·`Number`·`Boolean`) 금지 AST 가드 통과
- [x] `ScriptsStructureGuard.test.ts` 전역 런타임 정적 import/re-export 순환 참조 0건 AST 가드 통과
- [x] `ScriptsStructureGuard.test.ts` 인라인 AST 샘플 단위 검증(혼합 import·side-effect·re-export·2/3노드 순환·오탐 방지) 통과
- [x] `pnpm wf start-verification` 통합 검사(biome · typecheck full · 전체 vitest 2262/2262) 통과
