import { describe, expectTypeOf, it } from '@effect/vitest';
import type { Record } from 'effect';

/**
 * The dictionary forms under test. The interface is declared in a global declaration, where
 * `studio/dictionary-type-alias` leaves it alone.
 */
declare global {
  /**
   * A dictionary written as an interface with an index signature.
   */
  interface DictionaryFromInterface {
    readonly [key: string]: number;
  }

  /**
   * The same dictionary written as the mapped type alias the rule asks for.
   */
  type DictionaryFromAlias = { readonly [Key in string]: number };
}

/**
 * What the keyed `Record` functions (`get`, `has`, `keys`, …) take, read off `Record.keys`: their key is
 * `K extends string | symbol`.
 */
type KeyedRecord = Parameters<typeof Record.keys>[0];

/**
 * What the other `Record` functions (`map`, `values`, `collect`, …) take, read off `Record.values`: their key is
 * `K extends string`.
 */
type StringRecord = Parameters<typeof Record.values>[0];

describe('the dictionary forms the Effect Record functions accept', () => {
  it('keeps an interface with an index signature out of the functions keyed by `string | symbol`', () => {
    expectTypeOf<DictionaryFromInterface>().not.toExtend<KeyedRecord>();
  });

  it('lets an interface with an index signature into the functions keyed by `string`', () => {
    expectTypeOf<DictionaryFromInterface>().toExtend<StringRecord>();
  });

  it('lets the mapped type alias into the keyed functions', () => {
    expectTypeOf<DictionaryFromAlias>().toExtend<KeyedRecord>();
  });
});
