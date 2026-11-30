import { describe, it } from '@effect/vitest';
import { Equal, Schema } from 'effect';

import { attachmentHttpFailure } from '#src/features/drafts/api/attachment-http-failure.ts';
import { AttachmentHttpFailure } from '#src/shared/model/attachment-failures.ts';

/**
 * HTTP statuses a file host can answer a download with that are not a success.
 */
const FailureStatus = Schema.Int.check(
  Schema.isBetween({
    maximum: 599,
    minimum: 300,
  }),
);

describe('Attachment download failures', () => {
  it.prop(
    'marks every failed status except a redirect as retryable',
    {
      status: FailureStatus,
    },
    ({ status }) => {
      return Equal.equals(
        attachmentHttpFailure({
          status,
        }).reason,
        AttachmentHttpFailure.make({
          isRetryable: status >= 400,
          status,
        }),
      );
    },
  );
});
