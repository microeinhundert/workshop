import { Array, Function, Option, Order, pipe, Record, String } from 'effect';

import { commonsAuthenticity } from '#src/features/commons/model/commons-authenticity.ts';
import { commonsCamera } from '#src/features/commons/model/commons-camera.ts';
import { commonsCaptureDate } from '#src/features/commons/model/commons-capture-date.ts';
import { isCommonsImageUrl } from '#src/features/commons/model/commons-image-hosts.ts';
import { commonsLicenceKind } from '#src/features/commons/model/commons-licence.ts';
import { fileMetadataText, metadataMarkup, metadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsImageInfo, CommonsPage, CommonsSearchResponse } from '#src/features/commons/model/commons-responses.ts';
import { optionalField } from '#src/features/commons/model/optional-field.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import type { ProviderPage } from '#src/shared/model/snapshot-provider.ts';
import { type Snapshot, SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * The `File:` namespace and the extension around a file's name in its page title.
 */
const FILE_TITLE_AFFIXES = /^File:|\.[A-Za-z0-9]+$/gu;

/**
 * A file's preview, when Commons rendered one on an image host the gallery allows.
 */
const thumbnailOf = (info: CommonsImageInfo) => {
  return pipe(
    Option.all([Option.fromUndefinedOr(info.thumburl), Option.fromUndefinedOr(info.thumbwidth), Option.fromUndefinedOr(info.thumbheight)]),
    Option.filter(([url]) => {
      return isCommonsImageUrl(url);
    }),
    Option.map(([url, width, height]) => {
      return {
        height,
        url,
        width,
      };
    }),
  );
};

/**
 * The licence a file states: its kind, classified from the template code and the short name, and the short name and
 * the address of its terms when the description gives them.
 */
const licenceOf = (info: CommonsImageInfo) => {
  const name = metadataText(info, 'LicenseShortName');
  const url = metadataText(info, 'LicenseUrl');

  return {
    kind: commonsLicenceKind([metadataText(info, 'License'), name]),
    ...optionalField('name', name),
    ...optionalField('url', url),
  };
};

/**
 * A file's title: the name its description gives the photograph, or its page title without the `File:` namespace and
 * the extension.
 */
const titleOf = (page: CommonsPage, info: CommonsImageInfo) => {
  return Option.getOrElse(metadataText(info, 'ObjectName'), () => {
    return pipe(page.title, String.replaceAll(FILE_TITLE_AFFIXES, ''));
  });
};

/**
 * What is known of when a file's photograph was taken, from its description page and from its camera.
 */
const captureDateOf = (info: CommonsImageInfo) => {
  return commonsCaptureDate({
    camera: fileMetadataText(info, 'DateTimeOriginal'),
    description: metadataMarkup(info, 'DateTimeOriginal'),
  });
};

/**
 * The creator a file's description names, as a field of its snapshot, or no field.
 */
const creatorField = (info: CommonsImageInfo) => {
  return Option.match(metadataText(info, 'Artist'), {
    onNone: Function.constant({}),
    onSome: (creator) => {
      return {
        creator,
      };
    },
  });
};

/**
 * A file page as a snapshot: none for a page without file information, for a file that is not an image, for one
 * without a preview on an allowed host, or for one whose data is no snapshot (a file without extent, say).
 */
const snapshotOf = (page: CommonsPage): Option.Option<Snapshot> => {
  return pipe(
    Array.head(page.imageinfo ?? []),
    Option.filter((info) => {
      return pipe(info.mime, String.startsWith('image/'));
    }),
    Option.flatMap((info) => {
      return Option.flatMap(thumbnailOf(info), (thumbnail) => {
        const camera = commonsCamera(info);

        return SnapshotSchema.makeOption({
          ...creatorField(info),
          authenticity: commonsAuthenticity(info, camera),
          camera,
          captureDate: captureDateOf(info),
          id: SnapshotIdSchema.make(`commons:${page.pageid}`),
          licence: licenceOf(info),
          original: {
            height: info.height,
            mediaType: info.mime,
            width: info.width,
          },
          provider: 'commons',
          sourceUrl: info.descriptionurl,
          thumbnail,
          title: titleOf(page, info),
        });
      });
    }),
  );
};

/**
 * The order of a search's pages: their place among its results.
 */
const BY_INDEX = Order.mapInput(Order.Number, (page: CommonsPage) => {
  return page.index ?? 0;
});

/**
 * A continuation parameter as text, as the next request passes it back.
 */
const continuationText = (value: number | string) => {
  return `${value}`;
};

/**
 * A search's answer as one page of candidates, in the search's order, and where its results continue.
 */
export const commonsPage = (response: CommonsSearchResponse): ProviderPage => {
  const pages = Array.sort(response.query?.pages ?? [], BY_INDEX);

  return {
    candidates: Array.getSomes(Array.map(pages, snapshotOf)),
    continuation: Option.map(Option.fromUndefinedOr(response.continue), (continuation) => {
      return Record.map(
        Record.getSomes({
          continue: Option.some(continuation.continue),
          gsroffset: Option.fromUndefinedOr(continuation.gsroffset),
        }),
        continuationText,
      );
    }),
  };
};
