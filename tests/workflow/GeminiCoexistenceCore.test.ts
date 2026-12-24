/**
 * Antigravity(Gemini) 공존 코어 하네스(PR 1a) 회귀 테스트.
 *
 * 계획서 §3.1의 6개 계약과 1차 독립 코드 리뷰 지적 사항(P0~P3)을 실제 훅 프로세스와
 * 순수 판정 함수로 검증한다.
 * - `gate-scripts-agy.mjs`: 6개 phase × 11경로 66쌍 단위 검증 + 6개 phase 전수 대표 7쌍 Claude/Antigravity
 *   2훅 동치 스모크, 허용 시 빈 stdout, `.agents/` 하위 실행·경로 해석, 빈 `Path` 폴백, 심볼릭 링크/junction
 *   실경로 정규화, fail-closed 예외 처리, 직접 실행 가드·링크 실행·import 검증
 * - `human-gates-agy.mjs`: 사람 게이트 4종 미승인 `deny`·채팅 키워드 승인 시 빈 stdout(대소문자·따옴표·공백 경로·리다이렉션·백틱 포함),
 *   일반 명령 빈 stdout, stdin 파싱 실패 시 `force_ask`
 * - `session-check-agy.mjs`: 정상 무경고, `.gbrain-lock/lock` 디렉터리 락 타 세션 점유 경고,
 *   방금 기동된 자기 세션 락 및 죽은 PID stale lock 무경고, `gstack` 누락 및 다중 표면 탐색
 * - `CSO_PATHS`: `.agents/` 설정·훅 변경의 보안 점검 대상 판정
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  dispatchExecutionMode as dispatchGateExecutionMode,
  evaluateGateScripts,
  hasCodeEvaluationArg as hasGateCodeEvalArg,
  resolveExecutionMode as resolveGateExecutionMode,
} from '../../.agents/hooks/gate-scripts-agy.mjs';
import { evaluateHumanGate } from '../../.agents/hooks/human-gates-agy.mjs';
import {
  detectProductDir,
  dispatchExecutionMode as dispatchSessionExecutionMode,
  evaluateSessionCheck,
  findGbrainLockHolder,
  isProcessAlive,
  readLockContent,
  resolveExecutionMode as resolveSessionExecutionMode,
} from '../../.agents/hooks/session-check-agy.mjs';
import { extractWorkflowGateCommands, GATE_RULES } from '../../.agents/hooks/shell-parser-agy.mjs';
import { editDenialReasonForFile } from '../../.claude/hooks/gate-scripts.mjs';
import { applicableGates } from '../../.claude/lib/change-set.mjs';
import {
  assertPathWithinSandbox,
  cleanupSandboxes,
  createRepoLinkAlias,
  DELIVERED_PHASES,
  makeRepo,
  runAgyGateHook,
  runAgyHumanGateHook,
  runAgySessionCheckHook,
  runGateHook,
  runLinkedAgyHook,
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

  it('직접 실행 가드 단위: execArgv 판정 · 3단 폴백 · 모든 realpath 실패 fail-closed(indeterminate)', async () => {
    // 코드 평가 옵션 판별 (Node.js 실측 계약)
    for (const evalArgv of [
      ['-e', '1'],
      ['--eval', '1'],
      ['--eval=1'],
      ['-pe', '1'],
      ['-p', '1'],
      ['--print', '1'],
      ['--print=1', '1'],
    ]) {
      expect(hasGateCodeEvalArg(evalArgv), `eval: ${evalArgv.join(' ')}`).toBe(true);
    }
    for (const directArgv of [
      [],
      ['-p'],
      ['--print'],
      ['--print=1'],
      ['-p', '--'],
      ['--print', '--'],
      ['--print=1', '--'],
      ['-p', '--no-warnings'],
      ['-p', '--title', 'demo'],
      ['--', '-e', '1'],
    ]) {
      expect(hasGateCodeEvalArg(directArgv), `direct: ${directArgv.join(' ')}`).toBe(false);
    }

    const hookFile = '/repo/.agents/hooks/gate-scripts-agy.mjs';
    const linkEntry = '/alias/.agents/hooks/gate-scripts-agy.mjs';
    const base = { hookFile, pathApi: path.posix, execArgv: [] as string[] };

    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', hookFile],
      }),
    ).toBe('direct');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node'],
      }),
    ).toBe('imported');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', '-'],
      }),
    ).toBe('imported');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        execArgv: ['-e', '1'],
      }),
    ).toBe('imported');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: () => hookFile,
      }),
    ).toBe('direct');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: (p) => p,
      }),
    ).toBe('imported');

    const errWith = (code: string) => Object.assign(new Error(code), { code });
    // native EPERM 시 fallback 성공
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: () => {
          throw errWith('EPERM');
        },
        realpath: () => hookFile,
      }),
    ).toBe('direct');
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: () => {
          throw errWith('EPERM');
        },
        realpath: (p) => p,
      }),
    ).toBe('imported');

    // 양쪽 오류·혼합 오류·hookFile 해석 실패·metaUrl 파싱 실패 → 모두 indeterminate
    for (const [label, nativeErr, fallbackErr] of [
      ['양쪽 EPERM', 'EPERM', 'EPERM'],
      ['양쪽 ENOENT', 'ENOENT', 'ENOENT'],
      ['양쪽 ENOTDIR', 'ENOTDIR', 'ENOTDIR'],
      ['혼합 ENOENT+EPERM', 'ENOENT', 'EPERM'],
    ] as const) {
      expect(
        resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
          ...base,
          argv: ['node', linkEntry],
          realpathNative: () => {
            throw errWith(nativeErr);
          },
          realpath: () => {
            throw errWith(fallbackErr);
          },
        }),
        label,
      ).toBe('indeterminate');
    }
    // 링크 소실(TOCTOU): hookFile은 정상 해석되고 진입 linkEntry에서만 실패할 때도 native→fallback 순서로 시도 후 indeterminate
    for (const [label, nativeErr, fallbackErr] of [
      ['linkEntry 양쪽 ENOENT', 'ENOENT', 'ENOENT'],
      ['linkEntry 양쪽 ENOTDIR', 'ENOTDIR', 'ENOTDIR'],
      ['linkEntry 혼합 ENOENT+EPERM', 'ENOENT', 'EPERM'],
    ] as const) {
      const calls: string[] = [];
      expect(
        resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
          ...base,
          argv: ['node', linkEntry],
          realpathNative: (p) => {
            calls.push(`native:${p}`);
            if (p === linkEntry) throw errWith(nativeErr);
            return p;
          },
          realpath: (p) => {
            calls.push(`fallback:${p}`);
            if (p === linkEntry) throw errWith(fallbackErr);
            return p;
          },
        }),
        label,
      ).toBe('indeterminate');
      expect(calls, `${label} call order`).toEqual([
        `native:${hookFile}`,
        `native:${linkEntry}`,
        `fallback:${hookFile}`,
        `fallback:${linkEntry}`,
      ]);
    }
    expect(
      resolveGateExecutionMode('file:///repo/.agents/hooks/gate-scripts-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: (p) => {
          if (p === hookFile) throw errWith('EACCES');
          return p;
        },
        realpath: (p) => {
          if (p === hookFile) throw errWith('EACCES');
          return p;
        },
      }),
    ).toBe('indeterminate');
    expect(
      resolveGateExecutionMode('not-a-file-url', {
        argv: ['node', linkEntry],
        execArgv: [],
        pathApi: path.posix,
      }),
    ).toBe('indeterminate');

    const runMain = vi.fn();
    const onDeny = vi.fn();
    await dispatchGateExecutionMode('direct', { runMain, onDeny });
    expect(runMain).toHaveBeenCalledTimes(1);
    expect(onDeny).not.toHaveBeenCalled();

    runMain.mockClear();
    onDeny.mockClear();
    await dispatchGateExecutionMode('imported', { runMain, onDeny });
    expect(runMain).not.toHaveBeenCalled();
    expect(onDeny).not.toHaveBeenCalled();

    await dispatchGateExecutionMode('indeterminate', { runMain, onDeny });
    expect(runMain).not.toHaveBeenCalled();
    expect(onDeny).toHaveBeenCalledTimes(1);
    expect(onDeny.mock.calls[0][0]).toContain('⛔ [GATE]');
  });

  it('링크 직접 실행(기본 · -p -- · --print --)은 정상 동작한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });

    const denied = runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
      gate: { filePath: 'game/assets/scripts/logic/Foo.ts' },
    });
    expect(denied.status).toBe(0);
    const deniedParsed = parseAgyGate(denied.stdout);
    expect(deniedParsed?.decision).toBe('deny');
    expect(deniedParsed?.reason).toContain('phase="planning"');

    const allowed = runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
      gate: { filePath: 'docs/development/sessions/sample-plan.md' },
    });
    expect(allowed.status).toBe(0);
    expect(allowed.stdout).toBe('');

    for (const directPrefix of ['short-print-dashdash', 'long-print-dashdash'] as const) {
      const res = runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
        directPrefix,
        gate: { filePath: 'game/assets/scripts/logic/Foo.ts' },
      });
      expect(res.status, directPrefix).toBe(0);
      const parsed = parseAgyGate(res.stdout);
      expect(parsed?.decision, directPrefix).toBe('deny');
      expect(parsed?.reason, directPrefix).toContain('phase="planning"');
    }
  });

  it('WfSandbox 런타임 허용 목록 및 샌드박스 경계 이탈 거부를 회귀 검증한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const sandbox = path.dirname(repo);

    // 미등록 hookName · mode · directPrefix
    expect(() =>
      runLinkedAgyHook(repo, 'unknown-hook' as 'gate-scripts-agy', 'import-eval'),
    ).toThrow(/허용되지 않은 훅 이름/);
    expect(() => runLinkedAgyHook(repo, 'gate-scripts-agy', 'bad-mode' as 'import-eval')).toThrow(
      /허용되지 않은 실행 모드/,
    );
    expect(() =>
      runLinkedAgyHook(repo, 'gate-scripts-agy', 'direct', {
        directPrefix: 'bad-prefix' as 'short-print-dashdash',
      }),
    ).toThrow(/허용되지 않은 directPrefix/);

    // 미등록 productDir 거부 (runLinkedAgyHook 및 runAgySessionCheckHook 공통 경계)
    expect(() =>
      runLinkedAgyHook(repo, 'session-check-agy', 'direct', {
        session: { productDir: '../../escape' as 'antigravity-cli' },
      }),
    ).toThrow(/허용되지 않은 productDir/);

    // ..로 샌드박스를 이탈하는 repo · cwd
    expect(() =>
      runLinkedAgyHook(path.join(sandbox, '..', 'outside-repo'), 'gate-scripts-agy', 'import-eval'),
    ).toThrow(/임시 저장소/);
    expect(() => runAgyGateHook(repo, { cwd: path.join(sandbox, '..', 'outside-cwd') })).toThrow(
      /임시 폴더 밖/,
    );

    // 심볼릭 링크 뒤 .. 조합 거부 (`path.join`은 `..`를 먼저 상쇄하므로 원문 구분자로 전달해 POSIX 괴리 경로를 재현한다)
    const linkInside = path.join(sandbox, 'link-inside-repo');
    fs.symlinkSync(repo, linkInside, process.platform === 'win32' ? 'junction' : 'dir');
    expect(() =>
      runAgyGateHook(repo, { cwd: `${linkInside}${path.sep}..${path.sep}repo` }),
    ).toThrow(/심볼릭 링크 뒤의 \.\. 경로/);

    // 논리 경로와 실경로가 다른 샌드박스 루트(예: macOS /var → /private/var 링크 환경) 회귀 검증
    const realSb = fs.mkdtempSync(path.join(sandbox, 'real-sb-'));
    const logicalSb = path.join(sandbox, 'logical-sb');
    fs.symlinkSync(realSb, logicalSb, process.platform === 'win32' ? 'junction' : 'dir');
    const logicalRepo = path.join(logicalSb, 'repo');
    const logicalAgents = path.join(logicalRepo, '.agents');
    fs.mkdirSync(logicalRepo, { recursive: true });
    const realAgents = assertPathWithinSandbox(logicalSb, logicalAgents);
    expect(realAgents).toBe(path.join(fs.realpathSync.native(realSb), 'repo', '.agents'));
    fs.mkdirSync(realAgents, { recursive: true });
    expect(assertPathWithinSandbox(logicalSb, logicalAgents)).toBe(realAgents);

    // 이미 존재하는 외부 cwd 거부
    const externalDir = fs.mkdtempSync(path.join(path.dirname(sandbox), 'wf-ext-cwd-'));
    try {
      expect(() => runAgyGateHook(repo, { cwd: externalDir })).toThrow(/임시 폴더 밖/);

      // 외부를 가리키는 링크 아래 미생성 cwd 거부 및 외부 디렉터리 미생성 확인
      const linkToOutside = path.join(sandbox, 'link-to-outside');
      fs.symlinkSync(externalDir, linkToOutside, process.platform === 'win32' ? 'junction' : 'dir');
      const uncreatedViaLink = path.join(linkToOutside, 'must-not-exist');
      expect(() => runAgyGateHook(repo, { cwd: uncreatedViaLink })).toThrow(
        /실경로가 임시 폴더 밖/,
      );
      expect(fs.existsSync(path.join(externalDir, 'must-not-exist'))).toBe(false);

      // 끊어진 링크 아래 미생성 cwd 거부
      const deletedTarget = path.join(sandbox, 'deleted-cwd-target');
      fs.mkdirSync(deletedTarget);
      const danglingLink = path.join(sandbox, 'dangling-cwd-link');
      fs.symlinkSync(
        deletedTarget,
        danglingLink,
        process.platform === 'win32' ? 'junction' : 'dir',
      );
      fs.rmSync(deletedTarget, { recursive: true, force: true });
      expect(() => runAgyGateHook(repo, { cwd: path.join(danglingLink, 'sub') })).toThrow(
        /실경로를 안전하게 확인할 수 없/,
      );
    } finally {
      fs.rmSync(externalDir, { recursive: true, force: true });
    }
  });

  it('링크 경로로 import-eval(-e) 실행 시 main()을 돌리지 않고 stdin을 보존한 채 export를 반환한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const sentinelStdin = JSON.stringify({ sentinel: 'gate-eval-intact' });
    const res = runLinkedAgyHook(repo, 'gate-scripts-agy', 'import-eval', {
      stdinInput: sentinelStdin,
    });

    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const parsed = JSON.parse(res.stdout) as {
      exports: Record<string, string>;
      stdin: string;
    };
    expect(parsed.stdin).toBe(sentinelStdin);
    expect(parsed.exports.evaluateGateScripts).toBe('function');
    expect(parsed.exports.resolveExecutionMode).toBe('function');
  });

  it('링크 경로로 import-print(-p) 실행 시 순서 무관 2줄(센티널 + JSON)과 stdin 보존으로 export를 반환한다', () => {
    const repo = makeRepo({ phase: 'planning', git: false });
    const sentinelStdin = JSON.stringify({ sentinel: 'gate-print-intact' });
    const res = runLinkedAgyHook(repo, 'gate-scripts-agy', 'import-print', {
      stdinInput: sentinelStdin,
    });

    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const lines = res.stdout.trim().split(/\r?\n/);
    expect(lines).toHaveLength(2);
    const sentinelLines = lines.filter((line) => line === 'AGY_PRINT_IMPORT_OK');
    const jsonLines = lines.filter((line) => line !== 'AGY_PRINT_IMPORT_OK');
    expect(sentinelLines).toHaveLength(1);
    expect(jsonLines).toHaveLength(1);
    const parsed = JSON.parse(jsonLines[0]) as {
      exports: Record<string, string>;
      stdin: string;
    };
    expect(parsed.stdin).toBe(sentinelStdin);
    expect(parsed.exports.evaluateGateScripts).toBe('function');
    expect(parsed.exports.resolveExecutionMode).toBe('function');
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
  function seedSkills(homeDir: string, productDir = 'antigravity-cli'): void {
    for (const skill of ['gstack-cso', 'gstack-browse']) {
      const skillDir = path.join(homeDir, '.gemini', productDir, 'skills', skill);
      fs.mkdirSync(skillDir, { recursive: true });
      fs.writeFileSync(path.join(skillDir, 'SKILL.md'), `# ${skill}\n`);
    }
  }

  function extractBanner(output: ReturnType<typeof evaluateSessionCheck>): string {
    if (output === null) return '';
    expect(output.injectSteps[0].systemMessage).not.toHaveProperty('metadata');
    return output.injectSteps[0].systemMessage.systemMessage;
  }

  it('단위: isProcessAlive 하위 kill 오류 분류(정상·EPERM·ESRCH)', () => {
    expect(isProcessAlive(1234, () => undefined)).toBe(true);
    expect(
      isProcessAlive(1234, () => {
        throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      }),
    ).toBe(true);
    expect(
      isProcessAlive(1234, () => {
        throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
      }),
    ).toBe(false);
  });

  it('단위: readLockContent 디렉터리형·파일형·빈 디렉터리·I/O 예외 안전 반환', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const sandbox = path.dirname(repo);

    // 디렉터리형 락(.gbrain-lock/lock)
    const dirHome = fs.mkdtempSync(path.join(sandbox, 'lock-dir-'));
    const lockDir = path.join(dirHome, '.gbrain', 'brain.pglite', '.gbrain-lock');
    fs.mkdirSync(lockDir, { recursive: true });
    fs.writeFileSync(path.join(lockDir, 'lock'), '{"pid":111}');
    expect(readLockContent(dirHome)).toBe('{"pid":111}');

    // 빈 디렉터리 락
    const emptyDirHome = fs.mkdtempSync(path.join(sandbox, 'lock-empty-'));
    fs.mkdirSync(path.join(emptyDirHome, '.gbrain', 'brain.pglite', '.gbrain-lock'), {
      recursive: true,
    });
    expect(readLockContent(emptyDirHome)).toBeNull();

    // 파일형 락(.gbrain-lock)
    const fileHome = fs.mkdtempSync(path.join(sandbox, 'lock-file-'));
    const pgliteDir = path.join(fileHome, '.gbrain', 'brain.pglite');
    fs.mkdirSync(pgliteDir, { recursive: true });
    fs.writeFileSync(path.join(pgliteDir, '.gbrain-lock'), '222');
    expect(readLockContent(fileHome)).toBe('222');

    // statSync/readFileSync EACCES 예외 안전 반환
    expect(
      readLockContent(fileHome, {
        existsSync: () => true,
        statSync: () => {
          throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
        },
      }),
    ).toBeNull();
    expect(
      readLockContent(fileHome, {
        existsSync: () => true,
        statSync: () => ({ isDirectory: () => false }),
        readFileSync: () => {
          throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
        },
      }),
    ).toBeNull();
  });

  it('단위: 15초 유예 경계 · ESRCH/antigravity-ide 시나리오 보존 · 비신뢰 정화 · 배너 3종 차이', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const implRepo = repo;
    const planRepo = makeRepo({ phase: 'planning', git: false });
    const sandbox = path.dirname(repo);
    const homeDir = fs.mkdtempSync(path.join(sandbox, 'unit-home-'));
    seedSkills(homeDir, 'antigravity-cli');
    const nowMs = 1_700_000_000_000;

    // 1) 15초 유예 경계: 14,999ms 무경고 vs 15,000ms 경고
    const baseLock = (acquiredAt: number, extra: Record<string, unknown> = {}) =>
      JSON.stringify({ pid: 4321, acquired_at: acquiredAt, subcommand: 'serve', ...extra });

    expect(
      findGbrainLockHolder(homeDir, nowMs, {
        readLockContent: () => baseLock(nowMs - 14_999),
        isProcessAlive: () => true,
      }),
    ).toBeNull();
    const edgeHolder = findGbrainLockHolder(homeDir, nowMs, {
      readLockContent: () => baseLock(nowMs - 15_000),
      isProcessAlive: () => true,
    });
    expect(edgeHolder?.pid).toBe(4321);
    expect(edgeHolder?.subcommand).toBe('serve');

    // 비허용 subcommand 제거 및 범위 밖 acquired_at 정화
    const sanitizedHolder = findGbrainLockHolder(homeDir, nowMs, {
      readLockContent: () => baseLock(1e20, { subcommand: 'bad;inject' }),
      isProcessAlive: () => true,
    });
    expect(sanitizedHolder?.subcommand).toBeNull();
    expect(sanitizedHolder?.acquiredAt).toBeNull();

    // 2) 기존 통합 시나리오 보존 ①: 종료된 프로세스(ESRCH)의 오래된 락(120초 전)은 최종 무경고(null)
    const staleOut = evaluateSessionCheck(
      { workspacePaths: [implRepo], cwd: implRepo },
      {
        homeDir,
        nowMs,
        readLockContent: () => baseLock(nowMs - 120_000),
        kill: () => {
          throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
        },
      },
    );
    expect(staleOut).toBeNull();

    // 3) 기존 통합 시나리오 보존 ②: antigravity-ide에 스킬 설치 + transcriptPath 일치 시 최종 무경고(null)
    const ideHome = fs.mkdtempSync(path.join(sandbox, 'ide-home-'));
    seedSkills(ideHome, 'antigravity-ide');
    const ideOut = evaluateSessionCheck(
      {
        workspacePaths: [implRepo],
        cwd: implRepo,
        transcriptPath: path.join(
          ideHome,
          '.gemini',
          'antigravity-ide',
          'brain',
          'transcript.jsonl',
        ),
      },
      { homeDir: ideHome, nowMs, readLockContent: () => null },
    );
    expect(ideOut).toBeNull();

    // 4) detectProductDir 충돌(transcriptPath 우선) 및 미등록 제품 경로 → 3개 제품 폴더 폴백으로 최종 무경고(null)
    expect(
      detectProductDir({
        transcriptPath: '/home/u/.gemini/antigravity-ide/brain/t.jsonl',
        artifactDirectoryPath: '/home/u/.gemini/antigravity-cli/brain/a',
      }),
    ).toBe('antigravity-ide');
    expect(
      detectProductDir({
        transcriptPath: '/home/u/.gemini/other/brain/t.jsonl',
      }),
    ).toBeNull();
    const fallbackOut = evaluateSessionCheck(
      {
        workspacePaths: [implRepo],
        cwd: implRepo,
        transcriptPath: path.join(ideHome, '.gemini', 'other', 'brain', 'transcript.jsonl'),
      },
      { homeDir: ideHome, nowMs, readLockContent: () => null },
    );
    expect(fallbackOut).toBeNull();

    // 5) workspacePaths[0] vs cwd 우선순위 + 페이로드 동명 필드 무시 (실제 DI에서만 오래된 활성 락 경고 발생)
    const missingHome = fs.mkdtempSync(path.join(sandbox, 'missing-home-'));
    const priorityBanner = extractBanner(
      evaluateSessionCheck(
        {
          workspacePaths: [planRepo],
          cwd: implRepo,
          deps: { homeDir, readLockContent: () => null },
          homeDir,
          nowMs: 0,
          readPhaseState: () => ({ kind: 'missing' }),
          readLockContent: () => null,
          isProcessAlive: () => false,
          existsSync: () => true,
        },
        {
          homeDir: missingHome,
          nowMs,
          readLockContent: () => baseLock(nowMs - 120_000),
          isProcessAlive: () => true,
        },
      ),
    );
    expect(priorityBanner).toContain('phase=planning');
    expect(priorityBanner).toContain('gstack');
    expect(priorityBanner).toContain('gbrain');
    expect(priorityBanner).toContain('PID 4321');

    // 6) 4종 phase 입력 → 3종 배너 출력 차이
    const phaseBanners = {
      known: extractBanner(
        evaluateSessionCheck(
          { workspacePaths: [implRepo] },
          {
            homeDir: missingHome,
            nowMs,
            readLockContent: () => null,
            readPhaseState: () => ({ kind: 'known', phase: 'verification', feature: 'demo' }),
          },
        ),
      ),
      unknown: extractBanner(
        evaluateSessionCheck(
          { workspacePaths: [implRepo] },
          {
            homeDir: missingHome,
            nowMs,
            readLockContent: () => null,
            readPhaseState: () => ({ kind: 'unknown', phase: 'mystery' }),
          },
        ),
      ),
      error: extractBanner(
        evaluateSessionCheck(
          { workspacePaths: [implRepo] },
          {
            homeDir: missingHome,
            nowMs,
            readLockContent: () => null,
            readPhaseState: () => ({ kind: 'error', reason: 'invalid_json' }),
          },
        ),
      ),
      missing: extractBanner(
        evaluateSessionCheck(
          { workspacePaths: [implRepo] },
          {
            homeDir: missingHome,
            nowMs,
            readLockContent: () => null,
            readPhaseState: () => ({ kind: 'missing' }),
          },
        ),
      ),
    };
    expect(phaseBanners.known).toContain('현재 워크플로 상태: `phase=verification`');
    expect(phaseBanners.unknown).toContain('현재 워크플로 상태: (알 수 없는 phase)');
    expect(phaseBanners.error).toContain('현재 워크플로 상태: (알 수 없는 phase)');
    expect(phaseBanners.missing).not.toContain('현재 워크플로 상태:');
  });

  it('단위: session-check-agy 실행 모드 폴백 및 indeterminate 경고 디스패치', async () => {
    const hookFile = '/repo/.agents/hooks/session-check-agy.mjs';
    const linkEntry = '/alias/.agents/hooks/session-check-agy.mjs';
    const errWith = (code: string) => Object.assign(new Error(code), { code });
    const base = { hookFile, pathApi: path.posix, execArgv: [] as string[] };

    expect(
      resolveSessionExecutionMode('file:///repo/.agents/hooks/session-check-agy.mjs', {
        ...base,
        argv: ['node', linkEntry],
        realpathNative: () => {
          throw errWith('EPERM');
        },
        realpath: () => hookFile,
      }),
    ).toBe('direct');
    for (const [nativeErr, fallbackErr] of [
      ['ENOENT', 'ENOENT'],
      ['ENOTDIR', 'ENOTDIR'],
      ['ENOENT', 'EPERM'],
    ] as const) {
      const calls: string[] = [];
      expect(
        resolveSessionExecutionMode('file:///repo/.agents/hooks/session-check-agy.mjs', {
          ...base,
          argv: ['node', linkEntry],
          realpathNative: (p) => {
            calls.push(`native:${p}`);
            if (p === linkEntry) throw errWith(nativeErr);
            return p;
          },
          realpath: (p) => {
            calls.push(`fallback:${p}`);
            if (p === linkEntry) throw errWith(fallbackErr);
            return p;
          },
        }),
        `${nativeErr}+${fallbackErr}`,
      ).toBe('indeterminate');
      expect(calls).toEqual([
        `native:${hookFile}`,
        `native:${linkEntry}`,
        `fallback:${hookFile}`,
        `fallback:${linkEntry}`,
      ]);
    }

    // hookFile 자체가 native·fallback 모두 실패할 때도 indeterminate 반환 및 linkEntry 미호출 검증
    for (const errCode of ['EACCES', 'ENOENT'] as const) {
      const hookCalls: string[] = [];
      expect(
        resolveSessionExecutionMode('file:///repo/.agents/hooks/session-check-agy.mjs', {
          ...base,
          argv: ['node', linkEntry],
          realpathNative: (p) => {
            hookCalls.push(`native:${p}`);
            if (p === hookFile) throw errWith(errCode);
            return p;
          },
          realpath: (p) => {
            hookCalls.push(`fallback:${p}`);
            if (p === hookFile) throw errWith(errCode);
            return p;
          },
        }),
        `hookFile ${errCode}`,
      ).toBe('indeterminate');
      expect(hookCalls).toEqual([`native:${hookFile}`, `fallback:${hookFile}`]);
    }

    const runMain = vi.fn();
    const onIndeterminate = vi.fn();
    await dispatchSessionExecutionMode('indeterminate', { runMain, onIndeterminate });
    expect(runMain).not.toHaveBeenCalled();
    expect(onIndeterminate).toHaveBeenCalledTimes(1);
    expect(onIndeterminate.mock.calls[0][0]).toContain('환경 점검을 완료하지 못했습니다');
  });

  it('대표 스모크: 정상 환경에서는 빈 stdout을 반환하고 복합 경고는 단일 [!CAUTION] 배너를 출력한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });

    const okRes = runAgySessionCheckHook(repo, { gstackPresent: true, gbrainLockPid: null });
    expect(okRes.status).toBe(0);
    expect(okRes.stdout).toBe('');

    const warnRes = runAgySessionCheckHook(repo, {
      gstackPresent: false,
      gbrainLockPid: 'self',
      gbrainLockAcquiredAtMs: Date.now() - 60_000,
    });
    expect(warnRes.status).toBe(0);
    const markdowns = extractUserMarkdowns(warnRes.stdout);
    expect(
      markdowns.some(
        (m) =>
          m.includes('[!CAUTION]') &&
          m.includes('gbrain') &&
          m.includes('subcommand=serve') &&
          m.includes('gstack'),
      ),
    ).toBe(true);
  });

  it('링크 직접 실행(기본 · -p --)으로 세션 점검 경고 배너를 정상 출력한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });

    const direct = runLinkedAgyHook(repo, 'session-check-agy', 'direct', {
      session: { gstackPresent: false, gbrainLockPid: null },
    });
    expect(direct.status).toBe(0);
    expect(extractUserMarkdowns(direct.stdout).some((m) => m.includes('gstack'))).toBe(true);

    const printDashDash = runLinkedAgyHook(repo, 'session-check-agy', 'direct', {
      directPrefix: 'short-print-dashdash',
      session: { gstackPresent: false, gbrainLockPid: null },
    });
    expect(printDashDash.status).toBe(0);
    expect(extractUserMarkdowns(printDashDash.stdout).some((m) => m.includes('gstack'))).toBe(true);
  });

  it('링크 경로로 import-eval(-e) 실행 시 main()을 돌리지 않고 stdin을 보존한 채 export를 반환한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const sentinelStdin = JSON.stringify({ sentinel: 'session-eval-intact' });
    const res = runLinkedAgyHook(repo, 'session-check-agy', 'import-eval', {
      stdinInput: sentinelStdin,
    });

    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const parsed = JSON.parse(res.stdout) as {
      exports: Record<string, string>;
      stdin: string;
    };
    expect(parsed.stdin).toBe(sentinelStdin);
    expect(parsed.exports.evaluateSessionCheck).toBe('function');
    expect(parsed.exports.resolveExecutionMode).toBe('function');
  });

  it('링크 경로로 import-print(-p) 실행 시 순서 무관 2줄(센티널 + JSON)과 stdin 보존으로 export를 반환한다', () => {
    const repo = makeRepo({ phase: 'implementation', git: false });
    const sentinelStdin = JSON.stringify({ sentinel: 'session-print-intact' });
    const res = runLinkedAgyHook(repo, 'session-check-agy', 'import-print', {
      stdinInput: sentinelStdin,
    });

    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const lines = res.stdout.trim().split(/\r?\n/);
    expect(lines).toHaveLength(2);
    const sentinelLines = lines.filter((line) => line === 'AGY_PRINT_IMPORT_OK');
    const jsonLines = lines.filter((line) => line !== 'AGY_PRINT_IMPORT_OK');
    expect(sentinelLines).toHaveLength(1);
    expect(jsonLines).toHaveLength(1);
    const parsed = JSON.parse(jsonLines[0]) as {
      exports: Record<string, string>;
      stdin: string;
    };
    expect(parsed.stdin).toBe(sentinelStdin);
    expect(parsed.exports.evaluateSessionCheck).toBe('function');
    expect(parsed.exports.resolveExecutionMode).toBe('function');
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
