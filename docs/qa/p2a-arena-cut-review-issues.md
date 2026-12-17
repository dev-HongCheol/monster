# p2a-arena-cut — 코드 리뷰 이슈 기록

- **브랜치:** `feat/p2a-arena-cut`
- **리뷰어:** 1~3차 GPT (`codex exec`, `gpt-6.2-astra`) → 4차 Gemini 독립 서브에이전트 (자동 폴백: 4차 재리뷰 중 `codex exec` 사용량 한도 도달, exit code 1)
- **검토 기준(BASE):** `75537003d478951f3a3da577a464750f212b1ca0`
- **최신 리뷰 커밋(HEAD):** `e7cd3676580f4962ca08319f6ccff4a91541d128`

---

## 1차 리뷰 (`7553700..f941c64`, 2026-12-18)

### 검토 범위 및 `.meta` 확인

- 변경 파일 40개(게임 코드·데이터 22개, 테스트 9개, 문서 9개) 검토.
- `.meta` 변경 0건, 잠금 파일 및 생성 바이너리 변경 없음. 삭제 대상 11개 `.meta`와 `main.scene` 노드 3곳 정리는 계획대로 사용자 검증 단계에 남겨져 있음을 확인.

### 강점

- F150 발생 경로 두 곳(`PlayerLayerLogic.ts:196`·`FireSchedulerLogic.ts:29`)을 `Array.from`으로 교체했고, `FireSchedulerLogic` 테스트가 로드아웃 제거 후 재추가 시 즉시 발사 가능 상태까지 검증한다.
- `SpawnGeometry.test.ts`가 4변 위 배치와 둘레 길이 비례 분포를 고정 표본 2,400개로 검증해 가로·세로 축 스왑 회귀를 결정적으로 잡는다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

1. **[수정됨] `game/assets/scripts/components/Projectile.ts:83` · `game/assets/scripts/components/EnemyProjectile.ts:75` — 비행 중 창 리사이즈 시 화면 안 발사체 조기 회수**
   - **문제:** 두 발사체가 `init()`에서만 화면 밖 한계를 저장하므로, 비행 중 창을 넓혀 뷰 반폭이 360에서 640으로 커지면 `x=561`의 화면 안 발사체가 발사 시점 한계(560)에 걸려 조기 반환된다.
   - **조치:** 순수 경계 판정 함수 `SpawnGeometry.isOutsideViewBounds`와 `CameraController.isOutOfBounds`를 추가하고, `Projectile`·`EnemyProjectile`이 매 프레임 최신 카메라 뷰 크기를 할당 없이 조회하도록 변경했다. `P2aArenaCut.test.ts`에 `360→640` 리사이즈 및 폴백 회귀 테스트를 추가했다.
2. **[수정됨] `tests/logic/P2aArenaCut.test.ts:46` — F150 정적 검사의 줄바꿈 메서드 호출·제네릭 생성자 검출 누락**
   - **문제:** 정규식 기반 정적 검사가 여러 줄에 걸친 `.keys()` 호출과 `[...new Set<string>()]` 제네릭 생성자 펼치기를 놓쳤다.
   - **조치:** `typescript` AST(`ts.createSourceFile`)로 `SpreadElement`의 피연산자를 검사하도록 교체하고, 줄바꿈 `.keys()`·`new Set<string>()`·`new Map<string, number>()`·함수 인자 `fn(...m.values())` 회귀 테스트를 추가했다.
3. **[수정됨] `docs/qa/p2a-arena-cut-test.md:72` — F150 수동 QA가 브라우저 프리뷰 단독 확인으로 완료 가능한 문구**
   - **문제:** 원래 F150은 Cocos 웹 빌드 트랜스파일에서만 재현되는데 체크리스트가 웹 빌드 또는 브라우저 프리뷰 중 하나를 허용했다.
   - **조치:** 대상 커밋으로 생성한 웹 빌드(`Build` 산출물) 일반 게임 화면에서의 콘솔 오류 0건 및 4개 층 표시 확인을 필수 완료 조건으로 좁히고, 프리뷰 단독 확인 불가를 명시했다.
4. **[수정됨] `docs/design/spec/art-asset-spec.md:126` · `docs/design/spec/art-direction.md:218` — 개발 정본과 아트 정본 간 `collisionRadius`·발치 오프셋 불일치**
   - **문제:** 개발 정본(`game-combat.md`)은 `collisionRadius`를 궤도 마법 링 바닥값으로 갱신하고 발치 이동 충돌 오프셋을 제거했으나, 아트 정본 두 곳이 여전히 이동·장애물·아레나 경계 용도와 발치 오프셋 계산을 안내했다.
   - **조치:** 두 아트 정본에서 시각 정렬 기준만 남기고, `collisionRadius` 등 런타임 판정 용도는 `game-combat.md` §2~§3을 가리키도록 동기화했으며, 삭제된 발치 이동 충돌 오프셋 행을 제거했다.

#### Minor

1. **[수정됨] `docs/development/backlog-implement-archive.md:15` · `docs/development/next-up.md` — 사용자 검증 전 백로그 완료 및 아카이브 이동 선행**
   - **문제:** `user-verification.md` 절차상 완료 상태 변경과 아카이브 이동은 사용자 검증 뒤 `pr-ready` 단계에서 수행해야 한다.
   - **조치:** `backlog-implement.md`의 `F150`, `next-up.md`의 `P-2a`를 원래 열린 상태로 되돌리고 `backlog-implement-archive.md`의 선행 완료 항목을 제거해 `pr-ready` 단계에서 이관하도록 정리했다.
2. **[수정됨] `game/assets/scripts/logic/SpawnGeometry.ts:142` — `offViewSpawnPoint` JSDoc의 ‘무할당’ 문구 부정확**
   - **문제:** `normPoint()`와 반환 분기가 좌표 객체를 생성하므로 ‘무할당’ 설명이 구현과 다르다.
   - **조치:** ‘선분 배열을 만들지 않고 O(1)에 계산한다’로 정확하게 정정했다.

### 종합 판정 (1차)

- **병합 가능 여부:** `With fixes` → 위 Important 4건·Minor 2건 모두 수정 후 재검증 및 2차 독립 재리뷰 진행.

---

## 2차 재리뷰 (`7553700..e2487fc`, 2026-12-18)

### 검토 범위

- 1차 리뷰 지적 6건 반영분(`f941c64..e2487fc`) 포함 전체 diff 검토. Critical 이슈 없음, `.meta` 변경 0건, 1차 Minor 2건 및 F150·웹 빌드 QA 조건 해소 확인.

### 이슈

#### Critical

- 이슈 없음.

#### Important

1. **[수정됨] `game/assets/scripts/components/CameraController.ts:29, 51` — 발사체마다 매 프레임 `view.getVisibleSize()`의 `new Size()` 할당**
   - **문제:** `CameraController.isOutOfBounds()`가 `cam.viewHalfW`를 통해 호출하는 Cocos 3.8.8의 `view.getVisibleSize()`가 매번 `new Size(...)`를 할당하므로 활성 탄 100개 × 60fps에서 초당 6,000개 객체가 생성된다.
   - **조치:** `CameraController`에 `_aspect` 숫자 캐시를 두고 `onLoad`/`onDestroy`에서 `view`(`canvas-resize`·`design-resolution-changed`) 및 `screen`(`window-resize`·`orientation-change`·`fullscreen-change`) 이벤트로만 갱신하도록 수정해 정상 런타임의 매 프레임·매 발사체 할당을 0으로 제거했다.
2. **[수정됨] `tests/logic/P2aArenaCut.test.ts:274` — 리사이즈 회귀 테스트가 발사체 컴포넌트의 캐시 부활을 잡지 못함**
   - **문제:** 순수 함수 `isOutsideViewBounds`만 직접 호출해 `Projectile`·`EnemyProjectile`이 다시 `init()` 시점 경계를 캐시해도 통과했다.
   - **조치:** `code-conventions.md`의 `cc` 모의 객체 금지 규약을 지키면서 `Projectile.ts`·`EnemyProjectile.ts` 양쪽 모두 `_outOfBounds*` 캐시 필드가 없고 `_checkOutOfBounds()`가 `CameraController.isOutOfBounds`를 직접 호출함을 검증하는 AST 구조 계약 테스트를 추가했다.
3. **[수정됨] `docs/design/spec/art-asset-spec.md:155, 631` — 아트 정본의 잔존 발치 이동 원 설명과 `F64` 행**
   - **문제:** §3.1에서 발치 오프셋 행을 삭제했지만 §3.3과 미결 목록의 `F64` 행에 이동 원·물 구역 발치 기준 문구가 남아 있었다.
   - **조치:** §3.3은 층 겹침과 발밑 마법진의 시각적 발밑 점 설명만 남기고, 미결 목록의 `F64` 행을 제거했다.

#### Minor

1. **[수정됨] `tests/logic/P2aArenaCut.test.ts:73` — F150 정적 가드가 `Object.keys/values/entries` 배열 펼치기를 오탐**
   - **문제:** 표준 배열을 반환하는 `Object.keys/values/entries` 펼치기까지 위반으로 보고했다.
   - **조치:** 수신자가 `Object` 식별자인 호출을 허용하도록 분기를 추가하고 `Object.keys`·`Object.values`·`Object.entries` 허용 회귀 테스트를 추가했다.

### 종합 판정 (2차)

- **병합 가능 여부:** `With fixes` → 위 Important 3건·Minor 1건 모두 수정 후 재검증 진행.

---

## 3차 재리뷰 (`7553700..6b88890`, 2026-12-18)

### 검토 범위

- 2차 리뷰 지적 4건 반영분(`e2487fc..6b88890`) 포함 전체 diff 검토. 카메라 종횡비 캐시 무할당, F150 `Object.keys/values/entries` 허용, `art-asset-spec.md` §3.3·`F64` 정리 해소 확인.

### 이슈

#### Critical

1. **[수정됨] `game/assets/scripts/components/EnemyProjectile.ts:124` — 세로 창에서 경계 바깥 진입 적 탄의 첫 프레임 조기 회수**
   - **문제:** 세로 창(`360×800`, `viewHalfW=162`, 회수 한계 `362`)에서 이무기(`x=378`)가 중앙 플레이어를 향해 발사한 탄이 첫 프레임(`x=372.67`)에 절대값 기준 `|x| > 362`로 즉시 회수되어 영구히 도달하지 못한다.
   - **조치:** `SpawnGeometry.isOutsideViewBounds`와 `CameraController.isOutOfBounds`가 진행 방향(`dirX`·`dirY`)을 함께 받아, 경계 바깥에서 뷰 안쪽을 향해 진입하는 탄은 유지하고 바깥으로 멀어지거나 정지한 탄만 회수하도록 보완했다. `P2aArenaCut.test.ts`에 세로 창(`viewHalfW=162`) 진입 탄 유지·반대편 이탈 회수·정지/바깥 회수 회귀 테스트를 추가했다.

#### Important

1. **[수정됨] `tests/logic/P2aArenaCut.test.ts:326` — AST 회귀 테스트가 `update()` → `_checkOutOfBounds()` 호출 사슬을 검증하지 않음**
   - **문제:** `_checkOutOfBounds()` 본문과 캐시 필드 부재만 확인해 `update()`에서 `_checkOutOfBounds()` 호출이 빠져도 통과했다.
   - **조치:** 두 발사체 컴포넌트 모두 `update()` 메서드 안에서 `this._checkOutOfBounds()`를 호출하는지까지 AST로 함께 단언하도록 보강했다.
2. **[수정됨] `docs/design/spec/art-direction.md:227, 270` — 아트 디렉션 정본 §7·부록 A의 삭제된 건물 충돌·한강 감속 제작 지침 잔존**
   - **문제:** §7과 부록 A가 맵 데이터·물 구역·건물 충돌(≤300px)·한강 감속을 현재 제작 기준으로 안내했다.
   - **조치:** 서울·한강 배경 가독성 방향은 유지하고, 삭제된 충돌·감속 제작 지침과 부록 A 건물 충돌 항목을 중앙 고정 전투 규칙(`game-combat.md` §2)에 맞춰 갱신했다.

#### Minor

- 이슈 없음.

### 종합 판정 (3차)

- **병합 가능 여부:** `With fixes` → 위 Critical 1건·Important 2건 모두 수정 후 재검증 진행.

---

## 4차 재리뷰 (`7553700..e7cd367`, 2026-12-18 — Gemini 자동 폴백)

### 폴백 사유 및 검토 범위

- **자동 폴백 사유:** 4차 재리뷰 중 `codex exec`가 사용량 한도 도달(`You’ve hit your usage limit`, exit code 1)로 종료되어 `ops-skill-routing.md` 규칙에 따라 `pnpm wf set-reviewer gemini --fallback`으로 기록하고 새 컨텍스트의 읽기 전용 Gemini 독립 서브에이전트로 검토를 이어갔다.
- **검토 범위:** `75537003d478951f3a3da577a464750f212b1ca0..e7cd3676580f4962ca08319f6ccff4a91541d128` 전체 40개 파일 및 3차 수정분(`6b88890..e7cd367`) 8개 파일, 호출부 및 정본 4종. `.meta` 변경 0건, 보안 기본선·Cocos 규약 이상 없음 확인.

### 강점

- `SpawnGeometry.isOutsideViewBounds`와 `CameraController.isOutOfBounds`가 진행 방향(`dirX`·`dirY`)으로 진입 탄을 보호하면서도 비영(non-zero) 방향 직선 발사체의 유한 시간 회수(영구 누수 0건)와 리사이즈 이벤트 기반 무할당 종횡비 캐시를 동시에 만족한다.
- `P2aArenaCut.test.ts`가 두 발사체의 `_outOfBounds*` 캐시 부재와 `update() → _checkOutOfBounds() → CameraController.isOutOfBounds()` 호출 사슬, 세로 창(`viewHalfW=162`) 진입·이탈 경계, F150 AST 정적 가드(`Object.keys/values/entries` 허용 포함)를 모두 고정했다.
- 개발 정본 2종(`game-combat.md`·`code-conventions.md`)과 아트 정본 2종(`art-asset-spec.md`·`art-direction.md`)이 중앙 고정 전투 규칙과 일치한다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

- 이슈 없음.

#### Minor (기록 — 병합 차단 사유 아님)

1. **`docs/design/spec/art-direction.md:258` · `docs/design/spec/art-asset-spec.md:321` — 수정한 아트 정본 내 구 용어 소량 잔존**
   - `art-direction.md:258`(§9 5번)의 `서울 아레나`·`F41` 표현과 `art-asset-spec.md:321`(§6.4)의 `발치 판정의 기준` 표현이 남아 있다. 실제 규칙과 코드 계약은 §7·부록 A·`game-combat.md`에 정리되어 있어 오구현 위험은 낮으며 후속 문서 정리에서 함께 다듬을 수 있다.
2. **`game/assets/scripts/logic/SpawnGeometry.ts:205-218` — `isOutsideViewBounds`의 `margin`·`defaultHalf` 비유한 방어 미비**
   - 프로덕션 호출부(`Projectile`·`EnemyProjectile`)가 모두 고정 양수 상수(`200`, `800`)를 넘겨 런타임 영향은 없으나, 순수 함수 방어 일관성 차원에서 추후 `Number.isFinite` 정규화 추가를 검토할 수 있다.

### 종합 판정 (4차)

- **병합 가능 여부 (Ready to merge): Yes**
- 1~3차 리뷰의 모든 Critical·Important 지적이 해소되었고 `.meta` 변경 0건·전체 테스트 2043/2043 통과를 확인했다. `user-verification` 단계에서 계획된 `main.scene` 노드 3곳 삭제·고아 `.meta` 11건 정리 및 웹 빌드 F150 수동 확인을 진행하면 된다.
