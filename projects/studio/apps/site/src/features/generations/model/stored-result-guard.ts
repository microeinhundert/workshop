import { type Option, Result } from 'effect';

import { ResultUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * Fails with a result-unavailable error until the generation's image has been stored.
 */
export const requireStoredResult = <Value>(value: Option.Option<Value>, message = 'Result not stored yet; poll the existing job'): Result.Result<Value, ResultUnavailableError> => {
  return Result.fromOption(value, () => {
    return ResultUnavailableError.make({
      message,
    });
  });
};
