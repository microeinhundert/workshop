import { Array, Option, pipe, String } from 'effect';

import { FILE_PULL_REQUEST_ANSWERS } from '#tests/helpers/repository-file-pull-requests.ts';
import { GUARDED_PATHS, UNGUARDED_PATHS } from '#tests/helpers/repository-guarded-paths.ts';
import { behindBy, checkRun, checkRuns, page, PASSED_CHECKS, plain, pullRequest, type PullRequestAnswers, review, reviewed } from '#tests/helpers/repository-pull-request-answers.ts';

/**
 * The number of the first pull request that changes one guarded file; the others follow it.
 */
const FIRST_GUARDED = 2400;

/**
 * The number of the first pull request that changes one guarded file written in capitals; the others follow it.
 */
const FIRST_SHOUTED = 2700;

/**
 * The pull requests into `main` that each change one of the `GUARDED_PATHS` and nothing else:
 * the number of each and the path it changes, and the same for the one that changes the path
 * written in capitals, which is the same file on a disk that takes no notice of case.
 */
export const GUARDED_PULL_REQUESTS = Array.map(GUARDED_PATHS, (path, index) => {
  return {
    number: FIRST_GUARDED + index,
    path,
    shouted: {
      number: FIRST_SHOUTED + index,
      path: String.toUpperCase(path),
    },
  };
});

/**
 * The pull requests of the tests, each named by what GitHub says of it. All
 * but `intoBranch` merge into `main`; `unknown` is one GitHub does not know.
 */
export const PULL_REQUESTS = {
  behind: 2345,
  cancelledCheck: 2359,
  changesRequested: 2349,
  failedCheck: 2338,
  failedThenSkippedCheck: 2360,
  foreignCheck: 2342,
  fullReviewPage: 2350,
  intoBranch: 2336,
  lowRisk: 2335,
  manyFiles: 2348,
  manyLines: 2347,
  missingCheck: 2340,
  missingTitle: 2358,
  negativeBehind: 2365,
  negativeLines: 2364,
  release: 2356,
  runningCheck: 2339,
  skippedCheck: 2341,
  uncountedChecks: 2343,
  unknown: 2337,
  unknownReviewState: 2352,
  unreadableChecks: 2344,
  unreadableComparison: 2346,
  unreadableReviews: 2351,
};

/**
 * The most files a low-risk pull request may change.
 */
const MOST_FILES = 15;

/**
 * The number of the first pull request that changes only paths near the guarded ones; the others follow it.
 */
const FIRST_NEAR_GUARDED = 2500;

/**
 * The low-risk pull requests into `main` that together change the `UNGUARDED_PATHS` the low-risk one of
 * {@link PULL_REQUESTS} does not, each as many files as one may: the number of each and the paths it changes.
 */
export const NEAR_GUARDED_PULL_REQUESTS = pipe(
  UNGUARDED_PATHS,
  Array.drop(MOST_FILES),
  Array.chunksOf(MOST_FILES),
  Array.map((paths, index) => {
    return {
      number: FIRST_NEAR_GUARDED + index,
      paths,
    };
  }),
);

/**
 * A low-risk pull request that holds every rule at its edge: as many lines and files as one may change, the
 * files over two pages and each near a guarded path (the first of the `UNGUARDED_PATHS`); each check passed
 * at last, after the failed run of a wrong title and the cancelled one of an edit, with the skipped runs of
 * a draft numbered in front of the passed one and behind it, all listed the earliest first, beside a later
 * failed run another app reported under a required name and a failed check that is not required; a reviewer
 * who asked for changes and then approved, one whose request was dismissed and one who only commented.
 */
const LOW_RISK: PullRequestAnswers = {
  checkRuns: checkRuns(
    [checkRun('Tasks', 'skipped'), checkRun('Title', 'failure'), checkRun('Title', 'cancelled'), ...PASSED_CHECKS, checkRun('Coverage', 'skipped'), checkRun('Workflows', 'skipped'), checkRun('Tasks', 'failure', 'another-app'), checkRun('Audit', 'failure')],
    PASSED_CHECKS.length + 7,
    true,
  ),
  comparison: behindBy(0),
  files: Option.some([page(Array.take(UNGUARDED_PATHS, 8)), page(Array.take(Array.drop(UNGUARDED_PATHS, 8), MOST_FILES - 8))]),
  number: PULL_REQUESTS.lowRisk,
  pullRequest: pullRequest(PULL_REQUESTS.lowRisk, {
    additions: 180,
    deletions: 120,
    files: MOST_FILES,
  }),
  reviews: reviewed([review(1, 'CHANGES_REQUESTED'), review(2, 'DISMISSED'), review(3, 'COMMENTED'), review(1, 'APPROVED'), review(1, 'COMMENTED')]),
};

/**
 * What GitHub says of each pull request it knows: the low-risk one, those that change the
 * rest of the `UNGUARDED_PATHS`, one into another branch that breaks every rule its own
 * answer decides, and the others, each a {@link plain} one but for the one rule it breaks.
 */
export const PULL_REQUEST_ANSWERS: readonly PullRequestAnswers[] = [
  LOW_RISK,
  ...Array.map(NEAR_GUARDED_PULL_REQUESTS, ({ number, paths }): PullRequestAnswers => {
    return {
      ...plain(number),
      files: Option.some([page(paths)]),
      pullRequest: pullRequest(number, {
        files: Array.length(paths),
      }),
    };
  }),
  {
    ...plain(PULL_REQUESTS.intoBranch),
    pullRequest: pullRequest(PULL_REQUESTS.intoBranch, {
      additions: 5000,
      base: 'feature',
      files: 80,
      head: 'changeset-release/harness-kit',
    }),
  },
  {
    ...plain(PULL_REQUESTS.failedCheck),
    checkRuns: checkRuns([...PASSED_CHECKS, checkRun('Coverage', 'failure')]),
  },
  {
    ...plain(PULL_REQUESTS.runningCheck),
    checkRuns: checkRuns([...PASSED_CHECKS, checkRun('Workflows', null)]),
  },
  {
    ...plain(PULL_REQUESTS.missingCheck),
    checkRuns: checkRuns([checkRun('Coverage'), checkRun('Workflows'), checkRun('Title')]),
  },
  {
    ...plain(PULL_REQUESTS.missingTitle),
    checkRuns: checkRuns([checkRun('Tasks'), checkRun('Coverage'), checkRun('Workflows')]),
  },
  {
    ...plain(PULL_REQUESTS.cancelledCheck),
    checkRuns: checkRuns([...PASSED_CHECKS, checkRun('Title', 'cancelled')]),
  },
  {
    ...plain(PULL_REQUESTS.skippedCheck),
    checkRuns: checkRuns([checkRun('Tasks', 'skipped'), checkRun('Coverage'), checkRun('Workflows'), checkRun('Title')]),
  },
  {
    ...plain(PULL_REQUESTS.failedThenSkippedCheck),
    checkRuns: checkRuns([...PASSED_CHECKS, checkRun('Title', 'failure'), checkRun('Title', 'skipped')]),
  },
  {
    ...plain(PULL_REQUESTS.foreignCheck),
    checkRuns: checkRuns([checkRun('Tasks', 'success', 'another-app'), checkRun('Coverage'), checkRun('Workflows'), checkRun('Title')]),
  },
  {
    ...plain(PULL_REQUESTS.uncountedChecks),
    checkRuns: checkRuns(PASSED_CHECKS, 101),
  },
  {
    ...plain(PULL_REQUESTS.unreadableChecks),
    checkRuns: Option.none(),
  },
  {
    ...plain(PULL_REQUESTS.behind),
    comparison: behindBy(2),
  },
  {
    ...plain(PULL_REQUESTS.unreadableComparison),
    comparison: Option.none(),
  },
  {
    ...plain(PULL_REQUESTS.manyLines),
    pullRequest: pullRequest(PULL_REQUESTS.manyLines, {
      additions: 200,
      deletions: 101,
    }),
  },
  {
    ...plain(PULL_REQUESTS.manyFiles),
    pullRequest: pullRequest(PULL_REQUESTS.manyFiles, {
      files: 16,
    }),
  },
  {
    ...plain(PULL_REQUESTS.changesRequested),
    reviews: reviewed([review(1, 'APPROVED'), review(2, 'APPROVED'), review(1, 'CHANGES_REQUESTED'), review(1, 'COMMENTED')]),
  },
  {
    ...plain(PULL_REQUESTS.fullReviewPage),
    reviews: reviewed(
      Array.makeBy(100, (index) => {
        return review(index, 'APPROVED');
      }),
    ),
  },
  {
    ...plain(PULL_REQUESTS.unreadableReviews),
    reviews: Option.none(),
  },
  {
    ...plain(PULL_REQUESTS.unknownReviewState),
    reviews: reviewed([review(1, 'ESCALATED')]),
  },
  {
    ...plain(PULL_REQUESTS.negativeLines),
    pullRequest: pullRequest(PULL_REQUESTS.negativeLines, {
      additions: -5000,
      deletions: 5200,
    }),
  },
  {
    ...plain(PULL_REQUESTS.negativeBehind),
    comparison: behindBy(-1),
  },
  {
    ...plain(PULL_REQUESTS.release),
    pullRequest: pullRequest(PULL_REQUESTS.release, {
      head: 'changeset-release/harness-kit',
    }),
  },
  ...FILE_PULL_REQUEST_ANSWERS,
  ...Array.flatMap(GUARDED_PULL_REQUESTS, ({ number, path, shouted }): readonly PullRequestAnswers[] => {
    return [
      {
        ...plain(number),
        files: Option.some([page([path])]),
      },
      {
        ...plain(shouted.number),
        files: Option.some([page([shouted.path])]),
      },
    ];
  }),
];
