import { Array, ByteSize, HashSet, Option, Result, String } from 'effect';

import type { DownloadLimit } from '#src/shared/api/bounded-download.ts';
import { BflError, BflRequestFailed, BflResponseInvalid } from '#src/shared/model/bfl-failures.ts';

/**
 * Largest result image accepted, in bytes (48 MiB), protecting Worker memory from oversized downloads.
 */
export const MAX_RESULT_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(48));

/**
 * Image types accepted as generation results.
 */
const RESULT_MIME_TYPES = HashSet.make('image/jpeg', 'image/png', 'image/webp');

/**
 * The MIME type of a content-type header, without parameters such as charset.
 */
const contentMime = (contentType: string | undefined) => {
  return Option.map(Option.fromUndefinedOr(contentType), (value) => {
    return Array.headNonEmpty(String.split(value, ';'));
  });
};

/**
 * The failure for a result download that broke off or was refused; the job itself stays resumable.
 */
export const downloadFailed = (cause?: unknown) => {
  return BflError.make({
    cause,
    message: 'Result download failed; resume this job',
    reason: BflRequestFailed.make(),
  });
};

/**
 * Fails unless the result has a supported image type, returning that type.
 */
export const requireResultMime = (contentType: string | undefined): Result.Result<string, BflError> => {
  const mime = Option.filter(contentMime(contentType), (value) => {
    return HashSet.has(RESULT_MIME_TYPES, value);
  });

  return Result.fromOption(mime, () => {
    return downloadFailed();
  });
};

/**
 * The failure for a result whose size cannot be accepted.
 */
const resultTooLarge = () => {
  return BflError.make({
    message: 'Result too large',
    reason: BflResponseInvalid.make(),
  });
};

/**
 * How much a result download may hold and how it fails.
 */
export const RESULT_LIMIT: DownloadLimit<BflError> = {
  failed: downloadFailed,
  maxBytes: MAX_RESULT_BYTES,
  tooLarge: resultTooLarge,
};
