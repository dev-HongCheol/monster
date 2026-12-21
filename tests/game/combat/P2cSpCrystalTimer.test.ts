import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SP_MAGNET_CONFIG,
  MAX_ACTIVE_SP_CRYSTALS,
  resolveSpCrystalVisual,
  SP_CRYSTAL_VISUALS,
  SP_MERGE_CLUSTER_RADIUS,
  selectSpMergeTarget,
  shouldSpawnSpCrystal,
  stepSpCrystal,
} from '../../../game/assets/scripts/logic/combat/SpCrystalLogic';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function readJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8')) as T;
}

describe('SpCrystalLogic — shouldSpawnSpCrystal', () => {
  it('유한한 양수만 스폰을 허용한다', () => {
    expect(shouldSpawnSpCrystal(1)).toBe(true);
    expect(shouldSpawnSpCrystal(0.5)).toBe(true);
    expect(shouldSpawnSpCrystal(250)).toBe(true);
  });

  it('0 이하·NaN·Infinity 값은 조기 차단한다', () => {
    expect(shouldSpawnSpCrystal(0)).toBe(false);
    expect(shouldSpawnSpCrystal(-10)).toBe(false);
    expect(shouldSpawnSpCrystal(Number.NaN)).toBe(false);
    expect(shouldSpawnSpCrystal(Number.POSITIVE_INFINITY)).toBe(false);
    expect(shouldSpawnSpCrystal(Number.NEGATIVE_INFINITY)).toBe(false);
  });
});

describe('SpCrystalLogic — stepSpCrystal (자석 지연·가속 비행·오버슈트 방지)', () => {
  it('대기 구간(ageSec + dt <= magnetDelaySec) 동안 위치를 유지하고 경과 시간(ageSec)만 증가한다', () => {
    const r = stepSpCrystal(300, 0, 0, 0, 0, 0.1, 50);
    expect(r.absorbed).toBe(false);
    expect(r.x).toBe(300);
    expect(r.y).toBe(0);
    expect(r.ageSec).toBeCloseTo(0.1, 6);
  });

  it('현재 거리가 흡수 반경 이하면 대기 구간과 무관하게 즉시 흡수한다', () => {
    const r = stepSpCrystal(30, 40, 0, 0, 0, 0.016, 50); // 거리 50 === absorbRadius
    expect(r.absorbed).toBe(true);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.ageSec).toBeCloseTo(0.016, 6);
  });

  it('대기 경계를 넘는 프레임에서는 초과 시간(nextAge - magnetDelaySec)만 비행 이동에 쓴다', () => {
    const cfg = DEFAULT_SP_MAGNET_CONFIG;
    // age=0.10, dt=0.10 -> nextAge=0.20, delay=0.15 -> moveDt=0.05, flySec=0.05
    const r = stepSpCrystal(400, 0, 0, 0, 0.1, 0.1, 50, cfg);
    const expectedSpeed = Math.min(cfg.maxSpeed, cfg.baseSpeed + cfg.accel * 0.05);
    const expectedStep = expectedSpeed * 0.05;
    expect(r.absorbed).toBe(false);
    expect(r.x).toBeCloseTo(400 - expectedStep, 6);
    expect(r.y).toBeCloseTo(0, 6);
    expect(r.ageSec).toBeCloseTo(0.2, 6);
  });

  it('비행 시간이 길어지면 가속하되 maxSpeed를 넘지 않는다', () => {
    const cfg = DEFAULT_SP_MAGNET_CONFIG;
    const early = stepSpCrystal(1000, 0, 0, 0, cfg.magnetDelaySec + 0.1, 0.1, 50, cfg);
    const capped = stepSpCrystal(1000, 0, 0, 0, cfg.magnetDelaySec + 5.0, 0.1, 50, cfg);
    const earlyMoved = 1000 - early.x;
    const cappedMoved = 1000 - capped.x;
    expect(cappedMoved).toBeGreaterThan(earlyMoved);
    expect(cappedMoved).toBeCloseTo(cfg.maxSpeed * 0.1, 6);
  });

  it('큰 dt에서도 목표를 지나쳐 왕복 진동하지 않고 오버슈트 방지 흡수한다', () => {
    const r = stepSpCrystal(200, 0, 0, 0, 1.0, 2.0, 50);
    expect(r.absorbed).toBe(true);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
  });

  it('dt <= 0이거나 좌표·경과 시간(ageSec)·dt에 NaN·Infinity가 들어오면 이동하지 않고 미흡수를 반환한다', () => {
    expect(stepSpCrystal(100, 50, 0, 0, 0.5, 0, 50)).toEqual({
      x: 100,
      y: 50,
      ageSec: 0.5,
      absorbed: false,
    });
    expect(stepSpCrystal(100, 50, 0, 0, 0.5, -0.1, 50)).toEqual({
      x: 100,
      y: 50,
      ageSec: 0.5,
      absorbed: false,
    });
    expect(stepSpCrystal(Number.NaN, 50, 0, 0, 0.5, 0.1, 50).absorbed).toBe(false);
    expect(stepSpCrystal(100, 50, 0, 0, 0.5, Number.POSITIVE_INFINITY, 50).absorbed).toBe(false);
  });
});

describe('SpCrystalLogic — selectSpMergeTarget (상한 80 제자리 병합)', () => {
  it('빈 배열이거나 상한 미만이면 null을 반환해 신규 스폰을 허용한다', () => {
    expect(selectSpMergeTarget([], 100, 100)).toBeNull();
    const underCap = Array.from({ length: MAX_ACTIVE_SP_CRYSTALS - 1 }, (_, i) => ({
      x: i * 10,
      y: 0,
      value: 10,
    }));
    expect(selectSpMergeTarget(underCap, 0, 0)).toBeNull();
  });

  it('상한 도달 시 군집 반경 내 최저액을 우선 고르고 동액이면 최근접·낮은 인덱스 순으로 결정한다', () => {
    const actives = [
      { x: 500, y: 0, value: 1 }, // 군집 밖 (전역 최저액이지만 무시돼야 함)
      { x: 40, y: 0, value: 30 }, // 군집 안, 고액
      { x: 80, y: 0, value: 10 }, // 군집 안, 최저액 10, 거리 80
      { x: 20, y: 0, value: 10 }, // 군집 안, 최저액 10, 거리 20 (우승)
      { x: -20, y: 0, value: 10 }, // 군집 안, 최저액 10, 거리 20, 더 높은 인덱스
    ];
    expect(selectSpMergeTarget(actives, 0, 0, 5, SP_MERGE_CLUSTER_RADIUS)).toBe(3);
  });

  it('군집 반경 내 결정이 없으면 전체 최근접을 고르고 동거리면 최저액·낮은 인덱스 순으로 결정한다', () => {
    const actives = [
      { x: 300, y: 0, value: 5 }, // 멀지만 최저액
      { x: 200, y: 0, value: 25 }, // 최근접 거리 200, 고액
      { x: -200, y: 0, value: 15 }, // 최근접 거리 200, 더 낮은 액수 (우승)
      { x: 0, y: 200, value: 15 }, // 최근접 거리 200, 동액, 더 높은 인덱스
    ];
    expect(selectSpMergeTarget(actives, 0, 0, 4, SP_MERGE_CLUSTER_RADIUS)).toBe(2);
  });

  it('200개 연속 드롭 시뮬레이션에서 활성 결정 수 <= 80과 SP 총량 100% 보존을 지킨다', () => {
    const actives: { x: number; y: number; value: number }[] = [];
    let totalDropped = 0;

    for (let i = 0; i < 200; i++) {
      const value = 5 + (i % 7) * 3;
      const sx = ((i * 73) % 600) - 300;
      const sy = ((i * 41) % 400) - 200;
      totalDropped += value;

      const idx = selectSpMergeTarget(actives, sx, sy, MAX_ACTIVE_SP_CRYSTALS);
      if (idx === null) {
        actives.push({ x: sx, y: sy, value });
      } else {
        actives[idx].value += value;
      }
      expect(actives.length).toBeLessThanOrEqual(MAX_ACTIVE_SP_CRYSTALS);
    }

    expect(actives.length).toBe(MAX_ACTIVE_SP_CRYSTALS);
    const totalActive = actives.reduce((sum, c) => sum + c.value, 0);
    expect(totalActive).toBe(totalDropped);
  });

  it('스폰 좌표에 NaN·Infinity가 들어오면 전체 최저액으로 폴백하고 음수 상한은 즉시 병합 대상을 고른다', () => {
    const actives = [
      { x: 10, y: 0, value: 50 },
      { x: 20, y: 0, value: 12 },
      { x: 30, y: 0, value: 12 },
    ];
    // 스폰 좌표에 NaN·Infinity가 들어오면 거리 계산을 건너뛰고 전체 최저액(동액 시 낮은 인덱스)으로 폴백한다.
    expect(selectSpMergeTarget(actives, Number.NaN, 0, 3)).toBe(1);
    // 음수 상한은 null을 반환하지 않고 즉시 병합 대상(군집 반경 내 최저액)을 선정한다.
    expect(selectSpMergeTarget(actives, 0, 0, -5)).toBe(1);
  });
});

describe('SpCrystalLogic — resolveSpCrystalVisual (누적 SP 기준 3단계 시각 규격)', () => {
  it('일반(60 미만)·중액(60 이상)·대액(200 이상)의 공통 스케일(0.6)과 티어별 RGB를 반환한다', () => {
    const t0 = resolveSpCrystalVisual(10);
    expect(t0).toBe(SP_CRYSTAL_VISUALS[0]);
    expect(t0).toEqual({ tier: 0, scale: 0.6, colorRgb: [96, 220, 255] });
    expect(resolveSpCrystalVisual(0)).toBe(t0);
    expect(resolveSpCrystalVisual(59)).toBe(t0);

    const t1 = resolveSpCrystalVisual(60);
    expect(t1).toBe(SP_CRYSTAL_VISUALS[1]);
    expect(t1).toEqual({ tier: 1, scale: 0.6, colorRgb: [255, 214, 79] });
    expect(resolveSpCrystalVisual(199)).toBe(t1); // 동일 모듈 상수 재사용(할당 0건)

    const t2 = resolveSpCrystalVisual(200);
    expect(t2).toBe(SP_CRYSTAL_VISUALS[2]);
    expect(t2).toEqual({ tier: 2, scale: 0.6, colorRgb: [255, 112, 214] });
    expect(resolveSpCrystalVisual(500)).toBe(t2);
  });

  it('음수·NaN·Infinity 같은 비정상 입력은 안전하게 티어 0으로 폴백한다', () => {
    expect(resolveSpCrystalVisual(Number.NaN).tier).toBe(0);
    expect(resolveSpCrystalVisual(-100).tier).toBe(0);
    expect(resolveSpCrystalVisual(Number.POSITIVE_INFINITY).tier).toBe(0);
  });
});

describe('P-2c 데이터·i18n 계약 (roundDurationSec · hud.sp)', () => {
  it('player.json에 유한 양수 roundDurationSec(기본 600초 = 10분)이 정의돼 있다', () => {
    const player = readJson<Record<string, unknown>>('game/assets/resources/data/player.json');
    expect(typeof player.roundDurationSec).toBe('number');
    expect(Number.isFinite(player.roundDurationSec)).toBe(true);
    expect(player.roundDurationSec).toBeGreaterThanOrEqual(600);
  });

  it('ko.json과 en.json에 hud.sp 엔트리가 amount 파라미터와 함께 정의돼 있다', () => {
    const ko = readJson<Record<string, { message: string; desc?: string; params?: string[] }>>(
      'game/assets/resources/i18n/ko.json',
    );
    const en = readJson<Record<string, string>>('game/assets/resources/i18n/en.json');
    expect(ko['hud.sp']?.message).toContain('{amount}');
    expect(ko['hud.sp']?.params).toEqual(['amount']);
    expect(ko['hud.sp']?.desc?.trim().length ?? 0).toBeGreaterThan(0);
    expect(en['hud.sp']).toContain('{amount}');
  });
});
