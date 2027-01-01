// 캘린더 스폰 슬라이딩 풀, 압축·감쇠·최소 확률 보장, 스폰 간격, 처치 관문 전이 및
// SaveLogic 구역 트랙 검증 카탈로그 어댑터를 제공하는 순수 모듈.
// cc 엔진 의존 없이 동작하며 GrowthValidationLogic 헬퍼와 MAX_COMPRESSION_LV를 재사용한다.

import type {
  BuildSaveZoneTrackCatalogResult,
  ICalendarProgressResult,
  ICalendarSpawnState,
  ICalendarWeightEntry,
  IZoneSpawnConfig,
  IZoneTrackData,
  IZoneTrackEntry,
  ZoneTrackCatalogErrorCode,
} from '../../data/GameTypes';
import {
  clampInt,
  hasOwn,
  isSafeIntInRange,
  isValidId,
  MAX_COMPRESSION_LV,
  safeNonNegative,
} from '../spell/GrowthValidationLogic';

interface IZoneTrackRange {
  readonly zoneId: number;
  readonly startTrackIndex: number;
  readonly endTrackIndex: number;
  readonly unlocksNextZoneId?: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isProbability(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function failCatalog(
  errorCode: ZoneTrackCatalogErrorCode,
  message: string,
): BuildSaveZoneTrackCatalogResult {
  return { ok: false, errorCode, message };
}

function resolveLocalTrackIndex(zone: IZoneTrackData, trackIndex: number): number {
  if (zone.tracks.length === 0) return -1;
  for (let i = 0; i < zone.tracks.length; i++) {
    if (zone.tracks[i].trackIndex === trackIndex) return i;
  }
  return -1;
}

function clampLocalTrackIndex(zone: IZoneTrackData, trackIndex: number): number {
  const found = resolveLocalTrackIndex(zone, trackIndex);
  if (found >= 0) return found;
  const firstTrack = zone.tracks[0]?.trackIndex ?? 0;
  return clampInt(trackIndex - firstTrack, 0, Math.max(0, zone.tracks.length - 1));
}

function unchangedProgress(state: ICalendarSpawnState): ICalendarProgressResult {
  return {
    state,
    advanced: false,
    unlockedCheckpointTrackIndex: null,
    unlockedNextZoneId: null,
    bossTriggeredNow: false,
  };
}

/** 구역 내 실존하는 출격 체크포인트 트랙 인덱스를 오름차순으로 반환한다. */
export function listZoneCheckpointTrackIndices(zone: IZoneTrackData): number[] {
  const interval = zone.checkpointInterval;
  if (!Number.isSafeInteger(interval) || interval < 1 || zone.tracks.length === 0) {
    return [];
  }
  const indices: number[] = [];
  for (let i = 0; i < zone.tracks.length; i++) {
    const trackIndex = zone.tracks[i].trackIndex;
    if (Number.isSafeInteger(trackIndex) && trackIndex >= 0 && trackIndex % interval === 0) {
      if (indices.indexOf(trackIndex) === -1) indices.push(trackIndex);
    }
  }
  indices.sort((a, b) => a - b);
  return indices;
}

/** 도감 압축 레벨(0..MAX_COMPRESSION_LV)에 대응하는 유효 스폰 풀 폭(최소 1)을 반환한다. */
export function resolveEffectivePoolWidth(zone: IZoneTrackData, compressionLevel: number): number {
  const widths = zone.compressionWidths;
  if (widths.length === 0) return 1;
  const lv = clampInt(compressionLevel, 0, MAX_COMPRESSION_LV);
  const raw = lv < widths.length ? widths[lv] : widths[widths.length - 1];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.max(1, Math.floor(raw));
}

/**
 * 구역과 요청된 체크포인트로 라운드 초기 캘린더 스폰 상태를 생성한다.
 * 유효하지 않은 체크포인트는 구역 첫 트랙 인덱스로 안전하게 되돌린다.
 */
export function createCalendarSpawnState(
  zone: IZoneTrackData,
  checkpointTrackIndex: number,
): ICalendarSpawnState {
  const checkpoints = listZoneCheckpointTrackIndices(zone);
  const fallback = zone.tracks[0]?.trackIndex ?? 0;
  const resolved = checkpoints.indexOf(checkpointTrackIndex) >= 0 ? checkpointTrackIndex : fallback;
  return {
    zoneId: zone.zoneId,
    checkpointTrackIndex: resolved,
    currentTrackIndex: resolved,
    currentTrackKills: 0,
    reachedTrackIndex: resolved,
    reachedZone: zone.zoneId,
    bossTriggered: false,
  };
}

/**
 * 목표 요괴 처치를 반영해 다음 구간·체크포인트·보스 조우 전이 결과를 반환한다.
 * 보스 조우 발동 이후 추가 처치, 비목표 요괴 처치, 잘못된 처치 수는 무변화로 무시한다.
 */
export function recordCalendarKill(
  state: ICalendarSpawnState,
  zone: IZoneTrackData,
  killedEnemyId: string,
  killCount = 1,
): ICalendarProgressResult {
  // 보스전 중 카운터 누적과 중복 보스 소환을 원천 차단한다.
  if (state.bossTriggered) return unchangedProgress(state);
  if (!Number.isSafeInteger(killCount) || killCount < 1) return unchangedProgress(state);

  const localCur = resolveLocalTrackIndex(zone, state.currentTrackIndex);
  if (localCur < 0) return unchangedProgress(state);
  const track = zone.tracks[localCur];
  if (killedEnemyId !== track.enemyId) return unchangedProgress(state);

  const nextKills = state.currentTrackKills + killCount;
  if (!Number.isSafeInteger(nextKills) || nextKills < 0) return unchangedProgress(state);

  if (nextKills < track.unlockKills) {
    return {
      state: { ...state, currentTrackKills: nextKills },
      advanced: false,
      unlockedCheckpointTrackIndex: null,
      unlockedNextZoneId: null,
      bossTriggeredNow: false,
    };
  }

  const interval = zone.checkpointInterval;
  const isLastTrack = localCur === zone.tracks.length - 1;

  if (!isLastTrack) {
    const nextTrack = zone.tracks[localCur + 1];
    const unlockedCheckpoint =
      Number.isSafeInteger(interval) && interval > 0 && nextTrack.trackIndex % interval === 0
        ? nextTrack.trackIndex
        : null;
    return {
      state: {
        ...state,
        currentTrackIndex: nextTrack.trackIndex,
        currentTrackKills: 0,
        reachedTrackIndex: Math.max(state.reachedTrackIndex, nextTrack.trackIndex),
      },
      advanced: true,
      unlockedCheckpointTrackIndex: unlockedCheckpoint,
      unlockedNextZoneId: null,
      bossTriggeredNow: false,
    };
  }

  // 최종 구간 돌파 시 스폰 풀 인덱스 범위를 지키기 위해 currentTrackIndex는 마지막 유효 트랙에 고정한다.
  const nextTrackIndex = track.trackIndex + 1;
  const nextZoneId = track.unlocksNextZoneId ?? state.reachedZone;
  const unlockedCheckpoint =
    Number.isSafeInteger(interval) && interval > 0 && nextTrackIndex % interval === 0
      ? nextTrackIndex
      : null;

  return {
    state: {
      ...state,
      currentTrackKills: track.unlockKills,
      reachedTrackIndex: Math.max(state.reachedTrackIndex, nextTrackIndex),
      reachedZone: Math.max(state.reachedZone, nextZoneId),
      bossTriggered: true,
    },
    advanced: true,
    unlockedCheckpointTrackIndex: unlockedCheckpoint,
    unlockedNextZoneId: track.unlocksNextZoneId ?? null,
    bossTriggeredNow: true,
  };
}

/**
 * 슬라이딩 스폰 풀의 각 요괴 원시 가중치와 최소 확률 보장 후 최종 확률을 계산한다.
 * 출격 체크포인트 이전 블록에는 `prevBlockWeightMultiplier`를 곱해 초반 요괴 고착을 완화한다.
 */
export function computeSpawnPoolWeights(
  zone: IZoneTrackData,
  state: Pick<ICalendarSpawnState, 'checkpointTrackIndex' | 'currentTrackIndex'>,
  compressionLevel: number,
  enemyWeightMultipliers?: Readonly<Record<string, number>>,
): ICalendarWeightEntry[] {
  if (zone.tracks.length === 0) return [];

  const localCur = clampLocalTrackIndex(zone, state.currentTrackIndex);
  const checkpointLocalIdx = clampLocalTrackIndex(zone, state.checkpointTrackIndex);
  const width = resolveEffectivePoolWidth(zone, compressionLevel);
  const windowStart = Math.max(0, localCur - width + 1);
  const prevMult = safeNonNegative(zone.spawnConfig.prevBlockWeightMultiplier);

  const items: { trackIndex: number; enemyId: string; rawWeight: number }[] = [];
  let totalRaw = 0;

  for (let j = windowStart; j <= localCur; j++) {
    const track = zone.tracks[j];
    const base = safeNonNegative(track.baseWeight);
    let codexMult = 1;
    if (
      enemyWeightMultipliers &&
      isValidId(track.enemyId) &&
      hasOwn(enemyWeightMultipliers, track.enemyId)
    ) {
      const candidate = enemyWeightMultipliers[track.enemyId];
      if (isPositiveFinite(candidate)) codexMult = candidate;
    }
    const blockMult = j < checkpointLocalIdx ? prevMult : 1;
    const rawWeight = base * codexMult * blockMult;
    totalRaw += rawWeight;
    items.push({ trackIndex: track.trackIndex, enemyId: track.enemyId, rawWeight });
  }

  const lastIdx = items.length - 1;
  const isBossGate = localCur === zone.tracks.length - 1;
  const rawMinProb = isBossGate
    ? zone.spawnConfig.bossGateTargetMinProb
    : zone.spawnConfig.normalTargetMinProb;
  const minProb = Number.isFinite(rawMinProb) ? Math.min(Math.max(0, rawMinProb), 1) : 0;

  const targetRaw = items[lastIdx].rawWeight;
  const otherTotal = totalRaw - targetRaw;

  if (items.length === 1 || otherTotal <= 0) {
    return items.map((item, idx) => ({
      trackIndex: item.trackIndex,
      enemyId: item.enemyId,
      rawWeight: item.rawWeight,
      probability: idx === lastIdx ? 1 : 0,
    }));
  }

  const naturalTargetProb = targetRaw / totalRaw;
  if (naturalTargetProb >= minProb) {
    return items.map((item) => ({
      trackIndex: item.trackIndex,
      enemyId: item.enemyId,
      rawWeight: item.rawWeight,
      probability: item.rawWeight / totalRaw,
    }));
  }

  // 목표 요괴 최소 확률을 확보하고 나머지 요괴는 원시 가중치 비율을 보존해 잔여 확률을 나눈다.
  const remainingProb = 1 - minProb;
  return items.map((item, idx) => ({
    trackIndex: item.trackIndex,
    enemyId: item.enemyId,
    rawWeight: item.rawWeight,
    probability: idx === lastIdx ? minProb : (remainingProb * item.rawWeight) / otherTotal,
  }));
}

/**
 * 확률 분포에서 `[0, 1]` 범위의 결정적 난수 `roll`로 스폰할 적 ID를 선택한다.
 * 부동소수점 반올림 경계에서도 빈 문자열을 반환하지 않도록 마지막 양수 확률 항목으로 수렴시킨다.
 */
export function selectCalendarEnemyId(
  entries: readonly ICalendarWeightEntry[],
  roll: number,
): string {
  if (entries.length === 0) return '';
  const safeRoll = Number.isFinite(roll) ? Math.min(Math.max(0, roll), 1) : 0;

  let lastPositiveId = entries[entries.length - 1].enemyId;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].probability > 0) {
      lastPositiveId = entries[i].enemyId;
      break;
    }
  }
  if (safeRoll >= 1) return lastPositiveId;

  let acc = 0;
  for (let i = 0; i < entries.length; i++) {
    acc += entries[i].probability;
    if (safeRoll < acc) return entries[i].enemyId;
  }
  return lastPositiveId;
}

/**
 * 현재 구역 내 도달 구간과 경과 시간에 따른 스폰 간격(sec)을 계산한다.
 * 구역 첫 구간은 `initialIntervalSec`로 고정해 초반 급사를 막는다.
 */
export function computeSpawnInterval(
  zone: IZoneTrackData,
  currentTrackIndex: number,
  elapsedSec: number,
): number {
  const cfg = zone.spawnConfig;
  const minInterval = safeNonNegative(cfg.minIntervalSec);
  if (zone.tracks.length === 0) return minInterval;

  const localCur = clampLocalTrackIndex(zone, currentTrackIndex);
  if (localCur === 0) {
    return Math.max(minInterval, safeNonNegative(cfg.initialIntervalSec));
  }

  const safeElapsed = safeNonNegative(elapsedSec);
  const raw =
    safeNonNegative(cfg.baseIntervalSec) -
    safeElapsed * safeNonNegative(cfg.elapsedDecayPerSec) -
    localCur * safeNonNegative(cfg.trackDecayPerIndex);
  return Math.max(minInterval, raw);
}

/** 동시 활성 적 수가 상한 이상이거나 비유한 입력일 때 스폰 일시정지를 반환한다. */
export function shouldPauseSpawn(activeEnemyCount: number, zone: IZoneTrackData): boolean {
  if (!Number.isFinite(activeEnemyCount)) return true;
  return activeEnemyCount >= zone.spawnConfig.maxEnemies;
}

function validateSpawnConfig(config: unknown): config is IZoneSpawnConfig {
  if (!isPlainObject(config)) return false;
  if (!isPositiveFinite(config.initialIntervalSec)) return false;
  if (!isPositiveFinite(config.baseIntervalSec)) return false;
  if (!isPositiveFinite(config.minIntervalSec)) return false;
  if (config.minIntervalSec > config.initialIntervalSec) return false;
  if (config.minIntervalSec > config.baseIntervalSec) return false;
  if (!isNonNegativeFinite(config.elapsedDecayPerSec)) return false;
  if (!isNonNegativeFinite(config.trackDecayPerIndex)) return false;
  if (!isNonNegativeFinite(config.prevBlockWeightMultiplier)) return false;
  if (!isProbability(config.normalTargetMinProb)) return false;
  if (!isProbability(config.bossGateTargetMinProb)) return false;
  if (!isSafeIntInRange(config.maxEnemies, 1, Number.MAX_SAFE_INTEGER)) return false;
  return true;
}

function validateCompression(zone: Record<string, unknown>): boolean {
  const widths = zone.compressionWidths;
  const costs = zone.compressionCosts;
  if (!Array.isArray(widths) || widths.length < MAX_COMPRESSION_LV + 1) return false;
  for (let i = 0; i < widths.length; i++) {
    if (!isSafeIntInRange(widths[i], 1, Number.MAX_SAFE_INTEGER)) return false;
  }
  if (!Array.isArray(costs) || costs.length < MAX_COMPRESSION_LV) return false;
  for (let i = 0; i < costs.length; i++) {
    if (!isSafeIntInRange(costs[i], 0, Number.MAX_SAFE_INTEGER)) return false;
  }
  return true;
}

function validateTrackEntry(
  entry: unknown,
  zoneId: number,
  expectedTrackIndex: number,
  isLastTrack: boolean,
  validEnemySet: ReadonlySet<string> | null,
): entry is IZoneTrackEntry {
  if (!isPlainObject(entry)) return false;
  if (entry.trackIndex !== expectedTrackIndex) return false;
  if (!isValidId(entry.enemyId)) return false;
  if (validEnemySet && !validEnemySet.has(entry.enemyId)) return false;
  if (!isSafeIntInRange(entry.unlockKills, 1, Number.MAX_SAFE_INTEGER)) return false;
  if (!isPositiveFinite(entry.baseWeight)) return false;
  if (entry.unlocksNextZoneId !== undefined) {
    if (!isLastTrack) return false;
    if (!isSafeIntInRange(entry.unlocksNextZoneId, zoneId + 1, Number.MAX_SAFE_INTEGER)) {
      return false;
    }
  }
  return true;
}

/**
 * `zone-tracks.json`을 전수 검증해 `SaveLogic` 검증 카탈로그의 구역 트랙 어댑터를 만든다.
 * 불량 항목이 1건이라도 있으면 부분 누락으로 정상 세이브를 손상 오인하지 않도록 전체를 거부한다.
 */
export function buildSaveZoneTrackCatalog(
  zones: readonly IZoneTrackData[],
  validEnemyIds?: readonly string[],
): BuildSaveZoneTrackCatalogResult {
  if (!Array.isArray(zones) || zones.length === 0) {
    return failCatalog('empty_zones', '구역 트랙 배열이 비어 있다.');
  }

  let validEnemySet: Set<string> | null = null;
  if (validEnemyIds !== undefined) {
    if (!Array.isArray(validEnemyIds) || validEnemyIds.length === 0) {
      return failCatalog('unknown_enemy_id', '유효 적 ID 목록이 비어 있다.');
    }
    validEnemySet = new Set<string>();
    for (let i = 0; i < validEnemyIds.length; i++) {
      if (!isValidId(validEnemyIds[i])) {
        return failCatalog('unknown_enemy_id', `유효하지 않은 적 ID: ${String(validEnemyIds[i])}`);
      }
      validEnemySet.add(validEnemyIds[i]);
    }
  }

  const seenZoneIds = new Set<number>();
  const seenBossIds = new Set<string>();
  const validatedZones: IZoneTrackData[] = [];

  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (!isPlainObject(zone)) {
      return failCatalog('invalid_zone', `구역 항목[${i}]이 객체가 아니다.`);
    }
    if (!isSafeIntInRange(zone.zoneId, 1, Number.MAX_SAFE_INTEGER)) {
      return failCatalog('invalid_zone', `유효하지 않은 zoneId: ${String(zone.zoneId)}`);
    }
    if (seenZoneIds.has(zone.zoneId)) {
      return failCatalog('duplicate_zone_id', `중복 zoneId: ${zone.zoneId}`);
    }
    if (!isValidId(zone.nameKey) || !isValidId(zone.bossId)) {
      return failCatalog('invalid_zone', `zoneId=${zone.zoneId}의 nameKey/bossId가 유효하지 않다.`);
    }
    if (seenBossIds.has(zone.bossId)) {
      return failCatalog('duplicate_boss_id', `중복 bossId: ${zone.bossId}`);
    }
    if (!isSafeIntInRange(zone.checkpointInterval, 1, Number.MAX_SAFE_INTEGER)) {
      return failCatalog(
        'invalid_zone',
        `zoneId=${zone.zoneId}의 checkpointInterval이 유효하지 않다.`,
      );
    }
    if (!validateCompression(zone)) {
      return failCatalog(
        'invalid_compression',
        `zoneId=${zone.zoneId}의 압축 설정이 유효하지 않다.`,
      );
    }
    if (!validateSpawnConfig(zone.spawnConfig)) {
      return failCatalog(
        'invalid_spawn_config',
        `zoneId=${zone.zoneId}의 spawnConfig가 유효하지 않다.`,
      );
    }
    if (!Array.isArray(zone.tracks) || zone.tracks.length === 0) {
      return failCatalog('invalid_tracks', `zoneId=${zone.zoneId}의 tracks가 비어 있다.`);
    }

    seenZoneIds.add(zone.zoneId);
    seenBossIds.add(zone.bossId);
    validatedZones.push(zone as unknown as IZoneTrackData);
  }

  if (!seenZoneIds.has(1)) {
    return failCatalog('missing_zone_one', '기본 구역 zoneId=1이 필요하다.');
  }

  validatedZones.sort((a, b) => a.zoneId - b.zoneId);

  const zoneBossIds: Record<string, string> = {};
  const checkpointTrackIndices: number[] = [];
  const ranges: IZoneTrackRange[] = [];
  let expectedTrackIndex = 0;

  for (let i = 0; i < validatedZones.length; i++) {
    const zone = validatedZones[i];
    const startTrackIndex = expectedTrackIndex;
    for (let j = 0; j < zone.tracks.length; j++) {
      const rawEntry: unknown = zone.tracks[j];
      const isLastTrack = j === zone.tracks.length - 1;
      if (
        !validateTrackEntry(rawEntry, zone.zoneId, expectedTrackIndex, isLastTrack, validEnemySet)
      ) {
        const entryObj: unknown = zone.tracks[j];
        const isUnknownEnemy =
          isPlainObject(entryObj) &&
          isValidId(entryObj.enemyId) &&
          validEnemySet !== null &&
          !validEnemySet.has(entryObj.enemyId);
        return failCatalog(
          isUnknownEnemy ? 'unknown_enemy_id' : 'invalid_tracks',
          `zoneId=${zone.zoneId} tracks[${j}]가 유효하지 않다(기대 trackIndex=${expectedTrackIndex}).`,
        );
      }
      expectedTrackIndex++;
    }

    const lastTrack = zone.tracks[zone.tracks.length - 1];
    const nextZone = validatedZones[i + 1];
    if (nextZone !== undefined && lastTrack.unlocksNextZoneId !== nextZone.zoneId) {
      return failCatalog(
        'invalid_tracks',
        `zoneId=${zone.zoneId} 마지막 트랙의 unlocksNextZoneId(${String(lastTrack.unlocksNextZoneId)})가 다음 구역 zoneId(${nextZone.zoneId})와 일치하지 않는다.`,
      );
    }
    zoneBossIds[String(zone.zoneId)] = zone.bossId;
    ranges.push({
      zoneId: zone.zoneId,
      startTrackIndex,
      endTrackIndex: lastTrack.trackIndex,
      unlocksNextZoneId: lastTrack.unlocksNextZoneId,
    });

    const cps = listZoneCheckpointTrackIndices(zone);
    for (let k = 0; k < cps.length; k++) {
      if (checkpointTrackIndices.indexOf(cps[k]) === -1) {
        checkpointTrackIndices.push(cps[k]);
      }
    }
  }

  checkpointTrackIndices.sort((a, b) => a - b);
  const lastRange = ranges[ranges.length - 1];

  const isUnlockPairValid = (trackIndex: number, zone: number): boolean => {
    if (!Number.isSafeInteger(trackIndex) || !Number.isSafeInteger(zone)) return false;
    if (trackIndex < 0 || zone < 1) return false;
    for (let i = 0; i < ranges.length; i++) {
      const range = ranges[i];
      if (trackIndex >= range.startTrackIndex && trackIndex <= range.endTrackIndex) {
        return zone === range.zoneId;
      }
    }
    if (trackIndex === lastRange.endTrackIndex + 1) {
      return zone === (lastRange.unlocksNextZoneId ?? lastRange.zoneId);
    }
    return false;
  };

  return {
    ok: true,
    catalog: {
      zoneBossIds,
      checkpointTrackIndices,
      isUnlockPairValid,
    },
  };
}
