import { Array, Effect, Function, Option, Schema, SchemaGetter } from 'effect';

/**
 * A key of a stored document that may be missing or hold something else than expected: what cannot be read is absent.
 * The documents are written by hand and by sessions, and one faulty field must not take the rest of it away.
 */
export const readableKey = <Value, Encoded>(schema: Schema.Codec<Value, Encoded>) => {
  return Schema.OptionFromOptionalKey(schema).pipe(Schema.catchDecoding(Function.constant(Effect.succeedSome(Option.none<Value>()))));
};

/**
 * A list of a stored document without the items that cannot be read. A missing one is empty, and so is what is no list.
 */
export const readableItems = <Value, Encoded>(item: Schema.Codec<Value, Encoded>) => {
  const readItem = Schema.decodeUnknownOption(item);

  return Schema.Unknown.pipe(
    Schema.decodeTo(Schema.Array(Schema.toType(item)), {
      decode: SchemaGetter.transform((stored) => {
        if (!Array.isArray(stored)) {
          return [];
        }

        return Array.getSomes(
          Array.map(stored, (entry) => {
            return readItem(entry);
          }),
        );
      }),
      encode: SchemaGetter.passthrough({
        strict: false,
      }),
    }),
    Schema.withDecodingDefaultKey(Effect.succeed([])),
  );
};
