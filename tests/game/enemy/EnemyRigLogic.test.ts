import { describe, expect, it } from 'vitest';
import {
  createZeroPose,
  DUEOK_RIG,
  type EnemyRigPose,
  evalBulgasariPose,
  evalCheonyeoPose,
  evalDalgyalPose,
  evalDokkaebiPose,
  evalDueokshiniPose,
  evalGeuseundaePose,
  evalKumihoPose,
  isTwoPartRigKind,
  phaseOffsetFromSpawnId,
  RIG_FACING_DEADZONE,
  resolveFacing,
  resolveRigFacing,
  rigActionDurationSec,
  rigKindForEnemy,
  toCocosAngleZ,
} from '../../../game/assets/scripts/logic/enemy/EnemyRigLogic';
import { LungeState } from '../../../game/assets/scripts/logic/enemy/MovementLogic';

describe('rigKindForEnemy — 7종 리그 분류', () => {
  it.each([
    'cheonyeo',
    'dueokshini',
    'dalgyal',
    'dokkaebi',
    'bulgasari',
    'kumiho',
    'geuseundae',
  ])('지원 대상 7종(%s)을 각 리그 종류로 분류한다', (enemyId) => {
    expect(rigKindForEnemy(enemyId)).toBe(enemyId);
  });

  it.each([
    'jangsanbeom',
    'eodukshini',
    'imugi',
    'mulgwisin',
    'yacha',
    '',
    'unknown',
  ])('미지원 적(%s)은 none으로 분류해 기존 사각형 경로를 유지한다', (enemyId) => {
    expect(rigKindForEnemy(enemyId)).toBe('none');
  });
});

describe('isTwoPartRigKind · rigActionDurationSec — 2조각 및 액션 지속시간 계약', () => {
  it.each([
    'dueokshini',
    'dokkaebi',
    'geuseundae',
  ] as const)('2조각 리그 대상(%s)은 true를 반환한다', (kind) => {
    expect(isTwoPartRigKind(kind)).toBe(true);
  });

  it.each([
    'none',
    'cheonyeo',
    'dalgyal',
    'bulgasari',
    'kumiho',
  ] as const)('비-2조각 리그 대상(%s)은 false를 반환한다', (kind) => {
    expect(isTwoPartRigKind(kind)).toBe(false);
  });

  it('종별 액션 지속시간 계약을 반환한다', () => {
    expect(rigActionDurationSec('dueokshini')).toBeCloseTo(0.54, 5);
    expect(rigActionDurationSec('geuseundae')).toBeCloseTo(0.42, 5);
    expect(rigActionDurationSec('kumiho')).toBeCloseTo(0.22, 5);
    expect(rigActionDurationSec('dokkaebi')).toBe(0);
    expect(rigActionDurationSec('bulgasari')).toBe(0);
    expect(rigActionDurationSec('dalgyal')).toBe(0);
    expect(rigActionDurationSec('cheonyeo')).toBe(0);
    expect(rigActionDurationSec('none')).toBe(0);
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

describe('resolveRigFacing — 플레이어 상대 거리와 공격·돌진 잠금 단위 벡터 분리', () => {
  it('데드존 상수 계약을 따른다', () => {
    expect(RIG_FACING_DEADZONE.targetDxPx).toBe(1);
    expect(RIG_FACING_DEADZONE.lockDirX).toBe(0.02);
  });

  it.each([
    'dueokshini',
    'geuseundae',
    'bulgasari',
    'kumiho',
  ] as const)('잠금 대상(%s)이 잠긴 상태일 때는 정규화 lockDirX([-1, 1])와 0.02 데드존으로 방향을 교정한다', (kind) => {
    expect(resolveRigFacing(kind, 50, -0.5, true, 1)).toBe(-1);
    expect(resolveRigFacing(kind, -50, 0.05, true, -1)).toBe(1);
    expect(resolveRigFacing(kind, 50, -1, true, 1)).toBe(-1);
    expect(resolveRigFacing(kind, -50, 0.01, true, 1)).toBe(1);
    expect(resolveRigFacing(kind, 50, -0.01, true, -1)).toBe(-1);
  });

  it.each([
    'dueokshini',
    'geuseundae',
    'bulgasari',
    'kumiho',
  ] as const)('잠금 대상(%s)도 비잠금 상태(예: 불가사리 Cooldown)에서는 toPlayerDx와 1px 데드존을 사용한다', (kind) => {
    expect(resolveRigFacing(kind, -15, 0.9, false, 1)).toBe(-1);
    expect(resolveRigFacing(kind, 0.5, -0.9, false, -1)).toBe(-1);
  });

  it.each([
    'cheonyeo',
    'dalgyal',
    'dokkaebi',
  ] as const)('접촉 추격 3종(%s)은 attackLocked=true여도 toPlayerDx와 1px 데드존으로 반전한다', (kind) => {
    expect(resolveRigFacing(kind, -2, 0.9, true, 1)).toBe(-1);
    expect(resolveRigFacing(kind, 0.8, -0.9, true, -1)).toBe(-1);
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

describe('evalDueokshiniPose — 두억시니 안 A 하향 팔·이동·예고·내려찍기·복귀', () => {
  it('스윙 구간 상수가 0.54s와 안 A 하향 각도(+24° / -128° / +62° CW) 계약을 따른다', () => {
    expect(DUEOK_RIG.swingDurations.hit).toBeCloseTo(0.11, 5);
    expect(DUEOK_RIG.swingDurations.hold).toBeCloseTo(0.09, 5);
    expect(DUEOK_RIG.swingDurations.back).toBeCloseTo(0.34, 5);
    expect(DUEOK_RIG.armRestCw).toBe(24);
    expect(DUEOK_RIG.armWindCw).toBe(-128);
    expect(DUEOK_RIG.armHitCw).toBe(62);
    expect(DUEOK_RIG.stepTiltDeg).toBe(1);
  });

  it('이동 중 stepTilt가 0.4s마다 좌우 ±1° 꺾임, 전방 5px·상향 3px 쏠림, 팔 +24°∓7° 흔듦을 만든다', () => {
    const out = createZeroPose();

    evalDueokshiniPose(0.045, true, 0, -1, 0, out);
    expect(out.offsetX).toBeCloseTo(5, 4);
    expect(out.offsetY).toBeCloseTo(3, 4);

    // 턴 종료 후(inS = 0.2, cyc = 0 → sign = +1): 몸 +1° CW(-1° CCW), 팔 24 - 7 = +17° CW(-17° CCW)
    evalDueokshiniPose(0.2, true, 0, -1, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(-1, 5);
    expect(out.partAngleZ).toBeCloseTo(-17, 5);
    expect(out.offsetX).toBe(0);
    expect(out.offsetY).toBe(0);

    // 다음 스텝(cyc = 1, t = 0.6 → sign = -1): 몸 -1° CW(+1° CCW), 팔 24 + 7 = +31° CW(-31° CCW)
    evalDueokshiniPose(0.6, true, 0, -1, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(1, 5);
    expect(out.partAngleZ).toBeCloseTo(-31, 5);
  });

  it('예고(telegraphProgress 0→1) 동안 팔을 +24°→-128° CW로 들어올리고 몸통을 뒤로 11° 젖히며 3px 웅크린다', () => {
    const out = createZeroPose();

    evalDueokshiniPose(0, false, 0.5, -1, 0, out);
    // e = 0.25 → armCw = 24 + (-128 - 24) * 0.25 = -14° CW → +14° CCW
    expect(out.offsetY).toBeCloseTo(-0.75, 5);
    expect(out.bodyAngleZ).toBeCloseTo(2.75, 5);
    expect(out.partAngleZ).toBeCloseTo(14, 5);

    evalDueokshiniPose(0, false, 1, -1, 0, out);
    expect(out.offsetY).toBeCloseTo(-3, 5);
    expect(out.bodyAngleZ).toBeCloseTo(11, 5);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armWindCw, 5);
  });

  it('스윙(0→0.54s) 동안 내려찍기(hit) → 유지(hold) → 복귀(back)를 거쳐 안 A 대기(+24° CW)로 돌아온다', () => {
    const out = createZeroPose();

    evalDueokshiniPose(0, false, 0, 0, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armWindCw, 5);
    expect(out.bodyAngleZ).toBeCloseTo(11, 5);
    expect(out.offsetY).toBeCloseTo(-3, 5);
    expect(out.offsetX).toBeCloseTo(0, 5);

    evalDueokshiniPose(0, false, 0, 0.15, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armHitCw, 5);
    expect(out.bodyAngleZ).toBeCloseTo(-12, 5);
    expect(out.offsetX).toBeCloseTo(8, 5);
    expect(out.offsetY).toBeCloseTo(0, 5);

    evalDueokshiniPose(0, false, 0, 0.5399, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-DUEOK_RIG.armRestCw, 1);
    expect(out.bodyAngleZ).toBeCloseTo(0, 1);
    expect(out.offsetX).toBeCloseTo(0, 1);
  });

  it('대기 상태(t=0, moving=false)에서는 안 A 휴식 팔 각도(+24° CW)와 기준 스케일(1, 1)을 유지한다', () => {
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

describe('evalDalgyalPose — 달걀귀신 통통 뜀·접촉 박치기·피격 반동', () => {
  it('이동 중에는 walkTilt 5.0° 기준의 전방 기울임과 탄성 상하 뜀(+4.0px)을 만든다', () => {
    const out = createZeroPose();
    const res = evalDalgyalPose(0, true, false, 0, out);
    expect(res).toBe(out);
    expect(out.offsetX).toBe(0);
    expect(out.offsetY).toBeCloseTo(0, 5);
    expect(out.bodyAngleZ).toBeCloseTo(-5, 5);
    expect(out.partAngleZ).toBe(0);

    // sin(t * 11) = 1 정점에서 최대 상향 4px 및 스쿼시
    evalDalgyalPose(Math.PI / 22, true, false, 0, out);
    expect(out.offsetY).toBeCloseTo(4, 4);
    expect(out.bodyAngleZ).toBeCloseTo(-8.25, 4);
    expect(out.scaleX).toBeCloseTo(0.94, 4);
    expect(out.scaleY).toBeCloseTo(1.07, 4);
  });

  it('접촉 박치기(0.42s 주기)가 이동보다 우선하며 앞 18% 정점 후 휴지 구간에서 복귀한다', () => {
    const out = createZeroPose();
    const period = 0.42;
    const peakTime = period * 0.18 - 1e-6;

    evalDalgyalPose(peakTime, true, true, 0, out);
    expect(out.offsetX).toBeCloseTo(4.5, 3);
    expect(out.bodyAngleZ).toBeCloseTo(-11, 2);
    expect(out.scaleX).toBeCloseTo(1.08, 3);
    expect(out.scaleY).toBeCloseTo(0.94, 3);

    evalDalgyalPose(period * 0.6, true, true, 0, out);
    expect(out.offsetX).toBe(0);
    expect(out.bodyAngleZ).toBeCloseTo(-3, 5);
    expect(out.scaleX).toBeCloseTo(1, 5);
    expect(out.scaleY).toBeCloseTo(1, 5);
  });

  it('피격 플래시(flashRatio=1) 시 -9° CW(+9° CCW) 반동과 세로 늘어남을 더한다', () => {
    const normal = evalDalgyalPose(0, false, false, 0, createZeroPose());
    const hit = evalDalgyalPose(0, false, false, 1, createZeroPose());

    expect(hit.bodyAngleZ - normal.bodyAngleZ).toBeCloseTo(9, 5);
    expect(hit.scaleX).toBeCloseTo(normal.scaleX - 0.06, 5);
    expect(hit.scaleY).toBeCloseTo(normal.scaleY + 0.05, 5);
  });

  it('비유한 입력에서도 모든 포즈 필드가 유한하다', () => {
    const out = evalDalgyalPose(
      Number.NaN,
      false,
      false,
      Number.POSITIVE_INFINITY,
      createZeroPose(),
    );
    for (const v of [
      out.offsetX,
      out.offsetY,
      out.bodyAngleZ,
      out.scaleX,
      out.scaleY,
      out.partAngleZ,
    ]) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('evalDokkaebiPose — 도깨비 2조각 stepTilt·방망이 내려찍기·피격 눌림', () => {
  it('이동 중 0.48s 주기 stepTilt로 ±1.5° 교대 꺾임, 전방 3px·상향 2.5px, 팔 +26°∓7°를 만든다', () => {
    const out = createZeroPose();
    const res = evalDokkaebiPose(0.055, true, false, 0, out);
    expect(res).toBe(out);
    expect(out.offsetX).toBeCloseTo(3, 3);
    expect(out.offsetY).toBeCloseTo(2.5, 3);

    evalDokkaebiPose(0.24, true, false, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(-1.5, 4);
    expect(out.partAngleZ).toBeCloseTo(-19, 4);

    evalDokkaebiPose(0.72, true, false, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(1.5, 4);
    expect(out.partAngleZ).toBeCloseTo(-33, 4);
  });

  it('접촉 시 1.20s 주기로 wind(+26°→-118°) → hit(-118°→+68°) → hold(+68°) → back → cooldown(+26°)을 돈다', () => {
    const out = createZeroPose();

    // hold 구간(0.34 + 0.11 = 0.45 ≤ t < 0.54): 팔 +68° CW(-68° CCW), 몸 +10° CW(-10° CCW), 전방 +6px
    evalDokkaebiPose(0.49, true, true, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-68, 4);
    expect(out.bodyAngleZ).toBeCloseTo(-10, 4);
    expect(out.offsetX).toBeCloseTo(6, 4);

    // cooldown 구간(0.86 ≤ t < 1.20): 대기 자세 복귀(+26° CW)
    evalDokkaebiPose(1.0, true, true, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-26, 4);
    expect(out.bodyAngleZ).toBeCloseTo(0, 4);
    expect(out.offsetX).toBe(0);
  });

  it('대기 및 피격 시 대기 팔(+26° CW)을 유지하고 피격 눌림(±0.06)에서 회전을 바꾸지 않는다', () => {
    const normal = evalDokkaebiPose(0, false, false, 0, createZeroPose());
    const hit = evalDokkaebiPose(0, false, false, 1, createZeroPose());

    expect(normal.partAngleZ).toBeCloseTo(-26, 5);
    expect(hit.bodyAngleZ).toBeCloseTo(normal.bodyAngleZ, 5);
    expect(hit.scaleX).toBeCloseTo(normal.scaleX + 0.06, 5);
    expect(hit.scaleY).toBeCloseTo(normal.scaleY - 0.06, 5);
  });
});

describe('evalBulgasariPose — 불가사리 윈드업 떨림·돌진·쿨다운 후퇴·추격', () => {
  it('Windup 중 telegraphProgress에 비례해 좌우 떨림(최대 ±2.5px)과 뒤 웅크림(-4° CW)을 적용한다', () => {
    const out = createZeroPose();
    const res = evalBulgasariPose(0.011, false, LungeState.Windup, 1, 0, out);
    expect(res).toBe(out);
    expect(Math.abs(out.offsetX)).toBeGreaterThan(0);
    expect(Math.abs(out.offsetX)).toBeLessThanOrEqual(2.5 + 1e-6);
    expect(out.bodyAngleZ).toBeCloseTo(4, 4);
    expect(out.scaleX).toBeCloseTo(1.06, 4);
    expect(out.scaleY).toBeCloseTo(0.93, 4);
  });

  it('Lunge 중에는 전방 돌진(+4px, +8° CW)과 전방 신장(1.09 / 0.93)을 유지한다', () => {
    const out = evalBulgasariPose(0, true, LungeState.Lunge, 0, 0, createZeroPose());
    expect(out.offsetX).toBeCloseTo(4, 5);
    expect(out.bodyAngleZ).toBeCloseTo(-8, 5);
    expect(out.scaleX).toBeCloseTo(1.09, 5);
    expect(out.scaleY).toBeCloseTo(0.93, 5);
  });

  it('Cooldown 중 이동하면 뒷걸음질 반동(-5° CW)을 보이고 정지하면 0° 대기로 안정된다', () => {
    const retreat = evalBulgasariPose(0.1, true, LungeState.Cooldown, 0, 0, createZeroPose());
    const idle = evalBulgasariPose(0.1, false, LungeState.Cooldown, 0, 0, createZeroPose());

    expect(retreat.bodyAngleZ).toBeCloseTo(5, 5);
    expect(retreat.offsetY).toBeGreaterThanOrEqual(0);
    expect(retreat.offsetY).toBeLessThanOrEqual(1.5 + 1e-6);
    expect(idle.bodyAngleZ).toBeCloseTo(0, 5);
  });

  it('Chase 이동 중 stepTilt(0.36s, ±2.0° CW)로 교대하며 피격 시 눌림(±0.05)을 적용한다', () => {
    const stepA = evalBulgasariPose(0.18, true, LungeState.Chase, 0, 0, createZeroPose());
    const stepB = evalBulgasariPose(0.54, true, LungeState.Chase, 0, 0, createZeroPose());
    const hit = evalBulgasariPose(0, false, LungeState.Chase, 0, 1, createZeroPose());
    const normal = evalBulgasariPose(0, false, LungeState.Chase, 0, 0, createZeroPose());

    expect(stepA.bodyAngleZ).toBeCloseTo(-2, 4);
    expect(stepB.bodyAngleZ).toBeCloseTo(2, 4);
    expect(hit.bodyAngleZ).toBeCloseTo(normal.bodyAngleZ, 5);
    expect(hit.scaleX).toBeCloseTo(normal.scaleX + 0.05, 5);
    expect(hit.scaleY).toBeCloseTo(normal.scaleY - 0.05, 5);
  });
});

describe('evalKumihoPose — 구미호 발사 반동·예고·이동·대기 우선순위', () => {
  it('발사 반동(0~0.22s)이 예고·이동보다 우선해 +5px·+6° CW·스쿼시를 적용한다', () => {
    const out = evalKumihoPose(0, true, 1, 0, 0, createZeroPose());
    expect(out.offsetX).toBeCloseTo(5, 5);
    expect(out.bodyAngleZ).toBeCloseTo(-6, 5);
    expect(out.scaleX).toBeCloseTo(1.06, 5);
    expect(out.scaleY).toBeCloseTo(0.95, 5);
  });

  it('예고 중에는 뒤로 웅크림(-3px, -2px, -7° CW)이 이동보다 우선한다', () => {
    const out = evalKumihoPose(0.1, true, 1, -1, 0, createZeroPose());
    expect(out.offsetX).toBeCloseTo(-3, 5);
    expect(out.offsetY).toBeCloseTo(-2, 5);
    expect(out.bodyAngleZ).toBeCloseTo(7, 5);
  });

  it('이동 중 전방 기울임(+3.5° CW)과 피격 반동(-8° CW, -0.05/+0.04)을 적용한다', () => {
    const moving = evalKumihoPose(0, true, 0, -1, 0, createZeroPose());
    expect(moving.bodyAngleZ).toBeCloseTo(-3.5, 5);

    const normal = evalKumihoPose(0, false, 0, -1, 0, createZeroPose());
    const hit = evalKumihoPose(0, false, 0, -1, 1, createZeroPose());
    expect(hit.bodyAngleZ - normal.bodyAngleZ).toBeCloseTo(8, 5);
    expect(hit.scaleX).toBeCloseTo(normal.scaleX - 0.05, 5);
    expect(hit.scaleY).toBeCloseTo(normal.scaleY + 0.04, 5);
  });
});

describe('evalGeuseundaePose — 재차의 2조각 빠른 할퀴기·예고·걷기·피격 눌림', () => {
  it('예고(telegraphProgress=1) 중 팔을 -58° CW로 당기고 몸을 -6° CW·-2px 웅크린다', () => {
    const out = evalGeuseundaePose(0, false, 1, -1, 0, createZeroPose());
    expect(out.partAngleZ).toBeCloseTo(58, 5);
    expect(out.bodyAngleZ).toBeCloseTo(6, 5);
    expect(out.offsetY).toBeCloseTo(-2, 5);
  });

  it('빠른 스윙(0.42s: hit 0.09 / hold 0.07 / back 0.26)으로 -58°→+42°→+4° CW를 거친다', () => {
    const out = createZeroPose();

    evalGeuseundaePose(0, false, 0, 0, 0, out);
    expect(out.partAngleZ).toBeCloseTo(58, 4);
    expect(out.bodyAngleZ).toBeCloseTo(6, 4);

    evalGeuseundaePose(0, false, 0, 0.12, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-42, 4);
    expect(out.bodyAngleZ).toBeCloseTo(-10, 4);
    expect(out.offsetX).toBeCloseTo(8, 4);

    evalGeuseundaePose(0, false, 0, 0.4199, 0, out);
    expect(out.partAngleZ).toBeCloseTo(-4, 1);
    expect(out.bodyAngleZ).toBeCloseTo(0, 1);
    expect(out.offsetX).toBeCloseTo(0, 1);
  });

  it('이동 중 0.4s 주기 stepTilt로 ±3.5° 교대 꺾임, 전방 4px·상향 2px, 팔 +4°∓7°를 만든다', () => {
    const out = createZeroPose();

    evalGeuseundaePose(0.045, true, 0, -1, 0, out);
    expect(out.offsetX).toBeCloseTo(4, 3);
    expect(out.offsetY).toBeCloseTo(2, 3);

    evalGeuseundaePose(0.2, true, 0, -1, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(-3.5, 4);
    expect(out.partAngleZ).toBeCloseTo(3, 4);

    evalGeuseundaePose(0.6, true, 0, -1, 0, out);
    expect(out.bodyAngleZ).toBeCloseTo(3.5, 4);
    expect(out.partAngleZ).toBeCloseTo(-11, 4);
  });

  it('대기 및 피격 시 대기 팔(+4° CW)을 유지하고 피격 눌림(±0.06)에서 회전을 바꾸지 않는다', () => {
    const normal = evalGeuseundaePose(0, false, 0, -1, 0, createZeroPose());
    const hit = evalGeuseundaePose(0, false, 0, -1, 1, createZeroPose());

    expect(normal.partAngleZ).toBeCloseTo(-4, 5);
    expect(hit.bodyAngleZ).toBeCloseTo(normal.bodyAngleZ, 5);
    expect(hit.scaleX).toBeCloseTo(normal.scaleX + 0.06, 5);
    expect(hit.scaleY).toBeCloseTo(normal.scaleY - 0.06, 5);
  });
});
