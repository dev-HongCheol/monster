# 07. 다음 작업 연결 지점 (`07-next-step-bridge.md`)

> 문서 연결: 이전 `06-commands-and-env.md`(실행 환경·명령어) → 현재 문서(`07-next-step-bridge.md`: 다음 작업과 미결정 사항) → 다음 `08-self-check.md`(이해도 자가 점검 Q&A).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치; 진행 중 미머지 참조: `feat/f186a1-save-core-defense@e1c9efb`)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 지금 서 있는 위치 (피벗 진행 타임라인)

```mermaid
flowchart LR
  V01["v0.1 백업 (backup/v0.1-monster)"]
  CUT["피벗 절단 완료 (p2a · p2b · p2c · f174a/b)"]
  SPEC["F185a · F185b 정본 완료 (1af3dc5, main)"]
  A1["F186a1 진행중 (미머지 e1c9efb)"]
  A2["F186a2 대기 (StorageAdapter)"]
  BCD["F186b · F186c · F186d (마법·스폰·보상 데이터/로직)"]
  FG["F187 (Fun Gate 오버레이 검증)"]
  UI["F188~F191 (로비·보스·정산·마법 연출)"]

  V01 --> CUT --> SPEC --> A1 --> A2 --> BCD --> FG --> UI
```

- **`main` (`1af3dc5`)까지 완료된 것:**
  - `F185a` (`6f20566`): `docs/planning/mvp-combat-economy.md` 신설(1~4서클 16종 마법, SP 경제 공식, 1구역 트랙, 이무기 보스전).
  - `F185b` (`1af3dc5`): `docs/planning/mvp-rewards-save.md` 신설(보스 5종 드랍 풀, 7+3 슬롯, 20칸 통합 인벤토리, `SaveDataV1`, JSON 5종 스키마).
- **별도 브랜치에서 진행 중(아직 `main` 미머지):**
  - `F186a1` (`feat/f186a1-save-core-defense@e1c9efb`, `user-verification` 단계): `GameTypes.ts` 세이브·아이템 타입, `PlayerDamageLogic.applyDefense`, `logic/shared/SaveLogic.ts` + 단위 테스트(`SaveLogic.test.ts`, `PlayerIframe.test.ts`).

---

## 2. 바로 이어질 작업 (`docs/development/next-up.md` 기준)

| 순서 | ID | 상태 | 작업 범위 | 이전 단계와 이어지는 핵심 인터페이스 |
|---|---|---|---|---|
| **연속 후속** | **`F186a2`** | 대기(`F186a1` 후) | `StorageAdapter` (웹 스토리지 폴백·손상 원본 백업) | `SaveLogic.serializeSaveData`, `parseSaveData`, `monster_save_v1`, `monster_save_v1_corrupt_backup`, `quota_exceeded`/`security_error` 폴백, 원본 보호 3플래그 |
| 1 | **`F186b`** | 예정 | `GrowthStatLogic` · `spells.json` 16종 개편 · 기존 연동 테스트 7종 전환 | `ISaveValidationSpellInfo` (`memorizeCost`, `allowedSubUpgrades`) |
| 2 | **`F186c`** | 예정 | `CalendarSpawnLogic` · `BossEncounterLogic` · `StatusEffectLogic.canEnemyAct` · `enemies.json`/`zone-tracks.json`/`bosses.json` | `ISaveValidationBossInfo`, `enemyIds`, `zoneBossIds`, `checkpointTrackIndices` |
| 3 | **`F186d`** | 예정 | `BossRewardLogic` · `ItemInventoryLogic` · `items.json` · `DataManager` 로드 · `PivotRoundLoop.integration.test.ts` | `ISaveValidationItemInfo` (`itemKind`, `gearSlot`), `computeEquipRelicBonuses` |
| 4 | **`F187`** | 열림(`F186` 후) | Fun Gate 임시 오버레이 검증 (`FunGateOverlay.ts` 1파일) | 4신호로 재미 게이트 검증 후 UI 본격 투자 여부 결정 |
| 5 | **`F118`** | 열림 | 워크트리 `vitest` 실행 지원 검토 | `game/temp/tsconfig.cocos.json` 없는 환경에서의 실행 기준 |

---

## 3. 향후 슬라이스에서 교체될 "임시/과도기" 코드 연결 지점

| 현재 파일 | 현재 임시 상태 | 바뀔 작업 / 방향 |
|---|---|---|
| `game/assets/resources/data/spells.json` | 구 5종 마법(`fireball` 1티어 등) | `F186b`에서 1~4서클 16종으로 개편 |
| `game/assets/scripts/systems/DataManager.ts` | JSON 4종만 로드 | `F186d`에서 `items.json`, `zone-tracks.json`, `bosses.json` 등 신규 카탈로그 로드 연결 |
| `game/assets/scripts/systems/GameManager.ts` | `applyDefense` 미연결, `_snapshotResult`에서 `level=1`·패시브 `0` 고정, `SaveManager.commitRound` 미연결 | `F187`~`F190`에서 방어력·보스전·4종 종료 통일 정산 연결 |
| `game/assets/scripts/ui/ResultController.ts` | 구 런 통계(레벨·패시브 3줄) 출력 | `F190`에서 `pendingBossDrops` 보상 정리 화면(0 SP 버리기 + 수령 확정) 결합 |
| `game/assets/scripts/components/shared/CameraController.ts` | 카메라 `(0, 0)` 완전 고정 | `F189`에서 보스전 좌우 대결 구도 카메라 오프셋 반영 + `SpawnGeometry` 이탈 경계 연동 |
| `game/assets/scripts/systems/GrowthStatProvider.ts` | 구 `EnhancementLogic`(cap 4) + `debug-enhancements.json` | `F186b` 이후 본체 5+2 스탯·가변 잔가지·장비/유물 라운드 시작 스냅샷 연결 |
| `docs/planning/magic-system-mage.md`, `enemy-system.md`, `roadmap.md` | 구 기획 정본 유지 | 각 구현 완료 슬라이스에서 코드 변경과 함께 교체 |

---

## 4. 미결정 · MVP 범위 밖으로 이월된 항목

- **유료 스킨(v2) 작업 전 선행 조건:** 레포 비공개 전환 및 출처 기록 구조(`F109`) 완료 필수.
- **강화 재료(`이무기의 비늘`) 및 유물 강화 `Lv.1~5`:** MVP 제외, 4단계(`F197`) 이월.
- **5~9서클 대마법(`인페르노`, `메테오`, `블리자드`, `썬더스톰`):** `F171`로 보존(MVP는 `4×4` + 하단 예고 배너).
- **인게임 실시간 스폰 폭 변경:** MVP는 로비 전용(인게임은 읽기 전용), `F170` 이월.
- **일반 전투 수동·자유 조준:** MVP 비목표(`F167`), 보스전 한정 클릭 점사만 허용.
- **적 근접 휘두르기(`melee_sweep`) AABB 정밀화:** `F66` 백로그.
- **보스 거대 투사체 요격·파괴 기믹:** `F189` 상세 설계에서 선택적 검토.
- **장판(`flame_pillar`, `frost_field`) 시각 시인성·밀도:** `F191` 인게임 화면 확인 후 튜닝.
