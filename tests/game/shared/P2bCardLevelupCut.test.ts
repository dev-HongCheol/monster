import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { GameState } from '../../../game/assets/scripts/data/GameTypes';
import {
  barRatio,
  formatNumber,
  formatTimer,
} from '../../../game/assets/scripts/logic/ui/HudFormatLogic';
import { pauseToggleAction } from '../../../game/assets/scripts/logic/ui/PauseMenuLogic';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

const SCRIPTS_ROOT = path.join(ROOT, 'game', 'assets', 'scripts');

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

/** 저장소 상대 경로의 TypeScript 파일을 AST로 파싱한다. */
function parseTsFile(relPath: string): ts.SourceFile {
  const full = path.join(ROOT, relPath);
  const src = fs.readFileSync(full, 'utf8');
  return ts.createSourceFile(relPath, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

/** 클래스 선언에서 프로퍼티·메서드·접근자 이름을 수집한다. */
function collectClassMembers(sf: ts.SourceFile, className: string): Set<string> {
  const members = new Set<string>();
  function visit(node: ts.Node): void {
    if (ts.isClassDeclaration(node) && node.name?.text === className) {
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
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return members;
}

/** 파일의 import 구문에서 모듈 지정자(문자열) 목록을 수집한다. */
function collectImportSpecifiers(sf: ts.SourceFile): string[] {
  const specifiers: string[] = [];
  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      specifiers.push(stmt.moduleSpecifier.text);
    }
  }
  return specifiers;
}

/** 파일의 import 구문에서 가져온 바인딩 식별자 이름 목록을 수집한다. */
function collectImportedNames(sf: ts.SourceFile): Set<string> {
  const names = new Set<string>();
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !stmt.importClause) continue;
    const { name, namedBindings } = stmt.importClause;
    if (name) names.add(name.text);
    if (namedBindings && ts.isNamedImports(namedBindings)) {
      for (const el of namedBindings.elements) names.add(el.name.text);
    }
  }
  return names;
}

/** AST 서브트리 안의 모든 식별자 이름을 수집한다. */
function collectIdentifiers(root: ts.Node): Set<string> {
  const ids = new Set<string>();
  function visit(node: ts.Node): void {
    if (ts.isIdentifier(node)) ids.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(root);
  return ids;
}

/** AST 서브트리 안의 모든 문자열 리터럴 값을 수집한다. */
function collectStringLiterals(root: ts.Node): Set<string> {
  const literals = new Set<string>();
  function visit(node: ts.Node): void {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      literals.add(node.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(root);
  return literals;
}

describe('P-2b 영구 절단 파일 부재', () => {
  const DELETED_SCRIPTS = ['DeckLogic.ts', 'ExperienceLogic.ts', 'CardSelectPanel.ts'] as const;
  const DELETED_DATA_FILES = [
    'game/assets/resources/data/cards.json',
    'game/assets/resources/data/experience.json',
  ] as const;

  it('삭제 대상 스크립트 3개와 데이터 JSON 2개가 저장소에 존재하지 않는다', () => {
    const scriptBasenames = new Set(collectTsFiles(SCRIPTS_ROOT).map((f) => path.basename(f)));
    const remainingScripts = DELETED_SCRIPTS.filter((name) => scriptBasenames.has(name));
    const remainingData = DELETED_DATA_FILES.filter((rel) => fs.existsSync(path.join(ROOT, rel)));
    expect([...remainingScripts, ...remainingData]).toEqual([]);
  });
});

describe('P-2b 타입·매니저·HUD 절단 정적 계약 (AST)', () => {
  it('전체 게임 스크립트에 삭제된 모듈 import, data/cards·data/experience 로드, IXPData 참조가 0건이다', () => {
    const files = collectTsFiles(SCRIPTS_ROOT);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenModules = ['DeckLogic', 'ExperienceLogic', 'CardSelectPanel'];
    const forbiddenDataPaths = new Set(['data/cards', 'data/experience']);
    const violations: string[] = [];

    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      const sf = parseTsFile(rel);

      for (const spec of collectImportSpecifiers(sf)) {
        if (forbiddenModules.some((name) => spec.includes(name))) {
          violations.push(`${rel}: forbidden import "${spec}"`);
        }
      }
      for (const lit of collectStringLiterals(sf)) {
        if (forbiddenDataPaths.has(lit)) {
          violations.push(`${rel}: forbidden data path "${lit}"`);
        }
      }
      if (collectIdentifiers(sf).has('IXPData')) {
        violations.push(`${rel}: forbidden identifier "IXPData"`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('GameTypes.ts의 GameState에 LevelUp이 없고 IXPData 인터페이스가 제거됐다', () => {
    const sf = parseTsFile('game/assets/scripts/data/GameTypes.ts');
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

    expect(enumMembers).toEqual(['Playing', 'GameOver', 'Victory', 'Paused']);
    expect(hasIxpDataInterface).toBe(false);
  });

  it('GameManager.ts에 enterLevelUp·resumeFromLevelUp·setOnLevelUp 참조가 없다', () => {
    const sf = parseTsFile('game/assets/scripts/systems/GameManager.ts');
    const members = collectClassMembers(sf, 'GameManager');
    const ids = collectIdentifiers(sf);

    expect(members.has('enterLevelUp')).toBe(false);
    expect(members.has('resumeFromLevelUp')).toBe(false);
    expect(ids.has('setOnLevelUp')).toBe(false);
  });

  it('GrowthStatProvider.ts는 카드 드로우·적용·패시브를 제거하고 강화 배율·DEV 시드만 유지한다', () => {
    const sf = parseTsFile('game/assets/scripts/systems/GrowthStatProvider.ts');
    const members = collectClassMembers(sf, 'GrowthStatProvider');

    const removed = [
      'drawCards',
      'applyCard',
      '_isMaxedGlobalCard',
      'debugEnhancement',
      'maxHpBonus',
      'moveSpeedBonus',
      'pickupRangeBonus',
      'maxHpLevel',
      'moveSpeedLevel',
      'pickupLevel',
    ];
    for (const name of removed) {
      expect(members.has(name), `GrowthStatProvider.${name}이 제거돼야 한다`).toBe(false);
    }

    const kept = [
      'damageFactor',
      'effectiveCooldown',
      'effectiveProjectileCount',
      'projectilePenaltyFactor',
      'rangeFactor',
      'durationFactor',
      'resultSpellSnapshots',
      'applyDebugSeed',
    ];
    for (const name of kept) {
      expect(members.has(name), `GrowthStatProvider.${name}은 유지돼야 한다`).toBe(true);
    }
  });

  it('SpDropManager.ts는 레벨업 경로를 제거하고 드롭 풀링과 collectedAmount 수집을 제공한다', () => {
    const sf = parseTsFile('game/assets/scripts/systems/SpDropManager.ts');
    const members = collectClassMembers(sf, 'SpDropManager');
    const imported = collectImportedNames(sf);

    expect(imported.has('GrowthStatProvider')).toBe(false);
    expect(imported.has('ExperienceLogic')).toBe(false);

    for (const name of ['setOnLevelUp', 'addXp', 'level', 'currentXp', 'requiredXp']) {
      expect(members.has(name), `SpDropManager.${name}이 제거돼야 한다`).toBe(false);
    }
    for (const name of ['collectedAmount', 'addCollected', 'spawnSpCrystal']) {
      expect(members.has(name), `SpDropManager.${name}이 존재해야 한다`).toBe(true);
    }
  });

  it('HudController.ts와 HudFormatLogic.ts에서 카드 패널·XP 바 채움·barFillStartX가 제거됐다', () => {
    const hudSf = parseTsFile('game/assets/scripts/ui/HudController.ts');
    const hudMembers = collectClassMembers(hudSf, 'HudController');
    const hudImported = collectImportedNames(hudSf);

    for (const name of ['cardSelectPanel', '_prevState', '_handleStateChange', '_updateXpInfo']) {
      expect(hudMembers.has(name), `HudController.${name}이 제거돼야 한다`).toBe(false);
    }
    // SpDropManager는 P-2c에서 HUD 라운드 누적 SP(hud.sp) 표시에 재연결됐으므로 제외한다.
    for (const name of ['barFillStartX', 'GameState']) {
      expect(hudImported.has(name), `HudController에서 ${name} import가 제거돼야 한다`).toBe(false);
    }
    // VfxLab UI 몫 측정 호환과 P-2c SP 라벨 재활용을 위해 levelLabel 프로퍼티는 유지한다.
    expect(hudMembers.has('levelLabel')).toBe(true);

    const fmtSf = parseTsFile('game/assets/scripts/logic/ui/HudFormatLogic.ts');
    const exportedFns = new Set<string>();
    for (const stmt of fmtSf.statements) {
      if (ts.isFunctionDeclaration(stmt) && stmt.name) exportedFns.add(stmt.name.text);
    }
    expect(exportedFns.has('barFillStartX')).toBe(false);
    expect(exportedFns.has('barRatio')).toBe(true);
    expect(exportedFns.has('formatTimer')).toBe(true);
    expect(exportedFns.has('formatNumber')).toBe(true);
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
    const sf = parseTsFile('game/assets/scripts/components/lab/FontProbe.ts');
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
