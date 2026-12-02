import { DateTime, Effect, Schema } from 'effect';
import { HttpClient, HttpIncomingMessage } from 'effect/http';

import { answerTo, FLICKR_TIMEOUT, readerOf } from '#src/features/flickr/api/flickr-answers.ts';
import { detailWith } from '#src/features/flickr/api/flickr-detail.ts';
import { cachedLicences } from '#src/features/flickr/api/flickr-licences.ts';
import { flickrSearchRequest } from '#src/features/flickr/api/flickr-requests.ts';
import { type FlickrLicences, searchableLicenceIds } from '#src/features/flickr/model/flickr-licence.ts';
import { FlickrFailureSchema, FlickrSearchResponseSchema } from '#src/features/flickr/model/flickr-responses.ts';
import { flickrKey } from '#src/features/flickr/model/flickr-settings.ts';
import { flickrPage } from '#src/features/flickr/model/flickr-snapshots.ts';
import { FLICKR } from '#src/features/flickr/model/flickr-voice.ts';
import { flickrWordsOf } from '#src/features/flickr/model/flickr-words.ts';
import { providerTimedOut, type ScopedHttpClient } from '#src/shared/lib/provider-answers.ts';
import { captureWindowAt } from '#src/shared/model/capture-window.ts';
import type { SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { ProviderSearch, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';

/**
 * The body of a search's answer, decoded: the page or Flickr's failure.
 */
const searchBody = HttpIncomingMessage.schemaBodyJson(Schema.Union([FlickrSearchResponseSchema, FlickrFailureSchema]));

/**
 * Searches Flickr for one page of photographs taken within the capture window, in the area the words name, under the
 * licences the list holds, under a deadline that covers the key, the licence list, the request and decoding the answer.
 * A search without the key and the operator's confirmation fails before any request is made.
 */
const searchWith = (client: ScopedHttpClient, licences: Effect.Effect<FlickrLicences, SnapshotProviderError>) => {
  return Effect.fn('FlickrProvider.search')(
    function* (search: ProviderSearch) {
      const key = yield* flickrKey;
      const list = yield* licences;
      const now = yield* DateTime.now;

      const request = flickrSearchRequest(key, {
        continuation: search.continuation,
        licenceIds: searchableLicenceIds(list),
        window: captureWindowAt(now),
        words: flickrWordsOf(search.query),
      });

      return yield* answerTo(
        client,
        request,
        readerOf(searchBody, (answer) => {
          return Effect.succeed(flickrPage(answer, list));
        }),
      );
    },
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: FLICKR_TIMEOUT,
      orElse: () => {
        return providerTimedOut(FLICKR);
      },
    }),
  );
};

/**
 * Builds the Flickr provider: a photo search of Flickr's REST API within the capture window, by geography, under the
 * licences the finder can pass, and the lazy detail of one photograph (info, EXIF, sizes), on the HTTP client it is
 * given. It is on only when `FLICKR_API_KEY` is set and `FLICKR_KEY_USE_CONFIRMED` is `true`: otherwise every search
 * and detail fails with a `ProviderNotConfigured` reason that names the setting, and no request is made. The key goes
 * out only in a request's body, and is never logged.
 */
const make = HttpClient.HttpClient.use((httpClient) => {
  const client = HttpClient.withScope(httpClient);

  return cachedLicences(client).pipe(
    Effect.map((licences): SnapshotProviderPort => {
      return {
        detail: detailWith(client, licences),
        name: 'flickr',
        search: searchWith(client, licences),
      };
    }),
  );
});

/**
 * The Flickr provider ({@link make}), which still needs an `HttpClient`.
 */
export const FlickrProvider = {
  make,
};
