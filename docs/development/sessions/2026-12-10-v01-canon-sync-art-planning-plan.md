# v0.1 아트 · 기획 정본 및 루트 README 실체 싱크 — 계획

- **작성일:** 2026-12-10
- **브랜치:** feat/v01-canon-sync-art-planning
- **상태:** 구현 완료 · 검증 중
- **정본:** [`art-direction.md`](../../design/spec/art-direction.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) · [`design-roadmap.md`](../../planning/design-roadmap.md) · [`enemy-roster-art.md`](../../planning/enemy-roster-art.md) · [`enemy-system.md`](../../planning/enemy-system.md) · [`roadmap.md`](../../planning/roadmap.md) · [`magic-system-mage.md`](../../planning/magic-system-mage.md) — 현재 코드 · 데이터 · 씬 · 에셋 실체에 맞춰 v0.1 아카이브 시점의 명세와 현황을 동기화한다
- **닫는 백로그:** 없음 — 세 백로그([`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md))를 모두 조회한 결과, 이번 슬라이스는 `v0.1-survivors-archive` 박제 전 PR 1([`2026-12-09-v01-design-archive-map-plan.md`](2026-12-09-v01-design-archive-map-plan.md))의 후속 문서 정합 작업(PR 2a)이며 기존 열린 백로그 항목(`F116` · `F117` · `F146` · `F148` 등)을 닫지 않는다
- **독립 코드 리뷰어:** 권장 `gemini` (사용자 확정 후 `pnpm wf set-reviewer` 기록)

---

## 1. 문제와 목표

`v0.1-survivors-archive` 태그와 `archive/v1-survivors` 브랜치로 현재 v0.1 상태를 박제하기 전에, PR 1(`v01-design-archive-map`)에서 비정본 산출물 지도와 디자인 아카이브 마스터 인덱스, 백로그 사실 오류 정정을 마쳤다. 그러나 저장소 진입 문서인 루트 [`README.md`](../../../README.md)와 아트 정본 2종, 기획 정본 5종에는 현재 코드 · 데이터 · 씬 · 에셋 실체와 어긋나는 서술이 남아 있다.

1. **루트 [`README.md`](../../../README.md)의 기능 · 파일명 · 구조 불일치:** 존재하지 않는 씬 파일명(`GameScene.scene` · `MainScene.scene`), 미구현 기능의 기구현 서술(가상 조이스틱, 한강 지속 피해, 아이스 미사일 관통, 라이트닝 볼트 즉발 낙하, 군집 · 포위 링 스폰, 잡몹 프레임 애니메이션), 낡은 사람 게이트 수(3대)와 테스트 규모(790+), 누락된 디렉터리(`tools/` · `cloud-storage/` · `resources/fonts/`)가 남아 있다.
2. **아트 정본 2종의 내부 모순과 누락:** [`art-direction.md`](../../design/spec/art-direction.md)에 기각된 잡몹 프레임 · `Animation` 재생 문구와 "UI 값은 아직 하나도 없다"는 낡은 현황, 구 · 신 적 명칭 혼용(`이무기` 대 `강철`)이 남아 있다. [`art-asset-spec.md`](../../design/spec/art-asset-spec.md)는 `resources/`에 `fonts/`가 이미 커밋된 사실과 본편 씬 미연결 상태, `art-source/` 미생성 상태, 본편 이펙트 프리팹 3종의 임시 `Sprite` 유지 상태를 명확히 반영하지 못했다.
3. **기획 정본 5종의 실구현 괴리:**
   - [`enemy-system.md`](../../planning/enemy-system.md)는 **불가사리 돌진 버스트 피해(`attack.type: "lunge"`, `attack.damage`)가 구현 예정/예시로 적혀 있으나 실제 데이터와 코드에는 미구현**이며, 구 예정 시제(`슬라이스 S1~S3`, 7~9주차 픽셀 아트), 미사용 역할(`ranged`), 이미 구현된 장애물 우회 이동과 공용 `FireGeometry` 및 0.5초 피격 틱 규칙이 반영되지 않았다.
   - [`roadmap.md`](../../planning/roadmap.md)는 강화 배선을 3종으로(실제는 5종 배선), 불가사리 돌진 공격을 완료로, 적 프레임 애니메이션 · 이펙트 미실측 · 도상 시트 미완료 등 낡은 체크리스트를 그대로 두고 있다.
   - [`magic-system-mage.md`](../../planning/magic-system-mage.md)는 16종 전체 원안(빈손 시작 · 카드 4장 · 호밍 라이트닝 · 적 없을 때 facing 발사)과 v1 실제 구현(파이어볼 보유 시작 · 카드 3장 · 마법 5종 · Nova/Orbit 구현 완료 · `spawnId` 구현 완료)의 경계가 드러나지 않는다.
   - [`design-roadmap.md`](../../planning/design-roadmap.md)에는 폐기된 "한국 민속 공포" 축 표현, "한 · 중 · 일 귀신" 범위 오기재, 워크플로 7단계 이전의 "문서 경로" 서술이 남아 있다.
   - [`enemy-roster-art.md`](../../planning/enemy-roster-art.md)에는 그림 보드 확정 규격(좌우 뒤집기 · 흰색 덮기 · 사망 축소)과 본편 코드 미반영(`F148` 대기) 사이의 경계가 흐린 문장이 있다.

### 성공 기준
- 루트 `README.md`와 아트 정본 2종, 기획 정본 5종(총 8파일)의 모든 기능 · 수치 · 파일명 · 구현 상태 서술이 2026-12-10 현재 코드 · 데이터 · 씬 · 디스크 실체와 일치한다.
- 특히 불가사리 돌진 버스트 피해 미구현 사실이 [`enemy-system.md`](../../planning/enemy-system.md)와 [`roadmap.md`](../../planning/roadmap.md), [`README.md`](../../../README.md)에 일관되게 반영된다.
- 모든 정본의 기존 절 번호와 앵커가 보존되며, 정본에서 결정 기록(`sessions/` · `decisions/`)으로 나가는 역참조 링크를 만들지 않는다([`docs-references.md`](../spec/docs-references.md) §2 · §5).
- 정본 7종의 갱신 기록을 `pnpm wf canon-done`으로 상태 파일에 등록하고, `pnpm wf verify`와 `pnpm wf check-links`가 오류 없이 통과한다.

### 범위 밖 (비목표)
- 개발 정본 6종 실체 싱크(PR 2b — `game-combat.md` 장애물 통과 규칙 명시 포함)는 다음 문서 슬라이스로 분리한다.
- `F117`(`docs-glossary.md` 순수 사전 재작성)은 PR 3에서, `F116`(나머지 정본의 하단 변경 이력 절 일괄 제거 및 `CanonDoc.ts` 갱신)은 별도 문서 규칙 슬라이스에서 다룬다. 이번 슬라이스에서는 `enemy-system.md`와 `magic-system-mage.md`의 기존 절 구조와 하단 변경 이력 절을 건드리지 않고 내용의 실체 일치만 맞춘다.
- 게임 코드 · 데이터 · 씬 · 제작 도구의 수정은 포함하지 않는다.
- 기존 과거 세션 문서와 QA 문서는 [`docs-references.md`](../spec/docs-references.md) §9에 따라 수정하지 않는다.

---

## 2. 대안 비교와 PR 분할 근거

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| A. 6파일만 수정 (`roadmap.md` · `magic-system-mage.md` 제외) | 변경 파일이 2개 줄어든다 | 같은 `docs/planning/` 폴더의 기획 정본 둘에 낡은 구현 상태(강화 3종 · Nova/Orbit 미구현 · 이펙트 미실측 · 불가사리 돌진 완료)가 그대로 남아 기획 층 내부가 서로 모순된다 | 기각 |
| B. PR 2a와 PR 2b(개발 정본 6종)를 단일 PR로 묶음 | PR 1회로 정본 싱크를 끝낸다 | 핵심 변경이 14파일에 달해 작은 PR 기준(5~8파일)을 크게 초과하고, 게임 기획 · 아트 정본과 개발 운영 정본의 리뷰 초점이 섞인다 | 기각 |
| C. **단일 PR 2a에 루트 `README.md` + 아트 정본 2종 + 기획 정본 5종(총 8파일) 포함** | 아트 · 기획 층과 대외 README를 한 번에 일관된 실체로 맞추고, 핵심 8파일로 작은 PR 기준(5~8파일)을 지킨다 | PR 2b(개발 정본 6종)를 후속으로 한 번 더 진행한다 | **채택** |

---

## 3. 사전 실측 대조 결과 (2026-12-10 코드 · 데이터 · 씬 확인)

계획 수립 전에 코드, JSON 데이터, 씬, 테스트 스위트를 직접 확인해 다음 사실을 확정했다.

1. **테스트 규모:** `pnpm exec vitest run --reporter=dot` 실측 결과 전체 62개 테스트 파일(`tests/logic/` 47개 포함), 2,161개 통과 / 1개 스킵(총 2,162개).
2. **씬 · 프리팹 · 리소스 실체:**
   - `game/assets/scenes/`: `main.scene`, `menu.scene`, `result.scene` 3종(`GameScene.scene` · `MainScene.scene`은 존재하지 않음).
   - `game/assets/resources/`: `data/`, `fonts/`(`UiSans-500.ttf` · `UiSans-800.ttf`, 본편 씬 · 프리팹 참조 0건), `i18n/` 3개 하위 폴더.
   - `game/assets/prefabs/`: 9종(`Bullet`, `Enemy`, `EnemyBullet`, `ExplosionVfx`, `NovaVfx`, `OrbVfx`, `SpellRow`, `SpellSlot`, `XPItem`). 이펙트 프리팹 3종은 임시 `Sprite` 유지(`ParticleSystem2D` 0건).
   - `main.scene:7574~7576`의 `EnemySpawner`: `maxEnemies: 10`, `maxInbound: 25`, `enemiesPerWaveScale: 2` (`art-asset-spec.md` §8.1과 일치).
3. **플레이어 · 맵 · 스폰 실체:**
   - `PlayerController.ts`: 키보드 WASD · 방향키 8방향 이동 + 4방향 시선(`FacingLogic`). 가상 조이스틱은 미구현.
   - `RegionLogic.ts` · `seoul.json`: 한강 물 구역은 플레이어 이동 속도 감속(`playerSpeedMul: 0.5`)만 적용하며 지속 피해는 없다.
   - `EnemySpawner.ts` · `SpawnGeometry.ts`: 카메라 뷰 사각 둘레 밖 + 아레나 경계 클램프 스폰, 가중 스폰 테이블(`spawn-table.json`), 거리 기반 원거리 적 재활용(`classifyByDistance`). 군집(Flock) · 포위 링(Ring) 스폰은 미구현.
4. **마법 · 강화 · 카드 실체:**
   - `spells.json`: 5종(`fireball`, `ice_missile`, `lightning_bolt`, `frost_nova`, `inferno`). 패턴은 `Directional` · `Nova` · `Orbit` 3종 구현.
   - `Projectile.ts`: `ice_missile`은 관통 없이 단일 명중 후 소멸 + 확률 슬로우(90%, 2초), `lightning_bolt`는 즉발 낙하나 호밍이 아닌 고속 직선 발사체(`projectileSpeed: 700`) + 확률 정지(25%, 0.6초).
   - `SpellCaster.ts`: `startingSpellIds = ['fireball']`로 파이어볼 보유 시작. 적 없을 때 facing 방향 발사(`A2`)는 미구현.
   - `CardSelectPanel.ts` · `DeckLogic.ts` · `EnhancementLogic.ts`: 레벨업 시 카드 3장 균등 무작위 추출(`drawCards(3, ...)`). 강화 옵션 5종(`Damage`, `Cooldown`, `ProjectileCount`, `Range`, `Duration`)이 조건부 적격 게이트(`isRangeCapable`, `isDurationCapable`)와 함께 카드 생성 · 적용에 전부 배선됨.
5. **적 · 불가사리 돌진 실체:**
   - `enemies.json:72~90`: `bulgasari`는 `movement: "lunge"`, `moveParams`(`lungeRange: 200`, `lungeWindup: 0.5`, `lungeSpeed: 600`, `lungeDuration: 0.3`, `lungeCooldown: 1.5`), `contactDamagePerSec: 16`, `threatScale: 1.32`만 있으며 **`attack` 블록 자체가 없다.**
   - `EnemyController.ts:631~639`: `_tickEnemyAttack`은 `projectile_single` · `projectile_fan` · `projectile_spread` · `melee_sweep` 4종만 처리하며, `contact` · `lunge`는 무공격 폴백이다. 즉 불가사리는 돌진 이동 + 바닥 마커 텔레그래프 + 접촉 DoT로만 피해를 주며 별도 돌진 버스트 피해는 미구현이다.
   - `enemies.json`: 12종 모두 구 명칭(장산범 · 어둑시니 · 이무기 · 야차 · 그슨대 포함)과 구 `tint` 유지(`F148` 미착수). `role`은 `standard` · `swarmer` · `tank` 3종만 사용(`ranged` 미사용 — 구미호 · 물귀신 `standard`, 이무기 `tank`).
   - `EnemyController.ts:446~475`: 장애물 우회 스티어링(`steerAroundObstacles`)과 밀어내기 해소(`resolveCircleMove`)가 이미 구현됨. 발사체 기하는 `logic/FireGeometry.ts`(`fanDirections` · `radialDirections`)로 마법과 공유됨.
   - `GameManager.ts:20~21, 235~250`: 전역 0.5초 피격 틱(i-frame) + 틱당 최대 피해 1회 적용 모델이 구현됨.

---

## 4. 구현 계획 (핵심 변경 8파일)

> **문서 규칙 준수:** 모든 수정에 [`docs-writing-style.md`](../spec/docs-writing-style.md)(자연스러운 한국어 서술형, 영어 용어에 한국어 조사 결합 금지, 비유 · 굳은 말투 지양)와 [`docs-references.md`](../spec/docs-references.md)(정본 → 결정 기록 링크 금지, 절 번호 보존, 정본 머리말 이력 줄 갱신)를 적용한다.

### 4-1. 루트 [`README.md`](../../../README.md) 현행화

> **쉬운 풀이:** 저장소 첫 화면을 읽는 사람이 실제 게임 기능과 폴더 구조, 씬 실행 방법을 틀리지 않게 알 수 있도록 미구현 기능 오기재와 잘못된 씬 이름을 전부 현재 코드 기준으로 바로잡는다.

- **§1 게임 소개:** "4방향 이동"을 "WASD · 방향키 8방향 이동 및 4방향 시선(Facing)"으로, "한강 위험 구역(지속 피해 및 감속)"을 "한강 물 구역(이동 속도 감속)"으로 정정한다.
- **§2 기술 스택:** Vitest 항목을 실측 기준(`62개 테스트 파일, 2,160+ 단위 테스트`)으로 갱신하고, 아트 파이프라인 설명에 잡몹 2D 기준 그림 1장 + 코드 움직임(변별 게이트 통과 · 본편 미반영) 실체를 반영한다.
- **§3 핵심 게임 시스템:**
  - 플레이어: 미구현 "가상 조이스틱" 제거, 키보드 8방향 이동 + 4방향 시선(Facing)으로 정정한다.
  - 마법: 아이스 미사일의 "관통" 제거(단일 명중 + 확률 둔화), 라이트닝 볼트의 "즉발 낙하" 제거(고속 직선 발사체 + 확률 정지), 강화 5축(데미지 · 쿨다운 · 발사체 수 · 범위 · 지속시간)을 반영한다.
  - 적 · 스폰: 불가사리 돌진은 이동 + 접촉 피해(돌진 버스트 피해 미구현)임을 명확히 하고, 미구현 "군집(Flock) · 포위 링(Ring) 스폰"을 실제 구현인 "카메라 뷰 밖 · 아레나 경계 클램프 스폰, 가중 스폰 테이블, 원거리 적 재활용"으로 정정한다.
  - 맵: 한강 "지속 피해" 제거(플레이어 이동 속도 감속만).
- **§5 AI 기반 개발 워크플로우:** 3대 → 4대 사람 게이트(`기획시작` 포함)로 갱신하고, `.meta` 커밋 시점을 현재 7단계 흐름(`PR 승인` 뒤 `approve-pr` 실행 전)으로 맞춘다. 잡몹 "프레임 애니메이션" 문구를 "기준 그림 1장(근접 3종은 몸+부위) + 코드 움직임"으로 정정한다.
- **§6 프로젝트 구조 · §7 시작 가이드:** 루트 트리에 `cloud-storage/` · `tools/`를, `game/assets/resources/`에 `fonts/` · `i18n/`을, `tests/`에 62개 파일(`logic/` 47개 포함) 구조를 반영한다. §7의 잘못된 씬 경로 `GameScene.scene` · `MainScene.scene`을 실제 씬인 `game/assets/scenes/menu.scene` · `main.scene`으로 고친다.

### 4-2. 아트 정본 2종 실체 싱크 ([`art-direction.md`](../../design/spec/art-direction.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md))

> **쉬운 풀이:** 아트 방향과 제작 사양서 안에 남아 있던 옛 2D 프레임 애니메이션 문구와 UI · 폰트 · 리소스 폴더의 낡은 현황을 실제 파일 상태와 일치시킨다.

- **[`art-direction.md`](../../design/spec/art-direction.md):**
  - §3 머리(65행): "잡몹 12종은 스프라이트 프레임이라 파츠 분리가 어디에도 없다"를 "잡몹 12종은 뼈 리깅 없이 기준 그림 한 장(근접 3종만 휘두르는 부위 분리)을 쓰므로 리깅용 파츠 분리가 없다"로 정정한다.
  - §3.2(126행): 기각된 "잡몹 프레임 재생은 Cocos 내장 Animation으로 한다" 문구를 걷어내고 노드 트랜스폼 움직임 · 코드 구동 구조와 맞춘다.
  - §4.1 · §5(146~186행): `enemies.json`이 구 명칭 12종을 유지 중이며(`F148` 미착수), 교체 5종 디자인은 [`enemy-roster-art.md`](../../planning/enemy-roster-art.md)가 소유함을 밝혀 §4.1(`이무기`)과 §5(`강철`)의 명칭 불일치를 해소한다.
  - §9(260 · 262행): 마법 이펙트 4번 항목에 첫 게이트 통과 및 본편 프리팹 3종 임시 유지 현황을, UI 6번 항목의 "값은 아직 하나도 없다"를 "폰트 · 결과 화면 글자 단계 · 예산은 사양서 §8.5 · §10.1에 반영했고(본편 씬 미연결), 색 · 형태 · 간격 · 그림 경로는 남아 있다"로 정정한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 내역을 한 줄 추가한다.
- **[`art-asset-spec.md`](../../design/spec/art-asset-spec.md):**
  - §7.2(380행): 본편 이펙트 프리팹 3종(`ExplosionVfx` · `NovaVfx` · `OrbVfx`)이 임시 `Sprite`를 유지 중(`ParticleSystem2D` 0건)이고, `ParticleSystem2D` 기반 방식은 실험실(`?lab=compare` · `?lab=measure`)에서 검증되었음을 명시한다.
  - §9.1(507행): `resources/` 내용물에 `resources/fonts/`(`UiSans-500.ttf` · `UiSans-800.ttf`, 현재 실험실 동적 로드용이며 본편 씬 미연결)를 추가한다.
  - §9.1.1(515 · 526행): `art-source/`가 빈 폴더가 아니라 출하 2D 원본이 없어 아직 생성되지 않은 예약 경로임을 명확히 하고, `cloud-storage/art/evidence/`가 `F148` 편입 전 `tools/art/enemy-board.html`의 임시 입력으로 읽히고 있음을 주석으로 정합화한다.
  - §10.1(565행): 커밋된 `UiSans` TTF 두 파일의 본편 씬 · 프리팹 참조가 아직 0건(`F146` 대기)임을 분명히 한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 내역을 한 줄 추가한다.

### 4-3. 적 · 디자인 기획 정본 3종 실체 싱크 ([`enemy-system.md`](../../planning/enemy-system.md) · [`enemy-roster-art.md`](../../planning/enemy-roster-art.md) · [`design-roadmap.md`](../../planning/design-roadmap.md))

> **쉬운 풀이:** 불가사리 돌진 버스트 피해가 아직 구현되지 않았다는 사실과 적 12종 · 디자인 트랙의 실제 구현 상태를 기획 정본 세 편에 정확히 기록해, 아카이브를 열었을 때 계획과 실제 구현을 혼동하지 않게 한다.

- **[`enemy-system.md`](../../planning/enemy-system.md):**
  - **불가사리 돌진 버스트 피해 미구현 정정:** §2 · §3 · §5(공격 표 및 데미지 모델) · §10(패밀리 1 불가사리) · §11(데이터 스키마 예시와 설명)에서 불가사리의 `attack.type: "lunge"` · `attack.damage` 버스트 피해는 v1에 미구현이며, 실제 코드(`EnemyController._tickEnemyAttack`에서 `lunge`는 무공격 폴백)와 데이터(`enemies.json`에 `attack` 블록 없음)에서는 **돌진 이동 + 윈드업 텔레그래프 + 접촉 DoT(`contactDamagePerSec: 16`)**로만 동작함을 명확히 정정한다.
  - **구 시제 · 실제 코드 정합화:**
    - 머리말과 §2 · §3 · §5 · §7 · §13의 `슬라이스 S1~S3` 예정 시제를 v1 구현 완료 · 콘텐츠 동결 상태로 갱신한다.
    - §1 · §7 · §10의 "7-9주차 최종 픽셀 아트" 문구를 현재 애니 셀 2D 기준 그림 1장 + 코드 움직임([`art-direction.md`](../../design/spec/art-direction.md))으로 정정한다.
    - §3.2의 "장애물 이동 구현 안 함"을 실제 구현된 `ObstacleLogic` 우회 스티어링 + 밀어내기 해소 상태로 갱신한다.
    - §4와 §10 패밀리 2의 `원거리(ranged)` 역할이 실제 `enemies.json`에 미사용(구미호 · 물귀신 `standard`, 이무기 `tank`)임을 반영한다.
    - §5 데미지 모델에 실제 구현된 0.5초 전역 피격 틱(i-frame) + 틱당 최대 피해 1회 규칙(`PlayerDamageLogic`)을, §5 · §12에 공용 발사 기하 모듈(`logic/FireGeometry.ts`) 채택 사실을 반영한다.
    - §11 스키마 예시에 `moveParams.lungeDuration` · `attack.range` 등 실제 `GameTypes.ts` · `enemies.json` 필드를 반영하고, §14 Open Items에서 이미 완료된 항목을 정리한다.
    - 기존 절 번호(§0~§14)와 하단 `## 변경 이력` 절은 보존한다.
- **[`enemy-roster-art.md`](../../planning/enemy-roster-art.md):**
  - 머리말 `- **상태:**`와 §1(41 · 48 · 49행)에 좌우 뒤집기 · 맞을 때 흰색 덮기 · 죽을 때 축소 · 부위 회전은 그림 보드(`enemy-board.html`) 확정 규격이며 본편 코드와 `enemies.json` 구 명칭 · `tint` 교체는 아직 미반영(`F148` 대기)임을 분명히 한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 경계 명시 한 줄을 추가한다.
- **[`design-roadmap.md`](../../planning/design-roadmap.md):**
  - §1(26행) "한 · 중 · 일 귀신"을 "한국 민속 귀신(v1; 일본 · 중국은 v3+)"으로, §3.2(77행)의 폐기된 "한국 민속 공포"를 "한국 민속 귀신"으로 정정한다.
  - §2 · §3.3 · §4.1 · §9에 `UiSans` 폰트 본편 씬 미연결(`F146` 대기)과 마법 이펙트 본편 프리팹 3종 임시 `Sprite` 유지 현황을 명확히 적는다.
  - §8.5(313행)의 "문서와 실측만인 트랙은 문서 경로로 간다"를 현재 규칙인 "문서와 실측만인 트랙도 `pnpm wf` 경로(`skip-test` · `skip-qa`)로 간다"로 정정한다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.

### 4-4. 로드맵 · 마법 시스템 정본 2종 실체 싱크 ([`roadmap.md`](../../planning/roadmap.md) · [`magic-system-mage.md`](../../planning/magic-system-mage.md))

> **쉬운 풀이:** 출시 로드맵과 마법 설계 원안에서 실제 v1 코드와 어긋난 구현 현황(강화 5축 배선, Nova · Orbit 완료, 시작 마법 · 카드 장수 차이, 아트 체크리스트)을 현실에 맞게 표시한다.

- **[`roadmap.md`](../../planning/roadmap.md):**
  - §방향 전환(21행)과 §7 적 12종(160~161행): 불가사리 돌진은 이동 패턴 + 접촉 DoT로 구현되었고 돌진 버스트 피해는 미구현임을 구분해 적는다.
  - §7 강화 종류 5종(157행): "배선은 3종"을 실제 코드(`EnhancementLogic.ts`)에 맞게 "5종 모두 카드 생성 · 적용에 배선 완료(범위 · 지속시간은 적격 마법 조건부 등장, 결과 화면 표시는 데미지 · 쿨다운 2축)"로 정정한다.
  - §7 아트(170 · 171 · 174행), §12 알려진 위험(324행), §13 다음 액션(338행): 적 프레임 애니메이션 · 도상 시트 미완료 · `ParticleSystem2D` 미실측 · UI 비주얼 시스템 전무 문구를 v0.1 아카이브 시점 실체(적 4종 변별 게이트 통과 · 이펙트 실험실 첫 게이트 통과 · UI 1~2층 폰트 · 예산 확정, 본편 반영 `F148` · `F146` 대기)로 갱신한다.
  - §9 코드 설계 원칙(227행): 예시 클래스명 `MagicController` · `CharacterController`를 실제 구현 이름(`SpellCaster` · `PlayerController`)으로 맞춘다.
  - 머리말 `- **이력:**`에 2026-12-10 실체 싱크 한 줄을 추가한다.
- **[`magic-system-mage.md`](../../planning/magic-system-mage.md):**
  - 머리말과 §0에 v1 콘텐츠 동결 기준 실구현 범위(5종 구현 · 11종 v2 이월)와 설계 원안 대비 v1 실제 구현 차이 5건(① 파이어볼 보유 시작, ② 레벨업 카드 3장, ③ 균등 무작위 추첨, ④ 라이트닝 볼트 호밍 없음, ⑤ 적 없을 때 facing 발사 미구현) 요약 표를 추가하고, §5 · §6 · §9.6 · §10.1에도 짧은 실구현 메모를 연결한다.
  - §9.2(261~262행): `Self-AoE / Nova`와 `Orbit` 구현 상태를 `❌`에서 `✅ 있음`으로 정정한다.
  - §10.2(333행): `spawnId` 미구현 문구를 `EnemyController.spawnId` 구현 완료 상태로 정정한다.
  - §12.2(397~409행): 슬라이스 표에 S1~S4b v1 완료, S5~S9 v2 이월(동결) 상태를 명시한다.
  - 기존 절 번호(§0~§14)와 하단 `## 변경 이력` 절은 보존한다.

---

## 5. 검증 계획

- **문서 전용 경로:** `game/**` 및 신규 테스트 코드 변경이 없으므로 `qa-setup` 단계에서 `pnpm wf skip-test`와 `pnpm wf skip-qa`를 적용한다.
- **정본 선언 (`verification`):** 수정한 정본 7종(`art-direction.md`, `art-asset-spec.md`, `design-roadmap.md`, `enemy-roster-art.md`, `enemy-system.md`, `roadmap.md`, `magic-system-mage.md`)을 모두 `pnpm wf canon-done <경로>`로 상태 파일에 등록한다.
- **자동 검증 (`verification`):**
  - `pnpm wf verify` (전체 vitest — `DocLinks.test.ts` · `DocsReferences.test.ts` · `DocsHygiene.test.ts` 포함 — + `biome` + `tsc`)
  - `pnpm wf check-links` (모든 수정 문서의 상대 링크 · 앵커 · 역참조 금지 준수 확인)
- **독립 리뷰 (`pass review`):** 선택된 리뷰어로 `BASE..HEAD` 전체 diff의 코드 · 데이터 사실 대조, 정본 참조 규칙, 문체 규칙, 절 번호 · 앵커 보존 여부를 검토한다.
- **권장 리뷰어:** 코드 · 보안 경계 변경이 없는 문서 전용 PR이므로 **`gemini`** 독립 서브에이전트를 권장한다(원할 경우 `gpt` 선택 가능).
