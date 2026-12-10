import { type GitFailed, gitRun, gitStdout, gitText, changedPaths as sharedChangedPaths, mergeBase as sharedMergeBase } from '@microeinhundert/git';
import { Duration, Effect, Option, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gitCommandFailed, refusedWords } from '#src/shared/api/git-failure-words.ts';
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
 * The fix of a git read that failed in the checkout.
 */
const CHECKOUT_FIX = 'Run release-kit in a git checkout of the repository with its full history (`actions/checkout` with `fetch-depth: 0`), with git on the PATH.';

/**
 * A git read's failure as release-kit words it.
 */
const failedAs = gitCommandFailed(GIT_TIMEOUT, refusedWords(CHECKOUT_FIX));

/**
 * Runs a shared git read in the checkout with the spawner the adapter was built with, its failure worded as
 * {@link failedAs} says.
 */
const onSpawner = <Success>(spawner: Spawner, read: Effect.Effect<Success, GitFailed, ChildProcessSpawner.ChildProcessSpawner>) => {
  return read.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.mapError(failedAs));
};

/**
 * `GitPort.mergeBase`: `git merge-base <revision> HEAD`, telling histories with no commit in common from a revision the
 * checkout lacks.
 */
const mergeBase = (spawner: Spawner) => {
  return Effect.fn('Git.mergeBase')(function* (root: string, revision: string) {
    const forkPoint = yield* sharedMergeBase(root, revision, GIT_TIMEOUT).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.mapError(
        gitCommandFailed(GIT_TIMEOUT, (reason, failure) => {
          return {
            fix: 'Check out the full history (`actions/checkout` with `fetch-depth: 0`) and pass a commit or ref the repository has.',
            message: `release-kit cannot tell what changed since \`${revision}\`: \`git merge-base\` failed in ${failure.folder} with ${reason.exitCode}: ${String.trim(reason.stderr)}.`,
          };
        }),
      ),
    );

    if (Option.isNone(forkPoint)) {
      return yield* GitCommandFailed.make({
        fix: 'Pass a base whose history the checked-out commit shares, with the full history checked out (`actions/checkout` with `fetch-depth: 0`).',
        message: `The checkout has no history in common with \`${revision}\`, so release-kit cannot tell what changed since it.`,
      });
    }

    return forkPoint.value;
  });
};

/**
 * `GitPort.changedPaths`: `git diff --name-only --no-renames -z <commit> HEAD`.
 */
const changedPaths = (spawner: Spawner) => {
  return Effect.fn('Git.changedPaths')(function* (root: string, commit: string) {
    return yield* onSpawner(
      spawner,
      sharedChangedPaths(
        root,
        {
          base: commit,
          to: 'HEAD',
        },
        GIT_TIMEOUT,
      ),
    );
  });
};

/**
 * `GitPort.addedWith`: the newest commit adding the path since the given one (`git log --diff-filter=A <since>..HEAD`),
 * then `git diff --name-only --no-renames -z <since> <commit>`.
 */
const addedWith = (spawner: Spawner) => {
  return Effect.fn('Git.addedWith')(function* (root: string, since: string, path: string) {
    const commit = yield* onSpawner(spawner, gitText(root, ['log', '--no-renames', '--diff-filter=A', '--format=%H', '-1', `${since}..HEAD`, '--', path], GIT_TIMEOUT));

    if (!String.isNonEmpty(commit)) {
      return Option.none<readonly string[]>();
    }

    const changed = yield* onSpawner(
      spawner,
      sharedChangedPaths(
        root,
        {
          base: since,
          to: commit,
        },
        GIT_TIMEOUT,
      ),
    );

    return Option.some(changed);
  });
};

/**
 * `GitPort.fileAt`: the path listed at the revision (`git ls-tree`), then its text (`git cat-file blob`); an unlisted
 * path is none, a failed listing fails.
 */
const fileAt = (spawner: Spawner) => {
  return Effect.fn('Git.fileAt')(function* (root: string, revision: string, path: string) {
    const listed = yield* onSpawner(spawner, gitStdout(root, ['ls-tree', '--name-only', '-z', revision, '--', path], GIT_TIMEOUT));

    if (!String.isNonEmpty(listed)) {
      return Option.none<string>();
    }

    const text = yield* onSpawner(spawner, gitStdout(root, ['cat-file', 'blob', `${revision}:${path}`], GIT_TIMEOUT));

    return Option.some(text);
  });
};

/**
 * `GitPort.nearestTag`: `git describe --tags --abbrev=0 --match <pattern> HEAD`, none where it finds no tag in a
 * checkout with a commit.
 */
const nearestTag = (spawner: Spawner) => {
  return Effect.fn('Git.nearestTag')(function* (root: string, pattern: string) {
    const ran = yield* onSpawner(spawner, gitRun(root, ['describe', '--tags', '--abbrev=0', '--match', pattern, 'HEAD'], GIT_TIMEOUT));

    if (ran.exitCode === ChildProcessSpawner.ExitCode(0)) {
      return Option.some(String.trim(ran.stdout));
    }

    // `git describe` fails alike for no matching tag and for no checkout: only a checkout with a commit means no tag.
    yield* onSpawner(spawner, gitText(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], GIT_TIMEOUT));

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
