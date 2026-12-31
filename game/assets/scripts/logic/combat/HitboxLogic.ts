// 플레이어 오프셋 원형 피해 히트박스 판정 순수 로직 (docs/development/spec/game-combat.md §1).
// cc import 없이 평면 좌표·반지름만 다뤄 결정적으로 테스트한다. 플레이어(발밑 쪽 Y 오프셋을 둔 원)와
// 적·적 발사체(원) 모두 같은 원 대 원 교차 판정을 공유한다.

/**
 * 두 원(중심 ax,ay · 반지름 ar / 중심 bx,by · 반지름 br)이 겹치는지 판정한다.
 * 중심 간 제곱거리가 (ar + br)²보다 **작으면** 겹침이다 — 정확히 접한 상태(거리 === ar + br)는
 * 겹침이 아니다. 이 경계 규약은 `MovementLogic.PLAYER_CONTACT_OVERLAP_PX`와 맞물려 외곽 정지 시
 * 접촉 피해가 100% 발생하도록 보장한다.
 * 비유한 값이나 음수 반지름, 합이 0 이하인 퇴화 입력은 false로 차단한다.
 * @param ax 첫 번째 원 중심 x (px)
 * @param ay 첫 번째 원 중심 y (px)
 * @param ar 첫 번째 원 반지름 (px, 0 이상)
 * @param bx 두 번째 원 중심 x (px)
 * @param by 두 번째 원 중심 y (px)
 * @param br 두 번째 원 반지름 (px, 0 이상)
 * @returns 두 원이 겹치면 true
 */
export function circleIntersectsCircle(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  if (
    !Number.isFinite(ax) ||
    !Number.isFinite(ay) ||
    !Number.isFinite(ar) ||
    !Number.isFinite(bx) ||
    !Number.isFinite(by) ||
    !Number.isFinite(br) ||
    ar < 0 ||
    br < 0
  ) {
    return false;
  }
  const sum = ar + br;
  if (sum <= 0) return false;
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy < sum * sum;
}
