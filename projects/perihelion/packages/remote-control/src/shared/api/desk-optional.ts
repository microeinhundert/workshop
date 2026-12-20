import { Option, Schema, SchemaTransformation } from 'effect';

/**
 * The object an optional field is written in, its one key renamed to the field's name on the wire.
 */
interface Repeated<Value> {
  readonly value?: Value;
}

/**
 * A `TOptional` field of the stage's commands as Remote Control reads it, an object that repeats the field's name
 * (`{"Dimmer": {"Dimmer": 1}}`), decoded to a plain optional field: a value left out is written as no field at all,
 * and an echo's empty object (`{"Dimmer": {}}`) is read as a value left out. A bare value (`{"Dimmer": 1}`), which the
 * stage reads as nothing, is never written and is refused when read.
 */
export const deskOptional = <const Name extends string, Value, Encoded>(name: Name, schema: Schema.Codec<Value, Encoded>) => {
  const repeated = Schema.Struct({
    value: Schema.optionalKey(schema),
  }).pipe(
    Schema.encodeKeys({
      value: name,
    }),
  );

  return Schema.optionalKey(repeated).pipe(
    Schema.decodeTo(
      Schema.optionalKey(Schema.toType(schema)),
      SchemaTransformation.transformOptional<Value, Repeated<Value>>({
        decode: Option.flatMap((written) => {
          return Option.fromUndefinedOr(written.value);
        }),
        encode: Option.map((value) => {
          return {
            value,
          };
        }),
      }),
    ),
  );
};
