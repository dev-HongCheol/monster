# F200·F199 버그 일괄 수정 및 F118 폐기 코드 리뷰 이슈

- **대상 브랜치:** `feat/f200-f199-bugfixes`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트 `Gemini Neon (High)`)
- **검토 커밋 범위:** `36c16468be3b63ded30abe035294b1e996f8fb2f..42adc651a1ca19a079c6ece16a5a1cb06d98385d`
- **계획 문서:** [`2026-12-30-f200-f199-bugfixes-plan.md`](../development/sessions/2026-12-30-f200-f199-bugfixes-plan.md)
- **QA 문서:** [`f200-f199-bugfixes-test.md`](f200-f199-bugfixes-test.md)
- **보안 감사 (`pass cso`):** 해당 없음 (`CSO_PATHS` 변경 0건, 상시 보안 기본선만 검토)

---

## 1. 검토 범위

- **변경 파일 8개:** `MovementLogic.ts`, `EnemyController.ts`, `result.scene`, `EnemyMovement.test.ts`, `ResultStats.test.ts`, `next-up.md`, `f200-f199-bugfixes-test.md`, `2026-12-30-f200-f199-bugfixes-plan.md`
- **교차 확인 파일:** `enemies.json`, `EnemyAttackLogic.ts`, `ResultController.ts`, `code-conventions.md`, `docs-writing-style.md`, `docs-references.md`, `ops-cocos-assets.md`
- **제외 항목 및 `.meta` 확인:** 바이너리·`pnpm-lock.yaml` 변경 없음, `.meta` 변경 0건(신규 에셋 0건).

---

## 2. 강점

- **순수 로직 분리 및 부동소수점 경계 처리:** `stepToward`를 `logic/enemy/MovementLogic.ts`에 추출해 엔진 없이 결정적 검증이 가능하며, 남은 거리 이하에서 `target` 좌표를 그대로 반환해 오버슈트와 1 ULP 잔차 진동을 동시에 차단했다.
- **씬 직렬화 무결성:** `StatsScroll` `cc.Widget`(`__id__: 44`)을 `TOP | BOT | CENTER`(`21`, 폭 `720px`)로 전환하고 `view`(`__id__: 19`)의 신규 `cc.Widget`을 배열 끝(`__id__: 89`)에 추가해 기존 `0..88` 참조 인덱스를 보존했으며, `_id` 중복과 키 스키마 이탈이 없다.
- **기존 소유 테스트 누적과 문서 정합:** 새 테스트 파일 증식 없이 `EnemyMovement.test.ts`·`ResultStats.test.ts`에 회귀 테스트를 누적했고, 주석과 문서가 작성·참조 규약에 맞는다.

---

## 3. 이슈

### Critical
- 이슈 없음.

### Important
- 이슈 없음.

### Minor (보류 기록)

| # | 위치 | 내용 | 처리 |
|---|---|---|---|
| M1 | [`tests/game/enemy/EnemyMovement.test.ts:263`](../../tests/game/enemy/EnemyMovement.test.ts#L263) | `pos !== (0, 0)` 분기의 실패 메시지가 `'도달 뒤 다시 목표로 이동하면 안 된다'`로 작성돼, 실패 시 "목표에서 벗어났다"는 의도와 반대로 읽힐 수 있음 | **보류** — 검증 로직 자체는 정상이며 오작동 위험이 없는 문구 다듬기이므로 본 PR에서는 수정하지 않고 기록 유지 |
| M2 | [`tests/game/ui/ResultStats.test.ts:268-291`](../../tests/game/ui/ResultStats.test.ts#L268-L291) | `StatsScroll` `cc.Widget`의 `_top`(`110`)·`_bottom`(`90`)·`_horizontalCenter`(`0`)·`_enabled` 및 `view` `cc.Widget`의 `_enabled`·`node.__id__` 역참조 미단언 | **보류** — 현재 `result.scene` 실제 값은 모두 정확하므로 후속 정산 씬 개편(`F190`)이나 테스트 정리 시 보강 |

---

## 4. 정책 · 설계 의견 (기록 전용)

- 이번 슬라이스는 계획대로 `chase` 이동(`_followPlayer`)에만 `stepToward`를 적용했다. 향후 백로그 `F17`(`lunge`의 `Chase`·`Cooldown` 추격 겹침 가드)을 진행할 때 `stepToward`를 재사용하면 추격 이동 전반의 정지 정책을 하나로 통일할 수 있다.

---

## 5. 종합 판정

- **병합 가능 여부 (Ready to merge): Yes**
- **근거:** `F200`(`stepToward` 추출 및 `_followPlayer` 위임), `F199`(`result.scene` `StatsScroll`·`view` `cc.Widget` 직렬화 및 참조 무결성), `F118` 폐기 정리가 승인된 계획과 코드·문서 규약에 맞게 구현됐으며 Critical·Important 이슈가 없다.
- **미검증 항목 및 잔여 위험:** Cocos Creator 3.8 런타임에서 `dalgyal`·`jangsanbeom` 중심 정지와 `16:10`·`16:9`·`21:9` 창 비율 전환·리사이즈·스크롤 동작은 자동 테스트로 검증할 수 없어 `user-verification` 단계 수동 체크리스트로 확인한다.
- **되돌리기(롤백) 방법:** 문제 발생 시 `42adc651`·`01978525`·`dbe2a45` 세 커밋을 순서대로 `git revert`하면 `F200`·`F199`·`F118` 변경이 깔끔하게 원복된다.
