import { Option, Predicate, Redacted, Result } from 'effect';

import { isPresentText } from '#src/shared/lib/present-text.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure of credential storage without a usable encryption key, with the cause that made the key unusable when
 * there is one.
 */
export const credentialStorageUnconfigured = (cause?: unknown) => {
  const message = 'Credential storage needs configuration';

  if (Predicate.isUndefined(cause)) {
    return CredentialConfigurationError.make({
      message,
    });
  }

  return CredentialConfigurationError.make({
    cause,
    message,
  });
};

/**
 * Fails with CredentialConfigurationError when the worker has no credential encryption
 * key configured, because keys must never be stored unencrypted.
 */
export const requireEncryptionKey = (key: Option.Option<Redacted.Redacted>): Result.Result<Redacted.Redacted, CredentialConfigurationError> => {
  const configured = Option.filter(key, (secret) => {
    return secret.pipe(Redacted.value, isPresentText);
  });

  return Result.fromOption(configured, credentialStorageUnconfigured);
};
