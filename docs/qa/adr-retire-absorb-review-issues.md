# 독립 코드 리뷰 이슈 — `adr-retire-absorb` (`F75` 1차)

- **브랜치:** `feat/adr-retire-absorb`
- **리뷰어:** `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`)
- **검토 범위 (최신 2차):** `e85b18e197db7fee3d39de4cee230f47163724b8..d74cf4121d4d9a86262d965a1e25ae84e17f3c4b` (1차: `..ef53bcf`)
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

- **병합 가능 여부:** `With fixes` (위 Important 4건 · Minor 1건 모두 수정 완료, 커밋 `d74cf41`)

---

## 2차 재리뷰 (GPT, 커밋 `d74cf41`, 2026-12-10)

### 강점

- 1차 지적 5건이 모두 정본과 코드 실체에 맞게 반영되었고, 의무 독서 분량은 32,843자(상한 38,000자 대비 여유 5,157자)로 여유 기준(4,500자 이상)을 충족한다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

1. **[수정됨] `workflow/README.md:61` — 편집 잠금 적용 도구 범위 누락**
   - **문제:** 상태 파일과 `.meta`의 직접 편집을 "상시 차단"으로만 적어, 프로젝트 편집 훅이 연결되지 않은 Codex에서도 같은 보호가 작동하는 것처럼 읽혔다([`ops-cocos-assets.md`](../development/spec/ops-cocos-assets.md) §5와 어긋남).
   - **조치:** "Claude Code와 Antigravity의 편집 도구에서는 모든 단계에서 차단하고(도구별 상세와 한계는 `ops-cocos-assets.md` §5 참조)"로 적용 도구 범위를 명시했다.
2. **[수정됨] `code-conventions.md:356` — TDD 흐름 문구가 엔진 의존 변경에도 RED 테스트를 요구**
   - **문제:** 바로 위 표는 컴포넌트 라이프사이클과 에디터 배선을 수동 검증 대상으로 두면서, 아래 TDD 흐름 문장은 모든 새 기능과 버그 수정에 실패 테스트 선작성을 요구해 `qa-setup.md`의 `skip-test` 절차와 충돌했다.
   - **조치:** TDD 선작성 대상을 자동 검증 대상인 순수 로직으로 한정하고, 엔진에만 의존하는 변경은 `qa-setup.md`의 테스트 생략 조건(`pnpm wf skip-test`)과 수동 인게임 테스트 절차를 따르도록 명시했다.

#### Minor

1. **[수정됨] `workflow/README.md:61` — `approve-pr` 조건부 적용 범위 모호**
   - **문제:** "타입 검사 및 `.meta` 누락 검증(`game/assets/**` 변경 시)"이 두 검사 모두 조건부인 것처럼 읽힐 수 있었다(실제로 타입 검사는 매번 실행).
   - **조치:** "`approve-pr`은 타입 검사를 매번 실행하고, `game/assets/**`가 바뀌면 `.meta` 누락도 검증한다"로 풀어 썼다.

### 2차 종합 판정

- **병합 가능 여부:** `With fixes` (위 Important 2건 · Minor 1건 모두 수정 완료, 3차 확인 대기)
