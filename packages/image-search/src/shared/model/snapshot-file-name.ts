import { LookupTable } from '@studio/effect-kit';
import { pipe, String } from 'effect';

import type { SnapshotDetail } from '#src/shared/model/snapshot-detail.ts';
import type { SnapshotDownloadVariant } from '#src/shared/model/snapshot-download-target.ts';
import { fileExtensionOf, type SnapshotFileMediaType } from '#src/shared/model/snapshot-file-format.ts';

/**
 * The longest part of a title a file name keeps.
 */
const MAX_SLUG_LENGTH = 60;

/**
 * What a name carries after the title to tell the variants apart: the preview says it is the smaller one.
 */
const VARIANT_SUFFIXES = LookupTable.make<SnapshotDownloadVariant, string>({
  original: '',
  preview: '-preview',
});

/**
 * A title as a file name part: lower-case letters and digits, one hyphen between runs of anything else, none at either
 * end, and at most {@link MAX_SLUG_LENGTH} characters. A title with none falls back to the snapshot id.
 */
const slugOf = (detail: SnapshotDetail) => {
  const slug = pipe(detail.title, String.toLowerCase, String.replaceAll(/[^a-z0-9]+/gu, '-'), String.slice(0, MAX_SLUG_LENGTH), String.replaceAll(/^-+|-+$/gu, ''));

  if (String.isNonEmpty(slug)) {
    return slug;
  }

  return pipe(detail.id, String.replaceAll(':', '-'));
};

/**
 * The name a downloaded file is saved under: its title as plain ASCII, `-preview` for the smaller variant, and the
 * extension of the file's own media type.
 */
export const snapshotFileName = (detail: SnapshotDetail, variant: SnapshotDownloadVariant, mediaType: SnapshotFileMediaType) => {
  return `${slugOf(detail)}${LookupTable.get(VARIANT_SUFFIXES, variant)}.${fileExtensionOf(mediaType)}`;
};

/**
 * The name the attribution manifest of a download is saved under, beside the file.
 */
export const manifestFileName = (detail: SnapshotDetail, variant: SnapshotDownloadVariant) => {
  return `${slugOf(detail)}${LookupTable.get(VARIANT_SUFFIXES, variant)}-attribution.json`;
};
