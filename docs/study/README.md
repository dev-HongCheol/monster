# Monster 학습용 문서 스냅샷 (`docs/study/`)

> 문서 연결: (시작 문서) → 현재 문서(`README.md`: 폴더 성격·재사용 포맷·읽는 순서) → 다음 `00-overview.md`(프로젝트 전체 지도).

- **기준 날짜:** 2026-12-27
- **기준 커밋:** `1af3dc5` (`main` 기반 `docs/study-guide` 브랜치; 진행 중 미머지 참조: `feat/f186a1-save-core-defense@e1c9efb`)
- **문서 성격:** 비정본(Non-canon) 학습 전용 스냅샷

---

## 1. 이 폴더의 성격과 사용 규칙

이 폴더는 프로젝트를 처음부터 체계적으로 다시 이해하기 위해 만든 **학습 전용 스냅샷**이다.

1. **정본이 아니다:** 내용과 실제 코드·정본 문서(`docs/planning/`, `docs/design/spec/`, `docs/development/spec/`)가 다르면 **항상 실제 코드와 정본 문서가 우선**한다.
2. **자동 참조 금지:** 평소 AI 세션에서 자동 로드하거나 관리하지 않으며, `CLAUDE.md`·`GEMINI.md`·`AGENTS.md`·기존 정본 문서에서 이 폴더로 링크하지 않는다.
3. **고정 파일명 덮어쓰기:** 날짜별 하위 폴더를 만들지 않고 `docs/study/` 바로 아래 고정 파일명을 유지한다. 다시 생성해 달라고 요청하면 최신 코드 기준으로 덮어쓴다.
4. **백틱 경로만 사용:** 문서 안의 모든 코드·문서 경로는 상대 마크다운 링크 대신 백틱 경로 텍스트(예: `game/assets/scripts/systems/GameManager.ts`)로만 적는다. `tests/docs/DocLinks.test.ts`가 git 추적 `.md` 전량을 검사하므로, 이 규칙 덕분에 커밋 후에도 링크 검사에 걸리지 않는다.
5. **민감 정보 금지:** `.env` 값, API 키, 크레덴셜, 실명, 계좌번호 등은 절대 적지 않고, 예시는 항상 가짜 데이터를 사용한다.

---

## 2. 아웃풋 포맷 표 (고정 파일 구성)

| 파일명 | 분류 | 핵심 내용 | 4가지 축 중점 |
|---|---|---|---|
| `README.md` | 안내 | 폴더 성격, 재사용 요청 포맷, 파일 표, 추천 읽는 순서 | 안내·인덱스 |
| `00-overview.md` | 기본 뼈대 | 전체 지도(Mermaid), 구현됨 vs 미구현 vs 구 v0.1 잔재, 건너뛸 폴더 | 전체 지도 |
| `01-end-to-end-flow.md` | 기본 뼈대 | 전투 1사이클(씬 진입→데이터 로드→시전→피해/사망→SP 수확→결과 스냅샷) 끝까지 추적 | 실행 추적 |
| `02-domain-and-data.md` | 기본 뼈대 | 3단 용어 계층, 판정 불변식, 1~4서클/1구역 요괴/보스 드랍, 실제 JSON 구조 | 도메인·데이터 |
| `03-architecture-and-why.md` | 기본 뼈대 | 5층 계층 분리, 순수 로직 분리, 중앙 고정·카메라 오프셋·SP 단일 경제·`LabPort` 이유 | 설계 이유·대안 |
| `04-failure-and-recovery.md` | 기본 뼈대 | 비동기 콜백 오발, 스토리지 예외, 손상 세이브, 씬 리로드 싱글톤 null, i-frame/병합 경계 | 실패·경계 조건 |
| `05-module-guide.md` | 기본 뼈대 | `game/assets/scripts/` 호출 트리(Mermaid), 핵심 진입점 심볼 표, 독해 순서 | 코드 독해 지도 |
| `06-commands-and-env.md` | 기본 뼈대 | 실행 환경, 설정 파일 역할, 테스트·타입체크·린트·워크플로 명령어 및 Windows 주의 | 환경·명령어 |
| `07-next-step-bridge.md` | 기본 뼈대 | `F185a/b` → `F186a1`(미머지) → `F186a2` → `F186b~d` → `F187~F191` 연결 지점과 이월 항목 | 다음 작업 연결 |
| `08-self-check.md` | 기본 뼈대 | 이해도 자가 점검 Q&A 15개(`<details>` 접힘 답안 + 다시 볼 파일) | 복습·점검 |
| `09-data-and-code-walkthrough.md` | 기본 뼈대 | `player.json`·`spells.json`·`enemies.json`·`spawn-table.json`·`SaveDataV1` 변신 과정과 스니펫 | 데이터→코드 추적 |
| `10-cocos-lifecycle-and-boundaries.md` | 엔진 전용 | Cocos 3.8.8 라이프사이클, `resources.load`, 프리팹/풀, `.meta` 규칙, 입력·물리·렌더·UI 경계 | 엔진 규칙·함정 |
| `11-combat-and-spell-engine.md` | 심화 분리 | 현행 마법 시전·스케줄러·패턴·궤도·폭발·CC 엔진 vs 목표 8패턴·보조 4종 가드 | 전투 엔진 심화 |
| `12-enemy-spawn-and-sp-economy.md` | 심화 분리 | 적 이동/공격/텔레그래프, 스폰 디렉터·지오메트리, SP 결정 자석 비행·80개 상한 병합 | 적·SP 경제 심화 |
| `13-save-core-deep-dive.md` | 심화 분리 | `SaveDataV1`·10대 불변식·`StorageAdapter` 정본 명세(`main`) + `SaveLogic.ts` 미머지 구현 미리보기 | 세이브·원자성 심화 |
| `14-workflow-lab-and-art-pipeline.md` | 심화 분리 | `.claude/` AI 워크플로·훅·테스트 4영역, `LabPort` 실험실 격리, 3D/2D 아트 파이프라인 | 인프라·도구 심화 |

---

## 3. 추천 읽는 순서

### 경로 A — 큰 그림 먼저 빠르게 (약 25~35분)
1. `00-overview.md` — 구현된 현재와 피벗 목표, 건너뛸 폴더 파악
2. `01-end-to-end-flow.md` — 전투 한 판의 함수 호출 순서 잡기
3. `02-domain-and-data.md` — 용어와 실제 JSON 데이터 감각 잡기
4. `07-next-step-bridge.md` — 지금 어디까지 왔고 다음에 뭘 하는지 연결
5. `08-self-check.md` — 접힌 답안 열어 보며 구멍 체크

### 경로 B — 직접 코드를 고칠 준비 (약 60~90분)
1. 경로 A의 `00`~`02`를 읽은 뒤
2. `03-architecture-and-why.md` — 왜 이 구조인지 납득하기
3. `05-module-guide.md` + `09-data-and-code-walkthrough.md` — 진입점과 데이터 변신 확인
4. `06-commands-and-env.md` — 검사·테스트 명령어 손에 익히기
5. `10-cocos-lifecycle-and-boundaries.md` — Cocos 함정과 `.meta` 규칙 숙지
6. `04-failure-and-recovery.md` — 자주 깨지는 경계와 방어선 기억하기

### 경로 C — 영역별 심화 독해 (필요할 때만)
- 마법·전투 로직 작업 전 → `11-combat-and-spell-engine.md`
- 적·스폰·SP 드랍 작업 전 → `12-enemy-spawn-and-sp-economy.md`
- 세이브·정산·스토리지 작업 전 → `13-save-core-deep-dive.md`
- AI 워크플로·실험실·아트 도구 이해 시 → `14-workflow-lab-and-art-pipeline.md`

---

## 4. 재사용 요청 포맷 (나중에 다시 생성할 때 복사)

```text
현재 코드와 정본 문서를 다시 분석해서 `docs/study/` 학습 문서 세트를 최신 상태로 덮어써 줘.

규칙:
- 저장 위치: `docs/study/` 바로 아래 고정 파일명(날짜별 폴더 생성 금지).
- 비정본 스냅샷으로 유지하고, `CLAUDE.md`·`GEMINI.md`·`AGENTS.md`·기존 정본에 연결하지 말 것.
- 문서 안의 경로는 상대 링크 대신 백틱 경로 텍스트만 사용할 것(링크 검사 회피).
- 각 문서 맨 위에 기준 날짜, git 커밋 해시(미머지 브랜치 참조 시 별도 표기), 제목 아래 한 줄 연결 설명을 넣을 것.
- 반드시 4가지 축(전체 지도 / 실제 사례 1건 끝까지 추적 / 왜 이렇게 설계했나 / 망가질 때와 경계 조건)을 포함할 것.
- JSON·설정·핵심 타입은 들여쓰기 정렬된 코드 블록으로 풀어 적을 것.
- 파일 구성은 `docs/study/README.md`의 아웃풋 포맷 표(`README.md`, `00`~`14`)를 기본으로 하되,
  새로 복잡해진 모듈이 있으면 `15-` 이후 심화 파일 추가를 먼저 제안하고 승인 후 작성할 것.
- 추측 없이 실제 코드·정본에서 확인한 사실만 쓰고, 민감 정보는 절대 적지 말 것.
- 작성 후 `node .claude/workflow.mjs check-links`와 줄 끝(LF) 상태를 확인할 것.
```
