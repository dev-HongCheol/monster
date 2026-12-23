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

const FORBIDDEN_SYMBOLS = ['ExperienceManager', 'DeckManager', 'spawnXpItem', '_xpPool'] as const;

describe('F174a .meta UUID 불변 가드', () => {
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
  it('SpDropManager와 GrowthStatProvider가 export·@ccclass·static instance 싱글톤 계약을 유지한다', () => {
    for (const name of ['SpDropManager', 'GrowthStatProvider'] as const) {
      const rel = `game/assets/scripts/systems/${name}.ts`;
      const info = inspectClass(getScriptSourceFile(rel), name);

      expect(info.found, `${rel}에 ${name} 클래스가 존재해야 한다`).toBe(true);
      expect(info.exported, `${name}은 export돼야 한다`).toBe(true);
      expect(info.ccclassArg).toBe(name);
      expect(info.staticMembers.has('instance'), `${name}.instance가 static이어야 한다`).toBe(true);
    }
  });
});

describe('F174a 전체 스크립트 구 심볼 0건 가드', () => {
  it('game/assets/scripts/**/*.ts 전체에 ExperienceManager·DeckManager·spawnXpItem·_xpPool 코드 참조가 0건이다', () => {
    const files = getAllScriptSourceFiles();
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const { sourceFile } of files) {
      violations.push(...findForbiddenReferences(sourceFile, FORBIDDEN_SYMBOLS));
    }

    expect(violations).toEqual([]);
  });
});
