import { Array, Effect, Option, Schema, SchemaGetter } from 'effect';

import { IsExact } from '#src/shared/model/is-exact.ts';

/**
 * A key of a stored document that may be missing or hold something else than expected: what cannot be read is absent.
 * The documents are written by hand and by sessions, and one faulty field must not take the rest of it away.
 */
export const readableKey = <Value, Encoded>(schema: Schema.Codec<Value, Encoded>) => {
  return Schema.OptionFromOptionalKey(schema).pipe(
    Schema.catchDecoding((issue) => {
      return Effect.flatMap(IsExact, (isExact) => {
        if (isExact) {
          return Effect.fail(issue);
        }

        return Effect.succeedSome(Option.none<Value>());
      });
    }),
  );
};

/**
 * The items of a list that can be read. What is no list has none.
 */
const itemsIn = <Value, Encoded>(item: Schema.Codec<Value, Encoded>) => {
  const readItem = Schema.decodeUnknownOption(item);

  return SchemaGetter.transform<readonly Value[], unknown>((stored) => {
    if (!Array.isArray(stored)) {
      return [];
    }

    return Array.getSomes(
      Array.map(stored, (entry) => {
        return readItem(entry);
      }),
    );
  });
};

/**
 * All items of a list, or what is wrong with one of them.
 */
const everyItem = <Value, Encoded>(item: Schema.Codec<Value, Encoded>) => {
  const readItems = Schema.decodeUnknownEffect(Schema.Array(item));

  return SchemaGetter.transformEffect<readonly Value[], unknown>((stored, options) => {
    return Effect.mapError(readItems(stored, options), ({ issue }) => {
      return issue;
    });
  });
};

/**
 * A list of a stored document without the items that cannot be read. A missing one is empty, and so is what is no list.
 */
export const readableItems = <Value, Encoded>(item: Schema.Codec<Value, Encoded>) => {
  const patient = itemsIn(item);
  const exact = everyItem(item);

  return Schema.Unknown.pipe(
    Schema.decodeTo(Schema.Array(Schema.toType(item)), {
      decode: SchemaGetter.transformOptionalEffect((stored, options) => {
        return Effect.flatMap(IsExact, (isExact) => {
          return SchemaGetter.run(isExact ? exact : patient, stored, options);
        });
      }),
      encode: SchemaGetter.passthrough({
        strict: false,
      }),
    }),
    Schema.withDecodingDefaultKey(Effect.succeed([])),
  );
};
