import { type Option, Result } from 'effect';

import { GenerationNotReadyError } from '@/shared/model/domain-errors';
import { ResultUnavailableError } from '@/shared/model/errors';

/**
 * Fails with the given message unless the generation has finished, guarding operations that need a stored
 * result such as follow-up edits and previews.
 */
export const requireGenerationReady = (ready: boolean, message: string): Result.Result<void, GenerationNotReadyError> => {
  if (!ready) {
    return Result.fail(GenerationNotReadyError.make({ message }));
  }

  return Result.void;
};

/**
 * Fails with a result-unavailable error until the generation's image has been stored.
 */
export const requireStoredResult = <Value>(value: Option.Option<Value>, message = 'Result not stored yet; poll the existing job'): Result.Result<Value, ResultUnavailableError> => {
  return Result.fromOption(value, () => {
    return ResultUnavailableError.make({ message });
  });
};
