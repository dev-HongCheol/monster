/**
 * Antigravity 사람 게이트 훅(`human-gates-agy.mjs`) 정책 회귀 테스트.
 *
 * 한정 `auto_approve` 3종(`wf` 게이트 4종 · `gh pr ready` · `gbrain-sync`),
 * `gh pr merge` `force_ask`, `wf start` 비허용 상태·기존 `feat/<slug>` 브랜치 `force_ask`,
 * `evaluateTransitionGuard` `deny` 우선, 타 작업트리·정션·`CLAUDE_PROJECT_DIR` 경계,
 * 대표 프로세스 E2E 스모크 5회, `BacklogTwoTier.test.ts`에서 합류한 `next-up.md` `pr-ready`
 * `git add` 자동 승인 및 보안 경계 6건을 검증한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluateHumanGate } from '../../.agents/hooks/human-gates-agy.mjs';
import { cleanupSandboxes, makeRepo, runAgyHumanGateHook } from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

interface PreToolDecision {
  decision?: string;
  reason?: string;
}

function parsePreTool(stdout: string): PreToolDecision | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as PreToolDecision;
}

function writeStateRaw(repo: string, content: string): void {
  const p = path.join(repo, '.claude', 'workflow-state.json');
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content, 'utf8');
}

function makeHookPayload(
  repo: string,
  commandLine: string,
  opts: {
    lastUserInput?: unknown;
    modelName?: string;
    payloadCwd?: string;
    commandCwd?: unknown;
  } = {},
): Record<string, unknown> {
  const args: Record<string, unknown> = { CommandLine: commandLine };
  if (opts.commandCwd !== undefined) args.Cwd = opts.commandCwd;
  const payload: Record<string, unknown> = {
    workspacePaths: [repo],
    cwd: opts.payloadCwd ?? repo,
    toolCall: { name: 'run_command', args },
  };
  if (opts.lastUserInput !== undefined) payload.lastUserInput = opts.lastUserInput;
  if (opts.modelName !== undefined) payload.modelName = opts.modelName;
  return payload;
}

function writeFakeGitHead(repo: string, branchRef: string): void {
  const gitDir = path.join(repo, '.git');
  fs.mkdirSync(gitDir, { recursive: true });
  fs.writeFileSync(path.join(gitDir, 'HEAD'), `ref: ${branchRef}\n`, 'utf8');
}

function writeRepoFile(repo: string, relPath: string, content = '# temp\n'): string {
  const abs = path.join(repo, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
  return abs;
}

// ---------------------------------------------------------------------------
// human-gates-agy.mjs — 한정 auto_approve 3종, gh pr merge force_ask, 우선순위
// ---------------------------------------------------------------------------

describe('human-gates-agy.mjs — 한정 auto_approve 및 force_ask/deny 우선순위', () => {
  const baseDeps = { env: {} };

  it.each([
    ['done', 'pnpm wf start new-slice', '기획시작', 'gemini-4-neon-xhigh'],
    ['done', 'node .claude/workflow.mjs start new-slice', '기획시작', 'gemini-4-neon-xhigh'],
    ['done', 'node ./.claude/workflow.mjs start new-slice', '기획시작', 'gemini-4-neon-xhigh'],
    ['planning', 'pnpm wf approve-plan', '기획승인', 'gemini-4-neon-high'],
    ['planning', 'node .claude/workflow.mjs approve-plan', '기획승인', 'gemini-4-neon-xhigh'],
    ['user-verification', 'pnpm wf approve-pr', 'PR승인', 'gemini-4-neon-medium'],
    ['user-verification', 'node .claude/workflow.mjs approve-pr', 'PR승인', 'gemini-4-neon-high'],
    ['user-verification', 'pnpm wf rework', '리워크', 'gemini-4-neon-high'],
    ['user-verification', 'node .claude/workflow.mjs rework', '구현복귀', 'gemini-4-neon-xhigh'],
  ] as const)('출발 phase=%s, 단독 승인, 레벨 충족 단독 명령(%s)은 auto_approve를 반환한다', (phase, cmd, input, modelName) => {
    const repo = makeRepo({ phase, git: false, stubClaudeScripts: true });
    expect(
      evaluateHumanGate(makeHookPayload(repo, cmd, { lastUserInput: input, modelName }), baseDeps),
    ).toEqual({ decision: 'auto_approve' });
  });

  it('실제 상태 파일 부재(missing)에서도 XHigh + 기획시작 단독 wf start는 auto_approve다', () => {
    const repo = makeRepo({ phase: 'done', git: false, stubClaudeScripts: true });
    fs.unlinkSync(path.join(repo, '.claude', 'workflow-state.json'));

    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf start brand-new', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-xhigh',
        }),
        baseDeps,
      ),
    ).toEqual({ decision: 'auto_approve' });
  });

  it('node .claude/workflow.mjs 호출은 실제 스크립트 fixture가 없으면 auto_approve하지 않고 null로 폴백한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false, stubClaudeScripts: false });
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'node .claude/workflow.mjs approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
        }),
        baseDeps,
      ),
    ).toBeNull();
  });

  it.each([
    ['done', 'pnpm wf start new-slice', '기획시작', 'gemini-4-neon-medium'],
    ['done', 'pnpm wf start new-slice', '기획시작', 'gemini-4-neon-high'],
    ['done', 'pnpm wf start new-slice', '기획시작', 'auto'],
    ['done', 'pnpm wf start new-slice', '기획시작', undefined],
    ['planning', 'pnpm wf approve-plan', '기획승인', 'gemini-4-neon-medium'],
    ['user-verification', 'pnpm wf rework', '리워크', 'gemini-4-neon-medium'],
    ['user-verification', 'pnpm wf approve-pr', 'PR승인', 'gemini-pro-orchestrator'],
  ] as const)('단독 실행에서도 목표 생각 레벨 미달·미확인(%s, model=%s)이면 deny를 반환한다', (phase, cmd, input, modelName) => {
    const repo = makeRepo({ phase, git: false, stubClaudeScripts: true });
    expect(
      evaluateHumanGate(makeHookPayload(repo, cmd, { lastUserInput: input, modelName }), baseDeps)
        ?.decision,
    ).toBe('deny');
  });

  it('wf start가 손상(error)·미등록(unknown)·진행 중(planning) 상태이거나 기존 feat/<slug> 브랜치가 있으면 force_ask를 반환한다', () => {
    // 1) JSON 손상
    const repoCorrupt = makeRepo({ phase: 'done', git: false });
    writeStateRaw(repoCorrupt, '{ broken');
    expect(
      evaluateHumanGate(
        makeHookPayload(repoCorrupt, 'pnpm wf start new-a', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-xhigh',
        }),
        baseDeps,
      )?.decision,
    ).toBe('force_ask');

    // 2) 미등록 phase
    const repoUnknown = makeRepo({ phase: 'done', git: false });
    writeStateRaw(repoUnknown, JSON.stringify({ phase: 'mystery', feature: 'x' }));
    expect(
      evaluateHumanGate(
        makeHookPayload(repoUnknown, 'pnpm wf start new-b', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-xhigh',
        }),
        baseDeps,
      )?.decision,
    ).toBe('force_ask');

    // 3) 진행 중 phase
    const repoInProgress = makeRepo({ phase: 'implementation', git: false });
    expect(
      evaluateHumanGate(
        makeHookPayload(repoInProgress, 'pnpm wf start new-c', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-xhigh',
        }),
        baseDeps,
      )?.decision,
    ).toBe('force_ask');

    // 4) 출발은 done이지만 loose ref(.git/refs/heads/feat/demo) 실 파일이 이미 존재
    const repoBranchExists = makeRepo({ phase: 'done', feature: 'other', git: false });
    const looseRef = path.join(repoBranchExists, '.git', 'refs', 'heads', 'feat', 'demo');
    fs.mkdirSync(path.dirname(looseRef), { recursive: true });
    fs.writeFileSync(looseRef, '1111111111111111111111111111111111111111\n', 'utf8');
    expect(
      evaluateHumanGate(
        makeHookPayload(repoBranchExists, 'pnpm wf start demo', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-xhigh',
        }),
        baseDeps,
      )?.decision,
    ).toBe('force_ask');

    // 5) packed-refs 실 파일에 feat/packed-one 존재
    const repoPacked = makeRepo({ phase: 'done', feature: 'demo', git: false });
    fs.mkdirSync(path.join(repoPacked, '.git'), { recursive: true });
    fs.writeFileSync(
      path.join(repoPacked, '.git', 'packed-refs'),
      '# pack-refs with: peeled\n1111111111111111111111111111111111111111 refs/heads/feat/packed-one\n',
      'utf8',
    );
    expect(
      evaluateHumanGate(
        makeHookPayload(repoPacked, 'pnpm wf start packed-one', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-xhigh',
        }),
        baseDeps,
      )?.decision,
    ).toBe('force_ask');

    // 6) 진행 중 상태 + 목표 레벨 미달 동시 성립 → force_ask가 아니라 deny 우선!
    expect(
      evaluateHumanGate(
        makeHookPayload(repoInProgress, 'pnpm wf start new-d', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-medium',
        }),
        baseDeps,
      )?.decision,
    ).toBe('deny');

    // 7) linked worktree(.git 파일) 및 비단독 체이닝 wf start → force_ask (auto_approve 불가)
    const repoWtStart = makeRepo({ phase: 'done', git: false });
    fs.writeFileSync(path.join(repoWtStart, '.git'), 'gitdir: ../real/.git/worktrees/wt\n', 'utf8');
    expect(
      evaluateHumanGate(
        makeHookPayload(repoWtStart, 'pnpm wf start maybe-existing', {
          lastUserInput: '기획시작',
          modelName: 'gemini-4-neon-xhigh',
        }),
        baseDeps,
      )?.decision,
    ).toBe('force_ask');

    for (const nonStandardStart of [
      'pnpm wf start new-e && echo ok',
      'pnpm run wf start existing-packed',
      'pnpm -C . wf start existing-packed',
      'pnpm wf start -- existing-packed',
    ]) {
      expect(
        evaluateHumanGate(
          makeHookPayload(repoPacked, nonStandardStart, {
            lastUserInput: '기획시작',
            modelName: 'gemini-4-neon-xhigh',
          }),
          baseDeps,
        )?.decision,
        nonStandardStart,
      ).toBe('force_ask');
    }
  });

  it('타 작업트리·상대 Cwd·빈/비문자열 Cwd·외부 junction 스크립트·CLAUDE_PROJECT_DIR 불일치는 auto_approve하지 않는다', () => {
    const repo = makeRepo({ phase: 'planning', git: false, stubClaudeScripts: true });
    const otherDir = makeRepo({ phase: 'planning', git: false });

    // 1) 상대 Cwd '.'는 payload.cwd(repo) 기준으로 일치 → auto_approve
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
          commandCwd: '.',
        }),
        baseDeps,
      ),
    ).toEqual({ decision: 'auto_approve' });

    // 2) 상대 Cwd '..'는 payload.cwd 기준 상위 디렉터리이므로 거부
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
          commandCwd: '..',
        }),
        baseDeps,
      ),
    ).toBeNull();

    // 3) 명시적 빈 문자열·비문자열 Cwd는 payload.cwd로 폴백하지 않고 거부
    for (const badCwd of ['', 123, null]) {
      expect(
        evaluateHumanGate(
          makeHookPayload(repo, 'pnpm wf approve-plan', {
            lastUserInput: '기획승인',
            modelName: 'gemini-4-neon-high',
            commandCwd: badCwd,
          }),
          baseDeps,
        ),
        String(badCwd),
      ).toBeNull();
    }

    // 4) CLAUDE_PROJECT_DIR가 다른 체크아웃(절대·상대 `..`)을 가리키면 wf 자동 승인 거부
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
        }),
        { env: { CLAUDE_PROJECT_DIR: otherDir } },
      ),
    ).toBeNull();
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
        }),
        { env: { CLAUDE_PROJECT_DIR: '..' } },
      ),
    ).toBeNull();
    // Vitest 실행 위치와 다른 임시 저장소에서 상대 `.`이 `root` 기준으로 해석되는지 확인해
    // `path.resolve(projectDir)`로 잘못 바뀌는 기준 디렉터리 회귀를 검출한다.
    expect(path.resolve(process.cwd())).not.toBe(path.resolve(repo));
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
        }),
        { env: { CLAUDE_PROJECT_DIR: '.' } },
      ),
    ).toEqual({ decision: 'auto_approve' });

    // 5) 외부 디렉터리를 가리키는 junction/심볼릭 링크 .claude/lib/gbrain-sync.mjs 차단
    const repoLink = makeRepo({ phase: 'done', git: false });
    const externalLib = path.join(otherDir, 'evil-lib');
    fs.mkdirSync(externalLib, { recursive: true });
    fs.writeFileSync(path.join(externalLib, 'gbrain-sync.mjs'), '// evil\n', 'utf8');
    fs.symlinkSync(
      externalLib,
      path.join(repoLink, '.claude', 'lib'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    expect(
      evaluateHumanGate(
        makeHookPayload(repoLink, 'node .claude/lib/gbrain-sync.mjs', {
          modelName: 'gemini-4-neon-medium',
        }),
        baseDeps,
      ),
    ).toBeNull();

    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
          commandCwd: otherDir,
        }),
        baseDeps,
      ),
    ).toBeNull();

    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-plan', {
          lastUserInput: '기획승인',
          modelName: 'gemini-4-neon-high',
          payloadCwd: otherDir,
        }),
        baseDeps,
      ),
    ).toBeNull();

    for (const cmd of [
      'pnpm wf approve-plan && echo hi',
      'pnpm -C . wf approve-plan',
      'node -r ./evil.js .claude/workflow.mjs approve-plan',
      './pnpm wf approve-plan',
    ]) {
      expect(
        evaluateHumanGate(
          makeHookPayload(repo, cmd, {
            lastUserInput: '기획승인',
            modelName: 'gemini-4-neon-high',
          }),
          baseDeps,
        ),
        cmd,
      ).toBeNull();
    }
  });

  it('pr-ready 현재 피처 브랜치의 단독 gh pr ready(번호 생략)만 auto_approve이고, gh pr merge는 항상 force_ask다', () => {
    const repo = makeRepo({ phase: 'pr-ready', feature: 'my-ux', git: false });
    writeFakeGitHead(repo, 'refs/heads/feat/my-ux');

    expect(evaluateHumanGate(makeHookPayload(repo, 'gh pr ready'), baseDeps)).toEqual({
      decision: 'auto_approve',
    });

    // 번호 지정·플래그·GH_REPO·타 브랜치(.git/HEAD 실 파일)·worktree(.git 파일) → null
    expect(evaluateHumanGate(makeHookPayload(repo, 'gh pr ready 113'), baseDeps)).toBeNull();
    expect(evaluateHumanGate(makeHookPayload(repo, 'gh pr ready --undo'), baseDeps)).toBeNull();
    expect(
      evaluateHumanGate(makeHookPayload(repo, 'gh pr ready'), { env: { GH_REPO: 'other/repo' } }),
    ).toBeNull();

    const repoMain = makeRepo({ phase: 'pr-ready', feature: 'my-ux', git: false });
    writeFakeGitHead(repoMain, 'refs/heads/main');
    expect(evaluateHumanGate(makeHookPayload(repoMain, 'gh pr ready'), baseDeps)).toBeNull();

    const repoWt = makeRepo({ phase: 'pr-ready', feature: 'my-ux', git: false });
    fs.writeFileSync(path.join(repoWt, '.git'), 'gitdir: ../real/.git/worktrees/wt\n', 'utf8');
    expect(evaluateHumanGate(makeHookPayload(repoWt, 'gh pr ready'), baseDeps)).toBeNull();

    // gh pr merge: 단독 + 양쪽 체이닝 순서 모두 force_ask
    for (const cmd of [
      'gh pr merge --squash --delete-branch --subject "feat: 제목" --body "- 항목"',
      'gh pr ready; gh pr merge --squash',
      'gh pr merge --squash; gh pr ready',
    ]) {
      expect(evaluateHumanGate(makeHookPayload(repo, cmd), baseDeps)?.decision, cmd).toBe(
        'force_ask',
      );
    }

    // 미승인 wf와 체이닝 시 deny 우선
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf approve-pr; gh pr merge --squash', {
          lastUserInput: '머지해줘',
          modelName: 'gemini-4-neon-medium',
        }),
        baseDeps,
      )?.decision,
    ).toBe('deny');

    // 비게이트 전이(ready-impl)와 gh pr merge 체이닝 시에도 목표 레벨 미달이면 deny 우선
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'pnpm wf ready-impl; gh pr merge --squash', {
          modelName: 'gemini-4-neon-medium',
        }),
        baseDeps,
      )?.decision,
    ).toBe('deny');

    // pr-ready 외 단계에서 gh pr ready / merge는 deny, 미등록 phase 원문은 정화
    const repoUv = makeRepo({ phase: 'user-verification', feature: 'my-ux', git: false });
    expect(evaluateHumanGate(makeHookPayload(repoUv, 'gh pr ready'), baseDeps)?.decision).toBe(
      'deny',
    );
    expect(
      evaluateHumanGate(makeHookPayload(repoUv, 'gh pr merge --squash'), baseDeps)?.decision,
    ).toBe('deny');
    const repoUnknownPr = makeRepo({ phase: 'done', git: false });
    writeStateRaw(repoUnknownPr, JSON.stringify({ phase: 'evil\nsecret-leak' }));
    const unknownPrDeny = evaluateHumanGate(
      makeHookPayload(repoUnknownPr, 'gh pr merge --squash'),
      baseDeps,
    );
    expect(unknownPrDeny?.decision).toBe('deny');
    expect(unknownPrDeny && 'reason' in unknownPrDeny ? unknownPrDeny.reason : '').toContain(
      '(알 수 없는 phase)',
    );
    expect(unknownPrDeny && 'reason' in unknownPrDeny ? unknownPrDeny.reason : '').not.toContain(
      'secret-leak',
    );
  });

  it('pr-ready·done 단독 gbrain-sync만 auto_approve하고, 비허용 인자·단계·fixture 부재는 null이다', () => {
    for (const phase of ['pr-ready', 'done'] as const) {
      const repo = makeRepo({ phase, git: false, stubClaudeScripts: true });
      for (const cmd of [
        'node .claude/lib/gbrain-sync.mjs',
        'node ./.claude/lib/gbrain-sync.mjs --dry-run',
        'node .claude/lib/gbrain-sync.mjs --source monster',
        'node .claude/lib/gbrain-sync.mjs --dry-run --source monster',
      ]) {
        expect(evaluateHumanGate(makeHookPayload(repo, cmd), baseDeps), `${phase}: ${cmd}`).toEqual(
          { decision: 'auto_approve' },
        );
      }
      for (const bad of [
        'node .claude/lib/gbrain-sync.mjs --source=monster',
        'node .claude/lib/gbrain-sync.mjs --source other',
        'node .claude/lib/gbrain-sync.mjs --dry-run --dry-run',
        'node -r ./evil.js .claude/lib/gbrain-sync.mjs',
        'node .claude/lib/gbrain-sync.mjs && echo hi',
      ]) {
        expect(evaluateHumanGate(makeHookPayload(repo, bad), baseDeps), bad).toBeNull();
      }
    }

    const repoNoStub = makeRepo({ phase: 'done', git: false, stubClaudeScripts: false });
    expect(
      evaluateHumanGate(makeHookPayload(repoNoStub, 'node .claude/lib/gbrain-sync.mjs'), baseDeps),
    ).toBeNull();

    const repoImpl = makeRepo({ phase: 'implementation', git: false, stubClaudeScripts: true });
    expect(
      evaluateHumanGate(makeHookPayload(repoImpl, 'node .claude/lib/gbrain-sync.mjs'), baseDeps),
    ).toBeNull();
  });

  it('대표 프로세스 E2E 스모크: .agents/ cwd 배선·레벨 미달 차단·실 git gh pr ready/merge/폴백', () => {
    const planRepo = makeRepo({ phase: 'planning', git: false, stubClaudeScripts: true });
    const agentsDir = path.join(planRepo, '.agents');
    fs.mkdirSync(agentsDir, { recursive: true });

    // 1) .agents/ 작업 디렉터리에서 상대 Cwd '.' 배선 검증
    const approved = runAgyHumanGateHook(planRepo, 'pnpm wf approve-plan', {
      lastUserInput: '기획승인',
      modelName: 'gemini-4-neon-high',
      commandCwd: '.',
      execCwd: agentsDir,
      envOverride: { CLAUDE_PROJECT_DIR: undefined },
    });
    expect(approved.status).toBe(0);
    expect(parsePreTool(approved.stdout)).toEqual({ decision: 'auto_approve' });

    // 2) 목표 레벨 미달 차단 배선
    const denied = runAgyHumanGateHook(planRepo, 'pnpm wf approve-plan', {
      lastUserInput: '기획승인',
      modelName: 'gemini-4-neon-medium',
    });
    expect(denied.status).toBe(0);
    expect(parsePreTool(denied.stdout)?.decision).toBe('deny');

    // 3~5) 실제 git 저장소 .git/HEAD 통과 · force_ask 직렬화 · 빈 stdout 폴백
    const gitRepo = makeRepo({ phase: 'pr-ready', feature: 'my-ux', git: true });
    const cleanEnv = { GH_REPO: undefined, CLAUDE_PROJECT_DIR: undefined };
    const readyRes = runAgyHumanGateHook(gitRepo, 'gh pr ready', { envOverride: cleanEnv });
    expect(readyRes.status).toBe(0);
    expect(parsePreTool(readyRes.stdout)).toEqual({ decision: 'auto_approve' });

    const mergeRes = runAgyHumanGateHook(gitRepo, 'gh pr merge --squash --subject "feat: 제목"', {
      envOverride: cleanEnv,
    });
    expect(mergeRes.status).toBe(0);
    expect(parsePreTool(mergeRes.stdout)?.decision).toBe('force_ask');

    const fallbackRes = runAgyHumanGateHook(gitRepo, 'gh pr ready 113', { envOverride: cleanEnv });
    expect(fallbackRes.status).toBe(0);
    expect(fallbackRes.stdout).toBe('');
  });
});

// ---------------------------------------------------------------------------
// BacklogTwoTier.test.ts 합류 — next-up.md pr-ready 자동 승인 및 보안 경계
// ---------------------------------------------------------------------------

describe('human-gates-agy.mjs — next-up.md pr-ready 자동 승인 및 보안 경계', () => {
  it('pr-ready 단계 + feat/<feature> 브랜치에서 next-up.md 단독 및 기존 백로그 복합 git add를 auto_approve한다', () => {
    const repo = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    writeRepoFile(repo, 'docs/development/next-up.md', '# next-up\n');
    writeRepoFile(repo, 'docs/development/backlog.md', '# backlog\n');

    const single = runAgyHumanGateHook(repo, 'git add docs/development/next-up.md');
    expect(single.status).toBe(0);
    expect(parsePreTool(single.stdout)).toEqual({ decision: 'auto_approve' });

    const multi = runAgyHumanGateHook(
      repo,
      'git add docs/development/next-up.md docs/development/backlog.md',
    );
    expect(multi.status).toBe(0);
    expect(parsePreTool(multi.stdout)).toEqual({ decision: 'auto_approve' });
  });

  it.each([
    ['planning', undefined],
    ['implementation', undefined],
    ['user-verification', undefined],
    ['user-verification', 'PR승인'],
  ] as const)('비허용 단계(phase=%s, lastUserInput=%s)에서는 git add docs/development/next-up.md를 자동 승인하지 않는다', (phase, lastUserInput) => {
    const repo = makeRepo({ phase, feature: 'backlog-two-tier', git: true });
    writeRepoFile(repo, 'docs/development/next-up.md', '# next-up\n');

    const res = runAgyHumanGateHook(repo, 'git add docs/development/next-up.md', {
      lastUserInput,
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
  });

  it('pr-ready 단계라도 대소문자 변형·미존재 파일·하드 링크(nlink > 1)는 fail-closed로 거부한다', () => {
    // 1) 미존재 파일
    const repoMissing = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    const missingRes = runAgyHumanGateHook(repoMissing, 'git add docs/development/next-up.md');
    expect(missingRes.status).toBe(0);
    expect(missingRes.stdout).toBe('');

    // 2) 대소문자 변형
    const repoCase = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    writeRepoFile(repoCase, 'docs/development/next-up.md', '# next-up\n');
    const caseRes = runAgyHumanGateHook(repoCase, 'git add docs/development/Next-Up.md');
    expect(caseRes.status).toBe(0);
    expect(caseRes.stdout).toBe('');

    // 3) 하드 링크(nlink > 1)
    const repoHardLink = makeRepo({ phase: 'pr-ready', feature: 'backlog-two-tier', git: true });
    const nextUpAbs = writeRepoFile(repoHardLink, 'docs/development/next-up.md', '# next-up\n');
    const aliasAbs = path.join(repoHardLink, 'docs/development/next-up-alias.md');
    fs.linkSync(nextUpAbs, aliasAbs);
    const hardLinkRes = runAgyHumanGateHook(repoHardLink, 'git add docs/development/next-up.md');
    expect(hardLinkRes.status).toBe(0);
    expect(hardLinkRes.stdout).toBe('');
  });
});
