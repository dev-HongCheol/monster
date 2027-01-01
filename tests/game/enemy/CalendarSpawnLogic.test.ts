import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { IEnemyData, IZoneTrackData } from '../../../game/assets/scripts/data/GameTypes';
import {
  buildSaveZoneTrackCatalog,
  CHECKPOINT_INTERVAL,
  COMPRESSION_WIDTHS,
  computeSpawnInterval,
  computeSpawnPoolWeights,
  createCalendarSpawnState,
  listZoneCheckpointTrackIndices,
  recordCalendarKill,
  resolveEffectivePoolWidth,
  selectCalendarEnemyId,
  shouldPauseSpawn,
} from '../../../game/assets/scripts/logic/enemy/CalendarSpawnLogic';
import {
  commitRound,
  createInitialSaveData,
  type ISaveValidationCatalog,
  parseSaveData,
  serializeSaveData,
} from '../../../game/assets/scripts/logic/shared/SaveLogic';
import { DEFAULT_ZONE_COMPRESSION_COSTS } from '../../../game/assets/scripts/logic/spell/EconomyLogic';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

/** repo 루트 기준 상대 경로의 JSON을 읽어 파싱한다. */
function readJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')) as T;
}

const ENEMIES = readJson<IEnemyData[]>('game/assets/resources/data/enemies.json');
const ENEMY_IDS = ENEMIES.map((e) => e.id);
const ZONE_TRACKS_PATH = path.join(ROOT, 'game/assets/resources/data/zone-tracks.json');

/** 실데이터 `zone-tracks.json`을 읽는다(파일 미존재 시 의도된 테스트 실패). */
function loadRealZoneTracks(): IZoneTrackData[] {
  return JSON.parse(fs.readFileSync(ZONE_TRACKS_PATH, 'utf8')) as IZoneTrackData[];
}

/** 1구역 픽스처 복사본을 생성한다(실패 케이스 변이용). */
function makeZone1Fixture(): IZoneTrackData {
  return {
    zoneId: 1,
    nameKey: 'zone.1.name',
    bossId: 'imugi',
    compressionCosts: [600, 1800, 4500],
    spawnConfig: {
      initialIntervalSec: 1.05,
      baseIntervalSec: 0.9,
      minIntervalSec: 0.25,
      elapsedDecayPerSec: 0.0012,
      trackDecayPerIndex: 0.03,
      prevBlockWeightMultiplier: 0.35,
      normalTargetMinProb: 0.25,
      bossGateTargetMinProb: 0.2,
      maxEnemies: 60,
    },
    tracks: [
      { trackIndex: 0, enemyId: 'dalgyal', unlockKills: 50, baseWeight: 10 },
      { trackIndex: 1, enemyId: 'cheonyeo', unlockKills: 50, baseWeight: 12 },
      { trackIndex: 2, enemyId: 'eodukshini', unlockKills: 50, baseWeight: 14 },
      { trackIndex: 3, enemyId: 'geuseundae', unlockKills: 50, baseWeight: 16 },
      { trackIndex: 4, enemyId: 'jangsanbeom', unlockKills: 50, baseWeight: 18 },
      { trackIndex: 5, enemyId: 'yacha', unlockKills: 50, baseWeight: 20 },
      { trackIndex: 6, enemyId: 'bulgasari', unlockKills: 50, baseWeight: 22 },
      { trackIndex: 7, enemyId: 'kumiho', unlockKills: 50, baseWeight: 24 },
      { trackIndex: 8, enemyId: 'mulgwisin', unlockKills: 50, baseWeight: 26 },
      {
        trackIndex: 9,
        enemyId: 'dueokshini',
        unlockKills: 100,
        baseWeight: 28,
        unlocksNextZoneId: 2,
      },
    ],
  };
}

/** `SaveLogic` 왕복 검증에 사용할 최소 유효 카탈로그를 조립한다. */
function makeSaveCatalog(zones: readonly IZoneTrackData[]): ISaveValidationCatalog {
  const result = buildSaveZoneTrackCatalog(zones, ENEMY_IDS);
  if (!result.ok) {
    throw new Error(`unexpected catalog failure: ${result.errorCode} ${result.message}`);
  }
  return {
    spells: {
      fire_bolt: { memorizeCost: 2, allowedSubUpgrades: ['damage', 'cooldown'] },
    },
    items: {
      imugi_scale_staff: { itemKind: 'equipment', gearSlot: 'staff' },
    },
    enemyIds: ENEMY_IDS,
    bosses: {
      imugi: {
        zoneId: 1,
        minTrackIndex: 10,
        dropRolls: 1,
        dropPoolItemIds: ['imugi_scale_staff'],
      },
    },
    zoneBossIds: result.catalog.zoneBossIds,
    checkpointTrackIndices: result.catalog.checkpointTrackIndices,
    isUnlockPairValid: result.catalog.isUnlockPairValid,
  };
}

describe('zone-tracks.json 실데이터 및 SaveLogic 교차 무결성', () => {
  it('1구역 10구간이 enemies.json과 교차 검증되고 EconomyLogic 압축 비용과 일치한다', () => {
    const zones = loadRealZoneTracks();
    expect(zones).toHaveLength(1);
    const zone1 = zones[0];
    expect(zone1.zoneId).toBe(1);
    expect(zone1.nameKey).toBe('zone.1.name');
    expect(zone1.bossId).toBe('imugi');
    expect(CHECKPOINT_INTERVAL).toBe(5);
    expect(COMPRESSION_WIDTHS).toEqual([10, 8, 7, 6]);
    expect(zone1.compressionCosts).toEqual(DEFAULT_ZONE_COMPRESSION_COSTS);
    const zone1Raw = zone1 as unknown as Record<string, unknown>;
    expect('checkpointInterval' in zone1Raw).toBe(false);
    expect('compressionWidths' in zone1Raw).toBe(false);
    expect('roundDurationSec' in zone1Raw).toBe(false);
    expect(zone1.tracks).toHaveLength(10);
    expect(zone1.tracks[0]).toMatchObject({ trackIndex: 0, enemyId: 'dalgyal', unlockKills: 50 });
    expect(zone1.tracks[9]).toMatchObject({
      trackIndex: 9,
      enemyId: 'dueokshini',
      unlockKills: 100,
      unlocksNextZoneId: 2,
    });

    const built = buildSaveZoneTrackCatalog(zones, ENEMY_IDS);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.catalog.zoneBossIds).toEqual({ '1': 'imugi' });
    expect(built.catalog.checkpointTrackIndices).toEqual([0, 5]);
    expect(listZoneCheckpointTrackIndices(zone1)).toEqual([0, 5]);
  });

  it('isUnlockPairValid가 1구역 범위와 2-1 해금 경계만 허용한다', () => {
    const built = buildSaveZoneTrackCatalog(loadRealZoneTracks(), ENEMY_IDS);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const { isUnlockPairValid } = built.catalog;

    expect(isUnlockPairValid(0, 1)).toBe(true);
    expect(isUnlockPairValid(5, 1)).toBe(true);
    expect(isUnlockPairValid(9, 1)).toBe(true);
    expect(isUnlockPairValid(10, 2)).toBe(true);

    expect(isUnlockPairValid(10, 1)).toBe(false);
    expect(isUnlockPairValid(5, 2)).toBe(false);
    expect(isUnlockPairValid(11, 2)).toBe(false);
    expect(isUnlockPairValid(-1, 1)).toBe(false);
    expect(isUnlockPairValid(0, 0)).toBe(false);
    expect(isUnlockPairValid(1.5, 1)).toBe(false);
    expect(isUnlockPairValid(Number.NaN, 1)).toBe(false);
  });

  it('SaveLogic 파싱·1-5 돌파·1-10 돌파 라운드 커밋 왕복과 호환된다', () => {
    const zones = loadRealZoneTracks();
    const catalog = makeSaveCatalog(zones);
    const initial = createInitialSaveData();
    const serialized = serializeSaveData(initial);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;

    const parsed = parseSaveData(serialized.raw, catalog);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const mid = commitRound(
      parsed.save,
      {
        roundId: 'round-1',
        endReason: 'player_death',
        earnedSp: 120,
        reachedTrackIndex: 5,
        reachedZone: 1,
      },
      catalog,
    );
    expect(mid.committed).toBe(true);
    expect(mid.save.highestUnlockedTrackIndex).toBe(5);
    expect(mid.save.highestUnlockedZone).toBe(1);

    const end = commitRound(
      mid.save,
      {
        roundId: 'round-2',
        endReason: 'boss_timeout',
        earnedSp: 400,
        reachedTrackIndex: 10,
        reachedZone: 2,
      },
      catalog,
    );
    expect(end.committed).toBe(true);
    expect(end.save.highestUnlockedTrackIndex).toBe(10);
    expect(end.save.highestUnlockedZone).toBe(2);
  });
});

describe('CalendarSpawnLogic — 압축 폭·슬라이딩 풀·감쇠·최소 확률 보장', () => {
  it('도감 압축 Lv.0~3에 따라 유효 풀 폭이 10 → 8 → 7 → 6으로 줄어들고 범위를 클램프한다', () => {
    const zone1 = makeZone1Fixture();
    expect(resolveEffectivePoolWidth(0)).toBe(10);
    expect(resolveEffectivePoolWidth(1)).toBe(8);
    expect(resolveEffectivePoolWidth(2)).toBe(7);
    expect(resolveEffectivePoolWidth(3)).toBe(6);
    expect(resolveEffectivePoolWidth(-2)).toBe(10);
    expect(resolveEffectivePoolWidth(99)).toBe(6);
    expect(resolveEffectivePoolWidth(Number.NaN)).toBe(10);

    const s = { checkpointTrackIndex: 0, currentTrackIndex: 9 };
    expect(computeSpawnPoolWeights(zone1, s, 0).map((e) => e.trackIndex)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(computeSpawnPoolWeights(zone1, s, 1).map((e) => e.trackIndex)).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(computeSpawnPoolWeights(zone1, s, 2).map((e) => e.trackIndex)).toEqual([
      3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(computeSpawnPoolWeights(zone1, s, 3).map((e) => e.trackIndex)).toEqual([
      4, 5, 6, 7, 8, 9,
    ]);
  });

  it('1-6 체크포인트 출격 시 이전 블록(0..4)에만 0.35 가중치 감쇠가 적용된다', () => {
    const zone1 = makeZone1Fixture();
    const fromStart = computeSpawnPoolWeights(
      zone1,
      { checkpointTrackIndex: 0, currentTrackIndex: 5 },
      0,
    );
    const fromCheckpoint = computeSpawnPoolWeights(
      zone1,
      { checkpointTrackIndex: 5, currentTrackIndex: 5 },
      0,
    );

    expect(fromStart[0].rawWeight).toBeCloseTo(10, 6);
    expect(fromStart[4].rawWeight).toBeCloseTo(18, 6);
    expect(fromStart[5].rawWeight).toBeCloseTo(20, 6);

    expect(fromCheckpoint[0].rawWeight).toBeCloseTo(3.5, 6);
    expect(fromCheckpoint[4].rawWeight).toBeCloseTo(6.3, 6);
    expect(fromCheckpoint[5].rawWeight).toBeCloseTo(20, 6);
  });

  it('목표 요괴 보정 전 확률이 최소치 미만이면 25%(일반)·20%(1-10)로 보장하고 나머지 상대 비율을 보존한다', () => {
    const zone1 = makeZone1Fixture();
    const gate8 = computeSpawnPoolWeights(
      zone1,
      { checkpointTrackIndex: 0, currentTrackIndex: 7 },
      0,
    );
    const target8 = gate8[gate8.length - 1];
    expect(target8.enemyId).toBe('kumiho');
    expect(target8.probability).toBeCloseTo(0.25, 6);
    const sum8 = gate8.reduce((acc, e) => acc + e.probability, 0);
    expect(sum8).toBeCloseTo(1, 6);
    // 나머지 상대 비율(12 / 10 = 1.2) 보존 확인
    expect(gate8[1].probability / gate8[0].probability).toBeCloseTo(12 / 10, 6);

    const gate10 = computeSpawnPoolWeights(
      zone1,
      { checkpointTrackIndex: 0, currentTrackIndex: 9 },
      0,
    );
    const target10 = gate10[gate10.length - 1];
    expect(target10.enemyId).toBe('dueokshini');
    expect(target10.probability).toBeCloseTo(0.2, 6);
    const sum10 = gate10.reduce((acc, e) => acc + e.probability, 0);
    expect(sum10).toBeCloseTo(1, 6);
    expect(gate10[1].probability / gate10[0].probability).toBeCloseTo(12 / 10, 6);
  });

  it('목표 요괴 보정 전 확률이 이미 최소치 이상이거나 도감 가중치 배율이 높으면 보정 전 비율을 유지한다', () => {
    const zone1 = makeZone1Fixture();
    // 1-2 구간: dalgyal(10), cheonyeo(12) → 자연 12/22 ≈ 54.5% > 25%
    const gate2 = computeSpawnPoolWeights(
      zone1,
      { checkpointTrackIndex: 0, currentTrackIndex: 1 },
      0,
    );
    expect(gate2[1].probability).toBeCloseTo(12 / 22, 6);

    // 1-10 구간에서 두억시니 가중치 ×3.5 → 98 / (162 + 98) ≈ 37.69% > 20%
    const boosted = computeSpawnPoolWeights(
      zone1,
      { checkpointTrackIndex: 0, currentTrackIndex: 9 },
      0,
      { dueokshini: 3.5, dalgyal: Number.NaN },
    );
    expect(boosted[0].rawWeight).toBeCloseTo(10, 6);
    expect(boosted[9].rawWeight).toBeCloseTo(98, 6);
    expect(boosted[9].probability).toBeCloseTo(98 / 260, 6);
  });

  it('selectCalendarEnemyId가 경계 roll과 비유한 값에서 결정적으로 적 ID를 반환한다', () => {
    const entries = [
      { trackIndex: 0, enemyId: 'dalgyal', rawWeight: 10, probability: 0.25 },
      { trackIndex: 1, enemyId: 'cheonyeo', rawWeight: 20, probability: 0.5 },
      { trackIndex: 2, enemyId: 'eodukshini', rawWeight: 10, probability: 0.25 },
    ];
    expect(selectCalendarEnemyId([], 0.5)).toBe('');
    expect(selectCalendarEnemyId(entries, -0.1)).toBe('dalgyal');
    expect(selectCalendarEnemyId(entries, Number.NaN)).toBe('dalgyal');
    expect(selectCalendarEnemyId(entries, 0)).toBe('dalgyal');
    expect(selectCalendarEnemyId(entries, 0.249999)).toBe('dalgyal');
    expect(selectCalendarEnemyId(entries, 0.25)).toBe('cheonyeo');
    expect(selectCalendarEnemyId(entries, 0.749999)).toBe('cheonyeo');
    expect(selectCalendarEnemyId(entries, 0.75)).toBe('eodukshini');
    expect(selectCalendarEnemyId(entries, 0.999999)).toBe('eodukshini');
    expect(selectCalendarEnemyId(entries, 1)).toBe('eodukshini');
  });
});

describe('CalendarSpawnLogic — 스폰 간격·동시 상한·처치 관문 전이', () => {
  it('스폰 간격이 1-1은 1.05s 고정, 이후는 공식과 0.25s 하한 클램프를 따른다', () => {
    const zone1 = makeZone1Fixture();
    expect(computeSpawnInterval(zone1, 0, 0)).toBeCloseTo(1.05, 6);
    expect(computeSpawnInterval(zone1, 0, 300)).toBeCloseTo(1.05, 6);
    expect(computeSpawnInterval(zone1, 1, 0)).toBeCloseTo(0.87, 6);
    expect(computeSpawnInterval(zone1, 5, 0)).toBeCloseTo(0.75, 6);
    expect(computeSpawnInterval(zone1, 5, 100)).toBeCloseTo(0.63, 6);
    expect(computeSpawnInterval(zone1, 9, 1000)).toBeCloseTo(0.25, 6);
  });

  it('shouldPauseSpawn이 상한 미만은 false, 이상 및 비유한 값은 true를 반환한다', () => {
    const zone1 = makeZone1Fixture();
    expect(shouldPauseSpawn(59, zone1)).toBe(false);
    expect(shouldPauseSpawn(60, zone1)).toBe(true);
    expect(shouldPauseSpawn(61, zone1)).toBe(true);
    expect(shouldPauseSpawn(Number.NaN, zone1)).toBe(true);
    expect(shouldPauseSpawn(Number.POSITIVE_INFINITY, zone1)).toBe(true);
  });

  it('체크포인트 초기화·비목표 처치 무시·1-5 해금·1-10 보스 조우 및 이후 중복 차단', () => {
    const zone1 = makeZone1Fixture();
    expect(createCalendarSpawnState(zone1, 3).checkpointTrackIndex).toBe(0);

    let state = createCalendarSpawnState(zone1, 0);
    // 비목표 요괴 처치 무시
    const wrong = recordCalendarKill(state, zone1, 'cheonyeo', 10);
    expect(wrong.advanced).toBe(false);
    expect(wrong.state).toEqual(state);

    // 1-1 ~ 1-4 통과
    for (let i = 0; i < 4; i++) {
      const target = zone1.tracks[i].enemyId;
      const step = recordCalendarKill(state, zone1, target, 50);
      expect(step.advanced).toBe(true);
      expect(step.unlockedCheckpointTrackIndex).toBeNull();
      expect(step.bossTriggeredNow).toBe(false);
      state = step.state;
    }
    expect(state.currentTrackIndex).toBe(4);

    // 1-5 돌파 → 1-6(trackIndex 5) 체크포인트 해금
    const cp = recordCalendarKill(state, zone1, 'jangsanbeom', 50);
    expect(cp.advanced).toBe(true);
    expect(cp.unlockedCheckpointTrackIndex).toBe(5);
    expect(cp.state.currentTrackIndex).toBe(5);
    expect(cp.state.reachedTrackIndex).toBe(5);
    state = cp.state;

    // 1-6 ~ 1-9 통과
    for (let i = 5; i < 9; i++) {
      const target = zone1.tracks[i].enemyId;
      const step = recordCalendarKill(state, zone1, target, 50);
      expect(step.advanced).toBe(true);
      state = step.state;
    }
    expect(state.currentTrackIndex).toBe(9);

    // 1-10 99킬: 아직 미돌파
    const near = recordCalendarKill(state, zone1, 'dueokshini', 99);
    expect(near.advanced).toBe(false);
    expect(near.bossTriggeredNow).toBe(false);
    expect(near.state.currentTrackKills).toBe(99);

    // 1-10 100킬 돌파 → 보스 발동 및 reachedTrackIndex=10, reachedZone=2
    const boss = recordCalendarKill(near.state, zone1, 'dueokshini', 1);
    expect(boss.advanced).toBe(true);
    expect(boss.bossTriggeredNow).toBe(true);
    expect(boss.unlockedCheckpointTrackIndex).toBe(10);
    expect(boss.unlockedNextZoneId).toBe(2);
    expect(boss.state.currentTrackIndex).toBe(9);
    expect(boss.state.currentTrackKills).toBe(100);
    expect(boss.state.reachedTrackIndex).toBe(10);
    expect(boss.state.reachedZone).toBe(2);
    expect(boss.state.bossTriggered).toBe(true);

    // 보스 발동 후 추가 처치 완전 차단
    const afterBoss = recordCalendarKill(boss.state, zone1, 'dueokshini', 100);
    expect(afterBoss.advanced).toBe(false);
    expect(afterBoss.bossTriggeredNow).toBe(false);
    expect(afterBoss.state).toEqual(boss.state);
  });
});

describe('buildSaveZoneTrackCatalog — 엄격 검증 실패 케이스', () => {
  it('빈 배열·zoneId 1 누락·중복 zoneId/bossId를 거부한다', () => {
    expect(buildSaveZoneTrackCatalog([]).ok).toBe(false);

    const z2 = { ...makeZone1Fixture(), zoneId: 2, bossId: 'other_boss' };
    expect(buildSaveZoneTrackCatalog([z2]).ok).toBe(false);

    const z1a = makeZone1Fixture();
    const z1b = { ...makeZone1Fixture(), bossId: 'other_boss' };
    expect(buildSaveZoneTrackCatalog([z1a, z1b]).ok).toBe(false);

    const z2DupBoss = {
      ...makeZone1Fixture(),
      zoneId: 2,
      bossId: 'imugi',
      tracks: makeZone1Fixture().tracks.map((t, idx) => ({
        ...t,
        trackIndex: 10 + idx,
        unlocksNextZoneId: idx === 9 ? 3 : undefined,
      })),
    };
    expect(buildSaveZoneTrackCatalog([z1a, z2DupBoss]).ok).toBe(false);
  });

  it('금지 키·비연속 trackIndex·미존재 enemyId·압축/스폰 설정 불량을 거부한다', () => {
    const protoKey = makeZone1Fixture();
    protoKey.bossId = '__proto__';
    expect(buildSaveZoneTrackCatalog([protoKey]).ok).toBe(false);

    const gap = makeZone1Fixture();
    gap.tracks = gap.tracks.map((t, idx) => (idx === 5 ? { ...t, trackIndex: 6 } : t));
    expect(buildSaveZoneTrackCatalog([gap]).ok).toBe(false);

    const unknownEnemy = makeZone1Fixture();
    unknownEnemy.tracks = unknownEnemy.tracks.map((t, idx) =>
      idx === 0 ? { ...t, enemyId: 'missing_enemy' } : t,
    );
    expect(buildSaveZoneTrackCatalog([unknownEnemy], ENEMY_IDS).ok).toBe(false);

    const shortCosts = makeZone1Fixture();
    shortCosts.compressionCosts = [600, 1800];
    expect(buildSaveZoneTrackCatalog([shortCosts]).ok).toBe(false);

    const negCost = makeZone1Fixture();
    negCost.compressionCosts = [600, -1, 4500];
    expect(buildSaveZoneTrackCatalog([negCost]).ok).toBe(false);

    const badInterval = makeZone1Fixture();
    badInterval.spawnConfig = {
      ...badInterval.spawnConfig,
      minIntervalSec: 0.95,
      baseIntervalSec: 0.9,
    };
    expect(buildSaveZoneTrackCatalog([badInterval]).ok).toBe(false);

    const badProb = makeZone1Fixture();
    badProb.spawnConfig = { ...badProb.spawnConfig, normalTargetMinProb: 1.2 };
    expect(buildSaveZoneTrackCatalog([badProb]).ok).toBe(false);
  });

  it('중간 트랙 unlocksNextZoneId와 다중 구역 경계 불일치를 거부한다', () => {
    const midUnlock = makeZone1Fixture();
    midUnlock.tracks = midUnlock.tracks.map((t, idx) =>
      idx === 4 ? { ...t, unlocksNextZoneId: 2 } : t,
    );
    expect(buildSaveZoneTrackCatalog([midUnlock]).ok).toBe(false);

    const z1 = makeZone1Fixture();
    const z2 = {
      ...makeZone1Fixture(),
      zoneId: 2,
      bossId: 'zone2_boss',
      tracks: makeZone1Fixture().tracks.map((t, idx) => ({
        ...t,
        trackIndex: 10 + idx,
        unlocksNextZoneId: idx === 9 ? 3 : undefined,
      })),
    };
    const validMulti = buildSaveZoneTrackCatalog([z1, z2], ENEMY_IDS);
    expect(validMulti.ok).toBe(true);
    if (validMulti.ok) {
      expect(validMulti.catalog.isUnlockPairValid(10, 2)).toBe(true);
      expect(validMulti.catalog.isUnlockPairValid(19, 2)).toBe(true);
      expect(validMulti.catalog.isUnlockPairValid(20, 3)).toBe(true);
      expect(validMulti.catalog.isUnlockPairValid(20, 2)).toBe(false);
    }

    const z1BadLink = makeZone1Fixture();
    z1BadLink.tracks = z1BadLink.tracks.map((t, idx) =>
      idx === 9 ? { ...t, unlocksNextZoneId: 3 } : t,
    );
    expect(buildSaveZoneTrackCatalog([z1BadLink, z2], ENEMY_IDS).ok).toBe(false);

    const z1MissingLink = makeZone1Fixture();
    z1MissingLink.tracks = z1MissingLink.tracks.map((t, idx) =>
      idx === 9 ? { ...t, unlocksNextZoneId: undefined } : t,
    );
    expect(buildSaveZoneTrackCatalog([z1MissingLink, z2], ENEMY_IDS).ok).toBe(false);
  });

  it('마지막 구역 unlocksNextZoneId 생략 시 recordCalendarKill과 isUnlockPairValid가 일치한다', () => {
    const z1NoNext = makeZone1Fixture();
    z1NoNext.tracks = z1NoNext.tracks.map((t, idx) =>
      idx === 9 ? { ...t, unlocksNextZoneId: undefined } : t,
    );
    const built = buildSaveZoneTrackCatalog([z1NoNext], ENEMY_IDS);
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    let state = createCalendarSpawnState(z1NoNext, 0);
    for (let i = 0; i < 9; i++) {
      state = recordCalendarKill(state, z1NoNext, z1NoNext.tracks[i].enemyId, 50).state;
    }
    const boss = recordCalendarKill(state, z1NoNext, 'dueokshini', 100);
    expect(boss.bossTriggeredNow).toBe(true);
    expect(boss.state.reachedTrackIndex).toBe(10);
    expect(boss.state.reachedZone).toBe(1);
    expect(
      built.catalog.isUnlockPairValid(boss.state.reachedTrackIndex, boss.state.reachedZone),
    ).toBe(true);
    expect(built.catalog.isUnlockPairValid(10, 2)).toBe(false);
  });
});
