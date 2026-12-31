# F206a 임시 플레이스홀더 2종(처녀귀신·두억시니) 제작 및 인게임 시각·모션 파일럿 계획

- **날짜:** 2027-01-01
- **브랜치:** `feat/f206a-placeholder-pilot`
- **상태:** 계획 중
- **정본:** 없음 — 임시 플레이스홀더 2종 파일럿 제작과 인게임 시각·모션 연결만 수행하며 기존 아트·전투·운영 정본 명세를 바꾸지 않는다
- **관련 백로그:** [`backlog.md`](../backlog.md) `F206` (1차 2종 파일럿 `F206a`, 나머지 10종·마법진·디버그 원은 후속 슬라이스 유지) · `F148` (사망 축소 곡선 선행 검증)

---

## 1. 배경 · 문제 · 성공 기준 · 범위 밖

### 1.1 해결하려는 문제

현재 본편의 적 12종은 모두 `Enemy.prefab`의 `50×50` 단색 사각형에 데이터 색(`tint`)과 크기 배율(`threatScale`)만 적용해 그려진다. 이 상태에서는 중앙 고정형 전투 화면에서 실제 귀신 실루엣의 상대 크기, 좌우 반전, 접촉 박치기 들썩임, 근접 2조각 팔 휘두르기의 가독성과 품질을 인게임으로 판단할 수 없다.

12종을 한 번에 임시 그림으로 제작하면 화풍·비율·모션 구조에 문제가 생겼을 때 12종 전체를 다시 고쳐야 하므로, 성격이 다른 **2종(`처녀귀신` 1조각 · `두억시니` 2조각)**을 파일럿으로 먼저 제작하고 본편 전투에 연결해 품질과 구조를 선검증한다.

### 1.2 성공 기준

1. **임시 벡터 PNG 3장 제작 및 개별 승인 (`game/assets/art/enemy/`):**
   - `cheonyeo_idle.png` (처녀귀신 1조각 통짜 — 짧은 두 팔을 앞으로 뻗은 자세, 눈 위로 올린 앞머리, 하얀 소복)
   - `dueokshini_body.png` (두억시니 1번 조각 — 머리·뿔·뒷팔·양다리·몸통·허리띠, 가려진 앞어깨 소켓 채움)
   - `dueokshini_arm.png` (두억시니 2번 조각 — 어깨 원형 캡·앞팔·다듬은 둥근 주먹·가시 쇠몽둥이, 어깨 피벗을 캔버스 정중앙에 배치)
   - 3장을 한꺼번에 뽑지 않고 **`cheonyeo_idle.png` → 사용자 확인 → `dueokshini_body.png` → 사용자 확인 → `dueokshini_arm.png` → 사용자 확인** 순으로 산출물을 하나씩 확인받은 뒤 다음으로 진행한다.
2. **순수 모션·리깅 로직 (`EnemyRigLogic.ts`) 및 사망 축소 곡선 (`EnemyVisualLogic.ts`) 구현·단위 테스트 통과:**
   - 처녀귀신(`cheonyeo`): `A` 이동(부유 + 전방 기울임) + `2` 접촉 연출(판정 좌표는 고정한 채 시각 자식만 주기적으로 `5px` 박치기 들썩임) + 개체별 위상 분산 + 좌우 반전.
   - 두억시니(`dueokshini`): 이동 시 통짜 `stepTilt`(0.4초마다 `6°` 꺾임 + 쏠림), 근접 공격 시 예고(`0.7s`, 팔 `-15° → -117°` 들어올리기) → 타격·유지·복귀(`0.54s`, 팔 `-117° → +71° → -15°` 내려찍기 + 몸통 기울임·쏠림) + 좌우 반전.
   - 사망 연출: 기존 `deathScale` 자체를 단조 축소 페이드(`1.0 → 0.5`)로 고쳐, 파일럿 2종과 기존 10종 모두 처치 시 살아 있는 적을 가리지 않게 한다.
3. **기존 10종 적 및 풀 재사용 무손실 호환 (`EnemyVisualRig.ts` · `EnemyController.ts`):**
   - 파일럿 2종(`cheonyeo`, `dueokshini`)에 `SpriteFrame`이 연결된 경우에만 시각 자식 노드(`VisualRoot`·`BodySprite`·`PartPivot`·`ArmSprite`)를 활성화하고, 나머지 10종이나 슬롯 미연결 시에는 기존 루트 단색 사각형으로 폴백한다.
   - 풀 재사용(`reset`) 시 이전 적의 조각 활성 상태·회전·위치·스케일·틴트·스윙 타이머가 남지 않으며, `EnemyController.ts` 파일 길이는 800줄 경고선 이내를 유지한다.
4. **Cocos `.meta` 규약 및 검증 통과:**
   - AI는 `.meta`를 직접 만들지 않으며, 인게임 검증(`user-verification`) 시 사용자가 Cocos 에디터에서 신규 스크립트·PNG `.meta`를 생성하고 `Enemy.prefab`의 `EnemyController` 슬롯 3개에 `SpriteFrame`을 연결한다.
   - `pnpm wf verify`, `pnpm wf check-links`, `pnpm wf check-docs`, `pnpm wf check-meta`(에디터 반영 후)가 모두 통과한다.

### 1.3 범위 밖 (비목표)

- 나머지 적 10종의 임시 벡터 PNG 제작 및 연결(`F206` 후속).
- 발밑 마법진 임시 노드(`F115`), 디버그 판정 원 인게임 토글, `flame_ring` 반경 튜닝(`F203`)은 이번 파일럿에서 다루지 않는다.
- 두억시니 근접 참격 VFX 풀과 커스텀 흰색 덮기 셰이더(`.effect`/`.mtl`)는 이번 파일럿 범위에서 제외한다. 적 노드 안에 `Graphics`나 개별 머티리얼을 붙이면 200마리 동시 스폰 시 배칭이 깨지므로, 이펙트 트랙(`F60`·`F148`)이나 별도 후속에서 공용 층으로 처리한다.
- `enemies.json`·`spawn-table.json`·`main.scene`의 게임플레이 밸런스·스폰 가중치 변경은 하지 않는다.
- 로컬 임시 미리보기 파일(`docs/temp/*.html`)은 커밋하지 않는다.

---

## 2. 설계 방식 · 대안 비교 · 엔진 계약 및 위험 점검

### 2.1 설계 방식 선택 (자율 판단)

- **선택 방식:** 내장 설계 점검 직행(외부 설계 스킬 호출 없음).
- **사유:** 사전 임시 HTML 미리보기(`docs/temp/cheonyeo-preview.html`·`docs/temp/dueokshini-preview.html`, 로컬 임시 파일이라 커밋 제외)로 2종 화풍, 조각 수(1조각·2조각), 자세(짧은 두 팔을 앞으로 뻗은 자세·눈 위로 올린 앞머리·둥근 주먹), 모션 수치(부유+전방 기울임·접촉 박치기 들썩임·두억시니 걷기 기울임 및 어깨 피벗 1곳 회전)가 이미 합의되었고, 변경 대상 모듈과 인터페이스가 명확하므로 내장 설계 점검으로 바로 잠그는 편이 효율적이다.

### 2.2 아키텍처 대안 비교

1. **에셋 배치 및 `SpriteFrame` 연결 방식:**
   - **안 A — `game/assets/art/enemy/` 배치 + `EnemyController` `@property(SpriteFrame)` 3개 노출 + 비-Component 헬퍼 `EnemyVisualRig` 위임 (채택):** [`art-asset-spec.md`](../../design/spec/art-asset-spec.md#91-경로) §9.1 규칙(`resources/` 아래에 스프라이트 아트를 두지 않음)을 그대로 지키고, `main.scene` 수정이나 `Enemy.prefab`에 새 컴포넌트를 수동 추가할 필요 없이 기존 `EnemyController` 인스펙터에 슬롯 3개가 자동 노출된다.
   - **안 B — `EnemyVisualRig`을 별도 `Component`로 분리해 `Enemy.prefab`에 수동 부착 (기각):** 에디터에서 프리팹에 컴포넌트를 추가하고 연결하는 단계가 늘어나 누락 위험이 생긴다.
   - **안 C — `game/assets/resources/` 아래에 두고 `resources.load` 동적 로드 (기각):** [`art-asset-spec.md`](../../design/spec/art-asset-spec.md#91-경로) §9.1 정본 규칙에 어긋나며, 풀 스폰 시 비동기 로드 완료 전 빈 프레임 경쟁 조건이 발생한다.

2. **사망 축소 곡선 (`EnemyVisualLogic.ts`) 적용 방식:**
   - **안 A — `deathShrinkScale` 신규 추가 후 파일럿 2종에만 적용 (기각):** 기존 `EnemyVisuals.test.ts`를 유지할 수 있으나, 유사 함수가 2개 공존하고 `F148`에서 다시 정리해야 하는 중복 부채가 남는다.
   - **안 B — 기존 `deathScale` 자체를 단조 축소(`1.0 → endScale`, 기본 `0.5`)로 교체하고 `EnemyController`는 `deathEndScale = 0.5` 사용 (채택):** 이미 확정된 적 로스터 사망 연출 결정(작아지며 사라짐)에 맞춰 중복 없이 12종 전체에 일관 적용하며, `Enemy.prefab`의 옛 `deathPopScale: 1.3` 직렬화 값이 새 동작을 덮어쓰는 회귀도 막는다.

3. **시각 변환 분리 (`VisualRoot` 자식 노드 vs 루트 `Enemy` 노드 직접 회전/반전):**
   - **안 A — `VisualRoot` 자식 컨테이너에 반전·기울임·박치기 오프셋·사망 축소 적용 (채택):** 루트 `Enemy.node.position`은 순수 판정 좌표로 유지되므로 처녀귀신의 박치기 들썩임(`5px`)이 충돌 원이나 `StatusVfxOverlay` 위치를 흔들지 않는다.
   - **안 B — 루트 `Enemy.node`에 직접 `scale.x = -1`·`position` 오프셋 적용 (기각):** 매 프레임 이동 계산(`_followPlayer`)에 시각 오프셋이 섞여 판정이 틀어지고 풀 반납 시 복원이 복잡해진다.

### 2.3 Cocos Creator 3.8 공식 문서 검증 및 엣지 케이스

Context7(`/websites/cocos_creator_manual_en/3.8`)로 아래 엔진 계약을 확인했다.

- **`Sprite.sizeMode` 및 `trim`:** `Sprite.SizeMode.TRIMMED`나 `trim = true` 상태에서는 투명 여백이 잘려 나가 `UITransform` 중심과 캔버스 피벗이 어긋난다. 따라서 시각 자식 `BodySprite`·`ArmSprite`는 반드시 `sprite.trim = false`, `sprite.sizeMode = Sprite.SizeMode.CUSTOM`으로 설정한 뒤 `UITransform.setContentSize`를 고정 지정한다.
- **2D 회전 부호:** Cocos Creator 3.8에서 `setRotationFromEuler(0, 0, z)`의 양수 `z`는 **반시계 방향(CCW)**이다. HTML Canvas 2D의 시계 방향(CW) 각도 `cwDeg`는 `cocosAngleZ = -cwDeg`로 변환한다. 좌우 반전(`VisualRoot.scale.x = -1`)은 부모 스케일로 처리되므로 자식 `eulerAngles.z`와 로컬 오프셋을 별도로 뒤집지 않아도 정확히 거울 대칭이 된다.
- **레이어 일치:** 런타임에 `new Node()`로 만든 `VisualRoot`·`BodySprite`·`PartPivot`·`ArmSprite`는 생성 직후 부모 `this.node.layer`(`UI_2D`)를 복사해야 2D 카메라에 정상 렌더링된다.
- **풀 재사용·할당·수명주기:** 자식 노드 4개는 `EnemyVisualRig` 최초 초기화 시 1회만 생성해 풀 재사용 중 노드 생성·파괴를 0회로 유지한다. 매 프레임 `Vec3`·`Color`·포즈 구조체는 스크래치 객체로 재사용해 GC 할당을 막는다.
- **신뢰 경계:** 외부 입력·네트워크·저장 경로 변경이 없다. 로컬 PNG 생성은 개발 시점에 결정적 스크립트로 산출해 정적 PNG 3장만 저장소에 넣는다.

---

## 3. 변경 상세 사양

### 3.1 임시 벡터 PNG 3장 규격 및 개별 확인 절차 (`game/assets/art/enemy/`)

> **쉬운 풀이:** 미리보기에서 확정한 처녀귀신과 두억시니 그림을 256×256 투명 배경 PNG 3장으로 뽑아 게임 아트 폴더에 넣되, 한 장을 만들 때마다 사용자에게 확인받고 다음 장을 만든다.

- **공통 규격:** `256×256` RGBA PNG, 배경 완전 투명(`alpha = 0`), `surround-compare` 셀 화풍(윤곽선 `#12101a`, 2단 셀 음영), 오른쪽을 바라보는 기본 방향(`facing = +1`).
- **개별 산출물과 좌표 계약:**
  1. `game/assets/art/enemy/cheonyeo_idle.png`: 논리 기준 `1단위 = 3.2px`(총 논리 영역 `80×80`, 몸통 중심 `(0, -28)`을 캔버스 정중앙 `(128, 128)`에 정렬). 게임 표시 시 `BodySprite` 크기는 `80 * (58 / 60) ≈ 77.3px` 정사각형으로 배치해 캐릭터 실루엣 높이가 `threatScale 1.16` 기준 약 `58px`에 맞는다.
  2. `game/assets/art/enemy/dueokshini_body.png`: 논리 기준 `1단위 = 2.0px`(총 논리 영역 `128×128`, 몸통 중심 `(0, -54)`를 캔버스 정중앙 `(128, 128)`에 정렬). 게임 표시 시 `scale = 0.75`(`threatScale 1.5` 기준 높이 `75px`)이므로 `BodySprite` 크기는 `128 * 0.75 = 96px` 정사각형으로 배치한다. 어깨 피벗 로컬 오프셋은 `(-16 * 0.75, 0) = (-12, 0)`이다.
  3. `game/assets/art/enemy/dueokshini_arm.png`: 쇠몽둥이 위·오른쪽 가시 끝이 256×256 경계에서 잘리지 않도록 `1단위 = 1.6px`(총 논리 영역 `160×160`)로 조정하고, **어깨 원형 캡 중심 `(0, 0)`을 캔버스 정중앙 `(128, 128)`에 정확히 배치**한다. `ArmSprite`의 `anchorPoint = (0.5, 0.5)`, `contentSize = 120×120`(`160 * 0.75`)으로 두면 몸통(`96×96`)과 월드 축척이 1:1로 일치하고 `PartPivot` 회전 시 오차 없이 어깨 중심에서 회전한다.
- **구현 단계 확인 게이트:** PNG 1장 생성 → 사용자 확인 → 다음 PNG 생성 순서를 엄격히 지킨다. `.meta` 파일은 AI가 생성하지 않는다.

### 3.2 `game/assets/scripts/logic/enemy/EnemyRigLogic.ts` (신규, 순수 모듈)

> **쉬운 풀이:** 처녀귀신의 부유·박치기 들썩임과 두억시니의 걷기 기울임·몽둥이 휘두르기 각도를 Cocos 엔진 없이 숫자로만 계산하는 순수 함수 모음이다.

- **타입과 상수:**
  - `EnemyRigKind = 'none' | 'cheonyeo' | 'dueokshini'`
  - `EnemyRigPose`: `{ offsetX: number; offsetY: number; bodyAngleZ: number; scaleX: number; scaleY: number; partAngleZ: number }` (모든 좌표는 Cocos `+Y` 위, 회전은 Cocos CCW `eulerAngles.z` 기준, 우향 `facing = +1` 로컬 좌표).
  - `DUEOK_SWING_DURATIONS`: `{ hit: 0.11, hold: 0.09, back: 0.34 }` (총 `0.54s`), `DUEOK_ARM_REST_CW = -15`, `DUEOK_ARM_WIND_CW = -117`, `DUEOK_ARM_HIT_CW = 71`.
- **핵심 순수 함수:**
  - `rigKindForEnemy(enemyId: string): EnemyRigKind` — `'cheonyeo'`·`'dueokshini'`만 파일럿 종으로 분류하고 그 외는 `'none'`.
  - `phaseOffsetFromSpawnId(spawnId: number): number` — 개체별 위상 분산을 위해 `spawnId`에서 `[0, 1)` 구간의 결정적 위상 시드(황금비 소수부)를 산출한다.
  - `resolveFacing(dx: number, prevFacing: 1 | -1, deadzone?: number): 1 | -1` — `dx > deadzone`이면 `1`, `dx < -deadzone`이면 `-1`, 데드존(`1`) 안이면 `prevFacing` 유지.
  - `resolveRigFacing(kind: EnemyRigKind, toPlayerDx: number, lockDirX: number, attackLocked: boolean, prevFacing: 1 | -1): 1 | -1` — 평소에는 프레임률과 무관한 플레이어 상대 X 거리(`TARGET_DX_DEADZONE_PX = 1`)로, 두억시니 예고·스윙 중에는 정규화 단위 벡터 `lockDirX`(`LOCK_DIR_DEADZONE = 0.02`)로 좌우 방향을 고른다.
  - `toCocosAngleZ(cwDeg: number): number` — Canvas 시계 방향 각도를 Cocos 반시계 방향 각도(`-cwDeg`)로 변환한다(`-0` 정규화 포함).
  - `evalCheonyeoPose(time: number, inContact: boolean, flashRatio: number, out: EnemyRigPose): EnemyRigPose` — 부유(`sin(t * 4.5) * 2.5`), 전방 기울임(`6°`, 접촉 시 `3.6° + sin(t * 2.2) * 1.8°`), 접촉 박치기 들썩임(`period = 0.45s`, 앞 16% 상승·뒤 26% 복귀, 최대 전진 `5px`, 추가 숙임 `7°`, 스쿼시 `1 + 0.07k` / `1 - 0.05k`), 피격 반동(뒤로 `-10°` 젖힘·미세 스쿼시)을 계산해 `out`에 채운다.
  - `evalDueokshiniPose(time: number, moving: boolean, telegraphProgress: number, swingElapsed: number, flashRatio: number, out: EnemyRigPose): EnemyRigPose` — 이동 중 `stepTilt`(`step = 0.4s`, `turn = 0.09s`, `6°` 교대 꺾임, 전방 `5px`, 상향 `3px`), 예고 중(`telegraphProgress > 0`) 팔 들어올리기(`-15° → -117°`)와 몸 뒤로 젖힘(`-11°`)·웅크림(`-3px`), 스윙 중(`0 <= swingElapsed < 0.54`) 내려찍기→유지→복귀와 몸통 전방 기울임(`+12°`)·쏠림(`+8px`), 피격 반동을 계산해 `out`에 채운다.

### 3.3 `game/assets/scripts/logic/enemy/EnemyVisualLogic.ts` (수정)

> **쉬운 풀이:** 기존 `deathScale` 함수를 커졌다 돌아오는 곡선에서 `0.5`배까지 단조롭게 작아지며 사라지는 곡선으로 고쳐 모든 적에 일관 적용한다.

- `deathScale(elapsed: number, duration: number, endScale: number): number` 수정:
  - `duration <= 0`이면 `1`을 반환한다(기존 `duration <= 0` 방어 유지).
  - `p = clamp(elapsed / duration, 0, 1)`과 `target = Math.max(0, endScale)`에 대해 `1 + (target - 1) * p`를 선형 보간해 반환한다(`endScale = 0.5` 기준 `1.0 → 0.5` 단조 감소).
  - `tests/game/enemy/EnemyVisuals.test.ts`의 `deathScale` 테스트를 단조 축소 계약으로 함께 갱신한다.

### 3.4 `game/assets/scripts/components/enemy/EnemyVisualRig.ts` (신규, 비-Component 헬퍼)

> **쉬운 풀이:** `EnemyController` 대신 시각 자식 노드(몸통과 두억시니 팔 피벗)를 생성·배치하고, 매 프레임 모션과 색·사망 축소를 적용하는 전담 도우미 클래스다.

- **생성·노드 계층 (`constructor(hostNode: Node)`):**
  - `VisualRoot` → `BodySprite`(UITransform + Sprite, `trim = false`, `sizeMode = CUSTOM`) → `PartPivot` → `ArmSprite`(UITransform + Sprite, `trim = false`, `sizeMode = CUSTOM`).
  - 모든 노드에 `hostNode.layer`를 복사하고, `VisualRoot.active = false`로 시작한다.
- **메서드 계약:**
  - `bind(enemyId: string, spawnId: number, cheonyeoIdle: SpriteFrame | null, dueokshiniBody: SpriteFrame | null, dueokshiniArm: SpriteFrame | null): boolean` — `cheonyeo`+`cheonyeoIdle` 또는 `dueokshini`+`dueokshiniBody`+`dueokshiniArm`이 유효하면 리그를 활성화하고 `true` 반환, 아니면 비활성화하고 `false` 반환. 활성 시 모든 타이머·방향·스윙·색·변환을 깨끗하게 초기화한다.
  - `triggerSwing(): void` — 두억시니 근접 `Fire` 에지에서 스윙 타이머를 `0`으로 시작한다.
  - `updateAlive(dt: number, input: IEnemyRigFrameInput): void` — 정지/빙결(`canAnimate = false`) 시 모션 시계 동결, 방향(`resolveFacing`) 갱신, `evalCheonyeoPose` 또는 `evalDueokshiniPose` 결과를 `VisualRoot`·`PartPivot`에 할당 없이 반영한다.
  - `applyColor(color: Readonly<Color>): void` — `BodySprite`와 활성 상태인 `ArmSprite` 모두에 색/알파를 적용한다(예고 빨강·CC·피격 틴트·사망 페이드 공유).
  - `applyDeath(scale: number, color: Readonly<Color>): void` — `EnemyController`가 단 1회 계산한 `deathScale(..., deathEndScale)`와 페이드 색·알파를 `VisualRoot`와 자식 스프라이트에 적용한다.

### 3.5 `game/assets/scripts/components/enemy/EnemyController.ts` (최소 연동)

> **쉬운 풀이:** 기존 적 AI와 판정은 그대로 두고, 처녀귀신·두억시니용 이미지 슬롯 3개와 시각 도우미 호출만 최소한으로 연결한다.

- **추가 `@property` 4개 (기존 `deathPopScale` 대체 포함):**
  - `@property(SpriteFrame) cheonyeoIdle: SpriteFrame | null = null;`
  - `@property(SpriteFrame) dueokshiniBody: SpriteFrame | null = null;`
  - `@property(SpriteFrame) dueokshiniArm: SpriteFrame | null = null;`
  - `@property deathEndScale: number = 0.5;` — `Enemy.prefab`에 남아 있는 옛 `deathPopScale: 1.3` 직렬화 값이 새 축소 비율을 덮어쓰지 않도록 별도 속성명을 사용한다(옛 `deathPopScale`은 제거).
- **연동 지점 (약 35줄 추가, 총 800줄 경고선 이내 유지):**
  - `onLoad()`: `this._visualRig = new EnemyVisualRig(this.node);`
  - `reset()`: `_visualRig.bind(...)` 결과로 `this._useVisualRig` 설정. `true`면 루트 `Sprite.enabled = false`, 루트 `node.setScale(1, 1, 1)`, `_baseTint`를 `#FFFFFF`로 설정. `false`면 루트 `Sprite.enabled = true`로 기존 경로 유지.
  - `update()`: 이동 전후 위치 변화(`moved`), 접촉 여부(`inContact`), 공격 잠금 방향(`_attackLockDir`), 텔레그래프 진행도, 피격 플래시 비율을 `_visualRig.updateAlive(dt, ...)`에 전달.
  - `_strikeMelee()`: 두억시니 `Fire` 에지에서 `_visualRig?.triggerSwing()` 호출.
  - `_applyTintBlend()` / `_updateFlash()` / `_updateTint()` / `_updateDeath()`: `_useVisualRig`가 `true`이면 `_visualRig.applyColor`·`_visualRig.applyDeath` 경로로 위임한다(피격 플래시 시 흰색 원색 스프라이트에서도 읽히도록 고대비 연분홍-흰 틴트 + 피격 반동 포즈 적용).

---

## 4. 검증 · 리뷰 · 워크플로 계획

- **`qa-setup`:**
  - `tests/game/enemy/EnemyRigLogic.test.ts` 신규 작성 + `tests/game/enemy/EnemyVisuals.test.ts`의 `deathScale` 테스트를 단조 축소 계약으로 갱신(실패 확인 후 `implementation` 진입).
  - 인게임 QA 체크리스트 `docs/qa/f206a-placeholder-pilot-test.md` 작성(에디터 `.meta` 생성 → `Enemy.prefab` 슬롯 3개 연결 → 처녀귀신 Wave 1 / 두억시니 확인 절차 포함).
- **`implementation`:**
  1. PNG 3장을 **1장씩 생성 → 사용자 확인** 순서로 `game/assets/art/enemy/`에 배치.
  2. 순수 로직(`EnemyRigLogic.ts`, `EnemyVisualLogic.ts`) 및 Cocos 연동(`EnemyVisualRig.ts`, `EnemyController.ts`) 구현.
  3. 정본 변경 없으므로 `node .claude/workflow.mjs canon-skip "<사유>"` 기록.
- **`verification`:**
  - `pnpm wf verify`, `pnpm wf check-links`, `pnpm wf check-docs` 통과.
  - **독립 코드 리뷰 (기본 Gemini):** [`ops-skill-routing.md`](../spec/ops-skill-routing.md#중요도별-gemini-모델-레벨-자동-선택-기준)에 따라 핵심 변경 5개 이상·약 360~390줄·전투 엔티티(`EnemyController`) 풀 재사용 및 좌표 변환이 포함되므로 권장 모델 레벨은 **`"Gemini Neon (XHigh)"`**이다.
- **`user-verification`:**
  - Draft PR 생성 후, 사용자가 Cocos 에디터에서 신규 스크립트·PNG `.meta` 자동 생성 + `Enemy.prefab` `EnemyController` 슬롯 3개(`cheonyeoIdle`, `dueokshiniBody`, `dueokshiniArm`) 연결 및 인게임 동작 확인.
  - `PR승인` 후 신규 `.meta`와 연결된 `Enemy.prefab` 변경을 커밋·푸시하고 `pnpm wf approve-pr` (`check-meta` 통과) 실행.

---

## 5. 설계 완료 후 PR 크기 재점검

- **핵심 변경 파일 수:** **8개**
  - PNG 에셋 3개: `game/assets/art/enemy/cheonyeo_idle.png`, `dueokshini_body.png`, `dueokshini_arm.png`
  - 프로덕션 코드 4개: `EnemyRigLogic.ts`(신규), `EnemyVisualLogic.ts`(수정), `EnemyVisualRig.ts`(신규), `EnemyController.ts`(수정)
  - 프리팹 1개: `game/assets/prefabs/Enemy.prefab` (`user-verification`에서 에디터로 슬롯 3개 연결)
  *(테스트 파일 2개, 계획 문서 1개, QA 문서 1개, 에디터 생성 `.meta` 파일 별도)*
- **예상 프로덕션 코드 줄 수:** **약 360~390줄** (`EnemyRigLogic.ts` ~150줄 + `EnemyVisualLogic.ts` ~15줄 + `EnemyVisualRig.ts` ~185줄 + `EnemyController.ts` ~35줄).
- **관심사 수:** **1개** (`F206a` — 처녀귀신 1조각·두억시니 2조각 임시 플레이스홀더 파일럿 제작 및 인게임 시각·모션 연결).
- **판정:** 핵심 변경 파일 5~8개, 프로덕션 코드 300~400줄, 관심사 1개 기준 이내이므로 **`f206a-placeholder-pilot` 단일 PR 유지**로 확정한다.

---

## 6. 구현 작업 체크리스트

- [ ] **T1 (`qa-setup`)** — `EnemyRigLogic.test.ts` 신규 작성, `EnemyVisuals.test.ts` `deathScale` 단조 축소 테스트 갱신, `docs/qa/f206a-placeholder-pilot-test.md` 작성
- [ ] **T2 (`implementation` — 확인 1)** — `game/assets/art/enemy/cheonyeo_idle.png` 생성 후 사용자 확인
- [ ] **T3 (`implementation` — 확인 2)** — `game/assets/art/enemy/dueokshini_body.png` 생성 후 사용자 확인
- [ ] **T4 (`implementation` — 확인 3)** — `game/assets/art/enemy/dueokshini_arm.png` 생성 후 사용자 확인
- [ ] **T5 (`implementation`)** — `EnemyRigLogic.ts`·`EnemyVisualLogic.ts`·`EnemyVisualRig.ts`·`EnemyController.ts` 구현 및 `canon-skip` 기록
- [ ] **T6 (`verification`)** — `pnpm wf verify`·`check-links`·`check-docs` 및 독립 코드 리뷰(`Gemini Neon (XHigh)`) 통과
- [ ] **T7 (`user-verification`)** — Draft PR 생성, Cocos 에디터 `.meta` 생성 및 `Enemy.prefab` 슬롯 3개 연결, 인게임 검증
