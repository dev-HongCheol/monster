import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectIdentifiers,
  collectModuleSpecifiers,
  collectStringLiterals,
  collectTsFiles,
  findForbiddenReferences,
  getAllScriptSourceFiles,
  getScriptSourceFile,
  inspectClass,
  matchesForbiddenSpecifier,
  parseTsSource,
  ROOT,
  resolveModuleSpecifier,
  SCRIPTS_ROOT,
  toPosixRel,
} from '../helpers/ScriptAst';

describe('ScriptAst 공용 AST 헬퍼', () => {
  it('collectModuleSpecifiers는 모듈 참조 5종(8가지 구문)을 검출하고 주석·일반 문자열은 무시한다', () => {
    const sample = `
      // import { Ignored1 } from './ignored-line';
      /* export * from './ignored-block'; */
      const docText = "import { Ignored2 } from 'cc'; require('cc')";
      import { A } from './static';
      import type { B } from './type-only';
      export { C } from './named-export';
      export * from './star-export';
      type D = typeof import('./import-type').default;
      const dyn = () => import('./dynamic');
      const req = require('./cjs');
      const tpl = import(\`./template-dynamic\`);
    `;
    const sf = parseTsSource('sample.ts', sample);
    const hits = collectModuleSpecifiers(sf);

    expect(hits).toEqual([
      { line: 5, specifier: './static', kind: 'import' },
      { line: 6, specifier: './type-only', kind: 'import' },
      { line: 7, specifier: './named-export', kind: 're-export' },
      { line: 8, specifier: './star-export', kind: 're-export' },
      { line: 9, specifier: './import-type', kind: 'import-type' },
      { line: 10, specifier: './dynamic', kind: 'dynamic-import' },
      { line: 11, specifier: './cjs', kind: 'require' },
      { line: 12, specifier: './template-dynamic', kind: 'dynamic-import' },
    ]);
  });

  it('resolveModuleSpecifier는 상대·db://assets/ 경로와 확장자·/index를 정규화하고 외부 모듈은 null을 반환한다', () => {
    const relFrom = 'game/assets/scripts/systems/GameManager.ts';
    const absFrom = path.join(ROOT, relFrom);

    // 상대경로와 db://assets 별칭
    expect(resolveModuleSpecifier(relFrom, './WaveManager')).toBe(
      'game/assets/scripts/systems/WaveManager',
    );
    expect(resolveModuleSpecifier(absFrom, '../logic/shared/LabPort')).toBe(
      'game/assets/scripts/logic/shared/LabPort',
    );
    expect(resolveModuleSpecifier(relFrom, 'db://assets/scripts/logic/lab/LabRuntime.ts')).toBe(
      'game/assets/scripts/logic/lab/LabRuntime',
    );

    // 확장자 6종(.ts/.mts/.cts/.js/.mjs/.cjs) 제거 및 말미 /index 정규화
    for (const ext of ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs']) {
      expect(resolveModuleSpecifier(relFrom, `./Foo${ext}`)).toBe(
        'game/assets/scripts/systems/Foo',
      );
      expect(resolveModuleSpecifier(absFrom, `./dir/index${ext}`)).toBe(
        'game/assets/scripts/systems/dir',
      );
    }
    expect(resolveModuleSpecifier(relFrom, './dir/index')).toBe('game/assets/scripts/systems/dir');

    // 상대/절대 fromFile 결과 동일성
    expect(resolveModuleSpecifier(relFrom, '../components/enemy/EnemyController.js')).toBe(
      resolveModuleSpecifier(absFrom, '../components/enemy/EnemyController.js'),
    );

    // 외부 패키지
    expect(resolveModuleSpecifier(relFrom, 'cc')).toBeNull();
    expect(resolveModuleSpecifier(relFrom, 'cc/env')).toBeNull();
    expect(resolveModuleSpecifier(relFrom, 'node:fs')).toBeNull();
  });

  it('findForbiddenReferences는 모듈 참조 5종·@ccclass·_decorator.ccclass·식별자를 검출하고 오탐을 피한다', () => {
    const forbidden = ['ExperienceManager', 'DeckManager', 'spawnXpItem'] as const;
    const sample = `
      // ExperienceManager DeckManager spawnXpItem 주석
      /* DeckManager 블록 주석 */
      const label = 'ExperienceManager 일반 문자열';
      const decoy = MyExperienceManager;
      import { Foo } from './ExperienceManager.ts';
      export { Bar } from './DeckManager.js';
      type Ref = import('db://assets/scripts/systems/ExperienceManager.mjs').X;
      const dyn = () => import('./DeckManager');
      const req = require('./ExperienceManager.cjs');
      @ccclass('ExperienceManager')
      @_decorator.ccclass('DeckManager')
      export class Holder {
        run() { return this.spawnXpItem(); }
      }
    `;
    const sf = parseTsSource('forbidden.ts', sample);
    const hits = findForbiddenReferences(sf, forbidden);

    expect(matchesForbiddenSpecifier('db://assets/scripts/ExperienceManager.js', forbidden)).toBe(
      'ExperienceManager',
    );
    expect(matchesForbiddenSpecifier('./MyExperienceManager.ts', forbidden)).toBeNull();

    expect(hits.some((h) => h.includes('[import]'))).toBe(true);
    expect(hits.some((h) => h.includes('[re-export]'))).toBe(true);
    expect(hits.some((h) => h.includes('[import-type]'))).toBe(true);
    expect(hits.some((h) => h.includes('[dynamic-import]'))).toBe(true);
    expect(hits.some((h) => h.includes('[require]'))).toBe(true);
    expect(hits.some((h) => h.includes('[ccclass] ExperienceManager'))).toBe(true);
    expect(hits.some((h) => h.includes('[ccclass] DeckManager'))).toBe(true);
    expect(hits.some((h) => h.includes('[identifier] spawnXpItem'))).toBe(true);
    // 주석 줄(2, 3), 일반 문자열(4), 부분 일치 식별자(5)는 검출되지 않아야 한다.
    expect(hits.filter((h) => /:(2|3|4|5) /.test(h))).toEqual([]);
  });

  it('inspectClass는 미존재 클래스·export·@ccclass/_decorator.ccclass·static·프로퍼티·메서드·접근자·@property를 수집한다', () => {
    const sample = `
      @ccclass('AlphaComp')
      export class Alpha {
        static instance: Alpha | null = null;
        @property count = 0;
        @property(Prefab) prefab: Prefab | null = null;
        plainField = 1;
        get value(): number { return this.count; }
        set value(v: number) { this.count = v; }
        get spValue(): number { return this.count; }
        update() {}
      }

      @_decorator.ccclass('BetaComp')
      class Beta {
        @_decorator.property(Node) target: Node | null = null;
        static helper() {}
        run() {}
      }
    `;
    const sf = parseTsSource('classes.ts', sample);

    const missing = inspectClass(sf, 'DoesNotExist');
    expect(missing.found).toBe(false);
    expect(missing.exported).toBe(false);
    expect(missing.ccclassArg).toBeNull();
    expect(missing.members.size).toBe(0);
    expect(missing.staticMembers.size).toBe(0);
    expect(missing.propertyDecorators.size).toBe(0);

    const alpha = inspectClass(sf, 'Alpha');
    expect(alpha.found).toBe(true);
    expect(alpha.exported).toBe(true);
    expect(alpha.ccclassArg).toBe('AlphaComp');
    expect([...alpha.staticMembers]).toEqual(['instance']);
    expect([...alpha.members].sort()).toEqual([
      'count',
      'instance',
      'plainField',
      'prefab',
      'spValue',
      'update',
      'value',
    ]);
    // @property가 없는 일반 필드와 접근자는 직렬화 선언에 포함되지 않아야 한다.
    expect([...alpha.propertyDecorators.entries()]).toEqual([
      ['count', null],
      ['prefab', 'Prefab'],
    ]);
    expect(alpha.propertyDecorators.has('plainField')).toBe(false);
    expect(alpha.propertyDecorators.has('spValue')).toBe(false);

    const beta = inspectClass(sf, 'Beta');
    expect(beta.found).toBe(true);
    expect(beta.exported).toBe(false);
    expect(beta.ccclassArg).toBe('BetaComp');
    expect([...beta.staticMembers]).toEqual(['helper']);
    expect([...beta.members].sort()).toEqual(['helper', 'run', 'target']);
    expect([...beta.propertyDecorators.entries()]).toEqual([['target', 'Node']]);
  });

  it('collectIdentifiers와 collectStringLiterals는 주석을 무시하고 식별자·문자열·무치환 템플릿 리터럴을 수집한다', () => {
    const sample = `
      // ignoredCommentIdent "ignoredCommentString"
      const alpha = 'hello';
      const beta = \`world\`;
      function run(arg: string) { return arg + alpha + beta; }
    `;
    const sf = parseTsSource('tokens.ts', sample);

    const ids = collectIdentifiers(sf);
    expect(ids.has('alpha')).toBe(true);
    expect(ids.has('beta')).toBe(true);
    expect(ids.has('run')).toBe(true);
    expect(ids.has('arg')).toBe(true);
    expect(ids.has('ignoredCommentIdent')).toBe(false);

    const strs = collectStringLiterals(sf);
    expect([...strs].sort()).toEqual(['hello', 'world']);
    expect(strs.has('ignoredCommentString')).toBe(false);
  });

  it('getScriptSourceFile과 getAllScriptSourceFiles는 캐시 참조를 재사용하고 필터·불변성을 보장한다', () => {
    const rel = 'game/assets/scripts/logic/shared/LabPort.ts';
    const abs = path.join(ROOT, rel);
    const backslashRel = rel.replace(/\//g, '\\');
    const dotBackslashRel = `.\\${backslashRel}`;

    expect(toPosixRel(abs)).toBe(rel);
    expect(toPosixRel(`./${rel}`)).toBe(rel);
    expect(toPosixRel(dotBackslashRel)).toBe(rel);

    const sf1 = getScriptSourceFile(rel);
    const sf2 = getScriptSourceFile(abs);
    const sf3 = getScriptSourceFile(backslashRel);
    const sf4 = getScriptSourceFile(dotBackslashRel);
    expect(sf1).toBe(sf2);
    expect(sf1).toBe(sf3);
    expect(sf1).toBe(sf4);

    const tsList = collectTsFiles(SCRIPTS_ROOT);
    const all1 = getAllScriptSourceFiles();
    expect(all1.length).toBe(tsList.length);
    expect(all1.length).toBeGreaterThan(0);

    // 호출자가 반환 배열을 변조해도 내부 캐시는 영향을 받지 않아야 한다.
    (all1 as unknown as unknown[]).length = 0;
    const all2 = getAllScriptSourceFiles();
    expect(all2.length).toBe(tsList.length);

    const logicOnly = getAllScriptSourceFiles('logic');
    expect(logicOnly.length).toBeGreaterThan(0);
    expect(logicOnly.length).toBeLessThan(all2.length);
    expect(logicOnly.every((f) => f.relPath.startsWith('game/assets/scripts/logic/'))).toBe(true);
  });
});
