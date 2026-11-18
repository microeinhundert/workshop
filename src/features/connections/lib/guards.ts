import { Result } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';
import { ConnectionRequiredError } from '@/shared/model/errors';

const MIN_KEY_LENGTH = 8;

const MAX_KEY_LENGTH = 4096;

export const requireBflConnection = (key: null | string, message: string): Result.Result<string, ConnectionRequiredError> => {
  if (key === null || key === '') {
    return Result.fail(new ConnectionRequiredError(message));
  }
  return Result.succeed(key);
};

export const requireBflKey = (key: string): Result.Result<string, ValidationError> => {
  const isValidKey = typeof key === 'string' && key.trim().length >= MIN_KEY_LENGTH && key.length <= MAX_KEY_LENGTH;
  if (!isValidKey) {
    return Result.fail(new ValidationError('Enter a valid BFL key'));
  }
  return Result.succeed(key.trim());
};
