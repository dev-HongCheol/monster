# 04. 버그 · 예외 · 경계 조건 · 방어 전략 (`04-failure-and-recovery.md`)

> 문서 연결: 이전 `03-architecture-and-why.md`(설계 결정과 이유) → 현재 문서(`04-failure-and-recovery.md`: 실패 모드·예외·알려진 한계) → 다음 `05-module-guide.md`(호출 트리와 독해 지도).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치; 미머지 참조: `feat/f186a1-save-core-defense@e1c9efb`)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 실제로 막아 둔 런타임 함정과 방어선

| 실패 상황 | 왜 위험한가 | 현재 코드의 방어 / 복구 방법 | 관련 파일 |
|---|---|---|---|
| **비동기 로드 중 씬 재시작 → 죽은 컴포넌트 콜백 발화** | `DataManager.instance`가 `null`이 아니라 **새 씬의 인스턴스**가 되어 옵셔널 체이닝으로 안 걸러짐 | `DataManager.onDestroy()`에서 `_onReadyCallbacks = []` 초기화 **+** 모든 소비처 콜백 첫 줄에 `if (!this.isValid) return;` 이중 가드 | `DataManager.ts`, `GameManager.ts`, `SpellCaster.ts`, `SpDropManager.ts`, `PlayerController.ts` |
| **씬 리로드 시 싱글톤 잔류 참조** | 파괴된 옛 컴포넌트 참조가 남아 다른 씬에서 호출됨 | `onDestroy()`에서 `if (Class.instance === this) Class.instance = null;` (정직한 nullable 타입 유지) | `systems/*.ts`, `SpellCaster.ts`, `CameraController.ts` |
| **풀 반환된 적이 `SpatialGrid`에 1프레임 잔류** | `isValid`는 "파괴 안 됨"일 뿐 "활성"이 아니라서, 발사체가 이미 죽어 풀로 돌아간 적에 맞고 증발 | `Projectile._checkEnemyHit()`와 `GameManager.collectTargetsInRadius()`에서 `!enemy?.isValid || !enemy.node.activeInHierarchy` 필터 | `Projectile.ts`, `GameManager.ts` |
| **이중 풀 반환 / 이중 SP 흡수** | 콜백이 같은 프레임에 두 번 불리면 풀 장부가 깨지거나 SP가 2배 적립 | `Projectile._despawned`, `EnemyController._despawned`, `SpCrystalController._absorbed` 멱등 플래그로 1회만 처리 | `Projectile.ts`, `EnemyController.ts`, `SpCrystalController.ts` |
| **화면 크기 `NaN` / `0`으로 스폰 사각형 축소** | `NaN <= 0`이 `false`라 그냥 통과하면 적이 화면 한복판에서 스폰됨 | `if (!(viewHalfW > 0)) return;`처럼 비교를 뒤집어 `NaN`·음수·0을 한 번에 차단 | `EnemySpawner.ts`, `CameraController.ts` |
| **SP 결정 80개 초과 대량 처치** | 수백 개 노드가 쌓여 GC·드로콜 스파이크 발생 | `MAX_ACTIVE_SP_CRYSTALS = 80` 초과 시 `selectSpMergeTarget()`으로 기존 결정에 `mergeSp(value)` 제자리 병합 | `SpCrystalLogic.ts`, `SpDropManager.ts` |
| **30fps vs 60fps 자석 비행 거리 편차** | 대기 시간 `0.15s`가 끝나는 프레임에서 전체 `dt`를 이동에 쓰면 프레임률마다 이동량이 달라짐 | `const moveDt = safeAge < delay ? nextAge - delay : dt;`로 초과 시간만 이동 | `SpCrystalLogic.ts` |
| **방어력이 원 피해를 넘어 체력 회복 / 0피해 무적** | `rawDamage - totalDefense`가 음수나 0이 됨 | `applyDefense()`: 양수 피해의 최소 하한 `1`, `0` 이하·비유한 원 피해는 `0` *(정본 확정, `feat/f186a1@e1c9efb` 구현)* | `PlayerDamageLogic.ts` |
| **반쪽 부팅 (필수 매니저 누락)** | `_started`만 켜지고 웨이브가 안 오거나 드롭이 안 떨어지며 조용히 고장 | `GameManager._onDataReady()`가 필수 셋을 모두 확인한 뒤 실패 시 `console.error` + `_started` 미점등; `ResultController._checkWiring()`도 10개 프로퍼티 loud-fail | `GameManager.ts`, `ResultController.ts` |
| **약하고 긴 CC가 강한 CC를 연장** | 예전 단일 슬롯에서 0.6s 정지 뒤에 2s 슬로우가 맞으면 정지가 2s로 늘어남 | `ControlTimers` 4원소 튜플로 강도별(Slow/Stun/Freeze) 독립 타이머 운영, 매 순간 살아 있는 최강 강도 선택 | `StatusEffectLogic.ts` |
| **Cocos 웹 빌드 Babel loose 모드 `[...iterable]` 버그** | `MapIterator`를 `[...timers.keys()]`로 펼치면 런타임에서 깨짐 | `Array.from(this._timers.keys())` 사용 | `FireSchedulerLogic.ts` |
| **리사이즈/발사체마다 `new Size()` GC 발생** | `view.getVisibleSize()`는 호출마다 새 `Size` 객체를 할당 | `CameraController`가 리사이즈 이벤트 5종에서만 `_aspect`를 캐시 | `CameraController.ts` |
| **비활성 노드에 `PauseController` 부착** | `active = false` 노드는 `onLoad`가 안 돌아 ESC 입력을 영영 못 받음 | 항상 활성인 `PauseRoot`에 컨트롤러를 두고 자식 `pausePanel`만 토글; 전역 `input.off`만 `onDestroy`에서 해제 | `PauseController.ts` |
| **웹 캔버스 포커스 유실 시 입력 고정** | itch.io iframe 바깥 클릭/Tab 시 키 떼기 이벤트 유실 | `docs/development/spec/ops-build.md` §4에 대응 기준 정리(현재 중앙 고정형이라 이동 키는 없음) | `ops-build.md` |

---

## 2. 세이브 · 웹 배포에서 예상되는 실패와 방어 계약 (`mvp-rewards-save.md`)

아직 `main`에는 구현 전이나, 후속 `F186a1`/`F186a2`에서 아래 실패 모드를 방어하도록 정본이 잠겨 있다.

1. **`localStorage` `SecurityError` (사생활 보호·크로스 오리진 iframe 차단):**
   - 크래시하거나 조용히 버리지 않고 인메모리 세션으로 자동 폴백 + 경고 배너 표시(`F186a2` `StorageAdapter`).
2. **`localStorage` `QuotaExceededError` (용량 초과):**
   - 회복 가능 여부 추적 및 폴백·경고 처리(`F186a2`).
3. **손상된 JSON / 스키마 불일치:**
   - 원본 문자열을 `monster_save_v1_corrupt_backup` 키에 보존한 뒤 깨끗한 `SaveDataV1`로 초기화.
4. **악성 Import 문자열 (DoS · 프로토타입 오염):**
   - UTF-8 `64KiB`(`65536` B) 상한, 중첩 깊이 `32` 상한, `__proto__`·`constructor`·`prototype` 금지 키 차단(`SaveLogic.ts`).
5. **보상 정리 도중 새로고침 / 이중 정산 / 재추첨:**
   - `pendingBossDrops` 2단계 정산과 `lastCommittedRoundId` 멱등 가드로 보상 증발과 무한 재추첨을 모두 차단.
6. **카탈로그 미준비 상태에서 세이브를 손상으로 오판:**
   - `parseSaveData`가 `catalog_not_ready` 에러 코드를 손상과 분리해 반환.

---

## 3. 알려진 한계와 현재 과도기 이슈

- **`README.md` 노후화:** v0.1 기준 설명(`DeckManager.ts`, `MapManager.ts`, 한강 물 구역 등)이 남아 있어 신규 독자가 혼동할 수 있다.
- **적 근접 휘두르기(`melee_sweep`) 판정:** 접촉·적 발사체는 플레이어 AABB를 쓰지만 `melee_sweep`은 아직 플레이어 중심점 기준 부채꼴 판정이다(정본 `docs/development/spec/game-combat.md` §1, 백로그 `F66`).
- **결과 화면 과도기 수치:** `GameManager._snapshotResult()`가 `GameResult.level = 1`과 패시브 6개 필드 `0`을 임시 고정 기록한다(`F190`에서 개편 예정).
- **씬 직렬화 vs 코드 기본값:** `main.scene`의 `gameDuration: 900`과 `SpellCaster.startingSpellIds` 인스펙터 값은 코드 기본값보다 우선하거나(`startingSpellIds`) `player.json`이 덮어쓴다(`roundDurationSec: 600`). 인스펙터 값을 의식하지 않고 코드 기본값만 바꾸면 반영되지 않아 헷갈리기 쉽다.
- **파일 크기 경고선 초과 파일:** `code-conventions.md` 기준 800줄/40KiB를 넘는 파일이 일부 존재한다(`VfxRecipeLogic.ts` 1,402줄, `FontProbe.ts` 1,147줄, `VfxLab.ts` 1,034줄, `EnemyController.ts` 약 800줄, 그리고 미머지 `SaveLogic.ts` 1,478줄).
- **네트워크 동기화 없음:** 현재는 완전 싱글플레이 · 로컬 저장 기반이다. 멀티플레이나 클라우드 세이브 동기화는 범위 밖이다.
