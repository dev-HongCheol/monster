import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { codexPatchDenialReason } from '../../.claude/lib/codex-patch-gate.mjs';
import { cleanupSandboxes, makeRepo, runLinkedGateHook } from './helpers/WfSandbox';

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

  it.each([
    'drafts/../review/notes.md',
    `${posixRoot}/drafts/../review/notes.md`,
  ])('POSIX에서 ..가 제거된 이름이 가리키는 문서에 단계 규칙을 적용한다 (%s)', (target) => {
    const reason = codexPatchDenialReason(patch(...update(target)), {
      root: posixRoot,
      cwd: posixRoot,
      phase: 'planning',
      pathApi: path.posix,
      canonicalize: (absolute) =>
        absolute === `${posixRoot}/review/notes.md` ? `${posixRoot}/.husky/notes.md` : absolute,
    });
    expect(reason).toContain('.husky/notes.md');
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

  it.each(['\t', '\r'])('URI에서 사라질 수 있는 문자가 파일명에 있으면 거절한다', (character) => {
    const name = `docs/meeting${character}notes.md`;
    expect(check(patch(...update(name)))).toMatch(/패치/);
    expect(check(move('docs/draft.md', name))).toMatch(/패치/);
    expect(check(patch(...update('docs/meeting notes.md')))).toBeNull();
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

  it.each([
    'relative',
    'absolute',
  ])('%s 경로의 ..를 정리한 뒤 남은 디렉터리 링크를 판정한다', (form) => {
    const root = makeRepo({ git: false, phase: 'planning' });
    const cwd = path.join(root, 'docs');
    const shelf = path.join(cwd, 'shelf');
    const box = path.join(shelf, 'box');
    const locked = path.join(root, '.husky');
    const linkType = process.platform === 'win32' ? 'junction' : 'dir';
    fs.mkdirSync(box, { recursive: true });
    fs.mkdirSync(locked);
    fs.mkdirSync(path.join(shelf, 'review'));
    fs.symlinkSync(box, path.join(cwd, 'drafts'), linkType);
    fs.symlinkSync(locked, path.join(cwd, 'review'), linkType);
    fs.writeFileSync(path.join(locked, 'notes.md'), 'review notes');
    fs.writeFileSync(path.join(shelf, 'review', 'notes.md'), 'draft notes');

    const prefix = form === 'absolute' ? cwd + path.sep : '';
    const options = { root, cwd, phase: 'planning' };
    const reason = (target: string) =>
      codexPatchDenialReason(patch(...update(prefix + target)), options);
    expect(reason('drafts/../review/notes.md')).toContain('.husky/notes.md');
    expect(reason('drafts/../shelf/review/notes.md')).toBeNull();
    const rename = move('shelf/review/notes.md', `${prefix}drafts/../review/notes.md`);
    expect(codexPatchDenialReason(rename, options)).toContain('.husky/notes.md');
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

  it('환경 머리말을 생략하거나 호출자가 확인한 로컬 ID와 일치하면 파일 규칙을 적용한다', () => {
    const root = makeRepo({ git: false, phase: 'planning' });
    const options = { root, cwd: root, phase: 'planning', localEnvironmentId: 'Desk A' };
    const docs = update('docs/notes.md');
    const header = '\t*** Environment ID:\u0085Desk A\u0085';
    expect(codexPatchDenialReason(patch(...docs), options)).toBeNull();
    expect(codexPatchDenialReason(patch(header, ...docs), options)).toBeNull();
    const code = patch('*** Environment ID:Desk A', ...update('tools/worker.mjs'));
    expect(codexPatchDenialReason(code, options)).toContain('tools/worker.mjs');
  });

  it.each([
    [undefined, 'local'],
    ['Desk A', 'desk a'],
    ['Desk A', 'Desk  A'],
    ['Desk A', '\ufeffDesk A'],
  ])('로컬 환경 %s와 헤더 %s가 일치하지 않으면 파일 조회 전에 거절한다', (localEnvironmentId, id) => {
    const canonicalize = vi.fn(identity);
    const command = patch(`*** Environment ID: ${id}`, ...update('docs/notes.md'));
    const options = {
      root: posixRoot,
      cwd: posixRoot,
      phase: 'planning',
      pathApi: path.posix,
      localEnvironmentId,
      canonicalize,
    };
    expect(codexPatchDenialReason(command, options)).toMatch(/환경/);
    expect(canonicalize).not.toHaveBeenCalled();
  });

  it.each([
    ['*** Environment ID:\u0085'],
    ['*** Environment ID: local', '*** Environment ID: local'],
    ['*** Delete File: docs/old.md', '*** Environment ID: local'],
  ])('빈 환경 ID와 중복되거나 뒤늦게 나온 머리말은 잘못된 패치로 거절한다', (...headers) => {
    const options = {
      root: posixRoot,
      cwd: posixRoot,
      phase: 'planning',
      pathApi: path.posix,
      canonicalize: identity,
      localEnvironmentId: 'local',
    };
    const command = patch(...headers, ...update('docs/notes.md'));
    expect(codexPatchDenialReason(command, options)).toMatch(/대상 경로/);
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

describe('디렉터리 링크를 통한 Claude 편집 훅 호출', () => {
  it.each([
    'Write',
    'Edit',
    'MultiEdit',
  ] as const)('%s의 허용 출력과 거절 JSON을 유지한다', (tool) => {
    const root = makeRepo({ git: false, phase: 'planning' });
    expect(runLinkedGateHook(root, 'direct', tool, 'docs/notes.md')).toBe('');
    const output = runLinkedGateHook(root, 'direct', tool, 'tools/worker.mjs');
    expect(JSON.parse(output)).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: expect.stringContaining('tools/worker.mjs'),
      },
    });
  });

  it('링크를 통해 가져오면 훅 입력을 소비하지 않고 판정 함수를 내보낸다', () => {
    const root = makeRepo({ git: false, phase: 'planning' });
    const output = runLinkedGateHook(root, 'import', 'Edit', 'tools/worker.mjs');
    expect(output).toBe('function Edit');
  });
});
