# v0.1 개발 정본 8종 실체 싱크 — 코드 리뷰 이슈

- **브랜치:** feat/v01-canon-sync-dev
- **리뷰어:** `gemini` (읽기 전용 독립 서브에이전트)
- **검토 기준(BASE):** `4f5b2b02d376ea16264a651309a4d5a62f88a4ea`
- **최신 리뷰 커밋(HEAD):** `33077c869de14216e8a498bc2e3829d2de457088` (1차 리뷰)

---

## 1차 리뷰 (커밋 `33077c8`, 2026-12-10)

### 1. 검토 범위
- `4f5b2b02d376ea16264a651309a4d5a62f88a4ea..33077c869de14216e8a498bc2e3829d2de457088` 변경 파일 9개(신설 1, 수정 8).
- `.meta` 변경 0건, 바이너리 · `pnpm-lock.yaml` 변경 없음.
- `Projectile.ts` · `EnemyProjectile.ts` · `XPItemController.ts` · `PlayerController.ts` · `EnemyController.ts` · `I18n.ts` · `LocalizedLabel.ts` · `EnhancementLogic.ts` · `ResultController.ts` · `CardSelectPanel.ts` · `HudController.ts` · `PauseController.ts` · `spells.json` · `enemies.json` · `ko.json` · 3개 `.scene` · `tests/logic/I18nKeyGuard.test.ts` · `tests/logic/DocsReferences.test.ts` · `tests/helpers/FrameSet.ts` · `tools/blender/BakeSpec.ts` · `tools/blender/camera.json` · `tools/blender/README.md` · `tools/README.md` · `.claude/lib/gbrain-sync.mjs` · 인접 정본 · 백로그 · `docs/decisions/001~007` 전수 대조 완료.

### 2. 이슈 및 조치 결과

#### Critical
- 이슈 없음.

#### Important
- 이슈 없음.

#### Minor
1. **[`code-i18n.md`](../development/spec/code-i18n.md) §6 (83 · 88~90행) — 시퀀스 다이어그램의 호출 주체와 상태 소속 정밀화** — **수정됨**
   - **문제:** `[라벨 노드가 켜질 때 onEnable]` 구간이 `UI->>Logic` / `Logic-->>UI`로 표기되어 `LocalizedLabel`이 `I18n` 매니저를 거치지 않고 `I18nLogic`을 직접 호출하는 것처럼 읽히고, `_isReady = true`도 `Logic` 쪽 호출 줄에 묶여 있었다.
   - **조치:** 실제 구현(`LocalizedLabel.ts` → `I18n.t()` → `I18nLogic.t()`)과 §4의 Logic–UI 분리 원칙에 맞춰 `UI->>Mgr` → `Mgr->>Logic` → `Logic-->>Mgr` → `Mgr-->>UI` 경유 흐름으로 고치고, `Mgr->>Logic: setCatalog()`와 `Mgr->>Mgr: _isReady = true`를 분리했다.

### 3. 정책 · 설계 의견 (기록 전용)
- 해당 사항 없음.

### 4. 1차 판정
- **Yes (Minor 1건 선택 개선)** → `code-i18n.md` §6 시퀀스 다이어그램의 Minor 1건을 반영하고 재리뷰를 진행한다.
