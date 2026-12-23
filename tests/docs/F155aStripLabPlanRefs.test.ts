/**
 * 실험실 코드 주석의 과거 계획 문서 참조 제거 및 정본 절 `문서명 §번호(항목명)` 통일 회귀 가드.
 *
 * 코드와 JSDoc은 현재 명세 층이므로 과거 결정 기록(`*-plan.md` · `sessions/` · `decisions/`)을
 * 근거로 가리켜서는 안 되고(`docs-references.md` §2(참조 방향)), 정본 절을 가리킬 때도 번호만
 * 적으면 문서를 열기 전까지 주제를 알 수 없으므로 항목명을 병기한다.
 *
 * 런타임 문자열 리터럴(`LAB_REF` · `FONT_LAB_REF` · 오류 상자 `ref`)을 오탐하지 않도록 원본
 * 텍스트에 정규식을 직접 돌리지 않고 TypeScript 파서(`ts.createSourceFile` + 주석 범위 API)로
 * 주석 토큰만 분리해 검사한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CANON_MD_BEFORE_RE,
  findCommentViolations,
  hasAdjacentCanonMd,
  listTsFilesUnder,
  VIOLATION_LABEL,
} from './helpers/CommentPlanGuard';
import { ROOT } from './helpers/DocFs';

const LAB_DIRS = ['game/assets/scripts/components/lab', 'game/assets/scripts/logic/lab'] as const;

const checkLabViolations = (source: string) =>
  findCommentViolations(source, { checkBareSection: true });

describe('findCommentViolations — 실험실 엄격 주석 가드 판정 규칙', () => {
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

describe('실험실 코드 주석 회귀 가드', () => {
  const files = listTsFilesUnder(LAB_DIRS);

  it('실험실 대상 파일이 존재한다', () => {
    expect(files.length).toBeGreaterThanOrEqual(14);
  });

  it('components/lab 과 logic/lab 전체 파일의 주석에 위반이 0건이다', () => {
    const lines: string[] = [];
    for (const relPath of files) {
      const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
      for (const v of checkLabViolations(content)) {
        lines.push(`${relPath}:${v.line} — ${VIOLATION_LABEL[v.kind]}: ${v.excerpt}`);
      }
    }
    expect(lines.join('\n')).toBe('');
  });
});
