import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema } from 'effect';

import { DigitsNumberSchema } from '#src/shared/lib/digits-number.ts';

/**
 * Reads a number from text.
 */
const decode = Schema.decodeOption(DigitsNumberSchema);

/**
 * Texts that `Number()` reads as a number, rounds or reads as 0, and that are not digits alone or not exact.
 */
const REFUSED = ['', ' ', ' 1 ', '0x1', '0b1', '1e3', '1.', '1.5', '-1', '+1', '1_000', 'NaN', 'Infinity', '9007199254740993'];

describe('DigitsNumberSchema', () => {
  it.each([
    {
      number: 0,
      text: '0',
    },
    {
      number: 42,
      text: '42',
    },
    {
      number: 7,
      text: '007',
    },
    {
      number: 9_007_199_254_740_991,
      text: '9007199254740991',
    },
  ])('reads "$text" as $number', ({ number, text }) => {
    assert.deepStrictEqual(decode(text), Option.some(number));
  });

  it('refuses every other text', () => {
    const read = Array.filter(REFUSED, (text) => {
      return Option.isSome(decode(text));
    });

    assert.deepStrictEqual(read, []);
  });

  it.effect('writes a number back as its digits', () => {
    return Effect.gen(function* () {
      const text = yield* Schema.encodeEffect(DigitsNumberSchema)(42);

      assert.strictEqual(text, '42');
    });
  });
});
