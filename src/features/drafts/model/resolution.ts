import { Array, Result } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Output resolution used when a draft does not choose one.
 */
export const DEFAULT_RESOLUTION = '2k';

/**
 * Output resolutions the provider supports.
 */
export const RESOLUTIONS = Object.freeze(['768sq', '1k', '1.5k', '2k', '4k', 'match_input']);

/**
 * Validates an output resolution, defaulting a missing one.
 */
export const requireResolution = (value = DEFAULT_RESOLUTION): Result.Result<string, ValidationError> => {
  if (!Array.contains(RESOLUTIONS, value)) {
    return Result.fail(new ValidationError({ message: 'Choose an output resolution: 768sq, 1k, 1.5k, 2k, 4k or match_input' }));
  }

  return Result.succeed(value);
};
