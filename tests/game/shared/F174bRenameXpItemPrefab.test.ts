import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCRIPTS_ROOT = path.join(ROOT, 'game', 'assets', 'scripts');

const LEGACY_FILES = [
  'game/assets/scripts/components/combat/XPItemController.ts',
  'game/assets/scripts/components/combat/XPItemController.ts.meta',
  'game/assets/prefabs/XPItem.prefab',
  'game/assets/prefabs/XPItem.prefab.meta',
] as const;

const RENAMED_FILES = [
  'game/assets/scripts/components/combat/SpCrystalController.ts',
  'game/assets/scripts/components/combat/SpCrystalController.ts.meta',
  'game/assets/prefabs/SpCrystal.prefab',
  'game/assets/prefabs/SpCrystal.prefab.meta',
] as const;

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

/** 지정 디렉터리 아래 모든 .ts 파일 경로를 정렬해 수집한다. */
function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results.sort();
}

/** JSON 에셋 파일을 파싱해 Cocos 직렬화 객체 배열로 반환한다. */
function readCocosAsset(relPath: string): CocosObject[] {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8')) as CocosObject[];
}

/** 저장소 상대 경로의 TypeScript 파일을 읽어 AST로 파싱한다. */
function parseTsFile(relPath: string): ts.SourceFile {
  const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  return ts.createSourceFile(relPath, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

/** 문자열이 금지 심볼명이나 해당 모듈 경로 조각을 가리키는지 판정한다. */
function matchesForbiddenSpecifier(text: string, forbidden: readonly string[]): string | null {
  for (const sym of forbidden) {
    if (text === sym) return sym;
    const segments = text.split(/[\\/]/);
    if (segments.some((seg) => seg === sym || seg === `${sym}.ts`)) return sym;
  }
  return null;
}

/**
 * TypeScript AST에서 금지 심볼에 대한 코드 참조(정적 import·re-export·동적 import·require·
 * 식별자·`@ccclass(...)` 문자열 리터럴)를 찾아 목록으로 반환한다. 주석과 일반 문자열 리터럴은 무시한다.
 */
function findForbiddenReferences(sf: ts.SourceFile, forbidden: readonly string[]): string[] {
  const hits: string[] = [];
  const forbiddenSet = new Set(forbidden);

  function addHit(kind: string, name: string, node: ts.Node): void {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    hits.push(`${sf.fileName}:${line} [${kind}] ${name}`);
  }

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const matched = matchesForbiddenSpecifier(node.moduleSpecifier.text, forbidden);
      if (matched) addHit('import-specifier', node.moduleSpecifier.text, node.moduleSpecifier);
    }

    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const matched = matchesForbiddenSpecifier(node.moduleSpecifier.text, forbidden);
      if (matched) addHit('re-export-specifier', node.moduleSpecifier.text, node.moduleSpecifier);
    }

    if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const arg0 = node.arguments[0];
      if (ts.isStringLiteral(arg0) || ts.isNoSubstitutionTemplateLiteral(arg0)) {
        const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
        const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
        if (isDynamicImport || isRequire) {
          const matched = matchesForbiddenSpecifier(arg0.text, forbidden);
          if (matched) {
            addHit(isDynamicImport ? 'dynamic-import' : 'require', arg0.text, arg0);
          }
        }
        if (ts.isIdentifier(node.expression) && node.expression.text === 'ccclass') {
          if (forbiddenSet.has(arg0.text)) {
            addHit('ccclass', arg0.text, arg0);
          }
        }
      }
    }

    if (ts.isIdentifier(node) && forbiddenSet.has(node.text)) {
      addHit('identifier', node.text, node);
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);
  return hits;
}

/** 클래스 선언의 `@ccclass` 인자와 멤버 이름 집합을 반환한다. */
function inspectClass(
  sf: ts.SourceFile,
  className: string,
): { found: boolean; ccclassArg: string | null; members: Set<string> } {
  let found = false;
  let ccclassArg: string | null = null;
  const members = new Set<string>();

  function visit(node: ts.Node): void {
    if (ts.isClassDeclaration(node) && node.name?.text === className) {
      found = true;
      const decorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
      for (const dec of decorators) {
        const expr = dec.expression;
        if (
          ts.isCallExpression(expr) &&
          ts.isIdentifier(expr.expression) &&
          expr.expression.text === 'ccclass' &&
          expr.arguments.length === 1 &&
          ts.isStringLiteral(expr.arguments[0])
        ) {
          ccclassArg = expr.arguments[0].text;
        }
      }
      for (const member of node.members) {
        if (
          (ts.isPropertyDeclaration(member) || ts.isMethodDeclaration(member)) &&
          member.name &&
          ts.isIdentifier(member.name)
        ) {
          members.add(member.name.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return { found, ccclassArg, members };
}

describe('F174b 파일 전환 및 .meta UUID 보존', () => {
  it('구 XPItem 파일 4개가 제거되고 신 SpCrystal 파일 4개가 존재한다', () => {
    const remainingLegacy = LEGACY_FILES.filter((rel) => fs.existsSync(path.join(ROOT, rel)));
    const missingRenamed = RENAMED_FILES.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));

    expect(remainingLegacy).toEqual([]);
    expect(missingRenamed).toEqual([]);
  });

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
    const files = collectTsFiles(SCRIPTS_ROOT);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      const sf = parseTsFile(rel);
      violations.push(...findForbiddenReferences(sf, FORBIDDEN_SYMBOLS));
    }

    expect(violations).toEqual([]);
  });

  it('SpCrystalController와 EnemyController가 새 @ccclass 및 @property 선언을 유지한다', () => {
    const spRel = 'game/assets/scripts/components/combat/SpCrystalController.ts';
    expect(fs.existsSync(path.join(ROOT, spRel)), `${spRel}가 존재해야 한다`).toBe(true);
    const spInfo = inspectClass(parseTsFile(spRel), 'SpCrystalController');
    expect(spInfo.found).toBe(true);
    expect(spInfo.ccclassArg).toBe('SpCrystalController');
    expect(spInfo.members.has('spValue')).toBe(true);

    const enemyInfo = inspectClass(
      parseTsFile('game/assets/scripts/components/enemy/EnemyController.ts'),
      'EnemyController',
    );
    expect(enemyInfo.found).toBe(true);
    expect(enemyInfo.members.has('spCrystalPrefab')).toBe(true);
  });
});
