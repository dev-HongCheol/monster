import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { GameState } from '../../../game/assets/scripts/data/GameTypes';
import {
  barRatio,
  formatNumber,
  formatTimer,
} from '../../../game/assets/scripts/logic/ui/HudFormatLogic';
import { pauseToggleAction } from '../../../game/assets/scripts/logic/ui/PauseMenuLogic';
import {
  collectIdentifiers,
  collectModuleSpecifiers,
  collectStringLiterals,
  getAllScriptSourceFiles,
  getScriptSourceFile,
  matchesForbiddenSpecifier,
  ROOT,
} from '../helpers/ScriptAst';

describe('P-2b 타입·모듈 절단 정적 계약 (AST)', () => {
  it('전체 게임 스크립트에 삭제된 모듈 참조 5종, data/cards·data/experience 로드, IXPData 참조가 0건이다', () => {
    const files = getAllScriptSourceFiles();
    expect(files.length).toBeGreaterThan(0);

    const forbiddenModules = ['DeckLogic', 'ExperienceLogic', 'CardSelectPanel'];
    const forbiddenDataPaths = new Set(['data/cards', 'data/experience']);
    const violations: string[] = [];

    for (const { relPath, sourceFile } of files) {
      for (const hit of collectModuleSpecifiers(sourceFile)) {
        if (matchesForbiddenSpecifier(hit.specifier, forbiddenModules)) {
          violations.push(`${relPath}:${hit.line} [${hit.kind}] "${hit.specifier}"`);
        }
      }
      for (const lit of collectStringLiterals(sourceFile)) {
        if (forbiddenDataPaths.has(lit)) {
          violations.push(`${relPath}: forbidden data path "${lit}"`);
        }
      }
      if (collectIdentifiers(sourceFile).has('IXPData')) {
        violations.push(`${relPath}: forbidden identifier "IXPData"`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('GameTypes.ts의 GameState에 LevelUp이 없고 IXPData 인터페이스가 제거됐다', () => {
    const sf = getScriptSourceFile('game/assets/scripts/data/GameTypes.ts');
    const enumMembers: string[] = [];
    let hasIxpDataInterface = false;

    function visit(node: ts.Node): void {
      if (ts.isEnumDeclaration(node) && node.name.text === 'GameState') {
        for (const m of node.members) {
          if (ts.isIdentifier(m.name)) enumMembers.push(m.name.text);
        }
      }
      if (ts.isInterfaceDeclaration(node) && node.name.text === 'IXPData') {
        hasIxpDataInterface = true;
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);

    expect(enumMembers).not.toContain('LevelUp');
    expect(hasIxpDataInterface).toBe(false);
  });
});

describe('P-2b i18n 카탈로그·실험실 정합', () => {
  const REMOVED_KEYS = [
    'hud.level',
    'card.add_magic',
    'card.damage_boost.name',
    'card.damage_boost.desc',
    'card.cooldown_reduce.name',
    'card.cooldown_reduce.desc',
    'card.hp_up.name',
    'card.hp_up.desc',
    'card.move_speed_up.name',
    'card.move_speed_up.desc',
    'card.pickup_range_up.name',
    'card.pickup_range_up.desc',
  ] as const;

  const PRESERVED_UPGRADE_KEYS = [
    'card.spell_upgrade.name',
    'card.spell_upgrade.desc',
    'card.category_upgrade.name',
    'card.category_upgrade.desc',
  ] as const;

  it('ko.json과 en.json에서 삭제된 12개 키가 없고 P-3a 경계 키 4개는 유지된다', () => {
    const ko = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'game/assets/resources/i18n/ko.json'), 'utf8'),
    ) as Record<string, unknown>;
    const en = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'game/assets/resources/i18n/en.json'), 'utf8'),
    ) as Record<string, unknown>;

    const remainingKo = REMOVED_KEYS.filter((k) => k in ko);
    const remainingEn = REMOVED_KEYS.filter((k) => k in en);
    expect(remainingKo).toEqual([]);
    expect(remainingEn).toEqual([]);

    for (const key of PRESERVED_UPGRADE_KEYS) {
      expect(key in ko, `ko.json에 ${key}가 P-3a 전까지 유지돼야 한다`).toBe(true);
      expect(key in en, `en.json에 ${key}가 P-3a 전까지 유지돼야 한다`).toBe(true);
    }
  });

  it('FontProbe._tallestCard()가 삭제된 정적 카드 5종을 참조하지 않는다', () => {
    const sf = getScriptSourceFile('game/assets/scripts/components/lab/FontProbe.ts');
    let tallestCardMethod: ts.MethodDeclaration | null = null;
    function visit(node: ts.Node): void {
      if (
        ts.isMethodDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === '_tallestCard'
      ) {
        tallestCardMethod = node;
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
    expect(tallestCardMethod).not.toBeNull();

    const literals = tallestCardMethod
      ? collectStringLiterals(tallestCardMethod)
      : new Set<string>();
    const removedCardIds = [
      'damage_boost',
      'cooldown_reduce',
      'hp_up',
      'move_speed_up',
      'pickup_range_up',
    ];
    for (const id of removedCardIds) {
      expect(literals.has(id), `FontProbe._tallestCard에 삭제된 카드 id "${id}"가 남아 있다`).toBe(
        false,
      );
    }
    expect(literals.has('card.spell_upgrade.desc')).toBe(true);
    expect(literals.has('card.category_upgrade.desc')).toBe(true);
  });
});

describe('P-2b 유지 동작 회귀 — PauseMenuLogic & HudFormatLogic', () => {
  it('pauseToggleAction이 Playing·Paused·GameOver·Victory 4상태에서 기대 동작을 반환한다', () => {
    expect(pauseToggleAction(GameState.Playing)).toBe('pause');
    expect(pauseToggleAction(GameState.Paused)).toBe('resume');
    expect(pauseToggleAction(GameState.GameOver)).toBe('ignore');
    expect(pauseToggleAction(GameState.Victory)).toBe('ignore');
  });

  it('HudFormatLogic.barRatio·formatTimer·formatNumber가 경계 입력을 포함해 정상 동작한다', () => {
    expect(barRatio(50, 100)).toBe(0.5);
    expect(barRatio(150, 100)).toBe(1);
    expect(barRatio(-10, 100)).toBe(0);
    expect(barRatio(10, 0)).toBe(0);

    expect(formatTimer(65.9)).toBe('01:05');
    expect(formatTimer(-5)).toBe('00:00');
    expect(formatTimer(6000)).toBe('100:00');

    expect(formatNumber(1234567.8)).toBe('1,234,567');
    expect(formatNumber(-1050.9)).toBe('-1,050');
    expect(formatNumber(-0.4)).toBe('0');
  });
});
