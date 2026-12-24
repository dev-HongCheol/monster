/**
 * 저장소 루트를 심볼릭 링크로 감싸 Antigravity 훅을 직접 실행하거나 모듈로 불러와
 * 실행 모드 가드와 표준 입력 미소비를 검증하는 도우미.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  type AgyGateHookOptions,
  type AgySessionCheckOptions,
  type AgyThinkingGateOptions,
  prepareAgyGateInvocation,
  prepareAgySessionCheckInvocation,
  prepareAgyThinkingGateInvocation,
} from './WfAgyHooks';
import {
  assertPathWithinSandbox,
  envFor,
  envWithIsolatedTmp,
  ROOT,
  type RunResult,
  sandboxRootOf,
} from './WfSandboxCore';

/** `runLinkedAgyHook`이 허용하는 Antigravity 훅 이름. */
export type LinkedAgyHookName = 'gate-scripts-agy' | 'session-check-agy' | 'thinking-gate-agy';
/** `runLinkedAgyHook` 실행 모드. */
export type LinkedAgyHookMode = 'direct' | 'import-eval' | 'import-print';
/** 직접 실행 시 앞에 붙일 Node print 옵션 조합 (표현식 없는 직접 실행 회귀 검증용). */
export type LinkedAgyDirectPrefix = 'short-print-dashdash' | 'long-print-dashdash';

const LINKED_AGY_HOOK_PATHS = new Map<LinkedAgyHookName, readonly [string, string, string]>([
  ['gate-scripts-agy', ['.agents', 'hooks', 'gate-scripts-agy.mjs']],
  ['session-check-agy', ['.agents', 'hooks', 'session-check-agy.mjs']],
  ['thinking-gate-agy', ['.agents', 'hooks', 'thinking-gate-agy.mjs']],
]);

const ALLOWED_LINKED_AGY_MODES: ReadonlySet<string> = new Set<LinkedAgyHookMode>([
  'direct',
  'import-eval',
  'import-print',
]);

const DIRECT_PREFIX_ARGS = new Map<LinkedAgyDirectPrefix, readonly string[]>([
  ['short-print-dashdash', ['-p', '--']],
  ['long-print-dashdash', ['--print', '--']],
]);

/** `runLinkedAgyHook` 호출 옵션. */
export interface LinkedAgyHookOptions {
  /** `'direct'` 모드에서 엔트리 앞에 붙일 print 옵션 접두사. */
  directPrefix?: LinkedAgyDirectPrefix;
  /** `gate-scripts-agy` `'direct'` 모드 옵션. */
  gate?: AgyGateHookOptions;
  /** `session-check-agy` `'direct'` 모드 옵션. */
  session?: AgySessionCheckOptions;
  /** `thinking-gate-agy` `'direct'` 모드 옵션. */
  thinking?: AgyThinkingGateOptions;
  /** `'import-eval'`·`'import-print'` 모드에서 표준 입력 미소비 여부를 확인하기 위한 원문 문자열. */
  stdinInput?: string;
}

/**
 * 임시 샌드박스 안에 저장소 루트(`ROOT`)를 가리키는 디렉터리 링크를 만들어 Antigravity 훅의
 * 링크 직접 실행(`direct`), 표현식 없는 print 직접 실행(`directPrefix`), 모듈 import(`-e`·`-p`)를 실행한다.
 *
 * import 모드에서는 격리된 빈 가짜 홈(`HOME`·`USERPROFILE`)과 임시 디렉터리(`TMP`·`TEMP`·`TMPDIR`)를
 * 주입하고 `sentinelStdin`을 모듈 import 직후 다시 읽어 `{ exports, stdin }` JSON을 출력함으로써
 * 표준 입력 미소비와 가드 동작을 동시에 검증한다.
 */
export function runLinkedAgyHook(
  repo: string,
  hookName: LinkedAgyHookName,
  mode: LinkedAgyHookMode,
  opts: LinkedAgyHookOptions = {},
): RunResult {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error('WfSandbox.runLinkedAgyHook: 임시 저장소에서만 실행할 수 있다.');
  }
  const safeRepo = assertPathWithinSandbox(sandbox, repo);

  const hookSegments = LINKED_AGY_HOOK_PATHS.get(hookName);
  if (!hookSegments) {
    throw new Error(`WfSandbox.runLinkedAgyHook: 허용되지 않은 훅 이름이다: ${String(hookName)}`);
  }
  if (!ALLOWED_LINKED_AGY_MODES.has(mode)) {
    throw new Error(`WfSandbox.runLinkedAgyHook: 허용되지 않은 실행 모드다: ${String(mode)}`);
  }
  const directPrefixArgs =
    opts.directPrefix !== undefined ? DIRECT_PREFIX_ARGS.get(opts.directPrefix) : undefined;
  if (opts.directPrefix !== undefined && !directPrefixArgs) {
    throw new Error(
      `WfSandbox.runLinkedAgyHook: 허용되지 않은 directPrefix다: ${String(opts.directPrefix)}`,
    );
  }

  const aliasParent = fs.mkdtempSync(path.join(sandbox, 'agy-link-'));
  const alias = path.join(aliasParent, 'root');
  fs.symlinkSync(ROOT, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const entry = path.join(alias, ...hookSegments);

  if (mode === 'direct') {
    const prefixArgs = directPrefixArgs !== undefined ? [...directPrefixArgs] : [];
    const inv =
      hookName === 'gate-scripts-agy'
        ? { ...prepareAgyGateInvocation(repo, opts.gate ?? {}), eventArgs: [] as string[] }
        : hookName === 'session-check-agy'
          ? {
              ...prepareAgySessionCheckInvocation(repo, opts.session ?? {}),
              eventArgs: [] as string[],
            }
          : prepareAgyThinkingGateInvocation(repo, opts.thinking ?? {});
    const r = spawnSync(process.execPath, [...prefixArgs, entry, ...inv.eventArgs], {
      cwd: inv.cwd,
      encoding: 'utf8',
      input: inv.input,
      env: inv.env,
      timeout: 15_000,
    });
    if (r.error) throw r.error;
    return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  }

  const fakeHome = fs.mkdtempSync(path.join(sandbox, 'import-home-'));
  const fakeTmp = fs.mkdtempSync(path.join(sandbox, 'import-tmp-'));
  const env: NodeJS.ProcessEnv = {
    ...envWithIsolatedTmp(envFor(repo), fakeTmp),
    HOME: fakeHome,
    USERPROFILE: fakeHome,
  };
  const stdinInput =
    opts.stdinInput ?? JSON.stringify({ sentinel: 'import-stdin-intact', hook: hookName });

  let args: string[];
  if (mode === 'import-eval') {
    const snippet = [
      "import { readFileSync } from 'node:fs';",
      "import { pathToFileURL } from 'node:url';",
      'const hook = await import(pathToFileURL(process.argv[1]).href);',
      "const stdin = readFileSync(0, 'utf8');",
      'const exportsMap = Object.fromEntries(Object.entries(hook).map(([k, v]) => [k, typeof v]));',
      'process.stdout.write(JSON.stringify({ exports: exportsMap, stdin }));',
    ].join('\n');
    args = ['--input-type=module', '-e', snippet, entry];
  } else {
    const expr =
      "(import(require('node:url').pathToFileURL(process.argv[1]).href).then((hook) => { const stdin = require('node:fs').readFileSync(0, 'utf8'); const exportsMap = Object.fromEntries(Object.entries(hook).map(([k, v]) => [k, typeof v])); process.stdout.write(JSON.stringify({ exports: exportsMap, stdin }) + '\\n'); }), 'AGY_PRINT_IMPORT_OK')";
    args = ['-p', expr, entry];
  }

  const r = spawnSync(process.execPath, args, {
    cwd: safeRepo,
    encoding: 'utf8',
    input: stdinInput,
    env,
    timeout: 15_000,
  });
  if (r.error) throw r.error;
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
