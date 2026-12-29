import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, pipe, String } from 'effect';

import { bashCall, type Caller, IN_MAIN, IN_WORKTREE, isPassed, isRefusedFor, timedAnswer } from '#tests/helpers/repository-policies.ts';

/**
 * The most CPU time the hook may use to answer a line, from starting Node to its exit; it used 127 to 265 ms for the
 * lines below on an idle Mac on macOS 15, and 217 to 433 ms on macOS 27 at a load of 20 (#3438). Two of the Policies
 * read no line longer than 10,000 characters (`READ_LIMIT` of the configuration), up to which a pattern whose time
 * grows with the square of the line stays within the bound. One that grows faster, or reads a far longer line, goes
 * past it: the `merge-target` Policy reads every line whole, since it would let the merge of a line it left unread
 * pass, so its time may grow only with the line's length. The bound is CPU time, not the time the run took, so that a
 * hook that waits for a loaded machine is not held for it.
 */
const ANSWER_TIME = Duration.seconds(1);

/**
 * How often a slow answer is measured again: other work on the machine inflates CPU time too, for seconds at a time
 * (`cli.startup.test.ts`), while a slow pattern is slow in every run. A run that never ends is stopped by the test's
 * timeout.
 */
const RETRIES = 2;

/**
 * The refusal of a command that runs CommonJS.
 */
const RUNS_COMMONJS = isRefusedFor('This command runs CommonJS (`node -p`, at ');

/**
 * The refusal of a stash in a linked worktree.
 */
const CHANGES_STASH = isRefusedFor('Every worktree of the repository shares one stash');

/**
 * The refusal of a merge whose target the line does not show.
 */
const UNREADABLE_MERGE = isRefusedFor('A merge is allowed only as one plain `gh pr merge <number>`');

/**
 * A long line, what it is made of, and what the hook is expected to answer.
 */
interface LongLine {
  readonly expected: typeof isPassed;
  readonly kind: string;
  readonly line: string;
}

/**
 * Lines that keep a pattern that searches for `node` trying: a run of what may stand in front of a command or between
 * its words. The first five are far longer than the Policy reads, the others as long as it does, and the last runs
 * CommonJS at its end.
 */
const NODE_LINES: readonly LongLine[] = [
  {
    expected: isPassed,
    kind: 'eighty thousand line breaks',
    line: `x${pipe('\n', String.repeat(80_000))}x`,
  },
  {
    expected: isPassed,
    kind: 'sixteen thousand assignments',
    line: pipe('a=;a= ', String.repeat(16_000)),
  },
  {
    expected: isPassed,
    kind: 'fourteen thousand node calls',
    line: pipe('node a ', String.repeat(14_000)),
  },
  {
    expected: isPassed,
    kind: 'ten thousand heredoc openers',
    line: pipe('<<A ', String.repeat(10_000)),
  },
  {
    expected: isPassed,
    kind: 'sixteen thousand assignments of subshells',
    line: pipe('a=(a=(', String.repeat(16_000)),
  },
  {
    expected: isPassed,
    kind: 'line breaks up to the limit',
    line: `x${pipe('\n', String.repeat(9990))}x`,
  },
  {
    expected: isPassed,
    kind: 'assignments up to the limit',
    line: pipe('a=;a= ', String.repeat(1660)),
  },
  {
    expected: isPassed,
    kind: 'node calls up to the limit',
    line: pipe('node a ', String.repeat(1420)),
  },
  {
    expected: isPassed,
    kind: 'heredoc openers up to the limit',
    line: pipe('<<A ', String.repeat(2490)),
  },
  {
    expected: isPassed,
    kind: 'subshells of node up to the limit',
    line: `${pipe('(node -a', String.repeat(1100))} `,
  },
  {
    expected: isPassed,
    kind: 'assignments of subshells up to the limit',
    line: `${pipe('a=(a=(', String.repeat(1600))} `,
  },
  {
    expected: isPassed,
    kind: 'options of env up to the limit',
    line: `env${pipe(' -a', String.repeat(3300))} `,
  },
  {
    expected: isPassed,
    kind: 'options of node up to the limit',
    line: `node${pipe(' -r a', String.repeat(1990))} `,
  },
  {
    expected: RUNS_COMMONJS,
    kind: 'node calls up to the limit, the last of them in CommonJS',
    line: `${pipe('node a; ', String.repeat(1200))}node -p 1`,
  },
];

/**
 * Lines that keep a pattern that searches for `git stash` and the folders in front of it trying. The first is far
 * longer than the Policy reads, the others as long as it does.
 */
const STASH_LINES: readonly LongLine[] = [
  {
    expected: isPassed,
    kind: 'ninety thousand blanks after git',
    line: `git -a${pipe(' ', String.repeat(90_000))}status`,
  },
  {
    expected: isPassed,
    kind: 'git calls without a stash',
    line: pipe('git -a ', String.repeat(1420)),
  },
  {
    expected: isPassed,
    kind: 'folder changes without a stash',
    line: pipe('cd a;', String.repeat(1990)),
  },
  {
    expected: CHANGES_STASH,
    kind: 'folder changes and a stash',
    line: `${pipe('cd .;', String.repeat(1900))}git stash`,
  },
  {
    expected: CHANGES_STASH,
    kind: 'blanks in front of the stash',
    line: `git -a${pipe(' ', String.repeat(9980))}stash`,
  },
  {
    expected: CHANGES_STASH,
    kind: 'options of git in front of the stash',
    line: `git${pipe(' -a a', String.repeat(1990))} stash`,
  },
  {
    expected: CHANGES_STASH,
    kind: 'folders of git in front of the stash',
    line: `git${pipe(' -C .', String.repeat(1990))} stash`,
  },
];

/**
 * Lines that keep a pattern that searches for a merge trying: a run of what it searches for, and of what may stand
 * between two words of a merge.
 */
const MERGE_LINES: readonly LongLine[] = [
  {
    expected: UNREADABLE_MERGE,
    kind: 'ninety thousand line breaks after a merge',
    line: `gh pr merge 5${pipe('\n', String.repeat(90_000))}x`,
  },
  {
    expected: isPassed,
    kind: 'fourteen hundred gh api calls',
    line: pipe('gh api ', String.repeat(1400)),
  },
  {
    expected: isPassed,
    kind: 'fourteen thousand gh api calls',
    line: pipe('gh api ', String.repeat(14_000)),
  },
  {
    expected: isPassed,
    kind: 'twenty-eight thousand gh api calls',
    line: pipe('gh api ', String.repeat(28_000)),
  },
  {
    expected: isPassed,
    kind: 'ten thousand gh calls with a flag and no merge',
    line: pipe('gh -a pr ', String.repeat(10_000)),
  },
  {
    expected: isPassed,
    kind: 'ten thousand gh pr calls, each a flag of the one before',
    line: `gh pr ${pipe('-a=gh pr ', String.repeat(10_000))}`,
  },
  {
    expected: UNREADABLE_MERGE,
    kind: 'fourteen thousand gh api calls in front of a merge over several lines',
    line: `${pipe('gh api ', String.repeat(14_000))}\\\n -X PUT "repos/o/r/pulls/5/merge"`,
  },
];

/**
 * Asserts that the hook answers a caller's call of a long line as expected, within {@link ANSWER_TIME}.
 */
const assertAnswered = Effect.fnUntraced(function* (caller: Caller, { expected, line }: LongLine) {
  const { cpu, run } = yield* timedAnswer(caller, bashCall(line));

  assert.isTrue(expected(run), `the hook exited ${run.exitCode}: ${run.stdout}${run.stderr}`);
  assert.isTrue(Duration.isLessThan(cpu, ANSWER_TIME), `the hook used ${Duration.format(cpu)} of CPU time, more than ${Duration.format(ANSWER_TIME)}`);
});

// A live clock, since the hook runs in a process of its own.
layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's own Policies on long lines", (it) => {
  it.effect.each(NODE_LINES)(
    'answer in time whether a line runs CommonJS: $kind',
    (row) => {
      return assertAnswered(IN_MAIN, row);
    },
    {
      retry: RETRIES,
    },
  );

  it.effect.each(STASH_LINES)(
    'answer in time whether a line changes the stash: $kind',
    (row) => {
      return assertAnswered(IN_WORKTREE, row);
    },
    {
      retry: RETRIES,
    },
  );

  it.effect.each(MERGE_LINES)(
    'answer in time whether a line merges a pull request: $kind',
    (row) => {
      return assertAnswered(IN_MAIN, row);
    },
    {
      retry: RETRIES,
    },
  );
});
