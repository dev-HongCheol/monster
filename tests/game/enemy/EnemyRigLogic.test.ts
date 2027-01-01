import { describe, expect, it } from 'vitest';
import {
  createZeroPose,
  DUEOK_RIG,
  type EnemyRigPose,
  evalCheonyeoPose,
  evalDueokshiniPose,
  phaseOffsetFromSpawnId,
  RIG_FACING_DEADZONE,
  resolveFacing,
  resolveRigFacing,
  rigKindForEnemy,
  toCocosAngleZ,
} from '../../../game/assets/scripts/logic/enemy/EnemyRigLogic';

describe('rigKindForEnemy — 파일럿 종 분류', () => {
  it('파일럿 2종(cheonyeo, dueokshini)을 각 리그 종류로 분류한다', () => {
    expect(rigKindForEnemy('cheonyeo')).toBe('cheonyeo');
    expect(rigKindForEnemy('dueokshini')).toBe('dueokshini');
  });

  it.each([
    'dalgyal',
    'dokkaebi',
    'jangsanbeom',
    'eodukshini',
    'bulgasari',
    'kumiho',
    'imugi',
    'mulgwisin',
    'yacha',
    'geuseundae',
    '',
    'unknown',
  ])('파일럿 외 적(%s)은 none으로 분류해 기존 사각형 경로를 유지한다', (enemyId) => {
    expect(rigKindForEnemy(enemyId)).toBe('none');
  });
});

describe('phaseOffsetFromSpawnId — 개체별 위상 분산', () => {
  it('유효한 spawnId마다 [0, 1) 범위의 결정적 위상을 반환한다', () => {
    const a = phaseOffsetFromSpawnId(1);
    const b = phaseOffsetFromSpawnId(2);
    const c = phaseOffsetFromSpawnId(3);
    const d = phaseOffsetFromSpawnId(4);

    for (const v of [a, b, c, d]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(phaseOffsetFromSpawnId(2)).toBe(b);
    expect(new Set([a, b, c, d]).size).toBe(4);
  });

  it('0·음수·비유한수 입력에서도 [0, 1) 유한값을 반환한다', () => {
    for (const input of [0, -1, -42, Number.NaN, Number.POSITIVE_INFINITY]) {
      const v = phaseOffsetFromSpawnId(input);
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('resolveFacing — 데드존 포함 좌우 반전 판정', () => {
  it('dx가 데드존을 넘으면 방향을 갱신한다', () => {
    expect(resolveFacing(5, -1)).toBe(1);
    expect(resolveFacing(-5, 1)).toBe(-1);
  });

  it('dx가 데드존(기본 1px) 이내이거나 NaN이면 기존 방향을 유지한다', () => {
    expect(resolveFacing(0, 1)).toBe(1);
    expect(resolveFacing(0, -1)).toBe(-1);
    expect(resolveFacing(1, -1)).toBe(-1);
    expect(resolveFacing(-1, 1)).toBe(1);
    expect(resolveFacing(0.5, -1)).toBe(-1);
    expect(resolveFacing(Number.NaN, -1)).toBe(-1);
  });

  it('사용자 지정 데드존을 존중하고 음수 데드존은 0으로 방어한다', () => {
    expect(resolveFacing(2, -1, 3)).toBe(-1);
    expect(resolveFacing(3.1, -1, 3)).toBe(1);
    expect(resolveFacing(0.1, -1, -5)).toBe(1);
  });
});

describe('resolveRigFacing — 플레이어 상대 거리와 공격 잠금 단위 벡터 분리', () => {
  it('데드존 상수 계약을 따른다', () => {
    expect(RIG_FACING_DEADZONE.targetDxPx).toBe(1);
    expect(RIG_FACING_DEADZONE.lockDirX).toBe(0.02);
  });

  it('두억시니 예고·스윙 중에는 정규화 lockDirX([-1, 1])로 방향을 교정한다', () => {
    expect(resolveRigFacing('dueokshini', 50, -0.5, true, 1)).toBe(-1);
    expect(resolveRigFacing('dueokshini', -50, 0.05, true, -1)).toBe(1);
    expect(resolveRigFacing('dueokshini', 50, -1, true, 1)).toBe(-1);
    // lockDirX가 전용 데드존(0.02) 안이면 기존 방향을 유지한다
    expect(resolveRigFacing('dueokshini', -50, 0.01, true, 1)).toBe(1);
    expect(resolveRigFacing('dueokshini', 50, -0.01, true, -1)).toBe(-1);
  });

  it('평소(비잠금)에는 플레이어 상대 거리(toPlayerDx, px)와 1px 데드존으로 반전한다', () => {
    expect(resolveRigFacing('dueokshini', -15, 0.9, false, 1)).toBe(-1);
    expect(resolveRigFacing('dueokshini', 0.5, -0.9, false, -1)).toBe(-1);
    expect(resolveRigFacing('cheonyeo', -2, 0.9, true, 1)).toBe(-1);
    expect(resolveRigFacing('cheonyeo', 0.8, -0.9, true, -1)).toBe(-1);
  });
});

describe('toCocosAngleZ — Canvas CW에서 Cocos CCW 각도 변환', () => {
  it('시계 방향 양수 각도를 Cocos 반시계 방향 음수로 뒤집는다', () => {
    expect(toCocosAngleZ(6)).toBe(-6);
    expect(toCocosAngleZ(-117)).toBe(117);
    expect(toCocosAngleZ(71)).toBe(-71);
  });

  it('0과 -0을 +0으로 정규화하고 비유한수는 0으로 방어한다', () => {
    expect(Object.is(toCocosAngleZ(0), 0)).toBe(true);
    expect(Object.is(toCocosAngleZ(-0), 0)).toBe(true);
    expect(toCocosAngleZ(Number.NaN)).toBe(0);
    expect(toCocosAngleZ(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('evalCheonyeoPose — 처녀귀신 부유·접촉 박치기·피격 반동', () => {
  it('이동 중에는 부유(±2.5px)와 전방 기울임(6° CW → -6° CCW)만 적용하고 박치기 오프셋은 0이다', () => {
    const out: EnemyRigPose = createZeroPose();
    const res = evalCheonyeoPose(0, false, 0, out);

    expect(res).toBe(out);
    expect(out.offsetX).toBe(0);
    expect(out.offsetY).toBeCloseTo(0, 5);
    expect(out.bodyAngleZ).toBeCloseTo(-6, 5);
    expect(out.scaleX).toBeCloseTo(1, 5);
    expect(out.scaleY).toBeCloseTo(1, 5);
    expect(out.partAngleZ).toBe(0);

    // sin(t * 4.5) = 1 지점에서 최대 부유 2.5px 도달
    evalCheonyeoPose(Math.PI / (2 * 4.5), false, 0, out);
    expect(out.offsetY).toBeCloseTo(2.5, 5);
    expect(out.offsetX).toBe(0);
  });

  it('접촉 중에는 0.45s 주기의 앞 16% 정점에서 5px 전진·추가 7° 숙임·스쿼시를 적용하고 42% 이후 0으로 복귀한다', () => {
    const out = createZeroPose();
    const period = 0.45;
    const peakTime = period * 0.16;

    // 직전 정점(k ≈ 1) 확인
    evalCheonyeoPose(peakTime - 1e-6, true, 0, out);
    expect(out.offsetX).toBeCloseTo(5, 3);
    expect(out.scaleX).toBeCloseTo(1.07, 3);
    expect(out.scaleY).toBeCloseTo(0.95, 3);
    // 기본 접촉 기울임(3.6° + sin(t*2.2)*1.8°)에 박치기 숙임 +7°가 더해져 Cocos CCW로 더 음수
    const expectedBaseTiltCw = 3.6 + Math.sin(peakTime * 2.2) * 1.8;
    expect(out.bodyAngleZ).toBeCloseTo(-(expectedBaseTiltCw + 7), 2);

    // 뒤 58% 휴지 구간(p = 0.6)에서는 박치기 오프셋·스쿼시 복귀
    evalCheonyeoPose(period * 0.6, true, 0, out);
    expect(out.offsetX).toBe(0);
    expect(out.scaleX).toBeCloseTo(1, 5);
    expect(out.scaleY).toBeCloseTo(1, 5);
  });

  it('피격 플래시(flashRatio=1) 시 뒤로 10° 젖히는 반동과 미세 스쿼시를 더한다', () => {
    const normal = evalCheonyeoPose(0, false, 0, createZeroPose());
    const hit = evalCheonyeoPose(0, false, 1, createZeroPose());

    // CW -10° 젖힘 = Cocos CCW +10° 변화
    expect(hit.bodyAngleZ - normal.bodyAngleZ).toBeCloseTo(10, 5);
    expect(hit.scaleX).toBeLessThan(normal.scaleX);
    expect(hit.scaleY).toBeGreaterThan(normal.scaleY);
  });
});

describe('evalDueokshiniPose — 두억시니 이동·예고·내려찍기·복귀', () => {
  it('스윙 구간 상수가 계획된 0.54s와 각도 계약을 따른다', () => {
    expect(DUEOK_RIG.swingDurations.hit).toBeCloseTo(0.11, 5);
    expect(DUEOK_RIG.swingDurations.hold).toBeCloseTo(0.09, 5);
    expect(DUEOK_RIG.swingDurations.back).toBeCloseTo(0.34, 5);
    expect(DUEOK_RIG.armRestCw).toBe(-15);
    expect(DUEOK_RIG.armWindCw).toBe(-117);
    expect(DUEOK_RIG.armHitCw).toBe(71);
    expect(DUEOK_RIG.stepTiltDeg).toBe(1);
  });

  it('이동 중 stepTilt가 0.4s마다 좌우 ±1° 꺾임과 턴 구간 전방 5px·상향 3px 쏠림을 만든다', () => {
    const out = createZeroPose();

    // 턴 중간(inS = 0.045 = turn / 2): sin(0.5*PI) = 1 → 전방 5px, 상향 3px
    evalDueokshiniPose(0.045, true, 0, -1, 0, out);
    expect(out.offsetX).toBeCloseTo(5, 4);
    expect(out.offsetY).toBeCloseTo(3, 4);

    // 턴 종료 후(inS = 0.2): 꺾임 유지(cyc=0 → +1° CW → -1° CCW), 쏠림은 0
    evalDueokshiniPose(0.2, true, 0, -1, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(-1, 5);
    expect(out.offsetX).toBe(0);
    expect(out.offsetY).toBe(0);

    // 다음 스텝(cyc=1, t=0.6): 반대 방향(-1° CW → +1° CCW)으로 교대
    evalDueokshiniPose(0.6, true, 0, -1, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(1, 5);
  });

  it('예고(telegraphProgress 0→1) 동안 팔을 -15°→-117° CW로 들어올리고 몸통을 뒤로 11° 젖히며 3px 웅크린다', () => {
    const out = createZeroPose();

    evalDueokshiniPose(0, false, 0.5, -1, 0, out);
    // e = 0.25
    expect(out.offsetY).toBeCloseTo(-0.75, 5);
    expect(out.bodyAngleZ).toBeCloseTo(2.75, 5);
    expect(out.partAngleZ).toBeCloseTo(15 + 102 * 0.25, 5);

    evalDueokshiniPose(0, false, 1, -1, 0, out);
    expect(out.offsetY).toBeCloseTo(-3, 5);
    expect(out.bodyAngleZ).toBeCloseTo(11, 5);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armWindCw, 5);
  });

  it('스윙(0→0.54s) 동안 내려찍기(hit) → 유지(hold) → 복귀(back)를 거쳐 원래 자세(-15° CW)로 돌아온다', () => {
    const out = createZeroPose();

    // 스윙 시작 직후(t = 0): 예고 끝자세(-117° CW, 몸통 -11° CW, 웅크림 -3px)에서 출발
    evalDueokshiniPose(0, false, 0, 0, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armWindCw, 5);
    expect(out.bodyAngleZ).toBeCloseTo(11, 5);
    expect(out.offsetY).toBeCloseTo(-3, 5);
    expect(out.offsetX).toBeCloseTo(0, 5);

    // 유지 구간(hit 0.11 ≤ t < 0.20): 팔 +71° CW(-71° CCW), 몸통 +12° CW(-12° CCW), 전방 쏠림 +8px
    evalDueokshiniPose(0, false, 0, 0.15, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armHitCw, 5);
    expect(out.bodyAngleZ).toBeCloseTo(-12, 5);
    expect(out.offsetX).toBeCloseTo(8, 5);
    expect(out.offsetY).toBeCloseTo(0, 5);

    // 복귀 끝 직전(t = 0.5399): 팔 -15° CW(+15° CCW), 몸통 0°, 쏠림 0px 근접
    evalDueokshiniPose(0, false, 0, 0.5399, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armRestCw, 1);
    expect(out.bodyAngleZ).toBeCloseTo(0, 1);
    expect(out.offsetX).toBeCloseTo(0, 1);
  });

  it('대기 상태(t=0, moving=false)에서는 휴식 팔 각도(-15° CW)와 기준 스케일(1, 1)을 유지한다', () => {
    const out = createZeroPose();
    const res = evalDueokshiniPose(0, false, 0, -1, 0, out);

    expect(res).toBe(out);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armRestCw, 5);
    expect(out.bodyAngleZ).toBeCloseTo(0, 5);
    expect(out.offsetX).toBe(0);
    expect(out.offsetY).toBeCloseTo(0, 5);
    expect(out.scaleX).toBe(1);
    expect(out.scaleY).toBe(1);
  });

  it('피격 플래시(flashRatio=1) 시 회전 반동 없이 눌림(scaleX 증가·scaleY 감소)만 적용한다', () => {
    const normal = evalDueokshiniPose(0, false, 0, -1, 0, createZeroPose());
    const hit = evalDueokshiniPose(0, false, 0, -1, 1, createZeroPose());

    expect(hit.bodyAngleZ).toBeCloseTo(normal.bodyAngleZ, 5);
    expect(hit.scaleX).toBeCloseTo(normal.scaleX + DUEOK_RIG.hitSquash.scaleX, 5);
    expect(hit.scaleY).toBeCloseTo(normal.scaleY - DUEOK_RIG.hitSquash.scaleY, 5);
  });
});
