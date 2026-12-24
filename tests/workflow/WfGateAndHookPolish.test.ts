/**
 * 워크플로 `/cso` 옵셔널 전환 및 Antigravity 훅 자동 승인 보정 회귀 테스트.
 *
 * 1단계(실측 비의존 불변 계약):
 * - `transition.mjs`: `DEFAULT_CSO_REQUIRED = false` 기본값, `decideTransition`·`csoGuideLine`·`formatGateLines`
 *   선택(요청 시) 판정·문구와 `csoRequired: true` 필수 모드 복원.
 * - `workflow.mjs` E2E: `csoApplicable: true`에서 `pass cso` 없이 `pass review` 전이, `pass cso` 단독 기록,
 *   `invalidate` 시 `cso_done` 초기화 및 `cso_commit` 보존.
 * - `shell-parser-agy.mjs` & `human-gates-agy.mjs` 불변 거부 경계: 비따옴표 `=` 차단(macOS `zsh` `EQUALS` 확장),
 *   `gh pr merge` `force_ask` 유지, 비허용 `git` 명령 빈 stdout 폴백.
 * - CSO 정본·루트 규칙 문서 정합성(`verification.md`, `workflow/README.md`, `ops-skill-routing.md`, `CLAUDE.md`).
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  evaluateHumanGate,
  hasMatchingEffectiveCwd,
  hasUnsafeGitEnv,
  isAllowedAssetMetaPath,
  isAllowedPrReadyDocPath,
  isValidRepoPathToken,
} from '../../.agents/hooks/human-gates-agy.mjs';
import { parseSingleDirectCommand } from '../../.agents/hooks/shell-parser-agy.mjs';
import {
  csoGuideLine,
  DEFAULT_CSO_REQUIRED,
  decideTransition,
  formatGateLines,
} from '../../.claude/lib/transition.mjs';
import {
  cleanupSandboxes,
  git,
  makeRepo,
  probeDirectCommandArgvInPlatformShell,
  type RunResult,
  runAgyHumanGateHook,
  runWf,
  type SandboxState,
} from './helpers/WfSandbox';

afterAll(cleanupSandboxes);

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

function writeRepoFile(repo: string, rel: string, body = '# stub\n'): string {
  const abs = path.join(repo, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, body, 'utf8');
  return abs;
}

function stateOf(repo: string): SandboxState {
  return JSON.parse(fs.readFileSync(path.join(repo, '.claude/workflow-state.json'), 'utf8'));
}

function parsePreTool(stdout: string): { decision?: string; reason?: string } | null {
  if (stdout === '') return null;
  return JSON.parse(stdout) as { decision?: string; reason?: string };
}

function expectFallback(res: RunResult, label?: string): void {
  expect(res.status, label).toBe(0);
  expect(res.stdout, label).toBe('');
}

function makeHookPayload(
  repo: string,
  commandLine: string,
  opts: {
    lastUserInput?: unknown;
    modelName?: string;
    payloadCwd?: string;
    omitPayloadCwd?: boolean;
    commandCwd?: unknown;
    commandCwdKey?: 'Cwd' | 'cwd' | 'WorkingDirectory';
    workspacePaths?: string[];
  } = {},
): Record<string, unknown> {
  const args: Record<string, unknown> = { CommandLine: commandLine };
  if (opts.commandCwd !== undefined) {
    args[opts.commandCwdKey ?? 'Cwd'] = opts.commandCwd;
  }
  const payload: Record<string, unknown> = {
    workspacePaths: opts.workspacePaths ?? [repo],
    toolCall: { name: 'run_command', args },
  };
  if (opts.omitPayloadCwd !== true) {
    payload.cwd = opts.payloadCwd ?? repo;
  }
  if (opts.lastUserInput !== undefined) payload.lastUserInput = opts.lastUserInput;
  if (opts.modelName !== undefined) payload.modelName = opts.modelName;
  return payload;
}

function gate(applies: boolean, matches: string[] = applies ? ['.claude/workflow.mjs'] : []) {
  return { applies, matches, rule: 'test' };
}

function verifyResult(status: 'pass' | 'fail') {
  const mk = (s: 'pass' | 'fail') => ({
    status: s,
    summary: s === 'pass' ? '통과' : '실패',
    details: '',
    rerun: 'pnpm check',
    durationMs: 1,
  });
  return {
    ok: status === 'pass',
    results: {
      biome: mk(status),
      typecheck: { ...mk(status), scope: status === 'pass' ? ('full' as const) : null },
      vitest: mk(status),
    },
  };
}

// ---------------------------------------------------------------------------
// 1. transition.mjs — DEFAULT_CSO_REQUIRED = false 및 선택(요청 시) 문구
// ---------------------------------------------------------------------------

describe('transition.mjs — /cso 기본 선택(요청 시) 전환', () => {
  it('DEFAULT_CSO_REQUIRED는 기본 false로 내보낸다', () => {
    expect(DEFAULT_CSO_REQUIRED).toBe(false);
  });

  it('decideTransition은 기본(csoRequired 생략)에서 cso_done=false여도 pass review를 막지 않는다', () => {
    const d = decideTransition({
      state: { verification: { cso_done: false, code_review_clean: true } },
      gates: { cso: gate(true) },
      qa: { required: false, cause: 'skip-valid', matches: [], hint: '' },
      qaDocRel: 'docs/qa/demo-test.md',
      canonDeclared: true,
      csoCommand: '/cso --diff --base abc1234',
      verifyResult: verifyResult('pass'),
    });
    expect(d.transition).toBe(true);
    expect(d.blockers).toEqual([]);
  });

  it('decideTransition은 csoRequired: true를 주면 cso_done=false를 judgement에서 차단한다', () => {
    const d = decideTransition({
      state: { verification: { cso_done: false, code_review_clean: true } },
      gates: { cso: gate(true) },
      qa: { required: false, cause: 'skip-valid', matches: [], hint: '' },
      qaDocRel: 'docs/qa/demo-test.md',
      canonDeclared: true,
      csoCommand: '/cso --diff --base abc1234',
      verifyResult: verifyResult('pass'),
      csoRequired: true,
    } as Parameters<typeof decideTransition>[0]);
    expect(d.transition).toBe(false);
    expect(d.needsQa).toBe(false);
    expect(d.needsVerify).toBe(false);
    expect(d.blockers.map((b) => b.stage)).toEqual(['judgement']);
  });

  it('decideTransition 통합 검사 실제 실패(real) 문구에 /cso 중복 표기가 없고 증분 명령을 보존한다', () => {
    const d = decideTransition({
      state: { verification: { cso_done: true, code_review_clean: true } },
      gates: { cso: gate(true) },
      qa: { required: false, cause: 'skip-valid', matches: [], hint: '' },
      qaDocRel: 'docs/qa/demo-test.md',
      canonDeclared: true,
      csoCommand: '/cso --diff --base abc1234',
      verifyResult: verifyResult('fail'),
    });
    expect(d.transition).toBe(false);
    expect(d.patch.verification).toMatchObject({ cso_done: false, code_review_clean: false });
    const msg = d.blockers[0]?.message ?? '';
    expect(msg).toContain('/cso --diff --base abc1234');
    expect(msg).toContain('요청 시');
    expect(msg.match(/\/cso/g)?.length).toBe(1);
  });

  it('csoGuideLine은 기본 선택(요청 시) 문구를 내고, csoRequired=true에서 기존 필수 문구를 복원한다', () => {
    expect(csoGuideLine({ cso: gate(false) }, { usable: true }, 'abc')).toContain('해당 없음');
    expect(csoGuideLine({ cso: gate(true) }, { usable: true }, 'abc')).toBe(
      '`/cso` 선택(요청 시) — 바뀐 부분만 다시 본다: `/cso --diff --base abc`',
    );
    expect(csoGuideLine({ cso: gate(true) }, { usable: false, reason: '기록 없음' }, null)).toBe(
      '`/cso` 선택(요청 시) — 처음부터 전체를 본다(기준 커밋: 기록 없음): `/cso`',
    );

    const callRequired = csoGuideLine as (
      gates: { cso: { applies: boolean } },
      usable: { usable: true } | { usable: false; reason: string },
      csoCommit: string | null | undefined,
      csoRequired?: boolean,
    ) => string;
    expect(callRequired({ cso: gate(true) }, { usable: true }, 'abc', true)).toBe(
      '`/cso`는 바뀐 부분만 다시 본다: `/cso --diff --base abc`',
    );
  });

  it('formatGateLines는 기본 선택(요청 시) 라벨과 다음 /cso (요청 시)를 출력하고, csoRequired=true는 기존 적용을 복원한다', () => {
    const gates = {
      meta: gate(false),
      fullTypecheck: gate(false),
      cso: gate(true, ['.claude/workflow.mjs']),
      qa: gate(false),
    };
    const changeSet = {
      measurable: true as const,
      base: 'abcdef1234567',
      items: [{ status: 'M' as const, path: '.claude/workflow.mjs' }],
    };

    const optLines = formatGateLines(
      gates,
      changeSet,
      { feature: 'demo', cso_commit: 'abc1234' },
      { usable: true },
    );
    expect(optLines.join('\n')).toContain('  cso: 선택(요청 시 · .claude/workflow.mjs)');
    expect(optLines.join('\n')).toContain('다음 /cso (요청 시): /cso --diff --base abc1234');

    const unmeasurableLines = formatGateLines(
      gates,
      { measurable: false, reason: 'no-origin-main', hint: '기준 없음' },
      { feature: 'demo', cso_commit: null },
      { usable: false, reason: '기록 없음' },
    );
    expect(unmeasurableLines.join('\n')).toContain(
      '  cso: 선택(요청 시 · 변경 집합을 구할 수 없음)',
    );
    expect(unmeasurableLines.join('\n')).toContain('다음 /cso (요청 시): 전체 (기록 없음)');

    const callFormat = formatGateLines as (
      g: typeof gates,
      cs: typeof changeSet,
      st: { feature?: string | null; qa_skip_reason?: string | null; cso_commit?: string | null },
      u: { usable: true } | { usable: false; reason: string },
      csoRequired?: boolean,
    ) => string[];
    const reqLines = callFormat(
      gates,
      changeSet,
      { feature: 'demo', cso_commit: 'abc1234' },
      { usable: true },
      true,
    );
    expect(reqLines.join('\n')).toContain('  cso: 적용 (.claude/workflow.mjs)');
    expect(reqLines.join('\n')).toContain('다음 /cso: /cso --diff --base abc1234');
  });
});

// ---------------------------------------------------------------------------
// 2. workflow.mjs E2E — csoApplicable=true에서 pass review · pass cso · invalidate
// ---------------------------------------------------------------------------

describe('workflow.mjs E2E — /cso 선택 전환 동작', () => {
  it('csoApplicable=true 저장소에서 pass cso 없이 pass review만으로 user-verification에 전이한다', () => {
    const repo = makeRepo({
      phase: 'verification',
      git: true,
      csoApplicable: true,
      qaDoc: false,
      state: { qa_skip_reason: '도구 변경만' },
      canonSkipReason: '테스트용',
    });
    const r = runWf(repo, ['pass', 'review']);
    expect(r.status).toBe(0);
    expect(stateOf(repo).phase).toBe('user-verification');
    expect(stateOf(repo).verification.code_review_clean).toBe(true);
    expect(stateOf(repo).verification.cso_done).toBe(false);
  });

  it('요청 시 pass cso 단독 실행은 cso_done=true와 cso_commit을 기록하고 verification에 머문다', () => {
    const repo = makeRepo({
      phase: 'verification',
      git: true,
      csoApplicable: true,
      qaDoc: false,
      state: { qa_skip_reason: '도구 변경만' },
      canonSkipReason: '테스트용',
    });
    const r = runWf(repo, ['pass', 'cso']);
    expect(r.status).toBe(0);
    const st = stateOf(repo);
    expect(st.phase).toBe('verification');
    expect(st.verification.cso_done).toBe(true);
    expect(typeof st.cso_commit).toBe('string');
    expect((st.cso_commit as string).length).toBeGreaterThanOrEqual(7);

    const inv = runWf(repo, ['invalidate']);
    expect(inv.status).toBe(0);
    const afterInv = stateOf(repo);
    expect(afterInv.verification.cso_done).toBe(false);
    expect(afterInv.cso_commit).toBe(st.cso_commit);
  });
});

// ---------------------------------------------------------------------------
// 3. shell-parser-agy.mjs & human-gates-agy.mjs 불변 거부 경계
// ---------------------------------------------------------------------------

describe('shell-parser-agy.mjs & human-gates-agy.mjs — 불변 거부 경계', () => {
  it.each([
    'git commit -m =ls',
    'pnpm wf start a=b',
    'node .claude/lib/gbrain-sync.mjs --source=monster',
  ])('따옴표 없는 = 토큰(%s)은 macOS zsh EQUALS 확장 방지를 위해 null을 반환한다', (cmd) => {
    expect(parseSingleDirectCommand(cmd)).toBeNull();
  });

  it('따옴표 내부의 = 문자는 허용한다', () => {
    expect(
      parseSingleDirectCommand('node .claude/lib/gbrain-sync.mjs --source "status=done"'),
    ).toEqual(['node', '.claude/lib/gbrain-sync.mjs', '--source', 'status=done']);
  });

  it('pr-ready 단계의 gh pr merge는 항상 force_ask를 유지한다', () => {
    const repo = makeRepo({ phase: 'pr-ready', feature: 'demo' });
    const decision = evaluateHumanGate(
      makeHookPayload(repo, 'gh pr merge --squash --subject "feat: demo"'),
      { env: {} },
    );
    expect(decision?.decision).toBe('force_ask');
  });

  describe('비허용 git 명령 자동 승인 거부 (단위 매트릭스)', () => {
    let readOnlyRepo = '';
    beforeAll(() => {
      readOnlyRepo = makeRepo({ phase: 'pr-ready', feature: 'demo', git: false });
    });

    it('같은 DI 경계에서 정상 git push origin feat/demo는 auto_approve로 통과한다', () => {
      expect(
        evaluateHumanGate(makeHookPayload(readOnlyRepo, 'git push origin feat/demo'), {
          env: {},
          isHeadOnFeatureBranch: () => true,
        }),
      ).toEqual({ decision: 'auto_approve' });
    });

    it.each([
      'git add -A',
      'git add .claude/workflow-state.json',
      'git commit --no-verify -m "docs: update"',
      'git commit --amend -m "docs: update"',
      'git push',
      'git push origin main',
      'git push origin feat/other',
      'git push --force origin main',
      'git -c core.editor=sh commit -m "docs: update"',
    ])('비허용 git 명령(%s)은 자동 승인하지 않고 null로 폴백한다', (cmd) => {
      expect(
        evaluateHumanGate(makeHookPayload(readOnlyRepo, cmd), {
          env: {},
          isHeadOnFeatureBranch: () => true,
        }),
        cmd,
      ).toBeNull();
    });
  });

  it('main 브랜치(실 CLI 스모크)나 pr-ready 외 단계의 git 명령은 폴백한다', () => {
    const mainRepo = makeRepo({ phase: 'pr-ready', feature: 'demo', checkout: 'main', git: true });
    // checkout: 'main'은 c2 커밋의 phase: 'planning' 트리를 복원하므로, pr-ready로 되돌려 브랜치 불일치만 격리 검증한다.
    const mainStatePath = path.join(mainRepo, '.claude', 'workflow-state.json');
    fs.writeFileSync(
      mainStatePath,
      `${JSON.stringify({ ...stateOf(mainRepo), phase: 'pr-ready' }, null, 2)}\n`,
      'utf8',
    );
    expect(stateOf(mainRepo).phase).toBe('pr-ready');
    expectFallback(
      runAgyHumanGateHook(mainRepo, 'git push origin feat/demo', {
        envOverride: { GH_REPO: undefined, CLAUDE_PROJECT_DIR: undefined },
      }),
      'main 브랜치',
    );

    const implRepo = makeRepo({ phase: 'implementation', feature: 'demo', git: false });
    expect(
      evaluateHumanGate(makeHookPayload(implRepo, 'git push origin feat/demo'), {
        env: {},
        isHeadOnFeatureBranch: () => true,
      }),
      'implementation 단계',
    ).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 4. CSO 정본·루트 규칙 문서 정합성
// ---------------------------------------------------------------------------

describe('문서 정합성 — /cso 요청 시 선택 전환', () => {
  it('verification.md · workflow/README.md · ops-skill-routing.md · CLAUDE.md가 /cso 선택 정책을 반영한다', () => {
    const verification = fs.readFileSync(
      path.join(REPO_ROOT, 'docs/development/workflow/verification.md'),
      'utf8',
    );
    expect(verification).toContain('## 선택 — 보안 (`pass cso`, 요청 시만)');
    expect(verification).toContain('## 필수 게이트 — 코드 리뷰 (`pass review`)');

    const wfReadme = fs.readFileSync(
      path.join(REPO_ROOT, 'docs/development/workflow/README.md'),
      'utf8',
    );
    expect(wfReadme).toContain('요청 시 선택');

    const routing = fs.readFileSync(
      path.join(REPO_ROOT, 'docs/development/spec/ops-skill-routing.md'),
      'utf8',
    );
    expect(routing).toContain('요청 시');

    const claudeMd = fs.readFileSync(path.join(REPO_ROOT, 'CLAUDE.md'), 'utf8');
    expect(claudeMd).not.toContain('둘 다 통과하면');

    const geminiMd = fs.readFileSync(path.join(REPO_ROOT, 'GEMINI.md'), 'utf8');
    expect(geminiMd).toContain('로컬 `git` 쓰기');
    expect(geminiMd).toContain('GIT_ASKPASS');
  });
});

// ---------------------------------------------------------------------------
// 5. 2단계 — PR승인 이후 한정 git 자동 승인 · 실경로 · 환경변수 · 플랫폼 셸 프로브
// ---------------------------------------------------------------------------

describe('human-gates-agy.mjs — PR승인 이후 한정 git 자동 승인 및 보안 경계', () => {
  const cleanHostEnv = { GH_REPO: undefined, CLAUDE_PROJECT_DIR: undefined };

  it('pr-ready 단계 실 CLI 스모크: 상태 확정 문서 git add · commit -m · push 자동 승인 및 GIT_ASKPASS 거부', () => {
    const repo = makeRepo({ phase: 'pr-ready', feature: 'wf-gate-and-hook-polish', git: true });
    writeRepoFile(repo, 'docs/development/sessions/2026-12-05-wf-gate-and-hook-polish-plan.md');
    writeRepoFile(repo, 'docs/development/backlog.md');
    writeRepoFile(repo, 'docs/development/backlog-implement.md');
    writeRepoFile(repo, 'docs/development/backlog-docs.md');
    writeRepoFile(repo, 'docs/development/backlog-archive.md');
    writeRepoFile(repo, 'docs/development/backlog-implement-archive.md');

    const addCmd =
      'git add docs/development/sessions/2026-12-05-wf-gate-and-hook-polish-plan.md ' +
      'docs/development/backlog.md docs/development/backlog-implement.md ' +
      'docs/development/backlog-docs.md docs/development/backlog-archive.md ' +
      'docs/development/backlog-implement-archive.md';
    expect(
      parsePreTool(runAgyHumanGateHook(repo, addCmd, { envOverride: cleanHostEnv }).stdout),
    ).toEqual({ decision: 'auto_approve' });
    expect(
      parsePreTool(
        runAgyHumanGateHook(repo, 'git commit -m "docs: wf-gate-and-hook-polish 상태 표시 확정"', {
          envOverride: cleanHostEnv,
        }).stdout,
      ),
    ).toEqual({ decision: 'auto_approve' });
    expect(
      parsePreTool(
        runAgyHumanGateHook(repo, 'git push origin feat/wf-gate-and-hook-polish', {
          envOverride: cleanHostEnv,
        }).stdout,
      ),
    ).toEqual({ decision: 'auto_approve' });
    // 프로덕션 기본 env가 실수로 비워지는 회귀를 잡는 위험 환경변수 실 CLI 거부 스모크.
    expectFallback(
      runAgyHumanGateHook(repo, 'git push origin feat/wf-gate-and-hook-polish', {
        envOverride: { ...cleanHostEnv, GIT_ASKPASS: '/tmp/askpass.sh' },
      }),
      '실 CLI GIT_ASKPASS 거부',
    );
  });

  it('user-verification + PR승인 실 git ls-files 스모크: 신규 미추적 .meta만 허용하고 기존 추적 .meta 단독·혼합을 거부한다', () => {
    const repo = makeRepo({ phase: 'user-verification', feature: 'demo', git: true });
    writeRepoFile(repo, 'game/assets/scripts/Existing.ts.meta', '{"uuid":"old"}');
    git(repo, 'add', 'game/assets/scripts/Existing.ts.meta');
    git(repo, 'commit', '-m', 'chore: 기존 .meta 커밋');
    writeRepoFile(repo, 'game/assets/scripts/Existing.ts.meta', '{"uuid":"mutated"}');

    writeRepoFile(repo, 'game/assets/scripts/NewLogic.ts.meta', '{}');
    writeRepoFile(repo, 'game/assets/resources/data.json.meta', '{}');

    const opts = { lastUserInput: 'PR승인', envOverride: cleanHostEnv };
    expect(
      parsePreTool(
        runAgyHumanGateHook(
          repo,
          'git add game/assets/scripts/NewLogic.ts.meta game/assets/resources/data.json.meta',
          opts,
        ).stdout,
      ),
    ).toEqual({ decision: 'auto_approve' });
    expectFallback(
      runAgyHumanGateHook(repo, 'git add game/assets/scripts/Existing.ts.meta', opts),
      '기존 추적 .meta 단독',
    );
    expectFallback(
      runAgyHumanGateHook(
        repo,
        'git add game/assets/scripts/NewLogic.ts.meta game/assets/scripts/Existing.ts.meta',
        opts,
      ),
      '신규+기존 추적 .meta 혼합',
    );
  });

  it('user-verification commit·push 승인/미승인, git ls-files 실패(null 폴백)와 내부 예외(force_ask)를 구분 검증한다', () => {
    const repo = makeRepo({ phase: 'user-verification', feature: 'demo', git: false });
    writeRepoFile(repo, 'game/assets/scripts/NewLogic.ts.meta', '{}');
    const deps = {
      env: {},
      isHeadOnFeatureBranch: () => true,
      areAllPathsUntrackedInGit: () => true,
    };

    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'git commit -m "chore: Cocos 신규 에셋 .meta 커밋"', {
          lastUserInput: 'PR승인',
        }),
        deps,
      ),
    ).toEqual({ decision: 'auto_approve' });
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'git push origin feat/demo', { lastUserInput: 'PR승인' }),
        deps,
      ),
    ).toEqual({ decision: 'auto_approve' });
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'git push origin feat/demo', { lastUserInput: '확인 중' }),
        deps,
      ),
    ).toBeNull();

    // Git 조회 실패·타임아웃(false 반환) → null(빈 stdout 기본 정책 위임)
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'git add game/assets/scripts/NewLogic.ts.meta', {
          lastUserInput: 'PR승인',
        }),
        { ...deps, areAllPathsUntrackedInGit: () => false },
      ),
    ).toBeNull();

    // 의존성 내부 예외 → fail-closed(force_ask)
    const errDecision = evaluateHumanGate(
      makeHookPayload(repo, 'git add game/assets/scripts/NewLogic.ts.meta', {
        lastUserInput: 'PR승인',
      }),
      {
        ...deps,
        areAllPathsUntrackedInGit: () => {
          throw new Error('unexpected crash');
        },
      },
    );
    expect(errDecision?.decision).toBe('force_ask');
  });

  it('타 슬라이스 세션 문서·짧은 슬러그 오매칭·하위 폴더·잘못된 .meta 문자열 정책을 파일 존재와 독립적으로 거부한다', () => {
    const shortSlugRepo = makeRepo({ phase: 'pr-ready', feature: 'hook', git: false });
    const okDocs = [
      'docs/development/sessions/2026-12-05-hook-plan.md',
      'docs/development/sessions/2026-12-05-hook-design.md',
      'docs/development/sessions/2026-12-05-hook.md',
    ];
    const badDocs = [
      'docs/development/sessions/2026-12-03-agy-hook-ux-polish-plan.md',
      'docs/development/sessions/2026-12-05-wf-gate-and-hook-polish-plan.md',
      'docs/development/sessions/2026-12-05-hook-ux-polish-plan.md',
      'docs/development/sessions/2026-12-05-myhook-plan.md',
      'docs/development/sessions/2026-12-05-other-plan.md',
      'docs/development/sessions/sub/2026-12-05-hook-plan.md',
    ];
    for (const rel of [...okDocs, ...badDocs]) writeRepoFile(shortSlugRepo, rel);

    const slugDeps = { env: {}, isHeadOnFeatureBranch: () => true };
    for (const okDoc of okDocs) {
      expect(isAllowedPrReadyDocPath(okDoc, 'hook'), okDoc).toBe(true);
      expect(
        evaluateHumanGate(makeHookPayload(shortSlugRepo, `git add ${okDoc}`), slugDeps),
        okDoc,
      ).toEqual({ decision: 'auto_approve' });
    }
    for (const badDoc of badDocs) {
      expect(isAllowedPrReadyDocPath(badDoc, 'hook'), badDoc).toBe(false);
      expect(
        evaluateHumanGate(makeHookPayload(shortSlugRepo, `git add ${badDoc}`), slugDeps),
        badDoc,
      ).toBeNull();
    }

    const metaRepo = makeRepo({ phase: 'user-verification', feature: 'demo', git: false });
    const metaDeps = {
      env: {},
      isHeadOnFeatureBranch: () => true,
      hasExactRepoFile: () => true,
      areAllPathsUntrackedInGit: () => true,
    };
    const okMeta = 'game/assets/scripts/NewLogic.ts.meta';
    expect(isAllowedAssetMetaPath(okMeta)).toBe(true);
    expect(isValidRepoPathToken(okMeta)).toBe(true);
    expect(
      evaluateHumanGate(
        makeHookPayload(metaRepo, `git add "${okMeta}"`, { lastUserInput: 'PR승인' }),
        metaDeps,
      ),
    ).toEqual({ decision: 'auto_approve' });

    for (const badMeta of [
      'game/assets/.meta',
      'game/assets/..meta',
      'game/assets/dir./a.meta',
      'game/assets/dir /a.meta',
      'game/assets/con.meta',
      'game/assets/nul.ts.meta',
      'game/assets/[a-z].meta',
    ]) {
      expect(isAllowedAssetMetaPath(badMeta), `pure: ${badMeta}`).toBe(false);
      // hasExactRepoFile: () => true를 주입해 파일 부재에 의한 거짓 초록을 차단한다.
      expect(
        evaluateHumanGate(
          makeHookPayload(metaRepo, `git add "${badMeta}"`, { lastUserInput: 'PR승인' }),
          metaDeps,
        ),
        `gate: ${badMeta}`,
      ).toBeNull();
    }
  });

  it('대소문자 변조 경로(APFS/NTFS), 심볼릭 링크, 하드 링크(nlink > 1)를 실 파일시스템으로 거부한다', () => {
    const unitDeps = {
      env: {},
      isHeadOnFeatureBranch: () => true,
      areAllPathsUntrackedInGit: () => true,
    };

    const caseRepo = makeRepo({ phase: 'user-verification', feature: 'demo', git: false });
    writeRepoFile(caseRepo, 'game/assets/Hero.ts.meta', '{}');
    expect(
      evaluateHumanGate(
        makeHookPayload(caseRepo, 'git add game/assets/Hero.ts.meta', { lastUserInput: 'PR승인' }),
        unitDeps,
      ),
    ).toEqual({ decision: 'auto_approve' });
    expect(
      evaluateHumanGate(
        makeHookPayload(caseRepo, 'git add game/assets/hero.ts.meta', { lastUserInput: 'PR승인' }),
        unitDeps,
      ),
      '대소문자 변조 .meta',
    ).toBeNull();

    const repo = makeRepo({ phase: 'pr-ready', feature: 'demo', git: false });
    const backlogAbs = writeRepoFile(repo, 'docs/development/backlog.md');

    // 하드 링크(nlink > 1) 거부 — 허용 패턴을 통과하는 세션 문서 파일명으로 검증한다.
    const hardLinkAbs = path.join(repo, 'docs/development/sessions/2026-12-05-demo-plan.md');
    fs.mkdirSync(path.dirname(hardLinkAbs), { recursive: true });
    fs.linkSync(backlogAbs, hardLinkAbs);
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, 'git add docs/development/sessions/2026-12-05-demo-plan.md'),
        unitDeps,
      ),
      '하드 링크 대상 세션 문서',
    ).toBeNull();
    expect(
      evaluateHumanGate(makeHookPayload(repo, 'git add docs/development/backlog.md'), unitDeps),
      '하드 링크 원본 백로그',
    ).toBeNull();

    // 디렉터리 심볼릭 링크/정션 거부
    const linkRepo = makeRepo({ phase: 'user-verification', feature: 'demo', git: false });
    const outsideDir = path.join(path.dirname(linkRepo), 'outside-assets');
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.writeFileSync(path.join(outsideDir, 'evil.ts.meta'), '{}', 'utf8');
    fs.mkdirSync(path.join(linkRepo, 'game/assets'), { recursive: true });
    fs.symlinkSync(
      outsideDir,
      path.join(linkRepo, 'game/assets/linked'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    expect(
      evaluateHumanGate(
        makeHookPayload(linkRepo, 'git add game/assets/linked/evil.ts.meta', {
          lastUserInput: 'PR승인',
        }),
        unitDeps,
      ),
      '심볼릭 링크/정션 경유 .meta',
    ).toBeNull();
  });

  it('git add 64토큰(62파일) 허용 대조군과 65토큰(63파일) 거부, 커밋 메시지 200자 허용 대조군과 201자·빈 메시지·"--" 거부를 검증한다', () => {
    const repo = makeRepo({ phase: 'user-verification', feature: 'demo', git: false });
    const paths: string[] = [];
    for (let i = 0; i < 63; i++) {
      const rel = `game/assets/f${i}.meta`;
      writeRepoFile(repo, rel, '{}');
      paths.push(rel);
    }
    const deps = {
      env: {},
      isHeadOnFeatureBranch: () => true,
      areAllPathsUntrackedInGit: () => true,
    };
    // tokens.length === 2 + 62 === 64 → 허용 대조군
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, `git add ${paths.slice(0, 62).join(' ')}`, {
          lastUserInput: 'PR승인',
        }),
        deps,
      ),
      '64토큰 허용 대조군',
    ).toEqual({ decision: 'auto_approve' });
    // tokens.length === 2 + 63 === 65 > 64 → 거부
    expect(
      evaluateHumanGate(
        makeHookPayload(repo, `git add ${paths.join(' ')}`, { lastUserInput: 'PR승인' }),
        deps,
      ),
      '65토큰 거부',
    ).toBeNull();

    const prRepo = makeRepo({ phase: 'pr-ready', feature: 'demo', git: false });
    expect(
      evaluateHumanGate(makeHookPayload(prRepo, `git commit -m "${'a'.repeat(200)}"`), deps),
      '200자 허용 대조군',
    ).toEqual({ decision: 'auto_approve' });
    expect(
      evaluateHumanGate(makeHookPayload(prRepo, 'git commit -m "   "'), deps),
      '빈 메시지',
    ).toBeNull();
    expect(
      evaluateHumanGate(makeHookPayload(prRepo, 'git commit -m --'), deps),
      '-- 메시지',
    ).toBeNull();
    expect(
      evaluateHumanGate(makeHookPayload(prRepo, `git commit -m "${'a'.repeat(201)}"`), deps),
      '201자 초과',
    ).toBeNull();
  });

  it('hasUnsafeGitEnv는 위험 GIT_*·GIT_PAGER 임의값·SSH_ASKPASS·혼합 대소문자 Husky=0을 거부하고 무해 메타·GIT_PAGER=cat을 허용한다', () => {
    for (const [key, val] of [
      ['GIT_DIR', '/tmp/fake-git'],
      ['GIT_WORK_TREE', '/tmp/fake-wt'],
      ['GIT_SSH_COMMAND', 'sh -c id'],
      ['GIT_CONFIG_GLOBAL', '/tmp/evil-gitconfig'],
      ['GIT_ASKPASS', '/tmp/askpass.sh'],
      ['GIT_EDITOR', 'sh'],
      ['GIT_PAGER', 'sh -c id'],
      ['SSH_ASKPASS', '/tmp/askpass.sh'],
      ['SSH_ASKPASS_REQUIRE', 'force'],
      ['HUSKY', '0'],
      ['Husky', '0'],
      ['ssh_askpass', '/tmp/askpass.sh'],
    ] as const) {
      expect(hasUnsafeGitEnv({ [key]: val }), `${key}=${val}`).toBe(true);
    }
    expect(hasUnsafeGitEnv({ GIT_AUTHOR_NAME: 'tester', GIT_PAGER: 'cat' })).toBe(false);

    const repo = makeRepo({ phase: 'pr-ready', feature: 'demo', git: false });
    expect(
      evaluateHumanGate(makeHookPayload(repo, 'git push origin feat/demo'), {
        env: { GIT_ASKPASS: '/tmp/askpass.sh' },
        isHeadOnFeatureBranch: () => true,
      }),
      'evaluateHumanGate 위험 env 거부',
    ).toBeNull();
    expect(
      evaluateHumanGate(makeHookPayload(repo, 'git push origin feat/demo'), {
        env: { GIT_AUTHOR_NAME: 'tester', GIT_PAGER: 'cat' },
        isHeadOnFeatureBranch: () => true,
      }),
      'evaluateHumanGate 무해 env 허용',
    ).toEqual({ decision: 'auto_approve' });
  });

  it('hasMatchingEffectiveCwd는 WorkingDirectory 불일치·다중 경로 키 충돌·payload.cwd 누락을 거부하고 정상 루트를 허용한다', () => {
    const repo = makeRepo({ phase: 'pr-ready', feature: 'demo', git: false });
    const otherDir = path.dirname(repo);

    expect(
      hasMatchingEffectiveCwd(makeHookPayload(repo, 'git push origin feat/demo'), repo),
      '정상 루트 대조군',
    ).toBe(true);
    expect(
      hasMatchingEffectiveCwd(
        makeHookPayload(repo, 'git push origin feat/demo', {
          commandCwd: otherDir,
          commandCwdKey: 'WorkingDirectory',
        }),
        repo,
      ),
      'WorkingDirectory 불일치',
    ).toBe(false);
    expect(
      hasMatchingEffectiveCwd(
        makeHookPayload(repo, 'git push origin feat/demo', { omitPayloadCwd: true }),
        repo,
      ),
      'payload.cwd 누락',
    ).toBe(false);
    expect(
      hasMatchingEffectiveCwd(
        makeHookPayload(repo, 'git push origin feat/demo', {
          omitPayloadCwd: true,
          commandCwd: repo,
        }),
        repo,
      ),
      'payload.cwd 누락 + args.Cwd',
    ).toBe(false);
    expect(
      hasMatchingEffectiveCwd(
        {
          workspacePaths: [repo],
          cwd: repo,
          toolCall: {
            name: 'run_command',
            args: {
              CommandLine: 'git push origin feat/demo',
              Cwd: repo,
              WorkingDirectory: otherDir,
            },
          },
        },
        repo,
      ),
      'Cwd/WorkingDirectory 충돌',
    ).toBe(false);
  });

  it('실제 플랫폼 셸(Windows PowerShell 5.1 · macOS zsh -f/sh · Linux sh)에서 한글·공백·하이픈 git commit -m 인자가 일치한다', () => {
    const repo = makeRepo({ phase: 'done', git: false });
    const argsText = `commit -m "docs: wf-gate-and-hook-polish 상태 확정 - macOS"`;
    const parsed = parseSingleDirectCommand(`git ${argsText}`);
    expect(parsed).toEqual([
      'git',
      'commit',
      '-m',
      'docs: wf-gate-and-hook-polish 상태 확정 - macOS',
    ]);
    const actualArgv = probeDirectCommandArgvInPlatformShell(repo, argsText);
    expect(actualArgv).toEqual(parsed?.slice(1));
  });
});
