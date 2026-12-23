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
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers/DocFs';

const LAB_DIRS = ['game/assets/scripts/components/lab', 'game/assets/scripts/logic/lab'] as const;

type ViolationKind = 'plan-file' | 'session-dir' | 'plan-ref' | 'bare-section';

interface CommentToken {
  text: string;
  start: number;
  line: number;
}

interface CommentViolation {
  kind: ViolationKind;
  line: number;
  excerpt: string;
}

const PLAN_FILE_RE = /\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+-plan\.md\b/gi;
const SESSION_DIR_RE = /\b(?:sessions|decisions)\//gi;
const PLAN_REF_RE = /(?:계획|플랜|설계\s*doc)\s*(?:§|\(|[^\n()]{0,60}§)/gi;
const SECTION_RE = /§\s*\d+(?:\.\d+)*/g;
const SECTION_TITLE_AFTER_RE = /^\s*\([^()\n]{2,}\)/;

/**
 * 주석 토큰 직전 문맥에서 허용되는 정본 `.md` 파일명 포인터인지 확인한다.
 *
 * `*-plan.md`와 과거/비정본 경로(`sessions/` · `decisions/` · `docs/qa/`)는 제외하고,
 * 같은 문단 안에서 `·` · `,` · `/` · `~` · `및`으로 이어진 복수 절 나열도 직전 정본 포인터를
 * 이어받도록 허용한다.
 */
const CANON_MD_BEFORE_RE = /(?:^|[\s(`'"[])((?:[A-Za-z0-9._/-]*\/)?[A-Za-z0-9._-]+\.md)`?\s*$/;
const CHAINED_SECTION_BEFORE_RE = /§\s*\d+(?:\.\d+)*\s*\([^()\n]{2,}\)\s*(?:·|,|\/|~|및)\s*$/;

/** 주석 장식(`//` · 여는/닫는 블록 주석 기호 · 줄 머리 `*`)을 공백으로 바꿔 인접 문맥을 정규화한다. */
function normalizeCommentPrefix(raw: string): string {
  return raw
    .replace(/^\/\*\*?/, (m) => ' '.repeat(m.length))
    .replace(/\*\/$/, (m) => ' '.repeat(m.length))
    .replace(/^\/\//, (m) => ' '.repeat(m.length))
    .replace(/\n([ \t]*)\*(?=[ \t]|$)/g, (_m, indent: string) => '\n' + indent + ' ');
}

function isCanonMdPath(rawPath: string): boolean {
  const lower = rawPath.toLowerCase();
  if (lower.endsWith('-plan.md')) return false;
  if (lower.includes('sessions/') || lower.includes('decisions/') || lower.includes('docs/qa/')) {
    return false;
  }
  return true;
}

/**
 * 직전 텍스트가 정본 `.md` 파일명 또는 같은 정본에서 이어진 직전 `§번호(항목명)`인지 추적한다.
 *
 * JSDoc 줄바꿈을 넘어 이어진 `art-asset-spec.md\n * §8.5(...)` 형태는 허용하되,
 * 일반 산문이나 빈 줄(문단 경계)을 건너뛰지는 않도록 인접 접미부만 검사한다.
 */
function hasAdjacentCanonMd(normalizedBefore: string): boolean {
  let cursor = normalizedBefore;
  for (let depth = 0; depth < 12; depth += 1) {
    const mdMatch = cursor.match(CANON_MD_BEFORE_RE);
    if (mdMatch) {
      return isCanonMdPath(mdMatch[1]);
    }
    const chainedMatch = cursor.match(CHAINED_SECTION_BEFORE_RE);
    if (!chainedMatch || chainedMatch.index === undefined) {
      return false;
    }
    cursor = cursor.slice(0, chainedMatch.index);
  }
  return false;
}

/**
 * TypeScript 파서 AST의 모든 노드·토큰에서 주석 범위를 수집한다.
 *
 * `ts.createScanner`를 단독으로 순회하면 템플릿 리터럴(`${...}`)이나 정규식 리터럴 뒤에서
 * 컨텍스트를 몰라 동기화가 어긋나 파일 후반 주석을 통째로 놓친다. 파서가 만든 `SourceFile`
 * 기준으로 `getLeadingCommentRanges`·`getTrailingCommentRanges`를 수집해야 문자열·정규식
 * 리터럴을 오탐하지 않으면서 파일 전체 주석을 빠짐없이 얻는다.
 */
function extractComments(source: string): CommentToken[] {
  const sourceFile = ts.createSourceFile(
    'scan.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const byPos = new Map<number, ts.CommentRange>();
  const addRanges = (ranges: ts.CommentRange[] | undefined) => {
    if (!ranges) return;
    for (const r of ranges) {
      if (!byPos.has(r.pos)) byPos.set(r.pos, r);
    }
  };
  const visit = (node: ts.Node) => {
    addRanges(ts.getLeadingCommentRanges(source, node.pos));
    addRanges(ts.getTrailingCommentRanges(source, node.end));
    for (const child of node.getChildren(sourceFile)) {
      visit(child);
    }
  };
  visit(sourceFile);

  return [...byPos.values()]
    .sort((a, b) => a.pos - b.pos)
    .map((r) => ({
      text: source.slice(r.pos, r.end),
      start: r.pos,
      line: sourceFile.getLineAndCharacterOfPosition(r.pos).line + 1,
    }));
}

function lineOfOffset(baseLine: number, text: string, offset: number): number {
  let line = baseLine;
  for (let i = 0; i < offset; i += 1) {
    if (text[i] === '\n') line += 1;
  }
  return line;
}

function findCommentViolations(source: string): CommentViolation[] {
  const violations: CommentViolation[] = [];

  for (const comment of extractComments(source)) {
    const normalized = normalizeCommentPrefix(comment.text);
    const seen = new Set<string>();

    const record = (kind: ViolationKind, offset: number, excerpt: string) => {
      const line = lineOfOffset(comment.line, comment.text, offset);
      const clean = excerpt.replace(/\s+/g, ' ').trim();
      const key = `${kind}:${line}:${clean}`;
      if (seen.has(key)) return;
      seen.add(key);
      violations.push({ kind, line, excerpt: clean });
    };

    for (const m of comment.text.matchAll(PLAN_FILE_RE)) {
      record('plan-file', m.index ?? 0, m[0]);
    }
    for (const m of comment.text.matchAll(SESSION_DIR_RE)) {
      record('session-dir', m.index ?? 0, m[0]);
    }
    for (const m of normalized.matchAll(PLAN_REF_RE)) {
      // 일반 단어(예: `발사 계획`)는 `§`나 `(`가 뒤따르지 않으므로 여기 걸리지 않는다.
      // `계획 <plan.md> §4`처럼 중간에 계획 파일명이 낀 경우에도 `plan-ref`가 잡도록 둔다.
      record('plan-ref', m.index ?? 0, m[0]);
    }
    for (const m of normalized.matchAll(SECTION_RE)) {
      const index = m.index ?? 0;
      const before = normalized.slice(0, index);
      const after = normalized.slice(index + m[0].length);
      const hasMd = hasAdjacentCanonMd(before);
      const hasTitle = SECTION_TITLE_AFTER_RE.test(after);
      if (!hasMd || !hasTitle) {
        const snippetStart = Math.max(0, index - 16);
        const snippetEnd = Math.min(normalized.length, index + m[0].length + 18);
        record('bare-section', index, normalized.slice(snippetStart, snippetEnd));
      }
    }
  }

  return violations.sort((a, b) => a.line - b.line || a.kind.localeCompare(b.kind));
}

function listLabTsFiles(): string[] {
  const files: string[] = [];
  for (const relDir of LAB_DIRS) {
    const absDir = path.join(ROOT, relDir);
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.ts')) {
        files.push(`${relDir}/${entry.name}`);
      }
    }
  }
  return files.sort();
}

const VIOLATION_LABEL: Record<ViolationKind, string> = {
  'plan-file': '세션 계획 파일명 참조',
  'session-dir': '결정 기록 디렉터리 경로 참조',
  'plan-ref': '계획/플랜 지칭 참조',
  'bare-section': '문서명 또는 항목명 누락 절 번호',
};

describe('findCommentViolations — 주석 회귀 가드 판정 규칙', () => {
  it('세션 계획 파일명과 결정 기록 디렉터리 경로를 검출한다', () => {
    const src = [
      '// 2026-10-12-magic-effect-gate-plan.md 참고',
      '/* docs/development/sessions/2026-10-12-foo.md */',
      '// docs/decisions/0001-old.md',
    ].join('\n');
    const kinds = findCommentViolations(src).map((v) => v.kind);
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
    const violations = findCommentViolations(src);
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
    ];
    for (const src of cases) {
      const bare = findCommentViolations(src).filter((v) => v.kind === 'bare-section');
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
    expect(findCommentViolations(src)).toEqual([]);
  });

  it('템플릿 리터럴과 정규식 리터럴 뒤의 주석도 빠짐없이 검출한다', () => {
    const src = [
      'const msg = `hello ${1 + 2} world`;',
      'const re = /foo\\/bar/g;',
      '// 후반 주석(계획 §7.2)',
    ].join('\n');
    const violations = findCommentViolations(src);
    expect(violations.map((v) => v.line)).toEqual([3, 3]);
    expect(violations.map((v) => v.kind)).toEqual(['bare-section', 'plan-ref']);
  });

  it('CANON_MD_BEFORE_RE가 정규화되지 않은 문장을 놓치지 않음을 보장한다', () => {
    expect(CANON_MD_BEFORE_RE.test('`art-asset-spec.md` ')).toBe(true);
    expect(hasAdjacentCanonMd('`art-asset-spec.md` §7.2(제작 규격) · ')).toBe(true);
    expect(hasAdjacentCanonMd('`2026-10-12-magic-effect-gate-plan.md` ')).toBe(false);
    expect(hasAdjacentCanonMd('`docs/qa/magic-effect-gate-test.md` ')).toBe(false);
  });
});

describe('실험실 코드 주석 회귀 가드', () => {
  const files = listLabTsFiles();

  it('실험실 대상 파일이 존재한다', () => {
    expect(files.length).toBeGreaterThanOrEqual(14);
  });

  it('components/lab 과 logic/lab 전체 파일의 주석에 위반이 0건이다', () => {
    const lines: string[] = [];
    for (const relPath of files) {
      const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
      for (const v of findCommentViolations(content)) {
        lines.push(`${relPath}:${v.line} — ${VIOLATION_LABEL[v.kind]}: ${v.excerpt}`);
      }
    }
    expect(lines.join('\n')).toBe('');
  });
});
