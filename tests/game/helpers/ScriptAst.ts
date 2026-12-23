import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** 저장소 루트 절대경로. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** 게임 스크립트 루트 절대경로. */
export const SCRIPTS_ROOT = path.join(ROOT, 'game', 'assets', 'scripts');

const SCRIPT_EXT_RE = /\.(?:[cm]?ts|[cm]?js)$/;

/** 파싱된 게임 스크립트 파일 항목. */
export interface ParsedScriptFile {
  absPath: string;
  relPath: string;
  sourceFile: ts.SourceFile;
}

/** AST에서 추출한 모듈 지정자 구문 종류. */
export type ModuleSpecifierKind =
  | 'import'
  | 're-export'
  | 'import-type'
  | 'dynamic-import'
  | 'require';

/** AST에서 검출한 모듈 지정자 한 건. */
export interface ModuleSpecifierHit {
  line: number;
  specifier: string;
  kind: ModuleSpecifierKind;
}

/** 클래스 선언 검사 결과. */
export interface ClassInspection {
  found: boolean;
  exported: boolean;
  members: Set<string>;
  staticMembers: Set<string>;
  ccclassArg: string | null;
  /** `@property` 또는 `@_decorator.property`가 붙은 프로퍼티 이름과 첫 인자 텍스트(무인자는 `null`). */
  propertyDecorators: Map<string, string | null>;
}

let cachedTsPaths: string[] | null = null;
const sourceFileCache = new Map<string, ts.SourceFile>();
let cachedAllScripts: ParsedScriptFile[] | null = null;

/** 코드포인트 오름차순 비교기 — 로캘에 따라 정렬이 흔들리는 것을 막는다. */
function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 절대경로 또는 저장소 상대경로를 저장소 루트 기준 POSIX 상대경로로 정규화한다.
 * @param filePath 절대경로 또는 상대경로
 */
export function toPosixRel(filePath: string): string {
  const normalizedInput = filePath.replace(/\\/g, '/');
  const absPath = path.isAbsolute(normalizedInput)
    ? normalizedInput
    : path.resolve(ROOT, normalizedInput);
  return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

/**
 * 지정 디렉터리 아래에서 특정 확장자를 가진 파일 경로를 재귀 수집하고 코드포인트 순으로 정렬한다.
 * @param dir 탐색할 디렉터리 절대경로
 * @param ext 확장자 (예: '.ts', '.meta')
 */
export function collectFilesByExt(dir: string, ext: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesByExt(full, ext));
    } else if (entry.isFile() && entry.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results.sort(compareCodePoints);
}

/**
 * 지정 디렉터리 아래 모든 `.ts` 파일 경로를 정렬해 반환한다.
 * 기본값 `SCRIPTS_ROOT`일 때는 캐시된 목록의 복사본을 돌려줘 호출자 변조가 캐시에 번지지 않는다.
 * @param dir 탐색할 디렉터리 절대경로 (기본: `SCRIPTS_ROOT`)
 */
export function collectTsFiles(dir: string = SCRIPTS_ROOT): string[] {
  if (path.resolve(dir) === SCRIPTS_ROOT) {
    if (!cachedTsPaths) {
      cachedTsPaths = collectFilesByExt(SCRIPTS_ROOT, '.ts');
    }
    return [...cachedTsPaths];
  }
  return collectFilesByExt(dir, '.ts');
}

/**
 * TypeScript 소스 문자열을 AST로 파싱한다.
 * @param fileLabel 진단 메시지에 남길 파일 라벨
 * @param source 소스 문자열
 */
export function parseTsSource(fileLabel: string, source: string): ts.SourceFile {
  return ts.createSourceFile(fileLabel, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

/**
 * 게임 스크립트 파일을 POSIX 상대경로 키로 1회 캐싱해 `ts.SourceFile`을 반환한다.
 * @param relOrAbsPath 저장소 상대경로 또는 절대경로
 */
export function getScriptSourceFile(relOrAbsPath: string): ts.SourceFile {
  const relPath = toPosixRel(relOrAbsPath);
  const cached = sourceFileCache.get(relPath);
  if (cached) return cached;

  const absPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(absPath, 'utf8');
  const sf = parseTsSource(relPath, source);
  sourceFileCache.set(relPath, sf);
  return sf;
}

/**
 * `game/assets/scripts/` 전체 `.ts` 파일을 최초 1회 파싱·캐싱해 반환한다.
 * 항상 새 배열을 반환해 호출자의 정렬·변조가 캐시를 오염시키지 않게 한다.
 * @param subDir `game/assets/scripts/` 아래 하위 디렉터리 필터 (예: `'logic'`)
 */
export function getAllScriptSourceFiles(subDir?: string): readonly ParsedScriptFile[] {
  if (!cachedAllScripts) {
    cachedAllScripts = collectTsFiles(SCRIPTS_ROOT).map((absPath) => {
      const relPath = toPosixRel(absPath);
      return {
        absPath,
        relPath,
        sourceFile: getScriptSourceFile(relPath),
      };
    });
  }
  if (!subDir) return [...cachedAllScripts];

  const normalizedSub = subDir.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const prefix = `game/assets/scripts/${normalizedSub}/`;
  return cachedAllScripts.filter((entry) => entry.relPath.startsWith(prefix));
}

/**
 * AST에서 모듈 지정자 5종(정적 import·re-export·ImportTypeNode·동적 import·require)을 수집한다.
 * 주석은 AST 노드가 아니며, 일반 문자열 리터럴은 모듈 지정자 위치가 아니므로 무시한다.
 * @param sf 파싱된 TypeScript 소스 파일
 */
export function collectModuleSpecifiers(sf: ts.SourceFile): ModuleSpecifierHit[] {
  const found: ModuleSpecifierHit[] = [];

  function record(node: ts.Node, specifier: string, kind: ModuleSpecifierKind): void {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    found.push({ line: line + 1, specifier, kind });
  }

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      record(node, node.moduleSpecifier.text, 'import');
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      record(node, node.moduleSpecifier.text, 're-export');
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      record(node, node.argument.literal.text, 'import-type');
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const firstArg = node.arguments[0];
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequireCall = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if ((isDynamicImport || isRequireCall) && ts.isStringLiteralLike(firstArg)) {
        record(node, firstArg.text, isDynamicImport ? 'dynamic-import' : 'require');
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return found;
}

/**
 * 상대경로 및 Cocos `db://assets/*` 모듈 지정자를 확장자·말미 `/index`가 제거된 저장소 POSIX 경로로 해석한다.
 * 외부 패키지(`cc`, `cc/env`, `node:fs` 등)는 `null`을 반환한다.
 * @param fromFile 기준 파일의 절대경로 또는 저장소 상대경로
 * @param specifier 모듈 지정자 문자열
 */
export function resolveModuleSpecifier(fromFile: string, specifier: string): string | null {
  const absFrom = path.isAbsolute(fromFile) ? fromFile : path.resolve(ROOT, fromFile);
  let rawPath: string | null = null;
  if (specifier.startsWith('db://assets/')) {
    rawPath = path.join(ROOT, 'game', 'assets', specifier.slice('db://assets/'.length));
  } else if (specifier.startsWith('.')) {
    rawPath = path.resolve(path.dirname(absFrom), specifier);
  }
  if (!rawPath) return null;

  return toPosixRel(rawPath)
    .replace(SCRIPT_EXT_RE, '')
    .replace(/\/index$/, '');
}

/**
 * 모듈 지정자 전체 또는 경로 세그먼트(스크립트 확장자 제거)가 금지 심볼과 완전 일치하는지 판정한다.
 * @param specifier 모듈 지정자 문자열
 * @param forbidden 금지 심볼명 목록
 */
export function matchesForbiddenSpecifier(
  specifier: string,
  forbidden: readonly string[],
): string | null {
  const normalizedWhole = specifier.replace(SCRIPT_EXT_RE, '');
  for (const sym of forbidden) {
    if (specifier === sym || normalizedWhole === sym) return sym;
  }

  const segments = specifier.split(/[\\/]/);
  for (const seg of segments) {
    const clean = seg.replace(SCRIPT_EXT_RE, '');
    for (const sym of forbidden) {
      if (clean === sym) return sym;
    }
  }
  return null;
}

/** 호출 표현식이 `ccclass(...)` 또는 `_decorator.ccclass(...)`인지 판별한다. */
function isCcclassCall(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr) && expr.text === 'ccclass') return true;
  return (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === '_decorator' &&
    expr.name.text === 'ccclass'
  );
}

/**
 * AST에서 금지 심볼 참조(모듈 지정자 5종·`@ccclass`/`_decorator.ccclass` 인자·식별자)를 찾는다.
 * 주석과 일반 문자열 리터럴은 무시하며, 부분 일치 식별자 오탐을 막기 위해 정확 일치만 잡는다.
 * @param sf 파싱된 TypeScript 소스 파일
 * @param forbidden 금지 심볼명 목록
 */
export function findForbiddenReferences(sf: ts.SourceFile, forbidden: readonly string[]): string[] {
  const hits: string[] = [];
  const forbiddenSet = new Set(forbidden);

  for (const hit of collectModuleSpecifiers(sf)) {
    const matched = matchesForbiddenSpecifier(hit.specifier, forbidden);
    if (matched) {
      hits.push(`${sf.fileName}:${hit.line} [${hit.kind}] ${hit.specifier}`);
    }
  }

  function addHit(kind: string, name: string, node: ts.Node): void {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    hits.push(`${sf.fileName}:${line + 1} [${kind}] ${name}`);
  }

  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node) && node.arguments.length >= 1 && isCcclassCall(node.expression)) {
      const arg0 = node.arguments[0];
      if (ts.isStringLiteralLike(arg0) && forbiddenSet.has(arg0.text)) {
        addHit('ccclass', arg0.text, arg0);
      }
    } else if (ts.isIdentifier(node) && forbiddenSet.has(node.text)) {
      addHit('identifier', node.text, node);
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return hits;
}

/** 표현식이 `property` 또는 `_decorator.property` 참조인지 판별한다. */
function isPropertyRef(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr) && expr.text === 'property') return true;
  return (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === '_decorator' &&
    expr.name.text === 'property'
  );
}

/** 프로퍼티 선언에서 `@property`/`@_decorator.property` 데코레이터와 첫 인자 텍스트를 읽는다. */
function readPropertyDecorator(
  member: ts.PropertyDeclaration,
  sf: ts.SourceFile,
): { hasProperty: boolean; arg: string | null } {
  const decorators = ts.canHaveDecorators(member) ? (ts.getDecorators(member) ?? []) : [];
  for (const dec of decorators) {
    const expr = dec.expression;
    if (isPropertyRef(expr)) {
      return { hasProperty: true, arg: null };
    }
    if (ts.isCallExpression(expr) && isPropertyRef(expr.expression)) {
      const arg = expr.arguments.length >= 1 ? expr.arguments[0].getText(sf).trim() : null;
      return { hasProperty: true, arg };
    }
  }
  return { hasProperty: false, arg: null };
}

/**
 * 클래스 선언의 존재·`export`·`@ccclass`/`_decorator.ccclass` 인자·멤버·정적 멤버·`@property` 선언을 검사한다.
 * 프로퍼티·메서드·`get`/`set` 접근자 이름을 `members`에 수집하고, `propertyDecorators`에는 프로퍼티 선언의 `@property`만 담는다.
 * @param sf 파싱된 TypeScript 소스 파일
 * @param className 대상 클래스명
 */
export function inspectClass(sf: ts.SourceFile, className: string): ClassInspection {
  let found = false;
  let exported = false;
  let ccclassArg: string | null = null;
  const members = new Set<string>();
  const staticMembers = new Set<string>();
  const propertyDecorators = new Map<string, string | null>();

  function visit(node: ts.Node): void {
    if (ts.isClassDeclaration(node) && node.name?.text === className) {
      found = true;
      const modifiers = ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : [];
      exported = modifiers.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

      const decorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
      for (const dec of decorators) {
        const expr = dec.expression;
        if (
          ts.isCallExpression(expr) &&
          isCcclassCall(expr.expression) &&
          expr.arguments.length === 1 &&
          ts.isStringLiteralLike(expr.arguments[0])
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
          if (ts.isPropertyDeclaration(member)) {
            const propDec = readPropertyDecorator(member, sf);
            if (propDec.hasProperty) {
              propertyDecorators.set(member.name.text, propDec.arg);
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return { found, exported, members, staticMembers, ccclassArg, propertyDecorators };
}

/**
 * 하위 AST 전체의 `Identifier.text` 집합을 반환한다.
 * @param root 탐색 루트 AST 노드
 */
export function collectIdentifiers(root: ts.Node): Set<string> {
  const identifiers = new Set<string>();
  function visit(node: ts.Node): void {
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(root);
  return identifiers;
}

/**
 * 하위 AST 전체의 문자열·무치환 템플릿 리터럴 텍스트 집합을 반환한다.
 * @param root 탐색 루트 AST 노드
 */
export function collectStringLiterals(root: ts.Node): Set<string> {
  const literals = new Set<string>();
  function visit(node: ts.Node): void {
    if (ts.isStringLiteralLike(node)) literals.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(root);
  return literals;
}
