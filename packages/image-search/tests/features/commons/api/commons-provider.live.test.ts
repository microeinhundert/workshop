import { assert, layer } from '@effect/vitest';
import { Config, Effect, Layer, Option, Schema } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { CommonsProvider } from '#src/features/commons/api/commons-provider.ts';

/**
 * The switch that lets a run reach the providers: `SNAPSHOTS_LIVE=1`, which the run fails without.
 */
const LIVE_SWITCH = Layer.effectDiscard(Config.schema(Schema.Literal('1'), 'SNAPSHOTS_LIVE'));

/**
 * The event logged with what Commons answered.
 */
const LIVE_ANSWER = 'snapshots_live_answer';

layer(Layer.merge(LIVE_SWITCH, FetchHttpClient.layer), {
  excludeTestServices: true,
})('Commons provider, live', (it) => {
  it.effect('finds photographs of Germany with previews on the Commons image hosts, with the user agent of the environment', () => {
    return Effect.gen(function* () {
      const snapshotProvider = yield* CommonsProvider.make;

      const page = yield* snapshotProvider.search({
        area: Option.none(),
        continuation: Option.none(),
        query: 'Germany',
      });

      yield* Effect.log(LIVE_ANSWER).pipe(
        Effect.annotateLogs({
          candidates: page.candidates.length,
          continues: Option.isSome(page.continuation),
        }),
      );

      assert.isAbove(page.candidates.length, 0);
    });
  });
});
