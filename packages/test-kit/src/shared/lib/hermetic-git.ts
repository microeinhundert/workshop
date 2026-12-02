import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, String, Struct } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * Environment variables a test's git runs with beside the inherited ones, such as `GIT_COMMITTER_DATE`.
 */
type GitEnvironment = { readonly [Name in string]: string };

/**
 * The environment every test git runs with, beside its own global configuration: no system configuration, so the
 * machine's settings (commit signing, push negotiation, hooks) neither slow a test down nor change what it sees, a fixed
 * author and committer, so a commit needs no configuration, and `main` as the first branch of a new repository.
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
 * The variables a test's git does not inherit, each set to `undefined` to remove it: those that point git at another
 * repository, work tree, index or object store, or add configuration, which a git hook running the tests sets (a
 * pre-commit hook runs with `GIT_DIR` and `GIT_INDEX_FILE`), so git acts on `cwd` alone.
 */
const REDIRECTING_GIT = {
  GIT_ALTERNATE_OBJECT_DIRECTORIES: undefined,
  GIT_COMMON_DIR: undefined,
  GIT_CONFIG: undefined,
  GIT_CONFIG_PARAMETERS: undefined,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_NAMESPACE: undefined,
  GIT_OBJECT_DIRECTORY: undefined,
  GIT_PREFIX: undefined,
  GIT_WORK_TREE: undefined,
} as const satisfies { readonly [Name in string]: undefined };

/**
 * Runs git in `cwd` with no configuration of the machine's and a fixed identity, beside the given environment, and
 * returns its trimmed standard output, with no variable inherited from a git that runs the test pointing it elsewhere. Its global configuration is an empty temporary file of its own, removed once it
 * ends: never `/dev/null`, which a `git config --global` would replace with a regular file for every process of the
 * machine. A git that exits with an error fails the test at its setup, with what git wrote to standard error. Every test
 * helper that runs git runs it through this.
 */
export const git = Effect.fnUntraced(function* (cwd: string, args: readonly string[], env: GitEnvironment = {}) {
  const fileSystem = yield* FileSystem.FileSystem;

  const { exitCode, stderr, stdout } = yield* Effect.scoped(
    Effect.flatMap(fileSystem.makeTempFileScoped(), (globalConfig) => {
      return runProcess(
        ChildProcess.make('git', args, {
          cwd,
          env: Struct.assign(
            {
              ...REDIRECTING_GIT,
              ...HERMETIC_GIT,
              GIT_CONFIG_GLOBAL: globalConfig,
            },
            env,
          ),
          extendEnv: true,
          forceKillAfter: Duration.seconds(1),
          stdin: 'ignore',
        }),
      );
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* Effect.die(`git ${Array.join(args, ' ')} exited with ${exitCode} in ${cwd}: ${String.trim(stderr)}`);
  }

  return String.trim(stdout);
});
