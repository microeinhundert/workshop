import { Array, type Duration, Effect, pipe, Result, String } from 'effect';

import { gitStdout } from '#src/shared/lib/git-run.ts';

/**
 * The separator of `-z` output's entries.
 */
const NUL = '\u0000';

/**
 * How a commit that GitHub made starts where its committer stands on the first line: with the
 * address GitHub commits with where it merges a pull request or a file is edited on its site.
 */
const BY_GITHUB = 'noreply@github.com\n';

/**
 * The line of a listed commit that names its committer.
 */
const COMMITTER_LINE = /^.*\n/u;

/**
 * Which commits are read, and what of each.
 */
interface CommitListing {
  /**
   * The options of `git log` that choose among the commits.
   */
  readonly options: readonly string[];
  /**
   * The placeholder of `git log --format` for what is read of a commit.
   */
  readonly placeholder: string;
  /**
   * The commit to count from.
   */
  readonly since: string;
}

/**
 * Reads the commits since another one that GitHub did not make, newest first.
 */
const readLocalCommits = Effect.fnUntraced(function* (root: string, { options, placeholder, since }: CommitListing, deadline: Duration.Duration) {
  // A setting of the user, `log.showSignature`, prints what the signature says before each commit.
  const listed = yield* gitStdout(root, ['log', ...options, '--no-show-signature', '-z', `--format=%ce%n${placeholder}`, '--end-of-options', `${since}..HEAD`], deadline);

  return pipe(
    String.split(listed, NUL),
    Array.filter(String.isNonEmpty),
    Array.filterMap((commit) => {
      if (String.startsWith(commit, BY_GITHUB)) {
        return Result.failVoid;
      }

      return pipe(commit, String.replace(COMMITTER_LINE, ''), Result.succeed);
    }),
  );
});

/**
 * The whole messages of the commits a branch made itself since a commit, newest first: of a branch that was merged in,
 * the message of the merge alone, and none of a commit GitHub made, such as another's pull request that reached the
 * branch. A commit that starts with a dash is one, never an option.
 */
export const ownCommitMessages = Effect.fn('ownCommitMessages')((root: string, since: string, deadline: Duration.Duration) => {
  return readLocalCommits(
    root,
    {
      options: ['--first-parent'],
      placeholder: '%B',
      since,
    },
    deadline,
  );
});

/**
 * The paths that the commits since another one changed, but for the commits GitHub made, each once and relative to the
 * repository's root: what was committed in a working copy, without the pull requests that reached its branch. A merge
 * counts with the files it settled itself, which are as neither side had them. A path stays listed where a later commit
 * took its change back. A commit that starts with a dash is one, never an option.
 */
export const locallyCommittedPaths = Effect.fn('locallyCommittedPaths')(function* (root: string, since: string, deadline: Duration.Duration) {
  const commits = yield* readLocalCommits(
    root,
    {
      options: [],
      placeholder: '%H',
      since,
    },
    deadline,
  );

  // Given no commit, `git log` would list the one `HEAD` names.
  if (Array.isReadonlyArrayEmpty(commits)) {
    return [];
  }

  const changed = yield* gitStdout(
    root,
    ['log', '--no-walk=unsorted', '--no-show-signature', '-c', '--name-only', '--no-renames', '-z', '--format=', '--end-of-options', ...commits],
    deadline,
  );

  return pipe(String.split(changed, NUL), Array.filter(String.isNonEmpty), Array.dedupe);
});
