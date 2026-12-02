import { Array, Function, Option, pipe, Schema, String } from 'effect';

import { flickrCaptureDate } from '#src/features/flickr/model/flickr-capture-date.ts';
import { evidenceOf, tagsOf } from '#src/features/flickr/model/flickr-evidence.ts';
import { isFlickrImageUrl } from '#src/features/flickr/model/flickr-image-hosts.ts';
import { type FlickrLicences, licenceOf } from '#src/features/flickr/model/flickr-licence.ts';
import { mediaTypeOfFormat } from '#src/features/flickr/model/flickr-media-types.ts';
import { type FlickrPhoto, FlickrPhotoSchema, type FlickrSearchResponse } from '#src/features/flickr/model/flickr-responses.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import type { ProviderPage } from '#src/shared/model/snapshot-provider.ts';
import { type PixelSize, type Snapshot, SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * Decodes the id of a snapshot.
 */
const decodeSnapshotId = Schema.decodeUnknownOption(SnapshotIdSchema);

/**
 * Decodes one photograph of a Flickr search.
 */
const decodePhoto = Schema.decodeUnknownOption(FlickrPhotoSchema);

/**
 * The original's size in pixels, when Flickr states both sides.
 */
const sizeOf = (photo: FlickrPhoto): Option.Option<PixelSize> => {
  return pipe(
    Option.all({
      height: Option.fromNullishOr(photo.o_height),
      width: Option.fromNullishOr(photo.o_width),
    }),
    Option.filter((size) => {
      return size.height > 0 && size.width > 0;
    }),
  );
};

/**
 * The preview of a photograph: the medium size Flickr names, when it is on an allowed image host.
 */
const thumbnailOf = (photo: FlickrPhoto) => {
  return pipe(
    Option.all({
      height: Option.fromNullishOr(photo.height_m),
      url: Option.filter(Option.fromNullishOr(photo.url_m), isFlickrImageUrl),
      width: Option.fromNullishOr(photo.width_m),
    }),
    Option.filter((thumbnail) => {
      return thumbnail.height > 0 && thumbnail.width > 0;
    }),
  );
};

/**
 * What a Flickr search states of the device and of how the photograph was made: nothing. The EXIF is read for the detail
 * only, and a tag such as `sooc` or `unedited` is the owner's word, a search hint and never proof.
 */
const UNSTATED: Pick<Snapshot, 'authenticity' | 'camera'> = {
  authenticity: {
    reasons: [],
    status: 'unknown',
  },
  camera: {
    kind: 'unknown',
  },
};

/**
 * The capture date a photograph states: its taken date at its granularity, unknown without one.
 */
const captureDateOf = (photo: FlickrPhoto) => {
  return Option.match(Option.fromNullishOr(photo.datetaken), {
    onNone: () => {
      return CaptureDateEvidence.cases.Unknown.make({});
    },
    onSome: (taken) => {
      return flickrCaptureDate({
        granularity: photo.datetakengranularity ?? 0,
        taken,
        unknown: photo.datetakenunknown ?? 0,
      });
    },
  });
};

/**
 * The address of the page that describes a photograph on Flickr.
 */
export const photoPageOf = (photo: Pick<FlickrPhoto, 'id' | 'owner'>) => {
  return `https://www.flickr.com/photos/${photo.owner}/${photo.id}/`;
};

/**
 * A photograph as a snapshot: none for one whose original is no raster format, that has no size or no preview on an
 * allowed host, or whose data is no snapshot.
 */
export const snapshotOf = (photo: FlickrPhoto, licences: FlickrLicences): Option.Option<Snapshot> => {
  return Option.gen(function* () {
    const id = yield* decodeSnapshotId(`flickr:${photo.id}`);
    const mediaType = yield* mediaTypeOfFormat(Option.fromNullishOr(photo.originalformat));
    const size = yield* sizeOf(photo);
    const thumbnail = yield* thumbnailOf(photo);

    return yield* SnapshotSchema.makeOption({
      ...optionalField('creator', Option.filter(Option.fromNullishOr(photo.ownername), String.isNonEmpty)),
      ...UNSTATED,
      ...evidenceOf({
        point: photo,
        tags: tagsOf(photo.tags),
      }),
      captureDate: captureDateOf(photo),
      id,
      licence: licenceOf(licences, photo.license),
      original: {
        ...size,
        mediaType,
      },
      provider: 'flickr',
      sourceUrl: photoPageOf(photo),
      thumbnail,
      title: pipe(photo.title, Option.liftPredicate(String.isNonEmpty), Option.getOrElse(Function.constant('Untitled'))),
    });
  });
};

/**
 * Where a Flickr search continues after its page: the next page number, until the last page of the search.
 */
const continuationOf = (response: FlickrSearchResponse) => {
  return Option.liftPredicate(
    {
      page: `${response.photos.page + 1}`,
    },
    () => {
      return response.photos.page < response.photos.pages;
    },
  );
};

/**
 * A Flickr search's answer as one page of candidates, in the search's order, where its results continue and how many of
 * its photographs were unreadable.
 */
export const flickrPage = (response: FlickrSearchResponse, licences: FlickrLicences): ProviderPage => {
  const candidates = Array.getSomes(
    Array.map(response.photos.photo, (result) => {
      return Option.flatMap(decodePhoto(result), (photo) => {
        return snapshotOf(photo, licences);
      });
    }),
  );

  return {
    candidates,
    continuation: continuationOf(response),
    unreadable: response.photos.photo.length - candidates.length,
  };
};
