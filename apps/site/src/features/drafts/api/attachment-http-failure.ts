import { type HttpClientResponse, HttpStatus } from 'effect/http';

import { isRedirectStatus } from '#src/shared/api/http-status.ts';
import { AttachmentError, AttachmentHttpFailure } from '#src/shared/model/attachment-failures.ts';

/**
 * User-facing guidance for a failed download, tailored to redirects and rate limits.
 */
const httpErrorMessage = (status: number) => {
  if (isRedirectStatus(status)) {
    return `The image host answered with a redirect (HTTP ${status}) that Studio does not follow; report this error instead of requesting another upload.`;
  }

  if (status === HttpStatus.fromLiteral('TooManyRequests')) {
    return `The image host returned HTTP ${status}. Wait before retrying the same image.`;
  }

  return `The image host returned HTTP ${status}. Refresh access to the same image before requesting another upload.`;
};

/**
 * The attachment error for a download that did not return a 2xx status. Redirects are not retryable because Studio
 * follows only the vetted redirects of a web image, and none of a chat file.
 */
export const attachmentHttpFailure = ({ status }: Pick<HttpClientResponse.HttpClientResponse, 'status'>) => {
  return AttachmentError.make({
    message: httpErrorMessage(status),
    reason: AttachmentHttpFailure.make({
      isRetryable: !isRedirectStatus(status),
      status,
    }),
  });
};
