/**
 * 정본 선언 게이트(`canon` · `canon-done` · `canon-skip` · `invalidate`) 샌드박스 E2E.
 *
 * `ClaudeMdSplit.test.ts`에서 `#10 정본 선언 게이트` 절을 분리해 병렬 실행한다.
 * 테스트는 독립 3개와 테스트별 상태·폴더 복원을 갖춘 공유 샌드박스 3개로 구성한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  cleanupSandboxes,
  makeRepo,
  type RepoOptions,
  runWf,
  type SandboxState,
} from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

afterAll(cleanupSandboxes);

function makeSandbox(opts: RepoOptions): string {
  return makeRepo({ ...opts, git: false });
}

function statePath(sandbox: string): string {
  return path.join(sandbox, '.claude/workflow-state.json');
}

function readState(sandbox: string): SandboxState {
  return JSON.parse(fs.readFileSync(statePath(sandbox), 'utf8'));
}

function clearSpecDirs(box: string): void {
  for (const rel of ['docs/development/spec', 'docs/design/spec']) {
    fs.rmSync(path.join(box, rel), { recursive: true, force: true });
  }
}

function sharedSandbox(opts: RepoOptions, cleanSpecs = false): () => string {
  let box = '';
  let initialState = '';
  beforeAll(() => {
    box = makeSandbox(opts);
    initialState = fs.readFileSync(statePath(box), 'utf8');
  });
  beforeEach(() => {
    fs.writeFileSync(statePath(box), initialState);
    if (cleanSpecs) clearSpecDirs(box);
  });
  return () => box;
}

/**
 * canon 테스트용 인덱스 — **실물과 같이 「분류 접두사」 표가 「목록」보다 앞에 온다.**
 * 표가 하나뿐인 픽스처를 쓰면 "파일의 첫 구분선에 넣는" 버그가 초록불로 지나간다.
 */
const SPEC_README = `# 정본

## 분류 접두사 — 닫힌 집합

| 접두사 | 범위 |
|---|---|
| \`code-\` | 코드 작성 규약 |

## 목록

| 문서 | 답하는 질문 |
|---|---|
`;

describe('정본 선언 게이트 — 전이·초기화 (독립)', () => {
  it('선언이 없으면 판단 검사가 다 차도 전이를 막고 pass 플래그를 보존한다 — 선언 뒤 곧장 전이', () => {
    const box = makeSandbox({ phase: 'verification', allChecksClean: true });
    const blocked = runWf(box, ['pass', 'review']);

    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain('정본 갱신 여부가 선언되지 않았습니다');
    expect(readState(box).phase).toBe('verification');
    expect(readState(box).verification.code_review_clean).toBe(true);

    expect(runWf(box, ['canon-skip', '코드 동작만 바뀌어 JSDoc이 정본이다']).status).toBe(0);
    expect(runWf(box, ['pass', 'review']).status).toBe(0);
    expect(readState(box).phase).toBe('user-verification');
  });

  it('canon-done이 기록하면 전이가 열린다', () => {
    const box = makeSandbox({ phase: 'verification', allChecksClean: true });
    fs.mkdirSync(path.join(box, 'docs/development/spec'), { recursive: true });
    fs.writeFileSync(path.join(box, 'docs/development/spec/code-foo.md'), '# foo');

    expect(runWf(box, ['canon-done', 'docs/development/spec/code-foo.md']).status).toBe(0);
    // 경로는 항상 슬래시로 저장된다 — Windows 구분자가 들어가면 머신마다 갈린다.
    expect(readState(box).canon_updated).toEqual(['docs/development/spec/code-foo.md']);
    expect(runWf(box, ['pass', 'review']).status).toBe(0);
  });

  it('invalidate가 정본 선언을 함께 지운다', () => {
    // 코드가 바뀌면 "명세도 바뀌었나"라는 판단이 낡는다.
    const box = makeSandbox({
      phase: 'verification',
      allChecksClean: true,
      canonSkipReason: '바꾼 명세 없음',
    });
    runWf(box, ['invalidate']);

    const s = readState(box);
    expect(s.canon_skip_reason).toBeNull();
    expect(s.canon_updated).toEqual([]);
  });
});

describe('정본 선언 게이트 — verification 실패 (공유)', () => {
  const getBox = sharedSandbox({ phase: 'verification', allChecksClean: true });

  it('canon-done은 실재하는 경로만 받는다', () => {
    const box = getBox();
    const missing = runWf(box, ['canon-done', 'docs/development/spec/없는문서.md']);

    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('그런 파일이 없습니다');
    expect(readState(box).canon_updated).toEqual([]);
  });

  it('canon-skip은 사유가 없으면 거부한다', () => {
    const box = getBox();
    expect(runWf(box, ['canon-skip']).status).toBe(1);
    expect(readState(box).canon_skip_reason).toBeNull();
  });

  it('canon-done은 레포 밖 경로를 거부한다', () => {
    const box = getBox();
    const outside = path.join(box, '..', `outside-${path.basename(box)}.txt`);
    fs.writeFileSync(outside, 'x');
    try {
      const { status, stderr } = runWf(box, ['canon-done', `../${path.basename(outside)}`]);
      expect(status).toBe(1);
      expect(stderr).toContain('레포 밖 경로');

      // Windows 드라이브 간 path.relative는 절대 경로를 돌려주므로 절대 경로도 별도 확인한다.
      expect(runWf(box, ['canon-done', path.join(ROOT, 'package.json')]).status).toBe(1);
      expect(runWf(box, ['canon-done', 'docs']).status).toBe(1);
      expect(readState(box).canon_updated).toEqual([]);
    } finally {
      fs.rmSync(outside, { force: true });
    }
  });
});

describe('정본 선언 게이트 — implementation canon 실패 (공유)', () => {
  const getBox = sharedSandbox({ phase: 'implementation' }, true);

  it('canon은 접두사 집합 밖의 슬러그를 거부한다', () => {
    const { status, stderr } = runWf(getBox(), ['canon', 'misc-foo', '제목', '질문']);

    expect(status).toBe(1);
    expect(stderr).toContain('허용되지 않은 분류 접두사');
  });

  it('canon은 인덱스가 없으면 문서를 만들지 않는다', () => {
    const box = getBox();
    const { status } = runWf(box, ['canon', 'code-foo', '제목', '질문']);

    expect(status).toBe(1);
    expect(fs.existsSync(path.join(box, 'docs/development/spec/code-foo.md'))).toBe(false);
  });

  it('--design은 개발 접두사를, 개발 쪽은 디자인 접두사를 거부한다', () => {
    const box = getBox();
    for (const dir of ['docs/design/spec', 'docs/development/spec']) {
      fs.mkdirSync(path.join(box, dir), { recursive: true });
      fs.writeFileSync(path.join(box, dir, 'README.md'), SPEC_README);
    }
    expect(runWf(box, ['canon', 'code-x', 'T', 'Q', '--design']).status).toBe(1);
    expect(runWf(box, ['canon', 'art-x', 'T', 'Q']).status).toBe(1);
  });

  it('canon은 질문의 줄바꿈을 거부한다 — 인덱스에 가짜 행이 앉는다', () => {
    const box = getBox();
    fs.mkdirSync(path.join(box, 'docs/development/spec'), { recursive: true });
    fs.writeFileSync(path.join(box, 'docs/development/spec/README.md'), SPEC_README);

    const injected = 'Q |\n| [`fake.md`](fake.md) | 가짜 행 |';
    expect(runWf(box, ['canon', 'code-x', '제목', injected]).status).toBe(1);

    const readme = fs.readFileSync(path.join(box, 'docs/development/spec/README.md'), 'utf8');
    expect(readme).not.toContain('fake.md');
  });

  it('canon은 이미 있는 문서를 덮어쓰지 않는다', () => {
    const box = getBox();
    fs.mkdirSync(path.join(box, 'docs/development/spec'), { recursive: true });
    fs.writeFileSync(path.join(box, 'docs/development/spec/README.md'), SPEC_README);
    fs.writeFileSync(path.join(box, 'docs/development/spec/game-combat.md'), '기존 내용');

    const { status, stderr } = runWf(box, ['canon', 'game-combat', '판정', '질문']);
    expect(status).toBe(1);
    expect(stderr).toContain('정본은 새로 만들지 않고 고칩니다');
    expect(fs.readFileSync(path.join(box, 'docs/development/spec/game-combat.md'), 'utf8')).toBe(
      '기존 내용',
    );
  });
});

describe('정본 선언 게이트 — implementation canon 성공 (공유)', () => {
  const getBox = sharedSandbox({ phase: 'implementation' }, true);

  it('canon이 문서를 만들고 인덱스에 등재하고 갱신을 기록한다', () => {
    const box = getBox();
    fs.mkdirSync(path.join(box, 'docs/development/spec'), { recursive: true });
    fs.writeFileSync(path.join(box, 'docs/development/spec/README.md'), SPEC_README);

    expect(runWf(box, ['canon', 'game-combat', '판정 규칙', '무엇이 무엇에 맞나']).status).toBe(0);

    const doc = fs.readFileSync(path.join(box, 'docs/development/spec/game-combat.md'), 'utf8');
    expect(doc).toContain('# 판정 규칙');
    expect(doc).toContain('> 무엇이 무엇에 맞나');
    expect(doc).toContain('- **상태:** CONFIRMED');

    const readme = fs.readFileSync(path.join(box, 'docs/development/spec/README.md'), 'utf8');
    expect(readme).toContain('[`game-combat.md`](game-combat.md)');

    expect(readState(box).canon_updated).toEqual(['docs/development/spec/game-combat.md']);
  });

  it('--design은 디자인 폴더에 쓰고 목록 표에 등재한다', () => {
    const box = getBox();
    fs.mkdirSync(path.join(box, 'docs/design/spec'), { recursive: true });
    fs.writeFileSync(
      path.join(box, 'docs/design/spec/README.md'),
      `${SPEC_README}| [\`ui-zzz.md\`](ui-zzz.md) | 나중 것 |\n`,
    );

    const r = runWf(box, ['canon', 'ui-flow', '화면 흐름', '화면이 어떻게 이어지나', '--design']);
    expect(r.status).toBe(0);
    expect(fs.existsSync(path.join(box, 'docs/design/spec/ui-flow.md'))).toBe(true);
    expect(fs.existsSync(path.join(box, 'docs/development/spec/ui-flow.md'))).toBe(false);

    const readme = fs.readFileSync(path.join(box, 'docs/design/spec/README.md'), 'utf8');
    const lines = readme.split('\n');
    expect(lines.findIndex((l) => l.includes('ui-flow.md'))).toBeGreaterThan(
      lines.findIndex((l) => l.trim() === '## 목록'),
    );
    expect(lines.findIndex((l) => l.includes('ui-flow.md'))).toBeLessThan(
      lines.findIndex((l) => l.includes('ui-zzz.md')),
    );
    expect(readState(box).canon_updated).toEqual(['docs/design/spec/ui-flow.md']);
  });

  it('canon 재실행이 인덱스 행을 두 벌로 만들지 않는다', () => {
    const box = getBox();
    const spec = path.join(box, 'docs/development/spec');
    fs.mkdirSync(spec, { recursive: true });
    fs.writeFileSync(path.join(spec, 'README.md'), SPEC_README);

    expect(runWf(box, ['canon', 'code-x', '제목', '질문']).status).toBe(0);
    fs.rmSync(path.join(spec, 'code-x.md'));
    expect(runWf(box, ['canon', 'code-x', '제목', '질문']).status).toBe(0);

    const rows = fs.readFileSync(path.join(spec, 'README.md'), 'utf8').split('\n');
    expect(rows.filter((l) => l.includes('code-x.md'))).toHaveLength(1);
    expect(fs.existsSync(path.join(spec, 'code-x.md'))).toBe(true);
  });
});
