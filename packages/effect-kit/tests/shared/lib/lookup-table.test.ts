import { assert, describe, expectTypeOf, it } from '@effect/vitest';
import { Effect, Option, pipe, Schema } from 'effect';

import { LookupTable } from '#src/shared/lib/lookup-table.ts';

/**
 * A table of two keys with values of two types.
 */
const TONES = LookupTable.make({
  error: 'red',
  weight: 3,
});

/**
 * A table made of a record with a string index signature, which a `get` by key could not total.
 */
const makeWide = (wide: { readonly [name: string]: number }) => {
  // @ts-expect-error The key set is open, so `get` would not be total.
  return LookupTable.make(wide);
};

describe('LookupTable', () => {
  describe('make', () => {
    it('freezes the entries it holds', () => {
      assert.isTrue(Object.isFrozen(TONES.entries));
    });

    it('is pipeable through its own pipe method', () => {
      assert.strictEqual(TONES.pipe(LookupTable.get('error')), 'red');
    });
  });

  describe('get', () => {
    it('reads the value of a key, data-first', () => {
      assert.strictEqual(LookupTable.get(TONES, 'weight'), 3);
    });

    it('reads the value of a key, data-last', () => {
      assert.strictEqual(pipe(TONES, LookupTable.get('error')), 'red');
    });
  });

  describe('lookup', () => {
    it('reads the value of a key as an Option, data-first', () => {
      assert.deepStrictEqual(LookupTable.lookup(TONES, 'error'), Option.some<3 | 'red'>('red'));
    });

    it('reads the value of a key as an Option, data-last', () => {
      assert.deepStrictEqual(pipe(TONES, LookupTable.lookup('weight')), Option.some<3 | 'red'>(3));
    });

    it('is none for a string that is no key, including an inherited name', () => {
      assert.isTrue(Option.isNone(LookupTable.lookup(TONES, 'info')));
      assert.isTrue(Option.isNone(LookupTable.lookup(TONES, 'toString')));
    });
  });

  describe('isKey', () => {
    it('is true for a key of the table', () => {
      assert.isTrue(LookupTable.isKey(TONES)('error'));
    });

    it('is false for any other string', () => {
      assert.isFalse(LookupTable.isKey(TONES)('info'));
    });
  });

  describe('keys', () => {
    it.effect('decodes a key', () => {
      return Effect.gen(function* () {
        const key = yield* Schema.decodeEffect(TONES.keys)('weight');

        assert.strictEqual(key, 'weight');
      });
    });

    it.effect('rejects a value that is no key', () => {
      return Effect.gen(function* () {
        const failure = yield* Schema.decodeUnknownEffect(TONES.keys)(42).pipe(Effect.flip);

        assert.isDefined(failure);
      });
    });
  });

  describe('types', () => {
    it('infers keys and values as literals without type arguments', () => {
      const table = LookupTable.make({
        first: 'x',
        second: 2,
        third: {
          list: [1, 'y'],
        },
      });

      expectTypeOf(LookupTable.get(table, 'first')).toEqualTypeOf<'x'>();
      expectTypeOf(LookupTable.get(table, 'second')).toEqualTypeOf<2>();
      expectTypeOf(LookupTable.get(table, 'third')).toEqualTypeOf<{
        readonly list: readonly [1, 'y'];
      }>();
      expectTypeOf(table.keys.Type).toEqualTypeOf<'first' | 'second' | 'third'>();
    });

    it('types every key with the value type of the type arguments', () => {
      const table = LookupTable.make<'first' | 'second', string>({
        first: 'x',
        second: 'y',
      });

      expectTypeOf(LookupTable.get(table, 'first')).toEqualTypeOf<string>();
      expectTypeOf(table.keys.Type).toEqualTypeOf<'first' | 'second'>();
    });

    it('rejects a missing key, an extra key and a wrong value with type arguments', () => {
      // @ts-expect-error The key `second` is missing.
      LookupTable.make<'first' | 'second', string>({
        first: 'x',
      });
      LookupTable.make<'first' | 'second', string>({
        first: 'x',
        second: 'y',
        // @ts-expect-error The key `third` is not a key of the table.
        third: 'z',
      });
      LookupTable.make<'first' | 'second', string>({
        first: 'x',
        // @ts-expect-error The value of `second` is no string.
        second: 1,
      });
      assert.isTrue(true);
    });

    it('rejects a table with a string index signature', () => {
      assert.isFunction(makeWide);
    });

    it('rejects a number key, which `Object.keys` reads back as a string', () => {
      // @ts-expect-error The key `1` would be read as `'1'`.
      LookupTable.make({
        1: 'x',
      });
      assert.isTrue(true);
    });

    it('keeps the exact keys and the value type of each key', () => {
      expectTypeOf(LookupTable.get(TONES, 'error')).toEqualTypeOf<'red'>();
      expectTypeOf(LookupTable.get(TONES, 'weight')).toEqualTypeOf<3>();
      expectTypeOf(TONES.keys.Type).toEqualTypeOf<'error' | 'weight'>();
      expectTypeOf(LookupTable.lookup(TONES, 'error')).toEqualTypeOf<Option.Option<3 | 'red'>>();
    });

    it('refines a string to the keys of the table', () => {
      expectTypeOf(LookupTable.isKey(TONES)).guards.toEqualTypeOf<'error' | 'weight'>();
    });
  });
});
