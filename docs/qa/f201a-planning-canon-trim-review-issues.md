# F201a 독립 문서 리뷰 이슈

- **리뷰 커밋:** `0a2c3df829759af6acc395764ded5db9d77b8791..15211fc3200d989eebe4ad683077a53b32c8d58e`
- **리뷰어:** Gemini (독립 읽기 전용 `research` 서브에이전트, `Model: "inherit"`)
- **계획 문서:** [`2026-12-31-f201a-planning-canon-trim-plan.md`](../development/sessions/2026-12-31-f201a-planning-canon-trim-plan.md)
- **판정:** **병합 가능 (Ready to merge: Yes)**

---

## 1. 검토 범위

- **대상 파일 (6개):**
  - [`mvp-rewards-save.md`](../planning/mvp-rewards-save.md)
  - [`mvp-combat-economy.md`](../planning/mvp-combat-economy.md)
  - [`enemy-system.md`](../planning/enemy-system.md)
  - [`2026-12-31-f201a-planning-canon-trim-plan.md`](../development/sessions/2026-12-31-f201a-planning-canon-trim-plan.md)
  - [`backlog-docs.md`](../development/backlog-docs.md)
  - [`next-up.md`](../development/next-up.md)
- **교차 대조한 코드·데이터:** `GameTypes.ts`, `SaveLogic.ts`, `GrowthStatLogic.ts`, `StorageAdapter.ts`, `EconomyLogic.ts`, `SupportSpellLogic.ts`, `PlayerDamageLogic.ts`, `StatusEffectLogic.ts`, `FireGeometry.ts`, `EnemyAttackLogic.ts`, `MovementLogic.ts`, `SpawnDirectorLogic.ts`, `SpellPatternLogic.ts`, `CameraController.ts`, `Projectile.ts`, `EnemyController.ts`, `GameManager.ts`, `enemies.json`
- **제외 항목:** `pnpm-lock.yaml`, 생성된 바이너리·이미지·모델 에셋(변경 없음). `F201b` 대상 3종, `game/**`, `tests/**` 변경 없음 확인.
- **`.meta` 확인:** 변경 0건.
- **자동 확인 증거:** `check-links` 통과(문서 507개 검사, 깨진 링크 없음), `start-verification` 통합 검사 통과(biome 820ms · typecheck full 4,802ms · vitest 80파일 2,304/2,304 통과).

## 2. 강점

1. **계획서 성공 기준 1~4 충족:** `mvp-rewards-save.md`의 TypeScript 타입 전문 2블록(`SaveDataV1`·`IItemEffect`), `enemy-system.md`의 JSON 원문 3블록 및 의사코드 1블록, 삭제된 모듈(`ObstacleLogic`) 참조, 어긋난 함수명(`computeEquipRelicBonuses`·`SaveManager.commitRound`), private 메서드명(`_checkContactDamage`·`_tickEnemyAttack`), 구 경로 평문(`logic/FireGeometry.ts`·`logic/EnemyAttackLogic.ts`)이 모두 제거되었고 정본 3종에 코드 펜스(` ``` `)가 0개 남았다.
2. **실제 코드·데이터 정합성 향상:** `mvp-combat-economy.md` §4.2 방어력 설명이 실제 `PlayerDamageLogic.ts`의 비유한 가드까지 반영하며, `enemy-system.md`의 `contact`·`lunge` 무공격 폴백 설명은 `EnemyController.ts`와, `mvp-combat-economy.md` §3.5의 `StatusEffectLogic.ts` `F186c 추가 예정` 표기는 현재 export 목록과 일치한다.
3. **기준선·불변식·기각된 대안 무손실:** 5종 드랍 풀, 20칸 통합 인벤토리, `SaveDataV1` 요약, 원자성 10대 불변식과 신뢰 경계 한도, 16종 마법·잔가지·SP 공식(`609,771 SP`), 1구역 트랙·이무기 보스전 사양, 12종 적 로스터, 기각된 대안이 모두 보존되었다.
4. **참조·핸드오프·스타일 준수:** 외부 문서 인바운드 앵커와 절 번호가 모두 유지되었고 정본에서 세션으로 가는 역참조나 `## 변경 이력`, 보안 위반 패턴이 없다.

## 3. 이슈

- **Critical:** 이슈 없음.
- **Important:** 이슈 없음.
- **Minor (이번 PR 보류):**
  1. `docs/planning/enemy-system.md:267` — §11 기본 필드 요약의 `드랍 경험치/SP` 표기가 현행 `enemies.json`(`xpDrop`만 존재)과 `F186c` 예정(`spDrop` 전환)을 구분하지 않는다. **보류 사유:** 오작동 위험이 없는 표현 다듬기 제안이며, `F186c` 본문 교체 시점에 `spDrop`으로 일괄 확정될 예정이라 이번 PR에서는 손대지 않는다.
  2. `docs/planning/mvp-combat-economy.md:88` — §3.1 헤딩에 내부 식별자 `(\`isEchoCast\`)`가 남아 있다. **보류 사유:** 본문은 이미 자연어 계약으로 정리되었고 기능적 영향이 없으므로 보류한다(향후 편집 시 함께 정리).
  3. `docs/planning/enemy-system.md:307` — `enemy-roster-art.md`가 상대 링크 대신 평문 코드 스팬으로 남아 있다. **보류 사유:** 이번 슬라이스에서 수정하지 않은 기존 줄(`§13` 하단 참고 문구)이므로 보류하고 향후 해당 절 편집 시 링크로 통일한다.

## 4. 정책 · 설계 의견 (기록 전용)

- `docs/planning/mvp-rewards-save.md:160`(`F186d` 행)의 `resolvePendingDrops`와 `docs/planning/mvp-combat-economy.md:80, 201`의 `ZoneLogic`은 아직 구현되지 않은 목표 계약 명세로 유지하는 것이 타당하다. 각 구현 슬라이스 완료 뒤 실제 파일 경로가 확정되면 상대 링크 포인터로 전환하면 된다.

## 5. 미검증 항목 · 잔여 위험 · 롤백 방법

- **미검증 항목:** 없음(문서 전용 슬라이스로 `game/**` 및 런타임 동작 변경이 없으며, 링크·정본 규약·문서 회귀 테스트로 검증했다).
- **잔여 위험:** `F201b` 대상 2순위 정본 3종(`roadmap.md`·`ops-build.md`·`art-asset-spec.md`)의 내부 구현 디테일 정리는 후속 슬라이스에 남아 있다.
- **롤백 방법:** 머지 커밋을 `git revert` 하면 정본 3종·계획서·백로그 동기화 변경이 원복된다.

## 6. 종합 판정

- **병합 가능 여부 (Ready to merge):** **Yes** — 승인 계획의 성공 기준 4개와 정본별 축소 계획이 누락 없이 반영되었고, 기획 수치·불변식·기각된 대안·인바운드 앵커가 보존된 채 깨진 링크 0건과 코드·데이터 포인터 정합성이 확인되었다.
