#!/usr/bin/env node
// .claude/hooks/gate-scripts.mjs
// PreToolUse hook (matcher: "Write|Edit|MultiEdit").
// 1) workflow-state.json 직접 편집 차단 → 상태 변경은 workflow.mjs CLI로만.
// 2) game/assets/**/*.meta 직접 편집 상시 차단 → Cocos 에디터만 생성해야 UUID·임포트 정합이 유지된다.
// 3) 저장소 안의 코드 편집은 phase가 implementation|verification일 때만 허용한다. 코드는 게임 스크립트,
//    워크플로우 도구와 훅, 테스트, tools/ 스크립트, 그리고 고치면 훅이나 검사를 끌 수 있는 설정 파일이다.
//    테스트 코드는 RED 테스트를 쓰는 qa-setup에서도 허용한다.
// 출력은 공식 스키마: hookSpecificOutput.permissionDecision.
//
// 도구가 고장 나서 잠긴 phase에서 코드를 고쳐야 할 때도 이 훅은 길을 열어 두지 않는다. 다른 길로
// 돌아가는 판단은 사용자가 한다(docs/development/troubleshooting/wf-tool-recovery.md).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const STATE_PATH = path.join(ROOT, ".claude", "workflow-state.json");
export const EDITABLE_PHASES = new Set(["implementation", "verification"]);
export const TEST_EDITABLE_PHASES = new Set(["qa-setup", "implementation", "verification"]);

/** 확장자로 가르는 코드 파일. 저장소 어디에 있든 잠근다. */
const CODE_EXT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|sh|ps1|cmd|bat)$/;

/**
 * 확장자는 코드가 아니지만 잠그는 파일. 훅을 등록하는 `.claude/settings.json`, 훅을 모두 끄거나
 * (`disableAllHooks`) 환경변수를 넣을 수 있는 `.claude/settings.local.json`, Antigravity 훅·규칙을
 * 등록하는 `.agents/hooks.json` · `.agents/hooks/**` · `GEMINI.md`, 실행할 스크립트와 커밋 훅
 * 대상을 정하는 `package.json`, 검사 범위를 정하는 biome·tsconfig 설정, 커밋 훅이다. 이 파일들을 고치면
 * 이 훅이나 통합 검사를 끌 수 있어서, 코드만 잠그면 잠금을 빠져나갈 길이 남는다.
 */
function isCheckConfig(rel) {
  return (
    rel === ".claude/settings.json" ||
    rel === ".claude/settings.local.json" ||
    rel === ".agents/hooks.json" ||
    rel.startsWith(".agents/hooks/") ||
    rel === "gemini.md" ||
    rel.startsWith(".husky/") ||
    /(^|\/)(package\.json|(biome|tsconfig[^/]*)\.jsonc?)$/.test(rel)
  );
}

/**
 * Cocos 에셋 메타 파일(`game/assets/` 아래 `.meta`) 여부.
 * 소문자로 비교해 Windows 대소문자 변형 우회를 막고, `game/assets/` 폴더 경계를 요구해
 * `game/assets.meta`나 `game/assets-backup/a.meta` 같은 인접 경로 오탐을 피한다.
 *
 * @param {string} relPath `/`로 구분한 저장소 기준 상대 경로
 * @returns {boolean}
 */
export function isAssetMetaPath(relPath) {
  const rel = relPath.toLowerCase();
  return rel.startsWith("game/assets/") && rel.endsWith(".meta");
}

/**
 * `game/assets/` 아래 `.meta` 직접 편집을 막을 때 보여 줄 이유.
 *
 * @param {string} rel 막은 파일의 저장소 기준 상대 경로
 * @returns {string}
 */
export function assetMetaDeniedReason(rel) {
  return (
    `⛔ [GATE] ${rel} 파일은 직접 만들거나 수정할 수 없습니다. ` +
    "Cocos 에셋의 `.meta`(UUID·임포트 설정)는 Cocos 에디터만 생성해야 하며, " +
    "AI가 손으로 쓰면 에디터 생성값과 달라져 씬·프리팹 참조가 깨질 수 있습니다. " +
    "구현 중에는 에셋 파일만 두고 `.meta`는 만들지 마세요(테스트·타입 검사는 `.meta` 없이 동작합니다). " +
    "신규 `.meta`는 사용자 검증 단계에서 Cocos 에디터가 생성하며, " +
    "병합 충돌이나 예외 수정이 필요하면 멈추고 사용자에게 알리세요. " +
    "(정본: docs/development/spec/ops-cocos-assets.md)"
  );
}

/**
 * 저장소 기준 상대 경로의 파일을 고칠 수 있는 phase 목록. 잠그지 않는 파일이면 `null`이다.
 * 상태 파일과 `game/assets/` 아래 `.meta`는 여기서 다루지 않는다 — phase와 상관없이 늘 막는다.
 *
 * 소문자로 바꿔서 판정한다. Windows 파일 시스템은 대소문자를 가리지 않아서, `.CLAUDE/Settings.json`처럼
 * 대소문자만 바꾼 경로로 고쳐도 같은 파일이 바뀌기 때문이다.
 *
 * @param {string} relPath `/`로 구분한 저장소 기준 상대 경로. 저장소 밖이면 `../`로 시작한다
 * @returns {Set<string> | null}
 */
export function editablePhasesFor(relPath) {
  const rel = relPath.toLowerCase();
  if (rel.startsWith("../") || path.isAbsolute(rel)) return null;
  if (rel.startsWith("node_modules/") || rel.includes("/node_modules/")) return null;
  if (isCheckConfig(rel)) return EDITABLE_PHASES;
  if (!CODE_EXT.test(rel)) return null;
  return rel.startsWith("tests/") ? TEST_EDITABLE_PHASES : EDITABLE_PHASES;
}

/**
 * 잠긴 파일을 막을 때 보여 줄 이유. AI가 다른 길로 돌아가지 않고 멈추도록, 사용자에게 알리라는 말을 넣는다.
 *
 * @param {string} rel 막은 파일의 저장소 기준 상대 경로
 * @param {string | undefined} phase 지금 phase
 * @param {Set<string>} phases 이 파일을 고칠 수 있는 phase 목록
 */
export function lockedReason(rel, phase, phases) {
  return (
    `⛔ [GATE] 현재 phase="${phase}". ${rel} 파일은 ${[...phases].join("/")}에서만 고칠 수 있습니다. ` +
    "구현 전이면 `ready-impl`로 구현에 들어가고, user-verification이면 사용자가 `리워크`를 입력해 돌아갑니다. " +
    "도구가 고장 나서 그 단계로 갈 수 없으면, " +
    "다른 방법으로 돌아가지 말고 멈춘 뒤 사용자에게 알리고 확인을 받으세요."
  );
}

/**
 * 상태 파일과 Cocos 에셋 `.meta`의 직접 변경을 단계와 무관하게 막고, 잠긴 파일이면 현재 단계를 확인한다.
 * @param {string} rel 저장소 기준 상대 경로
 * @param {() => string | undefined} getPhase 잠긴 파일을 판정할 때 현재 단계를 불러온다
 * @returns {string | null}
 */
export function editDenialReason(rel, getPhase) {
  if (rel.toLowerCase() === ".claude/workflow-state.json") {
    return (
      "⛔ [GATE] workflow-state.json은 직접 수정할 수 없습니다. " +
      "`node .claude/workflow.mjs <command>`로 전이하세요."
    );
  }
  if (isAssetMetaPath(rel)) {
    return assetMetaDeniedReason(rel);
  }

  const phases = editablePhasesFor(rel);
  if (!phases) return null;

  const phase = getPhase();
  return typeof phase === "string" && phases.has(phase) ? null : lockedReason(rel, phase, phases);
}

const PATH_UNRESOLVED_REASON =
  "⛔ [GATE] 대상 파일의 실제 경로를 확정할 수 없어 차단합니다. " +
  "끊어진 심볼릭 링크·하드 링크·모호한 Windows 경로(UNC·콜론·끝 점/공백)는 편집 잠금 판정이 불가능합니다. " +
  "작업을 멈추고 사용자에게 알리세요.";

const MAX_LINK_CHAIN_DEPTH = 40;

/**
 * Windows에서 파일 조회 전에 거절해야 할 모호한 경로 표기인지 판정한다.
 * UNC 공유 경로(`\\host\share`, `//host/share`)는 편집 승인 전에 원격 네트워크 조회를 일으킬 수 있고,
 * 드라이브 뒤 콜론(NTFS 대체 데이터 스트림·드라이브 상대 경로)이나 끝 점·공백 세그먼트는
 * Windows 파일 시스템이 다른 이름으로 해석해 편집 잠금을 우회할 수 있다.
 *
 * @param {string} target 검사할 경로 문자열
 * @returns {boolean}
 */
function isAmbiguousWindowsPath(target) {
  const withoutDrive = target.replace(/^[a-z]:[\\/]/i, "");
  return (
    withoutDrive.includes(":") ||
    /^[\\/]{2}/.test(target) ||
    withoutDrive.split(/[\\/]/).some((part) => part !== "." && part !== ".." && /[. ]$/.test(part))
  );
}

/**
 * Windows 심볼릭 링크·junction의 `readlinkSync` 대상 문자열이 UNC 원격 공유나 모호한 경로인지
 * 판정하고, 안전하면 이어서 검사할 정규화 경로를 돌려준다.
 *
 * @param {string} linkPath 링크 자체의 절대 경로
 * @param {string} rawTarget `readlinkSync`가 반환한 대상 문자열
 * @param {typeof path} pathApi
 * @returns {string}
 */
function resolveSafeWindowsLinkTarget(linkPath, rawTarget, pathApi) {
  if (rawTarget.includes("\0")) {
    throw new Error("링크 대상에 NUL 문자가 있습니다.");
  }
  if (/^(?:\\\\\?\\|\\\?\?\\)UNC[\\/]/i.test(rawTarget)) {
    throw new Error("링크가 UNC 원격 공유를 가리킵니다.");
  }

  let normalized = rawTarget;
  if (/^(?:\\\\\?\\|\\\?\?\\)/.test(normalized)) {
    // 로컬 드라이브 확장 경로(`\\?\C:\...`, `\??\C:\...`)만 벗기고 그 외 디바이스 경로는 거절한다.
    if (/^(?:\\\\\?\\|\\\?\?\\)[a-z]:[\\/]/i.test(normalized)) {
      normalized = normalized.slice(4);
    } else {
      throw new Error("링크가 지원하지 않는 Windows 디바이스 경로를 가리킵니다.");
    }
  }

  // Windows junction readlink는 폴더 끝에 `\`를 붙이므로 검사 전에 끝 구분자만 정리한다.
  const withoutTrailingSep = normalized.replace(/[\\/]+$/, "");
  const candidate = /^[a-z]:$/i.test(withoutTrailingSep)
    ? `${withoutTrailingSep}\\`
    : withoutTrailingSep;
  if (candidate === "" || isAmbiguousWindowsPath(candidate)) {
    throw new Error("링크가 UNC 또는 모호한 Windows 경로를 가리킵니다.");
  }

  // `pathApi.resolve(base, candidate)`는 `E:\...` 타 드라이브 절대 경로, `\...` 동일 드라이브 루트 상대 경로,
  // `..\...` 상대 경로를 모두 `linkPath`의 드라이브 기준으로 정확히 해석한다.
  return pathApi.resolve(pathApi.dirname(linkPath), candidate);
}

/**
 * Windows에서 상위 디렉터리부터 한 세그먼트씩 내려오며 로컬 `lstat`·`readlink`만으로
 * 중간 심볼릭 링크·junction이 UNC 공유나 모호한 경로를 가리키지 않는지 사전 검증하고,
 * 링크 체인을 따라 최종적으로 도달한 정규화 경로를 돌려준다.
 * 전체 경로에 `lstat`·`realpath`를 먼저 호출하면 중간 링크를 따라 원격 SMB 조회가 발생할 수 있어
 * 그 전에 차단한다.
 *
 * @param {string} absPath 검사할 절대 경로
 * @param {{ pathApi?: typeof path, lstat?: typeof fs.lstatSync, readlink?: typeof fs.readlinkSync }} [io]
 * @param {number} [depth] 링크 체인 재귀 깊이
 * @returns {string}
 */
export function assertSafeWindowsPathChain(absPath, io = {}, depth = 0) {
  const pathApi = io.pathApi ?? path;
  const resolved = pathApi.resolve(absPath);
  if (pathApi.sep !== "\\") return resolved;
  if (depth > MAX_LINK_CHAIN_DEPTH) {
    throw new Error("심볼릭 링크 체인이 너무 깊습니다.");
  }

  const lstat = io.lstat ?? fs.lstatSync;
  const readlink = io.readlink ?? fs.readlinkSync;
  if (isAmbiguousWindowsPath(resolved)) {
    throw new Error("모호한 Windows 경로입니다.");
  }

  const parsed = pathApi.parse(resolved);
  const rest = resolved.slice(parsed.root.length);
  const segments = rest.split(/[\\/]+/).filter(Boolean);

  let current = parsed.root;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    current = pathApi.join(current, seg);
    let info;
    try {
      info = lstat(current);
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error)?.code === "ENOENT") {
        // 이 세그먼트부터는 아직 없는 경로이므로 하위에 링크가 존재할 수 없다.
        const remaining = segments.slice(i + 1);
        return remaining.length === 0 ? current : pathApi.join(current, ...remaining);
      }
      throw error;
    }

    if (typeof info?.isSymbolicLink === "function" && info.isSymbolicLink()) {
      const linkTarget = readlink(current);
      if (typeof linkTarget !== "string") {
        throw new Error("링크 대상을 문자열로 읽을 수 없습니다.");
      }
      const nextTarget = resolveSafeWindowsLinkTarget(current, linkTarget, pathApi);
      // 재귀 검사가 끝난 최종 경로로 커서를 옮겨야 다음 상대 링크(`..`)의 기준 디렉터리가 정확하다.
      current = assertSafeWindowsPathChain(nextTarget, io, depth + 1);
    }
  }
  return current;
}

/**
 * 존재하는 가장 가까운 상위 경로까지 실경로(`fs.realpathSync.native`)로 정규화한다.
 * macOS `/var` ↔ `/private/var`나 Windows junction으로 워크스페이스와 대상 파일의 경로 표현이
 * 달라져 `path.relative`가 `../`를 내는 잠금 우회를 막기 위해서다.
 *
 * Windows에서는 `assertSafeWindowsPathChain`으로 상위 경로부터 링크 목적지를 먼저 확인해
 * UNC 원격 공유 조회를 사전에 막는다. 경로 항목 자체가 없을 때(`ENOENT`)만 부모로 올라가며,
 * 끊어진 심볼릭 링크·순환 링크처럼 항목은 존재하지만 실경로 해석에 실패하거나, 일반 파일에
 * 하드 링크(`nlink > 1`)가 있으면 예외를 던져 호출부가 안전 실패(fail-closed)로 차단하게 한다.
 *
 * @param {string} absPath
 * @param {{ pathApi?: typeof path, lstat?: typeof fs.lstatSync, readlink?: typeof fs.readlinkSync, realpath?: typeof fs.realpathSync.native, stat?: typeof fs.statSync }} [io]
 * @returns {string}
 */
export function canonicalizePath(absPath, io = {}) {
  const pathApi = io.pathApi ?? path;
  const lstat = io.lstat ?? fs.lstatSync;
  const realpath = io.realpath ?? fs.realpathSync.native;
  const stat = io.stat ?? fs.statSync;

  const resolved = pathApi.resolve(absPath);
  assertSafeWindowsPathChain(resolved, io);
  /** @type {string[]} */
  const tail = [];
  let current = resolved;
  while (true) {
    try {
      lstat(current);
    } catch (error) {
      const parent = pathApi.dirname(current);
      if (/** @type {NodeJS.ErrnoException} */ (error)?.code !== "ENOENT" || parent === current) {
        throw error;
      }
      const base = pathApi.basename(current);
      if (base === "..") throw error;
      tail.unshift(base);
      current = parent;
      continue;
    }

    const real = realpath(current);
    const info = stat(real);
    if (info.isFile() && info.nlink > 1) {
      throw new Error("편집 대상 파일에 하드 링크가 있습니다.");
    }
    return tail.length === 0 ? real : pathApi.join(real, ...tail);
  }
}

/**
 * POSIX 경로에 `..` 세그먼트가 포함돼 있으면 OS 커널의 순차 해석 순서(심볼릭 링크를 먼저 따라간 뒤
 * `..`로 부모 이동)로 최종 대상 경로를 계산한다. `..`가 없으면 `null`을 돌려준다.
 *
 * @param {string} resolvedRoot 절대 경로로 정리된 저장소 루트
 * @param {string} targetPath 훅이 받은 원본 대상 경로
 * @param {typeof path} pathApi
 * @param {{ pathApi?: typeof path, lstat?: typeof fs.lstatSync, readlink?: typeof fs.readlinkSync, realpath?: typeof fs.realpathSync.native, stat?: typeof fs.statSync }} io
 * @returns {string | null}
 */
function resolveSequentialTarget(resolvedRoot, targetPath, pathApi, io) {
  const splitRe = /\/+/;
  const rawParts = targetPath.split(splitRe);
  if (!rawParts.includes("..")) return null;

  let current;
  /** @type {string[]} */
  let parts;
  if (pathApi.isAbsolute(targetPath)) {
    const parsed = pathApi.parse(targetPath);
    current = parsed.root;
    parts = targetPath
      .slice(parsed.root.length)
      .split(splitRe)
      .filter((part) => part !== "" && part !== ".");
  } else {
    current = resolvedRoot;
    parts = rawParts.filter((part) => part !== "" && part !== ".");
  }

  for (const part of parts) {
    if (part === "..") {
      // POSIX 커널이 `..`를 해석할 때는 직전 디렉터리 심볼릭 링크를 먼저 따라간 뒤 부모로 올라간다.
      current = pathApi.dirname(canonicalizePath(current, io));
    } else {
      current = pathApi.join(current, part);
    }
  }
  return current;
}

/**
 * 저장소 루트와 대상 파일 경로를 논리 경로·최종 실경로·중간 조상 실경로로 정규화해 편집 차단 사유를 판정한다.
 * - Windows에서는 파일시스템 조회 전에 UNC·콜론·끝 점/공백 등 모호한 경로와 링크의 UNC 목적지를 거절한다.
 * - 논리 경로를 먼저 검사해 저장소 안→밖 링크의 우회를 막는다.
 * - 최종 실경로(끊어진 링크·하드 링크 시 fail-closed)와 존재하는 모든 상위 디렉터리 실경로(+ 남은 꼬리)를
 *   저장소 실경로 기준으로 검사해, 루트 별칭과 안→밖 링크가 조합된 우회까지 차단한다.
 * - POSIX에서 대상 경로에 `..`가 포함돼 있으면 OS 순차 해석(링크 먼저 해석 후 `..` 이동) 결과도 함께
 *   검사한다. Windows는 Win32 경로 정규화가 `..`를 먼저 상쇄하므로 `path.resolve` 기준만 적용한다.
 *
 * @param {string} root 저장소 루트 경로
 * @param {string} targetPath 편집 대상 파일 경로(상대·절대 모두 허용)
 * @param {() => string | undefined} getPhase 잠긴 파일을 판정할 때 현재 단계를 불러온다
 * @param {{ pathApi?: typeof path, lstat?: typeof fs.lstatSync, readlink?: typeof fs.readlinkSync, realpath?: typeof fs.realpathSync.native, stat?: typeof fs.statSync }} [io]
 * @returns {string | null}
 */
export function editDenialReasonForFile(root, targetPath, getPhase, io = {}) {
  const pathApi = io.pathApi ?? path;
  const lstat = io.lstat ?? fs.lstatSync;
  const realpath = io.realpath ?? fs.realpathSync.native;
  const windows = pathApi.sep === "\\";

  if (root.includes("\0") || targetPath.includes("\0")) {
    return PATH_UNRESOLVED_REASON;
  }
  if (windows && (isAmbiguousWindowsPath(root) || isAmbiguousWindowsPath(targetPath))) {
    return PATH_UNRESOLVED_REASON;
  }

  const resolvedRoot = pathApi.resolve(root);
  const resolvedTarget = pathApi.resolve(resolvedRoot, targetPath);

  /** @type {Set<string>} */
  const seen = new Set();
  /**
   * @param {string} base
   * @param {string} target
   * @returns {string | null}
   */
  const checkCandidate = (base, target) => {
    const rawRel = pathApi.relative(base, target);
    // Windows에서 다른 드라이브에 있으면 relative()가 절대 경로를 돌려준다(저장소 밖).
    if (pathApi.isAbsolute(rawRel)) return null;
    const rel = rawRel.split(pathApi.sep).join("/");
    if (seen.has(rel)) return null;
    seen.add(rel);
    return editDenialReason(rel, getPhase);
  };

  /**
   * 정리된 절대 경로 후보 하나에 대해 논리 경로·최종 실경로·상위 조상 실경로를 모두 검사한다.
   *
   * @param {string} candidateTarget
   * @param {string} realRoot
   * @returns {string | null}
   */
  const inspectResolvedTarget = (candidateTarget, realRoot) => {
    const logicalReason = checkCandidate(resolvedRoot, candidateTarget);
    if (logicalReason !== null) return logicalReason;

    let realTarget;
    try {
      realTarget = canonicalizePath(candidateTarget, io);
    } catch {
      return PATH_UNRESOLVED_REASON;
    }

    const realReason = checkCandidate(realRoot, realTarget);
    if (realReason !== null) return realReason;

    // 루트 별칭(<alias>/game/assets/link-outside/a.meta)처럼 최종 실경로가 저장소 밖으로
    // 다시 빠져나가는 조합도 잡기 위해, 각 상위 디렉터리의 실경로에 남은 꼬리를 붙여 검사한다.
    // 아직 생성되지 않은 디렉터리(ENOENT)만 건너뛰며, 권한·I/O·링크 해석 오류는 fail-closed로 차단한다.
    /** @type {string[]} */
    const tail = [];
    let cursor = candidateTarget;
    while (true) {
      const parent = pathApi.dirname(cursor);
      if (parent === cursor) break;
      tail.unshift(pathApi.basename(cursor));
      cursor = parent;

      try {
        lstat(cursor);
      } catch (error) {
        if (/** @type {NodeJS.ErrnoException} */ (error)?.code === "ENOENT") continue;
        return PATH_UNRESOLVED_REASON;
      }

      let realAncestor;
      try {
        realAncestor = realpath(cursor);
      } catch {
        return PATH_UNRESOLVED_REASON;
      }

      const hybridReason = checkCandidate(realRoot, pathApi.join(realAncestor, ...tail));
      if (hybridReason !== null) return hybridReason;
    }

    return null;
  };

  // 논리 경로는 파일시스템 조회 없이 즉시 판정 가능하므로(상태 파일 누락·손상·빠른 차단) 먼저 본다.
  const firstLogicalReason = checkCandidate(resolvedRoot, resolvedTarget);
  if (firstLogicalReason !== null) return firstLogicalReason;

  let realRoot;
  try {
    realRoot = canonicalizePath(resolvedRoot, io);
  } catch {
    return PATH_UNRESOLVED_REASON;
  }

  const primaryReason = inspectResolvedTarget(resolvedTarget, realRoot);
  if (primaryReason !== null) return primaryReason;

  // Windows는 Win32 경로 정규화가 `..`를 먼저 상쇄하므로 POSIX에서만 OS 순차 해석을 추가 검사한다.
  if (!windows) {
    let sequentialTarget;
    try {
      sequentialTarget = resolveSequentialTarget(resolvedRoot, targetPath, pathApi, io);
    } catch {
      return PATH_UNRESOLVED_REASON;
    }
    if (sequentialTarget !== null && sequentialTarget !== resolvedTarget) {
      return inspectResolvedTarget(sequentialTarget, realRoot);
    }
  }

  return null;
}

function allow() {
  // 결정을 내리지 않고 통과 → 일반 권한 플로우를 따른다.
  process.exit(0);
}

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    })
  );
  process.exit(0);
}

function readStdin() {
  return new Promise((resolve) => {
    let d = "";
    process.stdin.on("data", (c) => (d += c));
    process.stdin.on("end", () => resolve(d));
  });
}

async function main() {
  const raw = await readStdin();

  let filePath;
  try {
    filePath = JSON.parse(raw)?.tool_input?.file_path;
  } catch {
    // 입력을 못 읽으면 게이트 판단 불가 → fail-closed (조용한 우회보다 안전)
    deny("⛔ [GATE] hook 입력 파싱 실패. 게이트 판단 불가로 차단합니다.");
  }

  if (typeof filePath !== "string" || filePath === "") {
    deny("⛔ [GATE] 편집 대상 파일 경로를 확인할 수 없어 차단합니다.");
  }

  const reason = editDenialReasonForFile(ROOT, filePath, loadPhase);
  if (reason !== null) deny(reason);
  allow();
}

function loadPhase() {
  try {
    assertSafeWindowsPathChain(STATE_PATH);
  } catch {
    deny("⛔ [GATE] workflow-state.json 경로를 안전하게 확인할 수 없어 차단합니다.");
  }
  if (!fs.existsSync(STATE_PATH)) {
    deny("⛔ [GATE] workflow-state.json 없음. `workflow.mjs start <feature>`부터 시작하세요.");
  }
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"))?.phase;
  } catch {
    deny("⛔ [GATE] workflow-state.json 파싱 실패로 차단합니다.");
  }
}

// Codex는 판정 함수만 가져다 쓴다. Claude 훅으로 실행할 때만 표준 입력을 읽는다.
function isDirectExecution() {
  const entryFile = process.argv[1];
  if (!entryFile || entryFile === "-") return false;

  // Node가 코드를 인자로 받으면 argv[1]도 실행 파일이 아닌 사용자 인자다.
  const codeInArguments = process.execArgv.some((argument) =>
    /^(?:--(?:eval|print)(?:=|$)|-[ep]+$)/.test(argument)
  );
  if (codeInArguments) return false;

  const hookFile = fileURLToPath(import.meta.url);
  if (path.relative(hookFile, entryFile) === "") return true;

  try {
    // Node 설정에 따라 모듈 URL과 실행 인자에 링크 이름이 남을 수 있다.
    return path.relative(fs.realpathSync.native(hookFile), fs.realpathSync.native(entryFile)) === "";
  } catch {
    // 표준 입력이나 eval에서 가져오면 실행 인자가 파일 경로일 필요가 없다.
    return false;
  }
}

if (isDirectExecution()) await main();
