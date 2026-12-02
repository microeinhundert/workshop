import { MAX_ATTACHMENT_BYTES } from '#src/features/drafts/model/image-size-limits.ts';
import type { DownloadLimit } from '#src/shared/api/bounded-download.ts';
import { AttachmentDownloadFailed, AttachmentError, AttachmentTooLarge } from '#src/shared/model/attachment-failures.ts';

/**
 * Retryable failure for an attachment download that could not complete.
 */
export const downloadFailed = () => {
  return AttachmentError.make({
    message: 'Could not download the image. Retry the same image; keep the existing draft.',
    reason: AttachmentDownloadFailed.make(),
  });
};

/**
 * The failure for an attachment over the upload limit.
 */
const attachmentTooLarge = () => {
  return AttachmentError.make({
    message: 'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.',
    reason: AttachmentTooLarge.make(),
  });
};

/**
 * How much an attachment download may hold and how it fails.
 */
export const ATTACHMENT_LIMIT: DownloadLimit<AttachmentError> = {
  failed: downloadFailed,
  maxBytes: MAX_ATTACHMENT_BYTES,
  tooLarge: attachmentTooLarge,
};
