import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findForbiddenReferences,
  getAllScriptSourceFiles,
  getScriptSourceFile,
  inspectClass,
  ROOT,
} from '../helpers/ScriptAst';

const SP_CRYSTAL_CONTROLLER_UUID = '8784f461-f208-43d7-ae7c-35761d17d112';
const SP_CRYSTAL_CONTROLLER_COMPRESSED = '8784fRh8ghD1658NXYdF9ES';
const SP_CRYSTAL_PREFAB_UUID = 'cd4dfe64-c868-4db0-a325-b717cd0fecb1';
const ENEMY_CONTROLLER_COMPRESSED = 'd76cfWqLxFJmLZuNm2oVJRU';
const GROWTH_STAT_PROVIDER_COMPRESSED = '700740pRCtOpooZZYAl8CKW';
const SP_DROP_MANAGER_COMPRESSED = '2e5adzpA5NJkYA7AK48joGA';

const FORBIDDEN_SYMBOLS = ['XPItemController', 'xpItemPrefab', '_dropXpItem', 'xpValue'] as const;

interface CocosObject {
  __type__?: string;
  _name?: string;
  data?: { __id__: number };
  node?: { __id__: number };
  asset?: { __uuid__?: string };
  instance?: { __id__: number };
  propertyOverrides?: Array<{ __id__: number }>;
  propertyPath?: string[];
  value?: unknown;
  spCrystalPrefab?: { __uuid__?: string; __expectedType__?: string };
  [key: string]: unknown;
}

/** JSON 에셋 파일을 파싱해 Cocos 직렬화 객체 배열로 반환한다. */
function readCocosAsset(relPath: string): CocosObject[] {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8')) as CocosObject[];
}

describe('F174b .meta UUID 보존', () => {
  it('개명된 .meta 파일의 UUID가 변경 없이 보존된다', () => {
    const expected = [
      {
        metaPath: 'game/assets/scripts/components/combat/SpCrystalController.ts.meta',
        uuid: SP_CRYSTAL_CONTROLLER_UUID,
      },
      {
        metaPath: 'game/assets/prefabs/SpCrystal.prefab.meta',
        uuid: SP_CRYSTAL_PREFAB_UUID,
      },
    ] as const;

    for (const entry of expected) {
      const fullPath = path.join(ROOT, entry.metaPath);
      expect(fs.existsSync(fullPath), `${entry.metaPath}가 존재해야 한다`).toBe(true);
      const meta = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as { uuid?: string };
      expect(meta.uuid).toBe(entry.uuid);
    }
  });
});

describe('F174b 프리팹·씬 직렬화 정합성', () => {
  it('SpCrystal.prefab의 이름과 spValue 직렬화 키가 새 명칭을 따른다', () => {
    const rel = 'game/assets/prefabs/SpCrystal.prefab';
    expect(fs.existsSync(path.join(ROOT, rel)), `${rel}가 존재해야 한다`).toBe(true);

    const objs = readCocosAsset(rel);
    const prefab = objs.find((o) => o.__type__ === 'cc.Prefab');
    const rootNode = prefab?.data ? objs[prefab.data.__id__] : undefined;
    const comp = objs.find((o) => o.__type__ === SP_CRYSTAL_CONTROLLER_COMPRESSED);

    expect(prefab?._name).toBe('SpCrystal');
    expect(rootNode?._name).toBe('SpCrystal');
    expect(comp).toBeDefined();
    expect(comp).toHaveProperty('spValue');
    expect(comp).not.toHaveProperty('xpValue');
  });

  it('Enemy.prefab의 spCrystalPrefab이 SpCrystal.prefab UUID를 참조한다', () => {
    const objs = readCocosAsset('game/assets/prefabs/Enemy.prefab');
    const comp = objs.find((o) => o.__type__ === ENEMY_CONTROLLER_COMPRESSED);

    expect(comp).toBeDefined();
    expect(comp?.spCrystalPrefab?.__uuid__).toBe(SP_CRYSTAL_PREFAB_UUID);
    expect(comp?.spCrystalPrefab?.__expectedType__).toBe('cc.Prefab');
    expect(comp).not.toHaveProperty('xpItemPrefab');
  });

  it('main.scene의 매니저 노드명과 SpCrystal 프리팹 인스턴스 _name 오버라이드가 갱신됐다', () => {
    const objs = readCocosAsset('game/assets/scenes/main.scene');

    const growthComp = objs.find((o) => o.__type__ === GROWTH_STAT_PROVIDER_COMPRESSED);
    const growthNode = growthComp?.node ? objs[growthComp.node.__id__] : undefined;
    expect(growthNode?._name).toBe('GrowthStatProvider');

    const spDropComp = objs.find((o) => o.__type__ === SP_DROP_MANAGER_COMPRESSED);
    const spDropNode = spDropComp?.node ? objs[spDropComp.node.__id__] : undefined;
    expect(spDropNode?._name).toBe('SpDropManager');

    const prefabInfo = objs.find(
      (o) => o.__type__ === 'cc.PrefabInfo' && o.asset?.__uuid__ === SP_CRYSTAL_PREFAB_UUID,
    );
    const instance = prefabInfo?.instance ? objs[prefabInfo.instance.__id__] : undefined;
    const nameOverride = instance?.propertyOverrides
      ?.map((ref) => objs[ref.__id__])
      .find(
        (o) =>
          o?.__type__ === 'CCPropertyOverrideInfo' &&
          Array.isArray(o.propertyPath) &&
          o.propertyPath.length === 1 &&
          o.propertyPath[0] === '_name',
      );
    expect(nameOverride?.value).toBe('SpCrystal');
  });
});

describe('F174b 구 심볼 재유입 차단 (TypeScript AST)', () => {
  it('game/assets/scripts/**/*.ts 전체에 XPItemController·xpItemPrefab·_dropXpItem·xpValue 참조가 0건이다', () => {
    const files = getAllScriptSourceFiles();
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const { sourceFile } of files) {
      violations.push(...findForbiddenReferences(sourceFile, FORBIDDEN_SYMBOLS));
    }

    expect(violations).toEqual([]);
  });

  it('SpCrystalController와 EnemyController가 새 @ccclass 및 @property 선언을 유지한다', () => {
    const spRel = 'game/assets/scripts/components/combat/SpCrystalController.ts';
    const spInfo = inspectClass(getScriptSourceFile(spRel), 'SpCrystalController');
    expect(spInfo.found).toBe(true);
    expect(spInfo.ccclassArg).toBe('SpCrystalController');
    expect(spInfo.propertyDecorators.has('spValue')).toBe(true);

    const enemyInfo = inspectClass(
      getScriptSourceFile('game/assets/scripts/components/enemy/EnemyController.ts'),
      'EnemyController',
    );
    expect(enemyInfo.found).toBe(true);
    expect(enemyInfo.ccclassArg).toBe('EnemyController');
    expect(enemyInfo.propertyDecorators.get('spCrystalPrefab')).toBe('Prefab');
  });
});
