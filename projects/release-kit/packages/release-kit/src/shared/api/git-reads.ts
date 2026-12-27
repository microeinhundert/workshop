import { changedPaths, type GitFailed, gitRun, gitStdout, gitText, mergeBase } from '@microeinhundert/git';
import { Array, Duration, Effect, Option, Result, Schema, String } from 'effect';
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
const failedAs = gitCommandFailed(refusedWords(CHECKOUT_FIX));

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
const mergeBaseRead = (spawner: Spawner) => {
  return Effect.fn('Git.mergeBase')(function* (root: string, revision: string) {
    const forkPoint = yield* mergeBase(root, revision, GIT_TIMEOUT).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.mapError(
        gitCommandFailed((reason, failure) => {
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
const changedPathsRead = (spawner: Spawner) => {
  return Effect.fn('Git.changedPaths')(function* (root: string, commit: string) {
    return yield* onSpawner(
      spawner,
      changedPaths(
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
    const commit = yield* onSpawner(spawner, gitText(root, ['log', '--no-show-signature', '--no-renames', '--diff-filter=A', '--format=%H', '-1', `${since}..HEAD`, '--', path], GIT_TIMEOUT));

    if (!String.isNonEmpty(commit)) {
      return Option.none<readonly string[]>();
    }

    const changed = yield* onSpawner(
      spawner,
      changedPaths(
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
 * A working tree's read as release-kit words its failure: only a person's command makes it.
 */
const failedOnMachine = gitCommandFailed(refusedWords('Run release-kit in a git checkout of the repository, with git on the PATH.'), 'machine');

/**
 * The commit checked out and when it was committed, as `git log --format=%H%n%cI` prints them on two lines.
 */
const decodeCommit = Schema.decodeUnknownEffect(Schema.Tuple([Schema.NonEmptyString, Schema.DateTimeUtcFromString]));

/**
 * The failure of a checkout whose commit `git log` printed in another form than it was asked for, which a setting of
 * the person's git has it do.
 */
const unreadableCommit = (root: string) => {
  return ({ message }: Schema.SchemaError) => {
    return GitCommandFailed.make({
      fix: 'Run `git log -1` there and look for what it prints beside the commit, turn off the setting of git that adds it (`git config --show-origin --get-regexp log`), then run release-kit again.',
      message: `\`git log\` in ${root} did not print the commit checked out as release-kit asks for it: ${message}.`,
    });
  };
};

/**
 * The length of what `git status --porcelain=v1` puts before a path: its two states and a space.
 */
const STATES_LENGTH = 3;

/**
 * `GitPort.workingTree`: `git log -1` of `HEAD`, then `git status --porcelain=v1 -z` with every untracked file on its
 * own and a renamed one as both its paths.
 */
const workingTree = (spawner: Spawner) => {
  /**
   * Runs a read of the checkout as it stands on a person's machine.
   */
  const onMachine = <Success>(read: Effect.Effect<Success, GitFailed, ChildProcessSpawner.ChildProcessSpawner>) => {
    return read.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.mapError(failedOnMachine));
  };

  return Effect.fn('Git.workingTree')(function* (root: string) {
    const logged = yield* onMachine(gitText(root, ['log', '--no-show-signature', '-1', '--format=%H%n%cI', 'HEAD'], GIT_TIMEOUT));
    const [commit, committedAt] = yield* Effect.mapError(decodeCommit(String.split(logged, '\n')), unreadableCommit(root));
    const listed = yield* onMachine(gitStdout(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'], GIT_TIMEOUT));

    const changed = Array.filterMap(String.split(listed, '\0'), (entry) => {
      if (!String.isNonEmpty(entry)) {
        return Result.failVoid;
      }

      return Result.succeed(String.slice(entry, STATES_LENGTH));
    });

    return {
      changed,
      commit,
      committedAt,
    };
  });
};

/**
 * git's reads of the checkout's history (merge base, changed paths, the changes a file was added with, a file at a
 * revision, the nearest tag) and of its working tree, through its command line in the repository's root. They reach no
 * remote, so nothing is retried.
 */
export const gitReads = (spawner: Spawner): Pick<GitPort, 'addedWith' | 'changedPaths' | 'fileAt' | 'mergeBase' | 'nearestTag' | 'workingTree'> => {
  return {
    addedWith: addedWith(spawner),
    changedPaths: changedPathsRead(spawner),
    fileAt: fileAt(spawner),
    mergeBase: mergeBaseRead(spawner),
    nearestTag: nearestTag(spawner),
    workingTree: workingTree(spawner),
  };
};
