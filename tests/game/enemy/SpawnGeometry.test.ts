import { describe, expect, it } from 'vitest';
import {
  canSpawn,
  clampRecycleDistance,
  classifyByDistance,
  engagementRadius,
  MIN_SPAWN_MARGIN,
  maxSpawnDistance,
  offViewSpawnPoint,
  type SpawnField,
} from '../../../game/assets/scripts/logic/enemy/SpawnGeometry';

/**
 * 중앙 고정형 디펜스 전환(P-2a) 이후의 순수 스폰 기하 명세.
 *
 * 아레나 벽이 없으므로 적은 카메라 뷰 사각형 바깥으로 `margin`만큼 넓힌 네 변 위에서
 * 균등 샘플링된다. 파생 거리 3종은 비퇴화 뷰에서 `engagementRadius < maxSpawnDistance <= recycleDistance`
 * 순서를 보장해 유격·돌진 적이 모서리 바깥으로 잠깐 밀려나도 즉시 회수되지 않게 한다.
 */

/** 720p 기준 카메라 뷰 절반(16:9) — CameraController.orthoHeight = 360. */
const VIEW_HALF_W = 640;
const VIEW_HALF_H = 360;
/** 스폰 여유(px) — 적 최대 반경(40)보다 커야 몸통이 화면 안에서 태어나지 않는다. */
const MARGIN = 100;

const HW = VIEW_HALF_W + MARGIN; // 740
const HH = VIEW_HALF_H + MARGIN; // 460
const EPS = 1e-6;

/** 표준 중앙 고정 스폰 필드. */
function makeField(overrides: Partial<SpawnField> = {}): SpawnField {
  return {
    cam: { x: 0, y: 0 },
    viewHalfW: VIEW_HALF_W,
    viewHalfH: VIEW_HALF_H,
    margin: MARGIN,
    ...overrides,
  };
}

/** roll을 0~1로 촘촘히 훑는다(경계 포함). */
const ROLLS = Array.from({ length: 41 }, (_, i) => i / 40);

describe('파생 거리 — 뷰 크기에서 유도하고 안전 순서를 보장한다', () => {
  it('engagementRadius는 스폰 사각형 모서리까지의 거리다', () => {
    expect(engagementRadius(VIEW_HALF_W, VIEW_HALF_H, MARGIN)).toBeCloseTo(Math.hypot(740, 460), 6);
  });

  it('maxSpawnDistance는 유격·돌진 이탈 여유를 포함한 대각선 하한이다', () => {
    expect(maxSpawnDistance(VIEW_HALF_W, VIEW_HALF_H, MARGIN)).toBeCloseTo(
      Math.hypot(2 * 640 + 100, 2 * 360 + 100),
      6,
    );
  });

  it('engagementRadius < maxSpawnDistance <= recycleDistance — 모든 비퇴화 종횡비·여유에서 성립한다', () => {
    const views = [
      [640, 360], // 16:9
      [840, 360], // 21:9
      [360, 640], // 세로 창
      [1600, 900],
      [1, 1],
    ];
    for (const [w, h] of views) {
      for (const m of [0, 40, 100, 400]) {
        const engage = engagementRadius(w, h, m);
        const maxSpawn = maxSpawnDistance(w, h, m);
        expect(engage).toBeLessThan(maxSpawn);
        for (const requested of [0, 500, 2200, Number.NaN]) {
          expect(clampRecycleDistance(requested, w, h, m)).toBeGreaterThanOrEqual(maxSpawn);
        }
      }
    }
  });

  it('뷰가 퇴화(0, 0)면 두 파생 거리가 같아진다 — 호출부가 스폰을 보류하는 유일한 예외다', () => {
    expect(engagementRadius(0, 0, MARGIN)).toBe(maxSpawnDistance(0, 0, MARGIN));
  });

  it('margin은 하한(MIN_SPAWN_MARGIN) 미만·비유한값일 때 하한으로 올린다', () => {
    const atFloor = engagementRadius(VIEW_HALF_W, VIEW_HALF_H, MIN_SPAWN_MARGIN);
    expect(engagementRadius(VIEW_HALF_W, VIEW_HALF_H, 0)).toBeCloseTo(atFloor, 6);
    expect(engagementRadius(VIEW_HALF_W, VIEW_HALF_H, -50)).toBeCloseTo(atFloor, 6);
    expect(engagementRadius(VIEW_HALF_W, VIEW_HALF_H, Number.NaN)).toBeCloseTo(atFloor, 6);
  });

  it('MIN_SPAWN_MARGIN은 적 최대 충돌 반경(40) 이상이다', () => {
    expect(MIN_SPAWN_MARGIN).toBeGreaterThanOrEqual(40);
  });
});

describe('clampRecycleDistance — 재활용은 최대 스폰 거리보다 멀어야 한다', () => {
  const maxSpawn = maxSpawnDistance(VIEW_HALF_W, VIEW_HALF_H, MARGIN);

  it('요청값이 충분히 크면 그대로 쓴다', () => {
    expect(clampRecycleDistance(2200, VIEW_HALF_W, VIEW_HALF_H, MARGIN)).toBe(2200);
  });

  it('요청값이 최대 스폰 거리보다 작으면 그 위로 올린다', () => {
    expect(clampRecycleDistance(500, VIEW_HALF_W, VIEW_HALF_H, MARGIN)).toBeCloseTo(maxSpawn, 6);
  });

  it('0·음수·NaN 요청도 최대 스폰 거리로 올린다', () => {
    for (const bad of [0, -1, Number.NaN]) {
      expect(clampRecycleDistance(bad, VIEW_HALF_W, VIEW_HALF_H, MARGIN)).toBeCloseTo(maxSpawn, 6);
    }
  });
});

describe('offViewSpawnPoint — 중앙 고정 뷰 사각형 4변 균등 분포', () => {
  it('모든 roll에서 뷰 밖 4변 위 유한 좌표를 반환하고 교전 반경 이내다', () => {
    const field = makeField();
    const engage = engagementRadius(VIEW_HALF_W, VIEW_HALF_H, MARGIN);
    for (const roll of ROLLS) {
      const p = offViewSpawnPoint(field, roll);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      const onVertical = Math.abs(Math.abs(p.x) - HW) < EPS && Math.abs(p.y) <= HH + EPS;
      const onHorizontal = Math.abs(Math.abs(p.y) - HH) < EPS && Math.abs(p.x) <= HW + EPS;
      expect(onVertical || onHorizontal).toBe(true);
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(engage + EPS);
    }
  });

  it('4변 모두에 둘레 길이 비율대로 균등하게 분포한다', () => {
    const field = makeField();
    const samples = 2400; // 4 * (740 + 460) = 4800의 약수
    let left = 0;
    let right = 0;
    let bottom = 0;
    let top = 0;

    for (let i = 0; i < samples; i++) {
      const p = offViewSpawnPoint(field, (i + 0.5) / samples);
      if (Math.abs(p.x + HW) < EPS && Math.abs(p.y) < HH - EPS) left++;
      else if (Math.abs(p.x - HW) < EPS && Math.abs(p.y) < HH - EPS) right++;
      else if (Math.abs(p.y + HH) < EPS && Math.abs(p.x) < HW - EPS) bottom++;
      else if (Math.abs(p.y - HH) < EPS && Math.abs(p.x) < HW - EPS) top++;
    }

    const totalPerimeter = 4 * (HW + HH);
    const expectedV = ((2 * HH) / totalPerimeter) * samples;
    const expectedH = ((2 * HW) / totalPerimeter) * samples;

    expect(left).toBeCloseTo(expectedV, -1);
    expect(right).toBeCloseTo(expectedV, -1);
    expect(bottom).toBeCloseTo(expectedH, -1);
    expect(top).toBeCloseTo(expectedH, -1);
  });

  it('카메라 오프셋이 있어도 cam 중심 기준 4변 위에 스폰된다', () => {
    const cam = { x: 120, y: -80 };
    const field = makeField({ cam });
    for (const roll of ROLLS) {
      const p = offViewSpawnPoint(field, roll);
      const onVertical =
        Math.abs(Math.abs(p.x - cam.x) - HW) < EPS && Math.abs(p.y - cam.y) <= HH + EPS;
      const onHorizontal =
        Math.abs(Math.abs(p.y - cam.y) - HH) < EPS && Math.abs(p.x - cam.x) <= HW + EPS;
      expect(onVertical || onHorizontal).toBe(true);
    }
  });

  it('결정성 — 같은 입력은 같은 출력을 반환한다', () => {
    const field = makeField();
    expect(offViewSpawnPoint(field, 0.37)).toEqual(offViewSpawnPoint(field, 0.37));
  });
});

describe('offViewSpawnPoint — 종횡비 변주 (16:9 · 21:9 · 세로 창)', () => {
  it.each([
    ['16:9', 640, 360],
    ['21:9', 840, 360],
    ['세로 창', 360, 640],
  ])('%s(%d×%d)에서 가로·세로 축 스왑 없이 4변 위에 스폰된다', (_label, vw, vh) => {
    const field = makeField({ viewHalfW: vw, viewHalfH: vh });
    const hw = vw + MARGIN;
    const hh = vh + MARGIN;
    for (const roll of ROLLS) {
      const p = offViewSpawnPoint(field, roll);
      const onVertical = Math.abs(Math.abs(p.x) - hw) < EPS && Math.abs(p.y) <= hh + EPS;
      const onHorizontal = Math.abs(Math.abs(p.y) - hh) < EPS && Math.abs(p.x) <= hw + EPS;
      expect(onVertical || onHorizontal).toBe(true);
    }
  });
});

describe('offViewSpawnPoint — 경계 및 비유한 입력 가드', () => {
  it('roll이 범위를 벗어나거나 NaN이어도 뷰 밖 유효 좌표를 돌려준다', () => {
    const field = makeField();
    for (const roll of [-1, 0, 1, 2, Number.NaN, Number.POSITIVE_INFINITY]) {
      const p = offViewSpawnPoint(field, roll);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      const outside = Math.abs(p.x) >= HW - EPS || Math.abs(p.y) >= HH - EPS;
      expect(outside).toBe(true);
    }
  });

  it('뷰 절반이 0·음수·NaN·무한대여도 유한 좌표를 돌려준다', () => {
    for (const bad of [0, -100, Number.NaN, Number.POSITIVE_INFINITY]) {
      const p = offViewSpawnPoint(makeField({ viewHalfW: bad, viewHalfH: bad }), 0.5);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      const outside =
        Math.abs(p.x) >= MIN_SPAWN_MARGIN - EPS || Math.abs(p.y) >= MIN_SPAWN_MARGIN - EPS;
      expect(outside).toBe(true);
    }
  });

  it('카메라 좌표가 NaN·무한대여도 0으로 정규화해 유한 좌표를 돌려준다', () => {
    const bads = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const v of bads) {
      for (const cam of [
        { x: v, y: 0 },
        { x: 0, y: v },
        { x: v, y: v },
      ]) {
        const p = offViewSpawnPoint(makeField({ cam }), 0.5);
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
    }
  });
});

describe('classifyByDistance — 매 프레임 스윕의 분류 규칙', () => {
  const ENGAGE_SQ = 871 ** 2;
  const RECYCLE_SQ = 2200 ** 2;

  it('교전 반경 안이면 engaged', () => {
    expect(classifyByDistance(500 ** 2, ENGAGE_SQ, RECYCLE_SQ)).toBe('engaged');
  });

  it('교전 반경 경계는 engaged에 포함한다', () => {
    expect(classifyByDistance(ENGAGE_SQ, ENGAGE_SQ, RECYCLE_SQ)).toBe('engaged');
  });

  it('교전 반경 밖·재활용 거리 안이면 inbound', () => {
    expect(classifyByDistance(1500 ** 2, ENGAGE_SQ, RECYCLE_SQ)).toBe('inbound');
  });

  it('재활용 거리 경계는 아직 회수하지 않는다', () => {
    expect(classifyByDistance(RECYCLE_SQ, ENGAGE_SQ, RECYCLE_SQ)).toBe('inbound');
  });

  it('재활용 거리를 넘으면 recycle', () => {
    expect(classifyByDistance(2500 ** 2, ENGAGE_SQ, RECYCLE_SQ)).toBe('recycle');
  });

  it('거리가 NaN·무한대면 recycle — 유령 적이 상한 슬롯을 영구 점유하지 못하게 한다', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(classifyByDistance(bad, ENGAGE_SQ, RECYCLE_SQ)).toBe('recycle');
    }
  });
});

describe('canSpawn — 압박 상한(교전) + 성능 상한(이동 중)', () => {
  it('둘 다 여유가 있으면 스폰한다', () => {
    expect(canSpawn(10, 5, 20, 25)).toBe(true);
  });

  it('교전 중인 적이 상한이면 보류한다', () => {
    expect(canSpawn(20, 0, 20, 25)).toBe(false);
  });

  it('이동 중인 적이 상한이면 보류한다', () => {
    expect(canSpawn(0, 25, 20, 25)).toBe(false);
  });

  it('NaN·음수 상한이면 보류한다', () => {
    expect(canSpawn(0, 0, Number.NaN, 25)).toBe(false);
    expect(canSpawn(0, 0, 20, Number.NaN)).toBe(false);
    expect(canSpawn(0, 0, -1, 25)).toBe(false);
  });
});
