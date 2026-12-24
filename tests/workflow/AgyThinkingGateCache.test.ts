/**
 * Antigravity 생각 레벨 가드(`thinking-gate-agy.mjs`) 캐시 · 커밋 · 예외/비신뢰 경계 회귀 테스트.
 *
 * `v: 2` 캐시 초기화·하락 커밋·심각도순 정렬, `writeAllStdout` UTF-8 전체 출력 완료,
 * `commitPreInvocation` `EPIPE` 원본 보존, `resolveCachePath` 경로 격리,
 * `writeCache` 배타적 임시 파일 소유권, `readCache`·비신뢰 `payload` 격리를
 * 자식 프로세스 기동 없이 순수 함수 단위로 검증한다.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  commitPreInvocation,
  evaluatePreInvocation,
  readCache,
  resolveCachePath,
  writeAllStdout,
  writeCache,
} from '../../.agents/hooks/thinking-gate-agy.mjs';
import { cleanupSandboxes, makeRepo } from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

interface PreInvocationOutput {
  injectSteps?: Array<{
    systemMessage?: { systemMessage?: string };
    errorMessage?: { userMessage?: string };
  }>;
}

interface PreInvOpts {
  modelName?: string;
  conversationId?: string;
  invocationNum?: number;
  lastUserInput?: unknown;
  transcriptPath?: string;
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

function isolatedTmpDir(repo: string): string {
  const tmpDir = path.join(path.dirname(repo), 'tmp-thinking-guard-unit');
  fs.mkdirSync(tmpDir, { recursive: true });
  return tmpDir;
}

function makePreInvocationPayload(repo: string, opts: PreInvOpts = {}): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    hookEventName: 'PreInvocation',
    workspacePaths: [repo],
    cwd: repo,
  };
  for (const [k, v] of Object.entries(opts)) {
    if (v !== undefined) payload[k] = v;
  }
  return payload;
}

function systemMessageOf(out: PreInvocationOutput | null | undefined): string {
  return out?.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
}

function readJson(filePath: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
}

function runUnitPreInvocation(
  repo: string,
  tmpDir: string,
  opts: PreInvOpts = {},
): PreInvocationOutput | null {
  const evaluation = evaluatePreInvocation(makePreInvocationPayload(repo, opts), { tmpDir });
  commitPreInvocation(evaluation, { writeStdout: () => {} });
  return evaluation.output;
}

// ---------------------------------------------------------------------------
// thinking-gate-agy.mjs — v: 2 캐시 라이프사이클 · 출력 커밋 · 예외/비신뢰 경계
// ---------------------------------------------------------------------------

describe('thinking-gate-agy.mjs — v: 2 캐시 라이프사이클 · 출력 커밋 · 예외/비신뢰 경계', () => {
  it('구버전 캐시 초기화·평가 직후 파일 불변·무컨텍스트/unrestricted 무출력 초기화·하락 커밋·심각도순 정렬을 검증한다', () => {
    const repo = makeRepo({ phase: 'done', git: false });
    const tmpDir = isolatedTmpDir(repo);
    const convId = 'conv-cache-v2';
    const cacheFile = cachePathFor(tmpDir, convId);
    const legacyJson = JSON.stringify({ phase: 'planning', effort: 'xhigh', contextBand: 35 });
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, legacyJson, 'utf8');

    // 1) 구버전 캐시에서 첫 승인 턴(done + XHigh + 기획시작) + 25% 도달 → 평가 직후 파일 불변(I5)
    const tx25 = writeTranscriptTokens(repo, 'tx25.jsonl', 260_000);
    const ev0 = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: convId,
        lastUserInput: '기획시작',
        invocationNum: 0,
        transcriptPath: tx25,
      }),
      { tmpDir },
    );
    // 커밋 전에는 실제 파일이 그대로 유지되어야 한다.
    expect(fs.readFileSync(cacheFile, 'utf8')).toBe(legacyJson);
    commitPreInvocation(ev0, { writeStdout: () => {} });
    const sys0 = systemMessageOf(ev0.output);
    expect(sys0).toContain('<hook-banner>');
    expect(sys0).toContain('[!NOTE]');
    expect(sys0).toContain('[hook-action');
    expect(sys0).not.toContain('done');
    expect(readJson(cacheFile)).toEqual({ v: 2, phase: null, effort: null, contextBand: 25 });

    // 2) 다음 스텝(planning 전이) + 35% 도달 → [!CAUTION](35%)이 [!TIP](planning)보다 먼저 정렬
    fs.writeFileSync(
      path.join(repo, '.claude', 'workflow-state.json'),
      JSON.stringify({ phase: 'planning', feature: 'demo' }),
      'utf8',
    );
    const tx35 = writeTranscriptTokens(repo, 'tx35.jsonl', 360_000);
    const r1 = runUnitPreInvocation(repo, tmpDir, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convId,
      invocationNum: 1,
      transcriptPath: tx35,
    });
    const sys1 = r1?.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
    expect(sys1.indexOf('[!CAUTION]')).toBeGreaterThan(-1);
    expect(sys1.indexOf('[!TIP]')).toBeGreaterThan(-1);
    expect(sys1.indexOf('[!CAUTION]')).toBeLessThan(sys1.indexOf('[!TIP]'));

    // 3) 35% 유지 새 턴(invocationNum === 0) 재알림: output != null, pendingCache == null
    const evRemind = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: convId,
        invocationNum: 0,
        transcriptPath: tx35,
      }),
      { tmpDir },
    );
    expect(systemMessageOf(evRemind.output)).toContain('[!CAUTION]');
    expect(evRemind.pendingCache).toBeNull();

    // 4) /compact로 10% 하락 → output == null, pendingCache != null
    const tx10 = writeTranscriptTokens(repo, 'tx10.jsonl', 100_000);
    const evDrop = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: convId,
        invocationNum: 1,
        transcriptPath: tx10,
      }),
      { tmpDir },
    );
    expect(evDrop.output).toBeNull();
    expect(evDrop.pendingCache?.state.contextBand).toBe(0);
    commitPreInvocation(evDrop, { writeStdout: () => {} });
    expect(readJson(cacheFile).contextBand).toBe(0);

    // 5) 다시 35% 상승 → 재경보 정상 출력
    const rRe35 = runUnitPreInvocation(repo, tmpDir, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convId,
      invocationNum: 1,
      transcriptPath: tx35,
    });
    expect(rRe35?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[!CAUTION]');

    // 6) v: 2 부분 손상 캐시 → 3필드 전체 초기화 + 같은 턴 35% 재경보
    const convCorruptV2 = 'conv-cache-v2-corrupt';
    const corruptCacheFile = cachePathFor(tmpDir, convCorruptV2);
    fs.writeFileSync(
      corruptCacheFile,
      JSON.stringify({ v: 2, phase: 123, effort: 'xhigh', contextBand: 35 }),
      'utf8',
    );
    const rCorrupt = runUnitPreInvocation(repo, tmpDir, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convCorruptV2,
      invocationNum: 1,
      transcriptPath: tx35,
    });
    expect(rCorrupt?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[!CAUTION]');
    expect(readJson(corruptCacheFile)).toEqual({
      v: 2,
      phase: 'planning',
      effort: 'xhigh',
      contextBand: 35,
    });

    // 7) 무컨텍스트 구버전 캐시 무출력 초기화 (I5)
    const repoLegacySilent = makeRepo({ phase: 'done', git: false });
    const convLegacySilent = 'conv-legacy-silent';
    const legacySilentFile = cachePathFor(tmpDir, convLegacySilent);
    fs.writeFileSync(legacySilentFile, legacyJson, 'utf8');
    const evLegacySilent = evaluatePreInvocation(
      makePreInvocationPayload(repoLegacySilent, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: convLegacySilent,
        lastUserInput: '기획시작',
        invocationNum: 0,
      }),
      { tmpDir },
    );
    expect(evLegacySilent.output).toBeNull();
    expect(evLegacySilent.pendingCache?.state).toEqual({
      v: 2,
      phase: null,
      effort: null,
      contextBand: 0,
    });
    let silentStdoutCalls = 0;
    commitPreInvocation(evLegacySilent, {
      writeStdout: () => {
        silentStdoutCalls += 1;
      },
    });
    expect(silentStdoutCalls).toBe(0);
    expect(readJson(legacySilentFile)).toEqual({ v: 2, phase: null, effort: null, contextBand: 0 });

    // 8) unrestricted 진입 시 기존 phase·effort 무출력 초기화 (I5)
    const convUnrestricted = 'conv-unrestricted-reset';
    const unrestrictedFile = cachePathFor(tmpDir, convUnrestricted);
    fs.writeFileSync(
      unrestrictedFile,
      JSON.stringify({ v: 2, phase: 'planning', effort: 'xhigh', contextBand: 0 }),
      'utf8',
    );
    fs.unlinkSync(path.join(repoLegacySilent, '.claude', 'workflow-state.json'));
    const evUnrestricted = evaluatePreInvocation(
      makePreInvocationPayload(repoLegacySilent, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: convUnrestricted,
      }),
      { tmpDir },
    );
    expect(evUnrestricted.output).toBeNull();
    expect(evUnrestricted.pendingCache?.state).toEqual({
      v: 2,
      phase: null,
      effort: null,
      contextBand: 0,
    });
    commitPreInvocation(evUnrestricted, { writeStdout: () => {} });
    expect(readJson(unrestrictedFile)).toEqual({ v: 2, phase: null, effort: null, contextBand: 0 });
  });

  it('writeAllStdout 멀티바이트 분할 쓰기 완료·0바이트 예외 및 commitPreInvocation 호출 순서·EPIPE 원본 보존을 검증한다', () => {
    // 1) writeAllStdout 멀티바이트 분할 쓰기 완료 + 0바이트 반환 예외
    const sample = '한글 배너 출력 테스트 🚀';
    const expectedBuf = Buffer.from(sample, 'utf8');
    const chunks: Buffer[] = [];
    writeAllStdout(sample, (remaining) => {
      const n = Math.min(3, remaining.length);
      chunks.push(Buffer.from(remaining.subarray(0, n)));
      return n;
    });
    expect(Buffer.concat(chunks).equals(expectedBuf)).toBe(true);
    expect(() => writeAllStdout('abc', () => 0)).toThrow(/0바이트/);

    // 2) commitPreInvocation 호출 순서 + 신규/기존 캐시 EPIPE 보존 + 무출력 커밋
    const repo = makeRepo({ phase: 'planning', git: false });
    const tmpDir = isolatedTmpDir(repo);
    const callOrder: string[] = [];
    const newCachePath = cachePathFor(tmpDir, 'conv-commit-order');
    commitPreInvocation(
      {
        output: { injectSteps: [{ systemMessage: { systemMessage: 'ok' } }] },
        pendingCache: {
          cachePath: newCachePath,
          state: { v: 2, phase: 'planning', effort: 'xhigh', contextBand: 0 },
        },
      },
      {
        writeStdout: () => callOrder.push('stdout'),
        writeCache: () => callOrder.push('cache'),
      },
    );
    expect(callOrder).toEqual(['stdout', 'cache']);

    // 신규 캐시 EPIPE 실패 → 미생성 + 재호출 재출력
    const failNewFile = cachePathFor(tmpDir, 'conv-epipe-new');
    const evNew = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: 'conv-epipe-new',
      }),
      { tmpDir },
    );
    let newWriteCacheCalls = 0;
    expect(() =>
      commitPreInvocation(evNew, {
        writeStdout: () => {
          const err = new Error('EPIPE') as NodeJS.ErrnoException;
          err.code = 'EPIPE';
          throw err;
        },
        writeCache: () => {
          newWriteCacheCalls += 1;
        },
      }),
    ).toThrow(/EPIPE/);
    expect(newWriteCacheCalls).toBe(0);
    expect(fs.existsSync(failNewFile)).toBe(false);
    expect(
      evaluatePreInvocation(
        makePreInvocationPayload(repo, {
          modelName: 'gemini-4-neon-xhigh',
          conversationId: 'conv-epipe-new',
        }),
        { tmpDir },
      ).output,
    ).not.toBeNull();

    // 기존 캐시 존재 상태 EPIPE 실패 → 원본 1바이트도 불변 + 다음 호출 재출력
    const existingFile = cachePathFor(tmpDir, 'conv-epipe-existing');
    const originalBytes = JSON.stringify({
      v: 2,
      phase: 'qa-setup',
      effort: 'high',
      contextBand: 0,
    });
    fs.mkdirSync(path.dirname(existingFile), { recursive: true });
    fs.writeFileSync(existingFile, originalBytes, 'utf8');
    const evExisting = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: 'conv-epipe-existing',
      }),
      { tmpDir },
    );
    let existingWriteCacheCalls = 0;
    expect(() =>
      commitPreInvocation(evExisting, {
        writeStdout: () => {
          const err = new Error('broken pipe') as NodeJS.ErrnoException;
          err.code = 'EPIPE';
          throw err;
        },
        writeCache: () => {
          existingWriteCacheCalls += 1;
        },
      }),
    ).toThrow(/broken pipe/);
    expect(existingWriteCacheCalls).toBe(0);
    expect(fs.readFileSync(existingFile, 'utf8')).toBe(originalBytes);
    expect(
      evaluatePreInvocation(
        makePreInvocationPayload(repo, {
          modelName: 'gemini-4-neon-xhigh',
          conversationId: 'conv-epipe-existing',
        }),
        { tmpDir },
      ).output,
    ).not.toBeNull();

    // 무출력 커밋
    let silentStdout = 0;
    let silentCache = 0;
    commitPreInvocation(
      {
        output: null,
        pendingCache: {
          cachePath: existingFile,
          state: { v: 2, phase: null, effort: null, contextBand: 0 },
        },
      },
      {
        writeStdout: () => {
          silentStdout += 1;
        },
        writeCache: () => {
          silentCache += 1;
        },
      },
    );
    expect(silentStdout).toBe(0);
    expect(silentCache).toBe(1);
  });

  it('resolveCachePath는 빈 값·공백·상대 tmpDir를 거부하고 conversationId 경로 순회를 해시로 격리한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const tmpDir = isolatedTmpDir(repo);

    expect(resolveCachePath(undefined, tmpDir)).toBeNull();
    expect(resolveCachePath('   ', tmpDir)).toBeNull();
    expect(resolveCachePath('conv', '')).toBeNull();
    expect(resolveCachePath('conv', '   ')).toBeNull();
    expect(resolveCachePath('conv', './rel-tmp')).toBeNull();
    expect(resolveCachePath('conv', '../escape')).toBeNull();
    const traversed = resolveCachePath('../../etc/passwd', tmpDir);
    expect(traversed).not.toBeNull();
    expect(path.dirname(traversed ?? '')).toBe(path.join(tmpDir, 'monster-agy-thinking-guard'));
  });

  it('writeCache는 null 경로·배타 생성(wx 0o600)·임시 파일 정리 순서·rename 실패 원본 보존 계약을 지킨다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const tmpDir = isolatedTmpDir(repo);

    const targetCache = path.join(tmpDir, 'ownership', 'state.json');
    let rngCalls = 0;
    writeCache(
      null,
      { v: 2, phase: null, effort: null, contextBand: 0 },
      {
        randomBytes: () => {
          rngCalls += 1;
          return Buffer.alloc(4, 1);
        },
      },
    );
    expect(rngCalls).toBe(0);

    for (const scenario of ['rng', 'mkdir'] as const) {
      let unlinks = 0;
      expect(() =>
        writeCache(
          targetCache,
          { v: 2, phase: 'planning', effort: 'xhigh', contextBand: 0 },
          {
            randomBytes: () => {
              if (scenario === 'rng') throw new Error('rng fail');
              return Buffer.alloc(4, 1);
            },
            mkdirSync: () => {
              if (scenario === 'mkdir') throw new Error('mkdir fail');
            },
            unlinkSync: () => {
              unlinks += 1;
            },
          },
        ),
      ).not.toThrow();
      expect(unlinks, scenario).toBe(0);
    }

    // 실제 fs.openSync('wx', 0o600) 배타 생성 충돌 계약 검증 ('wx' -> 'w' 퇴행 시 즉시 실패)
    const eexistTmp = `${targetCache}.${process.pid}.01010101.tmp`;
    fs.mkdirSync(path.dirname(eexistTmp), { recursive: true });
    fs.writeFileSync(eexistTmp, 'keep-me', 'utf8');
    let eexistUnlinks = 0;
    expect(() =>
      writeCache(
        targetCache,
        { v: 2, phase: 'planning', effort: 'xhigh', contextBand: 0 },
        {
          randomBytes: () => Buffer.alloc(4, 1),
          unlinkSync: () => {
            eexistUnlinks += 1;
          },
        },
      ),
    ).not.toThrow();
    expect(eexistUnlinks).toBe(0);
    expect(fs.readFileSync(eexistTmp, 'utf8')).toBe('keep-me');

    // 쓰기 실패 시 closeSync -> unlinkSync 호출 순서 및 직접 생성한 임시 파일 경로 단언
    const writeFailEvents: string[] = [];
    const expectedWriteFailTmp = `${targetCache}.${process.pid}.02020202.tmp`;
    writeCache(
      targetCache,
      { v: 2, phase: 'planning', effort: 'xhigh', contextBand: 0 },
      {
        randomBytes: () => Buffer.alloc(4, 2),
        mkdirSync: () => {},
        openSync: (p, flags, mode) => {
          expect(p).toBe(expectedWriteFailTmp);
          expect(flags).toBe('wx');
          expect(mode).toBe(0o600);
          return 99;
        },
        writeFdSync: () => {
          throw new Error('disk full');
        },
        closeSync: (fd) => {
          writeFailEvents.push(`close:${fd}`);
        },
        unlinkSync: (p) => {
          writeFailEvents.push(`unlink:${p}`);
        },
      },
    );
    expect(writeFailEvents).toEqual(['close:99', `unlink:${expectedWriteFailTmp}`]);

    // renameSync 실패 시 기존 캐시 원본 파일 보존 + unlinkSync 실패 비전파
    const realTarget = path.join(tmpDir, 'ownership', 'real.json');
    fs.mkdirSync(path.dirname(realTarget), { recursive: true });
    fs.writeFileSync(realTarget, 'ORIGINAL_CACHE', 'utf8');
    let unlinkedRenameFail = 0;
    expect(() =>
      writeCache(
        realTarget,
        { v: 2, phase: 'planning', effort: 'xhigh', contextBand: 35 },
        {
          randomBytes: () => Buffer.alloc(4, 3),
          renameSync: () => {
            throw new Error('rename fail');
          },
          unlinkSync: () => {
            unlinkedRenameFail += 1;
            throw new Error('unlink fail');
          },
        },
      ),
    ).not.toThrow();
    expect(unlinkedRenameFail).toBe(1);
    expect(fs.readFileSync(realTarget, 'utf8')).toBe('ORIGINAL_CACHE');
  });

  it('readCache 예외 초기화·차단 시 조회 생략·보조 기능 강등 vs 핵심 예외 전파·비신뢰 payload DI 격리를 검증한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const tmpDir = isolatedTmpDir(repo);

    expect(
      readCache('/dummy/cache.json', {
        readFileSync: () => {
          const err = new Error('denied') as NodeJS.ErrnoException;
          err.code = 'EACCES';
          throw err;
        },
      }),
    ).toMatchObject({ needsResetCommit: true });
    for (const thrown of [null, 'boom']) {
      expect(
        readCache('/dummy/cache.json', {
          readFileSync: () => {
            throw thrown;
          },
        }),
      ).toMatchObject({ needsResetCommit: true });
    }

    let loadCacheCalls = 0;
    let extractCalls = 0;
    const blockEv = evaluatePreInvocation(
      makePreInvocationPayload(repo, { modelName: 'gemini-4-neon-medium' }),
      {
        tmpDir,
        readCache: () => {
          loadCacheCalls += 1;
          return {
            cache: { v: 2, phase: null, effort: null, contextBand: 0 },
            needsResetCommit: false,
          };
        },
        extractLatestTranscriptTokens: () => {
          extractCalls += 1;
          return null;
        },
      },
    );
    expect(blockEv.pendingCache).toBeNull();
    expect(loadCacheCalls).toBe(0);
    expect(extractCalls).toBe(0);

    // 보조 기능 예외 강등 vs 핵심 readPhaseState 예외 전파
    const degradedEv = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: 'conv-degrade',
      }),
      {
        tmpDir,
        readCache: () => {
          throw new Error('cache read boom');
        },
        extractLatestTranscriptTokens: () => {
          throw new Error('transcript boom');
        },
      },
    );
    expect(systemMessageOf(degradedEv.output)).toContain('planning');
    expect(degradedEv.pendingCache).not.toBeNull();

    expect(() =>
      evaluatePreInvocation(makePreInvocationPayload(repo, { modelName: 'gemini-4-neon-xhigh' }), {
        readPhaseState: () => {
          throw new Error('phase read boom');
        },
      }),
    ).toThrow(/phase read boom/);

    // 비신뢰 payload 동명 DI 필드 무시 + workspacePaths[0] → cwd → REPO_ROOT 폴백
    const seenRoots: string[] = [];
    evaluatePreInvocation(
      {
        modelName: 'gemini-4-neon-xhigh',
        readPhaseState: () => {
          throw new Error('MUST NOT BE CALLED');
        },
        workspacePaths: [path.join(repo, 'ws-root')],
        cwd: path.join(repo, 'cwd-root'),
      },
      {
        tmpDir,
        readPhaseState: (r) => {
          seenRoots.push(r);
          return { kind: 'missing' };
        },
      },
    );
    evaluatePreInvocation(
      { modelName: 'gemini-4-neon-xhigh', cwd: path.join(repo, 'cwd-root') },
      {
        tmpDir,
        readPhaseState: (r) => {
          seenRoots.push(r);
          return { kind: 'missing' };
        },
      },
    );
    evaluatePreInvocation(
      { modelName: 'gemini-4-neon-xhigh' },
      {
        tmpDir,
        readPhaseState: (r) => {
          seenRoots.push(r);
          return { kind: 'missing' };
        },
      },
    );
    expect(seenRoots).toEqual([
      path.resolve(repo, 'ws-root'),
      path.resolve(repo, 'cwd-root'),
      REPO_ROOT,
    ]);
  });
});
