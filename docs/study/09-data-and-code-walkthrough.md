# 09. 핵심 데이터 · JSON · 설정 변신 과정과 코드 스니펫 (`09-data-and-code-walkthrough.md`)

> 문서 연결: 이전 `08-self-check.md`(자가 점검 Q&A) → 현재 문서(`09-data-and-code-walkthrough.md`: 데이터 변신 과정과 스니펫) → 다음 `10-cocos-lifecycle-and-boundaries.md`(Cocos 3.8.8 라이프사이클과 경계).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치; 미머지 참조: `feat/f186a1-save-core-defense@e1c9efb`)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 데이터 변신 지도 (JSON → 타입 → 런타임 객체 → 화면/결과)

```mermaid
flowchart LR
  P["player.json"] --> DM["DataManager._loadAll()"]
  S["spells.json"] --> DM
  E["enemies.json"] --> DM
  ST["spawn-table.json"] --> DM

  DM -->|"IPlayerBaseData"| GM["GameManager (_maxPlayerHp, _roundDurationSec)"]
  DM -->|"IPlayerBaseData.pickupRadius"| SPM["SpDropManager (_basePickupRadius)"]
  DM -->|"ISpellData"| SC["SpellCaster → buildFirePlan() → ShotSpec[]"]
  SC --> PR["Projectile.init() (explosion/status)"]
  DM -->|"ISpawnTableEntry[]"| SD["SpawnDirectorLogic (sorted _table)"]
  SD -->|"enemyId"| EC["EnemyController (IEnemyData)"]
  EC -->|"xpDrop"| SPM2["SpDropManager.spawnSpCrystal() → SpCrystalController"]
```

---

## 2. 사례 A — `spells.json`의 `fireball`이 발사체와 폭발 객체로 변하는 과정

### Step 1. 디스크 원본 JSON (`game/assets/resources/data/spells.json`)
```json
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
}
```

### Step 2. `DataManager.getSpell('fireball')` → `ISpellData`
`resources.load('data/spells', JsonAsset, ...)`로 읽힌 배열에서 `id`로 조회한다.

### Step 3. `SpellCaster.update()` → `FirePlan` (`ShotSpec[]`) 조립
```ts
// game/assets/scripts/components/spell/SpellCaster.ts (핵심 발췌)
const count = growth.effectiveProjectileCount(spell);
const plan = buildFirePlan(spell, { aimX: aim.x, aimY: aim.y, count });
const damageMult = growth.damageFactor(spell) * growth.projectilePenaltyFactor(spell);
const explosion = this._buildExplosion(spell, growth);
const status = this._buildStatusEffect(spell, growth);
for (const shot of plan) {
  this._spawnShot(shot, damageMult, spell.category, explosion, status);
}
```

### Step 4. `buildFirePlan()` → `fanDirections()` (`SpellPatternLogic.ts`)
```ts
// game/assets/scripts/logic/spell/SpellPatternLogic.ts
function directionalPlan(spell: ISpellData, ctx: FireContext): ShotSpec[] {
  const totalDeg = spell.spreadAngleDeg ?? DEFAULT_SPREAD_ANGLE_DEG;
  return fanDirections(ctx.aimX, ctx.aimY, ctx.count, totalDeg).map(([dirX, dirY]) => ({
    dirX,
    dirY,
    speed: spell.projectileSpeed,
    damage: spell.damage,
    radius: spell.projectileRadius,
  }));
}
```
변환 결과(`count = 1`, `aim = (1, 0)` 예시):
```json
[
  {
    "dirX": 1,
    "dirY": 0,
    "speed": 500,
    "damage": 25,
    "radius": 8
  }
]
```

### Step 5. `_buildExplosion()` → 시전 단위 공유 `hitSet` 생성
```ts
// game/assets/scripts/components/spell/SpellCaster.ts
private _buildExplosion(
  spell: ISpellData,
  growth: GrowthStatProvider,
): ProjectileExplosion | null {
  if (spell.hitEffect !== 'explosion' || spell.explosionRadius === undefined) return null;
  return {
    radius: spell.explosionRadius * growth.rangeFactor(spell),
    hitSet: new Set<number>(),
    onVfx: this._spawnExplosionVfx,
  };
}
```
- **핵심 불변식:** 같은 시전(volley)에서 나간 발사체들이 **같은 `hitSet` 참조**를 공유하므로, 여러 발이 동시에 터져도 같은 `spawnId` 적은 1회만 피해를 입는다.

---

## 3. 사례 B — `spawn-table.json`이 `SpawnDirectorLogic`으로 적 ID를 뽑는 과정

```ts
// game/assets/scripts/logic/enemy/SpawnDirectorLogic.ts
export class SpawnDirectorLogic {
  private readonly _table: ISpawnTableEntry[];

  constructor(table: ISpawnTableEntry[]) {
    this._table = [...table].sort((a, b) => a.fromWave - b.fromWave);
    this._validate();
  }

  selectEnemyId(wave: number, roll: number): string {
    const entry = this._entryForWave(wave);
    if (!entry) return '';
    return this._pickWeighted(entry.weights, roll);
  }
}
```
추적 예시(`wave = 1`, `roll = 0.75`):
1. `_entryForWave(1)` → `{ "fromWave": 1, "weights": { "cheonyeo": 70, "dalgyal": 30 } }` 선택.
2. `total = 70 + 30 = 100`.
3. `target = 0.75 * 100 = 75`.
4. `acc`: `cheonyeo` 누적 `70` (`75 < 70` false) → `dalgyal` 누적 `100` (`75 < 100` true) → **`'dalgyal'` 반환**.

---

## 4. 사례 C — `player.json`과 `EnemyController` 피격 피해 계산 변신

```ts
// game/assets/scripts/logic/combat/HitboxLogic.ts
export function circleIntersectsBox(
  cx: number,
  cy: number,
  r: number,
  bx: number,
  by: number,
  halfW: number,
  halfH: number,
): boolean {
  const minX = bx - halfW;
  const maxX = bx + halfW;
  const minY = by - halfH;
  const maxY = by + halfH;
  const nx = cx < minX ? minX : cx > maxX ? maxX : cx;
  const ny = cy < minY ? minY : cy > maxY ? maxY : cy;
  const ddx = cx - nx;
  const ddy = cy - ny;
  return ddx * ddx + ddy * ddy < r * r;
}
```
```ts
// game/assets/scripts/logic/player/PlayerDamageLogic.ts
export function applyDefense(rawDamage: number, totalDefense: number): number {
  if (!Number.isFinite(rawDamage) || rawDamage <= 0) return 0;
  const safeDefense = Number.isFinite(totalDefense) ? Math.max(0, totalDefense) : 0;
  return Math.max(1, rawDamage - safeDefense);
}
```
> 참고: `applyDefense`는 `main`(`1af3dc5`)에는 없고 미머지 `feat/f186a1-save-core-defense@e1c9efb`에 추가되어 있다.

추적 예시: `player.json`의 `hurtboxHalfWidth: 14`, `hurtboxHalfHeight: 35`, 적 위치 `(30, 0)`, `collisionRadius: 25`:
- 박스 범위: `x ∈ [-14, 14]`, `y ∈ [-35, 35]`.
- 최근접점: `(14, 0)`.
- 거리 제곱: `(30 - 14)^2 + 0^2 = 256 < 25^2 = 625` → **겹침(`true`)**.
- `damagePlayerContact(20)` → `20 * 0.5 = 10`을 이번 0.5초 틱의 `pendingMax`와 경쟁시킨다.

---

## 5. 사례 D — `SaveDataV1` 초기 JSON 구조 (정본 `mvp-rewards-save.md` §4.1 기준, 가짜 예시 데이터)

```json
{
  "version": 1,
  "sp": 0,
  "highestUnlockedZone": 1,
  "highestUnlockedTrackIndex": 0,
  "clearedBossIds": [],
  "unlockedSpellIds": [
    "fire_bolt"
  ],
  "spellSubLevels": {},
  "equippedSpellIds": [
    "fire_bolt"
  ],
  "bodyUpgrades": {
    "maxHpLv": 0,
    "defenseLv": 0,
    "spGainLv": 0,
    "attackLv": 0,
    "castSpeedLv": 0,
    "capacityBreakLv": 0,
    "slotBreakLv": 0
  },
  "equippedGear": {
    "staff": null,
    "shield": null,
    "helmet": null,
    "armor": null,
    "pants": null,
    "boots": null,
    "gloves": null
  },
  "equippedRelics": [
    null,
    null,
    null
  ],
  "itemInventory": [],
  "pendingBossDrops": [],
  "codex": {
    "checkpointTrackIndex": 0,
    "zoneCompressionLevels": {},
    "enemyWeightLv": {},
    "enemySpDropLv": {}
  },
  "lastCommittedRoundId": null
}
```
- **저장 키:** `monster_save_v1`
- **손상 원본 백업 키:** `monster_save_v1_corrupt_backup`
- 상세 검증 규칙과 `SaveLogic.ts` 구현 구조는 `13-save-core-deep-dive.md`에서 다룬다.
