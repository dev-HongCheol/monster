#!/usr/bin/env node
// @ts-check
/**
 * gbrain 문서·코드 색인 일괄 동기화 스크립트 (Windows·macOS 공용).
 *
 * `gbrain serve`가 PGLite 로컬 DB를 잠그고 있어도 잠금 PID를 교차 검증한 뒤 안전하게 종료하고,
 * 문서(`--full`) → 코드(`--strategy code --full`) → `sources status` 3단계를 한 번의 호출로
 * 완료한다. 성공 시 진행률·경고 로그를 걸러내고 핵심 4~5줄만 요약 출력해 모델 컨텍스트 토큰을
 * 아끼며, 실패 시에는 마지막 30줄을 stderr로 돌려 fail-closed로 멈춘다.
 *
 * 기본 실행기 경로(`~/gbrain/src/cli.ts`)는 이 파일에 고정하며, 환경변수로 실행기를 바꿔 끼우는
 * 경로는 두지 않는다(verify.mjs와 동일한 원칙). 테스트는 `deps` 함수 인자로만 대역을 주입한다.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * `spawnSync` 호환 실행기 시그니처.
 * @typedef {(cmd: string, args: string[], opts: { shell: boolean; encoding: 'utf8'; maxBuffer: number; timeout: number }) =>
 *   { status: number | null; stdout?: string | null; stderr?: string | null; error?: Error }} SpawnFn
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

/** 소스 이름 허용 패턴 — 셸/인자 주입 및 경로 순회 차단. */
const SOURCE_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** `gbrain serve` MCP 잠금 오류 메시지에서만 PID를 추출한다. */
const SERVE_LOCK_PID_RE = /already open through\s+`?gbrain serve`?\s*\(MCP,\s*PID\s+(\d+)\)/i;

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
 * 현재 저장소 git HEAD의 짧은 SHA를 조회한다. git 저장소가 아니거나 실패하면 null.
 * @returns {string | null}
 */
function defaultGetHeadSha() {
  const r = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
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
 * CLI 인자를 파싱한다. 알 수 없는 플래그나 잘못된 소스명은 fail-closed로 거부한다.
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
          error: `허용되지 않은 소스 이름입니다: ${next} (영숫자·하이픈·언더스코어 1~64자)`,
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
 * 락 파일 JSON이 존재할 때 PID와 subcommand(`serve`)가 일치하는지 교차 검증한다.
 * 락 파일이 없거나 JSON이 아닌 구형 포맷이면 통과(null)한다.
 *
 * @param {number} pid
 * @param {string | null} lockRaw
 * @returns {string | null} 불일치 사유, 통과 시 null
 */
function verifyLockMetadata(pid, lockRaw) {
  if (!lockRaw) return null;
  const trimmed = lockRaw.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed?.pid === 'number' && parsed.pid !== pid) {
      return `락 파일 PID(${parsed.pid})와 잠금 오류 PID(${pid})가 달라 종료를 중단합니다.`;
    }
    if (typeof parsed?.subcommand === 'string' && parsed.subcommand !== 'serve') {
      return `락 파일 작업이 serve가 아닌 '${parsed.subcommand}'이므로 강제 종료하지 않습니다.`;
    }
  } catch {
    // JSON이 아니면 하위 호환 포맷으로 보고 CLI 메시지 매칭을 신뢰한다.
  }
  return null;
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
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    return code === 'EPERM';
  }
}

/**
 * `gbrain serve` 프로세스를 안전하게 종료하고 실제로 종료될 때까지 대기한다.
 * `SIGTERM`으로 먼저 우아한 종료를 시도해 PGLite가 정상 flush할 기회를 주고,
 * 2초 뒤에도 남아 있으면 `SIGKILL`로 정리한다.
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
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    if (code === 'ESRCH') return { ok: true, signal: 'ALREADY_EXITED' };
    return { ok: false, error: `PID ${pid} 종료 실패(${code ?? 'UNKNOWN'}): ${String(err)}` };
  }

  // 최대 2,000ms(100ms × 20회) 동안 종료 완료 대기
  for (let i = 0; i < 20; i++) {
    if (!isAlive(pid, kill)) return { ok: true, signal: 'SIGTERM' };
    sleep(100);
  }

  try {
    kill(pid, 'SIGKILL');
  } catch (err) {
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    if (code === 'ESRCH') return { ok: true, signal: 'SIGTERM' };
    return {
      ok: false,
      error: `PID ${pid} SIGKILL 실패(${code ?? 'UNKNOWN'}): ${String(err)}`,
    };
  }

  for (let i = 0; i < 10; i++) {
    if (!isAlive(pid, kill)) return { ok: true, signal: 'SIGKILL' };
    sleep(100);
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
 * @param {string} source
 * @param {string} output
 * @returns {string | null}
 */
export function extractSourceStatusLine(source, output) {
  const lines = String(output ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const re = new RegExp(`^${source}\\s+`);
  const found = lines.find((l) => re.test(l));
  if (found) return found.replace(/\s{2,}/g, ' | ');
  return lines.at(-1) ?? null;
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
    const r = ctx.spawn('bun', args, {
      shell: false,
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER,
      timeout: STEP_TIMEOUT_MS,
    });
    const combined = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    if (r.error) {
      return {
        ok: false,
        error: `[gbrain-sync] ${stepName} 실행 실패 (bun 확인 필요): ${r.error.message}`,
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

  const cliPath = path.join(homeDir, 'gbrain', 'src', 'cli.ts');
  if (!existsSync(cliPath)) {
    return {
      exitCode: 0,
      stdout: `[gbrain-sync] gbrain 미설치 환경 (${cliPath} 없음) — 색인 갱신을 건너뜁니다.\n`,
      stderr: '',
      stoppedPids: [],
    };
  }

  const docsArgs = [cliPath, 'sync', '--source', source, '--full'];
  const codeArgs = [cliPath, 'sync', '--source', source, '--strategy', 'code', '--full'];
  const statusArgs = [cliPath, 'sources', 'status'];

  if (dryRun) {
    const lines = [
      `[gbrain-sync] dry-run (source=${source})`,
      `  1. bun ${docsArgs.join(' ')}`,
      `  2. bun ${codeArgs.join(' ')}`,
      `  3. bun ${statusArgs.join(' ')}`,
    ];
    return { exitCode: 0, stdout: `${lines.join('\n')}\n`, stderr: '', stoppedPids: [] };
  }

  /** @type {number[]} */
  const stoppedPids = [];
  const ctx = { spawn, homeDir, kill, sleep, readLock, maxLockRetries, stoppedPids };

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
 * 현재 모듈이 CLI로 직접 실행되었는지 심볼릭 링크·Windows 경로를 정규화해 판별한다.
 * @returns {boolean}
 */
function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    const entryReal = fs.realpathSync.native(path.resolve(process.argv[1]));
    const selfReal = fs.realpathSync.native(fileURLToPath(import.meta.url));
    return pathToFileURL(entryReal).href === pathToFileURL(selfReal).href;
  } catch {
    return false;
  }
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
