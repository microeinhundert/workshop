import { assert, describe, it } from '@effect/vitest';
import { BflError, BflRequestFailed } from '@studio/shared/model/bfl-errors.ts';
import { CredentialConfigurationError, NotFoundError, OperationError, StorageConflictError } from '@studio/shared/model/studio-failures.ts';

import { errorResponse } from '#src/app/http/error-responses.ts';
import { AuthenticationError } from '#src/app/http/inbound-failures.ts';

describe('HTTP failure classification', () => {
  it.each([
    { failure: AuthenticationError.make({ message: 'Sign in' }), status: 401 },
    { failure: NotFoundError.make({ message: 'Missing' }), status: 404 },
    { failure: StorageConflictError.make({ message: 'Conflict' }), status: 409 },
    { failure: BflError.make({ message: 'Provider unavailable', reason: BflRequestFailed.make() }), status: 502 },
    { failure: OperationError.make({ message: 'Storage unavailable' }), status: 503 },
    { failure: CredentialConfigurationError.make({ message: 'Configuration unavailable' }), status: 500 },
  ])('classifies $failure._tag as HTTP $status', ({ failure, status }) => {
    const response = errorResponse(failure);

    assert.strictEqual(response.status, status);
  });
});
