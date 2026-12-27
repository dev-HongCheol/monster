# 02. 핵심 용어 · 도메인 규칙 · 데이터 구조 (`02-domain-and-data.md`)

> 문서 연결: 이전 `01-end-to-end-flow.md`(전투 1사이클 끝까지 추적) → 현재 문서(`02-domain-and-data.md`: 용어·규칙·JSON 데이터 구조) → 다음 `03-architecture-and-why.md`(설계 결정과 이유).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 핵심 용어와 3단 진행 계층

| 용어 | 의미 | 예시 / 현행 구현 여부 |
|---|---|---|
| **사이클 (티어)** | 전체 구역 순환 단위 | 1사이클(1~3구역), 2사이클(4구역~) *(피벗 목표)* |
| **구역 (Zone = 스테이지)** | 국가 테마별 전투 무대와 보스 단위 | 1구역(한국), 2구역(일본), 3구역(중국) *(피벗 목표)* |
| **요괴 구간 (`X-1`~`X-10`)** | 한 구역 안의 일반 요괴 10단계 출현 트랙 | `1-1`(달걀귀신) ~ `1-10`(두억시니) *(피벗 목표)* |
| **메모라이즈 (슬롯/용량)** | 로비 `[마법 서재]`에서 전투에 들고 갈 마법 장착 체계 | MVP 시작 6슬롯 · 용량 25 *(현행 코드는 `MAX_SLOTS = 6`만 존재)* |
| **가변 잔가지** | 마법별 유효 강화 축만 노출하는 `Lv.0~5` 강화 (용량 무료) | `damage`, `cooldown`, `range`, `duration`, `projectileCount`, `chainCount`, `procChance`, `effectPower` |
| **SP (단일 재화)** | 적 처치로 떨어지는 결정이자 로비 3탭 공용 화폐 | 현행: `SpCrystal` · `SpDropManager` 구현됨 / 소비처 로비는 미구현 |
| **피격 틱 (i-frame)** | 고정 주기 `0.5s`마다 누적 최대 피해 1방만 적용하는 무적 창 | `PLAYER_HIT_TICK_SEC = 0.5` (`GameManager.ts`, `PlayerDamageLogic.ts`) |
| **정본 (Canon)** | "지금 어떻게 되어 있나"를 답하는 유일한 기준 문서 | `docs/planning/`, `docs/design/spec/`, `docs/development/spec/` |

---

## 2. 전투 판정 불변식 (`docs/development/spec/game-combat.md`)

1. **형태 경계 — 플레이어는 사각형(AABB), 적 진영은 원:**
   - 적 수백 마리가 도는 공간 그리드·충돌·폭발 핫패스에 원-사각형 분기가 들어가지 않게 하려는 성능 규칙이다.
   - 플레이어 피격만 사각형(`circleIntersectsBox`)이라 접촉 피해와 적 발사체 경로만 원 대 박스 판정을 쓴다. (단, 근접 휘두르기 `melee_sweep`은 현재 플레이어 중심점 기준 부채꼴 판정.)
2. **접함은 겹침이 아니다:** `circleIntersectsBox()`는 `ddx * ddx + ddy * ddy < r * r` 엄밀 부등호를 사용한다.
3. **판정 수치는 스킨과 독립이다:** v2 수익 모델이 스킨 판매라 그림 크기에서 판정을 유도하지 않는다. 모든 기준 수치는 `game/assets/resources/data/player.json`에서 읽는다.
4. **이동 충돌 제거:** 플레이어는 `(0, 0)` 중앙 고정이라 아레나 벽·장애물 충돌이 없다.

---

## 3. 현행 런타임 JSON 데이터 (`game/assets/resources/data/`)

`DataManager._loadAll()`이 실제로 읽는 4개 파일과 DEV 시드 파일이다.

### 3.1 `player.json` (162 B)
```json
{
  "maxHp": 100,
  "speed": 300,
  "collisionRadius": 20,
  "pickupRadius": 50,
  "hurtboxHalfWidth": 14,
  "hurtboxHalfHeight": 35,
  "roundDurationSec": 600
}
```
- `speed`는 이동 절단 뒤 데이터 호환용으로 남아 있다.
- `collisionRadius`는 이동 충돌이 아니라 궤도 마법(`inferno`) 링 파묻힘 방지 바닥값으로 소비된다.
- `roundDurationSec: 600`(10분)은 `main.scene`의 직렬화 값 `gameDuration: 900`보다 우선한다.

### 3.2 `spells.json` (현행 5종, 1,523 B)
```json
[
  {
    "id": "fireball",
    "category": "fire",
    "tier": 1,
    "damage": 25,
    "projectileSpeed": 500,
    "projectileRadius": 8,
    "cooldown": 0.5,
    "projectileCount": 1,
    "pattern": "directional",
    "hitEffect": "explosion",
    "explosionRadius": 70
  },
  {
    "id": "ice_missile",
    "category": "ice",
    "tier": 1,
    "damage": 18,
    "projectileSpeed": 450,
    "projectileRadius": 8,
    "cooldown": 0.7,
    "projectileCount": 1,
    "pattern": "directional",
    "onHitStatus": {
      "kind": "slow",
      "chance": 0.9,
      "durationSec": 2
    }
  },
  {
    "id": "lightning_bolt",
    "category": "lightning",
    "tier": 1,
    "damage": 14,
    "projectileSpeed": 700,
    "projectileRadius": 6,
    "cooldown": 0.35,
    "projectileCount": 1,
    "pattern": "directional",
    "onHitStatus": {
      "kind": "stun",
      "chance": 0.25,
      "durationSec": 0.6
    }
  },
  {
    "id": "frost_nova",
    "category": "ice",
    "tier": 3,
    "damage": 30,
    "projectileSpeed": 0,
    "projectileRadius": 0,
    "cooldown": 2.0,
    "projectileCount": 1,
    "pattern": "nova",
    "allowsProjectileCount": false,
    "explosionRadius": 120
  },
  {
    "id": "inferno",
    "category": "fire",
    "tier": 2,
    "damage": 6,
    "projectileSpeed": 0,
    "projectileRadius": 14,
    "cooldown": 5.0,
    "projectileCount": 2,
    "pattern": "orbit",
    "allowsProjectileCount": true,
    "orbitRadius": 80,
    "orbGap": -0.1,
    "rotationSpeedDeg": 120,
    "rehitCooldownSec": 0.5,
    "lifetimeSec": 3.0
  }
]
```
> **과도기 참고:** 피벗 목표 정본(`docs/planning/mvp-combat-economy.md` §2.2)에서는 `fire_bolt`(1서클) · `fireball`(3서클) · `spark`(1서클) · `lightning_bolt`(3서클 `beam`) · `flame_ring`(2서클 `orbit`) 등 **1~4서클 16종**으로 개편 예정이다(`F186b`).

### 3.3 `spawn-table.json` (현행 3구간, 557 B)
```json
[
  {
    "fromWave": 1,
    "weights": {
      "cheonyeo": 70,
      "dalgyal": 30
    }
  },
  {
    "fromWave": 3,
    "weights": {
      "cheonyeo": 30,
      "dalgyal": 30,
      "dokkaebi": 15,
      "jangsanbeom": 15,
      "eodukshini": 10
    }
  },
  {
    "fromWave": 6,
    "weights": {
      "cheonyeo": 12,
      "dalgyal": 18,
      "dokkaebi": 22,
      "jangsanbeom": 18,
      "eodukshini": 10,
      "bulgasari": 8,
      "kumiho": 12,
      "imugi": 10,
      "mulgwisin": 6,
      "yacha": 10,
      "geuseundae": 10,
      "dueokshini": 6
    }
  }
]
```

### 3.4 `enemies.json` 대표 샘플 (전체 12종, 4,942 B)
근접 추격(`chase`), 지그재그(`zigzag`), 돌진(`lunge`), 원거리 유격(`kite`) + 공격(`projectile_single`, `projectile_fan`, `projectile_spread`, `melee_sweep`)이 모두 JSON 필드로 기술된다.
```json
{
  "id": "imugi",
  "name": "이무기",
  "maxHp": 300,
  "speed": 110,
  "contactDamagePerSec": 16,
  "collisionRadius": 38,
  "xpDrop": 48,
  "movement": "kite",
  "role": "tank",
  "tint": "#2BB5A6",
  "threatScale": 1.46,
  "moveParams": {
    "preferredRange": 340
  },
  "attack": {
    "type": "projectile_fan",
    "damage": 14,
    "cooldown": 2.0,
    "telegraphTime": 0.6,
    "range": 460,
    "projectile": {
      "count": 3,
      "spreadAngleDeg": 34,
      "speed": 320,
      "radius": 12
    }
  }
}
```
- **피벗 1구역 12종 배치 계획(`docs/planning/pivot-roadmap.md` §2.3):** `1-1` `dalgyal` → `1-2` `cheonyeo` → `1-3` `eodukshini` → `1-4` `geuseundae` → `1-5` `jangsanbeom` → `1-6` `yacha` → `1-7` `bulgasari` → `1-8` `kumiho` → `1-9` `mulgwisin` → `1-10` `dueokshini` / **Boss** `imugi` / **예비 자산(2사이클)** `dokkaebi`.
- **보스(`imugi`) 전용 드랍 5종 요약(`docs/planning/mvp-rewards-save.md` §2.2):** 가중치 합 `100`, 독립 복원 추첨 `2`회(빈손 `0%`).
  - `oak_staff`(참나무 지팡이, `staff`, `30%`, `500 SP`)
  - `mana_cloth_robe`(마력 천 로브, `armor`, `30%`, `500 SP`)
  - `yeouiju`(여의주, 유물/몬스터 고유, `15%`, `1,000 SP`)
  - `gold_crown`(금관, 유물/한국 고유, `14%`, `1,000 SP`)
  - `book_flame_pillar`(마법책: 화염 기둥, 소비형 1칸, `11%`, `1,200 SP`)

### 3.5 `debug-enhancements.json` (DEV 전용 시드)
```json
{
  "individual": {
    "fireball": {
      "damage": 0,
      "cooldown": 0,
      "projectile_count": 0,
      "range": 0
    }
  },
  "category": {
    "fire": {
      "damage": 0,
      "cooldown": 0,
      "projectile_count": 0,
      "range": 0,
      "duration": 0
    }
  },
  "global": {
    "damage": 0,
    "cooldown": 0
  }
}
```
릴리스 빌드에서는 `if (!DEV) return;` 가드로 아예 로드하지 않는다(`GrowthStatProvider.ts`).

---

## 4. `resources/i18n/` 및 기타 리소스

| 파일 | 역할 |
|---|---|
| `game/assets/resources/i18n/ko.json` | 한국어 카탈로그 (`spell.<id>.name`, `pause.*`, 결과 화면 키 등) |
| `game/assets/resources/i18n/en.json` | 영어 카탈로그 |
| `game/assets/resources/data/vfx-lab.json` | VFX 실험실 프리셋 데이터 (3,736 B) |
| `game/assets/resources/data/font-probe.json` | 폰트 판정 실험실 설정 (67 B) |
| `game/assets/resources/fonts/UiSans-500.ttf` | Noto Sans KR 기반 서브셋 폰트 (실험실용, 본편 씬 미연결) |
| `game/assets/resources/fonts/UiSans-800.ttf` | 굵은 서브셋 폰트 (실험실용, 본편 씬 미연결) |

> **경계 조건:** 데이터 JSON(`spells.json`, `items.json` 등)에는 표시 문자열을 직접 넣지 않고 언어 중립 `snake_case` ID를 둔다. 단, 현행 `enemies.json`에는 아직 구 `name` 필드(한국어)가 남아 있어 `GameManager._snapshotResult()`가 `DataManager.getEnemy(id)?.name`으로 읽는다.
