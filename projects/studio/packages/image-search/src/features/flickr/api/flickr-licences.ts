import { Duration, Effect, Exit, Function, Option, pipe, Schema, String } from 'effect';
import { HttpIncomingMessage } from 'effect/http';

import { flickrFailure, readerOf } from '#src/features/flickr/api/flickr-answers.ts';
import { flickrLicencesRequest } from '#src/features/flickr/api/flickr-requests.ts';
import { flickrKey } from '#src/features/flickr/api/flickr-settings.ts';
import { type FlickrLicences, flickrLicencesOf, searchableLicenceIds } from '#src/features/flickr/model/flickr-licence.ts';
import { FlickrFailureSchema, FlickrLicencesResponseSchema } from '#src/features/flickr/model/flickr-responses.ts';
import { answerTo, type ScopedHttpClient, withinProviderDeadline } from '#src/shared/lib/provider-answers.ts';
import { FLICKR } from '#src/shared/model/provider-voice.ts';
import { ProviderResponseInvalid } from '#src/shared/model/snapshot-failures.ts';

/**
 * How long Flickr's list of licences is kept: a day, since the list is fixed by Flickr.
 */
const LICENCES_LIFETIME = Duration.hours(24);

/**
 * The body of the licence list's answer, decoded: the list or Flickr's failure.
 */
const licencesBody = HttpIncomingMessage.schemaBodyJson(Schema.Union([FlickrLicencesResponseSchema, FlickrFailureSchema]));

/**
 * The licences of a successful answer that the finder can classify. A list with none would let a search ask for every
 * licence, so it is an unreadable answer.
 */
const readLicences = readerOf(licencesBody, (answer) => {
  return pipe(
    flickrLicencesOf(answer),
    Option.liftPredicate((licences) => {
      return String.isNonEmpty(searchableLicenceIds(licences));
    }),
    Effect.fromOption(() => {
      return flickrFailure(ProviderResponseInvalid.make(), 'Flickr listed no licence the finder can classify');
    }),
  );
});

/**
 * Flickr's licences from `flickr.photos.licenses.getInfo`, resolved at run time by the address of their terms, never by
 * ids written into the finder.
 */
const requestLicences = Effect.fnUntraced(function* (client: ScopedHttpClient) {
  const key = yield* flickrKey;

  return yield* answerTo(FLICKR, client, {
    read: readLicences,
    request: flickrLicencesRequest(key),
  });
});

/**
 * How long a licence list is kept: a day, and not at all when asking for it failed.
 */
const licencesLifetime = (exit: Exit.Exit<FlickrLicences, unknown>) => {
  return Exit.match(exit, {
    onFailure: Function.constant(Duration.zero),
    onSuccess: Function.constant(LICENCES_LIFETIME),
  });
};

/**
 * The licences of Flickr, asked for once and kept for a day. The request runs for every search waiting for it and not
 * under the deadline of any one, so it has the deadline of a search of its own: a request that hangs fails, is not
 * kept, and the next search asks again.
 */
export const cachedLicences = (client: ScopedHttpClient) => {
  const request = requestLicences(client).pipe(withinProviderDeadline(FLICKR));

  return Effect.cachedWithTTL(request, licencesLifetime);
};
