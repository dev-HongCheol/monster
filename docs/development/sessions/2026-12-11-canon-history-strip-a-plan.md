# `spec/` 정본 13종 머리말 이력 제거 · 기각 최하단 배치 및 전면 잠금 (`F116` 2a · `F162` 마감) — 계획

- **작성일:** 2026-12-11
- **브랜치:** feat/canon-history-strip-a
- **상태:** 구현 진행 중 (계획 승인 완료)
- **정본:** [`spec/docs-references.md`](../spec/docs-references.md) · [`spec/code-conventions.md`](../spec/code-conventions.md) · [`spec/code-i18n.md`](../spec/code-i18n.md) · [`spec/docs-writing-style.md`](../spec/docs-writing-style.md) · [`spec/game-combat.md`](../spec/game-combat.md) · [`spec/ops-blender-toon.md`](../spec/ops-blender-toon.md) · [`spec/ops-build.md`](../spec/ops-build.md) · [`spec/ops-cocos-assets.md`](../spec/ops-cocos-assets.md) · [`spec/ops-environment.md`](../spec/ops-environment.md) · [`spec/ops-gbrain.md`](../spec/ops-gbrain.md) · [`spec/ops-licensing.md`](../spec/ops-licensing.md) · [`spec/ops-skill-routing.md`](../spec/ops-skill-routing.md) · [`../../design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`../../design/spec/art-direction.md`](../../design/spec/art-direction.md) — `docs/development/spec/`과 `docs/design/spec/` 정본 13종의 머리말 `- **이력:**`을 삭제하고 `- **기각:**` 항목을 문서 최하단 `## 기각된 대안` 절로 옮기며, `wf canon` 구 안내 문구 4곳을 새 템플릿 문구로 치환하고 `docs-references.md` §12의 기계 검사 설명을 `spec/` 전체 적용 기준으로 동기화한다
- **백로그:** [`backlog-docs.md`](../backlog-docs.md) **`F116`** (2a — `spec/` 13종 헤더 이력 제거·기각 최하단 이동·`CanonDoc.test.ts` 전면 잠금. 후속 `planning/` 5종 정리는 2b `canon-history-strip-b`, 본문 이력 서사 걷기는 3차 `canon-history-prose`에서 이어서 종결), **`F162`** (잔여 `spec/` 정본 4종 치환으로 완전 종료 → [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관). [`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md) 3종을 모두 조회한 결과 이번에 함께 닫을 다른 열린 항목은 없다
- **독립 코드 리뷰어:** `gemini` (권장 1순위, 계획 승인과 함께 `pnpm wf set-reviewer gemini` 기록 완료)

---

## 1. 문제와 목표

1차 슬라이스 `canon-history-policy`에서 [`docs-references.md`](../spec/docs-references.md) §11에 정본 이력 완전 폐지, 표준 머리말 4요소(`# 제목` · `> 답하는 질문` · `- **최초 작성:**` · `- **상태:**`), 최하단 `## 기각된 대안` 배치 규칙을 명문화하고 `wf canon` 생성기를 새 규칙에 맞췄다. 그러나 작은 PR 유지를 위해 기존 `spec/` 정본 13종은 미정리 상태로 남겨 두고 [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)에 임시 예외 집합(`LEGACY_HISTORY_CANON`)을 두었다.

그 결과 현재 저장소의 `spec/` 정본 13종에는 아직 세 가지 잔여 문제가 남아 있다.

1. **상단 이력 누적과 컨텍스트 오염 잔존:** 13종의 머리말 `- **이력:**` 합계 **7,554자**와 `- **기각:**` 합계 **1,120자**가 여전히 문서 맨 앞에 놓여 있다(개행 제외 실측, 총 **8,674자**). 특히 `art-asset-spec.md`(이력 1,570자 · 기각 267자)와 `art-direction.md`(이력 960자 · 기각 366자)는 현재 명세를 읽기 전에 폐기된 용어를 대량으로 먼저 노출한다.
2. **임시 예외 목록과 머리말 기각 회귀 구멍:** `CanonDoc.test.ts`가 `LEGACY_HISTORY_CANON` 13종을 예외로 건너뛰고 있으며, 머리말 `- **기각:**` 줄을 막는 단언도 아직 없어서 13종과 신규 정본의 회귀를 완전히 잠그지 못한다.
3. **`F162` 구 템플릿 안내 문구 잔존:** 과거 `wf canon`이 생성한 `spec/` 정본 4종(`game-combat.md` · `ops-blender-toon.md` · `ops-cocos-assets.md` · `ops-licensing.md`)의 도입부에 폐지된 이력 절 안내와 굳은 말투(「이력 절에는 날짜와 무엇이 바뀌었는지만 한 줄 남기고, 그렇게 정한 경위는 그 슬라이스의 세션 문서가 든다.」)가 그대로 남아 있다.

### 성공 기준
- `docs/development/spec/` 11종과 `docs/design/spec/` 2종(총 13종)의 머리말에서 `- **이력:**` 줄이 모두 제거되고, 모든 `spec/` 정본(기존 `docs-glossary.md` · `docs-references.md` 포함 총 15종)의 머리말이 표준 4요소(`# 제목` · `> 답하는 질문` · `- **최초 작성:**` · `- **상태:**`)로 통일된다(`ops-build.md`의 소유권 안내 줄은 `---` 아래 도입부로 이동한다).
- 머리말에 기각 항목이 있던 정본 9종(별도 `- **기각:**` 줄 8종 + `- **이력:**` 줄 끝에 `기각:`이 섞여 있던 `ops-gbrain.md` 1종)의 모든 기각 결정이 유실 없이 각 문서 최하단 `## 기각된 대안` 절로 이동하며, 링크 없이 `docs-references.md` §11 형식으로 정리된다.
- `game-combat.md` · `ops-blender-toon.md` · `ops-cocos-assets.md` · `ops-licensing.md` 4종의 구 템플릿 안내 문구가 `.claude/lib/canon.mjs`의 최신 문구로 치환되고, `F162`가 완료 처리되어 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관된다.
- [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)에서 `LEGACY_HISTORY_CANON` 예외 집합과 실재 검증 테스트가 제거되고, 모든 `spec/` 정본에 대해 `**이력:**` · `**최종 갱신:**` · `**기각:**` · `## 변경 이력` 절 부재가 예외 없이 강제된다(`renderCanonDoc` 단위 테스트에도 `**기각:**` 부재 추가).
- [`docs-references.md`](../spec/docs-references.md) §12의 기계 검사 표가 「모든 `spec/` 정본의 머리말(이력·최종 갱신·기각 부재)·`## 변경 이력` 부재」로 동기화되고, [`backlog-docs.md`](../backlog-docs.md)의 `F116` 상태가 2a/2b 분할 기준으로 최신화된다.
- `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot`, `pnpm wf verify`, `pnpm wf check-links`가 모두 오류 없이 통과한다.

### 범위 밖 (비목표)
- **`docs/planning/` 5종의 이력·기각 정리와 `CanonDoc.test.ts` 편입 여부 확정:** 후속 슬라이스 **`canon-history-strip-b`**(2b)로 분리한다(`design-roadmap.md` · `enemy-roster-art.md` · `enemy-system.md` · `magic-system-mage.md` · `roadmap.md`와 `design-roadmap.md` §0·§3.2의 수동 산문 「세션 문서가 든다」 2곳 포함).
- **미정리 정본 7종의 본문 속 이력 서사 걷기:** `enemy-system` · `magic-system-mage` · `ops-gbrain` · `docs-writing-style` · `code-conventions` · `code-i18n` · `ops-environment`의 본문 서사 정리는 3차 슬라이스 **`canon-history-prose`** 범위이므로 이번 슬라이스에서는 머리말·기각·템플릿 안내 문구만 다룬다.
- **기각 항목의 과거 세션 문서 역추적 서술 보강:** 원문 머리말과 같은 문서 본문에 사유가 적혀 있지 않은 기각 항목은 추측으로 사유를 덧붙이지 않고, 원문에 확인된 이름·날짜·반전 여부만 옮긴다.
- **`game/**` 코드 및 씬·에셋 수정, 과거 세션·QA 문서 수정:** 변경 대상이 없으므로 인게임 검증과 QA 문서는 생략한다.

---

## 2. 대안 비교와 범위 선정

### 2.1 단일 PR vs `spec/`(2a) · `planning/`(2b) 2분할

| 대안 | 변경 파일 수 | 장단점 | 판정 |
|---|---|---|---|
| **A. 2분할 (`canon-history-strip-a` → `canon-history-strip-b`)** | 2a: 정본 14 + 테스트 1 + 백로그 2 + 계획 1 / 2b: 기획 5 + 테스트·백로그 | 기계적 머리말 정리(`spec/`)와 정책 판단(`planning/`의 정본 검사 편입 여부)이 분리되어 리뷰 초점이 선명하며 `LEGACY_HISTORY_CANON`을 2a에서 한 번에 제거할 수 있다 | **채택** (2026-12-11 사용자 확정) |
| B. 단일 PR (`canon-history-strip`) | 총 21개 이상 | 파일 수가 작은 PR 기준을 크게 넘고 기계적 정리와 정책 판단이 섞인다 | 기각 |

### 2.2 `CanonDoc.test.ts` 잠금 범위

| 대안 | 검사 내용 | 장단점 | 판정 |
|---|---|---|---|
| A. `LEGACY_HISTORY_CANON` 제거만 수행 | 기존 `**이력:**` · `**최종 갱신:**` · `HISTORY_SECTION_HEADING` 부재만 전 `spec/`으로 확장 | 머리말에 `- **기각:**`을 다시 넣는 회귀를 기계가 못 잡는다 | 기각 |
| **B. `LEGACY_HISTORY_CANON` 제거 + 머리말 `**기각:**` 부재 단언 추가** | 모든 `spec/` 정본 머리말에서 `**이력:**` · `**최종 갱신:**` · `**기각:**` 부재와 본문 `HISTORY_SECTION_HEADING` 부재를 함께 강제(`renderCanonDoc` 단위 테스트 포함) | `docs-references.md` §11의 두 기둥(이력 폐지 + 기각 최하단 배치)을 모두 기계 게이트로 잠근다 | **채택** |

### 2.3 특수 머리말 2건과 `## 기각된 대안` 절 제목 규칙

- **`ops-gbrain.md` 머리말 `- **이력:**` 끝의 내장 `기각:` 항목:** 별도 `- **기각:**` 줄 대신 `- **이력:**` 줄 맨 끝에 `기각: 손수 관리하는 AI 인덱스(.ai/*.json) — ... (2026-07-25)`가 붙어 있다. 이력 줄을 삭제하면서 이 항목을 버리면 기각 결정이 유실되므로, 최하단 `## 기각된 대안` 절로 추출해 보존한다.
- **`ops-build.md` 머리말 9행 소유권 안내 줄:** `- **플랫폼 계획의 정본은 여기가 아니다** — ...`가 첫 `---` 위에 놓여 있다. 표준 머리말 4요소에 맞추기 위해 내용과 링크를 그대로 `---` 바로 아래 도입 문단으로 내린다(`art-direction.md` · `ops-gbrain.md`와 같은 자리).
- **`## 기각된 대안` 절 번호 미부여:** 번호를 붙이면 문서마다 번호가 달라지고 §5 절 번호 체계와 섞인다. [`docs-references.md`](../spec/docs-references.md) §11의 공식 예와 모범 구현에 맞춰 모든 정본 최하단에 번호 없는 `## 기각된 대안`을 둔다.

---

## 3. 사전 실측 결과 (2026-12-11 저장소 확인)

1. **`spec/` 미정리 13종(`LEGACY_HISTORY_CANON`과 1:1 일치) 머리말 분량 실측 (개행 제외 UTF-8 글자 수):**
   - `docs/development/spec/` 11종: `- **이력:**` **5,024자**, `- **기각:**` **487자** (추가로 `ops-gbrain.md` 이력 줄 내장 `기각:` 1건 포함)
   - `docs/design/spec/` 2종: `- **이력:**` **2,530자** (`art-asset-spec.md` 1,570자, `art-direction.md` 960자), `- **기각:**` **633자** (`art-asset-spec.md` 267자, `art-direction.md` 366자)
   - **합계:** 상단 이력 **7,554자** 완전 제거 + 상단 기각 **1,120자** 최하단 이동 = 정본 상단 토큰 **8,674자** 회수.
2. **`F162` 템플릿 문구(`그렇게 정한 경위는 그 슬라이스의 세션 문서가 든다`) 전수 검색:**
   - 정본 전체 중 정확히 **4곳**(`game-combat.md` L13, `ops-blender-toon.md` L13, `ops-cocos-assets.md` L12, `ops-licensing.md` L13)만 남았다.
   - `docs/planning/design-roadmap.md` L18·L73의 「세션 문서가 든다」 2곳은 `wf canon` 템플릿 문구가 아닌 수동 산문이므로 `F162` 범위 밖이며 2b 슬라이스에서 검토한다. 따라서 **`F162`는 이번 2a 슬라이스에서 완전히 마감**한다.
3. **의무 독서 예산(`ClaudeMdSplit.test.ts` 상한 `38,000자`) 사전 계산:**
   - 변경 전: **33,631자**(`CLAUDE.md` 6,353 + `code-conventions.md` 11,941 + `docs-writing-style.md` 5,831 + `docs-references.md` 9,506).
   - 변경 후 예상: **약 32,835자**(`code-conventions.md` 약 -420자, `docs-writing-style.md` 약 -386자, `docs-references.md` 약 +10자 → **약 796자 순감**, 상한 대비 약 5,165자 여유).
4. **기존 테스트 단언 대조:**
   - `DocsReferences.test.ts`: `docs-references.md`의 5개 절 제목만 단언하며 §12 표 문구에는 결합 없음.
   - `DocLinks.test.ts`: 정본 층의 `sessions/` · `decisions/` 링크와 깨진 링크·앵커를 전수 검사 → 최하단 `## 기각된 대안`에는 링크를 일절 넣지 않으므로 위반 0건.
   - `CanonDoc.test.ts`: `LEGACY_HISTORY_CANON`을 참조하는 유일한 코드 파일(세션·QA 시점 기록 제외).

---

## 4. 구현 상세 (파일별 변경 사양)

### 4.1 `docs/development/spec/` 정본 12종

> **쉬운 풀이:** 개발 정본 11개의 맨 위에 쌓여 있던 긴 수정 일지를 지우고, 기각된 대안은 문서 맨 아래로 옮겨 앞으로 문서를 열면 바로 현재 규칙부터 읽히게 만든다. 함께 남은 옛 템플릿 문구 4곳을 자연스러운 최신 문구로 고치고, `docs-references.md`의 검사 표 설명도 최신 상태에 맞춘다.

| 파일 | 머리말 변경 | 도입부 변경 (`F162` 등) | 최하단 `## 기각된 대안` 추가 내용 |
|---|---|---|---|
| [`code-conventions.md`](../spec/code-conventions.md) | `- **이력:**` · `- **기각:**` 삭제 | 없음 | `- **\`cc\` 모듈 모의 객체(mock) 기반 컴포넌트 유닛 테스트** (2026-05-23) — 설정 복잡도와 엔진 API 변경 시 유지보수 부담` |
| [`code-i18n.md`](../spec/code-i18n.md) | `- **이력:**` · `- **기각:**` 삭제 | 없음 | `- **Cocos 네이티브 L10N** (2026-06-02) — 가상 모듈·재시작 유발·리뷰 곤란`<br>`- **외부 i18n 라이브러리(i18next 등)** (2026-06-02) — 어댑터·의존성 과다` |
| [`docs-writing-style.md`](../spec/docs-writing-style.md) | `- **이력:**` 삭제 | 없음 | 없음 |
| [`game-combat.md`](../spec/game-combat.md) | `- **이력:**` · `- **기각:**` 삭제 | L12~13 구 템플릿 문구 → 표준 최신 문구 치환 (`F162`) | `- **플레이어·적 단일 원 유지 + 작게 그리기** (2026-07-23 반전) — 4방향 세로 전신 캐릭터 채택`<br>`- **플레이어 이동 충돌 사각형 통일** (2026-07-23) — 모서리 걸림` |
| [`ops-blender-toon.md`](../spec/ops-blender-toon.md) | `- **이력:**` · `- **기각:**` 삭제 | L12~13 구 템플릿 문구 → 표준 최신 문구 치환 (`F162`) | `- **머리카락을 빼거나 절반 굵기로 한 인버티드 헐** (2026-09-17)`<br>`- **Line Art 외곽선** (2026-09-17)`<br>`- **후처리 외곽선** (2026-09-17)` |
| [`ops-build.md`](../spec/ops-build.md) | `- **이력:**` · `- **기각:**` 삭제, L9 소유권 안내 줄 제거 | L9 소유권 안내 줄(`플랫폼 계획의 정본은 여기가 아니다 — ...`)을 `---` 바로 아래 도입 문단으로 이동 | `- **COCOS 4 / PinK IDE** (2026-05-16) — 문서·생태계 미성숙` |
| [`ops-cocos-assets.md`](../spec/ops-cocos-assets.md) | `- **이력:**` 삭제 | L11~12 구 템플릿 문구 → 표준 최신 문구 치환 (`F162`) | 없음 |
| [`ops-environment.md`](../spec/ops-environment.md) | `- **이력:**` 삭제 | 없음 | 없음 |
| [`ops-gbrain.md`](../spec/ops-gbrain.md) | `- **이력:**` 삭제 (끝의 내장 `기각:` 항목 추출) | 없음 | `- **손수 관리하는 AI 인덱스(\`.ai/*.json\`)** (2026-07-25) — 문서에서 파생된 사본이라 드리프트를 막을 게이트가 없으면 반드시 낡음` |
| [`ops-licensing.md`](../spec/ops-licensing.md) | `- **이력:**` · `- **기각:**` 삭제 | L12~13 구 템플릿 문구 → 표준 최신 문구 치환 (`F162`) | `- **AI 3D 생성(Meshy · Tripo)** (2026-09-15)`<br>`- **커미션** (2026-09-15)` |
| [`ops-skill-routing.md`](../spec/ops-skill-routing.md) | `- **이력:**` 삭제 | 없음 | 없음 |
| [`docs-references.md`](../spec/docs-references.md) | 변경 없음 | §12 L193 표 설명을 「`wf canon` 템플릿과 모든 `spec/` 정본의 머리말(이력·최종 갱신·기각 부재)·`## 변경 이력` 부재」로 갱신 | 변경 없음 |

- **`F162` 4종 표준 최신 문구 (`.claude/lib/canon.mjs` · `docs-references.md` L10~11과 동일):**
  ```markdown
  이 문서는 **정본**이다. 내용이 낡으면 새로 만들지 않고 이 문서를 고친다. 변경 이력은
  Git 커밋과 PR이 기록하고, 그렇게 정한 경위는 그 슬라이스의 세션 문서에 남긴다.
  ```

### 4.2 `docs/design/spec/` 정본 2종

> **쉬운 풀이:** 길이가 가장 길었던 아트 정본 두 문서의 상단 이력 2,530자를 걷어내고, 기각·반전된 아트 대안 목록을 시간순으로 정리해 각 문서 맨 아래 `## 기각된 대안` 절로 옮긴다.

1. **[`docs/design/spec/art-asset-spec.md`](../../design/spec/art-asset-spec.md):**
   - 머리말 L7(`- **이력:**`, 1,570자) · L8(`- **기각:**`, 267자) 삭제.
   - 문서 최하단(`## 참고 — 정본이 어디 있나` 절 뒤)에 `## 기각된 대안` 절 추가(7건, 같은 파일 이력·본문에 명시된 반전 여부와 사유 반영):
     - `- **트림 상자로 종횡비를 잡아 Content Size를 정하기** (2026-08-07)`
     - `- **판정 증거를 \`art-source/\`에 커밋** (2026-09-14)`
     - `- **판정에 실제로 쓴 장만 \`art-source/\`에 추적** (2026-09-17)`
     - `- **3/4 각도 좌우** (2026-09-20) — 가로 이동 시 게걸음으로 보임`
     - `- **모션 파일 리타게팅** (2026-09-20)`
     - `- **Spine 규격** (2026-09-28 반전) — 3D 층 트랙으로 전환`
     - `- **배경 제거를 ChatGPT에 맡기기** (2026-10-27) — 배경만 지우지 않고 그림을 새로 그려 색·모양이 바뀜`
2. **[`docs/design/spec/art-direction.md`](../../design/spec/art-direction.md):**
   - 머리말 L7(`- **이력:**`, 960자) · L8(`- **기각:**`, 366자) 삭제.
   - 문서 최하단(`## 부록 C. 생성물 라이선스 (상업 게임 기준)` 절 뒤)에 `## 기각된 대안` 절 추가(10건 — `Spine 스켈레탈`은 2026-07-24 채택 후 2026-09-27 3D 마스터 전환으로 반전된 사실이 원문 이력 및 커밋 `5c9d741`에 확인되므로 `2026-09-27 반전`으로 분리해 시간순 정합을 맞춘다):
     - `- **픽셀아트** (2026-07-20) — 모듈형 스킨 한계비용·손그림 최소화 원칙과 충돌`
     - `- **한국 민속 아트북 셀셰이딩** (2026-07-21)`
     - `- **DragonBones** (2026-07-24)`
     - `- **Cocos 내장 컷아웃 실습** (2026-07-24)`
     - `- **로컬 생성 스택 ComfyUI + SDXL + 스타일 LoRA** (2026-08-06)`
     - `- **fal.ai 경유 생성** (2026-09-15)`
     - `- **Spine 스켈레탈** (2026-09-27 반전) — 3D 마스터 층별 굽기 채택`
     - `- **민속 공포 톤** (2026-10-12) — 너무 어둡고 무겁다`
     - `- **원전 출처를 확인한 뒤에만 귀신 생김새 쓰기** (2026-10-18) — 사용자가 출처를 검증하지 않기로 결정`
     - `- **잡몹 스프라이트 프레임 2~6장 생성** (2026-10-20) — ChatGPT가 그림마다 전체를 새로 그려 프레임 사이 모습이 보장되지 않음`

### 4.3 [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)

> **쉬운 풀이:** 미정리 정본 13종을 봐주던 임시 예외 목록을 지워서, 앞으로 `spec/` 아래 모든 정본에 이력·최종 갱신·머리말 기각 줄이나 `## 변경 이력` 절이 들어오면 테스트가 즉시 실패하도록 잠근다.

1. `describe('renderCanonDoc', ...)` (L112~117):
   - `expect(doc).not.toContain('**기각:**')` 단언을 추가해 생성기가 머리말에 기각 줄을 넣지 않음도 함께 고정한다.
2. `LEGACY_HISTORY_CANON` 집합(L281~300)과 실재 검증 테스트(L302~313)를 완전히 삭제한다.
3. 디스크 실물 검사 `it.each(onDisk)('%s에 정본 머리말이 있다', ...)` (L329~344):
   - 머리말 분리를 CRLF 안전하게 `body.split(/\r?\n---/)[0]`으로 통일한다.
   - `if (!LEGACY_HISTORY_CANON.has(name))` 조건 분기를 제거해 `CANON_DIRS`의 모든 `spec/` 정본(15종 + 향후 모든 신규 정본)에 아래 네 단언을 무조건 적용한다:
     - `expect(head).not.toContain('**이력:**')`
     - `expect(head).not.toContain('**최종 갱신:**')`
     - `expect(head).not.toContain('**기각:**')`
     - `expect(body).not.toMatch(HISTORY_SECTION_HEADING)`

### 4.4 [`docs/development/backlog-docs.md`](../backlog-docs.md) · [`docs/development/backlog-implement-archive.md`](../backlog-implement-archive.md)

> **쉬운 풀이:** `F162`를 완료 아카이브로 옮기고, `F116`의 진행 상태를 2a 완료·2b(`planning/` 5종) 대기로 갱신해 다음 작업자가 남은 범위를 바로 파악하게 한다.

- `backlog-docs.md`:
  - `F116`: 상태를 `진행중(canon-history-strip-a — 2a spec/ 13종 정리)`(완료 확정 시 `열림(2a spec/ 13종 정리 완료)`)으로 갱신하고 2차를 `2a(canon-history-strip-a)` · `2b(canon-history-strip-b)` 분할 구조로 명시하며 이 계획 문서를 출처에 추가한다.
  - `F162`: `spec/` 4종 치환 완료로 표에서 제거하고 `backlog-implement-archive.md`로 한 줄 이관한다.

---

## 5. 검증 계획 및 수동 확인 항목

### 5.1 테스트 · QA 전략 (`qa-setup`)
- **RED → GREEN 검증:** `qa-setup` 단계에서 [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)에서 `LEGACY_HISTORY_CANON`을 먼저 제거하고 `expect(head).not.toContain('**기각:**')`을 추가한 뒤, `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot`을 실행해 미정리 `spec/` 13종 때문에 의도대로 13건 실패(RED)함을 확인한다.
- **신규 슬라이스 전용 테스트 파일 생략 (`skip-test`):** `CanonDoc.test.ts`가 `spec/` 정본 머리말과 이력 배제의 단일 회귀망이므로 별도 슬라이스 전용 테스트 파일을 신설하지 않고 `skip-test` 사유를 기록한다.
- **QA 문서 생략 (`skip-qa`):** `game/**` 변경이 없는 문서·테스트 슬라이스이므로 `pnpm wf skip-qa`로 QA 문서를 생략하고 수동 확인 항목을 아래 §5.3에 기록한다.

### 5.2 자동 검증 (`implementation` · `verification`)
- `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot` (15종 전체 GREEN 확인)
- `pnpm wf verify` (전체 테스트 · `DocsReferences.test.ts` · `ClaudeMdSplit.test.ts` 의무 독서 예산 및 24KB 상한 · 타입체크 · biome 린트)
- `pnpm wf check-links` (마크다운 링크·앵커·정본→결정 기록 단방향 전수 검사)
- `pnpm wf canon-done`으로 갱신한 정본 14종 기록

### 5.3 수동 확인 항목 (QA 문서 생략 대체)
- [ ] `docs/development/spec/` 13종과 `docs/design/spec/` 2종(총 15종) 전부의 머리말이 표준 4요소(`#` · `>` · `최초 작성` · `상태`)만 가지며 `- **이력:**` · `- **기각:**` · `- **최종 갱신:**`이 없는가
- [ ] 기각 항목을 보유하던 9종(`code-conventions` · `code-i18n` · `game-combat` · `ops-blender-toon` · `ops-build` · `ops-gbrain` · `ops-licensing` · `art-asset-spec` · `art-direction`)의 모든 기각 결정이 누락 없이 최하단 `## 기각된 대안` 절로 옮겨졌고 결정 기록 링크가 없는가
- [ ] `ops-build.md`의 소유권 안내 줄이 내용·링크 손실 없이 `---` 아래 도입부로 이동했는가
- [ ] `F162` 4종(`game-combat` · `ops-blender-toon` · `ops-cocos-assets` · `ops-licensing`)의 도입 문구가 `.claude/lib/canon.mjs` 최신 문구와 일치하며 저장소 내 `spec/`에 구 템플릿 문구가 0건인가
- [ ] `docs-references.md` §12 표와 `CanonDoc.test.ts` 검사 범위가 일치하고, `backlog-docs.md`와 `backlog-implement-archive.md`에 `F116` 2a/2b 분할 및 `F162` 완료 이관이 반영되었는가

---

## 6. 위험 요소 및 경계 시나리오

| 위험 · 경계 시나리오 | 실패 증상 | 방지 장치 |
|---|---|---|
| `- **이력:**` 줄 안에 섞여 있던 기각 항목 누락 (`ops-gbrain.md` L7) | `.ai/*.json` 기각 결정이 영구 유실되어 나중에 같은 대안이 재제안된다 | 13종 이력 줄 전수 실측으로 확인한 `ops-gbrain.md` 내장 기각 항목을 최하단 `## 기각된 대안`으로 명시적 추출 |
| `ops-build.md` 머리말 L9 소유권 안내 삭제 실수 | `roadmap.md` §2로의 소유권 포인터가 사라진다 | L9는 삭제하지 않고 `---` 바로 아래 도입부로 이동하며 수동 체크리스트로 대조 |
| `art-direction.md` `Spine 스켈레탈` 날짜 혼동 | 2026-07-24 기각처럼 오독되어 실제 2026-09-27 반전 이력과 어긋난다 | 커밋 `5c9d741`과 원문 이력 줄 기준으로 `2026-09-27 반전`을 분리 표기 |
| `## 기각된 대안`에 마크다운 링크 혼입 | `DocLinks.test.ts` 정본→결정 기록 금지 단언 또는 `docs-references.md` §11 위반 | 모든 기각 항목을 링크 없는 순수 텍스트와 날짜 표기로 작성하고 `pnpm wf check-links`로 전수 검증 |
| `code-conventions.md`·`docs-writing-style.md`의 본문 이력 서사까지 과도하게 편집 | 3차(`canon-history-prose`) 범위와 섞여 PR diff가 비대해지고 리뷰 초점이 흐려진다 | 이번 2a에서는 13종의 머리말·기각·템플릿 문구와 `docs-references.md` §12 1행만 수정하고 본문 서사는 건드리지 않는다 |

---

## 7. 독립 코드 리뷰어 선택 제안

이번 슬라이스는 `spec/` 정본 14종, 테스트 1파일(`CanonDoc.test.ts`), 백로그 2파일에 걸친 기계적 정리 + 회귀 테스트 잠금 작업입니다.

- **권장 1순위: `gemini`** (독립 읽기 전용 서브에이전트 — 할당량 중단 위험 없이 즉시 실행 가능)
- **대안: `gpt`** (`codex exec` — 할당량 여유가 있으면 실행, 실패 시 자동 `gemini` 폴백)

계획을 검토해 주시고, **독립 코드 리뷰어(`gemini` 또는 `gpt`)**를 선택하신 뒤 진행을 확정하실 때 **`계획 승인`**을 입력해 주세요.
