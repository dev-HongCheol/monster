# v0.1 아트 · 기획 정본 및 루트 README 실체 싱크 — 코드 리뷰 이슈

- **브랜치:** feat/v01-canon-sync-art-planning
- **리뷰어:** `gemini` (읽기 전용 독립 서브에이전트)
- **검토 기준(BASE):** `1804e89d95995222d27b97c312e09d049e5dd4dd`
- **최신 리뷰 커밋(HEAD):** `745483531af57a03291597c3d70a63ee1187bbc2` (2차 재리뷰)

---

## 1차 리뷰 (커밋 `4e55417`, 2026-12-10)

### 1. 검토 범위
- `1804e89d95995222d27b97c312e09d049e5dd4dd..4e55417ca578e584a67b5462387c62ff79b4fe6c` 변경 파일 9개(신설 1, 수정 8).
- `.meta` 변경 0건, 바이너리 · `pnpm-lock.yaml` 변경 없음.
- `enemies.json` · `spells.json` · `maps/seoul.json` · `GameTypes.ts` · `EnemyController.ts` · `EnemyProjectile.ts` · `EnemyAttackLogic.ts` · `PlayerController.ts` · `SpellCaster.ts` · `Projectile.ts` · `EnhancementLogic.ts` · `DeckLogic.ts` · `DeckManager.ts` · `CardSelectPanel.ts` · `PlayerDamageLogic.ts` · `FireGeometry.ts` · `GameManager.ts` · `EnemySpawner.ts` · `main.scene` · 이펙트 프리팹 3종 · `tools/art/enemy-art.json` · 디렉터리 구조 전수 대조 완료.

### 2. 이슈 및 조치 결과

#### Critical
1. **[`art-direction.md`](../design/spec/art-direction.md) §4.1 (148행) — 교체 5종 명칭 오기재** — **수정됨**
   - **문제:** 교체 5종 목록에 `장산범→창귀, 어둑시니→지귀`로 적었으나, 소유 정본인 [`enemy-roster-art.md`](../planning/enemy-roster-art.md) §4-4 · §4-5의 확정 명칭은 `장산범→무두귀`, `어둑시니→적색일괴`다.
   - **조치:** `장산범→무두귀, 어둑시니→적색일괴, 이무기→강철, 야차→출목축비, 그슨대→재차의`로 정정하고 [`enemy-roster-art.md`](../planning/enemy-roster-art.md) §4 소유권을 가리키도록 수정했다.

#### Important
1. **[`enemy-system.md`](../planning/enemy-system.md) §5 · §13 (121 · 377행) — 존재하지 않는 모듈명 `logic/MeleeLogic.ts` 기재** — **수정됨**
   - **문제:** 근접 휘두르기 순수 로직을 `logic/MeleeLogic.ts`로 적었으나 실제 구현 모듈은 `logic/EnemyAttackLogic.ts`(`coneHitsTarget` · 공격 상태 전이)다.
   - **조치:** 두 곳을 모두 `logic/EnemyAttackLogic.ts` 기준으로 정정했다.
2. **[`enemy-system.md`](../planning/enemy-system.md) §5 · §12 · §13 · §14 (138 · 360 · 376 · 386행) — 적 발사체 컴포넌트명과 프리팹명 혼동** — **수정됨**
   - **문제:** 적 발사체 스크립트 컴포넌트를 프리팹 이름인 `EnemyBullet`으로 기재했다(실제 컴포넌트는 `EnemyProjectile`, 프리팹이 `EnemyBullet.prefab`).
   - **조치:** 네 곳 모두 컴포넌트 기준 `EnemyProjectile`(필요 시 `EnemyBullet.prefab` 병기)로 정정했다.

#### Minor
1. **[`magic-system-mage.md`](../planning/magic-system-mage.md) §0 · §10.1 (31 · 343행) — 방향성 마법 조준 범위 서술 정밀화** — **수정됨**
   - `SpellCaster._findNearestEnemy`가 거리 상한 없이 활성 적 전체에서 최근접 적을 찾으므로, "사거리 내 적이 있을 때만 발사"를 "활성 적이 있을 때만 사거리 제한 없이 최근접 적을 조준해 발사"로 정정했다.
2. **[`magic-system-mage.md`](../planning/magic-system-mage.md) §0 · §6 (29 · 152행) — `drawCards` 소속 정정** — **수정됨**
   - `drawCards(3, ...)` 시그니처 소속을 `DeckManager.drawCards(3, ...)`와 `DeckLogic.drawCards`로 구분해 정정했다.
3. **[`README.md`](../../README.md) §6 (183 · 200행) — `prefabs/` · `tools/` 주석 디스크 실체 일치** — **수정됨**
   - `prefabs/` 주석에서 존재하지 않는 `플레이어`를 빼고 `경험치 젬`을 더했으며, `tools/` 주석에 `로컬 서버(web/)`를 추가했다.
4. **[`enemy-system.md`](../planning/enemy-system.md) §3 · §9 (77 · 220행) — 영어 조사 결합 해소 및 §9 · §11 정합화** — **수정됨**
   - `cross-cutting이지만`을 `이동과 공격에 걸쳐 있지만(cross-cutting)`으로 풀고, §9의 `스키마 자리(§11)만 유지한다`를 §11에 맞춰 `v2+ 예약 개념으로 둔다(§11)`로 정리했다.
5. **[`README.md`](../../README.md) §3 (56행) — 항목 종결 문체 통일** — **수정됨**
   - `처리합니다(가상 조이스틱은 미구현).`를 같은 절의 다른 항목과 동일하게 `처리(가상 조이스틱은 미구현)`로 통일했다.

### 3. 정책 · 설계 의견 (기록 전용)
- [`enemy-system.md`](../planning/enemy-system.md) §8.4(맵 · 장애물 도입 시 스폰 — 미래 고려)는 현재 "구현 안 함"으로 남아 있으나, `EnemySpawner.ts`에는 이미 `engaged`/`maxInbound` 분리와 아레나 경계 클램프 스폰이 들어가 있다. 이번 계획서 범위 밖이므로 기록만 남기고 후속 개발 정본 싱크(PR 2b) 또는 별도 문서 정비에서 현행 스폰 정책과 맞출지 검토한다.

### 4. 1차 판정
- **With fixes** → Critical 1건 · Important 2건 · Minor 5건을 모두 수정하고 재리뷰를 진행한다.

---

## 재리뷰 (커밋 `7454835`, 2026-12-10)

### 1. 검토 범위
- 전체 범위 `1804e89d95995222d27b97c312e09d049e5dd4dd..745483531af57a03291597c3d70a63ee1187bbc2` (10파일: 신설 2, 수정 8) 및 1차 이후 수정분 `4e55417c..74548353` (5파일).
- `.meta` 변경 0건, 바이너리 · `pnpm-lock.yaml` 변경 없음.

### 2. 확인 결과
- **Critical / Important / Minor:** 이슈 없음.
- 1차 리뷰의 Critical 1건([`art-direction.md`](../design/spec/art-direction.md) §4.1 교체 5종 명칭), Important 2건([`enemy-system.md`](../planning/enemy-system.md) `EnemyAttackLogic` · `EnemyProjectile`), Minor 5건 모두 실제 코드·데이터·소유 정본과 일치하게 수정되었으며, 신규 유입 결함 없음.

### 3. 최신 변경본 실행 · 검사 증거 및 잔여 위험 · 롤백
- **자동 검증:** `pnpm wf check-links` 통과(`DocLinks.test.ts` 전체 통과), `pnpm wf pass review` 통합 검사(`biome` · `typecheck` · `vitest` 전체 스위트)로 최종 검증한다.
- **미검증 항목 · 잔여 위험:** 문서 전용 PR이라 게임 런타임·에셋 동작 영향은 없다. [`enemy-system.md`](../planning/enemy-system.md) §8.4("구현 안 함" 표기와 현행 스폰 정책 간 간극)와 개발 정본 6종 싱크(PR 2b)는 후속 문서 슬라이스에서 다룬다.
- **되돌리기(롤백):** 문서 변경만 포함하므로 머지 후 문제가 확인되면 스쿼시 커밋 1건을 `git revert`로 즉시 되돌릴 수 있다.

### 4. 최종 판정
- **병합 가능 여부 (Ready to merge):** **Yes**
