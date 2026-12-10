import { type JsonRecord, type Keywords, keywordsOf, resolve, type SchemaDocument } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Option, pipe, Predicate, Record, type Schema } from 'effect';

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
