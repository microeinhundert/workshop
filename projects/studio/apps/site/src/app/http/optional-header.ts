import { Option, Record, Tuple } from 'effect';

/**
 * A response header that is present only when its value is: the header as a record of one entry, or of none.
 */
export const optionalHeader = (name: string, value: Option.Option<string>) => {
  const entries = Option.toArray(
    Option.map(value, (present) => {
      return Tuple.make(name, present);
    }),
  );

  return Record.fromEntries(entries);
};
