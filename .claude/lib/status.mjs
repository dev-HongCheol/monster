// @ts-check
/**
 * `wf status` 출력을 압축 요약 줄로 포매팅하는 순수 모듈.
 *
 * 상태 파일(`.claude/workflow-state.json`) 전체를 `JSON.stringify`로 출력하면 `pr-ready` 시점에
 * 한 번에 약 4,500자가 컨텍스트에 쌓인다. 의사결정에 필요한 값만 3~5줄로 추려 내고, 디스크·git은
 * 호출하지 않아 프로세스 기동 없이 단위 테스트할 수 있다.
 */

/**
 * 불리언 통과 플래그를 표시 기호로 바꾼다.
 *
 * @param {unknown} flag
 * @returns {'✓' | '·'}
 */
function mark(flag) {
  return flag === true ? '✓' : '·';
}

/**
 * 상태 객체를 `wf status` 상단 요약 줄 배열로 변환한다.
 * 레거시 상태 파일이나 일부 필드가 누락된 객체도 예외 없이 안전하게 요약한다.
 *
 * @param {Record<string, unknown> | null | undefined} state
 * @returns {string[]}
 */
export function formatStatusSummary(state) {
  const s = state && typeof state === 'object' ? state : {};
  const feature = typeof s.feature === 'string' && s.feature ? s.feature : '(없음)';
  const phase = typeof s.phase === 'string' && s.phase ? s.phase : '(없음)';
  const v =
    s.verification && typeof s.verification === 'object' && !Array.isArray(s.verification)
      ? /** @type {Record<string, unknown>} */ (s.verification)
      : {};
  const scope =
    typeof s.ts_check_scope === 'string' && s.ts_check_scope ? `(${s.ts_check_scope})` : '';

  const lines = [
    `feature: ${feature} | phase: ${phase}`,
    `verification: ts=${mark(v.ts_check_clean)}${scope} · lint=${mark(v.lint_clean)} · review=${mark(v.code_review_clean)} · cso=${mark(v.cso_done)}`,
  ];

  const canonUpdated = Array.isArray(s.canon_updated)
    ? s.canon_updated.filter((item) => typeof item === 'string' && item.length > 0)
    : [];
  const canonSkipReason = typeof s.canon_skip_reason === 'string' ? s.canon_skip_reason.trim() : '';

  if (canonUpdated.length > 0) {
    const shown = canonUpdated.slice(0, 3).join(', ');
    const rest = canonUpdated.length - 3;
    const preview = rest > 0 ? `${shown} 외 ${rest}개` : shown;
    lines.push(`정본: 갱신 ${canonUpdated.length}개 (${preview})`);
  } else if (canonSkipReason) {
    lines.push(`정본: 생략 (${canonSkipReason})`);
  } else {
    lines.push('정본: 미선언');
  }

  if (s.test_skipped === true) {
    const reason =
      typeof s.test_skip_reason === 'string' && s.test_skip_reason
        ? s.test_skip_reason
        : '(사유 없음)';
    lines.push(`테스트 생략: ${reason}`);
  }

  if (typeof s.qa_doc_fingerprint === 'string' && s.qa_doc_fingerprint) {
    lines.push(`QA 재검증 기준 지문: ${s.qa_doc_fingerprint}`);
  }

  return lines;
}
