import { assert, layer } from '@effect/vitest';
import { Array, Config, Effect, Layer, Option, Schema } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { FlickrProvider } from '#src/features/flickr/api/flickr-provider.ts';
import { isFlickrImageUrl } from '#src/features/flickr/model/flickr-image-hosts.ts';
import { isFlickrOn } from '#src/features/flickr/model/flickr-settings.ts';

/**
 * The switch that lets a run reach the providers: `SNAPSHOTS_LIVE=1`, which the run fails without.
 */
const LIVE_SWITCH = Layer.effectDiscard(Config.schema(Schema.Literal('1'), 'SNAPSHOTS_LIVE'));

/**
 * The event logged with what Flickr answered.
 */
const LIVE_ANSWER = 'snapshots_live_answer';

/**
 * The reason a run without the Flickr settings skips the test.
 */
const SKIP_REASON = 'Flickr is off: set FLICKR_API_KEY and FLICKR_KEY_USE_CONFIRMED=true to run this test';

layer(Layer.merge(LIVE_SWITCH, FetchHttpClient.layer), {
  excludeTestServices: true,
})('Flickr provider, live', (it) => {
  it.effect('finds photographs of Germany with previews on Flickr’s image host, with the key and its confirmed use set in the environment (FLICKR_API_KEY, FLICKR_KEY_USE_CONFIRMED=true)', (ctx) => {
    return Effect.gen(function* () {
      if (!(yield* isFlickrOn)) {
        ctx.skip(SKIP_REASON);
      }

      const snapshotProvider = yield* FlickrProvider.make;

      const page = yield* snapshotProvider.search({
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
          return isFlickrImageUrl(snapshot.thumbnail.url);
        }),
      );
    });
  });
});
