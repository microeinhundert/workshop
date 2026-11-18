import { Result } from 'effect';

import { CredentialConfigurationError } from '@/shared/model/errors';

export const requireEncryptionKey = (key: string | undefined): Result.Result<string, CredentialConfigurationError> => {
  if (key === undefined || key === '') {
    return Result.fail(new CredentialConfigurationError('Credential storage needs configuration'));
  }
  return Result.succeed(key);
};
