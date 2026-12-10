# 용어 사전 순수 사전 재작성 (`F117`) — 코드 리뷰 이슈

- **브랜치:** feat/glossary-pure-rewrite
- **리뷰어:** `gemini` (읽기 전용 독립 서브에이전트)
- **검토 기준(BASE):** `d5d4b9f7684bb1b50c35e1808bbc6dba55932a20`
- **최신 리뷰 커밋(HEAD):** `509ca41ecd2d737877c2093c3206533aedcb6930` (2차 재리뷰)

---

## 1차 리뷰 (커밋 `4211e07`, 2026-12-10)

### 1. 검토 범위
- `d5d4b9f7684bb1b50c35e1808bbc6dba55932a20..4211e0732f2a5e97871b0dcd67c29ccdf3381d24` 변경 파일 5개(신설 1, 수정 4).
- `.meta` 변경 0건, 바이너리 · `pnpm-lock.yaml` 변경 없음.
- [`docs-glossary.md`](../development/spec/docs-glossary.md) 전문(263줄), [`CanonDoc.test.ts`](../../tests/workflow/CanonDoc.test.ts), [`backlog-docs.md`](../development/backlog-docs.md), [`backlog-implement-archive.md`](../development/backlog-implement-archive.md), [`2026-12-10-glossary-pure-rewrite-plan.md`](../development/sessions/2026-12-10-glossary-pure-rewrite-plan.md) 및 외부 참조 정본([`art-direction.md`](../design/spec/art-direction.md) · [`magic-system-mage.md`](../planning/magic-system-mage.md) · [`enemy-system.md`](../planning/enemy-system.md) · [`ops-blender-toon.md`](../development/spec/ops-blender-toon.md)) 대조 완료.

### 2. 이슈 및 조치 결과

#### Critical
- 이슈 없음.

#### Important
- 이슈 없음.

#### Minor
1. **[`docs-glossary.md`](../development/spec/docs-glossary.md) §9 (236행) — `Sprite` `color.a` 채널 범위(`0~255`) 명시** — **수정됨**
   - **문제:** `사망 페이드 알파` 항목에서 불투명도 연출 값을 `1`에서 `0`으로 정의한 직후 "`Sprite`의 `color.a`에 적용해 표현한다."라고 적어, 정규화된 `0~1` 값을 그대로 대입하는 것처럼 오독될 여지가 있었다.
   - **조치:** "`Sprite`의 `color.a`(`0~255`)로 환산해 적용한다."로 채널 범위를 명시했다.
2. **[`docs-glossary.md`](../development/spec/docs-glossary.md) §2 (53행) — `스프라이트 아틀라스` 동어 반복 다듬기** — **수정됨**
   - **문제:** "함께 묶은 묶음이다."로 같은 어근이 겹쳐 읽힘이 어색했다.
   - **조치:** "함께 담은 묶음이다."로 문장을 다듬었다.
3. **[`CanonDoc.test.ts`](../../tests/workflow/CanonDoc.test.ts) (251 · 278행) — `NO_HISTORY_CANON` 항목 실재성 단언 추가** — **수정됨**
   - **문제:** `NO_HISTORY_CANON`에 등록된 파일명이 실제 정본 폴더(`CANON_DIRS`)에 존재하는지 검증하지 않아, 개명이나 오타 시 예외 목록이 조용히 낡을 수 있었다.
   - **조치:** `CANON_DIRS` 실제 정본 파일 합집합에 `NO_HISTORY_CANON` 항목이 모두 포함되어 있는지 검증하는 테스트(`NO_HISTORY_CANON에 등록된 파일이 정본 폴더에 모두 실재한다`)를 추가했다.

### 3. 정책 · 설계 의견 (기록 전용)
- 해당 사항 없음.

### 4. 1차 판정
- **Yes (Minor 3건 선택 개선)** → Minor 3건을 모두 반영하고 2차 재리뷰를 진행한다.

---

## 재리뷰 (커밋 `509ca41`, 2026-12-10)

### 1. 검토 범위
- 전체 범위 `d5d4b9f7684bb1b50c35e1808bbc6dba55932a20..509ca41ecd2d737877c2093c3206533aedcb6930` (6파일: 신설 2, 수정 4) 및 1차 이후 수정분 `4211e073..509ca41e` (3파일).
- `.meta` 변경 0건, 바이너리 · `pnpm-lock.yaml` 변경 없음.

### 2. 확인 결과
- **Critical / Important / Minor:** 이슈 없음.
- 1차 리뷰의 Minor 3건([`docs-glossary.md`](../development/spec/docs-glossary.md) L53 동어 반복 정리, L236 `Sprite` `color.a`(`0~255`) 환산 명시, [`CanonDoc.test.ts`](../../tests/workflow/CanonDoc.test.ts) `NO_HISTORY_CANON` 실재성 검증 추가)이 정확히 반영되었으며 신규 결함이나 규칙 위반이 유입되지 않았다.

### 3. 최신 변경본 실행 · 검사 증거 및 잔여 위험 · 롤백
- **자동 검증:** `pnpm exec vitest run tests/workflow/CanonDoc.test.ts --reporter=dot` 통과(44/44), `pnpm wf check-links` 통과(`DocLinks.test.ts` 40/40), `pnpm wf pass review` 통합 검사(`biome` · `typecheck` · `vitest` 전체 스위트)로 최종 검증한다.
- **미검증 항목 · 잔여 위험:** `game/**` 게임 코드 · 에셋 변경이 없어 런타임 동작 영향은 없다. 용어 사전 본문의 규칙 ②~⑤(프로젝트 식별자·백로그 번호·비정본 경로 배제)는 기계 정규식 검사를 두지 않고 코드 리뷰로 검증하므로, 향후 용어 사전 편집 시에도 순수 사전 원칙을 리뷰로 확인해야 한다. 범위 밖인 `F75`(ADR 폐지), `F116`(나머지 정본 이력 정리), `F162`(템플릿 문구 정비)는 후속 문서 슬라이스로 남긴다.
- **되돌리기(롤백):** 문서와 워크플로 테스트 1건만 포함하므로 머지 후 문제가 확인되면 스쿼시 커밋 1건을 `git revert`로 즉시 되돌릴 수 있다.

### 4. 최종 판정
- **병합 가능 여부 (Ready to merge):** **Yes**
