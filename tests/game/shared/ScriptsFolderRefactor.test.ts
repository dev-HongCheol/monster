import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectFilesByExt,
  collectModuleSpecifiers,
  getAllScriptSourceFiles,
  SCRIPTS_ROOT,
  toPosixRel,
} from '../helpers/ScriptAst';

const DOMAIN_NAME_RE = /^[a-z][a-z0-9-]*$/;

const EXPECTED_DOMAINS: Readonly<Record<'logic' | 'components', readonly string[]>> = {
  logic: ['combat', 'enemy', 'lab', 'player', 'shared', 'spell', 'ui'],
  components: ['combat', 'enemy', 'lab', 'player', 'shared', 'spell'],
};

/** 모듈 지정자가 Cocos 엔진 모듈(`cc` 또는 `cc/...`)인지 판별한다. */
function isCcSpecifier(specifier: string): boolean {
  return specifier === 'cc' || specifier.startsWith('cc/');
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
