/**
 * 워크플로우 도구(`.claude/workflow.mjs`)와 편집 잠금 훅(`.claude/hooks/gate-scripts.mjs`)을 실제
 * 프로세스로 띄워 보는 시험용 임시 저장소.
 *
 * 두 테스트 파일에 따로 있던 도우미를 합쳤다. `DocsHygiene.test.ts`의 `makeRepo`·`runWf`(임시 git
 * 저장소에서 도구를 실행한다)와 `ClaudeMdSplit.test.ts`의 `makeSandbox`(git이 아닌 폴더에 상태 파일과
 * 절차 문서를 옵션대로 만든다)다. 임시 저장소를 만드는 규칙이 두 벌이면 한쪽만 고쳤을 때 다른 쪽이
 * 낡은 채로 초록불을 유지한다.
 *
 * **프로세스를 띄우는 코드는 영역 폴더의 `helpers/`에만 둔다.** 테스트 파일(`*.test.ts`)은
 * `/cso` 점검 대상이 아니다 — 모든 슬라이스가 기능 테스트 파일을 만들기 때문에, 넣으면 `/cso`가
 * 「해당 없음」으로 나오는 경우가 한 번도 없다. 그 대신 테스트 파일은 프로세스를 띄우지 않아야 하고
 * (`WorkflowDiet.test.ts`가 잰다), 여기 도우미가 할 수 있는 일이 좁아야 한다. 그래서 `git()`은 허용된 하위 명령만 받는다.
 *
 * `makeRepo()`의 기본값: phase `verification`, QA 문서 있음, 게임 변경 없음, `/cso` 해당 없음,
 * git 저장소 없음(`git: false`). `git: true`일 때 `HEAD`는 `feat/demo`다.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const WORKFLOW_MJS = path.join(ROOT, '.claude', 'workflow.mjs');
const GATE_HOOK = path.join(ROOT, '.claude', 'hooks', 'gate-scripts.mjs');
const AGY_GATE_HOOK = path.join(ROOT, '.agents', 'hooks', 'gate-scripts-agy.mjs');
const AGY_HUMAN_GATE_HOOK = path.join(ROOT, '.agents', 'hooks', 'human-gates-agy.mjs');
const AGY_SESSION_CHECK_HOOK = path.join(ROOT, '.agents', 'hooks', 'session-check-agy.mjs');
const AGY_THINKING_GATE_HOOK = path.join(ROOT, '.agents', 'hooks', 'thinking-gate-agy.mjs');
const FAKE_PNPM_SRC = path.join(ROOT, 'tests', 'workflow', 'fixtures', 'fake-pnpm.mjs');

/** 배달 대상 phase — `done`은 제외한다(문서 여섯 개, phase 일곱 개). */
export const DELIVERED_PHASES = [
  'planning',
  'qa-setup',
  'implementation',
  'verification',
  'user-verification',
  'pr-ready',
];

/** 상태 파일의 모양. 이 슬라이스가 더하는 값은 `[key: string]`으로 받는다. */
export interface SandboxState {
  feature: string;
  phase: string;
  test_skipped: boolean;
  test_skip_reason: string | null;
  ts_check_scope: string | null;
  verification: {
    cso_done: boolean;
    ts_check_clean: boolean;
    lint_clean: boolean;
    code_review_clean: boolean;
  };
  docs_delivered: string[];
  canon_updated: string[];
  canon_skip_reason: string | null;
  [key: string]: unknown;
}

export interface RepoOptions {
  /** 시작 phase. 기본 `verification` */
  phase?: string;
  /** 기능 슬러그. 브랜치 `feat/<feature>`와 계획·QA 문서 파일명에 쓴다. 기본 `demo` */
  feature?: string;
  /** 상태 파일에 덮어쓸 값. 옵션으로는 못 만드는 모양(새 키, 옛 형식)을 넣을 때 쓴다 */
  state?: Record<string, unknown>;
  /**
   * `/cso` 통과 표시와 기록용 값 셋(타입·린트·범위)을 통과로 둘지 (전체 pass 경로 테스트용). 코드 리뷰
   * 표시는 거짓으로 남겨 `pass review`가 마지막 기록이 되게 한다
   */
  allChecksClean?: boolean;
  /** 이미 배달된 phase 목록 (차등 배달 테스트용) */
  docsDelivered?: string[];
  /** 정본 갱신 선언 (pass의 정본 게이트) */
  canonUpdated?: string[];
  /** 정본 갱신 없음 사유 (pass의 정본 게이트) */
  canonSkipReason?: string;
  /** 테스트 스킵 상태 — ready-impl이 vitest를 띄우지 않게 한다 */
  testSkipped?: boolean;
  /** 계획 문서를 만들지 (approve-plan 게이트) */
  planDoc?: boolean;
  /** QA 문서를 만들지. false면 만들지 않는다 */
  qaDoc?: boolean;
  /** QA 문서에 미확정 표시를 넣을지 (pass의 QA 확정 게이트) */
  qaProvisional?: boolean;
  /** 이 phase 문서만 만들지 않는다 */
  omitDoc?: string;
  /** 이 phase 문서를 읽을 수 없게 만든다 (파일 자리에 디렉터리를 둔다) */
  unreadableDoc?: string;
  /** 인덱스(README.md)를 만들지 않는다 */
  omitIndex?: boolean;
  /** 절차 문서 디렉터리 자체를 만들지 않는다 */
  omitDir?: boolean;
  /** `c3`에 `game/assets/scripts/x.ts`를 더해 `game/**` 변경을 만든다 */
  gameChange?: boolean;
  /** `c3`에 `.claude/wf-sandbox.mjs`를 더해 `/cso`를 해야 하는 상황을 만든다 */
  csoApplicable?: boolean;
  /** `HEAD`를 `main`에 둔다. `main`에서 `reset --hard HEAD~1`을 하는 테스트가 쓴다 */
  checkout?: 'main';
  /** true면 git 저장소를 초기화한다. 기본 false (git 저장소가 필요할 때만 git: true 지정) */
  git?: boolean;
  /** true면 `.claude/workflow.mjs`·`.claude/lib/gbrain-sync.mjs` 스텁 파일을 배치한다 (`node` 실경로 검증용) */
  stubClaudeScripts?: boolean;
}

/** 실제 프로세스를 띄운 결과. */
export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/**
 * `git(dir, ...args)`가 받는 하위 명령. 테스트가 실제로 쓰는 것만 둔다.
 *
 * 전역 옵션(`-c`·`-C`·`--exec-path`·`--git-dir`·`--work-tree`·`--config-env`)은 하위 명령 앞에 오므로
 * 첫 인자를 이 목록과 비교하는 것으로 함께 막힌다. 받은 인자를 그대로 넘기면 `-c core.fsmonitor=<명령>`
 * 으로 테스트 파일에서 아무 명령이나 실행할 수 있다. 같은 이유로 `config`(`core.fsmonitor`를 적어 두면
 * 그 뒤의 모든 git 호출이 그 명령을 실행한다)와 `rebase`(`--exec <명령>`)는 넣지 않는다.
 *
 * 이 목록은 실행 경로를 좁히는 것이지 완전한 격리는 아니다 — `commit`은 저장소의 `.git/hooks`를,
 * `init --template`은 템플릿의 훅을 실행할 수 있다. 목록을 늘릴 때는 그 명령이 다른 명령을 실행할 수
 * 있는지를 먼저 본다.
 */
const ALLOWED_GIT = new Set([
  'init',
  'add',
  'commit',
  'switch',
  'checkout',
  'update-ref',
  'reset',
  'cat-file',
  'rev-parse',
]);

/** 이 세션이 만든 임시 폴더(저장소와 `bin/`의 부모). `cleanupSandboxes`가 지운다. */
const sandboxes: string[] = [];

/** stub 절차 문서 — 제목 줄(요약에 살아남는 부분)과 본문 표식을 분리해 둔다. */
export function stubDoc(phase: string): string {
  return [
    `# ${phase} 절차`,
    '',
    '## 첫 게이트',
    '',
    `BODY-${phase}`,
    '',
    '## 둘째 게이트',
    '',
    `BODY-${phase}-끝`,
    '',
  ].join('\n');
}

/**
 * `dir`이 속한 임시 폴더. 임시 폴더 밖(예: 이 레포)이면 null이다.
 */
function sandboxRootOf(dir: string): string | null {
  return sandboxes.find((s) => dir === s || dir.startsWith(s + path.sep)) ?? null;
}

/** `parent` 기준으로 `target`이 같은 경로이거나 그 하위 경로인지 확인한다. */
function isSameOrInside(parent: string, target: string): boolean {
  const rel = path.relative(parent, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * 원본 경로에 `..`가 포함될 때 그 앞선 접두사가 심볼릭 링크/junction이면 예외로 거부한다.
 * POSIX 커널은 링크를 먼저 푼 뒤 `..`를 적용하므로 `path.resolve` 결과와 실제 대상이 갈린다.
 */
function rejectSymlinkBeforeDotDot(candidatePath: string): void {
  const parts = candidatePath.split(/[\\/]/);
  if (!parts.includes('..')) return;
  let prefix = '';
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (part === '') {
      if (i === 0) prefix = path.sep;
      continue;
    }
    if (part === '..') {
      if (prefix !== '') {
        try {
          if (fs.lstatSync(prefix).isSymbolicLink()) {
            throw new Error(
              `WfSandbox: 심볼릭 링크 뒤의 .. 경로는 허용하지 않는다: ${candidatePath} (link=${prefix})`,
            );
          }
        } catch (err) {
          const code = (err as NodeJS.ErrnoException | null)?.code;
          if (code !== 'ENOENT') {
            throw err instanceof Error && err.message.startsWith('WfSandbox:')
              ? err
              : new Error(
                  `WfSandbox: 경로의 실경로를 안전하게 확인할 수 없다: ${candidatePath} (at=${prefix}, code=${String(code ?? err)})`,
                );
          }
        }
      }
      prefix = path.resolve(prefix || '.', '..');
      continue;
    }
    prefix = prefix === '' ? part : path.join(prefix, part);
  }
}

/**
 * 후보 경로가 지정 샌드박스 내부에 속하는지 논리 경로와 실경로(가장 가까운 실존 조상/자신)로 검증하고,
 * 링크와 `..`가 제거된 검증 완료 경로를 돌려준다.
 * `..`·링크 이탈뿐 아니라 `ENOENT`가 아닌 실경로 조회 오류(권한·끊어진 링크·루프 등)도 모두 예외로 거부한다.
 *
 * 재검증할 때는 이 함수가 반환한 실경로가 아니라 원본 논리 경로를 다시 넘겨야 한다.
 * macOS `/var` 링크나 Windows 짧은 경로 환경에서는 샌드박스의 논리 경로와 실경로가 서로 달라
 * 반환값을 다시 넣으면 정상 경로도 거부된다.
 */
export function assertPathWithinSandbox(sandbox: string, candidatePath: string): string {
  rejectSymlinkBeforeDotDot(candidatePath);
  const logicalSandbox = path.resolve(sandbox);
  const logicalTarget = path.resolve(candidatePath);
  if (!isSameOrInside(logicalSandbox, logicalTarget)) {
    throw new Error(
      `WfSandbox: 임시 폴더 밖 경로는 허용하지 않는다: ${candidatePath} (sandbox=${sandbox})`,
    );
  }
  const realSandbox = fs.realpathSync.native(logicalSandbox);
  let cursor = logicalTarget;
  const missingTail: string[] = [];
  while (true) {
    try {
      const realCursor = fs.realpathSync.native(cursor);
      if (!isSameOrInside(realSandbox, realCursor)) {
        throw new Error(
          `WfSandbox: 실경로가 임시 폴더 밖을 가리킨다: ${candidatePath} -> ${realCursor}`,
        );
      }
      return missingTail.length === 0 ? realCursor : path.join(realCursor, ...missingTail);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code !== 'ENOENT') {
        throw new Error(
          `WfSandbox: 경로의 실경로를 안전하게 확인할 수 없다: ${candidatePath} (at=${cursor}, code=${String(code ?? err)})`,
        );
      }
      // `realpath`가 ENOENT여도 `lstat`이 성공하면 끊어진 심볼릭 링크/junction이다.
      // 부모로 올라가 미생성 경로로 취급하지 않고 즉시 거부한다.
      try {
        fs.lstatSync(cursor);
        throw new Error(
          `WfSandbox: 경로의 실경로를 안전하게 확인할 수 없다: ${candidatePath} (dangling link at=${cursor})`,
        );
      } catch (lstatErr) {
        const lstatCode = (lstatErr as NodeJS.ErrnoException | null)?.code;
        if (lstatCode !== 'ENOENT') {
          throw lstatErr instanceof Error && lstatErr.message.startsWith('WfSandbox:')
            ? lstatErr
            : new Error(
                `WfSandbox: 경로의 실경로를 안전하게 확인할 수 없다: ${candidatePath} (lstat at=${cursor}, code=${String(lstatCode ?? lstatErr)})`,
              );
        }
      }
      const parent = path.dirname(cursor);
      if (parent === cursor) {
        throw new Error(`WfSandbox: 실존 조상 경로를 찾을 수 없다: ${candidatePath}`);
      }
      missingTail.unshift(path.basename(cursor));
      cursor = parent;
    }
  }
}

/**
 * git을 실행할 때의 환경변수. 장비의 전역 설정(`commit.gpgsign=true`, `core.hooksPath`)이 임시
 * 저장소의 커밋을 서명 비밀번호 입력창에서 멈추게 하거나 다른 저장소의 훅을 실행하지 않게 한다.
 *
 * `GIT_CEILING_DIRECTORIES`에는 임시 폴더의 부모를 줘서 git이 그 바깥의 저장소를 찾아 올라가지 않게
 * 한다. 경로는 `realpathSync.native`로 전체 이름으로 바꾼다 — Windows의 짧은 이름(`CHOI-H~1`)으로 주면
 * 이 설정이 적용되지 않는다.
 *
 * 임시 폴더 밖(이 레포 자체)에서 부르면 환경을 바꾸지 않는다.
 */
function envFor(dir: string): NodeJS.ProcessEnv {
  const root = sandboxRootOf(dir);
  if (root === null) return { ...process.env };
  return {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: path.join(root, 'gitconfig'),
    GIT_AUTHOR_NAME: 'wf-sandbox',
    GIT_AUTHOR_EMAIL: 'wf-sandbox@example.invalid',
    GIT_COMMITTER_NAME: 'wf-sandbox',
    GIT_COMMITTER_EMAIL: 'wf-sandbox@example.invalid',
    GIT_CEILING_DIRECTORIES: fs.realpathSync.native(path.dirname(root)),
  };
}

/**
 * 허용된 하위 명령으로 git을 실행하고 stdout을 돌려준다. 종료 코드가 0이 아니면 예외다.
 *
 * @param dir 저장소 경로. 임시 저장소가 아니어도 된다(`cat-file`로 이 레포의 커밋을 확인하는 데도 쓴다)
 * @param args git에 넘길 인자. 첫 인자가 허용 목록 밖이면 실행하지 않고 예외를 던진다
 */
export function git(dir: string, ...args: string[]): string {
  const sub = args[0];
  if (sub === undefined || !ALLOWED_GIT.has(sub)) {
    throw new Error(
      `WfSandbox.git: 허용하지 않는 인자다: git ${args.join(' ')}\n` +
        `  허용하는 하위 명령: ${[...ALLOWED_GIT].join(' ')}`,
    );
  }
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: envFor(dir) });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

/**
 * 가짜 `pnpm`을 `bin/`에 만든다. `pnpm.cmd`와 `pnpm`은 한 줄짜리고 인자 해석은 `fake-pnpm.mjs`가 한다.
 * `pnpm`에 실행 권한을 주지 않으면 `spawnSync`가 `EACCES`로 끝나서 맥북에서 E2E 테스트가 모두 실패한다.
 */
function installFakePnpm(bin: string): void {
  fs.mkdirSync(bin, { recursive: true });
  fs.copyFileSync(FAKE_PNPM_SRC, path.join(bin, 'fake-pnpm.mjs'));
  fs.writeFileSync(path.join(bin, 'pnpm.cmd'), '@node "%~dp0fake-pnpm.mjs" %*\r\n');
  const sh = path.join(bin, 'pnpm');
  fs.writeFileSync(sh, '#!/bin/sh\nexec node "$(dirname "$0")/fake-pnpm.mjs" "$@"\n');
  fs.chmodSync(sh, 0o755);
}

/** 임시 저장소 커밋의 작성자. 테스트가 뒤에 하는 커밋은 `envFor`의 같은 값을 쓴다. */
const AUTHOR = 'wf-sandbox <wf-sandbox@example.invalid>';

/** 상태 파일의 저장소 기준 경로. */
const STATE_FILE = '.claude/workflow-state.json';

/** fast-import 스트림의 `data` 블록. 길이는 글자 수가 아니라 바이트 수다(절차 문서 제목에 한글이 든다). */
function dataBlock(body: string): string {
  return `data ${Buffer.byteLength(body)}\n${body}\n`;
}

/**
 * 커밋 하나를 fast-import 명령으로 적는다. `files`는 그 커밋에서 바뀌는 파일만 든다 — `from`이 가리키는
 * 커밋의 트리를 이어받으므로 나머지 파일은 그대로다.
 */
function commitBlock(
  ref: string,
  mark: number,
  message: string,
  from: number | null,
  files: Record<string, string>,
): string {
  const who = `${AUTHOR} ${Math.floor(Date.now() / 1000)} +0000`;
  let out = `commit ${ref}\nmark :${mark}\nauthor ${who}\ncommitter ${who}\n${dataBlock(message)}`;
  if (from !== null) out += `from :${from}\n`;
  for (const [rel, body] of Object.entries(files)) {
    out += `M 100644 inline ${rel}\n${dataBlock(body)}`;
  }
  return `${out}\n`;
}

/**
 * 커밋과 브랜치를 `git fast-import` 한 번으로 만든다. 커밋마다 `add`·`commit`을 띄우면 저장소 하나에
 * git을 열두 번 띄워 약 0.3초가 걸리고, 이렇게 하면 세 번(`init` · `fast-import` · `reset`)에 약 0.15초다.
 * 스트림은 이 파일이 옵션으로 조립하므로 테스트가 명령을 넣을 자리가 없다 — 그래서 `git()`의 허용
 * 목록에는 넣지 않는다.
 */
function fastImport(repo: string, stream: string): void {
  const r = spawnSync('git', ['fast-import', '--quiet'], {
    cwd: repo,
    encoding: 'utf8',
    env: envFor(repo),
    input: stream,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`git fast-import: ${r.stderr}`);
}

/**
 * 임시 폴더 아래에 `repo/`(저장소)와 `bin/`(가짜 `pnpm`)을 나란히 만들고 `repo/`의 경로를 돌려준다.
 *
 * 가짜 `pnpm`을 저장소 안에 두지 않는 이유는 `*.cmd` 파일이 `/cso` 적용 경로에 해당해서, 모든 임시
 * 저장소에서 `/cso`를 해야 하는 것으로 판정되기 때문이다.
 *
 * `git: true`일 때 커밋은 세 개다. `c1`은 빈 README 하나, `c2`(기준 커밋)는 절차 문서·계획 문서·QA 문서·판정
 * 테스트 파일 자리·상태 파일, `c3`은 상태 파일을 지정한 phase에 맞게 고친 것이다. `main`과 `origin/main`은
 * `c2`, `feat/stale`은 `c1`, `feat/<feature>`는 `c3`이고 `HEAD`는 `feat/<feature>`에 둔다. 변경 집합
 * 테스트의 기준 커밋이 `c2`라서, `git: true` 외 다른 변경 옵션 없이 만든 저장소의 변경 집합은 비어 있다
 * (상태 파일은 변경 집합에서 빠진다). 세 커밋은 파일 목록을 메모리에서 조립해 `fastImport`로 한 번에 만든다.
 *
 * 기본값(`git: false`)은 git 저장소 없이 같은 파일만 폴더에 둔다. 변경 집합·`HEAD`·`cso_commit`처럼
 * 실제 git 저장소가 필요한 테스트만 `git: true`를 명시한다 — 전부 git 저장소로 만들면 Windows에서
 * 전체 테스트 시간이 크게 는다. `git: true` 없이 git 전용 옵션(`checkout`·`gameChange: true`·
 * `csoApplicable: true`)을 넘기면 임시 폴더를 만들기 전에 예외를 던진다.
 */
export function makeRepo(opts: RepoOptions = {}): string {
  const feature = opts.feature ?? 'demo';
  if (!/^[A-Za-z0-9._-]+$/.test(feature)) {
    // 브랜치 이름과 fast-import 스트림의 경로에 그대로 들어간다.
    throw new Error(`WfSandbox.makeRepo: feature에 쓸 수 없는 글자가 있다: ${feature}`);
  }
  const useGit = opts.git === true;
  if (!useGit) {
    const gitOnly: string[] = [];
    if (opts.checkout !== undefined) gitOnly.push('checkout');
    if (opts.gameChange === true) gitOnly.push('gameChange');
    if (opts.csoApplicable === true) gitOnly.push('csoApplicable');
    if (gitOnly.length > 0) {
      throw new Error(`WfSandbox.makeRepo: ${gitOnly.join(', ')} 옵션은 git: true가 필요하다`);
    }
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-sandbox-'));
  sandboxes.push(tmp);
  const repo = path.join(tmp, 'repo');
  fs.mkdirSync(repo);
  installFakePnpm(path.join(tmp, 'bin'));
  // 저장소 설정이 아니라 `envFor`가 가리키는 전역 설정 파일에 적는다. `git config`를 띄우지 않아도 되고,
  // 테스트가 뒤에 하는 커밋에도 같은 설정이 적용된다.
  fs.writeFileSync(
    path.join(tmp, 'gitconfig'),
    '[core]\n\tautocrlf = false\n[commit]\n\tgpgsign = false\n',
  );

  const clean = opts.allChecksClean === true;
  const state: SandboxState = {
    feature,
    phase: opts.phase ?? 'verification',
    test_skipped: opts.testSkipped === true,
    test_skip_reason: opts.testSkipped === true ? '순수 로직 없음' : null,
    ts_check_scope: clean ? 'full' : null,
    verification: {
      cso_done: clean,
      ts_check_clean: clean,
      lint_clean: clean,
      code_review_clean: false,
    },
    docs_delivered: opts.docsDelivered ?? [],
    canon_updated: opts.canonUpdated ?? [],
    canon_skip_reason: opts.canonSkipReason ?? null,
    ...opts.state,
  };
  const stateJson = (s: SandboxState): string => `${JSON.stringify(s, null, 2)}\n`;

  // c2 — 기준 커밋의 파일
  const c2: Record<string, string> = {};
  if (opts.omitDir !== true) {
    if (opts.omitIndex !== true) c2['docs/development/workflow/README.md'] = '# 인덱스\n';
    for (const phase of DELIVERED_PHASES) {
      if (phase === opts.omitDoc) continue;
      c2[`docs/development/workflow/${phase}.md`] = stubDoc(phase);
    }
  }
  if (opts.planDoc !== false) {
    c2[`docs/development/sessions/2026-01-01-${feature}-plan.md`] = '# 계획\n';
  }
  if (opts.qaDoc !== false) {
    c2[`docs/qa/${feature}-test.md`] =
      opts.qaProvisional === true
        ? '# QA\n\n## 프리팹 (잠정 이름)\n\n## 4. 자동 검증\n- [x] 기본 테스트\n**통과 근거:** 피처 1/1, 전체 1/1\n'
        : '# QA\n\n## 프리팹 (확정)\n\n## 4. 자동 검증\n- [x] 기본 테스트\n**통과 근거:** 피처 1/1, 전체 1/1\n';
  }
  c2[STATE_FILE] = stateJson({ ...state, phase: 'planning' });

  // c3 — 요청한 상태에서 c2와 달라지는 파일
  const c3: Record<string, string> = { [STATE_FILE]: stateJson(state) };
  if (opts.gameChange === true) c3['game/assets/scripts/x.ts'] = 'export const x = 1;\n';
  if (opts.csoApplicable === true) c3['.claude/wf-sandbox.mjs'] = 'export {};\n';
  if (opts.stubClaudeScripts === true) {
    c2['.claude/workflow.mjs'] = '// stub\n';
    c2['.claude/lib/gbrain-sync.mjs'] = '// stub\n';
  }

  if (useGit) {
    // HEAD가 설 브랜치를 init에서 정하면 뒤에 switch를 띄우지 않아도 된다. fast-import가 끝나도 index와
    // 작업 트리는 비어 있으므로 reset --hard로 HEAD의 트리를 꺼낸다.
    const head = opts.checkout === 'main' ? 'main' : `feat/${feature}`;
    git(repo, 'init', '--quiet', `--initial-branch=${head}`);
    fastImport(
      repo,
      commitBlock('refs/heads/main', 1, 'c1', null, { 'README.md': '' }) +
        commitBlock('refs/heads/main', 2, 'c2', 1, c2) +
        'reset refs/heads/feat/stale\nfrom :1\n\nreset refs/remotes/origin/main\nfrom :2\n\n' +
        commitBlock(`refs/heads/feat/${feature}`, 3, 'c3', 2, c3),
    );
    git(repo, 'reset', '--hard', '--quiet');
  } else {
    if (opts.omitDir !== true) {
      fs.mkdirSync(path.join(repo, 'docs', 'development', 'workflow'), { recursive: true });
    }
    for (const [rel, body] of Object.entries({ ...c2, ...c3 })) {
      const full = path.join(repo, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, body);
    }
  }

  if (opts.unreadableDoc !== undefined) {
    // 이름은 readdir에 남되 readFileSync가 EISDIR로 던지게 만든다. 권한 조작보다 이식성이 좋다.
    const target = path.join(repo, 'docs/development/workflow', `${opts.unreadableDoc}.md`);
    fs.rmSync(target, { force: true });
    fs.mkdirSync(target);
  }

  return repo;
}

/**
 * `PATH` 맨 앞에 가짜 `pnpm` 폴더를 붙인 환경변수 한 쌍.
 *
 * `process.env`에서 대소문자를 구분하지 않고 `PATH` 키를 찾아(Windows에서는 `Path`) 그 키의 값을
 * 고친다. 키를 새로 만들면 이름이 같은 키가 둘이 되는데, 자식 프로세스가 어느 쪽을 읽을지는
 * 보장되지 않는다.
 */
function pathWithFakePnpm(repo: string): Record<string, string> {
  const bin = path.join(path.dirname(repo), 'bin');
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  return { [key]: `${bin}${path.delimiter}${process.env[key] ?? ''}` };
}

/**
 * `runWf`의 `extraEnv`가 받는 키. 도구와 가짜 `pnpm`이 읽는 `WF_` 변수만 받는다 — `NODE_OPTIONS` 같은
 * 키를 받으면 테스트 파일이 자식 node에 아무 코드나 실을 수 있어, `git()`의 허용 목록과 같은 구멍이 된다.
 */
const ALLOWED_ENV = /^WF_[A-Z_]+$/;

/**
 * 임시 저장소를 `CLAUDE_PROJECT_DIR`로 삼아 실제 `workflow.mjs` 프로세스를 띄운다.
 *
 * @param repo `makeRepo`가 돌려준 경로
 * @param args `workflow.mjs`에 넘길 인자
 * @param extraEnv 더 넣을 환경변수. `WF_`로 시작하는 키만 받는다(예: `WF_SHIM_FAIL`)
 */
export function runWf(
  repo: string,
  args: string[],
  extraEnv: Record<string, string> = {},
): RunResult {
  for (const key of Object.keys(extraEnv)) {
    if (!ALLOWED_ENV.test(key)) {
      throw new Error(
        `WfSandbox.runWf: 허용하지 않는 환경변수다: ${key} (WF_로 시작하는 키만 받는다)`,
      );
    }
  }
  const r = spawnSync(process.execPath, [WORKFLOW_MJS, ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...envFor(repo), ...pathWithFakePnpm(repo), CLAUDE_PROJECT_DIR: repo, ...extraEnv },
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * `CLAUDE_PROJECT_DIR`을 비운 채 저장소 하위 디렉터리에서 실제 `workflow.mjs` 프로세스를 띄운다.
 * 하위 경로 실행 시 저장소 최상위 기준으로 동작하는지 검증하는 회귀 테스트 전용이다.
 */
export function runWfFromSubdir(repo: string, subdir: string, args: string[]): RunResult {
  const cwd = path.join(repo, subdir);
  fs.mkdirSync(cwd, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...envFor(repo), ...pathWithFakePnpm(repo) };
  delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync(process.execPath, [WORKFLOW_MJS, ...args], {
    cwd,
    encoding: 'utf8',
    env,
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * 가짜 `pnpm`을 직접 실행한다. 도우미의 규칙(결과 파일 유무, `WF_SHIM_FAIL`)을 테스트할 때 쓴다.
 *
 * @param repo `makeRepo`가 돌려준 경로
 * @param args `pnpm`에 넘길 인자(예: `['exec', 'vitest', 'run']`)
 * @param extraEnv 더 넣을 환경변수
 */
export function runFakePnpm(
  repo: string,
  args: string[],
  extraEnv: Record<string, string> = {},
): RunResult {
  const script = path.join(path.dirname(repo), 'bin', 'fake-pnpm.mjs');
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, ...extraEnv },
  });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * 임시 저장소를 `CLAUDE_PROJECT_DIR`로 삼아 실제 편집 잠금 훅(`.claude/hooks/gate-scripts.mjs`)을 띄우고,
 * Claude Code가 Edit 도구를 부를 때와 같은 모양의 입력을 넣는다. 받는 것을 편집할 파일 경로 하나로
 * 좁혀서, 테스트 파일이 훅에 다른 입력을 실을 수 없게 한다.
 *
 * 훅은 막을 때만 결정을 출력한다. 그래서 막혔으면 그 이유 문장을, 통과했으면 `null`을 돌려준다.
 *
 * @param repo `makeRepo`가 돌려준 경로. 훅은 이 폴더의 상태 파일에서 phase를 읽는다
 * @param filePath 편집하려는 파일. 저장소 기준 상대 경로나 절대 경로
 */
export function runGateHook(repo: string, filePath: string): string | null {
  const out = gateHookOutput(repo, [GATE_HOOK], 'Edit', filePath).trim();
  if (out === '') return null;
  const output = JSON.parse(out).hookSpecificOutput as {
    permissionDecision?: string;
    permissionDecisionReason?: string;
  };
  if (output?.permissionDecision !== 'deny') {
    throw new Error(`WfSandbox.runGateHook: permissionDecision이 deny가 아니다: ${out}`);
  }
  if (
    typeof output.permissionDecisionReason !== 'string' ||
    output.permissionDecisionReason === ''
  ) {
    throw new Error(`WfSandbox.runGateHook: deny 응답에 사유가 없다: ${out}`);
  }
  return output.permissionDecisionReason;
}

type EditTool = 'Write' | 'Edit' | 'MultiEdit';

/** 종료 코드가 0이면 Claude가 읽는 표준 출력을 그대로 반환한다. */
function gateHookOutput(repo: string, args: string[], tool: EditTool, filePath: string): string {
  const r = spawnSync(process.execPath, args, {
    cwd: repo,
    encoding: 'utf8',
    input: JSON.stringify({ tool_name: tool, tool_input: { file_path: filePath } }),
    env: { ...envFor(repo), CLAUDE_PROJECT_DIR: repo },
  });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(`WfSandbox.runGateHook: 훅이 종료 코드 ${r.status}로 끝났다: ${r.stderr}`);
  }
  return r.stdout;
}

/** 링크로 훅을 실행하거나, 같은 링크가 argv[1]에 있는 Node 프로세스에서 모듈로 가져온다. */
export function runLinkedGateHook(
  repo: string,
  mode: 'direct' | 'import',
  tool: EditTool,
  filePath: string,
): string {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) throw new Error('임시 저장소에서만 링크를 시험할 수 있습니다.');
  const hooks = fs.mkdtempSync(path.join(sandbox, 'hooks-'));
  const alias = `${hooks}-link`;
  fs.copyFileSync(GATE_HOOK, path.join(hooks, path.basename(GATE_HOOK)));
  fs.symlinkSync(hooks, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const entry = path.join(alias, path.basename(GATE_HOOK));
  if (mode === 'direct') return gateHookOutput(repo, [entry], tool, filePath);

  const importHook = `
    import { readFileSync } from 'node:fs';
    import { pathToFileURL } from 'node:url';
    const hook = await import(pathToFileURL(process.argv[1]));
    const input = JSON.parse(readFileSync(0, 'utf8'));
    process.stdout.write(typeof hook.editDenialReason + ' ' + input.tool_name);
  `;
  return gateHookOutput(repo, ['--input-type=module', '--eval', importHook, entry], tool, filePath);
}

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
 * 임시 폴더 안에 `repo`를 가리키는 디렉터리 링크(Windows junction / POSIX symlink)를 만든다.
 * 심볼릭 링크 경로 정규화 회귀 테스트용이며 `cleanupSandboxes`가 함께 정리한다.
 */
export function createRepoLinkAlias(repo: string): string {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error('WfSandbox.createRepoLinkAlias: 임시 저장소에서만 링크를 만들 수 있다.');
  }
  const alias = path.join(
    sandbox,
    `repo-link-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  );
  fs.symlinkSync(repo, alias, process.platform === 'win32' ? 'junction' : 'dir');
  return alias;
}

/**
 * Antigravity 편집 잠금 훅(`.agents/hooks/gate-scripts-agy.mjs`) 실행에 필요한 `cwd`·`env`·`input`을 준비한다.
 * 이미 존재하는 `cwd`도 `assertPathWithinSandbox`를 통과시켜 샌드박스 이탈과 링크 우회를 차단한다.
 */
function prepareAgyGateInvocation(
  repo: string,
  opts: AgyGateHookOptions,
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
  /** 가짜 홈에 필수 gstack 스킬(`gstack-cso`, `gstack-browse`)을 배치할지. 기본 `true` */
  gstackPresent?: boolean;
  /** 가짜 홈에서 gstack 스킬을 배치할 Antigravity 제품 폴더. 기본 `'antigravity-cli'` */
  productDir?: 'antigravity-cli' | 'antigravity' | 'antigravity-ide';
  /** `SessionStart` 페이로드의 `transcriptPath`에 제품 경로를 넣어 표면 감지를 시험할지 */
  includeTranscriptPath?: boolean;
  /**
   * `~/.gbrain/brain.pglite/.gbrain-lock/lock`에 기록할 PID 상태.
   * `'self'`는 현재 살아 있는 프로세스(`process.pid`)로 점유 중인 프로세스를 흉내 낸다.
   */
  gbrainLockPid?: number | 'self' | null;
  /**
   * 잠금 JSON의 `acquired_at`(epoch ms). 기본값은 60초 전(`Date.now() - 60_000`)으로
   * 이전 세션 점유 상태를 시뮬레이션한다. `Date.now()`를 주면 방금 기동된 현재 세션 락을 흉내 낸다.
   */
  gbrainLockAcquiredAtMs?: number;
  /** 잠금 JSON 본문을 직접 덮어쓸 필드 (비신뢰 `command`/`subcommand`/`acquired_at` 정화 시험용). */
  gbrainLockRaw?: Record<string, unknown>;
}

const ALLOWED_AGY_PRODUCT_DIRS: ReadonlySet<string> = new Set([
  'antigravity-cli',
  'antigravity',
  'antigravity-ide',
]);

/**
 * Antigravity 세션 시작 점검 훅(`.agents/hooks/session-check-agy.mjs`) 실행용 가짜 홈·환경·입력을 준비한다.
 */
function prepareAgySessionCheckInvocation(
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
    for (const skill of ['gstack-cso', 'gstack-browse']) {
      const skillDir = path.join(fakeHome, '.gemini', productDir, 'skills', skill);
      const safeSkillDir = assertPathWithinSandbox(fakeHome, skillDir);
      fs.mkdirSync(safeSkillDir, { recursive: true });
      fs.writeFileSync(path.join(safeSkillDir, 'SKILL.md'), `# ${skill}\n`);
    }
  }

  if (opts.gbrainLockPid !== undefined && opts.gbrainLockPid !== null) {
    const pid = opts.gbrainLockPid === 'self' ? process.pid : opts.gbrainLockPid;
    const acquiredAt = opts.gbrainLockAcquiredAtMs ?? Date.now() - 60_000;
    const lockDir = path.join(fakeHome, '.gbrain', 'brain.pglite', '.gbrain-lock');
    fs.mkdirSync(lockDir, { recursive: true });
    fs.writeFileSync(
      path.join(lockDir, 'lock'),
      JSON.stringify({
        pid,
        acquired_at: acquiredAt,
        refreshed_at: Date.now(),
        command: 'gbrain/src/cli.ts serve',
        subcommand: 'serve',
        ...opts.gbrainLockRaw,
      }),
    );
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
 * 실제 장비의 `~/.gemini`와 `~/.gbrain` 상태에 영향을 받지 않도록 임시 폴더 아래에 가짜 홈을 만들어
 * `HOME`과 `USERPROFILE`로 주입한다. `gbrain` 락은 실물과 동일한 `.gbrain-lock/lock` 디렉터리 + JSON
 * 구조로 생성한다.
 *
 * @param repo `makeRepo`가 돌려준 임시 저장소 경로
 * @param opts `gstack` 존재 여부와 `gbrain` 잠금 파일 주입 옵션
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

/** `runLinkedAgyHook`이 허용하는 Antigravity 훅 이름. */
export type LinkedAgyHookName = 'gate-scripts-agy' | 'session-check-agy' | 'thinking-gate-agy';
/** `runLinkedAgyHook` 실행 모드. */
export type LinkedAgyHookMode = 'direct' | 'import-eval' | 'import-print';
/** 직접 실행 시 앞에 붙일 Node print 옵션 조합 (표현식 없는 직접 실행 회귀 검증용). */
export type LinkedAgyDirectPrefix = 'short-print-dashdash' | 'long-print-dashdash';

const LINKED_AGY_HOOK_PATHS = new Map<LinkedAgyHookName, readonly [string, string, string]>([
  ['gate-scripts-agy', ['.agents', 'hooks', 'gate-scripts-agy.mjs']],
  ['session-check-agy', ['.agents', 'hooks', 'session-check-agy.mjs']],
  ['thinking-gate-agy', ['.agents', 'hooks', 'thinking-gate-agy.mjs']],
]);

const ALLOWED_LINKED_AGY_MODES: ReadonlySet<string> = new Set<LinkedAgyHookMode>([
  'direct',
  'import-eval',
  'import-print',
]);

const DIRECT_PREFIX_ARGS = new Map<LinkedAgyDirectPrefix, readonly string[]>([
  ['short-print-dashdash', ['-p', '--']],
  ['long-print-dashdash', ['--print', '--']],
]);

/** `runLinkedAgyHook` 호출 옵션. */
export interface LinkedAgyHookOptions {
  /** `'direct'` 모드에서 엔트리 앞에 붙일 print 옵션 접두사. */
  directPrefix?: LinkedAgyDirectPrefix;
  /** `gate-scripts-agy` `'direct'` 모드 옵션. */
  gate?: AgyGateHookOptions;
  /** `session-check-agy` `'direct'` 모드 옵션. */
  session?: AgySessionCheckOptions;
  /** `thinking-gate-agy` `'direct'` 모드 옵션. */
  thinking?: AgyThinkingGateOptions;
  /** `'import-eval'`·`'import-print'` 모드에서 표준 입력 미소비 여부를 확인하기 위한 원문 문자열. */
  stdinInput?: string;
}

/**
 * 임시 샌드박스 안에 저장소 루트(`ROOT`)를 가리키는 디렉터리 링크를 만들어 Antigravity 훅의
 * 링크 직접 실행(`direct`), 표현식 없는 print 직접 실행(`directPrefix`), 모듈 import(`-e`·`-p`)를 실행한다.
 *
 * import 모드에서는 격리된 빈 가짜 홈(`HOME`·`USERPROFILE`)과 임시 디렉터리(`TMP`·`TEMP`·`TMPDIR`)를
 * 주입하고 `sentinelStdin`을 모듈 import 직후 다시 읽어 `{ exports, stdin }` JSON을 출력함으로써
 * 표준 입력 미소비와 가드 동작을 동시에 검증한다.
 */
export function runLinkedAgyHook(
  repo: string,
  hookName: LinkedAgyHookName,
  mode: LinkedAgyHookMode,
  opts: LinkedAgyHookOptions = {},
): RunResult {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error('WfSandbox.runLinkedAgyHook: 임시 저장소에서만 실행할 수 있다.');
  }
  const safeRepo = assertPathWithinSandbox(sandbox, repo);

  const hookSegments = LINKED_AGY_HOOK_PATHS.get(hookName);
  if (!hookSegments) {
    throw new Error(`WfSandbox.runLinkedAgyHook: 허용되지 않은 훅 이름이다: ${String(hookName)}`);
  }
  if (!ALLOWED_LINKED_AGY_MODES.has(mode)) {
    throw new Error(`WfSandbox.runLinkedAgyHook: 허용되지 않은 실행 모드다: ${String(mode)}`);
  }
  const directPrefixArgs =
    opts.directPrefix !== undefined ? DIRECT_PREFIX_ARGS.get(opts.directPrefix) : undefined;
  if (opts.directPrefix !== undefined && !directPrefixArgs) {
    throw new Error(
      `WfSandbox.runLinkedAgyHook: 허용되지 않은 directPrefix다: ${String(opts.directPrefix)}`,
    );
  }

  const aliasParent = fs.mkdtempSync(path.join(sandbox, 'agy-link-'));
  const alias = path.join(aliasParent, 'root');
  fs.symlinkSync(ROOT, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const entry = path.join(alias, ...hookSegments);

  if (mode === 'direct') {
    const prefixArgs = directPrefixArgs !== undefined ? [...directPrefixArgs] : [];
    const inv =
      hookName === 'gate-scripts-agy'
        ? { ...prepareAgyGateInvocation(repo, opts.gate ?? {}), eventArgs: [] as string[] }
        : hookName === 'session-check-agy'
          ? {
              ...prepareAgySessionCheckInvocation(repo, opts.session ?? {}),
              eventArgs: [] as string[],
            }
          : prepareAgyThinkingGateInvocation(repo, opts.thinking ?? {});
    const r = spawnSync(process.execPath, [...prefixArgs, entry, ...inv.eventArgs], {
      cwd: inv.cwd,
      encoding: 'utf8',
      input: inv.input,
      env: inv.env,
      timeout: 15_000,
    });
    if (r.error) throw r.error;
    return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  }

  const fakeHome = fs.mkdtempSync(path.join(sandbox, 'import-home-'));
  const fakeTmp = fs.mkdtempSync(path.join(sandbox, 'import-tmp-'));
  const env: NodeJS.ProcessEnv = {
    ...envWithIsolatedTmp(envFor(repo), fakeTmp),
    HOME: fakeHome,
    USERPROFILE: fakeHome,
  };
  const stdinInput =
    opts.stdinInput ?? JSON.stringify({ sentinel: 'import-stdin-intact', hook: hookName });

  let args: string[];
  if (mode === 'import-eval') {
    const snippet = [
      "import { readFileSync } from 'node:fs';",
      "import { pathToFileURL } from 'node:url';",
      'const hook = await import(pathToFileURL(process.argv[1]).href);',
      "const stdin = readFileSync(0, 'utf8');",
      'const exportsMap = Object.fromEntries(Object.entries(hook).map(([k, v]) => [k, typeof v]));',
      'process.stdout.write(JSON.stringify({ exports: exportsMap, stdin }));',
    ].join('\n');
    args = ['--input-type=module', '-e', snippet, entry];
  } else {
    const expr =
      "(import(require('node:url').pathToFileURL(process.argv[1]).href).then((hook) => { const stdin = require('node:fs').readFileSync(0, 'utf8'); const exportsMap = Object.fromEntries(Object.entries(hook).map(([k, v]) => [k, typeof v])); process.stdout.write(JSON.stringify({ exports: exportsMap, stdin }) + '\\n'); }), 'AGY_PRINT_IMPORT_OK')";
    args = ['-p', expr, entry];
  }

  const r = spawnSync(process.execPath, args, {
    cwd: safeRepo,
    encoding: 'utf8',
    input: stdinInput,
    env,
    timeout: 15_000,
  });
  if (r.error) throw r.error;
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

/**
 * 환경변수 객체에서 대소문자 무관하게 `TMP`·`TEMP`·`TMPDIR` 기존 키를 걷어내고 격리 경로로 통일한다.
 * Windows에서 `Temp`·`Tmp`처럼 혼합 대소문자 키가 남아 `os.tmpdir()` 격리가 흔들리는 문제를 막는다.
 */
function envWithIsolatedTmp(baseEnv: NodeJS.ProcessEnv, tmpDir: string): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(baseEnv)) {
    const upper = k.toUpperCase();
    if (upper === 'TMP' || upper === 'TEMP' || upper === 'TMPDIR') continue;
    out[k] = v;
  }
  out.TMP = tmpDir;
  out.TEMP = tmpDir;
  out.TMPDIR = tmpDir;
  return out;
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
  const safeTranscriptPath =
    opts.transcriptPath !== undefined
      ? assertPathWithinSandbox(sandbox, opts.transcriptPath)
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

/**
 * 실제 호스트 셸(Windows PowerShell 5.1 / POSIX `sh`)에서 고정 `echo-argv.cjs`에
 * 지정 인자 문자열(`argsText`)만 넘겨 최종 `process.argv.slice(2)` 배열을 반환한다.
 * 임의 셸 명령 실행을 열지 않기 위해 고정 스크립트 실행과 셸 메타문자 금지로 API를 좁혀 둔다.
 * (`WorkflowDiet` W1 규정에 따라 프로세스 기동은 `helpers/` 안에만 둔다.)
 */
export function probeDirectCommandArgvInPlatformShell(repo: string, argsText: string): string[] {
  const sandbox = sandboxRootOf(repo);
  if (!sandbox) {
    throw new Error(
      `probeDirectCommandArgvInPlatformShell은 makeRepo 임시 저장소에만 쓸 수 있다: ${repo}`,
    );
  }
  if (/[;&|<>()$`\\\r\n]/.test(argsText)) {
    throw new Error(`허용되지 않은 셸 메타문자가 포함된 테스트 인자: ${argsText}`);
  }
  const echoScript = path.join(repo, 'echo-argv.cjs');
  fs.writeFileSync(
    echoScript,
    'process.stdout.write(JSON.stringify(process.argv.slice(2)));',
    'utf8',
  );
  const cmd = `node echo-argv.cjs ${argsText}`;
  if (process.platform === 'win32') {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], {
      cwd: repo,
      encoding: 'utf8',
    });
    if (r.status !== 0) {
      throw new Error(`platform shell probe failed (status=${r.status}): ${r.stderr ?? ''}`);
    }
    return JSON.parse(r.stdout ?? '[]') as string[];
  }

  const shResult = spawnSync('sh', ['-c', cmd], { cwd: repo, encoding: 'utf8' });
  if (shResult.status !== 0) {
    throw new Error(`sh probe failed (status=${shResult.status}): ${shResult.stderr ?? ''}`);
  }
  const shArgv = JSON.parse(shResult.stdout ?? '[]') as string[];

  if (process.platform === 'darwin') {
    // macOS `run_command`는 `zsh`로 실행되므로 `~/.zshenv`를 배제한 `zsh -f -c` 결과도 함께 대조한다.
    const zshResult = spawnSync('zsh', ['-f', '-c', cmd], { cwd: repo, encoding: 'utf8' });
    if (zshResult.status !== 0) {
      throw new Error(`zsh probe failed (status=${zshResult.status}): ${zshResult.stderr ?? ''}`);
    }
    const zshArgv = JSON.parse(zshResult.stdout ?? '[]') as string[];
    if (JSON.stringify(zshArgv) !== JSON.stringify(shArgv)) {
      throw new Error(
        `macOS zsh/sh argv mismatch: zsh=${JSON.stringify(zshArgv)} vs sh=${JSON.stringify(shArgv)}`,
      );
    }
    return zshArgv;
  }

  return shArgv;
}

/**
 * 이 세션이 만든 임시 폴더를 전부 지운다. `afterEach`에 건다. 절 안에서 저장소를 돌려쓰는 파일은
 * `afterAll`에 건다(`WorkflowDiet.test.ts`).
 *
 * Windows에서는 Defender가 새 파일을 읽는 중이거나 git이 파일을 아직 놓지 않았을 때 `EBUSY`/`EPERM`이
 * 나므로 다시 시도한다.
 */
export function cleanupSandboxes(): void {
  for (const dir of sandboxes.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
