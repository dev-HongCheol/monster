import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  collectFilesByExt,
  collectModuleSpecifiers,
  getAllScriptSourceFiles,
  parseTsSource,
  resolveModuleSpecifier,
  SCRIPTS_ROOT,
  toPosixRel,
} from '../helpers/ScriptAst';

const DOMAIN_NAME_RE = /^[a-z][a-z0-9-]*$/;

const EXPECTED_DOMAINS: Readonly<Record<'logic' | 'components', readonly string[]>> = {
  logic: ['combat', 'enemy', 'lab', 'player', 'shared', 'spell', 'ui'],
  components: ['combat', 'enemy', 'lab', 'player', 'shared', 'spell'],
};

const PRIMITIVE_CONSTRUCTOR_TYPES = new Set(['String', 'Number', 'Boolean']);
const SCRIPT_EXT_RE = /\.(?:[cm]?ts|[cm]?js)$/;

/** 모듈 지정자가 Cocos 엔진 모듈(`cc` 또는 `cc/...`)인지 판별한다. */
function isCcSpecifier(specifier: string): boolean {
  return specifier === 'cc' || specifier.startsWith('cc/');
}

/** 괄호나 타입 단언으로 감싼 표현식을 벗겨 핵심 AST 노드를 꺼낸다. */
function unwrapExpression(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/** 표현식이 `@property`/`@type` 또는 `@_decorator.property`/`@_decorator.type`인지 판별한다. */
function getCocosTypeDecoratorName(expr: ts.Expression): 'property' | 'type' | null {
  if (ts.isIdentifier(expr) && (expr.text === 'property' || expr.text === 'type')) {
    return expr.text;
  }
  if (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === '_decorator' &&
    (expr.name.text === 'property' || expr.name.text === 'type')
  ) {
    return expr.name.text;
  }
  return null;
}

/** 타입 위치 표현식(단일 식 또는 배열 리터럴 요소)에서 JS 원시 생성자 식별자를 찾는다. */
function collectPrimitiveTypeNodes(expr: ts.Expression, out: ts.Identifier[]): void {
  const inner = unwrapExpression(expr);
  if (ts.isIdentifier(inner) && PRIMITIVE_CONSTRUCTOR_TYPES.has(inner.text)) {
    out.push(inner);
    return;
  }
  if (ts.isArrayLiteralExpression(inner)) {
    for (const el of inner.elements) {
      collectPrimitiveTypeNodes(el, out);
    }
  }
}

/**
 * AST에서 `@property`/`@type` 데코레이터 타입 인자에 쓰인 JS 원시 생성자(`String`·`Number`·`Boolean`)를 검출한다.
 * 직접 인자와 옵션 객체의 `type` 프로퍼티(단일 식·배열 리터럴)만 검사해 `tooltip`·`default` 등은 오탐하지 않는다.
 */
function findPrimitiveConstructorDecoratorTypes(sf: ts.SourceFile): string[] {
  const violations: string[] = [];

  function inspectDecorator(dec: ts.Decorator): void {
    const call = unwrapExpression(dec.expression);
    if (!ts.isCallExpression(call) || call.arguments.length === 0) return;

    const decName = getCocosTypeDecoratorName(call.expression);
    if (!decName) return;

    const firstArg = unwrapExpression(call.arguments[0]);
    const hits: ts.Identifier[] = [];

    if (ts.isObjectLiteralExpression(firstArg)) {
      for (const prop of firstArg.properties) {
        if (!ts.isPropertyAssignment(prop)) continue;
        const propName =
          ts.isIdentifier(prop.name) || ts.isStringLiteralLike(prop.name) ? prop.name.text : null;
        if (propName === 'type') {
          collectPrimitiveTypeNodes(prop.initializer, hits);
        }
      }
    } else {
      collectPrimitiveTypeNodes(firstArg, hits);
    }

    for (const ident of hits) {
      const { line } = sf.getLineAndCharacterOfPosition(ident.getStart(sf));
      violations.push(`${sf.fileName}:${line + 1} [@${decName}] ${ident.text}`);
    }
  }

  function visit(node: ts.Node): void {
    if (ts.canHaveDecorators(node)) {
      for (const dec of ts.getDecorators(node) ?? []) {
        inspectDecorator(dec);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return violations;
}

/**
 * AST에서 런타임(값)에 남는 정적 `import` 및 `export ... from` 모듈 지정자를 수집한다.
 * 타입 전용(`import type`, `export type`, 모든 named 항목이 `type`인 구문)은 제외한다.
 */
function collectRuntimeStaticSpecifiers(sf: ts.SourceFile): string[] {
  const specifiers: string[] = [];

  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteralLike(stmt.moduleSpecifier)) {
      const clause = stmt.importClause;
      if (!clause) {
        // side-effect import (`import './a'`)
        specifiers.push(stmt.moduleSpecifier.text);
        continue;
      }
      if (clause.isTypeOnly) continue;

      const hasDefaultValue = Boolean(clause.name);
      const bindings = clause.namedBindings;
      const hasNamespaceValue = Boolean(bindings && ts.isNamespaceImport(bindings));
      const hasNamedValue = Boolean(
        bindings &&
          ts.isNamedImports(bindings) &&
          (bindings.elements.length === 0 || bindings.elements.some((el) => !el.isTypeOnly)),
      );

      if (hasDefaultValue || hasNamespaceValue || hasNamedValue) {
        specifiers.push(stmt.moduleSpecifier.text);
      }
      continue;
    }

    if (
      ts.isExportDeclaration(stmt) &&
      stmt.moduleSpecifier &&
      ts.isStringLiteralLike(stmt.moduleSpecifier)
    ) {
      if (stmt.isTypeOnly) continue;
      const clause = stmt.exportClause;
      const isAllTypeNamed = Boolean(
        clause &&
          ts.isNamedExports(clause) &&
          clause.elements.length > 0 &&
          clause.elements.every((el) => el.isTypeOnly),
      );
      if (!isAllTypeNamed) {
        specifiers.push(stmt.moduleSpecifier.text);
      }
    }
  }

  return specifiers;
}

/** 코드포인트 오름차순 비교기. */
function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 파일 경로를 확장자·말미 `/index`가 제거된 POSIX 모듈 키로 정규화한다. */
function toModuleKey(filePath: string): string {
  return toPosixRel(filePath)
    .replace(SCRIPT_EXT_RE, '')
    .replace(/\/index$/, '');
}

/** 순환 경로를 사전순 최소 노드가 맨 앞에 오도록 회전해 중복 제거용 키로 만든다. */
function canonicalizeCycle(cycle: readonly string[]): string[] {
  let minIdx = 0;
  for (let i = 1; i < cycle.length; i++) {
    if (compareCodePoints(cycle[i], cycle[minIdx]) < 0) {
      minIdx = i;
    }
  }
  return [...cycle.slice(minIdx), ...cycle.slice(0, minIdx)];
}

/**
 * 방향 그래프에서 DFS로 순환 참조 고리를 찾아 정렬된 경로(`A -> B -> ... -> A`) 목록으로 반환한다.
 */
function findModuleCycles(graph: ReadonlyMap<string, readonly string[]>): string[] {
  const visited = new Set<string>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const seen = new Set<string>();
  const cycles: string[] = [];

  function dfs(node: string): void {
    visited.add(node);
    onStack.add(node);
    stack.push(node);

    const neighbors = graph.get(node) ?? [];
    for (const next of neighbors) {
      if (onStack.has(next)) {
        const startIdx = stack.indexOf(next);
        const canonical = canonicalizeCycle(stack.slice(startIdx));
        const formatted = [...canonical, canonical[0]].join(' -> ');
        if (!seen.has(formatted)) {
          seen.add(formatted);
          cycles.push(formatted);
        }
      } else if (!visited.has(next)) {
        dfs(next);
      }
    }

    stack.pop();
    onStack.delete(node);
  }

  for (const node of [...graph.keys()].sort(compareCodePoints)) {
    if (!visited.has(node)) {
      dfs(node);
    }
  }

  return cycles.sort(compareCodePoints);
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
  it('logic/ 아래 모든 .ts 파일에 cc / cc/... 참조 5종이 0건이다', () => {
    const logicFiles = getAllScriptSourceFiles('logic');
    expect(logicFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const { relPath, sourceFile } of logicFiles) {
      for (const hit of collectModuleSpecifiers(sourceFile)) {
        if (isCcSpecifier(hit.specifier)) {
          violations.push(`${relPath}:${hit.line} [${hit.kind}]: "${hit.specifier}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

describe('F172a 고아 .meta 0건 가드', () => {
  it('game/assets/scripts/ 아래 모든 .meta 파일은 대응하는 원본 파일 또는 디렉터리가 존재한다', () => {
    const metaFiles = collectFilesByExt(SCRIPTS_ROOT, '.meta');
    expect(metaFiles.length).toBeGreaterThan(0);

    const orphans: string[] = [];
    for (const metaPath of metaFiles) {
      const targetPath = metaPath.slice(0, -'.meta'.length);
      if (!fs.existsSync(targetPath)) {
        orphans.push(toPosixRel(metaPath));
      }
    }

    expect(orphans, `원본이 삭제된 고아 .meta 파일이 남아 있다:\n${orphans.join('\n')}`).toEqual(
      [],
    );
  });
});

describe('F198 Cocos 데코레이터 JS 원시 생성자 금지 가드 (AST)', () => {
  it('인라인 AST 샘플에서 직접 인자·배열·옵션 type을 검출하고 tooltip/default/CCString은 오탐하지 않는다', () => {
    const sample = parseTsSource(
      'sample-decorators.ts',
      [
        'class Sample {',
        "  @property({ type: [String], tooltip: 'String Number Boolean' })",
        '  a: string[] = [];',
        '  @property(Number)',
        '  b = 0;',
        '  @_decorator.property({ type: Boolean, default: Boolean })',
        '  c = false;',
        "  @type({ 'type': [CCString, Number] })",
        '  d: string[] = [];',
        '  @_decorator.type(Boolean)',
        '  e = false;',
        "  @property({ type: [CCString], tooltip: 'String' })",
        '  ok1: string[] = [];',
        '  @property({ default: 0, min: 0 })',
        '  ok2 = 0;',
        '  @property',
        "  ok3 = 'Number';",
        '  // @property(String)',
        '  ok4 = String(1);',
        '}',
      ].join('\n'),
    );

    expect(findPrimitiveConstructorDecoratorTypes(sample)).toEqual([
      'sample-decorators.ts:2 [@property] String',
      'sample-decorators.ts:4 [@property] Number',
      'sample-decorators.ts:6 [@property] Boolean',
      'sample-decorators.ts:8 [@type] Number',
      'sample-decorators.ts:10 [@type] Boolean',
    ]);
  });

  it('game/assets/scripts/ 아래 모든 .ts 파일에서 @property/@type 타입 인자에 String/Number/Boolean 사용이 0건이다', () => {
    const allFiles = getAllScriptSourceFiles();
    expect(allFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const { sourceFile } of allFiles) {
      violations.push(...findPrimitiveConstructorDecoratorTypes(sourceFile));
    }

    expect(
      violations,
      `Cocos 데코레이터에 JS 원시 생성자 대신 CCString/CCFloat/CCInteger/CCBoolean을 써야 한다:\n${violations.join('\n')}`,
    ).toEqual([]);
  });
});

describe('F198 런타임 정적 모듈 순환 참조 0건 가드 (AST)', () => {
  it('타입 전용 import/export는 제외하고 혼합·side-effect·re-export 간선만 수집한다', () => {
    const sample = parseTsSource(
      'sample-imports.ts',
      [
        "import type { A } from './type-only-1';",
        "import type B from './type-only-2';",
        "import { type C } from './type-only-3';",
        "export type { D } from './type-only-4';",
        "export type * from './type-only-5';",
        "export { type E } from './type-only-6';",
        "import { type F, val } from './mixed-value';",
        "import './side-effect';",
        "export * from './re-export-all';",
        "export { type G, h } from './mixed-re-export';",
        "import DefaultOnly, { type I } from './default-plus-type';",
        "import * as Ns from './ns-value';",
        'void [val, h, DefaultOnly, Ns];',
      ].join('\n'),
    );

    expect(collectRuntimeStaticSpecifiers(sample)).toEqual([
      './mixed-value',
      './side-effect',
      './re-export-all',
      './mixed-re-export',
      './default-plus-type',
      './ns-value',
    ]);
  });

  it('2노드·3노드 순환은 검출하고 비순환 그래프는 빈 배열을 반환한다', () => {
    const cyclic = new Map<string, readonly string[]>([
      ['a', ['b']],
      ['b', ['a', 'c']],
      ['c', ['d']],
      ['d', ['b']],
    ]);
    expect(findModuleCycles(cyclic)).toEqual(['a -> b -> a', 'b -> c -> d -> b']);

    const acyclic = new Map<string, readonly string[]>([
      ['a', ['b', 'c']],
      ['b', ['d']],
      ['c', ['d']],
      ['d', []],
    ]);
    expect(findModuleCycles(acyclic)).toEqual([]);
  });

  it('game/assets/scripts/ 아래 모든 .ts 파일의 런타임 정적 import/re-export 그래프에 순환 참조가 0건이다', () => {
    const allFiles = getAllScriptSourceFiles();
    expect(allFiles.length).toBeGreaterThan(0);

    const moduleKeys = new Set(allFiles.map((f) => toModuleKey(f.absPath)));
    const graph = new Map<string, string[]>();

    for (const { absPath, sourceFile } of allFiles) {
      const fromKey = toModuleKey(absPath);
      const targets = new Set<string>();

      for (const spec of collectRuntimeStaticSpecifiers(sourceFile)) {
        const resolved = resolveModuleSpecifier(absPath, spec);
        if (resolved && moduleKeys.has(resolved)) {
          targets.add(resolved);
        }
      }

      graph.set(fromKey, [...targets].sort(compareCodePoints));
    }

    const cycles = findModuleCycles(graph);
    expect(cycles, `런타임 정적 순환 참조가 감지되었다:\n${cycles.join('\n')}`).toEqual([]);
  });
});
