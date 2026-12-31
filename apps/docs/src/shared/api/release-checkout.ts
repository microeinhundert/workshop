import { runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { gitStdout, verifyCommit } from '@microeinhundert/git';
import { Array, Duration, Effect, FileSystem, Option, Path, pipe, type Scope, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { ReleaseBuildFailed } from '#src/shared/model/released-build-failures.ts';

/**
 * How long a git command of the checkout may take: a fetch of one commit and its history, or a checkout of the tree.
 */
const GIT_DEADLINE = Duration.minutes(5);

/**
 * How long the install of a checkout may take.
 */
const INSTALL_DEADLINE = Duration.minutes(20);

/**
 * How long the build of a docs app of a checkout may take, the workspaces it is built from included.
 */
const BUILD_DEADLINE = Duration.minutes(30);

/**
 * What the commands of a checkout add to the environment they inherit: no telemetry from the tools they start.
 */
const QUIET = {
  DO_NOT_TRACK: '1',
};

/**
 * The last lines of a command's output, which say why it failed.
 */
const tailOf = (output: string) => {
  return pipe(output, String.split('\n'), Array.takeRight(30), Array.join('\n'));
};

/**
 * A command run in the checkout: what it is called in a failure, its arguments,
 * how long it may take and the variables it adds to the environment.
 */
interface CheckoutStep {
  readonly args: readonly [string, ...string[]];
  readonly deadline: Duration.Duration;
  readonly environment: { readonly [Name in string]: string };
  readonly name: string;
}

/**
 * The install of the checkout's dependencies, as its lockfile pins them.
 */
const INSTALL_STEP: CheckoutStep = {
  args: ['npm', 'ci', '--no-audit', '--no-fund'],
  deadline: INSTALL_DEADLINE,
  environment: {},
  name: 'install',
};

/**
 * The build of the docs app in a folder under a base path. It is the app's own `build` script,
 * which every commit has, whichever tool ran the scripts of the workspaces at that time. The
 * kit a docs app reads the build of is there before: the `prepare` script of the commit built
 * it in {@link INSTALL_STEP}, which therefore runs the scripts, or the app's `prebuild` does.
 */
const buildStep = (folder: string, basePath: string): CheckoutStep => {
  return {
    args: ['npm', 'run', '--silent', 'build', '--prefix', folder],
    deadline: BUILD_DEADLINE,
    environment: {
      DOCS_BASE_PATH: basePath,
    },
    name: `build of ${folder}`,
  };
};

/**
 * Runs a step in the checkout, failing where it does not end in time or ends with another exit code than 0.
 */
const runInCheckout = Effect.fn('runInCheckout')(function* (checkout: string, step: CheckoutStep) {
  const command = ChildProcess.make(Array.headNonEmpty(step.args), Array.tailNonEmpty(step.args), {
    cwd: checkout,
    env: Struct.assign(QUIET, step.environment),
    extendEnv: true,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr, stdout } = yield* Effect.mapError(runBoundedProcess(command, step.deadline), ({ message }) => {
    return ReleaseBuildFailed.make({
      message: `The ${step.name} in the checkout ${checkout} did not finish: ${message}`,
    });
  });

  if (exitCode !== 0) {
    return yield* ReleaseBuildFailed.make({
      message: `The ${step.name} in the checkout ${checkout} ended with exit code ${exitCode}:\n${tailOf(String.concat(stdout, stderr))}`,
    });
  }
});

/**
 * Fetches a commit from `origin` where the repository at `root` does not have it, as a clone that holds only some
 * branches lacks the commit of a release pull request's branch that is gone.
 */
const ensureCommit = Effect.fn('ensureCommit')(function* (root: string, commit: string) {
  const found = yield* verifyCommit(root, commit, GIT_DEADLINE);

  if (Option.isSome(found)) {
    return;
  }

  yield* gitStdout(root, ['fetch', '--no-tags', '--end-of-options', 'origin', commit], GIT_DEADLINE);
});

/**
 * A git worktree of the repository at `root` at the given commit,
 * in a temporary folder, removed with it when the scope closes.
 */
const worktreeAt = Effect.fn('worktreeAt')(function* (root: string, commit: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const checkout = path.join(folder, 'checkout');

  return yield* Effect.acquireRelease(Effect.as(gitStdout(root, ['worktree', 'add', '--detach', '--end-of-options', checkout, commit], GIT_DEADLINE), checkout), () => {
    return gitStdout(root, ['worktree', 'remove', '--force', checkout], GIT_DEADLINE).pipe(
      Effect.tapError((error) => {
        return Effect.logWarning('release_worktree_left').pipe(
          Effect.annotateLogs({
            commit,
            reason: error.reason._tag,
          }),
        );
      }),
      Effect.ignore,
    );
  });
});

/**
 * What is built at a commit: the docs apps in the given folders (relative to the repository's root,
 * `projects/<project>/apps/docs`), under the base path the deployment is served at.
 */
interface CommitBuildRequest {
  readonly basePath: string;
  readonly commit: string;
  readonly folders: readonly string[];
}

/**
 * Builds the requested docs apps at a commit and gives the checkout they were built in, which lasts as long as the
 * scope: {@link builtAtCommit} over the repository's root, or a stand-in in a test.
 */
export type BuildAtCommit<Failure, Requirements> = (request: CommitBuildRequest) => Effect.Effect<string, Failure, Requirements | Scope.Scope>;

/**
 * A checkout of the repository at `root` at the requested commit, with the requested docs apps built in it, as that
 * commit's own install and build make them; gives the checkout's folder, which lasts as long as the scope. Every step
 * that fails fails with `ReleaseBuildFailed`, naming the commit and what the step printed.
 */
export const builtAtCommit = Effect.fn('builtAtCommit')(
  function* (root: string, { basePath, commit, folders }: CommitBuildRequest) {
    yield* ensureCommit(root, commit);

    const checkout = yield* worktreeAt(root, commit);

    yield* runInCheckout(checkout, INSTALL_STEP);
    // One after the other: builds at once crowd a runner so that a prerender outlasts React Router's limit (#1138).
    yield* Effect.forEach(
      folders,
      (folder) => {
        return runInCheckout(checkout, buildStep(folder, basePath));
      },
      {
        concurrency: 1,
        discard: true,
      },
    );

    return checkout;
  },
  (effect, _root, { commit }) => {
    return Effect.catchTags(effect, {
      GitFailed: ({ message }) => {
        return ReleaseBuildFailed.make({
          message: `The checkout of ${commit} could not be made: ${message}`,
        });
      },
      PlatformError: ({ message }) => {
        return ReleaseBuildFailed.make({
          message: `The folder for the checkout of ${commit} could not be made: ${message}`,
        });
      },
    });
  },
);
