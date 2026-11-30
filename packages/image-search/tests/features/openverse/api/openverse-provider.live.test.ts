import { assert, layer } from '@effect/vitest';
import { Array, Config, Effect, Layer, Option, Schema } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { OpenverseProvider } from '#src/features/openverse/api/openverse-provider.ts';
import { isOpenverseImageUrl } from '#src/features/openverse/model/openverse-image-hosts.ts';

/**
 * The switch that lets a run reach the providers: `SNAPSHOTS_LIVE=1`, which the run fails without.
 */
const LIVE_SWITCH = Layer.effectDiscard(Config.schema(Schema.Literal('1'), 'SNAPSHOTS_LIVE'));

/**
 * The event logged with what Openverse answered.
 */
const LIVE_ANSWER = 'snapshots_live_answer';

layer(Layer.merge(LIVE_SWITCH, FetchHttpClient.layer), {
  excludeTestServices: true,
})('Openverse provider, live', (it) => {
  it.effect('finds photographs of Germany with previews on the Openverse image host, anonymously or with the client credentials of the environment', () => {
    return Effect.gen(function* () {
      const snapshotProvider = yield* OpenverseProvider.make;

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

      assert.isTrue(
        Array.every(page.candidates, (snapshot) => {
          return isOpenverseImageUrl(snapshot.thumbnail.url);
        }),
      );
    });
  });
});
