# F206b F207 검증용 핵심 적 5종 임시 플레이스홀더 제작 및 두억시니 안 A 개선 계획

- **작성일:** 2027-01-01
- **브랜치:** `feat/f206b-placeholder-f207-core`
- **상태:** 기획 중 (미리보기 동기화 완료 · PR 크기 재점검 대기)
- **정본:** 없음 — MVP 임시 플레이스홀더 5종 제작과 두억시니 안 A 개선 및 시각 리그 확장 연결만 수행하며 기존 아트·전투·운영 정본 명세를 바꾸지 않는다
- **관련 백로그:** [`backlog.md`](../backlog.md) `F206` (1차 2종 파일럿 `F206a` 완료 후 2차 핵심 5종 확장 + 두억시니 안 A 개선 `F206b`, 나머지 5종·마법진·디버그 원은 후속 `F206c` 유지)

---

## 1. 배경 · 문제 · 성공 기준 · 범위 밖

### 1.1 해결하려는 문제

선행 파일럿 `F206a`([`2027-01-01-f206a-placeholder-pilot-plan.md`](2027-01-01-f206a-placeholder-pilot-plan.md), `origin/main` `976ab6e7` 머지 완료)에서 처녀귀신(`cheonyeo`, 1조각)과 두억시니(`dueokshini`, 2조각)의 임시 플레이스홀더와 시각 리그 기반을 검증했다. 그러나 본편의 나머지 적 10종은 아직 `50×50` 단색 사각형으로 표시되고, 기존 두억시니는 몸통과 머리가 뭉친 체형에 대기 팔 각도(`-15°` CW)와 어깨 위치가 얼굴 높이와 겹쳐 평상시 얼굴이 팔과 쇠몽둥이에 가려지는 문제가 있었다.

메인 워크트리에서 설계가 완료된 `F207`(적↔적 부드러운 분리 · 무게 우선순위 · 불가사리 반복 돌진 및 후퇴 반투명 통과 · 근접 휘두르기 위치 고정)을 인게임으로 검증하려면 네 가지 전투 축을 실루엣과 방향으로 바로 판별할 수 있어야 한다.

1. **포위 분산과 무게 가중치:** 가벼운 스워머(`dalgyal`, `spDrop 18`)와 표준 적(`cheonyeo`, `20`), 무거운 탱크(`dokkaebi`, `35`)가 서로 어떻게 비켜서며 원형 포위를 이루는지 크기와 실루엣으로 구분되어야 한다.
2. **근접 휘두르기 위치 고정(`isPinned`):** `geuseundae`(재차의 자리)는 외곽 정지 거리(`58px`)와 휘두르기 사거리(`60px`) 여유가 `2px`뿐이라, 공격 준비 중 밀리지 않고 팔을 정상 휘두르는지 시각 동작으로 확인해야 한다.
3. **돌진 외곽 충돌 · 반동 후퇴 반투명 통과 · 윈드업 고정:** `bulgasari`가 돌진 전 떨림 예고 → 외곽 `64px` 충돌 → `164px` 반동 후퇴(반투명 알파 `140`) → 반복 돌진을 수행하는 흐름이 방향과 자세로 읽혀야 한다.
4. **원거리(`kite`) 100% 양보와 `spDrop` 역전 검증:** `kumiho`(`spDrop 30`)가 자신보다 가벼운 근접 적(`dalgyal`·`cheonyeo`·`geuseundae`)에게 길막을 주지 않고 접선 방향으로 비켜서는지 실제 실루엣과 시선으로 확인해야 한다.

나머지 10종 전체를 한 번에 넣으면 제작·검수 주기가 길어지고 PR도 과도하게 커지므로, `F207` 검증에 직결되는 **핵심 5종(`dalgyal` · `dokkaebi` · `bulgasari` · `kumiho` · `geuseundae`)**과 로컬 HTML 미리보기(`docs/temp/f206b-preview.html`)에서 함께 확정한 **두억시니(`dueokshini`) 안 A 개선안(2등신 역삼각형 거구 + 팔 하향 얼굴 노출)**을 `F206b`로 묶어 총 7종 기반을 완성한다.

### 1.2 사용자 확정 결정

2027-01-01 사용자 문답, `F207` 세션과의 호환성 교차 검토, 그리고 `docs/temp/f206b-preview.html`(로컬 임시 파일, 커밋 제외)의 5종 + 두억시니 안 A 및 실제 속도(`px/s`) 이동 검토를 거쳐 아래 다섯 가지 설계 결정을 확정했다.

| 쟁점 | 확정 채택안 | 기각안과 기각 사유 |
|---|---|---|
| **도깨비 · 재차의 외형 및 비율 기준** | **안 A 2등신 사람형 거구 + 망가진 검은 갓(도깨비) · 재차의 짧은 팔(채택):** `dokkaebi`는 [`enemy-roster-art.md`](../../planning/enemy-roster-art.md)의 탁한 쑥색 피부·짙은 남색 도포·턱수염·뻐드렁니·작은 나무 방망이(뿔 없음) 기조 위에 MVP 임시 보정으로 **망가진 검은 갓**과 **벨트 없는 2등신 사람형 거구**를 적용해 얼굴을 100% 노출한다. `geuseundae` 자리는 재차의(회백 피부·낡은 삼베 수의·검푸른 손발 끝·**몸 중앙 피벗 짧은 할퀴기 팔**)로 제작한다 | 현 [`enemies.json`](../../../game/assets/resources/data/enemies.json) 구 색·이름(보라 도깨비+뿔, 그림자 그슨대) 기준 및 초기 둥근 1덩어리 체형(기각): 두억시니와 실루엣이 겹치거나 팔이 얼굴을 가리고, 긴 팔은 마스코트 비율을 해친다 |
| **조각 수 구성 및 두억시니 안 A 동시 포함** | **신규 5종 중 `dokkaebi`·`geuseundae` 2조각 + 나머지 3종 1조각(신규 PNG 7장) + `dueokshini` 안 A 2조각 덮어쓰기(교체 PNG 2장) = 총 PNG 9장 (채택):** 도깨비의 방망이 내려찍기와 재차의의 빠른 할퀴기를 모두 2조각으로 표현하고, `F206a` 두억시니도 도깨비와 같은 2등신 거구·팔 하향(`+24°` CW) 안 A로 이번 슬라이스에서 바로 동기화해 7종 화풍·얼굴 노출 기준을 통일한다 | 도깨비 1조각 통짜 및 두억시니 개선 후속 이월(기각): 도깨비의 방망이 타격감이 약하고, 7종이 한 화면에 섞였을 때 두억시니만 팔에 얼굴이 가려 체형·가독성 이질감이 남는다 |
| **실제 속도(`px/s`) 기준 이동 기울기 보정** | **종별 실제 이동 속도에 맞춘 `walkTilt` 개별 보정 (채택):** 미리보기 1:1 속도 접근 트랙으로 발 미끄러짐과 흔들림을 확인해 두억시니 `1.0°`, 도깨비 `1.5°`, 불가사리 `2.0°`, 구미호·재차의 `3.5°`, 달걀귀신 `5.0°`로 확정했다 | 초기 일괄 큰 기울기(도깨비 `3.5°`, 불가사리 `2.5°`, 구미호 `4.0°`, 재차의 `5.0°`, 기각): 느린 탱크·중형 적이 실제 이동 속도에 비해 과하게 좌우로 흔들려 보인다 |
| **`EnemyController.ts` 슬롯 확장 구조** | **기존 3슬롯 유지 + 신규 직렬화 묶음 클래스 `EnemyRigSpriteSet` 도입 (채택):** 기존 [`Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab)에 연결된 `cheonyeoIdle`·`dueokshiniBody`·`dueokshiniArm`은 그대로 유지하고(두억시니는 동일 파일명 덮어쓰기로 UUID 보존), 신규 7슬롯은 별도 `@ccclass('EnemyRigSpriteSet')` 묶음 객체 1개로 추가한다 | `EnemyController.ts`에 `@property(SpriteFrame)` 7개 평면 나열(기각): 현재 `39,422 B`로 40 KiB 경고선 직전인 파일이 즉시 초과하고 향후 `F206c`·`F207`과 충돌 범위가 커진다 |
| **PR 크기 구성 (재점검 대상)** | **핵심 14파일(PNG 9 + 코드 4 + 프리팹 1), 프로덕션 코드 순증 약 +370줄, 관심사 1개:** 도깨비 2조각화와 두억시니 안 A 동시 포함으로 초기 11파일에서 14파일로 늘었다. 단일 PR 예외 유지안과 분할안의 비교는 §4.2에서 재점검해 사용자 확인을 받는다 | 검토 없이 암묵적 진행(기각): `planning.md` 기준(5~8파일)을 초과했으므로 재측정 수치와 선택지를 명시적으로 확인받아야 한다 |

### 1.3 성공 기준

1. **임시 벡터 PNG 9장 제작·교체 및 개별 승인 (`game/assets/art/enemy/`):**
   - **신규 7장:** `dalgyal_idle.png`, `dokkaebi_body.png`, `dokkaebi_arm.png`, `bulgasari_idle.png`, `kumiho_idle.png`, `geuseundae_body.png`, `geuseundae_arm.png`
   - **안 A 덮어쓰기 2장:** `dueokshini_body.png`, `dueokshini_arm.png` (기존 `.meta` UUID와 `Enemy.prefab` 연결 유지)
   - 9장을 한꺼번에 생성하지 않고 **1장 생성 → 사용자 확인 → 다음 장 생성** 순서를 엄격히 지킨다.
   - 모든 PNG는 `256×256` RGBA, 완전 투명 배경(`alpha = 0`), 우향(`facing = +1`), `F206a`와 일관된 굵은 외곽선(`#12101a`) 및 2단 셀 음영으로 제작한다.
2. **순수 모션·리깅 로직 확장 (`EnemyRigLogic.ts`) 및 단위 테스트 통과:**
   - 7종(`cheonyeo`·`dueokshini` + 신규 5종) 분류, 2조각 3종 판별(`isTwoPartRigKind`: `dueokshini`·`dokkaebi`·`geuseundae`), 액션 지속시간 조회(`rigActionDurationSec`: `dueokshini 0.54s`·`geuseundae 0.42s`·`kumiho 0.22s`), 방향 잠금 일반화(`resolveRigFacing`에 `bulgasari`·`geuseundae`·`kumiho` 포함)가 구현된다.
   - `DUEOK_RIG` 상수를 안 A 팔 하향 각도(`+24° / -128° / +62°` CW)로 갱신하고, 신규 5종 포즈 계산 함수(`evalDalgyalPose`, `evalDokkaebiPose`, `evalBulgasariPose`, `evalKumihoPose`, `evalGeuseundaePose`)를 `cc` 비의존 순수 함수로 구현해 스크래치 객체에 할당 없이 기록한다.
   - `EnemyRigLogic.test.ts`가 두억시니 안 A 갱신 계약과 신규 5종의 정상·경계·비유한 입력·방향 잠금·2조각 팔 각도 전환을 모두 검증한다.
3. **시각 리그 일반화 및 `F207` 호환 연동 (`EnemyRigSpriteSet.ts` · `EnemyVisualRig.ts` · `EnemyController.ts`):**
   - `EnemyVisualRig`의 하드코딩된 `this._kind === 'dueokshini'` 분기를 `this._partPivot.active` 및 헬퍼 기준으로 일반화해 2조각 3종(`dueokshini`·`dokkaebi`·`geuseundae`)의 팔 조각과 `bulgasari` 본체 모두 예고 빨강·CC·피격·후퇴 반투명 알파(`F207`)·사망 축소 페이드가 누락 없이 적용된다.
   - `EnemyVisualRig.bind()`가 2조각 3종의 `pivotX`와 `pivotY`를 모두 적용한다(`dueokshini (-13.5, -9.0)`, `dokkaebi (-11.92, -6.70)`, `geuseundae (0, +2.28)`).
   - `EnemyController`는 `bulgasari`의 `lockDirX`에 `_attackLockDir.x` 대신 돌진 잠금 벡터 `this._lockDir.x`를, `lungeState`에 `this._lungeState`를 넘기며, 원거리 발사 `Fire` 에지에서도 `triggerAction()`을 호출한다.
   - `EnemyController.ts`는 기존 `Enemy.prefab` 3슬롯 직렬화를 무손실 보존하고, `F207`이 수정할 틴트·돌진·사망 구간을 건드리지 않으며, 파일 크기를 UTF-8 40 KiB(`40,960 B`) 미만으로 유지한다.
   - 나머지 5종(`eodukshini`, `jangsanbeom`, `yacha`, `imugi`, `mulgwisin`) 및 슬롯 미연결 시 기존 단색 사각형 폴백과 풀 재사용(`reset`) 무손실 호환이 유지된다.
4. **Cocos `.meta` 규약 및 자동·수동 검증 통과:**
   - AI는 `.meta`를 생성하지 않으며, `user-verification`에서 사용자가 Cocos 3.8 에디터로 신규 PNG 7장과 `EnemyRigSpriteSet.ts`의 `.meta` 8개를 자동 생성하고, 덮어쓴 두억시니 PNG 2장의 자동 재임포트와 `Enemy.prefab`의 `Rig Sprites` 7슬롯 연결을 확인한다.
   - `pnpm wf verify`, `node .claude/workflow.mjs check-links`, `check-docs`, `check-meta`(에디터 반영 후)가 모두 통과한다.

### 1.4 범위 밖 (비목표)

- 나머지 적 5종(`eodukshini`, `jangsanbeom`, `yacha`, `imugi`, `mulgwisin`)의 임시 PNG 제작 및 연결(`F206c` 후속 — §6 핸드오프 절 참조).
- 발밑 마법진 임시 노드(`F115`), 디버그 판정 원 인게임 토글, `flame_ring` 반경 튜닝(`F203`).
- 아트·전투 정본(`art-direction.md`, `art-asset-spec.md`, `enemy-roster-art.md` 등) 수정 — 이번 2등신·팔 하향 사양은 MVP 임시 플레이스홀더 범위로만 유지한다.
- `enemies.json`의 구 이름(`그슨대` → `재차의`)·`tint`·밸런스·스폰 가중치 수정(`F148` 소관) 및 `main.scene` 수정.
- `EnemyController.ts`의 `_moveLunge`·`_applyTintBlend`·`_updateTint`·`_startDeath`·`reset` 로직 변경(`F207`과의 충돌 차단).
- 로컬 임시 미리보기 파일(`docs/temp/*.html`) 커밋.

---

## 2. 백로그 확인 · 설계 방식 · 엔진 계약 및 위험 점검

### 2.1 백로그 확인 및 설계 방식 선택

- **백로그 확인:** [`next-up.md`](../next-up.md)의 `§0`(`F207` 대기)·`§1`(`F186` 진행중·`F187` 열림)과 보관 백로그 키워드 검색 결과 [`backlog.md`](../backlog.md) `F206`(진행중)을 확인했다. 본 슬라이스는 `F206`의 2차 조각(`F206b`)이므로 완료 후에도 `F206`은 `진행중` 상태를 유지한다(잔여 5종·마법진·디버그 원은 `F206c` 후속이며, `backlog.md`의 `F206` 행에서 이 문서 §6 핸드오프 절을 직접 링크한다). `backlog-implement.md`의 `F300`(공용 `clamp01` 추출)은 범위 밖으로 둔다.
- **설계 방식:** **내장 설계 점검 직행** — `F206a`에서 검증 완료된 순수 포즈 모듈 + 비-Component 리그 헬퍼 구조를 확장하며, `docs/temp/f206b-preview.html` 실제 속도 시뮬레이션과 `F207` 호환 교차 검토를 모두 마쳤으므로 외부 설계 스킬 호출 없이 내장 점검으로 사양을 확정한다.

### 2.2 Cocos Creator 3.8 공식 문서 검증 및 엣지 케이스

Context7(`/websites/cocos_creator_manual_en/3.8`)으로 아래 엔진 계약을 확인했다.

- **비-Component `@ccclass` 직렬화 묶음 클래스:** `Component`를 상속하지 않는 클래스에 고유 이름의 `@ccclass('EnemyRigSpriteSet')`과 `@property(SpriteFrame)` 필드를 선언하면, 컴포넌트 측 `@property(EnemyRigSpriteSet) rigSprites: EnemyRigSpriteSet = new EnemyRigSpriteSet();`로 인스펙터에 접기 가능한 그룹으로 노출되고 프리팹에 직렬화된다. 기존 `Enemy.prefab`처럼 `rigSprites` 키가 아직 없는 구 직렬화 데이터를 역직렬화할 때도 기본 생성 인스턴스가 생성되며, 런타임 조회부에서는 `extra ?? null` 널 가드를 함께 둔다.
- **고유 클래스명과 파일-클래스 1:1 규약:** `@ccclass` 이름은 프로젝트 전역에서 유일해야 한다. [`code-conventions.md`](../spec/code-conventions.md)의 "파일 하나에 클래스 하나" 원칙에 맞춰 `game/assets/scripts/components/enemy/EnemyRigSpriteSet.ts`로 분리하면 런타임 모듈 그래프가 `EnemyController → EnemyVisualRig → EnemyRigSpriteSet`(및 `EnemyController → EnemyRigSpriteSet`)의 단방향 비순환 구조를 유지해 [`ScriptsStructureGuard.test.ts`](../../../tests/game/shared/ScriptsStructureGuard.test.ts)의 순환 참조 0건·원시 생성자 금지 가드를 통과한다.
- **`Sprite.sizeMode` · `trim` · `layer` · 2D 회전 부호 · Y 피벗 좌표 변환:** `F206a` 검증 계약을 그대로 따른다. 모든 시각 자식은 `trim = false`, `sizeMode = Sprite.SizeMode.CUSTOM`, 부모 `layer`(`UI_2D`) 복사를 유지하고, Canvas 시계 방향(CW) 각도는 `toCocosAngleZ(cwDeg) = -cwDeg`로 변환한다. 2조각 어깨 피벗은 Canvas(+Y 아래)와 Cocos(+Y 위)의 부호가 반대이므로, 몸통 캔버스 중심 `(0, centerY)` 대비 `pivotX = shoulder.x * scaleGame`, `pivotY = -(shoulder.y - centerY) * scaleGame`으로 변환해 적용한다.
- **기존 파일 덮어쓰기 UUID 보존:** `dueokshini_body.png`와 `dueokshini_arm.png`는 기존 경로와 동일한 `256×256` PNG로 내용만 교체하고 기존 `.meta`를 건드리지 않으므로, Cocos 에디터가 열릴 때 같은 UUID로 자동 재임포트되며 `Enemy.prefab`의 기존 슬롯 연결이 끊어지지 않는다.
- **풀 재사용 · 할당 · `F207` 알파 합성:** 자식 노드 4개(`VisualRoot`·`BodySprite`·`PartPivot`·`ArmSprite`)는 `onLoad` 시 1회만 생성하고 재사용한다. `bind()` 시 2조각 3종(`dueokshini`·`dokkaebi`·`geuseundae`)은 종별 `pivotX`·`pivotY`·`armSpriteSize`를 다시 적용하고, 1조각 종은 `_partPivot.active = false`·`_armSprite.spriteFrame = null`로 비워 이전 생의 팔 조각이 남지 않게 한다. `applyColor()`가 `_partPivot.active`를 검사해 몸통과 팔 모두에 `color.a`를 전달하므로, 추후 `F207`의 `bulgasari` 후퇴 반투명(`α = 140`)과 모든 2조각 적의 틴트·사망 페이드가 일관되게 동작한다.
- **신뢰 경계:** 외부 입력·네트워크·저장 경로 변경이 없다. 로컬 PNG 생성은 개발 시점에 결정적 스크립트로 산출해 정적 PNG 9장만 저장소에 넣는다.

---

## 3. 변경 상세 사양

### 3.1 임시 벡터 PNG 9장 규격 및 개별 확인 절차 (`game/assets/art/enemy/`)

> **쉬운 풀이:** `docs/temp/f206b-preview.html`에서 확정한 핵심 5종(신규 7장)과 두억시니 안 A 개선안(교체 2장)을 모두 256×256 투명 PNG 9장으로 뽑아 넣되, 한 장을 만들 때마다 사용자 확인을 받고 다음 장으로 넘어간다.

- **공통 규격:** `256×256` RGBA PNG, 배경 완전 투명(`alpha = 0`), sRGB, 굵은 윤곽선(`#12101a`), 2단 셀 음영, 오른쪽을 바라보는 기본 방향(`facing = +1`). 2조각 팔 PNG는 어깨 원형 캡 중심 `(0, 0)`을 캔버스 정중앙 `(128, 128)`에 정확히 배치한다.
- **종별 산출물과 표시 크기·피벗 계약 (`enemies.json` `threatScale × 50px` · `f206b-preview.html` 확정치 기준):**

| 순서 | 파일명 (구분) | 대상 종 | 목표 높이 (`scaleGame`) | 표시 `contentSize` / Cocos 피벗 | 확정 디자인 요소 (`f206b-preview.html` 기준) |
|---|---|---|---|---|---|
| 1 | `dalgyal_idle.png` (신규) | 달걀귀신 (`dalgyal`) | `50px` (`50/60`) | `66.7×66.7` (논리 `80×80`, 중심 `(0, -28)`) | 이목구비(점눈 포함) 없는 매끈한 살구빛(`#F7D6AE`) 달걀 민얼굴, 짧은 팔다리 종종걸음 자세 |
| 2 | `dokkaebi_body.png` (신규) | 도깨비 (`dokkaebi` 1번) | `73px` (`73/98`) | `95.3×95.3` (논리 `128×128`, 중심 `(0, -49)`) | **2등신 사람형 거구:** 망가진 검은 갓(`#242934`, 뿔 없음)·탁한 쑥색(`#7D8A5C`) 머리·눈·턱수염·뻐드렁니 1개, 벨트 없는 넓은 짙은 남색(`#24355A`) 도포·흰 V자 동정·짚신·빈손 뒷팔, 앞어깨 소켓 `( -16, -40 )` 채움 |
| 3 | `dokkaebi_arm.png` (신규) | 도깨비 (`dokkaebi` 2번) | 몸통과 1:1 (`73/98`) | `110.2×110.2` (논리 `148×148`) · 피벗 `(-11.92, -6.70)` | 어깨 소매 원형 캡 `(0, 0)` 정중앙 + 앞팔 + 주먹 + 작은 나무 방망이(`+48°` 앞쪽 겨눔 → 대기·이동 얼굴 100% 노출) |
| 4 | `bulgasari_idle.png` (신규) | 불가사리 (`bulgasari`) | `66px` (`66/86`) | `92.1×92.1` (논리 `120×120`, 중심 `(0, -43)`) | **크게 돌출된 밝은 상아색 엄니·송곳니**, 쇳빛 회색(`#7F8C8D`) 점박이 곰 체형, 굵은 코끼리 코, 사나운 작은 눈, 맹수 앞발, 짙은 털 뭉치 소 꼬리, 돌진 준비 자세 |
| 5 | `kumiho_idle.png` (신규) | 구미호 (`kumiho`) | `59px` (`59/84`) | `84.3×84.3` (논리 `120×120`, 중심 `(0, -42)`) | **등 뒤 부채꼴 흰 끝 아홉 꼬리**, 주황(`#FF8C2A`) 여우 몸, 쫑긋한 귀·감은 실눈 (화염 마법과 헷갈리는 큰 여우불 제외) |
| 6 | `geuseundae_body.png` (신규) | 재차의 (`geuseundae` 1번) | `59px` (`0.76`) | `76.0×76.0` (논리 `100×100`, 중심 `(0, -40)`) | 잿빛 회백 피부(`#C4C5B4`), 낡고 해진 삼베 수의, 굽은 어깨·접힌 무릎, 검푸른 발·뒷손 끝, 성긴 검은 머리, **몸 중앙 앞어깨 소켓 `(0, -43)` 채움** |
| 7 | `geuseundae_arm.png` (신규) | 재차의 (`geuseundae` 2번) | 몸통과 1:1 (`0.76`) | `76.0×76.0` (논리 `100×100`) · 피벗 `(0, +2.28)` | 어깨 원형 캡 `(0, 0)` 정중앙 + 짧은 삼베 소매·회백 손목·검푸른 할퀴기 손(길이 약 `30.5`, 마스코트 비율 통일) |
| 8 | `dueokshini_body.png` (교체) | 두억시니 (`dueokshini` 1번 · 안 A) | `75px` (`0.75`) | `96.0×96.0` (논리 `128×128`, 중심 `(0, -54)`) | **2등신 역삼각형 거구:** 뿔 2개·뾰족 흑갈색 머리·노란 눈·송곳니 2개의 사나운 머리와 넓은 자홍(`#6B2E5F`) 역삼각형 상체·허리띠·금색 버클 분리, 앞어깨 소켓 `(-18, -42)` 채움 |
| 9 | `dueokshini_arm.png` (교체) | 두억시니 (`dueokshini` 2번 · 안 A) | 몸통과 1:1 (`0.75`) | `135.0×135.0` (논리 `180×180`) · 피벗 `(-13.5, -9.0)` | 어깨 원형 캡 `(0, 0)` 정중앙 + 앞팔 + 주먹 + 거대한 가시 쇠몽둥이(`+54°` 앞·아래 겨눔 → 대기·이동 얼굴 100% 노출, `180×180`으로 잘림 방지) |

- **구현 단계 확인 게이트:** 위 1~9번 순서대로 **PNG 1장 생성 → 사용자 확인 → 다음 PNG 생성**을 엄격히 지킨다.

### 3.2 `game/assets/scripts/logic/enemy/EnemyRigLogic.ts` (수정, 순수 모듈)

> **쉬운 풀이:** 새로 추가되는 5종의 걷기·접촉 타격·돌진 예고 떨림·원거리 발사 반동·재차의 빠른 할퀴기 동작과 두억시니 안 A의 하향 팔 각도를 엔진 없이 숫자로만 계산하는 순수 함수를 확장·갱신한다.

- **타입 및 분류 확장:**
  - `EnemyRigKind = 'none' | 'cheonyeo' | 'dueokshini' | 'dalgyal' | 'dokkaebi' | 'bulgasari' | 'kumiho' | 'geuseundae'`
  - `rigKindForEnemy(enemyId: string): EnemyRigKind` — 7종은 각 키를, 나머지 5종(`eodukshini`·`jangsanbeom`·`yacha`·`imugi`·`mulgwisin`)과 미지 ID는 `'none'`을 반환한다.
  - `isTwoPartRigKind(kind: EnemyRigKind): boolean` — **`'dueokshini'`, `'dokkaebi'`, `'geuseundae'`** 3종일 때만 `true`.
  - `rigActionDurationSec(kind: EnemyRigKind): number` — `'dueokshini'`는 `0.54s`, `'geuseundae'`는 `0.42s`, `'kumiho'`는 `0.22s`, 그 외(`dokkaebi` 포함 — `enemies.json`상 접촉 추격 적이라 `inContact` 주기 모션으로 처리)는 `0`을 반환한다.
- **좌우 시선 잠금 일반화 (`resolveRigFacing`):**
  - 공격·돌진 방향 잠금 대상(`dueokshini`·`geuseundae`·`bulgasari`·`kumiho`)이 `attackLocked === true`이면 정규화 벡터 `lockDirX`와 `RIG_FACING_DEADZONE.lockDirX`(`0.02`)로 판정하고, 그 외(비잠금 상태 및 접촉 추격 3종 `cheonyeo`·`dalgyal`·`dokkaebi`)는 `toPlayerDx`와 `RIG_FACING_DEADZONE.targetDxPx`(`1px`)로 판정한다.
  - 특히 `bulgasari`는 `LungeState.Windup`·`LungeState.Lunge`일 때만 `attackLocked = true`(`this._lockDir.x`)로 잠그고, `Cooldown` 반동 후퇴 중에는 `attackLocked = false`로 풀어 플레이어를 마주 보며 뒷걸음질치게 한다.
- **기존 `DUEOK_RIG` 안 A 갱신 (`evalDueokshiniPose`):**
  - `armRestCw = +24`, `armWindCw = -128`, `armHitCw = +62` CW로 갱신한다(기존 `-15 / -117 / +71` 교체).
  - 이동 중(`stepTilt`, 주기 `0.4s`, 턴 `0.09s`, `±1.0°` CW, 전방 `+5px`, 상향 `+3px`) 팔 흔듦은 `DUEOK_RIG.armRestCw - sign * 7`로, 대기 팔 흔듦은 `DUEOK_RIG.armRestCw + sin(t * 2.2) * 4`로 유지한다. 스윙 3구간(`0.11 / 0.09 / 0.34`, 총 `0.54s`)과 피격 눌림(`±0.06`, 회전 불변)은 그대로 유지한다.
- **신규 5종 순수 포즈 계산 함수 (모두 `out: EnemyRigPose`에 기록하고 `out`을 반환, 비유한 입력 방어, Cocos `+Y` 위쪽 / CCW 변환 적용):**
  1. `evalDalgyalPose(time, moving, inContact, flashRatio, out)`:
     - 우선순위: 접촉 박치기(`inContact`) > 이동(`moving`) > 대기.
     - 접촉 중: `0.42s` 주기(앞 `18%` 상승 · 뒤 `26%` 감쇠 복귀), 전방 `+4.5px` · 상향 `abs(sin(t * 9)) * 1.8px` · 기울임 `3° + k * 8°` CW · `scaleX 1 + 0.08k` / `scaleY 1 - 0.06k`.
     - 이동 중: `hop = abs(sin(t * 11))` 기반 상향 `+4.0px`, 전방 기울임 `5.0° + sin(t * 11) * 3.25°` CW, 탄성 스쿼시(`1 - 0.06 * hop` / `1 + 0.07 * hop`).
     - 대기: 상하 `1.0px`, `±1.5°` CW. 피격 시 `-9°` CW 반동 + `scaleX -0.06` / `scaleY +0.05`.
  2. `evalDokkaebiPose(time, moving, inContact, flashRatio, out)` (2조각 접촉 탱크, `armRest = +26°` / `armWind = -118°` / `armHit = +68°` CW):
     - 우선순위: 접촉 방망이 내려찍기(`inContact`) > 이동(`moving`) > 대기.
     - 접촉 중: `enemies.json`의 `chase` 접촉 계약을 유지한 채 시각 모션만 `1.20s` 주기로 재생한다(`wind 0.34s` 팔 `+26°→-118°`·몸 `-9°`·웅크림 `-2.5px` → `hit 0.11s` 팔 `-118°→+68°`·몸 `-9°→+10°`·전방 `+6px` → `hold 0.09s` 유지 → `back 0.32s` 복귀 → `cooldown 0.34s` 대기 `+26°`).
     - 이동 중: 묵직한 `stepTilt`(주기 `0.48s`, 턴 `0.11s`, **좌우 `±1.5°` CW**, 전방 `+3.0px`·상향 `+2.5px`, 팔 `+26° - sign * 7°`).
     - 대기: 상하 `1.2px`, `±1.2°` CW, 팔 `+26° + sin(t * 2.0) * 3.5°`. 피격 시 탱크 규격대로 회전 없이 눌림(`scaleX +0.06` / `scaleY -0.06`).
  3. `evalBulgasariPose(time, moving, lungeState, telegraphProgress, flashRatio, out)` (`MovementLogic.LungeState` 직접 참조, 순환 참조 없음):
     - `Windup`: `telegraphProgress` 비례 제자리 고속 좌우 떨림(`22Hz`, 최대 `±2.5px`), 뒤 웅크림(`-4°` CW, `scaleX +0.06` / `scaleY -0.07`).
     - `Lunge`: 전방 돌진 기울임·신장(`offsetX +4px`, `+8°` CW, `scaleX 1.09` / `scaleY 0.93`).
     - `Cooldown`: 이동 중이면 뒷걸음질 반동 자세(`-5°` CW + 상향 `1.5px` 뜀), 정지 중이면 안정 대기(`0°`).
     - `Chase`: 이동 중 네발 쿵쿵 걸음(`stepTilt` 주기 `0.36s`, 턴 `0.08s`, **좌우 `±2.0°` CW**, 상향 `+2.0px`), 정지 시 대기(`1.0px`).
     - 피격 시 눌림(`scaleX +0.05` / `scaleY -0.05`).
  4. `evalKumihoPose(time, moving, telegraphProgress, actionElapsed, flashRatio, out)`:
     - 우선순위: 발사 반동(`0 <= actionElapsed < 0.22s`: `k = 1 - p`, `+5k` px · `+6k°` CW · `scaleX 1 + 0.06k` / `scaleY 1 - 0.05k`) > 예고(`telegraphProgress > 0`: `-3px` · 웅크림 `-2px` · `-7°` CW) > 이동(상향 `abs(sin(t * 7.5)) * 2.5px` + 전방 **`+3.5°` CW**) > 대기(데드존 정지 시 상하 `±1.0px` · `±1.5°` CW).
     - 피격 시 `-8°` CW 반동 + `scaleX -0.05` / `scaleY +0.04`.
  5. `evalGeuseundaePose(time, moving, telegraphProgress, swingElapsed, flashRatio, out)` (2조각 근접 `melee_sweep`, `armRest = +4°` / `armWind = -58°` / `armHit = +42°` CW):
     - 우선순위: 빠른 근접 스윙(`0 <= swingElapsed < 0.42s`: `hit 0.09s` / `hold 0.07s` / `back 0.26s`, 팔 `-58° → +42° → +4°` CW, 몸 `-6° → +10° → 0°` CW, 전방 쏠림 `+8px`) > 예고(`telegraphProgress > 0`: `e = tele * tele`, 팔 `+4° → -58°` CW, 몸 `-6°` CW · 웅크림 `-2px`) > 걷기(`stepTilt`: 주기 `0.4s`, 턴 `0.09s`, **좌우 `±3.5°` CW**, 전방 `+4.0px` · 상향 `+2.0px`, 팔 `+4° - sign * 7°`) > 대기(상하 `1.0px`, `±1.4°` CW, 팔 `+4° + sin(t * 2.1) * 3.5°`).
     - 피격 시 회전 축과 분리된 눌림(`scaleX +0.06` / `scaleY -0.06`).

### 3.3 `game/assets/scripts/components/enemy/EnemyRigSpriteSet.ts` (신규, 직렬화 묶음 클래스)

> **쉬운 풀이:** 새로 늘어나는 귀신 이미지 슬롯 7개를 `EnemyController` 본문에 늘어놓지 않고 별도 접기 묶음으로 정리해, 컴포넌트 크기를 억제하고 다음 슬라이스(`F206c`) 확장과 `F207` 병합을 편하게 만든다.

- `@ccclass('EnemyRigSpriteSet')` — `Component`를 상속하지 않는 순수 직렬화 컨테이너(Cocos 3.8 공식 패턴).
- `@property(SpriteFrame)` 필드 **7개**: `dalgyalIdle`, `dokkaebiBody`, `dokkaebiArm`, `bulgasariIdle`, `kumihoIdle`, `geuseundaeBody`, `geuseundaeArm`(모두 기본값 `null`).

### 3.4 `game/assets/scripts/components/enemy/EnemyVisualRig.ts` (수정, 비-Component 헬퍼)

> **쉬운 풀이:** 두억시니에만 고정돼 있던 2조각 팔 제어와 색·알파 적용 코드를 일반화하고 2조각 3종의 X·Y 어깨 피벗을 종별 표로 관리해, 7종 모두 풀 재사용·예고 빨강·반투명 알파·사망 축소가 한 경로로 동작하게 만든다.

- **`IEnemyRigFrameInput` 확장:** 기존 7필드에 `lungeState: LungeState` 1필드를 추가한다.
- **2조각·액션 분기 일반화:**
  - `triggerSwing()`을 `triggerAction()`으로 일반화한다(`rigActionDurationSec(this._kind) > 0`일 때 `_actionElapsed = 0` 시작 — 두억시니·재차의 근접 `Fire`와 구미호 발사 `Fire` 모두 지원).
  - `applyColor()`와 `updateAlive()`의 팔 회전 적용 조건을 `if (this._kind === 'dueokshini')`에서 **`if (this._partPivot.active)`**로 일반화한다. 이로써 2조각 3종(`dueokshini`·`dokkaebi`·`geuseundae`)의 팔 조각에도 붉은 예고·CC·피격·사망 페이드가 누락 없이 동기화되고, 1조각 적(`bulgasari` 포함)은 `_bodySprite`에 `color.a`(추후 `F207` 후퇴 반투명 `α = 140` 포함)가 그대로 적용된다.
- **7종 규격 테이블과 `bind()` 확장:**
  - `bind(enemyId, spawnId, cheonyeoIdle, dueokshiniBody, dueokshiniArm, extra?: EnemyRigSpriteSet | null): boolean`
  - 7종 각각의 `bodySize`와 2조각 3종의 `armSize`·`pivotX`·`pivotY`를 상수 테이블로 관리한다:
    - `cheonyeo`: `body 80 * (58 / 60)`
    - `dueokshini` (안 A): `body 96`, `arm 135`, `pivot (-13.5, -9.0)`
    - `dalgyal`: `body 80 * (50 / 60)`
    - `dokkaebi`: `body 128 * (73 / 98)`, `arm 148 * (73 / 98)`, `pivot (-16 * 73 / 98, -9 * 73 / 98)`
    - `bulgasari`: `body 120 * (66 / 86)`
    - `kumiho`: `body 120 * (59 / 84)`
    - `geuseundae`: `body 76`, `arm 76`, `pivot (0, +2.28)`
  - 매칭된 종의 필수 `SpriteFrame`이 모두 존재할 때만 노드를 구성하고 `_partPivot.setPosition(spec.pivotX, spec.pivotY, 0)`을 설정한 뒤 `true`를 반환한다(하나라도 비어 있거나 미지원 종이면 `deactivate()` 후 `false`).
- **`updateAlive()` 방향 잠금 분기:**
  - `bulgasari`는 `attackLocked = input.lungeState === LungeState.Windup || input.lungeState === LungeState.Lunge`, 그 외 잠금 종(`dueokshini`·`geuseundae`·`kumiho`)은 `attackLocked = input.telegraphProgress > 0 || this._actionElapsed >= 0`으로 판별해 `resolveRigFacing`에 넘긴다.

### 3.5 `game/assets/scripts/components/enemy/EnemyController.ts` (최소 연동, 40 KiB 미만 유지)

> **쉬운 풀이:** 기존 처녀귀신·두억시니 슬롯은 그대로 유지한 채 새 이미지 묶음 슬롯 1개와 불가사리 돌진 방향·상태 전달, 구미호 발사 반동 호출만 최소한으로 연결한다.

- **변경 지점 5곳 (순증 약 +6줄 / +440 B → 총 ~809줄 / ~39,862 B, 현재 `39,422 B` 기준 40 KiB 상한 미만 유지):**
  1. `import { EnemyRigSpriteSet } from './EnemyRigSpriteSet';` 추가.
  2. 기존 `cheonyeoIdle`·`dueokshiniBody`·`dueokshiniArm` 아래에 `@property(EnemyRigSpriteSet) rigSprites: EnemyRigSpriteSet = new EnemyRigSpriteSet();` 1개 추가.
  3. `_applyVisualBaseline()`: `rig.bind(data.id, this.spawnId, this.cheonyeoIdle, this.dueokshiniBody, this.dueokshiniArm, this.rigSprites)`로 묶음 전달.
  4. `update()` 내 `_visualRig.updateAlive`: `lockDirX: this._data.movement === 'lunge' ? this._lockDir.x : this._attackLockDir.x` 및 `lungeState: this._lungeState` 전달.
  5. `_strikeMelee()`의 `triggerSwing()`을 `triggerAction()`으로 바꾸고, `_fireProjectile()`에도 `if (this._useVisualRig) this._visualRig?.triggerAction();` 1줄 추가.
- **`F207` 충돌 방지:** `_moveLunge`, `_applyTintBlend`, `_updateTint`, `_startDeath`, `reset`, `ENEMY_TINT`는 수정하지 않는다.

---

## 4. 검증 · 리뷰 · PR 크기 재점검

### 4.1 테스트 계획

- **단위 테스트 (`qa-setup` RED 작성 — [`tests/game/enemy/EnemyRigLogic.test.ts`](../../../tests/game/enemy/EnemyRigLogic.test.ts) 확장):**
  - `rigKindForEnemy`: 7종 분류 + 잔여 5종(`eodukshini`·`jangsanbeom`·`yacha`·`imugi`·`mulgwisin`) 및 미지 ID `'none'` 검증.
  - `isTwoPartRigKind` · `rigActionDurationSec`: 2조각 3종(`dueokshini`·`dokkaebi`·`geuseundae`) 및 액션 시간(`0.54` / `0.42` / `0.22` / `0`) 계약 검증.
  - `resolveRigFacing`: `bulgasari`·`geuseundae`·`kumiho` 잠금 시 `lockDirX` 데드존(`0.02`) 적용, 비잠금(`bulgasari` `Cooldown` 및 접촉 3종 포함) 시 `toPlayerDx` 데드존(`1px`) 적용 검증.
  - `evalDueokshiniPose` (기존 테스트 갱신): 안 A 팔 하향 각도(`+24° → -128° → +62° → +24°` CW)·이동 팔 흔듦(`+24° ± 7°`)·`stepTilt ±1.0°`·피격 눌림 검증.
  - `evalDalgyalPose`: 이동 통통 뜀(`walkTilt 5.0°`)·접촉 박치기(`0.42s`)·피격 반동(`-9°`)·비유한 입력 방어 검증.
  - `evalDokkaebiPose`: `stepTilt` 교대 꺾임(`±1.5°`)·접촉 방망이 내려찍기 사이클(`1.20s`, `+26° → -118° → +68° → +26°` CW)·피격 눌림(회전 불변) 검증.
  - `evalBulgasariPose`: `Windup` 떨림·웅크림, `Lunge` 전방 신장·숙임, `Cooldown` 반동 자세, `Chase` 걸음(`±2.0°`), 피격 눌림 검증.
  - `evalKumihoPose`: 발사 반동(`0.22s`) > 예고 웅크림 > 이동(`+3.5°`) > 대기 우선순위 및 피격 반동 검증.
  - `evalGeuseundaePose`: 빠른 스윙(`0.42s` 3구간) 팔 각도(`+4° → -58° → +42° → +4°` CW)·예고·`stepTilt` 걷기(`±3.5°`)·피격 눌림(회전 불변) 검증.
- **인게임 수동 QA (`docs/qa/f206b-placeholder-f207-core-test.md` 작성):**
  - Cocos 3.8 에디터 신규 `.meta` 8개 자동 생성(PNG 7장 + `EnemyRigSpriteSet.ts`), 덮어쓴 두억시니 2장 자동 재임포트 및 기존 3슬롯 무손실 확인, `Enemy.prefab` `Rig Sprites` 7슬롯 연결 확인.
  - 6종(신규 5종 + 두억시니 안 A) 개별 실루엣·크기·얼굴 노출(도깨비·두억시니)·좌우 반전·특화 모션(달걀귀신 종종걸음·도깨비 2조각 방망이 내려찍기·불가사리 윈드업 떨림 및 돌진 기울임·구미호 예고 및 발사 반동·재차의 2조각 짧은 팔 할퀴기·두억시니 안 A 하향 팔 스윙) 확인.
  - 잔여 5종(`eodukshini`·`jangsanbeom`·`yacha`·`imugi`·`mulgwisin`) 단색 사각형 폴백 및 풀 재사용 무손실(2조각 3종 ↔ 1조각 ↔ 사각형 전환 시 팔·피벗 Y·회전·틴트 잔류 0건) 확인.

### 4.2 설계 완료 후 PR 크기 재점검 및 리뷰어 모델 레벨

`docs/temp/f206b-preview.html` 동기화(도깨비 2조각 전환 + 두억시니 안 A 동시 포함) 기준으로 변경 규모를 다시 측정했다.

| 지표 | 재측정치 (기존 대비) | 권장 기준 | 판정 |
|---|---|---|---|
| **핵심 변경 파일 수** | **14개** (기존 11개 → **+3**: 정적 PNG 9개[신규 7 + 교체 2] + 프로덕션 코드 4개 + `Enemy.prefab` 1개) | 5~8개 | **기준 초과 (재확인 필요)** — 초과 원인은 순수 정적 PNG 9장 반복이며 코드 파일은 4개뿐이다 |
| **예상 프로덕션 코드 줄 수** | **순증 약 +370줄** (기존 ~+310줄 → **+60**: `EnemyRigLogic.ts` ~+245, `EnemyRigSpriteSet.ts` ~+35, `EnemyVisualRig.ts` ~+85, `EnemyController.ts` ~+6) | 300~400줄 | **기준 이내** |
| **섞인 관심사 수** | **1개** (`F206b` `F207` 검증용 핵심 5종 + 두억시니 안 A 임시 플레이스홀더 제작 및 시각 리그 동기화) | 1개 | **기준 이내** |

- *(단위 테스트 1개, 계획 문서 1개, `backlog.md` 1개, QA 문서 1개, 에디터 생성 신규 `.meta` 8개는 핵심 변경 파일 수와 별도)*
- **기준 초과 선택지 (사용자 확인 후 확정):**
  - **안 1 — 단일 PR 예외 유지 (추천):** 코드 순증(~370줄)과 관심사(1개)가 모두 기준 이내이고 파일 수 초과(14개)의 원인이 정적 PNG 9장뿐이다. `F206b` 단일 PR로 7종을 한 번에 완결하면 에디터 `.meta` 생성·프리팹 연결·머지·`F207` 리베이스를 한 번만 치른다.
  - **안 2 — 2개 PR 분할 (`F206b1` 2조각 3종 + `F206b2` 1조각 3종):** PR당 핵심 파일을 8~9개 수준으로 낮추는 대신 에디터 `.meta`·프리팹 연결·PR 머지를 두 번 반복해 `F207` 인게임 검증 착수가 늦어진다.
- **권장 독립 코드 리뷰어 모델 레벨 (`ops-skill-routing.md` 기준):** 핵심 변경 파일 5개 이상(14개)·프로덕션 코드 250줄 이상(~370줄)·전투 컴포넌트(`EnemyController`·`EnemyVisualRig`)의 풀 재사용·2조각 Y 피벗·방향 잠금 연동이 포함되므로 `verification` 1차 코드 리뷰는 기본 Gemini **`"Gemini Neon (XHigh)"`**로 실행한다(사용자가 원하면 `gpt` 또는 다른 레벨로 변경 가능).

---

## 5. 구현 작업 체크리스트

- [ ] **T1 (`qa-setup`)** — `tests/game/enemy/EnemyRigLogic.test.ts`에 두억시니 안 A 갱신 테스트 + 신규 5종·헬퍼·방향 잠금 RED 테스트 추가 및 `docs/qa/f206b-placeholder-f207-core-test.md` 체크리스트 작성
- [ ] **T2 (`implementation` — 확인 1)** — `game/assets/art/enemy/dalgyal_idle.png` 생성 후 사용자 확인
- [ ] **T3 (`implementation` — 확인 2)** — `game/assets/art/enemy/dokkaebi_body.png` 생성 후 사용자 확인
- [ ] **T4 (`implementation` — 확인 3)** — `game/assets/art/enemy/dokkaebi_arm.png` 생성 후 사용자 확인
- [ ] **T5 (`implementation` — 확인 4)** — `game/assets/art/enemy/bulgasari_idle.png` 생성 후 사용자 확인
- [ ] **T6 (`implementation` — 확인 5)** — `game/assets/art/enemy/kumiho_idle.png` 생성 후 사용자 확인
- [ ] **T7 (`implementation` — 확인 6)** — `game/assets/art/enemy/geuseundae_body.png` 생성 후 사용자 확인
- [ ] **T8 (`implementation` — 확인 7)** — `game/assets/art/enemy/geuseundae_arm.png` 생성 후 사용자 확인
- [ ] **T9 (`implementation` — 확인 8)** — `game/assets/art/enemy/dueokshini_body.png` (안 A 교체) 생성 후 사용자 확인
- [ ] **T10 (`implementation` — 확인 9)** — `game/assets/art/enemy/dueokshini_arm.png` (안 A 교체) 생성 후 사용자 확인
- [ ] **T11 (`implementation`)** — `EnemyRigLogic.ts`·`EnemyRigSpriteSet.ts`·`EnemyVisualRig.ts`·`EnemyController.ts` 구현, `canon-skip` 기록
- [ ] **T12 (`verification`)** — `pnpm wf verify`·`check-links`·`check-docs` 및 독립 코드 리뷰(`Gemini Neon (XHigh)`) 통과
- [ ] **T13 (`user-verification`)** — Draft PR 생성, Cocos 3.8 에디터 신규 `.meta` 8개 생성·두억시니 2장 재임포트 확인·`Enemy.prefab` `Rig Sprites` 7슬롯 연결 및 인게임 검증

---

## 6. 후속 F206c 핸드오프 — MVP 플레이스홀더 공통 보정·팔 사양

> **적용 경계:** 이 절은 `F206` 임시 벡터 플레이스홀더(`F206b` → `F206c`) 제작 시 12종 전체의 화풍·체형·가독성을 일관되게 이어받기 위한 실무 핸드오프 사양이다. 최종 아트 정본([`art-direction.md`](../../design/spec/art-direction.md)·[`art-asset-spec.md`](../../design/spec/art-asset-spec.md)·[`enemy-roster-art.md`](../../planning/enemy-roster-art.md))의 명세는 바꾸지 않는다.

### 6.1 `F206c` 잔여 대상과 선행 상태

`F206b` 머지 시점에 12종 중 7종(`cheonyeo`·`dueokshini`·`dalgyal`·`dokkaebi`·`bulgasari`·`kumiho`·`geuseundae`)의 임시 플레이스홀더와 2조각 일반화 리그(`EnemyRigSpriteSet`·`EnemyVisualRig`의 X·Y 피벗 테이블)가 완료된다. 후속 `F206c`는 나머지 5종(`jangsanbeom` 자리 무두귀 `60px`/`175px/s` · `eodukshini` 자리 적색일괴 `58px`/`150px/s` · `yacha` 자리 출목축비 `61px`/`110px/s`/`melee 120° R75` · `imugi` 자리 강철 `73px`/`110px/s`/`kite 3발` · `mulgwisin` 자리 물귀신 `60px`/`70px/s`/`kite 8발`)과 발밑 마법진 임시 노드(`F115`)·디버그 판정 원 토글을 이어받는다.

### 6.2 공통 보정 · 팔 사양 4원칙

1. **사람형·거구 2등신 비율 (머리·몸통 분리):**
   - 사람형·거구 적을 그릴 때 머리와 몸통을 한 덩어리 원형으로 뭉개지 않고, **얼굴·머리 영역과 상체 몸통을 명확히 분리한 2등신 비율**로 잡는다(`F206b` 도깨비·두억시니 안 A 기준).
   - 머리와 상체가 분리되어야 어깨 관절을 얼굴 아래 높이에 배치할 수 있고, 좌우 반전과 걷기 기울임 중에도 눈·입·모자 같은 식별 포인트가 뭉개지지 않는다. 잔여 5종 중 사람형인 무두귀(`jangsanbeom` 자리)도 같은 2등신 몸통 기준에 맞춰 평평하게 끊긴 어깨선을 배치해 다른 사람형 귀신과 체격 이질감이 생기지 않게 한다.
2. **팔·무기 하향 배치로 얼굴 100% 노출:**
   - 무기를 들거나 앞팔이 별도 조각인 2조각 적은 **어깨 피벗을 얼굴·턱 아래 상체 높이**로 내리고(예: 도깨비 `y = -40`, 두억시니 `y = -42`), 무기 각도(`+48°~+54°`)와 대기 팔 각도(`+24°~+26°` CW)를 앞·아래로 낮춰 **대기·이동 내내 얼굴과 식별 포인트를 가리지 않는다.**
   - `F206a` 초기 두억시니(`y = -54`, 대기 팔 `-15°` CW)는 팔과 몽둥이가 얼굴 정면을 가로질러 혼전 가독성이 떨어졌다. 하향 배치로 전환하면 평소 얼굴 노출과 예고 들어올림(`-118°~-128°` CW) → 내려찍기(`+62°~+68°` CW)의 큰 타격 진폭을 동시에 확보할 수 있다.
3. **짧은 팔 · 몸 중앙 피벗과 2조각 캔버스·좌표 계약:**
   - 무기 없는 근접 휘두르기 적(예: 재차의)은 판정 사거리를 팔 길이로 억지 채우려 하지 않고 **마스코트 비율에 맞는 짧은 팔(논리 길이 약 `30`)과 몸 정중앙 피벗(`x = 0`)**을 쓴다. 긴 팔은 비율을 깨뜨리므로 실제 위험 범위 전달은 바닥 범위와 추후 공격 VFX에 맡긴다.
   - 2조각 부위 PNG는 회전 중심 `(0, 0)`을 `256×256` 캔버스 정중앙 `(128, 128)`에 두고, 회전·사선 배치 시 끝단이 잘리지 않도록 논리 `armBox`에 여유를 둔다(`재차의 100`, `도깨비 148`, `두억시니 180`). Cocos `PartPivot` 오프셋은 몸통과 동일한 `scaleGame`을 써서 `pivotX = shoulder.x * scaleGame`, `pivotY = -(shoulder.y - centerY) * scaleGame`으로 변환하고, 신규 슬롯은 `EnemyController` 본문이 아닌 `EnemyRigSpriteSet`에 추가해 40 KiB 상한을 지킨다. (잔여 5종 중 근접 `melee_sweep`인 출목축비 `yacha`의 2조각 회전 부위에도 같은 중앙 피벗·여유 `armBox` 계약을 적용한다.)
4. **PNG 생성 전 실제 속도(`px/s`) HTML 사전 검토:**
   - PNG를 생성하기 전에 로컬 임시 HTML 미리보기(`docs/temp/f206c-preview.html`, 커밋 제외)로 **개별 확대·2조각 분해·좌우 반전·실루엣 판독·기존 7종 나란히 비교**와 함께 **`enemies.json`의 실제 이동 속도(`px/s`) 1:1 접근 이동 트랙**을 먼저 검토한다.
   - 제자리 루프만 보고 걷기 기울기와 보폭을 정하면 실제 이동 속도(`70~280px/s`)에서 과하게 흔들리거나 발이 미끄러져 보인다. 실제로 `F206b`에서도 1:1 속도 트랙 검토를 통해 이동 기울기를 `1.0°~5.0°` 범위로 종별 보정했다. HTML에서 외형·피벗·각도·속도 체감을 확정한 뒤 구현 단계에서는 **PNG 1장 생성 → 사용자 확인 → 다음 장 생성** 게이트를 그대로 따른다.
