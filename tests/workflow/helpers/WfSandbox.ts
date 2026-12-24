/**
 * 워크플로우 도구(`.claude/workflow.mjs`)와 편집 잠금 훅을 실제 프로세스로 시험하는 도우미 파사드.
 *
 * 내부 구현은 책임별 4개 모듈(`WfSandboxCore` · `WfCliRunner` · `WfAgyHooks` · `WfAgyLinkedHook`)로
 * 분리했고, 기존 테스트 17개 파일의 import 경로 호환을 위해 공개 심볼 32개만 명시적으로 재노출한다.
 * 내부 공유 헬퍼(`ROOT` · `sandboxRootOf` · `envFor` · `envWithIsolatedTmp` ·
 * `prepareAgySessionCheckInvocation`) 유출을 막기 위해 `export *`는 사용하지 않는다.
 */

export {
  type AgyGateHookOptions,
  type AgyHumanGateOptions,
  type AgySessionCheckOptions,
  type AgyThinkingGateOptions,
  type AllowedHumanGateEnvKey,
  prepareAgyGateInvocation,
  prepareAgyThinkingGateInvocation,
  runAgyGateHook,
  runAgyHumanGateHook,
  runAgySessionCheckHook,
  runAgyThinkingGateHook,
} from './WfAgyHooks';
export {
  type LinkedAgyDirectPrefix,
  type LinkedAgyHookMode,
  type LinkedAgyHookName,
  type LinkedAgyHookOptions,
  runLinkedAgyHook,
} from './WfAgyLinkedHook';
export {
  probeDirectCommandArgvInPlatformShell,
  runFakePnpm,
  runGateHook,
  runLinkedGateHook,
  runWf,
  runWfFromSubdir,
} from './WfCliRunner';
export {
  assertPathWithinSandbox,
  cleanupSandboxes,
  createRepoLinkAlias,
  DELIVERED_PHASES,
  git,
  makeRepo,
  type RepoOptions,
  type RunResult,
  type SandboxState,
  stubDoc,
} from './WfSandboxCore';
