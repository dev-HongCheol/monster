/**
 * Antigravity 훅 승인 키워드 통일 · `;;` 질문 예외 · 하향 승인 턴 보완 회귀 테스트 (`F176a`).
 *
 * 1. 공백 엄격 제거 및 `기획승인` 통일 (`GATE_RULES` · `resolveExplicitApproval` · `human-gates-agy.mjs`).
 * 2. 하향 승인 턴 1회 조회 유예 (`planning` + `High` + `기획승인`: `invNum === 0`·`1` 허용, `2`·누락 차단).
 * 3. `;;` 질문 프리픽스 `PreInvocation` 예외 및 `v: 2` 캐시 보존 · 컨텍스트 경보 독립 유지.
 * 4. `;;` 질문 턴 `PreToolUse` 가드 유지 (`gate-scripts-agy.mjs` 편집 차단 · `thinking-gate-agy.mjs` 전이 차단 · `human-gates-agy.mjs` 게이트 차단).
 * 5. 실물 문서 정합성 (`CLAUDE.md` · `GEMINI.md` · `AGENTS.md` · 정본 문서 4종).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as shellParser from '../../.agents/hooks/shell-parser-agy.mjs';
import { evaluateThinkingGuard } from '../../.agents/hooks/thinking-gate-agy.mjs';
import {
  cleanupSandboxes,
  makeRepo,
  runAgyGateHook,
  runAgyHumanGateHook,
  runAgyThinkingGateHook,
} from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

const parserModule = shellParser as typeof shellParser & {
  extractLatestUserRequest?: (rawInput: string) => string;
  isQuestionBypassInput?: (lastUserInput: unknown) => boolean;
};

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

/** 질문 턴 특유 차단 사유(`;;` · `질문 턴`)와 정상 종료 코드(0)를 함께 검증해 거짓 초록을 방지한다. */
function expectQuestionBypassDeny(
  res: { status: number | null; stdout: string },
  label: string,
): void {
  expect(res.status, `${label}:exit`).toBe(0);
  const out = parsePreTool(res.stdout);
  expect(out?.decision, `${label}:decision`).toBe('deny');
  expect(out?.reason, `${label}:reason`).toContain(';;');
  expect(out?.reason, `${label}:reason`).toContain('질문 턴');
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

function wrapUserRequest(body: string, extra = ''): string {
  return `<USER_REQUEST>\n${body}\n</USER_REQUEST>${extra}`;
}

function readRepoDoc(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

// ---------------------------------------------------------------------------
// 1. 공백 엄격 제거 및 기획승인 통일
// ---------------------------------------------------------------------------

describe('F176a — 공백 엄격 제거 및 기획승인 통일', () => {
  it('GATE_RULES의 키워드와 denyReason이 공백 없는 새 표기를 정본으로 사용한다', () => {
    expect(shellParser.GATE_RULES.start.keyword).toBe('기획시작');
    expect(shellParser.GATE_RULES['approve-plan'].keyword).toBe('기획승인');
    expect(shellParser.GATE_RULES['approve-plan'].denyReason).toContain("'기획승인'");
    expect(shellParser.GATE_RULES['approve-plan'].denyReason).not.toContain('계획 승인');
    expect(shellParser.GATE_RULES['approve-pr'].keyword).toBe('PR승인');
    expect(shellParser.GATE_RULES['approve-pr'].denyReason).toContain("'PR승인'");
    expect(shellParser.GATE_RULES['approve-pr'].denyReason).not.toContain('PR 승인');
    expect(shellParser.GATE_RULES.rework.keyword).toBe('리워크');
  });

  it('공백 없는 단독 키워드(평문 및 XML 래퍼)만 승인으로 인정한다', () => {
    const cases: Array<[string, string]> = [
      ['기획시작', 'start'],
      ['  기획시작\n', 'start'],
      [wrapUserRequest('기획시작', '\n<ADDITIONAL_METADATA>meta</ADDITIONAL_METADATA>'), 'start'],
      ['기획승인', 'approve-plan'],
      [wrapUserRequest('기획승인'), 'approve-plan'],
      ['PR승인', 'approve-pr'],
      ['pr승인', 'approve-pr'],
      [wrapUserRequest('PR승인'), 'approve-pr'],
      ['리워크', 'rework'],
      ['구현복귀', 'rework'],
      [wrapUserRequest('구현복귀'), 'rework'],
    ];
    for (const [input, expected] of cases) {
      expect(shellParser.resolveExplicitApproval(input), input).toBe(expected);
      expect(
        shellParser.isExplicitApproval(
          input,
          expected as 'start' | 'approve-plan' | 'approve-pr' | 'rework',
        ),
      ).toBe(true);
    }
  });

  it('공백 포함 변형과 구 키워드(계획 승인·계획승인)를 모두 거부한다', () => {
    const rejected = [
      '기획 시작',
      '기획 승인',
      '계획 승인',
      '계획승인',
      'PR 승인',
      'pr 승인',
      '구현 복귀',
      wrapUserRequest('기획 승인'),
      wrapUserRequest('계획 승인'),
      wrapUserRequest('PR 승인'),
      wrapUserRequest('구현 복귀'),
    ];
    for (const input of rejected) {
      expect(shellParser.resolveExplicitApproval(input), input).toBeNull();
    }
  });

  it('human-gates-agy.mjs의 pr-ready 외 단계 조기 머지 차단 문구가 PR승인을 사용한다', () => {
    const repo = makeRepo({ phase: 'user-verification' });
    const res = runAgyHumanGateHook(repo, 'gh pr merge 1 --squash', {
      lastUserInput: 'PR승인',
      modelName: 'Gemini Helium (High)',
    });
    expect(res.status).toBe(0);
    const out = parsePreTool(res.stdout);
    expect(out?.decision).toBe('deny');
    expect(out?.reason).toContain("'PR승인'");
    expect(out?.reason).not.toContain("'PR 승인'");
  });
});

// ---------------------------------------------------------------------------
// 2. 하향 승인 턴 1회 조회 유예
// ---------------------------------------------------------------------------

describe('F176a — 하향 승인 턴 1회 조회 유예', () => {
  it('planning + High + 기획승인에서 invNum 0·1은 qa-setup 기준으로 통과하고 배너를 보류한다', () => {
    for (const invocationNum of [0, 1]) {
      const verdict = evaluateThinkingGuard('planning', 'Gemini Helium (High)', {
        lastUserInput: '기획승인',
        invocationNum,
      });
      expect(verdict.status, `invNum=${invocationNum}`).toBe('match');
      if (verdict.status === 'match') {
        expect(verdict.phase).toBe('qa-setup');
        expect(verdict.required).toBe('high');
        expect(verdict.deferBanner).toBe(true);
      }
    }
  });

  it('planning + High + 기획승인에서 invNum 2와 누락(undefined)은 planning(xhigh) 기준으로 차단한다', () => {
    for (const invocationNum of [2, undefined]) {
      const verdict = evaluateThinkingGuard('planning', 'Gemini Helium (High)', {
        lastUserInput: '기획승인',
        invocationNum,
      });
      expect(verdict.status, `invNum=${String(invocationNum)}`).toBe('block');
      if (verdict.status === 'block') {
        expect(verdict.phase).toBe('planning');
        expect(verdict.required).toBe('xhigh');
        expect(verdict.reason).toBe('below_min');
      }
    }
  });

  it('PreInvocation 실실행에서 invNum 0·1 무출력 통과, invNum 2 차단, 전이 후 qa-setup 배너 1회 출력', () => {
    const repo = makeRepo({ phase: 'planning' });
    const conv = 'conv-downgrade-grace';

    const inv0 = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Helium (High)',
      conversationId: conv,
      invocationNum: 0,
      lastUserInput: wrapUserRequest('기획승인'),
    });
    expect(inv0.status).toBe(0);
    expect(inv0.stdout).toBe('');

    const inv1 = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Helium (High)',
      conversationId: conv,
      invocationNum: 1,
      lastUserInput: wrapUserRequest('기획승인'),
    });
    expect(inv1.status).toBe(0);
    expect(inv1.stdout).toBe('');

    // 상태 변경 없이 invNum 2에 도달하면 차단된다.
    const inv2Blocked = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Helium (High)',
      conversationId: conv,
      invocationNum: 2,
      lastUserInput: wrapUserRequest('기획승인'),
    });
    expect(inv2Blocked.status).toBe(0);
    expect(parsePreInvocation(inv2Blocked.stdout)?.terminationBehavior).toBe('terminate');

    // invNum 1 시점에 qa-setup으로 전이된 경우 invNum 2는 qa-setup [!TIP] 배너를 1회 출력한다.
    const statePath = path.join(repo, '.claude', 'workflow-state.json');
    const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>;
    fs.writeFileSync(statePath, JSON.stringify({ ...state, phase: 'qa-setup' }, null, 2));

    const inv2AfterTransition = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Helium (High)',
      conversationId: conv,
      invocationNum: 2,
      lastUserInput: wrapUserRequest('기획승인'),
    });
    expect(inv2AfterTransition.status).toBe(0);
    const out = parsePreInvocation(inv2AfterTransition.stdout);
    expect(out?.terminationBehavior).toBeUndefined();
    const sysMsg = out?.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
    expect(sysMsg).toContain('[!TIP]');
    expect(sysMsg).toContain('qa-setup');
  });

  it('planning + Medium + 기획승인은 invNum 0·1 모두 qa-setup(high) 미달로 차단한다', () => {
    for (const invocationNum of [0, 1]) {
      const verdict = evaluateThinkingGuard('planning', 'Gemini Helium (Medium)', {
        lastUserInput: '기획승인',
        invocationNum,
      });
      expect(verdict.status, `invNum=${invocationNum}`).toBe('block');
      if (verdict.status === 'block') {
        expect(verdict.phase).toBe('qa-setup');
        expect(verdict.required).toBe('high');
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 3. `;;` 질문 프리픽스 PreInvocation 예외 및 캐시 보존
// ---------------------------------------------------------------------------

describe('F176a — ;; 질문 프리픽스 예외 및 캐시 보존', () => {
  it('extractLatestUserRequest와 isQuestionBypassInput을 export하고 경계 입력을 정확히 판별한다', () => {
    expect(typeof parserModule.extractLatestUserRequest).toBe('function');
    expect(typeof parserModule.isQuestionBypassInput).toBe('function');

    const isBypass = parserModule.isQuestionBypassInput!;
    // 허용 케이스
    expect(isBypass(';; 지금 변경 파일 몇 개야?')).toBe(true);
    expect(isBypass('  \t\r\n;;질문')).toBe(true);
    expect(
      isBypass(wrapUserRequest(';; 질문', '\n<ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>')),
    ).toBe(true);
    expect(isBypass(`${wrapUserRequest('일반 요청')}\n${wrapUserRequest(';; 후속 질문')}`)).toBe(
      true,
    );

    // 거부 케이스
    expect(isBypass('')).toBe(false);
    expect(isBypass(null)).toBe(false);
    expect(isBypass(undefined)).toBe(false);
    expect(isBypass('; 단일 세미콜론')).toBe(false);
    expect(isBypass('\u00A0;; NBSP 선행')).toBe(false);
    expect(isBypass('\u3000;; 전각 공백 선행')).toBe(false);
    expect(isBypass(`${wrapUserRequest(';; 이전 질문')}\n${wrapUserRequest('일반 요청')}`)).toBe(
      false,
    );
    expect(isBypass(`${wrapUserRequest(';; 이전 질문')}\n${wrapUserRequest('   ')}`)).toBe(false);
    expect(isBypass('<ADDITIONAL_METADATA>;; 메타만</ADDITIONAL_METADATA>')).toBe(false);
    expect(isBypass('<USER_REQUEST>;; 닫히지 않음')).toBe(false);
    expect(isBypass('외부 평문 <USER_REQUEST>;; 질문</USER_REQUEST>')).toBe(false);
    expect(isBypass('<USER_REQUEST><USER_REQUEST>;; 중첩</USER_REQUEST></USER_REQUEST>')).toBe(
      false,
    );
    // I1 회귀: 바깥 평문이 `;;`로 시작해도 XML 래퍼 태그가 섞였거나 미완성이면 거부한다.
    expect(isBypass(';; 이전 질문 <USER_REQUEST>일반 작업 요청</USER_REQUEST>')).toBe(false);
    expect(isBypass(';; 이전 질문 <USER_REQUEST>미완성')).toBe(false);
    expect(isBypass(';; 이전 질문 <USER_REQUEST')).toBe(false);
  });

  it('evaluateThinkingGuard 단위 매트릭스: 낮은·미확인 모델 × invocationNum 9조합 모두 question_bypass다', () => {
    for (const modelName of ['Gemini Helium (Medium)', 'auto', undefined]) {
      for (const invocationNum of [0, 1, undefined]) {
        const verdict = evaluateThinkingGuard('planning', modelName, {
          lastUserInput: wrapUserRequest(';; 현재 상태가 뭐야?'),
          invocationNum,
        });
        expect(verdict.status, `${String(modelName)} / invNum=${String(invocationNum)}`).toBe(
          'question_bypass',
        );
        if (verdict.status === 'question_bypass') {
          expect(verdict.deferBanner).toBe(true);
          expect(verdict.phase).toBe('planning');
        }
      }
    }
  });

  it('planning의 낮은·미확인 모델 ;; 질문 대표 스모크는 통과하고 배너·캐시를 건드리지 않는다', () => {
    const repo = makeRepo({ phase: 'planning' });
    const conv = 'conv-question-bypass';

    // 먼저 정상 레벨(xhigh)로 캐시(phase=planning, effort=xhigh)를 채운다.
    const first = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Neon (XHigh)',
      conversationId: conv,
      invocationNum: 0,
      lastUserInput: wrapUserRequest('일반 기획 요청'),
    });
    expect(first.status).toBe(0);
    expect(
      parsePreInvocation(first.stdout)?.injectSteps?.[0]?.systemMessage?.systemMessage,
    ).toContain('planning');
    const cachePath = cachePathFor(first.tmpDir, conv);
    const cacheBefore = JSON.parse(fs.readFileSync(cachePath, 'utf8'));

    // 모델·호출 번호 모든 축 값을 최소 1회씩 실제 프로세스로 검증한다(9조합 전수는 위 단위 테스트가 보장).
    for (const [modelName, invocationNum] of [
      ['Gemini Helium (Medium)', 0],
      ['auto', 1],
      [undefined, undefined],
    ] as const) {
      const res = runAgyThinkingGateHook(repo, {
        modelName,
        conversationId: conv,
        invocationNum,
        lastUserInput: wrapUserRequest(';; 현재 상태가 뭐야?'),
      });
      expect(res.status).toBe(0);
      expect(res.stdout, `${String(modelName)} / invNum=${String(invocationNum)}`).toBe('');
    }

    const cacheAfter = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    expect(cacheAfter).toEqual(cacheBefore);

    // 같은 낮은 모델에서 일반 요청(비-;;)을 보내면 즉시 차단된다.
    const blocked = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Helium (Medium)',
      conversationId: conv,
      invocationNum: 0,
      lastUserInput: wrapUserRequest('파일 수정해줘'),
    });
    expect(blocked.status).toBe(0);
    expect(parsePreInvocation(blocked.stdout)?.terminationBehavior).toBe('terminate');

    // 원래 충족 레벨(xhigh)로 복귀하면 캐시가 보존되어 배너가 중복 출력되지 않는다.
    const resumed = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Neon (XHigh)',
      conversationId: conv,
      invocationNum: 0,
      lastUserInput: wrapUserRequest('이어서 진행'),
    });
    expect(resumed.status).toBe(0);
    expect(resumed.stdout).toBe('');
  });

  it('implementation 낮은 모델 ;; 질문에서도 컨텍스트 25%·35% 경보는 독립적으로 출력된다', () => {
    const repo = makeRepo({ phase: 'implementation' });
    const conv = 'conv-question-context';

    const t25 = writeTranscriptTokens(repo, 't25.jsonl', 260_000);
    const res25 = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Helium (Low)',
      conversationId: conv,
      invocationNum: 0,
      lastUserInput: wrapUserRequest(';; 구조 설명해줘'),
      transcriptPath: t25,
    });
    expect(res25.status).toBe(0);
    const out25 = parsePreInvocation(res25.stdout);
    expect(out25?.terminationBehavior).toBeUndefined();
    const msg25 = out25?.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
    expect(msg25).toContain('[!NOTE]');
    expect(msg25).toContain('26.0%');
    expect(msg25).not.toContain('생각 레벨 확인');

    const t35 = writeTranscriptTokens(repo, 't35.jsonl', 360_000);
    const res35 = runAgyThinkingGateHook(repo, {
      modelName: 'Gemini Helium (Medium)',
      conversationId: conv,
      invocationNum: 0,
      lastUserInput: wrapUserRequest(';; 계속 물어봐도 돼?'),
      transcriptPath: t35,
    });
    expect(res35.status).toBe(0);
    const out35 = parsePreInvocation(res35.stdout);
    expect(out35?.terminationBehavior).toBeUndefined();
    const msg35 = out35?.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
    expect(msg35).toContain('[!CAUTION]');
    expect(msg35).toContain('35%');
  });
});

// ---------------------------------------------------------------------------
// 4. `;;` 질문 턴 PreToolUse 가드 유지
// ---------------------------------------------------------------------------

describe('F176a — ;; 질문 턴 PreToolUse 가드 유지', () => {
  it('gate-scripts-agy.mjs는 ;; 질문 턴에서 편집 가능한 코드·문서 파일도 deny로 차단한다', () => {
    const implRepo = makeRepo({ phase: 'implementation' });
    const codeBlocked = runAgyGateHook(implRepo, {
      toolName: 'edit_file',
      filePath: 'game/assets/scripts/logic/Foo.ts',
      lastUserInput: wrapUserRequest(';; 이 파일 뭐 하는 파일이야?'),
    });
    expect(codeBlocked.status).toBe(0);
    const codeOut = parsePreTool(codeBlocked.stdout);
    expect(codeOut?.decision).toBe('deny');
    expect(codeOut?.reason).toContain(';;');

    const planRepo = makeRepo({ phase: 'planning' });
    const docBlocked = runAgyGateHook(planRepo, {
      toolName: 'write_file',
      filePath: 'docs/development/sessions/notes.md',
      lastUserInput: ';; 요약만 해줘',
    });
    expect(docBlocked.status).toBe(0);
    const docOut = parsePreTool(docBlocked.stdout);
    expect(docOut?.decision).toBe('deny');
    expect(docOut?.reason).toContain(';;');

    const doneRepo = makeRepo({ phase: 'done' });
    const doneDocBlocked = runAgyGateHook(doneRepo, {
      toolName: 'edit_file',
      filePath: 'docs/development/sessions/done-notes.md',
      lastUserInput: wrapUserRequest(';; 정리해줘'),
    });
    expect(doneDocBlocked.status).toBe(0);
    const doneDocOut = parsePreTool(doneDocBlocked.stdout);
    expect(doneDocOut?.decision).toBe('deny');
    expect(doneDocOut?.reason).toContain(';;');

    // 상시 금지 파일(`.claude/workflow-state.json`, `.meta`)은 기존 차단 사유가 우선한다.
    const stateBlocked = runAgyGateHook(implRepo, {
      toolName: 'edit_file',
      filePath: '.claude/workflow-state.json',
      lastUserInput: wrapUserRequest(';; 상태 파일 확인'),
    });
    const stateOut = parsePreTool(stateBlocked.stdout);
    expect(stateOut?.decision).toBe('deny');
    expect(stateOut?.reason).toContain('workflow-state.json');
    expect(stateOut?.reason).not.toContain('질문 턴');

    const metaBlocked = runAgyGateHook(implRepo, {
      toolName: 'write_file',
      filePath: 'game/assets/scripts/logic/Foo.ts.meta',
      lastUserInput: wrapUserRequest(';; meta 확인'),
    });
    const metaOut = parsePreTool(metaBlocked.stdout);
    expect(metaOut?.decision).toBe('deny');
    expect(metaOut?.reason).toContain('.meta');
    expect(metaOut?.reason).not.toContain('질문 턴');
  });

  it(';; 질문 턴 명령 정책 단위 매트릭스: C1 11행 · C2 24행 · M3 1행 차단, 읽기 전용 17행 허용(총 53행 전수)', () => {
    const c1Cases = [
      ['qa-setup', 'pnpm wf ready-impl', 'Gemini Helium (Medium)'],
      ['qa-setup', 'pnpm wf ready-impl', 'Gemini Helium (High)'],
      ['implementation', 'pnpm wf start-verification', 'Gemini Helium (High)'],
      ['verification', 'pnpm wf pass review', 'Gemini Helium (Medium)'],
      ['verification', 'pnpm wf invalidate', 'Gemini Helium (Medium)'],
      ['pr-ready', 'pnpm wf pr-done', 'Gemini Helium (Low)'],
      ['done', 'pnpm wf start next-slice', 'Gemini Neon (XHigh)'],
      ['planning', 'pnpm wf approve-plan', 'Gemini Helium (High)'],
      ['user-verification', 'pnpm wf approve-pr', 'Gemini Helium (Medium)'],
      ['user-verification', 'pnpm wf rework', 'Gemini Helium (High)'],
      ['verification', 'corepack pnpm wf invalidate', 'Gemini Helium (Medium)'],
    ] as const;
    for (const [phase, cmd, modelName] of c1Cases) {
      const verdict = evaluateThinkingGuard(phase, modelName, {
        lastUserInput: wrapUserRequest(';; 상태 궁금해'),
      });
      expect(verdict.status, `C1 guard:${phase}/${cmd}/${modelName}`).toBe('question_bypass');
      const denial = shellParser.getQuestionBypassCommandDenial(cmd);
      expect(denial, `C1 cmd:${cmd}`).not.toBeNull();
      expect(denial, `C1 reason:${cmd}`).toContain(';;');
      expect(denial, `C1 reason:${cmd}`).toContain('질문 턴');
    }

    const c2Commands = [
      'gh pr ready',
      'gh pr merge --squash',
      'git add docs/development/next-up.md',
      'git commit -m "chore: test"',
      'git push origin feat/demo',
      'git branch new-branch',
      'git branch --color review-demo',
      'git branch --column review-demo',
      'git branch --contains HEAD review-demo',
      'git tag --color review-demo',
      'git tag --column review-demo',
      'git branch --set-upstream-to=origin/main',
      'git update-index --add foo',
      'git config user.name evil',
      'git config set core.test --get',
      'git -c core.pager=sh log',
      'git grep -O sh foo',
      'gh pr create --fill',
      'Set-Content notes.md foo',
      'rg --pre sh foo',
      'echo "$(echo ok > notes.md)"',
      'echo "$(echo "$(echo "$(echo "$(echo "$(pnpm wf invalidate)")")")")"',
      'corepack pnpm wf status',
      'node .claude/lib/gbrain-sync.mjs',
    ] as const;
    for (const cmd of c2Commands) {
      const denial = shellParser.getQuestionBypassCommandDenial(cmd);
      expect(denial, `C2 cmd:${cmd}`).not.toBeNull();
      expect(denial, `C2 reason:${cmd}`).toContain(';;');
      expect(denial, `C2 reason:${cmd}`).toContain('질문 턴');
    }

    // M3: 혼합 입력(`;; 기획시작`)은 승인으로 인정되지 않으며 질문 턴 명령 가드에 걸린다.
    expect(parserModule.isQuestionBypassInput?.(wrapUserRequest(';; 기획시작'))).toBe(true);
    expect(shellParser.resolveExplicitApproval(wrapUserRequest(';; 기획시작'))).toBeNull();
    const m3Denial = shellParser.getQuestionBypassCommandDenial('pnpm wf start next-slice');
    expect(m3Denial).toContain(';;');
    expect(m3Denial).toContain('질문 턴');

    const readOnlyCommands = [
      'pnpm wf status',
      'node .claude/workflow.mjs steps planning',
      'pnpm wf check-docs',
      'git status',
      'git --no-optional-locks status',
      'git branch --show-current',
      'git branch --contains',
      'git branch --contains HEAD',
      'git branch --color --list "feat/*"',
      'git branch "--color=always" --list "feat/*"',
      'git tag --merged',
      'git tag --points-at HEAD',
      'git tag --list "v*"',
      'git config --get user.name',
      'git config get core.repositoryformatversion',
      'git log -- .claude/lib/gbrain-sync.mjs',
      'gh pr view',
    ] as const;
    for (const cmd of readOnlyCommands) {
      expect(shellParser.getQuestionBypassCommandDenial(cmd), `readonly:${cmd}`).toBeNull();
    }
  });

  it('C1 대표 스모크: 전이 레벨을 충족하는 High 모델에서도 ;; 질문 턴 ready-impl은 두 훅 모두 질문 사유로 deny한다', () => {
    // High 모델은 qa-setup → implementation(high) 전이 가드를 통과하므로, 질문 가드 제거 시 통과해 거짓 초록이 생기지 않는다.
    const repo = makeRepo({ phase: 'qa-setup' });
    const thinkingRes = runAgyThinkingGateHook(repo, {
      hookEventName: 'PreToolUse',
      modelName: 'Gemini Helium (High)',
      commandLine: 'pnpm wf ready-impl',
      lastUserInput: wrapUserRequest(';; 상태 궁금해'),
    });
    expectQuestionBypassDeny(thinkingRes, 'C1 thinking');

    const humanRes = runAgyHumanGateHook(repo, 'pnpm wf ready-impl', {
      modelName: 'Gemini Helium (High)',
      lastUserInput: wrapUserRequest(';; 상태 궁금해'),
    });
    expectQuestionBypassDeny(humanRes, 'C1 human');
  });

  it('C2 대표 스모크: 실 git pr-ready 저장소에서 일반 입력은 auto_approve지만 ;; 질문 턴은 두 훅 모두 질문 사유로 deny한다', () => {
    const repo = makeRepo({ phase: 'pr-ready', feature: 'demo', git: true });
    const nextUpAbs = path.join(repo, 'docs', 'development', 'next-up.md');
    fs.mkdirSync(path.dirname(nextUpAbs), { recursive: true });
    fs.writeFileSync(nextUpAbs, '# next-up\n', 'utf8');

    // 대조군: 일반 입력에서는 두 명령 모두 human-gates-agy가 auto_approve로 통과시킨다.
    const readyControl = runAgyHumanGateHook(repo, 'gh pr ready', {
      envOverride: { GH_REPO: undefined },
    });
    expect(readyControl.status).toBe(0);
    expect(parsePreTool(readyControl.stdout)).toEqual({ decision: 'auto_approve' });

    const addControl = runAgyHumanGateHook(repo, 'git add docs/development/next-up.md');
    expect(addControl.status).toBe(0);
    expect(parsePreTool(addControl.stdout)).toEqual({ decision: 'auto_approve' });

    // 같은 저장소에서 ;; 질문 턴으로 실행하면 자동 승인이 억제되고 두 훅 모두 질문 턴 특유 사유로 deny한다.
    for (const cmd of ['gh pr ready', 'git add docs/development/next-up.md']) {
      const humanRes = runAgyHumanGateHook(repo, cmd, {
        modelName: 'Gemini Helium (Medium)',
        lastUserInput: wrapUserRequest(';; 지금 머지 상태가 어때?'),
        envOverride: { GH_REPO: undefined },
      });
      expectQuestionBypassDeny(humanRes, `C2 human:${cmd}`);

      const thinkingRes = runAgyThinkingGateHook(repo, {
        hookEventName: 'PreToolUse',
        modelName: 'Gemini Helium (Medium)',
        commandLine: cmd,
        lastUserInput: wrapUserRequest(';; 지금 머지 상태가 어때?'),
      });
      expectQuestionBypassDeny(thinkingRes, `C2 thinking:${cmd}`);
    }
  });

  it('M3 대표 스모크: ;; 기획시작 혼합 입력에서도 wf start는 두 훅 모두 질문 사유로 deny한다', () => {
    const repo = makeRepo({ phase: 'done' });
    const thinkingRes = runAgyThinkingGateHook(repo, {
      hookEventName: 'PreToolUse',
      modelName: 'Gemini Neon (XHigh)',
      commandLine: 'pnpm wf start next-slice',
      lastUserInput: wrapUserRequest(';; 기획시작'),
    });
    expectQuestionBypassDeny(thinkingRes, 'M3 thinking');

    const humanRes = runAgyHumanGateHook(repo, 'pnpm wf start next-slice', {
      modelName: 'Gemini Neon (XHigh)',
      lastUserInput: wrapUserRequest(';; 기획시작'),
    });
    expectQuestionBypassDeny(humanRes, 'M3 human');
  });

  it('읽기 전용 대표 스모크: ;; 질문 턴에서 wf·git 조회 명령은 두 훅 모두 빈 stdout으로 통과한다', () => {
    const repo = makeRepo({ phase: 'qa-setup' });
    for (const cmd of ['pnpm wf status', 'git status']) {
      const humanRes = runAgyHumanGateHook(repo, cmd, {
        modelName: 'Gemini Helium (Medium)',
        lastUserInput: wrapUserRequest(';; 지금 단계 뭐야?'),
      });
      expect(humanRes.status).toBe(0);
      expect(humanRes.stdout, `human:${cmd}`).toBe('');

      const thinkingRes = runAgyThinkingGateHook(repo, {
        hookEventName: 'PreToolUse',
        modelName: 'Gemini Helium (Medium)',
        commandLine: cmd,
        lastUserInput: wrapUserRequest(';; 지금 단계 뭐야?'),
      });
      expect(thinkingRes.status).toBe(0);
      expect(thinkingRes.stdout, `thinking:${cmd}`).toBe('');
    }
  });
});

// ---------------------------------------------------------------------------
// 5. 실물 문서 정합성
// ---------------------------------------------------------------------------

describe('F176a — 실물 문서 정합성', () => {
  it('루트 지침 3종이 새 공백 없는 승인 키워드를 사용한다', () => {
    const claudeMd = readRepoDoc('CLAUDE.md');
    expect(claudeMd).toContain('`기획승인`');
    expect(claudeMd).toContain('`PR승인`');
    expect(claudeMd).toContain('`구현복귀`');
    expect(claudeMd).not.toContain('계획 승인');
    expect(claudeMd).not.toContain('PR 승인');
    expect(claudeMd).not.toContain('구현 복귀');

    const geminiMd = readRepoDoc('GEMINI.md');
    expect(geminiMd).toContain('`기획시작`·`기획승인`·`PR승인`·`리워크`·`구현복귀`');
    expect(geminiMd).toContain(';;');
    expect(geminiMd).not.toContain('계획 승인');
    expect(geminiMd).not.toContain('PR 승인');

    const agentsMd = readRepoDoc('AGENTS.md');
    expect(agentsMd).toContain('`기획승인`');
    expect(agentsMd).toContain('`PR승인`');
    expect(agentsMd).not.toContain('계획 승인');
    expect(agentsMd).not.toContain('PR 승인');
  });

  it('정본 문서 4종이 새 키워드와 ;; 질문 예외를 반영한다', () => {
    const wfReadme = readRepoDoc('docs/development/workflow/README.md');
    expect(wfReadme).toContain('기획승인');
    expect(wfReadme).toContain('PR승인');
    expect(wfReadme).toContain(';;');

    const planningDoc = readRepoDoc('docs/development/workflow/planning.md');
    expect(planningDoc).toContain('기획승인');
    expect(planningDoc).not.toContain('계획 승인');

    const userVerDoc = readRepoDoc('docs/development/workflow/user-verification.md');
    expect(userVerDoc).toContain('PR승인');
    expect(userVerDoc).not.toContain('PR 승인');

    const opsEnv = readRepoDoc('docs/development/spec/ops-environment.md');
    expect(opsEnv).toContain('기획승인');
    expect(opsEnv).toContain('PR승인');
  });
});
