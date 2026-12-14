import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { CLAIM_GRACE, ERASURE_GRACE, REQUEST_BUILD_TIMEOUT, SUBMISSION_DEADLINE, SUBMISSION_GRACE } from '#src/shared/model/submission-windows.ts';

/**
 * The longest a submission takes from its claim to its recorded outcome, before the writes around it.
 */
const LONGEST_SUBMISSION = Duration.sum(REQUEST_BUILD_TIMEOUT, SUBMISSION_DEADLINE);

describe('Submission windows', () => {
  it('lets a submission stand longer than building and sending it can take', () => {
    assert.isTrue(Duration.isGreaterThan(SUBMISSION_GRACE, LONGEST_SUBMISSION));
  });

  it('holds a claim without a record at least as long as a submission may stand', () => {
    assert.isTrue(Duration.isGreaterThanOrEqualTo(CLAIM_GRACE, SUBMISSION_GRACE));
  });

  it('refuses an erasure for longer than a claim holds its draft', () => {
    assert.isTrue(Duration.isGreaterThan(ERASURE_GRACE, CLAIM_GRACE));
  });

  it('tells the erasure grace in whole minutes', () => {
    assert.isTrue(Number.isInteger(Duration.toMinutes(ERASURE_GRACE)));
  });
});
