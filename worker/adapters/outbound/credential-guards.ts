import { Result } from 'effect';
import { CredentialConfigurationError } from './errors.ts';
export const requireEncryptionKey = (
  key: string | undefined,
): Result.Result<string, CredentialConfigurationError> =>
  key
    ? Result.succeed(key)
    : Result.fail(
        new CredentialConfigurationError('Credential storage needs configuration'),
      );
