# F174b 독립 코드 리뷰 결과

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `model_reasoning_effort=high`, 읽기 전용)
- **리뷰 범위:** `c794715e11cda4fcb5044704c9d891be760f0c6e..e1abc70def8ba577798f93faeb1c32134bfba3b4`
- **계획 문서:** [`2026-12-23-f174b-rename-xp-item-prefab-plan.md`](../development/sessions/2026-12-23-f174b-rename-xp-item-prefab-plan.md)
- **종합 판정:** `병합 가능 여부 (Ready to merge): Yes`

---

## 1. 검토 범위 및 `.meta` 확인

- 변경 파일 13개 전체 (610줄 추가 · 37줄 삭제)
- `pnpm-lock.yaml` 및 생성 바이너리·이미지·모델 에셋 변경 없음
- `.meta` 확인 결과:
  - `XPItemController.ts.meta` → `SpCrystalController.ts.meta` (`8784f461-f208-43d7-ae7c-35761d17d112`, 보존)
  - `XPItem.prefab.meta` → `SpCrystal.prefab.meta` (`cd4dfe64-c868-4db0-a325-b717cd0fecb1`, 보존)
  - 양쪽 커밋의 `game/assets` 아래 `.meta` 136개 대조 결과 UUID 중복 0건, 신규 `.meta` 조기 커밋 및 직접 수정 정황 없음
  - `SpCrystal.prefab.meta`의 `syncNodeName: "XPItem"` 유지는 계획 문서 §2-2에 명시된 에디터 검증 대상이므로 결함에서 제외

---

## 2. 강점

- **런타임 동작 보존:** `SpCrystalController.ts:79-143`, `SpDropManager.ts:116-148,190-204`, `EnemyController.ts:398-408`에서 초기화·흡수·병합·드롭 경로가 새 명칭으로 일관되게 전환됐으며, 기존 코드에 계획된 개명만 적용한 결과와 TypeScript 변환 결과가 모두 일치한다.
- **직렬화 연결 보존:** `SpCrystal.prefab:139-152`, `Enemy.prefab:492-495`, `main.scene:5267-5313`의 컴포넌트 UUID, 프리팹 UUID, 루트 `fileId`와 오버라이드 대상 `localID`가 일치하고 기존 수치와 참조도 유지됐다.
- **회귀 검사 범위:** `F174bRenameXpItemPrefab.test.ts:181-280`에서 실제 에셋 JSON과 전체 스크립트 AST를 검사하며, 주석과 일반 문자열을 구분해 구 심볼 재유입을 검출한다.
- **정본·QA 동기화:** `code-conventions.md:234` 예시가 실제 클래스명과 일치하고, QA 문서에서 자동 검사와 에디터 수동 검증 범위를 분리했다.

---

## 3. 이슈

### Critical

이슈 없음. 런타임 기능 손상, 에셋 참조 손상, 보안 결함을 발견하지 못했다.

### Important

이슈 없음. 승인 계획의 핵심 구현 누락이나 현재 동작을 깨뜨리는 변경을 발견하지 못했다.

### Minor (보류 기록)

#### M1. `@property` 선언 검사 테스트가 데코레이터 누락을 검출하지 못한다

- **위치:** `tests/game/shared/F174bRenameXpItemPrefab.test.ts:165-173,282-295`
- **내용:** `inspectClass()`가 프로퍼티와 메서드의 이름만 수집해 `@property` 및 `@property(Prefab)` 데코레이터 존재 여부를 확인하지 않는다.
- **처리:** **보류** — 현재 구현에는 두 데코레이터가 정상적으로 존재하며, 프리팹 역직렬화 연결과 에디터 인스펙터 확인이 다음 단계(`user-verification`)에 포함돼 있다. 일회성 AST 가드 테스트 정리를 다루는 후속 백로그(`F180`) 취지에 맞춰 이번 PR에서는 테스트를 추가로 확장하지 않는다.

#### M2. 씬 표시명 검사에서 오버라이드 대상 노드를 확인하지 않는다

- **위치:** `tests/game/shared/F174bRenameXpItemPrefab.test.ts:250-263`
- **내용:** 프리팹 인스턴스에서 첫 번째 `_name` 오버라이드를 찾아 값만 비교하며 `targetInfo.localID`가 프리팹 루트의 `fileId`와 일치하는지는 확인하지 않는다.
- **처리:** **보류** — 현재 씬(`main.scene:5307-5313`)의 대상 `localID`는 `SpCrystal.prefab` 루트 `fileId`(`8b9dj2f+hF3YvM/P2iW+Jk`)와 정확히 일치한다. `F180` 취지에 맞춰 이번 PR에서는 테스트 단언을 추가로 늘리지 않고 보류한다.

---

## 4. 미검증 항목 · 잔여 위험 · 롤백 방법

- **미검증 항목:** Cocos Creator 에디터에서의 `Missing Script`·`Missing Prefab` 경고 0건 확인, `Enemy.prefab`의 `spCrystalPrefab` 슬롯 자동 연결 확인, `SpCrystal.prefab` 저장 시 `syncNodeName` 갱신 확인, 인게임 SP 결정 드롭·자석 비행·흡수·80개 상한 병합·HUD 누적 SP 가산 확인은 `user-verification` 단계에서 사용자가 직접 수행한다.
- **잔여 위험:** `SpCrystal.prefab.meta`의 `userData.syncNodeName`이 아직 `"XPItem"`이므로, 에디터에서 프리팹을 열어 저장할 때 `.meta` 변경이 발생할 수 있다. 변경이 발생하면 `PR승인` 이후 커밋한다.
- **롤백 방법:** 머지 전에는 브랜치를 폐기하거나 커밋 `e1abc70`을 되돌리면 되고, 머지 후에는 해당 스쿼시 커밋을 `git revert`해 스크립트·프리팹·씬·정본 변경을 일괄 복구한다.
