# p2b-card-levelup-cut — 테스트 체크리스트

- **브랜치:** `feat/p2b-card-levelup-cut`
- **정본:** [`../development/spec/code-i18n.md`](../development/spec/code-i18n.md), [`../development/spec/code-conventions.md`](../development/spec/code-conventions.md)
- **계획:** [`../development/sessions/2026-12-18-p2b-card-levelup-cut-plan.md`](../development/sessions/2026-12-18-p2b-card-levelup-cut-plan.md)
- **범위:** 구 v0.1 뱀서라이크의 인게임 카드 선택과 경험치 레벨업 자산 10개 파일을 영구 절단하고, `DataManager`·`DeckManager`·`ExperienceManager`·`GameManager`·`HudController`·`i18n`·`FontProbe`·정본 2종의 소비처와 가드를 정리한다.

## Impact Map

| 변경 파일 | 확인 범위 (회귀 기준) |
|---|---|
| 영구 삭제 10개 파일 (`DeckLogic.ts`·`ExperienceLogic.ts`·`CardSelectPanel.ts`·`cards.json`·`experience.json`·관련 단위 테스트 5개) | 삭제 후 전체 타입 검사·린트·테스트 통과 및 잔여 import·데이터 로드 0건 |
| `systems/DataManager.ts` | `cards.json`·`experience.json` 로드와 `cards`·`xpData` 접근자 제거, 나머지 4개 JSON(`player`·`spells`·`enemies`·`spawn-table`) 병렬 로드 유지 |
| `systems/DeckManager.ts` | `DeckLogic`·패시브 6종·`drawCards`·`applyCard`·`debugEnhancement` 제거, 마법 강화 배율 6종·`resultSpellSnapshots`·DEV 시드 적용 유지 |
| `systems/ExperienceManager.ts` | `ExperienceLogic`·`DeckManager` 참조·레벨업 콜백 제거, 드롭 풀링(`spawnXpItem`)·기본 픽업 반경 캐시·런 누적 수집량(`collectedAmount`·`addCollected`) 유지 |
| `data/GameTypes.ts` · `systems/GameManager.ts` · `logic/PauseMenuLogic.ts` | `GameState.LevelUp`·`IXPData`·`enterLevelUp`·`resumeFromLevelUp` 제거, 4상태(`Playing`·`Paused`·`GameOver`·`Victory`) 전이 및 `GameResult` 정산 호환(`level=1`, 패시브 6종 `0`) 유지 |
| `ui/HudController.ts` · `logic/HudFormatLogic.ts` | `cardSelectPanel`·`_handleStateChange`·`_updateXpInfo`·`barFillStartX` 제거, 일반 플레이에서 `xpBar` 비활성 숨김 및 `levelLabel` 빈 문자열 유지, `?lab=measure&off=ui` 4라벨 측정 호환 유지 |
| `resources/i18n/ko.json` · `en.json` · `components/FontProbe.ts` | 고아 키 12개(`hud.level`, `card.add_magic`, 정적 카드 5종 `name`/`desc`) 제거, `FontProbe._tallestCard()` 정적 카드 5종 참조 제거 및 `?lab=font` 생키 노출 없음 |
| `tests/logic/P2bCardLevelupCut.test.ts` · `tests/helpers/I18nKeyGuard.ts` · `tests/logic/I18nKeyGuard.test.ts` · `tests/logic/PauseMenu.test.ts` | 절단 정적 계약(AST)·i18n 정합 영구 게이트·`PauseMenuLogic` 및 `HudFormatLogic` 회귀 자동 검증 |
| 정본 2종 (`code-i18n.md`·`code-conventions.md`) | `cards.json`·`CardSelectPanel`·`card.add_magic`·`HudController` 레벨 키 참조 정리 및 `pnpm wf check-links` 통과 |
| **무변경(회귀 확인)** | `EnhancementLogic.ts` 및 마법 강화 테스트 7개(`P-3a` 경계), `XPItemController.ts`·`EnemyController.ts` 드롭 스폰(`P-2c` 경계), `ResultController.ts`·`ResultStatsLogic.ts`(`P-3d` 경계), `VfxLab.ts` |

## 씬/프리팹 변경 사항

구현 커밋 완료 뒤 `user-verification` 단계에서 사용자가 Cocos Creator 3.8 에디터로 `game/assets/scenes/main.scene`의 카드 선택 패널 노드를 삭제한다. (`DeckManager`와 `ExperienceManager`는 `P-2c`·`P-3a`에서 배선을 이어받기 위해 씬 노드와 UUID를 유지한다.)

| 대상 | 경로 (`main.scene` Hierarchy) | 작업 | 비고 |
|---|---|---|---|
| 노드 삭제 | `UICanvas > CardSelectPanel` | 부모 노드째 삭제 | 삭제된 `CardSelectPanel` 컴포넌트와 하위 `CardButton_0`~`CardButton_2` 일괄 제거 |
| 인스펙터 확인 | `UICanvas > HUD` (`HudController`) | 배선 유지 확인 | `cardSelectPanel` 슬롯 제거 확인, 나머지 8개 프로퍼티 유지 및 오류 없음 확인 |
| 노드 유지 확인 | `Canvas > DeckManager` | 인스펙터 확인 | 슬림화된 `DeckManager` 컴포넌트 정상 부착, `Missing Script` 없음 확인 |
| 노드 유지 확인 | `Canvas > ExperienceManager` | 인스펙터 확인 | 슬림화된 `ExperienceManager` 컴포넌트 정상 부착, `Missing Script` 없음 확인 |

## 에디터 연결 체크리스트

`UICanvas > HUD`에 부착된 `HudController`의 유지 프로퍼티 8개와 씬 매니저 노드 상태를 에디터에서 확인한다.

| 순서 | 대상 (`main.scene` Hierarchy) | `@property` / 확인 항목 | 확인 기준 | 상태 |
|---|---|---|---|---|
| 1 | `UICanvas > CardSelectPanel` | 노드 삭제 | Hierarchy에서 `CardSelectPanel`과 하위 `CardButton_0`~`CardButton_2` 제거됨 | ⬜ |
| 2 | `UICanvas > HUD` (`HudController`) | `cardSelectPanel` 슬롯 제거 | 인스펙터에 `cardSelectPanel` 프로퍼티가 표시되지 않음 | ⬜ |
| 3 | `UICanvas > HUD` (`HudController`) | `hpLabel` · `waveLabel` · `timerLabel` · `levelLabel` · `hpBar` · `xpBar` · `spellSlotPrefab` · `spellSlotContainer` | 기존 8개 프로퍼티 참조가 깨지지 않고 그대로 연결됨 | ⬜ |
| 4 | `Canvas > DeckManager` | `DeckManager` 컴포넌트 | `Missing Script` 없이 정상 유지됨 | ⬜ |
| 5 | `Canvas > ExperienceManager` | `ExperienceManager` 컴포넌트 | `Missing Script` 없이 정상 유지됨 | ⬜ |
| 6 | `main.scene` 저장 및 재확인 | 콘솔 경고 확인 | 저장 후 재오픈·프리뷰에서 `Missing Script` 경고 0건 | ⬜ |

## 자동 테스트로 검증

**통과 근거(2026-12-18):** 피처 `P2bCardLevelupCut` 11/11(갱신 3파일 28/28), `pnpm wf start-verification` 통합 검사 통과(`biome` · `typecheck` full · `vitest` 전체 54파일 2013/2013, 스킵 1).

- [x] `P2bCardLevelupCut.test.ts` — 삭제 대상 5개 자산 부재, 전체 스크립트 AST 정적 계약(`DeckLogic`·`ExperienceLogic`·`CardSelectPanel`·`IXPData`·`GameState.LevelUp`·`barFillStartX` 부재 및 슬림 매니저 인터페이스), `ko.json`/`en.json` 12개 키 제거·`FontProbe` 정적 카드 참조 제거, `PauseMenuLogic`·`HudFormatLogic` 유지 동작 회귀 검증.
- [x] `I18nKeyGuard.test.ts` — `cards.json` 도메인 제거 후 픽스처 및 실제 카탈로그 영구 정합 게이트 통과.
- [x] `PauseMenu.test.ts` — 4상태(`Playing`·`Paused`·`GameOver`·`Victory`) ESC 토글 동작 통과.
- [x] `pnpm wf verify` — TypeScript 전체 타입 검사, Biome 린트, Vitest 전체 테스트, `check-links`·정본·백로그 가드 통과.

## 수동 테스트 체크리스트

### 1. 에디터 씬 및 고아 `.meta` 정리

- [ ] `feat/p2b-card-levelup-cut` 브랜치에서 Cocos Creator 3.8 에디터로 `game/` 프로젝트를 연다.
- [ ] `main.scene`의 `UICanvas > CardSelectPanel` 노드를 하위 버튼(`CardButton_0`~`CardButton_2`)과 함께 삭제한다.
- [ ] `UICanvas > HUD`의 `HudController` 인스펙터에서 `cardSelectPanel` 슬롯이 사라졌고, 나머지 8개 프로퍼티 배선에 오류가 없는지 확인한다.
- [ ] `Canvas > DeckManager`와 `Canvas > ExperienceManager` 노드가 `Missing Script` 없이 유지되는지 확인한다.
- [ ] `main.scene`을 저장(`Ctrl+S`)하고 Assets 패널 갱신 뒤 콘솔을 비우고 씬을 다시 열거나 프리뷰를 실행해 `Missing Script` 경고가 0건인지 확인한다.
- [ ] `PR 승인` 뒤 `approve-pr` 실행 전에 삭제 대상 고아 `.meta` 5건(`DeckLogic.ts.meta`, `ExperienceLogic.ts.meta`, `CardSelectPanel.ts.meta`, `cards.json.meta`, `experience.json.meta`)이 모두 정리되었는지 `pnpm wf check-meta`와 `git ls-files 'game/assets/**/*.meta'`로 확인한다.

### 2. 인게임 동작 확인

- [ ] 일반 게임 프리뷰에서 하단 노란 XP 바와 `"Lv.1"` / `"LevelLabel"` 문자열이 화면에 보이지 않는다.
- [ ] 적 처치 시 드롭 아이템이 정상 생성되고 50px 반경 내 근접 드롭을 흡수해도 카드 선택 팝업이나 게임 정지 없이 전투가 계속 진행된다.
- [ ] ESC 일시정지·재개·재시작·메인 메뉴 이동과 플레이어 사망 시 결과 화면(`result.scene`) 전환·재시도가 콘솔 오류 없이 동작한다.
- [ ] 실험실 화면(`?lab=font`, `?lab=measure&off=ui`, `?lab=compare`)이 콘솔 오류와 생키 노출 없이 동작하고, `?lab=measure&off=ui` 측정 종료 뒤 일반 플레이에 잔여 레벨 문구가 남지 않는다.
