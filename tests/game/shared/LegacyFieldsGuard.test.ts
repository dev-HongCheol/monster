import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  findForbiddenReferences,
  getAllScriptSourceFiles,
  getScriptSourceFile,
  ROOT,
} from '../helpers/ScriptAst';

const PLAYER_REQUIRED_NUMERIC_FIELDS = [
  'maxHp',
  'collisionRadius',
  'pickupRadius',
  'hurtboxRadius',
  'hurtboxOffsetY',
  'roundDurationSec',
] as const;

/** 인터페이스 선언의 최상위 식별자 멤버 이름 집합을 반환한다. */
function getInterfaceMembers(sf: ts.SourceFile, interfaceName: string): Set<string> | null {
  let members: Set<string> | null = null;

  function visit(node: ts.Node): void {
    if (ts.isInterfaceDeclaration(node) && node.name.text === interfaceName) {
      members = new Set<string>();
      for (const member of node.members) {
        if (member.name && ts.isIdentifier(member.name)) {
          members.add(member.name.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return members;
}

describe('레거시 필드 정리 데이터 JSON 가드 (F202 · F205)', () => {
  it('enemies.json 전 항목이 유한한 0 이상 spDrop을 가지고 xpDrop을 가지지 않는다', () => {
    const enemiesPath = path.join(ROOT, 'game', 'assets', 'resources', 'data', 'enemies.json');
    const enemies = JSON.parse(fs.readFileSync(enemiesPath, 'utf8')) as Array<
      Record<string, unknown>
    >;

    expect(Array.isArray(enemies)).toBe(true);
    expect(enemies.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const enemy of enemies) {
      const id = String(enemy.id ?? '(unknown)');
      if ('xpDrop' in enemy) {
        violations.push(`${id}: 레거시 필드 xpDrop 잔존`);
      }
      const spDrop = enemy.spDrop;
      if (typeof spDrop !== 'number' || !Number.isFinite(spDrop) || spDrop < 0) {
        violations.push(`${id}: spDrop 값이 유한한 0 이상 숫자가 아님 (${String(spDrop)})`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('player.json에 speed가 없고 필수 6개 필드가 유한 숫자로 유지된다', () => {
    const playerPath = path.join(ROOT, 'game', 'assets', 'resources', 'data', 'player.json');
    const player = JSON.parse(fs.readFileSync(playerPath, 'utf8')) as Record<string, unknown>;

    expect('speed' in player).toBe(false);

    for (const field of PLAYER_REQUIRED_NUMERIC_FIELDS) {
      const value = player[field];
      expect(typeof value, `player.json.${field} 타입`).toBe('number');
      expect(Number.isFinite(value), `player.json.${field} 유한성`).toBe(true);
    }
  });
});

describe('레거시 필드 정리 스크립트 AST 가드 (F202 · F205)', () => {
  it('game/assets/scripts 전체에 xpDrop AST 참조가 0건이다', () => {
    const files = getAllScriptSourceFiles();
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const { sourceFile } of files) {
      violations.push(...findForbiddenReferences(sourceFile, ['xpDrop']));
    }

    expect(violations).toEqual([]);
  });

  it('GameTypes.ts의 IEnemyData는 spDrop만 갖고 IPlayerBaseData는 speed를 갖지 않는다', () => {
    const sf = getScriptSourceFile('game/assets/scripts/data/GameTypes.ts');
    const enemyMembers = getInterfaceMembers(sf, 'IEnemyData');
    const playerMembers = getInterfaceMembers(sf, 'IPlayerBaseData');

    expect(enemyMembers).not.toBeNull();
    expect(playerMembers).not.toBeNull();

    expect(enemyMembers?.has('spDrop')).toBe(true);
    expect(enemyMembers?.has('xpDrop')).toBe(false);
    expect(playerMembers?.has('speed')).toBe(false);
  });
});
