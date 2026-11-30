import { Array, Function, Match, Number, Option, pipe, Result, Schema, String } from 'effect';
import { Url } from 'effect/http';

import { isOpenverseImageUrl } from '#src/features/openverse/model/openverse-image-hosts.ts';
import { openverseLicence } from '#src/features/openverse/model/openverse-licence.ts';
import { type OpenverseImage, OpenverseImageSchema, type OpenverseSearchResponse } from '#src/features/openverse/model/openverse-responses.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { settingFromNames } from '#src/shared/model/setting-evidence.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { resolveLocation } from '#src/shared/model/snapshot-location.ts';
import type { ProviderPage } from '#src/shared/model/snapshot-provider.ts';
import { type PixelSize, type Snapshot, type SnapshotOrigin, SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * The media type of a raster file by the extension Openverse reports it under, none for any other: a vector drawing is no
 * snapshot.
 */
const mediaTypeOfExtension = (extension: string) => {
  return Match.value(extension).pipe(
    Match.whenOr('jpg', 'jpeg', Function.constant(Option.some('image/jpeg'))),
    Match.when('png', Function.constant(Option.some('image/png'))),
    Match.when('webp', Function.constant(Option.some('image/webp'))),
    Match.when('gif', Function.constant(Option.some('image/gif'))),
    Match.orElse(Function.constant(Option.none<string>())),
  );
};

/**
 * The width in pixels Openverse's thumbnail endpoint renders a preview at, at most.
 */
const THUMBNAIL_WIDTH = 600;

/**
 * The host of the Commons pages Openverse links the files it takes from Wikimedia to.
 */
const COMMONS_HOST = 'commons.wikimedia.org';

/**
 * The page id of a Commons file in the address Openverse links it by (`index.php?curid=<page id>`).
 */
const decodePageId = Schema.decodeUnknownOption(Schema.NumberFromString.check(Schema.isInt(), Schema.isGreaterThan(0)));

/**
 * Decodes the id of a snapshot.
 */
const decodeSnapshotId = Schema.decodeUnknownOption(SnapshotIdSchema);

/**
 * Decodes one image of an Openverse search.
 */
const decodeImage = Schema.decodeUnknownOption(OpenverseImageSchema);

/**
 * The media type of the original file, when Openverse reports a raster extension.
 */
const mediaTypeOf = (image: OpenverseImage) => {
  return pipe(Option.fromNullishOr(image.filetype), Option.map(String.toLowerCase), Option.flatMap(mediaTypeOfExtension));
};

/**
 * The original's size in pixels, when Openverse states both sides.
 */
const sizeOf = (image: OpenverseImage): Option.Option<PixelSize> => {
  return pipe(
    Option.all({
      height: Option.fromNullishOr(image.height),
      width: Option.fromNullishOr(image.width),
    }),
    Option.filter((size) => {
      return size.height > 0 && size.width > 0;
    }),
  );
};

/**
 * The preview of an image, when Openverse names one on an image host the gallery allows. It keeps the original's
 * proportions, at most {@link THUMBNAIL_WIDTH} pixels wide, and is never larger than the original.
 */
const thumbnailOf = (image: OpenverseImage, size: PixelSize) => {
  const width = Number.min(size.width, THUMBNAIL_WIDTH);

  return pipe(
    Option.fromNullishOr(image.thumbnail),
    Option.filter(isOpenverseImageUrl),
    Option.map((url) => {
      return {
        height: Number.max(1, Math.round((size.height * width) / size.width)),
        url,
        width,
      };
    }),
  );
};

/**
 * The Commons origin of an image Openverse took from Wikimedia: its Commons page id, read from the address Openverse
 * links it by. An image of another source has none.
 */
const commonsOriginOf = (image: OpenverseImage) => {
  return pipe(
    Option.liftPredicate(image, (candidate) => {
      return candidate.source === 'wikimedia';
    }),
    Option.flatMap(() => {
      return Result.getSuccess(Url.fromString(image.foreign_landing_url));
    }),
    Option.filter((url) => {
      return url.hostname === COMMONS_HOST;
    }),
    Option.flatMap((url) => {
      return Option.fromNullishOr(url.searchParams.get('curid'));
    }),
    Option.flatMap(decodePageId),
    Option.flatMap((pageId) => {
      return decodeSnapshotId(`commons:${pageId}`);
    }),
    Option.map((id): SnapshotOrigin => {
      return {
        id,
        provider: 'commons',
        sourceUrl: image.foreign_landing_url,
      };
    }),
  );
};

/**
 * What Openverse states of the device, of how the image was made and of when it was taken: nothing. It states when it
 * indexed the image, which is no capture date, so the strict date filter drops the image unless its origin gives one.
 */
const UNSTATED: Pick<Snapshot, 'authenticity' | 'camera' | 'captureDate'> = {
  authenticity: {
    reasons: [],
    status: 'unknown',
  },
  camera: {
    kind: 'unknown',
  },
  captureDate: CaptureDateEvidence.cases.Unknown.make({}),
};

/**
 * The names of an image's tags, which Openverse takes from its provider or has a machine suggest: evidence that only
 * infers.
 */
const tagNamesOf = (image: OpenverseImage) => {
  return Array.map(image.tags ?? [], (tag) => {
    return tag.name;
  });
};

/**
 * What the tags of an image say of where it was taken, inferred only: the setting, and the place they mention. Without
 * tags, both are unknown.
 */
const taggedEvidenceOf = (image: OpenverseImage): Pick<Snapshot, 'location' | 'setting'> => {
  const names = tagNamesOf(image);

  return {
    location: resolveLocation({
      cameraPoint: Option.none(),
      captureCountry: Option.none(),
      mentions: names,
    }),
    setting: settingFromNames('Tag', names),
  };
};

/**
 * An image's title, `Untitled` when Openverse states none.
 */
const titleOf = (image: OpenverseImage) => {
  return pipe(Option.fromNullishOr(image.title), Option.filter(String.isNonEmpty), Option.getOrElse(Function.constant('Untitled')));
};

/**
 * An image as a snapshot: none for one that is not a raster photograph, has no size or no preview on an allowed host,
 * or whose data is no snapshot. Openverse states no camera, and nothing of how the image was made.
 */
export const snapshotOf = (image: OpenverseImage): Option.Option<Snapshot> => {
  return Option.gen(function* () {
    const id = yield* decodeSnapshotId(`openverse:${image.id}`);
    const mediaType = yield* mediaTypeOf(image);
    const size = yield* sizeOf(image);
    const thumbnail = yield* thumbnailOf(image, size);
    const commons = commonsOriginOf(image);

    return yield* SnapshotSchema.makeOption({
      ...optionalField('alsoFrom', Option.map(commons, Array.of)),
      ...optionalField('creator', Option.filter(Option.fromNullishOr(image.creator), String.isNonEmpty)),
      ...UNSTATED,
      ...taggedEvidenceOf(image),
      id,
      licence: openverseLicence(image),
      original: {
        ...size,
        mediaType,
      },
      provider: 'openverse',
      sourceUrl: image.foreign_landing_url,
      thumbnail,
      title: titleOf(image),
    });
  });
};

/**
 * Where an Openverse search continues after its page: the next page number, until the last page of the search.
 */
const continuationOf = (response: OpenverseSearchResponse) => {
  return Option.liftPredicate(
    {
      page: `${response.page + 1}`,
    },
    () => {
      return response.page < response.page_count;
    },
  );
};

/**
 * An Openverse search's answer as one page of candidates, in the search's order, where its results continue and how many
 * of its images were unreadable.
 */
export const openversePage = (response: OpenverseSearchResponse): ProviderPage => {
  const candidates = Array.getSomes(
    Array.map(response.results, (result) => {
      return Option.flatMap(decodeImage(result), snapshotOf);
    }),
  );

  return {
    candidates,
    continuation: continuationOf(response),
    unreadable: response.results.length - candidates.length,
  };
};
