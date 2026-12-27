import { alternativesOf, inlineCode, itemsOf, type Keywords, keywordsOf, table, tableCell, typeText, valueText } from '@microeinhundert/docs/generators';
import { Array, Effect, Option, pipe, Predicate, Record, Schema } from 'effect';

import type { ReferencePolicy } from '#src/shared/model/harness-kit-reference.ts';
import { isNever } from '#src/shared/model/reference/schema-keywords.ts';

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
const optionRow = (name: string, schema: Schema.Json, required: boolean) => {
  const option = keywordsOf(schema);

  return [tableCell(inlineCode(name)), tableCell(inlineCode(typeText(schema))), tableCell(defaultText(option, required)), tableCell(option.description ?? '')];
};

/**
 * The ways an entry of a list option may be written as an object: the entry itself, or each of its alternatives; none
 * for an option that is no list of objects.
 */
const entryWays = (schema: Schema.Json) => {
  return pipe(
    itemsOf(keywordsOf(schema)),
    Option.toArray,
    Array.flatMap((entry) => {
      return [entry, ...Array.map(alternativesOf(entry), keywordsOf)];
    }),
    Array.filter((way) => {
      return Predicate.isNotUndefined(way.properties);
    }),
  );
};

/**
 * The rows of the fields a list option's entries have, each named `<option>[].<field>`. Where an entry may be written
 * in several ways, a field has one row, as the first way that takes it describes it, and is required only where every
 * way needs it.
 */
const entryRows = (name: string, schema: Schema.Json) => {
  const ways = entryWays(schema);

  const fields = pipe(
    ways,
    Array.flatMap((way) => {
      return Record.toEntries(way.properties ?? {});
    }),
    Array.filter(([, field]) => {
      return !isNever(field);
    }),
    Array.dedupeWith(([first], [second]) => {
      return first === second;
    }),
  );

  return Array.map(fields, ([field, fieldSchema]) => {
    const required = Array.every(ways, (way) => {
      return Array.contains(way.required ?? [], field);
    });

    return optionRow(`${name}[].${field}`, fieldSchema, required);
  });
};

/**
 * The options of a built-in Policy as a Markdown table, each with its type, its default (or that an entry must write
 * it) and its description, and below a list option the fields of its entries, generated from the JSON Schema of its
 * options; none for a Policy without options.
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
        Array.flatMap(Record.toEntries(properties), ([name, schema]) => {
          return [optionRow(name, schema, Array.contains(required, name)), ...entryRows(name, schema)];
        }),
      );
    }),
  );
};
