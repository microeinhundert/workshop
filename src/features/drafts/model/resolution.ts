import { Result, Schema } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Output resolution used when a draft does not choose one.
 */
export const DEFAULT_RESOLUTION = '2k';

/**
 * Output resolutions the provider supports.
 */
export const RESOLUTIONS = ['768sq', '1k', '1.5k', '2k', '4k', 'match_input'] as const;

/**
 * Whether a value is one of the supported output resolutions.
 */
const isResolution = Schema.is(Schema.Literals(RESOLUTIONS));

/**
 * Validates an output resolution, defaulting a missing one.
 */
export const requireResolution = (value: string = DEFAULT_RESOLUTION): Result.Result<string, ValidationError> => {
  if (!isResolution(value)) {
    return Result.fail(ValidationError.make({ message: 'Choose an output resolution: 768sq, 1k, 1.5k, 2k, 4k or match_input' }));
  }

  return Result.succeed(value);
};
