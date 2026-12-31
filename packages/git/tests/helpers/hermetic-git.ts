import { Array, Duration, Effect, FileSystem, type PlatformError, type Scope, String, Struct } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { gitRunWithin, REDIRECTING_GIT } from '#src/shared/lib/git-run.ts';

/**
 * Environment variables a test's git runs with beside the inherited ones, such as `GIT_COMMITTER_DATE`.
 */
type GitEnvironment = { readonly [Name in string]: string };

/**
 * The environment every test git runs with, beside its own global configuration: no system configuration, so the
 * machine's settings (commit signing, push negotiation, hooks) neither slow a test down nor change what it sees, a
 * fixed author and committer, so a commit needs no configuration, and `main` as the first branch of a new repository.
 */
const HERMETIC_GIT = {
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_AUTHOR_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'init.defaultBranch',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_VALUE_0: 'main',
} as const satisfies GitEnvironment;

/**
 * The committer of a commit GitHub makes, such as a pull request it merged.
 */
export const BY_GITHUB = {
  GIT_COMMITTER_EMAIL: 'noreply@github.com',
  GIT_COMMITTER_NAME: 'GitHub',
} as const satisfies GitEnvironment;

/**
 * How long a test's own git call may take: far above what a commit or a clone
 * of a fixture takes on a loaded machine, so only a git that hangs meets it.
 */
const TEST_GIT_DEADLINE = Duration.minutes(2);

/**
 * The environment a hermetic git runs with, given the empty file it reads as its global configuration.
 */
const hermeticEnvironment = (globalConfig: string) => {
  return {
    ...REDIRECTING_GIT,
    ...HERMETIC_GIT,
    GIT_CONFIG_GLOBAL: globalConfig,
  };
};

/**
 * Runs git in `cwd` with no configuration of the machine's and a fixed identity, beside the given
 * environment, and returns its trimmed standard output, with no variable inherited from a git that runs
 * the test pointing it elsewhere. Its global configuration is an empty temporary file of its own, removed
 * once it ends: never `/dev/null`, which a `git config --global` would replace with a regular file for
 * every process of the machine. A git that exits with an error, or does not run to one, fails the test at
 * its setup, with what git wrote to standard error. Every test helper that runs git runs it through this.
 */
export const git = Effect.fnUntraced(function* (cwd: string, args: readonly string[], env: GitEnvironment = {}) {
  const fileSystem = yield* FileSystem.FileSystem;

  const { exitCode, stderr, stdout } = yield* Effect.scoped(
    Effect.flatMap(fileSystem.makeTempFileScoped(), (globalConfig) => {
      return gitRunWithin(cwd, args, {
        deadline: TEST_GIT_DEADLINE,
        environment: Struct.assign(hermeticEnvironment(globalConfig), env),
      });
    }),
  ).pipe(Effect.catchTag('GitFailed', Effect.die));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* Effect.die(`git ${Array.join(args, ' ')} exited with ${exitCode} in ${cwd}: ${String.trim(stderr)}`);
  }

  return String.trim(stdout);
});

/**
 * Runs the code under test, whichever git it starts, in the environment `git` gives a test's own calls: the
 * spawner it uses starts every standard command with no configuration of the machine's (an empty global
 * configuration of its own, removed when the caller's scope closes), the fixed identity and none of the
 * variables that point git elsewhere, over the command's own environment. Use it where a test reads what git
 * reports through the code under test (a remote's URL, a configured value), since a developer's
 * `url.<base>.insteadOf` or signing setting would otherwise change the result on one machine and not on another.
 *
 * Only a standard command is changed: a piped command (`PipedCommand`) passes through unchanged. Only the effect given
 * sees the replacement: a service that captured the spawner when its layer was built keeps the real one. The effect
 * shares the caller's scope (the file included), so a resource it leaves in scope stays open for the caller.
 */
export const hermeticGit = Effect.fnUntraced(function* <Success, Failure, Requirements>(
  effect: Effect.Effect<Success, Failure, Requirements>,
): Effect.fn.Return<Success, Failure | PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | Exclude<Requirements, ChildProcessSpawner.ChildProcessSpawner> | FileSystem.FileSystem | Scope.Scope> {
  const fileSystem = yield* FileSystem.FileSystem;
  const globalConfig = yield* fileSystem.makeTempFileScoped();
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const hermetic = ChildProcessSpawner.make((command) => {
    if (!ChildProcess.isStandardCommand(command)) {
      return childProcessSpawner.spawn(command);
    }

    return childProcessSpawner.spawn(
      ChildProcess.make(command.command, command.args, {
        ...command.options,
        env: Struct.assign(
          {
            ...command.options.env,
          },
          hermeticEnvironment(globalConfig),
        ),
      }),
    );
  });

  return yield* Effect.provideService(effect, ChildProcessSpawner.ChildProcessSpawner, hermetic);
});
