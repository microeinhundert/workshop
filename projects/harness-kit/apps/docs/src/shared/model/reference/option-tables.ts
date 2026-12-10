import { inlineCode, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { type Keywords, keywordsOf, typeText, valueText } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Effect, Option, pipe, Predicate, Record, Schema } from 'effect';

import type { ReferencePolicy } from '#src/shared/model/harness-kit-reference.ts';

/**
 * The JSON Schema of a Policy's options, read for its options and which of them an entry must write.
 */
const decodeOptionsJsonSchema = Schema.decodeUnknownOption(
  Schema.Struct({
    properties: Schema.JsonObject.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
    required: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
  }),
);

/**
 * What an option's row says of its default: the default, `required` when an entry must write it, and nothing else.
 */
const defaultText = (option: Keywords, required: boolean) => {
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
  const option = keywordsOf(schema);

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
