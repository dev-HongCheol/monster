# p2b-card-levelup-cut — 코드 리뷰 이슈 기록

- **브랜치:** `feat/p2b-card-levelup-cut`
- **리뷰어:** Gemini 독립 서브에이전트 (사용자 선택: 직전 `P-2a`에서 `codex exec` 한도 도달 이력 반영)
- **검토 기준(BASE):** `b6cb22c9e727067abdcb8ad8cf08752eee587562`
- **최신 리뷰 커밋(HEAD):** `d187f3b8c5a3d722760807b3846aadec36e6308f`

---

## 1차 리뷰 (`b6cb22c..d187f3b`, 2026-12-18)

### 검토 범위 및 `.meta` 확인

- 변경 파일 29개(+733 / -1132, 삭제 10 · 수정 16 · 신규 3)와 주변 연동 파일(`VfxLab.ts`, `LabRuntime.ts`, `UiFontProbeLogic.ts`, `XPItemController.ts`, `ResultController.ts`, `EnhancementLogic.ts`, `Theme.ts`, `main.scene`, `P2aArenaCut.test.ts`) 및 저장소 전체 삭제 심볼 `git grep`을 검토했다.
- 바이너리·`pnpm-lock.yaml` 변경 없음.
- `.meta` 변경 0건으로 AI의 무단 `.meta` 생성·수정·삭제가 없음을 확인했다. 삭제 대상 자산 5건의 고아 `.meta`(`cards.json.meta`, `experience.json.meta`, `DeckLogic.ts.meta`, `ExperienceLogic.ts.meta`, `CardSelectPanel.ts.meta`)는 계획대로 `user-verification`에서 Cocos 에디터로 정리하고 `PR 승인` 뒤 커밋 전에 검증한다.

### 강점

- **경계 절단과 후속 호환 균형:** `DeckManager`·`ExperienceManager`의 씬 노드·UUID와 기존 소비처(`EnemyController.spawnXpItem`, `SpellCaster` 강화 배율 6종, `ResultController` 정산 스냅샷)를 유지한 채 카드·레벨업 경로만 정확히 절단했다.
- **`VfxLab` UI 몫 측정 호환:** `HudController`가 `xpBar`는 노드 비활성으로 끄고 `levelLabel`은 노드를 살린 채 일반 플레이에서 빈 문자열로 유지해 성능 비용 0과 `?lab=measure&off=ui` 4라벨 측정 흐름을 함께 보존했다.
- **AST 정적 계약 테스트:** `P2bCardLevelupCut.test.ts`가 `game/assets/scripts/**/*.ts` 전체의 금지 import·데이터 경로·`IXPData` 참조·클래스 멤버 계약과 `FontProbe._tallestCard()` 동적 키 회귀를 구문 트리 수준에서 검증한다.
- **정본·다국어·가드 동기화:** `ko.json`/`en.json` 12개 고아 키 제거, `I18nKeyGuard` 도메인 정리, 정본 2종(`code-i18n.md`, `code-conventions.md`) 갱신이 서로 일치한다.

### 이슈

#### Critical

- 이슈 없음.

#### Important

- 이슈 없음.

#### Minor

1. **[보류] `game/assets/scripts/systems/GameManager.ts:307` — `resumePause()` JSDoc에 삭제된 `resumeFromLevelUp()` 대비 문구 잔류**
   - **문제:** `resumePause()`의 JSDoc에 `"카드 적용이 없어 상태만 되돌린다."`라는 표현이 남아 있다.
   - **판단:** `resumePause()` 본문을 이번 슬라이스에서 수정하지 않아 비수정 코드 주석 보존 규칙(`code-conventions.md`)에 따라 이번 커밋에서는 건드리지 않는다. 기능과 동작에 영향이 없으며 후속 `P-2c`에서 `GameManager`를 수정할 때 필요 시 정리한다.
2. **[수정됨] `docs/development/sessions/2026-12-18-p2b-card-levelup-cut-plan.md:232` — §7 리뷰어 확정값 미기재**
   - **문제:** 상단 상태는 `구현 완료 (검증 중)`으로 갱신됐으나 §7의 확정값이 `사용자 선택 대기`로 남아 있었다.
   - **조치:** 사용자 확정 리뷰어(`gemini`)를 계획 문서 §7에 기록했다.

### 정책 · 설계 의견 (기록 전용)

- **UI 몫 측정 `drive=real` 기준선 변화:** `?lab=measure&off=ui&drive=real` 실행 시 일반 플레이 HUD가 더 이상 `levelLabel`에 `"Lv.1"`을 쓰지 않으므로 측정 전 빈 문자열로 시작해 3라벨(`hp`·`wave`·`timer`)만 그려진다(`drive=worst`는 4라벨 모두 갱신). 이는 P-2b 이후 실제 HUD 상태의 반영이며 `P-2c`에서 `levelLabel`을 SP 표시 라벨로 재활용할 때 4라벨로 복귀한다.

### 미검증 항목 · 잔여 위험 · 롤백

- **미검증 항목:** `main.scene`의 `UICanvas > CardSelectPanel` 노드 삭제, 고아 `.meta` 5건 정리, Cocos 에디터 프리뷰·실험실(`?lab=font`, `?lab=measure&off=ui`, `?lab=compare`) 인게임 수동 확인은 `user-verification` 단계에서 사용자가 직접 수행한다.
- **롤백 방법:** 이번 슬라이스는 단일 피처 브랜치(`feat/p2b-card-levelup-cut`)의 스쿼시 머지 대상이므로, 문제 발견 시 `main`에서 해당 머지 커밋을 `git revert`하면 삭제된 10개 파일과 변경분 전체가 한 번에 복원된다.

### 종합 판정 (1차)

- **병합 가능 여부:** `Yes` — Critical·Important 0건이며 계획서 성공 기준, 후속 경계(`P-2c`·`P-3a`·`P-3d`), `.meta` 규칙, 보안 기본선, 정본 동기화를 모두 충족한다.
