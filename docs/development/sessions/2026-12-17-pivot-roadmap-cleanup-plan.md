# 피벗 로드맵 등재 및 구 백로그 정리 계획 (`P-1b`)

- **작성일:** 2026-12-17
- **브랜치:** `feat/pivot-roadmap-cleanup`
- **상태:** 계획 검토 중
- **리뷰어:** `gemini` (확정 — `pnpm wf set-reviewer gemini` 기록 완료)
- **정본:** [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) · [`roadmap.md`](../../planning/roadmap.md) · [`magic-system-mage.md`](../../planning/magic-system-mage.md) · [`enemy-system.md`](../../planning/enemy-system.md) — 피벗 마스터 로드맵 정본을 신설하고 구 기획 정본 3종 상단에 전환 안내 배너를 추가하며, 백로그 3종을 피벗 기준으로 정리한다

---

## 1. 문제와 성공 기준

### 문제
v0.1 뱀서라이크 코드베이스를 보존(`backup/v0.1-monster`, 태그 `v0.1-backup`)한 뒤 중앙 고정형 마법 디펜스 및 증분형 파밍 로그라이트로 피벗하기로 확정했으나, 저장소 추적 정본 폴더(`docs/planning/`)에는 아직 구 뱀서라이크 로드맵·마법·적 기획 정본만 남아 있다. 피벗 마스터 설계와 아키텍처 결정(`D1~D23`)은 미추적 스크래치 폴더(`docs/temp/pivot-incremental-magic/07-office-hours-pivot-design.md`)에만 들어 있어, 새 세션이나 다른 장비에서는 현재 피벗 규칙과 실행 순서를 정본으로 조회할 수 없다.

또한 직전 슬라이스 `P-1a`가 백로그 2계층(`next-up.md` + 보관 백로그 3종) 구조를 세웠지만, 보관 백로그 3종([`backlog.md`](../backlog.md)·[`backlog-implement.md`](../backlog-implement.md)·[`backlog-docs.md`](../backlog-docs.md))에는 이동·장애물·한강·인게임 레벨업 카드처럼 피벗에서 영구 절단되는 뱀서라이크 전용 항목 30건이 여전히 열린 상태로 남아 있다. 이 항목들을 그대로 두면 `P-2a` 이후 슬라이스마다 키워드 검색 결과에 폐기 전제의 구 항목이 섞여 혼선과 오독을 일으킨다.

### 성공 기준
1. [`pivot-roadmap.md`](../../planning/pivot-roadmap.md)를 `docs/planning/` 정본으로 신설해 핵심 결정(`D1~D23`), 3단 용어 계층, 한국 귀신 12종 배치, 보스·유물·마법책·캘린더 윈도우·세이브 폴백 명세, 현행 자산·씬·테스트 전환 계약, 단계별 실행 순서(`P-1~P-3`), Fun Gate와 MVP 통과 기준을 자기완결적으로 담는다.
2. 신설 정본은 `docs/planning/` 표준 4요소 머리말과 이력 배제 규칙(`CanonDoc.test.ts`), 정본 단방향 참조 및 링크 정합성(`DocLinks.test.ts` — `sessions/`·`decisions/`·미추적 `docs/temp/` 링크 0건)을 모두 통과한다.
3. 구 기획 정본 3종([`roadmap.md`](../../planning/roadmap.md)·[`magic-system-mage.md`](../../planning/magic-system-mage.md)·[`enemy-system.md`](../../planning/enemy-system.md))의 머리말 구분선(`---`) 직후 본문 최상단에 피벗 전환 안내 배너를 추가하되, 기존 머리말 4요소와 본문 절 번호·앵커는 건드리지 않는다.
4. 보관 백로그 3종에서 피벗으로 작업 자체가 의미 없어진(전제 소멸·대체) 항목 **30건**(게임 20건·코드 9건·문서 1건)과 구 `J4 진행 기록` 블록을 아카이브로 옮기지 않고 표에서 바로 삭제하며, 피벗 후에도 유효한 항목만 보관 백로그에 남긴다. [`backlog.md`](../backlog.md) 운영 규칙에도 "전제 소멸·폐기 항목은 아카이브로 옮기지 않고 삭제한다"는 원칙을 명시한다.
5. 신규 백로그 항목 6건 — 문서 검사 도구 `pnpm wf id`(**F166**)와 피벗 4단계(Post-MVP) 이월 항목 5건(**F167~F171**) — 을 중복 없이 등록하고, [`next-up.md`](../next-up.md)의 크기 상한(2,048바이트 이하)·단일 위치 원칙·ID 중복 0건을 유지한다.
6. `pnpm wf verify`(문서 링크·정본 머리말·세션 `정본:` 줄·백로그 2계층 가드 포함 전체 테스트)가 모두 통과한다.

### 범위 밖 (비목표)
- **게임 코드·데이터·씬 수정 (`game/**`):** 실제 뱀서 모듈 절단(`P-2a`·`P-2b`)과 SP 결정 전환(`P-2c`), 세이브·성장 코어(`P-3a`)는 후속 코드 슬라이스에서 수행한다.
- **구 기획 정본 3종 본문 전면 교체:** `roadmap.md`·`magic-system-mage.md`·`enemy-system.md`의 본문 교체는 실제 구현·검증 슬라이스(`P-3a`·`P-3c`·`P-3e`)에서 갱신하고 `pnpm wf canon-done`으로 선언한다.
- **`pnpm wf id` CLI 구현:** 이번 슬라이스에서는 [`backlog-docs.md`](../backlog-docs.md)에 `F166`으로 백로그 등재만 하고, 구현은 별도 도구 슬라이스로 분리한다.
- **`F164` 폐기 처리:** 사전 점검 결과 `F164`는 이미 [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 폐기 기록이 반영되어 있고 [`backlog-implement.md`](../backlog-implement.md)에서도 제거된 상태이므로 추가 변경이 필요 없다.

### 대안 비교
1. **미구현 (`docs/temp/` 초안 유지, 백로그 미정리):** 미추적 폴더는 다른 장비나 새 세션에서 접근이 끊기고, `docs/planning/`의 구 정본과 구 백로그 30건이 매 슬라이스마다 피벗 결정과 충돌하므로 기각한다.
2. **구 기획 정본 3종을 지금 즉시 덮어쓰기:** 코드가 아직 v0.1 뱀서라이크 상태인 시점에 마법·적 정본 본문을 미리 교체하면 "코드와 문서가 어긋나면 코드가 이긴다"는 기준과 정면 충돌하고, 구현 전 추정 세부 수치가 정본에 굳어지므로 기각한다.
3. **`pivot-roadmap.md` 신설 + 구 정본 3종 전환 배너 + 백로그 대정리 (채택):** 현재 코드의 정본 계약을 깨뜨리지 않으면서 피벗 마스터 기준선을 추적 정본으로 승격하고, `P-2a` 착수 전 백로그 노이즈 30건을 한 번에 정리한다.

---

## 2. 백로그 확인 결과 및 실측 교정

[`next-up.md`](../next-up.md)와 보관 백로그 3종 전수 점검 결과는 아래와 같다.

- **이번 슬라이스 대상 (`next-up.md` `§0`):** **`P-1b`**(선행 `P-1a` 완료, 피벗 로드맵 등재 및 구 백로그 정리). 구현 중 상태를 `진행중(pivot-roadmap-cleanup)`으로 두고, `pr-ready` 상태 확정 시 `§0` 표에서 비우고 [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 완료 한 줄을 옮긴다.
- **이번 슬라이스가 전제 소멸·폐기로 삭제하는 기존 백로그 30건 (아카이브 미이관 — Git·본 세션 문서·`backup/v0.1-monster`에 이력 보존):**
  - 게임([`backlog.md`](../backlog.md)) **20건:** `A1`, `A2`, `B3`, `B5`, `B7`, `F33`, `F34`, `F37`, `F40`, `F41`, `F42`, `F48`, `F49`, `F57`, `F64`, `J1`, `J2`, `J3`, `J4`(하단 `J4 진행 기록` 포함), `J7` (`F32`는 `result.scene`에 해당 노드가 실존하고 `result.scene`·`SpellRow`가 `P-3d` 개편·유지 대상이므로 보관 유지)
  - 코드([`backlog-implement.md`](../backlog-implement.md)) **9건:** `F52`, `F53`, `F1`, `F2`, `F56`, `F12`, `F46`, `F31`, `F36`
  - 문서([`backlog-docs.md`](../backlog-docs.md)) **1건:** `F83`
  - **ID 재사용 방지 확인:** 삭제되는 `F` 번호는 모두 `F83` 이하이며 현행 최대 번호는 `F165`(`F166`~ 신규 채번)이므로, 아카이브에 복사하지 않아도 삭제된 ID가 재사용될 위험이 없다.
- **기존 `F164` 점검 결과:** [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 이미 폐기 이관되어 있고 [`backlog-implement.md`](../backlog-implement.md)에 없음을 실측 확인했다.
- **초안 대비 코드·테스트 실측 교정 4건 (독립 설계 리뷰 반영):**
  1. **`MovementLogic.ts` ↔ `FootprintLogic.ts` 역할 교정:** 초안(`07-office-hours-pivot-design.md` §1.1)에 뒤바뀌어 적혀 있던 두 모듈을 실측으로 교정한다. `MovementLogic.ts`는 적 이동 알고리즘(지그재그·돌진·유격)과 공용 `Vec2` 타입이라 `EnemyController.ts`·`EnemyAttackLogic.ts`가 직접 의존하므로 **유지(Retain)**하고, `FootprintLogic.ts`는 `ArenaLogic`·`ObstacleLogic`과 `PlayerController` 이동 충돌 전용이므로 **`P-2a` 영구 절단(Retire)**으로 분류한다. `F23`도 `backlog-implement.md`에 유지한다.
  2. **`ArenaLogic.ts`·`FacingLogic.ts` 절단 연동 경계(`P-2a`):** `SpawnGeometry.ts`와 `SpawnGeometry.test.ts`가 `ArenaLogic`(`Arena`·`Vec2`·`cameraFollowPosition`)을 import하고, `PlayerLayerLogic.ts`·`PlayerLayerSync.ts`·`Blender3dGate.test.ts`가 `FacingLogic`(`Facing` 타입)을 import한다. 따라서 `SpawnGeometry.ts`는 **`P-2a` 슬림/갱신**(아레나 클리핑 제거 + `Vec2`를 `MovementLogic`에서 import)으로 재분류하고, `Facing` 타입은 `P-2a`에서 `PlayerLayerLogic.ts`로 이전(또는 타입 전용 슬림 유지)하며 3개 소비처 import를 함께 갱신한다.
  3. **`cards.json`·`EnhancementLogic.ts` 연동 테스트 경계(`P-2b`·`P-3a`):** `I18nKeyGuard.test.ts`가 `cards.json` 실물 읽기와 `EnhancementLogic.CARD_LABEL_OPTIONS`를 참조하므로 `P-2b`/`P-3a` 갱신 대상에 포함한다. 또한 `DebugEnhancementSeed`·`FrostNova`·`Inferno`·`MagicCc`·`MagicExplosion`·`MagicSlow`·`ProjectileCount` 7개 테스트(및 `DebugEnhancementSeed.ts`·`VfxRecipeLogic.ts`)가 `EnhancementLogic`을 직접 import하므로 `P-3a` `GrowthStatLogic` 교체 시 함께 전환·갱신한다.
  4. **테스트 파일 수 실측 갱신 (총 63개):** `P-1a`에서 `tests/workflow/BacklogTwoTier.test.ts`가 추가되어 총 63개(`tests/logic` 47 + `tests/workflow` 15 + `tests/docs` 1)다. 위 의존성 실측을 반영한 계약은 **무변경 유지 38개**(`tests/logic` 22 + `tests/workflow` 15 + `tests/docs` 1) · **갱신/전환 14개**(`P-2a` 2개 `SpawnGeometry`·`Blender3dGate`, `P-2b` 1개 `I18nKeyGuard`, `P-3a~3d` 11개 `HudLayout`·`ResultStats`·`SpawnDirector`·`SpellEnhancementFramework` + `EnhancementLogic` 연동 7개) · **의도적 폐기 11개**(`P-2a` 6 + `P-2b` 5)다. (`logic/` 37개도 유지 23 · 슬림/교체 6 · 영구 절단 8로 맞춘다.)
- **신규 채번 확인 (`origin/main` 기준):** 기존 `F` 계열 최대 번호는 `F165`(`next-up.md`·보관 3종·아카이브 2종 전수 확인)다. 이번 슬라이스 신규 등록 항목은 **`F166`~`F171`**을 부여해 충돌을 원천 방지한다.

---

## 3. 상세 구현 사양

### 3.1 피벗 마스터 로드맵 정본 신설 — `docs/planning/pivot-roadmap.md`

> **쉬운 풀이:** 미추적 임시 폴더에만 있던 피벗 설계와 아키텍처 확정 규칙(`D1~D23`)을 정식 `docs/planning/` 정본 문서로 승격한다. 앞으로 어떤 세션이나 장비에서도 이 문서 하나만 열면 피벗 규칙, 한국 귀신 12종 배치, 세이브 스키마, 슬라이스 실행 순서와 검증 기준을 정확히 확인할 수 있다.

- **파일 경로:** `docs/planning/pivot-roadmap.md`
- **표준 4요소 머리말 (`CanonDoc.test.ts` 준수):**
  - `# 피벗 마스터 로드맵 — 증분형 마법 디펜스 & 파밍`
  - `> 중앙 고정형 마법 디펜스 & 증분형 파밍 피벗의 핵심 규칙, 자산 전환 경계, 단계별 실행 순서는 어떻게 되나`
  - `- **최초 작성:** 2026-12-17`
  - `- **상태:** CONFIRMED — 피벗 핵심 결정(D1~D23)과 MVP 실행 계획(P-1~P-3) 확정. 구 기획 정본 본문은 각 구현 슬라이스에서 교체하고 wf canon-done으로 선언한다.`
  - 금지 필드(`**이력:**`·`**최종 갱신:**`·`**개정:**`·`**기각:**`)와 `## 변경 이력` 절을 두지 않으며, `sessions/`·`decisions/`·미추적 `docs/temp/` 마크다운 링크와 정정 서사(`docs-references.md` §11)를 넣지 않고 교정된 현재 계약만 적는다.
- **절 구성 (자기완결적 현재 명세):**
  1. **§1 피벗 방향과 핵심 루프:** v0.1 보존 기준(`backup/v0.1-monster`, 태그 `v0.1-backup`), 중앙 고정 자동 시전·SP 결정 자석 수확·로비 3탭·보스+잡몹 동시전·유물/마법책 돌파 루프, 북극성 제약(v2 스킨 판매용 캐릭터 크기·포즈·비율 일관성 파이프라인, 유료 아이템 착수 전 `F109` 선행).
  2. **§2 용어 계층과 MVP 범위:** 3단 계층(`사이클(티어) > 구역(Zone=스테이지: 1=한국/2=일본/3=중국) > 요괴 구간(X-1~X-10)`), MVP 범위(한국 1구역 + 4속성×1~4서클 16칸 동적 그리드 + 하단 5~9서클 확장 예고 배너 1줄), 한국 귀신 12종 배치 표(`1-1 달걀귀신`→`1-2 처녀귀신`→`1-3 어둑시니`→`1-4 그슨대`→`1-5 장산범`→`1-6 야차`→`1-7 불가사리`→`1-8 구미호`→`1-9 물귀신`→`1-10 두억시니`, 1구역 보스 `이무기`, 2사이클 예비 `도깨비`; 현행 `enemies.json` ID 기준이며 외형·이름 교체 5종은 `enemy-roster-art.md` 및 `F148`을 따른다고 명시), 1구역 보스 드랍 시드(유물 `여의주` 100%·강화 재료 `이무기의 비늘`·4서클 마법책 `비전서: 용염 폭발`).
  3. **§3 핵심 게임 규칙:**
     - 전투·생존·SP 수확(순수 자동 시전, HP·0.5초 무적 구간·본체 방어력 고정 피해 감소, 일반 런 타이머 `runDurationSec`[데이터 상수화]은 `X-10` 전용이 아니라 게임 시작~종료 전체 일반 플레이 시간이며 화력이 강하면 한 판 안에서 여러 구간을 돌파해 보스전까지 도달하고 보스 격파 시 남은 시간과 무관하게 즉시 승리·클리어 종료, 4종 종료 경로[보스 격파·타이머 만료·사망·보스 타임아웃] 모두 누적 SP 100% 및 격파 시 보스 드랍·구역 해금 전액 정산, 원거리 3종 중후반 배치·수치 하향 튜닝, 활성 SP 결정 상한 80개 고액 병합).
     - 메모라이즈·잔가지·SP 단일 재화(SP 단일 재화를 로비 3탭 — 마법 서재 해금·잔가지, 본체 강화 5+2, 도감 폭 압축·개별 가중치/SP 드랍 강화 — 에 통합; 본체 강화 5+2는 최대 HP·방어력·SP 획득량·공격력·시전 속도 + 용량 돌파 `+5×20→125`·슬롯 돌파 `+1×2→8`; 초기 6슬롯·용량 25, 서클별 비용 `2/4/6/9`[5~9서클 `13/18/25/34/45`], 잔가지 Lv.1~5 용량 무료).
     - 요괴 구간 해금과 캘린더 윈도우 도감(`1-1~1-10` 순차 해금은 SP 소비가 아니라 단일 런 처치 관문[예: 현재 구간 50마리 처치 시 즉시 다음 구간 해금·전진 및 윈도우 자동 포함]으로 처리하며 도감 탭 SP 소비처에서 제외; 구간 돌파 카운터는 단일 런 내 휘발이고 최고 해금 구간 `highestUnlockedTrackIndex`만 영구 저장; 로비 자유 시작점 연속 N종 윈도우 + SP 폭 압축 `전체→6→5→4` + SP 개별 요괴 가중치/SP 드랍량 강화; 인게임 HUD/ESC 읽기 전용 표시).
     - 보스 조우·타이머·보상 3축(`X-10` 단일 런 100마리 처치 → 일반 타이머 정지 + 보스전 30초 제한시간 + 일반 요괴 동시 출현하되 잡몹 SP 드랍 0 + 보스 등장 뒤 `X-10` 소환 카운터 누적 중단[중복 소환 방지]; 30초 내 격파 시 보스 드랍과 구역 해금을 확정한 뒤 일반 타이머를 재개하지 않고 즉시 승리·클리어로 이번 런을 종료해 정산 화면으로 이동하며, 30초 초과 시에도 즉시 정산 종료[사용자 검토 리워크 반영: 한 판당 보스전 1회 완결, 동일 런 다중 보스 재소환 폐기]; 보스별 드랍 테이블 1~2개[1번 핵심 유물 100% + 강화 재료 + 마법책]; 유물은 정산 후 로비 장착으로 다음 런 시작 시 스탯 스냅샷 1회 반영 전용·런 중 재계산 없이 격파 시 드랍 이펙트와 획득 토스트 뒤 정산 확인·강화 재료로 Lv.1~5 강화·중복 보관 및 SP 판매; 마법책은 최초 해금 시 소비해 `unlockedSpellIds`에 영구 기록·중복 판매[MVP 4서클 1종 임시→정식 7서클+]; 1구역 보스 첫 격파 시 `highestUnlockedZone=2` 저장 및 2구역 예고 배지).
     - 세이브 계약(`SaveDataV1`)과 웹 배포 안전 폴백(`SaveDataV1` 핵심 필드 — `version`, `sp`, `highestUnlockedZone`, `highestUnlockedTrackIndex`, `clearedBossIds`, `unlockedSpellIds`, `spellSubLevels`, `equippedSpellIds`, `bodyUpgrades`, `relicInventory`, `equippedRelicUids`, `enhanceMaterials`, `spellBooks`, `codex` — 명시; `StorageAdapter` 인메모리 폴백·손상 원본 백업 키 `monster_save_v1_corrupt_backup`·로비 경고 배너·문자열 Export/Import 스키마 검증; 배포 경로는 `../development/spec/ops-build.md` 소유).
  4. **§4 현행 자산 전환 경계와 씬·테스트 계약:**
     - 74개 TS · 63개 테스트 · 10개 JSON · 3개 씬 · 9개 프리팹 유지/슬림 유지/교체/영구 절단 매핑 표(`logic/` 37개 = 유지 23 · 슬림/교체 6[`SpawnGeometry` 포함] · 영구 절단 8[`FootprintLogic` 포함, `MovementLogic` 유지, `Facing` 타입 `PlayerLayerLogic` 이전]; 테스트 63개 = 무변경 유지 38 · 갱신/전환 14[`P-2a` 2 + `P-2b` 1 + `P-3a~3d` 11] · 의도적 폐기 11).
     - `main.scene` Missing Script 0건 방지 절차(슬림 유지 3종 `CameraController`·`DeckManager`·`ExperienceManager`, 에디터 분리 5개 노드 `P-2a` 4개 / `P-2b` 1개, `.meta` 규칙은 `../development/spec/ops-cocos-assets.md` 소유).
     - 신규 순수 코어 7종 단위 테스트 + 헤드리스 통합 시뮬레이션 테스트(`PivotRunLoop.integration.test.ts`) 계약 및 60fps 웹 성능 가드(SP 80개 상한 병합, 0.05초 VFX 스로틀링, `SpatialGrid`+가중치 누적합 사전 계산).
  5. **§5 단계별 실행 로드맵 (`P-1` ~ `P-3`):** `P-1a`(완료) → `P-1b`(현재) → `P-2a` → `P-2b` → `P-2c` → `P-3a` → `P-3-gate`(코드 생성 임시 오버레이 `ui/FunGateOverlay.ts` 1파일, `.meta`/프리팹 변경 0건, `P-3b` 착수 시 1파일 삭제) → `P-3b`·`P-3c`·`P-3d`(병렬 가능) → `P-3e` 및 구 기획 정본 3종 본문 교체·`wf canon-done` 선언 시점.
  6. **§6 검증 관문 (Fun Gate & MVP 통과 기준):** `P-3-gate` 4개 객관 관찰 신호 + 2단 실패 분기(수치→JSON 튜닝 / 구조→`P-3b` 중단 후 메커니즘 재설계, 사용자 판정)와 `P-3e` MVP 통과 기준 5개 항목.
  7. **§7 범위 밖 (4단계 이후 확장):** 수동 조준(`F167`), 상점·꾸미기·캐릭터 스킨 파이프라인 재검토(`F168`·`F109`), 유물 회전 연출(`F169`), 인게임 실시간 윈도우 폭 변경(`F170`), 5~9서클 및 2·3구역·2사이클 확장(`F171`).
  8. **최하단 `## 기각된 대안`:** Approach A(최소 실증 우선), Approach B(Fun Gate 생략 직행), `wf backlog` 통합 CLI 구축(ID 조회 전용 `F166`만 분리), 보스전 중 잡몹 SP 유지·타임아웃 퇴각, 유물 런 중 즉시 발동·장착 종속 해금, `CameraController` 완전 삭제, 보스 격파 후 일반 타이머 재개 및 동일 런 다중 보스 연속 소환을 링크 없이 이름·날짜·짧은 사유 한 줄씩 기록한다.

### 3.2 구 기획 정본 3종 상단 전환 배너 추가

> **쉬운 풀이:** 기존 뱀서라이크 기획 문서 3개([`roadmap.md`](../../planning/roadmap.md)·[`magic-system-mage.md`](../../planning/magic-system-mage.md)·[`enemy-system.md`](../../planning/enemy-system.md))는 실제 코드가 바뀔 때까지 본문을 유지하되, 맨 위 본문 첫머리에 "현재 피벗 기준은 `pivot-roadmap.md`"라는 안내 배너를 붙여 오독을 막는다.

- **대상 3종:** `docs/planning/roadmap.md`, `docs/planning/magic-system-mage.md`, `docs/planning/enemy-system.md`
- **배치 규칙 (`CanonDoc.test.ts` 호환):** 머리말 4요소(`# 제목`, `> 질문`, `- **최초 작성:**`, `- **상태:**`)와 첫 구분선 `---`은 유지하고, **`---` 직후 본문 최상단**에 `> **⚠️ 피벗 전환 안내:** ...` 인용 배너 1블록만 삽입한다.
- **교체 범위 명시:** 각 배너에 [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) 링크와 해당 문서 본문을 교체할 구현 슬라이스(`roadmap.md` → MVP 검증 후, `magic-system-mage.md` → `P-3a`·`P-3e`, `enemy-system.md` → `P-3a`·`P-3c`)를 명시한다.
- **불변식 보호:** 기존 절 번호·제목·앵커를 일절 수정하지 않아 레포 전체 앵커 링크가 깨지지 않게 한다.

### 3.3 구 백로그 대정리 및 불필요 항목 삭제 (4개 파일)

> **쉬운 풀이:** 보관 백로그 3종에서 피벗으로 작업 자체가 의미 없어진 뱀서라이크 전용 항목 30건과 구 UI 진행 기록을 아카이브에 쌓지 않고 바로 삭제한다. 앞으로도 유효한 항목과 4단계 확장 항목(`F167~F171`), 백로그 번호 조회 도구(`F166`)만 깔끔하게 남긴다.

1. **[`docs/development/backlog.md`](../backlog.md):**
   - `## 사용법 / 운영 규칙`(11~49행)은 `BacklogTwoTier.test.ts`와 `next-up.md`의 운영 정본이므로 **구조와 핵심 문구(`next-up.md`·`2KB`·`7개`·`단일 위치`·`origin/main:docs/development/next-up.md`)를 그대로 유지**하되, 아래 두 가지를 정비한다.
     - `완료·승격` 불릿 뒤에 **「전제 소멸·폐기」** 한 줄을 덧붙인다 — "기획·방향 변경으로 작업 자체가 의미 없어진 항목은 아카이브로 옮기지 않고 표에서 바로 삭제한다(이력은 Git과 해당 슬라이스 세션 문서에 남긴다)."
     - 상태 어휘 표의 `이월(v2)`를 **`이월`**(현 단계 밖 확장·출시 후로 미룸)로 단순화하고, 파일 내 기존 `이월(v2)` 상태도 `이월`로 통일한다.
   - 상단 구 `방향 전환(2026-07-02)` 장문 인용 블록(52~61행)을 삭제하고 [`pivot-roadmap.md`](../../planning/pivot-roadmap.md) 포인터 1줄로 대체한다.
   - 절 제목에 붙은 구 로드맵 일정·동결 라벨(`— 이월(v2)`, `(로드맵 11-12주 — 수치 확정 구간)`, `(폴리시 구간 13-15주)`, `v1 완성도 — ... (2026-07-02 신설, v1 새 주력)`)과 `A`·`J` 절 하단의 낡은 안내 인용문(67행·128~130행)을 전부 삭제해 단순 절 제목(`## A. 마법 이펙트`, `## B. 밸런싱`, `## E. 게임필 · 아트`, `## J. 스토리 · 사운드 · 접근성`)으로 정리한다.
   - 피벗으로 의미 없어진 **20건**(`A1`, `A2`, `B3`, `B5`, `B7`, `F33`, `F34`, `F37`, `F40`, `F41`, `F42`, `F48`, `F49`, `F57`, `F64`, `J1`, `J2`, `J3`, `J4`, `J7`)과 하단 `### J4 진행 기록` 블록을 아카이브로 옮기지 않고 표에서 바로 삭제한다(`backlog-archive.md` 미변경).
   - 유지 항목 **26건**(`A4`·`F140`·`F141`·`B1`·`B4`·`B6`·`B8`·`F143`·`F136`·`F144`·`E1`·`F28`·`F32`·`F60`·`F148`·`F66`·`F61`·`F109`·`F110`·`F111`·`F112`·`F131`·`F115`·`J5`·`J6`·`F133`)은 보관 백로그에 남기되, 구 뱀서 맥락이 낡은 표현 3곳(`F32` `P-3d` 개편 시 정리 메모, `F60`의 맵 설명, `F133`의 "레벨업 카드" 언급)만 피벗 화면 기준으로 최소 보정한다.
   - 신규 절 `## P. 피벗 4단계 확장`을 추가하고 **F167~F171** 5건을 등록한다:
     - `F167` (`이월`): 수동 조준 부가 기능 (`D2` — MVP 순수 중앙 고정 자동 시전 검증 후 재검토)
     - `F168` (`이월`): 상점(포션·스킬 초기화) 및 꾸미기/캐릭터 스킨 파이프라인 재검토 (`D11`·북극성 스킨 일관성, 유료 스킨 착수 전 `F109` 선행)
     - `F169` (`이월`): 보스 격파 시 캐릭터 주위 유물 회전 연출 (`D12` — 4단계 아트/스킨 파이프라인 합류)
     - `F170` (`이월`): 인게임 실시간 캘린더 윈도우 폭 변경 (`D16` — MVP는 로비 설정 + 인게임 읽기 전용 표시)
     - `F171` (`이월`): 5~9서클 마법 콘텐츠 & 2구역(일본)·3구역(중국)·2사이클(도깨비 예비) 확장 (`D17`·`D19`·`D20`)
2. **[`docs/development/backlog-implement.md`](../backlog-implement.md):**
   - 피벗으로 의미 없어진 **9건**(`F52`, `F53`, `F1`, `F2`, `F56`, `F12`, `F46`, `F31`, `F36`)을 아카이브로 옮기지 않고 표에서 바로 삭제한다.
   - 상단 `파일에 걸친 항목` 역링크 문단에서 이미 아카이브된 `F8`·`F26`과 이번에 삭제되는 `F64` 언급을 제거하고, `D2` 요약의 `F12` 참조와 `G1` 하단 주석의 `A1` 참조도 함께 정리한다.
   - `## G. 성능 · 스케일 — 이월(v2)`의 `— 이월(v2)` 라벨과 `2026-07-02 방향 전환` 인용문을 제거하고, `F151`·`G1` 상태의 `이월(v2)`도 `이월`로 통일한다.
   - 유효 항목 **58건**(`C1`·`F132`·`F146`·`F147`·`F151`·`D1~D3`·`F4`·`F25`·`F29`·`F47`·`F150`·`F152`·`F15`·`F19`·`F22`·`F5`·`F11`·`F13`·`F17`·`F21`·`F23`·`F45`·`F153~F155`·`F157`·`F6`·`F7`·`F138`·`F139`·`F9`·`F10`·`F98~F100`·`F102`·`F79`·`F113`·`F114`·`F118~F120`·`F122~F130`·`F137`·`F159`·`F160`·`F163`·`G1`)은 그대로 유지한다(`F132` 설명의 레벨업 카드 예시만 로비/정산 라벨 참고 메모 1구절 보강).
3. **[`docs/development/backlog-docs.md`](../backlog-docs.md):**
   - 구 뱀서 UI 완성도(`J4`) 전용인 **1건**(`F83` — `ui-completeness-plan.md` 정본 승격)을 아카이브로 옮기지 않고 표에서 바로 삭제한다.
   - `F165` 행에서 `P-1a`로 이미 해소된 백로그 3종 전체 읽기 부담 언급을 정리하고 잔여 범위(`pr-ready.md` §3 `gbrain-sync.mjs` 직접 명시 및 부분 읽기 지침)로 초점을 맞춘다.
   - `## 문서 검사 도구 — 링크·정본 등재·회귀망` 절 설명 문구("여기 모인 넷은...")를 항목 추가에 맞게 보정하고, 표에 **`F166`**을 신규 등록한다:
     - `F166` (`열림` · `중`): `🔧 pnpm wf id — 백로그 ID 채번·검색·중복 검사 CLI` (`next-up.md` + 보관 3종 + 아카이브 2종 총 6개 파일을 즉시 파싱해 `wf id next [계열]`·`wf id find <ID>`·`wf id check`를 제공하고 `check-docs`에 중복 차단을 연동).
4. **[`docs/development/next-up.md`](../next-up.md):**
   - 머리말에 마스터 로드맵 링크(`../planning/pivot-roadmap.md`)를 1구절 보강하되 UTF-8 크기를 **2,048바이트 이하**로 유지한다.
   - 구현 단계에서는 `§0`의 `P-1b` 상태를 `진행중(pivot-roadmap-cleanup)`으로 갱신하고, `pr-ready` 상태 확정 시 `§0` 표에서 `P-1b` 행을 제거(모든 셀 `—` 플레이스홀더 또는 빈 데이터 행 — `BacklogTwoTier.test.ts`의 `isPlaceholderRow` 계약 준수)하고 실제 완료된 `P-1b` 한 줄만 `backlog-implement-archive.md`에 기록한다. `§1`의 `P-2a` 범위·선행 문구도 `P-1b` 완료에 맞춰 정리한다.

---

## 4. 검증 계획과 위험 요소

### 검증 절차
- **테스트/QA 생략 사유 (`qa-setup`):** `game/**` 및 `.claude/**` 코드 변경이 없는 문서 전용 슬라이스이므로 `pnpm wf skip-test`와 `pnpm wf skip-qa`를 사용한다.
- **정본 선언 및 `git ls-files` 추적 (`implementation` → `verification`):**
  - `DocLinks.test.ts`는 `git ls-files`로 파일 존재를 판정하므로, `docs/planning/pivot-roadmap.md` 생성 직후 스테이징(`git add`) 또는 커밋한 뒤 `pnpm wf verify`를 실행한다.
  - `verification` 단계에서 `pass review` 전 `pnpm wf canon-done docs/planning/pivot-roadmap.md`, `pnpm wf canon-done docs/planning/roadmap.md`, `pnpm wf canon-done docs/planning/magic-system-mage.md`, `pnpm wf canon-done docs/planning/enemy-system.md`를 실행해 상태 파일에 정본 변경을 선언한다.
- **자동 회귀 검증 (`pnpm wf verify`):**
  - `tests/workflow/CanonDoc.test.ts` — 신설 `pivot-roadmap.md` 및 배너 추가 정본 3종의 표준 4요소 머리말·금지 필드·`## 변경 이력` 부재 확인.
  - `tests/logic/DocLinks.test.ts` — 레포 전체 깨진 링크·앵커 0건, 정본 5층의 `sessions/`·`decisions/` 링크 0건, 표시 텍스트=파일명 일치 확인.
  - `tests/logic/DocsReferences.test.ts` — 신규 세션 계획 문서의 머리말 `정본:` 줄 확인.
  - `tests/workflow/BacklogTwoTier.test.ts` — `next-up.md` 2,048바이트 상한, `§0`·`§1` 표 구조·플레이스홀더 규칙, `next-up.md` 및 보관 3종 ID 중복 0건, 운영 정본 핵심 문구 보존 확인.
  - `origin/main` + 워킹트리 기준 `next-up.md`·보관 3종·아카이브 2종 전체에서 `F166~F171` 및 기존 ID 중복 0건 직접 확인.

### 위험 요소와 대응
1. **정본 머리말 가드 위반 위험:** 구 기획 정본 3종에 전환 배너를 `---` 위에 삽입하면 `CanonDoc.test.ts`가 구형 메타 인용구(`> **...:**`)로 차단한다. → **대응:** 반드시 첫 `---` **아래** 본문 최상단에 삽입한다.
2. **정본에서 미추적/세션 경로 링크·상대 경로 오류 위험:** `docs/planning/pivot-roadmap.md`는 `CANON_SCOPE`이므로 `sessions/` 링크나 미추적 `docs/temp/` 링크를 넣으면 `DocLinks.test.ts`가 실패하며, 파일 위치별 상대 경로(`docs/planning/`에서는 `../development/spec/...`, `docs/development/`에서는 `../planning/pivot-roadmap.md`)가 틀리면 깨진다. → **대응:** `pivot-roadmap.md`에는 모든 규칙·수치를 자기완결적으로 서술하고 `sessions/`·`docs/temp/` 링크를 일절 쓰지 않으며, 문서 위치별 상대 경로를 검증한다.
3. **`next-up.md` `§0` 빈 행 파서 오탐 위험:** `BacklogTwoTier.test.ts`의 `isPlaceholderRow`는 모든 셀이 `—`/`없음`/빈칸일 때만 플레이스홀더 행으로 인정한다. → **대응:** `pr-ready`에서 `P-1b`를 비울 때 안내 문구를 셀에 넣지 않고 빈 데이터 행(헤더+구분선만) 또는 `| — | — | — | — | — |` 형식을 사용한다.
4. **백로그 삭제 시 유효 항목 오삭제·중복 위험:** 30건 삭제 과정에서 유지 대상이 함께 지워지거나 신규 ID(`F166~F171`)가 겹칠 수 있다. → **대응:** 구현 완료 직후 `BacklogTwoTier.test.ts`와 유지 건수(게임 26 + 신규 5 = 31건, 코드 58건, 문서 8 + 신규 1 = 9건) 및 `origin/main` ID 중복 검사를 함께 실행해 전수 확인한다.

---

## 5. 독립 코드 리뷰어 선택 (승인 시 확정)

- **권장 리뷰어:** **`gemini` (독립 읽기 전용 서브에이전트)** — 코드 변경 없는 문서·백로그 대정리 슬라이스이며, 정본 규칙(`docs-references.md` §11·`docs-writing-style.md`)과 백로그 30건 삭제·유지 분류의 누락 여부를 레포 파일 대조로 꼼꼼히 검수하기에 적합하다.
- **대안:** **`gpt` (`codex exec`)** — 원하시면 `gpt`로 지정하고 `codex` 실패 시 `gemini` 자동 폴백 경로를 사용한다.
