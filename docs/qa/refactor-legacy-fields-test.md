# 레거시 필드 정리 (`F202` · `F205`) QA 테스트 문서

- **날짜:** 2027-01-01
- **브랜치:** `feat/refactor-legacy-fields`
- **대상 슬라이스:** `refactor-legacy-fields` (`F202` · `F205`)
- **관련 계획:** [`2027-01-01-refactor-legacy-fields-plan.md`](../development/sessions/2027-01-01-refactor-legacy-fields-plan.md)

이 문서는 `enemies.json`과 `EnemyController`에 남아 있던 `xpDrop` 필드를 `spDrop`으로 바꾸고, 더 이상 소비처가 없는 `player.json`·`IPlayerBaseData`의 `speed` 필드를 제거한 뒤의 확인 범위를 기록한다.

---

## Impact Map

| 변경 파일 | 확인 범위 |
|---|---|
| `game/assets/resources/data/enemies.json` | 적 12종 모두 `xpDrop` 키가 `spDrop`으로 바뀌고 수치가 그대로 유지되는지 확인한다. |
| `game/assets/resources/data/player.json` | 미사용 `speed` 필드가 빠지고 나머지 6개 필드(`maxHp`, `collisionRadius`, `pickupRadius`, `hurtboxRadius`, `hurtboxOffsetY`, `roundDurationSec`)가 유지되는지 확인한다. |
| `game/assets/scripts/data/GameTypes.ts` | `IEnemyData.spDrop` 개명, `IPlayerBaseData.speed` 제거가 전체 TypeScript 컴파일과 테스트를 통과하는지 확인한다. |
| `game/assets/scripts/components/enemy/EnemyController.ts` | `_dropSpCrystal()`이 `this._data.spDrop`을 전달해 사망 시 기존과 같은 SP 결정을 떨어뜨리는지 확인한다. |
| `tests/game/shared/LegacyFieldsGuard.test.ts` | JSON 계약과 AST 레거시 참조 0건 가드가 통과하는지 확인한다. |
| `docs/planning/mvp-rewards-save.md` | §5 `enemies.json` 항목이 `spDrop` 현재 상태와 일치하는지 확인한다. |
| `docs/development/next-up.md` | `§0` `F207` 핸드오프 메모가 `spDrop` 기준으로 맞춰졌는지 확인한다. |

---

## 씬/프리팹 변경 사항

이번 슬라이스는 정적 JSON 데이터 키 개명과 미사용 필드 제거, 타입·호출부 정합화만 포함한다. 씬(`main.scene`), 프리팹(`.prefab`), 에셋 `.meta` 파일 변경은 없다.

---

## 에디터 연결 체크리스트

`@property` 필드 추가·삭제·개명이 없으므로 에디터 인스펙터 재연결 항목은 없다.

- [x] 해당 없음 (`@property` 및 씬/프리팹 배선 변경 없음)

---

## 수동 테스트 체크리스트

Cocos Creator 에디터에서 `main.scene`을 열어 플레이(Preview)하면서 아래 인게임 동작을 확인한다.

- [ ] 게임이 정상 시작되고 콘솔에 `enemies.json` 또는 `player.json` 파싱·로드 오류가 출력되지 않는다.
- [ ] 적을 처치했을 때 기존과 동일하게 SP 결정이 바닥에 드랍되고, 흡수 반경 안에서 자동 수집되어 SP가 정상 누적된다.
- [ ] 플레이어 피격·최대 HP·라운드 제한 시간(600초) 동작이 변경 전과 동일하며 `NaN`이나 누락된 스탯 오류가 없다.

---

## 5. 자동 검증

- **통과 근거 (2027-01-01):** `pnpm wf start-verification` 통합 검사 통과 — `biome` 통과(738ms), `typecheck` 통과(`full`, 4,133ms), 피처 테스트(`LegacyFieldsGuard.test.ts`) 4/4 통과, 전체 스위트 81개 파일 2314/2314 통과(실패 0, 스킵 0, 13,851ms).

- [x] `enemies.json` 12종 전체가 유한한 0 이상 `spDrop`을 가지고 `xpDrop`을 가지지 않는다.
- [x] `player.json`에 `speed`가 없고 필수 6개 필드가 유한 숫자로 유지된다.
- [x] `game/assets/scripts/**/*.ts` 전체에서 `xpDrop` AST 참조가 0건이다.
- [x] `GameTypes.ts`의 `IEnemyData`는 `spDrop`만 갖고 `IPlayerBaseData`는 `speed`를 갖지 않는다.
- [x] 전체 TypeScript 검사(`full`)·Biome 검사·전체 Vitest 회귀 테스트가 통과했다.
