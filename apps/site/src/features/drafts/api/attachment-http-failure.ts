import { type HttpClientResponse, HttpStatus } from 'effect/http';

import { isRedirectStatus } from '#src/shared/api/http-status.ts';
import { AttachmentError, AttachmentHttpFailure } from '#src/shared/model/attachment-errors.ts';

/**
 * User-facing guidance for a failed download, tailored to redirects and rate limits.
 */
const httpErrorMessage = (status: number) => {
  if (isRedirectStatus(status)) {
    return `ChatGPT file access returned a redirect (HTTP ${status}). Studio did not follow it; report this error instead of requesting another upload.`;
  }

  if (status === HttpStatus.fromLiteral('TooManyRequests')) {
    return `ChatGPT file access returned HTTP ${status}. Wait before retrying file access.`;
  }

  return `ChatGPT file access returned HTTP ${status}. Refresh file access for the same attachment before requesting another upload.`;
};

/**
 * The attachment error for a download that did not return a 2xx status. Redirects are not retryable because
 * following them is never allowed.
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
