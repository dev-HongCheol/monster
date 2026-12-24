/**
 * Antigravity(Gemini) 편집 잠금 훅(`gate-scripts-agy.mjs`) 런타임 회귀 테스트.
 *
 * `GeminiCoexistenceCore.test.ts`에서 분리된 런타임·가드·경계 전용 파일로, 아래 5건을 검증한다.
 * - 직접 실행 여부 3단 판별 가드(`hasCodeEvaluationArg` · `resolveExecutionMode` · `dispatchExecutionMode`)
 * - 링크 경로 직접 실행(기본 · `-p --` · `--print --`)
 * - `WfSandbox` 런타임 허용 목록 및 샌드박스 경계 이탈 거부 회귀
 * - 링크 경로 `import-eval(-e)` · `import-print(-p)` 시 `main()` 미호출 및 `stdin` 보존
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dispatchExecutionMode as dispatchGateExecutionMode,
  hasCodeEvaluationArg as hasGateCodeEvalArg,
  resolveExecutionMode as resolveGateExecutionMode,
} from '../../.agents/hooks/gate-scripts-agy.mjs';
import { cleanupSandboxes, makeRepo, runAgyGateHook, runLinkedAgyHook } from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

/** `gate-scripts-agy.mjs` 출력을 파싱한다. 허용(빈 출력)이면 `null`, 차단이면 JSON 객체를 반환한다. */
function parseAgyGate(stdout: string): { decision: string; reason?: string } | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as { decision: string; reason?: string };
}

describe('gate-scripts-agy.mjs — 직접 실행 가드 · 링크 런타임 · WfSandbox 경계', () => {
  it('직접 실행 가드 단위: execArgv 판정 · 3단 폴백 · 모든 realpath 실패 fail-closed(indeterminate)', async () => {
    // 코드 평가 옵션 판별 (Node.js 실측 계약)
    for (const evalArgv of [
      ['-e', '1'],
      ['--eval', '1'],
      ['--eval=1'],
      ['-pe', '1'],
      ['-p', '1'],
      ['--print', '1'],
      ['--print=1', '1'],
    ]) {
      expect(hasGateCodeEvalArg(evalArgv), `eval: ${evalArgv.join(' ')}`).toBe(true);
    }
    for (const directArgv of [
      [],
      ['-p'],
      ['--print'],
      ['--print=1'],
      ['-p', '--'],
      ['--print', '--'],
      ['--print=1', '--'],
      ['-p', '--no-warnings'],
      ['-p', '--title', 'demo'],
      ['--', '-e', '1'],
    ]) {
      expect(hasGateCodeEvalArg(directArgv), `direct: ${directArgv.join(' ')}`).toBe(false);
    }

    const hookFile = '/repo/.agents/hooks/gate-scripts-agy.mjs';
    const linkEntry = '/alias/.agents/hooks/gate-scripts-agy.mjs';
    const base = { hookFile, pathApi: path.posix, execArgv: [] as string[] };

    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', hookFile],
      }),
    ).toBe('direct');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node'],
      }),
    ).toBe('imported');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', '-'],
      }),
    ).toBe('imported');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        execArgv: ['-e', '1'],
      }),
    ).toBe('imported');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: () => hookFile,
      }),
    ).toBe('direct');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: (p) => p,
      }),
    ).toBe('imported');

    const errWith = (code: string) => Object.assign(new Error(code), { code });
    // native EPERM 시 fallback 성공
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: () => {
          throw errWith('EPERM');
        },
        realpath: () => hookFile,
      }),
    ).toBe('direct');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: () => {
          throw errWith('EPERM');
        },
        realpath: (p) => p,
      }),
    ).toBe('imported');

    // 양쪽 오류·혼합 오류·hookFile 해석 실패·metaUrl 파싱 실패 → 모두 indeterminate
    for (const [label, nativeErr, fallbackErr] of [
      ['양쪽 EPERM', 'EPERM', 'EPERM'],
      ['양쪽 ENOENT', 'ENOENT', 'ENOENT'],
      ['양쪽 ENOTDIR', 'ENOTDIR', 'ENOTDIR'],
      ['혼합 ENOENT+EPERM', 'ENOENT', 'EPERM'],
    ] as const) {
      expect(
        resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
          ...base,
          argv: ['node', linkEntry],
          realpathNative: () => {
            throw errWith(nativeErr);
          },
          realpath: () => {
            throw errWith(fallbackErr);
          },
        }),
        label,
      ).toBe('indeterminate');
    }
    // 링크 소실(TOCTOU): hookFile은 정상 해석되고 진입 linkEntry에서만 실패할 때도 native→fallback 순서로 시도 후 indeterminate
    for (const [label, nativeErr, fallbackErr] of [
      ['linkEntry 양쪽 ENOENT', 'ENOENT', 'ENOENT'],
      ['linkEntry 양쪽 ENOTDIR', 'ENOTDIR', 'ENOTDIR'],
      ['linkEntry 혼합 ENOENT+EPERM', 'ENOENT', 'EPERM'],
    ] as const) {
      const calls: string[] = [];
      expect(
        resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
          ...base,
          argv: ['node', linkEntry],
          realpathNative: (p) => {
            calls.push(`native:${p}`);
            if (p === linkEntry) throw errWith(nativeErr);
            return p;
          },
          realpath: (p) => {
            calls.push(`fallback:${p}`);
            if (p === linkEntry) throw errWith(fallbackErr);
            return p;
          },
        }),
        label,
      ).toBe('indeterminate');
      expect(calls, `${label} call order`).toEqual([
        `native:${hookFile}`,
        `native:${linkEntry}`,
        `fallback:${hookFile}`,
        `fallback:${linkEntry}`,
      ]);
    }
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: (p) => {
          if (p === hookFile) throw errWith('EACCES');
          return p;
        },
        realpath: (p) => {
          if (p === hookFile) throw errWith('EACCES');
          return p;
        },
      }),
    ).toBe('indeterminate');
    expect(
      resolveGateExecutionMode('not-a-file-url', {
        argv: ['node', linkEntry],
        execArgv: [],
        pathApi: path.posix,
      }),
    ).toBe('indeterminate');

    const runMain = vi.fn();
    const onDeny = vi.fn();
    await dispatchGateExecutionMode('direct', { runMain, onDeny });
    expect(runMain).toHaveBeenCalledTimes(1);
    expect(onDeny).not.toHaveBeenCalled();

    runMain.mockClear();
    onDeny.mockClear();
    await dispatchGateExecutionMode('imported', { runMain, onDeny });
    expect(runMain).not.toHaveBeenCalled();
    expect(onDeny).not.toHaveBeenCalled();

    await dispatchGateExecutionMode('indeterminate', { runMain, onDeny });
    expect(runMain).not.toHaveBeenCalled();
    expect(onDeny).toHaveBeenCalledTimes(1);
    expect(onDeny.mock.calls[0][0]).toContain('⛔ [GATE]');
  });

  it('링크 직접 실행(기본 · -p -- · --print --)은 정상 동작한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });

    const denied = runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
      gate: { filePath: 'game/assets/scripts/logic/Foo.ts' },
    });
    expect(denied.status).toBe(0);
    const deniedParsed = parseAgyGate(denied.stdout);
    expect(deniedParsed?.decision).toBe('deny');
    expect(deniedParsed?.reason).toContain('phase="planning"');

    const allowed = runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
      gate: { filePath: 'docs/development/sessions/sample-plan.md' },
    });
    expect(allowed.status).toBe(0);
    expect(allowed.stdout).toBe('');

    for (const directPrefix of ['short-print-dashdash', 'long-print-dashdash'] as const) {
      const res = runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
        directPrefix,
        gate: { filePath: 'game/assets/scripts/logic/Foo.ts' },
      });
      expect(res.status, directPrefix).toBe(0);
      const parsed = parseAgyGate(res.stdout);
      expect(parsed?.decision, directPrefix).toBe('deny');
      expect(parsed?.reason, directPrefix).toContain('phase="planning"');
    }
  });

  it('WfSandbox 런타임 허용 목록 및 샌드박스 경계 이탈 거부를 회귀 검증한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const sandbox = path.dirname(repo);

    // 미등록 hookName · mode · directPrefix
    expect(() =>
      runLinkedAgyHook(repo, 'unknown-hook' as 'gate-scripts-agy', 'import-eval'),
    ).toThrow(/허용되지 않은 훅 이름/);
    expect(() => runLinkedAgyHook(repo, 'gate-scripts-agy', 'bad-mode' as 'import-eval')).toThrow(
      /허용되지 않은 실행 모드/,
    );
    expect(() =>
      runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
        directPrefix: 'bad-prefix' as 'short-print-dashdash',
      }),
    ).toThrow(/허용되지 않은 directPrefix/);

    // 미등록 productDir 거부 (runLinkedAgyHook 및 runAgySessionCheckHook 공통 경계)
    expect(() =>
      runLinkedAgyHook(repo, 'session-check-agy', 'direct', {
        session: { productDir: '../../escape' as 'antigravity-cli' },
      }),
    ).toThrow(/허용되지 않은 productDir/);

    // ..로 샌드박스를 이탈하는 repo · cwd
    expect(() =>
      runLinkedAgyHook(path.join(sandbox, '..', 'outside-repo'), 'gate-scripts-agy', 'import-eval'),
    ).toThrow(/임시 저장소/);
    expect(() => runAgyGateHook(repo, { cwd: path.join(sandbox, '..', 'outside-cwd') })).toThrow(
      /임시 폴더 밖/,
    );

    // 심볼릭 링크 뒤 .. 조합 거부 (`path.join`은 `..`를 먼저 상쇄하므로 원문 구분자로 전달해 POSIX 괴리 경로를 재현한다)
    const linkInside = path.join(sandbox, 'link-inside-repo');
    fs.symlinkSync(repo, linkInside, process.platform === 'win32' ? 'junction' : 'dir');
    expect(() =>
      runAgyGateHook(repo, { cwd: `${linkInside}${path.sep}..${path.sep}repo` }),
    ).toThrow(/심볼릭 링크 뒤의 \.\. 경로/);

    // 이미 존재하는 외부 cwd 거부
    const externalDir = fs.mkdtempSync(path.join(path.dirname(sandbox), 'wf-ext-cwd-'));
    try {
      expect(() => runAgyGateHook(repo, { cwd: externalDir })).toThrow(/임시 폴더 밖/);

      // 외부를 가리키는 링크 아래 미생성 cwd 거부 및 외부 디렉터리 미생성 확인
      const linkToOutside = path.join(sandbox, 'link-to-outside');
      fs.symlinkSync(externalDir, linkToOutside, process.platform === 'win32' ? 'junction' : 'dir');
      const uncreatedViaLink = path.join(linkToOutside, 'must-not-exist');
      expect(() => runAgyGateHook(repo, { cwd: uncreatedViaLink })).toThrow(
        /실경로가 임시 폴더 밖/,
      );
      expect(fs.existsSync(path.join(externalDir, 'must-not-exist'))).toBe(false);

      // 끊어진 링크 아래 미생성 cwd 거부
      const deletedTarget = path.join(sandbox, 'deleted-cwd-target');
      fs.mkdirSync(deletedTarget);
      const danglingLink = path.join(sandbox, 'dangling-cwd-link');
      fs.symlinkSync(
        deletedTarget,
        danglingLink,
        process.platform === 'win32' ? 'junction' : 'dir',
      );
      fs.rmSync(deletedTarget, { recursive: true, force: true });
      expect(() => runAgyGateHook(repo, { cwd: path.join(danglingLink, 'sub') })).toThrow(
        /실경로를 안전하게 확인할 수 없/,
      );
    } finally {
      fs.rmSync(externalDir, { recursive: true, force: true });
    }
  });

  it('링크 경로로 import-eval(-e) 실행 시 main()을 돌리지 않고 stdin을 보존한 채 export를 반환한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const sentinelStdin = JSON.stringify({ sentinel: 'gate-eval-intact' });
    const res = runLinkedAgyHook(repo, 'gate-scripts-agy', 'import-eval', {
      stdinInput: sentinelStdin,
    });

    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const parsed = JSON.parse(res.stdout) as {
      exports: Record<string, string>;
      stdin: string;
    };
    expect(parsed.stdin).toBe(sentinelStdin);
    expect(parsed.exports.evaluateGateScripts).toBe('function');
    expect(parsed.exports.resolveExecutionMode).toBe('function');
  });

  it('링크 경로로 import-print(-p) 실행 시 순서 무관 2줄(센티널 + JSON)과 stdin 보존으로 export를 반환한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const sentinelStdin = JSON.stringify({ sentinel: 'gate-print-intact' });
    const res = runLinkedAgyHook(repo, 'gate-scripts-agy', 'import-print', {
      stdinInput: sentinelStdin,
    });

    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const lines = res.stdout.trim().split(/\r?\n/);
    expect(lines).toHaveLength(2);
    const sentinelLines = lines.filter((line) => line === 'AGY_PRINT_IMPORT_OK');
    const jsonLines = lines.filter((line) => line !== 'AGY_PRINT_IMPORT_OK');
    expect(sentinelLines).toHaveLength(1);
    expect(jsonLines).toHaveLength(1);
    const parsed = JSON.parse(jsonLines[0]) as {
      exports: Record<string, string>;
      stdin: string;
    };
    expect(parsed.stdin).toBe(sentinelStdin);
    expect(parsed.exports.evaluateGateScripts).toBe('function');
    expect(parsed.exports.resolveExecutionMode).toBe('function');
  });
});
