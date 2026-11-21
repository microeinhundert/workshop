import { isPresentText } from '@studio/shared/lib/present-text.ts';
import { ConnectionRequiredError } from '@studio/shared/model/studio-failures.ts';
import { Option, Redacted, Result } from 'effect';

/**
 * Fails with ConnectionRequiredError when no BFL key is saved, using the caller's message
 * to explain which action needs the connection.
 */
export const requireBflConnection = (key: Option.Option<Redacted.Redacted>, message: string): Result.Result<Redacted.Redacted, ConnectionRequiredError> => {
  const connected = Option.filter(key, (saved) => {
    return isPresentText(Redacted.value(saved));
  });

  return Result.fromOption(connected, () => {
    return ConnectionRequiredError.make({ message });
  });
};
