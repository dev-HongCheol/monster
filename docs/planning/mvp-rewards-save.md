# MVP 보상·장비·세이브·데이터 상세 설계

> 중앙 고정형 MVP(1구역 한국 · 1~4서클)의 보스 드랍, 장비와 유물 슬롯, 20칸 통합 인벤토리, `SaveDataV1` 세이브 계약과 JSON 스키마는 어떻게 되나

- **최초 작성:** 2026-12-27
- **상태:** TARGET DESIGN — F186·F188·F190 보상·세이브·데이터 구현 기준선

---

이 문서는 **정본**이다. 보상·장비·유물·인벤토리·세이브·데이터 스키마 규칙이 바뀌면 새로 만들지 않고 이 문서를 고친다. 변경 경위와 의사결정 맥락은 해당 슬라이스의 세션 문서에 남긴다.

## 1. 소유권 경계와 관련 정본과의 관계

이 문서는 중앙 고정형 마법 디펜스 MVP의 **보스 전용 드랍 풀, 장비·유물 명명과 고정 성능, 7부위+유물 3칸 분리 슬롯, 마법책 포함 20칸 통합 인벤토리와 보상 화면 정리 규칙, `SaveDataV1` 세이브 계약, 신규·확장 JSON 5종 스키마 계약, `F186a1~d` 구현 분할 경계**를 단독 소유한다.

다른 영역의 정본 소유권은 아래와 같이 나눈다.

- [`mvp-combat-economy.md`](mvp-combat-economy.md): 1~4서클 16종 마법, 가변 잔가지, 보조 4종 안전 가드, 본체 5+2 및 도감 SP 경제 공식, 1구역 트랙, 스폰 공식, 이무기 보스전 사양을 소유한다.
- [`pivot-roadmap.md`](pivot-roadmap.md): 피벗 전체 방향, 자산 전환 경계, 단계별 실행 로드맵, 검증 관문을 소유한다.
- [`design-roadmap.md`](design-roadmap.md): UI 해상도, 위계, 시각 규격을 소유한다.

---

## 2. 보스 전용 드랍 원칙, 명명 기준과 1구역 5종 드랍 풀

### 2.1 드랍 출처와 명명·수치 원칙

- **보스 격파 전용 드랍:** 장비, 유물, 마법책을 포함한 모든 아이템 드랍은 일반 요괴 처치가 아니라 **보스 격파 전용**으로만 발생한다.
- **명명 및 구역별 복수 유물 2축:**
  - **장비 (`equipment`):** 판타지 RPG 장르에 어울리는 장비명을 사용한다(예: `참나무 지팡이`, `마력 천 로브`).
  - **유물 (`relic`):** 구역(나라)마다 여러 종의 유물을 보스 드랍으로 배치한다. 유물은 **몬스터 고유 특징에서 유래한 유물**(예: 이무기의 `여의주`)과 **해당 나라의 실제·동화·전설에서 유래한 고유 유물**(예: 한국의 `금관`) 두 축으로 구성한다.
- **보수적 수치 원칙:** 최종 비전에서는 장비 7부위와 유물 3칸(총 10슬롯)에 더해 상위 구역과 조건부 옵션까지 함께 누적된다. 입문 구간인 1구역부터 높은 비율의 배율을 주면 후반 밸런스 여백이 급격히 줄어드므로, 1구역 아이템은 한 자릿수 중심의 보수적이고 안정적인 수치로 출발한다.
- **언어 중립 식별자:** 아이템 ID는 `snake_case` 영구 식별자를 사용하고, 표시명과 설명은 `item.<id>.name`·`item.<id>.desc` 다국어 카탈로그 키로 해석한다.

### 2.2 1구역 보스(`imugi`) 5종 통합 가중 드랍 풀

보스(`imugi`) 격파 시 아래 5종 통합 가중 풀(가중치 합 `100`)에서 **독립 복원 추첨 2회(`dropRolls = 2`)**를 수행한다. 빈손 확률은 `0%`이며, 같은 판에서 동일한 아이템이 2개 나올 수 있다. 중복 아이템 판매 SP는 본체 `spGainLv`와 유물 `spGainBonus` 배율을 적용하지 않는 고정 단가다. 배율을 판매가에 곱하면 재화 증폭 루프가 생기기 때문이다.

| ID (`items.json`) | 표시명 (참고) | 분류 (`itemKind`) | 장착 슬롯 / 축 | 가중치 (확률) | MVP 고정 스탯 / 효과 (전역) | 중복 판매 단가 (고정) |
|---|---|---|---|---:|---|---:|
| `oak_staff` | 참나무 지팡이 | `equipment` | `staff` (판타지 장비) | `30` (`30%`) | 전역 마법 피해 `+5%` (`damageBonus: 0.05`) | `500 SP` |
| `mana_cloth_robe` | 마력 천 로브 | `equipment` | `armor` (판타지 장비) | `30` (`30%`) | 최대 HP `+30`, 방어력 `+2` (`maxHpBonus: 30`, `defenseBonus: 2`) | `500 SP` |
| `yeouiju` | 여의주 | `relic` | 유물 (몬스터 고유) | `15` (`15%`) | 전역 마법 피해 `+8%`, 시전 속도 `+3%`, SP 획득 `+5%` | `1,000 SP` |
| `gold_crown` | 금관 | `relic` | 유물 (한국 고유) | `14` (`14%`) | SP 획득 `+10%`, 최대 HP `+20` | `1,000 SP` |
| `book_flame_pillar` | 마법책: 화염 기둥 | `spell_book` | 소비형 (가방 1칸) | `11` (`11%`) | 1권 소비 시 `flame_pillar` 영구 해금(SP 비용 `0`) | `1,200 SP` |

### 2.3 라운드 시작 스냅샷 보너스 합산 계약 (`computeEquipRelicBonuses`)

라운드 시작 시 MVP 활성 슬롯 화이트리스트(`ACTIVE_GEAR_SLOTS = ['staff', 'armor']`, `ACTIVE_RELIC_SLOTS = [0]`)에 장착된 개체들의 `effects` 중 전역 효과(`condition` 미지정)를 항목별로 단순 합산해 5종 보너스(`damageBonus`, `castSpeedBonus`, `spGainBonus`, `maxHpBonus`, `defenseBonus`)를 산출한다. 비활성 슬롯에 데이터가 존재하더라도 화이트리스트 밖 슬롯은 합산에서 무시한다.

- 공격 세팅 예시(`oak_staff` + `mana_cloth_robe` + `yeouiju`): `equipRelicDmgBonus = 0.13`, `equipRelicCastBonus = 0.03`, `equipRelicSpBonus = 0.05`, `equipRelicMaxHpBonus = 30`, `equipRelicDefenseBonus = 2`.
- 파밍·생존 세팅 예시(`oak_staff` + `mana_cloth_robe` + `gold_crown`): `equipRelicDmgBonus = 0.05`, `equipRelicCastBonus = 0`, `equipRelicSpBonus = 0.10`, `equipRelicMaxHpBonus = 50`, `equipRelicDefenseBonus = 2`.

산출된 보너스는 [`mvp-combat-economy.md`](mvp-combat-economy.md#42-방어력-하한과-라운드-시작-스냅샷-합산식) §4.2의 라운드 시작 스냅샷 공식에 입력해 전투 중 1회 고정한다.

---

## 3. 장비 7부위·유물 3칸 분리 슬롯, 20칸 통합 인벤토리와 보상 화면 정리

### 3.1 스키마 7+3칸 선반영과 MVP 활성 3칸

추후 4단계 확장 시 세이브 마이그레이션 없이 슬롯을 열 수 있도록 스키마에는 장비 7부위(`staff`·`shield`·`helmet`·`armor`·`pants`·`boots`·`gloves`)와 유물 3칸(`[0, 1, 2]`) 전체를 둔다. MVP 1구역에서는 **`staff` · `armor` · `유물 0번`** 3칸만 활성화한다. 미활성 슬롯은 로비 UI에서 잠금 상태로 표시하고 장착 요청을 차단한다.

### 3.2 마법책 포함 20칸 통합 인벤토리 (`itemInventory`)

장비(`equipment`), 유물(`relic`), 마법책(`spell_book`)을 별도 카운터 맵으로 분리하지 않고, 모두 `ItemInstance` 개체로 통합해 `itemInventory`(상한 `MAX_ITEM_INVENTORY = 20`, 데이터 상수)에 **1개(1권)당 1칸**씩 보관한다. 장착 슬롯은 인벤토리 20칸과 공간을 분리한다.

- **장착:** 미장착 장비나 유물을 `itemInventory`에서 꺼내 빈 활성 슬롯으로 이동한다(인벤토리 칸 수 `-1`). 마법책(`spell_book`)은 장착할 수 없다.
- **교체(swap):** 대상 슬롯에 이미 개체가 장착되어 있으면 `itemInventory`가 20칸 가득 찬 상태에서도 기존 장착 개체와 새 개체를 원자적으로 맞바꾼다(인벤토리 칸 수 변화 없음).
- **해제:** 장착 슬롯의 개체를 `itemInventory`로 되돌린다. 인벤토리가 이미 20칸이면 해제를 차단하고 `"인벤토리 공간 부족"` 안내를 표시한다.
- **마법책 사용(영구 해금):** 로비 `[마법 서재]`에서 `flame_pillar` 해금을 누르면 `itemInventory`에서 `itemId === 'book_flame_pillar'` 개체 1건(`uid`)을 삭제(인벤토리 칸 수 `-1`)하고 `unlockedSpellIds`에 `'flame_pillar'`를 원자적으로 등록한다. 한 번 해금된 마법은 이후 다른 아이템을 버리거나 팔아도 다시 잠기지 않는다.
- **로비 판매 대 버리기(`0 SP`):** 로비 인벤토리에서 미장착 개체를 **판매**하면 고정 단가 SP(`500 / 1,000 / 1,200 SP`)를 지급하고 삭제한다. **버리기**는 `0 SP` 폐기(SP 미지급)로 처리한다. 장착 중인 장비와 유물은 직접 판매하거나 버릴 수 없으며, 먼저 해제하거나 다른 개체로 교체해야 한다.

### 3.3 보스 처치 후 보상 화면 정리 (자동 미획득 없음)

가방이 가득 찼다는 이유로 희귀 보상이 자동으로 증발하는 일을 막기 위해, 자동 폐기(미획득) 규칙을 두지 않는다.

1. 보스 격파 시 추첨된 보상 2개는 `SaveDataV1.pendingBossDrops`에 먼저 저장한 뒤 보상 화면(`ResultController`, `F190`)에 표시한다.
2. 플레이어는 보상 화면에서 아래 두 가지 정리 조작을 자유롭게 조합한다. 두 조작 모두 **`0 SP` 폐기**로 처리한다(제값 판매는 로비 인벤토리 역할로 남겨 두어 출격 전 가방 정리 동기와 향후 가방 확장 가치를 보존한다).
   - **보상 목록(`pendingBossDrops`)**에서 일부 또는 전체를 선택해 버리기
   - **보유 인벤토리(`itemInventory`)**에서 보관 중인 개체를 선택해 버리기 *(장착 슬롯 개체는 보호)*
3. `(남은 기존 인벤토리 수 + 남은 보상 수) <= 20` 조건을 만족하면 `"보상 수령 확정"` 버튼이 활성화된다. 확정 시 남은 보상을 `itemInventory`에 합치고 `pendingBossDrops`를 비운다. 인벤토리 여유가 충분한 상태에서도 원하면 보상 일부나 전체를 버린 뒤 확정할 수 있다.
4. **비정상 종료 복구:** 보상 정리 도중 브라우저를 새로고침하거나 닫았다가 다시 열면 `pendingBossDrops.length > 0`을 감지해 보상 정리 화면을 복원하고, 수령 확정 전까지 다음 라운드 출격을 막는다. 이 장치로 새로고침으로 보상이 사라지거나 보상을 무한 재추첨하는 문제를 원천 차단한다.

---

## 4. 세이브 계약 (`SaveDataV1`), 원자성 불변식과 `StorageAdapter`

### 4.1 `SaveDataV1` 타입 계약

정식 세이브 키는 `monster_save_v1`, 손상 세이브 백업 키는 `monster_save_v1_corrupt_backup`이다. MVP에서 쓰지 않는 강화 재료(`enhanceMaterials`)와 아이템 강화 레벨(`ItemInstance.level`) 필드는 빈 더미 계약을 피하기 위해 제외하고, 4단계 도입 시 선택적(optional) 필드와 기본값 해석으로 세이브 마이그레이션 없이 확장한다.

```ts
export type GearSlot =
  | 'staff'
  | 'shield'
  | 'helmet'
  | 'armor'
  | 'pants'
  | 'boots'
  | 'gloves';

export interface ItemInstance {
  uid: string;
  itemId: string;
  itemKind: 'equipment' | 'relic' | 'spell_book';
  // 4단계(F197) 도입 시 선택 필드 확장: level?: number (미지정 시 기본 1)
}

export interface SaveDataV1 {
  version: 1;
  sp: number;
  highestUnlockedZone: number;                // 초기 1, 1-10 100마리 돌파 시 보스 무관 2 저장
  highestUnlockedTrackIndex: number;          // 초기 0 (1-1), 1-5 돌파 시 5 (1-6), 1-10 돌파 시 10 (2-1)
  clearedBossIds: string[];                   // 최초 격파 보스 ID 목록 (예: ['imugi'])
  unlockedSpellIds: string[];                 // 영구 해금 마법 ID 목록 (초기 ['fire_bolt'])
  spellSubLevels: Record<string, Record<string, number>>; // 허용 잔가지 키 -> Lv.0..5
  equippedSpellIds: string[];                 // 메모라이즈 장착 마법 ID 목록 (초기 ['fire_bolt'])
  bodyUpgrades: {
    maxHpLv: number;                          // 0..20
    defenseLv: number;                        // 0..20
    spGainLv: number;                         // 0..20
    attackLv: number;                         // 0..20
    castSpeedLv: number;                      // 0..20
    capacityBreakLv: number;                  // 스키마 0..20 (MVP 구매 상한 0..7)
    slotBreakLv: number;                      // 0..2
  };
  equippedGear: Record<GearSlot, ItemInstance | null>; // MVP 활성: staff, armor
  equippedRelics: [ItemInstance | null, ItemInstance | null, ItemInstance | null]; // MVP 활성: [0]
  itemInventory: ItemInstance[];              // 장비·유물·마법책 통합 보관 (최대 20칸, 1개/1권당 1칸)
  pendingBossDrops: ItemInstance[];           // 보상 화면 미확정 드랍 대기열 (수령 확정 후 [])
  codex: {
    checkpointTrackIndex: number;             // 선택 출격 체크포인트 (실존 & <= highestUnlockedTrackIndex; MVP: 0 또는 해금 후 5)
    zoneCompressionLevels: Record<string, 0 | 1 | 2 | 3>; // 구역 ID 문자열 -> 0..3 (보스 격파 후 개방)
    enemyWeightLv: Record<string, number>;    // 적 ID -> 0..10
    enemySpDropLv: Record<string, number>;    // 적 ID -> 0..10
  };
  lastCommittedRoundId: string | null;        // 재진입 중복 정산 차단용 멱등 키
  // 4단계(F197) 도입 시 선택 필드 확장: enhanceMaterials?: Record<string, number>
}
```

### 4.2 원자성 10대 불변식과 `StorageAdapter` 웹 안전 폴백

1. **전역 `uid` 유일성:** `equippedGear`, `equippedRelics`, `itemInventory`, `pendingBossDrops` 네 컬렉션에 존재하는 모든 개체의 `uid`는 저장소 전체에서 유일하다. 파싱 시 중복 `uid`가 발견되면 결정론적 복구 없이 손상 데이터(`duplicate_uid`)로 엄격 거부해 동일 개체 복제를 차단한다. `importSaveString()`은 현재 세이브를 보존한 채 거부하고, `StorageAdapter.load()`는 원본 백업 후 초기화와 경고를 수행한다.
2. **20칸 만석 교체·해제 경계:** 교체(`swap`)는 만석에서도 원자적으로 성공하고, 해제(`unequip`)는 `itemInventory.length >= 20`일 때 실패한다.
3. **2단계 보상 정산과 자동 미획득 차단:** 보스 격파 정산(`commitRound`)은 SP·해금·`clearedBossIds`와 추첨된 `pendingBossDrops`를 원자적으로 저장한다. 보상 확정(`resolvePendingDrops`)은 버리기(`0 SP`) 선택을 반영한 뒤 `(남은 인벤토리 수 + 남은 보상 수) <= 20`일 때만 `itemInventory`에 합치고 `pendingBossDrops`를 비운다. `pendingBossDrops`가 비어 있지 않으면 다음 라운드 출격을 차단한다.
4. **마법책 1권 1칸 통합과 원자적 해금:** `itemKind === 'spell_book'`은 `itemInventory`에 1권당 1칸으로 보관하며 장착 슬롯에 넣을 수 없다. 최초 마법 해금 시 `itemInventory`에서 해당 `uid` 1건 삭제와 `unlockedSpellIds` 등록을 하나의 원자적 상태로 커밋한다.
5. **단일 정산 멱등성 (`lastCommittedRoundId`):** 같은 `roundId`로 `SaveManager.commitRound`가 재호출되면 SP·해금·`clearedBossIds`·`pendingBossDrops` 추첨을 다시 수행하지 않고 `{ committed: false, save: currentSave }`를 반환하는 중복 지급 방지(no-op)로 처리한다. 직전 정산 결과의 별도 영속 스냅샷은 두지 않으며, 수령 확정 전에는 남아 있는 `pendingBossDrops`로 보상 정리 화면을 복원하고 수령 확정 뒤나 새로고침 이후 재호출에서는 현재 세이브 상태를 그대로 돌려준다.
6. **비활성 슬롯 화이트리스트 무시:** 파싱과 스냅샷 계산에서 `ACTIVE_GEAR_SLOTS`·`ACTIVE_RELIC_SLOTS` 밖 슬롯의 효과는 합산하지 않으며, 로비 장착 요청도 거부한다.
7. **잔가지·스탯·장착 마법 범위 검증:** `spellSubLevels`는 등록된 마법 ID와 해당 마법의 허용 `subUpgrades` 키, 정수 `0..5`만 허용한다. `bodyUpgrades`, `enemyWeightLv`, `enemySpDropLv`, `equippedSpellIds`(해금 여부·슬롯 수·용량 상한·중복 금지)도 파싱과 갱신 시 함께 검증한다.
8. **구역별 도감 압축 선행 검증:** `zoneCompressionLevels[zoneId]`는 해당 구역의 `bossId`가 `clearedBossIds`에 포함되어 있을 때만 `1..3` 구매 및 런타임 적용을 허용한다(미격파 구역은 `0`으로 강제).
9. **보스 무관 `2-1` 해금 기록과 출격 체크포인트 검증 분리:** `1-10` 100마리 돌파 시 종료 경로(승리·사망·시간 만료·타임아웃)와 무관하게 `highestUnlockedTrackIndex = 10`과 `highestUnlockedZone = 2`를 커밋한다. 실제 출격 시작점(`codex.checkpointTrackIndex`)은 `zone-tracks.json`에 실존하고 `checkpointTrackIndex <= highestUnlockedTrackIndex`를 만족하는 체크포인트(MVP에서는 `0`, 그리고 `1-5` 돌파 후 `5`)로만 허용하며, `2-1`은 해금 기록만 유지한다.
10. **웹 입력·스토리지 신뢰 경계 (`SaveLogic` · `StorageAdapter`):** Import 문자열과 `serializeSaveData` 직렬화 결과는 UTF-8 최대 `64KiB(65,536B)` 상한을 두고, 비재귀 중첩 깊이 상한(`32`)과 `__proto__`·`constructor`·`prototype` 키 오염을 차단한다. 식별자 문자열은 `64`자 이하, `pendingBossDrops`는 `10`칸 이하로 제한하며 `commitRound` 직전에도 `64KiB` 상한을 검증해 잘못된 세이브가 스스로 저장돼 깨지는 일을 막는다. 운영 파싱·내보내기·가져오기·커밋은 준비된 카탈로그(`ISaveValidationCatalog`)를 필수로 받으며 미준비 상태는 손상과 분리된 `catalog_not_ready`로 반환한다. v1 웹 빌드는 크로스-오리진 iframe 환경에서 `localStorage` getter·메서드 접근이나 읽기·쓰기가 `SecurityError`나 `QuotaExceededError`를 던질 수 있으므로, `StorageAdapter`는 예외 발생 시(예외 객체 속성 접근 실패 포함) 크래시 없이 메모리 모드로 자동 전환하고 로비와 정산 상단에 저장 불가 경고 배너용 상태 코드를 제공한다. `quota_exceeded`와 일시 `storage_error` 폴백(생성 시 일시 탐색 오류 포함)은 후속 `load()`/`save()`에서 재탐색·재시도로 자동 해제하고, `security_error`와 저장소 부재(`unavailable`)는 현재 실행 동안 메모리 모드로 고정한다. 파싱이나 스키마 검증에 실패한 문자열은 손상 데이터를 `monster_save_v1_corrupt_backup` 백업 키에 먼저 저장하고 성공했을 때만 세이브 키(`monster_save_v1`)를 초기 `SaveDataV1`로 초기화한다(백업 실패 시 기존 세이브 덮어쓰기를 차단하고 후속 `save()`에서 백업 저장을 먼저 재시도한다). 최초 `getItem` 예외 또는 일시 탐색 실패로 기존 저장 데이터 존재 여부를 확인하지 못한 상태에서는 후속 `save()`의 덮어쓰기를 차단하고, 저장소에 반영되지 않은 최신 메모리 변경이 있을 때 `load()`를 다시 호출하면 이전 저장본으로 되돌리지 않고 메모리 사본을 우선 반환한다. `catalog_not_ready`는 손상이 아니므로 사전 준비 검사 실패 시에는 저장소 읽기를 생략하고, 실제 저장된 세이브 파싱 중 카탈로그 콜백 오류가 발생한 경우에도 백업·초기화를 실행하지 않으며 기존 읽기 보호 상태를 유지한다. `save()`는 `serializeSaveData`·필수 필드/유한 숫자 검증·복사 실패 시 기존 메모리 사본과 저장된 세이브·폴백 상태를 바꾸지 않는다. 로비 설정 패널에는 스키마 검증이 포함된 Export/Import 기능을 기본 제공한다.

---

## 5. 신규·확장 JSON 5종 스키마 계약과 참조 무결성

> 전투·경제·스폰·보스의 구체 수치는 [`mvp-combat-economy.md`](mvp-combat-economy.md)가 단독 소유한다. 아래 계약은 파일 경계, 필드 타입, 필수 여부, 교차 참조 무결성만 정의한다.

1. **`spells.json` (확장·전면 개편 — `F186b2a`):** 1~4서클 16종(`ISpellData[]`). `id`, `category`, `circle`(`1..9`), `memorizeCost`, `unlockSpCost`, `requiredSpellBookId?`, `pattern`(`directional`·`pierce`·`moving_orb`·`nova`·`orbit`·`beam`·`targeted_drop`·`storm_zone`·`chain`·`support_passive`), `roleTags?`, `subUpgrades`(허용 잔가지 키 배열), `ignoreProjectilePenalty?`, `multiHitFollowupRatio?`, 패턴별 및 보조 마법 파라미터 블록을 담는다. 표시명은 `spell.<id>.name` 키를 사용한다.
2. **`enemies.json` (확장·수치 튜닝 — `F186c`):** 12종(`IEnemyData[]`, 일반 10종 + 보스 `imugi` + 2사이클 예비 `dokkaebi`). 기존 `xpDrop` 필드를 `spDrop`으로 전환하고 중앙 고정 환경 수치를 반영한다.
3. **`zone-tracks.json` (신규 — `F186c`):** 구역 단위 배열(`IZoneTrackData[]`). `zoneId`, `nameKey`, `bossId`, `roundDurationSec?`(추후 구역별 타이머 이관 대비 예약, 생략 시 `player.json` 값으로 폴백), `checkpointInterval`, `compressionWidths`, `compressionCosts`, `spawnConfig`(초기·기본·하한 간격, 시간·구간 기울기, 이전 블록 가중치 배율, 일반·보스 관문 목표 최소 확률, `maxEnemies`), `tracks`(`trackIndex`, `enemyId`, `unlockKills`, `baseWeight`, `unlocksNextZoneId?`)를 담는다. 기존 `spawn-table.json`은 `F189` 본편 연결 전까지 호환을 유지한다.
4. **`bosses.json` (신규 — `F186c`):** 보스 단위 배열(`IBossData[]`). `bossId`, `zoneId`, `enemyId`, `hp`, `timeLimitSec`, `baseSpReward`, `spScaleEnemyId`, `cameraOffset`, `bossPos`, `marginInvariants`(`minLeftMarginPx`, `minRightMarginPx`), `weakPoint`(`id`, `bodyPartRef`, `relativeOffset`, `collisionRadius`, `clickRadius` — `F186c`에서는 임시 수치로 두고 `F189` 거대 보스 스케일에 맞춰 확정, 노출 주기·충전·HP·파쇄 비율·그로기·실패 강공격·방어 관통), `rightMobSpawn`(`maxCount`, `intervalSec`, `spDropEnabled`, `spawnX`, `spawnYMin`, `spawnYMax`), `ccResistance`, `dropRolls`, `dropPool`(`{ itemId, weight }[]`)을 담는다.
5. **`items.json` (신규 — `F186d`):** 장비·유물·마법책을 하나로 통합한 아이템 카탈로그 배열(`IItemData[]`). 필드 구성은 `id`, `nameKey`, `descKey`, `itemKind: 'equipment' | 'relic' | 'spell_book'`, `gearSlot?: GearSlot`(`equipment` 필수), `relicOrigin?: 'monster' | 'region'`(`relic` 분류 태그), `zoneId?: number`, `sellSp: number`(고정 판매가), `unlocksSpellId?: string`(`spell_book` 필수), `effects?: IItemEffect[]`이다.

### 5.1 조건부 옵션 무파괴 확장 계약 (`IItemEffect`)

추후 마법 종류(속성·특정 마법)별, 근접·원거리·보스 귀신 여부별 조건부 옵션을 스키마 변경 없이 추가할 수 있도록 `effects[]` 배열과 선택적 `condition` 구조를 사용한다. MVP 1구역 아이템은 `condition`을 생략한 전역 효과만 사용한다.

```ts
export type ItemStatType =
  | 'damageBonus'
  | 'castSpeedBonus'
  | 'spGainBonus'
  | 'maxHpBonus'
  | 'defenseBonus';

export interface IItemEffectCondition {
  spellCategory?: SpellCategory;                  // 추후 확장: 화염·얼음·번개·보조 마법 한정
  spellId?: string;                               // 추후 확장: 특정 마법 한정
  enemyCombatType?: 'melee' | 'ranged' | 'boss';  // 추후 확장: 근접·원거리·보스 귀신 한정
}

export interface IItemEffect {
  stat: ItemStatType;
  value: number;
  /** 생략 시 전역 적용(MVP). 추후 마법 종류별·적 유형별 조건부 옵션으로 무파괴 확장 */
  condition?: IItemEffectCondition;
}
```

### 5.2 교차 참조 무결성 검사 (단위 테스트 강제)

- `bosses.json.dropPool[].itemId`는 모두 `items.json`에 존재해야 한다.
- `items.json`의 `spell_book` 항목 `unlocksSpellId`와 `spells.json`의 `requiredSpellBookId`는 서로 1:1로 일치해야 한다.
- `zone-tracks.json.bossId`는 모두 `bosses.json`에 존재해야 한다.
- `zone-tracks.json.tracks[].enemyId`는 모두 `enemies.json`에 존재해야 한다.
- 기본 시작 마법(`fire_bolt`)은 `unlockSpCost === 0`이고 `requiredSpellBookId`가 없어야 한다.

---

## 6. `F186a1~d` 구현 분할 경계와 후속 핸드오프

단일 PR 크기를 제한하고 테스트와 스키마를 안전하게 잠그기 위해 `F186`은 아래 7개의 직렬 하위 슬라이스로 분할해 구현한다.

| 하위 슬라이스 | 소유 모듈 및 JSON | 핵심 단위·회귀 테스트 | 선행 |
|---|---|---|---|
| **`F186a1`** | `GameTypes.ts`(세이브·아이템·조건부 효과 타입), `SaveLogic`, `PlayerDamageLogic.applyDefense` | 세이브 초기 생성·안전 직렬화(`serializeSaveData`)·파싱·원자성 불변식(전역 `uid` 중복 엄격 거부·`catalog_not_ready` 분리·ID `64`자/대기열 `10`칸/커밋 전 `64KiB` 상한·깊이 `32`·`__proto__` 차단·`spell_book` 통합·해금/출격 체크포인트 검증·`lastCommittedRoundId` 멱등 no-op), 방어력 양수 피해 최소 하한([`mvp-combat-economy.md`](mvp-combat-economy.md#42-방어력-하한과-라운드-시작-스냅샷-합산식) §4.2) | `F185b` |
| **`F186a2`** | `StorageAdapter` | `SecurityError`/`QuotaExceededError` 메모리 폴백 및 회복 정책, 손상 세이브 백업(`monster_save_v1_corrupt_backup`)과 데이터 유실 방지 상태 머신(미백업·미확인·저장소 미반영 메모리 우선), `catalog_not_ready` 백업 차단, `serializeSaveData` 실패 시 상태 불변 | `F186a1` |
| **`F186b1`** | `GameTypes.ts`(독립 `IGrowthSpellData`·`SpellSupportConfig`·스냅샷 타입, 기존 `ISpellData` 무변경), `GrowthStatLogic` | SP 비용 7종·도감 압축 구매 자격 분리, 메모라이즈 상한·서클 결계 해금·엄격 `buildSaveSpellCatalog`, 발사체 페널티(`B1`)·`fireball` 면제(`B8`)·후속탄/폭발 비율·시전당 CC 기록, 도감 포함 라운드 스냅샷·정수 비율 SP 반올림, 보조 4종 안전 가드([`mvp-combat-economy.md`](mvp-combat-economy.md#2-14서클-16종-마법과-가변-잔가지) §2·§3) | `F186a2` |
| **`F186b2a`** | `spells.json`(16종 개편), `GameTypes.ts`(`ISpellData` 통합·구 카드 타입 6종 제거), `EnhancementLogic` 제거, `SpellPatternLogic`(미구현 7종 차단), `DebugEnhancementSeed`·`GrowthStatProvider`·`SpellCaster`·실험실·결과 화면·i18n 전환 | `spells.json` 16종 128조합 직결, 미구현 패턴 7종 발사 차단, `card.*_upgrade.*`·구 카드 타입 AST 가드 정리, 연동 테스트 전환 | `F186b1` |
| **`F186b2b`** | `LoadoutLogic`·`HudController`(8슬롯 동적 확장), `FireSchedulerLogic`(잔여 쿨다운 조회·차감), `Projectile` 단일 명중 시전별 공유 상태(`multiHitDamageRatio`·`markCastStatusTarget`), `magic-system-mage.md` 정본 교체 | 8슬롯 상한 토글, 잔여 쿨다운 차감 회귀, 동일 적 후속탄 15%·시전당 1회 CC 추첨 실연결, 백로그 `B1`·`B8` 종료 | `F186b2a` |
| **`F186c`** | `CalendarSpawnLogic`, `BossEncounterLogic`, `StatusEffectLogic.canEnemyAct`, `enemies.json`(튜닝·`spDrop`), `zone-tracks.json`, `bosses.json` | 5구간 체크포인트·구역별 보스 격파 후 압축·가중치 감쇠 및 최소 확률·스폰 간격, 보스 타이머·부위 약점 파괴/그로기·우측 잡몹 SP 차단·동시 프레임 승패 우선순위([`mvp-combat-economy.md`](mvp-combat-economy.md#5-1구역-트랙-스폰-공식과-이무기-보스전) §5) | `F186b2b` |
| **`F186d`** | `BossRewardLogic`, `ItemInventoryLogic`, `items.json`(5종·`effects[]`), `DataManager` 신규 JSON 로드·교차 무결성 검증, `PivotRoundLoop.integration.test.ts` | 보스 전용 5종 통합 가중 풀 2회 추첨(빈손 `0%`), 20칸 통합 인벤토리(`spell_book` 1권 1칸)·원자적 교체·해제 차단·보상 화면 `0 SP` 선택 버리기와 `resolvePendingDrops` 2단계 정산·새로고침 복구, 마법책 소비 영구 해금, `1-1→1-10→이무기→드랍→보상정리→커밋→재출격` 종단간 통합 시뮬레이션 | `F186c` |

`F186a1 → F186a2 → F186b1 → F186b2a → F186b2b → F186c → F186d → F187`(Fun Gate) 직렬 완주 뒤, Fun Gate 통과 시 **3병렬 레인**(`F188 menu.scene` · `F189 main.scene combat` · `F190 result.scene`)으로 분기하고 합류 후 `F191`에서 MVP를 마감한다.

---

## 7. 기각된 대안

- **1구역 유물 `100%` 확정 드랍 및 임시 명칭 `비전서: 용염 폭발`** (2026-12-26 반전) — 전 항목 통합 가중 랜덤 추첨(2회, 빈손 `0%`)과 4서클 `마법책: 화염 기둥`으로 교체
- **MVP 강화 재료(`이무기의 비늘`) 및 유물 강화(`Lv.1~5`) 포함** (2026-12-26 4단계 이월) — MVP 복잡도를 줄이기 위해 `F197`로 분리하고 `SaveDataV1` 필수 필드에서 제거
- **장착 개체와 인벤토리 20칸 공유** (2026-12-26 기각) — 장착 슬롯과 가방 공간을 분리해야 20칸 만석에서도 원자적 교체(`swap`)가 가능하고 장착 중 직접 판매 사고를 막기 쉬움
- **별도 `spellBooks` 카운터 맵으로 가방과 분리 보관** (2026-12-27 반전) — 마법책도 `ItemInstance` 1권당 1칸으로 `itemInventory` 20칸에 통합해 보관·정리 규칙을 단일화
- **20칸 만석 시 초과 보상을 자동 폐기(미획득) 또는 자동 SP 환산** (2026-12-27 반전) — 희귀 보상이 가방 만석으로 증발하는 문제를 막고 보상 화면에서 보상·기존 인벤토리 선택 `0 SP` 버리기(`pendingBossDrops` 2단계 정산)로 직접 정리하도록 변경
- **보상 화면 버리기 시 판매와 동일하게 SP 지급** (2026-12-27 기각) — 제값 판매는 로비 인벤토리 역할로 두고 보상 화면 정리는 `0 SP` 폐기로 분리해 출격 전 가방 정리 동기와 향후 가방 확장 가치를 보존
- **1구역 입문 아이템 고배율 `%` 스탯(`+8%` / `+15%` / `+25%`) 및 플랫 `statBonuses` 객체 고정** (2026-12-27 반전) — 10슬롯(장비 7+유물 3)과 상위 구역·조건부 옵션 확장을 고려해 한 자릿수 중심 보수적 수치와 `effects[]`+`condition?` 구조로 전환
- **`SaveDataV1`에 미사용 `enhanceMaterials`·`ItemInstance.level` 필수 예약 필드 유지** (2026-12-26 기각) — MVP 전체 기간 죽은 계약을 없애고 4단계 도입 시 선택 필드와 기본값 해석으로 무파괴 확장
- **`relics.json`·장비·마법책 JSON 개별 파일 분리** (2026-12-27 기각) — 파일명과 내용 불일치 및 `DataManager` 병렬 로드 분산을 피하기 위해 `items.json` 단일 카탈로그로 통합
