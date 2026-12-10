import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Match, Number, Option, Result, Schema } from 'effect';

import type { LicenceMode } from '#src/shared/model/licence.ts';
import type { SnapshotDetail } from '#src/shared/model/snapshot-detail.ts';
import { isOnHosts, SNAPSHOT_ORIGINAL_HOSTS } from '#src/shared/model/snapshot-download-hosts.ts';
import { OriginalUnavailable, type SnapshotDownloadRefusal, type SnapshotRightsRefusal, SnapshotRightsRefusalSchema } from '#src/shared/model/snapshot-failures.ts';
import { fileMediaTypeOf } from '#src/shared/model/snapshot-file-format.ts';
import { requireDownloadRights } from '#src/shared/model/snapshot-rights.ts';

/**
 * The most bytes of one downloaded file, 32 MiB: an original over it, by the size its provider states or by the bytes
 * that arrive, is refused. A count of bytes rather than `ByteSize.mebibytes(32)`, since the browser loads this module
 * and `effect/ByteSize` would add about 1.3 KB gzipped to its bundle; a test holds it to 32 MiB.
 */
export const MAX_ORIGINAL_BYTES = 33_554_432;

/**
 * Which file of a photograph is downloaded: the provider's `original`, or the `preview` it renders, which is smaller
 * and only ever a labelled choice.
 */
export const SnapshotDownloadVariantSchema = Schema.Literals(['original', 'preview']);

/**
 * Which file of a photograph is downloaded, as {@link SnapshotDownloadVariantSchema} decodes it.
 */
export type SnapshotDownloadVariant = typeof SnapshotDownloadVariantSchema.Type;

/**
 * The file a download fetches: its address and which variant of the photograph it is.
 */
export interface SnapshotDownloadTarget {
  readonly url: string;
  readonly variant: SnapshotDownloadVariant;
}

/**
 * What the detail view offers a person: the original (`Original`), only a smaller variant with the reason the original
 * is unavailable (`VariantOnly`), or nothing, with the rights reason, since the photograph may not be downloaded
 * (`Refused`).
 */
export const SnapshotDownloadOffer = Schema.TaggedUnion({
  Original: {},
  Refused: {
    reason: SnapshotRightsRefusalSchema,
  },
  VariantOnly: {
    reason: OriginalUnavailable,
  },
});

/**
 * What the detail view offers a person, as {@link SnapshotDownloadOffer} decodes it.
 */
export type SnapshotDownloadOffer = typeof SnapshotDownloadOffer.Type;

/**
 * The file a provider offers as the original.
 */
type SnapshotDownload = NonNullable<SnapshotDetail['download']>;

/**
 * A reason the original cannot be downloaded and the test that triggers it.
 */
interface OriginalRule {
  readonly isUnavailable: (download: SnapshotDownload, detail: SnapshotDetail) => boolean;
  readonly why: OriginalUnavailable['why'];
}

/**
 * The reasons an offered original cannot be downloaded, in the order they are judged: its address is on a host outside
 * {@link SNAPSHOT_ORIGINAL_HOSTS}, it is held in a format outside the allowed ones, or it states a size over the cap. A
 * size the provider does not state passes here, since the bytes that arrive are held to the cap too.
 */
const ORIGINAL_RULES: readonly OriginalRule[] = [
  {
    isUnavailable: (download) => {
      return !isOnHosts(SNAPSHOT_ORIGINAL_HOSTS, download.url);
    },
    why: 'host-not-allowed',
  },
  {
    isUnavailable: (_download, detail) => {
      return Option.isNone(fileMediaTypeOf(detail.original.mediaType));
    },
    why: 'format-unsupported',
  },
  {
    isUnavailable: (download) => {
      return Number.isGreaterThan(download.bytes ?? 0, MAX_ORIGINAL_BYTES);
    },
    why: 'too-large',
  },
];

/**
 * Why an offered original cannot be downloaded: the first rule that applies, or none.
 */
const originalUnavailability = (download: SnapshotDownload, detail: SnapshotDetail) => {
  return Option.map(
    Array.findFirst(ORIGINAL_RULES, (rule) => {
      return rule.isUnavailable(download, detail);
    }),
    (rule) => {
      return OriginalUnavailable.make({
        why: rule.why,
      });
    },
  );
};

/**
 * The address of the provider's original, or why it cannot be downloaded: the provider names none, or an
 * {@link ORIGINAL_RULES} rule applies.
 */
const requireOriginal = (detail: SnapshotDetail): Result.Result<string, OriginalUnavailable> => {
  return Option.match(Option.fromUndefinedOr(detail.download), {
    onNone: () => {
      return Result.fail(
        OriginalUnavailable.make({
          why: 'not-offered',
        }),
      );
    },
    onSome: (download) => {
      return Option.match(originalUnavailability(download, detail), {
        onNone: () => {
          return Result.succeed(download.url);
        },
        onSome: Result.fail,
      });
    },
  });
};

/**
 * How each variant's address is found: the original by its rules, the preview as the provider renders it.
 */
const VARIANT_LOCATORS = LookupTable.make<SnapshotDownloadVariant, (detail: SnapshotDetail) => Result.Result<string, OriginalUnavailable>>({
  original: requireOriginal,
  preview: (detail) => {
    return Result.succeed(detail.preview.url);
  },
});

/**
 * Decides, again and before any byte is fetched, what a download fetches: the photograph's rights must allow the use
 * the mode names, and the variant must be available. A missing original never turns into the preview; the preview is
 * only the target when it is asked for.
 */
export const requireDownloadTarget = (detail: SnapshotDetail, mode: LicenceMode, variant: SnapshotDownloadVariant): Result.Result<SnapshotDownloadTarget, SnapshotDownloadRefusal> => {
  return Result.gen(function* () {
    yield* requireDownloadRights(detail, mode);
    const url = yield* VARIANT_LOCATORS.get(variant)(detail);

    return {
      url,
      variant,
    };
  });
};

/**
 * The offer of a photograph whose rights refuse it.
 */
const refused = (reason: SnapshotRightsRefusal) => {
  return SnapshotDownloadOffer.cases.Refused.make({
    reason,
  });
};

/**
 * What a refusal leaves a person: a smaller variant when only the original is unavailable, nothing when the rights
 * refuse.
 */
const offerAfter = (refusal: SnapshotDownloadRefusal): SnapshotDownloadOffer => {
  return Match.valueTags(refusal, {
    LicenceNotPermitted: refused,
    LicenceUnknown: refused,
    OriginalUnavailable: (reason) => {
      return SnapshotDownloadOffer.cases.VariantOnly.make({
        reason,
      });
    },
    ProviderRestricted: refused,
  });
};

/**
 * What the detail view offers for a photograph under the licence mode: the original when it may be downloaded, a
 * smaller variant with the reason when only the original is unavailable, nothing when the rights refuse it.
 */
export const snapshotDownloadOffer = (detail: SnapshotDetail, mode: LicenceMode): SnapshotDownloadOffer => {
  return Result.match(requireDownloadTarget(detail, mode, 'original'), {
    onFailure: offerAfter,
    onSuccess: () => {
      return SnapshotDownloadOffer.cases.Original.make({});
    },
  });
};
