# v0.1 개발 정본 8종 실체 싱크 — 계획

- **작성일:** 2026-12-10
- **브랜치:** feat/v01-canon-sync-dev
- **상태:** 완료 (2026-12-10, PR #126)
- **정본:** [`game-combat.md`](../spec/game-combat.md) · [`code-i18n.md`](../spec/code-i18n.md) · [`docs-references.md`](../spec/docs-references.md) · [`ops-environment.md`](../spec/ops-environment.md) · [`ops-build.md`](../spec/ops-build.md) · [`ops-gbrain.md`](../spec/ops-gbrain.md) · [`ops-licensing.md`](../spec/ops-licensing.md) · [`ops-blender-toon.md`](../spec/ops-blender-toon.md) — 현재 코드 · 씬 · 테스트 · 운영 도구 실체에 맞춰 개발 정본의 명세와 현황을 동기화한다
- **닫는 백로그:** 없음 — 세 백로그([`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md))를 모두 조회한 결과, 이번 슬라이스는 `v0.1-survivors-archive` 박제 전 문서 정비의 후속 슬라이스(PR 2b)이며 기존 열린 백로그(`F75` · `F116` · `F117` · `F79` · `F9` 등)를 닫지 않는다
- **독립 코드 리뷰어:** `gemini` (계획 승인으로 확정, `pnpm wf set-reviewer gemini` 기록)

---

## 1. 문제와 목표

`v0.1-survivors-archive` 태그와 `archive/v1-survivors` 브랜치로 현재 v0.1 상태를 박제하기에 앞서, PR 1([`2026-12-09-v01-design-archive-map-plan.md`](2026-12-09-v01-design-archive-map-plan.md))에서 비정본 산출물 지도와 아카이브 인덱스를 정리했고, PR 2a([`2026-12-10-v01-canon-sync-art-planning-plan.md`](2026-12-10-v01-canon-sync-art-planning-plan.md))에서 루트 `README.md`와 아트 · 기획 정본 7종의 실체를 맞췄다. 그러나 개발 정본(`docs/development/spec/`)에는 실제 코드 · 테스트 · 워크플로 · 실측 수치와 어긋나거나 문서끼리 충돌하는 내용이 남아 있다.

1. **전투 판정 규칙 공백과 소비처 오기([`game-combat.md`](../spec/game-combat.md)):** 장애물이 이동만 막고 발사체 · 적 근접 휘두르기 · XP 오브는 통과한다는 현행 규칙이 정본에 적혀 있지 않다. 또한 플레이어를 때리는 경로에서 적 근접 휘두르기(`melee_sweep`)가 빠져 있고, §3 말미에 근접 공격 판정 자체가 없다고 서술돼 있어 실제 코드와 어긋난다.
2. **다국어 라이프사이클과 키 가드 도메인 불일치([`code-i18n.md`](../spec/code-i18n.md)):** `I18n.ts`는 `start()`가 아니라 `onLoad()`에서 카탈로그를 비동기 로드하고, `LocalizedLabel.ts`는 `onLoad()` · `onDestroy()`나 `onReady` 큐 등록 없이 `onEnable()`에서 레지스트리 등록과 즉시 `refresh()`를 수행한다. §7의 키 정합 가드 도메인도 구 `SLICE_OPTIONS`(3종)가 아니라 현재 `CARD_LABEL_OPTIONS`(5종)이며, §8.3 씬별 집계에 `ResultController`의 헤더 · 마법 행과 `main.scene`의 `CardSelectPanel`이 빠져 있다.
3. **문서 참조 규칙과 ADR 폐지 방침 충돌([`docs-references.md`](../spec/docs-references.md)):** §9가 결정 반전 시 새 ADR을 작성하라고 규정해 `CLAUDE.md` 및 `docs/decisions/README.md`의 ADR 신규 작성 금지 방침과 정면으로 충돌한다. 또한 아트 정본 수를 셋(실제 둘), 남은 ADR 파일 수를 여덟(실제 일곱, 008 삭제)으로 적고 있다.
4. **개발 환경 가이드의 구 워크플로 · 플러그인 ID 충돌 및 디자인 도구 누락([`ops-environment.md`](../spec/ops-environment.md)):** 하단 기본 워크플로우 절이 폐기된 상시 스킬 파이프라인(`/office-hours → /autoplan → executing-plans/TDD → /ship`)을 그대로 유지해 `pnpm wf` 7단계 절차 및 [`ops-skill-routing.md`](../spec/ops-skill-routing.md)와 충돌한다. §3(`superpowers@superpowers-marketplace`)과 §5(`superpowers@claude-plugins-official`)의 플러그인 ID가 서로 다르고, 디자인 · 아트 파이프라인 도구(Blender · VRM Add-on · VRoid Studio · `rembg` · `fonttools`/`ots`) 안내가 빠져 있다.
5. **빌드 · 배포 정본의 인용 노후화 · 행 오지칭 · 완료 항목 잔존([`ops-build.md`](../spec/ops-build.md)):** §1과 §5가 [`roadmap.md`](../../planning/roadmap.md) §2의 옛 플랫폼 문구("모바일 비목표")를 그대로 인용하고 있고, §4 본문이 표의 셋째 줄(캔버스만 포커스 상실)을 "둘째 줄"로 잘못 가리킨다. 또한 이미 구현 완료된 `F65`를 열린 백로그처럼 서술하고, §3의 파일 개수 인용(72개)과 §7 임베드 방식 질문에 최신 현황(§6.4 92개 재측정, UI 1층 L1-2 결정)이 반영되지 않았다.
6. **gbrain 운영 정본의 삭제 파일 정리 자기모순([`ops-gbrain.md`](../spec/ops-gbrain.md)):** §5.7은 동기화가 사라진 파일의 페이지를 전혀 지우지 않는다고 적고, §6.2는 문서 전략은 자동 정리하고 코드 전략만 정리하지 않는다고 적어 같은 문서 안에서 서로 모순된다.
7. **라이선스 · Blender 툰 정본의 소규모 현황 · 환산 오차([`ops-licensing.md`](../spec/ops-licensing.md) · [`ops-blender-toon.md`](../spec/ops-blender-toon.md)):** `ops-licensing.md` §5는 적 생성 전 시제("적 생성을 시작할 때 첫 산출물에서 본다")를 유지 중이고, `ops-blender-toon.md` §5 · §5.1 · §7은 `BakeSpec.ts`의 2D 기준 환산(`441px/m`, 2.75px)만 적어 `camera.json`의 실측 `perPixelM`(약 `424.5px/m`, 폭 `0.0062m` ≈ 2.63px)과 어긋나 보인다.

### 성공 기준
- 개발 정본 8종의 모든 규칙 · 라이프사이클 · 수치 · 현황 서술이 2026-12-10 현재 코드 · 데이터 · 테스트 · 설정 실체와 일치한다.
- [`game-combat.md`](../spec/game-combat.md)에 장애물 통과 규칙(이동만 막고 발사체 · 적 근접 휘두르기 · XP 오브는 통과)과 `melee_sweep` 판정 실체가 명확히 기록된다.
- 기존 절 번호 · 앵커와 [`DocsReferences.test.ts`](../../../tests/logic/DocsReferences.test.ts)가 단언하는 5개 절 제목(`## 2. 참조 방향`, `## 4. 순환 참조를 만들지 않는다`, `## 5. 절 번호`, `## 9. 과거 결정 기록은 고치지 않는다`, `## 11. 기각·뒤집힌 안을 남기는 법`)이 그대로 유지된다.
- 모든 정본의 머리말 `- **이력:**`을 갱신하고 정본에서 결정 기록(`sessions/` · `decisions/`)으로 나가는 링크를 만들지 않으며, `pnpm wf canon-done` 8건 등록 후 `pnpm wf verify`와 `pnpm wf check-links`가 오류 없이 통과한다.

### 범위 밖 (비목표)
- `F117`(`docs-glossary.md` 순수 사전 재작성)은 다음 PR 3(`glossary-pure-rewrite`)으로 분리한다.
- `F75`(ADR 7종을 각 정본에 흡수하고 `docs/decisions/` 폴더 제거)와 `F116`(나머지 정본의 이력 서사 전면 정리 및 `CanonDoc.ts` 규칙화)은 별도 문서 슬라이스로 남긴다. 이번 슬라이스에서는 `docs-references.md`에서 현행 방침과 정면 충돌하는 조항과 파일 개수 오기만 정정한다.
- 게임 코드 · 데이터 · 씬 · 테스트 코드 · 제작 도구의 수정은 포함하지 않는다.
- 기존 과거 세션 문서와 QA 문서는 [`docs-references.md`](../spec/docs-references.md) §9에 따라 수정하지 않는다.

---

## 2. 대안 비교와 범위 선정

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| A. 핵심 6종만 수정 (`ops-licensing.md` · `ops-blender-toon.md` 제외) | 변경 파일이 6개로 줄어든다 | 같은 `docs/development/spec/` 폴더에 핸드오프에서 확인된 실체 오차 2건(C2PA 확인 시제, `camera.json` 환산)이 남아 개발 정본 층 마감이 한 번 더 미뤄진다 | 기각 |
| B. **개발 정본 8종을 PR 2b 단일 PR로 일괄 싱크** | `docs-glossary.md`(PR 3)를 제외한 개발 정본 층 전체의 실체 불일치를 한 번에 닫고, 핵심 8파일로 작은 PR 기준(5~8파일) 안에 들어간다 | 6종 대비 2개 파일의 소규모 정정이 추가된다 | **채택** |

---

## 3. 사전 실측 대조 결과 (2026-12-10 코드 · 테스트 · 설정 확인)

계획 수립 전에 관련 코드 · 테스트 · JSON · 정본 문서를 직접 확인해 다음 사실을 확정했다.

1. **전투 판정 · 장애물 통과 실체:**
   - `Projectile.ts:88-96` · `EnemyProjectile.ts:80-88`: 매 프레임 이동 → 명중 판정 → 아레나 경계 이탈 판정만 수행하며 `MapManager.obstacles` 검사가 없다.
   - `EnemyController.ts:682-686, 738-748`: `melee_sweep`은 `coneHitsTarget`으로 잠근 방향과 플레이어 중심점 벡터만으로 부채꼴 판정을 수행하며 장애물 · 시야선(LOS) 검사가 없다.
   - `XPItemController.ts:53-66`: `Vec3.distance`로 플레이어 중심과 흡수 반경만 비교하며 장애물 검사가 없다.
   - 따라서 `MapManager.obstacles`는 플레이어(`PlayerController` → `resolveMoveAtFootprint`)와 적(`EnemyController` → `steerAroundObstacles` · `resolveCircleMove`)의 **이동 충돌 해소와 우회에만** 작용한다.
2. **i18n 라이프사이클 · 가드 · 씬 집계 실체:**
   - `I18n.ts:24, 40-55, 96-109`: `@executionOrder(-1)`. `start()`가 없고 **`onLoad()`**에서 `I18n.instance = this`와 `this._loadAll()`을 즉시 실행한다. `onDestroy()`에서 `_onReadyCallbacks`와 `_registry`를 비우고 싱글톤을 해제한다. `_loadAll()` 완료 시 `_isReady = true` → `_refreshAll()` → `_onReadyCallbacks` 순회 순으로 실행한다.
   - `LocalizedLabel.ts:25-44`: `onLoad()` · `onDestroy()`가 없다. `onEnable()`에서 `getComponent(Label)`(없으면 경고 후 반환) → `I18n.instance?.register(this)` → `this.refresh()`를 즉시 호출하고, `onDisable()`에서 `unregister(this)`를 호출한다. `onReady` 콜백 큐에는 등록하지 않으며, 로드 완료 시 `I18n._refreshAll()`이 레지스트리를 순회해 갱신한다.
   - `I18nKeyGuard.test.ts:6, 218` · `EnhancementLogic.ts:85-89`: 영구 CI 게이트가 넘기는 `upgrade.<opt>` 도메인은 `SLICE_OPTIONS`(3종)가 아니라 **`CARD_LABEL_OPTIONS`**(`damage` · `cooldown` · `projectile_count` · `range` · `duration` 5종)다.
   - 씬별 집계: `LocalizedLabel`(압축 UUID 앞 5자 `ab34b`)은 `menu.scene` 2 · `result.scene` 2 · `main.scene` 4(일시정지 잔재). 코드 `t()` 소비처는 `result.scene`에 `ResultController`(승리/패배 웨이브 헤더, 생존 · 레벨 · 처치 수, 패시브 3종, `SpellRow` 마법명 · 강화 옵션), `main.scene`에 `HudController`(4) · `PauseController`(4) · `CardSelectPanel`(레벨업 카드 이름 · 설명 · 중첩 키)이 있다.
3. **문서 참조 · ADR 실체:**
   - `docs/design/spec/README.md`: 디자인 정본은 `art-direction.md` · `art-asset-spec.md` **2종**이다.
   - `docs/decisions/README.md`: ADR 층은 폐지 예정(`F75`), 남은 ADR은 001~007 **7종**(008 삭제, 009 · 010 정본 흡수), 새 ADR 작성 금지.
   - `tests/logic/DocsReferences.test.ts:194-202`: `docs-references.md`의 5개 절 제목 존재를 단언한다(절 번호 · 제목 유지 필수).
4. **빌드 · 포커스 · 플랫폼 실체:**
   - `docs/planning/roadmap.md:68`: 현행 플랫폼 문구는 `v1 = itch.io 웹, v2 = Steam PC. 모바일은 v1 비목표이되 이후 구현을 고려한다 — 지금 내리는 UI 결정(최소 클릭 크기 · 화면 비율 범위 · 포커스 이동)이 나중의 터치를 막지 않게 적는다(사양서 §10).`
   - `PlayerController.ts:62-66` · `backlog-implement-archive.md:44`: `F65`는 `feat/input-focus-reset`(2026-08-01)으로 완료돼 `window` blur · `game.canvas` blur · `Game.EVENT_HIDE` 세 경로가 모두 구현되어 있다.
   - `ops-build.md:92-98`: 표에서 캔버스만 포커스를 잃는 행은 **셋째 줄**(`iframe 안에서 캔버스 여백 클릭`)이다.
5. **gbrain 삭제 파일 정리 실체:**
   - `2026-08-14-gbrain-canon-plan.md` §3-4(138행) 실측: 문서 전략은 사라진 파일의 페이지를 자동 정리하지만 **코드 전략(`--strategy code --full`)은 정리하지 않아** 삭제한 코드·HTML 파일 페이지가 남는다. 반면 `ops-gbrain.md` §5.7은 문서·코드 구분 없이 "전혀 지우지 않는다"고 적어 §6.2와 모순된다.
6. **Blender 외곽선 환산 실체:**
   - `FrameSet.ts:39-44` · `BakeSpec.ts:192-202`: `PX_PER_M = (489 - 2) / 1.104 ≈ 441.12px/m`, `OUTLINE_WIDTH_PX = 2.75`, `OUTLINE_WIDTH_M = 2.75 / 441.12 ≈ 0.006234m`(약 `0.0062m`).
   - `tools/blender/camera.json:5`: 실제 굽기 카메라의 `perPixelM = 0.0023558492045756404` → `1 / perPixelM ≈ 424.48px/m`(약 `424.5px/m`). 따라서 실제 493px 캔버스에서 폭 `0.00623m`(약 `0.0062m`)는 약 `2.65px`(`0.0062m` 기준 약 `2.63px`)에 해당한다.

---

## 4. 구현 계획 (핵심 변경 8파일)

> **문서 규칙 준수:** 모든 수정에 [`docs-writing-style.md`](../spec/docs-writing-style.md)(자연스러운 한국어 서술형, 영어 용어 조사 결합 · 비유 · 굳은 말투 지양, 정본 인용은 블록인용 + 출처 줄)와 [`docs-references.md`](../spec/docs-references.md)(정본 → 결정 기록 링크 금지, 절 번호 보존, 정본 머리말 이력 줄 갱신)를 적용한다.

### 4-1. 전투 판정 · 다국어 정본 2종 ([`game-combat.md`](../spec/game-combat.md) · [`code-i18n.md`](../spec/code-i18n.md))

> **쉬운 풀이:** 장애물이 캐릭터 이동만 막고 공격이나 경험치 흡수는 통과시킨다는 규칙을 전투 정본에 못 박고, 다국어 정본의 초기화 순서·키 가드 범위·씬별 사용 현황을 실제 코드와 100% 일치시킨다.

- **[`game-combat.md`](../spec/game-combat.md):**
  - §1(21행): 플레이어를 때리는 경로가 세 자리(적 접촉 피해 · 적 발사체 · 적 근접 휘두르기 `melee_sweep`)임을 반영하고, 이 중 접촉 피해와 적 발사체가 플레이어 사각형(AABB)과 판정하며 `melee_sweep`은 현재 플레이어 중심점 기준 부채꼴 판정을 쓴다는 사실(백로그 `F66`)을 정확히 적는다.
  - §2(25~32행): 기존 이동 충돌 설명 뒤에 **장애물 통과 규칙** 문단을 추가한다 — 아레나 장애물(`MapManager.obstacles`)은 플레이어와 적의 이동 충돌 해소 · 우회에만 적용되며, 플레이어 발사체(`Projectile`) · 적 발사체(`EnemyProjectile`) · 적 근접 휘두르기(`melee_sweep`) · XP 오브 흡수(`XPItemController`)는 장애물이나 시야선(LOS)에 막히지 않고 통과한다.
  - §3(55행): "지금은 근접 공격 판정 자체가 없고 발사체가 각자 반지름으로 판정한다"를 "지금은 플레이어 근접 무기가 없고, 플레이어 마법은 발사체 · 폭발 · 노바 · 궤도 반경 데이터로, 적 근접 공격(`melee_sweep`)은 `enemies.json`의 부채꼴 각 · 사거리 데이터로 판정한다"로 정정한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.
- **[`code-i18n.md`](../spec/code-i18n.md):**
  - §1(19~23행): `I18n.ts` 표를 실제 구현대로 정정한다 — `@executionOrder(-1)`, `onLoad()`에서 `I18n.instance` 할당과 `_loadAll()` 비동기 로드 동시 시작(`start()` 없음), 로드 완료 시 `_isReady = true` → `_refreshAll()` → `_onReadyCallbacks` 실행, `onDestroy()`에서 콜백 · 레지스트리 비우기 및 싱글톤 해제.
  - §2.1(31~42행): `LocalizedLabel.ts` 실제 라이프사이클(`onEnable()`에서 `getComponent(Label)` · `register(this)` · 즉시 `refresh()`, `onDisable()`에서 `unregister(this)`, `onLoad()` · `onDestroy()` 및 `onReady` 큐 등록 없음)으로 정정한다.
  - §5(69행) · §6(75~101행): 레이스 컨디션 방어 설명과 Mermaid 시퀀스 다이어그램을 실제 흐름(`LocalizedLabel`은 레지스트리 등록 + `I18n._refreshAll()` 일괄 갱신, `ResultController` 같은 코드 컨트롤러는 `I18n.onReady(cb)` 큐 사용)에 맞춰 갱신한다.
  - §7.2(127행) · §7.3(136행): `upgrade.<opt>` 도메인이 `SLICE_OPTIONS`(3종)가 아니라 `CARD_LABEL_OPTIONS`(`damage` · `cooldown` · `projectile_count` · `range` · `duration` 5종)임을 반영하고, 구 `range/duration` 미배선 예외 설명을 제거한다.
  - §8.3(175~181행): 씬별 집계 표에 `ResultController`의 승리/패배 웨이브 헤더 · `SpellRow`(마법 이름 · 강화 옵션)와 `main.scene`의 `CardSelectPanel`(레벨업 카드 이름 · 설명)을 보강한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.

### 4-2. 문서 참조 · 환경 설정 정본 2종 ([`docs-references.md`](../spec/docs-references.md) · [`ops-environment.md`](../spec/ops-environment.md))

> **쉬운 풀이:** ADR을 새로 쓰지 않는 현재 문서 방침과 `pnpm wf` 기반 워크플로가 개발 정본과 서로 싸우지 않도록 낡은 조항을 바로잡고, 디자인 파이프라인 도구 설치 경로를 환경 문서에 이어 준다.

- **[`docs-references.md`](../spec/docs-references.md):**
  - §1 표(21행): 결정 기록 위치 열의 `docs/decisions/` 옆에 `(폐지 예정 — F75)`를 병기해 현행 상태를 명확히 한다.
  - §4(75행): "아트 정본 셋(방향·규격·생성 실행)"을 현재 파일 수에 맞게 "아트 정본 둘(방향·규격)"로 정정한다.
  - §7(122행): 남은 ADR 개수와 범위를 실제 디스크와 일치시킨다 — `005~007`(셋)과 `001~004`(넷), 총 일곱 파일(ADR 층 자체는 폐지 예정이며 새 ADR을 쓰지 않는다).
  - §9(132행): "결정이 뒤집히면 ADR도 기존 문서를 고치지 않고 새 ADR을 쓴 뒤 거기에 무엇을 반전시켰는지 적는다"를 현행 규칙("새 ADR을 쓰지 않는다. 결정이 뒤집히면 정본의 해당 절을 고치고 정본 이력 줄에 무엇을 반전시켰는지와 세션 문서의 날짜를 적으며, 상세한 이유와 맥락은 그 슬라이스의 세션 문서에 남긴다")으로 정정한다.
  - §2 · §4 · §5 · §9 · §11 절 제목과 모든 절 번호는 그대로 유지한다(`DocsReferences.test.ts` 보호).
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.
- **[`ops-environment.md`](../spec/ops-environment.md):**
  - 설치 순서 요약(15~24행): 선택 항목으로 `7. (선택) 디자인 · 아트 파이프라인 도구`를 추가한다.
  - §3(76~95행) · §5(176~178행): `superpowers` 플러그인 ID 불일치를 해소한다 — 공식 마켓플레이스 설치(`claude plugin install superpowers@claude-plugins-official`)를 기준으로 맞추고, `obra/superpowers-marketplace`를 직접 추가한 경우에는 `enabledPlugins` 키도 설치한 마켓플레이스 ID(`superpowers@superpowers-marketplace`)와 일치해야 함을 명시한다. §3 스킬 확인 표에도 상시 의무가 아니라 조건부 보조용([`ops-skill-routing.md`](../spec/ops-skill-routing.md))임을 한 줄 덧붙인다.
  - `## 7. 디자인 · 아트 파이프라인 도구 (선택)` 절 신설: Blender 4.2~5.2 + VRM Add-on(`tools/blender/README.md`), VRoid Studio([`ops-licensing.md`](../spec/ops-licensing.md) §2.2), Python `rembg[cpu,cli]` + `isnet-anime`([`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §6.5 · [`ops-licensing.md`](../spec/ops-licensing.md) §2), Python `fonttools` + `opentype-sanitizer`(`tools/README.md` · `tools/ui/make_font_subset.py`) 포인터 표를 추가한다.
  - 하단 `## gstack 주요 커맨드`(210~244행)와 `## 기본 워크플로우`(247~274행): gstack 커맨드가 상시 의무가 아닌 조건부 보조임을 밝히고, 폐기된 구 워크플로 블록을 걷어낸 뒤 현행 **`pnpm wf` 7단계 상태 머신**([`../workflow/README.md`](../workflow/README.md))과 **조건부 스킬 호출**([`ops-skill-routing.md`](../spec/ops-skill-routing.md)) 포인터로 교체한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.

### 4-3. 빌드 · gbrain 운영 정본 2종 ([`ops-build.md`](../spec/ops-build.md) · [`ops-gbrain.md`](../spec/ops-gbrain.md))

> **쉬운 풀이:** 빌드 문서의 잘못된 표 행 번호와 낡은 플랫폼 인용·완료된 백로그 표기를 최신 상태로 고치고, gbrain 문서 안에서 서로 반대말을 하던 삭제 파일 정리 규칙을 하나로 통일한다.

- **[`ops-build.md`](../spec/ops-build.md):**
  - §1(16행) · §5(118~119행): [`roadmap.md`](../../planning/roadmap.md) §2의 실제 현행 문구("v1 = itch.io 웹, v2 = Steam PC. 모바일은 v1 비목표이되 이후 구현을 고려한다 — 지금 내리는 UI 결정(최소 클릭 크기 · 화면 비율 범위 · 포커스 이동)이 나중의 터치를 막지 않게 적는다(사양서 §10).")와 블록인용을 일치시킨다.
  - §2.1(41행) · §4(79행, 100~102행):
    - 표 본문의 행 오지칭 두 곳("위 표의 둘째 줄")을 실제 위치인 **"위 표의 셋째 줄"**로 정정한다.
    - "7단계 인게임 테스트"를 "인게임 검증(`user-verification`)"으로 정정하고, `F65`가 이미 완료되어 `PlayerController.onLoad`가 `window` · `game.canvas`의 `blur`와 `Game.EVENT_HIDE`를 구독해 눌린 키 상태를 비우고 있음을 현행 시제로 반영한다.
  - §3(68행): "현재 72개"를 "첫 빌드 실측 72개, 플레이어 층별 아틀라스 반영 뒤 재측정 92개(§6.2 · §6.4)"로 최신화한다.
  - §7 열린 질문(240행): 임베드 방식 항목에 UI 1층 L1-2 결정([`design-roadmap.md`](../../planning/design-roadmap.md) §3.2 — 페이지 내 1280×720 고정 + 전체화면 버튼) 현황과, 실제 itch 임베드 확인 후 이 항목을 닫는다는 조건을 반영한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.
- **[`ops-gbrain.md`](../spec/ops-gbrain.md):**
  - §5.7(245~258행) · §6.2(359~363행): 두 절의 자기모순을 해소한다.
    - §5.7에서 "동기화는 사라진 파일의 페이지를 전혀 지우지 않는다"는 일반화 문구를 실제 관측에 맞춰 정정한다 — **코드 전략(`--strategy code --full`)은 삭제된 파일의 페이지를 자동으로 정리하지 않아** 옛 슬러그가 색인에 남고, 문서 전략에서조차 과거 버전이나 다른 소스(`default` 등)에 남은 삭제 초안이 검색 상위에 나올 수 있다. 삭제한 코드·HTML 파일이나 잔존 페이지가 검색에 남으면 `bun src/cli.ts delete <슬러그>`로 직접 지운다.
    - §6.2(359행)의 표현과 예시 슬러그도 §5.7과 완전히 일치시킨다(일괄 스크립트 `node .claude/lib/gbrain-sync.mjs`를 돌린 뒤에도 파일 삭제가 있었다면 코드 전략 잔존 페이지를 확인·삭제해야 한다는 안내 연결).
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.

### 4-4. 라이선스 · Blender 툰 정본 2종 ([`ops-licensing.md`](../spec/ops-licensing.md) · [`ops-blender-toon.md`](../spec/ops-blender-toon.md))

> **쉬운 풀이:** 적 그림을 이미 뽑아 본 상태에 맞게 C2PA 서명 확인 안내 시제를 고치고, Blender 외곽선 굵기가 코드 계산값과 실제 카메라 환산값에서 어떻게 대응되는지 숫자를 투명하게 적는다.

- **[`ops-licensing.md`](../spec/ops-licensing.md):**
  - §5(149행): "ChatGPT 웹의 출력에 어떤 서명이 붙는지는 아직 확인하지 않았다 — 적 생성을 시작할 때 첫 산출물에서 본다"를 "적 변별 게이트 산출물은 확보했으나 ChatGPT 웹 출력의 C2PA 서명 청크 유무는 아직 바이트 단위로 실측하지 않았으며, 본편 출하 원본을 보관하기 전에 확인한다"로 현재 시제에 맞게 정정한다. (기존 결번 §2.1 · §3은 그대로 보존한다.)
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.
- **[`ops-blender-toon.md`](../spec/ops-blender-toon.md):**
  - §5(119행) · §5.1(125행) · §7(143행): `BakeSpec.ts`가 2D 기준 픽셀/미터(`487px / 1.104m ≈ 441.1px/m`)에서 2.75px를 겨냥해 산출한 외곽선 폭 `0.00623m`(약 `0.0062m`)와, 실제 3D 굽기 `camera.json`의 `perPixelM`(약 `424.5px/m`) 기준 실측 픽셀 굵기(폭 `0.0062m` ≈ 약 `2.63px`, `OUTLINE_WIDTH_M` 기준 약 `2.65px`, Line Art 반지름 `0.0031m` ≈ 약 `2.63px`)의 관계를 명확히 병기해 코드와 카메라 실측 간 오해를 없앤다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.

---

## 5. 검증 계획

- **문서 전용 경로:** `game/**` 및 신규 테스트 코드 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-test`와 `pnpm wf skip-qa`를 적용한다.
- **정본 등록 (`verification`):** 수정한 개발 정본 8종을 모두 `pnpm wf canon-done <경로>`로 상태 파일에 등록한다.
- **자동 검증 (`verification`):**
  - `pnpm wf verify` (전체 vitest — `DocLinks.test.ts` · `DocsReferences.test.ts` · `DocsHygiene.test.ts` · `ClaudeMdSplit.test.ts` 포함 — + `biome` + `tsc`)
  - `pnpm wf check-links` (모든 수정 문서의 상대 링크 · 앵커 · 역참조 금지 준수 확인)
- **독립 리뷰 (`pass review`):** 선택된 리뷰어로 `BASE..HEAD` 전체 diff의 코드 · 데이터 · 테스트 실체 대조, 정본 참조 규칙, 문체 규칙, 절 번호 · 앵커 보존 여부를 검토한다.
- **권장 리뷰어:** 코드 · 보안 경계 변경이 없는 문서 전용 PR이므로 **`gemini`** 독립 서브에이전트를 권장한다(원할 경우 `gpt` 선택 가능).
