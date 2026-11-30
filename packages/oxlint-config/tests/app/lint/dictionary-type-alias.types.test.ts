import { describe, expectTypeOf, it } from '@effect/vitest';
import { Record } from 'effect';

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
 * A dictionary declared as an interface.
 */
const fromInterface: DictionaryFromInterface = {
  key: 1,
};

/**
 * A dictionary declared as the mapped type alias.
 */
const fromAlias: DictionaryFromAlias = {
  key: 1,
};

describe('the dictionary forms the Effect Record functions accept', () => {
  it('rejects an interface with an index signature in the functions keyed by `string | symbol`', () => {
    // @ts-expect-error `Record.get` constrains its key to `string | symbol`, and the interface has no `symbol` index signature.
    const read = Record.get(fromInterface, 'key');
    // @ts-expect-error `Record.keys` constrains its key to `string | symbol` as well.
    const keys = Record.keys(fromInterface);

    expectTypeOf(read).not.toBeNever();
    expectTypeOf(keys).not.toBeNever();
  });

  it('accepts an interface with an index signature in the functions keyed by `string`', () => {
    expectTypeOf(Record.map(fromInterface, String)).not.toBeNever();
    expectTypeOf(Record.values(fromInterface)).not.toBeNever();
  });

  it('accepts the mapped type alias in the keyed functions', () => {
    expectTypeOf(Record.get(fromAlias, 'key')).not.toBeNever();
    expectTypeOf(Record.keys(fromAlias)).not.toBeNever();
  });
});
