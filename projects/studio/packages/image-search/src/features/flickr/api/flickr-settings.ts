import { Config, Effect, Function } from 'effect';

import { flickrFailure } from '#src/features/flickr/api/flickr-answers.ts';
import { ProviderNotConfigured } from '#src/shared/model/snapshot-failures.ts';

/**
 * The setting that holds the Flickr API key.
 */
const API_KEY_SETTING = 'FLICKR_API_KEY';

/**
 * The setting the operator sets to `true` to confirm that the key's terms permit this use: Flickr's API terms tie a key
 * to the use it was granted for, which only the operator knows.
 */
const USE_CONFIRMED_SETTING = 'FLICKR_KEY_USE_CONFIRMED';

/**
 * The key from the settings, as `Redacted`, so it never prints or logs.
 */
const API_KEY = Config.Redacted(API_KEY_SETTING);

/**
 * Whether the operator confirmed the key's permitted use; unset it is not.
 */
const USE_CONFIRMED = Config.Boolean(USE_CONFIRMED_SETTING).pipe(Config.withDefault(false));

/**
 * What the person is told while the adapter is off, in words about the effect, not the setting: the setting that is
 * missing stays in the failure's cause, on the server.
 */
const OFF_MESSAGE = 'Flickr is off in this Studio, so its photographs are not searched.';

/**
 * The Flickr API key, when the adapter is on: both the key and the operator's confirmation of its permitted use are
 * set. Otherwise it fails `not-configured` with {@link OFF_MESSAGE} and, as its cause, the missing setting, before any
 * request is made.
 */
export const flickrKey = Effect.gen(function* () {
  const key = yield* API_KEY.pipe(
    Effect.mapError((cause) => {
      return flickrFailure(ProviderNotConfigured.make(), OFF_MESSAGE, cause);
    }),
  );

  const confirmed = yield* USE_CONFIRMED.pipe(Effect.orElseSucceed(Function.constFalse));

  if (!confirmed) {
    return yield* flickrFailure(ProviderNotConfigured.make(), OFF_MESSAGE, `Set ${USE_CONFIRMED_SETTING}=true once the Flickr key's terms permit this use`);
  }

  return key;
});

/**
 * Whether the Flickr adapter is on, which the page policy reads to allow Flickr's image host: the key is set and its
 * permitted use confirmed. A setting that cannot be read counts as off.
 */
export const isFlickrOn = flickrKey.pipe(Effect.as(true), Effect.orElseSucceed(Function.constFalse));
