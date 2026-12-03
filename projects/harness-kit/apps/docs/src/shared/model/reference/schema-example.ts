import { Array, Function, JsonPointer, Option, pipe, Predicate, Record, Schema } from 'effect';

/**
 * A JSON object, as the `Record` module reads one.
 */
export type JsonRecord = {
  readonly [Key in string]: Schema.Json;
};

/**
 * Whether a JSON value is an object, not a list or `null`.
 */
export const isJsonObject = (value: Schema.Json): value is JsonRecord => {
  return Predicate.isObject(value);
};

/**
 * Whether a JSON value is a list.
 */
export const isJsonArray = (value: Schema.Json): value is readonly Schema.Json[] => {
  return Array.isArray(value);
};

/**
 * The keywords of a JSON Schema an example is built and commented from.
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
  prefixItems: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  properties: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json)),
  propertyNames: Schema.optionalKey(Schema.Json),
  type: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
});

/**
 * The keywords of a JSON Schema an example is built and commented from.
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
    $defs: Schema.Record(Schema.String, Schema.Json),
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
 * The types a JSON Schema's `type` names: the one it names, or each it lists.
 */
const namedTypes = (type: readonly string[] | string): readonly string[] => {
  if (Predicate.isString(type)) {
    return [type];
  }

  return type;
};

/**
 * The type a JSON Schema without `type` implies: `object` for one that lists properties, none otherwise.
 */
const impliedTypes = (keywords: Keywords): readonly string[] => {
  if (Predicate.isUndefined(keywords.properties)) {
    return [];
  }

  return ['object'];
};

/**
 * The JSON types a JSON Schema names, `null` left out, with `object` for one that only lists properties.
 */
export const typesOf = (keywords: Keywords): readonly string[] => {
  const named = pipe(
    Option.fromUndefinedOr(keywords.type),
    Option.map(namedTypes),
    Option.getOrElse(() => {
      return impliedTypes(keywords);
    }),
  );

  return Array.filter(named, (type) => {
    return type !== 'null';
  });
};

/**
 * Whether a JSON Schema takes no value at all (`{ "not": {} }`): a property no value may have, such as the one a
 * union's other alternative writes.
 */
export const isNever = (schema: Schema.Json) => {
  return pipe(Option.fromUndefinedOr(keywordsOf(schema).not), Option.filter(isJsonObject), Option.exists(Record.isEmptyRecord));
};

/**
 * Whether a JSON Schema is a record: an object whose keys it does not list, every value of one Schema.
 */
export const isRecordSchema = (keywords: Keywords) => {
  const values = pipe(Option.fromUndefinedOr(keywords.additionalProperties), Option.filter(isJsonObject));

  return Predicate.isUndefined(keywords.properties) && Option.isSome(values);
};

/**
 * The alternatives of a JSON Schema: its `anyOf` or `oneOf`, none when it has neither.
 */
export const alternativesOf = (keywords: Keywords): readonly Schema.Json[] => {
  return keywords.anyOf ?? keywords.oneOf ?? [];
};

/**
 * The description a JSON Schema states: its own, one of the Schemas `allOf` adds to it (where a key's description
 * goes), or the description of the definition it refers to.
 */
export const descriptionOf = (schema: Schema.Json, document: SchemaDocument): Option.Option<string> => {
  const keywords = keywordsOf(schema);

  return pipe(
    Option.fromUndefinedOr(keywords.description),
    Option.orElse(() => {
      return Array.head(
        Array.flatMap(keywords.allOf ?? [], (added) => {
          return Option.toArray(descriptionOf(added, document));
        }),
      );
    }),
    Option.orElse(() => {
      return pipe(
        resolve(schema, document, []),
        Option.filter(() => {
          return Predicate.isNotUndefined(keywords.$ref);
        }),
        Option.flatMap((resolved) => {
          return Option.fromUndefinedOr(resolved.keywords.description);
        }),
      );
    }),
  );
};
