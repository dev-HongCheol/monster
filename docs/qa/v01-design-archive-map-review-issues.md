# v0.1 디자인 아카이브 산출물 지도 · 마스터 인덱스 · 백로그 정합화 — 코드 리뷰 이슈

- **브랜치:** feat/v01-design-archive-map
- **리뷰어:** `gemini` (읽기 전용 독립 서브에이전트)
- **검토 기준(BASE):** `a0caf5fc9b20597eeaca3854d172111f31cf18e1`
- **최신 리뷰 커밋(HEAD):** `09453f02407be06295ca8cea6ca4910123c574ad` (2차 재리뷰)

---

## 1차 리뷰 (커밋 `1ab46e6`, 2026-12-09)

### 1. 검토 범위
- `a0caf5fc9b20597eeaca3854d172111f31cf18e1..1ab46e64775946ee889222bb7de6ef5aca24b7d5` 변경 파일 9개(신설 3, 수정 6).
- `.meta` 변경 0건, 바이너리 · `pnpm-lock.yaml` 변경 없음.
- `cloud-storage/` 디스크 파일 목록, `tools/` 40개 추적 파일과 핵심 코드, `LICENSE`, `game/assets/` 산출물 · 실험실 12개 스크립트, `docs/qa/ui-font-probe-test.md` · `magic-effect-gate-test.md`, 관련 커밋 이력, 상대 링크 전수 대조 완료.

### 2. 이슈 및 조치 결과

#### Critical
- 이슈 없음.

#### Important
1. **`cloud-storage/README.md:58-59, 126-127` — `font-probe-ab-split-*.png` 캡처 2장과 `docs/qa/ui-font-probe-results/` JSON 설명 오류** — **수정됨**
   - **문제:** `font-probe-ab-split-*.png` 2장을 후보 A · B 좌우 분할 비교 캡처로, `ui-font-probe-results/` JSON 6건을 분할 판정 결과와 프레임 측정으로 적었으나, 실제 [`ui-font-probe-test.md`](ui-font-probe-test.md) §5.5에 따르면 최종 빌드(`UiSans` 한 열) 「느린 4G」 시간 초과 순간 · 10초 뒤 캡처(기본 토큰 `ab-split`)이며 JSON 6건은 최종 빌드 용량 · 느린 4G 확인 · UI 몫 측정 기록이다.
   - **조치:** 트리(58~59행)와 표(126~127행)를 실제 QA 기록에 맞게 정정했다.
2. **`docs/development/backlog-archive.md:29` — `enemy-roster` S0 실제 구현 범위 과대 기술** — **수정됨**
   - **문제:** `enemy-roster` S0를 "v1 적 12종 데이터 골격"으로 적었으나, 실제 커밋 `7e22303`과 [`2026-06-25-enemy-roster-plan.md`](../development/sessions/2026-06-25-enemy-roster-plan.md) §1~§2에서는 12종 로스터 기획을 확정하고 추격 · 역할 베이스 4종(`cheonyeo` · `dokkaebi` · `dalgyal` · `jangsanbeom`) 데이터와 스폰 테이블을 구현했다.
   - **조치:** `backlog-archive.md` 29행을 12종 로스터 기획 확정 · 베이스 4종 데이터 및 스폰 테이블 구현으로 정정했다.

#### Minor
1. **`cloud-storage/README.md:44` — `2026-10-27-bg-removal/` 하위 폴더 분류 불일치** — **수정됨**
   - 트리 표기 `결과 7폴더`를 본문과 일치하도록 `입력 1 · 결과 6폴더`로 정정했다.
2. **`tools/README.md:72` — `font-subset-report.json` 채택 날짜 UTC/KST 혼용** — **수정됨**
   - `2026-11-03에 최종 채택한`을 `2026-11-04에 최종 채택한(UTC 2026-11-03 생성)`으로 통일했다.
3. **`tools/README.md:24` · `docs/development/sessions/2026-12-09-v01-design-archive-index.md:17, 79, 111` — 영어 용어 조사 결합 및 미번역 용어** — **수정됨**
   - `import해`를 `불러와`로, `placeholder`를 `임시 시각(placeholder)` · `임시 Sprite(placeholder)`로 다듬었다.
4. **`docs/development/sessions/2026-12-09-v01-design-archive-map-plan.md:5` — 계획 문서 상태 표기** — **수정됨**
   - `- **상태:** 계획 검토 대기`를 `- **상태:** 구현 완료`로 갱신했다.

### 3. 1차 판정
- **With fixes** → Important 2건과 Minor 4건을 모두 수정하고 재리뷰를 진행한다.

---

## 재리뷰 (커밋 `09453f0`, 2026-12-09)

### 1. 검토 범위
- 전체 범위 `a0caf5fc9b20597eeaca3854d172111f31cf18e1..09453f02407be06295ca8cea6ca4910123c574ad` (10파일: 신설 4, 수정 6) 및 1차 이후 수정분 `1ab46e64..09453f02` (6파일).
- `.meta` 변경 0건, 바이너리 · `pnpm-lock.yaml` 변경 없음.

### 2. 확인 결과
- **Critical / Important / Minor:** 이슈 없음.
- 1차 리뷰의 Important 2건(`cloud-storage/README.md`의 느린 4G 캡처 · QA JSON 설명, `backlog-archive.md`의 `enemy-roster` S0 구현 범위)과 Minor 4건 모두 원문 근거와 일치하게 수정되었으며, 신규 유입 결함 없음.

### 3. 최신 변경본 실행 · 검사 증거 및 잔여 위험 · 롤백
- **자동 검증:** `pnpm wf check-links` 통과 (`DocLinks.test.ts` 40/40 통과), `pnpm wf pass review` 통합 검사(`biome` · `typecheck` · `vitest` 전체 스위트)로 최종 검증한다.
- **미검증 항목 · 잔여 위험:** 문서 전용 PR이라 게임 런타임·에셋 동작 영향은 없다. `cloud-storage/`의 실제 대용량 파일(94건 포함)은 git 미추적 영역이므로 Google Drive 동기화 유지가 전제된다.
- **되돌리기(롤백):** 문서 변경만 포함하므로 머지 뒤 문제가 확인되면 해당 스쿼시 커밋 1건을 `git revert`로 즉시 되돌릴 수 있다.

### 4. 최종 판정
- **병합 가능 여부 (Ready to merge):** **Yes**
