import { alternativesOf, type JsonRecord, type Keywords, resolve, type SchemaDocument } from '@microeinhundert/docs/generators';
import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Function, Match, Option, pipe, Predicate, Record, type Schema } from 'effect';

import { descriptionOf, typesOf } from '#src/shared/model/reference/schema-keywords.ts';

/**
 * No keywords: the JSON Schema `{}`, which takes any value.
 */
const ANY: Schema.Json = {};

/**
 * The JSON type of a value, as a JSON Schema's `type` names it.
 */
const jsonType = (value: Schema.Json) => {
  return Match.value(value).pipe(
    Match.when(Predicate.isString, Function.constant('string')),
    Match.when(Predicate.isNumber, Function.constant('number')),
    Match.when(Predicate.isBoolean, Function.constant('boolean')),
    Match.when(Predicate.isNull, Function.constant('null')),
    Match.when(isJsonArray, Function.constant('array')),
    Match.orElse(Function.constant('object')),
  );
};

/**
 * The single value a property allows, when it allows one: the tag that tells the alternatives of a union apart.
 */
const tagOf = (property: Schema.Json): Option.Option<Schema.Json> => {
  return pipe(
    Option.liftPredicate(property, isJsonObject),
    Option.flatMap(Record.get('enum')),
    Option.filter(isJsonArray),
    Option.filter((values) => {
      return values.length === 1;
    }),
    Option.flatMap(Array.head),
  );
};

/**
 * Whether an object fits the properties an alternative lists: it has none the alternative does not list, and the
 * alternative's tags agree with its values.
 */
const fitsObject = (value: JsonRecord, properties: JsonRecord) => {
  return Record.every(value, (field, key) => {
    return pipe(
      Record.get(properties, key),
      Option.match({
        onNone: Function.constFalse,
        onSome: (property) => {
          return Option.match(tagOf(property), {
            onNone: Function.constTrue,
            onSome: (tag) => {
              return tag === field;
            },
          });
        },
      }),
    );
  });
};

/**
 * Whether an alternative names the JSON type of a value: an integer is a number, and `null` is named in `type` alone,
 * which `typesOf` leaves out.
 */
const namesType = (keywords: Keywords, type: string) => {
  const types = typesOf(keywords);

  return Match.value(type).pipe(
    Match.when((named) => {
      return Array.contains(types, named);
    }, Function.constTrue),
    Match.when('number', () => {
      return Array.contains(types, 'integer');
    }),
    Match.when('null', () => {
      return Array.contains(keywords.type ?? [], 'null');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a value fits an alternative of a union: its type is one the alternative names, an object's keys are ones it
 * lists, and a value it lists the allowed values of is one of them.
 */
const fits = (value: Schema.Json, keywords: Keywords) => {
  if (!namesType(keywords, jsonType(value))) {
    return false;
  }

  if (isJsonObject(value) && Predicate.isNotUndefined(keywords.properties)) {
    return fitsObject(value, keywords.properties);
  }

  return Predicate.isUndefined(keywords.enum) || Array.contains(keywords.enum, value);
};

/**
 * The keywords of the Schema a value is written by: its references followed, and of a union the first alternative
 * the value fits, or the first.
 */
export const keywordsFor = (value: Schema.Json, schema: Schema.Json, document: SchemaDocument): Keywords => {
  const keywords = pipe(
    resolve(schema, document, []),
    Option.map((resolved) => {
      return resolved.keywords;
    }),
    Option.getOrElse(Function.constant({})),
  );

  const alternatives = alternativesOf(keywords);

  if (Array.isReadonlyArrayEmpty(alternatives)) {
    return keywords;
  }

  const fitting = pipe(
    Array.findFirst(alternatives, (alternative) => {
      return fits(value, keywordsFor(value, alternative, document));
    }),
    Option.orElse(() => {
      return Array.head(alternatives);
    }),
    Option.getOrElse(Function.constant(ANY)),
  );

  return keywordsFor(value, fitting, document);
};

/**
 * The Schema of a property of an object: the one the object lists for it, or the Schema of its record's values.
 */
export const propertySchema = (keywords: Keywords, key: string): Schema.Json => {
  return pipe(
    Option.fromUndefinedOr(keywords.properties),
    Option.flatMap(Record.get(key)),
    Option.orElse(() => {
      return pipe(Option.fromUndefinedOr(keywords.additionalProperties), Option.filter(isJsonObject));
    }),
    Option.getOrElse(Function.constant(ANY)),
  );
};

/**
 * The Schema of the item at a position of a list: the one a tuple lists for it, or the Schema of every item.
 */
export const itemSchema = (keywords: Keywords, index: number): Schema.Json => {
  return pipe(
    Option.fromUndefinedOr(keywords.prefixItems),
    Option.flatMap(Array.get(index)),
    Option.orElse(() => {
      return Option.fromUndefinedOr(keywords.items);
    }),
    Option.getOrElse(Function.constant(ANY)),
  );
};

/**
 * Where a value's properties are checked for a description: the document of its Schema and the path to the value.
 */
interface CheckContext {
  readonly document: SchemaDocument;
  readonly path: string;
}

/**
 * Whether a property a Schema lists goes without a comment: its Schema gives no description and it is no tag, which
 * describes itself.
 */
const isUndescribed = (property: Schema.Json, document: SchemaDocument) => {
  return Option.isNone(descriptionOf(property, document)) && Option.isNone(tagOf(property));
};

/**
 * The paths of the properties a value's Schema lists that its Schema gives no description, the value's own and its
 * items' and properties' below it.
 */
const undescribedBelow = (value: Schema.Json, schema: Schema.Json, context: CheckContext): readonly string[] => {
  const keywords = keywordsFor(value, schema, context.document);

  if (isJsonArray(value)) {
    return Array.flatMap(value, (item, index) => {
      return undescribedBelow(item, itemSchema(keywords, index), {
        ...context,
        path: `${context.path}[${index}]`,
      });
    });
  }

  if (!isJsonObject(value)) {
    return [];
  }

  return Array.flatMap(Record.toEntries(value), ([key, field]) => {
    const property = propertySchema(keywords, key);
    const path = `${context.path}.${key}`;
    const undescribed = Record.has(keywords.properties ?? {}, key) && isUndescribed(property, context.document);

    return [
      ...Array.filter([path], Function.constant(undescribed)),
      ...undescribedBelow(field, property, {
        ...context,
        path,
      }),
    ];
  });
};

/**
 * The paths of the properties of a value whose JSON Schema lists them without a description, which its code would
 * write without a comment; a tag that tells a union's alternatives apart describes itself and is left out.
 */
export const undescribedProperties = (value: Schema.Json, schema: Schema.Json, document: SchemaDocument): readonly string[] => {
  return undescribedBelow(value, schema, {
    document,
    path: '',
  });
};
