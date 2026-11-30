import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { codexPatchDenialReason } from '../../.claude/lib/codex-patch-gate.mjs';
import { cleanupSandboxes, makeRepo } from './helpers/WfSandbox';

const posixRoot = '/Users/dev/Monster Project';
const identity = (absolute: string) => absolute;

afterAll(cleanupSandboxes);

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
  return codexPatchDenialReason(command, {
    root: posixRoot,
    cwd,
    phase,
    pathApi: path.posix,
    canonicalize: identity,
  });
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
      canonicalize: identity,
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
      canonicalize: identity,
    };
    expect(codexPatchDenialReason(patch(...update(target)), options)).toMatch(/패치/);
  });

  it('Windows 공유 경로는 파일을 조회하기 전에 거절한다', () => {
    const probed: string[] = [];
    const root = 'C:\\Work\\Monster Project';
    const reason = codexPatchDenialReason(patch(...update('//example.invalid/share/notes.md')), {
      root,
      cwd: root,
      phase: 'implementation',
      pathApi: path.win32,
      canonicalize: (absolute) => {
        probed.push(absolute);
        return absolute;
      },
    });
    expect(reason).toMatch(/패치/);
    expect(probed).toEqual([root]);
  });

  it('한 줄 안의 Unicode 줄 구분자가 들어간 파일명을 허용한다', () => {
    expect(check(patch(...update('docs/first\u2028second.md')))).toBeNull();
  });

  it('패치 시작과 끝 머리말의 공백을 허용한다', () => {
    const command = [
      '*** Begin Patch ',
      '*** Add File: docs/new.md',
      '+문서',
      ' *** End Patch',
    ].join('\n');
    expect(check(command)).toBeNull();
  });

  it.each([
    '<<EOF',
    "<<'EOF'",
    '<<"EOF"',
  ])('EOF로 감싼 패치도 같은 규칙으로 판정한다 (%s)', (opening) => {
    const wrap = (command: string) => [opening, command, 'EOF'].join('\n');
    expect(check(wrap(patch('*** Add File: docs/new.md', '+문서')))).toBeNull();
    expect(check(wrap(patch(...update('tools/worker.mjs'))))).toContain('tools/worker.mjs');
  });

  it('Codex가 경로 뒤에서 제거하는 Unicode 공백을 같은 방식으로 처리한다', () => {
    expect(check(patch(...update('tools/worker.mjs\u0085')))).toContain('tools/worker.mjs');
    expect(check(move('docs/plan.md', '.claude/workflow-state.json\u0085'))).toContain(
      'workflow-state.json은 직접 수정할 수 없습니다',
    );
    expect(check(patch(...update('tools/worker.mjs\ufeff')))).toBeNull();
  });

  it('대소문자를 구분하지 않는 볼륨의 실제 저장소 경로를 판정한다', () => {
    const alias = '/users/dev/monster project/tools/worker.mjs';
    const command = patch(...update(alias));
    const reason = codexPatchDenialReason(command, {
      root: posixRoot,
      cwd: posixRoot,
      phase: 'planning',
      pathApi: path.posix,
      canonicalize: (absolute) =>
        absolute === alias ? path.posix.join(posixRoot, 'tools/worker.mjs') : absolute,
    });
    expect(reason).toContain('tools/worker.mjs');
  });

  it('다른 경로가 가리키는 상태 파일과 아직 없는 구현 파일도 판정한다', () => {
    const root = makeRepo({ git: false, phase: 'planning' });
    const alias = path.join(path.dirname(root), 'repo-alias');
    fs.symlinkSync(root, alias, process.platform === 'win32' ? 'junction' : 'dir');

    const phase = 'planning';
    const linkedState = path.join(alias, '.claude', 'workflow-state.json');
    expect(
      codexPatchDenialReason(patch(...update(linkedState)), { root, cwd: root, phase }),
    ).toContain('workflow-state.json은 직접 수정할 수 없습니다');
    const addition = patch(
      `*** Add File: ${path.join(alias, 'new folder', 'file.mjs')}`,
      '+export {};',
    );
    expect(codexPatchDenialReason(addition, { root, cwd: root, phase })).toContain(
      'new folder/file.mjs',
    );
    const docs = patch(`*** Add File: ${path.join(alias, 'new folder', 'plan.md')}`, '+문서');
    expect(codexPatchDenialReason(docs, { root, cwd: root, phase })).toBeNull();
  });

  it('디렉터리 링크로 Claude 훅을 직접 실행해도 편집을 판정한다', () => {
    const root = makeRepo({ git: false, phase: 'planning' });
    const alias = path.join(path.dirname(root), 'repo-alias');
    fs.symlinkSync(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const script = '.claude/gate-scripts.mjs';
    fs.copyFileSync('.claude/hooks/gate-scripts.mjs', path.join(root, script));

    const result = spawnSync(process.execPath, [path.join(alias, script)], {
      cwd: root,
      env: { ...process.env, CLAUDE_PROJECT_DIR: root },
      input: JSON.stringify({ tool_input: { file_path: 'tools/example.mjs' } }),
      encoding: 'utf8',
    });

    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout).hookSpecificOutput).toMatchObject({
      permissionDecision: 'deny',
    });
  });

  it('하드 링크로 연결된 일반 파일의 편집 대상을 확정할 수 없으면 거절한다', () => {
    const root = makeRepo({ git: false, phase: 'implementation' });
    fs.writeFileSync(path.join(root, 'notes.md'), 'before');
    fs.linkSync(path.join(root, 'notes.md'), path.join(root, 'notes-copy.md'));

    const reason = codexPatchDenialReason(patch(...update('notes-copy.md')), {
      root,
      cwd: root,
      phase: 'implementation',
    });
    expect(reason).toMatch(/패치/);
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
    patch('*** Update File: docs/plan.md', '*** Move to: docs/new.md'),
    patch(...update('docs/plan.md'), '@@'),
    patch('*** Update File: docs/plan.md', '*** End of File'),
    patch(...update('docs/plan.md'), '*** End of File', '+본문'),
    patch('*** Add File: docs/bad\0name.md', '+본문'),
  ])('해석할 수 없는 입력을 거절한다', (command) => {
    expect(check(command)).toMatch(/패치/);
  });
});
