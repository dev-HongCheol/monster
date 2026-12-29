# F141 분류색 4종 가산 블렌딩 비교판 계획 (`f141-category-color-additive`)

- **작성일:** 2026-12-29
- **브랜치:** `feat/f141-category-color-additive`
- **상태:** 계획 중
- **정본:** [`design-roadmap.md`](../../planning/design-roadmap.md) — UI 2층 L2-3 · 마법 이펙트(§4.1 · §9) 상태에 F141 가산 블렌딩 비교판 추가를 반영한다
- **백로그:** `F141` 상태 갱신([`backlog.md`](../backlog.md) §A), 후속 슬라이스 `F199`(`A1-light`) · `F200`(`A4`) 신규 등재([`backlog.md`](../backlog.md) §E). [`next-up.md`](../next-up.md)는 메인 작업 폴더(`F186b1`→`F186b2`) 단일 소유로 유지해 병합·2,048B 상한 레이스를 막고, 디자인 배치 진행 현황·다음 작업은 비추적 `docs/temp/design-batch/INDEX.md`에 지속 갱신한다
- **코드 리뷰어:** `gpt` (`codex exec`, `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 배경과 문제 정의

마법 이펙트 첫 게이트 QA([`magic-effect-gate-test.md`](../../qa/magic-effect-gate-test.md) §5.3)에서 기존 분류색을 가산 블렌딩 이펙트에 적용했을 때 세 가지 문제가 확인되어 `F141`이 열렸다. 화염은 지나치게 주황빛이 강하고, 번개는 가산 블렌딩으로 여러 겹이 겹치면 눈이 부시고 번개 느낌이 사라지며, 얼음은 너무 밝고 순해 얼음으로 읽히지 않았다.

이후 UI 2층 비교판([`palette-board.html`](../../../tools/ui/palette-board.html))에서 정상 시야와 색각 1·2·3형(Machado 2009 행렬) 모두에서 OKLab 색거리 `0.22` 이상을 만족하는 후보 가(`#e34716` · `#66bbe3` · `#f4ea68` · `#5460ba`)와 후보 나(`#e34716` · `#2ebff7` · `#f4ea68` · `#146db7`)로 범위를 좁혔다. 그러나 기존 `palette-board.html`은 UI 28행 의미색과 레벨업 카드 배치를 검토하는 도구여서, 이펙트 겹침을 평평한 원 두 개(`18px` 오프셋)로만 보여 준다. 이 상태로는 전투 중 폭발·발사체가 **1겹 · 3겹 · 8겹**으로 쌓일 때 중심부가 얼마나 하얗게 타는지(백화)와, 어두운 밤 바닥 3종 위에서 화염·얼음·번개가 유지되는지 육안으로 최종 판정할 수 없다.

또한 이번 작업은 MVP1 최소 디자인 3연속 슬라이스(`A2 → A1-light → A4`)의 1차 슬라이스다. 1차에서 `F141` 가산 비교판을 정식 `pnpm wf` 경로로 추가하고, 이어지는 2차(`F199`: UI 3층 경로 게이트와 MVP1 최소 3화면 표)와 3차(`F200`: 중앙 고정 전투 배경 규격 초안)를 [`backlog.md`](../backlog.md) §E에 등록한다. 두 작업 폴더가 동시에 [`next-up.md`](../next-up.md)를 수정해 발생하는 병합 충돌과 2,048B 상한 레이스를 피하기 위해, [`next-up.md`](../next-up.md)는 메인 작업 폴더(코드 P0 트랙)가 단독 소유하고 디자인 워크트리의 실시간 현황과 다음 작업 순번은 비추적 `docs/temp/design-batch/INDEX.md`에 계속 갱신한다.

---

## 2. 설계 방식 결정과 대안 비교

- **설계 스킬 선택:** **내장 설계 점검 직행(외부 스킬 미호출).** 요구사항, 기존 색상·수식 출처([`palette-board.html`](../../../tools/ui/palette-board.html)), 변경 파일 4개가 이미 명확하게 잠긴 소형 도구·문서 슬라이스이며 게임 런타임 코드(`game/**`)를 수정하지 않기 때문이다.

### 대안 비교

1. **비교판 배치 방식 — 기존 `palette-board.html` 확장 vs 독립 파일 `tools/ui/category-color-additive-board.html` 신설(채택)**
   - `palette-board.html`은 이미 417줄이며 UI 2층 28행 의미색 표와 충돌 쌍 판정 기록을 맡는다. 여기에 1·3·8겹 Canvas 가산 시뮬레이터를 합치면 도구 역할이 뒤섞이고 파일이 비대해진다.
   - `tools/ui/`의 기존 단일 목적 파일 관례(`cvd-sim.html`, `text-size-board.html`, `font-board.html`, `luma-band.html`, `palette-board.html`)를 따라 `tools/ui/category-color-additive-board.html`로 분리한다.
2. **가산 블렌딩 렌더 방식 — CSS `mix-blend-mode: plus-lighter` 단독 vs Canvas 2D `globalCompositeOperation = 'lighter'` + 후단 색각 변환(채택)**
   - CSS `plus-lighter`는 브라우저 엔진에 따라 지원 편차가 있고, 색각 변환을 가산 이전 색상 변수에 적용하면 가산 합성으로 채널이 255에 포화된 뒤 색각에서 어떻게 보이는지가 왜곡된다.
   - Canvas 2D `'lighter'`는 모든 모던 브라우저가 표준으로 지원한다. 또한 어두운 바닥 위에 1·3·8겹을 원래 RGB로 먼저 가산 합성해 포화 클램핑을 적용한 뒤, 픽셀 버퍼(`ImageData`)에 Machado 2009 색각 행렬을 통과시키면 물리적 순서(가산 포화 → 색각 인지)를 정확히 재현하면서 중심 백화율까지 수치로 계산할 수 있다.

---

## 3. 성공 기준과 범위 밖

### 성공 기준

1. `tools/ui/category-color-additive-board.html`을 외부 네트워크 의존성이 전혀 없는 단일 HTML 파일로 추가해 브라우저에서 직접 열어 육안 판정할 수 있다.
2. [`palette-board.html`](../../../tools/ui/palette-board.html)과 동일한 Machado 2009 색각 행렬(정상 · 1형 · 2형 · 3형 · 넷 나란히), OKLab 거리 수식(`≥ 0.22` 판정), 밤 바닥 3종(`#18223a` · `#404f6c` · `#505050`), 패널(`#161d2e`), HUD 판(`#0a0e18d9`) 값을 재사용한다.
3. 화염 · 얼음 · 번개에 대해 **1겹 · 3겹 · 8겹** 가산 블렌딩과 겹침 강도(입자 1겹 불투명도 · 집중/분산 배치) 조절, 중심 백화율 표시를 제공한다. `support`는 오라 형태이므로 가산 겹침 행에서 제외하고 HUD 슬롯과 카드/서재 분류 표식으로만 비교한다.
4. 분류색 후보 4열(후보 가 · 후보 나 · 후보 다[번개 눈부심 억제 변형] · 현재 코드 참고)과 직접 미세 조정 열, 선택 결과 마크다운/평문 복사 기능을 제공한다.
5. [`design-roadmap.md`](../../planning/design-roadmap.md)와 [`backlog.md`](../backlog.md)(Hot↔Cold 중복 0건, `next-up.md` 비침범)를 정합하게 갱신하고, 로컬 작업 현황 허브 `docs/temp/design-batch/INDEX.md`에 진행 상태와 다음 작업(`F199`·`F200`)을 동기화한다.

### 범위 밖 (비목표)

- `game/` 코드·데이터·씬·프리팹·`.meta` 수정 (최종 분류색 코드 반영은 [`backlog-implement.md`](../backlog-implement.md)의 `F146`이 담당하며, 반영 전 Cocos WebGL 인게임 스모크 1회가 필요하다)
- [`next-up.md`](../next-up.md) 수정 (메인 작업 폴더와 병행 시 병합·2,048B 상한 레이스를 막기 위해 메인 코드 트랙 단일 소유로 유지한다)
- [`art-direction.md`](../../design/spec/art-direction.md) §4.2와 [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §7.2의 확정값 승격 ([`design-roadmap.md`](../../planning/design-roadmap.md) §0·§7 원칙상 Cocos 실측 확인 전에는 정본 값을 승격하지 않는다)
- `F199`(`A1-light` UI 3층), `F200`(`A4` 맵 규격), `F115`(`A3` 마법진), `F148`(`A5` 적 도구 이관), `F140`(적 상태 색 층)의 구현

---

## 4. 상세 구현 사양

### 4.1 가산 블렌딩 분류색 비교판 (`tools/ui/category-color-additive-board.html`)

> **쉬운 풀이:** 브라우저에서 바로 열어 어두운 밤 바닥 3종 위에 화염·얼음·번개 마법이 1겹·3겹·8겹 겹칠 때 눈부심과 색 유지 여부를 한눈에 비교하고, 색각 시뮬레이션과 결과 복사까지 끝내는 독립 HTML 비교판이다.

#### A. 비교 후보 4세트 (수치 사전 검증 완료)

모든 수식은 [`palette-board.html`](../../../tools/ui/palette-board.html)의 Machado 2009 행렬과 OKLab 거리(`dE`) · WCAG 대비비(`ratio`)를 그대로 사용한다. 현재 코드 기준값은 [`SpellVisual.ts`](../../../game/assets/scripts/logic/spell/SpellVisual.ts)의 RGB(`[255, 90, 50]` · `[90, 190, 255]` · `[255, 230, 60]` · `[255, 255, 255]`)에서 가져온다.

| 후보 | 화염 (`CAT_FIRE`) | 얼음 (`CAT_ICE`) | 번개 (`CAT_LIGHTNING`) | 보조 (`CAT_SUPPORT`) | 3종 최소 OKLab 거리 (4시야, 기준 `≥ 0.22`) | 비고 |
|---|---|---|---|---|---|---|
| **후보 가 (UI 2층 1차)** | `#e34716` | `#66bbe3` | `#f4ea68` | `#5460ba` | `0.239` (얼음-번개, 3형) | 2026-10-29 1차 선정값 · 번개 휘도 `0.791` |
| **후보 나 (`palette-board` 내장)** | `#e34716` | `#2ebff7` | `#f4ea68` | `#146db7` | `0.226` (얼음-번개, 3형) | 채도 높은 청색 얼음 · 파랑 support |
| **후보 다 (번개 억제 · 얼음 심청)** | `#dc3d18` | `#46a6df` | `#e4d248` | `#5460ba` | `0.238` (얼음-번개, 3형) | 번개 휘도 `0.631`(-20% 완화) · 패널 대비 전 항목 `≥ 3.01` |
| **현재 코드 참고 (`SpellVisual.ts`)** | `#ff5a32` | `#5abeff` | `#ffe63c` | `#ffffff` | `0.223` (얼음-번개, 3형) | 비교 기준선 · support 흰색 |

추가로 **직접 미세 조정(커스텀)** 슬롯 1세트를 제공해 사용자가 선택한 후보에서 4색의 color picker 또는 6자리 hex를 바로 고쳐 1·3·8겹 가산과 OKLab 거리(`≥ 0.22`) 변화를 실시간 확인할 수 있게 한다.

#### B. 화면 구성과 조작 컨트롤

1. **상단 컨트롤 바:**
   - **시야:** 정상 / 1형 적색약 / 2형 녹색약 / 3형 청색약 / 넷 나란히
   - **밤 바닥 3종:** `#18223a`(중앙값 쪽 네이비, 휘도 `0.016`) / `#404f6c`(상한 쪽 네이비, 휘도 `0.078`) / `#505050`(띠 상한 회색, 휘도 `0.080`)
   - **입자 1겹 불투명도(`alpha`):** `0.25` ~ `0.60` 슬라이더(기본 `0.38`, `ParticleSystem2D` 중첩 감도 조절용)
   - **겹침 패턴:** `집중 겹침(폭발 중심)` / `소폭 분산(다발 발사체·꼬리)` 토글
   - **상태 초기화 버튼:** `localStorage` 저장값을 지우고 기본값 복원
2. **1절 — 1겹 · 3겹 · 8겹 가산 블렌딩 비교 그리드 (화염 · 얼음 · 번개):**
   - 후보마다 1열씩 배치하며, 각 열 안에 화염 · 얼음 · 번개 × 1겹 · 3겹 · 8겹 Canvas 타일을 나란히 그린다.
   - **렌더링 파이프라인 (물리 순서 보장):**
     1. 오프스크린 또는 타일 Canvas에 선택된 밤 바닥 색을 칠한다.
     2. `ctx.globalCompositeOperation = 'lighter'`로 설정하고, 방사형 그라데이션(중심 `rgba(r,g,b,alpha)` → 외곽 70% `rgba(r,g,b,0)`)을 1회 · 3회 · 8회 겹쳐 그린다(분산 모드에서는 결정적 소폭 오프셋을 적용해 흔들림 없는 재현성을 보장한다).
     3. 합성 완료된 픽셀 버퍼에서 중심 영역(반경 내 유효 픽셀)의 **채널 포화 백화율**(R·G·B 중 2개 이상이 `≥ 250`에 닿은 픽셀 비율 %)을 계산해 타일 하단에 작은 수치로 표기한다.
     4. 선택된 시야가 1형·2형·3형이면 최종 RGB 픽셀에 Machado 2009 선형 행렬을 적용해 Canvas에 출력한다.
   - `넷 나란히` 선택 시에는 시야별로 묶어 4시야 결과를 세로로 연속 출력한다.
3. **2절 — `support` 포함 UI 맥락 비교 (HUD 슬롯 · 카드/서재 분류 표식):**
   - `support`는 전투 중 오라 형태라 가산 겹침에서 제외하고, 4색 전부(`fire` · `ice` · `lightning` · `support`)를 실제 UI 2층 토큰(`HUD_PLATE` `#0a0e18d9` 위 슬롯 아이콘, `PANEL_BG` `#161d2e` 위 분류 점+라벨, `TEXT_SECONDARY` `#d0c9b9`) 위에 표시한다.
   - 패널 대비비(`≥ 3.0`)와 HUD 판(띠 상한 `#505050` 위 합성) 대비비를 자동 표시한다.
4. **3절 — 분류색 OKLab 거리 검증표 & 직접 미세 조정:**
   - 선택된 후보(또는 직접 편집값)의 화염·얼음·번개 3쌍 × 4시야 OKLab 거리를 표로 보여 주고, `≥ 0.22` 통과/실패를 색상과 텍스트(`통과` / `미달`)로 함께 표시한다(색만으로 구분 금지 — L1-8 준수). `support` 쌍은 기준 밖 참고값으로 흐리게 표시한다.
5. **4절 — 판정 기록 및 복사:**
   - 선택한 후보 라디오 값, 최종 4색 hex, 최소 OKLab 거리, 8겹 백화율 요약, 사용자 메모를 조합한 텍스트를 `<pre>`에 표시하고 **결과 복사** 버튼을 제공한다.

#### C. 보안 · 안정성 경계 (`tools/**` `CSO_PATHS` 준수)

- 외부 CDN·폰트 링크·네트워크 요청을 일절 포함하지 않는다.
- 사용자 입력(`memo`, 커스텀 hex)은 DOM 출력 시 `innerHTML` 문자열 결합에 넣지 않고 `textContent`·`value`·DOM API로만 반영하며, hex 입력과 `localStorage` 복원값은 엄격한 정규식(`/^#[0-9a-f]{6}$/i`)과 허용 목록(바닥·시야·후보 인덱스)으로 검증한다.
- `localStorage` 읽기·쓰기는 `try/catch`로 감싸 로컬 파일(`file://`)이나 저장 차단 환경에서도 오류 없이 기본값으로 동작한다.
- 클립보드 복사 실패 시 `window.getSelection().selectAllChildren` 폴백으로 안전하게 선택해 준다.

---

### 4.2 정본 · 백로그 · 로컬 작업 현황 동기화

> **쉬운 풀이:** 새로 만든 가산 비교판과 후속 디자인 항목(`F199`·`F200`)을 디자인 로드맵과 `backlog.md`에 반영하고, `next-up.md`는 메인 폴더와 충돌하지 않게 비워 두는 대신 로컬 임시 폴더의 `INDEX.md`에 실시간 진행 현황과 다음 순번을 기록한다.

1. **[`design-roadmap.md`](../../planning/design-roadmap.md) (정본 갱신 — `wf canon-done` 대상):**
   - §2 마법 이펙트 행·§3.3 `L2-3` 확인 조건·§4.1·§9 표에 `tools/ui/category-color-additive-board.html` 비교판 구축 완료 및 육안 최종 판정 · `F146` 코드 반영(Cocos WebGL 인게임 스모크 포함) 대기 상태를 간결히 기록한다.
   - [`docs-references.md`](../spec/docs-references.md) §2·§11을 지켜 정본 안에서 `sessions/` 링크, 머리말 `이력:`/`최종 갱신:`, 과거 정정 서사를 넣지 않는다.
2. **[`backlog.md`](../backlog.md) (§A `F141` 갱신 + §E `F199`·`F200` 신규 등재):**
   - §A `F141` 행 상태를 `열림(가산 비교판 완료 — 육안 판정 · F146 코드 반영 대기)`로 갱신하고(사용자 검증 단계에서 최종 후보가 확정되면 `pr-ready` 상태 확정 시 확정 후보 hex와 `HTML 가산 판정 완료 — F146 코드 반영 · 인게임 스모크 대기`를 함께 반영), `tools/ui/category-color-additive-board.html` 경로를 남긴다.
   - §E(게임필 · 아트)에 미사용 번호 확인을 마친 후속 2건 **`F199`**(`A1-light`: UI 3층 제작 경로 게이트 + MVP1 최소 3화면 표)와 **`F200`**(`A4`: 중앙 고정 전투 배경 규격 초안 + `luma-band.html` 실측 체크리스트)을 등재한다.
   - **병행 작업 ID 채번 안전장치:** PR 머지 직전(`pr-ready`)에 `git fetch origin`을 실행해 `origin/main`의 4개 백로그 파일에서 `F199`·`F200` 중복 여부를 검사한다. 메인 폴더가 해당 번호를 먼저 머지했다면 [`backlog.md`](../backlog.md) 선착순 규칙에 따라 디자인 쪽을 다음 빈 번호로 옮긴다.
3. **[`next-up.md`](../next-up.md) (수정 금지 — 메인 폴더 단일 소유):**
   - 두 작업 폴더의 병합 충돌과 2,048B 상한 레이스를 막기 위해 디자인 워크트리에서는 `next-up.md`를 수정하지 않는다.
4. **로컬 작업 현황 허브 (`docs/temp/design-batch/INDEX.md`, Git 비추적):**
   - 슬라이스 단계가 바뀔 때마다 현재 브랜치·단계·완료 산출물·다음 순번(`F199` → `F200`)을 `docs/temp/design-batch/INDEX.md`에 지속 갱신해 디자인 워크트리 안에서 현황과 다음 작업을 바로 확인할 수 있게 유지한다.

---

## 5. 검증 전략 및 워크트리 환경 전제

- **테스트 · QA 생략 판단 (`qa-setup`):** `game/**`와 순수 게임 로직을 변경하지 않으므로 `qa-setup`에서 `skip-test`와 `skip-qa`를 적용한다.
- **자동 통합 검사 (`start-verification` · `pass review`):**
  - `pnpm wf check-links` (마크다운 링크·앵커 정합)
  - `biome check .` (포맷·린트)
  - `node .claude/typecheck.mjs` (루트 타입 검사; `game/**` 미변경으로 `fullTypecheck` 제외)
  - `vitest run` (`DocsReferences.test.ts`, `DocLinks.test.ts`, `CanonDoc.test.ts`, `BacklogTwoTier.test.ts` 등 전체 회귀 가드)
- **워크트리 선행 준비 (`F118`):** 사용자 확인을 받아 `pnpm install` 및 메인 저장소의 `game/temp/tsconfig.cocos.json`(+ `declarations/`) 복사를 마쳐 `biome`·`typecheck`·`vitest`가 워크트리에서도 정상 동작하도록 맞춘다.
- **사용자 육안 검증 (`user-verification`):** 브라우저에서 `tools/ui/category-color-additive-board.html`을 직접 열어 밤 바닥 3종·색각 4종·가산 1·3·8겹과 `support` UI 표식을 확인하고 최종 후보를 고른다.

---

## 6. 예상 변경 규모 및 설계 완료 후 PR 크기 재점검

완성된 설계의 변경 파일 목록과 구현 사양을 기준으로 크기를 다시 측정했다.

| 변경 파일 | 구분 | 예상 규모 |
|---|---|---|
| `tools/ui/category-color-additive-board.html` | 신규 | HTML/CSS/JS 약 600줄 (게임 프로덕션 코드 0줄) |
| `docs/planning/design-roadmap.md` | 수정 | 상태·확인 조건 약 6~10줄 |
| `docs/development/backlog.md` | 수정 | `F141` 1행 갱신 + `F199` · `F200` 2행 추가 |
| `docs/development/sessions/2026-12-29-f141-category-color-additive-plan.md` | 신규 | 계획 문서 |
| `docs/qa/f141-category-color-additive-review-issues.md` | 신규 | 독립 코드 리뷰(1~3차) 기록 |
| `.claude/lib/vitest-compact.mjs` | 수정 | 사용자 승인(옵션 2): macOS `/var` → `/private/var` 심볼릭 링크 환경의 `toPosixRelativeFromRoot` 정규화 |
| `tests/workflow/helpers/WfAgyHooks.ts` | 수정 | 사용자 승인(옵션 2): 상대 `transcriptPath`의 `process.cwd()` 기준 샌드박스 선택 |
| `tests/workflow/AgyThinkingGateRuntime.test.ts` | 수정 | 사용자 승인(옵션 2): `process.chdir(txRealParentCwd)` 통일 |
| `tests/workflow/WfCliCostTrim.test.ts` | 수정 | 심볼릭 링크 루트 매칭·대소문자 보존·외부 링크 차단 회귀 테스트 추가 |

*(참고: Git 비추적 `docs/temp/design-batch/INDEX.md`는 로컬 작업 현황판으로 별도 갱신하며 PR 변경 집합에 포함되지 않는다. 구현 중 `start-verification`에서 드러난 macOS `/var` → `/private/var` 기존 테스트 실패 3건은 사용자 승인 옵션 2에 따라 이번 PR에 함께 수정해 2,293/2,293 통과시켰다.)*

- **핵심 변경 파일 수:** 4개 (기준 5~8개 이내)
- **예상 프로덕션 코드 줄 수:** 게임 코드 0줄, HTML 비교판 도구 약 280줄 (기준 300~400줄 이내)
- **섞인 관심사 수:** 1개 (`F141` 분류색 가산 블렌딩 판정 보드 추가 및 MVP1 디자인 백로그 동기화)
- **재점검 판정:** **기준 이내 — 단일 슬라이스 유지.**
