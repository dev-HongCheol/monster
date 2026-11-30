// @ts-check

import path from 'node:path';
import { editDenialReason } from '../hooks/gate-scripts.mjs';

const FILE_HEADER = /^\*\*\* (Add|Delete|Update) File: (.+)$/;
const ENVIRONMENT_HEADER = /^\*\*\* Environment ID:\s*\S/;
const MOVE_PREFIX = '*** Move to: ';
const INVALID_PATCH = '⛔ [GATE] Codex 패치에서 대상 경로를 확인할 수 없어 차단합니다.';

/**
 * 패치에 적힌 파일과 이동 목적지를 모은다. 파일 내용의 공백·플러스·마이너스 접두사는
 * 보존해야 문서에 적힌 패치 머리말을 편집 명령으로 읽지 않는다.
 * @param {unknown} command Codex 훅 입력의 tool_input.command
 * @returns {string[] | null}
 */
function patchedPaths(command) {
  if (typeof command !== 'string' || command.includes('\0')) return null;

  const lines = command.trim().split(/\r?\n/);
  if (lines[0] !== '*** Begin Patch' || lines[lines.length - 1] !== '*** End Patch') return null;

  const targets = [];
  let operation = '';
  let canMove = false;
  let hasUpdateBody = false;
  for (let index = 1; index < lines.length - 1; index += 1) {
    const raw = lines[index];
    const marker = operation === 'Update' ? raw.trimEnd() : raw.trim();
    if (index === 1 && ENVIRONMENT_HEADER.test(marker)) continue;

    const header = FILE_HEADER.exec(marker);
    if (header) {
      if (operation === 'Update' && !hasUpdateBody) return null;
      operation = header[1];
      targets.push(header[2]);
      canMove = operation === 'Update';
      hasUpdateBody = false;
      continue;
    }

    if (canMove && marker.startsWith(MOVE_PREFIX)) {
      targets.push(marker.slice(MOVE_PREFIX.length));
      canMove = false;
      hasUpdateBody = true;
      continue;
    }

    canMove = false;
    if (operation === 'Add' && raw.startsWith('+')) continue;
    if (operation === 'Update') {
      if (raw === '' || /^[ +-]/.test(raw)) {
        hasUpdateBody = true;
        continue;
      }
      if (marker === '@@' || marker.startsWith('@@ ') || marker === '*** End of File') continue;
    }
    return null;
  }

  if (targets.length === 0 || (operation === 'Update' && !hasUpdateBody)) return null;
  return targets;
}

/**
 * Windows가 별도 경로처럼 적힌 이름을 같은 파일로 해석할 수 있는 표기를 거절한다.
 * @param {string} target 패치에 적힌 파일 경로
 */
function ambiguousWindowsPath(target) {
  const withoutDrive = target.replace(/^[a-z]:[\\/]/i, '');
  return (
    withoutDrive.includes(':') ||
    /^[\\/]{2}[?.][\\/]/.test(target) ||
    withoutDrive.split(/[\\/]/).some((part) => part !== '.' && part !== '..' && /[. ]$/.test(part))
  );
}

/**
 * 패치가 건드리는 경로 중 하나라도 잠겨 있으면 호출 전체의 거절 사유를 반환한다.
 * @param {unknown} command Codex 훅 입력의 tool_input.command
 * @param {object} options
 * @param {string} options.root 저장소 루트의 절대 경로
 * @param {string} options.cwd 패치 도구가 경로를 해석하는 절대 경로
 * @param {string | undefined} options.phase 현재 워크플로 단계
 * @param {import("node:path").PlatformPath} [options.pathApi] 도구가 실행되는 환경의 경로 규칙
 * @returns {string | null}
 */
export function codexPatchDenialReason(command, { root, cwd, phase, pathApi = path }) {
  const targets = patchedPaths(command);
  if (!targets || !pathApi.isAbsolute(root) || !pathApi.isAbsolute(cwd)) return INVALID_PATCH;

  for (const target of targets) {
    if (pathApi.sep === '\\' && ambiguousWindowsPath(target)) return INVALID_PATCH;

    const relative = pathApi.relative(root, pathApi.resolve(cwd, target));
    // Windows의 다른 드라이브에 있으면 relative()가 상대 경로를 만들 수 없다.
    if (pathApi.isAbsolute(relative)) continue;

    const reason = editDenialReason(relative.split(pathApi.sep).join('/'), () => phase);
    if (reason) return reason;
  }
  return null;
}
