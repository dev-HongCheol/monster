import { Node, Prefab } from 'cc';
import { createLabBridge, type ILabCasterAdapter } from '../../logic/lab/LabRuntime';
import { type ILabVfxSink, registerLabBridge } from '../../logic/shared/LabPort';
import { FontProbe } from './FontProbe';
import { LabVfxSink } from './LabVfxSink';
import { StatusVfxOverlay } from './StatusVfxOverlay';
import { VfxFactory } from './VfxFactory';
import { VfxLab } from './VfxLab';

/**
 * 실험실 컴포넌트 부착을 담당하는 Cocos 엔진 어댑터.
 * 본편(`SpellCaster`)에서 넘어온 `unknown` 호스트 참조를 런타임 타입 가드로 확인한 뒤에만
 * 실험실 컴포넌트를 붙인다.
 */
function createCocosLabCasterAdapter(): ILabCasterAdapter {
  return {
    /** Cocos `Node`인지 확인한 뒤 `FontProbe` 컴포넌트를 붙인다. */
    mountFontProbe(casterNode) {
      if (!(casterNode instanceof Node)) return;
      casterNode.addComponent(FontProbe);
    },
    /** Cocos `Node`·`Prefab` 타입을 확인한 뒤 `VfxLab`을 붙이고 비교 호스트를 넘긴다. */
    mountVfxLab(host) {
      if (!(host.casterNode instanceof Node)) return;
      const bulletParent = host.bulletParent instanceof Node ? host.bulletParent : null;
      // 비교판의 「현재」 칸은 지금 게임의 프리팹을 그대로 띄워야 비교가 되므로 호스트 연결을 넘긴다.
      host.casterNode.addComponent(VfxLab).compareHost = {
        prefabs: {
          explosion: host.prefabs.explosion instanceof Prefab ? host.prefabs.explosion : null,
          nova: host.prefabs.nova instanceof Prefab ? host.prefabs.nova : null,
          orb: host.prefabs.orb instanceof Prefab ? host.prefabs.orb : null,
        },
        worldParent: bulletParent?.parent ?? null,
      };
    },
    /** `casterNode`·`bulletParent`가 모두 `Node`일 때만 `LabVfxSink`·`StatusVfxOverlay`를 연결해 핸들을 반환한다. */
    mountVfxSink<TNode>(
      host: {
        readonly casterNode: TNode;
        readonly bulletParent: TNode | null;
        readonly prefabs: {
          readonly explosion: unknown;
          readonly nova: unknown;
          readonly orb: unknown;
        };
      },
      recipes: Parameters<LabVfxSink['setup']>[1],
      statusRecipe: Parameters<StatusVfxOverlay['setup']>[1],
    ) {
      if (!(host.casterNode instanceof Node) || !(host.bulletParent instanceof Node)) return null;
      const factory = new VfxFactory();
      const sink = host.casterNode.addComponent(LabVfxSink);
      sink.setup(factory, recipes, host.bulletParent);
      const canvas = host.bulletParent.parent;
      if (canvas) {
        host.casterNode.addComponent(StatusVfxOverlay).setup(factory, statusRecipe, canvas);
      }
      return {
        sink: sink as unknown as ILabVfxSink<TNode>,
        liveCounts: () => factory.liveCounts(),
      };
    },
  };
}

/**
 * 실험실 브리지를 본편 단일 포트(`LabPort`)에 등록한다.
 *
 * Cocos Creator 3.8은 모든 일반 스크립트(`prerequisite-imports`)를 씬의 `onLoad()`보다 먼저
 * 로드·평가하므로, `@ccclass`나 씬 노드 없이도 실험실 폴더가 빌드에 포함되면 자동 등록된다.
 * 실험실 폴더(`logic/lab/`·`components/lab/`)를 제외하면 본편 전체가 `NOOP_LAB_BRIDGE`로
 * 동작한다.
 */
export function bootstrapLab(): void {
  registerLabBridge(createLabBridge(createCocosLabCasterAdapter()));
}

bootstrapLab();
