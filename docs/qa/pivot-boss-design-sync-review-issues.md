# 코드·문서 리뷰 이슈 — `pivot-boss-design-sync`

- **브랜치:** `feat/pivot-boss-design-sync`
- **계획 문서:** [`2026-12-20-pivot-boss-design-sync-plan.md`](../development/sessions/2026-12-20-pivot-boss-design-sync-plan.md)
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **리뷰 커밋:** `d044e10..a65ca5c` (1차 `dba5b07` · 2차 재리뷰 `a65ca5c`, 2026-12-20)

---

## 1차 리뷰 (`d044e10..dba5b07`)

### 검토 범위

- 변경 파일 4개(문서 전용, `+128 / -10`): `docs/planning/pivot-roadmap.md`, `docs/development/backlog-implement.md`, `docs/development/backlog.md`, `docs/development/sessions/2026-12-20-pivot-boss-design-sync-plan.md`.
- `.meta` 변경 0건, 바이너리·에셋 변경 없음.
- 대조 확인: [`code-reviewer.md`](../development/templates/code-reviewer.md), [`docs-writing-style.md`](../development/spec/docs-writing-style.md), [`docs-references.md`](../development/spec/docs-references.md), `player.json`, `next-up.md`, `CameraController.ts`, `SpawnGeometry.ts`, `Projectile.ts`, `EnemyProjectile.ts`, `EnemySpawner.ts`, `SpellCaster.ts`.

### 강점

- 논의 메모의 `runDurationSec` 표기를 실제 `game/assets/resources/data/player.json`의 `roundDurationSec`으로 대조 교정해 `F173`과 계획 문서에 정확히 기록했다.
- `pivot-roadmap.md`에 `sessions/` 링크나 본문 이력 서사를 넣지 않았고, 반전된 구 규칙 2건을 최하단 `## 기각된 대안`에 링크 없이 날짜와 인과만 정리했다.
- `F173`~`F175`의 ID 중복이 없음을 전체 백로그에서 검증했고, `F167` 일반 전투 수동 조준 경계를 정본 3곳과 `backlog.md`에서 일관되게 맞췄다.

### Critical

- 이슈 없음.

### Important

1. **[수정됨] `F173` 및 계획 문서의 `런`·`라운드` 용어 혼용**
   - **위치:** `docs/development/backlog-implement.md` (`F173`), `docs/development/sessions/2026-12-20-pivot-boss-design-sync-plan.md` (§2.3·§3.2)
   - **근거:** `P-2c`에서 공식 용어를 `라운드`(`roundDurationSec`)로 통일했으나 `F173` 제목·요약과 계획 문서 두 곳에서 `구역·런 설정 JSON`으로 구 용어가 혼용되어 `docs-writing-style.md` 용어 통일 기준에 어긋났다.
   - **조치:** 세 곳 모두 `구역·라운드 설정 JSON`으로 통일했다.

2. **[수정됨] `pivot-roadmap.md` §4.1 `SpellCaster`·`SpawnGeometry` 연동 누락 및 §3.4 카메라 오프셋 경계 무수정 전제 과장**
   - **위치:** `docs/planning/pivot-roadmap.md` (§3.4, §4.1, §5 `P-3c`)
   - **근거:** `CameraController.isOutOfBounds()`가 부르는 `SpawnGeometry.isOutsideViewBounds()`는 원점 `(0, 0)` 기준 대칭 경계로 발사체 이탈을 판정하고 `EnemySpawner._sweepEnemies()`도 `(0, 0)` 기준 대칭 반경을 쓰므로, 카메라를 우측 오프셋으로 옮기면 발사체 이탈·우측 스폰 경계 보정이 필요하다. 또한 §4.1에 `SpellCaster`의 `P-3c` 보스전 클릭 점사 연동과 `SpawnGeometry`의 카메라 오프셋 경계 보정이 빠져 있었고, §3.4의 방식 표기도 §4·§5의 카메라 오프셋 확정 톤과 온도차가 있었다.
   - **조치:** §3.4에서 카메라 오프셋 이동을 기본 채택 방식으로 일치시키고, 무수정 이점을 자기중심 마법(노바·인페르노 등) 기준 좌표 유지로 정확히 한정하며, 발사체 이탈·우측 스폰 경계(`SpawnGeometry`·`CameraController`·`EnemySpawner`)의 오프셋 반영 필요성을 명시했다. §4.1(`SpawnGeometry`·`SpellCaster`)과 §5 `P-3c`에도 해당 연동을 보완했다.

### Minor

1. **[수정됨] 해상도·카메라 높이 수치의 소유 포인터 보강 (`pivot-roadmap.md` §3.4, `## 기각된 대안`)** — `design-roadmap.md` §3.2와 `CameraController.orthoHeight`를 소유 출처로 명시하고 현 기준 수치임을 드러내 값 의존을 완화했다.
2. **[수정됨] `backlog.md` `F175`의 `드롭` 표기 통일** — 정본과 `F169` 표기에 맞춰 `드랍해`로 통일했다.
3. **[수정됨] `pivot-roadmap.md` §3.4 `차징` 표현 통일 및 §4.3 통합 테스트 요약 보완** — 라벨을 `파괴형 충전(차징) 약점 오브젝트와 그로기 기믹`으로 정리하고 본문을 `충전`으로 일관 유지했으며, `PivotRoundLoop.integration.test.ts` 요약에 `약점 파괴/그로기`를 추가했다.
4. **[수정됨] 세션 계획 문서 §4 수동 확인 체크리스트 완료 처리** — 수정 반영 및 검증 완료 항목 4건을 `[x]`로 갱신했다.

### 정책 · 설계 의견 (기록 전용 — 사용자 판단 대상)

1. **`P-3-gate`(Fun Gate)와 `P-3c`(보스전 좌우 구도·약점·클릭 점사 연결)의 실행 순서 관계:** `P-3a` → `P-3-gate` → `P-3b`·`P-3c`·`P-3d` 순서에서, 보스전이 단순 30초 DPS 체크보다 확장된 만큼 `P-3-gate`에서 어느 수준의 보스전으로 Fun Gate 4신호를 판정할지(간이 보스전 유지 vs `P-3c` 핵심 보스전 연결과의 순서 조정) `P-3a` 완료 시점에 사용자 판단으로 확정할 필요가 있다.
2. **`P-3a`·`P-3c` 착수 전 확정할 보스전 기믹 경계 조건 3건:**
   - **약점 파괴 실패 시 처리:** 충전 완료 시 발동되는 보스 강공격의 피해 모델(HP 피해·i-frame·방어력 적용 여부)과 강공격 후 약점 오브젝트 소멸·재충전 주기.
   - **클릭(탭) 집중 사격 적용 마법과 타겟 해제 규칙:** 자기중심 광역·궤도 마법 제외 조준형 마법 한정 여부, 지정 대상 파괴 또는 빈 공간 클릭 시 자동 조준 즉시 복귀 규칙.
   - **보스전 구도 전환 순간의 기존 잡몹 및 카메라 보간:** 오프셋 이동 시 화면 좌측·상하 기존 잡몹 유지/정리 여부와 카메라 즉시 전환 vs 짧은 보간 연출.

### 1차 종합 판정

- **병합 가능 여부:** `With fixes` → Important 2건 및 Minor 4건 모두 수정 반영 완료, 재리뷰 진행.

---

## 재리뷰 (`a65ca5c`)

### 검토 범위

- 1차→2차 수정 diff(`dba5b07..a65ca5c`) 및 전체 브랜치 diff(`d044e10..a65ca5c`, 문서 5개, `.meta` 변경 0건).
- 1차 Important 2건·Minor 4건 해소 여부와 본 리뷰 문서의 링크·사실 정합성 전수 확인.

### 결과

- **Critical / Important / Minor:** 이슈 없음.
- **정책 · 설계 의견:** 1차 기록 2건 유지(추가 의견 없음, `P-3a` 착수 전 사용자 판단 대상).
- **최종 종합 판정:** **Ready to merge: Yes** — 1차 지적 6건이 부작용 없이 해소되었고, 전체 5개 문서에 깨진 링크·용어 혼용·참조 규칙 위반·`.meta` 변경이 없음을 확인했다.
- **검증 증거:** `pnpm wf verify` 통과 (`biome` 통과, `typecheck` full 통과, `vitest` 파일 55개 · 통과 2030 · 실패 0 · 스킵 1, 커밋 `a65ca5c`).
- **미검증 항목·잔여 위험·되돌리기:** 코드·씬·프리팹 변경이 없는 문서 전용 슬라이스라 런타임 미검증 위험은 없으며, 정책·설계 의견 2건은 `P-3a` 계획 시점에 확정한다. 되돌리기가 필요하면 단일 스쿼시 머지 커밋을 `git revert`로 복원한다.
