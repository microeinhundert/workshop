import { Result } from 'effect';

import { presentText } from '@/shared/lib/text';
import { CredentialConfigurationError } from '@/shared/model/errors';

/**
 * Fails with CredentialConfigurationError when the worker has no credential encryption
 * key configured, because keys must never be stored unencrypted.
 */
export const requireEncryptionKey = (key: string | undefined): Result.Result<string, CredentialConfigurationError> => {
  return Result.fromOption(presentText(key), () => {
    return CredentialConfigurationError.make({ message: 'Credential storage needs configuration' });
  });
};
