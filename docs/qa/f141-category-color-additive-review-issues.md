# F141 분류색 가산 블렌딩 비교판 코드 리뷰 기록 (`f141-category-color-additive`)

- **리뷰어:** `gemini` (`Gemini Neon (High)` 독립 읽기 전용 서브에이전트 — **폴백:** `codex CLI 미설치 (macOS 워크트리)`)
- **검토 범위:** `e0144ce037496460cf0cf922d9fd8204d48fa4d6..7135c0f693e9e0ecc7734e1404c55cb08bcdc659`
- **최종 리뷰 판정:** `Yes` (3차 최종 확인 통과 — Critical 0 · Important 0 · 신규 Minor 0)

---

## 1차 리뷰 (`e0144ce..7135c0f`)

- **판정:** `With fixes` (Critical 0 · Important 3 · Minor 3)
- **제외 · `.meta` 확인:** `game/**` 및 `.meta` 변경 0건, 바이너리·lockfile 변경 없음.

### 강점
- `tools/ui/category-color-additive-board.html`: 외부 네트워크 요청·`innerHTML` 문자열 결합이 전혀 없으며 `localStorage`·클립보드 폴백이 안전하게 처리되었다.
- 수식·토큰(`Machado 2009`, OKLab, WCAG, 밤 바닥 3종, UI 2층 토큰, `SpellVisual.ts` RGB)이 기존 `palette-board.html` 및 코드와 정확히 일치하고, 가산 포화 후 색각 변환 순서도 물리 순서대로 구현되었다.
- `design-roadmap.md` 정본 규약(`sessions/` 역참조·정정 서사·수동 날짜 없음)과 `backlog.md` ID 중복 0건·`next-up.md` 비침범이 지켜졌다.

### Important (3건 — 전부 수정됨)

1. **`.claude/lib/vitest-compact.mjs:364-370` — `tryRealpath(resolvedEntry)` 폴백이 대소문자 보존 계약과 외부 심볼릭 링크 경계를 약화함**
   - **조치(수정됨):** `entryName` 자체에 `realpath`를 호출하지 않도록 바꿨다. 먼저 `realRoot`만 구해 `matchRelative(realRoot, resolvedEntry)`를 시도하고, 반대 방향(`root`가 실경로·`entryName`이 상위 디렉터리 링크 별칭)은 상위 디렉터리의 `tryRealpath`가 `realRoot`와 일치할 때만 원본 `entryName` 접미사 대소문자를 보존해 잘라낸다. `tests/workflow/WfCliCostTrim.test.ts`에 양방향 심볼릭 링크 루트 매칭·대소문자 불일치 차단·외부 파일 링크 차단 회귀 테스트를 추가했다.
2. **`tests/workflow/helpers/WfAgyHooks.ts:393-400` 및 `tests/workflow/AgyThinkingGateRuntime.test.ts:198-206` — 상대 `transcriptPath`의 무조건 `realpathSync.native(sandbox)` 전환이 Windows 8.3 짧은 경로 환경과 충돌함**
   - **조치(수정됨):** `WfAgyHooks.ts`에 `pickRelativeTranscriptSandbox`를 추가해 `process.cwd()`가 논리 `sandbox` 안에 있으면 논리 `sandbox`를, 그렇지 않고 `realSandbox` 안에 있으면 `realSandbox`를, 둘 다 아니면 논리 `sandbox`를 유지(fail-closed)하도록 고쳤다. `AgyThinkingGateRuntime.test.ts`는 `process.chdir(fs.realpathSync.native(txParentCwd))`로 통일해 Windows 8.3과 macOS `/var -> /private/var` 모두에서 `../tx-rel.jsonl` 형태가 되도록 맞췄다.
3. **`tools/ui/category-color-additive-board.html:439-473, 550` — 커스텀 색 편집 중 `renderAll()`이 `#customEditor`를 파괴·재생성해 `<input type="color">` 드래그와 포커스가 끊김**
   - **조치(수정됨):** 초기화 시 `initCustomEditor()`로 1회만 DOM을 만들고, `renderAll()`에서는 `syncCustomEditor()`로 값만 동기화(`document.activeElement`인 텍스트 입력은 덮어쓰지 않음)하도록 수정했다.

### Minor (3건 — 보류 기록)

1. **`tools/ui/category-color-additive-board.html:381` — `시야: 넷 나란히` 선택 시 2절 UI 맥락 비교의 시야 안내 부족**
   - **처리:** 보류(기능·보안 결함 아님; 다음 `F141` 확정 정리나 육안 판정 피드백 시 함께 다듬기 가능).
2. **`tools/ui/category-color-additive-board.html:198, 201, 255` — `loadState()` 엄격 타입 가드(`typeof === 'number'`) 및 Canvas `willReadFrequently` 힌트**
   - **처리:** 보류(실사용 결함 없음; 성능·견고성 개선 제안).
3. **`docs/development/sessions/2026-12-29-f141-category-color-additive-plan.md:67, 78, 138-155` — 계획 문서 본문 휘도 소수점 오차(`0.001~0.003`) 및 옵션 2 변경 파일 3개 반영**
   - **처리:** PR 동결 전(`pr-ready`) 완료 상태 확정 시 실제 수치와 최종 변경 파일 경위를 함께 반영한다.

---

## 2차 재리뷰 (`7135c0f..b6da24a`)

- **판정:** `With fixes` (Critical 0 · Important 2 · Minor 0)
- **확인 결과:** 1차 Important 3건의 로직·보안·UI 수정은 모두 해소되었다. 다만 2차 수정본에서 아래 2건이 새로 확인되었다.

### Important (2건 — 전부 수정됨)

1. **`.claude/lib/vitest-compact.mjs:373` — `// @ts-check` (`strict: true`) 환경에서 `TS7006` 타입 검사 실패**
   - **조치(수정됨):** `/** @param {string} p */ const normCmp = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);`로 매개변수 타입을 명시했다.
2. **`tests/workflow/WfCliCostTrim.test.ts:525` — Windows 비관리자 환경에서 `fs.symlinkSync(..., 'file')` 무보호 호출로 `EPERM` 실패 위험**
   - **조치(수정됨):** 모든 OS에서 동작하는 외부 하위 디렉터리 정션/심볼릭 링크(`outside-sub-link`) 차단을 상시 단언하고, 파일 심볼릭 링크(`evil.test.ts`)는 `try/catch`로 `EPERM`일 때 안전하게 건너뛰도록 감쌌다.

---

## 3차 최종 확인 (`b6da24a..e741cca`)

- **판정:** `Yes` (이슈 없음 — Critical 0 · Important 0 · 신규 Minor 0)
- **누적 전체 범위:** `e0144ce037496460cf0cf922d9fd8204d48fa4d6..e741cca` (`game/**` 및 `.meta` 변경 0건)
- **확인 결과:** `normCmp` JSDoc 타입 추가로 `tsc -p tsconfig.tests.json --noEmit` 통과(exit 0), `WfCliCostTrim.test.ts` 외부 하위 디렉터리 링크 상시 검증 및 `'file'` 링크 `EPERM` 보호 확인 완료. 1·2차 Important 5건 전부 해소, 1차 Minor 3건은 위 보류 기록 유지.
