import { thrownText } from '@microeinhundert/effect-kit';
import { Array, Effect, Predicate, Record, Result, Schema, SchemaAST } from 'effect';

import { StageFieldUnread } from '#src/shared/model/reference/stage-field-failures.ts';
import { untoldFields } from '#src/shared/model/reference/untold-fields.ts';

/**
 * The words of a node, none where it names none. Every word the stage takes is a text.
 */
const Words = Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([])));

/**
 * The nodes of an object's fields by their names, none where it names none.
 */
const Properties = Schema.Record(Schema.String, Schema.JsonObject).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

/**
 * The nodes of the members of a union, none where a node is none.
 */
const Members = Schema.Array(Schema.JsonObject).pipe(Schema.withDecodingDefaultKey(Effect.succeed([])));

/**
 * The type of a node, `union` for one that names none and gives its members' instead.
 */
const NodeType = Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed('union')));

/**
 * What the document says of a text whose characters are counted once it is composed (`upToComposedLength`): Effect
 * writes a check with a keyword of its own as a schema beside the text's.
 */
const ComposedLength = Schema.Struct({
  maxComposedLength: Schema.Finite,
  minLength: Schema.Finite,
});

/**
 * The keywords of a node of the client's schema, which are those its reference tells, beside the two every object has
 * (`additionalProperties`, which says of a record what its fields take, and is then not read, and `required`). A node
 * with any other is not read: an end of a range passed over would be printed as if it were not there.
 */
const ClientNodeSchema = Schema.Struct({
  additionalProperties: Schema.optionalKey(Schema.Boolean),
  allOf: Schema.optionalKey(Schema.Tuple([ComposedLength])),
  anyOf: Members,
  default: Schema.optionalKey(Schema.Json),
  description: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed(''))),
  enum: Words,
  exclusiveMaximum: Schema.optionalKey(Schema.Finite),
  exclusiveMinimum: Schema.optionalKey(Schema.Finite),
  items: Schema.optionalKey(Schema.JsonObject),
  maximum: Schema.optionalKey(Schema.Finite),
  maxItems: Schema.optionalKey(Schema.Finite),
  maxLength: Schema.optionalKey(Schema.Finite),
  minimum: Schema.optionalKey(Schema.Finite),
  minItems: Schema.optionalKey(Schema.Finite),
  minLength: Schema.optionalKey(Schema.Finite),
  multipleOf: Schema.optionalKey(Schema.Finite),
  oneOf: Members,
  pattern: Schema.optionalKey(Schema.String),
  properties: Properties,
  required: Schema.optionalKey(Schema.Json),
  type: NodeType,
});

/**
 * The keywords of a node of the wire's schema a field is read from: how it is
 * written. What it takes is the client's to say, so the others are left alone.
 */
const WireNodeSchema = Schema.Struct({
  anyOf: Members,
  enum: Words,
  items: Schema.optionalKey(Schema.JsonObject),
  oneOf: Members,
  properties: Properties,
  propertyNames: Schema.Struct({
    enum: Words,
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  type: NodeType,
});

/**
 * The type of the node that holds the fields of a command or an answer.
 */
const ObjectType = Schema.Literal('object');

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
 * Reads the node of a whole command or answer of the client's schema, as `decodeClientNode` reads a field's.
 */
const decodeClientObject = Schema.decodeUnknownResult(
  Schema.Struct({
    ...ClientNodeSchema.fields,
    type: ObjectType,
  }),
  {
    onExcessProperty: 'error',
  },
);

/**
 * Reads a node of the wire's schema.
 */
const decodeWireNode = Schema.decodeUnknownResult(WireNodeSchema);

/**
 * Reads the node of a whole command or answer of the wire's schema.
 */
const decodeWireObject = Schema.decodeUnknownResult(
  Schema.Struct({
    ...WireNodeSchema.fields,
    type: ObjectType,
  }),
);

/**
 * Whether a node takes no value at all, as a field one form of a choice forbids does.
 */
const isForbidden = Schema.is(
  Schema.Struct({
    not: Schema.Record(Schema.String, Schema.Never),
  }),
);

/**
 * The nodes of the fields an object takes, by their names: a field it names only to forbid it is none.
 */
export const takenProperties = ({ properties }: ClientNode) => {
  return Record.filter(properties, Predicate.not(isForbidden));
};

/**
 * The failure of a node that is not read, by the field it is of and the schema it is in.
 */
const unread = (field: string, side: string) => {
  return (cause: Schema.SchemaError) => {
    return StageFieldUnread.make({
      cause,
      message: `What the ${side}’s schema says of ${field} is more or less than its reference tells: ${cause.message}`,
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
 * The document of a schema as an object's node. A struct without a field takes anything but `null` (`not`), which is
 * an object of no field here. Fails where Effect writes no document of the schema (a struct with a symbol for a key).
 */
const requireObjectDocument = (schema: Schema.Top, side: string) => {
  const written = Result.try({
    catch: (cause) => {
      return StageFieldUnread.make({
        cause,
        message: `The ${side}’s schema of ${WHOLE} cannot be written as a JSON Schema document: ${thrownText(cause)}`,
      });
    },
    try: () => {
      return Schema.toJsonSchemaDocument(schema).schema;
    },
  });

  return Result.map(written, (document) => {
    const isStruct = SchemaAST.isObjects(SchemaAST.toEncoded(schema.ast));

    if (isStruct && Predicate.hasProperty(document, 'not')) {
      return {
        type: 'object',
      };
    }

    return document;
  });
};

/**
 * The node of the client's schema of a command or an answer. Fails on one that is no object, and on a field of which
 * the document says less than the schema, since the node would tell a check of it as if it were not there.
 */
export const requireClientObject = (schema: Schema.Top) => {
  const untold = untoldFields({
    ast: schema.ast,
    name: WHOLE,
    path: '',
  });

  if (Array.isReadonlyArrayNonEmpty(untold)) {
    return Result.fail(
      StageFieldUnread.make({
        message: `The client’s schema says more of ${Array.join(untold, ', ')} than a JSON Schema document can, so its reference would leave it out.`,
      }),
    );
  }

  return Result.flatMap(requireObjectDocument(schema, 'client'), (document) => {
    return Result.mapError(decodeClientObject(document), unread(WHOLE, 'client'));
  });
};

/**
 * The node of the wire's schema of a command or an answer.
 */
export const requireWireObject = (schema: Schema.Top) => {
  return Result.flatMap(requireObjectDocument(schema, 'wire'), (document) => {
    return Result.mapError(decodeWireObject(document), unread(WHOLE, 'wire'));
  });
};
