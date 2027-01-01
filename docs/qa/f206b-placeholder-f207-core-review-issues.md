# F206b 핵심 적 5종 임시 플레이스홀더 및 두억시니 안 A 개선 — 코드 리뷰 기록

- **대상 브랜치:** `feat/f206b-placeholder-f207-core`
- **리뷰어:** 독립 코드 리뷰 서브에이전트 (`Gemini Neon (XHigh)`)
- **검토 범위:** `976ab6e7e2ba62329fe998536d64de7aa911f804..def729fc900068a18868d409ca6e7ef1e4147425` (17개 파일, 커밋 `.meta` 변경 0건)
- **계획 문서:** [`2027-01-01-f206b-placeholder-f207-core-plan.md`](../development/sessions/2027-01-01-f206b-placeholder-f207-core-plan.md)
- **종합 판정:** **Yes (병합 가능 — Critical 0 · Important 0 · Minor 6 보류)**

---

## 1. 강점

1. **`EnemyController.ts` 최소 수정과 `F207` 충돌 격리:** 변경을 5개 지점(`39,826 B`, 40 KiB 상한 미만)으로 제한해 기존 `Enemy.prefab` 3슬롯 직렬화를 보존했고, `F207` 수정 대상 구간(`_moveLunge`, `_applyTintBlend`, `_updateTint`, `_startDeath`, `reset`, `ENEMY_TINT`)을 건드리지 않았다.
2. **비-Component `@ccclass` 분리와 순환 참조 0건:** `EnemyRigSpriteSet.ts`를 1파일 1클래스로 분리하고 `EnemyVisualRig.ts`에서는 `import type`으로만 참조해 런타임 단방향 비순환 구조를 유지했으며, 구 프리팹 역직렬화나 슬롯 누락 시에도 `extra ?? null`과 optional chaining으로 사각형 폴백된다.
3. **2조각 3종 좌표·피벗·색·풀 재사용 일반화:** 7종 크기 및 Canvas(+Y 아래)→Cocos(+Y 위) 2조각 피벗(`dueokshini (-13.5, -9.0)`, `dokkaebi (-11.92, -6.70)`, `geuseundae (0, +2.28)`)이 계획과 일치한다. `updateAlive`와 `applyColor`를 `this._partPivot.active` 기준으로 일반화해 풀 재사용 시 잔류 상태가 없고 `F207` 알파 합성 경로도 자연스럽게 수용한다.
4. **신규 5종 + 두억시니 안 A 포즈 수학 연속성과 방향 잠금:** 모든 모션 구간 경계가 C0 연속이고, `bulgasari`는 `Windup`·`Lunge`에서만 시선을 잠그고 `Cooldown` 후퇴 중에는 풀어 주는 분기가 `F207` 요구와 일치한다.
5. **`.meta` 규칙 준수:** 검토 커밋 범위의 `.meta` 변경이 0건이며 덮어쓴 `dueokshini_body.png`·`dueokshini_arm.png`의 기존 UUID(`b3eff361-...`, `f241df93-...`)가 유지된다.

---

## 2. 이슈 목록

### Critical
- 이슈 없음.

### Important
- 이슈 없음.

### Minor (보류 — 후속 정리 또는 `pr-ready` 반영)

| 번호 | 위치 | 문제 및 영향 | 처리 |
|---|---|---|---|
| M1 | `EnemyRigLogic.ts:195-216` | `evalStepTilt()`가 호출마다 임시 객체를 반환해 4종 이동 매 프레임 힙 할당이 발생하며, JSDoc이 "2조각"으로 적혀 있으나 1조각 `bulgasari`에서도 호출한다. | 보류 — 현재 동작 오류 없음. 후속 `F206c` 리깅 정리 시 스크래치 재사용(0-할당) 및 JSDoc 정정 함께 반영 |
| M2 | `EnemyRigLogic.ts:171-180, 234-236` | `ENEMY_RIG_KIND_MAP`이 일반 객체 리터럴이라 `'toString'` 같은 프로토타입 속성명이 들어오면 함수가 반환될 여지가 있다(실제 `enemies.json` ID에서는 발현하지 않음). | 보류 — 현재 크래시·오작동 없음. 후속 `F206c`에서 `hasOwnProperty` 또는 `switch`로 교체 |
| M3 | `EnemyRigLogic.ts:242-244` (`EnemyVisualRig.ts:170`) | `isTwoPartRigKind(kind)`가 프로덕션 코드(`EnemyVisualRig.bind`)에서 직접 쓰이지 않고 별도 분기로 판별해 단일 진실이 나뉜다. | 보류 — 현재 7종은 모두 일치. 후속 `F206c` 확장 시 단일 진실로 통합 |
| M4 | `EnemyRigLogic.ts:63, 374`, `EnemyVisualRig.ts:56, 59, 136`, `EnemyRigSpriteSet.ts:6`, `EnemyController.ts:105` | 프로덕션 주석에 `안 A`·`F206b` 같은 세션·슬라이스 라벨이 남아 있어 코드 단독 가독성과 `F206c` 확장 시 현행화가 아쉽다. | 보류 — 동작 무영향. 후속 `F206c`에서 역할 중심 주석으로 함께 정비 |
| M5 | `EnemyRigLogic.test.ts:404-419, 368-386` | `evalDokkaebiPose` 접촉 테스트가 5구간 중 `hold`·`cooldown`만 단언하고, 비유한 입력 방어 테스트는 `evalDalgyalPose`에만 있다. | 보류 — 구현 수식은 정상. 후속 `F206c` 테스트 확장 시 `wind`·`back` 및 신규 4종 비유한 입력 검증 보강 |
| M6 | `docs/development/backlog.md:99` | `F206` 행에 `F206b 핵심 5종+두억시니 안 A 개선 기획 중` 시점 표현이 남아 있다. | `pr-ready`에서 세션 문서 상태(`완료`)와 함께 갱신 |

---

## 3. 정책 · 설계 의견 (기록 전용)

1. **`EnemyRigLogic.ts` 800줄 경고선 초과(848줄) 및 `F206c` 분할:** 후속 `F206c`에서 나머지 5종을 같은 파일에 추가하면 1,200줄을 넘기므로, `F206c` 착수 시 공용 리깅 유틸과 종별 포즈 모듈(또는 동형 스윙 데이터 테이블)로 분할·압축하는 방향을 검토한다.
2. **빙결(`Freeze`) 중 접촉 적의 포즈 스냅 현상:** `canAnimate = false`일 때도 `_evalCurrentPose(input)`을 호출해 빙결 순간 대기 각도로 돌아갔다가 해빙 시 튀는 기존(`F206a`) 설계가 유지되고 있다. 이번 PR은 `F207` 충돌 방지를 위해 건드리지 않았으며, 추후 CC 연출 개선 시 직전 포즈 캐시 유지 여부를 별도 판단한다.

---

## 4. 작업 트리 참고 메모

- 워크스페이스에 Cocos 에디터가 자동 생성한 미추적 `.meta` 파일이 이미 존재할 수 있다(`dalgyal_idle.png.meta`, `dokkaebi_body.png.meta`, `dokkaebi_arm.png.meta`, `EnemyRigSpriteSet.ts.meta` 등). `PR승인` 이전에는 스테이징·커밋하지 않고, `user-verification`에서 나머지 `.meta` 및 `Enemy.prefab` 연결 확인을 마친 뒤 `PR승인` 이후 `approve-pr` 직전에 커밋·푸시한다.
