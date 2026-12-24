/**
 * 백로그 2계층(`next-up.md` + 보관 백로그 3종) GFM 마크다운 순수 파서 도우미.
 *
 * I/O·자식 프로세스 호출이 전혀 없는 순수 문자열 처리 전용 모듈이며,
 * `tests/workflow/BacklogTwoTier.test.ts`에서 단위 테스트 및 실물 문서 불변식 검증에 사용한다.
 */

/** `docs/development/next-up.md` 원시 UTF-8 바이트 상한. */
export const NEXT_UP_BYTE_LIMIT = 2_048;

/** `next-up.md` §1 지금 추천 작업 표의 최대 항목 수. */
export const ACTIVE_QUEUE_ROW_LIMIT = 7;

export const COLD_BACKLOG_FILES = [
  'docs/development/backlog.md',
  'docs/development/backlog-implement.md',
  'docs/development/backlog-docs.md',
] as const;

export interface ParsedNextUp {
  hasSection0: boolean;
  hasSection1: boolean;
  hasSection0Table: boolean;
  hasSection1Table: boolean;
  section0Ids: string[];
  section1Ids: string[];
  section1RowCount: number;
  missingIdRows: string[];
}

export interface DuplicateIdHit {
  id: string;
  locations: string[];
}

interface FenceState {
  char: '`' | '~';
  length: number;
}

export interface ParsedColdBacklog {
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
export function checkNextUpByteLimit(markdown: string): { bytes: number; withinLimit: boolean } {
  const bytes = Buffer.byteLength(markdown, 'utf8');
  return { bytes, withinLimit: bytes <= NEXT_UP_BYTE_LIMIT };
}

/**
 * `next-up.md`에서 `## 0.`·`## 1.` 절 존재 여부, 각 절의 ID 목록, `§1` 유효 행 수를 추출한다.
 * 코드 펜스 내부는 무시해 예시 표가 오탐되지 않게 한다.
 */
export function parseNextUp(markdown: string): ParsedNextUp {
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
export function parseColdBacklog(markdown: string): ParsedColdBacklog {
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
export function extractColdBacklogIds(markdown: string): string[] {
  return parseColdBacklog(markdown).ids;
}

/**
 * 단일 위치 원칙 위반(`§0` 내부·`§1` 내부·`§0↔§1`·`Hot↔Cold` 중복)을 모두 검출한다.
 * Cold 백로그끼리의 기존 레거시 ID 관계는 이번 가드 대상이 아니므로 Hot에 속한 ID만 대조한다.
 */
export function findDuplicateBacklogIds(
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
