/**
 * 정본(canon) 문서 생성기의 순수 로직 가드.
 *
 * CLI(`pnpm wf canon`)가 이 함수들로 슬러그를 검증하고 본문·인덱스 행을 만든다. 게이트 쪽
 * E2E는 `ClaudeMdSplit.test.ts`가 든다 — 샌드박스 하네스가 거기 있다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  assertOneLineField,
  DESIGN_PREFIXES,
  DEV_PREFIXES,
  insertCanonRow,
  parseCanonSlug,
  renderCanonDoc,
} from '../../.claude/lib/canon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('parseCanonSlug', () => {
  it('접두사와 주제로 가른다', () => {
    expect(parseCanonSlug('code-architecture', DEV_PREFIXES)).toEqual({
      prefix: 'code',
      topic: 'architecture',
    });
  });

  it('주제에 하이픈이 여럿이어도 접두사는 첫 조각 하나다', () => {
    expect(parseCanonSlug('game-combat-rules', DEV_PREFIXES)).toEqual({
      prefix: 'game',
      topic: 'combat-rules',
    });
  });

  it('주제에 숫자를 허용한다 (i18n)', () => {
    expect(parseCanonSlug('code-i18n', DEV_PREFIXES)).toEqual({ prefix: 'code', topic: 'i18n' });
  });

  it('디자인 쪽은 접두사 집합이 다르다', () => {
    expect(parseCanonSlug('art-direction', DESIGN_PREFIXES)).toEqual({
      prefix: 'art',
      topic: 'direction',
    });
    // 개발 접두사를 디자인 쪽에 쓰면 막힌다 — 집합이 폴더마다 닫혀 있다.
    expect(() => parseCanonSlug('code-foo', DESIGN_PREFIXES)).toThrow(/접두사/);
  });

  it('닫힌 집합 밖의 접두사를 거부하고 허용 목록을 알려 준다', () => {
    expect(() => parseCanonSlug('misc-foo', DEV_PREFIXES)).toThrow(/code/);
  });

  it('주제가 없으면 거부한다', () => {
    expect(() => parseCanonSlug('code', DEV_PREFIXES)).toThrow();
    expect(() => parseCanonSlug('code-', DEV_PREFIXES)).toThrow();
  });

  it('대문자를 거부한다 — 파일명 대소문자가 갈리면 Windows에서만 통과한다', () => {
    expect(() => parseCanonSlug('Code-Architecture', DEV_PREFIXES)).toThrow();
  });

  it('확장자를 붙이면 거부한다 — CLI가 .md를 붙인다', () => {
    expect(() => parseCanonSlug('code-architecture.md', DEV_PREFIXES)).toThrow();
  });

  it('경로 구분자와 상위 참조를 거부한다 (CLI가 이 값으로 파일을 쓴다)', () => {
    for (const bad of ['../evil', 'code-a/b', 'code-a\\b', '..', 'code-..']) {
      expect(() => parseCanonSlug(bad, DEV_PREFIXES), bad).toThrow();
    }
  });
});

describe('assertOneLineField', () => {
  it('평범한 한 줄은 통과한다', () => {
    expect(() => assertOneLineField('무엇이 무엇에 맞나', '질문')).not.toThrow();
  });

  it('줄바꿈을 거부한다 — 인덱스 표에 가짜 행이 삽입된다', () => {
    // /cso가 잡은 결함이다. `Q |\n| [\`fake.md\`](fake.md) | 가짜 |`를 넣으면 목록에
    // 등재된 적 없는 정본이 한 줄 앉는다.
    expect(() => assertOneLineField('Q\n| [`fake.md`](fake.md) | 가짜 |', '질문')).toThrow(
      /줄바꿈/,
    );
    expect(() => assertOneLineField('Q\r\nX', '질문')).toThrow(/줄바꿈/);
  });

  it('파이프를 거부한다 — 그 자리에서 열이 갈린다', () => {
    expect(() => assertOneLineField('a | b', '질문')).toThrow(/\|/);
  });

  it('빈 값과 공백만 있는 값을 거부한다', () => {
    expect(() => assertOneLineField('', '제목')).toThrow();
    expect(() => assertOneLineField('   ', '제목')).toThrow();
  });
});

describe('renderCanonDoc', () => {
  const doc = renderCanonDoc({
    slug: 'game-combat',
    title: '판정 규칙',
    question: '무엇이 무엇에 맞나',
    date: '2026-08-12',
  });

  it('제목과 답하는 질문을 맨 위에 둔다', () => {
    expect(doc.startsWith('# 판정 규칙\n')).toBe(true);
    expect(doc).toContain('> 무엇이 무엇에 맞나');
  });

  it('표준 4요소 머리말을 쓰고 이력·최종 갱신·개정·기각 줄을 넣지 않는다 (docs-references.md §11)', () => {
    expect(doc).toContain('- **최초 작성:** 2026-08-12');
    expect(doc).toContain('- **상태:** CONFIRMED');
    expect(doc).not.toContain('**이력:**');
    expect(doc).not.toContain('**최종 갱신:**');
    expect(doc).not.toContain('**개정:**');
    expect(doc).not.toContain('**기각:**');
  });

  it('정본을 고쳐 쓰라는 안내를 자연스러운 한국어로 본문에 심는다', () => {
    // 이 한 줄이 "새로 만들지 말고 고친다"를 쓰는 시점에 상기시킨다.
    expect(doc).toMatch(/새로 만들지 않고 이 문서를 고친다/);
    expect(doc).toContain('세션 문서에 남긴다');
    expect(doc).not.toContain('문서가 든다');
  });

  it('결정 기록으로 나가는 링크를 넣지 않는다', () => {
    // 정본 → 세션·폐지된 decisions/ 링크는 `spec/docs-references.md` §2가 금지한 방향이다. 템플릿이 그걸 심으면 안 된다.
    expect(doc).not.toMatch(/\]\(.*(sessions|decisions)\//);
  });
});

describe('insertCanonRow', () => {
  /** 실물 README 모양 — 「분류 접두사」 표가 「목록」보다 **앞에** 온다. */
  function twoTableReadme(rows: string[] = []): string {
    return [
      '# 개발 정본 (spec)',
      '',
      '## 분류 접두사 — 닫힌 집합',
      '',
      '| 접두사 | 범위 |',
      '|---|---|',
      '| `code-` | 코드 작성 규약 |',
      '| `game-` | 게임 규칙 |',
      '',
      '## 목록',
      '',
      '| 문서 | 답하는 질문 |',
      '|---|---|',
      ...rows,
      '',
    ].join('\n');
  }

  const README = twoTableReadme([
    '| [`code-conventions.md`](code-conventions.md) | 코드를 어떻게 쓰나 |',
  ]);

  it('목록이 비어 있어도 앞 표가 아니라 목록 표에 넣는다', () => {
    // 코드리뷰 4차가 잡은 결함이다. 파일에서 처음 나오는 구분선을 기준으로 삼으면 행이
    // 「분류 접두사」 표에 들어가 접두사 정의를 망가뜨리면서 정작 등재는 안 됐다.
    const out = insertCanonRow(twoTableReadme(), 'ui-flow', '화면이 어떻게 이어지나');
    const lines = out.split('\n');
    const rowIdx = lines.findIndex((l) => l.includes('ui-flow.md'));
    const listIdx = lines.findIndex((l) => l.trim() === '## 목록');

    expect(rowIdx).toBeGreaterThan(listIdx);
    // 접두사 표는 두 행 그대로다.
    expect(lines.filter((l) => l.startsWith('| `'))).toHaveLength(2);
  });

  it('앞 표에 있는 슬러그와 이름이 겹쳐도 목록 기준으로만 멱등 판정한다', () => {
    const out = insertCanonRow(twoTableReadme(), 'code-x', '질문');
    expect(out).toContain('[`code-x.md`](code-x.md)');
  });

  it('정렬 지정자가 있는 구분선도 인식한다', () => {
    const readme = ['# 정본', '', '## 목록', '', '| 문서 | 질문 |', '|:---|---:|', ''].join('\n');
    expect(insertCanonRow(readme, 'code-x', '질문')).toContain('[`code-x.md`](code-x.md)');
  });

  it('목록 표가 끝나면 스캔을 멈춘다 — 뒤따르는 표를 먹지 않는다', () => {
    const readme = [
      '# 정본',
      '',
      '## 목록',
      '',
      '| 문서 | 답하는 질문 |',
      '|---|---|',
      '| [`code-a.md`](code-a.md) | A |',
      '',
      '## 부록',
      '',
      '| 문서 | 비고 |',
      '|---|---|',
      '| [`code-z.md`](code-z.md) | 목록 밖 |',
      '',
    ].join('\n');
    const out = insertCanonRow(readme, 'code-b', 'B').split('\n');

    // 부록의 code-z를 "이미 있는 뒷 행"으로 오인하면 code-b가 부록 쪽으로 밀려간다.
    expect(out.findIndex((l) => l.includes('code-b.md'))).toBeLessThan(
      out.findIndex((l) => l.trim() === '## 부록'),
    );
  });

  it('「목록」 절이 없으면 예외', () => {
    const readme = ['# 정본', '', '## 다른 절', '', '| a | b |', '|---|---|', ''].join('\n');
    expect(() => insertCanonRow(readme, 'code-x', '질문')).toThrow(/목록/);
  });

  it('목록 표에 행을 넣는다', () => {
    const out = insertCanonRow(README, 'game-combat', '무엇이 무엇에 맞나');
    expect(out).toContain('| [`game-combat.md`](game-combat.md) | 무엇이 무엇에 맞나 |');
  });

  it('슬러그 사전순으로 정렬해 넣는다', () => {
    const out = insertCanonRow(README, 'code-architecture', '폴더 구조가 어떻게 되나');
    const rows = out.split('\n').filter((l) => l.startsWith('| ['));
    expect(rows[0]).toContain('code-architecture.md');
    expect(rows[1]).toContain('code-conventions.md');
  });

  it('멱등하다 — 이미 있는 슬러그면 원본을 그대로 돌려준다', () => {
    const once = insertCanonRow(README, 'game-combat', '무엇이 무엇에 맞나');
    expect(insertCanonRow(once, 'game-combat', '다른 설명')).toBe(once);
  });

  it('표가 아예 없으면 예외 — 조용히 통과하면 등재 안 된 정본이 생긴다', () => {
    expect(() => insertCanonRow('# 목록 없음\n', 'game-combat', '질문')).toThrow(/목록/);
  });
});

/**
 * 여기부터는 픽스처가 아니라 **디스크의 실제 정본 폴더**를 잰다.
 *
 * `insertCanonRow`가 옳게 도는 것과 인덱스가 실제로 맞는 것은 다른 문제다. `wf canon`을 거치지
 * 않고 `git mv`로 문서를 밀어 넣으면 등재가 통째로 빠지는데, 그때 폴더에는 있고 인덱스에는 없는
 * 정본이 생겨 폴더를 훑어 무엇이 있는지 보려던 목적이 깨진다.
 */
const CANON_DIRS = ['docs/development/spec', 'docs/design/spec'] as const;
const HEADER_CANON_DIRS = [...CANON_DIRS, 'docs/planning'] as const;

/** 「목록」 표에 등재된 파일명 집합. 행 꼴은 `| [`slug.md`](slug.md) | 질문 |`이다. */
function listedDocs(readme: string): string[] {
  return readme
    .split('\n')
    .filter((l) => l.startsWith('| [`'))
    .map((l) => l.slice('| [`'.length).split('`')[0]);
}

/**
 * 정본 본문에서 금지하는 「변경 이력」 절 제목 패턴(`docs-references.md` §11).
 * JavaScript 정규식의 `\b`는 ASCII 단어 문자(`[A-Za-z0-9_]`)에만 동작해 한글 뒤에 붙이면
 * `## 변경 이력\n`과 매칭되지 않고 거짓 초록이 나므로, 공백 또는 줄 끝(`(?:\s|$)`)으로 경계를 잡는다.
 */
const HISTORY_SECTION_HEADING = /^#{2,6}\s+변경 이력(?:\s|$)/m;

/**
 * 정본 머리말의 표준 4요소와 이력·개정·기각 배제 규칙(`docs-references.md` §11) 위반 목록을 반환한다.
 * 줄 단위로 인용 기호와 앞뒤 공백을 정규화해 검사하므로, `>` 뒤 공백 개수 차이로 구형 메타
 * 인용구(`>  **상태:**`)가 질문으로 통과하거나 공백만 남은 인용구·세 자리 일자 오타가 새는 회귀를 막는다.
 */
function findCanonHeadViolations(head: string): string[] {
  const violations: string[] = [];
  const lines = head.split(/\r?\n/);

  if (!lines.some((line) => /^#[ \t]+\S/.test(line))) {
    violations.push('제목(# ...) 누락');
  }

  // 표준 질문 인용구는 줄 시작 단일 `>`(`^>[ \t]+`, 중첩 `> >`·4칸 코드 블록 제외)이고
  // 본문이 비어 있지 않으며 구형 메타 라벨(`**라벨:**`·`**라벨**:`)이 아니어야 한다.
  // 구형 메타 인용구는 CommonMark 인용구(0~3칸 들여쓰기)·중첩 여부와 무관하게 독립 검출한다.
  const isLegacyMetaQuote = (text: string) => /^\*\*[^*]+(?::\*\*|\*\*:)/.test(text);
  const stripQuoteMarkers = (line: string) =>
    line
      .trimStart()
      .replace(/^(?:>[ \t]*)+/, '')
      .trim();

  const hasQuestionQuote = lines.some((line) => {
    if (!/^>[ \t]+/.test(line)) return false;
    if (/^>[ \t]*>/.test(line)) return false;
    const text = line.slice(1).trim();
    return text.length > 0 && !isLegacyMetaQuote(text);
  });
  if (!hasQuestionQuote) {
    violations.push('답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)');
  }
  const hasLegacyMetaQuote = lines.some(
    (line) => /^ {0,3}>/.test(line) && isLegacyMetaQuote(stripQuoteMarkers(line)),
  );
  if (hasLegacyMetaQuote) {
    violations.push('구형 메타 인용구(> **라벨:**) 혼입');
  }

  const createdLines = lines.filter((line) => /^- \*\*최초 작성:\*\*/.test(line));
  if (createdLines.length === 0) {
    violations.push('- **최초 작성:** 줄 누락');
  } else if (createdLines.length > 1) {
    violations.push('- **최초 작성:** 줄 중복');
  } else if (!/^- \*\*최초 작성:\*\*[ \t]+\d{4}-\d{2}-\d{2}(?:$|[ \t])/.test(createdLines[0])) {
    violations.push('- **최초 작성:** 날짜(YYYY-MM-DD) 누락');
  }

  const statusLines = lines.filter((line) => /^- \*\*상태:\*\*/.test(line));
  if (statusLines.length === 0) {
    violations.push('- **상태:** 줄 누락');
  } else if (statusLines.length > 1) {
    violations.push('- **상태:** 줄 중복');
  } else if (!/^- \*\*상태:\*\*[ \t]+\S/.test(statusLines[0])) {
    violations.push('- **상태:** 값 누락');
  }

  for (const forbidden of ['**이력:**', '**최종 갱신:**', '**개정:**', '**기각:**']) {
    if (head.includes(forbidden)) violations.push(`금지 필드 ${forbidden} 포함`);
  }
  return violations;
}

describe('findCanonHeadViolations — 표준 정본 머리말과 구형 인용구 회귀 탐지', () => {
  it('표준 4요소 머리말과 괄호 부연이 붙은 작성일은 위반이 없다', () => {
    const valid = [
      '# 마법 시스템 디자인 — 마법사 (Mage)',
      '',
      '> 마법사의 마법 16종의 분류·등급·슬롯·덱·강화 규칙과 효과 메커니즘 레이어는 어떻게 동작하나',
      '',
      '- **최초 작성:** 2026-05-30 (효과 메커니즘 통합: 2026-06-15)',
      '- **상태:** CONFIRMED',
    ].join('\n');
    expect(findCanonHeadViolations(valid)).toEqual([]);
  });

  it('질문 인용구를 지우고 구형 > **상태:** 한 줄로 되돌린 회귀를 잡는다', () => {
    const regressed = [
      '# 적 시스템 디자인 (Enemy System)',
      '',
      '- **최초 작성:** 2026-06-04',
      '> **상태:** v1 구현 완료',
    ].join('\n');
    const violations = findCanonHeadViolations(regressed);
    expect(violations).toContain('답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)');
    expect(violations).toContain('구형 메타 인용구(> **라벨:**) 혼입');
    expect(violations).toContain('- **상태:** 줄 누락');
  });

  it('인용 기호 뒤 공백이 여러 개인 구형 메타(>  **상태:**)와 공백만 남은 인용구를 잡는다', () => {
    const multiSpaceMeta = [
      '# 적 시스템 디자인 (Enemy System)',
      '',
      '>  **상태:** DRAFT',
      '',
      '- **최초 작성:** 2026-06-04',
      '- **상태:** CONFIRMED',
    ].join('\n');
    const metaViolations = findCanonHeadViolations(multiSpaceMeta);
    expect(metaViolations).toContain('답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)');
    expect(metaViolations).toContain('구형 메타 인용구(> **라벨:**) 혼입');

    const blankQuote = [
      '# 공백 인용구 문서',
      '',
      '>   ',
      '',
      '- **최초 작성:** 2026-06-04',
      '- **상태:** CONFIRMED',
    ].join('\n');
    expect(findCanonHeadViolations(blankQuote)).toContain(
      '답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)',
    );
  });

  it('4칸 공백 코드 블록·빈 중첩 인용구(> >)·중첩 구형 메타(> > **상태:**)를 잡는다', () => {
    const indentedCodeBlock = [
      '# 코드 블록 인용 문서',
      '',
      '    > 이것은 인용구가 아니라 코드 블록이다',
      '',
      '- **최초 작성:** 2026-06-04',
      '- **상태:** CONFIRMED',
    ].join('\n');
    expect(findCanonHeadViolations(indentedCodeBlock)).toContain(
      '답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)',
    );

    const emptyNestedQuote = [
      '# 빈 중첩 인용구 문서',
      '',
      '> >',
      '',
      '- **최초 작성:** 2026-06-04',
      '- **상태:** CONFIRMED',
    ].join('\n');
    expect(findCanonHeadViolations(emptyNestedQuote)).toContain(
      '답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)',
    );

    const nestedLegacyMeta = [
      '# 중첩 구형 메타 문서',
      '',
      '> > **상태:** DRAFT',
      '',
      '- **최초 작성:** 2026-06-04',
      '- **상태:** CONFIRMED',
    ].join('\n');
    const nestedViolations = findCanonHeadViolations(nestedLegacyMeta);
    expect(nestedViolations).toContain(
      '답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)',
    );
    expect(nestedViolations).toContain('구형 메타 인용구(> **라벨:**) 혼입');
  });

  it('정상 머리말 아래에 구형 메타 인용구(> **상태:**)가 공존해도 잡는다', () => {
    const mixed = [
      '# 적 시스템 디자인 (Enemy System)',
      '',
      '> 적의 분류 축과 12종 로스터는 어떻게 동작하나',
      '',
      '- **최초 작성:** 2026-06-04',
      '- **상태:** CONFIRMED',
      '> **상태:** DRAFT',
    ].join('\n');
    expect(findCanonHeadViolations(mixed)).toContain('구형 메타 인용구(> **라벨:**) 혼입');
  });

  it('최초 작성 날짜 누락·세 자리 일자 오타·빈 상태 값과 중복 줄을 잡는다', () => {
    const emptyValues = [
      '# 빈 값 문서',
      '',
      '> 무엇을 설명하나',
      '',
      '- **최초 작성:**   ',
      '- **상태:** ',
    ].join('\n');
    const violations = findCanonHeadViolations(emptyValues);
    expect(violations).toContain('- **최초 작성:** 날짜(YYYY-MM-DD) 누락');
    expect(violations).toContain('- **상태:** 값 누락');

    const malformedDate = [
      '# 잘못된 날짜 문서',
      '',
      '> 무엇을 설명하나',
      '',
      '- **최초 작성:** 2026-12-140',
      '- **상태:** CONFIRMED',
    ].join('\n');
    expect(findCanonHeadViolations(malformedDate)).toContain(
      '- **최초 작성:** 날짜(YYYY-MM-DD) 누락',
    );

    const duplicated = [
      '# 중복 상태 문서',
      '',
      '> 무엇을 설명하나',
      '',
      '- **최초 작성:** 2026-06-04',
      '- **상태:** CONFIRMED',
      '- **상태:** DRAFT',
    ].join('\n');
    expect(findCanonHeadViolations(duplicated)).toContain('- **상태:** 줄 중복');
  });

  it('구형 > **최초 작성:** 인용구와 금지 필드(이력·최종 갱신·개정·기각)를 잡는다', () => {
    const legacy = [
      '# 구형 문서',
      '',
      '> **최초 작성:** 2026-06-04',
      '> **개정:** 2026-12-10',
      '> **상태:** DRAFT',
      '- **이력:** 2026-06-04 초안',
      '- **최종 갱신:** 2026-12-10',
      '- **기각:** 옛 대안',
    ].join('\n');
    const violations = findCanonHeadViolations(legacy);
    expect(violations).toContain('답하는 질문 인용구(> ...) 누락 (구형 > **라벨:** 형식 불가)');
    expect(violations).toContain('구형 메타 인용구(> **라벨:**) 혼입');
    expect(violations).toContain('- **최초 작성:** 줄 누락');
    expect(violations).toContain('- **상태:** 줄 누락');
    expect(violations).toContain('금지 필드 **이력:** 포함');
    expect(violations).toContain('금지 필드 **최종 갱신:** 포함');
    expect(violations).toContain('금지 필드 **개정:** 포함');
    expect(violations).toContain('금지 필드 **기각:** 포함');
  });
});

describe('HISTORY_SECTION_HEADING — 변경 이력 절 탐지', () => {
  it('단독 제목 · 개행 · CRLF · 부제 · 하위 헤딩의 변경 이력 절을 모두 잡는다', () => {
    for (const sample of [
      '## 변경 이력',
      '## 변경 이력\n- 2026-08-12',
      '## 변경 이력\r\n- 2026-08-12',
      '## 변경 이력 (v1)\n',
      '### 변경 이력\n',
    ]) {
      expect(sample, sample).toMatch(HISTORY_SECTION_HEADING);
    }
  });

  it('조사 결합 제목과 본문 중 인용은 오탐하지 않는다', () => {
    for (const sample of [
      '## 변경 이력은 두지 않는다\n',
      '### 정본은 현재 명세만 담고 변경 이력을 두지 않는다\n',
      '본문 안에 ## 변경 이력 문구를 언급한다',
    ]) {
      expect(sample, sample).not.toMatch(HISTORY_SECTION_HEADING);
    }
  });
});

describe.each(CANON_DIRS)('%s — 인덱스와 폴더가 일치한다', (dir) => {
  const abs = path.join(ROOT, dir);
  const readme = fs.readFileSync(path.join(abs, 'README.md'), 'utf8');
  const onDisk = fs
    .readdirSync(abs)
    .filter((n) => n.endsWith('.md') && n !== 'README.md')
    .sort();

  it('폴더의 모든 정본이 「목록」에 슬러그 사전순으로 등재돼 있다', () => {
    // 정렬하지 않은 채로 비교한다. `insertCanonRow`가 사전순 삽입을 보장하므로, 손으로 넣어
    // 순서가 어긋난 것도 여기서 잡힌다 — 정렬해서 비교하면 그 어긋남이 통과한다.
    expect(listedDocs(readme)).toEqual(onDisk);
  });
});

describe.each(HEADER_CANON_DIRS)('%s — 정본 머리말과 이력 배제 규칙을 지킨다', (dir) => {
  const abs = path.join(ROOT, dir);
  const onDisk = fs
    .readdirSync(abs)
    .filter((n) => n.endsWith('.md') && n !== 'README.md')
    .sort();

  it('검사 대상 정본 파일이 1개 이상 존재한다', () => {
    // 경로 오타로 빈 배열이 되면 아래 it.each가 0건으로 조용히 통과하는 회귀를 막는다.
    expect(onDisk.length).toBeGreaterThan(0);
  });

  it.each(onDisk)('%s에 정본 머리말이 있고 이력·개정·기각·변경 이력 절이 없다', (name) => {
    // 표준 4요소는 제목 · 답하는 질문(인용구) · `- **최초 작성:**` · `- **상태:**`다(`docs-references.md` §11).
    // 모든 `spec/` · `planning/` 정본은 머리말의 이력·최종 갱신·개정·기각 줄과 본문의
    // `## 변경 이력` 절이 없음을 예외 없이 강제한다(기각 목록은 문서 최하단 `## 기각된 대안` 절에만 둔다).
    const body = fs.readFileSync(path.join(abs, name), 'utf8');
    const head = body.split(/\r?\n---/)[0];
    expect(findCanonHeadViolations(head)).toEqual([]);
    expect(body).not.toMatch(HISTORY_SECTION_HEADING);
  });
});
