import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { circleIntersectsCircle } from '../../../game/assets/scripts/logic/combat/HitboxLogic';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const PLAYER_DATA = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'game/assets/resources/data/player.json'), 'utf8'),
) as Record<string, unknown>;

/**
 * 플레이어 오프셋 원형 피해 히트박스 판정 순수 로직 및 데이터 계약
 * (docs/development/spec/game-combat.md §1·§3, 2026-12-31-f201a-enemy-stop-and-orbit-plan.md).
 *
 * 플레이어의 피해 히트박스 = 판정 원점 `(0, 0)`(`hurtboxOffsetY = 0`) 중심의 원(`hurtboxRadius = 34`).
 * 발밑 마법진 노출용 시각 오프셋은 `main.scene` `Player` 자식 노드 4개(`_lpos.y = +10`)가 담당한다.
 * 적·적 발사체는 원(중심 + 반지름)이며, `circleIntersectsCircle`은 접함
 * (거리 === ar + br)을 겹침으로 보지 않는다(`< (ar + br)²`).
 * 소비처 배선(EnemyController._checkContactDamage · EnemyProjectile._checkPlayerHit)은 수동 QA 대상이다.
 */

const PR = 34;
const POFFSET_Y = 0;

describe('circleIntersectsCircle — 원(적·발사체) 대 원(플레이어 피격 원)', () => {
  it('두 원의 중심이 일치하면 겹친다', () => {
    expect(circleIntersectsCircle(0, POFFSET_Y, 18, 0, POFFSET_Y, PR)).toBe(true);
  });

  it('두 원이 충분히 멀면 안 겹친다', () => {
    expect(circleIntersectsCircle(120, POFFSET_Y, 18, 0, POFFSET_Y, PR)).toBe(false);
  });

  it('정확히 접하면(거리 === ar + br) 겹침이 아니다', () => {
    expect(circleIntersectsCircle(PR + 18, POFFSET_Y, 18, 0, POFFSET_Y, PR)).toBe(false);
  });

  it('1px만 파고들면 겹친다', () => {
    expect(circleIntersectsCircle(PR + 18 - 1, POFFSET_Y, 18, 0, POFFSET_Y, PR)).toBe(true);
  });

  it('원점 (0, 0) 기준 상하(±34)·좌우(±34) 대칭 경계를 따른다', () => {
    const r = 10;
    // 상단 경계: +34
    expect(circleIntersectsCircle(0, PR + r, r, 0, POFFSET_Y, PR)).toBe(false);
    expect(circleIntersectsCircle(0, PR + r - 1, r, 0, POFFSET_Y, PR)).toBe(true);
    // 하단 경계: -34
    expect(circleIntersectsCircle(0, -PR - r, r, 0, POFFSET_Y, PR)).toBe(false);
    expect(circleIntersectsCircle(0, -PR - r + 1, r, 0, POFFSET_Y, PR)).toBe(true);
    // 좌우 경계: ±34
    expect(circleIntersectsCircle(PR + r, POFFSET_Y, r, 0, POFFSET_Y, PR)).toBe(false);
    expect(circleIntersectsCircle(-PR - r, POFFSET_Y, r, 0, POFFSET_Y, PR)).toBe(false);
    expect(circleIntersectsCircle(PR + r - 1, POFFSET_Y, r, 0, POFFSET_Y, PR)).toBe(true);
    expect(circleIntersectsCircle(-PR - r + 1, POFFSET_Y, r, 0, POFFSET_Y, PR)).toBe(true);
  });

  it('임의의 오프셋 중심 (0, -10)에서도 상단(+24)·하단(-44) 경계를 따른다', () => {
    const r = 10;
    expect(circleIntersectsCircle(0, 24 + r, r, 0, -10, PR)).toBe(false);
    expect(circleIntersectsCircle(0, 24 + r - 1, r, 0, -10, PR)).toBe(true);
    expect(circleIntersectsCircle(0, -44 - r, r, 0, -10, PR)).toBe(false);
    expect(circleIntersectsCircle(0, -44 - r + 1, r, 0, -10, PR)).toBe(true);
  });

  it('원 중심이 원점이 아닌 플레이어 위치에서도 동작한다', () => {
    expect(circleIntersectsCircle(100, 190, 8, 100, 200 + POFFSET_Y, PR)).toBe(true);
    expect(circleIntersectsCircle(100 + PR + 20, 190, 8, 100, 200 + POFFSET_Y, PR)).toBe(false);
  });

  it.each([
    ['a 반지름 음수', 0, 0, -1, 0, 0, 10],
    ['b 반지름 음수', 0, 0, 10, 0, 0, -1],
    ['두 반지름 모두 0', 0, 0, 0, 0, 0, 0],
    ['ax NaN', Number.NaN, 0, 10, 0, 0, 10],
    ['by Infinity', 0, 0, 10, 0, Number.POSITIVE_INFINITY, 10],
    ['ar NaN', 0, 0, Number.NaN, 0, 0, 10],
    ['br -Infinity', 0, 0, 10, 0, 0, Number.NEGATIVE_INFINITY],
  ])('%s 입력이면 false를 반환한다', (_label, ax, ay, ar, bx, by, br) => {
    expect(circleIntersectsCircle(ax, ay, ar, bx, by, br)).toBe(false);
  });
});

describe('player.json — 원형 피격 데이터 계약 (판정 중심 0, 0)', () => {
  it('hurtboxRadius·hurtboxOffsetY(0)·collisionRadius가 유효하고 구 AABB 필드가 없다', () => {
    expect(typeof PLAYER_DATA.hurtboxRadius).toBe('number');
    expect(PLAYER_DATA.hurtboxRadius as number).toBeGreaterThan(0);

    expect(typeof PLAYER_DATA.hurtboxOffsetY).toBe('number');
    expect(Number.isFinite(PLAYER_DATA.hurtboxOffsetY)).toBe(true);
    // 판정 기준점은 (0, 0) 단일화 — 시각 오프셋은 main.scene Player 자식 노드가 담당한다.
    expect(PLAYER_DATA.hurtboxOffsetY).toBe(0);

    expect(typeof PLAYER_DATA.collisionRadius).toBe('number');
    expect(PLAYER_DATA.collisionRadius as number).toBeGreaterThan(0);

    expect('hurtboxHalfWidth' in PLAYER_DATA).toBe(false);
    expect('hurtboxHalfHeight' in PLAYER_DATA).toBe(false);
  });
});
