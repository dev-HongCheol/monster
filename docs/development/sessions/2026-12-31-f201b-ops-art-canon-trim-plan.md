# F201b 2순위 정본 3종 내부 구현 디테일 축소 계획

- **작성일:** 2026-12-31
- **브랜치:** `feat/f201b-ops-art-canon-trim`
- **상태:** 완료 (2027-01-01)
- **정본:** [`roadmap.md`](../../planning/roadmap.md) · [`ops-build.md`](../spec/ops-build.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) — 2순위 정본 3종의 낡은 JSON 스키마 예시, 삭제되거나 어긋난 내부 심볼, 평문 파일 경로를 계약 서술과 상대 링크 포인터로 축소하고, 각 정본이 단독 소유하는 운영 명령과 아트 제작 규격은 손실 없이 보존한다
- **관련 백로그:** [`backlog-docs.md`](../backlog-docs.md) `F201` (2차 최종 슬라이스 `F201b`, [`next-up.md`](../next-up.md) `§0` 연속 후속 · 선행 [`2026-12-31-f201a-planning-canon-trim-plan.md`](2026-12-31-f201a-planning-canon-trim-plan.md) 완료 · 완료 시 `F201`을 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관 마감)

---

## 1. 문제 정의, 성공 기준과 범위 경계

### 1.1 왜 고치나

[`F201a`](2026-12-31-f201a-planning-canon-trim-plan.md)에서 1순위 기획 정본 3종을 정리한 데 이어, 남은 2순위 정본 3종([`roadmap.md`](../../planning/roadmap.md) · [`ops-build.md`](../spec/ops-build.md) · [`art-asset-spec.md`](../../design/spec/art-asset-spec.md))을 현재 코드·데이터·도구 실물과 전수 대조한 결과 여섯 가지 구체적인 드리프트와 링크 사각지대가 확인되었다.

1. [`roadmap.md`](../../planning/roadmap.md) §7과 §9에 이미 저장소에서 삭제된 파일·심볼(`cards.json`, `EnhancementLogic.ts`, `UpgradeOption`, `isRangeCapable`, `isDurationCapable`, `learnings.jsonl`)과 초기 구상 단계의 JSON 원문 3블록(캐릭터·마법·카드, 현재 [`player.json`](../../../game/assets/resources/data/player.json)·[`spells.json`](../../../game/assets/resources/data/spells.json) 스키마와 불일치)이 남아 있다. §7의 `GameManager.gameDuration = 900` 대입식 역시 현재 우선순위([`player.json`](../../../game/assets/resources/data/player.json)의 `roundDurationSec` 우선, [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts)의 `gameDuration` 폴백)와 어긋나며, §14 참고 문서 7개는 모두 마크다운 링크가 아닌 평문 코드 스팬이라 링크 검사기가 검증하지 못한다.
2. [`ops-build.md`](../spec/ops-build.md) §4는 [`PlayerController.ts`](../../../game/assets/scripts/components/player/PlayerController.ts)의 `onLoad`가 `window` `blur` · `game.canvas` `blur` · `Game.EVENT_HIDE` 세 경로를 구독해 눌린 이동 키를 비운다고 현재형으로 서술하고, §5.1은 우리 코드가 DOM API에 `sys.isBrowser` 가드를 건다고 적는다. 그러나 중앙 고정형 피벗으로 이동 입력이 제거된 현재 코드베이스에서 [`PlayerController.ts`](../../../game/assets/scripts/components/player/PlayerController.ts)에는 해당 구독이 없고 `sys.isBrowser` · `Game.EVENT_HIDE` 호출도 0건이다. 또한 §5.1에는 Cocos 엔진 내부 private 메서드명(`_handleKeyboardDown` · `_handleKeyboardUp`)이 남아 있고, §4와 §6.3에 `<canvas id="GameCanvas" ... tabindex="99">` HTML 블록이 중복되어 있다.
3. [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) §7.2는 코드 `spellCategoryColor`에 세 분류만 있고 "데이터에 `support` 마법이 없다"고 적고 있으나, 실제 [`spells.json`](../../../game/assets/resources/data/spells.json)에는 이미 보조(`support`) 마법 4종이 등록되어 있고 [`SpellVisual.ts`](../../../game/assets/scripts/logic/spell/SpellVisual.ts)의 색상 분기만 3분류 + 흰색 폴백 상태다.
4. [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) 본문 전반에 내부 상수·함수·private 필드명(`BASE_FINGER_POSE`, `STACK_ORDER`, `PLAYER_FRAME_SPEC`, `checkSourceSizes`, `panelColumns`~`edgeHalo` 10종, `_srcBlendFactor`/`_dstBlendFactor`, `typeScale`/`lineHeightPx`), Cocos 엔진 내부 소스의 하드코딩된 줄 번호(`assembler/label/font-utils.ts:453-461`, `:316-318`), 그리고 `logic/lab/UiFontProbeLogic.ts` 같은 구 상대 경로와 평문 파일 경로 수십 곳이 흩어져 있어 리팩토링 시 검사기가 잡지 못한 채 낡을 위험이 있다.

### 1.2 성공 기준

1. 2순위 정본 3종에서 삭제된 파일·심볼 언급, 현재 코드·데이터와 어긋난 사실 3건(`roadmap.md` 삭제 심볼 및 제한 시간 우선순위, `ops-build.md` `PlayerController.onLoad` 및 `sys.isBrowser` 현재형 주장, `art-asset-spec.md` `support` 마법 부재 주장), 낡은 JSON 스키마 원문 3블록, 내부 함수·상수·private 필드명, 엔진 내부 소스 줄 번호가 모두 제거되고 계약 서술과 추적 가능한 상대 링크 포인터로 교체된다.
2. 각 정본이 단독 소유하는 고유 자산은 단 하나도 유실되지 않는다 — [`roadmap.md`](../../planning/roadmap.md)의 피벗 전환 배너·기획 목표·전제·마일스톤·위험·기각된 대안, [`ops-build.md`](../spec/ops-build.md)의 Cocos CLI 빌드 명령·로컬 무캐시 서버 실행 명령·itch.io 한도 및 실측 표·`build-templates` 라이선스 규칙, [`art-asset-spec.md`](../../design/spec/art-asset-spec.md)의 두 트랙 표·조형 규칙·플레이어 캔버스 및 배율 `K`·잡몹 직선 크기 공식 및 12종 치수표·2D 생성 프롬프트 규약 및 공통 화풍 문단·후처리 6단계 순서와 `rembg` 명령 및 통과 조건·VFX 및 성능 예산 실측·폴더 구조 규약·UI 폰트 및 글자 단계·적 도상 시트·미결 목록·기각된 대안을 100% 보존한다.
3. 유일한 외부 인바운드 앵커([`ops-build.md#15-엔진-버전과-assetsresources-배치-원칙`](../spec/ops-build.md#15-엔진-버전과-assetsresources-배치-원칙))와 코드 JSDoc·타 정본이 참조하는 모든 절 번호(예: `art-asset-spec.md` §1·§2.6·§3·§4.2·§6·§7.2·§8.4·§8.5·§9.1·§10.1·§11·§12), 그리고 [`ops-build.md`](../spec/ops-build.md) §1·§5가 인용하는 [`roadmap.md`](../../planning/roadmap.md) §2 블록인용 원문 정합성이 모두 유지된다.
4. `pnpm wf check-links`와 `pnpm wf verify`(문서 회귀 테스트 `DocLinks.test.ts` · `CanonDoc.test.ts` · `DocsReferences.test.ts` · `CommentPlanGuard.test.ts` · `EolPolicy.test.ts` 포함)가 전부 통과하며, `pr-ready`에서 `F201` 원본을 [`backlog-docs.md`](../backlog-docs.md)에서 [`backlog-implement-archive.md`](../backlog-implement-archive.md)로 이관하고 [`next-up.md`](../next-up.md) `§0`을 비워 `F201` 전체를 마감한다.

### 1.3 범위 밖 (비목표)

- [`roadmap.md`](../../planning/roadmap.md)의 피벗 전면 교체(`F191` MVP 검증 완료 후 수행할 몫) 및 v0.1 기획 수치·마일스톤 재설계
- [`ops-build.md`](../spec/ops-build.md)의 신규 웹 빌드 실측이나 v2 네이티브 배포 방식 결정
- [`art-asset-spec.md`](../../design/spec/art-asset-spec.md)의 픽셀 규격·프롬프트 문구·통과 조건 변경 및 미결 목록(`F146` · `F148` · `F60` · `F66`) 해소
- `F201` 범위 밖으로 이미 제외된 [`code-i18n.md`](../spec/code-i18n.md)와 [`code-conventions.md`](../spec/code-conventions.md) 편집
- `game/**` 프로덕션 코드와 `tests/**` 테스트 코드 수정(문서 전용 슬라이스이며 `qa-setup`에서 `skip-test` · `skip-qa`를 적용한다)

### 1.4 설계 방식 및 대안 비교

- **설계 방식:** 내장 설계 점검 직행(외부 설계 스킬 미사용). 직전 슬라이스([`F201a`](2026-12-31-f201a-planning-canon-trim-plan.md))에서 축소·보존 원칙과 핸드오프가 확정된 문서 전용 후속 슬라이스이며, 아키텍처·UI 신규 설계나 런타임 코드 변경이 없기 때문이다([`ops-skill-routing.md`](../spec/ops-skill-routing.md#planning-설계-스킬-자율-판단)).
- **대안 비교:**
  - **대안 A — 2순위 정본 3종을 단일 PR(`f201b-ops-art-canon-trim`)로 선별 축소·포인터화 (채택):** 사전 전수 대조 결과 [`ops-build.md`](../spec/ops-build.md)와 [`art-asset-spec.md`](../../design/spec/art-asset-spec.md)는 고유 운영·아트 규격 보존 비중이 높아 실제 수정량이 국소적(정본 3종 합계 약 100~150줄 편집, 순감 약 50~80줄)이므로 작은 PR 기준 안에 안정적으로 들어오면서 `F201` 전체를 깔끔하게 마감할 수 있다.
  - **대안 B — `art-asset-spec.md`를 별도 슬라이스(`F201c`)로 추가 분할 (기각):** 원문 분량은 660줄이나 보존 비중이 90% 이상이고 실제 편집은 내부 심볼 제거와 경로 링크 치환 약 10곳에 불과해, 별도 PR로 쪼개면 워크플로 오버헤드만 늘어난다.
  - **대안 C — `ops-build.md`와 `art-asset-spec.md`의 모든 코드 블록을 일괄 삭제 (기각):** Cocos CLI 빌드 명령, `serve_nocache.py` 실행 명령, `web-desktop` 기각 근거 HTML 발췌, 공통 화풍 프롬프트, 파일·폴더 경로 규약, 잡몹 크기 직선 공식은 다른 코드 파일이 대신 소유하지 않는 정본 본연의 규격이므로 삭제하면 안 된다.

---

## 2. 공통 축소·보존 기준

> **쉬운 풀이:** 세 문서에서 각 문서만 들고 있는 운영 명령·아트 제작 규격·로드맵 개요는 그대로 지키면서, 이미 삭제되었거나 실제 코드와 어긋난 내용, 그리고 코드·도구 파일 안에 살아 있는 내부 함수 이름·JSON 복붙·평문 경로만 걷어내고 실제 파일 링크로 바꾼다.

1. **보존 경계 우선:** 운영 실행 명령(`bash`), 외부 엔진 템플릿의 의사결정 근거(저장소에 없는 파일), 아트 제작 수치·공식·프롬프트 규약·후처리 순서·폴더 구조, 유효 기간·성능 실측일 날짜, 최하단 `## 기각된 대안`은 원형 그대로 보존한다.
2. **구현 드리프트와 내부 심볼 제거:** 삭제된 파일·심볼, 현재 코드와 어긋난 현재형 구현 주장, 낡은 JSON 원문 예시, private 메서드·필드명, 내부 상수·함수명 나열, 엔진 내부 소스 줄 번호를 제거하고 자연어 계약 서술로 정리한다. 정정할 때는 [`docs-references.md`](../spec/docs-references.md#11-기각뒤집힌-안을-남기는-법) §11에 따라 과거 정정 서사를 남기지 않고 현재 계약만 적는다.
3. **상대 마크다운 링크 포인터화:** 저장소에 실존하는 코드·데이터·프리팹·씬·도구 스크립트·정본 문서의 평문 경로를 상대 링크로 교체해 `pnpm wf check-links`가 대소문자와 경로 이동을 자동 검증하게 만든다. 단, 와일드카드 경로(`game/assets/scripts/**`, `game/assets/resources/data/*.json`)나 아직 존재하지 않는 예약 경로(`art-source/...`, `cloud-storage/art/...`, `game/build/...`)는 링크로 감싸지 않고 코드 스팬으로 유지한다.
4. **절 번호·인바운드 앵커·블록인용 정합성 100% 유지:** 절 번호를 재번호하거나 헤딩을 임의로 바꾸지 않으며, [`ops-build.md`](../spec/ops-build.md)가 블록인용하는 [`roadmap.md`](../../planning/roadmap.md) §2 플랫폼 문장은 원문 그대로 유지한다.

---

## 3. 정본별 축소 상세 계획

### 3.1 [`roadmap.md`](../../planning/roadmap.md) (현재 363줄)

> **쉬운 풀이:** 피벗 전면 교체(`F191`) 전까지 유지하는 구 출시 로드맵에서, 이미 사라진 카드·강화 코드 이름과 현재 데이터와 맞지 않는 JSON 예시 세 덩어리를 걷어내고 실제 데이터·코드·정본 링크로 연결한다.

- **§7 MVP 정의 (`v1 — itch.io 무료 출시`):**
  - L128 `LoadoutLogic.MAX_SLOTS` 상수명 평문을 제거하고 [`LoadoutLogic.ts`](../../../game/assets/scripts/logic/spell/LoadoutLogic.ts) 포인터로 연결한다.
  - L134 삭제된 `cards.json` 평문을 걷어내고 [`spells.json`](../../../game/assets/resources/data/spells.json) 링크 포인터로 정리한다.
  - L137 현재 우선순위와 어긋난 `GameManager.gameDuration = 900` 대입식을 제거하고, 제한 시간 설정 소유자([`player.json`](../../../game/assets/resources/data/player.json) · [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts)) 포인터와 20분 원안 목표 서술로 바꾼다.
  - L159 삭제된 `EnhancementLogic.ts` · `UpgradeOption` · `isRangeCapable` · `isDurationCapable` 식별자를 제거하고, 강화 5축(데미지·쿨다운·발사체 수·범위·지속시간) 요약과 피벗 이후 성장·강화 정본([`mvp-combat-economy.md`](../../planning/mvp-combat-economy.md)) 포인터로 정리한다.
  - L176 본편 이펙트 프리팹 3종(`ExplosionVfx` · `NovaVfx` · `OrbVfx`)에 실제 추적 경로 링크([`ExplosionVfx.prefab`](../../../game/assets/prefabs/ExplosionVfx.prefab) · [`NovaVfx.prefab`](../../../game/assets/prefabs/NovaVfx.prefab) · [`OrbVfx.prefab`](../../../game/assets/prefabs/OrbVfx.prefab))를 연결한다.
- **§9 코드 설계 원칙 및 `### 핵심 데이터 스키마 예시` (L220~274):**
  - L227 컨트롤러 평문을 [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts) · [`SpellCaster.ts`](../../../game/assets/scripts/components/spell/SpellCaster.ts) · [`PlayerController.ts`](../../../game/assets/scripts/components/player/PlayerController.ts) 상대 링크로 교체한다.
  - L230 삭제된 `learnings.jsonl` 참조를 제거하고 [`GameManager.ts`](../../../game/assets/scripts/systems/GameManager.ts) · [`code-conventions.md`](../spec/code-conventions.md) 포인터로 교체한다.
  - L232~273의 초기 구상 JSON 원문 3블록(캐릭터·마법·카드, 40줄)을 모두 제거하고, 실제 타입 정의([`GameTypes.ts`](../../../game/assets/scripts/data/GameTypes.ts))와 현행 데이터 파일([`player.json`](../../../game/assets/resources/data/player.json) · [`spells.json`](../../../game/assets/resources/data/spells.json) · [`enemies.json`](../../../game/assets/resources/data/enemies.json) · [`spawn-table.json`](../../../game/assets/resources/data/spawn-table.json)) 포인터 및 데이터 주도 분리 요약으로 대체한다.
- **§14 참고 문서 (L344~355):**
  - 7개 항목의 평문 경로 코드 스팬을 모두 상대 마크다운 링크 포인터로 교체해 링크 검사기가 경로 이동을 감시하게 한다.
- **보존 확인:** 피벗 전환 안내 배너, §2 플랫폼 문장([`ops-build.md`](../spec/ops-build.md) 블록인용 원본), §1~§6·§8·§10~§13의 구 로드맵 기록과 최하단 `## 기각된 대안`은 그대로 유지한다.

### 3.2 [`ops-build.md`](../spec/ops-build.md) (현재 251줄)

> **쉬운 풀이:** 실제 빌드·로컬 서버 실행 명령과 itch.io 한도·실측 표는 전부 유지하면서, 현재 코드에 더 이상 없는 `PlayerController` 포커스 구독과 `sys.isBrowser` 설명을 현재 기준 계약으로 바로잡고 중복 캔버스 HTML과 엔진 내부 private 메서드 코드를 축소한다.

- **§4 임베드가 만드는 런타임 조건 (L84~110):**
  - L92~95의 `<canvas id="GameCanvas" ... tabindex="99">` HTML 블록은 §6.3의 실제 산출물 확인과 중복되므로, 본문 인라인 서술로 합치고 §6.3의 실측 1줄만 남긴다.
  - L109의 낡은 현재형 구현 주장(`PlayerController.onLoad`가 `window` `blur` · `game.canvas` `blur` · `Game.EVENT_HIDE` 세 경로를 구독해 눌린 키 상태를 비운다)을 제거한다. 대신 웹 임베드 환경에서 **지속 눌림 키 상태를 다루는 입력 코드를 도입할 때 창 `blur` · 캔버스 `blur` · `Game.EVENT_HIDE` 세 경로를 모두 구독해 상태를 초기화해야 한다**는 런타임 계약으로 고쳐 쓰고, 현재 코드베이스는 중앙 고정형이라 지속 눌림 이동 입력이 없으며 실험실 측정 컴포넌트([`VfxLab.ts`](../../../game/assets/scripts/components/lab/VfxLab.ts))가 창 `blur`로 측정 무효화를 감시하고 폰트 판정 컴포넌트([`FontProbe.ts`](../../../game/assets/scripts/components/lab/FontProbe.ts))가 창 `blur`로 포커스 상실 안내 문구 표시 상태를 갱신함을 밝힌다.
- **§5.1 네이티브로 가면 웹 전용 코드가 빠진다 (L130~151):**
  - L134~137(`cc.config.json` 2줄 JSON)과 L145~149(`pal/input/native/keyboard-input.ts` 내부 private 메서드명 `_handleKeyboardDown` · `_handleKeyboardUp` 포함 TS 3줄) 코드 블록을 제거하고, Cocos PAL(플랫폼 추상화 계층)이 웹 빌드와 네이티브 빌드에서 입력·시스템 정보 구현을 교체하므로 네이티브에는 DOM·`window`·`game.canvas`가 없고 전역 키보드 콜백으로 동작한다는 계약 서술로 축소한다.
  - L141의 "우리 코드가 DOM API를 부를 때 `sys.isBrowser` 가드와 `game.canvas?.`를 거는 이유"는 현재 코드에 `sys.isBrowser` 호출이 0건인 실물과 맞추어, v2 네이티브 빌드 호환을 유지해야 하는 런타임 코드가 DOM API를 호출할 때 브라우저 환경 가드와 캔버스 존재 확인을 거쳐야 하는 근거로 계약화한다.
- **§6 실측 — 첫 웹 빌드 · §6.5 라이선스 고지 파일 (L153~242):**
  - macOS·Windows `CocosCreator` CLI 빌드 명령 2개, `serve_nocache.py` 실행 명령, §6.1 실제 구조 트리, §6.2·§6.4 실측 표와 날짜, §2.1 `web-desktop` 기각 근거 HTML 발췌, §5 네이티브 템플릿 요약, §6.3 배포 캔버스 확인은 **모두 보존**한다.
  - 본문의 평문 경로에 상대 링크 포인터를 연결한다 — [`serve_nocache.py`](../../../tools/web/serve_nocache.py), [`OFL.txt`](../../../game/build-templates/web-mobile/licenses/OFL.txt), [`NOTICE.txt`](../../../game/build-templates/web-mobile/licenses/NOTICE.txt).
- **인바운드 앵커 보존:** [`#15-엔진-버전과-assetsresources-배치-원칙`](../spec/ops-build.md#15-엔진-버전과-assetsresources-배치-원칙)을 포함한 모든 헤딩과 절 번호를 변경하지 않는다.

### 3.3 [`art-asset-spec.md`](../../design/spec/art-asset-spec.md) (현재 660줄)

> **쉬운 풀이:** 픽셀 규격·프롬프트 문장·후처리 순서·폴더 구조·도상 시트처럼 아트 제작에 꼭 필요한 내용은 한 줄도 줄이지 않으면서, 문서 곳곳에 섞인 내부 함수·상수·private 필드 이름과 엔진 소스 줄 번호, 그리고 "support 마법이 없다"는 낡은 설명만 걷어내고 실제 파일 링크로 바꾼다.

- **§1 · §2.4 · §2.5 · §2.6 (카메라 · 손 · 의상 · 무기 포인터화):**
  - §1 L53: `CameraController` → [`CameraController.ts`](../../../game/assets/scripts/components/shared/CameraController.ts) 상대 링크 포인터(직교 투영 높이 360과 화면 세로 720 기준 설명 유지).
  - §2.4 L92: 내부 상수명 `BASE_FINGER_POSE`를 제거하고 [`retarget_render.py`](../../../tools/blender/retarget_render.py)의 기본 손가락 자세 포인터로 정리.
  - §2.5 L98: 평문 상수명 `STACK_ORDER`를 제거하고 게임 런타임([`PlayerLayerLogic.ts`](../../../game/assets/scripts/logic/player/PlayerLayerLogic.ts))과 굽기 도구([`LayerBake.ts`](../../../tools/blender/LayerBake.ts)) 포인터로 연결.
  - §2.6 L105: `tools/blender/BakeSpec.ts` → [`BakeSpec.ts`](../../../tools/blender/BakeSpec.ts) 상대 링크.
- **§3.1 · §3.3 · §3.4 · §3.5 (플레이어 규격 포인터화 및 내부 심볼 제거):**
  - §3.1 L129: `game/assets/resources/data/player.json` → [`player.json`](../../../game/assets/resources/data/player.json) 상대 링크.
  - §3.3 L154~158: 내부 함수명 `checkSourceSizes`를 제거하고 [`camera.json`](../../../tools/blender/camera.json) · [`_common.py`](../../../tools/blender/_common.py) · [`bake_motion.py`](../../../tools/blender/bake_motion.py) · [`Atlas.ts`](../../../tools/blender/Atlas.ts) 상대 링크로 연결.
  - §3.4 L163~176: 주인 표에서 상수명 `PLAYER_FRAME_SPEC`을 걷어내고 [`FrameSet.ts`](../../../tests/tools/helpers/FrameSet.ts) · [`camera.json`](../../../tools/blender/camera.json) · [`bake.ts`](../../../tools/blender/bake.ts) · [`LayerBake.ts`](../../../tools/blender/LayerBake.ts) · [`MotionSpec.ts`](../../../tools/blender/MotionSpec.ts) · [`BakeSpec.ts`](../../../tools/blender/BakeSpec.ts) · [`tools/blender/README.md`](../../../tools/blender/README.md) · [`Blender3dGate.test.ts`](../../../tests/tools/Blender3dGate.test.ts) 상대 링크로 교체.
  - §3.5 L187~189: [`PlayerLayerLogic.ts`](../../../game/assets/scripts/logic/player/PlayerLayerLogic.ts) · [`Atlas.ts`](../../../tools/blender/Atlas.ts) · [`bake.ts`](../../../tools/blender/bake.ts) 상대 링크 연결(아틀라스 파일 경로 규약 코드 블록은 보존).
- **§4.1 · §4.2 · §4.4 (잡몹 규격 포인터화):**
  - §4.1 L199: [`Enemy.prefab`](../../../game/assets/prefabs/Enemy.prefab) · [`EnemyController.ts`](../../../game/assets/scripts/components/enemy/EnemyController.ts) 상대 링크.
  - §4.2 L229, §4.4 L244: [`enemies.json`](../../../game/assets/resources/data/enemies.json) 상대 링크(직선 크기 공식 2블록과 12종 치수표 100% 보존).
- **§6.4 · §6.5 (후처리 순서·통과 조건 보존 및 내부 함수명 10개 축소):**
  - L321 · L325의 도구·테스트 경로를 [`SheetCrop.ts`](../../../tools/art/SheetCrop.ts) · [`Postprocess.ts`](../../../tools/art/Postprocess.ts) · [`PngCodec.ts`](../../../tools/art/PngCodec.ts) · [`SpriteMetrics.ts`](../../../tests/tools/helpers/SpriteMetrics.ts) · [`SpriteMetrics.test.ts`](../../../tests/tools/SpriteMetrics.test.ts) 상대 링크로 교체.
  - 본문과 5번 측정 표에 나열된 내부 함수명 10개(`panelColumns` · `cropColumns` · `normalizeAlpha` · `alignToCanvas` · `alphaHistogram` · `trimBox` · `backgroundLeak` · `residualBackgroundRgb` · `footLineY` · `edgeHalo`)를 제거하고, 6개 측정 항목은 자연어 측정 대상 목록으로 정리해 구현 소유를 [`SpriteMetrics.ts`](../../../tests/tools/helpers/SpriteMetrics.ts) 링크 한 곳으로 위임한다.
  - L352와 §12 L619의 `edgeHalo` 함수명 평문도 "윤곽 띠 판정([`SpriteMetrics.ts`](../../../tests/tools/helpers/SpriteMetrics.ts))"으로 통일한다.
  - 공통 화풍 프롬프트 블록, `rembg p -m isnet-anime` CLI 명령, 6단계 후처리 순서와 7개 통과 조건은 그대로 보존한다.
- **§7.2 (VFX 규격 드리프트 정정 및 내부 필드명 제거):**
  - L373: private 필드명(`_srcBlendFactor` · `_dstBlendFactor`)을 제거하고 "공개 API가 없어 렌더러 내부 블렌드 계수 필드를 노드가 켜지기 전에 직접 설정한다([`VfxFactory.ts`](../../../game/assets/scripts/components/lab/VfxFactory.ts))"로 포인터화한다.
  - L377: [`ExplosionVfx.prefab`](../../../game/assets/prefabs/ExplosionVfx.prefab) · [`NovaVfx.prefab`](../../../game/assets/prefabs/NovaVfx.prefab) · [`OrbVfx.prefab`](../../../game/assets/prefabs/OrbVfx.prefab) 상대 링크를 연결한다.
  - L378: 거짓이 된 "데이터에 `support` 마법이 없다" 문장과 함수명 `spellCategoryColor`를 제거하고, [`spells.json`](../../../game/assets/resources/data/spells.json)에는 `support` 마법이 존재하나 [`SpellVisual.ts`](../../../game/assets/scripts/logic/spell/SpellVisual.ts)에는 화염·얼음·번개 3분류색만 정의되어 `support` 색은 아직 미확정(기본색 폴백, 결정 위치는 [`art-direction.md`](../../design/spec/art-direction.md) §4.2)이라는 현재 사실로 정확히 적는다.
- **§8.1 · §9.1 · §9.1.1 · §10.1 · §11 · §12 (성능·폴더·폰트·도상 포인터화 및 엔진 줄 번호 제거):**
  - §8.1 L398: [`main.scene`](../../../game/assets/scenes/main.scene) · [`EnemySpawner.ts`](../../../game/assets/scripts/systems/EnemySpawner.ts) 상대 링크로 연결하고 코드 기본값 숫자 중복(`20 · 25 · 4`)을 제거한다(씬 기준 표와 목표 동시 적 200·스트레스 400은 보존).
  - §9.1 L503 · §9.1.1 L523~530: [`UiSans-500.ttf`](../../../game/assets/resources/fonts/UiSans-500.ttf) · [`UiSans-800.ttf`](../../../game/assets/resources/fonts/UiSans-800.ttf) · [`enemy-board.html`](../../../tools/art/enemy-board.html) · [`cloud-storage/README.md`](../../../cloud-storage/README.md) · [`BakeSpec.ts`](../../../tools/blender/BakeSpec.ts) 상대 링크 연결(폴더 규약 코드 블록 3종 보존).
  - §10.1 L562~588: [`UiSans-500.ttf`](../../../game/assets/resources/fonts/UiSans-500.ttf) · [`UiSans-800.ttf`](../../../game/assets/resources/fonts/UiSans-800.ttf) · [`make_font_subset.py`](../../../tools/ui/make_font_subset.py) · [`result.scene`](../../../game/assets/scenes/result.scene) 상대 링크 연결. 구 상대 경로와 함수명(`logic/lab/UiFontProbeLogic.ts`의 `typeScale` · `lineHeightPx`)을 [`UiFontProbeLogic.ts`](../../../game/assets/scripts/logic/lab/UiFontProbeLogic.ts) 상대 링크 포인터로 교체한다. L588의 엔진 내부 소스 줄 번호(`assembler/label/font-utils.ts:453-461`, `:316-318`)를 제거하고 Cocos 3.8 엔진 CHAR 캐시 동작 계약(조합별 텍스처 할당, 1024×1024 초과 시 경고 12100 및 새 글자 누락)만 유지한다.
  - §11 L598~599: [`enemies.json`](../../../game/assets/resources/data/enemies.json) 상대 링크 연결.
  - 참고 표의 와일드카드 경로(`game/assets/scripts/**`, `game/assets/resources/data/*.json`)는 코드 스팬을 유지한다.

---

## 4. 변경 규모, 위험 점검과 리뷰어 설정

### 4.1 설계 완료 후 PR 크기 재점검

| 측정 항목 | 측정 결과 | 권장 기준 | 판정 |
|---|---|---|---|
| 핵심 변경 파일 수 | **3개** (2순위 정본 3종) + 계획·리뷰·백로그 마감 문서 = 총 7~8개 | 핵심 5~8개 이내 | 기준 이내 |
| 예상 프로덕션 코드 줄 수 | **0줄** (문서 전용, 정본 3종 합계 약 50~80줄 순감 예상) | 300~400줄 이내 | 기준 이내 |
| 섞인 관심사 수 | **1개** (`F201b` 2순위 정본 3종의 내부 구현 디테일 축소·드리프트 해소·포인터화) | 1개 | 기준 이내 |

- **판정:** 사전 핸드오프에서 분할 재확인 대상으로 올려 둔 [`art-asset-spec.md`](../../design/spec/art-asset-spec.md)의 실제 편집량이 국소적(내부 심볼·경로 포인터 치환과 드리프트 1건)으로 확인되었으므로, 추가 분할 없이 **`f201b-ops-art-canon-trim` 단일 유지**로 확정한다.

### 4.2 위험 요소와 검증 계획

| 위험 요소 | 영향 | 예방·검증 수단 |
|---|---|---|
| [`ops-build.md`](../spec/ops-build.md)의 외부 인바운드 앵커 1개 또는 코드 JSDoc 참조 절 번호 파손 | `missing-anchor` 실패 또는 코드 주석 절 오참조 | 모든 절 번호·헤딩 원문 유지, `pnpm wf check-links`, `CommentPlanGuard.test.ts` |
| [`roadmap.md`](../../planning/roadmap.md) §2 플랫폼 문장 수정으로 [`ops-build.md`](../spec/ops-build.md) §1·§5 블록인용 불일치 | 정본 간 인용문 불일치 | §2 플랫폼 문장 원문 무수정 유지 및 독립 문서 리뷰 확인 |
| 새로 연결한 상대 링크의 깊이(`../../` vs `../../../`)·대소문자 오타 또는 와일드카드 링크 오작성 | GitHub 404 및 `missing-file` 실패 | 문서 위치별 상대 깊이 대조 + `pnpm wf check-links` 및 `DocLinks.test.ts` |
| 운영 실행 명령이나 아트 제작 규격의 과도한 축소 | 빌드 절차나 아트 제작 수치 유실 | 보존 체크리스트(CLI 명령·실측 표·프롬프트·직선 공식·12종 치수표·폴더 규약·폰트 단계·도상 시트) 대조 및 독립 리뷰 |
| 정본 머리말·정정 서사·세션 역참조·줄바꿈 규약 위반 | `CanonDoc.test.ts` · `DocLinks.test.ts` · `DocsReferences.test.ts` · `EolPolicy.test.ts` 실패 | `pnpm wf verify` 전체 실행 + `wf canon-done` 정본 3종 등록 |

### 4.3 독립 코드 리뷰어 및 권장 모델 레벨

- **기본 리뷰어:** Gemini (독립 읽기 전용 서브에이전트)
- **권장 `Model` 레벨:** **`"inherit"`** — [`ops-skill-routing.md`](../spec/ops-skill-routing.md#중요도별-gemini-모델-레벨-자동-선택-기준) 기준에 따라 `game/**` 프로덕션 코드 변경이 없는 **문서 전용 슬라이스**에 해당한다(`verification` 단계의 최소 생각 레벨 `high` 이상을 자동 승계한다). 다른 모델 레벨이나 `gpt` 리뷰어 전환이 필요하면 알려 주시면 반영한다.

---

## 5. 워크플로 진행 절차 요약

1. `기획승인` → `pnpm wf approve-plan` (`qa-setup` 진입)
2. `qa-setup` → `game/**` · 신규 테스트 변경 없는 문서 전용 슬라이스이므로 `pnpm wf skip-test` · `pnpm wf skip-qa` 후 `pnpm wf ready-impl`
3. `implementation` → 2순위 정본 3종 축소·포인터화 편집, `pnpm wf canon-done`으로 정본 3종 등록, `pnpm wf check-links` 확인 후 `pnpm wf start-verification`
4. `verification` → `pnpm wf verify`, 변경 커밋, Gemini(`"inherit"`) 독립 문서 리뷰 및 `docs/qa/f201b-ops-art-canon-trim-review-issues.md` 기록, `pnpm wf pass review`
5. `user-verification` → Draft PR 생성 및 사용자 검토 대기
6. `PR승인` → `pr-ready`에서 [`next-up.md`](../next-up.md) `§0`의 `F201b` 행 제거, [`backlog-docs.md`](../backlog-docs.md)의 `F201` 행 제거 및 [`backlog-implement-archive.md`](../backlog-implement-archive.md) 이관, 이 계획 문서 상태 완료 확정 후 Draft 해제 및 스쿼시 머지
