import { Function, Option, Predicate, Record } from 'effect';

/**
 * A field to spread into an object: the key with the value when it is present, nothing when it is absent, as an
 * optional key under `exactOptionalPropertyTypes` takes it.
 */
export const optionalField = <Key extends string, Value>(key: Key, value: Option.Option<Value>): Partial<{ readonly [Property in Key]: Value }> => {
  return Option.match(value, {
    onNone: Function.constant({}),
    onSome: (present) => {
      return Record.singleton(key, present);
    },
  });
};

/**
 * A field to spread into an object: the key with the record when it holds an entry, nothing when it is empty.
 */
export const nonEmptyField = <Key extends string, Value>(key: Key, record: { readonly [key: string]: Value }) => {
  return optionalField(key, Option.liftPredicate(record, Predicate.not(Record.isEmptyReadonlyRecord)));
};
