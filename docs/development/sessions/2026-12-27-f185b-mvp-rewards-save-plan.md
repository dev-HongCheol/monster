# F185b MVP 보상·장비·세이브·JSON 정본 신설 및 로드맵·백로그 정합화 계획

- **작성일:** 2026-12-27
- **브랜치:** `feat/f185b-mvp-rewards-save`
- **상태:** 구현 완료 — `verification` 진행 중 (1차 GPT 리뷰 지적 수정 반영)
- **대상 항목:** `F185b` (MVP 보상·장비·세이브·JSON 스키마 정본 신설 + 로드맵·백로그 정합화 — `F185` 2분할 2/2, 선행 `F185a` 머지 완료)
- **정본:** [`planning/mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) · [`planning/pivot-roadmap.md`](../../planning/pivot-roadmap.md) · [`planning/mvp-combat-economy.md`](../../planning/mvp-combat-economy.md) — MVP 보스 드랍·장비/유물·`SaveDataV1`·JSON 5종 정본을 신설하고 피벗 마스터 로드맵과 전투·경제 정본 포인터를 정합화한다
- **독립 코드 리뷰어:** `gpt` 확정 (`node .claude/workflow.mjs set-reviewer gpt` 기록 완료)

---

## 1. 문제, 목표 및 대안 비교

### 1.1 해결하려는 문제

선행 슬라이스 `F185a`(PR #171)에서 전투·마법 16종·본체/도감 SP 경제·1구역 트랙·이무기 보스전 정본([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md))을 확정하고 `main`에 병합했다. 그러나 `F186`(순수 코어·데이터 구현)에 착수하기 위해 필요한 나머지 절반의 상세 설계와 기존 정본 정합화가 아직 남아 있다.

1. **보스 전용 드랍, 명명 원칙, 5종 드랍 풀 및 조건부 옵션 확장 구조 부재:** 모든 아이템이 보스 격파 전용으로만 드랍된다는 원칙, 판타지 RPG 장비명(`참나무 지팡이`·`마력 천 로브`)과 구역별 복수 유물 2축(몬스터 고유 유물 `여의주` + 나라 고유 유물 `금관`), 10슬롯(장비 7부위 + 유물 3칸)과 상위 구역 확장을 감안한 보수적 스탯 기준, 추후 마법 종류별·근접/원거리 귀신별 조건부 옵션을 무파괴 수용하는 `items.json` 스키마가 정본 문서에 아직 기록되지 않았다.
2. **인벤토리 20칸 통합 및 보상 화면 선택 정리(자동 미획득 없음) 계약 부재:** `spell_book`도 장비·유물과 동일하게 1권당 1칸으로 20칸 인벤토리에 카운트하고, 보스 처치 후 보상 화면에서 공간이 부족하면 보상 중 일부·전체 버리기(`0 SP`)와 기존 인벤토리 선택 버리기(`0 SP`)로 직접 정리해 수령하는 2단계 원자적 정산(`pendingBossDrops`) 계약을 잠가야 한다.
3. **`SaveDataV1` 원자성 및 JSON 5종 스키마 계약 부재:** `F185a`에서 확정된 구역별 독립 도감 압축(`zoneCompressionLevels`), 기본 시작 마법 `fire_bolt`, 키 기반 가변 잔가지(`spellSubLevels`), 보스 격파와 무관한 `2-1` 체크포인트 개방, 미사용 필드(`enhanceMaterials`·`level`) 제거 및 4단계 옵셔널 확장, `lastCommittedRoundId` 단일 정산 멱등성 등을 반영한 정식 `SaveDataV1` 타입과 신규·확장 JSON 5종 스키마 계약이 필요하다.
4. **기존 로드맵과 백로그의 구 규칙 잔존:** [`pivot-roadmap.md`](../../planning/pivot-roadmap.md)와 [`backlog.md`](../backlog.md)에 여전히 임시 명칭(`비전서: 용염 폭발`), 유물 `100%` 확정 드랍, MVP 강화 재료(`이무기의 비늘`)·유물 강화(`Lv.1~5`), 고정 3갈래 잔가지 튜플(`[number, number, number]`), 자유 시작점 도감 압축(`전체→6→5→4종`), 보스 격파 필수 구역 해금 서술이 남아 있다. 이 불일치를 정리하지 않으면 `F186`~`F191` 구현 시 어느 문서를 기준으로 삼아야 할지 혼선이 생긴다.

### 1.2 대안 비교와 채택

| 대안 | 구성 | 장점 | 단점 | 채택 |
|---|---|---|---|---|
| **A. 신규 정본 1개(`mvp-rewards-save.md`) + `items.json` 통합(`effects[]`) + 로드맵·백로그 일괄 정합화** | 보스 5종 드랍·장비/유물 명명 및 보수 수치·20칸 통합 인벤토리/보상 화면 정리·`SaveDataV1`·JSON 5종·`F186a~d` 분할을 신규 정본에 모으고, `pivot-roadmap.md`·`mvp-combat-economy.md`(포인터 3곳)·`backlog.md`를 한 슬라이스에서 정합화 | `F185a`와 두 축 정본이 완결되고, `items.json`의 `effects[]`+`condition?` 구조로 추후 마법/적 조건부 옵션을 무파괴 확장할 수 있으며 문서 4~5개 단일 PR로 검수 부담이 적다 | `pivot-roadmap.md`의 구 `relics.json` 파일명 표기를 `items.json`으로 함께 정정해야 한다 | **채택** |
| **B. 신규 정본 없이 `pivot-roadmap.md` 본문에 상세 스키마 전부 확장** | 별도 정본을 만들지 않고 로드맵 문서에 드랍 표·`SaveDataV1`·JSON 5종을 모두 삽입 | 파일 수가 1개 줄어든다 | 마스터 로드맵 문서가 과도하게 비대해지고, 전투 상세 정본(`mvp-combat-economy.md`)과 층위가 어긋나며 이후 구현 시 불필요한 문맥을 매번 읽게 된다 | 기각 |
| **C. `relics.json` 파일명 유지 + 플랫 `statBonuses` 객체 고정** | 기존 `relics.json` 이름과 5개 플랫 숫자 필드를 유지 | 초안 명칭을 바꾸지 않아도 된다 | 장비·유물·마법책 통합 내용과 파일명이 어긋나고, 추후 마법 종류별·근접/원거리 귀신별 조건부 옵션 도입 시 스키마를 다시 뜯어고쳐야 한다 | 기각 |

- **기존 3단 리뷰 자산 재활용 및 2026-12-27 사용자 확정 반영:** 로컬 브랜치 `feat/f185-mvp-core-design`(커밋 `9ea8e57`)에 보존된 CEO(`CEO-D3`)·Eng(`ENG-D1`·`ENG-D3`)·Codex(`CDX-D1`) 리뷰 원장을 기반으로 하되, `F185a` 확정 조정(구역별 독립 도감 압축, 거대 보스 상대 오프셋 부위 약점, 장판 틱 비중첩, `sages_eye` 순차 쿨감, `arcane_mark` 증폭)과 2026-12-27 사용자 최종 협의 사항(보스 전용 드랍, 판타지 장비명 + 구역별 복수 유물 2축, 5종 풀 보수적 스탯, `effects[]` 조건부 확장 구조, `spell_book` 1권 1칸 통합, 보상 화면 선택 `0 SP` 버리기 및 자동 미획득 없음)을 단일 기준선으로 통합한다.

### 1.3 성공 기준

1. 신규 기획 정본 [`docs/planning/mvp-rewards-save.md`](../../planning/mvp-rewards-save.md)가 표준 4요소 머리말, 소유권 경계, 보스 전용 드랍·명명 원칙, 1구역 5종 통합 가중 드랍 풀과 보수적 고정 스탯/판매가, 장비 7부위+유물 3칸 분리 슬롯, 마법책 포함 20칸 통합 인벤토리 및 보상 화면 `0 SP` 정리 규칙(자동 미획득 없음), `SaveDataV1` 계약(`pendingBossDrops` 포함)과 원자성 10대 불변식, `StorageAdapter` 웹 안전 폴백, JSON 5종 스키마 계약(`items.json`의 `effects[]`+`condition?` 포함), `F186a~d` 분할 경계, 최하단 `## 기각된 대안`을 빠짐없이 갖춘다.
2. [`docs/planning/pivot-roadmap.md`](../../planning/pivot-roadmap.md)에서 구 임시 명칭(`비전서: 용염 폭발`), `100%` 확정 드랍, MVP 강화 재료(`이무기의 비늘`)·유물 강화(`Lv.1~5`), 고정 3갈래 잔가지 튜플, 자유 시작점 `전체→6→5→4종` 압축, 보스 격파 필수 구역 개방 서술, 구 `SaveDataV1` 코드 블록 중복이 제거되고, 두 상세 정본([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md)·[`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md))으로 소유권 지목이 연결되며, 반전된 결정이 최하단 `## 기각된 대안`에 기록된다.
3. [`docs/planning/mvp-combat-economy.md`](../../planning/mvp-combat-economy.md)의 후속 정본 언급 3곳(§1·§4.2·§5.3)이 실제 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) 링크로 연결된다.
4. [`docs/development/backlog.md`](../backlog.md)에서 `B1`·`B8`·`F188`~`F191`·`F171`이 확정 설계와 일치하도록 정합화되고, 4단계 이월 항목 **`F197`**(장비·유물 메타 및 조건부 옵션 확장)이 중복 없는 ID로 등재된다.
5. 정본 간 값 의존(`docs-references.md` §3-3)·순환 참조(§4)·세션 역참조(§2)가 0건이며, `pnpm wf verify`, `node .claude/workflow.mjs check-links`, `node .claude/workflow.mjs check-docs` 및 독립 코드 리뷰(`gpt`)를 모두 통과한다.

### 1.4 백로그 확인 결과 및 범위 밖 (비목표)

- **활성 대기열([`next-up.md`](../next-up.md)) 확인:** `§0` 연속 후속 **`F185b`**(이번 닫을 항목, 선행 `F185a` 완료), `§1` 1순위 `F186`(`F185b` 완료 후 착수). `pr-ready` 단계에서 `§0`의 `F185b`를 비우고 완료 아카이브([`backlog-archive.md`](../backlog-archive.md))에 `F185a`·`F185b` 완료 기록을 남기며, 로컬 참조 브랜치 `feat/f185-mvp-core-design` 정리 안내를 함께 전달한다.
- **보관 백로그 키워드 검색 확인:**
  - [`backlog.md`](../backlog.md): `B1`·`B8`(설계 확정 반영, 코드 구현 완료는 `F186b`), `F188`~`F191`(강화 재료 제거 및 5종 드랍·보상 화면 정리·20칸 통합 인벤토리·체크포인트·부위 약점 정합화), `F171`(적별 화상 DoT·6종 미만 압축 검토 병기), 신규 이월 항목 **`F197`** 발급(전체 백로그·아카이브 최대 번호 `F196` 확인 완료).
  - [`backlog-implement.md`](../backlog-implement.md): `F173`(`roundDurationSec` 구역 JSON 이관 검토)에 맞춰 `zone-tracks.json`에 선택 필드 `roundDurationSec?: number` 자리를 예약한다(실제 코드 이관은 `F186c`·`F189`). `F181`(본편 주석 단독 `§` 정리)은 구현 단계 소관으로 유지한다.
  - [`backlog-docs.md`](../backlog-docs.md): `F195`(신규 문서 단독 `§` 표기 방지 검사 검토)에 유의해 신규 정본의 타 문서 절 참조에는 앵커 링크를 병기한다.
- **범위 밖 (비목표):** `game/**` 코드·JSON·씬·프리팹·`.meta` 수정, 구 기획 정본 3종([`magic-system-mage.md`](../../planning/magic-system-mage.md)·[`enemy-system.md`](../../planning/enemy-system.md)·[`roadmap.md`](../../planning/roadmap.md)) 본문 교체(`F186`·`F189`·`F191` 소관), `F185a` 정본의 전투·경제 수치 변경(포인터 링크 3곳만 연결), 유물 강화 재료·유물 강화(`Lv.1~5`)·장비 등급/랜덤 옵션·미활성 5+2슬롯 개방·조건부 옵션 실전 아이템 추가·인벤토리 확장 아이템(`F197` 4단계 이월).

---

## 2. 최종 확정 설계 기준선 (`CEO-D3`, `ENG-D1`·`D3`, `CDX-D1`, `F185a` 및 2026-12-27 사용자 확정 반영)

### 2.1 드랍 출처·명명 원칙과 1구역 보스 5종 통합 가중 드랍 풀

- **드랍 출처 원칙 (보스 격파 전용):** 장비, 유물, 마법책을 포함한 모든 아이템 드랍은 일반 요괴가 아니라 **보스 격파 전용**으로만 발생한다.
- **명명 및 구역 확장 원칙:**
  - **장비 (`equipment`):** 판타지 RPG 장르에 어울리는 장비명을 사용한다(예: `참나무 지팡이`, `마력 천 로브`).
  - **유물 (`relic`):** 구역(나라)마다 여러 종의 유물을 보스 드랍으로 배치하며, **몬스터 고유 특징에서 유래한 유물**(예: 이무기의 `여의주`)과 **해당 나라의 실제·동화·전설에서 유래한 고유 유물**(예: 한국의 `금관`) 두 축으로 구성한다.
- **보수적 수치 원칙:** 최종 비전에서 장비 7부위 + 유물 3칸(총 10슬롯)과 상위 구역(2~3구역·다사이클), 추후 조건부 옵션까지 함께 쌓이므로, 입문 구간인 1구역은 한 자릿수 중심의 보수적이고 안정적인 수치로 출발해 후반 인플레이션과 밸런스 붕괴를 예방한다.
- **추첨 및 판매 규칙:** 1구역 보스(`imugi`) 격파 시 아래 5종 통합 가중 풀(가중치 합 `100`)에서 **독립 복원 추첨 2회(`dropRolls = 2`)**를 수행한다(빈손 `0%`, 동일 항목 2개 중복 출현 가능). 중복 아이템 판매 SP는 본체 `spGainLv`와 유물 `spGainBonus` 배율을 적용하지 않는 고정 단가다. 표시명은 다국어 키(`item.<id>.name`·`item.<id>.desc`)로 해석한다.

| ID (`items.json`) | 표시명 (참고) | 분류 (`itemKind`) | 장착 슬롯 / 축 | 가중치 (확률) | MVP 고정 스탯 / 효과 (전역) | 중복 판매 단가 (고정) |
|---|---|---|---|---:|---|---:|
| `oak_staff` | 참나무 지팡이 | `equipment` | `staff` (판타지 장비) | `30` (`30%`) | 전역 마법 피해 `+5%` (`damageBonus: 0.05`) | `500 SP` |
| `mana_cloth_robe` | 마력 천 로브 | `equipment` | `armor` (판타지 장비) | `30` (`30%`) | 최대 HP `+30`, 방어력 `+2` (`maxHpBonus: 30`, `defenseBonus: 2`) | `500 SP` |
| `yeouiju` | 여의주 | `relic` | 유물 (몬스터 고유) | `15` (`15%`) | 전역 마법 피해 `+8%`, 시전 속도 `+3%`, SP 획득 `+5%` | `1,000 SP` |
| `gold_crown` | 금관 | `relic` | 유물 (한국 고유) | `14` (`14%`) | SP 획득 `+10%`, 최대 HP `+20` | `1,000 SP` |
| `book_flame_pillar` | 마법책: 화염 기둥 | `spell_book` | 소비형 (가방 1칸) | `11` (`11%`) | 1권 소비 시 `flame_pillar` 영구 해금(SP 비용 `0`) | `1,200 SP` |

- **스냅샷 보너스 합산 계약 (`computeEquipRelicBonuses`):** 라운드 시작 시 MVP 활성 슬롯 화이트리스트(`ACTIVE_GEAR_SLOTS = ['staff', 'armor']`, `ACTIVE_RELIC_SLOTS = [0]`)에 장착된 개체들의 `effects` 중 전역 효과(`condition` 미지정)를 항목별로 합산해 5종 보너스(`damageBonus`, `castSpeedBonus`, `spGainBonus`, `maxHpBonus`, `defenseBonus`)를 산출한다.
  - 공격 세팅 예시(`oak_staff` + `mana_cloth_robe` + `yeouiju`): `equipRelicDmgBonus = 0.13`, `equipRelicCastBonus = 0.03`, `equipRelicSpBonus = 0.05`, `equipRelicMaxHpBonus = 30`, `equipRelicDefenseBonus = 2`.
  - 파밍·생존 세팅 예시(`oak_staff` + `mana_cloth_robe` + `gold_crown`): `equipRelicDmgBonus = 0.05`, `equipRelicCastBonus = 0`, `equipRelicSpBonus = 0.10`, `equipRelicMaxHpBonus = 50`, `equipRelicDefenseBonus = 2`.
  - 산출된 보너스는 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md#42-방어력-하한과-라운드-시작-스냅샷-합산식) §4.2의 라운드 시작 스냅샷 공식에 입력하며, 비활성 슬롯에 데이터가 존재하더라도 화이트리스트 밖 슬롯은 무시한다.

### 2.2 장비 7부위 + 유물 3칸 분리 슬롯, 마법책 포함 20칸 통합 인벤토리와 보상 화면 정리

- **스키마 7+3칸 선반영 / MVP 활성 3칸:** 향후 4단계(`F197`) 확장 시 세이브 마이그레이션 없이 슬롯을 열 수 있도록 스키마는 장비 7부위(`staff`·`shield`·`helmet`·`armor`·`pants`·`boots`·`gloves`)와 유물 3칸(`[0, 1, 2]`) 전체를 보유한다. MVP 1구역에서는 **`staff` · `armor` · `유물 0번`** 3칸만 활성화하며, 미활성 슬롯은 로비 UI에서 잠금 표시하고 장착 요청을 차단한다.
- **20칸 통합 인벤토리 (`itemInventory`, `spell_book` 1권당 1칸 포함):**
  - 장비(`equipment`), 유물(`relic`), 마법책(`spell_book`)을 별도 카운터 맵으로 분리하지 않고, 모두 `ItemInstance` 개체로 통합해 `itemInventory`(상한 `MAX_ITEM_INVENTORY = 20`, 데이터 상수)에 **1개(1권)당 1칸**씩 보관한다. 장착 슬롯은 인벤토리 20칸과 공간을 분리한다.
  - **장착:** 미장착 장비·유물을 `itemInventory`에서 꺼내 빈 활성 슬롯으로 이동한다(인벤토리 칸 수 `-1`).
  - **교체(swap):** 대상 슬롯에 이미 개체가 장착되어 있으면 `itemInventory`가 20칸 가득 찬 상태에서도 기존 장착 개체와 새 개체를 원자적으로 맞바꾼다(인벤토리 칸 수 불변).
  - **해제:** 장착 슬롯의 개체를 `itemInventory`로 되돌린다. 단, `itemInventory.length >= 20`이면 해제를 차단하고 `"인벤토리 공간 부족"` 안내를 표시한다.
  - **마법책 사용(영구 해금):** 로비 `[마법 서재]`에서 `flame_pillar` 해금 시 `itemInventory`에서 `itemId === 'book_flame_pillar'` 개체 1건(`uid`)을 삭제(인벤토리 칸 수 `-1`)하고 `unlockedSpellIds`에 `'flame_pillar'`를 원자적으로 추가한다.
  - **로비 판매 vs 버리기(`0 SP`):** 로비 인벤토리에서 미장착 아이템을 **판매**하면 고정 단가 SP(`500 / 1,000 / 1,200 SP`)를 지급하고 삭제한다. **버리기**는 `0 SP` 폐기(SP 미지급)로 처리한다. 장착 중인 장비·유물은 직접 판매·버리기를 차단한다(해제 또는 교체 후 가능).
- **보스 처치 후 보상 화면 정리 규칙 (자동 미획득 없음):**
  - 보스 격파 시 가방이 가득 차 있더라도 신규 보상을 자동으로 폐기(미획득)하지 않는다.
  - 추첨된 보상 2개는 보스 격파 정산 시 `SaveDataV1.pendingBossDrops`에 먼저 저장한 뒤 보상 화면(`ResultController`, `F190`)에 표시한다.
  - 보상 화면에서 플레이어는 아래 두 가지 정리 조작을 자유롭게 조합할 수 있다(모두 **`0 SP` 폐기**).
    1. **보상 목록(`pendingBossDrops`)**에서 일부 또는 전체를 선택해 버리기
    2. **보유 인벤토리(`itemInventory`)**에서 보관 중인 아이템을 선택해 버리기 *(장착 슬롯 개체는 보호)*
  - **수령 확정 조건:** `(남은 기존 인벤토리 수 + 남은 보상 수) <= 20`이 충족되면 `"보상 수령 확정"` 버튼이 활성화되며, 확정 시 남은 보상을 `itemInventory`에 합치고 `pendingBossDrops`를 비운다. 여유가 충분한 상태에서도 원하면 보상 일부·전체를 버린 뒤 수령 확정할 수 있다.
  - **비정상 종료 복구:** 보상 화면 정리 도중 브라우저를 새로고침하거나 닫았다가 다시 열면 `pendingBossDrops.length > 0`을 감지해 미수령 보상 정리 화면을 복원하며, 정리 확정 전까지 다음 라운드 출격을 막는다. 이를 통해 새로고침으로 보상이 증발하거나 보상을 무한 재추첨하는 문제를 원천 차단한다.

### 2.3 `SaveDataV1` 계약, 원자성 10대 불변식과 `StorageAdapter`

- **저장 키:** 정식 저장 키 `monster_save_v1`, 손상 원본 백업 키 `monster_save_v1_corrupt_backup`.
- **TypeScript 계약 (MVP 기준, `spellBooks` 별도 맵 제거 및 `pendingBossDrops` 추가, 4단계 `F197` 미사용 필드 제거 → 옵셔널 확장):**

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
  // 4단계(F197) 도입 시 옵셔널 확장: level?: number (미지정 시 기본 1)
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
    capacityBreakLv: number;                  // 스키마 0..20 (MVP 구매 캡 0..7)
    slotBreakLv: number;                      // 0..2
  };
  equippedGear: Record<GearSlot, ItemInstance | null>; // MVP 활성: staff, armor
  equippedRelics: [ItemInstance | null, ItemInstance | null, ItemInstance | null]; // MVP 활성: [0]
  itemInventory: ItemInstance[];              // 장비·유물·마법책 통합 보관 (최대 20칸, 1개/1권당 1칸)
  pendingBossDrops: ItemInstance[];           // 보상 화면 미확정 드랍 대기열 (정리·수령 확정 후 [])
  codex: {
    checkpointTrackIndex: number;             // 선택 출격 체크포인트 (MVP: 0 또는 5)
    zoneCompressionLevels: Record<string, 0 | 1 | 2 | 3>; // 구역 ID 문자열 -> 0..3 (보스 격파 후 개방)
    enemyWeightLv: Record<string, number>;    // 적 ID -> 0..10
    enemySpDropLv: Record<string, number>;    // 적 ID -> 0..10
  };
  lastCommittedRoundId: string | null;        // 재진입 중복 정산 차단용 멱등 키
  // 4단계(F197) 도입 시 옵셔널 확장: enhanceMaterials?: Record<string, number>
}
```

- **`SaveDataV1` 원자성 10대 불변식:**
  1. **전역 `uid` 유일성:** `equippedGear`, `equippedRelics`, `itemInventory`, `pendingBossDrops` 네 컬렉션에 존재하는 모든 개체의 `uid`는 저장소 전체에서 유일하다. 파싱 시 중복 `uid`가 발견되면 손상 데이터로 간주하거나 결정론적 복구 규칙을 적용해 동일 개체 복제를 차단한다.
  2. **20칸 만석 교체·해제 경계:** 교체(`swap`)는 만석에서도 원자적으로 성공하고, 해제(`unequip`)는 `itemInventory.length >= 20`일 때 실패한다.
  3. **2단계 보상 정산과 자동 미획득 차단:** 보스 격파 정산(`commitRound`)은 SP·해금·`clearedBossIds`와 추첨된 `pendingBossDrops`를 원자적으로 저장한다. 보상 확정(`resolvePendingDrops`)은 버리기(`0 SP`) 선택을 반영한 뒤 `(남은 인벤토리 수 + 남은 보상 수) <= 20`일 때만 `itemInventory`에 합치고 `pendingBossDrops`를 비운다. `pendingBossDrops`가 비어 있지 않으면 다음 라운드 출격을 차단하고 보상 정리 화면으로 복귀한다.
  4. **마법책 1권 1칸 통합과 원자적 해금:** `itemKind === 'spell_book'`은 `itemInventory`에 1권당 1칸으로 보관하며, 장착 슬롯에 넣을 수 없다(`equip` 차단). 최초 마법 해금 시 `itemInventory`에서 해당 `uid` 1건 삭제와 `unlockedSpellIds` 등록을 하나의 원자적 상태로 커밋한다.
  5. **단일 정산 멱등성 (`lastCommittedRoundId`):** 같은 `roundId`로 `SaveManager.commitRound`가 재호출되면 SP·해금·`pendingBossDrops` 추첨을 중복 수행하지 않고 즉시 직전 정산 결과를 반환한다.
  6. **비활성 슬롯 화이트리스트 무시:** 파싱과 스냅샷 계산에서 `ACTIVE_GEAR_SLOTS`·`ACTIVE_RELIC_SLOTS` 밖 슬롯의 효과는 합산하지 않으며, 로비 장착 요청도 거부한다.
  7. **잔가지·스탯 범위 검증:** `spellSubLevels`는 등록된 마법 ID와 해당 마법의 허용 `subUpgrades` 키, 정수 `0..5`만 허용한다. `bodyUpgrades`·`enemyWeightLv`·`enemySpDropLv`·`equippedSpellIds`(해금 여부·슬롯 수·용량 상한·중복 금지)도 파싱과 갱신 시 함께 검증한다.
  8. **구역별 도감 압축 선행 검증:** `zoneCompressionLevels[zoneId]`는 해당 구역의 `bossId`가 `clearedBossIds`에 포함되어 있을 때만 `1..3` 구매 및 런타임 적용을 허용한다(미격파 구역은 `0`으로 강제).
  9. **보스 무관 `2-1` 개방과 출격 가능 체크포인트 분리:** `1-10` 100마리 돌파 시 `highestUnlockedTrackIndex = 10`과 `highestUnlockedZone = 2`를 기록하되, 실제 출격 시작점(`codex.checkpointTrackIndex`)은 `zone-tracks.json`에 실존하는 구역 체크포인트(MVP에서는 `0` 또는 `5`)로만 허용한다.
  10. **웹 입력·스토리지 신뢰 경계 (`StorageAdapter`):** Import 문자열은 최대 `64KB` 상한을 두고 `__proto__`·`constructor`·`prototype` 키 오염을 차단한다. `localStorage`에서 `SecurityError`·`QuotaExceededError` 발생 시 크래시 없이 인메모리 세션으로 자동 폴백하고 로비·정산 상단에 저장 불가 경고 배너를 띄운다. 파싱·스키마 검증에 실패한 저장 문자열은 원본을 `monster_save_v1_corrupt_backup` 키에 보존한 뒤 초기 `SaveDataV1`로 복구하고 경고를 표시한다.

### 2.4 신규·확장 JSON 5종 스키마 계약 및 참조 무결성

> 구체적인 전투·경제·스폰·보스 수치는 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md)가 단독 소유하며, 본 스키마 계약은 파일 경계·필드 타입·필수 여부·교차 참조 무결성만 고정해 정본 간 값 의존을 만들지 않는다.

1. **`spells.json` (확장·전면 개편 — `F186b`):** 1~4서클 16종(`ISpellData[]`). `id`, `category`, `circle`(`1..9`), `memorizeCost`, `unlockSpCost`, `requiredSpellBookId?`, `pattern`(`directional`·`pierce`·`moving_orb`·`nova`·`orbit`·`beam`·`targeted_drop`·`storm_zone`·`chain`·`support_passive`), `roleTags?`, `subUpgrades`(허용 잔가지 키 배열), `ignoreProjectilePenalty?`, `multiHitFollowupRatio?`, 패턴별/보조 마법 파라미터 블록. 표시명은 `spell.<id>.name` 키 사용.
2. **`enemies.json` (확장·수치 튜닝 — `F186c`):** 12종(`IEnemyData[]`, 일반 10종 + 보스 `imugi` + 2사이클 예비 `dokkaebi`). 기존 `xpDrop` 필드를 `spDrop`으로 전환하고 중앙 고정 환경 수치를 반영한다.
3. **`zone-tracks.json` (신규 — `F186c`):** 구역 단위 배열(`IZoneTrackData[]`). `zoneId`, `nameKey`, `bossId`, `roundDurationSec?`(`F173` 대비 예약, 생략 시 `player.json` 폴백), `checkpointInterval`, `compressionWidths`, `compressionCosts`, `spawnConfig`(초기·기본·하한 간격, 시간/구간 기울기, 이전 블록 가중치 배율, 일반/보스 관문 목표 최소 확률, `maxEnemies`), `tracks`(`trackIndex`, `enemyId`, `unlockKills`, `baseWeight`, `unlocksNextZoneId?`). 기존 `spawn-table.json`은 `F189` 본편 연결 전까지 호환 유지한다.
4. **`bosses.json` (신규 — `F186c`):** 보스 단위 배열(`IBossData[]`). `bossId`, `zoneId`, `enemyId`, `hp`, `timeLimitSec`, `baseSpReward`, `spScaleEnemyId`, `cameraOffset`, `bossPos`, `marginInvariants`(`minLeftMarginPx`, `minRightMarginPx`), `weakPoint`(`id`, `bodyPartRef`, `relativeOffset`, `collisionRadius`, `clickRadius` — `F186c` 임시 숫자값, `F189` 거대 보스 스케일 기준 확정, 노출 주기·충전·HP·파쇄 비율·그로기·실패 강공격·방어 관통), `rightMobSpawn`(`maxCount`, `intervalSec`, `spDropEnabled`, `spawnX`, `spawnYMin`, `spawnYMax`), `ccResistance`, `dropRolls`, `dropPool`(`{ itemId, weight }[]`).
5. **`items.json` (신규, 구 `relics.json` 대체 통합 — `F186d`):** 아이템 카탈로그 배열(`IItemData[]`, 1구역 5종: `oak_staff`·`mana_cloth_robe`·`yeouiju`·`gold_crown`·`book_flame_pillar`).
   - 필드: `id`, `nameKey`, `descKey`, `itemKind: 'equipment' | 'relic' | 'spell_book'`, `gearSlot?: GearSlot`(`equipment` 필수), `relicOrigin?: 'monster' | 'region'`(`relic` 분류 태그), `zoneId?: number`, `sellSp: number`(고정 단가), `unlocksSpellId?: string`(`spell_book` 필수), `effects?: IItemEffect[]`.
   - **조건부 옵션 확장 계약 (`IItemEffect`):**
     ```ts
     export type ItemStatType =
       | 'damageBonus'
       | 'castSpeedBonus'
       | 'spGainBonus'
       | 'maxHpBonus'
       | 'defenseBonus';

     export interface IItemEffectCondition {
       spellCategory?: SpellCategory;              // 추후 확장: 화염·얼음·번개·보조 마법 한정
       spellId?: string;                           // 추후 확장: 특정 마법 한정
       enemyCombatType?: 'melee' | 'ranged' | 'boss'; // 추후 확장: 근접·원거리·보스 귀신 한정
     }

     export interface IItemEffect {
       stat: ItemStatType;
       value: number;
       /** 생략 시 전역 적용(MVP). 추후 마법 종류별·적 유형별 조건부 옵션으로 무파괴 확장 */
       condition?: IItemEffectCondition;
     }
     ```
   - MVP 1구역 아이템은 `condition`이 생략된 전역 효과만 사용하며, 추후 2~3구역·4단계(`F197`)에서 `condition`을 채우는 것만으로 스키마·세이브 마이그레이션 없이 조건부 옵션을 확장한다.
- **교차 참조 무결성 검사(단위 테스트로 강제):** `bosses.json.dropPool[].itemId ∈ items.json`, `items.json(spell_book).unlocksSpellId ↔ spells.json.requiredSpellBookId` 상호 일치, `zone-tracks.json.bossId ∈ bosses.json`, `zone-tracks.json.tracks[].enemyId ∈ enemies.json`, 기본 시작 마법(`fire_bolt`)의 `unlockSpCost === 0` 및 `requiredSpellBookId === undefined`.

### 2.5 `F186a~d` 4분할 실행 경계 및 후속 병렬 레인

| 하위 슬라이스 | 소유 모듈 및 JSON | 핵심 단위·회귀 테스트 | 선행 |
|---|---|---|---|
| **`F186a`** | `GameTypes.ts`(세이브·아이템·조건부 효과 타입), `SaveLogic`, `StorageAdapter`, `PlayerDamageLogic.applyDefense` | 세이브 파싱·원자성 10대 불변식(`pendingBossDrops`·`uid` 유일성·`spell_book` 통합 포함), `SecurityError`/`QuotaExceededError` 폴백, 손상 백업, 64KB·`__proto__` 차단, 방어력 최소 피해 `1` | `F185b` |
| **`F186b`** | `GrowthStatLogic`(구 `EnhancementLogic` 교체), `spells.json`(16종 개편), `DebugEnhancementSeed`·`VfxRecipeLogic` 연동 전환 | `B1` `0.94^bonus`·`fireball` 면제, 가변 잔가지·본체 5+2 스냅샷, `isEchoCast`·`sages_eye` 순차 쿨감·`mana_shield` 가드, 기존 연동 테스트 7종(`DebugEnhancementSeed`·`FrostNova`·`Inferno`·`MagicCc`·`MagicExplosion`·`MagicSlow`·`ProjectileCount`) ID/계약 전환 | `F186a` |
| **`F186c`** | `CalendarSpawnLogic`, `BossEncounterLogic`, `StatusEffectLogic.canEnemyAct`, `enemies.json`(튜닝·`spDrop`), `zone-tracks.json`, `bosses.json` | 5구간 체크포인트·구역별 보스 격파 후 압축·`×0.35`/최소 확률 `25%/20%`·간격 공식, 보스 30초·부위 약점 파괴/그로기·우측 잡몹 SP `0`·`Victory > Death > Timeout` | `F186b` |
| **`F186d`** | `BossRewardLogic`, `ItemInventoryLogic`, `items.json`(5종·`effects[]`), `DataManager` 신규 JSON 로드·교차 무결성 검증, `PivotRoundLoop.integration.test.ts` | 보스 전용 5종 통합 가중 풀 2회 추첨(빈손 `0%`), 20칸 통합 인벤토리(`spell_book` 1권 1칸)·원자적 교체·해제 차단·보상 화면 `0 SP` 선택 버리기 및 `resolvePendingDrops` 2단계 정산·새로고침 복구, 마법책 소비 영구 해금, `1-1→1-10→이무기→드랍→보상정리→커밋→재출격` 종단간 통합 시뮬레이션 | `F186c` |

- `F186a → F186b → F186c → F186d → F187`(Fun Gate) 직렬 완주 후, Fun Gate 통과 시 **3병렬 레인**(`F188 menu.scene` / `F189 main.scene combat` / `F190 result.scene`)으로 분기하고 합류 후 `F191`에서 MVP를 마감한다.

---

## 3. 구현 대상 변경 파일 명세 (`기획승인` 후 `implementation` 실행 범위)

### 3.1 신규 기획 정본 작성 — `docs/planning/mvp-rewards-save.md`

> **쉬운 풀이:** 보스 전용 드랍 및 명명 원칙, 1구역 5종 통합 가중 풀과 보수적 스탯, 마법책 포함 20칸 통합 인벤토리와 보상 화면 `0 SP` 정리 규칙, `SaveDataV1` 세이브 계약, 조건부 옵션 확장을 예약한 JSON 5종 스키마, `F186a~d` 분할 경계를 독립 정본으로 작성한다.

- 표준 4요소 머리말(`#`, `>`, `- **최초 작성:** 2026-12-27`, `- **상태:** TARGET DESIGN — F186·F188·F190 보상·세이브·데이터 구현 기준선`)을 갖추고 `## 변경 이력` 및 `sessions/` 방향 링크를 배제한다.
- 절 구성:
  - `## 1. 소유권 경계와 관련 정본과의 관계` ([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md)·[`pivot-roadmap.md`](../../planning/pivot-roadmap.md)·[`design-roadmap.md`](../../planning/design-roadmap.md)와의 소유권 경계)
  - `## 2. 보스 전용 드랍 원칙, 명명 기준과 1구역 5종 드랍 풀` (보스 전용 드랍, 판타지 장비명 + 구역별 복수 유물 2축, 5종 표와 보수적 스탯, `computeEquipRelicBonuses` 5종 보너스 합산 계약)
  - `## 3. 장비 7부위·유물 3칸 분리 슬롯, 20칸 통합 인벤토리와 보상 화면 정리` (활성 3칸 화이트리스트, `spell_book` 1권 1칸 통합, 장착·교체·해제·로비 판매·`0 SP` 버리기, 보상 화면 선택 버리기와 자동 미획득 없음)
  - `## 4. 세이브 계약 (SaveDataV1), 원자성 불변식과 StorageAdapter` (TS 인터페이스·`pendingBossDrops`, 원자성 10대 불변식, 웹 안전 폴백·손상 백업·Export/Import)
  - `## 5. 신규·확장 JSON 5종 스키마 계약과 참조 무결성` (`spells.json`·`enemies.json`·`zone-tracks.json`·`bosses.json`·`items.json`, `IItemEffect`+`condition?` 확장 계약, `F173` `roundDurationSec` 예약, 교차 무결성 5개 조건)
  - `## 6. F186a~d 구현 분할 경계와 후속 핸드오프` (4분할 표, 기존 연동 테스트 7종 전환, 종단간 통합 테스트, 3병렬 레인)
  - `## 7. 기각된 대안` (`100%` 확정 드랍 및 임시 명칭 `비전서: 용염 폭발` 기각, MVP 유물 강화 재료·강화 `Lv.1~5` 이월, `spellBooks` 가방 분리 카운트 기각, 20칸 만석 시 자동 폐기·미획득 기각, 보상 화면 버리기 SP 지급 기각, 1구역 고배율 `%` 스탯·플랫 `statBonuses` 객체 고정 기각, `SaveDataV1` 미사용 예약 필드 필수 유지 기각, `relics.json`·장비 JSON 분리 기각, 장착 개체 인벤토리 공유 방식 기각)

### 3.2 기존 피벗 마스터 로드맵 정합화 — `docs/planning/pivot-roadmap.md`

> **쉬운 풀이:** 피벗 마스터 로드맵에 남아 있던 구 임시 드랍·잔가지·도감·세이브 규칙을 `F185a`·`F185b` 최종 확정안으로 통일하고, 중복 상세를 두 신규 정본 포인터로 정리한다.

- 절 번호(`§1`~`§7`)와 제목은 재번호·변경하지 않아 기존 참조 앵커를 모두 보존한다.
- §1(핵심 루프), §2.3(보스 전용 5종 드랍 요약 — 판타지 장비 2종·유물 2종·마법책 1종, 상세는 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) 소유), §3.2(로비 3탭·가변 잔가지·용량 MVP 60 캡·20칸 통합 인벤토리), §3.3(5구간 체크포인트·구역별 보스 격파 후 압축 `10→8→7→6종`), §3.4(보스 무관 `2-1` 개방 + 보스 최초 격파 정복 배지/압축 개방, 보스 전용 5종 통합 풀 2회 추첨·보상 화면 정리·분리 슬롯, `마법책: 화염 기둥`), §3.5(구 `SaveDataV1` 중복 코드 블록 제거 및 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) 소유권 지목 + `StorageAdapter` 웹 안전 폴백 요약 유지), §4.3(`items.json` 반영 및 `비늘` 제거·`금관`/보상 화면 정리 반영), §5(실행 로드맵 표 `F185a`/`F185b` 및 `F188`/`F190` 갱신), §6.1·§6.2(`용염 폭발` → `화염 기둥`, `금관` 유물 교체 선택 포함), §7(4단계 이월 `F197` 추가 및 `F171` 보완)을 정합화한다.
- 최하단 `## 기각된 대안`에 반전 5건(유물 `100%` 확정·임시 명칭·강화 재료 MVP 포함, 고정 3갈래 잔가지 튜플, 자유 시작점·보스 필수 구역 개방, `SaveDataV1` 미사용 예약 필드 필수 유지, `spellBooks` 가방 분리 및 20칸 초과 자동 미획득)을 추가한다.

### 3.3 전투·경제 정본 포인터 연결 — `docs/planning/mvp-combat-economy.md`

> **쉬운 풀이:** `F185a` 정본에서 임시로 적어 둔 "후속 `F185b` 정본" 표기 3곳을 실제 신규 정본 링크로 연결해 두 정본의 상호 소유권 지목을 완결한다.

- §1, §4.2, §5.3의 `F185b` 정본 언급 3곳을 [`mvp-rewards-save.md`](../../planning/mvp-rewards-save.md) 링크로 교체한다.
- **1차 GPT 리뷰(I-1·I-2) 반영으로 수정 범위 확장:** §4.2에 `equipRelicMaxHpBonus`·`equipRelicDefenseBonus`를 포함한 최대 HP·방어력 스냅샷 합산식을 명시하고, §5.2에 체크포인트 해금 기록과 실제 출격 가능 조건(`checkpointTrackIndex <= highestUnlockedTrackIndex`, MVP `2-1`은 해금 기록만 유지)을 구분했다.

### 3.4 보관 백로그 정합화 — `docs/development/backlog.md`

> **쉬운 풀이:** Fun Gate 이후 MVP 항목(`F188`~`F191`)과 밸런스 항목(`B1`·`B8`)의 요약·출처를 최신 정본에 맞추고, MVP에서 4단계로 분리한 장비·유물 메타 및 조건부 옵션 확장을 `F197`로 등록한다.

- `B1`·`B8`: `F185a` 설계 확정 요약과 [`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md) §2.4 출처 추가(코드 구현 완료 처리는 `F186b` 유지).
- `F188`~`F191`: 강화 재료 문구 제거, 5종 보스 드랍·마법책 포함 20칸 통합 인벤토리·보상 화면 `0 SP` 정리(`pendingBossDrops` 복구 포함)·5구간 체크포인트·부위 약점 반영 및 신규 정본 2종 출처 추가.
- `§P 피벗 4단계 확장`: **`F197`** (`이월` — 장비·유물 메타 및 조건부 옵션 확장: 유물 강화 재료 `이무기의 비늘` 및 유물 강화 `Lv.1~5`, 미활성 장비 5부위·유물 2칸 개방, 구역별 추가 유물, 마법 종류별·근접/원거리 귀신별 조건부 옵션, 장비 등급·랜덤 옵션, 인벤토리 상한 확장) 추가 및 `F171` 요약에 적별 화상 DoT·6종 미만 압축 검토 병기.

---

## 4. 검증 계획 (`기획승인` 이후)

- **`qa-setup`:** `game/**` 및 실행 코드 변경이 없는 문서 전용 슬라이스이므로 `node .claude/workflow.mjs skip-test "<사유>"`와 `node .claude/workflow.mjs skip-qa "<사유>"`를 기록한 뒤 `pnpm wf ready-impl`로 진입한다.
- **`implementation`:** 위 4개 대상 문서를 작성·정합화하고 `node .claude/workflow.mjs canon-done`으로 갱신한 정본 3개(`docs/planning/mvp-rewards-save.md`, `docs/planning/pivot-roadmap.md`, `docs/planning/mvp-combat-economy.md`)를 모두 기록한다.
- **`verification`:** `pnpm wf verify`, `node .claude/workflow.mjs check-links`, `node .claude/workflow.mjs check-docs`로 정본 머리말·링크·앵커·백로그 ID 중복·EOL 정책을 검증하고, 확정된 독립 코드 리뷰어(`gpt`) 검토(`pass review`)를 통과한다.
- **`pr-ready`:** 세션 문서 상태를 `완료`로 확정하고, [`next-up.md`](../next-up.md) `§0`에서 `F185b`를 비우며(`F186`이 최상단 추천으로 승격), [`backlog-archive.md`](../backlog-archive.md)에 `F185a`·`F185b` 완료 기록을 남긴다.
