/**
 * 워크플로우 다이어트 W8 — 편집 잠금 훅(`.claude/hooks/gate-scripts.mjs`) 테스트.
 *
 * `WorkflowDiet.test.ts`에서 W8 절(`#18`~`#20`)을 분리했다. 정책 조합 36회는 이미 export된
 * `editDenialReasonForFile`로 단위 검증하고, 실제 Node 프로세스(`runGateHook`)는 상태 읽기·
 * stdin/JSON 프로토콜·직접 실행 가드를 확인하는 대표 스모크 7건만 유지한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanupSandboxes, makeRepo, runGateHook, runWf } from './helpers/WfSandbox';

/** 임시 저장소를 쓰는 절의 시간 제한. */
const SANDBOX = { timeout: 30_000 };

afterAll(cleanupSandboxes);

/** 훅을 불러올 때 함께 쓸 수 있는 판정 함수와 단계 목록. */
type GateHook = {
  EDITABLE_PHASES: Set<string>;
  TEST_EDITABLE_PHASES: Set<string>;
  editablePhasesFor: (rel: string) => Set<string> | null;
  editDenialReasonForFile: (
    rootDir: string,
    targetPath: string,
    getPhase: () => string | undefined,
  ) => string | null;
};

let hook: GateHook;
let unitRoot = '';

beforeAll(async () => {
  hook = (await import('../../.claude/hooks/gate-scripts.mjs')) as GateHook;
  unitRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-edit-gate-'));
});

afterAll(() => {
  fs.rmSync(unitRoot, { recursive: true, force: true });
});

describe('W8 — editablePhasesFor: 어떤 파일을 잠그나', () => {
  it.each([
    'game/assets/scripts/Player.ts',
    '.claude/workflow.mjs',
    '.claude/typecheck.mjs',
    '.claude/lib/verify.mjs',
    '.claude/hooks/gate-scripts.mjs',
    '.claude/hooks/check-gstack.sh',
    'tools/blender/bake.py',
    'tools/art/postprocess.ts',
    'tools/win/setup.ps1',
    'vitest.config.ts',
    'tools/x.mts',
    'tools/x.cts',
    'tools/x.jsx',
    'tools/win/run.cmd',
    'tools/win/run.bat',
    // Windows 파일 시스템은 대소문자를 가리지 않으므로 대문자로 바꾼 경로도 같은 파일이다.
    'tools/a.MJS',
    'game/assets/scripts/A.TS',
  ])('코드 %s → implementation/verification에서만', (rel) => {
    expect(hook.editablePhasesFor(rel)).toBe(hook.EDITABLE_PHASES);
  });

  it.each([
    '.claude/settings.json',
    'package.json',
    'game/package.json',
    'biome.json',
    'tsconfig.tests.json',
    'game/tsconfig.json',
    '.husky/pre-commit',
    'biome.jsonc',
    '.CLAUDE/Settings.json',
    '.claude/settings.local.json',
    'Package.json',
  ])('훅이나 검사를 끌 수 있는 설정 %s → implementation/verification에서만', (rel) => {
    expect(hook.editablePhasesFor(rel)).toBe(hook.EDITABLE_PHASES);
  });

  it.each([
    'tests/workflow/Demo.test.ts',
    'tests/workflow/helpers/WfSandbox.ts',
    'tests/workflow/fixtures/fake-pnpm.mjs',
  ])('테스트 코드 %s → qa-setup에서도', (rel) => {
    expect(hook.editablePhasesFor(rel)).toBe(hook.TEST_EDITABLE_PHASES);
  });

  it.each([
    'docs/development/plan.md',
    'docs/design/mockups/result-stats.html',
    'game/assets/resources/i18n/ko.json',
    'tests/workflow/fixtures/state.json',
    '.vscode/settings.json',
    '../scratch/probe.mjs',
    'node_modules/vitest/index.js',
  ])('코드가 아니거나 저장소 밖 %s → 잠그지 않는다', (rel) => {
    expect(hook.editablePhasesFor(rel)).toBeNull();
  });
});

describe('W8 — editDenialReasonForFile: phase × 파일 정책 단위 매트릭스', () => {
  const GAME = 'game/assets/scripts/Player.ts';
  const TOOL = '.claude/workflow.mjs';
  const CONFIG = '.claude/settings.json';
  const TEST = 'tests/workflow/Demo.test.ts';
  const denyAt = (phase: string, target: string) =>
    hook.editDenialReasonForFile(unitRoot, target, () => phase);

  it.each([
    'planning',
    'user-verification',
    'pr-ready',
    'done',
  ])('%s에서는 게임 스크립트·도구 코드·검사 설정·테스트 코드를 모두 막는다', (phase) => {
    for (const file of [GAME, TOOL, CONFIG, TEST]) {
      expect(denyAt(phase, file), `${phase}:${file}`).not.toBeNull();
    }
  });

  it('qa-setup에서는 테스트 코드만 고칠 수 있다 — RED 테스트를 이 phase에서 쓴다', () => {
    expect(denyAt('qa-setup', TEST)).toBeNull();
    for (const file of [GAME, TOOL, CONFIG]) {
      expect(denyAt('qa-setup', file), file).not.toBeNull();
    }
  });

  it.each(['implementation', 'verification'])('%s에서는 코드를 모두 고칠 수 있다', (phase) => {
    for (const file of [GAME, TOOL, CONFIG, TEST]) {
      expect(denyAt(phase, file), `${phase}:${file}`).toBeNull();
    }
  });

  it('코드가 아닌 파일과 저장소 밖 파일은 잠긴 phase에서도 통과한다', () => {
    expect(denyAt('user-verification', 'docs/development/plan.md')).toBeNull();
    expect(denyAt('user-verification', path.join(os.tmpdir(), 'scratch', 'probe.mjs'))).toBeNull();
  });

  it('대소문자만 바꾼 경로도 막는다 — Windows에서는 같은 파일이다', () => {
    expect(denyAt('user-verification', '.CLAUDE/Settings.json')).not.toBeNull();
    expect(denyAt('user-verification', '.claude/WORKFLOW.MJS')).not.toBeNull();
    expect(denyAt('implementation', '.claude/Workflow-State.json')).not.toBeNull();
  });

  it('절대 경로로 줘도 저장소 안의 코드면 막는다', () => {
    expect(denyAt('user-verification', path.join(unitRoot, '.claude', 'workflow.mjs'))).not.toBe(
      null,
    );
  });

  it('상태 파일은 implementation에서도 막는다', () => {
    expect(denyAt('implementation', '.claude/workflow-state.json')).not.toBeNull();
  });

  it('막을 때는 멈추고 사용자에게 알리라고 안내한다 — 다른 길로 돌아가지 않는다', () => {
    const reason = denyAt('user-verification', TOOL) ?? '';
    expect(reason).toContain('user-verification');
    expect(reason).toContain('사용자에게 알리');
  });
});

describe('W8 — 편집 잠금 훅 CLI 배선 스모크 (7건)', SANDBOX, () => {
  const repos = new Map<string, string>();
  const repoAt = (phase: string): string => {
    let repo = repos.get(phase);
    if (!repo) {
      repo = makeRepo({ git: false, phase });
      repos.set(phase, repo);
    }
    return repo;
  };
  const GAME = 'game/assets/scripts/Player.ts';
  const TOOL = '.claude/workflow.mjs';
  const TEST = 'tests/workflow/Demo.test.ts';

  it('잠긴 phase(user-verification)에서 코드 편집을 막고 사용자 알림 안내를 낸다', () => {
    const reason = runGateHook(repoAt('user-verification'), TOOL) ?? '';
    expect(reason).toContain('user-verification');
    expect(reason).toContain('사용자에게 알리');
  });

  it('done phase에서도 코드 편집을 막는다', () => {
    expect(runGateHook(repoAt('done'), TOOL)).not.toBeNull();
  });

  it('qa-setup에서는 테스트 파일 편집을 통과시킨다', () => {
    expect(runGateHook(repoAt('qa-setup'), TEST)).toBeNull();
  });

  it('qa-setup에서는 게임 코드 편집을 막는다', () => {
    expect(runGateHook(repoAt('qa-setup'), GAME)).not.toBeNull();
  });

  it('implementation에서는 게임 코드 편집을 통과시킨다', () => {
    expect(runGateHook(repoAt('implementation'), GAME)).toBeNull();
  });

  it('implementation에서도 상태 파일 직접 편집을 막는다', () => {
    expect(runGateHook(repoAt('implementation'), '.claude/workflow-state.json')).not.toBeNull();
  });

  it('import 전용 환경변수가 켜져 있어도 훅을 직접 띄우면 막는다', () => {
    process.env.GATE_HOOK_IMPORT_ONLY = '1';
    try {
      expect(runGateHook(repoAt('user-verification'), TOOL)).not.toBeNull();
    } finally {
      delete process.env.GATE_HOOK_IMPORT_ONLY;
    }
  });
});

describe('W8 — status가 지금 무엇을 고칠 수 있는지 보여 준다', SANDBOX, () => {
  let repo = '';
  let initialState = '';
  const statePath = () => path.join(repo, '.claude/workflow-state.json');

  beforeAll(() => {
    repo = makeRepo({ git: false, phase: 'implementation' });
    initialState = fs.readFileSync(statePath(), 'utf8');
  });

  beforeEach(() => {
    fs.writeFileSync(statePath(), initialState);
  });

  it.each([
    ['implementation', 'code editable: YES'],
    ['qa-setup', 'code editable: tests only'],
    ['user-verification', 'code editable: no (locked)'],
  ])('%s → %s', (phase, line) => {
    const state = JSON.parse(initialState);
    fs.writeFileSync(statePath(), `${JSON.stringify({ ...state, phase }, null, 2)}\n`);
    const r = runWf(repo, ['status']);
    expect(r.stdout).toContain(line);
  });
});
