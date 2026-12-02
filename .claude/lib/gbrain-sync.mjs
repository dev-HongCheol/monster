#!/usr/bin/env node
// @ts-check
/**
 * gbrain 문서·코드 색인 일괄 동기화 스크립트 (Windows·macOS 공용).
 *
 * `gbrain serve`가 PGLite 로컬 DB를 잠그고 있어도 잠금 PID를 교차 검증한 뒤 안전하게 종료하고,
 * 문서(`--full`) → 코드(`--strategy code --full`) → `sources status` 3단계를 한 번의 호출로
 * 완료한다. 성공 시 진행률·경고 로그를 걸러내고 핵심 4~5줄만 요약 출력해 모델 컨텍스트 토큰을
 * 아끼며, 실패 시에는 마지막 30줄을 stderr로 돌려 안전하게 실패(fail-closed)한다.
 *
 * 기본 실행기 경로(`~/gbrain/src/cli.ts`)는 이 파일에 고정하며, 환경변수로 실행기를 바꿔 끼우는
 * 경로는 두지 않는다(verify.mjs와 동일한 원칙). 테스트는 `deps` 함수 인자로만 대역을 주입한다.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * `spawnSync` 호환 실행기 시그니처.
 * @typedef {(cmd: string, args: string[], opts: {
 *   shell: boolean;
 *   encoding: 'utf8';
 *   maxBuffer: number;
 *   timeout: number;
 *   cwd?: string;
 * }) => { status: number | null; stdout?: string | null; stderr?: string | null; error?: Error }} SpawnFn
 */

/**
 * 프로세스 시그널 전송 함수 시그니처 (`process.kill` 호환).
 * @typedef {(pid: number, signal: NodeJS.Signals | 0) => void} KillFn
 */

/** 동기화 출력이 커도 잘리지 않도록 64 MiB 상한을 둔다. */
const MAX_BUFFER = 64 * 1024 * 1024;

/** 단계당 최대 실행 시간(10분). 행이 걸려 영구 대기하는 것을 막는다. */
const STEP_TIMEOUT_MS = 10 * 60 * 1000;

/** 실패 시 stderr에 포함할 원본 출력 최대 줄 수. */
const ERROR_TAIL_LINES = 30;

/** 소스 이름 허용 패턴 — 선두 하이픈(옵션 주입)과 셸 메타문자·경로 순회를 차단한다. */
const SOURCE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** `gbrain serve` MCP 잠금 오류 메시지에서만 PID를 추출한다. */
const SERVE_LOCK_PID_RE = /already open through\s+`?gbrain serve`?\s*\(MCP,\s*PID\s+(\d+)\)/i;

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_SPAWN = /** @type {SpawnFn} */ (/** @type {unknown} */ (spawnSync));

/**
 * CPU를 점유하지 않고 지정 시간(ms)만큼 동기 대기한다.
 * @param {number} ms
 */
function defaultSleep(ms) {
  if (ms <= 0) return;
  const buf = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(buf, 0, 0, ms);
}

/**
 * 현재 저장소 루트에서 git HEAD의 짧은 SHA를 조회한다. 저장소가 아니거나 실패하면 null.
 * @returns {string | null}
 */
function defaultGetHeadSha() {
  const r = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: REPO_ROOT,
    shell: false,
    encoding: 'utf8',
    timeout: 5_000,
  });
  if (r.error || r.status !== 0) return null;
  const sha = String(r.stdout ?? '').trim();
  return sha || null;
}

/**
 * `~/.gbrain/brain.pglite/.gbrain-lock` 내용을 읽는다. 없으면 null.
 * @param {string} homeDir
 * @returns {string | null}
 */
function defaultReadLock(homeDir) {
  const lockPath = path.join(homeDir, '.gbrain', 'brain.pglite', '.gbrain-lock');
  if (!fs.existsSync(lockPath)) return null;
  try {
    const stat = fs.statSync(lockPath);
    const filePath = stat.isDirectory() ? path.join(lockPath, 'lock') : lockPath;
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

/**
 * `shell: false` 환경에서 실행 가능한 `bun` 바이너리 경로를 찾는다.
 * Windows에서 npm으로 설치한 `bun`은 PATH에 `bun.cmd`만 두고 실제 바이너리는
 * `<dir>/node_modules/bun/bin/bun.exe`에 있어, `'bun'`을 `shell: false`로 실행하면 ENOENT가 난다.
 * PATH 디렉터리와 공식 설치 경로(`~/.bun/bin`)를 순서대로 확인해 실존하는 바이너리를 돌려준다.
 *
 * @param {{
 *   homeDir?: string;
 *   envPath?: string;
 *   platform?: NodeJS.Platform;
 *   existsSync?: (p: string) => boolean;
 * }} [opts]
 * @returns {string}
 */
export function resolveBunBin(opts = {}) {
  const homeDir = opts.homeDir ?? os.homedir();
  const platform = opts.platform ?? process.platform;
  const envPath = opts.envPath ?? process.env.PATH ?? '';
  const existsSync = opts.existsSync ?? fs.existsSync;
  const p = platform === 'win32' ? path.win32 : path.posix;
  const sep = platform === 'win32' ? ';' : ':';
  const dirs = envPath
    .split(sep)
    .map((d) => d.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean);

  if (platform === 'win32') {
    for (const dir of dirs) {
      const directExe = p.join(dir, 'bun.exe');
      if (existsSync(directExe)) return directExe;
      const cmdShim = p.join(dir, 'bun.cmd');
      if (existsSync(cmdShim)) {
        const npmExe = p.join(dir, 'node_modules', 'bun', 'bin', 'bun.exe');
        if (existsSync(npmExe)) return npmExe;
      }
    }
    const homeExe = p.join(homeDir, '.bun', 'bin', 'bun.exe');
    if (existsSync(homeExe)) return homeExe;
    return 'bun';
  }

  for (const dir of dirs) {
    const direct = p.join(dir, 'bun');
    if (existsSync(direct)) return direct;
  }
  const homeBin = p.join(homeDir, '.bun', 'bin', 'bun');
  if (existsSync(homeBin)) return homeBin;
  return 'bun';
}

/**
 * gbrain 잠금 오류 출력에서 `gbrain serve` MCP 프로세스의 PID를 추출한다.
 * `gbrain sync` 등 비-serve 잠금이나 1 이하의 잘못된 PID는 null을 반환한다.
 *
 * @param {string} output
 * @returns {number | null}
 */
export function extractLockPid(output) {
  const match = SERVE_LOCK_PID_RE.exec(String(output ?? ''));
  if (!match) return null;
  const pid = Number.parseInt(match[1], 10);
  if (!Number.isSafeInteger(pid) || pid <= 1) return null;
  return pid;
}

/**
 * `--source` 인자가 안전한 식별자인지 검증한다.
 * @param {string} source
 * @returns {boolean}
 */
export function validateSourceName(source) {
  return typeof source === 'string' && SOURCE_NAME_RE.test(source);
}

/**
 * CLI 인자를 파싱한다. 알 수 없는 플래그나 잘못된 소스명은 안전하게 실패(fail-closed)하며 거부한다.
 * @param {string[]} argv
 * @returns {{ ok: true; source: string; dryRun: boolean; help: boolean } | { ok: false; error: string }}
 */
export function parseCliArgs(argv) {
  let source = 'monster';
  let dryRun = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--source') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        return { ok: false, error: '--source 뒤에 소스 이름을 지정해야 합니다.' };
      }
      if (!validateSourceName(next)) {
        return {
          ok: false,
          error: `허용되지 않은 소스 이름입니다: ${next} (영숫자 시작, 영숫자·하이픈·언더스코어 1~64자)`,
        };
      }
      source = next;
      i++;
      continue;
    }
    return { ok: false, error: `알 수 없는 인자입니다: ${arg}` };
  }

  return { ok: true, source, dryRun, help };
}

/**
 * 락 파일 내용이 존재할 때 PID와 subcommand(`serve`)가 일치하는지 교차 검증한다.
 * JSON 포맷(`{ pid, subcommand }`)과 구형 단순 숫자 PID 문자열을 모두 검증하며,
 * `{`로 시작하는 손상된 JSON은 안전을 위해 종료를 거부한다.
 *
 * @param {number} pid
 * @param {string | null} lockRaw
 * @returns {string | null} 불일치 사유, 통과 시 null
 */
function verifyLockMetadata(pid, lockRaw) {
  if (!lockRaw) return null;
  const trimmed = lockRaw.trim();
  if (trimmed === '') return null;
  if (/^\d+$/.test(trimmed)) {
    const filePid = Number.parseInt(trimmed, 10);
    if (filePid !== pid) {
      return `락 파일 PID(${filePid})와 잠금 오류 PID(${pid})가 달라 종료를 중단합니다.`;
    }
    return null;
  }
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed?.pid === 'number' && parsed.pid !== pid) {
      return `락 파일 PID(${parsed.pid})와 잠금 오류 PID(${pid})가 달라 종료를 중단합니다.`;
    }
    if (typeof parsed?.subcommand === 'string' && parsed.subcommand !== 'serve') {
      return `락 파일 작업이 serve가 아닌 '${parsed.subcommand}'이므로 강제 종료하지 않습니다.`;
    }
    return null;
  } catch {
    return '락 파일 JSON이 손상되어 대상 프로세스를 확인할 수 없으므로 종료를 중단합니다.';
  }
}

/**
 * 오류 객체에서 Node.js errno 코드를 안전하게 꺼낸다.
 * @param {unknown} err
 * @returns {string | undefined}
 */
function errorCode(err) {
  return /** @type {NodeJS.ErrnoException | null | undefined} */ (err)?.code;
}

/**
 * 주어진 PID가 아직 살아 있는지 확인한다(`EPERM`은 살아 있음으로 판정).
 * @param {number} pid
 * @param {KillFn} kill
 * @returns {boolean}
 */
function isAlive(pid, kill) {
  try {
    kill(pid, 0);
    return true;
  } catch (err) {
    return errorCode(err) === 'EPERM';
  }
}

/**
 * `gbrain serve` 프로세스를 안전하게 종료하고 실제로 종료될 때까지 대기한다.
 * POSIX에서는 `SIGTERM`으로 우아한 종료(PGLite flush)를 먼저 시도하고 2초 뒤 `SIGKILL`로 폴백한다.
 * Windows에서는 `process.kill(pid, 'SIGTERM')`이 `TerminateProcess`로 즉시 종료하며,
 * 이어지는 생존 폴링으로 OS 핸들이 해제될 때까지 기다린다.
 *
 * @param {number} pid
 * @param {{
 *   homeDir?: string;
 *   kill?: KillFn;
 *   sleep?: (ms: number) => void;
 *   readLock?: (homeDir: string) => string | null;
 *   selfPid?: number;
 *   parentPid?: number;
 * }} [opts]
 * @returns {{ ok: true; signal: 'SIGTERM' | 'SIGKILL' | 'ALREADY_EXITED' } | { ok: false; error: string }}
 */
export function stopGbrainServe(pid, opts = {}) {
  const homeDir = opts.homeDir ?? os.homedir();
  const kill = opts.kill ?? process.kill.bind(process);
  const sleep = opts.sleep ?? defaultSleep;
  const readLock = opts.readLock ?? defaultReadLock;
  const selfPid = opts.selfPid ?? process.pid;
  const parentPid = opts.parentPid ?? process.ppid;

  if (!Number.isSafeInteger(pid) || pid <= 1 || pid === selfPid || pid === parentPid) {
    return { ok: false, error: `종료가 금지된 PID입니다: ${pid}` };
  }

  const lockError = verifyLockMetadata(pid, readLock(homeDir));
  if (lockError) {
    return { ok: false, error: lockError };
  }

  try {
    kill(pid, 'SIGTERM');
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ESRCH') return { ok: true, signal: 'ALREADY_EXITED' };
    return { ok: false, error: `PID ${pid} 종료 실패(${code ?? 'UNKNOWN'}): ${String(err)}` };
  }

  // 최대 2,000ms(100ms × 20회 대기 후 마지막 확인까지 포함) 동안 종료 완료 대기
  for (let i = 0; i <= 20; i++) {
    if (i > 0) sleep(100);
    if (!isAlive(pid, kill)) return { ok: true, signal: 'SIGTERM' };
  }

  try {
    kill(pid, 'SIGKILL');
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ESRCH') return { ok: true, signal: 'SIGTERM' };
    return {
      ok: false,
      error: `PID ${pid} SIGKILL 실패(${code ?? 'UNKNOWN'}): ${String(err)}`,
    };
  }

  // 최대 1,000ms(100ms × 10회 대기 후 마지막 확인까지 포함) 동안 종료 완료 대기
  for (let i = 0; i <= 10; i++) {
    if (i > 0) sleep(100);
    if (!isAlive(pid, kill)) return { ok: true, signal: 'SIGKILL' };
  }
  return { ok: false, error: `PID ${pid}가 SIGKILL 이후에도 종료되지 않았습니다.` };
}

/**
 * `bun cli.ts sync ...` 원본 출력에서 진행률·경고를 제거하고 핵심 1줄로 요약한다.
 * 포맷이 바뀌어 패턴이 맞지 않으면 마지막 비어 있지 않은 2줄로 폴백한다.
 *
 * @param {string} label 단계 라벨 (`docs` | `code`)
 * @param {string} output
 * @returns {string}
 */
export function summarizeSyncOutput(label, output) {
  const text = String(output ?? '');
  const imported = /(\d+)\s+pages?\s+imported/i.exec(text)?.[1];
  const skipped = /(\d+)\s+pages?\s+skipped/i.exec(text)?.[1];
  const chunks = /(\d+)\s+chunks?\s+created/i.exec(text)?.[1];
  const checkpoint = /Checkpoint:\s*([0-9a-f]+)/i.exec(text)?.[1];

  const parts = [];
  if (imported !== undefined) parts.push(`${imported} imported`);
  if (skipped !== undefined) parts.push(`${skipped} skipped`);
  if (chunks !== undefined) parts.push(`${chunks} chunks`);

  if (parts.length > 0 || checkpoint) {
    const body = parts.length > 0 ? parts.join(', ') : 'sync complete';
    const tail = checkpoint ? ` (checkpoint ${checkpoint})` : '';
    return `[gbrain-sync] ${label}: ${body}${tail}`;
  }

  const fallback = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-2)
    .join(' | ');
  return `[gbrain-sync] ${label}: ${fallback || 'done'}`;
}

/**
 * `sources status` 표에서 대상 소스 행 1줄만 추출한다.
 * 정규식 대신 문자열 접두사·공백 경계 비교를 사용해 특수문자 입력에도 안전하며,
 * 대상 소스가 표에 없으면 다른 소스 행을 잘못 돌려주지 않고 null을 반환한다.
 *
 * @param {string} source
 * @param {string} output
 * @returns {string | null}
 */
export function extractSourceStatusLine(source, output) {
  if (!source) return null;
  const lines = String(output ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const found = lines.find(
    (line) =>
      line.startsWith(source) &&
      (line.length === source.length || /\s/.test(line[source.length] ?? '')),
  );
  return found ? found.replace(/\s{2,}/g, ' | ') : null;
}

/**
 * 오류 출력의 마지막 N줄만 추린다.
 * @param {string} output
 * @returns {string}
 */
function tailLines(output) {
  return String(output ?? '')
    .split(/\r?\n/)
    .slice(-ERROR_TAIL_LINES)
    .join('\n')
    .trim();
}

/**
 * gbrain 단일 단계를 실행하며, `gbrain serve` 잠금 시 안전 종료 후 최대 `maxLockRetries`회 재시도한다.
 *
 * @param {string} stepName
 * @param {string[]} args
 * @param {{
 *   bunBin: string;
 *   gbrainDir: string;
 *   spawn: SpawnFn;
 *   homeDir: string;
 *   kill: KillFn;
 *   sleep: (ms: number) => void;
 *   readLock: (homeDir: string) => string | null;
 *   maxLockRetries: number;
 *   stoppedPids: number[];
 * }} ctx
 * @returns {{ ok: true; output: string } | { ok: false; error: string }}
 */
function runStepWithLockRetry(stepName, args, ctx) {
  let attempts = 0;
  while (true) {
    const r = ctx.spawn(ctx.bunBin, args, {
      cwd: ctx.gbrainDir,
      shell: false,
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER,
      timeout: STEP_TIMEOUT_MS,
    });
    const combined = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    if (r.error) {
      const hint = errorCode(r.error) === 'ENOENT' ? ' (bun 설치·경로 확인 필요)' : '';
      return {
        ok: false,
        error: `[gbrain-sync] ${stepName} 실행 실패${hint}: ${r.error.message}`,
      };
    }
    if (r.status === 0) {
      return { ok: true, output: combined };
    }

    const lockPid = extractLockPid(combined);
    if (lockPid !== null && attempts < ctx.maxLockRetries) {
      attempts++;
      const stopped = stopGbrainServe(lockPid, {
        homeDir: ctx.homeDir,
        kill: ctx.kill,
        sleep: ctx.sleep,
        readLock: ctx.readLock,
      });
      if (!stopped.ok) {
        return {
          ok: false,
          error: `[gbrain-sync] ${stepName} 잠금 해제 실패: ${stopped.error}`,
        };
      }
      ctx.stoppedPids.push(lockPid);
      continue;
    }

    const tail = tailLines(combined);
    return {
      ok: false,
      error: `[gbrain-sync] ${stepName} 실패 (exit=${r.status}):\n${tail}`,
    };
  }
}

/**
 * gbrain 문서·코드 전체 동기화와 상태 확인을 일괄 실행한다.
 *
 * @param {{
 *   source?: string;
 *   dryRun?: boolean;
 *   homeDir?: string;
 *   bunBin?: string;
 *   existsSync?: (p: string) => boolean;
 *   spawn?: SpawnFn;
 *   kill?: KillFn;
 *   sleep?: (ms: number) => void;
 *   readLock?: (homeDir: string) => string | null;
 *   getHeadSha?: () => string | null;
 *   maxLockRetries?: number;
 * }} [opts]
 * @returns {{ exitCode: number; stdout: string; stderr: string; stoppedPids: number[] }}
 */
export function syncGbrain(opts = {}) {
  const source = opts.source ?? 'monster';
  const dryRun = opts.dryRun ?? false;
  const homeDir = opts.homeDir ?? os.homedir();
  const existsSync = opts.existsSync ?? fs.existsSync;
  const spawn = opts.spawn ?? DEFAULT_SPAWN;
  const kill = opts.kill ?? process.kill.bind(process);
  const sleep = opts.sleep ?? defaultSleep;
  const readLock = opts.readLock ?? defaultReadLock;
  const getHeadSha = opts.getHeadSha ?? defaultGetHeadSha;
  const maxLockRetries = opts.maxLockRetries ?? 2;

  if (!validateSourceName(source)) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `[gbrain-sync] 허용되지 않은 소스 이름입니다: ${source}\n`,
      stoppedPids: [],
    };
  }

  const gbrainDir = path.join(homeDir, 'gbrain');
  const cliPath = path.join(gbrainDir, 'src', 'cli.ts');
  if (!existsSync(cliPath)) {
    return {
      exitCode: 0,
      stdout: `[gbrain-sync] gbrain 미설치 환경 (${cliPath} 없음) — 색인 갱신을 건너뜁니다.\n`,
      stderr: '',
      stoppedPids: [],
    };
  }

  const bunBin = opts.bunBin ?? resolveBunBin({ homeDir, existsSync });
  const docsArgs = [cliPath, 'sync', '--source', source, '--full'];
  const codeArgs = [cliPath, 'sync', '--source', source, '--strategy', 'code', '--full'];
  const statusArgs = [cliPath, 'sources', 'status'];

  if (dryRun) {
    const lines = [
      `[gbrain-sync] dry-run (source=${source}, bun=${bunBin})`,
      `  1. ${bunBin} ${docsArgs.join(' ')}`,
      `  2. ${bunBin} ${codeArgs.join(' ')}`,
      `  3. ${bunBin} ${statusArgs.join(' ')}`,
    ];
    return { exitCode: 0, stdout: `${lines.join('\n')}\n`, stderr: '', stoppedPids: [] };
  }

  /** @type {number[]} */
  const stoppedPids = [];
  const ctx = {
    bunBin,
    gbrainDir,
    spawn,
    homeDir,
    kill,
    sleep,
    readLock,
    maxLockRetries,
    stoppedPids,
  };

  const docs = runStepWithLockRetry('docs sync', docsArgs, ctx);
  if (!docs.ok) {
    return { exitCode: 1, stdout: '', stderr: `${docs.error}\n`, stoppedPids };
  }

  const code = runStepWithLockRetry('code sync', codeArgs, ctx);
  if (!code.ok) {
    return { exitCode: 1, stdout: '', stderr: `${code.error}\n`, stoppedPids };
  }

  const status = runStepWithLockRetry('sources status', statusArgs, ctx);
  if (!status.ok) {
    return { exitCode: 1, stdout: '', stderr: `${status.error}\n`, stoppedPids };
  }

  const summary = [];
  if (stoppedPids.length > 0) {
    summary.push(`[gbrain-sync] stopped gbrain serve (PID ${stoppedPids.join(', ')})`);
  }
  summary.push(summarizeSyncOutput('docs', docs.output));
  summary.push(summarizeSyncOutput('code', code.output));
  const statusLine = extractSourceStatusLine(source, status.output);
  if (statusLine) {
    summary.push(`[gbrain-sync] status: ${statusLine}`);
  }
  const head = getHeadSha();
  const mcpHint =
    stoppedPids.length > 0 ? ' (gbrain serve 중지됨 — 필요 시 /mcp로 재연결하세요)' : '';
  summary.push(`[gbrain-sync] HEAD: ${head ?? 'unknown'}${mcpHint}`);

  return { exitCode: 0, stdout: `${summary.join('\n')}\n`, stderr: '', stoppedPids };
}

/**
 * 현재 모듈이 CLI로 직접 실행되었는지 판별한다.
 * `path.relative`로 1차 비교해 Windows 샌드박스 등 `realpathSync.native`가 `EPERM`을 내는
 * 제한 환경에서 무출력 `exit 0`으로 조용히 누락(fail-open)되는 것을 막고, 경로 표현이 다를 때만
 * 심볼릭 링크 실경로를 해석한다.
 *
 * @param {{
 *   argv1?: string;
 *   execArgv?: string[];
 *   selfPath?: string;
 *   realpathNative?: (p: string) => string;
 *   realpath?: (p: string) => string;
 * }} [opts]
 * @returns {boolean}
 */
export function isDirectExecution(opts = {}) {
  const entryArg = opts.argv1 ?? process.argv[1];
  const execArgv = opts.execArgv ?? process.execArgv;
  if (!entryArg || entryArg === '-') return false;
  if (execArgv.some((arg) => /^(?:--(?:eval|print)(?:=|$)|-[ep]+$)/.test(arg))) {
    return false;
  }
  const entryPath = path.resolve(entryArg);
  const selfPath = opts.selfPath ?? fileURLToPath(import.meta.url);
  if (path.relative(selfPath, entryPath) === '') return true;
  const resolvers = [
    opts.realpathNative ?? fs.realpathSync.native,
    opts.realpath ?? fs.realpathSync,
  ];
  for (const resolveReal of resolvers) {
    try {
      return path.relative(resolveReal(selfPath), resolveReal(entryPath)) === '';
    } catch {
      // 제한 환경에서 native realpath가 EPERM/ENOTSUP을 낼 수 있어 다음 해석기로 폴백한다.
    }
  }
  return false;
}

if (isDirectExecution()) {
  const parsed = parseCliArgs(process.argv.slice(2));
  if (!parsed.ok) {
    process.stderr.write(`[gbrain-sync] ${parsed.error}\n`);
    process.exit(1);
  }
  if (parsed.help) {
    process.stdout.write('Usage: node .claude/lib/gbrain-sync.mjs [--source <name>] [--dry-run]\n');
    process.exit(0);
  }
  const result = syncGbrain({ source: parsed.source, dryRun: parsed.dryRun });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.exitCode);
}
