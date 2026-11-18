import { Result } from 'effect';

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
  if (key === null || key === '') {
    return Result.fail(new ConnectionRequiredError(message));
  }

  return Result.succeed(key);
};

/**
 * Validates a submitted BFL key by length and returns it trimmed, so stray whitespace
 * from pasting never reaches the provider.
 */
export const requireBflKey = (key: string): Result.Result<string, ValidationError> => {
  const isValidKey = typeof key === 'string' && key.trim().length >= MIN_KEY_LENGTH && key.length <= MAX_KEY_LENGTH;

  if (!isValidKey) {
    return Result.fail(new ValidationError('Enter a valid BFL key'));
  }

  return Result.succeed(key.trim());
};
