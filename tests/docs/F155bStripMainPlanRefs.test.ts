/**
 * 게임 본편 포함 `game/assets/scripts` 하위 모든 `.ts` 파일 주석의 과거 계획·결정·QA 기록 참조 차단 회귀 가드.
 *
 * `F155a`가 실험실 14개 파일에 엄격 규칙(`checkBareSection: true`)을 걸었다면, 이 파일은
 * `CommentPlanGuard` 공용 헬퍼의 공통 4종(`plan-file` · `qa-file` · `session-dir` · `plan-ref`)을
 * 게임 본편을 포함한 전체 스크립트 디렉터리에 적용해 과거 결정 기록 참조의 재유입을 막는다.
 * 본편 잔여 단독 절 번호(`bare-section`) 정리와 전역 확장은 `backlog-implement.md` `F181`에서 다룬다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findCommentViolations,
  isCanonMdPath,
  listTsFilesUnder,
  VIOLATION_LABEL,
} from './helpers/CommentPlanGuard';
import { ROOT } from './helpers/DocFs';

const SCRIPT_DIRS = ['game/assets/scripts'] as const;

describe('CommentPlanGuard 전역 계획·결정·QA 참조 판정 규칙', () => {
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

describe('game/assets/scripts 전역 주석 회귀 가드', () => {
  const files = listTsFilesUnder(SCRIPT_DIRS);

  it('game/assets/scripts 아래 대상 파일이 65개 이상 존재한다', () => {
    expect(files.length).toBeGreaterThanOrEqual(65);
  });

  it('game/assets/scripts/**/*.ts 전체 파일의 주석에 계획·결정·QA 기록 참조가 0건이다', () => {
    const lines: string[] = [];
    for (const relPath of files) {
      const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
      for (const v of findCommentViolations(content, { checkBareSection: false })) {
        lines.push(`${relPath}:${v.line} — ${VIOLATION_LABEL[v.kind]}: ${v.excerpt}`);
      }
    }
    expect(lines.join('\n')).toBe('');
  });
});
