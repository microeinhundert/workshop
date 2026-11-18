import { Result, String } from 'effect';

import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import { ConnectionRequiredError } from '@/shared/model/errors';

/**
 * Shortest trimmed BFL key the form accepts; anything shorter cannot be a real key.
 */
const MIN_KEY_LENGTH = 8;

/**
 * Longest BFL key the form accepts, which bounds what is encrypted and stored.
 */
const MAX_KEY_LENGTH = 4096;

/**
 * Fails with ConnectionRequiredError when no BFL key is saved, using the caller's message
 * to explain which action needs the connection.
 */
export const requireBflConnection = (key: null | string, message: string): Result.Result<string, ConnectionRequiredError> => {
  return Result.fromOption(presentText(key), () => {
    return ConnectionRequiredError.make({ message });
  });
};

/**
 * Validates a submitted BFL key by length and returns it trimmed, so stray whitespace
 * from pasting never reaches the provider.
 */
export const requireBflKey = (key: string): Result.Result<string, ValidationError> => {
  const trimmed = String.trim(key);

  if (String.length(trimmed) < MIN_KEY_LENGTH || String.length(key) > MAX_KEY_LENGTH) {
    return Result.fail(ValidationError.make({ message: 'Enter a valid BFL key' }));
  }

  return Result.succeed(trimmed);
};
