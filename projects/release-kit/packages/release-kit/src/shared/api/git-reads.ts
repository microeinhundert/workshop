import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Option, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { GitPort } from '#src/shared/api/git.ts';
import { unfinishedWords } from '#src/shared/api/unfinished-process.ts';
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
 * Runs git in the repository's root and gives its exit code and output, whatever the exit code; fails as
 * `unfinishedWords` says when git does not run to its end.
 */
const gitRun = Effect.fnUntraced(function* (spawner: Spawner, root: string, args: readonly string[]) {
  return yield* runBoundedProcess(
    ChildProcess.make('git', args, {
      cwd: root,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    GIT_TIMEOUT,
  ).pipe(
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.mapError((error) => {
      return GitCommandFailed.make(
        unfinishedWords({
          line: `git ${Array.join(args, ' ')}`,
          tool: 'git',
          within: `${Duration.toSeconds(GIT_TIMEOUT)} seconds`,
        })(error),
      );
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
const mergeBase = (spawner: Spawner) => {
  return Effect.fn('Git.mergeBase')(function* (root: string, revision: string) {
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
};

/**
 * `GitPort.changedPaths`: `git diff --name-only --no-renames -z <commit> HEAD`.
 */
const changedPaths = (spawner: Spawner) => {
  return Effect.fn('Git.changedPaths')(function* (root: string, commit: string) {
    const text = yield* gitText(spawner, root, ['diff', '--name-only', '--no-renames', '-z', commit, 'HEAD']);

    return Array.filter(String.split(text, NUL), String.isNonEmpty);
  });
};

/**
 * `GitPort.addedWith`: the newest commit adding the path since the given one (`git log --diff-filter=A <since>..HEAD`),
 * then `git diff --name-only --no-renames -z <since> <commit>`.
 */
const addedWith = (spawner: Spawner) => {
  return Effect.fn('Git.addedWith')(function* (root: string, since: string, path: string) {
    const log = yield* gitText(spawner, root, ['log', '--no-renames', '--diff-filter=A', '--format=%H', '-1', `${since}..HEAD`, '--', path]);
    const commit = String.trim(log);

    if (!String.isNonEmpty(commit)) {
      return Option.none<readonly string[]>();
    }

    const text = yield* gitText(spawner, root, ['diff', '--name-only', '--no-renames', '-z', since, commit]);

    return pipe(String.split(text, NUL), Array.filter(String.isNonEmpty), Option.some);
  });
};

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
const nearestTag = (spawner: Spawner) => {
  return Effect.fn('Git.nearestTag')(function* (root: string, pattern: string) {
    const run = yield* gitRun(spawner, root, ['describe', '--tags', '--abbrev=0', '--match', pattern, 'HEAD']);

    if (run.exitCode === ChildProcessSpawner.ExitCode(0)) {
      return Option.some(String.trim(run.stdout));
    }

    // `git describe` fails alike for no matching tag and for no checkout: only a checkout with a commit means no tag.
    yield* gitText(spawner, root, ['rev-parse', '--verify', '--quiet', 'HEAD']);

    return Option.none<string>();
  });
};

/**
 * git's reads of the checkout's history (merge base, changed paths, the changes a file was added with, a file at a
 * revision, the nearest tag), through its command line in the repository's root. They reach no remote, so nothing is
 * retried.
 */
export const gitReads = (spawner: Spawner): Pick<GitPort, 'addedWith' | 'changedPaths' | 'fileAt' | 'mergeBase' | 'nearestTag'> => {
  return {
    addedWith: addedWith(spawner),
    changedPaths: changedPaths(spawner),
    fileAt: fileAt(spawner),
    mergeBase: mergeBase(spawner),
    nearestTag: nearestTag(spawner),
  };
};
