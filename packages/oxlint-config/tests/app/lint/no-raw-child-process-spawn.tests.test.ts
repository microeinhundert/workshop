import { noRawChildProcessSpawn } from '#src/app/lint/no-raw-child-process-spawn.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a helper of the service that hides the standard error and the exit code, in a test.
 */
const ERROR = {
  messageId: 'helperInTests',
};

/**
 * The path of a test module of a package.
 */
const TEST_FILE = '/repository/packages/kit/tests/app/cli.test.ts';

/**
 * Source that imports the service and holds the body in a generator.
 */
const withService = (body: string): string => {
  return `import { ChildProcessSpawner } from 'effect/process';\nconst run = function* () { ${body} };`;
};

ruleTester.run('studio/no-raw-child-process-spawn in tests', noRawChildProcessSpawn, {
  invalid: [
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; const text = yield* spawner.string(command, { includeStderr: true });'),
      errors: [ERROR],
      filename: TEST_FILE,
      name: 'the helper string in a test',
    },
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; return spawner.lines(command);'),
      errors: [ERROR],
      filename: '/repository/apps/docs/tests/helpers/pages.ts',
      name: 'the helper lines in a test helper',
    },
    {
      code: withService('const { exitCode, lines, string } = yield* ChildProcessSpawner.ChildProcessSpawner;'),
      errors: [ERROR, ERROR],
      filename: TEST_FILE,
      name: 'the helpers string and lines destructured in a test',
    },
    {
      code: withService('const { spawn } = yield* ChildProcessSpawner.ChildProcessSpawner;'),
      errors: [
        {
          messageId: 'rawSpawn',
        },
      ],
      filename: TEST_FILE,
      name: 'a destructured spawn in a test, reported as a raw spawn',
    },
  ],
  valid: [
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; const code = yield* spawner.exitCode(command); return spawner.streamString(command);'),
      filename: TEST_FILE,
      name: 'the helpers exitCode and streamString in a test',
    },
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; const text = yield* spawner.string(command);'),
      filename: '/repository/packages/kit/src/app/contests/run.ts',
      name: 'the helper string in a source module whose path only contains tests',
    },
    {
      code: "import { ChildProcessSpawner } from 'effect/process';\nconst withFake = (spawner: (typeof ChildProcessSpawner.ChildProcessSpawner)['Service']) => ChildProcessSpawner.make((command) => spawner.string(command));",
      filename: TEST_FILE,
      name: 'a stand-in spawner of a test delegating to another spawner',
    },
  ],
});
