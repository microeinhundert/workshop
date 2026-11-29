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

describe('LookupTable', () => {
  describe('make', () => {
    it('freezes the entries it holds', () => {
      assert.isTrue(Object.isFrozen(TONES.entries));
    });

    it('is pipeable', () => {
      assert.strictEqual(pipe(TONES, LookupTable.get('error')), 'red');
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
