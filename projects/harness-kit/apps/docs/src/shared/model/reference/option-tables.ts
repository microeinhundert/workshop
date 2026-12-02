import { type GeneratedPage, inlineCode, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Function, Match, Option, pipe, Predicate, Record, Result, Schema, String } from 'effect';

import type { HarnessKitReference, ReferencePolicy } from '#src/shared/model/harness-kit-reference.ts';

/**
 * The folder, beside `content/docs/`, that the option tables of the built-in Policies are written into, one file per
 * Policy, which the hand-written Policy pages embed with `<include>`: outside the docs, so no table is a page of its own.
 */
export const OPTION_TABLES_FOLDER = '../policy-options';

/**
 * The JSON Schema of a Policy's options, read for its options and which of them an entry must write.
 */
const decodeOptionsJsonSchema = Schema.decodeUnknownOption(
  Schema.Struct({
    properties: Schema.Record(Schema.String, Schema.Json).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
    required: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
  }),
);

/**
 * The keywords of an option's JSON Schema its table row is read from.
 */
const OptionJsonSchema = Schema.Struct({
  $ref: Schema.optionalKey(Schema.String),
  anyOf: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  default: Schema.optionalKey(Schema.Json),
  description: Schema.optionalKey(Schema.String),
  enum: Schema.Json.pipe(Schema.Array, Schema.optionalKey),
  items: Schema.optionalKey(Schema.Json),
  type: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
});

/**
 * An option's JSON Schema, as its table row reads it.
 */
type OptionJsonSchema = typeof OptionJsonSchema.Type;

/**
 * Reads an option's JSON Schema; none for one that is no object.
 */
const decodeOptionJsonSchema = Schema.decodeUnknownOption(OptionJsonSchema);

/**
 * A JSON value as compact text, for a table cell.
 */
const jsonText = Schema.encodeUnknownOption(Schema.fromJsonString(Schema.Json));

/**
 * A JSON value as compact text, or `?` for one that does not encode.
 */
const valueText = (value: Schema.Json) => {
  return Option.getOrElse(jsonText(value), Function.constant('?'));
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
 * The type of an option as its JSON Schema states it: its literals, the types of its alternatives, the name of the
 * definition it refers to, its elements' type with `[]`, or its JSON type; `any` when it states none.
 */
const typeText = (schema: Schema.Json): string => {
  const option = Option.getOrElse(decodeOptionJsonSchema(schema), Function.constant<OptionJsonSchema>({}));

  if (Predicate.isNotUndefined(option.enum)) {
    return Array.join(Array.map(option.enum, valueText), ' | ');
  }

  if (Predicate.isNotUndefined(option.anyOf)) {
    return Array.join(Array.map(option.anyOf, typeText), ' | ');
  }

  if (Predicate.isNotUndefined(option.$ref)) {
    return Array.lastNonEmpty(String.split(option.$ref, '/'));
  }

  return Match.value(option.type).pipe(
    Match.when('array', () => {
      return arrayText(
        Option.match(Option.fromUndefinedOr(option.items), {
          onNone: Function.constant('any'),
          onSome: typeText,
        }),
      );
    }),
    Match.when(Match.string, (type) => {
      return type;
    }),
    Match.when(Match.undefined, Function.constant('any')),
    Match.orElse((types) => {
      return Array.join(types, ' | ');
    }),
  );
};

/**
 * What an option's row says of its default: the default, `required` when an entry must write it, and nothing else.
 */
const defaultText = (option: OptionJsonSchema, required: boolean) => {
  if (Predicate.isNotUndefined(option.default)) {
    return inlineCode(valueText(option.default));
  }

  if (required) {
    return 'required';
  }

  return '';
};

/**
 * One option's row: its name, its type, its default and its description.
 */
const optionRow = (name: string, schema: Schema.Json, required: readonly string[]) => {
  const option = Option.getOrElse(decodeOptionJsonSchema(schema), Function.constant<OptionJsonSchema>({}));

  return [tableCell(inlineCode(name)), tableCell(inlineCode(typeText(schema))), tableCell(defaultText(option, Array.contains(required, name))), tableCell(option.description ?? '')];
};

/**
 * The options of a built-in Policy as a Markdown table, each with its type, its default (or that an entry must write
 * it) and its description, generated from the JSON Schema of its options; none for a Policy without options.
 */
export const optionsTable = (policy: ReferencePolicy) => {
  return pipe(
    decodeOptionsJsonSchema(policy.options),
    Option.filter(({ properties }) => {
      return !Record.isEmptyRecord(properties);
    }),
    Option.map(({ properties, required }) => {
      return table(
        ['Option', 'Type', 'Default', 'Description'],
        Array.map(Record.toEntries(properties), ([name, schema]) => {
          return optionRow(name, schema, required);
        }),
      );
    }),
  );
};

/**
 * The option table of each built-in Policy with options, a file of {@link OPTION_TABLES_FOLDER} named after it, for
 * the hand-written Policy pages to embed.
 */
export const optionTablePages = (reference: HarnessKitReference) => {
  return Effect.succeed(
    Array.filterMap(reference.policies, (policy) => {
      return Option.match(optionsTable(policy), {
        onNone: () => {
          return Result.failVoid;
        },
        onSome: (text): Result.Result<GeneratedPage, void> => {
          return Result.succeed({
            file: `${OPTION_TABLES_FOLDER}/${policy.name}.mdx`,
            text: `${text}\n`,
          });
        },
      });
    }),
  );
};
