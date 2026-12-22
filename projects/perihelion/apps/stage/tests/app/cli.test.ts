import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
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
 * Runs the stage's command line in a process of its own on the arguments, with a client that does not load and an Xcode
 * whose license is not accepted: its exit code and what it printed.
 */
const runStage = Effect.fnUntraced(function* (args: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const systemPath = yield* Config.String('PATH');

  const folder = yield* temporaryDirectory({
    'client-unloadable.mjs': CLIENT_UNLOADABLE,
    xcodebuild: LICENSE_REFUSED,
  });

  yield* fileSystem.chmod(path.join(folder, 'xcodebuild'), 0o755);

  return yield* runProcess(
    ChildProcess.make('node', ['--import', path.join(folder, 'client-unloadable.mjs'), path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts'), ...args], {
      env: {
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
        const runs = yield* Effect.forEach(ENGINE_COMMANDS, runStage, {
          concurrency: 4,
        });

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
    'says what does not load where a command drives the running stage',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* runStage(['remote', 'get-state']);

        assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(String.concat(stdout, stderr), 'the client is in the middle of an edit');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
