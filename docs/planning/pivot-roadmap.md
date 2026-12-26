# 피벗 마스터 로드맵 — 증분형 마법 디펜스 & 파밍

> 중앙 고정형 마법 디펜스 & 증분형 파밍 피벗의 핵심 규칙, 자산 전환 경계, 단계별 실행 순서는 어떻게 되나

- **최초 작성:** 2026-12-17
- **상태:** CONFIRMED — 피벗 핵심 결정(D1~D23)과 MVP 실행 계획(`F185`~`F191`) 확정. 구 기획 정본 본문은 각 구현·검증 슬라이스에서 실제 코드 변경에 맞춰 교체하고 고친 정본 경로를 `wf canon-done`으로 상태 파일에 적는다.

---

이 문서는 **정본**이다. 피벗 규칙이나 실행 계획이 바뀌면 새로 만들지 않고 이 문서를 고친다. 변경 경위와 의사결정 맥락은 해당 슬라이스의 세션 문서에 남긴다.

## 1. 피벗 방향과 핵심 루프

v0.1 뱀서라이크 코드베이스는 `backup/v0.1-monster` 브랜치와 `v0.1-backup` 태그로 보존한다. 본선은 이동·아레나·장애물·인게임 랜덤 카드 레벨업을 제거하고 **중앙 고정형 마법 디펜스 & 증분형 파밍 로그라이트**로 전환한다.

- **핵심 전투·성장 루프:** 중앙 고정 자동 시전으로 요괴를 처치해 SP 결정을 자석 수확하고, 정산 뒤 로비 3탭(`[마법 서재]`·`[본체 강화]`·`[요괴 도감]`)에서 빌드와 출현 구간을 재설계한다. `X-10` 구간에서 좌우 대결 구도로 전환되는 30초 보스전(약점 파괴·그로기·클릭 집중 사격)을 돌파해 장비·유물·마법책을 얻고, 더 빠른 속도로 보스를 격파하며 상위 구역의 도감 압축과 보스 파밍을 이어 나간다.
- **상세 설계 정본 연결:** 전투·1~4서클 16종 마법·SP 경제·1구역 트랙·이무기 보스전 상세 명세는 [`mvp-combat-economy.md`](mvp-combat-economy.md)가, 보스 전용 드랍·장비/유물·20칸 통합 인벤토리·보상 화면 정리·`SaveDataV1`·JSON 5종 스키마·`F186a~d` 분할 경계는 [`mvp-rewards-save.md`](mvp-rewards-save.md)가 각각 단독 소유한다.
- **v2 스킨 판매 일관성(북극성 제약):** 캐릭터가 중앙에 고정되더라도 장기 수익화 목표는 v2 스킨 판매다. AI로 서로 다른 세트를 생성할 때 캐릭터 크기·포즈·비율이 어긋나지 않는 동일 품질 파이프라인이 필수다. MVP 기간에는 기존 3D VRoid+Blender 층별 아틀라스(`tools/blender/`)를 임시 유지하고 4단계에서 캐릭터 아트 파이프라인을 재검토한다. 유료 스킨 사양·코드·결과물 작업 전에는 `F109`(레포 비공개 전환 및 출처 기록 구조)를 선행한다.
- **백로그 2계층 운영 토대 (`D1`):** 활성 대기열([`next-up.md`](../development/next-up.md), 상한 2KB, 최상단 `§0` 연속 후속 슬롯)과 보관 백로그 3종([`backlog.md`](../development/backlog.md)·[`backlog-implement.md`](../development/backlog-implement.md)·[`backlog-docs.md`](../development/backlog-docs.md), 키워드 검색 전용)으로 백로그 조회 비용을 줄이고 분할 슬라이스(`a→b`)의 세션 연속성을 보장한다.

## 2. 용어 계층과 MVP 범위

### 2.1 3단 용어 계층 (`D20`)

문서와 코드 전반의 진행 단위 용어를 아래 3단 계층으로 통일한다.

| 계층 | 의미 | 예시 |
|---|---|---|
| **사이클 (티어)** | 전체 구역 순환 단위 | 1사이클(1~3구역), 2사이클(4구역~) |
| **구역 (Zone = 스테이지)** | 국가 테마별 전투 무대와 보스 단위 | 1구역(한국), 2구역(일본), 3구역(중국) |
| **요괴 구간 (`X-1`~`X-10`)** | 한 구역 안의 일반 요괴 10단계 출현 트랙 | `1-1`(달걀귀신) ~ `1-10`(두억시니) |

### 2.2 MVP 범위 (`D17`·`D19`)

- **전투 무대:** 한국 1구역(`1-1`~`1-10` 일반 요괴 10종 + 1구역 보스 1종).
- **마법 서재 UI:** 데이터(`spells.json`) 기반 동적 스크롤 그리드로 구성한다. MVP에서는 **4속성 × 1~4서클 16칸(`4×4`)**과 하단 `5~9서클 확장 예정` 예고 배너 1줄만 표시하며, 4단계에서 5~9서클 데이터를 추가하면 UI 코드 수정 없이 자동으로 `4×9`로 확장된다.
- **UI 디자인 계승:** 기존 UI 1~2층 결정(폰트·팔레트·해상도 규격은 [`design-roadmap.md`](design-roadmap.md) 소유)을 로비 3탭·HUD·정산 화면에 그대로 계승한다.

### 2.3 한국 귀신 12종 배치와 1구역 보스 드랍 시드 (`D17`)

아래 배치는 현행 `game/assets/resources/data/enemies.json`의 ID를 기준으로 한다. 외형·이름 교체 5종의 원본 명세는 [`enemy-roster-art.md`](enemy-roster-art.md)가 소유하고 본편 데이터 반영은 `F148`을 따른다.

| 구분 | 구간/역할 | `enemies.json` ID | 현행 명칭 | 전투 역할 |
|---|---|---|---|---|
| 일반 1 | `1-1` | `dalgyal` | 달걀귀신 | 초반 근접 진입 |
| 일반 2 | `1-2` | `cheonyeo` | 처녀귀신 | 근접 추격 |
| 일반 3 | `1-3` | `eodukshini` | 어둑시니 | 근접 압박 |
| 일반 4 | `1-4` | `geuseundae` | 그슨대 | 중초반 근접 |
| 일반 5 | `1-5` | `jangsanbeom` | 장산범 | 고속 근접 |
| 일반 6 | `1-6` | `yacha` | 야차 | 근접 부채꼴 공격 |
| 일반 7 | `1-7` | `bulgasari` | 불가사리 | 돌진 압박 |
| 일반 8 | `1-8` | `kumiho` | 구미호 | 중후반 원거리 유격(`kite`) |
| 일반 9 | `1-9` | `mulgwisin` | 물귀신 | 중후반 방사 원거리 유격(`kite`) |
| 일반 10 | `1-10` | `dueokshini` | 두억시니 | 보스 소환 관문 대형 탱커 |
| 1구역 보스 | Boss | `imugi` | 이무기 | 부채꼴 3발 투사체 1구역 보스 |
| 예비 자산 | 2사이클(4구역) | `dokkaebi` | 도깨비 | 삭제하지 않고 2사이클 한국 구역 예비로 보존 |

**한국 1구역 보스(`imugi`) 전용 드랍 5종 요약:** 모든 아이템은 보스 격파 전용으로만 드랍하며, 구역별 유물은 몬스터 고유 유물과 나라 고유 유물 두 축으로 구성한다(통합 가중치·보수적 고정 스탯·고정 판매가 상세는 [`mvp-rewards-save.md`](mvp-rewards-save.md#2-보스-전용-드랍-원칙-명명-기준과-1구역-5종-드랍-풀) §2 소유).

- **판타지 장비 2종:** `참나무 지팡이`(`oak_staff`, 지팡이) · `마력 천 로브`(`mana_cloth_robe`, 갑옷)
- **유물 2종 (몬스터 고유 + 한국 고유):** `여의주`(`yeouiju`) · `금관`(`gold_crown`)
- **MVP 검증용 4서클 마법책:** `마법책: 화염 기둥`(`book_flame_pillar`, 정식 확장 시 7서클 이상 이전)

*(강화 재료 `이무기의 비늘`과 유물 강화 `Lv.1~5`는 MVP에서 제외하고 4단계 `F197`로 이월했다.)*

## 3. 핵심 게임 규칙

### 3.1 전투·생존·SP 수확 (`D2`·`D6`·`D7`·`D14`)

- **고정 배치·자동 시전과 보스전 한정 점사:** 일반 전투에서 플레이어는 화면 중앙에 고정되어 메모라이즈한 마법을 순수 자동 시전한다. 보스전에서는 좌우 대결 구도로 시점을 전환한 채 클릭(탭)으로 우선 대상을 지정하는 집중 사격(점사)만 예외적으로 허용하며(§3.4), 일반 전투의 수동·자유 조준 기능은 MVP 범위 밖(`F167`)이다.
- **생존·피격·방어력 모델:** 기존 HP와 0.5초 무적 구간(i-frame) 피격 모델을 유지하고, 본체 강화의 방어력(고정 피해 감소)을 결합한다. 방어력 계산(`PlayerDamageLogic.applyDefense`)에는 피해가 음수가 되어 체력이 회복되는 사고를 막는 하한 클램프를 둔다.
- **일반 라운드 타이머 (`roundDurationSec`):** 일반 라운드 타이머는 데이터 상수로 관리하며(기본 10분=600초 이상, 밸런스에 따라 조정), `X-10` 전용이 아니라 게임 시작부터 종료까지(보스전 일시정지 제외) 전체 일반 플레이 시간이다. 화력이 충분하면 한 판 안에서 여러 요괴 구간을 돌파해 보스전까지 도달할 수 있으며, 보스를 격파하면 남은 시간과 무관하게 승리·클리어로 즉시 라운드를 마친다.
- **종료 경로 4종 통일 정산:** 보스 격파(승리·클리어), 일반 타이머 만료, 플레이어 HP 0 사망, 보스전 30초 타임아웃 네 종료 경로 모두 동일한 정산 로직(`SaveManager.commitRound`)을 탄다. 네 종료 경로 모두 **누적 SP 100%와 해당 라운드 중 이미 돌파한 구간·구역 해금 기록(`highestUnlockedTrackIndex`·`highestUnlockedZone`)**을 확정 정산하며, **보스 격파 시에만 보스 전용 드랍과 `clearedBossIds`(정복 배지·구역 도감 압축 개방)**를 추가로 확정한다. 실패·조기 종료 시 재화나 이미 연 구간 해금 기록을 깎으면 상위 구간 실험과 재도전 선순환이 끊기기 때문이다.
- **원거리·유격 적 3종 처리:** `kumiho`·`mulgwisin`·`imugi`의 기존 유격(`kite`) 이동과 `EnemyProjectile` 코드를 유지한다. 이동 회피가 없는 중앙 고정 전투에서 초반 급사를 막기 위해 1구역 중후반에 배치하고 발사 피해·주기를 하향 튜닝해 최대 HP·방어력·제어(CC)·선제 처치의 성장 벽 역할을 맡긴다.
- **SP 결정 자석 수확과 고액 병합:** 기존 `XPItem` 풀링 경로를 SP 결정으로 전환해 바깥에서 중앙 플레이어로 자석 비행하게 한다. 활성 SP 결정이 **80개**를 넘으면 최근접·최저액 결정을 고액 결정으로 병합해 대량 처치 시 노드·GC 폭증을 막는다.

### 3.2 메모라이즈·잔가지·SP 단일 재화 (`D8`)

SP 단일 재화를 로비 3탭 전체에 통합한다.

| 로비 탭 | SP 소비처 | 비고 |
|---|---|---|
| **`[마법 서재]`** | 마법 해금 · 개별 마법 가변 잔가지 강화(`Lv.0~5`) | 잔가지 강화는 메모라이즈 용량 무료 |
| **`[본체 강화]`** | 본체 스탯 5종 + 한계 돌파 2종 | 분리 장착 슬롯(활성 3칸) · 20칸 통합 인벤토리(장비·유물·마법책, 판매·`0 SP` 버리기) 함께 배치 |
| **`[요괴 도감]`** | 구역별 스폰 풀 폭 압축(보스 격파 후 개방) · 개별 요괴 가중치/SP 드랍 강화 | 요괴 구간 순차 해금은 SP 소비가 아닌 전투 처치 관문(`D9`) |

- **본체 강화 5+2:** 본체 스탯 5종은 최대 HP · 방어력 · SP 획득량 · 공격력 · 시전 속도이며, 한계 돌파 2종은 **용량 돌파(스키마 `+5 × 20단계 → 125`, MVP 활성 캡 데이터 상수화)**와 **슬롯 돌파(`+1 × 2단계 → 최대 8칸`)**다(구체 레벨 곡선·비용은 [`mvp-combat-economy.md`](mvp-combat-economy.md#4-본체-52-스탯-도감-강화와-sp-경제-공식) §4 소유).
- **초기 메모라이즈와 서클별 비용:** MVP 시작 시점은 **6슬롯 · 용량 25**로 출발한다. 서클별 메모라이즈 비용은 1~4서클 **`2 / 4 / 6 / 9`**, 5~9서클 **`13 / 18 / 25 / 34 / 45`**다. 4서클 마법을 2개 이상 조합하는 시점에 초기 용량 25의 한계에 닿아 본체 용량 돌파의 체감이 자연스럽게 열린다.

### 3.3 요괴 구간 해금과 캘린더 윈도우 도감 (`D9`·`D16`)

- **단일 라운드 처치 관문 해금과 5구간 체크포인트:** `1-1`~`1-10` 순차 해금은 SP 소비가 아니라 **단일 라운드 내 처치 관문**으로 처리한다(`1-5` 돌파 시 `1-6`, `1-10` 100마리 돌파 시 보스 격파 여부와 무관하게 `2-1` 해금 기록 개방). 구간 돌파 카운터는 단일 라운드 내 휘발이며, 해금된 최고 구간(`highestUnlockedTrackIndex`)만 영구 저장한다. 실제 로비 출격 시작점은 데이터에 실존하고 해금된 5구간 블록 체크포인트(`checkpointTrackIndex <= highestUnlockedTrackIndex`)로만 선택하며, MVP에서는 `1-1`·`1-6`으로만 출격하고 `2-1`은 해금 기록만 유지한다.
- **구역별 슬라이딩 윈도우 도감:** 스폰 풀은 현재 도달 구간을 끝점으로 하는 슬라이딩 윈도우를 사용하며, **구역별 도감 폭 압축은 해당 구역 보스를 1회 격파한 뒤**에 구매가 개방된다(초회 구역에서 초반 요괴 특색이 생략되지 않게 막기 위함). 개별 요괴의 출현 가중치·SP 드랍 강화와 구체 압축 단계·스폰 공식은 [`mvp-combat-economy.md`](mvp-combat-economy.md#52-체크포인트-구역별-도감-압축과-스폰-공식) §5.2가 소유한다.
- **조작 경계:** 출현 구간·폭·가중치 설정 변경은 로비 전용으로 한정한다. 인게임에서는 현재 적용된 옵션을 HUD 요약 또는 ESC 일시정지 패널에서 **읽기 전용**으로 확인할 수 있다(인게임 실시간 폭 변경은 4단계 이월 `F170`).

### 3.4 보스 조우·타이머·보상 3축 (`D4`·`D5`·`D10`~`D15`·`D20`)

- **보스 소환 조건:** `X-10` 요괴를 단일 라운드 안에 누적 **100마리** 처치하면 보스가 등장한다. 소환 카운터는 단일 라운드 내 휘발이라 매 라운드 0에서 시작한다. 카운터를 라운드 간 누적하면 아직 보스 DPS가 부족한 플레이어가 다음 판 시작 직후 원치 않는 보스 타임아웃에 걸려 파밍 시간을 잃기 때문이다.
- **좌우 대결 구도 전환 (16:9 가로형 화면 최적화):** [`design-roadmap.md`](design-roadmap.md) §3.2의 16:9 가로형 해상도 규격과 `CameraController.orthoHeight`(현 기준 `360px`, HUD 제외 약 `280px`) 아래에서 플레이어를 화면 중앙 `(0, 0)`에 두면 거대 보스를 배치할 거리와 크기 여유가 부족하다. 보스전에 진입하면 **카메라 오프셋 이동**을 기본 방식으로 채택해(대안: 플레이어 좌측 고정 + 보스 우측 고정) **좌측 플레이어 대 우측 거대 보스** 좌우 대결 구도로 전환한다. 카메라 오프셋 방식을 쓰면 플레이어의 월드 좌표 `(0, 0)`을 유지한 채 자기중심 마법(노바·인페르노 등)의 기준 좌표를 바꾸지 않고 화면 구도만 바꿀 수 있다. 다만 발사체의 화면 이탈 판정과 우측 적 스폰·회수 경계(`SpawnGeometry`·`CameraController`·`EnemySpawner`)는 이동한 카메라 중심 오프셋을 반영해야 우측 보스 대상 발사체가 화면 안에서 조기 소멸하는 문제를 막을 수 있다. 보스전은 격파와 타임아웃 어느 쪽이든 즉시 라운드 종료 및 정산으로 끝나므로 종료 뒤 화면 중앙으로 복귀할 필요가 없다.
- **보스전 타이머와 우측 잡몹 스폰 규칙:** 보스가 등장하면 일반 라운드 타이머가 일시정지되고 **보스전 전용 30초 카운트다운**이 시작된다. 보스전 중 일반 요괴는 화면 사방이 아니라 **오른쪽 보스 쪽 화면 끝**에서 스폰되어 좌측 플레이어를 향해 진격하며, 이를 통해 광역 마법(잡몹 처리)과 단일·제어 마법(보스 속전속결) 사이의 빌드 트레이드오프를 유지한다. 일반 타이머 정지 구간에서 보스를 살려 두고 잡몹만 무한 파밍하는 편법을 막기 위해, 보스 활성 중에는 **일반 요괴 SP 드랍을 0으로 차단**한다. 또한 한 판당 보스 소환은 1회로 고정하므로 보스 등장 뒤에는 `X-10` 소환 카운터 누적을 중단해 보스전 중 중복 소환을 막는다.
- **파괴형 충전(차징) 약점 오브젝트와 그로기 기믹:** 단순한 30초 DPS 체크를 넘어 보스가 주기적으로 강공격을 충전하며 **파괴 가능한 약점 오브젝트**를 노출한다(1구역 이무기는 여의주를 노출하며, 상위 구역 보스마다 같은 역할을 맡는 구역 고유 오브젝트로 일반화한다). 충전이 끝나기 전에 약점 오브젝트를 파괴하면 보스의 강공격이 **취소(캔슬)**되고, 보스가 일정 시간 **그로기 상태(받는 피해 증가)**에 빠져 집중 타격 기회가 열린다.
- **보스전 플레이어 개입 — 클릭(탭) 집중 사격(점사):** 이동 없는 고정 배치를 유지하되, 보스전 중에는 **플레이어가 클릭(탭)한 대상(보스 본체·약점 오브젝트·거대 투사체)**을 마법이 우선 집중 사격한다. 자동 조준만 두면 마법이 가까이 붙은 잡몹에게만 집중되어 보스나 약점을 때리지 못하는 구조적 함정이 생기는데, 보스전 한정 점사로 이 함정을 해결하고 이동 없이도 판단과 조작 감각을 제공한다. 거대 보스 투사체를 마법으로 요격·파괴하는 기믹은 `F189` 상세 설계에서 선택적으로 검토한다.
- **격파 vs 타임아웃 분기:**
  - **30초 내 격파 (승리·클리어):** 보스 드랍과 `clearedBossIds`(정복 배지·해당 구역 도감 압축 개방)를 확정하고(이미 `1-10` 돌파로 열린 `highestUnlockedZone`은 종료 경로와 무관하게 유지), 일반 라운드 타이머를 재개하지 않은 채 즉시 이번 라운드를 종료해 정산 화면으로 이동한다. 한 판당 보스전은 1회로 완결되며, 보스 반복 파밍은 정산 뒤 로비에서 장비를 재정비해 새 라운드로 진입한다.
  - **30초 초과 (타임아웃):** DPS 체크 실패 관문으로 즉시 라운드를 종료하고 정산 화면으로 이동한다(누적 SP 100%와 이미 돌파한 구간·구역 해금 기록 유지).
- **보스 보상 3축:**
  1. **다음 구역 해금(`highestUnlockedZone`)과 보스 최초 격파 정복(`clearedBossIds`) 분리:** `1-10` 100마리 돌파 시 보스 격파 여부·종료 경로와 무관하게 `highestUnlockedTrackIndex = 10`과 `highestUnlockedZone = 2`를 커밋해 `2구역(일본) 해금(업데이트 예정)` 배지를 연다. 한국 1구역 보스(`imugi`)를 처음 격파하면 `clearedBossIds`에 기록해 **`1구역(한국) 정복` 배지와 해당 구역 도감 압축 구매**를 추가로 연다.
  2. **보스 전용 5종 통합 가중 드랍과 보상 화면 정리:** 보스 격파 시 5종 통합 가중 풀(장비 2종 · 유물 2종 · 마법책 1종)에서 독립 복원 추첨 2회를 수행한다(빈손 `0%`). 장비·유물은 고정 스탯으로 다음 라운드 시작 스냅샷에 1회 반영되는 영구 메타 아이템이며, 장착 슬롯(스키마 7+3칸 · MVP 활성 3칸)과 20칸 통합 인벤토리(`spell_book` 1권 1칸 포함)를 분리한다. 가방 공간이 부족하더라도 자동 미획득 없이 보상 화면에서 보상·기존 인벤토리 선택 `0 SP` 버리기로 직접 정리해 수령한다(`pendingBossDrops` 2단계 정산, 상세는 [`mvp-rewards-save.md`](mvp-rewards-save.md#3-장비-7부위유물-3칸-분리-슬롯-20칸-통합-인벤토리와-보상-화면-정리) §3 소유).
  3. **고서클 마법책:** 상위 마법 해금은 유물 장착과 분리된 별도 보스 드랍 '마법책' 아이템으로 처리한다. 최초 해금 시 `itemInventory`에서 해당 마법책 1권 개체를 소비(삭제)하고 `unlockedSpellIds`에 영구 기록하므로, 이후 유물을 교체하거나 팔아도 해금된 마법이 다시 잠기지 않는다. 중복 드랍된 마법책은 로비 인벤토리에서 고정 SP로 판매할 수 있다. 데이터 필드 `requiredSpellBookId`로 MVP에서는 4서클 마법 `flame_pillar`(`마법책: 화염 기둥`) 1종에 임시 적용하고 정식 확장 시 7서클 이상으로 코드 수정 없이 이전한다.

### 3.5 세이브 계약(`SaveDataV1`)과 웹 배포 안전 폴백 (`D18`)

정식 세이브 스키마 버전은 `1`, 기본 저장 키는 `monster_save_v1`, 손상 원본 백업 키는 `monster_save_v1_corrupt_backup`이다. **`SaveDataV1` 타입 정의(`pendingBossDrops`, `equippedGear`, `equippedRelics`, `itemInventory`, `zoneCompressionLevels`, `lastCommittedRoundId` 포함)와 원자성 10대 불변식은 [`mvp-rewards-save.md`](mvp-rewards-save.md#4-세이브-계약-savedatav1-원자성-불변식과-storageadapter) §4가 단독 소유한다.**

- **`StorageAdapter` 안전 폴백:** v1 웹 빌드는 itch.io 크로스-오리진 iframe에서 실행되므로 사생활 보호 모드나 서드파티 스토리지 차단 환경에서 `localStorage`가 `SecurityError`나 `QuotaExceededError`를 던질 수 있다. 예외가 발생하면 크래시하거나 조용히 데이터를 버리지 않고 인메모리 세션으로 자동 폴백하며 로비·정산 상단에 저장 불가 경고 배너를 띄운다.
- **손상 복구와 수동 백업:** JSON 파싱이 깨지거나 스키마가 손상된 문자열을 읽으면 원본 문자열을 `monster_save_v1_corrupt_backup` 키에 보존한 뒤 깨끗한 `SaveDataV1`로 초기화하고 경고를 표시한다. 로비 설정 패널에는 `64KB` 상한·키 오염 차단·스키마 검증이 포함된 세이브 문자열 Export/Import 기능을 기본 탑재한다.
- **배포 파이프라인 소유권:** v1 itch.io 웹 빌드와 v2 Steam PC 배포 절차는 [`ops-build.md`](../development/spec/ops-build.md)가 소유한다.

## 4. 현행 자산 전환 경계와 씬·테스트 계약

### 4.1 현행 자산 분류 매핑 (74 TS · 63 Test · 10 JSON · 3 Scene · 9 Prefab)

| 계층 | 유지 (Retain) | 슬림 유지 / 교체 (Slim / Replace) | 영구 절단 (Retire) |
|---|---|---|---|
| **`logic/` (37개)** | **23개:** `DebugEnhancementSeed`, `EnemyAttackLogic`, `EnemyVisualLogic`, `ExplosionLogic`, `FireGeometry`, `FireSchedulerLogic`, `FrameStatsLogic`, `HitboxLogic`, `I18nLogic`, `LoadoutLogic`, `MeasureScheduleLogic`, `MovementLogic`, `ObjectPoolLogic`, `OrbitLogic`, `PauseMenuLogic`, `PlayerLayerLogic`(`F150` 수정·`Facing` 타입 수용 완료), `SpatialGrid`, `SpellIconRowLogic`, `SpellPatternLogic`, `SpellVisual`, `StatusEffectLogic`, `UiFontProbeLogic`, `VfxRecipeLogic` | **6개:** `SpawnGeometry`(아레나 클리핑 제거·`MovementLogic`의 `Vec2` 참조 완료 + `F189` 카메라 오프셋 기준 뷰 경계·우측 스폰 반영), `PlayerDamageLogic`(`F186` 방어력 추가), `EnhancementLogic`(`F186` `GrowthStatLogic` 교체), `HudFormatLogic`(SP·보스 타이머 갱신), `ResultStatsLogic`(SP·유물·마법책·보스 정산 갱신), `SpawnDirectorLogic`(`F189` `CalendarSpawnLogic` 교체) | **8개:** **이동·아레나 절단 완료 6개**(`ArenaLogic`, `FacingLogic`, `FootprintLogic`, `MoveInputLogic`, `ObstacleLogic`, `RegionLogic`) / **카드·레벨업 절단 완료 2개**(`DeckLogic`, `ExperienceLogic`) |
| **`systems/` (9개)** | **4개:** `DataManager`(`maps/seoul`·`cards`/`experience` 로드 제거 완료 + 신규 JSON 추가), `I18n`, `LabRuntime`, `GameManager`(보스·방어력·정산 확장) | **4개:** `GrowthStatProvider`(구 `DeckManager` 슬림·개명 완료), `SpDropManager`(구 `ExperienceManager` 슬림·개명 완료), `EnemySpawner`(`ArenaLogic`·`MapManager` 참조 제거 완료 + `F189` 캘린더 스포너 연결), `WaveManager`(`F189` 트랙 진행 교체) | **1개:** **이동·아레나 절단 완료** `MapManager` |
| **`data/` (1개)** | **1개:** `GameTypes.ts`(`SaveDataV1`·유물·마법책·보스 타입 확장) | — | — |
| **`components/` (19개)** | **14개:** `EnemyController`(`ObstacleLogic`·`MapManager` 참조 제거 완료 + 보스전 잡몹 SP 0 분기), `EnemyProjectile`(`MapManager` 경계 제거), `FontProbe`, `LabFontLoader`, `LabVfxSink`, `NodeFactoryPool`, `PlayerLayerSync`(`Facing` 가져오기 갱신), `PoolManager`, `Projectile`(`MapManager` 경계 제거), `SpellCaster`(`F186` 스냅샷 연결 + `F189` 보스전 클릭 점사 우선 타겟팅 연결), `StatusVfxOverlay`, `VfxCompareBoard`, `VfxFactory`, `VfxLab` | **3개:** `CameraController`(`D22` 고정 중앙 뷰 제공자 슬림 유지 + `F189` 보스전 카메라 오프셋 전환 확장), `PlayerController`(이동 제거·중앙 고정 앵커 완료), `SpCrystalController`(구 `XPItemController` SP 자석 비행·병합 전환·개명 완료) | **2개:** **이동·아레나 절단 완료** `CircleObstacle`, `RegionRenderer` |
| **`ui/` (8개)** | **3개:** `DeathSequence`, `LocalizedLabel`, `Theme` | **4개:** `HudController`(SP·보스 타이머·도감 읽기 전용), `MainMenuController`(`F188` 로비 3탭), `PauseController`(도감 옵션 읽기 전용), `ResultController`(`F190` 정산) | **1개:** **카드·레벨업 절단 완료** `CardSelectPanel` |
| **JSON (10개)** | **5개:** `debug-enhancements.json`, `font-probe.json`, `player.json`, `vfx-lab.json`, `enemies.json`(12종 10+1+예비 1 배치·수치 튜닝) | **2개:** `spells.json`(1~4서클 16종 + `requiredSpellBookId`), `spawn-table.json`(`F189` 트랙·보스 테이블 교체) | **3개:** **이동·아레나 절단 완료** `maps/seoul.json` / **카드·레벨업 절단 완료** `cards.json`, `experience.json` |
| **Scene (3개)** | — | **3개:** `main.scene`(노드 정리 절차 §4.2), `menu.scene`(`F188` 로비 3탭), `result.scene`(`F190` 정산) | — |
| **Prefab (9개)** | **8개:** `Bullet`, `Enemy`, `EnemyBullet`, `ExplosionVfx`, `NovaVfx`, `OrbVfx`, `SpellRow`, `SpellSlot` | **1개:** `SpCrystal.prefab`(구 `XPItem.prefab` SP 결정 재활용·개명 완료) | — |
| **Test (63개)** | **38개:** `tests/game/` 19개 + `tests/docs/` 3개(`DocLinks`·`DocsReferences`·`EolPolicy`) + `tests/tools/` 1개(`SpriteMetrics`) + `tests/workflow/` 15개 무변경 회귀 보존 | **14개:** 이동·아레나 절단 완료 2개(`SpawnGeometry`, `Blender3dGate`) · 카드·레벨업 절단 완료 1개(`I18nKeyGuard`) · `F186~F190` 11개(`HudLayout`, `ResultStats`, `SpawnDirector`, `SpellEnhancementFramework` + `EnhancementLogic` 연동 7개: `DebugEnhancementSeed`, `FrostNova`, `Inferno`, `MagicCc`, `MagicExplosion`, `MagicSlow`, `ProjectileCount`) | **11개:** **이동·아레나 절단 완료 6개**(`BuildingCollision`, `CircleObstacle`, `HanRiverHazard`, `InputFocusReset`, `MapArena`, `Player4dir`) / **카드·레벨업 절단 완료 5개**(`DeckLogic`, `ExperienceLogic`, `MagicAddCard`, `PassiveEffects`, `XpBarFill`) |

**절단 연동 경계 메모:**

- `MovementLogic.ts`는 적 이동 알고리즘(지그재그·돌진·유격)과 공용 `Vec2` 타입을 제공하므로 유지하고, 플레이어 이동 충돌 전용인 `FootprintLogic.ts`는 이동·아레나 절단에서 제거 완료했다.
- 이동·아레나 절단에서 `ArenaLogic.ts`·`FacingLogic.ts`·`ObstacleLogic.ts`·`MapManager.ts`를 제거할 때, `SpawnGeometry.ts`는 아레나 클리핑을 제거하고 `Vec2`를 `MovementLogic.ts`에서 가져오도록 갱신하며, `Facing` 타입은 `PlayerLayerLogic.ts`로 이전해 `PlayerLayerLogic.ts`·`PlayerLayerSync.ts`·`Blender3dGate.test.ts`의 가져오기(`import`) 경로를 함께 갱신했다. 같은 범위에서 `EnemyController.ts`(`ObstacleLogic`·`MapManager`), `EnemySpawner.ts`(`ArenaLogic`·`MapManager`), `DataManager.ts`(`maps/seoul`)의 절단 참조도 함께 제거했다.
- 카드·레벨업 절단에서 `cards.json`·`experience.json`을 제거할 때 `DataManager.ts`의 해당 로드 경로와 `I18nKeyGuard.test.ts`의 `cards.json` 검사를 함께 정리했고, `F186`에서 `EnhancementLogic.ts`를 `GrowthStatLogic.ts`로 교체할 때 연동되는 `DebugEnhancementSeed.ts`·`VfxRecipeLogic.ts`와 7개 테스트를 함께 전환한다.

### 4.2 `main.scene` Missing Script 0건 방지 절차 (`D3`·`D22`)

1. **슬림 유지 3개 (씬 편집 0건):**
   - `CameraController`: 플레이어 추적과 아레나 클램프만 제거하고 고정 중앙`(0, 0)`과 `viewHalfW`·`viewHalfH` 제공을 유지한다. 이로써 `EnemySpawner`·`VfxLab` 수정과 `main.scene` 편집 없이 향후 보스전 좌우 대결 카메라 오프셋 전환과 대마법 카메라 쉐이크 확장 자리를 보존한다.
   - `GrowthStatProvider`(구 `DeckManager`): 카드 드로우를 제거하고 성장 스탯 제공자와 `LabRuntime` 시드 호환 역할로 슬림 유지한다.
   - `SpDropManager`(구 `ExperienceManager`): 레벨업 로직을 제거하고 SP 결정 풀 및 라운드 SP 누적 소유자로 슬림 유지한다.
2. **에디터 분리 5개 (스크립트 삭제 전·동시에 Cocos 에디터에서 노드·컴포넌트 분리 후 씬 저장):**
   - **이동·아레나 절단 완료 (4개):** `RegionRenderer`(`RegionOverlay`), `CircleObstacle`(`Dome_1`·`Dome_2`), `MapManager`.
   - **카드·레벨업 절단 완료 (1개):** `CardSelectPanel`.
3. **에셋 `.meta` 규칙:** `.meta` 파일 생성·정리와 씬 저장 검증 절차는 [`ops-cocos-assets.md`](../development/spec/ops-cocos-assets.md)가 소유한다. 각 절단 슬라이스의 인게임 검증에서 Cocos 에디터 콘솔에 `Missing Script` 경고가 0건임을 확인한다.

### 4.3 신규 테스트 계약과 60fps 웹 성능 가드 (`D23`)

- **신규 순수 코어 단위 테스트 (경계·예외 포함):** `SpCrystalLogic`, `SaveLogic`+`StorageAdapter`(모의 `SecurityError`·`QuotaExceededError`·손상 JSON·Export/Import), `GrowthStatLogic`, `BossEncounterLogic`(30초 타이머·부위 약점 파괴·그로기·우선 점사 타겟팅), `BossRewardLogic`+`ItemInventoryLogic`(5종 통합 가중 풀·20칸 통합 인벤토리·보상 화면 `0 SP` 정리), `CalendarSpawnLogic`, `PlayerDamageLogic.applyDefense`.
- **헤드리스 통합 시뮬레이션 테스트:** `tests/game/shared/PivotRoundLoop.integration.test.ts`를 `F186d`에 추가해 `1-1→1-10 처치 관문 → 이무기 보스(잡몹 SP 0 · 약점 파괴/그로기 · 30초 분기) → 5종 통합 풀 드랍 → 보상 화면 정리·pendingBossDrops 수령 확정 → 마법책 소비 영구 해금 → 재출격` 종단간 루프를 Cocos 진입 전 Vitest로 검증한다.
- **신규 데이터 JSON:** `bosses.json`, `items.json`(장비·유물·마법책 통합), `zone-tracks.json`.
- **60fps 웹 성능 가드 (16.6ms/frame, itch.io WebGL 기준):**
  - 활성 SP 결정 상한 **80개** 초과 시 고액 결정 병합 + 기존 `PoolManager` 재사용(SP 결정 전환 완료).
  - 동일 반경 버킷 **0.05초** 내 중복 피격·사망 VFX 스로틀링과 경량 파편 풀링(`F191`), 기존 `VfxLab`·`FrameStatsLogic`으로 프레임 상위 5% 실측.
  - 기존 `SpatialGrid`(128px 셀, 프레임당 1회 지연 재구축) 유지 및 `CalendarSpawnLogic` 가중치 누적합 배열을 로비 설정 변경 시 1회 사전 계산(`F189`).

## 5. 단계별 실행 로드맵 (MVP)

단일 저장소의 씬·타입·단일 워크플로 상태 파일 제약상 토대·절단(완료)부터 `F187`(Fun Gate)까지는 직렬로 진행하고, Fun Gate 통과 뒤 `F188`·`F189`·`F190`은 병렬화가 가능하다(`GameTypes.ts`·`DataManager.ts`·`GameManager.ts` 계약을 `F186`에서 고정). 각 슬라이스의 현재 진행 상태(대기·진행중·완료)는 [`next-up.md`](../development/next-up.md), [`backlog.md`](../development/backlog.md)(Fun Gate 이후), 완료 아카이브가 소유한다.

| 단계 | 작업 ID | 핵심 범위 | 선행 |
|---|---|---|---|
| **토대 (완료)** | 완료 | 백로그 2계층(`next-up.md` + `§0` 연속 후속 슬롯) 가드 테스트, `pivot-roadmap.md` 신설, 구 기획 정본 3종 전환 배너, 구 백로그 정리 | — |
| **절단·SP 기초 (완료)** | 완료 | 이동·아레나·장애물·한강 절단, 카드·레벨업 절단, `SpCrystalLogic`(자석 비행·80 상한 병합), SP 전환·개명, `roundDurationSec` 라운드 타이머 기초 연결 | 토대 |
| **MVP 설계 (완료)** | `F185a` · `F185b` | [`mvp-combat-economy.md`](mvp-combat-economy.md)(1~4서클 16종·SP 경제·1구역·이무기 보스) · [`mvp-rewards-save.md`](mvp-rewards-save.md)(보스 전용 5종 드랍·20칸 통합 인벤토리·보상 정리·`SaveDataV1`·JSON 5종) | 절단·SP 기초 |
| **코어·검증** | `F186` | `SaveDataV1`·`StorageAdapter`·성장·도감·보스(부위 약점·그로기·우선 점사)·아이템/인벤토리/마법책·방어력 순수 코어, 1구역 데이터, 단위 테스트 + `PivotRoundLoop.integration.test.ts` (`F186a`~`F186d` 4분할) | `F185b` |
| | `F187` | 코드 생성 임시 오버레이 `ui/FunGateOverlay.ts` 1파일(`.meta`/프리팹 변경 0건, `F188` 착수 시 삭제)로 Fun Gate 4신호 실플레이 검증 | `F186` |
| **MVP 완성** | `F188` | `FunGateOverlay.ts` 삭제, 정식 로비 3탭(`menu.scene` — `4×4` 마법 서재·5~9서클 예고 배너·`[근거리 방어]` 태그·최초 가이드, 본체 5+2 및 분리 슬롯·20칸 통합 인벤토리, 도감 5구간 체크포인트/구역별 보스 격파 후 압축, 저장 경고 배너·Export/Import) | `F187` |
| | `F189` | `CalendarSpawnLogic`·보스 조우 시스템(`CameraController` 좌우 오프셋 전환·`SpawnGeometry`/`EnemySpawner` 우측 잡몹 스폰 및 경계 보정·`WaveManager`·거대 보스 부위 약점/그로기·`SpellCaster` 클릭 점사 연결·거대 투사체 요격 선택 검토) 연결, 인게임 HUD/ESC 도감 읽기 전용 표시 | `F187` |
| | `F190` | 정산 씬 개편(`ResultController`·`result.scene` — SP·5종 보스 드랍 보상 화면 정리 및 `pendingBossDrops` 수령 확정·`highestUnlockedZone=2` 해금 배지와 `clearedBossIds` 정복 배지 분리 표시, `F32` 유휴 노드 정리) | `F187` |
| | `F191` | 1~4서클 16종 공통 효과 원형 마법 구현(`spells.json`·`SpellCaster`), 장판 시인성 검토·튜닝, 0.05초 VFX 스로틀링, 60fps `maxEnemies` 실측, MVP 최종 검증 | `F188`, `F189`, `F190` |

**구 기획 정본 3종 본문 교체 시점:** 실제 코드가 바뀌기 전에 구 기획 정본 본문을 미리 덮어쓰면 코드와 정본이 어긋나므로, `F185`에서는 목표 상세 설계 기준만 먼저 확정(세션 기록 또는 설계 문서로 정리)하고, 구 정본 본문 교체는 아래 구현·검증 슬라이스에서 실제 코드 변경에 맞춰 수행한 뒤 `wf canon-done`으로 상태 파일에 적는다.

- [`magic-system-mage.md`](magic-system-mage.md) → `F186` · `F191`
- [`enemy-system.md`](enemy-system.md) → `F186` · `F189`
- [`roadmap.md`](roadmap.md) → `F191` (MVP 검증 완료 후)

## 6. 검증 관문 (Fun Gate & MVP 통과 기준)

### 6.1 Fun Gate (`F187`, `D21`)

정식 로비 3탭 UI(`F188`)에 착수하기 전에 얇은 코드 생성 오버레이(`ui/FunGateOverlay.ts` 1파일)로 아래 **4개 객관 관찰 신호**를 실플레이 판정한다.

1. 광역 프리셋과 단일·제어 프리셋 사이에 잡몹 처리 효율과 보스 30초 컷 효율의 격차가 실제로 나타난다.
2. 테스트 라운드 안에서 `1-10` 구간 도달과 `이무기` 보스 30초 내 격파가 성립한다.
3. `여의주`·`금관`·장비 장착과 4서클 `화염 기둥` 마법책 해금 뒤 같은 구간 요괴의 처치 속도 가속이나 파밍 효율 변화가 체감된다.
4. 잡몹 파밍 라운드와 보스 30초 컷 도전 라운드(또는 보스 클리어 시간 단축) 사이에 목적에 맞춰 메모라이즈 조합과 유물(`여의주` 대 `금관`)을 자발적으로 바꾸려는 유인이 생긴다.

**2단 실패 분기 (사용자 판정, 인위적 반복 상한 없음):**

- **수치·스폰 템포 문제** (예: 제한 시간 안에 보스 도달 불가, 원거리 피해 과다) → JSON 밸런스 수치 조정 후 재검증한다.
- **구조적 재미 부재** (예: 단일 프리셋 하나로 잡몹·보스를 모두 압도해 조합 변경 유인이 없음) → `F188` 정식 로비 UI 착수를 중단하고 핵심 메커니즘을 재설계한다.

### 6.2 MVP 통과 기준 (`F191`)

1. 강화 뒤 같은 요괴의 처치 속도가 눈에 띄게 빨라진다.
2. 같은 자원 총량에서 메모라이즈와 캘린더 윈도우 선택에 따라 분당 SP와 보스 수익 차이가 발생한다.
3. 더 강해지기 위해 자발적으로 재출격할 동기가 형성된다.
4. 요괴 구간 이동과 스폰 풀 압축의 유인이 플레이어에게 이해된다.
5. 보스 유물(`여의주`·`금관`)·장비 장착과 4서클 마법책(`화염 기둥`) 해금이 체감 돌파로 이어진다.

## 7. 범위 밖 (4단계 이후 확장)

아래 항목은 MVP 범위에서 분리해 [`backlog.md`](../development/backlog.md)에 이월 등록한다.

- **일반 전투 수동 조준 부가 기능 (`F167`):** MVP에서는 일반 전투 순수 자동 시전과 보스전 한정 클릭(탭) 집중 사격(점사)까지만 검증하고, 일반 전투의 수동·자유 조준 기능은 4단계에서 재검토한다(`D2`).
- **상점(포션·스킬 초기화) 및 꾸미기·스킨 파이프라인 재검토 (`F168`·`F109`):** 유료 스킨 착수 전 `F109` 레포 비공개 전환이 필수다(`D11`).
- **보스 격파 시 캐릭터 주위 유물 회전 연출 (`F169`):** 4단계 아트·스킨 파이프라인에 합류시킨다(`D12`).
- **인게임 실시간 캘린더 윈도우 폭 변경 (`F170`):** MVP는 로비 설정과 인게임 HUD/ESC 읽기 전용 표시로 한정한다(`D16`).
- **5~9서클 마법 콘텐츠 & 2구역(일본)·3구역(중국)·2사이클(`도깨비` 예비) 확장 (`F171`):** MVP는 한국 1구역 + 1~4서클 16칸으로 완결한다(`D17`·`D19`·`D20`). 적별 화상(Burn) DoT와 6종 미만 도감 압축도 함께 검토한다.
- **장비·유물 메타 및 조건부 옵션 확장 (`F197`):** 유물 강화 재료(`이무기의 비늘`) 및 유물 강화(`Lv.1~5`), 미활성 장비 5부위·유물 2칸 개방, 구역별 추가 유물(몬스터 고유·나라 고유 2축), 마법 종류별·근접/원거리/보스 귀신별 조건부 옵션, 장비 등급·랜덤 옵션, 인벤토리 상한 확장 아이템을 4단계로 이월한다.

## 기각된 대안

- **Approach A — 최소 실증 우선** (2026-12-15) — 백로그 컨텍스트 과소비와 분할 슬라이스 단절을 해소하지 못한 채 버림 코드가 먼저 생김
- **Approach B — Fun Gate 생략 정석 직행** (2026-12-15) — 정식 로비 3탭 UI 완성 전까지 보스·메모라이즈 핵심 재미 검증이 지연되어 재작업 위험이 큼
- **`wf backlog` 통합 CLI 신규 구축** (2026-12-15) — 마크다운 2계층(`next-up.md` + `§0`)으로 충분해 스코프 팽창을 피하고 ID 조회·중복 검사만 `F166`으로 분리
- **보스전 중 일반 요괴 SP 드랍 유지 및 타임아웃 시 보스 퇴각** (2026-12-15) — 일반 타이머 정지 구간에서 잡몹 무한 파밍 편법이 열리고 30초 DPS 체크 관문이 흐려짐
- **보스 유물 라운드 중 즉시 발동 및 슬롯 장착 종속 마법 해금** (2026-12-15) — 라운드 시작 시 스탯 스냅샷 1회 계산 불변식이 깨지고 유물 교체·판매 시 해금 마법이 다시 잠기는 복잡도가 생김
- **`CameraController` 완전 삭제** (2026-12-15) — `EnemySpawner`·`VfxLab`의 화면 크기 참조가 끊겨 스폰 중단과 `main.scene` Missing Script 위험이 생기고 향후 카메라 쉐이크 자리도 사라짐
- **보스 격파 후 일반 타이머 재개 및 동일 라운드 다중 보스 연속 소환** (2026-12-17 반전) — 보스 격파가 한 판의 명확한 클리어·종료 지점이 되어야 정산·로비 정비 리듬이 살고 같은 보스를 한 판에서 반복하는 늘어짐을 막을 수 있음
- **일반 라운드 기본 타이머 60초 단축안** (2026-12-18 반전) — 한 판 플레이 타임이 지나치게 짧아 최소 10분(600초) 기준으로 전환
- **보스전 화면 중앙 (0, 0) 고정 유지 및 사방 잡몹 스폰** (2026-12-20 반전) — 16:9 가로형 구도(`CameraController.orthoHeight` 현 기준 `360px`, HUD 제외 약 `280px`)에서 세로 여백이 좁아 거대 보스를 배치할 거리와 크기 여유가 부족하므로 좌우 대결 구도(카메라 오프셋)와 우측 잡몹 스폰으로 전환
- **보스전 무개입 순수 자동 조준(단순 30초 DPS 체크) 유지** (2026-12-20 반전) — 자동 조준이 가까운 잡몹에게만 집중되어 보스나 약점을 타격하지 못하는 구조적 함정과 플레이어 개입 부재를 해소하기 위해 파괴형 약점·그로기 기믹과 보스전 한정 클릭(탭) 집중 사격을 도입
- **1구역 유물 `100%` 확정 드랍, 임시 명칭 `비전서: 용염 폭발` 및 MVP 강화 재료 포함** (2026-12-26 반전) — 보스 전용 5종 통합 가중 풀 2회 추첨(빈손 `0%`), `마법책: 화염 기둥`으로 전환하고 강화 재료·유물 강화는 `F197`로 이월
- **고정 3갈래 잔가지 튜플(`[number, number, number]`)** (2026-12-26 반전) — 마법별 유효 강화 축 개수가 달라 키 기반 맵(`Record<string, Record<string, number>>`)으로 전환
- **자유 시작점 캘린더 윈도우·전역 도감 압축·보스 격파 필수 `2-1` 개방** (2026-12-26~27 반전) — 5구간 블록 체크포인트(`1-1`·`1-6`·`2-1`), `1-10` 돌파 시 보스 무관 `2-1` 개방, 구역별 보스 1회 격파 후 독립 도감 압축 개방으로 전환
- **`SaveDataV1` 미사용 예약 필드(`enhanceMaterials`·`level`) 필수 유지** (2026-12-26 반전) — MVP 기간 죽은 계약을 없애고 4단계 도입 시 선택 필드와 기본값 해석으로 무파괴 확장
- **`spellBooks` 가방 분리 보관 및 20칸 만석 초과 보상 자동 미획득** (2026-12-27 반전) — 마법책 1권 1칸 통합 인벤토리와 보상 화면 `0 SP` 선택 버리기(`pendingBossDrops` 2단계 정산)로 전환
