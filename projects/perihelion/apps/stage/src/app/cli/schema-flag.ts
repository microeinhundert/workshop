import { Effect, Schema } from 'effect';
import { CliError, Flag } from 'effect/cli';

/**
 * The flag of the given kind and name (`Flag.Finite`, `'dimmer'`), its value decoded with the schema. A value the
 * schema refuses fails as every refused flag does, with `InvalidValue` naming the flag and the value, and reads to a
 * person in the schema's own words: `Invalid value for flag --dimmer: "2". Expected 0 to 1`, where `Flag.withSchema`
 * would put `Expected: Schema validation failed:` before them.
 */
export const schemaFlag = <Value, Parsed>(kind: (name: string) => Flag.Flag<Parsed>, name: string, schema: Schema.Codec<Value, Parsed>) => {
  const decode = Schema.decodeEffect(schema);

  return kind(name).pipe(
    Flag.mapEffect((parsed) => {
      return decode(parsed).pipe(
        Effect.mapError((error) => {
          return CliError.InvalidValue.make({
            expected: error.message,
            kind: 'flag',
            option: name,
            value: globalThis.String(parsed),
          });
        }),
      );
    }),
  );
};
