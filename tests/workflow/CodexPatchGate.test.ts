import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { codexPatchDenialReason } from '../../.claude/lib/codex-patch-gate.mjs';

const posixRoot = '/Users/dev/Monster Project';

function patch(...lines: string[]): string {
  return ['*** Begin Patch', ...lines, '*** End Patch'].join('\n');
}

function update(file: string): string[] {
  return [`*** Update File: ${file}`, '@@', '-before', '+after'];
}

function move(source: string, destination: string): string {
  return patch(
    `*** Update File: ${source}`,
    `*** Move to: ${destination}`,
    '@@',
    '-before',
    '+after',
  );
}

function check(command: unknown, phase = 'planning', cwd = posixRoot) {
  return codexPatchDenialReason(command, { root: posixRoot, cwd, phase, pathApi: path.posix });
}

describe('Codex 패치 편집 판정', () => {
  it('문서의 추가, 수정, 삭제를 하나의 패치에서 허용한다', () => {
    const command = patch(
      '*** Add File: docs/new plan.md',
      '+문서 내용',
      ...update('docs/plan.md'),
      '*** Delete File: docs/old plan.md',
    );
    expect(check(command)).toBeNull();
  });

  it.each([
    patch('*** Add File: tools/new.mjs', '+export {};'),
    patch(...update('tools/worker.mjs')),
    patch('*** Delete File: tools/old.mjs'),
  ])('계획 단계에서 구현 파일의 추가, 수정, 삭제를 거절한다', (command) => {
    expect(check(command)).toMatch(/tools\/.*\.mjs/);
    expect(check(command, 'implementation')).toBeNull();
    expect(check(command, 'verification')).toBeNull();
  });

  it('금지 파일이 섞인 패치 전체를 거절한다', () => {
    const command = patch(...update('docs/plan.md'), ...update('tools/worker.mjs'));
    expect(check(command)).toContain('tools/worker.mjs');
  });

  it.each([
    ['tools/worker.mjs', 'docs/worker.md'],
    ['docs/worker.md', 'tools/worker.mjs'],
  ])('이동 원본과 목적지 중 잠긴 경로를 거절한다', (source, destination) => {
    expect(check(move(source, destination))).toContain('tools/worker.mjs');
  });

  it('파일 내용의 머리말을 패치 대상 경로로 읽지 않는다', () => {
    const command = patch(
      '*** Update File: docs/plan.md',
      '@@',
      ' *** Delete File: tools/worker.mjs',
      '-*** Add File: .claude/workflow-state.json',
      '+*** Move to: package.json',
      '*** End of File',
    );
    expect(check(command)).toBeNull();
  });

  it.each([
    'planning',
    'qa-setup',
    'implementation',
    'verification',
    'user-verification',
    'pr-ready',
  ])('%s 단계에서 상태 파일 직접 변경을 거절한다', (phase) => {
    expect(check(patch(...update('.claude/workflow-state.json')), phase)).toContain(
      'workflow-state.json은 직접 수정할 수 없습니다',
    );
    expect(check(move('docs/state.json', '.claude/workflow-state.json'), phase)).toContain(
      'workflow-state.json은 직접 수정할 수 없습니다',
    );
  });

  it('테스트는 QA 준비 단계에서 열고 구현 파일은 잠근다', () => {
    expect(check(patch(...update('tests/workflow/Example.test.ts')), 'qa-setup')).toBeNull();
    expect(check(patch(...update('tools/worker.mjs')), 'qa-setup')).toContain('tools/worker.mjs');
    expect(
      check(patch(...update('tests/workflow/Example.test.ts')), 'user-verification'),
    ).toContain('tests/workflow/Example.test.ts');
  });

  it('macOS 형식 절대 경로와 하위 디렉터리 상대 경로를 저장소 기준으로 검사한다', () => {
    expect(check(patch(...update(`${posixRoot}/tools/worker.mjs`)))).toContain('tools/worker.mjs');
    expect(
      check(patch(...update('../tools/worker.mjs')), 'planning', `${posixRoot}/docs`),
    ).toContain('tools/worker.mjs');
    expect(check(patch(...update('/Users/dev/Monster Project Other/tools/worker.mjs')))).toBeNull();
  });

  it('Windows 형식 경로와 CRLF에서 상태 파일과 구성 파일을 검사한다', () => {
    const options = {
      root: 'C:\\Work\\Monster Project',
      cwd: 'C:\\Work\\Monster Project\\docs',
      phase: 'planning',
      pathApi: path.win32,
    };
    const absolute = patch(...update('c:/work/monster project/.CLAUDE/Workflow-State.json'));
    expect(codexPatchDenialReason(absolute.replace(/\n/g, '\r\n'), options)).toContain(
      'workflow-state.json은 직접 수정할 수 없습니다',
    );
    expect(
      codexPatchDenialReason(patch(...update('..\\.CLAUDE\\Settings.json')), options),
    ).toContain('.CLAUDE/Settings.json');
    expect(codexPatchDenialReason(patch(...update('D:\\Other\\package.json')), options)).toBeNull();
  });

  it.each([
    '..\\.claude\\workflow-state.json.',
    '..\\.claude\\workflow-state.json:stream',
    'C:relative.mjs',
  ])('Windows에서 파일을 다르게 표기한 경로를 거절한다', (target) => {
    const options = {
      root: 'C:\\Work\\Monster Project',
      cwd: 'C:\\Work\\Monster Project\\docs',
      phase: 'implementation',
      pathApi: path.win32,
    };
    expect(codexPatchDenialReason(patch(...update(target)), options)).toMatch(/패치/);
  });

  it('파일 헤더 앞에 환경 ID가 있는 패치도 검사한다', () => {
    expect(check(patch('*** Environment ID: local', ...update('tools/worker.mjs')))).toContain(
      'tools/worker.mjs',
    );
  });

  it.each([
    undefined,
    { command: patch(...update('docs/plan.md')) },
    '',
    patch(),
    '*** Begin Patch\n*** Add File: docs/plan.md\n+본문',
    patch('*** Add File:', '+본문'),
    patch('*** Add File: docs/plan.md', '알 수 없는 줄'),
    patch('*** Delete File: docs/plan.md', '*** Move to: tools/worker.mjs'),
    patch('*** Update File: docs/plan.md', '@@', '*** Move to: tools/worker.mjs'),
    patch('*** Add File: docs/bad\0name.md', '+본문'),
  ])('해석할 수 없는 입력을 거절한다', (command) => {
    expect(check(command)).toMatch(/패치/);
  });
});
