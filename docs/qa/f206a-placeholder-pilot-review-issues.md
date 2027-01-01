# F206a 독립 코드 리뷰 이슈 기록

- **대상 브랜치:** `feat/f206a-placeholder-pilot`
- **리뷰 커밋:** `8159e9f9e1d049af8ebdbe155837df5e21df11f5..c233b581` (1차 `fe12d394`, 2차 재리뷰 `d59666b6`, 3차 리워크 재리뷰 `c233b581`)
- **리뷰어:** Gemini (1차 `Gemini Neon (XHigh)` · 2·3차 재리뷰 `inherit` 읽기 전용 서브에이전트)
- **계획 문서:** [`2027-01-01-f206a-placeholder-pilot-plan.md`](../development/sessions/2027-01-01-f206a-placeholder-pilot-plan.md)
- **1차 판정:** `With fixes` (Critical 2건 수정 후 재리뷰 진행)
- **최종 판정 (3차 재리뷰):** `Yes` (Critical 0 · Important 0)

---

## 1차 리뷰 결과 (`8159e9f9..fe12d394`)

### 확인 범위 및 `.meta` 상태

- 변경 파일 11개 전체 검토(텍스트 diff 8개 + PNG 3장 직접 열람·`256×256` RGBA 외곽 잘림 0픽셀 검증) 및 관련 기존 파일 10개 교차 확인.
- `.meta` 변경 0건, 신규 에셋 대응 `.meta` 미생성 확인([`ops-cocos-assets.md`](../development/spec/ops-cocos-assets.md) 준수).

### Critical

1. **수정됨 (`d59666b6`) — 프레임 변위 `moveDx`를 고정 `1px` 데드존과 비교해 좌우 반전이 실패함 (`EnemyController.ts:280` · `EnemyVisualRig.ts:173-177`)**
   - **원인:** 이동한 프레임에 `dt` 비례 1프레임 X 변위(`speed * dt * cosθ`)를 넘겼으나 두억시니(`speed=70px/s`, 60 FPS 최대 `1.167px`)와 처녀귀신(대각선·고주사율·슬로우)은 `|moveDx| <= 1` 구간에서 반전되지 않고 등을 돌린 채 접근한다.
   - **조치:** 프레임률·속도에 독립적인 플레이어 상대 X 거리(`toPlayerDx = pp ? pp.x - this.node.position.x : 0`)를 `TARGET_DX_DEADZONE_PX = 1` 기준으로 사용하도록 수정.

2. **수정됨 (`d59666b6`) — 두억시니 예고·스윙 중 단위 벡터 `lockDirX`가 `deadzone = 1`에 걸려 반전되지 않음 (`EnemyVisualRig.ts:173-177` · `EnemyRigLogic.ts:116-122`)**
   - **원인:** `_attackLockDir.x`는 `[-1, 1]` 범위의 정규화 단위 벡터인데 엄격 부등호(`dx > 1`, `dx < -1`) 데드존에 통과시켜 방향 교정 분기가 한 번도 작동하지 않는다.
   - **조치:** `EnemyRigLogic.ts`에 `LOCK_DIR_DEADZONE = 0.02`와 `resolveRigFacing` 순수 함수를 추가해 단위 벡터와 픽셀 거리의 데드존을 분리하고 `EnemyRigLogic.test.ts`에 회귀 방지 테스트를 추가.

### Important

- 이슈 없음.

### Minor (보류 및 주석 정리)

1. **`EnemyController.ts` 실제 줄 수 816줄 (`39,354 B`)** — 바이트 크기는 40 KiB 한도 안쪽이며 런타임 오작동은 없다. PowerShell `Get-Content` 집계 오차와 `biome` 포맷 결과 816줄로 확인되었고, 후속 `F206b` 확장 시 시각·플래시·틴트 상태를 `EnemyVisualRig`로 추가 위임해 800줄 이내로 줄인다. (보류)
2. **정지·빙결(`canAnimate = false`) 진입 시 1프레임 포즈 스냅 (`EnemyVisualRig.ts:165-198`)** — 피격 반동을 정지 중에도 보여 주기 위한 부수 효과로, 치명적 버그가 아니다. (보류)
3. **일시정지 중 피격 플래시와 반동 포즈 타이밍 비동기화 (`EnemyController.ts:261-286`)** — 해제 즉시 복구되며 기존 `_updateFlash` 위치에서 이어진 동작이다. (보류)
4. **두억시니 `bind()` 직후 첫 `updateAlive()` 전 `PartPivot` 초기 각도 `0°` (`EnemyVisualRig.ts:233`)** — 일반 게임은 화면 밖 스폰이라 보이지 않는다. (보류)
5. **`onLoad()` 주석 및 계획 문서 세부 문구 미정합 (`EnemyController.ts:169`, 계획 문서 §2.1·§3.4)** — `onLoad()` 주석은 수정됨(`d59666b6`). 계획 문서의 미정의 기호 `ㄴ` 및 `bind` 시그니처 표기는 후속 문서 정리에 반영한다. (부분 수정됨 / 문서 표기 보류)

### 정책 · 설계 의견 (기록 전용)

- 후속 10종(`F206b`)은 `kite`·`zigzag`·`lunge`가 포함되므로, 이번 `resolveRigFacing` 분리 구조를 기반으로 확장하고 `EnemyController.ts`의 시각 상태를 `EnemyVisualRig`로 추가 위임할 만하다.

---

## 재리뷰 (2차 — `fe12d394..d59666b6`)

- **확인 범위:** 증분 diff 변경 파일 6개 전체 검토 및 `.meta` 변경 0건 확인. (메인 세션 `pnpm wf verify` 결과: `biome` 통과 · `typecheck` full 통과 · `vitest` 파일 81개 `2,344/2,344` 통과 · `check-links` 518개 통과.)
- **Critical #1·#2 해소 확인:** `toPlayerDx` 전환, `LOCK_DIR_DEADZONE = 0.02`·`resolveRigFacing` 순수 함수 분리, `EnemyRigLogic.test.ts` 회귀 방지 테스트 3건 추가, `onLoad()` 주석 정리(Minor #5(a)) 모두 정상 반영 확인.
- **회귀·수명주기:** `EnemyController.update()`의 `moved`는 `evalDueokshiniPose` 걷기/대기 분기에 정상 사용되며, `reset()` → `deactivate()` → `bind()` → `_resetTransformAndClock()` 경로에 상태 이월 없음.
- **신규 이슈:**
  - **Critical:** 이슈 없음.
  - **Important:** 이슈 없음.
  - **Minor (보류):** (1) `resolveFacing` JSDoc의 `@param deadzone` 단위 표기(`px` → `px 또는 정규화 성분`, 동작 영향 없음). (2) `resolveRigFacing` 정확 경계값(`±0.02`, `±1`) 직접 단언(하위 `resolveFacing` 테스트에서 검증됨).
- **최종 판정:** **병합 가능 (`Yes`)** — 미검증 항목은 Cocos 에디터 `.meta` 생성·슬롯 3개 연결 및 인게임 시각 확인(`user-verification` 단계 진행).

---

## 재리뷰 (3차 — `1a39747c..c233b581`, 리워크)

- **확인 범위:** 변경 파일 7개 전체 검토(`EnemyRigLogic.ts`, `EnemyVisualRig.ts`, `EnemyController.ts`, `EnemyRigLogic.test.ts`, `docs-glossary.md`, `backlog-implement.md`, `f206a-placeholder-pilot-test.md`) 및 디스크 `.meta` 6개·`Enemy.prefab` UUID 교차 검증. (통합 검사: `biome` 통과 · `typecheck` full 통과 · `vitest` 파일 81개 `2,344/2,344` 통과 · `check-links` 518개 통과 · `check-qa` 통과.)
- **요구사항 정합 확인:**
  - 두억시니 걷기 `stepTilt` 각도 `6°` → `1.0°`, 피격 반응 회전 반동 제거 및 눌림(`scaleX +6% / scaleY -6%`)만 적용 확인.
  - `RIG_FACING_DEADZONE`·`CHEONYEO_RIG`·`DUEOK_RIG`·`CHEONYEO_VISUAL`·`DUEOK_VISUAL`·`ENEMY_TINT` 객체화 및 호버용 JSDoc 확인, 구 상수명·`모션 시계`·`HTML Canvas` 잔여 0건.
  - `docs-glossary.md`에 `위상 시드`·`공격 잠금 벡터` 추가(`canon-done`), `backlog-implement.md`에 `F300` 추가, `Enemy.prefab` 슬롯 3개 연결(`@f9941`) 및 `.meta` 6개 UUID 중복 없음 확인.
- **신규 이슈:**
  - **Critical:** 이슈 없음.
  - **Important:** 이슈 없음.
  - **Minor (보류):**
    1. `CHEONYEO_RIG.hitRecoil`과 `DUEOK_RIG.hitSquash`의 `scaleX`/`scaleY` 증감 부호 규약 통일 여지(`EnemyRigLogic.ts:42-49, 76-81`). 현재 JSDoc과 부호가 일치해 버그는 아니므로 보류.
    2. `F300` 요약의 `5개 파일 8곳`은 `logic/` 내부 기준이며, `components/lab/VfxFactory.ts:427`에도 동일 인라인 식이 1곳 있다. `F300` 착수 시 포함 여부를 판단.
    3. `EnemyController.ts:51-57`의 기존 단독 `§14`·`§6` 주석은 `F181` 추적 대상이므로 이번 리워크 범위에서 유지.
- **정책 · 설계 의견 (기록 전용):**
  - 두억시니 걷기 기울임(`±1.0°`)이 대기 기울임(`Math.sin(t * 1.4) * 1.5`, 최대 `±1.5°`)보다 작아졌다. 인게임 재검증 시 걷다가 멈출 때 오히려 더 크게 기우는 느낌이 있는지 확인하고, 필요 시 조정한다.
- **최종 판정:** **병합 가능 (`Yes`)** — 임시 테스트용 `spawn-table.json`은 인게임 재검증 후 반드시 원복하고, 신규 `.meta` 6개와 `Enemy.prefab`은 `PR승인` 후 커밋·푸시한다.
