/**
 * `game/assets/scripts` 하위 모든 `.ts` 파일 주석의 과거 계획·결정·QA 기록 참조 차단 및
 * 실험실 정본 절 `문서명 §번호(항목명)` 통일 단일 스캔 회귀 가드.
 *
 * 코드와 JSDoc은 현재 명세 층이므로 과거 결정 기록(`*-plan.md` · `sessions/` · `decisions/` ·
 * `docs/qa/`)을 근거로 가리켜서는 안 된다(`docs-references.md` §2(참조 방향)).
 * `findCommentViolations`의 엄격 모드(`checkBareSection: true`)가 일반 모드(`false`)의
 * 공통 4종을 모두 포함하므로, 실험실 파일(`components/lab/`·`logic/lab/`)은 엄격 모드로,
 * 나머지 본편 파일은 일반 모드로 1회만 읽고 파싱해 이중 스캔을 없앤다.
 * 본편 잔여 단독 절 번호(`bare-section`) 정리와 전역 확장은 `backlog-implement.md` `F181` 범위다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CANON_MD_BEFORE_RE,
  findCommentViolations,
  hasAdjacentCanonMd,
  isCanonMdPath,
  listTsFilesUnder,
  VIOLATION_LABEL,
} from './helpers/CommentPlanGuard';
import { ROOT } from './helpers/DocFs';

const SCRIPT_DIRS = ['game/assets/scripts'] as const;
const LAB_PREFIXES = [
  'game/assets/scripts/components/lab/',
  'game/assets/scripts/logic/lab/',
] as const;

const isLabScript = (relPath: string): boolean =>
  LAB_PREFIXES.some((prefix) => relPath.startsWith(prefix));

const checkLabViolations = (source: string) =>
  findCommentViolations(source, { checkBareSection: true });

describe('CommentPlanGuard 엄격 규칙 — 실험실 주석 가드(checkBareSection: true)', () => {
  it('세션 계획 파일명과 결정 기록 디렉터리 경로를 검출한다', () => {
    const src = [
      '// 2026-10-12-magic-effect-gate-plan.md 참고',
      '/* docs/development/sessions/2026-10-12-foo.md */',
      '// docs/decisions/0001-old.md',
    ].join('\n');
    const kinds = checkLabViolations(src).map((v) => v.kind);
    expect(kinds).toContain('plan-file');
    expect(kinds.filter((k) => k === 'session-dir')).toHaveLength(2);
  });

  it('계획 · 플랜 · 설계 doc 지칭 참조를 검출한다', () => {
    const src = [
      '// 측정 기준(계획 §6.6)',
      '// 시간표(플랜 §6.3)',
      '// 규칙(설계 doc §4)',
      '// 팩토리(계획 2026-10-12-magic-effect-gate-plan.md §4)',
    ].join('\n');
    const violations = checkLabViolations(src);
    expect(violations.filter((v) => v.kind === 'plan-ref').length).toBeGreaterThanOrEqual(4);
  });

  it('문서명 또는 항목명이 빠진 절 번호 단독 표기를 모두 검출한다', () => {
    const cases = [
      '// (§4)',
      '// (§6.3)',
      '// (§6.4)',
      '// (§6.6)',
      '// (§7.1)',
      '// (§7.2)',
      '// (§3 d2 — 임시 그림)',
      '// (§10 2-나)',
      '// 근거는 `art-asset-spec.md` §7.2다',
      '// 근거는 (사양서 §7.2)다',
      '/**\n * `art-asset-spec.md` §8.5(UI 몫)를 따른다.\n *\n * 뒷 문단 §4.1(마법 이펙트)\n */',
      '/**\n * `art-asset-spec.md`\n\n * §4.1(마법 이펙트)\n */',
      '/**\n * `art-asset-spec.md`\n *   \n * §4.1(마법 이펙트)\n */',
      '/**\n * `art-asset-spec.md` §7.2(제작 규격) ·\n * \n * §8.4(마법 이펙트 몫)\n */',
    ];
    for (const src of cases) {
      const bare = checkLabViolations(src).filter((v) => v.kind === 'bare-section');
      expect(bare.length, `검출 실패: ${src}`).toBeGreaterThan(0);
    }
  });

  it('문서명과 항목명을 함께 적은 정본 참조·복수 나열·줄바꿈·날짜 메모·일반 단어·문자열 리터럴은 통과시킨다', () => {
    const src = [
      '/**',
      ' * 근거: `art-asset-spec.md` §7.2(제작 규격) · §8.4(마법 이펙트 몫 — 실측)',
      ' * 디자인: `docs/design/spec/art-direction.md` §3.1(카테고리별 제작 방식)',
      ' * 줄바꿈: `docs/planning/design-roadmap.md`',
      ' * §4.1(마법 이펙트) 기준',
      ' * 2026-10-14 웹 빌드에서 확인한 엔진 제약이다.',
      ' * 다음 프레임 발사 계획을 계산한다.',
      ' */',
      "export const LAB_REF = 'docs/qa/magic-effect-gate-test.md §5(URL과 회차 표)';",
      "export const OLD_STR = '2026-10-12-magic-effect-gate-plan.md §4';",
    ].join('\n');
    expect(checkLabViolations(src)).toEqual([]);
  });

  it('템플릿 리터럴과 정규식 리터럴 뒤의 주석도 빠짐없이 검출한다', () => {
    const src = [
      'const msg = `hello ${1 + 2} world`;',
      'const re = /foo\\/bar/g;',
      '// 후반 주석(계획 §7.2)',
    ].join('\n');
    const violations = checkLabViolations(src);
    expect(violations.map((v) => v.line)).toEqual([3, 3]);
    expect(violations.map((v) => v.kind)).toEqual(['bare-section', 'plan-ref']);
  });

  it('CANON_MD_BEFORE_RE가 정규화되지 않은 문장을 놓치지 않고 빈 줄 문단 경계는 차단한다', () => {
    expect(CANON_MD_BEFORE_RE.test('`art-asset-spec.md` ')).toBe(true);
    expect(hasAdjacentCanonMd('`art-asset-spec.md` §7.2(제작 규격) · ')).toBe(true);
    expect(hasAdjacentCanonMd('`art-asset-spec.md`\n   ')).toBe(true);
    expect(hasAdjacentCanonMd('`art-asset-spec.md`\n\n   ')).toBe(false);
    expect(hasAdjacentCanonMd('`art-asset-spec.md`\n   \n   ')).toBe(false);
    expect(hasAdjacentCanonMd('`art-asset-spec.md` §7.2(제작 규격) ·\n  \n   ')).toBe(false);
    expect(hasAdjacentCanonMd('`2026-10-12-magic-effect-gate-plan.md` ')).toBe(false);
    expect(hasAdjacentCanonMd('`docs/qa/magic-effect-gate-test.md` ')).toBe(false);
  });
});

describe('CommentPlanGuard 전역 규칙 — 계획·결정·QA 참조 차단(checkBareSection: false)', () => {
  it('계획 doc( · 설계 doc( · 플랜 § · 날짜 접두 비-plan .md · QA 파일명 · docs/qa/ 경로를 검출한다', () => {
    const cases: Array<{ src: string; kind: string }> = [
      { src: '// 계획 doc(2026-06-05-enemy-visuals-plan.md §4) 근거:', kind: 'plan-ref' },
      { src: '// 설계 doc(enemy-system.md §8) 근거:', kind: 'plan-ref' },
      { src: '// 플랜 § 4 근거:', kind: 'plan-ref' },
      { src: '// 2026-10-12-foo.md 참고', kind: 'plan-file' },
      { src: '// docs/qa/foo-test.md 참고', kind: 'qa-file' },
      { src: '// foo-review-issues.md 참고', kind: 'qa-file' },
      { src: '// foo-security-issues.md 참고', kind: 'qa-file' },
      { src: '// docs/qa/참고', kind: 'session-dir' },
    ];
    for (const c of cases) {
      const kinds = findCommentViolations(c.src, { checkBareSection: false }).map((v) => v.kind);
      expect(kinds, `검출 실패: ${c.src}`).toContain(c.kind);
    }
  });

  it('일반 명사 괄호 설명 · 실존 정본 참조 · 날짜 관측 메모 · 문자열 리터럴은 통과시킨다', () => {
    const src = [
      '/**',
      ' * 발사 계획(최대 9발)을 계산한다.',
      ' * 방향성 부채꼴 발사 계획.',
      ' * `docs/planning/enemy-system.md` §8(스폰 구성) 기준:',
      ' * 2026-10-14 웹 빌드에서 확인한 엔진 제약이다.',
      ' * 기획 정본 단독 절 번호(§9.2)는 F181 범위로 이 가드(checkBareSection: false)는 통과시킨다.',
      ' */',
      "export const LAB_REF = 'docs/qa/magic-effect-gate-test.md §5(URL과 회차 표)';",
      "export const OLD_PLAN = '2026-06-17-spatial-grid-plan.md 계획 doc(foo.md)';",
    ].join('\n');
    expect(findCommentViolations(src, { checkBareSection: false })).toEqual([]);
  });

  it('isCanonMdPath는 비-plan 날짜 접두 파일명과 QA 시점 기록 파일명을 비정본으로 차단한다', () => {
    expect(isCanonMdPath('2026-10-12-foo.md')).toBe(false);
    expect(isCanonMdPath('foo-test.md')).toBe(false);
    expect(isCanonMdPath('foo-review-issues.md')).toBe(false);
    expect(isCanonMdPath('foo-security-issues.md')).toBe(false);
    expect(isCanonMdPath('docs/qa/bar.md')).toBe(false);
    expect(isCanonMdPath('docs/planning/enemy-system.md')).toBe(true);
  });
});

describe('game/assets/scripts 단일 스캔 주석 회귀 가드', () => {
  const files = listTsFilesUnder(SCRIPT_DIRS);
  const labFiles = files.filter(isLabScript);

  it('game/assets/scripts 아래 전체 파일이 65개 이상이고 실험실 파일이 14개 이상 존재한다', () => {
    expect(files.length).toBeGreaterThanOrEqual(65);
    expect(labFiles.length).toBeGreaterThanOrEqual(14);
  });

  it('전체 스크립트는 계획·결정·QA 참조가 0건이고 실험실 파일은 단독 절 번호(§) 위반도 0건이다', () => {
    const lines: string[] = [];
    for (const relPath of files) {
      const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
      for (const v of findCommentViolations(content, { checkBareSection: isLabScript(relPath) })) {
        lines.push(`${relPath}:${v.line} — ${VIOLATION_LABEL[v.kind]}: ${v.excerpt}`);
      }
    }
    expect(lines.join('\n')).toBe('');
  });
});
