import { alternativesOf, type Keywords, keywordsOf, resolve, type SchemaDocument } from '@microeinhundert/docs/generators';
import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Function, Match, Option, pipe, Predicate, Record, type Schema } from 'effect';

import { isNever, isRecordSchema, typesOf } from '#src/shared/model/reference/schema-keywords.ts';

/**
 * The key an example of a record (an object whose keys are not listed) is written with when its key Schema names
 * none.
 */
const RECORD_KEY = 'name';

/**
 * A string an example writes where its Schema gives no example, which the reference's check keeps rare.
 */
const STRING_EXAMPLE = 'text';

/**
 * Whether a default shows what a value looks like: not an empty list or object, which tells a reader nothing of an
 * item's shape.
 */
const isTelling = (value: Schema.Json) => {
  if (isJsonArray(value)) {
    return Array.isReadonlyArrayNonEmpty(value);
  }

  if (isJsonObject(value)) {
    return Record.size(value) > 0;
  }

  return true;
};

/**
 * The value a JSON Schema gives itself: its first example, its default when that shows the shape, its constant or its
 * first allowed value.
 */
const givenValue = (keywords: Keywords): Option.Option<Schema.Json> => {
  return pipe(
    Array.head(keywords.examples ?? []),
    Option.orElse(() => {
      return pipe(Option.fromUndefinedOr(keywords.default), Option.filter(isTelling));
    }),
    Option.orElse(() => {
      return Option.fromUndefinedOr(keywords.const);
    }),
    Option.orElse(() => {
      return Array.head(keywords.enum ?? []);
    }),
  );
};

/**
 * Where an example is built: the document its references resolve in and the definitions followed to reach it.
 */
interface ExampleContext {
  readonly document: SchemaDocument;
  readonly followed: readonly string[];
}

/**
 * The first alternative of a union that is not `null`, which an example shows: the value a reader writes.
 */
const shownAlternative = (alternatives: readonly Schema.Json[], context: ExampleContext) => {
  return Array.findFirst(alternatives, (alternative) => {
    return Option.match(resolve(alternative, context.document, context.followed), {
      onNone: Function.constFalse,
      onSome: ({ keywords }) => {
        return Array.isReadonlyArrayNonEmpty(typesOf(keywords)) || Array.isReadonlyArrayNonEmpty(alternativesOf(keywords));
      },
    });
  });
};

/**
 * The key a record's example is written with: the first key of the record's own example, an example or allowed value
 * of its key Schema, or a plain name.
 */
const recordKey = (keywords: Keywords) => {
  return pipe(
    Array.head(keywords.examples ?? []),
    Option.filter(isJsonObject),
    Option.flatMap((example) => {
      return Array.head(Record.keys(example));
    }),
    Option.orElse(() => {
      return pipe(
        Option.fromUndefinedOr(keywords.propertyNames),
        Option.flatMap((names) => {
          return givenValue(keywordsOf(names));
        }),
        Option.filter(Predicate.isString),
      );
    }),
    Option.getOrElse(Function.constant(RECORD_KEY)),
  );
};

/**
 * Builds the example of a Schema inside the one being built, where that one's references resolve.
 */
type ExampleOf = (schema: Schema.Json) => Schema.Json;

/**
 * An example object: every property it lists, or one entry of a record.
 */
const objectExample = (keywords: Keywords, example: ExampleOf): Schema.Json => {
  if (Predicate.isNotUndefined(keywords.properties)) {
    return pipe(
      keywords.properties,
      Record.filter(Predicate.not(isNever)),
      Record.map((property) => {
        return example(property);
      }),
    );
  }

  return pipe(
    Option.fromUndefinedOr(keywords.additionalProperties),
    Option.filter(isJsonObject),
    Option.match({
      onNone: Function.constant({}),
      onSome: (values) => {
        return Record.singleton(recordKey(keywords), example(values));
      },
    }),
  );
};

/**
 * An example list: one item of each position a tuple lists, or one item.
 */
const arrayExample = (keywords: Keywords, example: ExampleOf): Schema.Json => {
  if (Predicate.isNotUndefined(keywords.prefixItems)) {
    return Array.map(keywords.prefixItems, (item) => {
      return example(item);
    });
  }

  return pipe(
    Option.fromUndefinedOr(keywords.items),
    Option.filter(isJsonObject),
    Option.match({
      onNone: Function.constant([]),
      onSome: (item) => {
        return [example(item)];
      },
    }),
  );
};

/**
 * Whether a lower bound of a number is one a Schema chose, not the smallest safe integer every integer Schema states.
 */
const isChosenBound = (bound: number) => {
  return bound > Number.MIN_SAFE_INTEGER;
};

/**
 * An example number: the smallest a Schema allows above a bound it chose, or one.
 */
const numberExample = (keywords: Keywords): Schema.Json => {
  return pipe(
    Option.fromUndefinedOr(keywords.minimum),
    Option.filter(isChosenBound),
    Option.orElse(() => {
      return pipe(
        Option.fromUndefinedOr(keywords.exclusiveMinimum),
        Option.map((bound) => {
          return Math.floor(bound) + 1;
        }),
      );
    }),
    Option.getOrElse(Function.constant(1)),
  );
};

/**
 * An example of a JSON Schema that gives none itself, built from its type.
 */
const typedExample = (keywords: Keywords, example: ExampleOf): Schema.Json => {
  return Match.value(Array.head(typesOf(keywords))).pipe(
    Match.when(Option.contains('object'), () => {
      return objectExample(keywords, example);
    }),
    Match.when(Option.contains('array'), () => {
      return arrayExample(keywords, example);
    }),
    Match.when(Option.contains('string'), Function.constant(STRING_EXAMPLE)),
    Match.when(Option.contains('boolean'), Function.constTrue),
    Match.when(Option.contains('null'), Function.constNull),
    Match.when(Option.isSome, () => {
      return numberExample(keywords);
    }),
    Match.orElse(Function.constant({})),
  );
};

/**
 * An example of a resolved JSON Schema: the value it gives itself, its first alternative a reader writes, or one
 * built from its type. A record is built from the Schema of its values, its key taken from its own example, so that
 * the example shows every property a value takes.
 */
const resolvedExample = (keywords: Keywords, context: ExampleContext, example: ExampleOf): Schema.Json => {
  if (isRecordSchema(keywords)) {
    return objectExample(keywords, example);
  }

  return pipe(
    givenValue(keywords),
    Option.orElse(() => {
      return Option.map(shownAlternative(alternativesOf(keywords), context), example);
    }),
    Option.getOrElse(() => {
      return typedExample(keywords, example);
    }),
  );
};

/**
 * An example of a JSON Schema in its document, its references followed; `{}` for a reference already followed.
 */
const exampleOf = (schema: Schema.Json, context: ExampleContext): Schema.Json => {
  return pipe(
    resolve(schema, context.document, context.followed),
    Option.match({
      onNone: Function.constant({}),
      onSome: ({ followed, keywords }) => {
        const inner: ExampleContext = {
          document: context.document,
          followed,
        };

        return resolvedExample(keywords, inner, (child) => {
          return exampleOf(child, inner);
        });
      },
    }),
  );
};

/**
 * A value a JSON Schema accepts, as a reader would write it: each property it lists, each string, number and list
 * from the Schema's own examples, defaults, constants or allowed values where it gives them.
 */
export const exampleValue = (schema: Schema.Json, document: SchemaDocument): Schema.Json => {
  return exampleOf(schema, {
    document,
    followed: [],
  });
};
