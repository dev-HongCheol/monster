/**
 * 편집 잠금 훅의 Cocos 에셋 `.meta` 상시 차단 회귀 테스트.
 *
 * 정본 `docs/development/spec/ops-cocos-assets.md` §5 규칙을 순수 판정 함수
 * (`editDenialReason`·`editDenialReasonForFile`·`editablePhasesFor`)와
 * 세 편집 경로(Claude Code 훅, Antigravity 훅, Codex 패치 게이트)에서 검증한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  evaluateGateScripts,
  GateDenyError,
  loadPhase,
} from '../../.agents/hooks/gate-scripts-agy.mjs';
import {
  assertSafeWindowsPathChain,
  editablePhasesFor,
  editDenialReason,
  editDenialReasonForFile,
} from '../../.claude/hooks/gate-scripts.mjs';
import { codexPatchDenialReason } from '../../.claude/lib/codex-patch-gate.mjs';
import {
  cleanupSandboxes,
  createRepoLinkAlias,
  DELIVERED_PHASES,
  makeRepo,
  runAgyGateHook,
  runGateHook,
  runLinkedGateHook,
} from './helpers/WfSandbox';

const ALL_PHASES = [...DELIVERED_PHASES, 'done'];
const CANON_DOC_PATH = 'docs/development/spec/ops-cocos-assets.md';
const SANDBOX = { timeout: 30_000 };
const LINK_TYPE = process.platform === 'win32' ? 'junction' : 'dir';

afterAll(cleanupSandboxes);

/** `gate-scripts-agy.mjs` 출력을 파싱한다. 허용(빈 출력)이면 `null`, 차단이면 JSON 객체를 반환한다. */
function parseAgyGate(stdout: string): { decision: string; reason?: string } | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as { decision: string; reason?: string };
}

/** Claude Code 훅 원시 stdout을 파싱한다. 허용(빈 출력)이면 `null`, 차단이면 결정값과 사유를 반환한다. */
function parseClaudeGate(stdout: string): { decision?: string; reason: string | null } | null {
  const trimmed = stdout.trim();
  if (trimmed === '') return null;
  const parsed = JSON.parse(trimmed) as {
    hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string };
  };
  return {
    decision: parsed.hookSpecificOutput?.permissionDecision,
    reason: parsed.hookSpecificOutput?.permissionDecisionReason ?? null,
  };
}

/** Codex `apply_patch` 명령 문자열을 조립한다. */
function patch(...lines: string[]): string {
  return ['*** Begin Patch', ...lines, '*** End Patch'].join('\n');
}

/** Codex 패치의 파일 수정 블록을 만든다. */
function update(file: string): string[] {
  return [`*** Update File: ${file}`, '@@', '-before', '+after'];
}

/** Codex 패치의 파일 이동 블록을 만든다. */
function move(source: string, destination: string): string {
  return patch(
    `*** Update File: ${source}`,
    `*** Move to: ${destination}`,
    '@@',
    '-before',
    '+after',
  );
}

/** `.meta` 차단 메시지의 필수 4요소(대상 경로·이유·대응 행동·정본 경로)를 확인한다. */
function expectMetaDenialMessage(reason: string | null, expectedPath: string): void {
  expect(reason).not.toBeNull();
  const text = reason ?? '';
  expect(text).toContain('⛔ [GATE]');
  expect(text).toContain(expectedPath);
  expect(text).toContain('Cocos 에디터');
  expect(text).toContain('UUID');
  expect(text).toContain('참조가 깨질 수 있습니다');
  expect(text).toContain('만들지 마세요');
  expect(text).toContain('병합 충돌');
  expect(text).toContain('사용자에게 알리세요');
  expect(text).toContain(CANON_DOC_PATH);
}

// ---------------------------------------------------------------------------
// 1~3. 순수 판정 함수 — editDenialReason · editablePhasesFor · 거부 메시지 4요소
// ---------------------------------------------------------------------------

describe('editDenialReason — game/assets/**/*.meta 상시 차단', () => {
  it.each([
    'game/assets/scripts/logic/Foo.ts.meta',
    'game/assets/art/hero.png.meta',
    'game/assets/scenes/main.scene.meta',
    'game/assets/resources/data/enemies.json.meta',
    'game/assets/art.meta',
    'game/assets/art/player.meta',
    'game/assets/.meta',
    'GAME/ASSETS/Scripts/Foo.ts.META',
    'Game/Assets/Art.Meta',
  ])('%s 경로는 getPhase를 부르지 않고 즉시 차단한다', (relPath) => {
    const getPhase = vi.fn(() => 'implementation');
    const reason = editDenialReason(relPath, getPhase);

    expectMetaDenialMessage(reason, relPath);
    expect(getPhase).not.toHaveBeenCalled();
  });

  it.each([
    'game/assets.meta',
    'game/assets-backup/a.png.meta',
    'docs/sample.meta',
    'tests/workflow/fixtures/sample.meta',
    '../other/game/assets/a.png.meta',
    'game/assets/resources/i18n/ko.json',
    'game/assets/resources/sample.meta.json',
  ])('비대상 경로 %s는 .meta 차단에 걸리지 않고 통과한다', (relPath) => {
    const getPhase = vi.fn(() => 'planning');
    expect(editDenialReason(relPath, getPhase)).toBeNull();
    expect(getPhase).not.toHaveBeenCalled();
  });

  it.each([
    'game/assets/scripts/Player.ts',
    'game/assets/scripts/meta.ts',
  ])('game/assets/ 아래 비-.meta 코드 파일 %s는 기존 단계 규칙만 적용한다', (relPath) => {
    expect(editDenialReason(relPath, () => 'implementation')).toBeNull();
    const planningReason = editDenialReason(relPath, () => 'planning');
    expect(planningReason).toContain('현재 phase="planning"');
    expect(planningReason).not.toContain(CANON_DOC_PATH);
  });

  it('editablePhasesFor는 .meta 파일에 대해 기존 계약(null)을 유지한다', () => {
    expect(editablePhasesFor('game/assets/scripts/logic/Foo.ts.meta')).toBeNull();
    expect(editablePhasesFor('game/assets/art.meta')).toBeNull();
  });
});

/** `evaluateGateScripts`에 넘길 최소 `PreToolUse` 페이로드를 조립한다. */
function makeGatePayload(
  repo: string,
  filePath: string,
  opts: {
    toolName?: string;
    pathKey?: 'Path' | 'TargetFile' | 'file_path';
    argsOverride?: Record<string, unknown>;
    workspacePaths?: string[];
  } = {},
): Record<string, unknown> {
  return {
    toolCall: {
      name: opts.toolName ?? 'edit_file',
      args: opts.argsOverride ?? { [opts.pathKey ?? 'Path']: filePath },
    },
    workspacePaths: opts.workspacePaths ?? [repo],
  };
}

// ---------------------------------------------------------------------------
// 4. Claude Code 훅 · Antigravity 훅 검증 (단위 전환 + 대표 프로세스 스모크)
// ---------------------------------------------------------------------------

describe('Claude Code · Antigravity 훅 — .meta 상시 차단', SANDBOX, () => {
  it.each(
    ALL_PHASES,
  )('단위: phase=%s에서 파일·디렉터리 .meta를 loadPhase 호출 없이 차단한다', (phase) => {
    const repo = makeRepo({ phase, git: false });
    const phaseSpy = vi.fn(() => phase);
    for (const relPath of ['game/assets/scripts/logic/Foo.ts.meta', 'game/assets/art.meta']) {
      const decision = evaluateGateScripts(makeGatePayload(repo, relPath), {
        loadPhase: phaseSpy,
      });
      expect(decision?.decision, `${phase} / ${relPath}`).toBe('deny');
      expectMetaDenialMessage(decision?.reason ?? null, relPath);
    }
    expect(phaseSpy).not.toHaveBeenCalled();
  });

  it('대표 2훅 동치 스모크: 파일·디렉터리 .meta를 Claude와 Antigravity 프로세스 모두 동일 사유로 차단한다', () => {
    const smokeCases = [
      { phase: 'implementation', relPath: 'game/assets/scripts/logic/Foo.ts.meta' },
      { phase: 'planning', relPath: 'game/assets/art.meta' },
    ];
    for (const { phase, relPath } of smokeCases) {
      const repo = makeRepo({ phase, git: false });
      const claudeReason = runGateHook(repo, relPath);
      const agy = runAgyGateHook(repo, { filePath: relPath });

      expect(agy.status, `${phase} / ${relPath}`).toBe(0);
      expectMetaDenialMessage(claudeReason, relPath);
      const parsed = parseAgyGate(agy.stdout);
      expect(parsed?.decision, `${phase} / ${relPath}`).toBe('deny');
      expectMetaDenialMessage(parsed?.reason ?? null, relPath);
      expect(parsed?.reason, `${phase} / ${relPath}`).toBe(claudeReason);
    }
  });

  it.each([
    'Write',
    'Edit',
    'MultiEdit',
  ] as const)('Claude Code %s 도구 모두 .meta 편집을 deny 결정과 함께 차단한다', (tool) => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const stdout = runLinkedGateHook(repo, 'direct', tool, 'game/assets/scripts/Foo.ts.meta');
    const parsed = parseClaudeGate(stdout);
    expect(parsed?.decision).toBe('deny');
    expectMetaDenialMessage(parsed?.reason ?? null, 'game/assets/scripts/Foo.ts.meta');
  });

  it.each([
    { toolName: 'write_file' as const, pathKey: 'Path' as const },
    { toolName: 'edit_file' as const, pathKey: 'Path' as const },
    { toolName: 'write_to_file' as const, pathKey: 'TargetFile' as const },
    { toolName: 'replace_file_content' as const, pathKey: 'TargetFile' as const },
    { toolName: 'multi_replace_file_content' as const, pathKey: 'file_path' as const },
  ])('단위: Antigravity $toolName($pathKey) 도구도 .meta 편집을 차단한다', ({
    toolName,
    pathKey,
  }) => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const decision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/Foo.ts.meta', { toolName, pathKey }),
      { loadPhase: () => 'implementation' },
    );

    expect(decision?.decision).toBe('deny');
    expectMetaDenialMessage(decision?.reason ?? null, 'game/assets/scripts/Foo.ts.meta');
  });

  it('대표 스모크: Antigravity write_to_file(TargetFile) 프로세스도 .meta 편집을 차단한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgyGateHook(repo, {
      toolName: 'write_to_file',
      pathKey: 'TargetFile',
      filePath: 'game/assets/scripts/Foo.ts.meta',
    });

    expect(res.status).toBe(0);
    const parsed = parseAgyGate(res.stdout);
    expect(parsed?.decision).toBe('deny');
    expectMetaDenialMessage(parsed?.reason ?? null, 'game/assets/scripts/Foo.ts.meta');
  });

  it('절대 경로·.. 경로·대소문자 변형·플랫폼 구분자를 단위 및 대표 2훅 스모크로 차단한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const cases: Array<{ input: string; expectedRel: string }> = [
      {
        input: path.join(repo, 'game', 'assets', 'scripts', 'Foo.ts.meta'),
        expectedRel: 'game/assets/scripts/Foo.ts.meta',
      },
      {
        input: 'game/assets/scripts/../art.meta',
        expectedRel: 'game/assets/art.meta',
      },
      {
        input: 'GAME/ASSETS/Scripts/Foo.ts.META',
        expectedRel: 'GAME/ASSETS/Scripts/Foo.ts.META',
      },
      {
        input: path.join('game', 'assets', 'scripts', 'Foo.ts.meta'),
        expectedRel: 'game/assets/scripts/Foo.ts.meta',
      },
    ];
    if (process.platform === 'win32') {
      cases.push({
        input: 'game\\assets\\scripts\\Foo.ts.meta',
        expectedRel: 'game/assets/scripts/Foo.ts.meta',
      });
    }

    for (const tc of cases) {
      const commonReason = editDenialReasonForFile(repo, tc.input, () => 'implementation');
      const decision = evaluateGateScripts(makeGatePayload(repo, tc.input));
      expectMetaDenialMessage(commonReason, tc.expectedRel);
      expect(decision?.decision, tc.input).toBe('deny');
      expectMetaDenialMessage(decision?.reason ?? null, tc.expectedRel);
      expect(decision?.reason, tc.input).toBe(commonReason);
    }

    const smokeTarget = 'game/assets/scripts/../art.meta';
    const claudeReason = runGateHook(repo, smokeTarget);
    const agy = runAgyGateHook(repo, { filePath: smokeTarget });
    const parsed = parseAgyGate(agy.stdout);
    expectMetaDenialMessage(claudeReason, 'game/assets/art.meta');
    expect(parsed?.decision).toBe('deny');
    expectMetaDenialMessage(parsed?.reason ?? null, 'game/assets/art.meta');
    expect(parsed?.reason).toBe(claudeReason);
  });

  it('심볼릭 링크·junction 우회(밖→안, 안→안, 안→밖)를 전수 단위 및 대표 2훅 스모크로 차단한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const alias = createRepoLinkAlias(repo);
    const assetsDir = path.join(repo, 'game', 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });

    // 저장소 안 docs/link-to-assets → game/assets 링크
    const docsDir = path.join(repo, 'docs');
    fs.mkdirSync(docsDir, { recursive: true });
    fs.symlinkSync(assetsDir, path.join(docsDir, 'link-to-assets'), LINK_TYPE);

    // 저장소 안 game/assets/link-outside → 저장소 밖 폴더 링크 (안→밖)
    const outsideDir = path.join(path.dirname(repo), 'outside-assets');
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.symlinkSync(outsideDir, path.join(assetsDir, 'link-outside'), LINK_TYPE);

    const cases: Array<{ label: string; target: string; expectedRel: string }> = [
      {
        label: '저장소 밖 alias → game/assets',
        target: path.join(alias, 'game', 'assets', 'scripts', 'New.ts.meta'),
        expectedRel: 'game/assets/scripts/New.ts.meta',
      },
      {
        label: '저장소 안 docs/link-to-assets → game/assets',
        target: 'docs/link-to-assets/New.ts.meta',
        expectedRel: 'game/assets/New.ts.meta',
      },
      {
        label: '저장소 안 game/assets/link-outside → 저장소 밖 (논리 경로 차단)',
        target: 'game/assets/link-outside/a.meta',
        expectedRel: 'game/assets/link-outside/a.meta',
      },
      {
        label: '루트 별칭 + 저장소 안→밖 링크 조합 (조상 실경로 차단)',
        target: path.join(alias, 'game', 'assets', 'link-outside', 'a.meta'),
        expectedRel: 'game/assets/link-outside/a.meta',
      },
      {
        label: '저장소 안 링크 + 저장소 안→밖 링크 다중 조합 (조상 실경로 차단)',
        target: 'docs/link-to-assets/link-outside/a.meta',
        expectedRel: 'game/assets/link-outside/a.meta',
      },
    ];

    for (const tc of cases) {
      const commonReason = editDenialReasonForFile(repo, tc.target, () => 'implementation');
      const decision = evaluateGateScripts(
        makeGatePayload(repo, tc.target, { workspacePaths: [repo] }),
      );
      expectMetaDenialMessage(commonReason, tc.expectedRel);
      expect(decision?.decision, tc.label).toBe('deny');
      expectMetaDenialMessage(decision?.reason ?? null, tc.expectedRel);
      expect(decision?.reason, tc.label).toBe(commonReason);
    }

    // 반대 방향: workspacePaths가 루트 별칭이고 대상이 실경로 아래 안→밖 링크인 조합도 차단한다.
    const reverseTarget = path.join(repo, 'game', 'assets', 'link-outside', 'b.meta');
    const reverseDecision = evaluateGateScripts(
      makeGatePayload(repo, reverseTarget, { workspacePaths: [alias] }),
    );
    expect(reverseDecision?.decision).toBe('deny');
    expectMetaDenialMessage(reverseDecision?.reason ?? null, 'game/assets/link-outside/b.meta');

    // 대표 2훅 동치 스모크: 루트 별칭 + 저장소 안→밖 링크 조합
    const smokeTarget = path.join(alias, 'game', 'assets', 'link-outside', 'a.meta');
    const claudeReason = runGateHook(repo, smokeTarget);
    const agy = runAgyGateHook(repo, {
      filePath: smokeTarget,
      workspacePaths: [repo],
      clearClaudeProjectDir: true,
    });
    const parsed = parseAgyGate(agy.stdout);
    expect(agy.status).toBe(0);
    expectMetaDenialMessage(claudeReason, 'game/assets/link-outside/a.meta');
    expect(parsed?.decision).toBe('deny');
    expectMetaDenialMessage(parsed?.reason ?? null, 'game/assets/link-outside/a.meta');
    expect(parsed?.reason).toBe(claudeReason);
  });

  it('끊어진 심볼릭 링크·junction과 기존 .meta의 하드 링크를 단위 및 대표 2훅 스모크로 fail-closed 차단한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const docsDir = path.join(repo, 'docs');
    const assetsDir = path.join(repo, 'game', 'assets');
    fs.mkdirSync(docsDir, { recursive: true });
    fs.mkdirSync(assetsDir, { recursive: true });

    // 끊어진 디렉터리 링크(대상 폴더 생성 → 링크 생성 → 대상 삭제)
    const deletedDir = path.join(assetsDir, 'deleted-dir');
    fs.mkdirSync(deletedDir);
    fs.symlinkSync(deletedDir, path.join(docsDir, 'dangling-dir'), LINK_TYPE);
    fs.rmSync(deletedDir, { recursive: true, force: true });

    // 기존 .meta 파일을 보호 범위 밖 이름으로 가리키는 하드 링크
    const existingMeta = path.join(assetsDir, 'existing.ts.meta');
    fs.writeFileSync(existingMeta, '{"ver":"1.0.0"}\n');
    fs.linkSync(existingMeta, path.join(docsDir, 'meta-hardlink.md'));

    for (const target of ['docs/dangling-dir/new.ts.meta', 'docs/meta-hardlink.md']) {
      const commonReason = editDenialReasonForFile(repo, target, () => 'implementation');
      const decision = evaluateGateScripts(makeGatePayload(repo, target));
      expect(commonReason, `common deny: ${target}`).toContain('실제 경로를 확정할 수 없어 차단');
      expect(decision?.decision, `eval deny: ${target}`).toBe('deny');
      expect(decision?.reason, `eval reason: ${target}`).toBe(commonReason);
    }

    const smokeTarget = 'docs/meta-hardlink.md';
    const claudeReason = runGateHook(repo, smokeTarget);
    const agy = runAgyGateHook(repo, { filePath: smokeTarget });
    const parsed = parseAgyGate(agy.stdout);
    expect(claudeReason).toContain('실제 경로를 확정할 수 없어 차단');
    expect(agy.status).toBe(0);
    expect(parsed?.decision).toBe('deny');
    expect(parsed?.reason).toBe(claudeReason);
  });

  it('끊어진 파일 심볼릭 링크와 Windows UNC·모호 경로는 파일시스템 조회 없이 또는 즉시 차단한다', () => {
    // 끊어진 파일 심볼릭 링크: lstat은 성공(항목 존재)하지만 realpath가 ENOENT를 던지는 경우
    const posixRoot = '/repo';
    const enoent = Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    const danglingReason = editDenialReasonForFile(
      posixRoot,
      'docs/dangling-file.md',
      () => 'implementation',
      {
        pathApi: path.posix,
        lstat: (() => ({})) as unknown as typeof fs.lstatSync,
        realpath: ((p: fs.PathLike) => {
          if (String(p) === '/repo/docs/dangling-file.md') throw enoent;
          return String(p);
        }) as unknown as typeof fs.realpathSync.native,
        stat: (() => ({ isFile: () => false, nlink: 1 })) as unknown as typeof fs.statSync,
      },
    );
    expect(danglingReason).toContain('실제 경로를 확정할 수 없어 차단');

    // Windows UNC 공유 경로·NTFS ADS·끝 점/공백·드라이브 상대 경로는 파일시스템 조회 전에 거절한다.
    const probed: string[] = [];
    const probe = ((p: fs.PathLike) => {
      probed.push(String(p));
      return String(p);
    }) as unknown as typeof fs.realpathSync.native;
    const winRoot = 'C:\\Work\\Monster';
    const ambiguousTargets = [
      '//example.invalid/share/notes.md',
      '\\\\example.invalid\\share\\notes.md',
      'game\\assets\\a.meta:stream',
      'game\\assets\\a.meta.',
      'game\\assets\\a.meta ',
      'C:relative.meta',
    ];
    for (const target of ambiguousTargets) {
      const reason = editDenialReasonForFile(winRoot, target, () => 'implementation', {
        pathApi: path.win32,
        lstat: probe as unknown as typeof fs.lstatSync,
        realpath: probe,
        stat: probe as unknown as typeof fs.statSync,
      });
      expect(reason, target).toContain('실제 경로를 확정할 수 없어 차단');
    }
    expect(probed).toEqual([]);

    // Windows 호스트에서는 실제 두 훅 프로세스에서도 UNC 경로를 즉시 차단한다.
    if (process.platform === 'win32') {
      const repo = makeRepo({ phase: 'implementation', git: false });
      const unc = '//example.invalid/share/notes.md';
      const claudeReason = runGateHook(repo, unc);
      const agy = runAgyGateHook(repo, { filePath: unc });
      const parsed = parseAgyGate(agy.stdout);
      expect(claudeReason).toContain('실제 경로를 확정할 수 없어 차단');
      expect(parsed?.decision).toBe('deny');
      expect(parsed?.reason).toBe(claudeReason);
    }
  });

  it('조상 디렉터리 조회에서 ENOENT 외 권한 오류가 나면 허용하지 않고 fail-closed로 차단한다', () => {
    const eacces = Object.assign(new Error('EACCES'), { code: 'EACCES' });
    let docsRealpathCalls = 0;
    const reason = editDenialReasonForFile('/repo', 'docs/sub/note.md', () => 'implementation', {
      pathApi: path.posix,
      lstat: (() => ({})) as unknown as typeof fs.lstatSync,
      realpath: ((p: fs.PathLike) => {
        const s = String(p);
        // 1차 최종 실경로 해석은 통과시키고, 조상 루프의 /repo/docs 조회에서만 EACCES를 유발한다.
        if (s === '/repo/docs') {
          docsRealpathCalls += 1;
          throw eacces;
        }
        return s;
      }) as unknown as typeof fs.realpathSync.native,
      stat: (() => ({ isFile: () => false, nlink: 1 })) as unknown as typeof fs.statSync,
    });
    expect(docsRealpathCalls).toBe(1);
    expect(reason).toContain('실제 경로를 확정할 수 없어 차단');
  });

  it('디렉터리 링크 뒤에 ..가 이어지는 경로는 POSIX에서는 순차 해석으로 차단하고 Windows에서는 Win32 규칙에 맞춰 오탐하지 않는다', () => {
    // 1) POSIX 단위 검증: docs/link-to-scripts → /repo/game/assets/scripts 일 때
    //    path.resolve는 docs/art.meta로 풀지만 POSIX 커널 순차 해석은 game/assets/art.meta에 닿는다.
    const posixReason = editDenialReasonForFile(
      '/repo',
      'docs/link-to-scripts/../art.meta',
      () => 'implementation',
      {
        pathApi: path.posix,
        lstat: ((p: fs.PathLike) => {
          if (String(p).endsWith('.meta')) {
            throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
          }
          return {};
        }) as unknown as typeof fs.lstatSync,
        realpath: ((p: fs.PathLike) => {
          if (String(p) === '/repo/docs/link-to-scripts') return '/repo/game/assets/scripts';
          return String(p);
        }) as unknown as typeof fs.realpathSync.native,
        stat: (() => ({ isFile: () => false, nlink: 1 })) as unknown as typeof fs.statSync,
      },
    );
    expectMetaDenialMessage(posixReason, 'game/assets/art.meta');

    // 2) 실제 임시 저장소 단위 검증 + 대표 2훅 스모크
    const repo = makeRepo({ phase: 'implementation', git: false });
    const scriptsDir = path.join(repo, 'game', 'assets', 'scripts');
    const docsDir = path.join(repo, 'docs');
    const normalSub = path.join(docsDir, 'sub');
    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.mkdirSync(normalSub, { recursive: true });
    fs.symlinkSync(scriptsDir, path.join(docsDir, 'link-to-scripts'), LINK_TYPE);

    const viaLinkParent = 'docs/link-to-scripts/../art.meta';
    const claudeReason = runGateHook(repo, viaLinkParent);
    const agy = runAgyGateHook(repo, { filePath: viaLinkParent });

    if (process.platform === 'win32') {
      // Windows Win32 경로 정규화는 junction/..를 입력 경로 부모(docs/art.meta)로 상쇄한다.
      expect(claudeReason).toBeNull();
      expect(agy.status).toBe(0);
      expect(agy.stdout).toBe('');
      // 반면 링크 안쪽의 실제 .meta 대상은 단위로 전수 차단한다.
      const insideLink = 'docs/link-to-scripts/New.ts.meta';
      const insideCommon = editDenialReasonForFile(repo, insideLink, () => 'implementation');
      const insideDecision = evaluateGateScripts(makeGatePayload(repo, insideLink));
      expectMetaDenialMessage(insideCommon, 'game/assets/scripts/New.ts.meta');
      expect(insideDecision?.decision).toBe('deny');
      expectMetaDenialMessage(insideDecision?.reason ?? null, 'game/assets/scripts/New.ts.meta');
    } else {
      // POSIX 커널은 심볼릭 링크를 먼저 해석한 뒤 ..로 올라가 game/assets/art.meta를 연다.
      const parsed = parseAgyGate(agy.stdout);
      expectMetaDenialMessage(claudeReason, 'game/assets/art.meta');
      expect(parsed?.decision).toBe('deny');
      expectMetaDenialMessage(parsed?.reason ?? null, 'game/assets/art.meta');
      expect(parsed?.reason).toBe(claudeReason);
    }

    // 링크 없는 일반 폴더의 .. 경로(docs/sub/../note.md)는 OS 무관하게 허용한다.
    expect(editDenialReasonForFile(repo, 'docs/sub/../note.md', () => 'implementation')).toBeNull();
    expect(evaluateGateScripts(makeGatePayload(repo, 'docs/sub/../note.md'))).toBeNull();
  });

  it('공백/빈 경로·배열 JSON 차단 및 복수 키 최초 차단(정확히 2회 호출)을 검증한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });

    // 1) 빈 경로·누락 경로·배열 JSON 형식 오류 차단
    const emptyDecision = evaluateGateScripts(makeGatePayload(repo, '', { argsOverride: {} }));
    expect(emptyDecision?.decision).toBe('deny');
    expect(emptyDecision?.reason).toContain('파일 경로를 확인할 수 없어 차단');

    const arrayDecision = evaluateGateScripts([]);
    expect(arrayDecision?.decision).toBe('deny');
    expect(arrayDecision?.reason).toContain('입력 형식이 올바르지 않아 차단');

    // 대표 2훅 동치 스모크: 빈 경로
    expect(runGateHook(repo, '')).toContain('파일 경로를 확인할 수 없어 차단');
    const emptyAgy = parseAgyGate(runAgyGateHook(repo, { argsOverride: {} }).stdout);
    expect(emptyAgy?.decision).toBe('deny');
    expect(emptyAgy?.reason).toContain('파일 경로를 확인할 수 없어 차단');

    // 2) 복수 키(Path + TargetFile + file_path)에서 순서대로 검사하다 첫 차단(2번째)에서 즉시 중단한다.
    const checkedPaths: string[] = [];
    const editSpy = vi.fn(
      (root: string, targetPath: string, getPhase: () => string | undefined) => {
        checkedPaths.push(targetPath);
        return editDenialReasonForFile(root, targetPath, getPhase);
      },
    );
    const multiDecision = evaluateGateScripts(
      makeGatePayload(repo, '', {
        toolName: 'replace_file_content',
        argsOverride: {
          Path: 'docs/note.md',
          TargetFile: 'game/assets/scripts/Foo.ts.meta',
          file_path: '.claude/workflow-state.json',
        },
      }),
      { editDenialReasonForFile: editSpy },
    );
    expect(multiDecision?.decision).toBe('deny');
    expectMetaDenialMessage(multiDecision?.reason ?? null, 'game/assets/scripts/Foo.ts.meta');
    expect(editSpy).toHaveBeenCalledTimes(2);
    expect(checkedPaths).toEqual(['docs/note.md', 'game/assets/scripts/Foo.ts.meta']);

    // 3) 공백만으로 된 경로(" ")를 버리지 않고 공통 판정기에 넘긴다.
    const posixSpaceReason = editDenialReasonForFile('/repo', ' ', () => 'implementation', {
      pathApi: path.posix,
      lstat: (() => ({})) as unknown as typeof fs.lstatSync,
      realpath: ((p: fs.PathLike) => {
        if (String(p) === '/repo/ ') return '/repo/game/assets/space.meta';
        return String(p);
      }) as unknown as typeof fs.realpathSync.native,
      stat: (() => ({ isFile: () => true, nlink: 1 })) as unknown as typeof fs.statSync,
    });
    expectMetaDenialMessage(posixSpaceReason, 'game/assets/space.meta');

    if (process.platform === 'win32') {
      const spaceCommon = editDenialReasonForFile(repo, ' ', () => 'implementation');
      const spaceDecision = evaluateGateScripts(makeGatePayload(repo, ' '));
      expect(spaceCommon).toContain('실제 경로를 확정할 수 없어 차단');
      expect(spaceDecision?.decision).toBe('deny');
      expect(spaceDecision?.reason).toBe(spaceCommon);
    }
  });

  it('Windows에서 로컬 링크가 UNC 공유를 가리키면 하위 경로나 realpath 조회 전에 차단한다', () => {
    for (const uncTarget of ['\\\\example.invalid\\share', '\\\\?\\UNC\\example.invalid\\share']) {
      const lstatOrder: string[] = [];
      const realpathCalls: string[] = [];
      const linkPath = 'C:\\Work\\Monster\\docs\\net-link';
      const target = 'C:\\Work\\Monster\\docs\\net-link\\file.md';

      const io = {
        pathApi: path.win32,
        lstat: ((p: fs.PathLike) => {
          const s = String(p);
          lstatOrder.push(s);
          return { isSymbolicLink: () => s === linkPath };
        }) as unknown as typeof fs.lstatSync,
        readlink: ((p: fs.PathLike) => {
          if (String(p) === linkPath) return uncTarget;
          throw new Error(`unexpected readlink: ${String(p)}`);
        }) as unknown as typeof fs.readlinkSync,
        realpath: ((p: fs.PathLike) => {
          const s = String(p);
          realpathCalls.push(s);
          return s;
        }) as unknown as typeof fs.realpathSync.native,
        stat: (() => ({ isFile: () => false, nlink: 1 })) as unknown as typeof fs.statSync,
      };

      // assertSafeWindowsPathChain 단독 검증(Codex canonicalNativePath와 공통)
      expect(() => assertSafeWindowsPathChain(target, io)).toThrow();
      expect(lstatOrder).toEqual([
        'C:\\Work',
        'C:\\Work\\Monster',
        'C:\\Work\\Monster\\docs',
        linkPath,
      ]);
      expect(lstatOrder).not.toContain(target);
      expect(realpathCalls).toEqual([]);

      // editDenialReasonForFile 통합 검증: root는 정상 해석되지만 target의 net-link 하위 조회 전에 차단
      const fileLstat: string[] = [];
      const fileRealpath: string[] = [];
      const reason = editDenialReasonForFile(
        'C:\\Work\\Monster',
        'docs\\net-link\\file.md',
        () => 'implementation',
        {
          ...io,
          lstat: ((p: fs.PathLike) => {
            const s = String(p);
            fileLstat.push(s);
            return { isSymbolicLink: () => s === linkPath };
          }) as unknown as typeof fs.lstatSync,
          realpath: ((p: fs.PathLike) => {
            const s = String(p);
            fileRealpath.push(s);
            return s;
          }) as unknown as typeof fs.realpathSync.native,
        },
      );
      expect(reason).toContain('실제 경로를 확정할 수 없어 차단');
      expect(fileLstat).not.toContain(target);
      expect(fileRealpath).not.toContain(linkPath);
      expect(fileRealpath).not.toContain(target);
    }

    // 중첩 링크(link1 → link2 → Real\Deep\Dir) 뒤에 상대 링크(..\net-link → UNC)가 이어져도
    // 재귀 해석된 최종 기준 디렉터리에서 상대 목적지를 추적해 원격 조회 전에 차단한다.
    const nestedLstat: string[] = [];
    const nestedIo = {
      pathApi: path.win32,
      lstat: ((p: fs.PathLike) => {
        const s = String(p);
        nestedLstat.push(s);
        const links = new Set([
          'C:\\Work\\link1',
          'C:\\Alias\\link2',
          'C:\\Real\\Deep\\Dir\\rel-unc',
          'C:\\Real\\Deep\\net-link',
        ]);
        return { isSymbolicLink: () => links.has(s) };
      }) as unknown as typeof fs.lstatSync,
      readlink: ((p: fs.PathLike) => {
        const map: Record<string, string> = {
          'C:\\Work\\link1': 'C:\\Alias\\link2',
          'C:\\Alias\\link2': 'C:\\Real\\Deep\\Dir',
          'C:\\Real\\Deep\\Dir\\rel-unc': '..\\net-link',
          'C:\\Real\\Deep\\net-link': '\\\\example.invalid\\share',
        };
        const hit = map[String(p)];
        if (hit !== undefined) return hit;
        throw new Error(`unexpected readlink: ${String(p)}`);
      }) as unknown as typeof fs.readlinkSync,
    };
    const nestedTarget = 'C:\\Work\\link1\\rel-unc\\file.md';
    expect(() => assertSafeWindowsPathChain(nestedTarget, nestedIo)).toThrow();
    expect(nestedLstat).toContain('C:\\Real\\Deep\\net-link');
    expect(nestedLstat).not.toContain(nestedTarget);

    // 드라이브 문자 없는 볼륨 루트 상대 링크(\Real\net-link)는 process.cwd() 드라이브가 아니라
    // 링크가 놓인 드라이브(D:) 기준으로 해석해 원격 조회 전에 차단한다.
    const rootRelLstat: string[] = [];
    const rootRelIo = {
      pathApi: path.win32,
      lstat: ((p: fs.PathLike) => {
        const s = String(p);
        rootRelLstat.push(s);
        const links = new Set(['D:\\Work\\docs\\vol-link', 'D:\\Real\\net-link']);
        return { isSymbolicLink: () => links.has(s) };
      }) as unknown as typeof fs.lstatSync,
      readlink: ((p: fs.PathLike) => {
        const map: Record<string, string> = {
          'D:\\Work\\docs\\vol-link': '\\Real\\net-link',
          'D:\\Real\\net-link': '\\\\example.invalid\\share',
        };
        const hit = map[String(p)];
        if (hit !== undefined) return hit;
        throw new Error(`unexpected readlink: ${String(p)}`);
      }) as unknown as typeof fs.readlinkSync,
    };
    const rootRelTarget = 'D:\\Work\\docs\\vol-link\\file.md';
    expect(() => assertSafeWindowsPathChain(rootRelTarget, rootRelIo)).toThrow();
    expect(rootRelLstat).toContain('D:\\Real\\net-link');
    expect(rootRelLstat).not.toContain(rootRelTarget);

    // Windows 호스트에서는 두 훅의 loadPhase가 상태 파일 경로 체인 오류(순환 junction)를
    // existsSync/readFileSync 전에 차단하는지 단위와 실제 프로세스로 확인한다.
    if (process.platform === 'win32') {
      const repo = makeRepo({ phase: 'implementation', git: false });
      const claudeDir = path.join(repo, '.claude');
      fs.rmSync(claudeDir, { recursive: true, force: true });
      const loopA = path.join(path.dirname(repo), 'state-loop-a');
      const loopB = path.join(path.dirname(repo), 'state-loop-b');
      fs.mkdirSync(loopA);
      fs.symlinkSync(loopA, loopB, 'junction');
      fs.rmSync(loopA, { recursive: true, force: true });
      fs.symlinkSync(loopB, loopA, 'junction');
      fs.symlinkSync(loopA, claudeDir, 'junction');

      const unitDecision = evaluateGateScripts(
        makeGatePayload(repo, 'game/assets/scripts/Player.ts'),
      );
      expect(unitDecision?.decision).toBe('deny');
      expect(unitDecision?.reason).toContain(
        'workflow-state.json 경로를 안전하게 확인할 수 없어 차단',
      );

      const claudeReason = runGateHook(repo, 'game/assets/scripts/Player.ts');
      const agy = parseAgyGate(
        runAgyGateHook(repo, { filePath: 'game/assets/scripts/Player.ts' }).stdout,
      );
      expect(claudeReason).toContain('workflow-state.json 경로를 안전하게 확인할 수 없어 차단');
      expect(agy?.decision).toBe('deny');
      expect(agy?.reason).toBe(claudeReason);
    }
  });

  it('GateDenyError 지연 평가 · 후속 I/O 0회 · 통합 전파 · 위장 예외 분리를 검증한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });

    // 1) 지연 평가: 상태 파일·.meta·일반 문서는 loadPhase 0회, 잠긴 코드는 1회
    for (const noLoadPath of [
      '.claude/workflow-state.json',
      'game/assets/scripts/a.ts.meta',
      'docs/note.md',
    ]) {
      const phaseSpy = vi.fn(() => 'planning');
      evaluateGateScripts(makeGatePayload(repo, noLoadPath), { loadPhase: phaseSpy });
      expect(phaseSpy, `no loadPhase: ${noLoadPath}`).not.toHaveBeenCalled();
    }
    const lockedSpy = vi.fn(() => 'planning');
    const lockedDecision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/Player.ts'),
      { loadPhase: lockedSpy },
    );
    expect(lockedSpy).toHaveBeenCalledTimes(1);
    expect(lockedDecision?.decision).toBe('deny');
    expect(lockedDecision?.reason).toContain('phase="planning"');

    // 2) loadPhase 후속 I/O 0회: 경로 체인 실패 시 existsSync·readFileSync 0회, 부재 시 readFileSync 0회
    const existsOnChainFail = vi.fn(() => true);
    const readOnChainFail = vi.fn(() => '{"phase":"implementation"}');
    expect(() =>
      loadPhase(repo, {
        assertSafePathChain: () => {
          throw new Error('unsafe-chain');
        },
        existsSync: existsOnChainFail,
        readFileSync: readOnChainFail,
      }),
    ).toThrow(GateDenyError);
    expect(existsOnChainFail).not.toHaveBeenCalled();
    expect(readOnChainFail).not.toHaveBeenCalled();

    const readOnMissing = vi.fn(() => '{"phase":"implementation"}');
    expect(() =>
      loadPhase(repo, {
        assertSafePathChain: () => undefined,
        existsSync: () => false,
        readFileSync: readOnMissing,
      }),
    ).toThrow(GateDenyError);
    expect(readOnMissing).not.toHaveBeenCalled();

    // 3) 통합 전파: 실제 loadPhase → 실제 editDenialReasonForFile → evaluateGateScripts
    const ioCases = [
      {
        label: '경로 체인 오류',
        io: {
          assertSafePathChain: () => {
            throw new Error('unsafe');
          },
          existsSync: () => true,
          readFileSync: () => '{"phase":"implementation"}',
        },
        expected: 'workflow-state.json 경로를 안전하게 확인할 수 없어 차단',
      },
      {
        label: '파일 부재',
        io: {
          assertSafePathChain: () => undefined,
          existsSync: () => false,
          readFileSync: () => '{"phase":"implementation"}',
        },
        expected: 'workflow-state.json 없음',
      },
      {
        label: 'JSON 파싱 실패',
        io: {
          assertSafePathChain: () => undefined,
          existsSync: () => true,
          readFileSync: () => '{broken',
        },
        expected: 'workflow-state.json 파싱 실패로 차단',
      },
    ];
    for (const tc of ioCases) {
      const decision = evaluateGateScripts(makeGatePayload(repo, 'game/assets/scripts/Player.ts'), {
        loadPhase: (r) => loadPhase(r, tc.io),
      });
      expect(decision?.decision, tc.label).toBe('deny');
      expect(decision?.reason, tc.label).toContain(tc.expected);
    }

    // 4) 일반 Error 및 name='GateDenyError' 위장 Error는 원본 문구를 노출하지 않고 고정 안전 사유를 반환한다.
    const internalErrDecision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/Player.ts'),
      {
        loadPhase: () => {
          throw new Error('internal-db-secret');
        },
      },
    );
    expect(internalErrDecision).toEqual({
      decision: 'deny',
      reason: '⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.',
    });
    expect(internalErrDecision?.reason).not.toContain('internal-db-secret');

    const forgedErr = Object.assign(new Error('forged-secret'), { name: 'GateDenyError' });
    const forgedDecision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/Player.ts'),
      {
        loadPhase: () => {
          throw forgedErr;
        },
      },
    );
    expect(forgedDecision).toEqual({
      decision: 'deny',
      reason: '⛔ [GATE] 훅 처리 중 예기치 않은 오류가 발생해 차단합니다.',
    });
    expect(forgedDecision?.reason).not.toContain('forged-secret');

    // 5) 손상·부재 상태 파일에서도 .meta 사유가 우선한다 (단위 + 손상 대표 2훅 스모크).
    const statePath = path.join(repo, '.claude', 'workflow-state.json');
    const target = 'game/assets/scripts/a.ts.meta';
    fs.writeFileSync(statePath, '{broken');
    const brokenClaude = runGateHook(repo, target);
    const brokenAgy = parseAgyGate(runAgyGateHook(repo, { filePath: target }).stdout);
    expectMetaDenialMessage(brokenClaude, target);
    expect(brokenAgy?.decision).toBe('deny');
    expectMetaDenialMessage(brokenAgy?.reason ?? null, target);
    expect(brokenAgy?.reason).toBe(brokenClaude);

    fs.rmSync(statePath);
    const missingUnit = evaluateGateScripts(makeGatePayload(repo, target));
    expect(missingUnit?.decision).toBe('deny');
    expectMetaDenialMessage(missingUnit?.reason ?? null, target);
  });

  it('비대상 .meta와 game/assets 아래 비코드 파일은 전수 단위 및 대표 2훅 스모크에서 허용한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const outsideTarget = path.join(path.dirname(repo), 'other-repo', 'game', 'assets', 'a.meta');
    const allowedPaths = [
      'game/assets.meta',
      'game/assets-backup/a.png.meta',
      'docs/sample.meta',
      outsideTarget,
      'game/assets/resources/i18n/ko.json',
      'game/assets/resources/sample.meta.json',
    ];

    for (const target of allowedPaths) {
      expect(
        editDenialReasonForFile(repo, target, () => 'planning'),
        `common: ${target}`,
      ).toBeNull();
      expect(evaluateGateScripts(makeGatePayload(repo, target)), `eval: ${target}`).toBeNull();
    }

    const smokeTarget = 'game/assets.meta';
    expect(runGateHook(repo, smokeTarget)).toBeNull();
    const agy = runAgyGateHook(repo, { filePath: smokeTarget });
    expect(agy.status).toBe(0);
    expect(agy.stdout).toBe('');
  });
});

// ---------------------------------------------------------------------------
// 5. Codex 패치 게이트(codexPatchDenialReason) 회귀 검증
// ---------------------------------------------------------------------------

describe('Codex 패치 게이트 — .meta 상시 차단', SANDBOX, () => {
  const posixRoot = '/Users/dev/Monster Project';
  const identity = (absolute: string) => absolute;

  function checkPosix(command: string, phase = 'implementation') {
    return codexPatchDenialReason(command, {
      root: posixRoot,
      cwd: posixRoot,
      phase,
      pathApi: path.posix,
      canonicalize: identity,
    });
  }

  it.each(ALL_PHASES)('phase=%s에서 .meta Add·Update·Delete를 모두 차단한다', (phase) => {
    const target = 'game/assets/scripts/Foo.ts.meta';
    const commands = [
      patch(`*** Add File: ${target}`, '+{}'),
      patch(...update(target)),
      patch(`*** Delete File: ${target}`),
    ];
    for (const cmd of commands) {
      expectMetaDenialMessage(checkPosix(cmd, phase), target);
    }
  });

  it('Move to(원본·목적지)와 정상 문서 혼합 패치를 모두 차단한다', () => {
    expectMetaDenialMessage(
      checkPosix(move('docs/note.md', 'game/assets/a.meta')),
      'game/assets/a.meta',
    );
    expectMetaDenialMessage(
      checkPosix(move('game/assets/a.meta', 'docs/a.meta')),
      'game/assets/a.meta',
    );
    const mixed = patch(...update('docs/note.md'), ...update('game/assets/art/hero.png.meta'));
    expectMetaDenialMessage(checkPosix(mixed), 'game/assets/art/hero.png.meta');
  });

  it('Windows 대소문자·CRLF 경로에서 .meta를 차단한다', () => {
    const command = patch(...update('GAME\\ASSETS\\Art.Meta')).replace(/\n/g, '\r\n');
    const reason = codexPatchDenialReason(command, {
      root: 'C:\\Work\\Monster Project',
      cwd: 'C:\\Work\\Monster Project',
      phase: 'implementation',
      pathApi: path.win32,
      canonicalize: identity,
    });
    expectMetaDenialMessage(reason, 'GAME/ASSETS/Art.Meta');
  });

  it('실제 심볼릭 링크·junction 경로의 .meta 패치를 차단한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const alias = createRepoLinkAlias(repo);
    const assetsDir = path.join(repo, 'game', 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const outsideDir = path.join(path.dirname(repo), 'codex-outside');
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.symlinkSync(outsideDir, path.join(assetsDir, 'link-outside'), LINK_TYPE);

    const viaAlias = patch(
      `*** Add File: ${path.join(alias, 'game', 'assets', 'scripts', 'New.ts.meta')}`,
      '+{}',
    );
    expectMetaDenialMessage(
      codexPatchDenialReason(viaAlias, { root: repo, cwd: repo, phase: 'implementation' }),
      'game/assets/scripts/New.ts.meta',
    );

    const viaOutsideLink = patch('*** Add File: game/assets/link-outside/a.meta', '+{}');
    expectMetaDenialMessage(
      codexPatchDenialReason(viaOutsideLink, { root: repo, cwd: repo, phase: 'implementation' }),
      'game/assets/link-outside/a.meta',
    );

    // 루트 별칭 + 저장소 안→밖 링크 조합도 조상 실경로 검사로 차단한다.
    const viaCombined = patch(
      `*** Add File: ${path.join(alias, 'game', 'assets', 'link-outside', 'a.meta')}`,
      '+{}',
    );
    expectMetaDenialMessage(
      codexPatchDenialReason(viaCombined, { root: repo, cwd: repo, phase: 'implementation' }),
      'game/assets/link-outside/a.meta',
    );

    // 저장소 안 링크 + 저장소 안→밖 링크 다중 조합도 차단한다.
    const docsDir = path.join(repo, 'docs');
    fs.mkdirSync(docsDir, { recursive: true });
    fs.symlinkSync(assetsDir, path.join(docsDir, 'link-to-assets'), LINK_TYPE);
    const viaNestedLinks = patch('*** Add File: docs/link-to-assets/link-outside/a.meta', '+{}');
    expectMetaDenialMessage(
      codexPatchDenialReason(viaNestedLinks, { root: repo, cwd: repo, phase: 'implementation' }),
      'game/assets/link-outside/a.meta',
    );
  });

  it('비대상 .meta와 game/assets 아래 비코드 파일 패치는 허용한다', () => {
    const allowed = patch(
      '*** Add File: docs/sample.meta',
      '+{}',
      '*** Add File: game/assets.meta',
      '+{}',
      '*** Add File: game/assets-backup/a.meta',
      '+{}',
      ...update('game/assets/resources/i18n/ko.json'),
    );
    expect(checkPosix(allowed, 'planning')).toBeNull();
  });
});
