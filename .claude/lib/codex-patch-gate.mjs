// @ts-check

import fs from 'node:fs';
import path from 'node:path';
import { editDenialReason } from '../hooks/gate-scripts.mjs';

const FILE_HEADER = /^\*\*\* (Add|Delete|Update) File: (.+)$/s;
const PATCH_WHITESPACE = /\p{White_Space}/u;
const ENVIRONMENT_HEADER = /^\*\*\* Environment ID:\p{White_Space}*\P{White_Space}/u;
const MOVE_PREFIX = '*** Move to: ';
const INVALID_PATCH = '⛔ [GATE] Codex 패치에서 대상 경로를 확인할 수 없어 차단합니다.';

/**
 * Codex의 Rust 파서와 같은 Unicode 공백을 문자열 양끝에서 선형 시간으로 찾는다.
 * @param {string} text 패치 문자열이나 머리말
 * @param {boolean} [trimStart] 본문의 들여쓰기가 문법에 쓰일 때는 false
 */
function trimPatchWhitespace(text, trimStart = true) {
  let start = 0;
  let end = text.length;
  while (end > start && PATCH_WHITESPACE.test(text[end - 1])) end -= 1;
  while (trimStart && start < end && PATCH_WHITESPACE.test(text[start])) start += 1;
  return text.slice(start, end);
}

/**
 * 패치에 적힌 파일과 이동 목적지를 모은다. 파일 내용의 공백·플러스·마이너스 접두사는
 * 보존해야 문서에 적힌 패치 머리말을 편집 명령으로 읽지 않는다.
 * @param {unknown} command Codex 훅 입력의 tool_input.command
 * @returns {string[] | null}
 */
function patchedPaths(command) {
  if (typeof command !== 'string' || command.includes('\0')) return null;

  let lines = trimPatchWhitespace(command).split(/\r?\n/);
  // Codex 0.172.0은 패치 문자열을 감싼 EOF 표기도 받아들인다.
  if (/^<<(EOF|'EOF'|"EOF")$/.test(lines[0]) && lines[lines.length - 1].endsWith('EOF')) {
    lines = lines.slice(1, -1);
  }
  if (
    trimPatchWhitespace(lines[0] ?? '') !== '*** Begin Patch' ||
    trimPatchWhitespace(lines[lines.length - 1] ?? '') !== '*** End Patch'
  ) {
    return null;
  }

  const targets = [];
  let operation = '';
  let canMove = false;
  let updateChunk = 'start';
  for (let index = 1; index < lines.length - 1; index += 1) {
    const raw = lines[index];
    const marker = trimPatchWhitespace(raw, operation !== 'Update');
    if (index === 1 && ENVIRONMENT_HEADER.test(marker)) continue;

    const header = FILE_HEADER.exec(marker);
    if (header) {
      if (operation === 'Update' && (updateChunk === 'start' || updateChunk === 'empty')) {
        return null;
      }
      operation = header[1];
      targets.push(header[2]);
      canMove = operation === 'Update';
      updateChunk = 'start';
      continue;
    }

    if (canMove && marker.startsWith(MOVE_PREFIX)) {
      targets.push(marker.slice(MOVE_PREFIX.length));
      canMove = false;
      continue;
    }

    canMove = false;
    if (operation === 'Add' && raw.startsWith('+')) continue;
    if (operation !== 'Update') return null;

    if (updateChunk === 'eof' && marker === '') continue;

    if (marker === '@@' || marker.startsWith('@@ ')) {
      if (updateChunk === 'empty') return null;
      updateChunk = 'empty';
    } else if (marker === '*** End of File' && updateChunk === 'body') {
      updateChunk = 'eof';
    } else if (updateChunk !== 'eof' && (raw === '' || /^[ +-]/.test(raw))) {
      updateChunk = 'body';
    } else {
      return null;
    }
  }

  if (
    targets.length === 0 ||
    (operation === 'Update' && updateChunk !== 'body' && updateChunk !== 'eof')
  ) {
    return null;
  }
  return targets;
}

/**
 * Windows의 경로 별칭과 파일 조회 중 네트워크 연결을 열 수 있는 UNC 표기를 거절한다.
 * @param {string} target 패치에 적힌 파일 경로
 */
function ambiguousWindowsPath(target) {
  const withoutDrive = target.replace(/^[a-z]:[\\/]/i, '');
  return (
    withoutDrive.includes(':') ||
    /^[\\/]{2}/.test(target) ||
    withoutDrive.split(/[\\/]/).some((part) => part !== '.' && part !== '..' && /[. ]$/.test(part))
  );
}

/**
 * 새 파일도 판정할 수 있게, 실제로 존재하는 가장 가까운 경로를 해석한 뒤 나머지 이름을 붙인다.
 * 링크가 끊어졌거나 하드 링크가 다른 이름을 가진 파일이면 편집 대상을 확정할 수 없어 오류를 돌려준다.
 * @param {string} absolute 대상의 절대 경로
 * @returns {string}
 */
function canonicalNativePath(absolute) {
  const missing = [];
  let current = absolute;
  for (;;) {
    try {
      fs.lstatSync(current);
    } catch (error) {
      const parent = path.dirname(current);
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT' || parent === current) {
        throw error;
      }
      const name = path.basename(current);
      if (name === '..') throw error;
      missing.unshift(name);
      current = parent;
      continue;
    }
    const actual = fs.realpathSync.native(current);
    const info = fs.statSync(actual);
    if (info.isFile() && info.nlink > 1) {
      throw new Error('패치 대상 파일에 하드 링크가 있습니다.');
    }
    return path.join(actual, ...missing);
  }
}

/**
 * 패치가 건드리는 경로 중 하나라도 잠겨 있으면 호출 전체의 거절 사유를 반환한다.
 * @param {unknown} command Codex 훅 입력의 tool_input.command
 * @param {object} options
 * @param {string} options.root 저장소 루트의 절대 경로
 * @param {string} options.cwd 패치 도구가 경로를 해석하는 절대 경로
 * @param {string | undefined} options.phase 현재 워크플로 단계
 * @param {import("node:path").PlatformPath} [options.pathApi] 도구가 실행되는 환경의 경로 규칙
 * @param {(absolute: string) => string} [options.canonicalize] 절대 경로의 구성 요소를 파일시스템 순서로 해석하는 함수
 * @returns {string | null}
 */
export function codexPatchDenialReason(
  command,
  { root, cwd, phase, pathApi = path, canonicalize = canonicalNativePath },
) {
  const targets = patchedPaths(command);
  if (!targets || !pathApi.isAbsolute(root) || !pathApi.isAbsolute(cwd)) return INVALID_PATCH;

  const windows = pathApi.sep === '\\';
  if (windows && (ambiguousWindowsPath(root) || ambiguousWindowsPath(cwd))) return INVALID_PATCH;

  /** @param {string} base @param {string} target */
  const check = (base, target) => {
    const relative = pathApi.relative(base, target);
    // Windows의 다른 드라이브에 있으면 relative()가 상대 경로를 만들 수 없다.
    if (pathApi.isAbsolute(relative)) return null;
    return editDenialReason(relative.split(pathApi.sep).join('/'), () => phase);
  };

  try {
    const actualRoot = canonicalize(root);
    for (const target of targets) {
      if (windows && ambiguousWindowsPath(target)) return INVALID_PATCH;

      const absolute = pathApi.resolve(cwd, target);
      // POSIX에서는 링크 뒤의 상위 디렉터리를 운영체제가 링크 목적지에서 해석한다.
      const lookup = windows ? absolute : target.startsWith('/') ? target : `${cwd}/${target}`;
      // 저장소 안의 이름과 링크가 가리키는 실제 경로에 모두 같은 규칙을 적용한다.
      const reason = check(root, absolute) ?? check(actualRoot, canonicalize(lookup));
      if (reason) return reason;
    }
    return null;
  } catch {
    return INVALID_PATCH;
  }
}
