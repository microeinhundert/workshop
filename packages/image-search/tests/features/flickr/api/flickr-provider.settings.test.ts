import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { ConfigProvider, Effect, Inspectable, pipe, String } from 'effect';

import { isFlickrOn } from '#src/features/flickr/model/flickr-settings.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { FLICKR_ON, flickrAnswers, flickrFetch, flickrProviderOn, flickrSearchThrough, NO_KEY, REFUSED, UNCONFIRMED } from '#tests/helpers/flickr-search.ts';

/**
 * The settings of a deployment on which the Flickr adapter is off, by why.
 */
const OFF = [
  {
    mentions: 'FLICKR_API_KEY',
    name: 'no key',
    settings: NO_KEY,
  },
  {
    mentions: 'FLICKR_KEY_USE_CONFIRMED',
    name: 'a key whose permitted use the operator did not confirm',
    settings: UNCONFIRMED,
  },
  {
    mentions: 'FLICKR_KEY_USE_CONFIRMED',
    name: 'a key whose confirmation is not true',
    settings: REFUSED,
  },
];

layer(NodeServices.layer)('Flickr provider while it is off', (it) => {
  it.effect.each(OFF)('fails a search with a configuration failure that tells the person Flickr is off and keeps the setting in its cause, and makes no request: $name', ({ mentions, settings }) => {
    return Effect.gen(function* () {
      const answers = yield* flickrAnswers();
      const fetch = flickrFetch(answers);

      const failure = yield* flickrSearchThrough(fetch, settings).pipe(Effect.flip);

      assert.deepStrictEqual(
        [failure.provider, failure.reason._tag, failure.message, pipe(Inspectable.toStringUnknown(failure.cause), String.includes(mentions)), recordedCalls(fetch).length],
        ['flickr', 'ProviderNotConfigured', 'Flickr is off in this Studio, so its photographs are not searched.', true, 0],
      );
    });
  });

  it.effect.each(OFF)('fails a detail the same way, and makes no request: $name', ({ settings }) => {
    return Effect.gen(function* () {
      const answers = yield* flickrAnswers();
      const fetch = flickrFetch(answers);
      const provider = yield* flickrProviderOn(fetch);

      const failure = yield* provider.detail(SnapshotIdSchema.make('flickr:53000000001')).pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings), Effect.flip);

      assert.deepStrictEqual([failure._tag, recordedCalls(fetch).length], ['SnapshotProviderError', 0]);
    });
  });

  it.effect.each(OFF)('is off for the page policy: $name', ({ settings }) => {
    return Effect.gen(function* () {
      const isOn = yield* isFlickrOn.pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings));

      assert.isFalse(isOn);
    });
  });

  it.effect('is on for the page policy once the key is set and its permitted use confirmed', () => {
    return Effect.gen(function* () {
      const isOn = yield* isFlickrOn.pipe(Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

      assert.isTrue(isOn);
    });
  });
});
