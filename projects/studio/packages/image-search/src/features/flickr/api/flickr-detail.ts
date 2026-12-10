import { Effect, pipe, type Redacted, Schema, String } from 'effect';
import { HttpIncomingMessage } from 'effect/http';

import { answerTo, failedAnswer, FLICKR_TIMEOUT, readerHandling } from '#src/features/flickr/api/flickr-answers.ts';
import { flickrPhotoRequest } from '#src/features/flickr/api/flickr-requests.ts';
import { flickrDetail } from '#src/features/flickr/model/flickr-details.ts';
import { type FlickrExif, flickrExifOf, NO_EXIF } from '#src/features/flickr/model/flickr-exif.ts';
import type { FlickrLicences } from '#src/features/flickr/model/flickr-licence.ts';
import {
  type FlickrExifResponse,
  FlickrExifResponseSchema,
  type FlickrFailure,
  FlickrFailureSchema,
  type FlickrInfoResponse,
  FlickrInfoResponseSchema,
  FlickrPhotoIdSchema,
  type FlickrSizesResponse,
  FlickrSizesResponseSchema,
} from '#src/features/flickr/model/flickr-responses.ts';
import { flickrKey } from '#src/features/flickr/model/flickr-settings.ts';
import { FLICKR } from '#src/features/flickr/model/flickr-voice.ts';
import { providerTimedOut, type ScopedHttpClient } from '#src/shared/lib/provider-answers.ts';
import { SnapshotNotFoundError, type SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';

/**
 * The prefix of the snapshot id of a Flickr photograph: the provider's name and a colon.
 */
const ID_PREFIX = 'flickr:';

/**
 * Flickr's error code for a photograph it does not hold, or that is not public.
 */
const PHOTO_NOT_FOUND = 1;

/**
 * Flickr's error code for a method the owner's privacy settings refuse, such as the EXIF of a photograph whose owner
 * hides it.
 */
const PERMISSION_DENIED = 2;

/**
 * Decodes the id Flickr holds a photograph under.
 */
const decodePhotoId = Schema.decodeUnknownOption(FlickrPhotoIdSchema);

/**
 * The body of `getInfo`'s answer, decoded: the info or Flickr's failure.
 */
const infoBody = HttpIncomingMessage.schemaBodyJson(Schema.Union([FlickrInfoResponseSchema, FlickrFailureSchema]));

/**
 * The body of `getSizes`'s answer, decoded: the sizes or Flickr's failure.
 */
const sizesBody = HttpIncomingMessage.schemaBodyJson(Schema.Union([FlickrSizesResponseSchema, FlickrFailureSchema]));

/**
 * The body of `getExif`'s answer, decoded: the EXIF or Flickr's failure.
 */
const exifBody = HttpIncomingMessage.schemaBodyJson(Schema.Union([FlickrExifResponseSchema, FlickrFailureSchema]));

/**
 * The failure of a photograph Flickr does not hold, or that the finder may not show.
 */
const notFound = (id: SnapshotId, cause?: unknown) => {
  return SnapshotNotFoundError.make({
    cause,
    id,
    message: `Flickr holds no photograph ${id}`,
  });
};

/**
 * What a failure of `getInfo` or `getSizes` says: the photograph is not held (not found), or the provider failed.
 */
const photoFailure = (id: SnapshotId) => {
  return (failure: FlickrFailure): Effect.Effect<never, SnapshotNotFoundError | SnapshotProviderError> => {
    if (failure.code === PHOTO_NOT_FOUND) {
      return Effect.fail(notFound(id));
    }

    return failedAnswer(failure);
  };
};

/**
 * What a failure of `getExif` says: a photograph whose owner hides its EXIF, or holds none, has none; any other
 * failure is the provider's.
 */
const exifFailure = (failure: FlickrFailure): Effect.Effect<FlickrExif, SnapshotProviderError> => {
  if (failure.code === PHOTO_NOT_FOUND || failure.code === PERMISSION_DENIED) {
    return Effect.succeed(NO_EXIF);
  }

  return failedAnswer(failure);
};

/**
 * How `getInfo`'s answer is read: the info itself, or the failure of the photograph.
 */
const readInfo = (id: SnapshotId) => {
  return readerHandling(infoBody, Effect.succeed<FlickrInfoResponse>, photoFailure(id));
};

/**
 * How `getSizes`'s answer is read: the sizes themselves, or the failure of the photograph.
 */
const readSizes = (id: SnapshotId) => {
  return readerHandling(sizesBody, Effect.succeed<FlickrSizesResponse>, photoFailure(id));
};

/**
 * How `getExif`'s answer is read: what the finder reads of it, or no EXIF.
 */
const readExif = readerHandling(
  exifBody,
  (answer: FlickrExifResponse) => {
    return Effect.succeed(flickrExifOf(answer));
  },
  exifFailure,
);

/**
 * The id Flickr holds a photograph under, from its snapshot id.
 */
const photoIdOf = (id: SnapshotId) => {
  return pipe(
    decodePhotoId(pipe(id, String.slice(ID_PREFIX.length))),
    Effect.fromOption,
    Effect.mapError((cause) => {
      return notFound(id, cause);
    }),
  );
};

/**
 * The three answers a detail is made of, asked at once.
 */
const answersOf = Effect.fnUntraced(function* (client: ScopedHttpClient, key: Redacted.Redacted, id: SnapshotId) {
  const photoId = yield* photoIdOf(id);

  return yield* Effect.all(
    {
      exif: answerTo(client, flickrPhotoRequest('flickr.photos.getExif', key, photoId), readExif),
      info: answerTo(client, flickrPhotoRequest('flickr.photos.getInfo', key, photoId), readInfo(id)),
      sizes: answerTo(client, flickrPhotoRequest('flickr.photos.getSizes', key, photoId), readSizes(id)),
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * The detail of a photograph, asked for lazily by its snapshot id (`flickr:<photoId>`): its info, EXIF and sizes at
 * once, the licences of the list, under one deadline. The download variant exists only when the owner allows downloads
 * in both the info and the sizes.
 */
export const detailWith = (client: ScopedHttpClient, licences: Effect.Effect<FlickrLicences, SnapshotProviderError>) => {
  return Effect.fn('FlickrProvider.detail')(
    function* (id: SnapshotId) {
      const key = yield* flickrKey;
      const list = yield* licences;
      const answers = yield* answersOf(client, key, id);

      return yield* Effect.fromOption(
        flickrDetail({
          ...answers,
          licences: list,
        }),
      ).pipe(
        Effect.mapError((cause) => {
          return notFound(id, cause);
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
