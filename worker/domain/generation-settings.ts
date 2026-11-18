import { Result } from 'effect';
import { ValidationError } from './errors.ts';
export const DEFAULT_RESOLUTION = '2k';
export const RESOLUTIONS = Object.freeze([
  '768sq',
  '1k',
  '1.5k',
  '2k',
  '4k',
  'match_input',
]);
export const requireResolution = (
  value = DEFAULT_RESOLUTION,
): Result.Result<string, ValidationError> =>
  RESOLUTIONS.includes(value)
    ? Result.succeed(value)
    : Result.fail(
        new ValidationError(
          'Choose an output resolution: 768sq, 1k, 1.5k, 2k, 4k or match_input',
        ),
      );
