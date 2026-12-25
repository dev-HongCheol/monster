# 코드 리뷰 이슈 — `remove-p-prefix-roadmap-sync`

- **리뷰어:** `gpt` (`gpt-6.3-astra`, `medium`)
- **리뷰 커밋:** `76531eb247a98c39c3c07e997941fcd1f302b595..2c93f1fc766bafa92dc5fd467907d19f98361d05`
- **검토 대상:** 현행 문서 8개와 신규 계획 문서 1개 (총 9개 파일, `+187/-55`)
- **제외 항목:** `pnpm-lock.yaml`, 바이너리·이미지·모델 에셋 변경 없음
- **`.meta` 확인:** 변경 없음 (원본 에셋 변경 없음)
- **판정:** `With fixes`

## 1. 강점

- `next-up.md` `§1`(`F185`~`F187`, `1,240 B`, 3행)과 `backlog.md` `§M`(`F188`~`F191`, 4행)에 계획대로 분산 배치했으며 ID 중복이 없다.
- `pivot-roadmap.md` `§5`의 작업 범위·선행 관계와 개명된 컴포넌트·프리팹 명칭이 실제 저장소 파일과 일치한다.
- `backlog.md` `F115` 출처의 블렌더 문서 리뷰 우선순위 `P-1`을 오치환 없이 보존했다.

## 2. 이슈

### Critical

없음.

### Important

- **I-1 (수정됨):** `F185` 설계 단계의 구 기획 정본 교체 시점 모순
  - **위치:** `docs/planning/pivot-roadmap.md:6,205,213-216`, `docs/planning/magic-system-mage.md:10`, `docs/planning/enemy-system.md:10`
  - **문제:** 머리말은 구현 단계에서 본문을 교체하도록 규정하고 `§5`도 실제 코드 변경 전 본문 교체를 경계하면서, 교체 대상에 설계 전용 작업인 `F185`를 포함해 전환 배너와 서로 모순되었다.
  - **조치:** `F185`는 목표 상세 설계 선행 확정으로 분리하고, 구 기획 정본 본문 교체 시점은 실제 코드가 바뀌는 `F186`·`F189`·`F191`로 통일했다. `pivot-roadmap.md` 머리말·`§5`, `magic-system-mage.md`·`enemy-system.md` 전환 배너, 계획 문서 §4.1·§4.2를 모두 일관되게 갱신했다.

### Minor

- **M-1 (수정됨):** 진행 상태 관리 위치 안내에 보관 백로그(`backlog.md`) 누락
  - **위치:** `docs/planning/pivot-roadmap.md:199`
  - **문제:** `next-up.md`와 완료 아카이브만 안내되어 있으나 `F188`~`F191`은 `backlog.md`에 기록되어 있다.
  - **조치:** `I-1` 수정과 같은 파일의 인접 문장이므로 `backlog.md`(Fun Gate 이후)를 함께 추가했다.

## 3. 정책 · 설계 의견

해당 없음.

## 4. 검사 확인 및 롤백

- 1차 검사: `biome` 통과(944ms) · `typecheck` full 통과(4,668ms) · `vitest` 통과(77파일, 2,215/2,215, 13,989ms), `wf check-links`(438개) 및 `wf check-docs` 통과.
- 롤백 방법: 이 PR은 문서 전용 변경이므로 스쿼시 머지 후 `git revert <머지 SHA>`로 안전하게 되돌릴 수 있다.
