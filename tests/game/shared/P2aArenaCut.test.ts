import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  engagementRadius,
  isOutsideViewBounds,
  MIN_SPAWN_MARGIN,
  maxSpawnDistance,
  offViewSpawnPoint,
} from '../../../game/assets/scripts/logic/enemy/SpawnGeometry';
import {
  type Facing,
  frameName,
  stackOrder,
  validateLayers,
} from '../../../game/assets/scripts/logic/player/PlayerLayerLogic';
import { FireSchedulerLogic } from '../../../game/assets/scripts/logic/spell/FireSchedulerLogic';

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

const ITERATOR_METHODS = new Set(['keys', 'values', 'entries']);
const ITERABLE_CTORS = new Set(['Set', 'Map']);

/** 괄호·타입 단언 래퍼를 벗겨 펼치기 대상의 핵심 표현식을 꺼낸다. */
function unwrapExpression(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (true) {
    if (ts.isParenthesizedExpression(current)) {
      current = current.expression;
    } else if (
      ts.isAsExpression(current) ||
      ts.isTypeAssertionExpression(current) ||
      ts.isNonNullExpression(current) ||
      ts.isSatisfiesExpression(current)
    ) {
      current = current.expression;
    } else {
      return current;
    }
  }
}

/**
 * TypeScript AST에서 비배열 이터레이터 펼치기를 검출한다.
 * - `...<expr>.(keys|values|entries)()` (여러 줄 체이닝 포함)
 * - `...new Set<T>(...)` / `...new Map<K, V>(...)` (제네릭 인자 포함)
 * 참고: 지역 변수에 담은 Set/Map 펼치기(`[...mySet]`)는 타입 체커 심볼 해석이 필요한 영역이라
 * 구문 트리 단건 파싱의 한계이며, 여기서는 메서드 호출·생성자 펼치기를 전수 차단한다.
 */
function findIteratorSpreads(source: string, fileLabel: string): string[] {
  const sf = ts.createSourceFile(fileLabel, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const violations: string[] = [];

  function visit(node: ts.Node): void {
    if (ts.isSpreadElement(node)) {
      const expr = unwrapExpression(node.expression);
      const isStandardObjectMethod =
        ts.isCallExpression(expr) &&
        ts.isPropertyAccessExpression(expr.expression) &&
        ts.isIdentifier(expr.expression.expression) &&
        expr.expression.expression.text === 'Object';
      const isIteratorCall =
        !isStandardObjectMethod &&
        ts.isCallExpression(expr) &&
        ts.isPropertyAccessExpression(expr.expression) &&
        ITERATOR_METHODS.has(expr.expression.name.text);
      const isIterableCtor =
        ts.isNewExpression(expr) &&
        ts.isIdentifier(expr.expression) &&
        ITERABLE_CTORS.has(expr.expression.text);

      if (isIteratorCall || isIterableCtor) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        const snippet = node.getText(sf).replace(/\s+/g, ' ').trim();
        violations.push(`${fileLabel}:${line + 1}: ${snippet}`);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return violations;
}

describe('F150 정적 가드 — game/assets/scripts/**/*.ts 이터레이터 펼치기 금지', () => {
  it('모든 게임 스크립트에 Map/Set 이터레이터 펼치기가 0건이다', () => {
    const files = collectTsFiles(SCRIPTS_ROOT);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      violations.push(...findIteratorSpreads(raw, rel));
    }

    expect(
      violations,
      `Cocos 웹 빌드 Babel loose 모드 호환 위반(Array.from 사용 필요):\n${violations.join('\n')}`,
    ).toEqual([]);
  });

  it('AST 검출기가 줄바꿈 메서드 호출·제네릭 생성자·함수 인자 펼치기를 잡고 Object.keys/values/entries는 허용한다', () => {
    const sample = `
      const m = new Map<string, number>();
      const record = { a: 1, b: 2 };
      // 주석 속 [...m.keys()]는 무시한다
      const text = '[...new Set<string>()]';
      const ok = [
        ...arr,
        ...Array.from(m.keys()),
        ...Object.keys(record),
        ...Object.values(record),
        ...Object.entries(record),
      ];
      const multi = [
        ...m
          .keys(),
      ];
      const genericSet = [...new Set<string>(['a'])];
      const genericMap = [...new Map<string, number>()];
      fn(...m.values());
    `;
    const found = findIteratorSpreads(sample, 'sample.ts');
    expect(found).toHaveLength(4);
    expect(found[0]).toContain('.keys()');
    expect(found[1]).toContain('new Set<string>');
    expect(found[2]).toContain('new Map<string, number>');
    expect(found[3]).toContain('m.values()');
  });
});

describe('F150 동작 회귀 — PlayerLayerLogic.validateLayers & FireSchedulerLogic.tick', () => {
  const FACINGS: readonly Facing[] = ['front', 'back', 'left', 'right'];

  function makeLayerNames(
    layer: string,
    facings: readonly Facing[],
    idleCount: number,
    walkCount = 0,
  ): string[] {
    const names: string[] = [];
    for (const facing of facings) {
      for (let i = 0; i < idleCount; i++) {
        names.push(frameName(layer, 'idle', facing, i));
      }
      for (let i = 0; i < walkCount; i++) {
        names.push(frameName(layer, 'walk', facing, i));
      }
    }
    return names;
  }

  it('validateLayers — 정상 세트는 빈 배열을 반환한다', () => {
    const namesByLayer = {
      body: makeLayerNames('body', FACINGS, 3, 4),
      topA: makeLayerNames('topA', FACINGS, 3, 4),
    };
    expect(validateLayers(namesByLayer, FACINGS)).toEqual([]);
  });

  it('validateLayers — 한 층만 프레임이 누락되면 reason=layers로 보고한다', () => {
    const namesByLayer = {
      body: makeLayerNames('body', FACINGS, 3),
      topA: makeLayerNames('topA', FACINGS, 3).filter((n) => n !== 'topA_idle_front_02'),
    };
    const mismatches = validateLayers(namesByLayer, FACINGS);
    expect(mismatches).toEqual([
      {
        facing: 'front',
        action: 'idle',
        counts: { body: 3, topA: 2 },
        reason: 'layers',
      },
    ]);
  });

  it('validateLayers — 한 방향의 프레임 수가 적으면 reason=facings로 보고한다', () => {
    const dropBack = (names: string[]) => names.filter((n) => !n.endsWith('_back_02'));
    const namesByLayer = {
      body: dropBack(makeLayerNames('body', FACINGS, 3)),
      topA: dropBack(makeLayerNames('topA', FACINGS, 3)),
    };
    const mismatches = validateLayers(namesByLayer, FACINGS);
    expect(mismatches).toEqual([
      {
        facing: 'back',
        action: 'idle',
        counts: { body: 2, topA: 2 },
        reason: 'facings',
      },
    ]);
  });

  it('validateLayers — facings 인자로 모든 층에서 통째로 빠진 방향을 0장으로 잡아낸다', () => {
    const withoutLeft: readonly Facing[] = ['front', 'back', 'right'];
    const namesByLayer = {
      body: makeLayerNames('body', withoutLeft, 3),
      topA: makeLayerNames('topA', withoutLeft, 3),
    };
    const mismatches = validateLayers(namesByLayer, FACINGS);
    expect(mismatches).toEqual([
      {
        facing: 'left',
        action: 'idle',
        counts: { body: 0, topA: 0 },
        reason: 'facings',
      },
    ]);
  });

  it('FireSchedulerLogic.tick — 로드아웃에서 빠진 마법 타이머를 정리하고 재추가 시 즉시 준비된다', () => {
    const scheduler = new FireSchedulerLogic();
    scheduler.tick(0.1, ['fireball', 'ice_bolt']);
    scheduler.consume('fireball', 5);
    scheduler.consume('ice_bolt', 5);
    expect(scheduler.isReady('fireball')).toBe(false);
    expect(scheduler.isReady('ice_bolt')).toBe(false);

    // ice_bolt가 로드아웃에서 제거되면 타이머도 제거된다
    scheduler.tick(0.5, ['fireball']);
    expect(scheduler.isReady('ice_bolt')).toBe(false);

    // ice_bolt가 다시 추가되면 이전 쿨다운이 남지 않고 즉시 발사 준비(0) 상태가 된다
    scheduler.tick(0.1, ['fireball', 'ice_bolt']);
    expect(scheduler.isReady('ice_bolt')).toBe(true);
    expect(scheduler.isReady('fireball')).toBe(false);
  });
});

describe('P-2a 절단 계약 — Facing 이전, 아레나 없는 SpawnField, 동적 뷰 경계', () => {
  it('PlayerLayerLogic이 Facing 타입을 직접 내보내고 4방향 모두 유효한 stackOrder를 반환한다', () => {
    const facings: readonly Facing[] = ['front', 'back', 'left', 'right'];
    for (const facing of facings) {
      const order = stackOrder(facing);
      expect(order).toHaveLength(4);
      expect(new Set(order)).toEqual(new Set(['body', 'top', 'staff', 'shield']));
    }
  });

  it('SpawnGeometry.offViewSpawnPoint가 arena·radius·player 없이 뷰 밖 4변 위 유한 좌표를 반환한다', () => {
    const viewHalfW = 640;
    const viewHalfH = 360;
    const margin = 100;
    const field = {
      cam: { x: 0, y: 0 },
      viewHalfW,
      viewHalfH,
      margin,
    };

    const hw = viewHalfW + Math.max(margin, MIN_SPAWN_MARGIN);
    const hh = viewHalfH + Math.max(margin, MIN_SPAWN_MARGIN);
    const engage = engagementRadius(viewHalfW, viewHalfH, margin);
    const maxDist = maxSpawnDistance(viewHalfW, viewHalfH, margin);

    for (let i = 0; i <= 100; i++) {
      const p = offViewSpawnPoint(field, i / 100);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      const onVertical = Math.abs(Math.abs(p.x) - hw) < 1e-6 && Math.abs(p.y) <= hh + 1e-6;
      const onHorizontal = Math.abs(Math.abs(p.y) - hh) < 1e-6 && Math.abs(p.x) <= hw + 1e-6;
      expect(onVertical || onHorizontal).toBe(true);

      const dist = Math.hypot(p.x, p.y);
      expect(dist).toBeLessThanOrEqual(engage + 1e-6);
      expect(engage).toBeLessThan(maxDist);
    }
  });

  it('isOutsideViewBounds — 비행 중 창이 360→640으로 넓어져도 새 화면 안 발사체(x=561)를 회수하지 않는다', () => {
    const margin = 200;
    const fallback = 800;
    // 좁은 창(360)에서 바깥(+x)으로 나가는 탄은 360+200=560을 넘어 화면 밖
    expect(isOutsideViewBounds(561, 0, 1, 0, 360, 360, 0, 0, margin, fallback)).toBe(true);
    // 비행 중 창이 넓어져 640이 되면 640+200=840 안쪽이므로 회수하지 않는다
    expect(isOutsideViewBounds(561, 0, 1, 0, 640, 360, 0, 0, margin, fallback)).toBe(false);
    expect(isOutsideViewBounds(841, 0, 1, 0, 640, 360, 0, 0, margin, fallback)).toBe(true);
    // 카메라 뷰가 0이면 visibleSize 폴백을 사용하고, 둘 다 비정상이면 defaultHalf를 사용한다
    expect(isOutsideViewBounds(839, 0, 1, 0, 0, 0, 1280, 720, margin, fallback)).toBe(false);
    expect(isOutsideViewBounds(841, 0, 1, 0, 0, 0, 1280, 720, margin, fallback)).toBe(true);
    expect(isOutsideViewBounds(800, 0, 1, 0, 0, 0, 0, 0, margin, fallback)).toBe(false);
    expect(isOutsideViewBounds(801, 0, 1, 0, 0, 0, Number.NaN, Number.NaN, margin, fallback)).toBe(
      true,
    );
  });

  it('isOutsideViewBounds — 세로 창(viewHalfW=162)에서 경계 밖 진입 적 탄은 유지하고 바깥 이탈 탄은 회수한다', () => {
    const margin = 200;
    const fallback = 800;
    // 360×800 세로 창(viewHalfW=162, limitW=362)에서 이무기(x=378)가 중앙으로 쏜 진입 탄
    expect(isOutsideViewBounds(372.67, 0, -1, 0, 162, 360, 0, 0, margin, fallback)).toBe(false);
    // 중앙을 지나 반대편 한계(-362)를 넘으면 즉시 회수된다
    expect(isOutsideViewBounds(-363, 0, -1, 0, 162, 360, 0, 0, margin, fallback)).toBe(true);
    // 같은 위치라도 바깥(+x)으로 멀어지거나 정지(0,0)한 탄은 즉시 회수된다
    expect(isOutsideViewBounds(372.67, 0, 1, 0, 162, 360, 0, 0, margin, fallback)).toBe(true);
    expect(isOutsideViewBounds(372.67, 0, 0, 0, 162, 360, 0, 0, margin, fallback)).toBe(true);
    // Y축 진입 탄 유지 및 바깥 이탈 탄 회수, 비유한 좌표 즉시 회수
    expect(isOutsideViewBounds(0, -570, 0, 1, 162, 360, 0, 0, margin, fallback)).toBe(false);
    expect(isOutsideViewBounds(0, -570, 0, -1, 162, 360, 0, 0, margin, fallback)).toBe(true);
    expect(isOutsideViewBounds(Number.NaN, 0, -1, 0, 162, 360, 0, 0, margin, fallback)).toBe(true);
  });

  it('Projectile과 EnemyProjectile은 update()에서 매 프레임 CameraController.isOutOfBounds 경로를 호출하고 경계 캐시가 없다', () => {
    // code-conventions.md 테스트 전략상 cc 모듈 모의 객체(mock)를 두지 않으므로,
    // 두 발사체 컴포넌트가 경계 캐시로 되돌아가지 않고 update() → _checkOutOfBounds() →
    // CameraController.isOutOfBounds() 호출 사슬을 유지함을 AST로 고정한다.
    const targets = [
      path.join(SCRIPTS_ROOT, 'components', 'spell', 'Projectile.ts'),
      path.join(SCRIPTS_ROOT, 'components', 'enemy', 'EnemyProjectile.ts'),
    ];
    for (const file of targets) {
      const src = fs.readFileSync(file, 'utf8');
      const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

      const cachedBoundFields: string[] = [];
      let updateCallsCheckOutOfBounds = false;
      let checkCallsCameraIsOutOfBounds = false;

      function walk(node: ts.Node): void {
        if (ts.isPropertyDeclaration(node) && ts.isIdentifier(node.name)) {
          if (node.name.text.startsWith('_outOfBounds')) {
            cachedBoundFields.push(node.name.text);
          }
        }
        if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name)) {
          if (node.name.text === 'update' && node.body) {
            const walkUpdate = (inner: ts.Node): void => {
              if (
                ts.isCallExpression(inner) &&
                ts.isPropertyAccessExpression(inner.expression) &&
                inner.expression.expression.kind === ts.SyntaxKind.ThisKeyword &&
                inner.expression.name.text === '_checkOutOfBounds'
              ) {
                updateCallsCheckOutOfBounds = true;
              }
              ts.forEachChild(inner, walkUpdate);
            };
            walkUpdate(node.body);
          }
          if (node.name.text === '_checkOutOfBounds' && node.body) {
            const walkCheck = (inner: ts.Node): void => {
              if (
                ts.isCallExpression(inner) &&
                ts.isPropertyAccessExpression(inner.expression) &&
                ts.isIdentifier(inner.expression.expression) &&
                inner.expression.expression.text === 'CameraController' &&
                inner.expression.name.text === 'isOutOfBounds'
              ) {
                checkCallsCameraIsOutOfBounds = true;
              }
              ts.forEachChild(inner, walkCheck);
            };
            walkCheck(node.body);
          }
        }
        ts.forEachChild(node, walk);
      }

      walk(sf);
      expect(cachedBoundFields, `${path.basename(file)}에 발사 시점 경계 캐시가 남아 있다`).toEqual(
        [],
      );
      expect(
        updateCallsCheckOutOfBounds,
        `${path.basename(file)}.update가 this._checkOutOfBounds()를 호출해야 한다`,
      ).toBe(true);
      expect(
        checkCallsCameraIsOutOfBounds,
        `${path.basename(file)}._checkOutOfBounds가 CameraController.isOutOfBounds를 호출해야 한다`,
      ).toBe(true);
    }
  });
});
