import { describe, it } from '@effect/vitest';
import { ByteSize, Result, Schema } from 'effect';

import { ATTACHMENT_LIMIT } from '#src/features/drafts/api/attachment-download-limit.ts';
import { requireDownloadSize } from '#src/shared/api/bounded-download.ts';

/**
 * Largest attachment the limit accepts, in bytes.
 */
const UPLOAD_LIMIT = ByteSize.toNumberUnsafe(ByteSize.mebibytes(9));

/**
 * Attachment sizes up to twice the upload limit.
 */
const AttachmentSize = Schema.Int.check(
  Schema.isBetween({
    maximum: UPLOAD_LIMIT * 2,
    minimum: 0,
  }),
);

describe('Attachment download limit', () => {
  it.prop(
    'accepts exactly the attachments within the 9 MiB limit',
    {
      size: AttachmentSize,
    },
    ({ size }) => {
      return Result.isSuccess(requireDownloadSize(ATTACHMENT_LIMIT, size)) === size <= UPLOAD_LIMIT;
    },
  );
});
