import { Function, Option, Redacted, Result, Schema } from 'effect';

import { ConnectionKeySchema } from '#src/features/connections/model/connection-request.ts';
import { INVALID_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Decodes a key's text by {@link ConnectionKeySchema}, without the text in any failure.
 */
const decodeKey = Schema.decodeUnknownOption(ConnectionKeySchema);

/**
 * Validates a submitted BFL key by {@link ConnectionKeySchema}, the rule the key field checks too, and returns it
 * trimmed, still redacted, so stray whitespace from pasting never reaches the provider and the key never reaches a log.
 */
export const requireBflKey = (key: Redacted.Redacted): Result.Result<Redacted.Redacted, ValidationError> => {
  return key.pipe(
    Redacted.value,
    decodeKey,
    Option.map(Redacted.make),
    Result.fromOption(
      Function.constant(
        ValidationError.make({
          message: INVALID_KEY_NOTICE,
        }),
      ),
    ),
  );
};
