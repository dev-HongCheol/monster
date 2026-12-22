# F153b 실험실 코드 분리 완결 — 코드 리뷰 이슈

- **브랜치:** `feat/f153b-lab-boundary-caster`
- **리뷰어:** `gemini` (2차 재리뷰, `inherit`) / `gpt` (1차 리뷰, `codex exec`, `gpt-6.3-astra`)
- **검토 범위:** `c9d6e46a8069d8d6e783cd9ca9359e1b1ff2eda0..b465e0fa2e7f73c4a2f1243f2b4ef4e5841d5a8b`
- **최신 리뷰 커밋:** `b465e0fa2e7f73c4a2f1243f2b4ef4e5841d5a8b`

---

## 1차 리뷰 (커밋 `6e0e0b35`)

### 검토 요약

- 변경 파일 16개 전체 검토 완료 (989줄 추가, 144줄 삭제). 계획서, 정본, QA 문서, 게임 코드 9개, 테스트 3개, `.meta` 1개를 확인했다.
- 제외 대상(`pnpm-lock.yaml`·바이너리·이미지·모델 에셋)은 변경이 없다.
- **`.meta` 확인:** `LabRuntime.ts.meta`는 원본과 1:1 이동(rename)되었으며 양쪽 커밋의 본문과 최상위 UUID(`6e30cbd7-e52f-421b-b3d3-9406fccde58e`)가 동일하다. 중복 UUID와 신규 `.meta` 조기 커밋 정황이 없다.
- **독립 검증:** 게임·테스트 전체 타입 검사 통과, 관련 Vitest 4개 파일 **264/264 통과**, `git diff --check` 통과. Cocos 인게임 검증은 미실시 상태다.
- **강점:**
  - `SpellCaster.ts:184–207` — 시작 마법 결정, 강화 시드 적용, 실험실 컴포넌트 부착 순서를 유지하며 직접 참조 7건을 제거했고, 기존 오브를 원래 풀에 반납한 뒤 싱크를 교체한다.
  - `LabRuntime.ts:193–200, 208–235` — 비동기 세대 번호 검사를 유지하면서 일반 게임·실험실 재진입 모두에서 이전 `liveCounts` 클로저를 비우고 HUD 핸들 소유권을 보존한다.
  - `LabRuntime.ts:278–297` — 오류 차단, 폰트 판정, 측정, 비교판 분기를 기존 동작과 일치시켰고 비교판의 방식별 레시피 필터링과 `ba` 상태 표시 전달도 정확하다.
  - `SpellCaster.ts:484–489` — 오브 풀을 사용할 때마다 조회해 비교판에서 지연 생성되는 풀을 정상 사용한다.
  - `F153bLabBoundaryCaster.test.ts:390–451` — 이전 경로 제거, 포트 외부 의존성 부재, 본편 전체 직접 참조 금지, 본편 7개 파일 포트 경유를 자동 검증한다.
- **종합 판정:** `Yes` (Ready to merge: Yes — Critical 0건, Important 0건, Minor 3건).

### 이슈 목록

#### Critical

이슈 없음. 검토 범위에서 기능 손상, 에셋 참조 손상, 보안 결함은 발견되지 않았다.

#### Important

이슈 없음. 승인된 계획의 핵심 요구사항 누락이나 실제 오작동으로 이어지는 변경은 발견되지 않았다.

#### Minor

1. **M-1 (`수정됨 — 문서`) — 비교판 수동 QA의 조작법과 기대 결과가 실제 동작과 다름**
   - **위치:** `docs/qa/f153b-lab-boundary-caster-test.md:64`
   - **문제:** 후보를 클릭해 교체하면 즉시 반영된다고 적었으나, 실제 후보 선택은 `Tab`·`Shift+Tab`이며(`VfxLab.ts:891–893`), 이미 떠 있는 오브는 반납 후 다음 시전에 새 모습이 적용된다(`LabVfxSink.ts:104–115`).
   - **조치:** QA 문서의 비교판 항목을 `Tab`·`Shift+Tab` 조작법과 `na` 다음 시전 반영·`ba` 상태 표시 교체 설명으로 수정했다(코드 무변경).

2. **M-2 (`보류`) — 활성 실험실의 기본 부하(`load=base`) 시드 생략 분기 검증 누락**
   - **위치:** `tests/game/shared/F153bLabBoundaryCaster.test.ts:246–317`
   - **문제:** 일반 게임·오류 차단 시 시드 생략과 `load=max` 적용은 검증하지만, 정상 실험실의 `load=base` 생략 동작은 직접 검증하지 않는다.
   - **보류 사유:** 병합 차단 사유가 아닌 저영향 테스트 보강 제안으로, 본 PR 범위를 넘어 추가 재리뷰 없이 완료하기 위해 보류한다.

3. **M-3 (`보류`) — 엔진 어댑터의 이중 타입 단언으로 계약 변경 감지가 약해짐**
   - **위치:** `game/assets/scripts/components/lab/LabBootstrap.ts:34–56`
   - **문제:** 호스트 구조를 중복 선언하고 `sink as unknown as ILabVfxSink<TNode>`로 반환해 향후 메서드 변경 시 컴파일러 감지가 약해질 수 있다.
   - **보류 사유:** 현재 `LabVfxSink`는 `ILabVfxSink<Node>`를 구조적으로 충족하며 런타임 결함이 없는 개선 제안이므로 이번 PR에서는 보류한다.

### 정책 · 설계 의견

없음.

### 미검증 항목 · 잔여 위험 · 되돌리기

- **미검증 항목:** Cocos Creator 에디터에서의 스크립트 컴파일, `LabRuntime.ts.meta` 이동 후 UUID 충돌 여부, 프리뷰 브라우저 인게임 수동 QA 9개 항목(`docs/qa/f153b-lab-boundary-caster-test.md`).
- **잔여 위험:** 없음(본편 코드는 `LabPort` 경유로 동일 로직을 수행하며, 공개 빌드에서 실험실 폴더를 실제 제외하는 작업은 후속 `F137` 범위다).
- **되돌리기 방법:** 스쿼시 머지 커밋을 `git revert`하면 `LabRuntime.ts`와 `.meta`가 원래 위치(`systems/`)로 돌아가고 `SpellCaster.ts`·`LabPort.ts`·정본이 함께 복구된다.

---

## 2차 재리뷰 (커밋 `b465e0fa`)

- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트, `inherit`) — 사용자가 GPT 재리뷰를 취소하고 Gemini 전환을 지시
- **검토 범위:** `51d83c4c12343b8f2475a7b798b5b01881c5cfb6..b465e0fa2e7f73c4a2f1243f2b4ef4e5841d5a8b` (커밋 1건, 3개 파일, `+18 / -1`)

### 검토 요약

- `ILabCasterAdapter` 메서드 3개(`LabRuntime.ts:45–50`), `createCocosLabCasterAdapter` 반환 메서드 3개(`LabBootstrap.ts:17–36`), `createLabBridge` 반환 멤버 11개(`LabRuntime.ts:211–291`)에 추가된 한 줄 JSDoc 주석과 `docs/qa/f153b-lab-boundary-caster-test.md` 통과 근거 갱신을 전수 확인했다.
- 실행 코드·타입·`.meta`·씬·프리팹 변경은 없으며, 기존 주석 손상이나 미정의 이름 참조도 없다.
- **검증 근거:** 2026-12-22 `pnpm wf start-verification` 통과 — `biome` 통과(1,001ms), `typecheck` full 통과(4,308ms), `vitest` 파일 62개 2,159/2,159 통과(실패 0 · 스킵 0).
- **종합 판정:** `Yes` (Ready to merge: Yes — Critical 0건, Important 0건, Minor 4건).

### 이슈 목록

#### Critical

이슈 없음.

#### Important

이슈 없음.

#### Minor

1. **M-4 (`보류`) — `LabBootstrap.ts:36` `mountVfxSink` 주석의 `StatusVfxOverlay` 부착 조건 생략**
   - **문제:** `host.bulletParent.parent`가 있을 때만 `StatusVfxOverlay`를 추가 부착하는 세부 조건이 생략됨.
   - **보류 사유:** 주석 표현의 미세한 정밀성 권고로 병합 차단 사유가 아니므로 보류한다.

2. **M-5 (`보류`) — `LabRuntime.ts:247` `pickSpawnPoint` 주석의 `null` 반환 계약 및 폰트 판정 분기 생략**
   - **문제:** 비실험 판일 때 `null` 반환 계약과 폰트 판정 모드의 `ctx.viewHalfW/H` 분기가 생략됨(`LabPort.ts:87–91`에는 `null` 반환 명시).
   - **보류 사유:** 병합 차단 사유가 아닌 저영향 표현 개선 제안이므로 보류한다.

3. **M-6 (`보류`) — `LabRuntime.ts:273` `isVfxOff` 주석의 적용 범위 표현**
   - **문제:** UI 몫 측정의 모든 단계에서도 `vfxOff`가 참이므로 "현재 블록"이라는 표현이 약간 좁게 읽힐 수 있음.
   - **보류 사유:** 병합 차단 사유가 아닌 저영향 표현 개선 제안이므로 보류한다.

4. **M-7 (`보류`) — `LabRuntime.ts:47` `ILabCasterAdapter.mountVfxLab` 주석의 오류 상자 용도 생략**
   - **문제:** URL·레시피 오류 차단 시 오류 상자 표시용으로도 `VfxLab`이 부착되는 점이 한 줄 요약에서 생략됨.
   - **보류 사유:** 병합 차단 사유가 아닌 저영향 표현 개선 제안이므로 보류한다.

### 정책 · 설계 의견

없음.
