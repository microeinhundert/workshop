import { noRawChildProcessSpawn } from '#src/app/lint/no-raw-child-process-spawn.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a raw `spawn`.
 */
const RAW = {
  messageId: 'rawSpawn',
};

/**
 * The diagnostic of a helper that hides the standard error, in a test.
 */
const HELPER = {
  messageId: 'helperInTests',
};

/**
 * The path of a test module of a package.
 */
const TEST_FILE = '/repository/packages/kit/tests/app/cli.test.ts';

/**
 * Source that imports the service the way the code base does, then runs the body in a generator.
 */
const withService = (body: string): string => {
  return `import { ChildProcessSpawner } from 'effect/process';\nconst run = function* () { const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; ${body} };`;
};

/**
 * Source that imports the process module, then runs the body in a generator.
 */
const withProcess = (body: string): string => {
  return `import { ChildProcess } from 'effect/process';\nconst run = function* () { ${body} };`;
};

ruleTester.run('house/no-raw-child-process-spawn', noRawChildProcessSpawn, {
  invalid: [
    {
      code: withProcess("yield* ChildProcess.make('x');"),
      errors: [RAW],
      name: 'a command yielded in place',
    },
    {
      code: withProcess("const command = ChildProcess.make('x'); yield* command;"),
      errors: [RAW],
      name: 'a command bound to a const, yielded',
    },
    {
      code: withProcess('yield* ChildProcess.make`git status`;'),
      errors: [RAW],
      name: 'a template command yielded in place',
    },
    {
      code: withProcess("const command = ChildProcess.make({ cwd: 'x' })`git status`; yield* command;"),
      errors: [RAW],
      name: 'a template command with options, bound to a const, yielded',
    },
    {
      code: withService('yield* spawner.spawn(command);'),
      errors: [RAW],
      name: 'the method of the yielded service',
    },
    {
      code: withService('const again = spawner; yield* again.spawn(command);'),
      errors: [RAW],
      name: 'a const bound to the spawner',
    },
    {
      code: withService('const start = spawner.spawn;'),
      errors: [RAW],
      name: 'spawn taken as a value',
    },
    {
      code: "import { ChildProcessSpawner } from 'effect/process';\nconst run = function* () { yield* (yield* ChildProcessSpawner.ChildProcessSpawner).spawn(command); };",
      errors: [RAW],
      name: 'the method of the service yielded in place',
    },
    {
      code: "import { ChildProcessSpawner as Spawner } from 'effect/process';\nconst run = function* () { const spawner = yield* Spawner.ChildProcessSpawner; yield* spawner.spawn(command); };",
      errors: [RAW],
      name: 'an aliased import',
    },
    {
      code: withService('yield* spawner.string(command);'),
      errors: [HELPER],
      filename: TEST_FILE,
      name: 'the helper string in a test',
    },
    {
      code: withService('return spawner.lines(command);'),
      errors: [HELPER],
      filename: TEST_FILE,
      name: 'the helper lines in a test',
    },
    {
      code: withService('yield* spawner.exitCode(command);'),
      errors: [
        {
          message:
            'The service’s `exitCode` fails with an untyped `PlatformError` when a signal ends the process, so a crashed command reads as one that could not be run. Run it through `runProcess` from `@microeinhundert/effect-kit`, whose result carries the exit code and which fails with `ProcessSignalled` then; its command may pass `stdout` and `stderr` through (`inherit`).',
        },
      ],
      name: 'the helper exitCode, whose failure hides a signal',
    },
    {
      code: withService('yield* spawner.exitCode(command);'),
      errors: [
        {
          messageId: 'untypedSignal',
        },
      ],
      filename: TEST_FILE,
      name: 'the helper exitCode in a test',
    },
  ],
  valid: [
    {
      code: withProcess("const command = ChildProcess.make('x'); yield* runProcess(command);"),
      name: 'a command given to the primitive',
    },
    {
      code: withService('yield* spawner.string(command); return spawner.streamLines(command);'),
      name: 'the draining helpers',
    },
    {
      code: withService('const handle = yield* start(command); return yield* handle.exitCode;'),
      name: 'the exit code of a handle',
    },
    {
      code: withService('return spawner.streamString(command);'),
      filename: TEST_FILE,
      name: 'a draining helper in a test',
    },
    {
      code: withService('yield* spawner.string(command);'),
      filename: '/repository/packages/kit/src/app/contests/run.ts',
      name: 'the helper string in a source module whose path only contains tests',
    },
    {
      code: withService('return ChildProcessSpawner.make((command) => spawner.spawn(command));'),
      name: 'a spawner implementation delegating to another spawner',
    },
    {
      code: withService('return ChildProcessSpawner.make((command) => spawner.string(command));'),
      filename: TEST_FILE,
      name: 'a stand-in spawner of a test delegating to another spawner',
    },
    {
      code: 'const run = (child) => child.spawn(command);',
      name: 'a spawn that is no spawner of the service',
    },
  ],
});
