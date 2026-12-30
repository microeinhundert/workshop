import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { commandLineRuns, type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Config, Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * How long a case may take whose command lines each start a process of their own.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * A module Node loads first that lets nothing load the Remote Control client, as a client in the middle of an edit does
 * not load; the client's entry for the stage's terms loads as it is.
 */
const CLIENT_UNLOADABLE = unindent`
  import { registerHooks } from 'node:module';

  registerHooks({
    resolve: (specifier, context, nextResolve) => {
      if (specifier === '@microeinhundert/perihelion-remote-control') {
        throw new Error('the client is in the middle of an edit');
      }

      return nextResolve(specifier, context);
    },
  });
`;

/**
 * A tool of Xcode that passes every check of it, so that a command stops where the engine is
 * looked for, on a Mac as on Linux, where none of Xcode's is asked.
 */
const PASSING_TOOL = unindent`
  #!/bin/sh
  exit 0
`;

/**
 * An engine root that is not there.
 */
const NO_ENGINE = '/nowhere/engine';

/**
 * How a case runs the command line: the variables it adds, one given as `undefined`
 * unset, and the files of the folder it runs in, a stage's where none are given.
 */
interface StageProcess {
  readonly env?: { readonly [Name in string]: string | undefined };
  readonly files?: FileTree;
}

/**
 * Runs the stage's command line in a process of its own on the arguments, with a client that
 * does not load and an engine that is not there: its exit code and what it printed.
 */
const runStage = Effect.fnUntraced(function* (
  args: readonly string[],
  {
    env = {},
    files = {
      'Perihelion.uproject': '{}',
    },
  }: StageProcess = {},
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const systemPath = yield* Config.String('PATH');

  const folder = yield* temporaryDirectory({
    'client-unloadable.mjs': CLIENT_UNLOADABLE,
    xcodebuild: PASSING_TOOL,
    xcrun: PASSING_TOOL,
    ...files,
  });

  yield* Effect.forEach(
    ['xcodebuild', 'xcrun'],
    (tool) => {
      return fileSystem.chmod(path.join(folder, tool), 0o755);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );

  return yield* commandLineRuns(import.meta.dirname)(args, {
    cwd: folder,
    env: {
      ...env,
      PATH: `${folder}:${systemPath}`,
      UNREAL_ENGINE_ROOT: NO_ENGINE,
    },
    nodeOptions: ['--import', path.join(folder, 'client-unloadable.mjs')],
  });
});

/**
 * The commands that look for the engine first, before anything of it runs.
 */
const ENGINE_COMMANDS = [['build'], ['generate'], ['test'], ['editor'], ['game'], ['capture'], ['lint']];

layer(NodeServices.layer)('The command line where the Remote Control client does not load', (it) => {
  it.effect(
    'reaches the handler of every command of the engine',
    () => {
      return Effect.gen(function* () {
        const runs = yield* Effect.forEach(
          ENGINE_COMMANDS,
          (args) => {
            return runStage(args);
          },
          {
            concurrency: 4,
          },
        );

        const reached = Array.map(runs, ({ exitCode, stderr }) => {
          return {
            exitCode,
            isStopped: String.includes(stderr, NO_ENGINE),
          };
        });

        assert.deepStrictEqual(
          reached,
          Array.map(ENGINE_COMMANDS, () => {
            return {
              exitCode: ChildProcessSpawner.ExitCode(1),
              isStopped: true,
            };
          }),
        );
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect(
    'says what does not load where a command drives the running stage, on standard error, since a failure without a message of its own is no answer',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* runStage(['remote', 'get-state']);

        assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(stdout, '');
        assert.include(stderr, 'the client is in the middle of an edit');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect(
    'says how long a command of the engine ran below everything else, a failure it did not word itself included, and on standard error alone',
    () => {
      return Effect.gen(function* () {
        const refused = yield* runStage(['lint']);
        const defect = yield* runStage(['remote', 'get-state']);

        assert.match(refused.stderr, /No Unreal Engine 5\.9 in \/nowhere\/engine[\s\S]*\nunreal:lint ran for \d+s\.\n$/u);
        assert.match(defect.stderr, /the client is in the middle of an edit[\s\S]*\nunreal:remote ran for \d+s\.\n$/u);
        assert.strictEqual(refused.stdout, '');
        assert.strictEqual(defect.stdout, '');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect.each([
    {
      args: ['generate', '--only', 'Map;Crowd'],
      error: 'Invalid value for flag --only: "Map;Crowd"',
      help: 'stage generate',
      kind: 'a flag',
    },
    {
      args: ['compare', 'nonsense'],
      error: 'Unknown subcommand "nonsense"',
      help: 'stage compare <subcommand>',
      kind: 'a command there is none of',
    },
  ])(
    'refuses $kind on standard error, the help included, since standard output holds an answer alone',
    ({ args, error, help }) => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* runStage(args);

        assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(stdout, '');
        assert.include(stderr, help);
        assert.include(stderr, error);
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect(
    'answers the help it is asked for on standard output',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* runStage(['profile', 'gpu', '--help']);

        assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(0));
        assert.strictEqual(stderr, '');
        assert.include(stdout, 'stage profile gpu');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect(
    'says on standard error why it cannot start, where there is no home folder for the engine line',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* runStage(['build'], {
          env: {
            HOME: undefined,
          },
        });

        assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(stdout, '');
        assert.include(stderr, 'HOME');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect(
    'refuses a folder that is no stage, on standard error, before a check could read nothing there and pass',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* runStage(['comments'], {
          files: {},
        });

        assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(stdout, '');
        assert.match(stderr, /holds no Perihelion\.uproject.*npm scripts/u);
        assert.notInclude(stderr, '    at ');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect(
    'answers the help in a folder that is no stage',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stdout } = yield* runStage(['comments', '--help'], {
          files: {},
        });

        assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(0));
        assert.include(stdout, 'stage comments');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
