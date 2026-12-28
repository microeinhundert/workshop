import { Array, Option, type Schema, String } from 'effect';

/**
 * What GitHub says of one pull request of the tests, each answer cut down as the `jq` filter does that the
 * `merge-target` Policy asks with; none where `gh` fails, as it does for an endpoint GitHub does not answer.
 */
export interface PullRequestAnswers {
  /**
   * The check runs of its head commit.
   */
  readonly checkRuns: Option.Option<Schema.Json>;
  /**
   * How far its head commit is behind `main`.
   */
  readonly comparison: Option.Option<Schema.Json>;
  /**
   * The files it changes, page by page.
   */
  readonly files: Option.Option<readonly Schema.Json[]>;
  readonly number: number;
  /**
   * The pull request itself.
   */
  readonly pullRequest: Schema.Json;
  readonly reviews: Option.Option<Schema.Json>;
}

/**
 * What a pull request says of itself, where it differs from a small one into `main`.
 */
interface PullRequestFields {
  readonly additions?: number;
  readonly base?: string;
  readonly deletions?: number;
  readonly files?: number;
  readonly head?: string;
}

/**
 * The head commit of a pull request of the tests: its number, filled up to the length of a commit's hash.
 */
export const headCommit = (number: number) => {
  return String.padStart(`${number}`, 40, '0');
};

/**
 * A pull request as GitHub describes it: a small one into `main`, but for the given fields.
 */
export const pullRequest = (number: number, { additions = 10, base = 'main', deletions = 5, files = 1, head = 'docs/typo' }: PullRequestFields = {}) => {
  return {
    additions,
    base,
    deletions,
    files,
    head,
    sha: headCommit(number),
  };
};

/**
 * What a check run says of itself, but for its number.
 */
interface CheckRunFields {
  readonly app: string;
  readonly conclusion: null | string;
  readonly name: string;
}

/**
 * The number of the earliest check run of a commit; the later ones follow it.
 */
const FIRST_CHECK_RUN = 161_710_000_000;

/**
 * A check run: its name, how it ended (null while it runs) and the app that reported it.
 */
export const checkRun = (name: string, conclusion: null | string = 'success', app = 'github-actions'): CheckRunFields => {
  return {
    app,
    conclusion,
    name,
  };
};

/**
 * The check runs of a commit, given from the earliest to the latest and numbered so, of which GitHub counts as many as
 * it lists unless told otherwise. GitHub lists the latest first; `earliestFirst` lists them the other way round.
 */
export const checkRuns = (runs: readonly CheckRunFields[], total = Array.length(runs), earliestFirst = false) => {
  const numbered = Array.map(runs, (run, index) => {
    return {
      ...run,
      id: FIRST_CHECK_RUN + index,
    };
  });

  return Option.some({
    runs: earliestFirst ? numbered : Array.reverse(numbered),
    total,
  });
};

/**
 * A commit that is so many commits behind `main`.
 */
export const behindBy = (behind: number) => {
  return Option.some({
    behind,
  });
};

/**
 * A changed file: its path, what the pull request does with it, and the path it came from, which GitHub gives for a
 * renamed or a copied file alone.
 */
export const changedFile = (filename: string, status = 'modified', cameFrom: null | string = null) => {
  return {
    filename,
    previous_filename: cameFrom,
    status,
  };
};

/**
 * One page of changed files, each changed where it stands.
 */
export const page = (paths: readonly string[]) => {
  return Array.map(paths, (path) => {
    return changedFile(path);
  });
};

/**
 * A review: its reviewer's id and its state.
 */
export const review = (reviewer: number, state: string) => {
  return {
    reviewer,
    state,
  };
};

/**
 * The reviews of a pull request, oldest first.
 */
export const reviewed = (reviews: readonly Schema.Json[]) => {
  return Option.some({
    reviews,
  });
};

/**
 * The four required checks, each passed.
 */
export const PASSED_CHECKS = [checkRun('Tasks'), checkRun('Coverage'), checkRun('Workflows'), checkRun('Title')];

/**
 * A pull request into `main` that every rule of a low-risk one holds for, in the plainest way: one file of
 * documentation, the four checks passed, `main`'s tip in its branch and no review.
 */
export const plain = (number: number): PullRequestAnswers => {
  return {
    checkRuns: checkRuns(PASSED_CHECKS),
    comparison: behindBy(0),
    files: Option.some([page(['docs/machine-setup.md'])]),
    number,
    pullRequest: pullRequest(number),
    reviews: reviewed([]),
  };
};
