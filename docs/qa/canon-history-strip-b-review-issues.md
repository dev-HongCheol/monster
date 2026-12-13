# `canon-history-strip-b` 코드 리뷰 이슈 기록

- **브랜치:** `feat/canon-history-strip-b`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **계획 문서:** [`2026-12-14-canon-history-strip-b-plan.md`](../development/sessions/2026-12-14-canon-history-strip-b-plan.md)
- **최종 리뷰 커밋:** `cd1bed5..1d9fa2a` (5차 재리뷰 확인 완료 — 1~4차 지적 9건 수정 반영, 5차 합성 퍼징 1건은 사용자 결정으로 현실 범위 밖 기록 후 마감)

---

## 1차 리뷰 (`cd1bed5..6c310c3`)

### 검토 범위
- **대상 커밋:** `cd1bed553f46cb4bac2d87ed662b6b46c011b1a4..6c310c330a1b92b0ac56b426b0679d7b8639ce12` (2커밋: `d1d6baf`, `6c310c3` / 총 9개 파일)
- **확인한 파일:** `docs/planning/` 5종(`design-roadmap.md`, `enemy-roster-art.md`, `enemy-system.md`, `magic-system-mage.md`, `roadmap.md`), `tests/workflow/CanonDoc.test.ts`, `docs/development/spec/docs-references.md`, `docs/development/backlog-docs.md`, `docs/development/sessions/2026-12-14-canon-history-strip-b-plan.md` 전수 및 관련 과거 결정 기록 대조 완료
- **제외 항목 및 `.meta` 확인:** `*.meta` 변경 0건, `pnpm-lock.yaml`·바이너리·이미지·모델 에셋·`game/**` 변경 없음
- **리뷰어 실행 확인:** `CanonDoc.test.ts` · `DocLinks.test.ts` 93건 통과, `git diff --check` 통과

### 강점
1. **기획 정본 5종 기각·반전 무손실 이관 및 구조 보존:** 기존 기각 항목 16건과 `## 변경 이력`에서 추출한 결정 5건이 5종 최하단 `## 기각된 대안` 절에 빠짐없이 보존됐으며, `enemy-system.md`와 `magic-system-mage.md`의 범위 설명과 관련 문서 링크 7건도 첫 구분선 아래로 옮겨 §0부터의 절 번호가 그대로 유지됐다.
2. **인덱스 검사와 머리말 검사의 명확한 분리:** `README.md` 인덱스 검사는 `spec/` 2폴더(`CANON_DIRS`)에 유지하면서, 머리말·이력 배제 검사는 `docs/planning`까지(`HEADER_CANON_DIRS`) 넓혀 향후 추가되는 기획 문서도 자동으로 감시한다(`docs-references.md` §12 동기화 포함).

### 이슈
- **Critical:** 없음
- **Important:**
  1. **수정됨** — `tests/workflow/CanonDoc.test.ts:318`: 질문 인용구를 임의의 `^> .+` 줄로, 상태를 `**상태:**` 문자열 존재만으로 판정해, 질문 줄을 지우고 상태를 구형 `> **상태:** ...`로 되돌려도 한 줄이 두 단언을 동시에 통과하는 회귀 구멍이 있었다. → `findCanonHeadViolations(head)` 순수 검증 함수를 도입해 제목(`^# .+`), 메타 라벨이 아닌 독립 질문 인용구(`^> (?!\*\*[^*\r\n]+:\*\*).+`), 줄 시작 `- **최초 작성:**`, 줄 시작 `- **상태:**` 및 금지 필드 4종(`**이력:**` · `**최종 갱신:**` · `**개정:**` · `**기각:**`)을 각각 검증하도록 강화하고, 구형 `> **상태:** ...` 회귀 사례가 실패하는 단위 테스트 3건을 추가했다.
- **Minor:**
  1. **수정됨** — `docs/planning/design-roadmap.md:356`: 아랍어·태국어 후보 제외 기각 사유가 두 언어 모두 오른쪽에서 왼쪽 배치가 필요한 것처럼 묶여 있었다(원문 기록 [`2026-10-11-design-overall-plan.md`](../development/sessions/2026-10-11-design-overall-plan.md) L148 · L161에서는 아랍어의 문맥형 글자 결합·오른쪽에서 왼쪽 배치와 태국어의 띄어쓰기 없는 줄바꿈 규칙을 구분해 사용자 결정으로 제외했다). → 아랍어와 태국어의 제약 요건을 각각 구분하고 사용자 결정으로 제외했음을 명시했다.
  2. **수정됨** — `docs/planning/design-roadmap.md:358`: UI 1층 1A·1B 분할 기각 사유에 사용자가 한 슬라이스를 유지하기로 한 핵심 조건(「1층은 다음 층이 결정을 시작하는 데 필요한 최소 입력만 확정한다」, [`2026-10-12-design-overall-plan-gpt-review.md`](../development/sessions/2026-10-12-design-overall-plan-gpt-review.md) L813)이 빠져 있었다. → 해당 조건을 기각 사유에 명시했다.
  3. **수정됨** — `docs/planning/roadmap.md:359`: `ComfyUI + 스타일 LoRA`와 `fal.ai 경유 생성` 기각 항목에 짧은 사유가 빠져 있었다([`2026-08-07-docs-refactoring-plan.md`](../development/sessions/2026-08-07-docs-refactoring-plan.md) L78, [`2026-09-15-blender-3d-gate-round2-review.md`](../development/sessions/2026-09-15-blender-3d-gate-round2-review.md) L590). → 로컬 복귀 시 유료 출력 학습 씨앗 제한과 `gpt-image` 중개 추가 결제 회피 사유를 각각 한 줄씩 보완했다.

### 1차 종합 판정
- **병합 가능 여부 (Ready to merge):** With fixes (Important 1건 · Minor 3건 모두 반영 후 2차 재리뷰로 최종 확인)

---

## 재리뷰 (2차, 커밋 `9525205`)

### 검토 범위
- **증분 범위:** `6c310c330a1b92b0ac56b426b0679d7b8639ce12..9525205babe51773afc0a233e0345d17e99f5a34` (4개 파일)
- **누적 범위:** `cd1bed553f46cb4bac2d87ed662b6b46c011b1a4..9525205babe51773afc0a233e0345d17e99f5a34` (10개 파일, `*.meta` 변경 0건)
- **확인 결과:** 1차 지적 4건 모두 정확히 반영됨, `CanonDoc.test.ts` · `DocLinks.test.ts` 96건 및 `git diff --check` 통과

### 이슈
- **Critical:** 없음
- **Important:**
  1. **수정됨** — `tests/workflow/CanonDoc.test.ts:268`: 정상 머리말(`- **상태:** CONFIRMED`) 아래에 구형 메타 인용구(`> **상태:** DRAFT`)가 공존하거나, `- **최초 작성:**` · `- **상태:**` 뒤 값이 비어 라벨만 남은 경우를 `findCanonHeadViolations`가 거부하지 못했다. → 구형 메타 인용구(`^> \*\*[^*\r\n]+:\*\*`) 독립 검출과 `- **최초 작성:** YYYY-MM-DD` 날짜 검증 · `- **상태:**` 비공백 값 검증 · 두 필드의 중복 줄 검출을 추가하고, 두 회귀 사례를 검증하는 단위 테스트 2건을 추가했다.
- **Minor:**
  1. **수정됨** — `docs/planning/magic-system-mage.md:3`: 머리말 질문의 「마법사 16종」이 직업 16종으로 오독될 여지가 있었다. → 「마법사의 마법 16종」으로 수정했다(계획 문서 §3.2 인용 문구도 동기화).

### 2차 종합 판정
- **병합 가능 여부 (Ready to merge):** With fixes (Important 1건 · Minor 1건 모두 반영 후 3차 최종 확인 진행)

---

## 재리뷰 (3차, 커밋 `1ee6ae6`)

### 검토 범위
- **증분 범위:** `9525205babe51773afc0a233e0345d17e99f5a34..1ee6ae6b1134ed05bc9e72f0ccd3a3463e0152d1` (4개 파일)
- **누적 범위:** `cd1bed553f46cb4bac2d87ed662b6b46c011b1a4..1ee6ae6b1134ed05bc9e72f0ccd3a3463e0152d1` (10개 파일, `*.meta` 변경 0건)
- **확인 결과:** 2차 지적 2건 모두 반영 확인, `CanonDoc.test.ts` · `DocLinks.test.ts` 98건 및 `git diff --check` 통과

### 이슈
- **Critical:** 없음
- **Important:**
  1. **수정됨** — `tests/workflow/CanonDoc.test.ts:268`: 인용 기호 뒤 공백이 2칸 이상인 구형 메타(`>  **상태:** DRAFT`)나 공백만 남은 인용구(`>   `)가 질문 인용구로 통과했다. → 인용구 줄에서 기호(`>`)를 제거하고 앞뒤 공백을 정규화(`trim`)한 뒤 빈 내용은 질문에서 제외하고 메타 라벨(`**라벨:**` · `**라벨**:`)을 독립 검출하도록 수정했으며, 두 입력의 회귀 테스트를 추가했다.
- **Minor:**
  1. **수정됨** — `tests/workflow/CanonDoc.test.ts:280`: `- **최초 작성:**` 날짜 정규식이 앞 10자만 확인해 `2026-12-140` 같은 세 자리 일자 오타를 통과시켰다. → 날짜 뒤 경계(`(?:$|[ \t])`)를 요구하도록 보강하고 세 자리 일자 오타와 괄호 부연이 붙은 정상 작성일 회귀 테스트를 추가했다.

### 3차 종합 판정
- **병합 가능 여부 (Ready to merge):** With fixes (Important 1건 · Minor 1건 모두 반영 후 최종 확인 진행)

---

## 재리뷰 (4차, 커밋 `1da2b23`)

### 검토 범위
- **증분 범위:** `1ee6ae6b1134ed05bc9e72f0ccd3a3463e0152d1..1da2b23ab822d0fa30f7f5a980c4e3e565dec950` (2개 파일)
- **누적 범위:** `cd1bed553f46cb4bac2d87ed662b6b46c011b1a4..1da2b23ab822d0fa30f7f5a980c4e3e565dec950` (10개 파일, `*.meta` 변경 0건)
- **확인 결과:** 3차 지적 2건 모두 반영 확인, `CanonDoc.test.ts` · `DocLinks.test.ts` 99건 및 `git diff --check` 통과

### 이슈
- **Critical:** 없음
- **Important:**
  1. **수정됨** — `tests/workflow/CanonDoc.test.ts:274`: `trimStart()`와 `replace(/^>+/, '')` 조합으로 인해 4칸 들여쓰기 코드 블록(`    > ...`), 빈 중첩 인용구(`> >`), 공백 포함 중첩 구형 메타(`> > **상태:** DRAFT`)가 질문 인용구로 통과했다. → 표준 질문 인용구는 줄 시작 단일 `>`(`^>[ \t]+`, 중첩 `^>[ \t]*>` 제외)만 인정하도록 제한하고, 구형 메타는 CommonMark 인용구(`^ {0,3}>`)에서 공백 포함 중첩 기호(`(?:>[ \t]*)+`)를 모두 벗긴 뒤 독립 검출하도록 수정했으며, 3가지 입력 회귀 테스트를 추가했다.
- **Minor:** 없음

### 4차 종합 판정
- **병합 가능 여부 (Ready to merge):** With fixes (Important 1건 반영 후 최종 확인 진행)

---

## 재리뷰 (5차, 커밋 `1d9fa2a`)

### 검토 범위
- **증분 범위:** `1da2b23ab822d0fa30f7f5a980c4e3e565dec950..1d9fa2a09ea537234a03c6341532743828bfe18b` (2개 파일)
- **누적 범위:** `cd1bed553f46cb4bac2d87ed662b6b46c011b1a4..1d9fa2a09ea537234a03c6341532743828bfe18b` (10개 파일, `*.meta` 변경 0건)
- **확인 결과:** 4차 지적 3가지 입력(4칸 공백 코드 블록·빈 `> >`·중첩 구형 메타 `> > **상태:** DRAFT`) 모두 해소 확인, 기획 정본 5종·참조 규칙·백로그·계획 문서 이슈 0건, `CanonDoc.test.ts` · `DocLinks.test.ts` 100건 및 `git diff --check` 통과

### 이슈
- **Critical:** 없음
- **Important:**
  1. **범위 밖 기록(사용자 결정, 2026-12-14)** — `tests/workflow/CanonDoc.test.ts:283`: 머리말의 질문 줄을 `~~~md` 코드 펜스나 `<!-- ... -->` HTML 주석으로 감싼 합성 입력이 `findCanonHeadViolations`를 통과한다. → 정본 5종 정리와 현실적 회귀 가드(1~4차 지적 9건)는 모두 반영되었고, 테스트 헬퍼에 코드 펜스·HTML 주석 파싱까지 얹는 것은 현실 정본 작성 범위를 넘는 과잉 방어이므로 사용자 결정으로 추가 수정 없이 기록만 남기고 마감한다. (추후 머리말 엄격화가 필요해지면 허용 목록 방식으로 단순화한다.)
- **Minor:** 없음

### 5차 최종 판정
- **리뷰어 판정:** With fixes (합성 입력 1건)
- **최종 마감:** 사용자 결정으로 5차 합성 입력 1건을 현실 범위 밖 기록 처리하고 커밋 `1d9fa2a` 기준으로 검증 통과(`pass review`) 진행
