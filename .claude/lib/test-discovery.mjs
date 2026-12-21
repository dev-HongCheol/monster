// @ts-check
/**
 * 기능 슬러그(`feature`)에 대응하는 테스트 파일을 `tests/` 하위에서 재귀 탐색하는 모듈.
 *
 * `.claude/workflow.mjs`의 `ready-impl`과 테스트(`TestsFolderRefactor.test.ts`)가 이 모듈 하나를
 * 함께 import해 판정 사본이 갈라지지 않게 한다.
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

/** 재귀 탐색에서 제외하는 비-테스트·도우미 폴더명. */
const SKIP_DIRS = new Set(['helpers', 'fixtures', 'node_modules']);

/** `tests/` 기준 최대 탐색 깊이 (`tests/game/spell/<Feature>.test.ts`는 깊이 2). */
const MAX_SCAN_DEPTH = 4;

/**
 * @typedef {| { kind: 'found'; path: string; rel: string }
 *   | { kind: 'missing'; expectedRel: string }
 *   | { kind: 'ambiguous'; matches: string[] }
 *   | { kind: 'invalid'; rel: string; reason: string }} FeatureTestResolution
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
 * `root/tests/` 아래 영역·도메인 폴더에서 `<PascalFeature>.test.ts`를 재귀 탐색한다.
 * 루트 직계 파일, 숨김 폴더(`.`), `SKIP_DIRS`, 대소문자 불일치는 무시한다.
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
  const testsDir = path.join(root, 'tests');

  /** @type {string} */
  let realRoot;
  try {
    realRoot = fs.realpathSync.native(root);
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ENOENT') return { kind: 'missing', expectedRel };
    return {
      kind: 'invalid',
      rel: 'tests',
      reason: `허용되지 않는 테스트 경로다(저장소 루트 실제 경로 확인 실패: ${code})`,
    };
  }

  /** @type {fs.Stats} */
  let testsStat;
  try {
    testsStat = fs.lstatSync(testsDir);
  } catch (err) {
    const code = errorCode(err);
    if (code === 'ENOENT') return { kind: 'missing', expectedRel };
    return {
      kind: 'invalid',
      rel: 'tests',
      reason: `허용되지 않는 테스트 경로다(tests/ 상태 확인 실패: ${code})`,
    };
  }
  if (testsStat.isSymbolicLink() || !testsStat.isDirectory()) {
    return {
      kind: 'invalid',
      rel: 'tests',
      reason: '허용되지 않는 테스트 경로다(tests/가 일반 디렉터리가 아니거나 링크다)',
    };
  }

  /** @type {string} */
  let realTestsDir;
  /** @type {fs.Dirent[]} */
  let topEntries;
  try {
    realTestsDir = fs.realpathSync.native(testsDir);
    if (!isInsideDir(realRoot, realTestsDir)) {
      return {
        kind: 'invalid',
        rel: 'tests',
        reason: '허용되지 않는 테스트 경로다(저장소 루트 외부 tests/ 참조)',
      };
    }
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
        /** @type {string} */
        let realCandidate;
        try {
          realCandidate = fs.realpathSync.native(fullPath);
        } catch {
          invalidFound = {
            kind: 'invalid',
            rel,
            reason: `허용되지 않는 테스트 경로다(실제 경로 확인 실패): ${rel}`,
          };
          return;
        }
        if (!isInsideDir(realTestsDir, realCandidate)) {
          invalidFound = {
            kind: 'invalid',
            rel,
            reason: `허용되지 않는 테스트 경로다(tests/ 외부 경로 참조): ${rel}`,
          };
          return;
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
        !SKIP_DIRS.has(entry.name)
      ) {
        scan(fullPath, depth + 1);
      }
    }
  };

  topEntries.sort((a, b) => compareCodePoints(a.name, b.name));
  for (const entry of topEntries) {
    if (invalidFound !== null) break;
    if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) {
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
