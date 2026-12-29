# F186b1 성장·경제·스냅샷·보조 4종 순수 코어 코드 리뷰 이슈

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `high`)
- **리뷰 커밋:** `1813d42f0fc85be22f805fad4c80b3b310c80855..3af5f1d39881bbd6d3b6e6b1a6b8273ad34d405b`
- **최종 판정:** 1차 `No` → 2차 `With fixes` → 3차 `Yes` → 4차 `Yes` → 5차 `Yes` (Critical 0 · Important 0 · Minor 0 신규, M3 완전 해소)

---

## 1차 리뷰 (`1813d42..48e8c4a`)

### Critical

- **[x] C1 — 수정됨** — `buildSaveSpellCatalog`가 잘못된 `subUpgrades` 구조를 통과시켜 정상 세이브 초기화를 유발할 수 있음
  - 위치: `game/assets/scripts/logic/spell/GrowthStatLogic.ts:361-404`
  - 내용: `spell` 객체 구조와 `Array.isArray(spell.subUpgrades)` 및 빈 배열(`[]`)을 순회 전에 검증하지 않아 `{}`·`[]`는 정상 카탈로그처럼 통과하고 `null`은 `TypeError`를 던진다.
  - 수정 방향: `spells`·각 `spell` 구조·`Array.isArray(spell.subUpgrades)`·`length > 0`을 순회 전에 검증해 `invalid_sub_upgrade` 등으로 전체 실패를 반환하고 회귀 테스트를 추가한다.

### Important

- **[x] I1 — 수정됨** — `mana_shield`의 80% 가동률 상한 초과 가능
  - 위치: `game/assets/scripts/logic/spell/GrowthStatLogic.ts:517-525`, `tests/game/spell/GrowthStatLogic.test.ts:777-797`
  - 내용: `maxUptimeRatio`를 `1`까지 허용해 설정값이 `0.8`을 넘으면 유지 시간이 `fixedCooldownSec * 0.8`을 초과할 수 있다.
  - 수정 방향: `MANA_SHIELD_MAX_UPTIME_CAP = 0.8`을 절대 상한으로 적용하고 `0.95`·`1`·`1.5` 회귀 테스트를 추가한다.

- **[x] I2 — 수정됨** — `canBuyZoneCompression`이 잘못된 `zoneId`와 구역-보스 불일치를 승인함
  - 위치: `game/assets/scripts/logic/spell/GrowthStatLogic.ts:250-274`
  - 내용: 빈 문자열·`__proto__`·미등록 구역 `'2'`를 Lv.0으로 간주해 구매를 승인하며 구역-보스 대응을 검증하지 않는다.
  - 수정 방향: 유효하지 않은 `zoneId`를 즉시 거부(`invalid_zone`)하고 `zoneBossIds` 매핑으로 구역별 보스를 대조한다. 미등록 구역·타 구역 보스 조합 회귀 테스트를 추가한다.

- **[x] I3 — 수정됨** — `sages_eye` 내부 쿨다운에 `NaN` 전파
  - 위치: `game/assets/scripts/logic/spell/GrowthStatLogic.ts:542-545`
  - 내용: `baseInternalCooldownSec`·`internalCooldownDeltaPerLvSec` 유한성 검사가 없어 `NaN`/`Infinity` 입력 시 `Math.max(MIN_COOLDOWN_SEC, ...)` 결과가 `NaN`이 된다.
  - 수정 방향: 음수 감소량은 허용하되 입력과 결과의 유한성을 검사해 비정상 입력 시 `MIN_COOLDOWN_SEC`로 안전하게 방어하고 회귀 테스트를 추가한다.

### Minor

- **[x] M1 — 수정됨** — 보조 마법 교차 레벨 검증 제한적
  - 위치: `tests/game/spell/GrowthStatLogic.test.ts:953-986`
  - 사유: 필수 수정과 같은 테스트 파일을 수정하므로 `sages_eye`·`mana_shield`에 `(0, 5)`·`(5, 0)` 교차 레벨 단언을 함께 보강한다.

- **[x] M2 — 수정됨** — `docs/planning/mvp-rewards-save.md` §5의 `F186b` 표기 잔존
  - 위치: `docs/planning/mvp-rewards-save.md:162,213`
  - 사유: §6 분할 표와 일관되도록 명백한 담당 슬라이스 표기 불일치를 함께 정리한다.

- **[x] M3 — 완전 해소됨 (4·5차 리팩토링)** — 파일 크기 800줄 경고선 초과
  - 위치: `GrowthStatLogic.ts` (987줄 → 4개 모듈 분리), `GrowthStatLogic.test.ts` (1,160줄 → 공용 fixture + 3개 테스트 분리)
  - 사유: 4차 커밋(`43ab488`)에서 프로덕션 4개 모듈(`GrowthValidationLogic.ts`·`EconomyLogic.ts`·`SupportSpellLogic.ts`·`GrowthStatLogic.ts`)로 분리하고, 5차 커밋(`3af5f1d`)에서 테스트 4개 파일(`growthTestFixtures.ts`·`EconomyLogic.test.ts`·`GrowthStatLogic.test.ts`·`SupportSpellLogic.test.ts`)로 분리해 프로덕션·테스트 파일 모두 800줄 경고선 초과를 해소했다.

---

## 2차 재리뷰 (`48e8c4a..3063569`, 전체 범위 `1813d42..3063569`)

- 1차 지적 6건(C1·I1·I2·I3·M1·M2) 모두 해소 확인, M3 보류 유지.

### Important

- **[x] I4 — 수정됨** — `buildSaveSpellCatalog` 오류 메시지 생성에서 `String()` 변환 예외 가능
  - 위치: `game/assets/scripts/logic/spell/GrowthStatLogic.ts:404,418,437`
  - 내용: 검증되지 않은 `id`·`memorizeCost`·`subKey`에 `{ toString: null }` 객체가 들어오면 `String()` 변환 중 `TypeError`가 발생해 실패 반환 계약이 깨진다.
  - 수정 내용: 미검증 값의 `String()` 변환을 제거하고 항목 인덱스(`index`)와 검증된 ID만으로 진단 메시지를 구성했으며, 세 필드 각각에 `{ toString: null }` 회귀 테스트를 추가했다.

---

## 3차 재리뷰 (`3063569..cfa88b6`)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **결과:** I4 완전 해소 확인(`id`·`memorizeCost`·`subKey` 모두 `TypeError` → 지정 실패 코드 반환, 정상 입력 성공 유지). Critical 0 · Important 0 · Minor 0.
- **기존 보류:** M3(파일 크기 800줄 경고선 초과 — `F186b2` 확장 시 분할 검토).
- **판정:** `Ready to merge: Yes`.

---

## 4차 재리뷰 (`2291f3b..43ab488` — 모듈 분리 리팩토링)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **검토 범위:** `GrowthValidationLogic.ts`·`EconomyLogic.ts`·`SupportSpellLogic.ts` 신설, `GrowthStatLogic.ts` 분리, `GrowthStatLogic.test.ts` import 경로 갱신 (5개 파일, +653 / -593)
- **결과:** Critical 0 · Important 0 · Minor 0. TypeScript AST 대조로 분리 전후 선언 54개(함수 37, 변수·상수 15, 타입 2) 모두 보존, 순환 의존성 0건, 검증·주석·JSDoc 보존, 테스트 단언 변경 0건, `.meta` 조기 커밋/UUID 교체 0건, `git diff --check`·strict 타입 검사 통과.
- **M3 상태:** 프로덕션 파일 4개 모듈 분리 완료로 해소.
- **판정:** `Ready to merge: Yes`.

---

## 5차 재리뷰 (`eb3d002..3af5f1d` — 테스트 파일 분리 리팩토링)

- **리뷰어:** `gpt` (`codex exec`, `gpt-6.3-astra`, `medium`)
- **검토 범위:** `growthTestFixtures.ts`·`EconomyLogic.test.ts`·`SupportSpellLogic.test.ts` 신설, `GrowthStatLogic.test.ts` 분리 (4개 파일, +931 / -913)
- **결과:** Critical 0 · Important 0 · Minor 0. 줄 단위 대조로 `describe` 5개, 테스트 케이스 29건(Economy 16, GrowthStat 8, SupportSpell 5), `expect` 호출 173개, fixture 6개 모두 보존, `vitest.config.ts` 수집 규칙 일치, `.meta` 변경 0건, `git diff --check` 통과.
- **M3 상태:** 프로덕션·테스트 파일 모두 800줄 경고선 아래로 완전 해소.
- **판정:** `Ready to merge: Yes`.
