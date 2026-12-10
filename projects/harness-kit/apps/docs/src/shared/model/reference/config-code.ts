import { codeBlock } from '@microeinhundert/docs/shared/model/markdown.ts';
import { alternativesOf, documentOf, type JsonRecord, keywordsOf, type SchemaDocument } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import { Array, Function, Option, pipe, Record, type Schema, Struct } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { type CodeStyle, commentedCode, type SchemaExample } from '#src/shared/model/reference/commented-code.ts';
import { isJsonObject } from '#src/shared/model/reference/schema-example.ts';

/**
 * The import a configuration in TypeScript starts with.
 */
const CONFIG_IMPORT = "import { defineConfig } from '@microeinhundert/harness-kit';";

/**
 * A configuration file in TypeScript, as a code block: the given keys passed to `defineConfig`, each property with the
 * description its JSON Schema gives it as a comment above it, and the properties a value leaves out commented out or
 * left out.
 */
export const configBlock = (example: SchemaExample, absent: CodeStyle['absent']) => {
  const code = commentedCode(example, {
    absent,
    language: 'ts',
  });

  return codeBlock('ts', `${CONFIG_IMPORT}\n\nexport default defineConfig(${code});`);
};

/**
 * Entries of built-in Policies a configuration writes, and the Schema of their options.
 */
export interface PolicyEntries {
  readonly entries: readonly Schema.Json[];
  readonly options: Schema.Json;
}

/**
 * No properties.
 */
const NO_OBJECT: JsonRecord = {};

/**
 * A JSON Schema of an object with the given properties.
 */
export const objectSchema = (properties: JsonRecord): Schema.Json => {
  return {
    properties,
    type: 'object',
  };
};

/**
 * The JSON Schema of a top-level key of the configuration, or `{}` for a key the configuration does not have.
 */
const configurationKeySchema = (reference: HarnessKitReference, name: string): JsonRecord => {
  return pipe(
    Array.findFirst(reference.configuration.keys, (key) => {
      return key.name === name;
    }),
    Option.map((key) => {
      return key.schema;
    }),
    Option.filter(isJsonObject),
    Option.getOrElse(Function.constant({})),
  );
};

/**
 * The JSON object a key of a JSON object holds, `{}` when it holds none.
 */
const objectAt = (object: JsonRecord, key: string): JsonRecord => {
  return pipe(Record.get(object, key), Option.filter(isJsonObject), Option.getOrElse(Function.constant(NO_OBJECT)));
};

/**
 * Whether an alternative of the entries of `policies` lists `use`.
 */
const listsUse = (alternative: Schema.Json) => {
  return pipe(Option.fromUndefinedOr(keywordsOf(alternative).properties), Option.flatMap(Record.get('use')), Option.isSome);
};

/**
 * The JSON Schema of an entry of `policies` that names a built-in Policy: the alternative of the entries that lists
 * `use`.
 */
const builtInEntrySchema = (policies: JsonRecord): JsonRecord => {
  return pipe(alternativesOf(keywordsOf(objectAt(policies, 'items'))), Array.findFirst(listsUse), Option.filter(isJsonObject), Option.getOrElse(Function.constant(NO_OBJECT)));
};

/**
 * The JSON Schema of an entry of a built-in Policy whose `options` follow the given options Schema, the entry's own
 * description of `options` kept where the options Schema gives none.
 */
const entryWithOptions = (entry: JsonRecord, options: Schema.Json): JsonRecord => {
  const properties = objectAt(entry, 'properties');
  const ownOptions = pipe(Option.liftPredicate(options, isJsonObject), Option.getOrElse(Function.constant(NO_OBJECT)));

  return Struct.assign(entry, {
    properties: Struct.assign(properties, {
      options: Struct.assign(objectAt(properties, 'options'), ownOptions),
    }),
  });
};

/**
 * The JSON Schema of a configuration whose `policies` hold entries of built-in Policies with the given options Schema,
 * and the document its references resolve in: the configuration's and the options Schema's definitions.
 */
const policiesSchema = (reference: HarnessKitReference, options: Schema.Json) => {
  const policies = configurationKeySchema(reference, 'policies');

  const document: SchemaDocument = {
    definitions: Struct.assign(documentOf(reference.configuration.schema).definitions, documentOf(options).definitions),
  };

  return {
    document,
    schema: objectSchema({
      policies: Struct.assign(policies, {
        items: entryWithOptions(builtInEntrySchema(policies), options),
      }),
    }),
  };
};

/**
 * A configuration file in TypeScript whose `policies` hold the given entries of built-in Policies, each with options of
 * the given Schema, as a code block with every key's description as a comment.
 */
export const policyEntriesBlock = (reference: HarnessKitReference, { entries, options }: PolicyEntries, absent: CodeStyle['absent']) => {
  const { document, schema } = policiesSchema(reference, options);

  return configBlock(
    {
      document,
      schema,
      value: {
        policies: entries,
      },
    },
    absent,
  );
};
