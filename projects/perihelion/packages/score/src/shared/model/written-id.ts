import { Schema } from 'effect';

/**
 * What a part of a Score is known by. It has no capitals, since the Stage's names do not tell them apart.
 */
export const WrittenId = Schema.String.check(
  Schema.isPattern(/^[\da-z-]{1,64}$/u, {
    expected: '1 to 64 small letters, digits and -',
  }),
);
