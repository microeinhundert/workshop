import { runProcess } from '@studio/effect-kit';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Path, String, Struct } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * Environment variables a test's git runs with beside the inherited ones, such as `GIT_COMMITTER_DATE`.
 */
type GitEnvironment = { readonly [Name in string]: string };

/**
 * The environment every test git runs with: no global or system configuration, so the machine's settings (commit
 * signing, push negotiation) neither slow a test down nor change what it sees.
 */
const HERMETIC_GIT = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};

/**
 * Runs git in `cwd` with a fixed identity and no configuration of the machine's, and returns its trimmed standard
 * output. A git that exits with an error fails the test at its setup, with what git wrote to standard error.
 */
export const git = Effect.fnUntraced(function* (cwd: string, args: readonly string[], env: GitEnvironment = {}) {
  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'init.defaultBranch=main', ...args], {
      cwd,
      env: Struct.assign(HERMETIC_GIT, env),
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* Effect.die(`git ${Array.join(args, ' ')} exited with ${exitCode} in ${cwd}: ${String.trim(stderr)}`);
  }

  return String.trim(stdout);
});

/**
 * Commits every change of the working copy with the given message at the given date, and returns the new commit.
 */
export const commitAll = Effect.fnUntraced(function* (root: string, message: string, date: string) {
  yield* git(root, ['add', '--all']);

  yield* git(root, ['commit', '--quiet', '--allow-empty', '-m', message], {
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  });

  return yield* git(root, ['rev-parse', 'HEAD']);
});

/**
 * A temporary clone of a bare repository, removed with the scope: one commit on `main`, pushed to `origin/main`, which
 * the clone tracks, and the clone checked out on `main`.
 */
export const clonedRepository = Effect.gen(function* () {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const origin = path.join(folder, 'origin.git');
  const root = path.join(folder, 'clone');

  yield* git(folder, ['init', '--quiet', '--bare', origin]);
  yield* git(folder, ['clone', '--quiet', origin, root]);
  yield* git(root, ['checkout', '--quiet', '-b', 'main']);
  const first = yield* commitAll(root, 'first', '2026-01-01T10:00:00Z');
  yield* git(root, ['push', '--quiet', '-u', 'origin', 'main']);

  return {
    first,
    origin,
    root,
  };
});

/**
 * How long a test that builds several clones and runs a check over them may take: git starts dozens of processes, which
 * a machine loaded by other work slows past Vitest's default of 5 seconds.
 */
export const GIT_SCENARIO_TIMEOUT = Duration.toMillis(Duration.seconds(30));
