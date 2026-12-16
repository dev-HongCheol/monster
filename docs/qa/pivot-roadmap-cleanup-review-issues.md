# 코드 리뷰 이슈 — `pivot-roadmap-cleanup` (`P-1b`)

- **작성일:** 2026-12-17
- **브랜치:** `feat/pivot-roadmap-cleanup`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트)
- **검토 커밋:** `b991ba2..f6e0cf5` (2차 재리뷰 완료)

---

## 1차 리뷰 (`b991ba2..def644a`)

### 검토 범위
- 변경 파일 9개 전수 검토: `docs/planning/pivot-roadmap.md`, `docs/planning/roadmap.md`, `docs/planning/magic-system-mage.md`, `docs/planning/enemy-system.md`, `docs/development/backlog.md`, `docs/development/backlog-implement.md`, `docs/development/backlog-docs.md`, `docs/development/next-up.md`, `docs/development/sessions/2026-12-17-pivot-roadmap-cleanup-plan.md`
- `.meta` 변경 0건, `game/**`·`.claude/**` 변경 0건, 비밀값 노출 없음.

### 강점
- 보관 백로그 3종에서 전제 소멸 항목 30건(게임 20건·코드 9건·문서 1건)과 구 `J4 진행 기록`이 오차 없이 삭제되었고, 유지 건수(게임 26 + 신규 5 = 31건, 코드 58건, 문서 8 + 신규 1 = 9건) 및 `F166~F171` 중복 0건이 검증됨. `next-up.md` 크기 1,816바이트(상한 2,048B 이내).
- `pivot-roadmap.md`의 한국 귀신 12종 ID와 74 TS·63 Test·10 JSON·3 Scene·9 Prefab 실측 매핑이 실제 저장소와 1:1 일치하며, 실측 교정 4건을 정정 서사 없이 현재 계약만으로 서술함.
- 정본 4종의 표준 4요소 머리말, 첫 `---` 직후 전환 배너, 단방향 링크 규칙, 최하단 `## 기각된 대안` 형식을 모두 준수함.

### 이슈 목록

#### Critical
- 없음.

#### Important
1. **[수정됨] `docs/planning/pivot-roadmap.md:200-201` — 정본 실행 로드맵 표에 시점 상태(`(완료)`·`(현재)`) 기재**
   - **문제:** §5 로드맵 표에 `P-1a (완료)`, `P-1b (현재)` 꼬리표를 직접 적어 머지 직후 `P-1b`가 `(현재)`로 남아 낡는 상태가 됨(`docs-references.md` §3-1·§11 위반).
   - **조치:** `(완료)`·`(현재)` 꼬리표를 제거하고 표 상단 문단에 "각 슬라이스의 현재 진행 상태(대기·진행중·완료)는 [`next-up.md`](../development/next-up.md)와 완료 아카이브가 소유한다"를 명시해 소유권을 단일화함.

#### Minor
1. **[수정됨] `docs/planning/pivot-roadmap.md:158, 160, 170` — `P-2a`·`P-2b` 절단 모듈의 실물 소비처 3건 연동 메모 누락**
   - **문제:** `EnemyController.ts`(`ObstacleLogic`·`MapManager`), `EnemySpawner.ts`(`ArenaLogic`·`MapManager`), `DataManager.ts`(`maps/seoul`·`cards`·`experience`)의 절단 연동 정리가 §4.1 표·메모에 빠져 있었음.
   - **조치:** §4.1 표의 각 모듈 설명과 절단 연동 경계 메모에 3개 소비처 의존 제거를 명시함.
2. **[수정됨] `docs/planning/pivot-roadmap.md:170, 227, 257` — `docs-writing-style.md` 용어 통일 및 영한 결합 3곳**
   - **문제:** `암기 조합`(227행, 문서 내 `메모라이즈`와 불일치), `익스플로잇`(257행, 본문 `편법`과 불일치), `import를`(170행, 영어 용어+조사 직접 결합).
   - **조치:** 각각 `메모라이즈 조합`, `편법`, `가져오기(\`import\`) 경로를`로 수정함.
3. **[수정됨] `docs/planning/pivot-roadmap.md:36` — UI 1~2층 구체 값 나열 시 소유 정본 링크 누락**
   - **문제:** `design-roadmap.md` 링크 없이 UI 팔레트·폰트·해상도 구체 값을 직접 나열해 값 의존 위험(`docs-references.md` §3-3)이 있었음.
   - **조치:** `폰트·팔레트·해상도 규격은 [design-roadmap.md](design-roadmap.md) 소유`로 소유 정본 포인터를 명시함.

### 정책 · 설계 의견 (기록 전용)
- `docs/planning/pivot-roadmap.md:254-255` `## 기각된 대안`의 `Approach A`/`Approach B` 영문 명칭은 사전 설계 초안의 명칭을 그대로 옮긴 형태이므로, 향후 개정 시 `안 A`/`안 B` 등으로 한국어 순화를 검토할 수 있음(사용자 요청 전 미수정).

### 1차 종합 판정
- **병합 가능 여부:** `With fixes` (Important 1건 및 Minor 3건 수정 후 재리뷰 진행).

---

## 재리뷰 (`f6e0cf5`)

### 검토 범위
- 2차 수정분(`def644a..f6e0cf5`, 2개 파일) 및 전체 변경(`b991ba2..f6e0cf5`, 10개 파일) 전수 검토.
- `.meta` 변경 0건, `game/**`·`.claude/**` 변경 0건, 보안·비밀값 이슈 없음.

### 확인 결과
- 1차 리뷰 Important 1건(`pivot-roadmap.md` §5 시점 꼬리표 제거 및 진행 상태 소유권 단일화) 및 Minor 3건(§4.1 절단 소비처 3건 보강, 용어 통일·영한 결합 해소, §2.2 UI 규격 `design-roadmap.md` 소유 포인터 전환) 모두 누락·회귀 없이 반영 확인.
- **신규 이슈:** 없음 (Critical 0 · Important 0 · Minor 0).
- **최종 판정:** `Yes` (병합 가능).
