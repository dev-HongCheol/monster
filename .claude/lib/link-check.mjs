// @ts-check
/**
 * 마크다운 링크·앵커 및 레포 문서 회귀 규칙을 검사하는 순수 로직 — 디스크와 git을 호출하지 않는다.
 *
 * `wf check-links`가 vitest 없이 직접 실행하고, `tests/docs/DocLinks.test.ts`와
 * `tests/docs/helpers/CanonRef.ts`도 이 모듈 한 벌을 함께 import해 단일 진실을 유지한다.
 */

import path from 'node:path';

/**
 * 검사 대상 문서 하나 — 레포 루트 기준 상대 경로(구분자는 `/`)와 본문.
 * @typedef {{ path: string, content: string }} DocFile
 */

/**
 * 본문에서 뽑아낸 링크 하나. `target`은 원문 그대로라 앵커가 붙어 있을 수 있다.
 * @typedef {{ line: number, target: string }} MarkdownLink
 */

/**
 * 깨진 이유 — 가리키는 파일이 없거나(`missing-file`), 파일은 있는데 그 앵커가 없다(`missing-anchor`).
 * @typedef {'missing-file' | 'missing-anchor'} BrokenReason
 */

/**
 * 깨진 링크 한 건. 사람이 바로 찾아갈 수 있게 파일과 줄 번호를 함께 든다.
 * @typedef {{ file: string, line: number, target: string, reason: BrokenReason }} BrokenLink
 */

/** 정본 5층 경로 범위. 이 범위의 문서는 `sessions/`·`decisions/`로 역참조 링크를 걸 수 없다. */
export const CANON_SCOPE =
  /^(?:docs\/(?:design\/spec|development\/spec|planning|development\/workflow|development\/templates)\/)/;

/** 코드 펜스를 여닫는 줄 — 백틱이나 물결 셋 이상으로 시작한다. */
const FENCE = /^\s*(?:```|~~~)/;

/** 마크다운 인라인 링크. 이미지(`!`)도 받는다 — 가리키는 파일이 없으면 렌더가 깨지는 것은 같다. */
const INLINE_LINK = /!?\[[^\]\n]*\]\(\s*<?([^)>\s]+)>?(?:\s+"[^"]*")?\s*\)/g;

/** 슬러그에서 살아남는 문자 — 유니코드 글자·숫자와 밑줄·하이픈·공백뿐이다. */
const SLUG_KEEP = /[^\p{L}\p{N}_\-\s]/gu;

/**
 * 제목 텍스트에서 벗겨 내는 인라인 표기 — 굵게·취소선의 기호들.
 * 밑줄(`_`)은 GitHub가 슬러그에 그대로 남기므로 제거하지 않는다.
 */
const EMPHASIS = /[*~]{1,3}/g;

/** 검사 대상이 아닌 주소 — 레포 밖이라 존재를 확인할 방법이 없다. */
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * 줄 끝을 LF로 맞춘다. CRLF·CR이 섞여 있어도 제목 정규식과 줄 번호 계산이 어긋나지 않게 한다.
 *
 * @param {string} text 원문
 * @returns {string}
 */
export function normalizeEol(text) {
  return text.replace(/\r\n?/g, '\n');
}

/**
 * 코드 펜스 안쪽을 빈 줄로 만든다. 줄 번호를 보존하기 위해 줄 수는 그대로 둔다.
 *
 * @param {string} markdown 원문
 * @returns {string}
 */
export function blankFences(markdown) {
  let inFence = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (FENCE.test(line)) {
        inFence = !inFence;
        return '';
      }
      return inFence ? '' : line;
    })
    .join('\n');
}

/**
 * 인라인 코드 스팬(`` `…` ``) 안을 같은 길이의 공백으로 덮는다.
 * 정규식 `index`가 UTF-16 단위이므로 코드포인트 스프레드 대신 `split('')`로 좌표를 맞춘다.
 *
 * @param {string} text 본문
 * @returns {string}
 */
function blankInlineCode(text) {
  return text
    .split('\n')
    .map((line) => {
      const runs = [...line.matchAll(/`+/g)];
      const chars = line.split('');
      for (let i = 0; i < runs.length - 1; i++) {
        const open = runs[i];
        const close = runs.find((r, j) => j > i && r[0].length === open[0].length);
        if (!close) continue;
        const from = (open.index ?? 0) + open[0].length;
        const to = close.index ?? 0;
        for (let k = from; k < to; k++) chars[k] = ' ';
        i = runs.indexOf(close);
      }
      return chars.join('');
    })
    .join('\n');
}

/**
 * 문서에서 코드로 적힌 부분을 공백으로 덮는다(줄 끝 정규화 → 펜스 → 인라인 스팬).
 * 규칙을 설명하려고 본문에 적은 예시가 위반으로 오탐되는 것을 막는다(F92).
 *
 * @param {string} markdown 문서 본문
 * @returns {string}
 */
export function scrubCode(markdown) {
  return blankInlineCode(blankFences(normalizeEol(markdown)));
}

/**
 * 본문에서 마크다운 인라인 링크를 순서대로 뽑는다.
 *
 * @param {string} markdown 문서 본문
 * @returns {MarkdownLink[]}
 */
export function extractLinks(markdown) {
  const scrubbed = scrubCode(markdown);
  /** @type {MarkdownLink[]} */
  const links = [];
  for (const m of scrubbed.matchAll(INLINE_LINK)) {
    const before = scrubbed.slice(0, m.index ?? 0);
    links.push({ line: before.split('\n').length, target: m[1] });
  }
  return links;
}

/**
 * 제목 텍스트를 GitHub 앵커 슬러그로 바꾼다.
 * 구두점을 지우되 그 자리의 공백을 합치지 않는다(`8. 전투 · 마법` → `8-전투--마법`).
 *
 * @param {string} heading `#` 기호를 뗀 제목 텍스트
 * @returns {string}
 */
export function slugifyHeading(heading) {
  return heading
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(EMPHASIS, '')
    .trim()
    .toLowerCase()
    .replace(SLUG_KEEP, '')
    .replace(/\s/g, '-');
}

/**
 * 문서가 제공하는 앵커를 제목 순서대로 모은다. 중복 슬러그는 `-1`·`-2`를 붙인다.
 *
 * @param {string} markdown 문서 본문
 * @returns {string[]}
 */
export function collectAnchors(markdown) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  /** @type {string[]} */
  const anchors = [];
  for (const line of blankFences(normalizeEol(markdown)).split('\n')) {
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (!m) continue;
    const base = slugifyHeading(m[2]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    anchors.push(n === 0 ? base : `${base}-${n}`);
  }
  return anchors;
}

/**
 * 퍼센트 인코딩을 되돌린다. 잘못 인코딩된 값은 원문 그대로 쓴다.
 *
 * @param {string} value
 * @returns {string}
 */
function decodePart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * 링크 대상을 레포 루트 기준 경로와 앵커로 푼다. 외부 링크 등 검사 대상이 아니면 `null`.
 * `path.posix`만 사용하고 역슬래시·앞 슬래시는 교정하지 않아 GitHub 404를 그대로 검출한다.
 *
 * @param {string} fromPath 링크를 담은 문서의 레포 상대 경로
 * @param {string} target 원문 그대로의 링크 대상
 * @returns {{ path: string, anchor: string } | null}
 */
export function resolveTarget(fromPath, target) {
  if (EXTERNAL.test(target)) return null;

  const hash = target.indexOf('#');
  const rawPath = hash < 0 ? target : target.slice(0, hash);
  const rawAnchor = hash < 0 ? '' : target.slice(hash + 1);
  const anchor = decodePart(rawAnchor).toLowerCase();
  if (rawPath === '') return { path: fromPath, anchor };

  const decoded = decodePart(rawPath);
  if (decoded.startsWith('/')) return { path: decoded, anchor };
  return {
    path: path.posix.normalize(path.posix.join(path.posix.dirname(fromPath), decoded)),
    anchor,
  };
}

/**
 * 문서 전체를 훑어 깨진 파일·앵커 링크를 모은다.
 * 존재 판정은 `existsSync` 대신 `tracked` 집합의 정확한 문자열 비교를 사용한다.
 *
 * @param {readonly DocFile[]} docs 읽어 온 마크다운 문서 전체
 * @param {ReadonlySet<string>} tracked git이 추적하는 경로 집합(`git ls-files -z` 결과)
 * @returns {BrokenLink[]}
 */
export function findBrokenLinks(docs, tracked) {
  const bodies = new Map(docs.map((d) => [d.path, d.content]));
  /** @type {Map<string, Set<string>>} */
  const anchorCache = new Map();
  /** @param {string} p */
  const anchorsOf = (p) => {
    const body = bodies.get(p);
    if (body === undefined) return null;
    let set = anchorCache.get(p);
    if (!set) {
      set = new Set(collectAnchors(body));
      anchorCache.set(p, set);
    }
    return set;
  };

  /** @type {Set<string>} */
  const dirs = new Set();
  for (const p of tracked) {
    const parts = p.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  }

  /** @type {BrokenLink[]} */
  const broken = [];
  for (const doc of docs) {
    for (const link of extractLinks(doc.content)) {
      const resolved = resolveTarget(doc.path, link.target);
      if (!resolved) continue;

      const hit = { file: doc.path, line: link.line, target: link.target };
      if (!tracked.has(resolved.path)) {
        if (dirs.has(resolved.path.replace(/\/$/, ''))) continue;
        broken.push({ ...hit, reason: 'missing-file' });
        continue;
      }
      if (resolved.anchor === '') continue;
      const anchors = anchorsOf(resolved.path);
      if (anchors && !anchors.has(resolved.anchor)) {
        broken.push({ ...hit, reason: 'missing-anchor' });
      }
    }
  }
  return broken;
}

/**
 * 표시 텍스트가 `.md` 파일명인데 링크 대상 파일명과 다른 경우를 찾는다.
 *
 * @param {readonly DocFile[]} docs 읽어 온 마크다운 문서 전체
 * @returns {string[]}
 */
export function findMismatchedLinkLabels(docs) {
  /** @type {string[]} */
  const offenders = [];
  for (const doc of docs) {
    for (const [i, line] of doc.content.split('\n').entries()) {
      for (const m of line.matchAll(/\[`?([^\]`]*\.md)`?\]\(([^)\s#]+)/g)) {
        const shown = m[1].split('/').pop();
        const linked = m[2].split('/').pop();
        if (shown !== linked) offenders.push(`${doc.path}:${i + 1} 표시=${m[1]} 대상=${m[2]}`);
      }
    }
  }
  return offenders;
}

/**
 * 정본 5층(`CANON_SCOPE`) 문서에서 `sessions/`·`decisions/`로 나가는 역참조 링크를 찾는다.
 *
 * @param {readonly DocFile[]} docs 읽어 온 마크다운 문서 전체
 * @returns {string[]}
 */
export function findCanonToHistoryLinks(docs) {
  const inScope = docs.filter((d) => CANON_SCOPE.test(d.path));
  /** @type {string[]} */
  const offenders = [];
  for (const doc of inScope) {
    for (const link of extractLinks(doc.content)) {
      if (/(?:^|\/)(?:sessions|decisions)\//.test(link.target)) {
        offenders.push(`${doc.path}:${link.line} → ${link.target}`);
      }
    }
  }
  return offenders;
}

/**
 * 폐지된 `docs/decisions/` 아래에 추적되는 파일 목록을 반환한다.
 *
 * @param {ReadonlySet<string>} tracked git이 추적하는 경로 집합
 * @returns {string[]}
 */
export function findDeprecatedDecisionFiles(tracked) {
  return [...tracked].filter((p) => p.startsWith('docs/decisions/'));
}
