import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { FILE_PULL_REQUESTS } from '#tests/helpers/repository-file-pull-requests.ts';
import { apiMergeOf, mergeOf } from '#tests/helpers/repository-merges.ts';
import { IN_MAIN, isPassed, isRefusedFor, strays } from '#tests/helpers/repository-policies.ts';
import { GUARDED_PULL_REQUESTS, NEAR_GUARDED_PULL_REQUESTS, PULL_REQUESTS } from '#tests/helpers/repository-pull-requests.ts';

/**
 * How long a case may run: one bundled hook run per command, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * Whether the `merge-target` Policy refused the merge of a pull
 * request into `main` for the rule of a low-risk one it breaks.
 */
const isRefusedAs = (number: number, finding: string) => {
  return isRefusedFor(`Pull request #${number} merges into main and is not low-risk: ${finding}.`);
};

/**
 * What the Policy says of a required check that did not pass.
 */
const notPassed = (check: string) => {
  return `the check ${check} has not passed on its head commit`;
};

/**
 * What the Policy says of a pull request whose check runs GitHub does not list in full.
 */
const CHECKS_UNREAD = 'GitHub did not say which checks ran on its head commit';

/**
 * What the Policy says of a pull request whose reviews GitHub does not list in full, or in words the Policy knows.
 */
const REVIEWS_UNREAD = 'GitHub did not say what all of its reviews ask for';

/**
 * What the Policy says of a pull request whose files GitHub does not name in full.
 */
const FILES_UNREAD = 'GitHub did not name every file it changes';

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's merge-target Policy, for a merge into main", (it) => {
  it.effect(
    'lets the merge of a low-risk pull request pass, each rule held at its edge',
    () => {
      return Effect.gen(function* () {
        const refused = yield* strays(IN_MAIN, [mergeOf(PULL_REQUESTS.lowRisk), apiMergeOf(PULL_REQUESTS.lowRisk)], isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'lets the merge of a pull request pass that changes only files near the guarded ones',
    () => {
      return Effect.gen(function* () {
        const merges = Array.map(NEAR_GUARDED_PULL_REQUESTS, ({ number }) => {
          return mergeOf(number);
        });

        const refused = yield* strays(IN_MAIN, merges, isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      finding: notPassed('Coverage'),
      kind: 'with a required check that failed last',
      number: PULL_REQUESTS.failedCheck,
    },
    {
      finding: notPassed('Title'),
      kind: 'with a required check cancelled last',
      number: PULL_REQUESTS.cancelledCheck,
    },
    {
      finding: notPassed('Title'),
      kind: 'without the check of its title',
      number: PULL_REQUESTS.missingTitle,
    },
    {
      finding: notPassed('Workflows'),
      kind: 'with a required check that runs again',
      number: PULL_REQUESTS.runningCheck,
    },
    {
      finding: notPassed('Tasks'),
      kind: 'with a required check that never ran',
      number: PULL_REQUESTS.missingCheck,
    },
    {
      finding: notPassed('Tasks'),
      kind: 'with a required check only skipped',
      number: PULL_REQUESTS.skippedCheck,
    },
    {
      finding: notPassed('Title'),
      kind: 'with a check skipped after it failed',
      number: PULL_REQUESTS.failedThenSkippedCheck,
    },
    {
      finding: notPassed('Tasks'),
      kind: 'with a check only another app reported',
      number: PULL_REQUESTS.foreignCheck,
    },
    {
      finding: CHECKS_UNREAD,
      kind: 'with more check runs than GitHub lists',
      number: PULL_REQUESTS.uncountedChecks,
    },
    {
      finding: CHECKS_UNREAD,
      kind: 'whose check runs GitHub does not show',
      number: PULL_REQUESTS.unreadableChecks,
    },
    {
      finding: 'its branch is 2 commits behind main',
      kind: "whose branch does not hold main's tip",
      number: PULL_REQUESTS.behind,
    },
    {
      finding: "GitHub did not say whether its branch holds main's tip",
      kind: 'whose comparison GitHub does not show',
      number: PULL_REQUESTS.unreadableComparison,
    },
    {
      finding: 'it changes too much: 301 of at most 300 lines, 1 of at most 15 files',
      kind: 'that changes one line too many',
      number: PULL_REQUESTS.manyLines,
    },
    {
      finding: 'it changes too much: 15 of at most 300 lines, 16 of at most 15 files',
      kind: 'that changes one file too many',
      number: PULL_REQUESTS.manyFiles,
    },
    {
      finding: 'a review asks for changes',
      kind: 'with a review that asks for changes',
      number: PULL_REQUESTS.changesRequested,
    },
    {
      finding: REVIEWS_UNREAD,
      kind: 'with a full page of reviews',
      number: PULL_REQUESTS.fullReviewPage,
    },
    {
      finding: REVIEWS_UNREAD,
      kind: 'whose reviews GitHub does not show',
      number: PULL_REQUESTS.unreadableReviews,
    },
    {
      finding: REVIEWS_UNREAD,
      kind: 'with a review in an unknown state',
      number: PULL_REQUESTS.unknownReviewState,
    },
    {
      finding: 'it changes a guarded file, AGENTS.md',
      kind: 'that moves a guarded file away',
      number: FILE_PULL_REQUESTS.renamedGuardedFile,
    },
    {
      finding: 'it changes a guarded file, AGENTS.md',
      kind: 'that copies a guarded file',
      number: FILE_PULL_REQUESTS.copiedGuardedFile,
    },
    {
      finding: FILES_UNREAD,
      kind: 'with a renamed file of no old path',
      number: FILE_PULL_REQUESTS.renamedFromNowhere,
    },
    {
      finding: FILES_UNREAD,
      kind: 'with a copied file of no old path',
      number: FILE_PULL_REQUESTS.copiedFromNowhere,
    },
    {
      finding: 'it changes a guarded file, AGENTS.md',
      kind: 'with a guarded old path on a changed file',
      number: FILE_PULL_REQUESTS.modifiedFromGuardedFile,
    },
    {
      finding: FILES_UNREAD,
      kind: 'with a file of no name',
      number: FILE_PULL_REQUESTS.namelessFile,
    },
    {
      finding: FILES_UNREAD,
      kind: 'with a renamed file of an empty old path',
      number: FILE_PULL_REQUESTS.emptyOldPath,
    },
    {
      finding: FILES_UNREAD,
      kind: 'with a file in an unknown state',
      number: FILE_PULL_REQUESTS.unknownFileStatus,
    },
    {
      finding: 'it changes no file',
      kind: 'that changes no file',
      number: FILE_PULL_REQUESTS.noFiles,
    },
    {
      finding: "GitHub did not say whether its branch holds main's tip",
      kind: 'that is fewer than no commits behind',
      number: PULL_REQUESTS.negativeBehind,
    },
    {
      finding: FILES_UNREAD,
      kind: 'with fewer files named than it changes',
      number: FILE_PULL_REQUESTS.missingFilesPage,
    },
    {
      finding: FILES_UNREAD,
      kind: 'whose files GitHub does not show',
      number: FILE_PULL_REQUESTS.unreadableFiles,
    },
    {
      finding: 'it is a release pull request, on changeset-release/harness-kit',
      kind: 'that is a release pull request',
      number: PULL_REQUESTS.release,
    },
  ])(
    'refuses the merge of a pull request $kind',
    ({ finding, number }) => {
      return Effect.gen(function* () {
        const passed = yield* strays(IN_MAIN, [mergeOf(number), apiMergeOf(number)], isRefusedAs(number, finding));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each(GUARDED_PULL_REQUESTS)(
    'refuses the merge of a pull request that changes the guarded $path, in any case of its letters',
    ({ number, path, shouted }) => {
      return Effect.gen(function* () {
        const passed = yield* strays(IN_MAIN, [mergeOf(number)], isRefusedAs(number, `it changes a guarded file, ${path}`));
        const passedShouted = yield* strays(IN_MAIN, [mergeOf(shouted.number)], isRefusedAs(shouted.number, `it changes a guarded file, ${shouted.path}`));

        assert.deepStrictEqual([...passed, ...passedShouted], []);
      });
    },
    CASE_TIMEOUT,
  );
});
