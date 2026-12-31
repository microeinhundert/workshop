import { Array, type Duration, Effect, HashSet, pipe, Result, String } from 'effect';

import { gitStdout } from '#src/shared/lib/git-run.ts';

/**
 * The separator of `-z` output's entries.
 */
const NUL = '\u0000';

/**
 * How a commit that GitHub made starts where its committer comes first: with the address GitHub commits with.
 */
const BY_GITHUB = 'noreply@github.com ';

/**
 * How a pull request that GitHub squashed starts in `COMMIT_FORMAT`: its subject ends with its number. A commit without
 * one is an edit made or a suggestion applied on GitHub's site, which has the same committer. One whose subject
 * ends with the number of an issue is taken for a pull request, since git does not know the two apart.
 */
const SQUASHED_BY_GITHUB = /^.*\nnoreply@github\.com\n.* \(#\d+\)\n/u;

/**
 * How `ownCommits` has git print a commit: its hash, its committer and its subject on a line each, then its message.
 */
const COMMIT_FORMAT = '%H%n%ce%n%s%n%B';

/**
 * A commit of a working copy.
 */
interface OwnCommit {
  readonly hash: string;
  /**
   * The whole message.
   */
  readonly message: string;
}

/**
 * Lists commits in a format of `git log`, an entry each.
 */
const listCommits = Effect.fnUntraced(function* (root: string, args: readonly string[], deadline: Duration.Duration) {
  // A setting of the user, `log.showSignature`, prints what the signature says before each commit.
  const listed = yield* gitStdout(root, ['log', '--no-show-signature', '-z', ...args], deadline);

  return pipe(String.split(listed, NUL), Array.filter(String.isNonEmpty));
});

/**
 * The commits the merges GitHub made in a range brought in: those of a pull
 * request it did not squash, and of a base it merged into a branch.
 */
const mergedByGitHub = Effect.fnUntraced(function* (root: string, range: string, deadline: Duration.Duration) {
  const listed = yield* listCommits(root, ['--merges', '--format=%ce %H', '--end-of-options', range], deadline);

  const merges = Array.flatMap(listed, (merge) => {
    if (!String.startsWith(merge, BY_GITHUB)) {
      return [];
    }

    return [String.replace(merge, BY_GITHUB, '')];
  });

  const brought = yield* Effect.forEach(
    merges,
    (merge) => {
      // Without the first parent's, which the merged branch has too where it was cut from them.
      return listCommits(root, ['--format=%H', '--end-of-options', `${merge}^1..${merge}^2`], deadline);
    },
    {
      concurrency: 1,
    },
  );

  return HashSet.fromIterable(Array.flatten(brought));
});

/**
 * The commits since another one that belong to the work in this working copy, newest first: all but the pull
 * requests GitHub merged, squashed or with a merge commit. An edit made on GitHub's site belongs to it, and so
 * does what was merged in here. A pull request that was rebased or cherry-picked counts too, since nothing in
 * its commits tells of it any more. A commit to count from that starts with a dash is one, never an option.
 */
export const ownCommits = Effect.fn('ownCommits')(function* (root: string, since: string, deadline: Duration.Duration) {
  const range = `${since}..HEAD`;
  const merged = yield* mergedByGitHub(root, range, deadline);
  const commits = yield* listCommits(root, [`--format=${COMMIT_FORMAT}`, '--end-of-options', range], deadline);

  return Array.filterMap(commits, (commit): Result.Result<OwnCommit, void> => {
    const lines = String.split(commit, '\n');
    const hash = Array.headNonEmpty(lines);

    if (HashSet.has(merged, hash) || SQUASHED_BY_GITHUB.test(commit)) {
      return Result.failVoid;
    }

    return Result.succeed({
      hash,
      message: pipe(lines, Array.drop(3), Array.join('\n')),
    });
  });
});

/**
 * The paths some commits changed, each once and relative to the repository's root. A merge counts with what it has
 * otherwise than git merges its sides: a conflict it settled, a file edited before it was committed.
 * A path stays listed where a later commit took its change back.
 */
export const committedPaths = Effect.fn('committedPaths')(function* (root: string, commits: readonly string[], deadline: Duration.Duration) {
  // Given no commit, `git log` would list the one `HEAD` names.
  if (Array.isReadonlyArrayEmpty(commits)) {
    return [];
  }

  // Of a merge of more than two branches git cannot tell what it has otherwise,
  // and prints a warning among the paths. It makes none that has a conflict.
  const comparable = ['--max-parents=2', '--diff-merges=remerge'];
  const paths = yield* listCommits(root, ['--no-walk=unsorted', ...comparable, '--name-only', '--no-renames', '--format=', '--end-of-options', ...commits], deadline);

  return Array.dedupe(paths);
});
