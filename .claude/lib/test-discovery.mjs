// @ts-check
/**
 * 기능 슬러그(`feature`)에 대응하는 테스트 파일을 `tests/` 하위에서 재귀 탐색하는 모듈.
 *
 * `.claude/workflow.mjs`의 `ready-impl`과 테스트(`TestsFolderRefactor.test.ts`)가 이 모듈 하나를
 * 함께 import해 판정 사본이 갈라지지 않게 한다. `planReadyImplTarget`이 인자·상태에 따라
 * `skip`·`auto`·`explicit`·`invalid`를 순수 판정하고, `resolveExplicitTest`와 `resolveFeatureTest`가
 * `verifyTestsDir`·`verifyTestFile`로 동일한 디렉터리·링크·읽기 권한 경계를 공유한다.
 *
 * 보안 경계:
 * - 파일 시스템을 건드리기 전에 `validateFeatureSlug`로 `feature` 슬러그 원문을 화이트리스트 검사해
 *   경로 구분자(`/`, `\`), 상위 경로(`..`), 셸 메타문자, 공백·제어문자를 조기 차단한다.
 * - `tests/` 디렉터리 자체도 `lstatSync`와 `realpathSync.native`로 링크·정션 및 저장소 루트 탈출 여부를
 *   검사하고, 하위 탐색에서 `readdirSync` 등 읽기 오류가 나면 건너뛰지 않고 `invalid`로 닫는다.
 * - 탐색 시 `Dirent.isFile()`·`Dirent.isDirectory()`로 심볼릭 링크를 건너뛰고, 매칭 파일은
 *   `realpathSync.native`로 `tests/` 실제 하위 경계 안에 있는지 재검증한다.
 * - 반환 직전 POSIX 상대 경로를 `validateVitestArgs`에 통과시켜 `shell: true` 실행 안전성을 확인한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { validateVitestArgs } from './vitest-compact.mjs';

/** 허용하는 feature 슬러그 패턴 (경로 구분자·메타문자·공백 차단). */
export const SAFE_FEATURE_SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** 허용하는 `tests/` 최상위 영역 폴더 (닫힌 집합). */
export const ALLOWED_TEST_AREAS = new Set(['docs', 'game', 'tools', 'workflow']);

/** `tests/game/<도메인>/` 도메인 폴더명 패턴 (`code-conventions.md`와 단일 기준). */
export const GAME_DOMAIN_RE = /^[a-z][a-z0-9-]*$/;

/** 재귀 탐색·명시 경로에서 제외하는 비-테스트·도우미 폴더명(소문자 기준). */
const SKIP_DIRS = new Set(['helpers', 'fixtures', 'node_modules']);

/** `tests/` 기준 최대 탐색 깊이 (`tests/game/spell/<Feature>.test.ts`는 깊이 2). */
const MAX_SCAN_DEPTH = 4;

/**
 * 예약 폴더명인지 대소문자 무관으로 판별한다.
 * @param {string} name
 * @returns {boolean}
 */
function isReservedDir(name) {
  return SKIP_DIRS.has(name.toLowerCase());
}

/**
 * @typedef {| { kind: 'found'; path: string; rel: string }
 *   | { kind: 'missing'; expectedRel: string }
 *   | { kind: 'ambiguous'; matches: string[] }
 *   | { kind: 'invalid'; rel: string; reason: string }} FeatureTestResolution
 * @typedef {| { ok: true; rel: string; dirs: string[]; fileName: string }
 *   | { ok: false; rel: string; reason: string }} ExplicitTestPathCheck
 * @typedef {| { kind: 'skip' }
 *   | { kind: 'auto'; feature: string }
 *   | { kind: 'explicit'; rel: string }
 *   | { kind: 'invalid'; rel?: string; reason: string; usage?: true }} ReadyImplPlan
 */

/**
 * 코드포인트 기준 문자열 비교 (로케일 무관 결정적 정렬).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareCodePoints(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * kebab-case / snake_case 슬러그를 PascalCase로 변환한다.
 * @param {string} slug
 * @returns {string}
 */
export function toPascal(slug) {
  return String(slug)
    .split(/[-_]/)
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1))
    .join('');
}

/**
 * `candidate`의 실제 경로가 `realTestsDir` 하위인지 확인한다.
 * Windows 경로 대소문자 차이는 비교 시 소문자로 정규화한다.
 *
 * @param {string} realTestsDir
 * @param {string} realCandidate
 * @returns {boolean}
 */
function isInsideDir(realTestsDir, realCandidate) {
  const base = process.platform === 'win32' ? realTestsDir.toLowerCase() : realTestsDir;
  const target = process.platform === 'win32' ? realCandidate.toLowerCase() : realCandidate;
  const rel = path.relative(base, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * 예외 객체에서 Node.js 시스템 에러 코드(`ENOENT`, `EACCES` 등)를 꺼낸다.
 * @param {unknown} err
 * @returns {string}
 */
function errorCode(err) {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return 'UNKNOWN';
}

/**
 * `realRoot` 기준 `realTarget`의 POSIX 상대 경로를 반환한다.
 * prefix가 플랫폼 규칙(Windows는 소문자 비교)에 맞지 않거나 외부면 `null`을 반환한다.
 *
 * @param {string} realRoot
 * @param {string} realTarget
 * @returns {string | null}
 */
function relativeFromRealRoot(realRoot, realTarget) {
  if (!isInsideDir(realRoot, realTarget)) return null;
  const prefix = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
  const matches =
    process.platform === 'win32'
      ? realTarget.toLowerCase().startsWith(prefix.toLowerCase())
      : realTarget.startsWith(prefix);
  if (!matches) return null;
  return realTarget.slice(prefix.length).split(path.sep).join('/');
}

/**
 * `root`와 `root/tests`의 존재·타입·링크 여부·경계·대소문자 일치를 공통 검증한다.
 * `lstatSync` 성공 뒤 `realpathSync.native` 실패는 경합·비정상 경로로 간주해 `invalid`로 닫는다.
 *
 * @param {string} root
 * @param {string} expectedRel
 * @returns {| { ok: true; realRoot: string; testsDir: string; realTestsDir: string }
 *   | { ok: false; resolution: FeatureTestResolution }}
 */
function verifyTestsDir(root, expectedRel) {
  const testsDir = path.join(root, 'tests');

  /** @type {string} */
  let realRoot;
  try {
    realRoot = fs.realpathSync.native(root);
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ENOENT') {
      return { ok: false, resolution: { kind: 'missing', expectedRel } };
    }
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel: 'tests',
        reason: `허용되지 않는 테스트 경로다(저장소 루트 실제 경로 확인 실패: ${code})`,
      },
    };
  }

  /** @type {fs.Stats} */
  let testsStat;
  try {
    testsStat = fs.lstatSync(testsDir);
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ENOENT') {
      return { ok: false, resolution: { kind: 'missing', expectedRel } };
    }
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel: 'tests',
        reason: `허용되지 않는 테스트 경로다(tests/ 상태 확인 실패: ${code})`,
      },
    };
  }
  if (testsStat.isSymbolicLink() || !testsStat.isDirectory()) {
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel: 'tests',
        reason: '허용되지 않는 테스트 경로다(tests/가 일반 디렉터리가 아니거나 링크다)',
      },
    };
  }

  /** @type {string} */
  let realTestsDir;
  try {
    realTestsDir = fs.realpathSync.native(testsDir);
  } catch (err) {
    const code = errorCode(err);
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel: 'tests',
        reason: `허용되지 않는 테스트 경로다(tests/ 실제 경로 확인 실패: ${code})`,
      },
    };
  }
  if (!isInsideDir(realRoot, realTestsDir)) {
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel: 'tests',
        reason: '허용되지 않는 테스트 경로다(저장소 루트 외부 tests/ 참조)',
      },
    };
  }
  const actualTestsRel = relativeFromRealRoot(realRoot, realTestsDir);
  if (actualTestsRel === null) {
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel: 'tests',
        reason: '허용되지 않는 테스트 경로다(tests/ 상대 경로 확인 실패)',
      },
    };
  }
  if (actualTestsRel !== 'tests') {
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel: expectedRel,
        reason: `테스트 경로의 대소문자가 실제 디렉터리와 다릅니다(실제: ${actualTestsRel}): ${expectedRel}`,
      },
    };
  }

  return { ok: true, realRoot, testsDir, realTestsDir };
}

/**
 * `feature` 슬러그 원문이 안전한 단일 식별자인지 파일 시스템 접근 전에 검사한다.
 * `ready-impl`이 QA 문서 경로 등을 조립하기 전에도 같은 함수를 호출할 수 있게 분리했다.
 *
 * @param {unknown} feature
 * @returns {{ ok: true; feature: string } | { ok: false; rel: string; reason: string }}
 */
export function validateFeatureSlug(feature) {
  if (typeof feature !== 'string' || !SAFE_FEATURE_SLUG_RE.test(feature)) {
    const label = typeof feature === 'string' ? feature : String(feature);
    return {
      ok: false,
      rel: `tests/<영역>/${label}.test.ts`,
      reason: `허용되지 않는 테스트 경로다(feature 슬러그는 영문·숫자·하이픈·밑줄만 가능): ${label}`,
    };
  }
  return { ok: true, feature };
}

/**
 * 명시적으로 지정한 테스트 파일 경로가 4영역·게임 도메인·깊이·예약/숨김 폴더 규칙을
 * 지키는지 파일 시스템 접근 없이 순수 검증한다.
 *
 * @param {unknown} rawTarget
 * @returns {ExplicitTestPathCheck}
 */
export function validateExplicitTestPath(rawTarget) {
  if (typeof rawTarget !== 'string') {
    const label = String(rawTarget ?? '');
    return {
      ok: false,
      rel: label,
      reason: `허용되지 않는 테스트 경로다(문자열 경로 필요): ${label}`,
    };
  }
  const checked = validateVitestArgs([rawTarget]);
  if (!checked.ok) {
    return { ok: false, rel: rawTarget, reason: checked.reason };
  }

  const segments = rawTarget.split('/');
  const area = segments[1];
  const dirs = segments.slice(1, -1);
  const fileName = segments[segments.length - 1];

  if (!ALLOWED_TEST_AREAS.has(area)) {
    return {
      ok: false,
      rel: rawTarget,
      reason: `허용되지 않는 테스트 영역입니다(docs·game·tools·workflow만 허용): ${rawTarget}`,
    };
  }
  if (area === 'game') {
    const domain = segments[2];
    if (segments.length !== 4 || !GAME_DOMAIN_RE.test(domain) || isReservedDir(domain)) {
      return {
        ok: false,
        rel: rawTarget,
        reason: `게임 테스트는 tests/game/<도메인>/<파일>.test.ts 1단계 구조만 허용됩니다: ${rawTarget}`,
      };
    }
  } else if (dirs.length > MAX_SCAN_DEPTH) {
    return {
      ok: false,
      rel: rawTarget,
      reason: `테스트 경로 깊이가 최대(${MAX_SCAN_DEPTH})를 초과했습니다: ${rawTarget}`,
    };
  }

  if (dirs.some((d) => d.startsWith('.') || isReservedDir(d))) {
    return {
      ok: false,
      rel: rawTarget,
      reason: `숨김 폴더 또는 예약 폴더(helpers·fixtures·node_modules) 아래 테스트는 허용되지 않습니다: ${rawTarget}`,
    };
  }
  if (fileName.startsWith('.')) {
    return {
      ok: false,
      rel: rawTarget,
      reason: `숨김 파일 또는 점(.)으로 시작하는 테스트 파일명은 허용되지 않습니다: ${rawTarget}`,
    };
  }

  return { ok: true, rel: rawTarget, dirs, fileName };
}

/**
 * `ready-impl` 인자와 상태를 기반으로 실행 대상 계획을 순수 판정한다.
 *
 * @param {{ args: unknown[]; feature: unknown; testSkipped: boolean }} input
 * @returns {ReadyImplPlan}
 */
export function planReadyImplTarget({ args, feature, testSkipped }) {
  const slugCheck = validateFeatureSlug(feature);
  if (!slugCheck.ok) {
    return { kind: 'invalid', rel: slugCheck.rel, reason: slugCheck.reason };
  }
  if (args.length > 1) {
    return {
      kind: 'invalid',
      usage: true,
      reason:
        '사용법: pnpm wf ready-impl [tests/<영역>/.../<파일>.test.ts] (테스트 파일은 최대 1개만 지정할 수 있습니다)',
    };
  }
  if (testSkipped && args.length > 0) {
    return {
      kind: 'invalid',
      reason:
        'test_skipped=true 상태에서는 테스트 파일 경로를 지정할 수 없습니다. 생략을 유지하려면 인자 없이 실행하세요.',
    };
  }
  if (testSkipped && args.length === 0) {
    return { kind: 'skip' };
  }
  if (args.length === 0) {
    return { kind: 'auto', feature: slugCheck.feature };
  }
  const explicit = validateExplicitTestPath(args[0]);
  if (!explicit.ok) {
    return { kind: 'invalid', rel: explicit.rel, reason: explicit.reason };
  }
  return { kind: 'explicit', rel: explicit.rel };
}

/**
 * 대상 파일이 심볼릭 링크·비일반 파일·하드 링크(`nlink !== 1`)·경계 탈출·읽기 불가인지 검증한다.
 *
 * @param {string} fullPath
 * @param {string} rel
 * @param {string} realRoot
 * @param {string} realTestsDir
 * @param {{ checkCase: boolean }} opts
 * @returns {{ ok: true } | { ok: false; resolution: FeatureTestResolution }}
 */
function verifyTestFile(fullPath, rel, realRoot, realTestsDir, opts) {
  /** @type {fs.Stats} */
  let fileStat;
  try {
    fileStat = fs.lstatSync(fullPath);
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ENOENT') {
      return { ok: false, resolution: { kind: 'missing', expectedRel: rel } };
    }
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel,
        reason: `허용되지 않는 테스트 경로다(파일 상태 확인 실패: ${code}): ${rel}`,
      },
    };
  }
  if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel,
        reason: `허용되지 않는 테스트 경로다(일반 파일이 아니거나 링크다): ${rel}`,
      },
    };
  }
  if (fileStat.nlink !== 1) {
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel,
        reason: `허용되지 않는 테스트 경로다(하드 링크된 파일은 허용되지 않는다): ${rel}`,
      },
    };
  }

  /** @type {string} */
  let realCandidate;
  try {
    realCandidate = fs.realpathSync.native(fullPath);
  } catch (err) {
    const code = errorCode(err);
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel,
        reason: `허용되지 않는 테스트 경로다(실제 경로 확인 실패: ${code}): ${rel}`,
      },
    };
  }
  if (!isInsideDir(realTestsDir, realCandidate)) {
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel,
        reason: `허용되지 않는 테스트 경로다(tests/ 외부 경로 참조): ${rel}`,
      },
    };
  }
  if (opts.checkCase) {
    const actualRel = relativeFromRealRoot(realRoot, realCandidate);
    if (actualRel === null) {
      return {
        ok: false,
        resolution: {
          kind: 'invalid',
          rel,
          reason: `허용되지 않는 테스트 경로다(상대 경로 확인 실패): ${rel}`,
        },
      };
    }
    if (actualRel !== rel) {
      return {
        ok: false,
        resolution: {
          kind: 'invalid',
          rel,
          reason: `테스트 경로의 대소문자가 실제 파일과 다릅니다(실제: ${actualRel}): ${rel}`,
        },
      };
    }
  }

  // Windows의 `fs.accessSync(..., R_OK)`는 파일 속성만 확인하고 읽기 ACL을 검사하지 않으므로,
  // 실제 읽기 모드로 열어 본문 읽기 가능 여부를 검증한 뒤 반드시 닫는다.
  const openFlags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0);
  /** @type {number | null} */
  let fd = null;
  try {
    fd = fs.openSync(fullPath, openFlags);
  } catch (err) {
    const code = errorCode(err);
    return {
      ok: false,
      resolution: {
        kind: 'invalid',
        rel,
        reason: `허용되지 않는 테스트 경로다(파일 읽기 권한 없음: ${code}): ${rel}`,
      },
    };
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // 닫기 실패는 상위 검증 결과를 덮지 않는다.
      }
    }
  }

  return { ok: true };
}

/**
 * 명시적으로 지정한 기존 소유 테스트 파일 경로의 구조·보안 경계·실경로·대소문자·읽기 권한을 검증한다.
 *
 * @param {string} root
 * @param {unknown} rawTarget
 * @returns {FeatureTestResolution}
 */
export function resolveExplicitTest(root, rawTarget) {
  const checked = validateExplicitTestPath(rawTarget);
  if (!checked.ok) {
    return { kind: 'invalid', rel: checked.rel, reason: checked.reason };
  }

  const rootCheck = verifyTestsDir(root, checked.rel);
  if (!rootCheck.ok) {
    return rootCheck.resolution;
  }

  let cur = rootCheck.testsDir;
  for (const seg of checked.dirs) {
    cur = path.join(cur, seg);
    /** @type {fs.Stats} */
    let stat;
    try {
      stat = fs.lstatSync(cur);
    } catch (err) {
      const code = errorCode(err);
      if (code === 'ENOENT') {
        return { kind: 'missing', expectedRel: checked.rel };
      }
      return {
        kind: 'invalid',
        rel: checked.rel,
        reason: `허용되지 않는 테스트 경로다(디렉터리 상태 확인 실패: ${code}): ${checked.rel}`,
      };
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      return {
        kind: 'invalid',
        rel: checked.rel,
        reason: `허용되지 않는 테스트 경로다(중간 경로가 일반 디렉터리가 아니거나 링크다): ${checked.rel}`,
      };
    }
  }

  const fullPath = path.join(cur, checked.fileName);
  const fileCheck = verifyTestFile(
    fullPath,
    checked.rel,
    rootCheck.realRoot,
    rootCheck.realTestsDir,
    {
      checkCase: true,
    },
  );
  if (!fileCheck.ok) {
    return fileCheck.resolution;
  }

  return { kind: 'found', path: fullPath, rel: checked.rel };
}

/**
 * `root/tests/` 아래 영역·도메인 폴더에서 `<PascalFeature>.test.ts`를 재귀 탐색한다.
 * 루트 직계 파일, 숨김 폴더(`.`), `SKIP_DIRS`(대소문자 무관), 대소문자 불일치는 무시한다.
 *
 * @param {string} root
 * @param {unknown} feature
 * @returns {FeatureTestResolution}
 */
export function resolveFeatureTest(root, feature) {
  const slugCheck = validateFeatureSlug(feature);
  if (!slugCheck.ok) {
    return {
      kind: 'invalid',
      rel: slugCheck.rel,
      reason: slugCheck.reason,
    };
  }

  const targetName = `${toPascal(slugCheck.feature)}.test.ts`;
  const expectedRel = `tests/<영역>/${targetName}`;
  const rootCheck = verifyTestsDir(root, expectedRel);
  if (!rootCheck.ok) {
    return rootCheck.resolution;
  }

  const { realRoot, testsDir, realTestsDir } = rootCheck;

  /** @type {fs.Dirent[]} */
  let topEntries;
  try {
    topEntries = fs.readdirSync(testsDir, { withFileTypes: true });
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ENOENT') return { kind: 'missing', expectedRel };
    return {
      kind: 'invalid',
      rel: 'tests',
      reason: `허용되지 않는 테스트 경로다(tests/ 디렉터리를 읽을 수 없음: ${code})`,
    };
  }

  /** @type {Array<{ path: string; rel: string }>} */
  const matches = [];
  /** @type {{ kind: 'invalid'; rel: string; reason: string } | null} */
  let invalidFound = null;

  /**
   * @param {string} dirPath
   * @param {number} depth
   */
  const scan = (dirPath, depth) => {
    /** @type {fs.Dirent[]} */
    let entries;
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch (err) {
      const dirRel = path.relative(root, dirPath).split(path.sep).join('/');
      invalidFound = {
        kind: 'invalid',
        rel: dirRel,
        reason: `테스트 디렉터리를 읽을 수 없어 중복 여부를 확인할 수 없습니다(${errorCode(err)}): ${dirRel}`,
      };
      return;
    }
    entries.sort((a, b) => compareCodePoints(a.name, b.name));

    for (const entry of entries) {
      if (invalidFound !== null) return;
      const fullPath = path.join(dirPath, entry.name);

      if (entry.isFile() && entry.name === targetName) {
        const rel = path.relative(root, fullPath).split(path.sep).join('/');
        const fileCheck = verifyTestFile(fullPath, rel, realRoot, realTestsDir, {
          checkCase: false,
        });
        if (!fileCheck.ok) {
          if (fileCheck.resolution.kind === 'invalid') {
            invalidFound = fileCheck.resolution;
            return;
          }
          continue;
        }
        const checked = validateVitestArgs([rel]);
        if (!checked.ok) {
          invalidFound = {
            kind: 'invalid',
            rel,
            reason: checked.reason,
          };
          return;
        }
        matches.push({ path: fullPath, rel });
        continue;
      }

      if (
        entry.isDirectory() &&
        depth < MAX_SCAN_DEPTH &&
        !entry.name.startsWith('.') &&
        !isReservedDir(entry.name)
      ) {
        scan(fullPath, depth + 1);
      }
    }
  };

  topEntries.sort((a, b) => compareCodePoints(a.name, b.name));
  for (const entry of topEntries) {
    if (invalidFound !== null) break;
    if (!entry.isDirectory() || entry.name.startsWith('.') || isReservedDir(entry.name)) {
      continue;
    }
    scan(path.join(testsDir, entry.name), 1);
  }

  if (invalidFound !== null) return invalidFound;
  if (matches.length === 0) return { kind: 'missing', expectedRel };
  if (matches.length === 1) return { kind: 'found', path: matches[0].path, rel: matches[0].rel };

  return {
    kind: 'ambiguous',
    matches: matches.map((m) => m.rel).sort(compareCodePoints),
  };
}
