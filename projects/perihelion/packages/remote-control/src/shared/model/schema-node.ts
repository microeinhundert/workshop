import { Effect, Predicate, Result, Schema } from 'effect';

import { StageFieldUnread } from '#src/shared/model/stage-field-failures.ts';

/**
 * The words of a node, none where it names none. Every word the stage takes is a text.
 */
const Words = Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([])));

/**
 * The nodes of an object's fields by their names, none where it names none.
 */
const Properties = Schema.Record(Schema.String, Schema.JsonObject).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

/**
 * The keywords of a node of the client's schema, which are those its reference tells, beside the two every object has
 * (`additionalProperties`, `required`). A node with any other is not read: an end of a range or a union passed over
 * would be printed as if it were not there.
 */
const ClientNodeSchema = Schema.Struct({
  additionalProperties: Schema.optionalKey(Schema.Json),
  default: Schema.optionalKey(Schema.Json),
  description: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed(''))),
  enum: Words,
  exclusiveMaximum: Schema.optionalKey(Schema.Finite),
  exclusiveMinimum: Schema.optionalKey(Schema.Finite),
  items: Schema.optionalKey(Schema.JsonObject),
  maximum: Schema.optionalKey(Schema.Finite),
  maxItems: Schema.optionalKey(Schema.Finite),
  minimum: Schema.optionalKey(Schema.Finite),
  multipleOf: Schema.optionalKey(Schema.Finite),
  properties: Properties,
  required: Schema.optionalKey(Schema.Json),
  type: Schema.String,
});

/**
 * The keywords of a node of the wire's schema a field is read from: how it is written. What it takes is the client's
 * to say, so the others are left alone.
 */
const WireNodeSchema = Schema.Struct({
  enum: Words,
  items: Schema.optionalKey(Schema.JsonObject),
  properties: Properties,
  propertyNames: Schema.optionalKey(
    Schema.Struct({
      enum: Words,
    }),
  ),
  type: Schema.String,
});

/**
 * A node of the client's schema.
 */
export type ClientNode = typeof ClientNodeSchema.Type;

/**
 * A node of the wire's schema.
 */
export type WireNode = typeof WireNodeSchema.Type;

/**
 * Reads a node of the client's schema, failing on a keyword its reference does not tell.
 */
const decodeClientNode = Schema.decodeUnknownResult(ClientNodeSchema, {
  onExcessProperty: 'error',
});

/**
 * Reads a node of the wire's schema.
 */
const decodeWireNode = Schema.decodeUnknownResult(WireNodeSchema);

/**
 * The failure of a node that is not read, by the field it is of and the schema it is in.
 */
const unread = (field: string, side: string) => {
  return ({ message }: Schema.SchemaError) => {
    return StageFieldUnread.make({
      message: `What the ${side}’s schema says of ${field} is more or less than its reference tells: ${message}`,
    });
  };
};

/**
 * The node of the client's schema that says what the named field takes.
 */
export const requireClientNode = (field: string, node: Schema.Json | undefined) => {
  return Result.mapError(decodeClientNode(node), unread(field, 'client'));
};

/**
 * The node of the wire's schema that says how the named field is written.
 */
export const requireWireNode = (field: string, node: Schema.Json | undefined) => {
  return Result.mapError(decodeWireNode(node), unread(field, 'wire'));
};

/**
 * What a failure calls the object that holds the fields of a command or an answer.
 */
const WHOLE = 'the whole object';

/**
 * The document of a schema as an object's node. A struct without a field takes anything but nothing (`not`), which is
 * an object of no field here.
 */
const objectDocument = (schema: Schema.Top) => {
  const document = Schema.toJsonSchemaDocument(schema).schema;

  if (Predicate.hasProperty(document, 'not')) {
    return {
      type: 'object',
    };
  }

  return document;
};

/**
 * The node of the client's schema of a command or an answer.
 */
export const requireClientObject = (schema: Schema.Top) => {
  return Result.mapError(decodeClientNode(objectDocument(schema)), unread(WHOLE, 'client'));
};

/**
 * The node of the wire's schema of a command or an answer.
 */
export const requireWireObject = (schema: Schema.Top) => {
  return Result.mapError(decodeWireNode(objectDocument(schema)), unread(WHOLE, 'wire'));
};
