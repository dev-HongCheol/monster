import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCRIPTS_ROOT = path.join(ROOT, 'game', 'assets', 'scripts');

const LEGACY_FILES = [
  'game/assets/scripts/systems/ExperienceManager.ts',
  'game/assets/scripts/systems/ExperienceManager.ts.meta',
  'game/assets/scripts/systems/DeckManager.ts',
  'game/assets/scripts/systems/DeckManager.ts.meta',
] as const;

const RENAMED_FILES = [
  'game/assets/scripts/systems/SpDropManager.ts',
  'game/assets/scripts/systems/SpDropManager.ts.meta',
  'game/assets/scripts/systems/GrowthStatProvider.ts',
  'game/assets/scripts/systems/GrowthStatProvider.ts.meta',
] as const;

const EXPECTED_UUIDS = [
  {
    metaPath: 'game/assets/scripts/systems/SpDropManager.ts.meta',
    uuid: '2e5adce9-0393-4991-803b-00ae3c8e8180',
    compressed: '2e5adzpA5NJkYA7AK48joGA',
  },
  {
    metaPath: 'game/assets/scripts/systems/GrowthStatProvider.ts.meta',
    uuid: '70074d29-442b-4ea6-8a19-658025f02296',
    compressed: '700740pRCtOpooZZYAl8CKW',
  },
] as const;

const FORBIDDEN_SYMBOLS = ['ExperienceManager', 'DeckManager', 'spawnXpItem'] as const;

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

/** 소스 문자열을 TypeScript AST로 파싱한다. */
function parseSource(fileName: string, src: string): ts.SourceFile {
  return ts.createSourceFile(fileName, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

/** 저장소 상대 경로의 TypeScript 파일을 읽어 AST로 파싱한다. */
function parseTsFile(relPath: string): ts.SourceFile {
  const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  return parseSource(relPath, src);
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

/** 클래스 선언의 프로퍼티·메서드·접근자 이름과 export 여부를 반환한다. */
function inspectClass(
  sf: ts.SourceFile,
  className: string,
): {
  exported: boolean;
  members: Set<string>;
  staticMembers: Set<string>;
  ccclassArg: string | null;
} {
  let exported = false;
  let ccclassArg: string | null = null;
  const members = new Set<string>();
  const staticMembers = new Set<string>();

  function visit(node: ts.Node): void {
    if (ts.isClassDeclaration(node) && node.name?.text === className) {
      const modifiers = ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : [];
      exported = modifiers.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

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
          (ts.isPropertyDeclaration(member) ||
            ts.isMethodDeclaration(member) ||
            ts.isGetAccessorDeclaration(member) ||
            ts.isSetAccessorDeclaration(member)) &&
          member.name &&
          ts.isIdentifier(member.name)
        ) {
          members.add(member.name.text);
          const mMods = ts.canHaveModifiers(member) ? (ts.getModifiers(member) ?? []) : [];
          if (mMods.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)) {
            staticMembers.add(member.name.text);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return { exported, members, staticMembers, ccclassArg };
}

/** 정적 import 바인딩 이름과 파일 내 식별자 집합을 수집한다. */
function collectImportsAndIdentifiers(sf: ts.SourceFile): {
  imported: Set<string>;
  identifiers: Set<string>;
} {
  const imported = new Set<string>();
  const identifiers = new Set<string>();

  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !stmt.importClause) continue;
    const { name, namedBindings } = stmt.importClause;
    if (name) imported.add(name.text);
    if (namedBindings && ts.isNamedImports(namedBindings)) {
      for (const el of namedBindings.elements) imported.add(el.name.text);
    }
  }

  function visit(node: ts.Node): void {
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(sf);

  return { imported, identifiers };
}

describe('F174a AST 검출기 단위 테스트', () => {
  it('주석·일반 문자열은 무시하고 import·re-export·동적 import·require·식별자·@ccclass를 검출한다', () => {
    const sample = `
      // ExperienceManager DeckManager spawnXpItem 주석
      /* ExperienceManager 블록 주석 */
      const label = 'ExperienceManager 일반 문자열';
      import { ExperienceManager } from './ExperienceManager';
      export { DeckManager } from './DeckManager';
      const dyn = () => import('./ExperienceManager');
      const req = require('./DeckManager');
      @ccclass('ExperienceManager')
      export class Foo {
        run() { this.spawnXpItem(); }
      }
    `;
    const sf = parseSource('sample.ts', sample);
    const hits = findForbiddenReferences(sf, FORBIDDEN_SYMBOLS);

    expect(hits.some((h) => h.includes('[import-specifier]'))).toBe(true);
    expect(hits.some((h) => h.includes('[re-export-specifier]'))).toBe(true);
    expect(hits.some((h) => h.includes('[dynamic-import]'))).toBe(true);
    expect(hits.some((h) => h.includes('[require]'))).toBe(true);
    expect(hits.some((h) => h.includes('[ccclass] ExperienceManager'))).toBe(true);
    expect(hits.some((h) => h.includes('[identifier] spawnXpItem'))).toBe(true);
    expect(hits.some((h) => h.includes('일반 문자열'))).toBe(false);
    expect(hits.some((h) => h.includes('주석'))).toBe(false);
    // 주석 줄(2, 3)과 일반 문자열 줄(4)에서는 어떤 검출도 발생하지 않아야 한다.
    expect(hits.filter((h) => /:(2|3|4) /.test(h))).toEqual([]);
  });
});

describe('F174a 파일·.meta·UUID 불변 가드', () => {
  it('구 매니저 파일 4개가 삭제되고 신 매니저 파일 4개가 존재한다', () => {
    const remainingLegacy = LEGACY_FILES.filter((rel) => fs.existsSync(path.join(ROOT, rel)));
    const missingRenamed = RENAMED_FILES.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));

    expect(remainingLegacy).toEqual([]);
    expect(missingRenamed).toEqual([]);
  });

  it('개명된 .meta의 UUID가 변경 없이 보존되고 main.scene 압축 UUID와 일치한다', () => {
    const mainScene = fs.readFileSync(path.join(ROOT, 'game/assets/scenes/main.scene'), 'utf8');

    for (const entry of EXPECTED_UUIDS) {
      const metaFull = path.join(ROOT, entry.metaPath);
      expect(fs.existsSync(metaFull), `${entry.metaPath}가 존재해야 한다`).toBe(true);
      const meta = JSON.parse(fs.readFileSync(metaFull, 'utf8')) as { uuid?: string };
      expect(meta.uuid).toBe(entry.uuid);
      expect(mainScene).toContain(`"__type__": "${entry.compressed}"`);
    }
  });
});

describe('F174a 신규 매니저 AST 계약 가드', () => {
  it('SpDropManager.ts가 확정 @ccclass·공개 API를 정의하고 구 심볼(_xpPool·spawnXpItem)을 제거했다', () => {
    const rel = 'game/assets/scripts/systems/SpDropManager.ts';
    expect(fs.existsSync(path.join(ROOT, rel)), `${rel}가 존재해야 한다`).toBe(true);

    const sf = parseTsFile(rel);
    const info = inspectClass(sf, 'SpDropManager');

    expect(info.exported).toBe(true);
    expect(info.ccclassArg).toBe('SpDropManager');
    expect(info.staticMembers.has('instance')).toBe(true);
    for (const member of [
      'collectedAmount',
      'activeCrystalCount',
      'addCollected',
      'spawnSpCrystal',
      'collectRemainingSp',
    ]) {
      expect(info.members.has(member), `SpDropManager.${member}가 존재해야 한다`).toBe(true);
    }
    expect(info.members.has('spawnXpItem')).toBe(false);
    expect(info.members.has('_xpPool')).toBe(false);
  });

  it('GrowthStatProvider.ts가 확정 @ccclass와 기존 공개 메서드 8개를 모두 유지한다', () => {
    const rel = 'game/assets/scripts/systems/GrowthStatProvider.ts';
    expect(fs.existsSync(path.join(ROOT, rel)), `${rel}가 존재해야 한다`).toBe(true);

    const sf = parseTsFile(rel);
    const info = inspectClass(sf, 'GrowthStatProvider');

    expect(info.exported).toBe(true);
    expect(info.ccclassArg).toBe('GrowthStatProvider');
    expect(info.staticMembers.has('instance')).toBe(true);
    for (const member of [
      'resultSpellSnapshots',
      'damageFactor',
      'effectiveCooldown',
      'effectiveProjectileCount',
      'projectilePenaltyFactor',
      'rangeFactor',
      'durationFactor',
      'applyDebugSeed',
    ]) {
      expect(info.members.has(member), `GrowthStatProvider.${member}가 존재해야 한다`).toBe(true);
    }
  });
});

describe('F174a 전체 스크립트 구 심볼 0건 및 호출처 참조 가드', () => {
  it('game/assets/scripts/**/*.ts 전체에 ExperienceManager·DeckManager·spawnXpItem 코드 참조가 0건이다', () => {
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

  it('런타임 호출처 4개 파일이 대응하는 신 매니저와 spawnSpCrystal을 참조한다', () => {
    const checks = [
      {
        rel: 'game/assets/scripts/systems/GameManager.ts',
        imports: ['SpDropManager', 'GrowthStatProvider'],
        ids: ['SpDropManager', 'GrowthStatProvider'],
      },
      {
        rel: 'game/assets/scripts/components/spell/SpellCaster.ts',
        imports: ['GrowthStatProvider'],
        ids: ['GrowthStatProvider'],
      },
      {
        rel: 'game/assets/scripts/components/enemy/EnemyController.ts',
        imports: ['SpDropManager'],
        ids: ['SpDropManager', 'spawnSpCrystal'],
      },
      {
        rel: 'game/assets/scripts/ui/HudController.ts',
        imports: ['SpDropManager'],
        ids: ['SpDropManager'],
      },
    ] as const;

    for (const check of checks) {
      const sf = parseTsFile(check.rel);
      const { imported, identifiers } = collectImportsAndIdentifiers(sf);
      for (const name of check.imports) {
        expect(imported.has(name), `${check.rel}가 ${name}을 import해야 한다`).toBe(true);
      }
      for (const id of check.ids) {
        expect(identifiers.has(id), `${check.rel}가 ${id}를 참조해야 한다`).toBe(true);
      }
    }
  });
});
