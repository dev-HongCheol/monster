/**
 * Antigravity 생각 레벨 가드(`thinking-gate-agy.mjs`) 순수 정책 회귀 테스트.
 *
 * 공용 상태 판독기(`readPhaseState`), 게이트 정본 키 집합 단일화,
 * `qa-setup: high` 최소 레벨 차단 및 `approve-plan` 전이 가드,
 * 사람 게이트 4종 승인 턴 목표 단계 판정(하향 승인 유예 · `done` `advisory` · `PR승인` 거짓 초록 해소)을
 * 자식 프로세스 기동 없이 순수 함수 단위로 검증한다.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GATE_COMMANDS, GATE_RULES } from '../../.agents/hooks/shell-parser-agy.mjs';
import {
  commitPreInvocation,
  evaluatePreInvocation,
  evaluatePreToolUse,
  evaluateThinkingGuard,
  GATE_START_PHASES,
  PHASE_MIN_EFFORT,
  readPhaseState,
  TRANSITION_TARGET_PHASE,
} from '../../.agents/hooks/thinking-gate-agy.mjs';
import { cleanupSandboxes, makeRepo } from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

interface PreInvocationOutput {
  injectSteps?: Array<{
    systemMessage?: Record<string, unknown> & {
      systemMessage?: string;
    };
    errorMessage?: { userMessage?: string };
  }>;
  terminationBehavior?: string;
}

function cachePathFor(tmpDir: string, conversationId: string): string {
  const hash = crypto.createHash('sha256').update(conversationId).digest('hex').slice(0, 24);
  return path.join(tmpDir, 'monster-agy-thinking-guard', `${hash}.json`);
}

function writeStateRaw(repo: string, content: string): void {
  const p = path.join(repo, '.claude', 'workflow-state.json');
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content, 'utf8');
}

function isolatedTmpDir(repo: string): string {
  const tmpDir = path.join(path.dirname(repo), 'tmp-thinking-guard-unit');
  fs.mkdirSync(tmpDir, { recursive: true });
  return tmpDir;
}

function makePreInvocationPayload(
  repo: string,
  opts: {
    modelName?: string;
    conversationId?: string;
    invocationNum?: number;
    lastUserInput?: unknown;
    transcriptPath?: string;
  } = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    hookEventName: 'PreInvocation',
    workspacePaths: [repo],
    cwd: repo,
  };
  if (opts.modelName !== undefined) payload.modelName = opts.modelName;
  if (opts.conversationId !== undefined) payload.conversationId = opts.conversationId;
  if (opts.invocationNum !== undefined) payload.invocationNum = opts.invocationNum;
  if (opts.lastUserInput !== undefined) payload.lastUserInput = opts.lastUserInput;
  if (opts.transcriptPath !== undefined) payload.transcriptPath = opts.transcriptPath;
  return payload;
}

function systemMessageOf(out: PreInvocationOutput | null | undefined): string {
  const step = out?.injectSteps?.[0];
  return step && 'systemMessage' in step ? (step.systemMessage?.systemMessage ?? '') : '';
}

function errorMessageOf(out: PreInvocationOutput | null | undefined): string {
  const step = out?.injectSteps?.[0];
  return step && 'errorMessage' in step ? (step.errorMessage?.userMessage ?? '') : '';
}

function runUnitPreInvocation(
  repo: string,
  tmpDir: string,
  opts: {
    modelName?: string;
    conversationId?: string;
    invocationNum?: number;
    lastUserInput?: unknown;
    transcriptPath?: string;
  } = {},
): PreInvocationOutput | null {
  const evaluation = evaluatePreInvocation(makePreInvocationPayload(repo, opts), { tmpDir });
  commitPreInvocation(evaluation, { writeStdout: () => {} });
  return evaluation.output;
}

// ---------------------------------------------------------------------------
// 1. readPhaseState 4종 분리 및 게이트 정본 단일화 검증
// ---------------------------------------------------------------------------

describe('thinking-gate-agy.mjs — readPhaseState 및 게이트 정본 단일화', () => {
  it('파일 부재(missing), 알려진 7개(known), 미등록 문자열(unknown), 오류(error)를 정확히 구분한다', () => {
    const repoMissing = makeRepo({ phase: 'done', git: false });
    fs.unlinkSync(path.join(repoMissing, '.claude', 'workflow-state.json'));
    expect(readPhaseState(repoMissing)).toEqual({ kind: 'missing' });

    const repoKnown = makeRepo({ phase: 'done', feature: 'my-feat', git: false });
    for (const phase of [
      'planning',
      'qa-setup',
      'implementation',
      'verification',
      'user-verification',
      'pr-ready',
      'done',
    ] as const) {
      writeStateRaw(repoKnown, JSON.stringify({ phase, feature: 'my-feat' }));
      expect(readPhaseState(repoKnown), phase).toEqual({
        kind: 'known',
        phase,
        feature: 'my-feat',
      });
    }

    const repoUnknown = makeRepo({ phase: 'done', git: false });
    writeStateRaw(repoUnknown, JSON.stringify({ phase: 'toString', feature: 'demo' }));
    const unknownState = readPhaseState(repoUnknown);
    expect(unknownState).toEqual({ kind: 'unknown', phase: 'toString' });
    expect(evaluateThinkingGuard(unknownState, 'gemini-4-neon-low').status).toBe('unrestricted');
    expect(evaluateThinkingGuard('constructor', 'gemini-4-neon-low').status).toBe('unrestricted');

    const repoCorrupt = makeRepo({ phase: 'done', git: false });
    writeStateRaw(repoCorrupt, '{ invalid json');
    expect(readPhaseState(repoCorrupt)).toEqual({ kind: 'error', reason: 'invalid_json' });

    const repoBadPhase = makeRepo({ phase: 'done', git: false });
    writeStateRaw(repoBadPhase, JSON.stringify({ phase: 123 }));
    expect(readPhaseState(repoBadPhase)).toEqual({ kind: 'error', reason: 'invalid_phase' });

    const repoDir = makeRepo({ phase: 'done', git: false });
    const stateFile = path.join(repoDir, '.claude', 'workflow-state.json');
    fs.unlinkSync(stateFile);
    fs.mkdirSync(stateFile);
    expect(readPhaseState(repoDir)).toEqual({ kind: 'error', reason: 'read_error' });
  });

  it('GATE_RULES, GATE_COMMANDS, GATE_START_PHASES, TRANSITION_TARGET_PHASE, PHASE_MIN_EFFORT가 단일 정본으로 일치한다', () => {
    const ruleKeys = Object.keys(GATE_RULES).sort();
    const startKeys = Object.keys(GATE_START_PHASES).sort();
    expect(startKeys).toEqual(ruleKeys);
    expect([...GATE_COMMANDS].sort()).toEqual(ruleKeys);

    const minEffortKeys = new Set(Object.keys(PHASE_MIN_EFFORT));
    for (const key of ruleKeys) {
      const target = TRANSITION_TARGET_PHASE[key];
      expect(target, `TRANSITION_TARGET_PHASE[${key}]`).toBeTruthy();
      expect(minEffortKeys.has(target), `PHASE_MIN_EFFORT[${target}]`).toBe(true);
    }
    expect(PHASE_MIN_EFFORT['qa-setup']).toBe('high');
  });
});

// ---------------------------------------------------------------------------
// 2. 단계별 가드 및 승인 턴 목표 판정
// ---------------------------------------------------------------------------

describe('thinking-gate-agy.mjs — 단계별 가드 및 승인 턴 목표 판정', () => {
  it('qa-setup 최소 high 차단 및 approve-plan 전이 가드(medium 차단 · high 통과 · 호환성/우선순위)를 적용한다', () => {
    const repoQa = makeRepo({ phase: 'qa-setup', git: false });
    const tmpDir = isolatedTmpDir(repoQa);

    const blockedEval = evaluatePreInvocation(
      makePreInvocationPayload(repoQa, {
        modelName: 'gemini-4-neon-medium',
        conversationId: 'conv-qa-min',
      }),
      { tmpDir },
    );
    expect(blockedEval.pendingCache).toBeNull();
    const blocked = blockedEval.output;
    expect(
      blocked && 'terminationBehavior' in blocked ? blocked.terminationBehavior : undefined,
    ).toBe('terminate');
    expect(errorMessageOf(blocked)).toContain('qa-setup');

    const passHigh = runUnitPreInvocation(repoQa, tmpDir, {
      modelName: 'gemini-4-neon-high',
      conversationId: 'conv-qa-min',
    });
    expect(passHigh).not.toBeNull();
    expect(passHigh && 'terminationBehavior' in passHigh).toBe(false);
    expect(passHigh?.injectSteps?.[0]?.systemMessage?.metadata).toBeUndefined();
    const sysHigh = passHigh?.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
    expect(sysHigh).toContain('<hook-banner>');
    expect(sysHigh).toContain('[!TIP]');
    expect(sysHigh).toContain('qa-setup');

    const passXhigh = runUnitPreInvocation(repoQa, tmpDir, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: 'conv-qa-min',
    });
    expect(passXhigh?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[!WARNING]');

    // PreToolUse approve-plan 전이 가드 + 비객체/배열 force_ask + CommandLine 누락 호환성 + ;; deny 우선
    expect(
      evaluatePreToolUse({
        toolCall: { name: 'run_command', args: { CommandLine: 'pnpm wf approve-plan' } },
        modelName: 'gemini-4-neon-medium',
      })?.decision,
    ).toBe('deny');
    expect(
      evaluatePreToolUse({
        toolCall: { name: 'run_command', args: { CommandLine: 'pnpm wf approve-plan' } },
        modelName: 'gemini-4-neon-high',
      }),
    ).toBeNull();
    for (const bad of [null, undefined, 'str', 123, []]) {
      expect(evaluatePreToolUse(bad)?.decision, String(bad)).toBe('force_ask');
    }
    expect(
      evaluatePreToolUse({
        toolCall: { name: 'run_command', args: {} },
        modelName: 'gemini-4-neon-low',
      }),
    ).toBeNull();
    expect(
      evaluatePreToolUse({
        toolCall: { name: 'run_command', args: { CommandLine: 42 } },
        modelName: 'gemini-4-neon-low',
      }),
    ).toBeNull();
    const questionDeny = evaluatePreToolUse({
      toolCall: { name: 'run_command', args: { CommandLine: 'pnpm wf approve-plan' } },
      lastUserInput: ';;지금 상태 알려줘',
      modelName: 'gemini-4-neon-low',
    });
    expect(questionDeny?.decision).toBe('deny');
    expect(questionDeny?.reason).toContain(';;');
  });

  it('planning + High + 기획승인: invocationNum 0·1 유예 통과(배너 보류), 2·누락 차단, qa-setup 전이 후 [!TIP] 주입', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const tmpDir = isolatedTmpDir(repo);
    const convId = 'conv-plan-approve-high';

    const r0 = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-high',
        conversationId: convId,
        lastUserInput: '기획승인',
        invocationNum: 0,
      }),
      { tmpDir },
    );
    expect(r0.output).toBeNull();
    expect(r0.pendingCache).toBeNull();

    const r1Grace = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-high',
        conversationId: convId,
        lastUserInput: '기획승인',
        invocationNum: 1,
      }),
      { tmpDir },
    );
    expect(r1Grace.output).toBeNull();
    expect(r1Grace.pendingCache).toBeNull();

    const r2FailEval = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-high',
        conversationId: convId,
        lastUserInput: '기획승인',
        invocationNum: 2,
      }),
      { tmpDir },
    );
    expect(r2FailEval.pendingCache).toBeNull();
    expect(
      r2FailEval.output && 'terminationBehavior' in r2FailEval.output
        ? r2FailEval.output.terminationBehavior
        : undefined,
    ).toBe('terminate');
    expect(errorMessageOf(r2FailEval.output)).toContain('planning 단계');

    const rMissingEval = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-high',
        conversationId: convId,
        lastUserInput: '기획승인',
      }),
      { tmpDir },
    );
    expect(rMissingEval.pendingCache).toBeNull();
    expect(
      rMissingEval.output && 'terminationBehavior' in rMissingEval.output
        ? rMissingEval.output.terminationBehavior
        : undefined,
    ).toBe('terminate');

    writeStateRaw(repo, JSON.stringify({ phase: 'qa-setup', feature: 'demo' }));
    const r1Success = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-high',
        conversationId: convId,
        lastUserInput: '기획승인',
        invocationNum: 1,
      }),
      { tmpDir },
    );
    commitPreInvocation(r1Success, { writeStdout: () => {} });
    expect(systemMessageOf(r1Success.output)).toContain('[!TIP]');
    expect(systemMessageOf(r1Success.output)).toContain('qa-setup');
    expect(JSON.parse(fs.readFileSync(cachePathFor(tmpDir, convId), 'utf8'))).toEqual({
      v: 2,
      phase: 'qa-setup',
      effort: 'high',
      contextBand: 0,
    });
  });

  it('planning + XHigh + 기획승인: 전이 전 배너 보류 → qa-setup 전이 후 XHigh 초과 [!WARNING] 주입', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const tmpDir = isolatedTmpDir(repo);
    const convId = 'conv-plan-approve-xhigh';

    const r0 = evaluatePreInvocation(
      makePreInvocationPayload(repo, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: convId,
        lastUserInput: '기획승인',
        invocationNum: 0,
      }),
      { tmpDir },
    );
    expect(r0.output).toBeNull();
    expect(r0.pendingCache).toBeNull();

    writeStateRaw(repo, JSON.stringify({ phase: 'qa-setup', feature: 'demo' }));
    const r1 = runUnitPreInvocation(repo, tmpDir, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convId,
      lastUserInput: '기획승인',
      invocationNum: 1,
    });
    expect(r1?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[!WARNING]');
    expect(r1?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('qa-setup');
  });

  it('done/missing + 기획시작, user-verification + 리워크/PR승인, auto/누락 차단 문구 및 PR승인 거짓 초록 해소를 검증한다', () => {
    // 1) done + Medium + 기획시작
    const repoDone = makeRepo({ phase: 'done', git: false });
    const tmpDone = isolatedTmpDir(repoDone);
    for (const invocationNum of [0, undefined]) {
      const ev = evaluatePreInvocation(
        makePreInvocationPayload(repoDone, {
          modelName: 'gemini-4-neon-medium',
          conversationId: 'conv-done-start-block',
          lastUserInput: '기획시작',
          invocationNum,
        }),
        { tmpDir: tmpDone },
      );
      expect(ev.pendingCache).toBeNull();
      expect(
        ev.output && 'terminationBehavior' in ev.output ? ev.output.terminationBehavior : undefined,
      ).toBe('terminate');
      const msg = errorMessageOf(ev.output);
      expect(msg).toContain('기획시작(목표: planning)');
      expect(msg).toContain('최소 생각 레벨 미달');
      expect(msg).toContain('`기획시작`');
    }

    // 2) missing + Medium + 기획시작
    const repoMissing = makeRepo({ phase: 'done', git: false });
    const tmpMissing = isolatedTmpDir(repoMissing);
    fs.unlinkSync(path.join(repoMissing, '.claude', 'workflow-state.json'));
    const evMissing = evaluatePreInvocation(
      makePreInvocationPayload(repoMissing, {
        modelName: 'gemini-4-neon-medium',
        conversationId: 'conv-missing-start-block',
        lastUserInput: '기획시작',
        invocationNum: 0,
      }),
      { tmpDir: tmpMissing },
    );
    expect(evMissing.pendingCache).toBeNull();
    expect(
      evMissing.output && 'terminationBehavior' in evMissing.output
        ? evMissing.output.terminationBehavior
        : undefined,
    ).toBe('terminate');
    expect(errorMessageOf(evMissing.output)).toContain('기획시작(목표: planning)');

    // 3) done + XHigh + 기획시작
    const convStartOk = 'conv-done-start-ok';
    expect(
      runUnitPreInvocation(repoDone, tmpDone, {
        modelName: 'gemini-4-neon-xhigh',
        conversationId: convStartOk,
        lastUserInput: '기획시작',
        invocationNum: 0,
      }),
    ).toBeNull();
    const rFailDone = runUnitPreInvocation(repoDone, tmpDone, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convStartOk,
      lastUserInput: '기획시작',
      invocationNum: 1,
    });
    expect(rFailDone?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[!WARNING]');
    expect(rFailDone?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('done');

    writeStateRaw(repoDone, JSON.stringify({ phase: 'planning', feature: 'new-f' }));
    const rPlanTip = runUnitPreInvocation(repoDone, tmpDone, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convStartOk,
      lastUserInput: '기획시작',
      invocationNum: 2,
    });
    expect(rPlanTip?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[!TIP]');
    expect(rPlanTip?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('planning');

    // 4) user-verification + Medium + 구현복귀
    const repoUv = makeRepo({ phase: 'user-verification', git: false });
    const tmpUv = isolatedTmpDir(repoUv);
    const evRework = evaluatePreInvocation(
      makePreInvocationPayload(repoUv, {
        modelName: 'gemini-4-neon-medium',
        conversationId: 'conv-uv-rework',
        lastUserInput: '구현복귀',
        invocationNum: 0,
      }),
      { tmpDir: tmpUv },
    );
    expect(evRework.pendingCache).toBeNull();
    expect(
      evRework.output && 'terminationBehavior' in evRework.output
        ? evRework.output.terminationBehavior
        : undefined,
    ).toBe('terminate');
    const reworkMsg = errorMessageOf(evRework.output);
    expect(reworkMsg).toContain('리워크(목표: implementation)');
    expect(reworkMsg).toContain('`리워크`');

    // 5) user-verification + High + 리워크
    const convReworkOk = 'conv-uv-rework-ok';
    expect(
      runUnitPreInvocation(repoUv, tmpUv, {
        modelName: 'gemini-4-neon-high',
        conversationId: convReworkOk,
        lastUserInput: '리워크',
        invocationNum: 0,
      }),
    ).toBeNull();
    writeStateRaw(repoUv, JSON.stringify({ phase: 'implementation', feature: 'demo' }));
    const rImplTip = runUnitPreInvocation(repoUv, tmpUv, {
      modelName: 'gemini-4-neon-high',
      conversationId: convReworkOk,
      lastUserInput: '리워크',
      invocationNum: 1,
    });
    expect(rImplTip?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[!TIP]');
    expect(rImplTip?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('implementation');

    // 6) user-verification + Medium + PR승인 (I5 거짓 초록 해소: step 0 보류, step 1 uv [!TIP]+캐시, step 2 pr-ready [!TIP]+캐시)
    const repoPr = makeRepo({ phase: 'user-verification', git: false });
    const tmpPr = isolatedTmpDir(repoPr);
    const convPr = 'conv-uv-pr';
    const evPr0 = evaluatePreInvocation(
      makePreInvocationPayload(repoPr, {
        modelName: 'gemini-4-neon-medium',
        conversationId: convPr,
        lastUserInput: 'PR승인',
        invocationNum: 0,
      }),
      { tmpDir: tmpPr },
    );
    expect(evPr0.output).toBeNull();
    expect(evPr0.pendingCache).toBeNull();

    const evPr1 = evaluatePreInvocation(
      makePreInvocationPayload(repoPr, {
        modelName: 'gemini-4-neon-medium',
        conversationId: convPr,
        lastUserInput: 'PR승인',
        invocationNum: 1,
      }),
      { tmpDir: tmpPr },
    );
    expect(evPr1.output && 'terminationBehavior' in evPr1.output).toBe(false);
    const sysPr1 = systemMessageOf(evPr1.output);
    expect(sysPr1).toContain('[!TIP]');
    expect(sysPr1).toContain('user-verification');
    expect(evPr1.pendingCache?.state).toEqual({
      v: 2,
      phase: 'user-verification',
      effort: 'medium',
      contextBand: 0,
    });
    commitPreInvocation(evPr1, { writeStdout: () => {} });

    writeStateRaw(repoPr, JSON.stringify({ phase: 'pr-ready', feature: 'demo' }));
    const evPr2 = evaluatePreInvocation(
      makePreInvocationPayload(repoPr, {
        modelName: 'gemini-4-neon-medium',
        conversationId: convPr,
        lastUserInput: 'PR승인',
        invocationNum: 2,
      }),
      { tmpDir: tmpPr },
    );
    expect(systemMessageOf(evPr2.output)).toContain('[!TIP]');
    expect(systemMessageOf(evPr2.output)).toContain('pr-ready');
    expect(evPr2.pendingCache?.state.phase).toBe('pr-ready');

    // 7) 4종 목표 모두 auto 및 모델 누락(undefined)에서 unknown_effort 차단 + 문구 확인
    for (const [phase, input, target, kw] of [
      ['done', '기획시작', 'planning', '기획시작'],
      ['planning', '기획승인', 'qa-setup', '기획승인'],
      ['user-verification', 'PR승인', 'pr-ready', 'PR승인'],
      ['user-verification', '리워크', 'implementation', '리워크'],
    ] as const) {
      const repoAuto = makeRepo({ phase, git: false });
      const tmpAuto = isolatedTmpDir(repoAuto);
      for (const modelName of ['auto', undefined] as const) {
        const evAuto = evaluatePreInvocation(
          makePreInvocationPayload(repoAuto, {
            modelName,
            conversationId: `conv-auto-${target}-${String(modelName)}`,
            lastUserInput: input,
            invocationNum: 0,
          }),
          { tmpDir: tmpAuto },
        );
        expect(evAuto.pendingCache, `${target}:${String(modelName)}`).toBeNull();
        expect(
          evAuto.output && 'terminationBehavior' in evAuto.output
            ? evAuto.output.terminationBehavior
            : undefined,
          `${target}:${String(modelName)}`,
        ).toBe('terminate');
        const msg = errorMessageOf(evAuto.output);
        expect(msg, target).toContain(`${kw}(목표: ${target})`);
        expect(msg, target).toContain('추론 수준 미확인');
        expect(msg, target).toContain(`\`${kw}\``);
      }
    }

    // 7b) invocationNum 누락 시 상향 승인(done + XHigh + 기획시작)도 전이 전 배너를 보류(deferBanner: true)한다
    expect(
      evaluateThinkingGuard('done', 'gemini-4-neon-xhigh', {
        lastUserInput: '기획시작',
      }),
    ).toMatchObject({
      status: 'match',
      sourcePhase: 'done',
      phase: 'planning',
      deferBanner: true,
    });

    // 8) ThinkingPass / ThinkingBlock 메타데이터 보존 및 lastUserInput 누락·비문자열 비승인
    expect(
      evaluateThinkingGuard('planning', 'gemini-4-neon-high', {
        lastUserInput: '기획승인',
        invocationNum: 0,
      }),
    ).toMatchObject({
      status: 'match',
      sourcePhase: 'planning',
      phase: 'qa-setup',
      gateCommand: 'approve-plan',
      targetPhase: 'qa-setup',
      deferBanner: true,
    });
    expect(
      evaluateThinkingGuard('planning', 'gemini-4-neon-high', {
        lastUserInput: 12345,
        invocationNum: 0,
      }).status,
    ).toBe('block');
    expect(
      evaluateThinkingGuard('done', 'gemini-4-neon-medium', {
        lastUserInput: undefined,
        invocationNum: 0,
      }).status,
    ).toBe('advisory');
    expect(
      evaluateThinkingGuard(null, 'gemini-4-neon-medium', {
        lastUserInput: null,
        invocationNum: 0,
      }).status,
    ).toBe('unrestricted');
  });
});
