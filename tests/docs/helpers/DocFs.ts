/**
 * 문서 검사들이 디스크에서 읽어 오는 부분 — 한 벌만 둔다.
 *
 * 판정 로직(`.claude/lib/link-check.mjs`)이 디스크를 읽지 않기로 한 만큼, 읽는 쪽도 어딘가 한 곳에 있어야
 * 한다. 접기 전에는 `findTrackedFiles`가 세 벌(`ArtCanonMove`·`CanonSpecMove`와 `DocLinks`의
 * 인라인 판)이었고 `loadDocs()`는 한 파일 안에서 네 번 불려 매번 `git ls-files`와 추적 마크다운
 * 전량을 다시 읽었다. 사본이 갈리면 한쪽만 고쳤을 때 나머지가 낡은 채로 초록불을 유지한다.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listTrackedFiles } from '../../../.claude/lib/git.mjs';
import type { DocFile } from '../../../.claude/lib/link-check.mjs';
import type { SessionDoc } from './CanonRef';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** 레포 루트의 절대 경로. */
export const ROOT = path.resolve(HERE, '../../..');

/**
 * git이 추적하는 파일 경로 전체(구분자는 `/`).
 *
 * 존재 판정을 `fs.existsSync`가 아니라 이 집합에 대한 정확한 문자열 비교로 하는 이유가 둘이다.
 * 첫째로 `existsSync`는 대소문자를 무시하는 Windows에서 `Code-Conventions.md` 오타를 통과시키고
 * GitHub·Linux에서만 깨진다. 둘째로 링크 검사기가 추적 목록으로 존재를 재므로, 디스크만 보고
 * 초록을 내면 `git add`를 빠뜨린 상태가 통과하는데 그 상태에서는 새 경로로 가는 링크가 검사기
 * 에게 전부 깨진 것으로 잡힌다 — 두 판정이 갈리면 어느 쪽도 못 믿는다.
 *
 * `-z`(NUL 구분)를 쓰는 이유: 기본 `git ls-files`는 `core.quotepath=true`에서 비-ASCII(한글 등)
 * 경로를 큰따옴표(`"`)로 감싸고 8진수로 이스케이프한다. 첫 문자가 `"`가 되면
 * `startsWith('docs/decisions/')` 같은 접두사 검사가 한글 파일명을 놓치고, `readFileSync`도
 * 따옴표가 섞인 경로를 찾지 못한다. `-z`는 이스케이프 없이 UTF-8 원문 경로를 `\0`으로 구분해 돌려준다.
 *
 * @param cwd 조회할 git 저장소 루트 (기본값은 이 레포 루트 `ROOT`)
 */
export function findTrackedFiles(cwd: string = ROOT): Set<string> {
  const res = listTrackedFiles(cwd);
  if (!res.ok) throw new Error(`git ls-files -z 실패: ${res.error}`);
  return res.files;
}

/**
 * `git ls-files --eol`의 출력 줄 전체. 줄 끝 정책 검사가 인덱스의 줄 끝을 볼 때 쓴다.
 *
 * 여기 두는 이유는 테스트 파일에서 프로세스를 띄우지 않기로 했기 때문이다
 * (`tests/workflow/helpers/WfSandbox.ts` 머리말).
 * 줄을 해석하는 일은 부르는 쪽(`EolPolicy.test.ts`)이 한다 — 출력 칸이 공백을 품어서 해석 규칙이
 * 그 검사의 설명과 함께 있어야 읽힌다.
 */
export function listIndexEolLines(): string[] {
  const r = spawnSync('git', ['ls-files', '--eol'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ls-files --eol 실패: ${r.stderr}`);
  return r.stdout.split('\n').filter(Boolean);
}

/**
 * 추적되는 마크다운을 **전량** 읽는다. 범위를 좁히면 좁힌 만큼이 사각지대가 된다.
 *
 * @param tracked 이미 구한 추적 목록. 같은 테스트 안에서 여러 검사가 도는 동안 `git ls-files`를
 *   반복하지 않으려고 받는다
 */
export function loadDocs(tracked: ReadonlySet<string> = findTrackedFiles()): DocFile[] {
  return [...tracked]
    .filter((p) => p.endsWith('.md'))
    .map((p) => ({ path: p, content: fs.readFileSync(path.join(ROOT, p), 'utf8') }));
}

/** 세션 문서가 사는 곳. 파일명이 `YYYY-MM-DD-`로 시작한다는 규약도 이 폴더에만 걸린다. */
const SESSION_DIR = 'docs/development/sessions';

/**
 * 세션 문서를 **디스크에서** 읽는다 — 여기만 `findTrackedFiles`를 안 거친다.
 *
 * 위 두 함수가 추적 목록을 쓰는 이유는 링크 검사가 **대상의 존재**를 판정하기 때문이다. 그 판정을
 * 디스크로 하면 `git add`를 빠뜨린 상태가 통과하는데, 정작 검사기는 그 새 경로로 가는 링크를 전부
 * 깨진 것으로 잡아 두 판정이 갈린다.
 *
 * `정본:` 줄 검사에는 그 위험이 없다. 재는 것이 다른 파일의 존재가 아니라 **자기 파일 안의 형태**라
 * 추적 여부와 무관하게 답이 같기 때문이다. 오히려 추적 목록을 쓰면 갓 쓴 세션 문서가 커밋 전까지
 * 검사에서 빠지는데, 그때가 바로 저자가 고치기 가장 싼 시점이라 손해다.
 */
export function loadSessionDocs(): SessionDoc[] {
  const dir = path.join(ROOT, SESSION_DIR);
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => ({
      path: `${SESSION_DIR}/${name}`,
      name,
      content: fs.readFileSync(path.join(dir, name), 'utf8'),
    }));
}
