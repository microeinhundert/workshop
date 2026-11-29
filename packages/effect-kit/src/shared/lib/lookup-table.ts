import { Function, Option, Pipeable, Record, Schema } from 'effect';

/**
 * The keys of a table's entries, which are strings.
 */
type KeyOf<Table> = Extract<keyof Table, string>;

/**
 * What entries must satisfy to hold a total `get`: a closed set of string keys. A string index signature, which no
 * key is missing from, and a number or symbol key, which `Object.keys` reads back as a string, make this `never`.
 */
type ClosedKeys<Held> = string extends keyof Held ? never : keyof Held extends string ? unknown : never;

/**
 * The entries of a table made with type arguments: every key of `Key`, each with a `Value`.
 */
type EntriesOf<Key extends string, Value> = {
  readonly [Name in Key]: Value;
};

/**
 * A static table read by a key that is not a literal. It keeps the exact keys and the value type of each key of its
 * entries, and carries a schema of its keys for boundaries. The schema is built from the keys at runtime, so its type
 * is the union of the keys and not a tuple: use it to decode and to narrow (`Schema.is`), not to derive other schemas
 * that need the keys in order.
 */
export interface LookupTable<Table> extends Pipeable.Pipeable {
  readonly entries: Table;
  readonly keys: Schema.Codec<KeyOf<Table>>;
}

/**
 * The table of an entries object, which `Pipeable.Class` makes pipeable.
 */
class Table<Held> extends Pipeable.Class implements LookupTable<Held> {
  readonly entries: Held;
  readonly keys: Schema.Codec<KeyOf<Held>>;

  /**
   * Holds the entries and the schema of their keys.
   */
  constructor(entries: Held, keys: Schema.Codec<KeyOf<Held>>) {
    super();
    this.entries = entries;
    this.keys = keys;
  }
}

/**
 * Makes a table of entries, frozen. Without type arguments it infers every key and value as a literal (`const`
 * inference, so nested values are readonly literals too). With type arguments, `make<Key, Value>({ … })`, the entries
 * must have exactly the keys of `Key`, each a `Value`: a missing key, an extra key and a wrong value are type errors,
 * which is how a table is made exhaustive without `satisfies`. A string index signature, a number key or a symbol key
 * is rejected, since `get` would not be total.
 */
function make<const Held extends object>(entries: ClosedKeys<Held> & Held): LookupTable<Held>;
function make<Key extends string, Value>(entries: ClosedKeys<EntriesOf<Key, Value>> & EntriesOf<Key, Value>): LookupTable<EntriesOf<Key, Value>>;
/**
 * The implementation of both overloads, which hold the same entries by their keys.
 */
function make<Value>(entries: EntriesOf<string, Value>): LookupTable<EntriesOf<string, Value>> {
  return new Table(Object.freeze(entries), Schema.Literals(Record.keys(entries)));
}

/**
 * Whether an input is a key of the table, as a refinement to the table's keys.
 */
const isKey = <Held>(table: LookupTable<Held>) => {
  return Schema.is(table.keys);
};

/**
 * The value of a key of the table, typed by that key, in data-first and data-last form.
 */
const get: {
  <Key extends string>(key: Key): <Held extends { readonly [Name in Key]: unknown }>(table: LookupTable<Held>) => Held[Key];
  <Held, Key extends KeyOf<Held>>(table: LookupTable<Held>, key: Key): Held[Key];
} = Function.dual(2, <Held, Key extends KeyOf<Held>>(table: LookupTable<Held>, key: Key): Held[Key] => {
  return table.entries[key];
});

/**
 * The value of an input that may be a key of the table: `Option.some` of it for a key, `Option.none` for any other
 * string, in data-first and data-last form.
 */
const lookup: {
  (input: string): <Held>(table: LookupTable<Held>) => Option.Option<Held[KeyOf<Held>]>;
  <Held>(table: LookupTable<Held>, input: string): Option.Option<Held[KeyOf<Held>]>;
} = Function.dual(2, <Held>(table: LookupTable<Held>, input: string): Option.Option<Held[KeyOf<Held>]> => {
  return Option.map(Option.liftPredicate(input, isKey(table)), (key) => {
    return table.entries[key];
  });
});

/**
 * The module of static tables read by a key that is not a literal: `make` a table once, then read it with `get` for a
 * key it has, `lookup` for any string, and `isKey` to narrow a string to its keys. `Record.get` infers its key type from
 * the record, so it takes no `string` for a table with exact keys; this does.
 */
export const LookupTable = {
  get,
  isKey,
  lookup,
  make,
};
