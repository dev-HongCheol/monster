/**
 * 시험용 임시 저장소 도우미(`tests/workflow/helpers/WfSandbox.ts`)의 테스트 — 워크플로우 다이어트 W5.
 *
 * 도우미 자체가 지켜야 하는 두 가지를 잰다. `git(dir, ...args)`가 허용 목록 밖의 명령을 거부하는 것과,
 * 가짜 `pnpm`이 결과 파일 유무와 `WF_SHIM_FAIL`에 따라 정해진 대로 끝나는 것이다. 도우미를 쓰는 기존
 * 테스트(`ClaudeMdSplit.test.ts` · `DocsHygiene.test.ts`)가 전과 같은 내용을 확인하는지는 그 파일들이
 * 그대로 통과하는 것으로 본다.
 *
 * `WorkflowDiet.test.ts`에 두지 않는 이유는 그 파일이 W1의 모듈을 import해서, 그 모듈이 생기기 전에는
 * 불러오기에서 실패하기 때문이다. 도우미는 W1보다 먼저 만든다.
 *
 * 임시 저장소를 쓰는 절은 시간 제한을 30초로 둔다. 기본값 5초로는 git을 여러 번 띄우는 테스트가
 * CPU가 바쁠 때 시간 초과로 실패한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AgyGateHookOptions,
  AgyHumanGateOptions,
  AgySessionCheckOptions,
  AgyThinkingGateOptions,
  AllowedHumanGateEnvKey,
  LinkedAgyDirectPrefix,
  LinkedAgyHookMode,
  LinkedAgyHookName,
  LinkedAgyHookOptions,
  RepoOptions,
  RunResult,
  SandboxState,
} from './helpers/WfSandbox';
import * as WfSandbox from './helpers/WfSandbox';
import {
  assertPathWithinSandbox,
  cleanupSandboxes,
  git,
  makeRepo,
  prepareAgyGateInvocation,
  prepareAgyThinkingGateInvocation,
  runFakePnpm,
  runWf,
} from './helpers/WfSandbox';

/** 임시 저장소를 쓰는 절의 시간 제한. */
const SANDBOX = { timeout: 30_000 };

afterEach(cleanupSandboxes);

describe('WfSandbox.git은 허용된 하위 명령만 받는다', SANDBOX, () => {
  it('허용 목록 밖의 하위 명령은 예외다', () => {
    // `config`는 `core.fsmonitor=<명령>`을 적어 그 뒤의 모든 git 호출이 그 명령을 실행하게 하고,
    // `rebase`는 `--exec <명령>`으로 바로 실행한다. 둘 다 어느 테스트도 쓰지 않으므로 목록에 없어야 한다.
    const repo = makeRepo();
    for (const sub of ['log', 'push', 'config', 'rebase']) {
      expect(() => git(repo, sub, 'x')).toThrow(/허용/);
    }
  });

  it('runWf는 WF_로 시작하는 환경변수만 받는다', () => {
    // `NODE_OPTIONS=--require <파일>`을 넘기면 자식 node가 그 파일을 먼저 싣는다. 허용 목록과 같은 구멍이다.
    const repo = makeRepo({ git: false });
    expect(() => runWf(repo, ['status'], { NODE_OPTIONS: '--require x' })).toThrow(/허용/);
    expect(runWf(repo, ['status'], { WF_QUIET: '1' }).status).toBe(0);
  });

  it('전역 옵션이 첫 인자여도 예외다', () => {
    // 도우미가 인자를 그대로 git에 넘기면 `-c core.fsmonitor=<명령>`으로 `tests/logic/`에서
    // 아무 명령이나 실행할 수 있다. 그러면 테스트 파일을 `/cso` 대상에서 뺀 것이 안전하지 않다.
    const repo = makeRepo();
    for (const opt of ['-c', '-C', '--exec-path', '--git-dir', '--work-tree', '--config-env']) {
      expect(() => git(repo, opt, 'x')).toThrow(/허용/);
    }
  });

  it('허용된 하위 명령은 출력을 돌려주고, HEAD는 feat/ 브랜치에 있다', () => {
    const repo = makeRepo({ git: true });
    expect(git(repo, 'rev-parse', '--abbrev-ref', 'HEAD').trim()).toMatch(/^feat\//);
  });

  it('기준 커밋 구조: origin/main과 main은 같고, feat/stale은 그보다 한 커밋 뒤다', () => {
    // `DocsHygiene.test.ts`의 「origin/main보다 커밋 하나 뒤」 상황이 그대로 나와야 한다.
    const repo = makeRepo({ git: true });
    const main = git(repo, 'rev-parse', 'main').trim();
    expect(git(repo, 'rev-parse', 'origin/main').trim()).toBe(main);
    expect(git(repo, 'rev-parse', 'feat/stale').trim()).toBe(
      git(repo, 'rev-parse', 'main~1').trim(),
    );
  });

  it('checkout: main이면 HEAD가 main에 있다', () => {
    const repo = makeRepo({ git: true, checkout: 'main' });
    expect(git(repo, 'rev-parse', '--abbrev-ref', 'HEAD').trim()).toBe('main');
  });

  it('git: false면 저장소 없이 상태 파일과 문서만 있는 폴더다', () => {
    const dir = makeRepo({ git: false, phase: 'planning' });
    expect(fs.existsSync(path.join(dir, '.git'))).toBe(false);
    const state = JSON.parse(
      fs.readFileSync(path.join(dir, '.claude/workflow-state.json'), 'utf8'),
    );
    expect(state.phase).toBe('planning');
    expect(fs.existsSync(path.join(dir, 'docs/development/workflow/qa-setup.md'))).toBe(true);
  });
});

describe('WfSandbox.makeRepo 기본값과 fail-fast 가드', SANDBOX, () => {
  it('인자 생략 시 기본값은 git: false로 .git 없이 상태 파일과 절차 문서를 만든다', () => {
    const dir = makeRepo();
    expect(fs.existsSync(path.join(dir, '.git'))).toBe(false);
    const state = JSON.parse(
      fs.readFileSync(path.join(dir, '.claude/workflow-state.json'), 'utf8'),
    );
    expect(state.phase).toBe('verification');
    expect(fs.existsSync(path.join(dir, 'docs/development/workflow/qa-setup.md'))).toBe(true);
  });

  it.each([
    { label: 'checkout (git 생략)', opts: { checkout: 'main' as const }, optionName: 'checkout' },
    {
      label: 'checkout (git: false)',
      opts: { git: false, checkout: 'main' as const },
      optionName: 'checkout',
    },
    { label: 'gameChange (git 생략)', opts: { gameChange: true }, optionName: 'gameChange' },
    {
      label: 'gameChange (git: false)',
      opts: { git: false, gameChange: true },
      optionName: 'gameChange',
    },
    {
      label: 'csoApplicable (git 생략)',
      opts: { csoApplicable: true },
      optionName: 'csoApplicable',
    },
    {
      label: 'csoApplicable (git: false)',
      opts: { git: false, csoApplicable: true },
      optionName: 'csoApplicable',
    },
  ])('git: true 없이 git 전용 옵션($label)을 넘기면 임시 폴더를 만들지 않고 즉시 예외다', ({
    opts,
    optionName,
  }) => {
    const mkdtempSpy = vi.spyOn(fs, 'mkdtempSync');
    try {
      expect(() => makeRepo(opts)).toThrow(
        new RegExp(`${optionName}.*git: true|git: true.*${optionName}`),
      );
      expect(mkdtempSpy).not.toHaveBeenCalled();
    } finally {
      mkdtempSpy.mockRestore();
    }
  });

  it('gameChange: false와 csoApplicable: false는 비-git 모드에서 정상 허용한다', () => {
    const dir = makeRepo({ gameChange: false, csoApplicable: false });
    expect(fs.existsSync(path.join(dir, '.git'))).toBe(false);
    expect(fs.existsSync(path.join(dir, '.claude/workflow-state.json'))).toBe(true);
  });
});

describe('가짜 pnpm', SANDBOX, () => {
  it('exec tsc와 exec biome는 성공으로 끝난다', () => {
    const repo = makeRepo();
    expect(runFakePnpm(repo, ['exec', 'tsc', '-p', 'tsconfig.tests.json']).status).toBe(0);
    expect(runFakePnpm(repo, ['exec', 'biome', 'check', '.']).status).toBe(0);
    expect(runFakePnpm(repo, ['exec', 'biome', 'lint', '.']).status).toBe(0);
  });

  it('--outputFile이 있는 vitest 호출은 실패 0건인 결과 파일을 쓰고 성공한다', () => {
    const repo = makeRepo();
    const out = path.join(repo, 'vitest-result.json');
    const r = runFakePnpm(repo, [
      'exec',
      'vitest',
      'run',
      '--reporter=json',
      `--outputFile=${out}`,
    ]);
    expect(r.status).toBe(0);
    const result = JSON.parse(fs.readFileSync(out, 'utf8'));
    expect(result.success).toBe(true);
    expect(result.numFailedTests).toBe(0);
  });

  it('WF_SHIM_FAIL=vitest면 --outputFile이 있는 호출만 실패한다', () => {
    // 「`pass review`가 넘기기 직전 검사에서 실패하면 넘어가지 않는다」는 테스트가 QA 판정(결과 파일
    // 없이 부른다)이 아니라 통합 검사에서 막히는 것을 확인하려면, 둘이 다르게 끝나야 한다.
    const repo = makeRepo();
    const out = path.join(repo, 'vitest-result.json');
    const env = { WF_SHIM_FAIL: 'vitest' };
    const failing = runFakePnpm(repo, ['exec', 'vitest', 'run', `--outputFile=${out}`], env);
    expect(failing.status).not.toBe(0);
    expect(JSON.parse(fs.readFileSync(out, 'utf8')).success).toBe(false);

    const plain = runFakePnpm(
      repo,
      ['exec', 'vitest', 'run', 'tests/workflow/DocsHygiene.test.ts'],
      env,
    );
    expect(plain.status).toBe(0);
  });

  it('exec가 아닌 호출은 실패로 끝난다 — 지원하지 않는 명령이 조용히 통과하지 않는다', () => {
    const repo = makeRepo();
    expect(runFakePnpm(repo, ['install']).status).not.toBe(0);
  });
});

/** 공개 런타임 심볼 20개 목록 (사전순). 내부 전용 헬퍼 유출을 함께 차단한다. */
const EXPECTED_PUBLIC_EXPORTS = [
  'DELIVERED_PHASES',
  'assertPathWithinSandbox',
  'cleanupSandboxes',
  'createRepoLinkAlias',
  'git',
  'makeRepo',
  'prepareAgyGateInvocation',
  'prepareAgyThinkingGateInvocation',
  'probeDirectCommandArgvInPlatformShell',
  'runAgyGateHook',
  'runAgyHumanGateHook',
  'runAgySessionCheckHook',
  'runAgyThinkingGateHook',
  'runFakePnpm',
  'runGateHook',
  'runLinkedAgyHook',
  'runLinkedGateHook',
  'runWf',
  'runWfFromSubdir',
  'stubDoc',
];

/** `WfSandbox.ts`가 재노출해야 하는 공개 타입 12개 전수 컴파일 계약. */
type PublicTypeContract = {
  sandboxState: SandboxState;
  repoOptions: RepoOptions;
  runResult: RunResult;
  agyGateHookOptions: AgyGateHookOptions;
  allowedHumanGateEnvKey: AllowedHumanGateEnvKey;
  agyHumanGateOptions: AgyHumanGateOptions;
  agySessionCheckOptions: AgySessionCheckOptions;
  agyThinkingGateOptions: AgyThinkingGateOptions;
  linkedAgyHookName: LinkedAgyHookName;
  linkedAgyHookMode: LinkedAgyHookMode;
  linkedAgyDirectPrefix: LinkedAgyDirectPrefix;
  linkedAgyHookOptions: LinkedAgyHookOptions;
};

function linkDir(target: string, linkPath: string): void {
  fs.symlinkSync(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
}

interface LogicalSandboxFixture {
  realBase: string;
  realTmp: string;
  logicalTmp: string;
  outside: string;
  logicalSandbox: string;
  realSandbox: string;
  linkedRepo: string;
}

/**
 * `logical-tmp -> real-tmp` 디렉터리 링크를 `os.tmpdir()`로 일시 주입해
 * `logicalSandbox !== realSandbox` 환경의 실제 `makeRepo()` 샌드박스를 만든다.
 */
function withLogicalSandbox(run: (fx: LogicalSandboxFixture) => void): void {
  const realBase = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-logical-sb-'));
  const realTmp = path.join(realBase, 'real-tmp');
  const logicalTmp = path.join(realBase, 'logical-tmp');
  const outside = path.join(realBase, 'outside');
  fs.mkdirSync(realTmp, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  linkDir(realTmp, logicalTmp);

  const tmpdirSpy = vi.spyOn(os, 'tmpdir').mockReturnValue(logicalTmp);
  try {
    let linkedRepo: string;
    try {
      linkedRepo = makeRepo({ phase: 'planning', git: false });
    } finally {
      tmpdirSpy.mockRestore();
    }

    const logicalSandbox = path.dirname(linkedRepo);
    const realSandbox = fs.realpathSync.native(logicalSandbox);

    // 3중 전제 단언: 스파이 미적용·오타겟·실경로 동일 환경에서의 거짓 초록을 막는다.
    expect(path.dirname(logicalSandbox)).toBe(path.resolve(logicalTmp));
    expect(path.dirname(realSandbox)).toBe(fs.realpathSync.native(realTmp));
    expect(path.resolve(logicalSandbox)).not.toBe(realSandbox);

    run({ realBase, realTmp, logicalTmp, outside, logicalSandbox, realSandbox, linkedRepo });
  } finally {
    tmpdirSpy.mockRestore();
    cleanupSandboxes();
    fs.rmSync(realBase, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

describe('WfSandbox 파사드 공개 API 경계', () => {
  it('런타임 공개 심볼 20개만 정확히 노출하고 내부 헬퍼는 숨긴다', () => {
    expect(Object.keys(WfSandbox).sort()).toEqual(EXPECTED_PUBLIC_EXPORTS);
  });

  it('공개 타입 12개 계약이 컴파일 시점에 유지된다', () => {
    const _typeCheck: Partial<PublicTypeContract> = {};
    expect(_typeCheck).toEqual({});
  });
});

describe('WfSandbox 논리 링크 샌드박스 경계 (M3)', SANDBOX, () => {
  it('prepareAgyGateInvocation은 미생성 하위 cwd · 재호출 · 생략 기본 경로에서 실경로를 반환한다', () => {
    withLogicalSandbox(({ realSandbox, linkedRepo }) => {
      const nestedLogical = path.join(linkedRepo, '.agents', 'nested');
      const expectedNestedReal = path.join(realSandbox, 'repo', '.agents', 'nested');
      expect(fs.existsSync(nestedLogical)).toBe(false);

      const first = prepareAgyGateInvocation(linkedRepo, { cwd: nestedLogical });
      expect(first.cwd).toBe(expectedNestedReal);
      expect(fs.existsSync(expectedNestedReal)).toBe(true);
      expect(first.env.CLAUDE_PROJECT_DIR).toBe(linkedRepo);

      const second = prepareAgyGateInvocation(linkedRepo, { cwd: nestedLogical });
      expect(second.cwd).toBe(expectedNestedReal);

      const defaultCwd = prepareAgyGateInvocation(linkedRepo);
      expect(defaultCwd.cwd).toBe(path.join(realSandbox, 'repo'));
    });
  });

  it('prepareAgyGateInvocation은 외부 경로와 심볼릭 링크 뒤 .. 조합을 거부한다', () => {
    withLogicalSandbox(({ logicalTmp, outside, linkedRepo }) => {
      expect(() => prepareAgyGateInvocation(linkedRepo, { cwd: outside })).toThrow(/임시 폴더 밖/);
      expect(() =>
        prepareAgyGateInvocation(linkedRepo, {
          cwd: `${logicalTmp}${path.sep}..${path.sep}real-tmp`,
        }),
      ).toThrow(/심볼릭 링크 뒤의 \.\. 경로/);
    });
  });

  it('prepareAgyGateInvocation과 prepareAgyThinkingGateInvocation은 mkdirSync 직후 외부 링크 교체(TOCTOU)를 차단한다', () => {
    withLogicalSandbox(({ outside, realSandbox, linkedRepo }) => {
      const realMkdirSync = fs.mkdirSync.bind(fs);
      const gateTarget = path.join(linkedRepo, 'toctou-gate');
      const gateSpy = vi.spyOn(fs, 'mkdirSync').mockImplementationOnce(((target: fs.PathLike) => {
        linkDir(outside, String(target));
        return undefined;
      }) as typeof fs.mkdirSync);
      try {
        expect(() => prepareAgyGateInvocation(linkedRepo, { cwd: gateTarget })).toThrow(
          /실경로가 임시 폴더 밖/,
        );
      } finally {
        gateSpy.mockRestore();
      }

      const thinkingTarget = path.join(linkedRepo, 'toctou-thinking');
      const expectedThinkingReal = path.join(realSandbox, 'repo', 'toctou-thinking');
      const thinkingSpy = vi.spyOn(fs, 'mkdirSync').mockImplementation(((
        target: fs.PathLike,
        options?: fs.MakeDirectoryOptions,
      ) => {
        if (path.resolve(String(target)) === path.resolve(expectedThinkingReal)) {
          linkDir(outside, String(target));
          return undefined;
        }
        return realMkdirSync(target, options);
      }) as typeof fs.mkdirSync);
      try {
        expect(() =>
          prepareAgyThinkingGateInvocation(linkedRepo, { execCwd: thinkingTarget }),
        ).toThrow(/실경로가 임시 폴더 밖/);
      } finally {
        thinkingSpy.mockRestore();
      }
    });
  });

  it('prepareAgyThinkingGateInvocation은 논리 링크 샌드박스에서 cwd · tmpDir · HOME을 실경로로 해석한다', () => {
    withLogicalSandbox(({ realSandbox, linkedRepo }) => {
      const execCwdLogical = path.join(linkedRepo, '.agents-thinking');
      const expectedExecCwdReal = path.join(realSandbox, 'repo', '.agents-thinking');
      const expectedTmpReal = path.join(realSandbox, 'tmp-thinking-guard');
      const expectedHomeReal = path.join(realSandbox, 'home-thinking-guard');

      const first = prepareAgyThinkingGateInvocation(linkedRepo, { execCwd: execCwdLogical });
      expect(first.cwd).toBe(expectedExecCwdReal);
      expect(first.tmpDir).toBe(expectedTmpReal);
      expect(first.env.HOME).toBe(expectedHomeReal);
      expect(fs.existsSync(expectedExecCwdReal)).toBe(true);

      const second = prepareAgyThinkingGateInvocation(linkedRepo, { execCwd: execCwdLogical });
      expect(second.cwd).toBe(expectedExecCwdReal);
      expect(second.tmpDir).toBe(expectedTmpReal);
      expect(second.env.HOME).toBe(expectedHomeReal);
    });
  });

  it('assertPathWithinSandbox는 미생성/생성 후 실경로를 반환하고 실경로 재입력 시 논리 샌드박스 밖으로 거부한다', () => {
    withLogicalSandbox(({ logicalSandbox, realSandbox, linkedRepo }) => {
      const logicalAgents = path.join(linkedRepo, '.agents');
      const expectedRealAgents = path.join(realSandbox, 'repo', '.agents');

      const beforeCreate = assertPathWithinSandbox(logicalSandbox, logicalAgents);
      expect(beforeCreate).toBe(expectedRealAgents);

      fs.mkdirSync(beforeCreate, { recursive: true });
      const afterCreate = assertPathWithinSandbox(logicalSandbox, logicalAgents);
      expect(afterCreate).toBe(expectedRealAgents);

      // JSDoc 재검증 규약: 반환된 실경로를 논리 샌드박스에 재입력하면 정상 경로도 거부된다.
      expect(() => assertPathWithinSandbox(logicalSandbox, afterCreate)).toThrow(/임시 폴더 밖/);
    });
  });
});
