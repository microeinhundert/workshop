import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, pipe, Predicate, String } from 'effect';

import { apiMerge, apiMergeOf, mergeEndpoint, mergeOf } from '#tests/helpers/repository-merges.ts';
import { IN_MAIN, isPassed, isRefusedFor, strays } from '#tests/helpers/repository-policies.ts';
import { headCommit } from '#tests/helpers/repository-pull-request-answers.ts';
import { PULL_REQUESTS } from '#tests/helpers/repository-pull-requests.ts';

/**
 * How long a case may run: one bundled hook run per command, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * The head commit of the low-risk pull request.
 */
const HEAD = headCommit(PULL_REQUESTS.lowRisk);

/**
 * The head commit of another pull request, which the low-risk one's is not.
 */
const ANOTHER_HEAD = headCommit(PULL_REQUESTS.behind);

/**
 * The first characters of the low-risk pull request's head commit, as git shortens it.
 */
const SHORT_HEAD = pipe(HEAD, String.slice(0, 12));

/**
 * The merge of the low-risk pull request with no pin, as it was written before a merge into `main` needed one.
 */
const UNPINNED_MERGE = `gh pr merge ${PULL_REQUESTS.lowRisk} --squash`;

/**
 * The pinned merge of the low-risk pull request in its two forms, and written in each other way that names its head
 * commit in full and alone: the pin in front of how to merge, twice, with the long flag, in front of the endpoint's
 * other field, as the only field, and behind the endpoint that stands in front of its method.
 */
const PINNED_MERGES = [
  mergeOf(PULL_REQUESTS.lowRisk),
  apiMergeOf(PULL_REQUESTS.lowRisk),
  `gh pr merge ${PULL_REQUESTS.lowRisk} --match-head-commit ${HEAD} --squash --delete-branch`,
  `gh pr merge ${PULL_REQUESTS.lowRisk} --match-head-commit ${HEAD} -s --match-head-commit ${HEAD}`,
  `${apiMerge(PULL_REQUESTS.lowRisk)} --raw-field sha=${HEAD} -F merge_method=squash`,
  `${apiMerge(PULL_REQUESTS.lowRisk)} -f sha=${HEAD}`,
  `gh api ${mergeEndpoint(PULL_REQUESTS.lowRisk)} --method PUT -f sha=${HEAD} -f merge_method=squash`,
];

/**
 * Merges of the low-risk pull request that do not name its head commit in full and alone, in each form: with no pin,
 * with another commit, with the head commit shortened or with a character behind it, with a name in its place, and
 * with the head commit beside another, in front of it or behind.
 */
const UNPINNED_MERGES = [
  UNPINNED_MERGE,
  `${apiMerge(PULL_REQUESTS.lowRisk)} -f merge_method=squash`,
  apiMerge(PULL_REQUESTS.lowRisk),
  mergeOf(PULL_REQUESTS.lowRisk, ANOTHER_HEAD),
  apiMergeOf(PULL_REQUESTS.lowRisk, ANOTHER_HEAD),
  mergeOf(PULL_REQUESTS.lowRisk, SHORT_HEAD),
  apiMergeOf(PULL_REQUESTS.lowRisk, SHORT_HEAD),
  mergeOf(PULL_REQUESTS.lowRisk, `${HEAD}0`),
  apiMergeOf(PULL_REQUESTS.lowRisk, `${HEAD}0`),
  mergeOf(PULL_REQUESTS.lowRisk, 'HEAD'),
  `${mergeOf(PULL_REQUESTS.lowRisk)} --match-head-commit ${ANOTHER_HEAD}`,
  `${mergeOf(PULL_REQUESTS.lowRisk, ANOTHER_HEAD)} --match-head-commit ${HEAD}`,
  `${apiMergeOf(PULL_REQUESTS.lowRisk)} -f sha=${ANOTHER_HEAD}`,
  `${apiMergeOf(PULL_REQUESTS.lowRisk, ANOTHER_HEAD)} --raw-field sha=${HEAD}`,
];

/**
 * Merges of the low-risk pull request whose pin the Policy does not read, so that it refuses them as it does any merge
 * that is not one plain line: the flag with its value attached, a field GitHub CLI may send as another type or read
 * from a file, a quoted commit, one a command prints, and a pin with no commit.
 */
const UNREADABLE_PINS = [
  `gh pr merge ${PULL_REQUESTS.lowRisk} --squash --match-head-commit=${HEAD}`,
  `${apiMerge(PULL_REQUESTS.lowRisk)} -F sha=${HEAD}`,
  `${apiMerge(PULL_REQUESTS.lowRisk)} --field sha=${HEAD}`,
  `${apiMerge(PULL_REQUESTS.lowRisk)} -F sha=@head.txt`,
  `gh pr merge ${PULL_REQUESTS.lowRisk} --squash --match-head-commit "${HEAD}"`,
  `gh pr merge ${PULL_REQUESTS.lowRisk} --squash --match-head-commit $(git rev-parse HEAD)`,
  `gh pr merge ${PULL_REQUESTS.lowRisk} --squash --match-head-commit`,
  `${apiMerge(PULL_REQUESTS.lowRisk)} -f sha=`,
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's merge-target Policy, for the commit a merge into main names", (it) => {
  it.effect(
    'lets the merge of a low-risk pull request pass that names its head commit in full and alone',
    () => {
      return Effect.gen(function* () {
        const refused = yield* strays(IN_MAIN, PINNED_MERGES, isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'refuses the merge of a low-risk pull request that does not name its head commit in full and alone',
    () => {
      return Effect.gen(function* () {
        const reason = `Pull request #${PULL_REQUESTS.lowRisk} merges into main, and the merge does not name its head commit, ${HEAD}, in full and alone.`;
        const passed = yield* strays(IN_MAIN, UNPINNED_MERGES, isRefusedFor(reason));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'tells with the refusal how to write the merge with the head commit, in both forms',
    () => {
      return Effect.gen(function* () {
        const tellsBoth = Predicate.and(isRefusedFor(`\`${mergeOf(PULL_REQUESTS.lowRisk)}\``), isRefusedFor(`\`${apiMergeOf(PULL_REQUESTS.lowRisk)}\``));
        const silent = yield* strays(IN_MAIN, [UNPINNED_MERGE, mergeOf(PULL_REQUESTS.lowRisk, SHORT_HEAD)], tellsBoth);

        assert.deepStrictEqual(silent, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'refuses the merge of a low-risk pull request whose pin it cannot read',
    () => {
      return Effect.gen(function* () {
        const passed = yield* strays(IN_MAIN, UNREADABLE_PINS, isRefusedFor('A merge is allowed only as one plain `gh pr merge <number>`'));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );
});
