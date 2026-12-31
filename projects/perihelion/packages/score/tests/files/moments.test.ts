import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { FIXTURE_GROUP_SIZES } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Record, Schema } from 'effect';

import { trackSecondsAt } from '#src/shared/model/grid.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { readPlayed } from '#tests/helpers/moments.ts';
import { crowdAt } from '#tests/helpers/player/played-acts.ts';
import { headAt } from '#tests/helpers/player/played-score.ts';

/**
 * How far a value may be from the one of the table.
 */
const TOLERANCE = 0.000001;

layer(NodeServices.layer)('The worked moments', (it) => {
  it.effect('place the beats as the Grid does', () => {
    return Effect.gen(function* () {
      const { moments, music } = yield* readPlayed;
      const start = trackSecondsAt(music.grid, 0);

      yield* Effect.forEach(
        moments.Grid,
        ({ Beat, ShowSeconds, TrackSeconds }) => {
          return Effect.sync(() => {
            const seconds = trackSecondsAt(music.grid, Beat);

            assert.approximately(seconds, TrackSeconds, TOLERANCE, `the sound at beat ${Beat}`);
            assert.approximately(seconds - start, ShowSeconds, TOLERANCE, `the Show at beat ${Beat}`);
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.approximately(music.lengthSeconds - start, moments.ShowSeconds, TOLERANCE);
    });
  });

  it.effect('give the crowd its energy as the Acts do', () => {
    return Effect.gen(function* () {
      const { moments, score } = yield* readPlayed;

      const played = Array.map(moments.Acts, ({ Beat }) => {
        return crowdAt(score, Beat);
      });

      assert.deepStrictEqual(
        played,
        Array.map(moments.Acts, ({ Act, CrowdEnergy }) => {
          return {
            act: Act,
            energy: CrowdEnergy,
          };
        }),
      );
    });
  });

  it.effect('light the heads as the rules of the specification do', () => {
    return Effect.gen(function* () {
      const { moments, music, score } = yield* readPlayed;

      yield* Effect.forEach(
        moments.Heads,
        Effect.fnUntraced(function* ({ Beat, Group, Index, Rules, Values }) {
          const group = yield* Schema.decodeEffect(STAGE_PARTS.fixtureGroup)(Group);

          const shown = headAt(
            {
              music,
              score,
            },
            {
              count: FIXTURE_GROUP_SIZES.get(group),
              group: Group,
              index: Index,
            },
          )(Beat);

          Array.forEach(Record.toEntries(Values), ([channel, value]) => {
            assert.approximately(shown[channel] ?? Number.NaN, value, TOLERANCE, `${channel} of ${Group} ${Index} at beat ${Beat} (${Array.join(Rules, ', ')})`);
          });
        }),
        {
          concurrency: 1,
        },
      );
    });
  });
});
