import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, pipe, String } from 'effect';

import { bashCall, IN_MAIN, isPassed, timedAnswer } from '#tests/helpers/repository-policies.ts';

/**
 * The most CPU time the hook may use to answer a long line, as
 * `cli.repository-config.timing.test.ts` says for the other Policies.
 */
const ANSWER_TIME = Duration.seconds(1);

/**
 * How often a slow answer is measured again, for the reason given there.
 */
const RETRIES = 2;

/**
 * The longest line the Policy reads (`READ_LIMIT` of the configuration).
 */
const READ_LIMIT = 10_000;

/**
 * A line as long as the Policy reads, at most: a unit as often as it fits between a start and an end.
 */
const filledLine = (start: string, unit: string, end = '') => {
  const count = Math.floor((READ_LIMIT - start.length - end.length) / unit.length);

  return pipe(start, String.concat(String.repeat(unit, count)), String.concat(end));
};

/**
 * Lines that keep a search for a silent run, and a reading of commands, words and folders, trying: the first ones as
 * long as the Policy reads, and the last far longer, which it leaves unread.
 */
const LONG_LINES = [
  {
    kind: 'npm words and no silent option',
    line: filledLine('', 'npm '),
  },
  {
    kind: 'a run and npm words',
    line: filledLine('npm run -s ', 'npm '),
  },
  {
    kind: 'a run and folder options',
    line: filledLine('npm run -s nope', ' -C a'),
  },
  {
    kind: 'folder changes in front of a run',
    line: filledLine('', 'cd .;', 'npm run -s nope'),
  },
  {
    kind: 'a run and a word whose end the line does not tell',
    line: filledLine('npm run -s ', 'a', '$(pwd)'),
  },
  {
    kind: 'a run and quotes, the last of them open',
    line: filledLine('npm run -s ', '"a"', '"'),
  },
  {
    kind: 'runs of a script',
    line: filledLine('', 'npm run -s nope; '),
  },
  {
    kind: 'a run behind subshells in each other',
    line: filledLine('', '( ', 'npm run -s nope'),
  },
  {
    kind: 'a run and a hundred thousand characters of folder options',
    line: `npm run -s nope${pipe(' -C a', String.repeat(20_000))}`,
  },
];

// A live clock, since the hook runs in a process of its own.
layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's missing-script Policy on long lines", (it) => {
  it.effect.each(LONG_LINES)(
    'answers in time: $kind',
    ({ line }) => {
      return Effect.gen(function* () {
        const { cpu, run } = yield* timedAnswer(IN_MAIN, bashCall(line));

        assert.isTrue(isPassed(run), `the hook exited ${run.exitCode}: ${run.stdout}${run.stderr}`);
        assert.isTrue(Duration.isLessThan(cpu, ANSWER_TIME), `the hook used ${Duration.format(cpu)} of CPU time, more than ${Duration.format(ANSWER_TIME)}`);
      });
    },
    {
      retry: RETRIES,
    },
  );
});
