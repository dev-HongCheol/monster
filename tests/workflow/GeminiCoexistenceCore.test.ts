/**
 * Antigravity(Gemini) 공존 코어 하네스(PR 1a) 회귀 테스트.
 *
 * 이 파일이 유지하는 범위:
 * - `gate-scripts-agy.mjs`: 6개 phase × 11경로 66쌍 단위 검증 + 6개 phase 전수 대표 7쌍 Claude/Antigravity
 *   2훅 동치 스모크, 허용 시 빈 stdout, `.agents/` 하위 실행·경로 해석, 빈 `Path` 폴백, 심볼릭 링크/junction
 *   실경로 정규화, fail-closed 예외 처리
 * - `human-gates-agy.mjs`: 사람 게이트 4종 미승인 `deny`·채팅 키워드 승인 시 `auto_approve`·일반 명령 빈 stdout·
 *   stdin 파싱 실패 시 `force_ask`
 * - `CSO_PATHS`: `.agents/` 설정·훅 변경의 보안 점검 대상 판정
 *
 * 관심사별로 분할된 도메인 파일:
 * - `tests/workflow/AgyGateRuntime.test.ts` — `gate-scripts-agy.mjs` 직접 실행 가드 · 링크 런타임 · `WfSandbox` 경계
 * - `tests/workflow/AgySessionCheck.test.ts` — `session-check-agy.mjs` 세션 시작 점검 및 CLI 배너·정화 단일 소유
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluateGateScripts } from '../../.agents/hooks/gate-scripts-agy.mjs';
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
  runGateHook,
} from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

/** `gate-scripts-agy.mjs` 출력을 파싱한다. 허용(빈 출력)이면 `null`, 차단이면 JSON 객체를 반환한다. */
function parseAgyGate(stdout: string): { decision: string; reason?: string } | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as { decision: string; reason?: string };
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

  /** `evaluateGateScripts`용 최소 `PreToolUse` 페이로드를 조립한다. */
  function makeGatePayload(
    repo: string,
    filePath: string,
    opts: {
      toolName?: string;
      pathKey?: 'Path' | 'TargetFile' | 'file_path';
      argsOverride?: Record<string, unknown>;
      workspacePaths?: string[];
      payloadCwd?: string;
      extra?: Record<string, unknown>;
    } = {},
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      toolCall: {
        name: opts.toolName ?? 'edit_file',
        args: opts.argsOverride ?? { [opts.pathKey ?? 'Path']: filePath },
      },
      workspacePaths: opts.workspacePaths ?? [repo],
      ...opts.extra,
    };
    if (opts.payloadCwd !== undefined) payload.cwd = opts.payloadCwd;
    return payload;
  }

  it('단위 매트릭스: 6개 phase × 11경로 전체 66쌍의 editDenialReasonForFile·evaluateGateScripts 결과가 일치한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });

    for (const phase of DELIVERED_PHASES) {
      for (const tc of targetCases) {
        const expectedAllowed = tc.editableIn.has(phase);
        const reason = editDenialReasonForFile(repo, tc.relPath, () => phase);
        const decision = evaluateGateScripts(makeGatePayload(repo, tc.relPath), {
          loadPhase: () => phase,
        });

        if (expectedAllowed) {
          expect(reason, `allow: ${phase} / ${tc.label}`).toBeNull();
          expect(decision, `eval allow: ${phase} / ${tc.label}`).toBeNull();
        } else {
          expect(reason, `deny: ${phase} / ${tc.label}`).not.toBeNull();
          expect(decision?.decision, `eval deny: ${phase} / ${tc.label}`).toBe('deny');
          expect(decision?.reason, `eval reason: ${phase} / ${tc.label}`).toBe(reason);
          if (tc.relPath.toLowerCase() === '.claude/workflow-state.json') {
            expect(reason, `state reason: ${phase} / ${tc.label}`).toContain('workflow-state.json');
          } else {
            expect(reason, `phase reason: ${phase} / ${tc.label}`).toContain(`phase="${phase}"`);
          }
        }
      }
    }
  });

  it('대표 2훅 동치 스모크: 6개 phase 전수 loadPhase 호출 6쌍 + 상태 파일 상시 차단 1쌍(총 7쌍)이 일치한다', () => {
    // 6개 DELIVERED_PHASES 모두가 실제 상태 파일(loadPhase)을 호출하도록 대표 경로를 배치하고,
    // 상태 파일 상시 차단은 별도 1쌍으로 유지한다.
    const smokeByPhase: Array<{ phase: string; relPaths: string[] }> = [
      { phase: 'planning', relPaths: ['game/assets/scripts/logic/Foo.ts'] },
      { phase: 'qa-setup', relPaths: ['tests/workflow/Sample.test.ts'] },
      { phase: 'implementation', relPaths: ['.agents/hooks.json', '.claude/workflow-state.json'] },
      { phase: 'verification', relPaths: ['GEMINI.md'] },
      { phase: 'user-verification', relPaths: ['tests/workflow/Sample.test.ts'] },
      { phase: 'pr-ready', relPaths: ['game/assets/scripts/logic/Foo.ts'] },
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

  it('단위: 별칭 경로·빈 Path 폴백·상태 파일 누락/손상·비신뢰 페이로드 격리를 고유 사유와 함께 검증한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const implRepo = makeRepo({ phase: 'implementation', git: false });
    const alias = createRepoLinkAlias(repo);
    const viaLink = path.join(alias, 'game', 'assets', 'scripts', 'logic', 'NewFile.ts');

    const aliasDecision = evaluateGateScripts(
      makeGatePayload(repo, viaLink, { workspacePaths: [repo] }),
    );
    expect(aliasDecision?.decision).toBe('deny');
    expect(aliasDecision?.reason).toContain('NewFile.ts');
    expect(aliasDecision?.reason).toContain('phase="planning"');

    const fallbackDecision = evaluateGateScripts(
      makeGatePayload(repo, '', {
        toolName: 'replace_file_content',
        argsOverride: { Path: '', TargetFile: 'game/assets/scripts/logic/Foo.ts' },
      }),
    );
    expect(fallbackDecision?.decision).toBe('deny');
    expect(fallbackDecision?.reason).toContain('Foo.ts');
    expect(fallbackDecision?.reason).toContain('phase="planning"');

    // workspacePaths[0] 우선순위(서로 다른 phase 저장소 2개) 및 빈 workspacePaths 시 cwd 폴백
    const priorityDecision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/logic/Foo.ts', {
        workspacePaths: [repo],
        payloadCwd: implRepo,
      }),
    );
    expect(priorityDecision?.decision).toBe('deny');
    expect(priorityDecision?.reason).toContain('phase="planning"');

    const cwdFallbackDecision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/logic/Foo.ts', {
        workspacePaths: [],
        payloadCwd: implRepo,
      }),
    );
    expect(cwdFallbackDecision).toBeNull();

    // 페이로드 동명 DI 필드(deps · loadPhase · editDenialReasonForFile) 무시
    const spoofedDecision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/logic/Foo.ts', {
        extra: {
          deps: { loadPhase: () => 'implementation', editDenialReasonForFile: () => null },
          loadPhase: () => 'implementation',
          editDenialReasonForFile: () => null,
        },
      }),
    );
    expect(spoofedDecision?.decision).toBe('deny');
    expect(spoofedDecision?.reason).toContain('phase="planning"');

    // 상태 파일 손상/누락 단위 검증
    const statePath = path.join(implRepo, '.claude', 'workflow-state.json');
    fs.writeFileSync(statePath, '{broken');
    const brokenState = evaluateGateScripts(
      makeGatePayload(implRepo, 'game/assets/scripts/logic/Foo.ts'),
    );
    expect(brokenState?.decision).toBe('deny');
    expect(brokenState?.reason).toContain('workflow-state.json 파싱 실패로 차단');

    fs.rmSync(statePath);
    const missingState = evaluateGateScripts(
      makeGatePayload(implRepo, 'game/assets/scripts/logic/Foo.ts'),
    );
    expect(missingState?.decision).toBe('deny');
    expect(missingState?.reason).toContain('workflow-state.json 없음');
  });

  it('대표 스모크: stdin 파싱 실패 시 실 CLI 프로세스가 fail-closed(deny)로 차단한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const brokenInput = runAgyGateHook(repo, { rawStdin: '{invalid-json' });
    expect(brokenInput.status).toBe(0);
    expect(parseAgyGate(brokenInput.stdout)?.decision).toBe('deny');
  });

  it.each([
    { toolName: 'write_file' as const, pathKey: 'Path' as const },
    { toolName: 'edit_file' as const, pathKey: 'Path' as const },
    { toolName: 'write_to_file' as const, pathKey: 'TargetFile' as const },
    { toolName: 'replace_file_content' as const, pathKey: 'TargetFile' as const },
    { toolName: 'multi_replace_file_content' as const, pathKey: 'file_path' as const },
  ])('단위: $toolName의 $pathKey 인자에서 대상 경로를 읽어 고유 사유로 잠금 판정한다', ({
    toolName,
    pathKey,
  }) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const decision = evaluateGateScripts(
      makeGatePayload(repo, 'game/assets/scripts/logic/Foo.ts', { toolName, pathKey }),
    );
    expect(decision?.decision).toBe('deny');
    expect(decision?.reason).toContain('Foo.ts');
    expect(decision?.reason).toContain('phase="planning"');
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
// 5. CSO_PATHS — .agents/ 설정·훅 변경 보안 점검 판정
// ---------------------------------------------------------------------------

describe('CSO_PATHS — Antigravity 설정·훅 경로', () => {
  it.each([
    '.agents/hooks.json',
    '.agents/hooks/gate-scripts-agy.mjs',
    '.agents/plugins/example.mjs',
    '.agents/skills/custom/SKILL.md',
  ])('%s 변경을 보안 감사(pass cso) 대상으로 판정한다', (changedPath) => {
    const gates = applicableGates({
      measurable: true,
      base: 'abc1234',
      items: [{ status: 'A', path: changedPath }],
    });

    expect(gates.cso.applies).toBe(true);
    expect(gates.cso.matches).toContain(changedPath);
  });
});
