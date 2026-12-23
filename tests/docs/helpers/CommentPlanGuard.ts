/**
 * 코드 주석의 과거 계획·결정·QA 기록 참조 차단 및 정본 절 표기 검사 공용 헬퍼.
 *
 * `F155a`(실험실 엄격 검사: `checkBareSection: true`)와 `F155b`(전체 `game/assets/scripts/**`
 * 계획·결정·QA 참조 차단: `checkBareSection: false`)가 같은 판정기를 공유해 규칙 드리프트를
 * 막는다.
 *
 * 런타임 문자열 리터럴(`LAB_REF` · `FONT_LAB_REF` · 오류 상자 `ref`)을 오탐하지 않도록 원본
 * 텍스트에 정규식을 직접 돌리지 않고 TypeScript 파서(`ts.createSourceFile` + 주석 범위 API)로
 * 주석 토큰만 분리해 검사한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { ROOT } from './DocFs';

export type ViolationKind = 'plan-file' | 'qa-file' | 'session-dir' | 'plan-ref' | 'bare-section';

export interface CommentToken {
  text: string;
  start: number;
  line: number;
}

export interface CommentViolation {
  kind: ViolationKind;
  line: number;
  excerpt: string;
}

export interface FindCommentViolationsOptions {
  /** 정본 `.md` 파일명 또는 괄호 항목명이 빠진 단독 절 번호(`§`)까지 차단할지 여부. */
  checkBareSection?: boolean;
}

export const VIOLATION_LABEL: Record<ViolationKind, string> = {
  'plan-file': '세션·계획 문서 파일명 참조',
  'qa-file': 'QA 시점 기록 파일명 참조',
  'session-dir': '결정·QA 기록 디렉터리 경로 참조',
  'plan-ref': '계획·플랜·설계 문서 지칭 참조',
  'bare-section': '문서명 또는 항목명 누락 절 번호',
};

const PLAN_FILE_RE = /\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md\b/gi;
const QA_FILE_RE = /\b[a-z0-9-]+-(?:test|review-issues|security-issues)\.md\b/gi;
const SESSION_DIR_RE = /\b(?:sessions|decisions|docs\/qa)\//gi;
const PLAN_REF_RE =
  /(?:(?:계획|플랜|설계)\s*doc(?:\s*\(|\s*§|\s+[^\n()]{0,60}§|\b)|(?:계획|플랜)\s*(?:§|[^\n()]{0,60}§|\(\s*(?:\d{4}-\d{2}-\d{2}|§|[^()\n]*\.md)))/gi;
const SECTION_RE = /§\s*\d+(?:\.\d+)*/g;
const SECTION_TITLE_AFTER_RE = /^\s*\([^()\n]{2,}\)/;

const DATE_PREFIX_MD_RE = /(?:^|\/)\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/i;
const QA_SUFFIX_MD_RE = /(?:^|\/)[a-z0-9-]+-(?:test|review-issues|security-issues)\.md$/i;

/**
 * 주석 토큰 직전 문맥에서 허용되는 정본 `.md` 파일명 포인터인지 확인한다.
 *
 * 공백·줄바꿈 꼬리를 단일 줄바꿈 상한(`[ \t]*(?:\r?\n[ \t]*)?$`)으로 좁혀 `*` 없는 빈 줄이나
 * 공백만 있는 빈 JSDoc 줄이 사이에 낀 문단 경계를 건너뛰지 못하게 차단한다. 같은 문단 안에서
 * `·` · `,` · `/` · `~` · `및`으로 이어진 복수 절 나열도 직전 정본 포인터를 이어받도록 허용한다.
 */
export const CANON_MD_BEFORE_RE =
  /(?:^|[\s(`'"[])((?:[A-Za-z0-9._/-]*\/)?[A-Za-z0-9._-]+\.md)`?[ \t]*(?:\r?\n[ \t]*)?$/;
const CHAINED_SECTION_BEFORE_RE =
  /§\s*\d+(?:\.\d+)*\s*\([^()\n]{2,}\)\s*(?:·|,|\/|~|및)[ \t]*(?:\r?\n[ \t]*)?$/;

/** 주석 장식(`//` · 여는/닫는 블록 주석 기호 · 줄 머리 `*`)을 공백으로 바꿔 길이·개행 수를 1:1 보존한다. */
export function normalizeCommentPrefix(raw: string): string {
  return raw
    .replace(/^\/\*\*?/, (m) => ' '.repeat(m.length))
    .replace(/\*\/$/, (m) => ' '.repeat(m.length))
    .replace(/^\/\//, (m) => ' '.repeat(m.length))
    .replace(/\n([ \t]*)\*(?=[ \t]|$)/g, (_m, indent: string) => '\n' + indent + ' ');
}

/** `*-plan.md`, 날짜 접두 세션 문서, QA 시점 기록 문서, 결정·QA 디렉터리 경로를 모두 비정본으로 거절한다. */
export function isCanonMdPath(rawPath: string): boolean {
  const lower = rawPath.toLowerCase();
  if (lower.endsWith('-plan.md')) return false;
  if (DATE_PREFIX_MD_RE.test(lower)) return false;
  if (QA_SUFFIX_MD_RE.test(lower)) return false;
  if (lower.includes('sessions/') || lower.includes('decisions/') || lower.includes('docs/qa/')) {
    return false;
  }
  return true;
}

/**
 * 직전 텍스트가 정본 `.md` 파일명 또는 같은 정본에서 이어진 직전 `§번호(항목명)`인지 추적한다.
 *
 * JSDoc 단일 줄바꿈을 넘어 이어진 `art-asset-spec.md\n * §8.5(...)` 형태는 허용하되,
 * 일반 산문이나 빈 줄(문단 경계)을 건너뛰지는 않도록 인접 접미부만 검사한다.
 */
export function hasAdjacentCanonMd(normalizedBefore: string): boolean {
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
export function extractComments(source: string): CommentToken[] {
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

/**
 * TypeScript 소스 코드의 주석만 분리해 위반 항목을 줄 번호·종류 순으로 반환한다.
 *
 * 공통 4종(`plan-file` · `qa-file` · `session-dir` · `plan-ref`)은 항상 검사하고,
 * `bare-section`은 `options.checkBareSection`이 `true`일 때만 추가로 검사한다.
 */
export function findCommentViolations(
  source: string,
  options: FindCommentViolationsOptions = {},
): CommentViolation[] {
  const checkBareSection = options.checkBareSection ?? false;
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
    for (const m of comment.text.matchAll(QA_FILE_RE)) {
      record('qa-file', m.index ?? 0, m[0]);
    }
    for (const m of comment.text.matchAll(SESSION_DIR_RE)) {
      record('session-dir', m.index ?? 0, m[0]);
    }
    for (const m of normalized.matchAll(PLAN_REF_RE)) {
      // 일반 명사와 괄호 보충 설명(예: `발사 계획(최대 9발)`)은 오탐하지 않고,
      // `계획 doc`·`플랜 §`·`계획(2026-10-12-...)`·`계획(§4)`처럼 문서 지칭일 때만 잡는다.
      record('plan-ref', m.index ?? 0, m[0]);
    }
    if (checkBareSection) {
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
  }

  return violations.sort((a, b) => a.line - b.line || a.kind.localeCompare(b.kind));
}

/** 지정 상대 디렉터리 아래 모든 `.ts` 파일을 재귀 수집해 코드포인트 순으로 정렬해 돌려준다. */
export function listTsFilesUnder(relDirs: readonly string[]): string[] {
  const files: string[] = [];
  const walk = (relDir: string) => {
    const absDir = path.join(ROOT, relDir);
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const childRel = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(childRel);
      } else if (entry.isFile() && entry.name.endsWith('.ts')) {
        files.push(childRel);
      }
    }
  };
  for (const relDir of relDirs) {
    walk(relDir);
  }
  return files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
