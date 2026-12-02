import { assert, describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';

import { checkMessage } from '#src/shared/model/check-message.ts';

/**
 * A nickname: text of three to eight characters, each bound stating its message.
 */
const NicknameSchema = Schema.String.check(
  Schema.isMinLength(3, {
    message: 'Use at least 3 characters.',
  }),
  Schema.isMaxLength(8, {
    message: 'Use at most 8 characters.',
  }),
);

/**
 * Why a nickname is refused, with the fallback for a failure no check states.
 */
const nicknameRefusal = checkMessage(NicknameSchema, 'Enter a nickname.');

describe('Check message', () => {
  it('finds no refusal for a value the schema decodes', () => {
    assert.deepStrictEqual(nicknameRefusal('Ada'), Option.none());
  });

  it('states the message of the check that failed', () => {
    assert.deepStrictEqual([nicknameRefusal('Al'), nicknameRefusal('Augustina')], [Option.some('Use at least 3 characters.'), Option.some('Use at most 8 characters.')]);
  });

  it('falls back for a failure no check states, without showing the input', () => {
    const integerRefusal = checkMessage(Schema.FiniteFromString.check(Schema.isInt()), 'Enter a whole number.');

    assert.deepStrictEqual([integerRefusal('secret-text'), integerRefusal('2.5')], [Option.some('Enter a whole number.'), Option.some('Enter a whole number.')]);
  });
});
