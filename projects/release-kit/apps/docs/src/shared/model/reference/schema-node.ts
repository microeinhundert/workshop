import { Array, Function, Match, Option, pipe, Predicate, Record, Schema, String } from 'effect';

/**
 * The keywords of a JSON Schema the reference reads: an object's properties and its required keys, a record's pattern
 * properties, an array's items, the alternatives, the literals, the type and the description.
 */
const SchemaNodeSchema = Schema.Struct({
  anyOf: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  description: Schema.optionalKey(Schema.String),
  enum: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  items: Schema.optionalKey(Schema.Json),
  patternProperties: Schema.optionalKey(Schema.JsonObject),
  properties: Schema.optionalKey(Schema.JsonObject),
  required: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  type: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
});

/**
 * A JSON Schema as the reference reads it.
 */
export type SchemaNode = typeof SchemaNodeSchema.Type;

/**
 * Reads a JSON Schema's keywords; none for a value that is no JSON Schema object.
 */
const decodeSchemaNode = Schema.decodeUnknownOption(SchemaNodeSchema);

/**
 * A JSON Schema's keywords, none of them for a value that is no JSON Schema object.
 */
export const schemaNode = (json: Schema.Json): SchemaNode => {
  return Option.getOrElse(decodeSchemaNode(json), Function.constant<SchemaNode>({}));
};

/**
 * A node with its alternatives, each read in turn: the node a value may match.
 */
export const alternatives = (node: SchemaNode): readonly SchemaNode[] => {
  return [
    node,
    ...Array.flatMap(node.anyOf ?? [], (alternative) => {
      return alternatives(schemaNode(alternative));
    }),
  ];
};

/**
 * The properties of an object's JSON Schema by name, none for any other.
 */
export const propertiesOf = (node: SchemaNode) => {
  return Record.map(node.properties ?? {}, schemaNode);
};

/**
 * The JSON Schema of a record's values, none for a JSON Schema that is no record.
 */
export const recordValueOf = (node: SchemaNode) => {
  return pipe(Option.fromUndefinedOr(node.patternProperties), Option.flatMap(Function.flow(Record.values, Array.head)), Option.map(schemaNode));
};

/**
 * The JSON Schema of an array's elements, none for a JSON Schema that is no array.
 */
export const itemsOf = (node: SchemaNode) => {
  return Option.map(Option.fromUndefinedOr(node.items), schemaNode);
};

/**
 * Encodes a JSON value as compact text; none for one that does not encode.
 */
const encodeJsonText = Schema.encodeUnknownOption(Schema.fromJsonString(Schema.Json));

/**
 * A JSON value as compact text, `?` for one that does not encode.
 */
const valueText = (value: Schema.Json) => {
  return Option.getOrElse(encodeJsonText(value), Function.constant('?'));
};

/**
 * The type of an array of elements of the given type: `string[]`, `("a" | "b")[]`.
 */
const arrayText = (element: string) => {
  if (pipe(element, String.includes(' | '))) {
    return `(${element})[]`;
  }

  return `${element}[]`;
};

/**
 * The type of a value as a JSON Schema states it, given how to state another one.
 */
type TypeTextOf = (node: SchemaNode) => string;

/**
 * The type of an array's or a record's value as a JSON Schema states it: an array's elements with `[]`, a record as
 * `Record<string, …>`, a plain `object`.
 */
const containerText = (node: SchemaNode, textOf: TypeTextOf) => {
  if (node.type !== 'array') {
    return Option.match(recordValueOf(node), {
      onNone: Function.constant('object'),
      onSome: (value) => {
        return `Record<string, ${textOf(value)}>`;
      },
    });
  }

  return arrayText(
    Option.match(itemsOf(node), {
      onNone: Function.constant('any'),
      onSome: textOf,
    }),
  );
};

/**
 * The type of a value as its JSON Schema states it, in TypeScript's words: its literals, its alternatives, an array's
 * elements with `[]`, a record as `Record<string, …>`, or its JSON type; `any` when it states none.
 */
export const typeText = (node: SchemaNode): string => {
  if (Predicate.isNotUndefined(node.enum)) {
    return Array.join(Array.map(node.enum, valueText), ' | ');
  }

  if (Predicate.isNotUndefined(node.anyOf)) {
    return Array.join(Array.map(node.anyOf, Function.flow(schemaNode, typeText)), ' | ');
  }

  return Match.value(node.type).pipe(
    Match.withReturnType<string>(),
    Match.whenOr('array', 'object', () => {
      return containerText(node, typeText);
    }),
    Match.when(Predicate.isString, (type) => {
      return type;
    }),
    Match.when(Predicate.isUndefined, Function.constant('any')),
    Match.orElse((types) => {
      return Array.join(types, ' | ');
    }),
  );
};
