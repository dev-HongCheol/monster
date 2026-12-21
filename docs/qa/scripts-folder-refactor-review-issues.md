# scripts-folder-refactor — 독립 코드 리뷰 이슈

- **리뷰어:** GPT (`codex exec`, `gpt-6.3-astra`, `high`)
- **리뷰 일자:** 2026-12-21
- **검토 범위:** `085084b4b859b8e663d25f74f808dc0ca1a46c45..cb5036645ac0d96e228f8bdea2c480c849242aef`
- **요구사항 · 계획:** [`../development/sessions/2026-12-20-scripts-folder-refactor-plan.md`](../development/sessions/2026-12-20-scripts-folder-refactor-plan.md)
- **전체 변경:** 159개 파일, 735줄 추가, 301줄 삭제 (`cso` 비대상)
- **종합 판정:** **Ready to merge: Yes** (Critical 0 · Important 0 · Minor 4)

---

## 1. `.meta` 검증 결과

| 검증 항목 | 결과 |
|---|---|
| 기존 스크립트 `.meta` 짝 이동 | 47/47 정상 |
| 이동 전후 파일 내용 및 UUID 보존 | 47/47 일치 |
| 고아 `.meta` 삭제 | 9/9 정상 |
| 삭제 UUID의 에셋 참조 | 0건 |
| UUID 중복·교체·신규 조기 커밋 | 0건 |
| 씬 3개·프리팹 9개 스크립트 참조 | 30/30 정상 |

`check-meta`에서 검출한 신규 폴더 `.meta` 13개는 계획상 `user-verification` 이후 `PR승인` 턴에 커밋할 대상이므로 현 단계 결함으로 분류하지 않았다.

## 2. 강점

- **계획과 실제 배치가 일치한다.** 게임 스크립트 63개를 대조한 결과 이동 대상 47개가 계획의 배치표와 정확히 일치하며, `logic/lab/NodeFactoryPool.ts:1`도 순수 로직 의존성을 유지한다.
- **런타임 동작을 보존했다.** 게임 스크립트 전체 AST를 비교해 `import` 경로·정렬·포맷 외에 실행 본문 변경이 없음을 확인했다.
- **영구 가드가 향후 확장을 고려했다.** `tests/logic/ScriptsFolderRefactor.test.ts:109-151`은 필수 도메인 존재를 확인하면서 규칙에 맞는 신규 도메인을 허용하고, `:195-212`는 고아 `.meta`만 검사해 신규 에셋 생성 절차와 충돌하지 않는다.
- **기존 회귀 테스트를 강화했다.** `tests/logic/P2bCardLevelupCut.test.ts:110-122`가 삭제된 스크립트 재유입을 하위 폴더까지 탐지한다.
- **과거 세션 문서 변경 범위가 적절하다.** `docs/development/sessions/2026-12-14-adr-retire-cleanup-plan.md:149-157`은 이동 경로만 치환해 `docs-references.md` §9 예외에 부합한다.

## 3. 이슈 목록 및 처리 상태

### Critical

이슈 없음. 런타임 결함, 에셋 참조 손상, 보안 결함, `.meta` 무단 생성·수정 정황을 발견하지 못했다.

### Important

이슈 없음. 핵심 요구사항 누락이나 현재 게임 동작에 영향을 주는 회귀를 발견하지 못했다.

### Minor

| ID | 위치 | 내용 및 영향 | 처리 상태 |
|---|---|---|---|
| **M1** | `tests/logic/ScriptsFolderRefactor.test.ts:65-87` | `cc` 참조 검출기가 `require(('cc'))`, `require('cc/env' as const)`, `type T = import('cc').Node`를 놓친다. 현재 게임 코드에는 해당 사례가 없으나 향후 탐지 범위 빈틈이 생길 수 있다. | **보류** — 코드 변경이 불필요한 경미한 보강 제안(`verification.md` 기준). 후속 `F172b` 또는 테스트 보강 시 괄호·타입 단언 unwrap 및 `ImportTypeNode` 검사를 함께 반영한다. |
| **M2** | `docs/development/spec/ops-cocos-assets.md:20` | 모든 에셋의 고아 `.meta`를 자동 검사하는 것처럼 읽히지만 실제 테스트 범위는 `game/assets/scripts/` 아래다. 이미지·리소스 삭제 시 자동 검사를 기대할 위험이 있다. | **보류** — 정본 1줄 범위 정밀화 제안(`verification.md` 기준). 다음 `ops-cocos-assets.md` 수정 시 "스크립트 폴더(`game/assets/scripts/`)"로 좁힌다. |
| **M3** | `docs/qa/scripts-folder-refactor-test.md:42` | `main.scene` 에디터 연결 항목에 `VfxLab`이 들어 있으나 실제로는 `SpellCaster.ts`가 실험실 활성화 시 동적 추가하는 컴포넌트라 검증자가 누락으로 오해할 수 있다. | **수정됨** — 에디터 연결 목록에서 제외하고 수동 테스트 3절에서 확인하도록 명시했다. |
| **M4** | `docs/qa/scripts-folder-refactor-test.md:48` | 최종 범위(`085084b..cb50366`)의 `R100`이 68건·`R<100`이 26건인데 순수 rename 94건으로 적혀 있었다. 순수 rename 94건은 이동 전용 커밋 `085084b..27de731` 기준이다. | **수정됨** — 순수 이동 커밋 범위(`085084b..27de731`)와 최종 범위(`085084b..cb50366`)의 rename 수치를 구분해 적었다. |

## 4. 미검증 항목 · 잔여 위험 · 롤백

- **미검증 항목:** Cocos Creator 3.8 에디터 프로젝트 오픈, 13개 신규 하위 폴더 `.meta` 자동 생성, 3개 씬·9개 프리팹 `Missing Script` 0건, 인게임 3씬 전이 및 `?lab=compare` 확인은 `user-verification`에서 사용자가 수행한다.
- **잔여 위험:** 없음 (기존 63개 `.ts.meta` UUID 보존 확인, `typecheck full`·`biome`·`vitest` 2090건 통과).
- **되돌리기 방법:** 문제가 발생하면 머지 커밋을 `git revert`하거나 브랜치의 3개 커밋(`27de731`, `576c2a7`, `cb50366`)을 되돌리면 이동 전 평면 구조와 기존 `.ts.meta` 상태로 복구된다.
