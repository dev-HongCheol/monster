/**
 * 워크플로 CLI(`workflow.mjs`), 가짜 `pnpm`, Claude 편집 잠금 훅(`gate-scripts.mjs`),
 * 호스트 셸 인자 대조 프로브를 실제 프로세스로 실행하는 도우미.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { envFor, ROOT, type RunResult, sandboxRootOf } from './WfSandboxCore';

const WORKFLOW_MJS = path.join(ROOT, '.claude', 'workflow.mjs');
const GATE_HOOK = path.join(ROOT, '.claude', 'hooks', 'gate-scripts.mjs');

/**
 * `PATH` 맨 앞에 가짜 `pnpm` 폴더를 붙인 환경변수 한 쌍.
 *
 * `process.env`에서 대소문자를 구분하지 않고 `PATH` 키를 찾아(Windows에서는 `Path`) 그 키의 값을
 * 고친다. 키를 새로 만들면 이름이 같은 키가 둘이 되는데, 자식 프로세스가 어느 쪽을 읽을지는
 * 보장되지 않는다.
 */
function pathWithFakePnpm(repo: string): Record<string, string> {
  const bin = path.join(path.dirname(repo), 'bin');
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  return { [key]: `${bin}${path.delimiter}${process.env[key] ?? ''}` };
}

/**
 * `runWf`의 `extraEnv`가 받는 키. 도구와 가짜 `pnpm`이 읽는 `WF_` 변수만 받는다 — `NODE_OPTIONS` 같은
 * 키를 받으면 테스트 파일이 자식 node에 아무 코드나 실을 수 있어, `git()`의 허용 목록과 같은 구멍이 된다.
 */
const ALLOWED_ENV = /^WF_[A-Z_]+$/;

/**
 * 임시 저장소를 `CLAUDE_PROJECT_DIR`로 삼아 실제 `workflow.mjs` 프로세스를 띄운다.
 *
 * @param repo `makeRepo`가 돌려준 경로
 * @param args `workflow.mjs`에 넘길 인자
 * @param extraEnv 더 넣을 환경변수. `WF_`로 시작하는 키만 받는다(예: `WF_SHIM_FAIL`)
 */
export function runWf(
  repo: string,
  args: string[],
  extraEnv: Record<string, string> = {},
): RunResult {
  for (const key of Object.keys(extraEnv)) {
    if (!ALLOWED_ENV.test(key)) {
      throw new Error(
        `WfSandbox.runWf: 허용하지 않는 환경변수다: ${key} (WF_로 시작하는 키만 받는다)`,
      );
    }
  }
  const r = spawnSync(process.execPath, [WORKFLOW_MJS, ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...envFor(repo), ...pathWithFakePnpm(repo), CLAUDE_PROJECT_DIR: repo, ...extraEnv },
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * `CLAUDE_PROJECT_DIR`을 비운 채 저장소 하위 디렉터리에서 실제 `workflow.mjs` 프로세스를 띄운다.
 * 하위 경로 실행 시 저장소 최상위 기준으로 동작하는지 검증하는 회귀 테스트 전용이다.
 */
export function runWfFromSubdir(repo: string, subdir: string, args: string[]): RunResult {
  const cwd = path.join(repo, subdir);
  fs.mkdirSync(cwd, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...envFor(repo), ...pathWithFakePnpm(repo) };
  delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync(process.execPath, [WORKFLOW_MJS, ...args], {
    cwd,
    encoding: 'utf8',
    env,
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * 가짜 `pnpm`을 직접 실행한다. 도우미의 규칙(결과 파일 유무, `WF_SHIM_FAIL`)을 테스트할 때 쓴다.
 *
 * @param repo `makeRepo`가 돌려준 경로
 * @param args `pnpm`에 넘길 인자(예: `['exec', 'vitest', 'run']`)
 * @param extraEnv 더 넣을 환경변수
 */
export function runFakePnpm(
  repo: string,
  args: string[],
  extraEnv: Record<string, string> = {},
): RunResult {
  const script = path.join(path.dirname(repo), 'bin', 'fake-pnpm.mjs');
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, ...extraEnv },
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * 임시 저장소를 `CLAUDE_PROJECT_DIR`로 삼아 실제 편집 잠금 훅(`.claude/hooks/gate-scripts.mjs`)을 띄우고,
 * Claude Code가 Edit 도구를 부를 때와 같은 모양의 입력을 넣는다. 받는 것을 편집할 파일 경로 하나로
 * 좁혀서, 테스트 파일이 훅에 다른 입력을 실을 수 없게 한다.
 *
 * 훅은 막을 때만 결정을 출력한다. 그래서 막혔으면 그 이유 문장을, 통과했으면 `null`을 돌려준다.
 *
 * @param repo `makeRepo`가 돌려준 경로. 훅은 이 폴더의 상태 파일에서 phase를 읽는다
 * @param filePath 편집하려는 파일. 저장소 기준 상대 경로나 절대 경로
 */
export function runGateHook(repo: string, filePath: string): string | null {
  const out = gateHookOutput(repo, [GATE_HOOK], 'Edit', filePath).trim();
  if (out === '') return null;
  const output = JSON.parse(out).hookSpecificOutput as {
    permissionDecision?: string;
    permissionDecisionReason?: string;
  };
  if (output?.permissionDecision !== 'deny') {
    throw new Error(`WfSandbox.runGateHook: permissionDecision이 deny가 아니다: ${out}`);
  }
  if (
    typeof output.permissionDecisionReason !== 'string' ||
    output.permissionDecisionReason === ''
  ) {
    throw new Error(`WfSandbox.runGateHook: deny 응답에 사유가 없다: ${out}`);
  }
  return output.permissionDecisionReason;
}

type EditTool = 'Write' | 'Edit' | 'MultiEdit';

/** 종료 코드가 0이면 Claude가 읽는 표준 출력을 그대로 반환한다. */
function gateHookOutput(repo: string, args: string[], tool: EditTool, filePath: string): string {
  const r = spawnSync(process.execPath, args, {
    cwd: repo,
    encoding: 'utf8',
    input: JSON.stringify({ tool_name: tool, tool_input: { file_path: filePath } }),
    env: { ...envFor(repo), CLAUDE_PROJECT_DIR: repo },
  });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(`WfSandbox.runGateHook: 훅이 종료 코드 ${r.status}로 끝났다: ${r.stderr}`);
  }
  return r.stdout;
}

/** 링크로 훅을 실행하거나, 같은 링크가 argv[1]에 있는 Node 프로세스에서 모듈로 가져온다. */
export function runLinkedGateHook(
  repo: string,
  mode: 'direct' | 'import',
  tool: EditTool,
  filePath: string,
): string {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) throw new Error('임시 저장소에서만 링크를 시험할 수 있습니다.');
  const hooks = fs.mkdtempSync(path.join(sandbox, 'hooks-'));
  const alias = `${hooks}-link`;
  fs.copyFileSync(GATE_HOOK, path.join(hooks, path.basename(GATE_HOOK)));
  fs.symlinkSync(hooks, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const entry = path.join(alias, path.basename(GATE_HOOK));
  if (mode === 'direct') return gateHookOutput(repo, [entry], tool, filePath);

  const importHook = `
    import { readFileSync } from 'node:fs';
    import { pathToFileURL } from 'node:url';
    const hook = await import(pathToFileURL(process.argv[1]));
    const input = JSON.parse(readFileSync(0, 'utf8'));
    process.stdout.write(typeof hook.editDenialReason + ' ' + input.tool_name);
  `;
  return gateHookOutput(repo, ['--input-type=module', '--eval', importHook, entry], tool, filePath);
}

/**
 * 실제 호스트 셸(Windows PowerShell 5.1 / POSIX `sh`)에서 고정 `echo-argv.cjs`에
 * 지정 인자 문자열(`argsText`)만 넘겨 최종 `process.argv.slice(2)` 배열을 반환한다.
 * 임의 셸 명령 실행을 열지 않기 위해 고정 스크립트 실행과 셸 메타문자 금지로 API를 좁혀 둔다.
 * (`WorkflowDiet` W1 규정에 따라 프로세스 기동은 `helpers/` 안에만 둔다.)
 */
export function probeDirectCommandArgvInPlatformShell(repo: string, argsText: string): string[] {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error(
      `probeDirectCommandArgvInPlatformShell은 makeRepo 임시 저장소에만 쓸 수 있다: ${repo}`,
    );
  }
  if (/[;&|<>()$`\\\r\n]/.test(argsText)) {
    throw new Error(`허용되지 않은 셸 메타문자가 포함된 테스트 인자: ${argsText}`);
  }
  const echoScript = path.join(repo, 'echo-argv.cjs');
  fs.writeFileSync(
    echoScript,
    'process.stdout.write(JSON.stringify(process.argv.slice(2)));',
    'utf8',
  );
  const cmd = `node echo-argv.cjs ${argsText}`;
  if (process.platform === 'win32') {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], {
      cwd: repo,
      encoding: 'utf8',
    });
    if (r.status !== 0) {
      throw new Error(`platform shell probe failed (status=${r.status}): ${r.stderr ?? ''}`);
    }
    return JSON.parse(r.stdout ?? '[]') as string[];
  }

  const shResult = spawnSync('sh', ['-c', cmd], { cwd: repo, encoding: 'utf8' });
  if (shResult.status !== 0) {
    throw new Error(`sh probe failed (status=${shResult.status}): ${shResult.stderr ?? ''}`);
  }
  const shArgv = JSON.parse(shResult.stdout ?? '[]') as string[];

  if (process.platform === 'darwin') {
    // macOS `run_command`는 `zsh`로 실행되므로 `~/.zshenv`를 배제한 `zsh -f -c` 결과도 함께 대조한다.
    const zshResult = spawnSync('zsh', ['-f', '-c', cmd], { cwd: repo, encoding: 'utf8' });
    if (zshResult.status !== 0) {
      throw new Error(`zsh probe failed (status=${zshResult.status}): ${zshResult.stderr ?? ''}`);
    }
    const zshArgv = JSON.parse(zshResult.stdout ?? '[]') as string[];
    if (JSON.stringify(zshArgv) !== JSON.stringify(shArgv)) {
      throw new Error(
        `macOS zsh/sh argv mismatch: zsh=${JSON.stringify(zshArgv)} vs sh=${JSON.stringify(shArgv)}`,
      );
    }
    return zshArgv;
  }

  return shArgv;
}
