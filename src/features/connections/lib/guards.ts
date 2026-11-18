import { Result } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';
import { ConnectionRequiredError } from '@/shared/model/errors';

export const requireBflConnection = (key: string | null, message: string): Result.Result<string, ConnectionRequiredError> => (key ? Result.succeed(key) : Result.fail(new ConnectionRequiredError(message)));
export const requireBflKey = (key: string): Result.Result<string, ValidationError> =>
  typeof key === 'string' && key.trim().length >= 8 && key.length <= 4096 ? Result.succeed(key.trim()) : Result.fail(new ValidationError('Enter a valid BFL key'));
