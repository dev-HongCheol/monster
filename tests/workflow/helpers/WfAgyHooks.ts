/**
 * Antigravity 훅 4종(편집 잠금·사람 게이트·세션 점검·생각 레벨 감시)의
 * 격리 실행 환경 준비와 프로세스 실행 도우미.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertPathWithinSandbox,
  envFor,
  envWithIsolatedTmp,
  ROOT,
  type RunResult,
  sandboxRootOf,
} from './WfSandboxCore';

const AGY_GATE_HOOK = path.join(ROOT, '.agents', 'hooks', 'gate-scripts-agy.mjs');
const AGY_HUMAN_GATE_HOOK = path.join(ROOT, '.agents', 'hooks', 'human-gates-agy.mjs');
const AGY_SESSION_CHECK_HOOK = path.join(ROOT, '.agents', 'hooks', 'session-check-agy.mjs');
const AGY_THINKING_GATE_HOOK = path.join(ROOT, '.agents', 'hooks', 'thinking-gate-agy.mjs');

/** Antigravity 편집 잠금 훅(`gate-scripts-agy.mjs`) 호출 옵션. */
export interface AgyGateHookOptions {
  /** 호출할 도구명. 기본 `'edit_file'` */
  toolName?:
    | 'write_file'
    | 'edit_file'
    | 'write_to_file'
    | 'replace_file_content'
    | 'multi_replace_file_content';
  /** 대상 파일 경로를 담는 인자 키. 기본 `'Path'` */
  pathKey?: 'Path' | 'TargetFile' | 'file_path';
  /** 편집하려는 파일 경로 (저장소 기준 상대 경로 또는 절대 경로) */
  filePath?: string;
  /** `toolCall.args`를 직접 지정할 때 사용 (빈 `Path` 폴백 등 엣지 케이스 시험용) */
  argsOverride?: Record<string, unknown>;
  /** stdin 원문을 직접 지정할 때 사용 (JSON 파싱 실패 fail-closed 시험용) */
  rawStdin?: string;
  /** 훅 프로세스의 작업 디렉터리. 기본 `repo` */
  cwd?: string;
  /** stdin 페이로드의 `workspacePaths`. 기본 `[repo]` */
  workspacePaths?: string[];
  /** stdin 페이로드의 `cwd` 필드 (선택) */
  payloadCwd?: string;
  /** true면 자식 프로세스 환경에서 `CLAUDE_PROJECT_DIR`을 제거한다 */
  clearClaudeProjectDir?: boolean;
  /** `PreToolUse` stdin의 `lastUserInput` 값 (`;;` 질문 턴 편집 차단 검증용) */
  lastUserInput?: unknown;
}

/**
 * Antigravity 편집 잠금 훅(`.agents/hooks/gate-scripts-agy.mjs`) 실행에 필요한 `cwd`·`env`·`input`을 준비한다.
 * 이미 존재하는 `cwd`도 `assertPathWithinSandbox`를 통과시켜 샌드박스 이탈과 링크 우회를 차단한다.
 */
export function prepareAgyGateInvocation(
  repo: string,
  opts: AgyGateHookOptions = {},
): { cwd: string; env: NodeJS.ProcessEnv; input: string } {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error('WfSandbox.runAgyGateHook: 임시 저장소에서만 실행할 수 있다.');
  }
  assertPathWithinSandbox(sandbox, repo);

  // 반환된 실경로가 아니라 원본 논리 경로를 유지해 생성 후 재검증한다(링크 샌드박스 오탐 방지).
  const rawCwd = opts.cwd ?? repo;
  let execCwd = assertPathWithinSandbox(sandbox, rawCwd);
  if (!fs.existsSync(execCwd)) {
    fs.mkdirSync(execCwd, { recursive: true });
    execCwd = assertPathWithinSandbox(sandbox, rawCwd);
  }

  const env: NodeJS.ProcessEnv = { ...envFor(repo) };
  if (opts.clearClaudeProjectDir === true) {
    delete env.CLAUDE_PROJECT_DIR;
  } else {
    env.CLAUDE_PROJECT_DIR = repo;
  }

  const payload: Record<string, unknown> = {
    toolCall: {
      name: opts.toolName ?? 'edit_file',
      args: opts.argsOverride ?? { [opts.pathKey ?? 'Path']: opts.filePath ?? '' },
    },
    workspacePaths: opts.workspacePaths ?? [repo],
  };
  if (opts.payloadCwd !== undefined) payload.cwd = opts.payloadCwd;
  if (opts.lastUserInput !== undefined) payload.lastUserInput = opts.lastUserInput;

  return {
    cwd: execCwd,
    env,
    input: opts.rawStdin ?? JSON.stringify(payload),
  };
}

/**
 * Antigravity 편집 잠금 훅(`.agents/hooks/gate-scripts-agy.mjs`)을 실제 프로세스로 실행한다.
 *
 * @param repo `makeRepo`가 돌려준 임시 저장소 경로
 * @param opts stdin 페이로드와 프로세스 실행 환경 옵션
 */
export function runAgyGateHook(repo: string, opts: AgyGateHookOptions): RunResult {
  const { cwd, env, input } = prepareAgyGateInvocation(repo, opts);
  const r = spawnSync(process.execPath, [AGY_GATE_HOOK], {
    cwd,
    encoding: 'utf8',
    input,
    env,
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/** `runAgyHumanGateHook`에서 테스트 덮어쓰기를 허용하는 환경변수 키 목록. */
export type AllowedHumanGateEnvKey =
  | 'GH_REPO'
  | 'CLAUDE_PROJECT_DIR'
  | 'GIT_DIR'
  | 'GIT_WORK_TREE'
  | 'GIT_SSH_COMMAND'
  | 'GIT_CONFIG_GLOBAL'
  | 'GIT_ASKPASS'
  | 'GIT_EDITOR'
  | 'GIT_PAGER'
  | 'GIT_AUTHOR_NAME'
  | 'SSH_ASKPASS'
  | 'SSH_ASKPASS_REQUIRE'
  | 'HUSKY'
  | 'Husky'
  | 'ssh_askpass';

const ALLOWED_HUMAN_GATE_ENV_KEYS: ReadonlySet<string> = new Set<AllowedHumanGateEnvKey>([
  'GH_REPO',
  'CLAUDE_PROJECT_DIR',
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_SSH_COMMAND',
  'GIT_CONFIG_GLOBAL',
  'GIT_ASKPASS',
  'GIT_EDITOR',
  'GIT_PAGER',
  'GIT_AUTHOR_NAME',
  'SSH_ASKPASS',
  'SSH_ASKPASS_REQUIRE',
  'HUSKY',
  'Husky',
  'ssh_askpass',
]);

/** Antigravity 사람 게이트 훅(`human-gates-agy.mjs`) 호출 옵션. */
export interface AgyHumanGateOptions {
  /** `PreToolUse` stdin의 `lastUserInput` 값 (채팅 승인 키워드 검증용). */
  lastUserInput?: unknown;
  /** `PreToolUse` stdin의 `modelName` 값 (전이 명령 자동 허용 전 생각 레벨 충족 검증용). */
  modelName?: string;
  /** `PreToolUse` stdin의 최상위 `cwd` 값. 생략 시 `repo`를 전달한다. */
  payloadCwd?: string;
  /** true면 `PreToolUse` stdin에서 최상위 `cwd` 키 자체를 생략한다. */
  omitPayloadCwd?: boolean;
  /** `PreToolUse` stdin의 `workspacePaths` 덮어쓰기 값. */
  workspacePaths?: string[];
  /** `toolCall.args.Cwd` 값 (타 작업트리·상대 경로·비문자열 차단 검증용). */
  commandCwd?: unknown;
  /** `toolCall.args`에 넣을 경로 키 이름. 기본 `'Cwd'` */
  commandCwdKey?: 'Cwd' | 'cwd' | 'WorkingDirectory';
  /** 훅 프로세스에 덮어쓸 허용 환경변수 (`undefined` 값은 대소문자 무관하게 해당 키를 제거한다). */
  envOverride?: Partial<Record<AllowedHumanGateEnvKey, string | undefined>>;
  /** 원문 stdin을 직접 주입할 때 사용 (파싱 실패 `force_ask` 시험용). */
  rawStdin?: string;
  /** 훅 프로세스의 실제 작업 디렉터리 (`.agents/` 시뮬레이션용). */
  execCwd?: string;
}

/**
 * Antigravity 사람 게이트 훅(`.agents/hooks/human-gates-agy.mjs`)을 실제 프로세스로 실행한다.
 *
 * 호스트 터미널(예: VS Code 통합 터미널의 `GIT_ASKPASS`·`GIT_EDITOR`)과 `envFor`가 주입하는
 * `GIT_*`·`SSH_ASKPASS*`·`HUSKY` 키를 `envOverride` 적용 전에 대소문자 무관하게 제거해
 * 테스트 결과를 실행 터미널 환경과 격리한다.
 *
 * @param repo `makeRepo`가 돌려준 임시 저장소 경로
 * @param commandLine `run_command`의 `CommandLine` 인자 값
 * @param rawStdinOrOpts 원문 stdin 문자열 또는 호출 옵션 객체
 */
export function runAgyHumanGateHook(
  repo: string,
  commandLine: string,
  rawStdinOrOpts?: string | AgyHumanGateOptions,
): RunResult {
  const opts: AgyHumanGateOptions =
    typeof rawStdinOrOpts === 'string' ? { rawStdin: rawStdinOrOpts } : (rawStdinOrOpts ?? {});
  const toolArgs: Record<string, unknown> = { CommandLine: commandLine };
  if (opts.commandCwd !== undefined) {
    toolArgs[opts.commandCwdKey ?? 'Cwd'] = opts.commandCwd;
  }
  const payload: Record<string, unknown> = {
    toolCall: {
      name: 'run_command',
      args: toolArgs,
    },
    workspacePaths: opts.workspacePaths ?? [repo],
  };
  if (opts.omitPayloadCwd !== true) {
    payload.cwd = opts.payloadCwd ?? repo;
  }
  if (opts.lastUserInput !== undefined) {
    payload.lastUserInput = opts.lastUserInput;
  }
  if (opts.modelName !== undefined) {
    payload.modelName = opts.modelName;
  }
  const env: NodeJS.ProcessEnv = { ...envFor(repo) };
  for (const key of Object.keys(env)) {
    const upper = key.toUpperCase();
    if (
      upper.startsWith('GIT_') ||
      upper === 'SSH_ASKPASS' ||
      upper === 'SSH_ASKPASS_REQUIRE' ||
      upper === 'HUSKY'
    ) {
      delete env[key];
    }
  }
  if (opts.envOverride) {
    for (const [k, v] of Object.entries(opts.envOverride)) {
      if (!ALLOWED_HUMAN_GATE_ENV_KEYS.has(k)) {
        throw new Error(`허용되지 않은 envOverride 키: ${k}`);
      }
      const targetUpper = k.toUpperCase();
      for (const existing of Object.keys(env)) {
        if (existing.toUpperCase() === targetUpper) delete env[existing];
      }
      if (v !== undefined) {
        env[k] = v;
      }
    }
  }
  const r = spawnSync(process.execPath, [AGY_HUMAN_GATE_HOOK], {
    cwd: opts.execCwd ?? repo,
    encoding: 'utf8',
    input: opts.rawStdin ?? JSON.stringify(payload),
    env,
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/** Antigravity 세션 시작 점검 훅(`session-check-agy.mjs`) 호출 옵션. */
export interface AgySessionCheckOptions {
  /** 가짜 홈에 필수 gstack 스킬(`gstack-browse`)을 배치할지. 기본 `true` */
  gstackPresent?: boolean;
  /** 가짜 홈에서 gstack 스킬을 배치할 Antigravity 제품 폴더. 기본 `'antigravity-cli'` */
  productDir?: 'antigravity-cli' | 'antigravity' | 'antigravity-ide';
  /** `SessionStart` 페이로드의 `transcriptPath`에 제품 경로를 넣어 표면 감지를 시험할지 */
  includeTranscriptPath?: boolean;
  /** 가짜 홈(`fakeHome`) 기준 상대 경로 → 파일 내용 맵 (잔여 파일 퇴역 회귀 시험용). */
  extraHomeFiles?: Record<string, string>;
}

const ALLOWED_AGY_PRODUCT_DIRS: ReadonlySet<string> = new Set([
  'antigravity-cli',
  'antigravity',
  'antigravity-ide',
]);

/**
 * Antigravity 세션 시작 점검 훅(`.agents/hooks/session-check-agy.mjs`) 실행용 가짜 홈·환경·입력을 준비한다.
 */
export function prepareAgySessionCheckInvocation(
  repo: string,
  opts: AgySessionCheckOptions = {},
): { cwd: string; env: NodeJS.ProcessEnv; input: string } {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error('WfSandbox.runAgySessionCheckHook: 임시 저장소에서만 실행할 수 있다.');
  }
  const safeRepo = assertPathWithinSandbox(sandbox, repo);
  const productDir = opts.productDir ?? 'antigravity-cli';
  if (!ALLOWED_AGY_PRODUCT_DIRS.has(productDir)) {
    throw new Error(
      `WfSandbox.runAgySessionCheckHook: 허용되지 않은 productDir다: ${String(productDir)}`,
    );
  }
  const fakeHome = fs.mkdtempSync(path.join(sandbox, 'home-'));

  if (opts.gstackPresent !== false) {
    for (const skill of ['gstack-browse']) {
      const skillDir = path.join(fakeHome, '.gemini', productDir, 'skills', skill);
      const safeSkillDir = assertPathWithinSandbox(fakeHome, skillDir);
      fs.mkdirSync(safeSkillDir, { recursive: true });
      fs.writeFileSync(path.join(safeSkillDir, 'SKILL.md'), `# ${skill}\n`);
    }
  }

  if (opts.extraHomeFiles) {
    for (const [relPath, content] of Object.entries(opts.extraHomeFiles)) {
      const target = assertPathWithinSandbox(fakeHome, path.join(fakeHome, relPath));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf8');
    }
  }

  const payload: Record<string, unknown> = {
    workspacePaths: [repo],
    cwd: safeRepo,
  };
  if (opts.includeTranscriptPath === true) {
    payload.transcriptPath = path.join(
      fakeHome,
      '.gemini',
      productDir,
      'brain',
      'transcript.jsonl',
    );
  }
  return {
    cwd: safeRepo,
    env: {
      ...envFor(repo),
      HOME: fakeHome,
      USERPROFILE: fakeHome,
    },
    input: JSON.stringify(payload),
  };
}

/**
 * Antigravity 세션 시작 점검 훅(`.agents/hooks/session-check-agy.mjs`)을 격리된 홈 디렉터리로 실행한다.
 *
 * 실제 장비의 `~/.gemini` 상태에 영향을 받지 않도록 임시 폴더 아래에 가짜 홈을 만들어
 * `HOME`과 `USERPROFILE`로 주입한다.
 *
 * @param repo `makeRepo`가 돌려준 임시 저장소 경로
 * @param opts `gstack` 존재 여부와 제품 경로 주입 옵션
 */
export function runAgySessionCheckHook(repo: string, opts: AgySessionCheckOptions = {}): RunResult {
  const { cwd, env, input } = prepareAgySessionCheckInvocation(repo, opts);
  const r = spawnSync(process.execPath, [AGY_SESSION_CHECK_HOOK], {
    cwd,
    encoding: 'utf8',
    input,
    env,
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/** Antigravity 생각 레벨 · 컨텍스트 감시 훅(`thinking-gate-agy.mjs`) 호출 옵션. */
export interface AgyThinkingGateOptions {
  /** 훅 이벤트 이름. 기본 `'PreInvocation'` */
  hookEventName?: 'PreInvocation' | 'PreToolUse';
  /** 현재 세션 모델 ID 또는 표시명 (예: `'gemini-4-neon-xhigh'`, `'auto'`). */
  modelName?: string;
  /** 대화 ID — 같은 저장소 임시 폴더 안에서 캐시 키로 쓰인다. */
  conversationId?: string;
  /** `PreInvocation`의 턴 내 호출 번호 (0이면 새 사용자 턴 시작, 0-indexed). */
  invocationNum?: number;
  /** `PreInvocation`의 `lastUserInput` 값 (승인 턴 목표 단계 판정 검증용). */
  lastUserInput?: unknown;
  /** `transcript_full.jsonl` 파일 경로. */
  transcriptPath?: string;
  /** `PreToolUse` (`run_command`)일 때 검사할 `CommandLine`. */
  commandLine?: string;
  /** 원문 stdin을 직접 주입할 때 사용 (JSON 파싱 실패 시험용). */
  rawStdin?: string;
  /** 훅 프로세스의 실제 작업 디렉터리 (`.agents/` 시뮬레이션용). */
  execCwd?: string;
  /** `hooks.json`과 동일하게 `--event=<eventName>` CLI 인자를 전달할지. 기본 `true` */
  passCliEvent?: boolean;
}

function isPathSameOrInside(base: string, target: string): boolean {
  const resolvedBase = path.resolve(base);
  const resolvedTarget = path.resolve(target);
  const rel = path.relative(
    process.platform === 'win32' ? resolvedBase.toLowerCase() : resolvedBase,
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget,
  );
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function pickRelativeTranscriptSandbox(sandbox: string): string {
  const cwd = path.resolve(process.cwd());
  // Windows 8.3 짧은 경로 cwd는 논리 sandbox 안에, macOS `/private/var` cwd는 실경로 sandbox 안에 놓인다.
  if (isPathSameOrInside(sandbox, cwd)) return sandbox;
  const realSandbox = fs.realpathSync.native(sandbox);
  if (isPathSameOrInside(realSandbox, cwd)) return realSandbox;
  return sandbox;
}

/**
 * Antigravity 생각 레벨 · 컨텍스트 감시 훅(`thinking-gate-agy.mjs`) 실행에 필요한
 * `cwd`·`env`·`input`·`tmpDir`·`eventArgs`를 준비한다.
 *
 * `repo`·`execCwd`·`tmp-thinking-guard`·하위 캐시 폴더(`monster-agy-thinking-guard`)·
 * 가짜 홈(`home-thinking-guard`)·`transcriptPath` 전부를 `assertPathWithinSandbox`로 검증해
 * 외부 링크·끊어진 링크·`..` 이탈을 실행 전 차단한다.
 * `opts.rawStdin`은 파싱 실패·악성 JSON 시험용으로 의도적으로 열린 별도 테스트 경계다.
 */
export function prepareAgyThinkingGateInvocation(
  repo: string,
  opts: AgyThinkingGateOptions = {},
): { cwd: string; env: NodeJS.ProcessEnv; input: string; tmpDir: string; eventArgs: string[] } {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error('WfSandbox.runAgyThinkingGateHook: 임시 저장소에서만 실행할 수 있다.');
  }
  assertPathWithinSandbox(sandbox, repo);

  // 반환된 실경로가 아니라 원본 논리 경로를 유지해 생성 후 재검증한다(링크 샌드박스 오탐 방지).
  const rawCwd = opts.execCwd ?? repo;
  let execCwd = assertPathWithinSandbox(sandbox, rawCwd);
  // 상대 transcriptPath는 process.cwd()가 속한 sandbox 표기(논리 또는 실경로) 기준으로 검증한다.
  const transcriptSandbox =
    opts.transcriptPath !== undefined && !path.isAbsolute(opts.transcriptPath)
      ? pickRelativeTranscriptSandbox(sandbox)
      : sandbox;
  const safeTranscriptPath =
    opts.transcriptPath !== undefined
      ? assertPathWithinSandbox(transcriptSandbox, opts.transcriptPath)
      : undefined;
  if (!fs.existsSync(execCwd)) {
    fs.mkdirSync(execCwd, { recursive: true });
    execCwd = assertPathWithinSandbox(sandbox, rawCwd);
  }

  const rawTmpDir = path.join(sandbox, 'tmp-thinking-guard');
  let tmpDir = assertPathWithinSandbox(sandbox, rawTmpDir);
  if (!fs.existsSync(tmpDir)) {
    fs.mkdirSync(tmpDir, { recursive: true });
    tmpDir = assertPathWithinSandbox(sandbox, rawTmpDir);
  }
  // 훅이 실제로 쓰는 하위 캐시 폴더도 외부 링크·끊어진 링크 여부를 사전 검증한다.
  assertPathWithinSandbox(sandbox, path.join(rawTmpDir, 'monster-agy-thinking-guard'));

  const rawHomeDir = path.join(sandbox, 'home-thinking-guard');
  let fakeHome = assertPathWithinSandbox(sandbox, rawHomeDir);
  if (!fs.existsSync(fakeHome)) {
    fs.mkdirSync(fakeHome, { recursive: true });
    fakeHome = assertPathWithinSandbox(sandbox, rawHomeDir);
  }

  const eventName = opts.hookEventName ?? 'PreInvocation';
  const payload: Record<string, unknown> = {
    hookEventName: eventName,
    workspacePaths: [repo],
    cwd: repo,
  };
  if (opts.modelName !== undefined) payload.modelName = opts.modelName;
  if (opts.conversationId !== undefined) payload.conversationId = opts.conversationId;
  if (opts.invocationNum !== undefined) payload.invocationNum = opts.invocationNum;
  if (opts.lastUserInput !== undefined) payload.lastUserInput = opts.lastUserInput;
  if (safeTranscriptPath !== undefined) payload.transcriptPath = safeTranscriptPath;
  if (eventName === 'PreToolUse') {
    payload.toolCall = {
      name: 'run_command',
      args: { CommandLine: opts.commandLine ?? '' },
    };
  }

  const env: NodeJS.ProcessEnv = {
    ...envWithIsolatedTmp(envFor(repo), tmpDir),
    HOME: fakeHome,
    USERPROFILE: fakeHome,
  };
  const eventArgs = opts.passCliEvent === false ? [] : [`--event=${eventName}`];

  return {
    cwd: execCwd,
    env,
    input: opts.rawStdin ?? JSON.stringify(payload),
    tmpDir,
    eventArgs,
  };
}

/**
 * Antigravity 생각 레벨 · 컨텍스트 감시 훅(`.agents/hooks/thinking-gate-agy.mjs`)을
 * 격리된 임시 캐시(`TMP`/`TEMP`/`TMPDIR`)와 가짜 홈(`HOME`/`USERPROFILE`) 환경에서 실제 프로세스로 실행한다.
 *
 * 같은 `repo`에서 여러 번 호출하면 샌드박스 하위 `tmp-thinking-guard/`를 공유하므로
 * 중복 배너 억제와 `/compact` 리셋을 실제 파일 캐시로 검증할 수 있고, 장비의 실제
 * `os.tmpdir()`은 오염되지 않는다.
 *
 * @param repo `makeRepo`가 돌려준 임시 저장소 경로
 * @param opts 이벤트 종류·모델·트랜스크립트·명령줄 주입 옵션
 */
export function runAgyThinkingGateHook(
  repo: string,
  opts: AgyThinkingGateOptions = {},
): RunResult & { tmpDir: string } {
  const { cwd, env, input, tmpDir, eventArgs } = prepareAgyThinkingGateInvocation(repo, opts);
  const r = spawnSync(process.execPath, [AGY_THINKING_GATE_HOOK, ...eventArgs], {
    cwd,
    encoding: 'utf8',
    input,
    env,
  });
  if (r.error) throw r.error;
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', tmpDir };
}
