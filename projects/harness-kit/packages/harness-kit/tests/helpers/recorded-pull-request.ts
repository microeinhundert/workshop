import { Array, Option } from 'effect';

import type { PullRequestAnswers } from '#tests/helpers/repository-pull-request-answers.ts';

/**
 * The head commit of the recorded pull request.
 */
const COMMIT = 'dac13440b42df25609fd2511697f851f7eb12113';

/**
 * What is recorded of a check run: its number, its name, how it ended, its suite, and when it started and ended.
 */
type RecordedRun = readonly [id: number, name: string, conclusion: string, suite: number, startedAt: string, completedAt: string];

/**
 * A check run as GitHub lists it, of the fields around those the `merge-target` Policy reads: every run of the
 * recorded commit was reported by GitHub Actions and had ended.
 */
const checkRun = ([id, name, conclusion, suite, startedAt, completedAt]: RecordedRun) => {
  return {
    app: {
      id: 15_368,
      name: 'GitHub Actions',
      slug: 'github-actions',
    },
    check_suite: {
      id: suite,
    },
    completed_at: completedAt,
    conclusion,
    head_sha: COMMIT,
    id,
    name,
    started_at: startedAt,
    status: 'completed',
  };
};

/**
 * The suite of the CI run that did the work.
 */
const CI = 141_365_520_821;

/**
 * The suite of the CI run for the draft, every job of which was skipped.
 */
const DRAFT_CI = 141_365_414_643;

/**
 * The check runs of the recorded commit, the latest first as GitHub lists them: the jobs of CI
 * and the title's check, each beside the skipped run of the draft or the cancelled run of an
 * edit, and the checks that are not required, but for the skipped job of the tests' matrix.
 */
const CHECK_RUNS: readonly RecordedRun[] = [
  [161_683_970_796, 'Coverage', 'success', CI, '2026-12-28T11:06:32Z', '2026-12-28T11:07:40Z'],
  [161_683_528_430, 'Title', 'success', 141_365_522_049, '2026-12-28T11:05:43Z', '2026-12-28T11:06:13Z'],
  [161_683_510_100, 'Test (1/4)', 'success', CI, '2026-12-28T11:05:40Z', '2026-12-28T11:06:20Z'],
  [161_683_509_995, 'Check', 'success', 141_365_521_115, '2026-12-28T11:05:40Z', '2026-12-28T11:06:08Z'],
  [161_683_509_963, 'Tasks', 'success', CI, '2026-12-28T11:05:40Z', '2026-12-28T11:06:41Z'],
  [161_683_509_895, 'Test (4/4)', 'success', CI, '2026-12-28T11:05:41Z', '2026-12-28T11:06:25Z'],
  [161_683_509_634, 'Test (3/4)', 'success', CI, '2026-12-28T11:05:41Z', '2026-12-28T11:06:11Z'],
  [161_683_509_594, 'Test (2/4)', 'success', CI, '2026-12-28T11:05:40Z', '2026-12-28T11:06:25Z'],
  [161_683_509_450, 'Workflows', 'success', CI, '2026-12-28T11:05:40Z', '2026-12-28T11:05:52Z'],
  [161_683_476_951, 'Workflows', 'skipped', DRAFT_CI, '2026-12-28T11:05:30Z', '2026-12-28T11:05:20Z'],
  [161_683_439_252, 'Check', 'skipped', 141_365_414_941, '2026-12-28T11:05:26Z', '2026-12-28T11:05:20Z'],
  [161_683_385_347, 'Coverage', 'skipped', DRAFT_CI, '2026-12-28T11:05:20Z', '2026-12-28T11:05:20Z'],
  [161_683_383_851, 'Tasks', 'skipped', DRAFT_CI, '2026-12-28T11:05:20Z', '2026-12-28T11:05:20Z'],
  [161_683_381_384, 'Title', 'cancelled', 141_365_414_728, '2026-12-28T11:05:26Z', '2026-12-28T11:05:35Z'],
];

/**
 * A file a pull request changes where it stands, as GitHub lists it: it names no old path.
 */
const changed = (filename: string, additions: number, deletions: number) => {
  return {
    additions,
    changes: additions + deletions,
    deletions,
    filename,
    sha: 'e9e26c56aa1e814e18b3f3bb5723d63909e96102',
    status: 'modified',
  };
};

/**
 * The number of the recorded pull request, and its head commit.
 */
export const RECORDED = {
  commit: COMMIT,
  number: 3336,
};

/**
 * What GitHub answered for a pull request of this repository on 28 December 2026, each answer whole in the fields
 * around those the `merge-target` Policy reads and not cut down by any filter, so that the Policy's own `jq` filters
 * run over it. Four things are other than recorded, so that every rule but the last holds and the answer shows each
 * filter's work: the commit is no longer behind `main`, a review stands where there was none, the three files are two
 * changed in place and one renamed out of a guarded folder, on two pages, and the first of them stands under the name
 * of an unguarded file, the recorded one being guarded since.
 */
export const RECORDED_ANSWERS: PullRequestAnswers = {
  checkRuns: Option.some({
    check_runs: Array.map(CHECK_RUNS, checkRun),
    total_count: CHECK_RUNS.length,
  }),
  comparison: Option.some({
    ahead_by: 2,
    behind_by: 0,
    status: 'ahead',
    total_commits: 2,
  }),
  files: Option.some([
    [changed('docs/research.md', 11, 0), changed('docs/machine-setup.md', 8, 0)],
    [
      {
        ...changed('docs/tools.md', 19, 1),
        previous_filename: 'docs/agents/tools.md',
        status: 'renamed',
      },
    ],
  ]),
  number: RECORDED.number,
  pullRequest: {
    additions: 38,
    base: {
      ref: 'main',
      sha: '7ed586b2d30d68d73a7904a3a74cd9e42628a17d',
    },
    changed_files: 3,
    commits: 2,
    deletions: 1,
    draft: false,
    head: {
      ref: 'harness/mcp-servers',
      sha: COMMIT,
    },
    mergeable_state: 'clean',
    merged: false,
    number: RECORDED.number,
    state: 'open',
  },
  reviews: Option.some([
    {
      commit_id: COMMIT,
      id: 1,
      state: 'COMMENTED',
      submitted_at: '2026-12-28T11:08:00Z',
      user: {
        id: 1,
        type: 'User',
      },
    },
  ]),
};
