import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  extractLockPid,
  extractSourceStatusLine,
  isDirectExecution,
  parseCliArgs,
  resolveBunBin,
  stopGbrainServe,
  summarizeSyncOutput,
  syncGbrain,
  validateSourceName,
} from '../../.claude/lib/gbrain-sync.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

describe('resolveBunBin — Windows·POSIX bun 실행 파일 경로 해석', () => {
  it('Windows에서 PATH의 bun.exe를 최우선으로 찾는다', () => {
    const existing = new Set(['C:\\Tools\\bun\\bun.exe']);
    const bin = resolveBunBin({
      homeDir: 'C:\\Users\\tester',
      envPath: 'C:\\Windows\\System32;C:\\Tools\\bun',
      platform: 'win32',
      existsSync: (p: string) => existing.has(p),
    });
    expect(bin).toBe('C:\\Tools\\bun\\bun.exe');
  });

  it('Windows npm 설치 환경(bun.cmd만 존재)에서 인접 node_modules/bun/bin/bun.exe를 찾는다', () => {
    const existing = new Set([
      'C:\\Users\\tester\\AppData\\Roaming\\npm\\bun.cmd',
      'C:\\Users\\tester\\AppData\\Roaming\\npm\\node_modules\\bun\\bin\\bun.exe',
    ]);
    const bin = resolveBunBin({
      homeDir: 'C:\\Users\\tester',
      envPath: '"C:\\Users\\tester\\AppData\\Roaming\\npm"',
      platform: 'win32',
      existsSync: (p: string) => existing.has(p),
    });
    expect(bin).toBe('C:\\Users\\tester\\AppData\\Roaming\\npm\\node_modules\\bun\\bin\\bun.exe');
  });

  it('Windows에서 PATH에 없으면 ~/.bun/bin/bun.exe로 폴백한다', () => {
    const existing = new Set(['C:\\Users\\tester\\.bun\\bin\\bun.exe']);
    const bin = resolveBunBin({
      homeDir: 'C:\\Users\\tester',
      envPath: 'C:\\Windows\\System32',
      platform: 'win32',
      existsSync: (p: string) => existing.has(p),
    });
    expect(bin).toBe('C:\\Users\\tester\\.bun\\bin\\bun.exe');
  });

  it('POSIX에서 PATH 또는 ~/.bun/bin/bun을 찾고, 없으면 bun을 반환한다', () => {
    const existing = new Set(['/Users/tester/.bun/bin/bun']);
    expect(
      resolveBunBin({
        homeDir: '/Users/tester',
        envPath: '/usr/bin:/usr/local/bin',
        platform: 'darwin',
        existsSync: (p: string) => existing.has(p),
      }),
    ).toBe('/Users/tester/.bun/bin/bun');

    expect(
      resolveBunBin({
        homeDir: '/Users/tester',
        envPath: '/usr/bin',
        platform: 'darwin',
        existsSync: () => false,
      }),
    ).toBe('bun');
  });
});

describe('extractLockPid — gbrain serve 잠금 메시지 파싱', () => {
  it('표준 gbrain serve MCP 잠금 메시지에서 PID를 추출한다', () => {
    const msg =
      "GBrain's local database is already open through `gbrain serve` (MCP, PID 9268). This brain uses PGLite.";
    expect(extractLockPid(msg)).toBe(9268);
  });

  it('멀티라인 출력 안의 잠금 메시지에서도 PID를 추출한다', () => {
    const msg = [
      '[sync-watchdog] hard deadline armed: 3600s',
      "GBrain's local database is already open through `gbrain serve` (MCP, PID 19148).",
      'Stop `gbrain serve`, then retry.',
    ].join('\n');
    expect(extractLockPid(msg)).toBe(19148);
  });

  it.each([
    [
      'gbrain sync 잠금(비-serve)',
      'database is already open through `gbrain sync` (CLI, PID 1234)',
    ],
    ['일반 오류 메시지', 'Error: Ollama connection refused on 127.0.0.1:11434'],
    ['PID 0', 'already open through `gbrain serve` (MCP, PID 0)'],
    ['PID 1(init)', 'already open through `gbrain serve` (MCP, PID 1)'],
    ['음수 PID', 'already open through `gbrain serve` (MCP, PID -42)'],
    ['비숫자 PID', 'already open through `gbrain serve` (MCP, PID abc)'],
  ])('%s 는 null을 반환한다', (_label: string, input: string) => {
    expect(extractLockPid(input)).toBeNull();
  });
});

describe('validateSourceName & parseCliArgs — 입력 검증', () => {
  it.each(['monster', 'my-repo_1', 'A123'])('정상 소스명 %s 를 허용한다', (name: string) => {
    expect(validateSourceName(name)).toBe(true);
  });

  it.each([
    '',
    '-monster',
    '--help',
    '--strategy',
    'mon ster',
    'monster;rm -rf /',
    '../monster',
    'monster`whoami`',
    'a'.repeat(65),
  ])('위험하거나 잘못된 소스명 %j 를 거부한다', (name: string) => {
    expect(validateSourceName(name)).toBe(false);
  });

  it('기본 인자는 source="monster", dryRun=false, help=false 다', () => {
    expect(parseCliArgs([])).toEqual({
      ok: true,
      source: 'monster',
      dryRun: false,
      help: false,
    });
  });

  it('--source와 --dry-run을 정상 파싱한다', () => {
    expect(parseCliArgs(['--source', 'demo_1', '--dry-run'])).toEqual({
      ok: true,
      source: 'demo_1',
      dryRun: true,
      help: false,
    });
  });

  it('알 수 없는 플래그나 누락된 --source 값을 거부한다', () => {
    expect(parseCliArgs(['--unknown']).ok).toBe(false);
    expect(parseCliArgs(['--source']).ok).toBe(false);
    expect(parseCliArgs(['--source', 'bad;cmd']).ok).toBe(false);
  });
});

describe('stopGbrainServe — 안전한 PID 종료 및 락 교차 검증', () => {
  it('SIGTERM으로 즉시 종료되면 SIGKILL을 보내지 않는다', () => {
    let alive = true;
    const signals: Array<NodeJS.Signals | 0> = [];
    const kill = (pid: number, sig: NodeJS.Signals | 0) => {
      expect(pid).toBe(9268);
      signals.push(sig);
      if (sig === 'SIGTERM') {
        alive = false;
        return;
      }
      if (sig === 0 && !alive) {
        throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
      }
    };

    const res = stopGbrainServe(9268, {
      kill,
      sleep: () => {},
      readLock: () => JSON.stringify({ pid: 9268, subcommand: 'serve' }),
      selfPid: 1000,
      parentPid: 999,
    });

    expect(res).toEqual({ ok: true, signal: 'SIGTERM' });
    expect(signals).not.toContain('SIGKILL');
  });

  it('SIGTERM 뒤에도 살아 있으면 SIGKILL로 폴백하고 마지막 틱 종료까지 정상 감지한다', () => {
    let sigkillPolls = 0;
    let sigkillSent = false;
    const signals: Array<NodeJS.Signals | 0> = [];
    const kill = (_pid: number, sig: NodeJS.Signals | 0) => {
      signals.push(sig);
      if (sig === 'SIGKILL') {
        sigkillSent = true;
        return;
      }
      if (sig === 0 && sigkillSent) {
        sigkillPolls++;
        // 10번째 sleep(100) 직후인 11번째 확인에서 종료됨을 시뮬레이션
        if (sigkillPolls === 11) {
          throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
        }
      }
    };

    const res = stopGbrainServe(9268, {
      kill,
      sleep: () => {},
      readLock: () => JSON.stringify({ pid: 9268, subcommand: 'serve' }),
      selfPid: 1000,
      parentPid: 999,
    });

    expect(res).toEqual({ ok: true, signal: 'SIGKILL' });
    expect(signals).toContain('SIGTERM');
    expect(signals).toContain('SIGKILL');
  });

  it('이미 종료된 프로세스(ESRCH)는 정상 처리한다', () => {
    const kill = () => {
      throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
    };
    const res = stopGbrainServe(9268, {
      kill,
      sleep: () => {},
      readLock: () => null,
      selfPid: 1000,
      parentPid: 999,
    });
    expect(res).toEqual({ ok: true, signal: 'ALREADY_EXITED' });
  });

  it('권한 부족(EPERM)은 실패로 반환한다', () => {
    const kill = () => {
      throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
    };
    const res = stopGbrainServe(9268, {
      kill,
      sleep: () => {},
      readLock: () => null,
      selfPid: 1000,
      parentPid: 999,
    });
    expect(res.ok).toBe(false);
  });

  it('pid <= 1, 자기 자신, 부모 프로세스 종료를 차단한다', () => {
    const kill = vi.fn();
    for (const badPid of [0, 1, -5, 1000, 999]) {
      const res = stopGbrainServe(badPid, {
        kill,
        sleep: () => {},
        readLock: () => null,
        selfPid: 1000,
        parentPid: 999,
      });
      expect(res.ok).toBe(false);
    }
    expect(kill).not.toHaveBeenCalled();
  });

  it('락 파일(JSON·단순 숫자 PID·손상 JSON) 검증 실패 시 종료를 거부한다', () => {
    const kill = vi.fn();
    const cases = [
      JSON.stringify({ pid: 7777, subcommand: 'serve' }),
      JSON.stringify({ pid: 9268, subcommand: 'sync' }),
      '7777\n',
      '{broken json',
    ];
    for (const lockRaw of cases) {
      const res = stopGbrainServe(9268, {
        kill,
        sleep: () => {},
        readLock: () => lockRaw,
        selfPid: 1000,
        parentPid: 999,
      });
      expect(res.ok).toBe(false);
    }
    expect(kill).not.toHaveBeenCalled();
  });

  it('단순 숫자 PID 락 파일이 일치하면 정상 종료한다', () => {
    const kill = (_pid: number, sig: NodeJS.Signals | 0) => {
      if (sig === 0) throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
    };
    const res = stopGbrainServe(9268, {
      kill,
      sleep: () => {},
      readLock: () => '9268\n',
      selfPid: 1000,
      parentPid: 999,
    });
    expect(res).toEqual({ ok: true, signal: 'SIGTERM' });
  });
});

describe('summarizeSyncOutput & extractSourceStatusLine — 출력 압축 및 폴백', () => {
  it('진행률과 content-sanity 경고가 섞인 sync 출력을 1줄로 요약한다', () => {
    const raw = [
      '[import.files] 1/311 (0%) imported=1 skipped=0 errors=0',
      '[gbrain] content-sanity warn: docs/qa/blender-3d-gate-test (103048 bytes)',
      'Import complete (36.2s):',
      '  33 pages imported',
      '  278 pages skipped (278 unchanged, 0 errors)',
      '  442 chunks created',
      'First sync complete. Checkpoint: 27b39eaf',
      '  33 file(s) imported, 442 chunks, 33 pages embedded',
    ].join('\n');

    const line = summarizeSyncOutput('docs', raw);
    expect(line).toContain('docs:');
    expect(line).toContain('33 imported');
    expect(line).toContain('278 skipped');
    expect(line).toContain('442 chunks');
    expect(line).toContain('checkpoint 27b39eaf');
    expect(line).not.toContain('content-sanity');
  });

  it('sync 출력 포맷이 바뀌면 마지막 비어 있지 않은 2줄로 폴백하고, 빈 출력은 done을 반환한다', () => {
    const custom = 'line one\nline two\nfinal summary line\n\n';
    expect(summarizeSyncOutput('code', custom)).toBe(
      '[gbrain-sync] code: line two | final summary line',
    );
    expect(summarizeSyncOutput('code', '   \n\n  ')).toBe('[gbrain-sync] code: done');
  });

  it('sources status 출력에서 대상 소스 행만 추출하고, 특수문자·미일치 시 안전하게 처리한다', () => {
    const raw = [
      'SOURCES — health',
      '  SOURCE                LAG       EMBED    BACKFILL   FAILS   QUEUE      PAGES  LAST SYNC',
      '  default               never     100%     idle       0       0              0  never',
      '  monster-2             10s       100%     idle       0       0             12  2026-12-02 09:30:00',
      '  monster               36s       100%     idle       0       0            530  2026-12-02 09:38:13',
    ].join('\n');

    const line = extractSourceStatusLine('monster', raw);
    expect(line).toContain('monster');
    expect(line).not.toContain('monster-2');
    expect(line).toContain('530');
    expect(line).toContain('100%');

    // 정규식 메타문자가 들어와도 예외나 오매칭 없이 null을 반환한다.
    expect(extractSourceStatusLine('.*', raw)).toBeNull();
    expect(extractSourceStatusLine('[monster', raw)).toBeNull();
    expect(extractSourceStatusLine('missing_source', raw)).toBeNull();
  });
});

describe('syncGbrain — 통합 흐름 및 fail-closed', () => {
  it('gbrain cli.ts가 없으면 미설치 안내 후 exitCode 0으로 건너뛴다', () => {
    const spawn = vi.fn();
    const res = syncGbrain({
      homeDir: '/fake/home',
      existsSync: () => false,
      spawn,
    });
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain('미설치');
    expect(spawn).not.toHaveBeenCalled();
  });

  it('--dry-run은 외부 프로세스를 실행하지 않고 예정 단계만 출력한다', () => {
    const spawn = vi.fn();
    const res = syncGbrain({
      dryRun: true,
      homeDir: '/fake/home',
      bunBin: '/usr/bin/bun',
      existsSync: () => true,
      spawn,
    });
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain('dry-run');
    expect(res.stdout).toContain('/usr/bin/bun');
    expect(spawn).not.toHaveBeenCalled();
  });

  it('정상 경로에서 shell:false·gbrain cwd로 문서 → 코드 → status 3단계를 호출하고 요약 출력한다', () => {
    const calls: Array<{ cmd: string; args: string[]; shell: unknown; cwd?: string }> = [];
    const spawn = (cmd: string, args: string[], opts: { shell?: boolean; cwd?: string }) => {
      calls.push({ cmd, args, shell: opts.shell, cwd: opts.cwd });
      if (args.includes('status')) {
        return {
          status: 0,
          stdout: '  monster  10s  100%  idle  0  0  530  2026-12-02 10:00:00\n',
          stderr: '',
        };
      }
      if (args.includes('code')) {
        return {
          status: 0,
          stdout:
            '  7 pages imported\n  210 pages skipped\n  56 chunks created\nCheckpoint: 27b39eaf\n',
          stderr: '',
        };
      }
      return {
        status: 0,
        stdout:
          '  33 pages imported\n  278 pages skipped\n  442 chunks created\nCheckpoint: 27b39eaf\n',
        stderr: '',
      };
    };

    const res = syncGbrain({
      homeDir: '/fake/home',
      bunBin: '/fake/bun.exe',
      existsSync: () => true,
      spawn,
      getHeadSha: () => '27b39ea',
    });

    expect(res.exitCode).toBe(0);
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      expect(c.cmd).toBe('/fake/bun.exe');
      expect(c.shell).toBe(false);
      expect(c.cwd).toBe(path.join('/fake/home', 'gbrain'));
    }
    expect(calls[0].args).toContain('--full');
    expect(calls[0].args).not.toContain('code');
    expect(calls[1].args).toContain('code');
    expect(calls[1].args).toContain('--full');
    expect(calls[2].args).toContain('status');
    expect(res.stdout).toContain('docs: 33 imported');
    expect(res.stdout).toContain('code: 7 imported');
    expect(res.stdout).toContain('monster');
    expect(res.stdout).toContain('27b39ea');
  });

  it('문서·코드 각 단계에서 재잠금이 발생하면 PID 종료 후 자동 재시도하고 /mcp 안내를 출력한다', () => {
    let docsAttempts = 0;
    let codeAttempts = 0;
    const killed: number[] = [];

    const spawn = (_cmd: string, args: string[]) => {
      if (args.includes('status')) {
        return {
          status: 0,
          stdout: '  monster  5s  100%  idle  0  0  530  2026-12-02 10:00:00\n',
          stderr: '',
        };
      }
      if (args.includes('code')) {
        codeAttempts++;
        if (codeAttempts === 1) {
          return {
            status: 1,
            stdout: '',
            stderr: 'already open through `gbrain serve` (MCP, PID 19148).',
          };
        }
        return {
          status: 0,
          stdout:
            '  1 pages imported\n  216 pages skipped\n  4 chunks created\nCheckpoint: abc1234\n',
          stderr: '',
        };
      }
      docsAttempts++;
      if (docsAttempts === 1) {
        return {
          status: 1,
          stdout: '',
          stderr: 'already open through `gbrain serve` (MCP, PID 9268).',
        };
      }
      return {
        status: 0,
        stdout:
          '  2 pages imported\n  309 pages skipped\n  8 chunks created\nCheckpoint: abc1234\n',
        stderr: '',
      };
    };

    const kill = (pid: number, sig: NodeJS.Signals | 0) => {
      if (sig === 'SIGTERM') {
        killed.push(pid);
        return;
      }
      if (sig === 0) {
        throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
      }
    };

    const res = syncGbrain({
      homeDir: '/fake/home',
      bunBin: '/fake/bun',
      existsSync: () => true,
      spawn,
      kill,
      sleep: () => {},
      readLock: () => null,
      getHeadSha: () => 'abc1234',
    });

    expect(res.exitCode).toBe(0);
    expect(killed).toEqual([9268, 19148]);
    expect(res.stoppedPids).toEqual([9268, 19148]);
    expect(res.stdout).toContain('/mcp');
  });

  it('비잠금 오류·bun ENOENT·ETIMEDOUT·재시도 초과·선두 하이픈 소스는 비0으로 실패한다', () => {
    const badSource = syncGbrain({ source: '--help' });
    expect(badSource.exitCode).toBe(1);

    const enoent = syncGbrain({
      homeDir: '/fake/home',
      bunBin: 'bun',
      existsSync: () => true,
      spawn: () => ({
        status: null,
        stdout: '',
        stderr: '',
        error: Object.assign(new Error('spawn bun ENOENT'), { code: 'ENOENT' }),
      }),
    });
    expect(enoent.exitCode).toBe(1);
    expect(enoent.stderr).toContain('bun 설치·경로 확인 필요');

    const timeoutErr = syncGbrain({
      homeDir: '/fake/home',
      bunBin: 'bun',
      existsSync: () => true,
      spawn: () => ({
        status: null,
        stdout: '',
        stderr: '',
        error: Object.assign(new Error('spawnSync ETIMEDOUT'), { code: 'ETIMEDOUT' }),
      }),
    });
    expect(timeoutErr.exitCode).toBe(1);
    expect(timeoutErr.stderr).not.toContain('bun 설치·경로 확인 필요');

    const ollamaErr = syncGbrain({
      homeDir: '/fake/home',
      bunBin: 'bun',
      existsSync: () => true,
      spawn: () => ({
        status: 1,
        stdout: '',
        stderr: 'Ollama connection refused',
      }),
    });
    expect(ollamaErr.exitCode).toBe(1);
    expect(ollamaErr.stderr).toContain('Ollama connection refused');

    const retryExhausted = syncGbrain({
      homeDir: '/fake/home',
      bunBin: 'bun',
      existsSync: () => true,
      spawn: () => ({
        status: 1,
        stdout: '',
        stderr: 'already open through `gbrain serve` (MCP, PID 9268).',
      }),
      kill: (_pid, sig) => {
        if (sig === 0) throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
      },
      sleep: () => {},
      readLock: () => null,
      maxLockRetries: 2,
    });
    expect(retryExhausted.exitCode).toBe(1);
    expect(retryExhausted.stderr).toContain('9268');
  });
});

describe('isDirectExecution — CLI 직접 실행 판별 및 EPERM 폴백', () => {
  const scriptPath = path.join(ROOT, '.claude', 'lib', 'gbrain-sync.mjs');

  it('경로가 직접 일치하면 realpathSync.native가 EPERM이어도 true를 반환한다', () => {
    const throwingRealpath = () => {
      throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
    };
    expect(
      isDirectExecution({
        argv1: scriptPath,
        execArgv: [],
        selfPath: scriptPath,
        realpathNative: throwingRealpath,
        realpath: throwingRealpath,
      }),
    ).toBe(true);
  });

  it('심볼릭 링크 경로에서 realpathNative가 실패해도 realpath 폴백으로 일치시킨다', () => {
    const linkPath = path.join(ROOT, '.claude', 'lib', 'gbrain-sync-link.mjs');
    expect(
      isDirectExecution({
        argv1: linkPath,
        execArgv: [],
        selfPath: scriptPath,
        realpathNative: () => {
          throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
        },
        realpath: () => scriptPath,
      }),
    ).toBe(true);
  });

  it('-e/--eval/-p/--print 실행이나 argv1="-"는 false를 반환한다', () => {
    expect(
      isDirectExecution({ argv1: scriptPath, execArgv: ['-e', '1'], selfPath: scriptPath }),
    ).toBe(false);
    expect(
      isDirectExecution({ argv1: scriptPath, execArgv: ['--eval=1'], selfPath: scriptPath }),
    ).toBe(false);
    expect(isDirectExecution({ argv1: '-', execArgv: [], selfPath: scriptPath })).toBe(false);
  });
});

describe('GEMINI.md 샌드박스 라우팅 및 gbrain-sync 정합', () => {
  it('GEMINI.md에 샌드박스 라우팅 규칙과 gbrain-sync.mjs 안내가 들어 있고 24,000B 상한 이내다', () => {
    const gemini = fs.readFileSync(path.join(ROOT, 'GEMINI.md'), 'utf8');
    const claude = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
    expect(gemini).toContain('BypassSandbox: true');
    expect(gemini).toContain('node .claude/workflow.mjs');
    expect(gemini).toContain('node .claude/lib/gbrain-sync.mjs');
    const expanded = gemini.replace(/@\[[^\]]*\]\(CLAUDE\.md\)/, claude);
    expect(Buffer.byteLength(expanded, 'utf8')).toBeLessThanOrEqual(24_000);
  });
});
