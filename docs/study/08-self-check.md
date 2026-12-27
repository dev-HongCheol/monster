# 08. 이해도 자가 점검 Q&A 15선 (`08-self-check.md`)

> 문서 연결: 이전 `07-next-step-bridge.md`(다음 작업 연결 지점) → 현재 문서(`08-self-check.md`: 자가 점검 Q&A 15개) → 다음 `09-data-and-code-walkthrough.md`(데이터·JSON·코드 변신 과정).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치; 미머지 참조: `feat/f186a1-save-core-defense@e1c9efb`)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

각 질문을 먼저 머릿속으로 답해 본 뒤 `<details>`를 펼쳐 확인한다.

### Q1. 저장소 루트 `README.md`와 실제 현재 코드가 다른 이유는 무엇인가?
<details>
<summary>모범 답안 보기</summary>

`README.md`에는 v0.1 뱀서라이크 시절 설명(`DeckManager.ts`, `MapManager.ts`, 한강 물 구역, 건물 충돌, 레벨업 카드 등)이 아직 남아 있지만, 실제 코드는 피벗 절단(`p2a-arena-cut`, `p2b-card-levelup-cut`, `p2c-sp-crystal-timer`, `f174a/b`)을 거쳐 **중앙 고정형 마법 디펜스**로 전환 중이다. 따라서 판단 기준은 항상 실제 코드와 최신 피벗 정본이다.

다시 볼 파일: `00-overview.md`, `game/assets/scripts/components/player/PlayerController.ts`, `docs/planning/pivot-roadmap.md`
</details>

### Q2. `game/assets/scripts/logic/`와 `data/`가 Cocos(`cc`)를 import하지 않는 이유는?
<details>
<summary>모범 답안 보기</summary>

1. Cocos 에디터 없이 Node 환경에서 `vitest`로 핵심 규칙을 밀리초 단위로 검증하기 위해서다.
2. `game/tsconfig.json`이 gitignore된 `game/temp/tsconfig.cocos.json`에 의존하는 것과 달리, `tsconfig.tests.json`은 프레시 클론에서도 순수 로직·테스트·도구를 타입체크할 수 있게 해 준다.

다시 볼 파일: `03-architecture-and-why.md`, `tsconfig.tests.json`, `vitest.config.ts`
</details>

### Q3. 플레이어 피격 판정은 사각형(AABB)인데 적·보스는 원인 이유는?
<details>
<summary>모범 답안 보기</summary>

적 수백 마리가 도는 공유 핫패스(접촉·발사체 명중·`SpatialGrid` 반경 질의·폭발)에 원 대 사각형 분기가 끼는 것을 막기 위해서다. 플레이어만 AABB로 두면 플레이어를 때리는 경로에만 `circleIntersectsBox`를 쓰면 된다. 또한 판정 수치는 스킨 판매(v2)와 독립이도록 `player.json`에 고정한다.

다시 볼 파일: `02-domain-and-data.md`, `game/assets/scripts/logic/combat/HitboxLogic.ts`, `docs/development/spec/game-combat.md`
</details>

### Q4. `DataManager.onReady()`의 소비처들이 `if (!this.isValid) return;`을 한 번 더 검사하는 이유는?
<details>
<summary>모범 답안 보기</summary>

비동기 `resources.load` 도중 씬을 재시작하면 이전 씬 컴포넌트가 파괴된 뒤 새 `DataManager`가 뜨는데, 옛 콜백이 발화할 때 `DataManager.instance`는 `null`이 아니라 **새 씬의 인스턴스**다. 그래서 옵셔널 체이닝(`?.`)으로는 안 걸러진다. `DataManager.onDestroy()`의 콜백 비우기와 소비처의 `isValid` 검사가 이중 방어선이다.

다시 볼 파일: `04-failure-and-recovery.md`, `game/assets/scripts/systems/DataManager.ts`, `game/assets/scripts/systems/GameManager.ts`
</details>

### Q5. `Projectile._checkEnemyHit()`에서 `enemy?.isValid`만으로 부족하고 `enemy.node.activeInHierarchy`까지 보는 이유는?
<details>
<summary>모범 답안 보기</summary>

`SpatialGrid`는 프레임당 1회만 재구축되는데, 적은 같은 프레임 도중 죽거나 회수되어 풀(`active = false`)로 돌아갈 수 있다. 풀에 들어간 노드는 파괴된 게 아니라서 `isValid`가 `true`다. `activeInHierarchy`를 안 보면 발사체가 이미 사라진 적에 맞고 증발한다.

다시 볼 파일: `04-failure-and-recovery.md`, `game/assets/scripts/components/spell/Projectile.ts`, `game/assets/scripts/systems/GameManager.ts`
</details>

### Q6. `GameManager`가 플레이어 피해를 즉시 차감하지 않고 `0.5s` 피격 틱마다 `max` 한 방만 적용하는 이유는?
<details>
<summary>모범 답안 보기</summary>

부채꼴 다발 탄환이나 여러 적의 동시 접촉으로 한 프레임에 즉사하는 문제를 막기 위해서다(전역 무적 창 i-frame). 접촉 피해도 `contactDamagePerTick(dps, tickSec)`로 틱 길이만큼 환산해 넣어 평균 DPS를 보존한다.

다시 볼 파일: `03-architecture-and-why.md`, `game/assets/scripts/logic/player/PlayerDamageLogic.ts`
</details>

### Q7. `SpDropManager`는 활성 SP 결정이 `80`개를 넘으면 어떻게 처리하며, 왜 `consumeUnabsorbed()`가 필요한가?
<details>
<summary>모범 답안 보기</summary>

활성 SP 결정이 `MAX_ACTIVE_SP_CRYSTALS = 80`을 넘으면 `selectSpMergeTarget()`으로 기존 결정을 골라 `mergeSp(value)`로 제자리 병합해 노드·GC 폭증을 막는다(SP 손실 0). 라운드 종료 직전에는 공중에 남은 미흡수 결정을 `collectRemainingSp()` → `consumeUnabsorbed()`로 멱등하게 1회 회수해 정산 정합성을 지킨다.

다시 볼 파일: `12-enemy-spawn-and-sp-economy.md`, `game/assets/scripts/systems/SpDropManager.ts`, `game/assets/scripts/logic/combat/SpCrystalLogic.ts`
</details>

### Q8. `SpCrystalController`가 `SpDropManager`를 직접 import하지 않는 이유는?
<details>
<summary>모범 답안 보기</summary>

순환 import를 끊고 풀 소유권을 `SpDropManager` 한 곳에 모으기 위해서다. `init()`에서 `_getPickupRadius`와 `_onAbsorb` 콜백을 역주입받아 사용한다(`EnemyController`·`Projectile`도 같은 패턴).

다시 볼 파일: `03-architecture-and-why.md`, `game/assets/scripts/components/combat/SpCrystalController.ts`
</details>

### Q9. `EnemySpawner.update()`가 `if (viewHalfW <= 0)` 대신 `if (!(viewHalfW > 0))`를 쓰는 이유는?
<details>
<summary>모범 답안 보기</summary>

`viewHalfW`가 `NaN`이면 `NaN <= 0`은 `false`로 통과해 버린다. 그러면 스폰 사각형이 여유 크기(`100×100`)로 쪼그라들어 적이 화면 안에서 태어난다. 비교를 뒤집으면 `NaN`, `0`, 음수를 모두 차단한다.

다시 볼 파일: `04-failure-and-recovery.md`, `game/assets/scripts/systems/EnemySpawner.ts`, `game/assets/scripts/components/shared/CameraController.ts`
</details>

### Q10. `PauseController`를 모달 패널(`pausePanel`) 자체가 아니라 항상 활성인 부모(`PauseRoot`)에 붙이는 이유는?
<details>
<summary>모범 답안 보기</summary>

Cocos에서 `active = false`인 노드는 `onLoad`가 돌지 않아 ESC 키 리스너를 영영 등록하지 못한다. 따라서 컨트롤러는 항상 활성 노드에 두고, 실제로 껐다 켜는 모달 콘텐츠만 자식(`pausePanel`)으로 분리한다.

다시 볼 파일: `10-cocos-lifecycle-and-boundaries.md`, `game/assets/scripts/ui/PauseController.ts`
</details>

### Q11. `main.scene` 인스펙터의 `gameDuration: 900`을 고쳐도 실제 게임 제한 시간이 `600`초인 이유는?
<details>
<summary>모범 답안 보기</summary>

`GameManager._onDataReady()`가 `player.json`의 `roundDurationSec`(`600`)을 우선 적용하기 때문이다. `gameDuration`은 `roundDurationSec`이 누락되거나 비정상일 때만 쓰는 씬 직렬화 폴백이다.

다시 볼 파일: `02-domain-and-data.md`, `game/assets/resources/data/player.json`, `game/assets/scripts/systems/GameManager.ts`
</details>

### Q12. 피벗 보스전에서 플레이어 좌표를 왼쪽으로 옮기지 않고 **카메라 오프셋 이동**을 채택한 이유는?
<details>
<summary>모범 답안 보기</summary>

플레이어 월드 좌표 `(0, 0)`을 유지하면 노바·인페르노 같은 자기중심 마법의 기준 좌표를 바꾸지 않고 좌우 대결 구도를 만들 수 있기 때문이다. 대신 발사체 화면 이탈 판정과 우측 스폰·회수 경계에 이동한 카메라 오프셋을 반영해야 한다(`F189`).

다시 볼 파일: `03-architecture-and-why.md`, `docs/planning/pivot-roadmap.md`
</details>

### Q13. 보스 격파 보상에서 인벤토리 20칸이 가득 찼을 때 자동 폐기(미획득)를 하지 않는 이유는?
<details>
<summary>모범 답안 보기</summary>

희귀 보상이 가방 가득 참 때문에 자동으로 증발하는 불쾌한 사고를 막기 위해서다. 보상은 먼저 `SaveDataV1.pendingBossDrops`에 저장하고, 보상 화면에서 보상/기존 인벤토리 `0 SP` 버리기로 `(기존 + 남은 보상) <= 20`을 만든 뒤 수령 확정한다. 도중에 새로고침해도 `pendingBossDrops.length > 0`으로 복원된다.

다시 볼 파일: `13-save-core-deep-dive.md`, `docs/planning/mvp-rewards-save.md`
</details>

### Q14. `game/assets/` 아래 `.meta` 파일을 AI가 직접 만들거나 수정하면 안 되는 이유는?
<details>
<summary>모범 답안 보기</summary>

Cocos 씬과 프리팹은 자산 경로가 아니라 `.meta` 안의 UUID로 대상을 참조하며, `.meta`에는 에디터 임포트가 채우는 이미지 크기·오프셋 등의 메타데이터가 들어 있다. AI가 손으로 만들면 UUID나 설정이 어긋나 참조가 깨질 수 있으므로, `.meta`는 Cocos 에디터만 생성하고 편집 잠금 훅이 AI 쓰기를 상시 차단한다.

다시 볼 파일: `10-cocos-lifecycle-and-boundaries.md`, `docs/development/spec/ops-cocos-assets.md`
</details>

### Q15. `LabPort.ts`의 `NOOP_LAB_BRIDGE`가 본편 코드에 주는 이점은?
<details>
<summary>모범 답안 보기</summary>

`GameManager`, `SpellCaster`, `EnemySpawner`, `HudController`가 `VfxLab`·`FontProbe` 등 실험실 구현체를 전혀 import하지 않게 끊어 준다. 실험실이 등록되지 않거나 빌드에서 빠져도 `NOOP_LAB_BRIDGE`가 일반 게임 동작을 그대로 유지한다.

다시 볼 파일: `14-workflow-lab-and-art-pipeline.md`, `game/assets/scripts/logic/shared/LabPort.ts`
</details>
