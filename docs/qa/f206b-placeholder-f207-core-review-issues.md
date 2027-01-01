# F206b 핵심 적 5종 임시 플레이스홀더 및 두억시니 안 A 개선 — 코드 리뷰 기록

- **대상 브랜치:** `feat/f206b-placeholder-f207-core`
- **리뷰어:** 독립 코드 리뷰 서브에이전트 (1차 `Gemini Neon (XHigh)` · 2차 재리뷰 `inherit`)
- **검토 범위:** `976ab6e7e2ba62329fe998536d64de7aa911f804..893931439691941da5ce61d663179b45f9577572` (리워크 증분 `3a0ff1ac..89393143` 7개 파일, 커밋 `.meta` 변경 0건)
- **계획 문서:** [`2027-01-01-f206b-placeholder-f207-core-plan.md`](../development/sessions/2027-01-01-f206b-placeholder-f207-core-plan.md)
- **종합 판정:** **Yes (병합 가능 — Critical 0 · Important 0 · 1차 M4 수정됨 / M1·M2·M3·M5 `F301` 이관 / M6 `pr-ready` 예정 · 2차 Minor 2건 문서 반영 완료)**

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
| M4 | `EnemyRigLogic.ts:63, 374`, `EnemyVisualRig.ts:56, 59, 136`, `EnemyRigSpriteSet.ts:6`, `EnemyController.ts:105` | 프로덕션 주석에 `안 A`·`F206b` 같은 세션·슬라이스 라벨이 남아 있어 코드 단독 가독성과 `F206c` 확장 시 현행화가 아쉽다. | **수정됨 (`89393143`)** — 프로덕션 9곳 및 테스트 설명 4곳의 `안 A`·`F206b`·`핵심 적`·`신규 5종` 라벨을 역할 중심으로 정리했다(기존 `파일럿`·단독 `§` 주석은 보존). |
| M5 | `EnemyRigLogic.test.ts:404-419, 368-386` | `evalDokkaebiPose` 접촉 테스트가 5구간 중 `hold`·`cooldown`만 단언하고, 비유한 입력 방어 테스트는 `evalDalgyalPose`에만 있다. | 보류 — 구현 수식은 정상. 후속 `F206c` 테스트 확장 시 `wind`·`back` 및 신규 4종 비유한 입력 검증 보강 |
| M6 | `docs/development/backlog.md:99` | `F206` 행에 `F206b 핵심 5종+두억시니 안 A 개선 기획 중` 시점 표현이 남아 있다. | `pr-ready`에서 세션 문서 상태(`완료`)와 함께 갱신 |

---

## 3. 정책 · 설계 의견 (기록 전용)

1. **`EnemyRigLogic.ts` 800줄 경고선 초과(848줄) 및 `F206c` 분할:** 후속 `F206c`에서 나머지 5종을 같은 파일에 추가하면 1,200줄을 넘기므로, `F206c` 착수 시 공용 리깅 유틸과 종별 포즈 모듈(또는 동형 스윙 데이터 테이블)로 분할·압축하는 방향을 검토한다.
2. **빙결(`Freeze`) 중 접촉 적의 포즈 스냅 현상:** `canAnimate = false`일 때도 `_evalCurrentPose(input)`을 호출해 빙결 순간 대기 각도로 돌아갔다가 해빙 시 튀는 기존(`F206a`) 설계가 유지되고 있다. 이번 PR은 `F207` 충돌 방지를 위해 건드리지 않았으며, 추후 CC 연출 개선 시 직전 포즈 캐시 유지 여부를 별도 판단한다.

---

## 4. 작업 트리 참고 메모

- 워크스페이스에 Cocos 에디터가 자동 생성한 미추적 `.meta` 파일이 이미 존재할 수 있다(`dalgyal_idle.png.meta`, `dokkaebi_body.png.meta`, `dokkaebi_arm.png.meta`, `EnemyRigSpriteSet.ts.meta` 등). `PR승인` 이전에는 스테이징·커밋하지 않고, `user-verification`에서 나머지 `.meta` 및 `Enemy.prefab` 연결 확인을 마친 뒤 `PR승인` 이후 `approve-pr` 직전에 커밋·푸시한다.

---

## 5. 재리뷰 (2차 — `89393143`, 2027-01-02)

- **리뷰어:** 독립 코드 리뷰 서브에이전트 (`inherit`, 읽기 전용)
- **검토 범위:** 리워크 증분 `3a0ff1ac34275af698130933229c8227443ea567..893931439691941da5ce61d663179b45f9577572` (7개 파일, `+20 / -18`)
- **검토 결과 요약:**
  - 프로덕션 9곳(`EnemyRigLogic.ts:2,63,374`, `EnemyRigSpriteSet.ts:6`, `EnemyVisualRig.ts:56,59,76,136`, `EnemyController.ts:105`)과 테스트 4곳(`EnemyRigLogic.test.ts:233,234,279,300`)에서 세션·슬라이스 라벨(`안 A`, `F206b`, `핵심 적`, `신규 5종`) 잔여 0건을 확인했고, 기존 `파일럿`·단독 `§` 주석 및 금지 구간(`_moveLunge`·`_applyTintBlend`·`_updateTint`·`_startDeath`·`reset`·`ENEMY_TINT`) 무수정을 확인했다.
  - `EnemyController.ts` 크기는 `39,829 B`(40 KiB 상한 미만)를 유지했고, 증분 커밋에 `.meta`·`spawn-table.json`·`player.json`·`Enemy.prefab`이 섞이지 않았다.
  - [f206b-placeholder-f207-core-test.md](f206b-placeholder-f207-core-test.md)의 자동 검증 통과 근거(`biome 867ms`, `typecheck full 3,793ms`, `vitest 82개 파일 2,385/2,385`, `EnemyRigLogic.test.ts 69/69`, `check-links 524개`, `check-docs`)가 실행 결과와 일치한다.
  - `F301`의 보류 Minor(`M1`·`M2`·`M3`·`M5`)가 §2와 정확히 대응하며(`M4`는 수정됨, `M6`은 `pr-ready` 처리 유지), `F302`의 `design-roadmap.md` §1(`1280×720`, `fitHeight`)·`enemies.json`·`KITE_DEADZONE_BAND`(40) 수치가 코드·데이터와 모두 일치한다.
  - (환경 한계 기록) 리뷰 서브에이전트 샌드박스에서는 worktree `.git/worktrees/...` 경로 제한으로 `git diff --name-status`를 직접 재실행하지 못해 전체 범위(`976ab6e7..89393143`)의 `.meta` 0건 여부는 메인 세션의 실행 출력에 근거했다.

### 이슈

- **Critical:** 이슈 없음.
- **Important:** 이슈 없음.
- **Minor:**

| 번호 | 위치 | 문제 및 영향 | 처리 |
|---|---|---|---|
| R2-M1 | `docs/development/backlog-implement.md:76` (`F301`) | PowerShell 5.1 `Get-Content` 기본 인코딩(CP949) 오계산으로 `EnemyRigLogic.ts` 줄 수가 `844줄`로 적혔으며 UTF-8 실제 줄 수(`848줄`, §3 기록값)와 4줄 어긋났다. | **수정됨** — 명백한 1줄 수치 오타로 `848줄`로 정정했다. |
| R2-M2 | `docs/development/backlog-implement.md:77` (`F302`) | `F302` 출처 링크가 본 문서를 가리키나 본 문서에 `F302` 발견 근거가 없었다. | **수정됨** — 아래 「사용자 검증 중 발견 사항 (`F302` 근거)」에 기록해 링크 추적성을 맞췄다. |

### 사용자 검증 중 발견 사항 (`F302` 근거)

- 디자인 해상도가 1280×720 `fitHeight`([`design-roadmap.md`](../planning/design-roadmap.md#1-바꾸지-않는-것--상위-제약) §1·§3.2 L1-2)라서 창 비율과 무관하게 세로 논리 높이가 항상 `±360px`로 고정된다.
- 현재 `enemies.json`과 `KITE_DEADZONE_BAND`(`40`) 기준으로 `kumiho`(`preferredRange` `320`, 정지 `280~360px`, 높이 약 `59px`)는 상·하단에서 잘릴 수 있고, `imugi`(`preferredRange` `340`, 정지 `300~380px`, 높이 약 `73px`)는 화면 밖으로 이탈할 수 있다(`mulgwisin`은 `260`, 정지 `220~300px`로 유지).
- 후속 조치는 `F302`로 백로그에 등록했으며 이번 PR 범위에서는 수정하지 않는다.

### 정책 · 설계 의견 (기록 전용)

- `F302`(동작 버그)가 `backlog-implement.md`의 `### F-3. 정리 · 리팩터 (동작 무영향)` 표에 추가되었다(같은 표에 기존 `F17`도 있어 당장 이동하지는 않되 추후 백로그 정리 시 절 구성을 점검한다).

### 종합 판정

- **병합 가능 여부 (Ready to merge): Yes** — 리워크 변경이 주석·테스트 문구 13곳의 역할 중심 정리와 백로그·검증 근거 갱신으로 한정돼 동작 회귀 및 `F207` 충돌 위험이 없으며, 재리뷰 Minor 2건도 즉시 문서에 반영했다.
