import { ValidationError } from './errors.js';

export const DEFAULT_RESOLUTION = '2k';
export const RESOLUTIONS = Object.freeze([
  '768sq',
  '1k',
  '1.5k',
  '2k',
  '4k',
  'match_input',
]);

export function requireResolution(value = DEFAULT_RESOLUTION) {
  if (!RESOLUTIONS.includes(value))
    throw new ValidationError(
      'Choose an output resolution: 768sq, 1k, 1.5k, 2k, 4k or match_input',
    );
  return value;
}
