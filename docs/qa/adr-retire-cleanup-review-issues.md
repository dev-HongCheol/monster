# 독립 코드 리뷰 이슈 — `adr-retire-cleanup` (`F75` 2차)

- **브랜치:** `feat/adr-retire-cleanup`
- **리뷰어:** 1차 `gemini` (자동 폴백 — `gpt` 할당량 소진 `usage limit`, `exitCode=1`) · 2차 `gpt` (`codex exec`, `gpt-6.2-astra`, `reasoning_effort=high`) · 3차 `gemini` (독립 서브에이전트, `high` 추론 수준)
- **검토 범위 (최신 3차):** `cc682f778a08192004c769b0b5292e35184113a0..de5d6cc95f2df4f2ffc851ea6267548b7b76ded0` (1차: `..f74f6ef`, 2차: `..d6b30d4`)
- **계획 문서:** [`2026-12-14-adr-retire-cleanup-plan.md`](../development/sessions/2026-12-14-adr-retire-cleanup-plan.md)
- **제외 항목 및 `.meta` 확인:** 1차 변경 파일 47개, 2차 49개, 3차 50개(신규 3개 · 수정 38개 · 삭제 9개, 이 리뷰 기록 · `CanonDoc.test.ts` · `DocFs.ts` 포함). `pnpm-lock.yaml` 및 바이너리·이미지 변경 없음(삭제된 `docs/decisions/assets/004-feature-dev-workflow-state-machine.svg` 1건만 존재). `git diff --name-status ... -- '*.meta'` 기준 `.meta` 파일 변경 0건.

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

- **병합 가능 여부:** `With fixes` (Important 1건과 Minor 3건 모두 수정 완료, 커밋 `27569f2` · `d6b30d4`)

---

## 2차 재리뷰 (GPT, 커밋 `d6b30d4`, 2026-12-14)

### 강점 및 1차 지적 해소 확인

- 1차 Gemini 리뷰 지적 4건(`2026-07-23-player-hitbox-plan.md:30` §2 앵커 및 구 ADR 절명 표기, 계획 문서 수치·QA 절 번호 3건, ADR 001 치환 링크 `ops-build.md` §1.5 앵커 2건, `CanonDoc.test.ts:129` 주석 표현)이 모두 해소되었음을 확인했다.
- 게임 스크립트 6개와 `tests/logic/PlayerHitbox.test.ts`는 주석만 바뀌었고 런타임 동작과 기존 단언은 그대로 유지되었다.
- 추적 Markdown 358개에서 깨진 링크·앵커가 0건이고, HEAD의 `docs/decisions/` 추적 파일과 `.meta` 변경이 모두 0건임을 확인했다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

1. **[수정됨] `tests/helpers/DocFs.ts:32`, `tests/logic/DocLinks.test.ts:380` — 한글 파일명 시 `docs/decisions/` 재유입 검사 우회**
   - **문제:** 새 회귀 단언이 `p.startsWith('docs/decisions/')`로 경로를 검사하지만, `findTrackedFiles()`는 `git ls-files` 기본 출력을 줄바꿈으로 분리한다. Git 기본 설정(`core.quotepath=true`)에서 `docs/decisions/결정.md`처럼 비-ASCII(한글) 문자가 들어간 경로는 큰따옴표(`"`)로 감싸지고 8진수 이스케이프되어 출력되므로, 첫 문자가 `"`가 되어 `startsWith('docs/decisions/')` 검사를 통과한다.
   - **이유와 영향:** 이번 슬라이스의 핵심 요구사항인 폐지 경로(`docs/decisions/`) 아래 모든 추적 파일 검출이 한글 파일명에서 조용히 실패한다.
   - **수정 방향:** `findTrackedFiles()`에서 `git ls-files -z`를 사용해 NUL(`\0`)로 분리하고, 한글 이름의 경로도 위반 목록에 잡히는지 테스트로 검증한다.
   - **조치:** `tests/helpers/DocFs.ts`의 `findTrackedFiles(cwd = ROOT)`를 `git ls-files -z` 및 `\0` 분리로 수정하고, `tests/logic/DocLinks.test.ts`에 임시 git 저장소에서 `docs/decisions/결정.md`를 추적했을 때 원문 경로로 검출되는 회귀 테스트를 추가했다.

#### Minor

1. **[수정됨] `docs/development/sessions/2026-08-03-collision-shape-audit.md:198` — 삭제된 구 ADR 절명 잔존**
   - **문제:** 198행의 링크는 `game-combat.md` §3으로 연결되지만, 같은 문단 마지막 문장에 `ADR 007 「아트 규약 파생」`이 그대로 남아 있어 새 정본에 없는 제목을 지목한다.
   - **이유와 영향:** 독자가 정본에서 해당 제목을 찾지 못할 수 있다.
   - **수정 방향:** `game-combat.md §3(구 ADR 007 「아트 규약 파생」)`으로 보정한다.
   - **조치:** 198행 문장을 `` `game-combat.md` §3(구 ADR 007 「아트 규약 파생」) ``으로 수정했다.
2. **[수정됨] `docs/qa/adr-retire-cleanup-test.md:32` — `EolPolicy.test.ts` 파일 경로 오기**
   - **문제:** 자동 검증 체크 항목에 `tests/logic/EolPolicy.test.ts`로 적혀 있으나 실제 파일 위치는 `tests/docs/EolPolicy.test.ts`다(계획 문서 `2026-12-14-adr-retire-cleanup-plan.md:189`에도 동일 오기 존재).
   - **이유와 영향:** 적힌 경로로는 해당 테스트 파일을 개별 실행할 수 없다.
   - **수정 방향:** QA 체크리스트와 계획 문서의 경로를 `tests/docs/EolPolicy.test.ts`로 수정한다.
   - **조치:** QA 체크리스트(32행)와 계획 문서(189행) 모두 `tests/docs/EolPolicy.test.ts`로 정정했다.

### 정책 · 설계 의견

- 해당 사항 없음.

### 2차 종합 판정

- **병합 가능 여부:** `With fixes` (Important 1건과 Minor 2건 모두 수정 완료, 커밋 `de5d6cc`)

---

## 3차 재리뷰 (Gemini, 커밋 `de5d6cc`, 2026-12-14)

### 강점 및 2차 지적 해소 확인

- GPT 2차 리뷰 지적 3건(`tests/helpers/DocFs.ts:38-42` `git ls-files -z` 및 `\0` 분리 전환과 `tests/logic/DocLinks.test.ts:387-401` 한글 파일명 재유입 검출 테스트 추가, `2026-08-03-collision-shape-audit.md:198` 구 ADR 절명 보정, `adr-retire-cleanup-test.md:32` · `2026-12-14-adr-retire-cleanup-plan.md:189`의 `tests/docs/EolPolicy.test.ts` 경로 정정)이 모두 정확히 해소되었음을 확인했다.
- `CSO_PATHS` 대상인 `tests/helpers/DocFs.ts`는 고정 인수 배열(`['ls-files', '-z']`, `shell: false`)과 `r.status !== 0` 즉시 예외(fail-closed)를 지켜 보안 기본선·Windows/macOS 셸 이식성·기존 호출처 호환성(`cwd = ROOT`)을 충족한다.
- `tests/logic/DocLinks.test.ts`는 `child_process`를 직접 import하지 않고 `WfSandbox`와 `DocFs`를 경유해 `WorkflowDiet.test.ts`의 프로세스 분리 규약을 준수하며, `afterAll(cleanupSandboxes)`로 임시 저장소를 정리한다.
- `git ls-files docs/decisions` 추적 파일 0건 및 `.meta` 파일 변경 0건을 확인했다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

- 이슈 없음.

#### Minor (선택적 개선 권고 — 현 슬라이스 미반영)

1. **[보류] `tests/logic/DocLinks.test.ts:387-401` — 호스트 `core.quotepath=false` 설정 시 `-z` 회귀 테스트 검증력 약화 가능성**
   - **문제:** `findTrackedFiles(repo)`는 호스트 전역 `gitconfig`를 그대로 읽으므로, 전역 `core.quotepath=false`가 켜진 환경에서는 향후 `-z`가 실수로 제거되어도 테스트가 거짓 통과할 수 있다.
   - **판단:** 현재 `DocFs.ts`에 `git ls-files -z`가 이미 반영되어 있고 표준 Git 기본값(`core.quotepath=true`)에서 정상 검증되므로 머지 차단 사유가 아니다.
2. **[보류] `docs/qa/adr-retire-cleanup-test.md:17` — Impact Map에 리뷰 수정 파일(`tests/helpers/DocFs.ts`, `tests/workflow/CanonDoc.test.ts`) 미기재**
   - **문제:** `## 4. 자동 검증`에는 최신 전체 테스트 통과 근거(`41/41` · `2179/2179`)가 반영되었으나 `## 1. Impact Map` 표에는 리뷰 수정으로 추가된 두 파일이 빠져 있다.
   - **판단:** 자동 검증과 리뷰 기록에 변경·검증 내역이 남아 있어 현 시점 병합 차단 사유가 아니다.

### 정책 · 설계 의견

- 해당 사항 없음.

### 3차 종합 판정

- **병합 가능 여부:** `Yes` (Critical · Important 0건, 2차 지적 3건 해소 및 `DocFs.ts` 보안 기본선·이식성·호환성 확인 완료)
