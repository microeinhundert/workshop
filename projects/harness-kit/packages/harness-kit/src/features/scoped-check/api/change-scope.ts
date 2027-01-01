import { changedPaths, gitFind, gitRun, gitStdout, gitText, headCommit, mergeBase, untrackedPaths, verifyCommit } from '@microeinhundert/git';
import { Array, Duration, Effect, Function, Match, Option, pipe, Result, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { defaultBranch } from '#src/features/git/lib/git-facts.ts';
import type { DiffBase } from '#src/features/scoped-check/model/scoped-check-options.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';
import { folderLocation } from '#src/shared/model/git-location.ts';

/**
 * The commit a ref names, if it names one.
 */
const commitOf = (root: string, ref: string) => {
  return verifyCommit(root, ref, GIT_READ_DEADLINE);
};

/**
 * How long the search for the session's start in the history may take: a cold checkout reads its history from disk,
 * which took 9.7 seconds where the usual limit of a git command is 10.
 */
const SESSION_START_SEARCH_LIMIT = Duration.minutes(1);

/**
 * The last commit the checkout was on before the session started, if its history has one. Only first parents are
 * followed: of a branch that took another in since, the other's commits may be later than the branch's own.
 */
const sessionStartCommit = Effect.fnUntraced(function* (root: string, start: string) {
  const commit = yield* gitText(root, ['rev-list', '-1', '--first-parent', `--before=${start}`, 'HEAD'], SESSION_START_SEARCH_LIMIT);

  return Option.liftPredicate(commit, String.isNonEmpty);
});

/**
 * The fork point of `HEAD` from a ref, or the ref's own commit when they share none or git cannot tell (it exits with
 * an error, as with no commit on `HEAD` yet); none when the ref names no commit.
 */
const mergeBaseCommit = Effect.fnUntraced(function* (root: string, ref: string) {
  const commit = yield* commitOf(root, ref);

  if (Option.isNone(commit)) {
    return commit;
  }

  const forkPoint = yield* mergeBase(root, commit.value, GIT_READ_DEADLINE).pipe(Effect.catchReason('GitFailed', 'GitRefused', Function.constant(Effect.succeedNone)));

  return Option.some(Option.getOrElse(forkPoint, Function.constant(commit.value)));
});

/**
 * The remote whose default branch holds what others have merged.
 */
const REMOTE = 'origin';

/**
 * The commits the working tree stands on: `HEAD`, and in the middle of a merge the one that is being merged in too.
 */
const treeParents = Effect.fnUntraced(function* (root: string) {
  const mergedIn = yield* commitOf(root, 'MERGE_HEAD');

  return Array.make('HEAD', ...Option.toArray(mergedIn));
});

/**
 * The last commits under the working tree that the remote's default branch holds too: none where the working copy does
 * not know that branch or shares nothing with it, and several where each of the two has taken the other in.
 */
const mergedCommits = Effect.fnUntraced(function* (root: string) {
  const branch = yield* defaultBranch(folderLocation(root), REMOTE).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
  const tip = yield* commitOf(root, `refs/remotes/${REMOTE}/${branch}`);

  if (Option.isNone(tip)) {
    return [];
  }

  const parents = yield* treeParents(root);

  const forkPoints = yield* Effect.forEach(
    parents,
    (parent) => {
      return gitFind(root, ['merge-base', '--all', tip.value, parent], GIT_READ_DEADLINE);
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatMap(Array.getSomes(forkPoints), String.split('\n'));
});

/**
 * The commits a working copy's changes are counted from, never none: what one of
 * them holds was there before. The first is the diff base `{diff_base}` stands for.
 */
export type BaseCommits = readonly [string, ...string[]];

/**
 * The given commits without each that another of them holds, in their order; none where none is given.
 */
const latestCommits = Effect.fnUntraced(function* (root: string, commits: readonly string[]) {
  if (Array.isReadonlyArrayEmpty(commits)) {
    return Option.none<BaseCommits>();
  }

  const independent = yield* gitText(root, ['merge-base', '--independent', ...commits], GIT_READ_DEADLINE);
  const latest = Array.intersection(commits, String.split(independent, '\n'));

  if (!Array.isReadonlyArrayNonEmpty(latest)) {
    return Option.none<BaseCommits>();
  }

  return Option.some<BaseCommits>(latest);
});

/**
 * The commits a session's own changes are counted from: the one it started from, and the last ones that were merged,
 * which a session that lasts takes into its checkout without having changed any of it. One that another holds is left
 * out, so most often a single one is left. On a branch with work from before the session that took the default branch
 * in, neither holds the other, and the merged one comes first: a tool that is told the other would
 * find what others merged. None where the session's start is unknown.
 */
const sessionCommits = Effect.fnUntraced(function* (root: string, start: Option.Option<string>) {
  if (Option.isNone(start)) {
    return Option.none<BaseCommits>();
  }

  const started = yield* sessionStartCommit(root, start.value);
  const merged = yield* mergedCommits(root);

  return yield* latestCommits(root, Array.dedupe([...merged, ...Option.toArray(started)]));
});

/**
 * The commits one way of finding a diff base finds, if it finds any.
 */
const baseCommits = (root: string, start: Option.Option<string>) => {
  return Match.type<DiffBase>().pipe(
    Match.when('session-start', () => {
      return sessionCommits(root, start);
    }),
    Match.when(
      {
        mergeBase: Match.string,
      },
      (base) => {
        return Effect.map(mergeBaseCommit(root, base.mergeBase), Option.map(Array.of));
      },
    ),
    Match.when(
      {
        ref: Match.string,
      },
      (base) => {
        return Effect.map(commitOf(root, base.ref), Option.map(Array.of));
      },
    ),
    Match.exhaustive,
  );
};

/**
 * The commits the changes of a working copy are counted from: those the first of the given ways finds, tried in
 * order; none when no way finds one. `start` is the session's start time, when the transcript tells it.
 */
export const diffBaseCommits = Effect.fn('diffBaseCommits')(function* (root: string, bases: readonly DiffBase[], start: Option.Option<string>) {
  const find = baseCommits(root, start);

  return yield* Effect.findFirstFilter(bases, (base) => {
    return Effect.map(find(base), Result.fromOption(Function.constVoid));
  });
});

/**
 * The commit `HEAD` points at.
 */
export const repositoryHead = (root: string) => {
  return headCommit(root, GIT_READ_DEADLINE);
};

/**
 * The files below a folder of a working copy that changed since a commit: committed since, changed and not committed,
 * and untracked (ignored files left out), each relative to the folder.
 */
const changedSinceCommit = Effect.fnUntraced(function* (root: string, base: string) {
  const changed = yield* changedPaths(
    root,
    {
      base,
      followRenames: true,
      relative: true,
    },
    GIT_READ_DEADLINE,
  );

  const untracked = yield* untrackedPaths(root, GIT_READ_DEADLINE);

  return Array.dedupe(Array.appendAll(changed, untracked));
});

/**
 * The files below a folder that the commits of `HEAD` changed which none of the given ones holds, each relative to the
 * folder. A merge counts with the files it has otherwise than each of its sides (`-c`), such as a settled conflict.
 */
const committedBeyond = Effect.fnUntraced(function* (root: string, commits: BaseCommits) {
  // A setting of the user, `log.showSignature`, prints what the signature says before each commit.
  const listing = ['log', '--no-show-signature', '-z', '-c', '--name-only', '--no-renames', '--no-relative', '--format='];
  const listed = yield* gitStdout(root, [...listing, 'HEAD', '--not', ...commits, '--'], GIT_READ_DEADLINE);

  // git lists the files of a merge from the repository's root, whether `--relative` is set or not.
  const folder = yield* Effect.map(gitStdout(root, ['rev-parse', '--show-prefix'], GIT_READ_DEADLINE), String.trimEnd);

  return Array.filterMap(String.split(listed, '\u0000'), (file): Result.Result<string, void> => {
    if (String.isEmpty(file) || !String.startsWith(file, folder)) {
      return Result.failVoid;
    }

    return Result.succeed(String.slice(file, folder.length));
  });
});

/**
 * The files below a folder that are not committed as they are, each relative to the folder: in the middle
 * of a merge those that are otherwise than on each of its sides, as {@link committedBeyond} counts them after it.
 */
const uncommittedFiles = Effect.fnUntraced(function* (root: string) {
  const parents = yield* treeParents(root);

  const [own, ...others] = yield* Effect.forEach(
    parents,
    (parent) => {
      return changedSinceCommit(root, parent);
    },
    {
      concurrency: 1,
    },
  );

  return Array.reduce(others, own, (files, other) => {
    return Array.intersection(files, other);
  });
});

/**
 * The files below a folder of a working copy that changed since the given commits, each relative to the folder.
 * With several, no comparison with one of them tells: a file one lacks may be another's, and one that is as in one may
 * have been changed to be so. What the commits since then and the working tree changed is listed instead.
 */
export const changedSince = Effect.fn('changedSince')(function* (root: string, commits: BaseCommits) {
  const [commit, ...others] = commits;

  if (Array.isReadonlyArrayEmpty(others)) {
    return yield* changedSinceCommit(root, commit);
  }

  const committed = yield* committedBeyond(root, commits);
  const uncommitted = yield* uncommittedFiles(root);

  return Array.dedupe(Array.appendAll(committed, uncommitted));
});

/**
 * The file names one git listing with `-z` prints, which ends each with a NUL and so quotes
 * none; no name when git exits with an error, as in a folder that is no working copy.
 */
const listedFiles = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const run = yield* gitRun(root, args, GIT_READ_DEADLINE);

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return [];
  }

  return pipe(run.stdout, String.split('\u0000'), Array.filter(String.isNonEmpty));
});

/**
 * The listings of what `git status` shows of tracked files, each relative to the folder: the
 * files changed and not staged, and those staged. Both work before a first commit.
 */
const STATUS_LISTINGS: readonly (readonly string[])[] = [
  ['diff', '--name-only', '--relative', '-z'],
  ['diff', '--name-only', '--relative', '--cached', '-z'],
];

/**
 * The files `git status` shows as changed below a folder of a working copy: unstaged, staged and untracked (ignored
 * files left out), each relative to the folder, and none for a folder that is no working copy.
 */
export const statusFiles = Effect.fn('statusFiles')(function* (root: string) {
  const listings = yield* Effect.forEach(
    STATUS_LISTINGS,
    (args) => {
      return listedFiles(root, args);
    },
    {
      concurrency: 1,
    },
  );

  const untracked = yield* untrackedPaths(root, GIT_READ_DEADLINE).pipe(Effect.catchReason('GitFailed', 'GitRefused', Function.constant(Effect.succeed(Array.empty<string>()))));

  return Array.dedupe([...Array.flatten(listings), ...untracked]);
});
