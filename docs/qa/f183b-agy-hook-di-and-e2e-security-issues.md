# F183b-1 (`human-gates-agy` DI 분리 및 테스트 정리) — 보안 점검 결과

- **날짜:** 2026-12-24
- **브랜치:** `feat/f183b-agy-hook-di-and-e2e`
- **기준 커밋(BASE):** `56b05d406d852ef43b4da6e5e2081e038f2fc01a`
- **점검 커밋(HEAD):** `fe1adcb12cb7192be0e38405744653db00c8b429`
- **도구:** `gstack-cso-launcher.exe` (`--diff --base 56b05d406d852ef43b4da6e5e2081e038f2fc01a`, run `1798093190895-2907179205b58804`, `status=finished`, `completeness=partial`, `findings=0`)

---

## 1. 점검 범위 및 스냅샷 제외 고지

`gstack-cso` diff 스냅샷 정책은 `.agents/**`와 `.claude/**`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`를 호스트 의존성·에이전트 설정·실행 구성 제외 대상으로 분류하므로, 이번 변경의 핵심 파일인 `.agents/hooks/human-gates-agy.mjs`와 `.claude/workflow-state.json`은 스냅샷 `read` 목록에서 제외되었다. 대신 `gstack-cso history`로 반환된 `56b05d4..fe1adcb` 구간의 전체 diff(변경 파일 7개)를 기준으로 정적 보안 감사를 수행했다. 또한 자격 있는 외부 스캐너(Gitleaks, OSV-Scanner, Semgrep, zizmor, Trivy, Schemathesis)는 이번 실행에서 동작하지 않았고, 독립 에이전트 반증 대신 순차 반증 점검으로 진행했다.

CSO 완료(`finish`) 이후 미변경 문맥 확인 차원에서 `checkLocalFeatureBranch`와 `isHeadOnFeatureBranch`의 구현 본문도 별도로 확인했으며, 두 함수는 모두 파일시스템 직접 읽기(`fs.statSync`·`fs.readFileSync`)만 수행하고 `process.env`나 외부 `git` 프로세스를 호출하지 않는다.

## 2. 발견 사항

평가 범위 내 근거가 성립하는 보안 취약점(Supported Findings)은 **0건**이다 (`No supported findings in the assessed scope.`).

### 반증 후 취약점에서 제외한 관찰 사항

| # | 위치 | 검토 내용 및 반증 근거 | 처리 |
|---|---|---|---|
| N-1 | `.agents/hooks/human-gates-agy.mjs` (`matchAutoAllowCommand`) | 일반 객체로 `deps.env`를 주입하는 테스트·인프로세스 호출에서는 `deps.env.GH_REPO`와 `deps.env.CLAUDE_PROJECT_DIR` 조회가 대소문자를 구분해 소문자 키(`gh_repo` 등)를 놓칠 수 있다. 다만 프로덕션 CLI(`main()`)는 Windows Node의 대소문자 무관 `process.env`를 사용하고 외부 입력에서 `deps`나 `env`를 받지 않으므로 공격자가 진입할 경로가 없다. | 기록 전용 (취약점 제외) |
| N-2 | `.agents/hooks/human-gates-agy.mjs` (`evaluateHumanGate`) | `evaluateHumanGate`가 모듈 export로 공개되어 같은 프로세스 안의 호출자가 `deps`를 주입해 정책을 바꿀 수 있다. 그러나 실제 신뢰 경계는 CLI 진입점(`main()`)이고, `main()`은 `stdin`에서 받은 `payload`의 어떤 의존성 키도 읽지 않은 채 `evaluateHumanGate(payload)`만 호출하므로 경계 침해가 성립하지 않는다. | 기록 전용 (취약점 제외) |

## 3. 이상 없음 확인 항목 (OWASP Top 10:2025 · ASVS 5.0.0 · OWASP LLM/Agentic 2026 · STRIDE)

- **신뢰 경계 및 DI 전달 완결성 (`OWASP LLM/Agentic 2026`):** `main()`은 `JSON.parse(raw)` 결과를 두 번째 인자 없이 `evaluateHumanGate(payload)`로만 넘긴다. `evaluateHumanGate`는 진입부 `resolveDeps(deps)`에서 의존성 객체를 한 번 확정해 `checkLocalFeatureBranch`·`isHeadOnFeatureBranch`·`hasExactRepoFile`·`isSameRealPath`·`env`를 모든 중첩 분기에 일관 전달한다.
- **경로 검증 및 순회 차단 (`OWASP A01` · `ASVS v5.0.0-5.3.2`):** `isValidRepoPathToken`과 `isAllowedAssetMetaPath`는 경로 문법 검사를 파일 존재 여부와 독립적으로 수행하며, `hasExactRepoFile`은 이를 선행 호출한 뒤 심볼릭 링크·하드 링크·대소문자 변조·예약 장치명을 거부한다.
- **명령 주입 차단 (`OWASP A05` · `ASVS v5.0.0-1.2.5`):** `areAllPathsUntrackedInGit`은 `execFileSync('git', ['ls-files', '--', ...relPaths], { cwd: root, env, ... })` 형태로 인자 배열과 `--` 구분자를 사용하고 `resolvedDeps.env`를 그대로 전달한다. 새 네트워크 호출·동적 실행·외부 패키지 추가는 없다.
- **예외 시 안전 실패 (`OWASP A10` · `ASVS v5.0.0-16.5.3`):** `payload`가 `null`·비객체·배열이거나 평가 도중 예기치 않은 예외가 발생하면 `evaluateHumanGate`가 `force_ask`로 안전하게 닫히고, `main()`의 `JSON.parse` 실패 역시 기존처럼 `force_ask`를 출력한다. `areAllPathsUntrackedInGit`이 실행 실패나 추적 파일 존재로 `false`를 반환하는 경우는 기존과 동일하게 `null`(빈 stdout 기본 정책 위임)로 처리한다.
- **비밀값 및 공급망 (`secrets` · `dependencies` · `ci-cd`):** `56b05d4..fe1adcb` 변경 파일 7개에서 자격증명·API 키·비밀값 노출은 확인되지 않았고, 의존성 매니페스트나 CI 워크플로 변경은 없다.

## 4. 미검증 항목 및 잔여 위험

- `gstack-cso` 스냅샷 제외 정책으로 인해 변경되지 않은 `.agents/hooks/shell-parser-agy.mjs` 및 `human-gates-agy.mjs`의 diff 밖 본문은 CSO 런타임 안에서 직접 `read`되지 않았다.
- 외부 정적 스캐너 6종은 실행되지 않았으므로, 추후 CI 또는 Docker 환경에서 전체 스캔이 필요하면 별도 실행한다.

## 5. 판정

**통과** — `fe1adcb` 기준 `gstack-cso` 평가 범위 내 미해결 보안 이슈 0건 (`completeness=partial`, 스냅샷 제외 사유 명시).
