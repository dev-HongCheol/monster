# `canon-history-strip-a` 코드 리뷰 이슈 기록

- **브랜치:** `feat/canon-history-strip-a`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **계획 문서:** [`2026-12-11-canon-history-strip-a-plan.md`](../development/sessions/2026-12-11-canon-history-strip-a-plan.md)
- **최종 리뷰 커밋:** `9240c63..1d804c5` (2차 재리뷰 통과 — Ready to merge: Yes)

---

## 1차 리뷰 (`9240c63..4834577`)

### 검토 범위
- **대상 커밋:** `9240c63367da758a48994e895903fdd956fccce7..483457797caf00641548eb477a154a9216dd9eaf` (2커밋: `65ba0f1`, `4834577` / 총 18개 파일, `+283 / -76`)
- **확인한 파일:** `docs/design/spec/` 2종, `docs/development/spec/` 12종, `tests/workflow/CanonDoc.test.ts`, `docs/development/backlog-docs.md`, `docs/development/backlog-implement-archive.md`, `docs/development/sessions/2026-12-11-canon-history-strip-a-plan.md` 전수 및 관련 정본·테스트·커밋 `5c9d741` 대조 완료
- **제외 항목 및 `.meta` 확인:** `*.meta` 변경 0건, 바이너리·`pnpm-lock.yaml`·`game/**` 변경 없음

### 강점
1. **13종 정본 머리말 정리 무손실 및 사실 정정:** `ops-gbrain.md` 이력 줄 끝의 내장 기각(`.ai/*.json`) 추출, `ops-build.md` 소유권 안내 줄 도입부 이동, `art-direction.md` `Spine 스켈레탈` 반전 일자(`2026-09-27 반전`) 정합화까지 누락·왜곡 0건으로 정리했다.
2. **`F162` 4종 표준 문구 치환 및 `docs-references.md` §12 동기화:** 4종 도입 문구가 `.claude/lib/canon.mjs` 최신 문구와 일치하며 `docs-references.md` §12 표가 실제 테스트 범위와 1:1로 맞는다.
3. **`CanonDoc.test.ts` 전면 잠금 강화:** `LEGACY_HISTORY_CANON` 예외를 제거하고 `renderCanonDoc` 단위 테스트와 디스크 실물 15종 검사 모두에 `**기각:**` 부재 단언과 CRLF 안전한 머리말 분리(`/\r?\n---/`)를 적용했다.
4. **문서 참조 규칙 6가지 및 링크·EOL 무결성:** 9종 최하단 `## 기각된 대안` 링크 0건, 상대 링크 실재·표시 파일명 일치·LF EOL·의무 독서 예산 감소(`33,631자` → `32,819자`, `-812자`) 확인 완료.

### 이슈
- **Critical:** 없음
- **Important:** 없음
- **Minor:**
  1. **수정됨** — `docs/development/backlog-implement-archive.md:130`: `F162` 아카이브 출처에서 최초 발견 문서([`workflow-refactor-3b-review-issues.md`](workflow-refactor-3b-review-issues.md) Minor 5) 링크가 누락됐다(완료 이관 시점 비대칭 언급은 승인 계획 §4.4 포함 사항이라 이관은 유지). → 최초 발견 출처 링크를 출처 맨 앞에 복원했다.
  2. **수정됨** — `docs/design/spec/art-direction.md:297`: `## 기각된 대안`의 `민속 공포 톤` 사유만 서술 종결(`너무 어둡고 무겁다`)로 남아 다른 항목의 명사형 종결과 어긋났다. → `너무 어둡고 무거움`으로 통일했다(계획 문서 §4.2 인용 문구도 동기화).
  3. **수정됨** — `docs/development/sessions/2026-12-11-canon-history-strip-a-plan.md:67`: UTF-8 글자 수(`8,674자`)에 `토큰` 단위를 혼용했다. → `정본 상단 분량 8,674자 회수`로 명확화했다.

### 정책 · 설계 의견 (기록 전용)
- 2b(`canon-history-strip-b`)에서 `docs/planning/` 5종의 `CanonDoc.test.ts` 편입 여부를 확정할 때 ① 머리말 `---` 구분선 존재 자체의 검증, ② 최하단 `## 기각된 대안` 절 안의 모든 마크다운 링크 금지 여부를 기계 검사에 포함할지 함께 판단해 볼 가치가 있다.

### 1차 종합 판정
- **병합 가능 여부 (Ready to merge):** Yes (Minor 3건 반영 후 재리뷰로 최종 확인)

---

## 재리뷰 (2차, 커밋 `1d804c5`)

### 검토 범위
- **증분 범위:** `4834577..1d804c5` (4개 파일, `+39 / -4` — `art-direction.md`, `backlog-implement-archive.md`, `2026-12-11-canon-history-strip-a-plan.md`, `canon-history-strip-a-review-issues.md`)
- **누적 범위:** `9240c63..1d804c5` (19개 파일, `+318 / -76`, `*.meta` 변경 0건)

### 확인 결과
- 1차 지적 Minor 3건(`backlog-implement-archive.md:130` 최초 출처 링크 복원, `art-direction.md:297` 및 계획 문서 §4.2 종결 어미 통일, 계획 문서 §3 글자 수 단위 명확화) 모두 정확히 반영됨
- 리뷰 이슈 문서의 사실관계·상대 링크·표시 파일명·LF EOL 모두 이상 없음
- **신규 이슈:** Critical 0 · Important 0 · Minor 0

### 2차 최종 판정
- **병합 가능 여부 (Ready to merge):** Yes
