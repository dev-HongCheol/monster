# F206a 임시 플레이스홀더 2종(처녀귀신·두억시니) 파일럿 QA 체크리스트

- **대상 브랜치:** `feat/f206a-placeholder-pilot`
- **날짜:** 2027-01-01
- **슬라이스:** `F206a` (임시 플레이스홀더 2종 파일럿 · `F148` 사망 축소 곡선 선행 반영)
- **계획 문서:** [`2027-01-01-f206a-placeholder-pilot-plan.md`](../development/sessions/2027-01-01-f206a-placeholder-pilot-plan.md)
- **신규 에셋 / `.meta` 생성:** 있음 — 인게임 검증 시 Cocos Creator 3.8 에디터가 아래 신규 폴더·PNG·스크립트의 `.meta`를 자동 생성한다
  - `game/assets/art/enemy.meta`
  - `game/assets/art/enemy/cheonyeo_idle.png.meta`
  - `game/assets/art/enemy/dueokshini_body.png.meta`
  - `game/assets/art/enemy/dueokshini_arm.png.meta`
  - `game/assets/scripts/logic/enemy/EnemyRigLogic.ts.meta`
  - `game/assets/scripts/components/enemy/EnemyVisualRig.ts.meta`

---

## Impact Map

파일을 수정했을 때 해당 행의 확인 범위를 다시 점검한다.

| 영역 | 변경 파일 | 확인 범위 |
|---|---|---|
| 임시 아트 에셋 (3장) | `game/assets/art/enemy/cheonyeo_idle.png` · `dueokshini_body.png` · `dueokshini_arm.png` | 256×256 투명 배경 PNG, `sprite-frame` 임포트 설정, 58px·75px 표시 크기 가독성 및 어깨 피벗 정합 |
| 순수 리깅·모션 로직 | [`EnemyRigLogic.ts`](../../game/assets/scripts/logic/enemy/EnemyRigLogic.ts) | 파일럿 종 분류, 개체별 위상 분산, 데드존 좌우 반전, 각도 변환, 처녀귀신 부유·박치기 들썩임·피격 반동, 두억시니 `stepTilt`(±1.0°)·예고·내려찍기·복귀·피격 눌림, 상수 객체(`RIG_FACING_DEADZONE`·`CHEONYEO_RIG`·`DUEOK_RIG`) |
| 순수 시각 연출 로직 | [`EnemyVisualLogic.ts`](../../game/assets/scripts/logic/enemy/EnemyVisualLogic.ts) | `deathScale` 단조 축소(`1.0 → endScale`, 기본 `0.5`) 및 경계값 클램프 |
| 시각 리그 헬퍼 | [`EnemyVisualRig.ts`](../../game/assets/scripts/components/enemy/EnemyVisualRig.ts) | `VisualRoot`→`BodySprite`→`PartPivot`→`ArmSprite` 1회 생성·재사용, `Sprite.SizeMode.CUSTOM` + `trim = false`, 부모 `layer` 복사, 틴트·사망 축소 페이드 동기화 |
| 적 컴포넌트 | [`EnemyController.ts`](../../game/assets/scripts/components/enemy/EnemyController.ts) | `@property` 4개(`cheonyeoIdle`·`dueokshiniBody`·`dueokshiniArm`·`deathEndScale`), 파일럿 2종 리그 활성 vs 나머지 10종·미연결 사각형 폴백, 풀 재사용(`reset`) 잔류 상태 없음, 근접 `Fire` 스윙 트리거 |
| 적 프리팹 | [`Enemy.prefab`](../../game/assets/prefabs/Enemy.prefab) | 인게임 검증 중 에디터에서 `EnemyController` 슬롯 3개(`cheonyeoIdle`·`dueokshiniBody`·`dueokshiniArm`) 연결 및 `deathEndScale = 0.5` 확인 |
| 단위 테스트 (2개) | [`EnemyRigLogic.test.ts`](../../tests/game/enemy/EnemyRigLogic.test.ts) · [`EnemyVisuals.test.ts`](../../tests/game/enemy/EnemyVisuals.test.ts) | 모션·피벗 각도·반전·위상 분산 및 `deathScale` 단조 축소 자동 검증 |

---

## 씬/프리팹 변경 사항

`main.scene`의 노드 구조와 밸런스 데이터(`enemies.json`·`spawn-table.json`)는 변경하지 않는다. `Enemy.prefab`의 노드 트리도 루트 `Enemy` 단독 구조를 유지하며, 시각 자식 노드 4개는 `EnemyController.onLoad()`에서 `EnemyVisualRig`가 런타임에 1회 생성해 풀 재사용 동안 유지한다.

### `Enemy.prefab` 변경 요약

| 파일 | 변경 대상 | 변경 내용 |
|---|---|---|
| `game/assets/prefabs/Enemy.prefab` | `Enemy` → `EnemyController` | `deathPopScale` 제거, `deathEndScale` (`0.5`) 및 `SpriteFrame` 슬롯 3개(`cheonyeoIdle`, `dueokshiniBody`, `dueokshiniArm`) 노출·연결 |

### 런타임 시각 자식 계층 (`EnemyVisualRig` 생성, 에디터 수동 생성 불필요)

```text
Enemy (루트 · 판정 중심 (0, 0) · layer=UI_2D · 파일럿 2종 활성 시 루트 Sprite.enabled=false)
└── VisualRoot (Position (0, 0, 0) · Scale (facing × deathScale, deathScale, 1))
    └── BodySprite (UITransform + Sprite · SizeMode=CUSTOM · trim=false · Anchor (0.5, 0.5))
        │          Position=(pose.offsetX, pose.offsetY, 0) · EulerZ=pose.bodyAngleZ · Scale=(pose.scaleX, pose.scaleY, 1)
        │          Size: 처녀귀신 77.33×77.33 / 두억시니 96×96
        └── PartPivot (두억시니만 active=true · Position (-12, 0, 0) · EulerZ=pose.partAngleZ)
            └── ArmSprite (UITransform + Sprite · SizeMode=CUSTOM · trim=false · Anchor (0.5, 0.5) · Size 120×120)
```

---

## 에디터 연결 체크리스트

`user-verification` 단계에서 Cocos Creator 3.8 에디터를 열어 아래 순서대로 임포트와 슬롯 연결을 완료한다.

### 1. 신규 에셋 임포트 및 `.meta` 생성 절차

1. Cocos Creator 3.8 에디터에서 프로젝트를 열어 신규 폴더(`game/assets/art/enemy`), PNG 3장, 스크립트 2개의 `.meta`가 자동 생성되는지 확인한다.
2. Assets 패널에서 아래 PNG 3장을 각각 선택한 뒤 Inspector에서 **Type**을 **`sprite-frame`**으로 바꾸고 우상단 체크 버튼(Apply)을 눌러 `spriteFrame` 서브에셋을 생성한다.
   - `assets/art/enemy/cheonyeo_idle.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/dueokshini_body.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/dueokshini_arm.png` → 하위 `spriteFrame` 생성 확인
3. `assets/prefabs/Enemy.prefab`을 열어 루트 `Enemy` 노드의 `EnemyController` 인스펙터에서 아래 표의 3개 슬롯에 각 PNG의 하위 **`spriteFrame`** 서브에셋을 드래그해 연결한다.
4. `deathEndScale` 값이 `0.5`인지 확인하고 `Enemy.prefab`을 저장한다.

### 2. `Enemy.prefab` → `EnemyController` 연결 표

| 프로퍼티 | 연결 대상 | 상태 |
|---|---|---|
| `cheonyeoIdle` | `assets/art/enemy/cheonyeo_idle.png` → `spriteFrame` | ✅ 연결 완료 (`dcf8e83d-...@f9941`) |
| `dueokshiniBody` | `assets/art/enemy/dueokshini_body.png` → `spriteFrame` | ✅ 연결 완료 (`b3eff361-...@f9941`) |
| `dueokshiniArm` | `assets/art/enemy/dueokshini_arm.png` → `spriteFrame` | ✅ 연결 완료 (`f241df93-...@f9941`) |
| `deathEndScale` | `0.5` (기본값 유지, 옛 `deathPopScale` 제거 확인) | ✅ 확인 완료 (`0.5`) |
| 기존 프로퍼티 (`enemyId`, `spCrystalPrefab`, `flashDuration`, `deathDuration`) | 기존 직렬화 값 유지 | ✅ 유지 대상 |

---

## 1. 자동 검증

**통과 근거:** 2027-01-01 (리워크 1회차) · 전체 스위트 2,344/2,344 통과 (파일 81개, 실패 0, 스킵 0 · `biome` 통과 · `typecheck` full 통과).

- [x] `pnpm exec biome check` — 통과 (`795ms`)
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과 (`4,137ms`)
- [x] `pnpm exec vitest run` — 파일 81개 · 2,344/2,344 통과 (실패 0, 스킵 0, `14,227ms`)
- [x] `node .claude/workflow.mjs check-links` — 깨진 링크 없음 (문서 518개)
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합 (phase 6개 + README.md)

---

## 수동 테스트 체크리스트

단위 테스트로 검증할 수 없는 Cocos 에디터 임포트·렌더링·인게임 시각 품질과 풀 재사용 동작을 확인한다.

### 에디터 로드 및 임포트

- [ ] **에디터 로드 무결성:** 신규 PNG 3장(`sprite-frame` 설정)과 `Enemy.prefab` 슬롯 3개를 연결해 저장한 뒤 콘솔 에러와 직렬화 경고가 0건이다.
- [ ] **`.meta` 생성 확인:** `art/enemy.meta`, PNG `.meta` 3개, 신규 스크립트 `.meta` 2개가 디스크에 생성된다.

### 처녀귀신 (`cheonyeo` — Wave 1, 가중치 70%)

- [ ] **실루엣·크기:** Wave 1 시작 직후 스폰되는 처녀귀신이 기존 단색 사각형 대신 흰 소복·눈 위로 올린 앞머리·짧은 두 팔을 앞으로 뻗은 1조각 그림(높이 약 `58px`)으로 표시된다.
- [ ] **이동 부유·좌우 반전:** 접근하는 동안 부드럽게 위아래로 부유하며 플레이어 쪽으로 살짝 기울어지고, 좌·우 어느 쪽에서 오더라도 플레이어를 바라보도록 좌우 반전된다.
- [ ] **접촉 박치기 들썩임과 위상 분산:** 플레이어 외곽 정지 경계에 닿으면 판정 위치는 고정된 채 그림만 주기적(`0.45s`)으로 앞쪽으로 `5px` 박치기하며 들썩이고, 여러 마리가 동시에 붙어도 각자 다른 박자로 움직인다.
- [ ] **피격 반동 및 사망 축소:** 마법에 맞으면 연분홍-흰 플래시와 뒤로 젖히는 반동이 보이고, 처치 시 커지지 않고 `0.5`배까지 작아지며 투명하게 사라진다.

### 두억시니 (`dueokshini` — Wave 6 스폰, 빠른 확인 시 로컬에서만 임시 스폰 테스트 후 원복)

- [ ] **2조각 조립·크기:** 두억시니가 몸통(머리·뿔·뒷팔·양다리·허리띠)과 팔·가시 쇠몽둥이 2조각 조합(높이 약 `75px`)으로 표시되며, 어깨 원형 캡 이음새에 빈틈이나 어긋남이 없다.
- [ ] **이동 `stepTilt`·좌우 반전:** 이동 시 0.4초마다 `1.0°`씩 미세하게 기울이며 걷고, 플레이어 오른쪽에서 접근할 때(`facing = -1`)도 팔과 몸통 기울임이 정확히 거울 대칭으로 반전된다.
- [ ] **근접 공격 예고(`0.7s`)·내려찍기(`0.54s`):** 사거리 안에 들어가면 빨강 틴트와 함께 몸을 웅크리며 몽둥이를 등 뒤로 크게 들어올렸다가, 타격 순간 앞아래로 힘차게 내려찍고 유지한 뒤 기본 자세로 복귀한다.
- [ ] **피격 눌림·CC 틴트·사망 축소:** 몸통과 팔 조각 둘 다 예고 빨강·CC 색·피격 연분홍-흰 플래시(회전 반동 없이 `scaleX +6% / scaleY -6%` 눌림)·사망 단조 축소 페이드(`1.0 → 0.5`)가 어긋나지 않고 동시에 적용된다.

### 기존 10종 호환 및 풀 재사용

- [ ] **기존 10종 폴백:** Wave 1의 달걀귀신(`dalgyal`) 및 Wave 3 이후 등장하는 기존 적들은 단색 사각형과 데이터 색(`tint`)·크기(`threatScale`)로 기존과 동일하게 표시되며, 사망 연출만 단조 축소 페이드(`1.0 → 0.5`)로 통일된다.
- [ ] **풀 재사용 무손실:** 처녀귀신·두억시니를 여럿 처치한 뒤 같은 풀에서 재스폰되는 달걀귀신(또는 반대로 달걀귀신 처치 후 재스폰되는 처녀귀신)에 이전 적의 스프라이트·기울임·팔 조각·반전·틴트가 잔류하지 않는다.
- [ ] **슬롯 미연결 안전 폴백:** `Enemy.prefab`의 슬롯 중 하나가 비어 있어도 에러 없이 기존 사각형으로 안전하게 표시된다.
