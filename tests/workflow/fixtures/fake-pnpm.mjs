// @ts-check
/**
 * 시험용 임시 저장소에서 `pnpm` 자리에 놓는 가짜.
 *
 * `tests/workflow/helpers/WfSandbox.ts`의 `makeRepo`가 이 파일을 임시 폴더의 `bin/`에 복사하고, 그 옆에
 * `pnpm.cmd`(Windows)와 `pnpm`(그 밖의 OS)을 한 줄짜리로 만들어 둘 다 이 파일을 부르게 한다. 인자
 * 해석을 여기 한 곳에 두는 이유는 `cmd` 배치 파일이 `=`를 인자 구분자로 잘라서 `--outputFile=<경로>`가
 * 두 조각으로 나뉘기 때문이다.
 *
 * 개발 도구가 설치되지 않은 임시 폴더에서 `workflow.mjs`가 통합 검사를 돌릴 수 있게 하는 것이 목적이라,
 * 실제 검사는 하지 않고 정해진 대로 끝난다.
 *
 * - `exec tsc …`, `exec biome …`(`check`·`lint` 모두): 성공.
 * - `exec vitest run … --outputFile=<경로>`:
 *   - 기본: 「실패 0건」인 최소한의 결과 파일을 쓰고 성공.
 *   - `WF_SHIM_FAIL=vitest`: 통합 검사 실패 결과와 종료 코드 1.
 *   - `WF_SHIM_FAIL=vitest-red`·`vitest-red-multi`·`vitest-red-wrong-file`: `ready-impl` JSON 검증용
 *     결과 파일(`testResults`)과 실제 실패 신호(`stderr` 배너 + `stdout` 요약), 종료 코드 1.
 *     `WF_SHIM_EXPECT_TEST`가 있으면 `.test.ts` 인자가 정확히 `[expected]` 1개가 아닐 때 종료 코드 2.
 *   - `WF_SHIM_FAIL=vitest-must-not-run`: 호출되면 종료 코드 2.
 * - `--outputFile`이 없는 `exec vitest run …`(일반 단건 실행): 기본 성공 (`vitest-must-not-run`만 종료 코드 2).
 * - 환경변수 `WF_SHIM_FAIL=biome-format`: `exec biome check`만 형식 차이 출력과 실패 종료 코드를 내고
 *   `exec biome lint`는 성공한다. 통합 검사는 이 조합을 「형식 차이만 있다」로 읽는다.
 * - `WF_SHIM_FAIL`은 이 파일만 읽는다.
 * - 그 밖의 호출: 종료 코드 2. 지원하지 않는 명령이 조용히 성공하면 도구의 버그가 테스트에서 가려진다.
 */

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const [sub, tool, ...rest] = args;

function stripQuotes(s) {
  return s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s;
}

/**
 * `--outputFile=<경로>` 또는 `--outputFile <경로>`에서 경로를 뽑는다. 없으면 null이다.
 * @param {string[]} list
 * @returns {string | null}
 */
function outputFileArg(list) {
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.startsWith('--outputFile=')) return stripQuotes(a.slice('--outputFile='.length));
    if (a === '--outputFile' && i + 1 < list.length) return stripQuotes(list[i + 1]);
  }
  return null;
}

/** vitest JSON 리포터가 내는 모양 가운데 `verify.mjs`가 읽는 부분만 채운 「전부 통과」 결과. */
function passingResult() {
  return {
    numTotalTestSuites: 1,
    numPassedTestSuites: 1,
    numFailedTestSuites: 0,
    numPendingTestSuites: 0,
    numTotalTests: 1,
    numPassedTests: 1,
    numFailedTests: 0,
    numPendingTests: 0,
    numTodoTests: 0,
    startTime: Date.now(),
    success: true,
    // `verify.mjs`는 파일 수를 이 배열의 길이로 센다(`numTotalTestSuites`는 describe까지 센다).
    testResults: [
      {
        name: 'tests/game/shared/FakeShim.test.ts',
        status: 'passed',
        message: '',
        assertionResults: [],
      },
    ],
  };
}

/** 테스트 하나가 실패한 결과. 실패 메시지에 왜 실패했는지를 남겨 출력에서 알아볼 수 있게 한다. */
function failingResult() {
  return {
    ...passingResult(),
    numPassedTestSuites: 0,
    numFailedTestSuites: 1,
    numPassedTests: 0,
    numFailedTests: 1,
    success: false,
    testResults: [
      {
        name: 'tests/game/shared/FakeShim.test.ts',
        status: 'failed',
        message: '',
        assertionResults: [
          {
            fullName: '가짜 pnpm > WF_SHIM_FAIL=vitest로 만든 실패',
            status: 'failed',
            failureMessages: ['WF_SHIM_FAIL=vitest'],
          },
        ],
      },
    ],
  };
}

if (sub !== 'exec') {
  process.stderr.write(`fake pnpm: 지원하지 않는 호출이다: pnpm ${args.join(' ')}\n`);
  process.exit(2);
} else if (tool === 'biome' && rest[0] === 'check' && process.env.WF_SHIM_FAIL === 'biome-format') {
  process.stdout.write('  i The following files need to be formatted:\n  \n  - x.ts\n');
  process.exit(1);
} else if (tool === 'tsc' || tool === 'biome') {
  process.exit(0);
} else if (tool === 'vitest') {
  const mode = process.env.WF_SHIM_FAIL;
  if (mode === 'vitest-must-not-run') {
    process.stderr.write('fake pnpm: vitest must not run in this scenario\n');
    process.exit(2);
  }
  const out = outputFileArg(rest);
  if (out === null) {
    process.exit(0);
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (mode === 'vitest-red' || mode === 'vitest-red-multi' || mode === 'vitest-red-wrong-file') {
    const testArgs = rest.filter((a) => a.endsWith('.test.ts'));
    const expected = process.env.WF_SHIM_EXPECT_TEST;
    if (expected && (testArgs.length !== 1 || testArgs[0] !== expected)) {
      process.stderr.write(`fake pnpm: expected [${expected}] but got [${testArgs.join(', ')}]\n`);
      process.exit(2);
    }
    const target = testArgs[0] ?? 'tests/game/shared/FakeShim.test.ts';
    const targetAbs = path.resolve(process.cwd(), target).split(path.sep).join('/');
    const otherAbs = path
      .resolve(process.cwd(), 'tests/workflow/Other.test.ts')
      .split(path.sep)
      .join('/');

    if (mode === 'vitest-red-multi') {
      fs.writeFileSync(
        out,
        JSON.stringify({
          ...failingResult(),
          numTotalTestSuites: 2,
          numPassedTestSuites: 1,
          numFailedTestSuites: 1,
          testResults: [
            { name: targetAbs, status: 'failed', message: '', assertionResults: [] },
            { name: otherAbs, status: 'passed', message: '', assertionResults: [] },
          ],
        }),
      );
      process.stderr.write(
        `\n⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯\n\n FAIL  ${target} > simulated RED failure\n⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯\n`,
      );
      process.stdout.write(
        '\n Test Files  1 failed | 1 passed (2)\n      Tests  1 failed | 1 passed (2)\n',
      );
      process.exit(1);
    }
    if (mode === 'vitest-red-wrong-file') {
      fs.writeFileSync(
        out,
        JSON.stringify({
          ...failingResult(),
          testResults: [{ name: otherAbs, status: 'failed', message: '', assertionResults: [] }],
        }),
      );
      process.stderr.write(
        '\n⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯\n\n FAIL  tests/workflow/Other.test.ts > wrong file failure\n⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯\n',
      );
      process.stdout.write('\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n');
      process.exit(1);
    }
    fs.writeFileSync(
      out,
      JSON.stringify({
        ...failingResult(),
        testResults: [{ name: targetAbs, status: 'failed', message: '', assertionResults: [] }],
      }),
    );
    process.stderr.write(
      `\n⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯\n\n FAIL  ${target} > simulated RED failure\n⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯\n`,
    );
    process.stdout.write('\n Test Files  1 failed (1)\n      Tests  1 failed (1)\n');
    process.exit(1);
  }
  const fail = mode === 'vitest';
  fs.writeFileSync(out, JSON.stringify(fail ? failingResult() : passingResult()));
  process.exit(fail ? 1 : 0);
} else {
  process.stderr.write(`fake pnpm: 지원하지 않는 도구다: ${tool}\n`);
  process.exit(2);
}
