/**
 * 편집 잠금 훅의 `.meta` 심층 보안·경로 체인·`GateDenyError` 회귀 테스트.
 *
 * `HookBlockAssetMeta.test.ts`에서 분리된 심층 fail-closed 보안 경계 전용 파일로, 아래 7건을 검증한다.
 * - 끊어진 심볼릭 링크·junction 및 기존 `.meta` 하드 링크 fail-closed 차단
 * - 끊어진 파일 링크와 Windows UNC · NTFS ADS · 끝 점/공백 · 드라이브 상대 경로 즉시 차단
 * - 조상 디렉터리 `EACCES` fail-closed 차단
 * - 디렉터리 링크 뒤 `..`의 POSIX 순차 해석 차단 vs Windows Win32 규칙 오탐 방지
 * - 공백/빈 경로 · 배열 JSON · 복수 키 최초 차단(2회 호출) · 공백 경로(`" "`) 처리
 * - Windows 로컬 링크 → UNC 공유(`assertSafeWindowsPathChain` · 중첩/볼륨 루트 상대 링크 · 순환 junction)
 * - `GateDenyError` 지연 평가 · 후속 I/O 0회 · 통합 전파 · 일반/위장 예외 비노출 · 손상/부재 상태 우선순위
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  evaluateGateScripts,
  GateDenyError,
  loadPhase,
} from '../../.agents/hooks/gate-scripts-agy.mjs';
import {
  assertSafeWindowsPathChain,
  editDenialReasonForFile,
} from '../../.claude/hooks/gate-scripts.mjs';
import { cleanupSandboxes, makeRepo, runAgyGateHook, runGateHook } from './helpers/WfSandbox';

const CANON_DOC_PATH = 'docs/development/spec/ops-cocos-assets.md';
const SANDBOX = { timeout: 30_000 };
const LINK_TYPE = process.platform === 'win32' ? 'junction' : 'dir';

afterEach(cleanupSandboxes);

/** `gate-scripts-agy.mjs` 출력을 파싱한다. 허용(빈 출력)이면 `null`, 차단이면 JSON 객체를 반환한다. */
function parseAgyGate(stdout: string): { decision: string; reason?: string } | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as { decision: string; reason?: string };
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

describe('Claude Code · Antigravity 훅 — .meta 보안·경로 체인·GateDenyError 경계', SANDBOX, () => {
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
});
