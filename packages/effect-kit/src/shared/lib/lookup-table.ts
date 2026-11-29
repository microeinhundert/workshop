import { Function, Option, Pipeable, Record, Schema } from 'effect';

/**
 * The entries a table takes: an object whose keys are the table's keys.
 */
type Entries<Value> = {
  readonly [Key in string]: Value;
};

/**
 * The keys of a table's entries.
 */
type KeyOf<Table> = Extract<keyof Table, string>;

/**
 * A static table read by a key that is not a literal. It keeps the exact keys and the value type of each key of its
 * entries, and carries a schema of its keys for boundaries.
 */
export interface LookupTable<Table> extends Pipeable.Pipeable {
  readonly entries: Table;
  readonly keys: Schema.Literals<readonly KeyOf<Table>[]>;
}

/**
 * The table of an entries object, which `Pipeable.Mixin` makes pipeable.
 */
class Table<Held> extends Pipeable.Mixin(Object) implements LookupTable<Held> {
  readonly entries: Held;
  readonly keys: Schema.Literals<readonly KeyOf<Held>[]>;

  /**
   * Holds the entries and the schema of their keys.
   */
  constructor(entries: Held, keys: Schema.Literals<readonly KeyOf<Held>[]>) {
    super();
    this.entries = entries;
    this.keys = keys;
  }
}

/**
 * Makes a table of entries, frozen, with exactly their keys and the value type of each.
 */
const make = <Value, const Held extends Entries<Value>>(entries: Held): LookupTable<Held> => {
  return new Table(Object.freeze(entries), Schema.Literals(Record.keys<KeyOf<Held>, Value>(entries)));
};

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
  <Held, Key extends KeyOf<Held>>(key: Key): (table: LookupTable<Held>) => Held[Key];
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
