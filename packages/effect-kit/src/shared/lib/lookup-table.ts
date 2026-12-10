import { Array, Option, pipe, Pipeable, Predicate, Record, Schema, Struct, Tuple } from 'effect';

/**
 * The keys of a table's entries, which are strings.
 */
type KeyOf<Table> = keyof Table & string;

/**
 * A record of any string keys, which carries no required key.
 */
type OpenRecord = {
  readonly [Key in string]: number;
};

/**
 * A record of every key of `Key`, each required when `Key` is a literal.
 */
type KeyedRecord<Key extends string> = {
  readonly [Name in Key]: number;
};

/**
 * The members of a key type that are patterns and not literals (`string`, `` `a${string}` ``): a record of one has no
 * required key, so an object with a string index signature is assignable to it.
 */
type PatternKeys<Key> = Key extends unknown ? (OpenRecord extends KeyedRecord<Key & string> ? Key : never) : never;

/**
 * What entries must satisfy to hold a total `get`: a non-empty closed set of string literal keys. A string index
 * signature, a template-literal pattern key, which no key is missing from, no key at all, an optional key, which an
 * object may lack, and a number or symbol key, which `Object.keys` reads back as a string, make this `never`.
 */
type ClosedKeys<Held> = keyof Held extends never ? never : keyof Held extends string ? (PatternKeys<keyof Held> extends never ? (Held extends Required<Held> ? unknown : never) : never) : never;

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
 * that need the keys in order. A failed decoding reports the keys (`Expected "error" | "weight"`), but it has no JSON
 * Schema: Effect exports an opaque declaration without a structural codec as an unconstrained schema (`{}`), and the
 * `toCodecJson` annotation that would give it one needs `Schema.Literals` of the run-time keys, a widened array, which
 * Effect documents as unsupported.
 */
export interface LookupTable<Table> extends Pipeable.Pipeable {
  readonly entries: Table;
  /**
   * The value of a key of the table, typed by that key: total, since the key is one the table holds.
   */
  readonly get: <Key extends KeyOf<Table>>(key: Key) => Table[Key];
  /**
   * Whether an input is a key of the table, as a refinement to the table's keys (`Schema.is` of `keys`), usable as a
   * callback (`Array.filter(names, TABLE.isKey)`).
   */
  readonly isKey: Predicate.Refinement<unknown, KeyOf<Table>>;
  /**
   * The schema of the table's keys, for boundaries. Do not use it in a schema that is exported as JSON Schema.
   */
  readonly keys: Schema.Codec<KeyOf<Table>>;
  /**
   * The value of an input that may be a key of the table: `Option.some` of it for a key, `Option.none` for any other
   * string, including an inherited name such as `toString`.
   */
  readonly lookup: (input: string) => Option.Option<Table[KeyOf<Table>]>;
  /**
   * The table's entries as key and value pairs, in the order the table was made, each value typed by the table's value
   * type: the way to walk every entry, as `Record.toEntries` does for a plain record.
   */
  readonly toEntries: () => readonly (readonly [keyof Table & string, Table[keyof Table & string]])[];
}

/**
 * The table of an entries object, which `Pipeable.Class` makes pipeable. Its readers are arrow fields, bound to the
 * table, so each can be passed as a callback.
 */
class Table<Held extends object> extends Pipeable.Class implements LookupTable<Held> {
  readonly entries: Held;
  readonly isKey: Predicate.Refinement<unknown, KeyOf<Held>>;
  readonly keys: Schema.Codec<KeyOf<Held>>;

  /**
   * Holds the entries and the schema of their keys, and the refinement to those keys.
   */
  constructor(entries: Held, keys: Schema.Codec<KeyOf<Held>>) {
    super();
    this.entries = entries;
    this.keys = keys;
    this.isKey = Schema.is(keys);
  }

  /**
   * The value of a key of the table.
   */
  readonly get = <Key extends KeyOf<Held>>(key: Key): Held[Key] => {
    return this.entries[key];
  };

  /**
   * The value of an input that may be a key of the table, or none.
   */
  readonly lookup = (input: string): Option.Option<Held[KeyOf<Held>]> => {
    return Option.map(Option.liftPredicate(input, this.isKey), (key) => {
      return this.entries[key];
    });
  };

  /**
   * The table's entries as key and value pairs, in the order the table was made.
   */
  readonly toEntries = (): readonly (readonly [keyof Held & string, Held[keyof Held & string]])[] => {
    return Array.map(Struct.keys(this.entries), (key) => {
      return Tuple.make(key, this.entries[key]);
    });
  };
}

/**
 * Makes a table of entries, frozen at the top level (`Object.freeze` is shallow; the types are readonly all the way
 * down). Without type arguments it infers every key and value as a literal (`const` inference, so nested values have
 * readonly literal types). With type arguments the entries are checked exhaustively without `satisfies`: a missing key,
 * an extra key and a wrong value are type errors. `make<Key, Value>({ … })` takes the keys of `Key`, each a `Value`;
 * `make<Entries>({ … })` takes an entries type, for a table whose value type differs by key. An empty table, a string
 * index signature, a template-literal key, a number key or a symbol key is rejected, since `get` would not be total.
 */
function make<const Held extends object>(entries: ClosedKeys<Held> & Held): LookupTable<Held>;
function make<Key extends string, Value>(entries: ClosedKeys<EntriesOf<Key, Value>> & EntriesOf<Key, Value>): LookupTable<EntriesOf<Key, Value>>;
/**
 * The implementation of both overloads, which hold the same entries by their keys.
 */
function make<Value>(entries: EntriesOf<string, Value>): LookupTable<EntriesOf<string, Value>> {
  // `Schema.Literals` documents widened arrays as unsupported, so the key set of a run-time object is a `declare` with
  // a membership guard, typed as the `Codec` of the keys, which is all `keys` promises. Effect documents `expected` for
  // filter failures; that a declaration's type failure reads it too is Effect 4.1.6's implementation
  // (`Declaration.getExpected`), which the test of the decoding message guards.
  return new Table(
    Object.freeze(entries),
    Schema.declare(
      (input): input is string => {
        return Predicate.isString(input) && Record.has(entries, input);
      },
      {
        expected: pipe(
          Record.keys(entries),
          Array.map((key) => {
            return `"${key}"`;
          }),
          Array.join(' | '),
        ),
      },
    ),
  );
}

/**
 * The module of static tables read by a key that is not a literal: `make` a table once, then read it through the table
 * itself, `table.get(key)` for a key it has, `table.lookup(input)` for any string, `table.isKey(input)` to narrow a
 * string to its keys and `table.toEntries()` to walk every entry. `Record.get` infers its key type from the record, so
 * it takes no `string` for a table with exact keys; this does. Keys are string literals: a table keyed by a number
 * union (`0 | 4 | 6`) is refused, with a type error that does not say why. Key a numeric code by its string
 * (`'0' | '4' | '6'`) and read it with `String(code)`.
 */
export const LookupTable = {
  make,
};
