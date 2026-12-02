import { Option, Redacted, Result } from 'effect';

import { isPresentText } from '#src/shared/lib/present-text.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';

/**
 * Fails with CredentialConfigurationError when the worker has no credential encryption
 * key configured, because keys must never be stored unencrypted.
 */
export const requireEncryptionKey = (key: Option.Option<Redacted.Redacted>): Result.Result<Redacted.Redacted, CredentialConfigurationError> => {
  const configured = Option.filter(key, (secret) => {
    return secret.pipe(Redacted.value, isPresentText);
  });

  return Result.fromOption(configured, () => {
    return CredentialConfigurationError.make({
      message: 'Credential storage needs configuration',
    });
  });
};
