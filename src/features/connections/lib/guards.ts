import { Option, Redacted, Result, String } from 'effect';

import { isPresentText } from '@/shared/lib/text';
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
export const requireBflConnection = (key: null | Redacted.Redacted, message: string): Result.Result<Redacted.Redacted, ConnectionRequiredError> => {
  const connected = Option.filter(Option.fromNullOr(key), (saved) => {
    return isPresentText(Redacted.value(saved));
  });

  return Result.fromOption(connected, () => {
    return ConnectionRequiredError.make({ message });
  });
};

/**
 * Validates a submitted BFL key by length and returns it trimmed and redacted, so stray
 * whitespace from pasting never reaches the provider and the key never reaches a log.
 */
export const requireBflKey = (key: string): Result.Result<Redacted.Redacted, ValidationError> => {
  const trimmed = String.trim(key);

  if (String.length(trimmed) < MIN_KEY_LENGTH || String.length(key) > MAX_KEY_LENGTH) {
    return Result.fail(ValidationError.make({ message: 'Enter a valid BFL key' }));
  }

  return Result.succeed(Redacted.make(trimmed));
};
