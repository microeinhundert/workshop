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
 * Entries of one key, a count.
 */
interface Counted {
  readonly count: number;
}

/**
 * Entries of two keys with values of two types.
 */
interface Labelled extends Counted {
  readonly label: string;
}

/**
 * Entries with an optional key, which an object may lack.
 */
interface OptionalKeyed {
  readonly label: string;
  readonly maybe?: number;
}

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

  describe('toEntries', () => {
    it('lists every entry as a key and value pair, in the order the table was made', () => {
      assert.deepStrictEqual(LookupTable.toEntries(TONES), [
        ['error', 'red'],
        ['weight', 3],
      ]);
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

    it.effect('rejects a string that is no key with an invalid-type issue naming the keys', () => {
      return Effect.gen(function* () {
        const failure = yield* Schema.decodeUnknownEffect(TONES.keys)('info').pipe(Effect.flip);

        assert.strictEqual(failure.issue._tag, 'InvalidType');
        assert.strictEqual(failure.message, 'Expected "error" | "weight"');
      });
    });

    it('exports no JSON Schema constraint, since a declaration has none', () => {
      assert.deepStrictEqual(Schema.toJsonSchemaDocument(TONES.keys).schema, {});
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
      const missing = LookupTable.make<'first' | 'second', string>({
        first: 'x',
      });

      const extra = LookupTable.make<'first' | 'second', string>({
        first: 'x',
        second: 'y',
        // @ts-expect-error The key `third` is not a key of the table.
        third: 'z',
      });

      const wrong = LookupTable.make<'first' | 'second', string>({
        first: 'x',
        // @ts-expect-error The value of `second` is no string.
        second: 1,
      });

      assert.isFalse(LookupTable.isKey(missing)('second'));
      assert.isTrue(LookupTable.isKey(extra)('third'));
      assert.isTrue(LookupTable.isKey(wrong)('second'));
    });

    it('rejects a table with a string index signature', () => {
      assert.isFunction(makeWide);
    });

    it('rejects a number key, which `Object.keys` reads back as a string', () => {
      // @ts-expect-error The key `1` would be read as `'1'`.
      const table = LookupTable.make({
        1: 'x',
      });

      assert.isTrue(LookupTable.isKey(table)('1'));
    });

    it('rejects a template-literal key, which is a pattern and not a key', () => {
      // @ts-expect-error The key type `a${string}` is open.
      const pairs = LookupTable.make<`a${string}`, number>({
        a1: 1,
      });

      // @ts-expect-error The key type `a${string}` is open.
      const entries = LookupTable.make<{ readonly [Name in `a${string}`]: number }>({
        a1: 1,
      });

      assert.isTrue(LookupTable.isKey(pairs)('a1'));
      assert.isTrue(LookupTable.isKey(entries)('a1'));
    });

    it('rejects an optional key, which an object may lack', () => {
      // @ts-expect-error The key `maybe` is optional, so `get` of it may be undefined.
      const table = LookupTable.make<OptionalKeyed>({
        label: 'x',
      });

      assert.isFalse(LookupTable.isKey(table)('maybe'));
    });

    it('rejects a table with no key', () => {
      // @ts-expect-error An empty table has no key to get.
      const table = LookupTable.make({});

      assert.isFalse(LookupTable.isKey(table)('toString'));
    });

    it('types each key of an entries type with its own value type', () => {
      const table = LookupTable.make<Labelled>({
        count: 1,
        label: 'x',
      });

      const extra = LookupTable.make<Counted>({
        count: 1,
        // @ts-expect-error The key `extra` is not a key of the entries type.
        extra: 2,
      });

      // @ts-expect-error The key `label` is missing.
      const missing = LookupTable.make<Labelled>({
        count: 1,
      });

      expectTypeOf(LookupTable.get(table, 'count')).toEqualTypeOf<number>();
      expectTypeOf(LookupTable.get(table, 'label')).toEqualTypeOf<string>();
      assert.isTrue(LookupTable.isKey(extra)('extra'));
      assert.isFalse(LookupTable.isKey(missing)('label'));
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
