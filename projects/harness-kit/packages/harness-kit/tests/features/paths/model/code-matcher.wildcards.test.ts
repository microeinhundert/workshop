import { assert, describe, it } from '@effect/vitest';
import { Array, Console, Duration, Effect, Function, Option, pipe, String } from 'effect';

import { codeMatch, codeMentions } from '#src/features/paths/model/code-mentions.ts';
import { SCAN_STEP } from '#src/features/paths/model/code-scan.ts';
import { threadCpuTime } from '#tests/helpers/thread-cpu-time.ts';

/**
 * How much code each reading reads: eight steps of the scan (256 KiB), long enough that the reading of the code, not
 * the building of the pattern, makes up its time, and short enough that every round together is about a third of a
 * second of work. A scan that is not linear in the wildcards costs more at each character, so a longer code tells the
 * two apart no better; it only lets a loaded machine push the test past its timeout (#1356).
 */
const CODE_LENGTH = SCAN_STEP * 8;

/**
 * How much more CPU time than the reading for a glob of one wildcard the reading for twenty may take, as a factor. It
 * is measured against the same code read on the same thread, so a slower or loaded machine moves both: a scan that
 * costs the states alive at each character took 7.5 to 8 times as long (99 ms against 13 ms; 126 ms against 16 ms
 * under a one-minute load of 70 on 12 cores), one that costs a table read for each character 1.2 to 1.3 times, at
 * most 1.75 times under that load. The factor sits between the two, about twice away from each.
 */
const MOST_FACTOR = 3;

/**
 * The margin of that bound, which covers the one-time work of a reading (finding the sets of states the code shows and
 * the classes of its characters) and the noise of a reading of some 15 ms.
 */
const MARGIN = Duration.millis(5);

/**
 * How many times the three readings are repeated, one round after the other. Each reading is timed by the CPU time of
 * the thread that runs it, which, unlike the time it takes, does not grow while other processes wait for the machine;
 * what load still adds (a cache another process emptied, a preempted step) only adds time, so the fastest of the
 * rounds is the one it disturbed least, and a reading that is slower by its nature is slower in every round, the
 * fastest too.
 */
const ROUNDS = 7;

/**
 * The longest the test itself may run: the rounds are about a third of a second of CPU time, which leaves room for a
 * machine that gives the test a ninetieth of a core.
 */
const MOST_TEST = Duration.seconds(30);

/**
 * A glob of one wildcard that stays alive over a code of `a`s, ended by a `b`.
 */
const ONE_WILDCARD = 'a*b';

/**
 * A glob of twenty wildcards that stay alive over a code of `a`s, ended by a `b`.
 */
const TWENTY_WILDCARDS = `${pipe('*a', String.repeat(20))}b`;

/**
 * How a code is read for a glob, and how much CPU time that took.
 */
const timedMatch = Effect.fnUntraced(function* (glob: string, code: string) {
  const started = yield* threadCpuTime;
  const found = yield* codeMatch(codeMentions([glob]), code);
  const ended = yield* threadCpuTime;

  return {
    cpu: Duration.subtract(ended, started),
    found,
  };
});

/**
 * The least of a time over the rounds.
 */
const fastest = <Round>(rounds: readonly [Round, ...Round[]], cpu: (round: Round) => Duration.Duration) => {
  return Array.min(Array.map(rounds, cpu), Duration.Order);
};

/**
 * A duration as the test names it: in milliseconds, to one decimal.
 */
const inMillis = (duration: Duration.Duration) => {
  return `${Duration.toMillis(duration).toFixed(1)} ms`;
};

describe('the reading of a long code for a glob of many wildcards', () => {
  it.live(
    'takes a CPU time that does not grow with the wildcards, when the match is at the very end or there is none',
    () => {
      return Effect.gen(function* () {
        const matchingCode = `${pipe('a', String.repeat(CODE_LENGTH - 1))}b`;
        const lackingCode = `${pipe('a', String.repeat(CODE_LENGTH - 2))}bc`;

        const rounds = yield* Effect.forEach(
          Array.range(1, ROUNDS),
          () => {
            return Effect.all(
              {
                lacking: timedMatch(TWENTY_WILDCARDS, lackingCode),
                matching: timedMatch(TWENTY_WILDCARDS, matchingCode),
                one: timedMatch(ONE_WILDCARD, matchingCode),
              },
              {
                concurrency: 1,
              },
            );
          },
          {
            concurrency: 1,
          },
        );

        const { lacking, matching } = Array.headNonEmpty(rounds);

        const one = fastest(rounds, (round) => {
          return round.one.cpu;
        });

        const twentyMatching = fastest(rounds, (round) => {
          return round.matching.cpu;
        });

        const twentyLacking = fastest(rounds, (round) => {
          return round.lacking.cpu;
        });

        const bound = Duration.sum(Duration.times(one, MOST_FACTOR), MARGIN);
        const measured = `fastest of ${ROUNDS} rounds: one wildcard ${inMillis(one)}, twenty ${inMillis(twentyMatching)} (match at the end) and ${inMillis(twentyLacking)} (no match); bound ${inMillis(bound)}`;

        yield* Console.log(measured);
        assert.isTrue(Option.isSome(matching.found));
        assert.isTrue(Option.isNone(lacking.found));
        assert.isTrue(Duration.isLessThan(twentyMatching, bound), measured);
        assert.isTrue(Duration.isLessThan(twentyLacking, bound), measured);
      });
    },
    Duration.toMillis(MOST_TEST),
  );

  it.effect('names a text of the code that ends the match, the most recent part of it when the match is very long', () => {
    return Effect.gen(function* () {
      const code = `xx ${pipe('a', String.repeat(50_000))}b yy`;
      const { found } = yield* timedMatch(TWENTY_WILDCARDS, code);

      const text = Option.getOrElse(
        Option.map(found, ({ span }) => {
          return pipe(code, String.slice(span.start, span.end));
        }),
        Function.constant(''),
      );

      assert.isTrue(pipe(text, String.endsWith('ab')));
      assert.isAtMost(text.length, 1100);
    });
  });
});
