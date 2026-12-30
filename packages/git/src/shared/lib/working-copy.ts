import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect, Function, Option, pipe, Schema, String } from 'effect';

import { GitRefused } from '#src/shared/lib/git-failures.ts';
import { failedCommand, foundOutput, gitFind, gitRead, gitRunWithin, gitStdout, gitText } from '#src/shared/lib/git-run.ts';

/**
 * The separator of `-z` output's paths.
 */
const NUL = '\u0000';

/**
 * Reads the count `git rev-list --count` prints.
 */
const decodeCount = Schema.decodeOption(DigitsNumberSchema);

/**
 * How many commits a range of revisions has (`['main..topic']`, `['topic', '--not', '--remotes']`).
 * A git that exits 0 and prints anything but a count, as a wrapper of that name might, fails with
 * `GitFailed` as one that refuses does: read as 0, it would say that nothing is there.
 */
export const commitCount = Effect.fn('commitCount')(function* (root: string, range: readonly string[], deadline: Duration.Duration) {
  const args = ['rev-list', '--count', ...range];
  const printed = yield* gitText(root, args, deadline);
  const count = decodeCount(printed);

  if (Option.isSome(count)) {
    return count.value;
  }

  const why = `exit 0, but it printed no count: "${printed}"`;

  return yield* failedCommand(
    {
      args,
      folder: root,
    },
    GitRefused.make({
      exitCode: 0,
      message: why,
      stderr: '',
    }),
    why,
  );
});

/**
 * The commit `HEAD` names; fails with `GitFailed` where the folder is no working copy or `HEAD` has no commit yet.
 */
export const headCommit = (root: string, deadline: Duration.Duration) => {
  return gitText(root, ['rev-parse', '--verify', 'HEAD'], deadline);
};

/**
 * The commit a ref names (a branch, a tag, a commit, `origin/main`), which is one
 * even where it starts with a dash, never an option; none when it names no commit.
 */
export const verifyCommit = Effect.fn('verifyCommit')(function* (root: string, ref: string, deadline: Duration.Duration) {
  const commit = yield* gitRead(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], deadline);

  return Option.filter(commit, String.isNonEmpty);
});

/**
 * The commit where the history of `HEAD` meets the one of a revision (`git merge-base <revision> HEAD`), which is one
 * even where it starts with a dash, never an option: none when the two share no commit; fails with `GitFailed` when git
 * cannot tell (a revision the working copy lacks, such as one a shallow clone did not fetch).
 */
export const mergeBase = (root: string, revision: string, deadline: Duration.Duration) => {
  return gitFind(root, ['merge-base', '--end-of-options', revision, 'HEAD'], deadline);
};

/**
 * The whole messages of the commits a branch made itself since a commit, newest first: of a branch that was
 * merged in, the message of the merge alone. A commit that starts with a dash is one, never an option.
 */
export const ownCommitMessages = Effect.fn('ownCommitMessages')(function* (root: string, since: string, deadline: Duration.Duration) {
  // A setting of the user, `log.showSignature`, prints what the signature says before each message.
  const listed = yield* gitStdout(root, ['log', '--first-parent', '--no-show-signature', '-z', '--format=%B', '--end-of-options', `${since}..HEAD`], deadline);

  return pipe(String.split(listed, NUL), Array.filter(String.isNonEmpty));
});

/**
 * What `changedPaths` compares and how it lists the difference.
 */
export interface ChangedPaths {
  /**
   * The commit to compare from.
   */
  readonly base: string;
  /**
   * Whether a renamed file is listed once, by its new path, as git does by default; a rename counts as the deletion of
   * the old path and the addition of the new one, so both are listed, unless this is set.
   */
  readonly followRenames?: boolean;
  /**
   * Whether paths are relative to the folder the read runs in, and the changes outside it left out.
   */
  readonly relative?: boolean;
  /**
   * What is compared with the base: this commit, or the working tree when none is given.
   */
  readonly to?: string;
}

/**
 * The paths that differ between a commit and another (the working tree, when none is
 * given) as `git diff --name-only -z` lists them, relative to the repository's root
 * unless `relative` is set. A commit that starts with a dash is one, never an option.
 */
export const changedPaths = Effect.fn('changedPaths')(function* (root: string, comparison: ChangedPaths, deadline: Duration.Duration) {
  const args = [
    'diff',
    '--name-only',
    '-z',
    ...(comparison.followRenames === true ? [] : ['--no-renames']),
    ...(comparison.relative === true ? ['--relative'] : []),
    '--end-of-options',
    comparison.base,
    ...Option.toArray(Option.fromUndefinedOr(comparison.to)),
  ];

  const listed = yield* gitStdout(root, args, deadline);

  return pipe(String.split(listed, NUL), Array.filter(String.isNonEmpty));
});

/**
 * The files below a folder of a working copy that git neither tracks nor ignores (`git ls-files --others`),
 * relative to that folder: `changedPaths` leaves them out, so what changed since a commit is both lists
 * together (below the repository's root, with its `relative`). With `folders`, only the files below those.
 */
export const untrackedPaths = Effect.fn('untrackedPaths')(function* (root: string, deadline: Duration.Duration, folders: readonly string[] = []) {
  const listed = yield* gitStdout(root, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...folders], deadline);

  return pipe(String.split(listed, NUL), Array.filter(String.isNonEmpty));
});

/**
 * The URL of the `origin` remote of the working copy, none when it has none.
 */
export const originUrl = Effect.fn('originUrl')(function* (root: string, deadline: Duration.Duration) {
  const url = yield* gitRead(root, ['remote', 'get-url', 'origin'], deadline);

  return Option.filter(url, String.isNonEmpty);
});

/**
 * Whether git ignores a path of the working copy (`git check-ignore`): false for a path
 * it does not ignore; fails with `GitFailed` where git cannot tell (no working copy).
 */
export const isIgnored = Effect.fn('isIgnored')(function* (root: string, path: string, deadline: Duration.Duration) {
  const ignored = yield* gitFind(root, ['check-ignore', '--quiet', '--', path], deadline);

  return Option.isSome(ignored);
});

/**
 * The paths git ignores among some of the working copy, as they are given
 * (`git check-ignore --stdin -z`, which quotes no name): none where it ignores none of them;
 * fails with `GitFailed` where git cannot tell (no working copy, a path beyond a link).
 */
export const ignoredPaths = Effect.fn('ignoredPaths')(function* (root: string, paths: readonly string[], deadline: Duration.Duration) {
  const args = ['check-ignore', '--stdin', '-z'];

  const ran = yield* gitRunWithin(root, args, {
    deadline,
    input: Array.join(paths, NUL),
  });

  const found = yield* foundOutput(
    {
      args,
      folder: root,
    },
    ran,
  );

  return pipe(Option.getOrElse(found, Function.constant('')), String.split(NUL), Array.filter(String.isNonEmpty));
});
