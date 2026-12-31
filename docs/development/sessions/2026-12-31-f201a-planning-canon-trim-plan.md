# F201a 기획 정본 3종 내부 구현 디테일 축소 계획

- **작성일:** 2026-12-31
- **브랜치:** `feat/f201a-planning-canon-trim`
- **상태:** 계획 수립 완료 (승인 대기)
- **정본:** [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) · [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md) · [`enemy-system.md`](../../planning/enemy-system.md) — 다중 파일 기획 정본 3종의 구현 완료 타입 전문·JSON 원문·내부 메서드명·구 경로 평문을 계약·불변식과 코드 경로 링크 포인터 중심으로 축소한다
- **관련 백로그:** [`backlog-docs.md`](../backlog-docs.md) `F201` (1차 분할 슬라이스 `F201a` 진행중, 2차 후속 `F201b`는 [`next-up.md`](../next-up.md) `§0` 대기)

---

## 1. 문제 정의, 성공 기준과 범위 경계

### 1.1 왜 고치나

다중 소스 파일과 JSON에 걸쳐 있는 기획 정본 3종에 이미 코드로 구현된 TypeScript 타입 정의 전문, 실제 JSON 원문 발췌, private 메서드명, 내부 함수명과 로컬 변수식, 심지어 삭제되거나 이사한 파일 경로의 평문 언급이 섞여 있다. 마크다운 링크가 아닌 평문 식별자와 복사된 코드 블록은 링크 검사기(`pnpm wf check-links`)나 문서 회귀 테스트가 검사하지 못하므로, 리팩토링이 쌓일수록 정본이 조용히 낡아 실제 코드와 어긋난다.

실제 사전 대조에서도 이미 네 가지 불일치가 확인되었다.

1. [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) §2.3은 보너스 합산 함수를 `computeEquipRelicBonuses`로, §4.2는 라운드 정산 주체를 `SaveManager.commitRound`로 적고 있으나 실제 구현은 [`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)의 `sumActiveItemBonuses`와 [`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts)의 `commitRound`다.
2. [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) §4.1과 §5.1에는 이미 [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)에 구현된 `SaveDataV1`·`GearSlot`·`ItemInstance`·`IItemEffect` 등의 인터페이스 전문(총 65줄 이상)이 복사되어 있다.
3. [`enemy-system.md`](../../planning/enemy-system.md) §3.2는 피벗 장애물 철거로 이미 삭제된 `ObstacleLogic.steerAroundObstacles`·`ObstacleLogic.resolveCircleMove`를 현재 구현으로 적고 있다.
4. [`enemy-system.md`](../../planning/enemy-system.md) 본문과 §11에 private 메서드명(`EnemyController._checkContactDamage`·`EnemyController._tickEnemyAttack`), `F172a` 폴더 분리 이전의 구 경로 평문(`logic/FireGeometry.ts`·`logic/EnemyAttackLogic.ts`), 실제 JSON 원문 3블록이 남아 있다.

### 1.2 성공 기준

1. 기획 정본 3종에서 구현 완료된 TypeScript 타입 정의 전문(2블록), 실제 JSON 원문 발췌(3블록), private 메서드명, 삭제된 모듈 참조, 어긋난 함수명·구 경로 평문이 모두 제거되고 실제 파일 상대 링크 포인터로 대체된다.
2. `F186c`·`F186d`·`F187`·`F188`·`F189`·`F190`·`F191`의 구현 기준선인 모든 기획 수치, SP 경제 공식, 원자성 10대 불변식과 신뢰 경계 한도, 이무기 보스전 사양, 12종 적 로스터, 기각된 대안은 단 하나도 유실되지 않는다.
3. 외부 문서와 코드가 참조하는 인바운드 앵커 18개와 절 번호가 모두 유지되며, `pnpm wf check-links`, `DocLinks.test.ts`, `CanonDoc.test.ts`, `DocsReferences.test.ts`, `CommentPlanGuard.test.ts`, `EolPolicy.test.ts`가 전부 통과한다.
4. 2차 슬라이스 `F201b`(`roadmap.md`·`ops-build.md`·`art-asset-spec.md`)를 다음 세션에서 바로 이어받을 수 있도록 이 문서의 §6 핸드오프 절과 [`next-up.md`](../next-up.md) `§0`, [`backlog-docs.md`](../backlog-docs.md)가 일관되게 동기화된다.

### 1.3 범위 밖 (비목표)

- `F201b` 대상 2순위 정본 3종([`roadmap.md`](../../planning/roadmap.md)·[`ops-build.md`](../spec/ops-build.md)·[`art-asset-spec.md`](../../design/spec/art-asset-spec.md)) 편집
- `F201`에서 처음부터 제외된 단일 모듈 규격([`code-i18n.md`](../spec/code-i18n.md))과 코드 예시 정본([`code-conventions.md`](../spec/code-conventions.md))
- [`enemy-system.md`](../../planning/enemy-system.md)의 피벗 전면 교체(`F186c`·`F189` 몫) 및 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md)·[`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md)의 밸런스 수치·규칙 변경
- `game/**` 프로덕션 코드와 `tests/**` 테스트 코드 수정(문서 전용 슬라이스이며 `qa-setup`에서 `skip-test`·`skip-qa`를 적용한다)

### 1.4 설계 방식 및 대안 비교

- **설계 방식:** 내장 설계 점검 직행(외부 설계 스킬 미사용). 런타임 코드 변경이 없고 대상 문서 3종·규칙([`docs-references.md`](../spec/docs-references.md)·[`docs-writing-style.md`](../spec/docs-writing-style.md))·선례(`F186b2b`의 [`magic-system-mage.md`](../../planning/magic-system-mage.md) 축소 커밋)가 모두 명확한 정형 문서 정비 슬라이스이기 때문이다.
- **대안 비교:**
  - **대안 A — 2분할(`F201a` 기획 정본 3종 / `F201b` 로드맵·운영·아트 정본 3종) + 계약·포인터 중심 축소 (채택):** 기획·운영·아트 관심사가 섞이는 것을 막아 작은 PR과 리뷰 정밀도를 유지하면서도, 현재 진행 중인 `F186` 기준선과 맞닿은 1순위 기획 정본 3종의 실물 드리프트를 먼저 해소한다.
  - **대안 B — 6개 정본을 단일 PR로 일괄 축소 (기각):** 대상이 2,000줄을 넘고 기획·빌드 운영·아트 규격 세 영역이 한 PR에 섞여 수치·규격 누락 여부를 정밀 검토하기 어렵다.
  - **대안 C — 코드·타입·JSON 전문을 두고 틀린 이름만 수정 (기각):** 리팩토링할 때마다 복사된 타입·JSON·메서드명이 다시 어긋나므로 `F201`의 근본 목적을 해결하지 못한다.

---

## 2. 공통 축소·보존 기준

> **쉬운 풀이:** 정본에서 게임 규칙과 숫자는 그대로 지키되, 이미 코드나 JSON 파일에 적혀 있는 타입 정의·원문 복붙·내부 함수 이름만 걷어내고 실제 파일 링크로 바꿔 리팩토링 뒤 문서가 조용히 낡는 일을 막는다.

1. **구현 완료 타입 전문과 JSON 원문 제거:** [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts), [`enemies.json`](../../../game/assets/resources/data/enemies.json), [`spawn-table.json`](../../../game/assets/resources/data/spawn-table.json)에 실존하는 코드·JSON 복사 블록을 제거하고, 계약 요약과 상대 마크다운 링크 포인터로 교체한다.
2. **내부 메서드·상수·변수명 제거:** private 메서드명, 구현에서 바뀐 함수명, 코드 비교식(`===`, `<=`, `Math.max(...)`)과 상수 할당식(`MAX_ITEM_INVENTORY = 20`)을 자연어 계약 서술로 바꾸고 소유 모듈 파일 링크를 건다.
3. **상대 마크다운 링크 포인터화:** 평문 파일 경로 대신 `wf check-links`가 대소문자와 경로 이동을 자동 검증하는 상대 링크를 사용해, 향후 리팩토링으로 파일이 옮겨지면 기계가 즉시 탐지하게 만든다.
4. **미구현 `TARGET DESIGN` 기준선과 기획 수치 전면 보존:** 아직 코드·JSON이 없는 `F186c`·`F186d`·`F189`·`F190`·`F191`의 설계 수치, SP 경제 공식, 스폰·보스전 사양, 10대 세이브 불변식과 신뢰 경계 한도, 미구현 JSON(`zone-tracks.json`·`bosses.json`·`items.json`)의 계약 요약은 손실 없이 보존한다.
5. **절 번호와 외부 인바운드 앵커 100% 보존:** [`docs-references.md`](../spec/docs-references.md#5-절-번호--위치는-보장하고-의미는-보장하지-않는다) §5에 따라 절 번호를 재번호하지 않고, 외부 문서가 가리키는 인바운드 앵커 18개의 헤딩 제목을 그대로 유지한다.

---

## 3. 정본별 축소 상세 계획

### 3.1 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) (현재 232줄)

> **쉬운 풀이:** 세이브와 아이템 정본에서 `GameTypes.ts`에 이미 들어 있는 긴 타입 선언 두 덩어리와 실제 코드와 이름이 어긋난 함수명을 걷어내고, 보상·인벤토리·세이브 안전 규칙은 빠짐없이 유지한 채 실제 코드 파일 링크로 연결한다.

- **§2.2 5종 드랍 풀 표:** 스탯/효과 칸 일부에 섞인 코드 필드명 괄호(`damageBonus: 0.05` 등)를 걷어내 기획 수치 표현으로 통일한다. 가중치·확률·스탯·고정 판매가·데이터 ID는 그대로 유지한다.
- **§2.3 라운드 시작 스냅샷 보너스 합산 계약:** 실제 구현과 어긋난 헤딩의 `computeEquipRelicBonuses`(외부 앵커 없음 확인)를 제거해 `### 2.3 라운드 시작 스냅샷 보너스 합산 계약`으로 정리한다. 상수 할당식(`ACTIVE_GEAR_SLOTS = ...`)과 내부 변수명 예시(`equipRelicDmgBonus` 등)를 한글 보너스 항목 서술로 바꾸고, 활성 슬롯 화이트리스트 정본([`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts))과 합산 로직 정본([`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)) 링크를 연결한다.
- **§3.2·§3.3 인벤토리와 보상 화면 정리:** `MAX_ITEM_INVENTORY = 20`, `itemId === 'book_flame_pillar'`, `pendingBossDrops.length > 0` 같은 코드식을 계약 서술로 다듬고 [`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts) 포인터를 연결한다. 장착·교체·해제·마법책 해금·판매/버리기(`0 SP`)·2단계 정산·비정상 종료 복구 규칙은 100% 보존한다.
- **§4.1 `SaveDataV1` 타입 계약 (헤딩·앵커 유지):** 45줄짜리 TypeScript 인터페이스 전문(`GearSlot`·`ItemInstance`·`SaveDataV1`)을 제거하고 [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)·[`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts)·[`StorageAdapter.ts`](../../../game/assets/scripts/logic/shared/StorageAdapter.ts) 포인터와 영역별 계약 요약(저장소 키 2종, 버전 `1`, 진행·해금, 본체 5+2, 장비 7부위·유물 3칸·통합 20칸·미확정 보상 대기열, 도감·체크포인트·압축·멱등 키, 4단계 선택 필드 확장 원칙)으로 대체한다.
- **§4.2 원자성 10대 불변식과 `StorageAdapter` 웹 안전 폴백 (헤딩·앵커 유지):** 실제와 어긋난 `SaveManager.commitRound`, 반환 객체 리터럴 `{ committed: false, save: currentSave }`, 내부 메서드·상수식(`importSaveString()`, `StorageAdapter.load()`, `serializeSaveData`, `getItem`, `ISaveValidationCatalog`, `ACTIVE_GEAR_SLOTS`, `itemInventory.length >= 20`)을 계약 서술 + [`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts)·[`StorageAdapter.ts`](../../../game/assets/scripts/logic/shared/StorageAdapter.ts) 포인터로 정리한다. 10대 불변식, 오류·폴백 정책(중복 `uid` 엄격 거부, `catalog_not_ready` 분리, `64KiB`·깊이 `32`·ID `64`자·대기 `10`칸·프로토타입 오염 차단, 폴백 회복 vs 고정, 백업·미확인·미반영 메모리 우선·직렬화 실패 불변)은 모두 보존한다.
- **§5·§5.1 JSON 5종 계약과 `IItemEffect` (헤딩·앵커 유지):** 구현 완료 파일([`spells.json`](../../../game/assets/resources/data/spells.json)·[`enemies.json`](../../../game/assets/resources/data/enemies.json)·[`spawn-table.json`](../../../game/assets/resources/data/spawn-table.json)·[`player.json`](../../../game/assets/resources/data/player.json))과 [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts) 링크를 건다. §5.1의 22줄짜리 TypeScript 인터페이스 전문(`ItemStatType`·`IItemEffectCondition`·`IItemEffect`)을 제거하고 [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts) 포인터 + 5종 스탯 축·3종 선택 조건 필터 계약 요약으로 바꾼다. 아직 미구현인 `zone-tracks.json`·`bosses.json`·`items.json` 계약과 §5.2 교차 참조 무결성 5개 규칙은 그대로 유지한다.
- **§6 `F186a1~d` 구현 분할 경계와 후속 핸드오프 (헤딩·앵커 유지):** 완료된 `F186a1`~`F186b2b` 행의 내부 함수·타입명 나열만 모듈·책임 중심으로 간결화하고, 미구현인 `F186c`·`F186d` 행의 계약 경계는 그대로 보존한다.

### 3.2 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md) (현재 206줄)

> **쉬운 풀이:** 전투·마법·경제·보스전 수치와 공식은 한 줄도 빠뜨리지 않고 유지하면서, 이미 구현된 성장·보조·방어력 영역의 코드 호출식과 내부 변수명만 계약 표현과 실제 코드 파일 링크로 깔끔하게 바꾼다.

- **§2.2~§2.4 마법 명세·잔가지·중복 타격:** 16종 명세표, 잔가지 배율표, SP 비용 공식, 다발·장판 규칙을 100% 보존한다. `Set` 자료구조명과 내부 식별자(`hitSet`, `castId`)를 계약 서술로 정리하고, 데이터·계산 포인터([`spells.json`](../../../game/assets/resources/data/spells.json)·[`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts)·[`EconomyLogic.ts`](../../../game/assets/scripts/logic/spell/EconomyLogic.ts)·[`SpellPatternLogic.ts`](../../../game/assets/scripts/logic/spell/SpellPatternLogic.ts)·[`Projectile.ts`](../../../game/assets/scripts/components/spell/Projectile.ts))를 연결한다.
- **§3.1~§3.5 보조 4종 안전 가드와 상태 이상 계약:**
  - §3.1의 `isEchoCast = true`/`=== false` 코드 비교식을 메아리 시전 구분 계약으로 풀어 쓰고 [`SupportSpellLogic.ts`](../../../game/assets/scripts/logic/spell/SupportSpellLogic.ts) 포인터를 연결한다.
  - §3.4의 코드 호출식(`PlayerDamageLogic.applyDefense(rawDamage, baseAndOtherDefense + (shieldActive ? shieldBonus : 0))`)과 내부 불리언명(`shieldActive`)을 제거하고 단일 활성 상태 가산 계약 + [`SupportSpellLogic.ts`](../../../game/assets/scripts/logic/spell/SupportSpellLogic.ts)·[`PlayerDamageLogic.ts`](../../../game/assets/scripts/logic/player/PlayerDamageLogic.ts) 포인터로 정리한다.
  - §3.5에 [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts)와 [`StatusEffectLogic.ts`](../../../game/assets/scripts/logic/combat/StatusEffectLogic.ts) 포인터를 연결한다(`F186c` 예정 행동 동결 계약 유지).
- **§4.1~§4.2 본체 5+2 스탯, 도감 강화와 SP 경제 공식 (헤딩·앵커 유지):**
  - §4.1 표와 후반 가중치·올맥스 총비용·MVP 데이터 캡 수치를 그대로 유지하고 [`EconomyLogic.ts`](../../../game/assets/scripts/logic/spell/EconomyLogic.ts)·[`SaveLogic.ts`](../../../game/assets/scripts/logic/shared/SaveLogic.ts) 포인터를 연결한다.
  - §4.2의 방어력 JavaScript 식(`rawDamage <= 0`, `Math.max(1, rawDamage - Math.max(0, totalDefense))`)을 계약 서술 + [`PlayerDamageLogic.ts`](../../../game/assets/scripts/logic/player/PlayerDamageLogic.ts) 포인터로 바꾸고, 라운드 시작 스냅샷 합산식의 내부 변수명(`equipRelicDmgBonus`, `dmgBranchLv`, `effDamage` 등)을 한글 항목명 산식(곱연산·가산 순서와 모든 계수·예외 동일 유지) + [`GrowthStatLogic.ts`](../../../game/assets/scripts/logic/spell/GrowthStatLogic.ts) 포인터로 정리한다.
- **§5 1구역 트랙, 스폰 공식과 이무기 보스전 (헤딩·앵커 유지):** `F186c`·`F189`의 미구현 구현 기준선이므로 모든 수치·공식·여백 불변식·약점·그로기·저항·격파 SP 규칙을 100% 보존하고, 현행 코드·데이터 언급([`CameraController.ts`](../../../game/assets/scripts/components/shared/CameraController.ts)·[`enemies.json`](../../../game/assets/resources/data/enemies.json))만 링크 포인터로 연결한다.

### 3.3 [`enemy-system.md`](../../planning/enemy-system.md) (현재 399줄)

> **쉬운 풀이:** 적 시스템 정본의 v1 설계 범위와 피벗 전환 배너는 유지하면서, 삭제된 장애물 모듈 메서드, private 메서드명, 오래된 폴더 경로, 실제 JSON 복사 블록 3개를 걷어내고 현재 코드·데이터 파일 링크로 바꾼다.

- **전반 코드 경로 포인터 갱신:** `F172a` 이전 구 경로 평문(`logic/FireGeometry.ts`, `logic/EnemyAttackLogic.ts`)과 모듈 평문을 실제 추적 경로 링크([`FireGeometry.ts`](../../../game/assets/scripts/logic/combat/FireGeometry.ts), [`EnemyAttackLogic.ts`](../../../game/assets/scripts/logic/enemy/EnemyAttackLogic.ts), [`MovementLogic.ts`](../../../game/assets/scripts/logic/enemy/MovementLogic.ts), [`SpawnDirectorLogic.ts`](../../../game/assets/scripts/logic/enemy/SpawnDirectorLogic.ts), [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts), [`EnemyProjectile.ts`](../../../game/assets/scripts/components/enemy/EnemyProjectile.ts), [`Projectile.ts`](../../../game/assets/scripts/components/spell/Projectile.ts), [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts), [`PlayerDamageLogic.ts`](../../../game/assets/scripts/logic/player/PlayerDamageLogic.ts), [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts), [`enemies.json`](../../../game/assets/resources/data/enemies.json), [`spawn-table.json`](../../../game/assets/resources/data/spawn-table.json))로 교체한다.
- **§3.2 맵·장애물 도입 시 이동 (절 번호 유지):** 삭제된 `ObstacleLogic.steerAroundObstacles`·`ObstacleLogic.resolveCircleMove` 언급을 제거하고, 현재 중앙 고정형 피벗에서는 장애물 우회 경로가 없다는 사실과 향후 맵·장애물 도입 시 이동 패턴 기본 방향 위에 우회·충돌 해소(단순 하이브리드 또는 플로우 필드)를 덧입히는 계층 분리 설계 원칙만 담백하게 남긴다.
- **§5 공격 타입과 데미지 모델:** private 메서드명(`EnemyController._checkContactDamage`·`EnemyController._tickEnemyAttack`)과 내부 함수명(`fanDirections`·`radialDirections`·`coneHitsTarget`)을 계약 서술과 파일 링크 포인터로 교체한다. 불가사리 접촉 DoT의 구체 수치(`16/초`) 중복을 [`enemies.json`](../../../game/assets/resources/data/enemies.json) 포인터로 위임해 값 의존을 줄인다(§10 패밀리 1도 동일).
- **§8.1 가중 스폰 테이블:** 의사코드 블록을 간결한 서술로 정리하고 [`SpawnDirectorLogic.ts`](../../../game/assets/scripts/logic/enemy/SpawnDirectorLogic.ts)·[`spawn-table.json`](../../../game/assets/resources/data/spawn-table.json) 포인터를 연결한다.
- **§11 데이터 스키마 (절 번호 유지):** 실제 `bulgasari` JSON 원문, `moveParams`/`attack` 전체 필드 JSON 예시, `spawn-table.json` 원문 발췌 3블록과 반복된 private 메서드명을 모두 제거하고, [`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts)·[`enemies.json`](../../../game/assets/resources/data/enemies.json)·[`spawn-table.json`](../../../game/assets/resources/data/spawn-table.json) 포인터와 스키마 계약 요약(기본 필드, 이동별 선택 파라미터, 능동 공격 실행 4종과 폴백 2종, 미지 이동 폴백, v2+ 예약, 데미지 분리 + 0.5초 피격 틱, 스폰 테이블 구조)으로 축소한다.

---

## 4. 변경 규모, 위험 점검과 리뷰어 설정

### 4.1 예상 변경 규모 및 PR 크기 재점검

| 측정 항목 | 측정 결과 | 권장 기준 | 판정 |
|---|---|---|---|
| 핵심 변경 파일 수 | **3개** (기획 정본 3종) + 계획·백로그 동기화 3개 = 총 6개 | 핵심 5~8개 이내 | 기준 이내 |
| 예상 프로덕션 코드 줄 수 | **0줄** (문서 전용, 정본 순감 약 120~160줄 예상) | 300~400줄 이내 | 기준 이내 |
| 섞인 관심사 수 | **1개** (기획 정본 3종의 내부 구현 디테일 축소·포인터화) | 1개 | 기준 이내 |

- **판정:** 2순위 정본 3종(`F201b`)을 분리한 뒤 기준 이내이므로 **`f201a-planning-canon-trim` 단일 유지**로 확정한다.

### 4.2 위험 요소와 검증 계획

| 위험 요소 | 영향 | 예방·검증 수단 |
|---|---|---|
| 외부 문서·코드가 가리키는 인바운드 앵커 18개 또는 절 번호 파손 | `missing-anchor` 실패 또는 조용한 절 오참조 | 외부 링크 대상 헤딩 원문 고정, 절 번호 비재번호, `pnpm wf check-links` 및 `DocLinks.test.ts`·`CommentPlanGuard.test.ts` |
| 새 코드 경로 포인터의 대소문자·상대 경로 오타 | GitHub 404 및 `missing-file` 실패 | 추적 파일 목록 대조 + `pnpm wf check-links` |
| `F186c`·`F186d`·`F189` 구현 기준선 수치·공식·불변식 누락 | 후속 구현 슬라이스 명세 손실 | 절별 수치·불변식 체크리스트 대조 및 독립 문서 리뷰 |
| 정본 머리말 규약·세션 역참조·줄바꿈 규약 위반 | `CanonDoc.test.ts`·`DocLinks.test.ts`·`DocsReferences.test.ts`·`EolPolicy.test.ts` 실패 | `pnpm wf verify` 전체 실행 + `wf canon-done` 정본 3종 등록 |

### 4.3 독립 코드 리뷰어 및 권장 모델 레벨

- **기본 리뷰어:** Gemini(독립 읽기 전용 서브에이전트)
- **권장 `Model` 레벨:** **`"inherit"`** — [`ops-skill-routing.md`](../spec/ops-skill-routing.md#중요도별-gemini-모델-레벨-자동-선택-기준) 기준에 따라 `game/**` 프로덕션 코드 변경이 없는 **문서 전용 슬라이스**에 해당한다(`verification` 단계의 최소 생각 레벨 `high` 이상 자동 승계). 다른 모델 레벨이나 `gpt` 리뷰어 전환이 필요하면 알려 주시면 반영한다.

---

## 5. 워크플로 진행 절차 요약

1. `기획승인` → `pnpm wf approve-plan` (`qa-setup` 진입)
2. `qa-setup` → `game/**`·신규 테스트 변경 없는 문서 전용 슬라이스이므로 `pnpm wf skip-test`·`pnpm wf skip-qa` 후 `pnpm wf ready-impl`
3. `implementation` → 기획 정본 3종 축소 편집, `pnpm wf canon-done`으로 3개 정본 등록, `pnpm wf check-links` 확인 후 `pnpm wf start-verification`
4. `verification` → `pnpm wf verify`, 문서 변경 커밋, Gemini(`"inherit"`) 독립 리뷰 및 `docs/qa/f201a-planning-canon-trim-review-issues.md` 기록, `pnpm wf pass review`
5. `user-verification` → Draft PR 생성 및 사용자 검토 대기
6. `PR승인` → `pr-ready`에서 [`next-up.md`](../next-up.md) `§0` 선행 완료 표기(`F201a (완료)`)·[`backlog-docs.md`](../backlog-docs.md) `F201` 상태·이 계획 문서 상태를 완료로 확정한 뒤 Draft 해제 및 스쿼시 머지

---

## 6. 연속 후속 핸드오프 (F201b)

> **목적:** `F201a` 완료 뒤 다음 세션에서 `F201`의 남은 절반인 2순위 정본 3종을 맥락 손실 없이 즉시 이어받기 위한 인계 절이다.

- **후속 슬라이스 ID · 추천 슬러그:** `F201b` · `f201b-ops-art-canon-trim`
- **선행 슬라이스:** `F201a` (`f201a-planning-canon-trim`)
- **원본 백로그:** [`backlog-docs.md`](../backlog-docs.md) `F201` (`F201b` 완료 시 `F201` 전체를 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관하고 [`next-up.md`](../next-up.md) `§0`에서 제거한다)

### 6.1 대상 정본 3종과 사전 점검 요약

| 파일 | 현재 규모 | 사전 스캔 코드 블록 | 착수 시 핵심 점검·주의 포인트 |
|---|---:|---:|---|
| [`docs/planning/roadmap.md`](../../planning/roadmap.md) | 363줄 | 4개 (JSON 3 + 구성 1) | `F191` 교체 대기 중인 구 로드맵 정본. 피벗 전환 배너와 로드맵 개요는 유지하되 JSON 원문 발췌(`enemies.json`·`spells.json` 등)·구현 세부 메서드·구 경로 평문을 포인터로 축소한다. |
| [`docs/development/spec/ops-build.md`](../spec/ops-build.md) | 251줄 | 10개 (HTML 3 + bash 4 + JSON/TS/기타 3) | **운영·실행 절차 정본.** 실제로 복사해 실행해야 하는 빌드 명령(`bash`)과 공개 빌드 설정 규격은 무리하게 지우지 말고, 저장소 파일(`index.html`·스크립트·설정 JSON)에 이미 살아 있는 코드 전문 복사분만 계약·포인터로 축소할지 선별한다. |
| [`docs/design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) | 660줄 | 7개 | **아트 제작 규격 정본.** 픽셀 규격·프롬프트 축·후처리 순서·통과 조건은 본래 이 문서의 소유물이므로 보존하고, 게임 코드·스크립트·JSON의 내부 구현 세부가 섞인 부분만 선별 축소한다. 분량이 크므로 축소 대상이 넓으면 착수 시 추가 분할 여부를 재확인한다. |

### 6.2 `F201a`에서 확립해 인계하는 기준

1. **축소 대상:** 구현 완료된 TypeScript 타입 전문, 실제 JSON 원문 복사, private 메서드명, 구현에서 바뀐 함수명, 삭제된 모듈 참조, 평문 구 파일 경로.
2. **보존 대상:** 각 정본이 단독 소유하는 기획 수치·운영 실행 명령·아트 규격·불변식·외부 인바운드 앵커·표준 4요소 머리말·최하단 `## 기각된 대안`.
3. **제외 대상 유지:** [`code-i18n.md`](../spec/code-i18n.md)와 [`code-conventions.md`](../spec/code-conventions.md)는 `F201` 범위 밖으로 계속 제외한다.
4. **완료 시 백로그 마감:** `F201b`의 `pr-ready` 단계에서 `F201` 원본을 [`backlog-docs.md`](../backlog-docs.md)에서 제거하고 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관하며, [`next-up.md`](../next-up.md) `§0`의 `F201b` 행을 비운다.
