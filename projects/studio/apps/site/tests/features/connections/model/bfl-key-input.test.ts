import { assert, describe, it } from '@effect/vitest';
import { Function, Option, pipe, Redacted, Result, Schema, String } from 'effect';

import { requireBflKey } from '#src/features/connections/model/bfl-key-input.ts';
import { ConnectionKeySchema, LONG_KEY_MESSAGE, MAX_KEY_LENGTH, MIN_KEY_LENGTH, SHORT_KEY_MESSAGE } from '#src/features/connections/model/connection-request.ts';

/**
 * The message the Worker refuses a key's text with, or none for a key it accepts.
 */
const refusalOf = (text: string) => {
  return pipe(
    requireBflKey(Redacted.make(text)),
    Result.match({
      onFailure: (failure) => {
        return failure.message;
      },
      onSuccess: Function.constant(''),
    }),
  );
};

describe('BFL key input', () => {
  it.prop(
    'accepts every key the key schema describes, and keeps it as typed',
    {
      key: ConnectionKeySchema,
    },
    ({ key }) => {
      return Redacted.make(key).pipe(requireBflKey, Result.map(Redacted.value), Result.getSuccess, Option.contains(key));
    },
  );

  it.prop(
    'refuses a key shorter than the bound once trimmed with the message its field shows, however a paste pads it',
    {
      key: Schema.Trimmed.check(Schema.isMaxLength(MIN_KEY_LENGTH - 1)),
      padding: Schema.Literals(['', ' ', '   ', '\n', '\t ']),
    },
    ({ key, padding }) => {
      return refusalOf(pipe(padding, String.concat(key), String.concat(padding))) === SHORT_KEY_MESSAGE;
    },
  );

  it('refuses a key longer than the bound with the message its field shows', () => {
    assert.strictEqual(refusalOf(pipe('k', String.repeat(MAX_KEY_LENGTH + 1))), LONG_KEY_MESSAGE);
  });

  it('trims the whitespace a paste brings along', () => {
    const key = pipe('k', String.repeat(MIN_KEY_LENGTH));

    assert.deepStrictEqual(Result.map(requireBflKey(Redacted.make(`  ${key}\n`)), Redacted.value), Result.succeed(key));
  });
});
