/**
 * 백로그 2계층 구조(`P-1a`) 회귀 가드.
 *
 * 1. 순수 파서·규칙 단위 테스트: `next-up.md` 2,048B 상한, `§1` 7행 상한,
 *    거짓 초록 방지, GFM 표 경계, 무시 영역(펜스·HTML·주석·들여쓰기),
 *    볼드·하이픈 ID 추출 및 플레이스홀더(`—`) 무시, `§0↔§1`·`Hot↔Cold` 중복 검출.
 * 2. 실물 문서 불변식 가드: `docs/development/next-up.md` 존재·크기·구조·중복 0건.
 *
 * 관심사별로 분리된 모듈:
 * - `tests/workflow/helpers/BacklogTwoTierParser.ts` — 순수 GFM 마크다운 파서·중복 검출 도우미
 * - `tests/workflow/AgyHumanGatePolicy.test.ts` — `next-up.md` `pr-ready` `git add` 자동 승인 및 보안 경계 6건
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ACTIVE_QUEUE_ROW_LIMIT,
  COLD_BACKLOG_FILES,
  checkNextUpByteLimit,
  extractColdBacklogIds,
  findDuplicateBacklogIds,
  NEXT_UP_BYTE_LIMIT,
  parseColdBacklog,
  parseNextUp,
} from './helpers/BacklogTwoTierParser';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

// ---------------------------------------------------------------------------
// 1. 순수 파서·규칙 단위 테스트 (경계·실패 시나리오)
// ---------------------------------------------------------------------------

describe('백로그 2계층 순수 파서·규칙 단위 테스트', () => {
  const makeNextUpDoc = (rows: string[]) =>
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

  const sevenRows = Array.from(
    { length: 7 },
    (_, i) => `| ${i + 1} | P-${i + 1} | 열림 | 작업 ${i + 1} | 범위 |`,
  );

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

  it('§1 활성 대기열 행 수는 0행(빈 표·플레이스홀더)·7행 통과, 8행 및 ID 누락 8번째 행 실패다', () => {
    const emptyDoc = parseNextUp(makeNextUpDoc([]));
    expect(emptyDoc.hasSection0Table).toBe(true);
    expect(emptyDoc.hasSection1Table).toBe(true);
    expect(emptyDoc.section1RowCount).toBe(0);
    expect(emptyDoc.section1RowCount).toBeLessThanOrEqual(ACTIVE_QUEUE_ROW_LIMIT);

    const placeholderDoc = parseNextUp(makeNextUpDoc(['| — | — | — | 없음 | — |']));
    expect(placeholderDoc.hasSection0Table).toBe(true);
    expect(placeholderDoc.hasSection1Table).toBe(true);
    expect(placeholderDoc.section1RowCount).toBe(0);

    const sevenDoc = parseNextUp(makeNextUpDoc(sevenRows));
    expect(sevenDoc.hasSection1Table).toBe(true);
    expect(sevenDoc.section1RowCount).toBe(7);
    expect(sevenDoc.section1RowCount).toBeLessThanOrEqual(ACTIVE_QUEUE_ROW_LIMIT);

    const eightDoc = parseNextUp(
      makeNextUpDoc([...sevenRows, '| 8 | P-8 | 열림 | 작업 8 | 범위 |']),
    );
    expect(eightDoc.section1RowCount).toBe(8);
    expect(eightDoc.section1RowCount).toBeGreaterThan(ACTIVE_QUEUE_ROW_LIMIT);

    // 작업명이 적혀 있는데 ID 셀이 빈 8번째 행은 상한 초과와 ID 누락 모두에 걸린다.
    const missingIdEighthRow = parseNextUp(
      makeNextUpDoc([...sevenRows, '| 8 | | 열림 | 실제 작업 | 선행 |']),
    );
    expect(missingIdEighthRow.section1RowCount).toBe(8);
    expect(missingIdEighthRow.section1RowCount).toBeGreaterThan(ACTIVE_QUEUE_ROW_LIMIT);
    expect(missingIdEighthRow.missingIdRows).toHaveLength(1);
  });

  it('표 누락·ID 열명 변경·헤더/구분선 열 수 불일치를 검출해 거짓 초록을 막는다', () => {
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
  });

  it('GFM 표 경계: 바깥 끝 | 생략·파이프 없는 본문 줄 유지·| # | ID | 공존 시 ID 열 우선', () => {
    // 바깥쪽 끝 `|`를 생략한 GFM 표 행도 정상 집계해 8행 상한 초과가 누락되지 않아야 한다.
    const trailingPipeOmitted = parseNextUp(
      makeNextUpDoc([
        '| 1 | P-1 | 열림 | 작업 1 | 범위',
        ...sevenRows.slice(1),
        '| 8 | P-8 | 열림 | 작업 8 | 범위 |',
      ]),
    );
    expect(trailingPipeOmitted.hasSection1Table).toBe(true);
    expect(trailingPipeOmitted.section1RowCount).toBe(8);
    expect(trailingPipeOmitted.section1RowCount).toBeGreaterThan(ACTIVE_QUEUE_ROW_LIMIT);

    // 표 본문에 파이프 없는 줄(`1`)이 끼어도 표를 조기 종료하지 않고 뒤 7행과 ID 누락을 모두 잡는다.
    const pipeLessBodyRow = parseNextUp(makeNextUpDoc(['1', ...sevenRows]));
    expect(pipeLessBodyRow.hasSection1Table).toBe(true);
    expect(pipeLessBodyRow.section1RowCount).toBe(8);
    expect(pipeLessBodyRow.section1Ids).toHaveLength(7);
    expect(pipeLessBodyRow.missingIdRows).toEqual(['§1: 1']);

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

  it('무시 영역 및 블록 경계: 틸드 코드 펜스·HTML 블록/인라인·HTML 주석·4칸 들여쓰기 코드 블록', () => {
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
    const followedByHtmlBlock = parseNextUp(makeNextUpDoc([...sevenRows, '<div>note</div>']));
    expect(followedByHtmlBlock.hasSection1Table).toBe(true);
    expect(followedByHtmlBlock.section1RowCount).toBe(7);
    expect(followedByHtmlBlock.missingIdRows).toEqual([]);

    // 반면 `<span>` 같은 인라인 HTML로 시작하는 행은 표 본문으로 계속 집계해 8행 초과를 잡는다.
    const inlineHtmlRow = parseNextUp(
      makeNextUpDoc([
        ...sevenRows.slice(0, 6),
        '<span>7</span> | P-7 | 열림 | 작업 7 | 범위',
        '| 8 | P-8 | 열림 | 작업 8 | 범위 |',
      ]),
    );
    expect(inlineHtmlRow.section1RowCount).toBe(8);
    expect(inlineHtmlRow.section1Ids).toContain('P-7');
    expect(inlineHtmlRow.section1Ids).toContain('P-8');

    // 전체가 HTML 주석 또는 4칸 들여쓰기 코드 블록으로 감싸진 표는 실물 표로 인정하지 않는다.
    const validDocText = makeNextUpDoc(sevenRows.slice(0, 2));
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
});
