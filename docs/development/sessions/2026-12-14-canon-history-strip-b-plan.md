# `planning/` 정본 5종 이력 제거 · 기각 최하단 배치 및 정본 검사 편입 (`F116` 2b · `F165` 등록) — 계획

- **작성일:** 2026-12-14
- **브랜치:** feat/canon-history-strip-b
- **상태:** 구현 완료 (검증 진행 중)
- **정본:** [`spec/docs-references.md`](../spec/docs-references.md) · [`planning/design-roadmap.md`](../../planning/design-roadmap.md) · [`planning/enemy-roster-art.md`](../../planning/enemy-roster-art.md) · [`planning/enemy-system.md`](../../planning/enemy-system.md) · [`planning/magic-system-mage.md`](../../planning/magic-system-mage.md) · [`planning/roadmap.md`](../../planning/roadmap.md) — `docs/planning/` 정본 5종의 머리말 `- **이력:**` · `> **개정:**`과 문서 하단 `## 변경 이력` 절을 삭제하고 기각·반전 결정을 최하단 `## 기각된 대안` 절로 옮기며, 구형 인용구 머리말 2종을 표준 4요소 머리말로 통일하고 `CanonDoc.test.ts`와 `docs-references.md` §12에 `docs/planning/`을 편입한다
- **백로그:** [`backlog-docs.md`](../backlog-docs.md) **`F116`** (2b — `docs/planning/` 5종 이력·`## 변경 이력` 제거, 기각 최하단 이동, `CanonDoc.test.ts` `docs/planning/` 편입, `design-roadmap.md` 수동 산문 2곳 정리; 후속 3차 본문 이력 서사 걷기 `canon-history-prose`는 열림 유지), 신규 등록 **`F165`** (`pr-ready` 컨텍스트 절감 및 `F75` 2차 완료 후 백로그 요약 행 길이 정리 검토). [`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md) 3종을 모두 확인한 결과 이번에 함께 닫을 다른 열린 항목은 없다
- **독립 코드 리뷰어:** `gpt` (`codex exec`, 사용자 선택 확정 — `pnpm wf set-reviewer gpt` 기록 완료)

---

## 1. 문제와 목표

앞선 두 슬라이스(`canon-history-policy` 1차, `canon-history-strip-a` 2a)에서 [`docs-references.md`](../spec/docs-references.md) §11의 정본 이력 폐지·기각 최하단 배치 규칙을 확정하고, `docs/development/spec/`과 `docs/design/spec/` 정본 15종 전체의 머리말을 표준 4요소로 통일해 [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)로 잠갔다.

그러나 `docs-references.md` §1이 정본 층으로 분류하고 [`tests/logic/DocLinks.test.ts`](../../../tests/logic/DocLinks.test.ts)도 정본 범위(`CANON_SCOPE`)에 포함하는 `docs/planning/` 5종은 작은 PR 분할 원칙에 따라 아직 미정리 상태다. 실측 결과 아래 네 가지 문제가 남아 있다.

1. **머리말 이력·개정과 하단 `## 변경 이력` 잔존 (총 6,598자):**
   - 머리말 `- **이력:**` · `> **개정:**` 합계 **2,315자**(`design-roadmap.md` 1,186자 · `roadmap.md` 583자 · `enemy-roster-art.md` 199자 · `enemy-system.md` 196자 · `magic-system-mage.md` 151자)
   - 머리말 `- **기각:**` 합계 **810자**(`design-roadmap.md` 483자 · `enemy-roster-art.md` 204자 · `roadmap.md` 123자)
   - 하단 `## 변경 이력` 절 합계 **3,473자**(`enemy-system.md` 2,452자 · `magic-system-mage.md` 1,021자)
2. **같은 폴더 안의 머리말 형식 불일치:** 5종 중 3종(`design-roadmap.md` · `enemy-roster-art.md` · `roadmap.md`)은 표준 4요소 머리말을 쓰지만, 2종(`enemy-system.md` · `magic-system-mage.md`)은 구형 인용구 블록(`> **작성일:**` · `> **개정:**` · `> **범위:**` · `> **관련 문서:**`)을 그대로 두고 있다.
3. **`docs/planning/`의 기계 회귀 가드 부재:** `CanonDoc.test.ts`가 `docs/development/spec`과 `docs/design/spec`만 검사하고 있어, `docs/planning/`에 다시 `- **이력:**` · `> **개정:**` · `- **기각:**` · `## 변경 이력`이 들어가도 테스트가 잡지 못한다.
4. **잔여 굳은 말투 2곳 및 신규 백로그 등록 필요:** `design-roadmap.md` 본문(L18 · L73)에 `docs-writing-style.md`가 지양하는 표현(「세션 문서가 든다」) 2곳이 남아 있으며, `pr-ready` 단계 컨텍스트 절감과 백로그 행 길이 정리를 추적할 신규 백로그 항목(`F165`)을 `backlog-docs.md`에 등록해야 한다.

### 성공 기준
- `docs/planning/` 5종 전부에서 머리말 `- **이력:**` · `> **개정:**` 줄과 문서 하단 `## 변경 이력` 절이 제거되고, 5종 모두 표준 4요소 머리말(`# 제목` · `> 답하는 질문` · `- **최초 작성:**` · `- **상태:**`)로 통일된다(`enemy-system.md` · `magic-system-mage.md`의 `범위` · `관련 문서`는 `---` 아래 도입부로 옮겨 정보 유실을 막는다).
- 머리말에 있던 기각 항목 16건(`design-roadmap.md` 8건 · `enemy-roster-art.md` 4건 · `roadmap.md` 4건)과 `## 변경 이력`에서 추출한 설계 반전·기각 결정(`enemy-system.md` 3건 · `magic-system-mage.md` 2건)이 링크 없는 `docs-references.md` §11 형식으로 각 문서 최하단 `## 기각된 대안` 절에 보존된다.
- `enemy-system.md`에서 `## 변경 이력` 삭제에 따라 죽은 참조가 되는 본문 문구 2곳(L228 · L258)과 `design-roadmap.md`의 수동 산문 「세션 문서가 든다」 2곳(L18 · L73)이 정리된다.
- [`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)가 `docs/planning`을 머리말 4요소와 `**이력:**` · `**최종 갱신:**` · `**개정:**` · `**기각:**` · `## 변경 이력` 부재 검사 대상으로 편입해 3개 폴더 20종 정본 전체의 회귀를 막는다(`renderCanonDoc` 단위 테스트에도 `**개정:**` 부재 추가).
- [`docs-references.md`](../spec/docs-references.md) §12의 기계 검사 표가 `spec/` · `planning/` 전체 기준으로 동기화되고, [`backlog-docs.md`](../backlog-docs.md)에 `F116` 2b 진행·완료 상태와 신규 항목 `F165`가 반영된다.
- `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot`, `pnpm wf check-links`, `pnpm wf verify`가 모두 오류 없이 통과한다.

### 범위 밖 (비목표)
- **정본 본문의 이력 서사 걷기:** `enemy-system.md` · `magic-system-mage.md`와 `spec/` 5종의 본문 속에 흩어진 과거 경위 서사·날짜 도장 정리는 3차 슬라이스 **`canon-history-prose`** 범위다. 이번 슬라이스에서는 머리말·하단 `## 변경 이력`·지워진 `## 변경 이력`을 가리키는 죽은 참조 2곳·`design-roadmap.md` 인계 문구 2곳만 다룬다.
- **`docs/planning/README.md` 신설 또는 `wf canon`의 `planning/` 생성 지원:** 기획 문서는 `spec/`처럼 접두사 기반 자동 생성 대상이 아니므로 `README.md` 인덱스 표를 만들지 않는다.
- **`F165` 실제 구현(`pr-ready.md` 수정 및 백로그 요약 행 축약):** 사용자 결정에 따라 이번 슬라이스에서는 `backlog-docs.md`에 항목 등록만 하고, 실제 검토와 정리는 `F75` 2차(`adr-retire-cleanup`) 완료 이후에 진행한다.
- **`game/**` 코드 · 씬 · 에셋 수정 및 QA 문서 작성:** 게임 런타임 변경이 없으므로 인게임 검증과 QA 문서는 생략하고 §5.2의 수동 확인 목록으로 대체한다.

---

## 2. 대안 비교와 설계 결정

### 2.1 구형 인용구 머리말 2종(`enemy-system.md` · `magic-system-mage.md`) 처리 방식

| 대안 | 변경 내용 | 장단점 | 판정 |
|---|---|---|---|
| **A. 표준 4요소 머리말로 통일 + `범위` · `관련 문서`를 `---` 아래 도입부로 이동** | `작성일`을 `- **최초 작성:**`으로, 한 줄 요약을 `> ...`로, `상태`를 `- **상태:**`로 정리하고 `> **개정:**`은 삭제. `범위` · `관련 문서`는 `---` 바로 아래 `## 0` 앞에 배치 | `docs/planning/` 5종과 `spec/` 15종이 완전히 같은 머리말 규약을 공유하며, `ops-build.md`(2a)와 동일한 도입부 이동 패턴이라 일관성이 높고 기존 §0~§14 절 번호도 유지된다 | **채택** |
| B. `> **개정:**` 줄만 삭제하고 구형 인용구 머리말 유지 | 인용구 안의 `작성일` · `상태` · `범위` · `관련 문서` 그대로 유지 | 같은 폴더 안에 두 가지 머리말 규약이 영구 공존하고, `CanonDoc.test.ts`에서 `planning/`용 예외 분기를 따로 유지해야 한다 | 기각 |

### 2.2 `CanonDoc.test.ts`의 `docs/planning/` 편입 범위

| 대안 | 검사 범위 | 장단점 | 판정 |
|---|---|---|---|
| **A. 인덱스 검사는 `spec/` 2폴더 유지, 머리말·이력·기각·`## 변경 이력` 검사를 `docs/planning` 포함 3폴더(20종)로 확대** | `CANON_DIRS`는 `README.md` 목록 등재 검사 전용으로 두고, `HEADER_CANON_DIRS = [...CANON_DIRS, 'docs/planning']`에서 표준 4요소 + `**이력:**` · `**최종 갱신:**` · `**개정:**` · `**기각:**` · `HISTORY_SECTION_HEADING` 부재를 공통 단언 | `docs/planning/`에 없는 `README.md`를 강요하지 않으면서도 5종과 향후 추가될 기획 문서의 회귀를 예외 없이 차단한다. `DocLinks.test.ts`의 정본 범위(`CANON_SCOPE`)와도 정합적이다 | **채택** |
| B. `docs/planning`은 이력·기각·`## 변경 이력` 부재만 별도 블록으로 검사 | 표준 4요소(`**최초 작성:**` · `**상태:**` 등)는 미강제 | 2.1에서 A안을 채택해 이미 5종 모두 표준 4요소를 맞추므로 굳이 단언을 약화할 이유가 없다 | 기각 |
| C. `docs/planning`은 `CanonDoc.test.ts`에 편입하지 않음 | 이번 정리만 수행하고 기계 가드 없음 | 수동 정리 이후 `> **개정:**`이나 `## 변경 이력`이 되살아나도 CI가 감지하지 못한다 | 기각 |

### 2.3 `## 변경 이력` 삭제 시 기각·반전 결정 추출과 죽은 참조 처리

- **`enemy-system.md`:** `## 변경 이력`의 v1 · v1.1 · v2 일반 변경 요약은 Git 이력과 중복되므로 삭제하되, 다시 제안되면 안 되는 세 가지 기각·반전 결정(① 플랭커 이동 제외, ② 사망 폭발·사망 분열·소환 공격 타입과 소환사 역할 제외, ③ 야차=돌진 / 불가사리=근접 휘두르기 구 배치 반전)을 최하단 `## 기각된 대안` 절로 추출한다. 본문 §10의 L228(「변경 이력 참조」)은 `하단 「기각된 대안」 참조`로 교체하고, L258(「야차는 불가사리와 이동·공격을 맞바꿔 이 패밀리로 들어옴, 변경 이력 ④」)에서 사라진 절을 가리키는 경위 구절을 제거해 죽은 지칭을 없앤다.
- **`magic-system-mage.md`:** `## 변경 이력`의 v1~v1.3 변경 일지(v1.3 말미의 `sessions/2026-06-24-inferno-plan.md` 텍스트 포함)는 삭제하되, 두 가지 핵심 반전 결정(① 인페르노 자기중심 지속 지대(Aura)+DOT 모델 반전 → Orbit 재정의, ② 2026-06-15 효과 통합 시 제거된 구 동작 — 파이어볼 직격 피해 · 파이어 블래스트 DOT · 글래시얼/노바 빙결 · 블리자드 지속 틱 DOT · 체인 라이트닝 발사체 수 트랙 적용)을 최하단 `## 기각된 대안` 절에 짧게 남긴다.

### 2.4 `design-roadmap.md` 수동 산문 「세션 문서가 든다」 2곳 치환

- L18: `... 2026-10-11 · 2026-10-12 세션 문서가 든다.` → `... 2026-10-11 · 2026-10-12 세션 문서에 남아 있다.`
- L73: `... 2026-10-12 · 2026-10-13 세션 문서가 든다.` → `... 2026-10-12 · 2026-10-13 세션 문서에 남아 있다.`
- 이미 과거 날짜의 세션 문서에 기록된 사실을 가리키므로, 새 작성 안내(「세션 문서에 남긴다」)보다 완료된 보관 상태를 뜻하는 「세션 문서에 남아 있다」가 문맥상 자연스럽다.

---

## 3. 구현 계획

### 3.1 표준 머리말 보유 기획 정본 3종 정리 (`design-roadmap.md` · `enemy-roster-art.md` · `roadmap.md`)

> **쉬운 풀이:** 이미 표준 머리말을 쓰는 기획 문서 3개에서 맨 앞의 긴 수정 일지(`이력`)를 지우고, 맨 앞에 섞여 있던 `기각` 목록은 문서 맨 끝의 `## 기각된 대안` 절로 옮겨 현재 계획만 먼저 읽히게 만든다.

- **[`docs/planning/design-roadmap.md`](../../planning/design-roadmap.md):**
  - 머리말 L7(`- **이력:** ...`, 1,186자) 삭제.
  - 머리말 L8(`- **기각:** ...`, 483자)의 8개 항목을 문서 최하단 `## 기각된 대안` 절로 이동(링크 없이 항목별 1줄: 폰트 최우선, 아랍어·태국어 언어 후보 포함, 1층 1A·1B 분할, `/design-consultation` 단일 확정, 종이·먹·부적 민속 공포 무드, 1층 닫힘 즉시 사양서 승격, 세리프 제목 폰트 및 Nanum Gothic 본문, 바탕 밝히기 또는 3:1 기준 숫자 하향).
  - L18 · L73의 「세션 문서가 든다」 2곳을 「세션 문서에 남아 있다」로 치환.
- **[`docs/planning/enemy-roster-art.md`](../../planning/enemy-roster-art.md):**
  - 머리말 L7(`- **이력:** ...`, 199자) 삭제.
  - 머리말 L8(`- **기각:** ...`, 204자)의 4개 항목을 문서 최하단 `## 기각된 대안` 절로 이동(도깨비 원전 판, 두억시니 원전 판, 불가사리 몸에 박힌 쇠붙이, 불가사리 쇠 비늘 판).
- **[`docs/planning/roadmap.md`](../../planning/roadmap.md):**
  - 머리말 L7(`- **이력:** ...`, 583자) 삭제.
  - 머리말 L8(`- **기각:** ...`, 123자)의 4개 항목을 문서 최하단 `## 기각된 대안` 절로 이동(픽셀아트, 로컬 생성 스택 ComfyUI + 스타일 LoRA, fal.ai 경유 생성, Spine 스켈레탈 리깅).

### 3.2 구형 인용구 머리말 · 하단 `## 변경 이력` 보유 기획 정본 2종 정리 (`enemy-system.md` · `magic-system-mage.md`)

> **쉬운 풀이:** 오래된 인용구 머리말과 맨 아래 긴 `변경 이력` 절이 남아 있던 적·마법 설계서 2개를 표준 정본 형식으로 맞추고, 변경 이력은 걷어내되 다시 검토하지 말아야 할 기각·반전 결정만 맨 끝 `## 기각된 대안`으로 추려 남긴다.

- **[`docs/planning/enemy-system.md`](../../planning/enemy-system.md):**
  - 머리말 L1~L12를 표준 4요소로 정비한다: `# 적 시스템 디자인 (Enemy System)` · `> 적의 분류 축·이동·역할·공격·텔레그래프·12종 로스터와 데이터 스키마는 어떻게 동작하나` · `- **최초 작성:** 2026-06-04` · `- **상태:** ...`. `> **개정:**` 줄(L4, `[변경 이력](#변경-이력)` 링크 포함)은 삭제한다.
  - 기존 `범위`와 `관련 문서` 3줄은 첫 `---` 아래, `## 0. 이 문서의 역할` 바로 위로 옮긴다(링크와 내용 100% 보존).
  - 본문 §10의 죽은 `변경 이력` 참조 2곳을 정리한다: L228의 `사망 폭발·사망 분열·소환은 2026-06-25 제외 — 변경 이력 참조.`를 `사망 폭발·사망 분열·소환 제외 경위는 하단 「기각된 대안」 참조.`로 고치고, L258의 `(현재 두억시니·야차·그슨대 — 야차는 불가사리와 이동·공격을 맞바꿔 이 패밀리로 들어옴, 변경 이력 ④)`를 `(현재 두억시니·야차·그슨대)`로 정리한다.
  - 하단 `## 변경 이력`(L401~L410, 2,452자)을 삭제하고 같은 자리에 `## 기각된 대안` 절을 두어 3개 결정(플랭커 이동, 사망 폭발·사망 분열·소환 공격 타입 및 소환사 역할, 야차=돌진 / 불가사리=근접 휘두르기 구 배치)을 링크 없이 기록한다.
- **[`docs/planning/magic-system-mage.md`](../../planning/magic-system-mage.md):**
  - 머리말 L1~L13을 표준 4요소로 정비한다: `# 마법 시스템 디자인 — 마법사 (Mage)` · `> 마법사의 마법 16종의 분류·등급·슬롯·덱·강화 규칙과 효과 메커니즘 레이어는 어떻게 동작하나` · `- **최초 작성:** 2026-05-30 (효과 메커니즘 통합: 2026-06-15)` · `- **상태:** ...`. `> **개정:**` 줄(L4)은 삭제한다.
  - 기존 `범위`와 `관련 문서` 4줄은 첫 `---` 아래, `## 0. 이 문서의 역할` 바로 위로 옮긴다(링크와 내용 100% 보존).
  - 하단 `## 변경 이력`(L474~L479, 1,021자)을 삭제하고 같은 자리에 `## 기각된 대안` 절을 두어 2개 묶음(인페르노 자기중심 지속 지대(Aura)+DOT 모델 반전, 2026-06-15 효과 통합 시 제거된 구 동작 5건)을 링크 없이 기록한다.

### 3.3 정본 회귀 테스트 편입 ([`tests/workflow/CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts))

> **쉬운 풀이:** `docs/planning/` 문서 5종도 기존 `spec/` 정본과 똑같이 자동 테스트로 감시해, 앞으로 누군가 머리말에 `이력` · `개정` · `기각`을 넣거나 맨 아래에 `## 변경 이력`을 다시 만들면 즉시 빨간불이 뜨게 한다.

- `CANON_DIRS = ['docs/development/spec', 'docs/design/spec'] as const`는 기존 `README.md` 목록 등재 검사 전용으로 유지한다.
- `HEADER_CANON_DIRS = [...CANON_DIRS, 'docs/planning'] as const`를 추가해 아래 두 검사를 분리한다.
  1. `describe.each(CANON_DIRS)('%s — 인덱스와 폴더가 일치한다', ...)`: `README.md`의 `listedDocs(readme)`와 디스크 목록 일치 단언 유지.
  2. `describe.each(HEADER_CANON_DIRS)('%s — 정본 머리말과 이력 배제 규칙을 지킨다', ...)`:
     - 대상 폴더에 `.md` 정본이 최소 1개 이상 존재함을 단언(`expect(onDisk.length).toBeGreaterThan(0)` — 경로 오타로 빈 배열이 조용히 통과하는 회귀 방지).
     - `it.each(onDisk)`에서 표준 4요소(`^# .+`, `^> .+`, `**최초 작성:**`, `**상태:**`) 존재와 `**이력:**` · `**최종 갱신:**` · `**개정:**` · `**기각:**` · `HISTORY_SECTION_HEADING` 부재를 예외 없이 강제한다.
- `renderCanonDoc` 단위 테스트에도 `expect(doc).not.toContain('**개정:**')` 단언을 추가한다.

### 3.4 정본 기계 검사 표 동기화 및 백로그 갱신

> **쉬운 풀이:** 자동 검사가 이제 `planning/` 폴더까지 지켜 준다는 사실을 참조 규칙 정본에 반영하고, 문서 백로그에서 `F116`의 2b 진행 상태를 갱신하며 다음 검토용 신규 항목 `F165`를 등록한다.

- **[`docs/development/spec/docs-references.md`](../spec/docs-references.md) §12:** `§11 정본 머리말 형식·이력 배제` 행의 설명을 「`CanonDoc.test.ts` — `wf canon` 템플릿과 모든 `spec/` · `planning/` 정본의 머리말(이력·최종 갱신·개정·기각 부재)·`## 변경 이력` 부재」로 동기화한다.
- **[`docs/development/backlog-docs.md`](../backlog-docs.md):**
  - `F116` 상태를 구현 중 `진행중(canon-history-strip-b — 2b planning/ 5종 정리)`로 바꾸고(`pr-ready`에서 `열림(1차·2a·2b 완료)`로 확정), 요약 문구의 2b 설명을 실제 결과(`planning/` 5종 표준 머리말 통일 및 `CanonDoc.test.ts` 편입)와 맞춘다.
  - 「문서 규칙 · 절차 문서」 표에 신규 항목 **`F165`**를 추가한다: 상태 `열림`, 우선 `낮음(F75 2차 완료 후 검토)`, 내용 `pr-ready 컨텍스트 절감(pr-ready.md §3에 node .claude/lib/gbrain-sync.mjs 직접 명시로 ops-gbrain.md 평소 읽기 생략 + 백로그·아카이브 부분 읽기 지침) 및 planning 전체 읽기 부담 완화를 위한 백로그 요약 행 길이 정리 검토`, 출처 이 계획 문서.

---

## 4. 경계 · 실패 · 회귀 시나리오 점검

- **`docs/planning/`의 `README.md` 부재:** `CANON_DIRS`에 그대로 추가하면 `fs.readFileSync('docs/planning/README.md')`에서 `ENOENT` 예외가 난다. 인덱스 등재 검사와 머리말·이력 검사를 `CANON_DIRS` / `HEADER_CANON_DIRS`로 분리해 해결한다.
- **`#변경-이력` 앵커 깨짐 방지:** 저장소 전체 검색 결과 `#변경-이력` 참조는 `enemy-system.md` L4 한 곳뿐이며, L4 `> **개정:**` 줄 삭제로 함께 제거된다.
- **기계 미검출 죽은 참조 방지:** `enemy-system.md` L228 · L258의 평문 `변경 이력` 지칭은 `wf check-links`가 잡지 못하므로 §3.2에서 직접 정리하고 수동 검증 항목에 포함한다.
- **정본 → 결정 기록 링크 금지(`DocLinks.test.ts`):** `docs/planning/`은 `CANON_SCOPE` 안에 포함되므로 `## 기각된 대안` 절에 `sessions/` · `decisions/` 링크를 넣지 않는다. `magic-system-mage.md` `## 변경 이력` v1.3 끝의 `sessions/2026-06-24-inferno-plan.md` 표기도 함께 제거한다.
- **기존 `spec/` 15종과의 호환성:** `docs/development/spec/` · `docs/design/spec/` 15종 전체에서 `**개정:**` 문자열 출현이 0건임을 사전 실측했으므로 신규 `**개정:**` 부재 단언이 기존 정본을 깨지 않는다.
- **코드·씬 미변경 및 `qa-setup` 처리:** 기존 `tests/workflow/CanonDoc.test.ts`에 테스트를 직접 추가하므로 별도 슬라이스 테스트 파일은 신설하지 않고(`qa-setup`에서 `wf skip-test`로 기존 테스트 확장 사유를 기록), `game/**` 변경이 없으므로 QA 문서를 생략한다(`wf skip-qa`).

---

## 5. 검증 계획

### 5.1 자동 검증
- `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot` — `docs/planning/` 편입 및 `**개정:**` 부재 포함 전체 통과 확인
- `pnpm wf check-links` — 저장소 전체 마크다운 링크·앵커·정본 단방향 링크(`DocLinks.test.ts`) 통과 확인
- `pnpm wf verify` — 전체 테스트(`DocsReferences.test.ts` 포함) · 타입체크 · biome 린트 통과 확인

### 5.2 수동 확인 목록 (`game/**` 미변경 — QA 문서 생략 대체)
- [x] `docs/planning/` 5종 모두 표준 4요소 머리말(`# 제목` · `> 답하는 질문` · `- **최초 작성:**` · `- **상태:**`)을 갖추고 `- **이력:**` · `> **개정:**` · `- **기각:**` 줄이 없다
- [x] `enemy-system.md` · `magic-system-mage.md`의 `범위` · `관련 문서` 내용과 링크가 `---` 아래 도입부에 유실 없이 보존되고, §0~§14 절 번호가 그대로다
- [x] 5종 최하단 `## 기각된 대안` 절에 기존 기각 항목(8 + 4 + 4건)과 `## 변경 이력`에서 추출한 설계 반전·기각 결정(`enemy-system.md` 3건 · `magic-system-mage.md` 2건)이 링크 없이 정리되어 있다
- [x] `enemy-system.md` L228 · L258의 죽은 `변경 이력` 참조와 `design-roadmap.md` L18 · L73의 「세션 문서가 든다」 2곳이 정리되었다
- [x] `docs-references.md` §12 기계 검사 표가 `spec/` · `planning/` 전체 기준으로 동기화되었고, `backlog-docs.md`에 `F116` 2b 상태와 신규 항목 `F165`가 등록되었다

---

## 6. 독립 코드 리뷰어 제안

- **권장 1순위: `gemini` (독립 읽기 전용 서브에이전트)** — `game/**` 런타임이나 보안 경계 변경이 없는 순수 문서·테스트 정리 슬라이스이며, 선행 2a(`canon-history-strip-a`)에서도 `gemini` 리뷰로 Minor 3건을 정확히 검출하고 마감했다.
- **대안: `gpt` (`codex exec`)** — `CanonDoc.test.ts` 구조 변경과 `## 변경 이력` 기각 추출 누락 여부를 교차 모델로 점검하고 싶을 때 선택할 수 있다.
