import { registerLabBridge } from '../../logic/shared/LabPort';
import { createCoreLabBridge } from '../../systems/LabRuntime';

/**
 * 실험실 코어 브리지를 본편 포트(`LabPort`)에 등록한다.
 *
 * Cocos Creator 3.8은 모든 일반 스크립트(`prerequisite-imports`)를 씬의 `onLoad()`보다 먼저
 * 로드·평가하므로, `@ccclass`나 씬 노드 없이도 이 파일이 빌드에 포함되면 실험실 구현이 자동
 * 등록된다. 미등록 상태에서는 본편 6개 파일이 `NOOP_LAB_BRIDGE`로 동작한다. 다만 `SpellCaster`의
 * 직접 참조와 `systems/LabRuntime.ts`의 위치가 아직 남아 있으므로, 공개 빌드(`F137`)에서 실험실
 * 폴더 전체를 제외하려면 후속 분리(`F153b`)를 먼저 마쳐야 한다.
 */
export function bootstrapLab(): void {
  registerLabBridge(createCoreLabBridge());
}

bootstrapLab();
