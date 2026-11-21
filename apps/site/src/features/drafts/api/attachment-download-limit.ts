import type { DownloadLimit } from '#src/shared/api/bounded-download.ts';
import { AttachmentDownloadFailed, AttachmentError, AttachmentTooLarge } from '#src/shared/model/attachment-errors.ts';

/**
 * Largest attachment Studio downloads from ChatGPT, in bytes (9 MiB).
 */
const MAX_ATTACHMENT_BYTES = 9 * 1024 * 1024;

/**
 * Retryable failure for an attachment download that could not complete.
 */
export const downloadFailed = () => {
  return AttachmentError.make({
    message: 'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.',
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
