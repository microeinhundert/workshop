import { Array, Function, JsonPointer, Match, Option, pipe, Predicate, Record, Schema, String } from 'effect';

/**
 * A JSON object, as the `Record` module reads one.
 */
export type JsonRecord = {
  readonly [Key in string]: Schema.Json;
};

/**
 * The keywords of a JSON Schema a reference page reads: the type, the literals, the alternatives, a reference to a
 * definition, an object's properties and required keys, a record's values, an array's elements and the default and
 * description a row shows.
 */
const KeywordsSchema = Schema.Struct({
  $ref: Schema.optionalKey(Schema.String),
  additionalProperties: Schema.optionalKey(Schema.Json),
  allOf: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  anyOf: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  const: Schema.optionalKey(Schema.Json),
  default: Schema.optionalKey(Schema.Json),
  description: Schema.optionalKey(Schema.String),
  enum: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  examples: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  exclusiveMinimum: Schema.optionalKey(Schema.Finite),
  items: Schema.optionalKey(Schema.Json),
  minimum: Schema.optionalKey(Schema.Finite),
  not: Schema.optionalKey(Schema.Json),
  oneOf: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  patternProperties: Schema.optionalKey(Schema.JsonObject),
  prefixItems: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  properties: Schema.optionalKey(Schema.JsonObject),
  propertyNames: Schema.optionalKey(Schema.Json),
  required: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  type: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
});

/**
 * The keywords of a JSON Schema a reference page reads.
 */
export type Keywords = typeof KeywordsSchema.Type;

/**
 * Reads the keywords of a JSON Schema; none for one that is no object.
 */
const decodeKeywords = Schema.decodeUnknownOption(KeywordsSchema);

/**
 * No keywords: the JSON Schema `{}`, which takes any value.
 */
const NO_KEYWORDS: Keywords = {};

/**
 * The keywords of a JSON Schema, none for one that is no object.
 */
export const keywordsOf = (schema: Schema.Json): Keywords => {
  return Option.getOrElse(decodeKeywords(schema), Function.constant(NO_KEYWORDS));
};

/**
 * The name of the definition a reference points at, `#/$defs/<name>` with its escapes decoded; none for a reference
 * to anything else.
 */
const definitionName = (reference: string): Option.Option<string> => {
  return pipe(
    Option.fromUndefinedOr(JsonPointer.parseUriFragment(reference)),
    Option.filter((tokens) => {
      return tokens.length === 2 && tokens[0] === '$defs';
    }),
    Option.flatMap(Array.get(1)),
  );
};

/**
 * The document a JSON Schema belongs to: the definitions its references name, by name.
 */
export interface SchemaDocument {
  readonly definitions: JsonRecord;
}

/**
 * Reads the `$defs` of a standalone JSON Schema.
 */
const decodeDefinitions = Schema.decodeUnknownOption(
  Schema.Struct({
    $defs: Schema.JsonObject,
  }),
);

/**
 * No definitions.
 */
const NO_DEFINITIONS: JsonRecord = {};

/**
 * The document of a standalone JSON Schema: the definitions it carries in `$defs`.
 */
export const documentOf = (root: Schema.Json): SchemaDocument => {
  const definitions = pipe(
    decodeDefinitions(root),
    Option.map((document) => {
      return document.$defs;
    }),
    Option.getOrElse(Function.constant(NO_DEFINITIONS)),
  );

  return {
    definitions,
  };
};

/**
 * A JSON Schema with its references followed: its keywords, and the definitions followed to reach them, so that a
 * recursive definition ends instead of looping. None for a reference already followed or to no definition.
 */
export interface Resolved {
  readonly followed: readonly string[];
  readonly keywords: Keywords;
}

/**
 * Follows the references of a JSON Schema to the definition they name.
 */
export const resolve = (schema: Schema.Json, document: SchemaDocument, followed: readonly string[]): Option.Option<Resolved> => {
  const keywords = keywordsOf(schema);
  const reference = pipe(Option.fromUndefinedOr(keywords.$ref), Option.filter(Predicate.isString));

  return Option.match(reference, {
    onNone: () => {
      return Option.some({
        followed,
        keywords,
      });
    },
    onSome: (ref) => {
      return pipe(
        definitionName(ref),
        Option.filter((name) => {
          return !Array.contains(followed, name);
        }),
        Option.flatMap((name) => {
          return pipe(
            Record.get(document.definitions, name),
            Option.flatMap((definition) => {
              return resolve(definition, document, [...followed, name]);
            }),
          );
        }),
      );
    },
  });
};

/**
 * The alternatives of a JSON Schema: its `anyOf` or `oneOf`, none when it has neither.
 */
export const alternativesOf = (keywords: Keywords): readonly Schema.Json[] => {
  return keywords.anyOf ?? keywords.oneOf ?? [];
};

/**
 * A node with its alternatives, each read in turn: the nodes a value may match, the node itself first.
 */
export const alternatives = (node: Keywords): readonly Keywords[] => {
  return [
    node,
    ...Array.flatMap(alternativesOf(node), (alternative) => {
      return alternatives(keywordsOf(alternative));
    }),
  ];
};

/**
 * The properties of an object's JSON Schema by name, none for any other.
 */
export const propertiesOf = (node: Keywords) => {
  return Record.map(node.properties ?? {}, keywordsOf);
};

/**
 * The JSON Schema of a record's values, none for a JSON Schema that is no record.
 */
export const recordValueOf = (node: Keywords) => {
  return pipe(Option.fromUndefinedOr(node.patternProperties), Option.flatMap(Function.flow(Record.values, Array.head)), Option.map(keywordsOf));
};

/**
 * The JSON Schema of an array's elements, none for a JSON Schema that is no array.
 */
export const itemsOf = (node: Keywords) => {
  return Option.map(Option.fromUndefinedOr(node.items), keywordsOf);
};

/**
 * Encodes a JSON value as compact text; none for one that does not encode.
 */
const encodeJsonText = Schema.encodeOption(Schema.fromJsonString(Schema.Json));

/**
 * A JSON value as compact text, `?` for one that does not encode.
 */
export const valueText = (value: Schema.Json) => {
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
 * The type of a value as its keywords state it, given how to state another one.
 */
type TypeTextOf = (node: Keywords) => string;

/**
 * The type of an array's or a record's value as a JSON Schema states it: an array's elements with `[]`, a record as
 * `Record<string, …>`, a plain `object`.
 */
const containerText = (node: Keywords, textOf: TypeTextOf) => {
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
 * The type of a value as its keywords state it, in TypeScript's words: its literals, its alternatives (each type once),
 * the name of the definition it refers to, an array's elements with `[]`, a record as `Record<string, …>`, or its JSON
 * type; `any` when it states none.
 */
const typeTextOf = (node: Keywords): string => {
  if (Predicate.isNotUndefined(node.enum)) {
    return Array.join(Array.map(node.enum, valueText), ' | ');
  }

  const choices = alternativesOf(node);

  if (Array.isReadonlyArrayNonEmpty(choices)) {
    return pipe(choices, Array.map(Function.flow(keywordsOf, typeTextOf)), Array.dedupe, Array.join(' | '));
  }

  if (Predicate.isNotUndefined(node.$ref)) {
    const reference = node.$ref;

    return pipe(Option.fromUndefinedOr(JsonPointer.parseUriFragment(reference)), Option.flatMap(Array.last), Option.getOrElse(Function.constant(reference)));
  }

  return Match.value(node.type).pipe(
    Match.withReturnType<string>(),
    Match.whenOr('array', 'object', () => {
      return containerText(node, typeTextOf);
    }),
    Match.when(Predicate.isString, (type) => {
      return type;
    }),
    Match.when(Predicate.isUndefined, Function.constant('any')),
    // `Array.isArray` narrows to a mutable array, so the remaining `readonly string[]` case is matched by `orElse`.
    Match.orElse((types) => {
      return Array.join(types, ' | ');
    }),
  );
};

/**
 * The type of a value as its JSON Schema states it, in TypeScript's words.
 */
export const typeText = (schema: Schema.Json): string => {
  return typeTextOf(keywordsOf(schema));
};
