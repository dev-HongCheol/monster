# F201b 2순위 정본 3종 내부 구현 디테일 축소 — 리뷰 이슈

- **브랜치:** `feat/f201b-ops-art-canon-trim`
- **리뷰어:** gemini (`Model: "inherit"`, 읽기 전용 독립 서브에이전트)
- **검토 범위:** `2ae64e72553637c0f8fbbd0de0bd23f6f341f9a9..253b25a59d167ae52e9f3aedd78038e6b8f04f9a` (1차 `2ae64e72..28fb3da6`, 재리뷰 `28fb3da6..a690387a`, 리워크 재리뷰 `6d57d103..253b25a5`)
- **확인 파일:** `docs/design/spec/art-asset-spec.md`, `docs/development/spec/ops-build.md`, `docs/planning/roadmap.md`, `docs/development/sessions/2026-12-31-f201b-ops-art-canon-trim-plan.md`, `docs/qa/f201b-ops-art-canon-trim-review-issues.md`
- **제외 항목 및 `.meta` 확인:** `pnpm-lock.yaml`·바이너리·이미지·모델 변경 없음, `.meta` 변경 0건
- **실행·검사 증거:** 리워크 후 `start-verification` 통합 검사 통과(`biome` 623ms · `typecheck` full 3,646ms · `vitest` 80파일 2,304개 통과, 실패 0 · 스킵 0), `check-links` 통과(문서 510개, 깨진 링크 0건)
- **최종 종합 판정:** `Yes` (1차 `With fixes`: Critical 0 · Important 1 수정됨 · Minor 3 리워크 반영 → 1·2차 재리뷰 신규 이슈 0)

---

## 1차 리뷰 강점

- 핵심 드리프트 정정이 실물과 일치한다: `art-asset-spec.md`의 `support` 마법 4종 및 `SpellVisual.ts` 3분류 + 흰색 폴백 서술, `VfxFactory.ts` 블렌드 계수 내부 필드 서술, `ops-build.md`의 `PlayerController.onLoad` 및 `sys.isBrowser` 계약 전환.
- 계획 대상 삭제·내부 심볼 및 엔진 내부 줄 번호가 정본 3종에서 모두 제거되었다(재검색 잔재 0건).
- 헤딩 변경 0건으로 외부 인바운드 앵커(`ops-build.md#15-엔진-버전과-assetsresources-배치-원칙`)와 `roadmap.md` §2 블록인용 원문, CLI 명령·실측 표·프롬프트·공식·치수표·폴더 규약·폰트 단계·도상 시트·기각된 대안이 모두 보존되었다.

## 1차 리뷰 이슈

### Critical

- 이슈 없음.

### Important

1. **수정됨 — `docs/development/spec/ops-build.md:104`: `FontProbe.ts`의 창 `blur` 구독 목적 서술 불일치**
   - **문제:** `VfxLab.ts`와 `FontProbe.ts`가 모두 창 `blur`로 측정 무효화를 감시한다고 적혀 있었다.
   - **실물 근거:** `VfxLab.ts:195`는 `_schedule?.markEvent('blur')`로 측정 무효화를 감시하지만, `FontProbe.ts:209`는 `_setFocused(false)`로 포커스 상태만 갱신해 안내 문구를 표시한다.
   - **조치:** 두 컴포넌트의 역할을 분리해 사실대로 서술했고, 진행 중인 슬라이스 계획 문서(`docs/development/sessions/2026-12-31-f201b-ops-art-canon-trim-plan.md:84`)의 동일 구절도 함께 고쳤다(`docs-references.md` §9 예외).

### Minor (리워크에서 모두 반영)

1. **수정됨(리워크) — `docs/planning/roadmap.md:234`:** `"초기 구상 예시 대신"` 삭제 흔적 문구를 제거했다.
2. **수정됨(리워크) — `docs/planning/roadmap.md:136`:** `"없을 때 GameManager.ts의 씬 폴백·기본값을 쓴다"`로 실제 3단 우선순위에 맞췄다.
3. **수정됨(리워크) — `docs/design/spec/art-asset-spec.md:98` · `:560` · `:566` · `:524`:** 편집한 줄의 `"든다"` 표현을 정리하고 `enemy-board.html` 중복 괄호 설명을 간결히 줄였다.

## 재리뷰 (a690387a)

- **증분 범위:** `28fb3da69854b12905844fa1006b2aa18da7b509..a690387a6608f4aa4dc2eb7d45fe04abe7c3e6ac` (파일 3개, +44 / -2)
- **전체 범위:** `2ae64e72553637c0f8fbbd0de0bd23f6f341f9a9..a690387a6608f4aa4dc2eb7d45fe04abe7c3e6ac`
- **확인 결과:**
  - `ops-build.md:104`와 `2026-12-31-f201b-ops-art-canon-trim-plan.md:84` 수정이 실제 `VfxLab.ts:195`·`FontProbe.ts:209,815,838` 동작과 정확히 일치한다.
  - 1차 리뷰 이슈 문서 기록(이슈·조치·Minor 3건 보류 사유·줄 번호 `:84`)이 사실과 일치한다.
  - 신규 Critical/Important 이슈 0건, `.meta` 변경 0건, `check-links` 통과(문서 510개, 깨진 링크 0건).
- **판정:** `Ready to merge: Yes`

## 재리뷰 2차 (253b25a5, 리워크 증분)

- **증분 범위:** `6d57d103..253b25a59d167ae52e9f3aedd78038e6b8f04f9a` (파일 3개, +12 / -26)
- **전체 범위:** `2ae64e72553637c0f8fbbd0de0bd23f6f341f9a9..253b25a59d167ae52e9f3aedd78038e6b8f04f9a`
- **확인 결과:**
  - `art-asset-spec.md` §8.1(`player.json` 600초 ÷ `WaveManager.waveDuration` 60초 = 10웨이브, `EnemySpawner` 10 + (10 − 1) × 2 + 25 = 53) 계산과 `main.scene`·`EnemySpawner.ts:160` 공식이 정확히 일치한다.
  - `ops-build.md` §2.1·§4·§5.1 축소 결과(`PauseController.ts` 일회성 `KEY_DOWN`, `VfxLab.ts`/`FontProbe.ts` 창 `blur` 역할 구분)가 본편 입력 리스너 전수 검색 결과와 정확히 일치하고, 헤딩·`roadmap.md` §2 블록인용·외부 인바운드 앵커가 유지된다.
  - 1차 Minor 3건 반영, 신규 Critical/Important 이슈 0건, `.meta` 변경 0건, `check-links` 통과(문서 510개, 깨진 링크 0건).
- **판정:** `Ready to merge: Yes`

## 미검증 항목 · 잔여 위험 · 롤백 방법

- **미검증 항목:** 문서 전용 슬라이스라 런타임 인게임 수동 확인은 해당 없음(`skip-qa` 유효).
- **잔여 위험:** 없음. 1차 `Important` 1건과 `Minor` 3건이 모두 해소되었으며 링크·정본 무결성 위험 없음.
- **롤백 방법:** 병합 후 되돌릴 때는 GitHub 스쿼시 머지 커밋을 `git revert`한다.
