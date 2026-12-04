import { Array, Duration, Effect, Function, Match, Option, pipe, Result, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import type { DiffBase } from '#src/features/stop-command/model/stop-command-options.ts';
import { gitRun, gitText } from '#src/shared/api/git-command.ts';

/**
 * The commit a ref names, if it names one.
 */
const commitOf = Effect.fnUntraced(function* (root: string, ref: string) {
  const run = yield* gitRun(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);

  return Option.liftPredicate(String.trim(run.stdout), () => {
    return run.exitCode === ChildProcessSpawner.ExitCode(0);
  });
});

/**
 * How long the search for the session's start in the history may take: a cold checkout reads its history from disk,
 * which took 9.7 seconds where the usual limit of a git command is 10.
 */
const SESSION_START_SEARCH_LIMIT = Duration.minutes(1);

/**
 * The last commit of `HEAD` from before the session started, if the session's start is known and `HEAD` has one.
 */
const sessionStartCommit = Effect.fnUntraced(function* (root: string, start: Option.Option<string>) {
  if (Option.isNone(start)) {
    return Option.none<string>();
  }

  const commit = yield* gitText(root, ['rev-list', '-1', `--before=${start.value}`, 'HEAD'], SESSION_START_SEARCH_LIMIT);

  return Option.liftPredicate(commit, String.isNonEmpty);
});

/**
 * The fork point of `HEAD` from a ref, or the ref's own commit when they share none; none when the ref names no commit.
 */
const mergeBaseCommit = Effect.fnUntraced(function* (root: string, ref: string) {
  const commit = yield* commitOf(root, ref);

  if (Option.isNone(commit)) {
    return commit;
  }

  const run = yield* gitRun(root, ['merge-base', commit.value, 'HEAD']);

  return Option.some(run.exitCode === ChildProcessSpawner.ExitCode(0) ? String.trim(run.stdout) : commit.value);
});

/**
 * The commit one way of finding a diff base finds, if it finds one.
 */
const baseCommit = (root: string, start: Option.Option<string>) => {
  return Match.type<DiffBase>().pipe(
    Match.when('session-start', () => {
      return sessionStartCommit(root, start);
    }),
    Match.when(
      {
        mergeBase: Match.string,
      },
      (base) => {
        return mergeBaseCommit(root, base.mergeBase);
      },
    ),
    Match.when(
      {
        ref: Match.string,
      },
      (base) => {
        return commitOf(root, base.ref);
      },
    ),
    Match.exhaustive,
  );
};

/**
 * The diff base of a working copy: the commit the first of the given ways finds, tried in order; none when no way finds
 * one. `start` is the session's start time, when the transcript tells it.
 */
export const diffBaseCommit = Effect.fn('diffBaseCommit')(function* (root: string, bases: readonly DiffBase[], start: Option.Option<string>) {
  const find = baseCommit(root, start);

  return yield* Effect.findFirstFilter(bases, (base) => {
    return Effect.map(find(base), Result.fromOption(Function.constVoid));
  });
});

/**
 * The commit `HEAD` points at.
 */
export const headCommit = (root: string) => {
  return gitText(root, ['rev-parse', '--verify', 'HEAD']);
};

/**
 * The files below a folder of a working copy that changed since a commit: committed since, changed and not committed,
 * and untracked (ignored files left out), each relative to the folder.
 */
export const changedSince = Effect.fn('changedSince')(function* (root: string, base: string) {
  const changed = yield* gitText(root, ['diff', '--name-only', '--relative', base]);
  const untracked = yield* gitText(root, ['ls-files', '--others', '--exclude-standard']);

  return pipe(Array.appendAll(String.split(changed, '\n'), String.split(untracked, '\n')), Array.filter(String.isNonEmpty), Array.dedupe);
});

/**
 * The file names one git listing prints, one per line; none when git exits with an error, as in a folder that is no
 * working copy.
 */
const listedFiles = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const run = yield* gitRun(root, ['-c', 'core.quotepath=off', ...args]);

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return [];
  }

  return Array.filter(String.split(run.stdout, '\n'), String.isNonEmpty);
});

/**
 * The listings that together show what `git status` does, each relative to the folder: the files changed and not
 * staged, those staged (both work before a first commit) and the untracked ones, ignored files left out.
 */
const STATUS_LISTINGS: readonly (readonly string[])[] = [
  ['diff', '--name-only', '--relative'],
  ['diff', '--name-only', '--relative', '--cached'],
  ['ls-files', '--others', '--exclude-standard'],
];

/**
 * The files `git status` shows as changed below a folder of a working copy: unstaged, staged and untracked (ignored files
 * left out), each relative to the folder, and none for a folder that is no working copy.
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

  return Array.dedupe(Array.flatten(listings));
});
