/**
 * Antigravity 단계별 생각 레벨 가드 및 컨텍스트 감시 훅(PR 1b) 회귀 테스트.
 *
 * 계획서 §4.1의 계약을 순수 함수 단위 테스트와 실제 훅 프로세스 E2E 테스트로 검증한다.
 * - `parseModelEffort` · `resolveContextWindowTokens` · `evaluateThinkingGuard` · `evaluateTransitionGuard`
 * - `extractLatestTranscriptTokens` · `classifyContextBand`
 * - `PreToolUse` 전이 명령 직전 차단·통과 및 커밋 메시지 비오탐
 * - `PreInvocation` 2차 안전망 차단·1회 안내·중복 억제·단계/모델 전환 재안내
 * - 컨텍스트 25%·30%·35% 구간 경보·같은 턴 억제·새 턴 리마인드·`/compact` 리셋
 * - 경로 순회 `conversationId` 격리 및 `.agents/hooks.json` 실물 등록 정합성
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  classifyContextBand,
  evaluateThinkingGuard,
  evaluateTransitionGuard,
  extractLatestTranscriptTokens,
  parseModelEffort,
  resolveContextWindowTokens,
} from '../../.agents/hooks/thinking-gate-agy.mjs';
import { cleanupSandboxes, makeRepo, runAgyThinkingGateHook } from './helpers/WfSandbox';

afterAll(cleanupSandboxes);

interface PreInvocationOutput {
  injectSteps?: Array<{
    systemMessage?: {
      systemMessage?: string;
      metadata?: { user_markdown?: string };
    };
    errorMessage?: { userMessage?: string };
  }>;
  terminationBehavior?: string;
}

interface PreToolOutput {
  decision?: string;
  reason?: string;
}

/** `PreInvocation` stdout을 파싱한다. 빈 stdout이면 `null`을 반환한다. */
function parsePreInvocation(stdout: string): PreInvocationOutput | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as PreInvocationOutput;
}

/** `PreToolUse` stdout을 파싱한다. 빈 stdout이면 `null`을 반환한다. */
function parsePreTool(stdout: string): PreToolOutput | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as PreToolOutput;
}

/** 임시 저장소 안에 `transcript_full.jsonl` 픽스처 파일을 기록하고 경로를 돌려준다. */
function writeTranscript(repo: string, name: string, lines: string[]): string {
  const filePath = path.join(repo, name);
  fs.writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8');
  return filePath;
}

/** `PLANNER_RESPONSE` JSONL 한 줄을 만든다. */
function plannerLine(inputTokens: number, cacheReadTokens = 0, outputTokens = 100): string {
  return JSON.stringify({
    type: 'PLANNER_RESPONSE',
    status: 'DONE',
    input_tokens: inputTokens,
    cache_read_tokens: cacheReadTokens,
    output_tokens: outputTokens,
  });
}

// ---------------------------------------------------------------------------
// 1. 모델 ID ↔ effort 파서 및 컨텍스트 윈도우 분모
// ---------------------------------------------------------------------------

describe('parseModelEffort — 모델 ID·표시명 추론 수준 파싱', () => {
  it.each([
    ['gemini-4-neon-low', 'low'],
    ['gemini-4-neon-medium', 'medium'],
    ['gemini-4-neon-high', 'high'],
    ['gemini-4-neon-xhigh', 'xhigh'],
    ['gemini-4-carbon-low', 'low'],
    ['gemini-4-carbon-medium', 'medium'],
    ['gemini-4-carbon-high', 'high'],
    ['gemini-4-hydrogen-low', 'low'],
    ['gemini-4-hydrogen-medium', 'medium'],
    ['gemini-4-hydrogen-high', 'high'],
    ['gemini-4-hydrogen-xhigh', 'xhigh'],
    ['claude-opus-5-5-low', 'low'],
    ['claude-opus-5-5-medium', 'medium'],
    ['claude-opus-5-5-high', 'high'],
    ['claude-sonnet-5-5-low', 'low'],
    ['claude-sonnet-5-5-medium', 'medium'],
    ['claude-sonnet-5-5-high', 'high'],
    ['gemini-4-neon-max', 'max'],
    ['Gemini 4 Neon (XHigh)', 'xhigh'],
    ['Claude Opus 5.5 (High)', 'high'],
  ])('%s → %s', (modelName, expected) => {
    expect(parseModelEffort(modelName)).toBe(expected);
  });

  it.each([
    'gemini-pro-orchestrator-neon',
    'gemini-pro-orchestrator',
    'gemini-pro-orchestrator-argon',
    'Orchestrator (Neon)',
    'auto',
    '',
    '   ',
    null,
    undefined,
    123,
  ])('추론 수준 접미사가 없는 값(%s)은 null을 반환한다', (modelName) => {
    expect(parseModelEffort(modelName)).toBeNull();
  });
});

describe('resolveContextWindowTokens — 모델별 윈도우 분모', () => {
  it('Gemini 계열 및 미식별 모델은 1,000,000, Claude 계열은 200,000을 반환한다', () => {
    expect(resolveContextWindowTokens('gemini-4-neon-xhigh')).toBe(1_000_000);
    expect(resolveContextWindowTokens('gemini-pro-orchestrator')).toBe(1_000_000);
    expect(resolveContextWindowTokens('claude-opus-5-5-high')).toBe(200_000);
    expect(resolveContextWindowTokens('Claude Sonnet 5.5 (Medium)')).toBe(200_000);
    expect(resolveContextWindowTokens('auto')).toBe(1_000_000);
    expect(resolveContextWindowTokens(undefined)).toBe(1_000_000);
  });
});

// ---------------------------------------------------------------------------
// 2. 단계별 생각 레벨 판정 및 전이 명령 판정
// ---------------------------------------------------------------------------

describe('evaluateThinkingGuard — 6개 활성 phase 및 무제한 상태 판정', () => {
  it('done과 null phase에서는 모델과 무관하게 unrestricted를 반환한다', () => {
    expect(evaluateThinkingGuard('done', 'gemini-4-neon-low').status).toBe('unrestricted');
    expect(evaluateThinkingGuard('done', 'auto').status).toBe('unrestricted');
    expect(evaluateThinkingGuard(null, 'gemini-pro-orchestrator').status).toBe('unrestricted');
  });

  it('planning(xhigh)에서 high·medium·미확인 모델은 차단하고 xhigh는 match, max는 above다', () => {
    expect(evaluateThinkingGuard('planning', 'gemini-4-neon-high')).toMatchObject({
      status: 'block',
      reason: 'below_min',
      required: 'xhigh',
      actual: 'high',
    });
    expect(evaluateThinkingGuard('planning', 'gemini-pro-orchestrator-neon')).toMatchObject({
      status: 'block',
      reason: 'unknown_effort',
      required: 'xhigh',
      actual: null,
    });
    expect(evaluateThinkingGuard('planning', 'gemini-4-neon-xhigh').status).toBe('match');
    expect(evaluateThinkingGuard('planning', 'gemini-4-neon-max').status).toBe('above');
  });

  it('implementation·verification(high)과 qa-setup·user-verification·pr-ready(medium) 기준을 정확히 판정한다', () => {
    for (const phase of ['implementation', 'verification']) {
      expect(evaluateThinkingGuard(phase, 'gemini-4-neon-medium').status).toBe('block');
      expect(evaluateThinkingGuard(phase, 'gemini-4-neon-high').status).toBe('match');
      expect(evaluateThinkingGuard(phase, 'gemini-4-neon-xhigh').status).toBe('above');
    }
    for (const phase of ['qa-setup', 'user-verification', 'pr-ready']) {
      expect(evaluateThinkingGuard(phase, 'gemini-4-neon-low').status).toBe('block');
      expect(evaluateThinkingGuard(phase, 'gemini-4-neon-medium').status).toBe('match');
      expect(evaluateThinkingGuard(phase, 'gemini-4-neon-high').status).toBe('above');
    }
  });
});

describe('evaluateTransitionGuard — 전이 명령 목표 단계 판정', () => {
  it('각 전이 명령의 목표 단계 최소 레벨을 기준으로 차단·허용을 가른다', () => {
    expect(evaluateTransitionGuard('pnpm wf start demo', 'gemini-4-neon-medium')).toMatchObject({
      status: 'block',
      targetPhase: 'planning',
      required: 'xhigh',
    });
    expect(evaluateTransitionGuard('pnpm wf start demo', 'gemini-4-neon-xhigh')).toBeNull();
    expect(evaluateTransitionGuard('pnpm wf ready-impl', 'gemini-4-neon-medium')).toMatchObject({
      status: 'block',
      targetPhase: 'implementation',
      required: 'high',
    });
    expect(evaluateTransitionGuard('node .claude/workflow.mjs rework', 'auto')).toMatchObject({
      status: 'block',
      targetPhase: 'implementation',
      reason: 'unknown_effort',
    });
    expect(evaluateTransitionGuard('pnpm wf start-verification', 'gemini-4-neon-high')).toBeNull();
    expect(evaluateTransitionGuard('pnpm wf approve-plan', 'gemini-4-neon-low')).toMatchObject({
      status: 'block',
      targetPhase: 'qa-setup',
      required: 'medium',
    });
    expect(evaluateTransitionGuard('pnpm wf approve-pr', 'gemini-4-neon-medium')).toBeNull();
  });

  it('비전이 명령과 커밋 메시지 문자열 언급은 null(통과)을 반환한다', () => {
    expect(evaluateTransitionGuard('pnpm wf status', 'gemini-4-neon-low')).toBeNull();
    expect(evaluateTransitionGuard('pnpm wf pass review', 'gemini-4-neon-low')).toBeNull();
    expect(
      evaluateTransitionGuard('git commit -m "pnpm wf start demo"', 'gemini-4-neon-low'),
    ).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 3. 트랜스크립트 정밀 토큰 측정 및 경보 구간
// ---------------------------------------------------------------------------

describe('extractLatestTranscriptTokens & classifyContextBand', () => {
  it('가장 마지막 PLANNER_RESPONSE의 input_tokens + cache_read_tokens를 추출하고 /compact 감소를 반영한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const tp = writeTranscript(repo, 't-basic.jsonl', [
      plannerLine(280_000, 100_000),
      '{"type":"GENERIC","content":"tool output"}',
      '{malformed-json-line',
      plannerLine(12_000, 48_000),
    ]);

    expect(extractLatestTranscriptTokens(tp)).toEqual({
      usedTokens: 60_000,
      source: 'transcript_tokens',
    });
  });

  it('끝 256 KiB가 단일 대형 도구 출력으로 채워져도 1 MiB 확장 스캔으로 직전 PLANNER_RESPONSE를 찾는다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const hugeToolLine = JSON.stringify({
      type: 'GENERIC',
      content: 'x'.repeat(300_000),
    });
    const tp = writeTranscript(repo, 't-large-tail.jsonl', [
      plannerLine(15_000, 340_000),
      hugeToolLine,
    ]);

    expect(extractLatestTranscriptTokens(tp)).toEqual({
      usedTokens: 355_000,
      source: 'transcript_tokens',
    });
  });

  it('PLANNER_RESPONSE가 없으면 파일 크기 기반(/ 3.5) 폴백을 반환한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const tp = writeTranscript(repo, 't-fallback.jsonl', [
      JSON.stringify({ type: 'USER_INPUT', content: 'a'.repeat(3_500) }),
    ]);

    const res = extractLatestTranscriptTokens(tp);
    expect(res?.source).toBe('file_size_fallback');
    expect(res?.usedTokens).toBeGreaterThan(950);
  });

  it('25% · 30% · 35% 경계값을 정확히 분류한다', () => {
    expect(classifyContextBand(0)).toBe(0);
    expect(classifyContextBand(0.2499)).toBe(0);
    expect(classifyContextBand(0.25)).toBe(25);
    expect(classifyContextBand(0.2999)).toBe(25);
    expect(classifyContextBand(0.3)).toBe(30);
    expect(classifyContextBand(0.3499)).toBe(30);
    expect(classifyContextBand(0.35)).toBe(35);
    expect(classifyContextBand(0.9)).toBe(35);
    expect(classifyContextBand(Number.NaN)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 4. 프로세스 E2E — PreToolUse 전이 전 차단 및 PreInvocation 2차 안전망
// ---------------------------------------------------------------------------

describe('thinking-gate-agy.mjs E2E — PreToolUse 전이 전 가드', () => {
  it('전이 명령 실행 직전에 목표 단계 최소 레벨 미만·미확인은 deny, 충족·커밋 메시지는 빈 stdout으로 통과한다', () => {
    const repo = makeRepo({ phase: 'qa-setup', git: false });

    const denied = runAgyThinkingGateHook(repo, {
      hookEventName: 'PreToolUse',
      modelName: 'gemini-4-neon-medium',
      commandLine: 'pnpm wf ready-impl',
    });
    expect(denied.status).toBe(0);
    const deniedOut = parsePreTool(denied.stdout);
    expect(deniedOut?.decision).toBe('deny');
    expect(deniedOut?.reason).toContain('implementation');
    expect(deniedOut?.reason).toContain('high');

    const deniedUnknown = runAgyThinkingGateHook(repo, {
      hookEventName: 'PreToolUse',
      modelName: 'gemini-pro-orchestrator-neon',
      commandLine: 'pnpm wf start demo',
    });
    expect(deniedUnknown.status).toBe(0);
    expect(parsePreTool(deniedUnknown.stdout)?.decision).toBe('deny');

    const allowed = runAgyThinkingGateHook(repo, {
      hookEventName: 'PreToolUse',
      modelName: 'gemini-4-neon-high',
      commandLine: 'pnpm wf ready-impl',
    });
    expect(allowed.status).toBe(0);
    expect(allowed.stdout).toBe('');

    const commitMsg = runAgyThinkingGateHook(repo, {
      hookEventName: 'PreToolUse',
      modelName: 'gemini-4-neon-low',
      commandLine: 'git commit -m "pnpm wf ready-impl 개선"',
    });
    expect(commitMsg.status).toBe(0);
    expect(commitMsg.stdout).toBe('');
  });
});

describe('thinking-gate-agy.mjs E2E — PreInvocation 생각 레벨 가드 및 캐시', () => {
  it('planning에서 medium·Orchestrator·auto는 반복 호출해도 매번 terminate로 차단한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });

    for (const modelName of ['gemini-4-neon-medium', 'gemini-pro-orchestrator', 'auto']) {
      for (const invocationNum of [1, 2]) {
        const res = runAgyThinkingGateHook(repo, {
          modelName,
          conversationId: 'conv-block-test',
          invocationNum,
        });
        expect(res.status).toBe(0);
        const out = parsePreInvocation(res.stdout);
        expect(out?.terminationBehavior).toBe('terminate');
        expect(out?.injectSteps?.[0]?.errorMessage?.userMessage).toContain('xhigh');
      }
    }
  });

  it('권장 일치(match)는 [!TIP], 초과(above)는 [!WARNING]을 1회만 출력하고 model systemMessage는 비운다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const convId = 'conv-cache-test';

    // 1회차: planning + xhigh → [!TIP]
    const r1 = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convId,
    });
    expect(r1.status).toBe(0);
    const out1 = parsePreInvocation(r1.stdout);
    expect(out1?.terminationBehavior).toBe('');
    expect(out1?.injectSteps?.[0]?.systemMessage?.systemMessage).toBe('');
    expect(out1?.injectSteps?.[0]?.systemMessage?.metadata?.user_markdown).toContain('[!TIP]');

    // 2회차: 동일 phase·level → 중복 억제(빈 stdout)
    const r2 = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convId,
    });
    expect(r2.status).toBe(0);
    expect(r2.stdout).toBe('');

    // phase를 qa-setup(medium 권장)으로 변경 + xhigh 유지 → [!WARNING] 1회 재출력
    fs.writeFileSync(
      path.join(repo, '.claude', 'workflow-state.json'),
      JSON.stringify({ feature: 'demo', phase: 'qa-setup' }),
    );
    const r3 = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convId,
    });
    const out3 = parsePreInvocation(r3.stdout);
    expect(out3?.injectSteps?.[0]?.systemMessage?.systemMessage).toBe('');
    expect(out3?.injectSteps?.[0]?.systemMessage?.metadata?.user_markdown).toContain('[!WARNING]');

    // 4회차: 동일 qa-setup + xhigh → 빈 stdout
    const r4 = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: convId,
    });
    expect(r4.stdout).toBe('');
  });

  it('done 상태에서는 생각 레벨을 제한하지 않고 빈 stdout으로 통과한다', () => {
    const repo = makeRepo({ phase: 'done', git: false });
    const res = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-low',
      conversationId: 'conv-done',
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
  });
});

// ---------------------------------------------------------------------------
// 5. 프로세스 E2E — 컨텍스트 25%·30%·35% 감시, 리마인드, /compact 리셋, 경로 격리
// ---------------------------------------------------------------------------

describe('thinking-gate-agy.mjs E2E — 컨텍스트 감시 및 경로 안전성', () => {
  it('25%([!NOTE]) → 30%([!WARNING]) → 35%([!CAUTION] + 6항목) 승격, 같은 턴 억제, 새 턴 리마인드, /compact 리셋을 수행한다', () => {
    const repo = makeRepo({ phase: 'done', git: false });
    const convId = 'conv-ctx-lifecycle';
    const tp = path.join(repo, 'transcript_full.jsonl');

    // 25% (250K / 1M)
    fs.writeFileSync(tp, `${plannerLine(50_000, 200_000)}\n`);
    const r25 = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 1,
      transcriptPath: tp,
    });
    const out25 = parsePreInvocation(r25.stdout);
    expect(out25?.terminationBehavior).toBe('');
    expect(out25?.injectSteps?.[0]?.systemMessage?.metadata?.user_markdown).toContain('[!NOTE]');
    expect(out25?.injectSteps?.[0]?.systemMessage?.systemMessage).not.toBe('');

    // 동일 25% 유지 → 중복 억제
    const r25Dup = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 2,
      transcriptPath: tp,
    });
    expect(r25Dup.stdout).toBe('');

    // 30% (300K / 1M)
    fs.writeFileSync(tp, `${plannerLine(50_000, 250_000)}\n`);
    const r30 = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 3,
      transcriptPath: tp,
    });
    expect(
      parsePreInvocation(r30.stdout)?.injectSteps?.[0]?.systemMessage?.metadata?.user_markdown,
    ).toContain('[!WARNING]');

    // 35% (360K / 1M) → [!CAUTION] + 6항목 경량 인계 포맷
    fs.writeFileSync(tp, `${plannerLine(60_000, 300_000)}\n`);
    const r35 = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 4,
      transcriptPath: tp,
    });
    const out35 = parsePreInvocation(r35.stdout);
    const md35 = out35?.injectSteps?.[0]?.systemMessage?.metadata?.user_markdown ?? '';
    expect(md35).toContain('[!CAUTION]');
    expect(md35).toContain('6항목');
    expect(out35?.injectSteps?.[0]?.systemMessage?.systemMessage).toContain('35%');

    // 35% 유지 + 같은 턴 연속 호출(invocationNum: 5) → 중복 억제
    const r35SameTurn = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 5,
      transcriptPath: tp,
    });
    expect(r35SameTurn.stdout).toBe('');

    // 35% 유지 + 새 사용자 턴(invocationNum: 1) → 리마인드 재출력
    const r35NewTurn = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 1,
      transcriptPath: tp,
    });
    expect(
      parsePreInvocation(r35NewTurn.stdout)?.injectSteps?.[0]?.systemMessage?.metadata
        ?.user_markdown,
    ).toContain('[!CAUTION]');

    // /compact 후 10% (100K / 1M)로 감소 → 경고 없음 + 캐시 리셋
    fs.writeFileSync(tp, `${plannerLine(100_000, 0)}\n`);
    const rCompact = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 1,
      transcriptPath: tp,
    });
    expect(rCompact.stdout).toBe('');

    // 다시 25% 도달 → 정상 재경보
    fs.writeFileSync(tp, `${plannerLine(250_000, 0)}\n`);
    const rReAlert = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-high',
      conversationId: convId,
      invocationNum: 1,
      transcriptPath: tp,
    });
    expect(
      parsePreInvocation(rReAlert.stdout)?.injectSteps?.[0]?.systemMessage?.metadata?.user_markdown,
    ).toContain('[!NOTE]');
  });

  it('경로 순회 문자가 포함된 conversationId도 격리된 임시 캐시 폴더 밖으로 파일을 쓰지 않는다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyThinkingGateHook(repo, {
      modelName: 'gemini-4-neon-xhigh',
      conversationId: '../../outside-escape',
    });
    expect(res.status).toBe(0);
    const cacheDir = path.join(res.tmpDir, 'monster-agy-thinking-guard');
    expect(fs.existsSync(cacheDir)).toBe(true);
    const files = fs.readdirSync(cacheDir);
    expect(files.length).toBe(1);
    expect(files[0]).toMatch(/^[a-f0-9]{24}\.json$/);
    expect(fs.existsSync(path.resolve(cacheDir, '../../outside-escape.json'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 6. 실물 .agents/hooks.json 등록 정합성
// ---------------------------------------------------------------------------

describe('.agents/hooks.json — thinking-context-guard 등록 정합성', () => {
  it('PreToolUse(run_command)와 PreInvocation(평면 배열)이 모두 등록되어 있고 스크립트가 존재한다', () => {
    const root = path.resolve(import.meta.dirname, '..', '..');
    const hooksJson = JSON.parse(
      fs.readFileSync(path.join(root, '.agents', 'hooks.json'), 'utf8'),
    ) as Record<string, unknown>;
    const entry = hooksJson['thinking-context-guard'] as
      | {
          PreToolUse?: Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
          PreInvocation?: Array<{ type?: string; command?: string }>;
        }
      | undefined;

    expect(entry).toBeDefined();
    expect(entry?.PreToolUse?.[0]?.matcher).toBe('run_command');
    expect(entry?.PreToolUse?.[0]?.hooks?.[0]?.command).toBe('node ./hooks/thinking-gate-agy.mjs');
    expect(entry?.PreInvocation?.[0]?.command).toBe('node ./hooks/thinking-gate-agy.mjs');
    expect(fs.existsSync(path.join(root, '.agents', 'hooks', 'thinking-gate-agy.mjs'))).toBe(true);
  });
});
