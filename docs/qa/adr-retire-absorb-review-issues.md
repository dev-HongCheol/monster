# 독립 코드 리뷰 이슈 — `adr-retire-absorb` (`F75` 1차)

- **브랜치:** `feat/adr-retire-absorb`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **검토 범위 (1차):** `e85b18e197db7fee3d39de4cee230f47163724b8..ef53bcfe9898a78d78fca87ad8fd879be676c05d`
- **계획 문서:** [`2026-12-10-adr-retire-absorb-plan.md`](../development/sessions/2026-12-10-adr-retire-absorb-plan.md)
- **제외 항목 및 `.meta` 확인:** 변경 파일 7개(정본 5종 · `backlog-docs.md` · 계획 문서 1종), `.meta` 및 `game/**` 변경 0건

---

## 1차 리뷰 (GPT, 커밋 `ef53bcf`, 2026-12-10)

### 강점

- `code-conventions.md`의 `LocalizedLabel` 해제 설명을 현행 코드(`onEnable`/`onDisable`, `I18n._refreshAll()`)와 맞췄고, 변경 후 의무 독서 합계가 32,912자(상한 38,000자 대비 여유 5,088자)로 여유 기준(4,500자 이상)을 충족한다.
- `backlog-docs.md`에서 `F75` 1차 흡수와 2차 삭제 작업을 구분하고 `F121`의 사용자 폐기 결정 및 `pr-ready` 이관 시점을 정확히 표기했다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

1. **[수정됨] `ops-build.md:25` — 스프라이트 배치 지침이 아트 정본과 충돌**
   - **문제:** `ops-build.md`가 동적으로 불러오는 스프라이트를 `resources/` 배치 예시로 들었으나, [`art-asset-spec.md`](../design/spec/art-asset-spec.md) §9.1은 `resources/` 아래에 스프라이트 아트를 두지 않도록 명시한다.
   - **조치:** `ops-build.md` §1.5 예시를 현재 사용하는 JSON 데이터 · 다국어 카탈로그 · 실험실 동적 로드용 폰트로 좁히고, 스프라이트 아트 배치 금지 규칙은 [`art-asset-spec.md`](../design/spec/art-asset-spec.md) §9.1을 가리키도록 수정했다.
2. **[수정됨] `workflow/README.md:61` — 조건부 검사를 항상 수행하는 것처럼 서술**
   - **문제:** `ready-impl`은 유효한 `skip-qa`/`skip-test`가 있으면 해당 확인을 생략하고, `pass review`의 QA 확인도 유효한 `skip-qa`가 없을 때만, `approve-pr`의 `.meta` 검증도 `game/assets/**` 변경 시에만 적용되는데 조건이 빠져 있었다.
   - **조치:** `ready-impl` · `pass review` · `approve-pr` 각 항목에 실제 적용 조건을 명시했다.
3. **[수정됨] `workflow/README.md:61` — `pass review` 실패 시 기록 초기화 조건 부정확**
   - **문제:** 통합 검사 실패 시 일괄 초기화로 읽히게 적었으나, 실제 구현(`.claude/lib/transition.mjs`)은 타입 · 린트 · 테스트가 실제로 실패했을 때만 판단 검사 · 정본 기록을 지우고 형식 차이만 있거나 실행 환경 문제로 검사를 마치지 못한 경우에는 두 기록을 유지한다.
   - **조치:** 실제 실패와 형식 차이 · 환경 오류 시 기록 유지 여부를 문장에 구분해 명시했다.
4. **[수정됨] `code-conventions.md:390` — 카탈로그 스키마 이중 소유 잔존**
   - **문제:** 386행에서 스키마를 `code-i18n.md` §0에 위임해 놓고 390행 괄호에서 `ko.json` 객체 필드와 대상 언어 문자열 형식을 다시 규정했다.
   - **조치:** 390행 괄호의 스키마 재규정 문장을 제거하고 `ko.json`에 `desc`를 작성하는 규율만 남겼다.

#### Minor

1. **[수정됨] `code-conventions.md:388` — 소제목 변경으로 기존 앵커 변경**
   - **문제:** `### 소스 카탈로그(ko) 작성`에 `규율`을 덧붙여 기존 앵커(`#소스-카탈로그ko-작성`)가 바뀌었다.
   - **조치:** 소제목을 원래 제목(`### 소스 카탈로그(ko) 작성`)으로 복원했다.

### 1차 종합 판정

- **병합 가능 여부:** `With fixes` (위 Important 4건 · Minor 1건 모두 수정 완료, 2차 재리뷰 대기)
