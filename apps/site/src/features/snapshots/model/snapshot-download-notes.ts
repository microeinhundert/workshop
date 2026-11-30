import { LookupTable } from '@studio/effect-kit';
import { MAX_ORIGINAL_BYTES } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import type { OriginalUnavailable, SnapshotDownloadRefusal } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { Array, Match } from 'effect';

/**
 * Bytes in a mebibyte.
 */
const BYTES_PER_MEBIBYTE = 1024 * 1024;

/**
 * What the detail view says when the photograph's rights keep it from being downloaded: nothing is offered, and the
 * source page stays reachable.
 */
const RIGHTS_NOTES = {
  licenceNotPermitted: 'Its licence does not permit the use you chose, so Studio offers no file of it. The source page stays available.',
  licenceUnknown: 'Its reuse rights are unknown or conflicting, so Studio offers no file of it. The source page stays available.',
};

/**
 * Why the original is unavailable, as the detail view says it.
 */
const ORIGINAL_NOTES = LookupTable.make<OriginalUnavailable['why'], string>({
  'format-unsupported': 'The original is in a format Studio does not download: only JPEG, PNG, TIFF and WebP are.',
  'host-not-allowed': 'The original is held on a host Studio does not download from.',
  'not-offered': 'The provider names no original file for this photograph.',
  'too-large': `The original is larger than the ${MAX_ORIGINAL_BYTES / BYTES_PER_MEBIBYTE} MiB download limit.`,
});

/**
 * The restrictions the provider states, as the detail view names them: Studio neither judges nor works around them.
 */
const restrictedNote = (restrictions: readonly string[]) => {
  return `The provider states restrictions on its reuse (${Array.join(restrictions, ', ')}), which Studio does not work around, so it offers no file of it. The source page stays available.`;
};

/**
 * Why a download is refused, in words for the person: the rights or the original's availability.
 */
export const refusalNote = (refusal: SnapshotDownloadRefusal): string => {
  return Match.valueTags(refusal, {
    LicenceNotPermitted: () => {
      return RIGHTS_NOTES.licenceNotPermitted;
    },
    LicenceUnknown: () => {
      return RIGHTS_NOTES.licenceUnknown;
    },
    OriginalUnavailable: ({ why }) => {
      return LookupTable.get(ORIGINAL_NOTES, why);
    },
    ProviderRestricted: ({ restrictions }) => {
      return restrictedNote(restrictions);
    },
  });
};
