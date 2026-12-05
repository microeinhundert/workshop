import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Duration, Effect, Function, Number as NumberModule, Option, pipe, String } from 'effect';

import { codeMatch, codeMentions } from '#src/features/paths/model/code-mentions.ts';

/**
 * The most the guard reads as code.
 */
const MOST_CODE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(4));

/**
 * How much longer than the reading for a glob of one wildcard the reading for twenty may take, as a factor. It is
 * measured against the machine's own pace for the same code, so that a loaded machine does not fail it: a reading that
 * costs the states alive at each character took several times as long.
 */
const MOST_FACTOR = 2;

/**
 * The margin of that bound in milliseconds, which covers the one-time work of a first reading.
 */
const MARGIN = Duration.millis(300);

/**
 * How many times the three readings are repeated, one round after the other. Load from outside the test slows single
 * readings by unrelated amounts; the fastest of the rounds is the one the load disturbed least, and a reading that is
 * slower by its nature is slower in every round, the fastest too.
 */
const ROUNDS = 5;

/**
 * The longest the test itself may run.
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
 * How a code is read for a glob, and how long that took, in milliseconds.
 */
const timedMatch = Effect.fnUntraced(function* (glob: string, code: string) {
  const started = performance.now();
  const found = yield* codeMatch(codeMentions([glob]), code);

  return {
    elapsed: performance.now() - started,
    found,
  };
});

/**
 * The least of a time over the rounds.
 */
const fastest = <Round>(rounds: readonly Round[], elapsed: (round: Round) => number) => {
  return NumberModule.ReducerMin.combineAll(Array.map(rounds, elapsed));
};

describe('the reading of the largest code for a glob of many wildcards', () => {
  it.effect(
    'takes a time that does not grow with the wildcards, when the match is at the very end or there is none',
    () => {
      return Effect.gen(function* () {
        const matchingCode = `${pipe('a', String.repeat(MOST_CODE - 1))}b`;
        const lackingCode = `${pipe('a', String.repeat(MOST_CODE - 2))}bc`;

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
          return round.one.elapsed;
        });

        assert.isTrue(Option.isSome(matching.found));
        assert.isTrue(Option.isNone(lacking.found));
        assert.isBelow(
          fastest(rounds, (round) => {
            return round.matching.elapsed;
          }),
          one * MOST_FACTOR + Duration.toMillis(MARGIN),
        );
        assert.isBelow(
          fastest(rounds, (round) => {
            return round.lacking.elapsed;
          }),
          one * MOST_FACTOR + Duration.toMillis(MARGIN),
        );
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
