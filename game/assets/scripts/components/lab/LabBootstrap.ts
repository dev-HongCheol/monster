import { registerLabBridge } from '../../logic/shared/LabPort';
import { createCoreLabBridge } from '../../systems/LabRuntime';

/**
 * 실험실 코어 브리지를 본편 포트(`LabPort`)에 등록한다.
 *
 * Cocos Creator 3.8은 모든 일반 스크립트(`prerequisite-imports`)를 씬의 `onLoad()`보다 먼저
 * 로드·평가하므로, `@ccclass`나 씬 노드 없이도 이 파일이 빌드에 포함되면 실험실 구현이 자동
 * 등록된다. 반대로 공개 빌드(`F137`)에서 실험실 폴더를 제외하면 이 파일도 함께 빠져 본편은
 * `NOOP_LAB_BRIDGE`로만 컴파일·동작한다.
 */
export function bootstrapLab(): void {
  registerLabBridge(createCoreLabBridge());
}

bootstrapLab();
