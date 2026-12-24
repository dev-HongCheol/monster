/**
 * CLAUDE.md 3층 분할 슬라이스의 가드.
 *
 * **파일명과 검증 대상이 어긋난다.** `wf`가 슬라이스 슬러그로 테스트 파일명을 강제하는데
 * (`workflow.mjs`의 `testFilePath`), 여기서 실제로 검증하는 것은 `CLAUDE.md` 본문이 아니라
 * **워크플로 절차 문서의 배달**이다 — phase↔문서 정합, 배달 로직, 그리고 상시 읽는 문서가 다시
 * 부푸는 것을 막는 의무 독서 예산. 이름을 되돌리려면 `wf start`를 다시 쳐야 하고 그러면 슬라이스 상태가
 * 초기화되므로, 이름은 그대로 두고 여기 적어 둔다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PHASES } from '../../.claude/lib/phases.mjs';
import { findStepDocIssues } from '../../.claude/lib/workflow-steps.mjs';
import {
  cleanupSandboxes,
  DELIVERED_PHASES,
  makeRepo,
  type RepoOptions,
  runWf,
  type SandboxState,
} from './helpers/WfSandbox';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const STEP_DOC_DIR = path.join(ROOT, 'docs', 'development', 'workflow');

// ---------------------------------------------------------------------------
// 4.1 절차 문서 정합 — 순수 함수 (fixture)
// ---------------------------------------------------------------------------

describe('findStepDocIssues — fixture', () => {
  /** 정합한 디스크 상태: 배달 대상 phase 문서 여섯 개 + 인덱스. */
  function cleanFiles(): string[] {
    return ['README.md', ...DELIVERED_PHASES.map((p) => `${p}.md`)];
  }

  const allPhases = [...DELIVERED_PHASES, 'done'];

  it('phase 목록과 디스크가 맞으면 이슈 0건', () => {
    expect(findStepDocIssues(allPhases, cleanFiles())).toEqual([]);
  });

  it('missing: 배달 대상 phase 문서가 없으면 그 이름만 플래그', () => {
    const files = cleanFiles().filter((f) => f !== 'verification.md');
    expect(findStepDocIssues(allPhases, files)).toEqual([
      { type: 'missing', name: 'verification.md' },
    ]);
  });

  it('done 면제: done.md가 없어도 missing이 아니다', () => {
    // phase는 일곱인데 문서는 여섯이다. 면제하지 않으면 pr-done이 매 슬라이스 마지막에
    // 누락 경고를 헛발화한다.
    expect(findStepDocIssues(allPhases, cleanFiles())).toEqual([]);
  });

  it('unexpected: done.md가 있으면 플래그(배달되지 않는 문서는 읽히지 않은 채 낡는다)', () => {
    const files = [...cleanFiles(), 'done.md'];
    expect(findStepDocIssues(allPhases, files)).toEqual([{ type: 'unexpected', name: 'done.md' }]);
  });

  it('unexpected: phase 이름도 README.md도 아닌 .md를 플래그', () => {
    const files = [...cleanFiles(), 'notes.md'];
    expect(findStepDocIssues(allPhases, files)).toEqual([{ type: 'unexpected', name: 'notes.md' }]);
  });

  it('missing: README.md가 없으면 플래그(통독 경로가 그것뿐이다)', () => {
    // 분할이 없앤 것은 계획→머지를 위에서 아래로 한 번에 읽는 경험이고, README가 그걸 되살린다.
    const files = cleanFiles().filter((f) => f !== 'README.md');
    expect(findStepDocIssues(allPhases, files)).toEqual([{ type: 'missing', name: 'README.md' }]);
  });

  it('.md가 아닌 파일은 무시한다', () => {
    const files = [...cleanFiles(), '.gitkeep', 'diagram.png'];
    expect(findStepDocIssues(allPhases, files)).toEqual([]);
  });

  it('대소문자가 다르면 missing과 unexpected를 둘 다 낸다', () => {
    // Windows는 대소문자를 무시하므로 fs.existsSync로 판정하면 이 오타가 이 장비에서만
    // 통과하고 Linux에서 깨진다. 판정은 readdir 결과에 대한 정확한 문자열 비교여야 한다.
    const files = cleanFiles().map((f) => (f === 'verification.md' ? 'Verification.md' : f));
    expect(findStepDocIssues(allPhases, files)).toEqual([
      { type: 'missing', name: 'verification.md' },
      { type: 'unexpected', name: 'Verification.md' },
    ]);
  });
});

// ---------------------------------------------------------------------------
// 4.3 실물 게이트
// ---------------------------------------------------------------------------

describe('절차 문서 실물 게이트', () => {
  it('workflow.mjs의 phase 어휘와 docs/development/workflow/가 정합한다', () => {
    const files = fs.readdirSync(STEP_DOC_DIR);
    expect(findStepDocIssues(PHASES, files)).toEqual([]);
  });

  it('README.md가 존재한다 (통독 경로)', () => {
    expect(fs.readdirSync(STEP_DOC_DIR)).toContain('README.md');
  });
});

// ---------------------------------------------------------------------------
// 4.4 배달 로직 — 샌드박스 E2E
// ---------------------------------------------------------------------------

afterAll(cleanupSandboxes);

/**
 * git 저장소 없는 폴더로 만든다. 이 파일의 테스트는 변경 집합이나 `cso_commit`을 확인하지 않으므로
 * 저장소가 필요 없고, 전부 저장소로 만들면 Windows에서 전체 테스트 시간이 몇 초 는다.
 */
function makeSandbox(opts: RepoOptions): string {
  return makeRepo({ ...opts, git: false });
}

/** 샌드박스의 현재 상태를 읽는다. */
function readState(sandbox: string): SandboxState {
  return JSON.parse(fs.readFileSync(path.join(sandbox, '.claude/workflow-state.json'), 'utf8'));
}

/** 배달 경로 안내 줄 — 경로는 항상 슬래시로 나온다. */
function pathLine(phase: string): string {
  return `▶ ${phase} 절차: docs/development/workflow/${phase}.md`;
}

describe('배달 — 전이 시점', () => {
  describe('approve-plan 성공 배달', () => {
    let box = '';
    let result = { status: -1 as number | null, stdout: '', stderr: '' };

    beforeAll(() => {
      box = makeSandbox({ phase: 'planning' });
      result = runWf(box, ['approve-plan']);
    });

    it('전이에 성공하면 새 phase 문서를 배달한다', () => {
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('BODY-qa-setup');
      expect(readState(box).phase).toBe('qa-setup');
    });

    it('경로와 재출력 안내가 본문보다 먼저 나오고, 상태 줄이 본문 뒤에 한 번 더 나온다', () => {
      // 배달물이 자체 `#` 제목을 가진 마크다운이라, 구분자가 없으면 문서 제목이 CLI가 하는
      // 말처럼 읽힌다. 또 vitest·tsc 출력 뒤에 배달되는 커맨드가 있어 본문이 잘릴 수 있는데,
      // 경로가 먼저 나오면 잘려도 회복된다.
      const at = (needle: string): number => result.stdout.indexOf(needle);
      const statusLine = '✓ approve-plan → phase=qa-setup';
      expect(at(pathLine('qa-setup'))).toBeGreaterThanOrEqual(0);
      expect(at(pathLine('qa-setup'))).toBeLessThan(at('BODY-qa-setup'));
      expect(at('pnpm wf steps qa-setup')).toBeLessThan(at('BODY-qa-setup'));
      // 앞의 것은 커맨드 자신이 찍은 줄(뒤에 확인 내역이 붙는다), 뒤의 것이 배달이 다시 찍는 줄이다.
      expect(result.stdout.split(statusLine).length - 1).toBe(2);
      expect(result.stdout.lastIndexOf(statusLine)).toBeGreaterThan(at('BODY-qa-setup'));
    });

    it('배달 기록을 docs_delivered에 남긴다', () => {
      expect(readState(box).docs_delivered).toEqual(['qa-setup']);
    });
  });

  it('전이가 실패하면 배달하지 않는다', () => {
    const box = makeSandbox({ phase: 'planning', planDoc: false });
    const { status, stdout } = runWf(box, ['approve-plan']);

    expect(status).toBe(1);
    expect(stdout).not.toContain('BODY-');
    expect(readState(box).phase).toBe('planning');
  });

  it('부분 pass는 phase를 바꾸지 않으므로 배달하지 않는다', () => {
    const box = makeSandbox({ phase: 'verification' });
    const { status, stdout } = runWf(box, ['pass', 'cso']);

    expect(status).toBe(0);
    expect(stdout).not.toContain('BODY-');
  });

  it('전체 pass는 user-verification 문서를 배달한다', () => {
    // 정본 게이트는 여기서 검증하지 않는다(아래 별도 describe) — 선언을 채워 배달만 본다.
    const box = makeSandbox({
      phase: 'verification',
      allChecksClean: true,
      canonSkipReason: '바꾼 명세 없음',
    });
    const { status, stdout } = runWf(box, ['pass', 'review']);

    expect(status).toBe(0);
    expect(stdout).toContain('BODY-user-verification');
  });

  it('판단 검사가 다 찬 뒤 게이트에서 죽으면 배달하지 않는다', () => {
    // pass는 판단 검사 두 개를 다 기록한 뒤에도 게이트에서 죽는다. 배달을 그 시점에 붙이면 전이하지도
    // 않은 pass에서 user-verification 절차가 샌다.
    //
    // QA 확정 게이트가 이제 `.claude/lib/qa-doc.mjs`를 직접 호출하므로 `qaProvisional: true`로도
    // 미확정 차단과 함께 정본 선언 미입력 상태의 전이 차단을 확인한다.
    const box = makeSandbox({
      phase: 'verification',
      allChecksClean: true,
      qaProvisional: true,
    });
    const { status, stdout } = runWf(box, ['pass', 'review']);

    expect(status).toBe(1);
    expect(stdout).not.toContain('BODY-');
    expect(readState(box).phase).toBe('verification');
  });

  it('ready-impl이 implementation 문서를 배달한다', () => {
    const box = makeSandbox({ phase: 'qa-setup', testSkipped: true });
    const { status, stdout } = runWf(box, ['ready-impl']);

    expect(status).toBe(0);
    expect(stdout).toContain('BODY-implementation');
  });

  it('rework는 전문을 다시 배달한다 (리워크는 새 회차다)', () => {
    const box = makeSandbox({
      phase: 'user-verification',
      docsDelivered: ['implementation', 'verification', 'user-verification'],
    });
    const { status, stdout } = runWf(box, ['rework']);

    expect(status).toBe(0);
    expect(stdout).toContain('BODY-implementation');
  });

  it('pr-done은 배달하지 않고 경고도 하지 않는다', () => {
    // done은 배달 대상 phase가 아니다. 일반 구현이면 done.md를 찾다 없어서 매 슬라이스
    // 마지막에 누락 경고를 헛발화한다.
    const box = makeSandbox({ phase: 'pr-ready' });
    const { status, stdout, stderr } = runWf(box, ['pr-done']);

    expect(status).toBe(0);
    expect(stdout).not.toContain('BODY-');
    expect(stderr).not.toContain('⚠');
  });
});

describe.sequential('배달 — 반복 배달 차등', () => {
  let invalidateBox = '';

  beforeAll(() => {
    invalidateBox = makeSandbox({ phase: 'verification', docsDelivered: [] });
  });

  it('invalidate가 verification 문서를 재배달한다', () => {
    const { status, stdout } = runWf(invalidateBox, ['invalidate']);

    expect(status).toBe(0);
    expect(stdout).toContain('BODY-verification');
    expect(readState(invalidateBox).docs_delivered).toEqual(['verification']);
  });

  it('같은 phase 두 번째부터는 제목과 재출력 안내만 낸다', () => {
    // invalidate는 한 슬라이스에서 여러 번 돈다. 매번 전문을 쏟으면 사람에게는 벽이고
    // 에이전트에게는 둔감화다. 절차를 다시 돌라는 신호(제목 = 게이트 목록)는 유지한다.
    const { stdout } = runWf(invalidateBox, ['invalidate']);

    expect(stdout).toContain('## 첫 게이트');
    expect(stdout).toContain('## 둘째 게이트');
    expect(stdout).toContain('전문: pnpm wf steps verification');
    expect(stdout).not.toContain('BODY-verification');
  });

  it('phase를 벗어났다가 돌아오면 다시 전문을 낸다', () => {
    const box = makeSandbox({
      phase: 'qa-setup',
      testSkipped: true,
      docsDelivered: ['qa-setup', 'implementation'],
    });
    const { stdout } = runWf(box, ['ready-impl']);

    expect(stdout).toContain('BODY-implementation');
  });

  it('WF_QUIET=1이면 본문을 억제하고 경로 안내는 남긴다', () => {
    const box = makeSandbox({ phase: 'planning' });
    const { status, stdout } = runWf(box, ['approve-plan'], { WF_QUIET: '1' });

    expect(status).toBe(0);
    expect(stdout).toContain(pathLine('qa-setup'));
    expect(stdout).not.toContain('BODY-qa-setup');
  });
});

describe('배달 — 읽기 전용 재출력', () => {
  let box = '';
  let initialState = '';
  const statePath = () => path.join(box, '.claude/workflow-state.json');

  beforeAll(() => {
    box = makeSandbox({ phase: 'verification', docsDelivered: ['verification'] });
    initialState = fs.readFileSync(statePath(), 'utf8');
  });

  beforeEach(() => {
    fs.writeFileSync(statePath(), initialState);
  });

  function setPhase(phase: string, docsDelivered: string[] = []): void {
    const s = JSON.parse(initialState);
    fs.writeFileSync(
      statePath(),
      `${JSON.stringify({ ...s, phase, docs_delivered: docsDelivered }, null, 2)}\n`,
    );
  }

  it('steps는 상태를 바꾸지 않고 전문을 낸다', () => {
    const before = fs.readFileSync(statePath(), 'utf8');

    const { status, stdout } = runWf(box, ['steps']);

    expect(status).toBe(0);
    // 읽기 전용 재출력이므로 차등 배달 규칙을 타지 않는다 — 다시 보려고 친 명령이다.
    expect(stdout).toContain('BODY-verification');
    expect(fs.readFileSync(statePath(), 'utf8')).toBe(before);
  });

  it('steps <phase>는 인자로 받은 phase의 문서를 낸다', () => {
    setPhase('planning');
    const { status, stdout } = runWf(box, ['steps', 'pr-ready']);

    expect(status).toBe(0);
    expect(stdout).toContain('BODY-pr-ready');
  });

  it('status는 경로 한 줄만 내고 본문은 내지 않는다', () => {
    // 압축 이후 "나 어디 있지"를 묻는 정본 커맨드라, 절차 문서의 존재가 여기서 신호로 온다.
    setPhase('implementation');
    const { status, stdout } = runWf(box, ['status']);

    expect(status).toBe(0);
    expect(stdout).toContain(pathLine('implementation'));
    expect(stdout).not.toContain('BODY-implementation');
  });

  it('status는 done phase에서 절차 경로를 말하지 않는다', () => {
    setPhase('done');
    const { status, stdout, stderr } = runWf(box, ['status']);

    expect(status).toBe(0);
    expect(stdout).not.toContain('docs/development/workflow/');
    expect(stderr).not.toContain('⚠');
  });
});

describe('배달 — 누락 처리', () => {
  let defaultBox = '';
  let defaultState = '';
  const defaultStatePath = () => path.join(defaultBox, '.claude/workflow-state.json');

  beforeAll(() => {
    defaultBox = makeSandbox({ phase: 'planning' });
    defaultState = fs.readFileSync(defaultStatePath(), 'utf8');
  });

  beforeEach(() => {
    fs.writeFileSync(defaultStatePath(), defaultState);
  });

  it('파일만 없어도 전이를 막지 않고 경고하며 원인을 구분해 말한다', () => {
    // 막으면 문서 하나 누락으로 워크플로가 멈추는데 빠져나올 경로가 없다.
    const box = makeSandbox({ phase: 'planning', omitDoc: 'qa-setup' });
    const { status, stderr } = runWf(box, ['approve-plan']);

    expect(status).toBe(0);
    expect(readState(box).phase).toBe('qa-setup');
    expect(stderr).toContain('⚠ [배달]');
    expect(stderr).toContain('docs/development/workflow/qa-setup.md');
    expect(stderr).toContain('디렉터리는 있으나 이 파일만 없음');
  });

  it('디렉터리 자체가 없으면 파일만 없는 경우와 구분해 말한다', () => {
    const noDir = makeSandbox({ phase: 'planning', omitDir: true });
    expect(runWf(noDir, ['approve-plan']).stderr).toContain('절차 문서 디렉터리 자체가 없음');
  });

  it('문서를 읽을 수 없어도 전이는 진행하고 원인을 말한다', () => {
    // 이름은 readdir에 있는데 읽기가 실패하는 경우. 예외를 그대로 올리면 배달 쪽 catch가 진단까지
    // 삼켜 아무 말 없이 절차가 안 나간다 — 이 기구가 막으려는 단 하나의 결과다.
    const box = makeSandbox({ phase: 'planning', unreadableDoc: 'qa-setup' });
    const { status, stdout, stderr } = runWf(box, ['approve-plan']);

    expect(status).toBe(0);
    expect(readState(box).phase).toBe('qa-setup');
    expect(stdout).not.toContain('BODY-qa-setup');
    expect(stderr).toContain('⚠ [배달]');
    expect(stderr).toContain('파일은 있으나 읽을 수 없음');
  });

  it('문서를 읽을 수 없어도 steps는 죽지 않는다', () => {
    // steps는 압축 이후의 복구 커맨드라, 여기서 원시 스택으로 죽으면 복구 경로 자체가 사라진다.
    const box = makeSandbox({ phase: 'verification', unreadableDoc: 'verification' });
    const { status, stderr } = runWf(box, ['steps']);

    expect(status).toBe(0);
    expect(stderr).toContain('⚠ [배달]');
    expect(stderr).not.toContain('EISDIR');
  });

  it('steps <phase>는 상태 파일이 없어도 돈다', () => {
    // 절차를 잃어버렸을 때 치는 커맨드다. 상태까지 잃은 상황에서 안 돌면 쓸모가 없다.
    fs.rmSync(defaultStatePath());
    const { status, stdout } = runWf(defaultBox, ['steps', 'verification']);

    expect(status).toBe(0);
    expect(stdout).toContain('BODY-verification');
  });

  it('check-docs가 단독으로 돈다 — 정합하면 0, 누락이면 1', () => {
    expect(runWf(defaultBox, ['check-docs']).status).toBe(0);

    const broken = makeSandbox({ phase: 'planning', omitDoc: 'verification' });
    const r = runWf(broken, ['check-docs']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('verification.md');
  });

  it('check-docs가 README.md 누락도 잡는다 (CLI와 순수 함수가 같은 규칙이어야 한다)', () => {
    // 판정 로직은 .claude/lib/workflow-steps.mjs 한 곳에 있고 CLI와 이 파일이 함께 import한다.
    // 이 단언은 CLI가 그 모듈을 실제로 쓰는지(복사본을 다시 만들지 않았는지)를 실제 프로세스로 본다.
    const box = makeSandbox({ phase: 'planning', omitIndex: true });
    const r = runWf(box, ['check-docs']);

    expect(r.status).toBe(1);
    expect(r.stderr).toContain('README.md');
  });

  it('커맨드 목록에 steps와 check-docs가 있다', () => {
    // 치명적 판정을 런타임 로드 시점에 두지 않는다 — 그 자리는 status·check-meta·도움말까지
    // 모든 경로가 지나므로, 거기서 죽이면 오타 하나로 진단 수단까지 잃고 훅이 상태 파일
    // 편집을 막아 사람이 갇힌다.
    const { status, stdout } = runWf(defaultBox, []);

    expect(status).toBe(0);
    expect(stdout).toContain('steps');
    expect(stdout).toContain('check-docs');
  });
});

// ---------------------------------------------------------------------------
// 4.5 의무 독서 예산 — 쪼개서는 통과할 수 없는 지표
// ---------------------------------------------------------------------------

/**
 * GFM 표 행을 이스케이프된 파이프(`\|`)·백슬래시(`\\`)를 구분해 셀 배열로 나눈다.
 * 닫는 `|`로 끝나지 않거나 `|`로 시작하지 않으면 표 행이 아닌 것으로 보고 `null`을 반환한다.
 */
function splitGfmRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;

  const cells: string[] = [];
  let current = '';
  let i = 1;
  let closed = false;

  while (i < trimmed.length) {
    const ch = trimmed[i];
    if (ch === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i += 2;
      continue;
    }
    if (ch === '\\' && trimmed[i + 1] === '\\') {
      current += '\\';
      i += 2;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
      i += 1;
      if (i === trimmed.length) closed = true;
      continue;
    }
    current += ch;
    i += 1;
  }

  return closed ? cells : null;
}

/**
 * `CLAUDE.md` 지식 베이스 표에서 「항상 읽는다」로 표시된 정본의 경로를 뽑는다.
 *
 * 대상을 목록으로 박지 않고 표에서 읽는다. 새 정본에 그 표시를 붙이는 순간 예산에 자동으로
 * 들어오게 하려는 것이다 — 목록을 손으로 들면 표시만 붙이고 목록을 잊는 경로가 생긴다.
 * GFM §4.10 기준에 맞춰 헤더·구분선 열 개수가 일치하는 표의 연속 본문 행 `정본` 열만 읽는다.
 */
function alwaysReadDocs(claudeMd: string): string[] {
  const lines = claudeMd.split(/\r?\n/);
  const headingIdx = lines.findIndex((line) => line.trim() === '## Knowledge Base');
  if (headingIdx === -1) return [];

  const nextHeadingRel = lines.slice(headingIdx + 1).findIndex((line) => /^##\s+/.test(line));
  const sectionEnd = nextHeadingRel === -1 ? lines.length : headingIdx + 1 + nextHeadingRel;
  const sectionLines = lines.slice(headingIdx + 1, sectionEnd);

  const isDelimiterCell = (cell: string) => /^:?-{1,}:?$/.test(cell);
  let tableStart = -1;
  let canonCol = -1;
  for (let idx = 0; idx < sectionLines.length - 1; idx++) {
    const headerCells = splitGfmRow(sectionLines[idx]);
    const sepCells = splitGfmRow(sectionLines[idx + 1]);
    if (
      headerCells &&
      sepCells &&
      headerCells.length === sepCells.length &&
      sepCells.every(isDelimiterCell)
    ) {
      canonCol = headerCells.indexOf('정본');
      tableStart = idx + 2;
      break;
    }
  }
  if (tableStart === -1 || canonCol === -1) return [];

  const found: string[] = [];
  for (const line of sectionLines.slice(tableStart)) {
    const rowCells = splitGfmRow(line);
    if (!rowCells) break;
    const canonCell = rowCells[canonCol] ?? '';
    if (!canonCell.includes('항상 읽는다')) continue;
    const m = /`(docs\/[^`]+\.md)`/.exec(canonCell);
    if (m) found.push(m[1]);
  }
  return found;
}

/** Antigravity 단일 규칙 파일의 확장 후 UTF-8 바이트 상한(초과 시 하단 규칙이 절단된다). */
const GEMINI_MD_BYTE_LIMIT = 24_000;

/**
 * `GEMINI.md` 안의 `@[label](path)` 인라인 포함을 실제 파일 본문으로 확장한다.
 * Antigravity 규칙 로더가 24,000바이트 한도를 적용하는 대상이 확장 후 텍스트이기 때문이다.
 */
function expandGeminiIncludes(markdown: string, baseDir: string): string {
  return markdown.replace(/@\[[^\]]*\]\(([^)]+)\)/g, (_match, rel: string) => {
    const target = path.resolve(baseDir, rel);
    return fs.readFileSync(target, 'utf8');
  });
}

describe('GEMINI.md 24 KB 상한 (Antigravity 절단 방지)', () => {
  const geminiPath = path.join(ROOT, 'GEMINI.md');

  it('GEMINI.md가 존재하고 CLAUDE.md를 @[...](...)로 포함한다', () => {
    expect(fs.existsSync(geminiPath)).toBe(true);
    const raw = fs.readFileSync(geminiPath, 'utf8');
    expect(raw).toMatch(/@\[[^\]]+\]\(CLAUDE\.md\)/);
  });

  it(`@[...](...) 확장 후 UTF-8 바이트 길이가 ${GEMINI_MD_BYTE_LIMIT.toLocaleString()}바이트 이하다`, () => {
    // Antigravity 규칙 로더가 디스크 원시 바이트 기준으로 24,000바이트를 자르므로 CRLF를
    // 정규화하지 않고 실제 디스크 UTF-8 바이트 그대로 보수적으로 측정한다.
    const raw = fs.readFileSync(geminiPath, 'utf8');
    const expanded = expandGeminiIncludes(raw, ROOT);
    const bytes = Buffer.byteLength(expanded, 'utf8');
    const report =
      bytes <= GEMINI_MD_BYTE_LIMIT
        ? ''
        : [
            `GEMINI.md 확장 크기가 ${bytes}바이트로 Antigravity 상한 ${GEMINI_MD_BYTE_LIMIT}바이트를 ${bytes - GEMINI_MD_BYTE_LIMIT}바이트 넘었다.`,
            '한도를 넘으면 하단 규칙이 오류 없이 잘려 나가므로 CLAUDE.md 또는 GEMINI.md 보정 항목을 줄여야 한다.',
          ].join('\n');
    expect(report).toBe('');
  });
});

/** 「항상 읽는다」로 지정된 문서 전체의 자수 상한. 올리지 않고 덜어내는 것이 이 수의 요점이다. */
const BUDGET_LIMIT = 38_000;

describe('의무 독서 예산 (재성장 차단)', () => {
  // 자수는 UTF-8 문자열 길이로 잰다. PowerShell로 재면 한국어 문서의 자수가 약 1.18배
  // 부풀고 빈 줄이 누락돼 값이 어긋난다.
  const claudeMd = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  const targets = alwaysReadDocs(claudeMd);

  it('「항상 읽는다」 대상을 셋 이상 잡는다', () => {
    // 파서가 조용히 0건이 되면 아래 합계가 CLAUDE.md 하나만 재면서 초록을 유지한다.
    // 표시 문구를 고치는 사람이 이 단언에서 먼저 걸리라고 바닥을 둔다. 현재 셋이고,
    // 정당하게 줄일 때는 이 수도 함께 내린다.
    expect(targets.length).toBeGreaterThanOrEqual(3);
  });

  it('대상 경로가 전부 실재한다', () => {
    const missing = targets.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
    expect(missing).toEqual([]);
  });

  it('필수 참조 규칙 정본(docs-references.md)이 대상에 포함된다', () => {
    expect(targets).toContain('docs/development/spec/docs-references.md');
  });

  it('alwaysReadDocs는 헤더·구분선 열 불일치, 초과 열 이동, 이스케이프 파이프를 GFM 규칙대로 처리한다', () => {
    const refLine = claudeMd
      .split(/\r?\n/)
      .find((line) => line.startsWith('|') && line.includes('docs-references.md'));
    expect(refLine).toBeDefined();
    const targetLine = refLine as string;

    // 1) 헤더(2열)와 구분선(1열) 불일치 → 표가 성립하지 않으므로 0건
    const badDelimiter = claudeMd.replace('|------|------|', '|------|');
    expect(alwaysReadDocs(badDelimiter)).toEqual([]);

    // 2) 초과 3번째 열(렌더링 제외)로 이동 → 정본 열(2열)만 읽으므로 미포함
    const extraColumn = claudeMd.replace(
      targetLine,
      '| 문서끼리 어떻게 참조하나 | 설명 | `docs/development/spec/docs-references.md` — **문서 작성 전 항상 읽는다** |',
    );
    expect(alwaysReadDocs(extraColumn)).not.toContain('docs/development/spec/docs-references.md');

    // 3) 정본 열 내부의 이스케이프 파이프(\|)는 열을 분리하지 않고 정상 추출됨
    const escapedPipe = claudeMd.replace(
      targetLine,
      '| 문서끼리 어떻게 참조하나 | 층\\|링크 `docs/development/spec/docs-references.md` — **문서 작성 전 항상 읽는다** |',
    );
    expect(alwaysReadDocs(escapedPipe)).toContain('docs/development/spec/docs-references.md');

    // 4) 표 종료 후 독립 파이프 행 또는 직전 빈 줄 → 연속 표가 끊겨 미포함
    const blankBefore = claudeMd.replace(targetLine, `\n${targetLine}`);
    expect(alwaysReadDocs(blankBefore)).not.toContain('docs/development/spec/docs-references.md');
    const afterTable = claudeMd
      .replace(targetLine, '')
      .replace('**검색 라우팅', `${targetLine}\n\n**검색 라우팅`);
    expect(alwaysReadDocs(afterTable)).not.toContain('docs/development/spec/docs-references.md');

    // 5) 이스케이프된 백슬래시 뒤 파이프(\\|)는 실제 열 구분자로 작동해 3열로 밀린 경로를 제외함
    const escapedBackslash = claudeMd.replace(
      targetLine,
      '| 문서끼리 어떻게 참조하나 | 설명 \\\\| `docs/development/spec/docs-references.md` — **문서 작성 전 항상 읽는다** |',
    );
    expect(alwaysReadDocs(escapedBackslash)).not.toContain(
      'docs/development/spec/docs-references.md',
    );
  });

  it('CLAUDE.md와 「항상 읽는다」 정본의 자수 합계가 38,000자 이하다', () => {
    // **CLAUDE.md 하나가 아니라 합계를 재는 것이 이 단언의 전부다.** 2026-08-18에 종전의
    // CLAUDE.md 자수 단언이 걸렸고(F81), 참조 규칙 절을 `spec/`으로 내보내 통과시켰다.
    // 그때 CLAUDE.md는 2,280자 줄었지만 새 정본이 8,695자로 태어나면서 실제로 읽어야 하는
    // 총량은 29,326자에서 37,845자가 됐다 — 감시하는 숫자는 내려가고 비용은 29% 올랐다.
    // 합계로 재면 쪼개기가 통과 수단이 되지 못한다.
    //
    // 넘으면 문서를 나누지 말고 덜어낸다. 새 정본을 「항상 읽는다」로 올리려면 같은 분량을
    // 어디선가 빼야 한다. 경위는 `sessions/2026-08-19-docs-guard-cut-plan.md` §4가 든다.
    const sizes: [string, number][] = [
      ['CLAUDE.md', claudeMd.length],
      ...targets.map(
        (rel) => [rel, fs.readFileSync(path.join(ROOT, rel), 'utf8').length] as [string, number],
      ),
    ];
    const total = sizes.reduce((sum, [, chars]) => sum + chars, 0);

    // 숫자를 그냥 비교하지 않고 리포트 문자열을 비교한다. `toBeLessThanOrEqual`은 실패하면
    // 합계와 상한 둘만 보여 주는데, 그것을 본 사람의 첫 행동은 테스트 파일을 열어 주석을 읽는
    // 것이 아니라 문서를 쪼개는 것이다 — 쪼개기는 이 단언이 막으려고 태어난 바로 그 통과
    // 수단이다. 그래서 무엇을 해야 하는지와 어느 문서가 얼마나 큰지를 실패 메시지가 직접 든다.
    // 같은 이유로 `DocLinks.test.ts`의 죽은 링크 단언도 배열 대신 문자열을 비교한다.
    const report =
      total <= BUDGET_LIMIT
        ? ''
        : [
            `「항상 읽는다」 합계가 ${total}자로 상한 ${BUDGET_LIMIT}자를 ${total - BUDGET_LIMIT}자 넘었다.`,
            ...sizes.map(([rel, chars]) => `  ${String(chars).padStart(6)}자  ${rel}`),
            '',
            '문서를 쪼개서는 통과할 수 없다 — 어느 문서든 실제로 덜어내야 한다.',
            '새 정본을 「항상 읽는다」로 올리려면 같은 분량을 어디선가 빼라.',
            '경위는 sessions/2026-08-19-docs-guard-cut-plan.md §4가 든다.',
          ].join('\n');
    expect(report).toBe('');
  });
});

/**
 * phase가 바뀔 때마다 출력되는 절차 문서 여섯 개의 글자 수 합계 상한.
 *
 * 이 문서들은 전이할 때마다 AI가 읽는 양이라, 늘어나면 모든 슬라이스의 비용이 함께 는다. 문장을 더해야
 * 하면 같은 변경에서 줄일 문장을 먼저 찾는다. 그래도 넘으면 그 슬라이스의 계획 문서에 이유를 적고 이
 * 값을 올린다 — 이유를 적지 않고 값만 올리거나 테스트를 끄면 상한이 없는 것과 같다.
 *
 * 세는 법: 줄 끝 CRLF를 LF로 바꾼 뒤 `String.prototype.length`(UTF-16 단위)로 센다. CRLF를 그대로 세면
 * 체크아웃 설정이 다른 장비에서 줄 수만큼 값이 달라져 「상한을 넘었다」고 나온다.
 */
const STEP_DOC_LIMIT = 13_575;

describe('절차 문서 글자 수 상한', () => {
  it(`배달되는 절차 문서 여섯 개의 합계가 ${STEP_DOC_LIMIT}자 이하다`, () => {
    const sizes = DELIVERED_PHASES.map((phase): [string, number] => [
      `${phase}.md`,
      fs.readFileSync(path.join(STEP_DOC_DIR, `${phase}.md`), 'utf8').replace(/\r\n/g, '\n').length,
    ]);
    const total = sizes.reduce((sum, [, chars]) => sum + chars, 0);
    // 의무 독서 예산과 같은 이유로 숫자 대신 리포트 문자열을 비교한다 — 실패 메시지가 어느 문서가
    // 얼마나 큰지와 무엇을 해야 하는지를 직접 든다.
    const report =
      total <= STEP_DOC_LIMIT
        ? ''
        : [
            `절차 문서 합계가 ${total}자로 상한 ${STEP_DOC_LIMIT}자를 ${total - STEP_DOC_LIMIT}자 넘었다.`,
            ...sizes.map(([name, chars]) => `  ${String(chars).padStart(6)}자  ${name}`),
            '',
            '같은 변경에서 줄일 문장을 먼저 찾는다. 그래도 넘으면 계획 문서에 이유를 적고 상한을 올린다.',
          ].join('\n');
    expect(report).toBe('');
  });
});
