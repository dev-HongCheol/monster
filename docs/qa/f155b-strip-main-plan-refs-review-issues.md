# F155b 독립 코드 리뷰 결과

- **브랜치:** `feat/f155b-strip-main-plan-refs`
- **리뷰어:** `gemini` (`research` 독립 읽기 전용 서브에이전트)
- **리뷰 범위:** `3142df95017168aa6b36ea70bc1ef7354d793e16..fba8c8e26852c0c731aa3e6a051997c499ea43c5` (단일 커밋 `fba8c8e`, 14개 파일 변경: `+563 / -205`)
- **종합 판정:** **병합 가능 (Ready to merge: Yes)** — Critical 0건, Important 0건, Minor 3건(보류)

---

## 1. 검토 범위 및 확인 결과

- **변경 파일 14개 전체 및 대조 원문 확인:**
  - 본편 코드 8개: `SpellCaster.ts`, `SpatialGrid.ts`, `EnemyVisualLogic.ts`, `SpawnDirectorLogic.ts`, `ObjectPoolLogic.ts`, `FireSchedulerLogic.ts`, `OrbitLogic.ts`, `SpellPatternLogic.ts`
  - 테스트·헬퍼 3개: `tests/docs/helpers/CommentPlanGuard.ts`, `tests/docs/F155aStripLabPlanRefs.test.ts`, `tests/docs/F155bStripMainPlanRefs.test.ts`
  - 문서 3개: `docs/development/sessions/2026-12-23-f155b-strip-main-plan-refs-plan.md`, `docs/qa/f155b-strip-main-plan-refs-test.md`, `docs/development/backlog-implement.md`
  - 대조 원문: `docs/planning/enemy-system.md` §8, `docs/development/sessions/2026-06-24-inferno-plan.md` §7 A-1, `docs/qa/f155a-strip-lab-plan-refs-review-issues.md`, `docs/development/spec/docs-references.md`, `docs/development/spec/code-conventions.md`, `game/assets/scripts/systems/GrowthStatProvider.ts`, `SpellCaster.ts` `_castOrbit`·`_advanceOrbits`·`_reconcileOrbVfx`
- **제외 대상 및 `.meta` 확인:** `pnpm-lock.yaml`·바이너리·이미지·모델·`.scene`·`.prefab` 변경 없음. `git diff --name-status 3142df95..fba8c8e2 -- '*.meta'` 결과 `.meta` 변경 0건이다.
- **비주석 코드 불변 직접 검증:** `ts.createPrinter({ removeComments: true })`로 `3142df95`와 `fba8c8e2`의 본편 8개 파일을 직접 대조한 결과 8/8 파일 모두 출력이 완전히 동일하다(`TOTAL_DIFFS: 0`).
- **작업 트리 참고:** 커밋 범위 밖의 `.claude/workflow-state.json`만 수정 상태(`M`)다.

---

## 2. 강점

1. **비주석 코드 완전 불변 및 요구사항 전수 정합:** 계획 §3-1의 본편 8개 파일 13곳, §3-2의 공용 헬퍼·`F155a` 통합·`F155b` 신설, §3-3의 `backlog-implement.md:77` `F181` 등재가 빠짐없이 일치하며 실행 코드·문자열 리터럴·타입 변경이 0건이다.
2. **실존 정본 및 실제 코드 동작 정합:**
   - `SpawnDirectorLogic.ts:6`의 `` `docs/planning/enemy-system.md` §8(스폰 구성) ``이 실존 정본 제목(`## 8. 스폰 구성 (Spawn Composition)`)과 정확히 일치한다.
   - `SpellCaster.ts:452`(수정 전 L453)의 「수명 ≥ 쿨다운으로 활성 중 재시전할 때도 기존 노드를 재사용해 풀 누수를 막는다」가 실제 `_reconcileOrbVfx`(`SpellCaster.ts:458-476`) 동작 및 `2026-06-24-inferno-plan.md` §7 A-1 의도와 정확히 일치한다.
   - `SpellCaster.ts:41` 아래의 `GrowthStatProvider.damageFactor`/`effectiveCooldown`이 `GrowthStatProvider.ts:65-71` 메서드명과 일치한다.
   - `OrbitLogic.ts`의 계획 파일명 및 내부 절 번호(`§6.4`×2·`§6.1`·`§6.2`)가 모두 제거되고 의미가 자기완결로 유지된다(`단일 인스턴스 갱신` 보존).
3. **`F155a` 리뷰 보류 사항 해소 및 공용 헬퍼 설계:** `tests/docs/helpers/CommentPlanGuard.ts`로 AST 주석 추출·정규화·판정 로직을 일원화해 중복을 없앴고, `CANON_MD_BEFORE_RE`·`CHAINED_SECTION_BEFORE_RE`의 꼬리를 단일 개행 상한(`[ \t]*(?:\r?\n[ \t]*)?$`)으로 좁혀 빈 줄 문단 경계 차단 케이스를 추가했다. `PLAN_REF_RE` 괄호 오탐 방지와 `isCanonMdPath`의 비-plan 날짜 접두·QA 기록 파일명 차단도 단위 테스트로 검증했으며, `game/assets/scripts/**/*.ts` 전체 65개 파일의 공통 4종 위반이 0건임을 직접 확인했다.
4. **보안 기본선:** 비밀값 노출·셸 인젝션·경로 탈출·워크플로 게이트 우회가 없다.

---

## 3. 이슈

### Critical
- **이슈 없음** (변경 14개 파일, `.meta` 변경 0건, 본편 8개 파일 비주석 AST 출력 동일성, 보안 기본선 확인 완료)

### Important
- **이슈 없음**

### Minor (기본 보류)

1. **`tests/docs/helpers/CommentPlanGuard.ts:47-48` — `PLAN_REF_RE`의 일반 명사 `계획`·`플랜` + 정본 `§` 동시 등장 오탐 가능성 및 중복 대안**
   - **문제:** 두 번째 분기의 `[^\n()]{0,60}§`가 일반 한국어 명사 `계획`·`플랜`과 같은 줄 60자 안의 정본 절 참조(`§`)까지 묶어 매치한다(`// 발사 계획이 끝나면 정본 §8(스폰 구성)을 확인한다.` 등). 또한 첫 번째 분기의 `(?:\s*\(|\s*§|\s+[^\n()]{0,60}§|\b)`는 마지막 `\b` 때문에 앞의 세 대안이 사실상 중복이다.
   - **보류 사유:** 현재 65개 파일에서 오탐이 0건이고 승인된 계획 §3-2와 정확히 일치하므로 당장 실패하지 않는다. 후속 `F181`에서 본편 주석에 정본 `문서명 §번호(항목명)` 표기를 늘릴 때 첫 번째 분기를 `(?:계획|플랜|설계)\s*doc\b`로 단순화하고, 두 번째 분기의 `[^\n()]{0,60}§`를 문서 지칭 경계로 좁히며 오탐 회귀 케이스를 추가한다.

2. **`docs/development/sessions/2026-12-23-f155b-strip-main-plan-refs-plan.md:20` · `docs/development/backlog-implement.md:77` — `F181` 대상 본편 파일 수 편차**
   - **문제:** 계획 §1-1은 본편 단독 `§` 표기를 "26개 파일 약 150줄"로 적고 `backlog-implement.md:77` `F181` 요약은 "본편 약 18개 파일"로 적고 있으나, 현재 `CommentPlanGuard`의 `bare-section` 규칙으로 본편 51개 파일을 직접 돌린 실측값은 **19개 파일 · 147건**이다.
   - **보류 사유:** "약 18개"와 실측 19개는 근사치라 오작동 영향이 없다. 재리뷰를 유발하지 않기 위해 이번 커밋에서는 고치지 않고, `pr-ready` 문서 정리나 `F181` 착수 시 실측값(19개 파일 147건) 기준으로 맞춘다.

3. **`tests/docs/helpers/CommentPlanGuard.ts:44-45, 52-53` — 하이픈(`-`) 고정 파일명 패턴의 한계**
   - **문제:** `PLAN_FILE_RE`·`QA_FILE_RE`·`DATE_PREFIX_MD_RE`·`QA_SUFFIX_MD_RE`가 하이픈(`-`) 구분 파일명만 매치하므로 언더스코어 변형(`2026-10-12_foo.md`, `foo_test.md`)은 통과시킨다.
   - **보류 사유:** 저장소 파일명 규약이 kebab-case라 현재 65개 파일에 영향이 없다. 실제 변형 유입이 우려될 때 `[-_]`로 확장한다.

---

## 4. 정책 · 설계 의견 (기록 전용)

1. `F155aStripLabPlanRefs.test.ts`와 `F155bStripMainPlanRefs.test.ts`가 각각 `listTsFilesUnder`로 실험실 14개 파일을 중복 AST 파싱한다(65개 중 14개 중복). 현재 전체 테스트 시간에는 무해하지만 `backlog-implement.md:76` `F180`(중복 AST 정적 가드 정리 및 공용 파서 통합 검토)에서 두 파일도 함께 검토할 만하다.
2. `SpawnDirectorLogic.ts:6`의 `` `docs/planning/enemy-system.md` §8(스폰 구성) ``은 현재 정본 제목과 일치하나, `enemy-system.md` 상단 피벗 전환 안내대로 `P-3a`·`P-3c`에서 본문 개편 시 함께 대조할 대상이다.

---

## 5. 종합 판정

- **병합 가능 여부 (Ready to merge): Yes**
- **근거:** Critical·Important 이슈가 0건이고 `.meta` 변경 0건, 본편 8개 파일 비주석 AST 출력 8/8 동일, 65개 전체 스크립트 파일의 공통 4종 위반 0건 및 승인된 계획(§3-1~§3-3) 전 항목 정합을 직접 확인했다. Minor 3건은 모두 현재 오작동을 일으키지 않는 저영향 개선 권고이므로 보류한다.
- **미검증 항목·잔여 위험·되돌리기 방법:** 인게임 수동 실행은 주석만 수정해 비주석 출력이 분기점(`3142df9`)과 100% 동일하므로 미실행했다(QA 문서 참조). 되돌리기가 필요하면 단일 커밋 `fba8c8e`를 `git revert`하면 즉시 복원된다.
