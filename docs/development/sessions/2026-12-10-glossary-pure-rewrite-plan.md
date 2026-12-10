# 용어 사전 순수 사전 재작성 (`F117`) — 계획

- **작성일:** 2026-12-10
- **브랜치:** feat/glossary-pure-rewrite
- **상태:** 구현 완료 (검증 중)
- **정본:** [`docs-glossary.md`](../spec/docs-glossary.md) — 용어 사전을 프로젝트 구현 · 백로그 · 이력과 분리한 순수 사전으로 전면 재작성하고 §10(3D 툰 렌더 · 외곽선)을 신설한다
- **닫는 백로그:** [`backlog-docs.md`](../backlog-docs.md) `F117` (세 백로그 [`backlog.md`](../backlog.md) · [`backlog-implement.md`](../backlog-implement.md) · [`backlog-docs.md`](../backlog-docs.md)를 모두 조회한 결과, `F116`은 용어 사전을 `F117`에 명시적으로 위임하고 있으며 이번 슬라이스가 함께 닫을 다른 열린 항목은 없다)
- **독립 코드 리뷰어:** `gemini` (권장 — 사용자 확정 후 `pnpm wf set-reviewer` 기록)

---

## 1. 문제와 목표

v0.1 아카이브 박제 전 정본 싱크 시리즈(PR 1 · PR 2a · PR 2b)에서 아트 · 기획 · 개발 정본 15종을 현재 실체에 맞췄지만, 개발 정본 중 유일하게 [`docs-glossary.md`](../spec/docs-glossary.md)가 낡은 채 남아 있다. 원인은 용어 사전이 순수한 뜻풀이 문서로 유지되지 않고 프로젝트의 특정 시점 상태를 직접 떠안았기 때문이다.

1. **이미 폐기된 파이프라인이 현행으로 남아 있다:** §2(시점 & 그래픽)가 플레이어 제작 방식을 Spine 스켈레탈 리깅 · 2D 파츠 컷 · 브릿지 스프라이트로 서술하고 있고, §6(AI 그래픽 용어)이 `fal.ai Sandbox` · `gpt-image-2`를 `[현행]`으로 표시한 채 이미 삭제된 `art-generation-playbook.md`와 `comfyui-setup.md`를 가리키고 있다.
2. **구현 · 백로그 · 과거 사고가 사전 본문에 섞여 계속 낡는다:** 항목 본문에 프로젝트 소스 파일 · 클래스 · 함수 이름(`EnemyController`, `MovementLogic.zigzagDirection`, `EnemyVisualLogic.deathScale`, `PlayerDamageLogic.ts`, `SpawnDirectorLogic.selectEnemyId`, `ExplosionVfx.prefab` 등), 백로그 번호(`F19`, `F59`, `F60`, `F61`, `F68`), 과거 버그 실측 수치(`feat/player-4dir` 트림 비율 1.7배, `player_mage_bridge.png` 알파 잔여 4.3%), 현재 코드와 어긋난 구 스냅샷(§8 덱 카드 4장, §9 v1 적 이동은 직진 추격 하나뿐)이 흩어져 있다. 링크 검사기는 백틱 속 식별자나 평문 경로를 보지 않으므로 코드나 백로그가 바뀔 때마다 사전이 조용히 거짓이 된다.
3. **현행 3D 툰 렌더 · 층별 굽기 용어가 빠져 있다:** 플레이어가 3D 마스터(VRoid · Blender MToon) 층별 굽기 파이프라인으로 전환되었으나, [`ops-blender-toon.md`](../spec/ops-blender-toon.md)와 [`art-direction.md`](../../design/spec/art-direction.md) §3.2가 쓰는 3D 툰 렌더 · 외곽선 · 아틀라스 관련 용어가 사전에 없다.
4. **머리말 이력 줄이 테스트와 묶여 있다:** 2026-09-30 사용자 결정(`F117`)은 사전이 결정 기록이 아니므로 머리말에 이력 줄을 두지 않기로 확정했다. 그러나 [`CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts) L261~272가 `docs/development/spec/` 아래 모든 `.md` 파일에 `**이력:**`을 일괄 강제하고 있어, 이력 줄을 지우면 테스트가 실패한다.

### 성공 기준

- [`docs-glossary.md`](../spec/docs-glossary.md)가 2026-09-30 확정된 5대 순수 사전 규칙을 모두 충족한다.
  1. **이력 줄 제거:** 머리말에 `- **이력:**` 줄을 두지 않는다(제목 · 질문 인용 · 최초 작성 · 상태는 유지).
  2. **프로젝트 구현 식별자 · 실측 수치 배제:** 본문에 프로젝트가 만든 소스 파일 · 클래스 · 변수 · 프리팹 이름, 프로젝트 버전(`v1`/`v2`) 스냅샷, `[현행]`/`[폐기]` 상태 꼬리표, 과거 버그 실측을 적지 않고 용어의 일반적 뜻만 설명한다.
  3. **백로그 번호 배제:** 본문에 `F19` · `F60` 같은 백로그 ID를 적지 않는다.
  4. **정본 전용 참조:** 다른 문서를 가리킬 때는 현행 정본만 링크한다(세션 문서 · ADR · 삭제된 플레이북 경로 제거).
  5. **정식 API 예시 한정:** 코드 예시는 Cocos Creator 정식 API(`update()`, `ParticleSystem2D`, `Sprite`, `sp.Skeleton`, `Widget`, `Canvas` 등)만 들고 프로젝트 클래스는 들지 않는다.
- §2(시점 & 그래픽) · §6(AI 그래픽 용어)을 현행 기준으로 정비하고, `## 10. 3D 툰 렌더 · 외곽선` 절을 신설해 3D 툰 · 외곽선 · 마스킹 핵심 용어를 순수 용어로 등재한다.
- 외부 정본이 가리키는 절 번호와 앵커(`§2`, `§6`, `#8-전투--마법-시스템`, `#9-적-시스템-enemy-system`)가 그대로 유지된다.
- [`CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts)가 `docs-glossary.md`를 이력 줄 제외 대상(사전 예외)으로 명시하고 `**이력:**` 부재를 단언하며, `pnpm wf verify`와 `pnpm wf check-links`가 모두 통과한다.
- [`backlog-docs.md`](../backlog-docs.md)에서 `F117`을 제거하고 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 완료 이관한다.

### 범위 밖 (비목표)

- `game/**` 게임 코드 · 데이터 · 씬 · 프리팹 · 에셋은 변경하지 않는다.
- `F75`(ADR 층 폐지 및 `docs/decisions/` 삭제), `F116`(나머지 정본의 이력 서사 정리 · `docs-references.md` §11 규칙화), `F162`(`.claude/lib/canon.mjs` 템플릿 문구 정비)는 별도 문서 슬라이스로 남긴다.
- 용어 사전 본문의 백로그 ID · 클래스명을 정규식으로 차단하는 신규 문서 검사 테스트(`GlossaryPureRewrite.test.ts` 등)는 만들지 않는다([`2026-08-19-docs-guard-cut-plan.md`](2026-08-19-docs-guard-cut-plan.md)의 검사기 채택 기준 준수).
- 과거 세션 문서와 QA 문서는 [`docs-references.md`](../spec/docs-references.md) §9에 따라 수정하지 않는다.

---

## 2. 대안 비교와 범위 선정

| 대안 | 장점 | 단점 | 판정 |
|---|---|---|---|
| A. 낡은 항목(Spine · fal.ai)만 부분 수정하고 프로젝트 식별자 · 이력 줄 유지 | diff가 작고 `CanonDoc.test.ts`를 건드리지 않는다 | `F117` 결정(순수 사전 원칙)을 위반하며, 코드 · 백로그가 바뀔 때마다 사전이 다시 낡는 구조가 그대로 남는다 | 기각 |
| B. 전면 순수 사전 재작성 + 본문 금지어 정규식 검사기(`GlossaryPureRewrite.test.ts`) 신설 | 규칙 ②~⑤를 기계로 일부 감시할 수 있다 | `F2P` · `AOE` · `JSON` · Cocos API와 충돌해 오탐과 예외 목록이 자가증식한다([`2026-08-19-docs-guard-cut-plan.md`](2026-08-19-docs-guard-cut-plan.md)가 폐기한 패턴) | 기각 |
| C. **전면 순수 사전 재작성 + `CanonDoc.test.ts` 이력 줄 예외 · 부재 단언만 반영** | 5대 규칙을 모두 충족하고, 기존 CLI 정본 테스트의 실제 불변식(`docs-glossary.md`는 이력 줄 없음)만 최소 수정으로 정확히 보호한다. 핵심 4파일로 작은 PR 기준에 맞는다 | 규칙 ②~⑤ 준수는 코드 리뷰가 확인한다(사전 편집 빈도가 낮아 리뷰 비용이 작다) | **채택** |

---

## 3. 사전 실측 대조 결과 (2026-12-10 저장소 확인)

계획 수립 전에 [`docs-glossary.md`](../spec/docs-glossary.md) 전문(242줄), 외부 참조, 관련 테스트를 직접 확인해 다음 사실을 확정했다.

1. **외부 정본 참조와 보존할 앵커:**
   - [`art-direction.md`](../../design/spec/art-direction.md) L109: `docs-glossary.md` `§2(그래픽) · §6(AI 그래픽)` 참조.
   - [`magic-system-mage.md`](../../planning/magic-system-mage.md) L9: `../development/spec/docs-glossary.md#8-전투--마법-시스템` 앵커 링크.
   - [`enemy-system.md`](../../planning/enemy-system.md) L10: `../development/spec/docs-glossary.md#9-적-시스템-enemy-system` 앵커 링크.
   - [`docs/development/spec/README.md`](../spec/README.md) L28: `docs-glossary.md` — `이 용어가 뭔가`.
   - 내부 참조: §2 `VFX` 항목이 `SFX(§3.5)`를 참조한다.
   - 따라서 기존 절 번호(1, 2, 3, 3.5, 4, 5, 6, 7, 8, 9)와 `## 8. 전투 · 마법 시스템`, `## 9. 적 시스템 (Enemy System)` 제목을 그대로 유지한다([`docs-references.md`](../spec/docs-references.md) §5).
2. **테스트 제약 확인:**
   - [`CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts) L261~272: `docs/development/spec/` 및 `docs/design/spec/`의 모든 `.md` 파일 머리말(`---` 앞)에 `# `, `> `, `**최초 작성:**`, `**상태:**`, `**이력:**` 다섯 요소를 요구한다. `docs-glossary.md`의 이력 줄을 지우면 L271이 즉시 실패한다.
   - [`DocLinks.test.ts`](../../../tests/logic/DocLinks.test.ts) L330~373: 정본 층 링크의 파일 · 앵커 실재, 표시 파일명 일치, `sessions/` · `decisions/` 링크 0건을 검사한다.
   - `CLAUDE.md` 「항상 읽는다」 목록에 `docs-glossary.md`가 포함되지 않으므로 [`ClaudeMdSplit.test.ts`](../../../tests/workflow/ClaudeMdSplit.test.ts) 글자 수 예산에는 영향이 없다.
3. **현재 `docs-glossary.md`의 규칙 위반 분포:**
   - 머리말 L7: `- **이력:** ... ADR 007 ...` (규칙 ① · ④ 위반).
   - §2(시점 & 그래픽): `ExplosionVfx.prefab`, `feat/player-4dir` 트림 실측, `player_mage_bridge.png` 알파 실측, `Spine` 현행 서술, `DragonBones` 폐기 서사, `F59` · `F60` · `F61`, `2026-08-04 D10`, `2026-08-06`, `sessions/2026-07-22-...`, 폐기된 `art-generation-playbook.md` 평문 4곳.
   - §3(UI / UX): `Widget`의 "(우리 세 씬 모두 이 상태)".
   - §4(개발 용어): `PlayerDamageLogic.ts`, `GameManager`, `EnemyAttackLogic.tickAttack`, `MovementLogic.tickLunge`, `EnemyController`, `SpawnDirectorLogic.selectEnemyId`, `F19`, `_updateAttackTelegraph`, `_windupActive`.
   - §6(AI 그래픽 용어): 2026-08-07 이력 콜아웃, `[현행]`/`[폐기]` 꼬리표, `fal.ai Sandbox` · `gpt-image-2` 현행 서술, `art-generation-playbook.md`, `comfyui-setup.md`, `f58_anime_style`, `D4`, `F68`, `F59 ②`.
   - §8(전투 · 마법 시스템): `마법사 v1`, `기획 §9.2` · `§9.4` · `§7.1` · `§10.2`, `TargetedDrop` · `RandomStorm` 코드 식별자, `spawnId`, `PlayerDamageLogic.ts`, `현재 placeholder 0.5초`, `현재 6개`, `0~4 cap`, `카드 4장`(구 스냅샷).
   - §9(적 시스템): `v1: 직진 추격 하나뿐`(구 스냅샷), `v2` 마일스톤 꼬리표 다수, `어둑시니(로스터 S1, MovementLogic.zigzagDirection)`, `구미호(로스터 S2a, MovementLogic.kiteDirection)`, `EnemyVisualLogic.hitFlashBlend` · `deathScale` · `deathAlpha`, `threatScale`.

---

## 4. 구현 계획 (핵심 변경 4파일)

> **문서 규칙 준수:** 모든 수정에 [`docs-writing-style.md`](../spec/docs-writing-style.md)(자연스러운 한국어 서술형, 영어 용어 조사 결합 · 비유 · 굳은 말투 지양, 정본 인용은 블록인용 + 출처 줄)와 [`docs-references.md`](../spec/docs-references.md)(정본 → 결정 기록 링크 금지, 절 번호 · 앵커 보존)를 적용한다.

### 4-1. [`docs-glossary.md`](../spec/docs-glossary.md) 전면 순수 사전 재작성

> **쉬운 풀이:** 용어 사전에서 낡은 Spine·fal.ai 서술과 프로젝트 코드·백로그 결합을 모두 걷어내고, 누구나 용어의 뜻만 깔끔하게 찾아볼 수 있는 순수 사전으로 바꾸며 3D 툰 렌더 용어 절을 새로 넣는다.

- **머리말과 도입부:**
  - `# 용어 사전 (Game Dev Glossary)`, `> 이 용어가 뭔가`, `- **최초 작성:** 2026-05-23`, `- **상태:** CONFIRMED`를 유지하고 **`- **이력:**` 줄을 제거**한다.
  - 도입부에 사전의 역할과 사용법을 명시한다: 이 문서는 용어가 무엇인지에만 답하는 순수 사전이며, 프로젝트에서 각 용어가 실제로 어떻게 구현·적용되었는지는 코드와 해당 정본에서 확인한다.
- **절별 정리 방향 (기존 절 번호 · 앵커 전부 보존):**
  - `## 1. 장르 & 게임플레이`: 프로젝트·특정 게임 결합 문구("Hell Maiden에 포함" 등)를 일반적 장르 정의로 다듬는다.
  - `## 2. 시점 & 그래픽`:
    - 프로젝트 선택/폐기 서사(`우리 MVP`, `Spine` 채택, `DragonBones` 폐기, `feat/player-4dir` 트림 실측, `player_mage_bridge.png`, `F59`/`F60`/`F61`, `D10`, 폐기 플레이북 경로)를 전부 제거한다.
    - `트림 상자`, `스켈레탈 / 컷아웃 애니메이션`, `Spine`(Cocos 정식 API `sp.Skeleton` 예시만 유지), `리깅`, `슬롯 / 스킨`, `파츠 컷`, `occlusion fill`, `T포즈 / A포즈`, `브릿지 스프라이트`, `튜닉`, `디자인 해상도`, `Fit 정책`을 중립적 순수 용어 정의로 재작성한다.
    - 현행 3D 굽기·UI 파이프라인의 일반 그래픽 용어를 보강한다: **스프라이트 아틀라스 (Sprite Atlas)**, **층별 굽기 / 레이어 베이크 (Layer Bake)**, **9-슬라이스 (9-Slice / Sliced Sprite)**.
  - `## 3. UI / UX` · `## 3.5. 사운드 용어`: `Widget` 항목의 프로젝트 상태 언급("(우리 세 씬 모두 이 상태)")을 제거하고 문체를 통일한다(`Canvas`, `alignCanvasWithScreen` 등 Cocos 정식 API는 유지).
  - `## 4. 개발 용어`: `렉 스파이크`, `싱글톤`, `유한 상태 기계 (FSM)`, `롤 (Roll)`, `클로버 (Clobber)`에서 프로젝트 클래스·함수·필드·백로그 ID를 모두 걷어내고 순수 개발 개념으로 서술한다(`update(dt)` 등 Cocos 정식 API만 유지).
  - `## 5. 출시 & 운영` · `## 7. 마케팅 / 비즈니스`: 이미 순수 용어 중심이므로 문체와 용어 통일만 다듬는다.
  - `## 6. AI 그래픽 용어`:
    - 2026-08-07 이력 콜아웃과 모든 `[현행]`/`[폐기]` 꼬리표, `fal.ai` · `gpt-image-2` 현행 서술, 폐기 문서(`art-generation-playbook.md` · `comfyui-setup.md`), 프로젝트 LoRA명(`f58_anime_style`), 백로그 ID(`F59` · `F68`)를 전면 제거한다.
    - 순수 AI 그래픽 · 이미지 후처리 개념으로 재정리한다: `프롬프트`, `시드`, `인물 고정 문장`, `이미지 편집 생성 (Image-to-Image / Edit)`, `스타일 레퍼런스 (Style Reference)`, `인페인팅`, `업스케일링`, `매팅`, `배경 제거 (Background Removal)`, `C2PA (콘텐츠 자격 증명)`, 그리고 문서 독해용 일반 도구 용어(`Stable Diffusion`, `베이스 모델 / 체크포인트`, `ComfyUI`, `LoRA`, `ControlNet`, `Midjourney`, `fal.ai`)를 프로젝트 상태 없이 중립 1~2문장으로 정리한다.
  - `## 8. 전투 · 마법 시스템` (**제목 · 앵커 유지**): 프로젝트 설계 절 참조(`기획 §9.2` 등), 코드 식별자(`TargetedDrop`, `RandomStorm`, `spawnId`, `PlayerDamageLogic.ts`), 프로젝트 수치(`0.5초`, `6개`, `0~4 cap`, 낡은 `카드 4장`)를 전부 제거하고 일반 전투·마법 메카닉 용어로 통일한다.
  - `## 9. 적 시스템 (Enemy System)` (**제목 · 앵커 유지**): 상단 정본 포인터([`enemy-system.md`](../../planning/enemy-system.md))는 정본 링크(규칙 ④ 준수)로 유지하되, 표 본문의 `v1`/`v2` 마일스톤 꼬리표, 낡은 스냅샷(`v1은 직진 추격 하나뿐`), 적 고유명과 프로젝트 함수명(`MovementLogic.*`, `EnemyVisualLogic.*`, `threatScale`)을 전면 제거해 순수 용어로 정리한다.
  - `## 10. 3D 툰 렌더 · 외곽선` (**신설**): [`ops-blender-toon.md`](../spec/ops-blender-toon.md)와 [`art-direction.md`](../../design/spec/art-direction.md) §3.2의 3D 툰·외곽선 개념을 순수 용어로 등재한다.
    - 등재 대상(13항목): **VRM**, **MToon**, **법선 (Normal)**, **그늘 문턱 / 음영 경계 (Shading Shift / Threshold)**, **계단 정도 (Shading Toony)**, **매트캡 (Matcap)**, **뒷면 컬링 (Backface Culling)**, **인버티드 헐 (Inverted Hull)**, **Line Art (라인 아트)**, **후처리 외곽선 (Post-process Outline)**, **가림 전용 (Holdout)**, **리타게팅 (Retargeting)**, **표면 투영 (Surface Projection)**.
    - 모든 항목은 프로젝트 수치(`0.0062m`, `0.8`, `BakeSpec.ts`, `weapons.py` 등) 없이 원리와 쓰임만 설명한다.

### 4-2. [`CanonDoc.test.ts`](../../../tests/workflow/CanonDoc.test.ts) 이력 줄 예외 및 부재 단언 반영

> **쉬운 풀이:** 용어 사전은 결정 기록이 아니므로 머리말에 이력 줄을 두지 않는데, 기존 정본 머리말 검사가 이를 오류로 잡지 않고 오히려 이력 줄이 빠진 상태를 검증하도록 테스트를 맞춘다.

- `tests/workflow/CanonDoc.test.ts` L261~272 (`%s에 정본 머리말이 있다`):
  - 사전 예외 상수 `NO_HISTORY_CANON = new Set(['docs-glossary.md'])`를 둔다(주석으로 이유 명시: 용어 사전은 결정 기록이 아니므로 머리말에 이력 줄을 두지 않는다).
  - `# `, `> `, `**최초 작성:**`, `**상태:**` 네 항목은 모든 정본(용어 사전 포함)에 동일하게 단언한다.
  - `**이력:**`은 `NO_HISTORY_CANON.has(name)`이면 `expect(head).not.toContain('**이력:**')`로 부재를 단언하고, 그 밖의 모든 정본은 기존대로 `expect(head).toContain('**이력:**')`을 단언한다.

### 4-3. 백로그 완료 이관 ([`backlog-docs.md`](../backlog-docs.md) · [`backlog-implement-archive.md`](../backlog-implement-archive.md))

> **쉬운 풀이:** 열린 문서 백로그에서 `F117`을 빼고 완료 아카이브로 옮겨 다음 작업 조회 시 이미 끝난 항목이 다시 보이지 않게 한다.

- [`backlog-docs.md`](../backlog-docs.md) 「문서 규칙 · 절차 문서」 표에서 `F117` 행을 제거한다.
- [`backlog-implement-archive.md`](../backlog-implement-archive.md) 하단에 `F117` 완료 한 줄과 이 계획 문서 경로를 기록한다.

---

## 5. 검증 계획 및 수동 확인 항목

- **워크플로 경로 (`qa-setup`):**
  - 신규 기능 테스트 파일(`GlossaryPureRewrite.test.ts`)을 추가하지 않고 기존 `CanonDoc.test.ts`만 1곳 보정하므로 `pnpm wf skip-test "<사유>"`를 기록한다.
  - `game/**` 변경이 없으므로 `pnpm wf skip-qa "<사유>"`를 기록하고, 수동 확인 항목을 아래 체크리스트로 남긴다.
- **정본 등록 (`verification`):** `pnpm wf canon-done docs/development/spec/docs-glossary.md`를 실행해 상태 파일에 기록한다.
- **자동 검증 (`verification`):**
  - `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot` (사전 이력 줄 제거 직후 RED 실패 → `CanonDoc.test.ts` 갱신 뒤 GREEN 전환 확인)
  - `pnpm wf verify` (전체 vitest — `CanonDoc.test.ts` · `DocLinks.test.ts` · `DocsReferences.test.ts` · `DocsHygiene.test.ts` · `ClaudeMdSplit.test.ts` 포함 — + `biome` + `tsc`)
  - `pnpm wf check-links` (외부 정본의 `§2` · `§6` · `#8-전투--마법-시스템` · `#9-적-시스템-enemy-system` 앵커 및 정본 역참조 금지 준수 확인)
- **수동 확인 항목 (리뷰 · 사용자 검증 시 확인):**
  - [ ] `docs-glossary.md` 머리말에 `- **이력:**` 줄이 없고 `#` · `>` · `**최초 작성:**` · `**상태:**`만 존재하는가
  - [ ] `docs-glossary.md` 본문에 프로젝트 소스 파일 · 클래스 · 변수명, 백로그 ID(`F\d+` 등), `sessions/` · `decisions/` · 삭제 문서 경로, `[현행]`/`[폐기]` 꼬리표, 과거 버그 실측이 0건인가
  - [ ] 코드 예시는 Cocos 정식 API만 사용하고 프로젝트 클래스가 없는가
  - [ ] `## 10. 3D 툰 렌더 · 외곽선`의 13개 항목이 프로젝트 수치 없이 순수 개념으로 정확한가
  - [ ] 기존 정본 앵커(`#8-전투--마법-시스템`, `#9-적-시스템-enemy-system`)와 절 번호(§1~§9, §3.5)가 보존되었는가
- **독립 리뷰 (`pass review`) 및 권장 리뷰어:**
  - `game/**` · 보안 경계 변경이 없는 문서 재작성 + 테스트 1건 보정 PR이므로 **`gemini`** 독립 서브에이전트를 권장한다(원할 경우 `gpt` 선택 가능).
