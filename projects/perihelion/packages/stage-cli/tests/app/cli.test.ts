import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Config, Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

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
 * An `xcodebuild` that says its license is not accepted, so that a command stops at its first check.
 */
const LICENSE_REFUSED = unindent`
  #!/bin/sh
  echo 'the stand-in license is not accepted' >&2
  exit 69
`;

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
 * does not load and an Xcode whose license is not accepted: its exit code and what it printed.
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
    xcodebuild: LICENSE_REFUSED,
    ...files,
  });

  yield* fileSystem.chmod(path.join(folder, 'xcodebuild'), 0o755);

  return yield* runProcess(
    ChildProcess.make('node', ['--import', path.join(folder, 'client-unloadable.mjs'), path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts'), ...args], {
      cwd: folder,
      env: {
        ...env,
        PATH: `${folder}:${systemPath}`,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

/**
 * The commands that check Xcode first, before anything of the engine runs.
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
            isRefused: String.includes(stderr, 'the stand-in license is not accepted'),
          };
        });

        assert.deepStrictEqual(
          reached,
          Array.map(ENGINE_COMMANDS, () => {
            return {
              exitCode: ChildProcessSpawner.ExitCode(1),
              isRefused: true,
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

        assert.match(refused.stderr, /the stand-in license is not accepted[\s\S]*\nunreal:lint ran for \d+s\.\n$/u);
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
