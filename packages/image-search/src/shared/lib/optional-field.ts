import { Function, Option, Record } from 'effect';

/**
 * A value as a one-field record, or an empty record when there is none, to spread into an object whose field may be
 * left out.
 */
export const optionalField = <Name extends string, Value>(name: Name, value: Option.Option<Value>): { readonly [Key in Name]?: Value } => {
  return Option.match(value, {
    onNone: Function.constant({}),
    onSome: (present) => {
      return Record.singleton(name, present);
    },
  });
};
