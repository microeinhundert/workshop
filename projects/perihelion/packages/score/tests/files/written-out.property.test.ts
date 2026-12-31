import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record, Schema, Struct } from 'effect';

import { readPlayed } from '#tests/helpers/moments.ts';
import { anyPlayed, GROUPS, PLAYED_BEATS } from '#tests/helpers/player/any-played.ts';
import { headAt } from '#tests/helpers/player/played-score.ts';
import { writtenOut } from '#tests/helpers/player/written-out.ts';

/**
 * How far a value may be from the one of the values written out.
 */
const TOLERANCE = 0.000001;

/**
 * Every half beat of the Score.
 */
const BEATS = Array.makeBy(PLAYED_BEATS * 2, (index) => {
  return index / 2;
});

/**
 * Every head that is played.
 */
const HEADS = Array.flatMap(GROUPS, (group) => {
  return Array.makeBy(group.count, (index) => {
    return {
      ...group,
      index,
    };
  });
});

layer(NodeServices.layer)('A stored position and a Look', (it) => {
  // The number of the head goes round among those there are.
  it.effect.prop('show what the same values written into the Clips show', [anyPlayed, Schema.Natural], ([drawn, number]) => {
    return Effect.gen(function* () {
      const { music, score: played } = yield* readPlayed;
      const lanes = yield* drawn;
      const score = Struct.assign(played, lanes);
      const head = yield* Effect.fromOption(Array.get(HEADS, number % HEADS.length));

      const shown = headAt(
        {
          music,
          score,
        },
        head,
      );

      const expected = headAt(
        {
          music,
          score: writtenOut(score, GROUPS),
        },
        head,
      );

      Array.forEach(BEATS, (beat) => {
        const values = shown(beat);

        Array.forEach(Record.toEntries(expected(beat)), ([channel, value]) => {
          assert.approximately(values[channel] ?? Number.NaN, value, TOLERANCE, `${channel} of ${head.group} ${head.index} at beat ${beat}`);
        });
      });
    });
  });
});
