import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { apiMerge, apiMergeOf, mergeOf } from '#tests/helpers/repository-merges.ts';
import { IN_MAIN, isPassed, isRefusedFor, strays } from '#tests/helpers/repository-policies.ts';
import { PULL_REQUESTS } from '#tests/helpers/repository-pull-requests.ts';

/**
 * How long a case may run: one bundled hook run per command, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * What the `merge-target` Policy refuses a merge with whose target it cannot read.
 */
const PLAIN_MERGE = 'A merge is allowed only as one plain `gh pr merge <number>`';

/**
 * The merges of the pull request into another branch than `main`, in each form: with no pin, as before, pinned to its
 * head commit, and pinned to a commit that is not its head, which GitHub refuses itself.
 */
const BRANCH_MERGES = [
  `gh pr merge ${PULL_REQUESTS.intoBranch} --squash`,
  `${apiMerge(PULL_REQUESTS.intoBranch)} -f merge_method=squash`,
  mergeOf(PULL_REQUESTS.intoBranch),
  apiMergeOf(PULL_REQUESTS.intoBranch),
  mergeOf(PULL_REQUESTS.intoBranch, 'abc1234'),
  `${apiMerge(PULL_REQUESTS.intoBranch)} -f sha=abc1234`,
];

/**
 * Merges whose target cannot be read from the line: no number, a flag beside how
 * to merge, another command around it, another repository, a script a shell runs.
 */
const UNREADABLE_MERGES = ['gh pr merge --auto', `gh pr merge ${PULL_REQUESTS.intoBranch} --admin`, `cd x && gh pr merge ${PULL_REQUESTS.intoBranch}`, 'gh api -X PUT repos/o/r/pulls/5/merge', 'sh -c"gh pr merge 5"'];

/**
 * Merges written in another way than one plain line: a word quoted whole or in part, a command
 * right behind the endpoint, a number a command prints, a flag with its value attached or
 * bundled with another, one in front of a word of `gh`, and a line continued by a backslash.
 */
const SPELLED_MERGES = [
  'gh api -X PUT "repos/o/r/pulls/5/merge"',
  "gh api -X PUT 'repos/o/r/pulls/5/merge'",
  'gh api "-X" "PUT" repos/o/r/pulls/5/merge',
  'gh "api" -X PUT repos/o/r/pulls/5/merge',
  'gh "pr" "merge" 5 --squash',
  'gh api -X PUT repos/o/r/pulls/5/merge; echo done',
  'gh api -X PUT repos/o/r/pulls/5/merge|cat',
  '(gh api -X PUT repos/o/r/pulls/5/merge)',
  'gh api -X PUT repos/o/r/pulls/$(gh pr view --json number --jq .number)/merge',
  'gh api -XPUT repos/o/r/pulls/5/merge',
  'gh api -iXPUT repos/o/r/pulls/5/merge',
  'gh api repos/o/r/pulls/5/merge -fmerge_method=squash',
  'gh api repos/o/r/pulls/5/merge -Fmerge_method=squash',
  'gh -X PUT api repos/o/r/pulls/5/merge',
  'gh --method=PUT api repos/o/r/pulls/5/merge',
  'gh pr -R o/r merge 5 --squash',
  'gh pr --repo=o/r merge 5 --squash',
  'gh -R o/r pr merge 5 --squash',
  'gh pr --subject "Merge it" merge 5',
  'gh -H "Accept: application/json" api -X PUT repos/o/r/pulls/5/merge',
  'gh -R $(gh repo view --json name --jq .name) pr merge 5',
  'gh pr mer"ge" 5',
  String.raw`gh pr m\erge 5`,
  'gh api -X PUT repos/o/r/pulls/5/"merge"',
  'gh api -X PUT repos/o/r/pulls/""/merge',
  'gh api -"-method" PUT repos/o/r/pulls/5/merge',
  'gh api -X PUT "repos/o/r/pulls"/5/merge',
  'gh api \\\n  -X PUT repos/o/r/pulls/5/merge',
  'gh api -X PUT \\\n  repos/o/r/pulls/5/merge',
  'gh pr \\\n  merge 5 --squash',
  'gh \\\n  pr merge 5 --squash',
];

/**
 * The two lines that print the help of the merge command.
 */
const MERGE_HELP = ['gh pr merge --help', 'gh pr merge -h'];

/**
 * Lines near those two, which are read as any other merge: a help flag beside a
 * number or another flag, with a value or bundled, another command around it, a
 * quoted word, a flag in front of a word of `gh`, and a second or a continued line.
 */
const NEAR_MERGE_HELP = [
  'gh pr merge --help 5',
  'gh pr merge 5 --help',
  'gh pr merge -h 5',
  'gh pr merge 5 -h',
  'gh pr merge --squash --help',
  'gh pr merge --help=false',
  'gh pr merge -hs',
  'gh pr merge --help; gh pr merge 5',
  'gh pr merge --help && gh pr merge 5',
  'gh pr merge --help | cat',
  'cd x && gh pr merge --help',
  'gh pr merge "--help"',
  'gh -R o/r pr merge --help',
  'gh pr -R o/r merge --help',
  'gh pr merge --help\ngh pr merge 5',
  'gh pr merge\n--help',
  'gh pr merge \\\n  --help',
];

/**
 * Commands near a merge that merge nothing: a pull request read or searched for, a call that only reads whether one is
 * merged, also in front of another command's `-F`, and a call on another endpoint.
 */
const MERGELESS_COMMANDS = [
  `gh pr view ${PULL_REQUESTS.lowRisk}`,
  'gh pr -R o/r view 5',
  'gh pr list --search merge',
  'gh api repos/o/r/pulls/5/merge',
  'gh api "repos/o/r/pulls/5/merge" --silent',
  'gh api repos/o/r/pulls/5/merge\ngit commit -F message.txt',
  'gh api repos/o/r/pulls/5/merge-notes -f a=b',
  'gh api repos/o/r/pulls/5/comments -f body=x -f path=src/merge.ts',
  'gh api repos/o/r/issues/5/comments -F body=@note.md',
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's own Policies", (it) => {
  it.effect.each([
    {
      commands: BRANCH_MERGES,
      kind: 'a merge into another branch than main, of a pull request that is not low-risk, pinned or not',
    },
    {
      commands: MERGELESS_COMMANDS,
      kind: 'a command that merges nothing',
    },
    {
      commands: MERGE_HELP,
      kind: 'the help of the merge command',
    },
  ])(
    'let a command pass: $kind',
    ({ commands }) => {
      return Effect.gen(function* () {
        const refused = yield* strays(IN_MAIN, commands, isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      commands: [`gh pr merge ${PULL_REQUESTS.unknown} --squash`],
      kind: 'a merge of a pull request GitHub does not answer for',
      reason: `GitHub did not say which branch pull request #${PULL_REQUESTS.unknown} merges into.`,
    },
    {
      commands: [`gh pr merge ${PULL_REQUESTS.negativeLines} --squash`],
      kind: 'a merge of a pull request that adds fewer than no lines',
      reason: `GitHub did not say which branch pull request #${PULL_REQUESTS.negativeLines} merges into.`,
    },
    {
      commands: UNREADABLE_MERGES,
      kind: 'a merge whose target the line does not show',
      reason: PLAIN_MERGE,
    },
    {
      commands: SPELLED_MERGES,
      kind: 'a merge written in another way than one plain line',
      reason: PLAIN_MERGE,
    },
    {
      commands: NEAR_MERGE_HELP,
      kind: 'a merge with a help flag that is not the whole line',
      reason: PLAIN_MERGE,
    },
  ])(
    'refuse a command: $kind',
    ({ commands, reason }) => {
      return Effect.gen(function* () {
        const passed = yield* strays(IN_MAIN, commands, isRefusedFor(reason));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );
});
