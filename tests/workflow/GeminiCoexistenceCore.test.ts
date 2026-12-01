/**
 * Antigravity(Gemini) 공존 코어 하네스(PR 1a) 회귀 테스트.
 *
 * 계획서 §3.1의 6개 계약을 실제 훅 프로세스와 순수 판정 함수로 검증한다.
 * - `gate-scripts-agy.mjs`: 6개 phase 동치성, 허용 시 빈 stdout, `.agents/` 하위 실행·경로 해석
 * - `human-gates-agy.mjs`: 사람 게이트 4종 `force_ask`, 일반 명령 빈 stdout
 * - `session-check-agy.mjs`: 정상 무경고, `gbrain` 잠금 충돌·`gstack` 누락 시 `[!CAUTION]` 배너
 * - `CSO_PATHS`: `.agents/` 설정·훅 변경의 보안 점검 대상 판정
 */

import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { applicableGates } from '../../.claude/lib/change-set.mjs';
import {
  cleanupSandboxes,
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

/** `session-check-agy.mjs` 출력에서 `injectSteps[].systemMessage.metadata.user_markdown`들을 모은다. */
function extractUserMarkdowns(stdout: string): string[] {
  const trimmed = stdout.trim();
  if (trimmed === '' || trimmed === '{}') return [];
  const parsed = JSON.parse(trimmed) as {
    injectSteps?: Array<{ systemMessage?: { metadata?: { user_markdown?: string } } }>;
  };
  return (parsed.injectSteps ?? [])
    .map((s) => s.systemMessage?.metadata?.user_markdown)
    .filter((m): m is string => typeof m === 'string');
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

  for (const phase of DELIVERED_PHASES) {
    it(`phase=${phase}에서 Claude 훅과 100% 동일하게 허용·차단한다`, () => {
      const repo = makeRepo({ phase, git: false });

      for (const tc of targetCases) {
        const expectedAllowed = tc.editableIn.has(phase);

        // Claude 훅과 Antigravity 훅 양쪽이 서로의 설정·규칙 파일을 동일하게 보호해야 한다.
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
    });
  }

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
// 4. human-gates-agy.mjs — 사람 게이트 4종 force_ask 및 일반 명령 통과
// ---------------------------------------------------------------------------

describe('human-gates-agy.mjs — 워크플로우 사람 게이트', () => {
  it.each([
    'pnpm wf start demo',
    'pnpm wf approve-plan',
    'pnpm wf approve-pr',
    'pnpm wf rework',
    '  pnpm wf approve-plan  ',
    'node .claude/workflow.mjs start my-feature',
    'node .claude/workflow.mjs approve-plan',
    'node .claude/workflow.mjs approve-pr',
    'node .claude/workflow.mjs rework',
    'git status; pnpm wf approve-pr',
  ])('사람 승인 명령(%s)에 force_ask를 반환한다', (cmd) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyHumanGateHook(repo, cmd);

    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout) as { decision: string; reason?: string };
    expect(parsed.decision).toBe('force_ask');
    expect(parsed.reason).toBeTruthy();
  });

  it.each([
    'pnpm wf status',
    'pnpm wf verify',
    'pnpm wf start-verification',
    'pnpm wf steps planning',
    'node .claude/workflow.mjs status',
    'node .claude/workflow.mjs ready-impl',
    'git status',
    'pnpm test:run',
  ])('일반 명령(%s)에는 빈 stdout과 종료 코드 0으로 통과한다', (cmd) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyHumanGateHook(repo, cmd);

    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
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

  it('gbrain 잠금 파일이 살아 있는 프로세스에 점유 중이면 [!CAUTION] 경고 배너를 반환한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, { gstackPresent: true, gbrainLockPid: 'self' });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(markdowns.some((m) => m.includes('[!CAUTION]') && m.includes('gbrain'))).toBe(true);
  });

  it('필수 gstack 스킬이 누락되면 [!CAUTION] 경고 배너를 반환한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const res = runAgySessionCheckHook(repo, { gstackPresent: false, gbrainLockPid: null });

    expect(res.status).toBe(0);
    const markdowns = extractUserMarkdowns(res.stdout);
    expect(markdowns.some((m) => m.includes('[!CAUTION]') && m.includes('gstack'))).toBe(true);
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
