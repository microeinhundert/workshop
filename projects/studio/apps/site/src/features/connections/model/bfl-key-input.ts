import { Function, Option, Redacted, Result, Schema } from 'effect';

import { ConnectionKeySchema } from '#src/features/connections/model/connection-request.ts';
import { INVALID_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { checkMessage } from '#src/shared/model/check-message.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Decodes a key's text by {@link ConnectionKeySchema}, without the text in any failure.
 */
const decodeKey = Schema.decodeUnknownOption(ConnectionKeySchema);

/**
 * Why a key's text is refused, in the words its key field shows.
 */
const keyRefusal = checkMessage(ConnectionKeySchema, INVALID_KEY_NOTICE);

/**
 * Validates a submitted BFL key by {@link ConnectionKeySchema}, the rule the key field checks too, and returns it
 * trimmed, still redacted, or refuses it with the message its key field shows, so stray whitespace from pasting never
 * reaches the provider and the key never reaches a log.
 */
export const requireBflKey = (key: Redacted.Redacted): Result.Result<Redacted.Redacted, ValidationError> => {
  const text = Redacted.value(key);

  return Option.match(decodeKey(text), {
    onNone: () => {
      return Result.fail(
        ValidationError.make({
          message: Option.getOrElse(keyRefusal(text), Function.constant(INVALID_KEY_NOTICE)),
        }),
      );
    },
    onSome: (trimmed) => {
      return Result.succeed(Redacted.make(trimmed));
    },
  });
};
