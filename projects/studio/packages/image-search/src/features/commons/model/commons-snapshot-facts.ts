import { Option, pipe, String } from 'effect';

import { commonsAuthenticity } from '#src/features/commons/model/commons-authenticity.ts';
import { commonsCamera } from '#src/features/commons/model/commons-camera.ts';
import { commonsCaptureDate } from '#src/features/commons/model/commons-capture-date.ts';
import { isCommonsImageUrl } from '#src/shared/model/snapshot-download-hosts.ts';
import { commonsLicenceKind } from '#src/features/commons/model/commons-licence.ts';
import { commonsLocation } from '#src/features/commons/model/commons-location.ts';
import { fileMetadataText, metadataMarkup, metadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsImageInfo, CommonsPage } from '#src/features/commons/model/commons-responses.ts';
import { commonsSetting } from '#src/features/commons/model/commons-setting.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { SnapshotIdSchema, snapshotIdText } from '#src/shared/model/snapshot-id.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * The `File:` namespace and the extension around a file's name in its page title.
 */
const FILE_TITLE_AFFIXES = /^File:|\.[A-Za-z0-9]+$/gu;

/**
 * A file's preview, when Commons rendered one on an image host the gallery allows.
 */
export const thumbnailOf = (info: CommonsImageInfo) => {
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
const titleOf = (page: CommonsFilePage, info: CommonsImageInfo) => {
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
 * The file page every snapshot's facts come from: its stable page id and its title.
 */
export type CommonsFilePage = Pick<CommonsPage, 'coordinates' | 'pageid' | 'title'>;

/**
 * Whether a file is an image, by its media type.
 */
export const isImageFile = (info: CommonsImageInfo) => {
  return pipe(info.mime, String.startsWith('image/'));
};

/**
 * What every snapshot of a file states, whatever the view of it: its creator, authenticity, camera, capture date, id,
 * licence, location, original, provider, setting, source page and title; everything but a preview.
 */
export const snapshotFacts = (page: CommonsFilePage, info: CommonsImageInfo): Omit<Snapshot, 'thumbnail'> => {
  const camera = commonsCamera(info);

  return {
    ...optionalField('creator', metadataText(info, 'Artist')),
    authenticity: commonsAuthenticity(info, camera),
    camera,
    captureDate: captureDateOf(info),
    id: SnapshotIdSchema.make(snapshotIdText('commons', page.pageid)),
    licence: licenceOf(info),
    location: commonsLocation(page, info),
    original: {
      height: info.height,
      mediaType: info.mime,
      width: info.width,
    },
    provider: 'commons',
    setting: commonsSetting(info),
    sourceUrl: info.descriptionurl,
    title: titleOf(page, info),
  };
};
