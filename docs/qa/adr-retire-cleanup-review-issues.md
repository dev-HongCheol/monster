# 독립 코드 리뷰 이슈 — `adr-retire-cleanup` (`F75` 2차)

- **브랜치:** `feat/adr-retire-cleanup`
- **리뷰어:** 1차 `gemini` (자동 폴백 — `gpt`(`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`) 실행 중 할당량 소진 `usage limit`, `exitCode=1`로 중단되어 `node .claude/workflow.mjs set-reviewer gemini --fallback` 기록 후 읽기 전용 Gemini 독립 서브에이전트로 전환)
- **검토 범위 (1차):** `cc682f778a08192004c769b0b5292e35184113a0..f74f6ef357b7da51e4129fa607ab8537f60e9958` (4개 커밋: `b186124`, `c43b383`, `71f02b1`, `f74f6ef`)
- **계획 문서:** [`2026-12-14-adr-retire-cleanup-plan.md`](../development/sessions/2026-12-14-adr-retire-cleanup-plan.md)
- **제외 항목 및 `.meta` 확인:** 변경 파일 총 47개(삭제 9개 · 신규 2개 · 수정 36개, `+304 / -684`). `pnpm-lock.yaml` 및 바이너리·이미지 변경 없음(삭제된 `docs/decisions/assets/004-feature-dev-workflow-state-machine.svg` 1건만 존재). `git diff --name-status ... -- '*.meta'` 기준 `.meta` 파일 변경 0건.

---

## 1차 리뷰 (Gemini 자동 폴백, 커밋 `f74f6ef`, 2026-12-14)

- **폴백 사유:** 1차 GPT 리뷰(`codex exec`, `gpt-6.2-astra`) 실행 중 OpenAI 할당량 소진(`usage limit`, `exitCode=1`)으로 결론 없이 중단되어 [`ops-skill-routing.md`](../development/spec/ops-skill-routing.md#독립-코드-리뷰어-스위칭과-자동-폴백) 절차에 따라 `gemini`로 자동 폴백해 읽기 전용 독립 서브에이전트(`high` 추론 수준)로 전체 diff를 검토했다.

### 강점

- `game/assets/scripts/**` 6개 파일(`EnemyController.ts`, `EnemyProjectile.ts`, `GameTypes.ts`, `HitboxLogic.ts`, `HudFormatLogic.ts`, `ResultStatsLogic.ts`)과 `tests/logic/PlayerHitbox.test.ts`에서 평문 `ADR 002`·`ADR 006` 주석만 소유 정본 경로와 절 표기로 치환해 런타임 동작 변경 0줄을 지켰다. 기존 주석 훼손이나 정본 코드로의 세션 문서 참조 유입도 없다.
- `tests/logic/DocLinks.test.ts`에서 기존 `.html` 한정 단언을 폐지된 `docs/decisions/` 아래 추적 파일 전체 0건 단언으로 승격해 확장자와 무관한 ADR 재유입과 목업 오배치를 단일 회귀망에서 차단했다.
- 과거 세션·QA 문서 중 삭제된 ADR 파일 자체를 지칭하는 문맥은 평문 코드 스팬으로 전환해 문장 모순을 막았고, 규칙 위치를 가리키는 링크는 소유 정본으로 재지정해 코드 펜스 밖의 깨진 `decisions/` 링크가 0건이 되었다.
- `CLAUDE.md`·`README.md`·정본 4종(`docs-references.md`, `docs-writing-style.md`, `docs/development/spec/README.md`, `docs/design/spec/README.md`)의 트리·표·안내문과 `docs-references.md` 최하단 `## 기각된 대안` 절이 정본 규칙과 테스트 보호 문자열을 지키며 일관되게 갱신되었다.
- `CSO_PATHS` 해당 파일 변경, 비밀값 노출, 워크플로 게이트 우회 요소가 없고 `.meta` 변경도 0건이다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

1. **[수정됨] `docs/development/sessions/2026-07-23-player-hitbox-plan.md:30` — 정본 치환 앵커 오지정 및 존재하지 않는 구 ADR 절 제목 잔존**
   - **문제:** 30행의 이동 원 발치 풋프린트 근거 링크가 `../spec/game-combat.md#1-형태--플레이어는-사각형-적-진영은-원`과 뒤따르는 `「결과·후속」`으로 남아 있다. 그러나 삭제 전 `006-collision-hitbox.md`의 이동 원 발치 풋프린트 내용은 [`game-combat.md`](../development/spec/game-combat.md#2-이동-충돌은-플레이어도-원이다) §2(`## 2. 이동 충돌은 플레이어도 원이다`)에 흡수되어 있으며, `game-combat.md`에는 `「결과·후속」` 절이 존재하지 않는다.
   - **이유와 영향:** 독자가 링크를 누르면 피해 히트박스 형태를 다루는 §1로 잘못 이동한 뒤 정본에 없는 절 이름을 찾게 되어 치환 결과가 정본 구조와 어긋난다.
   - **수정 방향:** 앵커를 `#2-이동-충돌은-플레이어도-원이다`로 바로잡고, 뒤의 `「결과·후속」`을 `§2(구 ADR 006 「결과·후속」)`로 보정한다.
   - **조치:** 30행 링크 앵커를 `#2-이동-충돌은-플레이어도-원이다`로 바꾸고 뒤 문구를 `§2(구 ADR 006 「결과·후속」)`로 보정했다.

#### Minor

1. **[수정됨] `docs/development/sessions/2026-12-14-adr-retire-cleanup-plan.md:18, 121, 181` — 계획 문서 내부 수치 및 QA 절 번호 오기 3건**
   - **문제:** 이번 슬라이스 계획 문서에 실제 diff·QA 문서와 어긋나는 표기가 세 곳 있다. 18행의 과거 세션 `decisions/` 링크 건수가 `35건`으로 적혀 있으나 실제 치환된 링크는 37건이고, 121행 소제목의 `11개 세션 + 1개 QA`는 아래 나열된 10개 세션(총 16개 중 10+3+3)과 모순되며, 181행의 `## 5. 자동 검증`은 실제 QA 문서에서 `## 4. 자동 검증`이다.
   - **이유와 영향:** PR 병합 뒤에는 과거 결정 기록으로 굳어져 수정하지 않으므로 내부 합계와 절 번호 불일치가 영구히 남는다.
   - **수정 방향:** 18행 `35건` → `37건`, 121행 `11개 세션` → `10개 세션`, 181행 `## 5. 자동 검증` → `## 4. 자동 검증`으로 정정한다.
   - **조치:** 세 곳의 수치와 절 번호를 정정하고, 122·128·134행의 ADR 001·006 치환 절 표기도 함께 동기화했다.
2. **[수정됨] `docs/development/sessions/2026-05-16-cocos-setup-plan.md:66`, `docs/development/sessions/2026-06-17-card-layer-fix-plan.md:10` — ADR 001 치환 링크의 앵커 미기재**
   - **문제:** ADR 002~007 치환 링크에는 대응 절 앵커를 모두 붙였으나, ADR 001 두 곳만 앵커 없이 `../spec/ops-build.md` 파일 루트를 가리킨다.
   - **이유와 영향:** 251줄 분량의 `ops-build.md`에서 Cocos 3.8 선택 근거(§1.5)를 독자가 직접 찾아 내려가야 하며 다른 치환 링크와의 일관성이 떨어진다.
   - **수정 방향:** 두 링크에 `#15-엔진-버전과-assetsresources-배치-원칙` 앵커를 붙인다.
   - **조치:** 두 문서의 `ops-build.md` 링크에 `#15-엔진-버전과-assetsresources-배치-원칙` 앵커를 추가했다.
3. **[수정됨] `tests/workflow/CanonDoc.test.ts:129` — 테스트 주석의 폐지 전 `세션·ADR` 표기 잔존**
   - **문제:** `CanonDoc.test.ts:129`에 `// 정본 → 세션·ADR 링크는 spec/docs-references.md §2가 금지한 방향이다.`가 남아 있어 갱신된 `docs-references.md` §2·§12(`세션·폐지된 decisions/`)와 미세하게 어긋난다.
   - **이유와 영향:** 아래 정규식 `/\]\(.*(sessions|decisions)\//`는 폐지 경로 재유입 방어선으로 유지해야 하지만, 주석 문구가 현행 정본 표현과 일치하지 않는다.
   - **수정 방향:** 주석을 `// 정본 → 세션·폐지된 decisions/ 링크는 spec/docs-references.md §2가 금지한 방향이다.`로 맞춘다.
   - **조치:** 129행 주석을 `세션·폐지된 decisions/` 표현으로 수정했다.

### 정책 · 설계 의견

- 해당 사항 없음.

### 1차 종합 판정

- **병합 가능 여부:** `With fixes` (Important 1건과 Minor 3건 모두 수정 완료, GPT 2차 재리뷰 진행)
