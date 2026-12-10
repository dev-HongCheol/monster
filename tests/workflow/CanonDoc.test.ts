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

  it('표준 4요소 머리말을 쓰고 이력·최종 갱신 줄을 넣지 않는다 (docs-references.md §11)', () => {
    expect(doc).toContain('- **최초 작성:** 2026-08-12');
    expect(doc).toContain('- **상태:** CONFIRMED');
    expect(doc).not.toContain('**이력:**');
    expect(doc).not.toContain('**최종 갱신:**');
  });

  it('정본을 고쳐 쓰라는 안내를 자연스러운 한국어로 본문에 심는다', () => {
    // 이 한 줄이 "새로 만들지 말고 고친다"를 쓰는 시점에 상기시킨다.
    expect(doc).toMatch(/새로 만들지 않고 이 문서를 고친다/);
    expect(doc).toContain('세션 문서에 남긴다');
    expect(doc).not.toContain('문서가 든다');
  });

  it('결정 기록으로 나가는 링크를 넣지 않는다', () => {
    // 정본 → 세션·ADR 링크는 `spec/docs-references.md` §2가 금지한 방향이다. 템플릿이 그걸 심으면 안 된다.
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

/**
 * 정본 이력 폐지 정책(F116) 적용 전 머리말 이력 줄이 남아 있는 기존 `spec/` 정본 임시 예외 목록.
 * 이 집합에 없는 모든 정본(정리 완료 파일 + 앞으로 새로 만드는 모든 정본)은 머리말 이력·최종 갱신 줄과
 * `## 변경 이력` 절 부재를 즉시 강제하며, 2차 `canon-history-strip`에서 이 집합을 비우고 제거한다.
 */
const LEGACY_HISTORY_CANON = new Set([
  'art-asset-spec.md',
  'art-direction.md',
  'code-conventions.md',
  'code-i18n.md',
  'docs-writing-style.md',
  'game-combat.md',
  'ops-blender-toon.md',
  'ops-build.md',
  'ops-cocos-assets.md',
  'ops-environment.md',
  'ops-gbrain.md',
  'ops-licensing.md',
  'ops-skill-routing.md',
]);

it('LEGACY_HISTORY_CANON에 등록된 파일이 정본 폴더에 모두 실재한다', () => {
  // 개명이나 오타로 예외 이름이 낡아도 `LEGACY_HISTORY_CANON.has(name)` 분기가 조용히
  // 건너뛰어지지 않도록, 실제 정본 목록과 대조해 드리프트를 막는다.
  const allCanonFiles = new Set(
    CANON_DIRS.flatMap((dir) =>
      fs.readdirSync(path.join(ROOT, dir)).filter((n) => n.endsWith('.md') && n !== 'README.md'),
    ),
  );
  for (const name of LEGACY_HISTORY_CANON) {
    expect(allCanonFiles.has(name), name).toBe(true);
  }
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

  it.each(onDisk)('%s에 정본 머리말이 있다', (name) => {
    // 표준 4요소는 제목 · 답하는 질문(인용구) · 최초 작성 · 상태다(`docs-references.md` §11).
    // 임시 예외(`LEGACY_HISTORY_CANON`) 밖의 모든 정본(정리 완료 + 신규 생성)은
    // 머리말의 이력·최종 갱신 줄과 본문의 `## 변경 이력` 절이 없음을 즉시 강제한다.
    const body = fs.readFileSync(path.join(abs, name), 'utf8');
    const head = body.split('\n---')[0];
    expect(head).toMatch(/^# .+/m);
    expect(head).toMatch(/^> .+/m);
    expect(head).toContain('**최초 작성:**');
    expect(head).toContain('**상태:**');
    if (!LEGACY_HISTORY_CANON.has(name)) {
      expect(head).not.toContain('**이력:**');
      expect(head).not.toContain('**최종 갱신:**');
      expect(body).not.toMatch(HISTORY_SECTION_HEADING);
    }
  });
});
