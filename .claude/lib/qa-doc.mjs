// @ts-check
/**
 * QA 슬라이스 문서(`docs/qa/<feature>-test.md`)를 형태로 재는 판정 로직 — 디스크를 읽지 않는다.
 *
 * `wf check-qa`·`pass review`와 `tests/workflow/DocsHygiene.test.ts`가 이 모듈 한 벌을 함께 import해
 * vitest 기동 비용 없이 단일 진실을 유지한다.
 * 판정 전에는 항상 `scrubCode`로 코드 펜스·인라인 스팬을 덮어 설명용 예시 오탐을 막는다(F92).
 */

import { normalizeEol, scrubCode } from './link-check.mjs';

/**
 * 자동 검증 절의 제목을 찾는 정규식.
 * 번호 생략이나 괄호 설명 접미사가 섞여 있어 접두어로 판정한다.
 */
const AUTO_HEADING = /^## (?:\d+\.\s*)?자동/;

/** `##`로 시작하는 절 제목. 절의 끝을 찾는 데 쓴다. */
const ANY_HEADING = /^## /;

/** 미체크 체크박스 한 줄. 들여쓴 항목도 받는다. */
const UNCHECKED = /^\s*- \[ \]/;

/**
 * 통과 근거로 인정하는 형태.
 * `스킵`은 사유가 붙어야 인정한다(`스킵 — <사유>`).
 */
const EVIDENCE = /통과 근거|GREEN 통과|스킵\s*[—-]\s*\S/;

/** 미확정 표시. `qa-setup`에서 잠정안에 달고 구현 후 확정으로 바꾼다. */
const PROVISIONAL = /\(잠정|\(가칭/;

/**
 * 자동 검증 절의 줄 범위. `start`는 제목 줄, `end`는 절이 끝나는 줄(exclusive).
 * @typedef {{ start: number, end: number }} AutoSection
 */

/**
 * 자동 검증 절을 찾는다. 없으면 `null`.
 *
 * @param {string} markdown 문서 본문
 * @returns {AutoSection | null}
 */
export function findAutoSection(markdown) {
  const lines = scrubCode(markdown).split('\n');
  const start = lines.findIndex((l) => AUTO_HEADING.test(l));
  if (start < 0) return null;
  const rest = lines.slice(start + 1).findIndex((l) => ANY_HEADING.test(l));
  return { start, end: rest < 0 ? lines.length : start + 1 + rest };
}

/**
 * 자동 검증 절의 본문 줄. 절이 없으면 빈 배열.
 *
 * @param {string} markdown 문서 본문
 * @returns {string[]}
 */
function autoSectionLines(markdown) {
  const sec = findAutoSection(markdown);
  if (!sec) return [];
  return scrubCode(markdown)
    .split('\n')
    .slice(sec.start + 1, sec.end);
}

/**
 * 자동 검증 절 안에 남은 미체크 항목 수. 수동 체크리스트의 `[ ]`는 세지 않는다.
 *
 * @param {string} markdown 문서 본문
 * @returns {number}
 */
export function countUncheckedInAutoSection(markdown) {
  return autoSectionLines(markdown).filter((l) => UNCHECKED.test(l)).length;
}

/**
 * 자동 검증 절에 통과 근거가 적혀 있는가. 절이 없으면 `false`.
 *
 * @param {string} markdown 문서 본문
 * @returns {boolean}
 */
export function hasEvidenceLine(markdown) {
  return autoSectionLines(markdown).some((l) => EVIDENCE.test(l));
}

/**
 * 문서에 남은 미확정 표시를 `<줄번호>: <내용>` 목록으로 돌려준다.
 * 홀로 선 `\r`이 있어도 줄 번호가 어긋나지 않도록 원본도 `normalizeEol`로 나눈다.
 *
 * @param {string} markdown 문서 본문
 * @returns {string[]}
 */
export function listProvisionalMarkers(markdown) {
  const raw = normalizeEol(markdown).split('\n');
  return scrubCode(markdown)
    .split('\n')
    .flatMap((line, i) => (PROVISIONAL.test(line) ? [`${i + 1}: ${raw[i].trim()}`] : []));
}

/**
 * 현재 슬라이스 QA 문서 하나에 대한 판정 결과. 빈 배열이면 통과.
 *
 * @param {string} markdown 문서 본문
 * @returns {string[]}
 */
export function checkSliceQaDoc(markdown) {
  const problems = [];
  const prov = listProvisionalMarkers(markdown);
  if (prov.length > 0) {
    problems.push(`미확정(잠정) 표시가 남아 있다:\n    ${prov.join('\n    ')}`);
  }
  if (findAutoSection(markdown) === null) {
    problems.push('자동 검증 절이 없다 — 제목을 `## N. 자동 …`으로 만든다.');
    return problems;
  }
  const unchecked = countUncheckedInAutoSection(markdown);
  if (unchecked > 0) {
    problems.push(`자동 검증 절에 미체크가 ${unchecked}건 남았다 — 돌린 뒤 [x]로 바꾼다.`);
  }
  if (!hasEvidenceLine(markdown)) {
    problems.push(
      '자동 검증 절에 통과 근거가 없다 — 날짜 + 피처 N/N + 전체 M/M을 적는다(자동 검사가 없는 슬라이스는 `스킵 — <사유>`).',
    );
  }
  return problems;
}
