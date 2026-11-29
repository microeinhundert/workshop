import { Redacted, Result, String } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Shortest trimmed BFL key the form accepts; anything shorter cannot be a real key.
 */
const MIN_KEY_LENGTH = 8;

/**
 * Longest BFL key the form accepts, which bounds what is encrypted and stored.
 */
const MAX_KEY_LENGTH = 4096;

/**
 * Validates a submitted BFL key by length and returns it trimmed, still redacted, so stray
 * whitespace from pasting never reaches the provider and the key never reaches a log.
 */
export const requireBflKey = (key: Redacted.Redacted): Result.Result<Redacted.Redacted, ValidationError> => {
  const submitted = Redacted.value(key);
  const trimmed = String.trim(submitted);

  if (String.length(trimmed) < MIN_KEY_LENGTH || String.length(submitted) > MAX_KEY_LENGTH) {
    return Result.fail(
      ValidationError.make({
        message: 'Enter a valid BFL key',
      }),
    );
  }

  return Result.succeed(Redacted.make(trimmed));
};
