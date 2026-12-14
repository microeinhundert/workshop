import { Array, Option, pipe, Schema, String } from 'effect';

import { confirmedByCamera, flickrCaptureDate } from '#src/features/flickr/model/flickr-capture-date.ts';
import { evidenceOf } from '#src/features/flickr/model/flickr-evidence.ts';
import type { FlickrExif } from '#src/features/flickr/model/flickr-exif.ts';
import { type FlickrLicences, licenceOf } from '#src/features/flickr/model/flickr-licence.ts';
import type { FlickrInfoResponse, FlickrSizesResponse } from '#src/features/flickr/model/flickr-responses.ts';
import { describedSizeOf, downloadOf, mediaTypeOfSize, previewOf } from '#src/features/flickr/model/flickr-sizes.ts';
import { photoPageOf } from '#src/features/flickr/model/flickr-snapshots.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { plainText } from '#src/shared/lib/plain-text.ts';
import { type SnapshotDetail, SnapshotDetailSchema } from '#src/shared/model/snapshot-detail.ts';
import { SnapshotIdSchema, snapshotIdText } from '#src/shared/model/snapshot-id.ts';
import type { SnapshotLicence } from '#src/shared/model/snapshot.ts';

/**
 * What a photograph's detail is made of: the answers of `getInfo`, `getSizes` and `getExif`, and the licences Flickr
 * lists.
 */
export interface FlickrDetailAnswers {
  readonly exif: FlickrExif;
  readonly info: FlickrInfoResponse;
  readonly licences: FlickrLicences;
  readonly sizes: FlickrSizesResponse;
}

/**
 * Decodes the id of a snapshot.
 */
const decodeSnapshotId = Schema.decodeUnknownOption(SnapshotIdSchema);

/**
 * The creator's name: the owner's real name, else the user name.
 */
const creatorOf = (info: FlickrInfoResponse) => {
  return pipe(
    Option.fromNullishOr(info.photo.owner.realname),
    Option.filter(String.isNonEmpty),
    Option.getOrElse(() => {
      return info.photo.owner.username;
    }),
  );
};

/**
 * The attribution line of a photograph whose licence the finder knows.
 */
const attributionOf = (title: string, creator: string, licence: SnapshotLicence) => {
  return Option.all({
    name: Option.fromNullishOr(licence.name),
    url: Option.fromNullishOr(licence.url),
  }).pipe(
    Option.map(({ name, url }) => {
      return `"${title}" by ${creator} is licensed under ${name}. To view a copy of this license, visit ${url}.`;
    }),
  );
};

/**
 * The description of a photograph as plain text, when it has one.
 */
const descriptionOf = (info: FlickrInfoResponse) => {
  return pipe(
    Option.fromNullishOr(info.photo.description),
    Option.map((description) => {
      return plainText(description._content);
    }),
    Option.filter(String.isNonEmpty),
  );
};

/**
 * The tags a photograph's owner gave it.
 */
const tagsOf = (info: FlickrInfoResponse) => {
  return Array.map(info.photo.tags?.tag ?? [], (tag) => {
    return tag.raw;
  });
};

/**
 * The capture date of a detail: the taken date at its granularity, confirmed or contradicted by the day the camera
 * wrote.
 */
const captureDateOf = (answers: FlickrDetailAnswers) => {
  const { dates } = answers.info.photo;

  return confirmedByCamera(
    flickrCaptureDate({
      granularity: dates.takengranularity,
      taken: dates.taken,
      unknown: dates.takenunknown,
    }),
    answers.exif.takenOn,
  );
};

/**
 * The facts of a detail that may be missing: the attribution, the description and the download variant.
 */
const optionalFactsOf = (answers: FlickrDetailAnswers, creator: string, licence: SnapshotLicence) => {
  return {
    ...optionalField('attribution', attributionOf(answers.info.photo.title._content, creator, licence)),
    ...optionalField('description', descriptionOf(answers.info)),
    ...optionalField('download', downloadOf(answers.info, answers.sizes)),
  };
};

/**
 * The facts of a detail that no size is needed for: the evidence of where and how it was taken, with its camera, EXIF,
 * licence, and what it has no evidence of.
 */
const evidenceFactsOf = (answers: FlickrDetailAnswers): Pick<SnapshotDetail, 'authenticity' | 'camera' | 'captureDate' | 'exif' | 'location' | 'restrictions' | 'setting'> => {
  const { photo } = answers.info;

  return {
    ...evidenceOf({
      point: photo.location ?? {},
      tags: tagsOf(answers.info),
    }),
    authenticity: {
      reasons: [],
      status: 'unknown',
    },
    camera: answers.exif.camera,
    captureDate: captureDateOf(answers),
    exif: answers.exif.exif,
    restrictions: [],
  };
};

/**
 * A photograph's detail, from its info, sizes and EXIF: the snapshot facts with the download variant (only when the
 * owner allows it), the attribution, the description as plain text, the EXIF without serial numbers and the large
 * preview; none when its data is no snapshot, no size is listed on an allowed host or its original is no raster
 * format.
 */
export const flickrDetail = (answers: FlickrDetailAnswers): Option.Option<SnapshotDetail> => {
  return Option.gen(function* () {
    const { photo } = answers.info;
    const id = yield* decodeSnapshotId(snapshotIdText('flickr', photo.id));
    const size = yield* describedSizeOf(answers.sizes);
    const mediaType = yield* mediaTypeOfSize(size);
    const licence = licenceOf(answers.licences, photo.license);
    const creator = creatorOf(answers.info);

    return yield* SnapshotDetailSchema.makeOption({
      ...optionalFactsOf(answers, creator, licence),
      ...evidenceFactsOf(answers),
      creator,
      id,
      licence,
      original: {
        height: size.height,
        mediaType,
        width: size.width,
      },
      preview: yield* previewOf(answers.sizes),
      provider: 'flickr',
      sourceUrl: photoPageOf({
        id: photo.id,
        owner: photo.owner.nsid,
      }),
      title: photo.title._content,
    });
  });
};
