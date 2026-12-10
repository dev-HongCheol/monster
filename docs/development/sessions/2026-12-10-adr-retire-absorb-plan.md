# ADR 7종 정본 흡수 및 `F121` 폐기 (`F75` 1차) — 계획

- **작성일:** 2026-12-10 (독립 설계 리뷰 1차 개정 반영)
- **브랜치:** feat/adr-retire-absorb
- **상태:** 진행 중 (계획 승인 완료)
- **정본:** [`ops-build.md`](../spec/ops-build.md) · [`code-conventions.md`](../spec/code-conventions.md) · [`workflow/README.md`](../workflow/README.md) · [`code-i18n.md`](../spec/code-i18n.md) · [`game-combat.md`](../spec/game-combat.md) — 폐지 예정인 ADR 001~007의 살아 있는 결정과 근거를 각 소유 정본에 현행 실체에 맞춰 흡수한다
- **백로그:** [`backlog-docs.md`](../backlog-docs.md) **`F75`** (1차 정본 흡수 진행 — `docs/decisions/` 삭제와 층 참조 제거·완료 이관은 2차 `adr-retire-cleanup`에서 종결), **`F121`** (사용자 폐기 결정 반영 — `pr-ready`에서 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 폐기 이관). 세 백로그([`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md))를 모두 조회한 결과 이번에 함께 닫을 다른 열린 항목은 없다
- **독립 코드 리뷰어:** `gpt` (사용자 확정, `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 문제와 목표

2026-09-28 사용자 결정(`F75`)으로 `docs/decisions/`(ADR 층)를 폐지하고 새 ADR 작성을 금지했다. ADR이 답하던 「그때 무엇을 왜 정했나」는 세션 문서가, 「지금 어떻게 되어 있나」는 정본이 이미 담당하고 있기 때문이다. 그러나 남아 있는 ADR 7종(001~007) 가운데 일부 결정과 근거는 아직 각 소유 정본에 옮겨지지 않아, `docs/decisions/` 폴더를 바로 삭제하면 아래 내용이 저장소 정본에서 사라진다.

1. **ADR 001 ([`001-cocos-version.md`](../../decisions/001-cocos-version.md)):** Cocos Creator 3.8 LTS 채택 근거와 COCOS 4 기각 이력, `assets/resources/` 동적 로드 전용 배치 원칙, COCOS 4 전환 시 비이전 영역이 [`ops-build.md`](../spec/ops-build.md)에 없다.
2. **ADR 002 · 003 ([`002-scripts-logic-pattern.md`](../../decisions/002-scripts-logic-pattern.md) · [`003-testing-strategy.md`](../../decisions/003-testing-strategy.md)):** [`code-conventions.md`](../spec/code-conventions.md)에 폴더 트리는 있지만 `logic/` 대 `Component` 분리 기준 표가 없고, Vitest(Node 환경, `cc` mock 미사용) 대 수동 인게임 테스트 전략·경계와 에디터 변경 시 주의사항이 아예 빠져 있다. 또한 같은 문서 하단(384행)의 `LocalizedLabel` 해제 설명이 현행 코드([`code-i18n.md`](../spec/code-i18n.md) §2.1)와 어긋나 있다.
3. **ADR 004 ([`004-workflow-state-machine.md`](../../decisions/004-workflow-state-machine.md)):** [`workflow/README.md`](../workflow/README.md)에 7단계 표와 명령 목록은 있지만, 왜 `phase` 단일 진실과 CLI 단일 작성자·편집 잠금 훅을 채택했는지의 설계 원칙과 기계 강제 대 신뢰 기반(honor-system)의 정직한 경계가 빠져 있다. 반대로 ADR 004 본문의 옛 명령 표·4개 플래그 구조·SVG 다이어그램·단일 디렉터리 잠금 서술은 현재 구현과 어긋나므로 그대로 옮기면 거짓이 된다.
4. **ADR 005 ([`005-i18n-approach.md`](../../decisions/005-i18n-approach.md)):** [`code-i18n.md`](../spec/code-i18n.md)는 초기화·라이프사이클부터 시작해, 왜 Cocos 네이티브 L10N이나 외부 라이브러리(i18next 등) 대신 자체 경량 `t()`를 채택했는지의 비교 근거와 카탈로그 스키마·폴백 체인 요약이 빠져 있다.
5. **ADR 006 · 007 ([`006-collision-hitbox.md`](../../decisions/006-collision-hitbox.md) · [`007-skin-hitbox-independence.md`](../../decisions/007-skin-hitbox-independence.md)):** [`game-combat.md`](../spec/game-combat.md)에 핵심 규칙이 대부분 반영되어 있으나, 머리말의 기각·반전 기록(단일 원 유지 반전, 이동 충돌 사각형 통일 기각), v2 세로 보스 특례 유보 한 문장, 그리고 스킨 규약이 「크기를 넘지 않는다」가 아니라 「비율과 크기를 유지한다」인 이유(작게 그리면 안 닿았는데 맞는 억울한 피격 발생)가 빠져 있다.
6. **폐기 대기 백로그 `F121`:** 워크플로 리팩터 5a·5b로 배달 절차 문서 6종이 이미 13,575자에서 11,916자(-1,659자)로 감축되어, 10,000자 이하 추가 감축은 실익 대비 필수 절차 누락 위험이 크다는 판단으로 2026-12-10 사용자가 폐기를 확정했다.

### 성공 기준
- ADR 001~007의 살아 있는 결정·근거·기각 이력이 낡은 스냅샷을 제외하고 소유 정본 5종([`ops-build.md`](../spec/ops-build.md) · [`code-conventions.md`](../spec/code-conventions.md) · [`workflow/README.md`](../workflow/README.md) · [`code-i18n.md`](../spec/code-i18n.md) · [`game-combat.md`](../spec/game-combat.md))에 현행 코드·공식 문서 실체와 일치하게 흡수된다.
- 기존 정본의 절 번호(§1~§N)와 외부 앵커(`code-conventions.md#폴더-구조`, `game-combat.md#1-형태--플레이어는-사각형-적-진영은-원` 등), 테스트 단언 문자열(`workflow/README.md`의 `요청 시 선택` · `set-reviewer` · `PHASE_MIN_EFFORT` · 7단계 표)이 하나도 깨지지 않는다.
- [`code-conventions.md`](../spec/code-conventions.md) 보강 후에도 `CLAUDE.md` 의무 독서 예산 합계가 상한 38,000자 이내(여유 4,500자 이상)를 유지한다.
- 수정한 정본 5종에서 결정 기록(`sessions/` · `decisions/`)으로 나가는 링크를 만들지 않으며, `spec/` 정본 4종의 머리말 `- **이력:**`을 갱신한다.
- `F75` 1차 진행 상태가 [`backlog-docs.md`](../backlog-docs.md)에 반영되고, `F121`이 사용자 폐기 결정대로 `pr-ready`에서 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관된다.
- `pnpm wf verify`와 `pnpm wf check-links`가 오류 없이 통과한다.

### 범위 밖 (비목표)
- **`docs/decisions/` 폴더 삭제 및 ADR 층 참조 제거 (`F75` 2차 `adr-retire-cleanup`으로 분리):** `docs/decisions/` 8개 파일 및 `assets/004-feature-dev-workflow-state-machine.svg` 삭제, `CLAUDE.md` · `README.md` · `docs-references.md` · 두 `spec/README.md` · `LinkCheck.ts` · `DocLinks.test.ts` · `PlayerHitbox.test.ts`에서 ADR 층 제거, `F75` 완료 아카이브 이관은 2차 슬라이스에서 진행한다.
- **게임 스크립트 6개 파일의 `ADR 00x` 평문 주석 치환:** `game/assets/scripts/**` 변경은 워크플로 규칙상 QA 문서와 인게임 검증 대상이 되므로 이번 문서 전용 PR에 섞지 않고 2차 이후 계획에서 처리 방식을 확정한다.
- **`ClaudeMdSplit.test.ts`의 `STEP_DOC_LIMIT` 수치 변경:** `F121`이 폐기 확정되었으므로 테스트 코드와 배달 절차 문서 6종은 건드리지 않는다.
- **`F116`(나머지 정본의 기존 이력 서사 전면 정리 및 `docs-references.md` §11 규칙화):** 이번 슬라이스에서는 새로 추가·수정한 문단만 `F116` 원칙(본문은 현재 기준, 기각은 머리말 `- **기각:**` 한 줄에 이름·날짜 및 필요 시 짧은 사유)을 따르고, 기존 절의 대규모 서사 정리는 `F116` 슬라이스로 남긴다.
- **기타 범위 밖 잔존 언급:** `backlog-implement.md` L127(`F163`의 `F121 상한` 언급)과 `game/assets/scripts/systems/I18n.ts` L19·L81 주석의 옛 `onDisable·onDestroy` 문구는 이번 슬라이스의 수정 파일 범위 밖이므로 건드리지 않는다.
- **과거 세션 문서 · 기존 ADR 파일 수정:** [`docs-references.md`](../spec/docs-references.md) §9에 따라 이번 1차에서는 기존 ADR 파일이나 과거 세션 문서를 고치지 않는다.

---

## 2. 대안 비교와 범위 선정

### 2.1 `F75` 단일 PR vs 2슬라이스 분할

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| A. ADR 7종 정본 흡수 + `docs/decisions/` 삭제 + 참조·테스트·코드 주석 일괄 처리 | PR 1회로 `F75`가 끝난다 | 변경 파일이 25개를 넘어 작은 PR 기준(핵심 5~8파일)을 크게 초과하고, 정본 명세 보강과 삭제·링크 검사기·`game/**` 주석 변경이 섞여 리뷰와 회귀 분리가 어렵다 | 기각 |
| B. **1차 정본 흡수(`adr-retire-absorb`) + 2차 삭제·층 제거(`adr-retire-cleanup`) 2슬라이스 분할** | 1차는 소유 정본 5종 + 백로그 2종(총 7파일)으로 작은 PR 기준에 맞고, 정본에 빈틈없이 흡수된 사실을 먼저 리뷰·머지한 뒤 2차에서 안전하게 `docs/decisions/`를 삭제할 수 있다 | PR 2회 왕복이 필요하다 | **채택** |

### 2.2 ADR 004 흡수 위치 — `workflow/README.md` vs 신규 `spec/ops-workflow.md`

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| A. `docs/development/spec/ops-workflow.md` 신설 | `README.md`가 `gbrain` 색인에서 빠지는 제약(`F85`)을 우회한다 | [`workflow/README.md`](../workflow/README.md)와 워크플로 정본 소유권이 둘로 갈라지고, `CLAUDE.md`와 인덱스 문서를 추가 수정해야 한다 | 기각 |
| B. **기존 지정 정본 [`workflow/README.md`](../workflow/README.md)에 간결한 `## 설계 원칙과 경계` 절 추가** | [`docs/decisions/README.md`](../../decisions/README.md)와 `backlog-docs.md`의 지정 위치와 일치하고, `CLAUDE.md`가 이미 워크플로 정본 포인터로 직접 가리킨다. 배달 문서 예산(`STEP_DOC_LIMIT`)에도 영향이 없으며 추후 `F85` 해결 시 함께 색인된다 | `F85` 해결 전까지는 `gbrain` 의미 검색에서 제외된다 | **채택** |

---

## 3. 사전 실측 대조 결과 (2026-12-10 저장소 · 공식 문서 확인)

계획 수립 전에 ADR 001~007 전문, 소유 정본 5종, [`ops-licensing.md`](../spec/ops-licensing.md), [`qa-setup.md`](../workflow/qa-setup.md), [`vitest.config.ts`](../../../vitest.config.ts), `.claude/hooks/gate-scripts.mjs`, 테스트 단언, Cocos Creator 3.8 공식 문서를 직접 대조해 다음 사실을 확정했다.

1. **ADR 001 대조 및 Context7 Cocos Creator 3.8 공식 문서 검증:**
   - Context7(`/websites/cocos_creator_manual_en/3.8`, `asset/dynamic-load-resources.html`) 확인 결과, `resources.load`로 직접 부르지 않는 에셋을 `assets/resources/`에 넣으면 `config.json` 크기가 커지고 빌드 시 미사용 에셋 자동 제거(culling)와 JSON 자동 병합 최적화가 방해된다. 또한 `resources.load` 경로는 `resources` 기준 상대 경로이며 확장자를 빼고 전달해야 한다.
   - Cocos Creator 라이선스는 [`ops-licensing.md`](../spec/ops-licensing.md) §2가 이미 최신 약관(2026-08-20 확인)으로 소유하므로 [`ops-build.md`](../spec/ops-build.md)에 라이선스 표를 복사하지 않고 소유 정본 포인터만 둔다([`docs-references.md`](../spec/docs-references.md) §3-1).
   - ADR 001의 "전투 루프 완성 후 COCOS 4 재평가"는 2026-05-16 초기 시제이므로 옮기지 않고, 현행 3.8 LTS(3.8.8) 유지와 COCOS 4 전환 시 비이전 영역만 현재 시제로 정리한다.
2. **ADR 002 · 003 대조 및 의무 독서 예산 실측:**
   - [`code-conventions.md`](../spec/code-conventions.md) `## 폴더 구조`에 이미 5개 폴더 트리와 `cc` 미임포트 원칙이 들어 있다. 부족한 것은 `logic/` 대 `Component` 분리 기준 표와 테스트 전략 절이다.
   - ADR 003의 `vitest.config.ts` 예시(`include: ['game/assets/scripts/logic/**/*.test.ts']`)는 낡았다. 실제 [`vitest.config.ts`](../../../vitest.config.ts)는 `include: ['tests/**/*.test.ts']`, `environment: 'node'`다. 신규 노드 문서화 표는 [`qa-setup.md`](../workflow/qa-setup.md)에 이미 훨씬 구체적인 필수 섹션·에디터 조립 레시피로 자리 잡았으므로 중복 복사하지 않고 포인터와 실전 주의 2항목만 남긴다.
   - [`code-conventions.md`](../spec/code-conventions.md) 384행에 `LocalizedLabel가 onEnable 등록 / onDisable·onDestroy 해제, setLanguage·onReady가 순회 refresh`라는 낡은 설명이 남아 있다(실체는 `onDisable` 해제만 있고 `onDestroy`는 없으며, `setLanguage`와 로드 완료 시 `I18n._refreshAll()`이 명부를 순회한다 — [`code-i18n.md`](../spec/code-i18n.md) §1 · §2.1). 이번에 파일을 고치는 김에 함께 맞춘다.
   - 현재 `CLAUDE.md` 의무 독서 예산 실측: `CLAUDE.md`(6,331자) + `code-conventions.md`(10,704자) + `docs-writing-style.md`(5,831자) + `docs-references.md`(8,890자) = **31,756자**(상한 38,000자 대비 여유 **6,244자**). `code-conventions.md` 추가분은 약 1,200자 이하로 억제해 여유 5,000자 이상을 지킨다.
3. **ADR 004 대조 및 현행 훅·테스트 제약 확인:**
   - `.claude/hooks/gate-scripts.mjs` 실측: 현재 편집 잠금은 `game/assets/scripts/**/*.ts`만이 아니라 저장소 전체 코드 파일(`.ts`/`.js`/`.mjs`/`.py`/`.sh` 등), 검사·훅 설정 파일(`.claude/settings*.json` · `.agents/hooks/**` · `GEMINI.md` · `.husky/**` · `package.json` · `biome.json` · `tsconfig*.json`), 그리고 단계 무관 상시 차단 대상(`.claude/workflow-state.json` · `game/assets/**/*.meta`)까지 포함한다.
   - ADR 004의 옛 명령 표·4개 검증 플래그(`pass <cso|ts|lint|review>`)·`assets/004-feature-dev-workflow-state-machine.svg`는 현행 통합 검사(`start-verification`) 및 선택적 `/cso` 정책과 어긋나므로 옮기지 않는다.
   - 테스트 보호 문자열 확인: [`WfGateAndHookPolish.test.ts`](../../../tests/workflow/WfGateAndHookPolish.test.ts)(`요청 시 선택`), [`WfReviewerAndOps.test.ts`](../../../tests/workflow/WfReviewerAndOps.test.ts)(`set-reviewer`), 7단계 표(`PHASE_MIN_EFFORT` · `최소 생각 레벨` · 7개 `phase`)를 모두 보존한다. [`ClaudeMdSplit.test.ts`](../../../tests/workflow/ClaudeMdSplit.test.ts)의 `STEP_DOC_LIMIT`은 `README.md`를 제외하고 6개 단계 문서만 측정한다.
4. **ADR 005 대조:**
   - [`code-i18n.md`](../spec/code-i18n.md)는 §1~§8에 라이프사이클·가드·선택 규칙이 최신화되어 있으나, 방식 선택 비교표(자체 경량 `t()` 대 Cocos 네이티브 L10N 대 외부 라이브러리)와 카탈로그 스키마·폴백 체인 요약이 빠져 있다.
5. **ADR 006 · 007 대조:**
   - [`game-combat.md`](../spec/game-combat.md) §1~§3에 핵심 규칙과 2026-09-27 3D 논리 컨테이너 전환 실체가 이미 반영되어 있다. ADR 007의 옛 "아직 `UITransform.height`가 그림 높이를 읽는다(미이행)" 서술은 3D 전환으로 해소되었으므로 옮기지 않는다.
   - 보존할 외부 앵커 확인: [`docs-references.md`](../spec/docs-references.md) L87이 `game-combat.md#1-형태--플레이어는-사각형-적-진영은-원`을, `2026-08-01-input-focus-reset-plan.md` L112가 `code-conventions.md#폴더-구조`를 참조하므로 기존 제목과 절 번호를 그대로 유지한다.

---

## 4. 구현 계획 (핵심 변경 7파일: 정본 5 + 백로그 2)

> **문서 규칙 준수:** 모든 추가·수정 문단에 [`docs-writing-style.md`](../spec/docs-writing-style.md)(자연스러운 한국어 서술형, 영어 용어 조사 결합·비유·굳은 말투 금지, 인과 복원 3원칙)와 [`docs-references.md`](../spec/docs-references.md)(정본 → 결정 기록 링크 금지, 절 번호·앵커 보존, 기각은 머리말 이름·날짜)를 적용한다.

### 4-1. [`ops-build.md`](../spec/ops-build.md) — ADR 001 흡수

> **쉬운 풀이:** 왜 Cocos Creator 3.8 LTS를 쓰는지와 어떤 에셋만 `assets/resources/`에 넣어야 빌드가 불필요하게 커지지 않는지를 빌드 정본에 분명히 적어 둔다.

- **머리말 갱신:**
  - `- **이력:**`에 `2026-12-10 ADR 001 흡수 — Cocos Creator 3.8 LTS 선택 근거, assets/resources/ 동적 로드 배치 원칙, COCOS 4 비이전 영역을 §1.5로 편입했다`를 추가한다.
  - `- **기각:** COCOS 4 / PinK IDE (2026-05-16 — 문서 · 생태계 미성숙)` 줄을 추가한다.
- **`## 1.5 엔진 버전과 assets/resources/ 배치 원칙` 신설** (§1과 §2 사이 끼워 넣기, 기존 §1~§7 번호 보존):
  - **엔진 선택 (Cocos Creator 3.8 LTS, 현행 3.8.8):** 공식 문서·커뮤니티·에디터 생태계가 안정된 3.8 LTS를 사용한다. 엔진 라이선스 조건은 [`ops-licensing.md`](../spec/ops-licensing.md) §2가 소유한다(정본 본문 링크는 동일 폴더 상대 경로 `ops-licensing.md` 사용).
  - **`assets/resources/` 사용 원칙 (Cocos Creator 3.8 공식 매뉴얼 기준):** `resources.load()`로 런타임에 동적 로드하는 에셋(JSON 데이터·카탈로그·동적으로 불러오는 폰트나 스프라이트 등)만 `game/assets/resources/` 아래에 둔다. 씬이나 프리팹에서 직접 참조하는 에셋과 `resources/` 안의 다른 에셋에 의해서만 의존되고 `resources.load()`로 직접 부르지 않는 에셋은 `resources/`에 넣지 않는다. 불필요한 에셋을 `resources/`에 두면 `config.json`이 커지고 빌드 시 미사용 에셋 자동 제거와 JSON 자동 병합 최적화가 방해된다. `resources.load()` 호출 경로는 `resources` 기준 상대 경로로 확장자를 빼고 넘긴다.
  - **COCOS 4 비이전 영역:** 3.8 LTS의 OOP 컴포넌트(`@ccclass` · `@property`)와 Cocos Creator IDE 워크플로는 ECS · PinK IDE 기반인 COCOS 4로 그대로 이전되지 않는다. 반면 `logic/` 순수 TypeScript 게임 규칙과 씬 계층 설계는 엔진 버전과 독립적으로 이전할 수 있다.

### 4-2. [`code-conventions.md`](../spec/code-conventions.md) — ADR 002 · 003 흡수 및 384행 정정

> **쉬운 풀이:** 순수 로직과 컴포넌트의 경계를 표로 또렷하게 정리하고, Vitest 자동 테스트와 수동 인게임 테스트를 어떻게 나누는지를 코드 컨벤션에 바로 찾아볼 수 있게 넣는다.

- **머리말 갱신:**
  - `- **이력:**`에 `2026-12-10 — ADR 002 · 003 흡수: 폴더 구조에 logic/ 대 Component 분리 기준 표를 보강하고 테스트 전략 절을 신설했으며, 다국어 절의 런타임 계약 중복을 code-i18n.md §0으로 위임하고 LocalizedLabel 해제 설명을 현행 코드에 맞췄다`를 추가한다.
  - `- **기각:** cc 모듈 모의 객체(mock) 기반 컴포넌트 유닛 테스트 (2026-05-23 — 설정 복잡도 · 엔진 API 변경 시 유지보수 부담)` 줄을 추가한다.
- **`## 폴더 구조` 보강** (제목·앵커 `#폴더-구조` 유지):
  - 기존 폴더 트리와 설명 문단 바로 아래에 `logic/`에 넣는 것(게임 규칙 계산 · 데이터 파싱/변환 · 순수 상태 전이)과 `Component`에 남기는 것(`onLoad`/`update`/`onDestroy` 라이프사이클 · `@property` 인스펙터 연결 · 싱글톤 등록/해제 · `director`/`node`/`instantiate` 등 `cc` API 호출)을 가르는 4행 표를 추가한다.
- **`## 테스트 전략` 신설** (`## 폴더 구조`와 `## 다국어(i18n)` 사이):
  - **경계 표:** Vitest 자동 테스트(`tests/` 아래, Node 환경 `vitest.config.ts`, `cc` 모듈 모의 객체(mock) 사용 금지 — `logic/` 순수 모듈, 데이터 파싱/변환, 워크플로·문서·도구 순수 로직) 대 수동 인게임 테스트(Component 라이프사이클, 스폰·씬 전환·렌더링, `@property` 직렬화 및 에디터 배선).
  - **TDD 흐름:** 새 기능은 실패하는 테스트(RED) → 구현(GREEN) → 리팩터 → Component 껍데기 작성 순으로 진행하고, 버그 수정은 재현 테스트를 먼저 세운 뒤 고친다.
  - **에디터 검증 주의점:** 수동 테스트 전 QA 문서와 에디터 조립 절차는 [`../workflow/qa-setup.md`](../workflow/qa-setup.md)를 따른다. 특히 기존 `@property` 필드명을 바꾸면 씬 파일의 이전 참조가 끊어지므로 재연결이 필요하고, `director.loadScene()` 대상 씬을 새로 추가할 때는 Build Settings의 Scenes 목록 포함 여부와 씬 파일명 일치를 함께 확인한다.
- **`## 다국어(i18n)` 단일 소유권 정리 및 384행 정정:**
  - 363~377행의 런타임 폴백 체인·스키마 해석 계약은 [`code-i18n.md`](../spec/code-i18n.md) §0으로 포인터만 남겨 이중 소유를 해소하고(정본 본문 링크는 동일 폴더 `code-i18n.md`), 이 문서에는 코드·콘텐츠 작성 규율(`logic/` 표시 문자열 금지, `{param}` 템플릿, 중첩 키 선해석, 키 네이밍, 데이터 언어 중립, `ko.json`의 `desc` 작성 의무)만 유지한다.
  - 384행 `LocalizedLabel가 onEnable 등록 / onDisable·onDestroy 해제, setLanguage·onReady가 순회 refresh`를 `언어 변경 갱신은 I18n 싱글톤의 명시적 레지스트리로 처리하며(이벤트 버스 · 매 프레임 폴링 금지), 등록 · 해제(onEnable / onDisable)와 I18n._refreshAll() 순회 라이프사이클은 code-i18n.md §1~§3을 따른다`로 현행 실체와 일치시킨다.

### 4-3. [`workflow/README.md`](../workflow/README.md) — ADR 004 흡수

> **쉬운 풀이:** 워크플로가 왜 단일 `phase`와 CLI·편집 잠금 훅 구조로 되어 있는지, 그리고 도구가 실제로 강제하는 범위와 사람·규율에 맡기는 경계가 어디까지인지를 워크플로 입구 문서에 투명하게 남긴다.

- 기존 1~40행의 7단계 표, Antigravity 생각 레벨 안내, 단독 실행 명령 목록, `## 새 문서를 넣는 법`은 테스트 보호 문자열을 포함해 그대로 유지한다.
- 문서 하단에 **`## 설계 원칙과 경계`** 절을 추가한다.
  - **왜 단일 `phase` + CLI 단일 작성자 + 편집 잠금 훅인가:** 여러 참/거짓(boolean) 플래그를 AI가 JSON으로 직접 편집하면 사용자 검증 중 버그 발견 시 복귀 경로가 비고, 재검증 초기화가 비대칭으로 흐르며, 상태 파일 우회 편집과 이전 슬라이스 잠금 잔존 문제가 생긴다. 이를 막기 위해 상태의 단일 진실을 `.claude/workflow-state.json`의 `phase` 하나로, 상태 기록 주체를 `.claude/workflow.mjs` CLI 하나로 모았다. `rework`가 사용자 검증에서 구현으로 돌아가는 복귀 경로를 열고, `invalidate`가 검증 중 코드 변경 시 판단 검사(`/cso` · 리뷰) 통과 표시와 정본 갱신 선언을 초기화하며 QA 문서 지문을 새로 찍는다(마지막 통합 검사 기록값과 `cso_commit`은 유지).
  - **핵심 파일 배치 (4행 표):** `.claude/workflow.mjs`(상태 단일 작성자 CLI 및 게이트 검증), `.claude/hooks/gate-scripts.mjs`(상태 파일 · `game/assets/**/*.meta` 상시 차단 및 단계별 코드·테스트·설정 파일 편집 잠금 — Antigravity 래퍼 `.agents/hooks/gate-scripts-agy.mjs`가 같은 판정 로직을 공유하며, 상세 범위와 한계는 [`../spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md) §5 참조), `.claude/workflow-state.json`(`phase` 단일 진실 상태 파일), `.claude/settings.json` · `.agents/hooks.json`(훅 등록 설정).
  - **기계 강제 대 신뢰 기반 경계:**
    - **기계가 차단하는 것:** `workflow-state.json` 및 `game/assets/**/*.meta` 직접 편집 상시 차단, 비허용 단계의 코드·테스트·검사 설정 파일 편집 차단, `approve-plan`의 계획 문서 존재 확인, `ready-impl`의 QA 문서·테스트 존재 및 RED 확인(테스트 통과와 실행기 오류를 모두 차단), `start-verification`의 통합 검사(biome·타입·전체 테스트) GREEN 확인, `pass review`의 QA 문서 확정·지문 확인 및 정본 선언 확인과 통합 검사 재실행(실패 시 판단 검사·정본 선언 자동 초기화), `approve-pr`의 타입 검사·`.meta` 누락 검증.
    - **신뢰(규율)에 남는 것:** 사람 게이트(`기획시작`·`계획 승인`·`PR 승인`·`리워크`)는 사용자가 키워드를 입력한 뒤 AI가 CLI를 실행하는 방식이며(Antigravity는 훅·승인창이 보조한다), RED 검증은 테스트 파일 문법·임포트 실패와 의도한 실패 단언을 구분하지 못하므로 단언의 질은 규율에 의존한다. 독립 코드 리뷰의 깊이와 실제 수행 여부·비-`wf`/머지 하네스 강제(`F160`), 검증 통과 뒤 코드 수정 시 `invalidate` 누락(`F120`), 셸 명령을 통한 편집 우회 차단(`F129`)도 별도 보강 대상이다.

### 4-4. [`code-i18n.md`](../spec/code-i18n.md) — ADR 005 흡수

> **쉬운 풀이:** 다국어 가이드 맨 앞에 왜 Cocos 내장 L10N이나 외부 라이브러리 대신 자체 경량 `t()` 방식을 골랐는지와 카탈로그 구조·폴백 규칙 요약을 채워 넣어, 방식 결정의 근거가 사라지지 않게 한다.

- **머리말 갱신:**
  - `- **이력:**`에 `2026-12-10 — ADR 005 흡수: 자체 경량 t() 방식 채택 근거와 카탈로그 스키마 · 폴백 체인 런타임 계약을 §0으로 편입하고 기각 후보를 머리말에 기록했다`를 추가한다.
  - `- **기각:** Cocos 네이티브 L10N (2026-06-02 — 가상 모듈 · 재시작 유발 · 리뷰 곤란) · 외부 i18n 라이브러리(i18next 등, 2026-06-02 — 어댑터 · 의존성 과다)` 줄을 추가한다.
- **`## 0. 방식 선택 — 자체 경량 t()` 신설** (`## 1.` 앞, 기존 §1~§8 번호 보존):
  - **채택 근거 (현재 기준 간결 서술 — 기각 후보 비교 상세는 `2026-06-02-i18n-foundation-plan.md`에 보존됨):** 외부 의존성 없는 평문 JSON 카탈로그(`resources/i18n/<lang>.json`) + 순수 로직(`logic/I18nLogic.ts`) + 싱글톤(`systems/I18n.ts`) + UI 래퍼(`ui/LocalizedLabel.ts`) 구조다. 평문 JSON이라 텍스트 diff와 리뷰가 가능하고, 순수 로직이 `cc`에 의존하지 않아 Vitest로 조회·치환·폴백을 자동 검증할 수 있으며, 게임 재시작 없이 언어를 바꿀 수 있다.
  - **카탈로그 스키마와 폴백 런타임 계약 (이 문서가 단일 소유):** 소스 언어(`ko.json`)는 `{ message, desc?, params? }` 객체, 대상 언어(`en.json` 등)는 평문 문자열을 쓰며, 런타임 `I18nLogic`은 키마다 객체와 문자열을 모두 처리한다(`desc` · `params`는 런타임에 무시). 폴백 순서는 활성 언어 → `ko` → 키 자체이며, 대상 언어의 빈 문자열은 미번역으로 보고 `ko`로 내린다. 치환 인자가 빠진 `{param}` 토큰은 지우지 않고 그대로 노출해 개발 중 누락을 드러내며, 카탈로그 로드 실패·지연 시에도 `t()`는 키 폴백으로 크래시 없이 동작한다. 표시 문자열 · 데이터 언어 중립 작성 규율은 [`code-conventions.md`](../spec/code-conventions.md) 다국어 절이 소유한다(정본 본문 링크는 동일 폴더 `code-conventions.md`).

### 4-5. [`game-combat.md`](../spec/game-combat.md) — ADR 006 · 007 보강

> **쉬운 풀이:** 이미 대부분 반영되어 있는 전투 판정 정본에 과거 기각·반전 기록과 v2 세로 보스 특례 유보, 그리고 스킨을 본체보다 작게 그리면 안 되는 이유만 빠짐없이 보강한다.

- **머리말 갱신:**
  - `- **이력:**`에 `2026-12-10 ADR 006 · 007 흡수 마감 — 기각 · 반전 기록을 머리말에 올리고, v2 세로 보스 특례 유보(§1)와 스킨 축소 금지 인과(§3)를 보강했다` 및 반전 이력 `2026-07-23 플레이어 피해 판정을 사각형(AABB)으로 확정(단일 원 유지 + 작게 그리기 반전, §1)`을 일관되게 기록한다.
  - `- **기각:** 플레이어 · 적 단일 원 유지 + 작게 그리기 (2026-07-23 반전 — 4방향 세로 전신 캐릭터 채택) · 플레이어 이동 충돌 사각형 통일 (2026-07-23 — 모서리 걸림)` 줄을 추가한다.
- **§1 보강 (제목·앵커 `#1-형태--플레이어는-사각형-적-진영은-원` 유지):**
  - 보스 문단(23행) 말미에 한 문장을 더한다: 향후(v2) 세로로 긴 보스가 꼭 필요해지면 인스턴스가 하나뿐이므로 공간 그리드 공유 경로를 건드리지 않는 별도 사각형 특례를 그때 검토할 수 있으나, 현재는 두지 않는다.
- **§3 보강 (55행):**
  - "아이템·스킨 디자인은 본체 실루엣의 비율과 크기를 최대한 유지한다." 뒤에 실패 증상(인과)을 덧붙인다: 본체보다 크게 그린 스킨은 장식에 닿아도 맞지 않아 공정성이 유지되지만, 본체보다 작게 그린 스킨(예: 치비 체형)은 닿지 않았는데 맞는 억울한 피격을 만든다. 따라서 크기가 커지는 쪽만이 아니라 작아지는 쪽도 함께 막는다.

### 4-6. 백로그 갱신 ([`backlog-docs.md`](../backlog-docs.md) · [`backlog-implement-archive.md`](../backlog-implement-archive.md))

> **쉬운 풀이:** `F75`가 1차 정본 흡수 단계를 진행 중임을 문서 백로그에 표시하고, 폐기가 결정된 `F121`은 승인 후 마무리 단계에서 열린 표에서 빼 아카이브로 옮긴다.

- **`implementation` 단계 ([`backlog-docs.md`](../backlog-docs.md) — Draft PR에서 본문 변경까지 전부 검토받는다):**
  - `F75` 행: 상태를 `진행중(adr-retire-absorb — 1차 정본 흡수)`로 바꾸고, 본문(요약·왜)에 1차 정본 흡수(`001`~`007` → 정본 5종) 진행 및 남은 2차 작업(`docs/decisions/` 삭제 · 층 참조 제거) 분리를 반영하며 출처에 이 계획 문서 링크를 더한다.
  - `F121` 행: 상태를 정본 어휘(`backlog.md` 머리말 표)에 맞춰 `진행중(adr-retire-absorb — 폐기 이관 예정)`으로 표시하고, 2026-12-10 사용자 폐기 결정 사유와 이 계획 문서 링크를 덧붙인다.
  - `backlog-docs.md` L44 절 소개 문장("F96은 「항상 읽는다」 문서의 부피를, F121은 전이할 때마다 배달되는 절차 문서의 부피를 다룬다.")에서 이미 완료·폐기 이관되는 `F96` · `F121` 언급을 걷어 아카이브된 ID 잔존을 정리한다([`user-verification.md`](../workflow/user-verification.md) L13).
- **`pr-ready` 단계 ([`user-verification.md`](../workflow/user-verification.md) L15 · [`pr-ready.md`](../workflow/pr-ready.md) L5 준수 — 상태 표시와 아카이브 1줄 이동만 허용, 본문 편집 금지):**
  - 이 계획 문서 상태를 `완료`로 변경한다.
  - [`backlog-docs.md`](../backlog-docs.md)의 `F75` 상태 열만 `열림(1차 정본 흡수 완료 — 2차 폴더 삭제 · 참조 제거 남음)`으로 확정한다.
  - [`backlog-docs.md`](../backlog-docs.md)에서 `F121` 행을 제거하고 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 하단(`F117` 아래)에 `### 폐기 — 배달 절차 문서 10,000자 감축 불필요 (2026-12-10)` 절로 1줄 이관한다(`F164`와 동일한 형식).

---

## 5. 검증 계획 및 수동 확인 항목

- **워크플로 경로 (`qa-setup`):**
  - 신규 테스트 코드나 런타임 로직 변경이 없으므로 `pnpm wf skip-test "<사유>"`를 기록한다.
  - `game/**` 변경이 없는 문서 전용 슬라이스이므로 `pnpm wf skip-qa "<사유>"`를 기록하고 아래 수동 확인 항목으로 검토한다.
- **정본 등록 (`verification`):** 수정한 정본 5종을 모두 `pnpm wf canon-done <경로>`로 상태 파일에 등록한다.
  - `docs/development/spec/ops-build.md`
  - `docs/development/spec/code-conventions.md`
  - `docs/development/workflow/README.md`
  - `docs/development/spec/code-i18n.md`
  - `docs/development/spec/game-combat.md`
- **자동 검증 (`verification`):**
  - **주의:** `DocLinks.test.ts`는 `git ls-files` 추적 목록으로 링크 대상 실재를 판정하므로, `backlog-docs.md`에서 링크하는 이 신규 계획 문서를 `git add`로 먼저 스테이징한 뒤 `pnpm wf start-verification` · `pnpm wf check-links`를 실행한다.
  - `pnpm wf verify` (전체 vitest — `CanonDoc.test.ts` · `ClaudeMdSplit.test.ts`(의무 독서 예산 38,000자 포함) · `DocLinks.test.ts` · `DocsReferences.test.ts` · `DocsHygiene.test.ts` · `WfGateAndHookPolish.test.ts` · `WfReviewerAndOps.test.ts` 포함 — + `biome` + `tsc`)
  - `pnpm wf check-links` (정본 → 결정 기록 링크 0건, 앵커 및 상대 링크 정합 확인)
  - `pnpm wf check-docs` (절차 문서 목록 정합 확인)
- **수동 확인 항목 (리뷰 · Draft PR 사용자 검증용):**
  - [ ] ADR 001~007의 살아 있는 결정·근거·기각 이력이 빠짐없이 각 소유 정본 5종에 옮겨졌고, 낡은 스냅샷(`vitest.config.ts` 옛 경로, ADR 004 옛 4플래그·단일 폴더 잠금, ADR 007 미이행 서술 등)은 배제되었는가
  - [ ] 정본 5종에 `sessions/` 또는 `decisions/`로 나가는 링크가 0건이고, 기존 절 번호와 외부 앵커(`#폴더-구조`, `#1-형태--플레이어는-사각형-적-진영은-원` 등)가 보존되었는가
  - [ ] `code-conventions.md` 수정 후 `CLAUDE.md` 의무 독서 합계가 38,000자 상한 대비 충분한 여유(4,500자 이상)를 유지하는가
  - [ ] `workflow/README.md`의 기존 테스트 보호 문자열(`요청 시 선택` · `set-reviewer` · `PHASE_MIN_EFFORT` · 7단계 표)이 손상되지 않았는가
  - [ ] `backlog-docs.md`의 `F75` 진척 표기와 `F121` 폐기 예고(및 `pr-ready` 아카이브 이관 계획)가 정확한가
- **독립 리뷰 (`pass review`) 및 확정 리뷰어:**
  - 사용자 확정 리뷰어인 **`gpt`**(Codex CLI 독립 리뷰)로 전체 diff의 ADR 대조·정본 참조 규칙·문체·절 번호 보존 여부를 검토한다.
