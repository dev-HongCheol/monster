# F206b F207 검증용 핵심 적 5종 임시 플레이스홀더 및 두억시니 안 A 개선 QA 체크리스트

- **대상 브랜치:** `feat/f206b-placeholder-f207-core`
- **날짜:** 2027-01-01
- **슬라이스:** `F206b` (핵심 적 5종 임시 플레이스홀더 + 두억시니 안 A 개선 · 시각 리그 일반화)
- **계획 문서:** [`2027-01-01-f206b-placeholder-f207-core-plan.md`](../development/sessions/2027-01-01-f206b-placeholder-f207-core-plan.md)
- **신규 에셋 / `.meta` 생성:** 있음 — 인게임 검증 시 Cocos Creator 3.8 에디터가 아래 신규 PNG 7장과 스크립트 1개의 `.meta` 8개를 자동 생성하고, 덮어쓴 두억시니 PNG 2장은 기존 `.meta` UUID를 유지한 채 재임포트한다.
  - 신규: `game/assets/art/enemy/dalgyal_idle.png.meta`
  - 신규: `game/assets/art/enemy/dokkaebi_body.png.meta`
  - 신규: `game/assets/art/enemy/dokkaebi_arm.png.meta`
  - 신규: `game/assets/art/enemy/bulgasari_idle.png.meta`
  - 신규: `game/assets/art/enemy/kumiho_idle.png.meta`
  - 신규: `game/assets/art/enemy/geuseundae_body.png.meta`
  - 신규: `game/assets/art/enemy/geuseundae_arm.png.meta`
  - 신규: `game/assets/scripts/components/enemy/EnemyRigSpriteSet.ts.meta`
  - 재임포트(기존 UUID 보존): `game/assets/art/enemy/dueokshini_body.png`, `game/assets/art/enemy/dueokshini_arm.png`

---

## Impact Map

파일을 수정했을 때 해당 행의 확인 범위를 다시 점검한다.

| 영역 | 변경 파일 | 확인 범위 |
|---|---|---|
| 신규 임시 PNG (7장) | `game/assets/art/enemy/dalgyal_idle.png` · `dokkaebi_body.png` · `dokkaebi_arm.png` · `bulgasari_idle.png` · `kumiho_idle.png` · `geuseundae_body.png` · `geuseundae_arm.png` | 256×256 투명 배경 PNG, `sprite-frame` 임포트 설정, 종별 목표 높이·실루엣 가독성, 2조각 팔 원형 캡 중앙 정렬 |
| 교체 임시 PNG (2장) | `game/assets/art/enemy/dueokshini_body.png` · `dueokshini_arm.png` | 기존 `.meta` UUID 보존 재임포트, 2등신 역삼각형 거구와 하향 팔(`+54°`)로 대기·이동 얼굴 노출 확인 |
| 순수 리깅·모션 로직 | [`EnemyRigLogic.ts`](../../game/assets/scripts/logic/enemy/EnemyRigLogic.ts) | 7종 분류, 2조각 3종 판별(`isTwoPartRigKind`), 액션 시간 조회(`rigActionDurationSec`), 방향 잠금 일반화(`resolveRigFacing`), `DUEOK_RIG` 안 A 갱신, 신규 5종 포즈 함수(`evalDalgyalPose` · `evalDokkaebiPose` · `evalBulgasariPose` · `evalKumihoPose` · `evalGeuseundaePose`) |
| 스프라이트 묶음 클래스 | `game/assets/scripts/components/enemy/EnemyRigSpriteSet.ts` | `@ccclass('EnemyRigSpriteSet')` 직렬화 컨테이너, 신규 `@property(SpriteFrame)` 슬롯 7개, 순환 참조 없음 |
| 시각 리그 헬퍼 | [`EnemyVisualRig.ts`](../../game/assets/scripts/components/enemy/EnemyVisualRig.ts) | `IEnemyRigFrameInput.lungeState` 추가, `triggerAction()` 일반화, `_partPivot.active` 기반 색·알파·회전 동기화, 7종 크기 및 2조각 3종 `(pivotX, pivotY)` 적용, `bind()`의 6번째 인자(`extra`) 연결 |
| 적 컴포넌트 | [`EnemyController.ts`](../../game/assets/scripts/components/enemy/EnemyController.ts) | `rigSprites` 묶음 `@property` 1개 추가(기존 3슬롯 유지), `bulgasari`의 `lockDirX`·`lungeState` 전달, 근접·원거리 `Fire` 에지 `triggerAction()` 호출, 40 KiB 상한 미만 유지 |
| 적 프리팹 | [`Enemy.prefab`](../../game/assets/prefabs/Enemy.prefab) | 기존 3슬롯(`cheonyeoIdle` · `dueokshiniBody` · `dueokshiniArm`) 유지 확인, `rigSprites` 7슬롯 연결 및 저장 |
| 단위 테스트 | [`EnemyRigLogic.test.ts`](../../tests/game/enemy/EnemyRigLogic.test.ts) | 7종 분류, 2조각 판별, 액션 시간, 방향 잠금, 두억시니 안 A 갱신, 신규 5종 포즈·우선순위·비유한 입력 방어 자동 검증 |

---

## 씬/프리팹 변경 사항

`main.scene`과 밸런스 데이터(`enemies.json` · `spawn-table.json`)는 변경하지 않는다. `Enemy.prefab`의 노드 트리도 루트 `Enemy` 단독 구조를 유지한다. 시각 자식 노드 4개(`VisualRoot` · `BodySprite` · `PartPivot` · `ArmSprite`)는 `EnemyController.onLoad()`에서 `EnemyVisualRig`가 1회 생성해 풀 재사용 동안 유지한다.

### `Enemy.prefab` 변경 요약

| 파일 | 변경 대상 | 변경 내용 |
|---|---|---|
| `game/assets/prefabs/Enemy.prefab` | `Enemy` → `EnemyController` | 기존 3슬롯(`cheonyeoIdle` · `dueokshiniBody` · `dueokshiniArm`)과 `deathEndScale` (`0.5`) 유지, 신규 `rigSprites` (`EnemyRigSpriteSet`) 묶음의 7슬롯 연결 |

### 런타임 시각 자식 계층 및 종별 규격 (`EnemyVisualRig` 생성, 에디터 수동 생성 불필요)

```text
Enemy (루트 · 판정 중심 (0, 0) · layer=UI_2D · 7종 활성 시 루트 Sprite.enabled=false)
└── VisualRoot (Position (0, 0, 0) · Scale (facing × deathScale, deathScale, 1))
    └── BodySprite (UITransform + Sprite · SizeMode=CUSTOM · trim=false · Anchor (0.5, 0.5))
        │          Position=(pose.offsetX, pose.offsetY, 0) · EulerZ=pose.bodyAngleZ · Scale=(pose.scaleX, pose.scaleY, 1)
        └── PartPivot (2조각 3종만 active=true · EulerZ=pose.partAngleZ)
            └── ArmSprite (UITransform + Sprite · SizeMode=CUSTOM · trim=false · Anchor (0.5, 0.5))
```

| 대상 종 | 조각 수 | `BodySprite` 크기 (px) | `ArmSprite` 크기 (px) | `PartPivot` 오프셋 `(x, y)` (px) |
|---|---:|---|---|---|
| `cheonyeo` (유지) | 1조각 | `77.33 × 77.33` (`80 × 58/60`) | 비활성 | 비활성 |
| `dueokshini` (안 A 교체) | 2조각 | `96.0 × 96.0` | `135.0 × 135.0` | `(-13.5, -9.0)` |
| `dalgyal` | 1조각 | `66.67 × 66.67` (`80 × 50/60`) | 비활성 | 비활성 |
| `dokkaebi` | 2조각 | `95.35 × 95.35` (`128 × 73/98`) | `110.24 × 110.24` (`148 × 73/98`) | `(-11.92, -6.70)` |
| `bulgasari` | 1조각 | `92.09 × 92.09` (`120 × 66/86`) | 비활성 | 비활성 |
| `kumiho` | 1조각 | `84.29 × 84.29` (`120 × 59/84`) | 비활성 | 비활성 |
| `geuseundae` (재차의) | 2조각 | `76.0 × 76.0` | `76.0 × 76.0` | `(0, +2.28)` |

---

## 에디터 연결 체크리스트

`user-verification` 단계에서 Cocos Creator 3.8 에디터를 열어 아래 순서대로 임포트와 슬롯 연결을 완료한다.

### 1. 신규 에셋 임포트 및 재임포트 절차

1. Cocos Creator 3.8 에디터에서 프로젝트를 열어 신규 PNG 7장과 `EnemyRigSpriteSet.ts`의 `.meta` 8개가 자동 생성되는지 확인한다.
2. 기존 `dueokshini_body.png`와 `dueokshini_arm.png`가 같은 `.meta` UUID를 유지한 채 안 A 이미지로 자동 재임포트되었는지 확인한다.
3. Assets 패널에서 신규 PNG 7장을 각각 선택한 뒤 Inspector에서 **Type**을 **`sprite-frame`**으로 바꾸고 우상단 체크 버튼(Apply)을 눌러 `spriteFrame` 서브에셋을 생성한다.
   - `assets/art/enemy/dalgyal_idle.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/dokkaebi_body.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/dokkaebi_arm.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/bulgasari_idle.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/kumiho_idle.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/geuseundae_body.png` → 하위 `spriteFrame` 생성 확인
   - `assets/art/enemy/geuseundae_arm.png` → 하위 `spriteFrame` 생성 확인
4. `assets/prefabs/Enemy.prefab`을 열어 루트 `Enemy` 노드의 `EnemyController` 인스펙터에서 기존 3슬롯이 유지됐는지 먼저 확인하고, `Rig Sprites` 접기 그룹을 펼쳐 아래 표의 7슬롯에 각 PNG의 하위 **`spriteFrame`** 서브에셋을 드래그해 연결한다.
5. `Enemy.prefab`을 저장한다.

### 2. `Enemy.prefab` → `EnemyController` 연결 표

| 프로퍼티 | 연결 대상 | 상태 |
|---|---|---|
| `cheonyeoIdle` (기존) | `assets/art/enemy/cheonyeo_idle.png` → `spriteFrame` | ⬜ 유지 확인 (`dcf8e83d-...@f9941`) |
| `dueokshiniBody` (기존·안 A) | `assets/art/enemy/dueokshini_body.png` → `spriteFrame` | ⬜ UUID 유지·재임포트 확인 (`b3eff361-...@f9941`) |
| `dueokshiniArm` (기존·안 A) | `assets/art/enemy/dueokshini_arm.png` → `spriteFrame` | ⬜ UUID 유지·재임포트 확인 (`f241df93-...@f9941`) |
| `rigSprites.dalgyalIdle` | `assets/art/enemy/dalgyal_idle.png` → `spriteFrame` | ❌ 미연결 |
| `rigSprites.dokkaebiBody` | `assets/art/enemy/dokkaebi_body.png` → `spriteFrame` | ❌ 미연결 |
| `rigSprites.dokkaebiArm` | `assets/art/enemy/dokkaebi_arm.png` → `spriteFrame` | ❌ 미연결 |
| `rigSprites.bulgasariIdle` | `assets/art/enemy/bulgasari_idle.png` → `spriteFrame` | ❌ 미연결 |
| `rigSprites.kumihoIdle` | `assets/art/enemy/kumiho_idle.png` → `spriteFrame` | ❌ 미연결 |
| `rigSprites.geuseundaeBody` | `assets/art/enemy/geuseundae_body.png` → `spriteFrame` | ❌ 미연결 |
| `rigSprites.geuseundaeArm` | `assets/art/enemy/geuseundae_arm.png` → `spriteFrame` | ❌ 미연결 |
| 기존 프로퍼티 (`enemyId`, `spCrystalPrefab`, `flashDuration`, `deathDuration`, `deathEndScale`) | 기존 직렬화 값 유지 | ⬜ 유지 확인 |

---

## 1. 자동 검증

**통과 근거:** 2027-01-02 (리워크 재검증) · 피처 69/69 통과 (`EnemyRigLogic.test.ts`), 전체 스위트 2,385/2,385 통과 (파일 82개, 실패 0, 스킵 0 · `biome` 통과 · `typecheck` full 통과).

- [x] `pnpm exec biome check` — 통과 (`867ms`)
- [x] `pnpm typecheck` (`tsconfig.tests.json` · `game/tsconfig.json`) — 범위 `full` 통과 (`3,793ms`)
- [x] `pnpm exec vitest run` — 파일 82개 · 2,385/2,385 통과 (실패 0, 스킵 0, `15,862ms`)
- [x] `node .claude/workflow.mjs check-links` — 깨진 링크 없음 (문서 524개)
- [x] `node .claude/workflow.mjs check-docs` — 절차 문서 정합 (phase 6개 + README.md)

---

## 수동 테스트 체크리스트

단위 테스트로 검증할 수 없는 Cocos 에디터 임포트, 렌더링, 인게임 시각 품질, 풀 재사용 무손실 동작을 확인한다.

### 에디터 로드 및 임포트
- [ ] 콘솔에 스크립트 컴파일 오류, `@ccclass` 이름 중복 경고, `rigSprites` 역직렬화 경고가 없다.
- [ ] 신규 `.meta` 8개가 모두 생성되었고, `dueokshini_body.png.meta` · `dueokshini_arm.png.meta`의 기존 UUID가 바뀌지 않았다.
- [ ] `Enemy.prefab`을 다시 열었을 때 기존 3슬롯과 `Rig Sprites` 7슬롯 연결이 모두 유지되어 있다.

### 종별 실루엣 · 얼굴 노출 · 특화 모션
- [ ] **달걀귀신 (`dalgyal`, 1조각):** 이목구비 없는 매끈한 살구빛 달걀 얼굴이 50px 높이로 구분되고, 이동 시 통통 뜀(`walkTilt 5.0°`)과 접촉 박치기(`0.42s`)가 자연스럽게 재생된다.
- [ ] **도깨비 (`dokkaebi`, 2조각):** 망가진 검은 갓(뿔 없음)과 탁한 쑥색 얼굴·수염·뻐드렁니가 대기·이동 중 팔과 방망이에 가리지 않고 100% 보인다. 접촉 시 `1.20s` 주기의 방망이 내려찍기가 재생되고 어깨 이음새가 벌어지지 않는다.
- [ ] **불가사리 (`bulgasari`, 1조각):** 상아색 엄니·쇳빛 회색 몸통·코끼리 코가 66px 높이로 뚜렷하다. 돌진 윈드업 중 제자리 떨림과 빨간 예고 틴트가 함께 보이며, 돌진 중 잠근 방향으로만 시선이 고정되고 쿨다운 후퇴 중에는 플레이어를 다시 바라본다.
- [ ] **구미호 (`kumiho`, 1조각):** 주황 여우 몸과 등 뒤 흰 끝 아홉 꼬리가 59px 높이로 구분된다. 예고 중 웅크리며 뒤로 젖혔다가 발사 직후 반동(`0.22s`)이 재생되고, 텔레그래프·발사 중 시선이 고정된다.
- [ ] **재차의 (`geuseundae` 자리, 2조각):** 회백 피부·삼베 수의·검푸른 손발 끝과 짧은 할퀴기 팔이 59px 높이로 자연스럽다. 공격 예고와 빠른 스윙(`0.42s`)에서 팔이 몸 중앙 피벗 `(0, +2.28)`을 기준으로 회전하고, 피격·예고 색이 몸통과 팔 양쪽에 똑같이 적용된다.
- [ ] **두억시니 (`dueokshini`, 2조각 안 A 교체):** 뿔 2개와 역삼각형 상체가 분리되어 보이며, 하향 팔(`+24°` 대기) 덕분에 대기·이동 중 얼굴이 팔과 쇠몽둥이에 가리지 않는다. 예고(`-128°`)→내려찍기(`+62°`)→복귀 스윙이 잘림 없이 재생된다.

### 좌우 반전 · 색 합성 · 사망 · 풀 재사용
- [ ] 7종 모두 플레이어 좌우를 오갈 때 정상 반전되고, 두억시니·재차의·도깨비 2조각 팔이 몸통 반대편으로 이탈하지 않는다.
- [ ] 피격 플래시, 예고 빨강, 제어(CC) 틴트, 사망 단조 축소 페이드가 2조각 3종의 몸통과 팔 양쪽 및 1조각 4종에 빠짐없이 동기화된다.
- [ ] 나머지 5종(`eodukshini` · `jangsanbeom` · `yacha` · `imugi` · `mulgwisin`)은 기존 `50×50` 단색 사각형 폴백으로 정상 스폰되고 이동·공격·사망한다.
- [ ] 여러 종이 반복 사망·재스폰(풀 재사용)되는 동안 2조각 적에서 1조각 적이나 단색 사각형 적으로 바뀐 개체에 이전 생의 팔 조각, 피벗 Y 오프셋, 기울기, 틴트 알파 잔류가 남지 않는다.
- [ ] 슬롯이 1개 이상 비어 있는 종은 깨진 스프라이트 없이 단색 사각형 폴백으로 전환된다.
