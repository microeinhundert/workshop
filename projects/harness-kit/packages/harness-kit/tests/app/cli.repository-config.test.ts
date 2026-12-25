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
 * Commands the verifier may run: a check, read-only git, both also aimed at a folder, and the version of node.
 */
const LISTED_COMMANDS = [
  'npm run check',
  'npm run -s workspace:check',
  'npm run -s test:coverage',
  'npm run -s check:agent',
  'npm run -s check:agent -- wait',
  'npm run test -- --filter=@microeinhundert/harness-kit',
  'npm run -s lint --prefix WORKTREE/packages/x -- src/a.ts',
  'git -C WORKTREE status',
  'git diff --stat HEAD~1',
  'node -v',
];

/**
 * Commands the verifier may not run: a check that writes, in a folder it does not name whole or beside another command,
 * git that writes, a script that is no check and any other program.
 */
const UNLISTED_COMMANDS = ['npm run -s lint -- --fix', 'npm run -s lint --prefix ../x', 'npm run -s lint --prefix WORKTREE/../../..', 'npm run check && rm -rf x', 'npm run build', 'git -C WORKTREE commit -m x', 'git diff --output=x', 'ls'];

/**
 * What the `merge-target` Policy refuses a merge with whose target it cannot read.
 */
const PLAIN_MERGE = 'A merge is allowed only as one plain `gh pr merge <number>`';

/**
 * Merges whose target cannot be read from the line: no number, a flag beside how to merge, another command around it,
 * another repository.
 */
const UNREADABLE_MERGES = ['gh pr merge --auto', `gh pr merge ${PULL_REQUESTS.intoBranch} --admin`, `cd x && gh pr merge ${PULL_REQUESTS.intoBranch}`, 'gh api -X PUT repos/o/r/pulls/5/merge'];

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
      commands: [`gh pr view ${PULL_REQUESTS.intoMain}`],
      kind: 'a command that merges nothing',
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
