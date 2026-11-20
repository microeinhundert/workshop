import { assert, describe, it } from '@effect/vitest';

import { errorResponse } from '@/app/http/error-responses';
import { AuthenticationError } from '@/app/http/inbound-failures';
import { BflError, BflRequestFailed } from '@/shared/model/bfl-errors';
import { CredentialConfigurationError, NotFoundError, OperationError, StorageConflictError } from '@/shared/model/studio-failures';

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
