import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

const SCRIPTS_ROOT = path.join(ROOT, 'game', 'assets', 'scripts');
const DOMAIN_NAME_RE = /^[a-z][a-z0-9-]*$/;

const EXPECTED_DOMAINS: Readonly<Record<'logic' | 'components', readonly string[]>> = {
  logic: ['combat', 'enemy', 'lab', 'player', 'shared', 'spell', 'ui'],
  components: ['combat', 'enemy', 'lab', 'player', 'shared', 'spell'],
};

/** 지정 디렉터리 아래 모든 `.meta` 파일 경로를 정렬해 수집한다. */
function collectMetaFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMetaFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.meta')) {
      results.push(full);
    }
  }
  return results.sort();
}

/** 지정 디렉터리 아래 모든 `.ts` 파일 경로를 정렬해 수집한다. */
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

/** 모듈 지정자가 Cocos 엔진 모듈(`cc` 또는 `cc/...`)인지 판별한다. */
function isCcSpecifier(specifier: string): boolean {
  return specifier === 'cc' || specifier.startsWith('cc/');
}

/**
 * TypeScript AST에서 `cc` 및 `cc/...` 모듈 참조를 검출한다.
 * - 정적 `import ... from 'cc'` / `import 'cc'`
 * - re-export `export ... from 'cc'`
 * - 동적 `import('cc')`
 * - CommonJS `require('cc')`
 * 주석과 일반 문자열 리터럴은 구문 노드가 아니므로 무시한다.
 */
function findCcImports(source: string, fileLabel: string): string[] {
  const sf = ts.createSourceFile(fileLabel, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const violations: string[] = [];

  function report(node: ts.Node, specifier: string): void {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    violations.push(`${fileLabel}:${line + 1}: "${specifier}"`);
  }

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      if (isCcSpecifier(node.moduleSpecifier.text)) {
        report(node, node.moduleSpecifier.text);
      }
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      if (isCcSpecifier(node.moduleSpecifier.text)) {
        report(node, node.moduleSpecifier.text);
      }
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const firstArg = node.arguments[0];
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequireCall = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if ((isDynamicImport || isRequireCall) && ts.isStringLiteralLike(firstArg)) {
        if (isCcSpecifier(firstArg.text)) {
          report(node, firstArg.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return violations;
}

describe('F172a 도메인 하위 폴더 구조 가드', () => {
  it('logic/과 components/ 루트 직계에 .ts 파일이 0건이다', () => {
    const rootTsFiles: string[] = [];
    for (const layer of ['logic', 'components'] as const) {
      const layerDir = path.join(SCRIPTS_ROOT, layer);
      for (const entry of fs.readdirSync(layerDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.ts')) {
          rootTsFiles.push(`${layer}/${entry.name}`);
        }
      }
    }
    expect(rootTsFiles).toEqual([]);
  });

  it('logic/과 components/ 아래 모든 하위 폴더는 규칙을 지키고 확정된 도메인 폴더가 모두 존재한다', () => {
    const missingDomains: string[] = [];
    const invalidNames: string[] = [];
    const emptyDomains: string[] = [];
    const nestedDirs: string[] = [];

    for (const layer of ['logic', 'components'] as const) {
      const layerDir = path.join(SCRIPTS_ROOT, layer);
      const entries = fs.readdirSync(layerDir, { withFileTypes: true });
      const subdirs = entries
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();

      for (const expected of EXPECTED_DOMAINS[layer]) {
        if (!subdirs.includes(expected)) {
          missingDomains.push(`${layer}/${expected}`);
        }
      }

      for (const subdir of subdirs) {
        if (!DOMAIN_NAME_RE.test(subdir)) {
          invalidNames.push(`${layer}/${subdir}`);
        }
        const subdirPath = path.join(layerDir, subdir);
        const childEntries = fs.readdirSync(subdirPath, { withFileTypes: true });
        const tsCount = childEntries.filter((e) => e.isFile() && e.name.endsWith('.ts')).length;
        if (tsCount === 0) {
          emptyDomains.push(`${layer}/${subdir}`);
        }
        for (const child of childEntries) {
          if (child.isDirectory()) {
            nestedDirs.push(`${layer}/${subdir}/${child.name}`);
          }
        }
      }
    }

    expect(missingDomains, '확정된 도메인 하위 폴더가 빠져 있다').toEqual([]);
    expect(invalidNames, '도메인 폴더 이름은 /^[a-z][a-z0-9-]*$/여야 한다').toEqual([]);
    expect(emptyDomains, '비어 있는 도메인 하위 폴더를 두지 않는다').toEqual([]);
    expect(nestedDirs, '도메인 하위 폴더 안에 2단계 중첩 디렉터리를 두지 않는다').toEqual([]);
  });
});

describe('F172a logic/ 순수성 가드 — cc 모듈 참조 차단 (AST)', () => {
  it('logic/ 아래 모든 .ts 파일에 cc / cc/... 참조가 0건이다', () => {
    const logicFiles = collectTsFiles(path.join(SCRIPTS_ROOT, 'logic'));
    expect(logicFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of logicFiles) {
      const source = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      violations.push(...findCcImports(source, rel));
    }

    expect(violations).toEqual([]);
  });

  it('AST 검출기가 정적 import·re-export·동적 import·require를 잡고 주석·문자열은 무시한다', () => {
    const sample = `
      // import { Node } from 'cc';
      /* export * from 'cc/env'; */
      const docText = "import { Vec3 } from 'cc'; require('cc')";
      import { Node } from 'cc';
      import type { Math } from 'cc/env';
      export { Vec2 } from 'cc';
      export * from 'cc/debug';
      const mod = () => import('cc');
      const cjs = require('cc/editor');
      import { ok } from './cc-helper';
      import { alsoOk } from 'cc-utils';
      const other = require('node:fs');
    `;
    const found = findCcImports(sample, 'sample.ts');
    expect(found).toHaveLength(6);
    expect(found[0]).toContain('"cc"');
    expect(found[1]).toContain('"cc/env"');
    expect(found[2]).toContain('"cc"');
    expect(found[3]).toContain('"cc/debug"');
    expect(found[4]).toContain('"cc"');
    expect(found[5]).toContain('"cc/editor"');
  });
});

describe('F172a 고아 .meta 0건 가드', () => {
  it('game/assets/scripts/ 아래 모든 .meta 파일은 대응하는 원본 파일 또는 디렉터리가 존재한다', () => {
    const metaFiles = collectMetaFiles(SCRIPTS_ROOT);
    expect(metaFiles.length).toBeGreaterThan(0);

    const orphans: string[] = [];
    for (const metaPath of metaFiles) {
      const targetPath = metaPath.slice(0, -'.meta'.length);
      if (!fs.existsSync(targetPath)) {
        orphans.push(path.relative(ROOT, metaPath).replace(/\\/g, '/'));
      }
    }

    expect(orphans, `원본이 삭제된 고아 .meta 파일이 남아 있다:\n${orphans.join('\n')}`).toEqual(
      [],
    );
  });
});
