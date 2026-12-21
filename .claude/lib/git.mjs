// @ts-check
/**
 * git을 실행하는 함수 하나. `workflow.mjs`와 `change-set.mjs`가 쓰고, 나머지 `.claude/lib/*.mjs`는 git을
 * 부르지 않는다(입력만 받아 답을 돌려준다). 그 구분에 따라 테스트할 때 임시 저장소가 필요한지가 정해진다.
 */

import { spawnSync } from 'node:child_process';

/**
 * `maxBuffer` 기본값 1MiB로는 큰 아트 슬라이스의 `git diff` 출력을 다 받지 못한다. 그러면 `ENOBUFS`로
 * 끝나고 변경 집합을 구할 수 없게 된다.
 */
const MAX_BUFFER = 64 * 1024 * 1024;

/**
 * `root`에서 git을 실행하고 `spawnSync`의 결과를 그대로 돌려준다. `shell`은 쓰지 않는다.
 *
 * @param {string} root 저장소 경로(작업 폴더로 쓴다)
 * @param {string[]} args git에 넘길 인자
 * @param {import('node:child_process').SpawnSyncOptions} [opts] `spawnSync` 옵션. 브랜치를 바꿀 때처럼
 *   사용자에게 git 출력을 그대로 보여 주려면 `{ stdio: 'inherit' }`를 넘긴다
 * @returns {import('node:child_process').SpawnSyncReturns<string>}
 */
export function git(root, args, opts = {}) {
  return /** @type {import('node:child_process').SpawnSyncReturns<string>} */ (
    spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: MAX_BUFFER, ...opts })
  );
}

/**
 * git이 추적하는 파일 경로 전체를 저장소 최상위 기준으로 NUL 구분(`-z`)하여 원문 UTF-8 집합으로 반환한다.
 * 하위 디렉터리에서 호출돼도 `--show-toplevel`로 최상위를 확정해 누락 검사를 막고,
 * 기본 `git ls-files`의 한글 8진수 이스케이프 우회를 피하기 위해 `-z`를 쓴다.
 *
 * @param {string} root 저장소(또는 저장소 하위) 경로
 * @returns {{ ok: true, files: Set<string>, root: string } | { ok: false, error: string }}
 */
export function listTrackedFiles(root) {
  const top = git(root, ['rev-parse', '--show-toplevel']);
  if (top.error) return { ok: false, error: top.error.message };
  if (top.status !== 0) {
    return { ok: false, error: (top.stderr || 'git rev-parse --show-toplevel 실패').trim() };
  }
  const repoRoot = top.stdout.trim();
  const r = git(repoRoot, ['ls-files', '-z']);
  if (r.error) return { ok: false, error: r.error.message };
  if (r.status !== 0) return { ok: false, error: (r.stderr || 'git ls-files -z 실패').trim() };
  return { ok: true, files: new Set(r.stdout.split('\0').filter(Boolean)), root: repoRoot };
}
