/**
 * Antigravity 생각 레벨 가드(`thinking-gate-agy.mjs`) 런타임 · CLI 입출력 · 실프로세스 회귀 테스트.
 *
 * `resolveEffectiveEvent` 우선순위, `WfSandbox` 경로 경계 회귀,
 * `readStdin`·`executeHookInvocation` 안전 실패(fail-closed),
 * 상대 `transcriptPath` 절대 경로 주입 회귀,
 * 실행 모드 3단 가드·타 훅 최우선 양보, 대표 실프로세스 E2E 스모크 7회를 검증한다.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import {
  dispatchExecutionMode,
  executeHookInvocation,
  hasCodeEvaluationArg,
  readStdin,
  resolveCliEvent,
  resolveEffectiveEvent,
  resolveExecutionMode,
  writeAllStdout,
} from '../../.agents/hooks/thinking-gate-agy.mjs';
import {
  cleanupSandboxes,
  makeRepo,
  prepareAgyThinkingGateInvocation,
  runAgyThinkingGateHook,
  runLinkedAgyHook,
} from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

interface PreToolDecision {
  decision?: string;
  reason?: string;
}

interface PreInvocationOutput {
  injectSteps?: Array<{
    systemMessage?: Record<string, unknown> & {
      systemMessage?: string;
    };
    errorMessage?: { userMessage?: string };
  }>;
  terminationBehavior?: string;
}

function parsePreTool(stdout: string): PreToolDecision | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as PreToolDecision;
}

function parsePreInvocation(stdout: string): PreInvocationOutput | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as PreInvocationOutput;
}

function cachePathFor(tmpDir: string, conversationId: string): string {
  const hash = crypto.createHash('sha256').update(conversationId).digest('hex').slice(0, 24);
  return path.join(tmpDir, 'monster-agy-thinking-guard', `${hash}.json`);
}

function writeTranscriptTokens(repo: string, name: string, usedTokens: number): string {
  const p = path.join(repo, name);
  fs.writeFileSync(
    p,
    `${JSON.stringify({ type: 'PLANNER_RESPONSE', input_tokens: usedTokens, cache_read_tokens: 0 })}\n`,
    'utf8',
  );
  return p;
}

// ---------------------------------------------------------------------------
// thinking-gate-agy.mjs — CLI 입출력 · 실행 모드 3단 가드 · WfSandbox 경계 · 실프로세스 스모크
// ---------------------------------------------------------------------------

describe('thinking-gate-agy.mjs — CLI 입출력 · 실행 모드 3단 가드 · WfSandbox 경계 · 실프로세스 스모크', () => {
  it('resolveEffectiveEvent는 CLI --event를 payload의 hookEventName보다 우선한다', () => {
    expect(
      resolveEffectiveEvent(['node', 'hook.mjs', '--event=PreInvocation'], {
        hookEventName: 'PreToolUse',
      }),
    ).toBe('PreInvocation');
    expect(
      resolveEffectiveEvent(['node', 'hook.mjs'], {
        hookEventName: 'PreToolUse',
      }),
    ).toBe('PreToolUse');
  });

  it('WfSandbox 경로 경계 회귀: 외부 execCwd/transcriptPath·tmp-thinking-guard 정션·끊어진 링크를 차단한다', () => {
    const externalDir = makeRepo({ phase: 'done', git: false });
    const sandboxRepo = makeRepo({ phase: 'planning', git: false });
    expect(() => runAgyThinkingGateHook(sandboxRepo, { execCwd: externalDir })).toThrow(
      /WfSandbox/,
    );
    expect(() =>
      runAgyThinkingGateHook(sandboxRepo, {
        transcriptPath: path.join(externalDir, 'tx.jsonl'),
      }),
    ).toThrow(/WfSandbox/);

    const linkRepo = makeRepo({ phase: 'planning', git: false });
    const linkParent = path.dirname(linkRepo);
    fs.symlinkSync(
      externalDir,
      path.join(linkParent, 'tmp-thinking-guard'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    expect(() => runAgyThinkingGateHook(linkRepo, {})).toThrow(/WfSandbox/);

    const danglingRepo = makeRepo({ phase: 'planning', git: false });
    const danglingParent = path.dirname(danglingRepo);
    const danglingTmpGuard = path.join(danglingParent, 'tmp-thinking-guard');
    const danglingTarget = path.join(danglingParent, 'does-not-exist-target');
    fs.mkdirSync(danglingTmpGuard, { recursive: true });
    fs.symlinkSync(
      danglingTarget,
      path.join(danglingTmpGuard, 'monster-agy-thinking-guard'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    expect(() => runAgyThinkingGateHook(danglingRepo, {})).toThrow(/WfSandbox/);
  });

  it('readStdin 정상/오류 및 executeHookInvocation 부분 출력 EAGAIN · stdin 오류 안전 실패(fail-closed)를 검증한다', async () => {
    const okStream = new PassThrough();
    const okPromise = readStdin(okStream);
    okStream.end('{"hello":"한글"}');
    await expect(okPromise).resolves.toBe('{"hello":"한글"}');

    const errStream = new PassThrough();
    const errPromise = readStdin(errStream);
    errStream.destroy(new Error('stdin read boom'));
    await expect(errPromise).rejects.toThrow(/stdin read boom/);

    // PreToolUse 부분 출력 후 EAGAIN → 두 번째 JSON을 붙이지 않고 예외 전파
    const toolWrites: string[] = [];
    await expect(
      executeHookInvocation({
        argv: ['node', 'thinking-gate-agy.mjs', '--event=PreToolUse'],
        readInput: async () =>
          JSON.stringify({
            hookEventName: 'PreToolUse',
            modelName: 'gemini-4-neon-medium',
            toolCall: { name: 'run_command', args: { CommandLine: 'pnpm wf approve-plan' } },
          }),
        writeStdout: (text) => {
          let first = true;
          writeAllStdout(text, (remaining) => {
            if (first) {
              first = false;
              const slice = remaining.subarray(0, 10);
              toolWrites.push(slice.toString('utf8'));
              return slice.length;
            }
            const err = new Error('EAGAIN') as NodeJS.ErrnoException;
            err.code = 'EAGAIN';
            throw err;
          });
        },
      }),
    ).rejects.toThrow(/EAGAIN/);
    expect(toolWrites).toEqual(['{"decision']);

    // stdin 오류 시 PreToolUse는 force_ask, PreInvocation은 terminate로 안전 실패
    const toolErrOut: string[] = [];
    await executeHookInvocation({
      argv: ['node', 'thinking-gate-agy.mjs', '--event=PreToolUse'],
      readInput: async () => {
        throw new Error('stdin fail');
      },
      writeStdout: (text) => toolErrOut.push(text),
    });
    expect(toolErrOut).toHaveLength(1);
    expect(parsePreTool(toolErrOut[0])?.decision).toBe('force_ask');

    const invErrOut: string[] = [];
    await executeHookInvocation({
      argv: ['node', 'thinking-gate-agy.mjs', '--event=PreInvocation'],
      readInput: async () => {
        throw new Error('stdin fail');
      },
      writeStdout: (text) => invErrOut.push(text),
    });
    expect(invErrOut).toHaveLength(1);
    expect(parsePreInvocation(invErrOut[0])?.terminationBehavior).toBe('terminate');
  });

  it('prepareAgyThinkingGateInvocation은 동일 드라이브 상대 transcriptPath와 다른 깊이의 execCwd에서 절대 경로를 주입한다', () => {
    const txRepo = makeRepo({ phase: 'done', git: false });
    const txParentCwd = path.join(txRepo, 'parent-cwd');
    const txSubDir = path.join(txRepo, 'nested', 'sub-cwd');
    fs.mkdirSync(txParentCwd, { recursive: true });
    fs.mkdirSync(txSubDir, { recursive: true });
    const txAbs = writeTranscriptTokens(txRepo, 'tx-rel.jsonl', 360_000);
    // Windows 8.3 짧은 경로와 macOS `/var`→`/private/var` 심볼릭 링크 모두에서 `process.cwd()` 기준을 실경로로 맞춘다.
    const txRealParentCwd = fs.realpathSync.native(txParentCwd);
    const txRealAbs = fs.realpathSync.native(txAbs);
    const txRealSubDir = fs.realpathSync.native(txSubDir);
    const prevCwd = process.cwd();
    try {
      process.chdir(txRealParentCwd);
      const txRel = path.relative(process.cwd(), txRealAbs);
      expect(path.isAbsolute(txRel)).toBe(false);
      expect(path.resolve(txRealSubDir, txRel)).not.toBe(path.resolve(process.cwd(), txRel));
      const prepared = prepareAgyThinkingGateInvocation(txRepo, {
        execCwd: txSubDir,
        modelName: 'gemini-4-neon-xhigh',
        conversationId: 'conv-rel-tx',
        transcriptPath: txRel,
      });
      const preparedPayload = JSON.parse(prepared.input) as { transcriptPath?: string };
      expect(preparedPayload.transcriptPath).toBe(fs.realpathSync.native(txAbs));
    } finally {
      process.chdir(prevCwd);
    }
  });

  it('실행 모드 3단 가드 · 타 훅 최우선 양보 · 이벤트별 반대 처리기 미호출 단위를 검증한다', async () => {
    expect(resolveCliEvent(['node', 'thinking-gate-agy.mjs', '--event=PreToolUse'])).toBe(
      'PreToolUse',
    );
    expect(resolveCliEvent(['node', 'thinking-gate-agy.mjs', '--event', 'PreInvocation'])).toBe(
      'PreInvocation',
    );
    expect(resolveCliEvent(['node', 'thinking-gate-agy.mjs'])).toBeNull();

    for (const args of [
      ['-e'],
      ['--eval'],
      ['--eval=1'],
      ['-pe'],
      ['-p', '1'],
      ['--print', '1'],
      ['--print=1', '1'],
    ]) {
      expect(hasCodeEvaluationArg(args), args.join(' ')).toBe(true);
    }
    for (const args of [
      ['-p', '--'],
      ['--print', '--'],
      ['--print=1', '--'],
      ['-p', '--no-warnings'],
      ['--', '-e'],
    ]) {
      expect(hasCodeEvaluationArg(args), args.join(' ')).toBe(false);
    }

    expect(
      resolveExecutionMode('file:///repo/.agents/hooks/thinking-gate-agy.mjs', {
        argv: ['node'],
        execArgv: [],
      }),
    ).toBe('imported');
    expect(
      resolveExecutionMode('file:///repo/.agents/hooks/thinking-gate-agy.mjs', {
        argv: ['node', '-'],
        execArgv: [],
      }),
    ).toBe('imported');
    expect(
      resolveExecutionMode('file:///repo/.agents/hooks/thinking-gate-agy.mjs', {
        argv: ['node', '/repo/.agents/hooks/thinking-gate-agy.mjs'],
        execArgv: ['-e', '1'],
      }),
    ).toBe('imported');
    expect(
      resolveExecutionMode('file:///repo/.agents/hooks/thinking-gate-agy.mjs', {
        argv: ['node', '/repo/.agents/hooks/thinking-gate-agy.mjs'],
        execArgv: [],
        pathApi: path.posix,
        hookFile: '/repo/.agents/hooks/thinking-gate-agy.mjs',
      }),
    ).toBe('direct');
    const makeErr = (code: string): NodeJS.ErrnoException => {
      const err = new Error(code) as NodeJS.ErrnoException;
      err.code = code;
      return err;
    };
    const modeCases: Array<{
      name: string;
      entry: string;
      realpathNative: (p: string) => string;
      realpath: (p: string) => string;
      expected: 'direct' | 'imported' | 'indeterminate';
    }> = [
      {
        name: '2단 realpathNative 일치 → direct',
        entry: '/link/thinking-gate-agy.mjs',
        realpathNative: (p) =>
          p.includes('/link/') ? '/repo/.agents/hooks/thinking-gate-agy.mjs' : p,
        realpath: () => {
          throw new Error('must not fallback');
        },
        expected: 'direct',
      },
      {
        name: '2단 realpathNative 불일치 → imported',
        entry: '/other/other-hook.mjs',
        realpathNative: (p) => p,
        realpath: () => {
          throw new Error('must not fallback');
        },
        expected: 'imported',
      },
      {
        name: '2단 EPERM → 3단 realpath 일치 → direct',
        entry: '/link/thinking-gate-agy.mjs',
        realpathNative: () => {
          throw makeErr('EPERM');
        },
        realpath: (p) => (p.includes('/link/') ? '/repo/.agents/hooks/thinking-gate-agy.mjs' : p),
        expected: 'direct',
      },
      {
        name: '2단 EPERM → 3단 realpath 불일치 → imported',
        entry: '/other/other-hook.mjs',
        realpathNative: () => {
          throw makeErr('EPERM');
        },
        realpath: (p) => p,
        expected: 'imported',
      },
      {
        name: '2·3단 모두 EPERM/ENOENT → indeterminate',
        entry: '/link/thinking-gate-agy.mjs',
        realpathNative: () => {
          throw makeErr('EPERM');
        },
        realpath: () => {
          throw makeErr('ENOENT');
        },
        expected: 'indeterminate',
      },
      {
        name: '2·3단 ENOTDIR 혼합 → indeterminate',
        entry: '/link/thinking-gate-agy.mjs',
        realpathNative: () => {
          throw makeErr('ENOTDIR');
        },
        realpath: () => {
          throw makeErr('EACCES');
        },
        expected: 'indeterminate',
      },
    ];
    for (const tc of modeCases) {
      expect(
        resolveExecutionMode('file:///repo/.agents/hooks/thinking-gate-agy.mjs', {
          argv: ['node', tc.entry],
          execArgv: [],
          pathApi: path.posix,
          hookFile: '/repo/.agents/hooks/thinking-gate-agy.mjs',
          realpathNative: tc.realpathNative,
          realpath: tc.realpath,
        }),
        tc.name,
      ).toBe(tc.expected);
    }
    expect(
      resolveExecutionMode('not-a-file-url', {
        argv: ['node', '/link/thinking-gate-agy.mjs'],
        execArgv: [],
      }),
    ).toBe('indeterminate');

    // dispatchExecutionMode 우선순위
    const counts = { main: 0, tool: 0, inv: 0 };
    const handlers = {
      runMain: () => {
        counts.main += 1;
      },
      onIndeterminatePreToolUse: () => {
        counts.tool += 1;
      },
      onIndeterminatePreInvocation: () => {
        counts.inv += 1;
      },
    };
    await dispatchExecutionMode('direct', handlers);
    expect(counts).toEqual({ main: 1, tool: 0, inv: 0 });
    await dispatchExecutionMode('imported', handlers);
    expect(counts).toEqual({ main: 1, tool: 0, inv: 0 });
    // ① 알려진 타 훅 + --event 혼입 → 최우선 양보
    await dispatchExecutionMode('indeterminate', {
      ...handlers,
      argv: ['node', 'C:\\repo\\.agents\\hooks\\HUMAN-GATES-AGY.MJS', '--event=PreToolUse'],
      hookFile: 'C:\\repo\\.agents\\hooks\\thinking-gate-agy.mjs',
      platform: 'win32',
    });
    await dispatchExecutionMode('indeterminate', {
      ...handlers,
      argv: ['node', '/repo/.agents/hooks/session-check-agy.mjs', '--event=PreInvocation'],
      hookFile: '/repo/.agents/hooks/thinking-gate-agy.mjs',
      platform: 'linux',
    });
    expect(counts).toEqual({ main: 1, tool: 0, inv: 0 });
    // ② 명시적 CLI 이벤트 차단 — 이벤트별 호출 직후 반대 처리기 미호출 단언 (I4)
    await dispatchExecutionMode('indeterminate', {
      ...handlers,
      argv: ['node', '/unknown/entry.mjs', '--event=PreToolUse'],
      hookFile: '/repo/.agents/hooks/thinking-gate-agy.mjs',
      platform: 'linux',
    });
    expect(counts).toEqual({ main: 1, tool: 1, inv: 0 });
    await dispatchExecutionMode('indeterminate', {
      ...handlers,
      argv: ['node', '/unknown/entry.mjs', '--event=PreInvocation'],
      hookFile: '/repo/.agents/hooks/thinking-gate-agy.mjs',
      platform: 'linux',
    });
    expect(counts).toEqual({ main: 1, tool: 1, inv: 1 });
    // ③ --event 없음 + 동일 파일명(Windows 대소문자 무시) → 차단, 미등록 타 엔트리 → 양보
    await dispatchExecutionMode('indeterminate', {
      ...handlers,
      argv: ['node', 'C:\\link\\THINKING-GATE-AGY.MJS'],
      hookFile: 'C:\\repo\\.agents\\hooks\\thinking-gate-agy.mjs',
      platform: 'win32',
    });
    expect(counts).toEqual({ main: 1, tool: 1, inv: 2 });
    await dispatchExecutionMode('indeterminate', {
      ...handlers,
      argv: ['node', '/repo/.agents/hooks/other-hook.mjs'],
      hookFile: '/repo/.agents/hooks/thinking-gate-agy.mjs',
      platform: 'linux',
    });
    expect(counts).toEqual({ main: 1, tool: 1, inv: 2 });
  });

  it('대표 실프로세스 E2E 스모크 7회: .agents/ 배선 · 링크 직접 실행 · -e/-p import 격리를 검증한다', () => {
    // 스모크 1: .agents/ execCwd, done + XHigh + 기획시작 + 구버전 캐시 + 25% 트랜스크립트
    const repo1 = makeRepo({ phase: 'done', git: false });
    const agentsDir1 = path.join(repo1, '.agents');
    fs.mkdirSync(agentsDir1, { recursive: true });
    const conv1 = 'conv-smoke-1';
    const smoke1Tmp = path.join(path.dirname(repo1), 'tmp-thinking-guard');
    const smoke1Cache = cachePathFor(smoke1Tmp, conv1);
    fs.mkdirSync(path.dirname(smoke1Cache), { recursive: true });
    fs.writeFileSync(
      smoke1Cache,
      JSON.stringify({ phase: 'planning', effort: 'xhigh', contextBand: 35 }),
      'utf8',
    );
    const tx1 = writeTranscriptTokens(repo1, 'tx-smoke-1.jsonl', 260_000);
    const s1 = runAgyThinkingGateHook(repo1, {
      execCwd: agentsDir1,
      modelName: 'gemini-4-neon-xhigh',
      conversationId: conv1,
      lastUserInput: '기획시작',
      invocationNum: 0,
      transcriptPath: tx1,
    });
    expect(s1.status).toBe(0);
    expect(s1.stderr).toBe('');
    const s1Sys =
      parsePreInvocation(s1.stdout)?.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
    expect(s1Sys).toContain('<hook-banner>');
    expect(s1Sys).toContain('[!NOTE]');
    expect(s1Sys).toContain('[hook-action');
    expect(s1Sys).not.toContain('done');
    expect(JSON.parse(fs.readFileSync(smoke1Cache, 'utf8'))).toEqual({
      v: 2,
      phase: null,
      effort: null,
      contextBand: 25,
    });

    // 스모크 2: PreToolUse, .agents/ execCwd, pnpm wf approve-plan, medium
    const repo2 = makeRepo({ phase: 'planning', git: false });
    const agentsDir2 = path.join(repo2, '.agents');
    fs.mkdirSync(agentsDir2, { recursive: true });
    const s2 = runAgyThinkingGateHook(repo2, {
      hookEventName: 'PreToolUse',
      execCwd: agentsDir2,
      commandLine: 'pnpm wf approve-plan',
      modelName: 'gemini-4-neon-medium',
    });
    expect(s2.status).toBe(0);
    expect(s2.stderr).toBe('');
    const s2Out = parsePreTool(s2.stdout);
    expect(s2Out?.decision).toBe('deny');
    expect(s2Out?.reason).toContain('qa-setup');
    expect(s2Out?.reason).toContain('high');
    expect(s2Out?.reason).toContain('gemini-4-neon-medium');

    // 스모크 3: 링크 직접 실행 (PreInvocation)
    const s3 = runLinkedAgyHook(repo2, 'thinking-gate-agy', 'direct', {
      thinking: { hookEventName: 'PreInvocation', modelName: 'gemini-4-neon-medium' },
    });
    expect(s3.status).toBe(0);
    expect(s3.stderr).toBe('');
    const s3Out = parsePreInvocation(s3.stdout);
    expect(s3Out?.terminationBehavior).toBe('terminate');
    const s3Msg = s3Out?.injectSteps?.[0]?.errorMessage?.userMessage ?? '';
    expect(s3Msg).toContain('planning 단계');
    expect(s3Msg).toContain('최소 생각 레벨 미달');
    expect(s3Msg).toContain('xhigh');
    expect(s3Msg).not.toContain('indeterminate');

    // 스모크 4: 링크 직접 실행 -p -- (PreToolUse, C1)
    const s4 = runLinkedAgyHook(repo2, 'thinking-gate-agy', 'direct', {
      directPrefix: 'short-print-dashdash',
      thinking: {
        hookEventName: 'PreToolUse',
        commandLine: 'pnpm wf approve-plan',
        modelName: 'gemini-4-neon-medium',
      },
    });
    expect(s4.status).toBe(0);
    expect(s4.stderr).toBe('');
    const s4Out = parsePreTool(s4.stdout);
    expect(s4Out?.decision).toBe('deny');
    expect(s4Out?.reason).toContain('qa-setup');
    expect(s4Out?.reason).toContain('high');
    expect(s4Out?.reason).not.toContain('indeterminate');

    // 스모크 5: 링크 직접 실행 --print -- (PreInvocation, C1)
    const s5 = runLinkedAgyHook(repo2, 'thinking-gate-agy', 'direct', {
      directPrefix: 'long-print-dashdash',
      thinking: { hookEventName: 'PreInvocation', modelName: 'gemini-4-neon-medium' },
    });
    expect(s5.status).toBe(0);
    expect(s5.stderr).toBe('');
    const s5Out = parsePreInvocation(s5.stdout);
    expect(s5Out?.terminationBehavior).toBe('terminate');
    const s5Msg = s5Out?.injectSteps?.[0]?.errorMessage?.userMessage ?? '';
    expect(s5Msg).toContain('planning 단계');
    expect(s5Msg).toContain('xhigh');
    expect(s5Msg).not.toContain('indeterminate');

    // 스모크 6: -e 링크 import
    const sentinel = JSON.stringify({ sentinel: 'thinking-import-intact' });
    const s6 = runLinkedAgyHook(repo2, 'thinking-gate-agy', 'import-eval', {
      stdinInput: sentinel,
    });
    expect(s6.status).toBe(0);
    expect(s6.stderr).toBe('');
    const s6Parsed = JSON.parse(s6.stdout) as { exports: Record<string, string>; stdin: string };
    expect(s6Parsed.stdin).toBe(sentinel);
    expect(s6Parsed.exports.evaluatePreInvocation).toBe('function');
    expect(s6Parsed.exports.commitPreInvocation).toBe('function');
    expect(s6Parsed.exports.resolveExecutionMode).toBe('function');

    // 스모크 7: -p 링크 import (정확히 2줄)
    const s7 = runLinkedAgyHook(repo2, 'thinking-gate-agy', 'import-print', {
      stdinInput: sentinel,
    });
    expect(s7.status).toBe(0);
    expect(s7.stderr).toBe('');
    const s7Lines = s7.stdout.trim().split(/\r?\n/);
    expect(s7Lines).toHaveLength(2);
    expect(s7Lines).toContain('AGY_PRINT_IMPORT_OK');
    const s7JsonLine = s7Lines.find((line) => line !== 'AGY_PRINT_IMPORT_OK') ?? '{}';
    const s7Parsed = JSON.parse(s7JsonLine) as { exports: Record<string, string>; stdin: string };
    expect(s7Parsed.stdin).toBe(sentinel);
    expect(s7Parsed.exports.evaluatePreInvocation).toBe('function');
    expect(s7Parsed.exports.dispatchExecutionMode).toBe('function');
  });
});
