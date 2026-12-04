// @ts-check
/**
 * 코드 리뷰어 스위칭(`pnpm wf set-reviewer`)의 순수 판정·포맷 모듈.
 *
 * `.claude/workflow-state.json`의 최상위 선택 필드(`reviewer`, `reviewer_fallback_reason`)만
 * 읽고 쓴다. `verification` 바깥에 두어 참·거짓 판정(`Object.values(verification).every(Boolean)`)
 * 과 충돌하지 않게 하고, `freshState()`에는 키를 넣지 않아 기존 상태 파일·Claude 전용 흐름과
 * 호환성을 유지한다.
 */

/** 허용하는 리뷰어 식별자(소문자 정확 일치). */
export const VALID_REVIEWERS = /** @type {const} */ (['gpt', 'gemini']);

/** 리뷰어를 지정·변경할 수 있는 phase. 리뷰가 끝난 user-verification 이후에는 막는다. */
export const SET_REVIEWER_PHASES = new Set([
  'planning',
  'qa-setup',
  'implementation',
  'verification',
]);

/** 폴백 사유 최대 글자 수(UTF-16 길이). 상태 파일 비대화와 출력 넘침을 막는다. */
export const MAX_FALLBACK_REASON_LENGTH = 200;

const USAGE = '사용법: set-reviewer <gpt|gemini> [--fallback "<사유>"] | set-reviewer --clear';

/** @typedef {(typeof VALID_REVIEWERS)[number]} Reviewer */
/** @typedef {{ kind: 'clear' } | { kind: 'set', reviewer: Reviewer, fallbackReason: string | null }} ReviewerAction */
/** @typedef {{ ok: true, action: ReviewerAction } | { ok: false, error: string }} ParseReviewerResult */

/**
 * 문자열에 개행·C0 제어문자(`0x00~0x1f`, `0x7f`)가 들어 있는지 검사한다.
 * 정규식 대신 `charCodeAt`으로 검사해 린트 제어문자 경고 없이 한 줄 출력을 보장한다.
 *
 * @param {string} text
 * @returns {boolean}
 */
function hasBasicControlChar(text) {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * 출력용 문자열에서 개행·C0 제어문자를 공백으로 바꾸고 연속 공백을 한 칸으로 정리한다.
 * 상태 파일이 수동으로 변조되었더라도 `wf status` 출력이 줄바꿈으로 깨지지 않게 한다.
 *
 * @param {string} text
 * @returns {string}
 */
function sanitizeOneLine(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? ' ' : text[i];
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * 값이 허용 리뷰어(`gpt` 또는 `gemini`)인지 판별한다.
 * @param {unknown} value
 * @returns {value is Reviewer}
 */
function isValidReviewer(value) {
  return value === 'gpt' || value === 'gemini';
}

/**
 * `set-reviewer` CLI 인자를 검증해 실행 동작으로 바꾼다.
 * 허용 형식은 세 가지뿐이다: `['--clear']`, `[reviewer]`, `[reviewer, '--fallback', reason]`.
 *
 * @param {string[]} args
 * @returns {ParseReviewerResult}
 */
export function parseSetReviewerArgs(args) {
  if (!Array.isArray(args) || args.length === 0) {
    return { ok: false, error: USAGE };
  }

  if (args[0] === '--clear') {
    if (args.length !== 1) return { ok: false, error: USAGE };
    return { ok: true, action: { kind: 'clear' } };
  }

  const reviewer = args[0];
  if (!isValidReviewer(reviewer)) {
    return {
      ok: false,
      error: `알 수 없는 리뷰어: "${reviewer}" (가능: ${VALID_REVIEWERS.join(', ')})\n${USAGE}`,
    };
  }

  if (args.length === 1) {
    return { ok: true, action: { kind: 'set', reviewer, fallbackReason: null } };
  }

  if (args.length !== 3 || args[1] !== '--fallback') {
    return { ok: false, error: USAGE };
  }

  const rawReason = args[2];
  if (typeof rawReason !== 'string' || hasBasicControlChar(rawReason)) {
    return { ok: false, error: '폴백 사유에는 개행이나 제어문자를 넣을 수 없다.' };
  }
  const reason = rawReason.trim();
  if (reason === '') {
    return { ok: false, error: '폴백 사유가 비어 있다.\n' + USAGE };
  }
  if (reason.length > MAX_FALLBACK_REASON_LENGTH) {
    return {
      ok: false,
      error: `폴백 사유는 ${MAX_FALLBACK_REASON_LENGTH}자 이하여야 한다(현재 ${reason.length}자).`,
    };
  }
  return { ok: true, action: { kind: 'set', reviewer, fallbackReason: reason } };
}

/**
 * 파싱된 동작을 상태 객체에 반영한다.
 * 폴백 없이 재지정하면 이전 `reviewer_fallback_reason`을 지워 낡은 사유가 남지 않게 한다.
 *
 * @template {Record<string, any>} S
 * @param {S} state
 * @param {ReviewerAction} action
 * @returns {S}
 */
export function applyReviewerAction(state, action) {
  /** @type {Record<string, any>} */
  const target = state;
  if (action.kind === 'clear') {
    delete target.reviewer;
    delete target.reviewer_fallback_reason;
    return state;
  }
  target.reviewer = action.reviewer;
  if (action.fallbackReason !== null) {
    target.reviewer_fallback_reason = action.fallbackReason;
  } else {
    delete target.reviewer_fallback_reason;
  }
  return state;
}

/**
 * `wf status`·`start-verification`에 출력할 리뷰어 요약 한 줄을 만든다.
 * 손상된 `reviewer` 값은 원시 문자열을 그대로 출력하지 않고 알 수 없는 값으로 대체한다.
 *
 * @param {{ reviewer?: unknown, reviewer_fallback_reason?: unknown } | null | undefined} state
 * @returns {string}
 */
export function formatReviewerLine(state) {
  const reviewer = state?.reviewer;
  if (reviewer === undefined || reviewer === null) {
    return '리뷰어: 미지정';
  }
  if (!isValidReviewer(reviewer)) {
    return '리뷰어: 미지정 (알 수 없는 값)';
  }
  const rawReason = state?.reviewer_fallback_reason;
  if (typeof rawReason === 'string') {
    const clean = sanitizeOneLine(rawReason);
    if (clean !== '') {
      return `리뷰어: ${reviewer} (폴백: ${clean})`;
    }
  }
  return `리뷰어: ${reviewer}`;
}
