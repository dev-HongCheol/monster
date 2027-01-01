import { _decorator, SpriteFrame } from 'cc';

const { ccclass, property } = _decorator;

/**
 * F206b 핵심 적 5종(달걀귀신·도깨비·불가사리·구미호·재차의)의 SpriteFrame 묶음.
 * EnemyController 본문 파일 크기 증가와 기존 3슬롯 직렬화 변경을 피하려고 별도 직렬화 클래스로 분리한다.
 */
@ccclass('EnemyRigSpriteSet')
export class EnemyRigSpriteSet {
  /** 달걀귀신 1조각 SpriteFrame */
  @property(SpriteFrame) dalgyalIdle: SpriteFrame | null = null;
  /** 도깨비 몸통 SpriteFrame */
  @property(SpriteFrame) dokkaebiBody: SpriteFrame | null = null;
  /** 도깨비 앞팔+방망이 SpriteFrame */
  @property(SpriteFrame) dokkaebiArm: SpriteFrame | null = null;
  /** 불가사리 1조각 SpriteFrame */
  @property(SpriteFrame) bulgasariIdle: SpriteFrame | null = null;
  /** 구미호 1조각 SpriteFrame */
  @property(SpriteFrame) kumihoIdle: SpriteFrame | null = null;
  /** 재차의(geuseundae 자리) 몸통 SpriteFrame */
  @property(SpriteFrame) geuseundaeBody: SpriteFrame | null = null;
  /** 재차의(geuseundae 자리) 짧은 앞팔 SpriteFrame */
  @property(SpriteFrame) geuseundaeArm: SpriteFrame | null = null;
}
