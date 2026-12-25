import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { type Caller, IN_MAIN, isPassed, isRefusedFor, PULL_REQUESTS, strays } from '#tests/helpers/repository-policies.ts';

/**
 * How long a case may run: one bundled hook run per command, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * The `verifier` agent in the main checkout.
 */
const VERIFIER: Caller = {
  agentType: Option.some('verifier'),
  folder: 'MAIN',
};

/**
 * An agent of another type in the main checkout.
 */
const BUILDER: Caller = {
  agentType: Option.some('builder'),
  folder: 'MAIN',
};

/**
 * What the `verifier-commands` Policy refuses a command with.
 */
const VERIFIER_RUNS = 'The verifier runs only, each alone:';

/**
 * Commands the verifier may run: a check and read-only git, both also aimed at a folder, the last lines of a file and
 * the version of node.
 */
const LISTED_COMMANDS = [
  'npm run check',
  'npm run -s workspace:check',
  'npm run -s test:coverage',
  'npm run -s check:agent',
  'npm run -s check:agent -- wait',
  'npm run test -- --filter=@microeinhundert/harness-kit',
  'npm run -s lint --prefix WORKTREE/packages/x -- src/a.ts',
  'npm run -s --prefix WORKTREE test:coverage',
  'npm run --prefix WORKTREE/packages/x lint -- src/a.ts',
  'git -C WORKTREE status',
  'git diff --stat HEAD~1',
  'git rev-parse HEAD',
  'git -C WORKTREE rev-parse --short HEAD',
  'git branch --show-current',
  'git -C WORKTREE branch --show-current',
  'tail -n 60 WORKTREE/check.log',
  'node -v',
];

/**
 * Commands the verifier may not run: a check that writes, in a folder it does not name whole or beside another command,
 * git that writes or asks for anything but the tip, a script that is no check, a file it does not name whole or follows
 * without end, and any other program.
 */
const UNLISTED_COMMANDS = [
  'npm run -s lint -- --fix',
  'npm run -s lint --prefix ../x',
  'npm run -s lint --prefix WORKTREE/../../..',
  'npm run -s --prefix ../x lint',
  'npm run -s --prefix WORKTREE/../../.. lint',
  'npm run -s --prefix WORKTREE lint -- --fix',
  'npm run -s --prefix WORKTREE build',
  'npm run -s --prefix WORKTREE lint --prefix MAIN',
  'npm run check && rm -rf x',
  'npm run build',
  'git -C WORKTREE commit -m x',
  'git diff --output=x',
  'git branch',
  'git branch x',
  'git branch -D x',
  'git branch --show-current x',
  'git -C WORKTREE branch x',
  'git rev-parse main',
  'git rev-parse --short HEAD --git-dir',
  'tail -n 60 check.log',
  'tail -n 60 WORKTREE/../check.log',
  'tail -n 60 WORKTREE/check.log > WORKTREE/x',
  'tail -f WORKTREE/check.log',
  'ls',
];

/**
 * What the `merge-target` Policy refuses a merge with whose target it cannot read.
 */
const PLAIN_MERGE = 'A merge is allowed only as one plain `gh pr merge <number>`';

/**
 * Merges whose target cannot be read from the line: no number, a flag beside how to merge, another command around it,
 * another repository, a script a shell runs.
 */
const UNREADABLE_MERGES = ['gh pr merge --auto', `gh pr merge ${PULL_REQUESTS.intoBranch} --admin`, `cd x && gh pr merge ${PULL_REQUESTS.intoBranch}`, 'gh api -X PUT repos/o/r/pulls/5/merge', 'sh -c"gh pr merge 5"'];

/**
 * Merges written in another way than one plain line: a word quoted whole or in part, a command right behind the
 * endpoint, a number a command prints, a flag with its value attached or bundled with another, one in front of a word
 * of `gh`, and a line continued by a backslash.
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
 * Lines near those two, which are read as any other merge: a help flag beside a number or another flag, with a value or
 * bundled, another command around it, a quoted word, a flag in front of a word of `gh`, and a second or a continued
 * line.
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
  `gh pr view ${PULL_REQUESTS.intoMain}`,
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
      caller: VERIFIER,
      commands: LISTED_COMMANDS,
      kind: 'a check of the verifier',
    },
    {
      caller: BUILDER,
      commands: ['ls'],
      kind: 'a command of another agent that the verifier may not run',
    },
    {
      caller: IN_MAIN,
      commands: [`gh pr merge ${PULL_REQUESTS.intoBranch} --squash`],
      kind: 'a merge into another branch than main',
    },
    {
      caller: IN_MAIN,
      commands: MERGELESS_COMMANDS,
      kind: 'a command that merges nothing',
    },
    {
      caller: IN_MAIN,
      commands: MERGE_HELP,
      kind: 'the help of the merge command',
    },
  ])(
    'let a command pass: $kind',
    ({ caller, commands }) => {
      return Effect.gen(function* () {
        const refused = yield* strays(caller, commands, isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      caller: VERIFIER,
      commands: UNLISTED_COMMANDS,
      kind: 'any but a check of the verifier',
      reason: VERIFIER_RUNS,
    },
    {
      caller: IN_MAIN,
      commands: [`gh pr merge ${PULL_REQUESTS.intoMain} --squash`],
      kind: 'a merge into main',
      reason: `Pull request #${PULL_REQUESTS.intoMain} merges into main.`,
    },
    {
      caller: IN_MAIN,
      commands: [`gh pr merge ${PULL_REQUESTS.unknown} --squash`],
      kind: 'a merge of a pull request GitHub does not answer for',
      reason: `GitHub did not say which branch pull request #${PULL_REQUESTS.unknown} merges into.`,
    },
    {
      caller: IN_MAIN,
      commands: UNREADABLE_MERGES,
      kind: 'a merge whose target the line does not show',
      reason: PLAIN_MERGE,
    },
    {
      caller: IN_MAIN,
      commands: SPELLED_MERGES,
      kind: 'a merge written in another way than one plain line',
      reason: PLAIN_MERGE,
    },
    {
      caller: IN_MAIN,
      commands: NEAR_MERGE_HELP,
      kind: 'a merge with a help flag that is not the whole line',
      reason: PLAIN_MERGE,
    },
  ])(
    'refuse a command: $kind',
    ({ caller, commands, reason }) => {
      return Effect.gen(function* () {
        const passed = yield* strays(caller, commands, isRefusedFor(reason));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );
});
