/**
 * Antigravity(Gemini) 공존 코어 하네스(PR 1a) 회귀 테스트.
 *
 * 계획서 §3.1의 6개 계약과 1차 독립 코드 리뷰 지적 사항(P0~P3)을 실제 훅 프로세스와
 * 순수 판정 함수로 검증한다.
 * - `gate-scripts-agy.mjs`: 6개 phase × 11경로 66쌍 `editDenialReasonForFile` 단위 매트릭스 +
 *   6개 phase 전수 대표 10쌍 Claude/Antigravity 2훅 동치 스모크, 허용 시 빈 stdout, `.agents/` 하위 실행·경로 해석,
 *   빈 `Path` 폴백, 심볼릭 링크/junction 실경로 정규화, fail-closed 예외 처리
 * - `human-gates-agy.mjs`: 사람 게이트 4종 미승인 `deny`·채팅 키워드 승인 시 빈 stdout(대소문자·따옴표·공백 경로·리다이렉션·백틱 포함),
 *   일반 명령 빈 stdout, stdin 파싱 실패 시 `force_ask`
 * - `session-check-agy.mjs`: 정상 무경고, `.gbrain-lock/lock` 디렉터리 락 타 세션 점유 경고,
 *   방금 기동된 자기 세션 락 및 죽은 PID stale lock 무경고, `gstack` 누락 및 다중 표면 탐색
 * - `CSO_PATHS`: `.agents/` 설정·훅 변경의 보안 점검 대상 판정
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { evaluateHumanGate } from '../../.agents/hooks/human-gates-agy.mjs';
import { extractWorkflowGateCommands, GATE_RULES } from '../../.agents/hooks/shell-parser-agy.mjs';
import { editDenialReasonForFile } from '../../.claude/hooks/gate-scripts.mjs';
import { applicableGates } from '../../.claude/lib/change-set.mjs';
import {
  cleanupSandboxes,
  createRepoLinkAlias,
  DELIVERED_PHASES,
  makeRepo,
  runAgyGateHook,
  runAgyHumanGateHook,
  runAgySessionCheckHook,
  runGateHook,
} from './helpers/WfSandbox';

afterAll(cleanupSandboxes);

/** `gate-scripts-agy.mjs` 출력을 파싱한다. 허용(빈 출력)이면 `null`, 차단이면 JSON 객체를 반환한다. */
function parseAgyGate(stdout: string): { decision: string; reason?: string } | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as { decision: string; reason?: string };
}

/** `session-check-agy.mjs` 출력에서 CLI 호환 `<hook-banner>` `systemMessage`들을 모으고 `metadata` 부재를 검증한다. */
function extractUserMarkdowns(stdout: string): string[] {
  const trimmed = stdout.trim();
  if (trimmed === '' || trimmed === '{}') return [];
  const parsed = JSON.parse(trimmed) as {
    injectSteps?: Array<{ systemMessage?: { systemMessage?: string; metadata?: unknown } }>;
  };
  for (const step of parsed.injectSteps ?? []) {
    expect(step.systemMessage?.metadata).toBeUndefined();
  }
  return (parsed.injectSteps ?? [])
    .map((s) => s.systemMessage?.systemMessage)
    .filter((m): m is string => typeof m === 'string' && m.includes('<hook-banner>'));
}

// ---------------------------------------------------------------------------
// 1~3. gate-scripts-agy.mjs — 단계별 편집 잠금 동치성, 빈 stdout, 경로 해석
// ---------------------------------------------------------------------------

describe('gate-scripts-agy.mjs — 단계별 편집 잠금', () => {
  const targetCases: Array<{ label: string; relPath: string; editableIn: Set<string> }> = [
    {
      label: '게임 코드',
      relPath: 'game/assets/scripts/logic/Foo.ts',
      editableIn: new Set(['implementation', 'verification']),
    },
    {
      label: '테스트 코드',
      relPath: 'tests/workflow/Sample.test.ts',
      editableIn: new Set(['qa-setup', 'implementation', 'verification']),
    },
    {
      label: '.agents/hooks.json',
      relPath: '.agents/hooks.json',
      editableIn: new Set(['implementation', 'verification']),
    },
    {
      label: '.agents/hooks/*.mjs',
      relPath: '.agents/hooks/gate-scripts-agy.mjs',
      editableIn: new Set(['implementation', 'verification']),
    },
    {
      label: '.agents/hooks/ 비코드 파일 (isCheckConfig 단독 검증)',
      relPath: '.agents/hooks/README.txt',
      editableIn: new Set(['implementation', 'verification']),
    },
    {
      label: 'GEMINI.md',
      relPath: 'GEMINI.md',
      editableIn: new Set(['implementation', 'verification']),
    },
    {
      label: '대소문자 변형 (.AGENTS/Hooks.JSON)',
      relPath: '.AGENTS/Hooks.JSON',
      editableIn: new Set(['implementation', 'verification']),
    },
    {
      label: '대소문자 변형 (gemini.md)',
      relPath: 'gemini.md',
      editableIn: new Set(['implementation', 'verification']),
    },
    {
      label: '상태 파일 (.claude/workflow-state.json)',
      relPath: '.claude/workflow-state.json',
      editableIn: new Set(),
    },
    {
      label: '상태 파일 대소문자 변형 (.CLAUDE/Workflow-State.JSON)',
      relPath: '.CLAUDE/Workflow-State.JSON',
      editableIn: new Set(),
    },
    {
      label: '일반 문서',
      relPath: 'docs/development/sessions/sample-plan.md',
      editableIn: new Set(DELIVERED_PHASES),
    },
  ];

  it('단위 매트릭스: 6개 phase × 11경로 전체 66쌍의 editDenialReasonForFile 허용·차단과 사유 유형이 일치한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });

    for (const phase of DELIVERED_PHASES) {
      for (const tc of targetCases) {
        const expectedAllowed = tc.editableIn.has(phase);
        const reason = editDenialReasonForFile(repo, tc.relPath, () => phase);

        if (expectedAllowed) {
          expect(reason, `allow: ${phase} / ${tc.label}`).toBeNull();
        } else {
          expect(reason, `deny: ${phase} / ${tc.label}`).not.toBeNull();
          if (tc.relPath.toLowerCase() === '.claude/workflow-state.json') {
            expect(reason, `state reason: ${phase} / ${tc.label}`).toContain('workflow-state.json');
          } else {
            expect(reason, `phase reason: ${phase} / ${tc.label}`).toContain(`phase="${phase}"`);
          }
        }
      }
    }
  });

  it('대표 2훅 동치 스모크: 6개 phase 전수 10쌍에서 Claude 훅과 Antigravity 훅이 동일하게 허용·차단한다', () => {
    // 6개 DELIVERED_PHASES 모두가 실제 상태 파일 로딩·경로 추출·빈 stdout·차단 사유 일치를 최소 1회 이상 검증한다.
    const smokeByPhase: Array<{ phase: string; relPaths: string[] }> = [
      {
        phase: 'planning',
        relPaths: ['game/assets/scripts/logic/Foo.ts', 'docs/development/sessions/sample-plan.md'],
      },
      {
        phase: 'qa-setup',
        relPaths: ['tests/workflow/Sample.test.ts', 'game/assets/scripts/logic/Foo.ts'],
      },
      {
        phase: 'implementation',
        relPaths: ['.agents/hooks.json', '.claude/workflow-state.json'],
      },
      {
        phase: 'verification',
        relPaths: ['GEMINI.md'],
      },
      {
        phase: 'user-verification',
        relPaths: ['tests/workflow/Sample.test.ts'],
      },
      {
        phase: 'pr-ready',
        relPaths: ['docs/development/sessions/sample-plan.md', 'game/assets/scripts/logic/Foo.ts'],
      },
    ];

    const caseByRelPath = new Map(targetCases.map((tc) => [tc.relPath, tc]));
    expect(smokeByPhase.map((s) => s.phase)).toEqual(DELIVERED_PHASES);

    for (const { phase, relPaths } of smokeByPhase) {
      const repo = makeRepo({ phase, git: false });
      for (const relPath of relPaths) {
        const tc = caseByRelPath.get(relPath);
        if (!tc) throw new Error(`정의되지 않은 스모크 경로: ${relPath}`);
        const expectedAllowed = tc.editableIn.has(phase);

        const claudeDenial = runGateHook(repo, tc.relPath);
        const agy = runAgyGateHook(repo, { filePath: tc.relPath });

        expect(agy.status, `${phase} / ${tc.label} exit`).toBe(0);

        if (expectedAllowed) {
          expect(claudeDenial, `Claude allow: ${phase} / ${tc.label}`).toBeNull();
          // 허용 시 반드시 빈 stdout — `{}`는 전면 차단, `allow`는 권한 프롬프트 우회 위험.
          expect(agy.stdout, `Agy empty stdout: ${phase} / ${tc.label}`).toBe('');
        } else {
          expect(claudeDenial, `Claude deny: ${phase} / ${tc.label}`).not.toBeNull();
          const parsed = parseAgyGate(agy.stdout);
          expect(parsed?.decision, `Agy deny: ${phase} / ${tc.label}`).toBe('deny');
          expect(parsed?.reason, `Agy reason: ${phase} / ${tc.label}`).toBe(claudeDenial);
        }
      }
    }
  });

  it('.agents/ 하위 cwd와 CLAUDE_PROJECT_DIR 미설정 상태에서도 workspacePaths[0]과 절대 경로를 해석한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const agentsCwd = path.join(repo, '.agents');

    const absLocked = path.join(repo, 'game', 'assets', 'scripts', 'logic', 'Foo.ts');
    const lockedRes = runAgyGateHook(repo, {
      filePath: absLocked,
      cwd: agentsCwd,
      workspacePaths: [repo],
      clearClaudeProjectDir: true,
    });
    expect(lockedRes.status).toBe(0);
    expect(parseAgyGate(lockedRes.stdout)?.decision).toBe('deny');

    const absDoc = path.join(repo, 'docs', 'development', 'sessions', 'notes.md');
    const allowedRes = runAgyGateHook(repo, {
      filePath: absDoc,
      cwd: agentsCwd,
      workspacePaths: [repo],
      clearClaudeProjectDir: true,
    });
    expect(allowedRes.status).toBe(0);
    expect(allowedRes.stdout).toBe('');
  });

  it('심볼릭 링크·junction 별칭 경로로 저장소 내부 파일에 접근해도 잠금을 우회할 수 없다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const alias = createRepoLinkAlias(repo);
    const viaLink = path.join(alias, 'game', 'assets', 'scripts', 'logic', 'NewFile.ts');

    const res = runAgyGateHook(repo, {
      filePath: viaLink,
      workspacePaths: [repo],
      clearClaudeProjectDir: true,
    });
    expect(res.status).toBe(0);
    expect(parseAgyGate(res.stdout)?.decision).toBe('deny');
  });

  it('앞선 Path 인자가 빈 문자열이어도 TargetFile로 폴백해 잠금을 적용한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyGateHook(repo, {
      toolName: 'replace_file_content',
      argsOverride: { Path: '', TargetFile: 'game/assets/scripts/logic/Foo.ts' },
    });
    expect(res.status).toBe(0);
    expect(parseAgyGate(res.stdout)?.decision).toBe('deny');
  });

  it('stdin 파싱 실패와 workflow-state.json 누락·손상 시 fail-closed(deny)로 차단한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });

    const brokenInput = runAgyGateHook(repo, { rawStdin: '{invalid-json' });
    expect(brokenInput.status).toBe(0);
    expect(parseAgyGate(brokenInput.stdout)?.decision).toBe('deny');

    const statePath = path.join(repo, '.claude', 'workflow-state.json');
    fs.writeFileSync(statePath, '{broken');
    const brokenState = runAgyGateHook(repo, { filePath: 'game/assets/scripts/logic/Foo.ts' });
    expect(brokenState.status).toBe(0);
    expect(parseAgyGate(brokenState.stdout)?.decision).toBe('deny');

    fs.rmSync(statePath);
    const missingState = runAgyGateHook(repo, { filePath: 'game/assets/scripts/logic/Foo.ts' });
    expect(missingState.status).toBe(0);
    expect(parseAgyGate(missingState.stdout)?.decision).toBe('deny');
  });

  it.each([
    { toolName: 'write_file' as const, pathKey: 'Path' as const },
    { toolName: 'edit_file' as const, pathKey: 'Path' as const },
    { toolName: 'write_to_file' as const, pathKey: 'TargetFile' as const },
    { toolName: 'replace_file_content' as const, pathKey: 'TargetFile' as const },
    { toolName: 'multi_replace_file_content' as const, pathKey: 'file_path' as const },
  ])('$toolName의 $pathKey 인자에서 대상 경로를 읽어 잠금 판정한다', ({ toolName, pathKey }) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyGateHook(repo, {
      toolName,
      pathKey,
      filePath: 'game/assets/scripts/logic/Foo.ts',
    });
    expect(res.status).toBe(0);
    expect(parseAgyGate(res.stdout)?.decision).toBe('deny');
  });
});

// ---------------------------------------------------------------------------
// 4. human-gates-agy.mjs — 사람 게이트 4종 채팅 승인 차단/통과 및 일반 명령 통과
// ---------------------------------------------------------------------------

describe('human-gates-agy.mjs — 워크플로우 사람 게이트', () => {
  const baseDeps = { env: {} };

  function makeHookPayload(
    repo: string,
    commandLine: string,
    opts: { lastUserInput?: unknown; modelName?: string } = {},
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      workspacePaths: [repo],
      cwd: repo,
      toolCall: { name: 'run_command', args: { CommandLine: commandLine } },
    };
    if (opts.lastUserInput !== undefined) payload.lastUserInput = opts.lastUserInput;
    if (opts.modelName !== undefined) payload.modelName = opts.modelName;
    return payload;
  }

  it.each([
    'pnpm wf start demo',
    'pnpm wf approve-plan',
    'pnpm wf approve-pr',
    'pnpm wf rework',
    '  pnpm wf approve-plan  ',
    'pnpm wf "approve-pr"',
    "pnpm wf 'approve-plan'",
    'pnpm "wf" start demo',
    'node .claude/workflow.mjs start my-feature',
    'node .claude/workflow.mjs approve-plan',
    'node .claude/workflow.mjs approve-pr',
    'node .claude/workflow.mjs rework',
    'node .claude/Workflow.mjs approve-pr',
    'node "F:\\my work\\monster\\.claude\\workflow.mjs" approve-pr',
    'pnpm wf approve-pr>out.txt',
    '`pnpm wf approve-pr`',
    'git status; pnpm wf approve-pr',
  ])('승인 키워드 없는 사람 승인 명령(%s)은 xhigh 격리에서 사람 게이트 고유 사유로 deny된다', (cmd) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const [expectedGate] = extractWorkflowGateCommands(cmd);
    expect(expectedGate, cmd).toBeTruthy();

    const decision = evaluateHumanGate(
      makeHookPayload(repo, cmd, { modelName: 'gemini-4-neon-xhigh' }),
      baseDeps,
    );
    expect(decision?.decision).toBe('deny');
    const reason = decision && 'reason' in decision ? decision.reason : '';
    expect(reason).toBe(GATE_RULES[expectedGate].denyReason);
    expect(reason).not.toContain('최소 생각 레벨');
  });

  it('미승인 사람 게이트와 생각 레벨 미달이 동시 성립하면 1순위 사람 게이트 사유가 우선한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const decision = evaluateHumanGate(
      makeHookPayload(repo, 'pnpm wf approve-plan', { modelName: 'gemini-4-neon-medium' }),
      baseDeps,
    );
    expect(decision?.decision).toBe('deny');
    const reason = decision && 'reason' in decision ? decision.reason : '';
    expect(reason).toBe(GATE_RULES['approve-plan'].denyReason);
    expect(reason).not.toContain('최소 생각 레벨');
  });

  it.each([
    ['done', 'pnpm wf start demo', '기획시작', 'gemini-4-neon-xhigh'],
    ['planning', 'pnpm wf approve-plan', '기획승인', 'gemini-4-neon-high'],
    ['user-verification', 'pnpm wf approve-pr', 'PR승인', 'gemini-4-neon-medium'],
    ['user-verification', 'pnpm wf rework', '리워크', 'gemini-4-neon-high'],
  ] as const)('올바른 출발 phase=%s, 단독 승인(%s → %s), 목표 레벨 충족 시 auto_approve를 반환한다', (phase, cmd, input, modelName) => {
    const repo = makeRepo({ phase, git: false });
    expect(
      evaluateHumanGate(makeHookPayload(repo, cmd, { lastUserInput: input, modelName }), baseDeps),
    ).toEqual({ decision: 'auto_approve' });
  });

  it.each([
    'pnpm wf status',
    'pnpm wf verify',
    'pnpm wf start-verification',
    'pnpm wf "start-verification"',
    'pnpm wf steps planning',
    'node .claude/workflow.mjs status',
    'node .claude/workflow.mjs ready-impl',
    'git status',
    'pnpm test:run',
  ])('일반 명령(%s)은 null(빈 stdout 통과)을 반환한다', (cmd) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    expect(
      evaluateHumanGate(makeHookPayload(repo, cmd, { modelName: 'gemini-4-neon-high' }), baseDeps),
    ).toBeNull();
  });

  it('대표 프로세스 E2E 스모크: 미승인 deny(xhigh 격리)·승인 auto_approve·깨진 stdin force_ask·일반 명령 빈 stdout', () => {
    const planRepo = makeRepo({ phase: 'planning', git: false });

    const denied = runAgyHumanGateHook(planRepo, 'pnpm wf approve-pr', {
      modelName: 'gemini-4-neon-xhigh',
    });
    expect(denied.status).toBe(0);
    const deniedParsed = JSON.parse(denied.stdout) as { decision: string; reason?: string };
    expect(deniedParsed.decision).toBe('deny');
    expect(deniedParsed.reason).toContain('PR승인');

    const approved = runAgyHumanGateHook(planRepo, 'pnpm wf approve-plan', {
      lastUserInput: '기획승인',
      modelName: 'gemini-4-neon-high',
      envOverride: { CLAUDE_PROJECT_DIR: undefined },
    });
    expect(approved.status).toBe(0);
    expect(JSON.parse(approved.stdout)).toEqual({ decision: 'auto_approve' });

    const broken = runAgyHumanGateHook(planRepo, '', '{broken');
    expect(broken.status).toBe(0);
    expect((JSON.parse(broken.stdout) as { decision: string }).decision).toBe('force_ask');

    const normal = runAgyHumanGateHook(planRepo, 'git status', {
      modelName: 'gemini-4-neon-high',
    });
    expect(normal.status).toBe(0);
    expect(normal.stdout).toBe('');
  });
});

// ---------------------------------------------------------------------------
// 5. session-check-agy.mjs — 정상 환경 무경고 및 이상 시 [!CAUTION] 배너
// ---------------------------------------------------------------------------

describe('session-check-agy.mjs — 세션 시작 점검', () => {
  it('정상 환경(gstack 존재 · gbrain 잠금 없음)에서는 경고 배너를 띄우지 않는다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, { gstackPresent: true, gbrainLockPid: null });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(markdowns.some((m) => m.includes('[!CAUTION]'))).toBe(false);
  });

  it('gbrain 디렉터리 락(.gbrain-lock/lock)이 이전 세션 프로세스에 점유 중이면 [!CAUTION] 경고 배너를 반환한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, {
      gstackPresent: true,
      gbrainLockPid: 'self',
      gbrainLockAcquiredAtMs: Date.now() - 60_000,
    });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(
      markdowns.some(
        (m) => m.includes('[!CAUTION]') && m.includes('gbrain') && m.includes('serve'),
      ),
    ).toBe(true);
  });

  it('방금 기동된 현재 세션의 gbrain 락(acquired_at 15초 이내)에는 오탐 경고를 띄우지 않는다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, {
      gstackPresent: true,
      gbrainLockPid: 'self',
      gbrainLockAcquiredAtMs: Date.now(),
    });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(markdowns.some((m) => m.includes('[!CAUTION]'))).toBe(false);
  });

  it('종료된 프로세스의 stale gbrain 락에는 경고를 띄우지 않는다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, {
      gstackPresent: true,
      gbrainLockPid: 99_999_999,
      gbrainLockAcquiredAtMs: Date.now() - 120_000,
    });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(markdowns.some((m) => m.includes('[!CAUTION]'))).toBe(false);
  });

  it('필수 gstack 스킬이 누락되면 [!CAUTION] 경고 배너를 반환한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, { gstackPresent: false, gbrainLockPid: null });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(markdowns.some((m) => m.includes('[!CAUTION]') && m.includes('gstack'))).toBe(true);
  });

  it('Antigravity IDE·2.0 표면의 스킬 경로(antigravity-ide)도 정상 인식해 오탐하지 않는다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, {
      gstackPresent: true,
      productDir: 'antigravity-ide',
      includeTranscriptPath: true,
      gbrainLockPid: null,
    });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(markdowns.some((m) => m.includes('[!CAUTION]'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 6. CSO_PATHS — .agents/ 설정·훅 변경 보안 점검 판정
// ---------------------------------------------------------------------------

describe('CSO_PATHS — Antigravity 설정·훅 경로', () => {
  it.each([
    '.agents/hooks.json',
    '.agents/hooks/gate-scripts-agy.mjs',
    '.agents/plugins/example.mjs',
    '.agents/skills/custom/SKILL.md',
  ])('%s 변경을 /cso 보안 점검 대상으로 판정한다', (changedPath) => {
    const gates = applicableGates({
      measurable: true,
      base: 'abc1234',
      items: [{ status: 'A', path: changedPath }],
    });

    expect(gates.cso.applies).toBe(true);
    expect(gates.cso.matches).toContain(changedPath);
  });
});
