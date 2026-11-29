import { Record } from 'effect';

/**
 * The tables `isKeyOf` takes: objects whose values share one type.
 */
type Table<Value> = {
  readonly [Key in string]: Value;
};

/**
 * Guard that narrows a string to the keys of a table, for a lookup in a table whose keys are exact:
 * `Option.map(Option.liftPredicate(key, isKeyOf(TABLE)), (known) => TABLE[known])`. `Record.get` infers its key type
 * from the record, so it takes no `string` for such a table.
 */
export const isKeyOf = <Value, const Keyed extends Table<Value>>(table: Keyed) => {
  return (key: string): key is Extract<keyof Keyed, string> => {
    return Record.has<string, Value>(table, key);
  };
};
