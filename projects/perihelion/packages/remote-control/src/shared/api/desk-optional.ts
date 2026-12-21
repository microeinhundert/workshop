import { Array, Function, Option, pipe, Record, Schema, SchemaTransformation } from 'effect';

/**
 * The object an optional field is written in, its one key renamed to the field's name on the wire.
 */
interface Repeated<Value> {
  readonly value?: Value;
}

/**
 * Whether the object an optional field is written in holds no key but the field's name, or which other key it holds.
 */
const onlyKeyRefusal = (name: string) => {
  return (written: Schema.JsonObject) => {
    return pipe(
      Record.keys<string, Schema.Json>(written),
      Array.findFirst((key) => {
        return key !== name;
      }),
      Option.match({
        onNone: Function.constTrue,
        onSome: (key) => {
          return {
            issue: `the stage reads only ${name} here, so it would take the field as left out`,
            path: [key],
          };
        },
      }),
    );
  };
};

/**
 * The object an optional field is written in, its value under the field's name, refused where it holds another key
 * (`{"Dimmer": {"dimmer": 1}}`), which the stage reads as a value left out. Effect takes `onExcessProperty` as an
 * option of the whole decoding and not of one schema, and a struct drops a key it does not declare before its checks
 * run, so the object keeps every other key as JSON (the rest record) for the check to see. The field's value is read
 * here as written and decoded after: the rest record reads the field's key too, and its copy would replace a decoded
 * value.
 */
const writtenUnder = <Value, Encoded>(name: string, schema: Schema.Codec<Value, Encoded>) => {
  const repeated = Schema.Struct({
    value: Schema.optionalKey(schema),
  }).pipe(
    Schema.encodeKeys({
      value: name,
    }),
  );

  return Schema.StructWithRest(Schema.Struct(Record.singleton(name, Schema.optionalKey(Schema.toEncoded(schema)))), [Schema.JsonObject])
    .check(Schema.makeFilter(onlyKeyRefusal(name)))
    .pipe(
      Schema.decodeTo(
        repeated,
        SchemaTransformation.passthrough({
          strict: false,
        }),
      ),
    );
};

/**
 * A `TOptional` field of the stage's commands as Remote Control reads it, an object that repeats the field's name
 * (`{"Dimmer": {"Dimmer": 1}}`), decoded to a plain optional field: a value left out is written as no field at all,
 * and an echo's empty object (`{"Dimmer": {}}`) is read as a value left out. A bare value (`{"Dimmer": 1}`) and an
 * object with a key but the field's name, which the stage reads as nothing, are never written and are refused when
 * read.
 */
export const deskOptional = <Value, Encoded>(name: string, schema: Schema.Codec<Value, Encoded>) => {
  return Schema.optionalKey(writtenUnder(name, schema)).pipe(
    Schema.decodeTo(
      Schema.optionalKey(Schema.toType(schema)),
      SchemaTransformation.transformOptional<Value, Repeated<Value>>({
        decode: Option.flatMap((value) => {
          return Option.fromUndefinedOr(value.value);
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
