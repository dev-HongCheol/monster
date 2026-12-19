# p2c-sp-crystal-timer — 테스트 체크리스트

- **브랜치:** `feat/p2c-sp-crystal-timer`
- **정본:** [`../development/spec/code-i18n.md`](../development/spec/code-i18n.md), [`../planning/pivot-roadmap.md`](../planning/pivot-roadmap.md)
- **계획:** [`../development/sessions/2026-12-18-p2c-sp-crystal-timer-plan.md`](../development/sessions/2026-12-18-p2c-sp-crystal-timer-plan.md)
- **범위:** 순수 로직 `SpCrystalLogic.ts`를 신설하고 기존 `XPItemController`·`ExperienceManager`를 중앙 플레이어 자석 비행과 활성 상한 80개 고액 병합 구조로 전환한다. `player.json`에 일반 라운드 기본 시간 `roundDurationSec: 600`(10분)을 추가해 `GameManager`가 씬 직렬화 값 `900`보다 우선 적용하게 하며, `HudController`가 비어 있던 `levelLabel` 자리에 라운드 누적 SP(`hud.sp`)를 표시한다.

## Impact Map

| 변경 파일 | 확인 범위 (회귀 기준) |
|---|---|
| `logic/SpCrystalLogic.ts` (신설) | 자석 지연·가속 비행·오버슈트 방지 흡수, 활성 상한 80개 군집 최저액·전체 최근접 병합 대상 선정, 누적 SP 단일 기준 고액 티어 3단계(전 티어 공통 `scale: 0.6`·티어별 RGB), 비정상·경계 입력 안전 가드 |
| `components/XPItemController.ts` | `@ccclass`·`@property`(`playerNode`·`xpValue`·`pickupRadius`) 유지, 자석 비행·고액 시각 적용(`node.setScale`·`sprite.color`), 풀 재사용 시 누적 SP 기준 시각 초기화, `mergeSp`·`consumeUnabsorbed` 멱등성 |
| `systems/ExperienceManager.ts` | 공개 계약(`collectedAmount`·`addCollected`·`spawnXpItem`) 유지, `value <= 0` 차단, 활성 상한 80개 초과 시 제자리 병합, 끝 요소 맞바꿈 제거, `collectRemainingSp()` 전액 회수 및 `onDestroy` 정리 |
| `resources/data/player.json` · `data/GameTypes.ts` · `systems/GameManager.ts` | `roundDurationSec: 600` 추가 및 `main.scene` `"gameDuration": 900` 우선 대체, `_snapshotResult()` 미흡수 SP 회수 및 `_roundDurationSec` 기준 `survivalSec` 계산, 실험실 타이머 정지(`pausesGameTimer`) 보존 |
| `ui/HudController.ts` · `resources/i18n/ko.json` · `en.json` | `hud.sp` 한·영 카탈로그 추가, `levelLabel`에 천단위 콤마 라운드 누적 SP 표시, `LabRuntime.hudDriven` 측정 중 쓰기 양보 |
| `tests/logic/P2cSpCrystalTimer.test.ts` (신설) · `tests/logic/P2bCardLevelupCut.test.ts` | `SpCrystalLogic` 전 함수·200드롭 보존 불변식·`player.json` 및 `hud.sp` 계약 검증, `HudController`의 `ExperienceManager` 재연결 반영 |
| 정본 2종 (`code-i18n.md` · `pivot-roadmap.md`) | `main.scene` 코드 구동 라벨 수 `HudController 4` 갱신, 일반 라운드 기본 타이머 10분(600초) 기준 및 용어(`라운드`·`roundDurationSec`) 통일, 기각된 대안에 60초 단축안 기록 |
| **무변경(회귀 확인)** | `main.scene` · `XPItem.prefab` · `EnemyController.ts` · `WaveManager.ts` · `VfxLab.ts` · `I18nKeyGuard.test.ts` |

## 씬/프리팹 변경 사항

이번 슬라이스는 `main.scene`과 `XPItem.prefab`을 수정하지 않는다(기존 `@ccclass`·`@property`·프리팹 GUID 유지). `user-verification` 단계에서 사용자가 Cocos Creator 3.8 에디터를 열어 신규 스크립트 1개(`SpCrystalLogic.ts`)의 `.meta`를 자동 생성하고 기존 배선 정합성만 확인한다.

| 대상 | 경로 | 작업 | 비고 |
|---|---|---|---|
| 신규 `.meta` 생성 | `game/assets/scripts/logic/SpCrystalLogic.ts` | 에디터 자동 생성 | AI 직접 생성 금지(`ops-cocos-assets.md` §1) |
| 프리팹 유지 확인 | `game/assets/prefabs/XPItem.prefab` | 무변경 확인 | `XPItemController`의 `playerNode`·`xpValue`·`pickupRadius` 및 `Sprite` 유지 |
| 씬 매니저 유지 확인 | `Canvas > GameManager` · `Canvas > ExperienceManager` | 무변경 확인 | `main.scene` `"gameDuration": 900`은 폴백으로 유지, 런타임은 `player.json` `600` 우선 적용 |
| HUD 라벨 유지 확인 | `UICanvas > HUD` (`HudController`) | 무변경 확인 | `levelLabel`이 라운드 누적 SP(`hud.sp`) 표시로 재활용되고 `xpBar`는 비활성 유지 |

## 에디터 연결 체크리스트

`main.scene`과 `XPItem.prefab`의 기존 연결이 깨지지 않았는지, 신규 `.meta` 1개가 정상 생성됐는지 에디터에서 확인한다.

| 순서 | 대상 | `@property` / 확인 항목 | 확인 기준 | 상태 |
|---|---|---|---|---|
| 1 | `game/assets/scripts/logic/SpCrystalLogic.ts.meta` | 에디터 자동 생성 | Cocos Creator 3.8로 프로젝트 오픈 시 자동 생성되고 콘솔 컴파일 오류 0건 | ✅ (1차 확인) |
| 2 | `game/assets/prefabs/XPItem.prefab` | `XPItemController` · `Sprite` | `Missing Script` 없고 `playerNode`·`xpValue`·`pickupRadius` 슬롯 및 흰색 `Sprite` 유지 | ✅ (1차 확인) |
| 3 | `Canvas > GameManager` | `gameDuration` · `deathSequence` | `Missing Script` 없고 기존 배선 유지 | ✅ (1차 확인) |
| 4 | `Canvas > ExperienceManager` | `ExperienceManager` 컴포넌트 | `Missing Script` 없이 정상 부착 유지 | ✅ (1차 확인) |
| 5 | `UICanvas > HUD` (`HudController`) | `timerLabel` · `levelLabel` 외 기존 6개 프로퍼티 | 8개 프로퍼티 참조가 모두 깨지지 않고 유지됨 | ✅ (1차 확인) |

## 자동 테스트로 검증

**통과 근거(2026-12-19 2차 리워크 검증):** 피처 `P2cSpCrystalTimer` 17/17, 통합 검사 통과(`biome` · `typecheck` full · `vitest` 전체 55파일 2030/2030, 실패 0, 스킵 1).

- [x] `P2cSpCrystalTimer.test.ts` — `SpCrystalLogic`(`shouldSpawnSpCrystal`·`stepSpCrystal`·`selectSpMergeTarget`·`resolveSpCrystalVisual`·200드롭 보존 불변식) 및 `player.json` `roundDurationSec`·`ko.json`/`en.json` `hud.sp` 계약 검증.
- [x] `P2bCardLevelupCut.test.ts` — `HudController`의 `ExperienceManager` 재연결 반영 후 나머지 절단 단언 전체 통과.
- [x] `I18nKeyGuard.test.ts` — `hud.sp` 추가 후 카탈로그·코드 키 정합 영구 게이트 통과.
- [x] `pnpm wf verify` — TypeScript 타입 검사, Biome 린트, Vitest 전체 테스트, `check-links`·정본·백로그 가드 통과.

## 수동 테스트 체크리스트

### 1. 에디터 `.meta` 생성 및 콘솔 점검

- [x] `feat/p2c-sp-crystal-timer` 브랜치에서 Cocos Creator 3.8 에디터로 `game/` 프로젝트를 열어 `SpCrystalLogic.ts.meta`가 자동 생성되는지 확인한다.
- [x] `main.scene`과 `XPItem.prefab`을 편집하지 않은 상태에서 콘솔 `Missing Script` 및 컴파일 경고가 0건인지 확인한다.
- [x] `PR 승인` 뒤 `approve-pr` 실행 전에 `game/assets/scripts/logic/SpCrystalLogic.ts.meta`를 커밋·푸시하고 `pnpm wf check-meta` 통과를 확인한다.

### 2. 인게임 SP 자석 수확·고액 병합·HUD SP 표시 확인

- [x] 일반 플레이 프리뷰 실행 시 좌하단 라벨이 `SP 0`으로 시작하고, 구 노란 XP 바가 표시되지 않는지 확인한다.
- [x] 적 처치 시 떨어진 SP 결정이 잠시(약 0.15초) 머문 뒤 중앙 플레이어 쪽으로 가속 비행해 흡수되며, 흡수될 때마다 좌하단 SP 숫자가 천단위 콤마 형식으로 즉시 증가하는지 확인한다.
- [ ] 다수의 적이 연속 처치되어 결정이 많이 쌓이는 상황에서도 화면이 끊기지 않고, 모든 SP 결정이 적 미사일과 겹치지 않는 축소 크기(12×12px, `scale: 0.6`)로 통일되며 누적 SP 60 이상(골드)·200 이상(마젠타) 고액 결정이 색으로 구분 표시되는지 확인한다. *(리워크에서 전 티어 `scale: 0.6` 통일 및 누적 SP 단일 기준으로 변경해 재확인 필요)*

### 3. 10분 라운드 타이머·생존 시간·실험실 호환 확인

- [ ] 일반 플레이 시작 시 상단 타이머가 `10:00`(600초)에서 카운트다운되는지 확인한다. *(리워크에서 `player.json` 키를 `roundDurationSec`으로 변경해 재확인 필요)*
- [ ] 플레이어 사망(HP 0)으로 결과 화면(`result.scene`)에 진입했을 때 생존 시간이 `15:00` 기준 오차 없이 실제 플레이 경과 시간으로 정확히 표시되는지 확인한다. (만료 승리 경로를 즉시 확인하려면 검증 중 `player.json`의 `roundDurationSec`을 임시로 `10` 등으로 낮춰 `00:10` 만료 후 결과 화면 생존 시간 `00:10` 표시를 확인한 뒤 다시 `600`으로 복원한다.) *(리워크 키 변경 후 재확인 필요)*
- [x] 폰트 판정 화면(`?lab=font`)에서 타이머가 정지(`pausesGameTimer()`)하고 콘솔 오류가 0건인지 확인한다.
- [x] UI 몫 측정(`?lab=measure&off=ui&font=UiSans&weight=500`)에서 `LabRuntime.hudDriven` 4라벨 측정이 `HudController`와 충돌하지 않고 콘솔 오류 0건으로 동작하며, 비교판(`?lab=compare&method=ga`)도 콘솔 오류 0건으로 유지되는지 확인한다.
