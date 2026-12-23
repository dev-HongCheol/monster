# F153b 실험실 코드 분리 완결 — `SpellCaster` 포트 전환과 `LabRuntime` 이동 QA

- **브랜치:** `feat/f153b-lab-boundary-caster`
- **작성일:** 2026-12-22
- **계획 문서:** [`2026-12-22-f153b-lab-boundary-caster-plan.md`](../development/sessions/2026-12-22-f153b-lab-boundary-caster-plan.md)
- **목적:** `SpellCaster.ts`의 실험실 직접 참조 7건을 단일 포트(`LabPort`)로 전환하고 `systems/LabRuntime.ts`를 `logic/lab/LabRuntime.ts`로 옮긴 뒤, 일반 게임과 실험실 3종·오류 상자가 기존과 동일하게 동작하며 본편 전체의 실험실 직접 참조가 예외 없이 0건인지 확인한다.

---

## Impact Map — 변경 파일별 확인 범위

| 변경 파일 | 구분 | 확인 범위 |
|---|---|---|
| `game/assets/scripts/logic/shared/LabPort.ts` | 수정 | 외부 모듈 참조 0건 유지, `ILabNodePool`·`ILabVfxSink`·`ILabSpellRef`·`ILabEnhancementSeed`·`ILabCasterHost`와 메서드 4종(`isVfxOff`·`resolveStartingSpells`·`buildMaxLoadSeed`·`mountCaster`) 및 `NOOP_LAB_BRIDGE` 기본값 |
| `game/assets/scripts/logic/lab/LabRuntime.ts` (`.meta` 동반) | 이동·수정 | `systems/LabRuntime.ts`에서 `git mv` 이동(`.meta` UUID `6e30cbd7-e52f-421b-b3d3-9406fccde58e` 무변경), `MEASURE_SPELL_IDS` 이관, `createLabBridge(adapter?)` 완성, `resolveLab` 진입 시 `liveCounts = null` 초기화 |
| `game/assets/scripts/logic/lab/VfxRecipeLogic.ts` | 수정 | `maxLoadSeed` 매개변수를 구조 타입으로 일반화해 `ISpellData[]`와 `ILabSpellRef[]`를 단언 없이 수용 |
| `game/assets/scripts/components/lab/LabBootstrap.ts` | 수정 | `createCocosLabCasterAdapter()` 어댑터 구현(`instanceof Node`/`Prefab` 검증) 및 `createLabBridge` 등록, 미완 제약 주석 갱신 |
| `game/assets/scripts/components/lab/FontProbe.ts` | 수정 | `LabRuntime` import 경로 1줄 갱신 |
| `game/assets/scripts/components/lab/LabVfxSink.ts` | 수정 | `LabRuntime` import 경로 1줄 갱신 |
| `game/assets/scripts/components/lab/StatusVfxOverlay.ts` | 수정 | `LabRuntime` import 경로 1줄 갱신 |
| `game/assets/scripts/components/lab/VfxLab.ts` | 수정 | `LabRuntime` import 경로 1줄 갱신 |
| `game/assets/scripts/components/spell/SpellCaster.ts` | 수정 | 실험실 직접 참조 7건·`MEASURE_SPELL_IDS`·`_setupLabVfx()` 제거, `LabPort` 경유 3단계 초기화 및 `onDestroy()`의 `_labVfx = null` 정리 |
| `tests/game/shared/F153bLabBoundaryCaster.test.ts` | 신규 | `NOOP_LAB_BRIDGE` 신규 4종, `createLabBridge(adapter)` 전 분기, `liveCounts` 초기화, 예외 없는 전체 AST 경계 가드 |
| `tests/game/shared/F153aLabBoundaryCore.test.ts` | 수정 | `LabRuntime` 이동 경로·`createLabBridge` 명칭 반영, `TEMP_ALLOWED_LAB_IMPORTERS` 임시 예외 제거 |
| `tests/game/lab/UiFontProbe.test.ts` | 수정 | `LabRuntime` import 경로 1줄 갱신 |
| `docs/development/spec/code-conventions.md` | 수정 | 「폴더 구조」에서 `LabRuntime` 위치 갱신 및 본편 전체의 `LabPort` 단일 경계 완결 규칙 반영 |

---

## 씬/프리팹 변경 사항

이번 슬라이스는 씬(`.scene`)과 프리팹(`.prefab`)을 추가하거나 수정하지 않는다. `systems/LabRuntime.ts`와 짝 파일 `systems/LabRuntime.ts.meta`는 Cocos 에디터를 닫은 상태에서 `git mv`로 `logic/lab/`으로 함께 이동하며, `.meta` 내용은 변경하지 않는다. `logic/lab/`과 `logic/lab.meta`는 이미 존재하므로 새 `.meta` 파일 생성은 없다.

---

## 에디터 연결 체크리스트

추가하거나 변경하는 `@property` 연결과 신규 `.ts` 파일은 없다. 대신 이동한 모듈의 기존 `.meta` 파일이 그대로 유지되는지 확인한다.

- [ ] `game/assets/scripts/logic/lab/LabRuntime.ts.meta` — UUID `6e30cbd7-e52f-421b-b3d3-9406fccde58e`가 유지되고 에디터가 별도 `.meta`를 중복 생성하지 않음 확인
- [ ] `game/assets/scripts/systems/LabRuntime.ts` 및 `.meta` — 이전 위치에 잔여 파일이 없음 확인

---

## 자동 검증 체크리스트

> 통과 근거: 2026-12-22 재검증(2차, 팩토리 어댑터·브리지 JSDoc 보강) `pnpm wf start-verification` 통과 — `biome` 통과(1,001ms), `typecheck` full 통과(4,308ms), `vitest` 피처 11/11 · 전체 스위트 62개 파일 2,159/2,159 통과(실패 0 · 스킵 0, 23,567ms).

- [x] `tests/game/shared/F153bLabBoundaryCaster.test.ts` 통과 (`NOOP_LAB_BRIDGE` 신규 4종·`createLabBridge(adapter)` 전 분기·`liveCounts` 초기화·예외 없는 AST 경계 가드)
- [x] `tests/game/shared/F153aLabBoundaryCore.test.ts` 및 `tests/game/lab/UiFontProbe.test.ts` 통과 (이동 경로 및 임시 예외 제거 동기화)
- [x] 통합 검사 통과 (`pnpm wf start-verification` — Biome·전체 타입체크·전체 Vitest)

---

## 수동 테스트 체크리스트

Cocos Creator 에디터를 열어 스크립트 컴파일 오류가 없는지 확인한 뒤, 프리뷰 브라우저에서 아래 항목을 확인한다.

- [ ] **에디터 콘솔 및 자산 패널 확인:** 프로젝트 로드 및 `main.scene` 실행 시 `LabRuntime` 경로 오류, 누락 스크립트 경고, UUID 충돌 경고가 없다.
- [ ] **일반 게임(파라미터 없음):** 시작 마법이 인스펙터의 `startingSpellIds` 그대로 장착되고, 폭발·노바·궤도 오브·발사체 VFX가 기존 프리팹으로 정상 표시되며, 씬 재진입 시에도 오류 없이 동작한다.
- [ ] **이펙트 측정 모드(`?lab=measure`):** v1 마법 5종이 장착되고, 측정 시작 후 이펙트 켬·끔 블록에서 폭발·노바·오브·발사체와 HUD의 방출기·알갱이 수치(`liveCounts`)가 정상 전환·표시된다.
- [ ] **최대 부하 측정(`?lab=measure&load=max`):** 발사체 수 상한 시드가 적용되어 마법 다중 발사가 정상 동작한다.
- [ ] **UI 몫 측정 모드(`?lab=measure&off=ui&font=<stem>&weight=<굵기>`):** `font-probe.json`에 등록된 폰트·굵기로 열었을 때 이펙트가 꺼진 상태(`isVfxOff`)에서 HUD 켜기·끄기 및 라벨 갱신 양보가 정상 동작한다.
- [ ] **이펙트 비교판(`?lab=compare&method=ga` · `na` · `ba`):** 각 방식의 전용 마법만 더미 적에게 발사되고 오른쪽 격자 후보가 정상 렌더링된다. `Tab`·`Shift+Tab`으로 후보를 바꿀 때 `na`는 이미 떠 있는 오브가 반납된 뒤 다음 시전부터 새 모습이 반영되고, `ba`는 상태 표시 후보가 교체된다.
- [ ] **폰트 판정 화면(`?lab=font`):** v1 마법 5종이 기존 게임 프리팹 이펙트로 발사되며(`LabVfxSink` 미부착), 후보 폰트 열과 배경 적 200마리가 정상 렌더링된다.
- [ ] **오류 상자(`?lab=unknown`):** 마법 로드아웃이 기본값으로 유지되고 시작이 차단된 채 `VfxLab` 오류 상자만 표시된다.
- [ ] **실험실→일반 게임 재진입 확인:** 실험실 URL로 한 번 실행한 뒤 파라미터 없이 다시 `main.scene`으로 진입했을 때 이전 실험실의 `liveCounts`·`vfxOff`·모드 상태가 남지 않고 일반 게임이 정상 동작한다.
