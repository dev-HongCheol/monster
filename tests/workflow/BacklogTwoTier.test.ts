/**
 * 백로그 2계층 구조(`P-1a`) 회귀 가드.
 *
 * 1. 순수 파서·규칙 단위 테스트: `next-up.md` 2,048B 상한, `§1` 7행 상한,
 *    볼드·하이픈 ID 추출 및 플레이스홀더(`—`) 무시, `§0↔§1`·`Hot↔Cold` 중복 검출.
 * 2. 실물 문서 불변식 가드: `docs/development/next-up.md` 존재·크기·구조·중복 0건,
 *    진입·정본·절차 문서 7종의 2계층 참조 정합성.
 * 3. Antigravity `pr-ready` 훅 회귀 테스트: `docs/development/next-up.md`의
 *    단독·복합 `git add` 자동 승인과 비허용 단계·대소문자·미존재·하드 링크 fail-closed 차단.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupSandboxes, makeRepo, runAgyHumanGateHook } from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

/** `docs/development/next-up.md` 원시 UTF-8 바이트 상한. */
const NEXT_UP_BYTE_LIMIT = 2_048;

/** `next-up.md` §1 지금 추천 작업 표의 최대 항목 수. */
const ACTIVE_QUEUE_ROW_LIMIT = 7;

const COLD_BACKLOG_FILES = [
  'docs/development/backlog.md',
  'docs/development/backlog-implement.md',
  'docs/development/backlog-docs.md',
] as const;

afterEach(cleanupSandboxes);

interface ParsedNextUp {
  hasSection0: boolean;
  hasSection1: boolean;
  hasSection0Table: boolean;
  hasSection1Table: boolean;
  section0Ids: string[];
  section1Ids: string[];
  section1RowCount: number;
  missingIdRows: string[];
}

interface DuplicateIdHit {
  id: string;
  locations: string[];
}

interface FenceState {
  char: '`' | '~';
  length: number;
}

interface ParsedColdBacklog {
  tableCount: number;
  ids: string[];
}

/**
 * GFM 코드 펜스(`` ` ``·`~`, 길이 3 이상, 들여쓰기 0~3칸) 여닫기 상태를 갱신한다.
 * 닫는 펜스는 여는 펜스와 같은 문자·동일 이상 길이·뒤 공백만 허용한다.
 */
function updateFenceState(
  line: string,
  current: FenceState | null,
): { next: FenceState | null; isFenceLine: boolean } {
  if (current === null) {
    const openMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!openMatch) return { next: null, isFenceLine: false };
    const marker = openMatch[1];
    const info = openMatch[2] ?? '';
    const char = marker[0] as '`' | '~';
    if (char === '`' && info.includes('`')) return { next: null, isFenceLine: false };
    return { next: { char, length: marker.length }, isFenceLine: true };
  }
  const closeMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
  if (closeMatch && closeMatch[1][0] === current.char && closeMatch[1].length >= current.length) {
    return { next: null, isFenceLine: true };
  }
  return { next: current, isFenceLine: false };
}

/** GFM HTML 블록 시작 태그 목록(인라인 태그 `<span>`·`<a>` 등과 구분). */
const HTML_BLOCK_START_RE =
  /^<(?:\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|pre|script|search|section|style|summary|table|tbody|td|textarea|tfoot|th|thead|title|tr|track|ul)(?:[\s/>]|$)|!--|\?|!\[CDATA\[|![A-Za-z])/i;

/** GFM 표 본문을 종료하는 블록 경계 줄(제목·인용·코드 펜스·수평선·리스트·HTML 블록) 여부를 판별한다. */
function isTableBreakLine(trimmed: string): boolean {
  return (
    trimmed === '' ||
    /^#{1,6}(?:\s|$)/.test(trimmed) ||
    /^(`{3,}|~{3,})/.test(trimmed) ||
    trimmed.startsWith('>') ||
    /^(?:[-*_]\s*){3,}$/.test(trimmed) ||
    /^(?:[-+*]|\d+[.)])\s+/.test(trimmed) ||
    HTML_BLOCK_START_RE.test(trimmed)
  );
}

/**
 * 여러 줄 HTML 주석(`<!-- ... -->`)과 4칸 이상 들여쓴 코드 블록 줄을 걸러내는 공용 전처리 상태를 갱신한다.
 * 표·제목 인식 전에 호출해 주석·들여쓴 코드 블록 안의 예시 표가 실물 표로 오탐되지 않게 한다.
 */
function updateIgnoredBlockState(
  line: string,
  inHtmlComment: boolean,
): { nextInHtmlComment: boolean; skipLine: boolean } {
  const trimmed = line.trim();
  if (inHtmlComment) {
    return { nextInHtmlComment: !trimmed.includes('-->'), skipLine: true };
  }
  if (trimmed.startsWith('<!--')) {
    return { nextInHtmlComment: !trimmed.includes('-->'), skipLine: true };
  }
  if (/^(?: {4,}|\t)/.test(line)) {
    return { nextInHtmlComment: false, skipLine: true };
  }
  return { nextInHtmlComment: false, skipLine: false };
}

/**
 * GFM 마크다운 표 행을 셀 배열로 분해한다.
 * 이스케이프된 파이프(`\|`)는 열 경계가 아닌 셀 문자로 보존하며 바깥쪽 `|` 생략도 허용한다.
 * 표 본문 내부(`allowPipeLessBody=true`)에서는 블록 경계가 아닌 파이프 없는 일반 줄도
 * 1셀 본문 행(GFM 예시 202)으로 유지해 뒤따르는 정상 행이 조용히 탈락하지 않게 한다.
 */
function splitTableRow(line: string, allowPipeLessBody = false): string[] | null {
  const trimmed = line.trim();
  if (trimmed === '') return null;
  if (allowPipeLessBody && isTableBreakLine(trimmed)) return null;

  const parts: string[] = [];
  let current = '';
  let unescapedPipes = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && trimmed[i + 1] === '\\') {
      current += '\\\\';
      i++;
      continue;
    }
    if (ch === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (ch === '|') {
      unescapedPipes++;
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);

  if (unescapedPipes === 0) {
    return allowPipeLessBody ? [trimmed] : null;
  }

  // 양 끝 바깥쪽 `|`로 생긴 빈 토큰만 제거해 1셀 이상 실제 열을 유지한다.
  if (parts[0] === '') parts.shift();
  if (parts.length > 0 && parts[parts.length - 1] === '') parts.pop();
  return parts.map((cell) => cell.trim());
}

/** GFM 마크다운 표 구분선(`|---|`, `:-:`) 여부를 판별한다(하이픈 1개 이상). */
function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{1,}:?$/.test(cell));
}

/** 모든 셀이 빈칸·플레이스홀더(`—`, `없음` 등)로만 채워진 빈 대기열 표시자 행인지 판별한다. */
function isPlaceholderRow(cells: readonly string[]): boolean {
  return cells.every((cell) => normalizeItemId(cell) === null);
}

/**
 * 백로그 ID 셀에서 볼드(`**`)·백틱(`` ` ``)·공백을 벗기고 정규화된 ID를 돌려준다.
 * 플레이스홀더(`—`, `–`, `-`, `없음`, 빈칸)는 `null`을 돌려준다.
 */
function normalizeItemId(rawCell: string): string | null {
  const cleaned = rawCell.replace(/[*`]/g, '').trim();
  if (
    cleaned === '' ||
    cleaned === '—' ||
    cleaned === '–' ||
    cleaned === '-' ||
    cleaned === '없음'
  ) {
    return null;
  }
  return cleaned;
}

/** `next-up.md` 원시 UTF-8 바이트 크기가 상한(2,048B) 이하인지 판정한다. */
function checkNextUpByteLimit(markdown: string): { bytes: number; withinLimit: boolean } {
  const bytes = Buffer.byteLength(markdown, 'utf8');
  return { bytes, withinLimit: bytes <= NEXT_UP_BYTE_LIMIT };
}

/**
 * `next-up.md`에서 `## 0.`·`## 1.` 절 존재 여부, 각 절의 ID 목록, `§1` 유효 행 수를 추출한다.
 * 코드 펜스 내부는 무시해 예시 표가 오탐되지 않게 한다.
 */
function parseNextUp(markdown: string): ParsedNextUp {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let fence: FenceState | null = null;
  let inHtmlComment = false;
  let currentSection: '0' | '1' | 'other' = 'other';
  let hasSection0 = false;
  let hasSection1 = false;
  let hasSection0Table = false;
  let hasSection1Table = false;
  let idColIndex: number | null = null;
  let headerColCount = 0;
  let expectSeparator = false;
  let inTableBody = false;

  const section0Ids: string[] = [];
  const section1Ids: string[] = [];
  const missingIdRows: string[] = [];
  let section1RowCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceStep = updateFenceState(line, fence);
    fence = fenceStep.next;
    if (fenceStep.isFenceLine || fence !== null) {
      idColIndex = null;
      headerColCount = 0;
      expectSeparator = false;
      inTableBody = false;
      continue;
    }

    const ignored = updateIgnoredBlockState(line, inHtmlComment);
    inHtmlComment = ignored.nextInHtmlComment;
    if (ignored.skipLine) {
      idColIndex = null;
      headerColCount = 0;
      expectSeparator = false;
      inTableBody = false;
      continue;
    }

    if (/^##\s+0\./.test(trimmed)) {
      currentSection = '0';
      hasSection0 = true;
      idColIndex = null;
      headerColCount = 0;
      expectSeparator = false;
      inTableBody = false;
      continue;
    }
    if (/^##\s+1\./.test(trimmed)) {
      currentSection = '1';
      hasSection1 = true;
      idColIndex = null;
      headerColCount = 0;
      expectSeparator = false;
      inTableBody = false;
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      currentSection = 'other';
      idColIndex = null;
      headerColCount = 0;
      expectSeparator = false;
      inTableBody = false;
      continue;
    }

    if (currentSection === 'other') continue;

    const cells = splitTableRow(line, inTableBody);
    if (cells === null) {
      if (inTableBody) {
        idColIndex = null;
        headerColCount = 0;
        inTableBody = false;
      }
      expectSeparator = false;
      continue;
    }

    if (idColIndex === null) {
      const normalizedHeaders = cells.map((cell) => cell.replace(/[*`]/g, '').trim());
      // `| # | ID |`처럼 순번 열과 ID 열이 공존할 때 명시적인 `ID` 열을 우선 선택한다.
      const explicitIdIdx = normalizedHeaders.indexOf('ID');
      const idx = explicitIdIdx !== -1 ? explicitIdIdx : normalizedHeaders.indexOf('#');
      if (idx !== -1) {
        idColIndex = idx;
        headerColCount = cells.length;
        expectSeparator = true;
      }
      continue;
    }

    if (expectSeparator) {
      expectSeparator = false;
      if (isSeparatorRow(cells) && cells.length === headerColCount) {
        inTableBody = true;
        if (currentSection === '0') {
          hasSection0Table = true;
        } else {
          hasSection1Table = true;
        }
      } else {
        idColIndex = null;
        headerColCount = 0;
      }
      continue;
    }

    if (!inTableBody) continue;
    if (isPlaceholderRow(cells)) continue;

    if (currentSection === '1') {
      section1RowCount++;
    }

    const rawId = cells[idColIndex] ?? '';
    const id = normalizeItemId(rawId);
    if (id === null) {
      missingIdRows.push(`§${currentSection}: ${trimmed}`);
      continue;
    }

    if (currentSection === '0') {
      section0Ids.push(id);
    } else {
      section1Ids.push(id);
    }
  }

  return {
    hasSection0,
    hasSection1,
    hasSection0Table,
    hasSection1Table,
    section0Ids,
    section1Ids,
    section1RowCount,
    missingIdRows,
  };
}

/**
 * Cold 백로그 파일에서 첫 열 헤더가 `#`인 항목 표의 수와 열린 ID 목록을 추출한다.
 * 어휘 설명 표(`| 상태 | 뜻 |`)와 코드 펜스 내부 예시는 무시한다.
 */
function parseColdBacklog(markdown: string): ParsedColdBacklog {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const ids: string[] = [];
  let tableCount = 0;
  let fence: FenceState | null = null;
  let inHtmlComment = false;
  let headerColCount = 0;
  let expectSeparator = false;
  let inItemTable = false;

  for (const line of lines) {
    const fenceStep = updateFenceState(line, fence);
    fence = fenceStep.next;
    if (fenceStep.isFenceLine || fence !== null) {
      headerColCount = 0;
      expectSeparator = false;
      inItemTable = false;
      continue;
    }

    const ignored = updateIgnoredBlockState(line, inHtmlComment);
    inHtmlComment = ignored.nextInHtmlComment;
    if (ignored.skipLine) {
      headerColCount = 0;
      expectSeparator = false;
      inItemTable = false;
      continue;
    }

    const cells = splitTableRow(line, inItemTable);
    if (cells === null) {
      headerColCount = 0;
      expectSeparator = false;
      inItemTable = false;
      continue;
    }

    if (!inItemTable && !expectSeparator) {
      const firstHeader = (cells[0] ?? '').replace(/[*`]/g, '').trim();
      if (firstHeader === '#') {
        headerColCount = cells.length;
        expectSeparator = true;
      }
      continue;
    }

    if (expectSeparator) {
      expectSeparator = false;
      inItemTable = isSeparatorRow(cells) && cells.length === headerColCount;
      if (inItemTable) tableCount++;
      continue;
    }

    const id = normalizeItemId(cells[0] ?? '');
    if (id !== null) ids.push(id);
  }

  return { tableCount, ids };
}

/** Cold 백로그에서 추출된 ID 목록만 반환하는 편의 래퍼. */
function extractColdBacklogIds(markdown: string): string[] {
  return parseColdBacklog(markdown).ids;
}

/**
 * 단일 위치 원칙 위반(`§0` 내부·`§1` 내부·`§0↔§1`·`Hot↔Cold` 중복)을 모두 검출한다.
 * Cold 백로그끼리의 기존 레거시 ID 관계는 이번 가드 대상이 아니므로 Hot에 속한 ID만 대조한다.
 */
function findDuplicateBacklogIds(
  section0Ids: readonly string[],
  section1Ids: readonly string[],
  coldIdsByFile: Readonly<Record<string, readonly string[]>>,
): DuplicateIdHit[] {
  const locationsById = new Map<string, string[]>();
  const record = (id: string, loc: string) => {
    const list = locationsById.get(id);
    if (list) {
      list.push(loc);
    } else {
      locationsById.set(id, [loc]);
    }
  };

  for (const id of section0Ids) record(id, 'next-up.md §0');
  for (const id of section1Ids) record(id, 'next-up.md §1');

  const hotIds = new Set([...section0Ids, ...section1Ids]);
  for (const [file, ids] of Object.entries(coldIdsByFile)) {
    for (const id of ids) {
      if (hotIds.has(id)) {
        record(id, file);
      }
    }
  }

  const hits: DuplicateIdHit[] = [];
  for (const [id, locations] of locationsById.entries()) {
    if (locations.length > 1) {
      hits.push({ id, locations });
    }
  }
  return hits;
}

/** 특정 마크다운 제목(`headingPrefix`)부터 다음 동급 이상 제목 전까지의 절 본문을 잘라낸다. */
function extractSection(markdown: string, headingPrefix: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((line) => line.startsWith(headingPrefix));
  if (start === -1) return '';
  const levelMatch = /^(#+)\s/.exec(headingPrefix);
  const level = levelMatch ? levelMatch[1].length : 2;
  const endRel = lines.slice(start + 1).findIndex((line) => {
    const m = /^(#+)\s/.exec(line);
    return m !== null && m[1].length <= level;
  });
  const end = endRel === -1 ? lines.length : start + 1 + endRel;
  return lines.slice(start, end).join('\n');
}

function parseDecision(stdout: string): { decision?: string; reason?: string } | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as { decision?: string; reason?: string };
}

function writeRepoFile(repo: string, relPath: string, content = '# temp\n'): string {
  const abs = path.join(repo, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
  return abs;
}

// ---------------------------------------------------------------------------
// 1. 순수 파서·규칙 단위 테스트 (경계·실패 시나리오)
// ---------------------------------------------------------------------------

describe('백로그 2계층 순수 파서·규칙 단위 테스트', () => {
  it('UTF-8 바이트 상한은 2,048B 통과, 2,049B 실패다(다바이트 한글 포함)', () => {
    expect(checkNextUpByteLimit('a'.repeat(2_048))).toEqual({ bytes: 2_048, withinLimit: true });
    expect(checkNextUpByteLimit('a'.repeat(2_049))).toEqual({ bytes: 2_049, withinLimit: false });
    // 한글 1글자는 UTF-8 3바이트: 682 × 3 + 2 = 2,048B / + 3 = 2,049B
    expect(checkNextUpByteLimit(`${'가'.repeat(682)}aa`)).toEqual({
      bytes: 2_048,
      withinLimit: true,
    });
    expect(checkNextUpByteLimit(`${'가'.repeat(682)}aaa`)).toEqual({
      bytes: 2_049,
      withinLimit: false,
    });
  });

  it('§1 활성 대기열 행 수는 0행(빈 표·플레이스홀더)·7행 통과, 8행 실패다', () => {
    const makeDoc = (rows: string[]) =>
      [
        '# 다음 작업 대기열',
        '',
        '## 0. 연속 후속',
        '| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |',
        '|---|---|---|---|---|',
        '| — | — | — | 없음 | — |',
        '',
        '## 1. 지금 추천 작업',
        '| 순서 | ID | 상태 | 작업 | 범위 · 선행 |',
        '|---|---|---|---|---|',
        ...rows,
      ].join('\n');

    const emptyDoc = parseNextUp(makeDoc([]));
    expect(emptyDoc.hasSection0Table).toBe(true);
    expect(emptyDoc.hasSection1Table).toBe(true);
    expect(emptyDoc.section1RowCount).toBe(0);
    expect(emptyDoc.section1RowCount).toBeLessThanOrEqual(ACTIVE_QUEUE_ROW_LIMIT);

    const placeholderDoc = parseNextUp(makeDoc(['| — | — | — | 없음 | — |']));
    expect(placeholderDoc.hasSection0Table).toBe(true);
    expect(placeholderDoc.hasSection1Table).toBe(true);
    expect(placeholderDoc.section1RowCount).toBe(0);

    const sevenRows = Array.from(
      { length: 7 },
      (_, i) => `| ${i + 1} | P-${i + 1} | 열림 | 작업 ${i + 1} | 범위 |`,
    );
    const sevenDoc = parseNextUp(makeDoc(sevenRows));
    expect(sevenDoc.hasSection1Table).toBe(true);
    expect(sevenDoc.section1RowCount).toBe(7);
    expect(sevenDoc.section1RowCount).toBeLessThanOrEqual(ACTIVE_QUEUE_ROW_LIMIT);

    const eightDoc = parseNextUp(makeDoc([...sevenRows, '| 8 | P-8 | 열림 | 작업 8 | 범위 |']));
    expect(eightDoc.section1RowCount).toBe(8);
    expect(eightDoc.section1RowCount).toBeGreaterThan(ACTIVE_QUEUE_ROW_LIMIT);

    // 표 누락 또는 ID 열명 변경 시 거짓 초록(0행 통과)을 막기 위해 표 검출 실패를 드러낸다.
    const missingTables = parseNextUp(
      '# 다음 작업 대기열\n\n## 0. 연속 후속\n없음\n\n## 1. 지금 추천 작업\n없음\n',
    );
    expect(missingTables.hasSection0).toBe(true);
    expect(missingTables.hasSection1).toBe(true);
    expect(missingTables.hasSection0Table).toBe(false);
    expect(missingTables.hasSection1Table).toBe(false);

    const renamedIdHeader = parseNextUp(
      [
        '# 다음 작업 대기열',
        '',
        '## 0. 연속 후속',
        '| 항목코드 | 상태 | 대상 작업 |',
        '|---|---|---|',
        '| P-1b | 대기 | 로드맵 |',
        '',
        '## 1. 지금 추천 작업',
        '| 순서 | 항목코드 | 상태 | 작업 | 범위 · 선행 |',
        '|---|---|---|---|---|',
        ...sevenRows,
        '| 8 | P-8 | 열림 | 작업 8 | 범위 |',
      ].join('\n'),
    );
    expect(renamedIdHeader.hasSection0Table).toBe(false);
    expect(renamedIdHeader.hasSection1Table).toBe(false);

    // 바깥쪽 끝 `|`를 생략한 GFM 표 행도 정상 집계해 8행 상한 초과가 누락되지 않아야 한다.
    const trailingPipeOmitted = parseNextUp(
      makeDoc([
        '| 1 | P-1 | 열림 | 작업 1 | 범위',
        ...sevenRows.slice(1),
        '| 8 | P-8 | 열림 | 작업 8 | 범위 |',
      ]),
    );
    expect(trailingPipeOmitted.hasSection1Table).toBe(true);
    expect(trailingPipeOmitted.section1RowCount).toBe(8);
    expect(trailingPipeOmitted.section1RowCount).toBeGreaterThan(ACTIVE_QUEUE_ROW_LIMIT);

    // 헤더와 구분선의 열 수가 다르면 유효한 마크다운 표로 인정하지 않는다.
    const mismatchedSeparator = parseNextUp(
      [
        '# 다음 작업 대기열',
        '',
        '## 0. 연속 후속',
        '| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |',
        '|---|',
        '| P-1b | 대기 | P-1a | 로드맵 | 맥락 |',
        '',
        '## 1. 지금 추천 작업',
        '| 순서 | ID | 상태 | 작업 | 범위 · 선행 |',
        '|---|',
        '| 1 | P-2a | 열림 | 절단 | 선행 |',
      ].join('\n'),
    );
    expect(mismatchedSeparator.hasSection0Table).toBe(false);
    expect(mismatchedSeparator.hasSection1Table).toBe(false);

    // 표 본문에 파이프 없는 줄(`1`)이 끼어도 표를 조기 종료하지 않고 뒤 7행과 ID 누락을 모두 잡는다.
    const pipeLessBodyRow = parseNextUp(makeDoc(['1', ...sevenRows]));
    expect(pipeLessBodyRow.hasSection1Table).toBe(true);
    expect(pipeLessBodyRow.section1RowCount).toBe(8);
    expect(pipeLessBodyRow.section1Ids).toHaveLength(7);
    expect(pipeLessBodyRow.missingIdRows).toEqual(['§1: 1']);

    // 작업명이 적혀 있는데 ID 셀이 빈 8번째 행은 상한 초과와 ID 누락 모두에 걸린다.
    const missingIdEighthRow = parseNextUp(
      makeDoc([...sevenRows, '| 8 | | 열림 | 실제 작업 | 선행 |']),
    );
    expect(missingIdEighthRow.section1RowCount).toBe(8);
    expect(missingIdEighthRow.section1RowCount).toBeGreaterThan(ACTIVE_QUEUE_ROW_LIMIT);
    expect(missingIdEighthRow.missingIdRows).toHaveLength(1);

    // 틸드(`~~~`) 코드 펜스 안의 예시 표와 짧은 같은 문자 펜스(`~~~` inside `~~~~`)는 무시한다.
    const tildeFencedOnly = parseNextUp(
      [
        '# 다음 작업 대기열',
        '',
        '## 0. 연속 후속',
        '~~~markdown',
        '| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |',
        '|---|---|---|---|---|',
        '| P-1b | 대기 | P-1a | 예시 | 무시 대상 |',
        '~~~',
        '',
        '## 1. 지금 추천 작업',
        '~~~~markdown',
        '~~~',
        '| 순서 | ID | 상태 | 작업 | 범위 · 선행 |',
        '|---|---|---|---|---|',
        '| 1 | P-2a | 열림 | 예시 | 무시 대상 |',
        '~~~~',
      ].join('\n'),
    );
    expect(tildeFencedOnly.hasSection0Table).toBe(false);
    expect(tildeFencedOnly.hasSection1Table).toBe(false);
    expect(tildeFencedOnly.section1RowCount).toBe(0);

    // 정상 7행 표 바로 뒤 HTML 블록은 새 블록으로 표를 종료하므로 8번째 작업으로 오탐하지 않는다.
    const followedByHtmlBlock = parseNextUp(makeDoc([...sevenRows, '<div>note</div>']));
    expect(followedByHtmlBlock.hasSection1Table).toBe(true);
    expect(followedByHtmlBlock.section1RowCount).toBe(7);
    expect(followedByHtmlBlock.missingIdRows).toEqual([]);

    // 반면 `<span>` 같은 인라인 HTML로 시작하는 행은 표 본문으로 계속 집계해 8행 초과를 잡는다.
    const inlineHtmlRow = parseNextUp(
      makeDoc([
        ...sevenRows.slice(0, 6),
        '<span>7</span> | P-7 | 열림 | 작업 7 | 범위',
        '| 8 | P-8 | 열림 | 작업 8 | 범위 |',
      ]),
    );
    expect(inlineHtmlRow.section1RowCount).toBe(8);
    expect(inlineHtmlRow.section1Ids).toContain('P-7');
    expect(inlineHtmlRow.section1Ids).toContain('P-8');

    // 전체가 HTML 주석 또는 4칸 들여쓰기 코드 블록으로 감싸진 표는 실물 표로 인정하지 않는다.
    const validDocText = makeDoc(sevenRows.slice(0, 2));
    const htmlCommentedDoc = parseNextUp(`<!--\n${validDocText}\n-->\n`);
    expect(htmlCommentedDoc.hasSection0Table).toBe(false);
    expect(htmlCommentedDoc.hasSection1Table).toBe(false);

    const indentedCodeDoc = parseNextUp(
      validDocText
        .split('\n')
        .map((line) => `    ${line}`)
        .join('\n'),
    );
    expect(indentedCodeDoc.hasSection0Table).toBe(false);
    expect(indentedCodeDoc.hasSection1Table).toBe(false);

    // `| # | ID |`처럼 순번 열이 `#`인 표에서도 `ID` 열을 우선 선택해 중복을 놓치지 않는다.
    const hashOrderAndId = parseNextUp(
      [
        '# 다음 작업 대기열',
        '',
        '## 0. 연속 후속',
        '| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |',
        '|---|---|---|---|---|',
        '| P-1b | 대기 | P-1a | 로드맵 | 맥락 |',
        '',
        '## 1. 지금 추천 작업',
        '| # | ID | 상태 | 작업 | 범위 · 선행 |',
        '|---|---|---|---|---|',
        '| 1 | P-1b | 열림 | 중복 작업 | 선행 |',
      ].join('\n'),
    );
    expect(hashOrderAndId.section1Ids).toEqual(['P-1b']);
    expect(
      findDuplicateBacklogIds(hashOrderAndId.section0Ids, hashOrderAndId.section1Ids, {}),
    ).toEqual([{ id: 'P-1b', locations: ['next-up.md §0', 'next-up.md §1'] }]);
  });

  it('볼드·하이픈 ID를 정상 추출하고 플레이스홀더를 무시하며 §0↔§1 및 Hot↔Cold 중복을 검출한다', () => {
    const nextUpSample = [
      '# 다음 작업 대기열',
      '',
      '## 0. 연속 후속',
      '| ID | 상태 | 선행 완료 | 대상 작업 | 이어받을 핵심 맥락 |',
      '|---|---|---|---|---|',
      '| **P-1b** | 대기 | `P-1a` | 로드맵 등재 | 후속 |',
      '| — | — | — | 없음 | — |',
      '',
      '## 1. 지금 추천 작업',
      '| 순서 | ID | 상태 | 작업 | 범위 · 선행 |',
      '|---|---|---|---|---|',
      '| 1 | `P-2a` | 열림 | 이동 절단 | P-1b 후 |',
      '| 2 | **P-3-gate** | 열림 | Fun Gate | P-3a 후 |',
      '| 3 | P-1b | 열림 | 중복 항목 | §0과 중복 |',
      '| 4 | F150 | 열림 | 웹 빌드 수정 | Cold와 중복 |',
    ].join('\n');

    const parsed = parseNextUp(nextUpSample);
    expect(parsed.section0Ids).toEqual(['P-1b']);
    expect(parsed.section1Ids).toEqual(['P-2a', 'P-3-gate', 'P-1b', 'F150']);

    const coldSample = [
      '### 상태 · 우선 어휘',
      '| 상태 | 뜻 |',
      '|---|---|',
      '| `열림` | 아직 손대지 않음 |',
      '',
      '## F. 로버스트니스',
      '| # | 상태 | 우선 | 항목 | 요약 · 왜 | 출처 |',
      '|---|---|---|---|---|---|',
      '| F150 | 열림 | 중 | 웹 빌드 수정 | 요약 | 출처 |',
      '| F165 | 열림 | 낮음 | 컨텍스트 절감 | 요약 | 출처 |',
    ].join('\n');

    const coldIds = extractColdBacklogIds(coldSample);
    expect(coldIds).toEqual(['F150', 'F165']);

    // 유효한 GFM 짧은 구분선(`:-:`)과 헤더 내 이스케이프 파이프(`\|`)도 정상 파싱한다.
    const gfmColdSample = [
      '# | 항목 \\| 요약',
      ':-: | ---',
      'P-1b | 로드맵 등재',
      '1',
      'P-2a | 이동 절단',
    ].join('\n');
    expect(parseColdBacklog(gfmColdSample)).toEqual({
      tableCount: 1,
      ids: ['P-1b', '1', 'P-2a'],
    });
    // 모든 항목을 아카이브해 데이터 행이 0개인 빈 보관 백로그 표도 표 인식은 성공한다.
    expect(parseColdBacklog('# | 상태\n---|---\n')).toEqual({ tableCount: 1, ids: [] });

    const duplicates = findDuplicateBacklogIds(parsed.section0Ids, parsed.section1Ids, {
      'docs/development/backlog-implement.md': coldIds,
    });
    expect(duplicates).toEqual([
      { id: 'P-1b', locations: ['next-up.md §0', 'next-up.md §1'] },
      { id: 'F150', locations: ['next-up.md §1', 'docs/development/backlog-implement.md'] },
    ]);
  });
});

// ---------------------------------------------------------------------------
// 2. 실물 문서 불변식 가드
// ---------------------------------------------------------------------------

describe('백로그 2계층 실물 문서 불변식 가드', () => {
  const nextUpPath = path.join(ROOT, 'docs/development/next-up.md');
  const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  it('docs/development/next-up.md가 존재하고 원시 UTF-8 크기가 2,048바이트 이하다', () => {
    expect(fs.existsSync(nextUpPath)).toBe(true);
    const raw = fs.readFileSync(nextUpPath, 'utf8');
    const { bytes, withinLimit } = checkNextUpByteLimit(raw);
    const report = withinLimit
      ? ''
      : `docs/development/next-up.md 크기가 ${bytes}B로 상한 ${NEXT_UP_BYTE_LIMIT}B를 ${bytes - NEXT_UP_BYTE_LIMIT}B 초과했다.`;
    expect(report).toBe('');
  });

  it('next-up.md가 §0·§1 필수 표 구조를 갖추고 ID 누락 없이 §1이 7개 상한 이내다', () => {
    const raw = read('docs/development/next-up.md');
    const parsed = parseNextUp(raw);
    expect(parsed.hasSection0).toBe(true);
    expect(parsed.hasSection1).toBe(true);
    expect(parsed.hasSection0Table).toBe(true);
    expect(parsed.hasSection1Table).toBe(true);
    expect(parsed.missingIdRows).toEqual([]);
    expect(parsed.section1RowCount).toBeLessThanOrEqual(ACTIVE_QUEUE_ROW_LIMIT);
  });

  it('next-up.md 내부(§0·§1) 및 Cold 백로그 3종 열린 표와 ID 중복이 0건이다', () => {
    const parsed = parseNextUp(read('docs/development/next-up.md'));
    const coldIdsByFile: Record<string, string[]> = {};
    for (const rel of COLD_BACKLOG_FILES) {
      const cold = parseColdBacklog(read(rel));
      // 빈 보관 표는 허용하되, 표 구조 자체를 못 읽어 중복 검사가 무력화되는 회귀는 차단한다.
      expect(cold.tableCount, rel).toBeGreaterThan(0);
      coldIdsByFile[rel] = cold.ids;
    }

    const duplicates = findDuplicateBacklogIds(
      parsed.section0Ids,
      parsed.section1Ids,
      coldIdsByFile,
    );
    const report = duplicates.map((hit) => `${hit.id}: ${hit.locations.join(', ')}`).join('\n');
    expect(report).toBe('');
  });

  it('진입·정본·절차 문서 7종이 2계층 백로그 규칙으로 정합하게 맞물린다', () => {
    const claudeMd = read('CLAUDE.md');
    const nextWorkRow = claudeMd
      .split(/\r?\n/)
      .find((line) => line.startsWith('| 다음에 뭘 하나 |'));
    expect(nextWorkRow).toContain('docs/development/next-up.md');
    const recommendSection = extractSection(claudeMd, '### 작업 시작과 사람 게이트');
    expect(recommendSection).toContain('next-up.md');
    expect(recommendSection).toContain('§0');

    const docsRef = read('docs/development/spec/docs-references.md');
    const backlogLayerRow = docsRef
      .split(/\r?\n/)
      .find((line) => line.startsWith('| **백로그** |'));
    expect(backlogLayerRow).toContain('next-up.md');

    const backlogRules = extractSection(
      read('docs/development/backlog.md'),
      '## 사용법 / 운영 규칙',
    );
    expect(backlogRules).toContain('next-up.md');
    expect(backlogRules).toContain('2KB');
    expect(backlogRules).toContain('7개');
    expect(backlogRules).toContain('단일 위치');
    expect(backlogRules).toContain('origin/main:docs/development/next-up.md');

    const planningBacklog = extractSection(
      read('docs/development/workflow/planning.md'),
      '## 백로그 확인 (필수)',
    );
    expect(planningBacklog).toContain('next-up.md');
    expect(planningBacklog).toContain('키워드');

    const implOutOfSlice = extractSection(
      read('docs/development/workflow/implementation.md'),
      '## 슬라이스 밖 항목이 보이면',
    );
    expect(implOutOfSlice).toContain('next-up.md');
    expect(implOutOfSlice).toContain('backlog.md');

    const uvCleanup = extractSection(
      read('docs/development/workflow/user-verification.md'),
      '### 1. 문서 정리',
    );
    expect(uvCleanup).toContain('next-up.md');

    const prReadyStatus = extractSection(
      read('docs/development/workflow/pr-ready.md'),
      '## 1. 상태 표시 확정',
    );
    expect(prReadyStatus).toContain('next-up.md');
    expect(prReadyStatus).toContain('§0');
  });
});

// ---------------------------------------------------------------------------
// 3. Antigravity 훅 보안·동작 회귀 테스트 (human-gates-agy.mjs)
// ---------------------------------------------------------------------------

describe('human-gates-agy.mjs — next-up.md pr-ready 자동 승인 및 보안 경계', () => {
  it('pr-ready 단계 + feat/<feature> 브랜치에서 next-up.md 단독 및 기존 백로그 복합 git add를 auto_approve한다', () => {
    const repo = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    writeRepoFile(repo, 'docs/development/next-up.md', '# next-up\n');
    writeRepoFile(repo, 'docs/development/backlog.md', '# backlog\n');

    const single = runAgyHumanGateHook(repo, 'git add docs/development/next-up.md');
    expect(single.status).toBe(0);
    expect(parseDecision(single.stdout)).toEqual({ decision: 'auto_approve' });

    const multi = runAgyHumanGateHook(
      repo,
      'git add docs/development/next-up.md docs/development/backlog.md',
    );
    expect(multi.status).toBe(0);
    expect(parseDecision(multi.stdout)).toEqual({ decision: 'auto_approve' });
  });

  it.each([
    ['planning', undefined],
    ['implementation', undefined],
    ['user-verification', undefined],
    ['user-verification', 'PR승인'],
  ] as const)('비허용 단계(phase=%s, lastUserInput=%s)에서는 git add docs/development/next-up.md를 자동 승인하지 않는다', (phase, lastUserInput) => {
    const repo = makeRepo({ phase, feature: 'backlog-two-tier', git: true });
    writeRepoFile(repo, 'docs/development/next-up.md', '# next-up\n');

    const res = runAgyHumanGateHook(repo, 'git add docs/development/next-up.md', {
      lastUserInput,
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
  });

  it('pr-ready 단계라도 대소문자 변형·미존재 파일·하드 링크(nlink > 1)는 fail-closed로 거부한다', () => {
    // 1) 미존재 파일
    const repoMissing = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    const missingRes = runAgyHumanGateHook(repoMissing, 'git add docs/development/next-up.md');
    expect(missingRes.status).toBe(0);
    expect(missingRes.stdout).toBe('');

    // 2) 대소문자 변형
    const repoCase = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    writeRepoFile(repoCase, 'docs/development/next-up.md', '# next-up\n');
    const caseRes = runAgyHumanGateHook(repoCase, 'git add docs/development/Next-Up.md');
    expect(caseRes.status).toBe(0);
    expect(caseRes.stdout).toBe('');

    // 3) 하드 링크(nlink > 1)
    const repoHardLink = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    const nextUpAbs = writeRepoFile(repoHardLink, 'docs/development/next-up.md', '# next-up\n');
    const aliasAbs = path.join(repoHardLink, 'docs/development/next-up-alias.md');
    fs.linkSync(nextUpAbs, aliasAbs);
    const hardLinkRes = runAgyHumanGateHook(repoHardLink, 'git add docs/development/next-up.md');
    expect(hardLinkRes.status).toBe(0);
    expect(hardLinkRes.stdout).toBe('');
  });
});
