import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { ERASURE_GRACE, REQUEST_BUILD_TIMEOUT, SUBMISSION_GRACE, SUBMISSION_TIMEOUT } from '#src/shared/model/submission-windows.ts';

/**
 * The longest a submission takes from its claim to its recorded outcome, before the writes around it.
 */
const LONGEST_SUBMISSION = Duration.sum(REQUEST_BUILD_TIMEOUT, SUBMISSION_TIMEOUT);

describe('Submission windows', () => {
  it('lets a submission stand longer than building and sending it can take', () => {
    assert.isTrue(Duration.isGreaterThan(SUBMISSION_GRACE, LONGEST_SUBMISSION));
  });

  it('refuses an erasure for longer than a submission may stand and its claim holds its draft', () => {
    assert.isTrue(Duration.isGreaterThan(ERASURE_GRACE, SUBMISSION_GRACE));
  });

  it('tells the erasure grace in whole minutes', () => {
    assert.isTrue(Number.isInteger(Duration.toMinutes(ERASURE_GRACE)));
  });
});
