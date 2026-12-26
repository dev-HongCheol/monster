# F185b 독립 코드 리뷰 이슈 기록

- **슬라이스:** `f185b-mvp-rewards-save`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `read-only`, `medium`)
- **검토 커밋 (최신 2차):** `6f20566dd6aa69ba25104c5d750f6942a396b4c6..452f480` (수정분 `f736b26..452f480`)
- **판정 이력:** 1차 `With fixes` (C0 · I4 · M2) → **2차 `Yes` (C0 · I0 · M1)**

---

## 1. 1차 리뷰 이슈 목록 (`f736b26`)

### Critical

- 이슈 없음.

### Important

| ID | 위치 | 문제 및 수정 내용 | 상태 |
|---|---|---|---|
| **I-1** | `docs/planning/mvp-rewards-save.md` §2.3 · `docs/planning/mvp-combat-economy.md` §4.2 | 신규 정본은 보너스 5종을 전투 정본 §4.2에 입력한다고 명시했으나 전투 정본 §4.2에는 피해·시전 속도·SP 획득 3종만 있고 최대 HP·방어력 합산식이 없었다. 전투 정본 §4.2에 `equipRelicMaxHpBonus`·`equipRelicDefenseBonus`를 포함한 `effMaxHp`·`baseAndOtherDefense` 합산식을 명시하고(`mana_shield` 일시 방어력은 별도 합산), 계획 문서 §3.3에 범위 확장 기록을 남겼다. | 수정됨 |
| **I-2** | `docs/planning/pivot-roadmap.md` §3.3 · `docs/planning/mvp-rewards-save.md` §4.1·§4.2 · `docs/planning/mvp-combat-economy.md` §5.2 | 로드맵이 `2-1`까지 출격 선택할 수 있다고 서술한 반면 세이브 정본은 MVP에서 `0`·`5`만 허용했고, 불변식 9에 해금 여부 검증 조건(`<= highestUnlockedTrackIndex`)이 빠져 있었다. 세 정본 모두 해금 기록과 출격 가능 여부를 분리해 실존 & 해금 조건을 만족하는 체크포인트만 허용하고 MVP의 `2-1`은 해금 기록만 유지하도록 통일했다. | 수정됨 |
| **I-3** | `docs/planning/pivot-roadmap.md` §3.1·§3.4·§5 | `1-10` 돌파로 `highestUnlockedZone = 2`가 열리는 새 규칙과 달리 §3.1·§3.4 승리 설명에 보스 격파 시 구역 해금 보상을 확정한다는 구 문구가 남아 있었고, 정산 화면 해금 배지와 정복 배지가 구분되지 않았다. 4종 종료 경로 모두에서 이미 돌파한 구간·구역 해금 기록(`highestUnlockedTrackIndex`·`highestUnlockedZone`)을 커밋하고, 보스 격파 시에만 보스 드랍과 `clearedBossIds`(정복 배지·도감 압축 개방)를 확정하도록 분리했다. | 수정됨 |
| **I-4** | `docs/planning/mvp-rewards-save.md` §4.1·§4.2 | 불변식 5가 같은 `roundId` 재호출 시 직전 정산 결과 반환을 요구했으나 세이브에는 `lastCommittedRoundId`만 있고 수령 확정 후 `pendingBossDrops`도 비워져 결과를 복원할 수 없었다. 중복 지급 방지(no-op) 계약으로 정리해 재호출 시 `{ committed: false, save: currentSave }`를 반환하도록 명시하고, 수령 확정 전후와 새로고침 이후 재호출 테스트를 `F186a`에 포함했다. | 수정됨 |

### Minor

| ID | 위치 | 문제 및 수정 내용 | 상태 |
|---|---|---|---|
| **M-1** | `docs/development/backlog.md` B1 | `15% 감쇠` 표현이 원 피해의 85% 적용으로 오독될 수 있었다. `후속탄은 원 피해의 15%만 적용하고 flame_pillar 후속 폭발은 20%만 적용한다`로 명확히 수정했다. | 수정됨 |
| **M-2** | `docs/planning/mvp-rewards-save.md` §6 | `F186a~c` 구현 분할 표에 전투 정본이 단독 소유하는 구체 수치(`0.94^bonus`, `×0.35`, `30초` 등)가 재기재돼 있었다. 검증할 동작·경계 조건과 전투 정본 해당 절 링크로 교체해 값 의존을 제거했다. | 수정됨 |

### 정책 · 설계 의견 (기록 전용)

- 별도 의견 없음.

---

## 2. 2차 재리뷰 (`452f480`)

- **검토 범위:** 수정분 `f736b26..452f480` 및 전체 정합성 `6f20566..452f480` (7개 파일, `.meta` 변경 없음)
- **판정:** **`Yes` (Critical 0 · Important 0 · Minor 1)**
- **1차 지적 해소 확인:** `I-1`·`I-2`·`I-3`·`I-4`·`M-1`·`M-2` 6건 모두 해소 확인.

### Minor (보류 기록)

| ID | 위치 | 문제 및 보류 사유 | 상태 |
|---|---|---|---|
| **M-3** | `docs/development/sessions/2026-12-27-f185b-mvp-rewards-save-plan.md:155,159` | 불변식 5·9에 1차 리뷰 반영 전 문구가 남아 있다. 세션 계획 문서는 당시 결정 기록 층이고 현재 정본 3종과 본 리뷰 문서에는 최종 수정 계약이 정확히 반영돼 있으므로 절차상 보류하고 병합한다. | 보류 |
