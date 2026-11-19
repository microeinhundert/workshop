import { Result } from 'effect';

import { detectImageMime } from '@/features/drafts/model/image-header';
import { AttachmentError, AttachmentFormatUnsupported } from '@/shared/model/attachment-errors';

/**
 * Fails unless the downloaded bytes are a PNG or JPEG and returns the detected type.
 */
export const requireAttachmentMime = (data: Uint8Array): Result.Result<string, AttachmentError> => {
  return Result.fromOption(detectImageMime(data), () => {
    return AttachmentError.make({ message: 'The attachment must be a JPEG or PNG photo. Convert the image and attach it again.', reason: AttachmentFormatUnsupported.make() });
  });
};
