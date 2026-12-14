# `canon-history-prose` 코드 리뷰 이슈 기록

- **브랜치:** `feat/canon-history-prose`
- **리뷰어:** `gemini` (독립 읽기 전용 서브에이전트, `high`)
- **계획 문서:** [`2026-12-14-canon-history-prose-plan.md`](../development/sessions/2026-12-14-canon-history-prose-plan.md)
- **최종 리뷰 커밋:** `14ec71e..338d0a7` (2차 재리뷰 확인 완료 — 이슈 없음, Ready to merge: Yes)

---

## 1차 리뷰 (`14ec71e..bb8d26b`)

### 검토 범위
- **대상 커밋:** `14ec71e07b57f4187378f74452eba5057d68031f..bb8d26b6c7dc01e995239b75f620974c872e99a0` (커밋 1건: `bb8d26b` / 총 9개 파일)
- **확인한 파일:** 변경 파일 9개(`docs/planning/enemy-system.md`, `docs/planning/magic-system-mage.md`, `docs/development/spec/ops-gbrain.md`, `docs/development/spec/ops-environment.md`, `docs/development/spec/docs-writing-style.md`, `docs/development/spec/code-conventions.md`, `docs/development/spec/code-i18n.md`, `docs/development/backlog-docs.md`, `docs/development/sessions/2026-12-14-canon-history-prose-plan.md`) 및 기준 정본·테스트(`docs-references.md`, `2026-06-21-magic-slow-plan.md`, `CanonDoc.test.ts`, `WfReviewerAndOps.test.ts`, `DocsHygiene.test.ts`, `DocsReferences.test.ts`)
- **제외 항목 및 `.meta` 확인:** `*.meta` 변경 0건, `pnpm-lock.yaml`·바이너리·이미지·모델 에셋·`game/**` 변경 없음, 보안 기본선 이상 없음

### 강점
1. **보존 경계와 현재형 인과·실패 증상 보존:** `ops-gbrain.md:34`의 판정 유효 기준일(`2026-07-25 실측`)과 각 함정의 실패 증상을 유지하면서 과거 사고 일화·시점 숫자를 압축했고, `code-conventions.md:225` 커밋 SHA 일화와 `code-i18n.md` 브랜치·리워크 경위를 걷어내면서도 `F79`·`F85`·`F148` 및 v1 코드 실체 대조 표를 온전히 보존했다.
2. **기각 목록 형식 및 `sessions/` 평문 참조 제거:** `magic-system-mage.md` 최하단 `## 기각된 대안`에 단일 슬롯 CC 모델을 링크 없는 §11 형식과 정확한 날짜(`2026-06-21 반전`)로 추가했으며, 7개 정본 전체에서 `sessions/` 잔존 0건과 허용 외 날짜 도장 0건을 확인했다.
3. **헤딩·절 번호·앵커·테스트 단언 및 참조 규칙 6종 무결성:** 7개 정본의 모든 헤딩과 테스트 단언 문자열이 그대로 유지됐고, 기계 검사 불가 참조 규칙 6종(소유권 중복·블록인용·값 의존·순환 참조·세션 자기완결성·본문 이력 서사)을 점검했다.

### 이슈
- **Critical:** 없음
- **Important:**
  1. **수정됨** — `docs/planning/magic-system-mage.md:431`: §12.2 하단 인용구에 S1 착수 이전 시점의 추측 문장(`facing 최소 정의(마지막 이동방향)는 S1에서 같이 들어갈 수 있다`)이 남아 v1 완료 및 `A2` v2 이월 상태(§0·§10.1·§12.2 표)와 시점이 충돌했다. → 미구현 슬라이스(S5~S9) 권고안 안내와 함께 `facing(A2)` 및 적 부재 시 발사 폴백이 v1 미구현·S5와 함께 v2 이월 상태임을 현재형으로 정리했다.
  2. **수정됨** — `docs/planning/enemy-system.md:73, 239`: L239에 산문 속 과거 슬라이스 완료 경위(`패밀리 0 네 종은 S0에서 데이터·스폰 테이블 반영을 완료했다`)가 중복 잔존했고, L73 괄호에 과거 후보 논의 흔적(`장산범은 추격으로 확정돼 후보 적용 대상이 아니다`)이 남아 있었다. → L239 인용구를 삭제하고 L73 괄호를 제거했다.
- **Minor:**
  1. **수정됨** — `docs/development/spec/code-i18n.md:158`: 날짜 도장 제거 후 괄호 끝 동사가 과거형 `맞췄다`로 남아 계획 §3.3-2와 1글자 차이를 보였다. → 현재형 `맞춘다`로 통일했다.
  2. **수정됨** — `docs/development/spec/ops-gbrain.md:381`: 앞 문장에서 같은 CLI를 써서 똑같이 막힌다고 단정한 뒤 바로 다음 문장이 "어떻게 다루는지 먼저 확인해야 한다"로 이어져 앞뒤 논리가 약해졌다. → `도입하려면 서버 중단·재연결 처리를 §6.2 절차(\`gbrain-sync.mjs\`)와 어떻게 연동할지 먼저 정해야 한다.`로 앞 문장과 논리를 맞췄다.
  3. **수정됨** — `docs/development/spec/ops-gbrain.md:383`: §4.6에서 색인 소요 시간을 `문서 1~2분, 코드 1분 안팎`으로 일반화했는데 L383에 이전 합계 기반의 `2분이면`이 남아 있었다. → `전체 색인이 2~3분 안팎이면 끝나므로`로 §4.6과 맞췄다.

### 정책 · 설계 의견 (기록 전용)
- `docs/development/spec/ops-gbrain.md:22-26`(§1 표)의 PGLite 로컬 DB 크기(`128 MB`)는 레포가 커질수록 달라지는 수치이므로, 추후 해당 표를 손볼 때 `약 ~MB` 수준으로 표기하는 방안을 참고 의견으로 남긴다(이번 슬라이스 범위 밖이라 수정하지 않음).

### 1차 종합 판정
- **병합 가능 여부 (Ready to merge):** With fixes (Important 2건 · Minor 3건 모두 수정 완료 후 2차 재리뷰 진행)

---

## 재리뷰 (2차, 커밋 `338d0a7`)

### 검토 범위
- **증분 범위:** `bb8d26b6c7dc01e995239b75f620974c872e99a0..338d0a7c63ea82147a7f4ceee7e1310a994cc511` (커밋 1건: `338d0a7`, 5개 파일)
- **누적 범위:** `14ec71e07b57f4187378f74452eba5057d68031f..338d0a7c63ea82147a7f4ceee7e1310a994cc511` (커밋 2건: `bb8d26b`·`338d0a7`, 총 10개 파일)
- **확인 결과:** 1차 지적 5건(`magic-system-mage.md:431`, `enemy-system.md:73, 238`, `code-i18n.md:158`, `ops-gbrain.md:381, 383`)이 부작용 없이 반영됐고, 정본 7종 전체의 헤딩 변경 0건·`sessions/` 잔존 0건·허용 외 날짜 도장 0건·`*.meta` 변경 0건·`WfReviewerAndOps.test.ts` 단언 정합을 확인했다.

### 이슈
- **Critical:** 없음
- **Important:** 없음
- **Minor:** 없음

### 2차 종합 판정
- **병합 가능 여부 (Ready to merge):** Yes (누적 변경 10개 파일 전체가 `F116` 3차 목표와 `docs-references.md` §11~§12 · 보안 기본선 · `.meta` 규칙을 충족)
