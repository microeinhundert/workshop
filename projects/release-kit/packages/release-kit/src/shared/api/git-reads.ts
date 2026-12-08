import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Option, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { GitPort } from '#src/shared/api/git.ts';
import { GitCommandFailed } from '#src/shared/model/git-failures.ts';

/**
 * The process spawner git's reads run on.
 */
type Spawner = ChildProcessSpawner.ChildProcessSpawner['Service'];

/**
 * How long one git read may take.
 */
const GIT_TIMEOUT = Duration.seconds(30);

/**
 * How long a stopped git has to end before it is killed.
 */
const GIT_GRACE = Duration.seconds(1);

/**
 * The separator of `-z` output's paths.
 */
const NUL = '\u0000';

/**
 * The exit code of `git merge-base` when the two histories have no commit in common.
 */
const NO_COMMON_HISTORY = ChildProcessSpawner.ExitCode(1);

/**
 * The fix of a git read that failed in the checkout.
 */
const CHECKOUT_FIX = 'Run release-kit in a git checkout of the repository with its full history (`actions/checkout` with `fetch-depth: 0`), with git on the PATH.';

/**
 * Runs git in the repository's root and gives its exit code and output, whatever the exit code; fails, naming the
 * command, when git cannot run or takes too long.
 */
const gitRun = Effect.fnUntraced(function* (spawner: Spawner, root: string, args: readonly string[]) {
  return yield* runProcess(
    ChildProcess.make('git', args, {
      cwd: root,
      forceKillAfter: GIT_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(GIT_TIMEOUT),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.mapError((error) => {
      return GitCommandFailed.make({
        fix: CHECKOUT_FIX,
        message: `\`git ${Array.join(args, ' ')}\` could not run in ${root}: ${error.message}.`,
      });
    }),
  );
});

/**
 * Git's standard output, as written; fails, naming the command and what git wrote to standard error, on any exit code
 * but 0.
 */
const gitText = Effect.fnUntraced(function* (spawner: Spawner, root: string, args: readonly string[]) {
  const run = yield* gitRun(spawner, root, args);

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* GitCommandFailed.make({
      fix: CHECKOUT_FIX,
      message: `\`git ${Array.join(args, ' ')}\` failed in ${root} with ${run.exitCode}: ${String.trim(run.stderr)}.`,
    });
  }

  return run.stdout;
});

/**
 * `GitPort.mergeBase`: `git merge-base <revision> HEAD`, telling histories with no commit in common from a revision the
 * checkout lacks.
 */
const mergeBase = Effect.fn('Git.mergeBase')(function* (spawner: Spawner, root: string, revision: string) {
  const run = yield* gitRun(spawner, root, ['merge-base', revision, 'HEAD']);

  if (run.exitCode === NO_COMMON_HISTORY) {
    return yield* GitCommandFailed.make({
      fix: 'Pass a base whose history the checked-out commit shares, with the full history checked out (`actions/checkout` with `fetch-depth: 0`).',
      message: `The checkout has no history in common with \`${revision}\`, so release-kit cannot tell what changed since it.`,
    });
  }

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* GitCommandFailed.make({
      fix: 'Check out the full history (`actions/checkout` with `fetch-depth: 0`) and pass a commit or ref the repository has.',
      message: `release-kit cannot tell what changed since \`${revision}\`: \`git merge-base\` failed in ${root} with ${run.exitCode}: ${String.trim(run.stderr)}.`,
    });
  }

  return String.trim(run.stdout);
});

/**
 * `GitPort.changedPaths`: `git diff --name-only --no-renames -z <commit> HEAD`.
 */
const changedPaths = Effect.fn('Git.changedPaths')(function* (spawner: Spawner, root: string, commit: string) {
  const text = yield* gitText(spawner, root, ['diff', '--name-only', '--no-renames', '-z', commit, 'HEAD']);

  return Array.filter(String.split(text, NUL), String.isNonEmpty);
});

/**
 * `GitPort.fileAt`: the path listed at the revision (`git ls-tree`), then its text (`git cat-file blob`); an unlisted
 * path is none, a failed listing fails.
 */
const fileAt = (spawner: Spawner) => {
  return Effect.fn('Git.fileAt')(function* (root: string, revision: string, path: string) {
    const listed = yield* gitText(spawner, root, ['ls-tree', '--name-only', '-z', revision, '--', path]);

    if (!String.isNonEmpty(listed)) {
      return Option.none<string>();
    }

    const text = yield* gitText(spawner, root, ['cat-file', 'blob', `${revision}:${path}`]);

    return Option.some(text);
  });
};

/**
 * `GitPort.nearestTag`: `git describe --tags --abbrev=0 --match <pattern> HEAD`, none where it finds no tag in a
 * checkout with a commit.
 */
const nearestTag = Effect.fn('Git.nearestTag')(function* (spawner: Spawner, root: string, pattern: string) {
  const run = yield* gitRun(spawner, root, ['describe', '--tags', '--abbrev=0', '--match', pattern, 'HEAD']);

  if (run.exitCode === ChildProcessSpawner.ExitCode(0)) {
    return Option.some(String.trim(run.stdout));
  }

  // `git describe` fails alike for no matching tag and for no checkout: only a checkout with a commit means no tag.
  yield* gitText(spawner, root, ['rev-parse', '--verify', '--quiet', 'HEAD']);

  return Option.none<string>();
});

/**
 * git's reads of the checkout's history (merge base, changed paths, a file at a revision, the nearest tag), through its
 * command line in the repository's root. They reach no remote, so nothing is retried.
 */
export const gitReads = (spawner: Spawner): Pick<GitPort, 'changedPaths' | 'fileAt' | 'mergeBase' | 'nearestTag'> => {
  return {
    changedPaths: (root, commit) => {
      return changedPaths(spawner, root, commit);
    },
    fileAt: fileAt(spawner),
    mergeBase: (root, revision) => {
      return mergeBase(spawner, root, revision);
    },
    nearestTag: (root, pattern) => {
      return nearestTag(spawner, root, pattern);
    },
  };
};
