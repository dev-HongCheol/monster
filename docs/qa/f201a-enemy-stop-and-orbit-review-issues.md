# F201a 독립 코드 리뷰 이슈 기록

- **대상 브랜치:** `feat/f201a-enemy-stop-and-orbit`
- **리뷰어:** `Gemini Neon (XHigh)` 읽기 전용 독립 서브에이전트
- **리뷰 커밋:** `91b0a1690c1c1e65e56e2597c880f8d234591639..e4bc497b`
- **판정 (3차 최종):** `Yes` (1차 Critical 1건 · Minor 2건 수정 확인, 3차 리워크 Critical 0 · Important 0)

---

## 1. 검토 범위 및 강점

- **확인 파일:** 프로덕션 8개(`player.json`, `GameTypes.ts`, `HitboxLogic.ts`, `MovementLogic.ts`, `EnemyAttackLogic.ts`, `EnemyController.ts`, `EnemyProjectile.ts`, `Enemy.prefab`), 테스트 3개, 정본 4개, 계획·QA·백로그·과거 앵커 치환·워크플로 상태 14개 (총 29개 전수 검토).
- **`.meta` 확인:** 변경 0건(신규 에셋 없음, 무단 생성·UUID 교체 정황 없음).
- **강점:**
  - `HitboxLogic.circleIntersectsCircle`와 `MovementLogic` 외곽 정지 순수 함수 3종의 비유한·퇴화·관통 방지·미끄러짐 0 불변식 및 접촉 피해 100% 성립 구조.
  - Cocos `+Y` 위쪽 좌표계 음수 오프셋 일관성 및 본체 붉은 점멸(`TELEGRAPH_COLOR`) 경로 보존.
  - `Enemy.prefab` 23원소 → 9원소 재매핑 시 모든 `fileId`·UUID·`__id__` 보존.
  - 실데이터(`player.json` + `enemies.json` 접촉 추격 5종 × 16방향 × 240프레임) 교차 불변식 테스트와 구 앵커 9곳 유지보수.

---

## 2. 1차 리뷰 이슈 및 처리 상태

### Critical

1. **`game/assets/scripts/components/enemy/EnemyController.ts:408-427`, `678-690` — `melee_sweep` 적의 `_followPlayer` 외곽 정지 오적용 (`수정됨`)**
   - **문제:** `melee_sweep` 3종(`dueokshini`, `yacha`, `geuseundae`)의 `movement`가 `"chase"`여서 `_followPlayer`로 분기하는데, `attack.type === 'melee_sweep'`을 구분하지 않고 `stepOutsidePlayerCircle`을 호출했다. `geuseundae`(`r=26`, `melee.range=60`)가 아래쪽 반원(약 `166.6°`)에서 원점 거리 `60~68px`로 멈춰 주 공격이 영구 불발된다.
   - **조치:** `_followPlayer`에서 `this._data.attack?.type === 'melee_sweep'`이면 `MovementLogic.stepToward(myPos, targetPos, step)`으로 플레이어 중심을 향해 접근하도록 분기를 복원했다(정지는 기존 `_holdAtMeleeRange()` 담당). `EnemyMovement.test.ts`에 `geuseundae` 아래쪽(`-Y`) 접근 회귀 테스트를 추가하고 `f201a-enemy-stop-and-orbit-test.md` 수동 체크리스트에 아래쪽 접근 공격 발동 확인 항목을 보강했다.

### Important

- 위 Critical 항목 외 별도 Important 이슈 없음.

### Minor

1. **`game/assets/scripts/components/enemy/EnemyProjectile.ts:66` — 구 `"피해 박스"` 주석 잔존 (`수정됨`)**
   - `"플레이어 피해 원 반지름이 0이 되어"`로 표현을 맞췄다.
2. **`docs/design/spec/art-asset-spec.md:156` — `hurtboxOffsetY` 부호 이중 부정 표현 (`수정됨`)**
   - `"Y축으로 hurtboxOffsetY(Cocos +Y 위쪽 기준 음수, 즉 발밑 방향)만큼 옮긴 자리에 놓인다"`로 명확히 풀어 썼다.
3. **`docs/design/spec/art-direction.md:255`, `docs/design/spec/art-asset-spec.md:45` — 전환 서사·사각형 시절 문맥 잔재 (`보류`)**
   - 오작동이나 정본 모순이 없는 문체 개선 권고이므로 이번 PR에서 건드리지 않고 보류한다.
4. **`game/assets/scripts/components/enemy/EnemyController.ts:51` — 주석 내 단독 절 번호 `§6` (`보류`)**
   - 본편 단독 `§` 일괄 정리는 백로그 `F181`에서 처리하므로 보류한다.
5. **`tests/game/combat/PlayerHitbox.test.ts:62-72`, `tests/game/enemy/EnemyMovement.test.ts:496-531` — 추가 엣지 단언 권고 (`보류`)**
   - 핵심 경로는 이미 검증돼 있으며 오작동 위험이 낮으므로 보류한다.

---

## 3. 정책 · 설계 의견 (기록 전용)

1. **`docs/planning/enemy-system.md` · `docs/planning/enemy-roster-art.md` 바닥 마커 서술:** 이번 슬라이스 범위 밖 기획 정본에 바닥 마커 현행 서술이 남아 있다. `F201b` 또는 `enemy-system.md` 정비 시 함께 정리하는 편이 좋다.
2. **`stepOutsidePlayerCircle` 경계 내부 이탈 정책:** `curDist <= stopDist + STOP_BOUNDARY_EPS`이면 방향 무관 제자리 정지하므로, 후속 `F201b`는 분리 직후 `clampOutsidePlayerCircle`만 호출하는 경계를 유지해야 한다.

---

## 4. 재리뷰 (ab4221e4 — 2차)

- **리뷰어:** `inherit` 읽기 전용 독립 서브에이전트
- **증분 범위:** `335b0300..ab4221e4` (변경 파일 7개 전수 확인 + `.meta` 변경 0건)
- **확인 결과:**
  - 1차 Critical #1(`EnemyController._followPlayer`의 `melee_sweep` → `stepToward` 분기 복원, `geuseundae` 아래쪽 반원 공격 불발 해소) **해결 확인**.
  - 1차 Minor #1(`EnemyProjectile.ts:66` `"플레이어 피해 원 반지름"`), Minor #2(`art-asset-spec.md:156` 부호 이중 부정 해소) **해결 확인**.
  - `EnemyMovement.test.ts` 회귀 테스트(실데이터 `68 > 60` 및 `stepToward` 진입)와 `f201a-enemy-stop-and-orbit-test.md` 수치(`69/69`, `2296/2296`)·수동 항목 정합 확인.
  - 신규 `Critical` 0건, `Important` 0건.
- **2차 Minor (모두 보류):**
  1. `tests/game/enemy/EnemyMovement.test.ts:349-371` — 컨트롤러 조건 분기 자체 직접 실행은 미포함(Cocos `Component` 단위 테스트 비인스턴스화 관례에 따라 보류).
  2. `game/assets/scripts/components/enemy/EnemyController.ts:673` — 복원된 JSDoc 내 단독 절 번호 `§9.4`(백로그 `F181` 일괄 정리 대상으로 보류).
  3. `.claude/workflow-state.json:7` — `canon_updated` 확인 참고(`pass review` 전 `status`로 정본 선언 유지 확인).
- **참고 사실 (버그 아님):** `melee_sweep` 3종이 원점 기준 `melee.range`에서 대기하므로 `geuseundae`는 위쪽(`+Y`) 정지 시 오프셋 원과 접촉 피해가 없고 아래쪽(`-Y`) 정지 시 접촉 피해가 발생한다(오프셋 원 정합화는 `F66 ②` 추적 대상).
- **종합 판정:** `Ready to merge: Yes`

---

## 5. 재리뷰 (e4bc497b — 3차, 리워크)

- **리뷰어:** `research` 읽기 전용 독립 서브에이전트
- **증분 범위:** `3de55034..e4bc497b` (변경 파일 12개 전수 확인 + `.meta` 변경 0건, 로컬 테스트용 `maxHp: 10000`·`EnemySpawner`·`UICamera`·`spawn-table.json`은 커밋에서 분리됨)
- **확인 결과:**
  - `main.scene` `Player`(id 92, `_lpos: (0, 0, 0)`) 직계 자식 4개(`Body`·`Top`·`Staff`·`Shield`)만 `_lpos.y: 0 → 10` 정밀 분리 및 타 노드 오편집 없음.
  - `player.json`(`hurtboxRadius: 34`, `hurtboxOffsetY: 0`) 기준 `dalgyal` `68px > 66px`(`flame_ring` 사각지대 해소) 및 `geuseundae` `58px <= 60px` 교차 검증 일치.
  - `PlayerController.ts:18` 및 `PlayerLayerSync.ts`의 자식 `_lpos.y` 런타임 덮어쓰기 없음 확인.
  - `docs-references.md:86` 앵커 보존, 백로그 `F203`·`F204`·`F205` 중복 없음, 보안 기본선 통과.
  - 신규 `Critical` 0건, `Important` 0건.
- **3차 Minor (모두 보류):**
  1. `EnemyController.ts:676` 외 기존 `"오프셋 원"` 표현 잔존 — 동작 무영향, 후속 주석 정리 시 일괄 정합.
  2. `tests/game/combat/PlayerHitbox.test.ts:14` 상단 요약 `"오프셋 원형"` — 추후 수정 시 정리.
  3. `docs/development/spec/game-combat.md:13` `## 1.` 제목 `(플레이어는 발밑 쪽 오프셋)` — `docs-references.md:86` 앵커 보존을 위한 의도적 유지.
- **설계 메모:** 추후 발밑 마법진 노드 구현 시 `art-asset-spec.md` §3.6에 배치 기준점(`y = +10` vs `(0, 0)`)을 명시해 혼선을 예방한다.
- **종합 판정:** `Ready to merge: Yes`
