# 게임 본편 주석 계획 참조 제거 및 주석 가드 전역 확장 (F155b)

> 게임 본편 코드 8개 파일의 JSDoc·주석에 남아 있는 과거 계획 문서 참조와 그 계획 문서 내부 절 번호 13곳을 걷어 내고, `F155a`에서 도입한 AST 기반 주석 회귀 가드를 공용 헬퍼로 추출해 `game/assets/scripts/**/*.ts` 전체(65개 파일)로 확장한다.

- **작성일:** 2026-12-23
- **브랜치:** `feat/f155b-strip-main-plan-refs`
- **상태:** 완료 (PR #152)
- **대상 항목:** `F155` 2차 완결(`F155b`) — 선행 `F155a`(PR #151, `3142df9`) 완료
- **정본:** 없음 — 기존 정본 규칙([`docs-references.md`](../spec/docs-references.md) §2(참조 방향) · [`code-conventions.md`](../spec/code-conventions.md) 주석 기준)을 게임 본편 코드 주석에 적용하고 회귀 가드를 전역 확장하는 정리 슬라이스이며 정본 명세는 바꾸지 않는다
- **코드 리뷰어:** `gemini` (독립 서브에이전트 — 사용자 확정, `pnpm wf set-reviewer gemini` 기록 완료)

---

## 1. 배경과 목표

### 1-1. 문제 정의

코드와 JSDoc은 현재 명세를 설명하는 정본 층이므로, 과거 결정 기록인 세션 계획 문서(`YYYY-MM-DD-*-plan.md`)나 결정 기록 지칭 표현(`계획 doc` · `플랜 §` · `설계 doc`)을 현재 근거로 가리켜서는 안 된다([`docs-references.md`](../spec/docs-references.md) §2(참조 방향)). 앞선 `F155a`(PR #151)에서 실험실 코드 14개 파일의 계획 참조 제거와 정본 절 항목명 통일을 마쳤지만, 게임 본편 코드에는 아직 세 가지 과제가 남아 있다.

1. **게임 본편 직접 계획 참조와 계획 내부 절 번호 잔존 (8개 파일 13곳):** 본편 8개 파일(`SpellCaster.ts` · `SpatialGrid.ts` · `EnemyVisualLogic.ts` · `SpawnDirectorLogic.ts` · `ObjectPoolLogic.ts` · `FireSchedulerLogic.ts` · `OrbitLogic.ts` · `SpellPatternLogic.ts`)에 과거 계획 파일명(`2026-06-*-plan.md`) 5곳, `플랜 §` · `설계 doc(...)` 지칭 3곳, 그리고 해당 계획 문서 내부에서만 통하는 절 번호 5곳(`OrbitLogic.ts`의 `2026-06-24-inferno-plan.md` 절 번호 4곳과 `SpellCaster.ts:453`의 `§7 A-1` 1곳)이 남아 있다.
2. **주석 회귀 가드의 검사 범위가 실험실 14개 파일에 한정됨:** [`tests/docs/F155aStripLabPlanRefs.test.ts`](../../../tests/docs/F155aStripLabPlanRefs.test.ts)는 `components/lab/`과 `logic/lab/`만 검사하므로 본편 51개 파일에 계획 문서 참조가 다시 들어가도 막지 못한다. 또한 [`f155a-strip-lab-plan-refs-review-issues.md`](../../qa/f155a-strip-lab-plan-refs-review-issues.md)에서 보류·기록한 세 가지 개선점(`hasAdjacentCanonMd`의 빈 줄 문단 경계 정규식, `PLAN_REF_RE`의 일반 명사 괄호 오탐 방지와 `계획 doc(` 검출 보강, 날짜 접두 비-plan 파일명 및 QA 파일명 차단)을 전역 확장 시 함께 정리할 필요가 있다.
3. **본편 잔여 단독 절 번호(`§`) 표기의 후속 추적 분리 필요:** 본편 코드에는 직접 계획 참조와 별개로 `docs/planning/magic-system-mage.md`·`enemy-system.md` 등 기획 정본의 절 번호를 문서명·항목명 없이 적은 단독 `§` 표기(`GameTypes.ts` 32건 · `EnhancementLogic.ts` 29건 · `EnemyController.ts` 19건 등 26개 파일 약 150줄)가 광범위하게 남아 있다. 이를 이번 PR에 함께 넣으면 작은 PR 상한을 크게 넘고 `P-3a` 진입을 늦추므로 별도 백로그 항목(`F181`)으로 분리해 추적해야 한다.

### 1-2. 성공 기준

1. `game/assets/scripts/**/*.ts` 전체(현재 65개 파일)의 주석에서 ① 날짜 접두 세션 문서 파일명(`YYYY-MM-DD-*.md`), ② QA 시점 기록 파일명(`*-test.md` · `*-review-issues.md` · `*-security-issues.md`), ③ 결정·QA 기록 디렉터리 경로(`sessions/` · `decisions/` · `docs/qa/`), ④ 계획·플랜·설계 문서 지칭 참조(`계획 doc` · `플랜 §` · `설계 doc(...)` 등)가 0건이 된다.
2. `OrbitLogic.ts`의 계획 내부 절 번호 4곳(`§6.4`×2 · `§6.1` · `§6.2`)과 `SpellCaster.ts:453`의 계획 내부 절 번호(`§7 A-1`)를 제거해 주석 자체만으로 동작과 불변식을 복원할 수 있게 만들고, 실존 정본을 가리키는 `SpawnDirectorLogic.ts:6`은 `` `docs/planning/enemy-system.md` §8(스폰 구성) `` 형식으로 통일한다.
3. 수정 대상 본편 8개 파일의 비주석 실행 코드(TypeScript 토큰·문자열 리터럴·타입·런타임 동작)는 단 한 줄도 바뀌지 않는다.
4. 공용 헬퍼 `tests/docs/helpers/CommentPlanGuard.ts`를 신설하고 [`tests/docs/F155aStripLabPlanRefs.test.ts`](../../../tests/docs/F155aStripLabPlanRefs.test.ts)가 이를 재사용하도록 통합해 판정 로직 중복을 없앤다. 신규 가드 `tests/docs/F155bStripMainPlanRefs.test.ts`는 `qa-setup`에서 본편 8개 파일 8곳(검출 12건)을 잡아 의도된 RED 실패를 내고, 구현 후 GREEN으로 통과하며 `F155a` 리뷰 Minor 1·정책 의견 2건을 모두 단위 테스트로 검증한다.
5. [`backlog-implement.md`](../backlog-implement.md) `F-3. 정리 · 리팩터`에 본편 잔여 단독 `§` 표기 정리 및 `bare-section` 가드 전역 확장 항목(`F181`)을 등재한다.
6. 통합 검증(`pnpm wf verify`: `biome` · `tsc` · 전체 `vitest`)과 QA 문서·링크 점검(`wf check-qa` · `wf check-links`)이 모두 통과한다.

### 1-3. 범위 밖 (비목표)

- **본편 잔여 단독 절 번호(`§`) 일괄 정리 (`F181`로 분리):** `GameTypes.ts` · `EnhancementLogic.ts` · `EnemyController.ts` · `SpellCaster.ts`(L41·L453 외 기획 정본 절 번호) · `SpellPatternLogic.ts`(L52·L55의 `§9.2`) 등 정본 문서명·항목명이 빠진 단독 `§` 표기와 `bare-section` 규칙의 전역 확장은 [`backlog-implement.md`](../backlog-implement.md) `F181`로 분리한다.
- **테스트 파일 주석 및 `describe` 라벨:** `tests/**` 내부 주석과 테스트 설명 문자열은 `F155` 원문 범위(`game/assets/scripts/**/*.ts`) 밖이므로 건드리지 않는다.
- **건드리지 않는 코드와 다른 주석 백로그:** `F5`(`Projectile.ts:110` 노후 주석) · `F22`(`EnemyController` 계약 주석) · `F23` · `F157`(실험실 낡은 문구·주석) · `F180`(전체 AST 가드 테스트 공용 파서 통합)은 각자 별도 항목으로 유지한다. 이번 슬라이스에서는 씬(`.scene`) · 프리팹(`.prefab`) · `.meta` · 런타임 로직을 전혀 변경하지 않는다.

---

## 2. 실물 조사 근거와 대안 비교

### 2-1. 2026-12-23 현재 코드베이스(`3142df9`) 전수 실측

`main`(`3142df9`)의 `game/assets/scripts/**/*.ts` 전체 65개 파일(실험실 14개 + 본편 51개)을 TypeScript 파서 AST 주석 추출로 전수 스캔한 결과는 아래와 같다.

- **전역 계획 참조 규칙 위반: 본편 8개 파일 8곳 (검출 12건), 실험실 14개 파일 및 기타 본편 43개 파일은 0건**
  - 세션 계획 파일명(`YYYY-MM-DD-*-plan.md`): 5개 파일 5곳(`SpatialGrid.ts:1`, `EnemyVisualLogic.ts:4`, `ObjectPoolLogic.ts:2`, `OrbitLogic.ts:55`, `SpellPatternLogic.ts:37`).
  - `플랜 §` · `계획 doc` · `설계 doc(` 지칭: 위와 겹치는 4곳 외 추가 3개 파일 3곳(`SpellCaster.ts:41`, `SpawnDirectorLogic.ts:6`, `FireSchedulerLogic.ts:4`).
  - 날짜 접두 비-plan 파일명(`YYYY-MM-DD-*.md`), `sessions/` · `decisions/` · `docs/qa/` 경로, QA 시점 기록 파일명(`*-test.md` · `*-review-issues.md` · `*-security-issues.md`)은 위 5건을 제외하면 전체 65개 파일에서 0건이다.
- **같은 계획 문서에서 파생된 계획 내부 절 번호: 2개 파일 5곳**
  - `OrbitLogic.ts`: L55(`2026-06-24-inferno-plan.md`) 바로 아래에 같은 계획 문서의 절 번호 4곳(`L56 §6.4`, `L58 §6.1`, `L69 §6.4`, `L108 §6.2`)이 달려 있다.
  - `SpellCaster.ts:453`: `2026-06-24-inferno-plan.md`의 아키텍처 항목을 직접 가리키는 `(§7 A-1)`이 남아 있음을 `2026-06-24-inferno-plan.md` 원문 대조로 확인했다.
- **실존 정본 및 현재 코드 대조 확인:**
  - [`docs/planning/enemy-system.md`](../../planning/enemy-system.md) `## 8. 스폰 구성 (Spawn Composition)`은 실존 정본 절이므로 `SpawnDirectorLogic.ts:6`은 `` `docs/planning/enemy-system.md` §8(스폰 구성) ``으로 교체한다.
  - `SpellCaster.ts:41` 아래 설명의 `GrowthStatProvider.damageFactor` · `effectiveCooldown`은 현재 [`GrowthStatProvider.ts`](../../../game/assets/scripts/systems/GrowthStatProvider.ts#L65-L71) 메서드명과 정확히 일치한다.
  - `SpellPatternLogic.ts:52, 55`의 `(§9.2)`는 실존 정본 [`docs/planning/magic-system-mage.md`](../../planning/magic-system-mage.md) `### 9.2 배치 패턴`을 가리키므로 계획 절 번호가 아니다(`F181` 대상).
- **보관 백로그 점검:** `backlog-implement.md`의 최대 항목 ID는 `F180`이므로 신규 후속 백로그 항목 ID는 `F181`로 채번한다(기존 관련 항목 `F5` · `F22` · `F23` · `F157` · `F180`과 중복 없음).

### 2-2. 대안 비교

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (채택):** 본편 직접 계획 참조 8개 파일(13곳) 정리 + 공용 주석 가드 헬퍼 추출 및 계획 참조 3종 전역 확장 + 단독 `§` 표기는 `F181`로 분리 | 8개 파일의 계획·플랜·설계 문서 참조와 직결 계획 절 번호만 정리하고, 가드의 계획·결정·QA 기록 참조 규칙을 `game/assets/scripts/**/*.ts` 전체로 확장하며, 실험실 14개 파일의 `bare-section` 규칙은 그대로 유지한다 | `F155` 원문 취지를 1개 PR(본편 8파일)로 완결해 `P-3a` 진입을 막지 않으면서, 계획 문서 참조 재유입을 코드베이스 전체에서 영구 차단하고 `F155a` 리뷰 Minor 1·정책 의견도 함께 해소한다 | **채택** |
| **안 B:** 본편 단독 `§` 표기 포함 26개 파일 전체를 `F155b`·`F155c`·`F155d`로 분할 완결 | `GameTypes.ts`(32건)·`EnhancementLogic.ts`(29건)·`EnemyController.ts`(19건) 등 26개 파일의 모든 단독 `§`를 `문서명 §번호(항목명)`으로 바꾸고 `bare-section`까지 전역 확장한다 | 일관성은 높지만 슬라이스가 2~3개 늘어나 `P-3a` 착수가 늦어지고, `P-3a`에서 크게 개편될 파일의 구 기획 절 번호를 먼저 손보는 비효율이 생긴다 | 기각 |
| **안 C:** 8개 파일 주석만 고치고 `F155b` 가드 로직을 `F155a`에서 복사해 유지 | 공용 헬퍼를 만들지 않고 `F155bStripMainPlanRefs.test.ts` 안에 AST 추출과 정규식을 중복 작성한다 | `F155a`와 `F155b`에 판정 로직 사본이 둘 생겨 향후 규칙 보강 시 드리프트가 발생한다 | 기각 |

### 2-3. 경계 조건 · 불변식 · 엔진/보안 점검

- **구문·동작 불변식:** `ts.createPrinter({ removeComments: true })`로 주석을 떼어 낸 출력이 분기점(`3142df9`)과 수정 후 8개 파일 모두 100% 동일해야 한다(실행 코드·문자열 리터럴·타입 변경 0줄).
- **오탐 방지와 문단 경계 불변식:**
  - `PLAN_REF_RE`는 `계획 doc` · `플랜 doc` · `설계 doc`은 단독·괄호·`§` 모두 차단하되, 일반 단어 `계획` · `플랜`은 뒤에 `§`가 오거나 괄호 안에 날짜(`YYYY-MM-DD`)·`§`·`.md` 파일명이 있을 때만 차단한다. 따라서 `발사 계획(최대 9발)`이나 `방향성 부채꼴 발사 계획.` 같은 한국어 주석은 오탐하지 않는다.
  - `CANON_MD_BEFORE_RE`와 `CHAINED_SECTION_BEFORE_RE` 끝의 `\s*$`를 단일 줄바꿈 상한(`[ \t]*(?:\r?\n[ \t]*)?$`)으로 좁혀 `*` 없는 빈 줄이나 공백만 있는 빈 JSDoc 줄이 사이에 낀 문단 경계를 건너뛰지 못하게 막는다(`F155a` 리뷰 Minor 1 해소).
  - `isCanonMdPath`와 전역 파일명 검사는 `-plan.md`뿐 아니라 날짜 접두 세션 문서(`YYYY-MM-DD-*.md`), QA 시점 기록 문서(`*-test.md` · `*-review-issues.md` · `*-security-issues.md`), 디렉터리 경로(`sessions/` · `decisions/` · `docs/qa/`)를 모두 비정본으로 차단한다(`F155a` 리뷰 정책 의견 2 해소).
- **수명주기 · 씬 · 프리팹 · `.meta`:** 컴포넌트 수명주기, 이벤트·타이머 해제, 풀 재사용, `@property` 직렬화, `.scene`/`.prefab`/`.meta` 파일에는 변경이 없다. 다만 `game/**` 파일을 수정하므로 [`qa-setup.md`](../workflow/qa-setup.md) 규칙에 따라 `skip-qa`를 쓰지 않고 `docs/qa/f155b-strip-main-plan-refs-test.md`를 작성한다.
- **보안·신뢰 경계:** 외부 입력·저장·네트워크·자동화 스크립트(`.claude/**`)를 수정하지 않으므로 `CSO_PATHS` 비대상이다.

---

## 3. 구현 상세 사양

### 3-1. 게임 본편 주석 정리 (8개 파일 · 13곳)

> **쉬운 풀이:** 게임 본편 코드 8개 파일의 주석에서 과거 계획 파일명과 계획 문서 내부 절 번호를 걷어 내고, 코드만 읽어도 역할과 불변식을 바로 알 수 있는 문장이나 실존 정본 포인터로 바꾼다. 게임 화면과 동작은 전혀 바뀌지 않는다.

| 파일 | 위치 | 기존 주석 참조 | 변경 방향 |
|---|---|---|---|
| `components/spell/SpellCaster.ts` | L41, L453 | `플랜 § 4 근거:`, `(§7 A-1)` | L41의 `플랜 § 4 근거:`를 제거해 아래 세 불릿이 역할 설명과 바로 이어지게 정리한다. L453은 `(§7 A-1)`을 제거하고 「수명 ≥ 쿨다운으로 활성 중 재시전할 때도 기존 노드를 재사용해 풀 누수를 막는다.」로 인과를 자기완결로 적는다 |
| `logic/combat/SpatialGrid.ts` | L1 | `(계획 doc 2026-06-17-spatial-grid-plan.md)` | 계획 참조 괄호를 제거해 한 줄 JSDoc만으로 완결되게 정리한다 |
| `logic/enemy/EnemyVisualLogic.ts` | L4 | `계획 doc(2026-06-05-enemy-visuals-plan.md §4) 근거:` | 계획 참조 줄을 제거해 아래 두 불릿(순수 보간 분리·비정상 입력 클램프)이 곧바로 이어지게 정리한다 |
| `logic/enemy/SpawnDirectorLogic.ts` | L6 | `설계 doc(enemy-system.md §8) 근거:` | 실존 정본 규격에 맞춰 `` `docs/planning/enemy-system.md` §8(스폰 구성) 기준: ``으로 교체한다 |
| `logic/shared/ObjectPoolLogic.ts` | L2 | `(계획 doc 2026-06-06-object-pooling-plan.md §2.2)` | 계획 참조 괄호를 제거한다(바로 아래 문단과 설계 메모가 재사용·보관 상한 불변식을 이미 완결 설명한다) |
| `logic/spell/FireSchedulerLogic.ts` | L4 | `플랜 § 3 근거:` | `플랜 § 3 근거:` 줄을 제거해 아래 두 불릿(독립 쿨다운·미발사 시 쿨다운 보존)이 곧바로 이어지게 정리한다 |
| `logic/spell/OrbitLogic.ts` | L55, L56, L58, L69, L108 | `` 인페르노 슬라이스(`2026-06-24-inferno-plan.md`) 근거: ``, `(§6.4)`, `(§6.1)`, `(§6.4 단일 인스턴스 갱신)`, `(§6.2)` | L55의 계획 참조 줄을 제거하고, 같은 계획 문서의 내부 절 번호 4곳(`§6.4`×2 · `§6.1` · `§6.2`)도 함께 제거한다(L69는 `(단일 인스턴스 갱신)`만 남겨 의미를 유지한다) |
| `logic/spell/SpellPatternLogic.ts` | L37 | `설계 doc(2026-06-02-spell-pattern-engine-plan.md) 근거:` | 계획 참조 줄을 제거해 아래 세 불릿(`Directional` 부채꼴 분포·폴백·단위벡터 계약)이 곧바로 이어지게 정리한다 |

### 3-2. 공용 주석 회귀 가드 헬퍼 및 전역 가드 테스트

> **쉬운 풀이:** 실험실 가드에 들어 있던 주석 검사 로직을 공용 헬퍼 파일 하나로 뽑아낸 뒤, `F155a`(실험실 엄격 검사)와 `F155b`(본편 포함 전체 65개 파일의 계획·결정·QA 문서 참조 차단)가 같은 판정기를 공유하게 만든다.

- **공용 헬퍼 신설: `tests/docs/helpers/CommentPlanGuard.ts`**
  - `extractComments(source: string): CommentToken[]` — `ts.createSourceFile` + `getLeadingCommentRanges` · `getTrailingCommentRanges` 기반 주석 토큰 추출.
  - `normalizeCommentPrefix(raw: string): string` — 문자 길이와 개행 수를 1:1 보존하는 주석 장식 제거.
  - `isCanonMdPath(rawPath: string): boolean` — `-plan.md`, 날짜 접두(`YYYY-MM-DD-*.md`), QA 시점 기록 파일명(`-test.md` · `-review-issues.md` · `-security-issues.md`), `sessions/` · `decisions/` · `docs/qa/` 경로를 모두 거절한다.
  - `hasAdjacentCanonMd(normalizedBefore: string): boolean` — `CANON_MD_BEFORE_RE`와 `CHAINED_SECTION_BEFORE_RE`의 공백·줄바꿈 꼬리를 단일 개행 상한으로 제한해 빈 줄(문단 경계)을 건너뛰지 못하게 차단한다.
  - `findCommentViolations(source: string, options?: { checkBareSection?: boolean }): CommentViolation[]`
    - 공통 4종(전역 적용, 기본 `checkBareSection: false`):
      1. `plan-file`: `/\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md\b/gi` (날짜 접두 세션·계획 문서 파일명)
      2. `qa-file`: `/\b[a-z0-9-]+-(?:test|review-issues|security-issues)\.md\b/gi` (QA 시점 기록 파일명)
      3. `session-dir`: `/\b(?:sessions|decisions|docs\/qa)\//gi` (결정·QA 기록 디렉터리 경로)
      4. `plan-ref`: `/(?:(?:계획|플랜|설계)\s*doc(?:\s*\(|\s*§|\s+[^\n()]{0,60}§|\b)|(?:계획|플랜)\s*(?:§|[^\n()]{0,60}§|\(\s*(?:\d{4}-\d{2}-\d{2}|§|[^()\n]*\.md)))/gi`
    - 선택 1종(`checkBareSection: true`, 실험실 14개 파일 적용):
      5. `bare-section`: 소속 정본 `.md` 파일명 또는 괄호 항목명(`^\s*\([^()\n]{2,}\)`)이 빠진 절 번호 단독 표기.
  - `listTsFilesUnder(relDirs: readonly string[]): string[]` — 지정 상대 디렉터리 아래 모든 `.ts` 파일을 재귀 수집·코드포인트 정렬한다.
- **기존 실험실 가드 통합: `tests/docs/F155aStripLabPlanRefs.test.ts`**
  - 내부 중복 구현을 제거하고 `helpers/CommentPlanGuard.ts`를 import해 `findCommentViolations(source, { checkBareSection: true })`로 실험실 14개 파일 엄격 검사를 유지한다.
  - 단위 테스트에 `*` 없는 빈 줄과 공백만 있는 빈 JSDoc 줄이 사이에 낀 문단 경계 차단 케이스를 추가한다.
- **신규 전역 가드: `tests/docs/F155bStripMainPlanRefs.test.ts`** (`toPascal('f155b-strip-main-plan-refs')` 규약 일치)
  - **단위 테스트:** `계획 doc(` · `설계 doc(` · `플랜 §` · 날짜 접두 비-plan `.md`(`2026-10-12-foo.md`) · QA 시점 파일명(`foo-test.md` · `foo-review-issues.md`) · `docs/qa/` 경로 검출을 검증하고, 일반 명사 괄호(`발사 계획(최대 9발)`) · 실존 정본 참조(`` `docs/planning/enemy-system.md` §8(스폰 구성) ``) · 날짜 관측 메모(`2026-10-14 웹 빌드에서 확인`) · 문자열 리터럴은 통과시킴을 검증한다.
  - **실물 전역 가드 테스트:** `listTsFilesUnder(['game/assets/scripts'])`(현재 65개 파일 이상) 전체에 `findCommentViolations(content, { checkBareSection: false })`를 돌려 위반이 0건임을 단언한다.

### 3-3. 보관 백로그 후속 등재 (`docs/development/backlog-implement.md`)

> **쉬운 풀이:** 이번 슬라이스에서 범위 밖으로 떼어 둔 본편 잔여 단독 절 번호(`§`) 표기 정리를 보관 백로그에 `F181`로 등록해 잊히지 않게 관리한다.

- [`docs/development/backlog-implement.md`](../backlog-implement.md) `F-3. 정리 · 리팩터` 표 끝(`F180` 다음)에 아래 1행을 추가한다.
  - ID: `F181` · 상태: `열림` · 우선: `낮음`
  - 항목: `♻️ 본편 코드 주석의 단독 절 번호(§) 표기를 문서명 §번호(항목명)으로 통일 및 bare-section 가드 전역 확장`
  - 요약: `GameTypes.ts`·`EnhancementLogic.ts`·`EnemyController.ts`·`SpellCaster.ts` 등 본편 약 18개 파일의 단독 `§` 표기를 정리하고 `CommentPlanGuard`의 `checkBareSection` 검사를 `game/assets/scripts/**/*.ts` 전체로 확장한다(`P-3a` 이후 정본 갱신과 맞물려 진행).
  - 출처: `` [`sessions/2026-12-23-f155b-strip-main-plan-refs-plan.md`](sessions/2026-12-23-f155b-strip-main-plan-refs-plan.md) ``

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:**
   - `docs/qa/f155b-strip-main-plan-refs-test.md` 작성(Impact Map 8개 파일 · 씬/프리팹/에디터 연결 변경 없음 명시 · 자동 검증 섹션 · 비주석 출력 불변 확인 항목).
   - `tests/docs/helpers/CommentPlanGuard.ts`와 `tests/docs/F155bStripMainPlanRefs.test.ts` 작성 및 `tests/docs/F155aStripLabPlanRefs.test.ts` 공용 헬퍼 통합.
   - `pnpm exec vitest run tests/docs/F155bStripMainPlanRefs.test.ts --reporter=dot`과 `pnpm wf ready-impl`로 본편 8개 파일 8곳(검출 12건)에 의한 의도된 RED 실패 확인(`F155aStripLabPlanRefs.test.ts`는 GREEN 유지).
2. **`implementation`:**
   - §3-1 명세대로 본편 8개 파일 주석 13곳 수정(실행 코드 0줄 변경) 및 `ts.createPrinter({ removeComments: true })`로 분기점(`3142df9`)과 8/8 파일 비주석 출력 동일성 확인.
   - [`docs/development/backlog-implement.md`](../backlog-implement.md) `F-3` 표에 `F181` 1행 추가.
   - `node .claude/workflow.mjs canon-skip "정본 명세 변경 없음(기존 docs-references.md §2 규칙을 게임 본편 코드 주석에 적용하고 회귀 가드를 전역 확장)"` 기록.
   - `F155bStripMainPlanRefs.test.ts` · `F155aStripLabPlanRefs.test.ts` · `BacklogTwoTier.test.ts` 및 관련 본편 테스트 GREEN 확인.
3. **`verification`:**
   - `pnpm wf start-verification`으로 전체 검증(`biome` · `tsc` · 전체 `vitest`)과 `check-links` 통과 확인.
   - QA 문서 자동 검증 절에 실제 통과 수치와 분기점(`3142df9`) 대비 비주석 동일성 확인 근거를 확정 기록하고 `check-qa` 통과 확인.
   - 사용자 확정 독립 코드 리뷰어 실행 → `docs/qa/f155b-strip-main-plan-refs-review-issues.md` 기록 → `pass review` 통과 → Draft PR 생성.
4. **`user-verification` · `pr-ready`:**
   - 사용자 확인 및 `PR승인` 후 `pr-ready`에서 본 계획 문서 상태를 「완료」로 확정하고, [`next-up.md`](../next-up.md) `§0` 연속 후속에서 `F155b` 행을 제거하며 [`backlog-implement-archive.md`](../backlog-implement-archive.md)에 `F155`(`F155a` · `F155b`) 완결 기록을 이관한다.
   - Draft 해제 · 스쿼시 머지 · `pr-done` · `gbrain-sync.mjs` 색인 갱신으로 마무리한다.
