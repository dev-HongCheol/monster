/** 게임 전체 상태 */
export enum GameState {
  Playing,
  GameOver,
  Victory,
  /** ESC로 연 수동 일시정지 상태 */
  Paused,
}

/** 플레이어 기본 수치 (player.json) */
export interface IPlayerBaseData {
  maxHp: number;
  /** 캐릭터 기준 반지름(px) — 궤도 마법 링 파묻힘 방지 바닥값(`SpellCaster`)으로 소비 */
  collisionRadius: number;
  /** SP 결정 자동 흡수 반경 (units) */
  pickupRadius: number;
  /** 피해 원 반지름 (px) — 적 접촉 피해·적 발사체·접촉 추격 외곽 정지가 공유하는 오프셋 원(docs/development/spec/game-combat.md §1·§3). */
  hurtboxRadius: number;
  /** 피해 원 중심 Y 오프셋 (px) — Cocos 2D 좌표계(+Y 위쪽) 기준이라 음수가 발밑 방향이다(docs/development/spec/game-combat.md §1·§3). */
  hurtboxOffsetY: number;
  /** 일반 라운드 제한 시간 (sec). main.scene 직렬화 gameDuration보다 우선 적용된다. */
  roundDurationSec: number;
}

/** 마법 분류 (기획 § 1) — JSON 문자열과 일치 */
export enum SpellCategory {
  Fire = 'fire',
  Ice = 'ice',
  Lightning = 'lightning',
  Support = 'support',
}

/**
 * 마법 발사 패턴 (magic-system-mage.md § 3) — JSON 문자열과 일치.
 *
 * 이번 슬라이스는 `Directional` 하나(발사체 패턴 계열). 유효 발사체 수가 1이면 직선,
 * N이면 부채꼴로 발사한다. AOE/호밍/메테오/체인/무작위 폭풍은 후속 슬라이스에서 case 추가.
 */
export enum SpellPattern {
  /** aim 방향 발사체 — 유효 count만큼 부채꼴 발사(count=1이면 직선) */
  Directional = 'directional',
  /** 자기중심 즉발 버스트 — 시전 시 플레이어 위치 반경에 1회 피해(발사체 없음). 기획 §9.2 Self-AoE/Nova */
  Nova = 'nova',
  /**
   * 궤도 — 시전 시 플레이어 주위 링 위에 오브 N개가 360/N 균등 배치로 회전, 활성 수명 동안 접촉 타격
   * (발사체 없음). 기획 §9.2 Orbit. 실제 발동은 SpellCaster._castOrbit(컴포넌트).
   */
  Orbit = 'orbit',
  /** 관통 투사체 — 직선 비행하며 지정 횟수만큼 적을 관통한다. */
  Pierce = 'pierce',
  /** 저속 이동 방전 구체 — 경로 주변 적에게 주기 틱 피해를 준다. */
  MovingOrb = 'moving_orb',
  /** 즉발 직선 관통 광선 — 화면 끝까지 한 시전에 적당 1회 타격한다. */
  Beam = 'beam',
  /** 지정 낙하 폭발 + 바닥 장판 — 예고 후 폭발하고 지속 장판을 남긴다. */
  TargetedDrop = 'targeted_drop',
  /** 지정 폭풍 장판 — 밀집 위치에 지속 장판과 상태이상을 남긴다. */
  StormZone = 'storm_zone',
  /** 다중 연쇄 번개 — 적 사이를 전이하며 한 시전에 적당 1회 타격한다. */
  Chain = 'chain',
  /** 보조 패시브 — 직접 발사체를 생성하지 않고 시전·방어·피해·쿨다운을 보조한다. */
  SupportPassive = 'support_passive',
}

/**
 * 명중 시 거는 상태이상(CC) 설정 (기획 §9.4·§11). `Projectile`이 단일 명중 시 확률을 굴려
 * 적의 컨트롤 슬롯에 건다. `kind`는 CC 종류로 `StatusEffectLogic.ControlStrength`에 대응한다
 * (이번 슬라이스는 `'stun'`만 배선 — `'slow'`·`'freeze'`는 후속 슬라이스).
 */
export interface ISpellStatusEffect {
  /** CC 종류 — 정지/슬로우/빙결 */
  kind: 'stun' | 'slow' | 'freeze';
  /** 발동 확률 (0~1) */
  chance: number;
  /** 기본 지속시간 (sec) — 지속(Duration) 강화가 곱하는 대상(§10.3 A3) */
  durationSec: number;
}

/**
 * 이동 알고리즘별 파라미터 (적 시스템 §11 moveParams). 전 필드 선택적 — 지그재그 적은 lunge
 * 필드가 없고 돌진 적은 zigzag 필드가 없다. 유격(S2)의 `preferredRange`도 같은 블록에 들어온다.
 * 분모·정규화에 쓰이는 값(`zigzagPeriod` 등)은 0을 쓰지 않는다(0이면 런타임 NaN — MovementLogic 가드 참조).
 */
export interface IEnemyMoveParams {
  /** 지그재그 좌우 흔들림 세기 (전진 대비 수직 가중) */
  zigzagAmplitude?: number;
  /** 지그재그 1주기 시간(sec) — 0/음수 금지 */
  zigzagPeriod?: number;
  /** 돌진 발동 거리(px) */
  lungeRange?: number;
  /** 돌진 전 윈드업(텔레그래프) 시간(sec) */
  lungeWindup?: number;
  /** 돌진 중 속도(px/sec, 등속) */
  lungeSpeed?: number;
  /** 돌진 지속 시간(sec) */
  lungeDuration?: number;
  /** 돌진 후 재돌진 금지 쿨다운(sec) */
  lungeCooldown?: number;
  /** 유격(kite) 선호 사거리(px). 0이면 추격 폴백(항상 접근). */
  preferredRange?: number;
}

/** 적 능동 공격 블록 (적 시스템 §5·§11). 접촉만 하는 적은 생략(능동 공격 안 함). */
export interface IEnemyAttackData {
  /** 공격 타입 (적 시스템 §5). S2a는 'projectile_single'만 배선 — 미지 값은 무공격 폴백. */
  type:
    | 'contact'
    | 'lunge'
    | 'projectile_single'
    | 'projectile_fan'
    | 'projectile_spread'
    | 'melee_sweep';
  /** 발동당 1회 버스트 피해 (접촉 DoT와 별개 — §5 분리 데미지 모델) */
  damage: number;
  /** 공격 주기(sec) — 발동 간격. 0이면 하한으로 클램프. */
  cooldown: number;
  /** 텔레그래프(윈드업 점멸) 길이(sec, §6). 0이면 즉발. */
  telegraphTime: number;
  /** 발사 사거리(px) — 이 거리 안에 플레이어가 있을 때만 발사. 생략/0이면 무제한. */
  range?: number;
  /** 발사체 공격일 때만 */
  projectile?: {
    /** 발사 수(S2a는 1, 부채꼴·확산은 S2b) */
    count: number;
    /** 부채꼴 총 각도(deg, S2b) */
    spreadAngleDeg?: number;
    /** 발사체 속도(px/sec) */
    speed: number;
    /** 발사체 충돌 반경(px) */
    radius: number;
  };
  /** 근접 휘두르기 공격일 때만 (melee_sweep) */
  melee?: {
    /** 휘두르기 부채꼴 각도(deg) — 적별 차별화(두억시니 150·야차 120·그슨대 90) */
    coneAngleDeg: number;
    /** 휘두르기 사거리(px) — 이 안에 플레이어가 있어야 텔레그래프 시작·명중 판정 */
    range: number;
  };
}

/** 적 기본 수치 (enemies.json 항목) */
export interface IEnemyData {
  id: string;
  name: string;
  maxHp: number;
  /** 이동 속도 (units/sec) */
  speed: number;
  /** 접촉 시 초당 데미지 */
  contactDamagePerSec: number;
  /** 거리 기반 충돌 반경 */
  collisionRadius: number;
  /** 사망 시 드롭하는 SP 량 */
  spDrop: number;
  /** 이동 알고리즘 (적 시스템 §3). "chase"|"zigzag"|"lunge" — 미구현·미지 값은 chase 폴백 */
  movement: string;
  /** 역할·스탯 프로필 라벨 (적 시스템 §4). standard|swarmer|tank — 그룹화/도감용 */
  role: string;
  /** placeholder 색 (적 시스템 §7). hex 문자열. Sprite 컬러에 적용 */
  tint: string;
  /** 시각 크기 배율 (적 시스템 §7). node scale에 적용 */
  threatScale: number;
  /** 이동 enum별 파라미터 (적 시스템 §11). 접촉 추격 적은 생략 가능 */
  moveParams?: IEnemyMoveParams;
  /** 능동 공격 블록 (적 시스템 §5). 접촉만 하는 적은 생략 — 능동 공격 안 함. */
  attack?: IEnemyAttackData;
}

/**
 * 가중 스폰 테이블 한 구간 (spawn-table.json 항목).
 *
 * `fromWave` 오름차순 구간 목록으로, 현재 웨이브 이하인 마지막 구간의 `weights`로
 * 적 종류를 가중 추출한다. (적 시스템 디자인 §8.1 — 후반 웨이브일수록 강한 적 가중치 ↑)
 */
export interface ISpawnTableEntry {
  /** 이 구간이 적용되기 시작하는 웨이브 번호 (이상) */
  fromWave: number;
  /** enemyId → 가중치. 합이 100일 필요 없음(상대 비율). */
  weights: Record<string, number>;
}

/** 씬 간 결과 데이터 전달용 전역 객체 */
export const GameResult = {
  waveReached: 0,
  gameVictory: false,
  // ── 라운드 통계 스냅샷 (사망/승리 시 GameManager.goToResult()에서 채움 — 씬 파괴를 넘어 전달) ──
  /** 생존 시간(초) = 실제 적용 라운드 시간(roundDurationSec) − gameTimer */
  survivalSec: 0,
  /** 도달 레벨 */
  level: 1,
  /** 적 종류별 킬 (이름 해석 완료 — 미존재 적 제외). 스냅샷 시점 DataManager로 해석해 result 씬 비의존 */
  kills: [] as { name: string; count: number }[],
  /**
   * 보유 마법별 강화 스냅샷 — 분류·서클(라벨용) + 데미지·쿨다운의 본체(g)/잔가지(i) 레벨 + 최종 배율(factor).
   * ResultStatsLogic.ResultSpellSnapshot과 구조 동일(구조적 호환 — 순환 import 회피용 인라인 타입).
   */
  spells: [] as {
    id: string;
    category: SpellCategory;
    circle: number;
    dmg: { g: number; c: number; i: number; factor: number };
    cd: { g: number; c: number; i: number; factor: number };
  }[],
  /** 패시브 레벨(획득 횟수) + 누적 보너스 — 최대HP·이동속도·픽업범위 */
  passiveHpLevel: 0,
  passiveHpBonus: 0,
  passiveMoveLevel: 0,
  passiveMoveBonus: 0,
  passivePickupLevel: 0,
  passivePickupBonus: 0,
};

/** 장비 7부위 슬롯 (MVP 활성: staff, armor) */
export type GearSlot = 'staff' | 'shield' | 'helmet' | 'armor' | 'pants' | 'boots' | 'gloves';

/** 통합 아이템 카탈로그 및 인벤토리 개체 분류 */
export type ItemKind = 'equipment' | 'relic' | 'spell_book';

/** 유물 출처 축 — 몬스터 고유 / 구역(나라) 고유 */
export type RelicOrigin = 'monster' | 'region';

/** 장비·유물 효과 스탯 종류 */
export type ItemStatType =
  | 'damageBonus'
  | 'castSpeedBonus'
  | 'spGainBonus'
  | 'maxHpBonus'
  | 'defenseBonus';

/** 아이템 조건부 효과 필터 — MVP는 생략(전역 적용) */
export interface IItemEffectCondition {
  spellCategory?: SpellCategory;
  spellId?: string;
  enemyCombatType?: 'melee' | 'ranged' | 'boss';
}

/** 아이템 단일 효과 항목 */
export interface IItemEffect {
  stat: ItemStatType;
  value: number;
  /** 생략 시 전역 적용(MVP). 추후 마법 종류별·적 유형별 조건부 옵션으로 무파괴 확장한다. */
  condition?: IItemEffectCondition;
}

/** 통합 아이템 정적 데이터 (items.json 항목) — 언어 중립 */
export interface IItemData {
  id: string;
  nameKey: string;
  descKey: string;
  itemKind: ItemKind;
  /** equipment일 때 필수 */
  gearSlot?: GearSlot;
  /** relic일 때 출처 분류 태그 */
  relicOrigin?: RelicOrigin;
  zoneId?: number;
  /** 고정 중복 판매 SP (배율 미적용) */
  sellSp: number;
  /** spell_book일 때 필수 — 1권 소비 시 영구 해금할 마법 ID */
  unlocksSpellId?: string;
  effects?: IItemEffect[];
}

/** 세이브 내 개별 아이템 인스턴스 */
export interface ItemInstance {
  uid: string;
  itemId: string;
  itemKind: ItemKind;
}

/** 본체 5종 스탯 + 2종 한계 돌파 강화 레벨 */
export interface IBodyUpgrades {
  /** 최대 HP 레벨 (0..20) */
  maxHpLv: number;
  /** 방어력 레벨 (0..20) */
  defenseLv: number;
  /** SP 획득 레벨 (0..20) */
  spGainLv: number;
  /** 전역 공격력 레벨 (0..20) */
  attackLv: number;
  /** 시전 속도 레벨 (0..20) */
  castSpeedLv: number;
  /** 메모라이즈 용량 한계 돌파 (스키마 0..20, MVP 구매 상한 0..7) */
  capacityBreakLv: number;
  /** 메모라이즈 슬롯 한계 돌파 (0..2) */
  slotBreakLv: number;
}

/** 구역별 도감 스폰 풀 압축 단계 (0..3) */
export type CompressionLevel = 0 | 1 | 2 | 3;

/** 도감 및 출격 체크포인트 세이브 상태 */
export interface ICodexSaveState {
  /** 선택 출격 체크포인트 (실존 & <= highestUnlockedTrackIndex) */
  checkpointTrackIndex: number;
  /** 구역 ID 문자열 -> 압축 단계 (0..3, 보스 격파 후 개방) */
  zoneCompressionLevels: Record<string, CompressionLevel>;
  /** 적 ID -> 출현 가중치 레벨 (0..10) */
  enemyWeightLv: Record<string, number>;
  /** 적 ID -> SP 드랍 레벨 (0..10) */
  enemySpDropLv: Record<string, number>;
}

/** 정식 영속 세이브 v1 스키마 (monster_save_v1) */
export interface SaveDataV1 {
  version: 1;
  sp: number;
  /** 초기 1, 1-10 100마리 돌파 시 보스 격파 여부와 무관하게 2 저장 */
  highestUnlockedZone: number;
  /** 초기 0(1-1), 1-5 돌파 시 5(1-6), 1-10 돌파 시 10(2-1) */
  highestUnlockedTrackIndex: number;
  clearedBossIds: string[];
  unlockedSpellIds: string[];
  /** 마법 ID -> 허용 잔가지 키 -> 레벨(0..5) */
  spellSubLevels: Record<string, Record<string, number>>;
  equippedSpellIds: string[];
  bodyUpgrades: IBodyUpgrades;
  /** MVP 활성 슬롯: staff, armor */
  equippedGear: Record<GearSlot, ItemInstance | null>;
  /** MVP 활성 슬롯: [0] */
  equippedRelics: [ItemInstance | null, ItemInstance | null, ItemInstance | null];
  /** 장비·유물·마법책 통합 인벤토리 (최대 20칸, 1개/1권당 1칸) */
  itemInventory: ItemInstance[];
  /** 보스 격파 후 미확정 보상 대기열 (수령 확정 전까지 재출격 차단) */
  pendingBossDrops: ItemInstance[];
  codex: ICodexSaveState;
  /** 재진입 중복 정산 차단용 멱등 키 */
  lastCommittedRoundId: string | null;
}

/** 라운드 종료 경로 4종 */
export type RoundEndReason = 'boss_victory' | 'timer_expired' | 'player_death' | 'boss_timeout';

/** 마법 가변 잔가지 강화 키 (Lv.0..5) */
export type SpellSubUpgradeKey =
  | 'damage'
  | 'cooldown'
  | 'range'
  | 'duration'
  | 'projectileCount'
  | 'chainCount'
  | 'procChance'
  | 'effectPower';

/** 마법 역할 태그 (툴팁·가이드 표시용) */
export type SpellRoleTag = 'melee_defense';

/** 본체 기본 스탯 강화 키 5종 (한계 돌파 2종 제외) */
export type BodyStatKey = 'maxHpLv' | 'defenseLv' | 'spGainLv' | 'attackLv' | 'castSpeedLv';

/** 보조 4종 고유 설정 판별 유니온 */
export type SpellSupportConfig =
  | {
      kind: 'double_cast';
      baseProcChance: number;
      procChancePerLv: number;
    }
  | {
      kind: 'mana_shield';
      fixedCooldownSec: number;
      maxUptimeRatio: number;
      baseDurationSec: number;
      durationPerLvSec: number;
      baseDefenseBonus: number;
      defenseBonusPerLv: number;
    }
  | {
      kind: 'arcane_mark';
      baseDamageAmp: number;
      damageAmpPerLv: number;
    }
  | {
      kind: 'sages_eye';
      baseProcChance: number;
      procChancePerLv: number;
      baseInternalCooldownSec: number;
      internalCooldownDeltaPerLvSec: number;
      baseCooldownBudgetPct: number;
      cooldownBudgetPerLvPct: number;
    };

/** 1~4서클 마법 데이터 (spells.json 항목) — 언어 중립 */
export interface ISpellData {
  id: string;
  category: SpellCategory;
  circle: number;
  memorizeCost: number;
  unlockSpCost: number;
  pattern: SpellPattern;
  subUpgrades: readonly SpellSubUpgradeKey[];
  damage: number;
  cooldown: number;
  requiredSpellBookId?: string;
  roleTags?: readonly SpellRoleTag[];
  projectileSpeed?: number;
  projectileRadius?: number;
  projectileCount?: number;
  spreadAngleDeg?: number;
  ignoreProjectilePenalty?: boolean;
  multiHitFollowupRatio?: number;
  hitEffect?: 'single' | 'explosion';
  explosionRadius?: number;
  onHitStatus?: ISpellStatusEffect;
  orbitRadius?: number;
  orbGap?: number;
  rotationSpeedDeg?: number;
  rehitCooldownSec?: number;
  lifetimeSec?: number;
  pierceCount?: number;
  maxRangePx?: number;
  tickIntervalSec?: number;
  effectRadius?: number;
  beamWidth?: number;
  telegraphSec?: number;
  zoneTickDamage?: number;
  zoneTickIntervalSec?: number;
  zoneDurationSec?: number;
  multiDropJitterPx?: number;
  chainCount?: number;
  chainRadius?: number;
  supportConfig?: SpellSupportConfig;
}

/** 활성 장비·유물의 전역 스탯 보너스 5종 합산 결과 */
export interface IItemStatBonuses {
  damageBonus: number;
  castSpeedBonus: number;
  spGainBonus: number;
  maxHpBonus: number;
  defenseBonus: number;
}

/** 라운드 시작 시 고정되는 도감 불변 스냅샷 */
export interface IRoundCodexSnapshot {
  checkpointTrackIndex: number;
  zoneCompressionLevels: Record<string, CompressionLevel>;
  enemyWeightMultipliers: Record<string, number>;
  enemySpDropLevels: Record<string, number>;
  enemySpDropMultipliers: Record<string, number>;
}

/** 보조 4종 런타임 수치 판별 유니온 */
export type ISpellSupportRuntimeStats =
  | {
      kind: 'double_cast';
      procChance: number;
    }
  | {
      kind: 'mana_shield';
      fixedCooldownSec: number;
      shieldDurationSec: number;
      shieldDefenseBonus: number;
    }
  | {
      kind: 'arcane_mark';
      damageAmpBonus: number;
    }
  | {
      kind: 'sages_eye';
      procChance: number;
      internalCooldownSec: number;
      cooldownBudgetPct: number;
    };

/** 단일 마법의 라운드 시작 고정 런타임 스탯 */
export interface ISpellRuntimeStats {
  id: string;
  category: SpellCategory;
  circle: number;
  pattern: SpellPattern;
  roleTags: readonly SpellRoleTag[];
  effDamage: number;
  effZoneTickDamage: number;
  effCooldown: number;
  projectilePenalty: number;
  rangeMultiplier: number;
  durationMultiplier: number;
  effProjectileCount: number;
  effChainCount: number;
  effExplosionRadius: number;
  effEffectRadius: number;
  effBeamWidth: number;
  effChainRadius: number;
  effLifetimeSec: number;
  effZoneDurationSec: number;
  effStatusDurationSec: number;
  support: ISpellSupportRuntimeStats | null;
}

/** 라운드 시작 시 1회 계산해 고정하는 전투·도감 통합 스냅샷 */
export interface IRoundStatSnapshot {
  effMaxHp: number;
  baseDefense: number;
  globalAttackMultiplier: number;
  globalCastSpeedMultiplier: number;
  spGainMultiplier: number;
  spGainBodyLv: number;
  equipRelicSpBonusBps: number;
  itemBonuses: IItemStatBonuses;
  codex: IRoundCodexSnapshot;
  spells: Record<string, ISpellRuntimeStats>;
}

/** 현자의 눈 쿨다운 감소 대상 후보 */
export interface ISagesEyeTarget {
  spellId: string;
  category: SpellCategory;
  remainingSec: number;
}

/** 현자의 눈 단일 마법 쿨다운 감소 결과 */
export interface ISagesEyeReduction {
  spellId: string;
  appliedPct: number;
  previousRemainingSec: number;
  newRemainingSec: number;
}

/** 현자의 눈 순차 쿨다운 감소 전체 결과 */
export interface ISagesEyeReductionResult {
  reductions: ISagesEyeReduction[];
  consumeInternalCooldown: boolean;
}

/** 마법 표식 대상 탐색 후보 */
export interface IArcaneMarkCandidate {
  id: string;
  maxHp: number;
  distanceSq: number;
  alive: boolean;
  inView?: boolean;
}

/** SaveLogic 검증용 마법 카탈로그 어댑터 반환 결과 */
export type BuildSaveSpellCatalogResult =
  | {
      ok: true;
      spells: Record<string, { memorizeCost: number; allowedSubUpgrades: readonly string[] }>;
    }
  | {
      ok: false;
      errorCode:
        | 'duplicate_spell_id'
        | 'invalid_spell_id'
        | 'invalid_memorize_cost'
        | 'invalid_sub_upgrade';
      message: string;
    };

/** 구역 트랙 단일 구간 정의 (zone-tracks.json tracks[] 항목) */
export interface IZoneTrackEntry {
  trackIndex: number;
  enemyId: string;
  unlockKills: number;
  baseWeight: number;
  /** 구역 마지막 구간에서만 사용하는 다음 구역 해금 ID */
  unlocksNextZoneId?: number;
}

/** 구역별 캘린더 스폰 공식·상한 설정 (zone-tracks.json spawnConfig) */
export interface IZoneSpawnConfig {
  /** 구역 첫 구간(1-1 등) 고정 스폰 간격 (sec) */
  initialIntervalSec: number;
  /** 2번째 구간 이후 기본 스폰 간격 (sec) */
  baseIntervalSec: number;
  /** 스폰 간격 최소 하한 (sec) */
  minIntervalSec: number;
  /** 경과 시간(sec)당 스폰 간격 감소 기울기 */
  elapsedDecayPerSec: number;
  /** 구역 내 도달 구간 인덱스당 스폰 간격 감소 기울기 */
  trackDecayPerIndex: number;
  /** 출격 체크포인트 이전 블록 요괴 가중치 배율 (0 이상) */
  prevBlockWeightMultiplier: number;
  /** 일반 구간 목표 요괴 최소 출현 확률 (0..1) */
  normalTargetMinProb: number;
  /** 구역 최종 보스 관문 목표 요괴 최소 출현 확률 (0..1) */
  bossGateTargetMinProb: number;
  /** 동시 활성 적 상한 (도달 시 스폰 일시정지) */
  maxEnemies: number;
}

/** 구역 트랙 정적 데이터 (zone-tracks.json 항목) */
export interface IZoneTrackData {
  zoneId: number;
  nameKey: string;
  bossId: string;
  /** 체크포인트 해금 간격 (예: 5구간마다 출격 체크포인트) */
  checkpointInterval: number;
  /** 도감 압축 레벨(0..MAX_COMPRESSION_LV)별 슬라이딩 스폰 풀 폭 */
  compressionWidths: readonly number[];
  /** 도감 압축 단계 강화 SP 비용 배열 (Lv.0→1, 1→2, ...) */
  compressionCosts: readonly number[];
  spawnConfig: IZoneSpawnConfig;
  tracks: readonly IZoneTrackEntry[];
}

/** 라운드 중 캘린더 스폰·진행 불변 상태 */
export interface ICalendarSpawnState {
  readonly zoneId: number;
  readonly checkpointTrackIndex: number;
  readonly currentTrackIndex: number;
  readonly currentTrackKills: number;
  readonly reachedTrackIndex: number;
  readonly reachedZone: number;
  readonly bossTriggered: boolean;
}

/** 슬라이딩 스폰 풀 단일 요괴 가중치·확률 계산 결과 */
export interface ICalendarWeightEntry {
  readonly trackIndex: number;
  readonly enemyId: string;
  readonly rawWeight: number;
  readonly probability: number;
}

/** 처치 관문 진행 결과 */
export interface ICalendarProgressResult {
  readonly state: ICalendarSpawnState;
  readonly advanced: boolean;
  readonly unlockedCheckpointTrackIndex: number | null;
  readonly unlockedNextZoneId: number | null;
  readonly bossTriggeredNow: boolean;
}

/** SaveLogic 검증 카탈로그의 구역 트랙 부분 계약 */
export interface ISaveZoneTrackCatalog {
  zoneBossIds: Record<string, string>;
  checkpointTrackIndices: number[];
  isUnlockPairValid: (trackIndex: number, zone: number) => boolean;
}

/** buildSaveZoneTrackCatalog 실패 오류 코드 */
export type ZoneTrackCatalogErrorCode =
  | 'empty_zones'
  | 'invalid_zone'
  | 'missing_zone_one'
  | 'duplicate_zone_id'
  | 'duplicate_boss_id'
  | 'invalid_compression'
  | 'invalid_spawn_config'
  | 'invalid_tracks'
  | 'unknown_enemy_id';

/** SaveLogic 검증용 구역 트랙 카탈로그 어댑터 반환 결과 */
export type BuildSaveZoneTrackCatalogResult =
  | { ok: true; catalog: ISaveZoneTrackCatalog }
  | { ok: false; errorCode: ZoneTrackCatalogErrorCode; message: string };
