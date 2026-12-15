import { assert, describe, it } from '@effect/vitest';
import { Option, Predicate, Redacted, Result } from 'effect';

import { credentialStorageUnconfigured, requireEncryptionKey } from '#src/features/connections/api/encryption-key-guard.ts';

describe('Encryption key guard', () => {
  it('carries no cause key when no cause made the key unusable', () => {
    assert.isFalse(Predicate.hasProperty(credentialStorageUnconfigured(), 'cause'));
  });

  it('keeps the cause that made the key unusable', () => {
    const cause = new Error('The key is malformed');

    assert.strictEqual(credentialStorageUnconfigured(cause).cause, cause);
  });

  it('fails without a cause key when the worker has no key', () => {
    const failure = Result.getFailure(requireEncryptionKey(Option.none()));

    assert.isTrue(Option.isSome(failure));
    assert.isFalse(
      Option.exists(failure, (error) => {
        return Predicate.hasProperty(error, 'cause');
      }),
    );
  });

  it('accepts a present key', () => {
    const result = requireEncryptionKey(Option.some(Redacted.make('secret')));

    assert.isTrue(Result.isSuccess(result));
  });
});
