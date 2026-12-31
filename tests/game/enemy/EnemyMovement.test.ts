import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { IEnemyData, ISpawnTableEntry } from '../../../game/assets/scripts/data/GameTypes';
import { circleIntersectsCircle } from '../../../game/assets/scripts/logic/combat/HitboxLogic';
import {
  clampOutsidePlayerCircle,
  type HurtboxCircle,
  type LungeParams,
  LungeState,
  lungeMovement,
  PLAYER_CONTACT_OVERLAP_PX,
  playerStopDistance,
  stepOutsidePlayerCircle,
  stepToward,
  tickLunge,
  type Vec2,
  windupBlend,
  zigzagDirection,
} from '../../../game/assets/scripts/logic/enemy/MovementLogic';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

/** repo 루트 기준 상대 경로의 JSON을 읽어 파싱한다. */
function readJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')) as T;
}

/** S1 이동 파라미터 — GameTypes에 moveParams가 들어오기 전까지 테스트 로컬 타입으로 읽는다. */
interface IMoveParams {
  zigzagAmplitude?: number;
  zigzagPeriod?: number;
  lungeRange?: number;
  lungeWindup?: number;
  lungeSpeed?: number;
  lungeDuration?: number;
  lungeCooldown?: number;
}
type EnemyWithMove = IEnemyData & { moveParams?: IMoveParams };

const ENEMIES = readJson<EnemyWithMove[]>('game/assets/resources/data/enemies.json');
const SPAWN_TABLE = readJson<ISpawnTableEntry[]>('game/assets/resources/data/spawn-table.json');
const PLAYER_DATA = readJson<{ hurtboxRadius: number; hurtboxOffsetY: number }>(
  'game/assets/resources/data/player.json',
);

/** 돌진 파라미터 placeholder — 전이 테스트 기준값. */
const P: LungeParams = {
  lungeRange: 200,
  lungeWindup: 0.5,
  lungeSpeed: 600,
  lungeDuration: 0.3,
  lungeCooldown: 1.5,
};
const NEAR: Vec2 = { x: 100, y: 0 }; // dist 100 < range 200
const FAR: Vec2 = { x: 500, y: 0 }; // dist 500 > range 200

// ────────────────────────────── 지그재그 ──────────────────────────────

describe('MovementLogic — 지그재그 방향', () => {
  it('위상 0(elapsed=0)에서는 순수 추격 방향이다', () => {
    const dir = zigzagDirection({ x: 1, y: 0 }, 0, 0.6, 0.8);
    expect(dir.x).toBeCloseTo(1);
    expect(dir.y).toBeCloseTo(0);
  });

  it('¼주기에서 수직(좌/우 고정)으로 치우친다 — chirality 핀', () => {
    // toPlayer=+x, perp=+y(90° CCW). 위상 +1 → 방향이 +y로 기운다.
    const dir = zigzagDirection({ x: 1, y: 0 }, 0.8 / 4, 0.6, 0.8);
    expect(dir.y).toBeGreaterThan(0);
    expect(dir.x).toBeGreaterThan(0); // 여전히 전진 성분 보유
  });

  it('amplitude=0이면 항상 추격 방향과 동일(어둑시니 끄기)', () => {
    const dir = zigzagDirection({ x: 0, y: 1 }, 0.8 / 4, 0, 0.8);
    expect(dir.x).toBeCloseTo(0);
    expect(dir.y).toBeCloseTo(1);
  });

  it('period<=0 가드 — 분모 0(NaN) 대신 추격 방향 폴백', () => {
    const dir = zigzagDirection({ x: 1, y: 0 }, 0.3, 0.6, 0);
    expect(Number.isNaN(dir.x)).toBe(false);
    expect(dir.x).toBeCloseTo(1);
    expect(dir.y).toBeCloseTo(0);
  });

  it('toPlayer 영벡터(겹침) 가드 — 영벡터 반환(이동 건너뜀)', () => {
    const dir = zigzagDirection({ x: 0, y: 0 }, 0.2, 0.6, 0.8);
    expect(dir.x).toBe(0);
    expect(dir.y).toBe(0);
  });
});

// ────────────────────────────── 돌진 상태기계 ──────────────────────────────

describe('MovementLogic — 돌진 FSM 전이', () => {
  it('한 바퀴 순환: Chase→Windup→Lunge→Cooldown→Chase', () => {
    const r1 = tickLunge(LungeState.Chase, 0, NEAR, true, P, 0.016);
    expect(r1.state).toBe(LungeState.Windup);
    expect(r1.timer).toBeCloseTo(P.lungeWindup);

    const r2 = tickLunge(r1.state, r1.timer, NEAR, true, P, P.lungeWindup);
    expect(r2.state).toBe(LungeState.Lunge);
    expect(r2.timer).toBeCloseTo(P.lungeDuration);

    const r3 = tickLunge(r2.state, r2.timer, FAR, true, P, P.lungeDuration);
    expect(r3.state).toBe(LungeState.Cooldown);
    expect(r3.timer).toBeCloseTo(P.lungeCooldown);

    const r4 = tickLunge(r3.state, r3.timer, NEAR, true, P, P.lungeCooldown);
    expect(r4.state).toBe(LungeState.Chase);
  });

  it('사거리 밖이면 Chase 유지(윈드업 안 함)', () => {
    const r = tickLunge(LungeState.Chase, 0, FAR, true, P, 0.016);
    expect(r.state).toBe(LungeState.Chase);
    expect(r.lockDir).toBeUndefined();
  });

  it('lockDir은 Chase→Windup 진입 에지에서만 반환된다', () => {
    const entry = tickLunge(LungeState.Chase, 0, NEAR, true, P, 0.016);
    expect(entry.lockDir).toBeDefined();
    expect(entry.lockDir?.x).toBeCloseTo(1);
    expect(entry.lockDir?.y).toBeCloseTo(0);
    // 윈드업 진행 틱·돌진 틱은 lockDir을 다시 반환하지 않는다(컨트롤러가 최초값 유지).
    const mid = tickLunge(LungeState.Windup, 0.3, NEAR, true, P, 0.016);
    expect(mid.lockDir).toBeUndefined();
  });

  it('영벡터 잠금(플레이어가 적 위에 겹침) → 윈드업 건너뛰고 Chase 유지', () => {
    const r = tickLunge(LungeState.Chase, 0, { x: 0, y: 0 }, true, P, 0.016);
    expect(r.state).toBe(LungeState.Chase);
    expect(r.lockDir).toBeUndefined();
  });

  it('canAct=false면 FSM 전체 동결 — 상태·타이머 불변(헛돌진 방지)', () => {
    const frozen = tickLunge(LungeState.Lunge, 0.3, FAR, false, P, 0.3);
    expect(frozen.state).toBe(LungeState.Lunge);
    expect(frozen.timer).toBeCloseTo(0.3); // 타이머가 흐르지 않음
    // 정지 중에는 Chase에서 윈드업으로도 들어가지 않는다.
    const frozenChase = tickLunge(LungeState.Chase, 0, NEAR, false, P, 0.016);
    expect(frozenChase.state).toBe(LungeState.Chase);
  });

  it('커밋: 윈드업 중 플레이어가 사거리 밖으로 나가도 돌진을 수행한다', () => {
    const r = tickLunge(LungeState.Windup, P.lungeWindup, FAR, true, P, P.lungeWindup);
    expect(r.state).toBe(LungeState.Lunge);
  });

  it('Cooldown 중에는 사거리 안에 있어도 재돌진하지 않는다(타이머 소진 후에만)', () => {
    const r = tickLunge(LungeState.Cooldown, 1.0, NEAR, true, P, 0.1);
    expect(r.state).toBe(LungeState.Cooldown);
    expect(r.timer).toBeCloseTo(0.9);
  });

  it('dt 오버슈트 — 큰 dt 한 번에 한 상태만 전이(상태 건너뜀 없음)', () => {
    const r = tickLunge(LungeState.Windup, 0.2, FAR, true, P, 1.0);
    expect(r.state).toBe(LungeState.Lunge); // Cooldown으로 건너뛰지 않음
    expect(r.timer).toBeCloseTo(P.lungeDuration); // 오버슈트는 버리고 새 타이머 충전
  });
});

describe('MovementLogic — 상태별 이동 벡터', () => {
  it('Lunge는 잠금 방향으로, Windup은 정지(0), Chase는 플레이어 방향', () => {
    const lock: Vec2 = { x: 1, y: 0 };
    expect(lungeMovement(LungeState.Lunge, lock, FAR).x).toBeCloseTo(1);
    expect(lungeMovement(LungeState.Windup, lock, NEAR)).toEqual({ x: 0, y: 0 });
    const chase = lungeMovement(LungeState.Chase, lock, { x: 0, y: 50 });
    expect(chase.x).toBeCloseTo(0);
    expect(chase.y).toBeCloseTo(1);
  });
});

// ────────────────────────────── 텔레그래프·마커 기하 ──────────────────────────────

describe('MovementLogic — 텔레그래프 블렌드', () => {
  it('windupBlend는 윈드업 진행에 따라 0→1로 램프된다', () => {
    expect(windupBlend(0, 0.5)).toBeCloseTo(0);
    expect(windupBlend(0.25, 0.5)).toBeCloseTo(0.5);
    expect(windupBlend(0.5, 0.5)).toBeCloseTo(1);
    expect(windupBlend(1, 0.5)).toBeCloseTo(1); // 상한 클램프
  });
});

// ────────────────────────────── 원형 외곽 정지 경계 (F201a) ──────────────────────────────

describe('MovementLogic — 원형 외곽 정지 경계 및 클램프', () => {
  const HURTBOX: HurtboxCircle = { centerX: 0, centerY: -10, radius: 34 };

  it('playerStopDistance는 R + r - overlap을 0 하한으로 클램프하고 비유한 값을 0으로 막는다', () => {
    expect(PLAYER_CONTACT_OVERLAP_PX).toBe(2);
    expect(playerStopDistance(34, 18)).toBe(50);
    expect(playerStopDistance(34, 18, 4)).toBe(48);
    expect(playerStopDistance(1, 1, 10)).toBe(0);
    expect(playerStopDistance(-5, -3, -2)).toBe(0);
    expect(playerStopDistance(Number.NaN, 18)).toBe(0);
    expect(playerStopDistance(34, Number.POSITIVE_INFINITY)).toBe(0);
    expect(playerStopDistance(34, 18, Number.NaN)).toBe(0);
  });

  it('clampOutsidePlayerCircle은 경계 밖 유지·침투 복원·정중앙 +x 폴백·비유한 가드를 만족한다', () => {
    // 경계 위/밖은 그대로 반환
    expect(clampOutsidePlayerCircle({ x: 50, y: -10 }, HURTBOX, 18)).toEqual({ x: 50, y: -10 });
    expect(clampOutsidePlayerCircle({ x: 80, y: -10 }, HURTBOX, 18)).toEqual({ x: 80, y: -10 });

    // 경계 안쪽은 방사형 바깥으로 투영 (stopDist = 50)
    const pushed = clampOutsidePlayerCircle({ x: 0, y: 15 }, HURTBOX, 18);
    expect(pushed.x).toBeCloseTo(0);
    expect(pushed.y).toBeCloseTo(40);

    // 정중앙 겹침은 +x 방향으로 결정적 폴백
    expect(clampOutsidePlayerCircle({ x: 0, y: -10 }, HURTBOX, 18)).toEqual({ x: 50, y: -10 });

    // 비유한 입력은 좌표를 그대로 돌려준다
    const infPos = { x: Number.POSITIVE_INFINITY, y: -10 };
    expect(clampOutsidePlayerCircle(infPos, HURTBOX, 18)).toEqual(infPos);
  });

  it('큰 dt 프레임 드롭에서도 원을 관통하지 않고 최초 진입 경계점에 정지한다', () => {
    const dalgyal = ENEMIES.find((e) => e.id === 'dalgyal');
    expect(dalgyal).toBeDefined();
    const stopDist = playerStopDistance(HURTBOX.radius, dalgyal?.collisionRadius ?? 0);
    expect(stopDist).toBe(50);

    // dt = 0.25s → maxStep = 280 * 0.25 = 70px (후보 x = -10으로 반대편 관통할 거리)
    const next = stepOutsidePlayerCircle(
      { x: 60, y: -10 },
      { x: -1, y: 0 },
      70,
      HURTBOX,
      dalgyal?.collisionRadius ?? 0,
    );
    expect(next.x).toBeCloseTo(50, 5);
    expect(next.y).toBeCloseTo(-10, 5);
  });

  it('원에서 멀어지거나 접선으로 스치는 이동, stopDist=0 퇴화, 0/비유한 스텝을 안전하게 처리한다', () => {
    // 원에서 멀어지는 방향(halfB >= 0) → 후보 좌표 그대로 이동
    expect(stepOutsidePlayerCircle({ x: 60, y: -10 }, { x: 1, y: 0 }, 10, HURTBOX, 18)).toEqual({
      x: 70,
      y: -10,
    });

    // 접선 스침(판별식 < 0) → 후보 좌표 그대로 이동
    expect(stepOutsidePlayerCircle({ x: 60, y: 60 }, { x: -1, y: 0 }, 100, HURTBOX, 18)).toEqual({
      x: -40,
      y: 60,
    });

    // stopDist === 0 퇴화: 중심을 지나는 선분이면 중심에서 정지
    expect(
      stepOutsidePlayerCircle(
        { x: 10, y: -10 },
        { x: -1, y: 0 },
        50,
        { centerX: 0, centerY: -10, radius: 0 },
        0,
      ),
    ).toEqual({ x: 0, y: -10 });

    // maxStep <= 0 / 영방향 / 비유한 입력 → current 유지
    expect(stepOutsidePlayerCircle({ x: 60, y: -10 }, { x: -1, y: 0 }, 0, HURTBOX, 18)).toEqual({
      x: 60,
      y: -10,
    });
    expect(stepOutsidePlayerCircle({ x: 60, y: -10 }, { x: 0, y: 0 }, 10, HURTBOX, 18)).toEqual({
      x: 60,
      y: -10,
    });
    expect(
      stepOutsidePlayerCircle({ x: 60, y: -10 }, { x: Number.NaN, y: 0 }, 10, HURTBOX, 18),
    ).toEqual({ x: 60, y: -10 });
  });

  it('실데이터 접촉 추격 5종 × 16방향에서 외곽 정지·미끄러짐 0·접촉 피해 100% 성립한다', () => {
    const contactIds = ['dalgyal', 'cheonyeo', 'jangsanbeom', 'dokkaebi', 'eodukshini'];
    const hurtbox: HurtboxCircle = {
      centerX: 0,
      centerY: PLAYER_DATA.hurtboxOffsetY,
      radius: PLAYER_DATA.hurtboxRadius,
    };
    const dt = 1 / 60;

    for (const id of contactIds) {
      const enemy = ENEMIES.find((e) => e.id === id);
      expect(enemy, `enemies.json에 '${id}'가 없다`).toBeDefined();
      if (!enemy) continue;
      const stopDist = playerStopDistance(hurtbox.radius, enemy.collisionRadius);

      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI * 2) / 16;
        let pos: Vec2 = {
          x: hurtbox.centerX + Math.cos(angle) * 260,
          y: hurtbox.centerY + Math.sin(angle) * 260,
        };
        let arrivedPos: Vec2 | null = null;
        let elapsed = 0;

        for (let frame = 0; frame < 240; frame++) {
          elapsed += dt;
          const toCenter = { x: hurtbox.centerX - pos.x, y: hurtbox.centerY - pos.y };
          const dir =
            enemy.movement === 'zigzag'
              ? zigzagDirection(
                  toCenter,
                  elapsed,
                  enemy.moveParams?.zigzagAmplitude ?? 0,
                  enemy.moveParams?.zigzagPeriod ?? 0,
                )
              : toCenter;
          const next = stepOutsidePlayerCircle(
            pos,
            dir,
            enemy.speed * dt,
            hurtbox,
            enemy.collisionRadius,
          );
          if (arrivedPos !== null) {
            expect(next, `${id} dir#${i} 정지 후 미끄러짐/진동 발생`).toEqual(arrivedPos);
          } else if (next.x === pos.x && next.y === pos.y) {
            arrivedPos = { ...pos };
          }
          pos = next;
        }

        expect(
          arrivedPos,
          `${id} dir#${i}가 240프레임 안에 외곽 정지에 도달하지 못했다`,
        ).not.toBeNull();
        const dist = Math.hypot(pos.x - hurtbox.centerX, pos.y - hurtbox.centerY);
        expect(dist, `${id} dir#${i} 정지 거리`).toBeCloseTo(stopDist, 3);
        expect(
          circleIntersectsCircle(
            pos.x,
            pos.y,
            enemy.collisionRadius,
            hurtbox.centerX,
            hurtbox.centerY,
            hurtbox.radius,
          ),
          `${id} dir#${i} 정지 좌표에서 접촉 피해가 발생해야 한다`,
        ).toBe(true);
      }
    }
  });

  it('hurtboxOffsetY=0 기준 melee_sweep(geuseundae)은 360° 모든 방향에서 정지 거리(58) <= 사거리(60)이며 stepToward로 정상 진입한다', () => {
    const geuseundae = ENEMIES.find((e) => e.id === 'geuseundae');
    expect(geuseundae).toBeDefined();
    if (!geuseundae) return;
    const range = geuseundae.attack?.melee?.range ?? 0;
    const hurtbox: HurtboxCircle = {
      centerX: 0,
      centerY: PLAYER_DATA.hurtboxOffsetY,
      radius: PLAYER_DATA.hurtboxRadius,
    };
    const stopDist = playerStopDistance(hurtbox.radius, geuseundae.collisionRadius);
    // 판정 원 중심이 (0, 0)으로 통일되어 아래쪽 포함 전 방향에서 stopDist(58) <= range(60).
    expect(hurtbox.centerY).toBe(0);
    expect(Math.abs(hurtbox.centerY) + stopDist).toBeLessThanOrEqual(range);

    // stepToward로 플레이어 원점을 향해 접근해도 melee.range(60) 이내로 정상 진입한다.
    let pos: Vec2 = { x: 0, y: -120 };
    const dt = 1 / 60;
    for (let frame = 0; frame < 60; frame++) {
      pos = stepToward(pos, { x: 0, y: 0 }, geuseundae.speed * dt);
      if (Math.hypot(pos.x, pos.y) <= range) break;
    }
    expect(Math.hypot(pos.x, pos.y)).toBeLessThanOrEqual(range);
  });
});

// ────────────────────────────── 목표 접근 스텝 (F200) ──────────────────────────────

describe('MovementLogic — 목표 접근 스텝(stepToward)', () => {
  it('maxStep < dist일 때 목표 방향으로 정확히 maxStep만큼 이동한다', () => {
    const axial = stepToward({ x: 100, y: 0 }, { x: 0, y: 0 }, 15);
    expect(axial.x).toBeCloseTo(85);
    expect(axial.y).toBeCloseTo(0);

    const diagonal = stepToward({ x: 3, y: 4 }, { x: 0, y: 0 }, 2.5);
    expect(diagonal.x).toBeCloseTo(1.5);
    expect(diagonal.y).toBeCloseTo(2);
  });

  it('maxStep >= dist일 때 목표를 지나치지 않고 정확히 target에 착지한다', () => {
    const exact = stepToward({ x: 4, y: 0 }, { x: 0, y: 0 }, 4);
    expect(exact).toEqual({ x: 0, y: 0 });

    const overshoot = stepToward({ x: 1.5, y: -2.0 }, { x: 0, y: 0 }, 4.67);
    expect(overshoot).toEqual({ x: 0, y: 0 });

    const nonOrigin = stepToward({ x: 10, y: 20 }, { x: 11, y: 19 }, 5);
    expect(nonOrigin).toEqual({ x: 11, y: 19 });
  });

  it('이미 목표 좌표(dist === 0)에 있으면 동일 좌표를 반환한다', () => {
    expect(stepToward({ x: 12.5, y: -3.25 }, { x: 12.5, y: -3.25 }, 10)).toEqual({
      x: 12.5,
      y: -3.25,
    });
  });

  it.each([
    ['maxStep === 0', { x: 10, y: 0 }, { x: 0, y: 0 }, 0],
    ['maxStep < 0', { x: 10, y: 0 }, { x: 0, y: 0 }, -5],
    ['maxStep === NaN', { x: 10, y: 0 }, { x: 0, y: 0 }, Number.NaN],
    ['maxStep === Infinity', { x: 10, y: 0 }, { x: 0, y: 0 }, Number.POSITIVE_INFINITY],
    ['current 비유한', { x: Number.NaN, y: 2 }, { x: 0, y: 0 }, 5],
    ['target 비유한', { x: 10, y: 2 }, { x: Number.POSITIVE_INFINITY, y: 0 }, 5],
  ])('%s 입력이면 current를 그대로 반환한다', (_label, current, target, maxStep) => {
    const next = stepToward(current, target, maxStep);
    if (Number.isNaN(current.x)) {
      expect(Number.isNaN(next.x)).toBe(true);
    } else {
      expect(next.x).toBe(current.x);
    }
    expect(next.y).toBe(current.y);
  });

  it.each([
    ['dalgyal', 1 / 60],
    ['dalgyal', 1 / 30],
    ['dalgyal', 0.2],
    ['jangsanbeom', 1 / 60],
    ['jangsanbeom', 1 / 30],
    ['jangsanbeom', 0.2],
  ])('%s 추격 시 dt=%s에서 반대 부호 진동 없이 (0, 0)에 정지한다', (enemyId, dt) => {
    const enemy = ENEMIES.find((e) => e.id === enemyId);
    expect(enemy, `enemies.json에 '${enemyId}'가 없다`).toBeDefined();
    const speed = enemy?.speed ?? 0;
    expect(speed).toBeGreaterThan(0);

    const target: Vec2 = { x: 0, y: 0 };
    let pos: Vec2 = { x: 10, y: 0 };
    let arrived = false;

    for (let frame = 0; frame < 120; frame++) {
      pos = stepToward(pos, target, speed * dt);
      expect(pos.x).toBeGreaterThanOrEqual(0);
      expect(pos.y).toBe(0);
      if (pos.x === 0 && pos.y === 0) {
        arrived = true;
      } else {
        expect(arrived, '도달 뒤 다시 목표로 이동하면 안 된다').toBe(false);
      }
    }

    expect(arrived).toBe(true);
    expect(pos).toEqual(target);
  });
});

// ────────────────────────────── 데이터 sanity (백로그 D2 선반영) ──────────────────────────────

/** S1 신규 적 2종과 그 이동·파라미터 정합. 필드 "존재"가 아니라 수치 유효성을 단언한다. */
describe('적 이동 S1 — 신규 2종 데이터 정합', () => {
  it('eodukshini: movement=zigzag, zigzagPeriod>0(분모 0=NaN 차단)·amplitude>=0', () => {
    const e = ENEMIES.find((x) => x.id === 'eodukshini');
    expect(e, "enemies.json에 'eodukshini'가 없다").toBeDefined();
    expect(e?.movement).toBe('zigzag');
    expect(e?.moveParams?.zigzagPeriod ?? 0).toBeGreaterThan(0);
    expect(e?.moveParams?.zigzagAmplitude ?? -1).toBeGreaterThanOrEqual(0);
  });

  it('bulgasari: movement=lunge, lunge 파라미터가 전부 유효(분모·정규화 값 >0)', () => {
    const e = ENEMIES.find((x) => x.id === 'bulgasari');
    expect(e, "enemies.json에 'bulgasari'가 없다").toBeDefined();
    expect(e?.movement).toBe('lunge');
    const mp = e?.moveParams ?? {};
    expect(mp.lungeRange ?? 0).toBeGreaterThan(0);
    expect(mp.lungeWindup ?? 0).toBeGreaterThan(0);
    expect(mp.lungeSpeed ?? 0).toBeGreaterThan(0);
    expect(mp.lungeDuration ?? 0).toBeGreaterThan(0);
    expect(mp.lungeCooldown ?? -1).toBeGreaterThanOrEqual(0);
  });
});

/** spawn-table.json의 모든 구간에서 참조되는 enemyId 집합. */
function referencedSpawnIds(): Set<string> {
  const referenced = new Set<string>();
  for (const entry of SPAWN_TABLE) {
    for (const id of Object.keys(entry.weights)) referenced.add(id);
  }
  return referenced;
}

describe('적 이동 S1 — 스폰 테이블 무결성', () => {
  it('spawn-table.json이 참조하는 모든 enemyId가 enemies.json에 존재한다', () => {
    const known = new Set(ENEMIES.map((e) => e.id));
    const missing = [...referencedSpawnIds()].filter((id) => !known.has(id));
    expect(missing, `enemies.json에 없는 스폰 id: ${missing.join(', ')}`).toEqual([]);
  });

  it('신규 2종(어둑시니·불가사리)이 spawn-table에 편입돼 실제 스폰된다', () => {
    const referenced = referencedSpawnIds();
    const unspawnable = ['eodukshini', 'bulgasari'].filter((id) => !referenced.has(id));
    expect(unspawnable, `어느 웨이브에서도 스폰되지 않는 적: ${unspawnable.join(', ')}`).toEqual(
      [],
    );
  });
});

// ────────────────────────────── Enemy.prefab 무결성 계약 (F201a) ──────────────────────────────

interface PrefabRef {
  __id__?: number;
}

interface PrefabEntry {
  __type__?: string;
  _name?: string;
  _components?: PrefabRef[];
  _children?: PrefabRef[];
  spCrystalPrefab?: { __uuid__?: string };
  [key: string]: unknown;
}

describe('Enemy.prefab — 바닥 마커 제거 및 참조 무결성', () => {
  it('LungeMarker·MeleeConeMarker 노드와 바인딩이 없고 모든 __id__ 참조가 유효하다', () => {
    const prefab = readJson<PrefabEntry[]>('game/assets/prefabs/Enemy.prefab');
    const names = prefab.map((entry) => entry._name);
    expect(names).not.toContain('LungeMarker');
    expect(names).not.toContain('MeleeConeMarker');

    const controller = prefab.find((entry) => entry.__type__ === 'd76cfWqLxFJmLZuNm2oVJRU');
    expect(controller).toBeDefined();
    expect('lungeMarker' in (controller ?? {})).toBe(false);
    expect('meleeConeMarker' in (controller ?? {})).toBe(false);
    expect(controller?.spCrystalPrefab?.__uuid__).toBe('cd4dfe64-c868-4db0-a325-b717cd0fecb1');

    const root = prefab.find((entry) => entry.__type__ === 'cc.Node' && entry._name === 'Enemy');
    expect(root).toBeDefined();
    expect(root?._children).toEqual([]);
    expect(root?._components?.length).toBe(3);

    const checkIds = (value: unknown): void => {
      if (Array.isArray(value)) {
        for (const item of value) checkIds(item);
        return;
      }
      if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        if ('__id__' in record) {
          const id = record.__id__;
          expect(typeof id).toBe('number');
          expect(id as number).toBeGreaterThanOrEqual(0);
          expect(id as number).toBeLessThan(prefab.length);
        }
        for (const child of Object.values(record)) checkIds(child);
      }
    };
    checkIds(prefab);
  });
});
