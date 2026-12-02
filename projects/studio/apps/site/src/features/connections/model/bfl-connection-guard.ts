import { Option, Redacted, Result } from 'effect';

import { isPresentText } from '#src/shared/lib/present-text.ts';
import { ConnectionRequiredError } from '#src/shared/model/studio-failures.ts';

/**
 * Fails with ConnectionRequiredError when no BFL key is saved, using the caller's message
 * to explain which action needs the connection.
 */
export const requireBflConnection = (key: Option.Option<Redacted.Redacted>, message: string): Result.Result<Redacted.Redacted, ConnectionRequiredError> => {
  const connected = Option.filter(key, (saved) => {
    return saved.pipe(Redacted.value, isPresentText);
  });

  return Result.fromOption(connected, () => {
    return ConnectionRequiredError.make({
      message,
    });
  });
};
