/**
 * Antigravity 사람 게이트 채팅 키워드 승인 전환 및 조기 머지 차단 가드 테스트.
 *
 * - `extractWorkflowGateCommand` / `extractWorkflowGateCommands`: 실제 `wf` 4종 실행(체이닝·래퍼·리다이렉션·그룹핑 포함)
 *   정밀 검출 및 커밋 메시지 언급 비오탐
 * - `isExplicitApproval`: 4종 승인 키워드(변형·백틱·래퍼 포함)와 질문/불만/조사 결합/부정+어미/교차 키워드 구분
 * - `extractPrPublishCommand`: `gh pr ready` · `gh pr merge` 검출 및 일반 `gh`·커밋 메시지 제외
 * - `human-gates-agy.mjs` E2E: 미승인 `deny`, 복수 게이트 체이닝 차단, 승인 시 빈 stdout 통과, 조기 머지 차단, 파싱 실패 `force_ask`
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  extractPrPublishCommand,
  extractWorkflowGateCommand,
  extractWorkflowGateCommands,
  isExplicitApproval,
} from '../../.agents/hooks/human-gates-agy.mjs';
import { cleanupSandboxes, makeRepo, runAgyHumanGateHook } from './helpers/WfSandbox';

afterEach(cleanupSandboxes);

function parseDecision(stdout: string): { decision: string; reason?: string } | null {
  if (stdout.trim() === '') return null;
  return JSON.parse(stdout) as { decision: string; reason?: string };
}

// ---------------------------------------------------------------------------
// 1. extractWorkflowGateCommand(s) — 실행 명령 정밀 검출 및 커밋 메시지 비오탐
// ---------------------------------------------------------------------------

describe('extractWorkflowGateCommand', () => {
  it.each([
    ['pnpm wf start demo', 'start'],
    ['pnpm wf approve-plan', 'approve-plan'],
    ['pnpm wf approve-pr', 'approve-pr'],
    ['pnpm wf rework', 'rework'],
    ['  pnpm wf approve-plan  ', 'approve-plan'],
    ['pnpm wf "approve-pr"', 'approve-pr'],
    ["pnpm wf 'approve-plan'", 'approve-plan'],
    ['pnpm "wf" start demo', 'start'],
    ['npm run wf -- start demo', 'start'],
    ['pnpm run -s wf approve-pr', 'approve-pr'],
    ['npm run --silent wf approve-pr', 'approve-pr'],
    ['pnpm exec node .claude/workflow.mjs approve-pr', 'approve-pr'],
    ['node .claude/workflow.mjs start my-feature', 'start'],
    ['node .claude/workflow.mjs approve-plan', 'approve-plan'],
    ['node .claude/workflow.mjs approve-pr', 'approve-pr'],
    ['node .claude/workflow.mjs rework', 'rework'],
    ['node .claude/Workflow.mjs approve-pr', 'approve-pr'],
    ['node "F:\\my work\\monster\\.claude\\workflow.mjs" approve-pr', 'approve-pr'],
    ['pnpm wf approve-pr>out.txt', 'approve-pr'],
    ['>out.txt pnpm wf approve-pr', 'approve-pr'],
    ['pnpm wf 2>err.txt approve-pr', 'approve-pr'],
    ['`pnpm wf approve-pr`', 'approve-pr'],
    ['$(pnpm wf start demo)', 'start'],
    ['git status; pnpm wf approve-pr', 'approve-pr'],
    ['echo hi & pnpm wf approve-pr', 'approve-pr'],
    ['(pnpm wf approve-pr)', 'approve-pr'],
    ['(cd . && pnpm wf approve-pr)', 'approve-pr'],
    ['{ pnpm wf approve-pr; }', 'approve-pr'],
    ['env pnpm wf approve-pr', 'approve-pr'],
    ['command pnpm wf approve-pr', 'approve-pr'],
    ['bash -lc \'pnpm wf "approve-pr"\'', 'approve-pr'],
    ['pwsh -c "node .claude/workflow.mjs rework"', 'rework'],
    ['& "C:\\Program Files\\Git\\bin\\bash.exe" -lc "pnpm wf approve-plan"', 'approve-plan'],
    ['pnpm -C . wf start demo', 'start'],
    ['pnpm --dir "F:\\work\\monster" run wf -- approve-pr', 'approve-pr'],
    ['node -r ./noop.js .claude/workflow.mjs approve-pr', 'approve-pr'],
    ['cmd /c pnpm wf approve-pr', 'approve-pr'],
    ['cmd /cpnpm wf approve-pr', 'approve-pr'],
    ['powershell -NoProfile -Command node .claude/workflow.mjs start demo', 'start'],
    ["powershell -Command echo 'foo \" bar' ; pnpm wf approve-pr", 'approve-pr'],
  ] as const)('실행 명령(%s)에서 게이트 커맨드(%s)를 추출한다', (cmd, expected) => {
    expect(extractWorkflowGateCommand(cmd)).toBe(expected);
  });

  it('체이닝된 복수 사람 게이트 커맨드를 모두 수집한다', () => {
    expect(extractWorkflowGateCommands('pnpm wf start demo && pnpm wf approve-pr')).toEqual([
      'start',
      'approve-pr',
    ]);
    expect(
      extractWorkflowGateCommands('pnpm wf start demo; pnpm wf approve-plan; pnpm wf approve-pr'),
    ).toEqual(['start', 'approve-plan', 'approve-pr']);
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
    'git commit -m "wf start 개선"',
    'git commit -m "pnpm wf approve-pr 동작 변경"',
    'git commit -m "node .claude/workflow.mjs start 규칙 추가"',
    'gh pr create --draft --title "wf start 채팅 승인 전환"',
    'pnpm test:run',
  ])('일반 명령 및 커밋 메시지 언급(%s)은 null을 반환한다', (cmd) => {
    expect(extractWorkflowGateCommand(cmd)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 2. isExplicitApproval — 채팅 승인 키워드 정밀 판별 및 오탐 방어
// ---------------------------------------------------------------------------

describe('isExplicitApproval', () => {
  it.each([
    ['기획시작', 'start'],
    [
      '<USER_REQUEST>\n기획시작\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\n2026-12-01\n</ADDITIONAL_METADATA>',
      'start',
    ],
    ['기획승인', 'approve-plan'],
    ['PR승인', 'approve-pr'],
    ['pr승인', 'approve-pr'],
    ['리워크', 'rework'],
    ['구현복귀', 'rework'],
  ] as const)('단독 공백 없는 3~4자 순수 키워드 승인 입력(%s)은 %s에 대해 통과한다', (input, cmd) => {
    expect(isExplicitApproval(input, cmd)).toBe(true);
  });

  it.each([
    ['', 'start'],
    ['기획 시작', 'start'],
    ['기획 승인', 'approve-plan'],
    ['계획 승인', 'approve-plan'],
    ['계획승인', 'approve-plan'],
    ['PR 승인', 'approve-pr'],
    ['구현 복귀', 'rework'],
    ['다음 작업 체크해줘', 'start'],
    ['진행해줘', 'start'],
    // 의도적 계약 변경: 문장 결합·어미 결합·다중 블록 앞 승인은 모두 거부한다
    ['좋아, 기획시작', 'start'],
    ['좋아 `기획시작`', 'start'],
    ['1번안으로 진행할게.\n기획시작', 'start'],
    ['1번안으로 진행해줘, 기획시작!', 'start'],
    ['기획시작 해줘', 'start'],
    ['기획시작, 4종 통일로 진행해줘', 'start'],
    ['확인했어 기획승인합니다', 'approve-plan'],
    ['확인 완료, PR승인!', 'approve-pr'],
    ['버그 발견, 리워크 해줘', 'rework'],
    ['버그, 구현복귀', 'rework'],
    [
      '<USER_REQUEST>\n기획승인\n</USER_REQUEST>\n<USER_REQUEST>\n지금 생각 레벨 맞아?\n</USER_REQUEST>',
      'approve-plan',
    ],
    ['기획시작이 안 나와', 'start'],
    ['기획시작 을 입력하라는 안내가 먼저 나와야하는데', 'start'],
    ['기획시작 해도 돼?', 'start'],
    ['기획시작은 아직 하지 마', 'start'],
    ['기획시작 없이 바로 해줘', 'start'],
    ['아직 기획시작', 'start'],
    ['아직 기획시작 해줘', 'start'],
    ['안 기획승인합니다', 'approve-plan'],
    ['없이 리워크 해줘', 'rework'],
    ['아직 PR승인 할게', 'approve-pr'],
    ['기획승인 전에 다시 보자', 'approve-plan'],
    ['기획승인 게이트가 이상해?', 'approve-plan'],
    ['PR승인은 내일 할게', 'approve-pr'],
    ['리워크 없이 머지할까?', 'rework'],
    ['<USER_REQUEST>기획시작</USER_REQUEST> 이거 왜 안 걸려?', 'start'],
    ['기획시작', 'approve-plan'],
    ['기획시작', 'approve-pr'],
    ['기획승인', 'approve-pr'],
    ['PR승인', 'start'],
    [
      '<USER_REQUEST>\n진행해줘\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\n기획시작\n</ADDITIONAL_METADATA>',
      'start',
    ],
  ] as const)('미승인·문장 결합·다중 블록 앞 승인·질문·부정·교차 입력(%s)은 %s에 대해 차단한다', (input, cmd) => {
    expect(isExplicitApproval(input, cmd)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 3. extractPrPublishCommand — gh pr ready / gh pr merge 검출
// ---------------------------------------------------------------------------

describe('extractPrPublishCommand', () => {
  it.each([
    ['gh pr ready', 'pr ready'],
    ['gh pr ready 108', 'pr ready'],
    ['gh pr merge --squash --delete-branch', 'pr merge'],
    ['gh.exe pr merge 108 --squash', 'pr merge'],
    ['git status && gh pr merge --squash', 'pr merge'],
    ['echo hi & gh pr merge --squash', 'pr merge'],
    ['(gh pr merge --squash)', 'pr merge'],
    ['gh 2>err.txt pr merge', 'pr merge'],
    ['bash -lc "gh pr ready"', 'pr ready'],
    ['gh -R owner/repo pr merge --squash', 'pr merge'],
    ['gh --repo owner/repo pr ready', 'pr ready'],
    ['gh pr -R owner/repo merge 108', 'pr merge'],
    ['cmd /c gh pr merge --squash', 'pr merge'],
    ['cmd /c echo ok & gh pr merge --squash', 'pr merge'],
    ['cmd /c "echo ok & gh pr merge --squash"', 'pr merge'],
    ['pwsh -Command gh pr ready 108', 'pr ready'],
  ] as const)('머지·Draft 해제 명령(%s)에서 %s를 검출한다', (cmd, expected) => {
    expect(extractPrPublishCommand(cmd)).toBe(expected);
  });

  it.each([
    'gh pr create --draft --title "demo"',
    'gh pr view 108',
    'gh pr list',
    'git commit -m "gh pr merge 차단 가드 추가"',
    'git commit -m "gh pr ready는 pr-ready 단계에서만 허용"',
    'pnpm test:run',
  ])('일반 gh 명령 및 커밋 메시지 언급(%s)은 null을 반환한다', (cmd) => {
    expect(extractPrPublishCommand(cmd)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 4. human-gates-agy.mjs — 프로세스 E2E 검증
// ---------------------------------------------------------------------------

describe('human-gates-agy.mjs — 채팅 승인 & 조기 머지 차단 E2E', () => {
  it.each([
    ['pnpm wf start demo', '기획시작'],
    ['node .claude/workflow.mjs approve-plan', '기획승인'],
    ['pnpm wf approve-pr', 'PR승인'],
    ['node .claude/workflow.mjs rework', '리워크'],
  ])('승인 키워드 없이 %s 호출 시 deny와 안내 사유(%s)를 반환한다', (cmd, keyword) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyHumanGateHook(repo, cmd, { lastUserInput: '진행해줘' });

    expect(res.status).toBe(0);
    const decision = parseDecision(res.stdout);
    expect(decision?.decision).toBe('deny');
    expect(decision?.reason).toContain(keyword);
  });

  it.each([
    ['done', 'pnpm wf start new-demo', '기획시작', 'gemini-4-neon-xhigh'],
    ['planning', 'node .claude/workflow.mjs approve-plan', '기획승인', 'gemini-4-neon-high'],
    ['user-verification', 'pnpm wf approve-pr', 'PR승인', 'gemini-4-neon-medium'],
    ['user-verification', 'node .claude/workflow.mjs rework', '리워크', 'gemini-4-neon-high'],
  ] as const)('올바른 출발 phase=%s, 단독 승인(%s → %s), 목표 레벨 충족 시 auto_approve를 반환한다', (phase, cmd, input, modelName) => {
    const repo = makeRepo({ phase, git: false, stubClaudeScripts: true });
    const res = runAgyHumanGateHook(repo, cmd, { lastUserInput: input, modelName });

    expect(res.status).toBe(0);
    expect(parseDecision(res.stdout)).toEqual({ decision: 'auto_approve' });
  });

  it('다른 게이트의 승인 키워드로 교차 호출하면 deny로 차단한다', () => {
    const repo = makeRepo({ phase: 'user-verification', git: false });
    const res = runAgyHumanGateHook(repo, 'pnpm wf approve-pr', { lastUserInput: '기획시작' });

    expect(res.status).toBe(0);
    expect(parseDecision(res.stdout)?.decision).toBe('deny');
  });

  it('승인된 wf start 뒤에 미승인 wf approve-pr이 체이닝되면 deny로 차단한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyHumanGateHook(repo, 'pnpm wf start demo && pnpm wf approve-pr', {
      lastUserInput: '기획시작',
    });

    expect(res.status).toBe(0);
    const decision = parseDecision(res.stdout);
    expect(decision?.decision).toBe('deny');
    expect(decision?.reason).toContain('PR승인');
  });

  it('승인된 wf 명령 뒤에 조기 gh pr merge가 체이닝되면 deny로 차단한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyHumanGateHook(repo, 'pnpm wf start demo && gh pr merge --squash', {
      lastUserInput: '기획시작',
    });

    expect(res.status).toBe(0);
    expect(parseDecision(res.stdout)?.decision).toBe('deny');
  });

  it.each([
    'planning',
    'qa-setup',
    'implementation',
    'verification',
    'user-verification',
    'done',
  ] as const)('phase=%s에서는 gh pr ready · gh pr merge를 deny로 차단한다', (phase) => {
    const repo = makeRepo({ phase, git: false });
    const agentsDir = path.join(repo, '.agents');
    fs.mkdirSync(agentsDir, { recursive: true });

    const r1 = runAgyHumanGateHook(repo, 'gh pr ready', { execCwd: agentsDir });
    const r2 = runAgyHumanGateHook(repo, 'gh pr merge --squash', { execCwd: agentsDir });

    expect(r1.status).toBe(0);
    expect(parseDecision(r1.stdout)?.decision).toBe('deny');
    expect(r2.status).toBe(0);
    expect(parseDecision(r2.stdout)?.decision).toBe('deny');
  });

  it('phase=pr-ready에서 비-git gh pr ready는 빈 stdout, 실 git 피처 브랜치 gh pr ready는 auto_approve, gh pr merge는 force_ask다', () => {
    const repoNoGit = makeRepo({ phase: 'pr-ready', git: false });
    const agentsDir = path.join(repoNoGit, '.agents');
    fs.mkdirSync(agentsDir, { recursive: true });

    const r1 = runAgyHumanGateHook(repoNoGit, 'gh pr ready', { execCwd: agentsDir });
    const r2 = runAgyHumanGateHook(repoNoGit, 'gh pr merge --squash', { execCwd: agentsDir });

    expect(r1.status).toBe(0);
    expect(r1.stdout).toBe('');
    expect(r2.status).toBe(0);
    expect(parseDecision(r2.stdout)?.decision).toBe('force_ask');

    const repoGit = makeRepo({ phase: 'pr-ready', feature: 'demo', git: true });
    const r3 = runAgyHumanGateHook(repoGit, 'gh pr ready', {
      envOverride: { GH_REPO: undefined },
    });
    expect(r3.status).toBe(0);
    expect(parseDecision(r3.stdout)).toEqual({ decision: 'auto_approve' });
  });

  it('커밋 메시지에 wf start나 gh pr merge 문자열이 포함되어도 빈 stdout으로 통과한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const r1 = runAgyHumanGateHook(repo, 'git commit -m "pnpm wf start 채팅 승인 전환"');
    const r2 = runAgyHumanGateHook(repo, 'git commit -m "gh pr merge 차단 가드 추가"');

    expect(r1.status).toBe(0);
    expect(r1.stdout).toBe('');
    expect(r2.status).toBe(0);
    expect(r2.stdout).toBe('');
  });

  it.each([
    '{broken',
    '[]',
    'null',
  ])('비정상 stdin(%s) 입력 시 안전하게 force_ask를 반환한다', (raw) => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const res = runAgyHumanGateHook(repo, '', raw);

    expect(res.status).toBe(0);
    expect(parseDecision(res.stdout)?.decision).toBe('force_ask');
  });
});
