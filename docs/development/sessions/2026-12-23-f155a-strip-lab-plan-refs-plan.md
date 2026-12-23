# 실험실 코드 주석 내 계획 문서 참조 제거 및 정본 절 항목명 통일 (F155a)

> 실험실 코드 10개 파일의 JSDoc·주석에 남아 있는 과거 계획 문서(`2026-10-12-magic-effect-gate-plan.md`)와 절 번호 참조 19곳을 걷어 내고, 정본 절을 가리키는 모든 주석을 `문서명 §번호(항목명)` 형식(기존 정본 참조 4곳 포함 총 23곳)으로 통일해 코드만 읽어도 의도와 근거를 즉시 파악할 수 있게 만든다.

- **작성일:** 2026-12-23
- **브랜치:** `feat/f155a-strip-lab-plan-refs`
- **상태:** 완료 (PR #151, 2026-12-23)
- **대상 항목:** `F155` 1차 분할(`F155a`) — `F155b`(게임 본편 잔여) 선행 슬라이스
- **정본:** 없음 — 기존 정본 규칙([`docs-references.md`](../spec/docs-references.md) §2(참조 방향) · [`code-conventions.md`](../spec/code-conventions.md) 주석 기준)을 실험실 코드 주석에 적용하는 정리 슬라이스이며 정본 명세는 바꾸지 않는다
- **코드 리뷰어:** `gemini` (독립 서브에이전트 — 사용자 확정, `pnpm wf set-reviewer gemini` 기록 완료)

---

## 1. 배경과 목표

### 1-1. 문제 정의

코드와 JSDoc은 현재 명세를 설명하는 정본 층이므로, 과거 결정 기록인 세션 문서(계획)를 현재 근거로 가리켜서는 안 된다([`docs-references.md`](../spec/docs-references.md) §2(참조 방향)). 또한 주석에 절 번호(`§4` · `§6.3` · `§7.2` · `§8.5` 등)만 적혀 있고 항목명(절 제목)이 빠져 있으면, 코드를 읽는 사람이 대상 문서를 직접 열기 전에는 그 절이 무엇을 다루는지 바로 파악할 수 없다.

현재 마법 이펙트 게이트·폰트 탐침 슬라이스에서 작성된 실험실 코드 10개 파일(`components/lab/` 6개 · `logic/lab/` 4개)에는 다음 세 가지 문제가 남아 있다.

1. **과거 계획 문서 및 절 번호 참조 잔존 (9개 파일 19곳):** `2026-10-12-magic-effect-gate-plan.md` 파일명과 그 문서 내부 절 번호(`§4(만드는 것)` · `§5(실험실 쓰는 법)` · `§6(측정 정의와 통과 기준)` · `§6.3(블록과 시계)` · `§6.4(통과 기준)` · `§6.6(귀속 — 떨어졌을 때만)` · `§7.1(부하)` · `§7.2(방식별 최대 동시 겹침 수와 셋째 단계)` · `§8(표현 판정과 통과 규칙)` · `§8.1(마법 12종과 여섯 방식)` · `§3(사용자 최종 판단 d2)` · `§10(구현 순서 2-나)`)를 가리키는 주석이 남아 있어, `STATUS_OVERLAP_STEP = 27`이나 `BURST_REF_COOLDOWN = 0.5` 같은 수치의 유래를 코드만으로 복원할 수 없다.
2. **이미 바뀐 구조의 옛 용어가 계획 참조와 함께 잔존:** `F153b`에서 본편과 실험실 사이에 `LabPort`(`ILabVfxSink`)와 `LabBootstrap` 경계가 도입되었지만, `LabVfxSink.ts`와 `VfxLab.ts`의 클래스 주석에는 구현하지 않았던 옛 이름(`IVfxSink`)과 분리 전 부착 경로(`SpellCaster`가 직접 부착)가 그대로 남아 있다.
3. **기존 정본 절 참조의 항목명 누락 (2개 파일 4곳):** `FontProbe.ts`(3곳)와 `FrameStatsLogic.ts`(1곳)는 디자인 정본 `art-asset-spec.md`를 올바르게 가리키지만 `§8.5` · `§10.1`처럼 항목번호만 적어 두어, 주석만 읽어서는 그 절의 주제를 바로 파악할 수 없다.

### 1-2. 성공 기준

1. `game/assets/scripts/components/lab/`(8개 파일)과 `game/assets/scripts/logic/lab/`(6개 파일) 전체 14개 파일의 주석에서 ① 세션 계획 파일명(`*-plan.md` · `sessions/` · `decisions/`), ② 계획 · 플랜 지칭 참조, ③ 소속 정본 문서명 또는 괄호 항목명이 빠진 절 번호 단독 표기(`§4` · `§6.3` · `§6.4` · `§6.6` · `§7.1` · `§7.2` · `§8.5` 등)가 0건이 된다.
2. 계획 참조를 제거한 19곳은 주석 자체에서 의도·계산 근거·현재 구조(`ILabVfxSink` · `LabBootstrap` · `compareColumns` · `spells.json` 기반 수치)를 복원할 수 있고, 정본을 가리키는 모든 주석(신규·기존 포함 전체)은 `문서명 §번호(항목명)` 형식을 따른다.
3. 주석을 제외한 실험실 10개 파일의 실행 코드(TypeScript 토큰·문자열 리터럴·타입·런타임 동작)는 단 한 줄도 바뀌지 않는다.
4. 신규 회귀 가드 테스트 `tests/docs/F155aStripLabPlanRefs.test.ts`가 `qa-setup`에서 현재 위반 23곳(계획 참조 19곳 + 항목명 누락 정본 참조 4곳)을 검출해 의도된 RED 실패를 내고, 구현 후 GREEN으로 통과해 재유입을 영구 차단한다.
5. 통합 검증(`pnpm wf verify`: `biome` · `tsc` · 전체 `vitest`)과 QA 문서 점검(`wf check-qa` · `wf check-links`)이 모두 통과한다.

### 1-3. 범위 밖 (비목표)

- **게임 본편 코드 주석 정리(`F155b`):** `SpatialGrid.ts` · `EnemyVisualLogic.ts` · `ObjectPoolLogic.ts` · `OrbitLogic.ts` · `SpellPatternLogic.ts` · `SpellCaster.ts` · `FireSchedulerLogic.ts` 등 본편 잔여 파일의 계획 참조는 후속 슬라이스 `F155b`로 분리한다.
- **테스트 파일 주석 및 `describe` 라벨:** `tests/game/lab/MagicEffectGate.test.ts`와 본편 테스트 7개 파일에 남은 계획 참조는 이번 슬라이스에서 건드리지 않는다(`F155` 원문 범위가 `game/assets/scripts/**/*.ts`이며 테스트 이름 변경이 섞이는 것을 피한다).
- **건드리지 않는 주석과 런타임 문자열:** `VfxFactory.ts:136` · `VfxLab.ts:580`의 웹 빌드 관측 날짜 메모(`2026-10-14 웹 빌드에서 확인` 등)는 세션 문서 참조가 아닌 엔진 동작 근거이므로 유지한다. `VfxRecipeLogic.ts`의 `LAB_REF` · `FONT_LAB_REF`와 `VfxLab.ts`의 오류 상자 `ref`는 런타임 문자열 리터럴이므로 변경하지 않는다.
- **실험실 리팩터·기능 변경:** `F154`(`parseLabUrl` 분리) · `F157`(실험실 낡은 문구·오류 메시지 수정) · `F179`(`LabRuntime` 상태 묶음 분리)와 씬(`.scene`) · 프리팹(`.prefab`) · `.meta` 변경은 범위 밖이다.

---

## 2. 실물 조사 근거와 대안 비교

### 2-1. 2026-12-23 현재 코드베이스 전수 실측

[`2026-12-22-pre-p3-backlog-cleanup-plan.md`](2026-12-22-pre-p3-backlog-cleanup-plan.md#5-3-f155) §5-3(F155) 실측 이후 `F153` · `F174`가 머지된 현재 `main`(`a75d1f0`)을 전수 스캔한 결과는 아래와 같다.

- **실험실 10개 파일 23곳 (`F155a` 대상):**
  - **계획 참조 제거 9개 파일 19곳:** 기존 17곳에 더해 `VfxFactory.ts` 클래스 JSDoc 내부의 무소속 절 번호 2곳(`§3 d2` · `§10 2-나`)을 추가 확인했다.
  - **정본 절 항목명 보충 2개 파일 4곳 (`FontProbe.ts` 3곳 + `FrameStatsLogic.ts` 1곳):** `art-asset-spec.md`를 이미 가리키지만 항목명이 빠진 `§8.5` · `§10.1` 표기 4곳을 확인했다. 나머지 실험실 4개 파일(`LabBootstrap.ts` · `LabFontLoader.ts` · `LabRuntime.ts` · `UiFontProbeLogic.ts`)에는 계획 참조와 절 번호 표기가 모두 0건이다.
- **게임 본편 잔여 (`F155b` 대상):** `F153` 완료로 `SpellCaster.ts`의 측정 로드아웃 계획 참조가 사라진 대신, 전수 스캔에서 `plan.md` 직접 참조 5곳(`SpatialGrid.ts` · `EnemyVisualLogic.ts` · `ObjectPoolLogic.ts` · `OrbitLogic.ts` · `SpellPatternLogic.ts`)과 `플랜 §` 참조 2곳(`SpellCaster.ts:41` · `FireSchedulerLogic.ts:4`)을 확인했다. `F155b` 착수 시 본편 전체를 재확인해 일괄 정리한다.
- **현재 데이터·정본 원문 대조 확인:**
  - `game/assets/resources/data/spells.json`: 파이어볼 쿨다운 `0.5초` · 기본 발사체 `1`발(최대 강화 시 `1 + 4 + 4 = 9`발), 아이스 미사일 쿨다운 `0.7초`(초당 `9 / 0.7 ≈ 12.9`발 · 슬로우 확률 `0.9` · 지속 `2초` → `≈ 23.1`), 라이트닝 볼트 쿨다운 `0.35초`(초당 `9 / 0.35 ≈ 25.7`발 · 정지 확률 `0.25` · 지속 `0.6초` → `≈ 3.9`, 합 약 `27`).
  - `LabPort.ts` · `LabBootstrap.ts` · `SpellCaster.ts`: 현재 `SpellCaster`는 `getLabBridge().mountCaster(...)`만 호출하며, `LabBootstrap`이 `VfxLab` · `FontProbe` · `LabVfxSink` · `StatusVfxOverlay`를 플레이어 노드에 부착하고 `ILabVfxSink`를 반환한다.
  - 참조할 정본 3종의 실제 절 제목:
    - [`art-direction.md`](../../design/spec/art-direction.md): `§3.1(카테고리별 제작 방식)`
    - [`art-asset-spec.md`](../../design/spec/art-asset-spec.md): `§7.2(제작 규격)` · `§8.4(마법 이펙트 몫 — 실측)` · `§8.5(UI 몫과 폰트 용량 — 상한과 실측)` · `§10.1(폰트 · 글자 단계 · 최소 글자)`
    - [`design-roadmap.md`](../../planning/design-roadmap.md): `§4.1(마법 이펙트)`

### 2-2. 대안 비교

| 대안 | 내용 | 장단점 | 판정 |
|---|---|---|---|
| **안 A (채택):** 실험실 10파일 주석 정리(`문서명 §번호(항목명)` 통일) + `tests/docs/` 주석 회귀 가드 신설 | 계획 참조 19곳을 자기완결 설명·정본 포인터로 교체하고, 기존 정본 절 번호 4곳에도 항목명을 보충해 실험실 14개 파일 전체를 `문서명 §번호(항목명)` 규격으로 통일하며, TypeScript 스캐너 기반 가드 테스트 1파일을 추가한다 | 관심사가 실험실 주석 정리 하나로 닫히고, 주석만 읽어도 참조 절의 주제를 바로 파악할 수 있으며, `qa-setup` RED→GREEN 흐름으로 항목명 누락·계획 참조 재유입을 영구 차단한다 | **채택** |
| **안 B:** `FontProbe.ts` 등 기존 정본 참조 4곳 제외(9파일만 수정) | 계획 참조 19곳만 제거하고 기존 `§8.5` · `§10.1`은 번호만 남긴다 | 실험실 내부에서조차 `문서명 §번호(항목명)` 규칙이 파일마다 갈려 가드 테스트에 예외 목록이 생기고 일관성이 깨진다 | 기각 |
| **안 C:** `MagicEffectGate.test.ts`까지 11파일 포함 | 실험실 프로덕션 코드에 더해 테스트 파일의 주석과 `describe` 라벨까지 수정한다 | 본편 테스트 7파일과 기준이 갈리고, 테스트 스위트 이름 변경이 주석 정리 PR에 섞인다 | 기각 |
| **안 D:** 실험실 + 게임 본편 일괄 진행 | `F155` 전체를 단일 PR로 처리한다 | 변경 파일이 17개 이상으로 작은 PR 상한을 크게 초과하고 리뷰 밀도가 떨어진다 | 기각 |

### 2-3. 경계 조건 · 불변식 · 엔진/보안 점검

- **구문·동작 불변식:** TypeScript 어휘 스캐너(`ts.createScanner`)로 주석 토큰(`SingleLineCommentTrivia` · `MultiLineCommentTrivia`)만 떼어 냈을 때, 수정 전후의 비주석 토큰 스트림이 10개 파일 모두 완전히 동일해야 한다.
- **런타임 문자열·정본 참조 오탐 방지:** 회귀 가드 테스트는 원본 파일 텍스트에 정규식을 바로 돌리지 않고 TypeScript 스캐너로 **주석 토큰 내부 텍스트만** 검사한다. 따라서 `VfxRecipeLogic.ts`의 `LAB_REF` · `FONT_LAB_REF` 같은 문자열 리터럴은 절대 오탐하지 않으며, 항목명이 병기된 정본 포인터(`` `art-asset-spec.md` §7.2(제작 규격) `` 등)는 정상 통과한다.
- **수명주기 · 씬 · 프리팹 · `.meta`:** 컴포넌트 수명주기, 이벤트·타이머 해제, 풀 재사용, `@property` 직렬화, `.scene`/`.prefab`/`.meta` 파일에는 변경이 없다. 다만 `game/**` 파일을 수정하므로 [`qa-setup.md`](../workflow/qa-setup.md) 규칙에 따라 `skip-qa`를 쓰지 않고 `docs/qa/f155a-strip-lab-plan-refs-test.md`를 작성한다.
- **보안·신뢰 경계:** 외부 입력·저장·네트워크·자동화 스크립트(`.claude/**`)를 수정하지 않으므로 `CSO_PATHS` 비대상이다.

---

## 3. 구현 상세 사양

### 3-1. `components/lab/` 주석 정리 (6개 파일 · 12곳)

> **쉬운 풀이:** 실험실 화면과 이펙트 생성을 담당하는 컴포넌트 6개 파일에서 과거 계획 문서 링크를 지우고, 지금 코드 구조(`LabPort` · `LabBootstrap` · `compareColumns`)와 `문서명 §번호(항목명)` 형식의 정본 설명만 남긴다. 게임 화면이나 동작은 전혀 바뀌지 않는다.

| 파일 | 위치 | 기존 주석 참조 | 변경 방향 |
|---|---|---|---|
| `components/lab/FontProbe.ts` | L83, L100, L136 | `` `art-asset-spec.md` §8.5 ``, `§10.1`(2곳) | L83에 `(UI 몫과 폰트 용량 — 상한과 실측)`, L100·L136에 `(폰트 · 글자 단계 · 최소 글자)`를 병기한다(L136은 괄호 중첩을 피해 `` `art-asset-spec.md` §10.1(폰트 · 글자 단계 · 최소 글자)의 두 판정 조건에서 ``로 다듬는다) |
| `components/lab/LabVfxSink.ts` | L33–34 | `계획 2026-10-12-magic-effect-gate-plan.md §4의 IVfxSink 중 팩토리 구현` | 계획 참조와 옛 이름 `IVfxSink`를 지우고, 현재 포트 계약 `ILabVfxSink` 팩토리 구현이며 실험 판에서만 `LabBootstrap`을 통해 부착된다고 적는다 |
| `components/lab/StatusVfxOverlay.ts` | L22 | `(계획 2026-10-12-magic-effect-gate-plan.md §4)` | 계획 참조를 제거하고 「방식 바(적에게 붙는 상태 표시)를 한 곳에서 관리하는 시스템이다.」로 정리한다(아래 두 문단에 이미 `StatusLayer` · `lateUpdate` 근거가 완결되어 있다) |
| `components/lab/VfxCompareBoard.ts` | L117, L123 | `(계획 2026-10-12-magic-effect-gate-plan.md §4 · §8)`, `(계획 §7.2)` | 두 계획 참조를 제거한다. L122–123 열 설명에 현재 `compareColumns` 동작대로 마의 거쳐 가는 적 수(`3 · 5 · 8`)를 보충하고, 셋째 단계는 `compareThirdStep`(기본 10, 가 · 바는 최대 동시 겹침 수)을 직접 가리킨다 |
| `components/lab/VfxFactory.ts` | L78, L80, L82 | `(계획 2026-10-12-magic-effect-gate-plan.md §4)`, `(§3 d2 — 실제 그림 연결은 생산 슬라이스)`, `(§10 2-나)` | 계획 참조 3곳을 모두 제거한다. 기본 임시 그림 넷(`SHAPE_ORDER`, 각 64×64px — `` `art-asset-spec.md` §7.2(제작 규격) ``)을 캔버스에 직접 그려 에셋 파일과 `.meta`를 만들지 않으며, `frost`만 처음 쓸 때 256px 셋을 따로 그린다고 적고, 드로우콜 실측 근거로 `` `art-asset-spec.md` §8.4(마법 이펙트 몫 — 실측) ``을 가리킨다 |
| `components/lab/VfxLab.ts` | L128, L143 | `(계획 §6.6)`, `(계획 2026-10-12-magic-effect-gate-plan.md §4 · §5 · §6)` | L128은 합친 회차 실패 시 원인 방식을 가르는 셋째 기준(`attributionOrder`)으로 적는다. L143은 역할(비교판 · 측정 모드 운전과 HUD · 오류 상자)을 직접 적고, 현재 부착 경로(`SpellCaster`의 `mountCaster` 호출을 받아 `LabBootstrap`이 부착)와 일치시킨다 |

### 3-2. `logic/lab/` 주석 정리 (4개 파일 · 11곳)

> **쉬운 풀이:** 프레임 통계·시간표·노드 풀·레시피 계산을 담당하는 실험실 순수 로직 4개 파일에서 계획 문서 참조 10곳을 없애고, 정본 절은 모두 `문서명 §번호(항목명)` 형식으로 맞추며(기존 `§8.5` 1곳 포함) 수치 계산식을 주석 안에 직접 적어 코드만 봐도 숫자 출처를 알 수 있게 만든다.

| 파일 | 위치 | 기존 주석 참조 | 변경 방향 |
|---|---|---|---|
| `logic/lab/FrameStatsLogic.ts` | L58, L161, L191 | `(계획 2026-10-12-magic-effect-gate-plan.md §6.4)`, `` `art-asset-spec.md` §8.5 ``, `(계획 §6.6)` | L58은 이펙트 몫 통과 문턱 조건(적 200마리 · 최대 강화 · 1920×1080 기준)과 정본 `` `docs/planning/design-roadmap.md` §4.1(마법 이펙트) ``을 가리키고 낡은 「측정 전이라…」 표현을 「기준 제안값」으로 정리한다. L161은 `` `art-asset-spec.md` §8.5(UI 몫과 폰트 용량 — 상한과 실측) ``으로 항목명을 병기한다. L191은 `(계획 §6.6)`을 지우고 「원인 방식 후보 순서를 매긴다」로 다듬는다 |
| `logic/lab/MeasureScheduleLogic.ts` | L64 | `(계획 2026-10-12-magic-effect-gate-plan.md §6.3)` | 계획 참조를 지우고 적 수마다 채우기 구간 뒤 10초짜리 끔 · 켬 블록을 세 번씩 번갈아 돈다(`BLOCK_ORDER`)는 시간표 요약을 직접 적는다 |
| `logic/lab/NodeFactoryPool.ts` | L14 | `(계획 2026-10-12-magic-effect-gate-plan.md §4)` | 계획 참조를 제거하고 「코드로 조립하는 이펙트 노드의 얇은 풀이다.」로 정리한다(아래 두 문단이 이미 `PoolManager` 분리 이유와 `cc` 비의존 구조를 설명한다) |
| `logic/lab/VfxRecipeLogic.ts` | L7, L449, L452, L456, L647, L712 | `§8.1`(2곳), `§7.2`(2곳), `§7.1`(2곳) | L7 · L647은 `` `art-direction.md` §3.1(카테고리별 제작 방식) ``을 가리킨다. L449는 `spells.json` 쿨다운과 최대 강화 발사체 수(기본 1 + 개별 4 + 분류 4)를 직접 적는다. L452는 적끼리 밀어내기가 없어 한 점에 포개질 수 있으므로 `concurrentStatusCount` 합(아이스 미사일 슬로우 `12.9×0.9×2 ≈ 23.1` + 라이트닝 볼트 정지 `25.7×0.25×0.6 ≈ 3.9` → 약 `27`)을 위 끝으로 쓴다고 계산 근거를 직접 적는다. L456 · L712는 계획 절 번호를 제거하고 자기완결 문장으로 정리한다 |

### 3-3. 회귀 가드 테스트 `tests/docs/F155aStripLabPlanRefs.test.ts` (신규)

> **쉬운 풀이:** 실험실 코드 파일의 주석만 골라 읽어 과거 계획 문서 참조나 항목명 없는 절 번호(`§4` · `§7.2` 등)를 다시 적어 넣으면 테스트가 즉시 실패하도록 막는 자동 안전망을 추가한다.

- **파일 위치:** `tests/docs/F155aStripLabPlanRefs.test.ts` (`toPascal('f155a-strip-lab-plan-refs')` 규약 일치, `tests/docs/` 영역 배치로 `tests/game/` 경계 보존).
- **주석 추출 방식:** `typescript` 패키지의 `ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source)`로 소스 전체를 순회하며 `SingleLineCommentTrivia` · `MultiLineCommentTrivia` 토큰만 수집한다(줄 번호는 `ts.createSourceFile`의 `getLineAndCharacterOfPosition`으로 계산).
- **금지 항목 4종 (주석 토큰 내부만 검사):**
  1. **세션 계획 파일명 참조:** `/\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+-plan\.md\b/i`
  2. **결정 기록 디렉터리 경로 참조:** `/\b(?:sessions|decisions)\//i`
  3. **계획 · 플랜 · 설계 문서 지칭 참조:** `/(?:계획|플랜|설계\s*doc)\s*(?:§|\()/i` 및 `/\b(?:계획|플랜)\b[^\n]{0,20}§/`
  4. **항목명 또는 소속 정본 문서명이 빠진 절 번호 단독 표기 (`§4` · `§6.3` · `§6.4` · `§6.6` · `§7.1` · `§7.2` · `` `art-asset-spec.md` §7.2 `` 형태 금지):** 주석 토큰 안의 모든 절 번호(`/§\s*\d+(?:\.\d+)*/g`)에 대해 아래 두 조건을 모두 충족할 때만 통과시키며, 하나라도 빠지면 위반으로 검출한다.
     - **조건 ① 소속 정본 문서명 인접:** JSDoc 줄 접두(`*`)를 공백으로 정규화한 직전 인접 문맥에 정본 `.md` 파일명(`*-plan.md` · `sessions/` · `decisions/` · `docs/qa/` 제외; `·` · `,` · `/` · `~` · `및`으로 이어진 복수 절 나열 `` `art-asset-spec.md` §7.2(제작 규격) · §8.4(마법 이펙트 몫 — 실측) `` 포함)이 있어야 한다.
     - **조건 ② 괄호 항목명 병기:** 절 번호 바로 뒤에 괄호로 비어 있지 않은 항목명(`/^\s*\([^()\n]{2,}\)/`)이 붙어야 한다(예: `§7.2(제작 규격)`). 항목명 없이 번호만 적은 `(§4)` · `(§6.3)` · `(§6.4)` · `(§6.6)` · `(§7.1)` · `(§7.2)` · `(§3 d2)` · `(§10 2-나)` · `` `art-asset-spec.md` §7.2 ``와 산문 별칭만 붙은 `(사양서 §7.2)`를 모두 차단한다.
- **테스트 구성:**
  1. **순수 판정기 단위 테스트:** 위 4종 금지 항목(세션 계획 파일명, `sessions/` 경로, `계획 §7.2`, 번호만 단독 표기한 `§4` · `§6.3` · `§6.4` · `§6.6` · `§7.1` · `§7.2` · `§3 d2` · `§10 2-나`, 정본 문서명은 있지만 항목명이 빠진 `` `art-asset-spec.md` §7.2 ``, 앞 문단에만 정본 `.md`가 있고 뒤 문단에 단독 `§`가 나오는 경계 케이스)을 모두 검출하고, 항목명이 병기된 정본 참조(`` `art-asset-spec.md` §7.2(제작 규격) `` · `` `art-asset-spec.md` §7.2(제작 규격) · §8.4(마법 이펙트 몫 — 실측) `` · 줄바꿈 뒤 `§4.1(마법 이펙트)` · `` `art-direction.md` §3.1(카테고리별 제작 방식) ``), 관측 날짜 메모(`2026-10-14 웹 빌드에서 확인`), 일반 단어(`발사 계획`), 코드 내 문자열 리터럴(`const LAB_REF = 'docs/qa/...'`)은 통과시킴을 검증한다.
  2. **실물 실험실 가드 테스트:** `game/assets/scripts/components/lab/`과 `game/assets/scripts/logic/lab/` 아래 모든 `.ts` 파일(현재 14개)에 위반 주석이 0건임을 단언한다. 실패 시 `상대경로:줄번호 — 위반 항목명: 위반 구문` 목록을 출력한다.

---

## 4. 단계별 실행 및 검증 계획

1. **`qa-setup`:**
   - `docs/qa/f155a-strip-lab-plan-refs-test.md` 작성(Impact Map 10개 파일 · 씬/프리팹/에디터 연결 변경 없음 명시 · 자동 검증 섹션 · 비주석 토큰 불변 확인 항목).
   - `tests/docs/F155aStripLabPlanRefs.test.ts` 작성 후 `pnpm exec vitest run tests/docs/F155aStripLabPlanRefs.test.ts --reporter=dot` 및 `pnpm wf ready-impl`로 10개 파일 23곳 검출에 의한 의도된 RED 실패 확인.
2. **`implementation`:**
   - §3-1 · §3-2 명세대로 실험실 10개 파일 주석 23곳 수정(실행 코드 0줄 변경).
   - 수정 전후 10개 파일의 비주석 TypeScript 토큰 스트림이 100% 동일함을 확인.
   - `node .claude/workflow.mjs canon-skip "정본 명세 변경 없음(기존 docs-references.md §2 규칙을 실험실 코드 주석에 적용)"` 기록.
   - `F155aStripLabPlanRefs.test.ts` · `MagicEffectGate.test.ts` · `UiFontProbe.test.ts` · `F153bLabBoundaryCaster.test.ts` GREEN 확인.
3. **`verification`:**
   - `pnpm wf start-verification`으로 전체 검증(`biome` · `tsc` · 전체 `vitest`)과 `check-links` 통과 확인.
   - QA 문서 자동 검증 절에 실제 통과 수치와 근거를 확정 기록하고 `check-qa` 통과 확인.
   - 확정된 독립 코드 리뷰어 `gemini`(`Gemini Neon (High)` 독립 서브에이전트) 실행 → `docs/qa/f155a-strip-lab-plan-refs-review-issues.md` 기록 → `pass review` 통과 → Draft PR 생성.
4. **`user-verification` · `pr-ready`:**
   - 사용자 확인 및 `PR승인` 후 `pr-ready`에서 본 계획 문서 상태를 「완료」로 확정하고, [`next-up.md`](../next-up.md) §0(연속 후속)에 `F155b`(게임 본편 주석 계획 참조 제거 + 주석 가드 전역 확장)를 등재하면서 §1(지금 추천 작업)의 `F155` 행을 제거한다(`F155` 완료 아카이브 이관은 `F155b` 완료 시 수행).
   - Draft 해제 · 스쿼시 머지 · `gbrain-sync` · `pr-done`으로 마무리한다.
